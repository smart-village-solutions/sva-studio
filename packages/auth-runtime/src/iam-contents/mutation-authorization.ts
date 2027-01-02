import {
  resolveIamContentCapabilityMapping,
  type IamContentDomainCapability,
  type IamContentListItem,
  type IamContentPrimitiveAction,
  type IamContentStatus,
} from '@sva/core';

import type { EffectivePermission } from '@sva/iam-core';

import { createApiError } from '../iam-account-management/api-helpers.js';
import type { UpdateContentSchemaInput } from './schemas.js';
import type { ResolvedContentActor } from './request-context.js';
import {
  authorizeContentAction,
  resolveContentAuthorizationPermissions,
} from './request-context.js';

const metadataFields = [
  'title',
  'publishedAt',
  'publishFrom',
  'publishUntil',
  'organizationId',
  'authorDisplayMode',
  'authorDisplayName',
  'validationState',
] as const;

export type ResolvedContentAuthorizationAction = {
  readonly domainCapability: IamContentDomainCapability;
  readonly primitiveAction: IamContentPrimitiveAction;
};

const resolveContentAuthorizationAction = (
  domainCapability: IamContentDomainCapability
): ResolvedContentAuthorizationAction => {
  const mapping = resolveIamContentCapabilityMapping(domainCapability);
  if (!mapping.ok) {
    throw new Error(mapping.reasonCode);
  }
  return {
    domainCapability: mapping.domainCapability,
    primitiveAction: mapping.primitiveAction,
  };
};

const resolveStatusCapability = (
  currentStatus: IamContentStatus,
  nextStatus: IamContentStatus
): IamContentDomainCapability | undefined => {
  if (currentStatus === nextStatus) {
    return undefined;
  }
  if (nextStatus === 'published') {
    return 'content.publish';
  }
  if (nextStatus === 'archived') {
    return 'content.archive';
  }
  return currentStatus === 'archived' ? 'content.restore' : 'content.change_status';
};

export const resolveUpdateContentActions = (
  currentContent: IamContentListItem,
  data: UpdateContentSchemaInput
): readonly ResolvedContentAuthorizationAction[] => {
  const requiredCapabilities = new Set<IamContentDomainCapability>();
  if (metadataFields.some((field) => data[field] !== undefined)) {
    requiredCapabilities.add('content.update_metadata');
  }
  if (data.payload !== undefined) {
    requiredCapabilities.add('content.update_payload');
  }

  const statusCapability = data.status
    ? resolveStatusCapability(currentContent.status, data.status)
    : undefined;
  if (statusCapability) {
    requiredCapabilities.add(statusCapability);
  }

  return [...requiredCapabilities].map(resolveContentAuthorizationAction);
};

// Legacy grants may lack accessScope. A membership alone must not grant access
// to the station when its owner is not the active organization.
const matchesSourceGrant = (
  actor: ResolvedContentActor['actor'],
  content: IamContentListItem,
  grant: EffectivePermission
): boolean =>
  content.contentType !== 'measurement-stations.station' ||
  !grant.organizationId ||
  (grant.organizationId === actor.activeOrganizationId &&
    grant.organizationId === content.ownerOrganizationId);

export const authorizeUpdateContentActions = async (
  actor: ResolvedContentActor['actor'],
  contentId: string,
  currentContent: IamContentListItem,
  data: UpdateContentSchemaInput
): Promise<Response | null> => {
  const actions = resolveUpdateContentActions(currentContent, data);
  if (actions.length === 0) {
    return createApiError(400, 'invalid_request', 'Keine Änderung angegeben.', actor.requestId);
  }
  const sourcePermissions = await resolveContentAuthorizationPermissions(
    actor,
    actor.activeOrganizationId
  );

  if ('error' in sourcePermissions) {
    return sourcePermissions.error;
  }

  const permissions = sourcePermissions.permissions.filter((grant) =>
    matchesSourceGrant(actor, currentContent, grant)
  );

  for (const action of actions) {
    const authorizationError = await authorizeContentAction(
      actor,
      action.primitiveAction,
      {
        contentId,
        contentType: currentContent.contentType,
        domainCapability: action.domainCapability,
        organizationId: currentContent.organizationId,
        ownerUserId: currentContent.ownerUserId,
        ownerOrganizationId: currentContent.ownerOrganizationId,
      },
      { permissions }
    );
    if (authorizationError) {
      return authorizationError;
    }
  }

  const destinationOrganizationId = data.organizationId ?? currentContent.organizationId;
  const hasProspectiveAuthorizationTargetChange =
    destinationOrganizationId !== currentContent.organizationId;

  if (hasProspectiveAuthorizationTargetChange) {
    const destinationPermissions =
      destinationOrganizationId === currentContent.organizationId
        ? sourcePermissions
        : await resolveContentAuthorizationPermissions(actor, destinationOrganizationId);

    if ('error' in destinationPermissions) {
      return destinationPermissions.error;
    }

    for (const action of actions) {
      const destinationAuthorizationError = await authorizeContentAction(
        actor,
        action.primitiveAction,
        {
          contentId,
          contentType: currentContent.contentType,
          domainCapability: action.domainCapability,
          organizationId: destinationOrganizationId,
          ownerUserId: currentContent.ownerUserId,
          ownerOrganizationId: currentContent.ownerOrganizationId,
        },
        { permissions: destinationPermissions.permissions }
      );
      if (destinationAuthorizationError) {
        return destinationAuthorizationError;
      }
    }
  }

  return null;
};
