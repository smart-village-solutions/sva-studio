import { type ContentStateValidationError, isContentStateValidationError } from './repository-state-validation.js';
import type { ContentJsonValue } from '@sva/core';
import { createSdkLogger } from '@sva/server-runtime';

import { jsonResponse } from '../db.js';
import {
  createApiError,
  parseRequestBody,
  requireIdempotencyKey,
  toPayloadHash,
} from '../iam-account-management/api-helpers.js';
import { validateCsrf } from '../iam-account-management/csrf.js';
import { completeIdempotency, reserveIdempotency } from '../iam-account-management/shared.js';

import type { CreateContentInput } from './repository-types.js';
import type { ResolvedContentActor } from './request-context.js';
import { validateContentTypePayload } from './content-type-registry.js';
import { createContentSchema } from './schemas.js';

const logger = createSdkLogger({ component: 'iam-contents', level: 'info' });

const isAllowedErrorBody = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }

  const body = value as Record<string, unknown>;
  const allowedTopLevelKeys = new Set(['error', 'requestId']);

  if (!Object.keys(body).every((key) => allowedTopLevelKeys.has(key))) {
    return false;
  }

  if (body.requestId !== undefined && typeof body.requestId !== 'string') {
    return false;
  }

  if (!body.error || typeof body.error !== 'object' || Array.isArray(body.error)) {
    return false;
  }

  const error = body.error as Record<string, unknown>;
  const allowedErrorKeys = new Set(['code', 'message', 'details']);

  return (
    Object.keys(error).every((key) => allowedErrorKeys.has(key)) &&
    typeof error.code === 'string' &&
    typeof error.message === 'string' &&
    (error.details === undefined ||
      (!!error.details && typeof error.details === 'object' && !Array.isArray(error.details)))
  );
};

export const completeCreateIdempotency = async (
  actor: ResolvedContentActor['actor'],
  idempotencyKey: string,
  responseStatus: number,
  responseBody: Record<string, unknown>
) =>
  completeIdempotency({
    instanceId: actor.instanceId,
    actorAccountId: actor.actorAccountId!,
    endpoint: 'POST:/api/v1/iam/contents',
    idempotencyKey,
    status: responseStatus >= 400 ? 'FAILED' : 'COMPLETED',
    responseStatus,
    responseBody,
  });

export const createFailureResponse = async (
  actor: ResolvedContentActor['actor'],
  idempotencyKey: string,
  status: number,
  code: string,
  message: string
) => {
  const responseBody = {
    error: { code, message },
    ...(actor.requestId ? { requestId: actor.requestId } : {}),
  };
  await completeCreateIdempotency(actor, idempotencyKey, status, responseBody);
  return jsonResponse(status, responseBody);
};

export const createFailureResponseFromResponse = async (
  actor: ResolvedContentActor['actor'],
  idempotencyKey: string,
  response: Response
) => {
  const fallbackBody = {
    error: {
      code: response.status === 403 ? 'forbidden' : 'authorization_failed',
      message: 'Keine Berechtigung für diese Inhaltsoperation.',
    },
    ...(actor.requestId ? { requestId: actor.requestId } : {}),
  };
  const responseBody = await response
    .clone()
    .json()
    .then((body: unknown) => (isAllowedErrorBody(body) ? body : fallbackBody))
    .catch(() => fallbackBody);

  await completeCreateIdempotency(actor, idempotencyKey, response.status, responseBody);
  return jsonResponse(response.status, responseBody);
};

export type ParsedCreateRequest = {
  readonly idempotencyKey: string;
  readonly rawBody: string;
  readonly parsedData: Pick<
    CreateContentInput,
    | 'contentType'
    | 'organizationId'
    | 'authorDisplayMode'
    | 'title'
    | 'payload'
    | 'status'
    | 'validationState'
    | 'publishedAt'
    | 'publishFrom'
    | 'publishUntil'
  >;
  readonly payload: ContentJsonValue;
};

export const parseCreateRequest = async (
  request: Request,
  actor: ResolvedContentActor['actor']
): Promise<Response | ParsedCreateRequest> => {
  const csrfError = validateCsrf(request, actor.requestId);
  if (csrfError) {
    return csrfError;
  }

  const idempotencyKey = requireIdempotencyKey(request, actor.requestId);
  if ('error' in idempotencyKey) {
    return idempotencyKey.error;
  }

  const parsed = await parseRequestBody(request, createContentSchema);
  if (!parsed.ok) {
    return createApiError(400, 'invalid_request', parsed.message, actor.requestId);
  }

  const payloadValidation = validateContentTypePayload(
    parsed.data.contentType,
    parsed.data.payload
  );
  if (!payloadValidation.ok) {
    return createApiError(400, 'invalid_request', payloadValidation.message, actor.requestId);
  }

  return {
    idempotencyKey: idempotencyKey.key,
    rawBody: parsed.rawBody,
    parsedData: parsed.data,
    payload: payloadValidation.payload,
  };
};

export const reserveCreateIdempotency = async (
  actor: ResolvedContentActor['actor'],
  idempotencyKey: string,
  rawBody: string
): Promise<Response | null> => {
  const reserve = await reserveIdempotency({
    instanceId: actor.instanceId,
    actorAccountId: actor.actorAccountId!,
    endpoint: 'POST:/api/v1/iam/contents',
    idempotencyKey,
    payloadHash: toPayloadHash(rawBody),
  });
  if (reserve.status === 'replay') {
    return jsonResponse(reserve.responseStatus, reserve.responseBody);
  }
  if (reserve.status === 'conflict') {
    return createApiError(409, 'idempotency_key_reuse', reserve.message, actor.requestId);
  }
  return null;
};

export const logCreateFailure = (actor: ResolvedContentActor['actor'], error: unknown) => {
  logger.error('Content create failed', {
    operation: 'content_create',
    instance_id: actor.instanceId,
    request_id: actor.requestId,
    trace_id: actor.traceId,
    error: error instanceof Error ? error.message : String(error),
  });
};

// These external content types belong to their dedicated adapters, including status and ownership.
export const rejectDedicatedEditorCoreMutation = (
  contentType: string,
  requestId?: string
): Response | null =>
  contentType === 'vouchers.voucher'
    ? createApiError(409, 'conflict', 'voucher_dedicated_editor_required', requestId)
    : contentType === 'jobs.job'
      ? createApiError(409, 'conflict', 'job_dedicated_editor_required', requestId)
      : contentType === 'static-pages.page'
        ? createApiError(409, 'conflict', 'static_page_dedicated_editor_required', requestId)
        : null;

export const resolveContentStateValidationMessage = (error: ContentStateValidationError): string => {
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

export const createContentStateValidationResponse = (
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


export function stationRevision(
  actor: ResolvedContentActor['actor'],
  request: Request,
  currentContent: { contentType: string; organizationId?: string | null },
  data: object
) {
  if (currentContent.contentType !== 'measurement-stations.station') return {};
  if (
    !actor.activeOrganizationId ||
    currentContent.organizationId !== actor.activeOrganizationId ||
    Object.keys(data).some((key) => key !== 'title' && key !== 'payload')
  )
    return createApiError(409, 'conflict', 'station_context_changed', actor.requestId);
  const revision = request.headers.get('if-match');
  if (!revision)
    return createApiError(409, 'conflict', 'content_revision_required', actor.requestId);
  return { expectedRevision: revision.replace(/^"([^"]+)"$/, '$1') };
}
