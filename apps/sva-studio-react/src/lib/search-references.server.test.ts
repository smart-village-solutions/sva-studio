import type { PluginJobHandlerContext, PluginServerHandlerExecutionContext } from '@sva/plugin-sdk';
import { parseSearchQuery } from '@sva/plugin-search/search-contract';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  query: vi.fn(),
  withDb: vi.fn(),
  withTransaction: vi.fn(),
  csrf: vi.fn(),
  createJob: vi.fn(),
  updateJobProgress: vi.fn(),
  enqueue: vi.fn(),
  audit: vi.fn(),
  fetch: vi.fn(),
  interfaceRecord: vi.fn(),
  decrypt: vi.fn(),
}));
vi.mock('@sva/auth-runtime/plugin-server-host', () => ({
  pluginServerHost: {
    withInstanceDb: state.withDb,
    loadDefaultExternalInterfaceRecord: state.interfaceRecord,
    withStudioJobLifecycleRepositories: state.withTransaction,
    withStudioJobRepository: (_tenant: string, work: (repo: unknown) => unknown) =>
      work({ updateJobProgressWithLease: state.updateJobProgress }),
    validateCsrf: state.csrf,
    insertActivityLog: state.audit,
  },
}));
vi.mock('@sva/server-runtime', () => ({
  fetchPublicHttps: state.fetch,
  createSdkLogger: () => ({ error: vi.fn() }),
}));

vi.mock('./instance-interface-record-mapping.server.js', () => ({
  parseSecretConfig: state.decrypt,
}));

import {
  handleSearchReferences,
  indexSearchReference,
  readSearchReferences,
} from './search-references.server.js';

const tenant = 'tenant-a';
const source = {
  id: 'existing-meilisearch',
  instanceId: tenant,
  ownerKind: 'host',
  enabled: true,
  visibleStatus: 'ok',
  baseUrl: 'https://meili.example',
  publicConfig: { origin: 'https://meili.example', environment: 'test', municipalityIds: '1' },
  secretConfigCiphertext: 'encrypted-test-config',
};
const currentId = 'c0dffe23-59fd-4ad4-a5a2-f991c1fe5f1c';
const jobId = 'c0dffe23-59fd-4ad4-a5a2-f991c1fe5f10';
const obsoleteId = 'c0dffe23-59fd-4ad4-a5a2-f991c1fe5f1d';
const foreignId = 'c0dffe23-59fd-4ad4-a5a2-f991c1fe5f1e';
const fields = {
  title: 'Rathaus',
  keywords: ['Ausweis', 'Termin'],
  description: 'Einen Termin buchen',
  url: 'https://town.example/appointment',
};

const context = (
  input: unknown,
  scope: 'tenant' | 'platform' = 'tenant',
  createId: string | null = currentId
): PluginServerHandlerExecutionContext => ({
  request: new Request('https://studio.example/api/v1/plugins/search/references', {
    method: 'POST',
    headers: createId ? { 'Idempotency-Key': createId } : {},
    body: JSON.stringify(input),
  }),
  sessionId: 'session',
  pluginId: 'search',
  handlerId: 'search.references.save',
  scope,
  pathParams: {},
  actor: { id: 'editor', roles: [], instanceId: tenant },
});

const job = (revision: number, progress?: unknown) =>
  ({
    job: {
      id: jobId,
      instanceId: tenant,
      workerId: 'worker',
      attempts: 1,
      progress,
      inputPayload: { id: currentId, revision },
    },
    abortSignal: new AbortController().signal,
  }) as unknown as PluginJobHandlerContext;

beforeEach(() => {
  vi.resetAllMocks();
  state.interfaceRecord.mockResolvedValue(source);
  state.decrypt.mockReturnValue({
    apiKey: 'existing-read-key',
    referenceApiKey: 'restricted-test-key',
  });
  state.query.mockImplementation(async (sql: string, params: unknown[]) => ({
    rows: [],
    rowCount: sql.includes('INSERT INTO iam.studio_search_references') && params[9] ? 1 : 0,
  }));
  state.withDb.mockImplementation((_tenant, work) => work({ query: state.query }));
  state.withTransaction.mockImplementation((_tenant, work) =>
    work({
      client: { query: state.query },
      studioJobs: {
        createJob: state.createJob,
        updateJobProgressWithLease: state.updateJobProgress,
      },
      enqueueStudioJob: state.enqueue,
    })
  );
  state.createJob.mockImplementation(async (input) => input);
  state.updateJobProgress.mockResolvedValue(true);
});

describe('Studio search reference boundary', () => {
  it('paginates the current tenant list and rejects an invalid cursor before querying', async () => {
    const list = (after?: string) => {
      const url = new URL('https://studio.example/api/v1/plugins/search/references');
      if (after) url.searchParams.set('after', after);
      return handleSearchReferences({
        ...context({}),
        handlerId: 'search.references.list',
        request: new Request(url),
      });
    };
    expect((await list('not-a-cursor')).status).toBe(400);
    expect(state.query).not.toHaveBeenCalled();
    const items = Array.from({ length: 51 }, (_, index) => ({
      ...fields,
      id: `c0dffe23-59fd-4ad4-a5a2-f991c1fe5f${index.toString(16).padStart(2, '0')}`,
      revision: 1,
      status: 'draft',
      indexing: 'none',
    }));
    state.query.mockResolvedValueOnce({ rows: items, rowCount: items.length });
    const cursor = items[49]?.id;
    await expect((await list()).json()).resolves.toEqual({
      items: items.slice(0, 50),
      next: cursor,
      configured: true,
    });
    expect(state.query).toHaveBeenLastCalledWith(
      expect.stringContaining('WHERE r.instance_id = $1'),
      [tenant, null, 51]
    );
    state.query.mockResolvedValueOnce({ rows: items.slice(50), rowCount: 1 });
    await expect((await list(cursor)).json()).resolves.toEqual({
      items: items.slice(50),
      configured: true,
    });
    expect(state.query).toHaveBeenLastCalledWith(expect.any(String), [tenant, cursor, 51]);
  });

  it('rejects Root, CSRF failures, forged tenant input and non-HTTPS targets before persistence', async () => {
    expect(
      (await handleSearchReferences(context({ ...fields, action: 'draft' }, 'platform'))).status
    ).toBe(403);
    state.csrf.mockReturnValueOnce(new Response(null, { status: 403 }));
    expect((await handleSearchReferences(context({ ...fields, action: 'draft' }))).status).toBe(
      403
    );
    for (const input of [
      { ...fields, url: 'javascript:alert(1)' },
      { ...fields, url: 'https://user:pass@town.example/' },
      { ...fields, instanceId: 'tenant-b' },
      { ...fields, keywords: [] },
    ])
      expect((await handleSearchReferences(context({ ...input, action: 'draft' }))).status).toBe(
        400
      );
    expect(state.withTransaction).not.toHaveBeenCalled();
    expect(
      (await handleSearchReferences(context({ ...fields, action: 'draft' }, 'tenant', null))).status
    ).toBe(400);
  });

  it('keeps drafts available and refuses publication with only the existing read key', async () => {
    state.decrypt.mockReturnValue({ apiKey: 'existing-read-key' });
    expect((await handleSearchReferences(context({ ...fields, action: 'published' }))).status).toBe(
      503
    );
    expect((await handleSearchReferences(context({ ...fields, action: 'draft' }))).status).toBe(
      200
    );
    expect(state.interfaceRecord).toHaveBeenCalledExactlyOnceWith(tenant, 'meilisearch');
    expect(state.createJob).not.toHaveBeenCalled();
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it('rejects a connection returned for another tenant', async () => {
    state.interfaceRecord.mockResolvedValue({ ...source, instanceId: 'tenant-b' });
    expect((await handleSearchReferences(context({ ...fields, action: 'published' }))).status).toBe(
      503
    );
    expect(state.decrypt).not.toHaveBeenCalled();
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it('stages the projection and audit with the tenant write and leaves the link outside the job', async () => {
    const response = await handleSearchReferences(context({ ...fields, action: 'published' }));
    expect(response.status).toBe(200);
    const { id } = await response.json();
    expect(state.withTransaction).toHaveBeenCalledExactlyOnceWith(tenant, expect.any(Function));
    expect(state.query.mock.calls[0]?.[1]).toEqual([
      tenant,
      id,
      1,
      expect.any(String),
      fields.title,
      fields.keywords,
      fields.description,
      fields.url,
      'published',
      true,
    ]);
    expect(state.createJob).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        instanceId: tenant,
        inputPayload: { id, revision: 1 },
        jobTypeId: 'search.references.index',
      })
    );
    expect(state.enqueue).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ instanceId: tenant })
    );
    expect(state.audit).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.objectContaining({
        instanceId: tenant,
        pluginAction: expect.objectContaining({ resourceId: id, reasonCode: 'published' }),
      })
    );
  });

  it('replays a committed create with the same key without another job or audit event', async () => {
    const body = { ...fields, action: 'published' };
    await expect((await handleSearchReferences(context(body))).json()).resolves.toEqual({
      id: currentId,
      revision: 1,
    });
    state.query.mockResolvedValueOnce({ rowCount: 0 }).mockResolvedValueOnce({ rowCount: 1 });
    await expect((await handleSearchReferences(context(body))).json()).resolves.toEqual({
      id: currentId,
      revision: 1,
    });
    state.query.mockResolvedValueOnce({ rowCount: 0 }).mockResolvedValueOnce({ rowCount: 0 });
    expect((await handleSearchReferences(context({ ...body, title: 'Neuer Titel' }))).status).toBe(
      409
    );
    expect(state.createJob).toHaveBeenCalledTimes(1);
    expect(state.enqueue).toHaveBeenCalledTimes(1);
    expect(state.audit).toHaveBeenCalledTimes(1);
  });

  it('requires the current revision and makes a withdrawal effective before touching Meilisearch', async () => {
    state.query.mockResolvedValue({ rows: [{ revision: 2, status: 'published' }], rowCount: 1 });
    expect(
      (
        await handleSearchReferences(
          context({
            action: 'withdrawn',
            identity: { id: currentId, revision: 1 },
          })
        )
      ).status
    ).toBe(409);
    expect(state.enqueue).not.toHaveBeenCalled();
    expect(
      (
        await handleSearchReferences(
          context({
            action: 'withdrawn',
            identity: { id: currentId, revision: 2 },
          })
        )
      ).status
    ).toBe(200);
    expect(state.query).toHaveBeenCalledWith(expect.stringContaining("status = 'withdrawn'"), [
      tenant,
      currentId,
      3,
      expect.any(String),
    ]);
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it('keeps publication transitions valid and refuses an update when the index is unconfigured', async () => {
    const identity = { id: currentId, revision: 2 };
    state.query.mockResolvedValueOnce({
      rows: [{ revision: 2, status: 'published' }],
      rowCount: 1,
    });
    expect(
      (await handleSearchReferences(context({ ...fields, identity, action: 'draft' }))).status
    ).toBe(400);
    state.query.mockResolvedValueOnce({ rows: [{ revision: 2, status: 'draft' }], rowCount: 1 });
    expect((await handleSearchReferences(context({ identity, action: 'withdrawn' }))).status).toBe(
      400
    );
    state.decrypt.mockReturnValue({ apiKey: 'existing-read-key' });
    state.query.mockResolvedValueOnce({
      rows: [{ revision: 2, status: 'published' }],
      rowCount: 1,
    });
    expect(
      (await handleSearchReferences(context({ ...fields, identity, action: 'published' }))).status
    ).toBe(503);
    expect(state.enqueue).not.toHaveBeenCalled();
  });

  it('projects only the current revision and only acknowledges a successful index task', async () => {
    state.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    state.query.mockResolvedValue({
      rows: [
        {
          id: currentId,
          revision: 2,
          status: 'published',
          keywords: fields.keywords,
          indexed_revision: null,
        },
      ],
      rowCount: 1,
    });
    await indexSearchReference(job(1));
    expect(state.fetch).not.toHaveBeenCalled();

    state.fetch
      .mockResolvedValueOnce(Response.json({ taskUid: 5 }))
      .mockResolvedValueOnce(Response.json({ status: 'failed' }));
    await expect(indexSearchReference(job(2))).rejects.toThrow(
      'search_reference_projection_failed'
    );
    expect(state.query.mock.calls.some(([sql]) => sql.includes('SET indexed_revision'))).toBe(
      false
    );

    state.fetch
      .mockResolvedValueOnce(Response.json({ taskUid: 6 }))
      .mockResolvedValueOnce(Response.json({ status: 'succeeded' }));
    await indexSearchReference(job(2));
    expect(JSON.parse(String(state.fetch.mock.calls[2]?.[1]?.body))).toEqual([
      { id: currentId, tenant, revision: 2, keywords: fields.keywords },
    ]);
    expect(state.query).toHaveBeenLastCalledWith(expect.stringContaining('SET indexed_revision'), [
      tenant,
      currentId,
      2,
      jobId,
    ]);
  });

  it('polls the same accepted Meilisearch task after a lost polling attempt', async () => {
    state.query.mockResolvedValue({
      rows: [{ id: currentId, keywords: fields.keywords, status: 'published', revision: 2 }],
      rowCount: 1,
    });
    state.fetch
      .mockResolvedValueOnce(Response.json({ taskUid: 5 }))
      .mockRejectedValueOnce(new Error('timeout'));
    await expect(indexSearchReference(job(2))).rejects.toThrow(
      'search_reference_projection_failed'
    );
    const progress = state.updateJobProgress.mock.calls[0]?.[0].progress;
    expect(progress.details).toEqual({ destination: expect.any(String), taskUid: 5 });
    state.fetch.mockResolvedValueOnce(Response.json({ status: 'succeeded' }));
    await indexSearchReference(job(2, progress));
    expect(state.fetch.mock.calls.map(([url]) => url.pathname)).toEqual([
      '/indexes/studio_search_references_test_tenant-a/documents',
      '/tasks/5',
      '/tasks/5',
    ]);
    expect(state.query).toHaveBeenLastCalledWith(expect.stringContaining('SET indexed_revision'), [
      tenant,
      currentId,
      2,
      jobId,
    ]);
  });

  it('does not acknowledge a completed task after the tenant switches its Meilisearch index', async () => {
    state.query.mockResolvedValue({
      rows: [{ id: currentId, keywords: fields.keywords, status: 'published', revision: 2 }],
      rowCount: 1,
    });
    state.fetch
      .mockResolvedValueOnce(Response.json({ taskUid: 5 }))
      .mockResolvedValueOnce(Response.json({ status: 'succeeded' }));
    state.interfaceRecord.mockResolvedValueOnce(source).mockResolvedValueOnce({
      ...source,
      publicConfig: { ...source.publicConfig, environment: 'staging' },
    });
    await expect(indexSearchReference(job(2))).rejects.toThrow(
      'search_reference_projection_failed'
    );
    expect(state.updateJobProgress).toHaveBeenCalledTimes(1);
    expect(state.query.mock.calls.some(([sql]) => sql.includes('SET indexed_revision'))).toBe(
      false
    );
  });

  it('cancels oversized successful responses without resolving references from them', async () => {
    state.query.mockResolvedValueOnce({ rows: [{}], rowCount: 1 });
    const cancel = vi.fn();
    state.fetch.mockResolvedValueOnce(
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(1024 * 1024 + 1));
          },
          cancel,
        })
      )
    );
    await expect(readSearchReferences(tenant, parseSearchQuery({ q: 'Termin' }))).rejects.toThrow(
      'invalid_reference_body'
    );
    expect(cancel).toHaveBeenCalledOnce();
    expect(state.query).toHaveBeenCalledTimes(1);
  });

  it('hydrates only current published hits for the active tenant', async () => {
    state.query.mockResolvedValueOnce({ rows: [{}], rowCount: 1 }).mockResolvedValueOnce({
      rows: [
        { ...fields, id: currentId, revision: 2 },
        { ...fields, id: obsoleteId, revision: 3 },
      ],
      rowCount: 2,
    });
    state.fetch.mockResolvedValueOnce(
      Response.json({
        hits: [
          { id: currentId, tenant, revision: 2 },
          { id: obsoleteId, tenant, revision: 2 },
          { id: foreignId, tenant: 'tenant-b', revision: 2 },
        ],
      })
    );
    const result = await readSearchReferences(tenant, parseSearchQuery({ q: 'Termin' }));
    expect(state.fetch.mock.calls[0]?.[0]).toEqual(
      new URL('https://meili.example/indexes/studio_search_references_test_tenant-a/search')
    );
    expect(state.fetch.mock.calls[0]?.[1]?.headers.Authorization).toBe(
      'Bearer restricted-test-key'
    );
    expect(result.documents).toEqual([
      expect.objectContaining({ id: currentId, href: fields.url }),
    ]);
    expect(JSON.parse(String(state.fetch.mock.calls[0]?.[1]?.body)).filter).toBe(
      'tenant = "tenant-a"'
    );
    expect(state.query).toHaveBeenLastCalledWith(
      expect.stringContaining("status = 'published' AND indexed_revision = revision"),
      [tenant, [currentId, obsoleteId]]
    );
  });
});
