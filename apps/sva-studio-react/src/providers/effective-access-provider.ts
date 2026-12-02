import {
  evaluateUiAccess,
  type EffectiveAccessSnapshot,
  type UiAccessDecision,
  type UiAccessRequirement,
} from '@sva/iam-core';
import React from 'react';
import { publishSessionAccessSnapshot } from '@sva/plugin-sdk';
import { StudioTableQueryProvider } from '@sva/studio-ui-react';

import { EFFECTIVE_ACCESS_INVALIDATION_REQUIRED_EVENT } from '../lib/iam-api';
import { useOrganizationContext } from '../hooks/use-organization-context';
import { useAuth } from './auth-provider';
import {
  useLoadEffectiveAccessSnapshot,
  type ResolvedAccess,
} from './effective-access-permissions';
import {
  getEffectiveAccessInvalidationGeneration,
  getEffectiveAccessRevalidationGeneration,
  isEffectiveAccessSessionCheckPending,
  requestEffectiveAccessInvalidation,
  subscribeToEffectiveAccessInvalidation,
} from './effective-access-invalidation';

export { evaluateUiAccess };

export type EffectiveAccessContextValue = Readonly<{
  snapshot: EffectiveAccessSnapshot;
  isCurrent: boolean;
  permissionActions: readonly string[];
  unscopedPermissionActions: readonly string[];
  decide: (requirement: UiAccessRequirement) => UiAccessDecision;
  invalidate: () => void;
  retry: () => void;
}>;

const EffectiveAccessContext = React.createContext<EffectiveAccessContextValue | null>(null);

const collectPermissionActions = (snapshot: EffectiveAccessSnapshot): readonly string[] =>
  snapshot.status === 'ready' && snapshot.scope.kind === 'tenant' && 'permissions' in snapshot
    ? [...new Set(snapshot.permissions.map((permission) => permission.action))].sort(
        (left, right) => left.localeCompare(right)
      )
    : [];

const collectGloballyAllowedPermissionActions = (
  snapshot: EffectiveAccessSnapshot
): readonly string[] =>
  collectPermissionActions(snapshot).filter(
    (action) =>
      evaluateUiAccess({
        isAuthenticated: true,
        requirement: { kind: 'tenant', actions: { mode: 'allOf', values: [action] } },
        snapshot,
      }).status === 'allowed'
  );

const usePublishSessionAccessSnapshot = (
  snapshot: EffectiveAccessSnapshot,
  roles: readonly string[] | undefined,
  subjectId: string | undefined,
  instanceId: string | undefined,
  organizationId: string | null,
  snapshotIsCurrent: boolean,
  keepPageDuringRevalidation: boolean,
  invalidationGeneration: number,
  revalidationGeneration: number,
  sessionCheckPending: boolean
): void => {
  React.useLayoutEffect(() => {
    if (
      keepPageDuringRevalidation ||
      isEffectiveAccessSessionCheckPending() !== sessionCheckPending ||
      getEffectiveAccessInvalidationGeneration() !== invalidationGeneration ||
      getEffectiveAccessRevalidationGeneration() !== revalidationGeneration
    )
      return;
    const isResolved = snapshotIsCurrent && snapshot.status === 'ready';
    publishSessionAccessSnapshot({
      isResolved,
      hasError: snapshotIsCurrent && snapshot.status === 'error',
      ...(subjectId ? { subjectId } : {}),
      ...(instanceId ? { instanceId } : {}),
      organizationId,
      permissionActions: snapshotIsCurrent ? collectPermissionActions(snapshot) : [],
      unscopedPermissionActions:
        snapshotIsCurrent &&
        snapshot.status === 'ready' &&
        snapshot.scope.kind === 'tenant' &&
        'permissions' in snapshot
          ? collectGloballyAllowedPermissionActions(snapshot)
          : [],
      assignedModules:
        snapshotIsCurrent && snapshot.status === 'ready' && 'assignedModules' in snapshot
          ? snapshot.assignedModules
          : [],
      roles: snapshotIsCurrent && snapshot.status === 'ready' ? (roles ?? []) : [],
    });
  }, [
    instanceId,
    invalidationGeneration,
    keepPageDuringRevalidation,
    organizationId,
    revalidationGeneration,
    roles,
    sessionCheckPending,
    snapshot,
    snapshotIsCurrent,
    subjectId,
  ]);
};

export const EffectiveAccessProvider = ({ children }: Readonly<{ children: React.ReactNode }>) => {
  const auth = useAuth();
  const organizationContext = useOrganizationContext();
  const generationRef = React.useRef(0);
  const resolvedAccessRef = React.useRef<ResolvedAccess | null>(null);
  const lastInvalidatedSnapshotGenerationRef = React.useRef<number | null>(null);
  const invalidationGeneration = React.useSyncExternalStore(
    subscribeToEffectiveAccessInvalidation,
    getEffectiveAccessInvalidationGeneration,
    getEffectiveAccessInvalidationGeneration
  );
  const revalidationGeneration = React.useSyncExternalStore(
    subscribeToEffectiveAccessInvalidation,
    getEffectiveAccessRevalidationGeneration,
    getEffectiveAccessRevalidationGeneration
  );
  const sessionCheckPending = React.useSyncExternalStore(
    subscribeToEffectiveAccessInvalidation,
    isEffectiveAccessSessionCheckPending,
    () => false
  );
  const [snapshot, setSnapshot] = React.useState<EffectiveAccessSnapshot>({
    status: 'unresolved',
    scope: { kind: 'platform', authGeneration: 0 },
    generation: 0,
  });
  const [completedRevalidation, setCompletedRevalidation] = React.useState<number | null>(null);

  const assignedModulesKey = (auth.user?.assignedModules ?? []).join('\u0000');
  const platformRolesKey = (auth.user?.roles ?? []).join('\u0000');
  const canRevalidateInBackground =
    auth.user?.permissionStatus !== 'degraded' && !auth.user?.moduleAccessPending;
  const currentScopeKey = JSON.stringify([
    auth.user?.id,
    auth.user?.instanceId,
    organizationContext.context?.activeOrganizationId,
    assignedModulesKey,
    platformRolesKey,
    canRevalidateInBackground,
  ]);

  useLoadEffectiveAccessSnapshot({
    auth,
    organizationContext,
    invalidationGeneration,
    revalidationGeneration,
    sessionCheckPending,
    currentScopeKey,
    canRevalidateInBackground,
    assignedModulesKey,
    platformRolesKey,
    generationRef,
    resolvedAccessRef,
    setSnapshot,
    setCompletedRevalidation,
  });

  const invalidate = React.useCallback(() => {
    const snapshotGeneration = generationRef.current;
    if (lastInvalidatedSnapshotGenerationRef.current === snapshotGeneration) return;
    lastInvalidatedSnapshotGenerationRef.current = snapshotGeneration;
    requestEffectiveAccessInvalidation();
  }, []);

  const retry = React.useCallback(() => {
    if (!organizationContext.error) {
      invalidate();
      return;
    }

    void organizationContext.refetch().finally(invalidate);
  }, [invalidate, organizationContext.error, organizationContext.refetch]);

  React.useEffect(() => {
    globalThis.addEventListener(EFFECTIVE_ACCESS_INVALIDATION_REQUIRED_EVENT, invalidate);
    return () =>
      globalThis.removeEventListener(EFFECTIVE_ACCESS_INVALIDATION_REQUIRED_EVENT, invalidate);
  }, [invalidate]);

  const resolvedAccess = resolvedAccessRef.current;
  const snapshotIsCurrent =
    resolvedAccess?.scopeKey === currentScopeKey &&
    resolvedAccess.invalidationGeneration === invalidationGeneration;
  const revalidating = sessionCheckPending || completedRevalidation !== revalidationGeneration;
  const isCurrent =
    snapshotIsCurrent &&
    !auth.isLoading &&
    (!auth.isRecoveringSession || sessionCheckPending) &&
    !auth.error &&
    !organizationContext.isLoading &&
    !organizationContext.isUpdating &&
    !organizationContext.error;
  const keepPageDuringRevalidation =
    revalidating &&
    isCurrent &&
    snapshot.status === 'ready' &&
    resolvedAccess?.continuityKey != null;
  usePublishSessionAccessSnapshot(
    snapshot,
    auth.user?.roles,
    auth.user?.id,
    auth.user?.instanceId,
    organizationContext.context?.activeOrganizationId ?? null,
    snapshotIsCurrent && !revalidating && !auth.isRecoveringSession,
    keepPageDuringRevalidation,
    invalidationGeneration,
    revalidationGeneration,
    sessionCheckPending
  );

  const permissionActions = React.useMemo(() => collectPermissionActions(snapshot), [snapshot]);
  const unscopedPermissionActions = React.useMemo(
    () => collectGloballyAllowedPermissionActions(snapshot),
    [snapshot]
  );
  const value = React.useMemo<EffectiveAccessContextValue>(
    () => ({
      snapshot,
      isCurrent: isCurrent && !revalidating,
      permissionActions,
      unscopedPermissionActions,
      decide: (requirement) =>
        evaluateUiAccess({
          isAuthenticated: auth.isAuthenticated,
          requirement,
          snapshot,
        }),
      invalidate,
      retry,
    }),
    [
      auth.isAuthenticated,
      invalidate,
      isCurrent,
      permissionActions,
      revalidating,
      retry,
      snapshot,
      unscopedPermissionActions,
    ]
  );

  return React.createElement(
    EffectiveAccessContext.Provider,
    { value },
    React.createElement(StudioTableQueryProvider, {
      scope:
        isCurrent && snapshot.status === 'ready' && (!revalidating || keepPageDuringRevalidation)
          ? snapshot.generation
          : null,
      paused: revalidating,
      children,
    })
  );
};

export const useEffectiveAccess = (): EffectiveAccessContextValue => {
  const context = React.useContext(EffectiveAccessContext);
  if (!context) {
    throw new Error('useEffectiveAccess must be used within EffectiveAccessProvider');
  }
  return context;
};

export const useAccessDecision = (requirement: UiAccessRequirement): UiAccessDecision =>
  useEffectiveAccess().decide(requirement);

export const useEffectiveAuth = () => {
  const auth = useAuth();
  const effectiveAccess = useEffectiveAccess();
  const user = React.useMemo(
    () =>
      auth.user
        ? { ...auth.user, permissionActions: effectiveAccess.permissionActions }
        : auth.user,
    [auth.user, effectiveAccess.permissionActions]
  );

  return React.useMemo(() => ({ ...auth, user }), [auth, user]);
};
