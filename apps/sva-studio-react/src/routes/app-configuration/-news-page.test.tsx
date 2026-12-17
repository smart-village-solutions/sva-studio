import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModulesArea } from './-app-versions';
import { AppModuleNewsPage } from './-news-page';
import {
  pageState as state,
  resetPageState,
  versionRecord as record,
} from '../../test/app-configuration-page-harness';

vi.mock('@tanstack/react-start', async () =>
  (await import('../../test/app-configuration-page-harness')).pageMocks.reactStart);
vi.mock('@tanstack/react-router', async () =>
  (await import('../../test/app-configuration-page-harness')).pageMocks.reactRouter);
vi.mock('../../lib/app-configuration-sync-api', async () =>
  (await import('../../test/app-configuration-page-harness')).pageMocks.syncApi);
vi.mock('../../providers/auth-provider', async () =>
  (await import('../../test/app-configuration-page-harness')).pageMocks.auth);
vi.mock('../../hooks/use-organization-context', async () =>
  (await import('../../test/app-configuration-page-harness')).pageMocks.organization);
vi.mock('../../providers/effective-access-provider', async () =>
  (await import('../../test/app-configuration-page-harness')).pageMocks.access);
vi.mock('../../routing/content-editor-leave-boundary', async () =>
  (await import('../../test/app-configuration-page-harness')).pageMocks.leaveBoundary);

// OpenSpec `add-app-news-configuration`, task 3.7.
const value = (stored: unknown) => ({ state: 'value', value: stored });
const missing = { state: 'missing' };
const general = {
  origin: 0,
  fingerprint: 'a',
  title: 'Nachrichten',
  titleDetail: 'Nachricht',
  button: 'Alle Nachrichten',
  categoryId: 4,
};
const official = {
  origin: 1,
  fingerprint: 'b',
  title: 'Amtliche Bekanntmachungen',
  titleDetail: 'Bekanntmachung',
  categoryId: '12',
};
const villages = {
  origin: 2,
  fingerprint: 'c',
  title: 'Aus den Ortsteilen',
  titleDetail: 'Meldung',
  indexCategoryIds: ['12', 15, 99],
};
const withoutHash = ({ fingerprint: _fingerprint, ...section }: typeof general | typeof official | typeof villages) =>
  section;
const stock = [general, official, villages];
const fieldsWith = (fields: object = {}) => ({
  newsListDateFormat: missing,
  newsDetailDateFormat: value('DD.MM.YYYY, HH:mm [Uhr]'),
  newsLimit: value(20),
  newsSections: value(stock),
  ...fields,
});
const documentFor = (id: string, fields: object = {}, extra: object = {}) => ({
  ...state.records.find((entry) => entry.id === id),
  canCopy: false,
  revision: 'r1',
  fields: fieldsWith(fields),
  derived: { newsHomeOverride: false },
  ...extra,
});
const show = (fields: object, extra: object = {}) => {
  state.documents['3'] = documentFor('3', fields, extra);
};

const fetchCategories = vi.fn();
const categories = [
  { id: '4', name: 'Allgemein' },
  { id: '12', name: 'Amtsblatt' },
  { id: '15', name: 'Ortsteile' },
];

const renderPage = () =>
  render(
    <AppModulesArea>
      <AppModuleNewsPage />
    </AppModulesArea>
  );
const tab = async (name: string) => {
  fireEvent.click(await screen.findByRole('tab', { name: new RegExp(`^${name}`) }));
  return within(screen.getByRole('tabpanel', { name: new RegExp(`^${name}`) }));
};
const sections = () => tab('Nachrichtenbereiche');
/** Opens a section and waits until the category names are there. */
const open = async (name: RegExp) => {
  const panel = await sections();
  const header = await panel.findByRole('button', { name });
  fireEvent.click(header);
  return within(panel.getByRole('region', { name }));
};
const headers = () =>
  screen
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent);
const type = (element: HTMLElement, text: string) =>
  fireEvent.change(element, { target: { value: text } });
const saveButton = () => screen.queryByRole('button', { name: 'Einstellungen speichern' });
const sent = () => state.save.mock.calls.at(-1)?.[0]?.data;
const save = async () => {
  fireEvent.click(saveButton()!);
  await waitFor(() => expect(state.save).toHaveBeenCalled());
};
const status = (text: string | RegExp) => screen.findByText(text);

beforeEach(() => {
  resetPageState({
    pathname: '/app-configuration/modules/news',
    records: [record('1', '2.1.0'), record('2', '3.0.0'), record('3', '5.0.0')],
    documentFor: (id) => documentFor(id),
  });
  fetchCategories.mockImplementation(async () => Response.json({ data: categories }));
  vi.stubGlobal('fetch', fetchCategories);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('News page: display', () => {
  it('shows the three settings with their help (frame 01)', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Nachrichten' })).toBeTruthy();
    const panel = await tab('Anzeige');
    const list = panel.getByRole('combobox', { name: 'Datum in Nachrichtenlisten' });
    expect(list).toHaveProperty('value', 'DD.MM.YYYY');
    expect(within(list).getAllByRole('option').map((option) => option.textContent)).toEqual([
      '12.03.2026',
      '12.03.2026, 14:30 Uhr',
      'Do., 12. März 2026',
    ]);
    expect(panel.getByText('Auf der Startseite und in der Übersicht. Ohne Angabe gilt: 12.03.2026.')).toBeTruthy();
    expect(panel.getByText('Oben in der geöffneten Nachricht.')).toBeTruthy();
    expect(panel.getByRole('textbox', { name: 'Nachrichten pro Ladevorgang' })).toHaveProperty('value', '20');
    expect(panel.getByText(/Gilt nur für die Liste, die über einen Bereich auf der Startseite geöffnet wird\. Höchstens 50\. Ohne Angabe gilt: 15\./)).toBeTruthy();
    // Only the set values can be removed: the detail date and the number.
    expect(panel.getAllByRole('button', { name: 'Festlegung entfernen' })).toHaveLength(2);
    expect(screen.queryByText('Nicht festgelegt')).toBeNull();
    expect(saveButton()).toBeNull();
    expect(await status(/^Alle Änderungen gespeichert/)).toBeTruthy();
  });

  it('keeps an own format until another one is chosen, and offers it again (frame 03)', async () => {
    show({ newsListDateFormat: value('DD.MM.YY') });
    renderPage();
    const panel = await tab('Anzeige');
    const list = panel.getByRole('combobox', { name: 'Datum in Nachrichtenlisten' });
    expect(list).toHaveProperty('value', 'DD.MM.YY');
    expect(within(list).getByRole('option', { name: 'Eigenes Format: TT.MM.JJ (z. B. 12.03.26)' })).toBeTruthy();
    expect(panel.getByText('Dieses Format steht schon in der Datei. Es bleibt, bis Sie ein anderes auswählen.')).toBeTruthy();
    type(panel.getByRole('textbox', { name: 'Nachrichten pro Ladevorgang' }), '10');
    await save();
    expect(sent().changes).toEqual({ newsLimit: { set: 10 } });
    type(list, 'dd., D. MMMM YYYY');
    expect(list).toHaveProperty('value', 'dd., D. MMMM YYYY');
    type(list, 'DD.MM.YY');
    expect(list).toHaveProperty('value', 'DD.MM.YY');
  });

  it('treats the shown default chosen again as no change, and saves a chosen or removed format', async () => {
    renderPage();
    const panel = await tab('Anzeige');
    const list = panel.getByRole('combobox', { name: 'Datum in Nachrichtenlisten' });
    type(list, 'dd., D. MMMM YYYY');
    expect(saveButton()).toBeTruthy();
    type(list, 'DD.MM.YYYY');
    expect(saveButton()).toBeNull();
    type(list, 'dd., D. MMMM YYYY');
    fireEvent.click(panel.getAllByRole('button', { name: 'Festlegung entfernen' })[1]!);
    await save();
    expect(sent().changes).toEqual({
      newsListDateFormat: { set: 'dd., D. MMMM YYYY' },
      newsDetailDateFormat: { remove: true },
    });
  });

  it('names an empty value in the file and what the app does then', async () => {
    show({ newsListDateFormat: { state: 'null' }, newsLimit: { state: 'null' } });
    renderPage();
    const panel = await tab('Anzeige');
    expect(panel.getAllByText('Leer in der Datei')).toHaveLength(2);
    expect(panel.getByText(/Die App zeigt das Datum dann unformatiert/)).toBeTruthy();
    expect(panel.getByText(/Der Standard von 15 greift dann nicht\./)).toBeTruthy();
    expect(saveButton()).toBeNull();
    fireEvent.click(panel.getAllByRole('button', { name: 'Festlegung entfernen' })[0]!);
    await save();
    expect(sent().changes).toEqual({ newsListDateFormat: { remove: true } });
  });

  it('checks a changed number, but never a stored one', async () => {
    show({ newsLimit: value(80) });
    renderPage();
    const panel = await tab('Anzeige');
    const limit = panel.getByRole('textbox', { name: 'Nachrichten pro Ladevorgang' });
    for (const typed of ['0', '51', '2,5']) {
      type(limit, typed);
      expect(panel.getByText('Bitte eine ganze Zahl von 1 bis 50 eingeben.')).toBeTruthy();
      expect(saveButton()).toBeNull();
    }
    expect(await status(/^Ungespeicherte Änderungen · Speichern erst/)).toBeTruthy();
    type(limit, '80');
    expect(await status(/^Alle Änderungen gespeichert/)).toBeTruthy();
    type(panel.getByRole('combobox', { name: 'Datum in der Nachricht' }), 'DD.MM.YYYY');
    await save();
    expect(sent().changes).toEqual({ newsDetailDateFormat: { set: 'DD.MM.YYYY' } });
  });
});

describe('News page: sections', () => {
  it('lists the sections with position, title and category; one is open at a time (frame 02)', async () => {
    renderPage();
    const first = await open(/^1 · Nachrichten · Kategorie Allgemein/);
    expect(headers()).toEqual([
      '1 · Nachrichten · Kategorie Allgemein',
      '2 · Amtliche Bekanntmachungen · Kategorie Amtsblatt',
      '3 · Aus den Ortsteilen · 3 Kategorien',
    ]);
    expect(first.getByRole('textbox', { name: 'Überschrift' })).toHaveProperty('value', 'Nachrichten');
    expect(first.getByRole('textbox', { name: 'Titel in der Nachricht' })).toHaveProperty('value', 'Nachricht');
    expect(first.getByRole('textbox', { name: 'Button-Text (optional)' })).toHaveProperty('value', 'Alle Nachrichten');
    expect(first.getByRole('button', { name: 'Nach oben' })).toHaveProperty('disabled', true);
    expect(first.getByRole('button', { name: 'Nach unten' })).toHaveProperty('disabled', false);
    const last = await open(/^3 · Aus den Ortsteilen/);
    expect(screen.getAllByRole('region', { name: /^\d · / })).toHaveLength(1);
    expect(last.getByRole('button', { name: 'Nach unten' })).toHaveProperty('disabled', true);
    expect(last.getByText('Kategorie mit ID 99 (keine Nachrichtenkategorie)')).toBeTruthy();
  });

  it('asks the shared route for the news categories', async () => {
    renderPage();
    await open(/Kategorie Allgemein/);
    expect(String(fetchCategories.mock.calls[0]?.[0])).toBe('/api/v1/mainserver/categories?dataType=news_item');
  });

  it('sends the whole list with the changed key and the types of the IDs', async () => {
    renderPage();
    const second = await open(/^2 · Amtliche.*Amtsblatt/);
    type(second.getByRole('textbox', { name: 'Überschrift' }), 'Amtsblatt');
    await save();
    expect(sent().changes).toEqual({
      newsSections: {
        set: [withoutHash(general), { ...withoutHash(official), title: 'Amtsblatt' }, withoutHash(villages)],
      },
    });
  });

  it('is no change once a text, the order or a category is back at the loaded state', async () => {
    renderPage();
    const first = await open(/^1 · .*Allgemein/);
    const title = first.getByRole('textbox', { name: 'Überschrift' });
    type(title, 'Neu');
    expect(saveButton()).toBeTruthy();
    type(title, 'Nachrichten');
    expect(saveButton()).toBeNull();
    fireEvent.click(first.getByRole('button', { name: 'Nach unten' }));
    expect(saveButton()).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Nach oben' }));
    expect(saveButton()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Kategorie' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Alle Nachrichten' }));
    expect(saveButton()).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Kategorie' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Allgemein' }));
    expect(saveButton()).toBeNull();
  });

  it('moves a section, keeps it open and keeps the focus on it', async () => {
    renderPage();
    const second = await open(/^2 · Amtliche.*Amtsblatt/);
    const up = second.getByRole('button', { name: 'Nach oben' });
    up.focus();
    fireEvent.click(up);
    expect(headers()[0]).toBe('1 · Amtliche Bekanntmachungen · Kategorie Amtsblatt');
    const region = within(screen.getByRole('region', { name: /^1 · Amtliche/ }));
    // „Nach oben“ is disabled at the edge, so the focus goes to its neighbour.
    expect(document.activeElement).toBe(region.getByRole('button', { name: 'Nach unten' }));
    expect(screen.getByText('„Amtliche Bekanntmachungen“ steht jetzt an Position 1 von 3.')).toBeTruthy();
    await save();
    expect(sent().changes.newsSections.set.map((section: { origin: number }) => section.origin)).toEqual([1, 0, 2]);
  });

  it('keeps the saved section open at its place and counts from there on the next save', async () => {
    const moved = [
      { ...official, origin: 0 },
      { ...general, origin: 1 },
      villages,
    ];
    state.save.mockResolvedValue({
      ok: true,
      data: { status: 'saved', document: documentFor('3', { newsSections: value(moved) }, { revision: 'r2' }) },
    });
    renderPage();
    const second = await open(/^2 · Amtliche.*Amtsblatt/);
    fireEvent.click(second.getByRole('button', { name: 'Nach oben' }));
    await save();
    expect(await status(/^Alle Änderungen gespeichert/)).toBeTruthy();
    const region = within(screen.getByRole('region', { name: /^1 · Amtliche/ }));
    type(region.getByRole('textbox', { name: 'Überschrift' }), 'Amtsblatt');
    state.save.mockClear();
    await save();
    expect(sent()).toMatchObject({ baselineRevision: 'r2' });
    expect(sent().changes.newsSections.set.map(({ origin, title }: typeof general) => [origin, title])).toEqual([
      [0, 'Amtsblatt'],
      [1, 'Nachrichten'],
      [2, 'Aus den Ortsteilen'],
    ]);
  });

  it('adds a section, opens it, focuses its first field and requires both titles', async () => {
    renderPage();
    const panel = await sections();
    fireEvent.click(panel.getByRole('button', { name: 'Bereich hinzufügen' }));
    const added = within(await screen.findByRole('region', { name: /^4 · Neuer Bereich · Alle Nachrichten/ }));
    const title = added.getByRole('textbox', { name: 'Überschrift' });
    expect(document.activeElement).toBe(title);
    expect(saveButton()).toBeNull();
    expect(added.getByText('Bitte eine Überschrift angeben.')).toBeTruthy();
    type(title, 'Vereine');
    expect(added.getByText('Bitte einen Titel in der Nachricht angeben.')).toBeTruthy();
    type(added.getByRole('textbox', { name: 'Titel in der Nachricht' }), 'Meldung');
    fireEvent.click(added.getByRole('button', { name: 'Kategorie' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Ortsteile' }));
    await save();
    expect(sent().changes.newsSections.set[3]).toEqual({
      origin: null,
      title: 'Vereine',
      titleDetail: 'Meldung',
      categoryId: 15,
    });
  });

  it('marks a section with an error in its closed header and limits texts to 80 characters', async () => {
    renderPage();
    const first = await open(/^1 · .*Allgemein/);
    type(first.getByRole('textbox', { name: 'Button-Text (optional)' }), 'x'.repeat(81));
    expect(first.getByText('Höchstens 80 Zeichen.')).toBeTruthy();
    expect(saveButton()).toBeNull();
    await open(/^2 · /);
    expect(screen.getByRole('button', { name: /^1 · Nachrichten.*Fehler/ })).toBeTruthy();
  });

  it('removes the button text and one section without a question', async () => {
    renderPage();
    const first = await open(/^1 · .*Allgemein/);
    type(first.getByRole('textbox', { name: 'Button-Text (optional)' }), '');
    const second = await open(/^2 · /);
    fireEvent.click(second.getByRole('button', { name: 'Bereich entfernen' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^2 · Aus den Ortsteilen/ }));
    await save();
    const { button: _button, ...withoutButton } = withoutHash(general) as typeof general;
    expect(sent().changes.newsSections.set).toEqual([withoutButton, withoutHash(villages)]);
  });

  it('asks before the last section goes and removes the whole key, never an empty list', async () => {
    show({ newsSections: value([general]) });
    renderPage();
    const only = await open(/^1 · .*Allgemein/);
    const ask = () => fireEvent.click(only.getByRole('button', { name: 'Bereich entfernen' }));
    ask();
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(
      dialog.getByText('Ohne eigenen Bereich zeigt die App wieder ihren Standardbereich „Nachrichten“ mit allen Nachrichten.')
    ).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'Abbrechen' }));
    expect(headers()).toHaveLength(1);
    ask();
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Bereich entfernen' }));
    expect(screen.getByText(/^Die App zeigt einen Bereich „Nachrichten“ mit allen Nachrichten\./)).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Ersten Bereich anlegen' }))
    );
    await save();
    expect(sent().changes).toEqual({ newsSections: { remove: true } });
  });

  it('explains a missing list and creates the first section (frame 04)', async () => {
    show({ newsSections: missing });
    renderPage();
    const panel = await sections();
    expect(
      panel.getByText(
        'Die App zeigt einen Bereich „Nachrichten“ mit allen Nachrichten. Legen Sie Bereiche an, wenn Sie Nachrichten nach Kategorien trennen möchten.'
      )
    ).toBeTruthy();
    expect(saveButton()).toBeNull();
    fireEvent.click(panel.getByRole('button', { name: 'Ersten Bereich anlegen' }));
    const region = within(screen.getByRole('region', { name: /^1 · Neuer Bereich/ }));
    type(region.getByRole('textbox', { name: 'Überschrift' }), 'A');
    type(region.getByRole('textbox', { name: 'Titel in der Nachricht' }), 'B');
    await save();
    expect(sent().changes).toEqual({ newsSections: { set: [{ origin: null, title: 'A', titleDetail: 'B' }] } });
  });

  it('offers no further section at 20, with the reason', async () => {
    show({ newsSections: value(Array.from({ length: 20 }, (_, origin) => ({ ...general, origin }))) });
    renderPage();
    const panel = await sections();
    expect(panel.queryByRole('button', { name: 'Bereich hinzufügen' })).toBeNull();
    expect(panel.getByText('Höchstens 20 Bereiche.')).toBeTruthy();
  });

  it('locks an unsupported list, while other fields still save', async () => {
    show({ newsSections: { state: 'unsupported' } });
    renderPage();
    const panel = await sections();
    expect(panel.getByText('Vorhandener Wert nicht unterstützt')).toBeTruthy();
    expect(panel.queryByRole('button', { name: /Bereich/ })).toBeNull();
    const display = await tab('Anzeige');
    type(display.getByRole('textbox', { name: 'Nachrichten pro Ladevorgang' }), '10');
    await save();
    expect(sent().changes).toEqual({ newsLimit: { set: 10 } });
  });

  it('keeps unknown categories, adds one by name and compares the choice without its order', async () => {
    renderPage();
    const third = await open(/^3 · .*3 Kategorien/);
    const choose = async (name: string) =>
      fireEvent.click(await screen.findByRole('checkbox', { name }));
    fireEvent.click(third.getByRole('button', { name: /^Weitere Kategorien/ }));
    await choose('Amtsblatt');
    expect(saveButton()).toBeTruthy();
    await choose('Amtsblatt');
    expect(saveButton()).toBeNull();
    await choose('Allgemein');
    await save();
    expect(sent().changes.newsSections.set[2].indexCategoryIds).toEqual(['12', 15, 99, 4]);
  });

  it('says that the categories are loading while the choices are locked', async () => {
    let answer: (response: Response) => void = () => undefined;
    fetchCategories.mockImplementation(() => new Promise<Response>((resolve) => (answer = resolve)));
    renderPage();
    const panel = await sections();
    expect(panel.getByText('Kategorien werden geladen …').getAttribute('role')).toBe('status');
    answer(Response.json({ data: categories }));
    expect(await panel.findByRole('button', { name: /Kategorie Allgemein/ })).toBeTruthy();
    expect(panel.queryByText('Kategorien werden geladen …')).toBeNull();
  });

  it('says when the categories cannot be loaded, keeps the IDs and loads them again', async () => {
    fetchCategories.mockImplementation(async () => Response.json({ error: 'x', message: 'x' }, { status: 502 }));
    renderPage();
    const first = await open(/^1 · Nachrichten · Kategorie mit ID 4/);
    expect(screen.getByText('Die Kategorien konnten nicht geladen werden.')).toBeTruthy();
    expect(first.getByRole('button', { name: 'Kategorie' })).toHaveProperty('disabled', true);
    type(first.getByRole('textbox', { name: 'Überschrift' }), 'Neu');
    expect(saveButton()).toBeTruthy();
    fetchCategories.mockImplementation(async () => Response.json({ data: categories }));
    const retry = screen.getByRole('button', { name: 'Erneut laden' });
    retry.focus();
    fireEvent.click(retry);
    expect(await screen.findByRole('button', { name: /^1 · Neu · Kategorie Allgemein/ })).toBeTruthy();
    // The button is gone; the focus is on the line that says so, not at the top of the page.
    expect(document.activeElement?.textContent).toBe('Die Kategorien sind geladen.');
  });

  it('opens the section the server refuses', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: {
        status: 'invalid',
        errors: [{ field: 'newsSections', code: 'missingRequired', item: { index: 1, key: 'titleDetail' } }],
      },
    });
    renderPage();
    const display = await tab('Anzeige');
    type(display.getByRole('textbox', { name: 'Nachrichten pro Ladevorgang' }), '10');
    await save();
    const region = within(await screen.findByRole('region', { name: /^2 · Amtliche/ }));
    expect(region.getByText('Bitte einen Titel in der Nachricht angeben.')).toBeTruthy();
  });
});

describe('News page: states', () => {
  it('names blocks of the home screen with their own values', async () => {
    show({}, { derived: { newsHomeOverride: true } });
    renderPage();
    expect(
      await screen.findByText(
        'Auf der Startseite der App gelten für einen Nachrichtenblock eigene Bereiche oder eine eigene Anzahl. Diese pflegen Sie auf der Seite „Startseite“.'
      )
    ).toBeTruthy();
  });

  it('spells the area choice like its tab', async () => {
    renderPage();
    expect(await screen.findByRole('tablist', { name: 'Nachrichtenbereiche' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Nachrichtenbereiche' })).toBeTruthy();
  });

  it('shows no such hint without them', async () => {
    renderPage();
    await tab('Anzeige');
    expect(screen.queryByText(/eigene Bereiche oder eine eigene Anzahl/)).toBeNull();
  });

  it('is read-only without the update right', async () => {
    state.canWrite = false;
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Nachrichten ansehen' })).toBeTruthy();
    expect(screen.getByText(/Nachrichten-Einstellungen der App bearbeiten/)).toBeTruthy();
    const first = await open(/^1 · .*Allgemein/);
    expect(first.getByRole('textbox', { name: 'Überschrift' })).toHaveProperty('disabled', true);
    expect(screen.queryByRole('button', { name: /Nach oben|Nach unten|Bereich (entfernen|hinzufügen)|Festlegung/ })).toBeNull();
    expect(saveButton()).toBeNull();
  });

  it('shows no invitation to add sections without the right', async () => {
    state.canWrite = false;
    show({ newsSections: missing });
    renderPage();
    const panel = await sections();
    expect(panel.getByText('Die App zeigt einen Bereich „Nachrichten“ mit allen Nachrichten.')).toBeTruthy();
    expect(panel.queryByRole('button', { name: /anlegen|hinzufügen/ })).toBeNull();
  });

  it('locks an older version and, once unlocked, every field before its app version', async () => {
    renderPage();
    type(await screen.findByRole('combobox', { name: 'App-Version' }), '1');
    expect(await screen.findByText('Ältere Version')).toBeTruthy();
    let display = await tab('Anzeige');
    expect(display.queryByRole('button', { name: 'Festlegung entfernen' })).toBeNull();
    expect(saveButton()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Diese Version bearbeiten' }));
    display = await tab('Anzeige');
    expect(display.getByText('Auf der Startseite und in der Übersicht. Wirkt erst ab App 5.0.0.')).toBeTruthy();
    for (const name of ['Datum in Nachrichtenlisten', 'Datum in der Nachricht'])
      expect(display.getByRole('combobox', { name })).toHaveProperty('disabled', true);
    expect(display.getByText(/Wirkt erst ab App 3\.2\.6\.$/)).toBeTruthy();
    const first = await open(/^1 · .*Allgemein/);
    expect(first.getByText('Mehrere Werte möglich. Wirkt erst ab App 3.0.0.')).toBeTruthy();
    expect(first.getByRole('button', { name: /^Weitere Kategorien/ })).toHaveProperty('disabled', true);
    expect(first.getByRole('textbox', { name: 'Überschrift' })).toHaveProperty('disabled', false);
    // A new section there has no further categories to choose either.
    fireEvent.click((await sections()).getByRole('button', { name: 'Bereich hinzufügen' }));
    const added = within(screen.getByRole('region', { name: /Neuer Bereich/ }));
    expect(added.getByRole('button', { name: /^Weitere Kategorien/ })).toHaveProperty('disabled', true);
  });

  it('names a refusal below the minimum version', async () => {
    state.save.mockResolvedValue({ ok: true, data: { status: 'rejected', reason: 'belowMinAppVersion' } });
    renderPage();
    type((await tab('Anzeige')).getByRole('textbox', { name: 'Nachrichten pro Ladevorgang' }), '10');
    await save();
    expect(await screen.findByText(/wirkt in der gewählten App-Version noch nicht/)).toBeTruthy();
  });

  it('offers only the Mainserver state for the sections in a conflict', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: {
        status: 'review',
        conflicts: ['newsLimit', 'newsSections'],
        document: documentFor('3', { newsLimit: value(30), newsSections: value([official]) }, { revision: 'r2' }),
      },
    });
    renderPage();
    type((await tab('Anzeige')).getByRole('textbox', { name: 'Nachrichten pro Ladevorgang' }), '10');
    const first = await open(/^1 · .*Allgemein/);
    type(first.getByRole('textbox', { name: 'Überschrift' }), 'Neu');
    await save();
    const list = await screen.findByRole('combobox', { name: 'Nachrichtenbereiche: welcher Stand gilt?' });
    expect(within(list).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Bitte wählen',
      'Stand im Mainserver übernehmen',
    ]);
    expect(screen.getByText(/müssen Sie danach neu vornehmen/)).toBeTruthy();
    const confirm = screen.getByRole('button', { name: 'Abgleich bestätigen' });
    expect(confirm).toHaveProperty('disabled', true);
    type(list, 'mainserver');
    type(screen.getByRole('combobox', { name: 'Nachrichten pro Ladevorgang: welcher Stand gilt?' }), 'studio');
    state.save.mockClear();
    fireEvent.click(confirm);
    await waitFor(() => expect(state.save).toHaveBeenCalled());
    expect(sent()).toMatchObject({
      reviewedRevision: 'r2',
      choices: { newsLimit: 'studio', newsSections: 'mainserver' },
    });
  });

  it('closes the open section when the Mainserver state replaces my sections', async () => {
    const foreign = [
      { ...official, origin: 0 },
      { ...general, origin: 1 },
    ];
    const document = documentFor('3', { newsSections: value(foreign) }, { revision: 'r2' });
    state.save.mockResolvedValueOnce({
      ok: true,
      data: { status: 'review', conflicts: ['newsSections'], document },
    });
    state.save.mockResolvedValueOnce({ ok: true, data: { status: 'saved', document } });
    renderPage();
    const first = await open(/^1 · .*Allgemein/);
    type(first.getByRole('textbox', { name: 'Überschrift' }), 'Neu');
    await save();
    type(await screen.findByRole('combobox', { name: 'Nachrichtenbereiche: welcher Stand gilt?' }), 'mainserver');
    fireEvent.click(screen.getByRole('button', { name: 'Abgleich bestätigen' }));
    expect(await screen.findByRole('button', { name: /^1 · Amtliche/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: /^\d · / })).toBeNull();
  });

  it('says that only other details differ when the headings are the same', async () => {
    const changed = [{ ...general, categoryId: 15 }, official, villages];
    state.documents['2'] = documentFor('2', { newsSections: value(changed) });
    state.save.mockResolvedValue({
      ok: true,
      data: {
        status: 'review',
        conflicts: ['newsSections'],
        document: documentFor('3', { newsSections: value(changed) }, { revision: 'r2' }),
      },
    });
    renderPage();
    const panel = await sections();
    fireEvent.click(await panel.findByRole('button', { name: 'In 1 anderen Version abweichend' }));
    const same = 'Nachrichten, Amtliche Bekanntmachungen, Aus den Ortsteilen (gleiche Überschriften, andere Angaben)';
    expect(panel.getByText(`App 3.0.0 bis vor 5.0.0: ${same}`)).toBeTruthy();
    const first = await open(/^1 · .*Allgemein/);
    type(first.getByRole('textbox', { name: 'Button-Text (optional)' }), 'Mehr');
    await save();
    expect(await screen.findByText(new RegExp(`Ihre Änderung: .*andere Angaben\\) · jetzt im Mainserver: .*andere Angaben\\)$`))).toBeTruthy();
  });

  it('names the sections of other versions that differ', async () => {
    state.documents['2'] = documentFor('2', { newsSections: value([official]) });
    state.documents['1'] = documentFor('1');
    renderPage();
    const panel = await sections();
    fireEvent.click(await panel.findByRole('button', { name: 'In 1 anderen Version abweichend' }));
    expect(panel.getByText(/App 3\.0\.0 bis vor 5\.0\.0: Amtliche Bekanntmachungen$/)).toBeTruthy();
  });

  it('shows only the hint for a missing file', async () => {
    state.records = [];
    renderPage();
    expect(await screen.findByText(/^Für diese App gibt es diese Einstellungen noch nicht\./)).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByText('Keine Änderungen')).toBeTruthy();
  });
});
