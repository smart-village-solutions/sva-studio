import { describe, expect, it, vi } from 'vitest';
import {
  createBuildTimeRegistry,
  createPluginTenantReadinessReadModel,
  evaluatePluginTenantAccess,
  definePluginManifest,
} from '@sva/plugin-sdk';
import manifest from '../plugin.manifest.json';
import {
  appTranslationsPlugin,
  APP_TRANSLATIONS_LIFECYCLE_JOB,
  APP_TRANSLATIONS_CATALOG_JOB,
} from './descriptor.js';
import { createPluginJobExecutionHandlers, type AppTranslationsLocalRuntime } from './server.js';
import type { PluginJobHandlerContext, PluginManifest } from '@sva/plugin-sdk';

const context = (operation: string, personal = false) =>
  ({
    job: { instanceId: 'tenant-a', inputPayload: { usePersonalMainserverCredentials: personal } },
    tenantLifecycle: { operation },
    throwIfCancellationRequested: vi.fn(),
  }) as unknown as PluginJobHandlerContext;
describe('local multilingual module', () => {
  it('registers a dedicated cancellable catalog job and delegates to the secret-free host callback', async () => {
    expect(
      appTranslationsPlugin.jobTypes?.find((job) => job.jobTypeId === APP_TRANSLATIONS_CATALOG_JOB)
    ).toMatchObject({ startPolicy: 'dedicated', supportsCancellation: true });
    const translateCatalog = vi
      .fn()
      .mockResolvedValue({ resultPayload: { summary: { processedItems: 1 } } });
    const handler = createPluginJobExecutionHandlers({
      reconcileServiceBinding: vi.fn().mockResolvedValue(false),
      synchronizeNews: vi.fn(),
      readLocalReadiness: vi.fn(),
      translateCatalog,
    })[APP_TRANSLATIONS_CATALOG_JOB]!;
    const input = context('unused');
    await handler(input);
    expect(translateCatalog).toHaveBeenCalledWith(input);
  });
  it('registers namespaced IAM and guarded editor metadata without remote APIs', () => {
    const registry = createBuildTimeRegistry({ plugins: [appTranslationsPlugin] });
    expect(registry.pluginRegistry.has('app-translations')).toBe(true);
    expect(registry.pluginTenantLifecycleRegistry.has('app-translations')).toBe(true);
    const catalogPermissions = [
      'app-translations.catalog.read',
      'app-translations.catalog.write',
      'app-translations.catalog.publish',
    ];
    expect(appTranslationsPlugin.permissions?.map(({ id }) => id)).toEqual(catalogPermissions);
    expect(appTranslationsPlugin.actions?.map(({ id }) => id)).toEqual(catalogPermissions);
    expect(appTranslationsPlugin.moduleIam?.systemRoles[0]?.permissionIds).toEqual(
      catalogPermissions
    );
    expect(appTranslationsPlugin.permissions?.map(({ titleKey }) => titleKey)).toEqual([
      'appTranslations.permissions.catalog.read',
      'appTranslations.permissions.catalog.write',
      'appTranslations.permissions.catalog.publish',
    ]);
    expect(appTranslationsPlugin.moduleIam?.systemRoles[0]?.permissionIds).not.toContain(
      'app-translations.manifestImport'
    );
    expect(appTranslationsPlugin.routes[0]?.path).toBe('/plugins/app-translations');
    expect(appTranslationsPlugin.navigation).toEqual([]);
    expect(appTranslationsPlugin.routes[0]?.actionId).toBe('app-translations.catalog.read');
    expect(appTranslationsPlugin.serverHandlers).toBeUndefined();
    expect(definePluginManifest(manifest as PluginManifest).tenantActivationPolicy).toBe(
      'optional'
    );
  });
  it.each([true, false])(
    'returns local readiness and redacted credential status (%s)',
    async (providerConfigured) => {
      const readLocalReadiness = vi.fn(async () => ({
        schemaReady: true,
        providerConfigured,
        serviceConfigured: false,
      }));
      const handler = createPluginJobExecutionHandlers({
        reconcileServiceBinding: vi.fn().mockResolvedValue(false),
        synchronizeNews: vi.fn(),
        readLocalReadiness,
      })[APP_TRANSLATIONS_LIFECYCLE_JOB]!;
      const result = await handler(context('readiness'));
      expect(readLocalReadiness).toHaveBeenCalledWith('tenant-a');
      expect(result?.tenantLifecycle?.checks).toEqual([
        { checkId: 'app-translations.schema', status: 'ready' },
        { checkId: 'app-translations.provider', status: providerConfigured ? 'ready' : 'degraded' },
        {
          checkId: 'app-translations.service',
          status: 'degraded',
          messageKey: 'appTranslations.readiness.serviceMissing',
        },
      ]);
      expect(result?.resultPayload).toEqual({ plugin: { localOnly: true } });
    }
  );
  it('does not grant local access for missing schema evidence', async () => {
    const result = await createPluginJobExecutionHandlers({
      reconcileServiceBinding: vi.fn().mockResolvedValue(false),
      synchronizeNews: vi.fn(),
      readLocalReadiness: async () => ({
        schemaReady: false,
        providerConfigured: true,
        serviceConfigured: false,
      }),
    })[APP_TRANSLATIONS_LIFECYCLE_JOB]!(context('provision'));
    const definition = createBuildTimeRegistry({
      plugins: [appTranslationsPlugin],
    }).pluginTenantLifecycleRegistry.get('app-translations')!;
    const model = createPluginTenantReadinessReadModel({
      definition,
      activation: {
        activationPolicy: 'optional',
        effectiveActive: true,
        updatedAt: new Date().toISOString(),
      },
      evidence: {
        accessState: 'active',
        readinessStatus: 'blocked',
        desiredOperation: 'provision',
        desiredGeneration: 1,
        completedGeneration: 1,
        readinessRevision: result!.tenantLifecycle!.revision,
        readinessChecks: result!.tenantLifecycle!.checks,
        updatedAt: new Date().toISOString(),
      },
    });
    expect(evaluatePluginTenantAccess(model).allowed).toBe(false);
  });
  it.each(['suspend', 'reactivate'])(
    'completes local %s without a configured provider',
    async (operation) => {
      const readLocalReadiness = vi.fn(async () => ({
        schemaReady: true,
        providerConfigured: false,
        serviceConfigured: false,
      }));
      const result = await createPluginJobExecutionHandlers({
        reconcileServiceBinding: vi.fn().mockResolvedValue(false),
        synchronizeNews: vi.fn(),
        readLocalReadiness,
      })[APP_TRANSLATIONS_LIFECYCLE_JOB]!(context(operation));
      expect(readLocalReadiness).toHaveBeenCalledWith('tenant-a');
      expect(result?.resultPayload).toEqual({ plugin: { localOnly: true } });
      expect(result?.tenantLifecycle?.checks).toEqual([
        { checkId: 'app-translations.schema', status: 'ready' },
        { checkId: 'app-translations.provider', status: 'degraded' },
        {
          checkId: 'app-translations.service',
          status: 'degraded',
          messageKey: 'appTranslations.readiness.serviceMissing',
        },
      ]);
    }
  );
  it('keeps missing schema blocking during reactivation', async () => {
    const result = await createPluginJobExecutionHandlers({
      reconcileServiceBinding: vi.fn().mockResolvedValue(false),
      synchronizeNews: vi.fn(),
      readLocalReadiness: async () => ({
        schemaReady: false,
        providerConfigured: false,
        serviceConfigured: false,
      }),
    })[APP_TRANSLATIONS_LIFECYCLE_JOB]!(context('reactivate'));
    expect(result?.tenantLifecycle?.checks).toContainEqual({
      checkId: 'app-translations.schema',
      status: 'blocked',
    });
  });
  it.each(['provision', 'reconcile', 'reactivate', 'readiness', 'suspend'])(
    'reconciles the Mainserver only for mutating active lifecycle operations: %s',
    async (operation) => {
      const reconcileServiceBinding = vi.fn().mockResolvedValue(true);
      const synchronizeNews = vi
        .fn()
        .mockResolvedValue(['provision', 'reconcile', 'reactivate'].includes(operation));
      const readLocalReadiness = vi.fn().mockResolvedValue({
        schemaReady: true,
        providerConfigured: true,
        serviceConfigured: false,
      });
      const result = await createPluginJobExecutionHandlers({
        reconcileServiceBinding,
        synchronizeNews,
        readLocalReadiness,
      })[APP_TRANSLATIONS_LIFECYCLE_JOB]!(context(operation));
      const activeMutation = ['provision', 'reconcile', 'reactivate'].includes(operation);
      expect(reconcileServiceBinding).toHaveBeenCalledTimes(activeMutation ? 1 : 0);
      expect(synchronizeNews).toHaveBeenCalledTimes(
        activeMutation || operation === 'suspend' ? 1 : 0
      );
      expect(result?.tenantLifecycle?.checks).toContainEqual(
        activeMutation
          ? { checkId: 'app-translations.service', status: 'ready' }
          : {
              checkId: 'app-translations.service',
              status: 'degraded',
              messageKey: 'appTranslations.readiness.serviceMissing',
            }
      );
    }
  );
  it('keeps the local catalog usable when news synchronization is disabled', async () => {
    const handler = createPluginJobExecutionHandlers({
      reconcileServiceBinding: vi.fn().mockResolvedValue(false),
      readLocalReadiness: vi.fn().mockResolvedValue({
        schemaReady: true,
        providerConfigured: false,
        serviceConfigured: true,
      }),
    })[APP_TRANSLATIONS_LIFECYCLE_JOB]!;
    const result = await handler(context('reconcile'));
    expect(result?.tenantLifecycle?.checks).toContainEqual({
      checkId: 'app-translations.schema',
      status: 'ready',
    });
  });

  it('retries a failed discovery of an existing binding without writing remote policy', async () => {
    const synchronizeNews = vi.fn();
    const handler = createPluginJobExecutionHandlers({
      reconcileServiceBinding: vi.fn().mockResolvedValue(false),
      synchronizeNews,
      readLocalReadiness: vi
        .fn()
        .mockResolvedValue({
          schemaReady: true,
          providerConfigured: false,
          serviceConfigured: true,
        }),
    })[APP_TRANSLATIONS_LIFECYCLE_JOB]!;
    await expect(handler(context('reconcile'))).rejects.toMatchObject({
      cause: { retry: { kind: 'retryable' } },
    });
    expect(synchronizeNews).not.toHaveBeenCalled();
  });

  it('retries temporary identity failures before the first local binding is stored', async () => {
    const synchronizeNews = vi.fn().mockResolvedValue(true);
    const reconcileServiceBinding = vi
      .fn<AppTranslationsLocalRuntime['reconcileServiceBinding']>()
      .mockImplementationOnce(async (_, reportFailure) => {
        reportFailure('mainserver_identity_unavailable');
        return false;
      })
      .mockResolvedValueOnce(true);
    const handler = createPluginJobExecutionHandlers({
      reconcileServiceBinding,
      synchronizeNews,
      readLocalReadiness: vi.fn().mockResolvedValue({
        schemaReady: true,
        providerConfigured: false,
        serviceConfigured: false,
      }),
    })[APP_TRANSLATIONS_LIFECYCLE_JOB]!;
    const reconcile = context('reconcile');
    await expect(handler(reconcile)).rejects.toMatchObject({
      cause: { reasonCode: 'mainserver_identity_unavailable', retry: { kind: 'retryable' } },
    });
    expect(synchronizeNews).not.toHaveBeenCalled();

    await handler(reconcile);
    expect(synchronizeNews).toHaveBeenCalledExactlyOnceWith(reconcile);
  });

  it('preserves the binding rejection reason in job error details', async () => {
    const handler = createPluginJobExecutionHandlers({
      reconcileServiceBinding: async (_, reportFailure) => {
        reportFailure('binding_mismatch');
        return false;
      },
      synchronizeNews: vi.fn(),
      readLocalReadiness: async () => ({
        schemaReady: true,
        providerConfigured: true,
        serviceConfigured: true,
      }),
    })[APP_TRANSLATIONS_LIFECYCLE_JOB]!;

    await expect(handler(context('reconcile'))).rejects.toMatchObject({
      cause: { reasonCode: 'binding_mismatch', retry: { kind: 'retryable' } },
    });
  });

  it.each(['reconcile', 'suspend'])('retries an unconfirmed %s', async (operation) => {
    await expect(
      createPluginJobExecutionHandlers({
        reconcileServiceBinding: vi.fn().mockResolvedValue(true),
        synchronizeNews: vi.fn().mockRejectedValue(new Error('unreachable')),
        readLocalReadiness: vi.fn().mockResolvedValue({
          schemaReady: true,
          providerConfigured: false,
          serviceConfigured: true,
        }),
      })[APP_TRANSLATIONS_LIFECYCLE_JOB]!(context(operation))
    ).rejects.toMatchObject({
      cause: {
        code: 'app-translations.mainserver-policy-not-confirmed',
        retry: { kind: 'retryable' },
      },
    });
  });

  it('ends a suspension attempt when Studio has no Mainserver setup credentials', async () => {
    const handler = createPluginJobExecutionHandlers({
      reconcileServiceBinding: vi.fn(),
      synchronizeNews: vi.fn().mockRejectedValue(new Error('mainserver_setup_credentials_missing')),
      readLocalReadiness: async () => ({
        schemaReady: true,
        providerConfigured: false,
        serviceConfigured: true,
      }),
    })[APP_TRANSLATIONS_LIFECYCLE_JOB]!;

    await expect(handler(context('suspend'))).rejects.toMatchObject({
      cause: { reasonCode: 'mainserver_setup_credentials_missing', retry: { kind: 'terminal' } },
    });
  });

  it('keeps interface setup available when a reconcile cannot submit the policy', async () => {
    const handler = createPluginJobExecutionHandlers({
      reconcileServiceBinding: vi.fn().mockResolvedValue(true),
      synchronizeNews: vi.fn().mockRejectedValue(new Error('mainserver_setup_credentials_missing')),
      readLocalReadiness: async () => ({
        schemaReady: true,
        providerConfigured: false,
        serviceConfigured: true,
      }),
    })[APP_TRANSLATIONS_LIFECYCLE_JOB]!;

    await expect(handler(context('reconcile'))).resolves.toMatchObject({
      tenantLifecycle: {
        checks: expect.arrayContaining([
          expect.objectContaining({ checkId: 'app-translations.service', status: 'degraded' }),
        ]),
      },
    });
  });

  it('keeps initial setup available when automatic provisioning has no technical credentials', async () => {
    const synchronizeNews = vi.fn();
    const handler = createPluginJobExecutionHandlers({
      reconcileServiceBinding: async (_, reportFailure) => {
        reportFailure('mainserver_setup_credentials_missing');
        return false;
      },
      synchronizeNews,
      readLocalReadiness: async () => ({
        schemaReady: true,
        providerConfigured: false,
        serviceConfigured: false,
      }),
    })[APP_TRANSLATIONS_LIFECYCLE_JOB]!;

    await expect(handler(context('provision'))).resolves.toMatchObject({
      tenantLifecycle: {
        checks: [
          { checkId: 'app-translations.schema', status: 'ready' },
          { checkId: 'app-translations.provider', status: 'degraded' },
          { checkId: 'app-translations.service', status: 'degraded' },
        ],
      },
    });
    expect(synchronizeNews).not.toHaveBeenCalled();
  });

  it.each([
    { bindingConfirmed: false, policyConfirmed: true },
    { bindingConfirmed: true, policyConfirmed: false },
    { bindingConfirmed: true, policyConfirmed: undefined },
  ])(
    'requires confirmed binding and policy for personal reactivation (%j)',
    async ({ bindingConfirmed, policyConfirmed }) => {
      const handler = createPluginJobExecutionHandlers({
        reconcileServiceBinding: vi.fn().mockResolvedValue(bindingConfirmed),
        ...(policyConfirmed !== undefined
          ? { synchronizeNews: vi.fn().mockResolvedValue(policyConfirmed) }
          : {}),
        readLocalReadiness: async () => ({
          schemaReady: true,
          providerConfigured: false,
          serviceConfigured: false,
        }),
      })[APP_TRANSLATIONS_LIFECYCLE_JOB]!;

      await expect(handler(context('reactivate', true))).rejects.toMatchObject({
        cause: { code: 'app-translations.mainserver-policy-not-confirmed' },
      });
    }
  );

  it('can reactivate after confirming the policy with no provider configured', async () => {
    const handler = createPluginJobExecutionHandlers({
      reconcileServiceBinding: vi.fn().mockResolvedValue(true),
      synchronizeNews: vi.fn().mockResolvedValue(true),
      readLocalReadiness: async () => ({
        schemaReady: true,
        providerConfigured: false,
        serviceConfigured: true,
      }),
    })[APP_TRANSLATIONS_LIFECYCLE_JOB]!;

    await expect(handler(context('reactivate', true))).resolves.toMatchObject({
      tenantLifecycle: {
        checks: expect.arrayContaining([
          { checkId: 'app-translations.provider', status: 'degraded' },
          { checkId: 'app-translations.service', status: 'ready' },
        ]),
      },
    });
  });

  it.each([
    ['provision', 'mainserver_setup_credentials_unavailable', 'retryable'],
    ['reactivate', 'mainserver_setup_credentials_missing', 'terminal'],
    ['reactivate', 'mainserver_setup_actor_forbidden', 'terminal'],
    ['reactivate', 'mainserver_setup_credentials_unavailable', 'retryable'],
    ['reconcile', 'mainserver_setup_credentials_unavailable', 'retryable'],
  ])('honors the reported setup failure for %s (%s)', async (operation, reasonCode, kind) => {
    const handler = createPluginJobExecutionHandlers({
      reconcileServiceBinding: async (_, reportFailure) => {
        reportFailure(reasonCode);
        return false;
      },
      synchronizeNews: vi.fn(),
      readLocalReadiness: async () => ({
        schemaReady: true,
        providerConfigured: false,
        serviceConfigured: false,
      }),
    })[APP_TRANSLATIONS_LIFECYCLE_JOB]!;

    await expect(handler(context(operation, operation === 'reactivate'))).rejects.toMatchObject({
      cause: { reasonCode, retry: { kind } },
    });
  });
  it('rejects unsupported lifecycle operations', async () => {
    const readLocalReadiness = vi.fn();
    await expect(
      createPluginJobExecutionHandlers({
        reconcileServiceBinding: vi.fn().mockResolvedValue(false),
        synchronizeNews: vi.fn(),
        readLocalReadiness,
      })[APP_TRANSLATIONS_LIFECYCLE_JOB]!(context('unknown'))
    ).rejects.toMatchObject({
      cause: { code: 'app-translations.invalid-lifecycle-context' },
    });
    expect(readLocalReadiness).not.toHaveBeenCalled();
  });
});
