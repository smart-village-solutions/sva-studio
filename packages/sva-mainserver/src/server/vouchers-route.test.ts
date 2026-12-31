import { voucherPoiWriteFields } from '../generated/vouchers.js';
import { voucherContentFingerprint, type WriteShape } from './vouchers-snapshot.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({
  local: vi.fn(),
  csrf: vi.fn(),
  reserve: vi.fn(),
  complete: vi.fn(),
  aggregate: vi.fn(),
  write: vi.fn(),
  detail: vi.fn(),
  visibility: vi.fn(),
  remove: vi.fn(),
  provider: vi.fn(),
  finalize: vi.fn(),
  access: vi.fn(),
  readActor: vi.fn(),
  list: vi.fn(),
  locations: vi.fn(),
  replaceGalleryReferences: vi.fn(),
  claimGalleryWrite: vi.fn(),
  reserveGallery: vi.fn(),
  settleGallery: vi.fn(),
  wasGalleryRejected: vi.fn(),
  completeGallery: vi.fn(),
  asset: vi.fn(),
}));
const ctx = { user: { id: 'subject', instanceId: 'tenant' }, activeOrganizationId: 'org' };
vi.mock('@sva/auth-runtime/server', () => ({
  readMainserverScopeResolverMode: () => 'shadow',
  withAuthenticatedUser: (_request: Request, handler: (ctx: unknown) => unknown) => handler(ctx),
  authorizeContentPrimitiveForUser: state.local,
  authorizeMediaPrimitiveForUser: async () => ({ ok: true, actor: { instanceId: 'tenant' } }),
  reserveMainserverGalleryWrite: state.reserveGallery,
  settleMainserverGalleryWrite: state.settleGallery,
    wasMainserverGalleryWriteRejected: state.wasGalleryRejected,
  withMediaService: (_instance: string, callback: (service: unknown) => unknown) =>
    callback({
      replaceGalleryReferences: state.replaceGalleryReferences,
      getAssetById: state.asset,
      claimEditorialMediaWrite: state.claimGalleryWrite,
      completeGalleryContentSaveOperation: state.completeGallery,
    }),
  isMediaAssetReady: (asset: { uploadStatus: string; processingStatus: string }) =>
    asset.uploadStatus === 'processed' && asset.processingStatus === 'ready',
  validateCsrf: state.csrf,
  reserveIdempotency: state.reserve,
  completeIdempotency: state.complete,
}));
vi.mock('@sva/server-runtime', () => ({ createSdkLogger: () => ({ warn: vi.fn() }) }));
vi.mock('./mutation-principal-resource-access.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('./mutation-principal-resource-access.js')>(),
  filterMainserverItemsByResourceAccess: async ({
    items,
    ...input
  }: {
    items: readonly unknown[];
    actions: readonly string[];
  }) => {
    const allowed = await Promise.all(
      items.map(async (item) => {
        const access = await state.access({ ...input, item });
        return input.actions.every((action) => access[action]);
      })
    );
    return items.filter((_, index) => allowed[index]);
  },
}));
vi.mock('./mutation-principal-actor.js', () => ({
  resolveMainserverResourceActorOrResponse: state.readActor,
}));
vi.mock('./mutation-principal.js', () => ({
  resolveMainserverMutationActor: ({ request }: { request: Request }) => ({
    instanceId: 'tenant',
    operationExternalId:
      request.headers.get('X-SVA-Operation-Id') ?? '40000000-0000-4000-8000-000000000001',
    keycloakSubject: 'subject',
    actorAccountId: 'account',
    activeOrganizationId: 'org',
    actingPrincipalType: 'organization',
    credentialFingerprint: 'credential',
  }),
  resolveMainserverResourceAccess: state.access,
  authorizeMainserverCreateForPrincipal: state.provider,
  authorizeMainserverExistingContent: state.provider,
  finalizeMainserverMutation: state.finalize,
  runMainserverMutationWithFailureFinalization: ({ operation }: { operation: () => unknown }) =>
    operation(),
}));
vi.mock('./service.js', () => ({
  getSvaMainserverVoucherPoi: state.aggregate,
  writeSvaMainserverVoucher: state.write,
  getSvaMainserverVoucher: state.detail,
  changeSvaMainserverGenericItemVisibility: state.visibility,
  deleteSvaMainserverVoucher: state.remove,
  listSvaMainserverVouchers: state.list,
  listSvaMainserverPoi: state.locations,
}));
import { dispatchSvaMainserverVouchersRequest } from './vouchers-route.js';
import { SvaMainserverError } from './errors.js';
const voucher = {
  title: 'Eintritt',
  teaser: '',
  body: '',
  pointOfInterestIds: ['1'],
  discountMode: 'percentage',
  discountValue: 20,
  maxQuantity: 100,
  frequency: 'monthly',
  visible: false,
  categories: [],
  mediaContents: [],
};
const id = '40000000-0000-4000-8000-000000000001';
const fingerprint = 'a'.repeat(64);
const request = (path: string, body: unknown) =>
  new Request(`https://studio.test/api/v1/mainserver/vouchers/${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      ...((body as { preparationId?: string }).preparationId
        ? { 'X-SVA-Operation-Id': (body as { preparationId: string }).preparationId }
        : {}),
    },
  });
beforeEach(() => {
  vi.clearAllMocks();
  state.wasGalleryRejected.mockReset().mockResolvedValue(false);
  state.reserveGallery.mockReset().mockImplementation((_input, execute) =>
    execute({
      replaceGalleryReferences: state.replaceGalleryReferences,
      getAssetById: state.asset,
      claimEditorialMediaWrite: state.claimGalleryWrite,
      completeGalleryContentSaveOperation: state.completeGallery,
    })
  );
  state.settleGallery.mockReset().mockImplementation(async (_input, _outcome, execute) => {
    await execute({
      ...{
        replaceGalleryReferences: state.replaceGalleryReferences,
        getAssetById: state.asset,
        claimEditorialMediaWrite: state.claimGalleryWrite,
        completeGalleryContentSaveOperation: state.completeGallery,
      },
      releaseEditorialMediaWrite: async () => true,
    });
    return true;
  });

  state.finalize.mockResolvedValue(undefined);
  state.asset.mockReset();
  state.readActor.mockReturnValue(undefined);
  state.csrf.mockReturnValue(null);
  state.local.mockResolvedValue({
    ok: true,
    actor: { instanceId: 'tenant', keycloakSubject: 'subject', organizationId: 'org' },
  });
  state.aggregate.mockResolvedValue({
    poi: {
      id: '1',
      name: 'Ort',
      dataProvider: { id: 'provider' },
      vouchers: [{ id: '2', title: 'Alt' }],
    },
    snapshot: {
      name: 'Ort',
      payload: { opaque: 'keep' },
      mediaContents: [{ captionText: 'Keep' }],
      vouchers: [{ title: 'Alt' }],
    },
    fingerprint,
  });
  state.access.mockResolvedValue({ 'vouchers.read': true, 'poi.read': true, 'poi.update': true });
  state.provider.mockResolvedValue({});
  state.reserve.mockResolvedValue({ status: 'reserved' });
  state.write.mockResolvedValue({ id: '3', dataProvider: { id: 'provider' } });
});
describe('voucher request boundaries', () => {
  it('does not match unrelated routes', async () => {
    expect(
      await dispatchSvaMainserverVouchersRequest(new Request('https://studio.test/other'))
    ).toBeNull();
  });
  it('prepares the full preserved scope without a provider mutation', async () => {
    const response = await dispatchSvaMainserverVouchersRequest(request('prepare', { voucher }));
    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({
      data: { requiresReset: false, affected: [{ id: '2', title: 'Alt' }] },
    });
    expect(state.write).not.toHaveBeenCalled();
  });
  it('prepares a voucher with an own-scoped parent POI update grant', async () => {
    state.local.mockImplementation(({ action }) =>
      action === 'poi.update'
        ? { ok: false, status: 403, error: 'forbidden', message: 'forbidden' }
        : { ok: true, actor: { instanceId: 'tenant', keycloakSubject: 'subject' } }
    );
    state.access.mockResolvedValue({ 'poi.read': true, 'poi.update': true });
    const response = await dispatchSvaMainserverVouchersRequest(request('prepare', { voucher }));
    expect(response?.status).toBe(200);
    expect(state.access).toHaveBeenCalledWith(
      expect.objectContaining({
        actions: ['poi.read', 'poi.update'],
        contentType: 'poi.point-of-interest',
        item: expect.objectContaining({ id: '1', dataProvider: { id: 'provider' } }),
        forceExactScopeActions: ['poi.read', 'poi.update'],
      })
    );
    expect(state.write).not.toHaveBeenCalled();
  });
  it.each(['poi.read', 'poi.update'])(
    'rejects preparation when the exact %s grant is missing',
    async (action) => {
      state.access.mockResolvedValue({
        'poi.read': action !== 'poi.read',
        'poi.update': action !== 'poi.update',
      });
      const response = await dispatchSvaMainserverVouchersRequest(request('prepare', { voucher }));
      expect(response?.status).toBe(403);
      expect(state.reserve).not.toHaveBeenCalled();
      expect(state.write).not.toHaveBeenCalled();
    }
  );
  it.each([null, {}, { id: '' }, { id: ' ' }, { id: 123 }])(
    'rejects an invalid POI data provider %j before preparing a write',
    async (dataProvider) => {
      const aggregate = await state.aggregate();
      state.aggregate.mockResolvedValue({ ...aggregate, poi: { ...aggregate.poi, dataProvider } });
      const response = await dispatchSvaMainserverVouchersRequest(request('prepare', { voucher }));
      expect(response?.status).toBe(403);
      expect(state.access).not.toHaveBeenCalled();
      expect(state.reserve).not.toHaveBeenCalled();
      expect(state.write).not.toHaveBeenCalled();
    }
  );
  it.each(['prepare', 'commit'])('allows an authorized admin to %s a voucher for another owner', async (operation) => {
    const aggregate = await state.aggregate();
    state.aggregate.mockResolvedValue({
      ...aggregate,
      poi: { ...aggregate.poi, dataProvider: { id: 'foreign' } },
    });
    if (operation === 'commit') {
      state.reserve
        .mockResolvedValueOnce({ status: 'replay', responseBody: { siblingIdentities: { '2': 'uuid-2' } } })
        .mockResolvedValueOnce({ status: 'reserved' });
      state.write.mockResolvedValue({ id: '3', dataProvider: { id: 'foreign' } });
    }
    const response = await dispatchSvaMainserverVouchersRequest(request(operation, {
      voucher,
      ...(operation === 'commit' ? { preparationId: id, preparationFingerprint: fingerprint } : {}),
    }));
    expect(response?.status).toBe(200);
    expect(state.access).toHaveBeenCalledWith(expect.objectContaining({
      item: { id: '1', dataProvider: { id: 'foreign' } },
      actions: ['poi.read', 'poi.update'],
      forceExactScopeActions: ['poi.read', 'poi.update'],
    }));
    if (operation === 'commit') {
      expect(state.write).toHaveBeenCalledOnce();
      expect(state.finalize).toHaveBeenCalledWith(expect.objectContaining({ observedDataProviderId: 'foreign' }));
    } else expect(state.write).not.toHaveBeenCalled();
  });
  it('rejects missing CSRF protection', async () => {
    state.csrf.mockReturnValue({ code: 'bad' });
    expect(
      (await dispatchSvaMainserverVouchersRequest(request('prepare', { voucher })))?.status
    ).toBe(403);
    expect(state.aggregate).not.toHaveBeenCalled();
  });
  it('does not allow creation to bypass sibling-update permissions', async () => {
    state.local.mockImplementation(({ action }) =>
      action === 'vouchers.update'
        ? { ok: false, status: 403, error: 'forbidden', message: 'forbidden' }
        : { ok: true, actor: { instanceId: 'tenant', keycloakSubject: 'subject' } }
    );
    expect(
      (await dispatchSvaMainserverVouchersRequest(request('prepare', { voucher })))?.status
    ).toBe(403);
    expect(state.write).not.toHaveBeenCalled();
  });
  it('rejects commit without a previously prepared attempt', async () => {
    expect(
      (
        await dispatchSvaMainserverVouchersRequest(
          request('commit', { voucher, preparationId: id, confirmed: true })
        )
      )?.status
    ).toBe(409);
    expect(state.write).not.toHaveBeenCalled();
  });
  it('rejects in-progress retries', async () => {
    state.reserve
      .mockResolvedValueOnce({
        status: 'replay',
        responseBody: { siblingIdentities: { '2': 'uuid-2' } },
      })
      .mockResolvedValueOnce({ status: 'conflict' });
    expect(
      (
        await dispatchSvaMainserverVouchersRequest(
          request('commit', { voucher, preparationId: id, confirmed: true })
        )
      )?.status
    ).toBe(409);
    expect(state.write).not.toHaveBeenCalled();
  });
  it('performs one prepared write without reset confirmation with the pre-issued creation identity', async () => {
    state.reserve
      .mockResolvedValueOnce({
        status: 'replay',
        responseBody: { siblingIdentities: { '2': 'uuid-2' } },
      })
      .mockResolvedValueOnce({ status: 'reserved' });
    expect(
      (
        await dispatchSvaMainserverVouchersRequest(
          request('commit', {
            voucher,
            preparationId: id,
            preparationFingerprint: fingerprint,
          })
        )
      )?.status
    ).toBe(200);
    expect(state.write).toHaveBeenCalledOnce();
    expect(state.write).toHaveBeenCalledWith(
      expect.objectContaining({ creationId: id, expectedFingerprint: fingerprint })
    );
    expect(state.finalize).toHaveBeenCalledOnce();
  });

  it('records an uncertain write outcome without retrying after transport failure', async () => {
    state.reserve
      .mockResolvedValueOnce({
        status: 'replay',
        responseBody: { siblingIdentities: { '2': 'uuid-2' } },
      })
      .mockResolvedValueOnce({ status: 'reserved' });
    state.write.mockRejectedValueOnce(new Error('network_timeout'));
    const response = await dispatchSvaMainserverVouchersRequest(
      request('commit', {
        voucher,
        preparationId: id,
        preparationFingerprint: fingerprint,
        confirmed: true,
      })
    );
    expect(response?.status).toBe(409);
    expect(state.write).toHaveBeenCalledOnce();
    expect(state.finalize).toHaveBeenCalledWith(
      expect.objectContaining({
        providerOutcome: 'unknown',
        reconciliationStatus: 'reconciliation_required',
      })
    );
  });
  it('visibility does not write or reset the POI aggregate', async () => {
    state.detail.mockResolvedValue({ id: '2', visible: false, dataProvider: { id: 'provider' } });
    expect(
      (await dispatchSvaMainserverVouchersRequest(request('2/visibility', { visible: false })))
        ?.status
    ).toBe(200);
    expect(state.visibility).toHaveBeenCalledOnce();
    expect(state.aggregate).not.toHaveBeenCalled();
    expect(state.write).not.toHaveBeenCalled();
  });
});
describe('voucher recovery', () => {
  it('uses the preparation identity to recover and activate only the confirmed gallery', async () => {
    const assetId = '40000000-0000-4000-8000-000000000006';
    const mediaContents = [
      {
        contentType: 'image',
        hostMediaAssetId: assetId,
        sourceUrl: { url: 'https://cdn.test/voucher.png', description: '' },
        captionText: '',
        copyright: '',
      },
    ];
    const provisional = {
      visibility: 'public',
      uploadStatus: 'processed',
      processingStatus: 'ready',
      lifecycleStatus: 'provisional',
      provisionalOperationId: id,
      provisionalOwnerSubject: 'subject',
    };
    const withMedia = (path: string, body: unknown) => {
      const mutation = request(path, body);
      mutation.headers.set('X-SVA-Content-Media-Save-Operation-Id', id);
      return mutation;
    };
    const write = { voucher: { ...voucher, mediaContents } };
    const poi = { id: '1', name: 'Ort', dataProvider: { id: 'provider' }, vouchers: [] };
    state.aggregate.mockResolvedValue({ poi, snapshot: poi, fingerprint });
    state.asset.mockResolvedValue(provisional);
    const preparation = await dispatchSvaMainserverVouchersRequest(withMedia('prepare', write));
    if (!preparation) throw new Error('missing prepare response');
    expect(preparation.status).toBe(200);
    expect(await preparation.json()).toMatchObject({ data: { preparationId: id } });
    const binding = state.complete.mock.calls.at(-1)?.[0].responseBody;
    expect(binding).toMatchObject({ mediaSaveId: id, preparationId: id });
    state.reserve.mockResolvedValueOnce({ status: 'replay', responseBody: binding });
    state.claimGalleryWrite.mockResolvedValueOnce(true);
    state.write.mockRejectedValueOnce(new Error('lost provider response'));
    const commit = await dispatchSvaMainserverVouchersRequest(
      withMedia('commit', {
        ...write,
        preparationId: id,
        preparationFingerprint: fingerprint,
      })
    );
    expect(commit?.status).toBe(409);
    expect(state.write).toHaveBeenCalledOnce();
    expect(state.completeGallery).not.toHaveBeenCalled();

    state.reserve.mockResolvedValueOnce({ status: 'replay', responseBody: binding });
    state.aggregate.mockResolvedValue({
      poi: {
        ...binding.expectedSnapshot,
        vouchers: [recoveryVoucher(binding.expectedSnapshot.vouchers[0], '55')],
      },
    });
    state.detail.mockResolvedValue({
      id: '55',
      mediaContents,
      dataProvider: { id: 'provider' },
      contentFingerprint: voucherContentFingerprint(
        recoveryVoucher(binding.expectedSnapshot.vouchers[0], '55')
      ),
    });
    const retry = () => dispatchSvaMainserverVouchersRequest(
      request('reconcile', { preparationId: id, payloadHash: binding.payloadHash })
    );
    const verified = await state.detail();
    state.reserve.mockResolvedValueOnce({ status: 'replay', responseBody: binding });
    state.detail.mockResolvedValueOnce({ ...verified, contentFingerprint: 'outdated' });
    expect((await retry())?.status).toBe(409);
    expect(state.settleGallery).not.toHaveBeenCalled();

    const recovered = await retry();
    expect(recovered?.status).toBe(200);
    expect(state.completeGallery).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        operationId: id,
        targetId: '55',
        targetType: 'vouchers.voucher',
        actorSubject: 'subject',
        assetIds: [assetId],
      })
    );
    expect(state.replaceGalleryReferences).not.toHaveBeenCalled();
    expect(state.write).toHaveBeenCalledTimes(1);
    expect(state.reserveGallery).toHaveBeenCalledWith(
      expect.objectContaining({ scope: JSON.stringify(['vouchers.voucher', 'aggregate', '1']) }),
      expect.any(Function),
      expect.any(Function)
    );
  });

  it('reads back by pre-issued identity after response loss without another provider write', async () => {
    const prepared = await dispatchSvaMainserverVouchersRequest(
      request('prepare', { voucher: { ...voucher, dateStart: '2026-11-25' } })
    );
    const { data } = await prepared!.json();
    const binding = state.complete.mock.calls.at(-1)![0].responseBody;
    expect(data).not.toHaveProperty('expectedSnapshot');
    expect(binding.expectedSnapshot.vouchers[1].dates).toEqual([
      { dateStart: '2026-11-25', dateEnd: null },
    ]);
    state.reserve.mockResolvedValue({
      status: 'replay',
      responseBody: binding,
      responseStatus: 200,
    });
    state.aggregate.mockResolvedValue({
      poi: {
        ...binding.expectedSnapshot,
        vouchers: binding.expectedSnapshot.vouchers.map(
          (item: Record<string, unknown>, index: number) =>
            recoveryVoucher(
              index === 0 ? item : { ...item, dates: [{ dateStart: '2026-11-25', dateEnd: '' }] },
              index === 0 ? '2' : '99'
            )
        ),
      },
    });
    state.detail.mockResolvedValue({
      id: '99',
      contentFingerprint: voucherContentFingerprint(
        recoveryVoucher(
          {
            ...binding.expectedSnapshot.vouchers[1],
            dates: [{ dateStart: '2026-11-25', dateEnd: '' }],
          },
          '99'
        )
      ),
      mediaContents: [],
      dataProvider: { id: 'provider' },
    });
    const response = await dispatchSvaMainserverVouchersRequest(
      request('reconcile', { preparationId: data.preparationId, payloadHash: data.payloadHash })
    );
    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({ data: { id: '99' } });
    expect(state.write).not.toHaveBeenCalled();
  });
  it.each(['commit', 'reconcile'])(
    'persists an independently reordered voucher gallery on %s',
    async (operation) => {
      const previousAssetIds = [
        '40000000-0000-4000-8000-000000000001',
        '40000000-0000-4000-8000-000000000002',
      ];
      const original = previousAssetIds.map((hostMediaAssetId) => ({
        contentType: 'image',
        hostMediaAssetId,
        sourceUrl: { url: `https://cdn.test/${hostMediaAssetId}.png`, description: '' },
      }));
      const target = {
        ...existingVoucher(),
        mediaContents: original.map(({ hostMediaAssetId, ...image }) => ({
          ...image,
          captionText: '',
          copyright: '',
          height: null,
          width: null,
          payload: { studioMediaAssetId: hostMediaAssetId },
        })),
      };
      const poi = { id: '1', name: 'Ort', dataProvider: { id: 'provider' }, vouchers: [target] };
      state.aggregate.mockResolvedValue({ poi, snapshot: poi, fingerprint });
      const mediaContents = [...original].reverse();
      const update = {
        voucher: { ...voucher, title: target.title, visible: target.visible, mediaContents },
        voucherId: target.id,
        baseFingerprint: voucherContentFingerprint(target),
      };
      const prepared = await dispatchSvaMainserverVouchersRequest(request('prepare', update));
      if (!prepared) throw new Error('missing prepare response');
      expect(prepared.status).toBe(200);
      const { data } = await prepared.json();
      const binding = state.complete.mock.calls.at(-1)?.[0].responseBody;
      if (!binding) throw new Error('missing recovery binding');
      state.reserve.mockResolvedValueOnce({
        status: 'replay',
        responseBody: binding,
        responseStatus: 200,
      });
      const saved = { id: target.id, mediaContents, dataProvider: { id: 'provider' } };
      if (operation === 'commit') {
        state.write.mockResolvedValue(saved);
      } else {
        state.aggregate.mockResolvedValue({
          poi: {
            ...binding.expectedSnapshot,
            vouchers: [recoveryVoucher(binding.expectedSnapshot.vouchers[0], target.id)],
          },
        });
        state.detail.mockResolvedValue({
          ...saved,
          contentFingerprint: voucherContentFingerprint(
            recoveryVoucher(binding.expectedSnapshot.vouchers[0], target.id)
          ),
        });
      }
      const body =
        operation === 'commit'
          ? { ...update, preparationId: data.preparationId, preparationFingerprint: fingerprint }
          : { preparationId: data.preparationId, payloadHash: data.payloadHash };
      const response = await dispatchSvaMainserverVouchersRequest(request(operation, body));

      expect(response?.status).toBe(200);
      expect(state.write).toHaveBeenCalledTimes(operation === 'commit' ? 1 : 0);
      expect(state.replaceGalleryReferences).toHaveBeenCalledExactlyOnceWith({
        instanceId: 'tenant',
        targetType: 'vouchers.voucher',
        targetId: target.id,
        previousAssetIds,
        assetIds: mediaContents.map(({ hostMediaAssetId }) => hostMediaAssetId),
      });
    }
  );
  it.each(['poi', 'sibling', 'voucher', 'payload', 'media'] as const)(
    'does not confirm recovery when the provider lost %s content',
    async (field) => {
      const prepared = await dispatchSvaMainserverVouchersRequest(request('prepare', { voucher }));
      const { data } = await prepared!.json();
      const binding = state.complete.mock.calls.at(-1)![0].responseBody;
      const poi = structuredClone(binding.expectedSnapshot);
      poi.vouchers = poi.vouchers.map((item: Record<string, unknown>, index: number) => ({
        ...item,
        id: String(index + 10),
      }));
      if (field === 'poi') poi.name = 'Lost';
      if (field === 'payload') delete poi.payload.opaque;
      if (field === 'media') poi.mediaContents = [];
      if (field === 'sibling') poi.vouchers[0].title = 'Lost';
      if (field === 'voucher') poi.vouchers[1].quota.maxQuantity = 1;
      state.reserve.mockResolvedValue({
        status: 'replay',
        responseBody: binding,
        responseStatus: 200,
      });
      state.aggregate.mockResolvedValue({ poi });
      const response = await dispatchSvaMainserverVouchersRequest(
        request('reconcile', { preparationId: data.preparationId, payloadHash: data.payloadHash })
      );
      expect(response?.status).toBe(409);
      expect(await response?.json()).toMatchObject({ error: 'voucher_outcome_unknown' });
      expect(state.finalize).not.toHaveBeenCalled();
      expect(state.write).not.toHaveBeenCalled();
    }
  );
  it('rejects changed context and ambiguous identities without a write', async () => {
    const prepared = await dispatchSvaMainserverVouchersRequest(request('prepare', { voucher }));
    const { data } = await prepared!.json();
    state.reserve.mockResolvedValue({
      status: 'replay',
      responseBody: { ...data, recoveryContext: 'changed' },
      responseStatus: 200,
    });
    expect(
      (
        await dispatchSvaMainserverVouchersRequest(
          request('reconcile', { preparationId: data.preparationId, payloadHash: data.payloadHash })
        )
      )?.status
    ).toBe(409);
    expect(state.write).not.toHaveBeenCalled();
  });
});

function recoveryVoucher(content: Record<string, unknown>, id: string) {
  const completeRead = (
    shape: WriteShape,
    value: Record<string, unknown>
  ): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(shape).map(([key, field]) => {
        const selected = value[key];
        if (typeof field !== 'object' || selected == null) return [key, selected ?? null];
        if (Array.isArray(selected))
          return [key, selected.map((item) => completeRead(field, item))];
        return [key, completeRead(field, selected as Record<string, unknown>)];
      })
    );
  return { ...completeRead(voucherPoiWriteFields.vouchers, content), id };
}

function existingVoucher() {
  const blank = (shape: WriteShape) =>
    Object.fromEntries(
      Object.entries(shape).map(([key, field]) => [key, typeof field === 'object' ? [] : null])
    );
  return {
    ...blank(voucherPoiWriteFields.vouchers),
    id: '2',
    title: 'Alt',
    teaser: '',
    visible: true,
    genericType: 'Voucher',
    dataProvider: { id: 'provider' },
    pointOfInterest: { id: '1', name: 'Ort' },
    payload: { id: 'uuid' },
    quota: { maxQuantity: 100, maxPerPerson: null, frequency: 'monthly', availableQuantity: 63 },
    discountType: { ...blank(voucherPoiWriteFields.vouchers.discountType), discountPercentage: 20 },
    contentBlocks: [],
    dates: [],
    mediaContents: [],
    categories: [],
  };
}
describe('editor read version', () => {
  it('rejects content edited since opening while ignoring subsequent redemptions', async () => {
    const target = existingVoucher();
    const baseFingerprint = voucherContentFingerprint(target);
    target.quota.availableQuantity = 62;
    expect(voucherContentFingerprint(target)).toBe(baseFingerprint);
    target.title = 'Changed elsewhere';
    state.aggregate.mockResolvedValue({
      poi: { dataProvider: { id: 'provider' }, vouchers: [target] },
      snapshot: {
        name: 'Ort',
        payload: { opaque: 'keep' },
        mediaContents: [{ captionText: 'Keep' }],
        vouchers: [{ title: 'Alt' }],
      },
      fingerprint,
    });
    const response = await dispatchSvaMainserverVouchersRequest(
      request('prepare', {
        voucher: { ...voucher, visible: true },
        voucherId: '2',
        baseFingerprint,
      })
    );
    expect(response?.status).toBe(409);
    expect(state.write).not.toHaveBeenCalled();
    expect(state.reserve).not.toHaveBeenCalled();
  });
  it('allows content editing of a visible voucher without granting visibility publication rights', async () => {
    const target = existingVoucher();
    state.aggregate.mockResolvedValue({
      poi: { id: '1', name: 'Ort', dataProvider: { id: 'provider' }, vouchers: [target] },
      snapshot: {
        name: 'Ort',
        payload: { opaque: 'keep' },
        mediaContents: [{ captionText: 'Keep' }],
        vouchers: [{ title: 'Alt' }],
      },
      fingerprint,
    });
    state.local.mockImplementation(({ action }) =>
      action === 'vouchers.publish'
        ? { ok: false, status: 403, error: 'forbidden', message: 'forbidden' }
        : {
            ok: true,
            actor: { instanceId: 'tenant', keycloakSubject: 'subject', organizationId: 'org' },
          }
    );
    const response = await dispatchSvaMainserverVouchersRequest(
      request('prepare', {
        voucher: { ...voucher, visible: true },
        voucherId: '2',
        baseFingerprint: voucherContentFingerprint(target),
      })
    );
    expect(response?.status).toBe(200);
    expect(state.local.mock.calls.some(([call]) => call.action === 'vouchers.publish')).toBe(false);
  });
});

describe('authorized voucher reads', () => {
  const actor = { instanceId: 'tenant', keycloakSubject: 'subject' };
  const get = (path: string) =>
    dispatchSvaMainserverVouchersRequest(
      new Request(`https://studio.test/api/v1/mainserver/vouchers${path}`)
    );
  it('offers another owner location when both exact resource grants allow it', async () => {
    state.readActor.mockReturnValue(actor);
    state.locations.mockResolvedValue({
      data: [
        { id: '1', name: 'Other owner location', addresses: [], dataProvider: { id: 'foreign' } },
        { id: '2', name: 'Missing provider', dataProvider: null },
        { id: '3', name: 'Blank provider', dataProvider: { id: ' ' } },
      ],
      pagination: { page: 1, hasNextPage: false },
    });
    const response = await get('/locations');
    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({ data: [{ id: '1', name: 'Other owner location' }] });
    expect(state.access).toHaveBeenCalledOnce();
    expect(state.access).toHaveBeenCalledWith(expect.objectContaining({
      item: expect.objectContaining({ dataProvider: { id: 'foreign' } }),
      forceExactScopeActions: ['poi.read', 'poi.update'],
    }));
  });
  it('requires both local permission and a resolved read principal', async () => {
    expect((await get(''))?.status).toBe(403);
    state.local.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'forbidden',
    });
    expect((await get('/2'))?.status).toBe(403);
    expect((await get('/locations'))?.status).toBe(403);
    expect(state.list).not.toHaveBeenCalled();
    expect(state.detail).not.toHaveBeenCalled();
    expect(state.locations).not.toHaveBeenCalled();
  });
  it.each(['true', 'false', undefined])(
    'filters collection reads by exact resource grants with visibility %s',
    async (visible) => {
      state.readActor.mockReturnValue(actor);
      const rows = [
        { id: '2', dataProvider: { id: 'provider' } },
        { id: '3', dataProvider: null },
      ];
      state.list.mockResolvedValue({
        data: rows,
        pagination: { page: 2, pageSize: 25, hasNextPage: true },
      });
      state.access.mockImplementation(({ item }) => ({ 'vouchers.read': item.id === '2' }));
      const response = await get(
        `?page=2&pageSize=25&poiId=1&categoryId=cat&search=Eintritt${visible ? `&visible=${visible}` : ''}`
      );
      expect(response?.status).toBe(200);
      expect(await response?.json()).toMatchObject({
        data: [rows[0]],
        pagination: { hasNextPage: true },
      });
      expect(state.list).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 2,
          pageSize: 25,
          poiId: '1',
          categoryId: 'cat',
          search: 'Eintritt',
          visible: visible === undefined ? undefined : visible === 'true',
        })
      );
      expect(state.access).toHaveBeenCalledWith(
        expect.objectContaining({ forceExactScopeActions: ['vouchers.read'] })
      );
    }
  );
  it('reads details with current resource actions and rejects a revoked read grant', async () => {
    state.readActor.mockReturnValue(actor);
    state.detail.mockResolvedValue({ id: '2', dataProvider: null, title: 'Eintritt' });
    state.access.mockResolvedValue({ 'vouchers.read': true, 'vouchers.update': false });
    const response = await get('/2');
    expect(await response?.json()).toMatchObject({
      data: { id: '2' },
      meta: { access: { 'vouchers.read': true, 'vouchers.update': false } },
      fetchedAt: expect.any(String),
    });
    state.access.mockResolvedValue({ 'vouchers.read': false });
    expect((await get('/2'))?.status).toBe(403);
  });
  it.each(['', '/locations', '/2'])(
    'preserves a temporary credential error on voucher GET %s',
    async (path) => {
      state.readActor.mockResolvedValue(
        Response.json({ error: 'database_unavailable' }, { status: 503 })
      );

      const response = await get(path);

      expect(response?.status).toBe(503);
      expect(state.list).not.toHaveBeenCalled();
      expect(state.locations).not.toHaveBeenCalled();
      expect(state.detail).not.toHaveBeenCalled();
    }
  );

  it('returns a retryable error when location access cannot be checked', async () => {
    state.readActor.mockReturnValue(actor);
    state.locations.mockResolvedValue({
      data: [{ id: '1', name: 'Ort', addresses: [], dataProvider: { id: 'provider' } }],
      pagination: { hasNextPage: false },
    });
    state.access.mockRejectedValueOnce(
      new SvaMainserverError({ code: 'database_unavailable', message: 'Test', statusCode: 503 })
    );

    const response = await get('/locations');

    expect(response?.status).toBe(503);
    await expect(response?.json()).resolves.toMatchObject({ error: 'database_unavailable' });
  });

  it('returns only readable and editable locations without changing upstream pagination', async () => {
    expect((await get('/locations'))?.status).toBe(403);
    state.readActor.mockReturnValue(actor);
    state.locations.mockResolvedValue({
      data: [
        { id: '1', name: 'Allowed', addresses: [], dataProvider: { id: 'provider' } },
        { id: '2', name: 'Foreign', dataProvider: { id: 'other' } },
        { id: '3', name: 'Denied', dataProvider: { id: 'provider' } },
        { id: '4', name: 'No provider', dataProvider: null },
        { id: '5', name: 'Unreadable', dataProvider: { id: 'provider' } },
      ],
      pagination: { page: 2, hasNextPage: true },
    });
    state.local.mockImplementation(({ action, credentialVisibleCompatibility }) =>
      action === 'poi.update' || (action === 'poi.read' && !credentialVisibleCompatibility)
        ? { ok: false, status: 403, error: 'forbidden', message: 'forbidden' }
        : { ok: true, actor }
    );
    state.access.mockImplementation(({ item }) => ({
      'poi.read': item.id !== '5',
      'poi.update': item.id === '1' || item.id === '5',
    }));
    const response = await get('/locations?page=2&pageSize=100');
    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({
      data: [{ id: '1', name: 'Allowed', addresses: [] }],
      pagination: { page: 2, hasNextPage: true },
    });
    expect(state.locations).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, pageSize: 100, includeInvisible: true })
    );
    expect(state.access).toHaveBeenCalledWith(
      expect.objectContaining({
        actions: ['poi.read', 'poi.update'],
        contentType: 'poi.point-of-interest',
        forceExactScopeActions: ['poi.read', 'poi.update'],
      })
    );
  });
});

describe('voucher pre-write rejection contracts', () => {
  it.each([
    [],
    [{ name: 'Kultur', active: false }],
    [{ name: 'Kultur', active: true, dataTypes: ['news_item'] }],
  ])('rejects a category absent from the active voucher category set %j', async (...categories) => {
    const aggregate = await state.aggregate();
    state.aggregate.mockResolvedValue({ ...aggregate, categories: categories.flat() });
    const response = await dispatchSvaMainserverVouchersRequest(
      request('prepare', { voucher: { ...voucher, categories: [{ name: 'Kultur' }] } })
    );
    expect(response?.status).toBe(400);
    expect(state.write).not.toHaveBeenCalled();
    expect(state.reserve).not.toHaveBeenCalled();
  });
  it.each([{ dataTypes: undefined }, { dataTypes: [] }, { dataTypes: ['generic_item_voucher'] }])(
    'accepts an active category whose type scope permits vouchers: %j',
    async ({ dataTypes }) => {
      const aggregate = await state.aggregate();
      state.aggregate.mockResolvedValue({
        ...aggregate,
        categories: [{ name: 'Kultur', active: true, dataTypes }],
      });
      const response = await dispatchSvaMainserverVouchersRequest(
        request('prepare', { voucher: { ...voucher, categories: [{ name: 'Kultur' }] } })
      );
      expect(response?.status).toBe(200);
      expect(state.write).not.toHaveBeenCalled();
    }
  );
  it('rejects a foreign data provider and a voucher no longer belonging to the selected POI', async () => {
    const aggregate = await state.aggregate();
    state.aggregate.mockResolvedValue({
      ...aggregate,
      poi: { ...aggregate.poi, dataProvider: { id: 'foreign' } },
    });
    state.access.mockResolvedValue({ 'poi.read': true, 'poi.update': false });
    expect(
      (await dispatchSvaMainserverVouchersRequest(request('prepare', { voucher })))?.status
    ).toBe(403);
    state.aggregate.mockResolvedValue(aggregate);
    state.access.mockResolvedValue({ 'poi.read': true, 'poi.update': true });
    expect(
      (
        await dispatchSvaMainserverVouchersRequest(
          request('prepare', { voucher, voucherId: '999', baseFingerprint: fingerprint })
        )
      )?.status
    ).toBe(409);
    expect(state.write).not.toHaveBeenCalled();
  });
  it('rejects a content no-op and requires publish permission for a visible create', async () => {
    const target = existingVoucher();
    const aggregate = await state.aggregate();
    state.aggregate.mockResolvedValue({
      ...aggregate,
      poi: { ...aggregate.poi, vouchers: [target] },
    });
    const response = await dispatchSvaMainserverVouchersRequest(
      request('prepare', {
        voucher: { ...voucher, title: 'Alt', visible: true },
        voucherId: '2',
        baseFingerprint: voucherContentFingerprint(target),
      })
    );
    expect(await response?.json()).toMatchObject({ error: 'voucher_no_changes' });
    state.local.mockImplementation(({ action }) =>
      action === 'vouchers.publish'
        ? { ok: false, status: 403, error: 'forbidden', message: 'forbidden' }
        : { ok: true, actor: { instanceId: 'tenant', keycloakSubject: 'subject' } }
    );
    expect(
      (
        await dispatchSvaMainserverVouchersRequest(
          request('prepare', { voucher: { ...voucher, visible: true } })
        )
      )?.status
    ).toBe(403);
    expect(state.write).not.toHaveBeenCalled();
  });
  it('reports unsupported methods and provider failures without a successful mutation', async () => {
    expect(
      (
        await dispatchSvaMainserverVouchersRequest(
          new Request('https://studio.test/api/v1/mainserver/vouchers/2', { method: 'PUT' })
        )
      )?.status
    ).toBe(405);
    state.aggregate.mockRejectedValueOnce(new Error('upstream_unavailable'));
    expect(
      (await dispatchSvaMainserverVouchersRequest(request('prepare', { voucher })))?.status
    ).toBe(502);
    state.aggregate.mockRejectedValueOnce(new Error('voucher_snapshot_incomplete'));
    expect(
      (await dispatchSvaMainserverVouchersRequest(request('prepare', { voucher })))?.status
    ).toBe(409);
    expect(state.write).not.toHaveBeenCalled();
  });
});

describe('voucher deletion', () => {
  const deleteRequest = (voucherId = '2') =>
    new Request(`https://studio.test/api/v1/mainserver/vouchers/${voucherId}`, {
      method: 'DELETE',
    });

  beforeEach(() => {
    state.detail.mockResolvedValue({
      id: '2',
      dataProvider: { id: 'provider' },
      pointOfInterest: null,
      quota: null,
    });
    state.remove.mockResolvedValue({ id: '2' });
  });

  it('deletes with voucher permission and provider authorization even without a POI or quota', async () => {
    const response = await dispatchSvaMainserverVouchersRequest(deleteRequest());
    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ data: { id: '2' } });
    expect(state.local).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'vouchers.delete',
        resource: { contentType: 'vouchers.voucher', contentId: '2' },
      })
    );
    expect(state.provider).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'vouchers.delete',
        contentType: 'vouchers.voucher',
        contentId: '2',
        item: { id: '2', dataProvider: { id: 'provider' } },
      })
    );
    expect(state.remove).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        voucherId: '2',
        instanceId: 'tenant',
        actingPrincipalType: 'organization',
      })
    );
    expect(state.finalize).toHaveBeenCalledWith(
      expect.objectContaining({
        providerOutcome: 'succeeded',
        contentId: '2',
        completedSteps: ['provider_write', 'tombstone'],
      })
    );
    expect(state.aggregate).not.toHaveBeenCalled();
    expect(state.write).not.toHaveBeenCalled();
  });

  it('rejects missing CSRF before reading or deleting a voucher', async () => {
    state.csrf.mockReturnValue({ code: 'invalid' });
    expect((await dispatchSvaMainserverVouchersRequest(deleteRequest()))?.status).toBe(403);
    expect(state.detail).not.toHaveBeenCalled();
    expect(state.remove).not.toHaveBeenCalled();
  });

  it('requires vouchers.delete rather than generic content deletion rights', async () => {
    state.local.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'forbidden',
    });
    expect((await dispatchSvaMainserverVouchersRequest(deleteRequest()))?.status).toBe(403);
    expect(state.detail).not.toHaveBeenCalled();
    expect(state.remove).not.toHaveBeenCalled();
  });

  it('rejects a provider denial before deletion', async () => {
    state.provider.mockResolvedValue(new Response(null, { status: 403 }));
    expect((await dispatchSvaMainserverVouchersRequest(deleteRequest()))?.status).toBe(403);
    expect(state.remove).not.toHaveBeenCalled();
    expect(state.finalize).not.toHaveBeenCalled();
  });

  it('does not retry failed deletion or finalize it as successful', async () => {
    state.remove.mockRejectedValueOnce(new Error('upstream_unavailable'));
    expect((await dispatchSvaMainserverVouchersRequest(deleteRequest()))?.status).toBe(502);
    expect(state.remove).toHaveBeenCalledOnce();
    expect(state.finalize).not.toHaveBeenCalled();
  });

  it('rejects malformed voucher IDs without consulting the provider', async () => {
    expect((await dispatchSvaMainserverVouchersRequest(deleteRequest('invalid')))?.status).toBe(
      405
    );
    expect(state.detail).not.toHaveBeenCalled();
    expect(state.remove).not.toHaveBeenCalled();
  });
});

describe('recovery request trust boundaries', () => {
  it('requires CSRF, a valid prepared identity and permission before consulting the provider', async () => {
    const body = { preparationId: id, payloadHash: fingerprint };
    state.csrf.mockReturnValueOnce({ code: 'invalid' });
    expect((await dispatchSvaMainserverVouchersRequest(request('reconcile', body)))?.status).toBe(
      403
    );
    expect((await dispatchSvaMainserverVouchersRequest(request('reconcile', {})))?.status).toBe(
      400
    );
    state.local.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'forbidden',
    });
    expect((await dispatchSvaMainserverVouchersRequest(request('reconcile', body)))?.status).toBe(
      403
    );
    expect(state.aggregate).not.toHaveBeenCalled();
    expect(state.finalize).not.toHaveBeenCalled();
  });
  it('refuses a mismatched operation and an attempt whose preparation is not complete', async () => {
    const body = { preparationId: id, payloadHash: fingerprint };
    const mismatch = request('reconcile', body);
    mismatch.headers.set('X-SVA-Operation-Id', '40000000-0000-4000-8000-000000000002');
    expect((await dispatchSvaMainserverVouchersRequest(mismatch))?.status).toBe(400);
    expect(state.reserve).not.toHaveBeenCalled();
    expect((await dispatchSvaMainserverVouchersRequest(request('reconcile', body)))?.status).toBe(
      409
    );
    expect(state.aggregate).not.toHaveBeenCalled();
    expect(state.write).not.toHaveBeenCalled();
  });
  it('does not confirm recovery when exact resource read permission was revoked', async () => {
    const prepared = await dispatchSvaMainserverVouchersRequest(request('prepare', { voucher }));
    const { data } = await prepared!.json();
    const binding = state.complete.mock.calls.at(-1)![0].responseBody;
    state.reserve.mockResolvedValue({ status: 'replay', responseBody: binding });
    state.aggregate.mockResolvedValue({
      poi: {
        ...binding.expectedSnapshot,
        vouchers: binding.expectedSnapshot.vouchers.map(
          (item: Record<string, unknown>, index: number) => ({ ...item, id: String(index + 10) })
        ),
      },
    });
    state.detail.mockResolvedValue({ id: '11', dataProvider: null });
    state.access.mockResolvedValue({ 'vouchers.read': false });
    const response = await dispatchSvaMainserverVouchersRequest(
      request('reconcile', { preparationId: data.preparationId, payloadHash: data.payloadHash })
    );
    expect(response?.status).toBe(403);
    expect(state.finalize).not.toHaveBeenCalled();
    expect(state.write).not.toHaveBeenCalled();
  });
});
