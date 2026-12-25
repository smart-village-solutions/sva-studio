import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  areAllRequirementsSatisfied: vi.fn(),
  appendRunStep: vi.fn(),
  buildKeycloakStatus: vi.fn(),
  buildFinalRunSteps: vi.fn(),
  buildMissingRealmStatus: vi.fn(),
  buildPlan: vi.fn(),
  buildPreflightChecks: vi.fn(),
  buildProvisioningInput: vi.fn(),
  toOverallPreflightStatus: vi.fn(),
}));

vi.mock('@sva/core', () => ({
  areAllInstanceKeycloakRequirementsSatisfied: state.areAllRequirementsSatisfied,
  isInstanceTenantAdminRequired: (input: {
    realmMode: 'new' | 'existing';
    tenantAdminBootstrap?: { username: string };
  }) => input.realmMode !== 'existing' || Boolean(input.tenantAdminBootstrap?.username),
}));

vi.mock('./service-keycloak-run-steps.js', () => ({
  appendRunStep: state.appendRunStep,
  buildFinalRunSteps: state.buildFinalRunSteps,
}));

vi.mock('./service-keycloak-execution-payload.js', () => ({
  buildProvisioningInput: state.buildProvisioningInput,
}));

vi.mock('./provisioning-auth-evaluation.js', () => ({
  buildKeycloakStatus: state.buildKeycloakStatus,
  buildMissingRealmStatus: state.buildMissingRealmStatus,
  buildPlan: state.buildPlan,
  buildPreflightChecks: state.buildPreflightChecks,
  toOverallPreflightStatus: state.toOverallPreflightStatus,
}));

describe('service-keycloak-execution-finalize', () => {
  beforeEach(() => {
    vi.resetModules();
    state.areAllRequirementsSatisfied.mockReset();
    state.appendRunStep.mockReset();
    state.buildKeycloakStatus.mockReset();
    state.buildFinalRunSteps.mockReset();
    state.buildMissingRealmStatus.mockReset();
    state.buildPlan.mockReset().mockReturnValue({ overallStatus: 'ready' });
    state.buildPreflightChecks.mockReset().mockReturnValue([]);
    state.buildProvisioningInput.mockReset();
    state.toOverallPreflightStatus.mockReset().mockReturnValue('ready');
  });

  it.each([true, false])(
    'adopts standard-run MFA evidence only when the expected revision/run fence succeeds (%s)',
    async (fenced) => {
      const { completeRun } = await import('./service-keycloak-execution-finalize.js');
      const repository = {
        verifyLoginMfaPolicy: vi.fn(async () => fenced),
        listProvisioningRuns: vi.fn(async () => []),
        listKeycloakProvisioningRuns: vi.fn(async () => []),
        updateKeycloakProvisioningRun: vi.fn(),
      };
      state.buildProvisioningInput.mockReturnValue({
        instanceId: 'instance-1',
        loginMfaMode: 'required',
        loginMfaRevision: 2,
      });
      state.buildFinalRunSteps.mockReturnValue([]);
      state.areAllRequirementsSatisfied.mockReturnValue(true);
      state.buildKeycloakStatus.mockReturnValue({ realmExists: true });
      const operation = completeRun(
        {
          repository,
          readKeycloakStateViaProvisioner: async () => ({
            realm: {},
            loginMfa: { aligned: true, mode: 'required' },
          }),
        } as never,
        {
          loaded: {
            instance: {
              instanceId: 'instance-1',
              status: 'active',
              realmMode: 'existing',
              loginMfaRunId: 'failed-tenant-run',
            },
          } as never,
          runId: 'standard-run',
          intent: 'provision',
        }
      );
      if (fenced) await expect(operation).resolves.toBe('succeeded');
      else await expect(operation).rejects.toThrow('login_mfa_request_superseded');
      expect(repository.verifyLoginMfaPolicy).toHaveBeenCalledWith({
        instanceId: 'instance-1',
        revision: 2,
        mode: 'required',
        runId: 'failed-tenant-run',
        evidenceRunId: 'standard-run',
      });
      if (!fenced) expect(repository.updateKeycloakProvisioningRun).not.toHaveBeenCalled();
    }
  );

  it('throws when the final Keycloak state reader is missing', async () => {
    const { completeRun } = await import('./service-keycloak-execution-finalize.js');

    await expect(
      completeRun(
        {
          repository: {} as never,
        } as never,
        {
          loaded: {
            instance: {
              instanceId: 'instance-1',
              status: 'draft',
            },
          } as never,
          runId: 'run-1',
          intent: 'provision',
        }
      )
    ).rejects.toThrow('dependency_missing_readKeycloakStateViaProvisioner');
  });

  it('marks successful runs, snapshots the status and updates the instance status', async () => {
    const { completeRun } = await import('./service-keycloak-execution-finalize.js');
    const { buildKeycloakSnapshotInputFingerprint } = await import('./provisioning-auth-policy.js');
    const { KEYCLOAK_REALM_BASELINE, KEYCLOAK_REALM_BASELINE_FINGERPRINT } =
      await import('./keycloak-realm-baseline.js');
    const status = { realmExists: true };
    const statusUpdated = {
      instanceId: 'instance-1',
      status: 'provisioning',
      realmMode: 'new',
      authRealm: 'demo',
      authClientId: 'studio-client',
      updatedAt: '2026-09-11T10:00:01.000Z',
    };
    const realmUpdated = {
      ...statusUpdated,
      realmMode: 'existing',
      updatedAt: '2026-09-11T10:00:02.000Z',
    };
    const repository = {
      verifyLoginMfaPolicy: vi.fn(async () => true),
      listProvisioningRuns: vi.fn().mockResolvedValue([]),
      setInstanceRealmMode: vi.fn().mockResolvedValue(realmUpdated),
      setInstanceStatus: vi.fn().mockResolvedValue(statusUpdated),
      updateKeycloakProvisioningRun: vi.fn().mockResolvedValue(undefined),
    };

    state.buildProvisioningInput.mockReturnValue({
      instanceId: 'instance-1',
      authClientId: 'studio-client',
      tenantAdminClient: { clientId: 'tenant-admin' },
    });
    state.buildFinalRunSteps.mockReturnValue([
      {
        stepKey: 'roles',
        title: 'Rollen',
        ok: true,
        summary: 'ok',
        details: { scope: 'roles' },
      },
      {
        stepKey: 'smtp_password',
        title: 'SMTP-Passwort manuell setzen',
        ok: true,
        status: 'pending',
        summary: 'manuell offen',
      },
    ]);
    state.areAllRequirementsSatisfied.mockReturnValue(true);
    state.buildKeycloakStatus.mockReturnValue(status);
    state.appendRunStep.mockResolvedValue(undefined);
    const tenantAdminServiceAccess = {
      defaultRealmRoleId: 'default-id',
      defaultRealmRoleAssigned: false,
      rolesSafe: true,
      directRoleNames: [],
      effectiveRoleNames: [],
      adminApiScope: { id: 'api-scope', assigned: true },
    };
    const finalState = {
      loginMfa: { aligned: true, mode: 'optional' },
      realm: { realm: 'demo' },
      tenantAdminServiceAccess,
    };
    const pluginOidcClients = [
      {
        contractVersion: '1.0' as const,
        pluginId: 'ssf',
        clientId: 'ssf',
        audience: 'ssf',
        enabled: false as const,
      },
    ];
    const readKeycloakStateViaProvisioner = vi.fn().mockResolvedValue(finalState);
    const probeTenantIamAccess = vi.fn().mockResolvedValue({ status: 'ready' });
    const result = await completeRun(
      {
        repository: repository as never,
        readKeycloakStateViaProvisioner,
        probeTenantIamAccess,
      } as never,
      {
        loaded: {
          instance: {
            instanceId: 'instance-1',
            status: 'draft',
            realmMode: 'new',
            authClientId: 'studio-client',
            tenantAdminClient: { clientId: 'tenant-admin' },
          },
          tenantAdminClientSecret: 'test-tenant-client-secret',
        } as never,
        runId: 'run-1',
        requestId: 'request-1',
        actorId: 'actor-1',
        intent: 'provision',
        tenantAdminTemporaryPassword: 'temp-secret',
        pluginOidcClients,
      }
    );

    expect(result).toBe('succeeded');
    expect(probeTenantIamAccess).toHaveBeenCalledWith({
      instanceId: 'instance-1',
      authClientId: 'studio-client',
      tenantAdminClientSecret: 'test-tenant-client-secret',
      actorId: 'actor-1',
      requestId: 'request-1',
    });
    expect(probeTenantIamAccess.mock.invocationCallOrder[0]).toBeLessThan(
      repository.updateKeycloakProvisioningRun.mock.invocationCallOrder[0] ?? 0
    );
    expect(readKeycloakStateViaProvisioner).toHaveBeenCalledOnce();
    expect(state.buildKeycloakStatus).toHaveBeenCalledWith(
      expect.objectContaining({ state: finalState })
    );
    expect(state.buildPreflightChecks).toHaveBeenCalledWith(
      expect.objectContaining({ state: finalState })
    );
    expect(state.buildPlan).toHaveBeenCalledWith(
      expect.objectContaining({
        state: finalState,
        pluginOidcClients,
        realmBaselineApplicable: true,
      })
    );
    expect(state.buildProvisioningInput).toHaveBeenCalled();
    expect(state.appendRunStep).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      expect.objectContaining({
        runId: 'run-1',
        stepKey: 'status_snapshot',
        status: 'done',
        details: {
          policyVersion: 3,
          authRealm: realmUpdated.authRealm,
          authClientId: realmUpdated.authClientId,
          realmBaselineVersion: KEYCLOAK_REALM_BASELINE.version,
          realmBaselineFingerprint: KEYCLOAK_REALM_BASELINE_FINGERPRINT,
          inputFingerprint: buildKeycloakSnapshotInputFingerprint(
            realmUpdated as never,
            undefined,
            pluginOidcClients
          ),
          status,
          preflight: expect.objectContaining({ overallStatus: 'ready' }),
          plan: { overallStatus: 'ready' },
        },
      })
    );
    expect(state.buildFinalRunSteps).toHaveBeenCalledWith({
      status,
      intent: 'provision',
      usedTemporaryPassword: true,
      requireTenantAdmin: true,
      requireRealmBaseline: true,
      tenantAdminServiceAccess,
    });
    expect(repository.setInstanceStatus).toHaveBeenCalledWith({
      instanceId: 'instance-1',
      status: 'provisioning',
      actorId: 'actor-1',
      requestId: 'request-1',
    });
    expect(repository.setInstanceRealmMode).toHaveBeenCalledWith({
      instanceId: 'instance-1',
      realmMode: 'existing',
      actorId: 'actor-1',
      requestId: 'request-1',
    });
    expect(repository.updateKeycloakProvisioningRun).toHaveBeenCalledWith({
      runId: 'run-1',
      overallStatus: 'succeeded',
      driftSummary: 'Provisioning erfolgreich abgeschlossen.',
    });
    expect(repository.updateKeycloakProvisioningRun.mock.invocationCallOrder[0]).toBeLessThan(
      repository.setInstanceRealmMode.mock.invocationCallOrder[0] ?? 0
    );
    expect(state.appendRunStep).toHaveBeenNthCalledWith(
      3,
      expect.anything(),
      expect.objectContaining({ stepKey: 'smtp_password', status: 'pending' })
    );
  });

  it('does not complete a new realm when the tenant client cannot access its Admin API', async () => {
    const { completeRun } = await import('./service-keycloak-execution-finalize.js');
    state.buildProvisioningInput.mockReturnValue({
      instanceId: 'instance-1',
      authClientId: 'studio-client',
      tenantAdminClient: { clientId: 'tenant-admin' },
    });
    state.buildFinalRunSteps.mockReturnValue([]);
    state.areAllRequirementsSatisfied.mockReturnValue(true);
    const repository = {
      listProvisioningRuns: vi.fn().mockResolvedValue([]),
      setInstanceRealmMode: vi.fn(),
      updateKeycloakProvisioningRun: vi.fn(),
    };
    const probeTenantIamAccess = vi.fn().mockResolvedValue({ status: 'blocked' });
    await expect(
      completeRun(
        {
          repository,
          probeTenantIamAccess,
          readKeycloakStateViaProvisioner: vi.fn().mockResolvedValue({
            realm: { realm: 'demo' },
            loginMfa: { aligned: true, mode: 'optional' },
          }),
        } as never,
        {
          loaded: {
            instance: {
              instanceId: 'instance-1',
              realmMode: 'new',
              authClientId: 'studio-client',
              tenantAdminClient: { clientId: 'tenant-admin' },
            },
            tenantAdminClientSecret: 'test-tenant-client-secret',
          } as never,
          runId: 'run-1',
          intent: 'provision',
        }
      )
    ).rejects.toThrow('tenant_iam_access_not_ready');
    expect(repository.setInstanceRealmMode).not.toHaveBeenCalled();
    expect(repository.updateKeycloakProvisioningRun).not.toHaveBeenCalled();
  });

  it.each(['provision', 'reset_tenant_admin'] as const)(
    'requires isolated, readable service-account rights at completion for %s',
    async (intent) => {
      const { completeRun } = await import('./service-keycloak-execution-finalize.js');
      const actualSteps = await vi.importActual<typeof import('./service-keycloak-run-steps.js')>(
        './service-keycloak-run-steps.js'
      );
      state.buildFinalRunSteps.mockImplementation(actualSteps.buildFinalRunSteps);
      state.areAllRequirementsSatisfied.mockReturnValue(true);
      state.buildKeycloakStatus.mockReturnValue({
        realmExists: true,
        clientExists: true,
        tenantAdminClientExists: true,
        redirectUrisMatch: true,
        logoutUrisMatch: true,
        webOriginsMatch: true,
        clientSecretAligned: true,
        tenantAdminClientSecretAligned: true,
        systemAdminRoleExists: true,
        tenantAdminHasSystemAdmin: true,
        tenantAdminExists: true,
        userProfileBaselineAligned: true,
      });
      state.buildProvisioningInput.mockReturnValue({
        instanceId: 'instance-1',
        tenantAdminClient: { clientId: 'studio-admin' },
      });
      for (const access of [
        undefined,
        null,
        {
          defaultRealmRoleId: 'default-id',
          defaultRealmRoleAssigned: true,
          rolesSafe: true,
          directRoleNames: [],
          effectiveRoleNames: [],
        },
        {
          defaultRealmRoleId: 'default-id',
          defaultRealmRoleAssigned: false,
          rolesSafe: false,
          directRoleNames: [],
          effectiveRoleNames: [],
        },
        {
          defaultRealmRoleId: 'default-id',
          defaultRealmRoleAssigned: false,
          adminApiScope: { id: 'admin-api-scope', assigned: false },
          rolesSafe: true,
          directRoleNames: [],
          effectiveRoleNames: [],
        },
        {
          defaultRealmRoleId: 'default-id',
          defaultRealmRoleAssigned: false,
          rolesSafe: true,
          directRoleNames: [],
          effectiveRoleNames: [],
        },
      ]) {
        const repository = {
          verifyLoginMfaPolicy: vi.fn(async () => true),
          listProvisioningRuns: vi.fn(async () => []),
          listKeycloakProvisioningRuns: vi.fn(async () => []),
          updateKeycloakProvisioningRun: vi.fn(),
          setInstanceStatus: vi.fn(),
        };
        const result = await completeRun(
          {
            repository,
            readKeycloakStateViaProvisioner: vi.fn(async () => ({
              loginMfa: { aligned: true, mode: 'optional' },
              realm: { realm: 'demo' },
              tenantAdminServiceAccess: access,
            })),
          } as never,
          {
            loaded: {
              instance: {
                instanceId: 'instance-1',
                realmMode: 'existing',
                status: 'requested',
                tenantAdminClient: { clientId: 'studio-admin' },
              },
            } as never,
            runId: 'run-1',
            requestId: 'req-1',
            actorId: 'actor-1',
            intent,
            tenantAdminTemporaryPassword: 'test-only-password',
          }
        );
        const safe = Boolean(
          access &&
          !access.defaultRealmRoleAssigned &&
          access.rolesSafe &&
          access.adminApiScope?.assigned !== false
        );
        expect(result).toBe(safe ? 'succeeded' : 'failed');
        if (!safe) expect(repository.setInstanceStatus).not.toHaveBeenCalled();
        expect(state.buildFinalRunSteps).toHaveBeenLastCalledWith(
          expect.objectContaining({ tenantAdminServiceAccess: access ?? null })
        );
      }
    }
  );

  it('completes an existing realm secret rotation and resumes its parent run', async () => {
    const { completeRun } = await import('./service-keycloak-execution-finalize.js');
    const status = {
      realmExists: true,
      systemAdminRoleExists: true,
      tenantAdminExists: false,
      tenantAdminHasSystemAdmin: false,
    };
    const repository = {
      verifyLoginMfaPolicy: vi.fn(async () => true),
      listProvisioningRuns: vi.fn().mockResolvedValue([]),
      listKeycloakProvisioningRuns: vi.fn().mockResolvedValue([]),
      setInstanceStatus: vi.fn(),
      updateKeycloakProvisioningRun: vi.fn().mockResolvedValue(undefined),
      completeProvisioningRemediation: vi.fn().mockResolvedValue(undefined),
    };
    state.buildProvisioningInput.mockReturnValue({ payload: 'provisioning' });
    state.buildFinalRunSteps.mockReturnValue([
      { stepKey: 'roles', title: 'Rollen', ok: true, summary: 'ok' },
    ]);
    state.areAllRequirementsSatisfied.mockImplementation(
      (candidate, options) =>
        options?.requireTenantAdmin === false ||
        (candidate.tenantAdminExists && candidate.tenantAdminHasSystemAdmin)
    );
    state.buildKeycloakStatus.mockReturnValue(status);
    state.appendRunStep.mockResolvedValue(undefined);

    await expect(
      completeRun(
        {
          repository: repository as never,
          readKeycloakStateViaProvisioner: vi
            .fn()
            .mockResolvedValue({
              loginMfa: { aligned: true, mode: 'optional' },
              realm: { realm: 'demo' },
            }),
        } as never,
        {
          loaded: {
            instance: {
              instanceId: 'instance-imported',
              status: 'active',
              realmMode: 'existing',
              tenantAdminBootstrap: undefined,
            },
          } as never,
          runId: 'run-role-repair',
          intent: 'rotate_client_secret',
        }
      )
    ).resolves.toBe('succeeded');

    expect(state.buildFinalRunSteps).toHaveBeenCalledWith({
      status,
      intent: 'rotate_client_secret',
      usedTemporaryPassword: false,
      requireTenantAdmin: false,
      requireRealmBaseline: false,
    });
    expect(state.areAllRequirementsSatisfied).toHaveBeenCalledWith(status, {
      requireTenantAdmin: false,
    });
    expect(repository.updateKeycloakProvisioningRun).toHaveBeenCalledWith(
      expect.objectContaining({ overallStatus: 'succeeded' })
    );
    expect(repository.completeProvisioningRemediation).toHaveBeenCalledWith({
      instanceId: 'instance-imported',
      childKeycloakRunId: 'run-role-repair',
      succeeded: true,
    });
  });

  it('keeps the realm baseline applicable after a managed realm transitioned to existing', async () => {
    const { completeRun } = await import('./service-keycloak-execution-finalize.js');
    const { buildKeycloakSnapshotInputFingerprint } = await import('./provisioning-auth-policy.js');
    const { KEYCLOAK_REALM_BASELINE, KEYCLOAK_REALM_BASELINE_FINGERPRINT } =
      await import('./keycloak-realm-baseline.js');
    const instance = {
      instanceId: 'managed-instance',
      status: 'active',
      realmMode: 'existing',
      authRealm: 'managed-realm',
      authClientId: 'studio-client',
    } as const;
    const repository = {
      verifyLoginMfaPolicy: vi.fn(async () => true),
      listProvisioningRuns: vi.fn().mockResolvedValue([]),
      listKeycloakProvisioningRuns: vi.fn().mockResolvedValue([
        {
          mode: 'new',
          overallStatus: 'succeeded',
          steps: [
            { stepKey: 'realm_baseline', status: 'done' },
            {
              stepKey: 'status_snapshot',
              status: 'done',
              details: {
                policyVersion: 3,
                authRealm: instance.authRealm,
                authClientId: instance.authClientId,
                realmBaselineVersion: KEYCLOAK_REALM_BASELINE.version,
                realmBaselineFingerprint: KEYCLOAK_REALM_BASELINE_FINGERPRINT,
                inputFingerprint: buildKeycloakSnapshotInputFingerprint(instance as never),
              },
            },
          ],
        },
      ]),
      setInstanceStatus: vi.fn(),
      updateKeycloakProvisioningRun: vi.fn().mockResolvedValue(undefined),
    };
    const status = { realmExists: true };
    state.buildProvisioningInput.mockReturnValue({ payload: 'provisioning' });
    state.buildFinalRunSteps.mockReturnValue([
      { stepKey: 'realm_baseline', title: 'Realm-Baseline', ok: true, summary: 'ok' },
    ]);
    state.areAllRequirementsSatisfied.mockReturnValue(true);
    state.buildKeycloakStatus.mockReturnValue(status);
    state.appendRunStep.mockResolvedValue(undefined);

    await expect(
      completeRun(
        {
          repository: repository as never,
          readKeycloakStateViaProvisioner: vi
            .fn()
            .mockResolvedValue({
              loginMfa: { aligned: true, mode: 'optional' },
              realm: { realm: 'demo' },
            }),
        } as never,
        {
          loaded: {
            instance,
          } as never,
          runId: 'later-keycloak-run',
          intent: 'provision',
        }
      )
    ).resolves.toBe('succeeded');

    expect(state.buildFinalRunSteps).toHaveBeenCalledWith(
      expect.objectContaining({ requireRealmBaseline: true })
    );
    expect(state.buildPlan).toHaveBeenCalledWith(
      expect.objectContaining({ realmBaselineApplicable: true })
    );
  });

  it('marks failed runs without changing already active instances', async () => {
    const { completeRun } = await import('./service-keycloak-execution-finalize.js');
    const repository = {
      verifyLoginMfaPolicy: vi.fn(async () => true),
      listProvisioningRuns: vi.fn().mockResolvedValue([]),
      listKeycloakProvisioningRuns: vi.fn().mockResolvedValue([]),
      setInstanceStatus: vi.fn().mockResolvedValue(undefined),
      updateKeycloakProvisioningRun: vi.fn().mockResolvedValue(undefined),
    };

    state.buildProvisioningInput.mockReturnValue({ payload: 'provisioning' });
    state.buildFinalRunSteps.mockReturnValue([
      {
        stepKey: 'roles',
        title: 'Rollen',
        ok: false,
        summary: 'drift',
        details: { scope: 'roles' },
      },
    ]);
    state.areAllRequirementsSatisfied.mockReturnValue(false);
    state.buildMissingRealmStatus.mockReturnValue({ realmExists: false });
    state.appendRunStep.mockResolvedValue(undefined);

    const result = await completeRun(
      {
        repository: repository as never,
        readKeycloakStateViaProvisioner: vi.fn().mockResolvedValue({ realm: null }),
      } as never,
      {
        loaded: {
          instance: {
            instanceId: 'instance-2',
            status: 'active',
          },
        } as never,
        runId: 'run-2',
        intent: 'reset_tenant_admin',
      }
    );

    expect(result).toBe('failed');
    expect(repository.setInstanceStatus).not.toHaveBeenCalled();
    expect(repository.updateKeycloakProvisioningRun).toHaveBeenCalledWith({
      runId: 'run-2',
      overallStatus: 'failed',
      driftSummary: 'Provisioning abgeschlossen, aber einzelne Sollzustände weichen weiterhin ab.',
    });
    expect(state.appendRunStep).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      expect.objectContaining({
        runId: 'run-2',
        stepKey: 'roles',
        status: 'failed',
      })
    );
  });

  it('does not complete provisioning while an aggregated Keycloak requirement drifts', async () => {
    const { completeRun } = await import('./service-keycloak-execution-finalize.js');
    const repository = {
      verifyLoginMfaPolicy: vi.fn(async () => true),
      listProvisioningRuns: vi.fn().mockResolvedValue([]),
      setInstanceRealmMode: vi.fn(),
      setInstanceStatus: vi.fn(),
      updateKeycloakProvisioningRun: vi.fn().mockResolvedValue(undefined),
    };
    state.buildProvisioningInput.mockReturnValue({ payload: 'provisioning' });
    state.buildFinalRunSteps.mockReturnValue([
      { stepKey: 'status', title: 'Status', ok: true, summary: 'ok' },
    ]);
    state.areAllRequirementsSatisfied.mockReturnValue(false);
    state.buildKeycloakStatus.mockReturnValue({ pluginOidcClientsAligned: false });
    state.appendRunStep.mockResolvedValue(undefined);

    await expect(
      completeRun(
        {
          repository: repository as never,
          readKeycloakStateViaProvisioner: vi
            .fn()
            .mockResolvedValue({
              loginMfa: { aligned: true, mode: 'optional' },
              realm: { realm: 'demo' },
            }),
        } as never,
        {
          loaded: {
            instance: { instanceId: 'instance-2', status: 'draft', realmMode: 'new' },
          } as never,
          runId: 'run-plugin-drift',
          intent: 'provision',
        }
      )
    ).resolves.toBe('failed');
    expect(repository.setInstanceRealmMode).not.toHaveBeenCalled();
    expect(repository.setInstanceStatus).not.toHaveBeenCalled();
    expect(state.appendRunStep).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ stepKey: 'status_snapshot' })
    );
  });

  it('does not let a late child completion revive a failed parent run', async () => {
    const { completeRun } = await import('./service-keycloak-execution-finalize.js');
    const repository = {
      verifyLoginMfaPolicy: vi.fn(async () => true),
      listProvisioningRuns: vi.fn().mockResolvedValue([
        {
          childKeycloakRunId: 'run-late-child',
          status: 'failed',
        },
      ]),
      setInstanceRealmMode: vi.fn(),
      setInstanceStatus: vi.fn(),
      updateKeycloakProvisioningRun: vi.fn(),
    };
    state.buildProvisioningInput.mockReturnValue({ payload: 'provisioning' });
    state.buildFinalRunSteps.mockReturnValue([
      { stepKey: 'status', title: 'Status', ok: true, summary: 'ok' },
    ]);
    state.areAllRequirementsSatisfied.mockReturnValue(true);
    state.buildKeycloakStatus.mockReturnValue({ realmExists: true });

    await expect(
      completeRun(
        {
          repository: repository as never,
          readKeycloakStateViaProvisioner: vi
            .fn()
            .mockResolvedValue({
              loginMfa: { aligned: true, mode: 'optional' },
              realm: { realm: 'demo' },
            }),
        } as never,
        {
          loaded: {
            instance: { instanceId: 'instance-late', status: 'failed', realmMode: 'new' },
          } as never,
          runId: 'run-late-child',
          intent: 'provision',
        }
      )
    ).rejects.toThrow('keycloak_parent_provisioning_run_inactive');
    expect(repository.setInstanceRealmMode).not.toHaveBeenCalled();
    expect(repository.setInstanceStatus).not.toHaveBeenCalled();
  });

  it('keeps reset_tenant_admin runs successful when unrelated client drift remains', async () => {
    const { completeRun } = await import('./service-keycloak-execution-finalize.js');
    const status = {
      realmExists: true,
      clientExists: true,
      redirectUrisMatch: false,
      logoutUrisMatch: false,
      webOriginsMatch: false,
      clientSecretAligned: false,
      tenantAdminClientExists: false,
      tenantAdminClientSecretAligned: false,
      tenantAdminHasSystemAdmin: true,
      tenantAdminExists: true,
    };
    const repository = {
      verifyLoginMfaPolicy: vi.fn(async () => true),
      listProvisioningRuns: vi.fn().mockResolvedValue([]),
      setInstanceRealmMode: vi.fn().mockResolvedValue(undefined),
      setInstanceStatus: vi.fn().mockResolvedValue(undefined),
      updateKeycloakProvisioningRun: vi.fn().mockResolvedValue(undefined),
    };

    state.buildProvisioningInput.mockReturnValue({ payload: 'provisioning' });
    state.buildFinalRunSteps.mockReturnValue([
      {
        stepKey: 'realm',
        title: 'Realm bearbeiten',
        ok: true,
        summary: 'ok',
      },
      {
        stepKey: 'roles',
        title: 'Realm-Rollen sicherstellen',
        ok: true,
        summary: 'ok',
      },
      {
        stepKey: 'tenant_admin',
        title: 'Tenant-Admin sicherstellen',
        ok: true,
        summary: 'ok',
      },
      {
        stepKey: 'tenant_admin_password',
        title: 'Temporäres Passwort setzen',
        ok: true,
        summary: 'ok',
      },
    ]);
    state.areAllRequirementsSatisfied.mockReturnValue(false);
    state.buildKeycloakStatus.mockReturnValue(status);
    state.appendRunStep.mockResolvedValue(undefined);

    const result = await completeRun(
      {
        repository: repository as never,
        readKeycloakStateViaProvisioner: vi
          .fn()
          .mockResolvedValue({
            loginMfa: { aligned: true, mode: 'optional' },
            realm: { realm: 'demo' },
          }),
      } as never,
      {
        loaded: {
          instance: {
            instanceId: 'instance-3',
            status: 'draft',
            realmMode: 'new',
          },
        } as never,
        runId: 'run-3',
        requestId: 'request-3',
        actorId: 'actor-3',
        intent: 'reset_tenant_admin',
        tenantAdminTemporaryPassword: 'tmp-password',
      }
    );

    expect(result).toBe('succeeded');
    expect(repository.setInstanceStatus).toHaveBeenCalledWith({
      instanceId: 'instance-3',
      status: 'provisioning',
      actorId: 'actor-3',
      requestId: 'request-3',
    });
    expect(repository.setInstanceRealmMode).not.toHaveBeenCalled();
    expect(repository.updateKeycloakProvisioningRun).toHaveBeenCalledWith({
      runId: 'run-3',
      overallStatus: 'succeeded',
      driftSummary: 'Provisioning erfolgreich abgeschlossen.',
    });
  });
});
