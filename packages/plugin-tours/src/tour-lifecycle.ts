import {
  createMainserverCrudClient,
  MainserverApiError,
  requestMainserverJson,
  type MainserverActingPrincipalType,
} from '@sva/plugin-sdk';

import { apiPath, type TourSummary } from './tours.pages.js';

const client = createMainserverCrudClient<
  TourSummary,
  never,
  { data: readonly TourSummary[] },
  { data: readonly TourSummary[] }
>({
  basePath: apiPath,
  errorFactory: (code, message, denial) => new MainserverApiError(code, message, denial),
  mapListResponse: (response) => response,
});

export type TourDeletionImpact = {
  otherTours: readonly { id: string; name: string | null }[];
  hiddenTourCount: number;
  confirmation: string | null;
};

const tourUrl = (id: string) => `${apiPath}/${encodeURIComponent(id)}`;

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
  principal: MainserverActingPrincipalType,
  confirmation: string | null
): Promise<void> => {
  const headers = client.mutationHeaders(id, principal);
  if (confirmation) headers.set('x-sva-tour-deletion-confirmation', confirmation);
  await requestMainserverJson({ url: tourUrl(id), init: { method: 'DELETE', headers } });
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
