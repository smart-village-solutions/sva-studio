import type { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, Input, StudioField, Textarea } from '@sva/studio-ui-react';
import type { ReactNode } from 'react';

import { TourMediaFields } from './tour-create-media.js';
import type { Stop } from './tour-create-stations.js';
import { StationPoiField, type useStationPois } from './tour-station-places.js';

type Translate = ReturnType<typeof usePluginTranslation>;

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

type StationRowsProps = {
  pt: Translate;
  stops: readonly Stop[];
  pois: ReturnType<typeof useStationPois>;
  disabled?: boolean;
  instanceId?: string;
  renderAudio?: (stop: Stop) => ReactNode;
  lockedAudioStops?: ReadonlySet<string>;
  onImageChange?: () => void;
  swapBlocked: (index: number, target: number) => boolean;
  onChange: (index: number, patch: Partial<Stop>) => void;
  onMove: (index: number, target: number) => void;
  onRemove: (stop: Stop) => void;
};

export function StationRows({
  pt,
  stops,
  pois,
  disabled,
  instanceId,
  renderAudio,
  lockedAudioStops,
  onImageChange,
  swapBlocked,
  onChange,
  onMove,
  onRemove,
}: StationRowsProps) {
  return (
    <ol className="space-y-4">
      {stops.map((stop, index) => (
        <li key={stop.key}>
          <StationFields
            pt={pt}
            stop={stop}
            number={index + 1}
            onChange={(patch) => onChange(index, patch)}
          >
            <StationPoiField
              pt={pt}
              stopKey={stop.key}
              selectedId={stop.pointOfInterestId}
              disabled={disabled}
              pois={pois}
              onChange={(pointOfInterestId) => onChange(index, { pointOfInterestId })}
            />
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
              moveUp={() => onMove(index, index - 1)}
              moveDown={() => onMove(index, index + 1)}
              remove={() => onRemove(stop)}
            />
          </StationFields>
        </li>
      ))}
    </ol>
  );
}
