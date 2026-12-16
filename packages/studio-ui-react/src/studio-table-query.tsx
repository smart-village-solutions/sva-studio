import { hashKey, type QueryClient, useQuery, type QueryKey } from '@tanstack/react-query';
import { useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { createTableQueryClient, TableQueryContext } from './studio-table-query-provider.js';

export {
  StudioTableQueryProvider,
  useStudioTableInvalidation,
} from './studio-table-query-provider.js';

type ReadResult<T> = Readonly<{ data: T }> | Readonly<{ denied: unknown }>;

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

type ActiveTable = Readonly<{ current: Readonly<{ hash: string }> | null }>;
type WaitForResume = (() => Promise<void> | null) | undefined;

async function refreshTable<T>(
  client: QueryClient | undefined,
  activeTable: ActiveTable,
  queryHash: string,
  replacePending: boolean,
  waitForResume: WaitForResume
): Promise<T | undefined> {
  const activation = activeTable.current;
  if (!client || activation?.hash !== queryHash) return undefined;
  const exactQuery = client.getQueryCache().get<ReadResult<T>>(queryHash);
  if (!exactQuery) return undefined;
  const isCurrent = () =>
    activeTable.current === activation && client.getQueryCache().get(queryHash) === exactQuery;
  let deferred = false;
  let cancelPending = replacePending;
  while (isCurrent()) {
    const resume = waitForResume?.();
    if (resume) {
      deferred = true;
      await resume;
      continue;
    }
    if (cancelPending) {
      cancelPending = false;
      await client.cancelQueries({ queryKey: exactQuery.queryKey, exact: true });
      continue;
    }
    try {
      const result = await exactQuery.fetch(undefined, { cancelRefetch: !deferred });
      return isCurrent() && 'data' in result ? result.data : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

async function replaceTableData<T>(
  client: QueryClient | undefined,
  activeTable: ActiveTable,
  queryHash: string,
  queryKey: QueryKey,
  replace: (previous: ReadResult<T> | undefined) => ReadResult<T> | undefined,
  waitForResume: WaitForResume
): Promise<boolean> {
  const activation = activeTable.current;
  if (activation?.hash !== queryHash || !client) return false;
  const exactQuery = client.getQueryCache().get<ReadResult<T>>(queryHash);
  if (!exactQuery) return false;
  const isCurrent = () =>
    activeTable.current === activation && client.getQueryCache().get(queryHash) === exactQuery;
  await client.cancelQueries({ queryKey, exact: true });
  if (!isCurrent()) return false;
  const replacement = replace(client.getQueryData<ReadResult<T>>(queryKey));
  if (!replacement) return false;
  client.setQueryData<ReadResult<T>>(queryKey, replacement);
  // Keep the action busy until its saved result can be displayed.
  while (isCurrent()) {
    const resume = waitForResume?.();
    if (!resume) return true;
    await resume;
  }
  return false;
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
  const activeTable = useRef<ActiveTable['current']>(null);
  useLayoutEffect(() => {
    activeTable.current = available ? { hash: queryHash } : null;
    return () => {
      activeTable.current = null;
    };
  }, [available, queryHash]);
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
  const waitForResume = context?.waitForResume;
  const refresh = useCallback(
    (replacePending = false) =>
      refreshTable<T>(client, activeTable, queryHash, replacePending, waitForResume),
    [client, queryHash, waitForResume]
  );
  const refetch = useCallback(async () => (await refresh()) !== undefined, [refresh]);
  const replaceDataIfCurrent = (data: T) =>
    replaceTableData<T>(client, activeTable, queryHash, queryKey, () => ({ data }), waitForResume);
  const updateDataIfCurrent = (update: (data: T) => T) =>
    replaceTableData<T>(
      client,
      activeTable,
      queryHash,
      queryKey,
      (previous) => (previous && 'data' in previous ? { data: update(previous.data) } : undefined),
      waitForResume
    );
  const replaceData = async (data: T): Promise<void> => {
    await replaceDataIfCurrent(data);
  };
  return {
    data,
    dataUpdatedAt: available ? query.dataUpdatedAt : 0,
    error,
    isAvailable: available,
    state:
      data !== undefined ? ('ready' as const) : error ? ('error' as const) : ('loading' as const),
    isFetching: available && query.isFetching,
    refresh,
    refetch,
    replaceData,
    replaceDataIfCurrent,
    updateDataIfCurrent,
  };
}
