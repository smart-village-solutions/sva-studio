import { beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({
  ref: vi.fn(),
  bind: vi.fn(),
  mediaAuthorization: vi.fn(),
  media: {
    listReferencesByTarget: vi.fn(),
    replaceReferences: vi.fn(),
    replaceGalleryReferences: vi.fn(),
    getAssetById: vi.fn(),
  },
}));
vi.mock('@sva/auth-runtime/server', async (original) => ({
  isMediaAssetReady: (await original<typeof import('@sva/auth-runtime/server')>())
    .isMediaAssetReady,
  authorizeMediaPrimitiveForUser: state.mediaAuthorization,
  loadExternalContentReferenceBySourceEntity: state.ref,
  bindExternalContentReference: state.bind,
  withExternalContentMutationLock: ({ execute }: { execute: () => Promise<unknown> }) => execute(),
  withMediaService: (_instance: string, execute: (media: typeof state.media) => unknown) =>
    execute(state.media),
}));
import {
  authorizeVoucherMedia,
  reconcileVoucherReferences,
  syncVoucherMedia,
} from './poi-route-vouchers.js';
import type { AuthenticatedRequestContext } from '@sva/auth-runtime/server';
const ctx = { user: { instanceId: 'tenant', id: 'subject' } } as AuthenticatedRequestContext;
beforeEach(() => {
  vi.clearAllMocks();
});
describe('voucher Studio reference preservation', () => {
  it('rebinds stable Core history and moves media references in the same media transaction', async () => {
    state.ref
      .mockResolvedValueOnce({ id: 'ref', contentId: 'core' })
      .mockResolvedValueOnce(undefined);
    const reference = {
      id: 'media-ref',
      assetId: 'asset',
      targetType: 'vouchers.voucher',
      targetId: '2',
      role: 'gallery_item',
      sortOrder: 0,
    };
    state.media.listReferencesByTarget.mockImplementation(async (_tenant, _type, id) =>
      id === '2' ? [reference] : []
    );
    await reconcileVoucherReferences(
      'tenant',
      [{ previousId: '2', id: '20' }],
      state.media as never
    );
    expect(state.bind).toHaveBeenCalledWith({
      instanceId: 'tenant',
      referenceId: 'ref',
      sourceEntityId: '20',
    });
    expect(state.media.replaceReferences.mock.calls.map(([call]) => call)).toEqual([
      { instanceId: 'tenant', targetType: 'vouchers.voucher', targetId: '2', references: [] },
      {
        instanceId: 'tenant',
        targetType: 'vouchers.voucher',
        targetId: '20',
        references: [{ ...reference, targetId: '20' }],
      },
    ]);
  });
  it('does not overwrite an unrelated Core identity', async () => {
    state.ref
      .mockResolvedValueOnce({ id: 'ref', contentId: 'core' })
      .mockResolvedValueOnce({ id: 'other-ref', contentId: 'different' });
    await expect(
      reconcileVoucherReferences('tenant', [{ previousId: '2', id: '20' }], state.media as never)
    ).rejects.toThrow('voucher_identity_conflict');
    expect(state.bind).not.toHaveBeenCalled();
  });
  it('checks media permissions and readiness before provider writes', async () => {
    state.mediaAuthorization.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'forbidden',
    });
    expect((await authorizeVoucherMedia(ctx, [{ hostMediaAssetId: 'asset' }], []))?.status).toBe(
      403
    );
    expect(state.media.getAssetById).not.toHaveBeenCalled();
    state.mediaAuthorization.mockResolvedValue({ ok: true, actor: { instanceId: 'tenant' } });
    state.media.getAssetById.mockResolvedValue({
      visibility: 'protected',
      uploadStatus: 'processed',
      processingStatus: 'ready',
    });
    expect((await authorizeVoucherMedia(ctx, [{ hostMediaAssetId: 'asset' }], []))?.status).toBe(
      409
    );
  });
  it('requires reference management when a voucher gallery is reordered', async () => {
    state.mediaAuthorization.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'forbidden',
    });

    const denial = await authorizeVoucherMedia(
      ctx,
      [{ hostMediaAssetId: 'b' }, { hostMediaAssetId: 'a' }],
      ['a', 'b'],
      '20'
    );

    expect(denial?.status).toBe(403);
    expect(state.mediaAuthorization).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'media.reference.manage',
        resource: { targetType: 'vouchers.voucher', targetId: '20' },
      })
    );
  });
  it('passes the new order to the gallery repository and skips an unchanged order', async () => {
    const media = [{ hostMediaAssetId: 'B' }, { hostMediaAssetId: 'a' }];

    await syncVoucherMedia('tenant', '20', media, ['b', 'A'], undefined, state.media as never);
    expect(state.media.replaceGalleryReferences).not.toHaveBeenCalled();
    await syncVoucherMedia('tenant', '20', media, ['a', 'b'], undefined, state.media as never);

    expect(state.media.replaceGalleryReferences).toHaveBeenCalledExactlyOnceWith({
      instanceId: 'tenant',
      targetType: 'vouchers.voucher',
      targetId: '20',
      assetIds: ['b', 'a'],
      previousAssetIds: ['a', 'b'],
    });
    expect(state.media.replaceReferences).not.toHaveBeenCalled();
  });

  it('checks read access on retained gallery assets and availability only on additions', async () => {
    state.mediaAuthorization.mockResolvedValue({ ok: true, actor: { instanceId: 'tenant' } });
    state.media.getAssetById.mockResolvedValue({
      visibility: 'public',
      uploadStatus: 'processed',
      processingStatus: 'ready',
      lifecycleStatus: 'provisional',
    });

    await expect(
      authorizeVoucherMedia(
        ctx,
        [{ hostMediaAssetId: 'a' }, { hostMediaAssetId: 'b' }],
        ['a'],
        '20'
      )
    ).resolves.toHaveProperty('status', 409);
    expect(state.mediaAuthorization).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'media.read',
        resource: { assetId: 'a', visibility: 'public' },
      })
    );
    expect(state.media.getAssetById).toHaveBeenCalledExactlyOnceWith('tenant', 'b');
  });
});
