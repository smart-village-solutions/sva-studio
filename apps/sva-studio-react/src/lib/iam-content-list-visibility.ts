import { evaluateAuthorizeDecision, type EffectivePermission } from '@sva/iam-core';

import {
  getMainserverContentBinding,
  isMainserverContentType,
  resolveContentReadAction,
} from './mainserver-content-bindings.js';

type ProjectionRowReadView = {
  readonly contentType: string;
  readonly organizationId?: string;
  readonly ownerUserId?: string;
  readonly ownerOrganizationId?: string;
  readonly sourceSystem?: 'iam' | 'mainserver';
  readonly authorizationMode?: 'credential_visible_compatibility' | 'exact';
};

export type ProjectionReadVisibilityRule = {
  readonly contentType: string;
  readonly allowGlobal: boolean;
  readonly allowOrganizationIds: readonly string[];
  readonly allowOwn: boolean;
  readonly allowCredentialCompatibility: boolean;
};

const buildReadResourceType = (action: string): string => action.split('.')[0] ?? 'content';

const uniqueSortedStrings = (values: readonly string[]) =>
  [...new Set(values)].sort((left, right) => left.localeCompare(right, 'de'));

const matchesReadPermission = (permission: EffectivePermission, action: string): boolean =>
  permission.action === action &&
  permission.resourceType === buildReadResourceType(action) &&
  !permission.resourceId;

type ProjectionReadContext = Readonly<{
  instanceId: string;
  actorAccountId: string | undefined;
  activeOrganizationId: string | undefined;
  compatibilityMode?: boolean;
}>;

const buildExactMainserverReadRule = (
  contentType: string,
  action: string,
  permissions: readonly EffectivePermission[],
  { instanceId, actorAccountId, activeOrganizationId }: ProjectionReadContext
): ProjectionReadVisibilityRule => {
  const canRead = (ownership: { ownerUserId?: string; ownerOrganizationId?: string } = {}) =>
    evaluateAuthorizeDecision(
      {
        instanceId,
        action,
        resource: {
          type: buildReadResourceType(action),
          organizationId: activeOrganizationId,
          attributes: { contentType, organizationId: activeOrganizationId, ...ownership },
        },
        context: { organizationId: activeOrganizationId, attributes: { actorAccountId } },
      },
      permissions
    ).allowed;
  const allowGlobal = canRead();
  return {
    contentType,
    allowGlobal,
    allowOwn: !allowGlobal && Boolean(actorAccountId && canRead({ ownerUserId: actorAccountId })),
    allowOrganizationIds:
      !allowGlobal && activeOrganizationId && canRead({ ownerOrganizationId: activeOrganizationId })
        ? [activeOrganizationId]
        : [],
    allowCredentialCompatibility: false,
  };
};

export const buildProjectionReadVisibilityRules = (
  contentTypes: readonly string[],
  permissions: readonly EffectivePermission[],
  exactMainserverContext?: ProjectionReadContext
): readonly ProjectionReadVisibilityRule[] =>
  contentTypes.map((contentType) => {
    if (
      contentType === 'static-pages.page' &&
      exactMainserverContext?.compatibilityMode !== false
    ) {
      // The collection check ran in authorizeRequestedTypes. Only provider rows
      // from the authorized credential scope are visible, never IAM metadata records.
      return {
        contentType,
        allowGlobal: false,
        allowOrganizationIds: [],
        allowOwn: false,
        allowCredentialCompatibility: true,
      };
    }
    const action = resolveContentReadAction(contentType);
    const matchingPermissions = permissions.filter((permission) =>
      matchesReadPermission(permission, action)
    );
    if (
      exactMainserverContext &&
      isMainserverContentType(contentType) &&
      (!exactMainserverContext.compatibilityMode ||
        getMainserverContentBinding(contentType)?.exactProjectionOwnership)
    ) {
      return buildExactMainserverReadRule(
        contentType,
        action,
        matchingPermissions,
        exactMainserverContext
      );
    }
    const hasOwnFallback = (permission: EffectivePermission): boolean =>
      permission.accessScope === 'own' || permission.accessScope === 'organization';

    return {
      contentType,
      allowGlobal: matchingPermissions.some(
        (permission) =>
          !permission.organizationId &&
          (permission.accessScope === undefined || permission.accessScope === 'all')
      ),
      allowOrganizationIds: uniqueSortedStrings(
        matchingPermissions.flatMap((permission) =>
          permission.organizationId ? [permission.organizationId] : []
        )
      ),
      allowOwn: matchingPermissions.some(hasOwnFallback),
      allowCredentialCompatibility: matchingPermissions.some(
        (permission) =>
          permission.accessScope === 'own' || permission.accessScope === 'organization'
      ),
    };
  });

export const isProjectionRowVisibleForRead = (
  rule: ProjectionReadVisibilityRule,
  row: ProjectionRowReadView,
  actorAccountId: string | undefined
): boolean => {
  if (rule.contentType !== row.contentType) {
    return false;
  }

  const ownMatch = Boolean(actorAccountId && row.ownerUserId === actorAccountId);
  const organizationMatch = Boolean(
    row.ownerOrganizationId && rule.allowOrganizationIds.includes(row.ownerOrganizationId)
  );

  const compatibilityMatch =
    row.sourceSystem === 'mainserver' &&
    row.authorizationMode === 'credential_visible_compatibility' &&
    rule.allowCredentialCompatibility;
  const allowed =
    rule.allowGlobal || compatibilityMatch || organizationMatch || (rule.allowOwn && ownMatch);
  return allowed;
};
