import type { WasteEmailSubscriptionStatus } from '@sva/waste-management-contracts';

export const normalizeWasteEmailMonitoringSearch = (search: Record<string, unknown>) => {
  const { subscriptionId, status } = search;
  const validStatus: WasteEmailSubscriptionStatus | undefined =
    status === 'pending' || status === 'active' || status === 'unsubscribed' || status === 'expired'
      ? status
      : undefined;
  const page = (value: unknown) =>
    typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100000
      ? value
      : undefined;
  return {
    subscriptionId:
      typeof subscriptionId === 'string' &&
      /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(subscriptionId)
        ? subscriptionId.toLowerCase()
        : undefined,
    status: validStatus,
    page: page(search.page),
    deliveryPage: page(search.deliveryPage),
  };
};
