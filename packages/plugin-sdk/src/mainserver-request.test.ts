import { describe, expect, it, vi } from 'vitest';
import { STUDIO_TABLE_DATA_CHANGED } from './studio-table-events.js';
import { readMainserverMutationFailureOutcome } from './mainserver-error-metadata.js';

import {
  createMainserverJsonRequestHeaders,
  createMainserverMutationHeaders,
  createMainserverReadHeaders,
  requestMainserverJson,
} from './mainserver-request.js';

describe('mainserver-request', () => {
  const readHeaders = (headers: HeadersInit | undefined): Record<string, string> =>
    Object.fromEntries(new Headers(headers).entries());

  it.each([
    ['not_applied', 'not_applied'],
    ['unknown', 'unknown'],
    [null, 'unknown'],
  ])('requires explicit server evidence for a safe retry (%s)', async (header, expected) => {
    const fetch = vi.fn(async () =>
      Response.json(
        { error: 'forbidden' },
        {
          status: 403,
          headers: header ? { 'X-SVA-Mutation-Outcome': header } : {},
        }
      )
    );
    const error = await requestMainserverJson({
      url: '/news',
      fetch,
      init: { method: 'POST' },
    }).catch((failure: unknown) => failure);
    expect(readMainserverMutationFailureOutcome(error)).toBe(expected);
    expect(fetch).toHaveBeenCalledOnce();
  });
  it('never infers an unapplied write from network loss or a timeout', () => {
    expect(readMainserverMutationFailureOutcome(new TypeError('fetch failed'))).toBe('unknown');
    expect(
      readMainserverMutationFailureOutcome(Object.assign(new Error('timeout'), { httpStatus: 504 }))
    ).toBe('unknown');
  });

  it('announces successful mainserver writes and distinguishes deletions', async () => {
    const target = new EventTarget();
    const events: unknown[] = [];
    target.addEventListener(STUDIO_TABLE_DATA_CHANGED, (event) => {
      events.push((event as CustomEvent).detail);
    });
    vi.stubGlobal('window', target);
    try {
      const url = '/api/v1/mainserver/surveys/survey-1';
      const successful = vi.fn(async () => Response.json({ data: { id: 'survey-1' } }));
      await requestMainserverJson({ url, fetch: successful });
      const failed = vi.fn(async () => Response.json({ error: 'forbidden' }, { status: 403 }));
      await expect(
        requestMainserverJson({ url, fetch: failed, init: { method: 'PATCH' } })
      ).rejects.toThrow('forbidden');
      expect(events).toEqual([]);

      await requestMainserverJson({ url, fetch: successful, init: { method: 'PATCH' } });
      const empty = vi.fn(async () => new Response(null, { status: 204 }));
      await expect(
        requestMainserverJson({ url, fetch: empty, init: { method: 'DELETE' } })
      ).rejects.toThrow();
      expect(events).toEqual([
        { resource: 'surveys', deleted: false },
        { resource: 'surveys', deleted: true },
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('builds canonical json request headers', () => {
    expect(
      readHeaders(createMainserverJsonRequestHeaders({ Authorization: 'Bearer test' }))
    ).toEqual({
      authorization: 'Bearer test',
      'content-type': 'application/json',
      'x-requested-with': 'XMLHttpRequest',
    });
  });

  it('binds mutation requests to an explicit principal and stable operation id', () => {
    expect(
      readHeaders(createMainserverMutationHeaders('organization', undefined, 'operation-123'))
    ).toMatchObject({
      'x-sva-acting-principal-type': 'organization',
      'x-sva-mainserver-contract-version': '2',
      'x-sva-operation-id': 'operation-123',
    });
  });

  it('binds detail reads to a principal without creating a mutation operation', () => {
    expect(readHeaders(createMainserverReadHeaders('user'))).toMatchObject({
      'x-sva-acting-principal-type': 'user',
      'x-sva-mainserver-contract-version': '2',
    });
    expect(readHeaders(createMainserverReadHeaders('user'))).not.toHaveProperty(
      'x-sva-operation-id'
    );
  });

  it('covers fetch resolution, structured errors, fallback errors and default timeout wrapping', async () => {
    const originalFetch = globalThis.fetch;
    vi.stubGlobal('fetch', undefined);
    await expect(requestMainserverJson({ url: '/missing' })).rejects.toThrow(
      'mainserver_fetch_unavailable'
    );
    vi.stubGlobal('fetch', originalFetch);

    const fallbackFetch = vi.fn(async () => new Response('kaputt', { status: 500 }));
    await expect(
      requestMainserverJson({ url: '/fallback', fetch: fallbackFetch as typeof fetch })
    ).rejects.toMatchObject({
      code: 'http_500',
      message: 'http_500',
      name: 'MainserverApiError',
    });

    const structuredFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { code: 'database_unavailable', message: 'db down' },
          }),
          { status: 503 }
        )
    );
    await expect(
      requestMainserverJson({ url: '/structured', fetch: structuredFetch as typeof fetch })
    ).rejects.toMatchObject({
      code: 'database_unavailable',
      message: 'db down',
      name: 'MainserverApiError',
    });
  });

  it('supports custom error factories and preserves caller abort errors', async () => {
    class CustomMainserverError extends Error {
      public constructor(
        public readonly code: string,
        message: string
      ) {
        super(message);
      }
    }

    const customFailureFetch = vi.fn(
      async () => new Response(JSON.stringify({ error: 'forbidden' }), { status: 403 })
    );
    await expect(
      requestMainserverJson({
        url: '/custom-error',
        fetch: customFailureFetch as typeof fetch,
        errorFactory: (code, message) => new CustomMainserverError(code, message),
      })
    ).rejects.toMatchObject({
      code: 'forbidden',
      message: 'forbidden',
    });

    const originalAbortSignalAny = AbortSignal.any;
    Object.defineProperty(AbortSignal, 'any', { configurable: true, value: undefined });
    const callerAbort = new AbortController();
    const callerAbortFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      callerAbort.abort(new DOMException('caller_cancelled', 'AbortError'));
      await Promise.resolve();
      throw init?.signal?.reason ?? new DOMException('caller_cancelled', 'AbortError');
    });

    try {
      await expect(
        requestMainserverJson({
          url: '/caller-abort',
          fetch: callerAbortFetch as typeof fetch,
          init: { signal: callerAbort.signal },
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

  it('preserves validated permission denial details on custom errors', async () => {
    class CustomMainserverError extends Error {
      public constructor(public readonly code: string) {
        super(code);
      }
    }
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: 'forbidden',
            message: 'Keine Berechtigung.',
            details: {
              required_permissions: ['news.publish'],
              requirement_mode: 'allOf',
              denial_reason: 'permission_missing',
            },
          }),
          { status: 403 }
        )
    );

    await expect(
      requestMainserverJson({
        url: '/permission-denied',
        fetch: fetchMock as typeof fetch,
        errorFactory: (code) => new CustomMainserverError(code),
      })
    ).rejects.toMatchObject({
      code: 'forbidden',
      permissionDenial: {
        required_permissions: ['news.publish'],
        requirement_mode: 'allOf',
        denial_reason: 'permission_missing',
      },
    });
  });

  it('preserves structured API details on custom errors', async () => {
    class CustomMainserverError extends Error {
      public constructor(public readonly code: string) {
        super(code);
      }
    }
    const details = { updatedPreview: { previewFingerprint: 'sha256:updated', tours: [] } };

    await expect(
      requestMainserverJson({
        url: '/stale-preview',
        fetch: vi.fn(
          async () =>
            new Response(JSON.stringify({ error: 'preview_stale', details }), { status: 409 })
        ) as typeof fetch,
        errorFactory: (code) => new CustomMainserverError(code),
      })
    ).rejects.toMatchObject({ code: 'preview_stale', details });
  });

  it('preserves the safe Studio response request ID on custom errors', async () => {
    class CustomMainserverError extends Error {
      public constructor(public readonly code: string) {
        super(code);
      }
    }

    const error = await requestMainserverJson({
      url: '/protected-resource',
      fetch: vi.fn(
        async () =>
          new Response(JSON.stringify({ error: 'forbidden' }), {
            status: 403,
            headers: { 'X-Request-Id': 'studio-request-123' },
          })
      ) as typeof fetch,
      errorFactory: (code) => new CustomMainserverError(code),
    }).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: 'forbidden', requestId: 'studio-request-123' });
    expect(Object.keys(error as object)).not.toContain('requestId');
  });

  it('maps timeouts during fetch and response parsing into stable mainserver timeout errors', async () => {
    vi.useFakeTimers();
    try {
      const fetchTimeoutMock = vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () =>
                reject(
                  init.signal?.reason ?? new DOMException('mainserver_timeout', 'TimeoutError')
                ),
              { once: true }
            );
          })
      );
      const fetchTimeoutPromise = requestMainserverJson({
        url: '/timeout-fetch',
        fetch: fetchTimeoutMock as typeof fetch,
        timeoutMs: 50,
      }).catch((error: unknown) => error);

      await vi.advanceTimersByTimeAsync(51);

      await expect(fetchTimeoutPromise).resolves.toMatchObject({
        code: 'mainserver_timeout',
        message: 'mainserver_timeout',
        name: 'MainserverApiError',
      });

      const bodyTimeoutMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => ({
        ok: true,
        status: 200,
        json: () =>
          new Promise((_, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () =>
                reject(
                  init.signal?.reason ?? new DOMException('mainserver_timeout', 'TimeoutError')
                ),
              { once: true }
            );
          }),
      })) as typeof fetch;

      const bodyTimeoutPromise = requestMainserverJson({
        url: '/timeout-body',
        fetch: bodyTimeoutMock,
        timeoutMs: 50,
      }).catch((error: unknown) => error);

      await vi.advanceTimersByTimeAsync(51);

      await expect(bodyTimeoutPromise).resolves.toMatchObject({
        code: 'mainserver_timeout',
        message: 'mainserver_timeout',
        name: 'MainserverApiError',
      });

      const errorBodyTimeoutMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => ({
        ok: false,
        status: 503,
        json: () =>
          new Promise((_, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () => reject(new DOMException('mainserver_timeout', 'AbortError')),
              { once: true }
            );
          }),
      })) as typeof fetch;

      const errorBodyTimeoutPromise = requestMainserverJson({
        url: '/timeout-error-body',
        fetch: errorBodyTimeoutMock,
        timeoutMs: 50,
      }).catch((error: unknown) => error);

      await vi.advanceTimersByTimeAsync(51);

      await expect(errorBodyTimeoutPromise).resolves.toMatchObject({
        code: 'mainserver_timeout',
        message: 'mainserver_timeout',
        name: 'MainserverApiError',
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('fails fast for non-json success responses instead of waiting for response parsing timeouts', async () => {
    const nonJsonSuccessFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      json: () => new Promise(() => undefined),
    })) as typeof fetch;

    await expect(
      requestMainserverJson({ url: '/html-success', fetch: nonJsonSuccessFetch })
    ).rejects.toMatchObject({
      code: 'non_json_response',
      message: 'non_json_response',
      name: 'MainserverApiError',
    });
  });

  it('falls back deterministically for non-json error responses without waiting for body parsing timeouts', async () => {
    const nonJsonErrorFetch = vi.fn(async () => ({
      ok: false,
      status: 503,
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      json: () => new Promise(() => undefined),
    })) as typeof fetch;

    await expect(
      requestMainserverJson({ url: '/html-error', fetch: nonJsonErrorFetch })
    ).rejects.toMatchObject({
      code: 'http_503',
      message: 'http_503',
      name: 'MainserverApiError',
    });
  });

  it('emits response metadata for request observers', async () => {
    const onResponse = vi.fn();

    await expect(
      requestMainserverJson({
        url: '/meta',
        onResponse,
        fetch: vi.fn(
          async () =>
            new Response(JSON.stringify({ ok: true }), {
              status: 200,
              headers: {
                'content-type': 'application/json; charset=utf-8',
                'x-sva-context-binding': 'v1.loaded-context',
                'x-sva-acting-principal-type': 'user',
              },
            })
        ) as typeof fetch,
      })
    ).resolves.toEqual({ ok: true });

    expect(onResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/meta',
        method: 'GET',
        status: 200,
        ok: true,
        contentType: 'application/json; charset=utf-8',
        contextBinding: 'v1.loaded-context',
        actingPrincipalType: 'user',
      })
    );
  });
});
