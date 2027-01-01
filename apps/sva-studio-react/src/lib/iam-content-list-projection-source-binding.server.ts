import {
  loadCurrentMainserverDataProviderBinding,
  readEffectiveSvaMainserverCredentialsWithStatus,
  readMainserverScopeResolverMode,
  resolveMainserverEditorialPrincipals,
  withInstanceScopedDb,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';
import type { IamContentListItem } from '@sva/core';
import type { SvaMainserverProjectionListItem } from '@sva/sva-mainserver';
import { createSdkLogger } from '@sva/server-runtime';
import { listSvaMainserverProjection } from '@sva/sva-mainserver/server';

import {
  createListErrorResponse,
  MAINSERVER_PROJECTION_ITEM_LIMIT,
} from './iam-content-list-api.shared.js';
import type {
  ContentProjectionSyncTarget,
  MainserverProjectionRowInput,
} from './iam-content-list-projection-model.server.js';
import {
  hasNextProjectionPage,
  loadStaticPageProjection,
  mainserverProjectionPageLoaders,
  toProjectionPrincipalContext,
  type MainserverProjectionLoadedPage,
} from './iam-content-list-projection-source-loaders.server.js';
import { studioMainserverGenericTypeOwnership } from './mainserver-generic-type-registry.server.js';
import {
  loadProjectionSyncStateSchemaMode,
  loadProjectionTableSchemaMode,
  toMainserverContentType,
} from './iam-content-list-projection-repository-schema.server.js';

const contentProjectionLogger = createSdkLogger({
  component: 'iam-content-list-projection',
  level: 'info',
});

export const assertProjectionCredentialsReady = async (
  target: ContentProjectionSyncTarget,
  { editorialRead, existingContent }: { editorialRead?: true; existingContent?: true }
): Promise<'user' | 'organization'> => {
  const result = await readEffectiveSvaMainserverCredentialsWithStatus({
    instanceId: target.instanceId,
    keycloakSubject: target.keycloakSubject,
    activeOrganizationId: target.organizationId,
    actingPrincipalType: target.actingPrincipalType,
    ...(editorialRead ? { editorialRead: true } : {}),
    ...(existingContent ? { existingContent: true } : {}),
  });
  if (result.status === 'ok') {
    if (
      target.credentialFingerprint &&
      target.credentialFingerprint !== result.credentialFingerprint
    ) {
      throw Object.assign(new Error('Mainserver-Credentials sind nicht einsatzbereit.'), {
        code: 'mainserver_credentials_stale',
      });
    }
    return result.source;
  }

  const code =
    result.status === 'partial_credentials'
      ? 'mainserver_credentials_partial'
      : result.status === 'missing_credentials' ||
          result.status === 'organization_mainserver_credentials_missing'
        ? 'mainserver_credentials_missing'
        : result.status === 'acting_principal_not_allowed'
          ? 'acting_principal_not_allowed'
          : 'mainserver_credentials_unavailable';
  throw Object.assign(new Error('Mainserver-Credentials sind nicht einsatzbereit.'), { code });
};

const loadProjectionPrincipal = async (
  target: ContentProjectionSyncTarget,
  principalType: 'user' | 'organization',
  principalId: string | undefined
) => {
  if (!principalId) return undefined;

  try {
    // Ownership evidence for the account is independent of the organization's write policy.
    const credentials = await readEffectiveSvaMainserverCredentialsWithStatus({
      instanceId: target.instanceId,
      keycloakSubject: target.keycloakSubject,
      actingPrincipalType: principalType,
      ...(principalType === 'organization' ? { activeOrganizationId: principalId } : {}),
    });
    if (credentials.status !== 'ok') return undefined;

    const binding = await loadCurrentMainserverDataProviderBinding({
      instanceId: target.instanceId,
      principalType,
      principalId,
      credentialFingerprint: credentials.credentialFingerprint,
    });
    return {
      dataProviderId: binding?.dataProviderId,
      credentialFingerprint: credentials.credentialFingerprint,
    };
  } catch (error) {
    contentProjectionLogger.warn('mainserver_projection_binding_state_failed', {
      operation: 'mainserver_projection_binding_state',
      instance_id: target.instanceId,
      content_type: target.contentType,
      principal_type: principalType,
      error_code: error instanceof Error ? error.name : 'unknown_error',
    });
    return undefined;
  }
};

const enrichProjectionRowsWithBindingState = async (
  target: ContentProjectionSyncTarget,
  page: MainserverProjectionLoadedPage
): Promise<MainserverProjectionLoadedPage> => {
  const [user, organization] = await Promise.all([
    loadProjectionPrincipal(target, 'user', target.actorAccountId),
    loadProjectionPrincipal(target, 'organization', target.organizationId),
  ]);
  const ambiguous = user?.dataProviderId && user.dataProviderId === organization?.dataProviderId;
  return {
    ...page,
    rows: page.rows.map((row) => {
      const providerId = !ambiguous ? row.sourceDataProviderId : undefined;
      return {
        ...row,
        ownerUserId:
          providerId && providerId === user?.dataProviderId ? target.actorAccountId : undefined,
        ownerOrganizationId:
          providerId && providerId === organization?.dataProviderId
            ? target.organizationId
            : undefined,
        credentialFingerprint:
          row.credentialSource === 'organization'
            ? organization?.credentialFingerprint
            : user?.credentialFingerprint,
        authorizationMode: 'exact',
      };
    }),
  };
};

const resolveSlimProjectionStatus = (
  item: SvaMainserverProjectionListItem
): MainserverProjectionRowInput['status'] => {
  if (
    item.visible === false ||
    (item.contentType !== 'poi.point-of-interest' && item.active === false) ||
    item.status === 'DRAFT'
  )
    return 'draft';
  return item.status === 'ARCHIVED' ? 'archived' : 'published';
};

const optionalProjectionField = <TKey extends string, TValue>(
  key: TKey,
  value: TValue | null | undefined
): Partial<Record<TKey, TValue>> =>
  (value == null ? {} : { [key]: value }) as Partial<Record<TKey, TValue>>;

const projectionValueOrFallback = (value: string | null | undefined, fallback: string): string =>
  value ?? fallback;

const readProjectionDataProviderField = (
  item: SvaMainserverProjectionListItem,
  field: 'id' | 'name'
): string | undefined => item.dataProvider?.[field];

const mapSlimProjectionRow = (
  target: ContentProjectionSyncTarget,
  credentialSource: IamContentListItem['credentialSource'],
  item: SvaMainserverProjectionListItem
): MainserverProjectionRowInput => ({
  id: item.id,
  instanceId: target.instanceId,
  ...optionalProjectionField('organizationId', target.organizationId),
  contentType: target.contentType,
  title: item.title,
  ...optionalProjectionField('publishedAt', item.publishedAt),
  createdAt: item.createdAt,
  createdBy: projectionValueOrFallback(item.author, 'mainserver'),
  updatedAt: item.updatedAt,
  updatedBy: projectionValueOrFallback(item.author, 'mainserver'),
  authorDisplayMode: 'organization',
  author: projectionValueOrFallback(item.author, 'mainserver'),
  ...optionalProjectionField('sourceDataProviderId', readProjectionDataProviderField(item, 'id')),
  ...optionalProjectionField(
    'sourceDataProviderName',
    readProjectionDataProviderField(item, 'name')
  ),
  credentialSource,
  payload: {
    ...(item.mapPosition ? { mapPosition: item.mapPosition } : {}),
    ...(item.jobList ? { jobList: item.jobList } : {}),
    ...(item.constructionSiteList ? { constructionSiteList: item.constructionSiteList } : {}),
    ...(item.languageCode ? { languageCode: item.languageCode } : {}),
    ...(item.categoryIds?.length ? { mainserverCategoryIds: [...item.categoryIds] } : {}),
    ...(target.contentType === 'vouchers.voucher' && item.pointOfInterestId
      ? { pointOfInterestId: item.pointOfInterestId }
      : {}),
  },
  status: resolveSlimProjectionStatus(item),
  validationState: 'valid',
  historyRef: `mainserver:${target.contentType}:${item.id}`,
  sourceEntityType: target.contentType,
  sourceEntityId: item.id,
});

export const loadMainserverProjectionPage = async (
  target: ContentProjectionSyncTarget,
  pageQuery: {
    readonly page: number;
    readonly pageSize: number;
    readonly genericItemScanOffset?: number;
  }
): Promise<MainserverProjectionLoadedPage> => {
  if (!target.instanceId) {
    throw createListErrorResponse(
      400,
      'invalid_instance_id',
      'Kein Instanzkontext für diese Inhalte vorhanden.'
    );
  }
  if (target.contentType === 'static-pages.page') {
    return loadStaticPageProjection(
      target,
      await assertProjectionCredentialsReady(target, toProjectionPrincipalContext(target))
    );
  }
  const contentType = target.contentType;
  const refreshCredentialSource =
    pageQuery.page === 1
      ? await assertProjectionCredentialsReady(target, toProjectionPrincipalContext(target))
      : undefined;
  if (
    contentType !== 'tours.tour' &&
    (process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE ?? 'slim') !== 'legacy'
  ) {
    const result = await listSvaMainserverProjection({
      instanceId: target.instanceId,
      keycloakSubject: target.keycloakSubject,
      activeOrganizationId: target.organizationId,
      ...toProjectionPrincipalContext(target),
      contentType,
      genericTypeOwnership: studioMainserverGenericTypeOwnership,
      includeInvisible: true,
      ...pageQuery,
    });
    const credentialSource =
      result.credentialSource ?? target.actingPrincipalType ?? refreshCredentialSource ?? 'user';
    return enrichProjectionRowsWithBindingState(target, {
      ...(result.credentialSource || refreshCredentialSource
        ? { refreshCredentialSource: result.credentialSource ?? refreshCredentialSource }
        : {}),
      rows: result.data.map((item: SvaMainserverProjectionListItem) =>
        mapSlimProjectionRow(target, credentialSource, item)
      ),
      hasNextPage: hasNextProjectionPage(result, pageQuery),
      nextPage: (result.pagination.page ?? pageQuery.page) + 1,
      ...(result.pagination.nextGenericItemScanOffset !== undefined
        ? { nextGenericItemScanOffset: result.pagination.nextGenericItemScanOffset }
        : {}),
      skippedInvalidCount: result.skippedInvalidCount,
    });
  }
  return enrichProjectionRowsWithBindingState(target, {
    ...(refreshCredentialSource ? { refreshCredentialSource } : {}),
    ...(await mainserverProjectionPageLoaders[contentType]({
      target,
      pageQuery,
    })),
  });
};

export const buildProjectionTargets = async (
  ctx: AuthenticatedRequestContext,
  contentTypes: readonly string[],
  actorAccountId: string | undefined
): Promise<readonly ContentProjectionSyncTarget[]> => {
  const targets = contentTypes.flatMap((contentType) => {
    const mainserverContentType = toMainserverContentType(contentType);
    if (!mainserverContentType || !ctx.user.instanceId || !actorAccountId) {
      return [];
    }

    return [
      {
        instanceId: ctx.user.instanceId,
        keycloakSubject: ctx.user.id,
        actorAccountId,
        contentType: mainserverContentType,
        ...(ctx.activeOrganizationId ? { organizationId: ctx.activeOrganizationId } : {}),
      } satisfies ContentProjectionSyncTarget,
    ];
  });
  const instanceId = ctx.user.instanceId;
  if (
    !targets.length ||
    !instanceId ||
    !ctx.activeOrganizationId ||
    readMainserverScopeResolverMode() !== 'automatic'
  ) {
    return targets;
  }
  const supportsIndependentSources = await withInstanceScopedDb(
    instanceId,
    async (client) =>
      (await loadProjectionTableSchemaMode(client, instanceId)) === 'scoped' &&
      (await loadProjectionSyncStateSchemaMode(client, instanceId)) === 'scoped'
  );
  return supportsIndependentSources
    ? targets.flatMap((target) =>
        resolveMainserverEditorialPrincipals(ctx.activeOrganizationId, 'user').map(
          (actingPrincipalType) => ({
            ...target,
            actingPrincipalType,
          })
        )
      )
    : targets;
};

export function selectProjectionPage(
  type: string,
  result: MainserverProjectionLoadedPage,
  query: { page: number; pageSize: number },
  loaded: number,
  seen: Set<string>,
  priorOffset = 0
) {
  const legacy =
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE === 'legacy' && type !== 'tours.tour';
  const bounded = legacy || type === 'static-pages.page' || type === 'surveys.survey';
  const remaining = MAINSERVER_PROJECTION_ITEM_LIMIT - loaded;
  const truncated =
    bounded &&
    (result.rows.length > remaining ||
      (result.hasNextPage &&
        (result.rows.length === remaining ||
          query.page * query.pageSize >= MAINSERVER_PROJECTION_ITEM_LIMIT)));
  if (!bounded) {
    const offset = result.nextGenericItemScanOffset;
    if (offset !== undefined && offset <= priorOffset)
      throw new Error('Invalid projection continuation');
    if (result.rows.length && result.rows.every((row) => seen.has(row.sourceEntityId)))
      throw new Error('Repeated projection page');
    for (const row of result.rows) seen.add(row.sourceEntityId);
  }
  return {
    data: bounded ? result.rows.slice(0, remaining) : [...result.rows],
    truncated,
    hasNextPage: result.hasNextPage && !truncated,
    nextPage: result.nextPage,
  };
}
