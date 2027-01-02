import {
  readMapStylePreferenceKey,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import * as React from 'react';
import { useFormContext } from 'react-hook-form';
import { StudioLocationMap } from '@sva/studio-ui-react';

import { loadPoiLocationMapRuntime, type PoiMapLibreModule } from './poi.location-map.runtime.js';

export function PoiLocationMap({
  styleUrl,
  latitude,
  longitude,
  onCoordinatesChange,
  onError,
}: Readonly<{
  styleUrl: string;
  latitude?: string;
  longitude?: string;
  onCoordinatesChange: (coordinates: Readonly<{ latitude: string; longitude: string }>) => void;
  onError: (message: string | null) => void;
}>) {
  const [runtime, setRuntime] = React.useState<PoiMapLibreModule | null>(null);

  React.useEffect(() => {
    let active = true;

    void loadPoiLocationMapRuntime()
      .then((nextRuntime) => {
        if (!active) {
          return;
        }
        setRuntime(nextRuntime);
      })
      .catch(() => {
        if (!active) {
          return;
        }
        onError('map_error');
      });

    return () => {
      active = false;
    };
  }, [onError]);

  const preferenceKey = React.useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readMapStylePreferenceKey,
    readMapStylePreferenceKey
  );
  const readOnly = useFormContext()?.formState.disabled;
  return (
    <div inert={readOnly}>
      <StudioLocationMap
        runtime={runtime}
        styleUrl={styleUrl}
        preferenceKey={preferenceKey}
        mapT={usePluginTranslation('shared')}
        latitude={latitude}
        longitude={longitude}
        onCoordinatesChange={onCoordinatesChange}
        onError={onError}
      />
    </div>
  );
}
