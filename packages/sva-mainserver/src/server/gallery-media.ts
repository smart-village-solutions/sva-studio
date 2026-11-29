import {
  authorizeMediaPrimitiveForUser,
  isMediaAssetReady,
  withMediaService,
  reserveMainserverGalleryWrite,
  settleMainserverGalleryWrite,
  wasMainserverGalleryWriteRejected,
  withMainserverGalleryScope,
} from '@sva/auth-runtime/server';
import type { MainserverMutationActor } from './mutation-principal.js';
import { errorJson, withMutationNotApplied } from './content-route-core.js';

const operationIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;

export const readGalleryMediaSaveId = (request: Request): string | undefined => {
  const id = request.headers.get('X-SVA-Content-Media-Save-Operation-Id')?.trim();
  return id && operationIdPattern.test(id) ? id.toLowerCase() : undefined;
};

type GalleryMediaSave = Readonly<{
  operationId: string;
  actorSubject: string;
  originalTargetId?: string;
}>;

type GalleryMedia = readonly Readonly<{ hostMediaAssetId?: string }>[];

export const galleryAssetIds = (media: GalleryMedia) => [
  ...new Set(
    media.flatMap(({ hostMediaAssetId }) =>
      hostMediaAssetId ? [hostMediaAssetId.toLowerCase()] : []
    )
  ),
];

export const galleryOrderChanged = (ids: readonly string[], previousIds: readonly string[]) => {
  const previous = [...new Set(previousIds.map((id) => id.toLowerCase()))];
  return ids.length !== previous.length || ids.some((id, index) => id !== previous[index]);
};

type MediaAuthorization = Parameters<typeof authorizeMediaPrimitiveForUser>[0];

export async function authorizeGalleryMedia(
  scope: Pick<MediaAuthorization, 'ctx' | 'instanceId' | 'permissions'>,
  gallery: Readonly<{
    targetType: string;
    targetId?: string;
    ids: readonly string[];
    previousIds: readonly string[];
    unavailable: string;
    mediaSaveId?: string;
  }>
) {
  const manage = await authorizeMediaPrimitiveForUser({
    ...scope,
    action: 'media.reference.manage',
    resource: {
      targetType: gallery.targetType,
      ...(gallery.targetId ? { targetId: gallery.targetId } : {}),
    },
  });
  if (!manage.ok)
    return errorJson(manage.status, manage.error, manage.message, manage.permissionDenial);

  const previousIds = new Set(gallery.previousIds.map((id) => id.toLowerCase()));
  for (const assetId of gallery.ids) {
    const read = await authorizeMediaPrimitiveForUser({
      ...scope,
      action: 'media.read',
      resource: { assetId, visibility: 'public' },
    });
    if (!read.ok) return errorJson(read.status, read.error, read.message, read.permissionDenial);
    if (previousIds.has(assetId)) continue;

    const asset = await withMediaService(manage.actor.instanceId, (service) =>
      service.getAssetById(manage.actor.instanceId, assetId)
    );
    if (
      !asset ||
      asset.visibility !== 'public' ||
      (asset.lifecycleStatus === 'provisional' &&
        (!gallery.mediaSaveId ||
          asset.provisionalOperationId !== gallery.mediaSaveId ||
          asset.provisionalOwnerSubject !== scope.ctx.user.id)) ||
      !isMediaAssetReady(asset)
    ) {
      return errorJson(409, gallery.unavailable, gallery.unavailable);
    }
  }

  return null;
}

type GalleryMediaService = Parameters<Parameters<typeof withMediaService>[1]>[0];
type GalleryActor = Pick<
  MainserverMutationActor,
  'instanceId' | 'actorAccountId' | 'operationExternalId'
>;
type GalleryWriteTarget = Readonly<{
  targetType: string;
  targetId?: string;
  scopeId?: string;
  previousOperationId?: string;
}>;

export async function syncGalleryMedia(
  target: Readonly<{ instanceId: string; targetType: string; targetId: string }>,
  media: GalleryMedia,
  previousAssetIds: readonly string[],
  mediaSave: GalleryMediaSave | undefined,
  service: GalleryMediaService
) {
  const assetIds = galleryAssetIds(media);
  if (mediaSave)
    return service.completeGalleryContentSaveOperation({
      ...target,
      ...mediaSave,
      previousAssetIds,
      assetIds,
    });
  if (galleryOrderChanged(assetIds, previousAssetIds))
    await service.replaceGalleryReferences({ ...target, previousAssetIds, assetIds });
}

const voucherGalleryScope = (poiId: string) =>
  JSON.stringify(['vouchers.voucher', 'aggregate', poiId]);

export const withVoucherGalleryScope = <T>(
  instanceId: string,
  poiId: string,
  execute: () => Promise<T>
): Promise<T | undefined> =>
  withMainserverGalleryScope({ instanceId, scope: voucherGalleryScope(poiId) }, execute);

export const reserveGalleryWrite = (
  actor: GalleryActor,
  target: GalleryWriteTarget,
  mediaSave:
    Readonly<{ operationId: string; actorSubject: string; media: GalleryMedia }> | undefined
): Promise<boolean> =>
  reserveMainserverGalleryWrite(
    {
      ...actor,
      targetType: target.targetType,
      scope: target.scopeId
        ? voucherGalleryScope(target.scopeId)
        : JSON.stringify([
            target.targetType,
            target.targetId ? 'target' : 'create',
            target.targetId ?? actor.operationExternalId,
          ]),
      previousOperationId: target.previousOperationId,
    },
    async (service) =>
      !mediaSave ||
      service.claimEditorialMediaWrite({
        instanceId: actor.instanceId,
        targetType: target.targetType,
        targetId: target.targetId,
        operationId: mediaSave.operationId,
        actorSubject: mediaSave.actorSubject,
        assetIds: galleryAssetIds(mediaSave.media),
      }),
    mediaSave ? (service) => service.releaseEditorialMediaWrite({
      instanceId: actor.instanceId,
      targetType: target.targetType,
      operationId: mediaSave.operationId,
      actorSubject: mediaSave.actorSubject,
      unclaimed: true,
    }) : undefined
  );

export const galleryWriteConflict = (code: string): Response =>
  withMutationNotApplied(errorJson(409, code, code));

export async function readGalleryWriteRejection(
  actor: GalleryActor,
  targetType: string
): Promise<Response | undefined> {
  if (await wasMainserverGalleryWriteRejected({ ...actor, targetType }))
    return galleryWriteConflict('gallery_write_rejected');
}

export async function finishGalleryWrite(
  actor: GalleryActor,
  targetType: string,
  execute: (service: GalleryMediaService) => Promise<void>
): Promise<void> {
  if (!(await settleMainserverGalleryWrite({ ...actor, targetType }, 'applied', execute)))
    throw new Error('media_gallery_reservation_missing');
}

export async function rejectGalleryWrite(
  actor: GalleryActor,
  targetType: string,
  mediaSave?: Pick<GalleryMediaSave, 'operationId' | 'actorSubject'>
): Promise<void> {
  const released = await settleMainserverGalleryWrite(
    { ...actor, targetType },
    'not_applied',
    async (service) => {
      if (!mediaSave) return;
      if (
        !(await service.releaseEditorialMediaWrite({
          ...mediaSave,
          instanceId: actor.instanceId,
          targetType,
        }))
      )
        throw new Error('media_gallery_claim_release_failed');
    }
  );
  if (!released) throw new Error('media_gallery_reservation_missing');
}
