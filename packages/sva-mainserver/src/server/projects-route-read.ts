import type { AuthenticatedRequestContext } from '@sva/auth-runtime/server';

import { errorJson, isResponse, json } from './content-route-core.js';
import { MAINSERVER_ACTING_PRINCIPAL_HEADER, withMainserverContextBinding } from './content-route-context.js';
import { resolveMainserverResourceActorOrResponse } from './mutation-principal-actor.js';
import { resolveMainserverResourceAccess } from './mutation-principal.js';
import { readMainserverEditorialDetail } from './mutation-principal-resource-access.js';
import { PROJECTS_CONTENT_TYPE } from './projects-contract.js';
import { mapProjectRead } from './projects-create-mapping.js';
import {
  authorizeProjectOrResponse,
  loadProjectContext,
  loadProjectLocalContext,
  projectActorInfoOrResponse,
  projectAuthorizationResource,
} from './projects-route-authorization.js';

const detailProject = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  contentId: string
): Promise<Response> => {
  const instanceId = ctx.user.instanceId;
  if (!instanceId) return errorJson(400, 'missing_instance', 'Instanzkontext fehlt.');
  const localContext = await loadProjectLocalContext(instanceId, contentId);
  const explicitPrincipal = request.headers.has(MAINSERVER_ACTING_PRINCIPAL_HEADER);
  let resource: ReturnType<typeof projectAuthorizationResource> = { contentId };
  if (!explicitPrincipal) {
    const actorInfo = await projectActorInfoOrResponse(request, ctx);
    if (isResponse(actorInfo)) return actorInfo;
    resource = projectAuthorizationResource(contentId, localContext.core, {
      ...(ctx.activeOrganizationId ? { activeOrganizationId: ctx.activeOrganizationId } : {}),
      actorAccountId: actorInfo.actorAccountId,
    });
  }
  const actor = await authorizeProjectOrResponse(ctx, 'projects.read', resource, explicitPrincipal);
  if (isResponse(actor)) return actor;
  const resourceActor = await resolveMainserverResourceActorOrResponse({
    request,
    ctx,
    authorizedActor: actor,
    existingContent: true,
  });
  if (isResponse(resourceActor)) return resourceActor;
  const context = await loadProjectContext(resourceActor ?? actor, contentId, localContext);
  if (!context) return errorJson(404, 'not_found', 'Projekt wurde nicht gefunden.');
  const access = resourceActor
    ? await resolveMainserverResourceAccess({
        actor: resourceActor,
        actions: [
          'projects.read',
          'projects.update',
          'projects.delete',
          'content.publish',
          'content.changeStatus',
          'content.archive',
          'content.restore',
        ],
        contentId,
        contentType: PROJECTS_CONTENT_TYPE,
        item: context.item,
        forceExactScopeActions: ['projects.read'],
        requiredAction: 'projects.read',
      })
    : {};
  if (resourceActor && !access['projects.read']) return errorJson(403, 'forbidden', 'forbidden');
  const project = mapProjectRead(context.item);
  const data = { ...project, id: context.reference?.contentId ?? project.id };
  return json(resourceActor ? { data, meta: { access } } : { data });
};

export const readProjectDetail = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  contentId: string
): Promise<Response> =>
  withMainserverContextBinding(
    await readMainserverEditorialDetail(request, ctx.activeOrganizationId, (sourceRequest) =>
      detailProject(sourceRequest, ctx, contentId)
    ),
    ctx
  );
