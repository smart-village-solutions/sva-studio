import {
  bindExternalContentReference,
  loadExternalContentReferenceBySourceEntity,
  withExternalContentMutationLock,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import {
  authorizeGalleryMedia,
  galleryAssetIds,
  galleryOrderChanged,
  syncGalleryMedia,
} from './gallery-media.js';
export async function reconcileVoucherReferences(
  instanceId: string,
  changes: readonly Readonly<{
    previousId: string;
    id: string;
  }>[],
  media: Parameters<typeof syncGalleryMedia>[4]
) {
  for (const change of changes) {
    if (change.previousId === change.id) continue;
    const previous = await loadExternalContentReferenceBySourceEntity({
      instanceId,
      sourceSystem: 'mainserver',
      sourceEntityType: 'vouchers.voucher',
      sourceEntityId: change.previousId,
      exactSourceEntityType: true,
    });
    if (previous)
      await withExternalContentMutationLock({
        instanceId,
        referenceId: previous.id,
        execute: async () => {
          const next = await loadExternalContentReferenceBySourceEntity({
            instanceId,
            sourceSystem: 'mainserver',
            sourceEntityType: 'vouchers.voucher',
            sourceEntityId: change.id,
            exactSourceEntityType: true,
          });
          if (next && next.contentId !== previous.contentId)
            throw new Error('voucher_identity_conflict');
          await bindExternalContentReference({
            instanceId,
            referenceId: previous.id,
            sourceEntityId: change.id,
          });
        },
      });
    const previousReferences = await media.listReferencesByTarget(
      instanceId,
      'vouchers.voucher',
      change.previousId
    );
    if (!previousReferences.length) continue;
    const next = await media.listReferencesByTarget(instanceId, 'vouchers.voucher', change.id);
    if (next.length) throw new Error('voucher_identity_conflict');
    // Both replacements use the same instance transaction, retaining reference IDs.
    await media.replaceReferences({
      instanceId,
      targetType: 'vouchers.voucher',
      targetId: change.previousId,
      references: [],
    });
    await media.replaceReferences({
      instanceId,
      targetType: 'vouchers.voucher',
      targetId: change.id,
      references: previousReferences.map((reference) => ({ ...reference, targetId: change.id })),
    });
  }
}
export async function authorizeVoucherMedia(
  ctx: AuthenticatedRequestContext,
  media: readonly Readonly<{
    hostMediaAssetId?: string;
  }>[],
  previousIds: readonly string[],
  targetId?: string,
  mediaSaveId?: string
) {
  const ids = galleryAssetIds(media);
  if (!galleryOrderChanged(ids, previousIds)) return null;

  return authorizeGalleryMedia(
    { ctx },
    {
      targetType: 'vouchers.voucher',
      ...(targetId ? { targetId } : {}),
      ids,
      previousIds,
      unavailable: 'voucher_media_unavailable',
      mediaSaveId,
    }
  );
}
export async function syncVoucherMedia(
  instanceId: string,
  targetId: string,
  media: readonly Readonly<{
    hostMediaAssetId?: string;
  }>[],
  previousIds: readonly string[],
  mediaSave: Parameters<typeof syncGalleryMedia>[3],
  service: Parameters<typeof syncGalleryMedia>[4]
) {
  return syncGalleryMedia(
    { instanceId, targetType: 'vouchers.voucher', targetId },
    media,
    previousIds,
    mediaSave,
    service
  );
}
