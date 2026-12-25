import {
  authorizeContentPrimitiveForUser,
  readConfiguredPluginTenantAccess,
  readMainserverScopeResolverMode,
  validateCsrf,
  withAuthenticatedUser,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import { createSdkLogger } from '@sva/server-runtime';

import type { SvaMainserverConnectionInput } from '../types.js';
import {
  errorJson,
  json,
  matchRequestRoute,
  parseJsonObjectBody,
  withMutationNotApplied,
} from './content-route-core.js';
import {
  MAINSERVER_ACTING_PRINCIPAL_HEADER,
  withMainserverContextBinding,
} from './content-route-context.js';
import { SvaMainserverError } from './errors.js';
import { parseMainserverListQuery } from './list-pagination.js';
import { toMainserverErrorResponse } from './mainserver-error-response.js';
import { isMainserverMutationCapabilityEnabled } from './mainserver-mutation-capabilities.js';
import {
  resolveMainserverMutationActor,
  resolveMainserverResourceActor,
  resolveMainserverResourceAccess,
} from './mutation-principal.js';
import { handleTourLifecycle } from './tour-lifecycle.js';
import { handleTourCreate } from './tour-create.js';
import { createTourEditor, handleTourUpdate, hasExactTourEditorAccess } from './tour-editor.js';
import { createServiceContext } from './service-internals/service-context.js';
import { createTourReads } from './tour-reads.js';

const logger = createSdkLogger({ component: 'sva-mainserver-tours-route', level: 'info' });
let context: ReturnType<typeof createServiceContext> | undefined;
let tourReads: ReturnType<typeof createTourReads> | undefined;
let tourEditor: ReturnType<typeof createTourEditor> | undefined;
const collectionPath = '/api/v1/mainserver/tours';
const contentType = 'tours.tour';
const updateAction = 'tours.update';
const getContext = () => (context ??= createServiceContext());
const getReads = () => (tourReads ??= createTourReads(getContext()));
const getEditor = () => (tourEditor ??= createTourEditor(getContext()));

const matchItemSubroute = (
  request: Request,
  segment: '/editor' | '/visibility' | '/deletion-impact'
) => {
  const pathname = new URL(request.url).pathname;
  if (!pathname.endsWith(segment)) return null;
  const url = new URL(request.url);
  url.pathname = pathname.slice(0, -segment.length);
  const route = matchRequestRoute(new Request(url), collectionPath, 'tours');
  return route?.kind === 'item' ? route : null;
};

const readEditor = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  authorizedActor: SvaMainserverConnectionInput,
  id: string
) => {
  const actor = await resolveMainserverResourceActor({
    request,
    ctx,
    authorizedActor,
    existingContent: true,
  });
  if (!actor)
    return errorJson(403, 'forbidden', 'Die Tour kann im aktiven Kontext nicht bearbeitet werden.');
  const tour = await getEditor().read(actor, id);
  if (!tour) return errorJson(404, 'not_found', 'Tour wurde nicht gefunden.');
  if (!(await hasExactTourEditorAccess(actor, tour)))
    return errorJson(403, 'forbidden', 'Die Tour kann im aktiven Kontext nicht bearbeitet werden.');
  return withMainserverContextBinding(json({ data: tour }), ctx);
};

const writeTour = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  authorizedActor: SvaMainserverConnectionInput,
  route: TourWriteOperation
) => {
  if (route.kind !== 'deletion-impact' && validateCsrf(request))
    return errorJson(403, 'csrf_validation_failed', 'Sicherheitsprüfung fehlgeschlagen.');
  const actor = await resolveMainserverMutationActor({
    request,
    ctx,
    authorizedActor,
    ...(route.kind !== 'create' ? { existingContent: true } : {}),
  });
  if (actor instanceof Response) return actor;
  if (route.kind === 'create')
    return handleTourCreate(request, actor, getContext(), getReads(), ctx);
  if (route.kind === 'update') return handleTourUpdate(request, actor, route.id, getEditor(), ctx);
  if (route.kind === 'deletion-impact')
    return handleTourLifecycle(actor, route.id, getContext(), getReads(), { kind: route.kind });
  if (route.kind === 'delete')
    return handleTourLifecycle(actor, route.id, getContext(), getReads(), { kind: route.kind });
  const body = await parseJsonObjectBody(request, 'Sichtbarkeit muss als Boolean gesendet werden.');
  if (body instanceof Response) return body;
  if (Object.keys(body).length !== 1 || typeof body.visible !== 'boolean')
    return errorJson(400, 'invalid_request', 'Sichtbarkeit muss als Boolean gesendet werden.');
  return handleTourLifecycle(actor, route.id, getContext(), getReads(), {
    kind: 'visibility',
    visible: body.visible,
  });
};

export const listSvaMainserverTours: ReturnType<typeof createTourReads>['list'] = (...input) =>
  getReads().list(...input);
export const getSvaMainserverTour: ReturnType<typeof createTourReads>['detail'] = (...input) =>
  getReads().detail(...input);

type TourWriteOperation =
  { kind: 'update' | 'visibility' | 'delete' | 'deletion-impact'; id: string } | { kind: 'create' };

type TourOperation =
  { kind: 'editor' | 'detail'; id: string } | { kind: 'list' } | TourWriteOperation;

const unsupportedMethod = () =>
  errorJson(405, 'method_not_allowed', 'Diese Methode wird für Touren nicht unterstützt.');

const matchTourOperation = (request: Request): TourOperation | Response | null => {
  const editor = matchItemSubroute(request, '/editor');
  if (editor)
    return request.method === 'GET' ? { kind: 'editor', id: editor.itemId } : unsupportedMethod();

  const impact = matchItemSubroute(request, '/deletion-impact');
  if (impact)
    return request.method === 'GET'
      ? { kind: 'deletion-impact', id: impact.itemId }
      : unsupportedMethod();

  const visibility = matchItemSubroute(request, '/visibility');
  if (visibility)
    return request.method === 'PATCH'
      ? { kind: 'visibility', id: visibility.itemId }
      : unsupportedMethod();

  const route = matchRequestRoute(request, collectionPath, 'tours');
  if (!route) return null;
  if (route.kind === 'collection') {
    if (request.method === 'GET') return { kind: 'list' };
    if (request.method === 'POST') return { kind: 'create' };
  } else {
    if (request.method === 'GET') return { kind: 'detail', id: route.itemId };
    if (request.method === 'PATCH') return { kind: 'update', id: route.itemId };
    if (request.method === 'DELETE') return { kind: 'delete', id: route.itemId };
  }
  return unsupportedMethod();
};

const routeActions = {
  create: 'tours.create',
  detail: 'tours.read',
  editor: updateAction,
  list: 'tours.read',
  update: updateAction,
  visibility: updateAction,
  delete: 'tours.delete',
  'deletion-impact': 'tours.delete',
} as const;

const dispatchTourOperation = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  route: TourOperation,
  authorizedActor: SvaMainserverConnectionInput
): Promise<Response> => {
  switch (route.kind) {
    case 'editor':
      return readEditor(request, ctx, authorizedActor, route.id);
    case 'update':
    case 'visibility':
    case 'deletion-impact':
    case 'delete':
    case 'create':
      return writeTour(request, ctx, authorizedActor, route);
    default: {
      const defaultActor = {
        ...authorizedActor,
        actingPrincipalType: authorizedActor.activeOrganizationId ? 'organization' : 'user',
      } as const;
      if (route.kind === 'list')
        return json(await listSvaMainserverTours(defaultActor, parseMainserverListQuery(request)));
      if (readMainserverScopeResolverMode() === 'automatic') {
        const preferred = request.headers.get(MAINSERVER_ACTING_PRINCIPAL_HEADER);
        const sources = authorizedActor.activeOrganizationId
          ? preferred === 'user'
            ? ['user', 'organization']
            : ['organization', 'user']
          : ['user'];
        let denied = false;
        let failure: unknown;
        let sourceAnswered = false;
        for (const source of sources) {
          try {
            const headers = new Headers(request.headers);
            headers.set(MAINSERVER_ACTING_PRINCIPAL_HEADER, source);
            const actor = await resolveMainserverResourceActor({
              request: new Request(request, { headers }),
              ctx,
              authorizedActor,
            });
            if (!actor) continue;
            const tour = await getSvaMainserverTour(actor, route.id);
            sourceAnswered = true;
            if (!tour) continue;
            const access = await resolveMainserverResourceAccess({
              actor,
              contentType,
              item: { id: tour.id, dataProvider: { id: tour.dataProvider?.id } },
              actions: ['tours.read'],
              forceExactScopeActions: ['tours.read'],
            });
            if (access['tours.read'])
              return withMainserverContextBinding(json({ data: tour }), ctx);
            denied = true;
          } catch (error) {
            failure = error;
          }
        }
        if (denied) return errorJson(403, 'forbidden', 'Für diese Tour fehlt das Leserecht.');
        if (!sourceAnswered && failure) throw failure;
        return errorJson(404, 'not_found', 'Tour wurde nicht gefunden.');
      }
      const actor = request.headers.has(MAINSERVER_ACTING_PRINCIPAL_HEADER)
        ? await resolveMainserverResourceActor({
            request,
            ctx,
            authorizedActor,
            existingContent: true,
          })
        : defaultActor;
      if (!actor)
        return errorJson(403, 'forbidden', 'Die Tour ist im gewählten Kontext nicht lesbar.');
      const tour = await getSvaMainserverTour(actor, route.id);
      return tour
        ? withMainserverContextBinding(json({ data: tour }), ctx)
        : errorJson(404, 'not_found', 'Tour wurde nicht gefunden.');
    }
  }
};

export const dispatchSvaMainserverToursRequest = async (
  request: Request
): Promise<Response | null> => {
  const route = matchTourOperation(request);
  if (!route || route instanceof Response) return route;
  const action = routeActions[route.kind];
  const scopedMutation = action === updateAction || action === 'tours.delete';

  return withAuthenticatedUser(request, async (ctx) => {
    try {
      if (scopedMutation && !isMainserverMutationCapabilityEnabled(action))
        return withMutationNotApplied(
          errorJson(
            503,
            'mainserver_capability_unconfirmed',
            'Diese Tourenaktion ist noch nicht freigegeben.'
          )
        );
      const authorization = await authorizeContentPrimitiveForUser({
        ctx,
        action,
        resource: {
          contentType,
          ...(scopedMutation && 'id' in route ? { contentId: route.id } : {}),
        },
        ...(scopedMutation ||
        (route.kind === 'detail' && readMainserverScopeResolverMode() === 'automatic')
          ? { credentialVisibleCompatibility: true }
          : {}),
      });
      if (!authorization.ok) {
        return errorJson(
          authorization.status,
          authorization.error,
          authorization.message,
          authorization.permissionDenial
        );
      }
      const { instanceId, keycloakSubject, organizationId } = authorization.actor;
      const access = await readConfiguredPluginTenantAccess(instanceId, 'tours');
      if (!access.allowed)
        return errorJson(403, 'forbidden', 'Das Tourenmodul ist nicht verfügbar.');

      return await dispatchTourOperation(request, ctx, route, {
        instanceId,
        keycloakSubject,
        activeOrganizationId: organizationId,
      });
    } catch (error) {
      logger.warn('Mainserver tour request failed', {
        operation: `mainserver_tours_${route.kind}`,
        error_code: error instanceof SvaMainserverError ? error.code : 'internal_error',
      });
      return toMainserverErrorResponse(error, 'Die Tourenanfrage konnte nicht verarbeitet werden.');
    }
  });
};
