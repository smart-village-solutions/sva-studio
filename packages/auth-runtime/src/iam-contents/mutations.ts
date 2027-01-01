import { createSdkLogger } from '@sva/server-runtime';

import {
  asApiItem,
  createApiError,
  parseRequestBody,
  readPathSegment,
} from '../iam-account-management/api-helpers.js';
import { jsonResponse } from '../db.js';
import { validateCsrf } from '../iam-account-management/csrf.js';

import { validateContentTypePayload } from './content-type-registry.js';
import { authorizeUpdateContentActions } from './mutation-authorization.js';
import {
  rejectDedicatedEditorCoreMutation,
  createFailureResponse,
  createFailureResponseFromResponse,
  logCreateFailure,
  parseCreateRequest,
  reserveCreateIdempotency,
  completeCreateIdempotency,
} from './mutation-helpers.js';
import type { ResolvedContentActor } from './request-context.js';
import { authorizeContentAction, resolveContentAccess } from './request-context.js';
import {
  ContentRevisionConflict,
  ContentOwnershipTransferError,
  createContent,
  deleteContent,
  loadContentById,
  loadContentDetail,
  loadContentRowById,
  updateContent,
} from './repository.js';
import { mapContentListItem } from './repository-mappers.js';
import {
  ContentStateValidationError,
  isContentStateValidationError,
} from './repository-state-validation.js';
import { updateContentSchema } from './schemas.js';
import { resolveCurrentOwner, transferErrorResponse } from './ownership-transfer-mutation.js';

export { transferContentOwnershipResponse } from './ownership-transfer-mutation.js';

const logger = createSdkLogger({ component: 'iam-contents', level: 'info' });

const resolveContentStateValidationMessage = (error: ContentStateValidationError): string => {
  switch (error.code) {
    case 'content_author_display_mode_not_allowed':
      return 'Die gewählte Autorenanzeige ist für diese Organisation nicht erlaubt.';
    case 'content_author_organization_not_found':
      return 'Die Organisation für die Autorenanzeige wurde nicht gefunden.';
    case 'content_publication_window_invalid':
      return 'Das Veröffentlichungsfenster ist ungültig.';
    case 'content_published_at_required':
      return 'Veröffentlichungsdatum ist für veröffentlichte Inhalte erforderlich.';
    default:
      return 'Das Veröffentlichungsfenster ist ungültig.';
  }
};

const createContentStateValidationResponse = (
  error: unknown,
  requestId?: string
): Response | null => {
  if (!isContentStateValidationError(error)) {
    return null;
  }

  return createApiError(
    400,
    'invalid_request',
    resolveContentStateValidationMessage(error),
    requestId,
    { reason_code: error.code }
  );
};

export const createContentResponse = async (
  request: Request,
  actor: ResolvedContentActor['actor']
): Promise<Response> => {
  const prepared = await parseCreateRequest(request, actor);
  if (prepared instanceof Response) {
    return prepared;
  }
  const dedicatedEditorError = rejectDedicatedEditorCoreMutation(
    prepared.parsedData.contentType,
    actor.requestId
  );
  if (dedicatedEditorError) return dedicatedEditorError;
  if (
    prepared.parsedData.contentType === 'measurement-stations.station' &&
    (!actor.activeOrganizationId || prepared.parsedData.status !== 'draft')
  ) {
    return createApiError(400, 'invalid_request', 'station_draft_required', actor.requestId);
  }
  const parsedData = {
    ...prepared.parsedData,
    organizationId: actor.activeOrganizationId,
  };

  const replayOrConflict = await reserveCreateIdempotency(
    actor,
    prepared.idempotencyKey,
    prepared.rawBody
  );
  if (replayOrConflict) {
    return replayOrConflict;
  }

  const authorizationError = await authorizeContentAction(actor, 'content.create', {
    contentType: parsedData.contentType,
    domainCapability: 'content.create',
    organizationId: parsedData.organizationId,
  });
  if (authorizationError) {
    return createFailureResponseFromResponse(actor, prepared.idempotencyKey, authorizationError);
  }

  try {
    const createdId = await createContent({
      instanceId: actor.instanceId,
      actorAccountId: actor.actorAccountId!,
      actorDisplayName: actor.actorDisplayName,
      requestId: actor.requestId,
      traceId: actor.traceId,
      ...parsedData,
      payload: prepared.payload,
    });
    const item = await loadContentDetail(actor.instanceId, createdId);
    if (!item) {
      throw new Error('created_content_not_found');
    }

    const access = await resolveContentAccess(actor);
    const responseBody = asApiItem({ ...item, access }, actor.requestId);
    await completeCreateIdempotency(actor, prepared.idempotencyKey, 201, responseBody);
    return jsonResponse(201, responseBody);
  } catch (error) {
    const validationError = isContentStateValidationError(error) ? error : null;
    if (validationError) {
      return createFailureResponse(
        actor,
        prepared.idempotencyKey,
        400,
        'invalid_request',
        resolveContentStateValidationMessage(validationError)
      );
    }
    logCreateFailure(actor, error);

    return createFailureResponse(
      actor,
      prepared.idempotencyKey,
      503,
      'database_unavailable',
      'Inhalt konnte nicht gespeichert werden.'
    );
  }
};

export const updateContentResponse = async (
  request: Request,
  actor: ResolvedContentActor['actor']
): Promise<Response> => {
  const csrfError = validateCsrf(request, actor.requestId);
  if (csrfError) {
    return csrfError;
  }

  const contentId = readPathSegment(request, 4);
  if (!contentId) {
    return createApiError(400, 'invalid_request', 'Inhalts-ID fehlt.', actor.requestId);
  }

  const parsed = await parseRequestBody(request, updateContentSchema);
  if (!parsed.ok) {
    return createApiError(400, 'invalid_request', parsed.message, actor.requestId);
  }

  const currentContent = await loadContentById(actor.instanceId, contentId);
  if (!currentContent) {
    return createApiError(404, 'not_found', 'Inhalt wurde nicht gefunden.', actor.requestId);
  }

  const payloadValidation =
    parsed.data.payload === undefined
      ? { ok: true as const, payload: undefined }
      : validateContentTypePayload(currentContent.contentType, parsed.data.payload);

  if (!payloadValidation.ok) {
    return createApiError(400, 'invalid_request', payloadValidation.message, actor.requestId);
  }

  const authorizationError = await authorizeUpdateContentActions(
    actor,
    contentId,
    currentContent,
    parsed.data
  );
  if (authorizationError) {
    return authorizationError;
  }
  const dedicatedEditorError = rejectDedicatedEditorCoreMutation(
    currentContent.contentType,
    actor.requestId
  );
  if (dedicatedEditorError) return dedicatedEditorError;

  try {
    if (
      currentContent.contentType === 'measurement-stations.station' &&
      (Object.keys(parsed.data).some((key) => key !== 'title' && key !== 'payload') ||
        !actor.activeOrganizationId ||
        currentContent.organizationId !== actor.activeOrganizationId)
    ) {
      return createApiError(409, 'conflict', 'station_context_changed', actor.requestId);
    }
    const revision =
      currentContent.contentType === 'measurement-stations.station'
        ? request.headers.get('if-match')
        : null;
    if (currentContent.contentType === 'measurement-stations.station' && !revision) {
      return createApiError(409, 'conflict', 'content_revision_required', actor.requestId);
    }
    const updatedId = await updateContent({
      ...(revision ? { expectedRevision: revision.replace(/^"([^"]+)"$/, '$1') } : {}),
      instanceId: actor.instanceId,
      actorAccountId: actor.actorAccountId!,
      actorDisplayName: actor.actorDisplayName,
      requestId: actor.requestId,
      traceId: actor.traceId,
      contentId,
      ...parsed.data,
      expectedSourcePrincipal: resolveCurrentOwner(currentContent),
      ...(payloadValidation.payload === undefined ? {} : { payload: payloadValidation.payload }),
    });
    if (!updatedId) {
      return createApiError(404, 'not_found', 'Inhalt wurde nicht gefunden.', actor.requestId);
    }

    const item = await loadContentDetail(actor.instanceId, updatedId);
    const access = await resolveContentAccess(actor);
    return item
      ? jsonResponse(200, asApiItem({ ...item, access }, actor.requestId))
      : createApiError(404, 'not_found', 'Inhalt wurde nicht gefunden.', actor.requestId);
  } catch (error) {
    if (error instanceof ContentRevisionConflict) {
      return createApiError(409, 'conflict', 'content_revision_changed', actor.requestId);
    }
    if (error instanceof ContentOwnershipTransferError)
      return transferErrorResponse(error, actor.requestId);
    const validationResponse = createContentStateValidationResponse(error, actor.requestId);
    if (validationResponse) {
      return validationResponse;
    }
    logger.error('Content update failed', {
      operation: 'content_update',
      instance_id: actor.instanceId,
      request_id: actor.requestId,
      trace_id: actor.traceId,
      content_id: contentId,
      error: error instanceof Error ? error.message : String(error),
    });
    return createApiError(
      503,
      'database_unavailable',
      'Inhalt konnte nicht aktualisiert werden.',
      actor.requestId
    );
  }
};

export const deleteContentResponse = async (
  request: Request,
  actor: ResolvedContentActor['actor']
): Promise<Response> => {
  const csrfError = validateCsrf(request, actor.requestId);
  if (csrfError) {
    return csrfError;
  }

  const contentId = readPathSegment(request, 4);
  if (!contentId) {
    return createApiError(400, 'invalid_request', 'Inhalts-ID fehlt.', actor.requestId);
  }

  try {
    const currentRow = await loadContentRowById(actor.instanceId, contentId);
    if (!currentRow) {
      return createApiError(404, 'not_found', 'Inhalt wurde nicht gefunden.', actor.requestId);
    }
    const currentContent = mapContentListItem(currentRow);
    const authorizationError = await authorizeContentAction(actor, 'content.delete', {
      contentId,
      contentType: currentContent.contentType,
      domainCapability: 'content.delete',
      organizationId: currentContent.organizationId,
      ownerUserId: currentContent.ownerUserId,
      ownerOrganizationId: currentContent.ownerOrganizationId,
    });
    if (authorizationError) {
      return authorizationError;
    }
    const dedicatedEditorError = rejectDedicatedEditorCoreMutation(
      currentContent.contentType,
      actor.requestId
    );
    if (dedicatedEditorError) return dedicatedEditorError;

    const deletedId = await deleteContent({
      instanceId: actor.instanceId,
      actorAccountId: actor.actorAccountId!,
      actorDisplayName: actor.actorDisplayName,
      requestId: actor.requestId,
      traceId: actor.traceId,
      contentId,
      expectedSourcePrincipal: resolveCurrentOwner(currentContent),
      currentContent: currentRow,
    });

    return deletedId
      ? jsonResponse(200, asApiItem({ id: deletedId }, actor.requestId))
      : createApiError(404, 'not_found', 'Inhalt wurde nicht gefunden.', actor.requestId);
  } catch (error) {
    if (error instanceof ContentOwnershipTransferError)
      return transferErrorResponse(error, actor.requestId);
    logger.error('Content delete failed', {
      operation: 'content_delete',
      instance_id: actor.instanceId,
      request_id: actor.requestId,
      trace_id: actor.traceId,
      content_id: contentId,
      error: error instanceof Error ? error.message : String(error),
    });
    return createApiError(
      503,
      'database_unavailable',
      'Inhalt konnte nicht gelöscht werden.',
      actor.requestId
    );
  }
};
