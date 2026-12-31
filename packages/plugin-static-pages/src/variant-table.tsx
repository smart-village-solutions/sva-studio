import { staticPagesPagination } from './descriptor.js';
import { Link, useLocation, type HistoryState } from '@tanstack/react-router';
import { formatDateTimeInEditorTimeZone } from '@sva/plugin-sdk';
import {
  Badge,
  Button,
  Input,
  Select,
  StudioField,
  StudioPagination,
  StudioDataTable,
  StudioTableValueAction,
  type StudioColumnDef,
} from '@sva/studio-ui-react';
import type { ReactNode } from 'react';
import { detailPath } from './editor-controls.js';
import {
  versionLabel,
  type VersionFilter,
  type Translator,
  type Variant,
} from './static-pages-api.js';

export type ListSearch = {
  q?: string;
  version?: VersionFilter;
  page?: number;
  pageSize?: number;
};
type ListVariant = Omit<Variant, 'version'> & { version: string | null | undefined; latest?: boolean };

function variantReturnState(rowId: string, search?: Record<string, unknown>) {
  return (previous: HistoryState) => ({
    ...previous,
    staticPagesReturnFocus: rowId,
    contentListReturn: search ? { search, rowId } : undefined,
  });
}

function variantColumns({
  originSearch,
  search,
  pt,
}: {
  originSearch?: Record<string, unknown>;
  search: ListSearch;
  pt: Translator;
}): StudioColumnDef<ListVariant>[] {
  return [
    {
      id: 'key',
      header: pt('fields.name'),
      cell: (item) => (
        <StudioTableValueAction asChild emphasis="primary">
          <Link
            to={detailPath}
            params={{ id: item.id }}
            search={search}
            state={variantReturnState(item.id, originSearch)}
            data-static-pages-row={item.id}
          >
            {item.name}
          </Link>
        </StudioTableValueAction>
      ),
    },
    {
      id: 'version',
      header: pt('fields.version'),
      cell: (item) => (
        <div className="flex flex-wrap items-center gap-2">
          {item.version === undefined ? '–' : versionLabel(item.version, pt)}
          {item.latest ? (
            <Badge variant="secondary">{pt('variants.latest')}</Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: 'owner',
      header: pt('fields.owner'),
      cell: (item) => item.ownerDisplayName || pt('fields.ownerUnavailable'),
    },
    {
      id: 'updatedAt',
      header: pt('fields.updatedAt'),
      cell: (item) =>
        item.updatedAt ? (formatDateTimeInEditorTimeZone(item.updatedAt) ?? item.updatedAt) : '–',
    },
  ];
}

export function VariantTable({
  items,
  search,
  toolbar,
  createAction,
  result,
  loading,
  emptyState,
  pt,
}: {
  items: ListVariant[];
  search: ListSearch;
  toolbar: ReactNode;
  createAction: ReactNode;
  result: ReactNode;
  loading: boolean;
  emptyState: ReactNode;
  pt: Translator;
}) {
  const { pathname, search: rawSearch } = useLocation();
  const originSearch = pathname === '/admin/content' ? rawSearch : undefined;
  return (
    <StudioDataTable
      ariaLabel={pt('navigation.title')}
      columns={variantColumns({ search, pt, originSearch })}
      data={items}
      getRowId={(item) => item.id}
      sorting={{ mode: 'disabled' }}
      selectionMode="none"
      toolbarCenter={toolbar}
      toolbarEnd={createAction}
      footer={result}
      isLoading={loading}
      keepToolbarWhileLoading
      emptyState={emptyState}
      rowActions={(item) => (
        <Button asChild size="sm" variant="tertiary">
          <Link
            to={detailPath}
            params={{ id: item.id }}
            search={search}
            state={variantReturnState(item.id, originSearch)}
          >
            {pt('actions.open')}
          </Link>
        </Button>
      )}
      labels={{
        actionsColumn: pt('fields.actions'),
        selectionColumn: pt('fields.name'),
        loading: pt('loading'),
        selectAllRows: (label) => label,
        selectRow: ({ label }) => label,
      }}
    />
  );
}

const { pageSizeOptions: pageSizes } = staticPagesPagination;

type UpdateListSearch = (changes: ListSearch) => void;

export function ListFilters({
  query,
  version,
  update,
  pt,
}: {
  query: string;
  version: VersionFilter;
  update: UpdateListSearch;
  pt: Translator;
}) {
  return (
    <div className="flex flex-wrap gap-3">
      <StudioField id="static-pages-search" label={pt('fields.search')}>
        <Input
          id="static-pages-search"
          value={query}
          onChange={(event) =>
            update({ q: event.currentTarget.value || undefined, page: undefined })
          }
        />
      </StudioField>
      <StudioField id="static-pages-filter" label={pt('fields.filter')}>
        <Select
          id="static-pages-filter"
          value={version}
          onChange={(event) => {
            const value = event.currentTarget.value;
            update({
              version: value === 'standard' || value === 'versioned' ? value : undefined,
              page: undefined,
            });
          }}
        >
          <option value="all">{pt('variants.all')}</option>
          <option value="standard">{pt('variants.standard')}</option>
          <option value="versioned">{pt('variants.versioned')}</option>
        </Select>
      </StudioField>
    </div>
  );
}

export function ListPagination({
  page,
  pageSize,
  start,
  count,
  total,
  isTotalFinal,
  update,
  pt,
}: {
  page: number;
  pageSize: number;
  start: number;
  count: number;
  total: number;
  isTotalFinal: boolean;
  update: UpdateListSearch;
  pt: Translator;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <StudioField id="static-pages-page-size" label={pt('list.pageSize')}>
        <Select
          id="static-pages-page-size"
          value={pageSize}
          onChange={(event) =>
            update({ pageSize: Number(event.currentTarget.value), page: undefined })
          }
        >
          {pageSizes.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </Select>
      </StudioField>
      <StudioPagination
        page={page}
        hasNextPage={start + pageSize < total}
        ariaLabel={pt('list.pagination')}
        pageLabel={
          isTotalFinal
            ? pt('list.results', { from: total ? start + 1 : 0, to: start + count, total })
            : pt('list.provisionalPage', { page })
        }
        previousLabel={pt('list.previous')}
        nextLabel={pt('list.next')}
        onPageChange={(nextPage) => update({ page: nextPage })}
        className="flex-1"
      />
    </div>
  );
}
