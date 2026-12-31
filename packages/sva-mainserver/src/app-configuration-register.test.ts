import { describe, expect, it } from 'vitest';

import {
  appConfigurationGroupMembers,
  appConfigurationGroupOf,
  appConfigurationRegister,
  appConfigurationTarget,
  appConfigurationWritableFields,
  sameProjection,
  type AppConfigurationField,
} from './app-configuration-register.js';
import { appConfigurationSaveSchema } from './app-configuration.js';
import { validateAppConfigurationChanges } from './server/app-configuration-reconciliation.js';

const base = { id: '1', baselineRevision: 'r', baseline: {} };
const parses = (changes: unknown, choices?: unknown) =>
  appConfigurationSaveSchema.safeParse({ ...base, changes, ...(choices ? { choices } : {}) })
    .success;
const accepts = (field: AppConfigurationField, value: unknown) =>
  appConfigurationRegister[field].save.safeParse(value).success;

describe('Field register', () => {
  it('keeps every existing field unchanged', () => {
    expect(Object.keys(appConfigurationRegister).slice(0, 1)).toEqual(['tileTitleLines']);
    expect(Object.keys(appConfigurationRegister)).toEqual(
      expect.arrayContaining(['weatherAlerts', 'waterTemperatureUrl', 'waterTemperatureSecret'])
    );
    expect(appConfigurationRegister.waterTemperatureSecret).toMatchObject({
      kind: 'secret',
      plugin: 'weather',
      readAction: 'weather.appConfiguration.read',
      updateAction: 'weather.appConfiguration.update',
      minAppVersion: '3.0.0',
      removable: true,
    });
    expect(appConfigurationRegister.tileTitleLines).toMatchObject({
      plugin: 'application-workspace',
      readAction: 'application-workspace.settings.read',
    });
  });

  it('moves the alternative location to plugin app-general (contract, decision 1)', () => {
    expect(appConfigurationRegister.alternativeLocation).toMatchObject({
      document: 'globalSettings',
      path: ['settings', 'locationService', 'showAlternativeLocationButton'],
      plugin: 'app-general',
      readAction: 'app-general.appConfiguration.read',
      updateAction: 'app-general.appConfiguration.update',
      minAppVersion: '4.1.0',
      group: 'app-general.locationService',
      switchPath: ['settings', 'locationService'],
    });
    expect(appConfigurationRegister.locationService).toMatchObject({
      path: ['settings', 'locationService'],
      kind: 'objectSwitch',
      plugin: 'app-general',
      minAppVersion: '2.1.3',
      removable: false,
      group: 'app-general.locationService',
    });
  });

  it('registers the events fields for plugin events (Feldregister)', () => {
    expect(appConfigurationRegister.eventsSuggestionFormIntro).toMatchObject({
      document: 'globalSettings',
      path: ['sections', 'eventListIntro', 'formIntroText'],
      kind: 'htmlText',
      plugin: 'events',
      readAction: 'events.appConfiguration.read',
      updateAction: 'events.appConfiguration.update',
      minAppVersion: '4.0.3',
      group: 'events.suggestion',
    });
    expect(
      Object.fromEntries(
        (Object.keys(appConfigurationRegister) as AppConfigurationField[])
          .filter((field) => appConfigurationRegister[field].plugin === 'events')
          .map((field) => [field, appConfigurationRegister[field].minAppVersion])
      )
    ).toEqual({
      eventsCalendarToggle: '3.1.1',
      eventsCalendarSubList: '3.2.3',
      eventsCalendarDotCount: '3.2.3',
      eventsLimit: '3.2.6',
      eventsDetailNumToRender: '4.0.1',
      eventsDetailShowMoreLabel: '4.0.1',
      eventsIntroText: '3.1.3',
      eventsSuggestionButton: '4.0.3',
      eventsSuggestionTitle: '4.0.3',
      eventsSuggestionUrl: '4.0.3',
      eventsSuggestionFormIntro: '4.0.3',
      eventsCalendarSources: '5.0.0',
    });
  });

  it('keeps the read-only list out of changes and choices', () => {
    expect(appConfigurationWritableFields).not.toContain('eventsCalendarSources');
    expect(parses({ eventsCalendarSources: { remove: true } })).toBe(false);
    expect(parses({}, { eventsCalendarSources: 'studio' })).toBe(false);
  });

  it('rejects derived names anywhere in a request (contract, decision 1)', () => {
    expect(parses({ eventsHomeSectionHidden: { set: true } })).toBe(false);
    expect(parses({}, { eventsHomeSectionHidden: 'studio' })).toBe(false);
    expect(
      appConfigurationSaveSchema.safeParse({
        ...base,
        baseline: { eventsHomeSectionHidden: true },
        changes: {},
      }).success
    ).toBe(false);
  });

  it('accepts replaceHtml only on the HTML text field and never null', () => {
    expect(parses({ eventsSuggestionFormIntro: { set: 'Text', replaceHtml: true } })).toBe(true);
    expect(parses({ eventsSuggestionFormIntro: { remove: true, replaceHtml: true } })).toBe(true);
    expect(parses({ eventsSuggestionTitle: { set: 'x', replaceHtml: true } })).toBe(false);
    expect(parses({ eventsSuggestionFormIntro: null })).toBe(false);
    expect(parses({ eventsLimit: null })).toBe(false);
  });

  it('lets an unknown choice through the schema and answers it with invalid (contract, decision 5)', () => {
    const data = {
      ...base,
      baseline: { eventsSuggestionButton: { state: 'missing' } },
      changes: { eventsSuggestionButton: { set: 'side' } },
    };
    expect(appConfigurationSaveSchema.safeParse(data).success).toBe(true);
    expect(validateAppConfigurationChanges(appConfigurationSaveSchema.parse(data))).toEqual({
      status: 'invalid',
      errors: [{ field: 'eventsSuggestionButton', code: 'invalidValue' }],
    });
  });

  it('groups the five fields of "Veranstaltung melden" (decision 9)', () => {
    expect(appConfigurationGroupOf('eventsSuggestionUrl')).toBe('events.suggestion');
    expect(appConfigurationGroupOf('eventsLimit')).toBeUndefined();
    expect(appConfigurationGroupMembers('events.suggestion')).toEqual([
      'eventsIntroText',
      'eventsSuggestionButton',
      'eventsSuggestionTitle',
      'eventsSuggestionUrl',
      'eventsSuggestionFormIntro',
    ]);
  });

  it('applies the save rules of the spec', () => {
    expect([0, 1, 10, 11, 1.5].map((n) => accepts('eventsCalendarDotCount', n))).toEqual([
      false,
      true,
      true,
      false,
      false,
    ]);
    expect([0, 1, 50, 51].map((n) => accepts('eventsLimit', n))).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect([0, 1, 50, 51].map((n) => accepts('eventsDetailNumToRender', n))).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(accepts('eventsDetailShowMoreLabel', '   ')).toBe(false);
    expect(accepts('eventsDetailShowMoreLabel', 'x'.repeat(40))).toBe(true);
    expect(accepts('eventsDetailShowMoreLabel', 'x'.repeat(41))).toBe(false);
    expect(accepts('eventsSuggestionTitle', 'x'.repeat(41))).toBe(false);
    expect(accepts('eventsIntroText', 'x'.repeat(500))).toBe(true);
    expect(accepts('eventsIntroText', 'x'.repeat(501))).toBe(false);
    expect(accepts('eventsIntroText', '')).toBe(false);
    expect(accepts('eventsIntroText', ' \n ')).toBe(false);
    expect(accepts('eventsIntroText', ' Text mit Rand ')).toBe(true);
    expect(accepts('eventsSuggestionFormIntro', 'x'.repeat(1000))).toBe(true);
    expect(accepts('eventsSuggestionFormIntro', 'x'.repeat(1001))).toBe(false);
    expect(accepts('eventsSuggestionFormIntro', ' \n ')).toBe(false);
    expect(accepts('eventsSuggestionUrl', 'https://beispiel.de/melden')).toBe(true);
    expect(accepts('eventsSuggestionUrl', 'http://beispiel.de')).toBe(false);
    expect(accepts('eventsSuggestionUrl', 'https://nutzer:pw@beispiel.de')).toBe(false);
    expect(accepts('eventsSuggestionUrl', `https://beispiel.de/${'x'.repeat(2030)}`)).toBe(false);
    expect(accepts('eventsSuggestionButton', 'top')).toBe(true);
    expect(accepts('eventsSuggestionButton', '')).toBe(false);
  });

  it('accepts an address only when the parser reads the host as typed (weather, decision 30)', () => {
    for (const url of [
      'https:///evil.org',
      'https:////evil.org/x',
      'https://@evil.org',
      'https://:@evil.org',
      'https://exa\u00admple.org',
      'https://exa\u200bmple.org',
      'https://\uff45xample.org',
      'https://%65xample.org',
      'https://0x7f.1',
      'https://127.1',
      'https://example\u3002org',
      'https://example.org:99999/',
      'https://example.org:44a/',
      'https://evil.org@example.org:443/',
      // Look-alike or non-hostname characters (PR review): full-width m, quote, underscore.
      'https://\uff4dünchen.de',
      'https://a"b.example.org',
      'https://a_b.example.org',
    ]) {
      expect(accepts('eventsSuggestionUrl', url), url).toBe(false);
      expect(accepts('waterTemperatureUrl', url), url).toBe(false);
    }
    for (const url of [
      'https://Example.org/Pfad?a=1#x',
      'https://münchen.de/veranstaltungen',
      'https://127.0.0.1:8443/x',
      'https://example.org.',
      // Only the host must read as typed; a port, also a redundant one, is harmless (review finding).
      'https://example.org:443/',
      'https://example.org:08443/x',
      'https://[::1]:8443/x',
      'https://xn--mnchen-3ya.de/',
      'https://MÜNCHEN.de/',
    ]) {
      expect(accepts('eventsSuggestionUrl', url), url).toBe(true);
      expect(accepts('waterTemperatureUrl', url), url).toBe(true);
    }
  });

  it('normalises the target to what is written', () => {
    expect(appConfigurationTarget('eventsSuggestionFormIntro', { set: 'a\n\n b ' })).toEqual({
      state: 'value',
      value: 'a\nb',
      html: false,
    });
    expect(appConfigurationTarget('eventsLimit', { remove: true })).toEqual({ state: 'missing' });
    expect(appConfigurationTarget('eventsLimit', { set: 3 })).toEqual({ state: 'value', value: 3 });
    expect(appConfigurationTarget('waterTemperatureSecret', { set: 'k' })).toEqual({
      state: 'set',
    });
  });

  it('compares projections by value', () => {
    expect(sameProjection({ state: 'value', value: 1 }, { state: 'value', value: 1 })).toBe(true);
    // Like isDeepStrictEqual before: a field absent from the baseline is not "missing".
    expect(sameProjection(undefined, { state: 'missing' })).toBe(false);
    expect(sameProjection({ value: 1, state: 'value' }, { state: 'value', value: 1 })).toBe(true);
    expect(
      sameProjection(
        { state: 'value', value: 'a', html: true },
        { state: 'value', value: 'a', html: false }
      )
    ).toBe(false);
    expect(sameProjection({ state: 'value', value: ['a'] }, { state: 'value', value: ['a'] })).toBe(
      true
    );
  });
});
