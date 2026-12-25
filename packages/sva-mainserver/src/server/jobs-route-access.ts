import {
  authorizeContentPrimitiveForUser,
  authorizeMainserverCreatePrincipal,
  readConfiguredPluginTenantAccess,
  resolveEffectivePermissions,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import { JOBS_TYPE, type JobInput, type JobRecord } from './jobs-contract.js';
import { errorJson } from './content-route-core.js';
import {
  authorizeGalleryMedia,
  galleryAssetIds,
  galleryOrderChanged,
  syncGalleryMedia,
} from './gallery-media.js';
import {
  resolveMainserverResourceActor,
  type MainserverMutationActor,
} from './mutation-principal.js';
import type { SvaMainserverConnectionInput } from '../types.js';
import { emitMainserverMutationAuthorizationAudit } from './mutation-principal-authorization-audit.js';

export const jobLocalAccess = async (
  ctx: AuthenticatedRequestContext,
  action: string,
  contentId?: string
) => {
  const decision = await authorizeContentPrimitiveForUser({
    ctx,
    action,
    resource: { contentType: JOBS_TYPE, ...(contentId ? { contentId } : {}) },
    // The resource handlers authorize the record against its verified provider.
    credentialVisibleCompatibility: action === 'jobs.read' || Boolean(contentId),
  });
  if (!decision.ok) {
    return errorJson(decision.status, decision.error, decision.message, decision.permissionDenial);
  }
  const moduleAccess = await readConfiguredPluginTenantAccess(decision.actor.instanceId, 'jobs');
  if (!moduleAccess.allowed) return errorJson(403, 'forbidden', 'forbidden');
  return {
    instanceId: decision.actor.instanceId,
    keycloakSubject: decision.actor.keycloakSubject,
    activeOrganizationId: decision.actor.organizationId ?? ctx.activeOrganizationId,
  };
};

export async function authorizeJobCategoryLookup(
  request: Request,
  ctx: AuthenticatedRequestContext,
  authorizedActor: SvaMainserverConnectionInput
) {
  const actor = await resolveMainserverResourceActor({ request, ctx, authorizedActor });
  if (!actor) return errorJson(403, 'forbidden', 'forbidden');
  const permissions = await resolveEffectivePermissions({
    instanceId: actor.instanceId,
    keycloakSubject: actor.keycloakSubject,
    ...(actor.activeOrganizationId ? { organizationId: actor.activeOrganizationId } : {}),
  });
  if (!permissions.ok) return errorJson(503, 'database_unavailable', 'database_unavailable');
  const allowed = ['jobs.read', 'jobs.create'].some(
    (action) =>
      authorizeMainserverCreatePrincipal({
        ...actor,
        action,
        contentType: JOBS_TYPE,
        permissions: permissions.permissions,
        actingPrincipalType: actor.mutationPrincipalContext.actingPrincipalType,
      }).allowed
  );
  return allowed ? actor : errorJson(403, 'forbidden', 'forbidden');
}

export async function authorizeJobMedia(
  ctx: AuthenticatedRequestContext,
  actor: MainserverMutationActor,
  job: JobInput,
  previousIds: readonly string[],
  targetId?: string,
  mediaSaveId?: string
) {
  const ids = galleryAssetIds(job.mediaContents);
  if (!galleryOrderChanged(ids, previousIds)) return null;

  const permissions = await resolveEffectivePermissions({
    instanceId: actor.instanceId,
    keycloakSubject: actor.keycloakSubject,
    ...(actor.activeOrganizationId ? { organizationId: actor.activeOrganizationId } : {}),
  });
  if (!permissions.ok) return errorJson(503, 'database_unavailable', 'database_unavailable');
  return authorizeGalleryMedia(
    { ctx, instanceId: actor.instanceId, permissions: permissions.permissions },
    {
      targetType: JOBS_TYPE,
      ...(targetId ? { targetId } : {}),
      ids,
      previousIds,
      unavailable: 'job_media_unavailable',
      mediaSaveId,
    }
  );
}

export async function authorizeJobPublication(actor: MainserverMutationActor) {
  const permissions = await resolveEffectivePermissions({
    instanceId: actor.instanceId,
    keycloakSubject: actor.keycloakSubject,
    ...(actor.activeOrganizationId ? { organizationId: actor.activeOrganizationId } : {}),
  });
  if (!permissions.ok) return errorJson(503, 'database_unavailable', 'database_unavailable');
  const decision = authorizeMainserverCreatePrincipal({
    ...actor,
    action: 'content.publish',
    contentType: JOBS_TYPE,
    permissions: permissions.permissions,
    actingPrincipalType: actor.mutationPrincipalContext.actingPrincipalType,
  });
  await emitMainserverMutationAuthorizationAudit({
    actor,
    action: 'content.publish',
    contentType: JOBS_TYPE,
    authorizationMode: decision.authorizationMode,
    resolverMode: decision.resolverMode,
    allowed: decision.allowed,
    ...(!decision.allowed ? { reasonCode: decision.reason } : {}),
  });
  return decision.allowed ? null : errorJson(403, 'forbidden', 'forbidden');
}

export async function syncJobMedia(
  actor: MainserverMutationActor,
  data: JobRecord,
  previousIds: readonly string[],
  mediaSave: Parameters<typeof syncGalleryMedia>[3],
  service: Parameters<typeof syncGalleryMedia>[4]
) {
  return syncGalleryMedia(
    { instanceId: actor.instanceId, targetType: JOBS_TYPE, targetId: data.id },
    data.input.mediaContents,
    previousIds,
    mediaSave,
    service
  );
}
