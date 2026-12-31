/** Baustellenübersicht mit gemeinsamen Studio-Tabellenbereichen und fachlichen Spalten. */
import {
  formatCalendarDate,
  formatDateTimeInEditorTimeZone,
  normalizeListSearch,
  readIamProjectedConstructionSiteFields,
  toDatetimeLocalValue,
  usePluginTranslation,
  type HostContentListViewData,
  type IamProjectedConstructionSiteFields,
  type MainserverActingPrincipalType,
} from '@sva/plugin-sdk';
import {
  Button,
  Select,
  StudioDataTable,
  useStudioTableQuery,
  StudioEmptyState,
  StudioErrorState,
  StudioField,
  StudioListPageTemplate,
  StudioLoadingState,
  StudioPagination,
  StudioTableValueAction,
  type MainserverPrincipalControlModel,
  type StudioColumnDef,
} from '@sva/studio-ui-react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { useConstructionSiteAccess } from './construction-sites.access.js';
import { listConstructionSiteCategories } from './construction-sites.api.js';
import { ListFilters, listFilters, listPrincipal } from './construction-sites.list-filters.js';
import { constructionSiteTemporalState } from './contract.js';

function useCategories(
  scope: string,
  principal: MainserverActingPrincipalType,
  enabled: boolean
) {
  const categories = useStudioTableQuery(
    ['categories', 'construction-sites', scope, principal],
    (signal) => listConstructionSiteCategories(principal, signal),
    enabled
  );
  return {
    options: categories.data ?? [],
    unavailable: categories.error != null,
  };
}
type Translator = ReturnType<typeof usePluginTranslation>;
type ConstructionSiteListRow = HostContentListViewData['items'][number] & {
  site: IamProjectedConstructionSiteFields | undefined;
};
function listColumns(
  pt: Translator,
  today: string,
  returnSearch: Readonly<Record<string, unknown>>
): StudioColumnDef<ConstructionSiteListRow>[] {
  return [
    {
      id: 'title',
      header: pt('fields.title'),
      cell: (item) => (
        <StudioTableValueAction asChild emphasis="primary">
          <Link
            to="/admin/construction-sites/$id"
            params={{ id: item.id }}
            data-content-list-row={item.id}
            state={(previous) => ({
              ...previous,
              contentListReturn: { search: returnSearch, rowId: item.id },
            })}
          >
            {item.title}
          </Link>
        </StudioTableValueAction>
      ),
    },
    {
      id: 'location',
      header: pt('fields.locations'),
      cell: (item) => item.site?.location ?? '',
    },
    {
      id: 'owner',
      header: pt('fields.owner'),
      cell: (item) => item.ownerDisplayName || pt('fields.ownerUnavailable'),
    },
    {
      id: 'start',
      header: pt('fields.dateStart'),
      cell: (item) => formatCalendarDate(item.site?.dateStart) ?? '',
    },
    {
      id: 'end',
      header: pt('fields.dateEnd'),
      cell: (item) => formatCalendarDate(item.site?.dateEnd) ?? '',
    },
    {
      id: 'state',
      header: pt('fields.state'),
      cell: ({ site }) => site ? pt(`temporal.${constructionSiteTemporalState(site, today)}`) : '',
    },
    {
      id: 'updated',
      header: pt('fields.updatedAt'),
      cell: (item) => formatDateTimeInEditorTimeZone(item.updatedAt) ?? item.updatedAt,
    },
  ];
}
function listFooter(
  result: HostContentListViewData,
  page: number,
  pageSize: number,
  navigatePage: (page: number, pageSize: number) => void,
  pt: Translator
) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <StudioField id="cs-page-size" label={pt('pagination.pageSize')}>
        <Select
          id="cs-page-size"
          value={String(pageSize)}
          onChange={(event) => navigatePage(1, Number(event.currentTarget.value))}
        >
          {[25, 50, 100].map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </Select>
      </StudioField>
      <div className="space-y-1">
        {result.isTotalFinal ? (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {pt('pagination.results', {
              start: result.items.length ? (page - 1) * pageSize + 1 : 0,
              end: result.items.length ? (page - 1) * pageSize + result.items.length : 0,
              total: result.pagination.total,
            })}
          </p>
        ) : null}
        <StudioPagination
          page={page}
          hasNextPage={page * pageSize < result.pagination.total}
          ariaLabel={pt('pagination.label')}
          pageLabel={pt('pagination.page', { page })}
          previousLabel={pt('pagination.previous')}
          nextLabel={pt('pagination.next')}
          onPageChange={(next) => navigatePage(next, pageSize)}
        />
      </div>
    </div>
  );
}
function listEmptyState(
  contentList: HostContentListViewData | undefined,
  pt: ReturnType<typeof usePluginTranslation>
) {
  if (!contentList || contentList.isLoading) {
    return <StudioLoadingState>{pt('messages.loading')}</StudioLoadingState>;
  }
  if (contentList.error) {
    return (
      <StudioErrorState onRetry={contentList.retry}>{contentList.error}</StudioErrorState>
    );
  }
  return <StudioEmptyState>{pt(contentList.isTotalFinal ? 'list.empty' : 'list.provisionalEmpty')}</StudioEmptyState>;
}

const listLabels = (pt: Translator) => ({
  selectionColumn: pt('fields.actions'),
  actionsColumn: pt('fields.actions'),
  loading: pt('messages.loading'),
  selectAllRows: (label: string) => label,
  selectRow: ({ label }: { label: string }) => label,
});

export function ConstructionSitesListPage({
  principalControl,
  contentList,
  children,
}: Readonly<{
  principalControl?: MainserverPrincipalControlModel;
  contentList?: HostContentListViewData;
  children?: ReactNode;
}>) {
  const pt = usePluginTranslation('construction-sites');
  const access = useConstructionSiteAccess();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const { page, pageSize } = normalizeListSearch(search);
  const { filters, filter } = listFilters(search, navigate, pageSize);
  const scope = JSON.stringify([
    access.session.instanceId,
    access.session.subjectId,
    access.session.organizationId,
  ]);
  const [selectedPrincipal, setPrincipal] = useState<MainserverActingPrincipalType>(
    principalControl?.value ?? 'user'
  );
  const principal =
    principalControl?.kind === 'selectable'
      ? selectedPrincipal
      : (principalControl?.value ?? 'user');
  const categories = useCategories(scope, principal, Boolean(principalControl));
  const rows = (contentList?.items ?? []).map((item) => ({
    ...item, site: readIamProjectedConstructionSiteFields(item.payload),
  }));
  const today = toDatetimeLocalValue(new Date().toISOString()).slice(0, 10);
  const navigatePage = (nextPage: number, nextPageSize: number) =>
    void navigate({
      to: '/admin/content',
      search: (current: Record<string, unknown>) => ({
        ...current,
        type: 'construction-sites.construction-site',
        page: nextPage,
        pageSize: nextPageSize,
      }),
    });
  return (
    <StudioListPageTemplate title={pt('list.title')} description={pt('list.description')}>
      {principalControl ? listPrincipal(principalControl, principal, setPrincipal, pt) : null}
      {children}
      {rows.length > 0 && contentList?.error ? (
        <StudioErrorState onRetry={contentList.retry}>
          {contentList.error}
        </StudioErrorState>
      ) : null}
      <section aria-busy={contentList?.isLoading ?? true} aria-label={pt('list.title')}>
        <StudioDataTable
          sorting={{ mode: 'disabled' }}
          ariaLabel={pt('list.title')}
          data={rows}
          getRowId={(item) => item.id}
          selectionMode="none"
          emptyState={listEmptyState(contentList, pt)}
          columns={listColumns(pt, today, search)}
          toolbarCenter={<ListFilters filters={filters} categories={categories} filter={filter} />}
          toolbarEnd={
            access.canCreate && principalControl ? (
              <Button asChild>
                <Link to="/admin/construction-sites/new">{pt('actions.create')}</Link>
              </Button>
            ) : undefined
          }
          footer={
            contentList && (rows.length > 0 || (!contentList.isLoading && !contentList.error))
              ? listFooter(contentList, page, pageSize, navigatePage, pt)
              : undefined
          }
          labels={listLabels(pt)}
        />
      </section>
    </StudioListPageTemplate>
  );
}
