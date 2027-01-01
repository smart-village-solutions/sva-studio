import { readScopedMainserverPage } from './mutation-principal-resource-access.js';
import {
  authorizeContentPrimitiveForUser,
  readMainserverScopeResolverMode,
  validateCsrf,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import { resolveMainserverResourceActorOrResponse } from './mutation-principal-actor.js';
import { createSdkLogger, getWorkspaceContext } from '@sva/server-runtime';

import {
  errorJson,
  isResponse,
  json,
  type RouteMatch as SharedRouteMatch,
} from './content-route-core.js';
import { MAINSERVER_ACTING_PRINCIPAL_HEADER } from './content-route-context.js';
import { parseMainserverListQuery } from './list-pagination.js';
import {
  resolveMainserverMutationActor,
  resolveMainserverResourceAccess,
  resolveMainserverResourceActor,
  type MainserverMutationActor,
} from './mutation-principal.js';
import { getSvaMainserverEventDetail, listSvaMainserverEvents } from './service.js';

export const EVENTS_CONTENT_TYPE = 'events.event-record';
const logger = createSdkLogger({ component: 'sva-mainserver-events-route', level: 'info' });
type ContentKind = 'events';
export type RouteMatch = SharedRouteMatch<ContentKind>;
type ContentActor = {
  readonly instanceId: string;
  readonly keycloakSubject: string;
  readonly activeOrganizationId?: string;
};

export const validateMutationRequest = (request: Request, requestId?: string): Response | null => {
  const csrfError = validateCsrf(request, requestId);
  return csrfError
    ? errorJson(403, 'csrf_validation_failed', 'Sicherheitsprüfung fehlgeschlagen.')
    : null;
};

export const contentTypeFor = (_contentKind: ContentKind) => EVENTS_CONTENT_TYPE;
export const pluginActionFor = (
  contentKind: ContentKind,
  actionName: 'read' | 'create' | 'update' | 'delete'
) => `${contentKind}.${actionName}`;

export const authorizeOrResponse = async (
  ctx: AuthenticatedRequestContext,
  contentKind: ContentKind,
  action: string,
  contentId?: string,
  credentialVisibleRead = true
): Promise<ContentActor | Response> => {
  const result = await authorizeContentPrimitiveForUser({
    ctx,
    action,
    resource: {
      contentType: contentTypeFor(contentKind),
      ...(contentId ? { contentId } : {}),
    },
    credentialVisibleCompatibility: action !== 'events.read' || credentialVisibleRead,
  });
  if (!result.ok) {
    const workspaceContext = getWorkspaceContext();
    logger.warn('Mainserver content local authorization denied', {
      operation: 'mainserver_content_authorize',
      request_id: workspaceContext.requestId,
      trace_id: workspaceContext.traceId,
      actor_id: ctx.user.id,
      instance_id: ctx.user.instanceId,
      content_type: contentTypeFor(contentKind),
      content_id: contentId,
      action,
      error_code: result.error,
    });
    return errorJson(result.status, result.error, result.message, result.permissionDenial);
  }
  return {
    instanceId: result.actor.instanceId,
    keycloakSubject: result.actor.keycloakSubject,
    activeOrganizationId: result.actor.organizationId ?? ctx.activeOrganizationId,
  };
};

export const authorizeMutationOrResponse = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  contentKind: ContentKind,
  action: string,
  contentId?: string
): Promise<MainserverMutationActor | Response> => {
  const authorizedActor = await authorizeOrResponse(ctx, contentKind, action, contentId);
  if (isResponse(authorizedActor)) {
    authorizedActor.headers.set('X-SVA-Mutation-Outcome', 'not_applied');
    return authorizedActor;
  }
  return resolveMainserverMutationActor({
    request,
    ctx,
    authorizedActor,
    ...(contentId ? { existingContent: true } : {}),
  });
};

export const handleCollectionRead = async (
  request: Request,
  route: Extract<RouteMatch, { readonly kind: 'collection' }>,
  ctx: AuthenticatedRequestContext,
  logSuccess: (operation: string, contentId?: string) => void
) => {
  const actor = await authorizeOrResponse(
    ctx,
    route.contentKind,
    pluginActionFor(route.contentKind, 'read')
  );
  if (isResponse(actor)) {
    return actor;
  }

  const listQuery = parseMainserverListQuery(request);
  const data = await readScopedMainserverPage(
    { request, ctx, authorizedActor: actor },
    EVENTS_CONTENT_TYPE,
    'events.read',
    (principal) => listSvaMainserverEvents({ ...principal, ...listQuery })
  );
  if (isResponse(data)) return data;
  logSuccess(`mainserver_${route.contentKind}_list`);
  return json(data);
};

export const handleItemRead = async (
  request: Request,
  route: Extract<RouteMatch, { readonly kind: 'item' }>,
  ctx: AuthenticatedRequestContext,
  logSuccess: (operation: string, contentId?: string) => void
) => {
  const actor = await authorizeOrResponse(
    ctx,
    route.contentKind,
    pluginActionFor(route.contentKind, 'read'),
    route.itemId,
    request.headers.has(MAINSERVER_ACTING_PRINCIPAL_HEADER)
  );
  if (isResponse(actor)) {
    return actor;
  }

  const automatic = readMainserverScopeResolverMode() === 'automatic';
  const resolveActor = automatic
    ? resolveMainserverResourceActorOrResponse
    : resolveMainserverResourceActor;
  const resourceActor = await resolveActor({
    request,
    ctx,
    authorizedActor: actor,
    existingContent: true,
  });
  if (isResponse(resourceActor)) return resourceActor;
  const detail = await getSvaMainserverEventDetail({
    ...(resourceActor ?? actor),
    eventId: route.itemId,
  });
  const access = resourceActor
    ? await resolveMainserverResourceAccess({
        actor: resourceActor,
        actions: [
          `${route.contentKind}.read`,
          `${route.contentKind}.update`,
          `${route.contentKind}.delete`,
          'content.publish',
          'content.changeStatus',
        ],
        contentType: EVENTS_CONTENT_TYPE,
        item: detail.data,
        forceExactScopeActions: [`${route.contentKind}.read`],
        ...(automatic ? { requiredAction: `${route.contentKind}.read` } : {}),
      })
    : {};
  if (automatic && resourceActor && !access[`${route.contentKind}.read`])
    return errorJson(403, 'forbidden', 'forbidden');
  if (
    (resourceActor && !access[`${route.contentKind}.read`]) ||
    (!resourceActor && request.headers.has(MAINSERVER_ACTING_PRINCIPAL_HEADER))
  ) {
    const exactRead = await authorizeOrResponse(
      ctx,
      route.contentKind,
      `${route.contentKind}.read`,
      route.itemId,
      false
    );
    if (isResponse(exactRead)) return exactRead;
  }
  for (const deviation of detail.deviations) {
    logger.warn('Mainserver detail response degraded', {
      operation: 'mainserver_event_detail',
      instance_id: actor.instanceId,
      content_type: EVENTS_CONTENT_TYPE,
      content_id: route.itemId,
      phase: deviation.phase,
      field_path: deviation.fieldPath,
      deviation_code: deviation.code,
      handling: deviation.handling,
    });
  }
  logSuccess(`mainserver_${route.contentKind}_detail`, route.itemId);
  return json({
    data: detail.data,
    meta: { deviations: detail.deviations, ...(resourceActor ? { access } : {}) },
  });
};
