import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../../packages/plugin-waste-management/src/waste-management.page.js', () => {
  throw new Error('browser_page_evaluated_on_server');
});
vi.mock('../../../../packages/plugin-waste-management/src/plugin.tsx', () => {
  throw new Error('browser_entry_evaluated_on_server');
});
vi.mock('../../../../packages/plugin-search/src/search-page.js', () => {
  throw new Error('search_browser_page_evaluated_on_server');
});
vi.mock('../../../../packages/plugin-ssf/src/admin.page.js', () => {
  throw new Error('ssf_browser_page_evaluated_on_server');
});

import { studioHostModuleContracts } from '#studio-module-iam-inputs';
import { studioServerPluginCatalogReport } from './plugin-catalog.server.js';
import { resolveInstalledPluginSources } from '../../plugin-installed-inputs.vite.js';

describe('server plugin catalog', () => {
  it('excludes the installed Studio workspace from the SSF profile', () => {
    expect(resolveInstalledPluginSources(process.cwd(), 'ssf').map(({ catalog }) => catalog.pluginId))
      .not.toContain('application-workspace');
  });

  it('registers the installed application workspace in the Studio distribution', () => {
    const registry = studioServerPluginCatalogReport.snapshot.registry;
    const plugin = registry.pluginRegistry.get('application-workspace');
    expect(plugin?.routes).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: '/plugins/application-workspace', layout: 'content-only' }),
      expect.objectContaining({ path: '/plugins/application-workspace/settings' }),
    ]));
    expect(registry.pluginServerHandlerRegistry.get('application-workspace.list')?.path).toBe(
      '/api/v1/plugins/application-workspace'
    );
    expect(registry.pluginServerHandlerRegistry.get('application-workspace.settings.save')?.method).toBe('PUT');
  });

  it('registers the host App module as a tenant dependency of Mehrsprachigkeit', () => {
    const { pluginModuleIamContracts } = studioServerPluginCatalogReport.snapshot.registry;
    expect(
      pluginModuleIamContracts.find(({ moduleId }) => moduleId === 'app-translations')
    ).toMatchObject({ requiredTenantModuleIds: ['app'] });
    expect(studioHostModuleContracts.some(({ moduleId }) => moduleId === 'app')).toBe(true);
  });

  it('registers static pages in the shared content navigation and retains its variant table', () => {
    const registry = studioServerPluginCatalogReport.snapshot.registry;
    const plugin = registry.pluginRegistry.get('static-pages');
    expect(registry.studioContentTypes).toContainEqual(
      expect.objectContaining({ contentType: 'static-pages.page' })
    );
    expect(plugin?.navigation).toEqual(
      expect.arrayContaining([expect.objectContaining({ to: '/admin/static-pages' })])
    );
    expect(plugin?.contentTypes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          contentType: 'static-pages.page',
          studioContentType: expect.objectContaining({
            requiredReadAction: 'static-pages.read',
            requiredCreateAction: 'static-pages.create',
            createPath: '/admin/static-pages/new',
            detailPath: '/admin/static-pages/$id',
          }),
        }),
      ])
    );
    expect(plugin?.adminResources).toEqual([
      expect.objectContaining({
        basePath: 'static-pages',
        capabilities: {
          list: {
            dedicatedRoute: true,
            pagination: { defaultPageSize: 25, pageSizeOptions: [10, 25, 50] },
          },
        },
        accessRequirements: expect.objectContaining({
          create: {
            kind: 'tenant',
            moduleId: 'static-pages',
            actions: { mode: 'allOf', values: ['static-pages.read', 'static-pages.create'] },
          },
        }),
        contentUi: expect.objectContaining({
          bindings: {
            list: { bindingKey: 'staticPagesList' },
            detail: { bindingKey: 'staticPagesDetail' },
            editor: { bindingKey: 'staticPagesCreate' },
          },
        }),
      }),
    ]);
    expect(plugin?.permissions?.map(({ id }) => id)).toEqual([
      'static-pages.read',
      'static-pages.create',
      'static-pages.update',
      'static-pages.delete',
    ]);
  });

  it('loads the active descriptors without evaluating browser pages', () => {
    const registry = studioServerPluginCatalogReport.snapshot.registry;
    expect(registry.pluginRegistry.has('app-translations')).toBe(true);
    expect(registry.pluginRegistry.get('search')?.routes[0]?.path).toBe('/plugins/search');
    expect(registry.pluginRegistry.get('ivcampus')).toMatchObject({
      navigation: [],
      settings: { routeId: 'ivcampus.settings' },
      routes: [{ path: '/plugins/ivcampus/settings' }],
    });
    expect(registry.pluginServerHandlerRegistry.get('search.query')?.path).toBe(
      '/api/v1/plugins/search/query'
    );
    expect(registry.pluginServerHandlerRegistry.get('search.availability')).toMatchObject({
      path: '/api/v1/plugins/search/availability',
      actionId: 'search.read',
      accessRequirement: { kind: 'tenant', moduleId: 'search' },
    });
    expect(registry.pluginTenantLifecycleRegistry.has('app-translations')).toBe(true);
    expect(registry.pluginRegistry.get('measurement-stations')?.contentHistory).toEqual({
      mode: 'host',
      coverage: 'studio_mutations',
    });
    expect(
      registry.studioContentTypes.some(
        (entry) => entry.contentType === 'measurement-stations.station'
      )
    ).toBe(true);
    // Rights-only plugin: its descriptor must load so the module and its IAM contract exist.
    expect(registry.pluginRegistry.get('weather')?.routes).toEqual([]);
    expect(
      registry.pluginModuleIamContracts.find(({ moduleId }) => moduleId === 'weather')?.permissionIds
    ).toEqual(['weather.appConfiguration.read', 'weather.appConfiguration.update']);
    expect(registry.pluginRegistry.get('app-general')?.routes).toEqual([]);
    expect(
      registry.pluginModuleIamContracts.find(({ moduleId }) => moduleId === 'app-general')
        ?.permissionIds
    ).toEqual(['app-general.appConfiguration.read', 'app-general.appConfiguration.update']);
    // Places (#2190): the poi IAM contract carries its content rights and the app settings rights,
    // so the additive permission sync (ADR-049) seeds both without touching existing roles.
    expect(
      registry.pluginModuleIamContracts.find(({ moduleId }) => moduleId === 'poi')?.permissionIds
    ).toEqual(
      expect.arrayContaining([
        'poi.read',
        'poi.update',
        'poi.appConfiguration.read',
        'poi.appConfiguration.update',
      ])
    );
    expect(registry.pluginRegistry.get('app-translations')?.routes[0]?.path).toBe(
      '/plugins/app-translations'
    );
    expect(
      registry.pluginTenantLifecycleRegistry
        .get('app-translations')
        ?.operations.map(({ operation }) => operation)
    ).toContain('readiness');
    expect(
      studioServerPluginCatalogReport.snapshot.registry.contentTypes.every(
        (definition) => definition.mutations === undefined
      )
    ).toBe(true);
    expect(
      studioServerPluginCatalogReport.snapshot.registry.pluginRegistry.has('waste-management')
    ).toBe(true);
    expect(
      [...studioServerPluginCatalogReport.snapshot.registry.pluginJobTypeRegistry.values()].some(
        (entry) => entry.ownerPluginId === 'waste-management'
      )
    ).toBe(true);
  });
});

it('derives assignment scopes from every registered content type and its declared operations', async () => {
  const { configureContentTypeAuthorization, resolvePermissionRuntimeScope } =
    await import('@sva/auth-runtime/server');
  const { studioContentTypes, pluginRegistry } = studioServerPluginCatalogReport.snapshot.registry;
  expect(studioContentTypes.length).toBeGreaterThan(0);
  configureContentTypeAuthorization([], studioContentTypes);
  for (const type of studioContentTypes) {
    const namespace = type.contentType.split('.')[0]!;
    const permissions = pluginRegistry.get(namespace)?.permissions?.map(({ id }) => id) ?? [];
    if (type.requiredCreateAction) {
      expect(permissions).toContain(type.requiredCreateAction);
      expect(resolvePermissionRuntimeScope({ permissionKey: type.requiredCreateAction })).toBe(
        'instance'
      );
    }
    const siblingTypes = studioContentTypes.filter((other) =>
      other.contentType.startsWith(namespace + '.')
    );
    if (siblingTypes.length === 1) {
      for (const [operation, key] of [
        ['update', type.requiredUpdateAction],
        ['delete', type.requiredDeleteAction],
      ] as const) {
        if (permissions.includes(namespace + '.' + operation))
          expect(key).toBe(namespace + '.' + operation);
      }
    }
    for (const action of [
      type.requiredReadAction,
      type.requiredUpdateAction,
      type.requiredDeleteAction,
    ]) {
      if (!action) continue;
      expect(permissions).toContain(action);
      expect(resolvePermissionRuntimeScope({ permissionKey: action }), action).toBe('record');
    }
  }
});
