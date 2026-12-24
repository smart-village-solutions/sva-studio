import { describe, expect, it } from 'vitest';
import { appConfigurationSaveSchema, type AppConfigurationSave } from '../app-configuration.js';
import {
  changedAppConfigurationFields,
  readAppConfigurationFields,
  reconcileAppConfiguration,
  validateAppConfigurationChanges,
} from './app-configuration-reconciliation.js';
import { readWaterTemperatureTarget } from './app-configuration-water-temperature.js';

const read = (raw: string) => {
  const fields = readAppConfigurationFields(raw, 'globalSettings');
  if (fields === null) throw new Error('unreadable configuration');
  return fields;
};
const original =
  '{"settings":{"locationService":{"showAlternativeLocationButton":false}},"appDesignSystem":{"serviceTiles":{"numberOfLines":2}},"foreign":[9007199254740993,null,false],"other":1}';
const baseline = read(original);
const input: AppConfigurationSave = {
  id: '3',
  baselineRevision: 'old',
  baseline,
  changes: { tileTitleLines: { set: 4 } },
};
const compare = (raw: string, revision: string, overrides: Partial<AppConfigurationSave> = {}) =>
  reconcileAppConfiguration(raw, read(raw), revision, { ...input, ...overrides });

describe('App configuration reconciliation', () => {
  it('preserves raw values outside the changed path', () => {
    expect(compare(original, 'old')).toEqual({
      status: 'ready',
      content: original.replace('"numberOfLines":2', '"numberOfLines":4'),
    });
  });

  it('warns before applying a disjoint edit to the current record', () => {
    const current = original.replace('Button":false', 'Button":true');
    expect(compare(current, 'new')).toEqual({ status: 'review', conflicts: [] });
    expect(compare(current, 'new', { reviewedRevision: 'new' })).toEqual({
      status: 'ready',
      content: current.replace('"numberOfLines":2', '"numberOfLines":4'),
    });
  });

  it('requires an explicit decision per conflict and ties it to the reviewed revision', () => {
    const current = original.replace('"numberOfLines":2', '"numberOfLines":3');
    expect(compare(current, 'new')).toEqual({ status: 'review', conflicts: ['tileTitleLines'] });
    expect(
      compare(current, 'new', {
        reviewedRevision: 'another',
        choices: { tileTitleLines: 'studio' },
      })
    ).toEqual({ status: 'review', conflicts: ['tileTitleLines'] });
    expect(
      compare(current, 'new', {
        reviewedRevision: 'new',
        choices: { tileTitleLines: 'mainserver' },
      })
    ).toEqual({ status: 'ready', content: current });
    expect(
      compare(current, 'new', { reviewedRevision: 'new', choices: { tileTitleLines: 'studio' } })
    ).toEqual({
      status: 'ready',
      content: current.replace('"numberOfLines":3', '"numberOfLines":4'),
    });
  });

  it('removes a key with { remove: true } and never accepts null as a change', () => {
    const removed = compare(original, 'old', { changes: { tileTitleLines: { remove: true } } });
    expect(removed.status === 'ready' && read(removed.content).tileTitleLines).toEqual({
      state: 'missing',
    });
    expect(
      appConfigurationSaveSchema.safeParse({ ...input, changes: { tileTitleLines: null } }).success
    ).toBe(false);
  });

  it('projects missing, null, unsupported and value states and checks only the type', () => {
    const fields = read(
      '{"settings":{"locationService":{"showAlternativeLocationButton":null}},"appDesignSystem":{"serviceTiles":{"numberOfLines":0}}}'
    );
    expect(fields.alternativeLocation).toEqual({ state: 'null' });
    expect(fields.tileTitleLines).toEqual({ state: 'value', value: 0 });
    expect(read('{}').tileTitleLines).toEqual({ state: 'missing' });
    expect(
      read('{"appDesignSystem":{"serviceTiles":{"numberOfLines":"2"}}}').tileTitleLines
    ).toEqual({ state: 'unsupported' });
  });

  it('treats a duplicate key as unsupported and an unreadable file as null', () => {
    const duplicate = original.replace('"numberOfLines":2', '"numberOfLines":2,"numberOfLines":3');
    expect(compare(duplicate, 'new')).toEqual({ status: 'unsupported' });
    expect(readAppConfigurationFields('{"x":1,}', 'globalSettings')).toBeNull();
    expect(readAppConfigurationFields('[]', 'globalSettings')).toBeNull();
    // A duplicate key off every field's path leaves the file readable (module contract, design 6).
    expect(readAppConfigurationFields('{"a":1,"a":2}', 'globalSettings')).not.toBeNull();
  });

  it('projects only the fields of the given document', () => {
    expect(readAppConfigurationFields('{}', 'otherDocument')).toEqual({});
    // A tile list document needs a list as root (vouchers, `voucherHome`).
    expect(readAppConfigurationFields('{}', 'voucherHome')).toBeNull();
  });
});

describe('Location services are never switched on by a subfield (general, decision 4)', () => {
  const save = (raw: string, changes: AppConfigurationSave['changes']) =>
    reconcileAppConfiguration(raw, read(raw), 'old', { ...input, baseline: read(raw), changes });

  it('refuses a subfield on a file without settings.locationService and writes nothing', () => {
    expect(save('{"settings":{"onboarding":true}}', { alternativeLocation: { set: false } })).toEqual(
      { status: 'invalid', errors: [{ field: 'alternativeLocation', code: 'requiresEnabled' }] }
    );
  });
});

describe('Module rules only for changed plugins', () => {
  it('keeps replaceHtml through validation (events, decision 5)', () => {
    const html = JSON.stringify({
      sections: {
        eventListIntro: {
          buttonType: 'bottom-floating',
          buttonTitle: 'Melden',
          formIntroText: '<p><a href="https://x.de">L</a></p>',
        },
      },
    });
    const result = validateAppConfigurationChanges({
      id: '3',
      baselineRevision: 'old',
      baseline: read(html),
      changes: { eventsSuggestionFormIntro: { set: 'Neu', replaceHtml: true } },
    });
    expect(result).toMatchObject({
      status: 'valid',
      input: { changes: { eventsSuggestionFormIntro: { set: 'Neu', replaceHtml: true } } },
    });
  });

  it('leaves an existing empty container untouched on unrelated saves', () => {
    const raw =
      '{"sections":{"eventListIntro":{}},"appDesignSystem":{"serviceTiles":{"numberOfLines":2}}}';
    expect(
      reconcileAppConfiguration(raw, read(raw), 'old', { ...input, baseline: read(raw) })
    ).toEqual({ status: 'ready', content: raw.replace('"numberOfLines":2', '"numberOfLines":4') });
  });
});

describe('Field groups (contract, decision 10; events, decision 9)', () => {
  const raw = JSON.stringify({
    sections: {
      eventListIntro: {
        introText: 'Hinweis',
        buttonType: 'top',
        buttonTitle: 'Melden',
        url: 'https://a.de',
      },
    },
  });
  const groupInput = (overrides: Partial<AppConfigurationSave> = {}): AppConfigurationSave => ({
    id: '3',
    baselineRevision: 'old',
    baseline: read(raw),
    changes: { eventsSuggestionTitle: { set: 'Jetzt melden' }, eventsIntroText: { set: 'Neu' } },
    ...overrides,
  });
  const foreign = raw.replace('"Melden"', '"Fremd"');
  const reconcile = (content: string, revision: string, overrides?: Partial<AppConfigurationSave>) =>
    reconcileAppConfiguration(content, read(content), revision, groupInput(overrides));

  it('lists every changed field of a group when one of them conflicts', () => {
    expect(reconcile(foreign, 'new')).toEqual({
      status: 'review',
      conflicts: ['eventsIntroText', 'eventsSuggestionTitle'],
    });
  });

  it('rejects different choices inside one group without a write', () => {
    expect(
      reconcile(foreign, 'new', {
        reviewedRevision: 'new',
        choices: { eventsSuggestionTitle: 'studio', eventsIntroText: 'mainserver' },
      })
    ).toEqual({ status: 'rejected', reason: 'groupChoiceMismatch' });
  });

  it('rejects split choices inside a group even without a conflict', () => {
    expect(
      reconcile(raw, 'old', {
        changes: { eventsSuggestionTitle: { set: 'Jetzt melden' } },
        choices: { eventsSuggestionTitle: 'studio', eventsSuggestionUrl: 'mainserver' },
      })
    ).toEqual({ status: 'rejected', reason: 'groupChoiceMismatch' });
  });

  it('drops all changes of the group with "Stand im Mainserver"', () => {
    expect(
      reconcile(foreign, 'new', {
        reviewedRevision: 'new',
        choices: { eventsSuggestionTitle: 'mainserver', eventsIntroText: 'mainserver' },
      })
    ).toEqual({ status: 'ready', content: foreign });
  });

  it('applies the whole group with "Meine Änderung"', () => {
    expect(
      reconcile(foreign, 'new', {
        reviewedRevision: 'new',
        choices: { eventsSuggestionTitle: 'studio', eventsIntroText: 'studio' },
      })
    ).toEqual({
      status: 'ready',
      content: foreign.replace('"Fremd"', '"Jetzt melden"').replace('"Hinweis"', '"Neu"'),
    });
  });

  it('keeps fields outside a group decided one by one', () => {
    const current = original.replace('"numberOfLines":2', '"numberOfLines":3');
    expect(
      compare(current, 'new', {
        changes: { tileTitleLines: { set: 4 }, alternativeLocation: { set: true } },
      })
    ).toEqual({ status: 'review', conflicts: ['tileTitleLines'] });
  });
});

describe('Validation of changed values', () => {
  it('answers events values outside their rules with invalid at the field', () => {
    expect(
      validateAppConfigurationChanges({
        id: '1',
        baselineRevision: 'r',
        baseline: read('{}'),
        changes: {
          eventsCalendarDotCount: { set: 11 },
          eventsSuggestionUrl: { set: 'https://u:p@a.de' },
          eventsSuggestionFormIntro: { set: 'x'.repeat(1001) },
        },
      })
    ).toEqual({
      status: 'invalid',
      errors: [
        { field: 'eventsCalendarDotCount', code: 'invalidValue' },
        { field: 'eventsSuggestionUrl', code: 'invalidValue' },
        { field: 'eventsSuggestionFormIntro', code: 'invalidValue' },
      ],
    });
  });

  const validate = (changes: AppConfigurationSave['changes'], base = baseline) =>
    validateAppConfigurationChanges({ ...input, baseline: base, changes });

  it('answers a changed value outside its bounds with invalid', () => {
    expect(validate({ tileTitleLines: { set: 0 } })).toEqual({
      status: 'invalid',
      errors: [{ field: 'tileTitleLines', code: 'invalidValue' }],
    });
  });

  it('does not check an unchanged stored value outside the bounds', () => {
    const stored = read('{"appDesignSystem":{"serviceTiles":{"numberOfLines":0}}}');
    expect(
      validate({ tileTitleLines: { set: 0 }, alternativeLocation: { set: true } }, stored).status
    ).toBe('valid');
    expect(
      changedAppConfigurationFields({
        ...input,
        baseline: stored,
        changes: { tileTitleLines: { set: 0 } },
      })
    ).toEqual([]);
  });

  it('refuses to reset a switch', () => {
    const stored = read('{"settings":{"weather":{"showAlerts":true}}}');
    expect(validate({ weatherAlerts: { remove: true } }, stored)).toEqual({
      status: 'invalid',
      errors: [{ field: 'weatherAlerts', code: 'invalidValue' }],
    });
  });

  it('accepts only absolute https addresses without credentials up to 2048 characters', () => {
    const empty = read('{}');
    const url = (value: string) => validate({ waterTemperatureUrl: { set: value } }, empty).status;
    expect(url('http://water.example')).toBe('invalid');
    expect(url('/relative')).toBe('invalid');
    expect(url('https://user:pass@water.example')).toBe('invalid');
    expect(url(`https://water.example/${'a'.repeat(2048)}`)).toBe('invalid');
    expect(url('https://water.example/api')).toBe('valid');
    expect(url(' HTTPS://water.example/api ')).toBe('valid');
  });

  it('refuses addresses the URL parser would store differently from what it checks', () => {
    const empty = read('{}');
    const url = (value: string) => validate({ waterTemperatureUrl: { set: value } }, empty).status;
    for (const value of [
      'https:water.example',
      'https:/water.example',
      'https://water\t.example',
      'https://water.example/a b',
      'https://water.example/a\nb',
      'https://water.example\\api',
      'https://water.example/\u007f',
    ])
      expect(url(value), value).toBe('invalid');
  });

  it('accepts keys of 1 to 1024 visible ASCII characters with spaces only inside', () => {
    const empty = read('{}');
    const key = (value: string) => validate({ waterTemperatureSecret: { set: value } }, empty);
    expect(key('a\nb')).toEqual({
      status: 'invalid',
      errors: [{ field: 'waterTemperatureSecret', code: 'invalidValue' }],
    });
    expect(key('a\rb').status).toBe('invalid');
    expect(key('k'.repeat(1025)).status).toBe('invalid');
    expect(key('k'.repeat(1024)).status).toBe('valid');
    expect(key('Bearer abc-123_!~').status).toBe('valid');
    for (const value of ['abc€123', 'schlüssel', 'k\u0085', ' k', 'k ', '   '])
      expect(key(value).status).toBe('invalid');
  });
});

describe('Weather fields', () => {
  const key = 'sekret-123';
  const weather = `{"settings":{"weather":{"showAlerts":false,"unit":"c"},"waterTemperature":{"serverUrl":"https://water.example/api","authSecret":"${key}","extra":1}},"widgets":[{"widget":"water"}],"other":true}`;
  const save = (
    raw: string,
    changes: AppConfigurationSave['changes'],
    extra: Partial<AppConfigurationSave> = {},
    revision = 'old'
  ) =>
    reconcileAppConfiguration(raw, read(raw), revision, {
      id: '3',
      baselineRevision: 'old',
      baseline: read(raw),
      changes,
      ...extra,
    });
  const content = (result: ReturnType<typeof save>) =>
    result.status === 'ready' ? JSON.parse(result.content) : result;

  it('creates missing containers and keeps every other byte', () => {
    const raw = '{"settings":{"other":1}, "x" : [1,2]}';
    const result = save(raw, { weatherAlerts: { set: true } });
    expect(result.status).toBe('ready');
    expect(result.status === 'ready' && result.content).toContain('"x" : [1,2]');
    expect(content(result).settings).toEqual({ other: 1, weather: { showAlerts: true } });
  });

  it('keeps unknown neighbours and the widget list unchanged', () => {
    const result = save(weather, { weatherAlerts: { set: true } });
    expect(content(result).settings.weather).toEqual({ showAlerts: true, unit: 'c' });
    expect(content(result).settings.waterTemperature.extra).toBe(1);
    expect(result.status === 'ready' && result.content).toContain('"widgets":[{"widget":"water"}]');
  });

  it('removes only the leaf key and keeps empty containers', () => {
    const keyOnly = `{"settings":{"waterTemperature":{"authSecret":"${key}"}}}`;
    expect(content(save(keyOnly, { waterTemperatureSecret: { remove: true } })).settings).toEqual({
      waterTemperature: {},
    });
  });

  it('treats a non-object container or a duplicate key as unsupported', () => {
    const scalar = '{"settings":{"weather":"on"}}';
    expect(read(scalar).weatherAlerts).toEqual({ state: 'unsupported' });
    expect(save(scalar, { weatherAlerts: { set: true } })).toEqual({ status: 'unsupported' });
    const duplicate = weather.replace('"showAlerts":false', '"showAlerts":false,"showAlerts":true');
    expect(save(duplicate, { weatherAlerts: { set: true } })).toEqual({ status: 'unsupported' });
    // A duplicate key elsewhere leaves the other fields readable and writable.
    const unrelated = `{"foo":1,"foo":2,${weather.slice(1)}`;
    expect(read(unrelated).weatherAlerts).toEqual(read(weather).weatherAlerts);
    expect(
      content(save(unrelated, { weatherAlerts: { set: true } })).settings.weather.showAlerts
    ).toBe(true);
  });

  it('never projects the secret value', () => {
    const fields = read(weather);
    expect(fields.waterTemperatureSecret).toEqual({ state: 'set' });
    expect(JSON.stringify(fields)).not.toContain(key);
    expect(read('{}').waterTemperatureSecret).toEqual({ state: 'missing' });
  });

  it('projects empty and null address and key as missing and removes such a key', () => {
    for (const blank of ['""', 'null']) {
      const raw = `{"settings":{"waterTemperature":{"serverUrl":${blank},"authSecret":${blank}}}}`;
      expect(read(raw).waterTemperatureUrl).toEqual({ state: 'missing' });
      expect(read(raw).waterTemperatureSecret).toEqual({ state: 'missing' });
      expect(
        content(save(raw, { waterTemperatureSecret: { remove: true } })).settings.waterTemperature
      ).toEqual({ serverUrl: JSON.parse(blank) });
    }
  });

  it('removes a stored empty key and a newly sent key when the address is cleared', () => {
    const blankKey =
      '{"settings":{"waterTemperature":{"serverUrl":"https://water.example","authSecret":""}}}';
    expect(content(save(blankKey, { waterTemperatureUrl: { remove: true } })).settings).toEqual({
      waterTemperature: {},
    });
    expect(
      content(
        save(weather, {
          waterTemperatureUrl: { remove: true },
          waterTemperatureSecret: { set: 'neu' },
        })
      ).settings.waterTemperature
    ).toEqual({ extra: 1 });
  });

  it('writes nothing when a removed path no longer exists', () => {
    const raw = '{"settings":{}}';
    expect(
      save(raw, { waterTemperatureUrl: { remove: true } }, { baseline: read(weather) })
    ).toEqual({ status: 'ready', content: raw });
    expect(save('{}', { waterTemperatureSecret: { remove: true } })).toEqual({
      status: 'ready',
      content: '{}',
    });
  });

  it('replaces the secret and reports a conflict whenever the revision changed', () => {
    expect(
      content(save(weather, { waterTemperatureSecret: { set: 'neu' } })).settings.waterTemperature
        .authSecret
    ).toBe('neu');
    expect(save(weather, { waterTemperatureSecret: { set: 'neu' } }, {}, 'new')).toEqual({
      status: 'review',
      conflicts: ['waterTemperatureSecret'],
    });
    expect(
      save(
        weather,
        { waterTemperatureSecret: { set: 'neu' } },
        { reviewedRevision: 'new', choices: { waterTemperatureSecret: 'mainserver' } },
        'new'
      )
    ).toEqual({ status: 'ready', content: weather });
  });

  it('removes the key alone, also while the address stays', () => {
    expect(
      content(save(weather, { waterTemperatureSecret: { remove: true } })).settings.waterTemperature
    ).toEqual({ serverUrl: 'https://water.example/api', extra: 1 });
  });

  it('clears address and key together', () => {
    expect(
      content(
        save(weather, {
          waterTemperatureUrl: { remove: true },
          waterTemperatureSecret: { remove: true },
        })
      ).settings.waterTemperature
    ).toEqual({ extra: 1 });
  });

  it('removes the key with the address even when only the address removal is sent', () => {
    expect(
      content(save(weather, { waterTemperatureUrl: { remove: true } })).settings.waterTemperature
    ).toEqual({ extra: 1 });
  });

  it('never writes an unreadable stored key, so its address stays as it is', () => {
    const unreadable = '{"settings":{"waterTemperature":{"serverUrl":"https://water.example/api","authSecret":42}}}';
    const invalid = {
      status: 'invalid',
      errors: [{ field: 'waterTemperatureSecret', code: 'secretUnreadable' }],
    };
    expect(read(unreadable).waterTemperatureSecret).toEqual({ state: 'unsupported' });
    expect(save(unreadable, { waterTemperatureUrl: { remove: true } })).toEqual(invalid);
    expect(save(unreadable, { waterTemperatureUrl: { set: 'https://other.example' } })).toEqual(
      invalid
    );
    expect(content(save(unreadable, { weatherAlerts: { set: true } })).settings.waterTemperature).toEqual({
      serverUrl: 'https://water.example/api',
      authSecret: 42,
    });
  });

  it('saves an address without a key', () => {
    expect(
      content(save('{}', { waterTemperatureUrl: { set: 'https://water.example' } })).settings
    ).toEqual({ waterTemperature: { serverUrl: 'https://water.example' } });
  });

  it('never sends a stored key to a new address', () => {
    const invalid = {
      status: 'invalid',
      errors: [{ field: 'waterTemperatureSecret', code: 'addressNeedsNewSecret' }],
    };
    expect(save(weather, { waterTemperatureUrl: { set: 'https://other.example' } })).toEqual(
      invalid
    );
    expect(
      content(
        save(weather, {
          waterTemperatureUrl: { set: 'https://other.example' },
          waterTemperatureSecret: { remove: true },
        })
      ).settings.waterTemperature
    ).toEqual({ serverUrl: 'https://other.example', extra: 1 });
    // The combination also counts after the conflict decisions.
    expect(
      save(
        weather,
        {
          waterTemperatureUrl: { set: 'https://other.example' },
          waterTemperatureSecret: { set: 'n' },
        },
        {
          reviewedRevision: 'new',
          choices: { waterTemperatureUrl: 'studio', waterTemperatureSecret: 'mainserver' },
        },
        'new'
      )
    ).toEqual(invalid);
  });

  it('never sends a new key to an address another writer set since loading', () => {
    const loaded = read(weather.replace('https://water.example/api', 'https://loaded.example'));
    const newKey = (choice: 'studio' | 'mainserver') =>
      save(
        weather,
        { waterTemperatureSecret: { set: 'neu' } },
        { baseline: loaded, reviewedRevision: 'new', choices: { waterTemperatureSecret: choice } },
        'new'
      );
    expect(newKey('studio')).toEqual({
      status: 'invalid',
      errors: [{ field: 'waterTemperatureSecret', code: 'addressChanged' }],
    });
    expect(newKey('mainserver')).toEqual({ status: 'ready', content: weather });
  });

  it('changes the alerts alone even with an invalid stored address', () => {
    const raw = '{"settings":{"waterTemperature":{"serverUrl":"http://old","authSecret":"k"}}}';
    expect(content(save(raw, { weatherAlerts: { set: true } })).settings.waterTemperature).toEqual({
      serverUrl: 'http://old',
      authSecret: 'k',
    });
  });

  it('rejects changes to fields missing from the caller baseline', () => {
    const visible: Partial<ReturnType<typeof read>> = { ...read(weather) };
    delete visible.weatherAlerts;
    expect(
      reconcileAppConfiguration(weather, read(weather), 'old', {
        id: '3',
        baselineRevision: 'old',
        baseline: visible,
        changes: { weatherAlerts: { set: true } },
      })
    ).toEqual({ status: 'unsupported' });
  });

  it('reads the stored water temperature target for the server-side check', () => {
    expect(readWaterTemperatureTarget(weather)).toEqual({
      url: 'https://water.example/api',
      secret: key,
    });
    expect(readWaterTemperatureTarget('{}')).toEqual({ url: undefined, secret: undefined });
    expect(
      readWaterTemperatureTarget(
        '{"settings":{"waterTemperature":{"serverUrl":"","authSecret":""}}}'
      )
    ).toEqual({ url: undefined, secret: undefined });
  });
});
