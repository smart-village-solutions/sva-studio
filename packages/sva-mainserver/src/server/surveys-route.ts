import {
  authorizeContentPrimitiveForUser,
  readMainserverScopeResolverMode,
  withAuthenticatedUser,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';

import { resolveMainserverResourceActorOrResponse } from './mutation-principal-actor.js';
import { readMainserverEditorialDetail } from './mutation-principal-resource-access.js';
import {
  MAINSERVER_ACTING_PRINCIPAL_HEADER,
  withMainserverContextBinding,
} from './content-route-context.js';
import { errorJson, json } from './content-route-core.js';
import { parseMainserverListQuery } from './list-pagination.js';
import {
  resolveMainserverResourceAccess,
  resolveMainserverResourceActor,
} from './mutation-principal.js';
import {
  getSvaMainserverSurvey,
  getSvaMainserverSurveyResults,
  listSvaMainserverSurveys,
} from './service.js';
import {
  authorizeSurveyOrResponse,
  isSurveyAuthorizationDenial,
  SURVEYS_COLLECTION_PATH,
  SURVEYS_CONTENT_TYPE,
  toSurveyAuthorizationFailureResponse,
  type SurveyAuthorizationFailure,
} from './surveys-route-authorization.js';
import {
  matchSurveysRoute,
  toSurveyRouteErrorResponse,
  type SurveysRouteMatch as RouteMatch,
} from './surveys-route-helpers.js';
import {
  handleDeleteSurveyFreeTextResponse,
  handleReleaseSurveyFreeTextResponse,
} from './surveys-route-moderation.js';
import {
  handleCreateSurvey,
  handleDeleteSurvey,
  handleUpdateSurvey,
} from './surveys-route-mutations.js';

const handleList = async (
  request: Request,
  ctx: AuthenticatedRequestContext
): Promise<Response> => {
  const actor = await authorizeSurveyOrResponse(ctx, 'read');
  if (actor instanceof Response) return actor;
  return json(await listSvaMainserverSurveys({ ...actor, ...parseMainserverListQuery(request) }));
};

const handleGetItem = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  surveyId: string
): Promise<Response> => {
  const actor = await authorizeSurveyOrResponse(
    ctx,
    'read',
    surveyId,
    request.headers.has(MAINSERVER_ACTING_PRINCIPAL_HEADER)
  );
  if (actor instanceof Response) return actor;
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
  if (resourceActor instanceof Response) return resourceActor;
  const survey = await getSvaMainserverSurvey({ ...(resourceActor ?? actor), surveyId });
  const access = resourceActor
    ? await resolveMainserverResourceAccess({
        actor: resourceActor,
        actions: [
          'surveys.read',
          'surveys.update',
          'surveys.delete',
          'content.publish',
          'content.changeStatus',
          'content.archive',
          'content.restore',
        ],
        contentType: SURVEYS_CONTENT_TYPE,
        item: survey,
        forceExactScopeActions: ['surveys.read'],
        ...(automatic ? { requiredAction: 'surveys.read' } : {}),
      })
    : {};
  if (automatic && resourceActor && !access['surveys.read'])
    return errorJson(403, 'forbidden', 'forbidden');
  if (
    (resourceActor && !access['surveys.read']) ||
    (!resourceActor && request.headers.has(MAINSERVER_ACTING_PRINCIPAL_HEADER))
  ) {
    const exactRead = await authorizeSurveyOrResponse(ctx, 'read', surveyId, false);
    if (exactRead instanceof Response) return exactRead;
  }
  const [moderationAccess, exportAccess] = await Promise.all([
    authorizeContentPrimitiveForUser({
      ctx,
      action: 'surveys.moderate',
      resource: { contentType: SURVEYS_CONTENT_TYPE, contentId: surveyId },
    }),
    authorizeContentPrimitiveForUser({
      ctx,
      action: 'surveys.export',
      resource: { contentType: SURVEYS_CONTENT_TYPE, contentId: surveyId },
    }),
  ]);
  const operationalFailure = [moderationAccess, exportAccess].find(
    (result): result is SurveyAuthorizationFailure =>
      !result.ok && !isSurveyAuthorizationDenial(result)
  );
  if (operationalFailure) return toSurveyAuthorizationFailureResponse(operationalFailure);
  if (!moderationAccess.ok && !exportAccess.ok) {
    return json(resourceActor ? { data: survey, meta: { access } } : { data: survey });
  }
  const results = await getSvaMainserverSurveyResults({ ...(resourceActor ?? actor), surveyId });
  const data = { ...survey, results };
  return json(resourceActor ? { data, meta: { access } } : { data });
};

const unsupportedMethodResponse = () =>
  errorJson(405, 'invalid_request', 'Methode für Umfragen nicht unterstützt.');

const handleCollectionRequest = async (request: Request): Promise<Response> =>
  withAuthenticatedUser(request, async (ctx) => {
    try {
      if (request.method === 'GET') return handleList(request, ctx);
      if (request.method === 'POST') return handleCreateSurvey(request, ctx);
      return unsupportedMethodResponse();
    } catch (error) {
      return toSurveyRouteErrorResponse(error);
    }
  });

const handleItemRequest = async (
  request: Request,
  routeMatch: Extract<RouteMatch, { kind: 'item' }>
): Promise<Response> =>
  withAuthenticatedUser(request, async (ctx) => {
    try {
      if (request.method === 'GET') {
        return withMainserverContextBinding(
          await readMainserverEditorialDetail(request, ctx.activeOrganizationId, (sourceRequest) =>
            handleGetItem(sourceRequest, ctx, routeMatch.itemId)
          ),
          ctx
        );
      }
      if (request.method === 'PATCH') return handleUpdateSurvey(request, ctx, routeMatch.itemId);
      if (request.method === 'DELETE') return handleDeleteSurvey(request, ctx, routeMatch.itemId);
      return unsupportedMethodResponse();
    } catch (error) {
      return toSurveyRouteErrorResponse(error);
    }
  });

const handleFreeTextResponseRequest = async (
  request: Request,
  routeMatch: Extract<RouteMatch, { kind: 'freeTextResponse' }>
): Promise<Response> =>
  withAuthenticatedUser(request, async (ctx) => {
    try {
      if (request.method === 'PATCH') {
        return handleReleaseSurveyFreeTextResponse(
          request,
          ctx,
          routeMatch.surveyId,
          routeMatch.freeTextResponseId
        );
      }
      if (request.method === 'DELETE') {
        return handleDeleteSurveyFreeTextResponse(
          request,
          ctx,
          routeMatch.surveyId,
          routeMatch.freeTextResponseId
        );
      }
      return unsupportedMethodResponse();
    } catch (error) {
      return toSurveyRouteErrorResponse(error);
    }
  });

export const dispatchSvaMainserverSurveysRequest = async (
  request: Request
): Promise<Response | null> => {
  const routeMatch = matchSurveysRoute(request, SURVEYS_COLLECTION_PATH);
  if (!routeMatch) return null;
  if (routeMatch.kind === 'collection') return handleCollectionRequest(request);
  if (routeMatch.kind === 'item') return handleItemRequest(request, routeMatch);
  return handleFreeTextResponseRequest(request, routeMatch);
};
