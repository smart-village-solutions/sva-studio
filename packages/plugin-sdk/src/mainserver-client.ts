import { attachMainserverErrorMetadata } from './mainserver-error-metadata.js';
import {
  createMainserverMutationHeaders,
  createMainserverReadHeaders,
  CONTENT_MEDIA_SAVE_OPERATION_ID_HEADER,
  MainserverApiError,
  requestMainserverJson,
  type MainserverErrorFactory,
  type MainserverActingPrincipalType,
} from './mainserver-request.js';
import {
  createMainserverContextBindingStore,
  invalidateBindingOnStaleContext,
} from './mainserver-context-binding.js';
import type { MainserverDataDeviation, MainserverDetailResult } from './mainserver-detail.js';
export type MainserverListQuery = Readonly<{
  page: number;
  pageSize: number;
}>;
export type MainserverMutationOptions = Readonly<{
  operationId?: string;
  idempotencyKey?: string;
  contentMediaSaveOperationId?: string;
}>;
const addContentMediaSaveOperationHeader = (
  headers: Headers,
  mutationOptions?: MainserverMutationOptions
): Headers => {
  if (mutationOptions?.idempotencyKey)
    headers.set('Idempotency-Key', mutationOptions.idempotencyKey);
  if (mutationOptions?.contentMediaSaveOperationId) {
    headers.set(
      CONTENT_MEDIA_SAVE_OPERATION_ID_HEADER,
      mutationOptions.contentMediaSaveOperationId
    );
  }
  return headers;
};
export {
  createMainserverJsonRequestHeaders,
  createMainserverMutationHeaders,
  createMainserverReadHeaders,
  CONTENT_MEDIA_SAVE_OPERATION_ID_HEADER,
  MainserverApiError,
  requestMainserverJson,
  type MainserverErrorFactory,
  type MainserverActingPrincipalType,
} from './mainserver-request.js';
export type { MainserverResponseMeta } from './mainserver-request.js';
type MainserverItemClientOptions<TItem, TMutationInput, TError extends Error> = Readonly<{
  basePath: string;
  errorFactory: MainserverErrorFactory<TError>;
  fetch?: typeof fetch;
  mapItem?: (item: TItem) => TItem;
  createBody?: (input: TMutationInput) => unknown;
  updateBody?: (input: TMutationInput) => unknown;
  createHeaders?: () => HeadersInit;
  updateHeaders?: () => HeadersInit;
}>;
export type MainserverCrudClientOptions<
  TItem,
  TMutationInput,
  TListResponse extends { readonly data: readonly TItem[] },
  TListResult,
  TError extends Error,
> = MainserverItemClientOptions<TItem, TMutationInput, TError> & Readonly<{
  mapListResponse: (response: TListResponse, mapItem: (item: TItem) => TItem) => TListResult;
}>;
type ApiItemResponse<T> = Readonly<{
  data: T;
  meta?: Readonly<{
    access?: Readonly<Record<string, boolean>>;
    deviations?: readonly MainserverDataDeviation[];
  }>;
}>;
export const buildMainserverListUrl = (basePath: string, query: MainserverListQuery): string =>
  `${basePath}?page=${encodeURIComponent(String(query.page))}&pageSize=${encodeURIComponent(String(query.pageSize))}`;
const createMainserverItemLoader = <TItem, TError extends Error>(input: {
  readonly basePath: string;
  readonly fetch?: typeof fetch;
  readonly errorFactory: MainserverErrorFactory<TError>;
  readonly mapItem: (item: TItem) => TItem;
  readonly contextBindingStore: ReturnType<typeof createMainserverContextBindingStore>;
}) => {
  const loadDetail = async (
    contentId: string,
    actingPrincipalType?: MainserverActingPrincipalType
  ): Promise<MainserverDetailResult<TItem>> => {
    const response = await requestMainserverJson<ApiItemResponse<TItem>, TError>({
      url: `${input.basePath}/${encodeURIComponent(contentId)}`,
      fetch: input.fetch,
      errorFactory: input.errorFactory,
      ...(actingPrincipalType
        ? { init: { headers: createMainserverReadHeaders(actingPrincipalType) } }
        : {}),
      onResponse: input.contextBindingStore.capture(contentId),
    });
    return {
      data: input.mapItem(response.data),
      deviations: response.meta?.deviations ?? [],
      access: response.meta?.access ?? {},
    };
  };
  return {
    loadDetail,
    loadItem: async (
      contentId: string,
      actingPrincipalType?: MainserverActingPrincipalType
    ): Promise<TItem> => (await loadDetail(contentId, actingPrincipalType)).data,
  };
};

const createEnsureMainserverContextBinding =
  <TItem, TError extends Error>(input: {
    readonly contextBindingStore: ReturnType<typeof createMainserverContextBindingStore>;
    readonly loadItem: (
      contentId: string,
      actingPrincipalType?: MainserverActingPrincipalType
    ) => Promise<TItem>;
    readonly errorFactory: MainserverErrorFactory<TError>;
  }) =>
  async (contentId: string, actingPrincipalType: MainserverActingPrincipalType): Promise<void> => {
    if (!input.contextBindingStore.has(contentId))
      await input.loadItem(contentId, actingPrincipalType);
    if (!input.contextBindingStore.has(contentId)) {
      throw input.errorFactory(
        'mainserver_context_binding_missing',
        'mainserver_context_binding_missing'
      );
    }
  };

const createMainserverUpdateMutation =
  <TItem, TMutationInput, TError extends Error>(input: {
    readonly options: Pick<
      MainserverCrudClientOptions<TItem, TMutationInput, never, never, TError>,
      'basePath' | 'fetch' | 'errorFactory' | 'updateBody' | 'updateHeaders'
    >;
    readonly mapItem: (item: TItem) => TItem;
    readonly contextBindingStore: ReturnType<typeof createMainserverContextBindingStore>;
    readonly ensureContextBinding: (
      id: string,
      principal: MainserverActingPrincipalType
    ) => Promise<void>;
  }) =>
  async (
    contentId: string,
    mutationInput: TMutationInput,
    actingPrincipalType: MainserverActingPrincipalType,
    mutationOptions?: MainserverMutationOptions
  ): Promise<TItem> => {
    try {
      await input.ensureContextBinding(contentId, actingPrincipalType);
    } catch (cause) {
      const error =
        cause instanceof Error
          ? cause
          : input.options.errorFactory(
              'mainserver_context_preflight_failed',
              'mainserver_context_preflight_failed'
            );
      attachMainserverErrorMetadata({ error, mutationOutcome: 'not_applied' });
      throw error;
    }
    try {
      const response = await requestMainserverJson<ApiItemResponse<TItem>, TError>({
        url: `${input.options.basePath}/${encodeURIComponent(contentId)}`,
        fetch: input.options.fetch,
        errorFactory: input.options.errorFactory,
        init: {
          method: 'PATCH',
          headers: addContentMediaSaveOperationHeader(
            input.contextBindingStore.mutationHeaders(
              contentId,
              actingPrincipalType,
              input.options.updateHeaders?.(),
              mutationOptions?.operationId
            ),
            mutationOptions
          ),
          body: JSON.stringify(
            input.options.updateBody ? input.options.updateBody(mutationInput) : mutationInput
          ),
        },
      });
      return input.mapItem(response.data);
    } catch (error) {
      return invalidateBindingOnStaleContext(
        error as TError,
        contentId,
        input.contextBindingStore.invalidate
      );
    }
  };

const createMainserverCrudMutations = <TItem, TMutationInput, TError extends Error>(input: {
  readonly options: MainserverItemClientOptions<TItem, TMutationInput, TError>;
  readonly mapItem: (item: TItem) => TItem;
  readonly contextBindingStore: ReturnType<typeof createMainserverContextBindingStore>;
  readonly ensureContextBinding: (
    contentId: string,
    actingPrincipalType: MainserverActingPrincipalType
  ) => Promise<void>;
}) => ({
  create: async (
    mutationInput: TMutationInput,
    actingPrincipalType: MainserverActingPrincipalType,
    mutationOptions?: MainserverMutationOptions
  ): Promise<TItem> => {
    const response = await requestMainserverJson<ApiItemResponse<TItem>, TError>({
      url: input.options.basePath,
      fetch: input.options.fetch,
      errorFactory: input.options.errorFactory,
      init: {
        method: 'POST',
        headers: addContentMediaSaveOperationHeader(
          createMainserverMutationHeaders(
            actingPrincipalType,
            input.options.createHeaders?.(),
            mutationOptions?.operationId
          ),
          mutationOptions
        ),
        body: JSON.stringify(
          input.options.createBody ? input.options.createBody(mutationInput) : mutationInput
        ),
      },
    });
    return input.mapItem(response.data);
  },
  update: createMainserverUpdateMutation(input),
  remove: async (
    contentId: string,
    actingPrincipalType: MainserverActingPrincipalType
  ): Promise<void> => {
    await input.ensureContextBinding(contentId, actingPrincipalType);
    try {
      const response = await requestMainserverJson<
        ApiItemResponse<{ readonly id: string; readonly reconciliationRequired?: boolean } | null>,
        TError
      >({
        url: `${input.options.basePath}/${encodeURIComponent(contentId)}`,
        fetch: input.options.fetch,
        errorFactory: input.options.errorFactory,
        init: {
          method: 'DELETE',
          headers: input.contextBindingStore.mutationHeaders(contentId, actingPrincipalType),
        },
      });
      if (response.data?.reconciliationRequired)
        throw input.options.errorFactory('reconciliation_required', 'reconciliation_required');
    } catch (error) {
      return invalidateBindingOnStaleContext(
        error as TError,
        contentId,
        input.contextBindingStore.invalidate
      );
    }
  },
});

const mapUnchangedItem = <TItem>(item: TItem): TItem => item;

export const createMainserverItemClient = <
  TItem,
  TMutationInput,
  TError extends Error = MainserverApiError,
>(
  options: MainserverItemClientOptions<TItem, TMutationInput, TError>
) => {
  const mapItem = options.mapItem ?? mapUnchangedItem;
  const contextBindingStore = createMainserverContextBindingStore();
  const { loadDetail, loadItem } = createMainserverItemLoader({
    basePath: options.basePath,
    fetch: options.fetch,
    errorFactory: options.errorFactory,
    mapItem,
    contextBindingStore,
  });
  const ensureContextBinding = createEnsureMainserverContextBinding({
    contextBindingStore,
    loadItem,
    errorFactory: options.errorFactory,
  });

  return {
    get: loadItem,
    getDetail: loadDetail,
    ...createMainserverCrudMutations({
      options,
      mapItem,
      contextBindingStore,
      ensureContextBinding,
    }),
    ensureMutationContext: ensureContextBinding,
    mutationHeaders: contextBindingStore.mutationHeaders,
  };
};

export const createMainserverCrudClient = <
  TItem,
  TMutationInput,
  TListResponse extends { readonly data: readonly TItem[] },
  TListResult,
  TError extends Error = MainserverApiError,
>(options: MainserverCrudClientOptions<TItem, TMutationInput, TListResponse, TListResult, TError>) => ({
  ...createMainserverItemClient(options),
  list: async (query: MainserverListQuery, signal?: AbortSignal): Promise<TListResult> => {
    const response = await requestMainserverJson<TListResponse, TError>({
      url: buildMainserverListUrl(options.basePath, query),
      ...(signal ? { init: { signal } } : {}),
      fetch: options.fetch,
      errorFactory: options.errorFactory,
    });
    return options.mapListResponse(response, options.mapItem ?? mapUnchangedItem);
  },
});
