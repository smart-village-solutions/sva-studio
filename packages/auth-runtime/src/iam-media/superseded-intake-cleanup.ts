import { createSdkLogger } from '@sva/server-runtime';

import { createStudioJob, markStudioJobEnqueueFailed } from '../plugin-operations/core.shared.js';
import {
  queueStudioJob,
  type StudioJobExecutionHandler,
  type StudioJobExecutionRegistration,
} from '../plugin-operations/runner.js';
import { withMediaService } from './repository.js';
import { createConfiguredMediaStoragePortForInstance } from './storage-s3.js';
import { isPrivateMediaStorageKey } from './storage-key-paths.js';

const logger = createSdkLogger({ component: 'media-superseded-intake-cleanup', level: 'info' });

export const mediaSupersededIntakeCleanupJobTypeId = 'media.superseded-intake-cleanup';
const cleanupQueueName = 'media-superseded-intake-cleanup';
// Covers clock skew and uploads that started before the signed URL expired.
const lateWriteGraceMs = 10 * 60 * 1000;

const permanentFailure = (code: string) =>
  Object.assign(new Error(code), { cause: { category: 'permanent' } });

/**
 * A retry that moves a pending upload from its public intake into quarantine cannot revoke the
 * signed URLs issued for the public key. They were all signed before the retry's own URL, so
 * they have expired by its expiry; one deletion after that removes any late write for good.
 */
export const scheduleMediaSupersededIntakeCleanup = async (input: {
  readonly instanceId: string;
  readonly assetId: string;
  readonly uploadSessionId: string;
  readonly storageKey: string;
  readonly uploadUrlExpiresAt: string;
  readonly requestId?: string;
}): Promise<void> => {
  const runAt = new Date(Date.parse(input.uploadUrlExpiresAt) + lateWriteGraceMs);
  let job: Awaited<ReturnType<typeof createStudioJob>>;
  try {
    job = await createStudioJob({
      instanceId: input.instanceId,
      create: {
        source: 'host',
        pluginId: undefined,
        jobTypeId: mediaSupersededIntakeCleanupJobTypeId,
        queueName: cleanupQueueName,
        inputPayload: { assetId: input.assetId, storageKey: input.storageKey },
        maxAttempts: 5,
        idempotencyKey: `media-superseded-intake:${input.uploadSessionId}`,
        requestId: input.requestId,
        actorAccountId: undefined,
        correlationId: input.uploadSessionId,
        scheduledAt: runAt.toISOString(),
      },
    });
  } catch (error) {
    // The session moves into quarantine only once, so an existing job already covers it.
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      return;
    }
    throw error;
  }

  try {
    await queueStudioJob({
      instanceId: input.instanceId,
      jobId: job.id,
      queueName: job.queueName,
      maxAttempts: job.maxAttempts,
      executionLane: 'default',
      runAt,
    });
  } catch (error) {
    await markStudioJobEnqueueFailed({
      instanceId: input.instanceId,
      job,
      errorCode: 'media_superseded_intake_cleanup_enqueue_failed',
    });
    throw error;
  }
};

// Only the asset's own public original key is accepted, never a private or foreign key.
const isPublicOriginalKeyOf = (storageKey: string, assetId: string): boolean => {
  const [folder, fileName] = storageKey.split('/').slice(-2);
  return (
    !isPrivateMediaStorageKey(storageKey) &&
    folder === 'originals' &&
    fileName?.startsWith(`${assetId}.`) === true
  );
};

type CleanupDeps = {
  readonly withMediaService: typeof withMediaService;
  readonly resolveStoragePort: typeof createConfiguredMediaStoragePortForInstance;
};

export const createMediaSupersededIntakeCleanupHandler =
  (deps: CleanupDeps): StudioJobExecutionHandler =>
  async ({ job }) => {
    const { assetId, storageKey } = job.inputPayload;
    if (
      typeof assetId !== 'string' ||
      typeof storageKey !== 'string' ||
      !isPublicOriginalKeyOf(storageKey, assetId)
    ) {
      throw permanentFailure('media_superseded_intake_cleanup_input_invalid');
    }

    const asset = await deps.withMediaService(job.instanceId, (service) =>
      service.getAssetById(job.instanceId, assetId)
    );
    // The move into quarantine did not commit, so the key is still the asset's live intake.
    if (asset?.storageKey === storageKey) {
      return { resultPayload: { plugin: { assetId, status: 'in_use' } } };
    }

    try {
      const storagePort = await deps.resolveStoragePort(job.instanceId);
      await storagePort.deleteObject({ instanceId: job.instanceId, storageKey });
    } catch {
      // Storage errors may contain keys or signed URLs. Only the stable reason is logged.
      logger.error('Überholter öffentlicher Upload-Eingang konnte nicht gelöscht werden', {
        operation: 'media_superseded_intake_cleanup_failed',
        instance_id: job.instanceId,
        asset_id: assetId,
      });
      throw new Error('media_superseded_intake_cleanup_unavailable');
    }
    return { resultPayload: { plugin: { assetId, status: 'deleted' } } };
  };

export const mediaSupersededIntakeCleanupStudioJobRegistration: StudioJobExecutionRegistration = {
  source: 'host',
  jobTypeId: mediaSupersededIntakeCleanupJobTypeId,
  queueName: cleanupQueueName,
  handler: createMediaSupersededIntakeCleanupHandler({
    withMediaService,
    resolveStoragePort: createConfiguredMediaStoragePortForInstance,
  }),
};
