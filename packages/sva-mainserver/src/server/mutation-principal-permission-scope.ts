import { resolveContentRecordActions } from '@sva/auth-runtime/server';

type PermissionScopeCandidate = Readonly<{
  action: string;
  resourceType: string;
  accessScope?: string;
}>;

export const selectMainserverActionAccessScopePermissions = <
  TPermission extends PermissionScopeCandidate,
>(
  permissions: readonly TPermission[],
  action: string,
  resourceType: string,
  accessScope: 'all'
): readonly TPermission[] =>
  permissions.filter(
    (permission) =>
      permission.action === action &&
      permission.resourceType === resourceType &&
      (permission.accessScope === undefined || permission.accessScope === accessScope)
  );

export const existingContentActions = (
  contentType: string,
  action: string,
  additionalActions: readonly string[] = []
) => {
  const declared = resolveContentRecordActions(contentType);
  const transfer = action === 'content.transferOwnership';
  if (
    !declared ||
    (transfer && !declared.requiredUpdateAction) ||
    (action.endsWith('.update') && action !== declared.requiredUpdateAction) ||
    (action.endsWith('.delete') && action !== declared.requiredDeleteAction)
  ) {
    return undefined;
  }
  const prerequisites = [declared.requiredReadAction];
  if (transfer && declared.requiredUpdateAction) prerequisites.push(declared.requiredUpdateAction);
  return [...new Set([...prerequisites, action, ...additionalActions])];
};
