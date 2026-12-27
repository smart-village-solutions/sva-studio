import { describe, expect, it } from 'vitest';

import {
  createAdminResourceRegistry,
  createBuildTimeRegistry,
  createContentTypeRegistry,
  createPluginActionRegistry,
  createPluginAuditEventRegistry,
  createPluginExternalInterfaceTypeRegistry,
  createPluginExportProfileRegistry,
  createPluginImportProfileRegistry,
  createPluginJobTypeRegistry,
  createPluginModuleIamRegistry,
  createPluginGuardrailError,
  createPluginPermissionRegistry,
  createPluginRegistry,
  collectPluginAccessTransitionDiagnostics,
  definePluginActions,
  definePluginAdminResources,
  definePluginAuditEvents,
  definePluginExternalInterfaceTypes,
  definePluginExportProfiles,
  definePluginImportProfiles,
  definePluginJobTypes,
  definePluginModuleIamContract,
  definePluginContentTypes,
  definePluginPermissions,
  getContentTypeDefinition,
  mergeAdminResourceDefinitions,
  mergePluginActions,
  mergePluginAdminResourceDefinitions,
  mergePluginAuditEventDefinitions,
  mergePluginContentTypes,
  mergePluginExternalInterfaceTypes,
  mergePluginExportProfiles,
  mergePluginImportProfiles,
  mergePluginJobTypes,
  mergePluginModuleIamContracts,
  mergePluginNavigationItems,
  mergePluginPermissions,
  mergePluginRouteDefinitions,
  mergePluginTranslations,
  resolveStudioContentDetailPath,
  type UiAccessRequirement,
  type PluginDefinition,
  type PluginServerHandlerDefinition,
  type PluginTechnicalServiceAccessRequirement,
} from './index.js';

const component = () => null;

const tenantRequirement = (
  overrides: Partial<Extract<UiAccessRequirement, { kind: 'tenant' }>> = {}
): Extract<UiAccessRequirement, { kind: 'tenant' }> => ({
  kind: 'tenant',
  moduleId: 'news',
  actions: { mode: 'allOf', values: ['news.read'] },
  ...overrides,
});

const platformRequirement = (
  values: readonly string[] = ['instance_registry_admin'],
  mode: 'allOf' | 'anyOf' = 'allOf'
): Extract<UiAccessRequirement, { kind: 'platform' }> => ({
  kind: 'platform',
  roles: { mode, values },
});

const serviceRequirement = (): PluginTechnicalServiceAccessRequirement => ({
  kind: 'service',
  serviceId: 'ssf-runtime',
  tenantBinding: { kind: 'header', headerName: 'X-Studio-Instance-Id' },
});

const pluginWithLinkedRequirements = (
  actionRequirement: UiAccessRequirement | undefined,
  ...routeRequirements: [] | [UiAccessRequirement | undefined]
): PluginDefinition => {
  const resolvedRouteRequirement =
    routeRequirements.length === 0 ? actionRequirement : routeRequirements[0];

  return {
    id: 'news',
    displayName: 'News',
    permissions: [
      { id: 'news.read', titleKey: 'news.permissions.read' },
      { id: 'news.create', titleKey: 'news.permissions.create' },
    ],
    actions: [
      {
        id: 'news.open',
        titleKey: 'news.actions.open',
        accessRequirement: actionRequirement,
      },
    ],
    routes: [
      {
        id: 'news-open',
        path: '/plugins/news/open',
        documentation: { kind: 'page', id: 'news.open', pageType: 'detail' },
        actionId: 'news.open',
        accessRequirement: resolvedRouteRequirement,
        component,
      },
    ],
  };
};

const newsPlugin: PluginDefinition = {
  id: 'news',
  displayName: 'News',
  routes: [
    {
      id: 'news-list',
      path: '/plugins/news',
      documentation: { kind: 'page', id: 'news.overview', pageType: 'overview' },
      guard: 'news.read',
      actionId: 'news.read',
      accessRequirement: {
        kind: 'tenant',
        moduleId: 'news',
        actions: { mode: 'allOf', values: ['news.read'] },
      },
      component,
    },
  ],
  navigation: [
    {
      id: 'news-nav',
      to: '/plugins/news',
      titleKey: 'news.nav',
      section: 'dataManagement',
      actionId: 'news.read',
      requiredAction: 'news.read',
      accessRequirement: {
        kind: 'tenant',
        moduleId: 'news',
        actions: { mode: 'allOf', values: ['news.read'] },
      },
    },
  ],
  actions: [
    {
      id: 'news.read',
      titleKey: 'news.actions.read',
      requiredAction: 'news.read',
      accessRequirement: {
        kind: 'tenant',
        moduleId: 'news',
        actions: { mode: 'allOf', values: ['news.read'] },
      },
      featureFlag: ' news-enabled ',
      legacyAliases: ['news-read'],
    },
    {
      id: 'news.create',
      titleKey: 'news.actions.create',
      requiredAction: 'news.create',
      accessRequirement: {
        kind: 'tenant',
        moduleId: 'news',
        actions: { mode: 'allOf', values: ['news.create'] },
      },
    },
  ],
  permissions: [
    { id: 'news.read', titleKey: 'news.permissions.read' },
    { id: 'news.create', titleKey: 'news.permissions.create' },
  ],
  contentTypes: [
    {
      contentType: 'news.article',
      displayName: 'Article',
      editorFields: [{ key: 'title', label: 'Title', kind: 'text' }],
    },
  ],
  adminResources: [
    {
      resourceId: 'news.sources',
      basePath: '/sources/',
      titleKey: 'news.sources.title',
      guard: 'content',
      views: {
        list: { bindingKey: 'news.sources.list' },
        create: { bindingKey: 'news.sources.create' },
        detail: { bindingKey: 'news.sources.detail' },
        history: { bindingKey: 'news.sources.history' },
      },
    },
  ],
  auditEvents: [{ eventType: 'news.created', titleKey: 'news.audit.created' }],
  moduleIam: definePluginModuleIamContract('news', {
    moduleId: 'news',
    permissionIds: ['news.read', 'news.create'],
    systemRoles: [
      { roleName: 'app_manager', permissionIds: ['news.read'] },
      { roleName: 'editor', permissionIds: ['news.read', 'news.create'] },
    ],
  }),
  jobTypes: definePluginJobTypes('news', [
    {
      jobTypeId: 'news.import-articles',
      queue: 'plugin-operations',
      displayName: 'Import articles',
      descriptionKey: 'news.jobs.importArticles.description',
      progress: {
        phaseKeys: ['news.ingestion', 'news.mapping', 'news.completed'],
        stepKeys: ['fetch-source', 'validate-schema', 'persist-content'],
      },
      result: {
        summaryKeys: ['acceptedItems', 'rejectedItems'],
        detailKeys: ['accepted-rows', 'rejected-rows'],
      },
      errors: {
        detailKeys: ['upstream-status', 'failed-batch'],
      },
    },
  ]),
  importProfiles: definePluginImportProfiles('news', [
    {
      profileId: 'news.article-import',
      jobTypeId: 'news.import-articles',
      displayName: 'Article import',
      sourceFormats: ['application/json', 'text/csv'],
      schemaVersion: '1',
      schemaStrategy: 'json-schema',
      mappingStrategy: 'field-map',
      validation: {
        mode: 'preflight-and-commit',
      },
    },
  ]),
  exportProfiles: definePluginExportProfiles('news', [
    {
      profileId: 'news.article-export',
      dataProfileId: 'news.articles',
      jobTypeId: 'news.import-articles',
      displayName: 'Article export',
      targetFormats: ['application/json'],
      schemaVersion: '1',
      schemaStrategy: 'json-schema',
      mappingStrategy: 'field-map',
    },
  ]),
  externalInterfaceTypes: definePluginExternalInterfaceTypes('news', [
    {
      typeKey: 'news.rss-feed',
      displayName: 'RSS Feed',
      category: 'feed',
      publicSchema: {
        fields: ['baseUrl'],
      },
      secretSchema: {
        fields: ['apiKey'],
      },
      statusCheckKind: 'news.rss',
    },
  ]),
  translations: {
    de: {
      news: {
        nav: 'Nachrichten',
        actions: { read: 'Lesen' },
      },
    },
  },
};

describe('plugin registries', () => {
  it('stores normalized route documentation in the registry', () => {
    const registry = createPluginRegistry([
      {
        ...newsPlugin,
        routes: newsPlugin.routes.map((route) => ({
          ...route,
          documentation: { kind: 'page', id: ' News.Overview ', pageType: 'overview' },
        })),
      },
    ]);

    expect(registry.get('news')?.routes[0]?.documentation).toEqual({
      kind: 'page',
      id: 'news.overview',
      pageType: 'overview',
    });
  });

  it('reports legacy contributions that still lack explicit access requirements', () => {
    const legacyPlugin = {
      ...newsPlugin,
      actions: newsPlugin.actions?.map((action) =>
        action.id === 'news.read' ? { ...action, accessRequirement: undefined } : action
      ),
    };
    expect(collectPluginAccessTransitionDiagnostics([legacyPlugin])).toContainEqual({
      pluginId: 'news',
      contributionType: 'action',
      contributionId: 'news.read',
      code: 'missing_access_requirement',
    });
  });

  it('characterizes access transition diagnostics across every contribution kind', () => {
    const requirement = tenantRequirement();
    const adminResource = newsPlugin.adminResources?.[0];
    if (!adminResource) {
      throw new Error('missing_news_admin_resource_fixture');
    }
    const diagnostics = collectPluginAccessTransitionDiagnostics([
      {
        ...newsPlugin,
        actions: [
          { id: 'news.read', titleKey: 'news.actions.read', requiredAction: 'news.read' },
          {
            id: 'news.create',
            titleKey: 'news.actions.create',
            requiredAction: 'news.create',
            accessRequirement: tenantRequirement({
              actions: { mode: 'allOf', values: ['news.create'] },
            }),
          },
          { id: 'news.open', titleKey: 'news.actions.open' },
        ],
        routes: [
          { id: 'news-list', path: '/plugins/news', guard: 'news.read', component },
          {
            id: 'news-create',
            path: '/plugins/news/create',
            guard: 'news.create',
            accessRequirement: tenantRequirement({
              actions: { mode: 'allOf', values: ['news.create'] },
            }),
            component,
          },
          { id: 'news-open', path: '/plugins/news/open', component },
        ],
        navigation: [
          {
            id: 'news-nav',
            to: '/plugins/news',
            titleKey: 'news.nav',
            section: 'dataManagement',
            requiredAction: 'news.read',
          },
          {
            id: 'news-create-nav',
            to: '/plugins/news/create',
            titleKey: 'news.create',
            section: 'dataManagement',
            requiredAction: 'news.create',
            accessRequirement: tenantRequirement({
              actions: { mode: 'allOf', values: ['news.create'] },
            }),
          },
          {
            id: 'news-open-nav',
            to: '/plugins/news/open',
            titleKey: 'news.open',
            section: 'dataManagement',
          },
        ],
        adminResources: [
          {
            ...adminResource,
            permissions: {
              list: ['news.read'],
              create: undefined,
              detail: ['news.read'],
            },
            accessRequirements: { detail: requirement },
          },
        ],
      },
      { id: 'empty', displayName: 'Empty', routes: [] },
    ]);

    expect(diagnostics).toEqual([
      {
        pluginId: 'news',
        contributionType: 'action',
        contributionId: 'news.read',
        code: 'missing_access_requirement',
      },
      {
        pluginId: 'news',
        contributionType: 'action',
        contributionId: 'news.open',
        code: 'missing_access_requirement',
      },
      {
        pluginId: 'news',
        contributionType: 'route',
        contributionId: 'news-list',
        code: 'missing_access_requirement',
      },
      {
        pluginId: 'news',
        contributionType: 'navigation',
        contributionId: 'news-nav',
        code: 'missing_access_requirement',
      },
      {
        pluginId: 'news',
        contributionType: 'adminResource',
        contributionId: 'news.sources.list',
        code: 'missing_access_requirement',
      },
    ]);
  });

  it('fails fast when an authorizable plugin contribution omits its access requirement', () => {
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          routes: newsPlugin.routes.map((route) => ({ ...route, accessRequirement: undefined })),
        },
      ])
    ).toThrow('plugin_access_requirement_missing:news:news-list:news.read');
  });

  describe('plugin access requirement characterization', () => {
    it('accepts structurally identical linked requirements', () => {
      expect(() =>
        createPluginRegistry([
          pluginWithLinkedRequirements(
            tenantRequirement(),
            tenantRequirement({ actions: { mode: 'allOf', values: ['news.read'] } })
          ),
        ])
      ).not.toThrow();
    });

    it('rejects every linked contribution when an explicit access requirement is missing', () => {
      expect(() => createPluginRegistry([pluginWithLinkedRequirements(undefined)])).toThrow(
        'plugin_access_requirement_missing:news:news.open:news.open'
      );

      const requirement = tenantRequirement();
      const linkedPlugin = pluginWithLinkedRequirements(requirement);
      expect(() =>
        createPluginRegistry([
          {
            ...linkedPlugin,
            routes: linkedPlugin.routes.map((route) => ({
              ...route,
              accessRequirement: undefined,
            })),
          },
        ])
      ).toThrow('plugin_access_requirement_missing:news:news-open:news.open');

      expect(() =>
        createPluginRegistry([
          {
            ...linkedPlugin,
            navigation: [
              {
                id: 'news-open-nav',
                to: '/plugins/news/open',
                titleKey: 'news.open',
                section: 'dataManagement',
                actionId: 'news.open',
              },
            ],
          },
        ])
      ).toThrow('plugin_access_requirement_missing:news:news-open-nav:news.open');
    });

    it.each([
      ['positive', { allowed: true }],
      ['negative', { allowed: false }],
      ['malformed', {}],
      ['null', null],
    ] as const)(
      'rejects a %s static resource capability before publication',
      (_name, capability) => {
        expect(() =>
          createPluginRegistry([
            pluginWithLinkedRequirements(
              tenantRequirement({ resourceCapability: capability as never })
            ),
          ])
        ).toThrow('plugin_resource_capability_forbidden:news:news.open');
      }
    );

    it('rejects a requirement present on only one linked contribution', () => {
      expect(() =>
        createPluginRegistry([pluginWithLinkedRequirements(tenantRequirement(), undefined)])
      ).toThrow('plugin_access_requirement_missing:news:news-open:news.open');
      expect(() =>
        createPluginRegistry([pluginWithLinkedRequirements(undefined, tenantRequirement())])
      ).toThrow('plugin_access_requirement_missing:news:news.open:news.open');
    });

    it.each([
      ['public', { kind: 'public' } as const],
      ['authenticated', { kind: 'authenticated' } as const],
    ])('rejects the non-tenant %s kind before linked comparison', (kind, requirement) => {
      expect(() => createPluginRegistry([pluginWithLinkedRequirements(requirement)])).toThrow(
        `plugin_access_requirement_scope_invalid:news:news.open:${kind}`
      );
    });

    it('rejects platform contributions from the feature extension tier', () => {
      expect(() =>
        createPluginRegistry([pluginWithLinkedRequirements(platformRequirement())], {
          extensionTiers: new Map([['news', 'feature']]),
        })
      ).toThrow('plugin_platform_access_tier_forbidden:news:news.open:feature');
    });

    it('accepts platform contributions from the admin extension tier', () => {
      expect(() =>
        createPluginRegistry([pluginWithLinkedRequirements(platformRequirement())], {
          extensionTiers: new Map([['news', 'admin']]),
        })
      ).not.toThrow();
    });

    it('materializes linked platform routes and server handlers into separate scope registries', () => {
      const requirement = platformRequirement();
      const plugin = pluginWithLinkedRequirements(requirement);
      const registry = createBuildTimeRegistry({
        plugins: [
          {
            ...plugin,
            routes: plugin.routes.map((route) => ({
              ...route,
              serverHandlerId: 'news.load-instances',
            })),
            serverHandlers: [
              {
                id: 'news.load-instances',
                path: '/api/v1/plugins/news/instances',
                method: 'GET',
                actionId: 'news.open',
                accessRequirement: requirement,
              },
            ],
          },
        ],
        pluginExtensionTiers: new Map([['news', 'admin']]),
      });

      expect(registry.platformRoutes.map((route) => route.id)).toEqual(['news-open']);
      expect(registry.tenantRoutes).toEqual([]);
      expect(registry.pluginServerHandlerRegistry.get('news.load-instances')).toMatchObject({
        ownerPluginId: 'news',
        method: 'GET',
        path: '/api/v1/plugins/news/instances',
      });
    });

    it('accepts only the owning plugin domain prefix for tenant server handlers', () => {
      const plugin = pluginWithLinkedRequirements(tenantRequirement());
      const handler = {
        id: 'news.load-item',
        path: '/api/v1/news/items/$itemId',
        method: 'GET' as const,
        actionId: 'news.open',
        accessRequirement: tenantRequirement(),
      };
      expect(() => createPluginRegistry([{ ...plugin, serverHandlers: [handler] }])).not.toThrow();
      expect(() =>
        createPluginRegistry([
          {
            ...plugin,
            serverHandlers: [{ ...handler, path: '/api/v1/waste-management/items/$itemId' }],
          },
        ])
      ).toThrow('plugin_server_handler_path_invalid:news:news.load-item');
    });

    it('publishes canonical access actions for server handlers and their linked actions', () => {
      const requirement = tenantRequirement({
        actions: { mode: 'allOf', values: [' news.read '] },
      });
      const plugin = pluginWithLinkedRequirements(requirement);
      const registry = createBuildTimeRegistry({
        plugins: [
          {
            ...plugin,
            serverHandlers: [
              {
                id: 'news.load-items',
                path: '/api/v1/plugins/news/items',
                method: 'GET',
                actionId: 'news.open',
                accessRequirement: requirement,
              },
            ],
          },
        ],
      });

      expect(
        registry.pluginServerHandlerRegistry.get('news.load-items')?.accessRequirement
      ).toMatchObject({ actions: { values: ['news.read'] } });
      expect(registry.pluginActionRegistry.get('news.open')?.accessRequirement).toMatchObject({
        actions: { values: ['news.read'] },
      });
    });

    it('materializes a technical service handler without publishing a user action', () => {
      const registry = createBuildTimeRegistry({
        plugins: [
          {
            id: 'ssf',
            displayName: 'Smart Speech Flow',
            routes: [],
            serverHandlers: [
              {
                id: 'ssf.runtime-configuration',
                path: '/internal/plugins/ssf/v1/runtime-configuration',
                method: 'GET',
                actionId: 'ssf.runtime-configuration.read',
                accessRequirement: serviceRequirement(),
              },
            ],
          },
        ],
        pluginExtensionTiers: new Map([['ssf', 'admin']]),
      });

      expect(registry.pluginActionRegistry.has('ssf.runtime-configuration.read')).toBe(false);
      expect(registry.pluginServerHandlerRegistry.get('ssf.runtime-configuration')).toMatchObject({
        ownerPluginId: 'ssf',
        path: '/internal/plugins/ssf/v1/runtime-configuration',
        actionId: 'ssf.runtime-configuration.read',
        accessRequirement: serviceRequirement(),
      });
    });

    it('keeps technical service handlers outside feature plugins and browser routes', () => {
      const serviceHandler = {
        id: 'ssf.runtime-configuration',
        path: '/internal/plugins/ssf/v1/runtime-configuration',
        method: 'GET' as const,
        actionId: 'ssf.runtime-configuration.read',
        accessRequirement: serviceRequirement(),
      };
      expect(() =>
        createPluginRegistry([
          { id: 'ssf', displayName: 'SSF', routes: [], serverHandlers: [serviceHandler] },
        ])
      ).toThrow('plugin_service_access_tier_forbidden:ssf:ssf.runtime-configuration:feature');

      expect(() =>
        createPluginRegistry(
          [
            {
              id: 'ssf',
              displayName: 'SSF',
              routes: [
                {
                  id: 'ssf-runtime',
                  path: '/plugins/ssf/runtime',
                  serverHandlerId: serviceHandler.id,
                  accessRequirement: platformRequirement(),
                  component,
                },
              ],
              serverHandlers: [serviceHandler],
            },
          ],
          { extensionTiers: new Map([['ssf', 'admin']]) }
        )
      ).toThrow('plugin_route_service_handler_forbidden:ssf:ssf-runtime:ssf.runtime-configuration');
    });

    it('keeps technical service handlers read-only', () => {
      expect(() =>
        createPluginRegistry(
          [
            {
              id: 'ssf',
              displayName: 'SSF',
              routes: [],
              serverHandlers: [
                {
                  id: 'ssf.runtime-configuration',
                  path: '/internal/plugins/ssf/v1/runtime-configuration',
                  method: 'POST',
                  actionId: 'ssf.runtime-configuration.read',
                  accessRequirement: serviceRequirement(),
                },
              ],
            },
          ],
          { extensionTiers: new Map([['ssf', 'admin']]) }
        )
      ).toThrow('plugin_service_access_method_forbidden:ssf:ssf.runtime-configuration:POST');
    });

    it('rejects unsupported server handler methods at runtime', () => {
      const plugin = pluginWithLinkedRequirements(platformRequirement());

      expect(() =>
        createPluginRegistry(
          [
            {
              ...plugin,
              serverHandlers: [
                {
                  id: 'news.load-instances',
                  path: '/api/v1/plugins/news/instances',
                  method: 'post' as 'POST',
                  actionId: 'news.open',
                  accessRequirement: platformRequirement(),
                },
              ],
            },
          ],
          { extensionTiers: new Map([['news', 'admin']]) }
        )
      ).toThrow('plugin_server_handler_method_invalid:news:news.load-instances:post');
    });

    it('rejects server handlers without an access requirement at runtime', () => {
      const plugin = pluginWithLinkedRequirements(platformRequirement());

      expect(() =>
        createPluginRegistry(
          [
            {
              ...plugin,
              serverHandlers: [
                {
                  id: 'news.load-instances',
                  path: '/api/v1/plugins/news/instances',
                  method: 'GET',
                  actionId: 'news.open',
                } as PluginServerHandlerDefinition,
              ],
            },
          ],
          { extensionTiers: new Map([['news', 'admin']]) }
        )
      ).toThrow('plugin_server_handler_access_requirement_missing:news:news.load-instances');
    });

    it('rejects cross-scope route and server handler links before publication', () => {
      const platform = platformRequirement();
      const plugin = pluginWithLinkedRequirements(platform);

      expect(() =>
        createPluginRegistry(
          [
            {
              ...plugin,
              routes: plugin.routes.map((route) => ({
                ...route,
                serverHandlerId: 'news.load-instances',
              })),
              serverHandlers: [
                {
                  id: 'news.load-instances',
                  path: '/api/v1/plugins/news/instances',
                  method: 'GET',
                  actionId: 'news.open',
                  accessRequirement: tenantRequirement(),
                },
              ],
            },
          ],
          { extensionTiers: new Map([['news', 'admin']]) }
        )
      ).toThrow(
        'plugin_server_handler_action_access_requirement_mismatch:news:news.load-instances:news.open'
      );
    });

    it('rejects tenant legacy guards on platform contributions', () => {
      expect(() =>
        createPluginRegistry(
          [
            {
              ...pluginWithLinkedRequirements(platformRequirement()),
              actions: [
                {
                  id: 'news.open',
                  titleKey: 'news.actions.open',
                  requiredAction: 'news.read',
                  accessRequirement: platformRequirement(),
                },
              ],
            },
          ],
          { extensionTiers: new Map([['news', 'admin']]) }
        )
      ).toThrow('plugin_platform_access_legacy_guard_forbidden:news:news.open:news.read');
    });

    it('rejects missing and unapproved platform roles', () => {
      expect(() =>
        createPluginRegistry([pluginWithLinkedRequirements(platformRequirement([]))], {
          extensionTiers: new Map([['news', 'admin']]),
        })
      ).toThrow('plugin_platform_access_roles_missing:news:news.open');

      expect(() =>
        createPluginRegistry(
          [pluginWithLinkedRequirements(platformRequirement(['platform.admin']))],
          { extensionTiers: new Map([['news', 'admin']]) }
        )
      ).toThrow('plugin_platform_access_role_invalid:news:news.open:platform.admin');
    });

    it('compares linked platform role requirements exactly', () => {
      expect(() =>
        createPluginRegistry(
          [
            pluginWithLinkedRequirements(
              platformRequirement(['instance_registry_admin'], 'allOf'),
              platformRequirement(['instance_registry_admin'], 'anyOf')
            ),
          ],
          { extensionTiers: new Map([['news', 'admin']]) }
        )
      ).toThrow('plugin_route_action_access_requirement_mismatch:news:news-open:news.open');
    });

    it('treats action values as sets while preserving mode semantics', () => {
      expect(() =>
        createPluginRegistry([
          pluginWithLinkedRequirements(
            tenantRequirement({
              actions: { mode: 'allOf', values: ['news.read', 'news.create'] },
            }),
            tenantRequirement({
              actions: { mode: 'allOf', values: ['news.create', 'news.read'] },
            })
          ),
        ])
      ).not.toThrow();

      expect(() =>
        createPluginRegistry([
          pluginWithLinkedRequirements(
            tenantRequirement({ actions: { mode: 'allOf', values: ['news.read', 'news.read'] } }),
            tenantRequirement({ actions: { mode: 'allOf', values: ['news.read'] } })
          ),
        ])
      ).not.toThrow();

      expect(() =>
        createPluginRegistry([
          pluginWithLinkedRequirements(
            tenantRequirement({ actions: { mode: 'allOf', values: ['news.read'] } }),
            tenantRequirement({ actions: { mode: 'anyOf', values: ['news.read'] } })
          ),
        ])
      ).toThrow('plugin_route_action_access_requirement_mismatch:news:news-open:news.open');

      expect(() =>
        createPluginRegistry([
          pluginWithLinkedRequirements(
            tenantRequirement({ actions: { mode: 'allOf', values: ['news.read'] } }),
            tenantRequirement({ actions: { mode: 'allOf', values: ['news.create'] } })
          ),
        ])
      ).toThrow('plugin_route_action_access_requirement_mismatch:news:news-open:news.open');
    });

    it('rejects invalid tenant access modes before publishing actions or handlers', () => {
      const invalidRequirement = tenantRequirement({
        actions: { mode: 'all' as 'allOf', values: ['news.read', 'news.create'] },
      });

      expect(() =>
        createPluginRegistry([pluginWithLinkedRequirements(invalidRequirement)])
      ).toThrow('plugin_access_requirement_mode_invalid:news:news.open:actions:all');

      const plugin = pluginWithLinkedRequirements(tenantRequirement());
      expect(() =>
        createPluginRegistry([
          {
            ...plugin,
            serverHandlers: [
              {
                id: 'news.load-items',
                path: '/api/v1/plugins/news/items',
                method: 'GET',
                actionId: 'news.open',
                accessRequirement: invalidRequirement,
              },
            ],
          },
        ])
      ).toThrow('plugin_access_requirement_mode_invalid:news:news.load-items:actions:all');
    });

    it('keeps empty actions, module mismatch, resource context, and legacy errors distinct', () => {
      expect(() =>
        createPluginRegistry([
          pluginWithLinkedRequirements(
            tenantRequirement({ actions: { mode: 'allOf', values: [] } })
          ),
        ])
      ).toThrow('plugin_access_requirement_actions_missing:news:news.open');

      expect(() =>
        createPluginRegistry([
          pluginWithLinkedRequirements(
            tenantRequirement(),
            tenantRequirement({ moduleId: 'events' })
          ),
        ])
      ).toThrow('plugin_access_requirement_module_mismatch:news:news-open:events');

      expect(() =>
        createPluginRegistry([
          pluginWithLinkedRequirements(
            tenantRequirement(),
            tenantRequirement({ resourceContext: 'collection' })
          ),
        ])
      ).toThrow('plugin_route_action_access_requirement_mismatch:news:news-open:news.open');

      expect(() =>
        createPluginRegistry([
          {
            ...pluginWithLinkedRequirements(tenantRequirement()),
            actions: [
              {
                id: 'news.open',
                titleKey: 'news.actions.open',
                requiredAction: 'news.create',
                accessRequirement: tenantRequirement(),
              },
            ],
          },
        ])
      ).toThrow('plugin_access_requirement_legacy_mismatch:news:news.open:news.create');
    });
  });

  it('keeps action-registry validation priority and empty-action behavior stable', () => {
    expect(
      createPluginActionRegistry([{ id: 'news', displayName: 'News', routes: [], actions: [] }])
        .size
    ).toBe(0);

    expect(() =>
      createPluginActionRegistry([
        {
          id: 'core',
          displayName: 'Core',
          routes: [],
          actions: [{ id: 'invalid', titleKey: '' }],
        },
      ])
    ).toThrow('reserved_plugin_action_namespace:core');

    expect(() =>
      createPluginActionRegistry([
        {
          id: 'news',
          displayName: 'News',
          routes: [],
          actions: [{ id: 'invalid', titleKey: '' }],
        },
      ])
    ).toThrow('invalid_plugin_action_definition:invalid');

    expect(() =>
      createPluginActionRegistry([
        {
          id: 'news',
          displayName: 'News',
          routes: [],
          actions: [{ id: 'events.read', titleKey: 'events.actions.read' }],
        },
      ])
    ).toThrow('plugin_action_namespace_mismatch:news:events:events.read');

    expect(() =>
      createPluginActionRegistry([
        { id: 'news', displayName: 'News', routes: [] },
        {
          id: 'news',
          displayName: 'Duplicate',
          routes: [],
          actions: [{ id: 'invalid', titleKey: '' }],
        },
      ])
    ).toThrow('duplicate_plugin:news');
  });

  it('characterizes plugin admin-resource access validation branches', () => {
    const resource = newsPlugin.adminResources?.[0];
    if (!resource) {
      throw new Error('missing_news_admin_resource_fixture');
    }

    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          adminResources: [
            {
              ...resource,
              permissions: { list: undefined, detail: ['news.read'] },
              accessRequirements: { list: tenantRequirement(), detail: tenantRequirement() },
            },
          ],
        },
      ])
    ).not.toThrow();

    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          adminResources: [
            {
              ...resource,
              permissions: { list: [] },
            },
          ],
        },
      ])
    ).toThrow('plugin_access_requirement_missing:news:news.sources.list:missing');
  });

  it('accepts a read-only type and rejects an undeclared update permission', () => {
    const definition = {
      contentType: 'news.archive',
      displayName: 'Archive',
      studioContentType: { requiredReadAction: 'news.read', detailPath: '/admin/archive/$id' },
    };
    const registry = createContentTypeRegistry([definition]);
    expect(registry.get('news.archive')?.studioContentType).toEqual(definition.studioContentType);
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          contentTypes: [
            {
              ...definition,
              studioContentType: {
                ...definition.studioContentType,
                requiredUpdateAction: 'other.update',
              },
            },
          ],
        },
      ])
    ).toThrow('plugin_content_type_update_action_invalid');
  });

  it.each([
    ['read', 'news.create', 'news.create'],
    ['create', 'news.read', 'news.read'],
  ])(
    'rejects a conflicting %s permission',
    (operation, requiredReadAction, requiredCreateAction) => {
      expect(() =>
        createPluginRegistry([
          {
            ...newsPlugin,
            contentTypes: [
              {
                contentType: 'news.article',
                displayName: 'Article',
                studioContentType: {
                  requiredReadAction,
                  requiredCreateAction,
                  createPath: '/news/new',
                  detailPath: '/news/$id',
                },
              },
            ],
          },
        ])
      ).toThrow(`plugin_content_type_${operation}_action_invalid`);
    }
  );

  it('rejects a bulk delete handler without a matching record action', () => {
    const action = {
      id: 'news.delete',
      titleKey: 'news.delete',
      requiredAction: 'news.delete',
      accessRequirement: {
        kind: 'tenant',
        moduleId: 'news',
        actions: { mode: 'allOf', values: ['news.delete'] },
      },
    } as const;
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          actions: [...(newsPlugin.actions ?? []), action],
          permissions: [
            ...(newsPlugin.permissions ?? []),
            { id: action.id, titleKey: action.titleKey },
          ],
          contentTypes: [
            {
              contentType: 'news.article',
              displayName: 'Article',
              studioContentType: { requiredReadAction: 'news.read', detailPath: '/news/$id' },
              mutations: { delete: { requiredAction: action.id, execute: async () => undefined } },
            },
          ],
        },
      ])
    ).toThrow('plugin_content_type_delete_action_mismatch');
  });

  it('rejects editable content contributions without a host history binding', () => {
    const editablePlugin: PluginDefinition = {
      ...newsPlugin,
      contentTypes: [
        {
          contentType: 'news.article',
          displayName: 'Article',
          studioContentType: {
            requiredReadAction: 'news.read',
            requiredCreateAction: 'news.create',
            createPath: '/admin/news/new',
            detailPath: '/admin/news/$id',
          },
        },
      ],
    };

    expect(() => createPluginRegistry([editablePlugin])).toThrow(
      'plugin_content_history_binding_missing:news'
    );
  });

  it('distinguishes a missing editable history contract from an invalid classification', () => {
    const editablePlugin: PluginDefinition = {
      ...newsPlugin,
      contentHistory: { mode: 'none', reasonCode: 'selection_values_only' },
      contentTypes: [
        {
          contentType: 'news.article',
          displayName: 'Article',
          studioContentType: {
            requiredReadAction: 'news.read',
            requiredCreateAction: 'news.create',
            createPath: '/admin/news/new',
            detailPath: '/admin/news/$id',
          },
        },
      ],
    };

    expect(() => createPluginRegistry([editablePlugin])).toThrow(
      'plugin_content_history_classification_invalid:news'
    );
  });

  it('accepts host, domain, and explicit non-history classifications', () => {
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          contentHistory: { mode: 'none', reasonCode: 'selection_values_only' },
        },
      ])
    ).not.toThrow();
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          contentHistory: { mode: 'domain', reasonCode: 'domain_history' },
        },
      ])
    ).not.toThrow();
  });

  it('normalizes and merges plugin registry contracts', () => {
    const registry = createPluginRegistry([
      {
        ...newsPlugin,
        id: ' news ',
        displayName: ' News ',
        requiredTenantModuleIds: ['categories'],
      },
    ]);

    expect([...registry.keys()]).toEqual(['news']);
    expect(registry.get('news')?.displayName).toBe('News');
    expect(mergePluginRouteDefinitions([...registry.values()])).toHaveLength(1);
    expect(mergePluginNavigationItems([...registry.values()])).toHaveLength(1);
    expect(mergePluginActions([...registry.values()])).toHaveLength(2);
    expect(mergePluginPermissions([...registry.values()])).toHaveLength(2);
    expect(mergePluginContentTypes([...registry.values()])).toHaveLength(1);
    expect(mergePluginAdminResourceDefinitions([...registry.values()])).toHaveLength(1);
    expect(mergePluginAuditEventDefinitions([...registry.values()])).toHaveLength(1);
    expect(mergePluginModuleIamContracts([...registry.values()])).toEqual([
      expect.objectContaining({ requiredTenantModuleIds: ['categories'] }),
    ]);
    expect(mergePluginJobTypes([...registry.values()])).toHaveLength(1);
    expect(mergePluginImportProfiles([...registry.values()])).toHaveLength(1);
    expect(mergePluginExportProfiles([...registry.values()])).toHaveLength(1);
    expect(mergePluginExternalInterfaceTypes([...registry.values()])).toHaveLength(1);
    expect(mergePluginTranslations([...registry.values()]).de).toEqual({
      news: {
        nav: 'Nachrichten',
        actions: { read: 'Lesen' },
      },
    });
  });

  it('validates direct tenant module requirements without requiring host-wide providers', () => {
    expect(() =>
      createPluginRegistry([{ ...newsPlugin, requiredTenantModuleIds: ['categories'] }])
    ).not.toThrow();
    expect(() =>
      createPluginRegistry([{ ...newsPlugin, requiredTenantModuleIds: ['news'] }])
    ).toThrow('self_plugin_tenant_module_requirement:news');
    expect(() =>
      createPluginRegistry([
        { ...newsPlugin, requiredTenantModuleIds: ['categories', 'categories'] },
      ])
    ).toThrow('invalid_plugin_tenant_module_requirements:news');
  });

  it('persists normalized job types and data profiles in the plugin registry snapshot', () => {
    const registry = createPluginRegistry([
      {
        ...newsPlugin,
        jobTypes: [
          {
            jobTypeId: ' news.import-articles ',
            queue: ' plugin-operations ',
            displayName: ' Import articles ',
          },
        ],
        importProfiles: [
          {
            profileId: ' news.article-import ',
            jobTypeId: ' news.import-articles ',
            displayName: ' Article import ',
            sourceFormats: [' application/json ', ' text/csv '],
            schemaVersion: ' 1.0.0 ',
            schemaStrategy: ' news.schema ',
            mappingStrategy: ' news.mapping ',
            validation: {
              mode: 'preflight-and-commit',
            },
          },
        ],
        exportProfiles: [
          {
            profileId: ' news.article-export ',
            dataProfileId: ' news.articles ',
            jobTypeId: ' news.import-articles ',
            displayName: ' Article export ',
            targetFormats: [' application/json '],
            schemaVersion: ' 1.0.0 ',
            schemaStrategy: ' news.schema ',
            mappingStrategy: ' news.mapping ',
          },
        ],
      },
    ]);

    expect(registry.get('news')?.jobTypes).toEqual([
      expect.objectContaining({
        jobTypeId: 'news.import-articles',
        queue: 'plugin-operations',
        displayName: 'Import articles',
      }),
    ]);
    expect(registry.get('news')?.importProfiles).toEqual([
      expect.objectContaining({
        profileId: 'news.article-import',
        jobTypeId: 'news.import-articles',
        sourceFormats: ['application/json', 'text/csv'],
        schemaVersion: '1.0.0',
        schemaStrategy: 'news.schema',
        mappingStrategy: 'news.mapping',
      }),
    ]);
    expect(registry.get('news')?.exportProfiles).toEqual([
      expect.objectContaining({
        profileId: 'news.article-export',
        dataProfileId: 'news.articles',
        targetFormats: ['application/json'],
        schemaVersion: '1.0.0',
      }),
    ]);
  });

  it('builds action and audit registries including legacy aliases', () => {
    const actions = createPluginActionRegistry([newsPlugin]);
    const permissions = createPluginPermissionRegistry([newsPlugin]);
    const modules = createPluginModuleIamRegistry([newsPlugin]);
    const jobTypes = createPluginJobTypeRegistry([newsPlugin]);
    const importProfiles = createPluginImportProfileRegistry([newsPlugin]);
    const exportProfiles = createPluginExportProfileRegistry([newsPlugin]);
    const externalInterfaceTypes = createPluginExternalInterfaceTypeRegistry([newsPlugin]);
    const readAction = actions.get('news.read');
    const legacyAction = actions.get('news-read');
    const auditEvents = createPluginAuditEventRegistry([newsPlugin]);

    expect(readAction).toMatchObject({
      actionId: 'news.read',
      namespace: 'news',
      actionName: 'read',
      ownerPluginId: 'news',
      accessRequirement: {
        kind: 'tenant',
        moduleId: 'news',
        actions: { mode: 'allOf', values: ['news.read'] },
      },
      featureFlag: 'news-enabled',
      legacyAliases: ['news-read'],
    });
    expect(legacyAction).toMatchObject({
      actionId: 'news.read',
      accessRequirement: {
        kind: 'tenant',
        moduleId: 'news',
        actions: { mode: 'allOf', values: ['news.read'] },
      },
      deprecatedAlias: 'news-read',
    });
    expect(auditEvents.get('news.created')).toMatchObject({
      namespace: 'news',
      eventName: 'created',
      ownerPluginId: 'news',
    });
    expect(permissions.get('news.read')).toMatchObject({
      permissionId: 'news.read',
      namespace: 'news',
      permissionName: 'read',
      ownerPluginId: 'news',
    });
    expect(modules.get('news')).toMatchObject({
      moduleId: 'news',
      ownerPluginId: 'news',
      permissionIds: ['news.read', 'news.create'],
      systemRoles: [
        { roleName: 'app_manager', permissionIds: ['news.read'] },
        { roleName: 'editor', permissionIds: ['news.read', 'news.create'] },
      ],
    });
    expect(jobTypes.get('news.import-articles')).toMatchObject({
      jobTypeId: 'news.import-articles',
      namespace: 'news',
      ownerPluginId: 'news',
      queue: 'plugin-operations',
      progress: {
        phaseKeys: ['news.ingestion', 'news.mapping', 'news.completed'],
        stepKeys: ['fetch-source', 'validate-schema', 'persist-content'],
      },
      result: {
        summaryKeys: ['acceptedItems', 'rejectedItems'],
        detailKeys: ['accepted-rows', 'rejected-rows'],
      },
      errors: {
        detailKeys: ['upstream-status', 'failed-batch'],
      },
    });
    expect(importProfiles.get('news.article-import')).toMatchObject({
      profileId: 'news.article-import',
      dataProfileId: 'news.article-import',
      namespace: 'news',
      ownerPluginId: 'news',
      jobTypeId: 'news.import-articles',
      sourceFormats: ['application/json', 'text/csv'],
    });
    expect(exportProfiles.get('news.article-export')).toMatchObject({
      profileId: 'news.article-export',
      dataProfileId: 'news.articles',
      namespace: 'news',
      ownerPluginId: 'news',
      targetFormats: ['application/json'],
    });
    expect(externalInterfaceTypes.get('news.rss-feed')).toMatchObject({
      typeKey: 'news.rss-feed',
      namespace: 'news',
      ownerPluginId: 'news',
      category: 'feed',
      statusCheckKind: 'news.rss',
    });
  });

  it('rejects empty progress metadata entries for job types', () => {
    expect(() =>
      definePluginJobTypes('news', [
        {
          jobTypeId: 'news.import-articles',
          queue: 'plugin-operations',
          displayName: 'Import articles',
          progress: {
            phaseKeys: ['news.ingestion', ' '],
          },
        },
      ])
    ).toThrowError('invalid_plugin_job_type:news.import-articles');
  });

  it('rejects empty result detail metadata entries for job types', () => {
    expect(() =>
      definePluginJobTypes('news', [
        {
          jobTypeId: 'news.import-articles',
          queue: 'plugin-operations',
          displayName: 'Import articles',
          result: {
            detailKeys: ['accepted-rows', ' '],
          },
        },
      ])
    ).toThrowError('invalid_plugin_job_type:news.import-articles');
  });

  it('rejects invalid export profile namespaces and required metadata', () => {
    const profile = {
      profileId: 'news.article-export',
      dataProfileId: 'news.articles',
      jobTypeId: 'news.import-articles',
      displayName: 'Article export',
      targetFormats: ['application/json'],
      schemaVersion: '1',
      schemaStrategy: 'json-schema',
      mappingStrategy: 'field-map',
    } as const;

    expect(() => definePluginExportProfiles('core', [profile])).toThrowError(
      'reserved_plugin_namespace:core'
    );
    expect(() =>
      definePluginExportProfiles('news', [{ ...profile, profileId: 'invalid' }])
    ).toThrowError('invalid_plugin_export_profile:invalid');
    expect(() =>
      definePluginExportProfiles('news', [{ ...profile, profileId: 'events.article-export' }])
    ).toThrowError('plugin_export_profile_namespace_mismatch:news:events:events.article-export');
    expect(() =>
      definePluginExportProfiles('news', [{ ...profile, dataProfileId: 'events.articles' }])
    ).toThrowError('plugin_export_data_profile_namespace_mismatch:news:events.articles');
    expect(() =>
      definePluginExportProfiles('news', [{ ...profile, jobTypeId: 'events.export' }])
    ).toThrowError('plugin_export_profile_job_type_namespace_mismatch:news:events.export');

    for (const override of [
      { displayName: ' ' },
      { targetFormats: [' '] },
      { schemaVersion: ' ' },
      { schemaStrategy: ' ' },
      { mappingStrategy: ' ' },
    ]) {
      expect(() => definePluginExportProfiles('news', [{ ...profile, ...override }])).toThrowError(
        'invalid_plugin_export_profile:news.article-export'
      );
    }
  });

  it('rejects duplicate export profiles and profiles without a registered job type', () => {
    expect(() =>
      createPluginExportProfileRegistry([
        {
          ...newsPlugin,
          exportProfiles: [
            ...(newsPlugin.exportProfiles ?? []),
            ...(newsPlugin.exportProfiles ?? []),
          ],
        },
      ])
    ).toThrowError('duplicate_plugin_export_profile:news.article-export');

    expect(() =>
      createPluginExportProfileRegistry([
        {
          ...newsPlugin,
          exportProfiles: definePluginExportProfiles('news', [
            {
              profileId: 'news.missing-job-export',
              dataProfileId: 'news.articles',
              jobTypeId: 'news.missing-job',
              displayName: 'Missing job export',
              targetFormats: ['application/json'],
              schemaVersion: '1',
              schemaStrategy: 'json-schema',
              mappingStrategy: 'field-map',
            },
          ]),
        },
      ])
    ).toThrowError(
      'unknown_plugin_export_profile_job_type:news.missing-job-export:news.missing-job'
    );
  });

  it('builds the complete build-time registry from plugin and host resources', () => {
    const registry = createBuildTimeRegistry({
      plugins: [newsPlugin],
      adminResources: [
        {
          resourceId: 'host.reports',
          basePath: 'reports',
          titleKey: 'host.reports.title',
          guard: 'content',
          views: {
            list: { bindingKey: 'host.reports.list' },
            create: { bindingKey: 'host.reports.create' },
            detail: { bindingKey: 'host.reports.detail' },
          },
        },
      ],
    });

    expect(registry.plugins).toHaveLength(1);
    expect([...registry.pluginRegistry.keys()]).toEqual(['news']);
    expect(registry.routes).toHaveLength(1);
    expect(registry.navigation).toHaveLength(1);
    expect(registry.pluginActionRegistry.get('news.read')).toMatchObject({
      actionId: 'news.read',
      ownerPluginId: 'news',
    });
    expect(registry.pluginPermissions).toHaveLength(2);
    expect(registry.pluginPermissionRegistry.get('news.read')).toMatchObject({
      permissionId: 'news.read',
      ownerPluginId: 'news',
    });
    expect(registry.pluginModuleIamRegistry.get('news')).toMatchObject({
      moduleId: 'news',
      ownerPluginId: 'news',
    });
    expect(registry.pluginModuleIamContracts).toEqual([
      expect.objectContaining({
        moduleId: 'news',
        ownerPluginId: 'news',
      }),
    ]);
    expect(registry.jobTypes).toEqual([
      expect.objectContaining({
        jobTypeId: 'news.import-articles',
        queue: 'plugin-operations',
      }),
    ]);
    expect(registry.importProfiles).toEqual([
      expect.objectContaining({
        profileId: 'news.article-import',
        jobTypeId: 'news.import-articles',
      }),
    ]);
    expect(registry.exportProfiles).toEqual([
      expect.objectContaining({
        profileId: 'news.article-export',
        dataProfileId: 'news.articles',
      }),
    ]);
    expect(registry.externalInterfaceTypes).toEqual([
      expect.objectContaining({
        typeKey: 'news.rss-feed',
        statusCheckKind: 'news.rss',
      }),
    ]);
    expect(registry.pluginJobTypeRegistry.get('news.import-articles')).toMatchObject({
      ownerPluginId: 'news',
    });
    expect(registry.pluginImportProfileRegistry.get('news.article-import')).toMatchObject({
      ownerPluginId: 'news',
    });
    expect(registry.pluginExportProfileRegistry.get('news.article-export')).toMatchObject({
      ownerPluginId: 'news',
      dataProfileId: 'news.articles',
    });
    expect(registry.pluginExternalInterfaceTypeRegistry.get('news.rss-feed')).toMatchObject({
      ownerPluginId: 'news',
    });
    expect(registry.contentTypes).toHaveLength(1);
    expect(registry.auditEvents).toHaveLength(1);
    expect(registry.pluginAuditEventRegistry.get('news.created')).toMatchObject({
      eventType: 'news.created',
      ownerPluginId: 'news',
    });
    expect(registry.translations.de).toEqual({
      news: {
        nav: 'Nachrichten',
        actions: { read: 'Lesen' },
      },
    });
    expect(registry.adminResources.map((resource) => resource.resourceId)).toEqual([
      'news.sources',
      'host.reports',
    ]);
    expect(registry.adminResourceRegistry.has('news.sources')).toBe(true);
    expect(registry.adminResourceRegistry.has('host.reports')).toBe(true);
  });

  it('rejects admin resources whose specialized content type is not registered in the build-time snapshot', () => {
    expect(() =>
      createBuildTimeRegistry({
        plugins: [
          {
            ...newsPlugin,
            routes: [],
            adminResources: definePluginAdminResources('news', [
              {
                resourceId: 'news.content',
                basePath: 'news',
                titleKey: 'news.nav',
                guard: 'content',
                views: {
                  list: { bindingKey: 'content' },
                  create: { bindingKey: 'contentCreate' },
                  detail: { bindingKey: 'contentDetail' },
                },
                contentUi: {
                  contentType: 'news.missing',
                  bindings: {
                    list: { bindingKey: 'news.list' },
                    editor: { bindingKey: 'news.editor' },
                  },
                },
              },
            ]),
          },
        ],
      })
    ).toThrow('unknown_admin_resource_content_type:news.content:news.missing');
  });

  it('rejects plugin job types outside the plugin namespace', () => {
    expect(() =>
      definePluginJobTypes('news', [
        {
          jobTypeId: 'other.import',
          queue: 'plugin-operations',
          displayName: 'Import',
        },
      ])
    ).toThrow('plugin_job_type_namespace_mismatch:news:other:other.import');
  });

  it('rejects duplicate plugin job types and foreign import profile job references', () => {
    expect(() =>
      createPluginJobTypeRegistry([
        {
          ...newsPlugin,
          jobTypes: definePluginJobTypes('news', [
            {
              jobTypeId: 'news.import-articles',
              queue: 'plugin-operations',
              displayName: 'Conflicting import A',
            },
            {
              jobTypeId: 'news.import-articles',
              queue: 'plugin-operations',
              displayName: 'Conflicting import B',
            },
          ]),
        },
      ])
    ).toThrow('duplicate_plugin_job_type:news.import-articles');

    expect(() =>
      definePluginImportProfiles('news', [
        {
          profileId: 'news.article-import',
          jobTypeId: 'other.import',
          displayName: 'Article import',
          sourceFormats: ['application/json'],
          schemaVersion: '1',
          schemaStrategy: 'json-schema',
          mappingStrategy: 'field-map',
          validation: { mode: 'preflight-only' },
        },
      ])
    ).toThrow('plugin_import_profile_job_type_namespace_mismatch:news:other:other.import');
  });

  it('creates deterministic plugin guardrail errors', () => {
    expect(
      createPluginGuardrailError({
        code: 'plugin_guardrail_route_bypass',
        pluginNamespace: 'news',
        contributionId: 'news.list',
        fieldOrReason: 'beforeLoad',
      }).message
    ).toBe('plugin_guardrail_route_bypass:news:news.list:beforeLoad');
  });

  it('rejects invalid plugin action definitions', () => {
    expect(() => definePluginActions('', [])).toThrow('invalid_plugin_action_namespace');
    expect(() => definePluginActions('core', [])).toThrow('reserved_plugin_action_namespace:core');
    expect(() => definePluginActions('news', [{ id: 'content.read', titleKey: 'x' }])).toThrow(
      'plugin_action_namespace_mismatch:news:content:content.read'
    );
    expect(() => definePluginActions('news', [{ id: 'news.read', titleKey: '' }])).toThrow(
      'invalid_plugin_action_definition:news.read'
    );
    expect(() =>
      definePluginActions('news', [
        {
          id: 'news.read',
          titleKey: 'news.read',
          legacyAliases: ['news-read', 'news-read'],
        },
      ])
    ).toThrow('duplicate_plugin_action_alias:news.read:news-read');
    expect(() =>
      definePluginActions('news', [
        { id: 'news.read', titleKey: 'news.read', legacyAliases: ['bad.alias'] },
      ])
    ).toThrow('invalid_plugin_action_alias:news.read');
  });

  it('rejects invalid plugin module IAM contracts', () => {
    expect(() =>
      definePluginModuleIamContract('news', {
        moduleId: 'events',
        permissionIds: ['news.read'],
        systemRoles: [],
      })
    ).toThrow('plugin_module_iam_module_id_mismatch:news:events');

    expect(() =>
      definePluginModuleIamContract('news', {
        moduleId: 'news',
        permissionIds: ['events.read'],
        systemRoles: [],
      })
    ).toThrow('plugin_module_iam_permission_namespace_mismatch:news:events:events.read');
  });

  it('rejects invalid plugin permission definitions and references', () => {
    expect(() => definePluginPermissions('content', [])).toThrow(
      'reserved_plugin_permission_namespace:content'
    );
    expect(() => definePluginPermissions('n', [])).toThrow('invalid_plugin_namespace:n');
    expect(() => definePluginPermissions('news', [{ id: 'content.read', titleKey: 'x' }])).toThrow(
      'plugin_permission_namespace_mismatch:news:content:content.read'
    );
    expect(() => definePluginPermissions('news', [{ id: 'news.read', titleKey: '' }])).toThrow(
      'invalid_plugin_permission_definition:news.read'
    );
    expect(() =>
      definePluginPermissions('news', [
        { id: 'news.read', titleKey: 'news.permissions.read' },
        { id: 'news.read', titleKey: 'news.permissions.read' },
      ])
    ).toThrow('duplicate_plugin_permission:news.read');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          routes: [{ id: 'news.old', path: '/plugins/news', guard: 'content.read', component }],
        },
      ])
    ).toThrow('legacy_content_plugin_permission_guard:news:news.old:content.read');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          routes: [{ id: 'news.foreign', path: '/plugins/news', guard: 'events.read', component }],
        },
      ])
    ).toThrow(
      'plugin_permission_reference_namespace_mismatch:news:news.foreign:events:events.read'
    );
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          routes: [{ id: 'news.missing', path: '/plugins/news', guard: 'news.export', component }],
        },
      ])
    ).toThrow('plugin_permission_reference_missing:news:news.missing:news.export');
  });

  it('rejects invalid plugin registry ownership and duplicates', () => {
    expect(() => createPluginRegistry([{ ...newsPlugin, id: 'core' }])).toThrow(
      'reserved_plugin_namespace:core'
    );
    expect(() => createPluginRegistry([newsPlugin, newsPlugin])).toThrow('duplicate_plugin:news');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          routes: [
            { id: 'bad-route', path: '/plugins/news/bad', actionId: 'other.read', component },
          ],
        },
      ])
    ).toThrow('plugin_route_action_owner_mismatch:news:bad-route:other.read');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          navigation: [
            {
              id: 'bad-nav',
              to: '/bad',
              titleKey: 'bad',
              section: 'dataManagement',
              actionId: 'news.missing',
            },
          ],
        },
      ])
    ).toThrow('plugin_navigation_action_missing:news:bad-nav:news.missing');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          navigation: [
            {
              id: 'news.external',
              href: 'http://example.org',
              titleKey: 'news.navigation.title',
              section: 'applications',
            },
          ],
        },
      ])
    ).toThrow('plugin_navigation_target_invalid:news:news.external');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          navigation: [
            {
              id: 'news.conflicting-targets',
              to: '/plugins/news',
              href: 'https://example.org',
              titleKey: 'news.navigation.title',
              section: 'applications',
            },
          ],
        },
      ])
    ).toThrow('plugin_navigation_target_invalid:news:news.conflicting-targets');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          contentTypes: [{ contentType: 'other.article', displayName: 'Other' }],
        },
      ])
    ).toThrow('plugin_content_type_namespace_mismatch:news:other:other.article');
  });

  it('rejects invalid plugin registry branch contracts', () => {
    expect(() => createPluginRegistry([{ ...newsPlugin, id: ' ', displayName: 'News' }])).toThrow(
      'invalid_plugin_definition'
    );
    expect(() => createPluginRegistry([{ ...newsPlugin, displayName: ' ' }])).toThrow(
      'invalid_plugin_definition'
    );
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          routes: [
            {
              id: 'news.invalid-action',
              path: '/plugins/news/invalid',
              actionId: 'invalid',
              component,
            },
          ],
        },
      ])
    ).toThrow('invalid_plugin_route_action_id:news:news.invalid-action:invalid');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          routes: [
            {
              id: 'news.guard-mismatch',
              path: '/plugins/news/guard-mismatch',
              guard: 'news.create',
              actionId: 'news.read',
              accessRequirement: {
                kind: 'tenant',
                moduleId: 'news',
                actions: { mode: 'allOf', values: ['news.create'] },
              },
              component,
            },
          ],
        },
      ])
    ).toThrow('plugin_route_action_guard_mismatch:news:news.guard-mismatch:news.read');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          actions: [
            ...newsPlugin.actions,
            {
              id: 'news.secure',
              titleKey: 'news.actions.secure',
              accessRequirement: {
                kind: 'tenant',
                moduleId: 'news',
                actions: { mode: 'allOf', values: ['news.secure'] },
              },
            },
          ],
          permissions: [
            ...newsPlugin.permissions,
            { id: 'news.secure', titleKey: 'news.permissions.secure' },
          ],
          routes: [
            {
              id: 'news.requirement-missing',
              path: '/plugins/news/requirement-missing',
              actionId: 'news.secure',
              component,
            },
          ],
        },
      ])
    ).toThrow('plugin_access_requirement_missing:news:news.requirement-missing:news.secure');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          navigation: [
            {
              id: 'news.invalid-nav-action',
              to: '/plugins/news',
              titleKey: 'news.nav',
              section: 'dataManagement',
              actionId: 'invalid',
            },
          ],
        },
      ])
    ).toThrow('invalid_plugin_navigation_action_id:news:news.invalid-nav-action:invalid');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          navigation: [
            {
              id: 'news.foreign-nav',
              to: '/plugins/news',
              titleKey: 'news.nav',
              section: 'dataManagement',
              actionId: 'other.read',
            },
          ],
        },
      ])
    ).toThrow('plugin_navigation_action_owner_mismatch:news:news.foreign-nav:other.read');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          navigation: [
            {
              id: 'news.nav-guard-mismatch',
              to: '/plugins/news',
              titleKey: 'news.nav',
              section: 'dataManagement',
              actionId: 'news.read',
              requiredAction: 'news.create',
              accessRequirement: {
                kind: 'tenant',
                moduleId: 'news',
                actions: { mode: 'allOf', values: ['news.create'] },
              },
            },
          ],
        },
      ])
    ).toThrow('plugin_navigation_action_guard_mismatch:news:news.nav-guard-mismatch:news.read');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          navigation: [
            {
              id: 'news.nav-requirement-mismatch',
              to: '/plugins/news',
              titleKey: 'news.nav',
              section: 'dataManagement',
              actionId: 'news.read',
              accessRequirement: {
                kind: 'tenant',
                moduleId: 'news',
                actions: { mode: 'allOf', values: ['news.read', 'news.create'] },
              },
            },
          ],
        },
      ])
    ).toThrow(
      'plugin_navigation_action_access_requirement_mismatch:news:news.nav-requirement-mismatch:news.read'
    );
    expect(() =>
      createPluginRegistry([
        { ...newsPlugin, contentTypes: [{ contentType: 'invalid', displayName: 'Invalid' }] },
      ])
    ).toThrow('invalid_plugin_content_type:invalid');
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          auditEvents: [{ eventType: 'other.created' }],
        },
      ])
    ).toThrow('plugin_audit_event_namespace_mismatch:news:other:other.created');
  });

  it('rejects plugin route guardrail bypass fields and non-canonical paths', () => {
    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          routes: [
            {
              id: 'news.bypass',
              path: '/plugins/news',
              component,
              beforeLoad: () => undefined,
            } as never,
          ],
        },
      ])
    ).toThrow('plugin_guardrail_route_bypass:news:news.bypass:beforeLoad');

    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          routes: [
            {
              id: 'news.loader',
              path: '/plugins/news',
              component,
              loader: () => undefined,
            } as never,
          ],
        },
      ])
    ).toThrow('plugin_guardrail_route_bypass:news:news.loader:loader');

    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          routes: [
            {
              id: 'news.foreign',
              path: '/admin/news',
              component,
            },
          ],
        },
      ])
    ).toThrow('plugin_guardrail_route_bypass:news:news.foreign:path');

    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          routes: [
            {
              id: 'news.list',
              path: '/plugins/news',
              guard: 'news.read',
              accessRequirement: {
                kind: 'tenant',
                moduleId: 'news',
                actions: { mode: 'allOf', values: ['news.read'] },
              },
              component,
            },
          ],
          adminResources: definePluginAdminResources('news', [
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
                  list: { bindingKey: 'news.list' },
                },
              },
            },
          ]),
        },
      ])
    ).toThrow('plugin_guardrail_route_bypass:news:news.list:path');

    expect(() =>
      createPluginRegistry([
        {
          ...newsPlugin,
          routes: [
            {
              id: 'news.list',
              path: '/plugins/news/',
              guard: 'news.read',
              accessRequirement: {
                kind: 'tenant',
                moduleId: 'news',
                actions: { mode: 'allOf', values: ['news.read'] },
              },
              component,
            },
          ],
          adminResources: definePluginAdminResources('news', [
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
                  list: { bindingKey: 'news.list' },
                },
              },
            },
          ]),
        },
      ])
    ).toThrow('plugin_guardrail_route_bypass:news:news.list:path');
  });

  it('rejects plugin authorization, audit, persistence and dynamic-registration bypass fields', () => {
    expect(() =>
      createBuildTimeRegistry({
        plugins: [
          {
            ...newsPlugin,
            actions: [
              {
                id: 'news.approve',
                titleKey: 'news.actions.approve',
                authorize: () => true,
              } as never,
            ],
          },
        ],
      })
    ).toThrow('plugin_guardrail_authorization_bypass:news:news.approve:authorize');

    expect(() =>
      createBuildTimeRegistry({
        plugins: [
          {
            ...newsPlugin,
            auditEvents: [{ eventType: 'news.created', emitAudit: () => undefined } as never],
          },
        ],
      })
    ).toThrow('plugin_guardrail_audit_bypass:news:news.created:emitAudit');

    expect(() =>
      createBuildTimeRegistry({
        plugins: [
          {
            ...newsPlugin,
            contentTypes: [
              { contentType: 'news.article', displayName: 'Article', repository: {} } as never,
            ],
          },
        ],
      })
    ).toThrow('plugin_guardrail_persistence_bypass:news:news.article:repository');

    expect(() =>
      createBuildTimeRegistry({
        plugins: [
          {
            ...newsPlugin,
            registerContentType: () => undefined,
          } as never,
        ],
      })
    ).toThrow('plugin_guardrail_dynamic_registration:news:news:registerContentType');
  });

  it('keeps phased build-time registry failures deterministic', () => {
    expect(() =>
      createBuildTimeRegistry({
        plugins: [
          {
            ...newsPlugin,
            contentTypes: [
              { contentType: 'news.article', displayName: 'Article', repository: {} } as never,
            ],
          },
        ],
      })
    ).toThrow('plugin_guardrail_persistence_bypass:news:news.article:repository');

    expect(() =>
      createBuildTimeRegistry({
        plugins: [
          {
            ...newsPlugin,
            auditEvents: [{ eventType: 'news.created' }, { eventType: 'news.created' }],
          },
        ],
      })
    ).toThrow('duplicate_plugin_audit_event:news.created');

    expect(() =>
      createBuildTimeRegistry({
        plugins: [
          {
            ...newsPlugin,
            routes: [
              {
                id: 'news.missing-action',
                path: '/plugins/news/missing',
                actionId: 'news.missing',
                component,
              },
            ],
          },
        ],
      })
    ).toThrow('plugin_route_action_missing:news:news.missing-action:news.missing');
  });

  it('fails fast when host admin resources conflict with plugin admin resources', () => {
    expect(() =>
      createBuildTimeRegistry({
        plugins: [newsPlugin],
        adminResources: [
          {
            resourceId: 'host.sources',
            basePath: 'sources',
            titleKey: 'host.sources.title',
            guard: 'content',
            views: {
              list: { bindingKey: 'host.sources.list' },
              create: { bindingKey: 'host.sources.create' },
              detail: { bindingKey: 'host.sources.detail' },
            },
          },
        ],
      })
    ).toThrow('admin_resource_base_path_conflict:news.sources:host.sources:sources');
  });

  it('keeps plugin UI components and host-invoked content validation hooks allowed', () => {
    const validatePayload = () => [] as const;
    const viewComponent = () => null;
    const registry = createBuildTimeRegistry({
      plugins: [
        {
          ...newsPlugin,
          contentHistory: { mode: 'host', coverage: 'studio_mutations' },
          viewBindings: [{ bindingKey: 'newsEditor', component: viewComponent }],
          contentTypes: [
            {
              contentType: 'news.article',
              displayName: 'Article',
              titleKey: 'news.contentTypes.article.title',
              validatePayload,
            },
          ],
        },
      ],
    });

    expect(registry.routes[0]?.component).toBe(component);
    expect(registry.pluginRegistry.get('news')?.viewBindings?.[0]?.component).toBe(viewComponent);
    expect(registry.contentTypes[0]?.validatePayload).toBe(validatePayload);
    expect(registry.contentTypes[0]?.titleKey).toBe('news.contentTypes.article.title');
  });

  it('collects registered studio content types from plugins and resolves detail paths', () => {
    const registry = createBuildTimeRegistry({
      plugins: [
        {
          ...newsPlugin,
          contentHistory: { mode: 'host', coverage: 'studio_mutations' },
          contentTypes: [
            {
              contentType: 'news.article',
              displayName: 'Article',
              studioContentType: {
                description: 'Artikel',
                requiredReadAction: 'news.read',
                requiredCreateAction: 'news.create',
                createPath: '/admin/news/new',
                detailPath: '/admin/news/$id',
              },
            },
          ],
        },
      ],
    });

    expect(registry.studioContentTypes).toEqual([
      {
        contentType: 'news.article',
        displayName: 'Article',
        description: 'Artikel',
        requiredReadAction: 'news.read',
        requiredCreateAction: 'news.create',
        createPath: '/admin/news/new',
        detailPath: '/admin/news/$id',
      },
    ]);
    expect(resolveStudioContentDetailPath(registry.studioContentTypes[0]!, 'news-7')).toBe(
      '/admin/news/news-7'
    );
  });

  it('publishes unique Mainserver GenericItem ownership in the build-time snapshot', () => {
    const registry = createBuildTimeRegistry({
      plugins: [
        {
          id: 'faq',
          displayName: 'FAQ',
          routes: [],
          contentTypes: [
            {
              contentType: 'faq.faq',
              displayName: 'FAQ',
              mainserverGenericType: 'FAQ',
            },
          ],
        },
      ],
    });

    expect([...registry.mainserverGenericTypeRegistry.entries()]).toEqual([['FAQ', 'faq.faq']]);
  });
});

describe('admin resource registry', () => {
  const reports = {
    resourceId: 'news.reports',
    basePath: '/reports/',
    titleKey: 'news.reports.title',
    guard: 'content' as const,
    views: {
      list: { bindingKey: 'news.reports.list' },
      create: { bindingKey: 'news.reports.create' },
      detail: { bindingKey: 'news.reports.detail' },
    },
  };

  const specializedContentResource = {
    resourceId: 'news.content',
    basePath: 'news',
    titleKey: 'news.navigation.title',
    guard: 'content' as const,
    views: {
      list: { bindingKey: 'content' },
      create: { bindingKey: 'contentCreate' },
      detail: { bindingKey: 'contentDetail' },
    },
    contentUi: {
      contentType: 'news.article',
      bindings: {
        list: { bindingKey: 'news.list' },
        detail: { bindingKey: 'news.detail' },
        editor: { bindingKey: 'news.editor' },
      },
    },
  };

  it('normalizes resources and rejects duplicate ids or paths', () => {
    const registry = createAdminResourceRegistry([reports]);

    expect(registry.get('news.reports')?.basePath).toBe('reports');
    expect(mergeAdminResourceDefinitions([reports])).toEqual([registry.get('news.reports')]);
    expect(() => createAdminResourceRegistry([reports, reports])).toThrow(
      'duplicate_admin_resource:news.reports'
    );
    expect(() =>
      createAdminResourceRegistry([
        { ...reports, resourceId: 'news.reports-a' },
        { ...reports, resourceId: 'news.reports-b' },
      ])
    ).toThrow('admin_resource_base_path_conflict:news.reports-a:news.reports-b:reports');
  });

  it('normalizes specialized content ui bindings for content resources', () => {
    const registry = createAdminResourceRegistry([specializedContentResource]);

    expect(registry.get('news.content')?.contentUi).toEqual({
      contentType: 'news.article',
      bindings: {
        list: { bindingKey: 'news.list' },
        detail: { bindingKey: 'news.detail' },
        editor: { bindingKey: 'news.editor' },
      },
    });
  });

  it('validates namespace, base path and required views', () => {
    expect(() => definePluginAdminResources('core', [])).toThrow('reserved_plugin_namespace:core');
    expect(() =>
      definePluginAdminResources('news', [{ ...reports, resourceId: 'other.reports' }])
    ).toThrow('plugin_admin_resource_namespace_mismatch:news:other:other.reports');
    expect(() => createAdminResourceRegistry([{ ...reports, basePath: ' / ' }])).toThrow(
      'invalid_admin_resource_base_path'
    );
    expect(() => createAdminResourceRegistry([{ ...reports, basePath: 'nested/path' }])).toThrow(
      'invalid_admin_resource_base_path:nested/path'
    );
    expect(() => createAdminResourceRegistry([{ ...reports, basePath: 'UPPER' }])).toThrow(
      'invalid_admin_resource_base_path:UPPER'
    );
    expect(() =>
      createAdminResourceRegistry([
        { ...reports, views: { ...reports.views, summary: { bindingKey: 'x' } } } as never,
      ])
    ).toThrow('plugin_guardrail_unsupported_binding:news:news.reports:views.summary');
    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          views: { ...reports.views, history: { bindingKey: 'news.reports.history', extra: true } },
        } as never,
      ])
    ).toThrow('plugin_guardrail_unsupported_binding:news:news.reports.history:extra');
    expect(() =>
      createAdminResourceRegistry([
        { ...reports, views: { ...reports.views, detail: { bindingKey: '' } } },
      ])
    ).toThrow('invalid_admin_resource_view:news.reports:detail');
    expect(() =>
      createAdminResourceRegistry([
        {
          ...specializedContentResource,
          contentUi: {
            contentType: 'news.article',
            bindings: {
              list: { bindingKey: 'news.list', unsupported: true } as never,
            },
          },
        },
      ])
    ).toThrow(
      'plugin_guardrail_unsupported_binding:news:news.content.contentUi.bindings.list:unsupported'
    );
    expect(() =>
      createAdminResourceRegistry([
        {
          ...specializedContentResource,
          guard: 'adminUsers' as const,
        },
      ])
    ).toThrow('invalid_admin_resource_content_ui_guard:news.content:adminUsers');
    expect(() =>
      definePluginAdminResources('news', [
        {
          ...specializedContentResource,
          contentUi: {
            contentType: 'events.article',
          },
        },
      ])
    ).toThrow('plugin_admin_resource_content_type_namespace_mismatch:news:events:events.article');
  });

  it('normalizes host-managed list and detail capabilities', () => {
    const registry = createAdminResourceRegistry([
      {
        ...reports,
        capabilities: {
          list: {
            search: {
              placeholderKey: 'news.reports.search.placeholder',
              fields: [' title ', 'summary'],
            },
            filters: [
              {
                id: ' status ',
                labelKey: 'news.reports.filters.status',
                bindingKey: ' news.reports.filters.status ',
                options: [
                  { value: ' draft ', labelKey: 'news.reports.status.draft' },
                  { value: 'published', labelKey: 'news.reports.status.published' },
                ],
                defaultValue: 'draft',
              },
            ],
            sorting: {
              defaultField: 'updatedAt',
              defaultDirection: 'desc',
              fields: [
                {
                  id: 'updatedAt',
                  labelKey: 'news.reports.sort.updatedAt',
                  bindingKey: 'news.reports.updatedAt',
                },
              ],
            },
            pagination: {
              defaultPageSize: 25,
              pageSizeOptions: [10, 25, 50],
            },
            bulkActions: [
              {
                id: 'archive',
                labelKey: 'news.reports.bulk.archive',
                actionId: 'content.changeStatus',
                bindingKey: 'news.reports.bulk.archive',
                selectionModes: ['explicitIds', 'allMatchingQuery'],
              },
            ],
          },
          detail: {
            history: {
              bindingKey: 'news.reports.history',
              titleKey: 'news.reports.history.title',
            },
            revisions: {
              bindingKey: 'news.reports.revisions',
              restoreActionId: 'content.readHistory',
              titleKey: 'news.reports.revisions.title',
            },
          },
        },
      },
    ]);

    expect(registry.get('news.reports')?.capabilities).toMatchObject({
      list: {
        search: {
          param: 'q',
          placeholderKey: 'news.reports.search.placeholder',
          fields: ['title', 'summary'],
        },
        filters: [
          {
            id: 'status',
            param: 'status',
            defaultValue: 'draft',
            options: [
              { value: 'draft', labelKey: 'news.reports.status.draft' },
              { value: 'published', labelKey: 'news.reports.status.published' },
            ],
          },
        ],
        sorting: {
          param: 'sort',
          defaultField: 'updatedAt',
          defaultDirection: 'desc',
        },
        pagination: {
          pageParam: 'page',
          pageSizeParam: 'pageSize',
        },
        bulkActions: [
          {
            id: 'archive',
            actionId: 'content.changeStatus',
            selectionModes: ['explicitIds', 'allMatchingQuery'],
          },
        ],
      },
      detail: {
        history: {
          bindingKey: 'news.reports.history',
        },
        revisions: {
          restoreActionId: 'content.readHistory',
        },
      },
    });
  });

  it('rejects unsupported or conflicting admin resource capabilities', () => {
    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              search: { placeholderKey: 'news.search', fields: ['title'], custom: true },
            },
          },
        } as never,
      ])
    ).toThrow(
      'plugin_guardrail_unsupported_binding:news:news.reports.capabilities.list.search:custom'
    );

    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              search: { param: 'status', placeholderKey: 'news.search', fields: ['title'] },
              filters: [
                {
                  id: 'status',
                  labelKey: 'news.status',
                  bindingKey: 'news.status',
                  options: [{ value: 'draft', labelKey: 'news.draft' }],
                },
              ],
            },
          },
        },
      ])
    ).toThrow('duplicate_admin_resource_search_param:news.reports:status');

    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              bulkActions: [
                {
                  id: 'archive',
                  labelKey: 'news.archive',
                  actionId: 'archive',
                  bindingKey: 'news.archive',
                  selectionModes: ['explicitIds'],
                },
              ],
            },
          },
        },
      ])
    ).toThrow(
      'invalid_admin_resource_action_id:news.reports:capabilities.list.bulkActions.archive.actionId:archive'
    );
  });

  it('rejects invalid admin resource list capability branches', () => {
    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              search: { placeholderKey: 'news.search', fields: [] },
            },
          },
        },
      ])
    ).toThrow('invalid_admin_resource_capability:news.reports:capabilities.list.search.fields');

    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              filters: [
                {
                  id: 'status',
                  labelKey: 'news.status',
                  bindingKey: 'news.status',
                  options: [],
                },
              ],
            },
          },
        },
      ])
    ).toThrow(
      'invalid_admin_resource_capability:news.reports:capabilities.list.filters.status.options'
    );

    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              filters: [
                {
                  id: 'status',
                  labelKey: 'news.status',
                  bindingKey: 'news.status',
                  defaultValue: 'archived',
                  options: [{ value: 'draft', labelKey: 'news.draft' }],
                },
              ],
            },
          },
        },
      ])
    ).toThrow('invalid_admin_resource_filter_default:news.reports:status:archived');

    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              filters: [
                {
                  id: 'status',
                  labelKey: 'news.status',
                  bindingKey: 'news.status',
                  options: [{ value: 'draft', labelKey: 'news.draft' }],
                },
                {
                  id: 'status',
                  labelKey: 'news.status.duplicate',
                  bindingKey: 'news.status.duplicate',
                  options: [{ value: 'published', labelKey: 'news.published' }],
                },
              ],
            },
          },
        },
      ])
    ).toThrow('duplicate_admin_resource_filter:news.reports:status');

    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              sorting: {
                defaultField: 'title',
                defaultDirection: 'asc',
                fields: [],
              },
            },
          },
        },
      ])
    ).toThrow('invalid_admin_resource_capability:news.reports:capabilities.list.sorting.fields');

    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              sorting: {
                defaultField: 'missing',
                defaultDirection: 'asc',
                fields: [{ id: 'title', labelKey: 'news.title', bindingKey: 'news.title' }],
              },
            },
          },
        },
      ])
    ).toThrow('invalid_admin_resource_sort_default:news.reports:missing');

    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              sorting: {
                defaultField: 'title',
                defaultDirection: 'sideways' as never,
                fields: [{ id: 'title', labelKey: 'news.title', bindingKey: 'news.title' }],
              },
            },
          },
        },
      ])
    ).toThrow('invalid_admin_resource_sort_direction:news.reports:sideways');
  });

  it('rejects invalid admin resource pagination and bulk action branches', () => {
    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              pagination: {
                defaultPageSize: 0,
                pageSizeOptions: [25],
              },
            },
          },
        },
      ])
    ).toThrow('invalid_admin_resource_pagination:news.reports');

    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              pagination: {
                defaultPageSize: 25,
                pageSizeOptions: [25, 25],
              },
            },
          },
        },
      ])
    ).toThrow('duplicate_admin_resource_page_size:news.reports:25');

    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              pagination: {
                defaultPageSize: 50,
                pageSizeOptions: [25],
              },
            },
          },
        },
      ])
    ).toThrow('invalid_admin_resource_pagination_default:news.reports:50');

    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              bulkActions: [
                {
                  id: 'archive',
                  labelKey: 'news.archive',
                  actionId: 'news.archive',
                  bindingKey: 'news.archive',
                  selectionModes: [],
                },
              ],
            },
          },
        },
      ])
    ).toThrow('invalid_admin_resource_bulk_action_selection:news.reports:archive');

    expect(() =>
      createAdminResourceRegistry([
        {
          ...reports,
          capabilities: {
            list: {
              bulkActions: [
                {
                  id: 'archive',
                  labelKey: 'news.archive',
                  actionId: 'news.archive',
                  bindingKey: 'news.archive',
                  selectionModes: ['explicitIds'],
                },
                {
                  id: 'archive',
                  labelKey: 'news.archive.duplicate',
                  actionId: 'news.archive',
                  bindingKey: 'news.archive.duplicate',
                  selectionModes: ['currentPage'],
                },
              ],
            },
          },
        },
      ])
    ).toThrow('duplicate_admin_resource_bulk_action:news.reports:archive');
  });

  it('normalizes sparse admin resource capabilities and rejects invalid resource identifiers', () => {
    const registry = createAdminResourceRegistry([
      {
        ...reports,
        capabilities: {
          detail: {},
        },
      },
    ]);

    expect(registry.get('news.reports')?.capabilities).toEqual({
      list: undefined,
      detail: { history: undefined, revisions: undefined },
    });
    expect(() =>
      definePluginAdminResources('news', [{ ...reports, resourceId: 'reports' }])
    ).toThrow('invalid_plugin_admin_resource:reports');
    expect(() => createAdminResourceRegistry([{ ...reports, titleKey: ' ' }])).toThrow(
      'invalid_admin_resource_definition'
    );
  });

  it('rejects content ui contributions without a content type', () => {
    expect(() =>
      createAdminResourceRegistry([
        {
          ...specializedContentResource,
          contentUi: {
            contentType: '   ',
            bindings: {
              editor: { bindingKey: 'news.editor' },
            },
          },
        },
      ])
    ).toThrow('invalid_admin_resource_content_type:news.content');
  });
});

describe('content type registry', () => {
  it('normalizes plugin content types and resolves registered definitions', () => {
    const definitions = definePluginContentTypes('news', [
      {
        contentType: ' news.article ',
        displayName: ' Article ',
        actions: [{ key: ' publish ', label: ' Publish ', domainCapability: 'content.publish' }],
      },
    ]);
    const registry = createContentTypeRegistry(definitions);

    expect(registry.get('news.article')?.displayName).toBe('Article');
    expect(registry.get('news.article')?.actions).toEqual([
      { key: 'publish', label: 'Publish', domainCapability: 'content.publish' },
    ]);
    expect(getContentTypeDefinition(registry, ' news.article ')).toBe(registry.get('news.article'));
  });

  it('rejects invalid content type definitions', () => {
    expect(() => definePluginContentTypes('core', [])).toThrow('reserved_plugin_namespace:core');
    expect(() =>
      definePluginContentTypes('news', [{ contentType: 'other.article', displayName: 'Other' }])
    ).toThrow('plugin_content_type_namespace_mismatch:news:other:other.article');
    expect(() => createContentTypeRegistry([{ contentType: '', displayName: 'Missing' }])).toThrow(
      'invalid_content_type_definition'
    );
    expect(() =>
      createContentTypeRegistry([
        { contentType: 'news.article', displayName: 'Article' },
        { contentType: 'news.article', displayName: 'Duplicate' },
      ])
    ).toThrow('duplicate_content_type:news.article');
    expect(() =>
      createContentTypeRegistry([
        {
          contentType: 'news.article',
          displayName: 'Article',
          actions: [{ key: 'publish', label: 'Publish' } as never],
        },
      ])
    ).toThrow('capability_mapping_missing:news.article:publish');
    expect(() =>
      createContentTypeRegistry([
        {
          contentType: 'news.article',
          displayName: 'Article',
          actions: [
            { key: 'publish', label: 'Publish', domainCapability: 'content.unknown' } as never,
          ],
        },
      ])
    ).toThrow('capability_mapping_missing:news.article:publish');
  });
});

describe('audit event helpers', () => {
  it('validates audit event namespaces', () => {
    expect(
      definePluginAuditEvents('news', [
        { eventType: ' news.created ', titleKey: ' news.audit.created ' },
      ])
    ).toEqual([{ eventType: 'news.created', titleKey: 'news.audit.created' }]);
    expect(() => definePluginAuditEvents('core', [])).toThrow('reserved_plugin_namespace:core');
    expect(() => definePluginAuditEvents('news', [{ eventType: 'other.created' }])).toThrow(
      'plugin_audit_event_namespace_mismatch:news:other:other.created'
    );
    expect(() =>
      createPluginAuditEventRegistry([
        {
          ...newsPlugin,
          auditEvents: [{ eventType: 'news.created' }, { eventType: 'news.created' }],
        },
      ])
    ).toThrow('duplicate_plugin_audit_event:news.created');
  });
});

it('validates and carries administrator permission exclusions through module registries', () => {
  const moduleIam = definePluginModuleIamContract('recordings', { moduleId: 'recordings', permissionIds: ['recordings.manage','recordings.review'], systemRoles: [{ roleName: 'system_admin', permissionIds: ['recordings.manage'] }], systemAdminPermissionExclusions: ['recordings.review'] });
  const registry = createPluginModuleIamRegistry([{ id: 'recordings', displayName: 'Synthetic recordings', permissions: [{ id: 'recordings.manage' }, { id: 'recordings.review' }], moduleIam }]);
  expect(registry.get('recordings')?.systemAdminPermissionExclusions).toEqual(['recordings.review']);
  expect(() => definePluginModuleIamContract('recordings', { ...moduleIam, systemAdminPermissionExclusions: ['another.review'] })).toThrow('unknown_plugin_module_iam_permission_exclusion');
});
