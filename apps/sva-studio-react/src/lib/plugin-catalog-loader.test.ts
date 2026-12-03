import { describe, expect, it, vi } from 'vitest';

import { createStandardContentPluginContribution, definePluginManifest } from '@sva/plugin-sdk';

import {
  createStudioPluginCatalogSeed,
  createStudioPluginCatalogReport,
  extractPluginDefinition,
  getPackagePluginDescriptorCandidates,
  getPackagePluginModuleCandidates,
  getWorkspacePluginDescriptorCandidates,
  getWorkspacePluginModuleCandidates,
  studioHostPluginPlatform,
} from './plugin-catalog-loader.js';
import { resolveNamedWorkspacePluginCatalog } from './plugin-catalog-config.js';

describe('plugin catalog loader', () => {
  it('advertises the export capability required by data-exporting plugins', () => {
    expect(studioHostPluginPlatform.capabilities).toContain('exports');
  });

  it('prefers source entries for workspace plugins and manifest entries for packaged plugins', () => {
    const manifest = definePluginManifest({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'active',
      tenantActivationPolicy: 'optional',
      version: '0.0.1',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^0.0.1' },
      entryPoints: { descriptor: './dist/plugin.js', browser: './dist/index.js' },
    });

    expect(getWorkspacePluginModuleCandidates(manifest)).toEqual([
      'dist/index.js',
      'src/index.ts',
      'src/index.tsx',
    ]);
    expect(getPackagePluginModuleCandidates(manifest)).toEqual(['dist/index.js']);
    expect(getWorkspacePluginDescriptorCandidates(manifest)).toEqual([
      'dist/plugin.js',
      'src/plugin.ts',
      'src/plugin.tsx',
    ]);
    expect(getPackagePluginDescriptorCandidates(manifest)).toEqual(['dist/plugin.js']);

    const withoutDescriptor = definePluginManifest({
      ...manifest,
      entryPoints: { browser: './dist/index.js' },
    });
    expect(getWorkspacePluginDescriptorCandidates(withoutDescriptor)).toEqual([]);
    expect(getPackagePluginDescriptorCandidates(withoutDescriptor)).toEqual([]);
  });

  it('binds a browser route and action from one named-profile catalog declaration', async () => {
    const manifest = definePluginManifest({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'active',
      tenantActivationPolicy: 'optional',
      version: '0.0.1',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^0.0.1' },
      entryPoints: { descriptor: './dist/plugin.js', browser: './dist/index.js' },
    });
    const accessRequirement = {
      kind: 'tenant',
      moduleId: 'news',
      actions: { mode: 'allOf', values: ['news.open'] },
    } as const;
    const descriptor = {
      id: 'news',
      displayName: 'News',
      permissions: [{ id: 'news.open', titleKey: 'news.open' }],
      actions: [{ id: 'news.open', titleKey: 'news.open', accessRequirement }],
      routes: [
        {
          id: 'news.home',
          path: '/plugins/news',
          actionId: 'news.open',
          accessRequirement,
          documentation: { kind: 'page', id: 'news.home', pageType: 'overview' },
        },
      ],
    };
    const component = () => null;
    const newsEditor = () => null;
    const report = await createStudioPluginCatalogReport({
      catalogConfig: resolveNamedWorkspacePluginCatalog(
        [
          {
            pluginId: 'news',
            sourceType: 'workspace',
            enabled: true,
            sourceRef: 'packages/plugin-news',
          },
        ],
        'studio'
      ),
      resolveManifest: () => manifest,
      resolvePluginModule: async () => ({ descriptor }),
      resolveBrowserModule: async () => ({
        plugin: { ...descriptor, routes: [{ ...descriptor.routes[0], component }] },
        pluginViewBindings: [
          { bindingKey: 'newsEditor', component: newsEditor, allowPrincipalContextSwitch: true },
        ],
      }),
    });

    expect(report.issues).toEqual([]);
    expect(report.snapshot.registry.pluginActionRegistry.has('news.open')).toBe(true);
    expect(report.snapshot.registry.pluginRegistry.get('news')?.routes[0]?.component).toBe(
      component
    );
    expect(report.snapshot.registry.pluginRegistry.get('news')?.viewBindings).toEqual([
      { bindingKey: 'newsEditor', component: newsEditor, allowPrincipalContextSwitch: true },
    ]);
  });

  it('rejects a browser route that does not match the descriptor', async () => {
    const manifest = definePluginManifest({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'active',
      tenantActivationPolicy: 'optional',
      version: '0.0.1',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^0.0.1' },
      entryPoints: { descriptor: './dist/plugin.js', browser: './dist/index.js' },
    });
    await expect(
      createStudioPluginCatalogReport({
        catalogConfig: [
          {
            pluginId: 'news',
            sourceType: 'workspace',
            enabled: true,
            sourceRef: 'packages/plugin-news',
          },
        ],
        resolveManifest: () => manifest,
        resolvePluginModule: async () => ({
          descriptor: {
            id: 'news',
            displayName: 'News',
            routes: [
              {
                id: 'news.home',
                path: '/plugins/news',
                documentation: { kind: 'page', id: 'news.home', pageType: 'overview' },
              },
            ],
          },
        }),
        resolveBrowserModule: async () => ({
          plugin: {
            id: 'news',
            displayName: 'News',
            routes: [{ id: 'other.home', path: '/plugins/news', component: () => null }],
          },
        }),
      })
    ).rejects.toThrow('plugin_browser_descriptor_mismatch:news');
  });

  it('rejects a browser route without a component binding', async () => {
    const manifest = definePluginManifest({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'active',
      tenantActivationPolicy: 'optional',
      version: '0.0.1',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^0.0.1' },
      entryPoints: { descriptor: './dist/plugin.js', browser: './dist/index.js' },
    });
    const descriptor = {
      id: 'news',
      displayName: 'News',
      routes: [{ id: 'news.home', path: '/plugins/news' }],
    };

    await expect(
      createStudioPluginCatalogReport({
        catalogConfig: [
          {
            pluginId: 'news',
            sourceType: 'workspace',
            enabled: true,
            sourceRef: 'packages/plugin-news',
          },
        ],
        resolveManifest: () => manifest,
        resolvePluginModule: async () => ({ descriptor }),
        resolveBrowserModule: async () => ({ plugin: descriptor }),
      })
    ).rejects.toThrow('plugin_browser_route_binding_mismatch:news:news.home');
  });

  it('builds catalog seeds from config and fails closed on unresolved manifests', () => {
    const manifest = definePluginManifest({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'active',
      tenantActivationPolicy: 'optional',
      version: '0.0.1',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^0.0.1' },
      entryPoints: { browser: './dist/index.js' },
    });

    const seed = createStudioPluginCatalogSeed({
      catalogConfig: [
        {
          pluginId: 'news',
          sourceType: 'workspace',
          enabled: true,
          sourceRef: 'packages/plugin-news',
        },
        {
          pluginId: 'missing',
          sourceType: 'workspace',
          enabled: true,
          sourceRef: 'packages/plugin-missing',
        },
      ],
      resolveManifest: (entry) => (entry.pluginId === 'news' ? manifest : undefined),
    });

    expect(seed.catalog).toEqual([
      expect.objectContaining({
        pluginId: 'news',
        sourceRef: 'packages/plugin-news',
      }),
    ]);
    expect(seed.issues).toContainEqual(
      expect.objectContaining({
        pluginId: 'missing',
        code: 'plugin_module_missing',
      })
    );
  });

  it('creates a compatible snapshot from config, manifests and module exports', async () => {
    const manifest = definePluginManifest({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'active',
      tenantActivationPolicy: 'optional',
      version: '0.0.1',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^0.0.1', requiredCapabilities: ['routing'] },
      entryPoints: { browser: './dist/index.js' },
    });

    const report = await createStudioPluginCatalogReport({
      catalogConfig: [
        {
          pluginId: 'news',
          sourceType: 'workspace',
          enabled: true,
          sourceRef: 'packages/plugin-news',
        },
      ],
      resolveManifest: () => manifest,
      resolvePluginModule: async () => ({
        pluginNews: {
          id: 'news',
          displayName: 'News',
          routes: [],
          navigation: [],
          translations: {},
        },
      }),
    });

    expect(report.snapshot.registry.plugins.map((plugin) => plugin.id)).toEqual(['news']);
    expect(report.issues).toEqual([]);
  });

  it('loads an installed distribution through the same catalog and snapshot contract', async () => {
    const manifest = definePluginManifest({
      pluginId: 'weather',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'active',
      tenantActivationPolicy: 'optional',
      version: '1.2.3',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^0.0.1', requiredCapabilities: ['routing'] },
      entryPoints: { browser: './dist/index.js' },
    });

    const report = await createStudioPluginCatalogReport({
      catalogConfig: [
        {
          pluginId: 'weather',
          sourceType: 'installed-distribution',
          enabled: true,
          sourceRef: '@vendor/plugin-weather',
        },
      ],
      resolveManifest: () => manifest,
      resolvePluginModule: async () => ({
        pluginWeather: {
          id: 'weather',
          displayName: 'Weather',
          routes: [],
          navigation: [],
          translations: {},
        },
      }),
    });

    expect(report.snapshot.registry.plugins.map((plugin) => plugin.id)).toEqual(['weather']);
    expect(report.activeCatalog).toEqual([
      expect.objectContaining({
        pluginId: 'weather',
        sourceType: 'installed-distribution',
      }),
    ]);
    expect(report.issues).toEqual([]);
  });

  it('fails closed when the manifest cannot be resolved', async () => {
    const report = await createStudioPluginCatalogReport({
      catalogConfig: [
        {
          pluginId: 'weather',
          sourceType: 'installed-distribution',
          enabled: true,
          sourceRef: '@vendor/plugin-weather',
        },
      ],
      resolveManifest: () => undefined,
      resolvePluginModule: async () => undefined,
    });

    expect(report.snapshot.registry.plugins).toHaveLength(0);
    expect(report.issues).toContainEqual(
      expect.objectContaining({
        pluginId: 'weather',
        code: 'plugin_module_missing',
        severity: 'error',
      })
    );
  });

  it('does not load plugin modules for disabled catalog entries', async () => {
    const manifest = definePluginManifest({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'active',
      tenantActivationPolicy: 'optional',
      version: '0.0.1',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^0.0.1', requiredCapabilities: ['routing'] },
      entryPoints: { browser: './dist/index.js' },
    });
    const resolvePluginModule = vi.fn(async () => ({
      pluginNews: {
        id: 'news',
        displayName: 'News',
        routes: [],
        navigation: [],
        translations: {},
      },
    }));

    const report = await createStudioPluginCatalogReport({
      catalogConfig: [
        {
          pluginId: 'news',
          sourceType: 'workspace',
          enabled: false,
          sourceRef: 'packages/plugin-news',
        },
      ],
      resolveManifest: () => manifest,
      resolvePluginModule,
    });

    expect(report.snapshot.registry.plugins).toHaveLength(0);
    expect(resolvePluginModule).not.toHaveBeenCalled();
  });

  it('keeps incompatible and missing descriptors out of all runtime registries', async () => {
    const incompatible = definePluginManifest({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'active',
      tenantActivationPolicy: 'optional',
      version: '0.0.1',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^999.0.0' },
      entryPoints: { descriptor: './dist/plugin.js', browser: './dist/index.js' },
    });
    const compatible = definePluginManifest({
      ...incompatible,
      pluginId: 'events',
      hostCompatibility: { studioVersionRange: '^0.0.1' },
    });
    const resolvePluginModule = vi.fn(async () => undefined);
    const resolveBrowserModule = vi.fn(async () => undefined);
    const report = await createStudioPluginCatalogReport({
      catalogConfig: [
        {
          pluginId: 'news',
          sourceType: 'workspace',
          enabled: true,
          sourceRef: 'packages/plugin-news',
        },
        {
          pluginId: 'events',
          sourceType: 'workspace',
          enabled: true,
          sourceRef: 'packages/plugin-events',
        },
      ],
      resolveManifest: (entry) => (entry.pluginId === 'news' ? incompatible : compatible),
      resolvePluginModule,
      resolveBrowserModule,
    });

    expect(resolvePluginModule).toHaveBeenCalledTimes(1);
    expect(resolveBrowserModule).not.toHaveBeenCalled();
    expect(report.issues.map(({ code }) => code)).toEqual([
      'plugin_incompatible_studio_version',
      'plugin_module_missing',
    ]);
    expect(report.snapshot.registry.plugins).toEqual([]);
    expect(report.snapshot.registry.pluginModuleIamContracts).toEqual([]);
    expect(report.snapshot.registry.jobTypes).toEqual([]);
    expect(report.snapshot.registry.tenantLifecycles).toEqual([]);
  });

  it('extracts plugin definitions from named exports only when they match the public contract', () => {
    expect(
      extractPluginDefinition({
        helper: { foo: 'bar' },
        pluginNews: {
          id: 'news',
          displayName: 'News',
          routes: [],
          navigation: [],
          translations: {},
        },
      })
    ).toMatchObject({
      id: 'news',
      displayName: 'News',
    });
    expect(
      extractPluginDefinition({
        metadata: {
          id: 'news',
          displayName: 'News',
          version: '1.0.0',
        },
      })
    ).toBeUndefined();
    expect(extractPluginDefinition({ helper: { foo: 'bar' } })).toBeUndefined();
  });
});

it('binds content mutations only in the validated browser snapshot', async () => {
  const contribution = createStandardContentPluginContribution({
    pluginId: 'sample',
    contentType: 'sample.entry',
    displayName: 'Sample',
    titleKey: 'sample.title',
    listBindingKey: 'sampleList',
    detailBindingKey: 'sampleDetail',
    editorBindingKey: 'sampleEditor',
  });
  const descriptor = {
    id: 'sample',
    displayName: 'Sample',
    routes: [],
    ...contribution,
    contentHistory: { mode: 'host', coverage: 'studio_mutations' } as const,
  };
  const execute = vi.fn(async () => undefined);
  const manifest = definePluginManifest({
    pluginId: 'sample',
    manifestVersion: 1,
    extensionTier: 'feature',
    status: 'active',
    tenantActivationPolicy: 'optional',
    version: '0.0.1',
    sdkVersion: '0.0.1',
    hostCompatibility: { studioVersionRange: '^0.0.1' },
    entryPoints: { descriptor: './dist/plugin.js', browser: './dist/index.js' },
  });
  const input = {
    catalogConfig: [
      {
        pluginId: 'sample',
        sourceType: 'workspace' as const,
        enabled: true,
        sourceRef: 'packages/sample',
      },
    ],
    resolveManifest: () => manifest,
    resolvePluginModule: async () => ({ descriptor }),
  };
  const browser = {
    ...descriptor,
    contentTypes: descriptor.contentTypes.map((definition) => ({
      ...definition,
      mutations: { delete: { requiredAction: 'sample.delete', execute } },
    })),
  };
  const report = await createStudioPluginCatalogReport({
    ...input,
    resolveBrowserModule: async () => ({ browser }),
  });
  expect(report.issues).toEqual([]);
  expect(report.snapshot.registry.studioContentTypes[0]?.mutations?.delete?.execute).toBe(execute);
  const server = await createStudioPluginCatalogReport(input);
  expect(server.snapshot.registry.studioContentTypes[0]?.mutations).toBeUndefined();
  const removed = await createStudioPluginCatalogReport({ ...input, catalogConfig: [] });
  expect(removed.snapshot.registry.contentTypes).toEqual([]);
  await expect(
    createStudioPluginCatalogReport({
      ...input,
      resolveBrowserModule: async () => ({
        browser: {
          ...browser,
          contentTypes: browser.contentTypes.map((definition) => ({
            ...definition,
            mutations: { delete: { requiredAction: 'other.delete', execute } },
          })),
        },
      }),
    })
  ).rejects.toThrow('invalid_content_mutation');
});
