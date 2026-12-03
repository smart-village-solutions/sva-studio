/** Authenticated read-only release feed for the fixed Studio repository. */
import { withAuthenticatedUser } from '@sva/auth-runtime/server';
import type { createSdkLogger } from '@sva/server-runtime';
import { z } from 'zod';
import { isPluginSemanticVersion, isValidPluginNamespace } from '@sva/plugin-sdk';

import type { PluginCatalogEntry } from '@sva/plugin-sdk';

import rawPluginCatalog from '../../plugin-catalog.json';
import {
  isInstalledPluginCatalogEntry,
  parsePluginCatalogConfig,
} from './plugin-catalog-config.js';

import {
  studioReleaseNotesSchema,
  studioReleaseTagPattern,
  studioPluginReleaseTag,
  type PluginReleaseNotes,
  type StudioReleaseNotes,
} from './studio-release-notes.shared';

const API_URL =
  'https://api.github.com/repos/smart-village-solutions/sva-studio/releases?per_page=100';
const MAX_BYTES = 2 * 1024 * 1024;
const CACHE_MS = 5 * 60_000;
const TIMEOUT_MS = 5_000;
const releaseSchema = z.object({
  tag_name: z.string(),
  draft: z.boolean(),
  prerelease: z.boolean(),
  name: z.string().nullable(),
  published_at: z.string().nullable(),
  body: z.string().nullable(),
});
const upstreamSchema = z.array(releaseSchema).max(100);
let cached: { data: StudioReleaseNotes; expiresAt: number } | undefined;
let pending: Promise<StudioReleaseNotes> | undefined;
let logger: ReturnType<typeof createSdkLogger> | undefined;

const parseReleaseNotes = (source: string): StudioReleaseNotes => {
  const releases = upstreamSchema.parse(JSON.parse(source));
  return studioReleaseNotesSchema.parse(
    releases
      .filter(
        (release) =>
          !release.draft && !release.prerelease && studioReleaseTagPattern.test(release.tag_name)
      )
      .sort((left, right) => (right.published_at ?? '').localeCompare(left.published_at ?? ''))
      .slice(0, 20)
      .map((release) => ({
        tag: release.tag_name,
        name: release.name?.trim() || release.tag_name,
        publishedAt: release.published_at,
        body: release.body ?? '',
      }))
  );
};

const fetchReleaseSource = async (url: string, allowMissing = false): Promise<string | null> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/vnd.github+json' },
      redirect: 'error',
      signal: controller.signal,
    });
    if (allowMissing && response.status === 404) return null;
    if (
      !response.ok ||
      !response.headers.get('content-type')?.includes('application/json') ||
      Number(response.headers.get('content-length') ?? 0) > MAX_BYTES ||
      !response.body
    ) {
      throw new Error('release_feed_unavailable');
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BYTES) {
        controller.abort();
        await reader.cancel().catch(() => undefined);
        throw new Error('release_feed_too_large');
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } finally {
    clearTimeout(timeout);
  }
};

const fetchReleaseNotes = async (): Promise<StudioReleaseNotes> => {
  const data = parseReleaseNotes((await fetchReleaseSource(API_URL)) ?? '');
  cached = { data, expiresAt: Date.now() + CACHE_MS };
  return data;
};

const installedCatalog = parsePluginCatalogConfig(rawPluginCatalog).filter(
  isInstalledPluginCatalogEntry
);
const changelogArtifacts = import.meta.glob<{ pluginTags?: string[] }>(
  '../../.generated/studio-changelog.json',
  { import: 'default', eager: true }
);
const pluginTags = new Set(Object.values(changelogArtifacts)[0]?.pluginTags ?? []);

const readPluginReleaseSource = (entry: PluginCatalogEntry) => {
  if (entry.sourceType === 'workspace') {
    const tag = studioPluginReleaseTag(entry.pluginId, entry.manifest.version);
    return {
      repository: 'smart-village-solutions/sva-studio',
      tag,
      pending: pluginTags.has(tag),
    };
  }
  if (entry.sourceType === 'installed-distribution') {
    const source = installedCatalog.find(
      (candidate) =>
        candidate.pluginId === entry.pluginId && candidate.sourceRef === entry.sourceRef
    );
    if (source?.releaseRepository) {
      return {
        repository: source.releaseRepository,
        tag: source.releaseEvidence?.tag ?? `v${entry.manifest.version}`,
        pending: false,
      };
    }
  }
  return undefined;
};

const publishedPluginNotes = new Map<string, { notes: PluginReleaseNotes; expiresAt: number }>();

const loadPluginReleaseNotes = async (entry: PluginCatalogEntry): Promise<PluginReleaseNotes> => {
  const { status } = entry.manifest;
  const source = readPluginReleaseSource(entry);
  if (!source)
    return { status: entry.sourceType === 'linked-package' ? 'unpublished' : 'no-notes' };
  const { tag } = source;
  const tagPath = encodeURIComponent(tag);
  const apiUrl = `https://api.github.com/repos/${source.repository}/releases/tags/${tagPath}`;
  const cachedNotes = publishedPluginNotes.get(apiUrl);
  if (cachedNotes && cachedNotes.expiresAt > Date.now()) return cachedNotes.notes;
  const raw = await fetchReleaseSource(apiUrl, true);
  if (raw === null) {
    return { status: status === 'in-development' || source.pending ? 'unpublished' : 'no-notes' };
  }
  const release = releaseSchema.parse(JSON.parse(raw));
  if (release.tag_name !== tag) throw new Error('plugin_release_tag_mismatch');
  if (release.draft) return { status: 'unpublished' };
  if (!release.body?.trim()) return { status: 'no-notes' };
  if (release.body.length > 200_000) throw new Error('release_feed_too_large');
  const notes: PluginReleaseNotes = {
    status: 'published',
    body: release.body,
    sourceUrl: `https://github.com/${source.repository}/releases/tag/${tagPath}`,
  };
  publishedPluginNotes.set(apiUrl, { notes, expiresAt: Date.now() + CACHE_MS });
  return notes;
};

/** Shares only public repository data; authentication remains per request. */
export const loadStudioReleaseNotes = (): Promise<StudioReleaseNotes> => {
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.data);
  pending ??= fetchReleaseNotes().finally(() => {
    pending = undefined;
  });
  return pending;
};

export const dispatchStudioReleaseNotesRequest = async (
  request: Request
): Promise<Response | null> => {
  const url = new URL(request.url);
  const isPluginRequest = url.pathname === '/api/studio/plugin-changelog';
  if (!isPluginRequest && url.pathname !== '/api/studio/releases') return null;
  if (request.method !== 'GET')
    return new Response(null, { status: 405, headers: { allow: 'GET' } });
  return withAuthenticatedUser(request, async () => {
    try {
      const headers = { 'cache-control': 'private, max-age=60' };
      if (isPluginRequest) {
        const pluginId = url.searchParams.get('pluginId') ?? '';
        const version = url.searchParams.get('version');
        if (!isValidPluginNamespace(pluginId) || !isPluginSemanticVersion(version)) {
          return new Response(null, { status: 400 });
        }
        const { studioServerPluginCatalogReport } = await import('./plugin-catalog.server.js');
        const entry = studioServerPluginCatalogReport.catalog.find((plugin) => plugin.pluginId === pluginId);
        if (!entry) return new Response(null, { status: 404 });
        if (entry.manifest.version !== version) return new Response(null, { status: 409 });
        return Response.json(await loadPluginReleaseNotes(entry), { headers });
      }
      return Response.json(await loadStudioReleaseNotes(), { headers });
    } catch {
      if (!logger) {
        const { createSdkLogger } = await import('@sva/server-runtime');
        logger = createSdkLogger({ component: 'studio-release-notes' });
      }
      logger.warn('Studio release feed unavailable', {
        operation: 'load_release_notes',
        error_type: 'upstream_unavailable',
      });
      return Response.json({ error: 'release_notes_unavailable' }, { status: 502 });
    }
  });
};
