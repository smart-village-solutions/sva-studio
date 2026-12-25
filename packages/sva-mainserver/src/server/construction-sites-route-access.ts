import {
  authorizeContentPrimitiveForUser,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import {
  CONSTRUCTION_SITES_TYPE,
  type ConstructionSiteInput,
  type ConstructionSiteRecord,
} from './construction-sites-contract.js';
import { errorJson } from './content-route-core.js';
import {
  authorizeGalleryMedia,
  galleryAssetIds,
  galleryOrderChanged,
  syncGalleryMedia,
} from './gallery-media.js';
import type { MainserverMutationActor } from './mutation-principal.js';

export const constructionSiteLocalAccess = async (
  ctx: AuthenticatedRequestContext,
  action: string,
  contentId?: string
) => {
  const decision = await authorizeContentPrimitiveForUser({
    ctx,
    action,
    resource: { contentType: CONSTRUCTION_SITES_TYPE, ...(contentId ? { contentId } : {}) },
    credentialVisibleCompatibility: Boolean(contentId),
  });
  return decision.ok
    ? {
        instanceId: decision.actor.instanceId,
        keycloakSubject: decision.actor.keycloakSubject,
        activeOrganizationId: decision.actor.organizationId ?? ctx.activeOrganizationId,
      }
    : errorJson(decision.status, decision.error, decision.message, decision.permissionDenial);
};

export async function authorizeConstructionSiteMedia(
  ctx: AuthenticatedRequestContext,
  site: ConstructionSiteInput,
  previousIds: readonly string[],
  targetId?: string,
  mediaSaveId?: string
) {
  const ids = galleryAssetIds(site.mediaContents);
  if (!galleryOrderChanged(ids, previousIds)) return null;

  return authorizeGalleryMedia(
    { ctx },
    {
      targetType: CONSTRUCTION_SITES_TYPE,
      ...(targetId ? { targetId } : {}),
      ids,
      previousIds,
      unavailable: 'construction_site_media_unavailable',
      mediaSaveId,
    }
  );
}

export async function syncConstructionSiteMedia(
  actor: MainserverMutationActor,
  data: ConstructionSiteRecord,
  previousIds: readonly string[],
  mediaSave: Parameters<typeof syncGalleryMedia>[3],
  service: Parameters<typeof syncGalleryMedia>[4]
) {
  return syncGalleryMedia(
    { instanceId: actor.instanceId, targetType: CONSTRUCTION_SITES_TYPE, targetId: data.id },
    data.input.mediaContents,
    previousIds,
    mediaSave,
    service
  );
}
