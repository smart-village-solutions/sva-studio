import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  pageState as state,
  resetPageState,
  versionRecord as record,
} from '../../test/app-configuration-page-harness';
import { AppModulesArea } from './-app-versions';
import { AppModuleEventsPage } from './-events-page';

vi.mock(
  '@tanstack/react-start',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.reactStart
);
vi.mock(
  '@tanstack/react-router',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.reactRouter
);
vi.mock(
  '../../lib/app-configuration-sync-api',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.syncApi
);
vi.mock(
  '../../providers/auth-provider',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.auth
);
vi.mock(
  '../../hooks/use-organization-context',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.organization
);
vi.mock(
  '../../providers/effective-access-provider',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.access
);
vi.mock(
  '../../routing/content-editor-leave-boundary',
  async () => (await import('../../test/app-configuration-page-harness')).pageMocks.leaveBoundary
);

const fields = {
  eventsCalendarToggle: { state: 'missing' },
  eventsCalendarSubList: { state: 'value', value: true },
  eventsCalendarDotCount: { state: 'value', value: 3 },
  eventsLimit: { state: 'missing' },
  eventsDetailNumToRender: { state: 'value', value: 15 },
  eventsDetailShowMoreLabel: { state: 'missing' },
  eventsIntroText: { state: 'value', value: 'Alle Termine ohne Gewähr.' },
  eventsSuggestionButton: { state: 'value', value: 'top' },
  eventsSuggestionTitle: { state: 'value', value: 'Veranstaltung melden' },
  eventsSuggestionUrl: { state: 'value', value: 'https://www.musterstadt.de/melden' },
  eventsSuggestionFormIntro: { state: 'missing' },
  eventsCalendarSources: { state: 'missing' },
};
const HTML = '<p><a href="https://example.org/x">Hier</a> melden</p>';
const formButton = {
  eventsSuggestionButton: { state: 'value', value: 'bottom-floating' },
  eventsSuggestionUrl: { state: 'missing' },
};
const htmlStock = {
  ...formButton,
  eventsSuggestionFormIntro: { state: 'value', value: HTML, html: true },
};
const documentFor = (
  id: string,
  revision = 'r1',
  overrides: Record<string, unknown> = {},
  derived?: Record<string, boolean>
) => ({
  ...state.records.find((entry) => entry.id === id),
  canCopy: false,
  revision,
  fields: { ...fields, ...overrides },
  derived,
});
const newest = (overrides: Record<string, unknown>, derived?: Record<string, boolean>) => {
  state.documents['5'] = documentFor('5', 'r1', overrides, derived);
};

const renderPage = () =>
  render(
    <AppModulesArea>
      <AppModuleEventsPage />
    </AppModulesArea>
  );
const toggle = () =>
  screen.findByRole('switch', { name: 'Umschalter „Liste / Kalender“ anbieten' });
const input = (name: string) => screen.getByRole('textbox', { name });
const openTab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
// Inactive panels stay mounted and are hidden by CSS only, which jsdom does not apply.
const panel = () => {
  const active = document.querySelector<HTMLElement>('[role="tabpanel"][data-state="active"]');
  if (!active) throw new Error('no active tab panel');
  return within(active);
};
const buttonSelect = () => screen.getByRole('combobox', { name: 'Button „Veranstaltung melden“' });
const lastChanges = () => state.save.mock.lastCall?.[0].data.changes;
const saveButton = () => screen.queryByRole('button', { name: 'Einstellungen speichern' });
const clickSave = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));
const saved = (overrides: Record<string, unknown> = {}) =>
  state.save.mockResolvedValue({
    ok: true,
    data: { status: 'saved', document: documentFor('5', 'r2', overrides) },
  });
const selectVersion = async (id: string) => {
  fireEvent.change(screen.getByRole('combobox', { name: 'App-Version' }), {
    target: { value: id },
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Diese Version bearbeiten' }));
  await screen.findByText('Sie bearbeiten eine ältere Version');
};

beforeEach(() => {
  // Legacy before 3.1.0 (no events field), 3.1.0, 4.0.0, 4.0.3 and the newest from 5.0.0.
  resetPageState({
    pathname: '/app-configuration/modules/events',
    records: [
      record('1', null),
      record('2', '3.1.0'),
      record('3', '4.0.0'),
      record('4', '4.0.3'),
      record('5', '5.0.0'),
    ],
    documentFor: (id) => documentFor(id),
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('Events page (#2189)', () => {
  it('shows the newest variant with three tabs, the Figma texts and no save button', async () => {
    renderPage();
    const listToggle = await toggle();
    expect(screen.getByRole('heading', { level: 1, name: 'Events' })).toBeTruthy();
    expect(
      screen.getByText(
        'Legt fest, wie die App Veranstaltungen in Liste, Kalender und Detailansicht zeigt.'
      )
    ).toBeTruthy();
    for (const name of [/Liste und Kalender/, /Detailansicht/, /Veranstaltung melden/])
      expect(screen.getByRole('tab', { name })).toBeTruthy();
    expect(listToggle.getAttribute('aria-checked')).toBe('false');
    // The switch and the number per load have no key: no badge, the controls and help say what
    // the app does (Carsten, 14.12.2026; Figma frame 01).
    expect(screen.queryByText('Nicht festgelegt')).toBeNull();
    expect(screen.getByText('Ohne Angabe gilt: nur die Liste, kein Umschalter.')).toBeTruthy();
    expect(input('Veranstaltungen pro Ladevorgang').getAttribute('placeholder')).toBe('15');
    expect(
      screen.getByText(
        'So viele lädt die Übersicht auf einmal, weitere beim Scrollen. Gilt nur für die Liste, die über den Bereich „Veranstaltungen“ auf der Startseite geöffnet wird. Ohne Angabe: 15.'
      )
    ).toBeTruthy();
    expect(input('Punkte pro Tag im Kalender')).toHaveProperty('value', '3');
    // A switch has no reset; only the set number offers „Festlegung entfernen“.
    expect(panel().getAllByRole('button', { name: 'Festlegung entfernen' })).toHaveLength(1);
    expect(saveButton()).toBeNull();
  });

  it('marks a number outside its bounds and offers no save', async () => {
    renderPage();
    await toggle();
    fireEvent.change(input('Punkte pro Tag im Kalender'), { target: { value: '11' } });
    expect(screen.getByText('Bitte eine ganze Zahl von 1 bis 10 eingeben.')).toBeTruthy();
    expect(input('Punkte pro Tag im Kalender').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('tab', { name: /Liste und Kalender.*Fehler/ })).toBeTruthy();
    expect(saveButton()).toBeNull();
  });

  it('names a null number „Leer in der Datei“ and removes it on request', async () => {
    newest({ eventsDetailNumToRender: { state: 'null' } });
    saved();
    renderPage();
    await toggle();
    openTab(/Detailansicht/);
    expect(screen.getByText('Leer in der Datei')).toBeTruthy();
    expect(
      screen.getByText(
        'Hat eine Veranstaltung mehr Termine, erscheint darunter ein Button für die übrigen. Die App zeigt dann keine Termine.'
      )
    ).toBeTruthy();
    fireEvent.click(panel().getByRole('button', { name: 'Festlegung entfernen' }));
    expect(input('Termine zuerst anzeigen').getAttribute('placeholder')).toBe('15');
    clickSave();
    await screen.findByText('Gespeichert für App ab 5.0.0 (neueste)');
    expect(lastChanges()).toEqual({ eventsDetailNumToRender: { remove: true } });
  });

  it.each([
    [{ state: 'missing' }, 'Ohne Angabe: „Mehr anzeigen“.', 'Mehr anzeigen'],
    [{ state: 'null' }, 'Die App zeigt den Button dann ohne Text.', null],
  ])('explains the show-more text %j', async (stored, help, placeholder) => {
    newest({ eventsDetailShowMoreLabel: stored });
    renderPage();
    await toggle();
    openTab(/Detailansicht/);
    expect(screen.getByText(help)).toBeTruthy();
    expect(input('Text des Buttons für weitere Termine').getAttribute('placeholder')).toBe(
      placeholder
    );
  });

  it('removes a set show-more text with „Festlegung entfernen“', async () => {
    newest({ eventsDetailShowMoreLabel: { state: 'value', value: 'Alle Termine' } });
    saved();
    renderPage();
    await toggle();
    openTab(/Detailansicht/);
    fireEvent.click(panel().getAllByRole('button', { name: 'Festlegung entfernen' })[1]);
    expect(input('Text des Buttons für weitere Termine')).toHaveProperty('value', '');
    clickSave();
    await screen.findByText('Gespeichert für App ab 5.0.0 (neueste)');
    expect(lastChanges()).toEqual({ eventsDetailShowMoreLabel: { remove: true } });
  });

  it('offers the form only below the list and requires a link above it', async () => {
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    expect(screen.getByText('„Über der Liste“ braucht einen Link.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Formular in der App' })).toHaveProperty(
      'disabled',
      true
    );
    fireEvent.change(input('Link'), { target: { value: '' } });
    expect(screen.getByText('Bitte einen Link angeben.')).toBeTruthy();
    expect(saveButton()).toBeNull();
  });

  it('removes every button key with „Kein Button“', async () => {
    saved();
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    fireEvent.change(buttonSelect(), { target: { value: 'none' } });
    expect(screen.queryByRole('textbox', { name: 'Beschriftung des Buttons' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Link' })).toBeNull();
    clickSave();
    await screen.findByText('Gespeichert für App ab 5.0.0 (neueste)');
    expect(lastChanges()).toEqual({
      eventsSuggestionButton: { remove: true },
      eventsSuggestionTitle: { remove: true },
      eventsSuggestionUrl: { remove: true },
    });
  });

  it('keeps a typed link while the target changes and saves only the chosen target', async () => {
    newest({ eventsSuggestionButton: { state: 'value', value: 'bottom-floating' } });
    saved();
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    fireEvent.change(input('Link'), { target: { value: 'https://neu.example.org/melden' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Formular in der App' }));
    expect(screen.queryByRole('textbox', { name: 'Link' })).toBeNull();
    expect(input('Einleitung im Formular (optional)')).toBeTruthy();
    expect(screen.getByText('Steht oben im Meldeformular der App.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Link öffnen' }));
    expect(input('Link')).toHaveProperty('value', 'https://neu.example.org/melden');
    fireEvent.click(screen.getByRole('radio', { name: 'Formular in der App' }));
    fireEvent.change(input('Einleitung im Formular (optional)'), {
      target: { value: 'Schicken Sie uns Ihre Veranstaltung.' },
    });
    clickSave();
    await screen.findByText('Gespeichert für App ab 5.0.0 (neueste)');
    expect(lastChanges()).toEqual({
      eventsSuggestionUrl: { remove: true },
      eventsSuggestionFormIntro: { set: 'Schicken Sie uns Ihre Veranstaltung.' },
    });
  });

  it('keeps HTML stock read only and replaces it from an empty field', async () => {
    newest(htmlStock);
    saved();
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    const stored = input('Einleitung im Formular (optional)');
    // Read only, but focusable, so long stock can be read by keyboard (review finding).
    expect(stored).toHaveProperty('readOnly', true);
    expect(stored).toHaveProperty('disabled', false);
    expect(stored).toHaveProperty('value', HTML);
    expect(document.querySelector('a[href="https://example.org/x"]')).toBeNull();
    expect(
      screen.getByText(
        'Die Einleitung enthält Formatierungen, die das Studio nicht bearbeiten kann.'
      )
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ersetzen' }));
    expect(input('Bisherige Einleitung')).toHaveProperty('value', HTML);
    const replacement = input('Einleitung im Formular (optional)');
    expect(replacement).toHaveProperty('value', '');
    expect(replacement).toHaveProperty('disabled', false);
    fireEvent.change(replacement, { target: { value: 'Neu' } });
    clickSave();
    await screen.findByText('Gespeichert für App ab 5.0.0 (neueste)');
    expect(lastChanges()).toEqual({
      eventsSuggestionFormIntro: { set: 'Neu', replaceHtml: true },
    });
  });

  it('asks before a choice drops HTML stock and keeps the choice on cancel', async () => {
    newest(htmlStock);
    saved();
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    fireEvent.change(buttonSelect(), { target: { value: 'none' } });
    let dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Einleitung des Formulars wird entfernt')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    expect(buttonSelect()).toHaveProperty('value', 'bottom-floating');
    expect(saveButton()).toBeNull();
    fireEvent.change(buttonSelect(), { target: { value: 'none' } });
    dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Einleitung entfernen' }));
    expect(buttonSelect()).toHaveProperty('value', 'none');
    expect(screen.getByText('Wird beim Speichern entfernt')).toBeTruthy();
    clickSave();
    await screen.findByText('Gespeichert für App ab 5.0.0 (neueste)');
    expect(lastChanges()).toEqual({
      eventsSuggestionButton: { remove: true },
      eventsSuggestionTitle: { remove: true },
      eventsSuggestionFormIntro: { remove: true, replaceHtml: true },
    });
  });

  it('marks a missing title in another tab and offers no save', async () => {
    newest({
      eventsSuggestionButton: { state: 'missing' },
      eventsSuggestionTitle: { state: 'missing' },
      eventsSuggestionUrl: { state: 'missing' },
    });
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    fireEvent.change(buttonSelect(), { target: { value: 'bottom-floating' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Formular in der App' }));
    openTab(/Liste und Kalender/);
    fireEvent.change(input('Punkte pro Tag im Kalender'), { target: { value: '4' } });
    expect(screen.getByRole('tab', { name: /Veranstaltung melden.*Fehler/ })).toBeTruthy();
    expect(saveButton()).toBeNull();
    openTab(/Veranstaltung melden/);
    expect(screen.getByText('Bitte eine Beschriftung angeben.')).toBeTruthy();
  });

  it('opens and marks the report tab for a refused combination from the server', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: {
        status: 'invalid',
        errors: [{ field: 'eventsSuggestionUrl', code: 'buttonNeedsUrl' }],
      },
    });
    renderPage();
    await toggle();
    fireEvent.change(input('Punkte pro Tag im Kalender'), { target: { value: '4' } });
    clickSave();
    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: /Veranstaltung melden/ }).getAttribute('aria-selected')
      ).toBe('true')
    );
    expect(screen.getByRole('tab', { name: /Veranstaltung melden.*Fehler/ })).toBeTruthy();
    expect(screen.getByText('Bitte einen Link angeben.')).toBeTruthy();
  });

  it('decides a conflict in „Veranstaltung melden“ once for the whole group', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: {
        status: 'review',
        document: documentFor('5', 'r2', {
          eventsSuggestionTitle: { state: 'value', value: 'Termin melden' },
        }),
        // The server widens a group conflict to every changed field of the group (decision 9).
        conflicts: ['eventsIntroText', 'eventsSuggestionTitle'],
      },
    });
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    fireEvent.change(input('Hinweis über der Liste (optional)'), { target: { value: 'Neu' } });
    fireEvent.change(input('Beschriftung des Buttons'), { target: { value: 'Melden' } });
    clickSave();
    await screen.findByText('Abweichende Felder');
    // Each value of the group row names its field (review finding).
    const row = screen.getByText(/^Veranstaltung melden · beim Laden/).textContent ?? '';
    expect(row).toContain(
      'Ihre Änderung: Hinweis über der Liste (optional): Neu; Beschriftung des Buttons: Melden'
    );
    expect(row).toContain('Beschriftung des Buttons: Termin melden');
    expect(screen.getAllByRole('combobox', { name: /welcher Stand gilt\?/ })).toHaveLength(1);
    fireEvent.change(
      screen.getByRole('combobox', { name: 'Veranstaltung melden: welcher Stand gilt?' }),
      { target: { value: 'mainserver' } }
    );
    fireEvent.click(screen.getByRole('button', { name: 'Abgleich bestätigen' }));
    await waitFor(() =>
      expect(state.save.mock.lastCall?.[0].data).toMatchObject({
        reviewedRevision: 'r2',
        choices: { eventsIntroText: 'mainserver', eventsSuggestionTitle: 'mainserver' },
      })
    );
  });

  it('asks per field in a single conflict and saves nothing before the confirmation', async () => {
    state.save.mockResolvedValueOnce({
      ok: true,
      data: {
        status: 'review',
        document: documentFor('5', 'r2', { eventsCalendarDotCount: { state: 'value', value: 6 } }),
        conflicts: ['eventsCalendarDotCount'],
      },
    });
    renderPage();
    await toggle();
    fireEvent.change(input('Punkte pro Tag im Kalender'), { target: { value: '4' } });
    clickSave();
    await screen.findByText(
      'Punkte pro Tag im Kalender · beim Laden: 3 · Ihre Änderung: 4 · jetzt im Mainserver: 6'
    );
    const confirm = screen.getByRole('button', { name: 'Abgleich bestätigen' });
    expect(confirm).toHaveProperty('disabled', true);
    expect(state.save).toHaveBeenCalledTimes(1);
    fireEvent.change(
      screen.getByRole('combobox', { name: 'Punkte pro Tag im Kalender: welcher Stand gilt?' }),
      { target: { value: 'studio' } }
    );
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(state.save.mock.lastCall?.[0].data).toMatchObject({
        reviewedRevision: 'r2',
        choices: { eventsCalendarDotCount: 'studio' },
      })
    );
  });

  it('keeps an unknown button type read only while the hint text stays editable', async () => {
    newest({ eventsSuggestionButton: { state: 'unsupported' } });
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    expect(
      screen.getByText(
        'Unbekannte Einstellung in der Datei. Das SVS-Team korrigiert sie im Mainserver.'
      )
    ).toBeTruthy();
    expect(buttonSelect()).toHaveProperty('disabled', true);
    expect(input('Beschriftung des Buttons')).toHaveProperty('disabled', true);
    expect(screen.getByRole('radio', { name: 'Link öffnen' })).toHaveProperty('disabled', true);
    expect(input('Hinweis über der Liste (optional)')).toHaveProperty('disabled', false);
  });

  it('names further calendar sources and when they take effect', async () => {
    state.documents['5'] = documentFor('5', 'r1', {
      eventsCalendarSources: { state: 'value', value: ['Baustellen'] },
    });
    state.documents['4'] = documentFor('4', 'r1', {
      eventsCalendarSources: { state: 'value', value: ['Baustellen', 'Märkte'] },
    });
    renderPage();
    await toggle();
    const sources =
      'In Liste und Kalender, im Bereich „Veranstaltungen“ auf der Startseite und im Veranstaltungs-Widget erscheinen außerdem Einträge aus „Baustellen“. Das ist in der Datei hinterlegt und lässt sich hier nicht ändern.';
    expect(screen.getByText(sources)).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'App-Version' }), {
      target: { value: '4' },
    });
    expect(
      await screen.findByText(
        'In Liste und Kalender, im Bereich „Veranstaltungen“ auf der Startseite und im Veranstaltungs-Widget erscheinen außerdem Einträge aus „Baustellen“, „Märkte“. Das ist in der Datei hinterlegt und lässt sich hier nicht ändern. Wirkt erst ab App 5.0.0.'
      )
    ).toBeTruthy();
  });

  it('says when the number per load currently has no effect', async () => {
    newest({}, { eventsHomeSectionHidden: true });
    renderPage();
    await toggle();
    expect(screen.getByText('Wirkt derzeit nicht')).toBeTruthy();
    expect(
      screen.getByText('Der Bereich „Veranstaltungen“ ist auf der Startseite ausgeblendet.')
    ).toBeTruthy();
  });

  it('keeps an older variant locked until unlocked and confirms its save', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: { status: 'saved', document: documentFor('4', 'r2') },
    });
    renderPage();
    await toggle();
    fireEvent.change(screen.getByRole('combobox', { name: 'App-Version' }), {
      target: { value: '4' },
    });
    await screen.findByText('Ältere Version');
    expect((await toggle()).hasAttribute('disabled')).toBe(true);
    expect(saveButton()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Diese Version bearbeiten' }));
    await screen.findByText('Sie bearbeiten eine ältere Version');
    fireEvent.click(await toggle());
    clickSave();
    const dialog = await screen.findByRole('alertdialog');
    expect(state.save).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Für ältere Version speichern' }));
    await screen.findByText('Gespeichert für App 4.0.3 bis vor 5.0.0');
    expect(state.save.mock.lastCall?.[0].data).toMatchObject({
      id: '4',
      changes: { eventsCalendarToggle: { set: true } },
    });
  });

  it('keeps the button group read only before 4.0.3 while the hint text stays editable', async () => {
    renderPage();
    await toggle();
    await selectVersion('3');
    openTab(/Veranstaltung melden/);
    expect(buttonSelect()).toHaveProperty('disabled', true);
    expect(
      screen.getByText('„Über der Liste“ braucht einen Link. Wirkt erst ab App 4.0.3.')
    ).toBeTruthy();
    expect(input('Beschriftung des Buttons')).toHaveProperty('disabled', true);
    expect(input('Hinweis über der Liste (optional)')).toHaveProperty('disabled', false);
    // The variant starts before 4.0.3, so the hint for older apps shows here too.
    expect(
      screen.getByText(
        'In Apps vor 4.0.3 erscheint der Button immer über der Liste und nur mit Link.'
      )
    ).toBeTruthy();
  });

  it('keeps the button group editable from 4.0.0 on with the hint for older apps', async () => {
    state.records = [record('1', null), record('2', '4.0.0')];
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    expect(buttonSelect()).toHaveProperty('disabled', false);
    expect(
      screen.getByText(
        'In Apps vor 4.0.3 erscheint der Button immer über der Liste und nur mit Link.'
      )
    ).toBeTruthy();
    expect(screen.getByText(/Wirkt erst ab App 4\.0\.3\./)).toBeTruthy();
  });

  it('shows that the settings do not exist in a variant before every events field', async () => {
    renderPage();
    await toggle();
    fireEvent.change(screen.getByRole('combobox', { name: 'App-Version' }), {
      target: { value: '1' },
    });
    await screen.findByText('In dieser App-Version gibt es diese Einstellungen noch nicht.');
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Diese Version bearbeiten' })).toBeNull();
  });

  it('is read only without the update right', async () => {
    state.canWrite = false;
    renderPage();
    const listToggle = await toggle();
    expect(screen.getByRole('heading', { level: 1, name: 'Events ansehen' })).toBeTruthy();
    expect(screen.getByText('Nur lesen')).toBeTruthy();
    expect(listToggle).toHaveProperty('disabled', true);
    expect(input('Punkte pro Tag im Kalender')).toHaveProperty('disabled', true);
    expect(screen.queryByRole('button', { name: 'Festlegung entfernen' })).toBeNull();
    expect(
      screen.queryByText('Alle Änderungen gespeichert · zuletzt geprüft im Mainserver')
    ).toBeNull();
  });

  it('shows only the loading state until the rights are known', () => {
    state.snapshot = 'loading';
    state.canWrite = false;
    renderPage();
    expect(screen.getByRole('status').textContent).toBe('Einstellungen werden geladen …');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryByText('Nur lesen')).toBeNull();
  });

  it('locks the inputs while saving and keeps the save button focusable', async () => {
    let answer: (value: unknown) => void = () => undefined;
    state.save.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderPage();
    const listToggle = await toggle();
    fireEvent.click(listToggle);
    const button = screen.getByRole('button', { name: 'Einstellungen speichern' });
    fireEvent.click(button);
    await screen.findByText('Wird gespeichert …');
    // A disabled fieldset disables its controls in the browser; jsdom does not apply it.
    expect(listToggle.closest('fieldset')?.disabled).toBe(true);
    expect(buttonSelect().closest('fieldset')?.disabled).toBe(true);
    expect(button.closest('fieldset')).toBeNull();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    answer({ ok: true, data: { status: 'unconfirmed' } });
    await waitFor(() => expect(listToggle.closest('fieldset')?.disabled).toBe(false));
  });

  it('keeps conflict choices while typing and drops the review once every change is undone', async () => {
    state.save.mockResolvedValueOnce({
      ok: true,
      data: {
        status: 'review',
        document: documentFor('5', 'r2', { eventsCalendarDotCount: { state: 'value', value: 6 } }),
        conflicts: ['eventsCalendarDotCount'],
      },
    });
    renderPage();
    await toggle();
    fireEvent.change(input('Punkte pro Tag im Kalender'), { target: { value: '4' } });
    clickSave();
    const choice = await screen.findByRole('combobox', {
      name: 'Punkte pro Tag im Kalender: welcher Stand gilt?',
    });
    fireEvent.change(choice, { target: { value: 'studio' } });
    fireEvent.change(input('Veranstaltungen pro Ladevorgang'), { target: { value: '20' } });
    expect(choice).toHaveProperty('value', 'studio');
    fireEvent.change(input('Veranstaltungen pro Ladevorgang'), { target: { value: '' } });
    fireEvent.change(input('Punkte pro Tag im Kalender'), { target: { value: '3' } });
    expect(screen.queryByRole('button', { name: 'Abgleich bestätigen' })).toBeNull();
    expect(
      screen.getByText('Alle Änderungen gespeichert · zuletzt geprüft im Mainserver')
    ).toBeTruthy();
    // A later change starts fresh: the old rows and choices do not come back (review finding).
    saved();
    fireEvent.change(input('Veranstaltungen pro Ladevorgang'), { target: { value: '20' } });
    expect(screen.queryByRole('combobox', { name: /welcher Stand gilt/ })).toBeNull();
    clickSave();
    await screen.findByText('Gespeichert für App ab 5.0.0 (neueste)');
    const data = state.save.mock.lastCall?.[0].data;
    expect(data?.reviewedRevision).toBeUndefined();
    expect(data?.choices).toBeUndefined();
  });

  it('keeps edits while switching tabs', async () => {
    renderPage();
    await toggle();
    fireEvent.change(input('Punkte pro Tag im Kalender'), { target: { value: '7' } });
    openTab(/Veranstaltung melden/);
    openTab(/Liste und Kalender/);
    expect(input('Punkte pro Tag im Kalender')).toHaveProperty('value', '7');
    expect(screen.getByRole('tab', { name: /Liste und Kalender.*geändert/ })).toBeTruthy();
  });

  it('shows only a hint when globalSettings is missing', async () => {
    state.records = [];
    renderPage();
    await screen.findByText(
      'Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.'
    );
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('drops app defaults in a variant where a field takes effect only partly', async () => {
    renderPage();
    await toggle();
    await selectVersion('2');
    expect(
      screen.getByText('Ein Punkt je Veranstaltung, höchstens so viele. Wirkt erst ab App 3.2.3.')
    ).toBeTruthy();
    expect(screen.queryByText('Ohne Angabe: 15.')).toBeNull();
    expect(input('Veranstaltungen pro Ladevorgang').getAttribute('placeholder')).toBeNull();
  });

  it('asks to reload when the server refuses the intro after a conflict', async () => {
    newest({
      ...formButton,
      eventsSuggestionFormIntro: { state: 'value', value: 'Alt', html: false },
    });
    state.save
      .mockResolvedValueOnce({
        ok: true,
        data: {
          status: 'review',
          document: documentFor('5', 'r2', htmlStock),
          conflicts: ['eventsSuggestionFormIntro'],
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          status: 'invalid',
          errors: [{ field: 'eventsSuggestionFormIntro', code: 'htmlReplaceRequired' }],
        },
      });
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    fireEvent.change(input('Einleitung im Formular (optional)'), { target: { value: 'Neu' } });
    clickSave();
    fireEvent.change(
      await screen.findByRole('combobox', { name: 'Veranstaltung melden: welcher Stand gilt?' }),
      { target: { value: 'studio' } }
    );
    fireEvent.click(screen.getByRole('button', { name: 'Abgleich bestätigen' }));
    expect(
      await screen.findByText(
        'Der Stand im Mainserver hat sich geändert. Bitte laden Sie die Seite neu und prüfen Sie „Veranstaltung melden“.'
      )
    ).toBeTruthy();
  });

  it('shows a legacy button as „Kein Button“ with its hint and saves other fields alone', async () => {
    newest({ eventsSuggestionButton: { state: 'missing' } });
    saved();
    renderPage();
    await toggle();
    fireEvent.change(input('Punkte pro Tag im Kalender'), { target: { value: '4' } });
    openTab(/Veranstaltung melden/);
    expect(buttonSelect()).toHaveProperty('value', 'none');
    expect(
      screen.getByText('In Apps vor 4.0.3 erscheint hier ein Button über der Liste.')
    ).toBeTruthy();
    clickSave();
    await screen.findByText('Gespeichert für App ab 5.0.0 (neueste)');
    expect(lastChanges()).toEqual({ eventsCalendarDotCount: { set: 4 } });
  });

  it('asks before dropping HTML stock also while „Ersetzen“ is open (review finding)', async () => {
    newest(htmlStock);
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    fireEvent.click(screen.getByRole('button', { name: 'Ersetzen' }));
    fireEvent.change(buttonSelect(), { target: { value: 'none' } });
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Einleitung des Formulars wird entfernt')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Einleitung entfernen' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByText('Wird beim Speichern entfernt')).toBeTruthy();
    expect(screen.queryByText(/Bitte zuerst „Ersetzen“ wählen/)).toBeNull();
    expect(saveButton()).toBeTruthy();
  });

  it('asks for a text when „Ersetzen“ stays empty instead of removing the stock', async () => {
    newest(htmlStock);
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    fireEvent.click(screen.getByRole('button', { name: 'Ersetzen' }));
    expect(
      screen.getByText('Bitte einen Text eingeben oder „Ersetzen abbrechen“ wählen.')
    ).toBeTruthy();
    expect(saveButton()).toBeNull();
  });

  it('locks the button group when a stored button value is unreadable (contract)', async () => {
    newest({ eventsSuggestionUrl: { state: 'unsupported' } });
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    expect(buttonSelect()).toHaveProperty('disabled', true);
    expect(buttonSelect()).toHaveProperty('value', 'top');
    expect(screen.getByText(/^Unbekannte Einstellung in der Datei/)).toBeTruthy();
    expect(input('Hinweis über der Liste (optional)')).toHaveProperty('disabled', false);
  });

  it('shows an unknown button type as such, with a stored plain intro read only', async () => {
    newest({
      eventsSuggestionButton: { state: 'unsupported' },
      eventsSuggestionUrl: { state: 'missing' },
      eventsSuggestionFormIntro: { state: 'value', value: 'Bitte melden', html: false },
    });
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    expect(buttonSelect()).toHaveProperty('value', '');
    expect(
      within(buttonSelect()).getByRole('option', { name: 'Unbekannte Einstellung' })
    ).toBeTruthy();
    const intro = input('Einleitung im Formular (optional)');
    expect(intro).toHaveProperty('value', 'Bitte melden');
    expect(intro).toHaveProperty('disabled', true);
  });

  it('marks a stored plain intro that the link choice drops', async () => {
    newest({
      ...formButton,
      eventsSuggestionFormIntro: { state: 'value', value: 'Bitte melden', html: false },
    });
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    fireEvent.click(screen.getByRole('radio', { name: 'Link öffnen' }));
    // Before a link is typed the choice is already unsaved and the intro is marked (browser check).
    expect(screen.getByText('Wird beim Speichern entfernt')).toBeTruthy();
    expect(
      screen.queryByText('Alle Änderungen gespeichert · zuletzt geprüft im Mainserver')
    ).toBeNull();
    expect(saveButton()).toBeNull();
    fireEvent.change(input('Link'), { target: { value: 'https://a.example.org' } });
    expect(screen.getByText('Wird beim Speichern entfernt')).toBeTruthy();
    expect(saveButton()).toBeTruthy();
  });

  it('links the HTML stock error to the read-only intro (PR review, WCAG 1.3.1)', async () => {
    newest({ eventsSuggestionFormIntro: { state: 'value', value: HTML, html: true } });
    renderPage();
    await toggle();
    openTab(/Veranstaltung melden/);
    fireEvent.change(input('Beschriftung des Buttons'), { target: { value: 'Neu' } });
    const message = 'Die Einleitung enthält HTML. Bitte zuerst „Festlegung entfernen“ wählen.';
    const described = (
      input('Einleitung im Formular (optional)').getAttribute('aria-describedby') ?? ''
    )
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent);
    expect(described).toContain(message);
  });

  it('keeps keyboard focus in the field after inline actions (WCAG 2.4.3)', async () => {
    newest(htmlStock);
    renderPage();
    await toggle();
    fireEvent.click(panel().getByRole('button', { name: 'Festlegung entfernen' }));
    expect(document.activeElement).toBe(input('Punkte pro Tag im Kalender'));
    openTab(/Veranstaltung melden/);
    // A keyboard user activates the focused button; jsdom does not move focus on click.
    const press = (name: string) => {
      const button = screen.getByRole('button', { name });
      button.focus();
      fireEvent.click(button);
    };
    press('Ersetzen');
    await waitFor(() =>
      expect(document.activeElement).toBe(input('Einleitung im Formular (optional)'))
    );
    press('Ersetzen abbrechen');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Ersetzen' }))
    );
  });

  it('lists several calendar sources each in the quotes of the language', async () => {
    newest({ eventsCalendarSources: { state: 'value', value: ['Baustellen', 'Märkte'] } });
    renderPage();
    await toggle();
    expect(screen.getByText(/Einträge aus „Baustellen“, „Märkte“\./)).toBeTruthy();
  });
});
