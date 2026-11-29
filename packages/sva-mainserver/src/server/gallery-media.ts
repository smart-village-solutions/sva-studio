import {
  authorizeMediaPrimitiveForUser,
  isMediaAssetReady,
  withMediaService,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import { errorJson } from './content-route-core.js';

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

export async function syncGalleryMedia(
  target: Readonly<{ instanceId: string; targetType: string; targetId: string }>,
  media: Parameters<typeof galleryAssetIds>[0],
  previousAssetIds: readonly string[],
  mediaSave?: GalleryMediaSave
) {
  const assetIds = galleryAssetIds(media);
  if (mediaSave)
    return withMediaService(target.instanceId, (service) =>
      service.completeGalleryContentSaveOperation({
        ...target,
        ...mediaSave,
        previousAssetIds,
        assetIds,
      })
    );
  if (!galleryOrderChanged(assetIds, previousAssetIds)) return;

  await withMediaService(target.instanceId, (service) =>
    service.replaceGalleryReferences({ ...target, previousAssetIds, assetIds })
  );
}

export async function claimGalleryMediaWrite(
  target: Readonly<{ instanceId: string; targetType: string; targetId?: string }>,
  ctx: AuthenticatedRequestContext,
  operationId: string,
  media: GalleryMedia
): Promise<boolean> {
  return withMediaService(target.instanceId, (service) =>
    service.claimEditorialMediaWrite({
      ...target,
      operationId,
      actorSubject: ctx.user.id,
      assetIds: galleryAssetIds(media),
    })
  );
}

export async function releaseGalleryMediaWrite(
  target: Readonly<{ instanceId: string; targetType: string }>,
  ctx: AuthenticatedRequestContext,
  operationId: string
): Promise<void> {
  await withMediaService(target.instanceId, (service) =>
    service.releaseEditorialMediaWrite({ ...target, operationId, actorSubject: ctx.user.id })
  );
}
