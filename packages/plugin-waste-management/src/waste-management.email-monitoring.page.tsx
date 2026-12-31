import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import {
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  StudioListPageTemplate,
  StudioLoadingState,
  StudioErrorState,
  useStudioTableQuery,
} from '@sva/studio-ui-react';
import {
  wasteEmailMonitoringPermission,
  type WasteEmailMonitoringOverview,
} from '@sva/waste-management-contracts';
import {
  getWasteEmailMonitoring,
  searchWasteEmailMonitoring,
} from './waste-management.api.read.js';
import {
  EmailMonitoringDeliveryTable,
  EmailMonitoringSubscriptionTable,
} from './waste-management.email-monitoring.tables.js';
import type { EmailMonitoringTranslate } from './waste-management.email-monitoring.columns.js';
import {
  emailMonitoringPageSize,
  MonitoringControls,
  type EmailMonitoringSelection,
} from './waste-management.email-monitoring.controls.js';
import { normalizeWasteEmailMonitoringSearch } from './search-params.email-monitoring.js';
import { resolveApiErrorCode } from './waste-management.page.support.js';

const emptyData: WasteEmailMonitoringOverview = {
  subscriptions: [],
  total: 0,
  deliveries: [],
  deliveryTotal: 0,
};

const resolveDeliveryPaging = (route: ReturnType<typeof normalizeWasteEmailMonitoringSearch>) => ({
  deliveryPage: route.deliveryPage ?? 1,
  pageSize: route.deliveryPageSize ?? emailMonitoringPageSize,
});

const useEmailMonitoring = (route: ReturnType<typeof normalizeWasteEmailMonitoringSearch>) => {
  const [selection, setSelection] = useState<EmailMonitoringSelection>(() => ({
    page: route.page ?? 1,
    pageSize: route.pageSize ?? emailMonitoringPageSize,
    status: route.status ?? '',
    searchEmail: '',
    refresh: 0,
  }));
  const query = route.subscriptionId
    ? {
        page: 1,
        ...resolveDeliveryPaging(route),
        subscriptionId: route.subscriptionId,
        view: 'detail' as const,
      }
    : { page: selection.page, pageSize: selection.pageSize, deliveryPage: 1 };
  const searchEmail = route.subscriptionId ? '' : selection.searchEmail;
  const status = route.subscriptionId ? '' : selection.status;
  const table = useStudioTableQuery(
    ['waste-email-monitoring', query, status, searchEmail],
    (signal) =>
      searchEmail
        ? searchWasteEmailMonitoring({ ...query, email: searchEmail }, { signal })
        : getWasteEmailMonitoring({ ...query, ...(status ? { status } : {}) })
  );
  const refreshVersion = useRef(selection.refresh);
  useEffect(() => {
    if (refreshVersion.current === selection.refresh) return;
    refreshVersion.current = selection.refresh;
    void table.refetch();
  }, [table.refetch, selection.refresh]);
  const error = table.error
    ? searchEmail && resolveApiErrorCode(table.error) === 'invalid_request'
      ? 'emailMonitoring.emailSearch.invalid'
      : 'emailMonitoring.error'
    : null;
  return {
    selection,
    setSelection,
    data: table.data ?? emptyData,
    error,
    loading: table.state === 'loading',
    refetch: table.refetch,
  };
};

const WasteEmailMonitoringContent = ({
  pt,
  route,
}: {
  pt: EmailMonitoringTranslate;
  route: ReturnType<typeof normalizeWasteEmailMonitoringSearch>;
}) => {
  const navigate = useNavigate();
  const { selection, setSelection, data, error, loading, refetch } = useEmailMonitoring(route);
  const listSearch = {
    page: selection.page,
    status: selection.status || undefined,
    ...(selection.pageSize !== emailMonitoringPageSize ? { pageSize: selection.pageSize } : {}),
  };
  const [lastOpened, setLastOpened] = useState(route.subscriptionId);
  useEffect(() => {
    if (route.subscriptionId) setLastOpened(route.subscriptionId);
  }, [route.subscriptionId]);

  if (route.subscriptionId) {
    const { deliveryPage, pageSize: deliveryPageSize } = resolveDeliveryPaging(route);
    return (
      <EmailMonitoringDeliveryTable
        pt={pt}
        data={data}
        subscriptionId={route.subscriptionId}
        listSearch={listSearch}
        loading={loading}
        error={error}
        onRetry={() => void refetch()}
        deliveryPage={deliveryPage}
        deliveryPageSize={deliveryPageSize}
        onDeliveryPage={(deliveryPage) =>
          void navigate({
            to: '/plugins/waste-management/email-monitoring',
            search: {
              ...listSearch,
              subscriptionId: route.subscriptionId,
              deliveryPage,
              deliveryPageSize: route.deliveryPageSize,
            },
          })
        }
        onDeliveryPageSize={(deliveryPageSize) =>
          void navigate({
            to: '/plugins/waste-management/email-monitoring',
            search: {
              ...listSearch,
              subscriptionId: route.subscriptionId,
              deliveryPage: 1,
              deliveryPageSize,
            },
          })
        }
      />
    );
  }

  return (
    <div className="min-w-0 max-w-6xl space-y-6" aria-busy={loading}>
      <p className="min-h-7 text-lg font-semibold tabular-nums" aria-live="polite">
        {data.activeTotal === undefined
          ? null
          : pt('emailMonitoring.activeSubscriptions', { count: data.activeTotal })}
      </p>
      <MonitoringControls pt={pt} selection={selection} onChange={setSelection} />
      <p className="text-sm text-muted-foreground">{pt('emailMonitoring.privacy')}</p>
      {error && <StudioErrorState onRetry={() => void refetch()}>{pt(error)}</StudioErrorState>}
      <EmailMonitoringSubscriptionTable
        pt={pt}
        data={data}
        loading={loading && data.subscriptions.length === 0}
        listSearch={listSearch}
        returnToSubscription={lastOpened}
        onPage={(page) => setSelection({ ...selection, page })}
        onPageSize={(pageSize) => setSelection({ ...selection, page: 1, pageSize })}
      />
    </div>
  );
};

export const WasteEmailMonitoringPage = () => {
  const access = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const pt = usePluginTranslation('wasteManagement');
  const route = normalizeWasteEmailMonitoringSearch(useSearch({ strict: false }));
  const canRead =
    access.isResolved &&
    !access.hasError &&
    access.permissionActions.includes(wasteEmailMonitoringPermission);
  return (
    <StudioListPageTemplate
      title={pt(route.subscriptionId ? 'emailMonitoring.deliveries' : 'emailMonitoring.title')}
      description={route.subscriptionId ? undefined : pt('emailMonitoring.description')}
    >
      {!access.isResolved ? (
        <StudioLoadingState>{pt('emailMonitoring.loading')}</StudioLoadingState>
      ) : !canRead ? (
        <StudioErrorState>{pt('emailMonitoring.forbidden')}</StudioErrorState>
      ) : (
        <WasteEmailMonitoringContent
          pt={pt}
          route={route}
          key={`${access.instanceId}:${access.subjectId}:${access.organizationId}`}
        />
      )}
    </StudioListPageTemplate>
  );
};
