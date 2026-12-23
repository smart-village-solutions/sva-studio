import { describe, expect, it } from 'vitest';

import { appConfigurationSaveSchema, type AppConfigurationSave } from '../app-configuration.js';
import {
  readAppConfigurationFields,
  reconcileAppConfiguration,
} from './app-configuration-reconciliation.js';

/** Object switch `settings.locationService` (contract, decision 12; general, decisions 3 and 4). */
const read = (raw: string) => {
  const fields = readAppConfigurationFields(raw, 'globalSettings');
  if (fields === null) throw new Error('unreadable configuration');
  return fields;
};
const withLocation = (value: unknown) =>
  JSON.stringify({ settings: { locationService: value, onboarding: true }, other: 1 });
const save = (
  raw: string,
  changes: AppConfigurationSave['changes'],
  overrides: Partial<AppConfigurationSave> = {}
) =>
  reconcileAppConfiguration(raw, read(raw), 'old', {
    id: '3',
    baselineRevision: 'old',
    baseline: read(raw),
    changes,
    ...overrides,
  });
const written = (result: ReturnType<typeof save>) => {
  if (result.status !== 'ready') throw new Error(`not ready: ${JSON.stringify(result)}`);
  return (JSON.parse(result.content) as { settings: { locationService?: unknown } }).settings
    .locationService;
};

describe('Reading an object switch', () => {
  it('keeps missing, null and false apart and shows each as off', () => {
    expect(read('{"settings":{}}').locationService).toEqual({ state: 'missing' });
    expect(read(withLocation(null)).locationService).toEqual({ state: 'null' });
    expect(read(withLocation(false)).locationService).toMatchObject({
      state: 'value',
      value: false,
    });
  });

  it('reads an object and true as on and anything else as unsupported', () => {
    expect(read(withLocation({})).locationService).toMatchObject({
      state: 'value',
      value: true,
      unknownContent: false,
    });
    expect(read(withLocation(true)).locationService).toMatchObject({ state: 'value', value: true });
    expect(read(withLocation('on')).locationService).toEqual({ state: 'unsupported' });
  });

  it('marks keys outside the register as unknown content', () => {
    expect(read(withLocation({ sortByDistance: false })).locationService).toMatchObject({
      unknownContent: true,
    });
    expect(
      read(withLocation({ showAlternativeLocationButton: true })).locationService
    ).toMatchObject({ unknownContent: false });
  });

  it('projects subfields as missing while the switch holds no object', () => {
    for (const value of [false, null, true])
      expect(read(withLocation(value)).alternativeLocation).toEqual({ state: 'missing' });
    expect(read('{"settings":{}}').alternativeLocation).toEqual({ state: 'missing' });
    expect(
      read(withLocation({ showAlternativeLocationButton: false })).alternativeLocation
    ).toEqual({ state: 'value', value: false });
  });
});

describe('Switching on', () => {
  it('writes an empty object when no subfield is set', () => {
    expect(written(save(withLocation(false), { locationService: { set: true } }))).toEqual({});
    expect(written(save('{"settings":{}}', { locationService: { set: true } }))).toEqual({});
  });

  it('writes the subfields set in the same request into the new object', () => {
    expect(
      written(
        save(withLocation(null), {
          locationService: { set: true },
          alternativeLocation: { set: false },
        })
      )
    ).toEqual({ showAlternativeLocationButton: false });
  });

  it('turns a stored true into an object on the first subfield change', () => {
    expect(written(save(withLocation(true), { alternativeLocation: { set: true } }))).toEqual({
      showAlternativeLocationButton: true,
    });
  });

  it('keeps a stored true when nothing changes', () => {
    const raw = withLocation(true);
    expect(save(raw, { locationService: { set: true } })).toEqual({
      status: 'ready',
      content: raw,
    });
  });

  it('accepts only on or off as a change, never a remove', () => {
    const baseline = read(withLocation({}));
    const parse = (change: unknown) =>
      appConfigurationSaveSchema.safeParse({
        id: '3',
        baselineRevision: 'old',
        baseline,
        changes: { locationService: change },
      }).success;
    expect(parse({ set: true })).toBe(true);
    expect(parse({ remove: true })).toBe(false);
    expect(parse(null)).toBe(false);
  });
});

describe('Switching off', () => {
  it('writes false and drops the known subfields', () => {
    expect(
      written(
        save(withLocation({ showAlternativeLocationButton: true }), {
          locationService: { set: false },
        })
      )
    ).toBe(false);
  });

  it('refuses to switch off an object with keys outside the register', () => {
    expect(
      save(withLocation({ sortByDistance: false }), { locationService: { set: false } })
    ).toEqual({
      status: 'invalid',
      errors: [{ field: 'locationService', code: 'switchOffUnknownContent' }],
    });
  });

  it('refuses to switch off and change subfields in one request', () => {
    expect(
      save(withLocation({}), {
        locationService: { set: false },
        alternativeLocation: { set: true },
      })
    ).toEqual({
      status: 'invalid',
      errors: [{ field: 'alternativeLocation', code: 'switchOffWithValues' }],
    });
  });

  it('refuses subfields while the switch is off', () => {
    for (const value of [false, null])
      expect(save(withLocation(value), { alternativeLocation: { set: true } })).toEqual({
        status: 'invalid',
        errors: [{ field: 'alternativeLocation', code: 'requiresEnabled' }],
      });
  });
});

describe('Conflicts of the switch group', () => {
  it('treats a foreign change inside the object as a conflict of every changed group field', () => {
    const loaded = withLocation({ showAlternativeLocationButton: false });
    const current = withLocation({ showAlternativeLocationButton: false, sortByDistance: false });
    expect(
      reconcileAppConfiguration(current, read(current), 'new', {
        id: '3',
        baselineRevision: 'old',
        baseline: read(loaded),
        changes: { alternativeLocation: { set: true } },
      })
    ).toEqual({ status: 'review', conflicts: ['alternativeLocation'] });
  });

  it('keeps the switch on when the editor keeps their change after a foreign switch-off (review #2602)', () => {
    const loaded = withLocation({ defaultAlternativePosition: { lat: 52, lng: 13 } });
    const current = withLocation(false);
    const input = {
      id: '3',
      baselineRevision: 'old',
      baseline: read(loaded),
      changes: { locationDefaultPosition: { set: { lat: 53, lng: 13 } } },
    };
    expect(reconcileAppConfiguration(current, read(current), 'new', input)).toEqual({
      status: 'review',
      conflicts: ['locationDefaultPosition'],
    });
    const kept = reconcileAppConfiguration(current, read(current), 'new', {
      ...input,
      reviewedRevision: 'new',
      choices: { locationService: 'studio', locationDefaultPosition: 'studio' },
    });
    expect(written(kept)).toEqual({ defaultAlternativePosition: { lat: 53, lng: 13 } });
  });

  it('leaves the switch off when the editor takes the Mainserver state', () => {
    const loaded = withLocation({ defaultAlternativePosition: { lat: 52, lng: 13 } });
    const current = withLocation(false);
    const result = reconcileAppConfiguration(current, read(current), 'new', {
      id: '3',
      baselineRevision: 'old',
      reviewedRevision: 'new',
      baseline: read(loaded),
      changes: { locationDefaultPosition: { set: { lat: 53, lng: 13 } } },
      choices: { locationService: 'mainserver', locationDefaultPosition: 'mainserver' },
    });
    expect(written(result)).toBe(false);
  });

  describe('„Meine Änderung“ restores the group as loaded (general, decision 35)', () => {
    const decide = (
      loaded: string,
      current: string,
      changes: AppConfigurationSave['changes'],
      choices: AppConfigurationSave['choices']
    ) =>
      reconcileAppConfiguration(current, read(current), 'new', {
        id: '3',
        baselineRevision: 'old',
        reviewedRevision: 'new',
        baseline: read(loaded),
        changes,
        choices,
      });
    const position = { locationDefaultPosition: { set: { lat: 53, lng: 13 } } };

    it('brings back the switch and the fields the row named after a foreign switch-off', () => {
      const loaded = withLocation({
        showAlternativeLocationButton: false,
        defaultAlternativePosition: { lat: 52, lng: 13 },
      });
      const result = decide(loaded, withLocation(false), position, {
        locationService: 'studio',
        alternativeLocation: 'studio',
        locationDefaultPosition: 'studio',
      });
      expect(written(result)).toEqual({
        showAlternativeLocationButton: false,
        defaultAlternativePosition: { lat: 53, lng: 13 },
      });
    });

    it('restores a foreign change of an unedited field, also back to no value', () => {
      const loaded = withLocation({ defaultAlternativePosition: { lat: 52, lng: 13 } });
      const current = withLocation({
        showAlternativeLocationButton: false,
        defaultAlternativePosition: { lat: 52, lng: 13 },
      });
      const choices = { alternativeLocation: 'studio', locationDefaultPosition: 'studio' } as const;
      expect(written(decide(loaded, current, position, choices))).toEqual({
        defaultAlternativePosition: { lat: 53, lng: 13 },
      });
    });

    it('leaves fields without their own choice at the Mainserver value', () => {
      const loaded = withLocation({ defaultAlternativePosition: { lat: 52, lng: 13 } });
      const current = withLocation({
        showAlternativeLocationButton: false,
        defaultAlternativePosition: { lat: 52, lng: 13 },
      });
      const result = decide(loaded, current, position, { locationDefaultPosition: 'studio' });
      expect(written(result)).toEqual({
        showAlternativeLocationButton: false,
        defaultAlternativePosition: { lat: 53, lng: 13 },
      });
    });

    it('restores nothing below a switch the editor turns off', () => {
      const loaded = withLocation({ defaultAlternativePosition: { lat: 52, lng: 13 } });
      const current = withLocation({ defaultAlternativePosition: { lat: 50, lng: 10 } });
      const result = decide(
        loaded,
        current,
        { locationService: { set: false } },
        { locationService: 'studio', locationDefaultPosition: 'studio' }
      );
      expect(written(result)).toBe(false);
    });
  });

  it('ignores foreign changes outside the object', () => {
    const loaded = withLocation({ showAlternativeLocationButton: false });
    const current = loaded.replace('"other":1', '"other":2');
    expect(
      reconcileAppConfiguration(current, read(current), 'new', {
        id: '3',
        baselineRevision: 'old',
        reviewedRevision: 'new',
        baseline: read(loaded),
        changes: { alternativeLocation: { set: true } },
      })
    ).toMatchObject({ status: 'ready' });
  });
});

describe('Subfields the studio cannot edit (review #2181)', () => {
  it('locks switching off while a subfield is unsupported, so its value is never lost', () => {
    const raw = withLocation({ defaultAlternativePosition: { lat: 52, lng: 13, zoom: 4 } });
    expect(read(raw).locationDefaultPosition).toEqual({ state: 'unsupported' });
    expect(read(raw).locationService).toMatchObject({ unknownContent: true });
    expect(save(raw, { locationService: { set: false } })).toEqual({
      status: 'invalid',
      errors: [{ field: 'locationService', code: 'switchOffUnknownContent' }],
    });
  });
});
