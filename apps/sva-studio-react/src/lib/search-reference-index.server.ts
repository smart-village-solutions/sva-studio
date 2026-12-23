import { pluginServerHost } from '@sva/auth-runtime/plugin-server-host';
import { isValidInstanceId } from '@sva/core';
import { setTimeout } from 'node:timers/promises';
import { z } from 'zod';

import { referenceIdentity, type SearchReferenceFields } from './search-references.js';

import {
  meilisearchPublicConfigSchema,
  meilisearchReferenceIndex,
} from './instance-interface-meilisearch.js';
import { parseSecretConfig } from './instance-interface-record-mapping.server.js';

type ReferenceIndexConnection = Readonly<{ origin: string; index: string; key: string }>;

export const readSearchReferenceJson = async (
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number
): Promise<unknown> => {
  const reader = body?.getReader();
  if (!reader) throw new Error('invalid_reference_body');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let content = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(content + decoder.decode());
      size += value.byteLength;
      if (size > maxBytes) throw new Error('invalid_reference_body');
      content += decoder.decode(value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
};

export const readReferenceIndexConnection = async (
  instanceId: string
): Promise<ReferenceIndexConnection | null> => {
  if (!isValidInstanceId(instanceId)) return null;
  const entry = await pluginServerHost.loadDefaultExternalInterfaceRecord(
    instanceId,
    'meilisearch'
  );
  if (
    entry?.instanceId !== instanceId ||
    entry.ownerKind !== 'host' ||
    !entry.enabled ||
    entry.visibleStatus !== 'ok'
  )
    return null;
  const config = meilisearchPublicConfigSchema.safeParse(entry.publicConfig);
  if (!config.success || config.data.origin !== entry.baseUrl) return null;
  const key = parseSecretConfig(entry.secretConfigCiphertext, entry.id).referenceApiKey;
  return key
    ? {
        origin: config.data.origin,
        index: meilisearchReferenceIndex(instanceId, config.data.environment),
        key,
      }
    : null;
};

const callIndex = async (
  config: ReferenceIndexConnection,
  path: string,
  init: RequestInit,
  signal: AbortSignal
): Promise<unknown> => {
  const { fetchPublicHttps } = await import('@sva/server-runtime');
  const response = await fetchPublicHttps(new URL(path, config.origin), {
    ...init,
    signal: AbortSignal.any([signal, AbortSignal.timeout(3_000)]),
    redirect: 'error',
    headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json' },
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('search_references_index_unavailable');
  }
  return readSearchReferenceJson(response.body, 1024 * 1024);
};

const resultPage = z.object({
  hits: z.array(referenceIdentity.extend({ tenant: z.string() })).max(100),
});
const task = z.object({ taskUid: z.number().int().nonnegative() });
const taskState = z.object({
  status: z.enum(['enqueued', 'processing', 'succeeded', 'failed', 'canceled']),
});

export const findIndexedReferences = async (tenant: string, q: string) => {
  const config = await readReferenceIndexConnection(tenant);
  if (!config) throw new Error('search_references_not_configured');
  const hits = new Map<string, number>();
  const signal = AbortSignal.timeout(5_000);
  for (let offset = 0; offset < 1000; offset += 100) {
    const page = resultPage.parse(
      await callIndex(
        config,
        `/indexes/${config.index}/search`,
        {
          method: 'POST',
          body: JSON.stringify({
            q,
            filter: `tenant = ${JSON.stringify(tenant)}`,
            attributesToRetrieve: ['id', 'tenant', 'revision'],
            limit: 100,
            offset,
          }),
        },
        signal
      )
    );
    for (const hit of page.hits) if (hit.tenant === tenant) hits.set(hit.id, hit.revision);
    if (page.hits.length < 100) return { hits, complete: true };
  }
  return { hits, complete: false };
};

export const submitReferenceProjection = async (
  config: ReferenceIndexConnection,
  tenant: string,
  reference: {
    id: string;
    revision: number;
    status: string;
    keywords: SearchReferenceFields['keywords'];
  },
  signal: AbortSignal
) => {
  const documentsPath = `/indexes/${config.index}/documents`;
  const published = reference.status === 'published';
  const submitted = task.parse(
    await callIndex(
      config,
      published ? documentsPath : `${documentsPath}/${reference.id}`,
      {
        method: published ? 'POST' : 'DELETE',
        ...(published
          ? {
              body: JSON.stringify([
                {
                  id: reference.id,
                  tenant,
                  revision: reference.revision,
                  keywords: reference.keywords,
                },
              ]),
            }
          : {}),
      },
      signal
    )
  );
  return submitted.taskUid;
};

export const waitForReferenceProjection = async (
  config: ReferenceIndexConnection,
  taskUid: number,
  signal: AbortSignal
): Promise<boolean> => {
  for (let attempt = 0; attempt < 20; attempt++) {
    const state = taskState.parse(await callIndex(config, `/tasks/${taskUid}`, {}, signal));
    if (state.status === 'succeeded') return true;
    if (state.status === 'failed' || state.status === 'canceled') return false;
    await setTimeout(250, undefined, { signal });
  }
  throw new Error('search_references_index_task_unconfirmed');
};
