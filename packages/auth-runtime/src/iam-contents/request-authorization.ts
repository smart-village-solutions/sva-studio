import { GENERIC_CONTENT_TYPE } from '@sva/core';
import { resolveContentRecordActions } from './content-type-authorization.js';
import type { IamContentDomainCapability, IamContentPrimitiveAction } from '@sva/core';
import type { AuthorizeRequest } from '@sva/iam-core';

import type { ResolvedContentActor } from './request-context.js';

export type ContentReadAction = `${string}.read`;
export type ContentAuthorizationAction =
  IamContentPrimitiveAction | ContentReadAction | `${string}.update`;

export type ContentAuthorizationResource = {
  readonly contentId?: string;
  readonly contentType?: string;
  readonly domainCapability?: IamContentDomainCapability;
  readonly organizationId?: string;
  readonly ownerUserId?: string;
  readonly ownerOrganizationId?: string;
};

const deriveAuthorizeResourceType = (
  action: ContentAuthorizationAction
): AuthorizeRequest['resource']['type'] => {
  return action.endsWith('.read') || action.endsWith('.update')
    ? action.slice(0, action.lastIndexOf('.'))
    : 'content';
};

export const buildContentAuthorizeRequest = (
  actor: ResolvedContentActor['actor'],
  action: ContentAuthorizationAction,
  resource: ContentAuthorizationResource
): AuthorizeRequest => {
  const organizationId = resource.organizationId ?? actor.activeOrganizationId;
  const sessionOrganization = resource.contentId ? actor.activeOrganizationId : organizationId;
  return {
    instanceId: actor.instanceId,
    action,
    resource: {
      type: deriveAuthorizeResourceType(action),
      ...(resource.contentId ? { id: resource.contentId } : {}),
      ...(organizationId ? { organizationId } : {}),
      ...(resource.contentType ||
      resource.ownerUserId ||
      resource.ownerOrganizationId ||
      organizationId
        ? {
            attributes: {
              ...(resource.contentType ? { contentType: resource.contentType } : {}),
              ...(resource.ownerUserId ? { ownerUserId: resource.ownerUserId } : {}),
              ...(resource.ownerOrganizationId
                ? { ownerOrganizationId: resource.ownerOrganizationId }
                : {}),
              ...(organizationId ? { organizationId } : {}),
            },
          }
        : {}),
    },
    context: {
      ...(sessionOrganization ? { organizationId: sessionOrganization } : {}),
      ...(actor.requestId ? { requestId: actor.requestId } : {}),
      ...(actor.traceId ? { traceId: actor.traceId } : {}),
      attributes: {
        ...(resource.contentType ? { contentType: resource.contentType } : {}),
        ...(actor.actorAccountId ? { actorAccountId: actor.actorAccountId } : {}),
      },
    },
  };
};

export const requiredContentActions = (
  action: ContentAuthorizationAction,
  resource: ContentAuthorizationResource
): readonly ContentAuthorizationAction[] | undefined => {
  if (
    !resource.contentId ||
    ![
      'content.updateMetadata',
      'content.updatePayload',
      'content.changeStatus',
      'content.publish',
      'content.archive',
      'content.restore',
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
