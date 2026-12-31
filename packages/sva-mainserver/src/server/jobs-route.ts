import {
  readMainserverScopeResolverMode,
  resolveMainserverEditorialPrincipals,
  withAuthenticatedUser,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import { createSdkLogger } from '@sva/server-runtime';
import { JOBS_TYPE } from './jobs-contract.js';
import { errorJson, isResponse, json, matchRequestRoute } from './content-route-core.js';
import {
  MAINSERVER_ACTING_PRINCIPAL_HEADER,
  withMainserverContextBinding,
} from './content-route-context.js';
import { jobLocalAccess } from './jobs-route-access.js';
import { removeJob } from './jobs-route-delete.js';
import { mutateJob } from './jobs-route-write.js';
import { toMainserverErrorResponse } from './mainserver-error-response.js';
import {
  resolveMainserverResourceActor,
  resolveMainserverResourceAccess,
} from './mutation-principal.js';
import { readMainserverResourceFromEditorialSources } from './mutation-principal-resource-access.js';
import { getSvaMainserverJob } from './service.js';

const base = '/api/v1/mainserver/jobs';
const logger = createSdkLogger({ component: 'sva-mainserver-jobs' });
async function read(request: Request, ctx: AuthenticatedRequestContext, id: string) {
  const deleteContext = new URL(request.url).searchParams.get('context') === 'delete';
  const authorized = await jobLocalAccess(ctx, deleteContext ? 'jobs.delete' : 'jobs.read', id);
  if (isResponse(authorized)) return authorized;
  if (!deleteContext) {
    const automatic =
      !request.headers.has(MAINSERVER_ACTING_PRINCIPAL_HEADER) &&
      readMainserverScopeResolverMode() === 'automatic';
    const sources = automatic
      ? resolveMainserverEditorialPrincipals(authorized.activeOrganizationId)
      : [undefined];
    const response = await readMainserverResourceFromEditorialSources(
      { request, ctx, authorizedActor: authorized, existingContent: true },
      sources,
      async (actor) => {
        try {
          const result = await getSvaMainserverJob({ ...actor, jobId: id });
          const access = await resolveMainserverResourceAccess({
            actor,
            actions: [
              'jobs.read',
              'jobs.update',
              'jobs.delete',
              'content.publish',
              'content.changeStatus',
            ],
            contentType: JOBS_TYPE,
            item: result.data,
            forceExactScopeActions: ['jobs.read', 'jobs.update', 'jobs.delete'],
            requiredAction: 'jobs.read',
          });
          return access['jobs.read']
            ? json({ data: result.data, meta: { access } })
            : errorJson(403, 'forbidden', 'forbidden');
        } catch (error) {
          if (error instanceof Error && error.message === 'job_not_found')
            return errorJson(404, 'job_not_found', 'job_not_found');
          return toMainserverErrorResponse(error, 'job_request_failed');
        }
      }
    );
    return response ?? errorJson(403, 'forbidden', 'forbidden');
  }
  const actor = await resolveMainserverResourceActor({
    request,
    ctx,
    authorizedActor: authorized,
    existingContent: true,
  });
  if (!actor) return errorJson(403, 'forbidden', 'forbidden');
  return json({ data: { id } });
}

export async function dispatchSvaMainserverJobsRequest(request: Request): Promise<Response | null> {
  const route = matchRequestRoute(request, base, 'jobs');
  if (!route) return null;
  return withAuthenticatedUser(request, async (ctx) => {
    try {
      let response: Response;
      if (request.method === 'GET' && route.kind === 'item')
        response = await read(request, ctx, route.itemId);
      else if (route.kind === 'collection' && request.method === 'POST')
        response = await mutateJob(request, ctx);
      else if (route.kind === 'item' && request.method === 'PATCH')
        response = await mutateJob(request, ctx, route.itemId);
      else if (route.kind === 'item' && request.method === 'DELETE')
        response = await removeJob(request, ctx, route.itemId);
      else response = errorJson(405, 'method_not_allowed', 'method_not_allowed');
      return withMainserverContextBinding(response, ctx);
    } catch (error) {
      const code =
        error instanceof Error && /^job_[a-z_]+$/.test(error.message)
          ? error.message
          : 'job_request_failed';
      logger.warn('Job request failed', {
        operation: 'jobs_request',
        error_code: code,
      });
      return errorJson(
        code === 'job_not_found' ? 404 : code === 'job_request_failed' ? 502 : 409,
        code,
        code
      );
    }
  });
}
