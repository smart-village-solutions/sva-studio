import { base, ReconciliationNotice } from './editor-controls.js';
import { staticPagesPagination } from './descriptor.js';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import {
  usePluginTranslation,
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  resolveStandardContentAccessCapabilities,
  readIamStaticPageVariant,
  type HostContentListViewData,
} from '@sva/plugin-sdk';
import {
  Button,
  Select,
  Input,
  StudioEmptyState,
  StudioErrorState,
  StudioField,
  StudioListPageTemplate,
  StudioPagination,
} from '@sva/studio-ui-react';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { VariantTable, type ListSearch } from './variant-table.js';
import { type Translator, type VersionFilter } from './static-pages-api.js';

const { pageSizeOptions: pageSizes, defaultPageSize } = staticPagesPagination;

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

function useReturnFocus(ready: boolean) {
  const focusId = useLocation({
    select: (location) =>
      'staticPagesReturnFocus' in location.state
        ? location.state.staticPagesReturnFocus
        : undefined,
  });
  const tableRegion = useRef<HTMLDivElement>(null);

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

  return tableRegion;
}

type UpdateListSearch = (changes: ListSearch) => void;

function ListFilters({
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

function ListPagination({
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

function CreateStaticPageLink({ search, pt }: { search: ListSearch; pt: Translator }) {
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
  if (!canRead || !canCreate) return null;
  return (
    <Button asChild>
      <Link to="/admin/static-pages/new" search={search}>
        {pt('actions.create')}
      </Link>
    </Button>
  );
}

export const StaticPagesList = ({
  contentList,
  children,
}: {
  contentList?: HostContentListViewData;
  children?: ReactNode;
}) => {
  const pt = usePluginTranslation('static-pages');
  const { pathname, search: rawSearch } = useLocation();
  const navigate = useNavigate();
  const search = readListSearch(rawSearch);
  const { q = '', version = 'all' } = search;
  const updateSearch = (changes: ListSearch) =>
    void navigate({
      to: pathname === '/admin/content' ? '/admin/content' : base,
      search: { ...rawSearch, ...search, ...changes },
      replace: true,
    });
  const items = (contentList?.items ?? []).map((item) => {
    const variant = readIamStaticPageVariant(item.payload);
    return {
      id: item.id,
      name: variant?.name ?? item.title,
      version: variant?.version,
      latest: contentList?.isTotalFinal && variant?.latest,
      updatedAt: item.updatedAt,
      createdAt: item.createdAt,
      ownerDisplayName: item.ownerDisplayName,
    };
  });
  const page = contentList?.pagination.page ?? 1;
  const pageSize = contentList?.pagination.pageSize ?? search.pageSize ?? defaultPageSize;
  const start = (page - 1) * pageSize;
  const ready = Boolean(contentList && !contentList.isLoading && !contentList.error);
  const finalPage = contentList?.isTotalFinal
    ? Math.max(1, Math.ceil(contentList.pagination.total / pageSize))
    : undefined;
  useEffect(() => {
    if (!ready || finalPage === undefined || page <= finalPage) return;
    void navigate({
      to: pathname === '/admin/content' ? '/admin/content' : base,
      search: (previous: Record<string, unknown>) => ({
        ...previous,
        page: finalPage > 1 ? finalPage : undefined,
      }),
      replace: true,
    });
  }, [ready, page, finalPage, pathname, navigate]);
  const tableRegion = useReturnFocus(ready);
  return (
    <StudioListPageTemplate title={pt('navigation.title')} description={pt('list.description')}>
      <ReconciliationNotice pt={pt} />
      {children}
      {contentList?.error && items.length > 0 ? (
        <StudioErrorState onRetry={contentList.retry}>{contentList.error}</StudioErrorState>
      ) : null}
      <div ref={tableRegion}>
        <VariantTable
          items={items}
          search={search}
          pt={pt}
          loading={!contentList || (contentList.isLoading && !items.length)}
          toolbar={<ListFilters query={q} version={version} update={updateSearch} pt={pt} />}
          createAction={<CreateStaticPageLink search={search} pt={pt} />}
          emptyState={
            contentList?.error ? (
              <StudioErrorState onRetry={contentList.retry}>{contentList.error}</StudioErrorState>
            ) : (
              <StudioEmptyState>
                {pt(
                  !contentList?.isTotalFinal
                    ? 'list.provisionalEmpty'
                    : q || version !== 'all'
                      ? 'list.noMatches'
                      : 'empty'
                )}
              </StudioEmptyState>
            )
          }
          result={
            contentList && (ready || items.length > 0) ? (
              <ListPagination
                page={page}
                pageSize={pageSize}
                start={start}
                count={items.length}
                total={contentList.pagination.total}
                isTotalFinal={contentList.isTotalFinal}
                update={updateSearch}
                pt={pt}
              />
            ) : null
          }
        />
      </div>
    </StudioListPageTemplate>
  );
};
