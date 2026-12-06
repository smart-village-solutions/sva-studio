import { failClaimedUpload } from './upload-finalization.js';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Pool, type PoolClient } from 'pg';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createMediaRepository,
  createStudioJobRepository,
  type SqlExecutor,
  type SqlStatement,
} from '@sva/data-repositories';

import { withResolvedInstanceDb } from '../db.js';
import { cleanupExpiredIdempotencyKeys } from '../iam-account-management/shared-runtime.js';
import { enqueueStudioJobWithClient } from '../plugin-operations/runner-queue.js';
import { createMediaService } from './service.js';
import {
  reserveMainserverGalleryWrite,
  settleMainserverGalleryWrite,
  wasMainserverGalleryWriteRejected,
} from './content-save-correlation.js';
import { createMediaHttpHandlers } from './core.js';
import { scanConfiguredMedia } from './clamav.js';
import { mp3WithId3 } from '../../tests/iam-media-mp3.test-fixtures.js';
import type { withMediaUploadJobRepositories } from './repository.js';
import {
  createMediaUploadProcessingHandler,
  scheduleMediaUploadProcessing,
} from './upload-processing-job.js';

const containerName = `sva-media-processing-contract-${process.pid}`;
const adminPassword = 'media-fixture-password';
const database = 'sva_studio';

vi.mock('./clamav.js', async (original) => ({
  ...(await original<typeof import('./clamav.js')>()),
  scanConfiguredMedia: vi.fn(async () => undefined),
}));

// Opt-in: creates and removes its own PostgreSQL container, never uses configured application databases.
describe.skipIf(process.env.RUN_POSTGRES_INTEGRATION !== '1')(
  'media jobs against PostgreSQL and Graphile',
  () => {
    let pool: Pool;
    let started = false;
    let sessionId: string;
    let assetId: string;
    const tenant = 'media-test-a';
    const tables = [
      'mainserver_mutation_journal',
      'idempotency_keys',
      'media_assets',
      'media_references',
      'media_content_save_operations',
      'media_content_save_operation_references',
      'media_variants',
      'media_upload_sessions',
      'media_storage_usage',
      'media_storage_quotas',
      'studio_jobs',
      'studio_job_events',
    ];

    const withRepositories: typeof withMediaUploadJobRepositories = async (instanceId, work) => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SELECT set_config('app.instance_id', $1, true)", [instanceId]);
        const executor: SqlExecutor = {
          execute: async <TRow>(statement: SqlStatement) => {
            const result = await client.query(statement.text, [...statement.values]);
            return { rowCount: result.rowCount, rows: result.rows as TRow[] };
          },
        };
        const result = await work({
          media: createMediaService(createMediaRepository(executor)),
          jobs: createStudioJobRepository(executor),
          enqueue: (input) => enqueueStudioJobWithClient(client, input),
        });
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    };

    beforeAll(async () => {
      execFileSync(
        'docker',
        [
          'run',
          '--rm',
          '--detach',
          '--name',
          containerName,
          '--env',
          `POSTGRES_PASSWORD=${adminPassword}`,
          '--env',
          `POSTGRES_DB=${database}`,
          '--publish',
          '127.0.0.1::5432',
          'postgres:16-alpine',
        ],
        { stdio: 'ignore' }
      );
      started = true;
      const port = execFileSync('docker', ['port', containerName, '5432/tcp'], { encoding: 'utf8' })
        .trim()
        .split(':')
        .at(-1);
      if (!port) throw new Error('media_fixture_port_missing');
      pool = new Pool({
        host: '127.0.0.1',
        port: Number(port),
        database,
        user: 'postgres',
        password: adminPassword,
        max: 4,
      });
      for (let attempt = 0; ; attempt++) {
        try {
          await pool.query('SELECT 1');
          break;
        } catch {
          if (attempt === 59) throw new Error('media_fixture_database_not_ready');
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
      }
      await pool.query(
        'CREATE ROLE iam_app NOLOGIN; CREATE SCHEMA iam; CREATE TABLE public.goose_db_version (version_id bigint NOT NULL, is_applied boolean NOT NULL)'
      );
      execFileSync(process.execPath, ['deploy/portainer/migrate-graphile-worker.mjs'], {
        cwd: fileURLToPath(new URL('../../../../', import.meta.url)),
        env: {
          ...process.env,
          POSTGRES_HOST: '127.0.0.1',
          POSTGRES_PORT: port,
          POSTGRES_USER: 'postgres',
          POSTGRES_PASSWORD: adminPassword,
          POSTGRES_DB: database,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const snapshot = readFileSync(
        new URL('../../../../docs/development/studio-db-schema-final.sql', import.meta.url),
        'utf8'
      );
      for (const table of tables) {
        const beginning = snapshot.indexOf(`CREATE TABLE iam.${table} (`);
        await pool.query(snapshot.slice(beginning, snapshot.indexOf('\n);', beginning) + 3));
        const primaryKey =
          table === 'media_storage_usage' || table === 'media_storage_quotas'
            ? 'instance_id'
            : 'id';
        await pool.query(`ALTER TABLE iam.${table} ADD PRIMARY KEY (${primaryKey})`);
      }
      await pool.query(`CREATE UNIQUE INDEX mainserver_mutation_journal_gallery_write_idx
        ON iam.mainserver_mutation_journal (instance_id, gallery_write_scope)
        WHERE gallery_write_scope IS NOT NULL AND gallery_write_outcome IS NULL`);
      await pool.query('GRANT USAGE ON SCHEMA iam TO iam_app');
      await pool.query(
        'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA iam TO iam_app'
      );
      await pool.query('ALTER TABLE iam.media_assets ADD UNIQUE (instance_id, id)');
      await pool.query(`ALTER TABLE iam.media_assets ADD FOREIGN KEY (instance_id, editing_source_asset_id)
        REFERENCES iam.media_assets(instance_id, id) ON DELETE RESTRICT`);
      await pool.query(`ALTER TABLE iam.media_content_save_operation_references ADD FOREIGN KEY (asset_id)
        REFERENCES iam.media_assets(id) ON DELETE RESTRICT`);
      await pool.query('CREATE UNIQUE INDEX ON iam.media_variants (asset_id, variant_key)');
      await pool.query('CREATE UNIQUE INDEX ON iam.studio_jobs (instance_id, idempotency_key)');
    }, 120_000);

    afterAll(async () => {
      await pool?.end();
      if (started) execFileSync('docker', ['rm', '--force', containerName], { stdio: 'ignore' });
    });

    beforeEach(async () => {
      sessionId = randomUUID();
      assetId = randomUUID();
      await withRepositories(tenant, async ({ media }) => {
        await media.upsertStorageUsage({ instanceId: tenant, totalBytes: 0, assetCount: 0 });
        await media.upsertAsset({
          id: assetId,
          instanceId: tenant,
          storageKey: `${tenant}/${assetId}.jpg`,
          mediaType: 'image',
          mimeType: 'image/jpeg',
          byteSize: 100000,
          visibility: 'public',
          uploadStatus: 'pending',
          processingStatus: 'pending',
          metadata: {},
          technical: {},
        });
        await media.upsertUploadSession({
          id: sessionId,
          instanceId: tenant,
          assetId,
          storageKey: `${tenant}/${assetId}.jpg`,
          mimeType: 'image/jpeg',
          byteSize: 100000,
          status: 'pending',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        });
      });
    });

    const repositoryForClient = (client: PoolClient) =>
      createMediaRepository({
        execute: async <TRow>(statement: SqlStatement) => {
          const result = await client.query(statement.text, [...statement.values]);
          return { rowCount: result.rowCount ?? 0, rows: result.rows as TRow[] };
        },
      });

    const readyAsset = async () => {
      const asset = await withRepositories(tenant, ({ media }) =>
        media.getAssetById(tenant, assetId)
      );
      if (!asset) throw new Error('fixture_asset_missing');
      const ready = { ...asset, uploadStatus: 'processed', processingStatus: 'ready' };
      await withRepositories(tenant, ({ media }) => media.upsertAsset(ready));
      return ready;
    };

    const waitForLockOn = async (table: string) => {
      for (let attempt = 0; attempt < 200; attempt++) {
        const result = await pool.query(
          `SELECT 1 FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'
            AND query LIKE $1`,
          [`%${table}%`]
        );
        if (result.rowCount) return;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      throw new Error('fixture_expected_lock');
    };
    const waitForAssetLock = () => waitForLockOn('iam.media_assets');

    it('keeps expired readback evidence only while its gallery reservation is unresolved', async () => {
      const operationExternalId = randomUUID();
      const actorAccountId = randomUUID();
      const payloadHash = 'a'.repeat(64);
      const endpoint = 'mainserver:jobs:expected';
      const owner = {
        instanceId: tenant,
        actorAccountId,
        operationExternalId,
        targetType: 'jobs.job',
      };
      await pool.query(
        `INSERT INTO iam.mainserver_mutation_journal (
           instance_id, operation_external_id, actor_account_id, acting_principal_type,
           acting_principal_id, credential_source, credential_fingerprint, action_id, content_type,
           authorization_mode, gallery_write_scope
         ) VALUES ($1,$2,$3,'user',$3,$4,$5,'jobs.update',$6,'exact',$7)`,
        [
          tenant,
          operationExternalId,
          actorAccountId,
          'user',
          payloadHash,
          owner.targetType,
          randomUUID(),
        ]
      );
      for (const operationEndpoint of [endpoint, 'unrelated:endpoint']) {
        await pool.query(
          `INSERT INTO iam.idempotency_keys (
             instance_id, actor_account_id, endpoint, idempotency_key, payload_hash, status,
             response_body, expires_at
           ) VALUES ($1,$2,$3,$4,$5,'COMPLETED','{"readback":"original"}',NOW()-INTERVAL '1 hour')`,
          [tenant, actorAccountId, operationEndpoint, operationExternalId, payloadHash]
        );
      }
      vi.stubEnv(
        'IAM_DATABASE_URL',
        `postgres://postgres:${adminPassword}@127.0.0.1:${pool.options.port}/${database}`
      );
      const cleanupAndRead = () =>
        withResolvedInstanceDb(() => pool, tenant, async (client) => {
          await cleanupExpiredIdempotencyKeys(client);
          const { rows } = await client.query(
            'SELECT endpoint, response_body FROM iam.idempotency_keys WHERE idempotency_key = $1',
            [operationExternalId]
          );
          return rows;
        });
      try {
        expect(await cleanupAndRead()).toEqual([
          { endpoint, response_body: { readback: 'original' } },
        ]);
        expect(
          await settleMainserverGalleryWrite(owner, 'not_applied', async () => undefined)
        ).toBe(true);
        vi.setSystemTime(Date.now() + 61_000);
        expect(await cleanupAndRead()).toEqual([]);
      } finally {
        vi.useRealTimers();
        vi.unstubAllEnvs();
      }
    });

    it.each(['jobs.job', 'construction-sites.construction-site', 'vouchers.voucher'])(
      'keeps a durable gallery reservation until %s settles and fences a late replay',
      async (targetType) => {
        const original = await readyAsset();
        const firstAssetId = randomUUID();
        const latestAssetId = randomUUID();
        const firstOperationId = randomUUID();
        const actorAccountId = randomUUID();
        const targetId = randomUUID();
        const unrelatedReference = randomUUID();
        const actorSubject = 'concurrent-gallery-editor';
        const first = {
          instanceId: tenant,
          targetType,
          actorAccountId,
          operationExternalId: firstOperationId,
        };
        const second = { ...first, operationExternalId: randomUUID() };
        const latest = { ...first, operationExternalId: randomUUID() };
        for (const owner of [first, second, latest]) {
          await pool.query(
            `INSERT INTO iam.mainserver_mutation_journal (
               instance_id, operation_external_id, actor_account_id, acting_principal_type,
               acting_principal_id, credential_source, credential_fingerprint, action_id,
               content_type, authorization_mode
             ) VALUES ($1,$2,$3,'user',$3,'user',$4,'studio.update',$5,'exact')`,
            [tenant, owner.operationExternalId, actorAccountId, 'a'.repeat(64), targetType]
          );
        }
        const scope = JSON.stringify([targetType, 'target', targetId]);
        const target = { instanceId: tenant, targetType, targetId };
        const identity = { instanceId: tenant, operationId: firstOperationId, actorSubject };
        const rejected = { ...identity, operationId: second.operationExternalId };
        const expiresAt = new Date(Date.now() + 60_000).toISOString();
        await withRepositories(tenant, async ({ media }) => {
          await media.createContentSaveOperation({
            ...identity,
            id: firstOperationId,
            targetType,
            status: 'preparing',
            expiresAt,
          });
          await media.createContentSaveOperation({
            ...rejected,
            id: rejected.operationId,
            targetType,
            status: 'uploading',
            expiresAt,
          });
          expect(await media.markContentSaveOperationSavingContent(rejected)).toBe(true);
          expect(await media.markContentSaveOperationOutcomeUnknown(rejected)).toBe(true);
          await media.upsertAsset({
            ...original,
            id: firstAssetId,
            storageKey: `${tenant}/${firstAssetId}.jpg`,
            lifecycleStatus: 'provisional',
            provisionalOperationId: firstOperationId,
            provisionalOwnerSubject: actorSubject,
            provisionalDraftId: randomUUID(),
            provisionalExpiresAt: expiresAt,
          });
          await media.upsertAsset({
            ...original,
            id: latestAssetId,
            storageKey: `${tenant}/${latestAssetId}.jpg`,
          });
          await media.replaceReferences({
            ...target,
            references: [
              {
                ...target,
                id: randomUUID(),
                assetId: original.id,
                role: 'gallery_item',
                sortOrder: 0,
              },
              { ...target, id: unrelatedReference, assetId: original.id, role: 'teaser_image' },
            ],
          });
          expect(
            await media.replaceContentSaveOperationReferences({
              ...identity,
              references: [
                { id: randomUUID(), assetId: firstAssetId, role: 'gallery_item', sortOrder: 0 },
              ],
            })
          ).toBe(true);
          expect(await media.markContentSaveOperationSavingContent(identity)).toBe(true);
        });
        vi.stubEnv(
          'IAM_DATABASE_URL',
          `postgres://postgres:${adminPassword}@127.0.0.1:${pool.options.port}/${database}`
        );
        try {
          const claim = { ...target, ...identity, assetIds: [firstAssetId] };
          expect(
            await reserveMainserverGalleryWrite({ ...first, scope }, (media) =>
              media.claimEditorialMediaWrite(claim)
            )
          ).toBe(true);
          const attemptSecond = () =>
            reserveMainserverGalleryWrite(
              { ...second, scope },
              async () => true,
              (media) => media.releaseEditorialMediaWrite({ ...rejected, targetType, unclaimed: true })
            );
          expect(await attemptSecond()).toBe(false);
          const rejectedMedia = await withRepositories(tenant, ({ media }) =>
            media.getContentSaveOperation(rejected)
          );
          expect(rejectedMedia?.status).toBe('abandon_pending');
          expect(await wasMainserverGalleryWriteRejected(second)).toBe(true);
          expect(await wasMainserverGalleryWriteRejected({ ...second, actorAccountId: randomUUID() })).toBe(false);
          const applyFirst = (media: ReturnType<typeof createMediaService>) =>
            media.completeGalleryContentSaveOperation({
              ...claim,
              originalTargetId: targetId,
              previousAssetIds: [original.id],
            });
          await expect(
            settleMainserverGalleryWrite(first, 'applied', async (media) => {
              await applyFirst(media);
              throw new Error('crash_before_commit');
            })
          ).rejects.toThrow('crash_before_commit');
          expect(await attemptSecond()).toBe(false);
          expect(
            (
              await withRepositories(tenant, ({ media }) =>
                media.getAssetById(tenant, firstAssetId)
              )
            )?.lifecycleStatus
          ).toBe('provisional');

          expect(await settleMainserverGalleryWrite(first, 'applied', applyFirst)).toBe(true);
          expect(await attemptSecond()).toBe(false);
          expect(await reserveMainserverGalleryWrite({ ...latest, scope }, async () => true)).toBe(true);
          expect(
            await settleMainserverGalleryWrite(latest, 'applied', (media) =>
              media.replaceGalleryReferences({
                ...target,
                previousAssetIds: [firstAssetId],
                assetIds: [latestAssetId],
              })
            )
          ).toBe(true);
          const lateReplay = vi.fn(applyFirst);
          expect(await settleMainserverGalleryWrite(first, 'applied', lateReplay)).toBe(true);
          expect(lateReplay).not.toHaveBeenCalled();
          const refs = await withRepositories(tenant, ({ media }) =>
            media.listReferencesByTarget(tenant, targetType, targetId)
          );
          expect(
            refs.filter(({ role }) => role === 'gallery_item').map(({ assetId }) => assetId)
          ).toEqual([latestAssetId]);
          expect(refs).toContainEqual(
            expect.objectContaining({ id: unrelatedReference, role: 'teaser_image' })
          );
        } finally {
          vi.unstubAllEnvs();
        }
      }
    );

    it('activates a confirmed gallery atomically and keeps existing reference identities on replay', async () => {
      const retained = await readyAsset();
      const actorSubject = 'gallery-editor';
      const operationId = randomUUID();
      const newAssetId = randomUUID();
      const galleryRefId = randomUUID();
      const otherRoleRefId = randomUUID();
      const targetType = 'jobs.job';
      const targetId = '42';
      const identity = { instanceId: tenant, operationId, actorSubject };
      const gallery = {
        ...identity,
        targetType,
        targetId,
        originalTargetId: targetId,
        previousAssetIds: [retained.id],
        assetIds: [newAssetId, retained.id],
      };
      await withRepositories(tenant, async ({ media }) => {
        const expiresAt = new Date(Date.now() + 60_000).toISOString();
        await media.createContentSaveOperation({
          ...identity,
          id: operationId,
          targetType,
          status: 'preparing',
          expiresAt,
        });
        await media.upsertAsset({
          ...retained,
          id: newAssetId,
          storageKey: `${tenant}/${newAssetId}.jpg`,
          lifecycleStatus: 'provisional',
          provisionalOperationId: operationId,
          provisionalOwnerSubject: actorSubject,
          provisionalDraftId: randomUUID(),
          provisionalExpiresAt: expiresAt,
        });
        await media.replaceReferences({
          instanceId: tenant,
          targetType,
          targetId,
          references: [
            {
              id: galleryRefId,
              assetId: retained.id,
              targetType,
              targetId,
              role: 'gallery_item',
              sortOrder: 0,
            },
            {
              id: otherRoleRefId,
              assetId: retained.id,
              targetType,
              targetId,
              role: 'teaser_image',
            },
          ],
        });
        expect(
          await media.replaceContentSaveOperationReferences({
            ...identity,
            references: gallery.assetIds.map((id, sortOrder) => ({
              id: randomUUID(),
              assetId: id,
              role: 'gallery_item',
              sortOrder,
            })),
          })
        ).toBe(true);
        expect(await media.markContentSaveOperationSavingContent(identity)).toBe(true);
        expect(
          await media.claimEditorialMediaWrite({ ...gallery, actorSubject: 'different-actor' })
        ).toBe(false);
        expect(await media.claimEditorialMediaWrite(gallery)).toBe(true);
        expect(await media.markContentSaveOperationAbandonPending(identity)).toBe(false);
      });

      await expect(
        withRepositories(tenant, ({ media }) =>
          media.completeGalleryContentSaveOperation({
            ...gallery,
            assetIds: [newAssetId, randomUUID()],
          })
        )
      ).rejects.toThrow('media_reference_asset_unavailable');
      const provisional = await withRepositories(tenant, ({ media }) =>
        media.getAssetById(tenant, newAssetId)
      );
      expect(provisional?.lifecycleStatus).toBe('provisional');

      const finish = () =>
        withRepositories(tenant, ({ media }) => media.completeGalleryContentSaveOperation(gallery));
      await Promise.all([finish(), finish()]);
      const prepared = await pool.query(
        'SELECT id FROM iam.media_content_save_operation_references WHERE instance_id = $1 AND operation_id = $2',
        [tenant, operationId]
      );
      expect(prepared.rows).toEqual([]);
      const refs = await withRepositories(tenant, ({ media }) =>
        media.listReferencesByTarget(tenant, targetType, targetId)
      );
      expect(refs).toHaveLength(3);
      expect(refs).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ assetId: newAssetId, role: 'gallery_item', sortOrder: 0 }),
          expect.objectContaining({
            id: galleryRefId,
            assetId: retained.id,
            role: 'gallery_item',
            sortOrder: 1,
          }),
          expect.objectContaining({
            id: otherRoleRefId,
            assetId: retained.id,
            role: 'teaser_image',
          }),
        ])
      );
      const active = await withRepositories(tenant, ({ media }) =>
        media.getAssetById(tenant, newAssetId)
      );
      expect(active?.lifecycleStatus).toBe('active');
    });

    it('applies the additive audio migration to an existing image and finalizes MP3 once', async () => {
      const migration = readFileSync(
        new URL('../../../data/migrations/0123_iam_media_audio.sql', import.meta.url),
        'utf8'
      );
      const [up, down] = migration.split('-- +goose Down');
      await pool.query(down!);
      await pool.query(up!);
      expect(
        (await withRepositories(tenant, ({ media }) => media.getAssetById(tenant, assetId)))
          ?.mediaType
      ).toBe('image');
      const audioId = randomUUID();
      const audioSessionId = randomUUID();
      const storageKey = `.quarantine/${tenant}/${audioId}/${audioSessionId}`;
      const body = mp3WithId3;
      const mimeType = 'audio/mpeg';
      await withRepositories(tenant, async ({ media }) => {
        await media.upsertAsset({
          id: audioId,
          instanceId: tenant,
          storageKey,
          mediaType: 'audio',
          mimeType,
          byteSize: body.length,
          visibility: 'public',
          uploadStatus: 'pending',
          processingStatus: 'pending',
          metadata: {},
          technical: {},
        });
        await media.upsertUploadSession({
          id: audioSessionId,
          assetId: audioId,
          instanceId: tenant,
          storageKey,
          mimeType,
          byteSize: body.length,
          status: 'pending',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        });
      });
      await scheduleMediaUploadProcessing(
        { instanceId: tenant, uploadSessionId: audioSessionId },
        withRepositories
      );
      const job = await withRepositories(tenant, ({ jobs }) =>
        jobs.getJobById(tenant, audioSessionId)
      );
      const writeObject = vi.fn(async () => ({ byteSize: body.length }));
      const handler = createMediaUploadProcessingHandler({
        withMediaService: (instanceId, work) =>
          withRepositories(instanceId, ({ media }) => work(media)),
        resolveStoragePort: async () =>
          ({
            listObjects: async () => ({ items: [] }),
            readObject: async () => ({ body, byteSize: body.length, contentType: mimeType }),
            writeObject,
            deleteObject: async () => undefined,
          }) as never,
        createId: randomUUID,
        emitAuditEvent: vi.fn(),
        getJobAttempts: async () => 1,
      });
      const context = { job, progressReporter: { reportProgress: vi.fn() } };
      await handler(context as never);
      await handler(context as never);
      const persisted = await withRepositories(tenant, ({ media }) =>
        media.getAssetById(tenant, audioId)
      );
      expect(persisted).toMatchObject({
        mediaType: 'audio',
        mimeType,
        processingStatus: 'ready',
        technical: { scanStatus: 'clean', variantBytes: 0 },
      });
      expect(persisted?.storageKey).toMatch(/\/original\.mp3$/);
      expect(scanConfiguredMedia).toHaveBeenCalledExactlyOnceWith(body);
      expect(writeObject).toHaveBeenCalledOnce();
      const usage = await withRepositories(tenant, ({ media }) => media.getStorageUsage(tenant));
      expect(usage?.assetCount).toBe(1);
      expect(Number(usage?.totalBytes)).toBe(body.length);
    });

    it.each(['metadata', 'delete'] as const)(
      'reads the latest locked asset after a concurrent %s transaction commits',
      async (operation) => {
        const asset = await readyAsset();
        const client = await pool.connect();
        let updating: Promise<Response> | undefined;
        const handlers = createMediaHttpHandlers({
          withMediaService: (instance, work) =>
            withRepositories(instance, ({ media }) => work(media)),
          authorizeAction: async () => ({ ok: true }),
          storagePort: {} as never,
          emitAuditEvent: async () => undefined,
        });
        try {
          await client.query('BEGIN');
          const repository = repositoryForClient(client);
          if (operation === 'metadata') {
            await repository.upsertAsset({ ...asset, metadata: { tags: ['Concurrent tag'] } });
          } else {
            expect(await repository.claimAssetDeletion(tenant, assetId)).toBe(true);
            expect(await repository.finalizeAssetDeletion(tenant, assetId)).toBe(true);
          }
          updating = handlers.updateMedia(
            new Request(`http://localhost/api/v1/iam/media/${assetId}`, {
              method: 'PATCH',
              body: JSON.stringify({ metadata: { title: 'New title' } }),
            }),
            { user: { id: 'actor', instanceId: tenant } } as never
          );
          await waitForAssetLock();
          await client.query('COMMIT');
          const response = await updating;
          expect(response.status).toBe(operation === 'metadata' ? 200 : 404);
          const persisted = await withRepositories(tenant, ({ media }) =>
            media.getAssetById(tenant, assetId)
          );
          if (operation === 'metadata')
            expect(persisted?.metadata).toEqual({ title: 'New title', tags: ['Concurrent tag'] });
          else expect(persisted).toBeNull();
        } finally {
          await client.query('ROLLBACK');
          client.release();
          await updating;
        }
      }
    );

    it('releases a terminally failed copy foundation and permits cleanup without subtracting booked usage', async () => {
      const source = {
        ...(await readyAsset()),
        id: randomUUID(),
        storageKey: `${tenant}/source.jpg`,
      };
      const copy = {
        ...source,
        id: assetId,
        editingSourceAssetId: source.id,
        uploadStatus: 'pending',
        processingStatus: 'pending',
      };
      await withRepositories(tenant, async ({ media }) => {
        await media.upsertAsset(source);
        await media.upsertAsset(copy);
        await media.upsertStorageUsage({ instanceId: tenant, totalBytes: 1000, assetCount: 4 });
      });
      const claimed = await withRepositories(tenant, ({ media }) =>
        media.claimUploadSession(tenant, sessionId)
      );
      if (!claimed?.claimToken) throw new Error('fixture_claim_missing');
      expect(
        await failClaimedUpload(
          {
            withMediaService: (instance, work) =>
              withRepositories(instance, ({ media }) => work(media)),
          },
          {
            instanceId: tenant,
            asset: copy,
            uploadSession: claimed,
            claimToken: claimed.claimToken,
            errorCode: 'media_scan_infected',
          }
        )
      ).toBe('failed');
      await withRepositories(tenant, async ({ media }) => {
        expect((await media.getAssetById(tenant, assetId))?.editingSourceAssetId).toBeUndefined();
        expect(await media.claimAssetDeletion(tenant, source.id)).toBe(true);
        expect(await media.claimAssetDeletion(tenant, assetId)).toBe(true);
        expect(await media.finalizeAssetDeletion(tenant, assetId)).toBe(true);
        const usage = await media.getStorageUsage(tenant);
        expect(Number(usage?.totalBytes)).toBe(1000);
        expect(usage?.assetCount).toBe(4);
      });
    });

    it('keeps live pending sessions and only deletes abandoned uploads after signed URLs expire', async () => {
      await withRepositories(tenant, async ({ media }) => {
        expect(await media.claimAssetDeletion(tenant, assetId)).toBe(false);
      });
      await pool.query(
        "UPDATE iam.media_upload_sessions SET expires_at = '2000-01-01' WHERE id = $1",
        [sessionId]
      );
      await withRepositories(tenant, async ({ media }) => {
        await media.upsertStorageUsage({ instanceId: tenant, totalBytes: 1000, assetCount: 4 });
        expect(await media.claimAssetDeletion(tenant, assetId)).toBe(true);
        expect(await media.claimUploadSession(tenant, sessionId)).toBeNull();
        expect(await media.finalizeAssetDeletion(tenant, assetId)).toBe(true);
        const usage = await media.getStorageUsage(tenant);
        expect(Number(usage?.totalBytes)).toBe(1000);
        expect(usage?.assetCount).toBe(4);
      });
    });

    it('observes a concurrently committed copy before claiming source deletion', async () => {
      const source = await readyAsset();
      const client = await pool.connect();
      let deleting: Promise<boolean> | undefined;
      try {
        await client.query('BEGIN');
        await repositoryForClient(client).upsertAsset({
          ...source,
          id: randomUUID(),
          storageKey: `${tenant}/${randomUUID()}.jpg`,
          editingSourceAssetId: source.id,
        });
        deleting = withRepositories(tenant, ({ media }) =>
          media.claimAssetDeletion(tenant, source.id)
        );
        await waitForAssetLock();
        await client.query('COMMIT');
        expect(await deleting).toBe(false);
        expect(
          (await withRepositories(tenant, ({ media }) => media.getAssetById(tenant, source.id)))
            ?.deletionPending
        ).toBe(false);
      } finally {
        await client.query('ROLLBACK');
        client.release();
        await deleting;
      }
    });

    // #2265: a double submit of the same scan-enabled retry must not see a misleading 409, while
    // a stale retry that still decided on the public intake cannot move the session back.
    it('lets an identical concurrent retry share the move into quarantine and rejects a stale one', async () => {
      const publicKey = `${tenant}/${assetId}.jpg`;
      const quarantineKey = `.quarantine/${tenant}/${assetId}/${sessionId}`;
      const refresh = (
        media: Pick<ReturnType<typeof createMediaRepository>, 'refreshPendingUploadSession'>,
        storageKey: string
      ) =>
        media.refreshPendingUploadSession({
          instanceId: tenant,
          sessionId,
          expectedStorageKey: publicKey,
          storageKey,
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        });
      const client = await pool.connect();
      let concurrent: Promise<boolean> | undefined;
      try {
        await client.query('BEGIN');
        expect(await refresh(repositoryForClient(client), quarantineKey)).toBe(true);
        concurrent = withRepositories(tenant, ({ media }) => refresh(media, quarantineKey));
        await waitForLockOn('iam.media_upload_sessions');
        await client.query('COMMIT');
        expect(await concurrent).toBe(true);
        expect(await withRepositories(tenant, ({ media }) => refresh(media, publicKey))).toBe(
          false
        );
        const session = await withRepositories(tenant, ({ media }) =>
          media.getUploadSessionById(tenant, sessionId)
        );
        expect(session).toMatchObject({ status: 'pending', storageKey: quarantineKey });
      } finally {
        await client.query('ROLLBACK');
        client.release();
        await concurrent;
      }
    });

    it('rejects a copy waiting on a deletion claim and prevents new references', async () => {
      const source = await readyAsset();
      const client = await pool.connect();
      let copying: Promise<PromiseSettledResult<unknown>[]> | undefined;
      try {
        await client.query('BEGIN');
        expect(await repositoryForClient(client).claimAssetDeletion(tenant, source.id)).toBe(true);
        copying = Promise.allSettled([
          withRepositories(tenant, ({ media }) =>
            media.upsertAsset({
              ...source,
              id: randomUUID(),
              storageKey: `${tenant}/${randomUUID()}.jpg`,
              editingSourceAssetId: source.id,
            })
          ),
        ]);
        await waitForAssetLock();
        await client.query('COMMIT');
        expect((await copying)[0]).toMatchObject({
          status: 'rejected',
          reason: new Error('media_editing_source_unavailable'),
        });
        await expect(
          withRepositories(tenant, ({ media }) =>
            media.replaceReferences({
              instanceId: tenant,
              targetType: 'news',
              targetId: 'news-1',
              references: [
                {
                  id: randomUUID(),
                  assetId: source.id,
                  targetType: 'news',
                  targetId: 'news-1',
                  role: 'teaser_image',
                },
              ],
            })
          )
        ).rejects.toThrow('media_reference_asset_unavailable');
      } finally {
        await client.query('ROLLBACK');
        client.release();
        await copying;
      }
    });

    it('releases prepared MP3 references after commit and allows deletion after unlinking', async () => {
      const source = await readyAsset();
      const operationId = randomUUID();
      const identity = { instanceId: tenant, operationId, actorSubject: 'actor' };
      const target = { instanceId: tenant, targetType: 'news', targetId: operationId };
      await withRepositories(tenant, async ({ media }) => {
        await media.upsertAsset({
          ...source,
          mediaType: 'audio',
          mimeType: 'audio/mpeg',
          technical: { scanStatus: 'clean' },
        });
        await media.createContentSaveOperation({
          id: operationId,
          ...target,
          actorSubject: identity.actorSubject,
          status: 'preparing',
          expiresAt: new Date(Date.now() + 60000).toISOString(),
        });
        expect(
          await media.replaceContentSaveOperationReferences({
            ...identity,
            references: [{ id: randomUUID(), assetId: source.id, role: 'gallery_item' }],
          })
        ).toBe(true);
        expect(await media.claimAssetDeletion(tenant, source.id)).toBe(false);
        expect(await media.markContentSaveOperationSavingContent(identity)).toBe(true);
        expect(
          await media.replaceContentSaveOperationReferences({ ...identity, references: [] })
        ).toBe(false);
        expect(await media.claimAssetDeletion(tenant, source.id)).toBe(false);
        expect(await media.commitContentSaveOperation(identity)).toBe(false);
        expect(
          await media.markContentSaveOperationContentSaved({
            ...identity,
            targetId: target.targetId,
          })
        ).toBe(true);
        expect(await media.commitContentSaveOperation(identity)).toBe(true);
        expect(await media.claimAssetDeletion(tenant, source.id)).toBe(false);
        expect(await media.getContentSaveOperation(identity)).toMatchObject({
          status: 'committed',
        });
      });
      expect(
        (
          await pool.query(
            'SELECT id FROM iam.media_content_save_operation_references WHERE operation_id = $1',
            [operationId]
          )
        ).rows
      ).toEqual([]);

      await withRepositories(tenant, async ({ media }) => {
        await media.replaceReferences({ ...target, references: [] });
        expect(await media.commitContentSaveOperation(identity)).toBe(true);
        expect(await media.claimAssetDeletion(tenant, source.id)).toBe(true);
        expect(await media.finalizeAssetDeletion(tenant, source.id)).toBe(true);
      });
    });

    it.each(['saving_content', 'outcome_unknown'] as const)(
      'claims a managed editorial write from %s only once and binds the verified edit target',
      async (status) => {
        const source = await readyAsset();
        const operationId = randomUUID();
        const identity = { instanceId: tenant, operationId, actorSubject: 'actor' };
        const claim = {
          ...identity,
          targetType: 'news',
          targetId: 'news-1',
          assetIds: [source.id],
        };
        await withRepositories(tenant, async ({ media }) => {
          await media.createContentSaveOperation({
            id: operationId,
            instanceId: tenant,
            actorSubject: identity.actorSubject,
            targetType: claim.targetType,
            status: 'preparing',
            expiresAt: new Date(Date.now() + 60000).toISOString(),
          });
          expect(
            await media.replaceContentSaveOperationReferences({
              ...identity,
              references: [{ id: randomUUID(), assetId: source.id, role: 'gallery_item' }],
            })
          ).toBe(true);
          expect(await media.claimEditorialMediaWrite(claim)).toBe(false);
          expect(await media.markContentSaveOperationSavingContent(identity)).toBe(true);
          if (status === 'outcome_unknown') {
            expect(await media.markContentSaveOperationOutcomeUnknown(identity)).toBe(true);
          }
          expect(await media.claimEditorialMediaWrite({ ...claim, actorSubject: 'another' })).toBe(
            false
          );
          expect(await media.claimEditorialMediaWrite({ ...claim, targetType: 'poi' })).toBe(false);
          expect(
            await media.claimEditorialMediaWrite({ ...claim, assetIds: [source.id, randomUUID()] })
          ).toBe(false);
        });
        const results = await Promise.all(
          [claim, { ...claim, targetId: 'news-2' }].map((candidate) =>
            withRepositories(tenant, ({ media }) => media.claimEditorialMediaWrite(candidate))
          )
        );
        expect(results.filter(Boolean)).toHaveLength(1);
        const winner = results[0] ? 'news-1' : 'news-2';
        const loser = results[0] ? 'news-2' : 'news-1';
        await withRepositories(tenant, async ({ media }) => {
          expect(await media.claimEditorialMediaWrite({ ...claim, targetId: winner })).toBe(false);
          expect(await media.getContentSaveOperation(identity)).toMatchObject({ targetId: winner });
          expect(
            await media.markContentSaveOperationContentSaved({ ...identity, targetId: loser })
          ).toBe(false);
          expect(
            await media.markContentSaveOperationContentSaved({ ...identity, targetId: winner })
          ).toBe(true);
          expect(await media.commitContentSaveOperation(identity)).toBe(true);
        });
      }
    );

    it('keeps permanent and prepared references when an incomplete commit is rejected', async () => {
      const source = await readyAsset();
      const operationId = randomUUID();
      const identity = { instanceId: tenant, operationId, actorSubject: 'actor' };
      const target = { instanceId: tenant, targetType: 'news', targetId: operationId };
      const oldReferenceId = randomUUID();
      const preparedId = randomUUID();
      const provisionalId = randomUUID();
      await withRepositories(tenant, async ({ media }) => {
        await media.replaceReferences({
          ...target,
          references: [{ ...target, id: oldReferenceId, assetId: source.id, role: 'teaser_image' }],
        });
        await media.createContentSaveOperation({
          id: operationId,
          ...target,
          actorSubject: identity.actorSubject,
          status: 'preparing',
          expiresAt: new Date(Date.now() + 60000).toISOString(),
        });
        await media.upsertAsset({
          ...source,
          id: provisionalId,
          storageKey: `${tenant}/${provisionalId}.mp3`,
          mediaType: 'audio',
          mimeType: 'audio/mpeg',
          lifecycleStatus: 'provisional',
          provisionalOperationId: operationId,
          provisionalOwnerSubject: identity.actorSubject,
          provisionalDraftId: randomUUID(),
          provisionalExpiresAt: new Date(Date.now() + 60000).toISOString(),
        });
        expect(
          await media.replaceContentSaveOperationReferences({
            ...identity,
            references: [{ id: preparedId, assetId: source.id, role: 'gallery_item' }],
          })
        ).toBe(true);
        expect(
          await media.markContentSaveOperationContentSaved({
            ...identity,
            targetId: target.targetId,
          })
        ).toBe(true);
        expect(await media.commitContentSaveOperation(identity)).toBe(false);
        expect(await media.getContentSaveOperation(identity)).toMatchObject({
          status: 'content_saved',
        });
        expect(await media.getAssetById(tenant, provisionalId)).toMatchObject({
          lifecycleStatus: 'provisional',
        });
      });
      expect(
        (
          await pool.query('SELECT id FROM iam.media_references WHERE target_id = $1', [
            target.targetId,
          ])
        ).rows
      ).toEqual([{ id: oldReferenceId }]);
      expect(
        (
          await pool.query(
            'SELECT id FROM iam.media_content_save_operation_references WHERE operation_id = $1',
            [operationId]
          )
        ).rows
      ).toEqual([{ id: preparedId }]);
    });

    it.each(['variantBytes', 'variantTotalBytes'])(
      'finalizes source/state quota once, including legacy %s',
      async (variantKey) => {
        const source = await readyAsset();
        await withRepositories(tenant, async ({ media }) => {
          await media.upsertAsset({
            ...source,
            byteSize: 100,
            technical: { [variantKey]: 50, editingSourceBytes: 20, editingDocumentBytes: 10 },
          });
          await media.upsertStorageUsage({ instanceId: tenant, totalBytes: 1000, assetCount: 4 });
          expect(await media.claimAssetDeletion(tenant, source.id)).toBe(true);
          expect(await media.finalizeAssetDeletion(tenant, source.id)).toBe(true);
          expect(await media.finalizeAssetDeletion(tenant, source.id)).toBe(false);
          const usage = await media.getStorageUsage(tenant);
          expect(Number(usage?.totalBytes)).toBe(820);
          expect(usage?.assetCount).toBe(3);
        });
      }
    );

    it('enforces tenant-bound source references and private source keys in PostgreSQL', async () => {
      const source = await readyAsset();
      const otherId = randomUUID();
      await withRepositories('media-test-b', ({ media }) =>
        media.upsertAsset({
          ...source,
          id: otherId,
          instanceId: 'media-test-b',
          storageKey: `media-test-b/${otherId}.jpg`,
        })
      );
      await expect(
        pool.query('UPDATE iam.media_assets SET editing_source_asset_id = $1 WHERE id = $2', [
          otherId,
          source.id,
        ])
      ).rejects.toMatchObject({ code: '23503' });
      await expect(
        pool.query('UPDATE iam.media_assets SET editing_source_key = $1 WHERE id = $2', [
          'public/source.jpg',
          source.id,
        ])
      ).rejects.toMatchObject({ code: '23514' });
      await expect(
        pool.query('UPDATE iam.media_assets SET editing_source_asset_id = id WHERE id = $1', [
          source.id,
        ])
      ).rejects.toMatchObject({ code: '23514' });
    });

    it.each([false, true])(
      'only releases booked quota when abandoning provisional assets (ready: %s)',
      async (includeReady) => {
        const instanceId = `media-quota-${includeReady}`;
        const operationId = randomUUID();
        const actorSubject = 'draft-owner';
        const identity = { instanceId, operationId, actorSubject };
        const statuses = [
          { uploadStatus: 'pending', processingStatus: 'pending' },
          { uploadStatus: 'validated', processingStatus: 'pending' },
          { uploadStatus: 'failed', processingStatus: 'failed' },
          { uploadStatus: 'blocked', processingStatus: 'failed' },
          ...(includeReady
            ? [{ uploadStatus: 'processed', processingStatus: 'ready' } as const]
            : []),
        ] as const;
        const ids: string[] = [];
        await withRepositories(instanceId, async ({ media }) => {
          await media.createContentSaveOperation({
            id: operationId,
            instanceId,
            actorSubject,
            targetType: 'news',
            status: 'abandon_pending',
            expiresAt: new Date(Date.now() + 60000).toISOString(),
          });
          await media.upsertStorageUsage({ instanceId, totalBytes: 1000, assetCount: 10 });
          for (const status of statuses) {
            const id = randomUUID();
            ids.push(id);
            if (status.processingStatus === 'ready') {
              expect(
                await media.tryApplyStorageUsageWithinQuota({
                  instanceId,
                  totalBytes: 180,
                  assetCount: 1,
                })
              ).toBe(true);
            }
            await media.upsertAsset({
              id,
              instanceId,
              storageKey: `${instanceId}/${id}.jpg`,
              mediaType: 'image',
              mimeType: 'image/jpeg',
              byteSize: 100,
              visibility: 'public',
              ...status,
              metadata: {},
              technical: { variantBytes: 50, editingSourceBytes: 20, editingDocumentBytes: 10 },
              lifecycleStatus: 'provisional',
              provisionalOperationId: operationId,
              provisionalOwnerSubject: actorSubject,
              provisionalDraftId: randomUUID(),
              provisionalExpiresAt: new Date(Date.now() + 60000).toISOString(),
            });
          }
        });
        const readUsage = async () => {
          const usage = await withRepositories(instanceId, ({ media }) =>
            media.getStorageUsage(instanceId)
          );
          return { totalBytes: Number(usage?.totalBytes), assetCount: usage?.assetCount };
        };
        const expectedBefore = {
          totalBytes: includeReady ? 1180 : 1000,
          assetCount: includeReady ? 11 : 10,
        };
        expect(await readUsage()).toMatchObject(expectedBefore);
        expect(
          await withRepositories(instanceId, ({ media }) =>
            media.finalizeContentSaveOperationCleanup({ ...identity, actorSubject: 'other-actor' })
          )
        ).toBe(false);
        expect(await readUsage()).toMatchObject(expectedBefore);
        expect(
          await withRepositories(instanceId, ({ media }) =>
            media.finalizeContentSaveOperationCleanup(identity)
          )
        ).toBe(true);
        for (const id of ids)
          expect(
            await withRepositories(instanceId, ({ media }) => media.getAssetById(instanceId, id))
          ).toBeNull();
        expect(
          await withRepositories(instanceId, ({ media }) => media.getContentSaveOperation(identity))
        ).toMatchObject({ status: 'abandoned' });
        expect(await readUsage()).toMatchObject({ totalBytes: 1000, assetCount: 10 });
        expect(
          await withRepositories(instanceId, ({ media }) =>
            media.finalizeContentSaveOperationCleanup(identity)
          )
        ).toBe(true);
        expect(await readUsage()).toMatchObject({ totalBytes: 1000, assetCount: 10 });
      }
    );

    it('searches and filters tags inside the tenant in actual PostgreSQL', async () => {
      await withRepositories(tenant, async ({ media }) => {
        const asset = await media.getAssetById(tenant, assetId);
        if (!asset) throw new Error('fixture_asset_missing');
        await media.upsertAsset({ ...asset, metadata: { tags: ['Grünes Rathaus', 'Park'] } });
        expect(await media.listAssets({ instanceId: tenant, tag: 'GRÜNES Rathaus' })).toHaveLength(
          1
        );
        expect(
          await media.listAssets({ instanceId: tenant, search: 'rathaus', tag: 'park' })
        ).toHaveLength(1);
        expect(await media.listAssets({ instanceId: tenant, tag: 'missing' })).toHaveLength(0);
        expect(await media.listAssets({ instanceId: 'media-test-b', tag: 'park' })).toHaveLength(0);
      });
    });

    it('rolls back the claim and job when enqueue fails, then accepts one durable job on retry', async () => {
      const failing: typeof withMediaUploadJobRepositories = (instanceId, work) =>
        withRepositories(instanceId, (repos) =>
          work({
            ...repos,
            enqueue: async () => {
              throw new Error('fixture-enqueue-failure');
            },
          })
        );
      await expect(
        scheduleMediaUploadProcessing({ instanceId: tenant, uploadSessionId: sessionId }, failing)
      ).rejects.toThrow('fixture-enqueue-failure');
      expect(
        (await pool.query('SELECT status FROM iam.media_upload_sessions WHERE id=$1', [sessionId]))
          .rows[0].status
      ).toBe('pending');
      expect(
        (await pool.query('SELECT id FROM iam.studio_jobs WHERE id=$1', [sessionId])).rowCount
      ).toBe(0);
      await scheduleMediaUploadProcessing(
        { instanceId: tenant, uploadSessionId: sessionId },
        withRepositories
      );
      await scheduleMediaUploadProcessing(
        { instanceId: tenant, uploadSessionId: sessionId },
        withRepositories
      );
      expect(
        (
          await pool.query('SELECT id FROM graphile_worker._private_jobs WHERE key=$1', [
            `studio-job:${sessionId}`,
          ])
        ).rowCount
      ).toBe(1);
    });

    it('rolls back a public intake move on enqueue failure and schedules only once on retry', async () => {
      const operationId = randomUUID();
      const draftId = randomUUID();
      const actorSubject = 'media-editor';
      const publicKey = `${tenant}/originals/${assetId}.jpg`;
      const quarantineKey = `.quarantine/${tenant}/${assetId}/${sessionId}`;
      const movedAt = new Date();
      const publicExpiry = new Date(movedAt.getTime() + 30 * 60_000).toISOString();
      const quarantineExpiry = new Date(movedAt.getTime() + 15 * 60_000).toISOString();

      await withRepositories(tenant, async ({ media }) => {
        const asset = await media.getAssetById(tenant, assetId);
        const session = await media.getUploadSessionById(tenant, sessionId);
        if (!asset || !session) throw new Error('fixture_upload_missing');
        await media.createContentSaveOperation({
          id: operationId,
          instanceId: tenant,
          actorSubject,
          targetType: 'news.article',
          status: 'uploading',
          expiresAt: publicExpiry,
        });
        await media.upsertAsset({
          ...asset,
          storageKey: publicKey,
          lifecycleStatus: 'provisional',
          provisionalOperationId: operationId,
          provisionalOwnerSubject: actorSubject,
          provisionalDraftId: draftId,
          provisionalExpiresAt: publicExpiry,
        });
        await media.upsertUploadSession({
          ...session,
          storageKey: publicKey,
          expiresAt: publicExpiry,
        });
      });

      let failEnqueue = true;
      const deleteObject = vi.fn(async () => undefined);
      const handlers = createMediaHttpHandlers({
        withMediaService: (instance, work) =>
          withRepositories(instance, ({ media }) => work(media)),
        withMediaUploadJobRepositories: (instance, work) =>
          withRepositories(instance, (repositories) =>
            work({
              ...repositories,
              enqueue: async (job) => {
                if (failEnqueue) throw new Error('fixture-enqueue-failure');
                await repositories.enqueue(job);
              },
            })
          ),
        storagePort: {
          prepareUpload: async () => ({
            storageKey: quarantineKey,
            uploadUrl: 'https://private.invalid/unused',
            method: 'PUT',
            expiresAt: quarantineExpiry,
          }),
          deleteObject,
        } as never,
        authorizeAction: async () => ({ ok: true }),
        createId: randomUUID,
        now: () => movedAt.toISOString(),
        emitAuditEvent: async () => undefined,
      });

      const retry = () =>
        handlers.initializeUpload(
          new Request('http://localhost/api/v1/iam/media/upload-sessions', {
            method: 'POST',
            body: JSON.stringify({
              instanceId: tenant,
              mediaType: 'image',
              mimeType: 'image/jpeg',
              byteSize: 100000,
              visibility: 'public',
              uploadContext: 'content-save',
              contentSaveOperationId: operationId,
              draftId,
            }),
          }),
          { user: { id: actorSubject, instanceId: tenant } } as never
        );
      const readState = () =>
        withRepositories(tenant, async ({ media }) => ({
          session: await media.getUploadSessionById(tenant, sessionId),
          asset: await media.getAssetById(tenant, assetId),
        }));
      const readJobs = () =>
        pool.query<{ id: string; scheduled_at: Date }>(
          'SELECT id, scheduled_at FROM iam.studio_jobs WHERE idempotency_key = $1',
          [`media-superseded-intake:${sessionId}`]
        );

      const failed = await retry();
      expect({ status: failed.status, body: await failed.json() }).toMatchObject({
        status: 503,
        body: { error: { details: { reason: 'media_superseded_intake_cleanup_unavailable' } } },
      });
      expect(await readState()).toMatchObject({
        session: { storageKey: publicKey, expiresAt: new Date(publicExpiry) },
        asset: { storageKey: publicKey, technical: {} },
      });
      expect((await readJobs()).rowCount).toBe(0);
      expect(deleteObject).not.toHaveBeenCalled();

      failEnqueue = false;
      const retried = await Promise.all([retry(), retry()]);
      expect(retried.map((response) => response.status)).toEqual([200, 200]);
      expect(await readState()).toMatchObject({
        session: { storageKey: quarantineKey },
        asset: { storageKey: quarantineKey, technical: { supersededIntakeKey: publicKey } },
      });
      const { rows } = await readJobs();
      expect(rows).toHaveLength(1);
      expect(rows[0]?.scheduled_at).toEqual(new Date(movedAt.getTime() + 70 * 60_000));
      expect(
        (
          await pool.query('SELECT id FROM graphile_worker._private_jobs WHERE key = $1', [
            `studio-job:${rows[0]?.id}`,
          ])
        ).rowCount
      ).toBe(1);
      expect(deleteObject).toHaveBeenCalledWith({ instanceId: tenant, storageKey: publicKey });
    });

    it('rotates tokens on immediate retries and rejects both a stale publication and another tenant', async () => {
      const interrupted = await withRepositories(tenant, ({ media }) =>
        media.claimUploadSession(tenant, sessionId)
      );
      await pool.query(
        "UPDATE iam.media_upload_sessions SET updated_at=NOW()-INTERVAL '11 minutes' WHERE id=$1",
        [sessionId]
      );
      await scheduleMediaUploadProcessing(
        { instanceId: tenant, uploadSessionId: sessionId },
        withRepositories
      );
      const accepted = await withRepositories(tenant, ({ jobs }) =>
        jobs.getJobById(tenant, sessionId)
      );
      expect(accepted?.inputPayload.replacedClaimToken).toBe(interrupted?.claimToken);
      const first = await withRepositories(tenant, ({ media }) =>
        media.claimUploadSession(tenant, sessionId, true)
      );
      const second = await withRepositories(tenant, ({ media }) =>
        media.claimUploadSession(tenant, sessionId, true)
      );
      if (!first?.claimToken) throw new Error('media_fixture_claim_missing');
      expect(second?.replacedClaimToken).toBe(first.claimToken);
      expect(second?.claimToken).not.toBe(first?.claimToken);
      expect(
        await withRepositories(tenant, ({ media }) =>
          media.lockUploadSessionClaim({
            instanceId: tenant,
            sessionId,
            claimToken: first.claimToken,
          })
        )
      ).toBe(false);
      await expect(
        scheduleMediaUploadProcessing(
          { instanceId: 'media-test-b', uploadSessionId: sessionId },
          withRepositories
        )
      ).rejects.toThrow('media_upload_not_claimable');
    });

    it('marks the asset failed on the persisted final attempt even when the handler context is older', async () => {
      await scheduleMediaUploadProcessing(
        { instanceId: tenant, uploadSessionId: sessionId },
        withRepositories
      );
      const job = await withRepositories(tenant, ({ jobs }) => jobs.getJobById(tenant, sessionId));
      await pool.query("UPDATE iam.studio_jobs SET attempts=5, status='running' WHERE id=$1", [
        sessionId,
      ]);
      const { MediaStorageUnavailableError } = await import('./storage-port.js');
      const handler = createMediaUploadProcessingHandler({
        withMediaService: (instanceId, work) =>
          withRepositories(instanceId, ({ media }) => work(media)),
        resolveStoragePort: async () => {
          throw new MediaStorageUnavailableError('fixture-storage-failure');
        },
        createId: randomUUID,
        emitAuditEvent: vi.fn(),
        getJobAttempts: (instanceId, jobId) =>
          withRepositories(
            instanceId,
            async ({ jobs }) => (await jobs.getJobById(instanceId, jobId))?.attempts ?? 0
          ),
      });
      await expect(
        handler({ job, progressReporter: { reportProgress: vi.fn() } } as never)
      ).rejects.toThrow('media_processing_unavailable');
      const asset = await withRepositories(tenant, ({ media }) =>
        media.getAssetById(tenant, assetId)
      );
      expect(asset?.processingStatus).toBe('failed');
      expect(asset?.technical).toMatchObject({ lastError: { code: 'media_processing_failed' } });
    });

    it('serializes concurrent completions into one job and books successful processing only once', async () => {
      const results = await Promise.allSettled(
        [1, 2].map(() =>
          scheduleMediaUploadProcessing(
            { instanceId: tenant, uploadSessionId: sessionId },
            withRepositories
          )
        )
      );
      expect(results.every((result) => result.status === 'fulfilled')).toBe(true);
      expect(
        (await pool.query('SELECT id FROM iam.studio_jobs WHERE id=$1', [sessionId])).rowCount
      ).toBe(1);
      const body = await sharp({
        create: { width: 20, height: 20, channels: 3, background: 'blue' },
      })
        .jpeg()
        .toBuffer();
      const writeObject = vi.fn(async ({ body }: { body: Uint8Array }) => ({
        byteSize: body.length,
      }));
      const handler = createMediaUploadProcessingHandler({
        withMediaService: (instanceId, work) =>
          withRepositories(instanceId, ({ media }) => work(media)),
        resolveStoragePort: async () =>
          ({
            listObjects: async () => ({ items: [] }),
            readObject: async () => ({ body, byteSize: body.length, contentType: 'image/jpeg' }),
            writeObject,
            deleteObject: async () => undefined,
          }) as never,
        createId: randomUUID,
        emitAuditEvent: vi.fn(),
        getJobAttempts: (instanceId, jobId) =>
          withRepositories(
            instanceId,
            async ({ jobs }) => (await jobs.getJobById(instanceId, jobId))?.attempts ?? 0
          ),
      });
      const job = await withRepositories(tenant, ({ jobs }) => jobs.getJobById(tenant, sessionId));
      const context = { job, progressReporter: { reportProgress: vi.fn() } };
      await handler(context as never);
      const usage = await withRepositories(tenant, ({ media }) => media.getStorageUsage(tenant));
      await handler(context as never);
      const repeated = await withRepositories(tenant, ({ media }) => media.getStorageUsage(tenant));
      expect(usage?.assetCount).toBe(1);
      expect(repeated).toEqual(usage);
      expect(writeObject).toHaveBeenCalledTimes(3);
      expect(
        (await withRepositories(tenant, ({ media }) => media.getAssetById(tenant, assetId)))
          ?.processingStatus
      ).toBe('ready');
    });
    it('persists and independently reads focus metadata without changing files, variants or references', async () => {
      const before = await readyAsset();
      await withRepositories(tenant, async ({ media }) => {
        await media.upsertVariant(tenant, {
          id: randomUUID(),
          assetId,
          variantKey: 'test-thumb',
          presetKey: 'thumbnail',
          format: 'webp',
          width: 20,
          height: 20,
          storageKey: `${tenant}/variants/existing-${assetId}.webp`,
          generationStatus: 'ready',
        });
        await media.replaceReferences({
          instanceId: tenant,
          targetType: 'events.event-record',
          targetId: 'event-focus',
          references: [
            {
              id: randomUUID(),
              assetId,
              targetType: 'events.event-record',
              targetId: 'event-focus',
              role: 'gallery_item',
              sortOrder: 0,
            },
          ],
        });
      });
      const variantsBefore = await withRepositories(tenant, ({ media }) =>
        media.listVariantsByAssetId(tenant, assetId)
      );
      const referencesBefore = await withRepositories(tenant, ({ media }) =>
        media.listReferencesByAssetId(tenant, assetId)
      );
      const handlers = createMediaHttpHandlers({
        withMediaService: (instance, work) =>
          withRepositories(instance, ({ media }) => work(media)),
        storagePort: {} as never,
        authorizeAction: async () => ({ ok: true }),
        emitAuditEvent: async () => undefined,
      });
      for (const focusPoint of [{ x: 0.2, y: 0.8 }, null]) {
        const updated = await handlers.updateMedia(
          new Request(`http://localhost/api/v1/iam/media/${assetId}`, {
            method: 'PATCH',
            body: JSON.stringify({ metadata: { focusPoint } }),
          }),
          { user: { id: 'actor', instanceId: tenant } } as never
        );
        expect(updated.status).toBe(200);
        const readback = await handlers.getMedia(
          new Request(`http://localhost/api/v1/iam/media/${assetId}`),
          { user: { id: 'actor', instanceId: tenant } } as never
        );
        const body = await readback.json();
        expect(body.data.metadata.focusPoint ?? null).toEqual(focusPoint);
        expect(body.data.storageKey).toBe(before.storageKey);
        expect(body.data.byteSize).toBe(before.byteSize);
        expect(body.data.technical).toEqual(before.technical);
        expect(
          await withRepositories(tenant, ({ media }) =>
            media.listVariantsByAssetId(tenant, assetId)
          )
        ).toEqual(variantsBefore);
        expect(
          await withRepositories(tenant, ({ media }) =>
            media.listReferencesByAssetId(tenant, assetId)
          )
        ).toEqual(referencesBefore);
      }
    });
    it.each([false, true])(
      'imports one source concurrently and finalizes quota atomically (quota exceeded: %s)',
      async (quotaExceeded) => {
        const original = await sharp({
          create: { width: 20, height: 20, channels: 3, background: 'blue' },
        })
          .png()
          .toBuffer();
        const sourceKey = `${tenant}/source-${randomUUID()}.png`;
        const objects = new Map<string, Uint8Array>([[sourceKey, original]]);
        const storage = {
          importSource: {
            id: 'own-s3',
            instanceId: tenant,
            prefix: `${tenant}/`,
            visibility: 'public' as const,
          },
          listObjects: async () => ({ items: [], nextCursor: null }),
          statObject: async () => ({
            byteSize: original.length,
            etag: 'immutable-fixture-version',
          }),
          readObject: async ({ storageKey }: { storageKey: string }) => {
            const body = objects.get(storageKey);
            if (!body) throw new Error('fixture_object_missing');
            return {
              body,
              byteSize: body.length,
              etag: 'immutable-fixture-version',
              contentType: 'image/png',
            };
          },
          prepareUpload: async ({
            assetId,
            uploadSessionId,
          }: {
            assetId: string;
            uploadSessionId: string;
          }) => ({
            storageKey: `.protected/${tenant}/${assetId}/intake/${uploadSessionId}`,
            uploadUrl: 'https://private.invalid/unused',
            method: 'PUT' as const,
            expiresAt: new Date(Date.now() + 60_000).toISOString(),
          }),
          writeObject: async ({ storageKey, body }: { storageKey: string; body: Uint8Array }) => {
            objects.set(storageKey, body);
            return { byteSize: body.length };
          },
          deleteObject: async ({ storageKey }: { storageKey: string }) => {
            expect(storageKey).not.toBe(sourceKey);
            objects.delete(storageKey);
          },
        };
        const handlers = createMediaHttpHandlers({
          withMediaService: (instance, work) =>
            withRepositories(instance, ({ media }) => work(media)),
          storagePort: storage as never,
          createId: randomUUID,
          now: () => new Date().toISOString(),
          authorizeAction: async () => ({ ok: true }),
          emitAuditEvent: async () => undefined,
          scheduleUploadProcessing: (input) =>
            scheduleMediaUploadProcessing(input, withRepositories),
        });
        const request = () =>
          new Request('http://localhost/api/v1/iam/media/register', {
            method: 'POST',
            body: JSON.stringify({
              storageKey: sourceKey,
              fileName: 'source.png',
              byteSize: original.length,
              mimeType: 'image/png',
              visibility: 'public',
            }),
          });
        const responses = await Promise.all(
          Array.from({ length: 8 }, () =>
            handlers.registerBucketMedia(request(), {
              user: { id: 'actor', instanceId: tenant },
            } as never)
          )
        );
        expect(responses.every((response) => response.status === 202)).toBe(true);
        const payloads = await Promise.all(responses.map((response) => response.json()));
        const importedId = payloads[0].data.id as string;
        expect(payloads.every((payload) => payload.data.id === importedId)).toBe(true);
        const session = await withRepositories(tenant, ({ media }) =>
          media.getUploadSessionByAssetId(tenant, importedId)
        );
        if (!session) throw new Error('fixture_import_session_missing');
        expect(
          (await pool.query('SELECT id FROM iam.media_assets WHERE id=$1', [importedId])).rowCount
        ).toBe(1);
        expect(
          (
            await pool.query('SELECT id FROM iam.media_upload_sessions WHERE asset_id=$1', [
              importedId,
            ])
          ).rowCount
        ).toBe(1);
        expect(
          (await pool.query('SELECT id FROM iam.studio_jobs WHERE id=$1', [session.id])).rowCount
        ).toBe(1);
        if (quotaExceeded)
          await withRepositories(tenant, ({ media }) =>
            media.upsertStorageQuota({ instanceId: tenant, maxBytes: 1 })
          );
        const worker = createMediaUploadProcessingHandler({
          withMediaService: (instance, work) =>
            withRepositories(instance, ({ media }) => work(media)),
          resolveStoragePort: async () => storage as never,
          createId: randomUUID,
          emitAuditEvent: vi.fn(),
          getJobAttempts: async () => 1,
        });
        const job = await withRepositories(tenant, ({ jobs }) =>
          jobs.getJobById(tenant, session.id)
        );
        const context = { job, progressReporter: { reportProgress: vi.fn() } };
        if (quotaExceeded) await expect(worker(context as never)).rejects.toThrow();
        else {
          await worker(context as never);
          await worker(context as never);
        }
        const saved = await withRepositories(tenant, ({ media }) =>
          media.getAssetById(tenant, importedId)
        );
        const usage = await withRepositories(tenant, ({ media }) => media.getStorageUsage(tenant));
        expect(saved?.processingStatus).toBe(quotaExceeded ? 'failed' : 'ready');
        expect(usage?.assetCount).toBe(quotaExceeded ? 0 : 1);
        expect(Number(usage?.totalBytes)).toBe(
          quotaExceeded ? 0 : original.length + Number(saved?.technical.variantBytes)
        );
        expect(objects.get(sourceKey)).toEqual(original);
        if (!quotaExceeded) expect(objects.get(saved!.storageKey)).toEqual(original);
        expect(
          await withRepositories(tenant, ({ media }) => media.listAssetsByIds(tenant, [importedId]))
        ).toHaveLength(1);
        expect(
          await withRepositories('media-test-b', ({ media }) =>
            media.listAssetsByIds('media-test-b', [importedId])
          )
        ).toHaveLength(0);
      }
    );
  }
);
