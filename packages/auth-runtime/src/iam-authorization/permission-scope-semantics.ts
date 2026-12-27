import type { IamPermissionRuntimeScope } from '@sva/core';
import type { IamRolePermissionAssignmentScope } from '@sva/iam-core';
import {
  configureContentPermissionMetadata,
  getManagedPermissionMetadata,
  listManagedPermissionMetadata,
} from '@sva/iam-admin';

export { configureContentPermissionMetadata, getManagedPermissionMetadata };

type PermissionScopeSemanticsInput = {
  permissionKey: string;
  accessScope?: IamRolePermissionAssignmentScope | null;
};

export const listScopeSensitivePermissionKeys = (): readonly string[] =>
  listManagedPermissionMetadata()
    .filter((permission) => permission.runtimeScope !== 'instance')
    .map((permission) => permission.permissionKey);

export const resolvePermissionRuntimeScope = (
  input: PermissionScopeSemanticsInput
): IamPermissionRuntimeScope => {
  const metadata = getManagedPermissionMetadata(input.permissionKey);
  if (metadata?.runtimeScope) {
    return metadata.runtimeScope;
  }

  if (input.accessScope && input.accessScope !== 'all') {
    return 'record';
  }

  return 'instance';
};

export const isScopeSensitivePermission = (
  input: PermissionScopeSemanticsInput
): boolean =>
  resolvePermissionRuntimeScope(input) !== 'instance';

export const projectOrganizationIdForPermission = (input: {
  permissionKey: string;
  accessScope?: IamRolePermissionAssignmentScope | null;
  organizationId?: string | null;
}): string | undefined => {
  if (input.accessScope === 'all') {
    return undefined;
  }

  return isScopeSensitivePermission(input)
    ? input.organizationId ?? undefined
    : undefined;
};
