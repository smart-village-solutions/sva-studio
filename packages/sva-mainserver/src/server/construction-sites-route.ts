import { handleDeleteRequest } from './generic-items-route-create-delete.js';
import {
  readMainserverScopeResolverMode,
  resolveMainserverEditorialPrincipals,
  withAuthenticatedUser,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import { createSdkLogger } from '@sva/server-runtime';
import { CONSTRUCTION_SITES_TYPE } from './construction-sites-contract.js';
import { errorJson, isResponse, json, matchRequestRoute } from './content-route-core.js';
import {
  MAINSERVER_ACTING_PRINCIPAL_HEADER,
  withMainserverContextBinding,
} from './content-route-context.js';
import { constructionSiteLocalAccess } from './construction-sites-route-access.js';
import { mutateConstructionSite } from './construction-sites-route-write.js';
import { toMainserverErrorResponse } from './mainserver-error-response.js';
import { resolveMainserverResourceAccess } from './mutation-principal.js';
import { readMainserverResourceFromEditorialSources } from './mutation-principal-resource-access.js';
import { getSvaMainserverConstructionSite } from './service.js';

const base = '/api/v1/mainserver/construction-sites';
const logger = createSdkLogger({ component: 'sva-mainserver-construction-sites' });
async function read(request: Request, ctx: AuthenticatedRequestContext, id: string) {
  const authorized = await constructionSiteLocalAccess(ctx, 'construction-sites.read', id);
  if (isResponse(authorized)) return authorized;
  const sources =
    !request.headers.has(MAINSERVER_ACTING_PRINCIPAL_HEADER) &&
    readMainserverScopeResolverMode() === 'automatic'
      ? resolveMainserverEditorialPrincipals(authorized.activeOrganizationId)
      : [undefined];
  const response = await readMainserverResourceFromEditorialSources(
    { request, ctx, authorizedActor: authorized, existingContent: true },
    sources,
    async (actor) => {
      try {
        const result = await getSvaMainserverConstructionSite({ ...actor, siteId: id });
        const access = await resolveMainserverResourceAccess({
          actor,
          actions: [
            'construction-sites.read',
            'construction-sites.update',
            'construction-sites.delete',
            'content.publish',
            'content.changeStatus',
          ],
          contentType: CONSTRUCTION_SITES_TYPE,
          item: result.data,
          forceExactScopeActions: [
            'construction-sites.read',
            'construction-sites.update',
            'construction-sites.delete',
          ],
          requiredAction: 'construction-sites.read',
        });
        return access['construction-sites.read']
          ? json({ data: result.data, meta: { access } })
          : errorJson(403, 'forbidden', 'forbidden');
      } catch (error) {
        if (error instanceof Error && error.message === 'construction_site_not_found')
          return errorJson(404, 'construction_site_not_found', 'construction_site_not_found');
        return toMainserverErrorResponse(error, 'construction_site_request_failed');
      }
    }
  );
  return response ?? errorJson(403, 'forbidden', 'forbidden');
}

export async function dispatchSvaMainserverConstructionSitesRequest(
  request: Request
): Promise<Response | null> {
  const route = matchRequestRoute(request, base, 'construction-sites');
  if (!route) return null;
  return withAuthenticatedUser(request, async (ctx) => {
    try {
      let response: Response;
      if (request.method === 'GET' && route.kind === 'item')
        response = await read(request, ctx, route.itemId);
      else if (route.kind === 'collection' && request.method === 'POST')
        response = await mutateConstructionSite(request, ctx);
      else if (route.kind === 'item' && request.method === 'PATCH')
        response = await mutateConstructionSite(request, ctx, route.itemId);
      else if (route.kind === 'item' && request.method === 'DELETE')
        response = await handleDeleteRequest(
          request,
          ctx,
          'construction-sites',
          undefined,
          route.itemId,
          (operation, contentId) =>
            logger.info('Construction site deleted', { operation, content_id: contentId })
        );
      else response = errorJson(405, 'method_not_allowed', 'method_not_allowed');
      return withMainserverContextBinding(response, ctx);
    } catch (error) {
      const code =
        error instanceof Error && /^construction_site_[a-z_]+$/.test(error.message)
          ? error.message
          : 'construction_site_request_failed';
      logger.warn('Construction site request failed', {
        operation: 'construction_sites_request',
        error_code: code,
      });
      return errorJson(
        code === 'construction_site_not_found'
          ? 404
          : code === 'construction_site_request_failed'
            ? 502
            : 409,
        code,
        code
      );
    }
  });
}
