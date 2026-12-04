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
  searchParams?: readonly ContentListSearchParamDefinition[];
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
const hostContentListAllowedKeys = new Set(['usePluginListView', 'searchParams'] as const);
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

const normalizeSearchParamDefinition = (
  resourceId: string,
  definition: ContentListSearchParamDefinition
): ContentListSearchParamDefinition => {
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
  if (values && (values.length === 0 || values.some((value) => value.length === 0))) {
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
  assertAllowedCapabilityKeys(
    resourceId,
    `${resourceId}.contentUi.hostContentList`,
    definition,
    hostContentListAllowedKeys
  );
  if (definition.usePluginListView && !hasListBinding) {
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
    ...(searchParams ? { searchParams } : {}),
  };
};
