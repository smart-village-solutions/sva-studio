import { pluginServerHost } from '@sva/auth-runtime/plugin-server-host';
import type { PluginJobExecutionHandler, PluginServerExecutionHandler } from '@sva/plugin-sdk';
import { searchReferenceType, type SearchQuery } from '@sva/plugin-search/search-contract';
import { createHash } from 'node:crypto';
import { z } from 'zod';

import {
  findIndexedReferences,
  readReferenceIndexConnection,
  readSearchReferenceJson,
  submitReferenceProjection,
  waitForReferenceProjection,
} from './search-reference-index.server.js';
import {
  referenceIdentity,
  saveReference,
  type SearchReference,
  type SaveReference,
} from './search-references.js';

const jobTypeId = 'search.references.index';
const listSize = 50;
const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
  });

const listReferences = async (instanceId: string, cursor: string | null) => {
  const configured = Boolean(await readReferenceIndexConnection(instanceId));
  return pluginServerHost.withInstanceDb(instanceId, async (client) => {
    const { rows } = await client.query<SearchReference>(
      `SELECT r.id, r.title, r.keywords, r.description, r.url, r.revision, r.status,
        CASE WHEN r.indexed_revision = r.revision AND r.status = 'published' THEN 'ready'
             WHEN r.indexed_revision = r.revision OR r.index_job_id IS NULL THEN 'none'
             WHEN j.status IN ('queued', 'running', 'retrying') THEN 'pending'
             ELSE 'failed' END AS indexing
       FROM iam.studio_search_references r
       LEFT JOIN iam.studio_jobs j ON j.id = r.index_job_id AND j.instance_id = r.instance_id
       WHERE r.instance_id = $1 AND ($2::uuid IS NULL OR r.id > $2::uuid)
       ORDER BY r.id LIMIT $3`,
      [instanceId, cursor, listSize + 1]
    );
    return {
      items: rows.slice(0, listSize),
      next: rows.length > listSize ? rows[listSize - 1]?.id : undefined,
      configured,
    };
  });
};

const storeReference = async (
  instanceId: string,
  actorUserId: string,
  input: SaveReference,
  id: string
) => {
  const configured =
    input.action !== 'published' || Boolean(await readReferenceIndexConnection(instanceId));
  return pluginServerHost.withStudioJobLifecycleRepositories(
    instanceId,
    async ({ client, studioJobs, enqueueStudioJob }) => {
      const previous = input.identity
        ? (
            await client.query<
              Pick<SearchReference, 'revision' | 'status'> & { cleanup_pending: boolean }
            >(
              `SELECT revision, status,
                 index_job_id IS NOT NULL AND indexed_revision IS DISTINCT FROM revision AS cleanup_pending
               FROM iam.studio_search_references WHERE instance_id = $1 AND id = $2 FOR UPDATE`,
              [instanceId, id]
            )
          ).rows[0]
        : undefined;
      if (input.identity && (!previous || input.identity.revision !== previous.revision))
        return json({ error: 'conflict' }, 409);
      if (
        (input.action === 'draft' && previous?.status === 'published') ||
        (input.action === 'withdrawn' && previous?.status === 'draft')
      )
        return json({ error: 'invalid_transition' }, 400);
      if (input.identity && !configured) return json({ error: 'not_configured' }, 503);

      const revision = (previous?.revision ?? 0) + 1;
      const indexChange = input.action !== 'draft' || previous?.cleanup_pending;
      const jobId = indexChange ? crypto.randomUUID() : null;
      if (input.action === 'withdrawn') {
        await client.query(
          `UPDATE iam.studio_search_references SET status = 'withdrawn', revision = $3, index_job_id = $4
         WHERE instance_id = $1 AND id = $2`,
          [instanceId, id, revision, jobId]
        );
      } else {
        const { rowCount } = await client.query(
          `INSERT INTO iam.studio_search_references
           (instance_id, id, revision, index_job_id, title, keywords, description, url, status)
         SELECT $1::text, $2::uuid, $3::integer, $4::uuid, $5::text, $6::text[], $7::text, $8::text, $9::text
         WHERE $10::boolean
         ON CONFLICT (instance_id, id) ${
           input.identity
             ? `DO UPDATE SET revision = EXCLUDED.revision,
           index_job_id = EXCLUDED.index_job_id, title = EXCLUDED.title, keywords = EXCLUDED.keywords,
           description = EXCLUDED.description, url = EXCLUDED.url, status = EXCLUDED.status`
             : 'DO NOTHING'
         }`,
          [
            instanceId,
            id,
            revision,
            jobId,
            input.title,
            input.keywords,
            input.description,
            input.url,
            input.action,
            configured,
          ]
        );
        if (!input.identity && rowCount === 0) {
          const replay = await client.query(
            `SELECT 1 FROM iam.studio_search_references
             WHERE instance_id = $1 AND id = $2 AND revision = 1
               AND title = $3 AND keywords = $4 AND description = $5 AND url = $6 AND status = $7`,
            [
              instanceId,
              id,
              input.title,
              input.keywords,
              input.description,
              input.url,
              input.action,
            ]
          );
          if (replay.rowCount) return json({ id, revision: 1 });
          return configured
            ? json({ error: 'conflict' }, 409)
            : json({ error: 'not_configured' }, 503);
        }
      }
      if (jobId) {
        const job = await studioJobs.createJob({
          id: jobId,
          instanceId,
          source: 'plugin',
          pluginId: 'search',
          jobTypeId,
          queueName: `search-references:${instanceId}`,
          status: 'queued',
          attempts: 0,
          maxAttempts: 5,
          scheduledAt: new Date().toISOString(),
          idempotencyKey: `${id}:${revision}`,
          inputPayload: { id, revision },
        });
        await enqueueStudioJob({ instanceId, jobId, queueName: job.queueName, maxAttempts: 5 });
      }
      await pluginServerHost.insertActivityLog(client, {
        instanceId,
        actorUserId,
        eventType: 'plugin_action_authorized',
        outcome: 'success',
        pluginAction: {
          actionId: 'search.references.manage',
          actionNamespace: 'search',
          actionOwner: 'search',
          result: 'success',
          resourceType: 'search.reference',
          resourceId: id,
          reasonCode: input.action,
        },
      });
      return json({ id, revision });
    }
  );
};

export const handleSearchReferences: PluginServerExecutionHandler = async (context) => {
  if (context.scope !== 'tenant' || !context.actor.instanceId)
    return json({ error: 'forbidden' }, 403);
  const instanceId = context.actor.instanceId;
  const { request } = context;
  try {
    if (context.handlerId === 'search.references.list' && request.method === 'GET') {
      const cursor = new URL(request.url).searchParams.get('after');
      if (cursor !== null && !z.uuid().safeParse(cursor).success)
        return json({ error: 'invalid_cursor' }, 400);
      return json(await listReferences(instanceId, cursor));
    }
    if (context.handlerId !== 'search.references.save' || request.method !== 'POST')
      return json({ error: 'forbidden' }, 403);
    const csrfError = pluginServerHost.validateCsrf(request);
    if (csrfError) return csrfError;
    const input = saveReference.safeParse(
      await readSearchReferenceJson(request.body, 16_384).catch(() => undefined)
    );
    if (!input.success) return json({ error: 'invalid_reference' }, 400);
    const id = z
      .uuid()
      .safeParse(input.data.identity?.id ?? request.headers.get('Idempotency-Key'));
    if (!id.success) return json({ error: 'invalid_idempotency_key' }, 400);
    return await storeReference(instanceId, context.actor.id, input.data, id.data);
  } catch {
    const { createSdkLogger } = await import('@sva/server-runtime');
    createSdkLogger({ component: 'search-references' }).error(
      'studio_search_reference_request_failed',
      {
        operation: context.handlerId,
      }
    );
    return json({ error: 'unavailable' }, 503);
  }
};

export const indexSearchReference: PluginJobExecutionHandler = async ({ job, abortSignal }) => {
  const { instanceId, workerId } = job;
  const parsed = referenceIdentity.safeParse(job.inputPayload);
  if (!instanceId || !workerId || !parsed.success)
    throw Object.assign(new Error('search_reference_job_invalid'), {
      cause: { retry: { kind: 'terminal' } },
    });
  const { id, revision } = parsed.data;
  const connection = await readReferenceIndexConnection(instanceId);
  if (!connection) throw new Error('search_references_not_configured');
  const destination = createHash('sha256')
    .update(connection.origin)
    .update('/')
    .update(connection.index)
    .digest('hex');
  const checkpoint = z
    .object({ destination: z.string(), taskUid: z.number().int().nonnegative() })
    .safeParse(job.progress?.details);
  const claim = { instanceId, jobId: job.id, attempts: job.attempts, workerId };

  try {
    const taskUid = await pluginServerHost.withStudioJobLifecycleRepositories(
      instanceId,
      async ({ client, studioJobs }) => {
        const {
          rows: [reference],
        } = await client.query<Pick<SearchReference, 'id' | 'revision' | 'status' | 'keywords'>>(
          `SELECT id, revision, status, keywords FROM iam.studio_search_references
           WHERE instance_id = $1 AND id = $2 AND revision = $3 AND index_job_id = $4
             AND indexed_revision IS DISTINCT FROM revision FOR UPDATE`,
          [instanceId, id, revision, job.id]
        );
        if (!reference) return;
        if (checkpoint.success && checkpoint.data.destination === destination)
          return checkpoint.data.taskUid;
        const submitted = await submitReferenceProjection(
          connection,
          instanceId,
          reference,
          abortSignal
        );
        const saved = await studioJobs.updateJobProgressWithLease({
          ...claim,
          lastProgressAt: new Date().toISOString(),
          progress: {
            completedSteps: 0,
            totalSteps: 1,
            details: { destination, taskUid: submitted },
          },
        });
        if (!saved) throw new Error('search_reference_lease_lost');
        return submitted;
      }
    );
    if (taskUid === undefined) return;

    const succeeded = await waitForReferenceProjection(
      connection,
      taskUid,
      AbortSignal.any([abortSignal, AbortSignal.timeout(10_000)])
    );
    if (!succeeded) {
      await pluginServerHost.withStudioJobRepository(instanceId, (repository) =>
        repository.updateJobProgressWithLease({
          ...claim,
          lastProgressAt: new Date().toISOString(),
          progress: { completedSteps: 0, totalSteps: 1 },
        })
      );
      throw new Error('search_reference_index_task_failed');
    }

    const active = await readReferenceIndexConnection(instanceId);
    if (active?.origin !== connection.origin || active.index !== connection.index)
      throw new Error('search_reference_index_changed');
    const { rowCount } = await pluginServerHost.withInstanceDb(instanceId, (client) =>
      client.query(
        `UPDATE iam.studio_search_references SET indexed_revision = $3
         WHERE instance_id = $1 AND id = $2 AND revision = $3 AND index_job_id = $4`,
        [instanceId, id, revision, job.id]
      )
    );
    if (rowCount) return { progress: { completedSteps: 1, totalSteps: 1 } };
  } catch {
    throw new Error('search_reference_projection_failed');
  }
};

export const readSearchReferences = async (instanceId: string, query: SearchQuery) => {
  const hasReferences = await pluginServerHost.withInstanceDb(
    instanceId,
    async (client) =>
      (
        await client.query(
          "SELECT 1 FROM iam.studio_search_references WHERE instance_id = $1 AND status = 'published' LIMIT 1",
          [instanceId]
        )
      ).rowCount > 0
  );
  if (!hasReferences) return { documents: [], complete: true };
  const { hits, complete } = await findIndexedReferences(instanceId, query.q);
  return pluginServerHost.withInstanceDb(instanceId, async (client) => {
    const { rows } = await client.query<
      Pick<SearchReference, 'id' | 'revision' | 'title' | 'description' | 'url'>
    >(
      `SELECT id, revision, title, description, url FROM iam.studio_search_references
       WHERE instance_id = $1 AND id = ANY($2::uuid[]) AND status = 'published' AND indexed_revision = revision`,
      [instanceId, [...hits.keys()]]
    );
    return {
      documents: rows
        .filter((row) => hits.get(row.id) === row.revision)
        .map((row) => ({
          id: row.id,
          contentType: searchReferenceType,
          title: row.title,
          excerpt: row.description,
          href: row.url,
          categories: [],
          providerId: '',
          providerName: '',
        })),
      complete,
    };
  });
};
