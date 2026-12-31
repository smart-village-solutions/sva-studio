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
  StudioEmptyState,
  StudioErrorState,
  StudioListPageTemplate,
} from '@sva/studio-ui-react';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { ListFilters, ListPagination, VariantTable, type ListSearch } from './variant-table.js';
import type { Translator } from './static-pages-api.js';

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
        const active = document.activeElement;
        if (active && active !== document.body && active !== document.getElementById('main-content')) return;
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

function projectedVariants(contentList: HostContentListViewData | undefined) {
  return (contentList?.items ?? []).map((item) => {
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
}

function listEmptyState(contentList: HostContentListViewData | undefined, filtered: boolean, pt: Translator) {
  if (contentList?.error) {
    return <StudioErrorState onRetry={contentList.retry}>{contentList.error}</StudioErrorState>;
  }
  const message = !contentList?.isTotalFinal ? 'list.provisionalEmpty' : filtered ? 'list.noMatches' : 'empty';
  return <StudioEmptyState>{pt(message)}</StudioEmptyState>;
}

function useCorrectedListPage({
  contentList,
  ready,
  pageSize,
  page,
  pathname,
  navigate,
}: {
  contentList: HostContentListViewData | undefined;
  ready: boolean;
  pageSize: number;
  page: number;
  pathname: string;
  navigate: ReturnType<typeof useNavigate>;
}) {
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
  const items = projectedVariants(contentList);
  const page = contentList?.pagination.page ?? 1;
  const pageSize = contentList?.pagination.pageSize ?? search.pageSize ?? defaultPageSize;
  const start = (page - 1) * pageSize;
  const ready = Boolean(contentList && !contentList.isLoading && !contentList.error);
  useCorrectedListPage({ contentList, ready, pageSize, page, pathname, navigate });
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
          emptyState={listEmptyState(contentList, Boolean(q) || version !== 'all', pt)}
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
