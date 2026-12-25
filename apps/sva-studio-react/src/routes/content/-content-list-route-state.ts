import { isIamContentCategoryId, type IamContentListSortField } from '@sva/core';
import { readStudioContentListReturn } from '@sva/studio-ui-react';
import { useLocation, useRouterState } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import {
  readMainserverPayloadFilters,
  usesMainserverLanguageOrder,
} from '../../lib/mainserver-content-bindings';
import { studioContentTypes } from '../../lib/plugins';
import { appAdminResources } from '../../routing/admin-resources';

type StatusFilter = 'all' | 'draft' | 'in_review' | 'approved' | 'published' | 'archived';
type SortDirection = 'asc' | 'desc';
type ContentListSortState = Readonly<{
  field: string;
  direction: SortDirection;
}>;
export type RouteSearchState = Readonly<Record<string, unknown>>;
export type ContentListRouteState = Readonly<{
  type: string;
  status: StatusFilter;
  page: number;
  pageSize: number;
  languageCode?: string;
  poiId?: string;
  categoryId?: string;
  sort?: ContentListSortState;
}>;
type SortStateLike = Readonly<{
  field?: unknown;
  direction?: unknown;
}>;
const contentAdminResource = appAdminResources.find(
  (resource) => resource.resourceId === 'content'
);
const contentListCapabilities = contentAdminResource?.capabilities?.list;
export const contentPagination = contentListCapabilities?.pagination;
export const contentSorting = contentListCapabilities?.sorting;

export const useRestoreContentListRowFocus = (items: readonly { readonly id: string }[]) => {
  const { state: locationState } = useLocation();
  const rowId = readStudioContentListReturn(locationState)?.rowId;
  const returnEntry = locationState.__TSR_key;
  const lastFocusedRow = useRef<{ entry: string; link: HTMLElement } | undefined>(undefined);
  const routeSettled = useRouterState({
    select: ({ status, location, resolvedLocation }) =>
      status === 'idle' && location.href === resolvedLocation?.href,
  });

  useEffect(() => {
    if (!routeSettled || !rowId || !returnEntry) return;
    const previous = lastFocusedRow.current;
    // Access revalidation can briefly remove the focused row from the DOM.
    if (previous?.entry === returnEntry && previous.link.isConnected) return;

    // The shell focuses the main landmark when the new route commits.
    const frame = globalThis.requestAnimationFrame(() => {
      const main = document.getElementById('main-content');
      const active = document.activeElement;
      if (!main || (active !== document.body && active !== main)) return;

      const rowLink = Array.from(main.querySelectorAll<HTMLElement>('[data-content-list-row]')).find(
        (element) =>
          element.dataset.contentListRow === rowId && element.getClientRects().length > 0
      );
      if (!rowLink) return;
      rowLink.focus();
      if (document.activeElement === rowLink) {
        lastFocusedRow.current = { entry: returnEntry, link: rowLink };
      }
    });
    return () => globalThis.cancelAnimationFrame(frame);
  }, [items, returnEntry, routeSettled, rowId]);
};
const contentStatusOptions = [
  'all',
  'draft',
  'in_review',
  'approved',
  'published',
  'archived',
] as const satisfies readonly StatusFilter[];
const contentSortFields = ['title', 'createdAt', 'updatedAt', 'publishedAt'] as const;
const isStatusFilter = (value: unknown): value is StatusFilter =>
  typeof value === 'string' && contentStatusOptions.some((option) => option === value);

export const normalizeTypeFilter = (value: unknown): string => {
  if (typeof value !== 'string') {
    return 'all';
  }

  const normalizedValue = value.trim();
  if (normalizedValue.length === 0) {
    return 'all';
  }

  return normalizedValue === 'all' ||
    studioContentTypes.some((definition) => definition.contentType === normalizedValue)
    ? normalizedValue
    : 'all';
};

const asRouteSearchState = (value: unknown): RouteSearchState | undefined =>
  value && typeof value === 'object' ? (value as RouteSearchState) : undefined;

export const normalizeStatusFilter = (value: unknown): StatusFilter =>
  isStatusFilter(value) ? value : 'all';

export const normalizeLanguageFilter = (value: unknown): string | undefined =>
  typeof value === 'string' ? value.trim().toLowerCase() || undefined : undefined;

const normalizePositiveInteger = (value: unknown, fallback: number): number => {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value, 10);
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return fallback;
};

const normalizeSortState = (value: unknown): ContentListSortState | undefined => {
  const objectValue = asRouteSearchState(value) as SortStateLike | undefined;
  if (objectValue) {
    const field = typeof objectValue.field === 'string' ? objectValue.field : undefined;
    const direction = objectValue.direction;
    if (
      field &&
      contentSortFields.some((sortField) => sortField === field) &&
      (direction === 'asc' || direction === 'desc')
    ) {
      return { field, direction };
    }
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const normalized = value.startsWith('-')
      ? ({ field: value.slice(1), direction: 'desc' } as const)
      : ({ field: value, direction: 'asc' } as const);
    return contentSortFields.some((sortField) => sortField === normalized.field)
      ? normalized
      : undefined;
  }

  return undefined;
};

const resolveFallbackSortState = (): ContentListSortState | undefined =>
  contentSorting
    ? {
        field: contentSorting.defaultField,
        direction: contentSorting.defaultDirection,
      }
    : undefined;

const resolveRouteSortState = (search: RouteSearchState): ContentListSortState | undefined => {
  const sortFromExplicitParams =
    typeof search.sortBy === 'string'
      ? normalizeSortState({
          field: search.sortBy,
          direction: search.sortDirection,
        })
      : undefined;

  return (
    sortFromExplicitParams ?? normalizeSortState(search.sort) ?? normalizeSortState(search.sorting)
  );
};

export const readNormalizedRouteState = (search: RouteSearchState): ContentListRouteState => {
  const normalizedFilters = asRouteSearchState(search.filters);
  const pageSizeDefault = contentPagination?.defaultPageSize ?? 25;
  const type = normalizeTypeFilter(normalizedFilters?.type ?? search.type);

  return {
    type,
    status: normalizeStatusFilter(normalizedFilters?.status ?? search.status),
    page: normalizePositiveInteger(search.page, 1),
    pageSize: normalizePositiveInteger(search.pageSize, pageSizeDefault),
    ...readMainserverPayloadFilters(type, (param) => search[param]),
    ...(isIamContentCategoryId(search.categoryId) ? { categoryId: search.categoryId } : {}),
    sort: resolveRouteSortState(search) ?? resolveFallbackSortState(),
  };
};

export const serializeRouteState = (state: ContentListRouteState): RouteSearchState => ({
  ...(state.type !== 'all' ? { type: state.type } : {}),
  ...readMainserverPayloadFilters(state.type, (param) => state[param]),
  ...(state.categoryId ? { categoryId: state.categoryId } : {}),
  ...(state.status !== 'all' ? { status: state.status } : {}),
  ...(state.sort ? { sortBy: state.sort.field, sortDirection: state.sort.direction } : {}),
  page: state.page,
  pageSize: state.pageSize,
});

export const updateRouteState = (
  current: RouteSearchState,
  next: Partial<ContentListRouteState>
): RouteSearchState => {
  const normalized = readNormalizedRouteState(current);
  return serializeRouteState({
    ...normalized,
    ...next,
  });
};

export const resolveContentSortField = (
  routeSortField: unknown,
  contentType: string | undefined
): IamContentListSortField | undefined => {
  switch (routeSortField) {
    case 'title':
    case 'createdAt':
    case 'updatedAt':
    case 'publishedAt':
      return routeSortField;
    default:
      return routeSortField === undefined && usesMainserverLanguageOrder(contentType)
        ? undefined
        : 'updatedAt';
  }
};
