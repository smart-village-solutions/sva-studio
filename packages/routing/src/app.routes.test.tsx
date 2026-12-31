import { beforeEach, describe, expect, it, vi } from 'vitest';

const guardSpies = vi.hoisted(() => ({
  changelog: vi.fn(async () => undefined),
  uiPatterns: vi.fn(async () => undefined),
  account: vi.fn(async () => undefined),
  accountPrivacy: vi.fn(async () => undefined),
  accountPrivacyDetail: vi.fn(async () => undefined),
  accountRules: vi.fn(async () => undefined),
  modules: vi.fn(async () => undefined),
  content: vi.fn(async () => undefined),
  contentCreate: vi.fn(async () => undefined),
  contentDetail: vi.fn(async () => undefined),
  media: vi.fn(async () => undefined),
  interfaces: vi.fn(async () => undefined),
  adminUsers: vi.fn(async () => undefined),
  adminUserCreate: vi.fn(async () => undefined),
  adminUserDetail: vi.fn(async () => undefined),
  adminUserInvitationTemplate: vi.fn(async () => undefined),
  adminOrganizations: vi.fn(async () => undefined),
  adminOrganizationCreate: vi.fn(async () => undefined),
  adminOrganizationDetail: vi.fn(async () => undefined),
  appTexts: vi.fn(async () => undefined),
  adminInstances: vi.fn(async () => undefined),
  adminTemplates: vi.fn(async () => undefined),
  adminRoles: vi.fn(async () => undefined),
  adminRoleDetail: vi.fn(async () => undefined),
  adminGroups: vi.fn(async () => undefined),
  adminGroupCreate: vi.fn(async () => undefined),
  adminGroupDetail: vi.fn(async () => undefined),
  adminLegalTexts: vi.fn(async () => undefined),
  adminLegalTextCreate: vi.fn(async () => undefined),
  adminLegalTextDetail: vi.fn(async () => undefined),
  adminIam: vi.fn(async () => undefined),
  monitoring: vi.fn(async () => undefined),
  monitoringJobs: vi.fn(async () => undefined),
  monitoringJobDetail: vi.fn(async () => undefined),
}));

const createAccountUiRouteGuardMock = vi.hoisted(() =>
  vi.fn(
    (guardKey: keyof typeof guardSpies, _diagnostics?: unknown, _route?: string) =>
      guardSpies[guardKey]
  )
);

const createRouteMock = vi.hoisted(() =>
  vi.fn((options: Record<string, unknown>) => ({
    options,
    useSearch: () =>
      typeof options.validateSearch === 'function'
        ? (options.validateSearch as (search: Record<string, unknown>) => unknown)({ tab: 'bogus' })
        : {},
  }))
);

const redirectMock = vi.hoisted(() =>
  vi.fn((options: Record<string, unknown>) => ({ ...options, __redirect: true }))
);

vi.mock('@tanstack/react-router', () => ({
  createRoute: createRouteMock,
  redirect: redirectMock,
}));

vi.mock('./account-ui.routes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./account-ui.routes')>();
  return {
    accountUiRouteGuards: guardSpies,
    createAccountUiRouteGuards: vi.fn(() => guardSpies),
    createAccountUiRouteGuard: (...args: Parameters<typeof actual.createAccountUiRouteGuard>) =>
      args[0] === 'appTexts'
        ? actual.createAccountUiRouteGuard(...args)
        : createAccountUiRouteGuardMock(...args),
  };
});

import {
  getClientRouteFactories,
  getPluginRouteFactories,
  mapPluginGuardToAccountGuard,
} from './app.routes';
import { getServerRouteFactories } from './app.routes.server';
import {
  assertPluginContentUiBindings,
  createUiRouteFactories,
  getAdminDetailRoutePath,
  mergePluginViewBindings,
} from './app.routes.shared';
import type { AppRouteBindings } from './app-route-bindings';
import {
  normalizeIamTab,
  normalizeOrganizationDetailTab,
  normalizeRoleDetailTab,
} from './route-search';

type RouteOptionsUnderTest = {
  path?: string;
  getParentRoute?: () => unknown;
  beforeLoad?: (options: unknown) => Promise<void> | void;
  validateSearch?: (search: Record<string, unknown>) => unknown;
  component?: () => unknown;
};

function expectDefined<T>(value: T | undefined): T {
  expect(value).toBeDefined();
  return value as T;
}

describe('mergePluginViewBindings', () => {
  it('rejects duplicate view names even when plugins contribute the same component', () => {
    const component = () => null;
    const plugins = ['plugin-a', 'plugin-b'].map((id) => ({
      id,
      displayName: id,
      viewBindings: [{ bindingKey: 'sharedEditor', component }],
    }));

    expect(() => mergePluginViewBindings(bindings, plugins)).toThrow(
      'plugin_view_binding_collision:sharedEditor'
    );
  });

  it('exposes contributed views to reflection and content validation without changing host bindings', () => {
    const component = () => null;
    const hostMarker = Symbol('host-marker');
    const hostBindings = { ...bindings, [hostMarker]: 'host-value' };
    const plugin = {
      id: 'plugin-a',
      displayName: 'Plugin A',
      viewBindings: [{ bindingKey: 'pluginAEditor', component }],
      adminResources: [{
        resourceId: 'plugin-a.entries',
        contentUi: { bindings: { detail: { bindingKey: 'pluginAEditor' } } },
      }],
    };
    const merged = mergePluginViewBindings(hostBindings, [plugin]);

    expect(Object.getOwnPropertyDescriptor(merged, 'pluginAEditor')).toEqual({
      configurable: true, enumerable: true, value: component, writable: false,
    });
    expect(Object.keys(merged)).toContain('pluginAEditor');
    expect(Reflect.has(merged, 'pluginAEditor')).toBe(true);
    expect(Reflect.has(merged, 'home')).toBe(true);
    expect(Reflect.has(merged, hostMarker)).toBe(true);
    expect(Reflect.has(merged, 'missingView')).toBe(false);
    expect(Object.getOwnPropertyDescriptor(merged, 'home')).toEqual(
      Object.getOwnPropertyDescriptor(hostBindings, 'home')
    );
    expect(Object.getOwnPropertyDescriptor(merged, hostMarker)?.value).toBe('host-value');
    expect(Object.getOwnPropertyDescriptor(merged, Symbol('missing'))).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(merged, 'missingView')).toBeUndefined();
    expect(Reflect.get(merged, hostMarker)).toBe('host-value');
    expect(() => assertPluginContentUiBindings(merged, [plugin])).not.toThrow();
    expect(Object.hasOwn(hostBindings, 'pluginAEditor')).toBe(false);
  });

  it('accepts plugins and resources that do not contribute content views', () => {
    expect(() => assertPluginContentUiBindings(bindings, [
      { id: 'no-resources', displayName: 'No resources' },
      { id: 'no-content-ui', displayName: 'No content UI', adminResources: [{ resourceId: 'plain.entries' }] },
    ])).not.toThrow();
  });

  it('rejects plugin bindings that would replace a host route component', () => {
    const HostHomePage = () => null;
    const PluginHomePage = () => null;
    const plugin = {
      id: 'plugin-a',
      displayName: 'Plugin A',
      routes: [],
      viewBindings: [{ bindingKey: 'home', component: PluginHomePage }],
    };

    expect(() =>
      mergePluginViewBindings({ ...bindings, home: HostHomePage } as unknown as AppRouteBindings, [
        plugin,
      ])
    ).toThrow('plugin_view_binding_host_collision:home');
  });

  it('accepts a contribution already materialized by the browser host', () => {
    const ExistingPluginPage = () => null;
    const plugin = {
      id: 'plugin-a',
      displayName: 'Plugin A',
      routes: [],
      viewBindings: [{ bindingKey: 'pluginAEditor', component: ExistingPluginPage }],
    };

    const merged = mergePluginViewBindings(
      {
        ...bindings,
        pluginAEditor: ExistingPluginPage,
      } as unknown as AppRouteBindings,
      [plugin]
    );

    expect(merged).toHaveProperty('pluginAEditor', ExistingPluginPage);
  });

  it('rejects plugin content views without a materialized component', () => {
    const plugin = {
      id: 'plugin-a',
      displayName: 'Plugin A',
      routes: [],
      adminResources: [
        {
          resourceId: 'plugin-a.entries',
          contentUi: { bindings: { detail: { bindingKey: 'pluginAEntryDetail' } } },
        },
      ],
    };

    const merged = mergePluginViewBindings(bindings, [plugin]);
    expect(() => assertPluginContentUiBindings(merged, [plugin])).toThrow(
      'unknown_admin_resource_binding_key:plugin-a.entries:contentUi.detail:pluginAEntryDetail'
    );
  });
});

const bindingKeys = [
  'home',
  'changelog',
  'account',
  'accountPrivacy',
  'accountPrivacyDetail',
  'accountRules',
  'content',
  'contentCreate',
  'contentDetail',
  'mediaUsage',
  'media',
  'categories',
  'appTexts',
  'appConfiguration',
  'appGeneral',
  'appModules',
  'appModuleWeather',
  'appModulePlaces',
  'appModuleEvents',
  'appModuleVouchers',
  'appModuleNews',
  'adminAppTranslations',
  'interfaces',
  'help',
  'support',
  'license',
  'adminUsers',
  'adminUserCreate',
  'adminUserDetail',
  'adminUserInvitationTemplate',
  'adminOrganizations',
  'adminOrganizationCreate',
  'adminOrganizationDetail',
  'adminInstances',
  'adminInstanceCreate',
  'adminInstanceDetail',
  'adminTemplates',
  'adminRoles',
  'adminRoleCreate',
  'adminRoleDetail',
  'adminGroups',
  'adminGroupCreate',
  'adminGroupDetail',
  'adminLegalTexts',
  'adminLegalTextCreate',
  'adminLegalTextDetail',
  'adminIam',
  'adminIamGovernanceDetail',
  'adminIamDsrDetail',
  'modules',
  'moduleDetail',
  'monitoring',
  'monitoringJobs',
  'monitoringJobDetail',
  'adminApiPhase1Test',
] as const;

const bindings = Object.fromEntries(bindingKeys.map((key) => [key, () => key]));

const adminResources = [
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
] as const;

const readRouteOptions = (route: unknown): RouteOptionsUnderTest => {
  return (route as { options: unknown }).options as RouteOptionsUnderTest;
};

describe('app.routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('builds client route factories from the canonical UI definitions and plugin definitions', async () => {
    const newsPlugin = {
      id: 'news',
      displayName: 'News',
      routes: [
        {
          id: 'news.list',
          path: '/plugins/news',
          guard: 'content.read' as const,
          component: () => 'news',
        },
      ],
    };
    const pluginFactories = getPluginRouteFactories([newsPlugin]);
    const routeFactories = getClientRouteFactories({
      bindings,
      adminResources,
      plugins: [
        newsPlugin,
        {
          id: 'calendar',
          displayName: 'Calendar',
          routes: [
            {
              id: 'calendar.list',
              path: '/plugins/calendar',
              component: () => 'calendar',
            },
          ],
        },
        {
          id: 'waste-management',
          displayName: 'Waste Management',
          routes: [
            {
              id: 'waste-management.home',
              path: '/plugins/waste-management',
              validateSearch: (search: Record<string, unknown>) => ({
                tab: typeof search.tab === 'string' ? search.tab : 'overview',
              }),
              component: () => 'waste',
            },
          ],
        },
      ],
    });
    const rootRoute = { id: 'root' };
    const routes = routeFactories.map((factory) => factory(rootRoute as never));
    const routeMap = new Map(routes.map((route) => [String(readRouteOptions(route).path), route]));

    expect(routeMap.has('/')).toBe(true);
    expect(routeMap.has('/account/privacy/$caseId')).toBe(true);
    expect(routeMap.has('/account/rules')).toBe(true);
    expect(routeMap.has('/admin/content')).toBe(true);
    expect(routeMap.has('/admin/media/$mediaId/usage')).toBe(true);
    expect(routeMap.has('/media')).toBe(true);
    expect(routeMap.has('/interfaces')).toBe(true);
    expect(routeMap.has('/content')).toBe(true);
    expect(routeMap.has('/admin/users')).toBe(true);
    expect(routeMap.has('/admin/roles/$roleId')).toBe(true);
    expect(routeMap.has('/admin/iam/governance/$caseId')).toBe(true);
    expect(routeMap.has('/admin/iam/dsr/$caseId')).toBe(true);
    expect(routeMap.has('/modules')).toBe(true);
    const packageDetail = readRouteOptions(routeMap.get('/modules/$packageId'));
    expect(packageDetail.validateSearch?.({
      tab: 'settings', scope: 'planned', view: 'table', q: 'Karte', activation: 'assigned',
    })).toMatchObject({ tab: 'settings', scope: 'planned', view: 'table', q: 'Karte', activation: undefined });
    expect(routeMap.has('/monitoring')).toBe(true);
    expect(routeMap.has('/monitoring/jobs')).toBe(true);
    expect(routeMap.has('/monitoring/jobs/$jobId')).toBe(true);
    expect(routeMap.has('/auth/login')).toBe(true);
    expect(routeMap.has('/plugins/calendar')).toBe(true);
    expect(routeMap.has('/plugins/waste-management')).toBe(true);
    expect(pluginFactories).toHaveLength(1);
    expect(readRouteOptions(routeMap.get('/account')).getParentRoute?.()).toBe(rootRoute);

    await readRouteOptions(routeMap.get('/account')).beforeLoad?.({ href: '/account' });
    await readRouteOptions(routeMap.get('/account/privacy/$caseId')).beforeLoad?.({
      href: '/account/privacy/case-1',
    });
    await readRouteOptions(routeMap.get('/account/rules')).beforeLoad?.({ href: '/account/rules' });
    await readRouteOptions(routeMap.get('/categories')).beforeLoad?.({
      href: '/categories',
      context: {
        auth: {
          getUser: async () => ({
            assignedModules: ['categories'],
            permissionActions: ['categories.read'],
          }),
        },
      },
    });
    await readRouteOptions(routeMap.get('/admin/media/$mediaId/usage')).beforeLoad?.({
      href: '/admin/media/asset-1/usage',
      context: {
        auth: {
          getUser: async () => ({
            assignedModules: ['media'],
            permissionActions: ['media.read'],
          }),
        },
      },
    });
    await readRouteOptions(routeMap.get('/media')).beforeLoad?.({
      href: '/media',
      context: {
        auth: {
          getUser: async () => ({
            assignedModules: ['media'],
            permissionActions: ['media.read'],
          }),
        },
      },
    });
    await readRouteOptions(routeMap.get('/interfaces')).beforeLoad?.({
      href: '/interfaces',
      context: {
        auth: {
          getUser: async () => ({ permissionActions: ['integration.manage'] }),
        },
      },
    });
    await readRouteOptions(routeMap.get('/admin/users')).beforeLoad?.({ href: '/admin/users' });
    await readRouteOptions(routeMap.get('/modules')).beforeLoad?.({ href: '/modules' });
    await readRouteOptions(routeMap.get('/monitoring')).beforeLoad?.({ href: '/monitoring' });
    await readRouteOptions(routeMap.get('/monitoring/jobs')).beforeLoad?.({
      href: '/monitoring/jobs',
    });
    await readRouteOptions(routeMap.get('/monitoring/jobs/$jobId')).beforeLoad?.({
      href: '/monitoring/jobs/job-1',
    });
    await readRouteOptions(routeMap.get('/plugins/calendar')).beforeLoad?.({
      href: '/plugins/calendar',
    });
    await readRouteOptions(routeMap.get('/plugins/news')).beforeLoad?.({ href: '/plugins/news' });

    expect(guardSpies.account).toHaveBeenCalledWith({ href: '/account' });
    expect(guardSpies.accountPrivacyDetail).toHaveBeenCalledWith({
      href: '/account/privacy/case-1',
    });
    expect(guardSpies.accountRules).toHaveBeenCalledWith({ href: '/account/rules' });
    expect(guardSpies.content).toHaveBeenCalledWith(
      expect.objectContaining({ href: '/categories' })
    );
    expect(guardSpies.media).toHaveBeenCalledWith(
      expect.objectContaining({ href: '/admin/media/asset-1/usage' })
    );
    expect(guardSpies.media).toHaveBeenCalledWith(expect.objectContaining({ href: '/media' }));
    expect(guardSpies.interfaces).toHaveBeenCalledWith(
      expect.objectContaining({ href: '/interfaces' })
    );
    expect(guardSpies.adminUsers).toHaveBeenCalledWith({ href: '/admin/users' });
    expect(guardSpies.modules).toHaveBeenCalledWith({ href: '/modules' });
    expect(guardSpies.monitoring).toHaveBeenCalledWith({ href: '/monitoring' });
    expect(guardSpies.monitoringJobs).toHaveBeenCalledWith({ href: '/monitoring/jobs' });
    expect(guardSpies.monitoringJobDetail).toHaveBeenCalledWith({ href: '/monitoring/jobs/job-1' });
    expect(guardSpies.content).toHaveBeenCalledWith(
      expect.objectContaining({ href: '/plugins/news' })
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith('account', undefined, '/account');
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'accountPrivacyDetail',
      undefined,
      '/account/privacy/$caseId'
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'accountRules',
      undefined,
      '/account/rules'
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith('content', undefined, '/categories');
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'media',
      undefined,
      '/admin/media/$mediaId/usage'
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith('media', undefined, '/media');
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'interfaces',
      undefined,
      '/interfaces'
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'content',
      undefined,
      '/admin/content'
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'adminUsers',
      undefined,
      '/admin/users'
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith('modules', undefined, '/modules');
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'monitoring',
      undefined,
      '/monitoring'
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'monitoringJobs',
      undefined,
      '/monitoring/jobs'
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'monitoringJobDetail',
      undefined,
      '/monitoring/jobs/$jobId'
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'content',
      undefined,
      '/plugins/news'
    );

    expect(readRouteOptions(routeMap.get('/admin/iam')).validateSearch?.({ tab: 'bogus' })).toEqual(
      {
        tab: 'rights',
      }
    );
    expect(
      readRouteOptions(routeMap.get('/admin/roles/$roleId')).validateSearch?.({ tab: 'bogus' })
    ).toEqual({
      tab: 'general',
    });
    expect(
      readRouteOptions(routeMap.get('/admin/organizations/$organizationId')).validateSearch?.({
        tab: 'memberships',
      })
    ).toEqual({
      tab: 'memberships',
    });
    expect(
      readRouteOptions(routeMap.get('/plugins/waste-management')).validateSearch?.({
        tab: 'settings',
      })
    ).toEqual({
      tab: 'settings',
    });
  });

  it('only registers the protected UI patterns route when the host binds it', () => {
    const rootRoute = { id: 'root' };
    const findPatterns = (hostBindings: AppRouteBindings) =>
      getClientRouteFactories({ bindings: hostBindings })
        .map((factory) => readRouteOptions(factory(rootRoute as never)))
        .find((route) => route.path === '/ui-patterns');

    expect(findPatterns(bindings)).toBeUndefined();
    const route = expectDefined(findPatterns({ ...bindings, uiPatterns: () => null }));
    expect(route.beforeLoad).toBeTypeOf('function');
    expect(
      route.validateSearch?.({ example: 'button', state: 'disabled', extra: 'ignored' })
    ).toEqual({ example: 'button', state: 'disabled' });
    expect(route.validateSearch?.({ example: ['button'], state: '../disabled' })).toEqual({
      example: undefined,
      state: undefined,
    });
  });

  it('keeps job detail return context only for supported waste navigation', () => {
    const rootRoute = { id: 'root' };
    const route = getClientRouteFactories({ bindings })
      .map((factory) => factory(rootRoute as never))
      .find((candidate) => readRouteOptions(candidate).path === '/monitoring/jobs/$jobId');
    const validateSearch = expectDefined(readRouteOptions(expectDefined(route)).validateSearch);
    const wasteReturn = { tab: 'sync' };

    expect(validateSearch({ from: 'waste-sync', wasteReturn })).toEqual({
      from: 'waste-sync',
      wasteReturn,
    });
    expect(validateSearch({ from: 'waste-tools', wasteReturn })).toEqual({
      from: 'waste-tools',
      wasteReturn: undefined,
    });
    expect(validateSearch({ from: 'monitoring', wasteReturn })).toEqual({
      from: undefined,
      wasteReturn: undefined,
    });
    for (const invalidReturn of [undefined, 'sync', [wasteReturn]]) {
      expect(validateSearch({ from: 'waste-sync', wasteReturn: invalidReturn })).toEqual({
        from: 'waste-sync',
        wasteReturn: undefined,
      });
    }
  });

  it('keeps unguarded UI routes and unguarded plugin routes callable without account guard execution', async () => {
    const routeFactories = getClientRouteFactories({
      bindings,
      adminResources,
      plugins: [
        {
          id: 'public-plugin',
          displayName: 'Public plugin',
          routes: [
            {
              id: 'public-plugin.list',
              path: '/plugins/public-plugin',
              component: () => 'public',
            },
          ],
        },
      ],
    });
    const rootRoute = { id: 'root' };
    const routes = routeFactories.map((factory) => factory(rootRoute as never));
    const routeMap = new Map(routes.map((route) => [String(readRouteOptions(route).path), route]));

    const guardCallCount = Object.values(guardSpies).reduce(
      (count, spy) => count + spy.mock.calls.length,
      0
    );

    expect(readRouteOptions(routeMap.get('/help')).beforeLoad).toBeUndefined();
    expect(readRouteOptions(routeMap.get('/admin/api/phase1-test')).beforeLoad).toBeUndefined();

    expect(
      await readRouteOptions(routeMap.get('/plugins/public-plugin')).beforeLoad?.({
        href: '/plugins/public-plugin',
      })
    ).toBeUndefined();

    const nextGuardCallCount = Object.values(guardSpies).reduce(
      (count, spy) => count + spy.mock.calls.length,
      0
    );
    expect(nextGuardCallCount).toBe(guardCallCount);
  });

  it('routes plugin guards to the canonical account-ui guards during beforeLoad', async () => {
    const routeFactories = getClientRouteFactories({
      bindings,
      adminResources,
      plugins: [
        {
          id: 'plugin-guards',
          displayName: 'Plugin guards',
          routes: [
            {
              id: 'plugin.read',
              path: '/plugins/plugin-guards/read',
              guard: 'content.read',
              component: () => 'read',
            },
            {
              id: 'plugin.create',
              path: '/plugins/plugin-guards/create',
              guard: 'content.create',
              component: () => 'create',
            },
            {
              id: 'plugin.write',
              path: '/plugins/plugin-guards/write',
              guard: 'content.updatePayload',
              component: () => 'write',
            },
          ],
        },
      ],
    });
    const rootRoute = { id: 'root' };
    const routes = routeFactories.map((factory) => factory(rootRoute as never));
    const routeMap = new Map(routes.map((route) => [String(readRouteOptions(route).path), route]));

    expect(readRouteOptions(routeMap.get('/plugins/plugin-guards/read')).getParentRoute?.()).toBe(
      rootRoute
    );
    await readRouteOptions(routeMap.get('/plugins/plugin-guards/read')).beforeLoad?.({
      href: '/plugins/plugin-guards/read',
    });
    await readRouteOptions(routeMap.get('/plugins/plugin-guards/create')).beforeLoad?.({
      href: '/plugins/plugin-guards/create',
    });
    await readRouteOptions(routeMap.get('/plugins/plugin-guards/write')).beforeLoad?.({
      href: '/plugins/plugin-guards/write',
    });

    expect(guardSpies.content).toHaveBeenCalledWith(
      expect.objectContaining({ href: '/plugins/plugin-guards/read' })
    );
    expect(guardSpies.contentCreate).toHaveBeenCalledWith(
      expect.objectContaining({ href: '/plugins/plugin-guards/create' })
    );
    expect(guardSpies.contentDetail).toHaveBeenCalledWith(
      expect.objectContaining({ href: '/plugins/plugin-guards/write' })
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'content',
      undefined,
      '/plugins/plugin-guards/read'
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'contentCreate',
      undefined,
      '/plugins/plugin-guards/create'
    );
    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'contentDetail',
      undefined,
      '/plugins/plugin-guards/write'
    );
  });

  it('redirects legacy content aliases to the canonical admin content routes', () => {
    const routeFactories = getClientRouteFactories({
      bindings,
      adminResources,
    });
    const rootRoute = { id: 'root' };
    const routes = routeFactories.map((factory) => factory(rootRoute as never));
    const routeMap = new Map(routes.map((route) => [String(readRouteOptions(route).path), route]));

    expect(() =>
      readRouteOptions(routeMap.get('/content')).beforeLoad?.({ href: '/content?page=2' })
    ).toThrow(expect.objectContaining({ href: '/admin/content?page=2', __redirect: true }));
    expect(() =>
      readRouteOptions(routeMap.get('/content/new')).beforeLoad?.({ href: '/content/new' })
    ).toThrow(expect.objectContaining({ href: '/admin/content/new', __redirect: true }));
    expect(() =>
      readRouteOptions(routeMap.get('/content/$contentId')).beforeLoad?.({
        href: '/content/content-7',
      })
    ).toThrow(expect.objectContaining({ href: '/admin/content/content-7', __redirect: true }));
  });

  it('keeps core content routes available when no admin resources are injected', () => {
    const routeFactories = getClientRouteFactories({
      bindings,
    });
    const rootRoute = { id: 'root' };
    const routes = routeFactories.map((factory) => factory(rootRoute as never));
    const routeMap = new Map(routes.map((route) => [String(readRouteOptions(route).path), route]));

    expect(routeMap.has('/admin/content')).toBe(true);
    expect(routeMap.has('/admin/content/new')).toBe(true);
    expect(routeMap.has('/admin/content/$id')).toBe(true);
    expect(
      readRouteOptions(expectDefined(routeMap.get('/admin/api/phase1-test'))).getParentRoute?.()
    ).toBe(rootRoute);
  });

  it('materializes a plugin contributed view from the plugin list without adding a host binding field', () => {
    const contributedView = () => null;
    const hostBindings: Partial<typeof bindings> = { ...bindings };
    delete hostBindings.categories;
    const routeFactories = getClientRouteFactories({
      bindings: hostBindings,
      plugins: [
        {
          id: 'categories',
          displayName: 'Categories',
          routes: [],
          viewBindings: [{ bindingKey: 'categories', component: contributedView }],
        },
      ],
    });
    const routes = routeFactories.map((factory) => factory({ id: 'root' } as never));
    const categoriesRoute = routes.find((route) => readRouteOptions(route).path === '/categories');

    expect(categoriesRoute).toBeDefined();
    expect(readRouteOptions(expectDefined(categoriesRoute)).component).toBe(contributedView);
  });

  it('resolves specialized content bindings from the plugin contributions at route materialization time', () => {
    const editorView = () => null;
    const routeFactories = getClientRouteFactories({
      bindings,
      adminResources: [
        {
          resourceId: 'news.article',
          basePath: 'news',
          titleKey: 'news.title',
          guard: 'content',
          views: {
            list: { bindingKey: 'content' },
            create: { bindingKey: 'contentCreate' },
            detail: { bindingKey: 'contentDetail' },
          },
          contentUi: {
            contentType: 'news.article',
            bindings: { editor: { bindingKey: 'news.editor' } },
          },
        },
      ],
      plugins: [
        {
          id: 'news',
          displayName: 'News',
          routes: [],
          viewBindings: [{ bindingKey: 'news.editor', component: editorView }],
        },
      ],
    });
    const routes = routeFactories.map((factory) => factory({ id: 'root' } as never));
    const createRoute = routes.find((route) => readRouteOptions(route).path === '/admin/news/new');

    expect(readRouteOptions(expectDefined(createRoute)).component).toBe(editorView);
  });

  it('does not materialize a plugin view route when its plugin is absent', () => {
    const hostBindings: Partial<typeof bindings> = { ...bindings };
    delete hostBindings.categories;
    const routeFactories = getClientRouteFactories({ bindings: hostBindings });
    const routes = routeFactories.map((factory) => factory({ id: 'root' } as never));

    expect(routes.some((route) => readRouteOptions(route).path === '/categories')).toBe(false);
  });

  it('keeps the seven legacy host URLs guarded or redirected with inert SSF bindings', async () => {
    const inert = () => null;
    const ssfBindings = {
      ...bindings,
      categories: inert,
      content: inert,
      contentCreate: inert,
      contentDetail: inert,
    };
    const routes = getClientRouteFactories({ bindings: ssfBindings }).map((factory) =>
      factory({ id: 'root' } as never)
    );
    const routeMap = new Map(routes.map((route) => [String(readRouteOptions(route).path), route]));
    for (const path of [
      '/categories',
      '/admin/content',
      '/admin/content/new',
      '/admin/content/$id',
    ]) {
      const options = readRouteOptions(expectDefined(routeMap.get(path)));
      expect(options.component, path).toBe(inert);
      await options.beforeLoad?.({
        href: path,
        context: {
          auth: {
            getUser: async () => ({
              assignedModules: ['categories'],
              permissionActions: ['categories.read'],
            }),
          },
        },
      });
    }
    expect(guardSpies.content).toHaveBeenCalledTimes(2);
    expect(guardSpies.contentCreate).toHaveBeenCalledTimes(1);
    expect(guardSpies.contentDetail).toHaveBeenCalledTimes(1);
    for (const [legacy, canonical] of [
      ['/content', '/admin/content'],
      ['/content/new', '/admin/content/new'],
      ['/content/$contentId', '/admin/content/$contentId'],
    ]) {
      expect(() => readRouteOptions(routeMap.get(legacy)).beforeLoad?.({ href: legacy })).toThrow(
        expect.objectContaining({ href: canonical, __redirect: true })
      );
    }
  });

  it('defaults admin resources to an empty list when ui route factories are created without options', () => {
    const routeFactories = createUiRouteFactories(bindings);
    const rootRoute = { id: 'root' };
    const routeMap = new Map(
      routeFactories.map((factory) => {
        const route = factory(rootRoute as never);
        return [String(readRouteOptions(route).path), route];
      })
    );

    expect(routeMap.has('/admin/content')).toBe(true);
    expect(routeMap.has('/admin/content/new')).toBe(true);
    expect(routeMap.has('/admin/content/$id')).toBe(true);
  });

  it('enforces canonical admin-resource access requirements without legacy permissions', async () => {
    const routeFactories = createUiRouteFactories(bindings, {
      adminResources: [
        {
          ...adminResources[0],
          moduleId: 'news',
          accessRequirements: {
            list: {
              kind: 'tenant',
              moduleId: 'news',
              actions: { mode: 'allOf', values: ['news.read'] },
            },
          },
        },
      ],
    });
    const route = routeFactories
      .map((factory) => factory({ id: 'root' } as never))
      .find((candidate) => readRouteOptions(candidate).path === '/admin/content');
    const beforeLoad = readRouteOptions(expectDefined(route)).beforeLoad;

    await expect(
      beforeLoad?.({
        context: {
          auth: {
            getUser: () => ({
              instanceId: 'instance-1',
              roles: ['custom_role'],
              assignedModules: ['news'],
              permissionActions: [],
            }),
          },
        },
        location: { href: '/admin/content' },
      })
    ).rejects.toMatchObject({
      href: '/?error=auth.insufficientRole&requiredPermission=news.read&permissionMode=allOf&permissionReason=permission_missing',
    });

    await expect(
      beforeLoad?.({
        context: {
          auth: {
            getUser: () => ({
              instanceId: 'instance-1',
              roles: ['custom_role'],
              assignedModules: ['news'],
              permissionActions: ['news.read'],
            }),
          },
        },
        location: { href: '/admin/content' },
      })
    ).resolves.toBeUndefined();
  });

  it('falls back to the generic id detail param for unmapped admin detail bindings', () => {
    expect(getAdminDetailRoutePath('/admin/custom', 'help')).toBe('/admin/custom/$id');
  });

  it('fails fast when injected admin resources shadow built-in admin routes', () => {
    expect(() =>
      getClientRouteFactories({
        bindings,
        adminResources: [
          ...adminResources,
          {
            resourceId: 'plugin.users',
            basePath: 'users',
            titleKey: 'plugin.users.title',
            guard: 'adminUsers',
            views: {
              list: { bindingKey: 'adminUsers' },
              create: { bindingKey: 'adminUserCreate' },
              detail: { bindingKey: 'adminUserDetail' },
            },
          },
        ],
      })
    ).toThrow('admin_resource_static_route_conflict:plugin.users:/admin/users');
  });

  it('fails fast when injected admin resources contain duplicate base paths', () => {
    expect(() =>
      createUiRouteFactories(bindings, {
        adminResources: [
          ...adminResources,
          {
            resourceId: 'news.content',
            basePath: 'content',
            titleKey: 'news.content.title',
            guard: 'content',
            views: {
              list: { bindingKey: 'content' },
              create: { bindingKey: 'contentCreate' },
              detail: { bindingKey: 'contentDetail' },
            },
          },
        ],
      })
    ).toThrow('admin_resource_base_path_conflict:content:news.content:content');
  });

  it('fails fast for unsupported plugin guards during factory creation', () => {
    const diagnostics = vi.fn();

    expect(() =>
      getPluginRouteFactories(
        [
          {
            id: 'plugin-unsupported',
            displayName: 'Plugin unsupported',
            routes: [
              {
                id: 'plugin.unsupported',
                path: '/plugins/plugin-unsupported',
                guard: 'unknown.guard' as never,
                component: () => 'unsupported',
              },
            ],
          },
        ],
        { diagnostics }
      )
    ).toThrow('plugin_guardrail_unsupported_binding:plugin-unsupported:plugin.unsupported:guard');
    expect(diagnostics).not.toHaveBeenCalled();
  });

  it('fails fast for non-canonical plugin route paths', () => {
    expect(() =>
      getPluginRouteFactories([
        {
          id: 'default-logged-plugin',
          displayName: 'Default logged plugin',
          routes: [
            {
              id: 'default.logged',
              path: '/plugins/default-logged',
              guard: 'content.read',
              component: () => 'default',
            },
          ],
        },
      ])
    ).toThrow('plugin_guardrail_route_bypass:default-logged-plugin:default.logged:path');
  });

  it('materializes registered plugin permission guards as protected routes', async () => {
    const routeFactories = getPluginRouteFactories([
      {
        id: 'news',
        displayName: 'News',
        permissions: [{ id: 'news.read', titleKey: 'news.permissions.read' }],
        routes: [
          {
            id: 'news.list',
            path: '/plugins/news',
            guard: 'news.read',
            component: () => 'news',
          },
        ],
      },
    ]);
    const rootRoute = { id: 'root' };
    const [route] = routeFactories.map((factory) => factory(rootRoute as never));

    expect(readRouteOptions(route).path).toBe('/plugins/news');
    await expect(
      readRouteOptions(route).beforeLoad?.({
        context: {
          auth: { getUser: () => ({ roles: ['custom_role'], permissionActions: ['news.read'] }) },
        },
        location: { href: '/plugins/news' },
      })
    ).resolves.toBeUndefined();
    expect(createAccountUiRouteGuardMock).not.toHaveBeenCalledWith(
      'content',
      expect.anything(),
      '/plugins/news'
    );

    await expect(
      readRouteOptions(route).beforeLoad?.({
        context: { auth: { getUser: () => ({ roles: ['custom_role'], permissionActions: [] }) } },
        location: { href: '/plugins/news' },
      })
    ).rejects.toMatchObject({
      href: '/?error=auth.insufficientRole&requiredPermission=news.read&permissionMode=allOf&permissionReason=permission_missing',
    });
  });

  it('enforces accessRequirement-only plugin routes', async () => {
    const routeFactories = getPluginRouteFactories([
      {
        id: 'news',
        displayName: 'News',
        routes: [
          {
            id: 'news.list',
            path: '/plugins/news',
            accessRequirement: {
              kind: 'tenant',
              actions: { mode: 'allOf', values: ['news.read'] },
            },
            component: () => 'news',
          },
        ],
      },
    ]);
    const [route] = routeFactories.map((factory) => factory({ id: 'root' } as never));
    const beforeLoad = readRouteOptions(route).beforeLoad;

    await expect(
      beforeLoad?.({
        context: {
          auth: {
            getUser: () => ({
              instanceId: 'instance-1',
              roles: [],
              permissionActions: ['news.read'],
            }),
          },
        },
        location: { href: '/plugins/news' },
      })
    ).resolves.toBeUndefined();
    await expect(
      beforeLoad?.({
        context: {
          auth: {
            getUser: () => ({
              instanceId: 'instance-1',
              roles: [],
              permissionActions: [],
            }),
          },
        },
        location: { href: '/plugins/news' },
      })
    ).rejects.toMatchObject({
      href: '/?error=auth.insufficientRole&requiredPermission=news.read&permissionMode=allOf&permissionReason=permission_missing',
    });
  });

  it('materializes platform and tenant plugin routes into separate route trees', () => {
    const plugin = {
      id: 'scope-demo',
      displayName: 'Scope demo',
      routes: [
        {
          id: 'scope-demo.platform',
          path: '/plugins/scope-demo/platform',
          accessRequirement: {
            kind: 'platform',
            roles: { mode: 'allOf', values: ['instance_registry_admin'] },
          },
          component: () => 'platform',
        },
        {
          id: 'scope-demo.tenant',
          path: '/plugins/scope-demo/tenant',
          accessRequirement: {
            kind: 'tenant',
            moduleId: 'scope-demo',
            actions: { mode: 'allOf', values: ['scope-demo.read'] },
          },
          component: () => 'tenant',
        },
      ],
    } as const;

    const materializePaths = (scope: 'platform' | 'tenant') =>
      getPluginRouteFactories([plugin], { scope })
        .map((factory) => factory({ id: 'root' } as never))
        .map((route) => readRouteOptions(route).path);

    expect(materializePaths('platform')).toEqual(['/plugins/scope-demo/platform']);
    expect(materializePaths('tenant')).toEqual(['/plugins/scope-demo/tenant']);
  });

  it('does not require tenant module assignments for authorized platform plugin routes', async () => {
    const [routeFactory] = getPluginRouteFactories([
      {
        id: 'scope-demo',
        displayName: 'Scope demo',
        moduleIam: {
          moduleId: 'scope-demo',
          permissionIds: [],
          systemRoles: [],
        },
        routes: [
          {
            id: 'scope-demo.platform',
            path: '/plugins/scope-demo/platform',
            accessRequirement: {
              kind: 'platform',
              roles: { mode: 'allOf', values: ['instance_registry_admin'] },
            },
            component: () => 'platform',
          },
        ],
      },
    ]);
    const route = routeFactory?.({ id: 'root' } as never);

    await expect(
      readRouteOptions(route).beforeLoad?.({
        context: {
          auth: {
            getUser: () => ({
              roles: ['instance_registry_admin'],
              permissionActions: [],
            }),
          },
        },
        location: { href: '/plugins/scope-demo/platform' },
      })
    ).resolves.toBeUndefined();
  });

  it.each([
    {
      name: 'empty action sets',
      accessRequirement: {
        kind: 'tenant' as const,
        actions: { mode: 'allOf' as const, values: [] },
      },
      expectedHref: '/?error=auth.insufficientRole',
    },
    {
      name: 'resource capabilities without route-level authorization evidence',
      accessRequirement: {
        kind: 'tenant' as const,
        actions: { mode: 'allOf' as const, values: ['news.read'] },
        resourceCapability: {
          action: 'news.read',
          allowed: true,
          instanceId: 'instance-1',
          resourceType: 'news.article',
          resourceId: 'article-1',
        },
      },
      expectedHref:
        '/?error=auth.insufficientRole&requiredPermission=news.read&permissionMode=allOf&permissionReason=abac_condition_unmet',
    },
  ])('denies $name in plugin route guards', async ({ accessRequirement, expectedHref }) => {
    const [routeFactory] = getPluginRouteFactories([
      {
        id: 'news',
        displayName: 'News',
        routes: [
          {
            id: 'news.list',
            path: '/plugins/news',
            accessRequirement,
            component: () => 'news',
          },
        ],
      },
    ]);
    const route = routeFactory?.({ id: 'root' } as never);

    await expect(
      readRouteOptions(route).beforeLoad?.({
        context: {
          auth: {
            getUser: () => ({
              instanceId: 'instance-1',
              roles: [],
              permissionActions: ['news.read'],
            }),
          },
        },
        location: { href: '/plugins/news' },
      })
    ).rejects.toMatchObject({
      href: expectedHref,
    });
  });

  it('normalizes surrounding whitespace for registered plugin permission guards', async () => {
    const routeFactories = getPluginRouteFactories([
      {
        id: 'news',
        displayName: 'News',
        permissions: [{ id: 'news.read', titleKey: 'news.permissions.read' }],
        routes: [
          {
            id: 'news.list',
            path: '/plugins/news',
            guard: ' news.read ',
            component: () => 'news',
          },
        ],
      },
    ]);
    const rootRoute = { id: 'root' };
    const [route] = routeFactories.map((factory) => factory(rootRoute as never));

    await expect(
      readRouteOptions(route).beforeLoad?.({
        context: {
          auth: { getUser: () => ({ roles: ['custom_role'], permissionActions: ['news.read'] }) },
        },
        location: { href: '/plugins/news' },
      })
    ).resolves.toBeUndefined();
  });

  it('passes plugin search-param normalization through the central routing registry', () => {
    const routeFactories = getPluginRouteFactories([
      {
        id: 'waste-management',
        displayName: 'Waste Management',
        permissions: [
          { id: 'waste-management.read', titleKey: 'wasteManagement.permissions.read' },
        ],
        routes: [
          {
            id: 'waste-management.home',
            path: '/plugins/waste-management',
            guard: 'waste-management.read',
            validateSearch: (search) => ({
              tab: search.tab === 'settings' ? 'settings' : 'overview',
              page: search.page === '2' ? 2 : 1,
            }),
            component: () => 'waste',
          },
        ],
      },
    ]);
    const rootRoute = { id: 'root' };
    const [route] = routeFactories.map((factory) => factory(rootRoute as never));

    expect(
      readRouteOptions(route).validateSearch?.({ tab: 'settings', page: '2', ignored: 'value' })
    ).toEqual({
      tab: 'settings',
      page: 2,
    });
    expect(readRouteOptions(route).validateSearch?.({ tab: 'bogus', page: '-1' })).toEqual({
      tab: 'overview',
      page: 1,
    });
  });

  it('blocks plugin routes fail-closed when the active instance lacks the assigned module', async () => {
    const routeFactories = getPluginRouteFactories([
      {
        id: 'news',
        displayName: 'News',
        moduleIam: {
          moduleId: 'news',
          permissionIds: ['news.read'],
          systemRoles: [{ roleName: 'system_admin', permissionIds: ['news.read'] }],
        },
        permissions: [{ id: 'news.read', titleKey: 'news.permissions.read' }],
        routes: [
          {
            id: 'news.list',
            path: '/plugins/news',
            guard: 'news.read',
            component: () => 'news',
          },
        ],
      },
    ]);
    const rootRoute = { id: 'root' };
    const [route] = routeFactories.map((factory) => factory(rootRoute as never));
    const deniedGetUser = vi.fn(() => ({
      roles: ['custom_role'],
      permissionActions: ['news.read'],
      assignedModules: [],
    }));

    await expect(
      readRouteOptions(route).beforeLoad?.({
        context: {
          auth: {
            getUser: deniedGetUser,
          },
        },
        location: { href: '/plugins/news' },
      })
    ).rejects.toMatchObject({
      href: '/?error=auth.insufficientRole',
    });
    expect(deniedGetUser).toHaveBeenCalledTimes(1);

    const allowedGetUser = vi.fn(() => ({
      roles: ['custom_role'],
      permissionActions: ['news.read'],
      assignedModules: ['news'],
    }));

    await expect(
      readRouteOptions(route).beforeLoad?.({
        context: {
          auth: {
            getUser: allowedGetUser,
          },
        },
        location: { href: '/plugins/news' },
      })
    ).resolves.toBeUndefined();
    expect(allowedGetUser).toHaveBeenCalledTimes(1);
  });

  it('requires App for both tenant catalog routes and also Mehrsprachigkeit for the plugin route', async () => {
    const pluginRoutes = getPluginRouteFactories([
      {
        id: 'app-translations',
        displayName: 'Mehrsprachigkeit',
        moduleIam: { moduleId: 'app-translations', permissionIds: [], systemRoles: [] },
        routes: [
          {
            id: 'app-translations.catalogs',
            path: '/plugins/app-translations',
            accessRequirement: {
              kind: 'tenant',
              moduleId: 'app-translations',
              actions: { mode: 'allOf', values: ['app-translations.catalog.read'] },
            },
            component: () => null,
          },
        ],
      },
    ]);
    const routes = [...createUiRouteFactories(bindings, { adminResources }), ...pluginRoutes].map(
      (factory) => readRouteOptions(factory({ id: 'root' } as never))
    );
    const checkAccess = (
      path: string,
      assignedModules: string[],
      withConfigurationAccess = false,
      extraPermissions: string[] = [],
      catalogPermissions = ['app-texts.catalog.read', 'app-translations.catalog.read']
    ) => {
      const route = routes.find((candidate) => candidate.path === path);
      if (!route) throw new Error(`route ${path} missing`);
      return route.beforeLoad?.({
        context: {
          auth: {
            getUser: async () => ({
              instanceId: 'tenant',
              roles: ['editor'],
              permissionActions: [
                ...catalogPermissions,
                ...(withConfigurationAccess ? ['application-workspace.settings.read'] : []),
                ...extraPermissions,
              ],
              assignedModules,
            }),
          },
        },
        location: { href: path },
      });
    };
    expect(routes.some((route) => route.path === '/app')).toBe(false);
    await expect(checkAccess('/app-texts', [])).rejects.toMatchObject({
      href: '/?error=auth.insufficientRole',
    });
    await expect(checkAccess('/app-texts', ['app'])).resolves.toBeUndefined();
    await expect(
      checkAccess(
        '/app-texts',
        ['app', 'app-translations'],
        false,
        [],
        ['app-translations.catalog.read']
      )
    ).resolves.toBeUndefined();
    await expect(
      checkAccess('/app-texts', ['app'], false, [], ['app-translations.catalog.read'])
    ).rejects.toBeDefined();
    await expect(
      checkAccess('/app-texts', ['app-translations'], false, [], ['app-translations.catalog.read'])
    ).rejects.toBeDefined();
    await expect(
      checkAccess('/app-configuration', ['application-workspace'], true)
    ).rejects.toBeDefined();
    await expect(checkAccess('/app-configuration', ['app'], true)).rejects.toMatchObject({
      href: '/?error=auth.insufficientRole',
    });
    await expect(
      checkAccess('/app-configuration', ['app', 'application-workspace'])
    ).rejects.toBeDefined();
    await expect(
      checkAccess('/app-configuration', ['app', 'application-workspace'], true)
    ).resolves.toBeUndefined();
    const weatherRead = ['weather.appConfiguration.read'];
    await expect(
      checkAccess('/app-configuration/modules', ['app'], false, weatherRead)
    ).resolves.toBeUndefined();
    await expect(checkAccess('/app-configuration/modules', ['app'], true)).rejects.toBeDefined();
    await expect(
      checkAccess('/app-configuration/modules/weather', ['app', 'weather'], false, weatherRead)
    ).resolves.toBeUndefined();
    // Direct call without the read right or with the weather plugin inactive.
    await expect(
      checkAccess('/app-configuration/modules/weather', ['app', 'weather'], true)
    ).rejects.toBeDefined();
    await expect(
      checkAccess('/app-configuration/modules/weather', ['app'], false, weatherRead)
    ).rejects.toBeDefined();
    // Places (#2190): the poi read right opens Module and the page; content and App-Konfiguration
    // rights do not, and an inactive poi plugin denies the direct call.
    const placesRead = ['poi.appConfiguration.read'];
    await expect(
      checkAccess('/app-configuration/modules', ['app'], false, placesRead)
    ).resolves.toBeUndefined();
    await expect(
      checkAccess('/app-configuration/modules/places', ['app', 'poi'], false, placesRead)
    ).resolves.toBeUndefined();
    await expect(
      checkAccess('/app-configuration/modules/places', ['app', 'poi'], false, [
        'poi.read',
        'application-workspace.settings.read',
      ])
    ).rejects.toBeDefined();
    await expect(
      checkAccess('/app-configuration/modules', ['app'], false, [
        'poi.read',
        'application-workspace.settings.read',
      ])
    ).rejects.toBeDefined();
    await expect(
      checkAccess('/app-configuration/modules/places', ['app'], false, placesRead)
    ).rejects.toBeDefined();
    // Events (#2189): only the events read right opens the overview and the page; content and
    // settings rights do not, and the events module must be active.
    const eventsRead = ['events.appConfiguration.read'];
    await expect(
      checkAccess('/app-configuration/modules', ['app'], false, eventsRead)
    ).resolves.toBeUndefined();
    await expect(
      checkAccess('/app-configuration/modules/events', ['app', 'events'], false, eventsRead)
    ).resolves.toBeUndefined();
    await expect(
      checkAccess('/app-configuration/modules/events', ['app', 'events'], true, ['events.read'])
    ).rejects.toBeDefined();
    await expect(
      checkAccess('/app-configuration/modules/events', ['app'], false, eventsRead)
    ).rejects.toBeDefined();
    await expect(
      checkAccess('/app-configuration/modules/weather', ['app', 'weather'], false, eventsRead)
    ).rejects.toBeDefined();
    // Vouchers (#2191): only the voucher read right opens the overview and the page; content,
    // App-Konfiguration and weather rights do not, and the vouchers plugin must be active.
    const vouchersRead = ['vouchers.appConfiguration.read'];
    await expect(
      checkAccess('/app-configuration/modules', ['app'], false, vouchersRead)
    ).resolves.toBeUndefined();
    await expect(
      checkAccess('/app-configuration/modules/vouchers', ['app', 'vouchers'], false, vouchersRead)
    ).resolves.toBeUndefined();
    await expect(
      checkAccess('/app-configuration/modules/vouchers', ['app', 'vouchers'], true, ['vouchers.read'])
    ).rejects.toBeDefined();
    await expect(
      checkAccess('/app-configuration/modules/vouchers', ['app', 'vouchers'], false, [
        'weather.appConfiguration.read',
      ])
    ).rejects.toBeDefined();
    await expect(
      checkAccess('/app-configuration/modules/vouchers', ['app'], false, vouchersRead)
    ).rejects.toBeDefined();
    // News (#2188): the same rule for its own read right and plugin.
    const newsRead = ['news.appConfiguration.read'];
    const newsPage = '/app-configuration/modules/news';
    await expect(
      checkAccess('/app-configuration/modules', ['app'], false, newsRead)
    ).resolves.toBeUndefined();
    await expect(checkAccess(newsPage, ['app', 'news'], false, newsRead)).resolves.toBeUndefined();
    await expect(checkAccess(newsPage, ['app'], false, newsRead)).rejects.toBeDefined();
    for (const rights of [['news.read', 'news.update'], ['weather.appConfiguration.read']])
      await expect(checkAccess(newsPage, ['app', 'news'], true, rights)).rejects.toBeDefined();
    // Allgemein (#2181): a page directly under App with its own plugin and read right.
    const generalRead = ['app-general.appConfiguration.read'];
    const generalPage = '/app-configuration/general';
    await expect(
      checkAccess(generalPage, ['app', 'app-general'], false, generalRead)
    ).resolves.toBeUndefined();
    await expect(checkAccess(generalPage, ['app'], false, generalRead)).rejects.toBeDefined();
    for (const rights of [
      ['application-workspace.settings.read'],
      ['weather.appConfiguration.read'],
    ])
      await expect(checkAccess(generalPage, ['app', 'app-general'], true, rights)).rejects.toBeDefined();
    // It never opens App › Module.
    await expect(
      checkAccess('/app-configuration/modules', ['app'], false, generalRead)
    ).rejects.toBeDefined();
    await expect(
      checkAccess('/plugins/app-translations', ['app-translations'])
    ).rejects.toMatchObject({
      href: '/?error=auth.insufficientRole',
    });
    await expect(checkAccess('/plugins/app-translations', ['app'])).rejects.toBeDefined();
    await expect(
      checkAccess('/plugins/app-translations', ['app', 'app-translations'])
    ).rejects.toMatchObject({ href: '/app-texts' });
  });

  it('validates package catalog filters and preserves them on valid detail tabs', () => {
    const routes = createUiRouteFactories(bindings, { adminResources }).map((factory) =>
      readRouteOptions(factory({ id: 'root' } as never))
    );
    const catalog = expectDefined(routes.find(({ path }) => path === '/modules')?.validateSearch);
    const detail = expectDefined(
      routes.find(({ path }) => path === '/modules/$packageId')?.validateSearch
    );
    const defaults = {
      view: undefined,
      scope: undefined,
      category: undefined,
      activation: undefined,
      q: undefined,
      instance: undefined,
    };
    const filters = {
      view: 'table',
      category: 'tools',
      activation: 'assigned',
      q: 'Suche',
      instance: 'demo',
    };
    expect(catalog(filters)).toStrictEqual({ ...defaults, ...filters });
    expect(detail({ ...filters, tab: 'settings' })).toStrictEqual({
      ...defaults,
      ...filters,
      tab: 'settings',
    });
    expect(detail({ tab: 'versions' })).toStrictEqual({ ...defaults, tab: 'versions' });
    expect(detail({ tab: 'unknown' })).toStrictEqual({ ...defaults, tab: 'overview' });
    expect(catalog({ scope: 'planned', activation: 'inactive', category: 'unknown' })).toStrictEqual({
      ...defaults,
      scope: 'planned',
    });
    expect(catalog({ activation: 'inactive', q: '', instance: '' })).toStrictEqual({
      ...defaults,
      activation: 'inactive',
    });
    expect(
      catalog({ activation: 'unknown', q: 'a'.repeat(121), instance: 'a'.repeat(121) })
    ).toStrictEqual(defaults);
    expect(catalog({ q: ['Suche'], instance: 1 })).toStrictEqual(defaults);
  });

  it('blocks static media usage routes when module assignment or media.read is missing', async () => {
    const routeFactories = createUiRouteFactories(bindings, { adminResources });
    const rootRoute = { id: 'root' };
    const route = routeFactories
      .map((factory) => factory(rootRoute as never))
      .find((candidate) => readRouteOptions(candidate).path === '/admin/media/$mediaId/usage');

    expect(route).toBeDefined();
    const mediaUsageRoute = expectDefined(route);

    await expect(
      readRouteOptions(mediaUsageRoute).beforeLoad?.({
        context: {
          auth: {
            getUser: () => ({
              roles: ['custom_role'],
              permissionActions: ['media.read'],
              assignedModules: [],
            }),
          },
        },
        location: { href: '/admin/media/asset-1/usage' },
      })
    ).rejects.toMatchObject({
      href: '/?error=auth.insufficientRole',
    });

    await expect(
      readRouteOptions(mediaUsageRoute).beforeLoad?.({
        context: {
          auth: {
            getUser: () => ({
              roles: ['custom_role'],
              permissionActions: [],
              assignedModules: ['media'],
            }),
          },
        },
        location: { href: '/admin/media/asset-1/usage' },
      })
    ).rejects.toMatchObject({
      href: '/?error=auth.insufficientRole&requiredPermission=media.read&permissionMode=allOf&permissionReason=permission_missing',
    });
  });

  it('allows static media usage routes when module assignment and media.read are both present', async () => {
    const routeFactories = createUiRouteFactories(bindings, { adminResources });
    const rootRoute = { id: 'root' };
    const route = routeFactories
      .map((factory) => factory(rootRoute as never))
      .find((candidate) => readRouteOptions(candidate).path === '/admin/media/$mediaId/usage');

    expect(route).toBeDefined();
    const mediaUsageRoute = expectDefined(route);

    await expect(
      readRouteOptions(mediaUsageRoute).beforeLoad?.({
        context: {
          auth: {
            getUser: () => ({
              roles: ['custom_role'],
              permissionActions: ['media.read', 'media.update'],
              assignedModules: ['media'],
            }),
          },
        },
        location: { href: '/admin/media/asset-1/usage' },
      })
    ).resolves.toBeUndefined();
  });

  it('builds server route factories without requiring app-local route composition', () => {
    const routeFactories = getServerRouteFactories({
      bindings,
      adminResources,
      diagnostics: vi.fn(),
    });

    expect(
      routeFactories.some(
        (factory) => readRouteOptions(factory({ id: 'root' } as never)).path === '/auth/login'
      )
    ).toBe(true);
    expect(
      routeFactories.some(
        (factory) => readRouteOptions(factory({ id: 'root' } as never)).path === '/account'
      )
    ).toBe(true);
  });

  it('maps plugin guards onto canonical account-ui guards', () => {
    expect(mapPluginGuardToAccountGuard('content.read')).toBe('content');
    expect(mapPluginGuardToAccountGuard('content.create')).toBe('contentCreate');
    expect(mapPluginGuardToAccountGuard('content.updateMetadata')).toBe('contentDetail');
    expect(mapPluginGuardToAccountGuard('content.updatePayload')).toBe('contentDetail');
    expect(mapPluginGuardToAccountGuard(undefined)).toBeNull();
  });

  it('normalizes IAM, organization, and role detail tabs to canonical search values', () => {
    expect(normalizeIamTab('governance')).toBe('governance');
    expect(normalizeIamTab('dsr')).toBe('dsr');
    expect(normalizeIamTab('deletion-rules')).toBe('deletion-rules');
    expect(normalizeIamTab('anything-else')).toBe('rights');

    expect(normalizeOrganizationDetailTab('memberships')).toBe('memberships');
    expect(normalizeOrganizationDetailTab('anything-else')).toBe('organization');

    expect(normalizeRoleDetailTab('permissions')).toBe('permissions');
    expect(normalizeRoleDetailTab('assignments')).toBe('assignments');
    expect(normalizeRoleDetailTab('sync')).toBe('sync');
    expect(normalizeRoleDetailTab('anything-else')).toBe('general');
  });

  it('rejects unsupported plugin guards through the client route factory entry points', () => {
    const diagnostics = vi.fn();

    expect(() =>
      getClientRouteFactories({
        bindings,
        plugins: [
          {
            id: 'client-unsupported',
            displayName: 'Client unsupported',
            routes: [
              {
                id: 'client.unsupported',
                path: '/plugins/client-unsupported',
                guard: 'unsupported.guard' as never,
                component: () => 'unsupported',
              },
            ],
          },
        ],
        diagnostics,
      })
    ).toThrow('plugin_guardrail_unsupported_binding:client-unsupported:client.unsupported:guard');
    expect(diagnostics).not.toHaveBeenCalled();
  });

  it('keeps supported client route factories silent by default when no diagnostics hook is injected', () => {
    const routeFactories = getClientRouteFactories({
      bindings,
      plugins: [
        {
          id: 'silent-plugin',
          displayName: 'Silent plugin',
          routes: [
            {
              id: 'silent.unsupported',
              path: '/plugins/silent-plugin',
              guard: 'content.read',
              component: () => 'silent',
            },
          ],
        },
      ],
    });

    expect(routeFactories.length).toBeGreaterThan(0);
  });

  it('threads a default diagnostics hook through the server route factory entry point', () => {
    getServerRouteFactories({ bindings });

    expect(createAccountUiRouteGuardMock).toHaveBeenCalledWith(
      'account',
      expect.any(Function),
      '/account'
    );
  });

  it('registers the history route path when an admin resource declares a history view', () => {
    const resourceWithHistory = {
      resourceId: 'custom.reports',
      basePath: 'reports',
      titleKey: 'reports.title',
      guard: 'adminRoles',
      views: {
        list: { bindingKey: 'adminRoles' },
        create: { bindingKey: 'adminRoleCreate' },
        detail: { bindingKey: 'adminRoleDetail' },
        history: { bindingKey: 'adminRoles' },
      },
    } as const;

    const routeFactories = createUiRouteFactories(bindings as never, {
      adminResources: [resourceWithHistory],
    });
    const rootRoute = { id: 'root' };
    const paths = routeFactories.map((factory) =>
      String(readRouteOptions(factory(rootRoute as never)).path)
    );

    expect(paths).toContain('/admin/reports/$roleId/history');
  });
});
