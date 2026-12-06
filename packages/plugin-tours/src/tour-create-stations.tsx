import { type MainserverActingPrincipalType, type usePluginTranslation } from '@sva/plugin-sdk';
import { Button, StudioConfirmDialog, StudioDetailCard } from '@sva/studio-ui-react';
import { useState, type ReactNode } from 'react';

import { StationRows } from './tour-station-rows.js';
import { useStationPois } from './tour-station-places.js';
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

type StationsProps = {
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
};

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
}: StationsProps) {
  const [pendingRemoval, setPendingRemoval] = useState<Stop>();
  const pois = useStationPois(pt, stops, savedPoiLabels, principal, disabled);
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
      {pois.failed ? (
        <p role="alert">
          {pt('stopPoisUnavailable')}{' '}
          <Button type="button" variant="tertiary" onClick={pois.retry}>
            {pt('loadStopPois')}
          </Button>
        </p>
      ) : null}
      <StationRows
        pt={pt}
        stops={stops}
        pois={pois}
        disabled={disabled}
        instanceId={instanceId}
        renderAudio={renderAudio}
        lockedAudioStops={lockedAudioStops}
        onImageChange={onImageChange}
        swapBlocked={swapBlocked}
        onChange={change}
        onMove={move}
        onRemove={(stop) => (stop.id ? setPendingRemoval(stop) : remove(stop))}
      />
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
