import { recoverProjectionCredentials } from './iam-content-list-projection-credential-recovery.server.js';
import {
  withAuthenticatedUser,
  resolveEffectivePermissions,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';

import {
  createListErrorResponse,
  EMPTY_VISIBLE_TYPE_SENTINEL,
  isMainserverContentType,
  type MainserverContentType,
} from './iam-content-list-api.shared.js';
import {
  authorizeRequestedTypes,
  resolveProjectionActorAccountId,
} from './iam-content-list-projection-authorization.server.js';
import type {
  ContentProjectionSyncTarget,
  MainserverProjectionMutationOperation,
} from './iam-content-list-projection-model.server.js';
import {
  refreshGenericItemSiblingProjections,
  refreshMainserverProjectionForMutation,
  queueConfirmedMainserverProjection,
} from './iam-content-list-projection-mutation.server.js';
import { markMainserverProjectionOutdated } from './iam-content-list-projection-repository-sync-state.server.js';
import {
  GENERIC_ITEMS_CONTENT_TYPE,
  mainserverMutationProjectionLoaders,
  registeredGenericItemContentTypes,
} from './iam-content-list-projection-source.server.js';
import {
  triggerMainserverProjectionRefresh,
  triggerMainserverProjectionRefreshBatch,
} from './iam-content-list-projection-sync.server.js';
import { buildProjectionTargets } from './iam-content-list-projection-source-binding.server.js';

export { listProjectedContents } from './iam-content-list-projection-list.server.js';
export type { ProjectionRow } from './iam-content-list-projection-model.server.js';
export { resetContentProjectionRuntimeStateForTests } from './iam-content-list-projection-sync.server.js';

export { markMainserverProjectionOutdated } from './iam-content-list-projection-repository-sync-state.server.js';

export const refreshProjectedContents = async (
  ctx: AuthenticatedRequestContext,
  input: {
    readonly visibleTypes?: readonly string[];
    readonly force?: boolean;
    readonly recoverCredentials?: boolean;
    readonly originalRequestId?: string;
  },
  request?: Request
): Promise<Response> => {
  const { getWorkspaceContext } = await import('@sva/server-runtime');
  // The list reports one state per principal. Expand each requested type into principals only once.
  const normalizedVisibleTypes = [...new Set(input.visibleTypes)].filter(
    (value) => value.trim().length > 0 && value !== EMPTY_VISIBLE_TYPE_SENTINEL
  );
  const typeAuthorization = await authorizeRequestedTypes(ctx, normalizedVisibleTypes);
  if (typeAuthorization instanceof Response) return typeAuthorization;

  const mainserverTypes = typeAuthorization.allowedTypes.filter(isMainserverContentType);
  const instanceId = ctx.user.instanceId;
  if (!instanceId) {
    return createListErrorResponse(
      400,
      'invalid_instance_id',
      'Kein Instanzkontext für diese Inhalte vorhanden.',
      getWorkspaceContext().requestId
    );
  }
  const actorAccountResult = await resolveProjectionActorAccountId({
    ctx,
    instanceId,
    mainserverTypes,
    visibilityRules: [],
    permissions: typeAuthorization.permissions,
  });
  if (actorAccountResult instanceof Response) return actorAccountResult;

  const targets = await buildProjectionTargets(ctx, mainserverTypes, actorAccountResult);
  const waitForCompletion = process.env.SVA_CONTENT_PROJECTION_HOT_COMPLETION_ENABLED === 'false';
  const refreshResult = input.recoverCredentials
    ? await recoverProjectionCredentials(
        targets,
        input.force === true,
        input.originalRequestId,
        (target) => reauthorizeProjectionRecovery(ctx, request, target.contentType)
      )
    : await triggerMainserverProjectionRefreshBatch(targets, {
        force: input.force === true,
        awaitCompletion: waitForCompletion,
        trigger: 'manual',
      });
  if (!input.recoverCredentials && !waitForCompletion && refreshResult.status === 'failed') {
    return createListErrorResponse(
      503,
      'database_unavailable',
      'Der Mainserver-Abgleich konnte nicht angenommen werden.',
      getWorkspaceContext().requestId
    );
  }
  return new Response(
    JSON.stringify({
      data: refreshResult,
      ...(getWorkspaceContext().requestId ? { requestId: getWorkspaceContext().requestId } : {}),
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};

export const refreshProjectedContentsForMainserverMutation = async (input: {
  readonly instanceId: string;
  readonly keycloakSubject: string;
  readonly actorAccountId?: string;
  readonly auditActorAccountId?: string;
  readonly actorDisplayName?: string;
  readonly ownershipPrincipal?: Readonly<{
    type: 'account' | 'organization';
    id: string;
  }>;
  readonly preserveExistingContentState?: boolean;
  readonly transferActorReadContext?: ContentProjectionSyncTarget['transferActorReadContext'];
  readonly mutationRef?: string;
  readonly contentType: MainserverContentType;
  readonly organizationId?: string;
  readonly actingPrincipalType: 'organization' | 'user';
  readonly credentialFingerprint: string;
  readonly authorizationMode: 'credential_visible_compatibility' | 'exact';
  readonly operation?: MainserverProjectionMutationOperation;
  readonly entityId?: string;
  readonly deferConfirmedProjection?: true;
}): Promise<true | undefined> => {
  if (!input.actorAccountId) return undefined;

  const target = {
    instanceId: input.instanceId,
    keycloakSubject: input.keycloakSubject,
    actorAccountId: input.actorAccountId,
    ...(input.auditActorAccountId ? { auditActorAccountId: input.auditActorAccountId } : {}),
    ...(input.actorDisplayName ? { actorDisplayName: input.actorDisplayName } : {}),
    ...(input.ownershipPrincipal ? { ownershipPrincipal: input.ownershipPrincipal } : {}),
    ...(input.preserveExistingContentState ? { preserveExistingContentState: true } : {}),
    ...(input.transferActorReadContext
      ? { transferActorReadContext: input.transferActorReadContext }
      : {}),
    ...(input.mutationRef ? { mutationRef: input.mutationRef } : {}),
    contentType: input.contentType,
    ...(input.organizationId ? { organizationId: input.organizationId } : {}),
    actingPrincipalType: input.actingPrincipalType,
    credentialFingerprint: input.credentialFingerprint,
    authorizationMode: input.authorizationMode,
  } satisfies ContentProjectionSyncTarget;
  const supportsTargetedMutationRefresh =
    input.contentType in mainserverMutationProjectionLoaders &&
    typeof input.entityId === 'string' &&
    input.entityId.length > 0 &&
    (input.operation === 'create' || input.operation === 'update' || input.operation === 'delete');

  if (supportsTargetedMutationRefresh) {
    const refresh =
      input.contentType === GENERIC_ITEMS_CONTENT_TYPE ||
      registeredGenericItemContentTypes.has(input.contentType)
        ? refreshGenericItemSiblingProjections
        : refreshMainserverProjectionForMutation;
    const mutation = { target, operation: input.operation, entityId: input.entityId };
    if (input.deferConfirmedProjection && input.operation !== 'delete') {
      return queueConfirmedMainserverProjection(mutation, refresh);
    }
    return refresh(mutation);
  }

  if (input.deferConfirmedProjection) {
    await markMainserverProjectionOutdated(target.instanceId, target.contentType);
    await triggerMainserverProjectionRefresh(target, {
      force: true,
      awaitCompletion: false,
      trigger: 'mutation_follow_up',
    });
    return true;
  }
  await triggerMainserverProjectionRefresh(target, {
    force: true,
    awaitCompletion: true,
    trigger: 'mutation_follow_up',
  });
  return undefined;
};

type RecoveryPermissionRevision = Extract<
  Awaited<ReturnType<typeof resolveEffectivePermissions>>,
  { ok: true }
>['permissionRevision'];

// Reuse the browser authentication path, including current session/org and lifecycle checks.
export const reauthorizeProjectionRecovery = async (
  original: AuthenticatedRequestContext,
  request: Request | undefined,
  contentType: string
): Promise<RecoveryPermissionRevision | null> => {
  let revision: RecoveryPermissionRevision | null = null;
  if (!request) return null;
  try {
    await withAuthenticatedUser(request, async (current) => {
      if (
        current.sessionId !== original.sessionId ||
        current.user.id !== original.user.id ||
        current.user.instanceId !== original.user.instanceId ||
        current.activeOrganizationId !== original.activeOrganizationId
      ) {
        return new Response(null, { status: 403 });
      }
      // Capture before authorizing: a later revision can only invalidate this proof at commit.
      const resolved = await resolveEffectivePermissions({
        instanceId: current.user.instanceId ?? '',
        keycloakSubject: current.user.id,
        ...(current.activeOrganizationId ? { organizationId: current.activeOrganizationId } : {}),
      });
      if (!resolved.ok || !resolved.permissionRevision) return new Response(null, { status: 403 });
      const authorization = await authorizeRequestedTypes(current, [contentType]);
      if (!(authorization instanceof Response)) revision = resolved.permissionRevision;
      return new Response(null, { status: 204 });
    });
  } catch {
    return null;
  }
  return revision;
};
