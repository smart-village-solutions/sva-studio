import { randomUUID } from 'node:crypto';
import type { MediaAssetRecord, MediaUploadSessionRecord } from '@sva/data-repositories';
import { createSdkLogger } from '@sva/server-runtime';

import type {
  StudioJobExecutionHandler,
  StudioJobExecutionRegistration,
} from '../plugin-operations/runner.js';
import { mediaStorageMaxSignedUrlTtlSeconds } from '../runtime-secrets.js';
import { withMediaService, type withMediaUploadJobRepositories } from './repository.js';
import { createConfiguredMediaStoragePortForInstance } from './storage-s3.js';
import { isPrivateMediaStorageKey } from './storage-key-paths.js';
import type { MediaStoragePort, MediaUploadPreparation } from './storage-port.js';

const logger = createSdkLogger({ component: 'media-superseded-intake-cleanup', level: 'info' });

export const mediaSupersededIntakeCleanupJobTypeId = 'media.superseded-intake-cleanup';
const cleanupQueueName = 'media-superseded-intake-cleanup';
// Allow for clock skew and late writes without assuming a hard upload duration limit.
const lateWriteGraceMs = 10 * 60 * 1000;

const permanentFailure = (code: string) =>
  Object.assign(new Error(code), { cause: { category: 'permanent' } });

type CleanupRepositories = Pick<
  Parameters<Parameters<typeof withMediaUploadJobRepositories>[1]>[0],
  'jobs' | 'enqueue'
>;

export const scheduleMediaSupersededIntakeCleanup = async (
  input: {
    readonly instanceId: string;
    readonly assetId: string;
    readonly uploadSessionId: string;
    readonly storageKey: string;
    readonly movedAt: string;
    readonly publicUrlExpiresAt?: string;
    readonly requestId?: string;
  },
  { jobs, enqueue }: CleanupRepositories
): Promise<void> => {
  // A prior retry can have replaced the stored expiry with a shorter one.
  const latestPublicExpiry = Math.max(
    Date.parse(input.movedAt) + mediaStorageMaxSignedUrlTtlSeconds * 1000,
    input.publicUrlExpiresAt ? new Date(input.publicUrlExpiresAt).getTime() : 0
  );
  const runAt = new Date(latestPublicExpiry + lateWriteGraceMs);
  const job = await jobs.createJob({
    id: randomUUID(),
    instanceId: input.instanceId,
    source: 'host',
    jobTypeId: mediaSupersededIntakeCleanupJobTypeId,
    queueName: cleanupQueueName,
    status: 'queued',
    attempts: 0,
    maxAttempts: 5,
    inputPayload: { assetId: input.assetId, storageKey: input.storageKey },
    idempotencyKey: `media-superseded-intake:${input.uploadSessionId}`,
    requestId: input.requestId,
    correlationId: input.uploadSessionId,
    scheduledAt: runAt.toISOString(),
  });
  await jobs.appendJobEvent({
    id: randomUUID(),
    jobId: job.id,
    instanceId: input.instanceId,
    eventType: 'job.queued',
    status: 'queued',
    attempts: 0,
  });
  await enqueue({
    instanceId: input.instanceId,
    jobId: job.id,
    queueName: cleanupQueueName,
    maxAttempts: job.maxAttempts,
    executionLane: 'default',
    runAt,
  });
};

export const commitSupersededIntakeMove = async (input: {
  readonly instanceId: string;
  readonly withRepositories?: typeof withMediaUploadJobRepositories;
  readonly session: MediaUploadSessionRecord;
  readonly upload: MediaUploadPreparation;
  readonly updateAsset: (current: MediaAssetRecord) => MediaAssetRecord;
  readonly now: () => string;
  readonly requestId?: string;
}): Promise<boolean> => {
  const { instanceId, withRepositories, session, upload } = input;
  if (!withRepositories) throw new Error('media_superseded_intake_transaction_missing');

  return withRepositories(instanceId, async (repositories) => {
    const { media } = repositories;
    const refreshed = await media.refreshPendingUploadSession({
      instanceId,
      sessionId: session.id,
      expectedStorageKey: session.storageKey,
      storageKey: upload.storageKey,
      expiresAt: upload.expiresAt,
    });
    if (!refreshed) return false;

    const current = await media.lockAssetById(instanceId, session.assetId);
    // The session refresh also accepts the new key when a concurrent retry already moved it.
    if (current?.storageKey === upload.storageKey) return true;
    if (!current || current.storageKey !== session.storageKey) {
      throw new Error('media_superseded_intake_changed');
    }

    await media.upsertAsset(input.updateAsset(current));
    await scheduleMediaSupersededIntakeCleanup(
      {
        instanceId,
        assetId: current.id,
        uploadSessionId: session.id,
        storageKey: session.storageKey,
        movedAt: input.now(),
        publicUrlExpiresAt: session.expiresAt,
        requestId: input.requestId,
      },
      repositories
    );
    return true;
  });
};

export const deleteSupersededIntake = async (
  storagePort: MediaStoragePort,
  instanceId: string,
  assetId: string,
  storageKey: string | undefined
): Promise<void> => {
  if (!storageKey) return;
  try {
    await storagePort.deleteObject({ instanceId, storageKey });
  } catch {
    // The terminal intake cleanup and the scheduled job delete it again. No key is logged.
    logger.warn('Überholter öffentlicher Upload-Eingang konnte nicht sofort gelöscht werden', {
      operation: 'media_superseded_intake_delete_failed',
      instance_id: instanceId,
      asset_id: assetId,
    });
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
    // Keep a public key that the asset still uses.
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
