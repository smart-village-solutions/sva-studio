import type { EffectivePermission } from '@sva/iam-core';

import { readEffectiveSvaMainserverCredentialsWithStatus } from '../mainserver-effective-credentials.js';
import {
  loadCurrentMainserverDataProviderBinding,
  type MainserverDataProviderBinding,
} from './mainserver-data-provider-bindings.js';

/** Actor-bound context of a data provider check; independent of the checked item. */
export type BindingLookupContext = Readonly<{
  instanceId: string;
  keycloakSubject: string;
  actorAccountId: string;
  activeOrganizationId?: string;
  action: string;
  permissions: readonly EffectivePermission[];
  actingPrincipalType: 'organization' | 'user';
  credentialFingerprint: string;
}>;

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

const loadBinding = async (input: {
  readonly context: BindingLookupContext;
  readonly principalType: 'organization' | 'user';
  readonly principalId: string;
}) => {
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

export type RelevantBindings = Readonly<{
  needsOwn: boolean;
  needsOrganization: boolean;
  user?: MainserverDataProviderBinding;
  organization?: MainserverDataProviderBinding;
  error?: BindingLookupError;
}>;

/** Loads the actor's own and organization bindings that the scoped grants of `input.action` need. */
export const loadRelevantBindings = async (
  input: BindingLookupContext
): Promise<RelevantBindings> => {
  const needsOwn = hasScopedPermission(input.permissions, input.action, 'own');
  const needsOrganization = hasScopedPermission(input.permissions, input.action, 'organization');
  const needsUserBinding = needsOwn || needsOrganization;
  const [userLookup, organizationLookup] = await Promise.all([
    needsUserBinding
      ? loadBinding({ context: input, principalType: 'user', principalId: input.actorAccountId })
      : undefined,
    needsOrganization && input.activeOrganizationId
      ? loadBinding({
          context: input,
          principalType: 'organization',
          principalId: input.activeOrganizationId,
        })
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
