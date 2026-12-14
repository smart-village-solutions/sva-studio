import { describe, expect, it } from 'vitest';

import type { AppConfigurationSave } from '../app-configuration.js';
import {
  changedAppConfigurationFields,
  readAppConfigurationFields,
  reconcileAppConfiguration,
} from './app-configuration-reconciliation.js';

const read = (raw: string) => {
  const fields = readAppConfigurationFields(raw, 'globalSettings');
  if (fields === null) throw new Error('unreadable configuration');
  return fields;
};
const run = (
  raw: string,
  changes: AppConfigurationSave['changes'],
  current = raw,
  extra: Partial<AppConfigurationSave> = {}
) =>
  reconcileAppConfiguration(current, read(current), raw === current ? 'r' : 'r2', {
    id: '1',
    baselineRevision: 'r',
    baseline: read(raw),
    changes,
    ...extra,
  });
const written = (result: ReturnType<typeof run>) => {
  if (result.status !== 'ready') throw new Error(JSON.stringify(result));
  return JSON.parse(result.content);
};
const intro = (value: object, sections: object = {}) =>
  JSON.stringify({
    sections: {
      showEvents: true,
      headlineEvents: 'Veranstaltungen',
      buttonEvents: 'Alle',
      eventDetailTitle: 'x',
      eventListIntro: value,
      ...sections,
    },
    settings: {
      eventCalendar: {
        genericItemEventSources: [{ genericType: 'A', filterTypes: ['b'], filterStatuses: ['c'] }],
        foo: 1,
      },
    },
  });

describe('Events: keys per choice (decision 4)', () => {
  it('writes "Über der Liste" with a link and no form intro', () => {
    const result = written(
      run(intro({}), {
        eventsSuggestionButton: { set: 'top' },
        eventsSuggestionTitle: { set: 'Melden' },
        eventsSuggestionUrl: { set: 'https://a.de/m' },
      })
    );
    expect(result.sections.eventListIntro).toEqual({
      buttonType: 'top',
      buttonTitle: 'Melden',
      url: 'https://a.de/m',
    });
  });

  it('removes the link but keeps the form intro for "Formular in der App"', () => {
    const raw = intro({ buttonType: 'top', buttonTitle: 'M', url: 'https://a.de' });
    const result = written(
      run(raw, {
        eventsSuggestionButton: { set: 'bottom-floating' },
        eventsSuggestionUrl: { remove: true },
        eventsSuggestionFormIntro: { set: 'Hallo' },
      })
    );
    expect(result.sections.eventListIntro).toEqual({
      buttonType: 'bottom-floating',
      buttonTitle: 'M',
      formIntroText: '<p>Hallo</p>',
    });
  });

  it('"Kein Button" removes all four keys and the then empty eventListIntro', () => {
    const raw = intro({ buttonType: 'top', buttonTitle: 'M', url: 'https://a.de' });
    const result = written(
      run(raw, {
        eventsSuggestionButton: { remove: true },
        eventsSuggestionTitle: { remove: true },
        eventsSuggestionUrl: { remove: true },
      })
    );
    expect(result.sections).not.toHaveProperty('eventListIntro');
  });

  it('"Kein Button" also removes keys stored as null or ""', () => {
    const raw = intro({ buttonType: 'top', buttonTitle: null, url: '' });
    const result = written(run(raw, { eventsSuggestionButton: { remove: true } }));
    expect(result.sections).not.toHaveProperty('eventListIntro');
  });

  it('"Kein Button" keeps the hint text', () => {
    const raw = intro({ introText: 'H', buttonType: 'top', buttonTitle: 'M', url: 'https://a.de' });
    expect(
      written(run(raw, { eventsSuggestionButton: { remove: true } })).sections.eventListIntro
    ).toEqual({ introText: 'H' });
    const nullish = intro({ introText: 'H', buttonType: 'top', buttonTitle: null, url: '' });
    expect(
      written(run(nullish, { eventsSuggestionButton: { remove: true } })).sections.eventListIntro
    ).toEqual({ introText: 'H' });
  });

  it('removes eventListIntro when the last value goes, also with a null leftover (decision 7)', () => {
    expect(
      written(run(intro({ introText: 'H' }), { eventsIntroText: { remove: true } })).sections
    ).not.toHaveProperty('eventListIntro');
    expect(
      written(
        run(intro({ introText: 'H', buttonTitle: null }), { eventsIntroText: { remove: true } })
      ).sections
    ).not.toHaveProperty('eventListIntro');
  });

  it('keeps eventListIntro when an unknown neighbour stays', () => {
    const raw = intro({ introText: 'H', custom: 1 });
    expect(
      written(run(raw, { eventsIntroText: { remove: true } })).sections.eventListIntro
    ).toEqual({ custom: 1 });
  });

  it('leaves an existing empty eventListIntro alone when other fields change', () => {
    const raw = intro({});
    const result = run(raw, { eventsCalendarDotCount: { set: 3 } });
    expect(result.status === 'ready' && result.content).toContain('"eventListIntro":{}');
  });

  it('answers "Über der Liste" without a link with invalid and writes nothing', () => {
    expect(
      run(intro({}), {
        eventsSuggestionButton: { set: 'top' },
        eventsSuggestionTitle: { set: 'M' },
      })
    ).toEqual({
      status: 'invalid',
      errors: [{ field: 'eventsSuggestionUrl', code: 'buttonNeedsUrl' }],
    });
  });

  it('answers a button without a title with invalid', () => {
    expect(
      run(intro({}), {
        eventsSuggestionButton: { set: 'bottom-floating' },
      })
    ).toEqual({
      status: 'invalid',
      errors: [{ field: 'eventsSuggestionTitle', code: 'missingRequired' }],
    });
  });

  it('answers a link together with a form intro with invalid', () => {
    const raw = intro({ buttonType: 'bottom-floating', buttonTitle: 'M', url: 'https://a.de' });
    expect(run(raw, { eventsSuggestionFormIntro: { set: 'Hallo' } })).toEqual({
      status: 'invalid',
      errors: [{ field: 'eventsSuggestionFormIntro', code: 'invalidValue' }],
    });
  });

  it('checks the merged result: a foreign url removal makes a title change invalid', () => {
    const raw = intro({ buttonType: 'top', buttonTitle: 'M', url: 'https://a.de' });
    const current = intro({ buttonType: 'top', buttonTitle: 'M' });
    expect(
      run(raw, { eventsSuggestionTitle: { set: 'Neu' } }, current, { reviewedRevision: 'r2' })
    ).toEqual({
      status: 'invalid',
      errors: [{ field: 'eventsSuggestionUrl', code: 'buttonNeedsUrl' }],
    });
  });

  it('does not check when the merged result writes no button key', () => {
    // Another writer already set the same title and removed the link.
    const raw = intro({ buttonType: 'top', buttonTitle: 'M', url: 'https://a.de' });
    const current = intro({ buttonType: 'top', buttonTitle: 'Neu' });
    expect(
      run(raw, { eventsSuggestionTitle: { set: 'Neu' } }, current, { reviewedRevision: 'r2' })
    ).toEqual({ status: 'ready', content: current });
  });

  it('does not block other fields with an invalid stock (decision 10)', () => {
    const raw = intro({ buttonType: 'top', buttonTitle: 'x'.repeat(60), url: 'http://alt.de' });
    expect(
      written(run(raw, { eventsCalendarDotCount: { set: 3 } })).settings.eventCalendar.dotCount
    ).toBe(3);
    expect(written(run(raw, { eventsIntroText: { set: 'Neu' } })).sections.eventListIntro.url).toBe(
      'http://alt.de'
    );
    expect(
      written(
        run(intro({ buttonType: 'top', buttonTitle: 'M' }), { eventsIntroText: { set: 'Neu' } })
      ).sections.eventListIntro
    ).toEqual({ buttonType: 'top', buttonTitle: 'M', introText: 'Neu' });
  });

  it('does not block other fields with a legacy button without type', () => {
    const raw = intro({ buttonTitle: 'Melden', url: 'https://a.de' });
    expect(
      written(run(raw, { eventsCalendarDotCount: { set: 3 } })).sections.eventListIntro
    ).toEqual({ buttonTitle: 'Melden', url: 'https://a.de' });
  });

  it('refuses changes to the button group while the button type is unknown', () => {
    const raw = intro({ buttonType: '' });
    expect(run(raw, { eventsSuggestionButton: { set: 'top' } })).toEqual({ status: 'unsupported' });
  });

  it('"Kein Button" never removes an unreadable follower: it answers unsupported (contract)', () => {
    for (const stock of [
      { buttonType: 'top', buttonTitle: 'M', url: 42 },
      { buttonType: 'bottom-floating', buttonTitle: 5 },
      { buttonType: 'bottom-floating', buttonTitle: 'M', formIntroText: { a: 1 } },
    ]) {
      expect(run(intro(stock), { eventsSuggestionButton: { remove: true } })).toEqual({
        status: 'unsupported',
      });
    }
  });

  it('refuses any change to the button group while one of its values is unreadable (PR review)', () => {
    const cases: [object, AppConfigurationSave['changes']][] = [
      [
        { buttonType: 'bottom-floating', buttonTitle: 'M', formIntroText: 42 },
        { eventsSuggestionUrl: { set: 'https://a.de' } },
      ],
      [
        { buttonType: 'bottom-floating', buttonTitle: 'M', formIntroText: 42 },
        { eventsSuggestionTitle: { set: 'Neu' } },
      ],
      [
        { buttonType: 'top', buttonTitle: 5, url: 'https://a.de' },
        { eventsSuggestionUrl: { set: 'https://b.de' } },
      ],
      [
        { buttonType: 'top', buttonTitle: 'M', url: 42 },
        { eventsSuggestionButton: { set: 'bottom-floating' } },
      ],
    ];
    for (const [stock, changes] of cases)
      expect(run(intro(stock), changes), JSON.stringify([stock, changes])).toEqual({
        status: 'unsupported',
      });
    // Fields outside the group still save.
    const raw = intro({ introText: 'H', buttonType: 'top', buttonTitle: 'M', url: 42 });
    expect(written(run(raw, { eventsIntroText: { set: 'Neu' } })).sections.eventListIntro).toEqual({
      introText: 'Neu',
      buttonType: 'top',
      buttonTitle: 'M',
      url: 42,
    });
  });

  it('keeps eventListIntro with an unknown button type "" when the hint text goes (decision 10)', () => {
    const raw = intro({ introText: 'H', buttonType: '' });
    expect(
      written(run(raw, { eventsIntroText: { remove: true } })).sections.eventListIntro
    ).toEqual({ buttonType: '' });
  });
});

describe('Events: form intro HTML (decision 5)', () => {
  const html = intro({
    buttonType: 'bottom-floating',
    buttonTitle: 'M',
    formIntroText: '<p><a href="x">L</a></p>',
  });

  it('escapes text into paragraphs', () => {
    const raw = intro({ buttonType: 'bottom-floating', buttonTitle: 'M' });
    expect(
      written(run(raw, { eventsSuggestionFormIntro: { set: 'Tipps <b>& Hinweise</b>' } })).sections
        .eventListIntro.formIntroText
    ).toBe('<p>Tipps &lt;b&gt;&amp; Hinweise&lt;/b&gt;</p>');
  });

  it('writes nothing for unchanged multi-line text', () => {
    const raw = intro({
      buttonType: 'bottom-floating',
      buttonTitle: 'M',
      formIntroText: '<p>a</p><p>b</p>',
    });
    const input = {
      id: '1',
      baselineRevision: 'r',
      baseline: read(raw),
      changes: { eventsSuggestionFormIntro: { set: 'a\n\nb ' } },
    };
    expect(changedAppConfigurationFields(input)).toEqual([]);
    expect(run(raw, input.changes)).toEqual({ status: 'ready', content: raw });
  });

  it('refuses to overwrite or remove HTML stock without replaceHtml', () => {
    for (const change of [{ set: 'Neu' }, { remove: true as const }])
      expect(run(html, { eventsSuggestionFormIntro: change })).toEqual({
        status: 'invalid',
        errors: [{ field: 'eventsSuggestionFormIntro', code: 'htmlReplaceRequired' }],
      });
  });

  it('refuses "Kein Button" over HTML stock without the confirmation', () => {
    expect(
      run(html, {
        eventsSuggestionButton: { remove: true },
        eventsSuggestionTitle: { remove: true },
      })
    ).toEqual({
      status: 'invalid',
      errors: [{ field: 'eventsSuggestionFormIntro', code: 'htmlReplaceRequired' }],
    });
  });

  it('replaces or removes HTML stock with replaceHtml', () => {
    expect(
      written(run(html, { eventsSuggestionFormIntro: { set: 'Neu', replaceHtml: true } })).sections
        .eventListIntro.formIntroText
    ).toBe('<p>Neu</p>');
    const none = written(
      run(html, {
        eventsSuggestionButton: { remove: true },
        eventsSuggestionTitle: { remove: true },
        eventsSuggestionFormIntro: { remove: true, replaceHtml: true },
      })
    );
    expect(none.sections).not.toHaveProperty('eventListIntro');
  });

  it('keeps HTML stock byte-equal when other fields change', () => {
    const result = run(html, { eventsLimit: { set: 20 } });
    expect(result.status === 'ready' && result.content).toContain(
      '"formIntroText":"<p><a href=\\"x\\">L</a></p>"'
    );
  });
});

describe('Events: preserved neighbours', () => {
  it('keeps home-screen keys, eventDetailTitle and the calendar sources byte-equal', () => {
    const raw = intro({});
    const result = run(raw, { eventsCalendarSubList: { set: true }, eventsLimit: { set: 20 } });
    expect(result.status).toBe('ready');
    const content = (result as { content: string }).content;
    expect(content).toContain(
      '"showEvents":true,"headlineEvents":"Veranstaltungen","buttonEvents":"Alle","eventDetailTitle":"x"'
    );
    expect(content).toContain(
      '"genericItemEventSources":[{"genericType":"A","filterTypes":["b"],"filterStatuses":["c"]}],"foo":1'
    );
  });

  it('creates eventCalendar when subList is set and the container is missing', () => {
    const raw = JSON.stringify({ settings: {} });
    expect(
      written(run(raw, { eventsCalendarSubList: { set: true } })).settings.eventCalendar
    ).toEqual({ subList: true });
  });

  it('removes a number stored as null only with { remove: true }', () => {
    const raw = JSON.stringify({ settings: { eventDetail: { numToRender: null, x: 1 } } });
    expect(
      written(run(raw, { eventsDetailNumToRender: { remove: true } })).settings.eventDetail
    ).toEqual({ x: 1 });
  });
});
