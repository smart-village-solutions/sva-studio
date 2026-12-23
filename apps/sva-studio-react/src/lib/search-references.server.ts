import { pluginServerHost } from '@sva/auth-runtime/plugin-server-host';
import type { PluginJobExecutionHandler, PluginServerExecutionHandler } from '@sva/plugin-sdk';
import { searchReferenceType, type SearchQuery } from '@sva/plugin-search/search-contract';
import { z } from 'zod';

import {
  findIndexedReferences,
  readReferenceIndexConnection,
  projectReference,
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

const storeReference = async (instanceId: string, actorUserId: string, input: SaveReference) => {
  if (input.action === 'published' && !(await readReferenceIndexConnection(instanceId)))
    return json({ error: 'not_configured' }, 503);
  return pluginServerHost.withStudioJobLifecycleRepositories(
    instanceId,
    async ({ client, studioJobs, enqueueStudioJob }) => {
      const id = input.identity?.id ?? crypto.randomUUID();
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
        await client.query(
          `INSERT INTO iam.studio_search_references
           (instance_id, id, revision, index_job_id, title, keywords, description, url, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (instance_id, id) DO UPDATE SET revision = EXCLUDED.revision,
           index_job_id = EXCLUDED.index_job_id, title = EXCLUDED.title, keywords = EXCLUDED.keywords,
           description = EXCLUDED.description, url = EXCLUDED.url, status = EXCLUDED.status`,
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
          ]
        );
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

const readSaveBody = async (request: Request): Promise<unknown> => {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('invalid_reference_body');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let body = '';
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) return JSON.parse(body + decoder.decode());
      size += chunk.value.byteLength;
      if (size > 16_384) {
        await reader.cancel();
        throw new Error('invalid_reference_body');
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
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
    const input = saveReference.safeParse(await readSaveBody(request).catch(() => undefined));
    if (!input.success) return json({ error: 'invalid_reference' }, 400);
    return await storeReference(instanceId, context.actor.id, input.data);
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
  const { instanceId } = job;
  const parsed = referenceIdentity.safeParse(job.inputPayload);
  if (!instanceId || !parsed.success)
    throw Object.assign(new Error('search_reference_job_invalid'), {
      cause: { retry: { kind: 'terminal' } },
    });
  const { id, revision } = parsed.data;
  const connection = await readReferenceIndexConnection(instanceId);

  await pluginServerHost.withInstanceDb(instanceId, async (client) => {
    const {
      rows: [reference],
    } = await client.query<
      Pick<SearchReference, 'id' | 'revision' | 'status' | 'keywords'> & {
        indexed_revision: number | null;
      }
    >(
      `SELECT id, revision, status, keywords, indexed_revision
       FROM iam.studio_search_references WHERE instance_id = $1 AND id = $2 FOR UPDATE`,
      [instanceId, id]
    );
    if (!reference || reference.revision !== revision || reference.indexed_revision === revision)
      return;
    if (!connection) throw new Error('search_references_not_configured');
    try {
      await projectReference(
        connection,
        instanceId,
        reference,
        AbortSignal.any([abortSignal, AbortSignal.timeout(10_000)])
      );
    } catch {
      throw new Error('search_reference_projection_failed');
    }
    await client.query(
      'UPDATE iam.studio_search_references SET indexed_revision = $3 WHERE instance_id = $1 AND id = $2',
      [instanceId, id, revision]
    );
  });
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
