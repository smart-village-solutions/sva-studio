import {
  buildMainserverListUrl,
  createMainserverReadHeaders,
  requestMainserverJson,
  type MainserverActingPrincipalType,
  type usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  Button,
  Input,
  SearchableSelect,
  StudioConfirmDialog,
  StudioDetailCard,
  StudioField,
  Textarea,
} from '@sva/studio-ui-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { TourMediaFields } from './tour-create-media.js';
import type { TourImage } from './tour-edit-metadata.js';

type Translate = ReturnType<typeof usePluginTranslation>;
export type Stop = {
  key: string;
  id?: string;
  name: string;
  description: string;
  latitude: string;
  longitude: string;
  pointOfInterestId?: string;
  stopImage?: TourImage | null;
};
const createStop = (): Stop => ({
  key: crypto.randomUUID(),
  name: '',
  description: '',
  latitude: '',
  longitude: '',
});

type StationPoi = { id: string; name: string | null };
type StationPoiPage = { data: StationPoi[]; pagination: { hasNextPage: boolean } };
const morePlaces = 'more-station-places';

function StationFields({
  pt,
  stop,
  number,
  onChange,
  children,
}: {
  pt: Translate;
  stop: Stop;
  number: number;
  onChange: (patch: Partial<Stop>) => void;
  children: ReactNode;
}) {
  return (
    <fieldset className="space-y-3 rounded-lg border p-3">
      <legend className="font-medium">{pt('stopLabel', { number })}</legend>
      <StudioField id={`${stop.key}-name`} label={pt('name')}>
        <Input
          id={`${stop.key}-name`}
          required={!stop.id}
          maxLength={250}
          value={stop.name}
          onChange={(event) => onChange({ name: event.target.value })}
        />
      </StudioField>
      <StudioField id={`${stop.key}-description`} label={pt('tourDescription')}>
        <Textarea
          id={`${stop.key}-description`}
          value={stop.description}
          onChange={(event) => onChange({ description: event.target.value })}
        />
      </StudioField>
      <div className="grid gap-3 sm:grid-cols-2">
        <StudioField id={`${stop.key}-latitude`} label={pt('latitude')}>
          <Input
            id={`${stop.key}-latitude`}
            type="number"
            step="any"
            min={-90}
            max={90}
            value={stop.latitude}
            onChange={(event) => onChange({ latitude: event.target.value })}
          />
        </StudioField>
        <StudioField id={`${stop.key}-longitude`} label={pt('longitude')}>
          <Input
            id={`${stop.key}-longitude`}
            type="number"
            step="any"
            min={-180}
            max={180}
            value={stop.longitude}
            onChange={(event) => onChange({ longitude: event.target.value })}
          />
        </StudioField>
      </div>
      {children}
    </fieldset>
  );
}

function StationActions({
  pt,
  first,
  last,
  removeDisabled,
  moveUp,
  moveDown,
  remove,
}: {
  pt: Translate;
  first: boolean;
  last: boolean;
  removeDisabled: boolean;
  moveUp: () => void;
  moveDown: () => void;
  remove: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="secondary" disabled={first} onClick={moveUp}>
        {pt('moveUp')}
      </Button>
      <Button type="button" variant="secondary" disabled={last} onClick={moveDown}>
        {pt('moveDown')}
      </Button>
      <Button type="button" variant="secondary" disabled={removeDisabled} onClick={remove}>
        {pt('removeStop')}
      </Button>
    </div>
  );
}

export function Stations({
  pt,
  stops,
  setStops,
  renderAudio,
  lockedAudioStops,
  principal,
  instanceId,
  onImageChange,
  disabled,
  poiLabels: savedPoiLabels,
}: {
  pt: Translate;
  stops: Stop[];
  setStops: (next: Stop[]) => void;
  renderAudio?: (stop: Stop) => ReactNode;
  lockedAudioStops?: ReadonlySet<string>;
  principal: MainserverActingPrincipalType;
  instanceId?: string;
  onImageChange?: () => void;
  disabled?: boolean;
  /** Editor-local labels retained when the editable form remounts after a save. */
  poiLabels?: Map<string, string>;
}) {
  const [pendingRemoval, setPendingRemoval] = useState<Stop>();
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
  const [poiRequest, setPoiRequest] = useState({ search: '', page: 1 });
  const keepSearchOnClose = useRef(false);
  const [poiList, setPoiList] = useState<{
    principal: MainserverActingPrincipalType;
    search: string;
    page: number;
    places: StationPoi[];
    hasNextPage: boolean;
    failed?: boolean;
  }>();
  const hasStops = stops.length > 0;
  const currentPois =
    poiList?.principal === principal && poiList.search === poiRequest.search ? poiList : undefined;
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
                page > 1 && previous?.principal === principal && previous.search === search
                  ? [...previous.places, ...data]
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
                places:
                  previous?.search === search && previous.principal === principal
                    ? previous.places
                    : [],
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
  const remove = (stop: Stop) => {
    if (!lockedAudioStops?.has(stop.key)) setStops(stops.filter(({ key }) => key !== stop.key));
  };
  const swapBlocked = (index: number, target: number) =>
    !!lockedAudioStops?.has(stops[index]?.key ?? '') &&
    lockedAudioStops.has(stops[target]?.key ?? '');
  const change = (index: number, patch: Partial<Stop>) =>
    setStops(
      stops.map((stop, indexOfStop) => (indexOfStop === index ? { ...stop, ...patch } : stop))
    );
  const move = (index: number, target: number) => {
    if (swapBlocked(index, target)) return;
    const next = [...stops];
    [next[index], next[target]] = [next[target]!, next[index]!];
    setStops(next);
  };
  return (
    <StudioDetailCard title={pt('stops')}>
      {currentPois?.failed ? (
        <p role="alert">
          {pt('stopPoisUnavailable')}{' '}
          <Button type="button" variant="tertiary" onClick={() => setPoiRequest({ ...poiRequest })}>
            {pt('loadStopPois')}
          </Button>
        </p>
      ) : null}
      <ol className="space-y-4">
        {stops.map((stop, index) => (
          <li key={stop.key}>
            <StationFields
              pt={pt}
              stop={stop}
              number={index + 1}
              onChange={(patch) => change(index, patch)}
            >
              <SearchableSelect
                id={`${stop.key}-poi`}
                label={pt('stopPoi')}
                value={stop.pointOfInterestId ?? ''}
                placeholder={pt('noStopPoi')}
                searchPlaceholder={pt('searchStopPoi')}
                describedBy={stop.pointOfInterestId ? `${stop.key}-poi-selection` : undefined}
                emptyText={pt(
                  poisLoading
                    ? 'stopPoisLoading'
                    : currentPois?.failed
                      ? 'stopPoisUnavailable'
                      : 'noStopPoiResults'
                )}
                clearLabel={stop.pointOfInterestId ? pt('clearStopPoi') : undefined}
                searchValue={poiRequest.search}
                onSearchValueChange={searchPois}
                options={poiOptions}
                selectedOption={
                  stop.pointOfInterestId &&
                  !poiOptions.some(({ value }) => value === stop.pointOfInterestId)
                    ? {
                        value: stop.pointOfInterestId,
                        label: poiLabel(stop.pointOfInterestId),
                      }
                    : null
                }
                disabled={disabled}
                onValueChange={(pointOfInterestId) => {
                  if (pointOfInterestId === morePlaces) {
                    keepSearchOnClose.current = true;
                    setPoiRequest((previous) => ({ ...previous, page: previous.page + 1 }));
                    return;
                  }
                  change(index, { pointOfInterestId });
                }}
              />
              {stop.pointOfInterestId ? (
                <span id={`${stop.key}-poi-selection`} className="sr-only">
                  {poiLabel(stop.pointOfInterestId)}
                </span>
              ) : null}
              <TourMediaFields
                pt={pt}
                instanceId={instanceId}
                existing={stop.stopImage}
                fieldPrefix={`${stop.key}-`}
                disabled={disabled}
                onChange={onImageChange}
              />
              {renderAudio?.(stop)}
              <StationActions
                pt={pt}
                first={index === 0 || swapBlocked(index, index - 1)}
                last={index === stops.length - 1 || swapBlocked(index, index + 1)}
                removeDisabled={lockedAudioStops?.has(stop.key) === true}
                moveUp={() => move(index, index - 1)}
                moveDown={() => move(index, index + 1)}
                remove={() => (stop.id ? setPendingRemoval(stop) : remove(stop))}
              />
            </StationFields>
          </li>
        ))}
      </ol>
      <Button
        type="button"
        variant="secondary"
        disabled={stops.length >= 200}
        onClick={() => setStops([...stops, createStop()])}
      >
        {pt('addStop')}
      </Button>
      {pendingRemoval && (
        <RemoveStationDialog
          pt={pt}
          stop={pendingRemoval}
          onClose={() => setPendingRemoval(undefined)}
          onRemove={remove}
        />
      )}
    </StudioDetailCard>
  );
}

function RemoveStationDialog({
  pt,
  stop,
  onClose,
  onRemove,
}: {
  pt: Translate;
  stop: Stop;
  onClose: () => void;
  onRemove: (stop: Stop) => void;
}) {
  return (
    <StudioConfirmDialog
      open
      title={pt('confirmRemoveStop')}
      description={pt('confirmRemoveStopDescription', { name: stop.name })}
      confirmLabel={pt('removeStop')}
      cancelLabel={pt('cancel')}
      onCancel={onClose}
      onConfirm={() => {
        onRemove(stop);
        onClose();
      }}
    />
  );
}
