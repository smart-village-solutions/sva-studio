import {
  dispatchSvaMainserverConstructionSitesRequest,
  dispatchSvaMainserverGenericItemsRequest,
  dispatchSvaMainserverJobsRequest,
  dispatchSvaMainserverVouchersRequest,
} from '@sva/sva-mainserver/server';

/** Routes a request to the Mainserver adapter for any GenericItem-backed collection. */
export const dispatchSvaMainserverGenericItemFamilyRequest = async (
  request: Request
): Promise<Response | null> =>
  (await dispatchSvaMainserverJobsRequest(request)) ??
  (await dispatchSvaMainserverConstructionSitesRequest(request)) ??
  (await dispatchSvaMainserverVouchersRequest(request)) ??
  (await dispatchSvaMainserverGenericItemsRequest(request));
