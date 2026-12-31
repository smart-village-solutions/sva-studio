import { beforeEach, describe, expect, it, vi } from 'vitest';
import { definePluginManifest, type PluginCatalogSourceType } from '@sva/plugin-sdk';

const registerPluginOperationExecutionHandlersMock = vi.fn();
const registerStudioJobExecutionHandlersMock = vi.fn();
const listActiveInstanceIdsForWorkerMock = vi.fn();
const createWasteManagementOperationRuntimeMock = vi.fn(() => ({}));

vi.mock('@sva/auth-runtime/server', () => ({
  dsrExportStudioJobRegistration: { jobTypeId: 'studio.dsr-export' },
  mediaUploadProcessingStudioJobRegistration: { jobTypeId: 'media.process-upload' },
  mediaInventoryScanStudioJobRegistration: { jobTypeId: 'media.scan-existing' },
  mediaSupersededIntakeCleanupStudioJobRegistration: {
    jobTypeId: 'media.superseded-intake-cleanup',
  },
  mediaContentSaveRecoveryStudioJobRegistration: {
    jobTypeId: 'media.content-save-recovery',
  },
  protectField: vi.fn((value: string) => value),
  readPluginOperationInput: vi.fn(async () => ({ body: new Uint8Array() })),
  storePluginOperationArtifact: vi.fn(),
  readTenantPermissionProjectionSubjects: vi.fn(),
  registerPluginOperationExecutionHandlers: registerPluginOperationExecutionHandlersMock,
  registerStudioJobExecutionHandlers: registerStudioJobExecutionHandlersMock,
  listActiveInstanceIdsForWorker: listActiveInstanceIdsForWorkerMock,
  readAppTranslationsLocalReadiness: vi.fn(),
  reconcileAppTranslationServiceBinding: vi.fn(),
  canSynchronizeAppTranslationNews: vi.fn(() => false),
  synchronizeAppTranslationNews: vi.fn(async () => true),
  runCatalogTranslation: vi.fn(),
  resolveInstanceKeycloakProjectionTenant: vi.fn(),
}));

vi.mock('@sva/plugin-ssf/runtime', () => ({
  createConfiguredSsfKeycloakAuthorizationProjectionTarget: vi.fn(() => ({})),
  createPostgresSsfAuthorizationProjectionStore: vi.fn(() => ({})),
  createSsfAuthorizationProjectionRuntime: vi.fn(() => ({ reconcile: vi.fn() })),
  resolveSsfRootDatabasePool: vi.fn(() => ({})),
}));

vi.mock('@sva/plugin-ssf/provisioning', () => ({
  SSF_LOGIN_CLIENT_ID: 'ssf-frontend',
}));

const createPluginJobExecutionHandlersMock = vi.fn(() => ({
  'waste-management.provision-tenant-database': vi.fn(),
  'waste-management.export-data': vi.fn(),
  'waste-management.apply-migrations': vi.fn(),
  'waste-management.import-data': vi.fn(),
  'waste-management.initialize-data-source': vi.fn(),
  'waste-management.reset-data': vi.fn(),
  'waste-management.seed-data': vi.fn(),
  'waste-management.sync-mainserver': vi.fn(),
  'waste-management.sync-waste-types': vi.fn(),
}));

vi.mock('@sva/waste-management-runtime/server', () => ({
  createPluginJobExecutionHandlers: createPluginJobExecutionHandlersMock,
  createWasteManagementOperationRuntime: createWasteManagementOperationRuntimeMock,
}));

const declaredWasteJobTypeIds = [
  'waste-management.provision-tenant-database',
  'waste-management.export-data',
  'waste-management.apply-migrations',
  'waste-management.import-data',
  'waste-management.initialize-data-source',
  'waste-management.reset-data',
  'waste-management.seed-data',
  'waste-management.sync-mainserver',
  'waste-management.sync-waste-types',
] as const;
const wasteJobTypeOwners = new Map(
  declaredWasteJobTypeIds.map((jobTypeId) => [jobTypeId, { ownerPluginId: 'waste-management' }])
);

const createJobPluginSource = (input: {
  readonly pluginId: string;
  readonly runtimeRequirement?: string;
  readonly sourceType?: PluginCatalogSourceType;
  readonly sourceRef?: string;
  readonly jobsEntry?: string;
}) => ({
  pluginId: input.pluginId,
  sourceType: input.sourceType ?? 'workspace',
  sourceRef: input.sourceRef ?? 'packages/plugin-waste-management',
  manifest: definePluginManifest({
    pluginId: input.pluginId,
    manifestVersion: 1,
    extensionTier: 'feature',
    status: 'active',
    tenantActivationPolicy: 'optional',
    version: '0.0.1',
    sdkVersion: '0.0.1',
    hostCompatibility: {
      studioVersionRange: '^0.0.1',
      requiredCapabilities: ['jobs'],
    },
    entryPoints: {
      browser: './dist/index.js',
      jobs: input.jobsEntry ?? './dist/server-jobs.js',
    },
    runtimeRequirements: input.runtimeRequirement
      ? {
          jobs: input.runtimeRequirement,
        }
      : undefined,
  }),
});

describe('plugin operation runtime registration', () => {
  beforeEach(() => {
    registerPluginOperationExecutionHandlersMock.mockReset();
    registerStudioJobExecutionHandlersMock.mockReset();
    createPluginJobExecutionHandlersMock.mockClear();
    listActiveInstanceIdsForWorkerMock.mockReset();
    createWasteManagementOperationRuntimeMock.mockReset();
    createWasteManagementOperationRuntimeMock.mockReturnValue({});
    vi.resetModules();
    vi.doMock('./plugin-catalog.server.js', () => ({
      studioServerPluginCatalogReport: {
        snapshot: {
          pluginSources: [
            createJobPluginSource({
              pluginId: 'waste-management',
              runtimeRequirement: 'waste-management.operations',
            }),
          ],
          registry: {
            jobTypes: declaredWasteJobTypeIds.map((jobTypeId) => ({
              jobTypeId,
              queue:
                jobTypeId === 'waste-management.provision-tenant-database'
                  ? 'waste-provisioning'
                  : 'plugin-operations',
              executionLane:
                jobTypeId === 'waste-management.provision-tenant-database'
                  ? 'privileged'
                  : 'default',
              startPolicy: 'dedicated',
              supportsCancellation: jobTypeId === 'waste-management.sync-mainserver',
              ...(jobTypeId === 'waste-management.export-data'
                ? { artifactPermissionId: 'waste-management.export.execute' }
                : {}),
            })),
            pluginJobTypeRegistry: new Map(
              declaredWasteJobTypeIds.map((jobTypeId) => [
                jobTypeId,
                {
                  jobTypeId,
                  ownerPluginId: 'waste-management',
                  queue:
                    jobTypeId === 'waste-management.provision-tenant-database'
                      ? 'waste-provisioning'
                      : 'plugin-operations',
                  executionLane:
                    jobTypeId === 'waste-management.provision-tenant-database'
                      ? 'privileged'
                      : 'default',
                  startPolicy: 'dedicated',
                  supportsCancellation: jobTypeId === 'waste-management.sync-mainserver',
                  ...(jobTypeId === 'waste-management.export-data'
                    ? { artifactPermissionId: 'waste-management.export.execute' }
                    : {}),
                },
              ])
            ),
          },
        },
      },
    }));
  });

  it('processes active tenants independently and schedules the next reminder pass', async () => {
    vi.useFakeTimers();
    try {
      const processEmailReminderOutbox = vi
        .fn()
        .mockRejectedValueOnce(new Error('tenant unavailable'))
        .mockResolvedValue({});
      const materializeEmailReminders = vi.fn().mockResolvedValue({});
      listActiveInstanceIdsForWorkerMock.mockResolvedValue(['tenant-1', 'tenant-2']);
      createWasteManagementOperationRuntimeMock.mockReturnValue({
        materializeEmailReminders,
        processEmailReminderOutbox,
      });
      const { startWasteEmailReminderProcessing } =
        await import('./plugin-operation-runtime.server');

      startWasteEmailReminderProcessing();
      startWasteEmailReminderProcessing();
      await vi.advanceTimersByTimeAsync(0);

      expect(processEmailReminderOutbox).toHaveBeenCalledTimes(2);
      expect(materializeEmailReminders).toHaveBeenCalledTimes(2);
      expect(processEmailReminderOutbox).toHaveBeenCalledWith('tenant-2', {
        operation: 'process-email-reminder-outbox',
        materialize: 'if-reminder-due',
      });
      await vi.advanceTimersByTimeAsync(60 * 1000);
      expect(processEmailReminderOutbox).toHaveBeenCalledTimes(4);
      expect(materializeEmailReminders).toHaveBeenCalledTimes(2);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  }, 30000);

  it('connects multilingual lifecycle and catalog jobs to the host runtime', async () => {
    const jobTypeId = 'app-translations.lifecycle';
    const jobType = {
      jobTypeId,
      ownerPluginId: 'app-translations',
      queue: 'plugin-operations',
      startPolicy: 'dedicated',
    };
    const catalogJobType = {
      ...jobType,
      jobTypeId: 'app-translations.catalog-translate',
      queue: 'app-translations',
    };
    vi.doMock('./plugin-catalog.server.js', () => ({
      studioServerPluginCatalogReport: {
        snapshot: {
          pluginSources: [
            createJobPluginSource({
              pluginId: 'app-translations',
              sourceRef: 'packages/plugin-app-translations',
              jobsEntry: './dist/server.js',
              runtimeRequirement: 'app-translations.local',
            }),
          ],
          registry: {
            jobTypes: [jobType, catalogJobType],
            pluginJobTypeRegistry: new Map([
              [jobTypeId, jobType],
              [catalogJobType.jobTypeId, catalogJobType],
            ]),
          },
        },
      },
    }));
    const auth = await import('@sva/auth-runtime/server');
    vi.mocked(auth.readAppTranslationsLocalReadiness).mockResolvedValue({
      schemaReady: true,
      providerConfigured: false,
      serviceConfigured: false,
    });
    const mod = await import('./plugin-operation-runtime.server');
    const handlers = await mod.registerStudioPluginOperationHandlers();
    const ctx = {
      job: { instanceId: 'tenant-local' },
      tenantLifecycle: { operation: 'readiness' },
      throwIfCancellationRequested: vi.fn(),
    } as unknown as import('@sva/plugin-sdk').PluginJobHandlerContext;
    const result = await handlers[jobTypeId]!.handler(ctx);
    expect(auth.readAppTranslationsLocalReadiness).toHaveBeenCalledWith('tenant-local');
    expect(result?.resultPayload).toEqual({ plugin: { localOnly: true } });
    expect(result?.tenantLifecycle?.checks).toContainEqual({
      checkId: 'app-translations.provider',
      status: 'degraded',
    });
    vi.mocked(auth.reconcileAppTranslationServiceBinding).mockResolvedValue(true);
    const provision = { ...ctx, tenantLifecycle: { operation: 'provision', generation: 1 } } as import('@sva/plugin-sdk').PluginJobHandlerContext;
    await handlers[jobTypeId]!.handler(provision);
    expect(auth.reconcileAppTranslationServiceBinding).toHaveBeenCalledWith(
      provision,
      expect.any(Function)
    );
    expect(auth.synchronizeAppTranslationNews).not.toHaveBeenCalled();
    vi.mocked(auth.canSynchronizeAppTranslationNews).mockImplementation(
      (instanceId) => instanceId === 'demo'
    );
    const demoProvision = { ...provision, job: { ...provision.job, instanceId: 'demo' } };
    await handlers[jobTypeId]!.handler(demoProvision);
    expect(auth.synchronizeAppTranslationNews).toHaveBeenCalledExactlyOnceWith(demoProvision);
    expect(handlers[jobTypeId]?.executionLane).toBe('default');
    await handlers[catalogJobType.jobTypeId]!.handler(ctx);
    expect(auth.runCatalogTranslation).toHaveBeenCalledWith(ctx);
  });

  it('registers only regular Studio plugin operation handlers after coverage validation', async () => {
    const mod = await import('./plugin-operation-runtime.server');

    const handlers = await mod.registerStudioPluginOperationHandlers();

    expect(Object.keys(handlers).sort()).toEqual([
      'waste-management.apply-migrations',
      'waste-management.export-data',
      'waste-management.import-data',
      'waste-management.initialize-data-source',
      'waste-management.provision-tenant-database',
      'waste-management.reset-data',
      'waste-management.seed-data',
      'waste-management.sync-mainserver',
      'waste-management.sync-waste-types',
    ]);
    expect(registerStudioJobExecutionHandlersMock).toHaveBeenCalledWith([
      expect.objectContaining({ jobTypeId: 'news.pushNotification' }),
      expect.objectContaining({ jobTypeId: 'studio.dsr-export' }),
      expect.objectContaining({ jobTypeId: 'media.content-save-recovery' }),
      expect.objectContaining({ jobTypeId: 'media.process-upload' }),
      expect.objectContaining({ jobTypeId: 'media.scan-existing' }),
      expect.objectContaining({ jobTypeId: 'media.superseded-intake-cleanup' }),
    ]);
    expect(handlers['waste-management.sync-mainserver']).toMatchObject({
      supportsCancellation: true,
    });
    expect(handlers['waste-management.provision-tenant-database']).toMatchObject({
      queueName: 'waste-provisioning',
      executionLane: 'privileged',
    });
    expect(handlers).not.toHaveProperty('ssf.reconcile-authorization');
    expect(handlers['waste-management.reset-data']).toMatchObject({
      supportsCancellation: false,
      startPolicy: 'dedicated',
    });
    expect(handlers['waste-management.seed-data']).toMatchObject({
      supportsCancellation: false,
    });
    expect(registerPluginOperationExecutionHandlersMock).toHaveBeenCalledWith(handlers);
  }, 30000);

  it('rejects declared job types without a registered runtime handler', async () => {
    const mod = await import('./plugin-operation-runtime.server');

    expect(() =>
      mod.assertPluginOperationExecutionHandlerCoverage({
        declaredJobTypeIds: ['news.import-articles'],
        handlers: {},
      })
    ).toThrowError('missing_plugin_operation_handlers:news.import-articles');
  });

  it('reports missing declared job types in locale-aware alphabetical order', async () => {
    const mod = await import('./plugin-operation-runtime.server');

    expect(() =>
      mod.assertPluginOperationExecutionHandlerCoverage({
        declaredJobTypeIds: ['z-job', 'ä-job'],
        handlers: {},
      })
    ).toThrowError('missing_plugin_operation_handlers:ä-job,z-job');
  });

  it('rejects registered runtime handlers without a declared job type', async () => {
    const mod = await import('./plugin-operation-runtime.server');

    expect(() =>
      mod.assertPluginOperationExecutionHandlerCoverage({
        declaredJobTypeIds: [],
        handlers: {
          'news.import-articles': {
            handler: vi.fn(),
            queueName: 'plugin-imports',
          },
        },
      })
    ).toThrowError('unknown_plugin_operation_handlers:news.import-articles');
  });

  it('covers the declared waste job types with registered handlers', async () => {
    const mod = await import('./plugin-operation-runtime.server');
    const handlers = await mod.createStudioPluginOperationExecutionHandlers();

    expect(() => mod.assertStudioPluginOperationHandlerCoverage(handlers)).not.toThrow();
  });

  it('rejects the Waste runtime for plugins outside the host allowlist', async () => {
    const pluginId = 'untrusted-waste-plugin';
    const source = createJobPluginSource({
      pluginId,
      runtimeRequirement: 'waste-management.operations',
    });
    const jobTypes = declaredWasteJobTypeIds.map((jobTypeId) => ({
      jobTypeId,
      ownerPluginId: pluginId,
      queue:
        jobTypeId === 'waste-management.provision-tenant-database'
          ? 'waste-provisioning'
          : 'plugin-operations',
      executionLane:
        jobTypeId === 'waste-management.provision-tenant-database' ? 'privileged' : 'default',
    }));
    vi.doMock('./plugin-catalog.server.js', () => ({
      studioServerPluginCatalogReport: {
        snapshot: {
          pluginSources: [source],
          registry: {
            jobTypes,
            pluginJobTypeRegistry: new Map(jobTypes.map((entry) => [entry.jobTypeId, entry])),
          },
        },
      },
    }));
    const mod = await import('./plugin-operation-runtime.server');

    await expect(mod.createStudioPluginOperationExecutionHandlers()).rejects.toThrowError(
      `plugin_job_runtime_owner_mismatch:${pluginId}:waste-management.operations`
    );
  });

  it('rejects active plugin job types without a matching runtime handler', async () => {
    const mod = await import('./plugin-operation-runtime.server');
    const handlers = await mod.createStudioPluginOperationExecutionHandlers();

    expect(() =>
      mod.assertPluginOperationExecutionHandlerCoverage({
        declaredJobTypeIds: [...declaredWasteJobTypeIds, 'waste-management.unimplemented-job'],
        handlers,
      })
    ).toThrowError('missing_plugin_operation_handlers:waste-management.unimplemented-job');
  });

  it('registers only plugins that survive catalog validation', async () => {
    const mod = await import('./plugin-operation-runtime.server');

    const handlers = await mod.createPluginOperationExecutionHandlersFromSnapshot({
      pluginSources: [],
      jobTypeOwners: wasteJobTypeOwners,
      runtimeFactories: {},
    });

    expect(handlers).toEqual({});
    expect(() =>
      mod.assertPluginOperationExecutionHandlerCoverage({
        declaredJobTypeIds: [],
        handlers: {},
      })
    ).not.toThrow();
  });

  it('resolves the host-owned waste runtime from the declared runtime contract', async () => {
    const mod = await import('./plugin-operation-runtime.server');

    const handlers = await mod.createPluginOperationExecutionHandlersFromSnapshot({
      pluginSources: [
        createJobPluginSource({
          pluginId: 'waste-management',
          runtimeRequirement: 'waste-management.operations',
        }),
      ],
      jobTypeOwners: wasteJobTypeOwners,
      runtimeFactories: {
        'waste-management.operations': () => ({}),
      },
    });

    expect(Object.keys(handlers).sort()).toEqual([
      'waste-management.apply-migrations',
      'waste-management.export-data',
      'waste-management.import-data',
      'waste-management.initialize-data-source',
      'waste-management.provision-tenant-database',
      'waste-management.reset-data',
      'waste-management.seed-data',
      'waste-management.sync-mainserver',
      'waste-management.sync-waste-types',
    ]);
  });

  it('ignores plugin sources without job entry points', async () => {
    const mod = await import('./plugin-operation-runtime.server');

    const handlers = await mod.createPluginOperationExecutionHandlersFromSnapshot({
      pluginSources: [
        {
          pluginId: 'browser-only-plugin',
          sourceType: 'workspace',
          sourceRef: 'packages/plugin-news',
          manifest: definePluginManifest({
            pluginId: 'browser-only-plugin',
            manifestVersion: 1,
            extensionTier: 'feature',
            status: 'active',
            tenantActivationPolicy: 'optional',
            version: '0.0.1',
            sdkVersion: '0.0.1',
            hostCompatibility: {
              studioVersionRange: '^0.0.1',
              requiredCapabilities: ['routing'],
            },
            entryPoints: {
              browser: './dist/index.js',
            },
          }),
        },
      ],
      jobTypeOwners: wasteJobTypeOwners,
      runtimeFactories: {},
    });

    expect(handlers).toEqual({});
  });

  it('rejects job entry points without declared runtime requirements', async () => {
    const mod = await import('./plugin-operation-runtime.server');

    await expect(
      mod.createPluginOperationExecutionHandlersFromSnapshot({
        pluginSources: [
          {
            pluginId: 'custom-waste-plugin',
            sourceType: 'workspace',
            sourceRef: 'packages/plugin-waste-management',
            manifest: {
              pluginId: 'custom-waste-plugin',
              manifestVersion: 1,
              extensionTier: 'feature',
              status: 'active',
              tenantActivationPolicy: 'optional',
              version: '0.0.1',
              sdkVersion: '0.0.1',
              hostCompatibility: {
                studioVersionRange: '^0.0.1',
                requiredCapabilities: ['jobs'],
              },
              entryPoints: {
                browser: './dist/index.js',
                jobs: './dist/server.js',
              },
            },
          },
        ],
        jobTypeOwners: wasteJobTypeOwners,
        runtimeFactories: {},
      })
    ).rejects.toThrowError('plugin_job_runtime_requirement_missing:custom-waste-plugin');
  });

  it('rejects missing host runtime providers for declared runtime contracts', async () => {
    const mod = await import('./plugin-operation-runtime.server');

    await expect(
      mod.createPluginOperationExecutionHandlersFromSnapshot({
        pluginSources: [
          createJobPluginSource({
            pluginId: 'custom-waste-plugin',
            runtimeRequirement: 'custom.runtime',
          }),
        ],
        jobTypeOwners: wasteJobTypeOwners,
        runtimeFactories: {},
      })
    ).rejects.toThrowError(
      'plugin_job_runtime_provider_missing:custom-waste-plugin:custom.runtime'
    );
  });

  it('does not apply the host-owned waste runtime factory to unrelated plugins with the same runtime requirement', async () => {
    const mod = await import('./plugin-operation-runtime.server');
    const runtimeFactory = vi.fn(() => ({}));

    await expect(
      mod.createPluginOperationExecutionHandlersFromSnapshot({
        pluginSources: [
          createJobPluginSource({
            pluginId: 'custom-waste-plugin',
            runtimeRequirement: 'waste-management.operations',
            sourceType: 'installed-distribution',
            sourceRef: '@acme/plugin-waste-management',
          }),
        ],
        jobTypeOwners: wasteJobTypeOwners,
        runtimeFactories: {
          'waste-management.operations': runtimeFactory,
        },
      })
    ).rejects.toThrowError(
      'plugin_job_runtime_owner_mismatch:custom-waste-plugin:waste-management.operations'
    );
    expect(runtimeFactory).not.toHaveBeenCalled();
  });

  it('rejects package job sources without a loadable module factory', async () => {
    const mod = await import('./plugin-operation-runtime.server');

    await expect(
      mod.createPluginOperationExecutionHandlersFromSnapshot({
        pluginSources: [
          {
            ...createJobPluginSource({
              pluginId: 'installed-custom-plugin',
              runtimeRequirement: 'custom.runtime',
              sourceType: 'installed-distribution',
            }),
            sourceRef: '@acme/plugin-custom',
          },
        ],
        jobTypeOwners: wasteJobTypeOwners,
        runtimeFactories: {
          'custom.runtime': () => ({}),
        },
      })
    ).rejects.toThrowError('missing_plugin_job_module_factory:installed-custom-plugin');
  });

  it('does not register Waste handlers when the manifest omits its jobs entry point', async () => {
    const mod = await import('./plugin-operation-runtime.server');

    const handlers = await mod.createPluginOperationExecutionHandlersFromSnapshot({
      pluginSources: [
        {
          ...createJobPluginSource({
            pluginId: 'waste-management',
            runtimeRequirement: 'waste-management.operations',
          }),
          manifest: definePluginManifest({
            pluginId: 'waste-management',
            manifestVersion: 1,
            extensionTier: 'feature',
            status: 'active',
            tenantActivationPolicy: 'optional',
            version: '0.0.1',
            sdkVersion: '0.0.1',
            hostCompatibility: {
              studioVersionRange: '^0.0.1',
              requiredCapabilities: ['jobs'],
            },
            entryPoints: {
              browser: './dist/index.js',
            },
          }),
        },
      ],
      jobTypeOwners: wasteJobTypeOwners,
      runtimeFactories: {
        'waste-management.operations': () => ({}),
      },
    });

    expect(Object.keys(handlers)).toEqual([]);
    expect(createPluginJobExecutionHandlersMock).not.toHaveBeenCalled();
  });

  it('loads workspace job modules through normalized fallback candidates when the declared jobs entry points to dist output', async () => {
    vi.resetModules();
    vi.doMock('./plugin-catalog-loader.js', () => ({
      createStudioPluginCatalogReport: vi.fn(async () => ({
        snapshot: {
          registry: { jobTypes: [] },
          pluginSources: [],
        },
      })),
      getPackagePluginModuleCandidates: vi.fn(() => []),
      getWorkspacePluginModuleCandidates: vi.fn(() => []),
    }));
    vi.doMock('./plugin-build-registry.js', async (importOriginal) => {
      const actual = await importOriginal<typeof import('./plugin-build-registry.js')>();
      return {
        ...actual,
        createPluginBuildRegistries: vi.fn(() => ({
          workspaceManifestRegistry: new Map(),
          nodeManifestRegistry: new Map(),
          workspacePluginRegistry: new Map([
            [
              'packages/plugin-custom::src/server.ts',
              async () => ({
                createPluginJobExecutionHandlers: () => ({
                  'custom.job': vi.fn(),
                }),
              }),
            ],
          ]),
          nodePluginRegistry: new Map(),
        })),
      };
    });

    const mod = await import('./plugin-operation-runtime.server');

    const handlers = await mod.createPluginOperationExecutionHandlersFromSnapshot({
      pluginSources: [
        createJobPluginSource({
          pluginId: 'custom-waste-plugin',
          runtimeRequirement: 'custom.runtime',
          sourceRef: 'packages/plugin-custom',
          jobsEntry: './dist/jobs/custom-entry.js',
        }),
      ],
      jobTypeOwners: new Map([['custom.job', { ownerPluginId: 'custom-waste-plugin' }]]),
      runtimeFactories: {
        'custom.runtime': () => ({}),
      },
    });

    expect(Object.keys(handlers)).toEqual(['custom.job']);
  });

  it('accepts normalized-empty workspace jobs entries by falling back to src/server.ts', async () => {
    vi.resetModules();
    vi.doMock('./plugin-catalog-loader.js', () => ({
      createStudioPluginCatalogReport: vi.fn(async () => ({
        snapshot: {
          registry: { jobTypes: [] },
          pluginSources: [],
        },
      })),
      getPackagePluginModuleCandidates: vi.fn(() => []),
      getWorkspacePluginModuleCandidates: vi.fn(() => []),
    }));
    vi.doMock('./plugin-build-registry.js', async (importOriginal) => {
      const actual = await importOriginal<typeof import('./plugin-build-registry.js')>();
      return {
        ...actual,
        createPluginBuildRegistries: vi.fn(() => ({
          workspaceManifestRegistry: new Map(),
          nodeManifestRegistry: new Map(),
          workspacePluginRegistry: new Map([
            [
              'packages/plugin-empty::src/server.ts',
              async () => ({
                createPluginJobExecutionHandlers: () => ({
                  'custom.empty-job': vi.fn(),
                }),
              }),
            ],
          ]),
          nodePluginRegistry: new Map(),
        })),
      };
    });

    const mod = await import('./plugin-operation-runtime.server');

    const handlers = await mod.createPluginOperationExecutionHandlersFromSnapshot({
      pluginSources: [
        createJobPluginSource({
          pluginId: 'custom-empty-plugin',
          runtimeRequirement: 'custom.runtime',
          sourceRef: 'packages/plugin-empty',
          jobsEntry: './',
        }),
      ],
      jobTypeOwners: new Map([['custom.empty-job', { ownerPluginId: 'custom-empty-plugin' }]]),
      runtimeFactories: {
        'custom.runtime': () => ({}),
      },
    });

    expect(Object.keys(handlers)).toEqual(['custom.empty-job']);
  });

  it('rejects a handler declared by another plugin before registration', async () => {
    vi.doMock('./plugin-build-registry.js', () => ({
      createPluginBuildRegistries: () => ({
        workspacePluginRegistry: new Map([
          [
            'packages/plugin-other::src/server-jobs.ts',
            async () => ({
              createPluginJobExecutionHandlers: createPluginJobExecutionHandlersMock,
            }),
          ],
        ]),
        nodePluginRegistry: new Map(),
      }),
    }));
    const mod = await import('./plugin-operation-runtime.server');

    await expect(
      mod.createPluginOperationExecutionHandlersFromSnapshot({
        pluginSources: [
          createJobPluginSource({
            pluginId: 'other-plugin',
            runtimeRequirement: 'custom.runtime',
            sourceRef: 'packages/plugin-other',
          }),
        ],
        jobTypeOwners: wasteJobTypeOwners,
        runtimeFactories: {
          'custom.runtime': () => ({}),
        },
      })
    ).rejects.toThrowError(
      'plugin_operation_handler_owner_mismatch:waste-management.provision-tenant-database:other-plugin'
    );
  });

  it('rejects duplicate job handlers contributed by two sources', async () => {
    vi.doMock('./plugin-build-registry.js', () => ({
      createPluginBuildRegistries: () => ({
        workspacePluginRegistry: new Map([
          [
            'packages/plugin-custom-a::src/server-jobs.ts',
            async () => ({
              createPluginJobExecutionHandlers: createPluginJobExecutionHandlersMock,
            }),
          ],
          [
            'packages/plugin-custom-b::src/server-jobs.ts',
            async () => ({
              createPluginJobExecutionHandlers: createPluginJobExecutionHandlersMock,
            }),
          ],
        ]),
        nodePluginRegistry: new Map(),
      }),
    }));
    const mod = await import('./plugin-operation-runtime.server');
    const first = createJobPluginSource({
      pluginId: 'waste-management',
      runtimeRequirement: 'waste-management.operations',
      sourceRef: 'packages/plugin-custom-a',
    });
    const second = createJobPluginSource({
      pluginId: 'waste-management',
      runtimeRequirement: 'waste-management.operations',
      sourceRef: 'packages/plugin-custom-b',
    });

    await expect(
      mod.createPluginOperationExecutionHandlersFromSnapshot({
        pluginSources: [first, second],
        jobTypeOwners: wasteJobTypeOwners,
        runtimeFactories: {
          'waste-management.operations': () => ({}),
        },
      })
    ).rejects.toThrowError(
      'duplicate_plugin_operation_handler:waste-management.provision-tenant-database:waste-management:waste-management'
    );
  });
});
