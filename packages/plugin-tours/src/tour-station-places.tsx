import {
  buildMainserverListUrl,
  createMainserverReadHeaders,
  requestMainserverJson,
  type MainserverActingPrincipalType,
  type usePluginTranslation,
} from '@sva/plugin-sdk';
import { SearchableSelect } from '@sva/studio-ui-react';
import { useEffect, useMemo, useRef, useState } from 'react';

type Translate = ReturnType<typeof usePluginTranslation>;
type Principal = MainserverActingPrincipalType;
type LinkedStop = { pointOfInterestId?: string };

type StationPoi = { id: string; name: string | null };
type StationPoiPage = { data: StationPoi[]; pagination: { hasNextPage: boolean } };
const morePlaces = 'more-station-places';

function useStationPoiLabels(
  stops: readonly LinkedStop[],
  savedPoiLabels: Map<string, string> | undefined,
  principal: Principal
) {
  const [localPoiLabels] = useState(() => new Map<string, string>());
  const poiLabels = savedPoiLabels ?? localPoiLabels;
  const [linkedPoiLabels, setLinkedPoiLabels] = useState<ReadonlyMap<string, string>>(new Map());
  const linkedPoiIds = Array.from(
    new Set(
      stops.flatMap(({ pointOfInterestId }) => (pointOfInterestId ? [pointOfInterestId] : []))
    )
  ).join(',');
  useEffect(() => {
    if (!linkedPoiIds) return;
    const ids = linkedPoiIds
      .split(',')
      .filter((id) => /^[1-9][0-9]{0,18}$/.test(id) && !poiLabels.has(`${principal}:${id}`));
    if (!ids.length) return;
    const abort = new AbortController();
    const loadPage = (page: number) =>
      requestMainserverJson<StationPoiPage>({
        url: `${buildMainserverListUrl('/api/v1/mainserver/poi', { page, pageSize: 100 })}&selection=station&ids=${encodeURIComponent(ids.join(','))}`,
        init: { headers: createMainserverReadHeaders(principal), signal: abort.signal },
      });
    void Promise.all(ids.length > 100 ? [loadPage(1), loadPage(2)] : [loadPage(1)]).then(
      (pages) => {
        if (abort.signal.aborted) return;
        const labels = new Map<string, string>();
        for (const { data } of pages) {
          for (const { id, name } of data) {
            if (!name) continue;
            labels.set(`${principal}:${id}`, name);
            poiLabels.set(`${principal}:${id}`, name);
          }
        }
        setLinkedPoiLabels(labels);
      },
      () => undefined
    );
    return () => abort.abort();
  }, [linkedPoiIds, poiLabels, principal]);
  const poiLabel = (id: string) =>
    poiLabels.get(`${principal}:${id}`) ?? linkedPoiLabels.get(`${principal}:${id}`) ?? id;
  return { poiLabels, poiLabel };
}

type StationPoiList = {
  principal: Principal;
  search: string;
  page: number;
  places: StationPoi[];
  hasNextPage: boolean;
  failed?: boolean;
};

const matchingPoiList = (list: StationPoiList | undefined, principal: Principal, search: string) =>
  list?.principal === principal && list.search === search ? list : undefined;

function useStationPoiPage(
  poiRequest: { search: string; page: number },
  poiLabels: Map<string, string>,
  principal: Principal,
  hasStops: boolean,
  disabled?: boolean
) {
  const [poiList, setPoiList] = useState<StationPoiList>();
  const currentPois = matchingPoiList(poiList, principal, poiRequest.search);
  const poisLoading = !currentPois || currentPois.page !== poiRequest.page;
  useEffect(() => {
    if (!hasStops || disabled) return;
    const abort = new AbortController();
    const { search, page } = poiRequest;
    const pageUrl = buildMainserverListUrl('/api/v1/mainserver/poi', { page, pageSize: 25 });
    const timer = setTimeout(
      () => {
        void requestMainserverJson<StationPoiPage>({
          url: `${pageUrl}&selection=station&search=${encodeURIComponent(search.trim().slice(0, 100))}`,
          init: { headers: createMainserverReadHeaders(principal), signal: abort.signal },
        }).then(
          ({ data, pagination }) => {
            if (abort.signal.aborted) return;
            for (const { id, name } of data) if (name) poiLabels.set(`${principal}:${id}`, name);
            setPoiList((previous) => ({
              principal,
              search,
              page,
              places:
                page > 1
                  ? [...(matchingPoiList(previous, principal, search)?.places ?? []), ...data]
                  : data,
              hasNextPage: pagination.hasNextPage,
            }));
          },
          () => {
            if (!abort.signal.aborted)
              setPoiList((previous) => ({
                principal,
                search,
                page,
                places: matchingPoiList(previous, principal, search)?.places ?? [],
                hasNextPage: false,
                failed: true,
              }));
          }
        );
      },
      search ? 250 : 0
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [disabled, hasStops, poiLabels, poiRequest, principal]);
  return { currentPois, poisLoading };
}

export function useStationPois(
  pt: Translate,
  stops: readonly LinkedStop[],
  savedPoiLabels: Map<string, string> | undefined,
  principal: Principal,
  disabled?: boolean
) {
  const { poiLabels, poiLabel } = useStationPoiLabels(stops, savedPoiLabels, principal);
  const [poiRequest, setPoiRequest] = useState({ search: '', page: 1 });
  const keepSearchOnClose = useRef(false);
  const { currentPois, poisLoading } = useStationPoiPage(
    poiRequest,
    poiLabels,
    principal,
    stops.length > 0,
    disabled
  );
  const poiOptions = useMemo(
    () => [
      ...Array.from(
        new Map((currentPois?.places ?? []).map((place) => [place.id, place])).values()
      ).map(({ id, name }) => ({ value: id, label: name ?? id, keywords: [poiRequest.search] })),
      ...(currentPois?.hasNextPage && !poisLoading
        ? [{ value: morePlaces, label: pt('moreStopPois'), keywords: [poiRequest.search] }]
        : []),
    ],
    [currentPois?.hasNextPage, currentPois?.places, poiRequest.search, poisLoading, pt]
  );
  const searchPois = (search: string) => {
    if (!search && keepSearchOnClose.current) {
      keepSearchOnClose.current = false;
      return;
    }
    setPoiRequest((previous) => (previous.search === search ? previous : { search, page: 1 }));
  };
  const loadMore = () => {
    keepSearchOnClose.current = true;
    setPoiRequest((previous) => ({ ...previous, page: previous.page + 1 }));
  };
  return {
    failed: currentPois?.failed,
    search: poiRequest.search,
    poiOptions,
    poiLabel,
    poisLoading,
    searchPois,
    loadMore,
    retry: () => setPoiRequest({ ...poiRequest }),
  };
}

export function StationPoiField({
  pt,
  stopKey,
  selectedId,
  disabled,
  pois: { failed, search, poiOptions, poiLabel, poisLoading, searchPois, loadMore },
  onChange,
}: {
  pt: Translate;
  stopKey: string;
  selectedId?: string;
  disabled?: boolean;
  pois: ReturnType<typeof useStationPois>;
  onChange: (pointOfInterestId: string) => void;
}) {
  return (
    <>
      <SearchableSelect
        id={`${stopKey}-poi`}
        label={pt('stopPoi')}
        value={selectedId ?? ''}
        placeholder={pt('noStopPoi')}
        searchPlaceholder={pt('searchStopPoi')}
        describedBy={selectedId ? `${stopKey}-poi-selection` : undefined}
        emptyText={pt(
          poisLoading ? 'stopPoisLoading' : failed ? 'stopPoisUnavailable' : 'noStopPoiResults'
        )}
        clearLabel={selectedId ? pt('clearStopPoi') : undefined}
        searchValue={search}
        onSearchValueChange={searchPois}
        options={poiOptions}
        selectedOption={
          selectedId && !poiOptions.some(({ value }) => value === selectedId)
            ? {
                value: selectedId,
                label: poiLabel(selectedId),
              }
            : null
        }
        disabled={disabled}
        onValueChange={(pointOfInterestId) => {
          if (pointOfInterestId === morePlaces) {
            loadMore();
            return;
          }
          onChange(pointOfInterestId);
        }}
      />
      {selectedId ? (
        <span id={`${stopKey}-poi-selection`} className="sr-only">
          {poiLabel(selectedId)}
        </span>
      ) : null}
    </>
  );
}
