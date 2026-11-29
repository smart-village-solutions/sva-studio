import { useCallback, useEffect, useRef, useState } from 'react';
import type { WasteMainserverSyncStatusRecord } from '@sva/waste-management-contracts';

import { getWasteMainserverSyncStatus } from './waste-management.api.js';
import { wasteMainserverSyncStatusChanges } from './waste-management.api.shared.js';

const syncStatusBackoff = (failures: number): number =>
  Math.min(5_000 * 2 ** (failures - 1), 60_000);

const syncStatusRetryDelay = (error: unknown, failures: number): number | undefined => {
  const status =
    typeof error === 'object' && error !== null && 'httpStatus' in error
      ? error.httpStatus
      : undefined;
  if (typeof status === 'number' && status < 500 && status !== 429 && status !== 408) {
    return undefined;
  }
  return syncStatusBackoff(failures);
};

const readSyncStatus = async (signal: AbortSignal, failures: number) => {
  try {
    const status = await getWasteMainserverSyncStatus(signal);
    if (status.activeJob) return { status, failures: 0, delay: 3_000 };
    if (status.sourceState === 'unknown') {
      return { status, failures: failures + 1, delay: syncStatusBackoff(failures + 1) };
    }
    // Jobs started elsewhere or before a reload can change the source revision.
    return { status, failures: 0, delay: 120_000 };
  } catch (error) {
    return {
      status: null,
      failures: failures + 1,
      delay: syncStatusRetryDelay(error, failures + 1),
    };
  }
};

const isStatusTabActive = () => document.visibilityState !== 'hidden' && navigator.onLine;

export const useWasteManagementMainserverSyncStatus = (
  { canRead, contextKey }: { readonly canRead: boolean; readonly contextKey: string | null },
  visible: boolean
) => {
  const enabled = canRead && visible;
  const [result, setResult] = useState<{
    readonly contextKey: string | null;
    readonly status: WasteMainserverSyncStatusRecord | null;
  } | null>(null);
  const refreshRef = useRef<(() => Promise<void>) | null>(null);
  const refresh = useCallback(async () => refreshRef.current?.(), []);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timeoutId: number | undefined;
    let inFlight = false;
    let refreshPending = false;
    let failures = 0;

    const canRefresh = () => !controller.signal.aborted && isStatusTabActive();

    const refreshStatus = async (): Promise<void> => {
      window.clearTimeout(timeoutId);
      if (!canRefresh()) return;
      if (inFlight) {
        refreshPending = true;
        return;
      }

      inFlight = true;
      refreshPending = false;
      const next = await readSyncStatus(controller.signal, failures);
      inFlight = false;
      if (controller.signal.aborted) return;

      failures = next.failures;
      setResult({ contextKey, status: next.status });
      if (!canRefresh()) return;
      if (refreshPending && (next.status !== null || next.delay !== undefined)) {
        await refreshStatus();
      } else if (next.delay !== undefined) {
        timeoutId = window.setTimeout(refreshStatus, next.delay);
      }
    };

    const requestRefresh = () => void refreshStatus();
    refreshRef.current = refreshStatus;
    requestRefresh();
    document.addEventListener('visibilitychange', requestRefresh);
    window.addEventListener('online', requestRefresh);
    window.addEventListener('offline', requestRefresh);
    wasteMainserverSyncStatusChanges.addEventListener('change', requestRefresh);
    return () => {
      controller.abort();
      window.clearTimeout(timeoutId);
      refreshRef.current = null;
      document.removeEventListener('visibilitychange', requestRefresh);
      window.removeEventListener('online', requestRefresh);
      window.removeEventListener('offline', requestRefresh);
      wasteMainserverSyncStatusChanges.removeEventListener('change', requestRefresh);
    };
  }, [enabled, contextKey]);

  // Keep the status height stable when access is rechecked for the same context.
  const current = enabled && result?.contextKey === contextKey ? result : null;
  return {
    error: current?.status === null,
    loading: current === null,
    refresh,
    status: current?.status ?? null,
  };
};
