import {
  hashKey,
  QueryClient,
  QueryClientProvider,
  useQuery,
  type QueryKey,
} from '@tanstack/react-query';
import { STUDIO_TABLE_DATA_CHANGED } from '@sva/plugin-sdk/studio-table-events';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

type TableQueryContext = Readonly<{ client: QueryClient; scope: number | null; paused: boolean }>;
type ReadResult<T> = Readonly<{ data: T }> | Readonly<{ denied: unknown }>;

const TableQueryContext = createContext<TableQueryContext | null>(null);
const independentTableResources = new Set(['interfaces', 'media', 'waste']);

function affectedTableResources(resource: string): readonly string[] {
  if (independentTableResources.has(resource)) return [resource];
  return [resource, 'contents', 'content-history', 'search'];
}

const createTableQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        gcTime: 30_000,
        retry: false,
        refetchOnWindowFocus: false,
      },
    },
  });

async function invalidateTableQueries(
  client: QueryClient,
  queryKey: QueryKey,
  refetchActive = true,
  deleted = false
) {
  client.removeQueries({ queryKey, type: 'inactive' });
  if (deleted) {
    await client.resetQueries({ queryKey, type: 'active' });
    return;
  }
  await client.cancelQueries({ queryKey });
  await client.invalidateQueries({ queryKey, refetchType: refetchActive ? 'active' : 'none' });
}

export function StudioTableQueryProvider({
  scope,
  paused = false,
  children,
}: Readonly<{ scope: number | null; paused?: boolean; children: ReactNode }>) {
  const [client] = useState(createTableQueryClient);
  useLayoutEffect(() => {
    if (paused && scope !== null) void client.cancelQueries({ queryKey: [scope] });
  }, [client, paused, scope]);
  useEffect(() => {
    if (scope === null) return;
    const onTableDataChanged = (event: Event) => {
      if (!(event instanceof CustomEvent) || typeof event.detail?.resource !== 'string') return;
      const { resource } = event.detail;
      const deleted = event.detail.deleted === true;
      for (const key of new Set(affectedTableResources(resource))) {
        void invalidateTableQueries(client, [scope, key], true, deleted);
      }
    };
    globalThis.addEventListener(STUDIO_TABLE_DATA_CHANGED, onTableDataChanged);
    return () => {
      globalThis.removeEventListener(STUDIO_TABLE_DATA_CHANGED, onTableDataChanged);
      client.removeQueries({ queryKey: [scope] });
    };
  }, [client, scope]);

  return (
    <QueryClientProvider client={client}>
      <TableQueryContext.Provider value={{ client, scope, paused }}>
        {children}
      </TableQueryContext.Provider>
    </QueryClientProvider>
  );
}

function isAccessDenied(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { httpStatus, status, statusCode } = error as {
    httpStatus?: unknown;
    status?: unknown;
    statusCode?: unknown;
  };
  return (
    [httpStatus, status, statusCode].some((value) => value === 401 || value === 403) ||
    (error instanceof Error && /^(?:http_(?:401|403)|unauthorized|forbidden)$/.test(error.message))
  );
}

async function readTableResult<T>(
  read: (signal: AbortSignal, previous: T | undefined) => Promise<T>,
  signal: AbortSignal,
  client: QueryClient,
  queryKey: QueryKey
): Promise<ReadResult<T>> {
  try {
    const previous = client.getQueryData<ReadResult<T>>(queryKey);
    return { data: await read(signal, previous && 'data' in previous ? previous.data : undefined) };
  } catch (error) {
    if (!isAccessDenied(error)) throw error;
    return { denied: error };
  }
}

type ActiveTable = Readonly<{ current: string | null }>;

async function refreshTable<T>(
  client: QueryClient | undefined,
  activeHash: ActiveTable,
  queryHash: string,
  replacePending: boolean
): Promise<T | undefined> {
  if (!client || activeHash.current !== queryHash) return undefined;
  const exactQuery = client.getQueryCache().get<ReadResult<T>>(queryHash);
  if (!exactQuery) return undefined;
  if (replacePending) {
    await client.cancelQueries({ queryKey: exactQuery.queryKey, exact: true });
  }
  if (activeHash.current !== queryHash || client.getQueryCache().get(queryHash) !== exactQuery)
    return undefined;
  try {
    const result = await exactQuery.fetch(undefined, { cancelRefetch: true });
    return activeHash.current === queryHash && 'data' in result ? result.data : undefined;
  } catch {
    return undefined;
  }
}

async function replaceTableData<T>(
  client: QueryClient | undefined,
  activeHash: ActiveTable,
  queryHash: string,
  queryKey: QueryKey,
  data: T
) {
  if (activeHash.current !== queryHash || !client) return;
  await client.cancelQueries({ queryKey, exact: true });
  if (activeHash.current === queryHash && client.getQueryState(queryKey)) {
    client.setQueryData<ReadResult<T>>(queryKey, () => ({ data }));
  }
}

function readTableView<T>(
  available: boolean,
  result: ReadResult<T> | undefined,
  queryError: unknown
) {
  if (!available) return { data: undefined, error: null };
  return {
    data: result && 'data' in result ? result.data : undefined,
    error: result && 'denied' in result ? result.denied : queryError,
  };
}

function useDisplayedTableResult<T>(
  hash: string,
  canRead: boolean,
  paused: boolean,
  result: ReadResult<T> | undefined
) {
  const displayed = useRef<{ hash: string; result: ReadResult<T> } | null>(null);
  const hasRows = result && 'data' in result;
  useLayoutEffect(() => {
    if (canRead && hasRows) displayed.current = { hash, result };
    else if (!paused || !hasRows || displayed.current?.hash !== hash) displayed.current = null;
  }, [canRead, hasRows, hash, paused, result]);
  if (!paused || !hasRows) return result;
  return displayed.current?.hash === hash ? displayed.current.result : undefined;
}

export function useStudioTableQuery<T>(
  key: QueryKey,
  read: (signal: AbortSignal, previous: T | undefined) => Promise<T>,
  enabled = true
) {
  const context = useContext(TableQueryContext);
  const [standaloneClient] = useState(() => (context ? undefined : createTableQueryClient()));
  const available = enabled && context?.scope !== null;
  const paused = available && context?.paused === true;
  const canRead = available && !paused;
  const client = context?.client ?? standaloneClient;
  const queryKey = [context?.scope ?? null, ...key];
  const queryHash = hashKey(queryKey);
  const activeHash = useRef<string | null>(null);
  useLayoutEffect(() => {
    activeHash.current = canRead ? queryHash : null;
    return () => {
      activeHash.current = null;
    };
  }, [canRead, queryHash]);
  const query = useQuery<ReadResult<T>>(
    {
      queryKey,
      enabled: canRead,
      queryFn: ({ signal, client, queryKey }) => readTableResult(read, signal, client, queryKey),
    },
    client
  );
  const visibleResult = useDisplayedTableResult(queryHash, canRead, paused, query.data);
  const { data, error } = readTableView(available, visibleResult, query.error);
  const refresh = useCallback(
    (replacePending = false) => refreshTable<T>(client, activeHash, queryHash, replacePending),
    [client, queryHash]
  );
  const refetch = useCallback(async () => (await refresh()) !== undefined, [refresh]);
  const replaceData = (data: T) => replaceTableData(client, activeHash, queryHash, queryKey, data);
  return {
    data,
    dataUpdatedAt: available ? query.dataUpdatedAt : 0,
    error,
    isAvailable: available,
    state:
      data !== undefined ? ('ready' as const) : error ? ('error' as const) : ('loading' as const),
    isFetching: canRead && query.isFetching,
    refresh,
    refetch,
    replaceData,
  };
}

export function useStudioTableInvalidation() {
  const context = useContext(TableQueryContext);
  const client = context?.client;
  const scope = context?.scope;
  return useCallback(
    (key: QueryKey, refetchActive = true) => {
      if (!client || scope == null) return Promise.resolve();
      return invalidateTableQueries(client, [scope, ...key], refetchActive);
    },
    [client, scope]
  );
}
