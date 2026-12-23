import type {
  PluginServerExecutionHandler,
  PluginServerHandlerExecutionContext,
} from '@sva/plugin-sdk';
import type { ReferenceSearchResult } from './search-engine.js';
import { executeSearch } from './search-engine.js';
import {
  parseSearchQuery,
  readSearchQuery,
  searchModels,
  type SearchCandidate,
  type SearchQuery,
  type SearchResolution,
} from './search-contract.js';
import {
  readCandidatePage,
  type SearchConnection,
  type SearchFetcher,
} from './search-meili.server.js';
export type { SearchConnection } from './search-meili.server.js';

export const checkSearchConnection = async (
  connection: SearchConnection,
  fetcher: SearchFetcher
) => {
  const probe = parseSearchQuery({});
  await Promise.all(
    searchModels.map((model) => readCandidatePage(connection, probe, model, 0, fetcher, 0))
  );
};

export type SearchUserContext = Extract<
  PluginServerHandlerExecutionContext,
  { scope: 'platform' | 'tenant' }
>;
export type SearchHost = Readonly<{
  loadGraphqlUrl: (instanceId: string) => Promise<string | null>;
  loadInterfaceConnection?: (
    instanceId: string,
    graphqlUrl: string
  ) => Promise<SearchConnection | null | undefined>;
  fetchSearch?: SearchFetcher;
  readReferences?: (instanceId: string, query: SearchQuery) => Promise<ReferenceSearchResult>;
  handleReferences?: PluginServerExecutionHandler;
  resolve: (
    context: SearchUserContext,
    query: SearchQuery,
    candidate: SearchCandidate
  ) => Promise<SearchResolution>;
  contextStamp: (context: SearchUserContext) => Promise<string | null>;
}>;
const validMunicipalities = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.length <= 50 &&
  value.every((id: unknown) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0);
const readSource = (instanceId: string, graphqlUrl: string, sourceJson: string | undefined) => {
  let source: unknown;
  try {
    const sources: unknown = JSON.parse(sourceJson ?? '{}');
    source =
      sources &&
      typeof sources === 'object' &&
      Object.prototype.hasOwnProperty.call(sources, instanceId)
        ? (sources as Record<string, unknown>)[instanceId]
        : undefined;
  } catch {
    throw new Error('search_not_configured');
  }
  if (!source || typeof source !== 'object') throw new Error('search_not_configured');
  const config = source as Record<string, unknown>;
  if (
    config.graphqlBaseUrl !== graphqlUrl ||
    !['production', 'staging', 'development', 'test'].includes(String(config.environment)) ||
    !validMunicipalities(config.municipalityIds)
  )
    throw new Error('search_not_configured');
  return config;
};
export const readSearchConnection = (
  instanceId: string,
  graphqlUrl: string,
  env: Readonly<Record<string, string | undefined>>
): SearchConnection => {
  const config = readSource(instanceId, graphqlUrl, env.MEILI_SOURCES);
  const url = new URL(env.MEILI_URL ?? 'https://invalid.invalid');
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !env.MEILI_URL ||
    !env.MEILI_SEARCH_KEY?.trim()
  )
    throw new Error('search_not_configured');
  return {
    url: url.origin,
    key: env.MEILI_SEARCH_KEY,
    environment: config.environment as SearchConnection['environment'],
    municipalityIds: config.municipalityIds as number[],
  };
};

const loadSearchSource = async (host: SearchHost, instanceId: string) => {
  const graphqlUrl = await host.loadGraphqlUrl(instanceId);
  if (!graphqlUrl) throw new Error('search_not_configured');
  const configured = await host.loadInterfaceConnection?.(instanceId, graphqlUrl);
  if (configured === null) throw new Error('search_not_configured');
  const connection = configured ?? readSearchConnection(instanceId, graphqlUrl, process.env);
  return { graphqlUrl, configured, connection };
};

const json = (body: unknown, status = 200): Response =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      Vary: 'Cookie',
      'Referrer-Policy': 'no-referrer',
    },
  });

const handleSearchAvailability = async (
  host: SearchHost,
  context: PluginServerHandlerExecutionContext
): Promise<Response> => {
  if (context.scope !== 'tenant' || !context.actor.instanceId)
    return json({ error: 'forbidden' }, 403);
  try {
    const { connection } = await loadSearchSource(host, context.actor.instanceId);
    if (!(await host.contextStamp(context))) return json({ available: false });
    await checkSearchConnection(connection, host.fetchSearch ?? fetch);
    return json({ available: true });
  } catch {
    return json({ available: false });
  }
};

export const createPluginServerHandlers = (
  host: SearchHost
): Readonly<Record<string, PluginServerExecutionHandler>> => ({
  'search.references.list': (context) =>
    host.handleReferences?.(context) ?? Promise.resolve(json({ error: 'unavailable' }, 503)),
  'search.references.save': (context) =>
    host.handleReferences?.(context) ?? Promise.resolve(json({ error: 'unavailable' }, 503)),
  'search.availability': (context) => handleSearchAvailability(host, context),
  'search.query': async (context) => {
    if (context.scope !== 'tenant' || !context.actor.instanceId)
      return json({ error: 'forbidden' }, 403);
    const instanceId = context.actor.instanceId;
    let query: SearchQuery;
    try {
      query = readSearchQuery(new URL(context.request.url));
    } catch {
      return json({ error: 'invalid_search' }, 400);
    }
    try {
      const { graphqlUrl, configured, connection } = await loadSearchSource(host, instanceId);
      const stamp = await host.contextStamp(context);
      if (!stamp) return json({ error: 'search_context_changed' }, 409);
      const locale = context.request.headers.get('Accept-Language')?.toLowerCase().startsWith('en')
        ? 'en'
        : 'de';
      const readReferences = host.readReferences;
      const data = await executeSearch(
        query,
        {
          readPage: (model, offset) =>
            readCandidatePage(connection, query, model, offset, host.fetchSearch),
          resolve: (candidate) => host.resolve(context, query, candidate),
          readReferences: readReferences ? () => readReferences(instanceId, query) : undefined,
          isCurrent: async () =>
            (await host.contextStamp(context)) === stamp &&
            (await host.loadGraphqlUrl(instanceId)) === graphqlUrl &&
            JSON.stringify(await host.loadInterfaceConnection?.(instanceId, graphqlUrl)) ===
              JSON.stringify(configured),
        },
        locale
      );
      return json({ data });
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'search_context_changed') return json({ error: code }, 409);
      return json({ error: code === 'search_not_configured' ? code : 'search_unavailable' }, 503);
    }
  },
});

export const createPluginJobExecutionHandlers = (runtime: {
  readonly indexReferences: import('@sva/plugin-sdk').PluginJobExecutionHandler;
}) => ({ 'search.references.index': runtime.indexReferences });
