import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { withExternalContentMutationLock } from './external-content-references.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  beginMainserverMutationJournal,
  finalizeMainserverMutationJournal,
  loadMainserverMutationJournal,
} from './mainserver-mutation-journal.js';
import {
  loadStaticPageOwnership,
  recordStaticPageMutation,
  transferStaticPageOwnership,
} from './static-page-ownership.js';

const databaseUrl = process.env.TEST_STATIC_PAGES_POSTGRES_URL;
const tenant = 'static-pages-test-' + randomUUID();
const otherTenant = 'static-pages-test-' + randomUUID();
const actor = randomUUID();
const otherAccount = randomUUID();
const destination = randomUUID();
const owner = { type: 'account', id: destination } as const;
const identity = { instanceId: tenant, sourceEntityId: randomUUID() };
const mutation = {
  ...identity,
  actorAccountId: actor,
  actorDisplayName: 'Testperson',
  name: 'mitmachen',
  variantId: '4',
  variantIds: ['4', '5'],
  version: null,
  operation: 'adopt',
  initialOwner: owner,
} as const;

describe.skipIf(!databaseUrl)('Static page ownership and journal with PostgreSQL', () => {
  const admin = new Pool({ connectionString: databaseUrl });

  beforeAll(async () => {
    vi.stubEnv('IAM_DATABASE_URL', databaseUrl);
    await admin.query(
      `INSERT INTO iam.instances (id, display_name, primary_hostname, auth_realm, auth_client_id, tenant_admin_client_id)
       SELECT id, id, id || '.test', id, 'studio', 'studio-admin' FROM unnest($1::text[]) AS id;`,
      [[tenant, otherTenant]]
    );
    await admin.query(
      `INSERT INTO iam.accounts (id, keycloak_subject, instance_id, status)
       VALUES ($1::uuid, $1::uuid::text, $4, 'active'), ($2::uuid, $2::uuid::text, $4, 'active'), ($3::uuid, $3::uuid::text, $5, 'active');`,
      [actor, destination, otherAccount, tenant, otherTenant]
    );
  });

  afterAll(async () => {
    await admin.end();
    vi.unstubAllEnvs();
  });

  it('rejects a foreign owner and rolls back an audit failure before binding an old page', async () => {
    const mutationRef = randomUUID();
    await expect(
      recordStaticPageMutation({
        ...mutation,
        mutationRef,
        initialOwner: { type: 'account', id: otherAccount },
      })
    ).rejects.toThrow('ownership_target_not_found');
    expect(await loadStaticPageOwnership(identity)).toBeUndefined();

    const constraint = 'test_static_pages_audit_' + actor.replaceAll('-', '');
    // This constraint changes only the test tenant's future audit inserts.
    await admin.query(
      `ALTER TABLE iam.activity_logs ADD CONSTRAINT ${constraint}
       CHECK (instance_id <> '${tenant}') NOT VALID;`
    );
    try {
      await expect(recordStaticPageMutation({ ...mutation, mutationRef })).rejects.toMatchObject({
        code: '23514',
      });
      expect(await loadStaticPageOwnership(identity)).toBeUndefined();
      const items = await admin.query('SELECT id FROM iam.contents WHERE instance_id = $1;', [
        tenant,
      ]);
      expect(items.rowCount).toBe(0);
    } finally {
      await admin.query(`ALTER TABLE iam.activity_logs DROP CONSTRAINT ${constraint};`);
    }

    const bindingId = await recordStaticPageMutation({ ...mutation, mutationRef });
    expect(await loadStaticPageOwnership(identity)).toMatchObject({
      id: bindingId,
      owner,
      variantIds: ['4', '5'],
    });
    expect(await loadStaticPageOwnership({ ...identity, instanceId: otherTenant })).toBeUndefined();
    await transferStaticPageOwnership({
      instanceId: tenant,
      actorAccountId: actor,
      actorDisplayName: mutation.actorDisplayName,
      contentId: bindingId,
      expectedSourcePrincipal: owner,
      targetPrincipal: { type: 'account', id: actor },
      staticPageVariantIds: ['4', '5'],
    });
    expect(await loadStaticPageOwnership(identity)).toMatchObject({
      owner: { type: 'account', id: actor },
      variantIds: ['4', '5'],
    });
    expect(
      (
        await admin.query(
          'SELECT summary FROM iam.content_history WHERE instance_id = $1 AND content_id = $2;',
          [tenant, bindingId]
        )
      ).rows
    ).toEqual([{ summary: 'Inhaber übertragen' }, { summary: 'Inhaber übertragen' }]);
  });

  it('completes parallel page writes without occupying the IAM pool with lock waiters', async () => {
    const held = new Set<string>();
    const pages = Array.from({ length: 5 }, () => randomUUID());
    await Promise.all(
      [...pages, ...Array.from({ length: 6 }, () => pages[0])].map((referenceId) =>
        withExternalContentMutationLock({
          instanceId: tenant,
          referenceId,
          execute: async () => {
            expect(held.has(referenceId)).toBe(false);
            held.add(referenceId);
            try {
              await loadStaticPageOwnership({ instanceId: tenant, sourceEntityId: referenceId });
            } finally {
              held.delete(referenceId);
            }
          },
        })
      )
    );
  }, 4_000);

  it('persists readback evidence only inside the operation tenant', async () => {
    const operationExternalId = randomUUID();
    const key = { instanceId: tenant, operationExternalId };
    await beginMainserverMutationJournal({
      ...key,
      actorAccountId: actor,
      actingPrincipalType: 'user',
      actingPrincipalId: actor,
      credentialSource: 'user',
      credentialFingerprint: 'a'.repeat(64),
      actionId: 'static-pages.create',
      contentType: 'static-pages.page',
      authorizationMode: 'exact',
      resolverMode: 'automatic',
      preimage: { sourceEntityId: identity.sourceEntityId },
    });
    await finalizeMainserverMutationJournal({
      ...key,
      providerOutcome: 'succeeded',
      reconciliationStatus: 'reconciliation_required',
      completedSteps: ['provider_readback'],
      metadata: { confirmedVariantId: '5' },
    });
    expect(await loadMainserverMutationJournal(key)).toMatchObject({
      providerOutcome: 'succeeded',
      reconciliationStatus: 'reconciliation_required',
    });
    expect(
      await loadMainserverMutationJournal({ ...key, instanceId: otherTenant })
    ).toBeUndefined();
    expect(
      (
        await admin.query(
          'SELECT preimage FROM iam.mainserver_mutation_journal WHERE instance_id = $1 AND operation_external_id = $2;',
          [tenant, operationExternalId]
        )
      ).rows[0]?.preimage
    ).toEqual({ sourceEntityId: identity.sourceEntityId, confirmedVariantId: '5' });
  });
});
