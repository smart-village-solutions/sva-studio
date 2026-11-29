import { withAuthenticatedUser, type AuthenticatedRequestContext } from '@sva/auth-runtime/server';
import { createSdkLogger, getWorkspaceContext } from '@sva/server-runtime';

import { galleryWriteConflict, withVoucherGalleryScope } from './gallery-media.js';
import { errorJson, isResponse, json, matchRequestRoute, parseJsonObjectBody } from './content-route-core.js';
import { withMainserverContextBinding } from './content-route-context.js';
import { isUnexpectedMainserverError, SvaMainserverError } from './errors.js';
import { validateEditorialAudio } from './editorial-audio.js';
import {
  deleteSvaMainserverPoi,
  changeSvaMainserverPoiVisibility,
  getSvaMainserverPoiDetail,
  updateSvaMainserverPoi,
} from './service.js';
import { toMainserverErrorResponse } from './mainserver-error-response.js';
import {
  authorizeMutation,
  contentTypeFor,
  handleCollectionRead,
  handleItemRead,
  POI_CONTENT_TYPE,
  type RouteMatch,
} from './poi-route-access.js';
import { applyPoiVisibilityAfterWrite, createPoiContent, parsePoiInput } from './poi-route-input.js';
import {
  authorizeMainserverExistingContent,
  finalizeMainserverMutation,
  runMainserverMutationWithFailureFinalization,
  resolveMainserverVisibilityAction,
  toMainserverAdditionalActions,
} from './mutation-principal.js';

const POI_COLLECTION_PATH = '/api/v1/mainserver/poi';
const logger = createSdkLogger({ component: 'sva-mainserver-poi-route', level: 'info' });

const matchRoute = (request: Request): RouteMatch | null =>
  matchRequestRoute(request, POI_COLLECTION_PATH, 'poi');

const handleCollectionCreate = async (
  request: Request,
  route: Extract<RouteMatch, { readonly kind: 'collection' }>,
  ctx: AuthenticatedRequestContext,
  requestId: string | undefined,
  logSuccess: (operation: string, contentId?: string) => void
) => {
  const actor = await authorizeMutation(request, ctx, route.contentKind, 'create', requestId);
  if (isResponse(actor)) {
    return actor;
  }

  return runMainserverMutationWithFailureFinalization({
    actor,
    operation: async () => {
      const result = await createPoiContent(request, actor, ctx);
      if (isResponse(result)) {
        return result;
      }

      logSuccess(`mainserver_${route.contentKind}_create`, result.data.id);
      return json(result, 201);
    },
  });
};

const handleItemUpdate = async (
  request: Request,
  route: Extract<RouteMatch, { readonly kind: 'item' }>,
  ctx: AuthenticatedRequestContext,
  requestId: string | undefined,
  logSuccess: (operation: string, contentId?: string) => void
) => {
  const actor = await authorizeMutation(
    request,
    ctx,
    route.contentKind,
    'update',
    requestId,
    route.itemId
  );
  if (isResponse(actor)) {
    return actor;
  }

  if ([
    'x-sva-voucher-reset-mode',
    'x-sva-voucher-reset-id',
    'x-sva-voucher-reset-fingerprint',
  ].some((header) => request.headers.has(header))) {
    return errorJson(409, 'poi_editor_reload_required', 'poi_editor_reload_required');
  }

  return runMainserverMutationWithFailureFinalization({
    actor,
    contentId: route.itemId,
    operation: async () => {
      const body = await parseJsonObjectBody(request.clone(), 'POI-Daten müssen als Objekt gesendet werden.');
      if (isResponse(body)) return body;
      const visibilityOnly = Object.keys(body).length === 1 && 'visible' in body;
      if (visibilityOnly && typeof body.visible !== 'boolean') {
        return errorJson(400, 'invalid_request', 'Sichtbarkeit muss als Boolean gesendet werden.');
      }
      const parsed = visibilityOnly ? { visible: body.visible as boolean } : await parsePoiInput(request);
      if (isResponse(parsed)) {
        return parsed;
      }

      const existing = await getSvaMainserverPoiDetail({ ...actor, poiId: route.itemId });
      const providerAuthorization = await authorizeMainserverExistingContent({
        forceExactScopeAuthorization: true,
        actor,
        action: 'poi.update',
        contentType: POI_CONTENT_TYPE,
        contentId: route.itemId,
        item: existing?.data,
        additionalActions: existing?.data
          ? toMainserverAdditionalActions(
              resolveMainserverVisibilityAction(existing.data.visible, parsed.visible)
            )
          : [],
      });
      if (isResponse(providerAuthorization)) return providerAuthorization;
      if (!('name' in parsed)) {
        const applied = await withVoucherGalleryScope(actor.instanceId, route.itemId, async () => {
          await changeSvaMainserverPoiVisibility({ ...actor, poiId: route.itemId, visible: parsed.visible });
          return true;
        });
        if (!applied) return galleryWriteConflict('poi_content_conflict');
        await finalizeMainserverMutation({
          actor,
          providerOutcome: 'succeeded',
          reconciliationStatus: 'complete',
          completedSteps: ['provider_write'],
          contentId: route.itemId,
          observedDataProviderId: existing.data.dataProvider?.id,
        });
        logSuccess('mainserver_poi_visibility_update', route.itemId);
        return json({ data: { ...existing.data, visible: parsed.visible, status: parsed.visible ? 'published' : 'draft' } });
      }
      await validateEditorialAudio(
        { request, ctx, instanceId: actor.instanceId, targetType: POI_CONTENT_TYPE, targetId: route.itemId },
        parsed.mediaContents,
        existing?.data.mediaContents
      );
      const saved = await withVoucherGalleryScope(actor.instanceId, route.itemId, async () => {
        const item = await updateSvaMainserverPoi({ ...actor, poiId: route.itemId, poi: parsed });
        return applyPoiVisibilityAfterWrite(actor, item, parsed.visible);
      });
      if (!saved) return galleryWriteConflict('poi_content_conflict');
      if (isResponse(saved)) return saved;
      await finalizeMainserverMutation({
        actor,
        providerOutcome: 'succeeded',
        reconciliationStatus: 'complete',
        completedSteps: ['provider_write'],
        contentId: route.itemId,
        observedDataProviderId: existing?.data?.dataProvider?.id,
      });

      logSuccess(`mainserver_${route.contentKind}_update`, route.itemId);
      return json({ data: saved });
    },
  });
};

const handleItemDelete = async (
  request: Request,
  route: Extract<RouteMatch, { readonly kind: 'item' }>,
  ctx: AuthenticatedRequestContext,
  requestId: string | undefined,
  logSuccess: (operation: string, contentId?: string) => void
) => {
  const actor = await authorizeMutation(
    request,
    ctx,
    route.contentKind,
    'delete',
    requestId,
    route.itemId
  );
  if (isResponse(actor)) {
    return actor;
  }

  return runMainserverMutationWithFailureFinalization({
    actor,
    contentId: route.itemId,
    operation: async () => {
      const existing = await getSvaMainserverPoiDetail({ ...actor, poiId: route.itemId });
      const providerAuthorization = await authorizeMainserverExistingContent({
        forceExactScopeAuthorization: true,
        actor,
        action: 'poi.delete',
        contentType: POI_CONTENT_TYPE,
        contentId: route.itemId,
        item: existing?.data,
      });
      if (isResponse(providerAuthorization)) return providerAuthorization;
      const data = await withVoucherGalleryScope(actor.instanceId, route.itemId, () =>
        deleteSvaMainserverPoi({ ...actor, poiId: route.itemId })
      );
      if (!data) return galleryWriteConflict('poi_content_conflict');
      await finalizeMainserverMutation({
        actor,
        providerOutcome: 'succeeded',
        reconciliationStatus: 'complete',
        completedSteps: ['provider_write', 'tombstone'],
        contentId: route.itemId,
        observedDataProviderId: existing?.data?.dataProvider?.id,
      });
      logSuccess(`mainserver_${route.contentKind}_delete`, route.itemId);
      return json({ data });
    },
  });
};

const dispatchAuthenticated = async (
  request: Request,
  route: RouteMatch,
  ctx: AuthenticatedRequestContext
) => {
  const workspaceContext = getWorkspaceContext();
  const logSuccess = (operation: string, contentId?: string) => {
    const logSuccessEvent = request.method === 'GET' ? logger.debug : logger.info;
    logSuccessEvent('Mainserver content route succeeded', {
      operation,
      request_id: workspaceContext.requestId,
      trace_id: workspaceContext.traceId,
      actor_id: ctx.user.id,
      instance_id: ctx.user.instanceId,
      content_type: contentTypeFor(route.contentKind),
      content_id: contentId,
      method: request.method,
    });
  };

  try {
    if (route.kind === 'collection' && request.method === 'GET') {
      return await handleCollectionRead(request, route, ctx, logSuccess);
    }

    if (route.kind === 'item' && request.method === 'GET') {
      return withMainserverContextBinding(
        await handleItemRead(request, route, ctx, logSuccess),
        ctx
      );
    }

    if (route.kind === 'collection' && request.method === 'POST') {
      return await handleCollectionCreate(
        request,
        route,
        ctx,
        workspaceContext.requestId,
        logSuccess
      );
    }

    if (route.kind === 'item' && request.method === 'PATCH') {
      return await handleItemUpdate(request, route, ctx, workspaceContext.requestId, logSuccess);
    }

    if (route.kind === 'item' && request.method === 'DELETE') {
      return await handleItemDelete(request, route, ctx, workspaceContext.requestId, logSuccess);
    }

    return errorJson(
      405,
      'method_not_allowed',
      'Methode wird für diesen Mainserver-Inhalt nicht unterstützt.'
    );
  } catch (error) {
    if (error instanceof Error && /^voucher_[a-z_]+$/.test(error.message)) return errorJson(409, error.message, error.message);
    const logFailure = isUnexpectedMainserverError(error) ? logger.error : logger.warn;
    logFailure('Mainserver content route failed', {
      operation: 'mainserver_content_request',
      request_id: workspaceContext.requestId,
      trace_id: workspaceContext.traceId,
      actor_id: ctx.user.id,
      instance_id: ctx.user.instanceId,
      content_type: contentTypeFor(route.contentKind),
      content_id: route.kind === 'item' ? route.itemId : undefined,
      method: request.method,
      error_code: error instanceof SvaMainserverError ? error.code : 'internal_error',
    });
    return toMainserverErrorResponse(error, 'Mainserver-Anfrage ist fehlgeschlagen.');
  }
};

export const dispatchSvaMainserverPoiRequest = async (
  request: Request
): Promise<Response | null> => {
  const route = matchRoute(request);
  if (!route) {
    return null;
  }

  return withAuthenticatedUser(request, (ctx) => dispatchAuthenticated(request, route, ctx));
};
