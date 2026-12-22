import { getWastePageCount, type WastePageSize } from './pagination-search-params.js';
import { StudioEmptyState } from '@sva/studio-ui-react';
import { usePluginTranslation } from '@sva/plugin-sdk';

import type { WasteManagementHistoryOverview } from './waste-management.api.js';
import { formatUpdatedAt } from './waste-management.page.support.js';
import { WastePanelTableBottomBar } from './waste-management.table-frame.js';

type TechnicalItem = WasteManagementHistoryOverview['technical']['items'][number];
type AuditItem = WasteManagementHistoryOverview['audit']['items'][number];

const renderOutcomeBadge = (pt: ReturnType<typeof usePluginTranslation>, outcome: string) => (
  <span className="text-sm">{pt(`overview.outcome.${outcome}`)}</span>
);

const HistoryTableHeader = ({ section, columns, pt }: Readonly<{
  section: 'technical' | 'audit';
  columns: readonly string[];
  pt: ReturnType<typeof usePluginTranslation>;
}>) => (
  <thead className="bg-surface-inset text-left text-[13px] text-foreground">
    <tr className="border-b border-border/70">
      {columns.map((column) => (
        <th key={column} scope="col" className="px-3 py-3">
          {pt(`overview.${section}.table.${column}`)}
        </th>
      ))}
    </tr>
  </thead>
);

const TechnicalHistoryTable = ({
  items,
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  readonly items: readonly TechnicalItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: WastePageSize;
  readonly onPageChange: (page: number) => void;
  readonly onPageSizeChange: (pageSize: WastePageSize) => void;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  const pageCount = getWastePageCount(total, pageSize);

  return (
    <div className="overflow-hidden rounded-none border border-border-subtle bg-card">
      <div className="overflow-x-auto">
        <table
          className="min-w-full border-collapse"
          aria-label={pt('overview.technical.table.ariaLabel')}
        >
          <caption className="sr-only">{pt('overview.technical.table.caption')}</caption>
          <HistoryTableHeader section="technical" pt={pt}
            columns={['eventType', 'outcome', 'occurredAt', 'jobId', 'jobTypeId', 'reasonCode', 'requestId']} />
          <tbody>
            {items.map((item) => (
              <tr
                key={item.id}
                className="animate-row-hover border-b border-border-subtle align-top text-[14px] text-foreground hover:bg-surface-inset last:border-b-0"
              >
                <td className="px-3 py-3 text-sm">{item.eventType}</td>
                <td className="px-3 py-3">{renderOutcomeBadge(pt, item.outcome)}</td>
                <td className="px-3 py-3 text-sm">
                  {pt('overview.meta.occurredAt', { value: formatUpdatedAt(item.occurredAt) })}
                </td>
                <td className="px-3 py-3 text-sm">
                  {item.jobId ? pt('overview.meta.jobId', { value: item.jobId }) : ''}
                </td>
                <td className="px-3 py-3 text-sm">
                  {item.jobTypeId ? pt('overview.meta.jobTypeId', { value: item.jobTypeId }) : ''}
                </td>
                <td className="px-3 py-3 text-sm">
                  {item.errorCode ? pt('overview.meta.reasonCode', { value: item.errorCode }) : ''}
                </td>
                <td className="px-3 py-3 text-sm">
                  {item.requestId ? pt('overview.meta.requestId', { value: item.requestId }) : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <WastePanelTableBottomBar
        pt={pt}
        page={page}
        pageSize={pageSize}
        pageCount={pageCount}
        totalItems={total}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
};

const AuditHistoryTable = ({
  items,
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  readonly items: readonly AuditItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: WastePageSize;
  readonly onPageChange: (page: number) => void;
  readonly onPageSizeChange: (pageSize: WastePageSize) => void;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  const pageCount = getWastePageCount(total, pageSize);

  return (
    <div className="overflow-hidden rounded-none border border-border-subtle bg-card">
      <div className="overflow-x-auto">
        <table
          className="min-w-full border-collapse"
          aria-label={pt('overview.audit.table.ariaLabel')}
        >
          <caption className="sr-only">{pt('overview.audit.table.caption')}</caption>
          <HistoryTableHeader section="audit" pt={pt}
            columns={['actionId', 'outcome', 'occurredAt', 'resource', 'reasonCode', 'requestId']} />
          <tbody>
            {items.map((item) => (
              <tr
                key={item.id}
                className="animate-row-hover border-b border-border-subtle align-top text-[14px] text-foreground hover:bg-surface-inset last:border-b-0"
              >
                <td className="px-3 py-3 text-sm">{item.actionId}</td>
                <td className="px-3 py-3">{renderOutcomeBadge(pt, item.outcome)}</td>
                <td className="px-3 py-3 text-sm">
                  {pt('overview.meta.occurredAt', { value: formatUpdatedAt(item.occurredAt) })}
                </td>
                <td className="px-3 py-3 text-sm">
                  <div className="space-y-1">
                    {item.resourceType ? (
                      <p>{pt('overview.meta.resourceType', { value: item.resourceType })}</p>
                    ) : null}
                    {item.resourceId ? (
                      <p>{pt('overview.meta.resourceId', { value: item.resourceId })}</p>
                    ) : null}
                  </div>
                </td>
                <td className="px-3 py-3 text-sm">
                  {item.reasonCode
                    ? pt('overview.meta.reasonCode', { value: item.reasonCode })
                    : ''}
                </td>
                <td className="px-3 py-3 text-sm">
                  {item.requestId ? pt('overview.meta.requestId', { value: item.requestId }) : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <WastePanelTableBottomBar
        pt={pt}
        page={page}
        pageSize={pageSize}
        pageCount={pageCount}
        totalItems={total}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
};

const OverviewSection = ({
  title,
  items,
  children,
}: {
  readonly title: string;
  readonly items: readonly TechnicalItem[] | readonly AuditItem[];
  readonly children: React.JSX.Element;
}) =>
  items.length ? (
    <div className="space-y-3">
      <p className="text-sm font-semibold">{title}</p>
      {children}
    </div>
  ) : null;

export const WasteOverviewContent = ({
  overview,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  readonly overview: WasteManagementHistoryOverview | null;
  readonly page: number;
  readonly pageSize: WastePageSize;
  readonly onPageChange: (page: number) => void;
  readonly onPageSizeChange: (pageSize: WastePageSize) => void;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  const auditItems = overview?.audit.items ?? [];
  const technicalItems = overview?.technical.items ?? [];

  if (!auditItems.length && !technicalItems.length) {
    return (
      <StudioEmptyState>
        <div className="space-y-2 text-left">
          <p className="font-medium">{pt('overview.messages.emptyTitle')}</p>
          <p>{pt('overview.messages.emptyBody')}</p>
        </div>
      </StudioEmptyState>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <OverviewSection title={pt('overview.sections.technical')} items={technicalItems}>
          <TechnicalHistoryTable
            items={technicalItems}
            total={overview?.technical.total ?? technicalItems.length}
            page={page}
            pageSize={pageSize}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
          />
        </OverviewSection>
        <OverviewSection title={pt('overview.sections.audit')} items={auditItems}>
          <AuditHistoryTable
            items={auditItems}
            total={overview?.audit.total ?? auditItems.length}
            page={page}
            pageSize={pageSize}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
          />
        </OverviewSection>
      </div>
    </div>
  );
};
