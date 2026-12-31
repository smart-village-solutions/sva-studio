import {
  constructionSiteInputSchema as browserSchema,
  createConstructionSiteDefaults as browserDefaults,
} from '@sva/plugin-construction-sites';
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  constructionSiteInputSchema,
  type ConstructionSiteRecord,
} from './construction-sites-contract.js';
import { constructionSiteFingerprint } from './construction-sites-snapshot.js';

const state = vi.hoisted(() => ({
  deny: new Set<string>(),
  actorFailure: undefined as Response | undefined,
  csrf: false,
  credential: 'credential-1',
  entries: new Map<string, { hash: string; body?: unknown }>(),
  get: vi.fn(),
  generic: vi.fn(),
  remove: vi.fn(),
  write: vi.fn(),
  prepare: vi.fn(),
  recover: vi.fn(),
  finalize: vi.fn(),
  categories: vi.fn(),
  resourceAccess: vi.fn(),
  authorizeExisting: vi.fn(),
  replaceGalleryReferences: vi.fn(),
  replaceReferences: vi.fn(),
  claimGalleryWrite: vi.fn(),
  reserveGallery: vi.fn(),
  settleGallery: vi.fn(),
  wasGalleryRejected: vi.fn(),
  completeGallery: vi.fn(),
  asset: vi.fn(),
}));
const actor = () => ({
  instanceId: 'tenant-1',
  keycloakSubject: 'subject-1',
  actorAccountId: 'account-1',
  operationExternalId: '4f392d13-2d02-4c24-845b-109bddbc5ff0',
  actingPrincipalType: 'user',
  credentialFingerprint: state.credential,
  mutationPrincipalContext: { actingPrincipalType: 'user' },
});
vi.mock('@sva/auth-runtime/server', async (original) => ({
  isMediaAssetReady: (await original<typeof import('@sva/auth-runtime/server')>())
    .isMediaAssetReady,
  readMainserverScopeResolverMode: () => 'shadow',
  withAuthenticatedUser: (_request: Request, callback: (ctx: unknown) => unknown) =>
    callback({ user: { instanceId: 'tenant-1', id: 'subject-1' } }),
  authorizeContentPrimitiveForUser: ({ action }: { action: string }) =>
    Promise.resolve(
      state.deny.has(action)
        ? { ok: false, status: 403, error: 'forbidden', message: 'forbidden' }
        : { ok: true, actor: { instanceId: 'tenant-1', keycloakSubject: 'subject-1' } }
    ),
  authorizeMediaPrimitiveForUser: ({ action }: { action: string }) =>
    Promise.resolve(
      state.deny.has(action)
        ? { ok: false, status: 403, error: 'forbidden', message: 'forbidden' }
        : { ok: true, actor: { instanceId: 'tenant-1' } }
    ),
  validateCsrf: () => (state.csrf ? {} : null),
  withExternalContentMutationLock: ({ execute }: { execute: () => unknown }) => execute(),
  reserveMainserverGalleryWrite: state.reserveGallery,
  settleMainserverGalleryWrite: state.settleGallery,
  wasMainserverGalleryWriteRejected: state.wasGalleryRejected,
  withMediaService: (_id: string, callback: (service: unknown) => unknown) =>
    callback({
      getAssetById: state.asset,
      replaceGalleryReferences: state.replaceGalleryReferences,
      claimEditorialMediaWrite: state.claimGalleryWrite,
      completeGalleryContentSaveOperation: state.completeGallery,
    }),
  reserveIdempotency: async (input: {
    endpoint: string;
    idempotencyKey: string;
    payloadHash: string;
  }) => {
    const key = `${input.endpoint}:${input.idempotencyKey}`;
    const entry = state.entries.get(key);
    if (!entry) {
      state.entries.set(key, { hash: input.payloadHash });
      return { status: 'reserved' };
    }
    if (entry.hash !== input.payloadHash) return { status: 'conflict' };
    return entry.body
      ? { status: 'replay', responseBody: entry.body, responseStatus: 200 }
      : { status: 'conflict' };
  },
  completeIdempotency: async (input: {
    endpoint: string;
    idempotencyKey: string;
    responseBody: unknown;
  }) => {
    const entry = state.entries.get(`${input.endpoint}:${input.idempotencyKey}`);
    if (entry) entry.body = input.responseBody;
  },
}));
vi.mock('@sva/server-runtime', async (original) => ({
  ...(await original<typeof import('@sva/server-runtime')>()),
  createSdkLogger: () => ({ warn: vi.fn(), info: vi.fn(), debug: vi.fn(), error: vi.fn() }),
}));
vi.mock('./content-route-context.js', async (original) => ({
  ...(await original<typeof import('./content-route-context.js')>()),
  withMainserverContextBinding: (response: Response) => response,
}));
vi.mock('./mutation-principal-actor.js', () => ({
  resolveMainserverResourceActorOrResponse: async () => actor(),
}));
vi.mock('./mutation-principal.js', () => ({
  runMainserverMutationWithFailureFinalization: ({
    operation,
  }: {
    operation: () => Promise<Response>;
  }) => operation(),
  resolveMainserverMutationActor: () => state.actorFailure ?? actor(),
  resolveMainserverResourceActor: () => actor(),
  resolveMainserverResourceAccess: (input: unknown) => state.resourceAccess(input),
  authorizeMainserverCreateForPrincipal: async () => ({}),
  authorizeMainserverExistingContent: (input: unknown) => state.authorizeExisting(input),
  finalizeMainserverMutation: (input: unknown) => state.finalize(input),
  recordCreatedMainserverDataProvider: async () => ({ outcome: 'observed' }),
  resolveMainserverVisibilityAction: () => undefined,
  toMainserverAdditionalActions: () => [],
}));
vi.mock('./service.js', () => ({
  getSvaMainserverGenericItem: state.generic,
  deleteSvaMainserverGenericItem: state.remove,
  listSvaMainserverCategories: (...args: unknown[]) => state.categories(...args),
  getSvaMainserverConstructionSite: (...args: unknown[]) => state.get(...args),
  prepareSvaMainserverConstructionSite: (...args: unknown[]) => state.prepare(...args),
  writeSvaMainserverConstructionSite: (...args: unknown[]) => state.write(...args),
  recoverSvaMainserverConstructionSite: (...args: unknown[]) => state.recover(...args),
}));
import { dispatchSvaMainserverConstructionSitesRequest as dispatch } from './construction-sites-route.js';

const base = 'https://studio.test/api/v1/mainserver/construction-sites';
const input = () => ({ ...browserDefaults('2026-11-01'), title: 'Brücke' });
const record = (id = '42'): ConstructionSiteRecord => ({
  id,
  title: 'Brücke',
  genericType: 'ConstructionSite',
  visible: false,
  updatedAt: '2026-11-01T12:00:00Z',
  input: input(),
  contentFingerprint: 'a'.repeat(64),
  dataProvider: { id: 'provider-1' },
});
const item = { id: '42', title: 'Brücke', payload: { preserved: true } };
const request = (body: unknown, id?: string) =>
  new Request(id ? `${base}/${id}` : base, {
    method: id ? 'PATCH' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  vi.clearAllMocks();
  state.wasGalleryRejected.mockReset().mockResolvedValue(false);
  state.reserveGallery.mockReset().mockImplementation((_input, execute) =>
    execute({
      getAssetById: state.asset,
      replaceGalleryReferences: state.replaceGalleryReferences,
      claimEditorialMediaWrite: state.claimGalleryWrite,
      completeGalleryContentSaveOperation: state.completeGallery,
    })
  );
  state.settleGallery.mockReset().mockImplementation(async (_input, _outcome, execute) => {
    await execute({
      replaceReferences: state.replaceReferences,
      ...{
        getAssetById: state.asset,
        replaceGalleryReferences: state.replaceGalleryReferences,
        claimEditorialMediaWrite: state.claimGalleryWrite,
        completeGalleryContentSaveOperation: state.completeGallery,
      },
      releaseEditorialMediaWrite: async () => true,
    });
    return true;
  });

  state.deny.clear();
  state.actorFailure = undefined;
  state.entries.clear();
  state.csrf = false;
  state.credential = 'credential-1';
  state.categories.mockResolvedValue([
    { id: '1', name: 'Verkehr', dataTypes: ['generic_item_construction_site'] },
  ]);
  state.asset.mockResolvedValue({
    visibility: 'public',
    uploadStatus: 'processed',
    processingStatus: 'ready',
    lifecycleStatus: 'active',
  });
  state.get.mockResolvedValue({ data: record(), item });
  state.prepare.mockImplementation((site, _operationId, existing) => ({
    ...(existing ? { id: existing.id } : {}),
    expected: { title: site.title, visible: site.visible },
    previousMediaIds: [],
  }));
  state.write.mockResolvedValue(record());
  state.recover.mockResolvedValue(record());
  state.finalize.mockResolvedValue(undefined);
  state.resourceAccess.mockImplementation(({ actions }) =>
    Object.fromEntries(actions.map((action: string) => [action, !state.deny.has(action)]))
  );
  state.authorizeExisting.mockImplementation(({ action }: { action: string }) =>
    state.deny.has(action) ? new Response(null, { status: 403 }) : {}
  );
});
describe('construction-sites HTTP contract', () => {
  it('does not claim unrelated routes and rejects collection DELETE', async () => {
    expect(await dispatch(new Request('https://studio.test/other'))).toBeNull();
    expect((await dispatch(new Request(base, { method: 'DELETE' })))?.status).toBe(405);
    expect(state.write).not.toHaveBeenCalled();
  });
  const remove = () => dispatch(new Request(base + '/42', { method: 'DELETE' }));
  it('deletes only an authorized construction site and records its tombstone', async () => {
    state.generic.mockResolvedValue(record());
    state.remove.mockResolvedValue({ id: '42' });
    expect((await remove())?.status).toBe(200);
    expect(state.authorizeExisting).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'construction-sites.delete',
        contentType: 'construction-sites.construction-site',
        forceExactScopeAuthorization: true,
      })
    );
    expect(state.remove).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ genericItemId: '42' })
    );
    expect(state.finalize).toHaveBeenCalledWith(
      expect.objectContaining({
        contentId: '42',
        completedSteps: ['provider_write', 'tombstone', 'media_references'],
        observedDataProviderId: 'provider-1',
      })
    );
    expect(state.replaceReferences).toHaveBeenCalledExactlyOnceWith({
      instanceId: 'tenant-1',
      targetType: 'construction-sites.construction-site',
      targetId: '42',
      references: [],
    });
    expect(state.reserveGallery).toHaveBeenCalledBefore(state.remove);
    expect(state.settleGallery).toHaveBeenCalledWith(
      expect.objectContaining({ targetType: 'construction-sites.construction-site' }),
      'applied',
      expect.any(Function)
    );
    expect(state.remove).toHaveBeenCalledBefore(state.replaceReferences);
    expect(state.replaceReferences).toHaveBeenCalledBefore(state.finalize);
  });
  it('blocks deletion while a save or its creation predecessor still owns gallery settlement', async () => {
    const previousOperationId = 'f43b23ce-40d1-4339-9b26-594d65c311d4';
    state.generic.mockResolvedValueOnce({
      ...record(),
      payload: { studioConstructionSiteOperation: previousOperationId },
    });
    state.reserveGallery.mockResolvedValueOnce(false);
    expect((await remove())?.status).toBe(409);
    expect(state.reserveGallery).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: JSON.stringify(['construction-sites.construction-site', 'target', '42']),
        previousOperationId,
      }),
      expect.any(Function),
      undefined
    );
    expect(state.remove).not.toHaveBeenCalled();
    expect(state.settleGallery).not.toHaveBeenCalled();
    expect(state.replaceReferences).not.toHaveBeenCalled();
  });
  it('keeps references when the provider delete fails', async () => {
    state.generic.mockResolvedValue(record());
    state.remove.mockRejectedValueOnce(new Error('provider failed'));
    expect((await remove())?.status).toBe(502);
    expect(state.settleGallery).toHaveBeenCalledWith(
      expect.anything(),
      'not_applied',
      expect.any(Function)
    );
    expect(state.replaceReferences).not.toHaveBeenCalled();
  });
  it('records partial success without repeating a delete when media cleanup fails', async () => {
    state.generic.mockResolvedValue(record());
    state.remove.mockResolvedValue({ id: '42' });
    state.replaceReferences.mockRejectedValueOnce(new Error('media unavailable'));
    const response = await remove();
    expect(response?.status).toBe(202);
    expect(await response?.json()).toMatchObject({
      data: { id: '42', reconciliationRequired: true },
    });
    expect(state.remove).toHaveBeenCalledTimes(1);
    expect(state.finalize).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        providerOutcome: 'succeeded',
        reconciliationStatus: 'reconciliation_required',
        lastErrorCode: 'media_reference_cleanup_failed',
        completedSteps: ['provider_write', 'tombstone'],
      })
    );
  });
  it('blocks invalid CSRF, missing rights, foreign types and denied ownership before deletion', async () => {
    state.csrf = true;
    expect((await remove())?.status).toBe(403);
    state.csrf = false;
    state.deny.add('construction-sites.delete');
    expect((await remove())?.status).toBe(403);
    expect(state.generic).not.toHaveBeenCalled();
    state.deny.clear();
    state.generic
      .mockResolvedValueOnce({ ...record(), genericType: 'FAQ' })
      .mockResolvedValue(record());
    expect((await remove())?.status).toBe(404);
    state.authorizeExisting.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect((await remove())?.status).toBe(403);
    expect(state.remove).not.toHaveBeenCalled();
    expect(state.finalize).not.toHaveBeenCalled();
  });
  it('requires the exact plugin right and CSRF before any provider write', async () => {
    state.deny.add('construction-sites.create');
    expect((await dispatch(request({ site: input() })))?.status).toBe(403);
    state.deny.clear();
    state.csrf = true;
    expect((await dispatch(request({ site: input() })))?.status).toBe(403);
    expect(state.write).not.toHaveBeenCalled();
  });
  it('validates fields and requires publication permission for visible creation', async () => {
    expect((await dispatch(request({ site: { ...input(), title: '' } })))?.status).toBe(400);
    state.deny.add('content.publish');
    expect((await dispatch(request({ site: { ...input(), visible: true } })))?.status).toBe(403);
    expect(state.write).not.toHaveBeenCalled();
  });
  it('rejects unknown or incompatible new categories before writing', async () => {
    expect(
      (await dispatch(request({ site: { ...input(), categories: [{ name: 'Unknown' }] } })))?.status
    ).toBe(400);
    expect(state.write).not.toHaveBeenCalled();
    expect(
      (await dispatch(request({ site: { ...input(), categories: [{ name: 'Verkehr' }] } })))?.status
    ).toBe(201);
  });
  it('requires a complete matching baseline for updates', async () => {
    const conflict = await dispatch(request({ site: input() }, '42'));
    expect(conflict?.status).toBe(409);
    expect(conflict?.headers.get('X-SVA-Mutation-Outcome')).toBe('not_applied');
    expect(state.write).not.toHaveBeenCalled();
    const response = await dispatch(
      request({ site: input(), baseFingerprint: constructionSiteFingerprint(item) }, '42')
    );
    expect(response?.status).toBe(200);
    expect(state.write).toHaveBeenCalledTimes(1);
  });
  it('identifies a failed preparation as safe to retry before reserving or writing', async () => {
    state.prepare.mockImplementationOnce(() => {
      throw new Error('upstream unavailable');
    });
    const response = await dispatch(request({ site: input() }));
    expect(response?.status).toBe(502);
    expect(await response?.json()).toMatchObject({ error: 'construction_site_prewrite_failed' });
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBe('not_applied');
    expect(state.entries.size).toBe(0);
    expect(state.write).not.toHaveBeenCalled();
    expect((await dispatch(request({ site: input() })))?.status).toBe(201);
    expect(state.write).toHaveBeenCalledTimes(1);
  });
  it.each([
    [400, 'missing_credentials'],
    [409, 'organization_mainserver_credentials_missing'],
    [503, 'identity_provider_unavailable'],
  ])('marks a rejected mutation context (%s, %s) as not applied', async (status, code) => {
    for (const id of [undefined, '42']) {
      state.actorFailure = Response.json({ error: code, message: code }, { status });
      const response = await dispatch(request({ site: input() }, id));
      expect(response?.status).toBe(status);
      expect(await response?.json()).toMatchObject({ error: code });
      expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBe('not_applied');
    }
    expect(state.entries.size).toBe(0);
    expect(state.write).not.toHaveBeenCalled();
  });
  it('rejects a blocked gallery update before writing to Mainserver', async () => {
    const pendingCreation = '40000000-0000-4000-8000-000000000099';
    const existing = { ...item, payload: { studioConstructionSiteOperation: pendingCreation } };
    state.get.mockResolvedValue({ item: existing, data: record() });
    state.reserveGallery.mockResolvedValueOnce(false);
    const body = { site: input(), baseFingerprint: constructionSiteFingerprint(existing) };
    const response = await dispatch(request(body, '42'));
    expect(response?.status).toBe(409);
    expect(state.reserveGallery).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: JSON.stringify(['construction-sites.construction-site', 'target', '42']),
        previousOperationId: pendingCreation,
      }),
      expect.any(Function),
      undefined
    );
    state.wasGalleryRejected.mockResolvedValueOnce(true);
    const retry = await dispatch(
      request(
        {
          recover: true,
          inputHash: createHash('sha256').update(JSON.stringify(body)).digest('hex'),
        },
        '42'
      )
    );
    expect(retry?.headers.get('X-SVA-Mutation-Outcome')).toBe('not_applied');
    expect(state.recover).not.toHaveBeenCalled();
    expect(state.write).not.toHaveBeenCalled();
  });
  it('retains a durable expectation and recovers a lost response without repeating the write', async () => {
    const body = { site: input() };
    state.write.mockRejectedValueOnce(new Error('response_lost'));
    const failedWrite = await dispatch(request(body));
    expect(failedWrite?.status).toBe(409);
    expect(failedWrite?.headers.has('X-SVA-Mutation-Outcome')).toBe(false);
    const response = await dispatch(
      request({
        recover: true,
        inputHash: createHash('sha256').update(JSON.stringify(body)).digest('hex'),
      })
    );
    expect(response?.status).toBe(201);
    expect(state.write).toHaveBeenCalledTimes(1);
    expect(state.recover).toHaveBeenCalledTimes(1);
  });
  it('recovers a create-only operation with object authorization and no second provider write', async () => {
    state.deny.add('construction-sites.read');
    const body = { site: input() };
    state.write.mockRejectedValueOnce(new Error('response_lost'));
    expect((await dispatch(request(body)))?.status).toBe(409);
    const recovery = {
      recover: true,
      inputHash: createHash('sha256').update(JSON.stringify(body)).digest('hex'),
    };
    expect((await dispatch(request(recovery)))?.status).toBe(201);
    expect(state.authorizeExisting).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'construction-sites.create',
        contentType: 'construction-sites.construction-site',
        contentId: '42',
        item: expect.objectContaining({ dataProvider: { id: 'provider-1' } }),
      })
    );
    state.authorizeExisting.mockReturnValue(new Response(null, { status: 403 }));
    expect((await dispatch(request(recovery)))?.status).toBe(403);
    expect(state.write).toHaveBeenCalledTimes(1);
  });
  it('binds recovery to the original identity context', async () => {
    const body = { site: input() };
    await dispatch(request(body));
    state.credential = 'changed-context';
    const response = await dispatch(
      request({
        recover: true,
        inputHash: createHash('sha256').update(JSON.stringify(body)).digest('hex'),
      })
    );
    expect(response?.status).toBe(409);
    expect(state.recover).not.toHaveBeenCalled();
    expect(state.write).toHaveBeenCalledTimes(1);
  });
  it('reports provider success plus local follow-up failure separately', async () => {
    state.finalize.mockRejectedValueOnce(new Error('local_failure'));
    const response = await dispatch(request({ site: input() }));
    expect(response?.status).toBe(202);
    expect(await response?.json()).toMatchObject({
      data: { id: '42', reconciliationRequired: true },
      meta: { reconciliationStatus: 'reconciliation_required' },
    });
    expect(state.write).toHaveBeenCalledTimes(1);
  });
  it('rejects the retired construction sites collection GET', async () => {
    expect((await dispatch(new Request(base)))?.status).toBe(405);
  });

  it('returns detail access metadata and never exposes an unreadable construction record', async () => {
    const response = await dispatch(new Request(`${base}/42`));
    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({
      data: { id: '42' },
      meta: { access: { 'construction-sites.read': true, 'construction-sites.update': true } },
    });
    state.resourceAccess.mockReturnValueOnce({
      'construction-sites.read': false,
      'construction-sites.update': true,
    });
    const denied = await dispatch(new Request(`${base}/42`));
    expect(denied?.status).toBe(403);
    expect(await denied?.json()).not.toHaveProperty('data');
    expect(state.write).not.toHaveBeenCalled();
  });
  it('writes the new gallery order without rechecking asset availability', async () => {
    const previousAssetIds = [
      '40000000-0000-4000-8000-000000000001',
      '40000000-0000-4000-8000-000000000002',
    ];
    const assetIds = [...previousAssetIds].reverse();
    const site = {
      ...input(),
      mediaContents: assetIds.map((hostMediaAssetId) => ({
        contentType: 'image' as const,
        hostMediaAssetId,
        sourceUrl: { url: `https://cdn.test/${hostMediaAssetId}.png`, description: '' },
        captionText: '',
        copyright: '',
      })),
    };
    const prepare = state.prepare.getMockImplementation();
    state.prepare.mockImplementationOnce((...args) => ({
      ...prepare?.(...args),
      previousMediaIds: previousAssetIds,
    }));
    state.write.mockResolvedValueOnce({ ...record(), input: site });

    const response = await dispatch(
      request({ site, baseFingerprint: constructionSiteFingerprint(item) }, '42')
    );

    expect(response?.status).toBe(200);
    expect(state.asset).not.toHaveBeenCalled();
    expect(state.replaceGalleryReferences).toHaveBeenCalledExactlyOnceWith({
      instanceId: 'tenant-1',
      targetType: 'construction-sites.construction-site',
      targetId: '42',
      previousAssetIds,
      assetIds,
    });
  });
  it.each(['lost provider reply', 'local gallery commit failure'])(
    'recovers its own provisional gallery after %s without another provider write',
    async (failure) => {
      const operationId = '4f392d13-2d02-4c24-845b-109bddbc5ff0';
      const assetId = '40000000-0000-4000-8000-000000000003';
      const site = {
        ...input(),
        mediaContents: [
          {
            contentType: 'image' as const,
            hostMediaAssetId: assetId,
            sourceUrl: { url: 'https://cdn.test/new.png', description: '' },
            captionText: '',
            copyright: '',
          },
        ],
      };
      const initial = request({ site });
      initial.headers.set('X-SVA-Content-Media-Save-Operation-Id', operationId);
      const provisional = {
        visibility: 'public',
        uploadStatus: 'processed',
        processingStatus: 'ready',
        lifecycleStatus: 'provisional',
        provisionalOperationId: operationId,
      };
      state.asset.mockResolvedValueOnce({
        ...provisional,
        provisionalOwnerSubject: 'different-subject',
      });
      expect((await dispatch(initial.clone()))?.status).toBe(409);
      expect(state.claimGalleryWrite).not.toHaveBeenCalled();
      expect(state.write).not.toHaveBeenCalled();

      state.asset.mockResolvedValue({ ...provisional, provisionalOwnerSubject: 'subject-1' });
      state.claimGalleryWrite.mockResolvedValueOnce(true);
      if (failure === 'lost provider reply') {
        state.write.mockRejectedValueOnce(new Error('lost provider response'));
      } else {
        state.write.mockResolvedValueOnce({ ...record(), input: site });
        state.settleGallery.mockRejectedValueOnce(new Error('media_gallery_commit_failed'));
      }
      state.recover.mockResolvedValueOnce({ ...record(), input: site });
      const failed = await dispatch(initial);
      expect(failed?.status).toBe(409);
      expect(failed?.headers.has('X-SVA-Mutation-Outcome')).toBe(false);
      expect(state.completeGallery).not.toHaveBeenCalled();
      expect(state.claimGalleryWrite).toHaveBeenCalledExactlyOnceWith({
        instanceId: 'tenant-1',
        targetType: 'construction-sites.construction-site',
        targetId: undefined,
        actorSubject: 'subject-1',
        operationId,
        assetIds: [assetId],
      });

      const inputHash = createHash('sha256').update(JSON.stringify({ site })).digest('hex');
      const response = await dispatch(request({ recover: true, inputHash }));
      expect(response?.status).toBe(201);
      expect(state.completeGallery).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          targetType: 'construction-sites.construction-site',
          actorSubject: 'subject-1',
          operationId,
          assetIds: [assetId],
        })
      );
      expect(state.replaceGalleryReferences).not.toHaveBeenCalled();
      expect(state.write).toHaveBeenCalledTimes(1);
    }
  );

  it('checks host media read/reference rights and readiness before writing and rechecks them during recovery', async () => {
    const site = {
      ...input(),
      mediaContents: [
        {
          contentType: 'image',
          hostMediaAssetId: '40000000-0000-4000-8000-000000000001',
          sourceUrl: { url: 'https://cdn.test/image.png', description: '' },
          captionText: '',
          copyright: '',
        },
      ],
    };
    state.deny.add('media.reference.manage');
    expect((await dispatch(request({ site })))?.status).toBe(403);
    expect(state.write).not.toHaveBeenCalled();
    state.deny.clear();
    state.deny.add('media.read');
    expect((await dispatch(request({ site })))?.status).toBe(403);
    state.deny.clear();
    state.asset.mockResolvedValueOnce({ visibility: 'private' });
    expect((await dispatch(request({ site })))?.status).toBe(409);
    const provisional = {
      visibility: 'public',
      uploadStatus: 'processed',
      processingStatus: 'ready',
      lifecycleStatus: 'provisional',
    };
    state.asset.mockResolvedValueOnce(provisional);
    expect((await dispatch(request({ site })))?.status).toBe(409);
    expect(state.write).not.toHaveBeenCalled();
    state.write.mockResolvedValue({ ...record(), input: site });
    state.recover.mockResolvedValue({ ...record(), input: site });
    expect((await dispatch(request({ site })))?.status).toBe(201);
    expect(state.replaceGalleryReferences).toHaveBeenCalledTimes(1);
    const hash = createHash('sha256').update(JSON.stringify({ site })).digest('hex');
    state.asset.mockResolvedValueOnce(provisional);
    expect((await dispatch(request({ recover: true, inputHash: hash })))?.status).toBe(409);
    expect(state.replaceGalleryReferences).toHaveBeenCalledTimes(1);
    state.deny.add('media.read');
    expect((await dispatch(request({ recover: true, inputHash: hash })))?.status).toBe(403);
    expect(state.write).toHaveBeenCalledTimes(1);
  });
  it('keeps client and authoritative server validation compatible across the trust boundary', () => {
    const valid = { ...browserDefaults('2026-11-01'), title: 'Road' };
    for (const value of [
      valid,
      { ...valid, title: '' },
      { ...valid, dates: [{ dateStart: '2026-11-02', dateEnd: '2026-11-01' }] },
      { ...valid, locations: [{ name: 'Zero', latitude: 0, longitude: 0 }] },
      { ...valid, locations: [{ name: 'Partial', latitude: 0, longitude: null }] },
    ]) {
      expect(constructionSiteInputSchema.safeParse(value).success).toBe(
        browserSchema.safeParse(value).success
      );
    }
  });
});
