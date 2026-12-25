import {
  formatCalendarDate,
  formatDateTimeInEditorTimeZone,
  normalizeListSearch,
  readIamProjectedJobFields,
  resolveIamJobTemporalState,
  toDatetimeLocalValue,
  usePluginTranslation,
  type HostContentListViewData,
  type IamProjectedJobFields,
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
  StudioLoadingState,
  StudioOverviewPageTemplate,
  StudioPagination,
  StudioTableValueAction,
  type MainserverPrincipalControlModel,
  type StudioColumnDef,
} from '@sva/studio-ui-react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { resolveJobPrincipal, useJobAccess } from './jobs.access.js';
import { listJobCategories } from './jobs.api.js';
import { ListFilters, listFilters } from './jobs.list-filters.js';

type JobListRow = HostContentListViewData['items'][number] & {
  job: IamProjectedJobFields | undefined;
};

function listColumns(
  pt: ReturnType<typeof usePluginTranslation>,
  today: string,
  returnSearch: Readonly<Record<string, unknown>>
): readonly StudioColumnDef<JobListRow>[] {
  return [
    {
      id: 'title',
      header: pt('fields.title'),
      cell: (item) => (
        <StudioTableValueAction asChild emphasis="primary">
          <Link
            to="/admin/jobs/$id"
            params={{ id: item.id }}
            search={item.credentialSource ? { principal: item.credentialSource } : {}}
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
      id: 'employer',
      header: pt('fields.companies'),
      cell: (item) => item.job?.employer ?? '',
    },
    {
      id: 'owner',
      header: pt('fields.owner'),
      cell: (item) => item.ownerDisplayName || pt('fields.ownerUnavailable'),
    },
    {
      id: 'employmentType',
      header: pt('fields.employmentType'),
      cell: (item) => item.job?.employmentType ?? '',
    },
    {
      id: 'visible',
      header: pt('fields.visible'),
      cell: (item) => pt((item.job?.visible ?? item.status !== 'draft') ? 'fields.visibleYes' : 'fields.visibleNo'),
    },
    {
      id: 'publicationDate',
      header: pt('fields.publicationDate'),
      cell: (item) => formatCalendarDate(item.job?.publicationDate) ?? '',
    },
    {
      id: 'end',
      header: pt('fields.dateEnd'),
      cell: (item) => formatCalendarDate(item.job?.dateEnd) ?? '',
    },
    {
      id: 'state',
      header: pt('fields.state'),
      cell: ({ job }) =>
        job ? pt(`temporal.${resolveIamJobTemporalState(job.publicationDate, job.dateEnd, today)}`) : '',
    },
    {
      id: 'updated',
      header: pt('fields.updatedAt'),
      cell: (item) => formatDateTimeInEditorTimeZone(item.updatedAt) ?? item.updatedAt,
    },
  ];
}
function ListTable({
  items,
  today,
  returnSearch,
}: Readonly<{
  items: HostContentListViewData['items'];
  today: string;
  returnSearch: Readonly<Record<string, unknown>>;
}>) {
  const pt = usePluginTranslation('jobs');
  const rows = items.map((item) => ({ ...item, job: readIamProjectedJobFields(item.payload) }));
  return (
    <StudioDataTable
      sorting={{ mode: 'disabled' }}
      ariaLabel={pt('list.title')}
      data={rows}
      getRowId={(item) => item.id}
      selectionMode="none"
      emptyState={null}
      columns={listColumns(pt, today, returnSearch)}
      labels={{
        selectionColumn: pt('fields.actions'),
        actionsColumn: pt('fields.actions'),
        loading: pt('messages.loading'),
        selectAllRows: (label) => label,
        selectRow: ({ label }) => label,
      }}
    />
  );
}
function useListCategories(scope: string, principal: MainserverActingPrincipalType, enabled: boolean) {
  const categories = useStudioTableQuery(
    ['categories', 'jobs', scope, principal],
    (signal) => listJobCategories(principal, signal),
    enabled
  );
  return {
    options: categories.data ?? [],
    unavailable: categories.error != null,
  };
}
function listPagination(
  total: number,
  page: number,
  pageSize: number,
  navigate: ReturnType<typeof useNavigate>,
  pt: ReturnType<typeof usePluginTranslation>
) {
  return (
    <>
      <StudioField id="job-pageSize" label={pt('fields.pageSize')}>
        <Select
          id="job-pageSize"
          value={String(pageSize)}
          onChange={(event) =>
            void navigate({
              to: '/admin/content',
              search: (current: Record<string, unknown>) => ({
                ...current,
                type: 'jobs.job',
                page: 1,
                pageSize: Number(event.currentTarget.value),
              }),
            })
          }
        >
          {[25, 50, 100].map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </Select>
      </StudioField>
      <StudioPagination
        page={page}
        hasNextPage={page * pageSize < total}
        ariaLabel={pt('pagination.label')}
        pageLabel={pt('pagination.page', { page })}
        previousLabel={pt('pagination.previous')}
        nextLabel={pt('pagination.next')}
        onPageChange={(next) =>
          void navigate({
            to: '/admin/content',
            search: (current: Record<string, unknown>) => ({
              ...current,
              type: 'jobs.job',
              page: next,
              pageSize,
            }),
          })
        }
      />
    </>
  );
}
export function JobsListPage({
  principalControl,
  contentList,
  children,
}: Readonly<{
  principalControl?: MainserverPrincipalControlModel;
  contentList?: HostContentListViewData;
  children?: ReactNode;
}>) {
  const pt = usePluginTranslation('jobs');
  const access = useJobAccess();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const { page, pageSize } = normalizeListSearch(search);
  const { filters, filter, setPrincipal } = listFilters(search, navigate, pageSize);
  const scope = JSON.stringify([
    access.session.instanceId,
    access.session.subjectId,
    access.session.organizationId,
  ]);
  const principal = resolveJobPrincipal(search.principal, principalControl);
  const categories = useListCategories(scope, principal, Boolean(principalControl));
  const today = toDatetimeLocalValue(new Date().toISOString()).slice(0, 10);
  return (
    <StudioOverviewPageTemplate title={pt('list.title')} description={pt('list.description')}>
      <ListFilters
        filters={filters}
        categories={categories}
        filter={filter}
        principalControl={principalControl}
        principal={principal}
        onPrincipalChange={setPrincipal}
        createAction={
          access.canCreate && principalControl ? (
            <Button asChild>
              <Link to="/admin/jobs/new" search={{ principal }}>
                {pt('actions.create')}
              </Link>
            </Button>
          ) : undefined
        }
      />
      {children}
      {contentList?.error ? (
        <StudioErrorState onRetry={contentList.retry}>
          {contentList.error}
        </StudioErrorState>
      ) : null}
      {(!contentList || (contentList.isLoading && contentList.items.length === 0)) ? (
        <StudioLoadingState>{pt('messages.loading')}</StudioLoadingState>
      ) : (contentList.items.length > 0 || !contentList.error) ? (
        <div className="space-y-4">
          {!contentList.items.length ? (
            <StudioEmptyState>{pt(contentList.isTotalFinal ? 'list.empty' : 'list.provisionalEmpty')}</StudioEmptyState>
          ) : (
            <ListTable items={contentList.items} today={today} returnSearch={search} />
          )}
          {listPagination(contentList.pagination.total, page, pageSize, navigate, pt)}
        </div>
      ) : null}
    </StudioOverviewPageTemplate>
  );
}
