import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  beginSessionAccessRevalidation,
  publishSessionAccessSnapshot,
  readSessionAccessSnapshot,
  resetSessionAccessSnapshot,
} from '@sva/plugin-sdk';

type RouterWithAuthContext = {
  options: {
    context: {
      auth: {
        getUser: () => Promise<unknown>;
      };
    };
  };
};

const readRouteGuardGetUser = (router: unknown) => {
  return (router as RouterWithAuthContext).options.context.auth.getUser;
};

let cookieState = '';

const routerMocks = vi.hoisted(() => {
  const createRouterSpy = vi.fn((options: Record<string, unknown>) => ({
    __router: true,
    options,
  }));
  const executionMode = {
    current: 'client' as 'client' | 'server',
  };
  const fetchWithRequestTimeoutSpy = vi.fn();
  const dispatchAuthRouteRequestSpy = vi.fn();
  const getRequestSpy = vi.fn(() => new Request('https://studio.example.org/admin/users'));
  const rootRoute = {
    options: {},
    addChildren: vi.fn((children: unknown[]) => ({ kind: 'route-tree', children })),
  };
  const createRootRouteSpy = vi.fn(() => ({
    addChildren: vi.fn((children: unknown[]) => ({ kind: 'route-tree', children })),
  }));
  const routeFactorySpy = vi.fn(() => ({ id: 'materialized-route' }));
  const getClientRouteFactoriesSpy = vi.fn(() => [routeFactorySpy]);
  const getServerRouteFactoriesSpy = vi.fn<(options: Record<string, unknown>) => unknown[]>(
    () => [routeFactorySpy]
  );
  const parseRuntimeProfile = vi.fn((value: unknown) => (typeof value === 'string' ? value : null));
  const isMockAuthRuntimeProfile = vi.fn((value: unknown) => value === 'mock-profile');
  const resolveAuthConfigForRequest = vi.fn(
    async (): Promise<{ kind: 'platform' | 'instance' }> => ({ kind: 'platform' })
  );
  const warnSpy = vi.fn();
  const createSdkLoggerSpy = vi.fn(() => ({ warn: warnSpy }));

  return {
    createRouterSpy,
    createRootRouteSpy,
    executionMode,
    fetchWithRequestTimeoutSpy,
    dispatchAuthRouteRequestSpy,
    getClientRouteFactoriesSpy,
    getRequestSpy,
    getServerRouteFactoriesSpy,
    isMockAuthRuntimeProfile,
    parseRuntimeProfile,
    rootRoute,
    routeFactorySpy,
    resolveAuthConfigForRequest,
    warnSpy,
    createSdkLoggerSpy,
  };
});

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createRouter: routerMocks.createRouterSpy,
}));

vi.mock('@tanstack/react-start', () => ({
  createIsomorphicFn: () => {
    let serverImpl: (() => unknown) | undefined;
    let clientImpl: (() => unknown) | undefined;

    const runner = (() => {
      if (routerMocks.executionMode.current === 'server') {
        return serverImpl?.();
      }

      return clientImpl?.();
    }) as {
      (): unknown;
      server: (fn: () => unknown) => typeof runner;
      client: (fn: () => unknown) => typeof runner;
    };

    runner.server = (fn) => {
      serverImpl = fn;
      return runner;
    };

    runner.client = (fn) => {
      clientImpl = fn;
      return runner;
    };

    return runner;
  },
}));

vi.mock('@sva/routing', () => ({
  getClientRouteFactories: routerMocks.getClientRouteFactoriesSpy,
}));

vi.mock('@sva/routing/server', () => ({
  dispatchAuthRouteRequest: routerMocks.dispatchAuthRouteRequestSpy,
  getServerRouteFactories: routerMocks.getServerRouteFactoriesSpy,
}));

vi.mock('@sva/auth-runtime/server', () => ({
  resolveAuthConfigForRequest: routerMocks.resolveAuthConfigForRequest,
}));

vi.mock('@sva/server-runtime', () => ({
  createSdkLogger: routerMocks.createSdkLoggerSpy,
  getWorkspaceContext: () => ({ requestId: 'req-route-scope' }),
}));

vi.mock('@sva/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/core')>()),
  isMockAuthRuntimeProfile: routerMocks.isMockAuthRuntimeProfile,
  parseRuntimeProfile: routerMocks.parseRuntimeProfile,
}));

vi.mock('./lib/iam-api', () => ({
  fetchWithRequestTimeout: routerMocks.fetchWithRequestTimeoutSpy,
}));

vi.mock('./routing/app-route-bindings', () => ({
  appRouteBindings: {
    home: () => null,
  },
  studioRoutePlugins: [{ id: 'plugin-a' }],
}));

vi.mock('./lib/plugins', () => ({
  studioPlugins: [{ id: 'plugin-a' }],
  studioAdminResources: [
    {
      resourceId: 'content',
      basePath: 'content',
      titleKey: 'content.page.title',
      guard: 'content',
      views: {
        list: { bindingKey: 'content' },
        create: { bindingKey: 'contentCreate' },
        detail: { bindingKey: 'contentDetail' },
      },
    },
  ],
}));

vi.mock('./routes/__root', () => ({
  rootRoute: routerMocks.rootRoute,
  createAppRootRoute: routerMocks.createRootRouteSpy,
  resolveServerStudioUiPatterns: () => false,
}));

vi.mock('@tanstack/react-start/server', () => ({
  getRequest: routerMocks.getRequestSpy,
  setResponseHeader: vi.fn(),
  getResponseHeader: vi.fn(),
}));

describe('router runtime helpers', () => {
  it('uses a fresh SSR nonce and a hash for the fixed theme script in a report-only policy', async () => {
    routerMocks.executionMode.current = 'server';
    const { getRouter } = await import('./router');
    const { setResponseHeader } = await import('@tanstack/react-start/server');
    const first = await getRouter();
    const second = await getRouter();
    const firstNonce = first.options.ssr?.nonce;
    expect(firstNonce).toMatch(/^[A-Za-z0-9+/]{32}$/);
    expect(second.options.ssr?.nonce).not.toBe(firstNonce);
    expect(setResponseHeader).toHaveBeenCalledWith(
      'Content-Security-Policy-Report-Only',
      expect.stringContaining(`'nonce-${firstNonce}'`)
    );
    const policy = vi.mocked(setResponseHeader).mock.calls.at(-1)?.[1];
    expect(policy).toContain("'sha256-");
    expect(policy).not.toContain('unsafe-inline');
    expect(policy).not.toContain('unsafe-eval');
  });

  beforeEach(() => {
    vi.unstubAllEnvs();
    resetSessionAccessSnapshot();
    cookieState = '';
    routerMocks.executionMode.current = 'client';
    routerMocks.createRouterSpy.mockClear();
    routerMocks.createRootRouteSpy.mockClear();
    routerMocks.fetchWithRequestTimeoutSpy.mockReset();
    routerMocks.dispatchAuthRouteRequestSpy.mockReset();
    routerMocks.getClientRouteFactoriesSpy.mockClear();
    routerMocks.getRequestSpy.mockClear();
    routerMocks.getRequestSpy.mockReturnValue(
      new Request('https://studio.example.org/admin/users')
    );
    routerMocks.getServerRouteFactoriesSpy.mockClear();
    routerMocks.routeFactorySpy.mockClear();
    routerMocks.resolveAuthConfigForRequest.mockClear();
    routerMocks.resolveAuthConfigForRequest.mockResolvedValue({ kind: 'platform' });
    routerMocks.warnSpy.mockClear();
    routerMocks.rootRoute.addChildren.mockClear();
    routerMocks.parseRuntimeProfile.mockClear();
    routerMocks.isMockAuthRuntimeProfile.mockClear();
    delete (window as typeof window & { __SVA_PLAYWRIGHT_ROUTER__?: unknown })
      .__SVA_PLAYWRIGHT_ROUTER__;
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get: () => cookieState,
      set: (value: string) => {
        cookieState = value;
      },
    });
    document.head.querySelector('meta[name="sva-plugin-route-scope"]')?.remove();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    resetSessionAccessSnapshot();
  });

  it('isolates platform and tenant route trees across server requests', async () => {
    routerMocks.executionMode.current = 'server';
    const { getRouter } = await import('./router');
    await getRouter();
    routerMocks.resolveAuthConfigForRequest.mockResolvedValueOnce({ kind: 'instance' });
    await getRouter();

    expect(
      routerMocks.getServerRouteFactoriesSpy.mock.calls.map(
        ([options]) => (options as { pluginScope: string }).pluginScope
      )
    ).toEqual(['platform', 'tenant']);
    const [platformRoot, tenantRoot] = routerMocks.createRootRouteSpy.mock.results.map(
      (result) => result.value
    );
    expect(platformRoot).toBeDefined();
    expect(tenantRoot).toBeDefined();
    expect(platformRoot).not.toBe(tenantRoot);
    expect(routerMocks.routeFactorySpy).toHaveBeenNthCalledWith(1, platformRoot);
    expect(routerMocks.routeFactorySpy).toHaveBeenNthCalledWith(2, tenantRoot);
    expect(routerMocks.rootRoute.addChildren).not.toHaveBeenCalled();
  });

  it('returns the canonical tenant-admin mock-auth user', async () => {
    const { createMockRouteGuardUser } = await import('./router');

    expect(createMockRouteGuardUser()).toEqual({
      instanceId: 'de-musterhausen',
      assignedModules: [
        'categories',
        'cockpit-cards',
        'events',
        'media',
        'news',
        'search',
        'application-workspace',
        'poi',
        'waste-management',
      ],
      roles: ['system_admin'],
      permissionActions: [
        'iam.user.read',
        'iam.user.write',
        'iam.invitationTemplate.manage',
        'iam.role.read',
        'iam.role.write',
        'iam.org.read',
        'iam.org.write',
        'iam.legalText.read',
        'iam.legalText.write',
        'iam.governance.read',
        'iam.governance.write',
        'iam.governance.export',
        'iam.dsr.read',
        'iam.dsr.write',
        'iam.dsr.export',
        'iam.deletionRules.read',
        'iam.deletionRules.write',
        'iam.monitoring.read',
        'iam.monitoring.write',
        'experimental.read',
        'app.read',
        'cockpit.read',
        'content.read',
        'content.create',
        'content.updateMetadata',
        'content.updatePayload',
        'content.changeStatus',
        'content.publish',
        'content.archive',
        'content.restore',
        'content.readHistory',
        'content.manageRevisions',
        'content.delete',
        'media.read',
        'media.create',
        'media.update',
        'media.reference.manage',
        'media.delete',
        'media.deliver.protected',
        'categories.read',
        'categories.create',
        'categories.update',
        'categories.delete',
        'cockpit-cards.read',
        'cockpit-cards.create',
        'cockpit-cards.update',
        'cockpit-cards.delete',
        'news.read',
        'search.read',
        'application-workspace.settings.read',
        'application-workspace.settings.update',
        'app-general.appConfiguration.read',
        'app-general.appConfiguration.update',
        'weather.appConfiguration.read',
        'weather.appConfiguration.update',
        'poi.appConfiguration.read',
        'poi.appConfiguration.update',
        'events.appConfiguration.read',
        'events.appConfiguration.update',
        'vouchers.appConfiguration.read',
        'vouchers.appConfiguration.update',
        'news.appConfiguration.read',
        'news.appConfiguration.update',
        'events.read',
        'poi.read',
        'waste-management.read',
        'waste-management.master-data.manage',
        'waste-management.tours.manage',
        'waste-management.scheduling.manage',
        'waste-management.import.execute',
        'waste-management.export.execute',
        'waste-management.seed.execute',
        'waste-management.reset.execute',
        'waste-management.settings.manage',
        'integration.manage',
        'feature.toggle',
      ],
    });
  });

  it('requires an active dev session and otherwise uses only explicit mock runtime profiles', async () => {
    const { isMockAuthEnabled } = await import('./router');

    vi.stubEnv('VITE_SVA_DEV_AUTH', 'true');
    expect(await isMockAuthEnabled()).toBe(false);

    vi.stubEnv('VITE_SVA_DEV_AUTH', 'false');
    vi.stubEnv('VITE_MOCK_AUTH', 'true');
    expect(await isMockAuthEnabled()).toBe(false);

    vi.stubEnv('VITE_MOCK_AUTH', 'false');
    vi.stubEnv('VITE_SVA_RUNTIME_PROFILE', 'mock-profile');
    expect(await isMockAuthEnabled()).toBe(true);
    expect(routerMocks.parseRuntimeProfile).toHaveBeenCalledWith('mock-profile');
    expect(routerMocks.isMockAuthRuntimeProfile).toHaveBeenCalledWith('mock-profile');

    vi.stubEnv('VITE_SVA_RUNTIME_PROFILE', 'default-profile');
    expect(await isMockAuthEnabled()).toBe(false);
  });

  it('builds the runtime router from routing factories and exposes the Playwright hook only for Playwright runs', async () => {
    vi.stubEnv('VITE_PLAYWRIGHT_TEST', 'true');
    const { getRouter } = await import('./router');

    const router = await getRouter();

    expect(routerMocks.getClientRouteFactoriesSpy).toHaveBeenCalledWith({
      adminResources: [
        {
          resourceId: 'content',
          basePath: 'content',
          titleKey: 'content.page.title',
          guard: 'content',
          views: {
            list: { bindingKey: 'content' },
            create: { bindingKey: 'contentCreate' },
            detail: { bindingKey: 'contentDetail' },
          },
        },
      ],
      bindings: { home: expect.any(Function) },
      plugins: [{ id: 'plugin-a' }],
      pluginScope: 'platform',
    });
    const requestRootRoute = routerMocks.createRootRouteSpy.mock.results.at(-1)?.value;
    expect(routerMocks.routeFactorySpy).toHaveBeenCalledWith(requestRootRoute);
    expect(requestRootRoute.addChildren).toHaveBeenCalledWith([{ id: 'materialized-route' }]);
    expect(routerMocks.createRouterSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        routeTree: { kind: 'route-tree', children: [{ id: 'materialized-route' }] },
        scrollRestoration: true,
        defaultPreloadStaleTime: 0,
        context: {
          auth: {
            getUser: expect.any(Function),
          },
        },
      })
    );
    expect(
      (window as typeof window & { __SVA_PLAYWRIGHT_ROUTER__?: unknown }).__SVA_PLAYWRIGHT_ROUTER__
    ).toBe(router);
  });

  it('does not expose the Playwright hook outside Playwright runs', async () => {
    vi.stubEnv('VITE_PLAYWRIGHT_TEST', 'false');
    const { getRouter } = await import('./router');

    await getRouter();

    expect(
      (window as typeof window & { __SVA_PLAYWRIGHT_ROUTER__?: unknown }).__SVA_PLAYWRIGHT_ROUTER__
    ).toBeUndefined();
  });

  it('resolves route-guard users on the client from /auth/me and handles non-ok and failure cases', async () => {
    const { getRouter } = await import('./router');

    const router = await getRouter();
    const getUser = readRouteGuardGetUser(router);

    routerMocks.fetchWithRequestTimeoutSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: {
            roles: ['editor', 7, 'system_admin'],
            permissionActions: ['news.read', 42, 'events.read'],
            assignedModules: ['media', 7, 'news'],
          },
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      )
    );
    expect(await getUser()).toEqual({
      roles: ['editor', 'system_admin'],
      permissionActions: [],
      permissionStatus: 'degraded',
      assignedModules: ['media', 'news'],
    });
    expect(routerMocks.fetchWithRequestTimeoutSpy).toHaveBeenCalledWith(
      'http://localhost:3000/auth/me',
      undefined,
      { timeoutMs: 5_000 }
    );

    routerMocks.fetchWithRequestTimeoutSpy.mockResolvedValueOnce(
      new Response(null, { status: 401 })
    );
    expect(await getUser()).toBeNull();

    routerMocks.fetchWithRequestTimeoutSpy.mockRejectedValueOnce(new Error('timeout'));
    expect(await getUser()).toBeNull();
  });

  it('loads active-organization permissions for client route guards', async () => {
    const { getRouter } = await import('./router');
    const getUser = readRouteGuardGetUser(await getRouter());

    routerMocks.fetchWithRequestTimeoutSpy
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              instanceId: 'instance-1',
              roles: ['editor'],
              permissionActions: ['legacy.must-not-authorize'],
              assignedModules: ['news'],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { activeOrganizationId: 'org-1' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ instanceId: 'instance-1', permissions: [{ action: 'news.read' }] }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      );

    await expect(getUser()).resolves.toEqual({
      instanceId: 'instance-1',
      roles: ['editor'],
      permissionActions: ['news.read'],
      permissionStatus: 'ok',
      assignedModules: ['news'],
    });
    expect(routerMocks.fetchWithRequestTimeoutSpy).toHaveBeenNthCalledWith(
      3,
      'http://localhost:3000/api/v1/iam/me/context',
      { credentials: 'include' },
      { timeoutMs: 5_000 }
    );
    expect(routerMocks.fetchWithRequestTimeoutSpy).toHaveBeenNthCalledWith(
      4,
      'http://localhost:3000/iam/me/permissions?instanceId=instance-1&organizationId=org-1',
      { credentials: 'include' },
      { timeoutMs: 5_000 }
    );
  });

  it.each([false, true])(
    'uses only verified shared access for client route guards (revalidating: %s)',
    async (revalidating) => {
      publishSessionAccessSnapshot({
        isResolved: true,
        subjectId: 'user-1',
        instanceId: 'instance-1',
        organizationId: 'org-1',
        permissionActions: ['news.read'],
        assignedModules: ['news'],
        roles: ['editor'],
      });
      expect(readSessionAccessSnapshot()).toMatchObject({
        subjectId: 'user-1',
        instanceId: 'instance-1',
        organizationId: 'org-1',
        isResolved: true,
      });
      const { getRouter } = await import('./router');
      const getUser = readRouteGuardGetUser(await getRouter());
      if (revalidating) beginSessionAccessRevalidation();
      routerMocks.fetchWithRequestTimeoutSpy
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              user: { id: 'user-1', instanceId: 'instance-1', roles: ['editor'] },
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ data: { activeOrganizationId: 'org-1' } }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        );

      const scopedPermissionsUrl =
        'http://localhost:3000/iam/me/permissions?instanceId=instance-1&organizationId=org-1';
      if (revalidating) {
        routerMocks.fetchWithRequestTimeoutSpy.mockResolvedValueOnce(
          new Response(JSON.stringify({ instanceId: 'instance-1', permissions: [] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        );
      }

      await expect(getUser()).resolves.toEqual({
        id: 'user-1',
        instanceId: 'instance-1',
        roles: ['editor'],
        permissionActions: revalidating ? [] : ['news.read'],
        permissionStatus: 'ok',
        assignedModules: revalidating ? [] : ['news'],
      });
      expect(routerMocks.fetchWithRequestTimeoutSpy.mock.calls.map(([input]) => input)).toEqual([
        'http://localhost:3000/auth/me',
        'http://localhost:3000/auth/me',
        'http://localhost:3000/api/v1/iam/me/context',
        ...(revalidating ? [scopedPermissionsUrl] : []),
      ]);
    }
  );

  it('keeps authenticated client route guards degraded when scoped access loading throws', async () => {
    const { getRouter } = await import('./router');
    const getUser = readRouteGuardGetUser(await getRouter());

    routerMocks.fetchWithRequestTimeoutSpy
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              instanceId: 'instance-1',
              roles: ['editor'],
              permissionActions: ['legacy.must-not-authorize'],
              assignedModules: ['news'],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      )
      .mockRejectedValueOnce(new Error('context timeout'));

    await expect(getUser()).resolves.toEqual({
      instanceId: 'instance-1',
      roles: ['editor'],
      permissionActions: [],
      permissionStatus: 'degraded',
      assignedModules: ['news'],
    });
  });

  it('does not bypass auth-me when dev auth is only available but no dev auth cookie exists', async () => {
    const { getRouter } = await import('./router');

    vi.stubEnv('VITE_SVA_DEV_AUTH', 'true');

    const router = await getRouter();
    const getUser = readRouteGuardGetUser(router);

    routerMocks.fetchWithRequestTimeoutSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: {
            roles: ['editor'],
            permissionActions: ['news.read'],
            assignedModules: ['news'],
          },
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      )
    );

    expect(await getUser()).toEqual({
      roles: ['editor'],
      permissionActions: [],
      permissionStatus: 'degraded',
      assignedModules: ['news'],
    });
    expect(routerMocks.fetchWithRequestTimeoutSpy).toHaveBeenCalledWith(
      'http://localhost:3000/auth/me',
      undefined,
      { timeoutMs: 5_000 }
    );
  });

  it('resolves route-guard users on the server and falls back to null on failures', async () => {
    const { getRouter } = await import('./router');

    const router = await getRouter();
    const getUser = readRouteGuardGetUser(router);

    routerMocks.executionMode.current = 'server';
    routerMocks.fetchWithRequestTimeoutSpy
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              instanceId: 'instance-1',
              roles: ['app_manager', 'editor'],
              permissionActions: ['legacy.must-not-authorize'],
              assignedModules: ['media'],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { activeOrganizationId: 'org-1' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ instanceId: 'instance-1', permissions: [{ action: 'news.read' }] }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
      );
    expect(await getUser()).toEqual({
      instanceId: 'instance-1',
      roles: ['app_manager', 'editor'],
      permissionActions: ['news.read'],
      permissionStatus: 'ok',
      assignedModules: ['media'],
    });
    expect(routerMocks.getRequestSpy).toHaveBeenCalled();
    expect(routerMocks.fetchWithRequestTimeoutSpy).toHaveBeenCalledWith(
      'https://studio.example.org/auth/me',
      undefined,
      { timeoutMs: 5_000 }
    );

    routerMocks.fetchWithRequestTimeoutSpy.mockResolvedValueOnce(
      new Response(null, { status: 401 })
    );
    expect(await getUser()).toBeNull();

    routerMocks.fetchWithRequestTimeoutSpy.mockRejectedValueOnce(new Error('auth failed'));
    expect(await getUser()).toBeNull();
  });

  it.each([
    { dev: true, host: 'de-studio-sandbox.studio.localhost:3000', target: 'dispatch' },
    {
      dev: false,
      host: 'de-studio-sandbox.studio.localhost:3000',
      target: 'de-studio-sandbox.studio.localhost:3000',
    },
    { dev: true, host: 'tenant.example.org', target: 'tenant.example.org' },
    { dev: true, host: 'tenant.localhost.example.org', target: 'tenant.localhost.example.org' },
  ])(
    'preserves tenant session context for SSR on $host (development=$dev)',
    async ({ dev, host, target }) => {
      vi.stubEnv('DEV', dev);
      // Happy DOM entfernt Cookie-Header aus Request; der serverseitige Request behält sie.
      const BrowserRequest = Request;
      vi.stubGlobal(
        'Request',
        class extends BrowserRequest {
          constructor(input: RequestInfo | URL, init?: RequestInit) {
            super(input, init);
            Object.defineProperty(this, 'headers', { value: new Headers(init?.headers) });
          }
        }
      );

      routerMocks.executionMode.current = 'server';
      routerMocks.getRequestSpy.mockReturnValue({
        url: `http://${host}/admin/vouchers/850`,
        headers: new Headers({ cookie: 'session=test-session' }),
      } as Request);
      const { getRouter } = await import('./router');
      const getUser = readRouteGuardGetUser(await getRouter());
      const responseForUrl = async (url: string) => {
        if (url.endsWith('/auth/me'))
          return new Response(
            JSON.stringify({
              user: {
                instanceId: 'de-studio-sandbox',
                roles: ['voucher_editor_local'],
              },
            })
          );
        if (url.endsWith('/api/v1/iam/me/context'))
          return new Response(JSON.stringify({ data: {} }));
        return new Response(JSON.stringify({ permissions: [{ action: 'vouchers.read' }] }));
      };
      routerMocks.fetchWithRequestTimeoutSpy.mockImplementation(responseForUrl);
      routerMocks.dispatchAuthRouteRequestSpy.mockImplementation((request: Request) =>
        responseForUrl(request.url)
      );

      await expect(getUser()).resolves.toMatchObject({
        permissionActions: ['vouchers.read'],
        permissionStatus: 'ok',
      });
      const paths = [
        '/auth/me',
        '/api/v1/iam/me/context',
        '/iam/me/permissions?instanceId=de-studio-sandbox',
      ];
      if (target === 'dispatch') {
        expect(routerMocks.fetchWithRequestTimeoutSpy).not.toHaveBeenCalled();
        expect(routerMocks.dispatchAuthRouteRequestSpy).toHaveBeenCalledTimes(3);
        for (const [index, path] of paths.entries()) {
          const request = routerMocks.dispatchAuthRouteRequestSpy.mock.calls[index]?.[0] as Request;
          expect(request.url).toBe(`http://${host}${path}`);
          expect(request.headers.get('cookie')).toBe('session=test-session');
        }
        routerMocks.dispatchAuthRouteRequestSpy.mockResolvedValueOnce(
          new Response(null, { status: 401 })
        );
        await expect(getUser()).resolves.toBeNull();
        routerMocks.dispatchAuthRouteRequestSpy.mockResolvedValueOnce(null);
        await expect(getUser()).resolves.toBeNull();
        routerMocks.dispatchAuthRouteRequestSpy.mockRejectedValueOnce(
          new Error('auth unavailable')
        );
        await expect(getUser()).resolves.toBeNull();
      } else {
        expect(routerMocks.dispatchAuthRouteRequestSpy).not.toHaveBeenCalled();
        for (const path of paths) {
          expect(routerMocks.fetchWithRequestTimeoutSpy).toHaveBeenCalledWith(
            `http://${target}${path}`,
            { headers: { cookie: 'session=test-session' } },
            { timeoutMs: 5_000 }
          );
        }
      }
    }
  );

  it('builds the runtime router from server route factories when executed on the server', async () => {
    const { getRouter } = await import('./router');

    routerMocks.executionMode.current = 'server';

    const router = await getRouter();

    expect(routerMocks.getServerRouteFactoriesSpy).toHaveBeenCalledWith({
      adminResources: [
        {
          resourceId: 'content',
          basePath: 'content',
          titleKey: 'content.page.title',
          guard: 'content',
          views: {
            list: { bindingKey: 'content' },
            create: { bindingKey: 'contentCreate' },
            detail: { bindingKey: 'contentDetail' },
          },
        },
      ],
      bindings: { home: expect.any(Function) },
      plugins: [{ id: 'plugin-a' }],
      pluginScope: 'platform',
    });
    expect(routerMocks.routeFactorySpy).toHaveBeenCalledWith(
      routerMocks.createRootRouteSpy.mock.results.at(-1)?.value
    );
    expect(router).toEqual(
      expect.objectContaining({
        __router: true,
      })
    );
  });

  it('materializes tenant routes for a server-readable dev-auth session', async () => {
    vi.stubEnv('VITE_SVA_DEV_AUTH', 'true');
    routerMocks.getRequestSpy.mockReturnValueOnce({
      url: 'https://studio.example.org/plugins/waste-management',
      headers: new Headers({ cookie: 'sva_dev_auth=1' }),
    } as Request);
    const { getRouter } = await import('./router');

    routerMocks.executionMode.current = 'server';
    await getRouter();

    expect(routerMocks.resolveAuthConfigForRequest).not.toHaveBeenCalled();
    expect(routerMocks.getServerRouteFactoriesSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ pluginScope: 'tenant' })
    );
  });

  it('materializes tenant routes for a client-readable dev-auth session', async () => {
    vi.stubEnv('VITE_SVA_DEV_AUTH', 'true');
    cookieState = 'sva_dev_auth=1';
    const { getRouter } = await import('./router');

    await getRouter();

    expect(routerMocks.fetchWithRequestTimeoutSpy).not.toHaveBeenCalled();
    expect(routerMocks.getClientRouteFactoriesSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ pluginScope: 'tenant' })
    );
  });

  it('uses the appropriate route scope for known tenant and invalid hosts', async () => {
    const { getRouter } = await import('./router');

    routerMocks.executionMode.current = 'server';
    const knownTenant = new Request('https://known.studio.example.org/');
    routerMocks.getRequestSpy.mockReturnValueOnce(knownTenant);
    routerMocks.resolveAuthConfigForRequest.mockResolvedValueOnce({ kind: 'instance' });

    await expect(getRouter()).resolves.toEqual(expect.objectContaining({ __router: true }));
    expect(routerMocks.resolveAuthConfigForRequest).toHaveBeenLastCalledWith(knownTenant);
    expect(routerMocks.getServerRouteFactoriesSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ pluginScope: 'tenant' })
    );

    routerMocks.resolveAuthConfigForRequest.mockRejectedValueOnce(
      Object.assign(new Error('invalid host'), {
        name: 'TenantAuthResolutionError',
        reason: 'tenant_host_invalid',
      })
    );

    await expect(getRouter()).resolves.toEqual(expect.objectContaining({ __router: true }));
    expect(routerMocks.getServerRouteFactoriesSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ pluginScope: 'platform' })
    );
  });

  it('returns a non-cacheable 404 when the registry has no tenant for the host', async () => {
    const { getRouter } = await import('./router');
    routerMocks.executionMode.current = 'server';
    routerMocks.getRequestSpy.mockReturnValueOnce(new Request('https://missing.studio.example.org/'));
    routerMocks.resolveAuthConfigForRequest.mockRejectedValueOnce(
      Object.assign(new Error('tenant not found'), {
        name: 'TenantAuthResolutionError',
        reason: 'tenant_not_found',
        host: 'missing.studio.example.org',
      })
    );

    const missingTenantResponse = await getRouter().catch((error: unknown) => error);
    expect(missingTenantResponse).toBeInstanceOf(Response);
    const response = missingTenantResponse as Response;
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBe('req-route-scope');
    expect(routerMocks.getServerRouteFactoriesSpy).not.toHaveBeenCalled();
    expect(routerMocks.warnSpy).toHaveBeenCalledExactlyOnceWith(
      'Tenant plugin route scope not found',
      {
        operation: 'resolve_server_plugin_route_scope',
        reason_code: 'tenant_not_found',
        tenant_host: 'missing.studio.example.org',
        http_status: 404,
      }
    );
  });

  it('preserves the registry connection failure for server-error handling', async () => {
    const { getRouter } = await import('./router');
    routerMocks.executionMode.current = 'server';
    const registryUnavailable = Object.assign(new Error('tenant database unavailable'), {
      name: 'TenantAuthResolutionError',
      reason: 'tenant_lookup_failed',
      statusCode: 503,
    });
    routerMocks.resolveAuthConfigForRequest.mockRejectedValueOnce(registryUnavailable);

    await expect(getRouter()).rejects.toBe(registryUnavailable);
    expect(routerMocks.getServerRouteFactoriesSpy).not.toHaveBeenCalled();
    expect(routerMocks.warnSpy).not.toHaveBeenCalled();
  });

  it('materializes only tenant plugin routes for a tenant session', async () => {
    routerMocks.fetchWithRequestTimeoutSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ user: { instanceId: 'instance-1', roles: ['editor'] } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    const { getRouter } = await import('./router');

    await getRouter();

    expect(routerMocks.getClientRouteFactoriesSpy).toHaveBeenCalledWith(
      expect.objectContaining({ pluginScope: 'tenant' })
    );
  });

  it('keeps the tenant plugin tree on an unauthenticated tenant host', async () => {
    routerMocks.fetchWithRequestTimeoutSpy.mockResolvedValueOnce(
      new Response(null, {
        status: 401,
        headers: { 'X-SVA-Plugin-Route-Scope': 'tenant' },
      })
    );
    const { getRouter } = await import('./router');

    await getRouter();

    expect(routerMocks.getClientRouteFactoriesSpy).toHaveBeenCalledWith(
      expect.objectContaining({ pluginScope: 'tenant' })
    );
  });

  it('keeps the server-declared tenant tree when auth me is temporarily unavailable', async () => {
    const scopeMeta = document.createElement('meta');
    scopeMeta.name = 'sva-plugin-route-scope';
    scopeMeta.content = 'tenant';
    document.head.append(scopeMeta);
    routerMocks.fetchWithRequestTimeoutSpy.mockRejectedValueOnce(new Error('network unavailable'));
    const { getRouter } = await import('./router');

    await getRouter();

    expect(routerMocks.getClientRouteFactoriesSpy).toHaveBeenCalledWith(
      expect.objectContaining({ pluginScope: 'tenant' })
    );
  });
});
