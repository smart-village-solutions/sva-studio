import { resolveContentRecordActions } from './content-type-authorization.js';
import { isConfiguredPluginTenantEffectivelyActive } from '../plugin-tenant-lifecycle/access.js';
import {
  GENERIC_CONTENT_TYPE,
  summarizeContentAccess,
  type IamContentAccessSummary,
} from '@sva/core';
import { createPermissionDenialDetailsForAction } from '@sva/core';
import { evaluateAuthorizeDecision, type EffectivePermission } from '@sva/iam-core';
import {
  getWorkspaceContext,
  toJsonErrorResponse,
  toSafeLogPath,
  withRequestContext,
} from '@sva/server-runtime';
import { createApiError } from '../iam-account-management/api-helpers.js';
import { ensureFeature, getFeatureFlags } from '../iam-account-management/feature-flags.js';
import { resolveEffectivePermissions } from '../iam-authorization/permission-store.js';
import { logger as accountLogger, resolveActorInfo } from '../iam-account-management/shared.js';
import type { AuthenticatedRequestContext } from '../middleware.js';
import { withAuthenticatedUser } from '../middleware.js';
import { getSession } from '../redis-session.js';
import {
  buildContentAuthorizeRequest,
  type ContentReadAction,
  type ContentAuthorizationAction,
  type ContentAuthorizationResource,
} from './request-authorization.js';

export type ResolvedContentActor = {
  actor: {
    instanceId: string;
    keycloakSubject: string;
    actorAccountId?: string;
    actorDisplayName: string;
    requestId?: string;
    traceId?: string;
    activeOrganizationId?: string;
  };
};

export type { ContentReadAction } from './request-authorization.js';

type ContentAuthorizationOptions = {
  readonly permissions?: readonly EffectivePermission[];
};

const contentPermissionUnavailable = (requestId?: string): Response =>
  createApiError(
    503,
    'database_unavailable',
    'Berechtigungen konnten nicht geprüft werden.',
    requestId
  );

const logContentAuthorizationDenied = (
  actor: ResolvedContentActor['actor'],
  action: ContentAuthorizationAction,
  resource: ContentAuthorizationResource,
  reason: string
) => {
  accountLogger.warn('Content authorization denied', {
    operation: 'content_authorize',
    instance_id: actor.instanceId,
    request_id: actor.requestId,
    trace_id: actor.traceId,
    action,
    domain_capability: resource.domainCapability,
    primitive_action: action,
    content_id: resource.contentId,
    content_type: resource.contentType,
    organization_id: resource.organizationId,
    reason,
  });
};

export const resolveContentAuthorizationPermissions = async (
  actor: ResolvedContentActor['actor'],
  organizationId = actor.activeOrganizationId
): Promise<{ permissions: readonly EffectivePermission[] } | { error: Response }> => {
  try {
    const resolved = await resolveEffectivePermissions({
      instanceId: actor.instanceId,
      keycloakSubject: actor.keycloakSubject,
      organizationId,
    });

    if (!resolved.ok) {
      accountLogger.error('Content authorization resolution failed', {
        operation: 'content_authorize',
        instance_id: actor.instanceId,
        request_id: actor.requestId,
        trace_id: actor.traceId,
        organization_id: organizationId,
        error: resolved.error,
      });

      return { error: contentPermissionUnavailable(actor.requestId) };
    }

    return { permissions: resolved.permissions };
  } catch (error) {
    accountLogger.error('Content authorization failed', {
      operation: 'content_authorize',
      instance_id: actor.instanceId,
      request_id: actor.requestId,
      trace_id: actor.traceId,
      organization_id: organizationId,
      error: error instanceof Error ? error.message : String(error),
    });

    return { error: contentPermissionUnavailable(actor.requestId) };
  }
};

const requiredContentActions = (
  action: ContentAuthorizationAction,
  resource: ContentAuthorizationResource
): readonly ContentAuthorizationAction[] | undefined => {
  if (
    !resource.contentId ||
    ![
      'content.updateMetadata',
      'content.updatePayload',
      'content.delete',
      'content.transferOwnership',
    ].includes(action)
  )
    return [action];
  const transfer = action === 'content.transferOwnership';
  if (!resource.contentType || resource.contentType === GENERIC_CONTENT_TYPE) {
    return transfer ? [action, 'content.read', 'content.updateMetadata'] : [action, 'content.read'];
  }
  const declared = resolveContentRecordActions(resource.contentType);
  if (!declared || !isReadAction(declared.requiredReadAction)) return undefined;
  if (!transfer) return [action, declared.requiredReadAction];
  const update = declared.requiredUpdateAction;
  return update && isUpdateAction(update)
    ? [action, declared.requiredReadAction, update]
    : undefined;
};

const isReadAction = (action: string): action is ContentReadAction => action.endsWith('.read');
const isUpdateAction = (action: string): action is `${string}.update` => action.endsWith('.update');

export const authorizeContentAction = async (
  actor: ResolvedContentActor['actor'],
  action: ContentAuthorizationAction,
  resource: ContentAuthorizationResource = {},
  options: ContentAuthorizationOptions = {}
): Promise<Response | null> => {
  const organizationId = resource.contentId
    ? actor.activeOrganizationId
    : (resource.organizationId ?? actor.activeOrganizationId);
  try {
    const resolvedPermissions = options.permissions
      ? { permissions: options.permissions }
      : await resolveContentAuthorizationPermissions(actor, organizationId);

    if ('error' in resolvedPermissions) {
      return resolvedPermissions.error;
    }

    const moduleId = resource.contentType?.split('.')[0];
    if (
      action.startsWith('content.') &&
      moduleId &&
      resource.contentType !== GENERIC_CONTENT_TYPE
    ) {
      const active = await isConfiguredPluginTenantEffectivelyActive(actor.instanceId, moduleId);
      if (!active)
        return createApiError(
          403,
          'forbidden',
          'Keine Berechtigung für diese Inhaltsoperation.',
          actor.requestId
        );
    }

    const requiredActions = requiredContentActions(action, resource);
    if (!requiredActions)
      return createApiError(403, 'forbidden', 'Kein Zugriff auf den Inhalt.', actor.requestId);
    for (const required of requiredActions) {
      const request = buildContentAuthorizeRequest(actor, required, resource);
      const decision = evaluateAuthorizeDecision(request, resolvedPermissions.permissions);
      if (decision.allowed) continue;

      logContentAuthorizationDenied(actor, required, resource, decision.reason);
      const permissionDenial = createPermissionDenialDetailsForAction(required, decision.reason);
      return createApiError(
        403,
        'forbidden',
        'Keine Berechtigung für diese Inhaltsoperation.',
        actor.requestId,
        {
          ...permissionDenial,
          reason_code: 'capability_authorization_denied',
          ...(resource.domainCapability ? { domain_capability: resource.domainCapability } : {}),
          primitive_action: required,
          resource_type: 'content',
          ...(resource.contentId ? { resource_id: resource.contentId } : {}),
        }
      );
    }
    return null;
  } catch (error) {
    accountLogger.error('Content authorization failed', {
      operation: 'content_authorize',
      instance_id: actor.instanceId,
      request_id: actor.requestId,
      trace_id: actor.traceId,
      action,
      domain_capability: resource.domainCapability,
      primitive_action: action,
      error: error instanceof Error ? error.message : String(error),
    });

    return contentPermissionUnavailable(actor.requestId);
  }
};

export const resolveContentAccess = async (
  actor: ResolvedContentActor['actor']
): Promise<IamContentAccessSummary> => {
  try {
    const resolved = await resolveEffectivePermissions({
      instanceId: actor.instanceId,
      keycloakSubject: actor.keycloakSubject,
      organizationId: actor.activeOrganizationId,
    });

    if (!resolved.ok) {
      accountLogger.error('Content access resolution failed', {
        operation: 'content_access',
        instance_id: actor.instanceId,
        request_id: actor.requestId,
        trace_id: actor.traceId,
        error: resolved.error,
      });

      return {
        state: 'blocked',
        canRead: false,
        canCreate: false,
        canUpdate: false,
        reasonCode: 'context_restricted',
        organizationIds: [],
        sourceKinds: [],
      };
    }

    return summarizeContentAccess(resolved.permissions);
  } catch (error) {
    accountLogger.error('Content access resolution failed', {
      operation: 'content_access',
      instance_id: actor.instanceId,
      request_id: actor.requestId,
      trace_id: actor.traceId,
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      state: 'blocked',
      canRead: false,
      canCreate: false,
      canUpdate: false,
      reasonCode: 'context_restricted',
      organizationIds: [],
      sourceKinds: [],
    };
  }
};

export const withContentRequestContext = <T>(
  request: Request,
  work: () => Promise<T>
): Promise<T> => withRequestContext({ request, fallbackWorkspaceId: 'default' }, work);

export const withAuthenticatedContentHandler = (
  request: Request,
  handler: (request: Request, ctx: AuthenticatedRequestContext) => Promise<Response>
): Promise<Response> =>
  withContentRequestContext(request, async () => {
    try {
      return await withAuthenticatedUser(request, (ctx) => handler(request, ctx));
    } catch (error) {
      const requestContext = getWorkspaceContext();
      accountLogger.error('IAM content request failed unexpectedly', {
        operation: 'iam_content_request',
        endpoint: toSafeLogPath(request.url),
        request_id: requestContext.requestId,
        trace_id: requestContext.traceId,
        error_type: error instanceof Error ? error.constructor.name : typeof error,
        error_message: error instanceof Error ? error.message : String(error),
      });

      return toJsonErrorResponse(500, 'internal_error', 'Unbehandelter Inhaltsfehler.', {
        requestId: requestContext.requestId,
      });
    }
  });

export const resolveContentActor = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  options: { requireActorAccountId?: boolean } = {}
): Promise<ResolvedContentActor | { error: Response }> => {
  const requestContext = getWorkspaceContext();
  const featureCheck = ensureFeature(getFeatureFlags(), 'iam_admin', requestContext.requestId);
  if (featureCheck) {
    return { error: featureCheck };
  }

  const actorResolution = await resolveActorInfo(request, ctx, { requireActorMembership: true });
  if ('error' in actorResolution) {
    return { error: actorResolution.error };
  }

  if (options.requireActorAccountId && !actorResolution.actor.actorAccountId) {
    return {
      error: createApiError(
        403,
        'forbidden',
        'Akteur-Account nicht gefunden.',
        actorResolution.actor.requestId
      ),
    };
  }

  const session = await getSession(ctx.sessionId);

  return {
    actor: {
      instanceId: actorResolution.actor.instanceId,
      keycloakSubject: ctx.user.id,
      actorAccountId: actorResolution.actor.actorAccountId ?? undefined,
      actorDisplayName: ctx.user.id,
      requestId: actorResolution.actor.requestId,
      traceId: actorResolution.actor.traceId,
      activeOrganizationId: session?.activeOrganizationId,
    },
  };
};
