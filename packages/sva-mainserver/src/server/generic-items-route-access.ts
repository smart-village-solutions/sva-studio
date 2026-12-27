import { CONSTRUCTION_SITES_TYPE } from './construction-sites-contract.js';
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
import {
  resolveMainserverMutationActor,
  resolveMainserverResourceAccess,
  resolveMainserverResourceActor,
  type MainserverMutationActor,
} from './mutation-principal.js';
import { getSvaMainserverGenericItem } from './service.js';

const GENERIC_ITEMS_CONTENT_TYPE = 'generic-items.generic-item';
const FAQ_CONTENT_TYPE = 'faq.faq';
const COCKPIT_CARDS_CONTENT_TYPE = 'cockpit-cards.cockpit-card';
const logger = createSdkLogger({ component: 'sva-mainserver-generic-items-route', level: 'info' });
export type ContentKind = 'generic-items' | 'faq' | 'cockpit-cards';
type ContentActor = {
  readonly instanceId: string;
  readonly keycloakSubject: string;
  readonly activeOrganizationId?: string;
};
export type RouteMatch = SharedRouteMatch<ContentKind>;

type MutationKind = ContentKind | 'construction-sites';
export const contentTypeFor = (contentKind: MutationKind) =>
  contentKind === 'construction-sites'
    ? CONSTRUCTION_SITES_TYPE
    : contentKind === 'faq'
      ? FAQ_CONTENT_TYPE
      : contentKind === 'cockpit-cards'
        ? COCKPIT_CARDS_CONTENT_TYPE
        : GENERIC_ITEMS_CONTENT_TYPE;

export const pluginActionFor = (
  contentKind: MutationKind,
  actionName: 'read' | 'create' | 'update' | 'delete'
) => `${contentKind}.${actionName}`;

const validateMutationRequest = (request: Request, requestId?: string): Response | null => {
  const csrfError = validateCsrf(request, requestId);
  return csrfError
    ? errorJson(403, 'csrf_validation_failed', 'Sicherheitsprüfung fehlgeschlagen.')
    : null;
};

const authorizeOrResponse = async (
  ctx: AuthenticatedRequestContext,
  action: string,
  contentType: string,
  contentId?: string,
  credentialVisibleRead = true
): Promise<ContentActor | Response> => {
  const result = await authorizeContentPrimitiveForUser({
    ctx,
    action,
    resource: {
      contentType,
      ...(contentId ? { contentId } : {}),
    },
    credentialVisibleCompatibility:
      !action.endsWith('.read') || (Boolean(contentId) && credentialVisibleRead),
  });

  if (!result.ok) {
    const workspaceContext = getWorkspaceContext();
    logger.warn('Mainserver generic items local authorization denied', {
      operation: 'mainserver_content_authorize',
      request_id: workspaceContext.requestId,
      trace_id: workspaceContext.traceId,
      actor_id: ctx.user.id,
      instance_id: ctx.user.instanceId,
      content_type: contentType,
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

export const authorizeMutation = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  contentKind: MutationKind,
  actionName: 'create' | 'update' | 'delete',
  requestId?: string,
  contentId?: string
): Promise<Response | MainserverMutationActor> => {
  const csrfError = validateMutationRequest(request, requestId);
  if (csrfError) {
    return csrfError;
  }

  const authorizedActor = await authorizeOrResponse(
    ctx,
    pluginActionFor(contentKind, actionName),
    contentTypeFor(contentKind),
    contentId
  );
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

export const handleDetailRequest = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  contentKind: ContentKind,
  itemId: string,
  logSuccess: (operation: string, contentId?: string) => void
) => {
  const actor = await authorizeOrResponse(
    ctx,
    pluginActionFor(contentKind, 'read'),
    contentTypeFor(contentKind),
    itemId,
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
  const data = await getSvaMainserverGenericItem({
    ...(resourceActor ?? actor),
    genericItemId: itemId,
  });
  if (contentKind === 'faq' && data.genericType !== 'FAQ') {
    return errorJson(404, 'not_found', 'FAQ wurde nicht gefunden.');
  }
  if (contentKind === 'cockpit-cards' && data.genericType !== 'COCKPIT_CARD')
    return errorJson(404, 'not_found', 'Kachel wurde nicht gefunden.');
  const access = resourceActor
    ? await resolveMainserverResourceAccess({
        actor: resourceActor,
        actions: [
          pluginActionFor(contentKind, 'read'),
          pluginActionFor(contentKind, 'update'),
          pluginActionFor(contentKind, 'delete'),
          'content.publish',
          'content.changeStatus',
        ],
        contentType: contentTypeFor(contentKind),
        item: data,
        forceExactScopeActions: [pluginActionFor(contentKind, 'read')],
        ...(automatic ? { requiredAction: pluginActionFor(contentKind, 'read') } : {}),
      })
    : {};
  if (automatic && resourceActor && !access[pluginActionFor(contentKind, 'read')])
    return errorJson(403, 'forbidden', 'forbidden');
  if (
    (resourceActor && !access[pluginActionFor(contentKind, 'read')]) ||
    (!resourceActor && request.headers.has(MAINSERVER_ACTING_PRINCIPAL_HEADER))
  ) {
    const exactRead = await authorizeOrResponse(
      ctx,
      pluginActionFor(contentKind, 'read'),
      contentTypeFor(contentKind),
      itemId,
      false
    );
    if (isResponse(exactRead)) return exactRead;
  }
  logSuccess('mainserver_generic-items_detail', itemId);
  return json(resourceActor ? { data, meta: { access } } : { data });
};
