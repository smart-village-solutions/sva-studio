import { compareUtf16CodeUnits } from '@sva/core';
import type { EffectiveAccessSnapshot, MePermissionsResponse } from '@sva/iam-core';
import { invalidateSessionAccessSnapshot } from '@sva/plugin-sdk';
import React from 'react';
import { flushSync } from 'react-dom';
import {
  asIamError,
  fetchWithRequestTimeout,
  IamHttpError,
  readIamErrorResponse,
} from '../lib/iam-api';

import type { useOrganizationContext } from '../hooks/use-organization-context';
import {
  createOperationLogger,
  logBrowserOperationFailure,
} from '../lib/browser-operation-logging';
import type { useAuth } from './auth-provider';
import {
  getEffectiveAccessInvalidationGeneration,
  getEffectiveAccessRevalidationGeneration,
  isEffectiveAccessSessionCheckPending,
} from './effective-access-invalidation';

export type { MePermissionsResponse };

const effectiveAccessLogger = createOperationLogger('effective-access-provider', 'debug');

const sortPermissionFields = (_key: string, value: unknown): unknown => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
  const fields = value as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(fields)
      .sort(compareUtf16CodeUnits)
      .map((key) => [key, fields[key]])
  );
};

const getPermissionContinuityKey = (
  payload: MePermissionsResponse,
  userId: string,
  organizationId: string | null
): string | null => {
  const revision = payload.permissionRevision;
  if (
    payload.subject?.actorUserId !== userId ||
    payload.subject.effectiveUserId !== userId ||
    payload.subject.isImpersonating !== false ||
    (payload.organizationId ?? null) !== organizationId ||
    !revision ||
    !Number.isSafeInteger(revision.instanceRevision) ||
    !Number.isSafeInteger(revision.userRevision) ||
    revision.instanceRevision < 0 ||
    revision.userRevision < 0 ||
    payload.permissions.some((permission) => typeof permission.resourceType !== 'string')
  ) {
    return null;
  }

  // Time-limited grants can change without a revision bump.
  const grants = payload.permissions
    .map((permission) => JSON.stringify(permission, sortPermissionFields))
    .sort(compareUtf16CodeUnits);
  return JSON.stringify([revision.instanceRevision, revision.userRevision, grants]);
};

const buildPermissionsPath = (instanceId: string, organizationId: string | null): string => {
  const searchParams = new URLSearchParams({ instanceId });
  if (organizationId) {
    searchParams.set('organizationId', organizationId);
  }
  return `/iam/me/permissions?${searchParams.toString()}`;
};

const isMePermissionsResponse = (value: unknown): value is MePermissionsResponse => {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<MePermissionsResponse>;
  return (
    typeof candidate.instanceId === 'string' &&
    Array.isArray(candidate.permissions) &&
    candidate.permissions.every(
      (permission) =>
        Boolean(permission) &&
        typeof permission === 'object' &&
        typeof permission.action === 'string'
    )
  );
};

const loadPermissionsWithRetry = async (
  instanceId: string,
  organizationId: string | null,
  signal: AbortSignal
): Promise<MePermissionsResponse | undefined> => {
  const request = async () => {
    const response = await fetchWithRequestTimeout(
      buildPermissionsPath(instanceId, organizationId),
      { signal },
      { timeoutMs: 10_000 }
    );
    if (!response.ok) {
      throw await readIamErrorResponse(response, { emitEffectiveAccessInvalidation: false });
    }
    return response;
  };

  let response: Response;
  try {
    response = await request();
  } catch (cause) {
    const status = asIamError(cause).status;
    if (signal.aborted || (status !== 429 && status < 500)) throw cause;
    await new Promise<void>((resolve) => globalThis.setTimeout(resolve, 500));
    if (signal.aborted) return;
    response = await request();
  }

  const payload: unknown = await response.json();
  if (!isMePermissionsResponse(payload) || payload.instanceId !== instanceId) {
    throw new IamHttpError({ status: 502, code: 'invalid_response', message: 'invalid_response' });
  }
  return payload;
};

export type ResolvedAccess = Readonly<{
  scopeKey: string;
  invalidationGeneration: number;
  revalidationGeneration: number;
  continuityKey: string | null;
}>;

type AccessLoadInput = Readonly<{
  readonly auth: ReturnType<typeof useAuth>;
  readonly organizationContext: ReturnType<typeof useOrganizationContext>;
  readonly invalidationGeneration: number;
  readonly revalidationGeneration: number;
  readonly sessionCheckPending: boolean;
  readonly currentScopeKey: string;
  readonly canRevalidateInBackground: boolean;
  readonly assignedModulesKey: string;
  readonly platformRolesKey: string;
  readonly generationRef: React.MutableRefObject<number>;
  readonly resolvedAccessRef: React.MutableRefObject<ResolvedAccess | null>;
  readonly setSnapshot: React.Dispatch<React.SetStateAction<EffectiveAccessSnapshot>>;
  readonly setCompletedRevalidation: React.Dispatch<React.SetStateAction<number | null>>;
}>;

export function hasStableAccessContext(
  auth: AccessLoadInput['auth'],
  organizationContext: AccessLoadInput['organizationContext'],
  sessionCheckPending: boolean
): boolean {
  return (
    !auth.isLoading &&
    (!auth.isRecoveringSession || sessionCheckPending) &&
    !auth.error &&
    !organizationContext.isLoading &&
    !organizationContext.isUpdating &&
    !organizationContext.error
  );
}

function readPreviousContinuity(input: AccessLoadInput): string | null {
  const { auth, organizationContext, resolvedAccessRef } = input;
  const previous = resolvedAccessRef.current;
  return input.canRevalidateInBackground &&
    auth.hasResolvedSession &&
    hasStableAccessContext(auth, organizationContext, input.sessionCheckPending) &&
    previous?.scopeKey === input.currentScopeKey &&
    previous.invalidationGeneration === input.invalidationGeneration &&
    (input.sessionCheckPending || previous.revalidationGeneration !== input.revalidationGeneration)
    ? previous.continuityKey
    : null;
}

function shouldWaitForSession({ auth, sessionCheckPending }: AccessLoadInput): boolean {
  return sessionCheckPending || !auth.hasResolvedSession || auth.isRecoveringSession;
}

function isStaleAccessRequest(input: AccessLoadInput, generation: number, signal: AbortSignal) {
  return (
    signal.aborted ||
    isEffectiveAccessSessionCheckPending() ||
    input.generationRef.current !== generation ||
    getEffectiveAccessInvalidationGeneration() !== input.invalidationGeneration ||
    getEffectiveAccessRevalidationGeneration() !== input.revalidationGeneration
  );
}

export const useLoadEffectiveAccessSnapshot = (input: AccessLoadInput): void => {
  const {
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
  } = input;

  React.useEffect(() => {
    const previousPermissions = readPreviousContinuity(input);
    if (sessionCheckPending && previousPermissions !== null) return;
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    if (previousPermissions === null) resolvedAccessRef.current = null;
    const resolveAccess = (continuityKey: string | null) => {
      resolvedAccessRef.current = {
        scopeKey: currentScopeKey,
        invalidationGeneration,
        revalidationGeneration,
        continuityKey,
      };
      setCompletedRevalidation(revalidationGeneration);
    };

    if (shouldWaitForSession(input)) {
      setSnapshot({
        status: auth.isLoading || sessionCheckPending ? 'loading' : 'unresolved',
        scope: { kind: 'platform', authGeneration: generation },
        generation,
      });
      return;
    }

    if (!auth.user) {
      setSnapshot({
        status: 'unresolved',
        scope: { kind: 'platform', authGeneration: generation },
        generation,
      });
      return;
    }

    if (!auth.user.instanceId) {
      resolveAccess(canRevalidateInBackground ? 'platform-roles' : null);
      if (previousPermissions !== null) return;
      setSnapshot({
        status: 'ready',
        scope: { kind: 'platform', authGeneration: generation },
        generation,
        platformRoles: auth.user.roles,
      });
      return;
    }

    const instanceId = auth.user.instanceId;
    const organizationId = organizationContext.context?.activeOrganizationId ?? null;
    const scope = {
      kind: 'tenant' as const,
      authGeneration: generation,
      instanceId,
      organizationId,
      moduleAssignmentGeneration: generation,
    };

    if (organizationContext.isLoading) {
      setSnapshot({ status: 'loading', scope, generation });
      return;
    }
    if (organizationContext.error) {
      setSnapshot({
        status: 'error',
        scope,
        generation,
        errorCode: organizationContext.error.code,
      });
      return;
    }

    const abortController = new AbortController();
    if (previousPermissions === null) setSnapshot({ status: 'loading', scope, generation });
    const superseded = () => isStaleAccessRequest(input, generation, abortController.signal);
    const userId = auth.user.id;

    void loadPermissionsWithRetry(instanceId, organizationId, abortController.signal)
      .then((payload) => {
        if (!payload || superseded()) return;
        const nextPermissions = canRevalidateInBackground
          ? getPermissionContinuityKey(payload, userId, organizationId)
          : null;
        if (previousPermissions !== null && previousPermissions === nextPermissions) {
          resolveAccess(nextPermissions);
          return;
        }
        if (previousPermissions !== null) {
          // Commit the access boundary before republishing rights with the same action names.
          resolvedAccessRef.current = null;
          flushSync(() => {
            invalidateSessionAccessSnapshot();
            setSnapshot({ status: 'loading', scope, generation });
          });
          if (superseded()) return;
        }
        resolveAccess(nextPermissions);
        setSnapshot({
          status: 'ready',
          scope,
          generation,
          assignedModules: auth.user?.assignedModules ?? [],
          permissions: payload.permissions,
          ...(payload.snapshotVersion ? { snapshotVersion: payload.snapshotVersion } : {}),
        });
      })
      .catch((cause: unknown) => {
        if (superseded()) return;
        const error = asIamError(cause);
        resolveAccess(null);
        setSnapshot({ status: 'error', scope, generation, errorCode: error.code });
        logBrowserOperationFailure(effectiveAccessLogger, 'effective_access_load_failed', error, {
          operation: 'load_effective_access',
          instance_id: instanceId,
        });
      });

    return () => abortController.abort();
  }, [
    assignedModulesKey,
    auth.error,
    auth.hasResolvedSession,
    auth.isLoading,
    auth.isRecoveringSession,
    auth.user?.id,
    auth.user?.instanceId,
    canRevalidateInBackground,
    invalidationGeneration,
    revalidationGeneration,
    sessionCheckPending,
    currentScopeKey,
    organizationContext.context?.activeOrganizationId,
    organizationContext.error,
    organizationContext.isLoading,
    organizationContext.isUpdating,
    platformRolesKey,
  ]);
};
