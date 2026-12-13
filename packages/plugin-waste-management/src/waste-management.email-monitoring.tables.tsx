import { useId, useLayoutEffect, useRef } from 'react';
import {
  Button,
  Select,
  StudioDataTable,
  StudioErrorState,
  StudioField,
  StudioLoadingState,
  StudioPagination,
} from '@sva/studio-ui-react';
import { Link } from '@tanstack/react-router';
import type {
  WasteEmailMonitoringOverview,
  WasteEmailSubscriptionStatus,
} from '@sva/waste-management-contracts';
import {
  EmailMonitoringSubscriptionSummary,
  emailMonitoringSubscriptionColumns,
  emailMonitoringDeliveryColumns,
  type EmailMonitoringTranslate,
} from './waste-management.email-monitoring.columns.js';
import { defaultWastePageSize } from './pagination-search-params.js';

export const emailMonitoringPageSize = defaultWastePageSize;
type MonitoringListSearch = {
  page: number;
  pageSize?: number;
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
  pageSize = emailMonitoringPageSize,
  onPageSize,
  pt,
}: {
  page: number;
  total: number;
  onPage: (page: number) => void;
  pageSize?: number;
  onPageSize?: (pageSize: number) => void;
  pt: EmailMonitoringTranslate;
}) => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const pageSizeId = useId();
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      {onPageSize ? (
        <StudioField id={pageSizeId} label={pt('emailMonitoring.pageSizeLabel')}>
          <Select
            id={pageSizeId}
            value={String(pageSize)}
            onChange={(event) => onPageSize(Number(event.currentTarget.value))}
          >
            {[10, 25, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </Select>
        </StudioField>
      ) : (
        <p className="text-sm text-muted-foreground">
          {pt('emailMonitoring.pageSize', { count: pageSize })}
        </p>
      )}
      <StudioPagination
        page={page}
        hasNextPage={page < pages}
        ariaLabel={pt('emailMonitoring.pagination')}
        pageLabel={pt('emailMonitoring.page', { page, pages, total })}
        previousLabel={pt('emailMonitoring.previous')}
        nextLabel={pt('emailMonitoring.next')}
        onPageChange={onPage}
      />
    </div>
  );
};
export const EmailMonitoringSubscriptionTable = ({
  pt,
  data,
  loading,
  listSearch,
  onPage,
  onPageSize,
  returnToSubscription,
}: TableProps & {
  onPage: (page: number) => void;
  onPageSize: (pageSize: number) => void;
  returnToSubscription?: string;
}) => {
  const heading = useRef<HTMLHeadingElement>(null);
  const section = useRef<HTMLElement>(null);
  const focusedReturn = useRef(false);
  useLayoutEffect(() => {
    const root = section.current;
    if (!root || !returnToSubscription || loading) return;
    const findVisibleLink = () =>
      Array.from(root.querySelectorAll<HTMLAnchorElement>('a[data-subscription-id]')).find(
        (element) =>
          element.dataset.subscriptionId === returnToSubscription && !element.closest('.hidden')
      );
    const link = findVisibleLink();
    if (!focusedReturn.current) (link ?? heading.current)?.focus();
    focusedReturn.current = true;
    const table = root.querySelector('[data-layout]');
    if (!link || !table) return;
    // The first width measurement may hide the initially focused table row.
    const observer = new MutationObserver(() => {
      const active = document.activeElement;
      if (active === link || active === document.body) findVisibleLink()?.focus();
      observer.disconnect();
    });
    observer.observe(table, { attributes: true, attributeFilter: ['data-layout'] });
    return () => observer.disconnect();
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
        footer={
          <Pagination
            page={listSearch.page}
            pageSize={listSearch.pageSize}
            total={data.total}
            onPage={onPage}
            onPageSize={onPageSize}
            pt={pt}
          />
        }
      />
      <p className="max-w-3xl text-sm text-muted-foreground">
        {pt('emailMonitoring.deliverySummaryNotice')}
      </p>
    </section>
  );
};

const EmailMonitoringTechnicalDetails = ({
  subscriptionId,
  pt,
}: {
  subscriptionId: string;
  pt: EmailMonitoringTranslate;
}) => (
  <details className="text-sm text-muted-foreground">
    <summary className="cursor-pointer font-medium">
      {pt('emailMonitoring.technicalDetails')}
    </summary>
    <p className="mt-2 max-w-3xl">{pt('emailMonitoring.timingNotice')}</p>
    <p className="mt-2">{pt('emailMonitoring.subscriptionId')}</p>
    <code className="break-all">{subscriptionId}</code>
  </details>
);

const EmailMonitoringDetailHeader = ({
  listSearch,
  maskedEmail,
  onRetry,
  pt,
  subscriptionId,
}: Pick<TableProps, 'listSearch' | 'pt'> & {
  maskedEmail?: string;
  onRetry: () => void;
  subscriptionId: string;
}) => {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    heading.current?.focus();
  }, [subscriptionId]);
  return (
    <>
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
          {maskedEmail ? ` · ${maskedEmail}` : ''}
        </h2>
        <Button type="button" variant="secondary" onClick={onRetry}>
          {pt('emailMonitoring.refresh')}
        </Button>
      </div>
    </>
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
  const currentSubscription = data.subscriptions.find((row) => row.id === subscriptionId);
  return (
    <section className="space-y-3" aria-label={pt('emailMonitoring.deliveries')}>
      <EmailMonitoringDetailHeader
        listSearch={listSearch}
        maskedEmail={currentSubscription?.maskedEmail}
        onRetry={onRetry}
        pt={pt}
        subscriptionId={subscriptionId}
      />
      {error && <StudioErrorState onRetry={onRetry}>{pt(error)}</StudioErrorState>}
      {loading && !currentSubscription && (
        <StudioLoadingState>{pt('emailMonitoring.loading')}</StudioLoadingState>
      )}
      {currentSubscription ? (
        <EmailMonitoringSubscriptionSummary subscription={currentSubscription} pt={pt} />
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
      <EmailMonitoringTechnicalDetails subscriptionId={subscriptionId} pt={pt} />
    </section>
  );
};
