import { evaluateAuthorizeDecision, type EffectivePermission } from '@sva/iam-core';
import type { IamContentAuthorPolicy } from '@sva/core';

import {
  loadRelevantBindings,
  type RelevantBindings,
} from './mainserver-content-authorization-bindings.js';
import {
  buildAuthorizeRequest,
  resolveCredentialVisibleCompatibilityDecision,
} from './server-authorization.model.js';

export type MainserverContentAuthorizationMode = 'credential_visible_compatibility' | 'exact';

export type MainserverScopeResolverMode = 'automatic' | 'compatibility' | 'shadow';

export const readMainserverScopeResolverMode = (): MainserverScopeResolverMode => {
  const configured = process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE?.trim().toLowerCase();
  return configured === 'automatic' || configured === 'compatibility' || configured === 'shadow'
    ? configured
    : 'shadow';
};

export type MainserverContentAuthorizationDecision = Readonly<{
  allowed: boolean;
  authorizationMode: MainserverContentAuthorizationMode;
  reason:
    | 'allowed'
    | 'data_provider_mismatch'
    | 'data_provider_missing'
    | 'forbidden'
    | 'database_unavailable'
    | 'identity_provider_unavailable';
  resolverMode: MainserverScopeResolverMode;
  candidateAuthorizationMode?: MainserverContentAuthorizationMode;
  candidateAllowed?: boolean;
  shadowDifference?: boolean;
}>;

type AuthorizationContext = Readonly<{
  instanceId: string;
  keycloakSubject: string;
  actorAccountId: string;
  activeOrganizationId?: string;
  action: string;
  contentType: string;
  contentId?: string;
  permissions: readonly EffectivePermission[];
}>;

type BoundAuthorizationContext = AuthorizationContext &
  Readonly<{
    actingPrincipalType: 'organization' | 'user';
    credentialFingerprint: string;
    contentAuthorPolicy?: IamContentAuthorPolicy;
    forceExactScopeAuthorization?: boolean;
  }>;

const buildRequest = (
  input: AuthorizationContext,
  ownership: Readonly<{ ownerUserId?: string; ownerOrganizationId?: string }> = {}
) =>
  buildAuthorizeRequest({
    instanceId: input.instanceId,
    keycloakSubject: input.keycloakSubject,
    action: input.action,
    resource: {
      contentType: input.contentType,
      ...(input.contentId ? { contentId: input.contentId } : {}),
      ...(input.activeOrganizationId ? { organizationId: input.activeOrganizationId } : {}),
      ...ownership,
    },
    actorAccountId: input.actorAccountId,
  });

const exactDecision = (
  allowed: boolean,
  reason: MainserverContentAuthorizationDecision['reason']
): MainserverContentAuthorizationDecision => ({
  allowed,
  authorizationMode: 'exact',
  reason,
  resolverMode: readMainserverScopeResolverMode(),
});

export const authorizeMainserverCreatePrincipal = (
  input: AuthorizationContext & Readonly<{ actingPrincipalType: 'organization' | 'user' }>
): MainserverContentAuthorizationDecision => {
  const request = buildRequest(
    input,
    input.actingPrincipalType === 'organization'
      ? {
          ...(input.activeOrganizationId
            ? { ownerOrganizationId: input.activeOrganizationId }
            : {}),
        }
      : { ownerUserId: input.actorAccountId }
  );
  const allowed = evaluateAuthorizeDecision(request, input.permissions).allowed;
  return exactDecision(allowed, allowed ? 'allowed' : 'forbidden');
};

const applyScopeResolverMode = (
  candidate: Omit<MainserverContentAuthorizationDecision, 'resolverMode'>,
  compatibilityAllowed: boolean,
  forceExactScopeAuthorization: boolean
): MainserverContentAuthorizationDecision => {
  const resolverMode = readMainserverScopeResolverMode();
  if (resolverMode === 'automatic' || forceExactScopeAuthorization) {
    return { ...candidate, resolverMode };
  }

  const enforced = {
    allowed: compatibilityAllowed,
    authorizationMode: 'credential_visible_compatibility' as const,
    reason: compatibilityAllowed ? ('allowed' as const) : ('forbidden' as const),
  };
  if (resolverMode === 'compatibility') {
    return { ...enforced, resolverMode };
  }

  return {
    ...enforced,
    resolverMode,
    candidateAuthorizationMode: candidate.authorizationMode,
    candidateAllowed: candidate.allowed,
    shadowDifference:
      enforced.allowed !== candidate.allowed ||
      enforced.authorizationMode !== candidate.authorizationMode,
  };
};

const resolveCompatibilityAllowed = (input: BoundAuthorizationContext): boolean => {
  const permissions = input.permissions.map((permission) =>
    permission.accessScope === 'own' || permission.accessScope === 'organization'
      ? { ...permission, accessScope: undefined }
      : permission
  );
  return resolveCredentialVisibleCompatibilityDecision(buildRequest(input), permissions);
};

type AuthorizationCandidate = Omit<MainserverContentAuthorizationDecision, 'resolverMode'>;

const isAllowedForOwnership = (
  input: BoundAuthorizationContext,
  ownership: Readonly<{ ownerUserId?: string; ownerOrganizationId?: string }>
): boolean => evaluateAuthorizeDecision(buildRequest(input, ownership), input.permissions).allowed;

const resolveBoundAuthorizationCandidate = (
  input: BoundAuthorizationContext & Readonly<{ dataProviderId: string }>,
  bindings: RelevantBindings
): AuthorizationCandidate => {
  if (bindings.error) {
    return { allowed: false, authorizationMode: 'exact', reason: bindings.error };
  }
  if (
    bindings.user?.dataProviderId === input.dataProviderId &&
    isAllowedForOwnership(input, { ownerUserId: input.actorAccountId })
  ) {
    return { allowed: true, authorizationMode: 'exact', reason: 'allowed' };
  }
  if (
    input.activeOrganizationId &&
    bindings.organization?.dataProviderId === input.dataProviderId &&
    isAllowedForOwnership(input, { ownerOrganizationId: input.activeOrganizationId })
  ) {
    return { allowed: true, authorizationMode: 'exact', reason: 'allowed' };
  }
  // A verified owner proves this resource independently of the other read view.
  const ownReady = !bindings.needsOwn || Boolean(bindings.user);
  const organizationReady =
    !bindings.needsOrganization ||
    (input.activeOrganizationId
      ? Boolean(bindings.user && bindings.organization)
      : Boolean(bindings.user));
  if (!ownReady || !organizationReady) {
    return { allowed: false, authorizationMode: 'exact', reason: 'forbidden' };
  }
  return { allowed: false, authorizationMode: 'exact', reason: 'data_provider_mismatch' };
};

type DataProviderAccessInput = BoundAuthorizationContext & Readonly<{ dataProviderId: string }>;

/** Decides without bindings when the provider is missing or an unowned grant already allows access. */
const resolveWithoutBindings = (input: DataProviderAccessInput) => {
  if (!input.dataProviderId) return exactDecision(false, 'data_provider_missing');
  if (evaluateAuthorizeDecision(buildRequest(input), input.permissions).allowed) {
    return exactDecision(true, 'allowed');
  }
  return undefined;
};

const resolveWithBindings = (
  input: DataProviderAccessInput,
  bindings: RelevantBindings
): MainserverContentAuthorizationDecision =>
  applyScopeResolverMode(
    resolveBoundAuthorizationCandidate(input, bindings),
    resolveCompatibilityAllowed(input),
    input.forceExactScopeAuthorization === true
  );

export const authorizeMainserverDataProviderAccess = async (
  input: DataProviderAccessInput
): Promise<MainserverContentAuthorizationDecision> => {
  const target = { ...input, dataProviderId: input.dataProviderId.trim() };
  return (
    resolveWithoutBindings(target) ??
    resolveWithBindings(target, await loadRelevantBindings(target))
  );
};

export type MainserverDataProviderAccessDecider = (
  target: Readonly<{ dataProviderId: string; contentId?: string }>
) => MainserverContentAuthorizationDecision;

/** Loads the actor bindings once so that list routes decide every item without further I/O. */
export const createMainserverDataProviderAccessDecider = async (
  context: Omit<BoundAuthorizationContext, 'contentId'>
): Promise<MainserverDataProviderAccessDecider> => {
  const bindings = await loadRelevantBindings(context);
  return (target) => {
    const input = { ...context, ...target, dataProviderId: target.dataProviderId.trim() };
    return resolveWithoutBindings(input) ?? resolveWithBindings(input, bindings);
  };
};
