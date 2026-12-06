import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  createJob: vi.fn(),
  appendJobEvent: vi.fn(),
  enqueue: vi.fn(),
  createStoragePort: vi.fn(),
  deleteObject: vi.fn(),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  service: { getAssetById: vi.fn() },
}));

vi.mock('./repository.js', () => ({
  withMediaService: async (_instanceId: string, work: (service: unknown) => unknown) =>
    work(state.service),
}));

vi.mock('./storage-s3.js', () => ({
  createConfiguredMediaStoragePortForInstance: state.createStoragePort,
}));

vi.mock('@sva/server-runtime', () => ({
  createSdkLogger: () => state.logger,
}));

import {
  mediaSupersededIntakeCleanupStudioJobRegistration,
  scheduleMediaSupersededIntakeCleanup,
} from './superseded-intake-cleanup.js';

const publicIntake = 'tenant-a/originals/asset-1.jpg';
const scheduleInput = {
  instanceId: 'tenant-a',
  assetId: 'asset-1',
  uploadSessionId: 'upload-1',
  storageKey: publicIntake,
  movedAt: '2026-08-18T10:01:00.000Z',
  requestId: 'request-1',
};
const repositories = {
  jobs: { createJob: state.createJob, appendJobEvent: state.appendJobEvent } as never,
  enqueue: state.enqueue,
};
const runJob = (inputPayload: Record<string, unknown>) =>
  mediaSupersededIntakeCleanupStudioJobRegistration.handler({
    job: { id: 'job-1', instanceId: 'tenant-a', inputPayload },
    progressReporter: { reportProgress: vi.fn() },
  } as never);

describe('media superseded intake cleanup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.createJob.mockResolvedValue({
      id: 'job-1',
      queueName: 'media-superseded-intake-cleanup',
      maxAttempts: 5,
    });
    state.enqueue.mockResolvedValue(undefined);
    state.appendJobEvent.mockResolvedValue(undefined);
    state.deleteObject.mockResolvedValue(undefined);
    state.createStoragePort.mockResolvedValue({ deleteObject: state.deleteObject });
    state.service.getAssetById.mockResolvedValue({
      id: 'asset-1',
      storageKey: '.quarantine/tenant-a/asset-1/upload-1',
    });
  });

  it.each([
    ['a shortened recorded expiry', '2026-08-18T10:16:00.000Z', '2026-08-18T11:11:00.000Z'],
    ['a later recorded expiry', '2026-08-18T11:04:00.000Z', '2026-08-18T11:14:00.000Z'],
    ['no recorded expiry', undefined, '2026-08-18T11:11:00.000Z'],
  ])('queues the cleanup with %s', async (_case, publicUrlExpiresAt, expected) => {
    await scheduleMediaSupersededIntakeCleanup(
      { ...scheduleInput, publicUrlExpiresAt },
      repositories
    );

    expect(state.createJob).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'tenant-a',
        jobTypeId: 'media.superseded-intake-cleanup',
        inputPayload: { assetId: 'asset-1', storageKey: publicIntake },
        idempotencyKey: 'media-superseded-intake:upload-1',
        scheduledAt: expected,
      })
    );
    expect(state.appendJobEvent).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: 'job-1', eventType: 'job.queued' })
    );
    expect(state.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ instanceId: 'tenant-a', jobId: 'job-1', runAt: new Date(expected) })
    );
  });

  it('propagates an enqueue failure so the transaction can roll back', async () => {
    state.enqueue.mockRejectedValueOnce(new Error('queue-down'));

    await expect(scheduleMediaSupersededIntakeCleanup(scheduleInput, repositories)).rejects.toThrow(
      'queue-down'
    );
  });

  it.each([
    ['the asset moved into quarantine', { id: 'asset-1', storageKey: '.quarantine/x' }],
    ['the draft was abandoned', null],
  ])('deletes the superseded public intake when %s', async (_case, asset) => {
    state.service.getAssetById.mockResolvedValueOnce(asset);

    await expect(runJob({ assetId: 'asset-1', storageKey: publicIntake })).resolves.toEqual({
      resultPayload: { plugin: { assetId: 'asset-1', status: 'deleted' } },
    });
    expect(state.deleteObject).toHaveBeenCalledWith({
      instanceId: 'tenant-a',
      storageKey: publicIntake,
    });
  });

  it('keeps the key while the asset still uses it as its intake', async () => {
    state.service.getAssetById.mockResolvedValueOnce({ id: 'asset-1', storageKey: publicIntake });

    await expect(runJob({ assetId: 'asset-1', storageKey: publicIntake })).resolves.toEqual({
      resultPayload: { plugin: { assetId: 'asset-1', status: 'in_use' } },
    });
    expect(state.deleteObject).not.toHaveBeenCalled();
  });

  it.each([
    ['a private key', { assetId: 'asset-1', storageKey: '.quarantine/tenant-a/asset-1/upload-1' }],
    ['another asset', { assetId: 'asset-1', storageKey: 'tenant-a/originals/asset-2.jpg' }],
    ['a variant', { assetId: 'asset-1', storageKey: 'tenant-a/variants/asset-1/original.jpg' }],
    ['a missing key', { assetId: 'asset-1' }],
  ])('rejects %s permanently without deleting anything', async (_case, payload) => {
    await expect(runJob(payload)).rejects.toMatchObject({
      message: 'media_superseded_intake_cleanup_input_invalid',
      cause: { category: 'permanent' },
    });
    expect(state.deleteObject).not.toHaveBeenCalled();
  });

  it('retries a failed deletion and logs only the stable reason', async () => {
    state.deleteObject.mockRejectedValueOnce(
      new Error(`storage failed for ${publicIntake} at https://signed.example.test`)
    );

    await expect(runJob({ assetId: 'asset-1', storageKey: publicIntake })).rejects.toThrow(
      'media_superseded_intake_cleanup_unavailable'
    );
    expect(state.logger.error).toHaveBeenCalledWith(expect.any(String), {
      operation: 'media_superseded_intake_cleanup_failed',
      instance_id: 'tenant-a',
      asset_id: 'asset-1',
    });
    expect(JSON.stringify(state.logger.error.mock.calls)).not.toContain(publicIntake);
  });
});
