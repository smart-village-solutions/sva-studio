import { describe, expect, it } from 'vitest';

import {
  readAppConfigurationDerived,
  readAppConfigurationFields,
} from './app-configuration-projection.js';

const readable = <T>(fields: T | null): T => {
  if (fields === null) throw new Error('unreadable configuration');
  return fields;
};
const events = (json: object) =>
  readable(readAppConfigurationFields(JSON.stringify(json), 'globalSettings'));

describe('Events projection (events, design "Belegter Bestand")', () => {
  it('separates missing, null and value per the spec table', () => {
    const fields = events({
      settings: {
        calendarToggle: null,
        eventCalendar: { dotCount: null, subList: null },
        eventDetail: { appointmentsShowMoreButton: null, numToRender: null },
      },
      sections: {
        limitEvents: null,
        eventListIntro: { introText: null, buttonTitle: null, url: '', formIntroText: null },
      },
    });
    expect(fields.eventsCalendarToggle).toEqual({ state: 'missing' });
    expect(fields.eventsCalendarSubList).toEqual({ state: 'missing' });
    expect(fields.eventsCalendarDotCount).toEqual({ state: 'null' });
    expect(fields.eventsLimit).toEqual({ state: 'null' });
    expect(fields.eventsDetailNumToRender).toEqual({ state: 'null' });
    expect(fields.eventsDetailShowMoreLabel).toEqual({ state: 'null' });
    expect(fields.eventsIntroText).toEqual({ state: 'missing' });
    expect(fields.eventsSuggestionButton).toEqual({ state: 'missing' });
    expect(fields.eventsSuggestionTitle).toEqual({ state: 'missing' });
    expect(fields.eventsSuggestionUrl).toEqual({ state: 'missing' });
    expect(fields.eventsSuggestionFormIntro).toEqual({ state: 'missing' });
    expect(fields.eventsCalendarSources).toEqual({ state: 'missing' });
  });

  it('projects values without checking bounds (contract, decision 6)', () => {
    const fields = events({
      settings: { calendarToggle: true, eventCalendar: { dotCount: 99 } },
      sections: {
        limitEvents: 0,
        eventListIntro: { url: 'http://alt.de', buttonTitle: 'x'.repeat(60) },
      },
    });
    expect(fields.eventsCalendarToggle).toEqual({ state: 'value', value: true });
    expect(fields.eventsCalendarDotCount).toEqual({ state: 'value', value: 99 });
    expect(fields.eventsLimit).toEqual({ state: 'value', value: 0 });
    expect(fields.eventsSuggestionUrl).toEqual({ state: 'value', value: 'http://alt.de' });
    expect(fields.eventsSuggestionTitle).toEqual({ state: 'value', value: 'x'.repeat(60) });
  });

  it('projects an unknown button type as unsupported (decision 10)', () => {
    const button = (value: unknown) =>
      events({ sections: { eventListIntro: { buttonType: value } } }).eventsSuggestionButton;
    expect(button('')).toEqual({ state: 'unsupported' });
    expect(button('side')).toEqual({ state: 'unsupported' });
    expect(button(1)).toEqual({ state: 'unsupported' });
    expect(button('top')).toEqual({ state: 'value', value: 'top' });
    expect(button('bottom-floating')).toEqual({ state: 'value', value: 'bottom-floating' });
  });

  it('projects the form intro as text with its HTML flag (decision 5)', () => {
    const intro = (value: unknown) =>
      events({ sections: { eventListIntro: { formIntroText: value } } }).eventsSuggestionFormIntro;
    expect(intro('<p>a</p><p>b</p>')).toEqual({ state: 'value', value: 'a\nb', html: false });
    expect(intro('<p><a href="x">L</a></p>')).toEqual({
      state: 'value',
      value: '<p><a href="x">L</a></p>',
      html: true,
    });
    expect(intro(3)).toEqual({ state: 'unsupported' });
  });

  it('lists the generic types of the calendar sources and marks malformed lists unsupported', () => {
    const sources = (value: unknown) =>
      events({ settings: { eventCalendar: { genericItemEventSources: value } } })
        .eventsCalendarSources;
    expect(
      sources([
        { genericType: 'ConstructionSite', filterTypes: ['a'] },
        { genericType: 'Noticeboard' },
      ])
    ).toEqual({ state: 'value', value: ['ConstructionSite', 'Noticeboard'] });
    expect(sources([])).toEqual({ state: 'value', value: [] });
    expect(sources({ genericType: 'x' })).toEqual({ state: 'unsupported' });
    expect(sources([{ filterTypes: [] }])).toEqual({ state: 'unsupported' });
    expect(sources([{ genericType: 3 }])).toEqual({ state: 'unsupported' });
    expect(sources([null])).toEqual({ state: 'unsupported' });
  });

  it('keeps every existing field as before', () => {
    const fields = readable(
      readAppConfigurationFields(
        '{"settings":{"weather":{"showAlerts":null},"waterTemperature":{"serverUrl":"","authSecret":"k"}}}',
        'globalSettings'
      )
    );
    expect(fields.weatherAlerts).toEqual({ state: 'null' });
    expect(fields.waterTemperatureUrl).toEqual({ state: 'missing' });
    expect(fields.waterTemperatureSecret).toEqual({ state: 'set' });
    expect(readAppConfigurationFields('[]', 'globalSettings')).toBeNull();
  });
});

describe('Derived read fields (contract, decision 1)', () => {
  const derive = {
    eventsHomeSectionHidden: (json: unknown) =>
      (json as { sections?: { showEvents?: unknown } }).sections?.showEvents === false,
  };
  const derived = (json: object) =>
    readAppConfigurationDerived(JSON.stringify(json), 'globalSettings', derive);

  it('computes each derived field of the document from the raw text', () => {
    expect(derived({ sections: { showEvents: false } })).toEqual({ eventsHomeSectionHidden: true });
    expect(derived({ sections: { showEvents: true } })).toEqual({ eventsHomeSectionHidden: false });
    expect(derived({})).toEqual({ eventsHomeSectionHidden: false });
  });

  it('gives nothing for an unreadable file or another document', () => {
    expect(readAppConfigurationDerived('[]', 'globalSettings', derive)).toEqual({});
    expect(readAppConfigurationDerived('{}', 'voucherHome', derive)).toEqual({});
  });
});
