import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tile as ServiceTileProjection } from './-vouchers-draft';
import { AppModulesArea } from './-app-versions';
import { AppModuleVouchersPage } from './-vouchers-page';
import { pageState as state, resetPageState } from '../../test/app-configuration-page-harness';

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

// OpenSpec `add-app-vouchers-configuration`, task 4.8.
const record = (id: string, version: string | null) => ({
  id,
  name: 'voucherHome',
  version,
  updatedAt: '2026-12-01T00:00:00Z',
});
// Typed per tile key by the projection; the tests only need the shape.
const value = (stored: unknown) => ({ state: 'value', value: stored }) as never;
const missing = { state: 'missing' } as const;
const tile = (origin: number, overrides: Partial<ServiceTileProjection> = {}): ServiceTileProjection =>
  ({
    origin,
    identity: `tile-${origin}`,
    fingerprint: `fp-${origin}`,
    editable: true,
    target: { routeName: 'VoucherIndex', query: 'vouchers' },
    categoryId: null,
    categoryCount: 0,
    hasIcon: false,
    tile: value(`https://bilder.example/kachel-${origin}.jpg`),
    accessibilityLabel: value(`Kachel ${origin}`),
    title: missing,
    headerImage: missing,
    showFilter: missing,
    limit: missing,
    order: missing,
    ...overrides,
  }) as ServiceTileProjection;
const stock = [
  tile(0, { title: value('Alle Gutscheine'), limit: value(20), order: value('createdAt_DESC') }),
  tile(1, { title: value('Gastronomie'), categoryId: '12', categoryCount: 2 }),
  tile(2, { title: value('Einzelhandel') }),
];
const documentFor = (id: string, tiles: unknown = stock, revision = 'r1') => ({
  ...state.records.find((entry) => entry.id === id),
  canCopy: false,
  revision,
  fields: tiles === null ? null : { voucherTiles: value(tiles) },
});

const renderPage = () =>
  render(
    <AppModulesArea>
      <AppModuleVouchersPage />
    </AppModulesArea>
  );
const saveButton = () => screen.queryByRole('button', { name: 'Einstellungen speichern' });
const panel = async (name: string) => {
  const tab = await screen.findByRole('tab', { name: new RegExp(`^${name}`) });
  fireEvent.click(tab);
  return screen.getByRole('tabpanel', { name: new RegExp(`^${name}`) });
};
const sent = () => state.save.mock.calls.at(-1)?.[0]?.data;

beforeEach(() => {
  resetPageState({
    pathname: '/app-configuration/modules/vouchers',
    records: [record('1', '2.1.0'), record('2', '4.0.0'), record('3', '5.0.0')],
    documentFor: (id) => documentFor(id),
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('Voucher page', () => {
  it('shows one tab per tile in file order without icons and no action to add or remove tiles', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Gutscheine' })).toBeTruthy();
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((entry) => entry.textContent)).toEqual(['Alle Gutscheine', 'Gastronomie', 'Einzelhandel']);
    expect(screen.getByRole('combobox', { name: 'App-Version' })).toHaveProperty('value', '3');
    expect(screen.getByText('Datei „voucherHome“')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /hinzufügen|entfernen.*Kachel|verschieben/i })).toBeNull();
    const first = await panel('Alle Gutscheine');
    expect(within(first).getByText('Kachel 1 von 3 in der App. Öffnet eine Gutscheinliste.')).toBeTruthy();
    expect(within(first).getByText('kachel-0.jpg')).toBeTruthy();
    expect(within(first).getByText('Kein Bild ausgewählt')).toBeTruthy();
    expect(within(first).getByRole('button', { name: 'Bild auswählen' })).toBeTruthy();
    // Emptying the title removes it; the row has no reset of its own (frame 01).
    expect(within(first).getAllByRole('button', { name: 'Festlegung entfernen' })).toHaveLength(2);
    expect(within(first).getByText('Gutscheine')).toBeTruthy();
    expect(within(first).getAllByText('Ohne Angabe gilt: Neueste zuerst.')).toHaveLength(1);
    expect(within(first).getByText(/Höchstens 50\./)).toBeTruthy();
    expect(within(first).getByText(/Höchstens 200 Zeichen\./)).toBeTruthy();
    expect(within(first).getByRole('textbox', { name: 'Titel der Gutscheinliste' })).toHaveProperty(
      'value',
      'Alle Gutscheine'
    );
    expect(within(first).getByRole('switch', { name: 'Kategorie-Auswahl über der Liste zeigen' }).getAttribute('aria-checked')).toBe('true');
    expect(within(first).getByText(/Ohne Angabe gilt: Auswahl wird gezeigt\./)).toBeTruthy();
    expect(within(first).getByRole('combobox', { name: 'Sortierung' })).toHaveProperty('value', 'createdAt_DESC');
    expect(within(first).getByText(/Öffnet: Gutscheinliste\. Diese Angaben bleiben/)).toBeTruthy();
    expect(saveButton()).toBeNull();
  });

  it('names fixed categories, icons and the personalisation (decisions 10 and 11)', async () => {
    state.documents['3'] = documentFor('3', [
      tile(0, { title: value('Gastronomie'), categoryId: '12', categoryCount: 2, hasIcon: true }),
    ]);
    renderPage();
    const tab = await panel('Gastronomie');
    expect(within(tab).getByText(/Öffnet: Gutscheinliste · Feste Kategorie: 12 · Kategorien: 2 hinterlegt\./)).toBeTruthy();
    expect(within(tab).getByText(/Ab App 4\.3\.0 blendet die App die Auswahl dann aus\./)).toBeTruthy();
    expect(within(tab).getByText('Diese Kachel zeigt ein Symbol, das Bild wird nicht genutzt.')).toBeTruthy();
    expect(
      within(tab).getByText(
        'Ist in der App die persönliche Anordnung aktiv, setzt eine Änderung die Anordnung dieser Kachel zurück.'
      )
    ).toBeTruthy();
  });

  it('sends only the changed key of the changed tile and shows the saved state', async () => {
    state.save.mockResolvedValue({ ok: true, data: { status: 'saved', document: documentFor('3', stock, 'r2') } });
    renderPage();
    const second = await panel('Gastronomie');
    fireEvent.change(within(second).getByRole('textbox', { name: 'Titel der Gutscheinliste' }), {
      target: { value: 'Essen und Trinken' },
    });
    expect(screen.getByRole('tab', { name: /Gastronomie/ }).textContent).toContain('geändert');
    fireEvent.click(saveButton()!);
    await screen.findByText('Gespeichert für App ab 5.0.0 (neueste)');
    expect(sent()).toMatchObject({
      id: '3',
      changes: { voucherTiles: { tiles: [{ origin: 1, changes: { title: { set: 'Essen und Trinken' } } }] } },
    });
  });

  it('writes nothing for a change back to the loaded value', async () => {
    renderPage();
    const first = await panel('Alle Gutscheine');
    const title = within(first).getByRole('textbox', { name: 'Titel der Gutscheinliste' });
    fireEvent.change(title, { target: { value: 'Neu' } });
    fireEvent.change(title, { target: { value: 'Alle Gutscheine' } });
    expect(saveButton()).toBeNull();
    expect(screen.getByText('Alle Änderungen gespeichert · zuletzt geprüft im Mainserver')).toBeTruthy();
  });

  it('treats a value typed back to the stock as no change and does not check it (PR #2580 review)', async () => {
    state.documents['3'] = documentFor('3', [
      tile(0, { title: value('Alt '), limit: value(500), accessibilityLabel: value('x'.repeat(250)) }),
      tile(1, { title: value('Leer'), accessibilityLabel: value('') }),
    ]);
    state.save.mockResolvedValue({ ok: true, data: { status: 'saved', document: documentFor('3') } });
    renderPage();
    const first = await panel('Alt');
    const limit = within(first).getByRole('textbox', { name: 'Höchstzahl angezeigter Gutscheine' });
    fireEvent.change(limit, { target: { value: '5000' } });
    fireEvent.change(limit, { target: { value: '500' } });
    const title = within(first).getByRole('textbox', { name: 'Titel der Gutscheinliste' });
    fireEvent.change(title, { target: { value: 'Alt' } });
    fireEvent.change(title, { target: { value: 'Alt ' } });
    const label = within(first).getByRole('textbox', { name: 'Text für Screenreader' });
    fireEvent.change(label, { target: { value: 'kurz' } });
    fireEvent.change(label, { target: { value: 'x'.repeat(250) } });
    // Everything is back at the stock: nothing to save, no error.
    expect(saveButton()).toBeNull();
    expect(within(first).queryByText('Höchstens 200 Zeichen.')).toBeNull();
    expect(within(first).queryByText('Bitte eine ganze Zahl von 1 bis 50 eingeben.')).toBeNull();
    const second = await panel('Leer');
    const empty = within(second).getByRole('textbox', { name: 'Text für Screenreader' });
    fireEvent.change(empty, { target: { value: 'a' } });
    fireEvent.change(empty, { target: { value: '' } });
    expect(within(second).queryByText('Bitte einen Text für Screenreader angeben.')).toBeNull();
    expect(saveButton()).toBeNull();
    // Another field of the first tile still saves, the stock limit and text stay unchecked.
    fireEvent.click(screen.getByRole('tab', { name: /^Alt/ }));
    fireEvent.click(within(first).getByRole('switch', { name: 'Kategorie-Auswahl über der Liste zeigen' }));
    fireEvent.click(saveButton()!);
    await waitFor(() => expect(state.save).toHaveBeenCalled());
    expect(sent().changes.voucherTiles.tiles).toEqual([{ origin: 0, changes: { showFilter: { set: false } } }]);
  });

  it('takes an image address through the media picker and checks it (decision 6)', async () => {
    state.save.mockResolvedValue({ ok: true, data: { status: 'saved', document: documentFor('3') } });
    renderPage();
    const first = await panel('Alle Gutscheine');
    const byLink = async (url: string) => {
      fireEvent.click(within(first).getByRole('button', { name: 'Bild ändern' }));
      const dialog = await screen.findByRole('dialog');
      // The picker texts come from the plugin; the test shows their keys.
      fireEvent.click(within(dialog).getByRole('button', { name: 'vouchers.messages.mediaPickerLinkAction' }));
      fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: url } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'media.picker.useMedia' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };
    await byLink('http://bilder.example/alt.png');
    expect(within(first).getByText('alt.png')).toBeTruthy();
    expect(within(first).getByText(/Die Adresse muss mit https:\/\/ beginnen/)).toBeTruthy();
    expect(saveButton()).toBeNull();
    await byLink('https://bilder.example/neu/sommer.png');
    expect(within(first).getByText('sommer.png')).toBeTruthy();
    fireEvent.click(saveButton()!);
    await waitFor(() => expect(state.save).toHaveBeenCalled());
    expect(sent().changes.voucherTiles.tiles).toEqual([
      { origin: 0, changes: { tile: { set: 'https://bilder.example/neu/sommer.png' } } },
    ]);
  });

  it('removes the start page image and keeps the focus in the row', async () => {
    state.documents['3'] = documentFor('3', [
      tile(0, { title: value('Kopf'), headerImage: value('https://bilder.example/kopf.png') }),
    ]);
    state.save.mockResolvedValue({ ok: true, data: { status: 'saved', document: documentFor('3') } });
    renderPage();
    const first = await panel('Kopf');
    expect(within(first).getByText('kopf.png')).toBeTruthy();
    const group = within(first).getByRole('group', { name: 'Bild der Gutschein-Startseite (optional)' });
    fireEvent.click(within(group).getByRole('button', { name: 'Festlegung entfernen' }));
    const choose = within(group).getByRole('button', { name: 'Bild auswählen' });
    expect(document.activeElement).toBe(choose);
    expect(within(group).getByText('Kein Bild ausgewählt')).toBeTruthy();
    fireEvent.click(saveButton()!);
    await waitFor(() => expect(state.save).toHaveBeenCalled());
    expect(sent().changes.voucherTiles.tiles).toEqual([{ origin: 0, changes: { headerImage: { remove: true } } }]);
  });

  it('names an order stored as null and removes it', async () => {
    state.documents['3'] = documentFor('3', [tile(0, { title: value('Null'), order: { state: 'null' } as never })]);
    state.save.mockResolvedValue({ ok: true, data: { status: 'saved', document: documentFor('3') } });
    renderPage();
    const first = await panel('Null');
    expect(within(first).getByText(/In der Datei steht kein Wert \(null\)\./)).toBeTruthy();
    fireEvent.click(within(first).getByRole('button', { name: 'Festlegung entfernen' }));
    fireEvent.click(saveButton()!);
    await waitFor(() => expect(state.save).toHaveBeenCalled());
    expect(sent().changes.voucherTiles.tiles).toEqual([{ origin: 0, changes: { order: { remove: true } } }]);
  });

  it('keeps offering a custom stock order after another choice', async () => {
    state.documents['3'] = documentFor('3', [tile(0, { title: value('Eigen'), order: value('publicationDate_DESC') })]);
    renderPage();
    const first = await panel('Eigen');
    const order = within(first).getByRole('combobox', { name: 'Sortierung' });
    fireEvent.change(order, { target: { value: 'title_ASC' } });
    expect(saveButton()).toBeTruthy();
    expect(within(order).getByRole('option', { name: 'Eigene Sortierung (publicationDate_DESC)' })).toBeTruthy();
    fireEvent.change(order, { target: { value: 'publicationDate_DESC' } });
    expect(saveButton()).toBeNull();
  });

  it('says why a tile with an unreadable screen reader text cannot be changed', async () => {
    state.documents['3'] = documentFor('3', [
      tile(0, { title: value('Kaputt'), accessibilityLabel: { state: 'unsupported' } as never }),
    ]);
    renderPage();
    const first = await panel('Kaputt');
    fireEvent.change(within(first).getByRole('textbox', { name: 'Titel der Gutscheinliste' }), {
      target: { value: 'Neu' },
    });
    expect(within(first).getByText(/Der Text für Screenreader ist in der Datei nicht lesbar\./)).toBeTruthy();
    expect(within(first).queryByText('Bitte einen Text für Screenreader angeben.')).toBeNull();
    expect(saveButton()).toBeNull();
  });

  it('shows app defaults only where the tiles fully take effect (contract, decision 7)', async () => {
    state.records = [record('4', '3.5.0'), record('3', '5.0.0')];
    renderPage();
    await panel('Alle Gutscheine');
    expect(screen.getAllByText(/Ohne Angabe gilt/).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByRole('combobox', { name: 'App-Version' }), { target: { value: '4' } });
    const partial = await panel('Alle Gutscheine');
    expect(within(partial).queryByText(/Ohne Angabe gilt/)).toBeNull();
    expect(within(partial).getAllByText(/Wirkt erst ab App 4\.0\.0\./).length).toBeGreaterThan(0);
  });

  it('requires the screen-reader text only on a changed tile and marks its tab', async () => {
    state.documents['3'] = documentFor('3', [
      tile(0, { accessibilityLabel: missing, title: value('Ohne Text') }),
      tile(1, { title: value('Zweite') }),
    ]);
    state.save.mockResolvedValue({ ok: true, data: { status: 'saved', document: documentFor('3') } });
    renderPage();
    const second = await panel('Zweite');
    fireEvent.change(within(second).getByRole('textbox', { name: 'Titel der Gutscheinliste' }), {
      target: { value: 'Neu' },
    });
    expect(saveButton()).toBeTruthy();
    const first = await panel('Ohne Text');
    fireEvent.change(within(first).getByRole('textbox', { name: 'Titel der Gutscheinliste' }), {
      target: { value: 'Mit Titel' },
    });
    expect(within(first).getByText('Bitte einen Text für Screenreader angeben.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Ohne Text/ }).textContent).toContain('Fehler');
    expect(saveButton()).toBeNull();
    expect(
      screen.getByText('Ungespeicherte Änderungen · Speichern erst nach Korrektur der markierten Felder möglich')
    ).toBeTruthy();
  });

  it('checks limits and title length before saving', async () => {
    renderPage();
    const first = await panel('Alle Gutscheine');
    const limit = within(first).getByRole('textbox', { name: 'Höchstzahl angezeigter Gutscheine' });
    fireEvent.change(limit, { target: { value: '60' } });
    expect(within(first).getByText('Bitte eine ganze Zahl von 1 bis 50 eingeben.')).toBeTruthy();
    expect(saveButton()).toBeNull();
    fireEvent.change(limit, { target: { value: '' } });
    expect(within(first).queryByText('Bitte eine ganze Zahl von 1 bis 50 eingeben.')).toBeNull();
    fireEvent.change(within(first).getByRole('textbox', { name: 'Titel der Gutscheinliste' }), {
      target: { value: 'x'.repeat(201) },
    });
    expect(within(first).getByText('Höchstens 200 Zeichen.')).toBeTruthy();
  });

  it('removes the order and keeps an unknown valid order as „Eigene Sortierung“', async () => {
    state.documents['3'] = documentFor('3', [
      tile(0, { title: value('Eigene'), order: value('publicationDate_DESC') }),
    ]);
    state.save.mockResolvedValue({ ok: true, data: { status: 'saved', document: documentFor('3') } });
    renderPage();
    const first = await panel('Eigene');
    const order = within(first).getByRole('combobox', { name: 'Sortierung' });
    expect(order).toHaveProperty('value', 'publicationDate_DESC');
    expect(within(order).getByRole('option', { name: 'Eigene Sortierung (publicationDate_DESC)' })).toBeTruthy();
    fireEvent.click(within(first).getAllByRole('button', { name: 'Festlegung entfernen' }).at(-1)!);
    fireEvent.click(saveButton()!);
    await waitFor(() => expect(state.save).toHaveBeenCalled());
    expect(sent().changes.voucherTiles.tiles).toEqual([{ origin: 0, changes: { order: { remove: true } } }]);
  });

  it('shows unsupported values read-only and a tile with another target only as a hint', async () => {
    state.documents['3'] = documentFor('3', [
      tile(0, { title: value('Text-Limit'), limit: { state: 'unsupported' }, order: { state: 'unsupported' } }),
      tile(1, {
        title: value('Stadtplan der Einlösestellen'),
        editable: false,
        target: { routeName: 'Map', query: 'pointsOfInterest' },
      }),
    ]);
    renderPage();
    const first = await panel('Text-Limit');
    expect(within(first).getByRole('textbox', { name: 'Höchstzahl angezeigter Gutscheine' })).toHaveProperty('disabled', true);
    expect(within(first).getByRole('combobox', { name: 'Sortierung' })).toHaveProperty('disabled', true);
    expect(within(first).getAllByText('Vorhandener Wert nicht unterstützt').length).toBe(2);
    const map = await panel('Stadtplan der Einlösestellen');
    expect(within(map).getByText('Diese Kachel öffnet keine Gutscheinliste')).toBeTruthy();
    expect(within(map).getByText('Kachel 2 von 2 in der App.')).toBeTruthy();
    expect(
      within(map).getByText(
        'Sie führt in der App zu „Karte“. Solche Kacheln zeigt das Studio nur an. Beim Speichern bleiben sie unverändert.'
      )
    ).toBeTruthy();
    expect(within(map).queryByRole('textbox')).toBeNull();
  });

  it('shows the hints for an empty list (frame 03), a missing file and an unreadable file without saving', async () => {
    state.documents['3'] = documentFor('3', []);
    renderPage();
    expect(await screen.findByRole('heading', { level: 2, name: 'Kacheln auf der Gutschein-Startseite' })).toBeTruthy();
    expect(screen.getByText('Jede Kachel öffnet eine Gutscheinliste. Die Reihenfolge ist die in der App.')).toBeTruthy();
    expect(screen.getByText(/Für diese App-Version gibt es noch keine Kacheln\./)).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByText('Alle Änderungen gespeichert · zuletzt geprüft im Mainserver')).toBeTruthy();
    cleanup();

    state.documents['3'] = documentFor('3', null);
    renderPage();
    expect(await screen.findByText(/Die Datei „voucherHome“ enthält keine Liste von Kacheln/)).toBeTruthy();
    cleanup();

    state.records = [];
    renderPage();
    expect(
      await screen.findByText('Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.')
    ).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'App-Version' })).toBeNull();
    expect(state.save).not.toHaveBeenCalled();
  });

  it('is read-only without the update right', async () => {
    state.canWrite = false;
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Gutscheine ansehen' })).toBeTruthy();
    const first = await panel('Alle Gutscheine');
    expect(within(first).getByRole('textbox', { name: 'Titel der Gutscheinliste' })).toHaveProperty('disabled', true);
    expect(within(first).queryByRole('button', { name: /Bild ändern|Festlegung entfernen/ })).toBeNull();
    expect(saveButton()).toBeNull();
  });

  it('shows only the version hint for a variant before app 4.0.0 and locks an older variant', async () => {
    renderPage();
    await panel('Alle Gutscheine');
    fireEvent.change(screen.getByRole('combobox', { name: 'App-Version' }), { target: { value: '1' } });
    expect(await screen.findByText('In dieser App-Version gibt es diese Einstellungen noch nicht.')).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: 'App-Version' }), { target: { value: '2' } });
    const first = await panel('Alle Gutscheine');
    expect(within(first).getByRole('textbox', { name: 'Titel der Gutscheinliste' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Diese Version bearbeiten' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Zur neuesten Version wechseln' })).toBeTruthy();
  });

  it('resolves a conflict per key with both choices', async () => {
    const foreign = [stock[0], { ...stock[1], title: value('Fremd') }, stock[2]] as ServiceTileProjection[];
    state.save
      .mockResolvedValueOnce({
        ok: true,
        data: { status: 'review', document: documentFor('3', foreign, 'r2'), conflicts: ['voucherTiles[1].title'] },
      })
      .mockResolvedValueOnce({ ok: true, data: { status: 'saved', document: documentFor('3', foreign, 'r3') } });
    renderPage();
    const second = await panel('Gastronomie');
    fireEvent.change(within(second).getByRole('textbox', { name: 'Titel der Gutscheinliste' }), {
      target: { value: 'Meins' },
    });
    fireEvent.click(saveButton()!);
    const question = await screen.findByRole('combobox', { name: 'Gastronomie: Titel der Gutscheinliste: welcher Stand gilt?' });
    expect(within(question).getByRole('option', { name: 'Meine Änderung' })).toBeTruthy();
    fireEvent.change(question, { target: { value: 'studio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abgleich bestätigen' }));
    await waitFor(() => expect(state.save).toHaveBeenCalledTimes(2));
    expect(sent()).toMatchObject({ reviewedRevision: 'r2', choices: { 'voucherTiles[1].title': 'studio' } });
  });

  it('offers only the Mainserver state when the list changed', async () => {
    state.save.mockResolvedValueOnce({
      ok: true,
      data: { status: 'review', document: documentFor('3', [stock[0]], 'r2'), conflicts: ['voucherTiles'] },
    });
    renderPage();
    const first = await panel('Alle Gutscheine');
    fireEvent.change(within(first).getByRole('textbox', { name: 'Titel der Gutscheinliste' }), {
      target: { value: 'Neu' },
    });
    fireEvent.click(saveButton()!);
    const question = await screen.findByRole('combobox', { name: 'Gutschein-Kacheln: welcher Stand gilt?' });
    expect(within(question).queryByRole('option', { name: 'Meine Änderung' })).toBeNull();
    expect(within(question).getByRole('option', { name: 'Stand im Mainserver übernehmen' })).toBeTruthy();
    expect(screen.getByText(/beim Laden: Kacheln: 3 · Ihre Änderung: geänderte Kacheln: 1 · jetzt im Mainserver: Kacheln: 1, inzwischen geändert/)).toBeTruthy();
  });

  it('compares a tile with other versions by its identity, and not at all while it is doubled', async () => {
    const twin = (origin: number, title: string, identity = 'same') =>
      tile(origin, { identity, title: value(title) });
    state.documents['3'] = documentFor('3', [twin(0, 'Alle'), twin(1, 'Neu'), tile(2, { title: value('Eigen') })]);
    state.documents['2'] = documentFor('2', [twin(0, 'Alt'), tile(1, { title: value('Eigen alt'), identity: 'tile-2' })]);
    renderPage();
    const own = await panel('Eigen');
    for (const button of within(own).getAllByRole('button', { name: /anderen Versionen? abweichend/ }))
      fireEvent.click(button);
    const lines = within(own).getAllByRole('listitem').map((item) => item.textContent);
    expect(lines).toContain('App ab 5.0.0 (neueste) (diese Version): Eigen');
    expect(lines).toContain('App 4.0.0 bis vor 5.0.0: Eigen alt');
    expect(lines).toContain('App 2.1.0 bis vor 4.0.0: Einzelhandel');
    const second = await panel('Neu');
    expect(within(second).queryByRole('button', { name: /anderen Version/ })).toBeNull();
  });

  it('marks the tab of a field error from the server and opens it', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: {
        status: 'invalid',
        errors: [{ field: 'voucherTiles', code: 'missingRequired', item: { origin: 2, key: 'accessibilityLabel' } }],
      },
    });
    renderPage();
    const first = await panel('Alle Gutscheine');
    fireEvent.change(within(first).getByRole('textbox', { name: 'Titel der Gutscheinliste' }), {
      target: { value: 'Neu' },
    });
    fireEvent.click(saveButton()!);
    await screen.findByText('Bitte korrigieren Sie die markierten Felder.');
    expect(screen.getByRole('tab', { name: /Einzelhandel/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: /Einzelhandel/ }).textContent).toContain('Fehler');
  });
});
