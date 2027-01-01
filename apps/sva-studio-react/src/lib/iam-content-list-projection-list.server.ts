import type { ContentMapQuery, ContentMapResult } from './iam-api-content-types.js';
import type { IamContentListItem, IamContentListQuery } from '@sva/core';
import { withInstanceScopedDb, type AuthenticatedRequestContext } from '@sva/auth-runtime/server';

import {
  createListErrorResponse,
  EMPTY_VISIBLE_TYPE_SENTINEL,
  isIncompleteProjectionReason,
  isMainserverContentType,
  MAINSERVER_PROGRESSIVE_FETCH_PAGE_SIZE,
  MAINSERVER_PROJECTION_ITEM_LIMIT,
  normalizeApiErrorCode,
  readProjectionFailureCode,
  type MainserverContentType,
} from './iam-content-list-api.shared.js';
import {
  authorizeRequestedTypes,
  enrichProjectionItemsWithAccess,
  resolveProjectionActorAccountId,
} from './iam-content-list-projection-authorization.server.js';
import type { ContentProjectionSyncState } from './iam-content-list-projection-model.server.js';
import { loadProjectionPage } from './iam-content-list-projection-read.server.js';
import {
  computeProjectionSyncStates,
  maybeStartBackgroundProjectionRefresh,
} from './iam-content-list-projection-sync.server.js';
import { buildProjectionTargets } from './iam-content-list-projection-source-binding.server.js';
import { buildProjectionReadVisibilityRules } from './iam-content-list-visibility.js';
import { contentProjectionLogger } from './iam-content-list-projection-sync-worker.server.js';

const createEmptyProjectionListResponse = (
  query: IamContentListQuery,
  requestId?: string
): Response =>
  new Response(
    JSON.stringify({
      data: [],
      pagination: { page: query.page, pageSize: query.pageSize, total: 0 },
      ...(requestId ? { requestId } : {}),
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );

// Page progress also detects the cutoff when rows were deduplicated before persisting.
const reachedSelectionLimit = (state: ContentProjectionSyncState): boolean =>
  state.availableCount >= MAINSERVER_PROJECTION_ITEM_LIMIT ||
  state.completedPage * MAINSERVER_PROGRESSIVE_FETCH_PAGE_SIZE >= MAINSERVER_PROJECTION_ITEM_LIMIT;

const createProjectionListResponse = (input: {
  readonly query: IamContentListQuery;
  readonly items: readonly IamContentListItem[];
  readonly total: number;
  readonly requestId?: string;
  readonly syncStates: readonly ContentProjectionSyncState[];
  readonly provisional: boolean;
}): Response => {
  const isTotalFinal =
    !input.provisional &&
    input.syncStates.every((syncState) => syncState.hasSnapshot && syncState.isTotalFinal);
  const metadata =
    input.syncStates.length === 0
      ? {}
      : {
          metadata: {
            mainserverSyncStates: input.syncStates,
            hasStaleMainserverContent: input.syncStates.some((state) => state.isStale),
            hasBlockingSyncGap: input.syncStates.some(
              (state) =>
                !input.syncStates.some(
                  (candidate) =>
                    candidate.contentType === state.contentType && candidate.hasSnapshot
                )
            ),
            hasRunningMainserverSync: input.syncStates.some((state) => state.isSyncRunning),
            ...(input.syncStates.some(reachedSelectionLimit)
              ? { selectionLimit: MAINSERVER_PROJECTION_ITEM_LIMIT }
              : {}),
            availableCount: input.total,
            ...(isTotalFinal ? { totalCount: input.total } : {}),
            isTotalFinal,
          },
        };
  return new Response(
    JSON.stringify({
      data: input.items,
      pagination: { page: input.query.page, pageSize: input.query.pageSize, total: input.total },
      ...metadata,
      ...(input.requestId ? { requestId: input.requestId } : {}),
    }),
    { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
  );
};

const createUnavailableSnapshotResponse = (
  blockingSyncGap: ContentProjectionSyncState,
  instanceId: string,
  requestId?: string
): Response => {
  const syncErrorCode = readProjectionFailureCode({ code: blockingSyncGap.lastErrorCode });
  contentProjectionLogger.warn('mainserver_projection_snapshot_unavailable', {
    request_id: requestId,
    refresh_run_id: blockingSyncGap.refreshRunId,
    instance_id: instanceId,
    content_type: blockingSyncGap.contentType,
    error_code: syncErrorCode,
    snapshot_state: blockingSyncGap.snapshotState,
  });
  return createListErrorResponse(
    503,
    blockingSyncGap.lastErrorCode
      ? normalizeApiErrorCode(blockingSyncGap.lastErrorCode)
      : 'database_unavailable',
    'Für mindestens einen angefragten Mainserver-Inhaltstyp liegt noch kein synchronisierter Snapshot vor.',
    requestId,
    {
      ...(blockingSyncGap.lastErrorCode ? { sync_error_code: syncErrorCode } : {}),
      ...(blockingSyncGap.refreshRunId ? { run_id: blockingSyncGap.refreshRunId } : {}),
    }
  );
};

const resolveEffectiveTypes = (query: IamContentListQuery): readonly string[] | undefined => {
  const visibleTypes = query.visibleTypes?.filter(
    (value) => value.trim().length > 0 && value !== EMPTY_VISIBLE_TYPE_SENTINEL
  );
  if (query.type && visibleTypes !== undefined) {
    return visibleTypes.includes(query.type) ? [query.type] : [];
  }
  return query.type ? [query.type] : visibleTypes;
};

const loadProjectedContentTypes = async (instanceId: string): Promise<readonly string[]> =>
  withInstanceScopedDb(instanceId, async (client) => {
    const result = await client.query<{ content_type: string }>(
      `
SELECT DISTINCT projection.content_type
FROM iam.content_list_projection AS projection
WHERE projection.instance_id = $1
ORDER BY projection.content_type ASC;
      `,
      [instanceId]
    );
    return result.rows
      .map((row) => row.content_type.trim())
      .filter((contentType) => contentType.length > 0);
  });

const findBlockingSnapshot = (
  contentType: string | undefined,
  unavailableTypes: ReadonlySet<MainserverContentType>,
  syncStates: readonly ContentProjectionSyncState[]
): ContentProjectionSyncState | undefined => {
  if (!contentType || !isMainserverContentType(contentType) || !unavailableTypes.has(contentType)) {
    return undefined;
  }
  const typeStates = syncStates.filter((state) => state.contentType === contentType);
  if (
    typeStates.some(
      (state) => state.isSyncRunning || isIncompleteProjectionReason(state.lastErrorCode)
    )
  ) {
    return undefined;
  }
  return typeStates.find((state) => state.lastErrorCode) ?? typeStates[0];
};

export const listProjectedContents = async (
  ctx: AuthenticatedRequestContext,
  query: IamContentListQuery,
  selection?: 'all',
  mapQuery?: ContentMapQuery
): Promise<Response> => {
  const { getWorkspaceContext } = await import('@sva/server-runtime');
  const { requestId } = getWorkspaceContext();
  const instanceId = ctx.user.instanceId;
  if (!instanceId) {
    return createListErrorResponse(
      400,
      'invalid_instance_id',
      'Kein Instanzkontext für diese Inhalte vorhanden.',
      requestId
    );
  }

  const requestedTypes = resolveEffectiveTypes(query);
  if (requestedTypes?.length === 0 && mapQuery)
    return Response.json(
      { total: 0, counts: {}, groups: [], matching: 0 },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  if (requestedTypes?.length === 0) return createEmptyProjectionListResponse(query, requestId);
  const effectiveTypes = requestedTypes ?? (await loadProjectedContentTypes(instanceId));

  const typeAuthorization = await authorizeRequestedTypes(ctx, effectiveTypes);
  if (typeAuthorization instanceof Response) return typeAuthorization;

  if (
    selection &&
    !typeAuthorization.permissions.some(
      (permission) => permission.action === 'content.transferOwnership'
    )
  ) {
    return createListErrorResponse(403, 'forbidden', 'Keine Berechtigung zur Inhaberübertragung.');
  }
  const mainserverTypes = typeAuthorization.allowedTypes.filter(isMainserverContentType);
  const initialVisibilityRules = buildProjectionReadVisibilityRules(
    typeAuthorization.allowedTypes,
    typeAuthorization.permissions
  );
  const actorAccountResult = await resolveProjectionActorAccountId({
    ctx,
    instanceId,
    mainserverTypes,
    visibilityRules: initialVisibilityRules,
    permissions: typeAuthorization.permissions,
  });
  if (actorAccountResult instanceof Response) return actorAccountResult;

  const projectionTargets = await buildProjectionTargets(ctx, mainserverTypes, actorAccountResult);
  const syncStates = await computeProjectionSyncStates(projectionTargets);
  await maybeStartBackgroundProjectionRefresh(projectionTargets, syncStates);
  const sourceSyncStates =
    projectionTargets.length > 0
      ? await computeProjectionSyncStates(projectionTargets)
      : syncStates;

  // Keep the authorized snapshot created before the source split during the first refresh.
  const legacyTargets = projectionTargets.flatMap(({ actingPrincipalType, ...target }) =>
    actingPrincipalType === 'user' &&
    !sourceSyncStates.some((state) => state.contentType === target.contentType && state.hasSnapshot)
      ? [target]
      : []
  );
  const fallbackStates = (await computeProjectionSyncStates(legacyTargets))
    .filter((state) => state.hasSnapshot)
    .map((state) => ({ ...state, isStale: true, isTotalFinal: false }));
  const responseSyncStates = [...sourceSyncStates, ...fallbackStates];
  const readyTypes = new Set(
    responseSyncStates.filter((state) => state.hasSnapshot).map((state) => state.contentType)
  );
  const unavailableMainserverTypes = new Set<MainserverContentType>(
    sourceSyncStates.map((state) => state.contentType).filter((type) => !readyTypes.has(type))
  );
  const blocking = findBlockingSnapshot(query.type, unavailableMainserverTypes, sourceSyncStates);
  if (blocking) return createUnavailableSnapshotResponse(blocking, instanceId, requestId);
  const loadableAllowedTypes = typeAuthorization.allowedTypes.filter(
    (contentType) =>
      !isMainserverContentType(contentType) || !unavailableMainserverTypes.has(contentType)
  );
  const visibilityRules = buildProjectionReadVisibilityRules(
    loadableAllowedTypes,
    typeAuthorization.permissions,
    {
      instanceId,
      actorAccountId: actorAccountResult,
      activeOrganizationId: ctx.activeOrganizationId,
    }
  );
  const selectionError = selection && validateSelection(responseSyncStates, requestId);
  if (selectionError) return selectionError;
  const fullyScopedTypes = new Set(
    projectionTargets
      .filter(
        (target) =>
          target.actingPrincipalType &&
          sourceSyncStates
            .filter((state) => state.contentType === target.contentType)
            .every((state) => state.hasSnapshot && state.isTotalFinal)
      )
      .map((target) => target.contentType)
  );
  const { items, total, provisional, map } = await loadProjectionPage(
    instanceId,
    query,
    visibilityRules,
    actorAccountResult,
    ctx.activeOrganizationId,
    selection,
    fullyScopedTypes,
    mapQuery
  );
  if (map) return mapResponse(map, provisional, responseSyncStates);
  if (selection && provisional) {
    return createListErrorResponse(409, 'conflict', 'Die Inhaltsliste ist noch nicht vollständig.');
  }
  if (selection) {
    return Response.json(
      {
        data: items.map(({ id, contentType, title, historyRef, credentialSource }) => ({
          id,
          contentType,
          title,
          historyRef,
          credentialSource,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return createProjectionListResponse({
    query,
    items: enrichProjectionItemsWithAccess(
      instanceId,
      ctx.activeOrganizationId,
      items,
      typeAuthorization.permissions,
      actorAccountResult
    ),
    total,
    syncStates: responseSyncStates,
    provisional,
    requestId,
  });
};

function mapResponse(
  map: ContentMapResult,
  provisional: boolean,
  responseSyncStates: readonly ContentProjectionSyncState[]
) {
  return Response.json(
    {
      ...map,
      incomplete:
        provisional ||
        responseSyncStates.some(
          (state) => !state.hasSnapshot || !state.isTotalFinal || state.isStale
        ),
      syncing: responseSyncStates.some((state) => state.isSyncRunning),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

function validateSelection(
  responseSyncStates: readonly ContentProjectionSyncState[],
  requestId?: string
) {
  if (responseSyncStates.some(reachedSelectionLimit)) {
    return createListErrorResponse(
      409,
      'conflict',
      'Die Obergrenze der Inhaltsliste ist erreicht. Eine Gesamtauswahl ist nicht verfügbar.',
      requestId
    );
  }
  if (responseSyncStates.some((state) => !state.hasSnapshot || !state.isTotalFinal)) {
    return createListErrorResponse(409, 'conflict', 'Die Inhaltsliste ist noch nicht vollständig.');
  }
}
