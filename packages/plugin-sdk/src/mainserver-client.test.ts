import { describe, expect, it, vi } from 'vitest';

import {
  buildMainserverListUrl,
  createMainserverCrudClient,
  createMainserverItemClient,
  createMainserverJsonRequestHeaders,
  MainserverApiError,
  requestMainserverJson,
} from './mainserver-client.js';
import { readMainserverMutationFailureOutcome } from './mainserver-error-metadata.js';
import { omitDeviatedMainserverFields } from './mainserver-detail.js';

describe('mainserver-client', () => {
  const readHeaders = (headers: HeadersInit | undefined): Record<string, string> =>
    Object.fromEntries(new Headers(headers).entries());

  it('reads an item without exposing a collection request', async () => {
    const fetch = vi.fn(async () => Response.json({ data: { id: 'survey-42' } }));
    const client = createMainserverItemClient<{ id: string }, { title: string }>({
      basePath: '/surveys',
      fetch,
      errorFactory: (code, message) => new MainserverApiError(code, message),
    });

    expect(client).not.toHaveProperty('list');
    await expect(client.get('survey-42')).resolves.toEqual({ id: 'survey-42' });
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      '/surveys/survey-42',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('proves a failed context preflight did not start a PATCH', async () => {
    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => {
      throw new TypeError('lost detail read');
    });
    const client = createMainserverCrudClient<
      { id: string },
      { title: string },
      { data: { id: string }[] },
      unknown,
      Error
    >({
      basePath: '/news',
      fetch,
      errorFactory: (_code, message) => new Error(message),
      mapListResponse: (response) => response,
    });
    const error = await client
      .update('news-1', { title: 'Changed' }, 'user', { operationId: 'not-started-1' })
      .catch((failure: unknown) => failure);
    expect(readMainserverMutationFailureOutcome(error)).toBe('not_applied');
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0]?.[1]?.method).not.toBe('PATCH');
  });

  it('uses the caller operation and idempotency keys for one create attempt without retrying', async () => {
    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => {
      throw new TypeError('lost reply');
    });
    const client = createMainserverCrudClient<
      { id: string },
      { title: string },
      { data: { id: string }[] },
      unknown,
      Error
    >({
      basePath: '/news',
      fetch,
      errorFactory: (_code, message) => new Error(message),
      mapListResponse: (response) => response,
      createHeaders: () => ({ 'Idempotency-Key': 'generated-fallback' }),
    });
    await expect(
      client.create({ title: 'Test' }, 'user', {
        operationId: 'operation-stable-1',
        idempotencyKey: 'idempotency-stable-1',
      })
    ).rejects.toThrow('lost reply');
    expect(fetch).toHaveBeenCalledOnce();
    expect(readHeaders(fetch.mock.calls[0]?.[1]?.headers)).toMatchObject({
      'x-sva-operation-id': 'operation-stable-1',
      'idempotency-key': 'idempotency-stable-1',
    });
  });

  it('omits degraded field groups without changing independent input fields', () => {
    expect(
      omitDeviatedMainserverFields({ title: 'Neu', dates: [], payload: { preserved: true } }, [
        { fieldGroup: 'dates' },
      ])
    ).toEqual({ title: 'Neu', payload: { preserved: true } });
  });

  it('retains an explicitly corrected degraded field group', () => {
    expect(
      omitDeviatedMainserverFields(
        { title: 'Neu', dates: [{ dateStart: '2026-08-05' }] },
        [{ fieldGroup: 'dates' }],
        { retainedFieldGroups: ['dates'] }
      )
    ).toEqual({ title: 'Neu', dates: [{ dateStart: '2026-08-05' }] });
  });

  it('builds canonical list urls and json request headers', () => {
    expect(buildMainserverListUrl('/api/v1/news', { page: 2, pageSize: 50 })).toBe(
      '/api/v1/news?page=2&pageSize=50'
    );
    expect(
      readHeaders(createMainserverJsonRequestHeaders({ Authorization: 'Bearer test' }))
    ).toEqual({
      authorization: 'Bearer test',
      'content-type': 'application/json',
      'x-requested-with': 'XMLHttpRequest',
    });
  });

  it('uses deterministic fallback errors when fetch is unavailable or error envelopes are missing', async () => {
    const originalFetch = globalThis.fetch;
    vi.stubGlobal('fetch', undefined);

    await expect(requestMainserverJson({ url: '/api/v1/news' })).rejects.toThrow(
      'mainserver_fetch_unavailable'
    );

    vi.stubGlobal('fetch', originalFetch);

    const fetchMock = vi.fn(async () => new Response('kaputt', { status: 500 }));
    await expect(
      requestMainserverJson({ url: '/api/v1/news', fetch: fetchMock as typeof fetch })
    ).rejects.toMatchObject({
      code: 'http_500',
      message: 'http_500',
      name: 'MainserverApiError',
    });

    const nonObjectJsonFetchMock = vi.fn(
      async () => new Response(JSON.stringify('kaputt'), { status: 500 })
    );
    await expect(
      requestMainserverJson({ url: '/api/v1/news', fetch: nonObjectJsonFetchMock as typeof fetch })
    ).rejects.toMatchObject({
      code: 'http_500',
      message: 'http_500',
      name: 'MainserverApiError',
    });

    vi.unstubAllGlobals();
  });

  it('parses error envelopes and exercises the default CRUD mapping branches', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/list?page=1&pageSize=10')) {
        return new Response(JSON.stringify({ data: [{ id: 'news-1', title: 'Erste' }] }), {
          status: 200,
        });
      }
      if (url.endsWith('/list/news-1')) {
        return new Response(
          JSON.stringify({
            data: { id: 'news-1', title: 'Erste' },
            meta: {
              access: { 'news.update': true },
              deviations: [
                {
                  fieldPath: 'contentBlocks[]',
                  fieldGroup: 'contentBlocks',
                  code: 'unexpected_type',
                  phase: 'read',
                  handling: 'omitted',
                  retryable: false,
                },
              ],
            },
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/list') && init?.method === 'POST') {
        return new Response(JSON.stringify({ data: { id: 'news-2', title: 'Zweite' } }), {
          status: 200,
        });
      }
      if (url.endsWith('/list/news-2') && !init?.method) {
        return new Response(JSON.stringify({ data: { id: 'news-2', title: 'Zweite' } }), {
          status: 200,
          headers: { 'X-SVA-Context-Binding': 'v1.loaded-context' },
        });
      }
      if (url.endsWith('/list/news-2') && init?.method === 'PATCH') {
        return new Response(JSON.stringify({ data: { id: 'news-2', title: 'Aktualisiert' } }), {
          status: 200,
        });
      }
      if (url.endsWith('/list/news-2') && init?.method === 'DELETE') {
        return new Response(JSON.stringify({ data: { id: 'news-2' } }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: 'forbidden', message: 'Keine Rechte' }), {
        status: 403,
      });
    });

    const client = createMainserverCrudClient<
      { id: string; title: string },
      { title: string },
      { readonly data: readonly { id: string; title: string }[] },
      readonly { id: string; title: string }[]
    >({
      basePath: '/list',
      fetch: fetchMock as typeof fetch,
      errorFactory: (code, message) => new MainserverApiError(code, message),
      mapListResponse: (response, mapItem) => response.data.map(mapItem),
      createBody: (input) => ({ ...input, created: true }),
      updateBody: (input) => ({ ...input, updated: true }),
      createHeaders: () => ({ 'X-Create': 'yes' }),
      updateHeaders: () => ({ 'X-Update': 'yes' }),
    });

    await expect(client.list({ page: 1, pageSize: 10 })).resolves.toEqual([
      { id: 'news-1', title: 'Erste' },
    ]);
    await expect(client.get('news-1')).resolves.toEqual({ id: 'news-1', title: 'Erste' });
    await expect(client.getDetail('news-1', 'organization')).resolves.toEqual({
      data: { id: 'news-1', title: 'Erste' },
      access: { 'news.update': true },
      deviations: [
        expect.objectContaining({ fieldPath: 'contentBlocks[]', fieldGroup: 'contentBlocks' }),
      ],
    });
    const detailRequest = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).endsWith('/list/news-1') &&
        readHeaders(init?.headers)['x-sva-acting-principal-type'] === 'organization'
    );
    expect(readHeaders(detailRequest?.[1]?.headers)).toMatchObject({
      'x-sva-acting-principal-type': 'organization',
      'x-sva-mainserver-contract-version': '2',
    });
    await expect(client.create({ title: 'Zweite' }, 'user')).resolves.toEqual({
      id: 'news-2',
      title: 'Zweite',
    });
    await expect(client.update('news-2', { title: 'Aktualisiert' }, 'user')).resolves.toEqual({
      id: 'news-2',
      title: 'Aktualisiert',
    });
    await expect(client.remove('news-2', 'user')).resolves.toBeUndefined();

    await expect(
      requestMainserverJson({ url: '/forbidden', fetch: fetchMock as typeof fetch })
    ).rejects.toMatchObject({
      code: 'forbidden',
      message: 'Keine Rechte',
    });

    expect(fetchMock.mock.calls[3]).toEqual([
      '/list',
      expect.objectContaining({
        method: 'POST',
        headers: expect.any(Headers),
        body: JSON.stringify({ title: 'Zweite', created: true }),
      }),
    ]);
    expect(readHeaders(fetchMock.mock.calls[3]?.[1]?.headers)).toMatchObject({
      accept: 'application/json',
      'content-type': 'application/json',
      'x-create': 'yes',
      'x-requested-with': 'XMLHttpRequest',
      'x-sva-acting-principal-type': 'user',
    });
    expect(fetchMock.mock.calls[5]).toEqual([
      '/list/news-2',
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.any(Headers),
        body: JSON.stringify({ title: 'Aktualisiert', updated: true }),
      }),
    ]);
    expect(readHeaders(fetchMock.mock.calls[5]?.[1]?.headers)).toMatchObject({
      accept: 'application/json',
      'content-type': 'application/json',
      'x-update': 'yes',
      'x-requested-with': 'XMLHttpRequest',
      'x-sva-acting-principal-type': 'user',
    });
  });

  it('returns the editor context binding on subsequent item mutations', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { id: 'news-1', title: 'Erste' } }), {
          status: 200,
          headers: { 'X-SVA-Context-Binding': 'v1.loaded-context' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { id: 'news-1', title: 'Neu' } }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { id: 'news-1' } }), { status: 200 })
      );
    const client = createMainserverCrudClient<
      { id: string; title: string },
      { title: string },
      { readonly data: readonly { id: string; title: string }[] },
      readonly { id: string; title: string }[]
    >({
      basePath: '/items',
      fetch: fetchMock as typeof fetch,
      errorFactory: (code, message) => new MainserverApiError(code, message),
      mapListResponse: (response) => response.data,
    });

    await client.get('news-1');
    await client.update('news-1', { title: 'Neu' }, 'organization');
    await client.remove('news-1', 'organization');

    expect(readHeaders(fetchMock.mock.calls[1]?.[1]?.headers)).toMatchObject({
      'x-sva-context-binding': 'v1.loaded-context',
      'x-sva-acting-principal-type': 'organization',
    });
    expect(readHeaders(fetchMock.mock.calls[2]?.[1]?.headers)).toMatchObject({
      'x-sva-context-binding': 'v1.loaded-context',
      'x-sva-acting-principal-type': 'organization',
    });
  });

  it('discards a stale context binding and rereads detail before the next explicit mutation', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { id: 'news-1', title: 'Erste' } }), {
          status: 200,
          headers: { 'X-SVA-Context-Binding': 'v1.old-context' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'stale_mainserver_context' }), { status: 409 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { id: 'news-1', title: 'Aktuell' } }), {
          status: 200,
          headers: { 'X-SVA-Context-Binding': 'v1.current-context' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { id: 'news-1', title: 'Neu' } }), { status: 200 })
      );
    const client = createMainserverCrudClient<
      { id: string; title: string },
      { title: string },
      { readonly data: readonly { id: string; title: string }[] },
      readonly { id: string; title: string }[]
    >({
      basePath: '/items',
      fetch: fetchMock as typeof fetch,
      errorFactory: (code, message) => new MainserverApiError(code, message),
      mapListResponse: (response) => response.data,
    });

    await client.get('news-1');
    await expect(
      client.update('news-1', { title: 'Versuch 1' }, 'organization')
    ).rejects.toMatchObject({
      code: 'stale_mainserver_context',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await expect(client.update('news-1', { title: 'Versuch 2' }, 'organization')).resolves.toEqual({
      id: 'news-1',
      title: 'Neu',
    });

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[2]?.[1]?.method).toBeUndefined();
    expect(readHeaders(fetchMock.mock.calls[3]?.[1]?.headers)).toMatchObject({
      'x-sva-context-binding': 'v1.current-context',
      'x-sva-acting-principal-type': 'organization',
    });
  });

  it('fails closed before a mutation when the detail response has no context binding', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ data: { id: 'news-1', title: 'Erste' } }), { status: 200 })
    );
    const client = createMainserverCrudClient<
      { id: string; title: string },
      { title: string },
      { readonly data: readonly { id: string; title: string }[] },
      readonly { id: string; title: string }[]
    >({
      basePath: '/items',
      fetch: fetchMock as typeof fetch,
      errorFactory: (code, message) => new MainserverApiError(code, message),
      mapListResponse: (response) => response.data,
    });

    await expect(client.update('news-1', { title: 'Neu' }, 'user')).rejects.toMatchObject({
      code: 'mainserver_context_binding_missing',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBeUndefined();
  });

  it('loads an encoded detail path before custom mutations request binding headers', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ data: { id: 'news/1', title: 'Erste' } }), {
          status: 200,
          headers: { 'X-SVA-Context-Binding': 'v1.loaded-context' },
        })
    );
    const client = createMainserverCrudClient<
      { id: string; title: string },
      { title: string },
      { readonly data: readonly { id: string; title: string }[] },
      readonly { id: string; title: string }[]
    >({
      basePath: '/items',
      fetch: fetchMock as typeof fetch,
      errorFactory: (code, message) => new MainserverApiError(code, message),
      mapListResponse: (response) => response.data,
    });

    await client.ensureMutationContext('news/1', 'user');

    expect(fetchMock).toHaveBeenCalledWith('/items/news%2F1', expect.any(Object));
    expect(readHeaders(client.mutationHeaders('news/1', 'user'))).toMatchObject({
      'x-sva-context-binding': 'v1.loaded-context',
    });
  });

  it('parses structured host error envelopes with nested code and message fields', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: {
              code: 'database_unavailable',
              message: 'Die Waste-Datenquelle verlangt derzeit eine Straße.',
            },
          }),
          { status: 503 }
        )
    );

    await expect(
      requestMainserverJson({ url: '/broken', fetch: fetchMock as typeof fetch })
    ).rejects.toMatchObject({
      code: 'database_unavailable',
      message: 'Die Waste-Datenquelle verlangt derzeit eine Straße.',
      name: 'MainserverApiError',
    });
  });

  it('fails deterministically when a mainserver request exceeds the timeout budget', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () => {
                reject(init.signal?.reason ?? new DOMException('mainserver_timeout', 'AbortError'));
              },
              { once: true }
            );
          })
      );

      const requestPromise = requestMainserverJson({
        url: '/timeout',
        fetch: fetchMock as typeof fetch,
        timeoutMs: 50,
      });
      const rejectionExpectation = expect(requestPromise).rejects.toMatchObject({
        code: 'mainserver_timeout',
        message: 'mainserver_timeout',
        name: 'MainserverApiError',
      });

      await vi.advanceTimersByTimeAsync(51);

      await rejectionExpectation;
    } finally {
      vi.useRealTimers();
    }
  });

  it('translates timeouts that happen while reading the response body', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => ({
        ok: true,
        status: 200,
        json: () =>
          new Promise((_, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () => {
                reject(
                  init.signal?.reason ?? new DOMException('mainserver_timeout', 'TimeoutError')
                );
              },
              { once: true }
            );
          }),
      })) as typeof fetch;

      const requestPromise = requestMainserverJson({
        url: '/timeout-body',
        fetch: fetchMock,
        timeoutMs: 50,
      }).catch((error: unknown) => error);

      await vi.advanceTimersByTimeAsync(51);

      await expect(requestPromise).resolves.toMatchObject({
        code: 'mainserver_timeout',
        message: 'mainserver_timeout',
        name: 'MainserverApiError',
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('translates timeouts that happen while reading a non-ok error body', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => ({
        ok: false,
        status: 503,
        json: () =>
          new Promise((_, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () => {
                reject(new DOMException('mainserver_timeout', 'AbortError'));
              },
              { once: true }
            );
          }),
      })) as typeof fetch;

      const requestPromise = requestMainserverJson({
        url: '/timeout-error-body',
        fetch: fetchMock,
        timeoutMs: 50,
      }).catch((error: unknown) => error);

      await vi.advanceTimersByTimeAsync(51);

      await expect(requestPromise).resolves.toMatchObject({
        code: 'mainserver_timeout',
        message: 'mainserver_timeout',
        name: 'MainserverApiError',
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('supports caller-provided abort signals even when AbortSignal.any is unavailable', async () => {
    const originalAbortSignalAny = AbortSignal.any;
    Object.defineProperty(AbortSignal, 'any', {
      configurable: true,
      value: undefined,
    });

    const callerAbort = new AbortController();
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      callerAbort.abort(new DOMException('caller_cancelled', 'AbortError'));
      await Promise.resolve();
      throw init?.signal?.reason ?? new DOMException('caller_cancelled', 'AbortError');
    });

    try {
      await expect(
        requestMainserverJson({
          url: '/caller-abort',
          fetch: fetchMock as typeof fetch,
          init: {
            signal: callerAbort.signal,
          },
        })
      ).rejects.toMatchObject({
        name: 'AbortError',
        message: 'caller_cancelled',
      });
    } finally {
      Object.defineProperty(AbortSignal, 'any', {
        configurable: true,
        value: originalAbortSignalAny,
      });
    }
  });

  it('preserves tuple and Headers instances when merging request headers', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ data: { id: 'news-1', title: 'Erste' } }), {
          status: 200,
          headers: { 'X-SVA-Context-Binding': 'v1.loaded-context' },
        })
    );
    const headerClient = createMainserverCrudClient<
      { id: string; title: string },
      { title: string },
      { readonly data: readonly { id: string; title: string }[] },
      readonly { id: string; title: string }[]
    >({
      basePath: '/headers',
      fetch: fetchMock as typeof fetch,
      errorFactory: (code, message) => new MainserverApiError(code, message),
      mapListResponse: (response, mapItem) => response.data.map(mapItem),
      createHeaders: () => new Headers([['X-From-Headers', 'one']]),
      updateHeaders: () => [['X-From-Tuples', 'two']],
    });

    await headerClient.create({ title: 'Neu' }, 'user');
    await headerClient.update('news-1', { title: 'Update' }, 'user');

    expect(readHeaders(fetchMock.mock.calls[0]?.[1]?.headers)).toMatchObject({
      accept: 'application/json',
      'x-from-headers': 'one',
      'x-sva-acting-principal-type': 'user',
    });
    expect(readHeaders(fetchMock.mock.calls[2]?.[1]?.headers)).toMatchObject({
      accept: 'application/json',
      'x-from-tuples': 'two',
      'x-sva-acting-principal-type': 'user',
    });
  });
});

it('does not report an incomplete media reference reconciliation as successful deletion', async () => {
  const fetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) =>
    Response.json(
      {
        data: {
          id: 'event-1',
          ...(init?.method === 'DELETE' ? { reconciliationRequired: true } : {}),
        },
      },
      {
        status: init?.method === 'DELETE' ? 202 : 200,
        headers: { 'X-SVA-Context-Binding': 'v1.fixture' },
      }
    )
  );
  const client = createMainserverCrudClient<
    { id: string },
    { title: string },
    { data: { id: string }[] },
    unknown
  >({
    basePath: '/events',
    fetch,
    errorFactory: (code, message) => new MainserverApiError(code, message),
    mapListResponse: (response) => response,
  });
  await expect(client.remove('event-1', 'user')).rejects.toMatchObject({
    code: 'reconciliation_required',
  });
});
