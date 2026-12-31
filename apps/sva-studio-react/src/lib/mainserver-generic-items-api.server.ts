import { dispatchSvaMainserverGenericItemFamilyRequest } from './mainserver-generic-item-dispatch.server.js';
import {
  isMainserverGenericItemContentType,
  resolveMainserverContentTypeBySegment,
  type MainserverGenericItemContentType,
} from './mainserver-content-bindings.js';
import { refreshProjectionAfterMainserverMutation } from './mainserver-projection-refresh.server.js';

const MAINSERVER_API_PREFIX = '/api/v1/mainserver/';

const resolveGenericItemContentType = (request: Request): MainserverGenericItemContentType => {
  const { pathname } = new URL(request.url);
  const segment = pathname.startsWith(MAINSERVER_API_PREFIX)
    ? pathname.slice(MAINSERVER_API_PREFIX.length).split('/')[0]
    : undefined;
  const contentType = segment ? resolveMainserverContentTypeBySegment(segment) : undefined;
  return contentType && isMainserverGenericItemContentType(contentType)
    ? contentType
    : 'generic-items.generic-item';
};

export const dispatchMainserverGenericItemsRequest = async (
  request: Request
): Promise<Response | null> => {
  const response = await dispatchSvaMainserverGenericItemFamilyRequest(request);
  if (response) {
    const contentType = resolveGenericItemContentType(request);
    const followUp = await refreshProjectionAfterMainserverMutation(request, response, contentType);
    if (contentType === 'jobs.job' && followUp === false) return partialJobResponse(response);
    if (contentType === 'jobs.job' && followUp === 'deferred' && response.status !== 202) {
      const body = await response.json() as { data: Record<string, unknown> };
      const headers = new Headers(response.headers);
      headers.delete('content-length');
      return Response.json({ ...body, data: { ...body.data, projectionPending: true } }, {
        status: response.status,
        headers,
      });
    }
  }
  return response;
};

async function partialJobResponse(response: Response): Promise<Response> {
  const body = (await response.clone().json()) as {
    data: Record<string, unknown>;
    meta?: Record<string, unknown>;
  };
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  return Response.json(
    {
      ...body,
      data: { ...body.data, reconciliationRequired: true },
      meta: { ...body.meta, reconciliationStatus: 'reconciliation_required' },
    },
    { status: 202, headers }
  );
}
