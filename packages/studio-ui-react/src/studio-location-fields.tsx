import * as React from 'react';
import { StudioField, StudioFieldGroup } from './studio-form-fields.js';
import { Input } from './input.js';
import { useStudioLocationMap, type StudioLocationMapInput } from './studio-location-map.js';
import { StudioMapStyleControl, useStudioMapStyle } from './studio-map-style.js';

export function StudioLocationMap({
  runtime,
  styleUrl,
  preferenceKey,
  mapT,
  latitude,
  longitude,
  onCoordinatesChange,
  onError,
  disabled,
}: StudioLocationMapInput &
  Readonly<{
    preferenceKey: Parameters<typeof useStudioMapStyle>[1];
    mapT: React.ComponentProps<typeof StudioMapStyleControl>['t'];
    disabled?: boolean;
  }>) {
  const mapStyle = useStudioMapStyle(styleUrl, preferenceKey);

  const { containerRef } = useStudioLocationMap({
    runtime,
    styleUrl: mapStyle.styleUrl,
    latitude,
    longitude,
    onCoordinatesChange,
    onError,
  });

  return (
    <div className="relative" inert={disabled}>
      <div
        ref={containerRef}
        className="min-h-[320px] w-full overflow-hidden rounded-lg border border-border/70"
      />
      <StudioMapStyleControl
        t={mapT}
        styleUrl={mapStyle.styleUrl}
        onChange={mapStyle.chooseStyle}
        disabled={!runtime}
      />
    </div>
  );
}

export function StudioCoordinateFields({
  latitude,
  longitude,
  onLatitudeChange,
  onLongitudeChange,
  latitudeLabel,
  longitudeLabel,
  idPrefix,
  required,
  maxLength,
  createMode,
  summary,
}: Readonly<{
  latitude: string;
  longitude: string;
  onLatitudeChange: (value: string) => void;
  onLongitudeChange: (value: string) => void;
  latitudeLabel: string;
  longitudeLabel: string;
  idPrefix: string;
  required?: boolean;
  maxLength?: number;
  createMode?: boolean;
  summary: string;
}>) {
  return (
    <details open={createMode ? undefined : true}>
      <summary hidden={!createMode}>{summary}</summary>
      <StudioFieldGroup columns={2}>
        <StudioField required={required} id={idPrefix + '-latitude'} label={latitudeLabel}>
          <Input
            id={idPrefix + '-latitude'}
            required={required}
            maxLength={maxLength}
            value={latitude}
            onChange={(event) => onLatitudeChange(event.target.value)}
          />
        </StudioField>
        <StudioField required={required} id={idPrefix + '-longitude'} label={longitudeLabel}>
          <Input
            id={idPrefix + '-longitude'}
            required={required}
            maxLength={maxLength}
            value={longitude}
            onChange={(event) => onLongitudeChange(event.target.value)}
          />
        </StudioField>
      </StudioFieldGroup>
    </details>
  );
}
