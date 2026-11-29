import type { ApiItemResponse, StudioJobDetail, StudioJobResponse } from '@sva/plugin-sdk';
import type { WasteManagementHistoryOverview } from '@sva/waste-management-contracts';
import {
  createMainserverJsonRequestHeaders,
  notifyStudioTableDataChanged,
  requestMainserverJson,
} from '@sva/plugin-sdk';

export const wasteMainserverSyncStatusChanges = new EventTarget();

export const invalidateWasteMainserverSyncStatus = () =>
  wasteMainserverSyncStatusChanges.dispatchEvent(new Event('change'));

export class WasteManagementApiError extends Error {
  declare readonly details?: unknown;

  public constructor(
    public readonly code: string,
    message = code
  ) {
    super(message);
    this.name = 'WasteManagementApiError';
  }
}

const createWasteManagementApiError = (code: string, message: string) =>
  new WasteManagementApiError(code, message);

const createIdempotencyKey = () => crypto.randomUUID();

type WasteManagementDebugEntry = Readonly<{
  readonly timestamp: string;
  readonly scope: 'api' | 'tour-delete';
  readonly phase: 'start' | 'success' | 'error';
  readonly url?: string;
  readonly method?: string;
  readonly hasBody?: boolean;
  readonly tourId?: string;
  readonly tourName?: string;
  readonly errorCode?: string;
  readonly errorMessage?: string;
}>;

type WasteManagementDebugGlobal = typeof globalThis & {
  __wasteManagementDebug?: WasteManagementDebugEntry[];
  __wasteManagementDebugEnabled?: boolean;
};

const isBrowserDebugRuntime = () => typeof window !== 'undefined';
const isWasteManagementDebugEnabled = (debugGlobal: WasteManagementDebugGlobal) =>
  debugGlobal.__wasteManagementDebugEnabled === true;

const appendWasteManagementDebugEntry = (entry: WasteManagementDebugEntry): void => {
  if (!isBrowserDebugRuntime()) {
    return;
  }

  const debugGlobal = globalThis as WasteManagementDebugGlobal;
  if (!isWasteManagementDebugEnabled(debugGlobal)) {
    return;
  }

  const currentEntries = debugGlobal.__wasteManagementDebug ?? [];
  debugGlobal.__wasteManagementDebug = [...currentEntries, entry].slice(-50);
};

export const appendWasteManagementDebugLog = (
  entry: Omit<WasteManagementDebugEntry, 'timestamp'>
): void => {
  appendWasteManagementDebugEntry({
    timestamp: new Date().toISOString(),
    ...entry,
  });
};

const logWasteManagementRequest = (
  phase: 'start' | 'success' | 'error',
  input: {
    readonly url: string;
    readonly init?: RequestInit;
    readonly error?: unknown;
  }
) => {
  appendWasteManagementDebugLog({
    scope: 'api',
    phase,
    url: input.url,
    method: input.init?.method ?? 'GET',
    hasBody: input.init?.body !== undefined,
    errorCode: input.error instanceof WasteManagementApiError ? input.error.code : undefined,
    errorMessage:
      input.error instanceof Error
        ? input.error.message
        : input.error !== undefined
          ? String(input.error)
          : undefined,
  });
};

export const requestWasteManagementResponse = async <T>(input: {
  readonly url: string;
  readonly init?: RequestInit;
}): Promise<T> => {
  logWasteManagementRequest('start', input);

  try {
    const response = await requestMainserverJson<T, WasteManagementApiError>({
      url: input.url,
      init: input.init,
      errorFactory: createWasteManagementApiError,
    });
    if (input.init?.method === 'DELETE' && input.url.startsWith('/api/v1/waste-management/')) {
      // Keep the assignment editor mounted until it verifies the saved links.
      notifyStudioTableDataChanged(
        'waste',
        !input.url.startsWith('/api/v1/waste-management/location-tour-links/')
      );
    }
    logWasteManagementRequest('success', input);
    if (
      input.init?.method &&
      !['GET', 'HEAD'].includes(input.init.method) &&
      input.url.startsWith('/api/v1/waste-management/') &&
      !input.url.startsWith('/api/v1/waste-management/tools/') &&
      !input.url.endsWith('/preview') &&
      !input.url.endsWith('/impact-preview') &&
      !input.url.endsWith('/email-monitoring/search')
    ) {
      invalidateWasteMainserverSyncStatus();
    }
    return response;
  } catch (error) {
    logWasteManagementRequest('error', {
      ...input,
      error,
    });
    throw error;
  }
};

export const requestWasteManagementItem = async <T>(input: {
  readonly url: string;
  readonly init?: RequestInit;
}): Promise<T> => {
  const response = await requestWasteManagementResponse<ApiItemResponse<T>>(input);

  return response.data;
};

export const requestWasteManagementJobDetail = async (
  jobId: string,
  init?: RequestInit
): Promise<StudioJobDetail> =>
  requestWasteManagementItem<StudioJobDetail>({
    url: `/api/v1/plugin-operations/jobs/${encodeURIComponent(jobId)}`,
    init,
  });

export const requestLatestWasteManagementJob = async (
  jobTypeId: string,
  init?: RequestInit
): Promise<StudioJobDetail | null> => {
  if (jobTypeId === 'waste-management.enrich-postal-codes') {
    const history = await requestWasteManagementItem<WasteManagementHistoryOverview>({
      url: '/api/v1/waste-management/history?page=1&pageSize=1',
      init,
    });
    return history.latestPostalCodeJob ?? null;
  }
  const loadLatest = async (view: 'active' | 'history') => {
    const params = new URLSearchParams({
      view,
      page: '1',
      pageSize: '1',
      pluginId: 'waste-management',
      jobTypeId,
    });
    return requestWasteManagementResponse<Readonly<{ data: readonly { readonly id: string }[] }>>({
      url: `/api/v1/plugin-operations/jobs?${params.toString()}`,
      init,
    });
  };

  const active = await loadLatest('active');
  const latest = active.data[0] ?? (await loadLatest('history')).data[0];
  return latest ? requestWasteManagementJobDetail(latest.id, init) : null;
};

export const requestWasteManagementMutation = <T>(
  url: string,
  body?: Readonly<Record<string, unknown>>,
  method = 'POST'
) =>
  requestWasteManagementItem<T>({
    url,
    init: {
      method,
      headers: createMainserverJsonRequestHeaders(),
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  });

export const requestWasteManagementMutationResponse = <T>(
  url: string,
  body?: Readonly<Record<string, unknown>>,
  method = 'POST'
) =>
  requestWasteManagementResponse<T>({
    url,
    init: {
      method,
      headers: createMainserverJsonRequestHeaders(),
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  });

export const requestWasteManagementIdempotentMutation = <T>(
  url: string,
  body: Readonly<Record<string, unknown>>,
  idempotencyKey: string
) =>
  requestWasteManagementItem<T>({
    url,
    init: {
      method: 'POST',
      headers: createMainserverJsonRequestHeaders({ 'Idempotency-Key': idempotencyKey }),
      body: JSON.stringify(body),
    },
  });

export const requestWasteManagementJob = async (
  url: string,
  body: Readonly<Record<string, unknown>>
): Promise<StudioJobResponse['data']> =>
  requestWasteManagementItem<StudioJobResponse['data']>({
    url,
    init: {
      method: 'POST',
      headers: createMainserverJsonRequestHeaders({
        'Idempotency-Key': createIdempotencyKey(),
      }),
      body: JSON.stringify(body),
    },
  });
