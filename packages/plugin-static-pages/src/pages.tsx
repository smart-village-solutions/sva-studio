import { base, detailPath, ReconciliationNotice } from './editor-controls.js';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import {
  formatDateTimeInEditorTimeZone,
  usePluginTranslation,
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  resolveStandardContentAccessCapabilities,
} from '@sva/plugin-sdk';
import {
  Badge,
  Button,
  Select,
  Input,
  StudioDataTable,
  StudioEmptyState,
  StudioErrorState,
  StudioField,
  StudioListPageTemplate,
  StudioPagination,
  useStudioTableQuery,
} from '@sva/studio-ui-react';
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';

import {
  byNewestVersion,
  list,
  versionLabel,
  type Variant,
  type Translator,
  type VersionFilter,
} from './static-pages-api.js';

const pageSizes = [10, 25, 50] as const;

type ListSearch = {
  q?: string;
  version?: VersionFilter;
  page?: number;
  pageSize?: number;
};

function readListSearch(search: Record<string, unknown>): ListSearch {
  const { q, version } = search;
  const page = typeof search.page === 'number' ? search.page : Number.NaN;
  const pageSize = pageSizes.find((size) => size === search.pageSize);
  return {
    q: typeof q === 'string' && q.length ? q : undefined,
    version: version === 'standard' || version === 'versioned' ? version : undefined,
    page: Number.isSafeInteger(page) && page > 1 ? page : undefined,
    pageSize,
  };
}

function VariantTable({
  items,
  variants,
  search,
  toolbar,
  createAction,
  result,
  loading,
  emptyState,
  pt,
}: {
  items: Variant[];
  variants: Variant[];
  search: ListSearch;
  toolbar: ReactNode;
  createAction: ReactNode;
  result: ReactNode;
  loading: boolean;
  emptyState: ReactNode;
  pt: Translator;
}) {
  const latest = new Map<string, Variant>();
  for (const variant of [...variants].sort(byNewestVersion)) {
    if (!latest.has(variant.name)) latest.set(variant.name, variant);
  }
  return (
    <StudioDataTable
      ariaLabel={pt('navigation.title')}
      columns={[
        {
          id: 'key',
          header: pt('fields.name'),
          cell: (item) => (
            <Link
              className="font-medium underline underline-offset-2"
              to={detailPath}
              params={{ id: item.id }}
              search={search}
              state={(previous) => ({ ...previous, staticPagesReturnFocus: item.id })}
              data-static-pages-row={item.id}
            >
              {item.name}
            </Link>
          ),
        },
        {
          id: 'version',
          header: pt('fields.version'),
          cell: (item) => (
            <div className="flex flex-wrap items-center gap-2">
              {versionLabel(item.version, pt)}
              {latest.get(item.name)?.id === item.id ? (
                <Badge variant="secondary">{pt('variants.latest')}</Badge>
              ) : null}
            </div>
          ),
        },
        {
          id: 'updatedAt',
          header: pt('fields.updatedAt'),
          cell: (item) =>
            item.updatedAt
              ? (formatDateTimeInEditorTimeZone(item.updatedAt) ?? item.updatedAt)
              : '–',
        },
      ]}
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
            state={(previous) => ({ ...previous, staticPagesReturnFocus: item.id })}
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

export const StaticPagesList = () => {
  const pt = usePluginTranslation('static-pages');
  const access = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  const { canRead, canCreate } = resolveStandardContentAccessCapabilities(
    'static-pages',
    access,
    {}
  );
  const rawSearch = useLocation({ select: (location): Record<string, unknown> => location.search });
  const focusId = useLocation({
    select: (location) =>
      'staticPagesReturnFocus' in location.state
        ? location.state.staticPagesReturnFocus
        : undefined,
  });
  const navigate = useNavigate();
  const search = readListSearch(rawSearch);
  const { q = '', version = 'all', pageSize = 25 } = search;
  const updateSearch = (changes: ListSearch) =>
    void navigate({ to: base, search: { ...search, ...changes }, replace: true });
  const query = useStudioTableQuery(['static-pages'], list);
  const variants = query.data ?? [];
  const normalizedQuery = q.trim().toLowerCase();
  const matches = variants.filter(
    (item) =>
      item.name.toLowerCase().includes(normalizedQuery) &&
      (version === 'all' || (item.version === null) === (version === 'standard'))
  );
  const page = Math.min(search.page ?? 1, Math.max(1, Math.ceil(matches.length / pageSize)));
  const start = (page - 1) * pageSize;
  const items = matches.slice(start, start + pageSize);
  const tableRegion = useRef<HTMLDivElement>(null);
  const ready = query.state === 'ready' && !query.error;

  useEffect(() => {
    if (!ready || typeof focusId !== 'string') return;
    let frame = requestAnimationFrame(() => {
      // The responsive table measures its width before choosing a visible row.
      frame = requestAnimationFrame(() => {
        if (document.activeElement && document.activeElement !== document.body) return;
        const links = tableRegion.current?.querySelectorAll<HTMLAnchorElement>(
          'a[data-static-pages-row]'
        );
        Array.from(links ?? [])
          .find(
            (link) => link.dataset.staticPagesRow === focusId && link.getClientRects().length > 0
          )
          ?.focus();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusId, ready]);

  return (
    <StudioListPageTemplate title={pt('navigation.title')} description={pt('list.description')}>
      <ReconciliationNotice pt={pt} />
      <div ref={tableRegion}>
        <VariantTable
          items={ready ? items : []}
          variants={variants}
          search={search}
          pt={pt}
          loading={query.state === 'loading' && !query.error}
          toolbar={
            <div className="flex flex-wrap gap-3">
              <StudioField id="static-pages-search" label={pt('fields.search')}>
                <Input
                  id="static-pages-search"
                  value={q}
                  onChange={(event) =>
                    updateSearch({ q: event.currentTarget.value || undefined, page: undefined })
                  }
                />
              </StudioField>
              <StudioField id="static-pages-filter" label={pt('fields.filter')}>
                <Select
                  id="static-pages-filter"
                  value={version}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    updateSearch({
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
          }
          createAction={
            canRead && canCreate ? (
              <Button asChild>
                <Link to="/admin/static-pages/new" search={search}>
                  {pt('actions.create')}
                </Link>
              </Button>
            ) : null
          }
          emptyState={
            query.error ? (
              <StudioErrorState onRetry={() => void query.refetch()}>
                {pt('error')}
              </StudioErrorState>
            ) : (
              <StudioEmptyState>
                {pt(
                  variants.length && (normalizedQuery || version !== 'all')
                    ? 'list.noMatches'
                    : 'empty'
                )}
              </StudioEmptyState>
            )
          }
          result={
            ready ? (
              <div className="flex flex-wrap items-end justify-between gap-3">
                <StudioField id="static-pages-page-size" label={pt('list.pageSize')}>
                  <Select
                    id="static-pages-page-size"
                    value={pageSize}
                    onChange={(event) =>
                      updateSearch({ pageSize: Number(event.currentTarget.value), page: undefined })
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
                  hasNextPage={start + pageSize < matches.length}
                  ariaLabel={pt('list.pagination')}
                  pageLabel={pt('list.results', {
                    from: matches.length ? start + 1 : 0,
                    to: start + items.length,
                    total: matches.length,
                  })}
                  previousLabel={pt('list.previous')}
                  nextLabel={pt('list.next')}
                  onPageChange={(nextPage) => updateSearch({ page: nextPage })}
                  className="flex-1"
                />
              </div>
            ) : null
          }
        />
      </div>
    </StudioListPageTemplate>
  );
};
