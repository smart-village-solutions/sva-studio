import { Activity, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearch } from '@tanstack/react-router';
import { usePluginTranslation } from '@sva/plugin-sdk';
import { type WasteMainserverSyncStatusRecord } from '@sva/waste-management-contracts';
import {
  StudioErrorState,
  StudioLoadingState,
  StudioOverviewPageTemplate,
} from '@sva/studio-ui-react';
import { normalizeWasteManagementSearchParams } from './search-params.js';
import {
  getWasteManagementSettings,
  getWasteMainserverSyncStatus,
  startWasteManagementMainserverSync,
} from './waste-management.api.js';
import { wasteMainserverSyncStatusChanges } from './waste-management.api.shared.js';
import { WasteManagementMainserverSyncStatus } from './waste-management-sync-status.js';
import { WasteManagementPageDescription } from './waste-management.page.description.js';
import { useWasteManagementUiAccess } from './waste-management.ui-access.js';
import {
  updateWasteManagementSearch,
  useWasteManagementTabNavigation,
  useWasteManagementVisibleTabRedirect,
  useWasteManagementTabsAccess,
} from './waste-management.page.navigation.js';
import { StatusNotice, type StatusMessage } from './waste-management.page.support.js';
import {
  WasteManagementPageTabs,
  useWasteWorkspaceLayout,
} from './waste-management.page.layout.js';
const useWasteManagementCalendarWebUrl = (
  uiAccess: ReturnType<typeof useWasteManagementUiAccess>
) => {
  const [calendarWebUrl, setCalendarWebUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!uiAccess.canRead || !uiAccess.canAccessSettings) {
      setCalendarWebUrl(null);
      return;
    }

    let active = true;

    void getWasteManagementSettings()
      .then((settings) => {
        if (!active) {
          return;
        }
        setCalendarWebUrl(settings?.calendarWebUrl ?? null);
      })
      .catch(() => {
        if (active) {
          setCalendarWebUrl(null);
        }
      });

    return () => {
      active = false;
    };
  }, [uiAccess.canAccessSettings, uiAccess.canRead, uiAccess.contextKey]);

  return calendarWebUrl;
};

const useWasteManagementSyncAction = (pt: ReturnType<typeof usePluginTranslation>) => {
  const [syncRunning, setSyncRunning] = useState(false);
  const [statusMessage, setStatusMessage] = useState<StatusMessage | null>(null);

  const startSync = async (onStarted: () => Promise<void>) => {
    setStatusMessage(null);
    setSyncRunning(true);
    try {
      try {
        await startWasteManagementMainserverSync({});
      } catch {
        setStatusMessage({
          kind: 'error',
          text: pt('tools.sync.startError'),
        });
        return;
      }
      setStatusMessage({
        kind: 'success',
        text: pt('tools.sync.startSuccess'),
      });
      await onStarted().catch(() => undefined);
    } finally {
      setSyncRunning(false);
    }
  };

  return {
    syncRunning,
    statusMessage,
    startSync,
  };
};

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

const useWasteManagementMainserverSyncStatus = (enabled: boolean, contextKey: string | null) => {
  const [result, setResult] = useState<{
    readonly contextKey: string | null;
    readonly status: WasteMainserverSyncStatusRecord | null;
  } | null>(null);
  const refreshRef = useRef<(() => Promise<void>) | null>(null);
  const refresh = useCallback(async () => refreshRef.current?.(), []);

  useEffect(() => {
    if (!enabled) {
      setResult(null);
      return;
    }
    const controller = new AbortController();
    let timeoutId: number | undefined;
    let inFlight = false;
    let refreshPending = false;
    let failures = 0;
    let nextDelay: number | undefined;

    const canRefresh = () =>
      !controller.signal.aborted && document.visibilityState !== 'hidden' && navigator.onLine;

    const loadStatus = async () => {
      try {
        const status = await getWasteMainserverSyncStatus(controller.signal);
        if (controller.signal.aborted) return;
        failures = status.sourceState === 'unknown' && !status.activeJob ? failures + 1 : 0;
        nextDelay = status.activeJob ? 3_000 : undefined;
        if (failures > 0) nextDelay = syncStatusBackoff(failures);
        setResult({ contextKey, status });
      } catch (error) {
        if (controller.signal.aborted) return;
        nextDelay = syncStatusRetryDelay(error, ++failures);
        if (nextDelay === undefined) refreshPending = false;
        setResult({ contextKey, status: null });
      }
    };

    const refreshStatus = async (): Promise<void> => {
      window.clearTimeout(timeoutId);
      if (!canRefresh()) return;
      if (inFlight) {
        refreshPending = true;
        return;
      }

      inFlight = true;
      refreshPending = false;
      await loadStatus();
      inFlight = false;

      if (!canRefresh()) return;
      if (refreshPending) {
        await refreshStatus();
      } else if (nextDelay !== undefined) {
        timeoutId = window.setTimeout(refreshStatus, nextDelay);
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

  const current = enabled && result?.contextKey === contextKey ? result : null;
  return {
    error: current?.status === null,
    loading: current === null,
    refresh,
    status: current?.status ?? null,
  };
};

const WasteManagementAccessStatus = ({
  uiAccess,
  pt,
}: {
  readonly uiAccess: ReturnType<typeof useWasteManagementUiAccess>;
  readonly pt: ReturnType<typeof usePluginTranslation>;
}) => {
  if (uiAccess.hasError) {
    return <StudioErrorState>{pt('page.accessUnavailable')}</StudioErrorState>;
  }
  if (!uiAccess.isResolved) {
    return <StudioLoadingState>{pt('page.accessLoading')}</StudioLoadingState>;
  }
  return uiAccess.canRead ? null : <StudioErrorState>{pt('page.accessDenied')}</StudioErrorState>;
};

export const WasteManagementPage = () => {
  const pt = usePluginTranslation('wasteManagement');
  const navigate = useNavigate();
  const rawSearch = useSearch({ strict: false }) as Record<string, unknown>;
  const routeSearch = normalizeWasteManagementSearchParams(rawSearch);
  const locationKey = useLocation({ select: ({ state, href }) => state.__TSR_key ?? href });
  const uiAccess = useWasteManagementUiAccess(routeSearch.tab);
  const { search, changeTab } = useWasteManagementTabNavigation(
    navigate,
    routeSearch,
    uiAccess,
    locationKey
  );
  const isAssignmentPage = search.tab === 'tours' && search.toursView === 'assignments';
  const calendarWebUrl = useWasteManagementCalendarWebUrl(uiAccess);
  const { syncRunning, statusMessage, startSync } = useWasteManagementSyncAction(pt);
  const syncStatus = useWasteManagementMainserverSyncStatus(
    uiAccess.canRead && !isAssignmentPage,
    uiAccess.contextKey
  );
  const { activeAccess, tabsAccess } = useWasteManagementTabsAccess(uiAccess);
  const { pageStyle, pageRef, restoreTabFocus } = useWasteWorkspaceLayout(
    Boolean(activeAccess),
    Boolean(tabsAccess),
    uiAccess.hasError
  );
  useWasteManagementVisibleTabRedirect(navigate, search, uiAccess);

  return (
    <div ref={pageRef} style={pageStyle}>
      <StudioOverviewPageTemplate
        title={pt(isAssignmentPage ? 'tours.assignments.title' : 'page.title')}
        description={
          isAssignmentPage ? undefined : (
            <WasteManagementPageDescription
              description={pt('page.description')}
              calendarWebUrl={uiAccess.canRead ? calendarWebUrl : null}
              webVersionLead={pt('page.webVersionLead')}
              webVersionLinkLabel={pt('page.webVersionLinkLabel')}
            />
          )
        }
      >
        {activeAccess && !isAssignmentPage ? (
          <div className="mb-6 space-y-3">
            <WasteManagementMainserverSyncStatus
              canOpenJobDetails={uiAccess.canOpenJobDetails}
              canRunMainserverSync={uiAccess.canRunMainserverSync}
              error={syncStatus.error}
              loading={syncStatus.loading}
              onStartSync={() => startSync(syncStatus.refresh)}
              pt={pt}
              starting={syncRunning}
              status={syncStatus.status}
            />
            {statusMessage ? <StatusNotice message={statusMessage} /> : null}
          </div>
        ) : null}
        <WasteManagementAccessStatus uiAccess={uiAccess} pt={pt} />
        {tabsAccess ? (
          <div hidden={!activeAccess}>
            <Activity key={JSON.stringify(tabsAccess)} mode={activeAccess ? 'visible' : 'hidden'}>
              <div ref={restoreTabFocus}>
                <WasteManagementPageTabs
                  pt={pt}
                  search={search}
                  rawSearch={rawSearch}
                  access={tabsAccess}
                  visibleTabIds={tabsAccess.visibleTabIds}
                  assignmentContextKey={tabsAccess.canManageTours ? tabsAccess.contextKey : null}
                  onTabChange={changeTab}
                  onAddressSearchChange={(patch) =>
                    updateWasteManagementSearch(navigate, search, patch)
                  }
                />
              </div>
            </Activity>
          </div>
        ) : null}
      </StudioOverviewPageTemplate>
    </div>
  );
};
