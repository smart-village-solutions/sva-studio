import { describe, expect, it } from 'vitest';

import type { PluginDefinition } from './plugins.js';
import {
  createPluginSnapshot,
  definePluginCatalogEntry,
  definePluginExecutionContextCapabilities,
  definePluginManifest,
} from './plugin-platform-contracts.js';

const createTestPlugin = (): PluginDefinition => ({
  id: 'news',
  displayName: 'News',
  routes: [],
  navigation: [],
  translations: {},
});

const createPlatformTestPlugin = (): PluginDefinition => ({
  id: 'news',
  displayName: 'News administration',
  actions: [
    {
      id: 'news.manage-instances',
      titleKey: 'news.actions.manageInstances',
      accessRequirement: {
        kind: 'platform',
        roles: { mode: 'allOf', values: ['instance_registry_admin'] },
      },
    },
  ],
  routes: [
    {
      id: 'news-instance-management',
      path: '/plugins/news/instances',
      documentation: { kind: 'page', id: 'news.instances', pageType: 'overview' },
      actionId: 'news.manage-instances',
      accessRequirement: {
        kind: 'platform',
        roles: { mode: 'allOf', values: ['instance_registry_admin'] },
      },
      component: () => null,
    },
  ],
  navigation: [
    {
      id: 'news-instance-management-nav',
      to: '/plugins/news/instances',
      titleKey: 'news.navigation.instanceManagement',
      section: 'system',
      actionId: 'news.manage-instances',
      accessRequirement: {
        kind: 'platform',
        roles: { mode: 'allOf', values: ['instance_registry_admin'] },
      },
    },
  ],
  translations: {},
});

describe('plugin platform contracts', () => {
  it('normalizes published plugin manifests into a serializable host contract', () => {
    expect(
      definePluginManifest({
        pluginId: ' news ',
        manifestVersion: 1,
        extensionTier: 'admin',
        status: 'active',
        tenantActivationPolicy: 'automatic',
        version: '1.2.3',
        sdkVersion: '0.0.1',
        hostCompatibility: {
          studioVersionRange: '^2.0.0',
          requiredCapabilities: [' routing ', ' jobs '],
        },
        entryPoints: {
          descriptor: './dist/plugin.js',
          browser: './dist/browser.js',
          server: './dist/server.js',
          jobs: './dist/jobs.js',
        },
        runtimeRequirements: {
          jobs: ' waste-management.operations ',
        },
      })
    ).toEqual({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'admin',
      status: 'active',
      tenantActivationPolicy: 'automatic',
      version: '1.2.3',
      sdkVersion: '0.0.1',
      hostCompatibility: {
        studioVersionRange: '^2.0.0',
        requiredCapabilities: ['jobs', 'routing'],
      },
      entryPoints: {
        descriptor: './dist/plugin.js',
        browser: './dist/browser.js',
        server: './dist/server.js',
        jobs: './dist/jobs.js',
        integrations: undefined,
      },
      runtimeRequirements: {
        jobs: 'waste-management.operations',
      },
    });
  });

  it.each([
    { version: '01.2.3', status: 'active', error: 'plugin_manifest_version_invalid:news' },
    { version: '1.2.3-01', status: 'active', error: 'plugin_manifest_version_invalid:news' },
    { version: '1.2.3', status: undefined, error: 'plugin_manifest_status_invalid:news' },
    { version: '1.2.3', status: 'deprecated', error: 'plugin_manifest_status_invalid:news' },
  ])('rejects invalid manifest release metadata ($error)', ({ version, status, error }) => {
    expect(() => definePluginManifest({
      pluginId: 'news', manifestVersion: 1, extensionTier: 'feature', tenantActivationPolicy: 'optional',
      version, status, sdkVersion: '0.0.1', hostCompatibility: { studioVersionRange: '*' }, entryPoints: {},
    } as never)).toThrowError(error);
  });

  it('rejects manifests without an explicit extension tier', () => {
    expect(() =>
      definePluginManifest({
        pluginId: 'news',
        manifestVersion: 1,
        tenantActivationPolicy: 'optional',
        version: '1.2.3',
        sdkVersion: '0.0.1',
        hostCompatibility: { studioVersionRange: '^2.0.0' },
        entryPoints: { browser: './dist/browser.js' },
      } as never)
    ).toThrowError('plugin_manifest_extension_tier_missing:news');
  });

  it('rejects manifests without a supported contract version', () => {
    expect(() =>
      definePluginManifest({
        pluginId: 'news',
        extensionTier: 'feature',
        status: 'active',
        tenantActivationPolicy: 'optional',
        version: '1.2.3',
        sdkVersion: '0.0.1',
        hostCompatibility: { studioVersionRange: '^2.0.0' },
        entryPoints: { browser: './dist/browser.js' },
      } as never)
    ).toThrowError('plugin_manifest_contract_version_missing:news');

    expect(() =>
      definePluginManifest({
        pluginId: 'news',
        manifestVersion: 2,
        extensionTier: 'feature',
        status: 'active',
        tenantActivationPolicy: 'optional',
        version: '1.2.3',
        sdkVersion: '0.0.1',
        hostCompatibility: { studioVersionRange: '^2.0.0' },
        entryPoints: { browser: './dist/browser.js' },
      } as never)
    ).toThrowError('plugin_manifest_contract_version_unsupported:news:2');
  });

  it('rejects missing and unknown tenant activation policies', () => {
    expect(() =>
      definePluginManifest({
        pluginId: 'news',
        manifestVersion: 1,
        extensionTier: 'feature',
        status: 'active',
        version: '1.2.3',
        sdkVersion: '0.0.1',
        hostCompatibility: { studioVersionRange: '^2.0.0' },
        entryPoints: { browser: './dist/browser.js' },
      } as never)
    ).toThrowError('plugin_manifest_activation_policy_missing:news');

    expect(() =>
      definePluginManifest({
        pluginId: 'news',
        manifestVersion: 1,
        extensionTier: 'feature',
        status: 'active',
        tenantActivationPolicy: 'always',
        version: '1.2.3',
        sdkVersion: '0.0.1',
        hostCompatibility: { studioVersionRange: '^2.0.0' },
        entryPoints: { browser: './dist/browser.js' },
      } as never)
    ).toThrowError('plugin_manifest_activation_policy_invalid:news:always');
  });

  it('rejects unknown extension tiers', () => {
    expect(() =>
      definePluginManifest({
        pluginId: 'news',
        manifestVersion: 1,
        extensionTier: 'super-admin',
        status: 'active',
        tenantActivationPolicy: 'optional',
        version: '1.2.3',
        sdkVersion: '0.0.1',
        hostCompatibility: { studioVersionRange: '^2.0.0' },
        entryPoints: { browser: './dist/browser.js' },
      } as never)
    ).toThrowError('plugin_manifest_extension_tier_invalid:news:super-admin');
  });

  it('rejects manifests with job entry points but without declared job runtime requirements', () => {
    expect(() =>
      definePluginManifest({
        pluginId: 'waste-management',
        manifestVersion: 1,
        extensionTier: 'feature',
        status: 'active',
        tenantActivationPolicy: 'optional',
        version: '1.2.3',
        sdkVersion: '0.0.1',
        hostCompatibility: {
          studioVersionRange: '^2.0.0',
        },
        entryPoints: {
          browser: './dist/browser.js',
          jobs: './dist/jobs.js',
        },
      })
    ).toThrowError('plugin_manifest_job_runtime_requirement_missing:waste-management');
  });

  it('accepts manifests without jobs entry points and without runtime requirements', () => {
    expect(
      definePluginManifest({
        pluginId: 'news',
        manifestVersion: 1,
        extensionTier: 'feature',
        status: 'active',
        tenantActivationPolicy: 'optional',
        version: '1.2.3',
        sdkVersion: '0.0.1',
        hostCompatibility: {
          studioVersionRange: '^2.0.0',
        },
        entryPoints: {
          browser: './dist/browser.js',
        },
      })
    ).toEqual({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'active',
      tenantActivationPolicy: 'optional',
      version: '1.2.3',
      sdkVersion: '0.0.1',
      hostCompatibility: {
        studioVersionRange: '^2.0.0',
        requiredCapabilities: undefined,
      },
      entryPoints: {
        browser: './dist/browser.js',
        server: undefined,
        jobs: undefined,
        integrations: undefined,
      },
      runtimeRequirements: undefined,
    });
  });

  it('sorts required capabilities with locale-aware ordering', () => {
    expect(
      definePluginManifest({
        pluginId: 'news',
        manifestVersion: 1,
        extensionTier: 'feature',
        status: 'active',
        tenantActivationPolicy: 'optional',
        version: '1.2.3',
        sdkVersion: '0.0.1',
        hostCompatibility: {
          studioVersionRange: '^2.0.0',
          requiredCapabilities: ['z-capability', 'ä-capability'],
        },
        entryPoints: {
          browser: './dist/browser.js',
        },
      }).hostCompatibility.requiredCapabilities
    ).toEqual(['ä-capability', 'z-capability']);
  });

  it('creates catalog entries for local and installed plugin sources', () => {
    expect(
      definePluginCatalogEntry({
        pluginId: ' news ',
        sourceType: 'workspace',
        enabled: true,
        sourceRef: 'packages/plugin-news',
        manifest: definePluginManifest({
          pluginId: 'news',
          manifestVersion: 1,
          extensionTier: 'feature',
          status: 'active',
          tenantActivationPolicy: 'optional',
          version: '1.0.0',
          sdkVersion: '0.0.1',
          hostCompatibility: { studioVersionRange: '^2.0.0' },
          entryPoints: { browser: './dist/browser.js' },
        }),
      })
    ).toEqual(
      expect.objectContaining({
        pluginId: 'news',
        sourceType: 'workspace',
        enabled: true,
        sourceRef: 'packages/plugin-news',
      })
    );
  });

  it('keeps development entries disabled at the catalog boundary', () => {
    const manifest = definePluginManifest({
      pluginId: 'search',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'in-development',
      tenantActivationPolicy: 'optional',
      version: '0.0.1',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^0.0.1' },
      entryPoints: { browser: './dist/index.js' },
    });
    const entry = definePluginCatalogEntry({
      pluginId: 'search',
      sourceType: 'workspace',
      enabled: false,
      sourceRef: 'packages/plugin-search',
      manifest,
    });

    expect(entry.manifest.status).toBe('in-development');
    expect(() => definePluginCatalogEntry({ ...entry, enabled: true })).toThrowError(
      'plugin_catalog_development_enabled:search'
    );
  });

  it('materializes local and installed plugins into one canonical host snapshot', () => {
    const manifest = definePluginManifest({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'active',
      tenantActivationPolicy: 'optional',
      version: '1.0.0',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^2.0.0' },
      entryPoints: { browser: './dist/browser.js' },
    });
    const workspaceEntry = definePluginCatalogEntry({
      pluginId: 'news',
      sourceType: 'workspace',
      enabled: true,
      sourceRef: 'packages/plugin-news',
      manifest,
    });

    const snapshot = createPluginSnapshot({
      catalog: [workspaceEntry],
      loadedPlugins: [{ catalogEntry: workspaceEntry, plugin: createTestPlugin() }],
    });

    expect(snapshot.catalog).toEqual([workspaceEntry]);
    expect(snapshot.pluginSources).toEqual([
      {
        pluginId: 'news',
        sourceType: 'workspace',
        sourceRef: 'packages/plugin-news',
        manifest,
      },
    ]);
    expect(snapshot.tenantActivationPolicySnapshot).toEqual({
      revision: 'news:optional:1:0.0.1:1:optional',
      modules: [
        {
          moduleId: 'news',
          activationPolicy: 'optional',
          manifestVersion: 1,
          policyRevision: '0.0.1:1:optional',
        },
      ],
    });
    const updatedEntry = { ...workspaceEntry, manifest: { ...manifest, version: '1.0.1' } };
    const snapshotFor = (entry: typeof workspaceEntry) =>
      createPluginSnapshot({
        catalog: [entry],
        loadedPlugins: [{ catalogEntry: entry, plugin: createTestPlugin() }],
      }).tenantActivationPolicySnapshot;
    expect(snapshotFor(updatedEntry)).toEqual(snapshot.tenantActivationPolicySnapshot);
    expect(snapshotFor({
      ...updatedEntry,
      manifest: { ...updatedEntry.manifest, tenantActivationPolicy: 'required' },
    })).not.toEqual(snapshot.tenantActivationPolicySnapshot);
    expect(snapshot.registry.plugins.map((plugin) => plugin.id)).toEqual(['news']);
  });

  it('rejects declared server handlers without a server entry point', () => {
    const manifest = definePluginManifest({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'feature',
      status: 'active',
      tenantActivationPolicy: 'optional',
      version: '1.0.0',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^2.0.0' },
      entryPoints: { browser: './dist/browser.js' },
    });
    const workspaceEntry = definePluginCatalogEntry({
      pluginId: 'news',
      sourceType: 'workspace',
      enabled: true,
      sourceRef: 'packages/plugin-news',
      manifest,
    });

    expect(() =>
      createPluginSnapshot({
        catalog: [workspaceEntry],
        loadedPlugins: [
          {
            catalogEntry: workspaceEntry,
            plugin: {
              ...createTestPlugin(),
              serverHandlers: [
                {
                  id: 'news.list',
                  method: 'GET',
                  path: '/api/v1/plugins/news/list',
                  actionId: 'news.read',
                },
              ],
            },
          },
        ],
      })
    ).toThrow('plugin_snapshot_server_handlers_missing_server_entry:news');
  });

  it('passes the manifest extension tier into snapshot contribution validation', () => {
    const manifest = definePluginManifest({
      pluginId: 'news',
      manifestVersion: 1,
      extensionTier: 'admin',
      status: 'active',
      tenantActivationPolicy: 'automatic',
      version: '1.0.0',
      sdkVersion: '0.0.1',
      hostCompatibility: { studioVersionRange: '^2.0.0' },
      entryPoints: { browser: './dist/browser.js' },
    });
    const entry = definePluginCatalogEntry({
      pluginId: 'news',
      sourceType: 'workspace',
      enabled: true,
      sourceRef: 'packages/plugin-news',
      manifest,
    });

    expect(() =>
      createPluginSnapshot({
        catalog: [entry],
        loadedPlugins: [{ catalogEntry: entry, plugin: createPlatformTestPlugin() }],
      })
    ).not.toThrow();
  });

  it('gives an intentionally empty plugin catalog a reconcilable revision', () => {
    expect(
      createPluginSnapshot({ catalog: [], loadedPlugins: [] }).tenantActivationPolicySnapshot
    ).toEqual({
      revision: 'plugin-catalog:empty',
      modules: [],
    });
  });

  it('defines host-owned execution context capabilities for plugin handlers', () => {
    expect(
      definePluginExecutionContextCapabilities({
        requestContext: true,
        auditReporter: true,
        progressReporter: true,
        secretAccess: false,
      })
    ).toEqual({
      requestContext: true,
      auditReporter: true,
      progressReporter: true,
      secretAccess: false,
    });
  });
});
