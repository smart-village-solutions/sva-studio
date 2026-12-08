import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InstanceRegistryRepository } from '@sva/data-repositories';

// Keep existing response fixtures at the HTTP boundary used by the production helper.
vi.mock('undici', async () => {
  const actual = await vi.importActual<typeof import('undici')>('undici');
  return { ...actual, fetch: (url: URL, init: RequestInit) => fetch(url, init) };
});

const serviceLogger = vi.hoisted(() => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  isLevelEnabled: vi.fn(() => true),
}));

vi.mock('@sva/server-runtime', async () => {
  const actual = await vi.importActual<typeof import('@sva/server-runtime')>('@sva/server-runtime');
  return {
    ...actual,
    createSdkLogger: () => serviceLogger,
  };
});

import { createInstanceRegistryService } from './service.js';
import { createReadKeycloakState } from './provisioning-auth-state.js';
import {
  createInstanceKeycloakPlanReader,
  createInstanceKeycloakPreflightReader,
} from './provisioning-auth.js';
import { buildKeycloakPlanFingerprint } from './provisioning-auth-plan.js';
import { buildCreateInstancePayloadFingerprint } from './service-instance-create-fingerprint.js';
import { buildKeycloakSnapshotInputFingerprint } from './provisioning-auth-policy.js';
import {
  KEYCLOAK_REALM_BASELINE,
  KEYCLOAK_REALM_BASELINE_FINGERPRINT,
} from './keycloak-realm-baseline.js';
import {
  createGetKeycloakPreflightHandler,
  createGetKeycloakStatusHandler,
  createPlanKeycloakProvisioningHandler,
} from './service-keycloak.js';
import type { InstanceRegistryServiceDeps } from './service-types.js';

const completeTenantAdminBootstrap = {
  username: 'tenant-admin',
  email: 'tenant-admin@example.invalid',
  firstName: 'Tenant',
  lastName: 'Admin',
};

const baseInstance = {
  instanceId: 'demo',
  displayName: 'Demo',
  status: 'requested' as const,
  parentDomain: 'studio.example.org',
  primaryHostname: 'demo.studio.example.org',
  realmMode: 'new' as const,
  authRealm: 'demo',
  authClientId: 'sva-studio-login',
  authIssuerUrl: 'https://auth.example.org/realms/demo',
  authClientSecretConfigured: true,
  tenantAdminClient: {
    clientId: 'sva-studio-realm-admin',
    secretConfigured: true,
  },
  tenantAdminBootstrap: completeTenantAdminBootstrap,
  themeKey: 'default',
  assignedModules: ['news'],
  featureFlags: { beta: true },
  mainserverConfigRef: 'mainserver',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

const completeCreateIdentity = {
  tenantAdminBootstrap: completeTenantAdminBootstrap,
};

const latestRun = {
  id: 'run-1',
  instanceId: 'demo',
  operation: 'create' as const,
  status: 'requested' as const,
  idempotencyKey: 'idem-1',
  snapshotVersion: '2.0',
  desiredSnapshot: {},
  attemptCount: 0,
  nextAttemptAt: '2026-01-01T00:00:00.000Z',
  deadlineAt: '2026-01-01T00:30:00.000Z',
  terminalEvidence: {},
  payloadFingerprint: buildCreateInstancePayloadFingerprint({
    instanceId: 'demo',
    displayName: 'Demo',
    parentDomain: 'studio.example.org',
    realmMode: 'new',
    authRealm: 'demo',
    authClientId: 'sva-studio-login',
    tenantAdminClient: { clientId: 'sva-studio-realm-admin' },
    tenantAdminBootstrap: completeTenantAdminBootstrap,
    idempotencyKey: 'idem-1',
  }),
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const currentNewsLifecycle = {
  pluginId: 'news',
  contractVersion: 1 as const,
  contractRevision: 'news-1:contract',
  operations: [{ operation: 'provision' as const, jobTypeId: 'news.provision' }],
  readinessChecks: [],
};

const kasselPluginSnapshot = {
  pluginSnapshotVersion: '2.0',
  pluginLifecycles: [currentNewsLifecycle],
  pluginOidcClients: [],
  pluginActivationPolicies: [
    {
      moduleId: 'news',
      activationPolicy: 'automatic' as const,
      manifestVersion: 1,
      policyRevision: 'news-1',
    },
  ],
};

const latestRunWithAuthSecret = {
  ...latestRun,
  payloadFingerprint: buildCreateInstancePayloadFingerprint({
    instanceId: 'demo',
    displayName: 'Demo',
    parentDomain: 'studio.example.org',
    realmMode: 'new',
    authRealm: 'demo',
    authClientId: 'sva-studio-login',
    authClientSecret: 'original-secret',
    tenantAdminClient: { clientId: 'sva-studio-realm-admin' },
    tenantAdminBootstrap: completeTenantAdminBootstrap,
    idempotencyKey: 'idem-1',
  }),
};

const idempotentInstance = {
  ...baseInstance,
  authClientSecretConfigured: false,
  tenantAdminClient: { clientId: 'sva-studio-realm-admin', secretConfigured: false },
};

const createRepository = (
  overrides: Partial<InstanceRegistryRepository> = {}
): InstanceRegistryRepository =>
  ({
    listInstances: vi.fn(async () => [baseInstance]),
    getInstanceById: vi.fn(async () => baseInstance),
    listAssignedModules: vi.fn(async () => baseInstance.assignedModules),
    listModuleActivations: vi.fn(async () => []),
    getModuleActivationPolicy: vi.fn(async () => ({
      activationPolicy: 'optional' as const,
      activationOrigin: 'manual' as const,
      effectiveActive: true,
      manualOverride: 'enabled' as const,
      reconcileId: null,
      reconciledAt: null,
      stateRevision: 1,
      updatedBy: null,
    })),
    assignModule: vi.fn(async () => true),
    restoreModuleActivation: vi.fn(async () => true),
    revokeModule: vi.fn(async () => true),
    requestWasteProvisioning: vi.fn(async () => ({
      instanceId: 'demo',
      status: 'provisioning' as const,
      desiredGeneration: 1,
      completedGeneration: 0,
      requestedAt: '2026-08-02T08:00:00.000Z',
      updatedAt: '2026-08-02T08:00:00.000Z',
    })),
    getWasteProvisioning: vi.fn(async () => null),
    disableWasteProvisioning: vi.fn(async () => null),
    claimWasteProvisioning: vi.fn(async () => null),
    completeWasteProvisioning: vi.fn(async () => null),
    failWasteProvisioning: vi.fn(async () => null),
    failWasteProvisioningRequest: vi.fn(async () => null),
    syncAssignedModuleIam: vi.fn(async () => undefined),
    persistPluginTenantLifecycleReconcileIntents: vi.fn(
      async ({
        lifecycles,
      }: Parameters<
        InstanceRegistryRepository['persistPluginTenantLifecycleReconcileIntents']
      >[0]) => lifecycles.map(({ pluginId }) => pluginId)
    ),
    syncProtectedSystemRolePermissions: vi.fn(async () => undefined),
    countLocalSystemAdminAssignments: vi.fn(async () => 1),
    getAuthClientSecretCiphertext: vi.fn(async () => 'auth-cipher'),
    getTenantAdminClientSecretCiphertext: vi.fn(async () => 'tenant-admin-cipher'),
    resolveHostname: vi.fn(async () => baseInstance),
    resolvePrimaryHostname: vi.fn(async () => null),
    listProvisioningRuns: vi.fn(async () => [latestRun]),
    listLatestProvisioningRuns: vi.fn(async () => ({ demo: latestRun })),
    listAuditEvents: vi.fn(async () => []),
    getLatestTenantIamAccessProbe: vi.fn(async () => null),
    getRoleReconcileSummary: vi.fn(async () => null),
    listKeycloakProvisioningRuns: vi.fn(async () => []),
    getKeycloakProvisioningRun: vi.fn(async () => null),
    claimNextKeycloakProvisioningRun: vi.fn(async () => null),
    prepareConfirmationChallenge: vi.fn(async () => ({
      challengeId: 'challenge-1',
      instanceId: 'demo',
      actorId: 'actor-1',
      actionId: 'instance.status.archive',
      moduleId: undefined,
      stateFingerprint: 'state-1',
      expiresAt: '2026-01-01T00:05:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
    })),
    consumeConfirmationChallenge: vi.fn(async () => true),
    createInstance: vi.fn(async () => baseInstance),
    updateInstance: vi.fn(async () => ({ ...baseInstance, displayName: 'Updated' })),
    updateAccountInvitationTemplate: vi.fn(async ({ template }) => ({
      ...baseInstance,
      accountInvitationTemplate: template ?? undefined,
    })),
    getServerAccountInvitationTemplate: vi.fn(async () => ({ revision: 0 })),
    updateServerAccountInvitationTemplate: vi.fn(async ({ expectedRevision, template }) => ({
      revision: expectedRevision + 1,
      ...(template ? { template } : {}),
    })),
    setInstanceStatus: vi.fn(async () => ({ ...baseInstance, status: 'active' as const })),
    createProvisioningRun: vi.fn(async () => latestRun),
    reserveProvisioningRetryRun: vi.fn(async ({ leaseOwner }) => ({
      ...latestRun,
      status: 'failed' as const,
      leaseOwner,
    })),
    renewProvisioningRetryReservation: vi.fn(async ({ leaseOwner, leaseExpiresAt }) => ({
      ...latestRun,
      status: 'failed' as const,
      leaseOwner,
      leaseExpiresAt,
    })),
    releaseProvisioningRetryReservation: vi.fn(async () => ({
      ...latestRun,
      status: 'failed' as const,
    })),
    retryProvisioningRun: vi.fn(async () => ({
      ...latestRun,
      status: 'requested' as const,
      stepKey: 'registry',
    })),
    appendAuditEvent: vi.fn(async () => undefined),
    createKeycloakProvisioningRun: vi.fn(async () => ({
      created: true,
      run: {
        id: 'keycloak-run-1',
        instanceId: 'demo',
        mode: 'new',
        intent: 'provision',
        overallStatus: 'planned',
        driftSummary: 'Planned',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        steps: [],
      },
    })),
    updateKeycloakProvisioningRun: vi.fn(async () => null),
    appendKeycloakProvisioningStep: vi.fn(async () => ({
      stepKey: 'status_snapshot',
      title: 'Status',
      status: 'done',
      summary: 'Done',
      details: {},
    })),
    ...overrides,
  }) as InstanceRegistryRepository;

const createDeps = (
  repository = createRepository(),
  overrides: Partial<InstanceRegistryServiceDeps> = {}
): InstanceRegistryServiceDeps => ({
  repository,
  invalidateHost: vi.fn(),
  invalidatePermissionSnapshots: vi.fn(async () => undefined),
  isAutomatedTenantProvisioningEnabled: vi.fn(() => true),
  protectSecret: vi.fn((value, aad) => (value ? `protected:${aad}:${value}` : null)),
  revealSecret: vi.fn((value) => (value ? `revealed:${value}` : undefined)),
  moduleIamRegistry: new Map([
    [
      'categories',
      {
        moduleId: 'categories',
        ownerPluginId: 'categories',
        permissionIds: [
          'categories.read',
          'categories.create',
          'categories.update',
          'categories.delete',
        ],
        systemRoles: [
          {
            roleName: 'system_admin',
            permissionIds: [
              'categories.read',
              'categories.create',
              'categories.update',
              'categories.delete',
            ],
          },
        ],
      },
    ],
    [
      'news',
      {
        moduleId: 'news',
        requiredTenantModuleIds: ['categories'],
        ownerPluginId: 'news',
        permissionIds: ['news.read', 'news.create', 'news.update', 'news.delete'],
        systemRoles: [
          {
            roleName: 'system_admin',
            permissionIds: ['news.read', 'news.create', 'news.update', 'news.delete'],
          },
        ],
      },
    ],
    [
      'events',
      {
        moduleId: 'events',
        requiredTenantModuleIds: ['categories'],
        ownerPluginId: 'events',
        permissionIds: ['events.read'],
        systemRoles: [{ roleName: 'system_admin', permissionIds: ['events.read'] }],
      },
    ],
    [
      'waste-management',
      {
        moduleId: 'waste-management',
        ownerPluginId: 'waste-management',
        permissionIds: [
          'waste-management.read',
          'waste-management.master-data.manage',
          'waste-management.tours.manage',
          'waste-management.scheduling.manage',
          'waste-management.import.execute',
          'waste-management.export.execute',
          'waste-management.seed.execute',
          'waste-management.reset.execute',
          'waste-management.settings.manage',
        ],
        systemRoles: [
          {
            roleName: 'system_admin',
            permissionIds: [
              'waste-management.read',
              'waste-management.master-data.manage',
              'waste-management.tours.manage',
              'waste-management.scheduling.manage',
              'waste-management.import.execute',
              'waste-management.export.execute',
              'waste-management.seed.execute',
              'waste-management.reset.execute',
              'waste-management.settings.manage',
            ],
          },
        ],
      },
    ],
  ]),
  pluginTenantLifecycleRegistry: new Map([['news', currentNewsLifecycle]]),
  readProvisioningModuleReadiness: vi.fn(async () => ({
    status: 'ready' as const,
    evidence: {},
  })),
  readPluginOidcClientRequirements: () => [],
  readKeycloakStateViaProvisioner: vi.fn(async (input) => ({
    realm: input.realmMode === 'new' ? null : { realm: input.authRealm },
    clientRepresentation: null,
    tenantAdminClientRepresentation: null,
    pluginOidcClients: [],
    protocolMappers: [],
    tenantAdminStatus: { tenantAdminExists: false, tenantAdminHasSystemAdmin: false },
    tenantAdminRepresentation: null,
    keycloakClientSecret: null,
    tenantAdminClientSecret: null,
    systemAdminRole: null,
  })),
  readKeycloakRealmCreateCapability: vi.fn(async () => true),
  ...overrides,
});

describe('instance registry service facade', () => {
  it('records confirmation attempts without confirmation secrets', async () => {
    const repository = createRepository();
    const service = createInstanceRegistryService(createDeps(repository));

    await service.recordConfirmationAttempt({
      instanceId: 'demo',
      actorId: 'service-account',
      actionId: 'instance.secret.rotate',
      outcome: 'rejected',
      reason: 'invalid_confirmation',
      requestId: 'req-confirm',
    });

    expect(repository.appendAuditEvent).toHaveBeenCalledWith({
      instanceId: 'demo',
      eventType: 'instance_confirmation_rejected',
      actorId: 'service-account',
      requestId: 'req-confirm',
      details: {
        actionId: 'instance.secret.rotate',
        outcome: 'rejected',
        reason: 'invalid_confirmation',
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists instances with latest provisioning run summaries', async () => {
    const repository = createRepository();
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(service.listInstances({ search: 'Demo', status: 'requested' })).resolves.toEqual([
      expect.objectContaining({
        instanceId: 'demo',
        latestProvisioningRun: latestRun,
      }),
    ]);

    expect(repository.listInstances).toHaveBeenCalledWith({ search: 'Demo', status: 'requested' });
    expect(repository.listLatestProvisioningRuns).toHaveBeenCalledWith(['demo']);
  });

  it('builds a single-instance audit run with explicit checks', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })) as typeof fetch);

    const repository = createRepository({
      countLocalSystemAdminAssignments: vi.fn(async () => 2),
    });
    const service = createInstanceRegistryService(
      createDeps(repository, {
        getKeycloakStatus: vi.fn(async () => ({
          realmExists: true,
          clientExists: true,
          tenantAdminClientExists: true,
          systemAdminRoleExists: true,
          tenantAdminExists: true,
          tenantAdminHasSystemAdmin: true,
          redirectUrisMatch: true,
          logoutUrisMatch: true,
          webOriginsMatch: true,
          clientSecretConfigured: true,
          tenantClientSecretReadable: true,
          clientSecretAligned: true,
          tenantAdminClientSecretConfigured: true,
          tenantAdminClientSecretReadable: true,
          tenantAdminClientSecretAligned: true,
          runtimeSecretSource: 'tenant',
        })),
      })
    );

    await expect(
      service.runInstanceAudit({
        instanceIds: ['demo'],
        includeOnlyActive: false,
        actorId: 'actor-1',
        requestId: 'req-audit-1',
      })
    ).resolves.toEqual(
      expect.objectContaining({
        actorId: 'actor-1',
        requestId: 'req-audit-1',
        includeOnlyActive: false,
        overallStatus: 'fail',
        checks: expect.arrayContaining([
          expect.objectContaining({
            checkId: 'run.targets.present',
            status: 'pass',
          }),
        ]),
        instances: [
          expect.objectContaining({
            instanceId: 'demo',
            overallStatus: 'fail',
            checks: expect.arrayContaining([
              expect.objectContaining({
                checkId: 'instance.url.reachable',
                status: 'pass',
              }),
              expect.objectContaining({
                checkId: 'registry.instance.active',
                status: 'fail',
              }),
              expect.objectContaining({
                checkId: 'keycloak.role.systemAdmin.exists',
                status: 'pass',
              }),
              expect.objectContaining({
                checkId: 'localIam.systemAdminAssignment.exists',
                actual: '2 aktive Zuordnungen',
              }),
            ]),
          }),
        ],
      })
    );
  });

  it('marks dependent keycloak checks as skipped when the realm cannot be read', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })) as typeof fetch);

    const service = createInstanceRegistryService(
      createDeps(createRepository(), {
        getKeycloakStatus: vi.fn(async () => {
          throw new Error('keycloak unavailable');
        }),
      })
    );

    const result = await service.runInstanceAudit({
      instanceIds: ['demo'],
      includeOnlyActive: false,
    });

    expect(result.instances[0]?.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          checkId: 'keycloak.access.read',
          status: 'warn',
          actual: 'KEYCLOAK_STATUS_UNAVAILABLE',
          details: expect.objectContaining({
            primaryEvidenceSource: 'keycloak_live',
            secondaryEvidenceSource: 'keycloak_snapshot',
          }),
        }),
        expect.objectContaining({
          checkId: 'keycloak.realm.exists',
          status: 'warn',
          actual: 'live_nicht_verifiziert',
        }),
        expect.objectContaining({
          checkId: 'keycloak.client.login.exists',
          status: 'skip',
        }),
      ])
    );
  });

  it('supports running the audit without an explicit input object', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })) as typeof fetch);

    const service = createInstanceRegistryService(
      createDeps(createRepository(), {
        getKeycloakStatus: vi.fn(async () => ({
          realmExists: true,
          clientExists: true,
          tenantAdminClientExists: true,
          systemAdminRoleExists: true,
          tenantAdminExists: true,
          tenantAdminHasSystemAdmin: true,
          redirectUrisMatch: true,
          logoutUrisMatch: true,
          webOriginsMatch: true,
          clientSecretConfigured: true,
          tenantClientSecretReadable: true,
          clientSecretAligned: true,
          tenantAdminClientSecretConfigured: true,
          tenantAdminClientSecretReadable: true,
          tenantAdminClientSecretAligned: true,
          runtimeSecretSource: 'tenant',
        })),
      })
    );

    const result = await service.runInstanceAudit();
    expect(result.includeOnlyActive).toBe(true);
    expect(result.targetInstanceIds).toEqual(['demo']);
  });

  it('fails the run check when no active target instances can be resolved', async () => {
    const repository = createRepository({
      listInstances: vi.fn(async () => []),
      getInstanceById: vi.fn(async () => ({ ...baseInstance, status: 'archived' as const })),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    const fromList = await service.runInstanceAudit();
    expect(fromList.overallStatus).toBe('fail');
    expect(fromList.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          checkId: 'run.targets.present',
          status: 'fail',
          actual: '0 Instanzen',
        }),
      ])
    );

    const fromRequestedIds = await service.runInstanceAudit({
      instanceIds: ['demo'],
      includeOnlyActive: true,
    });
    expect(fromRequestedIds.instances).toEqual([]);
    expect(fromRequestedIds.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          checkId: 'run.targets.present',
          status: 'fail',
        }),
      ])
    );
  });

  it('rejects duplicate create requests before mutating state', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => baseInstance),
      createInstance: vi.fn(async () => baseInstance),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'Studio.Example.Org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'other-request',
      })
    ).resolves.toEqual({ ok: false, reason: 'already_exists' });
    expect(repository.createInstance).not.toHaveBeenCalled();
  });

  it.each(['studio', 'auth', 'admin'])(
    'rejects reserved host %s before creating a tenant',
    async (instanceId) => {
      const repository = createRepository();
      const service = createInstanceRegistryService(
        createDeps(repository, {
          reservedHostnames: () => ['ADMIN.STUDIO.EXAMPLE.ORG'],
        })
      );
      await expect(
        service.createProvisioningRequest({
          ...completeCreateIdentity,
          instanceId,
          displayName: 'Demo',
          parentDomain: 'studio.example.org',
          realmMode: 'new',
          authRealm: 'demo',
          authClientId: 'studio-client',
          idempotencyKey: 'reserved',
        })
      ).rejects.toThrow('tenant_hostname_reserved');
      expect(repository.getInstanceById).not.toHaveBeenCalled();
      expect(repository.createInstance).not.toHaveBeenCalled();
    }
  );

  it('rejects a domain update that would collide with the configured root', async () => {
    const repository = createRepository();
    const service = createInstanceRegistryService(
      createDeps(repository, {
        reservedHostnames: ['demo.other.example.org'],
      })
    );
    await expect(
      service.updateInstance({
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'other.example.org',
        realmMode: 'existing',
        authRealm: 'demo',
        authClientId: 'studio-client',
      })
    ).rejects.toThrow('tenant_hostname_reserved');
    expect(repository.updateInstance).not.toHaveBeenCalled();
  });

  it('rejects dynamically reserved OIDC client ids at the service mutation boundary', async () => {
    const repository = createRepository();
    const reservedOidcClientIds = vi.fn(() => ['ssf']);
    const service = createInstanceRegistryService(
      createDeps(repository, { reservedOidcClientIds })
    );

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'existing',
        authRealm: 'demo',
        authClientId: 'ssf',
        idempotencyKey: 'idem-reserved-create',
      })
    ).rejects.toThrow('oidc_client_id_reserved');
    await expect(
      service.updateInstance({
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'existing',
        authRealm: 'demo',
        authClientId: 'studio-client',
        tenantAdminClient: { clientId: 'ssf' },
      })
    ).rejects.toThrow('oidc_client_id_reserved');

    expect(reservedOidcClientIds).toHaveBeenCalledTimes(2);
    expect(repository.getInstanceById).not.toHaveBeenCalled();
    expect(repository.createInstance).not.toHaveBeenCalled();
    expect(repository.updateInstance).not.toHaveBeenCalled();
  });

  it('resumes an idempotent create before rechecking fresh-draft readiness', async () => {
    const reconcileModuleActivationPolicies = vi.fn(async () => ({
      changedModuleIds: [],
      conflictModuleIds: [],
      unchangedModuleIds: ['news'],
    }));
    const readKeycloakStateViaProvisioner = vi.fn(async () => {
      throw new Error('fresh_draft_readiness_must_not_run');
    });
    const repository = createRepository({
      getInstanceById: vi.fn(async () => idempotentInstance),
      listProvisioningRuns: vi.fn(async () => [latestRun]),
      reconcileModuleActivationPolicies,
    });
    const service = createInstanceRegistryService(
      createDeps(repository, {
        readKeycloakStateViaProvisioner,
        pluginTenantLifecycleRegistry: new Map([
          ['news', { pluginId: 'news', contractRevision: 'news-1:1' }],
        ]),
        readModuleActivationPolicySnapshot: () => ({
          revision: 'catalog-1',
          modules: [
            {
              moduleId: 'news',
              activationPolicy: 'automatic',
              manifestVersion: 1,
              policyRevision: 'news-1',
            },
          ],
        }),
      })
    );

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({ instanceId: 'demo' }),
    });

    expect(reconcileModuleActivationPolicies).toHaveBeenCalledWith(
      expect.objectContaining({ instanceId: 'demo', reconcileId: 'catalog-1' })
    );
    expect(repository.syncAssignedModuleIam).toHaveBeenCalledWith(
      expect.objectContaining({ instanceId: 'demo' })
    );
    expect(repository.persistPluginTenantLifecycleReconcileIntents).toHaveBeenCalledWith({
      instanceId: 'demo',
      lifecycles: [{ pluginId: 'news', contractRevision: 'news-1:1' }],
      forcePluginIds: [],
    });
    expect(repository.appendAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'instance_module_policy_reconciled',
        details: expect.objectContaining({ lifecycleIntents: ['news'] }),
      })
    );
    expect(repository.createInstance).not.toHaveBeenCalled();
    expect(readKeycloakStateViaProvisioner).not.toHaveBeenCalled();
  });

  it('exposes a persisted automated parent run after runtime automation was disabled', async () => {
    const instance = {
      ...idempotentInstance,
      parentDomain: 'dialog.kassel.de',
      primaryHostname: 'demo.dialog.kassel.de',
    };
    const run = {
      ...latestRun,
      desiredSnapshot: { automationMode: 'kassel-traefik-file' },
      payloadFingerprint: buildCreateInstancePayloadFingerprint({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'dialog.kassel.de',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'sva-studio-login',
        tenantAdminClient: { clientId: 'sva-studio-realm-admin' },
        idempotencyKey: 'idem-1',
      }),
    };
    const repository = createRepository({
      getInstanceById: vi.fn(async () => instance),
      listProvisioningRuns: vi.fn(async () => [run]),
    });
    const service = createInstanceRegistryService(
      createDeps(repository, { isAutomatedTenantProvisioningEnabled: () => false })
    );

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'dialog.kassel.de',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'sva-studio-login',
        idempotencyKey: 'idem-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({
        latestProvisioningRun: expect.objectContaining({ id: 'run-1' }),
      }),
    });
  });

  it('commits the durable provisioning run without transactional module IAM follow-ups', async () => {
    const reconcileModuleActivationPolicies = vi.fn(async () => ({
      changedModuleIds: [],
      conflictModuleIds: [],
      unchangedModuleIds: ['news'],
    }));
    const repository = createRepository({
      getInstanceById: vi.fn(async () => null),
      reconcileModuleActivationPolicies,
    });
    const service = createInstanceRegistryService(
      createDeps(repository, {
        readModuleActivationPolicySnapshot: () => ({
          revision: 'catalog-1',
          modules: [
            {
              moduleId: 'news',
              activationPolicy: 'automatic',
              manifestVersion: 1,
              policyRevision: 'news-1',
            },
          ],
        }),
      })
    );

    await service.createProvisioningRequest({
      ...completeCreateIdentity,
      instanceId: 'demo',
      displayName: 'Demo',
      parentDomain: 'dialog.kassel.de',
      realmMode: 'new',
      authRealm: 'demo',
      authClientId: 'studio-client',
      idempotencyKey: 'idem-fresh-iam',
    });

    expect(repository.syncProtectedSystemRolePermissions).not.toHaveBeenCalled();
    expect(repository.reconcileModuleActivationPolicies).not.toHaveBeenCalled();
    expect(repository.syncAssignedModuleIam).not.toHaveBeenCalled();
    expect(repository.persistPluginTenantLifecycleReconcileIntents).not.toHaveBeenCalled();
    expect(repository.createProvisioningRun).toHaveBeenCalledWith(
      expect.objectContaining({ instanceId: 'demo', status: 'requested' })
    );
  });

  it.each([
    { moduleId: 'news', activationPolicy: 'automatic', lifecycle: currentNewsLifecycle },
    {
      moduleId: 'ssf',
      activationPolicy: 'optional',
      lifecycle: {
        pluginId: 'ssf',
        contractVersion: 1 as const,
        contractRevision: 'ssf-1:contract',
        operations: [{ operation: 'provision' as const, jobTypeId: 'ssf.provision' }],
        readinessChecks: [],
      },
    },
  ] as const)(
    'assigns a requested $activationPolicy $moduleId module before capturing the new tenant snapshot',
    async ({ moduleId, activationPolicy, lifecycle }) => {
      const createdInstance = {
        ...baseInstance,
        parentDomain: 'dialog.kassel.de',
        primaryHostname: 'demo.dialog.kassel.de',
        assignedModules: [],
      };
      const assignedInstance = { ...createdInstance, assignedModules: [moduleId] };
      const repository = createRepository({
        listInstances: vi.fn(async () => []),
        getInstanceById: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null)
          .mockResolvedValue(assignedInstance),
        createInstance: vi.fn(async () => createdInstance),
        listAssignedModules: vi.fn().mockResolvedValueOnce([]).mockResolvedValue([moduleId]),
        createProvisioningRun: vi.fn(async (input) => ({ ...latestRun, ...input })),
      });
      const deps = createDeps(repository, {
        pluginTenantLifecycleRegistry: new Map([[moduleId, lifecycle]]),
        readModuleActivationPolicySnapshot: () => ({
          revision: 'catalog-1',
          modules: [{ moduleId, activationPolicy, manifestVersion: 1, policyRevision: 'module-1' }],
        }),
      });
      const service = createInstanceRegistryService({
        ...deps,
        moduleIamRegistry: new Map([
          ...(deps.moduleIamRegistry ?? []),
          [
            'ssf',
            {
              moduleId: 'ssf',
              ownerPluginId: 'ssf',
              permissionIds: ['ssf.configuration.tenant.read', 'ssf.configuration.tenant.manage'],
            },
          ] as const,
        ]),
      });

      await service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'dialog.kassel.de',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'sva-studio-login',
        idempotencyKey: 'idem-create-modules',
        moduleIds: [moduleId],
      });

      expect(repository.assignModule).toHaveBeenCalledWith(
        'demo',
        moduleId,
        lifecycle.contractRevision
      );
      expect(repository.createProvisioningRun).toHaveBeenCalledWith(
        expect.objectContaining({
          desiredSnapshot: expect.objectContaining({
            assignedModules: [moduleId],
            pluginActivationPolicies: [expect.objectContaining({ moduleId, activationPolicy })],
          }),
        })
      );
      expect(vi.mocked(repository.assignModule).mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(repository.createProvisioningRun).mock.invocationCallOrder[0] ?? 0
      );
    }
  );

  it('skips a requested companion module already assigned by an earlier create module', async () => {
    const createdInstance = {
      ...baseInstance,
      parentDomain: 'dialog.kassel.de',
      primaryHostname: 'demo.dialog.kassel.de',
      assignedModules: [],
    };
    let assignedModules: string[] = [];
    const assignModule = vi.fn(async (_instanceId: string, moduleId: string) => {
      if (assignedModules.includes(moduleId)) return false;
      assignedModules = [...assignedModules, moduleId];
      return true;
    });
    const repository = createRepository({
      listInstances: vi.fn(async () => []),
      getInstanceById: vi
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockImplementation(async () => ({ ...createdInstance, assignedModules })),
      createInstance: vi.fn(async () => createdInstance),
      assignModule,
      listAssignedModules: vi.fn(async () => assignedModules),
      createProvisioningRun: vi.fn(async (input) => ({ ...latestRun, ...input })),
    });
    const service = createInstanceRegistryService(
      createDeps(repository, { isAutomatedTenantProvisioningEnabled: () => true })
    );

    await service.createProvisioningRequest({
      ...completeCreateIdentity,
      instanceId: 'demo',
      displayName: 'Demo',
      parentDomain: 'dialog.kassel.de',
      realmMode: 'new',
      authRealm: 'demo',
      authClientId: 'sva-studio-login',
      idempotencyKey: 'idem-create-companions',
      moduleIds: ['news', 'categories'],
    });

    expect(assignModule).toHaveBeenCalledWith(
      'demo',
      'news',
      currentNewsLifecycle.contractRevision
    );
    expect(assignModule).toHaveBeenCalledWith('demo', 'categories');
    expect(assignModule).toHaveBeenCalledTimes(2);
  });

  it('resolves a concurrent identical create after losing the instance insert race', async () => {
    const repository = createRepository({
      getInstanceById: vi
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValue(idempotentInstance),
      createInstance: vi.fn(async () => null),
      listProvisioningRuns: vi.fn(async () => [latestRun]),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({ instanceId: 'demo' }),
    });

    expect(repository.createInstance).toHaveBeenCalledTimes(1);
    expect(repository.listProvisioningRuns).toHaveBeenCalledWith('demo');
  });

  it('returns the active parent run on an automated idempotent redelivery', async () => {
    const kasselInstance = {
      ...idempotentInstance,
      parentDomain: 'dialog.kassel.de',
      primaryHostname: 'demo.dialog.kassel.de',
    };
    const kasselRun = {
      ...latestRun,
      status: 'provisioning' as const,
      desiredSnapshot: {
        automationMode: 'kassel-traefik-file',
        assignedModules: ['news'],
        ...kasselPluginSnapshot,
      },
      payloadFingerprint: buildCreateInstancePayloadFingerprint({
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'dialog.kassel.de',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'sva-studio-login',
        tenantAdminClient: { clientId: 'sva-studio-realm-admin' },
        tenantAdminBootstrap: completeTenantAdminBootstrap,
        idempotencyKey: 'idem-1',
      }),
    };
    const repository = createRepository({
      getInstanceById: vi.fn(async () => kasselInstance),
      listProvisioningRuns: vi.fn(async () => [kasselRun]),
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'dialog.kassel.de',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({
        instanceId: 'demo',
        latestProvisioningRun: expect.objectContaining({
          id: kasselRun.id,
          status: 'provisioning',
        }),
      }),
    });
  });

  it('waits for the winning create request to persist its idempotency evidence', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn().mockResolvedValueOnce(null).mockResolvedValue(idempotentInstance),
      createInstance: vi.fn(async () => null),
      listProvisioningRuns: vi.fn().mockResolvedValueOnce([]).mockResolvedValue([latestRun]),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({ instanceId: 'demo' }),
    });

    expect(repository.listProvisioningRuns).toHaveBeenCalledTimes(2);
  });

  it('rejects an idempotency key reused with a different create payload', async () => {
    const reconcileModuleActivationPolicies = vi.fn();
    const repository = createRepository({
      getInstanceById: vi.fn(async () => baseInstance),
      listProvisioningRuns: vi.fn(async () => [latestRun]),
      reconcileModuleActivationPolicies,
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Changed display name',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-1',
      })
    ).rejects.toThrow('idempotency_key_reuse');

    expect(reconcileModuleActivationPolicies).not.toHaveBeenCalled();
    expect(repository.createInstance).not.toHaveBeenCalled();
  });

  it('rejects a create retry when its submitted secret differs from encrypted registry state', async () => {
    const getAuthClientSecretCiphertext = vi.fn(async () => 'auth-cipher');
    const repository = createRepository({
      getInstanceById: vi.fn(async () => ({
        ...baseInstance,
        tenantAdminClient: { clientId: 'sva-studio-realm-admin', secretConfigured: false },
      })),
      getAuthClientSecretCiphertext,
      listProvisioningRuns: vi.fn(async () => [latestRunWithAuthSecret]),
    });
    const service = createInstanceRegistryService(
      createDeps(repository, {
        revealSecret: vi.fn((value) => (value === 'auth-cipher' ? 'original-secret' : undefined)),
      })
    );

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        authClientSecret: 'different-secret',
        idempotencyKey: 'idem-1',
      })
    ).rejects.toThrow('idempotency_key_reuse');

    expect(getAuthClientSecretCiphertext).toHaveBeenCalledWith('demo');
  });

  it('accepts a create retry when its submitted secret matches encrypted registry state', async () => {
    const getAuthClientSecretCiphertext = vi.fn(async () => 'auth-cipher');
    const repository = createRepository({
      getInstanceById: vi.fn(async () => ({
        ...baseInstance,
        tenantAdminClient: { clientId: 'sva-studio-realm-admin', secretConfigured: false },
      })),
      getAuthClientSecretCiphertext,
      listProvisioningRuns: vi.fn(async () => [latestRunWithAuthSecret]),
    });
    const service = createInstanceRegistryService(
      createDeps(repository, {
        revealSecret: vi.fn((value) => (value === 'auth-cipher' ? 'original-secret' : undefined)),
      })
    );

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        authClientSecret: ' original-secret ',
        idempotencyKey: 'idem-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({ instanceId: 'demo' }),
    });

    expect(getAuthClientSecretCiphertext).toHaveBeenCalledWith('demo');
  });

  it('accepts an unchanged create retry after provisioning generated omitted secrets', async () => {
    const getAuthClientSecretCiphertext = vi.fn();
    const getTenantAdminClientSecretCiphertext = vi.fn();
    const repository = createRepository({
      getInstanceById: vi.fn(async () => baseInstance),
      getAuthClientSecretCiphertext,
      getTenantAdminClientSecretCiphertext,
      listProvisioningRuns: vi.fn(async () => [latestRun]),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({ instanceId: 'demo' }),
    });

    expect(getAuthClientSecretCiphertext).not.toHaveBeenCalled();
    expect(getTenantAdminClientSecretCiphertext).not.toHaveBeenCalled();
  });

  it('rejects a create retry when legacy evidence has no payload fingerprint', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => baseInstance),
      listProvisioningRuns: vi.fn(async () => [{ ...latestRun, payloadFingerprint: undefined }]),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-1',
      })
    ).rejects.toThrow('idempotency_key_reuse');
  });

  it('requeues a terminally failed parent run with the same idempotent create request', async () => {
    const failedInstance = {
      ...baseInstance,
      status: 'failed' as const,
      parentDomain: 'dialog.kassel.de',
      primaryHostname: 'demo.dialog.kassel.de',
    };
    const failedRun = {
      ...latestRun,
      status: 'failed' as const,
      stepKey: 'login',
      desiredSnapshot: {
        automationMode: 'kassel-traefik-file',
        assignedModules: ['news'],
        ...kasselPluginSnapshot,
      },
      payloadFingerprint: buildCreateInstancePayloadFingerprint({
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'dialog.kassel.de',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'sva-studio-login',
        tenantAdminClient: { clientId: 'sva-studio-realm-admin' },
        tenantAdminBootstrap: completeTenantAdminBootstrap,
        idempotencyKey: 'idem-1',
      }),
      errorCode: 'kassel_login_probe_failed',
      completedAt: '2026-01-01T00:10:00.000Z',
    };
    const retryProvisioningRun = vi.fn(async () => ({
      ...failedRun,
      status: 'requested' as const,
      stepKey: 'lifecycle',
      errorCode: undefined,
      completedAt: undefined,
    }));
    const repository = createRepository({
      getInstanceById: vi.fn(async () => failedInstance),
      listProvisioningRuns: vi.fn(async () => [failedRun]),
      retryProvisioningRun,
      setInstanceStatus: vi.fn(async () => ({
        ...failedInstance,
        status: 'provisioning' as const,
      })),
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'dialog.kassel.de',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({
        status: 'provisioning',
        latestProvisioningRun: expect.objectContaining({ stepKey: 'lifecycle' }),
      }),
    });
    expect(retryProvisioningRun).toHaveBeenCalledWith(
      expect.objectContaining({ instanceId: 'demo', idempotencyKey: 'idem-1' })
    );
    expect(repository.setInstanceStatus).toHaveBeenCalledWith(
      expect.objectContaining({ instanceId: 'demo', status: 'provisioning' })
    );
    expect(repository.persistPluginTenantLifecycleReconcileIntents).toHaveBeenCalledWith({
      instanceId: 'demo',
      lifecycles: kasselPluginSnapshot.pluginLifecycles,
      forcePluginIds: ['news'],
    });
  });

  it('requeues the latest failed automated create run without the original HTTP key', async () => {
    const failedInstance = {
      ...baseInstance,
      status: 'failed' as const,
      parentDomain: 'dialog.kassel.de',
      primaryHostname: 'demo.dialog.kassel.de',
    };
    const failedRun = {
      ...latestRun,
      status: 'failed' as const,
      stepKey: 'login',
      desiredSnapshot: {
        automationMode: 'kassel-traefik-file',
        assignedModules: ['news'],
        ...kasselPluginSnapshot,
      },
      errorCode: 'kassel_login_probe_failed',
      completedAt: '2026-01-01T00:10:00.000Z',
    };
    const retryProvisioningRun = vi.fn(async () => ({
      ...failedRun,
      status: 'requested' as const,
      stepKey: 'registry',
      errorCode: undefined,
      completedAt: undefined,
    }));
    const reconcileModuleActivationPolicies = vi.fn(async () => ({
      changedModuleIds: [],
      conflictModuleIds: [],
      unchangedModuleIds: ['news'],
    }));
    const repository = createRepository({
      getInstanceById: vi.fn(async () => failedInstance),
      listProvisioningRuns: vi.fn(async () => [failedRun]),
      retryProvisioningRun,
      reconcileModuleActivationPolicies,
      setInstanceStatus: vi.fn(async () => ({
        ...failedInstance,
        status: 'requested' as const,
      })),
    });

    await expect(
      createInstanceRegistryService(
        createDeps(repository, {
          pluginTenantLifecycleRegistry: new Map([
            [
              'news',
              {
                ...currentNewsLifecycle,
                contractRevision: 'news-2:contract',
              },
            ],
          ]),
          readPluginOidcClientRequirements: () => [
            {
              pluginId: 'news',
              clientId: 'news-client',
              audience: 'news',
              enabled: false,
              contractVersion: '1.0',
            },
          ],
          readModuleActivationPolicySnapshot: () => ({
            revision: 'catalog-1',
            modules: [
              {
                moduleId: 'news',
                activationPolicy: 'automatic',
                manifestVersion: 1,
                policyRevision: 'news-1',
              },
            ],
          }),
        })
      ).retryTenantProvisioning({
        instanceId: 'demo',
        actorId: 'admin-1',
        requestId: 'retry-1',
      })
    ).resolves.toEqual(
      expect.objectContaining({
        status: 'requested',
        latestProvisioningRun: expect.objectContaining({ stepKey: 'registry' }),
      })
    );
    expect(retryProvisioningRun).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'demo',
        idempotencyKey: 'idem-1',
        requestId: 'retry-1',
        keycloakReconcileRequired: true,
        desiredSnapshot: expect.objectContaining({
          pluginLifecycles: [
            expect.objectContaining({ pluginId: 'news', contractRevision: 'news-2:contract' }),
          ],
        }),
      })
    );
    expect(repository.persistPluginTenantLifecycleReconcileIntents).toHaveBeenCalledWith({
      instanceId: 'demo',
      lifecycles: [expect.objectContaining({ contractRevision: 'news-2:contract' })],
      forcePluginIds: ['news'],
    });
    expect(repository.syncAssignedModuleIam).toHaveBeenCalledWith(
      expect.objectContaining({ instanceId: 'demo' })
    );
    expect(reconcileModuleActivationPolicies).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'demo',
        actorId: 'admin-1',
      })
    );
    expect(repository.appendAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'admin-1',
        requestId: 'retry-1',
      })
    );
    expect(repository.syncProtectedSystemRolePermissions).toHaveBeenCalledBefore(
      repository.syncAssignedModuleIam as ReturnType<typeof vi.fn>
    );
    expect(repository.syncAssignedModuleIam).toHaveBeenCalledBefore(retryProvisioningRun);
  });

  it('requeues a failed automated tenant whose persisted plugin snapshot is explicitly empty', async () => {
    const failedInstance = {
      ...baseInstance,
      assignedModules: [],
      status: 'failed' as const,
      parentDomain: 'dialog.kassel.de',
      primaryHostname: 'demo.dialog.kassel.de',
    };
    const failedRun = {
      ...latestRun,
      status: 'failed' as const,
      stepKey: 'login',
      desiredSnapshot: {
        automationMode: 'kassel-traefik-file',
        assignedModules: [],
        pluginSnapshotVersion: '1.0',
        pluginLifecycles: [],
        pluginOidcClients: [],
      },
      errorCode: 'kassel_login_probe_failed',
      completedAt: '2026-01-01T00:10:00.000Z',
    };
    const retryProvisioningRun = vi.fn(async () => ({
      ...failedRun,
      status: 'requested' as const,
      stepKey: 'registry',
      errorCode: undefined,
      completedAt: undefined,
    }));
    const repository = createRepository({
      getInstanceById: vi.fn(async () => failedInstance),
      listAssignedModules: vi.fn(async () => []),
      listProvisioningRuns: vi.fn(async () => [failedRun]),
      retryProvisioningRun,
      setInstanceStatus: vi.fn(async () => ({ ...failedInstance, status: 'requested' as const })),
    });

    await expect(
      createInstanceRegistryService(
        createDeps(repository, {
          pluginTenantLifecycleRegistry: new Map(),
          readPluginOidcClientRequirements: () => [],
        })
      ).retryTenantProvisioning({
        instanceId: 'demo',
        actorId: 'admin-1',
        requestId: 'retry-empty',
      })
    ).resolves.toMatchObject({
      status: 'requested',
      latestProvisioningRun: expect.objectContaining({ stepKey: 'registry' }),
    });
    expect(retryProvisioningRun).toHaveBeenCalledWith(
      expect.objectContaining({
        desiredSnapshot: expect.objectContaining({
          pluginSnapshotVersion: '2.0',
          pluginLifecycles: [],
          pluginOidcClients: [],
          pluginActivationPolicies: [],
        }),
      })
    );
  });

  it('reserves a failed manual retry before IAM side effects and rejects the concurrent loser', async () => {
    const failedInstance = {
      ...baseInstance,
      status: 'failed' as const,
      parentDomain: 'dialog.kassel.de',
      primaryHostname: 'demo.dialog.kassel.de',
    };
    const failedRun = {
      ...latestRun,
      status: 'failed' as const,
      stepKey: 'login',
      desiredSnapshot: {
        automationMode: 'kassel-traefik-file',
        assignedModules: ['news'],
        ...kasselPluginSnapshot,
      },
      errorCode: 'kassel_login_probe_failed',
      completedAt: '2026-01-01T00:10:00.000Z',
    };
    let reservationTaken = false;
    let preparationStarted!: () => void;
    let continuePreparation!: () => void;
    const started = new Promise<void>((resolve) => {
      preparationStarted = resolve;
    });
    const continueWithPreparation = new Promise<void>((resolve) => {
      continuePreparation = resolve;
    });
    const syncProtectedSystemRolePermissions = vi.fn(async () => {
      preparationStarted();
      await continueWithPreparation;
    });
    const reconcileModuleActivationPolicies = vi.fn(async () => ({
      changedModuleIds: [],
      conflictModuleIds: [],
      unchangedModuleIds: ['news'],
    }));
    const reserveProvisioningRetryRun = vi.fn(async ({ leaseOwner }: { leaseOwner: string }) => {
      if (reservationTaken) return null;
      reservationTaken = true;
      return { ...failedRun, leaseOwner };
    });
    const retryProvisioningRun = vi.fn(async () => ({
      ...failedRun,
      status: 'requested' as const,
      stepKey: 'registry',
      errorCode: undefined,
      completedAt: undefined,
    }));
    const repository = createRepository({
      getInstanceById: vi.fn(async () => failedInstance),
      listProvisioningRuns: vi.fn(async () => [failedRun]),
      reserveProvisioningRetryRun,
      retryProvisioningRun,
      reconcileModuleActivationPolicies,
      syncProtectedSystemRolePermissions,
      setInstanceStatus: vi.fn(async () => ({ ...failedInstance, status: 'requested' as const })),
    });
    const service = createInstanceRegistryService(
      createDeps(repository, {
        readModuleActivationPolicySnapshot: () => ({
          revision: 'catalog-1',
          modules: [
            {
              moduleId: 'news',
              activationPolicy: 'automatic',
              manifestVersion: 1,
              policyRevision: 'news-1',
            },
          ],
        }),
      })
    );

    const winningRetry = service.retryTenantProvisioning({ instanceId: 'demo' });
    await started;

    await expect(service.retryTenantProvisioning({ instanceId: 'demo' })).rejects.toThrow(
      'provisioning_retry_conflict'
    );
    expect(reserveProvisioningRetryRun).toHaveBeenCalledTimes(2);
    expect(syncProtectedSystemRolePermissions).toHaveBeenCalledTimes(1);
    expect(reconcileModuleActivationPolicies).not.toHaveBeenCalled();

    continuePreparation();
    await expect(winningRetry).resolves.toMatchObject({ status: 'requested' });
    expect(reconcileModuleActivationPolicies).toHaveBeenCalledOnce();
    expect(repository.appendAuditEvent).toHaveBeenCalledOnce();
    expect(retryProvisioningRun).toHaveBeenCalledWith(
      expect.objectContaining({ leaseOwner: expect.stringMatching(/^retry:/) })
    );
  });

  it('releases the retry reservation when preparation fails', async () => {
    const failedInstance = {
      ...baseInstance,
      status: 'failed' as const,
      parentDomain: 'dialog.kassel.de',
    };
    const failedRun = {
      ...latestRun,
      status: 'failed' as const,
      desiredSnapshot: { automationMode: 'kassel-traefik-file' },
      errorCode: 'kassel_login_probe_failed',
    };
    const releaseProvisioningRetryReservation = vi.fn(async () => failedRun);
    const retryProvisioningRun = vi.fn();
    const repository = createRepository({
      getInstanceById: vi.fn(async () => failedInstance),
      listProvisioningRuns: vi.fn(async () => [failedRun]),
      reserveProvisioningRetryRun: vi.fn(async ({ leaseOwner }: { leaseOwner: string }) => ({
        ...failedRun,
        leaseOwner,
      })),
      releaseProvisioningRetryReservation,
      syncProtectedSystemRolePermissions: vi.fn(async () => {
        throw new Error('iam_preparation_failed');
      }),
      retryProvisioningRun,
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).retryTenantProvisioning({
        instanceId: 'demo',
      })
    ).rejects.toThrow('iam_preparation_failed');

    expect(releaseProvisioningRetryReservation).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'demo',
        idempotencyKey: 'idem-1',
        leaseOwner: expect.stringMatching(/^retry:/),
      })
    );
    expect(retryProvisioningRun).not.toHaveBeenCalled();
  });

  it('renews the retry reservation while IAM preparation is still running', async () => {
    vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00.000Z') });
    try {
      const failedInstance = { ...baseInstance, status: 'failed' as const };
      const failedRun = {
        ...latestRun,
        status: 'failed' as const,
        errorCode: 'kassel_login_probe_failed',
        desiredSnapshot: {
          automationMode: 'kassel-traefik-file',
          assignedModules: ['news'],
          ...kasselPluginSnapshot,
        },
      };
      const syncProtectedSystemRolePermissions = vi.fn(
        () => new Promise<void>((resolve) => setTimeout(resolve, 15_000))
      );
      const renewProvisioningRetryReservation = vi.fn(async ({ leaseOwner, leaseExpiresAt }) => ({
        ...failedRun,
        leaseOwner,
        leaseExpiresAt,
      }));
      const repository = createRepository({
        getInstanceById: vi.fn(async () => failedInstance),
        listProvisioningRuns: vi.fn(async () => [failedRun]),
        reserveProvisioningRetryRun: vi.fn(async ({ leaseOwner }: { leaseOwner: string }) => ({
          ...failedRun,
          leaseOwner,
        })),
        renewProvisioningRetryReservation,
        syncProtectedSystemRolePermissions,
        retryProvisioningRun: vi.fn(async () => ({
          ...failedRun,
          status: 'requested' as const,
          stepKey: 'registry',
        })),
        setInstanceStatus: vi.fn(async () => ({ ...failedInstance, status: 'requested' as const })),
      });
      const retry = createInstanceRegistryService(createDeps(repository)).retryTenantProvisioning({
        instanceId: 'demo',
      });

      await vi.advanceTimersByTimeAsync(15_000);
      await expect(retry).resolves.toMatchObject({ status: 'requested' });
      expect(renewProvisioningRetryReservation).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops retry preparation after losing its reservation heartbeat', async () => {
    vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00.000Z') });
    try {
      const failedInstance = { ...baseInstance, status: 'failed' as const };
      const failedRun = {
        ...latestRun,
        status: 'failed' as const,
        desiredSnapshot: { automationMode: 'kassel-traefik-file' },
        errorCode: 'kassel_login_probe_failed',
      };
      const syncProtectedSystemRolePermissions = vi.fn(
        () => new Promise<void>((resolve) => setTimeout(resolve, 15_000))
      );
      const reconcileModuleActivationPolicies = vi.fn(async () => ({
        changedModuleIds: [],
        conflictModuleIds: [],
        unchangedModuleIds: [],
      }));
      const retryProvisioningRun = vi.fn();
      const repository = createRepository({
        getInstanceById: vi.fn(async () => failedInstance),
        listProvisioningRuns: vi.fn(async () => [failedRun]),
        reserveProvisioningRetryRun: vi.fn(async ({ leaseOwner }: { leaseOwner: string }) => ({
          ...failedRun,
          leaseOwner,
        })),
        renewProvisioningRetryReservation: vi
          .fn()
          .mockResolvedValueOnce(failedRun)
          .mockResolvedValueOnce(null),
        syncProtectedSystemRolePermissions,
        reconcileModuleActivationPolicies,
        retryProvisioningRun,
      });
      const retry = createInstanceRegistryService(createDeps(repository)).retryTenantProvisioning({
        instanceId: 'demo',
      });
      const rejected = expect(retry).rejects.toThrow('provisioning_retry_conflict');

      await vi.advanceTimersByTimeAsync(15_000);
      await rejected;
      expect(reconcileModuleActivationPolicies).not.toHaveBeenCalled();
      expect(retryProvisioningRun).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not requeue when a current lifecycle reconcile intent is still active', async () => {
    const failedInstance = {
      ...baseInstance,
      status: 'failed' as const,
      parentDomain: 'dialog.kassel.de',
      primaryHostname: 'demo.dialog.kassel.de',
    };
    const failedRun = {
      ...latestRun,
      status: 'failed' as const,
      stepKey: 'module_readiness',
      desiredSnapshot: {
        automationMode: 'kassel-traefik-file',
        assignedModules: ['news'],
        ...kasselPluginSnapshot,
      },
      errorCode: 'kassel_login_probe_failed',
      completedAt: '2026-01-01T00:30:00.000Z',
    };
    const retryProvisioningRun = vi.fn();
    const repository = createRepository({
      getInstanceById: vi.fn(async () => failedInstance),
      listProvisioningRuns: vi.fn(async () => [failedRun]),
      persistPluginTenantLifecycleReconcileIntents: vi.fn(async () => []),
      retryProvisioningRun,
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).retryTenantProvisioning({
        instanceId: 'demo',
      })
    ).rejects.toThrow('provisioning_retry_conflict');

    expect(retryProvisioningRun).not.toHaveBeenCalled();
  });

  it('returns an already requeued automated run without creating another retry', async () => {
    const provisioningInstance = { ...baseInstance, status: 'provisioning' as const };
    const runningRun = {
      ...latestRun,
      status: 'provisioning' as const,
      stepKey: 'tls',
      desiredSnapshot: { automationMode: 'kassel-traefik-file' },
    };
    const retryProvisioningRun = vi.fn();
    const repository = createRepository({
      getInstanceById: vi.fn(async () => provisioningInstance),
      listProvisioningRuns: vi.fn(async () => [runningRun]),
      retryProvisioningRun,
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).retryTenantProvisioning({
        instanceId: 'demo',
      })
    ).resolves.toEqual(
      expect.objectContaining({
        latestProvisioningRun: expect.objectContaining({ stepKey: 'tls' }),
      })
    );
    expect(retryProvisioningRun).not.toHaveBeenCalled();
  });

  it('does not requeue an external or currently disabled automated create run', async () => {
    const failedInstance = { ...baseInstance, status: 'failed' as const };
    const failedRun = {
      ...latestRun,
      status: 'failed' as const,
      desiredSnapshot: { automationMode: 'external' },
      errorCode: 'tenant_provisioning_step_failed',
      completedAt: '2026-01-01T00:10:00.000Z',
    };
    const retryProvisioningRun = vi.fn();
    const setInstanceStatus = vi.fn();
    const repository = createRepository({
      getInstanceById: vi.fn(async () => failedInstance),
      listProvisioningRuns: vi.fn(async () => [failedRun]),
      retryProvisioningRun,
      setInstanceStatus,
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-1',
      })
    ).rejects.toThrow('provisioning_retry_mode_invalid');

    const kasselRun = {
      ...failedRun,
      desiredSnapshot: { automationMode: 'kassel-traefik-file' },
    };
    vi.mocked(repository.listProvisioningRuns).mockResolvedValueOnce([kasselRun]);
    await expect(
      createInstanceRegistryService(
        createDeps(repository, { isAutomatedTenantProvisioningEnabled: () => false })
      ).createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-1',
      })
    ).rejects.toThrow('provisioning_retry_mode_invalid');

    expect(retryProvisioningRun).not.toHaveBeenCalled();
    expect(setInstanceStatus).not.toHaveBeenCalled();
  });

  it('rejects a manual retry for an unclassified failure before reserving the run', async () => {
    const failedInstance = {
      ...baseInstance,
      status: 'failed' as const,
      parentDomain: 'dialog.kassel.de',
      primaryHostname: 'demo.dialog.kassel.de',
    };
    const failedRun = {
      ...latestRun,
      status: 'failed' as const,
      stepKey: 'keycloak',
      desiredSnapshot: { automationMode: 'kassel-traefik-file' },
      errorCode: 'unexpected_provider_failure',
    };
    const reserveProvisioningRetryRun = vi.fn();
    const repository = createRepository({
      getInstanceById: vi.fn(async () => failedInstance),
      listProvisioningRuns: vi.fn(async () => [failedRun]),
      reserveProvisioningRetryRun,
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).retryTenantProvisioning({
        instanceId: 'demo',
      })
    ).rejects.toThrow('provisioning_retry_not_safe');

    expect(reserveProvisioningRetryRun).not.toHaveBeenCalled();
  });

  it('does not revive an archived instance through an idempotent failed-create retry', async () => {
    const archivedInstance = { ...baseInstance, status: 'archived' as const };
    const failedRun = {
      ...latestRun,
      status: 'failed' as const,
      stepKey: 'login',
      errorCode: 'kassel_login_probe_failed',
      completedAt: '2026-01-01T00:10:00.000Z',
    };
    const retryProvisioningRun = vi.fn();
    const setInstanceStatus = vi.fn();
    const repository = createRepository({
      getInstanceById: vi.fn(async () => archivedInstance),
      listProvisioningRuns: vi.fn(async () => [failedRun]),
      retryProvisioningRun,
      setInstanceStatus,
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-1',
      })
    ).rejects.toThrow('provisioning_retry_instance_status_invalid');

    expect(retryProvisioningRun).not.toHaveBeenCalled();
    expect(setInstanceStatus).not.toHaveBeenCalled();
  });

  it('creates requested instances, protects secrets and invalidates the primary host', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => null),
    });
    const deps = createDeps(repository);
    const service = createInstanceRegistryService(deps);

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'Studio.Example.Org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        authClientSecret: ' auth-secret ',
        tenantAdminClient: {
          clientId: 'tenant-admin',
          secret: ' tenant-secret ',
        },
        tenantAdminBootstrap: {
          ...completeTenantAdminBootstrap,
        },
        idempotencyKey: 'idem-1',
        actorId: 'actor-1',
        requestId: 'request-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({
        instanceId: 'demo',
        primaryHostname: 'demo.studio.example.org',
      }),
    });

    expect(repository.createInstance).toHaveBeenCalledWith(
      expect.objectContaining({
        parentDomain: 'studio.example.org',
        primaryHostname: 'demo.studio.example.org',
        authClientSecretCiphertext: 'protected:iam.instances.auth_client_secret:demo:auth-secret',
        tenantAdminClient: {
          clientId: 'sva-studio-realm-admin',
          secretCiphertext: 'protected:iam.instances.tenant_admin_client_secret:demo:tenant-secret',
        },
      })
    );
    expect(repository.createProvisioningRun).toHaveBeenCalledWith(
      expect.objectContaining({ operation: 'create', status: 'requested' })
    );
    expect(deps.invalidateHost).toHaveBeenCalledWith('demo.studio.example.org');
  });

  it('does not advertise automated provisioning when the environment mode is external', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => null),
    });
    const service = createInstanceRegistryService(
      createDeps(repository, { isAutomatedTenantProvisioningEnabled: () => false })
    );

    const result = await service.createProvisioningRequest({
      ...completeCreateIdentity,
      instanceId: 'demo',
      displayName: 'Demo',
      parentDomain: 'dialog.kassel.de',
      realmMode: 'existing',
      authRealm: 'smartcity',
      authClientId: 'studio-client',
      idempotencyKey: 'idem-external',
    });

    expect(result.ok && result.instance.latestProvisioningRun).toBeUndefined();
    expect(repository.createProvisioningRun).toHaveBeenCalledWith(
      expect.objectContaining({
        desiredSnapshot: expect.objectContaining({ automationMode: 'external' }),
      })
    );
  });

  it('rejects retry when a snapshotted lifecycle plugin is no longer configured', async () => {
    const failedInstance = {
      ...baseInstance,
      status: 'failed' as const,
      parentDomain: 'dialog.kassel.de',
      primaryHostname: 'demo.dialog.kassel.de',
    };
    const failedRun = {
      ...latestRun,
      status: 'failed' as const,
      stepKey: 'module_readiness',
      desiredSnapshot: {
        automationMode: 'kassel-traefik-file',
        assignedModules: ['news'],
        ...kasselPluginSnapshot,
      },
      errorCode: 'kassel_login_probe_failed',
      completedAt: '2026-01-01T00:10:00.000Z',
    };
    const retryProvisioningRun = vi.fn();
    const repository = createRepository({
      getInstanceById: vi.fn(async () => failedInstance),
      listProvisioningRuns: vi.fn(async () => [failedRun]),
      retryProvisioningRun,
    });

    await expect(
      createInstanceRegistryService(
        createDeps(repository, { pluginTenantLifecycleRegistry: new Map() })
      ).retryTenantProvisioning({
        instanceId: 'demo',
        actorId: 'admin-1',
        requestId: 'retry-1',
      })
    ).rejects.toThrow('provisioning_retry_conflict');

    expect(retryProvisioningRun).not.toHaveBeenCalled();
  });

  it.each([
    ['no current source', undefined],
    ['a removed snapshotted client', () => []],
  ] as const)('rejects retry when OIDC contracts have %s', async (_reason, currentOidcReader) => {
    const failedInstance = {
      ...baseInstance,
      status: 'failed' as const,
      parentDomain: 'dialog.kassel.de',
      primaryHostname: 'demo.dialog.kassel.de',
    };
    const failedRun = {
      ...latestRun,
      status: 'failed' as const,
      stepKey: 'module_readiness',
      desiredSnapshot: {
        automationMode: 'kassel-traefik-file',
        assignedModules: ['news'],
        ...kasselPluginSnapshot,
        pluginOidcClients: [
          {
            pluginId: 'news',
            clientId: 'news-client',
            audience: 'news',
            enabled: false as const,
            contractVersion: '1.0' as const,
          },
        ],
      },
      errorCode: 'kassel_login_probe_failed',
      completedAt: '2026-01-01T00:10:00.000Z',
    };
    const retryProvisioningRun = vi.fn();
    const repository = createRepository({
      getInstanceById: vi.fn(async () => failedInstance),
      listProvisioningRuns: vi.fn(async () => [failedRun]),
      retryProvisioningRun,
    });

    await expect(
      createInstanceRegistryService(
        createDeps(repository, { readPluginOidcClientRequirements: currentOidcReader })
      ).retryTenantProvisioning({ instanceId: 'demo' })
    ).rejects.toThrow('provisioning_retry_conflict');

    expect(retryProvisioningRun).not.toHaveBeenCalled();
  });

  it('applies the server baseline before deriving and persisting a new-realm issuer', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => null),
    });
    const resolveProvisioningAuthIssuerUrl = vi.fn(
      () => 'https://auth.dialog.kassel.de/realms/new-tenant'
    );
    const service = createInstanceRegistryService(
      createDeps(repository, { resolveProvisioningAuthIssuerUrl })
    );

    await service.createProvisioningRequest({
      ...completeCreateIdentity,
      instanceId: 'new-tenant',
      displayName: 'Neuer Mandant',
      parentDomain: 'dialog.kassel.de',
      realmMode: 'new',
      authRealm: 'operator-realm',
      authClientId: 'operator-client',
      authIssuerUrl: 'https://auth.example.org/realms/old-realm',
      idempotencyKey: 'idem-kassel-1',
      tenantAdminClient: { clientId: 'operator-admin' },
    });

    expect(resolveProvisioningAuthIssuerUrl).toHaveBeenCalledWith({
      parentDomain: 'dialog.kassel.de',
      authRealm: 'new-tenant',
      authIssuerUrl: undefined,
    });
    expect(repository.createInstance).toHaveBeenCalledWith(
      expect.objectContaining({
        authRealm: 'new-tenant',
        authClientId: 'sva-studio-login',
        authIssuerUrl: 'https://auth.dialog.kassel.de/realms/new-tenant',
        tenantAdminClient: expect.objectContaining({ clientId: 'sva-studio-realm-admin' }),
      })
    );
    expect(repository.createProvisioningRun).toHaveBeenCalledWith(
      expect.objectContaining({
        payloadFingerprint: buildCreateInstancePayloadFingerprint({
          instanceId: 'new-tenant',
          displayName: 'Neuer Mandant',
          parentDomain: 'dialog.kassel.de',
          realmMode: 'new',
          authRealm: 'new-tenant',
          authClientId: 'sva-studio-login',
          authIssuerUrl: 'https://auth.dialog.kassel.de/realms/new-tenant',
          idempotencyKey: 'idem-kassel-1',
          tenantAdminClient: { clientId: 'sva-studio-realm-admin' },
          tenantAdminBootstrap: completeTenantAdminBootstrap,
        }),
      })
    );
  });

  it('rejects an invalid realm name derived during a new-realm create', async () => {
    const repository = createRepository();
    const resolveProvisioningAuthIssuerUrl = vi.fn();
    const service = createInstanceRegistryService(
      createDeps(repository, { resolveProvisioningAuthIssuerUrl })
    );

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'tenant+foo',
        displayName: 'Tenant',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'valid-realm',
        authClientId: 'operator-client',
        idempotencyKey: 'idem-invalid-realm',
      })
    ).rejects.toThrow('invalid_new_realm_instance_id');
    expect(resolveProvisioningAuthIssuerUrl).not.toHaveBeenCalled();
    expect(repository.getInstanceById).not.toHaveBeenCalled();
    expect(repository.createInstance).not.toHaveBeenCalled();
  });

  it('rejects a mixed-case instance id before any create-side effect', async () => {
    const repository = createRepository();
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'Labor',
        displayName: 'Labor',
        parentDomain: 'dialog.kassel.de',
        realmMode: 'existing',
        authRealm: 'labor',
        authClientId: 'sva-studio-login',
        idempotencyKey: 'idem-invalid-instance-id',
      })
    ).rejects.toThrow('invalid_instance_id');
    expect(repository.getInstanceById).not.toHaveBeenCalled();
    expect(repository.createInstance).not.toHaveBeenCalled();
  });

  it.each([
    [
      'registry_lookup',
      {
        getInstanceById: vi.fn(async () => {
          throw new Error('lookup secret');
        }),
      },
      undefined,
    ],
    [
      'registry_insert',
      {
        getInstanceById: vi.fn(async () => null),
        createInstance: vi.fn(async () => {
          throw new Error('insert secret');
        }),
      },
      undefined,
    ],
    [
      'provisioning_run_insert',
      {
        getInstanceById: vi.fn(async () => null),
        createProvisioningRun: vi.fn(async () => {
          throw new Error('run secret');
        }),
      },
      undefined,
    ],
    [
      'audit_event_insert',
      {
        getInstanceById: vi.fn(async () => null),
        appendAuditEvent: vi.fn(async () => {
          throw new Error('audit secret');
        }),
      },
      undefined,
    ],
    [
      'host_cache_invalidate',
      { getInstanceById: vi.fn(async () => null) },
      vi.fn(() => {
        throw new Error('cache secret');
      }),
    ],
  ] as const)('annotates create failures at %s', async (stepKey, overrides, invalidateHost) => {
    const repository = createRepository(overrides);
    const deps = createDeps(repository);
    if (invalidateHost) deps.invalidateHost = invalidateHost;
    const service = createInstanceRegistryService(deps);

    const result = service.createProvisioningRequest({
      ...completeCreateIdentity,
      instanceId: 'demo',
      displayName: 'Demo',
      parentDomain: 'studio.example.org',
      realmMode: 'new',
      authRealm: 'demo',
      authClientId: 'studio-client',
      idempotencyKey: 'idem-errors',
    });
    await expect(result).rejects.toMatchObject({ instanceRegistryStep: stepKey });
  });

  it('defaults the tenant admin client id on create when the form does not submit one', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => null),
    });
    const deps = createDeps(repository);
    const service = createInstanceRegistryService(deps);

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'existing',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({ instanceId: 'demo' }),
    });

    expect(repository.createInstance).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantAdminClient: {
          clientId: 'sva-studio-realm-admin',
          secretCiphertext: undefined,
        },
      })
    );
  });

  it.each([
    ['standard', false],
    ['kassel', true],
  ] as const)(
    'blocks activation for the %s profile when current readiness evidence is incomplete',
    async (_profile, automated) => {
      const repository = createRepository({
        getInstanceById: vi.fn(async () => ({ ...baseInstance, status: 'suspended' as const })),
        setInstanceStatus: vi.fn(async () => ({ ...baseInstance, status: 'active' as const })),
      });
      const deps = createDeps(repository, {
        isAutomatedTenantProvisioningEnabled: vi.fn(() => automated),
      });
      const service = createInstanceRegistryService(deps);

      await expect(
        service.changeStatus({
          instanceId: 'demo',
          nextStatus: 'active',
          idempotencyKey: 'idem-activate',
          actorId: 'actor-1',
          requestId: 'request-1',
        })
      ).rejects.toThrow('activation_readiness_blocked:');

      expect(repository.setInstanceStatus).not.toHaveBeenCalled();
      expect(repository.createProvisioningRun).not.toHaveBeenCalled();
    }
  );

  it.each(
    (
      [
        ['standard', false, ['news'], false, false, false, false, false, false],
        ['kassel', true, ['news'], false, false, false, false, false, false],
        ['moduleless', false, [], false, false, false, false, false, false],
        ['kassel-disabled-runtime', false, ['news'], true, false, false, false, false, false],
        ['live-keycloak-drift', false, ['news'], false, true, false, false, false, false],
        ['plugin-pending', false, ['news'], false, false, true, false, false, false],
        ['stale-tenant-iam', false, ['news'], false, false, false, true, false, false],
        ['keycloak-running', false, ['news'], false, true, false, false, true, false],
        ['keycloak-failed', false, ['news'], false, false, false, false, false, true],
      ] as const
    ).flatMap((scenario) =>
      (['validated', 'suspended'] as const).map(
        (initialStatus) => [initialStatus, ...scenario] as const
      )
    )
  )(
    'activates from %s for the %s profile only with current successful postflight and IAM evidence',
    async (
      initialStatus,
      profile,
      automated,
      assignedModules,
      hostReadinessMissing,
      liveKeycloakDrift,
      pluginPending,
      staleTenantIamEvidence,
      keycloakRunInProgress,
      keycloakRunFailed
    ) => {
      const activationCandidate = {
        ...baseInstance,
        status: initialStatus,
        assignedModules: [...assignedModules],
      };
      const inputFingerprint = buildKeycloakSnapshotInputFingerprint(activationCandidate, {
        authClientSecretCiphertext: 'auth-cipher',
        tenantAdminClientSecretCiphertext: 'tenant-admin-cipher',
      });
      const readyStatus = {
        realmExists: true,
        clientExists: true,
        tenantAdminClientExists: true,
        systemAdminRoleExists: true,
        tenantAdminExists: true,
        tenantAdminHasSystemAdmin: true,
        redirectUrisMatch: true,
        logoutUrisMatch: true,
        webOriginsMatch: true,
        pluginOidcClientsAligned: true,
        clientSecretConfigured: true,
        tenantClientSecretReadable: true,
        clientSecretAligned: true,
        tenantAdminClientSecretConfigured: true,
        tenantAdminClientSecretReadable: true,
        tenantAdminClientSecretAligned: true,
        runtimeSecretSource: 'tenant' as const,
        realmBaselineAligned: true,
        userProfileBaselineAligned: true,
        instanceIdMapperAligned: true,
        smtpPasswordConfigured: true,
      };
      const repository = createRepository({
        getInstanceById: vi.fn(async () => activationCandidate),
        listAssignedModules: vi.fn(async () => assignedModules),
        setInstanceStatus: vi.fn(async () => ({ ...baseInstance, status: 'active' as const })),
        listProvisioningRuns: vi.fn(async () => [
          {
            ...latestRun,
            status: hostReadinessMissing
              ? ('failed' as const)
              : keycloakRunFailed
                ? ('provisioning' as const)
                : ('validated' as const),
            stepKey: hostReadinessMissing ? 'ingress' : 'completed',
            completedAt:
              hostReadinessMissing || keycloakRunFailed ? undefined : '2026-01-01T00:05:00.000Z',
            desiredSnapshot: {
              automationMode: hostReadinessMissing ? 'kassel-traefik-file' : 'external',
            },
          },
        ]),
        listKeycloakProvisioningRuns: vi.fn(async () => [
          {
            id: 'keycloak-run-ready',
            instanceId: 'demo',
            intent: 'provision' as const,
            mode: 'new' as const,
            overallStatus: keycloakRunInProgress
              ? ('running' as const)
              : keycloakRunFailed
                ? ('failed' as const)
                : ('succeeded' as const),
            driftSummary: 'Kein Drift.',
            createdAt: '2026-01-01T00:01:00.000Z',
            updatedAt: '2026-01-01T00:02:00.000Z',
            steps: [
              {
                stepKey: 'status_snapshot',
                title: 'Postflight',
                status: 'done' as const,
                summary: 'Ready',
                details: {
                  policyVersion: 3,
                  inputFingerprint,
                  status: readyStatus,
                  preflight: {
                    overallStatus: 'ready',
                    checkedAt: '2026-01-01T00:02:00.000Z',
                    checks: [],
                  },
                  plan: {
                    contractVersion: '1.0',
                    fingerprint: 'a'.repeat(64),
                    mode: 'new',
                    overallStatus: 'ready',
                    generatedAt: '2026-01-01T00:02:00.000Z',
                    driftSummary: 'Kein Drift.',
                    steps: [],
                  },
                },
              },
            ],
          },
        ]),
        getLatestTenantIamAccessProbe: vi.fn(async () => ({
          status: 'ready' as const,
          summary: 'Zugriff bestätigt.',
          checkedAt: staleTenantIamEvidence
            ? '2026-01-01T00:01:00.000Z'
            : '2026-01-01T00:02:00.000Z',
        })),
        getRoleReconcileSummary: vi.fn(async () => ({
          status: 'ready' as const,
          summary: 'Rollen abgeglichen.',
          checkedAt: staleTenantIamEvidence
            ? '2026-01-01T00:01:00.000Z'
            : '2026-01-01T00:02:00.000Z',
        })),
      });
      const deps = createDeps(repository, {
        isAutomatedTenantProvisioningEnabled: vi.fn(() => automated),
        getKeycloakStatus: vi.fn(async () => ({
          ...readyStatus,
          clientExists: liveKeycloakDrift ? false : readyStatus.clientExists,
        })),
        planKeycloakProvisioning: liveKeycloakDrift
          ? vi.fn(async () => ({
              contractVersion: '1.0' as const,
              fingerprint: 'b'.repeat(64),
              mode: 'new' as const,
              overallStatus: 'ready' as const,
              generatedAt: '2026-01-01T00:03:00.000Z',
              driftSummary: 'Der Tenant-Client ist nicht aktuell.',
              steps: [
                {
                  stepKey: 'client',
                  action: 'update' as const,
                  status: 'ready' as const,
                  details: {},
                },
              ],
            }))
          : undefined,
        readProvisioningModuleReadiness: vi.fn(async () => ({
          status: pluginPending ? ('pending' as const) : ('ready' as const),
          evidence: {},
        })),
      });
      const service = createInstanceRegistryService(deps);

      if (profile === 'moduleless') {
        await expect(service.getInstanceDetail('demo')).resolves.toEqual(
          expect.objectContaining({
            moduleIamStatus: expect.objectContaining({
              overall: expect.objectContaining({ status: 'unknown' }),
            }),
            provisioningReadiness: expect.objectContaining({
              nextAction: { action: 'instance.status.activate', retryClass: 'never' },
            }),
          })
        );
      }

      if (pluginPending) {
        await expect(service.getInstanceDetail('demo')).resolves.toEqual(
          expect.objectContaining({
            provisioningReadiness: expect.objectContaining({
              nextAction: { action: 'instance.readiness.refresh', retryClass: 'safe' },
            }),
          })
        );
      }

      if (staleTenantIamEvidence) {
        await expect(service.getInstanceDetail('demo')).resolves.toEqual(
          expect.objectContaining({
            tenantIamStatus: expect.objectContaining({
              access: expect.objectContaining({ status: 'unknown' }),
              reconcile: expect.objectContaining({ status: 'unknown' }),
            }),
            provisioningReadiness: expect.objectContaining({
              nextAction: { action: 'instance.tenant-iam.probe', retryClass: 'safe' },
            }),
          })
        );
        await expect(
          service.changeStatus({
            instanceId: 'demo',
            nextStatus: 'active',
            idempotencyKey: `idem-activate-ready-${profile}`,
            actorId: 'actor-1',
            requestId: 'request-ready',
          })
        ).rejects.toThrow('activation_readiness_blocked:tenant_iam_not_ready');
        expect(repository.setInstanceStatus).not.toHaveBeenCalled();
        return;
      }

      if (keycloakRunInProgress) {
        await expect(service.getInstanceDetail('demo')).resolves.toEqual(
          expect.objectContaining({
            provisioningReadiness: expect.objectContaining({
              nextAction: { action: 'instance.readiness.refresh', retryClass: 'safe' },
            }),
          })
        );
        return;
      }

      if (keycloakRunFailed) {
        await expect(service.getInstanceDetail('demo')).resolves.toEqual(
          expect.objectContaining({
            provisioningReadiness: expect.objectContaining({
              state: 'provisioning_blocked',
              nextAction: { action: 'instance.keycloak.execute', retryClass: 'conditional' },
            }),
          })
        );
        return;
      }

      if (hostReadinessMissing) {
        await expect(
          service.changeStatus({
            instanceId: 'demo',
            nextStatus: 'active',
            idempotencyKey: `idem-activate-ready-${profile}`,
            actorId: 'actor-1',
            requestId: 'request-ready',
          })
        ).rejects.toThrow('activation_readiness_blocked:host_readiness_missing');
        expect(repository.setInstanceStatus).not.toHaveBeenCalled();
        return;
      }

      if (liveKeycloakDrift) {
        await expect(service.getInstanceDetail('demo')).resolves.toEqual(
          expect.objectContaining({
            provisioningReadiness: expect.objectContaining({
              nextAction: { action: 'instance.keycloak.execute', retryClass: 'conditional' },
            }),
          })
        );
        await expect(
          service.changeStatus({
            instanceId: 'demo',
            nextStatus: 'active',
            idempotencyKey: `idem-activate-ready-${profile}`,
            actorId: 'actor-1',
            requestId: 'request-ready',
          })
        ).rejects.toThrow('activation_readiness_blocked:keycloak_live_postflight_not_ready');
        expect(repository.setInstanceStatus).not.toHaveBeenCalled();
        return;
      }

      if (pluginPending) {
        await expect(
          service.changeStatus({
            instanceId: 'demo',
            nextStatus: 'active',
            idempotencyKey: `idem-activate-ready-${profile}`,
            actorId: 'actor-1',
            requestId: 'request-ready',
          })
        ).rejects.toThrow('activation_readiness_blocked:plugin_readiness_not_ready');
        expect(repository.setInstanceStatus).not.toHaveBeenCalled();
        return;
      }

      await expect(
        service.changeStatus({
          instanceId: 'demo',
          nextStatus: 'active',
          idempotencyKey: `idem-activate-ready-${profile}`,
          actorId: 'actor-1',
          requestId: 'request-ready',
        })
      ).resolves.toEqual({
        ok: true,
        instance: expect.objectContaining({ status: 'active' }),
      });

      expect(repository.createProvisioningRun).toHaveBeenCalledWith(
        expect.objectContaining({ operation: 'activate', status: 'active' })
      );
      expect(repository.appendAuditEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'instance_activated',
          details: { previousStatus: initialStatus, nextStatus: 'active' },
        })
      );
      expect(deps.invalidateHost).toHaveBeenCalledWith('demo.studio.example.org');
    }
  );

  it('returns status errors for missing or invalid transitions', async () => {
    await expect(
      createInstanceRegistryService(
        createDeps(createRepository({ getInstanceById: vi.fn(async () => null) }))
      ).changeStatus({
        instanceId: 'missing',
        nextStatus: 'active',
        idempotencyKey: 'idem-1',
      })
    ).resolves.toEqual({ ok: false, reason: 'not_found' });

    await expect(
      createInstanceRegistryService(
        createDeps(
          createRepository({
            getInstanceById: vi.fn(async () => ({ ...baseInstance, status: 'active' as const })),
          })
        )
      ).changeStatus({
        instanceId: 'demo',
        nextStatus: 'active',
        idempotencyKey: 'idem-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({ status: 'active' }),
    });

    await expect(
      createInstanceRegistryService(
        createDeps(
          createRepository({
            getInstanceById: vi.fn(async () => ({ ...baseInstance, status: 'archived' as const })),
          })
        )
      ).changeStatus({
        instanceId: 'demo',
        nextStatus: 'active',
        idempotencyKey: 'idem-1',
      })
    ).resolves.toEqual({ ok: false, reason: 'invalid_transition', currentStatus: 'archived' });
  });

  it('preserves a registered hostname that differs from the immutable tenant id', async () => {
    const existing = {
      ...baseInstance,
      instanceId: 'tenant-kassel',
      parentDomain: 'dialog.kassel.de',
      primaryHostname: 'smartcity.dialog.kassel.de',
    };
    const repository = createRepository({
      getInstanceById: vi.fn(async () => existing),
      updateInstance: vi.fn(async () => existing),
    });
    await createInstanceRegistryService(createDeps(repository)).updateInstance({
      instanceId: 'tenant-kassel',
      displayName: 'Kassel',
      parentDomain: 'Dialog.Kassel.de',
      realmMode: 'existing',
      authRealm: 'sva-studio',
      authClientId: 'tenant-client',
    });
    expect(repository.updateInstance).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'tenant-kassel',
        primaryHostname: 'smartcity.dialog.kassel.de',
      })
    );
  });

  it('blocks configuration changes while automated tenant provisioning is active', async () => {
    const repository = createRepository({
      listProvisioningRuns: vi.fn(async () => [
        {
          ...latestRun,
          desiredSnapshot: { automationMode: 'kassel-traefik-file' },
        },
      ]),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.updateInstance({
        instanceId: 'demo',
        displayName: 'Changed during provisioning',
        parentDomain: baseInstance.parentDomain,
        realmMode: baseInstance.realmMode,
        authRealm: baseInstance.authRealm,
        authClientId: baseInstance.authClientId,
      })
    ).rejects.toThrow('instance_configuration_change_blocked');
    expect(repository.updateInstance).not.toHaveBeenCalled();
  });

  it('blocks configuration changes while a failed automated run is reserved for retry preparation', async () => {
    const repository = createRepository({
      listProvisioningRuns: vi.fn(async () => [
        {
          ...latestRun,
          status: 'failed' as const,
          desiredSnapshot: { automationMode: 'kassel-traefik-file' },
          leaseOwner: 'retry:reservation-1',
          leaseExpiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      ]),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.updateInstance({
        instanceId: 'demo',
        displayName: 'Changed during retry preparation',
        parentDomain: baseInstance.parentDomain,
        realmMode: baseInstance.realmMode,
        authRealm: baseInstance.authRealm,
        authClientId: baseInstance.authClientId,
      })
    ).rejects.toThrow('instance_configuration_change_blocked');
    expect(repository.updateInstance).not.toHaveBeenCalled();
  });

  it('applies the environment issuer policy to instance updates', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => baseInstance),
      updateInstance: vi.fn(async () => baseInstance),
    });
    const resolveProvisioningAuthIssuerUrl = vi.fn(
      () => 'https://auth.dialog.kassel.de/realms/smartcity'
    );
    const service = createInstanceRegistryService(
      createDeps(repository, { resolveProvisioningAuthIssuerUrl })
    );

    await service.updateInstance({
      instanceId: 'demo',
      displayName: 'Kassel',
      parentDomain: 'Dialog.Kassel.de',
      realmMode: 'existing',
      authRealm: 'smartcity',
      authClientId: 'studio-client',
    });

    expect(resolveProvisioningAuthIssuerUrl).toHaveBeenCalledWith({
      parentDomain: 'dialog.kassel.de',
      authRealm: 'smartcity',
      authIssuerUrl: undefined,
    });
    expect(repository.updateInstance).toHaveBeenCalledWith(
      expect.objectContaining({
        authIssuerUrl: 'https://auth.dialog.kassel.de/realms/smartcity',
      })
    );
  });

  it('normalizes updates entering new realm mode to the server baseline', async () => {
    const existing = { ...baseInstance, realmMode: 'existing' as const };
    const repository = createRepository({
      getInstanceById: vi.fn(async () => existing),
      updateInstance: vi.fn(async () => baseInstance),
    });
    const resolveProvisioningAuthIssuerUrl = vi.fn(() => 'https://auth.example.org/realms/demo');
    const service = createInstanceRegistryService(
      createDeps(repository, { resolveProvisioningAuthIssuerUrl })
    );

    await service.updateInstance({
      instanceId: 'demo',
      displayName: 'Demo',
      parentDomain: 'studio.example.org',
      realmMode: 'new',
      authRealm: 'custom-realm',
      authClientId: 'custom-login',
      authIssuerUrl: 'https://auth.example.org/realms/old-realm',
      tenantAdminClient: { clientId: 'custom-admin' },
    });

    expect(resolveProvisioningAuthIssuerUrl).toHaveBeenCalledWith({
      parentDomain: 'studio.example.org',
      authRealm: 'demo',
      authIssuerUrl: undefined,
    });
    expect(repository.updateInstance).toHaveBeenCalledWith(
      expect.objectContaining({
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'sva-studio-login',
        tenantAdminClient: expect.objectContaining({ clientId: 'sva-studio-realm-admin' }),
        keepExistingAuthClientSecret: false,
        keepExistingTenantAdminClientSecret: false,
      })
    );
  });

  it('rejects an invalid realm name derived during a mode update', async () => {
    const repository = createRepository();
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.updateInstance({
        instanceId: 'tenant+foo',
        displayName: 'Demo',
        parentDomain: 'studio.example.org',
        realmMode: 'new',
        authRealm: 'valid-realm',
        authClientId: 'sva-studio-login',
      })
    ).rejects.toThrow('invalid_new_realm_instance_id');
    expect(repository.getInstanceById).not.toHaveBeenCalled();
    expect(repository.updateInstance).not.toHaveBeenCalled();
  });

  it('rejects a mixed-case instance id before any update-side effect', async () => {
    const repository = createRepository();
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.updateInstance({
        instanceId: 'Labor',
        displayName: 'Labor',
        parentDomain: 'dialog.kassel.de',
        realmMode: 'existing',
        authRealm: 'labor',
        authClientId: 'sva-studio-login',
      })
    ).rejects.toThrow('invalid_instance_id');
    expect(repository.getInstanceById).not.toHaveBeenCalled();
    expect(repository.updateInstance).not.toHaveBeenCalled();
  });

  it('updates instances and returns detail projections', async () => {
    const updated = {
      ...baseInstance,
      displayName: 'Updated',
      parentDomain: 'example.org',
      primaryHostname: 'demo.example.org',
    };
    const repository = createRepository({
      getInstanceById: vi.fn().mockResolvedValueOnce(baseInstance).mockResolvedValue(updated),
      updateInstance: vi.fn(async () => updated),
    });
    const deps = createDeps(repository);
    const service = createInstanceRegistryService(deps);

    await expect(
      service.updateInstance({
        instanceId: 'demo',
        displayName: 'Updated',
        parentDomain: 'Example.Org',
        realmMode: 'existing',
        authRealm: 'demo',
        authClientId: 'studio-client',
        tenantAdminClient: {
          clientId: 'tenant-admin',
        },
        actorId: 'actor-1',
        requestId: 'request-1',
      })
    ).resolves.toEqual(
      expect.objectContaining({
        instanceId: 'demo',
        displayName: 'Updated',
        hostnames: [
          { hostname: 'demo.example.org', isPrimary: true, createdAt: baseInstance.createdAt },
        ],
      })
    );

    expect(repository.updateInstance).toHaveBeenCalledWith(
      expect.objectContaining({
        parentDomain: 'example.org',
        primaryHostname: 'demo.example.org',
        keepExistingAuthClientSecret: true,
        keepExistingTenantAdminClientSecret: true,
        tenantAdminBootstrap: baseInstance.tenantAdminBootstrap,
      })
    );
    expect(deps.invalidateHost).toHaveBeenCalledWith('demo.studio.example.org');
    expect(deps.invalidateHost).toHaveBeenCalledWith('demo.example.org');
  });

  it('persists a revision-bound account invitation template without a Keycloak write', async () => {
    const custom = {
      subject: 'Willkommen bei {{tenantName}}',
      body: 'Bitte jetzt {{passwordSetupLink}} verwenden.',
      passwordSetupLinkLabel: 'Passwort setzen',
      tenantHomepageLinkLabel: 'Zur Startseite',
    } as const;
    const current = { ...baseInstance, accountInvitationTemplate: { ...custom, revision: 3 } };
    const persisted = { ...baseInstance, accountInvitationTemplate: { ...custom, revision: 4 } };
    const repository = createRepository({
      getInstanceById: vi.fn().mockResolvedValueOnce(current).mockResolvedValue(persisted),
      updateInstance: vi.fn(async () => current),
      updateAccountInvitationTemplate: vi.fn(async () => persisted),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.updateInstance({
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: baseInstance.parentDomain,
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'sva-studio-login',
        accountInvitationTemplate: custom,
        accountInvitationTemplateRevision: 3,
      })
    ).resolves.toMatchObject({
      accountInvitationTemplate: { revision: 4 },
      accountInvitationTemplateSource: 'instance',
    });

    expect(repository.updateAccountInvitationTemplate).toHaveBeenCalledWith(
      expect.objectContaining({ expectedRevision: 3, template: { ...custom, revision: 4 } })
    );
  });

  it('rejects a stale invitation reset before persistence', async () => {
    const existing = {
      ...baseInstance,
      accountInvitationTemplate: {
        revision: 4,
        subject: 'Willkommen bei {{tenantName}}',
        body: 'Bitte jetzt {{passwordSetupLink}} verwenden.',
        passwordSetupLinkLabel: 'Passwort setzen',
        tenantHomepageLinkLabel: 'Zur Startseite',
      },
    };
    const repository = createRepository({ getInstanceById: vi.fn(async () => existing) });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.updateInstance({
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: baseInstance.parentDomain,
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'sva-studio-login',
        accountInvitationTemplate: null,
        accountInvitationTemplateRevision: 3,
      })
    ).rejects.toThrow('account_invitation_template_revision_conflict');

    expect(repository.updateInstance).not.toHaveBeenCalled();
    expect(repository.updateAccountInvitationTemplate).not.toHaveBeenCalled();
  });

  it('returns null when updating a missing instance', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => null),
      updateInstance: vi.fn(async () => baseInstance),
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).updateInstance({
        instanceId: 'missing',
        displayName: 'Missing',
        parentDomain: 'example.org',
        realmMode: 'new',
        authRealm: 'missing',
        authClientId: 'studio-client',
      })
    ).resolves.toBeNull();
    expect(repository.updateInstance).not.toHaveBeenCalled();
  });

  it('builds tenant IAM status into instance detail projections from repository evidence', async () => {
    const repository = createRepository({
      listAuditEvents: vi.fn(async () => []),
      listKeycloakProvisioningRuns: vi.fn(async () => []),
      getLatestTenantIamAccessProbe: vi.fn(async () => ({
        checkedAt: '2026-04-29T10:01:00.000Z',
        status: 'blocked',
        summary: 'Tenant-Admin-Client darf Rollen nicht lesen.',
        errorCode: 'IDP_FORBIDDEN',
        requestId: 'req-probe-1',
      })),
      getRoleReconcileSummary: vi.fn(async () => ({
        checkedAt: '2026-04-29T10:00:00.000Z',
        status: 'degraded',
        summary: 'Ein Rollenabgleich ist mit Drift beendet worden.',
        errorCode: 'IDP_CONFLICT',
        requestId: 'req-reconcile-1',
      })),
    });
    const deps = createDeps(repository);
    const service = createInstanceRegistryService({
      ...deps,
      getKeycloakStatus: vi.fn(async () => ({
        realmExists: true,
        clientExists: true,
        tenantAdminClientExists: true,
        tenantAdminExists: true,
        tenantAdminHasSystemAdmin: true,
        redirectUrisMatch: true,
        logoutUrisMatch: true,
        webOriginsMatch: true,
        clientSecretConfigured: true,
        tenantClientSecretReadable: true,
        clientSecretAligned: true,
        tenantAdminClientSecretConfigured: true,
        tenantAdminClientSecretReadable: true,
        tenantAdminClientSecretAligned: true,
        runtimeSecretSource: 'tenant',
      })),
    });

    await expect(service.getInstanceDetail('demo')).resolves.toEqual(
      expect.objectContaining({
        assignedModules: ['news'],
        moduleIamStatus: expect.objectContaining({
          overall: expect.objectContaining({ status: 'ready' }),
          modules: [
            expect.objectContaining({
              moduleId: 'news',
              status: 'ready',
            }),
          ],
        }),
        tenantIamStatus: expect.objectContaining({
          access: expect.objectContaining({
            status: 'blocked',
            requestId: 'req-probe-1',
          }),
          reconcile: expect.objectContaining({
            status: 'degraded',
            requestId: 'req-reconcile-1',
          }),
          overall: expect.objectContaining({
            status: 'blocked',
            requestId: 'req-probe-1',
          }),
        }),
        provisioningReadiness: expect.objectContaining({
          state: 'provisioning_blocked',
        }),
      })
    );
  });

  it('projects diagnosis for a non-retryable failed create run', async () => {
    const repository = createRepository({
      listProvisioningRuns: vi.fn(async () => [
        {
          ...latestRun,
          status: 'failed' as const,
          errorCode: 'unknown_terminal_failure',
          desiredSnapshot: {
            ...latestRun.desiredSnapshot,
            automationMode: 'kassel-traefik-file' as const,
          },
        },
      ]),
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).getInstanceDetail('demo')
    ).resolves.toEqual(
      expect.objectContaining({
        provisioningReadiness: expect.objectContaining({
          state: 'provisioning_blocked',
          nextAction: { action: 'instance.diagnose', retryClass: 'never' },
        }),
      })
    );
  });

  it('projects diagnosis when a safe automated retry is unavailable in the current mode', async () => {
    const repository = createRepository({
      listProvisioningRuns: vi.fn(async () => [
        {
          ...latestRun,
          status: 'failed' as const,
          errorCode: 'tenant_iam_unavailable',
          desiredSnapshot: {
            ...latestRun.desiredSnapshot,
            automationMode: 'kassel-traefik-file' as const,
          },
        },
      ]),
    });

    await expect(
      createInstanceRegistryService(
        createDeps(repository, { isAutomatedTenantProvisioningEnabled: () => false })
      ).getInstanceDetail('demo')
    ).resolves.toEqual(
      expect.objectContaining({
        provisioningReadiness: expect.objectContaining({
          state: 'provisioning_blocked',
          nextAction: { action: 'instance.diagnose', retryClass: 'never' },
        }),
      })
    );
  });

  it('keeps Waste settings outside the generic instance detail response', async () => {
    const repository = createRepository({
      listAuditEvents: vi.fn(async () => []),
      listKeycloakProvisioningRuns: vi.fn(async () => []),
    });
    const detail = await createInstanceRegistryService(createDeps(repository)).getInstanceDetail('demo');

    expect(detail).not.toHaveProperty('wasteManagementSettings');
  });

  it('probes tenant IAM access, persists audit evidence and returns the updated status', async () => {
    const repository = createRepository({
      appendAuditEvent: vi.fn(async () => undefined),
      getLatestTenantIamAccessProbe: vi.fn(async () => null),
      getRoleReconcileSummary: vi.fn(async () => null),
    });
    const deps = createDeps(repository);
    const service = createInstanceRegistryService({
      ...deps,
      probeTenantIamAccess: vi.fn(async () => ({
        status: 'ready',
        summary: 'Tenant-Admin-Client kann Realm-Rollen lesen.',
        checkedAt: '2026-04-29T10:15:00.000Z',
        source: 'access_probe',
        requestId: 'req-probe-1',
      })),
    });

    await expect(
      service.probeTenantIamAccess({
        instanceId: 'demo',
        actorId: 'actor-1',
        requestId: 'req-probe-1',
      })
    ).resolves.toEqual(
      expect.objectContaining({
        access: expect.objectContaining({
          status: 'ready',
          requestId: 'req-probe-1',
        }),
        overall: expect.objectContaining({
          status: 'degraded',
        }),
      })
    );

    expect(repository.appendAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'demo',
        eventType: 'tenant_iam_access_probed',
        actorId: 'actor-1',
        requestId: 'req-probe-1',
        details: expect.objectContaining({
          status: 'ready',
          summary: 'Tenant-Admin-Client kann Realm-Rollen lesen.',
          requestId: 'req-probe-1',
        }),
      })
    );
  });

  it('assigns a module, syncs IAM baseline and returns the refreshed detail', async () => {
    const repository = createRepository({
      assignModule: vi.fn(async () => true),
      listAssignedModules: vi.fn(async () => ['categories', 'events', 'news']),
      getInstanceById: vi
        .fn()
        .mockResolvedValueOnce(baseInstance)
        .mockResolvedValueOnce({
          ...baseInstance,
          assignedModules: ['categories', 'events', 'news'],
        }),
    });
    const service = createInstanceRegistryService(
      createDeps(repository, {
        pluginTenantLifecycleRegistry: new Map([
          ['events', { pluginId: 'events', contractRevision: 'events-1:1' }],
        ]),
      })
    );

    await expect(
      service.assignModule({
        instanceId: 'demo',
        moduleId: 'events',
        idempotencyKey: 'idem-module-1',
        actorId: 'actor-1',
        requestId: 'req-module-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({
        assignedModules: ['categories', 'events', 'news'],
      }),
    });

    expect(repository.assignModule).toHaveBeenCalledWith('demo', 'events', 'events-1:1');
    expect(repository.syncAssignedModuleIam).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'demo',
        managedModuleIds: expect.arrayContaining([
          'categories',
          'news',
          'events',
          'waste-management',
        ]),
        contracts: expect.arrayContaining([
          expect.objectContaining({ moduleId: 'categories' }),
          expect.objectContaining({ moduleId: 'news' }),
          expect.objectContaining({ moduleId: 'events' }),
        ]),
      })
    );
    expect(repository.persistPluginTenantLifecycleReconcileIntents).toHaveBeenCalledWith({
      instanceId: 'demo',
      lifecycles: [{ pluginId: 'events', contractRevision: 'events-1:1' }],
      forcePluginIds: [],
    });
    expect(repository.appendAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'instance_module_assigned',
        details: expect.objectContaining({
          moduleId: 'events',
          outcome: 'assigned',
        }),
      })
    );
  });

  it('returns a conflict when the primary module assignment loses a concurrent race', async () => {
    const repository = createRepository({ assignModule: vi.fn(async () => false) });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.assignModule({
        instanceId: 'demo',
        moduleId: 'waste-management',
        idempotencyKey: 'module-primary-assignment-race',
      })
    ).resolves.toEqual({ ok: false, reason: 'conflict' });

    expect(repository.syncAssignedModuleIam).not.toHaveBeenCalled();
    expect(repository.appendAuditEvent).not.toHaveBeenCalled();
  });

  it('allows assignment when the required tenant module is automatically active', async () => {
    const repository = createRepository({
      getModuleActivationPolicy: vi.fn(async (_instanceId: string, moduleId: string) =>
        moduleId === 'categories'
          ? {
              activationPolicy: 'automatic' as const,
              activationOrigin: 'manifest' as const,
              effectiveActive: true,
              manualOverride: null,
              reconcileId: null,
              reconciledAt: null,
              stateRevision: 1,
              updatedBy: null,
            }
          : null
      ),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.assignModule({
        instanceId: 'demo',
        moduleId: 'events',
        idempotencyKey: 'automatically-active-required-module',
      })
    ).resolves.toMatchObject({ ok: true });

    expect(repository.assignModule).toHaveBeenCalledWith('demo', 'events');
  });

  it('rolls back the primary assignment when a required module loses a concurrent race', async () => {
    const repository = createRepository({
      assignModule: vi.fn(async (_instanceId: string, moduleId: string) => moduleId === 'events'),
      listAssignedModules: vi
        .fn()
        .mockResolvedValueOnce(['news'])
        .mockResolvedValueOnce(['events', 'news']),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.assignModule({
        instanceId: 'demo',
        moduleId: 'events',
        idempotencyKey: 'module-required-assignment-race',
      })
    ).rejects.toThrow('plugin_activation_state_conflict:categories');

    expect(repository.restoreModuleActivation).toHaveBeenCalledWith(
      'demo',
      'events',
      expect.objectContaining({ activationPolicy: 'optional', effectiveActive: true })
    );
    expect(repository.syncAssignedModuleIam).not.toHaveBeenCalled();
  });

  it('rejects a missing declared tenant module requirement before assigning or syncing IAM', async () => {
    const repository = createRepository();
    const deps = createDeps(repository);
    const moduleIamRegistry = new Map(deps.moduleIamRegistry);
    moduleIamRegistry.set('events', {
      ...moduleIamRegistry.get('events')!,
      requiredTenantModuleIds: ['unavailable-module'],
    });
    const service = createInstanceRegistryService({ ...deps, moduleIamRegistry });

    await expect(
      service.assignModule({
        instanceId: 'demo',
        moduleId: 'events',
        idempotencyKey: 'missing-req',
      })
    ).resolves.toEqual({ ok: false, reason: 'unknown_module' });

    expect(repository.assignModule).not.toHaveBeenCalled();
    expect(repository.syncAssignedModuleIam).not.toHaveBeenCalled();
    expect(repository.appendAuditEvent).not.toHaveBeenCalled();
  });

  it('rejects bootstrap when a required module is absent from the registry', async () => {
    const repository = createRepository();
    const deps = createDeps(repository);
    const moduleIamRegistry = new Map(deps.moduleIamRegistry);
    moduleIamRegistry.set('events', {
      ...moduleIamRegistry.get('events')!,
      requiredTenantModuleIds: ['unavailable-module'],
    });
    const service = createInstanceRegistryService({ ...deps, moduleIamRegistry });

    await expect(
      service.bootstrapAdminStructure({
        instanceId: 'demo',
        moduleIds: ['events'],
        idempotencyKey: 'bootstrap-unavailable-required-module',
      })
    ).resolves.toEqual({ ok: false, reason: 'unknown_module' });

    expect(repository.assignModule).not.toHaveBeenCalled();
    expect(repository.syncAssignedModuleIam).not.toHaveBeenCalled();
  });

  it.each([
    {
      label: 'a disabled manual override',
      policy: {
        activationPolicy: 'optional' as const,
        effectiveActive: true,
        manualOverride: 'disabled' as const,
      },
    },
    {
      label: 'a required module policy',
      policy: {
        activationPolicy: 'required' as const,
        effectiveActive: true,
        manualOverride: null,
      },
    },
    {
      label: 'an inactive automatic module',
      policy: {
        activationPolicy: 'automatic' as const,
        effectiveActive: false,
        manualOverride: null,
      },
    },
  ])(
    'rejects assignment when the required tenant module is unavailable due to $label',
    async ({ policy }) => {
      const repository = createRepository({
        getModuleActivationPolicy: vi.fn(async () => ({
          ...policy,
          activationOrigin: 'manual' as const,
          reconcileId: null,
          reconciledAt: null,
          stateRevision: 1,
          updatedBy: null,
        })),
      });
      const service = createInstanceRegistryService(createDeps(repository));

      await expect(
        service.assignModule({
          instanceId: 'demo',
          moduleId: 'events',
          idempotencyKey: `unavailable-required-module-${policy.activationPolicy}`,
        })
      ).resolves.toEqual({ ok: false, reason: 'conflict' });

      expect(repository.assignModule).not.toHaveBeenCalled();
      expect(repository.syncAssignedModuleIam).not.toHaveBeenCalled();
      expect(repository.appendAuditEvent).not.toHaveBeenCalled();
    }
  );

  it('uses the activation policy snapshot when persisted policy is missing', async () => {
    const repository = createRepository({
      getModuleActivationPolicy: vi.fn(async () => null),
    });
    const service = createInstanceRegistryService(
      createDeps(repository, {
        readModuleActivationPolicySnapshot: () => ({
          revision: 'policy-1',
          modules: [
            {
              moduleId: 'categories',
              activationPolicy: 'required',
              manifestVersion: 1,
              policyRevision: 'categories-1',
            },
          ],
        }),
      })
    );

    await expect(
      service.assignModule({
        instanceId: 'demo',
        moduleId: 'events',
        idempotencyKey: 'required-module-policy-snapshot',
      })
    ).resolves.toEqual({ ok: false, reason: 'conflict' });

    expect(repository.getModuleActivationPolicy).toHaveBeenCalledWith('demo', 'categories');
    expect(repository.assignModule).not.toHaveBeenCalled();
  });

  it('rejects bootstrap when a required module assignment loses a concurrent race', async () => {
    const repository = createRepository({
      assignModule: vi.fn(async () => false),
      listAssignedModules: vi.fn().mockResolvedValueOnce(['news']).mockResolvedValueOnce(['news']),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.bootstrapAdminStructure({
        instanceId: 'demo',
        moduleIds: ['events'],
        idempotencyKey: 'bootstrap-required-module-race',
      })
    ).rejects.toThrow('plugin_activation_state_conflict:categories');

    expect(repository.syncAssignedModuleIam).not.toHaveBeenCalled();
    expect(repository.appendAuditEvent).not.toHaveBeenCalled();
  });

  it('rejects bootstrap before assigning modules when a required tenant module is disabled', async () => {
    const repository = createRepository({
      getModuleActivationPolicy: vi.fn(async (_instanceId, moduleId: string) =>
        moduleId === 'categories'
          ? {
              activationPolicy: 'optional' as const,
              activationOrigin: 'manual' as const,
              effectiveActive: true,
              manualOverride: 'disabled' as const,
              reconcileId: null,
              reconciledAt: null,
              stateRevision: 1,
              updatedBy: null,
            }
          : null
      ),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.bootstrapAdminStructure({
        instanceId: 'demo',
        moduleIds: ['events'],
        idempotencyKey: 'bootstrap-disabled-required-module',
      })
    ).resolves.toEqual({ ok: false, reason: 'conflict' });

    expect(repository.assignModule).not.toHaveBeenCalled();
    expect(repository.syncAssignedModuleIam).not.toHaveBeenCalled();
  });

  it('keeps a required tenant module assigned while a dependent module remains assigned', async () => {
    const repository = createRepository({
      listAssignedModules: vi.fn(async () => ['categories', 'events']),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.revokeModule({
        instanceId: 'demo',
        moduleId: 'categories',
        confirmation: 'REVOKE',
        idempotencyKey: 'revoke-required-module',
      })
    ).resolves.toEqual({ ok: false, reason: 'conflict' });

    expect(repository.revokeModule).not.toHaveBeenCalled();
    expect(repository.syncAssignedModuleIam).not.toHaveBeenCalled();
    expect(repository.appendAuditEvent).not.toHaveBeenCalled();
  });

  it('assigns the waste-management module and syncs its permission contract into instance IAM', async () => {
    const repository = createRepository({
      assignModule: vi.fn(async () => true),
      listAssignedModules: vi.fn(async () => ['news', 'waste-management']),
      getInstanceById: vi
        .fn()
        .mockResolvedValueOnce(baseInstance)
        .mockResolvedValueOnce({ ...baseInstance, assignedModules: ['news', 'waste-management'] }),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.assignModule({
        instanceId: 'demo',
        moduleId: 'waste-management',
        idempotencyKey: 'idem-module-waste-1',
        actorId: 'actor-1',
        requestId: 'req-module-waste-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({
        assignedModules: ['news', 'waste-management'],
      }),
    });

    expect(repository.assignModule).toHaveBeenCalledWith('demo', 'waste-management');
    expect(repository.requestWasteProvisioning).not.toHaveBeenCalled();
    expect(repository.syncAssignedModuleIam).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'demo',
        managedModuleIds: ['categories', 'news', 'events', 'waste-management'],
        contracts: expect.arrayContaining([
          expect.objectContaining({ moduleId: 'news' }),
          expect.objectContaining({
            moduleId: 'waste-management',
            permissionIds: expect.arrayContaining([
              'waste-management.read',
              'waste-management.settings.manage',
              'waste-management.reset.execute',
            ]),
          }),
        ]),
      })
    );
  });

  it('bootstraps the editable admin structure and assigns selected modules', async () => {
    const repository = createRepository({
      assignModule: vi.fn(async () => true),
      listAssignedModules: vi
        .fn()
        .mockResolvedValueOnce(['news'])
        .mockResolvedValueOnce(['categories', 'events', 'news'])
        .mockResolvedValueOnce(['categories', 'events', 'news']),
      getInstanceById: vi
        .fn()
        .mockResolvedValueOnce(baseInstance)
        .mockResolvedValueOnce({
          ...baseInstance,
          assignedModules: ['categories', 'events', 'news'],
        }),
    });
    const service = createInstanceRegistryService(
      createDeps(repository, {
        pluginTenantLifecycleRegistry: new Map([
          ['events', { pluginId: 'events', contractRevision: 'events-1:1' }],
        ]),
      })
    );

    await expect(
      service.bootstrapAdminStructure({
        instanceId: 'demo',
        moduleIds: ['news', 'events'],
        idempotencyKey: 'idem-bootstrap-1',
        actorId: 'actor-1',
        requestId: 'req-bootstrap-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({
        assignedModules: ['categories', 'events', 'news'],
      }),
    });

    expect(repository.assignModule).toHaveBeenCalledTimes(2);
    expect(repository.assignModule).toHaveBeenNthCalledWith(1, 'demo', 'categories');
    expect(repository.assignModule).toHaveBeenNthCalledWith(2, 'demo', 'events', 'events-1:1');
    expect(repository.syncAssignedModuleIam).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'demo',
        managedModuleIds: expect.arrayContaining([
          'categories',
          'news',
          'events',
          'waste-management',
        ]),
      })
    );
    expect(repository.syncProtectedSystemRolePermissions).toHaveBeenCalledWith({
      instanceId: 'demo',
      role: expect.objectContaining({
        roleKey: 'system_admin',
        roleLevel: 100,
        permissions: expect.arrayContaining([
          expect.objectContaining({ key: 'iam.user.read' }),
          expect.objectContaining({ key: 'iam.user.write' }),
          expect.objectContaining({ key: 'iam.role.read' }),
          expect.objectContaining({ key: 'iam.role.write' }),
          expect.objectContaining({ key: 'app.read' }),
          expect.objectContaining({ key: 'cockpit.read' }),
          expect.objectContaining({ key: 'iam.accounts.delete' }),
        ]),
      }),
    });
    expect(repository.appendAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'instance_admin_bootstrapped',
        details: expect.objectContaining({
          assignedModules: ['categories', 'events', 'news'],
          bootstrapMode: 'system_admin_only',
        }),
      })
    );
  });

  it('bootstrap creates the protected system_admin role before module grants for a tenant without role row', async () => {
    const reconcile = (grantsInserted: number) => ({
      permissionsInserted: 0,
      permissionsUpdated: 0,
      permissionsUnchanged: 0,
      grantsInserted,
      grantsUnchanged: 0,
    });
    let systemAdminRoleExists = false;
    const systemAdminModuleGrants: string[] = [];
    const repository = createRepository({
      assignModule: vi.fn(async () => true),
      listAssignedModules: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValue(['categories', 'news']),
      syncProtectedSystemRolePermissions: vi.fn(async () => {
        systemAdminRoleExists = true;
        return reconcile(1);
      }),
      // Mirrors `INSERT INTO iam.role_permissions ... SELECT FROM iam.roles`: no role row, no grant.
      syncAssignedModuleIam: vi.fn(async ({ contracts }) => {
        if (!systemAdminRoleExists) return reconcile(0);
        const grants = contracts.flatMap((contract) =>
          (contract.systemRoles ?? [])
            .filter((role) => role.roleName === 'system_admin')
            .flatMap((role) => role.permissionIds)
        );
        systemAdminModuleGrants.push(...grants);
        return reconcile(grants.length);
      }),
      getInstanceById: vi.fn(async () => ({ ...baseInstance, assignedModules: [] })),
    });
    const deps = createDeps(repository);

    await expect(
      createInstanceRegistryService(deps).bootstrapAdminStructure({
        instanceId: 'demo',
        moduleIds: ['news'],
        idempotencyKey: 'idem-bootstrap-missing-role',
        actorId: 'actor-1',
        requestId: 'req-bootstrap-missing-role',
      })
    ).resolves.toEqual(expect.objectContaining({ ok: true }));

    expect(repository.syncProtectedSystemRolePermissions).toHaveBeenCalledBefore(
      repository.assignModule as ReturnType<typeof vi.fn>
    );
    expect(systemAdminModuleGrants).toEqual(
      expect.arrayContaining(['categories.read', 'news.read', 'news.delete'])
    );
    expect(deps.invalidatePermissionSnapshots).toHaveBeenCalledTimes(1);
    expect(deps.invalidatePermissionSnapshots).toHaveBeenCalledWith({
      instanceId: 'demo',
      trigger: 'instance_admin_bootstrapped',
    });
    expect(repository.appendAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'instance_admin_bootstrapped',
        details: expect.objectContaining({
          permissionReconcile: expect.objectContaining({
            grantsInserted: 1 + systemAdminModuleGrants.length,
          }),
        }),
      })
    );
  });

  it('assigns no modules and writes no audit event when admin bootstrap role sync fails', async () => {
    const repository = createRepository({
      assignModule: vi.fn(async () => true),
      listAssignedModules: vi.fn(async () => ['news']),
      syncProtectedSystemRolePermissions: vi.fn(async () => {
        throw new Error('admin_bootstrap_failed');
      }),
      getInstanceById: vi.fn(async () => baseInstance),
    });
    const deps = createDeps(repository);
    const service = createInstanceRegistryService(deps);

    await expect(
      service.bootstrapAdminStructure({
        instanceId: 'demo',
        moduleIds: ['news'],
        idempotencyKey: 'idem-bootstrap-2',
        actorId: 'actor-1',
        requestId: 'req-bootstrap-2',
      })
    ).rejects.toThrow('admin_bootstrap_failed');

    expect(repository.assignModule).not.toHaveBeenCalled();
    expect(repository.syncAssignedModuleIam).not.toHaveBeenCalled();
    expect(repository.restoreModuleActivation).not.toHaveBeenCalled();
    expect(repository.revokeModule).not.toHaveBeenCalled();
    expect(deps.invalidatePermissionSnapshots).not.toHaveBeenCalled();
    expect(repository.appendAuditEvent).not.toHaveBeenCalled();
  });

  it('continues bootstrapping when a requested module was assigned concurrently', async () => {
    const repository = createRepository({
      getModuleActivationPolicy: vi.fn(async (_instanceId: string, moduleId: string) =>
        moduleId === 'categories'
          ? {
              activationPolicy: 'optional' as const,
              activationOrigin: 'manual' as const,
              effectiveActive: true,
              manualOverride: 'enabled' as const,
              reconcileId: null,
              reconciledAt: null,
              stateRevision: 1,
              updatedBy: null,
            }
          : null
      ),
      assignModule: vi.fn(
        async (_instanceId: string, moduleId: string) => moduleId === 'categories'
      ),
      listAssignedModules: vi
        .fn()
        .mockResolvedValueOnce(['news'])
        .mockResolvedValueOnce(['categories', 'events', 'news'])
        .mockResolvedValueOnce(['categories', 'events', 'news']),
      getInstanceById: vi
        .fn()
        .mockResolvedValueOnce(baseInstance)
        .mockResolvedValueOnce({ ...baseInstance, assignedModules: ['news', 'events'] }),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.bootstrapAdminStructure({
        instanceId: 'demo',
        moduleIds: ['news', 'events'],
        idempotencyKey: 'idem-bootstrap-race-1',
        actorId: 'actor-1',
        requestId: 'req-bootstrap-race-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({
        assignedModules: ['news', 'events'],
      }),
    });

    expect(repository.assignModule).toHaveBeenCalledWith('demo', 'events');
    expect(repository.syncAssignedModuleIam).toHaveBeenCalledWith(
      expect.objectContaining({
        contracts: expect.arrayContaining([
          expect.objectContaining({ moduleId: 'news' }),
          expect.objectContaining({ moduleId: 'events' }),
        ]),
      })
    );
    expect(repository.syncProtectedSystemRolePermissions).toHaveBeenCalled();
  });

  it('rolls back newly assigned modules when bootstrap module IAM sync fails', async () => {
    const repository = createRepository({
      getModuleActivationPolicy: vi.fn(async () => null),
      assignModule: vi.fn(
        async (instanceId: string, moduleId: string) =>
          moduleId === 'events' || moduleId === 'categories'
      ),
      restoreModuleActivation: vi.fn(async () => true),
      listAssignedModules: vi
        .fn()
        .mockResolvedValueOnce(['news'])
        .mockResolvedValueOnce(['categories', 'events', 'news']),
      syncAssignedModuleIam: vi.fn(async () => {
        throw new Error('sync_failed');
      }),
      getInstanceById: vi.fn(async () => baseInstance),
    });
    const deps = createDeps(repository);
    const service = createInstanceRegistryService(deps);

    await expect(
      service.bootstrapAdminStructure({
        instanceId: 'demo',
        moduleIds: ['news', 'events'],
        idempotencyKey: 'idem-bootstrap-rollback-1',
        actorId: 'actor-1',
        requestId: 'req-bootstrap-rollback-1',
      })
    ).rejects.toThrow('sync_failed');

    expect(repository.assignModule).toHaveBeenCalledWith('demo', 'events');
    expect(repository.restoreModuleActivation).toHaveBeenCalledWith('demo', 'events', null);
    expect(repository.revokeModule).not.toHaveBeenCalled();
    expect(repository.syncProtectedSystemRolePermissions).toHaveBeenCalledBefore(
      repository.assignModule as ReturnType<typeof vi.fn>
    );
    expect(repository.appendAuditEvent).not.toHaveBeenCalled();
    expect(deps.invalidatePermissionSnapshots).not.toHaveBeenCalled();
  });

  it('restores an existing inactive activation after bootstrap IAM sync fails', async () => {
    const inactiveState = {
      activationPolicy: 'automatic' as const,
      activationOrigin: 'policy_reconcile' as const,
      effectiveActive: false,
      manualOverride: null,
      reconcileId: 'reconcile-1',
      reconciledAt: '2026-08-30T12:00:00.000Z',
      stateRevision: 7,
      updatedBy: 'system',
    };
    const repository = createRepository({
      getModuleActivationPolicy: vi.fn(async (_instanceId: string, moduleId: string) =>
        moduleId === 'categories'
          ? {
              ...inactiveState,
              activationPolicy: 'optional' as const,
              effectiveActive: true,
              manualOverride: 'enabled' as const,
            }
          : inactiveState
      ),
      assignModule: vi.fn(async () => true),
      restoreModuleActivation: vi.fn(async () => true),
      listAssignedModules: vi
        .fn()
        .mockResolvedValueOnce(['news'])
        .mockResolvedValueOnce(['categories', 'events', 'news']),
      syncAssignedModuleIam: vi.fn(async () => {
        throw new Error('sync_failed');
      }),
      getInstanceById: vi.fn(async () => baseInstance),
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).bootstrapAdminStructure({
        instanceId: 'demo',
        moduleIds: ['news', 'events'],
        idempotencyKey: 'idem-bootstrap-existing-rollback',
        actorId: 'actor-1',
        requestId: 'req-bootstrap-existing-rollback',
      })
    ).rejects.toThrow('sync_failed');

    expect(repository.restoreModuleActivation).toHaveBeenCalledWith(
      'demo',
      'events',
      inactiveState
    );
  });

  it('rolls back earlier bootstrap assignments when a later advisory lock conflicts', async () => {
    const repository = createRepository({
      getModuleActivationPolicy: vi.fn(async () => null),
      assignModule: vi.fn(async (_instanceId: string, moduleId: string) => {
        if (moduleId === 'events') {
          throw new Error('plugin_activation_state_conflict:events');
        }
        return true;
      }),
      restoreModuleActivation: vi.fn(async () => true),
      listAssignedModules: vi.fn(async () => ['news']),
      getInstanceById: vi.fn(async () => baseInstance),
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).bootstrapAdminStructure({
        instanceId: 'demo',
        moduleIds: ['news', 'events'],
        idempotencyKey: 'idem-bootstrap-lock-conflict',
        actorId: 'actor-1',
        requestId: 'req-bootstrap-lock-conflict',
      })
    ).rejects.toThrow('plugin_activation_state_conflict:events');

    expect(repository.restoreModuleActivation).toHaveBeenCalledWith('demo', 'categories', null);
    expect(repository.syncAssignedModuleIam).not.toHaveBeenCalled();
  });

  it('restores automatic activation state when IAM sync fails after a manual assignment', async () => {
    const automaticState = {
      activationPolicy: 'automatic' as const,
      activationOrigin: 'policy_reconcile' as const,
      effectiveActive: true,
      manualOverride: null,
      reconcileId: 'reconcile-1',
      reconciledAt: '2026-08-30T12:00:00.000Z',
      stateRevision: 7,
      updatedBy: 'system',
    };
    const repository = createRepository({
      getModuleActivationPolicy: vi.fn(async () => automaticState),
      assignModule: vi.fn(async () => true),
      restoreModuleActivation: vi.fn(async () => true),
      listAssignedModules: vi.fn(async () => ['news', 'events']),
      syncAssignedModuleIam: vi.fn(async () => {
        throw new Error('sync_failed');
      }),
      getInstanceById: vi.fn(async () => baseInstance),
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).assignModule({
        instanceId: 'demo',
        moduleId: 'events',
        idempotencyKey: 'idem-module-automatic-rollback',
        actorId: 'actor-1',
        requestId: 'req-module-automatic-rollback',
      })
    ).rejects.toThrow('sync_failed');

    expect(repository.restoreModuleActivation).toHaveBeenCalledWith(
      'demo',
      'events',
      automaticState
    );
    expect(repository.revokeModule).not.toHaveBeenCalled();
  });

  it('throws a bootstrap rollback error when reverting newly assigned modules also fails', async () => {
    const repository = createRepository({
      assignModule: vi.fn(
        async (instanceId: string, moduleId: string) =>
          moduleId === 'events' || moduleId === 'categories'
      ),
      restoreModuleActivation: vi.fn(async () => {
        throw new Error('rollback_failed');
      }),
      listAssignedModules: vi
        .fn()
        .mockResolvedValueOnce(['news'])
        .mockResolvedValueOnce(['categories', 'events', 'news']),
      syncAssignedModuleIam: vi.fn(async () => {
        throw new Error('sync_failed');
      }),
      getInstanceById: vi.fn(async () => baseInstance),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    try {
      await service.bootstrapAdminStructure({
        instanceId: 'demo',
        moduleIds: ['news', 'events'],
        idempotencyKey: 'idem-bootstrap-rollback-2',
        actorId: 'actor-1',
        requestId: 'req-bootstrap-rollback-2',
      });
      expect.unreachable('bootstrapAdminStructure should throw');
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe(
        'instance_module_bootstrap_rollback_failed:demo:categories,events:sync_failed'
      );
      expect((error as Error).name).toBe('InstanceModuleBootstrapRollbackError');
      expect((error as Error).cause).toEqual({
        syncError: expect.any(Error),
        rollbackError: expect.any(Error),
      });
      expect(((error as Error).cause as { syncError: Error }).syncError.message).toBe(
        'sync_failed'
      );
      expect(((error as Error).cause as { rollbackError: Error }).rollbackError.message).toBe(
        'rollback_failed'
      );
    }
  });

  it('throws a bootstrap rollback error when activation restoration reports no change', async () => {
    const repository = createRepository({
      assignModule: vi.fn(
        async (instanceId: string, moduleId: string) =>
          moduleId === 'events' || moduleId === 'categories'
      ),
      restoreModuleActivation: vi.fn(async () => false),
      listAssignedModules: vi
        .fn()
        .mockResolvedValueOnce(['news'])
        .mockResolvedValueOnce(['categories', 'events', 'news']),
      syncAssignedModuleIam: vi.fn(async () => {
        throw new Error('sync_failed');
      }),
      getInstanceById: vi.fn(async () => baseInstance),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    try {
      await service.bootstrapAdminStructure({
        instanceId: 'demo',
        moduleIds: ['news', 'events'],
        idempotencyKey: 'idem-bootstrap-rollback-3',
        actorId: 'actor-1',
        requestId: 'req-bootstrap-rollback-3',
      });
      expect.unreachable('bootstrapAdminStructure should throw');
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe(
        'instance_module_bootstrap_rollback_failed:demo:categories,events:sync_failed'
      );
      expect((error as Error).name).toBe('InstanceModuleBootstrapRollbackError');
      expect(((error as Error).cause as { rollbackError: Error }).rollbackError.message).toBe(
        'rollback_restore_failed:events'
      );
    }
  });

  it('invalidates instance permission snapshots after module IAM changes', async () => {
    const repository = createRepository({
      assignModule: vi.fn(async () => true),
      restoreModuleActivation: vi.fn(async () => true),
      getInstanceById: vi.fn(async () => baseInstance),
      listAssignedModules: vi
        .fn()
        .mockResolvedValueOnce(['news', 'events'])
        .mockResolvedValueOnce(['categories', 'events', 'news'])
        .mockResolvedValueOnce(['categories', 'events'])
        .mockResolvedValue(['categories', 'events']),
    });
    const deps = createDeps(repository);
    const service = createInstanceRegistryService(deps);

    await service.assignModule({
      instanceId: 'demo',
      moduleId: 'events',
      idempotencyKey: 'idem-module-1',
      actorId: 'actor-1',
      requestId: 'req-module-1',
    });

    await service.revokeModule({
      instanceId: 'demo',
      moduleId: 'news',
      confirmation: 'REVOKE',
      idempotencyKey: 'idem-module-2',
      actorId: 'actor-1',
      requestId: 'req-module-2',
    });

    await service.seedIamBaseline({
      instanceId: 'demo',
      idempotencyKey: 'idem-module-3',
      actorId: 'actor-1',
      requestId: 'req-module-3',
    });

    expect(repository.syncProtectedSystemRolePermissions).toHaveBeenCalledWith({
      instanceId: 'demo',
      role: expect.objectContaining({
        roleKey: 'system_admin',
        permissions: expect.arrayContaining([
          expect.objectContaining({ key: 'iam.user.read' }),
          expect.objectContaining({ key: 'content.read' }),
          expect.objectContaining({ key: 'app.read' }),
        ]),
      }),
    });
    const protectedRoleSyncOrder = (
      repository.syncProtectedSystemRolePermissions as ReturnType<typeof vi.fn>
    ).mock.invocationCallOrder.at(-1);
    const moduleIamSyncOrder = (
      repository.syncAssignedModuleIam as ReturnType<typeof vi.fn>
    ).mock.invocationCallOrder.at(-1);
    expect(protectedRoleSyncOrder).toBeLessThan(moduleIamSyncOrder ?? 0);
    expect(deps.invalidatePermissionSnapshots).toHaveBeenNthCalledWith(1, {
      instanceId: 'demo',
      trigger: 'instance_module_assigned',
    });
    expect(deps.invalidatePermissionSnapshots).toHaveBeenNthCalledWith(2, {
      instanceId: 'demo',
      trigger: 'instance_module_revoked',
    });
    expect(deps.invalidatePermissionSnapshots).toHaveBeenNthCalledWith(3, {
      instanceId: 'demo',
      trigger: 'instance_module_iam_seeded',
    });
  });

  it('keeps the core IAM baseline and reports assigned modules without a contract', async () => {
    const repository = createRepository({
      listAssignedModules: vi
        .fn()
        .mockResolvedValueOnce(['news', 'legacy-module'])
        .mockResolvedValue(['news']),
      reconcileModuleActivationPolicies: vi.fn(async () => ({
        changedModuleIds: ['legacy-module', 'news'],
        conflictModuleIds: [],
        unchangedModuleIds: [],
      })),
    });
    const deps = createDeps(repository, {
      readModuleActivationPolicySnapshot: () => ({
        revision: 'catalog-1',
        modules: [
          {
            moduleId: 'news',
            activationPolicy: 'required',
            manifestVersion: 1,
            policyRevision: 'news-1',
          },
        ],
      }),
    });
    const service = createInstanceRegistryService(deps);

    await expect(
      service.seedIamBaseline({
        instanceId: 'demo',
        idempotencyKey: 'idem-module-partial-1',
        actorId: 'actor-1',
        requestId: 'req-module-partial-1',
      })
    ).resolves.toEqual({
      ok: false,
      reason: 'module_contract_missing',
      moduleIds: ['legacy-module'],
      errorCodes: ['unknown_module_contract:legacy-module'],
    });

    expect(repository.syncProtectedSystemRolePermissions).toHaveBeenCalledOnce();
    expect(repository.reconcileModuleActivationPolicies).toHaveBeenCalledOnce();
    expect(repository.syncAssignedModuleIam).toHaveBeenCalledOnce();
    expect(repository.syncAssignedModuleIam).toHaveBeenLastCalledWith(
      expect.objectContaining({
        instanceId: 'demo',
        managedModuleIds: expect.arrayContaining(['news', 'legacy-module']),
        contracts: [expect.objectContaining({ moduleId: 'news' })],
      })
    );
    expect(deps.invalidatePermissionSnapshots).toHaveBeenCalledWith({
      instanceId: 'demo',
      trigger: 'instance_module_iam_seeded_partial',
    });
    expect(repository.appendAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'demo',
        eventType: 'instance_module_iam_seeded',
        details: expect.objectContaining({
          outcome: 'partial',
          missingModuleIds: ['legacy-module'],
          errorCodes: ['unknown_module_contract:legacy-module'],
        }),
      })
    );
  });

  it('catalogs the SSF transfer permission while excluding it from automatic administrator grants', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => ({ ...baseInstance, assignedModules: ['ssf'] })),
      listAssignedModules: vi.fn(async () => ['ssf']),
      reconcileModuleActivationPolicies: vi.fn(async () => ({
        changedModuleIds: [],
        conflictModuleIds: [],
        unchangedModuleIds: ['ssf'],
      })),
    });
    const deps = createDeps(repository, {
      // The app composition test asserts this exact descriptor-derived host contract.
      moduleIamRegistry: new Map([['ssf', {
        moduleId: 'ssf',
        permissionIds: [
          'ssf.recording.request', 'ssf.recording.review', 'ssf.recording.review.sworn',
          'ssf.recording.access.transfer', 'ssf.recording.supervise', 'ssf.recording.recovery.custodian',
          'ssf.configuration.tenant.read', 'ssf.configuration.tenant.manage',
        ],
        systemAdminPermissionExclusions: ['ssf.recording.access.transfer'],
        systemRoles: [{ roleName: 'system_admin', permissionIds: [
          'ssf.configuration.tenant.read', 'ssf.configuration.tenant.manage',
        ] }],
      }]]),
      readModuleActivationPolicySnapshot: () => ({
        revision: 'ssf-optional-1',
        modules: [
          {
            moduleId: 'ssf',
            activationPolicy: 'optional',
            manifestVersion: 1,
            policyRevision: 'ssf-1',
          },
        ],
      }),
    });

    await expect(
      createInstanceRegistryService(deps).seedIamBaseline({
        instanceId: 'demo',
        idempotencyKey: 'idem-ssf-optional',
        actorId: 'actor-1',
        requestId: 'req-ssf-optional',
      })
    ).resolves.toMatchObject({ ok: true });

    expect(repository.reconcileModuleActivationPolicies).toHaveBeenCalledWith(
      expect.objectContaining({
        policies: [expect.objectContaining({ moduleId: 'ssf', activationPolicy: 'optional' })],
      })
    );
    expect(repository.syncProtectedSystemRolePermissions).toHaveBeenCalledWith({
      instanceId: 'demo',
      role: expect.objectContaining({
        roleKey: 'system_admin',
        permissions: expect.arrayContaining([expect.objectContaining({ key: 'iam.user.read' })]),
      }),
    });
    expect(repository.syncAssignedModuleIam).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'demo',
        contracts: [
          expect.objectContaining({
            moduleId: 'ssf',
            permissions: expect.arrayContaining([
              'ssf.recording.request', 'ssf.recording.review', 'ssf.recording.review.sworn',
              'ssf.recording.supervise', 'ssf.recording.recovery.custodian',
              'ssf.recording.access.transfer',
            ].map((key) => expect.objectContaining({ key }))),
            systemRoles: [
              {
                roleName: 'system_admin',
                permissionIds: [
                  'ssf.recording.request', 'ssf.recording.review', 'ssf.recording.review.sworn',
                  'ssf.recording.supervise', 'ssf.recording.recovery.custodian',
                  'ssf.configuration.tenant.read', 'ssf.configuration.tenant.manage',
                ],
              },
            ],
          }),
        ],
      })
    );
    expect(deps.invalidatePermissionSnapshots).toHaveBeenCalledWith({
      instanceId: 'demo',
      trigger: 'instance_module_iam_seeded',
    });
  });

  it('assigns the host-owned media module when it is present in the module registry', async () => {
    const repository = createRepository({
      assignModule: vi.fn(async () => true),
      listAssignedModules: vi.fn(async () => ['media']),
      getInstanceById: vi
        .fn()
        .mockResolvedValueOnce(baseInstance)
        .mockResolvedValueOnce({ ...baseInstance, assignedModules: ['media'] }),
    });
    const service = createInstanceRegistryService(
      createDeps(repository, {
        moduleIamRegistry: new Map([
          [
            'media',
            {
              moduleId: 'media',
              permissionIds: ['media.read', 'media.create'],
              systemAdminPermissionExclusions: ['media.create'],
            },
          ],
        ]),
      })
    );

    await expect(
      service.assignModule({
        instanceId: 'demo',
        moduleId: 'media',
        idempotencyKey: 'idem-module-media-1',
        actorId: 'actor-1',
        requestId: 'req-module-media-1',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({
        assignedModules: ['media'],
      }),
    });

    expect(repository.assignModule).toHaveBeenCalledWith('demo', 'media');
    expect(repository.syncAssignedModuleIam).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'demo',
        managedModuleIds: ['media'],
        contracts: [
          expect.objectContaining({
            moduleId: 'media',
            systemRoles: [{ roleName: 'system_admin', permissionIds: ['media.read'] }],
          }),
        ],
      })
    );
  });

  it('rolls back the persisted module assignment when IAM sync fails', async () => {
    const repository = createRepository({
      assignModule: vi.fn(async () => true),
      revokeModule: vi.fn(async () => true),
      listAssignedModules: vi.fn(async () => ['news', 'events']),
      syncAssignedModuleIam: vi.fn(async () => {
        throw new Error('sync_failed');
      }),
      getInstanceById: vi.fn(async () => baseInstance),
    });
    const deps = createDeps(repository);
    const service = createInstanceRegistryService(deps);

    await expect(
      service.assignModule({
        instanceId: 'demo',
        moduleId: 'events',
        idempotencyKey: 'idem-module-rollback-1',
        actorId: 'actor-1',
        requestId: 'req-module-rollback-1',
      })
    ).rejects.toThrow('sync_failed');

    expect(repository.assignModule).toHaveBeenCalledWith('demo', 'events');
    expect(repository.restoreModuleActivation).toHaveBeenCalledWith(
      'demo',
      'events',
      expect.objectContaining({ effectiveActive: true, manualOverride: 'enabled' })
    );
    expect(repository.appendAuditEvent).not.toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'instance_module_assigned',
      })
    );
    expect(deps.invalidatePermissionSnapshots).not.toHaveBeenCalled();
  });

  it('rolls back required module assignments when lifecycle intent persistence fails', async () => {
    const repository = createRepository({
      assignModule: vi.fn(async () => true),
      listAssignedModules: vi
        .fn()
        .mockResolvedValueOnce(['news'])
        .mockResolvedValueOnce(['events', 'news'])
        .mockResolvedValueOnce(['categories', 'events', 'news']),
      persistPluginTenantLifecycleReconcileIntents: vi.fn(async () => {
        throw new Error('lifecycle_intent_persist_failed');
      }),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.assignModule({
        instanceId: 'demo',
        moduleId: 'events',
        idempotencyKey: 'idem-module-lifecycle-intent-rollback',
      })
    ).rejects.toThrow('lifecycle_intent_persist_failed');

    expect(repository.restoreModuleActivation).toHaveBeenNthCalledWith(
      1,
      'demo',
      'categories',
      expect.objectContaining({ activationPolicy: 'optional', effectiveActive: true })
    );
    expect(repository.restoreModuleActivation).toHaveBeenNthCalledWith(
      2,
      'demo',
      'events',
      expect.objectContaining({ activationPolicy: 'optional', effectiveActive: true })
    );
    expect(repository.appendAuditEvent).not.toHaveBeenCalled();
  });

  it('preserves sync and rollback failures when the rollback itself fails', async () => {
    const repository = createRepository({
      assignModule: vi.fn(async () => true),
      restoreModuleActivation: vi.fn(async () => {
        throw new Error('rollback_failed');
      }),
      listAssignedModules: vi.fn(async () => ['news', 'events']),
      syncAssignedModuleIam: vi.fn(async () => {
        throw new Error('sync_failed');
      }),
      getInstanceById: vi.fn(async () => baseInstance),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    try {
      await service.assignModule({
        instanceId: 'demo',
        moduleId: 'events',
        idempotencyKey: 'idem-module-rollback-2',
        actorId: 'actor-1',
        requestId: 'req-module-rollback-2',
      });
      expect.unreachable('assignModule should throw');
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe(
        'instance_module_assign_rollback_failed:demo:events:sync_failed'
      );
      expect((error as Error).name).toBe('InstanceModuleAssignRollbackError');
      expect((error as Error).cause).toEqual({
        syncError: expect.any(Error),
        rollbackError: expect.any(Error),
      });
      expect(((error as Error).cause as { syncError: Error }).syncError.message).toBe(
        'sync_failed'
      );
      expect(((error as Error).cause as { rollbackError: Error }).rollbackError.message).toBe(
        'rollback_failed'
      );
    }
  });

  it('treats a create race during persistence as already_exists', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => null),
      createInstance: vi.fn(async () => null as never),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.createProvisioningRequest({
        ...completeCreateIdentity,
        instanceId: 'demo',
        displayName: 'Demo',
        parentDomain: 'Studio.Example.Org',
        realmMode: 'new',
        authRealm: 'demo',
        authClientId: 'studio-client',
        idempotencyKey: 'idem-race-1',
      })
    ).resolves.toEqual({ ok: false, reason: 'already_exists' });
  });

  it('revokes a module and reseeds the remaining module IAM baseline', async () => {
    const repository = createRepository({
      revokeModule: vi.fn(async () => true),
      listAssignedModules: vi.fn(async () => []),
      getInstanceById: vi
        .fn()
        .mockResolvedValueOnce({ ...baseInstance, assignedModules: ['categories', 'news'] })
        .mockResolvedValueOnce({ ...baseInstance, assignedModules: [] }),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.revokeModule({
        instanceId: 'demo',
        moduleId: 'news',
        confirmation: 'REVOKE',
        idempotencyKey: 'idem-module-2',
        actorId: 'actor-1',
        requestId: 'req-module-2',
      })
    ).resolves.toEqual({
      ok: true,
      instance: expect.objectContaining({
        assignedModules: [],
      }),
    });

    expect(repository.revokeModule).toHaveBeenNthCalledWith(1, 'demo', 'news');
    expect(repository.appendAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'instance_module_revoked',
        details: expect.objectContaining({
          moduleId: 'news',
          outcome: 'revoked',
        }),
      })
    );
  });

  it('restores module activation and IAM when lifecycle intent persistence fails on revoke', async () => {
    const repository = createRepository({
      revokeModule: vi.fn(async () => true),
      listAssignedModules: vi
        .fn()
        .mockResolvedValueOnce(['news'])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(['news']),
      persistPluginTenantLifecycleReconcileIntents: vi.fn(async () => {
        throw new Error('plugin_tenant_lifecycle_suspend_conflict:news');
      }),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.revokeModule({
        instanceId: 'demo',
        moduleId: 'news',
        confirmation: 'REVOKE',
        idempotencyKey: 'idem-revoke-lifecycle-failure',
      })
    ).rejects.toThrow('plugin_tenant_lifecycle_suspend_conflict:news');

    expect(repository.restoreModuleActivation).toHaveBeenCalledWith(
      'demo',
      'news',
      expect.objectContaining({ activationPolicy: 'optional', effectiveActive: true })
    );
    expect(repository.syncAssignedModuleIam).toHaveBeenCalledTimes(2);
    expect(repository.appendAuditEvent).not.toHaveBeenCalled();
  });

  it('surfaces a rollback failure when restoring a revoked module does not succeed', async () => {
    const repository = createRepository({
      revokeModule: vi.fn(async () => true),
      listAssignedModules: vi.fn().mockResolvedValueOnce(['news']).mockResolvedValueOnce([]),
      persistPluginTenantLifecycleReconcileIntents: vi.fn(async () => {
        throw new Error('plugin_tenant_lifecycle_suspend_conflict:news');
      }),
      restoreModuleActivation: vi.fn(async () => false),
    });
    const service = createInstanceRegistryService(createDeps(repository));

    await expect(
      service.revokeModule({
        instanceId: 'demo',
        moduleId: 'news',
        confirmation: 'REVOKE',
        idempotencyKey: 'idem-revoke-rollback-failure',
      })
    ).rejects.toMatchObject({
      message: 'instance_module_revoke_rollback_failed:demo:news',
      cause: {
        error: expect.objectContaining({
          message: 'plugin_tenant_lifecycle_suspend_conflict:news',
        }),
        rollbackError: expect.objectContaining({ message: 'rollback_restore_failed:news' }),
      },
    });

    expect(repository.appendAuditEvent).not.toHaveBeenCalled();
  });

  it('rejects revocation of a persisted required plugin before changing IAM state', async () => {
    const repository = createRepository({
      getModuleActivationPolicy: vi.fn(async () => ({
        activationPolicy: 'required',
        effectiveActive: true,
        stateRevision: 3,
      })),
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).revokeModule({
        instanceId: 'demo',
        moduleId: 'news',
        confirmation: 'REVOKE',
        idempotencyKey: 'idem-required-revoke',
      })
    ).resolves.toEqual({
      ok: false,
      reason: 'plugin_activation_required_cannot_disable',
    });

    expect(repository.revokeModule).not.toHaveBeenCalled();
    expect(repository.syncAssignedModuleIam).not.toHaveBeenCalled();
    expect(repository.appendAuditEvent).not.toHaveBeenCalled();
  });

  it('disables waste provisioning on module revocation without deleting its state', async () => {
    const repository = createRepository({
      revokeModule: vi.fn(async () => true),
      listAssignedModules: vi.fn(async () => []),
      getInstanceById: vi
        .fn()
        .mockResolvedValueOnce({ ...baseInstance, assignedModules: ['waste-management'] })
        .mockResolvedValueOnce({ ...baseInstance, assignedModules: [] }),
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).revokeModule({
        instanceId: 'demo',
        moduleId: 'waste-management',
        confirmation: 'REVOKE',
        idempotencyKey: 'idem-revoke-waste',
        actorId: 'actor-1',
        requestId: 'req-revoke-waste',
      })
    ).resolves.toMatchObject({ ok: true });

    expect(repository.disableWasteProvisioning).not.toHaveBeenCalled();
    expect(repository.persistPluginTenantLifecycleReconcileIntents).toHaveBeenCalled();
  });

  it('returns a local fallback keycloak status when no status snapshot exists yet', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => ({
        ...baseInstance,
        authClientSecretConfigured: false,
        tenantAdminClient: {
          clientId: 'tenant-admin',
          secretConfigured: false,
        },
      })),
      listKeycloakProvisioningRuns: vi.fn(async () => []),
      getAuthClientSecretCiphertext: vi.fn(async () => null),
      getTenantAdminClientSecretCiphertext: vi.fn(async () => null),
    });

    const status = await createGetKeycloakStatusHandler(createDeps(repository))('demo');

    expect(status).toEqual({
      realmExists: false,
      clientExists: false,
      tenantAdminClientExists: false,
      systemAdminRoleExists: false,
      tenantAdminExists: false,
      tenantAdminHasSystemAdmin: false,
      redirectUrisMatch: false,
      logoutUrisMatch: false,
      webOriginsMatch: false,
      clientSecretConfigured: false,
      tenantClientSecretReadable: false,
      clientSecretAligned: false,
      pluginOidcClientsAligned: false,
      realmBaselineAligned: false,
      userProfileBaselineAligned: false,
      instanceIdMapperAligned: false,
      smtpPasswordConfigured: false,
      tenantAdminClientSecretConfigured: false,
      tenantAdminClientSecretReadable: false,
      tenantAdminClientSecretAligned: false,
      runtimeSecretSource: 'global',
    });
  });

  it('recommends secret rotation before tenant IAM when it is the only blocker', async () => {
    const importedInstance = {
      ...baseInstance,
      realmMode: 'existing' as const,
      authClientSecretConfigured: false,
      tenantAdminClient: undefined,
      tenantAdminBootstrap: undefined,
    };
    const inputFingerprint = buildKeycloakSnapshotInputFingerprint(importedInstance, {
      authClientSecretCiphertext: null,
      tenantAdminClientSecretCiphertext: null,
    });
    const repository = createRepository({
      getInstanceById: vi.fn(async () => importedInstance),
      getAuthClientSecretCiphertext: vi.fn(async () => null),
      getTenantAdminClientSecretCiphertext: vi.fn(async () => null),
      listKeycloakProvisioningRuns: vi.fn(async () => [
        {
          ...latestRun,
          steps: [
            {
              stepKey: 'status_snapshot',
              title: 'Status',
              status: 'done',
              summary: 'Missing secret',
              details: {
                policyVersion: 3,
                inputFingerprint,
                preflight: {
                  overallStatus: 'blocked',
                  checkedAt: '2026-09-21T00:00:00.000Z',
                  checks: [
                    {
                      checkKey: 'tenant_secret',
                      title: 'Tenant-Client-Secret',
                      status: 'blocked',
                      summary: 'Tenant-Secret fehlt.',
                      details: {},
                    },
                  ],
                },
                plan: {
                  contractVersion: '1.0',
                  fingerprint: 'a'.repeat(64),
                  mode: 'existing',
                  overallStatus: 'blocked',
                  generatedAt: '2026-09-21T00:00:00.000Z',
                  driftSummary: 'Tenant-Secret fehlt.',
                  steps: [],
                },
              },
            },
          ],
        },
      ]),
    });

    await expect(
      createInstanceRegistryService(createDeps(repository)).getInstanceDetail('demo')
    ).resolves.toEqual(
      expect.objectContaining({
        provisioningReadiness: expect.objectContaining({
          state: 'provisioning_blocked',
          nextAction: { action: 'instance.secret.rotate', retryClass: 'conditional' },
        }),
      })
    );
  });

  it('invalidates a preflight snapshot after the instance contract changes', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => ({
        ...baseInstance,
        realmMode: 'existing' as const,
        tenantAdminBootstrap: undefined,
      })),
      listKeycloakProvisioningRuns: vi.fn(async () => [
        {
          ...latestRun,
          steps: [
            {
              stepKey: 'worker_preflight_snapshot',
              title: 'Preflight',
              status: 'failed',
              summary: 'Blocked',
              details: {
                policyVersion: 3,
                inputFingerprint: buildKeycloakSnapshotInputFingerprint({
                  ...baseInstance,
                  updatedAt: '2026-01-01T00:00:00.000Z',
                }),
                preflight: {
                  overallStatus: 'blocked',
                  checkedAt: '2026-09-10T00:00:00.000Z',
                  checks: [
                    {
                      checkKey: 'tenant_admin_profile',
                      title: 'Tenant-Admin-Profil',
                      status: 'blocked',
                      summary: 'Für den Tenant-Admin fehlen die erforderlichen Stammdaten.',
                      details: { configured: false },
                    },
                  ],
                },
              },
            },
          ],
        },
      ]),
    });

    const preflight = await createGetKeycloakPreflightHandler(createDeps(repository))('demo');

    expect(preflight?.overallStatus).toBe('warning');
    expect(preflight?.checks).toContainEqual(
      expect.objectContaining({ checkKey: 'tenant_admin_profile', status: 'warning' })
    );
  });

  it('reuses finalized preflight and plan snapshots after provisioning changes registry inputs', async () => {
    const preflight = {
      overallStatus: 'ready' as const,
      checkedAt: '2026-09-11T12:00:00.000Z',
      checks: [],
    };
    const plan = {
      mode: 'existing' as const,
      overallStatus: 'ready' as const,
      generatedAt: '2026-09-11T12:00:00.000Z',
      driftSummary: 'Kein Drift.',
      steps: [],
    };
    const status = {
      realmExists: true,
      clientExists: true,
      tenantAdminClientExists: true,
      systemAdminRoleExists: true,
      tenantAdminExists: true,
      tenantAdminHasSystemAdmin: true,
      redirectUrisMatch: true,
      logoutUrisMatch: true,
      webOriginsMatch: true,
      pluginOidcClientsAligned: true,
      clientSecretConfigured: true,
      tenantClientSecretReadable: true,
      clientSecretAligned: true,
      tenantAdminClientSecretConfigured: true,
      tenantAdminClientSecretReadable: true,
      tenantAdminClientSecretAligned: true,
      runtimeSecretSource: 'tenant' as const,
    };
    const repository = createRepository({
      getInstanceById: vi.fn(async () => baseInstance),
      getAuthClientSecretCiphertext: vi.fn(async () => 'cipher-auth-v2'),
      getTenantAdminClientSecretCiphertext: vi.fn(async () => 'cipher-admin-v2'),
      listKeycloakProvisioningRuns: vi.fn(async () => [
        {
          ...latestRun,
          steps: [
            {
              stepKey: 'queued',
              title: 'Queued',
              status: 'done',
              summary: 'Scoped plugin contract',
              details: {
                pluginOidcSnapshotVersion: '1.0',
                pluginOidcClients: [],
              },
            },
            {
              stepKey: 'status_snapshot',
              title: 'Status',
              status: 'done',
              summary: 'Final',
              details: {
                policyVersion: 3,
                inputFingerprint: buildKeycloakSnapshotInputFingerprint(baseInstance, {
                  authClientSecretCiphertext: 'cipher-auth-v2',
                  tenantAdminClientSecretCiphertext: 'cipher-admin-v2',
                }),
                status,
                preflight,
                plan,
              },
            },
          ],
        },
      ]),
    });
    const deps = createDeps(repository, {
      readPluginOidcClientRequirements: () => [
        {
          pluginId: 'ssf',
          clientId: 'ssf-client',
          audience: 'ssf',
          enabled: false,
          contractVersion: '1.0',
        },
      ],
    });

    await expect(createGetKeycloakStatusHandler(deps)('demo')).resolves.toEqual(status);
    await expect(createGetKeycloakPreflightHandler(deps)('demo')).resolves.toEqual(preflight);
    await expect(createPlanKeycloakProvisioningHandler(deps)('demo')).resolves.toEqual(plan);
  });

  it('returns no executable plan when a shared realm service-account plan cannot be read live', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => ({ ...baseInstance, realmMode: 'existing' as const })),
    });
    await expect(
      createPlanKeycloakProvisioningHandler(createDeps(repository))('demo')
    ).resolves.toBeNull();
  });

  it('confirms a live bootstrap plan for an existing realm without a registry secret', async () => {
    const instance = {
      ...baseInstance,
      realmMode: 'existing' as const,
      authClientSecretConfigured: false,
    };
    const repository = createRepository({
      getInstanceById: vi.fn(async () => instance),
      getAuthClientSecretCiphertext: vi.fn(async () => null),
      listKeycloakProvisioningRuns: vi.fn(async () => []),
    });
    const livePlan = {
      contractVersion: '1.0' as const,
      mode: 'existing' as const,
      overallStatus: 'ready' as const,
      fingerprint: 'live-bootstrap-fingerprint',
      generatedAt: '2026-10-08T18:00:00Z',
      driftSummary: 'Clients fehlen; bestehender Admin wird übernommen.',
      steps: [],
    };
    const planKeycloakProvisioning = vi.fn(async () => livePlan);
    await expect(
      createPlanKeycloakProvisioningHandler(createDeps(repository, { planKeycloakProvisioning }))(
        'demo'
      )
    ).resolves.toEqual(livePlan);
    expect(planKeycloakProvisioning).toHaveBeenCalledOnce();
    expect(planKeycloakProvisioning).toHaveBeenCalledWith(
      expect.objectContaining({
        realmMode: 'existing',
        authClientSecret: undefined,
        realmBaselineApplicable: false,
      })
    );
  });

  it.each([true, false])('bypasses persisted plan snapshots for tenant service-account plans (forceLive=%s)', async (forceLive) => {
    const managedInstance = {
      ...baseInstance,
      realmMode: 'existing' as const,
    };
    const persistedPlan = {
      contractVersion: '1.0' as const,
      fingerprint: 'a'.repeat(64),
      mode: 'new' as const,
      overallStatus: 'ready' as const,
      generatedAt: '2026-09-11T12:00:00.000Z',
      driftSummary: 'Persistierter Stand.',
      steps: [],
    };
    const livePlan = {
      ...persistedPlan,
      driftSummary: 'Live geprüft.',
      steps: [{ stepKey: 'client', action: 'update', status: 'ready', details: {} }],
    };
    const repository = createRepository({
      getInstanceById: vi.fn(async () => managedInstance),
      getAuthClientSecretCiphertext: vi.fn(async () => 'cipher-auth-v2'),
      getTenantAdminClientSecretCiphertext: vi.fn(async () => 'cipher-admin-v2'),
      listKeycloakProvisioningRuns: vi.fn(async () => [
        {
          ...latestRun,
          mode: 'new',
          overallStatus: 'succeeded',
          steps: [
            {
              stepKey: 'realm_baseline',
              title: 'Realm-Baseline',
              status: 'done',
              summary: 'Applied',
              details: {},
            },
            {
              stepKey: 'status_snapshot',
              title: 'Status',
              status: 'done',
              summary: 'Final',
              details: {
                policyVersion: 3,
                authRealm: managedInstance.authRealm,
                authClientId: managedInstance.authClientId,
                realmBaselineVersion: KEYCLOAK_REALM_BASELINE.version,
                realmBaselineFingerprint: KEYCLOAK_REALM_BASELINE_FINGERPRINT,
                inputFingerprint: buildKeycloakSnapshotInputFingerprint(managedInstance, {
                  authClientSecretCiphertext: 'cipher-auth-v2',
                  tenantAdminClientSecretCiphertext: 'cipher-admin-v2',
                }),
                plan: persistedPlan,
              },
            },
          ],
        },
      ]),
    });
    const planKeycloakProvisioning = vi.fn(async () => livePlan);
    serviceLogger.info.mockClear();

    await expect(
      createPlanKeycloakProvisioningHandler(createDeps(repository, { planKeycloakProvisioning }))(
        'demo',
        { forceLive }
      )
    ).resolves.toEqual(livePlan);
    expect(planKeycloakProvisioning).toHaveBeenCalledWith(
      expect.objectContaining({ realmMode: 'existing', realmBaselineApplicable: true })
    );
    expect(planKeycloakProvisioning).toHaveBeenCalledOnce();
    expect(serviceLogger.info).toHaveBeenCalledWith(
      'keycloak_plan_completed',
      expect.objectContaining({
        operation: 'plan_keycloak_provisioning',
        result: 'completed',
        instance_id: 'demo',
        plan_source: 'live',
        plan_status: 'ready',
        realm_mode: 'new',
        plan_action_update_count: 1,
      })
    );
  });

  it('checks an already provisioned new realm as an owned existing realm in live postflight', async () => {
    const repository = createRepository({
      listKeycloakProvisioningRuns: vi.fn(async () => [
        {
          id: 'keycloak-run-1',
          instanceId: 'demo',
          mutation: 'executeKeycloakProvisioning' as const,
          idempotencyKey: 'keycloak-idem-1',
          payloadFingerprint: 'a'.repeat(64),
          mode: 'new' as const,
          intent: 'provision' as const,
          overallStatus: 'succeeded' as const,
          driftSummary: 'Applied',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:01:00.000Z',
          steps: [],
        },
      ]),
    });
    const planKeycloakProvisioning = vi.fn(async () => ({
      contractVersion: '1.0' as const,
      fingerprint: 'b'.repeat(64),
      mode: 'existing' as const,
      overallStatus: 'ready' as const,
      generatedAt: '2026-01-01T00:02:00.000Z',
      driftSummary: 'Live geprüft.',
      steps: [],
    }));

    await createPlanKeycloakProvisioningHandler(
      createDeps(repository, { planKeycloakProvisioning })
    )('demo', { forceLive: true });

    expect(planKeycloakProvisioning).toHaveBeenCalledWith(
      expect.objectContaining({ realmMode: 'existing', realmBaselineApplicable: true })
    );
  });

  it('keeps a new realm in create mode before a successful provisioning run', async () => {
    const repository = createRepository({
      listKeycloakProvisioningRuns: vi.fn(async () => []),
    });
    const planKeycloakProvisioning = vi.fn(async () => ({
      contractVersion: '1.0' as const,
      fingerprint: 'b'.repeat(64),
      mode: 'new' as const,
      overallStatus: 'ready' as const,
      generatedAt: '2026-01-01T00:02:00.000Z',
      driftSummary: 'Realm anlegen.',
      steps: [],
    }));

    await createPlanKeycloakProvisioningHandler(
      createDeps(repository, { planKeycloakProvisioning })
    )('demo', { forceLive: true });

    expect(planKeycloakProvisioning).toHaveBeenCalledWith(
      expect.objectContaining({ realmMode: 'new' })
    );
  });

  it('binds the initial new-realm plan to the same fingerprint as the live worker', async () => {
    const repository = createRepository({ listKeycloakProvisioningRuns: vi.fn(async () => []) });
    const localPlan = await createPlanKeycloakProvisioningHandler(createDeps(repository))('demo');
    const client = { getRealm: vi.fn(async () => null) };
    const readState = createReadKeycloakState(() => client as never);
    const workerPlan = await createInstanceKeycloakPlanReader(
      readState,
      createInstanceKeycloakPreflightReader(readState)
    )({ ...baseInstance, authClientSecret: 'secret', tenantAdminClientSecret: 'tenant-secret' });

    expect(workerPlan.overallStatus).toBe('ready');
    expect(localPlan?.steps).toEqual(workerPlan.steps);
    expect(localPlan?.fingerprint).toBe(workerPlan.fingerprint);
    expect(workerPlan.steps).toContainEqual(
      expect.objectContaining({ stepKey: 'realm', action: 'create' })
    );
    expect(workerPlan.steps).toContainEqual(
      expect.objectContaining({ stepKey: 'tenant_admin', action: 'create' })
    );
  });

  it('invalidates an outdated imported-realm plan that would create a tenant admin', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => ({
        ...baseInstance,
        realmMode: 'existing' as const,
        tenantAdminClient: undefined,
        tenantAdminBootstrap: undefined,
      })),
      listKeycloakProvisioningRuns: vi.fn(async () => [
        {
          ...latestRun,
          steps: [
            {
              stepKey: 'worker_plan_snapshot',
              title: 'Plan',
              status: 'failed',
              summary: 'Blocked',
              details: {
                plan: {
                  mode: 'existing',
                  overallStatus: 'blocked',
                  generatedAt: '2026-09-10T00:00:00.000Z',
                  driftSummary: 'Provisioning ist blockiert.',
                  steps: [
                    {
                      stepKey: 'tenant_admin',
                      title: 'Tenant-Admin sicherstellen',
                      action: 'create',
                      status: 'blocked',
                      summary: 'Tenant-Admin wird erstellt.',
                      details: {},
                    },
                  ],
                },
              },
            },
          ],
        },
      ]),
    });

    const plan = await createPlanKeycloakProvisioningHandler(createDeps(repository))('demo');

    expect(plan).toMatchObject({
      overallStatus: 'ready',
      steps: expect.arrayContaining([
        expect.objectContaining({ stepKey: 'roles', action: 'create', status: 'ready' }),
        expect.objectContaining({ stepKey: 'tenant_admin', action: 'skip', status: 'ready' }),
      ]),
    });
  });

  it('keeps the managed-realm baseline in a fallback plan after an update-to-new run', async () => {
    const managedInstance = {
      ...baseInstance,
      realmMode: 'existing' as const,
      tenantAdminClient: undefined,
    };
    const repository = createRepository({
      getInstanceById: vi.fn(async () => managedInstance),
      listKeycloakProvisioningRuns: vi.fn(async () => [
        {
          id: 'managed-realm-run',
          instanceId: 'demo',
          mode: 'new',
          intent: 'provision',
          overallStatus: 'succeeded',
          driftSummary: 'Done',
          createdAt: '2026-09-10T00:00:00.000Z',
          updatedAt: '2026-09-10T00:01:00.000Z',
          steps: [
            {
              stepKey: 'realm_baseline',
              title: 'Realm-Baseline',
              status: 'done',
              summary: 'Baseline applied',
              details: {},
            },
            {
              stepKey: 'status_snapshot',
              title: 'Status',
              status: 'done',
              summary: 'Final snapshot',
              details: {
                policyVersion: 3,
                authRealm: managedInstance.authRealm,
                authClientId: managedInstance.authClientId,
                realmBaselineVersion: KEYCLOAK_REALM_BASELINE.version,
                realmBaselineFingerprint: KEYCLOAK_REALM_BASELINE_FINGERPRINT,
                inputFingerprint: buildKeycloakSnapshotInputFingerprint(managedInstance, {
                  authClientSecretCiphertext: 'auth-cipher',
                  tenantAdminClientSecretCiphertext: 'tenant-admin-cipher',
                }),
              },
            },
          ],
        },
      ]),
    });

    const plan = await createPlanKeycloakProvisioningHandler(createDeps(repository))('demo');

    expect(plan?.steps).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          stepKey: 'realm_baseline',
          details: expect.objectContaining({ applicable: true }),
        }),
        expect.objectContaining({
          stepKey: 'smtp_password',
          details: expect.objectContaining({
            applicable: true,
            actionCode: 'set_smtp_password_in_keycloak',
          }),
        }),
      ])
    );
  });

  it('returns a local fallback keycloak status without decrypting secrets when revealSecret is unavailable', async () => {
    const getAuthClientSecretCiphertext = vi.fn(async () => 'cipher-auth');
    const getTenantAdminClientSecretCiphertext = vi.fn(async () => 'cipher-admin');
    const repository = createRepository({
      getInstanceById: vi.fn(async () => ({
        ...baseInstance,
        authClientSecretConfigured: true,
        tenantAdminClient: {
          clientId: 'tenant-admin',
          secretConfigured: true,
        },
      })),
      listKeycloakProvisioningRuns: vi.fn(async () => []),
      getAuthClientSecretCiphertext,
      getTenantAdminClientSecretCiphertext,
    });

    const status = await createGetKeycloakStatusHandler(
      createDeps(repository, { revealSecret: undefined })
    )('demo');

    expect(status).toEqual({
      realmExists: false,
      clientExists: false,
      tenantAdminClientExists: false,
      systemAdminRoleExists: false,
      tenantAdminExists: false,
      tenantAdminHasSystemAdmin: false,
      redirectUrisMatch: false,
      logoutUrisMatch: false,
      webOriginsMatch: false,
      clientSecretConfigured: true,
      tenantClientSecretReadable: false,
      clientSecretAligned: false,
      pluginOidcClientsAligned: false,
      realmBaselineAligned: false,
      userProfileBaselineAligned: false,
      instanceIdMapperAligned: false,
      smtpPasswordConfigured: false,
      tenantAdminClientSecretConfigured: true,
      tenantAdminClientSecretReadable: false,
      tenantAdminClientSecretAligned: false,
      runtimeSecretSource: 'global',
    });
    expect(getAuthClientSecretCiphertext).not.toHaveBeenCalled();
    expect(getTenantAdminClientSecretCiphertext).not.toHaveBeenCalled();
  });

  it('does not return a persisted keycloak status snapshot for unknown instances', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => null),
      listKeycloakProvisioningRuns: vi.fn(async () => [
        {
          id: 'keycloak-run-1',
          instanceId: 'demo',
          mode: 'existing',
          intent: 'provision',
          overallStatus: 'succeeded',
          driftSummary: 'Done',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          steps: [
            {
              stepKey: 'status_snapshot',
              title: 'Status',
              status: 'done',
              summary: 'Snapshot vorhanden',
              details: {
                policyVersion: 3,
                inputFingerprint: buildKeycloakSnapshotInputFingerprint(baseInstance),
                status: {
                  realmExists: true,
                  clientExists: true,
                  tenantAdminClientExists: true,
                  tenantAdminExists: true,
                  tenantAdminHasSystemAdmin: true,
                  redirectUrisMatch: true,
                  logoutUrisMatch: true,
                  webOriginsMatch: true,
                  clientSecretConfigured: true,
                  tenantClientSecretReadable: true,
                  clientSecretAligned: true,
                  tenantAdminClientSecretConfigured: true,
                  tenantAdminClientSecretReadable: true,
                  tenantAdminClientSecretAligned: true,
                  runtimeSecretSource: 'tenant',
                },
              },
            },
          ],
        },
      ]),
    });

    await expect(
      createGetKeycloakStatusHandler(createDeps(repository))('demo')
    ).resolves.toBeNull();
  });

  it('returns a persisted keycloak status snapshot without decrypting secrets', async () => {
    const getAuthClientSecretCiphertext = vi.fn(async () => 'auth-ciphertext');
    const getTenantAdminClientSecretCiphertext = vi.fn(async () => 'tenant-admin-ciphertext');
    const secretVersions = {
      authClientSecretCiphertext: 'auth-ciphertext',
      tenantAdminClientSecretCiphertext: 'tenant-admin-ciphertext',
    };
    const repository = createRepository({
      listKeycloakProvisioningRuns: vi.fn(async () => [
        {
          id: 'keycloak-run-1',
          instanceId: 'demo',
          mode: 'existing',
          intent: 'provision',
          overallStatus: 'succeeded',
          driftSummary: 'Done',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          steps: [
            {
              stepKey: 'status_snapshot',
              title: 'Status',
              status: 'done',
              summary: 'Snapshot vorhanden',
              details: {
                policyVersion: 3,
                inputFingerprint: buildKeycloakSnapshotInputFingerprint(
                  baseInstance,
                  secretVersions
                ),
                status: {
                  realmExists: true,
                  clientExists: true,
                  tenantAdminClientExists: true,
                  tenantAdminExists: true,
                  tenantAdminHasSystemAdmin: true,
                  redirectUrisMatch: true,
                  logoutUrisMatch: true,
                  webOriginsMatch: true,
                  clientSecretConfigured: true,
                  tenantClientSecretReadable: true,
                  clientSecretAligned: true,
                  tenantAdminClientSecretConfigured: true,
                  tenantAdminClientSecretReadable: true,
                  tenantAdminClientSecretAligned: true,
                  runtimeSecretSource: 'tenant',
                },
              },
            },
          ],
        },
      ]),
      getAuthClientSecretCiphertext,
      getTenantAdminClientSecretCiphertext,
    });

    const status = await createGetKeycloakStatusHandler(
      createDeps(repository, { revealSecret: undefined })
    )('demo');

    expect(status).toEqual({
      realmExists: true,
      clientExists: true,
      tenantAdminClientExists: true,
      tenantAdminExists: true,
      tenantAdminHasSystemAdmin: true,
      redirectUrisMatch: true,
      logoutUrisMatch: true,
      webOriginsMatch: true,
      clientSecretConfigured: true,
      tenantClientSecretReadable: true,
      clientSecretAligned: true,
      tenantAdminClientSecretConfigured: true,
      tenantAdminClientSecretReadable: true,
      tenantAdminClientSecretAligned: true,
      runtimeSecretSource: 'tenant',
    });
    expect(getAuthClientSecretCiphertext).toHaveBeenCalledWith('demo');
    expect(getTenantAdminClientSecretCiphertext).toHaveBeenCalledWith('demo');
  });

  it('refreshes the externally managed SMTP password flag for Studio-created realms', async () => {
    const managedInstance = {
      ...baseInstance,
      realmMode: 'existing' as const,
      tenantAdminClient: undefined,
    };
    const secretVersions = {
      authClientSecretCiphertext: 'auth-ciphertext',
      tenantAdminClientSecretCiphertext: 'tenant-admin-ciphertext',
    };
    const snapshotStatus = {
      realmExists: true,
      clientExists: true,
      tenantAdminClientExists: true,
      systemAdminRoleExists: true,
      tenantAdminExists: true,
      tenantAdminHasSystemAdmin: true,
      redirectUrisMatch: true,
      logoutUrisMatch: true,
      webOriginsMatch: true,
      clientSecretConfigured: true,
      tenantClientSecretReadable: true,
      clientSecretAligned: true,
      pluginOidcClientsAligned: true,
      realmBaselineAligned: true,
      userProfileBaselineAligned: true,
      instanceIdMapperAligned: true,
      smtpPasswordConfigured: false,
      tenantAdminClientSecretConfigured: true,
      tenantAdminClientSecretReadable: true,
      tenantAdminClientSecretAligned: true,
      runtimeSecretSource: 'tenant' as const,
    };
    const repository = createRepository({
      getInstanceById: vi.fn(async () => managedInstance),
      getAuthClientSecretCiphertext: vi.fn(async () => secretVersions.authClientSecretCiphertext),
      getTenantAdminClientSecretCiphertext: vi.fn(
        async () => secretVersions.tenantAdminClientSecretCiphertext
      ),
      listKeycloakProvisioningRuns: vi.fn(async () => [
        {
          id: 'managed-keycloak-run',
          instanceId: 'demo',
          mode: 'new',
          intent: 'provision',
          overallStatus: 'succeeded',
          driftSummary: 'Done',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          steps: [
            {
              stepKey: 'realm_baseline',
              title: 'Realm-Baseline',
              status: 'done',
              summary: 'Applied',
              details: {},
            },
            {
              stepKey: 'status_snapshot',
              title: 'Status',
              status: 'done',
              summary: 'Final',
              details: {
                policyVersion: 3,
                authRealm: managedInstance.authRealm,
                authClientId: managedInstance.authClientId,
                realmBaselineVersion: KEYCLOAK_REALM_BASELINE.version,
                realmBaselineFingerprint: KEYCLOAK_REALM_BASELINE_FINGERPRINT,
                inputFingerprint: buildKeycloakSnapshotInputFingerprint(
                  managedInstance,
                  secretVersions
                ),
                status: snapshotStatus,
                plan: {
                  contractVersion: '1.0',
                  mode: 'existing',
                  overallStatus: 'ready',
                  fingerprint: 'persisted-smtp-plan',
                  generatedAt: '2026-01-01T00:00:00.000Z',
                  driftSummary: 'Nur das SMTP-Passwort fehlt.',
                  steps: [
                    {
                      stepKey: 'smtp_password',
                      title: 'SMTP-Passwort manuell setzen',
                      action: 'skip',
                      status: 'ready',
                      summary: 'SMTP-Passwort fehlt.',
                      details: {
                        applicable: true,
                        configured: false,
                        reasonCode: 'smtp_password_required',
                        actionCode: 'set_smtp_password_in_keycloak',
                      },
                    },
                  ],
                },
              },
            },
          ],
        },
      ]),
    });
    const getKeycloakStatus = vi.fn(async () => ({
      ...snapshotStatus,
      smtpPasswordConfigured: true,
    }));

    const status = await createGetKeycloakStatusHandler(
      createDeps(repository, { getKeycloakStatus })
    )('demo');

    expect(status).toEqual({
      ...snapshotStatus,
      smtpPasswordConfigured: true,
    });
    const plan = await createPlanKeycloakProvisioningHandler(
      createDeps(repository, { getKeycloakStatus })
    )('demo');
    expect(plan?.steps.find((step) => step.stepKey === 'smtp_password')).toMatchObject({
      summary: 'In Keycloak ist ein SMTP-Passwort hinterlegt.',
      details: {
        configured: true,
        reasonCode: 'smtp_password_configured',
        actionCode: 'none',
      },
    });
    expect(plan?.fingerprint).not.toBe('persisted-smtp-plan');
    if (!plan) throw new Error('expected refreshed plan');
    expect(plan.fingerprint).toBe(buildKeycloakPlanFingerprint('demo', plan));

    getKeycloakStatus.mockRejectedValueOnce(new Error('tenant-admin-unavailable'));
    await expect(
      createGetKeycloakStatusHandler(createDeps(repository, { getKeycloakStatus }))('demo')
    ).resolves.toEqual(snapshotStatus);
    expect(getKeycloakStatus).toHaveBeenCalledTimes(3);
  });

  it('ignores status snapshots from before ownership-aware role evaluation', async () => {
    const repository = createRepository({
      listKeycloakProvisioningRuns: vi.fn(async () => [
        {
          ...latestRun,
          steps: [
            {
              stepKey: 'status_snapshot',
              title: 'Status',
              status: 'done',
              summary: 'Legacy snapshot',
              details: {
                status: {
                  realmExists: true,
                  systemAdminRoleExists: true,
                  runtimeSecretSource: 'tenant',
                },
              },
            },
          ],
        },
      ]),
    });

    const status = await createGetKeycloakStatusHandler(
      createDeps(repository, { revealSecret: undefined })
    )('demo');

    expect(status).toMatchObject({
      realmExists: false,
      systemAdminRoleExists: false,
      runtimeSecretSource: 'global',
    });
  });

  it('returns null for keycloak status snapshots when the instance no longer exists', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => null),
      listKeycloakProvisioningRuns: vi.fn(async () => [
        {
          id: 'keycloak-run-1',
          instanceId: 'demo',
          mode: 'existing',
          intent: 'provision',
          overallStatus: 'succeeded',
          driftSummary: 'Done',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          steps: [
            {
              stepKey: 'status_snapshot',
              title: 'Status',
              status: 'done',
              summary: 'Snapshot vorhanden',
              details: {
                status: {
                  realmExists: true,
                },
              },
            },
          ],
        },
      ]),
    });

    const status = await createGetKeycloakStatusHandler(createDeps(repository))('demo');

    expect(status).toBeNull();
  });
});


describe('Studio-only instance deletion', () => {
  it('uses only the local repository and cache invalidation, without external reconciliation', async () => {
    const repository = createRepository({
      getInstanceById: vi.fn(async () => ({ ...baseInstance, status: 'archived' })),
      deleteInstance: vi.fn(async () => true),
    });
    const external = vi.fn(() => { throw new Error('external_mutation_forbidden'); });
    const deps = createDeps(repository, { readKeycloakStateViaProvisioner: external, provisionInstanceAuth: external, deleteProvisionedRealm: external });
    const service = createInstanceRegistryService(deps);
    expect(await service.deleteInstance({ instanceId: 'demo', expectedUpdatedAt: baseInstance.updatedAt, actorId: 'admin' })).toBe(true);
    expect(repository.deleteInstance).toHaveBeenCalledOnce();
    expect(deps.invalidateHost).toHaveBeenCalledWith(baseInstance.primaryHostname);
    expect(external).not.toHaveBeenCalled();
  });
});
