import { publishSessionAccessSnapshot, resetSessionAccessSnapshot } from './session-access.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  readMapStylePreferenceKey,
  MapGeocodingClientError,
  geocodeHostMapAddress,
  getHostMapGeocodingConfig,
  resetHostMapGeocodingConfigCache,
  reverseGeocodeHostCoordinates,
  suggestHostMapAddresses,
} from './map-geocoding-client.js';
import { resolveMapGeocodingMessageKey, type MapGeocodingFeature } from './map-geocoding.js';

const suggestFeature: MapGeocodingFeature = {
  label: 'Suggest',
  coordinates: { latitude: 52.51, longitude: 13.4 },
  source: 'geoapify',
};

const geocodeFeature: MapGeocodingFeature = {
  label: 'Geocode',
  coordinates: { latitude: 52.52, longitude: 13.41 },
  source: 'geoapify',
};

const reverseFeature: MapGeocodingFeature = {
  label: 'Reverse',
  coordinates: { latitude: 52.5, longitude: 13.4 },
  source: 'geoapify',
};

describe('resolveMapGeocodingMessageKey', () => {
  it.each([
    [{ code: 'disabled' }, 'messages.locationGeocodeDisabled'],
    [{ code: 'invalid_config' }, 'messages.locationGeocodeDisabled'],
    [{ code: 'no_result' }, 'messages.locationGeocodeEmpty'],
    [{ code: 'rate_limited' }, 'messages.locationGeocodeRateLimited'],
    [{ code: 'timeout' }, 'messages.locationGeocodeTimeout'],
    [new Error('mainserver_timeout'), 'messages.locationGeocodeTimeout'],
    [{ code: 'forbidden' }, 'messages.locationGeocodeForbidden'],
    [{ code: 'unauthorized' }, 'messages.locationGeocodeUnauthorized'],
    [new MapGeocodingClientError('unauthorized', 'timeout'), 'messages.locationGeocodeUnauthorized'],
    [{ code: 403 }, 'messages.locationGeocodeError'],
    ['unexpected', 'messages.locationGeocodeError'],
  ] as const)('maps %j to %s', (error, expected) => {
    expect(resolveMapGeocodingMessageKey(error)).toBe(expected);
  });
});

describe('map geocoding client', () => {
  beforeEach(() => {
    resetHostMapGeocodingConfigCache();
  });

  it('deduplicates concurrent config reads and retries after a failed read', async () => {
    const config = {
      provider: 'geoapify' as const,
      styleUrl: 'https://tiles.example/styles/basic',
      autocompleteEnabled: true,
      geocodeEnabled: true,
      reverseGeocodeEnabled: true,
      killSwitchEnabled: false,
    };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValue(new Response(JSON.stringify(config), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getHostMapGeocodingConfig()).rejects.toThrow('temporary');
    const [first, second] = await Promise.all([
      getHostMapGeocodingConfig(),
      getHostMapGeocodingConfig(),
    ]);

    expect(first).toEqual(config);
    expect(second).toEqual(config);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it('logs request and response metadata in debug mode without exposing raw address data', async () => {
    const originalLocalStorage = globalThis.localStorage;
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);

    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => (key === 'sva:debug:map-geocoding' ? 'true' : null),
      },
    });

    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify(geocodeFeature), {
          status: 200,
          headers: { 'content-type': 'application/json; charset=utf-8' },
        })
    );

    try {
      await expect(
        geocodeHostMapAddress({
          fetch: fetchMock as never,
          address: { street: 'Musterstraße 1', city: 'Musterstadt' },
        })
      ).resolves.toEqual(geocodeFeature);

      expect(infoSpy).toHaveBeenCalledWith(
        '[map-geocoding]',
        'client request started',
        expect.objectContaining({
          operation: 'geocode',
          has_street: true,
          has_city: true,
        })
      );
      expect(infoSpy).toHaveBeenCalledWith(
        '[map-geocoding]',
        'client request completed',
        expect.objectContaining({
          operation: 'geocode',
          http_status: 200,
          content_type: 'application/json; charset=utf-8',
          source: 'geoapify',
          label_present: true,
        })
      );
    } finally {
      infoSpy.mockRestore();
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: originalLocalStorage,
      });
    }
  });

  it('loads the public host config over the stable iam route', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            provider: 'geoapify',
            styleUrl: 'https://tiles.example/styles/basic',
            autocompleteEnabled: true,
            geocodeEnabled: true,
            reverseGeocodeEnabled: false,
            killSwitchEnabled: false,
          }),
          { status: 200 }
        )
    );

    await expect(getHostMapGeocodingConfig({ fetch: fetchMock as never })).resolves.toEqual({
      provider: 'geoapify',
      styleUrl: 'https://tiles.example/styles/basic',
      autocompleteEnabled: true,
      geocodeEnabled: true,
      reverseGeocodeEnabled: false,
      killSwitchEnabled: false,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/map-geocoding/config',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('posts suggest, geocode, and reverse requests through deterministic host endpoints', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/suggest')) {
        return new Response(JSON.stringify([suggestFeature]), {
          status: 200,
        });
      }
      if (url.endsWith('/geocode')) {
        expect(JSON.parse(String(init?.body))).toEqual({
          street: 'Musterstraße',
          city: 'Musterstadt',
        });
        return new Response(JSON.stringify(geocodeFeature), {
          status: 200,
        });
      }
      return new Response(JSON.stringify(reverseFeature), { status: 200 });
    });

    await expect(
      suggestHostMapAddresses({ fetch: fetchMock as never, query: 'Musterstraße' })
    ).resolves.toEqual([suggestFeature]);
    await expect(
      geocodeHostMapAddress({
        fetch: fetchMock as never,
        address: { street: 'Musterstraße', city: 'Musterstadt' },
      })
    ).resolves.toEqual(geocodeFeature);
    await expect(
      reverseGeocodeHostCoordinates({
        fetch: fetchMock as never,
        coordinates: { latitude: 52.5, longitude: 13.4 },
      })
    ).resolves.toEqual(reverseFeature);
  });

  it('uses an extended client timeout for map geocoding requests', async () => {
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return new Response(JSON.stringify(geocodeFeature), {
        status: 200,
      });
    });

    try {
      await expect(
        geocodeHostMapAddress({
          fetch: fetchMock as never,
          address: { street: 'Musterstraße', city: 'Musterstadt' },
        })
      ).resolves.toEqual(geocodeFeature);

      expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 30_000);
    } finally {
      setTimeoutSpy.mockRestore();
    }
  });

  it('surfaces deterministic route errors as typed map geocoding client errors', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { code: 'disabled', message: 'disabled' },
            message: 'disabled',
          }),
          { status: 503 }
        )
    );

    await expect(
      suggestHostMapAddresses({ fetch: fetchMock as never, query: 'leer' })
    ).rejects.toEqual(new MapGeocodingClientError('disabled', 'disabled'));
  });

  it('logs failed debug requests with safe response metadata', async () => {
    const originalLocalStorage = globalThis.localStorage;
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => (key === 'sva:debug:map-geocoding' ? 'true' : null),
      },
    });

    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { code: 'rate_limited', message: 'Too many requests' },
          }),
          {
            status: 429,
            headers: { 'content-type': 'application/json' },
          }
        )
    );

    try {
      await expect(
        reverseGeocodeHostCoordinates({
          fetch: fetchMock as never,
          coordinates: { latitude: Number.NaN, longitude: 13.4 },
        })
      ).rejects.toEqual(new MapGeocodingClientError('rate_limited', 'Too many requests'));

      expect(warnSpy).toHaveBeenCalledWith(
        '[map-geocoding]',
        'client request failed',
        expect.objectContaining({
          operation: 'reverse_geocode',
          http_status: 429,
          content_type: 'application/json',
          error_code: 'rate_limited',
          error_message: 'Too many requests',
        })
      );
    } finally {
      warnSpy.mockRestore();
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: originalLocalStorage,
      });
    }
  });
});

describe('map style preference identity', () => {
  it('provides no shared fallback and isolates both tenant and account', () => {
    resetSessionAccessSnapshot();
    expect(readMapStylePreferenceKey()).toBeNull();
    const identity = {
      isResolved: true,
      subjectId: 'user-a',
      instanceId: 'tenant-a',
      permissionActions: [],
      assignedModules: [],
      roles: [],
    };
    publishSessionAccessSnapshot(identity);
    expect(readMapStylePreferenceKey()).toBe('sva:map-style:tenant-a:user-a');
    publishSessionAccessSnapshot({ ...identity, subjectId: 'user-b' });
    expect(readMapStylePreferenceKey()).toBe('sva:map-style:tenant-a:user-b');
    publishSessionAccessSnapshot({ ...identity, instanceId: 'tenant-b' });
    expect(readMapStylePreferenceKey()).toBe('sva:map-style:tenant-b:user-a');
    resetSessionAccessSnapshot();
  });
});
