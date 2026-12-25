import {
  createMainserverCrudClient,
  MainserverApiError,
  requestMainserverJson,
  type MainserverActingPrincipalType,
} from '@sva/plugin-sdk';

import { toursApiPath } from './descriptor.js';
import type { TourSummary } from './tours.pages.js';

const client = createMainserverCrudClient<
  TourSummary,
  never,
  { data: readonly TourSummary[] },
  { data: readonly TourSummary[] }
>({
  basePath: toursApiPath,
  errorFactory: (code, message, denial) => new MainserverApiError(code, message, denial),
  mapListResponse: (response) => response,
});

export type TourDeletionImpact = {
  otherTours: readonly { id: string; name: string | null }[];
  hasSharedStops: boolean;
};

const tourUrl = (id: string) => `${toursApiPath}/${encodeURIComponent(id)}`;

export const getTourDeletionImpact = async (
  id: string,
  principal: MainserverActingPrincipalType
) => {
  await client.get(id, principal);
  const { data } = await requestMainserverJson<{ data: TourDeletionImpact }>({
    url: `${tourUrl(id)}/deletion-impact`,
    init: { headers: client.mutationHeaders(id, principal), cache: 'no-store' },
  });
  return data;
};

export const deleteTour = async (
  id: string,
  principal: MainserverActingPrincipalType
): Promise<TourDeletionImpact | undefined> => {
  const headers = client.mutationHeaders(id, principal);
  try {
    await requestMainserverJson({ url: tourUrl(id), init: { method: 'DELETE', headers } });
  } catch (error) {
    if (!(error instanceof MainserverApiError) || error.code !== 'tour_delete_shared_stops')
      throw error;
    const refreshed = await getTourDeletionImpact(id, principal).catch(() => undefined);
    return { hasSharedStops: true, otherTours: refreshed?.otherTours ?? [] };
  }
};

export const setTourVisibility = async (
  id: string,
  visible: boolean,
  principal: MainserverActingPrincipalType
): Promise<void> => {
  await client.get(id, principal);
  await requestMainserverJson({
    url: `${tourUrl(id)}/visibility`,
    init: {
      method: 'PATCH',
      body: JSON.stringify({ visible }),
      headers: client.mutationHeaders(id, principal),
    },
  });
};
