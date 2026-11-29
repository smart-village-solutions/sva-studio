export type MapGeocodingProvider = 'mapstick' | 'geoapify' | 'custom';

export type MapGeocodingCoordinates = Readonly<{
  latitude: number;
  longitude: number;
}>;

export type MapGeocodingAddressInput = Readonly<{
  query?: string;
  street?: string;
  zip?: string;
  city?: string;
  country?: string;
}>;

export type MapGeocodingFeature = Readonly<{
  label: string;
  coordinates: MapGeocodingCoordinates;
  street?: string;
  houseNumber?: string;
  postalCode?: string;
  city?: string;
  district?: string;
  county?: string;
  state?: string;
  country?: string;
  countryCode?: string;
  source: MapGeocodingProvider;
}>;

export type MapGeocodingRuntimeConfig = Readonly<{
  provider: MapGeocodingProvider;
  styleUrl: string;
  autocompleteEnabled: boolean;
  geocodeEnabled: boolean;
  reverseGeocodeEnabled: boolean;
  killSwitchEnabled: boolean;
}>;

type MapGeocodingMessageKey =
  | 'messages.locationGeocodeDisabled'
  | 'messages.locationGeocodeEmpty'
  | 'messages.locationGeocodeRateLimited'
  | 'messages.locationGeocodeTimeout'
  | 'messages.locationGeocodeForbidden'
  | 'messages.locationGeocodeUnauthorized'
  | 'messages.locationGeocodeError';

const readErrorCode = (error: unknown): string => {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return error instanceof Error ? error.message : '';
};

export const resolveMapGeocodingMessageKey = (error: unknown): MapGeocodingMessageKey => {
  switch (readErrorCode(error)) {
    case 'disabled':
    case 'invalid_config':
      return 'messages.locationGeocodeDisabled';
    case 'no_result':
      return 'messages.locationGeocodeEmpty';
    case 'rate_limited':
      return 'messages.locationGeocodeRateLimited';
    case 'timeout':
    case 'mainserver_timeout':
      return 'messages.locationGeocodeTimeout';
    case 'forbidden':
      return 'messages.locationGeocodeForbidden';
    case 'unauthorized':
      return 'messages.locationGeocodeUnauthorized';
    default:
      return 'messages.locationGeocodeError';
  }
};

export { mapstickResourcePath, mapstickStyleIds, type MapstickStyleId } from '@sva/core';
