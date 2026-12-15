import { describe, expect, it } from 'vitest';
import { appConfigurationSaveSchema, type AppConfigurationSave } from '../app-configuration.js';
import {
  readAppConfigurationFields,
  reconcileAppConfiguration,
  validateAppConfigurationChanges,
} from './app-configuration-reconciliation.js';

// OpenSpec `add-app-places-configuration`, task 1.3.
const read = (raw: string) => readAppConfigurationFields(raw, 'globalSettings')!;
const stock =
  '{"settings":{"showOpeningTimes":true,"openingTimes":{"groupByWeekday":true,"style":"x"},"other":1},"widgets":[{"widget":"poi"}]}';
const request = (
  raw: string,
  changes: AppConfigurationSave['changes'],
  baseline = read(raw)
): AppConfigurationSave => ({ id: '3', baselineRevision: 'old', baseline, changes });
const save = (
  raw: string,
  changes: AppConfigurationSave['changes'],
  { baseline = read(raw), revision = 'old' }: { baseline?: AppConfigurationSave['baseline']; revision?: string } = {}
) => reconcileAppConfiguration(raw, read(raw), revision, request(raw, changes, baseline));
const content = (result: ReturnType<typeof save>) =>
  result.status === 'ready' ? JSON.parse(result.content) : result;

describe('Places fields', () => {
  it('projects missing values as missing, without a default', () => {
    expect(read('{"settings":{}}')).toMatchObject({
      placesOpenStatus: { state: 'missing' },
      placesGroupOpeningTimes: { state: 'missing' },
    });
    expect(read('{}').placesGroupOpeningTimes).toEqual({ state: 'missing' });
  });

  it('projects null as its own state', () => {
    const fields = read('{"settings":{"showOpeningTimes":null,"openingTimes":{"groupByWeekday":null}}}');
    expect(fields.placesOpenStatus).toEqual({ state: 'null' });
    expect(fields.placesGroupOpeningTimes).toEqual({ state: 'null' });
  });

  it('treats other types and a container that is no object as unsupported, without a write', () => {
    const typed = '{"settings":{"showOpeningTimes":1,"openingTimes":{"groupByWeekday":"false"}}}';
    expect(read(typed)).toMatchObject({
      placesOpenStatus: { state: 'unsupported' },
      placesGroupOpeningTimes: { state: 'unsupported' },
    });
    expect(save(typed, { placesOpenStatus: { set: false } })).toEqual({ status: 'unsupported' });
    for (const container of ['"weekdays"', 'null']) {
      const raw = `{"settings":{"openingTimes":${container}}}`;
      expect(read(raw).placesGroupOpeningTimes).toEqual({ state: 'unsupported' });
      expect(save(raw, { placesGroupOpeningTimes: { set: false } })).toEqual({
        status: 'unsupported',
      });
    }
  });

  it('changes only the switched key and keeps every other byte', () => {
    const result = save(stock, { placesOpenStatus: { set: false } });
    expect(result).toEqual({
      status: 'ready',
      content: stock.replace('"showOpeningTimes":true', '"showOpeningTimes":false'),
    });
  });

  it('creates the container when settings.openingTimes is missing', () => {
    const raw = '{"settings":{"other":1}}';
    expect(content(save(raw, { placesGroupOpeningTimes: { set: false } })).settings).toEqual({
      other: 1,
      openingTimes: { groupByWeekday: false },
    });
  });

  it('keeps unknown neighbours in settings and settings.openingTimes', () => {
    const result = content(save(stock, { placesGroupOpeningTimes: { set: false } }));
    expect(result.settings).toEqual({
      showOpeningTimes: true,
      openingTimes: { groupByWeekday: false, style: 'x' },
      other: 1,
    });
    expect(result.widgets).toEqual([{ widget: 'poi' }]);
  });

  it('accepts only { set } with a boolean: no reset and never null', () => {
    const remove = validateAppConfigurationChanges(
      request(stock, { placesOpenStatus: { remove: true } })
    );
    expect(remove).toEqual({
      status: 'invalid',
      errors: [{ field: 'placesOpenStatus', code: 'invalidValue' }],
    });
    for (const change of [{ set: null }, null, { set: 'false' }]) {
      expect(
        appConfigurationSaveSchema.safeParse({
          ...request(stock, {}),
          changes: { placesGroupOpeningTimes: change },
        }).success
      ).toBe(false);
    }
  });

  it('asks for a decision when another writer changed the same switch', () => {
    const loaded = read('{"settings":{}}');
    const foreign = '{"settings":{"showOpeningTimes":true}}';
    expect(save(foreign, { placesOpenStatus: { set: false } }, { baseline: loaded, revision: 'new' })).toEqual({
      status: 'review',
      conflicts: ['placesOpenStatus'],
    });
  });
});
