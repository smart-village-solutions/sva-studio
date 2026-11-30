import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  createStudioJob: vi.fn(),
  markStudioJobEnqueueFailed: vi.fn(),
  queueStudioJob: vi.fn(),
  createStoragePort: vi.fn(),
  deleteObject: vi.fn(),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  service: { getAssetById: vi.fn() },
}));

vi.mock('../plugin-operations/core.shared.js', () => ({
  createStudioJob: state.createStudioJob,
  markStudioJobEnqueueFailed: state.markStudioJobEnqueueFailed,
}));

vi.mock('../plugin-operations/runner.js', () => ({
  queueStudioJob: state.queueStudioJob,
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
const runJob = (inputPayload: Record<string, unknown>) =>
  mediaSupersededIntakeCleanupStudioJobRegistration.handler({
    job: { id: 'job-1', instanceId: 'tenant-a', inputPayload },
    progressReporter: { reportProgress: vi.fn() },
  } as never);

describe('media superseded intake cleanup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.createStudioJob.mockResolvedValue({
      id: 'job-1',
      queueName: 'media-superseded-intake-cleanup',
      maxAttempts: 5,
    });
    state.queueStudioJob.mockResolvedValue(undefined);
    state.markStudioJobEnqueueFailed.mockResolvedValue(undefined);
    state.deleteObject.mockResolvedValue(undefined);
    state.createStoragePort.mockResolvedValue({ deleteObject: state.deleteObject });
    state.service.getAssetById.mockResolvedValue({
      id: 'asset-1',
      storageKey: '.quarantine/tenant-a/asset-1/upload-1',
    });
  });

  it('persists and queues one deletion per session after the last signed URL has expired', async () => {
    await scheduleMediaSupersededIntakeCleanup({
      instanceId: 'tenant-a',
      assetId: 'asset-1',
      uploadSessionId: 'upload-1',
      storageKey: publicIntake,
      uploadUrlExpiresAt: '2026-08-18T10:00:00.000Z',
      requestId: 'request-1',
    });

    expect(state.createStudioJob).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'tenant-a',
        create: expect.objectContaining({
          jobTypeId: 'media.superseded-intake-cleanup',
          inputPayload: { assetId: 'asset-1', storageKey: publicIntake },
          idempotencyKey: 'media-superseded-intake:upload-1',
          scheduledAt: '2026-08-18T10:10:00.000Z',
        }),
      })
    );
    expect(state.queueStudioJob).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'tenant-a',
        jobId: 'job-1',
        runAt: new Date('2026-08-18T10:10:00.000Z'),
      })
    );
  });

  it('treats an existing job for the session as already scheduled', async () => {
    state.createStudioJob.mockRejectedValueOnce(Object.assign(new Error('dup'), { code: '23505' }));

    await expect(
      scheduleMediaSupersededIntakeCleanup({
        instanceId: 'tenant-a',
        assetId: 'asset-1',
        uploadSessionId: 'upload-1',
        storageKey: publicIntake,
        uploadUrlExpiresAt: '2026-08-18T10:00:00.000Z',
      })
    ).resolves.toBeUndefined();
    expect(state.queueStudioJob).not.toHaveBeenCalled();
  });

  it('marks the job failed and rethrows when it cannot be queued', async () => {
    state.queueStudioJob.mockRejectedValueOnce(new Error('queue-down'));

    await expect(
      scheduleMediaSupersededIntakeCleanup({
        instanceId: 'tenant-a',
        assetId: 'asset-1',
        uploadSessionId: 'upload-1',
        storageKey: publicIntake,
        uploadUrlExpiresAt: '2026-08-18T10:00:00.000Z',
      })
    ).rejects.toThrow('queue-down');
    expect(state.markStudioJobEnqueueFailed).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'media_superseded_intake_cleanup_enqueue_failed' })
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
