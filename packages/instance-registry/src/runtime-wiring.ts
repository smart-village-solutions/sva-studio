import type {
  InstanceRegistryRepository,
  SqlExecutor,
  SqlExecutionResult,
  SqlStatement,
} from '@sva/data-repositories';
import { createSdkLogger } from '@sva/server-runtime';

import { markDatabaseFailure } from './database-errors.js';
import { readDiagnosticErrorCode } from './observability.js';
import { createInstanceRegistryService } from './service.js';
import { createReconcileModuleActivationPoliciesHandler } from './service-module-activation.js';
import type { InstanceRegistryService, InstanceRegistryServiceDeps } from './service-types.js';

type ModuleActivationPolicyReconcileResult = Awaited<
  ReturnType<InstanceRegistryRepository['reconcileModuleActivationPolicies']>
>;

const logger = createSdkLogger({ component: 'iam-instance-registry-runtime', level: 'info' });

export type InstanceRegistryQueryClient = {
  query<TRow = Record<string, unknown>>(
    text: string,
    values?: readonly unknown[]
  ): Promise<{ rowCount: number; rows: TRow[] }>;
  release(destroyConnection?: boolean): void;
};

export type InstanceRegistryPool = {
  connect(): Promise<InstanceRegistryQueryClient>;
};

export type ScopedRegistryServiceOptions = Readonly<{
  forceIamSync?: boolean;
  awaitActivationPolicyFollowUp?: boolean;
  shouldReconcileActivationPolicies?: (repository: InstanceRegistryRepository) => Promise<boolean>;
}>;

export type InstanceRegistryRuntimeDeps = {
  readonly resolvePool: () => InstanceRegistryPool | null;
  readonly createRepository: (executor: SqlExecutor) => InstanceRegistryRepository;
  readonly serviceDeps: Omit<InstanceRegistryServiceDeps, 'repository'>;
  readonly readScopedRoleCatalogFingerprint?: (
    instanceId: string,
    client: InstanceRegistryQueryClient
  ) => Promise<string>;
  readonly provisioningWorkerServiceDeps?: Omit<InstanceRegistryServiceDeps, 'repository'>;
  readonly afterModuleActivationPolicyReconcile?: (input: {
    readonly instanceId: string;
    readonly changedModuleIds: readonly string[];
  }) => void | Promise<void>;
};

const createExecutor = (client: InstanceRegistryQueryClient): SqlExecutor => ({
  execute: async <TRow = Record<string, unknown>>(
    statement: SqlStatement
  ): Promise<SqlExecutionResult<TRow>> => {
    const result = await client.query<TRow>(statement.text, statement.values);
    return {
      rowCount: result.rowCount,
      rows: result.rows,
    };
  },
});

const logRuntimeFailure = (
  step: 'activation_follow_up' | 'transaction_rollback',
  error: unknown,
  instanceId: string
): void => {
  logger.error(`instance_registry_${step}_failed`, {
    operation: `instance_registry_${step}`,
    result: 'failed',
    error_code: readDiagnosticErrorCode(error, `${step}_failed`),
    error_type: error instanceof Error ? error.name : typeof error,
    instance_id: instanceId,
  });
};

const runActivationPolicyFollowUp = (
  deps: InstanceRegistryRuntimeDeps,
  input: { readonly instanceId: string; readonly changedModuleIds: readonly string[] }
): void => {
  try {
    const followUp = deps.afterModuleActivationPolicyReconcile?.(input);
    if (followUp) {
      void followUp.catch((error) =>
        logRuntimeFailure('activation_follow_up', error, input.instanceId)
      );
    }
  } catch (error) {
    logRuntimeFailure('activation_follow_up', error, input.instanceId);
  }
};

const completeActivationPolicyFollowUp = async (
  deps: InstanceRegistryRuntimeDeps,
  input: { readonly instanceId: string; readonly changedModuleIds: readonly string[] },
  awaitFollowUp: boolean
): Promise<void> => {
  if (awaitFollowUp) {
    await deps.afterModuleActivationPolicyReconcile?.(input);
    return;
  }
  runActivationPolicyFollowUp(deps, input);
};

const completeScopedActivationPolicyFollowUp = async (
  deps: InstanceRegistryRuntimeDeps,
  instanceId: string,
  reconcileResult: Readonly<{ changedModuleIds: readonly string[] }> | null,
  awaitFollowUp: boolean
): Promise<void> => {
  if (!reconcileResult) return;
  await completeActivationPolicyFollowUp(
    deps,
    { instanceId, changedModuleIds: reconcileResult.changedModuleIds },
    awaitFollowUp
  );
};

const beginLockedTransaction = async (
  client: InstanceRegistryQueryClient,
  instanceId: string
): Promise<void> => {
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0));', [instanceId]);
  await client.query('SET LOCAL ROLE iam_app;');
  await client.query('SELECT set_config($1, $2, true);', ['app.instance_id', instanceId]);
};

const beginScopedTransaction = async (
  client: InstanceRegistryQueryClient,
  instanceId: string
): Promise<void> => {
  await beginLockedTransaction(client, instanceId);
};

const connectClient = async (
  deps: Pick<InstanceRegistryRuntimeDeps, 'resolvePool'>
): Promise<InstanceRegistryQueryClient> => {
  const pool = deps.resolvePool();
  if (!pool) {
    throw markDatabaseFailure(new Error('IAM database not configured'), 'database_not_configured');
  }
  return pool.connect().catch((error: unknown) => {
    throw markDatabaseFailure(error, 'database_connection_failed');
  });
};

const withInstanceTransaction = async <T>(
  deps: InstanceRegistryRuntimeDeps,
  instanceId: string,
  begin: (client: InstanceRegistryQueryClient, instanceId: string) => Promise<void>,
  work: (client: InstanceRegistryQueryClient) => Promise<T>
): Promise<T> => {
  const client = await connectClient(deps);
  let rollbackFailed = false;
  try {
    await begin(client, instanceId);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    // Keep the original failure; never pool a connection left inside a transaction.
    await client.query('ROLLBACK').catch((rollbackError) => {
      rollbackFailed = true;
      logRuntimeFailure('transaction_rollback', rollbackError, instanceId);
    });
    throw error;
  } finally {
    client.release(rollbackFailed);
  }
};

const runScopedRegistryService = async <T>(
  repository: InstanceRegistryRepository,
  deps: InstanceRegistryRuntimeDeps,
  instanceId: string,
  client: InstanceRegistryQueryClient,
  work: (service: InstanceRegistryService) => Promise<T>,
  options: ScopedRegistryServiceOptions
) => {
  let nestedReconcileResult: ModuleActivationPolicyReconcileResult | null = null;
  const readScopedRoleCatalogFingerprint = deps.readScopedRoleCatalogFingerprint;
  const serviceDeps = {
    repository,
    ...deps.serviceDeps,
    ...(readScopedRoleCatalogFingerprint
      ? {
          readRoleCatalogFingerprint: (targetInstanceId: string) => {
            if (targetInstanceId !== instanceId) {
              throw new Error('role_catalog_fingerprint_instance_mismatch');
            }
            return readScopedRoleCatalogFingerprint(targetInstanceId, client);
          },
        }
      : {}),
    captureModuleActivationPolicyReconcileResult: (
      result: ModuleActivationPolicyReconcileResult
    ) => {
      nestedReconcileResult = result;
      deps.serviceDeps.captureModuleActivationPolicyReconcileResult?.(result);
    },
  };
  const service = createInstanceRegistryService(serviceDeps);
  const shouldReconcile = (await options.shouldReconcileActivationPolicies?.(repository)) ?? true;
  if (!shouldReconcile) {
    const result = await work(service);
    return { reconcileResult: nestedReconcileResult, result };
  }
  const reconcileResult = await createReconcileModuleActivationPoliciesHandler(
    serviceDeps,
    options
  )({ instanceId });
  return { reconcileResult, result: await work(service) };
};

export const withInstanceRegistryRepository = async <T>(
  deps: Pick<InstanceRegistryRuntimeDeps, 'resolvePool' | 'createRepository'>,
  work: (repository: InstanceRegistryRepository) => Promise<T>
): Promise<T> => {
  const client = await connectClient(deps);
  try {
    return await work(deps.createRepository(createExecutor(client)));
  } finally {
    client.release();
  }
};

export const createInstanceRegistryRuntime = (deps: InstanceRegistryRuntimeDeps) => {
  const withScopedClient = async <T>(
    instanceId: string,
    work: (client: InstanceRegistryQueryClient) => Promise<T>
  ): Promise<T> => withInstanceTransaction(deps, instanceId, beginScopedTransaction, work);
  const withRegistryRepository = async <T>(
    work: (repository: InstanceRegistryRepository) => Promise<T>
  ): Promise<T> => withInstanceRegistryRepository(deps, work);
  const withScopedRegistryRepository = async <T>(
    instanceId: string,
    work: (repository: InstanceRegistryRepository) => Promise<T>
  ): Promise<T> =>
    withScopedClient(instanceId, (client) => work(deps.createRepository(createExecutor(client))));
  const createService = (
    repository: InstanceRegistryRepository,
    serviceDeps: Omit<InstanceRegistryServiceDeps, 'repository'>
  ): InstanceRegistryService =>
    createInstanceRegistryService({
      repository,
      ...serviceDeps,
    });
  const withRegistryService = async <T>(
    work: (service: InstanceRegistryService) => Promise<T>
  ): Promise<T> =>
    withRegistryRepository((repository) => work(createService(repository, deps.serviceDeps)));
  const withRegistryCreateService = async <T>(
    instanceId: string,
    work: (service: InstanceRegistryService) => Promise<T>
  ): Promise<T> =>
    withInstanceTransaction(deps, instanceId, beginLockedTransaction, (client) =>
      work(createService(deps.createRepository(createExecutor(client)), deps.serviceDeps))
    );
  const withScopedRegistryService = async <T>(
    instanceId: string,
    work: (service: InstanceRegistryService) => Promise<T>,
    options: ScopedRegistryServiceOptions = {}
  ): Promise<T> => {
    const scopedResult = await withScopedClient(instanceId, (client) =>
      runScopedRegistryService(
        deps.createRepository(createExecutor(client)),
        deps,
        instanceId,
        client,
        work,
        options
      )
    );
    await completeScopedActivationPolicyFollowUp(
      deps,
      instanceId,
      scopedResult.reconcileResult,
      options.awaitActivationPolicyFollowUp === true
    );
    return scopedResult.result;
  };
  const getProvisioningWorkerServiceDeps = (
    repository: InstanceRegistryRepository,
    listProvisioningRealmAssignments: () => Promise<
      readonly { readonly instanceId: string; readonly authRealm: string }[]
    > = () => repository.listInstances()
  ): InstanceRegistryServiceDeps => ({
    ...(deps.provisioningWorkerServiceDeps ?? deps.serviceDeps),
    repository,
    listProvisioningRealmAssignments,
    withInstanceProvisioningLock: (instanceId, work) =>
      withScopedRegistryRepository(instanceId, (scopedRepository) =>
        work(getProvisioningWorkerServiceDeps(scopedRepository, listProvisioningRealmAssignments))
      ),
  });
  const withRegistryProvisioningWorkerService = async <T>(
    work: (service: InstanceRegistryService) => Promise<T>
  ): Promise<T> =>
    withRegistryRepository((repository) =>
      work(createInstanceRegistryService(getProvisioningWorkerServiceDeps(repository)))
    );
  const withRegistryProvisioningWorkerDeps = async <T>(
    work: (serviceDeps: InstanceRegistryServiceDeps) => Promise<T>
  ): Promise<T> =>
    withRegistryRepository((repository) => work(getProvisioningWorkerServiceDeps(repository)));
  return {
    withRegistryRepository,
    withScopedRegistryRepository,
    withRegistryService,
    withRegistryCreateService,
    withScopedRegistryService,
    withRegistryProvisioningWorkerService,
    withRegistryProvisioningWorkerDeps,
  };
};
