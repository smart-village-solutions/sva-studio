import type { AuthenticatedRequestContext } from '@sva/auth-runtime/server';
import { createSdkLogger, getWorkspaceContext } from '@sva/server-runtime';
import { isUnexpectedMainserverError, SvaMainserverError } from './errors.js';
import { toMainserverErrorResponse } from './mainserver-error-response.js';
import { json, matchRequestRoute, type RouteMatch } from './content-route-core.js';

const SOURCE_SYSTEM = 'mainserver';
const SOURCE_ENTITY_TYPE = 'GenericItem';
const PROJECTS_COLLECTION_PATH = '/api/v1/mainserver/projects';

export type ProjectRoute = RouteMatch<'projects'>;

export const matchProjectRoute = (request: Request): ProjectRoute | null =>
  matchRequestRoute(request, PROJECTS_COLLECTION_PATH, 'projects');

export const projectSourceReferenceInput = (instanceId: string) => ({
  instanceId,
  sourceSystem: SOURCE_SYSTEM,
  sourceEntityType: SOURCE_ENTITY_TYPE,
});

export const projectMutationJson = (
  body: unknown,
  providerEntityId: string,
  status = 200
): Response => {
  const response = json(body, status);
  response.headers.set('X-SVA-Mainserver-Entity-Id', providerEntityId);
  return response;
};

const logger = createSdkLogger({ component: 'sva-mainserver-projects-route', level: 'info' });

export const projectRouteFailure = (error: unknown, ctx: AuthenticatedRequestContext, method: string) => {
  const logFailure = isUnexpectedMainserverError(error) ? logger.error : logger.warn;
  logFailure('Projects route failed', {
    operation: 'mainserver_projects_request',
    request_id: getWorkspaceContext().requestId,
    trace_id: getWorkspaceContext().traceId,
    actor_id: ctx.user.id,
    instance_id: ctx.user.instanceId,
    method,
    error_code: error instanceof SvaMainserverError ? error.code : 'internal_error',
  });
  return toMainserverErrorResponse(error, 'Projektanfrage ist fehlgeschlagen.');
};
