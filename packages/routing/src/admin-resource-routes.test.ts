import { beforeEach, describe, expect, it, vi } from 'vitest';

const guardSpies = vi.hoisted(() => ({
  content: vi.fn(async () => undefined),
  contentCreate: vi.fn(async () => undefined),
  contentDetail: vi.fn(async () => undefined),
  media: vi.fn(async () => undefined),
  adminUsers: vi.fn(async () => undefined),
  adminUserCreate: vi.fn(async () => undefined),
  adminUserDetail: vi.fn(async () => undefined),
  adminOrganizations: vi.fn(async () => undefined),
  adminOrganizationCreate: vi.fn(async () => undefined),
  adminOrganizationDetail: vi.fn(async () => undefined),
  appTexts: vi.fn(async () => undefined),
  adminInstances: vi.fn(async () => undefined),
  adminRoles: vi.fn(async () => undefined),
  adminRoleDetail: vi.fn(async () => undefined),
  adminGroups: vi.fn(async () => undefined),
  adminGroupCreate: vi.fn(async () => undefined),
  adminGroupDetail: vi.fn(async () => undefined),
  adminLegalTexts: vi.fn(async () => undefined),
  adminLegalTextCreate: vi.fn(async () => undefined),
  adminLegalTextDetail: vi.fn(async () => undefined),
}));

const createAccountUiRouteGuardMock = vi.hoisted(() =>
  vi.fn((guardKey: keyof typeof guardSpies) => guardSpies[guardKey])
);

type GuardKey = keyof typeof guardSpies;

const createRouteMock = vi.hoisted(() =>
  vi.fn((options: Record<string, unknown>) => ({
    options,
  }))
);

const redirectMock = vi.hoisted(() =>
  vi.fn((options: Record<string, unknown>) => ({ ...options, __redirect: true }))
);

vi.mock('@tanstack/react-router', () => ({
  createRoute: createRouteMock,
  redirect: redirectMock,
}));

vi.mock('./account-ui.routes.js', () => ({
  createAccountUiRouteGuard: createAccountUiRouteGuardMock,
}));

import {
  createAdminResourceRouteFactories,
  createLegacyContentAliasFactories,
} from './admin-resource-routes.js';
import type { AppRouteBindings } from './app.routes.shared.js';
import type { AdminResourceDefinition, ContentListSearchParamDefinition } from '@sva/plugin-sdk';

type RouteOptionsUnderTest = {
  path?: string;
  getParentRoute?: () => unknown;
  beforeLoad?: (options: unknown) => Promise<void> | void;
  component?: () => unknown;
  validateSearch?: (search: Record<string, unknown>) => Record<string, unknown>;
};

const bindings: AppRouteBindings = {
  home: () => 'home',
  account: () => 'account',
  accountPrivacy: () => 'accountPrivacy',
  content: () => 'content',
  contentCreate: () => 'contentCreate',
  contentDetail: () => 'contentDetail',
  media: () => 'media',
  adminMedia: () => 'adminMedia',
  mediaUsage: () => 'mediaUsage',
  newsList: () => 'newsList',
  newsDetail: () => 'newsDetail',
  newsEditor: () => 'newsEditor',
  eventsList: () => 'eventsList',
  eventsDetail: () => 'eventsDetail',
  eventsEditor: () => 'eventsEditor',
  genericItemsList: () => 'genericItemsList',
  genericItemsDetail: () => 'genericItemsDetail',
  genericItemsEditor: () => 'genericItemsEditor',
  poiList: () => 'poiList',
  poiDetail: () => 'poiDetail',
  poiEditor: () => 'poiEditor',
  accountPrivacyDetail: () => 'accountPrivacyDetail',
  surveysList: () => 'surveysList',
  surveysDetail: () => 'surveysDetail',
  surveysEditor: () => 'surveysEditor',
  categories: () => 'categories',
  interfaces: () => 'interfaces',
  changelog: () => 'changelog',
  help: () => 'help',
  support: () => 'support',
  license: () => 'license',
  adminUsers: () => 'adminUsers',
  adminUserCreate: () => 'adminUserCreate',
  adminUserDetail: () => 'adminUserDetail',
  adminOrganizations: () => 'adminOrganizations',
  adminOrganizationCreate: () => 'adminOrganizationCreate',
  adminOrganizationDetail: () => 'adminOrganizationDetail',
  adminInstances: () => 'adminInstances',
  adminInstanceCreate: () => 'adminInstanceCreate',
  adminInstanceDetail: () => 'adminInstanceDetail',
  adminTemplates: () => 'adminTemplates',
  appTexts: () => 'appTexts',
  appConfiguration: () => 'appConfiguration',
  adminAppTranslations: () => 'adminAppTranslations',
  adminRoles: () => 'adminRoles',
  adminRoleCreate: () => 'adminRoleCreate',
  adminRoleDetail: () => 'adminRoleDetail',
  adminGroups: () => 'adminGroups',
  adminGroupCreate: () => 'adminGroupCreate',
  adminGroupDetail: () => 'adminGroupDetail',
  adminLegalTexts: () => 'adminLegalTexts',
  adminLegalTextCreate: () => 'adminLegalTextCreate',
  adminLegalTextDetail: () => 'adminLegalTextDetail',
  adminIam: () => 'adminIam',
  modules: () => 'modules',
  moduleDetail: () => 'moduleDetail',
  monitoring: () => 'monitoring',
  adminApiPhase1Test: () => 'adminApiPhase1Test',
};

const specializedBindings = bindings;

const readRouteOptions = (route: unknown): RouteOptionsUnderTest =>
  (route as { options: RouteOptionsUnderTest }).options;

function expectDefined<T>(value: T | undefined): T {
  expect(value).toBeDefined();
  return value as T;
}

describe('admin resource routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    {
      guard: 'content',
      resourceId: 'content',
      basePath: 'content',
      titleKey: 'content.title',
      views: {
        list: { bindingKey: 'content' },
        create: { bindingKey: 'contentCreate' },
        detail: { bindingKey: 'contentDetail' },
      },
      expectedPaths: ['/admin/content', '/admin/content/new', '/admin/content/$id'],
      expectedGuards: ['content', 'contentCreate', 'contentDetail'],
    },
    {
      guard: 'media',
      resourceId: 'host.media',
      basePath: 'media',
      titleKey: 'media.title',
      views: {
        list: { bindingKey: 'adminMedia' },
        create: { bindingKey: 'adminMedia' },
        detail: { bindingKey: 'adminMedia' },
      },
      expectedPaths: ['/admin/media', '/admin/media/new', '/admin/media/$mediaId'],
      expectedGuards: ['media', 'media', 'media'],
    },
    {
      guard: 'adminUsers',
      resourceId: 'iam.users',
      basePath: 'users',
      titleKey: 'iam.users.title',
      views: {
        list: { bindingKey: 'adminUsers' },
        create: { bindingKey: 'adminUserCreate' },
        detail: { bindingKey: 'adminUserDetail' },
      },
      expectedPaths: ['/admin/users', '/admin/users/new', '/admin/users/$userId'],
      expectedGuards: ['adminUsers', 'adminUserCreate', 'adminUserDetail'],
    },
    {
      guard: 'adminOrganizations',
      resourceId: 'iam.organizations',
      basePath: 'organizations',
      titleKey: 'iam.organizations.title',
      views: {
        list: { bindingKey: 'adminOrganizations' },
        create: { bindingKey: 'adminOrganizationCreate' },
        detail: { bindingKey: 'adminOrganizationDetail' },
      },
      expectedPaths: [
        '/admin/organizations',
        '/admin/organizations/new',
        '/admin/organizations/$organizationId',
      ],
      expectedGuards: ['adminOrganizations', 'adminOrganizationCreate', 'adminOrganizationDetail'],
    },
    {
      guard: 'adminInstances',
      resourceId: 'iam.instances',
      basePath: 'instances',
      titleKey: 'iam.instances.title',
      views: {
        list: { bindingKey: 'adminInstances' },
        create: { bindingKey: 'adminInstanceCreate' },
        detail: { bindingKey: 'adminInstanceDetail' },
      },
      expectedPaths: ['/admin/instances', '/admin/instances/new', '/admin/instances/$instanceId'],
      expectedGuards: ['adminInstances', 'adminInstances', 'adminInstances'],
    },
    {
      guard: 'adminRoles',
      resourceId: 'iam.roles',
      basePath: 'roles',
      titleKey: 'iam.roles.title',
      views: {
        list: { bindingKey: 'adminRoles' },
        create: { bindingKey: 'adminRoleCreate' },
        detail: { bindingKey: 'adminRoleDetail' },
        history: { bindingKey: 'adminRoles' },
      },
      expectedPaths: [
        '/admin/roles',
        '/admin/roles/new',
        '/admin/roles/$roleId',
        '/admin/roles/$roleId/history',
      ],
      expectedGuards: ['adminRoles', 'adminRoles', 'adminRoleDetail', 'adminRoles'],
    },
    {
      guard: 'adminGroups',
      resourceId: 'iam.groups',
      basePath: 'groups',
      titleKey: 'iam.groups.title',
      views: {
        list: { bindingKey: 'adminGroups' },
        create: { bindingKey: 'adminGroupCreate' },
        detail: { bindingKey: 'adminGroupDetail' },
      },
      expectedPaths: ['/admin/groups', '/admin/groups/new', '/admin/groups/$groupId'],
      expectedGuards: ['adminGroups', 'adminGroupCreate', 'adminGroupDetail'],
    },
    {
      guard: 'adminLegalTexts',
      resourceId: 'iam.legal-texts',
      basePath: 'legal-texts',
      titleKey: 'iam.legal-texts.title',
      views: {
        list: { bindingKey: 'adminLegalTexts' },
        create: { bindingKey: 'adminLegalTextCreate' },
        detail: { bindingKey: 'adminLegalTextDetail' },
      },
      expectedPaths: [
        '/admin/legal-texts',
        '/admin/legal-texts/new',
        '/admin/legal-texts/$legalTextVersionId',
      ],
      expectedGuards: ['adminLegalTexts', 'adminLegalTextCreate', 'adminLegalTextDetail'],
    },
  ] as const)('maps %s routes to the expected account-ui guards', async (resource) => {
    const routeFactories = createAdminResourceRouteFactories(bindings, [resource]);
    const rootRoute = { id: 'root' };
    const routes = routeFactories.map((factory) => factory(rootRoute as never));
    const routeOptions = routes.map((route) => readRouteOptions(route));
    const expectedPaths =
      resource.resourceId === 'content'
        ? resource.expectedPaths
        : ['/admin/content', '/admin/content/new', '/admin/content/$id', ...resource.expectedPaths];
    const expectedGuards: readonly GuardKey[] =
      resource.resourceId === 'content'
        ? resource.expectedGuards
        : ['content', 'contentCreate', 'contentDetail', ...resource.expectedGuards];

    expect(routeOptions.map((route) => route.path)).toEqual(expectedPaths);
    expect(createAccountUiRouteGuardMock.mock.calls.map(([guardKey]) => guardKey)).toEqual(
      expectedGuards
    );

    for (const route of routeOptions) {
      await route.beforeLoad?.({ href: String(route.path) });
      expect(route.getParentRoute?.()).toBe(rootRoute);
    }

    for (const guardKey of expectedGuards) {
      expect(guardSpies[guardKey]).toHaveBeenCalledWith(
        expect.objectContaining({
          href: expect.any(String),
          context: { auth: { getUser: expect.any(Function) } },
        })
      );
    }
  });

  it('redirects to insufficient-role when a host admin resource requires an unassigned module', async () => {
    const factory = createAdminResourceRouteFactories(bindings, [
      {
        resourceId: 'host.media',
        basePath: 'media',
        titleKey: 'media.title',
        guard: 'media',
        moduleId: 'media',
        permissions: {
          list: ['media.read'],
        },
        views: {
          list: { bindingKey: 'media' },
          create: { bindingKey: 'media' },
          detail: { bindingKey: 'media' },
        },
      },
    ]).find((candidate) => {
      const route = candidate({ id: 'root' } as never);
      return readRouteOptions(route).path === '/admin/media';
    });

    expect(factory).toBeDefined();
    const route = factory({ id: 'root' } as never);
    const beforeLoad = readRouteOptions(route).beforeLoad;

    await expect(
      beforeLoad?.({
        href: '/admin/media',
        context: {
          auth: {
            getUser: async () => ({ assignedModules: ['news'], permissionActions: ['media.read'] }),
          },
        },
      })
    ).rejects.toMatchObject({ href: '/?error=auth.insufficientRole', __redirect: true });
  });

  it('redirects to insufficient-role when a host admin resource requires a missing permission', async () => {
    const factory = createAdminResourceRouteFactories(bindings, [
      {
        resourceId: 'host.media',
        basePath: 'media',
        titleKey: 'media.title',
        guard: 'media',
        moduleId: 'media',
        permissions: {
          list: ['media.read'],
          create: ['media.create'],
          detail: ['media.read'],
        },
        views: {
          list: { bindingKey: 'media' },
          create: { bindingKey: 'media' },
          detail: { bindingKey: 'media' },
        },
      },
    ]).find((candidate) => {
      const route = candidate({ id: 'root' } as never);
      return readRouteOptions(route).path === '/admin/media/new';
    });

    expect(factory).toBeDefined();
    const route = expectDefined(factory)({ id: 'root' } as never);
    const beforeLoad = readRouteOptions(route).beforeLoad;

    await expect(
      beforeLoad?.({
        href: '/admin/media/new',
        context: {
          auth: {
            getUser: async () => ({
              assignedModules: ['media'],
              permissionActions: ['media.read'],
            }),
          },
        },
      })
    ).rejects.toMatchObject({ href: '/?error=auth.insufficientRole', __redirect: true });
  });

  it('allows host admin resources when assigned modules and required permissions are both satisfied', async () => {
    const factory = createAdminResourceRouteFactories(bindings, [
      {
        resourceId: 'host.media',
        basePath: 'media',
        titleKey: 'media.title',
        guard: 'adminInstances',
        moduleId: 'media',
        permissions: {
          list: ['media.read'],
        },
        views: {
          list: { bindingKey: 'media' },
          create: { bindingKey: 'media' },
          detail: { bindingKey: 'media' },
        },
      },
    ]).find((candidate) => {
      const route = candidate({ id: 'root' } as never);
      return readRouteOptions(route).path === '/admin/media';
    });

    expect(factory).toBeDefined();
    const route = expectDefined(factory)({ id: 'root' } as never);
    const beforeLoad = readRouteOptions(route).beforeLoad;

    await expect(
      beforeLoad?.({
        href: '/admin/media',
        context: {
          auth: {
            getUser: async () => ({
              assignedModules: ['media'],
              permissionActions: ['media.read'],
            }),
          },
        },
      })
    ).resolves.toBeUndefined();
  });

  it('materializes specialized content ui bindings inside host-owned admin routes', () => {
    const routeFactories = createAdminResourceRouteFactories(specializedBindings, [
      {
        resourceId: 'news.content',
        basePath: 'news',
        titleKey: 'news.navigation.title',
        guard: 'content',
        views: {
          list: { bindingKey: 'content' },
          create: { bindingKey: 'contentCreate' },
          detail: { bindingKey: 'contentDetail' },
        },
        contentUi: {
          contentType: 'news.article',
          bindings: {
            list: { bindingKey: 'newsList' },
            detail: { bindingKey: 'newsDetail' },
            editor: { bindingKey: 'newsEditor' },
          },
        },
      } as never,
    ]);
    const rootRoute = { id: 'root' };
    const routeMap = new Map(
      routeFactories
        .map((factory) => factory(rootRoute as never))
        .map((route) => readRouteOptions(route))
        .map((route) => [String(route.path), route])
    );

    expect(routeMap.has('/admin/news')).toBe(false);
    expect(routeMap.get('/admin/news/new')?.component?.()).toBe('newsEditor');
    expect(routeMap.get('/admin/news/$id')?.component?.()).toBe('newsDetail');
  });

  it('falls back to host-owned content bindings when specialized content ui bindings are omitted', () => {
    const routeFactories = createAdminResourceRouteFactories(specializedBindings, [
      {
        resourceId: 'news.content',
        basePath: 'news',
        titleKey: 'news.navigation.title',
        guard: 'content',
        views: {
          list: { bindingKey: 'content' },
          create: { bindingKey: 'contentCreate' },
          detail: { bindingKey: 'contentDetail' },
        },
        contentUi: {
          contentType: 'news.article',
          bindings: {
            list: { bindingKey: 'newsList' },
          },
        },
      } as never,
    ]);
    const rootRoute = { id: 'root' };
    const routeMap = new Map(
      routeFactories
        .map((factory) => factory(rootRoute as never))
        .map((route) => readRouteOptions(route))
        .map((route) => [String(route.path), route])
    );

    expect(routeMap.has('/admin/news')).toBe(false);
    expect(routeMap.get('/admin/news/new')?.component?.()).toBe('contentCreate');
    expect(routeMap.get('/admin/news/$id')?.component?.()).toBe('contentDetail');
  });

  it('normalizes declared list search params for admin resources with list capabilities', () => {
    const routeFactories = createAdminResourceRouteFactories(bindings, [
      {
        resourceId: 'news.content',
        basePath: 'news',
        titleKey: 'news.navigation.title',
        guard: 'content',
        views: {
          list: { bindingKey: 'content' },
          create: { bindingKey: 'contentCreate' },
          detail: { bindingKey: 'contentDetail' },
        },
        capabilities: {
          list: {
            pagination: { defaultPageSize: 25, pageSizeOptions: [10, 25, 50] },
            search: { param: 'q' },
          },
        },
      } as never,
    ]);
    const rootRoute = { id: 'root' };
    const listRoute = routeFactories
      .map((factory) => factory(rootRoute as never))
      .map((route) => readRouteOptions(route))
      .find((route) => route.path === '/admin/news');

    expect(listRoute?.validateSearch?.({ q: 'news', page: '2', pageSize: '50' })).toEqual({
      filters: {},
      page: 2,
      pageSize: 50,
      search: 'news',
      sort: undefined,
    });
  });

  it('preserves the dynamic content type on the host-owned content list route', () => {
    // Plugins declare the search params the host content list keeps for their content type.
    const pluginResource = (
      pluginId: string,
      contentType: string,
      searchParams: readonly ContentListSearchParamDefinition[]
    ): AdminResourceDefinition => ({
      resourceId: `${pluginId}.content`,
      basePath: pluginId,
      titleKey: `${pluginId}.title`,
      guard: 'content',
      views: {
        list: { bindingKey: 'content' },
        create: { bindingKey: 'contentCreate' },
        detail: { bindingKey: 'contentDetail' },
      },
      contentUi: { contentType, hostContentList: { searchParams } },
    });
    const routeFactories = createAdminResourceRouteFactories(bindings, [
      pluginResource('faq', 'faq.faq', [{ param: 'languageCode', format: 'lowercase' }]),
      pluginResource('vouchers', 'vouchers.voucher', [{ param: 'poiId', format: 'numeric-id' }]),
      pluginResource('jobs', 'jobs.job', [
        { param: 'employmentType' },
        { param: 'visible' },
        { param: 'temporal' },
        { param: 'principal', values: ['user', 'organization'] },
      ]),
      pluginResource('construction-sites', 'construction-sites.construction-site', [
        { param: 'category' },
        { param: 'dateStart' },
        { param: 'dateEnd' },
      ]),
      {
        resourceId: 'content',
        basePath: 'content',
        titleKey: 'content.title',
        guard: 'content',
        views: {
          list: { bindingKey: 'content' },
          create: { bindingKey: 'contentCreate' },
          detail: { bindingKey: 'contentDetail' },
        },
        capabilities: {
          list: {
            sorting: {
              fields: [
                { id: 'title', bindingKey: 'title', labelKey: 'content.title' },
                { id: 'updatedAt', bindingKey: 'updatedAt', labelKey: 'content.updatedAt' },
              ],
              defaultField: 'updatedAt',
              defaultDirection: 'desc',
            },
            pagination: { defaultPageSize: 25, pageSizeOptions: [25, 50] },
          },
        },
      },
    ]);
    const rootRoute = { id: 'root' };
    const listRoute = routeFactories
      .map((factory) => factory(rootRoute as never))
      .map((route) => readRouteOptions(route))
      .find((route) => route.path === '/admin/content');

    expect(listRoute?.validateSearch?.({ view: 'map', page: 3 })).toMatchObject({
      view: 'map',
      page: 3,
    });
    expect(listRoute?.validateSearch?.({ view: 'invalid' })).not.toHaveProperty('view');
    expect(listRoute?.validateSearch?.({ type: 'cockpit-cards.cockpit-card' })).toMatchObject({
      type: 'cockpit-cards.cockpit-card',
      sort: undefined,
    });
    expect(listRoute?.validateSearch?.({ type: 'faq.faq', sort: 'title' })).toMatchObject({
      sort: { field: 'title', direction: 'asc' },
    });
    const requestedSort = { field: 'title', direction: 'asc' } as const;
    expect(listRoute?.validateSearch?.({ type: 'faq.faq', sort: requestedSort, page: 2 })).toMatchObject({
      sort: requestedSort,
      page: 2,
    });
    expect(listRoute?.validateSearch?.({ sortBy: 'title', sortDirection: 'desc' })).toMatchObject({
      sort: { field: 'title', direction: 'desc' },
    });

    expect(
      listRoute?.validateSearch?.({
        type: '  faq.faq  ',
        languageCode: ' DE-de ',
        page: '2',
        ignored: 'value',
      })
    ).toEqual({
      filters: {},
      page: 2,
      pageSize: 25,
      search: undefined,
      sort: undefined,
      type: 'faq.faq',
      languageCode: 'de-de',
    });
    expect(
      listRoute?.validateSearch?.({ type: 'vouchers.voucher', poiId: ' 33394 ' })
    ).toMatchObject({ type: 'vouchers.voucher', poiId: '33394' });
    // A number is dropped too. That is current behaviour, not a requirement: the router parses a
    // hand-typed `?poiId=33394` as a number, while app links send the string. Accepting numbers
    // and booleans would also make `?visible=true` work for jobs.
    for (const poiId of ['other', [], 33394])
      expect(listRoute?.validateSearch?.({ type: 'vouchers.voucher', poiId })).not.toHaveProperty(
        'poiId'
      );
    expect(
      listRoute?.validateSearch?.({ type: 'news.article', poiId: '33394' })
    ).not.toHaveProperty('poiId');
    expect(
      listRoute?.validateSearch?.({
        type: 'construction-sites.construction-site',
        category: ' Verkehr ',
        dateStart: '2026-11-01',
        dateEnd: '2026-12-31',
      })
    ).toMatchObject({
      type: 'construction-sites.construction-site',
      category: 'Verkehr',
      dateStart: '2026-11-01',
      dateEnd: '2026-12-31',
    });
    expect(
      listRoute?.validateSearch?.({
        type: 'news.article',
        category: 'Verkehr',
        dateStart: '2026-11-01',
      })
    ).not.toHaveProperty('category');
    expect(
      listRoute?.validateSearch?.({
        type: 'jobs.job',
        employmentType: ' Vollzeit ',
        visible: 'false',
        temporal: 'planned',
      })
    ).toMatchObject({
      type: 'jobs.job',
      employmentType: 'Vollzeit',
      visible: 'false',
      temporal: 'planned',
    });
    for (const principal of ['user', 'organization'])
      expect(listRoute?.validateSearch?.({ type: 'jobs.job', principal })).toHaveProperty(
        'principal',
        principal
      );
    for (const principal of ['invalid', ['user'], 1])
      expect(listRoute?.validateSearch?.({ type: 'jobs.job', principal })).not.toHaveProperty(
        'principal'
      );
    expect(
      listRoute?.validateSearch?.({ type: 'news.article', principal: 'user' })
    ).not.toHaveProperty('principal');
    expect(listRoute?.validateSearch?.({ type: [], page: '1' })).not.toHaveProperty('type');
    expect(
      listRoute?.validateSearch?.({ type: 'news.article', languageCode: 'de', page: '1' })
    ).not.toHaveProperty('languageCode');
  });

  it('redirects legacy content aliases using href and location.href fallbacks', () => {
    const routeFactories = createLegacyContentAliasFactories();
    const rootRoute = { id: 'root' };
    const routes = routeFactories.map((factory) => factory(rootRoute as never));
    const routeMap = new Map(routes.map((route) => [String(readRouteOptions(route).path), route]));

    expect(() =>
      readRouteOptions(routeMap.get('/content')).beforeLoad?.({
        location: { href: '/content?page=3' },
      })
    ).toThrow(expect.objectContaining({ href: '/admin/content?page=3', __redirect: true }));
    expect(() =>
      readRouteOptions(routeMap.get('/content/new')).beforeLoad?.({ href: '/content/new' })
    ).toThrow(expect.objectContaining({ href: '/admin/content/new', __redirect: true }));
    expect(() => readRouteOptions(routeMap.get('/content/$contentId')).beforeLoad?.({})).toThrow(
      expect.objectContaining({ href: '/admin/content', __redirect: true })
    );
    expect(() =>
      readRouteOptions(routeMap.get('/content/$contentId')).beforeLoad?.({ href: '/unexpected' })
    ).toThrow(expect.objectContaining({ href: '/admin/content', __redirect: true }));
    expect(readRouteOptions(routeMap.get('/content')).getParentRoute?.()).toBe(rootRoute);
    expect(readRouteOptions(routeMap.get('/content')).component?.()).toBeNull();
    expect(readRouteOptions(routeMap.get('/content')).staticData?.documentation).toEqual({
      kind: 'excluded',
      reason: 'technical',
    });
  });

  it('rejects unknown admin resource binding keys before route creation', () => {
    expect(() =>
      createAdminResourceRouteFactories(bindings, [
        {
          resourceId: 'news.entries',
          basePath: 'news',
          titleKey: 'news.title',
          guard: 'content',
          views: {
            list: { bindingKey: 'unknownListBinding' },
            create: { bindingKey: 'contentCreate' },
            detail: { bindingKey: 'contentDetail' },
          },
        },
      ])
    ).toThrow('unknown_admin_resource_binding_key:news.entries:list:unknownListBinding');
  });

  it('rejects unknown specialized content ui binding keys before route creation', () => {
    expect(() =>
      createAdminResourceRouteFactories(bindings, [
        {
          resourceId: 'news.entries',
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
            bindings: {
              list: { bindingKey: 'unknownListBinding' as never },
            },
          },
        },
      ])
    ).toThrow('unknown_admin_resource_binding_key:news.entries:contentUi.list:unknownListBinding');
  });

  it('rejects prototype property binding keys before route creation', () => {
    expect(() =>
      createAdminResourceRouteFactories(bindings, [
        {
          resourceId: 'news.entries',
          basePath: 'news',
          titleKey: 'news.title',
          guard: 'content',
          views: {
            list: { bindingKey: 'toString' as never },
            create: { bindingKey: 'contentCreate' },
            detail: { bindingKey: 'contentDetail' },
          },
        },
      ])
    ).toThrow('unknown_admin_resource_binding_key:news.entries:list:toString');
  });

  it('rejects missing admin resource binding keys before route creation', () => {
    expect(() =>
      createAdminResourceRouteFactories(bindings, [
        {
          resourceId: 'news.entries',
          basePath: 'news',
          titleKey: 'news.title',
          guard: 'content',
          views: {
            list: { bindingKey: undefined as never },
            create: { bindingKey: 'contentCreate' },
            detail: { bindingKey: 'contentDetail' },
          },
        },
      ])
    ).toThrow('unknown_admin_resource_binding_key:news.entries:list:');
  });

  it('rejects unsupported admin detail bindings after key validation', () => {
    expect(() =>
      createAdminResourceRouteFactories(bindings, [
        {
          resourceId: 'news.entries',
          basePath: 'news',
          titleKey: 'news.title',
          guard: 'content',
          views: {
            list: { bindingKey: 'content' },
            create: { bindingKey: 'contentCreate' },
            detail: { bindingKey: 'help' as never },
          },
        },
      ])
    ).toThrow('unsupported_admin_resource_detail_binding:help');
  });

  it('does not inject the core content admin resource twice when it is already provided', () => {
    const routeFactories = createAdminResourceRouteFactories(bindings, [
      {
        resourceId: 'content',
        basePath: 'content',
        titleKey: 'content.title',
        guard: 'content',
        views: {
          list: { bindingKey: 'content' },
          create: { bindingKey: 'contentCreate' },
          detail: { bindingKey: 'contentDetail' },
        },
      },
    ]);
    const rootRoute = { id: 'root' };
    const paths = routeFactories.map((factory) =>
      String(readRouteOptions(factory(rootRoute as never)).path)
    );

    expect(paths).toEqual(['/admin/content', '/admin/content/new', '/admin/content/$id']);
  });

  it('derives legacy content redirects from the registered content base path', () => {
    const routeFactories = createLegacyContentAliasFactories([
      {
        resourceId: 'content',
        basePath: 'editorial-content',
        titleKey: 'content.title',
        guard: 'content',
        views: {
          list: { bindingKey: 'content' },
          create: { bindingKey: 'contentCreate' },
          detail: { bindingKey: 'contentDetail' },
        },
      },
    ]);
    const rootRoute = { id: 'root' };
    const routes = routeFactories.map((factory) => factory(rootRoute as never));
    const routeMap = new Map(routes.map((route) => [String(readRouteOptions(route).path), route]));

    expect(() =>
      readRouteOptions(routeMap.get('/content')).beforeLoad?.({ href: '/content?page=1' })
    ).toThrow(
      expect.objectContaining({ href: '/admin/editorial-content?page=1', __redirect: true })
    );
    expect(() =>
      readRouteOptions(routeMap.get('/content/new')).beforeLoad?.({
        href: '/content/new?mode=copy',
      })
    ).toThrow(
      expect.objectContaining({ href: '/admin/editorial-content/new?mode=copy', __redirect: true })
    );
    expect(() =>
      readRouteOptions(routeMap.get('/content/$contentId')).beforeLoad?.({
        href: '/content/content-7',
      })
    ).toThrow(
      expect.objectContaining({ href: '/admin/editorial-content/content-7', __redirect: true })
    );
  });

  it('does not create legacy plugin CRUD aliases for unified content overview resources', () => {
    const routeFactories = createLegacyContentAliasFactories([
      {
        resourceId: 'news.content',
        basePath: 'news',
        titleKey: 'news.title',
        guard: 'content',
        views: {
          list: { bindingKey: 'newsList' },
          create: { bindingKey: 'newsEditor' },
          detail: { bindingKey: 'newsDetail' },
        },
        contentUi: {
          contentType: 'news.article',
          bindings: {
            list: { bindingKey: 'newsList' },
            detail: { bindingKey: 'newsDetail' },
            editor: { bindingKey: 'newsEditor' },
          },
        },
      },
      {
        resourceId: 'poi.content',
        basePath: 'poi',
        titleKey: 'poi.title',
        guard: 'content',
        views: {
          list: { bindingKey: 'poiList' },
          create: { bindingKey: 'poiEditor' },
          detail: { bindingKey: 'poiDetail' },
        },
        contentUi: {
          contentType: 'poi.point-of-interest',
          bindings: {
            list: { bindingKey: 'poiList' },
            detail: { bindingKey: 'poiDetail' },
            editor: { bindingKey: 'poiEditor' },
          },
        },
      },
    ] as never);
    const rootRoute = { id: 'root' };
    const routes = routeFactories.map((factory) => factory(rootRoute as never));
    const routeMap = new Map(routes.map((route) => [String(readRouteOptions(route).path), route]));

    expect(routeMap.has('/plugins/news')).toBe(false);
    expect(routeMap.has('/plugins/news/new')).toBe(false);
    expect(routeMap.has('/plugins/poi/$contentId')).toBe(false);
  });

  it('keeps legacy plugin CRUD aliases for classic plugin-owned content resources without content ui contracts', () => {
    const routeFactories = createLegacyContentAliasFactories([
      {
        resourceId: 'news.content',
        basePath: 'news',
        titleKey: 'news.title',
        guard: 'content',
        views: {
          list: { bindingKey: 'newsList' },
          create: { bindingKey: 'newsEditor' },
          detail: { bindingKey: 'newsDetail' },
        },
      },
    ] as never);
    const rootRoute = { id: 'root' };
    const routes = routeFactories.map((factory) => factory(rootRoute as never));
    const routeMap = new Map(routes.map((route) => [String(readRouteOptions(route).path), route]));

    expect(() =>
      readRouteOptions(routeMap.get('/plugins/news')).beforeLoad?.({ href: '/plugins/news?page=2' })
    ).toThrow(expect.objectContaining({ href: '/admin/news?page=2', __redirect: true }));
    expect(() =>
      readRouteOptions(routeMap.get('/plugins/news/new')).beforeLoad?.({
        href: '/plugins/news/new',
      })
    ).toThrow(expect.objectContaining({ href: '/admin/news/new', __redirect: true }));
    expect(() =>
      readRouteOptions(routeMap.get('/plugins/news/$contentId')).beforeLoad?.({
        href: '/plugins/news/news-7?tab=history',
      })
    ).toThrow(
      expect.objectContaining({ href: '/admin/news/news-7?tab=history', __redirect: true })
    );
  });

  it('keeps the host-owned content overview list route when the core content resource declares a content ui contract', () => {
    const routeFactories = createAdminResourceRouteFactories(specializedBindings, [
      {
        resourceId: 'content',
        basePath: 'content',
        titleKey: 'content.title',
        guard: 'content',
        views: {
          list: { bindingKey: 'content' },
          create: { bindingKey: 'contentCreate' },
          detail: { bindingKey: 'contentDetail' },
        },
        contentUi: {
          contentType: 'content.generic',
          bindings: {
            list: { bindingKey: 'newsList' },
            detail: { bindingKey: 'newsDetail' },
            editor: { bindingKey: 'newsEditor' },
          },
        },
      } as never,
    ]);
    const rootRoute = { id: 'root' };
    const routeMap = new Map(
      routeFactories
        .map((factory) => factory(rootRoute as never))
        .map((route) => readRouteOptions(route))
        .map((route) => [String(route.path), route])
    );

    expect(routeMap.get('/admin/content')?.component?.()).toBe('newsList');
    expect(routeMap.get('/admin/content/new')?.component?.()).toBe('newsEditor');
    expect(routeMap.get('/admin/content/$id')?.component?.()).toBe('newsDetail');
  });
});
