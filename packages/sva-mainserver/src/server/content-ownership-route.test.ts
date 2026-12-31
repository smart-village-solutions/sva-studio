import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentOwnershipAccountSearchError } from '@sva/auth-runtime/server';

const state = vi.hoisted(() => ({
  annotateJournal: vi.fn(),
  hasUnresolvedTransfer: vi.fn(),
  loadExternalContentReference: vi.fn(),
  loadIdentity: vi.fn(),
  loadJournal: vi.fn(),
  listTargets: vi.fn(),
  recordObservation: vi.fn(),
  recordTransferOutcome: vi.fn(),
  readModuleAccess: vi.fn(),
  resolveActorInfo: vi.fn(),
  resolveSource: vi.fn(),
  resolveTarget: vi.fn(),
  validateCsrf: vi.fn(),
  withLock: vi.fn(),
  withTargetLock: vi.fn(),
  authorize: vi.fn(),
  authorizePreflight: vi.fn(),
  finalize: vi.fn(),
  resolveMutationActor: vi.fn(),
  resolveResourceAccess: vi.fn(),
  getNews: vi.fn(),
  getEvent: vi.fn(),
  getPoi: vi.fn(),
  getGenericItem: vi.fn(),
  getSurvey: vi.fn(),
  sessionInstanceId: vi.fn(),
  transfer: vi.fn(),
}));

vi.mock('@sva/auth-runtime/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/auth-runtime/server')>()),
  ...(await import('../../test/content-record-actions.js')),
  annotateMainserverMutationJournal: state.annotateJournal,
  hasUnresolvedMainserverOwnershipTransfer: state.hasUnresolvedTransfer,
  listMainserverOwnershipTargets: state.listTargets,
  loadMainserverMutationJournal: state.loadJournal,
  loadExternalContentReferenceByContentId: state.loadExternalContentReference,
  recordMainserverDataProviderObservation: state.recordObservation,
  readConfiguredPluginTenantAccess: state.readModuleAccess,
  resolveActorInfo: state.resolveActorInfo,
  resolveMainserverOwnershipSource: state.resolveSource,
  resolveMainserverOwnershipTarget: state.resolveTarget,
  validateCsrf: state.validateCsrf,
  withAuthenticatedUser: vi.fn(async (request: Request, callback: (ctx: unknown) => unknown) =>
    callback({
      user: { id: 'kc-actor', instanceId: state.sessionInstanceId(), displayName: 'Actor' },
      activeOrganizationId: undefined,
      request,
    })
  ),
  withMainserverContentOwnershipLock: state.withLock,
  withMainserverOwnershipTargetBindingLock: state.withTargetLock,
}));
vi.mock('./mutation-principal.js', () => ({
  authorizeMainserverActionPreflight: state.authorizePreflight,
  authorizeMainserverExistingContent: state.authorize,
  finalizeMainserverMutation: state.finalize,
  resolveMainserverMutationActor: state.resolveMutationActor,
  resolveMainserverResourceAccess: state.resolveResourceAccess,
}));
vi.mock('./content-ownership-telemetry.js', () => ({
  recordOwnershipTransferOutcome: state.recordTransferOutcome,
}));
vi.mock('./service.js', () => ({
  getSvaMainserverNews: state.getNews,
  getSvaMainserverEvent: state.getEvent,
  getSvaMainserverPoi: state.getPoi,
  getSvaMainserverGenericItem: state.getGenericItem,
  getSvaMainserverSurvey: state.getSurvey,
  loadSvaMainserverDataProviderIdentity: state.loadIdentity,
  transferSvaMainserverContentOwnership: state.transfer,
}));

import {
  dispatchSvaMainserverContentOwnershipRequest as dispatchOwnershipRequest,
  type ContentOwnershipRequestOptions,
} from './content-ownership-route.js';
import { SvaMainserverError } from './errors.js';

// The host's generic type registry, as the app passes it.
const genericTypeOwnership = {
  FAQ: 'faq.faq',
  COCKPIT_CARD: 'cockpit-cards.cockpit-card',
  FeaturedProject: 'projects.project',
  Voucher: 'vouchers.voucher',
  Job: 'jobs.job',
  ConstructionSite: 'construction-sites.construction-site',
} as const;
const dispatchSvaMainserverContentOwnershipRequest = (
  request: Request,
  options: Partial<ContentOwnershipRequestOptions> = {}
) => dispatchOwnershipRequest(request, { genericTypeOwnership, ...options });

const actor = {
  instanceId: 'de-testkommune',
  keycloakSubject: 'kc-actor',
  actorAccountId: '11111111-1111-4111-8111-111111111111',
  actingPrincipalType: 'user',
  credentialFingerprint: 'a'.repeat(64),
  operationExternalId: 'operation-1',
  mutationPrincipalContext: {
    version: 1,
    instanceId: 'de-testkommune',
    actorAccountId: '11111111-1111-4111-8111-111111111111',
    keycloakSubject: 'kc-actor',
    actingPrincipalType: 'user',
    actingPrincipalId: '11111111-1111-4111-8111-111111111111',
    credentialSource: 'user',
    credentialFingerprint: 'a'.repeat(64),
  },
};

const target = {
  principal: { type: 'organization' as const, id: '22222222-2222-4222-8222-222222222222' },
  dataProviderId: 'provider-target',
  dataProviderName: 'Zielorganisation',
  bindingId: 'binding-1',
  bindingVersion: 'binding-1:2026-08-27T09:00:00.000Z',
  connection: {
    instanceId: 'de-testkommune',
    keycloakSubject: 'kc-actor',
    activeOrganizationId: '22222222-2222-4222-8222-222222222222',
    actingPrincipalType: 'organization' as const,
    credentialFingerprint: 'b'.repeat(64),
  },
};

const verificationCandidate = {
  principal: target.principal,
  connection: target.connection,
};

const useTargetResolution = (result: unknown) => {
  state.resolveTarget.mockResolvedValue(result);
};

describe('Mainserver content ownership route', () => {
  beforeEach(() => {
    for (const mock of Object.values(state)) mock.mockReset();
    vi.stubEnv('SVA_DEPLOYMENT_ENVIRONMENT', 'production');
    state.sessionInstanceId.mockReturnValue('de-testkommune');
    delete process.env.SVA_MAINSERVER_CONFIRMED_CAPABILITIES;
    state.hasUnresolvedTransfer.mockResolvedValue(false);
    state.loadJournal.mockResolvedValue(undefined);
    state.loadExternalContentReference.mockResolvedValue(undefined);
    state.resolveActorInfo.mockResolvedValue({ actor: { instanceId: 'de-testkommune' } });
    state.readModuleAccess.mockResolvedValue({ allowed: true });
    state.resolveMutationActor.mockResolvedValue(actor);
    state.resolveSource.mockResolvedValue({
      principal: {
        type: 'account',
        id: '11111111-1111-4111-8111-111111111111',
      },
      dataProviderId: 'provider-source',
      dataProviderName: 'Quelle',
    });
    state.resolveResourceAccess.mockResolvedValue({
      'content.transferOwnership': true,
      'construction-sites.read': true,
      'jobs.read': true,
      'jobs.update': true,
      'projects.read': true,
      'projects.update': true,
      'cockpit-cards.read': true,
      'cockpit-cards.update': true,
      'construction-sites.update': true,
      'news.read': true,
      'news.update': true,
      'generic-items.read': true,
      'generic-items.update': true,
      'faq.read': true,
      'faq.update': true,
      'events.read': true,
      'events.update': true,
      'poi.read': true,
      'poi.update': true,
    });
    state.authorizePreflight.mockResolvedValue(null);
    state.authorize.mockResolvedValue({ authorizationMode: 'exact' });
    state.getNews.mockResolvedValue({
      id: 'news-1',
      title: 'News',
      dataProvider: { id: 'provider-source', name: 'Quelle' },
    });
    state.getSurvey.mockResolvedValue({
      id: 'survey-1',
      contentType: 'surveys.survey',
      dataProvider: { id: 'provider-source', name: 'Quelle' },
    });
    state.listTargets.mockResolvedValue({
      items: [{ principal: target.principal, displayName: 'Zielorganisation' }],
      page: 1,
      pageSize: 10,
      total: 1,
    });
    state.loadIdentity.mockResolvedValue({
      dataProvider: { id: 'provider-target', name: 'Zielorganisation' },
    });
    state.recordObservation.mockResolvedValue({ outcome: 'created' });
    useTargetResolution({ ok: true, target });
    state.validateCsrf.mockReturnValue(null);
    state.withLock.mockImplementation(async ({ execute }: { execute: () => Promise<unknown> }) =>
      execute()
    );
    state.withTargetLock.mockImplementation(
      async ({ execute }: { execute: () => Promise<unknown> }) => execute()
    );
    state.transfer.mockResolvedValue({
      contentType: 'news',
      contentId: 'news-1',
      sourceDataProviderId: 'provider-source',
      targetDataProviderId: 'provider-target',
    });
    state.finalize.mockResolvedValue(undefined);
  });

  afterEach(() => vi.unstubAllEnvs());

  it('reads transfer status only through the actor and principal scoped journal', async () => {
    state.resolveActorInfo.mockResolvedValue({ actor });
    state.loadJournal.mockResolvedValue({
      actionId: 'content.transferOwnership',
      providerOutcome: 'succeeded',
      reconciliationStatus: 'reconciliation_required',
      contentId: 'not-returned',
    });
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request('https://studio.test/api/v1/mainserver/content-ownership/operations/operation-1', {
        headers: { 'x-sva-acting-principal-type': 'user' },
      })
    );
    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({
      data: { providerOutcome: 'succeeded', reconciliationStatus: 'reconciliation_required' },
    });
    expect(state.loadJournal).toHaveBeenCalledWith({
      instanceId: actor.instanceId,
      operationExternalId: actor.operationExternalId,
      readScope: { actorAccountId: actor.actorAccountId, activeOrganizationId: null, actingPrincipalType: 'user' },
    });
    expect(state.getNews).not.toHaveBeenCalled();
    expect(state.transfer).not.toHaveBeenCalled();
  });

  it('does not expose journal entries for another action or actor', async () => {
    state.resolveActorInfo.mockResolvedValue({ actor });
    const read = () => dispatchSvaMainserverContentOwnershipRequest(
      new Request('https://studio.test/api/v1/mainserver/content-ownership/operations/operation-1', {
        headers: { 'x-sva-acting-principal-type': 'user' },
      })
    );
    state.loadJournal.mockResolvedValueOnce({ actionId: 'news.update', providerOutcome: 'succeeded' });
    expect((await read())?.status).toBe(404);
    state.loadJournal.mockResolvedValueOnce(undefined);
    expect((await read())?.status).toBe(404);
  });

  it('stops a duplicate transfer before a second provider read or write', async () => {
    state.loadJournal.mockResolvedValue({ actionId: 'content.transferOwnership', providerOutcome: 'succeeded' });
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request('https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer', {
        method: 'POST',
        body: JSON.stringify({ targetPrincipal: target.principal }),
      })
    );
    expect(response?.status).toBe(409);
    expect(await response?.json()).toMatchObject({ error: 'content_transfer_operation_already_started' });
    expect(state.getNews).not.toHaveBeenCalled();
    expect(state.transfer).not.toHaveBeenCalled();
  });

  it('stops before accessing Mainserver when actor resolution denies a foreign instance', async () => {
    const error = Response.json({ error: 'forbidden' }, { status: 403 });
    state.resolveActorInfo.mockResolvedValue({ error });

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer?instanceId=other-tenant',
        { method: 'POST', body: JSON.stringify({ targetPrincipal: target.principal }) }
      )
    );

    expect(response).toBe(error);
    expect(state.resolveMutationActor).not.toHaveBeenCalled();
    expect(state.getNews).not.toHaveBeenCalled();
    expect(state.loadIdentity).not.toHaveBeenCalled();
    expect(state.annotateJournal).not.toHaveBeenCalled();
    expect(state.transfer).not.toHaveBeenCalled();
  });

  it('returns null for unrelated requests and rejects unsupported methods', async () => {
    await expect(
      dispatchSvaMainserverContentOwnershipRequest(
        new Request('https://studio.test/api/v1/mainserver/news')
      )
    ).resolves.toBeNull();

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/targets',
        { method: 'POST' }
      )
    );
    expect(response?.status).toBe(405);
  });

  it('authorizes supported ownership transfers without runtime configuration', async () => {
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/authorization'
      )
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      data: { canTransfer: true },
    });
    expect(state.resolveMutationActor).toHaveBeenCalled();
  });

  it('lists only server-validated targets after source authorization', async () => {
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/targets?type=organization&page=1&pageSize=10'
      )
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      data: [{ displayName: 'Zielorganisation' }],
      pagination: { total: 1 },
      currentOwner: {
        principal: { type: 'account' },
        displayName: 'Quelle',
      },
    });
    expect(state.resolveResourceAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        actions: ['news.update', 'content.transferOwnership'],
        contentId: 'news-1',
      })
    );
    expect(state.authorize).not.toHaveBeenCalled();
    expect(state.listTargets).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'organization', currentDataProviderId: 'provider-source' })
    );
  });

  it('rejects oversized target searches before querying Keycloak-backed candidates', async () => {
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        `https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/targets?type=account&q=${'a'.repeat(201)}`
      )
    );

    expect(response?.status).toBe(400);
    await expect(response?.json()).resolves.toMatchObject({ error: 'invalid_request' });
    expect(state.listTargets).not.toHaveBeenCalled();
  });

  it('maps Keycloak-backed target search failures to the identity provider contract', async () => {
    state.listTargets.mockRejectedValueOnce(new ContentOwnershipAccountSearchError());

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/targets?type=account&q=Ada'
      )
    );

    expect(response?.status).toBe(503);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'identity_provider_unavailable',
    });
  });

  it('checks transfer authorization without resolving a target page', async () => {
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/authorization'
      )
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      data: { canTransfer: true },
      currentOwner: { displayName: 'Quelle', principalResolution: 'resolved' },
    });
    expect(state.listTargets).not.toHaveBeenCalled();
  });

  it('resolves the target server-side and confirms the provider before success', async () => {
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      )
    );

    expect(response?.status).toBe(200);
    expect(response?.headers.get('x-sva-mainserver-entity-id')).toBe('news-1');
    expect(state.transfer).toHaveBeenCalledWith(
      expect.objectContaining({
        keycloakSubject: 'kc-actor',
        expectedSourceDataProviderId: 'provider-source',
        targetDataProviderId: 'provider-target',
      })
    );
    expect(state.annotateJournal).toHaveBeenCalledWith({
      instanceId: 'de-testkommune',
      operationExternalId: 'operation-1',
      expectedDataProviderId: 'provider-target',
      metadata: expect.objectContaining({
        coverage: 'studio_mutations',
        sourcePrincipalResolution: 'resolved',
        sourcePrincipalType: 'account',
        targetPrincipalType: 'organization',
        sourceDataProviderId: 'provider-source',
        targetDataProviderId: 'provider-target',
        targetBindingVersion: target.bindingVersion,
        targetCredentialFingerprint: target.connection.credentialFingerprint,
      }),
    });
    expect(state.annotateJournal.mock.invocationCallOrder[0]).toBeLessThan(
      state.transfer.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY
    );
    expect(state.withTargetLock).toHaveBeenCalledWith(
      expect.objectContaining({
        target: expect.objectContaining({ bindingVersion: target.bindingVersion }),
      })
    );
    expect(state.finalize).toHaveBeenCalledWith(
      expect.objectContaining({
        providerOutcome: 'succeeded',
        reconciliationStatus: 'reconciliation_required',
        observedDataProviderId: 'provider-target',
        ownershipTransfer: expect.objectContaining({ coverage: 'studio_mutations' }),
      })
    );
  });

  it('verifies and persists a missing target binding only after transfer confirmation', async () => {
    let targetAttempts = 0;
    state.resolveTarget.mockImplementation(async () => {
      targetAttempts += 1;
      return targetAttempts === 1
        ? {
            ok: false,
            code: 'content_transfer_target_binding_missing',
            verificationCandidate,
          }
        : { ok: true, target };
    });

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      )
    );

    expect(response?.status).toBe(200);
    expect(state.loadIdentity).toHaveBeenCalledWith(verificationCandidate.connection);
    expect(state.recordObservation).toHaveBeenCalledWith({
      instanceId: 'de-testkommune',
      principalType: 'organization',
      principalId: target.principal.id,
      credentialFingerprint: target.connection.credentialFingerprint,
      dataProviderId: 'provider-target',
      dataProviderName: 'Zielorganisation',
      evidenceKind: 'identity_endpoint',
    });
    expect(state.loadIdentity.mock.invocationCallOrder[0]).toBeLessThan(
      state.recordObservation.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY
    );
    expect(state.recordObservation.mock.invocationCallOrder[0]).toBeLessThan(
      state.transfer.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY
    );
  });

  it('fails without a provider write when target identity verification is unavailable', async () => {
    useTargetResolution({
      ok: false,
      code: 'content_transfer_target_binding_missing',
      verificationCandidate,
    });
    state.loadIdentity.mockRejectedValueOnce(
      new SvaMainserverError({
        code: 'network_error',
        message: 'Identity unavailable',
        statusCode: 503,
      })
    );

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      )
    );

    expect(response?.status).toBe(503);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'content_transfer_target_verification_failed',
    });
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBeNull();
    expect(state.recordObservation).not.toHaveBeenCalled();
    expect(state.transfer).not.toHaveBeenCalled();
    expect(state.finalize).toHaveBeenCalledWith(
      expect.objectContaining({
        completedSteps: ['target_identity_verification_failed'],
        providerOutcome: 'failed',
        reconciliationStatus: 'complete',
      })
    );
  });

  it('preserves the stable verification error when journal finalization also fails', async () => {
    useTargetResolution({
      ok: false,
      code: 'content_transfer_target_binding_missing',
      verificationCandidate,
    });
    state.loadIdentity.mockRejectedValueOnce(new Error('Identity unavailable'));
    state.finalize.mockRejectedValueOnce(new Error('Journal unavailable'));

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      )
    );

    expect(response?.status).toBe(503);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'content_transfer_target_verification_failed',
    });
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBeNull();
    expect(state.transfer).not.toHaveBeenCalled();
    expect(state.finalize).toHaveBeenCalledOnce();
  });

  it('rejects a conflict discovered while verifying a missing target binding', async () => {
    useTargetResolution({
      ok: false,
      code: 'content_transfer_target_binding_missing',
      verificationCandidate,
    });
    state.recordObservation.mockResolvedValueOnce({ outcome: 'conflict' });

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      )
    );

    expect(response?.status).toBe(409);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'content_transfer_target_binding_conflict',
    });
    expect(state.transfer).not.toHaveBeenCalled();
  });

  it.each([
    ['lock', state.withLock],
    ['journal', state.loadJournal],
    ['source read', state.getNews],
  ] as const)('marks a failed %s as not applied before any provider write', async (stage, failure) => {
    failure.mockRejectedValueOnce(new Error(`${stage} unavailable`));
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST', body: JSON.stringify({ targetPrincipal: target.principal }) }
      )
    );

    expect(response?.status).toBe(500);
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBe('not_applied');
    expect(state.authorize).not.toHaveBeenCalled();
    expect(state.transfer).not.toHaveBeenCalled();
  });

  it('leaves failures after journaling eligible for reconciliation', async () => {
    state.withTargetLock.mockRejectedValueOnce(new Error('target lock unavailable'));
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST', body: JSON.stringify({ targetPrincipal: target.principal }) }
      )
    );

    expect(response?.status).toBe(500);
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBeNull();
    expect(state.authorize).toHaveBeenCalledOnce();
    expect(state.transfer).not.toHaveBeenCalled();
  });

  it('blocks a second write while an earlier transfer needs reconciliation', async () => {
    state.hasUnresolvedTransfer.mockResolvedValueOnce(true);

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      )
    );

    expect(response?.status).toBe(409);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'content_transfer_reconciliation_required',
    });
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBe('not_applied');
    expect(state.authorize).not.toHaveBeenCalled();
    expect(state.finalize).not.toHaveBeenCalled();
    expect(state.transfer).not.toHaveBeenCalled();
  });

  it('denies transfer recovery before reading or reconciling the source', async () => {
    const reconcilePreviousTransfer = vi.fn().mockResolvedValue(undefined);
    state.authorizePreflight.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'forbidden' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      })
    );

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      ),
      { reconcilePreviousTransfer }
    );

    expect(response?.status).toBe(403);
    expect(state.getNews).not.toHaveBeenCalled();
    expect(reconcilePreviousTransfer).not.toHaveBeenCalled();
    expect(state.hasUnresolvedTransfer).not.toHaveBeenCalled();
    expect(state.authorize).not.toHaveBeenCalled();
  });

  it('reconciles a confirmed earlier transfer before checking the write barrier', async () => {
    const reconcilePreviousTransfer = vi.fn().mockResolvedValue(undefined);
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      ),
      { reconcilePreviousTransfer }
    );

    expect(response?.status).toBe(200);
    expect(reconcilePreviousTransfer).toHaveBeenCalledWith({
      instanceId: 'de-testkommune',
      contentType: 'news.article',
      contentId: 'news-1',
      providerEntityId: 'news-1',
      currentDataProviderId: 'provider-source',
    });
    expect(reconcilePreviousTransfer.mock.invocationCallOrder[0]).toBeLessThan(
      state.authorize.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY
    );
    expect(state.hasUnresolvedTransfer).toHaveBeenCalledWith({
      instanceId: 'de-testkommune',
      contentType: 'news.article',
      contentId: 'news-1',
    });
  });

  it('runs recovery before the transferred source is re-authorized', async () => {
    const reconcilePreviousTransfer = vi.fn().mockResolvedValue(undefined);
    state.authorize.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'data_provider_mismatch' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      })
    );

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      ),
      { reconcilePreviousTransfer }
    );

    expect(response?.status).toBe(403);
    expect(reconcilePreviousTransfer).toHaveBeenCalledOnce();
    expect(reconcilePreviousTransfer.mock.invocationCallOrder[0]).toBeLessThan(
      state.authorize.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY
    );
    expect(state.transfer).not.toHaveBeenCalled();
  });

  it('keeps provider success when journal finalization fails', async () => {
    state.finalize.mockRejectedValueOnce(new Error('database unavailable'));

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      )
    );

    expect(response?.status).toBe(200);
    expect(state.transfer).toHaveBeenCalledOnce();
  });

  it('fails closed for unsupported surveys without resolving a mutation actor', async () => {
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/surveys.survey/survey-1/targets'
      )
    );
    expect(response?.status).toBe(409);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'content_transfer_type_unsupported',
    });
    expect(state.resolveMutationActor).not.toHaveBeenCalled();
  });

  it('returns the current survey owner while keeping transfer unsupported', async () => {
    state.resolveSource.mockResolvedValueOnce(undefined);

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/surveys.survey/survey-1/authorization'
      )
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      data: { canTransfer: false },
      currentOwner: { displayName: 'Quelle', principalResolution: 'unresolved' },
    });
    expect(state.resolveMutationActor).toHaveBeenCalled();
    expect(state.resolveResourceAccess).not.toHaveBeenCalled();
  });

  it('marks an ambiguous provider outcome for reconciliation', async () => {
    state.transfer.mockRejectedValue(new Error('network'));
    state.getNews
      .mockResolvedValueOnce({ id: 'news-1', dataProvider: { id: 'provider-source' } })
      .mockResolvedValueOnce({ id: 'news-1', dataProvider: { id: 'provider-source' } })
      .mockRejectedValueOnce(new Error('target unavailable'))
      .mockRejectedValueOnce(new Error('source unavailable'));

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      )
    );

    expect(response?.status).toBe(409);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'content_transfer_reconciliation_required',
    });
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBeNull();
    expect(state.finalize).toHaveBeenCalledWith(
      expect.objectContaining({
        providerOutcome: 'unknown',
        reconciliationStatus: 'reconciliation_required',
      })
    );
  });

  it.each([
    'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1',
    'https://studio.test/api/v1/mainserver/content-ownership/unknown/news-1/targets',
    'https://studio.test/api/v1/mainserver/content-ownership/news.article//targets',
    'https://studio.test/api/v1/mainserver/content-ownership/%E0%A4%A/news-1/targets',
  ])('ignores malformed ownership route %s', async (url) => {
    await expect(
      dispatchSvaMainserverContentOwnershipRequest(new Request(url))
    ).resolves.toBeNull();
  });

  it('rejects a transfer GET and forwards actor resolution responses', async () => {
    const wrongMethod = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer'
      )
    );
    expect(wrongMethod?.status).toBe(405);

    const actorError = new Response('actor unavailable', { status: 503 });
    state.resolveMutationActor.mockResolvedValueOnce(actorError);
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/targets'
      )
    );
    expect(response).toBe(actorError);
  });

  it('fails closed when the source DataProvider or transfer access cannot be resolved', async () => {
    state.getNews.mockResolvedValueOnce({ id: 'news-1', dataProvider: null });
    let response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/targets'
      )
    );
    expect(response?.status).toBe(409);

    state.resolveResourceAccess
      .mockResolvedValueOnce({ 'news.read': true })
      .mockResolvedValueOnce({ 'content.transferOwnership': false });
    response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/targets'
      )
    );
    expect(response?.status).toBe(403);
  });

  it('denies target lookup and hides transfer when Update excludes the source', async () => {
    state.resolveResourceAccess.mockResolvedValue({
      'news.read': true,
      'news.update': false,
      'content.transferOwnership': true,
    });
    const url = 'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/';
    const result = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(url + 'authorization')
    );
    await expect(result?.json()).resolves.toMatchObject({ data: { canTransfer: false } });
    expect(
      (await dispatchSvaMainserverContentOwnershipRequest(new Request(url + 'targets')))?.status
    ).toBe(403);
    expect(state.listTargets).not.toHaveBeenCalled();
  });

  it('authorizes an orphaned source when the actor has transfer access', async () => {
    state.resolveSource.mockResolvedValueOnce(undefined);

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/authorization'
      )
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      data: { canTransfer: true },
      currentOwner: { displayName: 'Quelle', principalResolution: 'unresolved' },
    });
    expect(state.resolveResourceAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        requireAllScopeActions: ['news.read', 'news.update', 'content.transferOwnership'],
        forceExactScopeActions: ['news.read', 'news.update', 'content.transferOwnership'],
      })
    );
  });

  it('returns the failed owner resolution independently of scoped transfer access', async () => {
    state.resolveSource.mockRejectedValueOnce(new Error('database unavailable'));
    state.resolveResourceAccess
      .mockResolvedValueOnce({ 'news.read': true })
      .mockResolvedValueOnce({ 'content.transferOwnership': false });

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/authorization'
      )
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      data: { canTransfer: false },
      currentOwner: { displayName: 'Quelle', principalResolution: 'failed' },
    });
  });

  it('keeps source-principal enrichment failures out of the authorization gate', async () => {
    state.resolveSource.mockRejectedValueOnce(new Error('database unavailable'));

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/authorization'
      )
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      data: { canTransfer: true },
      currentOwner: { displayName: 'Quelle', principalResolution: 'failed' },
    });
  });

  it('transfers an orphaned source with the authorized actor credentials', async () => {
    state.resolveSource.mockResolvedValue(undefined);

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      )
    );

    expect(response?.status).toBe(200);
    expect(state.transfer).toHaveBeenCalledWith(
      expect.objectContaining({
        keycloakSubject: 'kc-actor',
        expectedSourceDataProviderId: 'provider-source',
        targetDataProviderId: 'provider-target',
      })
    );
    expect(state.authorize).toHaveBeenCalledWith(
      expect.objectContaining({
        requiredAccessScope: 'all',
        forceExactScopeAuthorization: true,
      })
    );
    expect(state.annotateJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.not.objectContaining({
          sourcePrincipalType: expect.anything(),
          sourcePrincipalId: expect.anything(),
        }),
      })
    );
    expect(state.annotateJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ sourcePrincipalResolution: 'unresolved' }),
      })
    );
  });

  it.each([
    ['content_transfer_identity_conflict', 409, 'provider_write_rejected'],
    ['content_transfer_provider_rejected', 409, 'provider_write_rejected'],
    ['content_transfer_write_unavailable', 503, 'provider_write_not_sent'],
  ] as const)(
    'finalizes %s without reading the target',
    async (code, statusCode, completedStep) => {
      state.transfer.mockRejectedValueOnce(
        new SvaMainserverError({
          code,
          message: 'Transfer konnte nicht ausgeführt werden.',
          statusCode,
        })
      );

      const response = await dispatchSvaMainserverContentOwnershipRequest(
        new Request(
          'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ targetPrincipal: target.principal }),
          }
        )
      );

      expect(response?.status).toBe(statusCode);
      expect(state.getNews).not.toHaveBeenCalledWith(
        expect.objectContaining({ activeOrganizationId: target.connection.activeOrganizationId })
      );
      expect(state.finalize).toHaveBeenCalledWith(
        expect.objectContaining({
          providerOutcome: 'failed',
          reconciliationStatus: 'complete',
          completedSteps: [completedStep],
        })
      );
    }
  );

  it('distinguishes failed source enrichment in the transfer audit', async () => {
    state.resolveSource.mockRejectedValueOnce(new Error('database unavailable'));

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      )
    );

    expect(response?.status).toBe(200);
    expect(state.annotateJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ sourcePrincipalResolution: 'failed' }),
      })
    );
  });

  it('records the actual authorization error instead of a permission denial', async () => {
    state.authorize.mockResolvedValueOnce(
      Response.json(
        { error: 'database_unavailable', message: 'Berechtigungen konnten nicht geprüft werden.' },
        { status: 503 }
      )
    );

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      )
    );

    expect(response?.status).toBe(503);
    expect(state.recordTransferOutcome).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'rejected', errorCode: 'database_unavailable' })
    );
  });

  it('transfers an orphaned source to the authorized actor account', async () => {
    const actorTarget = {
      ...target,
      principal: { type: 'account' as const, id: actor.actorAccountId },
      dataProviderName: 'Actor',
      connection: {
        instanceId: actor.instanceId,
        keycloakSubject: actor.keycloakSubject,
        actingPrincipalType: 'user' as const,
        credentialFingerprint: actor.credentialFingerprint,
      },
    };
    state.resolveSource.mockResolvedValue(undefined);
    useTargetResolution({ ok: true, target: actorTarget });

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: actorTarget.principal }),
        }
      )
    );

    expect(response?.status).toBe(200);
    expect(state.transfer).toHaveBeenCalledWith(
      expect.objectContaining({
        keycloakSubject: 'kc-actor',
        expectedSourceDataProviderId: 'provider-source',
        targetDataProviderId: 'provider-target',
      })
    );
  });

  it('normalizes target pagination, search and owner fallback values', async () => {
    state.resolveSource.mockResolvedValueOnce({
      principal: { type: 'organization', id: 'organization-source' },
      dataProviderId: 'provider-source',
    });
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/targets?type=account&page=-2&pageSize=200&q=%20Target%20'
      )
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      currentOwner: { displayName: 'Quelle' },
    });
    expect(state.listTargets).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, pageSize: 50, search: 'Target' })
    );

    const invalidType = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/targets?type=service'
      )
    );
    expect(invalidType?.status).toBe(400);
  });

  it.each([
    ['events.event-record', 'event-1', 'getEvent'],
    ['poi.point-of-interest', 'poi-1', 'getPoi'],
    ['generic-items.generic-item', 'generic-1', 'getGenericItem'],
    ['faq.faq', 'faq-1', 'getGenericItem'],
    ['cockpit-cards.cockpit-card', 'card-1', 'getGenericItem'],
    ['projects.project', 'project-1', 'getGenericItem'],
  ] as const)('loads %s ownership through its Mainserver collection', async (type, id, getter) => {
    const genericType =
      type === 'faq.faq'
        ? 'FAQ'
        : type === 'cockpit-cards.cockpit-card'
          ? 'COCKPIT_CARD'
          : type === 'projects.project'
            ? 'FeaturedProject'
            : 'INFO';
    state[getter].mockResolvedValue({ id, dataProvider: { id: 'provider-source' }, genericType });
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        `https://studio.test/api/v1/mainserver/content-ownership/${type}/${id}/authorization`
      )
    );
    expect(response?.status).toBe(200);
    expect(state[getter]).toHaveBeenCalled();
  });

  it('rejects a generic item that belongs to a reserved subtype', async () => {
    state.getGenericItem.mockResolvedValueOnce({
      id: 'generic-1',
      dataProvider: { id: 'provider-source' },
      genericType: 'FAQ',
    });

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/generic-items.generic-item/generic-1/authorization'
      )
    );

    expect(response?.status).toBe(404);
    expect(state.resolveResourceAccess).not.toHaveBeenCalled();
  });

  it.each([
    ['generic-items.generic-item', 'ConstructionSite', 404],
    ['generic-items.generic-item', 'Job', 404],
    ['generic-items.generic-item', 'UNREGISTERED', 200],
    ['faq.faq', 'COCKPIT_CARD', 404],
    ['faq.faq', 'FAQ', 200],
  ] as const)(
    'matches %s ownership to %s items through the generic type registry',
    async (contentType, genericType, status) => {
      state.getGenericItem.mockResolvedValueOnce({
        id: 'generic-1',
        dataProvider: { id: 'provider-source' },
        genericType,
      });

      const response = await dispatchSvaMainserverContentOwnershipRequest(
        new Request(
          `https://studio.test/api/v1/mainserver/content-ownership/${contentType}/generic-1/authorization`
        )
      );

      expect(response?.status).toBe(status);
    }
  );

  it.each(['Voucher', 'Job', 'ConstructionSite'])(
    'keeps %s items off the generic items ownership route even without their plugin',
    async (genericType) => {
      state.getGenericItem.mockResolvedValueOnce({
        id: 'generic-1',
        dataProvider: { id: 'provider-source' },
        genericType,
      });

      const response = await dispatchSvaMainserverContentOwnershipRequest(
        new Request(
          'https://studio.test/api/v1/mainserver/content-ownership/generic-items.generic-item/generic-1/authorization'
        ),
        { genericTypeOwnership: {} }
      );

      expect(response?.status).toBe(404);
    }
  );

  it('treats a generic type as plain generic item when no installed plugin owns it', async () => {
    state.getGenericItem.mockResolvedValueOnce({
      id: 'generic-1',
      dataProvider: { id: 'provider-source' },
      genericType: 'FAQ',
    });

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/generic-items.generic-item/generic-1/authorization'
      ),
      { genericTypeOwnership: {} }
    );

    expect(response?.status).toBe(200);
  });

  it('uses the Mainserver source id for projected projects', async () => {
    state.loadExternalContentReference.mockResolvedValueOnce({
      sourceEntityId: 'project-source-1',
    });
    state.getGenericItem.mockResolvedValueOnce({
      id: 'project-source-1',
      dataProvider: { id: 'provider-source' },
      genericType: 'FeaturedProject',
    });

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/projects.project/project-local-1/authorization'
      )
    );

    expect(response?.status).toBe(200);
    expect(state.getGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({ genericItemId: 'project-source-1' })
    );
  });

  it.each([
    ['construction-sites.construction-site', 'construction-sites.read', 'ConstructionSite'],
    ['jobs.job', 'jobs.read', 'Job'],
  ] as const)(
    'checks the exact read permission before showing %s ownership',
    async (contentType, action, genericType) => {
      state.getGenericItem.mockResolvedValue({
        id: '42',
        genericType,
        dataProvider: { id: 'provider-source' },
      });
      const url = `https://studio.test/api/v1/mainserver/content-ownership/${contentType}/42`;
      state.resolveResourceAccess.mockResolvedValue({
        [action]: false,
        'content.transferOwnership': true,
      });

      for (const operation of ['authorization', 'targets']) {
        const denied = await dispatchSvaMainserverContentOwnershipRequest(
          new Request(`${url}/${operation}`)
        );
        expect(denied?.status).toBe(403);
        await expect(denied?.json()).resolves.not.toHaveProperty('currentOwner');
      }
      expect(state.resolveSource).not.toHaveBeenCalled();
      expect(state.listTargets).not.toHaveBeenCalled();
      expect(state.resolveResourceAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          contentType,
          contentId: '42',
          actions: [action],
          forceExactScopeActions: [action],
        })
      );

      state.resolveResourceAccess.mockResolvedValue({
        [action]: true,
        'content.transferOwnership': false,
      });
      const allowed = await dispatchSvaMainserverContentOwnershipRequest(
        new Request(`${url}/authorization`)
      );
      expect(allowed?.status).toBe(200);
      await expect(allowed?.json()).resolves.toMatchObject({
        data: { canTransfer: false },
        currentOwner: { displayName: 'Quelle' },
      });
    }
  );

  it.each([
    ['construction-sites.construction-site', 'construction-sites', 'ConstructionSite'],
    ['jobs.job', 'jobs', 'Job'],
  ] as const)(
    'transfers %s as a GenericItem through its active module',
    async (contentType, moduleId, genericType) => {
      state.getGenericItem.mockResolvedValue({
        id: '42',
        genericType,
        dataProvider: { id: 'provider-source' },
      });
      state.transfer.mockResolvedValue({
        contentType: 'generic-item',
        contentId: '42',
        sourceDataProviderId: 'provider-source',
        targetDataProviderId: 'provider-target',
      });
      const url = `https://studio.test/api/v1/mainserver/content-ownership/${contentType}/42`;
      const preflight = await dispatchSvaMainserverContentOwnershipRequest(
        new Request(`${url}/authorization`)
      );
      await expect(preflight?.json()).resolves.toMatchObject({ data: { canTransfer: true } });
      expect(state.resolveResourceAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          contentType,
          actions: [moduleId + '.update', 'content.transferOwnership'],
        })
      );

      const response = await dispatchSvaMainserverContentOwnershipRequest(
        new Request(`${url}/transfer`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        })
      );

      expect(response?.status).toBe(200);
      expect(response?.headers.get('x-sva-mainserver-entity-id')).toBe('42');
      expect(state.readModuleAccess).toHaveBeenCalledWith('de-testkommune', moduleId);
      expect(state.authorize).toHaveBeenCalledWith(
        expect.objectContaining({ contentType, action: 'content.transferOwnership' })
      );
      expect(state.transfer).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          content: { type: 'generic-item', id: '42' },
          expectedSourceDataProviderId: 'provider-source',
          targetDataProviderId: 'provider-target',
        })
      );
    }
  );

  it.each(['construction-sites.construction-site', 'jobs.job'])(
    'rejects transfer of %s before reading the provider when the module is disabled',
    async (contentType) => {
      state.readModuleAccess.mockResolvedValue({ allowed: false });
      const response = await dispatchSvaMainserverContentOwnershipRequest(
        new Request(
          `https://studio.test/api/v1/mainserver/content-ownership/${contentType}/42/transfer`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ targetPrincipal: target.principal }),
          }
        )
      );

      expect(response?.status).toBe(403);
      expect(state.getGenericItem).not.toHaveBeenCalled();
      expect(state.transfer).not.toHaveBeenCalled();
    }
  );

  it.each(['construction-sites.construction-site', 'jobs.job'])(
    'rejects transfer of %s without content.transferOwnership',
    async (contentType) => {
      state.authorizePreflight.mockResolvedValue(new Response(null, { status: 403 }));
      const response = await dispatchSvaMainserverContentOwnershipRequest(
        new Request(
          `https://studio.test/api/v1/mainserver/content-ownership/${contentType}/42/transfer`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ targetPrincipal: target.principal }),
          }
        )
      );

      expect(response?.status).toBe(403);
      expect(state.getGenericItem).not.toHaveBeenCalled();
      expect(state.transfer).not.toHaveBeenCalled();
    }
  );

  it('does not expose a standalone voucher transfer route', async () => {
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/vouchers.voucher/42/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      )
    );

    expect(response).toBeNull();
    expect(state.transfer).not.toHaveBeenCalled();
  });

  it('returns the Mainserver source id after transferring a projected project', async () => {
    const reconcilePreviousTransfer = vi.fn().mockResolvedValue(undefined);
    state.loadExternalContentReference.mockResolvedValue({
      sourceEntityId: 'project-source-1',
    });
    state.getGenericItem.mockResolvedValue({
      id: 'project-source-1',
      dataProvider: { id: 'provider-source' },
      genericType: 'FeaturedProject',
    });

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/projects.project/project-local-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ targetPrincipal: target.principal }),
        }
      ),
      { reconcilePreviousTransfer }
    );

    expect(response?.status).toBe(200);
    expect(response?.headers.get('x-sva-mainserver-entity-id')).toBe('project-source-1');
    await expect(response?.json()).resolves.toMatchObject({
      data: { contentId: 'project-source-1' },
    });
    expect(reconcilePreviousTransfer).toHaveBeenCalledWith({
      instanceId: 'de-testkommune',
      contentType: 'projects.project',
      contentId: 'project-local-1',
      providerEntityId: 'project-source-1',
      currentDataProviderId: 'provider-source',
    });
  });

  it.each([
    [null, 400],
    [{ targetPrincipal: { type: 'service', id: target.principal.id } }, 400],
    [{ targetPrincipal: { type: 'organization', id: 'not-a-uuid' } }, 400],
    [{ targetPrincipal: target.principal, extra: true }, 400],
  ])('rejects invalid transfer payload %#', async (body, status) => {
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: body === null ? 'null' : JSON.stringify(body),
        }
      )
    );
    expect(response?.status).toBe(status);
  });

  it('returns csrf, authorization, source and unchanged-target transfer conflicts', async () => {
    const csrf = new Response('csrf', { status: 403 });
    state.validateCsrf.mockReturnValueOnce(csrf);
    let response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST', body: JSON.stringify({ targetPrincipal: target.principal }) }
      )
    );
    expect(response).toBe(csrf);

    state.getNews.mockResolvedValueOnce({ id: 'news-1', dataProvider: null });
    response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST', body: JSON.stringify({ targetPrincipal: target.principal }) }
      )
    );
    expect(response?.status).toBe(409);

    const denied = new Response('denied', { status: 403 });
    state.authorize.mockResolvedValueOnce(denied);
    response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST', body: JSON.stringify({ targetPrincipal: target.principal }) }
      )
    );
    expect(response).toBe(denied);

    useTargetResolution({
      ok: true,
      target: { ...target, dataProviderId: 'provider-source' },
    });
    response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST', body: JSON.stringify({ targetPrincipal: target.principal }) }
      )
    );
    expect(response?.status).toBe(409);
  });

  it.each([
    ['content_transfer_target_invalid', 400],
    ['content_transfer_target_credentials_missing', 409],
    ['content_transfer_target_binding_conflict', 409],
    ['database_unavailable', 503],
  ] as const)('maps target resolution error %s', async (code, status) => {
    useTargetResolution({ ok: false, code });
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST', body: JSON.stringify({ targetPrincipal: target.principal }) }
      )
    );
    expect(response?.status).toBe(status);
  });

  it('maps a changed target binding to a deterministic conflict', async () => {
    state.withTargetLock.mockRejectedValueOnce(
      new Error('content_transfer_target_binding_changed')
    );
    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST', body: JSON.stringify({ targetPrincipal: target.principal }) }
      )
    );
    expect(response?.status).toBe(409);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'content_transfer_target_binding_conflict',
    });
  });

  it('accepts a transfer confirmed by the target reread after a provider error', async () => {
    state.transfer.mockRejectedValueOnce(new Error('network'));
    state.getNews
      .mockResolvedValueOnce({ id: 'news-1', dataProvider: { id: 'provider-source' } })
      .mockResolvedValueOnce({ id: 'news-1', dataProvider: { id: 'provider-target' } });

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST', body: JSON.stringify({ targetPrincipal: target.principal }) }
      )
    );
    expect(response?.status).toBe(200);
    expect(state.finalize).toHaveBeenCalledWith(
      expect.objectContaining({
        completedSteps: ['target_reread_confirmed'],
        reconciliationStatus: 'reconciliation_required',
      })
    );
  });

  it('keeps target-reread success when journal finalization fails', async () => {
    state.transfer.mockRejectedValueOnce(new Error('network'));
    state.finalize.mockRejectedValueOnce(new Error('database unavailable'));
    state.getNews
      .mockResolvedValueOnce({ id: 'news-1', dataProvider: { id: 'provider-source' } })
      .mockResolvedValueOnce({ id: 'news-1', dataProvider: { id: 'provider-target' } });

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST', body: JSON.stringify({ targetPrincipal: target.principal }) }
      )
    );

    expect(response?.status).toBe(200);
  });

  it('keeps the journal open if the target still sees the source after a timeout', async () => {
    state.transfer.mockRejectedValueOnce(
      new SvaMainserverError({ code: 'network_error', message: 'timeout', statusCode: 503 })
    );
    state.getNews
      .mockResolvedValueOnce({ id: 'news-1', dataProvider: { id: 'provider-source' } })
      .mockResolvedValueOnce({ id: 'news-1', dataProvider: { id: 'provider-source' } });

    const response = await dispatchSvaMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST', body: JSON.stringify({ targetPrincipal: target.principal }) }
      )
    );
    expect(response?.status).toBe(409);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'content_transfer_reconciliation_required',
    });
    expect(state.finalize).toHaveBeenCalledWith(
      expect.objectContaining({
        providerOutcome: 'unknown',
        reconciliationStatus: 'reconciliation_required',
      })
    );
  });
});
