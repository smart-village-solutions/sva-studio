import { useLayoutEffect, useRef } from 'react';
import {
  Button,
  StudioDataTable,
  StudioErrorState,
  StudioLoadingState,
} from '@sva/studio-ui-react';
import { Link } from '@tanstack/react-router';
import type {
  WasteEmailMonitoringOverview,
  WasteEmailSubscriptionStatus,
} from '@sva/waste-management-contracts';
import {
  EmailMonitoringSubscriptionItems,
  emailMonitoringSubscriptionColumns,
  emailMonitoringDeliveryColumns,
  formatEmailMonitoringTimestamp,
  type EmailMonitoringTranslate,
} from './waste-management.email-monitoring.columns.js';
import { defaultWastePageSize } from './pagination-search-params.js';

export const emailMonitoringPageSize = defaultWastePageSize;
type MonitoringListSearch = {
  page: number;
  status?: WasteEmailSubscriptionStatus;
};
type TableProps = {
  data: WasteEmailMonitoringOverview;
  loading: boolean;
  pt: EmailMonitoringTranslate;
  listSearch: MonitoringListSearch;
};
const tableLabels = (pt: EmailMonitoringTranslate) => ({
  selectionColumn: pt('emailMonitoring.select'),
  actionsColumn: pt('emailMonitoring.actions'),
  loading: pt('emailMonitoring.loading'),
  selectAllRows: () => pt('emailMonitoring.select'),
  selectRow: () => pt('emailMonitoring.select'),
});
const Pagination = ({
  page,
  total,
  onPage,
  pt,
}: {
  page: number;
  total: number;
  onPage: (page: number) => void;
  pt: EmailMonitoringTranslate;
}) => {
  const pages = Math.max(1, Math.ceil(total / emailMonitoringPageSize));
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {pt('emailMonitoring.page', { page, pages, total })}
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          {pt('emailMonitoring.previous')}
        </Button>
        <Button variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          {pt('emailMonitoring.next')}
        </Button>
      </div>
    </div>
  );
};
export const EmailMonitoringSubscriptionTable = ({
  pt,
  data,
  loading,
  listSearch,
  onPage,
  returnToSubscription,
}: TableProps & { onPage: (page: number) => void; returnToSubscription?: string }) => {
  const heading = useRef<HTMLHeadingElement>(null);
  const section = useRef<HTMLElement>(null);
  const focusedReturn = useRef(false);
  useLayoutEffect(() => {
    if (returnToSubscription && !loading && !focusedReturn.current) {
      focusedReturn.current = true;
      const link = Array.from(
        section.current?.querySelectorAll<HTMLAnchorElement>('a[data-subscription-id]') ?? []
      ).find(
        (element) =>
          element.dataset.subscriptionId === returnToSubscription && !element.closest('.hidden')
      );
      (link ?? heading.current)?.focus();
    }
  }, [returnToSubscription, loading]);
  return (
    <section ref={section} className="space-y-3">
      <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold">
        {pt('emailMonitoring.subscriptions')}
      </h2>
      <StudioDataTable
        selectionMode="none"
        sorting={{ mode: 'disabled' }}
        ariaLabel={pt('emailMonitoring.subscriptions')}
        caption={pt('emailMonitoring.subscriptions')}
        labels={tableLabels(pt)}
        data={data.subscriptions}
        isLoading={loading}
        loadingState={pt('emailMonitoring.loading')}
        keepToolbarWhileLoading
        columns={emailMonitoringSubscriptionColumns(pt)}
        getRowId={(row) => row.id}
        emptyState={<p>{pt('emailMonitoring.empty')}</p>}
        rowActions={(row) => (
          <Button asChild variant="secondary">
            <Link
              data-subscription-id={row.id}
              to="/plugins/waste-management/email-monitoring"
              search={{ ...listSearch, subscriptionId: row.id }}
            >
              {pt('emailMonitoring.select')}
            </Link>
          </Button>
        )}
        footer={<Pagination page={listSearch.page} total={data.total} onPage={onPage} pt={pt} />}
      />
      <p className="max-w-3xl text-sm text-muted-foreground">
        {pt('emailMonitoring.deliverySummaryNotice')}
      </p>
    </section>
  );
};

export const EmailMonitoringDeliveryTable = ({
  pt,
  data,
  subscriptionId,
  listSearch,
  loading,
  error,
  onRetry,
  deliveryPage,
  onDeliveryPage,
}: TableProps & {
  subscriptionId: string;
  deliveryPage: number;
  onDeliveryPage: (page: number) => void;
  error: string | null;
  onRetry: () => void;
}) => {
  const heading = useRef<HTMLHeadingElement>(null);
  const currentSubscription = data.subscriptions.find((row) => row.id === subscriptionId);
  useLayoutEffect(() => {
    heading.current?.focus();
  }, [subscriptionId]);
  return (
    <section className="space-y-3" aria-label={pt('emailMonitoring.deliveries')}>
      <nav aria-label={pt('emailMonitoring.subscriptions')}>
        <Link
          className="text-sm font-medium text-primary hover:underline"
          to="/plugins/waste-management/email-monitoring"
          search={listSearch}
        >
          {pt('emailMonitoring.backToSubscriptions')}
        </Link>
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          ref={heading}
          tabIndex={-1}
          className="min-w-0 max-w-full text-lg font-semibold [overflow-wrap:anywhere]"
        >
          {pt('emailMonitoring.deliveries')}
          {currentSubscription ? ` · ${currentSubscription.maskedEmail}` : ''}
        </h2>
        <Button type="button" variant="secondary" onClick={onRetry}>
          {pt('emailMonitoring.refresh')}
        </Button>
      </div>
      {error && <StudioErrorState onRetry={onRetry}>{pt(error)}</StudioErrorState>}
      {loading && !currentSubscription && (
        <StudioLoadingState>{pt('emailMonitoring.loading')}</StudioLoadingState>
      )}
      {currentSubscription ? (
        <dl className="grid gap-4 rounded-lg border border-border bg-card p-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">{pt('emailMonitoring.status')}</dt>
            <dd>{pt(`emailMonitoring.states.${currentSubscription.status}`)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{pt('emailMonitoring.city')}</dt>
            <dd>{currentSubscription.city ?? pt('emailMonitoring.unavailable')}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{pt('emailMonitoring.items')}</dt>
            <dd>
              <EmailMonitoringSubscriptionItems items={currentSubscription.items} pt={pt} />
            </dd>
          </div>
          {(['createdAt', 'activatedAt', 'unsubscribedAt'] as const).map((key, i) => (
            <div key={key}>
              <dt className="text-muted-foreground">
                {pt(`emailMonitoring.${['created', 'activated', 'unsubscribed'][i]}`)}
              </dt>
              <dd className="mt-1 font-medium">
                {formatEmailMonitoringTimestamp(
                  currentSubscription[key],
                  pt('emailMonitoring.unavailable')
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : !loading && !error ? (
        <p className="text-sm text-muted-foreground">
          {pt('emailMonitoring.subscriptionUnavailable')}
        </p>
      ) : null}
      <p className="text-sm text-muted-foreground">{pt('emailMonitoring.deliveryNotice')}</p>
      <StudioDataTable
        selectionMode="none"
        sorting={{ mode: 'disabled' }}
        ariaLabel={pt('emailMonitoring.deliveries')}
        caption={pt('emailMonitoring.deliveries')}
        labels={tableLabels(pt)}
        data={data.deliveries}
        isLoading={loading}
        keepToolbarWhileLoading
        columns={emailMonitoringDeliveryColumns(pt)}
        getRowId={(row) => row.id}
        emptyState={<p>{pt('emailMonitoring.emptyDeliveries')}</p>}
        footer={
          <Pagination
            page={deliveryPage}
            total={data.deliveryTotal}
            onPage={onDeliveryPage}
            pt={pt}
          />
        }
      />
      <details className="text-sm text-muted-foreground">
        <summary className="cursor-pointer font-medium">
          {pt('emailMonitoring.technicalDetails')}
        </summary>
        <p className="mt-2 max-w-3xl">{pt('emailMonitoring.timingNotice')}</p>
        <p className="mt-2">{pt('emailMonitoring.subscriptionId')}</p>
        <code className="break-all">{subscriptionId}</code>
      </details>
    </section>
  );
};
