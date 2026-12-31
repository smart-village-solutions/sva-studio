import type { PluginManifest, PluginServerExecutionHandler } from '@sva/plugin-sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const authRuntimeMocks = vi.hoisted(() => ({
  readTenantPermissionDirectorySubjects: vi.fn(),
  createPluginServerHandlerDispatcher: vi.fn(() => async () => null),
  createSsfRuntimePluginServiceAccess: vi.fn(
    (_dependencies?: {
      readAuthorizationRevision: (instanceId: string) => Promise<string | null>;
      readDatabaseReadiness: (instanceId: string) => Promise<boolean>;
    }) => ({
      authenticateService: vi.fn(),
      bindServiceTenant: vi.fn(),
    })
  ),
}));

const ssfRuntimeMocks = vi.hoisted(() => ({
  pool: {} as object,
  readReadySsfAuthorizationRevision: vi.fn(),
  readSsfTenant: vi.fn(),
  resolveSsfDatabasePool: vi.fn(),
}));

vi.mock('@sva/auth-runtime/server', () => authRuntimeMocks);
vi.mock('@sva/plugin-ssf/runtime', () => ssfRuntimeMocks);

vi.mock('./ssf-login-readiness.server.js', () => ({ readStudioSsfLoginReadiness: vi.fn() }));

vi.mock('./plugin-catalog.server.js', () => ({
  studioServerPluginSnapshot: {
    pluginSources: [],
    registry: { pluginServerHandlerRegistry: new Map() },
  },
}));

import {
  createPluginServerExecutionHandlersFromSnapshot,
  createStudioPluginServerHandlerDispatcher,
} from './plugin-server-runtime.server.js';

const source = (pluginId: string) => ({
  pluginId,
  sourceType: 'workspace' as const,
  sourceRef: `packages/plugin-${pluginId}`,
  manifest: {
    pluginId,
    entryPoints: { server: './dist/server.js' },
  } as PluginManifest,
});

describe('plugin server runtime loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ssfRuntimeMocks.resolveSsfDatabasePool.mockReturnValue(null);
  });

  it('initializes the full Studio catalog including the ivCampus server entry', async () => {
    const { studioServerPluginSnapshot } = await vi.importActual<
      typeof import('./plugin-catalog.server.js')
    >('./plugin-catalog.server.js');
    expect(studioServerPluginSnapshot.pluginSources.map(({ pluginId }) => pluginId)).toContain(
      'ivcampus'
    );

    const handlers = await createPluginServerExecutionHandlersFromSnapshot({
      pluginSources: studioServerPluginSnapshot.pluginSources,
    });
    expect(handlers['application-workspace.list']).toBeTypeOf('function');
    expect(handlers['search.availability']).toBeTypeOf('function');
    expect(handlers['search.query']).toBeTypeOf('function');
    expect(Object.keys(handlers).some((id) => id.startsWith('ivcampus.'))).toBe(false);
  });

  it('loads executable bindings only from declared server entries', async () => {
    const handler: PluginServerExecutionHandler = () => new Response('ok');
    const loadServerModule = vi.fn().mockResolvedValue({
      createPluginServerHandlers: () => ({ 'news.list': handler }),
    });

    await expect(
      createPluginServerExecutionHandlersFromSnapshot({
        pluginSources: [source('news')],
        loadServerModule,
      })
    ).resolves.toEqual({ 'news.list': handler });
    expect(loadServerModule).toHaveBeenCalledWith(source('news'));
  });

  it('registers no Waste HTTP binding when the plugin is absent from the snapshot', async () => {
    const loadServerModule = vi.fn();
    await expect(
      createPluginServerExecutionHandlersFromSnapshot({
        pluginSources: [],
        loadServerModule,
      })
    ).resolves.toEqual({});
    expect(loadServerModule).not.toHaveBeenCalled();
  });

  it('loads all Waste bindings from the declared server entry', async () => {
    const bindings = await createPluginServerExecutionHandlersFromSnapshot({
      pluginSources: [source('waste-management')],
    });
    expect(Object.keys(bindings)).toHaveLength(71);
    expect(bindings['waste-management.mergeTours.post']).toBeTypeOf('function');
    expect(bindings['waste-management.previewFractionDeletion.post']).toBeTypeOf('function');
    expect(bindings['waste-management.getEmailMonitoring.get']).toBeTypeOf('function');
    expect(bindings['waste-management.searchEmailMonitoring.post']).toBeTypeOf('function');
    expect(bindings['waste-management.getHistory.get']).toBeTypeOf('function');
    expect(bindings['waste-management.previewWasteAddressMutation.post']).toBeTypeOf('function');
    for (const handler of ['deleteRegion', 'deleteCity', 'deleteStreet', 'deleteHouseNumber']) {
      expect(bindings[`waste-management.${handler}.delete`]).toBeTypeOf('function');
    }
  }, 15_000);

  it('passes only the composed Waste host capabilities to its server factory', async () => {
    const factory = vi.fn(() => ({}));
    await createPluginServerExecutionHandlersFromSnapshot({
      pluginSources: [source('waste-management')],
      loadServerModule: vi.fn().mockResolvedValue({ createPluginServerHandlers: factory }),
    });
    expect(factory).toHaveBeenCalledWith(
      expect.objectContaining({
        withInstanceDb: expect.any(Function),
        withStudioJobRepository: expect.any(Function),
        authorizePluginAction: expect.any(Function),
        isAuthorizedPluginRequest: expect.any(Function),
        validateCsrf: expect.any(Function),
      })
    );
  });

  it('fails closed for a missing factory or duplicate handler binding', async () => {
    await expect(
      createPluginServerExecutionHandlersFromSnapshot({
        pluginSources: [source('news')],
        loadServerModule: vi.fn().mockResolvedValue({}),
      })
    ).rejects.toThrow('missing_plugin_server_module_factory:news');

    await expect(
      createPluginServerExecutionHandlersFromSnapshot({
        pluginSources: [source('news'), source('weather')],
        loadServerModule: vi.fn().mockResolvedValue({
          createPluginServerHandlers: () => ({ 'shared.handler': () => new Response() }),
        }),
      })
    ).rejects.toThrow('duplicate_plugin_server_handler_binding:shared.handler');
  });

  it('rejects non-function server handler bindings before publication', async () => {
    await expect(
      createPluginServerExecutionHandlersFromSnapshot({
        pluginSources: [source('news')],
        loadServerModule: vi.fn().mockResolvedValue({
          createPluginServerHandlers: () => ({ 'news.list': 'not-a-handler' }),
        }),
      })
    ).rejects.toThrow('invalid_plugin_server_handler_binding:news:news.list');
  });

  it('does not install SSF service access in the Studio distribution', async () => {
    const authenticateService = vi.fn();

    await createStudioPluginServerHandlerDispatcher({
      dependencies: { authenticateService },
    });

    expect(authRuntimeMocks.createSsfRuntimePluginServiceAccess).not.toHaveBeenCalled();
    expect(authRuntimeMocks.createPluginServerHandlerDispatcher).toHaveBeenCalledWith(
      expect.objectContaining({
        dependencies: expect.objectContaining({
          authenticateService,
        }),
      })
    );
  });
});

it.each(['workspace', 'installed-distribution'] as const)(
  'injects only the live IAM directory capability into SSF (%s)',
  async (sourceType) => {
    const factory = vi.fn(() => ({ 'ssf.recording-directory-v2': () => new Response('ok') }));
    await createPluginServerExecutionHandlersFromSnapshot({
      pluginSources: [{ ...source('ssf'), sourceType }],
      loadServerModule: vi.fn().mockResolvedValue({ createPluginServerHandlers: factory }),
    });
    expect(factory).toHaveBeenCalledWith({
      readPermissionDirectorySubjects: authRuntimeMocks.readTenantPermissionDirectorySubjects,
    });
  }
);

it('injects the host-owned workspace capability without a static plugin dependency', async () => {
  const factory = vi.fn(() => ({ 'application-workspace.list': () => new Response('ok') }));
  const handlers = await createPluginServerExecutionHandlersFromSnapshot({
    pluginSources: [
      {
        ...source('application-workspace'),
        sourceType: 'installed-distribution',
        sourceRef: '@sva/plugin-application-workspace',
      },
    ],
    loadServerModule: vi.fn().mockResolvedValue({ createPluginServerHandlers: factory }),
  });
  expect(factory).toHaveBeenCalledWith(
    expect.objectContaining({
      read: expect.any(Function),
      save: expect.any(Function),
      isIconName: expect.any(Function),
    })
  );
  expect(handlers['application-workspace.list']).toBeTypeOf('function');
});
