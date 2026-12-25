import type { ApiPagination, IamContentListItem } from '@sva/core';

import {
  assertAllowedCapabilityKeys,
  assertUniqueValues,
  normalizeSearchParamName,
} from './admin-resource-validation-shared.js';

/**
 * `text` keeps trimmed, non-empty text. `lowercase` also lowercases it. `numeric-id` keeps
 * digits only.
 */
export type ContentListSearchParamFormat = 'text' | 'lowercase' | 'numeric-id';

/** A search param the host content list keeps while one content type is selected. */
export type ContentListSearchParamDefinition = Readonly<{
  param: string;
  /** Defaults to `text`. */
  format?: ContentListSearchParamFormat;
  /** Keeps the value only if it is one of these. */
  values?: readonly string[];
}>;

/** How a content type's plugin takes part in the host content list (`/admin/content?type=…`). */
export type AdminResourceHostContentListDefinition = Readonly<{
  /** Show the plugin's own list view (`contentUi.bindings.list`) instead of the host list. */
  usePluginListView?: boolean;
  /** Supply the Studio content projection to the plugin's list view. */
  dataSource?: 'host-projection';
  searchParams?: readonly ContentListSearchParamDefinition[];
}>;

/** Snapshot and controls supplied by Studio to a plugin-rendered content list. */
export type HostContentListViewData = Readonly<{
  items: readonly IamContentListItem[];
  pagination: ApiPagination;
  isLoading: boolean;
  isTotalFinal: boolean;
  error?: string;
  retry: () => void;
}>;

const contentListSearchParamFormats: ReadonlySet<string> = new Set<ContentListSearchParamFormat>([
  'text',
  'lowercase',
  'numeric-id',
]);
/** Params the host content list sets or reads itself. */
const reservedContentListSearchParams: ReadonlySet<string> = new Set([
  'type',
  'q',
  'search',
  'filters',
  'status',
  'sort',
  'sortBy',
  'sortDirection',
  'sorting',
  'page',
  'pageSize',
  'categoryId',
]);
const hostContentListAllowedKeys = new Set(['usePluginListView', 'dataSource', 'searchParams'] as const);
const searchParamAllowedKeys = new Set(['param', 'format', 'values'] as const);

/** Returns the normalized value, or `undefined` if the raw value does not fit the definition. */
export const normalizeContentListSearchParam = (
  definition: ContentListSearchParamDefinition,
  value: unknown
): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  const normalized = definition.format === 'lowercase' ? trimmed.toLowerCase() : trimmed;
  if (normalized.length === 0) return undefined;
  if (definition.format === 'numeric-id' && !/^\d+$/.test(normalized)) return undefined;
  if (definition.values && !definition.values.includes(normalized)) return undefined;
  return normalized;
};

const isPlainObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStringArray = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');

/** Rejects declarations whose shape does not match the type, e.g. from untyped plugin code. */
const assertDeclarationShape = (resourceId: string, condition: boolean): void => {
  if (!condition) throw new Error(`invalid_host_content_list_declaration:${resourceId}`);
};

const normalizeSearchParamDefinition = (
  resourceId: string,
  definition: ContentListSearchParamDefinition
): ContentListSearchParamDefinition => {
  assertDeclarationShape(
    resourceId,
    isPlainObject(definition) &&
      typeof definition.param === 'string' &&
      (definition.values === undefined || isStringArray(definition.values))
  );
  assertAllowedCapabilityKeys(
    resourceId,
    `${resourceId}.contentUi.hostContentList.searchParams`,
    definition,
    searchParamAllowedKeys
  );
  const param = normalizeSearchParamName(resourceId, 'contentUi.hostContentList', definition.param);
  if (reservedContentListSearchParams.has(param)) {
    throw new Error(`reserved_content_list_search_param:${resourceId}:${param}`);
  }
  if (definition.format !== undefined && !contentListSearchParamFormats.has(definition.format)) {
    throw new Error(`invalid_content_list_search_param_format:${resourceId}:${param}`);
  }
  // Values are compared after normalization, so a `lowercase` param declares lowercase values.
  const values = definition.values?.map((value) =>
    definition.format === 'lowercase' ? value.trim().toLowerCase() : value.trim()
  );
  if (
    values &&
    (values.length === 0 ||
      new Set(values).size !== values.length ||
      values.some(
        (value) =>
          value.length === 0 || (definition.format === 'numeric-id' && !/^\d+$/.test(value))
      ))
  ) {
    throw new Error(`invalid_content_list_search_param_values:${resourceId}:${param}`);
  }
  return {
    param,
    ...(definition.format !== undefined ? { format: definition.format } : {}),
    ...(values ? { values } : {}),
  };
};

export const normalizeHostContentListDefinition = (
  resourceId: string,
  definition: AdminResourceHostContentListDefinition | undefined,
  hasListBinding: boolean
): AdminResourceHostContentListDefinition | undefined => {
  if (!definition) return undefined;
  assertDeclarationShape(
    resourceId,
    isPlainObject(definition) &&
      (definition.usePluginListView === undefined ||
        typeof definition.usePluginListView === 'boolean') &&
      (definition.dataSource === undefined || definition.dataSource === 'host-projection') &&
      (definition.searchParams === undefined || Array.isArray(definition.searchParams))
  );
  assertAllowedCapabilityKeys(
    resourceId,
    `${resourceId}.contentUi.hostContentList`,
    definition,
    hostContentListAllowedKeys
  );
  if ((definition.usePluginListView && !hasListBinding) ||
      (definition.dataSource && !definition.usePluginListView)) {
    throw new Error(`invalid_host_content_list_view:${resourceId}`);
  }
  const searchParams = definition.searchParams?.map((entry) =>
    normalizeSearchParamDefinition(resourceId, entry)
  );
  assertUniqueValues(
    resourceId,
    'duplicate_content_list_search_param',
    (searchParams ?? []).map((entry) => entry.param)
  );
  return {
    ...(definition.usePluginListView ? { usePluginListView: true } : {}),
    ...(definition.dataSource ? { dataSource: definition.dataSource } : {}),
    ...(searchParams ? { searchParams } : {}),
  };
};
