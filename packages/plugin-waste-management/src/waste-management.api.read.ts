import { createMainserverJsonRequestHeaders } from '@sva/plugin-sdk';
import {
  wasteManagementImportCatalog,
  type WasteEmailMonitoringOverview,
  type WasteEmailMonitoringSearchQuery,
  type WasteCollectionLocationPage,
  type WasteCollectionLocationQuery,
  type WasteCollectionLocationSelectionFilter,
  type WasteManagementImportProfileCatalogEntry,
  type WasteManagementAuditQuery,
  type WasteManagementHistoryOverview,
  type WasteMainserverSyncStatusRecord,
  type WasteManagementSettingsRecord,
} from '@sva/waste-management-contracts';

import type {
  WasteManagementMasterDataOverview,
  WasteManagementSchedulingOverview,
  WasteManagementToursOverview,
} from './waste-management.api.types.js';
import { requestWasteManagementItem } from './waste-management.api.shared.js';

const inFlightWasteReadRequests = new Map<string, Promise<unknown>>();

const requestWasteManagementRead = <T>(key: string, load: () => Promise<T>): Promise<T> => {
  const inFlightRequest = inFlightWasteReadRequests.get(key) as Promise<T> | undefined;
  if (inFlightRequest) {
    return inFlightRequest;
  }

  const request = load().finally(() => {
    if (inFlightWasteReadRequests.get(key) === request) {
      inFlightWasteReadRequests.delete(key);
    }
  });

  inFlightWasteReadRequests.set(key, request);
  return request;
};

export const getWasteManagementImportCatalog =
  (): readonly WasteManagementImportProfileCatalogEntry[] => wasteManagementImportCatalog;

export const getWasteManagementSettings = async (): Promise<WasteManagementSettingsRecord | null> =>
  requestWasteManagementRead('settings', async () =>
    requestWasteManagementItem<WasteManagementSettingsRecord | null>({
      url: '/api/v1/waste-management/settings',
    })
  );

export const getWasteMainserverSyncStatus = (
  signal: AbortSignal
): Promise<WasteMainserverSyncStatusRecord> =>
  requestWasteManagementItem<WasteMainserverSyncStatusRecord>({
    url: '/api/v1/waste-management/mainserver-sync-status',
    init: { signal, cache: 'no-store' },
  });

export const getWasteManagementHistoryOverview = async (input: {
  readonly q?: string;
  readonly page: number;
  readonly pageSize: WasteManagementAuditQuery['pageSize'];
}): Promise<WasteManagementHistoryOverview> => {
  const url = new URL('/api/v1/waste-management/history', 'https://studio.invalid');
  url.searchParams.set('page', String(input.page));
  url.searchParams.set('pageSize', String(input.pageSize));
  if (input.q?.trim()) {
    url.searchParams.set('q', input.q.trim());
  }

  return requestWasteManagementRead(`history:${url.search}`, async () =>
    requestWasteManagementItem<WasteManagementHistoryOverview>({
      url: `${url.pathname}${url.search}`,
    })
  );
};

export const getWasteManagementMasterDataOverview = async (input?: {
  readonly scope?: 'fractions' | 'locations';
  readonly fresh?: boolean;
  readonly signal?: AbortSignal;
}): Promise<WasteManagementMasterDataOverview> => {
  const url = new URL('/api/v1/waste-management/master-data', 'https://studio.invalid');
  if (input?.scope) {
    url.searchParams.set('scope', input.scope);
  }

  const load = () =>
    requestWasteManagementItem<WasteManagementMasterDataOverview>({
      url: `${url.pathname}${url.search}`,
      init: input?.fresh || input?.signal ? { cache: 'no-store', signal: input.signal } : undefined,
    });
  return input?.fresh || input?.signal
    ? load()
    : requestWasteManagementRead(`master-data:${url.search}`, load);
};

const appendCollectionLocationFilters = (
  params: URLSearchParams,
  filter: WasteCollectionLocationSelectionFilter
): void => {
  if (filter.q?.trim()) params.set('q', filter.q.trim());
  params.set('status', filter.status);
  if (filter.regionId) params.set('regionId', filter.regionId);
  if (filter.cityId) params.set('cityId', filter.cityId);
  if (filter.streetId) params.set('streetId', filter.streetId);
  if (filter.houseNumberId) params.set('houseNumberId', filter.houseNumberId);
  if (filter.tourId) params.set('tourId', filter.tourId);
};

export const getWasteCollectionLocationPage = async (
  query: WasteCollectionLocationQuery,
  signal?: AbortSignal
): Promise<WasteCollectionLocationPage> => {
  const url = new URL('/api/v1/waste-management/collection-locations', 'https://studio.invalid');
  appendCollectionLocationFilters(url.searchParams, query);
  url.searchParams.set('sortMode', query.sortMode);
  url.searchParams.set('sortDirection', query.sortDirection);
  if (query.tourYear !== undefined) url.searchParams.set('tourYear', String(query.tourYear));
  if (query.tourStatus) url.searchParams.set('tourStatus', query.tourStatus);
  url.searchParams.set('page', String(query.page));
  url.searchParams.set('pageSize', String(query.pageSize));
  const load = () =>
    requestWasteManagementItem<WasteCollectionLocationPage>({
      url: `${url.pathname}${url.search}`,
      ...(signal ? { init: { signal } } : {}),
    });
  return signal ? load() : requestWasteManagementRead(`collection-locations:${url.search}`, load);
};

export const getWasteCollectionLocationIds = async (
  filter: WasteCollectionLocationSelectionFilter
): Promise<readonly string[]> => {
  const url = new URL(
    '/api/v1/waste-management/collection-locations/selection',
    'https://studio.invalid'
  );
  appendCollectionLocationFilters(url.searchParams, filter);
  const response = await requestWasteManagementRead(
    `collection-location-ids:${url.search}`,
    async () =>
      requestWasteManagementItem<Readonly<{ ids: readonly string[] }>>({
        url: `${url.pathname}${url.search}`,
      })
  );
  return response.ids;
};

export const getWasteManagementToursOverview = async (
  signal?: AbortSignal
): Promise<WasteManagementToursOverview> => {
  const load = () =>
    requestWasteManagementItem<WasteManagementToursOverview>({
      url: '/api/v1/waste-management/tours',
      ...(signal ? { init: { signal } } : {}),
    });
  return signal ? load() : requestWasteManagementRead('tours', load);
};

export const getWasteManagementSchedulingOverview = async (input?: {
  readonly fresh?: boolean;
  readonly signal?: AbortSignal;
}): Promise<WasteManagementSchedulingOverview> => {
  const load = () =>
    requestWasteManagementItem<WasteManagementSchedulingOverview>({
      url: '/api/v1/waste-management/scheduling',
      init: input?.fresh || input?.signal ? { cache: 'no-store', signal: input.signal } : undefined,
    });
  return input?.fresh || input?.signal ? load() : requestWasteManagementRead('scheduling', load);
};

export const getWasteEmailMonitoring = (
  query: import('@sva/waste-management-contracts').WasteEmailMonitoringQuery
) => {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    deliveryPage: String(query.deliveryPage),
  });
  if (query.status) params.set('status', query.status);
  if (query.subscriptionId) params.set('subscriptionId', query.subscriptionId);
  if (query.view) params.set('view', query.view);
  return requestWasteManagementItem<WasteEmailMonitoringOverview>({
    url: `/api/v1/waste-management/email-monitoring?${params}`,
  });
};

export const searchWasteEmailMonitoring = (
  query: WasteEmailMonitoringSearchQuery,
  options?: { readonly signal?: AbortSignal }
): Promise<WasteEmailMonitoringOverview> =>
  requestWasteManagementItem<WasteEmailMonitoringOverview>({
    url: '/api/v1/waste-management/email-monitoring/search',
    init: {
      method: 'POST',
      headers: createMainserverJsonRequestHeaders(),
      body: JSON.stringify(query),
      cache: 'no-store',
      signal: options?.signal,
    },
  });
