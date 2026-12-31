import { studioAdminResources } from './lib/plugins';
import { createRouter, lazyRouteComponent, type RootRoute } from '@tanstack/react-router';
import { createIsomorphicFn } from '@tanstack/react-start';
import { isMockAuthRuntimeProfile, parseRuntimeProfile } from '@sva/core';
import { PLUGIN_ROUTE_SCOPE_HEADER_NAME, readVerifiedSessionAccessSnapshot } from '@sva/plugin-sdk';
import type { AppRouteFactory, RouteGuardUser } from '@sva/routing';
import {
  createMockRouteGuardUser,
  hasActiveDevAuthSession,
  hasActiveDevAuthSessionCookie,
  isDevAuthAvailable,
} from './lib/dev-auth';
import { fetchWithRequestTimeout } from './lib/iam-api';
import { fetchAuthMeSingleFlight } from './lib/auth-me-singleflight';
import {
  readDocumentPluginRouteScope,
  readPluginRouteScope,
  type PluginRouteScope,
} from './lib/plugin-route-scope';
import { appRouteBindings, studioRoutePlugins } from '#studio-app-route-bindings';
import { createAppRootRoute, resolveServerStudioUiPatterns } from './routes/__root';
import { readDocumentStudioUiPatternsEnabled } from './lib/studio-runtime-config';
import { createThemeBootstrapScript } from './lib/theme';

const UiPatternsPage = lazyRouteComponent(
  () => import('./components/ui-patterns/page'),
  'UiPatternsPage'
);
const routeBindings = (showUiPatterns: boolean) =>
  showUiPatterns ? { ...appRouteBindings, uiPatterns: UiPatternsPage } : appRouteBindings;

const getRuntimeRouteFactories = createIsomorphicFn()
  .server(async () => {
    const [{ getRequest }, { resolveServerPluginRouteScope }, mod] = await Promise.all([
      import('@tanstack/react-start/server'),
      import('./lib/plugin-route-scope.server'),
      import('@sva/routing/server'),
    ]);
    const request = getRequest();
    const pluginScope = await resolveServerPluginRouteScope(request);
    return mod.getServerRouteFactories({
      bindings: routeBindings(resolveServerStudioUiPatterns()),
      adminResources: studioAdminResources,
      plugins: studioRoutePlugins,
      pluginScope,
    });
  })
  .client(async () => {
    const mod = await import('@sva/routing');
    let pluginScope: PluginRouteScope = readDocumentPluginRouteScope() ?? 'platform';
    if (isDevAuthAvailable() && hasActiveDevAuthSession()) {
      pluginScope = 'tenant';
    } else {
      try {
        const response = await fetchWithRequestTimeout(
          new URL('/auth/me', resolveBaseUrl()).toString(),
          { credentials: 'include' },
          { timeoutMs: 5_000 }
        );
        const declaredScope = readPluginRouteScope(
          response?.headers.get(PLUGIN_ROUTE_SCOPE_HEADER_NAME)
        );
        if (declaredScope) {
          pluginScope = declaredScope;
        } else {
          const user = response?.ok ? readRouteGuardUser(await response.json()) : null;
          pluginScope = user?.instanceId ? 'tenant' : 'platform';
        }
      } catch {
        // Der SSR-Scope bleibt erhalten, wenn die Session-Abfrage beim Hydrieren technisch ausfällt.
      }
    }
    return mod.getClientRouteFactories({
      bindings: routeBindings(readDocumentStudioUiPatternsEnabled()),
      adminResources: studioAdminResources,
      plugins: studioRoutePlugins,
      pluginScope,
    });
  });

export const resolveBaseUrl = () => {
  if (typeof globalThis.window !== 'undefined') {
    return globalThis.window.location.origin;
  }
  return process.env.SVA_PUBLIC_BASE_URL ?? 'http://localhost:3000';
};

export const isMockAuthEnabled = async () => {
  const runtimeProfile = parseRuntimeProfile(import.meta.env.VITE_SVA_RUNTIME_PROFILE);

  return (
    (isDevAuthAvailable() && hasActiveDevAuthSession()) ||
    (runtimeProfile !== null && isMockAuthRuntimeProfile(runtimeProfile))
  );
};

export { createMockRouteGuardUser } from './lib/dev-auth';

type RouteGuardUserPayload = {
  user?: {
    id?: unknown;
    instanceId?: unknown;
    roles?: unknown;
    permissionActions?: unknown;
    permissionStatus?: unknown;
    assignedModules?: unknown;
  };
};

const readRouteGuardPayloadUser = (payload: unknown): RouteGuardUserPayload['user'] => {
  if (typeof payload !== 'object' || payload === null || !('user' in payload)) {
    return undefined;
  }

  const { user } = payload as RouteGuardUserPayload;
  if (typeof user !== 'object' || user === null || Array.isArray(user)) {
    return undefined;
  }

  return user;
};

const readStringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((entry: unknown): entry is string => typeof entry === 'string')
    : [];

export const readRouteGuardUser = (payload: unknown): RouteGuardUser => {
  const user = readRouteGuardPayloadUser(payload);

  const id = typeof user?.id === 'string' ? user.id : undefined;
  const instanceId = typeof user?.instanceId === 'string' ? user.instanceId : undefined;
  const roles = readStringArray(user?.roles);
  const assignedModules = readStringArray(user?.assignedModules);

  return {
    ...(id ? { id } : {}),
    instanceId,
    roles,
    permissionActions: [],
    permissionStatus: 'degraded',
    assignedModules,
  };
};

export const parseRouteGuardUser = (payload: unknown): RouteGuardUser | null => {
  const user = readRouteGuardPayloadUser(payload);

  if (!user) {
    return null;
  }

  const hasRecognizedUserShape =
    typeof user.id === 'string' ||
    typeof user.instanceId === 'string' ||
    Array.isArray(user.roles) ||
    Array.isArray(user.permissionActions) ||
    Array.isArray(user.assignedModules) ||
    typeof user.permissionStatus === 'string';

  return hasRecognizedUserShape ? readRouteGuardUser(payload) : null;
};

const readActiveOrganizationId = (payload: unknown): string | undefined => {
  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    return undefined;
  }
  const data = (payload as { data?: unknown }).data;
  if (!data || typeof data !== 'object' || !('activeOrganizationId' in data)) {
    return undefined;
  }
  const organizationId = (data as { activeOrganizationId?: unknown }).activeOrganizationId;
  return typeof organizationId === 'string' && organizationId.length > 0
    ? organizationId
    : undefined;
};

const readEffectivePermissionActions = (payload: unknown): readonly string[] | null => {
  if (!payload || typeof payload !== 'object' || !('permissions' in payload)) {
    return null;
  }
  const permissions = (payload as { permissions?: unknown }).permissions;
  if (!Array.isArray(permissions)) {
    return null;
  }
  const actions: string[] = [];
  for (const permission of permissions) {
    if (
      !permission ||
      typeof permission !== 'object' ||
      typeof (permission as { action?: unknown }).action !== 'string'
    ) {
      return null;
    }
    actions.push((permission as { action: string }).action);
  }
  return [...new Set(actions)].sort((left, right) => left.localeCompare(right));
};

const loadScopedRouteGuardUser = async (
  user: RouteGuardUser,
  url: string,
  init?: RequestInit,
  fetchRequest = fetchWithRequestTimeout,
  useSharedAccessSnapshot = false
): Promise<RouteGuardUser> => {
  if (!user.instanceId) {
    return { ...user, permissionActions: [], permissionStatus: 'degraded' };
  }

  try {
    const contextResponse = await fetchRequest(
      new URL('/api/v1/iam/me/context', url).toString(),
      init,
      { timeoutMs: 5_000 }
    );
    if (!contextResponse.ok) {
      return { ...user, permissionActions: [], permissionStatus: 'degraded' };
    }
    const activeOrganizationId = readActiveOrganizationId(await contextResponse.json());
    if (useSharedAccessSnapshot) {
      const sharedAccess = readVerifiedSessionAccessSnapshot();
      if (
        sharedAccess &&
        sharedAccess.subjectId === user.id &&
        sharedAccess.instanceId === user.instanceId &&
        sharedAccess.organizationId === (activeOrganizationId ?? null)
      ) {
        return {
          ...user,
          permissionActions: sharedAccess.permissionActions,
          assignedModules: sharedAccess.assignedModules,
          permissionStatus: 'ok',
        };
      }
    }
    const searchParams = new URLSearchParams({ instanceId: user.instanceId });
    if (activeOrganizationId) {
      searchParams.set('organizationId', activeOrganizationId);
    }
    const permissionsResponse = await fetchRequest(
      new URL(`/iam/me/permissions?${searchParams.toString()}`, url).toString(),
      init,
      { timeoutMs: 5_000 }
    );
    if (!permissionsResponse.ok) {
      return { ...user, permissionActions: [], permissionStatus: 'degraded' };
    }
    const permissionActions = readEffectivePermissionActions(await permissionsResponse.json());
    return permissionActions
      ? { ...user, permissionActions, permissionStatus: 'ok' }
      : { ...user, permissionActions: [], permissionStatus: 'degraded' };
  } catch {
    return { ...user, permissionActions: [], permissionStatus: 'degraded' };
  }
};

const loadRouteGuardUserFromAuthMe = async (
  url: string,
  init?: RequestInit,
  fetchRequest = fetchWithRequestTimeout
): Promise<RouteGuardUser | null> => {
  const response = await fetchRequest(url, init, { timeoutMs: 5_000 });

  if (!response.ok) {
    return null;
  }

  const user = parseRouteGuardUser(await response.json());
  return user ? loadScopedRouteGuardUser(user, url, init, fetchRequest) : null;
};

const getRouteGuardUser = createIsomorphicFn()
  .server(async (): Promise<RouteGuardUser | null> => {
    try {
      const { getRequest } = await import('@tanstack/react-start/server');

      const request = getRequest();
      const cookie = request.headers.get('cookie');
      if (isDevAuthAvailable() && hasActiveDevAuthSessionCookie(cookie)) {
        return createMockRouteGuardUser();
      }
      const authMeUrl = new URL('/auth/me', request.url).toString();

      const init = cookie ? { headers: { cookie } } : undefined;
      if (import.meta.env.DEV && new URL(authMeUrl).hostname.endsWith('.localhost')) {
        // Node löst lokale Tenant-Hosts nicht wie der Browser auf; dieselben Auth-Handler direkt prüfen.
        const { dispatchAuthRouteRequest } = await import('@sva/routing/server');
        return await loadRouteGuardUserFromAuthMe(authMeUrl, init, async (url, requestInit) => {
          const response = await dispatchAuthRouteRequest(new Request(url, requestInit));
          if (!response) throw new Error('Missing route-guard auth handler');
          return response;
        });
      }
      return await loadRouteGuardUserFromAuthMe(authMeUrl, init);
    } catch {
      return null;
    }
  })
  .client(async (): Promise<RouteGuardUser | null> => {
    if (isDevAuthAvailable() && hasActiveDevAuthSession()) {
      return createMockRouteGuardUser();
    }
    try {
      const result = await fetchAuthMeSingleFlight(() =>
        fetchWithRequestTimeout(new URL('/auth/me', resolveBaseUrl()).toString(), undefined, {
          timeoutMs: 5_000,
        })
      );
      if (!result.ok) return null;
      const user = parseRouteGuardUser(result.payload);
      return user
        ? await loadScopedRouteGuardUser(
            user,
            new URL('/auth/me', resolveBaseUrl()).toString(),
            { credentials: 'include' },
            fetchWithRequestTimeout,
            true
          )
        : null;
    } catch {
      return null;
    }
  });

type MaterializedRoutes<TFactories extends readonly AppRouteFactory[]> = {
  readonly [K in keyof TFactories]: ReturnType<TFactories[K]>;
};

export const createRuntimeRouteTree = <TFactories extends readonly AppRouteFactory[]>(
  runtimeRouteFactories: TFactories
) => {
  // SSR verwendet die Root-Identität als Cache-Schlüssel; jeder Aufruf benötigt einen eigenen Baum.
  const requestRootRoute = createAppRootRoute();
  const runtimeRoutes = runtimeRouteFactories.map((factory) =>
    factory(requestRootRoute as unknown as RootRoute)
  ) as MaterializedRoutes<TFactories>;
  return requestRootRoute.addChildren([...runtimeRoutes]);
};

const createSsrScriptPolicy = createIsomorphicFn()
  .server(async () => {
    const [{ randomBytes, createHash }, { setResponseHeader, getResponseHeader }] =
      await Promise.all([import('node:crypto'), import('@tanstack/react-start/server')]);
    const nonce = randomBytes(24).toString('base64');
    const themeHash = createHash('sha256').update(createThemeBootstrapScript()).digest('base64');
    if (
      !getResponseHeader('Content-Security-Policy') &&
      !getResponseHeader('Content-Security-Policy-Report-Only')
    ) {
      setResponseHeader(
        'Content-Security-Policy-Report-Only',
        `script-src 'self' 'nonce-${nonce}' 'sha256-${themeHash}'; object-src 'none'; base-uri 'self'`
      );
    }
    return nonce;
  })
  .client(() => undefined);

export const getRouter = async () => {
  const runtimeRouteFactories = await getRuntimeRouteFactories();
  const routeTree = createRuntimeRouteTree(runtimeRouteFactories);

  const nonce = await createSsrScriptPolicy();
  const router = createRouter({
    routeTree,
    ssr: { nonce },
    context: {
      auth: {
        getUser: getRouteGuardUser,
      },
    },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  if (typeof globalThis.window !== 'undefined' && import.meta.env.VITE_PLAYWRIGHT_TEST === 'true') {
    (
      globalThis.window as typeof globalThis.window & {
        __SVA_PLAYWRIGHT_ROUTER__?: typeof router;
      }
    ).__SVA_PLAYWRIGHT_ROUTER__ = router;
  }

  return router;
};
