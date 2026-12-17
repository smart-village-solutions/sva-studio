import type { StudioJobError, StudioJobRecord } from '@sva/core';
import type {
  PluginTenantLifecycleRecord,
  PluginTenantLifecycleRepository,
} from '@sva/data-repositories';
import {
  createPluginTenantReadinessSnapshot,
  definePluginTenantLifecycleError,
  isPluginTenantLifecycleMessageKey,
  pluginTenantLifecycleOperations,
  type PluginJobExecutionResult,
  type PluginTenantLifecycleError,
  type PluginTenantLifecycleOperation,
  type PluginTenantLifecycleRegistryEntry,
} from '@sva/plugin-sdk';
import { createSdkLogger } from '@sva/server-runtime';

const logger = createSdkLogger({ component: 'plugin-tenant-lifecycle', level: 'info' });
const lifecycleOperations = new Set<string>(pluginTenantLifecycleOperations);
const pluginTenantLifecycleDefaultRetryDelayMs = 60_000;

export const pluginTenantLifecycleJobInputKey = 'studioTenantLifecycle';

export type PluginTenantLifecycleJobMetadata = {
  readonly operation: PluginTenantLifecycleOperation;
  readonly generation: number;
  readonly contractRevision?: string;
};

export const isPersonalAppTranslationReactivation = (
  job: Pick<StudioJobRecord, 'pluginId' | 'inputPayload'>,
  operation: PluginTenantLifecycleOperation
): boolean =>
  operation === 'reactivate' &&
  job.pluginId === 'app-translations' &&
  job.inputPayload.usePersonalMainserverCredentials === true;

const permanentLifecycleError = (code: string, job: StudioJobRecord): Error => {
  const error = new Error(`${code}:${job.pluginId ?? 'unknown'}:${job.id}`);
  (error as Error & { cause: Readonly<Record<string, string>> }).cause = {
    category: 'permanent',
    code,
  };
  return error;
};

export const readPluginTenantLifecycleJobMetadata = (
  job: Pick<StudioJobRecord, 'inputPayload'>
): PluginTenantLifecycleJobMetadata | null => {
  const value = job.inputPayload[pluginTenantLifecycleJobInputKey];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const operation = (value as { readonly operation?: unknown }).operation;
  const generation = (value as { readonly generation?: unknown }).generation;
  const contractRevision = (value as { readonly contractRevision?: unknown }).contractRevision;
  if (
    typeof operation !== 'string' ||
    !lifecycleOperations.has(operation) ||
    !Number.isSafeInteger(generation) ||
    Number(generation) < 1 ||
    (contractRevision !== undefined &&
      (typeof contractRevision !== 'string' || contractRevision.length === 0))
  ) {
    throw new Error('invalid_plugin_tenant_lifecycle_job_metadata');
  }

  return {
    operation: operation as PluginTenantLifecycleOperation,
    generation: Number(generation),
    ...(typeof contractRevision === 'string' ? { contractRevision } : {}),
  };
};

type CorrelationDependencies = {
  readonly lifecycleRegistry: ReadonlyMap<string, PluginTenantLifecycleRegistryEntry>;
  readonly assertPersonalReactivationAllowed: (job: StudioJobRecord) => Promise<void>;
  readonly withRepository: <T>(
    instanceId: string,
    work: (repository: PluginTenantLifecycleRepository) => Promise<T>
  ) => Promise<T>;
  readonly now?: () => string;
};

const resolveLifecycleContext = (
  dependencies: Pick<CorrelationDependencies, 'lifecycleRegistry'>,
  job: StudioJobRecord
) => {
  let metadata: PluginTenantLifecycleJobMetadata | null;
  try {
    metadata = readPluginTenantLifecycleJobMetadata(job);
  } catch {
    throw permanentLifecycleError('plugin_tenant_lifecycle_job_metadata_invalid', job);
  }
  if (!metadata) {
    return null;
  }
  if (job.source !== 'plugin' || !job.pluginId) {
    throw permanentLifecycleError('plugin_tenant_lifecycle_job_identity_invalid', job);
  }

  const definition = dependencies.lifecycleRegistry.get(job.pluginId);
  const operation = definition?.operations.find(
    (candidate) => candidate.operation === metadata.operation
  );
  if (!definition || operation?.jobTypeId !== job.jobTypeId) {
    throw permanentLifecycleError('plugin_tenant_lifecycle_job_contract_mismatch', job);
  }
  if (metadata.contractRevision !== definition.contractRevision) {
    throw permanentLifecycleError('plugin_tenant_lifecycle_job_contract_mismatch', job);
  }

  return { definition, metadata, pluginId: job.pluginId };
};

export const assertPluginTenantLifecycleJobContract = (
  lifecycleRegistry: ReadonlyMap<string, PluginTenantLifecycleRegistryEntry>,
  job: StudioJobRecord
): void => {
  resolveLifecycleContext({ lifecycleRegistry }, job);
};

const resolveLifecycleFailureContext = (
  dependencies: Pick<CorrelationDependencies, 'lifecycleRegistry'>,
  job: StudioJobRecord
) => {
  let metadata: PluginTenantLifecycleJobMetadata | null;
  try {
    metadata = readPluginTenantLifecycleJobMetadata(job);
  } catch {
    throw permanentLifecycleError('plugin_tenant_lifecycle_job_metadata_invalid', job);
  }
  if (!metadata) return null;
  if (job.source !== 'plugin' || !job.pluginId) {
    throw permanentLifecycleError('plugin_tenant_lifecycle_job_identity_invalid', job);
  }
  const definition = dependencies.lifecycleRegistry.get(job.pluginId);
  const operation = definition?.operations.find(
    (candidate) => candidate.operation === metadata.operation
  );
  const contractMatches =
    operation?.jobTypeId === job.jobTypeId &&
    metadata.contractRevision === definition?.contractRevision;
  return { contractMatches, metadata, pluginId: job.pluginId };
};

const resolveLifecycleFailure = (
  dependencies: Pick<CorrelationDependencies, 'now'>,
  pluginId: string,
  job: Pick<StudioJobRecord, 'id' | 'instanceId'>,
  error: StudioJobError,
  reason: 'failed' | 'missing_handler' | 'cancelled'
): {
  readonly readinessStatus: 'degraded' | 'blocked';
  readonly errorCode: string;
  readonly errorMessageKey?: string;
  readonly retryKind: 'terminal' | 'retryable';
  readonly retryAfter?: string;
} => {
  if (reason !== 'failed') {
    return {
      readinessStatus: reason === 'cancelled' ? 'degraded' : 'blocked',
      errorCode: error.code,
      retryKind: 'terminal',
    };
  }

  const pluginError = error.details?.plugin;
  if (!pluginError) {
    return { readinessStatus: 'blocked', errorCode: error.code, retryKind: 'terminal' };
  }

  try {
    const lifecycleError = definePluginTenantLifecycleError(
      pluginId,
      pluginError as PluginTenantLifecycleError
    );
    // Only a key path is persisted; plugin ownership of the key is verified by the rendering host.
    const keyAccepted = isPluginTenantLifecycleMessageKey(lifecycleError.messageKey);
    if (!keyAccepted) {
      // The rejected value may be free text, so only its owner and error code are logged.
      logger.warn('plugin_tenant_lifecycle_message_key_rejected', {
        operation: 'plugin_tenant_lifecycle_fail',
        instance_id: job.instanceId,
        job_id: job.id,
        plugin_id: pluginId,
        error_code: lifecycleError.code,
      });
    }
    const messageKey = keyAccepted ? { errorMessageKey: lifecycleError.messageKey } : {};
    // The worker's final classification includes its authoritative retry budget.
    if (error.category === 'permanent') {
      return {
        readinessStatus: 'blocked',
        errorCode: lifecycleError.code,
        ...messageKey,
        retryKind: 'terminal',
      };
    }
    const retryAfterMs =
      lifecycleError.retry.kind === 'retryable'
        ? (lifecycleError.retry.retryAfterMs ?? pluginTenantLifecycleDefaultRetryDelayMs)
        : undefined;
    const retryAfter =
      retryAfterMs === undefined
        ? undefined
        : new Date(
            Date.parse((dependencies.now ?? (() => new Date().toISOString()))()) + retryAfterMs
          ).toISOString();
    return {
      readinessStatus: lifecycleError.retry.kind === 'retryable' ? 'degraded' : 'blocked',
      errorCode: lifecycleError.code,
      ...messageKey,
      retryKind: lifecycleError.retry.kind,
      ...(retryAfter ? { retryAfter } : {}),
    };
  } catch {
    return { readinessStatus: 'blocked', errorCode: error.code, retryKind: 'terminal' };
  }
};

export const createPluginTenantLifecycleJobCorrelation = (
  dependencies: CorrelationDependencies
) => ({
  async complete(input: {
    readonly job: StudioJobRecord;
    readonly result: PluginJobExecutionResult | void;
  }): Promise<PluginTenantLifecycleRecord | undefined> {
    const context = resolveLifecycleContext(dependencies, input.job);
    if (!context) {
      return;
    }
    if (!input.result?.tenantLifecycle) {
      throw permanentLifecycleError('plugin_tenant_lifecycle_result_missing', input.job);
    }

    let snapshot;
    try {
      snapshot = createPluginTenantReadinessSnapshot({
        definition: context.definition,
        pluginId: context.pluginId,
        instanceId: input.job.instanceId,
        generation: context.metadata.generation,
        result: input.result.tenantLifecycle,
        updatedAt: (dependencies.now ?? (() => new Date().toISOString()))(),
      });
    } catch {
      throw permanentLifecycleError('plugin_tenant_lifecycle_result_invalid', input.job);
    }
    return dependencies.withRepository(input.job.instanceId, async (repository) => {
      if (isPersonalAppTranslationReactivation(input.job, context.metadata.operation)) {
        await dependencies.assertPersonalReactivationAllowed(input.job);
      }
      const completed = await repository.completeLifecycle({
        instanceId: input.job.instanceId,
        pluginId: context.pluginId,
        jobId: input.job.id,
        generation: context.metadata.generation,
        operation: context.metadata.operation,
        readinessStatus: snapshot.status,
        readinessRevision: snapshot.revision,
        readinessChecks: snapshot.checks,
        contractRevision: context.definition.contractRevision,
      });
      if (completed.outcome === 'applied' || completed.outcome === 'alreadyApplied') {
        return completed.record;
      }
      throw permanentLifecycleError('plugin_tenant_lifecycle_completion_stale', input.job);
    });
  },

  async fail(input: {
    readonly job: StudioJobRecord;
    readonly error: StudioJobError;
    readonly reason: 'failed' | 'missing_handler' | 'cancelled';
  }): Promise<PluginTenantLifecycleRecord | undefined> {
    const context = resolveLifecycleFailureContext(dependencies, input.job);
    if (!context) {
      return;
    }
    const failure = context.contractMatches
      ? resolveLifecycleFailure(
          dependencies,
          context.pluginId,
          input.job,
          input.error,
          input.reason
        )
      : {
          readinessStatus: 'blocked' as const,
          errorCode: 'plugin_tenant_lifecycle_job_contract_mismatch',
          retryKind: 'terminal' as const,
        };
    return dependencies.withRepository(input.job.instanceId, async (repository) => {
      const transition = await repository.failLifecycle({
        instanceId: input.job.instanceId,
        pluginId: context.pluginId,
        jobId: input.job.id,
        generation: context.metadata.generation,
        ...failure,
      });
      if (transition.outcome === 'conflict') {
        throw permanentLifecycleError('plugin_tenant_lifecycle_completion_stale', input.job);
      }
      return transition.record;
    });
  },
});
