import { describe, expect, it, vi } from 'vitest';
import type { InstanceRegistryRepository, SqlExecutor } from '@sva/data-repositories';

const logger = vi.hoisted(() => ({ error: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn() }));

vi.mock('@sva/server-runtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/server-runtime')>()),
  createSdkLogger: () => logger,
}));

import { classifyDatabaseError } from './database-errors.js';
import {
  createInstanceRegistryRuntime,
  withInstanceRegistryRepository,
  type InstanceRegistryQueryClient,
} from './runtime-wiring.js';

const createClient = (): InstanceRegistryQueryClient => ({
  query: vi.fn(async () => ({ rowCount: 1, rows: [{ id: 'row-1' }] })),
  release: vi.fn(),
});

describe('runtime wiring', () => {
  it('releases the unscoped client and propagates a repository work failure', async () => {
    const client = createClient();
    const failure = new Error('repository work failed');
    const deps = {
      resolvePool: () => ({ connect: async () => client }),
      createRepository: () => ({}) as InstanceRegistryRepository,
    };

    await expect(
      withInstanceRegistryRepository(deps, async () => {
        throw failure;
      })
    ).rejects.toBe(failure);
    expect(client.release).toHaveBeenCalledOnce();
    expect(client.query).not.toHaveBeenCalled();
  });
  it('creates repositories from connected SQL executors and always releases clients', async () => {
    const client = createClient();
    const repository = { marker: 'repository' } as unknown as InstanceRegistryRepository;
    let capturedExecutor: SqlExecutor | undefined;
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => client }),
      createRepository: (executor) => {
        capturedExecutor = executor;
        return repository;
      },
      serviceDeps: {
        invalidateHost: vi.fn(),
      },
    });

    const result = await runtime.withRegistryRepository(async (resolvedRepository) => {
      await capturedExecutor?.execute({ text: 'select 1', values: ['demo'] });
      return resolvedRepository;
    });

    expect(result).toBe(repository);
    expect(client.query).toHaveBeenCalledWith('select 1', ['demo']);
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('fails early when the IAM database pool is not configured', async () => {
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => null,
      createRepository: vi.fn(),
      serviceDeps: {
        invalidateHost: vi.fn(),
      },
    });

    const failure = await runtime.withRegistryRepository(async () => null).catch((error) => error);

    expect(failure).toEqual(new Error('IAM database not configured'));
    expect(classifyDatabaseError(failure)?.details).toMatchObject({
      reason_code: 'database_not_configured',
    });
  });

  it.each([
    [
      'unscoped',
      (runtime: ReturnType<typeof createInstanceRegistryRuntime>) =>
        runtime.withRegistryRepository(async () => null),
    ],
    [
      'scoped',
      (runtime: ReturnType<typeof createInstanceRegistryRuntime>) =>
        runtime.withScopedRegistryRepository('tenant-a', async () => null),
    ],
  ])('marks %s pool connect failures as database connection failures', async (_scope, run) => {
    const refused = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => Promise.reject(refused) }),
      createRepository: vi.fn(),
      serviceDeps: { invalidateHost: vi.fn() },
    });

    await expect(run(runtime)).rejects.toBe(refused);
    expect(classifyDatabaseError(refused)?.details).toMatchObject({
      reason_code: 'database_connection_failed',
    });
  });

  it('uses dedicated provisioning worker service dependencies when supplied', async () => {
    const repository = { marker: 'repository' } as unknown as InstanceRegistryRepository;
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => createClient() }),
      createRepository: () => repository,
      serviceDeps: {
        invalidateHost: vi.fn(),
      },
      provisioningWorkerServiceDeps: {
        invalidateHost: vi.fn(),
        protectSecret: vi.fn((value) => value ?? null),
      },
    });

    const deps = await runtime.withRegistryProvisioningWorkerDeps(
      async (resolvedDeps) => resolvedDeps
    );

    expect(deps.repository).toBe(repository);
    expect(deps.protectSecret?.('secret', 'aad')).toBe('secret');
  });

  it('creates scoped repositories inside an instance transaction boundary', async () => {
    const client = createClient();
    const repository = { marker: 'repository' } as unknown as InstanceRegistryRepository;
    let capturedExecutor: SqlExecutor | undefined;
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => client }),
      createRepository: (executor) => {
        capturedExecutor = executor;
        return repository;
      },
      serviceDeps: {
        invalidateHost: vi.fn(),
      },
    });

    const result = await runtime.withScopedRegistryRepository(
      'tenant-a',
      async (resolvedRepository) => {
        await capturedExecutor?.execute({ text: 'select 1', values: ['demo'] });
        return resolvedRepository;
      }
    );

    expect(result).toBe(repository);
    expect(client.query).toHaveBeenNthCalledWith(1, 'BEGIN');
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0));',
      ['tenant-a']
    );
    expect(client.query).toHaveBeenNthCalledWith(3, 'SET LOCAL ROLE iam_app;');
    expect(client.query).toHaveBeenNthCalledWith(4, 'SELECT set_config($1, $2, true);', [
      'app.instance_id',
      'tenant-a',
    ]);
    expect(client.query).toHaveBeenNthCalledWith(5, 'select 1', ['demo']);
    expect(client.query).toHaveBeenNthCalledWith(6, 'COMMIT');
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('persists create-side instance and parent-run writes in one locked transaction', async () => {
    const client = createClient();
    const repository = {} as InstanceRegistryRepository;
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => client }),
      createRepository: () => repository,
      serviceDeps: { invalidateHost: vi.fn() },
    });

    await runtime.withRegistryCreateService('tenant-a', async () => {
      await client.query('insert instance');
      await client.query('insert parent run');
      return 'created';
    });

    expect(client.query).toHaveBeenNthCalledWith(1, 'BEGIN');
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0));',
      ['tenant-a']
    );
    expect(client.query).toHaveBeenNthCalledWith(3, 'SET LOCAL ROLE iam_app;');
    expect(client.query).toHaveBeenNthCalledWith(4, 'SELECT set_config($1, $2, true);', [
      'app.instance_id',
      'tenant-a',
    ]);
    expect(client.query).toHaveBeenNthCalledWith(5, 'insert instance');
    expect(client.query).toHaveBeenNthCalledWith(6, 'insert parent run');
    expect(client.query).toHaveBeenNthCalledWith(7, 'COMMIT');
  });

  it.each([
    ['after the instance insert', ['insert instance']],
    ['after IAM preparation', ['insert instance', 'prepare IAM']],
    [
      'during provisioning artifact creation',
      ['insert instance', 'prepare IAM', 'create artifacts'],
    ],
  ])('rolls back the complete create lifecycle when it fails %s', async (_description, steps) => {
    const client = createClient();
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => client }),
      createRepository: () => ({}) as InstanceRegistryRepository,
      serviceDeps: { invalidateHost: vi.fn() },
    });

    await expect(
      runtime.withRegistryCreateService('tenant-a', async () => {
        for (const step of steps) await client.query(step);
        throw new Error('create lifecycle failed');
      })
    ).rejects.toThrow('create lifecycle failed');

    expect(client.query).toHaveBeenLastCalledWith('ROLLBACK');
    expect(client.query).not.toHaveBeenCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('keeps the original failure when the rollback fails on a lost connection', async () => {
    const client = createClient();
    vi.mocked(client.query).mockImplementation(async (sql: string) => {
      if (sql === 'ROLLBACK') throw new Error('Client has encountered a connection error');
      return { rowCount: 1, rows: [] };
    });
    const terminated = Object.assign(new Error('terminating connection'), { code: '57P01' });
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => client }),
      createRepository: () => ({}) as InstanceRegistryRepository,
      serviceDeps: { invalidateHost: vi.fn() },
    });

    await expect(
      runtime.withScopedRegistryRepository('tenant-a', async () => {
        throw terminated;
      })
    ).rejects.toBe(terminated);
    expect(client.release).toHaveBeenCalledOnce();
    expect(client.release).toHaveBeenCalledWith(true);
    expect(logger.error).toHaveBeenCalledWith(
      'instance_registry_transaction_rollback_failed',
      expect.objectContaining({
        error_code: 'transaction_rollback_failed',
        instance_id: 'tenant-a',
      })
    );
  });

  it('logs the provider code of a failed rollback', async () => {
    const client = createClient();
    vi.mocked(client.query).mockImplementation(async (sql: string) => {
      if (sql === 'ROLLBACK') throw Object.assign(new Error('admin shutdown'), { code: '57P01' });
      return { rowCount: 1, rows: [] };
    });
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => client }),
      createRepository: () => ({}) as InstanceRegistryRepository,
      serviceDeps: { invalidateHost: vi.fn() },
    });

    await expect(
      runtime.withScopedRegistryRepository('tenant-a', async () => {
        throw new Error('work failed');
      })
    ).rejects.toThrow('work failed');
    expect(logger.error).toHaveBeenCalledWith(
      'instance_registry_transaction_rollback_failed',
      expect.objectContaining({ error_code: '57P01' })
    );
  });

  it('serializes provisioning worker work in the scoped instance transaction', async () => {
    const client = createClient();
    const realmAssignments = [{ instanceId: 'tenant-a', authRealm: 'realm-a' }];
    const globalRepository = {
      listInstances: vi.fn().mockResolvedValue(realmAssignments),
    } as unknown as InstanceRegistryRepository;
    const scopedRepository = {
      listInstances: vi.fn().mockRejectedValue(new Error('tenant-scoped list must not be used')),
    } as unknown as InstanceRegistryRepository;
    const createRepository = vi
      .fn<(executor: SqlExecutor) => InstanceRegistryRepository>()
      .mockReturnValueOnce(globalRepository)
      .mockReturnValueOnce(scopedRepository);
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => client }),
      createRepository,
      serviceDeps: { invalidateHost: vi.fn() },
    });

    await runtime.withRegistryProvisioningWorkerDeps((workerDeps) =>
      workerDeps.withInstanceProvisioningLock?.('tenant-a', async (lockedDeps) => {
        await expect(lockedDeps.listProvisioningRealmAssignments?.()).resolves.toEqual(
          realmAssignments
        );
        return 'done';
      })
    );

    expect(globalRepository.listInstances).toHaveBeenCalledOnce();
    expect(scopedRepository.listInstances).not.toHaveBeenCalled();
    expect(client.query).toHaveBeenNthCalledWith(1, 'BEGIN');
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0));',
      ['tenant-a']
    );
    expect(client.query).toHaveBeenNthCalledWith(3, 'SET LOCAL ROLE iam_app;');
    expect(client.query).toHaveBeenNthCalledWith(4, 'SELECT set_config($1, $2, true);', [
      'app.instance_id',
      'tenant-a',
    ]);
    expect(client.query).toHaveBeenNthCalledWith(5, 'COMMIT');
  });

  it('runs activation follow-up only after the scoped transaction commits', async () => {
    const events: string[] = [];
    const client = createClient();
    vi.mocked(client.query).mockImplementation(async (text) => {
      events.push(text);
      return { rowCount: 1, rows: [{ id: 'row-1' }] };
    });
    const afterModuleActivationPolicyReconcile = vi.fn(async () => {
      events.push('follow-up');
    });
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => client }),
      createRepository: () => ({}) as InstanceRegistryRepository,
      serviceDeps: {
        invalidateHost: vi.fn(),
      },
      afterModuleActivationPolicyReconcile,
    });

    await runtime.withScopedRegistryService('tenant-a', async () => 'done');

    expect(events.indexOf('follow-up')).toBeGreaterThan(events.indexOf('COMMIT'));
    expect(afterModuleActivationPolicyReconcile).toHaveBeenCalledWith({
      instanceId: 'tenant-a',
      changedModuleIds: [],
    });
  });

  it('does not reject a committed scoped mutation when its activation follow-up fails', async () => {
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => createClient() }),
      createRepository: () => ({}) as InstanceRegistryRepository,
      serviceDeps: {
        invalidateHost: vi.fn(),
      },
      afterModuleActivationPolicyReconcile: vi.fn(async () => {
        throw new Error('queue unavailable');
      }),
    });

    await expect(
      runtime.withScopedRegistryService('tenant-a', async () => 'committed')
    ).resolves.toBe('committed');
  });

  it('awaits and propagates an activation follow-up when the caller requires convergence', async () => {
    const afterModuleActivationPolicyReconcile = vi.fn(async () => {
      throw new Error('queue unavailable');
    });
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => createClient() }),
      createRepository: () => ({}) as InstanceRegistryRepository,
      serviceDeps: {
        invalidateHost: vi.fn(),
      },
      afterModuleActivationPolicyReconcile,
    });

    await expect(
      runtime.withScopedRegistryService('tenant-a', async () => 'committed', {
        awaitActivationPolicyFollowUp: true,
      })
    ).rejects.toThrow('queue unavailable');
  });

  it('skips activation reconciliation and follow-up when the locked guard rejects it', async () => {
    const afterModuleActivationPolicyReconcile = vi.fn();
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => createClient() }),
      createRepository: () => ({}) as InstanceRegistryRepository,
      serviceDeps: {
        invalidateHost: vi.fn(),
      },
      afterModuleActivationPolicyReconcile,
    });
    const work = vi.fn(async () => 'skipped');

    await expect(
      runtime.withScopedRegistryService('tenant-a', work, {
        shouldReconcileActivationPolicies: async () => false,
        awaitActivationPolicyFollowUp: true,
      })
    ).resolves.toBe('skipped');

    expect(work).toHaveBeenCalledOnce();
    expect(afterModuleActivationPolicyReconcile).not.toHaveBeenCalled();
  });

  it('runs the post-commit follow-up for activation reconciliation performed inside the work', async () => {
    const events: string[] = [];
    const client = createClient();
    vi.mocked(client.query).mockImplementation(async (text) => {
      events.push(text);
      return { rowCount: 1, rows: [{ id: 'row-1' }] };
    });
    const repository = {
      reconcileModuleActivationPolicies: vi.fn(async () => ({
        changedModuleIds: ['events'],
        conflictModuleIds: [],
        unchangedModuleIds: [],
      })),
      listAssignedModules: vi.fn(async () => ['events']),
      syncAssignedModuleIam: vi.fn(async () => ({
        permissionsInserted: 0,
        permissionsUpdated: 0,
        permissionsUnchanged: 1,
        grantsInserted: 0,
        grantsUnchanged: 1,
      })),
      persistPluginTenantLifecycleReconcileIntents: vi.fn(async () => ['events']),
      appendAuditEvent: vi.fn(async () => undefined),
    } as unknown as InstanceRegistryRepository;
    const afterModuleActivationPolicyReconcile = vi.fn(async () => {
      events.push('follow-up');
    });
    const runtime = createInstanceRegistryRuntime({
      resolvePool: () => ({ connect: async () => client }),
      createRepository: () => repository,
      serviceDeps: {
        invalidateHost: vi.fn(),
        moduleIamRegistry: new Map([
          ['events', { moduleId: 'events', permissionIds: ['events.read'] }],
        ]),
        readModuleActivationPolicySnapshot: () => ({
          revision: 'catalog-1',
          modules: [
            {
              moduleId: 'events',
              activationPolicy: 'automatic',
              manifestVersion: 1,
              policyRevision: 'events-1',
            },
          ],
        }),
      },
      afterModuleActivationPolicyReconcile,
    });

    await runtime.withScopedRegistryService(
      'tenant-a',
      (service) => service.reconcileModuleActivationPolicies({ instanceId: 'tenant-a' }),
      {
        shouldReconcileActivationPolicies: async () => false,
        awaitActivationPolicyFollowUp: true,
      }
    );

    expect(events.indexOf('follow-up')).toBeGreaterThan(events.indexOf('COMMIT'));
    expect(afterModuleActivationPolicyReconcile).toHaveBeenCalledWith({
      instanceId: 'tenant-a',
      changedModuleIds: ['events'],
    });
  });
});
