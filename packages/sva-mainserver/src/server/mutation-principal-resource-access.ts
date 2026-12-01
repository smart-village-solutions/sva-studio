import { resolveStandardEditorPermissionScope } from '@sva/core';
import {
  authorizeMainserverDataProviderAccess,
  createMainserverDataProviderAccessDecider,
  resolveEffectivePermissions,
} from '@sva/auth-runtime/server';

import type {
  DataProviderBearingItem,
  MainserverMutationActor,
} from './mutation-principal-types.js';
import { selectMainserverActionAccessScopePermissions } from './mutation-principal-permission-scope.js';

export type MainserverResourceAccess = Readonly<Record<string, boolean>>;

/** Decides the configured actions for one item without further I/O. */
export type MainserverResourceAccessResolver = (
  item: DataProviderBearingItem
) => MainserverResourceAccess;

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
    contentType: input.contentType,
    permissions: actionPermissions,
    ...(input.forceExactScopeActions?.includes(action) ||
    resolveStandardEditorPermissionScope(action) === 'organization'
      ? { forceExactScopeAuthorization: true }
      : {}),
  };
};

const readDataProviderId = (item: DataProviderBearingItem | undefined): string =>
  item?.dataProvider?.id?.trim() ?? '';

export const resolveMainserverResourceAccess = async (
  input: ResourceAccessScope &
    Readonly<{ contentId?: string; item: DataProviderBearingItem | undefined }>
): Promise<MainserverResourceAccess> => {
  const permissions = await loadActorPermissions(input.actor);
  if (!permissions) return denyAll(input.actions);

  const decisions = await Promise.all(
    input.actions.map(async (action) => {
      const context = buildActionContext(input, permissions, action);
      if (!context) return [action, false] as const;
      const decision = await authorizeMainserverDataProviderAccess({
        ...context,
        contentId: input.contentId ?? input.item?.id,
        dataProviderId: readDataProviderId(input.item),
      });
      return [action, decision.allowed] as const;
    })
  );
  return Object.fromEntries(decisions);
};

/**
 * List variant of `resolveMainserverResourceAccess`: loads the actor-bound permissions and
 * data provider bindings once, so checking many items costs no per-item I/O.
 */
export const createMainserverResourceAccessResolver = async (
  input: ResourceAccessScope
): Promise<MainserverResourceAccessResolver> => {
  const permissions = await loadActorPermissions(input.actor);
  if (!permissions) {
    const denied = denyAll(input.actions);
    return () => denied;
  }

  const deciders = await Promise.all(
    input.actions.map(async (action) => {
      const context = buildActionContext(input, permissions, action);
      return [
        action,
        context ? await createMainserverDataProviderAccessDecider(context) : undefined,
      ] as const;
    })
  );
  return (item) =>
    Object.fromEntries(
      deciders.map(([action, decide]) => [
        action,
        decide?.({ dataProviderId: readDataProviderId(item), contentId: item.id }).allowed === true,
      ])
    );
};
