import { randomUUID } from 'node:crypto';

import type { StudioJobRecord } from '@sva/core';
import type { PluginTenantLifecycleRecord, StudioJobRepository } from '@sva/data-repositories';
import type { PluginTenantLifecycleRegistryEntry } from '@sva/plugin-sdk';

import { withStudioJobLifecycleRepositories } from '../plugin-operations/repository.js';
import { getRegisteredPluginOperationExecutionRegistry } from '../plugin-operations/runner-internal.js';
import { isPersonalAppTranslationReactivation } from './job-correlation.js';

export const lifecycleHeartbeatIntervalMs = 30_000;
export const lifecycleLeaseStaleAfterMs = 120_000;
export const lifecycleRecoveryDeadlineMs = 150_000;

const isFreshLease = (input: {
  readonly heartbeatAt?: string;
  readonly startedAt?: string;
  readonly updatedAt: string;
}): boolean => {
  const timestamp = input.heartbeatAt ?? input.startedAt ?? input.updatedAt;
  return Date.now() - Date.parse(timestamp) < lifecycleLeaseStaleAfterMs;
};

const shouldWaitForJob = (job: StudioJobRecord, isPersonal: boolean): boolean =>
  (job.status === 'running' && isFreshLease(job)) ||
  (isPersonal && job.status === 'retrying' && isFreshLease({ updatedAt: job.updatedAt }));

const persistExpiredLease = async (
  studioJobs: StudioJobRepository,
  job: StudioJobRecord,
  workerId: string,
  retryAfter: string,
  errorCategory: 'permanent' | 'retryable'
): Promise<void> => {
  const transition = await studioJobs.transitionJobStateAndAppendEvent({
    jobId: job.id,
    instanceId: job.instanceId,
    status: 'failed',
    attempts: job.attempts,
    startedAt: job.startedAt,
    finishedAt: retryAfter,
    progress: job.progress,
    errorPayload: { code: 'studio_job_lease_expired', category: errorCategory },
    workerId,
    heartbeatAt: retryAfter,
    expectedStatuses: ['running'],
    expectedAttempts: job.attempts,
    expectedWorkerId: workerId,
    leasePredicate: { kind: 'expiredOwner' },
    event: {
      id: randomUUID(),
      jobId: job.id,
      instanceId: job.instanceId,
      eventType: 'job.failed',
      status: 'failed',
      attempts: job.attempts,
      progress: job.progress,
      message: 'studio_job_lease_expired',
      details: {
        host: {
          workerId,
          errorCode: 'studio_job_lease_expired',
          errorCategory,
        },
      },
    },
  });
  if (transition.outcome === 'conflict') {
    throw new Error('studio_job_lease_recovery_conflict');
  }
};

export const reconcileClaimedLifecycleJob = async (input: {
  readonly instanceId: string;
  readonly definition: PluginTenantLifecycleRegistryEntry;
  readonly lifecycle: PluginTenantLifecycleRecord & { readonly activeJobId: string };
}): Promise<void> =>
  withStudioJobLifecycleRepositories(
    input.instanceId,
    async ({
      studioJobs,
      tenantLifecycle,
      enqueuePluginTenantLifecycleRecovery,
      enqueuePluginTenantLifecycleRetry,
      enqueueStudioJob,
    }) => {
      const job = await studioJobs.getJobById(input.instanceId, input.lifecycle.activeJobId);
      const needsPersonalRestart =
        !!job && isPersonalAppTranslationReactivation(job, input.lifecycle.desiredOperation);
      const failLifecycle = async (errorCode: string, retryAfter: string): Promise<void> => {
        const failed = await tenantLifecycle.failLifecycle({
          instanceId: input.instanceId,
          pluginId: input.definition.pluginId,
          jobId: input.lifecycle.activeJobId,
          generation: input.lifecycle.claimedGeneration ?? input.lifecycle.desiredGeneration,
          readinessStatus: 'blocked',
          errorCode,
          ...(needsPersonalRestart
            ? { retryKind: 'terminal' }
            : { retryKind: 'retryable', retryAfter }),
        });
        if (failed.outcome === 'conflict') {
          throw new Error(`plugin_tenant_lifecycle_recovery_fence_conflict:${errorCode}`);
        }
      };
      const scheduleRetry = async (retryAfter: string): Promise<void> => {
        if (!needsPersonalRestart) {
          await enqueuePluginTenantLifecycleRetry({
            instanceId: input.instanceId,
            pluginId: input.definition.pluginId,
            runAt: new Date(retryAfter),
          });
        }
      };
      const failAndScheduleRetry = async (errorCode: string): Promise<void> => {
        const retryAfter = new Date().toISOString();
        await failLifecycle(errorCode, retryAfter);
        await scheduleRetry(retryAfter);
      };

      if (!job) {
        await failAndScheduleRetry('plugin_tenant_lifecycle_recovery_job_missing');
        return;
      }
      const operation = input.definition.operations.find(
        (candidate) =>
          candidate.operation === input.lifecycle.desiredOperation &&
          candidate.jobTypeId === job.jobTypeId
      );
      const registration = getRegisteredPluginOperationExecutionRegistry().get(job.jobTypeId);
      if (!operation || !registration || job.pluginId !== input.definition.pluginId) {
        await failAndScheduleRetry('plugin_tenant_lifecycle_recovery_contract_mismatch');
        return;
      }

      if (shouldWaitForJob(job, needsPersonalRestart)) {
        await enqueuePluginTenantLifecycleRecovery({
          instanceId: input.instanceId,
          pluginId: input.definition.pluginId,
          runAt: new Date(Date.now() + lifecycleHeartbeatIntervalMs),
        });
        return;
      }

      if (job.status === 'queued' || job.status === 'retrying') {
        await enqueueStudioJob({
          instanceId: input.instanceId,
          jobId: job.id,
          queueName: registration.queueName,
          maxAttempts: job.maxAttempts,
          executionLane: registration.executionLane ?? 'default',
          runAt: new Date(),
        });
        await enqueuePluginTenantLifecycleRecovery({
          instanceId: input.instanceId,
          pluginId: input.definition.pluginId,
          runAt: new Date(Date.now() + lifecycleHeartbeatIntervalMs),
        });
        return;
      }

      if (job.status === 'running' && job.workerId) {
        const retryAfter = new Date().toISOString();
        await failLifecycle('plugin_tenant_lifecycle_lease_expired', retryAfter);
        const errorCategory = needsPersonalRestart ? 'permanent' : 'retryable';
        await persistExpiredLease(studioJobs, job, job.workerId, retryAfter, errorCategory);
        await scheduleRetry(retryAfter);
        return;
      }

      await failAndScheduleRetry(`plugin_tenant_lifecycle_recovery_${job.status}`);
    }
  );
