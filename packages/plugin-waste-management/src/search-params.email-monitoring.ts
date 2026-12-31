import type { WasteEmailSubscriptionStatus } from '@sva/waste-management-contracts';
import { normalizePageSize } from './pagination-search-params.js';

const subscriptionStatuses = [
  'pending',
  'active',
  'unsubscribed',
  'expired',
] as const satisfies readonly WasteEmailSubscriptionStatus[];

export const normalizeWasteEmailMonitoringSearch = (search: Record<string, unknown>) => {
  const { subscriptionId, status } = search;
  const validStatus = subscriptionStatuses.find((candidate) => candidate === status);
  const page = (value: unknown) =>
    typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100000
      ? value
      : undefined;
  const pageSize = search.pageSize === undefined ? undefined : normalizePageSize(search.pageSize);
  const deliveryPageSize = search.deliveryPageSize === undefined
    ? undefined
    : normalizePageSize(search.deliveryPageSize);
  return {
    subscriptionId:
      typeof subscriptionId === 'string' &&
      /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(subscriptionId)
        ? subscriptionId.toLowerCase()
        : undefined,
    status: validStatus,
    page: pageSize === 'all' ? 1 : page(search.page),
    pageSize,
    deliveryPage: deliveryPageSize === 'all' ? 1 : page(search.deliveryPage),
    ...(deliveryPageSize === undefined ? {} : { deliveryPageSize }),
  };
};
