import { resolveStandardEditorPermissionScope } from '@sva/core';
import {
  authorizeMainserverDataProviderAccess,
  authorizeMainserverDataProviderAccessBatch,
  resolveEffectivePermissions,
} from '@sva/auth-runtime/server';

import { SvaMainserverError } from './errors.js';
import type {
  DataProviderBearingItem,
  MainserverMutationActor,
} from './mutation-principal-types.js';
import { selectMainserverActionAccessScopePermissions } from './mutation-principal-permission-scope.js';

export type MainserverResourceAccess = Readonly<Record<string, boolean>>;

type AccessCheckedItem = Readonly<{
  id: string;
  dataProvider?: Readonly<{ id?: string }> | null;
}>;

type ResourceAccessScope = Readonly<{
  actor: MainserverMutationActor;
  actions: readonly string[];
  contentType: string;
  requireAllScopeActions?: readonly string[];
  forceExactScopeActions?: readonly string[];
}>;

type ActorPermissions = Extract<
  Awaited<ReturnType<typeof resolveEffectivePermissions>>,
  { ok: true }
>['permissions'];

const denyAll = (actions: readonly string[]): MainserverResourceAccess =>
  Object.fromEntries(actions.map((action) => [action, false]));

const loadActorPermissions = async (
  actor: MainserverMutationActor
): Promise<ActorPermissions | undefined> => {
  const permissions = await resolveEffectivePermissions({
    instanceId: actor.instanceId,
    keycloakSubject: actor.keycloakSubject,
    ...(actor.activeOrganizationId ? { organizationId: actor.activeOrganizationId } : {}),
  });
  return permissions.ok ? permissions.permissions : undefined;
};

/** Builds the item-independent authorization context of one action, or `undefined` if it is denied upfront. */
const buildActionContext = (
  input: ResourceAccessScope,
  permissions: ActorPermissions,
  action: string
) => {
  const requireAllScope = input.requireAllScopeActions?.includes(action) === true;
  const actionPermissions = requireAllScope
    ? selectMainserverActionAccessScopePermissions(permissions, action, 'content', 'all')
    : permissions;
  if (requireAllScope && actionPermissions.length === 0) return undefined;
  const { actor } = input;
  return {
    instanceId: actor.instanceId,
    keycloakSubject: actor.keycloakSubject,
    actorAccountId: actor.actorAccountId,
    actingPrincipalType: actor.mutationPrincipalContext.actingPrincipalType,
    credentialFingerprint: actor.mutationPrincipalContext.credentialFingerprint,
    ...(actor.mutationPrincipalContext.contentAuthorPolicy
      ? { contentAuthorPolicy: actor.mutationPrincipalContext.contentAuthorPolicy }
      : {}),
    ...(actor.activeOrganizationId ? { activeOrganizationId: actor.activeOrganizationId } : {}),
    action,
    ...(actor.editorialRead && action.endsWith('.read') ? { editorialRead: true as const } : {}),
    contentType: input.contentType,
    permissions: actionPermissions,
    ...(input.forceExactScopeActions?.includes(action) ||
    resolveStandardEditorPermissionScope(action) === 'organization'
      ? { forceExactScopeAuthorization: true }
      : {}),
  };
};

const readDataProviderId = (item: AccessCheckedItem | undefined): string =>
  item?.dataProvider?.id?.trim() ?? '';

const unavailableResourceAccess = (
  code: 'database_unavailable' | 'identity_provider_unavailable'
) =>
  new SvaMainserverError({
    code,
    statusCode: 503,
    message: 'Der Inhaltszugriff konnte vorübergehend nicht geprüft werden.',
  });

export const resolveMainserverResourceAccess = async (
  input: ResourceAccessScope &
    Readonly<{
      contentId?: string;
      item: DataProviderBearingItem | undefined;
      /** Preserve a temporary failure for the action required to return this response. */
      requiredAction?: string;
    }>
): Promise<MainserverResourceAccess> => {
  const permissions = await loadActorPermissions(input.actor);
  if (!permissions) {
    if (input.requiredAction) throw unavailableResourceAccess('database_unavailable');
    return denyAll(input.actions);
  }

  const decisions = await Promise.all(
    input.actions.map(async (action) => {
      const context = buildActionContext(input, permissions, action);
      if (!context) return [action, false] as const;
      const decision = await authorizeMainserverDataProviderAccess({
        ...context,
        contentId: input.contentId ?? input.item?.id,
        dataProviderId: readDataProviderId(input.item),
      });
      if (
        action === input.requiredAction &&
        (decision.reason === 'database_unavailable' ||
          decision.reason === 'identity_provider_unavailable')
      ) {
        throw unavailableResourceAccess(decision.reason);
      }
      return [action, decision.allowed] as const;
    })
  );
  return Object.fromEntries(decisions);
};

/**
 * List variant of `resolveMainserverResourceAccess`: returns the items for which every action is
 * allowed. Actor permissions and bindings are loaded at most once per request, and only when an
 * item needs them.
 */
export const filterMainserverItemsByResourceAccess = async <TItem extends AccessCheckedItem>(
  input: ResourceAccessScope & Readonly<{ items: readonly TItem[] }>
): Promise<TItem[]> => {
  if (input.items.length === 0) return [];
  const permissions = await loadActorPermissions(input.actor);
  if (!permissions) return [];

  const checks = [];
  for (const action of input.actions) {
    const context = buildActionContext(input, permissions, action);
    if (!context) return [];
    checks.push(context);
  }
  const decisions = await authorizeMainserverDataProviderAccessBatch({
    checks,
    targets: input.items.map((item) => ({
      dataProviderId: readDataProviderId(item),
      contentId: item.id,
    })),
  });
  return input.items.filter((_, index) =>
    decisions.every((checkDecisions) => checkDecisions[index]?.allowed === true)
  );
};
