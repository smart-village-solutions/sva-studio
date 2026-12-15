import { describe, expect, it } from 'vitest';
import type { AppConfigurationFields } from '@sva/sva-mainserver';
import { conflictRows, draftErrors, eventsModule, type Draft } from './-events-draft';

const { initialDraft, changesOf } = eventsModule;

const fields = (overrides: Record<string, unknown> = {}) =>
  ({
    eventsCalendarToggle: { state: 'missing' },
    eventsCalendarSubList: { state: 'value', value: true },
    eventsCalendarDotCount: { state: 'value', value: 3 },
    eventsLimit: { state: 'missing' },
    eventsDetailNumToRender: { state: 'null' },
    eventsDetailShowMoreLabel: { state: 'missing' },
    eventsIntroText: { state: 'missing' },
    eventsSuggestionButton: { state: 'missing' },
    eventsSuggestionTitle: { state: 'missing' },
    eventsSuggestionUrl: { state: 'missing' },
    eventsSuggestionFormIntro: { state: 'missing' },
    eventsCalendarSources: { state: 'missing' },
    ...overrides,
  }) as AppConfigurationFields;

const run = (stored: AppConfigurationFields, edit: (draft: Draft) => Partial<Draft>) => {
  const initial = initialDraft(stored);
  const draft = { ...initial, ...edit(initial) };
  return {
    initial,
    draft,
    changes: changesOf(draft, initial, stored),
    errors: draftErrors(draft, initial, stored, [], false),
  };
};

const topButton = fields({
  eventsSuggestionButton: { state: 'value', value: 'top' },
  eventsSuggestionTitle: { state: 'value', value: 'Melden' },
  eventsSuggestionUrl: { state: 'value', value: 'https://a.example.org' },
});
const htmlStock = fields({
  eventsSuggestionButton: { state: 'value', value: 'bottom-floating' },
  eventsSuggestionTitle: { state: 'value', value: 'Melden' },
  eventsSuggestionFormIntro: { state: 'value', value: '<p><a href="x">Link</a></p>', html: true },
});

describe('Events draft', () => {
  it('reads the stored state and sends nothing without edits', () => {
    const stored = fields();
    const initial = initialDraft(stored);
    expect(initial).toMatchObject({
      calendarToggle: undefined,
      subList: true,
      dotCount: '3',
      limit: undefined,
      numToRender: null,
      button: 'none',
      target: 'link',
      formIntro: { mode: 'text', value: undefined },
    });
    expect(changesOf(initial, initial, stored)).toEqual({});
  });

  it('writes switches and numbers and removes a number only on request', () => {
    const { changes } = run(fields(), () => ({
      calendarToggle: true,
      dotCount: undefined,
      limit: ' 20 ',
      numToRender: undefined,
    }));
    expect(changes).toEqual({
      eventsCalendarToggle: { set: true },
      eventsCalendarDotCount: { remove: true },
      eventsLimit: { set: 20 },
      eventsDetailNumToRender: { remove: true },
    });
    expect(run(fields(), () => ({ numToRender: '5' })).changes).toEqual({
      eventsDetailNumToRender: { set: 5 },
    });
  });

  it('marks numbers outside their bounds, sends nothing for them, and still counts as unsaved', () => {
    const { draft, initial, changes, errors } = run(fields(), () => ({
      dotCount: '11',
      limit: '1.5',
    }));
    expect(changes).toEqual({});
    expect(errors.eventsCalendarDotCount).toBe('Bitte eine ganze Zahl von 1 bis 10 eingeben.');
    expect(errors.eventsLimit).toBe('Bitte eine ganze Zahl von 1 bis 50 eingeben.');
    expect(eventsModule.isDirty?.(draft, initial)).toBe(true);
    expect(eventsModule.isDirty?.(initial, initial)).toBe(false);
  });

  it('trims the button texts, keeps the hint text as typed and names the maximum length', () => {
    const { changes } = run(fields(), () => ({
      showMoreLabel: '  Alle Termine ',
      introText: ' Hinweis ',
    }));
    expect(changes).toEqual({
      eventsDetailShowMoreLabel: { set: 'Alle Termine' },
      eventsIntroText: { set: ' Hinweis ' },
    });
    expect(
      run(fields(), () => ({ showMoreLabel: 'a'.repeat(41) })).errors.eventsDetailShowMoreLabel
    ).toBe('Höchstens 40 Zeichen.');
  });

  it('writes "Über der Liste" with link and refuses it without link before saving', () => {
    const edit = {
      button: 'top',
      title: 'Melden',
      target: 'link',
      url: 'https://a.example.org',
    } as const;
    expect(run(fields(), () => edit).changes).toEqual({
      eventsSuggestionButton: { set: 'top' },
      eventsSuggestionTitle: { set: 'Melden' },
      eventsSuggestionUrl: { set: 'https://a.example.org' },
    });
    const missing = run(fields(), () => ({ ...edit, url: undefined, title: undefined }));
    expect(missing.errors.eventsSuggestionUrl).toBe('Bitte einen Link angeben.');
    expect(missing.errors.eventsSuggestionTitle).toBe('Bitte eine Beschriftung angeben.');
  });

  it('asks for a link for "Unten, schwebend" with "Link öffnen"', () => {
    const { errors } = run(fields(), () => ({
      button: 'bottom-floating',
      title: 'Melden',
      target: 'link',
    }));
    expect(errors.eventsSuggestionUrl).toBe('Bitte einen Link angeben.');
  });

  it('checks a changed link with the shared address messages', () => {
    const { errors } = run(topButton, () => ({ url: 'http://a.example.org' }));
    expect(errors.eventsSuggestionUrl).toMatch(/Die Adresse muss mit https:\/\/ beginnen/);
  });

  it('"Kein Button" removes every stored button key', () => {
    expect(run(topButton, () => ({ button: 'none' })).changes).toEqual({
      eventsSuggestionButton: { remove: true },
      eventsSuggestionTitle: { remove: true },
      eventsSuggestionUrl: { remove: true },
    });
  });

  it('switching to the form removes the link and writes the intro as plain text', () => {
    const { changes } = run(topButton, () => ({
      button: 'bottom-floating',
      target: 'form',
      formIntro: { mode: 'text', value: 'Schicken Sie uns Ihre Veranstaltung.' },
    }));
    expect(changes).toEqual({
      eventsSuggestionButton: { set: 'bottom-floating' },
      eventsSuggestionUrl: { remove: true },
      eventsSuggestionFormIntro: { set: 'Schicken Sie uns Ihre Veranstaltung.' },
    });
  });

  it('leaves legacy title and link without button type alone, so other fields still save', () => {
    const legacy = fields({
      eventsSuggestionTitle: { state: 'value', value: 'Melden' },
      eventsSuggestionUrl: { state: 'value', value: 'https://a.example.org' },
    });
    const { initial, changes, errors } = run(legacy, () => ({ dotCount: '4' }));
    expect(initial.button).toBe('none');
    expect(changes).toEqual({ eventsCalendarDotCount: { set: 4 } });
    expect(errors).toEqual({});
  });

  it('saves the hint text while a stored "Über der Liste" has no link', () => {
    const noLink = fields({
      eventsSuggestionButton: { state: 'value', value: 'top' },
      eventsSuggestionTitle: { state: 'value', value: 'Melden' },
    });
    const { changes, errors } = run(noLink, () => ({ introText: 'Neu' }));
    expect(changes).toEqual({ eventsIntroText: { set: 'Neu' } });
    expect(errors).toEqual({});
  });

  it('keeps HTML stock untouched and replaces or removes it only with replaceHtml', () => {
    expect(initialDraft(htmlStock).formIntro).toEqual({ mode: 'keep' });
    expect(
      run(htmlStock, () => ({ formIntro: { mode: 'replace', value: 'Neu' } })).changes
    ).toEqual({
      eventsSuggestionFormIntro: { set: 'Neu', replaceHtml: true },
    });
    // An empty "Ersetzen" is no removal: it sends nothing and asks for a text (review finding).
    const emptyReplace = run(htmlStock, () => ({ formIntro: { mode: 'replace', value: '  ' } }));
    expect(emptyReplace.changes).toEqual({});
    expect(emptyReplace.errors.eventsSuggestionFormIntro).toBe(
      'Bitte einen Text eingeben oder „Ersetzen abbrechen“ wählen.'
    );
    expect(
      run(htmlStock, () => ({ button: 'none', formIntro: { mode: 'remove' } })).changes
    ).toEqual({
      eventsSuggestionButton: { remove: true },
      eventsSuggestionTitle: { remove: true },
      eventsSuggestionFormIntro: { remove: true, replaceHtml: true },
    });
  });

  it('removes a stored intro next to a link only once a button key is written', () => {
    const both = fields({
      eventsSuggestionButton: { state: 'value', value: 'top' },
      eventsSuggestionTitle: { state: 'value', value: 'Melden' },
      eventsSuggestionUrl: { state: 'value', value: 'https://a.example.org' },
      eventsSuggestionFormIntro: { state: 'value', value: 'Alt', html: false },
    });
    expect(run(both, () => ({})).changes).toEqual({});
    expect(run(both, () => ({ title: 'Neu' })).changes).toEqual({
      eventsSuggestionTitle: { set: 'Neu' },
      eventsSuggestionFormIntro: { remove: true },
    });
  });

  it('refuses removing HTML stock without the confirmation before saving', () => {
    const { changes, errors } = run(htmlStock, () => ({ button: 'none' }));
    expect(changes.eventsSuggestionFormIntro).toEqual({ remove: true });
    // Without the form as target the intro row offers „Festlegung entfernen“, not „Ersetzen“.
    expect(errors.eventsSuggestionFormIntro).toBe(
      'Die Einleitung enthält HTML. Bitte zuerst „Festlegung entfernen“ wählen.'
    );
    expect(
      run(htmlStock, () => ({ button: 'none', formIntro: { mode: 'remove' } })).errors
    ).toEqual({});
  });

  it('names a refused HTML replacement and, after a conflict, asks to reload', () => {
    const stored = htmlStock;
    const initial = initialDraft(stored);
    const error = [{ field: 'eventsSuggestionFormIntro', code: 'htmlReplaceRequired' }] as const;
    expect(draftErrors(initial, initial, stored, error, false).eventsSuggestionFormIntro).toBe(
      'Die Einleitung enthält HTML. Bitte zuerst „Ersetzen“ wählen.'
    );
    expect(draftErrors(initial, initial, stored, error, true).eventsSuggestionFormIntro).toBe(
      'Der Stand im Mainserver hat sich geändert. Bitte laden Sie die Seite neu und prüfen Sie „Veranstaltung melden“.'
    );
  });

  it('checks only fields the choice shows, so a hidden one never blocks saving (review finding)', () => {
    // A rejected link left behind by "Formular in der App".
    const formAfterLink = run(topButton, () => ({
      button: 'bottom-floating',
      url: 'http://x.de',
      target: 'form',
      dotCount: '4',
    }));
    expect(formAfterLink.errors).toEqual({});
    expect(formAfterLink.changes.eventsCalendarDotCount).toEqual({ set: 4 });
    // A too long title left behind by "Kein Button".
    expect(run(topButton, () => ({ title: 'x'.repeat(41), button: 'none' })).errors).toEqual({});
    // A too long form intro left behind by "Link öffnen".
    const formButton = fields({
      eventsSuggestionButton: { state: 'value', value: 'bottom-floating' },
      eventsSuggestionTitle: { state: 'value', value: 'Melden' },
    });
    expect(
      run(formButton, () => ({
        formIntro: { mode: 'text', value: 'x'.repeat(1001) },
        target: 'link',
        url: 'https://a.example.org',
      })).errors
    ).toEqual({});
    // Shown fields are still checked.
    expect(run(topButton, () => ({ url: 'http://x.de' })).errors.eventsSuggestionUrl).toBeTruthy();
  });

  it('treats a stored intro without text as empty, so loading it changes nothing', () => {
    for (const value of ['', ' \n '])
      expect(
        run(
          fields({
            eventsSuggestionButton: { state: 'value', value: 'bottom-floating' },
            eventsSuggestionTitle: { state: 'value', value: 'Melden' },
            eventsSuggestionFormIntro: { state: 'value', value, html: false },
          }),
          () => ({})
        ).changes
      ).toEqual({});
  });

  it('removes a hint text that is only blanks instead of storing it', () => {
    const stored = fields({ eventsIntroText: { state: 'value', value: 'Alt' } });
    expect(run(stored, () => ({ introText: '   ' })).changes).toEqual({
      eventsIntroText: { remove: true },
    });
    expect(run(fields(), () => ({ introText: ' \n ' })).changes).toEqual({});
    expect(run(stored, () => ({ introText: ' Neu ' })).changes).toEqual({
      eventsIntroText: { set: ' Neu ' },
    });
  });

  it('asks to reload for every rule error after a conflict (decision 12)', () => {
    const stored = fields();
    const initial = initialDraft(stored);
    const error = [{ field: 'eventsSuggestionTitle', code: 'invalidValue' }] as const;
    expect(draftErrors(initial, initial, stored, error, false).eventsSuggestionTitle).not.toMatch(
      /neu/
    );
    expect(draftErrors(initial, initial, stored, error, true).eventsSuggestionTitle).toMatch(
      /^Der Stand im Mainserver hat sich geändert/
    );
  });

  it('counts a changed target as unsaved while its link is still missing (browser check)', () => {
    const stored = fields({
      eventsSuggestionButton: { state: 'value', value: 'bottom-floating' },
      eventsSuggestionTitle: { state: 'value', value: 'Melden' },
      eventsSuggestionFormIntro: { state: 'value', value: 'Bitte melden', html: false },
    });
    const { initial, draft, changes } = run(stored, () => ({ target: 'link' }));
    expect(changes).toEqual({});
    expect(eventsModule.isDirty?.(draft, initial)).toBe(true);
    expect(eventsModule.isDirty?.({ ...draft, target: 'form' }, initial)).toBe(false);
  });

  it('keeps untouched stock with surrounding spaces verbatim (review finding)', () => {
    const spaced = fields({
      eventsDetailShowMoreLabel: { state: 'value', value: ' Mehr ' },
      eventsSuggestionButton: { state: 'value', value: 'top' },
      eventsSuggestionTitle: { state: 'value', value: 'Veranstaltung melden ' },
      eventsSuggestionUrl: { state: 'value', value: ' http://alt.example.org ' },
    });
    const untouched = run(spaced, () => ({}));
    expect(untouched.changes).toEqual({});
    expect(untouched.errors).toEqual({});
    // Typed spaces around the stored text are no change either; a real edit is trimmed.
    expect(run(spaced, () => ({ title: ' Veranstaltung melden ' })).changes).toEqual({});
    expect(run(spaced, () => ({ title: 'Neu ' })).changes).toEqual({
      eventsSuggestionTitle: { set: 'Neu' },
    });
    expect(run(spaced, () => ({ url: ' https://neu.example.org ' })).changes).toEqual({
      eventsSuggestionUrl: { set: 'https://neu.example.org' },
    });
    // HTML stock next to a spaced title is not asked to be replaced on load.
    const withHtml = fields({
      eventsSuggestionButton: { state: 'value', value: 'top' },
      eventsSuggestionTitle: { state: 'value', value: 'Melden ' },
      eventsSuggestionUrl: { state: 'value', value: 'https://a.example.org' },
      eventsSuggestionFormIntro: { state: 'value', value: '<p><a href="x">L</a></p>', html: true },
    });
    expect(run(withHtml, () => ({})).changes).toEqual({});
  });

  it('does not block other fields with an untouched form intro over 1000 characters (PR review)', () => {
    const long = fields({
      eventsSuggestionButton: { state: 'value', value: 'bottom-floating' },
      eventsSuggestionTitle: { state: 'value', value: 'Melden' },
      eventsSuggestionFormIntro: { state: 'value', value: 'x'.repeat(1200), html: false },
    });
    const untouched = run(long, () => ({ dotCount: '4' }));
    expect(untouched.errors).toEqual({});
    expect(untouched.changes).toEqual({ eventsCalendarDotCount: { set: 4 } });
    // An edit of the intro itself is checked again.
    const edited = run(long, () => ({ formIntro: { mode: 'text', value: 'y'.repeat(1001) } }));
    expect(edited.errors.eventsSuggestionFormIntro).toBe('Höchstens 1000 Zeichen.');
  });

  it('does not block other fields with an untouched blank link below the list (PR review)', () => {
    const blankLink = fields({
      eventsSuggestionButton: { state: 'value', value: 'bottom-floating' },
      eventsSuggestionTitle: { state: 'value', value: 'Melden' },
      eventsSuggestionUrl: { state: 'value', value: '   ' },
    });
    const untouched = run(blankLink, () => ({ dotCount: '4' }));
    expect(untouched.draft.target).toBe('link');
    expect(untouched.errors).toEqual({});
    expect(untouched.changes).toEqual({ eventsCalendarDotCount: { set: 4 } });
    // An edit of the link (typed and cleared: the field sends no value), the button or the target
    // asks for a link again.
    const required = 'Bitte einen Link angeben.';
    expect(run(blankLink, () => ({ url: undefined })).errors.eventsSuggestionUrl).toBe(required);
    const fromForm = fields({
      eventsSuggestionButton: { state: 'value', value: 'bottom-floating' },
      eventsSuggestionTitle: { state: 'value', value: 'Melden' },
    });
    expect(run(fromForm, () => ({ target: 'link' })).errors.eventsSuggestionUrl).toBe(required);
    const fromTop = fields({
      eventsSuggestionButton: { state: 'value', value: 'top' },
      eventsSuggestionTitle: { state: 'value', value: 'Melden' },
      eventsSuggestionUrl: { state: 'value', value: '   ' },
    });
    expect(run(fromTop, () => ({ button: 'bottom-floating' })).errors.eventsSuggestionUrl).toBe(
      required
    );
    // Switching the other way, to „Über der Liste“, asks for a link too (review finding).
    expect(run(blankLink, () => ({ button: 'top' })).errors.eventsSuggestionUrl).toBe(required);
    // Only the title changed: the blank link stays untouched and does not block (decision 49).
    expect(run(blankLink, () => ({ title: 'Neu' })).errors).toEqual({});
    expect(run(fromTop, () => ({ title: 'Neu' })).errors).toEqual({});
  });

  it('treats a switch back in its loaded position as no change (PR review, like Places)', () => {
    // calendarToggle is missing, subList stored as null: both load as off.
    const stored = fields({ eventsCalendarSubList: { state: 'null' } });
    const back = run(stored, () => ({ calendarToggle: false, subList: false }));
    expect(back.changes).toEqual({});
    expect(eventsModule.isDirty?.(back.draft, back.initial)).toBe(false);
    expect(run(stored, () => ({ calendarToggle: true })).changes).toEqual({
      eventsCalendarToggle: { set: true },
    });
    // A stored value switched to the other position is still a change.
    const on = fields({ eventsCalendarToggle: { state: 'value', value: true } });
    expect(run(on, () => ({ calendarToggle: false })).changes).toEqual({
      eventsCalendarToggle: { set: false },
    });
  });

  it('names the action that is shown when HTML stock blocks a link button (PR review)', () => {
    const linkWithHtml = fields({
      eventsSuggestionButton: { state: 'value', value: 'top' },
      eventsSuggestionTitle: { state: 'value', value: 'Melden' },
      eventsSuggestionUrl: { state: 'value', value: 'https://a.example.org' },
      eventsSuggestionFormIntro: { state: 'value', value: '<p><a href="x">L</a></p>', html: true },
    });
    expect(run(linkWithHtml, () => ({ title: 'Neu' })).errors.eventsSuggestionFormIntro).toBe(
      'Die Einleitung enthält HTML. Bitte zuerst „Festlegung entfernen“ wählen.'
    );
    // With the form as target, „Ersetzen“ is shown and named.
    const stored = fields({
      eventsSuggestionButton: { state: 'value', value: 'bottom-floating' },
      eventsSuggestionTitle: { state: 'value', value: 'Melden' },
      eventsSuggestionFormIntro: { state: 'value', value: '<p><a href="x">L</a></p>', html: true },
    });
    const initial = initialDraft(stored);
    const error = [{ field: 'eventsSuggestionFormIntro', code: 'htmlReplaceRequired' }] as const;
    expect(draftErrors(initial, initial, stored, error, false).eventsSuggestionFormIntro).toBe(
      'Die Einleitung enthält HTML. Bitte zuerst „Ersetzen“ wählen.'
    );
  });

  it('shows the button group as one conflict row', () => {
    const { changes } = run(topButton, () => ({ title: 'Neu melden' }));
    const rows = conflictRows(
      {
        document: {
          fields: { ...topButton, eventsSuggestionTitle: { state: 'value', value: 'Anders' } },
        } as never,
        conflicts: ['eventsSuggestionTitle', 'eventsCalendarDotCount'],
      },
      topButton,
      { ...changes, eventsCalendarDotCount: { set: 4 } }
    );
    expect(
      rows.map(({ fields: rowFields, label, mine, mainserver }) => ({
        rowFields,
        label,
        mine,
        mainserver,
      }))
    ).toEqual([
      {
        rowFields: ['eventsSuggestionTitle'],
        label: 'Veranstaltung melden',
        mine: 'Beschriftung des Buttons: Neu melden',
        mainserver: 'Beschriftung des Buttons: Anders',
      },
      {
        rowFields: ['eventsCalendarDotCount'],
        label: 'Punkte pro Tag im Kalender',
        mine: '4',
        mainserver: '3',
      },
    ]);
  });
});
