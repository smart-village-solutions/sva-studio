import {
  buildMainserverListUrl,
  createMainserverJsonRequestHeaders,
  createMainserverCrudClient,
  requestMainserverJson,
  translatePluginKey,
} from '@sva/plugin-sdk';
import type { MainserverActingPrincipalType, MainserverMutationOptions } from '@sva/plugin-sdk';

import type {
  EventCategoryOption,
  EventContentItem,
  EventFormInput,
  EventListResult,
  PoiSelectItem,
} from './events.types.js';

// The host refuses an update when a source relation the editor cannot show was not readable.
const SOURCE_SNAPSHOT_INCOMPLETE = 'event_source_snapshot_incomplete';

export class EventsApiError extends Error {
  public constructor(
    public readonly code: string,
    message = code
  ) {
    super(
      code === 'invalid_response' && message === SOURCE_SNAPSHOT_INCOMPLETE
        ? translatePluginKey('events', 'messages.sourceDataUnavailable')
        : message
    );
    this.name = 'EventsApiError';
  }
}

const MAX_POI_SELECTION_PAGE = 101;

const eventsClient = createMainserverCrudClient<
  EventContentItem,
  EventFormInput,
  EventListResult,
  EventListResult,
  EventsApiError
>({
  basePath: '/api/v1/mainserver/events',
  errorFactory: (code, message) => new EventsApiError(code, message),
  mapListResponse: (response) => response,
});

export const getEvent = async (contentId: string): Promise<EventContentItem> =>
  eventsClient.get(contentId);
export const getEventDetail = async (
  contentId: string,
  actingPrincipalType?: MainserverActingPrincipalType
) => eventsClient.getDetail(contentId, actingPrincipalType);

export const createEvent = async (
  input: EventFormInput,
  actingPrincipalType: MainserverActingPrincipalType,
  mutationOptions?: MainserverMutationOptions
): Promise<EventContentItem> =>
  mutationOptions
    ? eventsClient.create(input, actingPrincipalType, mutationOptions)
    : eventsClient.create(input, actingPrincipalType);

export const updateEvent = async (
  contentId: string,
  input: EventFormInput,
  actingPrincipalType: MainserverActingPrincipalType,
  mutationOptions?: MainserverMutationOptions
): Promise<EventContentItem> =>
  mutationOptions
    ? eventsClient.update(contentId, input, actingPrincipalType, mutationOptions)
    : eventsClient.update(contentId, input, actingPrincipalType);

export const deleteEvent = async (
  contentId: string,
  actingPrincipalType: MainserverActingPrincipalType
): Promise<void> => eventsClient.remove(contentId, actingPrincipalType);

export const listEventCategories = async (): Promise<readonly EventCategoryOption[]> => {
  const response = await requestMainserverJson<
    { readonly data: readonly EventCategoryOption[] },
    EventsApiError
  >({
    url: '/api/v1/mainserver/categories?dataType=event_record',
    errorFactory: (code, message) => new EventsApiError(code, message),
  });
  return response.data;
};

export const listPoiForEventSelection = async (): Promise<readonly PoiSelectItem[]> => {
  const items: PoiSelectItem[] = [];
  let page = 1;
  let hasNextPage = true;

  while (hasNextPage) {
    if (page > MAX_POI_SELECTION_PAGE) {
      throw new EventsApiError(
        'poi_selection_page_limit_exceeded',
        'Die POI-Auswahlliste überschreitet das erlaubte Pagination-Budget.'
      );
    }

    const response = await requestMainserverJson<{
      readonly data: readonly PoiSelectItem[];
      readonly pagination: EventListResult['pagination'];
    }>({
      url: buildMainserverListUrl('/api/v1/mainserver/poi', { page, pageSize: 100 }),
      errorFactory: (code, message) => new EventsApiError(code, message),
    });
    items.push(
      ...response.data.map((item) => ({
        id: item.id,
        name: item.name,
        ...(item.addresses ? { addresses: item.addresses } : {}),
      }))
    );
    if (response.pagination.hasNextPage && response.data.length === 0) {
      throw new EventsApiError(
        'poi_selection_invalid_pagination',
        'Die POI-Auswahlliste liefert eine ungültige Pagination-Antwort.'
      );
    }
    hasNextPage = response.pagination.hasNextPage;
    page += 1;
  }

  return items;
};

const templatesUrl = '/api/v1/mainserver/events/templates';
export const readEventTemplates = <T>() =>
  requestMainserverJson<{ organizationId: string; data: readonly T[] }>({ url: templatesUrl });
export function writeEventTemplate(
  method: 'POST' | 'PATCH' | 'DELETE',
  body: {
    organizationId: string | undefined;
    id: string | undefined;
    name: string;
    draft: object | undefined;
  }
) {
  return requestMainserverJson<{ data: { id: string } }>({
    url: templatesUrl,
    init: { method, headers: createMainserverJsonRequestHeaders(), body: JSON.stringify(body) },
  });
}
