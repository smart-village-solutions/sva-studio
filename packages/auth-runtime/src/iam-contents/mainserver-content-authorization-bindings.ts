import type { IamContentAuthorPolicy } from '@sva/core';
import type { EffectivePermission } from '@sva/iam-core';

import { readEffectiveSvaMainserverCredentialsWithStatus } from '../mainserver-effective-credentials.js';
import {
  loadCurrentMainserverDataProviderBinding,
  type MainserverDataProviderBinding,
} from './mainserver-data-provider-bindings.js';

/** Actor whose data provider bindings are looked up; independent of action and checked item. */
type BindingActorContext = Readonly<{
  instanceId: string;
  keycloakSubject: string;
  actorAccountId: string;
  activeOrganizationId?: string;
  actingPrincipalType: 'organization' | 'user';
  credentialFingerprint: string;
  editorialRead?: true;
}>;

export type BindingLookupContext = BindingActorContext &
  Readonly<{
    action: string;
    permissions: readonly EffectivePermission[];
    contentAuthorPolicy?: IamContentAuthorPolicy;
  }>;

export const requiresPersonalOwner = (input: BindingLookupContext): boolean =>
  !input.editorialRead &&
  Boolean(input.activeOrganizationId) &&
  input.actingPrincipalType === 'user' &&
  input.contentAuthorPolicy === 'org_only';

const hasScopedPermission = (
  permissions: readonly EffectivePermission[],
  action: string,
  scope: 'organization' | 'own'
): boolean => {
  const resourceType = action.split('.')[0] ?? '';
  return permissions.some(
    (permission) =>
      permission.action === action &&
      permission.resourceType === resourceType &&
      permission.accessScope === scope
  );
};

type BindingLookupError = 'database_unavailable' | 'identity_provider_unavailable';

const loadCurrentBinding = async (
  input: Parameters<typeof loadCurrentMainserverDataProviderBinding>[0]
): Promise<MainserverDataProviderBinding | BindingLookupError | undefined> => {
  try {
    return await loadCurrentMainserverDataProviderBinding(input);
  } catch {
    return 'database_unavailable';
  }
};

type BindingLookupResult = MainserverDataProviderBinding | BindingLookupError | undefined;

const loadBinding = async (input: {
  readonly context: BindingActorContext;
  readonly principalType: 'organization' | 'user';
  readonly principalId: string;
}): Promise<BindingLookupResult> => {
  if (input.principalType === input.context.actingPrincipalType) {
    return loadCurrentBinding({
      instanceId: input.context.instanceId,
      principalType: input.principalType,
      principalId: input.principalId,
      credentialFingerprint: input.context.credentialFingerprint,
    });
  }

  const credentials = await readEffectiveSvaMainserverCredentialsWithStatus({
    instanceId: input.context.instanceId,
    keycloakSubject: input.context.keycloakSubject,
    activeOrganizationId: input.context.activeOrganizationId,
    actingPrincipalType: input.principalType,
    ...(input.context.editorialRead ? { editorialRead: true } : {}),
  });
  if (
    credentials.status === 'database_unavailable' ||
    credentials.status === 'identity_provider_unavailable'
  ) {
    return credentials.status;
  }
  if (credentials.status !== 'ok') {
    return undefined;
  }

  return loadCurrentBinding({
    instanceId: input.context.instanceId,
    principalType: input.principalType,
    principalId: input.principalId,
    credentialFingerprint: credentials.credentialFingerprint,
  });
};

export type BindingLookup = (
  principalType: 'organization' | 'user',
  principalId: string
) => Promise<BindingLookupResult>;

/** Memoizes the actor's binding lookups so that all actions and items of a request share them. */
export const createBindingLookup = (context: BindingActorContext): BindingLookup => {
  const lookups = new Map<string, Promise<BindingLookupResult>>();
  return (principalType, principalId) => {
    const key = `${principalType}:${principalId}`;
    const lookup = lookups.get(key) ?? loadBinding({ context, principalType, principalId });
    lookups.set(key, lookup);
    return lookup;
  };
};

export type RelevantBindings = Readonly<{
  needsOwn: boolean;
  needsOrganization: boolean;
  user?: MainserverDataProviderBinding;
  organization?: MainserverDataProviderBinding;
  error?: BindingLookupError;
}>;

/** Loads the actor's own and organization bindings that the scoped grants of `input.action` need. */
export const loadRelevantBindings = async (
  input: BindingLookupContext,
  lookup: BindingLookup = createBindingLookup(input)
): Promise<RelevantBindings> => {
  if (requiresPersonalOwner(input)) {
    const user = await lookup('user', input.actorAccountId);
    return {
      needsOwn: true,
      needsOrganization: false,
      ...(typeof user === 'object' ? { user } : {}),
      ...(typeof user === 'string' ? { error: user } : {}),
    };
  }
  const needsOwn = hasScopedPermission(input.permissions, input.action, 'own');
  const needsOrganization = hasScopedPermission(input.permissions, input.action, 'organization');
  const needsUserBinding = needsOwn || needsOrganization;
  const [userLookup, organizationLookup] = await Promise.all([
    needsUserBinding ? lookup('user', input.actorAccountId) : undefined,
    (needsOrganization || (input.editorialRead && needsOwn)) && input.activeOrganizationId
      ? lookup('organization', input.activeOrganizationId)
      : undefined,
  ]);
  const error = [userLookup, organizationLookup].find(
    (lookup): lookup is BindingLookupError => typeof lookup === 'string'
  );
  const user = typeof userLookup === 'object' ? userLookup : undefined;
  const organization = typeof organizationLookup === 'object' ? organizationLookup : undefined;
  return {
    needsOwn,
    needsOrganization,
    ...(user ? { user } : {}),
    ...(organization ? { organization } : {}),
    ...(error ? { error } : {}),
  };
};
