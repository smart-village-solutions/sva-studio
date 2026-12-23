import { describe, expect, it } from 'vitest';

import { appConfigurationRestoring } from '../app-configuration-restore.js';
import type { AppConfigurationSave } from '../app-configuration.js';
import {
  changedAppConfigurationMinimums,
  readAppConfigurationFields,
  reconcileAppConfiguration,
} from './app-configuration-reconciliation.js';

/** „Meine Änderung“ restores a group as loaded (contract, decision 24; general, decision 35). */
const read = (raw: string) => {
  const fields = readAppConfigurationFields(raw, 'globalSettings');
  if (fields === null) throw new Error('unreadable configuration');
  return fields;
};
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
const content = (result: ReturnType<typeof decide>) => {
  if (result.status !== 'ready') throw new Error(`not ready: ${JSON.stringify(result)}`);
  return JSON.parse(result.content) as {
    settings: { locationService?: unknown };
    sections?: { eventListIntro?: Record<string, unknown> };
  };
};
const withLocation = (value: unknown) =>
  JSON.stringify({ settings: { locationService: value, onboarding: true } });
const position = { locationDefaultPosition: { set: { lat: 53, lng: 13 } } };

describe('Groups that restore', () => {
  it('leaves other modules as before: a stale choice never rewrites the Events form intro', () => {
    const intro = (eventListIntro: object) =>
      JSON.stringify({ settings: {}, sections: { eventListIntro } });
    const loaded = intro({
      buttonType: 'bottom-floating',
      buttonTitle: 'Alt',
      formIntroText: '<p><b>Fett</b></p>',
    });
    const current = intro({
      buttonType: 'bottom-floating',
      buttonTitle: 'Anders',
      formIntroText: '<p>Neu</p>',
    });
    const result = decide(
      loaded,
      current,
      { eventsSuggestionTitle: { set: 'Mein Titel' } },
      { eventsSuggestionTitle: 'studio', eventsSuggestionFormIntro: 'studio' }
    );
    expect(content(result).sections?.eventListIntro).toEqual({
      buttonType: 'bottom-floating',
      buttonTitle: 'Mein Titel',
      formIntroText: '<p>Neu</p>',
    });
  });

  it('leaves other modules as before: a plain field with a stale choice keeps the Mainserver value', () => {
    const intro = (eventListIntro: object) =>
      JSON.stringify({ settings: {}, sections: { eventListIntro } });
    const loaded = intro({
      buttonType: 'bottom-floating',
      buttonTitle: 'Alt',
      formIntroText: '<p>Text</p>',
    });
    const current = intro({
      buttonType: 'bottom-floating',
      buttonTitle: 'Anders',
      formIntroText: '<p>Neu</p>',
    });
    const result = decide(
      loaded,
      current,
      { eventsSuggestionFormIntro: { set: 'Hallo' } },
      { eventsSuggestionFormIntro: 'studio', eventsSuggestionTitle: 'studio' }
    );
    expect(content(result).sections?.eventListIntro).toEqual({
      buttonType: 'bottom-floating',
      buttonTitle: 'Anders',
      formIntroText: '<p>Hallo</p>',
    });
  });

  it('never restores a value in another form than loaded (HTML stock)', () => {
    expect(
      appConfigurationRestoring('eventsSuggestionFormIntro', {
        state: 'value',
        value: '<p><b>Fett</b></p>',
        html: true,
      } as never)
    ).toBeUndefined();
  });
});

describe('Restoring the location group', () => {
  it('keeps the Mainserver value when the loaded one breaks the save rules', () => {
    const loaded = withLocation({
      showAlternativeLocationButton: false,
      defaultAlternativePosition: { lat: 0, lng: 0 },
    });
    const current = withLocation(false);
    const result = decide(
      loaded,
      current,
      { alternativeLocation: { set: true } },
      {
        locationService: 'studio',
        alternativeLocation: 'studio',
        locationDefaultPosition: 'studio',
      }
    );
    expect(content(result).settings.locationService).toEqual({
      showAlternativeLocationButton: true,
    });
  });

  it('switches back on for a kept subfield also without a choice on the switch', () => {
    const loaded = withLocation({ showAlternativeLocationButton: true });
    const result = decide(loaded, withLocation(false), position, {
      alternativeLocation: 'studio',
      locationDefaultPosition: 'studio',
    });
    expect(content(result).settings.locationService).toEqual({
      showAlternativeLocationButton: true,
      defaultAlternativePosition: { lat: 53, lng: 13 },
    });
  });

  it('counts restored fields for the minimum app version (contract, decision 7)', () => {
    const input = {
      id: '3',
      baselineRevision: 'old',
      baseline: {},
      changes: position,
    } as AppConfigurationSave;
    expect(changedAppConfigurationMinimums(input)).toEqual(['2.3.0']);
    expect(
      changedAppConfigurationMinimums({
        ...input,
        choices: { locationDefaultPosition: 'studio', alternativeLocation: 'studio' },
      }).sort()
    ).toEqual(['2.1.3', '2.3.0', '4.1.0']);
  });
});
