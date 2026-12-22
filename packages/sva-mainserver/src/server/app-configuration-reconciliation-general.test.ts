import { describe, expect, it } from 'vitest';

import type { AppConfigurationSave } from '../app-configuration.js';
import {
  readAppConfigurationFields,
  reconcileAppConfiguration,
  validateAppConfigurationChanges,
} from './app-configuration-reconciliation.js';

/** Allgemein, tab „Standort“ and the intro switch (OpenSpec `add-app-general-configuration`). */
const read = (raw: string) => {
  const fields = readAppConfigurationFields(raw, 'globalSettings');
  if (fields === null) throw new Error('unreadable configuration');
  return fields;
};
const stored = JSON.stringify({
  settings: {
    locationService: {
      sortByDistance: false,
      tours: { initialMapMinZoom: 9 },
      defaultAlternativePosition: { lat: 52.1, lng: 13.2 },
    },
  },
});
const request = (raw: string, changes: AppConfigurationSave['changes']): AppConfigurationSave => ({
  id: '3',
  baselineRevision: 'old',
  baseline: read(raw),
  changes,
});
const save = (raw: string, changes: AppConfigurationSave['changes']) => {
  const validated = validateAppConfigurationChanges(request(raw, changes));
  if (validated.status === 'invalid') return validated;
  return reconcileAppConfiguration(raw, read(raw), 'old', validated.input);
};
const settingsOf = (result: ReturnType<typeof save>) => {
  if (result.status !== 'ready') throw new Error(`not ready: ${JSON.stringify(result)}`);
  return (JSON.parse(result.content) as { settings: Record<string, unknown> }).settings;
};

describe('Fallback location (general, decision 5)', () => {
  it('reads the pair and treats other keys in it as unsupported', () => {
    expect(read(stored).locationDefaultPosition).toEqual({
      state: 'value',
      value: { lat: 52.1, lng: 13.2 },
    });
    expect(
      read(stored.replace('"lng":13.2', '"lng":13.2,"zoom":4')).locationDefaultPosition
    ).toEqual({ state: 'unsupported' });
    expect(read(stored.replace('"lng":13.2', '"lng":"13.2"')).locationDefaultPosition).toEqual({
      state: 'unsupported',
    });
  });

  it('writes both values and keeps sortByDistance, tours and unknown keys', () => {
    const settings = settingsOf(
      save(stored, { locationDefaultPosition: { set: { lat: -33.5, lng: 151.25 } } })
    );
    expect(settings.locationService).toEqual({
      sortByDistance: false,
      tours: { initialMapMinZoom: 9 },
      defaultAlternativePosition: { lat: -33.5, lng: 151.25 },
    });
  });

  it('refuses values outside the bounds, 0 and a single value', () => {
    for (const set of [
      { lat: 90.5, lng: 13 },
      { lat: 52, lng: -180.5 },
      { lat: 0, lng: 13 },
      { lat: 52, lng: 0 },
      { lat: 52 },
    ])
      expect(save(stored, { locationDefaultPosition: { set } as never })).toEqual({
        status: 'invalid',
        errors: [{ field: 'locationDefaultPosition', code: 'invalidValue' }],
      });
  });

  it('removes the whole key without leaving an empty object', () => {
    const settings = settingsOf(save(stored, { locationDefaultPosition: { remove: true } }));
    expect(settings.locationService).toEqual({
      sortByDistance: false,
      tours: { initialMapMinZoom: 9 },
    });
  });
});

describe('Intro switch (general, decision 6)', () => {
  it('writes settings.onboarding and cannot be reset', () => {
    expect(settingsOf(save(stored, { onboarding: { set: true } })).onboarding).toBe(true);
    const withIntro = stored.replace('"settings":{', '"settings":{"onboarding":true,');
    expect(save(withIntro, { onboarding: { remove: true } })).toEqual({
      status: 'invalid',
      errors: [{ field: 'onboarding', code: 'invalidValue' }],
    });
  });
});
