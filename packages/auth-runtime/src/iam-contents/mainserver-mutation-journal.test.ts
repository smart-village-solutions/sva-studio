import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  annotateMainserverMutationJournal,
  beginMainserverMutationJournal,
  finalizeMainserverMutationJournal,
  loadMainserverMutationJournal,
} from './mainserver-mutation-journal.js';
import { deferMainserverMutationProjection } from './mainserver-mutation-projection-deferral.js';
import {
  hasUnresolvedMainserverOwnershipTransfer,
  loadRecoverableMainserverOwnershipTransfers,
  markMainserverMutationReconciliationRequired,
} from './mainserver-ownership-transfer-reconciliation.js';

const state = vi.hoisted(() => ({ query: vi.fn(), withInstanceScopedDb: vi.fn() }));

vi.mock('../iam-account-management/shared.js', () => ({
  withInstanceScopedDb: state.withInstanceScopedDb,
}));

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'journal-1',
  operation_external_id: 'operation-1',
  provider_outcome: 'pending',
  reconciliation_status: 'pending',
  attempt_count: 1,
  completed_steps: ['authorized'],
  completed_at: null,
  resolver_mode: 'shadow',
  candidate_authorization_mode: null,
  candidate_allowed: null,
  shadow_difference: false,
  ...overrides,
});

describe('Mainserver mutation journal', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    state.withInstanceScopedDb.mockImplementation(async (_instanceId, work) =>
      work({ query: state.query })
    );
  });

  it('creates a principal-bound operation with a redacted preimage', async () => {
    state.query.mockResolvedValueOnce({ rows: [row()] });
    await expect(
      beginMainserverMutationJournal({
        instanceId: 'de-musterhausen',
        operationExternalId: 'operation-1',
        actorAccountId: '11111111-1111-4111-8111-111111111111',
        actingPrincipalType: 'organization',
        actingPrincipalId: '22222222-2222-4222-8222-222222222222',
        activeOrganizationId: '22222222-2222-4222-8222-222222222222',
        credentialSource: 'organization',
        credentialFingerprint: 'a'.repeat(64),
        actionId: 'news.delete',
        contentType: 'news.article',
        contentId: 'news-1',
        observedDataProviderId: 'provider-1',
        authorizationMode: 'credential_visible_compatibility',
        resolverMode: 'shadow',
        candidateAuthorizationMode: 'exact',
        candidateAllowed: false,
        shadowDifference: true,
        preimage: { id: 'news-1', dataProviderId: 'provider-1' },
      })
    ).resolves.toMatchObject({ operationExternalId: 'operation-1', attemptCount: 1 });
    expect(state.query).toHaveBeenCalledWith(
      expect.stringContaining('mainserver_mutation_journal_operation_key'),
      expect.arrayContaining([
        'news.delete',
        'news.article',
        'news-1',
        'provider-1',
        'credential_visible_compatibility',
        'shadow',
        'exact',
        false,
        true,
      ])
    );
  });

  it('increments retries through the idempotent operation key', async () => {
    state.query.mockResolvedValueOnce({
      rows: [
        row({
          attempt_count: 2,
          provider_outcome: 'unknown',
          reconciliation_status: 'reconciliation_required',
        }),
      ],
    });
    const result = await beginMainserverMutationJournal({
      instanceId: 'de-musterhausen',
      operationExternalId: 'operation-1',
      actingPrincipalType: 'user',
      actingPrincipalId: '11111111-1111-4111-8111-111111111111',
      credentialSource: 'user',
      credentialFingerprint: 'a'.repeat(64),
      actionId: 'news.update',
      contentType: 'news.article',
      authorizationMode: 'exact',
      resolverMode: 'automatic',
    });
    expect(result.attemptCount).toBe(2);
    expect(result).toMatchObject({
      providerOutcome: 'unknown',
      reconciliationStatus: 'reconciliation_required',
    });
    expect(state.query.mock.calls[0]?.[0]).toContain('attempt_count + 1');
    expect(state.query.mock.calls[0]?.[0]).toContain("THEN 'unknown'");
  });

  it('finalizes success idempotently and merges completed steps', async () => {
    state.query.mockResolvedValueOnce({
      rows: [
        row({
          provider_outcome: 'succeeded',
          reconciliation_status: 'complete',
          completed_steps: ['authorized', 'provider_write', 'tombstone'],
          completed_at: '2026-08-07T10:00:00.000Z',
        }),
      ],
    });
    await expect(
      finalizeMainserverMutationJournal({
        instanceId: 'de-musterhausen',
        operationExternalId: 'operation-1',
        providerOutcome: 'succeeded',
        reconciliationStatus: 'complete',
        completedSteps: ['provider_write', 'tombstone'],
      })
    ).resolves.toMatchObject({ providerOutcome: 'succeeded', reconciliationStatus: 'complete' });
  });

  it('defers successful mutation projection without another provider read', async () => {
    state.query.mockResolvedValueOnce({ rows: [{ deferred: true }] });

    await expect(
      deferMainserverMutationProjection({
        instanceId: 'de-musterhausen',
        operationExternalId: 'operation-1',
      })
    ).resolves.toBe(true);
    expect(state.query).toHaveBeenCalledWith(
      expect.stringContaining("reconciliation_status = 'reconciliation_required'"),
      ['de-musterhausen', 'operation-1', 'mainserver_projection_credential_cooldown']
    );
    expect(state.query.mock.calls[0]?.[0]).toContain('projection_follow_up_deferred');
    expect(state.query.mock.calls[0]?.[0]).toContain("provider_outcome = 'succeeded'");
    expect(state.query.mock.calls[0]?.[0]).toContain(
      "reconciliation_status IN ('complete', 'reconciliation_required')"
    );
    expect(state.query.mock.calls[0]?.[0]).toContain('last_error_code = COALESCE');
    expect(state.query.mock.calls[0]?.[0]).toContain(
      "NOT (completed_steps ? 'projection_history_reconciled')"
    );
  });

  it('reports an already deferred projection idempotently', async () => {
    state.query.mockResolvedValueOnce({ rows: [{ deferred: true }] });

    await expect(
      deferMainserverMutationProjection({
        instanceId: 'de-musterhausen',
        operationExternalId: 'operation-1',
      })
    ).resolves.toBe(true);

    expect(state.query.mock.calls[0]?.[0]).toContain(
      "completed_steps ? 'projection_follow_up_deferred'"
    );
  });

  it('loads an operation without exposing the preimage', async () => {
    state.query.mockResolvedValueOnce({ rows: [row()] });
    await expect(
      loadMainserverMutationJournal({
        instanceId: 'de-musterhausen',
        operationExternalId: 'operation-1',
      })
    ).resolves.toEqual({
      id: 'journal-1',
      operationExternalId: 'operation-1',
      providerOutcome: 'pending',
      reconciliationStatus: 'pending',
      attemptCount: 1,
      completedSteps: ['authorized'],
      resolverMode: 'shadow',
      shadowDifference: false,
    });
  });

  it('binds recovery reads to the exact account, organization and principal', async () => {
    state.query.mockResolvedValueOnce({ rows: [] });
    await expect(
      loadMainserverMutationJournal({
        instanceId: 'de-musterhausen',
        operationExternalId: 'operation-1',
        readScope: {
          actorAccountId: 'account-1',
          activeOrganizationId: null,
          actingPrincipalType: 'user',
        },
      })
    ).resolves.toBeUndefined();
    const [sql, values] = state.query.mock.calls[0]!;
    expect(sql).toContain('actor_account_id = $3::uuid');
    expect(sql).toContain('active_organization_id IS NOT DISTINCT FROM $4::uuid');
    expect(sql).toContain('acting_principal_type = $5');
    expect(sql).toContain(
      "acting_principal_id = CASE WHEN $5 = 'user' THEN $3::uuid ELSE $4::uuid END"
    );
    expect(values).toEqual(['de-musterhausen', 'operation-1', 'account-1', null, 'user']);
    expect(sql).not.toMatch(/INSERT|UPDATE|DELETE/);
  });

  it('annotates the reserved operation with target provider and redacted transfer metadata', async () => {
    state.query.mockResolvedValueOnce({ rows: [] });
    const metadata = {
      coverage: 'studio_mutations',
      sourcePrincipalId: '11111111-1111-4111-8111-111111111111',
      targetPrincipalId: '22222222-2222-4222-8222-222222222222',
      targetBindingVersion: 'binding-1:2026-08-27T09:00:00.000Z',
    };

    await annotateMainserverMutationJournal({
      instanceId: 'de-musterhausen',
      operationExternalId: 'operation-1',
      expectedDataProviderId: 'provider-target',
      metadata,
    });

    expect(state.query).toHaveBeenCalledWith(expect.stringContaining('preimage = COALESCE'), [
      'de-musterhausen',
      'operation-1',
      'provider-target',
      JSON.stringify(metadata),
    ]);
  });

  it('detects unresolved ownership transfers for the exact content', async () => {
    state.query.mockResolvedValueOnce({ rows: [{ unresolved: true }] });

    await expect(
      hasUnresolvedMainserverOwnershipTransfer({
        instanceId: 'de-musterhausen',
        contentType: 'news.article',
        contentId: 'news-1',
        excludeOperationExternalId: 'operation-current',
      })
    ).resolves.toBe(true);

    expect(state.query).toHaveBeenCalledWith(
      expect.stringContaining("action_id = 'content.transferOwnership'"),
      ['de-musterhausen', 'news.article', 'news-1', 'operation-current']
    );
    expect(state.query.mock.calls[0]?.[0]).toContain(
      "reconciliation_status IN ('pending', 'reconciliation_required')"
    );
    expect(state.query.mock.calls[0]?.[0]).toContain('operation_external_id <> $4');
  });

  it('loads provider-confirmed pending and unknown transfers for projection reconciliation', async () => {
    state.query.mockResolvedValueOnce({
      rows: [
        {
          operation_external_id: 'operation-1',
          expected_data_provider_id: 'provider-target',
          target_principal_type: 'organization',
          target_principal_id: '22222222-2222-4222-8222-222222222222',
          actor_account_id: '11111111-1111-4111-8111-111111111111',
          keycloak_subject: 'kc-original',
          display_name_ciphertext: null,
          active_organization_id: '33333333-3333-4333-8333-333333333333',
          acting_principal_type: 'organization',
          credential_fingerprint: 'c'.repeat(64),
        },
      ],
    });

    await expect(
      loadRecoverableMainserverOwnershipTransfers({
        instanceId: 'de-musterhausen',
        contentType: 'news.article',
        contentId: 'news-1',
        currentDataProviderId: 'provider-target',
      })
    ).resolves.toEqual([
      {
        operationExternalId: 'operation-1',
        expectedDataProviderId: 'provider-target',
        actor: {
          instanceId: 'de-musterhausen',
          actorAccountId: '11111111-1111-4111-8111-111111111111',
          keycloakSubject: 'kc-original',
          actorDisplayName: 'kc-original',
          activeOrganizationId: '33333333-3333-4333-8333-333333333333',
          actingPrincipalType: 'organization',
          credentialFingerprint: 'c'.repeat(64),
        },
        targetPrincipal: {
          type: 'organization',
          id: '22222222-2222-4222-8222-222222222222',
        },
      },
    ]);

    expect(state.query).toHaveBeenCalledWith(
      expect.stringContaining('expected_data_provider_id = $4'),
      ['de-musterhausen', 'news.article', 'news-1', 'provider-target']
    );
    expect(state.query.mock.calls[0]?.[0]).toContain(
      "provider_outcome IN ('pending', 'unknown', 'succeeded')"
    );
    expect(state.query.mock.calls[0]?.[0]).not.toContain('UPDATE');
  });

  it('keeps reconciliation open when the journal actor cannot be recovered', async () => {
    state.query.mockResolvedValueOnce({
      rows: [{ actor_account_id: 'removed-account', keycloak_subject: null }],
    });

    await expect(
      loadRecoverableMainserverOwnershipTransfers({
        instanceId: 'de-musterhausen',
        contentType: 'news.article',
        contentId: 'news-1',
        currentDataProviderId: 'provider-target',
      })
    ).rejects.toThrow('content_transfer_original_actor_context_unavailable');
  });

  it('marks a confirmed provider result for local reconciliation', async () => {
    state.query.mockResolvedValueOnce({ rows: [] });

    await markMainserverMutationReconciliationRequired({
      instanceId: 'de-musterhausen',
      operationExternalId: 'operation-1',
      completedStep: 'target_projection_refresh_failed',
      lastErrorCode: 'content_transfer_projection_refresh_failed',
    });

    expect(state.query).toHaveBeenCalledWith(
      expect.stringContaining("reconciliation_status = 'reconciliation_required'"),
      [
        'de-musterhausen',
        'operation-1',
        'target_projection_refresh_failed',
        'content_transfer_projection_refresh_failed',
      ]
    );
    expect(state.query.mock.calls[0]?.[0]).toContain('SELECT DISTINCT');
    expect(state.query.mock.calls[0]?.[0]).toContain('jsonb_agg(step ORDER BY step)');
  });
});
