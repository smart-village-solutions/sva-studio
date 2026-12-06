/** Release feed boundaries, per-request authentication and shared public cache. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ auth: vi.fn(), warn: vi.fn() }));
vi.mock('@sva/auth-runtime/server', () => ({ withAuthenticatedUser: state.auth }));
vi.mock('@sva/server-runtime', () => ({ createSdkLogger: () => ({ warn: state.warn }) }));
vi.mock('./plugin-catalog.server.js', () => ({
  studioServerPluginCatalogReport: { catalog: [
    { pluginId: 'faq', sourceType: 'workspace', manifest: { version: '1.2.3', status: 'active' } },
    { pluginId: 'assistant', sourceType: 'workspace', manifest: { version: '0.0.1', status: 'in-development' } },
    { pluginId: 'local-preview', sourceType: 'linked-package', manifest: { version: '0.0.1', status: 'active' } },
    { pluginId: 'other-package', sourceType: 'installed-distribution', manifest: { version: '0.0.1', status: 'active' } },
    { pluginId: 'news', sourceType: 'workspace', manifest: { version: '0.0.1', status: 'active' } },
    {
      pluginId: 'application-workspace', sourceType: 'installed-distribution', sourceRef: '@sva/plugin-application-workspace',
      manifest: { version: '0.0.2', status: 'active' },
    },
  ] },
}));
const release = (tag = 'studio-v1.4.0', extra = {}) => ({
  tag_name: tag,
  name: 'Studio 1.4',
  published_at: '2026-11-13T17:57:57Z',
  body: '# Improved\n\nRelease notes',
  draft: false,
  prerelease: false,
  ...extra,
});
const request = () => new Request('https://studio.test/api/studio/releases');

describe('Studio release feed', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    state.auth.mockImplementation(async (_request, handler) => handler({}));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('resolves notes with the catalog version and configured repository', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json(release('plugin-faq-v1.2.3')))
      .mockResolvedValueOnce(Response.json(release('v0.0.2')))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    const { dispatchStudioReleaseNotesRequest } = await import('./studio-release-notes.server');
    const requestPlugin = (id: string, version = '0.0.1') => dispatchStudioReleaseNotesRequest(
      new Request(`https://studio.test/api/studio/plugin-changelog?pluginId=${id}&version=${version}`)
    );
    expect((await requestPlugin('faq', '9.9.9'))?.status).toBe(409);
    expect(await (await requestPlugin('faq', '1.2.3'))?.json()).toMatchObject({ status: 'published' });
    expect(await (await requestPlugin('faq', '1.2.3'))?.json()).toMatchObject({ status: 'published' });
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/smart-village-solutions/sva-studio/releases/tags/plugin-faq-v1.2.3');
    expect(await (await requestPlugin('application-workspace', '0.0.2'))?.json()).toMatchObject({ status: 'published' });
    expect(fetchMock.mock.calls[1]?.[0]).toContain('/smart-village-solutions/sva-studio_plugin-application-overview/releases/tags/v0.0.2');
    expect(await (await requestPlugin('assistant'))?.json()).toEqual({ status: 'unpublished' });
    expect(await (await requestPlugin('news'))?.json()).toEqual({ status: 'no-notes' });
    expect((await requestPlugin('news'))?.status).toBe(502);
    expect((await requestPlugin('unknown'))?.status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('rejects invalid plugin parameters and distinguishes unknown release sources', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { dispatchStudioReleaseNotesRequest } = await import('./studio-release-notes.server');
    const pluginNotes = (query: string) => dispatchStudioReleaseNotesRequest(
      new Request(`https://studio.test/api/studio/plugin-changelog?${query}`)
    );
    expect((await pluginNotes('version=0.0.1'))?.status).toBe(400);
    expect((await pluginNotes('pluginId=faq&version=not-semver'))?.status).toBe(400);
    expect(await (await pluginNotes('pluginId=local-preview&version=0.0.1'))?.json()).toEqual({ status: 'unpublished' });
    expect(await (await pluginNotes('pluginId=other-package&version=0.0.1'))?.json()).toEqual({ status: 'no-notes' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    { tag: 'plugin-news-v0.0.1', fields: { draft: true }, expected: 'unpublished' },
    { tag: 'plugin-news-v0.0.1', fields: { body: null }, expected: 'no-notes' },
    { tag: 'plugin-news-v0.0.2', fields: {}, expected: 'release_notes_unavailable' },
    { tag: 'plugin-news-v0.0.1', fields: { body: 'x'.repeat(200_001) }, expected: 'release_notes_unavailable' },
  ])('handles plugin release response $expected', async ({ tag, fields, expected }) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(release(tag, fields))));
    const { dispatchStudioReleaseNotesRequest } = await import('./studio-release-notes.server');
    const response = await dispatchStudioReleaseNotesRequest(
      new Request('https://studio.test/api/studio/plugin-changelog?pluginId=news&version=0.0.1')
    );
    if (expected === 'release_notes_unavailable') {
      expect(response?.status).toBe(502);
      expect(await response?.json()).toEqual({ error: expected });
    } else {
      expect(response?.status).toBe(200);
      expect(await response?.json()).toEqual({ status: expected });
    }
  });

  it('filters other products, drafts and prereleases, sorts newest first and bounds the result', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json([
          release('studio-v1.3.0', { published_at: '2026-11-09T22:52:05Z', name: null }),
          release(),
          release('ssf-v1.0.0'),
          release('studio-v2.0.0', { draft: true }),
          release('studio-v2.0.0-beta.1', { prerelease: true }),
        ])
      );
    vi.stubGlobal('fetch', fetchMock);
    const { dispatchStudioReleaseNotesRequest } = await import('./studio-release-notes.server');
    const response = await dispatchStudioReleaseNotesRequest(request());
    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual([
      {
        tag: 'studio-v1.4.0',
        name: 'Studio 1.4',
        publishedAt: '2026-11-13T17:57:57Z',
        body: '# Improved\n\nRelease notes',
      },
      {
        tag: 'studio-v1.3.0',
        name: 'studio-v1.3.0',
        publishedAt: '2026-11-09T22:52:05Z',
        body: '# Improved\n\nRelease notes',
      },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.github.com/repos/smart-village-solutions/sva-studio/releases?per_page=100',
      expect.objectContaining({ redirect: 'error', signal: expect.any(AbortSignal) })
    );
  });

  it('shares in-flight and cached public data but authenticates every request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json([release()]));
    vi.stubGlobal('fetch', fetchMock);
    const { dispatchStudioReleaseNotesRequest } = await import('./studio-release-notes.server');
    await Promise.all([
      dispatchStudioReleaseNotesRequest(request()),
      dispatchStudioReleaseNotesRequest(request()),
    ]);
    await dispatchStudioReleaseNotesRequest(request());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(state.auth).toHaveBeenCalledTimes(3);
    state.auth.mockResolvedValueOnce(new Response(null, { status: 401 }));
    expect((await dispatchStudioReleaseNotesRequest(request()))?.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('expires its cache and returns at most twenty releases', async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockImplementation(async () =>
        Response.json(Array.from({ length: 30 }, (_, i) => release(`studio-v1.0.${i}`)))
      );
    vi.stubGlobal('fetch', fetchMock);
    const { loadStudioReleaseNotes } = await import('./studio-release-notes.server');
    expect(await loadStudioReleaseNotes()).toHaveLength(20);
    vi.advanceTimersByTime(5 * 60_000 + 1);
    await loadStudioReleaseNotes();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    () => Response.json({ message: 'private upstream details' }, { status: 403 }),
    () => Response.json([{ broken: true }]),
    () => new Response('not JSON', { headers: { 'content-type': 'text/plain' } }),
    () => Response.json([release()], { headers: { 'content-length': String(3 * 1024 * 1024) } }),
    () => Response.json([release('studio-v1.4.0', { body: 'x'.repeat(3 * 1024 * 1024) })]),
  ])(
    'fails closed on invalid or oversized upstream data without exposing details',
    async (response) => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response()));
      const { dispatchStudioReleaseNotesRequest } = await import('./studio-release-notes.server');
      const result = await dispatchStudioReleaseNotesRequest(request());
      expect(result?.status).toBe(502);
      expect(await result?.json()).toEqual({ error: 'release_notes_unavailable' });
      expect(state.warn).toHaveBeenCalledWith(expect.any(String), {
        operation: 'load_release_notes',
        error_type: 'upstream_unavailable',
      });
    }
  );

  it('aborts timed-out upstream requests and allows a subsequent retry', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockImplementation(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener('abort', () =>
            reject(new DOMException('Timeout', 'AbortError'))
          );
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    const { dispatchStudioReleaseNotesRequest } = await import('./studio-release-notes.server');
    const pending = dispatchStudioReleaseNotesRequest(request());
    await vi.advanceTimersByTimeAsync(5_000);
    expect((await pending)?.status).toBe(502);
    fetchMock.mockResolvedValueOnce(Response.json([]));
    expect((await dispatchStudioReleaseNotesRequest(request()))?.status).toBe(200);
  });

  it('ignores unrelated paths and rejects mutations', async () => {
    const { dispatchStudioReleaseNotesRequest } = await import('./studio-release-notes.server');
    expect(
      await dispatchStudioReleaseNotesRequest(new Request('https://studio.test/other'))
    ).toBeNull();
    expect(
      (await dispatchStudioReleaseNotesRequest(new Request(request(), { method: 'POST' })))?.status
    ).toBe(405);
    expect(state.auth).not.toHaveBeenCalled();
  });
});
