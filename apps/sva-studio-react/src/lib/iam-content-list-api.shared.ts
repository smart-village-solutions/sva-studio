import type {
  ApiErrorCode,
  ApiErrorResponse,
  IamConstructionSiteListFilters,
  IamContentListQuery,
  IamJobListFilters,
  IamRuntimeSafeDetails,
} from '@sva/core';
import {
  iamContentListSortDirections,
  iamContentListSortFields,
  isIamContentCategoryId,
  isIamContentStatus,
} from '@sva/core';

import {
  isMainserverContentType,
  mainserverContentTypes,
  readMainserverListFilters,
  usesMainserverLanguageOrder,
  type MainserverContentType,
} from './mainserver-content-bindings.js';

export class InvalidContentListQueryError extends Error {
  constructor() {
    super('invalid_content_list_query');
    this.name = 'InvalidContentListQueryError';
  }
}

export const DEFAULT_MAINSERVER_VISIBLE_TYPES = mainserverContentTypes;
export const MAINSERVER_PROGRESSIVE_FETCH_PAGE_SIZE = 100;
export const MAINSERVER_PROJECTION_ITEM_LIMIT = 5_000;
export const MAINSERVER_PROJECTION_FRESHNESS_MS = 5 * 60_000;
export const isIncompleteProjectionReason = (code: string | undefined): boolean =>
  code === 'projection_limit_reached' || code === 'projection_invalid_rows';
export const EMPTY_VISIBLE_TYPE_SENTINEL = '__no_readable_content__';
export { isMainserverContentType, type MainserverContentType };

const API_ERROR_CODES = new Set<ApiErrorCode>([
  'unauthorized',
  'forbidden',
  'not_found',
  'invalid_request',
  'invalid_instance_id',
  'invalid_organization_id',
  'organization_inactive',
  'rate_limited',
  'csrf_validation_failed',
  'idempotency_key_required',
  'idempotency_key_reuse',
  'idempotency_in_progress',
  'keycloak_unavailable',
  'tenant_auth_client_secret_missing',
  'tenant_admin_client_not_configured',
  'tenant_admin_client_secret_missing',
  'encryption_not_configured',
  'database_unavailable',
  'mainserver_credentials_missing',
  'mainserver_credentials_partial',
  'mainserver_credentials_stale',
  'mainserver_credentials_unavailable',
  'last_admin_protection',
  'self_protection',
  'feature_disabled',
  'conflict',
  'legal_acceptance_required',
  'reauth_required',
  'internal_error',
]);

export const MAINSERVER_FETCH_PAGE_SIZE = 100;
const MAX_CONTENT_LIST_PAGE_SIZE = 100;

export const normalizeApiErrorCode = (value: unknown): ApiErrorCode =>
  typeof value === 'string' && API_ERROR_CODES.has(value as ApiErrorCode)
    ? (value as ApiErrorCode)
    : 'internal_error';

const projectionFailureCodes = new Set([
  'config_not_found',
  'integration_disabled',
  'invalid_config',
  'network_error',
  'graphql_error',
  'invalid_response',
  'token_request_failed',
  'acting_principal_not_allowed',
  'projection_credential_changed_during_refresh',
  'projection_refresh_superseded',
]);

export const readProjectionFailureCode = (error: unknown): string => {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  return typeof code === 'string' && projectionFailureCodes.has(code)
    ? code
    : normalizeApiErrorCode(code);
};

const readCategoryId = (url: URL): string | undefined => {
  const categoryId = url.searchParams.get('categoryId') ?? undefined;
  if (categoryId !== undefined && !isIamContentCategoryId(categoryId)) {
    throw new InvalidContentListQueryError();
  }
  return categoryId;
};

const validateListFilters = (
  url: URL,
  q: string | undefined,
  jobFilters: IamJobListFilters | undefined,
  constructionSiteFilters: IamConstructionSiteListFilters | undefined
): void => {
  if (jobFilters && (
    (q?.length ?? 0) > 500 ||
    (['employmentType', 'visible', 'temporal'] satisfies (keyof IamJobListFilters)[])
      .some((param) => Boolean(url.searchParams.get(param)?.trim()) && jobFilters[param] === undefined)
  )) {
    throw new InvalidContentListQueryError();
  }
  if (constructionSiteFilters) {
    const { dateStart, dateEnd } = constructionSiteFilters;
    const keys = ['category', 'dateStart', 'dateEnd'] satisfies (keyof IamConstructionSiteListFilters)[];
    if (
      (q?.length ?? 0) > 500 ||
      keys.some((param) => Boolean(url.searchParams.get(param)?.trim()) && constructionSiteFilters[param] === undefined) ||
      (dateStart && dateEnd && dateStart > dateEnd)
    ) {
      throw new InvalidContentListQueryError();
    }
  }
};

const readContentListSort = (url: URL, typeValue: string | undefined) => {
  const sortByValue = url.searchParams.get('sortBy')?.trim();
  const sortDirectionValue = url.searchParams.get('sortDirection')?.trim();
  if (
    (sortByValue !== undefined &&
      !(iamContentListSortFields as readonly string[]).includes(sortByValue)) ||
    (sortDirectionValue !== undefined &&
      !(iamContentListSortDirections as readonly string[]).includes(sortDirectionValue))
  ) {
    throw new InvalidContentListQueryError();
  }

  return {
    sortBy:
      (sortByValue as IamContentListQuery['sortBy']) ??
      (usesMainserverLanguageOrder(typeValue) ? undefined : 'updatedAt'),
    sortDirection:
      (sortDirectionValue as IamContentListQuery['sortDirection'] | undefined) ?? 'desc',
  };
};

const readVisibleTypeFilter = (url: URL): Pick<IamContentListQuery, 'visibleTypes'> => {
  const requestedVisibleTypes = url.searchParams
    .getAll('visibleType')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  const visibleTypes = requestedVisibleTypes.filter(
    (value) => value !== EMPTY_VISIBLE_TYPE_SENTINEL
  );
  const hasEmptyVisibleTypeSentinel = requestedVisibleTypes.includes(EMPTY_VISIBLE_TYPE_SENTINEL);

  if (visibleTypes.length > 0) return { visibleTypes };
  return hasEmptyVisibleTypeSentinel ? { visibleTypes: [EMPTY_VISIBLE_TYPE_SENTINEL] } : {};
};

export const readContentListQuery = (request: Request): IamContentListQuery => {
  const url = new URL(request.url);
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
  const pageSize = Math.min(
    MAX_CONTENT_LIST_PAGE_SIZE,
    Math.max(1, Number.parseInt(url.searchParams.get('pageSize') ?? '25', 10) || 25)
  );
  const q = url.searchParams.get('q')?.trim() || undefined;
  const typeValue = url.searchParams.get('type')?.trim();
  const { jobFilters, constructionSiteFilters, ...payloadFilters } = readMainserverListFilters(
    typeValue,
    (param) => url.searchParams.get(param)
  );
  validateListFilters(url, q, jobFilters, constructionSiteFilters);
  const categoryId = readCategoryId(url);
  const statusValue = url.searchParams.get('status')?.trim();
  return {
    page,
    pageSize,
    ...(q ? { q } : {}),
    ...(typeValue && typeValue !== 'all' ? { type: typeValue } : {}),
    ...payloadFilters,
    ...(jobFilters && Object.keys(jobFilters).length > 0 ? { jobFilters } : {}),
    ...(constructionSiteFilters && Object.keys(constructionSiteFilters).length > 0
      ? { constructionSiteFilters }
      : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(isIamContentStatus(statusValue) ? { status: statusValue } : {}),
    ...readVisibleTypeFilter(url),
    ...readContentListSort(url, typeValue),
  };
};

export const createListErrorResponse = (
  status: number,
  code: ApiErrorCode,
  message: string,
  requestId?: string,
  safeDetails?: IamRuntimeSafeDetails
): Response =>
  new Response(
    JSON.stringify({
      error: {
        code,
        message,
        ...(safeDetails ? { safeDetails } : {}),
      },
      ...(requestId ? { requestId } : {}),
    } satisfies ApiErrorResponse),
    {
      status,
      headers: { 'Content-Type': 'application/json' },
    }
  );

export const credentialRecoveryErrorCodes = new Set([
  'mainserver_credentials_missing',
  'mainserver_credentials_partial',
  'mainserver_credentials_stale',
  'mainserver_credentials_unavailable',
]);

// Only structured, server-produced safe diagnostics are persisted here, never credentials.
export const credentialRecoveryMessagePrefix = '{"credentialRecovery":';
export const readCredentialRecoveryMessage = (
  message: string | null | undefined
): import('./iam-api-content-types').ContentCredentialRecovery | undefined => {
  if (!message?.startsWith(credentialRecoveryMessagePrefix)) return undefined;
  try {
    const value = JSON.parse(message).credentialRecovery;
    if (
      !value ||
      typeof value.instanceId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(value.instanceId) ||
      typeof value.contentType !== 'string' ||
      !/^[a-z0-9.-]{1,128}$/.test(value.contentType) ||
      !['user', 'organization', 'unknown'].includes(value.source) ||
      !['checking', 'restored', 'reloaded', 'not_possible', 'failed'].includes(value.outcome) ||
      typeof value.reasonCode !== 'string' ||
      !/^[a-z_]+$/.test(value.reasonCode) ||
      typeof value.occurredAt !== 'string' ||
      !Number.isFinite(Date.parse(value.occurredAt))
    )
      return undefined;
    const requestId = (input: unknown) =>
      typeof input === 'string' && /^[a-zA-Z0-9-]{1,128}$/.test(input) ? input : undefined;
    return {
      instanceId: value.instanceId,
      contentType: value.contentType,
      source: value.source,
      outcome: value.outcome,
      reasonCode: value.reasonCode,
      occurredAt: value.occurredAt,
      ...(requestId(value.requestId) ? { requestId: requestId(value.requestId) } : {}),
      ...(requestId(value.originalRequestId)
        ? { originalRequestId: requestId(value.originalRequestId) }
        : {}),
    };
  } catch {
    return undefined;
  }
};
