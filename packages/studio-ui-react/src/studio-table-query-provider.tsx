import {
  QueryClient,
  QueryClientProvider,
  type QueryFilters,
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

type TableQueryContext = Readonly<{
  client: QueryClient;
  scope: number | null;
  paused: boolean;
  waitForResume: () => Promise<void> | null;
}>;

export const TableQueryContext = createContext<TableQueryContext | null>(null);
const independentTableResources = new Set(['interfaces', 'media', 'waste']);

function affectedTableResources(resource: string): readonly string[] {
  if (independentTableResources.has(resource)) return [resource];
  return [resource, 'contents', 'content-history', 'search'];
}

export const createTableQueryClient = () =>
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
  refetchActive: boolean,
  deleted: boolean,
  paused: boolean
) {
  const unobserved: QueryFilters = {
    queryKey,
    predicate: (query) => query.getObserversCount() === 0,
  };
  client.removeQueries(paused ? unobserved : { queryKey, type: 'inactive' });
  if (deleted) {
    await client.resetQueries(paused ? { queryKey } : { queryKey, type: 'active' });
    return;
  }
  // A data change supersedes any read started before it, even during verification.
  await client.cancelQueries({ queryKey });
  await client.invalidateQueries({
    queryKey,
    refetchType: !paused && refetchActive ? 'active' : 'none',
  });
}

export function StudioTableQueryProvider({
  scope,
  paused = false,
  children,
}: Readonly<{ scope: number | null; paused?: boolean; children: ReactNode }>) {
  const [client] = useState(createTableQueryClient);
  const pendingResume = useRef<Promise<void> | null>(null);
  const waitForResume = useCallback(() => pendingResume.current, []);
  useLayoutEffect(() => {
    if (!paused || scope === null) return;
    let resume!: () => void;
    pendingResume.current = new Promise<void>((resolve) => {
      resume = resolve;
    });
    return () => {
      pendingResume.current = null;
      resume();
    };
  }, [paused, scope]);
  useEffect(() => {
    if (scope === null) return;
    const onTableDataChanged = (event: Event) => {
      if (!(event instanceof CustomEvent) || typeof event.detail?.resource !== 'string') return;
      const { resource } = event.detail;
      const deleted = event.detail.deleted === true;
      for (const key of new Set(affectedTableResources(resource))) {
        void invalidateTableQueries(client, [scope, key], true, deleted, waitForResume() !== null);
      }
    };
    globalThis.addEventListener(STUDIO_TABLE_DATA_CHANGED, onTableDataChanged);
    return () => {
      globalThis.removeEventListener(STUDIO_TABLE_DATA_CHANGED, onTableDataChanged);
      client.removeQueries({ queryKey: [scope] });
    };
  }, [client, scope, waitForResume]);

  return (
    <QueryClientProvider client={client}>
      <TableQueryContext.Provider value={{ client, scope, paused, waitForResume }}>
        {children}
      </TableQueryContext.Provider>
    </QueryClientProvider>
  );
}

export function useStudioTableInvalidation() {
  const context = useContext(TableQueryContext);
  const client = context?.client;
  const scope = context?.scope;
  const waitForResume = context?.waitForResume;
  return useCallback(
    (key: QueryKey, refetchActive = true) => {
      if (!client || scope == null) return Promise.resolve();
      return invalidateTableQueries(
        client,
        [scope, ...key],
        refetchActive,
        false,
        Boolean(waitForResume?.())
      );
    },
    [client, scope, waitForResume]
  );
}
