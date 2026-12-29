import {
  loadMainserverMutationJournal,
  markMediaContentSaveFromMainserverMutation,
} from '@sva/auth-runtime/server';
import { CONTENT_MEDIA_SAVE_OPERATION_ID_HEADER } from '@sva/plugin-sdk';
import type { MainserverMutationFollowUpContext } from '@sva/sva-mainserver/server';

import { refreshProjectedContentsForMainserverMutation } from './iam-content-list-projection.server.js';
import {
  resolveMainserverContentTypeBySegment,
  type MainserverCollectionContentType,
} from './mainserver-content-bindings.js';

type MainserverProjectionMutationOperation = 'create' | 'update' | 'delete';

const shouldRefreshProjectionForRequest = (request: Request, response: Response): boolean =>
  response.ok &&
  !new URL(request.url).pathname.endsWith('/vouchers/prepare') &&
  request.headers.get('x-sva-voucher-reset-mode') !== 'prepare' &&
  request.method !== 'GET' &&
  request.method !== 'HEAD' &&
  request.method !== 'OPTIONS';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

const parseMutationOperation = (request: Request): MainserverProjectionMutationOperation | null =>
  new URL(request.url).pathname.endsWith('/vouchers/reconcile')
    ? null
    : new URL(request.url).pathname.endsWith('/visibility')
      ? 'update'
      : new URL(request.url).pathname.includes('/mainserver/content-ownership/') &&
          new URL(request.url).pathname.endsWith('/transfer') &&
          request.method === 'POST'
        ? 'update'
        : request.method === 'POST'
          ? 'create'
          : request.method === 'PUT' || request.method === 'PATCH'
            ? 'update'
            : request.method === 'DELETE'
              ? 'delete'
              : null;

const parseEntityIdFromRequestPath = (request: Request): string | undefined => {
  const segments = new URL(request.url).pathname.split('/').filter((segment) => segment.length > 0);
  const mainserverIndex = segments.findIndex((segment) => segment === 'mainserver');
  if (mainserverIndex < 0) {
    return undefined;
  }

  const collectionSegment = segments[mainserverIndex + 1];
  if (collectionSegment === 'content-ownership') {
    const entityIdSegment = segments[mainserverIndex + 3];
    return entityIdSegment && entityIdSegment.length > 0 ? entityIdSegment : undefined;
  }
  if (!collectionSegment || !resolveMainserverContentTypeBySegment(collectionSegment)) {
    return undefined;
  }

  const entityIdSegment = segments[mainserverIndex + 2];
  if (
    collectionSegment === 'vouchers' &&
    ['prepare', 'commit', 'reconcile'].includes(entityIdSegment ?? '')
  )
    return undefined;
  return entityIdSegment && entityIdSegment.length > 0 ? entityIdSegment : undefined;
};

type MutationResponseBody = {
  meta?: { operation?: string; affectedPoiId?: string };
  data?: { id?: unknown; voucherIdChanges?: readonly unknown[] };
  id?: unknown;
};

const parseEntityIdFromResponse = (
  response: Response,
  body: MutationResponseBody | null
): string | undefined => {
  const location = response.headers.get('location');
  if (location) {
    const locationSegments = new URL(location, 'https://studio.invalid').pathname
      .split('/')
      .filter(Boolean);
    const locationId = locationSegments.at(-1);
    if (locationId) return decodeURIComponent(locationId);
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    return undefined;
  }

  const id = body?.data?.id ?? body?.id;
  return typeof id === 'string' && id.length > 0 ? id : undefined;
};

const isProjectionMutationPath = (request: Request): boolean => {
  const pathname = new URL(request.url).pathname;
  if (!pathname.startsWith('/api/v1/mainserver/')) return false;
  const collection = pathname.split('/')[4];
  return Boolean(
    collection &&
    (resolveMainserverContentTypeBySegment(collection) || collection === 'content-ownership')
  );
};

const resolveMutationOperation = (request: Request, body: MutationResponseBody | null) => {
  const operation = body?.meta?.operation;
  return operation === 'update' || operation === 'create'
    ? operation
    : parseMutationOperation(request);
};

const resolveEntityId = (request: Request, response: Response, body: MutationResponseBody | null) =>
  response.headers.get('x-sva-mainserver-entity-id')?.trim() ||
  parseEntityIdFromRequestPath(request) ||
  parseEntityIdFromResponse(response, body);

const reconcileDetailRead = async (
  request: Request,
  contentType: MainserverCollectionContentType
) => {
  const { readMainserverDetailObservation } = await import('@sva/sva-mainserver/server');
  const observation = readMainserverDetailObservation(request);
  if (
    !observation ||
    observation.type !== contentType ||
    !observation.updatedAt ||
    !(Date.parse(observation.updatedAt) > 0) ||
    !observation.providerId.trim() ||
    contentType === 'poi.point-of-interest' ||
    contentType === 'vouchers.voucher'
  )
    return;
  const { createSdkLogger } = await import('@sva/server-runtime');
  const logger = createSdkLogger({ component: 'mainserver-projection-refresh', level: 'info' });
  const target = { instanceId: observation.instanceId, contentType };
  const version = observation.updatedAt;
  void import('./iam-content-list-projection-repository-transfer.server.js')
    .then(({ reconcileMainserverDetail }) =>
      reconcileMainserverDetail(target, {
        entity: observation.id,
        provider: observation.providerId,
        ...(observation.providerName ? { name: observation.providerName } : {}),
        version,
      })
    )
    .catch(() =>
      logger.warn('Mainserver detail ownership reconciliation failed', {
        operation: 'mainserver_detail_owner',
        content_type: contentType,
        instance_id: target.instanceId,
      })
    );
};

export const refreshProjectionAfterMainserverMutation = async (
  request: Request,
  response: Response,
  contentType: MainserverCollectionContentType
): Promise<false | 'deferred' | void> => {
  if (!response.ok || !isProjectionMutationPath(request)) return;
  if (request.method === 'GET') return reconcileDetailRead(request, contentType);
  if (!shouldRefreshProjectionForRequest(request, response)) return;
  const [{ readMainserverMutationFollowUpContext }, { createSdkLogger }] = await Promise.all([
    import('@sva/sva-mainserver/server'),
    import('@sva/server-runtime'),
  ]);
  const logger = createSdkLogger({ component: 'mainserver-projection-refresh', level: 'info' });
  const reportIncomplete = (): false => {
    response.headers.set('X-SVA-Projection-Status', 'reconciliation_required');
    return false;
  };
  const body = (await response
    .clone()
    .json()
    .catch(() => null)) as MutationResponseBody | null;
  const operation = resolveMutationOperation(request, body);
  const entityId = resolveEntityId(request, response, body);
  const followUpContext = readMainserverMutationFollowUpContext(request);
  if (!followUpContext) {
    logger.warn(
      'Skipped Mainserver mutation projection refresh without a bound principal context',
      {
        contentType,
        method: request.method,
        entityId: entityId ?? null,
      }
    );
    return reportIncomplete();
  }

  try {
    const journal = await loadMainserverMutationJournal({
      instanceId: followUpContext.instanceId,
      operationExternalId: followUpContext.operationExternalId,
    });
    if (!journal) return reportIncomplete();
    if (journal.providerOutcome !== 'succeeded') return;
    const authorizationMode = journal.authorizationMode ?? 'credential_visible_compatibility';
    const confirmedEntityId = entityId ?? journal.contentId;
    await correlateMediaSave(request, followUpContext, contentType, confirmedEntityId, logger);
    if ((operation === 'create' || operation === 'update') && !confirmedEntityId) {
      logger.warn('Mainserver mutation succeeded without a resolvable entity identity', {
        contentType,
        method: request.method,
        requestPath: new URL(request.url).pathname,
      });
    }
    const deferred = await refreshProjectedContentsForMainserverMutation({
      instanceId: followUpContext.instanceId,
      keycloakSubject: followUpContext.keycloakSubject,
      contentType,
      actorAccountId: followUpContext.actorAccountId,
      actorDisplayName: followUpContext.actorDisplayName,
      mutationRef: followUpContext.operationExternalId,
      actingPrincipalType: followUpContext.actingPrincipalType,
      credentialFingerprint: followUpContext.credentialFingerprint,
      authorizationMode,
      ...(followUpContext.activeOrganizationId
        ? { organizationId: followUpContext.activeOrganizationId }
        : {}),
      ...(operation ? { operation } : {}),
      ...(confirmedEntityId ? { entityId: confirmedEntityId } : {}),
      ...(operation !== 'delete' || !confirmedEntityId ? { deferConfirmedProjection: true } : {}),
    });
    const relatedPending = await refreshVoucherAggregateProjection(
      body,
      followUpContext,
      contentType,
      authorizationMode
    );
    if (deferred || relatedPending) {
      response.headers.set('X-SVA-Projection-Status', 'pending');
      return 'deferred';
    }
  } catch (error) {
    logger.warn('Mainserver mutation projection refresh failed after a successful provider write', {
      instanceId: followUpContext.instanceId,
      contentType,
      method: request.method,
      entityId: entityId ?? null,
      operationExternalId: followUpContext.operationExternalId,
      error: error instanceof Error ? error.message : String(error),
    });
    return reportIncomplete();
  }
};

async function correlateMediaSave(
  request: Request,
  followUpContext: MainserverMutationFollowUpContext,
  contentType: MainserverCollectionContentType,
  confirmedEntityId: string | undefined,
  logger: ReturnType<typeof import('@sva/server-runtime').createSdkLogger>
): Promise<void> {
  const mediaSaveOperationId = request.headers.get(CONTENT_MEDIA_SAVE_OPERATION_ID_HEADER)?.trim();
  if (mediaSaveOperationId && uuidPattern.test(mediaSaveOperationId) && confirmedEntityId) {
    try {
      const result = await markMediaContentSaveFromMainserverMutation({
        instanceId: followUpContext.instanceId,
        actorSubject: followUpContext.keycloakSubject,
        operationId: mediaSaveOperationId,
        targetType: contentType,
        targetId: confirmedEntityId,
      });
      if (result !== 'marked') {
        logger.warn('Mainserver mutation could not advance the bound media save operation', {
          instanceId: followUpContext.instanceId,
          contentType,
          entityId: confirmedEntityId,
          mediaSaveOperationId,
          reason: result,
        });
      }
    } catch (error) {
      logger.warn('Mainserver mutation media save correlation failed', {
        instanceId: followUpContext.instanceId,
        contentType,
        entityId: confirmedEntityId,
        mediaSaveOperationId,
        error: error instanceof Error ? error.name : 'unknown_error',
      });
    }
  }
}

async function refreshVoucherAggregateProjection(
  body: {
    meta?: { affectedPoiId?: string };
    data?: { voucherIdChanges?: readonly unknown[] };
  } | null,
  followUpContext: MainserverMutationFollowUpContext,
  contentType: MainserverCollectionContentType,
  authorizationMode: Parameters<
    typeof refreshProjectedContentsForMainserverMutation
  >[0]['authorizationMode']
): Promise<boolean> {
  let pending = false;
  if (body?.data?.voucherIdChanges?.length) {
    await refreshProjectedContentsForMainserverMutation({
      ...followUpContext,
      contentType: 'vouchers.voucher',
      deferConfirmedProjection: true,
      actorDisplayName: followUpContext.actorDisplayName,
      authorizationMode: authorizationMode,
      ...(followUpContext.activeOrganizationId
        ? { organizationId: followUpContext.activeOrganizationId }
        : {}),
    });
    pending = true;
  }
  if (contentType === 'vouchers.voucher' && body?.meta?.affectedPoiId) {
    await refreshProjectedContentsForMainserverMutation({
      ...followUpContext,
      contentType: 'poi.point-of-interest',
      operation: 'update',
      entityId: body.meta.affectedPoiId,
      deferConfirmedProjection: true,
      authorizationMode: authorizationMode,
      ...(followUpContext.activeOrganizationId
        ? { organizationId: followUpContext.activeOrganizationId }
        : {}),
    });
    pending = true;
  }
  return pending;
}
