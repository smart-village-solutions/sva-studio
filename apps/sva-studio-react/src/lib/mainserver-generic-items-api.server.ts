import { dispatchSvaMainserverGenericItemFamilyRequest } from './mainserver-generic-item-dispatch.server.js';
import {
  isMainserverGenericItemContentType,
  resolveMainserverContentTypeBySegment,
  type MainserverGenericItemContentType,
} from './mainserver-content-bindings.js';
import { refreshProjectionAfterMainserverMutation } from './mainserver-projection-refresh.server.js';

const resolveGenericItemContentType = (request: Request): MainserverGenericItemContentType => {
  const segment = new URL(request.url).pathname.split('/')[4] ?? '';
  const contentType = resolveMainserverContentTypeBySegment(segment);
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
    const complete = await refreshProjectionAfterMainserverMutation(request, response, contentType);
    if (contentType === 'jobs.job' && complete === false) return partialJobResponse(response);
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
