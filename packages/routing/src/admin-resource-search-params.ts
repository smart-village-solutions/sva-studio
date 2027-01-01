import { isIamContentCategoryId } from '@sva/core';
import {
  normalizeContentListSearchParam,
  type AdminResourceDefinition,
  type AdminResourceListFilterCapability,
  type AdminResourceListPaginationCapability,
  type AdminResourceListCapabilities,
  type ContentListSearchParamDefinition,
} from '@sva/plugin-sdk';

export type AdminResourceListSortDirection = 'asc' | 'desc';

export type AdminResourceListSortState = Readonly<{
  field: string;
  direction: AdminResourceListSortDirection;
}>;

export type AdminResourceListSearchState = Readonly<{
  search?: string;
  filters: Readonly<Record<string, string>>;
  sort?: AdminResourceListSortState;
  page?: number;
  pageSize?: number;
}>;

const readSearchValue = (
  search: Readonly<Record<string, unknown>>,
  param: string
): string | undefined => {
  const value = search[param];
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return undefined;
};

const readPositiveInteger = (
  search: Readonly<Record<string, unknown>>,
  param: string
): number | undefined => {
  const value = readSearchValue(search, param);
  if (!value) {
    return undefined;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 && String(parsed) === value ? parsed : undefined;
};

const normalizeExplicitSort = (
  sorting: NonNullable<AdminResourceListCapabilities['sorting']>,
  search: Readonly<Record<string, unknown>>
): AdminResourceListSortState | undefined => {
  const rawSort = readSearchValue(search, sorting.param ?? 'sort');
  if (!rawSort) {
    return undefined;
  }
  const descending = rawSort.startsWith('-');
  const field = descending ? rawSort.slice(1) : rawSort;
  return sorting.fields.some((option) => option.id === field)
    ? { field, direction: descending ? 'desc' : 'asc' }
    : undefined;
};

const normalizeContentSortFields = (
  sorting: NonNullable<AdminResourceListCapabilities['sorting']>,
  sortBy: unknown,
  sortDirection: unknown
): AdminResourceListSortState | undefined => {
  return typeof sortBy === 'string' &&
    (sortDirection === 'asc' || sortDirection === 'desc') &&
    sorting.fields.some((option) => option.id === sortBy)
    ? { field: sortBy, direction: sortDirection }
    : undefined;
};

const normalizeSort = (
  resource: AdminResourceDefinition,
  search: Readonly<Record<string, unknown>>
): AdminResourceListSortState | undefined => {
  const sorting = resource.capabilities?.list?.sorting;
  if (!sorting) {
    return undefined;
  }
  const explicitSort = normalizeExplicitSort(sorting, search);
  if (
    resource.resourceId === 'content' ||
    resource.contentUi?.hostContentList?.dataSource === 'host-projection'
  ) {
    // The host chooses each content type's default when fetching the list.
    const normalized = search[sorting.param ?? 'sort'];
    const sortState = normalized && typeof normalized === 'object'
      ? (normalized as Partial<AdminResourceListSortState>)
      : undefined;
    return explicitSort ??
      normalizeContentSortFields(sorting, sortState?.field, sortState?.direction) ??
      normalizeContentSortFields(sorting, search.sortBy, search.sortDirection);
  }
  return explicitSort ?? { field: sorting.defaultField, direction: sorting.defaultDirection };
};

const normalizeFilter = (
  filter: AdminResourceListFilterCapability,
  search: Readonly<Record<string, unknown>>
): readonly [string, string] | undefined => {
  const param = filter.param ?? filter.id;
  const declaredValues = new Set(filter.options.map((option) => option.value));
  const value = readSearchValue(search, param);
  if (value && declaredValues.has(value)) {
    return [filter.id, value];
  }
  if (filter.defaultValue) {
    return [filter.id, filter.defaultValue];
  }
  return undefined;
};

const normalizeFilters = (
  capabilities: AdminResourceListCapabilities,
  search: Readonly<Record<string, unknown>>
): Readonly<Record<string, string>> =>
  Object.fromEntries(
    (capabilities.filters ?? [])
      .map((filter) => normalizeFilter(filter, search))
      .filter((entry): entry is readonly [string, string] => entry !== undefined)
  );

const normalizePage = (
  pagination: AdminResourceListPaginationCapability | undefined,
  search: Readonly<Record<string, unknown>>
): number | undefined => {
  if (!pagination) {
    return undefined;
  }
  return readPositiveInteger(search, pagination.pageParam ?? 'page') ?? 1;
};

const normalizePageSize = (
  pagination: AdminResourceListPaginationCapability | undefined,
  search: Readonly<Record<string, unknown>>
): number | undefined => {
  if (!pagination) {
    return undefined;
  }
  const rawPageSize = readPositiveInteger(search, pagination.pageSizeParam ?? 'pageSize');
  return rawPageSize && pagination.pageSizeOptions.includes(rawPageSize)
    ? rawPageSize
    : pagination.defaultPageSize;
};

export const normalizeAdminResourceListSearch = (
  resource: AdminResourceDefinition,
  search: Readonly<Record<string, unknown>>
): AdminResourceListSearchState => {
  const capabilities = resource.capabilities?.list;
  if (!capabilities) {
    return { filters: {} };
  }

  return {
    search: capabilities.search
      ? readSearchValue(search, capabilities.search.param ?? 'q')
      : undefined,
    filters: normalizeFilters(capabilities, search),
    sort: normalizeSort(resource, search),
    page: normalizePage(capabilities.pagination, search),
    pageSize: normalizePageSize(capabilities.pagination, search),
  };
};

/** Search params each plugin declares for its content type in the host content list. */
export type ContentListSearchParamsByType = ReadonlyMap<
  string,
  readonly ContentListSearchParamDefinition[]
>;

export const collectContentListSearchParams = (
  resources: readonly AdminResourceDefinition[]
): ContentListSearchParamsByType =>
  new Map(
    resources.flatMap((resource) => {
      const searchParams = resource.contentUi?.hostContentList?.searchParams;
      return resource.contentUi && searchParams
        ? [[resource.contentUi.contentType, searchParams] as const]
        : [];
    })
  );

const normalizeContentTypeSearchParams = (
  searchParams: readonly ContentListSearchParamDefinition[],
  search: Readonly<Record<string, unknown>>
): Readonly<Record<string, string>> =>
  Object.fromEntries(
    searchParams.flatMap((definition) => {
      const value = normalizeContentListSearchParam(definition, search[definition.param]);
      return value === undefined ? [] : [[definition.param, value]];
    })
  );

export const normalizeContentAdminResourceListSearch = (
  resource: AdminResourceDefinition,
  search: Record<string, unknown>,
  searchParamsByType: ContentListSearchParamsByType = new Map()
) => {
  const normalized = normalizeAdminResourceListSearch(resource, search);
  const contentType =
    resource.resourceId === 'content' && typeof search.type === 'string' ? search.type.trim() : '';
  const rawCategoryId = resource.resourceId === 'content' ? search.categoryId : undefined;
  const categoryId =
    typeof rawCategoryId === 'number' || typeof rawCategoryId === 'boolean'
      ? String(rawCategoryId)
      : rawCategoryId;
  return {
    ...normalized,
    ...(resource.resourceId === 'content' && search.view === 'map' ? { view: 'map' as const } : {}),
    ...(isIamContentCategoryId(categoryId) ? { categoryId } : {}),
    ...(contentType === '' ? {} : { type: contentType }),
    ...normalizeContentTypeSearchParams(searchParamsByType.get(contentType) ?? [], search),
  };
};
