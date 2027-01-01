import React from 'react';
import {
  getHostMapGeocodingConfig,
  readMapStylePreferenceKey,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  StudioMapStyleControl,
  useStudioLocationMap,
  useStudioMapStyle,
  type StudioLocationMapRuntime,
} from '@sva/studio-ui-react';

import { coordinate, site } from './station.js';
const mapCoordinate = (value: string, key: 'latitude' | 'longitude') => {
  const result = coordinate.pipe(site.shape[key]).safeParse(value);
  return result.success ? String(result.data) : undefined;
};
export function StationLocation({
  latitude,
  longitude,
  disabled,
  onChange,
}: {
  latitude: string;
  longitude: string;
  disabled: boolean;
  onChange: (point: { latitude: string; longitude: string }) => void;
}) {
  const pt = usePluginTranslation('measurement-stations');
  const t = usePluginTranslation('shared');
  const [error, setError] = React.useState<string | null>(null);
  const [runtime, setRuntime] = React.useState<StudioLocationMapRuntime | null>(null);
  const [style, setStyle] = React.useState('');
  React.useEffect(() => {
    let active = true;
    void getHostMapGeocodingConfig()
      .then(async (config) => {
        if (!active) return;
        if (config.killSwitchEnabled || !config.styleUrl) throw Error('map_disabled');
        const [maps, worker] = await Promise.all([
          import('maplibre-gl'),
          import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'),
          import('maplibre-gl/dist/maplibre-gl.css'),
        ]);
        if (active) {
          maps.setWorkerUrl(worker.default);
          setStyle(config.styleUrl);
          setRuntime(maps);
        }
      })
      .catch(() => {
        if (active) setError('map_unavailable');
      });
    return () => {
      active = false;
    };
  }, []);
  const key = React.useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readMapStylePreferenceKey,
    readMapStylePreferenceKey
  );
  const { styleUrl, chooseStyle } = useStudioMapStyle(style, key);
  const { containerRef } = useStudioLocationMap({
    runtime,
    styleUrl,
    latitude: mapCoordinate(latitude, 'latitude'),
    longitude: mapCoordinate(longitude, 'longitude'),
    onCoordinatesChange: (point) => {
      if (!disabled) onChange(point);
    },
    onError: setError,
  });
  return (
    <>
      {error && <p role="status">{pt('mapUnavailable')}</p>}
      {runtime && (
        <div className="relative" inert={disabled}>
          <div
            ref={containerRef}
            className="min-h-64 w-full overflow-hidden rounded-xl border border-border"
          />
          <StudioMapStyleControl t={t} styleUrl={styleUrl} onChange={chooseStyle} />
        </div>
      )}
    </>
  );
}
