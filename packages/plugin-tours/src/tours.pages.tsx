import {
  createMainserverReadHeaders,
  MainserverApiError,
  normalizeListSearch,
  readPluginLocales,
  readSessionAccessSnapshot,
  requestMainserverJson,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
  type HostContentListViewData,
} from '@sva/plugin-sdk';
import {
  Button,
  StudioDataTable,
  StudioEmptyState,
  StudioErrorState,
  StudioLoadingState,
  StudioOverviewPageTemplate,
  StudioPagination,
  useStudioTableQuery,
  type MainserverPrincipalType,
} from '@sva/studio-ui-react';
import { Link, useLocation, useNavigate, useSearch } from '@tanstack/react-router';
import { useSyncExternalStore, type ReactNode } from 'react';

import { tourDetailPath, toursCreatePath, toursPath } from './descriptor.js';

type NamedRecord = { id: string; name?: string | null };
export type TourSummary = NamedRecord & {
  active?: boolean | null;
  visible?: boolean | null;
  lengthKm?: number | null;
  updatedAt?: string | null;
  categories: readonly NamedRecord[];
  dataProvider?: NamedRecord | null;
};
type ReadError = 'forbidden' | 'notFound' | 'error';
type Translator = ReturnType<typeof usePluginTranslation>;
export const apiPath = '/api/v1/mainserver/tours';

export function useTourRead<T>(url: string, principal?: MainserverPrincipalType) {
  const access = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const result = useStudioTableQuery(
    ['tours', url, principal],
    (signal) =>
      requestMainserverJson<T, MainserverApiError>({
        url,
        init: {
          signal,
          cache: 'no-store',
          headers: principal ? createMainserverReadHeaders(principal) : undefined,
        },
        errorFactory: (code, message, denial) => new MainserverApiError(code, message, denial),
      }),
    access.isResolved && !access.hasError
  );
  const code = result.error instanceof MainserverApiError ? result.error.code : undefined;
  const error: ReadError | undefined = access.hasError
    ? 'error'
    : result.error
      ? code === 'not_found'
        ? 'notFound'
        : code === 'forbidden'
          ? 'forbidden'
          : 'error'
      : undefined;
  return { ...result, error, loading: !error && result.state === 'loading' };
}

export const summaryFields = (pt: Translator) => {
  const { locale } = readPluginLocales();
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  return [
    {
      id: 'categories',
      header: pt('categories'),
      cell: (tour: TourSummary) =>
        tour.categories
          .map(({ name }) => name)
          .filter(Boolean)
          .join(', ') || pt('unknown'),
    },
    {
      id: 'active',
      header: pt('active'),
      cell: (tour: TourSummary) => pt(tour.active == null ? 'unknown' : tour.active ? 'yes' : 'no'),
    },
    {
      id: 'visibility',
      header: pt('visibility'),
      cell: (tour: TourSummary) =>
        pt(tour.visible == null ? 'unknown' : tour.visible ? 'published' : 'unpublished'),
    },
    {
      id: 'length',
      header: pt('length'),
      cell: (tour: TourSummary) =>
        tour.lengthKm == null
          ? pt('unknown')
          : pt('distance', { length: tour.lengthKm.toLocaleString(locale) }),
    },
    {
      id: 'updated',
      header: pt('updated'),
      cell: (tour: TourSummary) => {
        const timestamp = Date.parse(tour.updatedAt ?? '');
        return Number.isFinite(timestamp) ? date.format(timestamp) : pt('unknown');
      },
    },
    {
      id: 'provider',
      header: pt('provider'),
      cell: (tour: TourSummary) => tour.dataProvider?.name || pt('unknown'),
    },
  ];
};

export function ToursListPage({
  contentList,
  children,
}: {
  contentList?: HostContentListViewData;
  children?: ReactNode;
}) {
  const pt = usePluginTranslation('tours');
  const search = useSearch({ strict: false });
  const query = normalizeListSearch(search);
  const contentRoute = useLocation({
    select: (location) => location.pathname === '/admin/content',
  });
  const navigate = useNavigate();
  const access = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const rows: readonly TourSummary[] = (contentList?.items ?? []).map((item) => {
    const payload =
      item.payload && typeof item.payload === 'object' && !Array.isArray(item.payload)
        ? (item.payload as Record<string, unknown>)
        : {};
    return {
      id: item.id,
      name: item.title,
      updatedAt: item.updatedAt,
      active: typeof payload.active === 'boolean' ? payload.active : undefined,
      visible: item.status === 'published',
      categories: Array.isArray(payload.categoryNames)
        ? payload.categoryNames.flatMap((name: unknown, index: number) =>
            typeof name === 'string' ? [{ id: String(index), name }] : []
          )
        : [],
      dataProvider: item.ownerDisplayName ? { id: '', name: item.ownerDisplayName } : undefined,
    };
  });
  const page = contentList?.pagination.page ?? query.page;
  const pageSize = contentList?.pagination.pageSize ?? query.pageSize;
  const hasNextPage = page * pageSize < (contentList?.pagination.total ?? 0);

  return (
    <StudioOverviewPageTemplate
      title={pt('title')}
      description={pt('description')}
      primaryAction={
        access.permissionActions.includes('tours.create') ? (
          <Button asChild>
            <Link to={toursCreatePath}>{pt('create')}</Link>
          </Button>
        ) : undefined
      }
    >
      {children}
      {!contentList || (contentList.isLoading && !rows.length) ? (
        <StudioLoadingState>{pt('loading')}</StudioLoadingState>
      ) : null}
      {contentList?.error ? (
        <StudioErrorState onRetry={contentList.retry}>{contentList.error}</StudioErrorState>
      ) : null}
      {contentList && !contentList.isLoading && !contentList.error && rows.length === 0 ? (
        <StudioEmptyState>
          {pt(contentList.isTotalFinal ? (page === 1 ? 'empty' : 'emptyPage') : 'provisionalEmpty')}
        </StudioEmptyState>
      ) : null}
      {rows.length > 0 ? <ToursTable rows={rows} query={query} pt={pt} /> : null}
      {contentList && (page > 1 || hasNextPage) ? (
        <StudioPagination
          page={page}
          hasNextPage={hasNextPage}
          ariaLabel={pt('pagination')}
          pageLabel={pt('page', { page })}
          previousLabel={pt('previous')}
          nextLabel={pt('next')}
          onPageChange={(nextPage) =>
            void navigate({
              to: contentRoute ? '/admin/content' : toursPath,
              search: { ...search, page: nextPage, pageSize },
            })
          }
        />
      ) : null}
    </StudioOverviewPageTemplate>
  );
}

function ToursTable({
  rows,
  query,
  pt,
}: {
  rows: readonly TourSummary[];
  query: ReturnType<typeof normalizeListSearch>;
  pt: Translator;
}) {
  return (
    <StudioDataTable
      ariaLabel={pt('title')}
      data={rows}
      columns={[
        {
          id: 'name',
          header: pt('name'),
          cell: (tour) => (
            <Link
              to={tourDetailPath}
              params={{ id: tour.id }}
              search={query}
              className="font-medium underline underline-offset-4"
            >
              {tour.name || pt('unknown')}
            </Link>
          ),
        },
        ...summaryFields(pt).filter(({ id }) => id !== 'length'),
      ]}
      getRowId={(tour) => tour.id}
      emptyState={null}
      selectionMode="none"
      sorting={{ mode: 'disabled' }}
      labels={{
        selectionColumn: pt('name'),
        actionsColumn: pt('open'),
        loading: pt('loading'),
        selectAllRows: (label) => label,
        selectRow: ({ label }) => label,
      }}
    />
  );
}
