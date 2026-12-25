import type { IamContentAccessSummary, IamContentListItem } from '@sva/core';
import {
  evaluateAuthorizeDecision,
  type AuthorizeRequest,
  type EffectivePermission,
} from '@sva/iam-core';
import {
  authorizeContentPrimitiveForUser,
  type AuthenticatedRequestContext,
  readConfiguredPluginTenantAccess,
  readMainserverScopeResolverMode,
  resolveActorAccountIdWithProvision,
  resolveEffectivePermissions,
} from '@sva/auth-runtime/server';
import { getWorkspaceContext } from '@sva/server-runtime';

import {
  createListErrorResponse,
  isMainserverContentType,
  type MainserverContentType,
} from './iam-content-list-api.shared.js';
import {
  transferActorProjectionError,
  type ContentProjectionSyncTarget,
  type MainserverProjectionRowInput,
  type TransferActorProjection,
} from './iam-content-list-projection-model.server.js';
import { buildProjectionTargetKey } from './iam-content-list-projection-repository-schema.server.js';
import { loadMainserverProjectionMutationRow } from './iam-content-list-projection-source-mutation.server.js';
import type { ProjectionReadVisibilityRule } from './iam-content-list-visibility.js';
import { getMainserverContentBinding, resolveContentReadAction } from './mainserver-content-bindings.js';

const buildCreateAction = (contentType: string): string =>
  isMainserverContentType(contentType)
    ? `${contentType.split('.')[0] ?? 'content'}.create`
    : 'content.create';
const buildUpdateAction = (contentType: string): string =>
  isMainserverContentType(contentType)
    ? `${contentType.split('.')[0] ?? 'content'}.update`
    : 'content.updateMetadata';

const optionalAuthorizeField = <TKey extends string, TValue>(
  key: TKey,
  value: TValue | undefined
): Partial<Record<TKey, TValue>> =>
  (value === undefined ? {} : { [key]: value }) as Partial<Record<TKey, TValue>>;

type ListAccessAuthorizeInput = Readonly<{
  instanceId: string;
  action: string;
  item: IamContentListItem;
  organizationId?: string;
  actorAccountId?: string;
}>;

const buildListAccessAuthorizeRequest = (input: ListAccessAuthorizeInput): AuthorizeRequest => {
  const workspaceContext = getWorkspaceContext();
  const includeCreatedBy = input.action === buildUpdateAction(input.item.contentType);
  return {
    instanceId: input.instanceId,
    action: input.action,
    resource: {
      type: input.action.split('.')[0] || 'content',
      ...optionalAuthorizeField('id', includeCreatedBy ? input.item.id : undefined),
      ...optionalAuthorizeField('organizationId', input.organizationId),
      attributes: {
        contentType: input.item.contentType,
        ...optionalAuthorizeField('organizationId', input.organizationId),
        ...optionalAuthorizeField(
          'ownerUserId',
          includeCreatedBy ? input.item.ownerUserId : undefined
        ),
        ...optionalAuthorizeField(
          'ownerOrganizationId',
          includeCreatedBy ? input.item.ownerOrganizationId : undefined
        ),
      },
    },
    context: {
      ...optionalAuthorizeField('organizationId', input.organizationId),
      ...optionalAuthorizeField('requestId', workspaceContext.requestId),
      ...optionalAuthorizeField('traceId', workspaceContext.traceId),
      attributes: {
        contentType: input.item.contentType,
        ...optionalAuthorizeField('actorAccountId', input.actorAccountId),
      },
    },
  };
};

const buildTypeAuthorizeRequest = (
  instanceId: string,
  contentType: string,
  organizationId: string | undefined
): AuthorizeRequest => {
  const action = resolveContentReadAction(contentType);
  const workspaceContext = getWorkspaceContext();
  return {
    instanceId,
    action,
    resource: {
      type: action.split('.')[0] || 'content',
      ...(organizationId ? { organizationId } : {}),
      attributes: { contentType, ...(organizationId ? { organizationId } : {}) },
    },
    context: {
      ...(organizationId ? { organizationId } : {}),
      ...(workspaceContext.requestId ? { requestId: workspaceContext.requestId } : {}),
      ...(workspaceContext.traceId ? { traceId: workspaceContext.traceId } : {}),
      attributes: { contentType },
    },
  };
};

const hasDeferredRowScopedReadPermission = (
  permissions: readonly EffectivePermission[],
  contentType: string
): boolean => {
  const action = resolveContentReadAction(contentType);
  const resourceType = action.split('.')[0] ?? 'content';
  return permissions.some(
    (permission) =>
      permission.action === action &&
      permission.resourceType === resourceType &&
      !permission.resourceId &&
      (permission.accessScope === 'own' || permission.accessScope === 'organization')
  );
};

export const authorizeRequestedTypes = async (
  ctx: AuthenticatedRequestContext,
  effectiveTypes: readonly string[]
): Promise<
  | {
      readonly allowedTypes: readonly string[];
      readonly permissions: readonly EffectivePermission[];
    }
  | Response
> => {
  const instanceId = ctx.user.instanceId;
  if (!instanceId) {
    return createListErrorResponse(
      400,
      'invalid_instance_id',
      'Kein Instanzkontext für diese Inhalte vorhanden.',
      getWorkspaceContext().requestId
    );
  }
  const resolvedPermissions = await resolveEffectivePermissions({
    instanceId,
    keycloakSubject: ctx.user.id,
    ...(ctx.activeOrganizationId ? { organizationId: ctx.activeOrganizationId } : {}),
  });
  if (!resolvedPermissions.ok) {
    return createListErrorResponse(
      503,
      'database_unavailable',
      'Berechtigungen konnten nicht geprüft werden.',
      getWorkspaceContext().requestId
    );
  }

  const allowedTypes: string[] = [];
  let sawForbidden = false;
  for (const contentType of effectiveTypes) {
    const readModuleId = getMainserverContentBinding(contentType)?.readModuleId;
    if (readModuleId && !(await readConfiguredPluginTenantAccess(instanceId, readModuleId)).allowed) {
      sawForbidden = true;
      continue;
    }
    if (contentType === 'static-pages.page' && readMainserverScopeResolverMode() !== 'automatic') {
      const access = await authorizeContentPrimitiveForUser({
        ctx,
        action: resolveContentReadAction(contentType),
        resource: { contentType },
        permissions: resolvedPermissions.permissions,
      });
      if (access.ok) allowedTypes.push(contentType);
      else sawForbidden = true;
      continue;
    }
    const decision = evaluateAuthorizeDecision(
      buildTypeAuthorizeRequest(instanceId, contentType, ctx.activeOrganizationId),
      resolvedPermissions.permissions
    );
    if (
      decision.allowed ||
      hasDeferredRowScopedReadPermission(resolvedPermissions.permissions, contentType)
    ) {
      allowedTypes.push(contentType);
    } else {
      sawForbidden = true;
    }
  }
  if (allowedTypes.length === 0 && sawForbidden) {
    return createListErrorResponse(
      403,
      'forbidden',
      'Keine Berechtigung für diese Inhalte.',
      getWorkspaceContext().requestId
    );
  }
  return { allowedTypes, permissions: resolvedPermissions.permissions };
};

const resolveItemAccess = (
  instanceId: string,
  activeOrganizationId: string | undefined,
  item: IamContentListItem,
  permissions: readonly EffectivePermission[],
  actorAccountId: string | undefined
): IamContentAccessSummary => {
  const organizationId = item.organizationId ?? activeOrganizationId;
  const canCreate = evaluateAuthorizeDecision(
    buildListAccessAuthorizeRequest({
      instanceId,
      action: buildCreateAction(item.contentType),
      item,
      organizationId,
      actorAccountId,
    }),
    permissions
  ).allowed;
  const updateRequest = buildListAccessAuthorizeRequest({
    instanceId,
    action: buildUpdateAction(item.contentType),
    item,
    organizationId,
    actorAccountId,
  });
  const compatibilityPermissions = permissions.map((permission) => ({
    ...permission,
    ...(permission.accessScope === 'own' || permission.accessScope === 'organization'
      ? { accessScope: undefined }
      : {}),
  }));
  const canUpdate =
    item.contentType !== 'static-pages.page' &&
    (evaluateAuthorizeDecision(updateRequest, permissions).allowed ||
      ((item.authorizationMode === 'credential_visible_compatibility' ||
        readMainserverScopeResolverMode() !== 'automatic') &&
        evaluateAuthorizeDecision(updateRequest, compatibilityPermissions).allowed));

  return canUpdate
    ? {
        state: 'editable',
        canRead: true,
        canCreate,
        canUpdate: true,
        organizationIds: item.organizationId ? [item.organizationId] : [],
        sourceKinds: [],
      }
    : {
        state: 'read_only',
        canRead: true,
        canCreate,
        canUpdate: false,
        reasonCode: 'content_update_missing',
        organizationIds: item.organizationId ? [item.organizationId] : [],
        sourceKinds: [],
      };
};

export const enrichProjectionItemsWithAccess = (
  instanceId: string,
  activeOrganizationId: string | undefined,
  items: readonly IamContentListItem[],
  permissions: readonly EffectivePermission[],
  actorAccountId: string | undefined
): readonly IamContentListItem[] =>
  items.map((item) => ({
    ...item,
    access: resolveItemAccess(instanceId, activeOrganizationId, item, permissions, actorAccountId),
  }));

export const resolveProjectionActorAccountId = async (input: {
  readonly ctx: AuthenticatedRequestContext;
  readonly instanceId: string;
  readonly mainserverTypes: readonly MainserverContentType[];
  readonly visibilityRules: readonly ProjectionReadVisibilityRule[];
  readonly permissions: readonly EffectivePermission[];
}): Promise<string | undefined | Response> => {
  const requiresActorAccountId =
    input.mainserverTypes.length > 0 ||
    input.visibilityRules.some((rule) => rule.allowOwn) ||
    input.permissions.some(
      (permission) => permission.accessScope === 'own' || permission.accessScope === 'organization'
    );
  if (!requiresActorAccountId) return undefined;

  let actorAccountId: string | undefined;
  try {
    actorAccountId = await resolveActorAccountIdWithProvision({
      instanceId: input.instanceId,
      keycloakSubject: input.ctx.user.id,
      mayProvisionMissingActorMembership: false,
    });
  } catch (error) {
    return createListErrorResponse(
      503,
      'database_unavailable',
      error instanceof Error ? error.message : 'Der Akteurkontext konnte nicht geladen werden.',
      getWorkspaceContext().requestId
    );
  }
  return !actorAccountId && input.mainserverTypes.length > 0
    ? createListErrorResponse(
        503,
        'database_unavailable',
        'Der Akteurkontext fuer Mainserver-Inhalte konnte nicht geladen werden.',
        getWorkspaceContext().requestId
      )
    : actorAccountId;
};

export const loadTransferActorProjection = async (
  target: ContentProjectionSyncTarget,
  confirmedRow: MainserverProjectionRowInput
): Promise<TransferActorProjection | Error | undefined> => {
  if (!target.ownershipPrincipal || !target.transferActorReadContext) return undefined;

  const actorTarget = {
    ...target.transferActorReadContext,
    instanceId: target.instanceId,
    contentType: target.contentType,
    authorizationMode: 'exact',
  } satisfies ContentProjectionSyncTarget;
  if (buildProjectionTargetKey(actorTarget) === buildProjectionTargetKey(target)) return undefined;

  try {
    const { instanceId, keycloakSubject, organizationId, actorAccountId } = actorTarget;
    const result = await resolveEffectivePermissions({
      instanceId,
      keycloakSubject,
      ...(organizationId ? { organizationId } : {}),
    });
    if (!result.ok) throw new Error(transferActorProjectionError);

    const action = resolveContentReadAction(confirmedRow.contentType);
    const resourceType = action.split('.')[0] ?? 'content';
    const resourceOrganizationId = confirmedRow.ownerOrganizationId ?? organizationId;
    const decision = evaluateAuthorizeDecision(
      {
        instanceId,
        action,
        resource: {
          type: resourceType,
          organizationId: resourceOrganizationId,
          attributes: {
            contentType: confirmedRow.contentType,
            ownerUserId: confirmedRow.ownerUserId,
            ownerOrganizationId: confirmedRow.ownerOrganizationId,
          },
        },
        context: { organizationId, attributes: { actorAccountId } },
      },
      result.permissions
    );
    if (!decision.allowed) return undefined;

    const actorRow = await loadMainserverProjectionMutationRow(
      actorTarget,
      confirmedRow.sourceEntityId
    );
    if (
      actorRow.sourceEntityId !== confirmedRow.sourceEntityId ||
      actorRow.sourceEntityType !== confirmedRow.sourceEntityType ||
      actorRow.contentType !== confirmedRow.contentType ||
      actorRow.sourceDataProviderId !== confirmedRow.sourceDataProviderId
    ) {
      throw new Error(transferActorProjectionError);
    }
    return {
      target: actorTarget,
      row: {
        ...actorRow,
        organizationId: confirmedRow.organizationId,
        ownerUserId: confirmedRow.ownerUserId,
        ownerOrganizationId: confirmedRow.ownerOrganizationId,
        authorDisplayMode: confirmedRow.authorDisplayMode,
      },
    };
  } catch (error) {
    if (
      typeof error === 'object' &&
      error &&
      'code' in error &&
      (error.code === 'forbidden' || error.code === 'not_found')
    ) {
      return undefined;
    }
    return new Error(transferActorProjectionError, { cause: error });
  }
};
