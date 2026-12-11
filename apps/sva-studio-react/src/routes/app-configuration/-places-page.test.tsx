import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModulesArea } from './-app-versions';
import { AppModulePlacesPage } from './-places-page';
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

const STATUS = 'Status „Geöffnet / Geschlossen“ anzeigen';
const GROUP = 'Gleiche Öffnungszeiten zusammenfassen';
const missing = {
  placesOpenStatus: { state: 'missing' },
  placesGroupOpeningTimes: { state: 'missing' },
};
const documentFor = (id: string, revision = 'r1', overrides: Record<string, unknown> = {}) => ({
  ...state.records.find((entry) => entry.id === id),
  canCopy: false,
  revision,
  fields: { ...missing, ...overrides },
});
const value = (stored: boolean) => ({ state: 'value', value: stored });

const renderPage = () =>
  render(
    <AppModulesArea>
      <AppModulePlacesPage />
    </AppModulesArea>
  );
const statusSwitch = () => screen.findByRole('switch', { name: STATUS });
const groupSwitch = () => screen.findByRole('switch', { name: GROUP });
const saveButton = () => screen.queryByRole('button', { name: 'Einstellungen speichern' });
const helpOf = (control: HTMLElement) =>
  document.getElementById(control.getAttribute('aria-describedby') ?? '')?.textContent;
const selectVersion = (id: string) =>
  fireEvent.change(screen.getByRole('combobox', { name: 'App-Version' }), { target: { value: id } });

beforeEach(() => {
  // Before both fields, before the status, the status partly, both fully (newest).
  resetPageState({
    pathname: '/app-configuration/modules/places',
    records: [record('1', '2.1.0'), record('2', '3.0.0'), record('3', '4.0.0'), record('4', '5.0.0')],
    documentFor: (id) => documentFor(id),
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('Places page', () => {
  it('shows both switches on with „Nicht festgelegt“ when no value is set (frame 02)', async () => {
    renderPage();
    const status = await statusSwitch();
    const group = await groupSwitch();
    expect(screen.getByRole('heading', { level: 1, name: 'Orte' })).toBeTruthy();
    expect(
      screen.getByText('Legt fest, wie die App Öffnungszeiten in der Ortsansicht darstellt.')
    ).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'App-Version' })).toHaveProperty('value', '4');
    expect(screen.getByRole('heading', { level: 2, name: 'Öffnungszeiten' })).toBeTruthy();
    // One area without a tab bar (places, decision 5).
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(status.getAttribute('aria-checked')).toBe('true');
    expect(group.getAttribute('aria-checked')).toBe('true');
    expect(screen.getAllByText('Nicht festgelegt')).toHaveLength(2);
    expect(helpOf(status)).toBe(
      'Noch nicht festgelegt. Ohne Angabe gilt: Status wird angezeigt. Erst das Umschalten legt den Wert fest.'
    );
    expect(helpOf(group)).toBe(
      'Noch nicht festgelegt. Ohne Angabe gilt: zusammengefasst. Erst das Umschalten legt den Wert fest.'
    );
    expect(screen.queryByRole('button', { name: /zurücksetzen|Festlegung entfernen/i })).toBeNull();
    expect(screen.getByText('Alle Änderungen gespeichert · zuletzt geprüft im Mainserver')).toBeTruthy();
    expect(saveButton()).toBeNull();
  });

  it('names the effect of each setting when values are set (frame 01)', async () => {
    state.documents['4'] = documentFor('4', 'r1', {
      placesOpenStatus: value(true),
      placesGroupOpeningTimes: value(false),
    });
    renderPage();
    const status = await statusSwitch();
    const group = await groupSwitch();
    expect(status.getAttribute('aria-checked')).toBe('true');
    expect(group.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByText('Nicht festgelegt')).toBeNull();
    expect(helpOf(status)).toBe(
      'Zeigt in der Ortsansicht, ob der Ort gerade geöffnet ist. Die Öffnungszeiten selbst bleiben immer sichtbar.'
    );
    expect(helpOf(group)).toBe(
      'Fasst Wochentage mit gleichen Zeiten zu einer Zeile zusammen, z. B. „Mo–Fr 9:00–17:00“. Ausgeschaltet steht jeder Tag einzeln.'
    );
  });

  it('writes only the switched value and names the saved range', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: {
        status: 'saved',
        document: documentFor('4', 'r2', { placesGroupOpeningTimes: value(false) }),
      },
    });
    renderPage();
    fireEvent.click(await groupSwitch());
    expect(screen.getByText('Ungespeicherte Änderungen')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));
    await screen.findByText('Gespeichert für App ab 5.0.0 (neueste)');
    expect(state.save.mock.lastCall?.[0].data).toMatchObject({
      id: '4',
      baselineRevision: 'r1',
      changes: { placesGroupOpeningTimes: { set: false } },
    });
    expect((await groupSwitch()).getAttribute('aria-checked')).toBe('false');
    expect(screen.getAllByText('Nicht festgelegt')).toHaveLength(1);
  });

  it('drops a switch that is back in its loaded position, also from null', async () => {
    state.documents['4'] = documentFor('4', 'r1', { placesOpenStatus: { state: 'null' } });
    renderPage();
    for (const control of [await statusSwitch(), await groupSwitch()]) {
      fireEvent.click(control);
      expect(saveButton()).toBeTruthy();
      fireEvent.click(control);
      expect(saveButton()).toBeNull();
    }
    expect(screen.getByText('Alle Änderungen gespeichert · zuletzt geprüft im Mainserver')).toBeTruthy();
    expect(state.save).not.toHaveBeenCalled();
  });

  it('shows null as its own state with what the app then does', async () => {
    state.documents['4'] = documentFor('4', 'r1', {
      placesOpenStatus: { state: 'null' },
      placesGroupOpeningTimes: { state: 'null' },
    });
    renderPage();
    const status = await statusSwitch();
    const group = await groupSwitch();
    expect(status.getAttribute('aria-checked')).toBe('false');
    expect(group.getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByText('Nicht festgelegt')).toBeNull();
    expect(helpOf(status)).toBe(
      'In der Datei steht kein Wert (null). Die App blendet den Status dann aus. Erst das Umschalten legt den Wert fest.'
    );
    expect(helpOf(group)).toBe(
      'In der Datei steht kein Wert (null). Die App fasst dann zusammen. Erst das Umschalten legt den Wert fest.'
    );
    expect(status.hasAttribute('disabled')).toBe(false);
    fireEvent.click(status);
    expect(saveButton()).toBeTruthy();
  });

  it('keeps an unsupported value read only', async () => {
    state.documents['4'] = documentFor('4', 'r1', {
      placesGroupOpeningTimes: { state: 'unsupported' },
    });
    renderPage();
    const group = await groupSwitch();
    expect(group.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Vorhandener Wert nicht unterstützt')).toBeTruthy();
    expect((await statusSwitch()).hasAttribute('disabled')).toBe(false);
  });

  it('asks per field in a conflict and confirms with „Abgleich bestätigen“', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: {
        status: 'review',
        document: documentFor('4', 'r2', { placesOpenStatus: value(true) }),
        conflicts: ['placesOpenStatus'],
      },
    });
    renderPage();
    fireEvent.click(await statusSwitch());
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));
    await screen.findByText('Die Orte-Einstellungen wurden inzwischen an anderer Stelle geändert');
    expect(
      screen.getByText(
        `${STATUS} · beim Laden: nicht festgelegt · Ihre Änderung: Aus · jetzt im Mainserver: An`
      )
    ).toBeTruthy();
    const confirm = screen.getByRole('button', { name: 'Abgleich bestätigen' });
    expect(confirm).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByRole('combobox', { name: `${STATUS}: welcher Stand gilt?` }), {
      target: { value: 'studio' },
    });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(state.save.mock.lastCall?.[0].data).toMatchObject({
        reviewedRevision: 'r2',
        choices: { placesOpenStatus: 'studio' },
      })
    );
  });

  it('shows the current Mainserver state when the edit is undone during a review', async () => {
    state.documents['4'] = documentFor('4', 'r1', { placesOpenStatus: value(true) });
    state.save.mockResolvedValueOnce({
      ok: true,
      data: {
        status: 'review',
        document: documentFor('4', 'r2', { placesOpenStatus: { state: 'null' } }),
        conflicts: ['placesOpenStatus'],
      },
    });
    renderPage();
    const status = await statusSwitch();
    fireEvent.click(status);
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));
    await screen.findByText('Abweichende Felder');
    fireEvent.click(status);
    expect(screen.queryByText('Abweichende Felder')).toBeNull();
    expect(status.getAttribute('aria-checked')).toBe('false');
    expect(helpOf(status)).toContain('In der Datei steht kein Wert (null).');
    expect(saveButton()).toBeNull();
    fireEvent.click(status);
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));
    await waitFor(() =>
      expect(state.save.mock.lastCall?.[0].data).toMatchObject({
        baselineRevision: 'r2',
        reviewedRevision: undefined,
        changes: { placesOpenStatus: { set: true } },
      })
    );
  });

  it('names null in a conflict as no value', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: {
        status: 'review',
        document: documentFor('4', 'r2', { placesGroupOpeningTimes: { state: 'null' } }),
        conflicts: ['placesGroupOpeningTimes'],
      },
    });
    renderPage();
    fireEvent.click(await groupSwitch());
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));
    expect(
      await screen.findByText(
        `${GROUP} · beim Laden: nicht festgelegt · Ihre Änderung: Aus · jetzt im Mainserver: kein Wert (null)`
      )
    ).toBeTruthy();
  });

  it('is read only without the update right (frame 03)', async () => {
    state.canWrite = false;
    renderPage();
    const status = await statusSwitch();
    expect(screen.getByRole('heading', { level: 1, name: 'Orte ansehen' })).toBeTruthy();
    expect(screen.getByText('Nur lesen')).toBeTruthy();
    expect(
      screen.getByText(
        'Sie können diese Einstellungen ansehen, aber nicht ändern. Dafür fehlt das Recht „Orte-Einstellungen der App bearbeiten“.'
      )
    ).toBeTruthy();
    expect(status.hasAttribute('disabled')).toBe(true);
    expect((await groupSwitch()).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByText('Alle Änderungen gespeichert · zuletzt geprüft im Mainserver')).toBeNull();
  });

  it('keeps an older variant read only until it is unlocked, then applies the minimum versions (frame 04)', async () => {
    renderPage();
    await statusSwitch();
    selectVersion('3');
    await screen.findByText('Ältere Version');
    expect((await statusSwitch()).hasAttribute('disabled')).toBe(true);
    expect((await groupSwitch()).hasAttribute('disabled')).toBe(true);
    expect(saveButton()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Diese Version bearbeiten' }));
    await screen.findByText('Sie bearbeiten eine ältere Version');
    const status = await statusSwitch();
    const group = await groupSwitch();
    // Status from 4.0.1: partly effective, editable, its default holds for older apps too.
    expect(status.hasAttribute('disabled')).toBe(false);
    expect(helpOf(status)).toBe(
      'Noch nicht festgelegt. Ohne Angabe gilt: Status wird angezeigt. Erst das Umschalten legt den Wert fest. Wirkt erst ab App 4.0.1.'
    );
    // Grouping from 5.0.0: no effect in 4.0.0 to before 5.0.0, read only, no app default.
    expect(group.hasAttribute('disabled')).toBe(true);
    expect(helpOf(group)).toBe(
      'Noch nicht festgelegt. Erst das Umschalten legt den Wert fest. Wirkt erst ab App 5.0.0.'
    );
  });

  it('names no default an older app lacks when a variant starts before 5.0.0', async () => {
    state.records = [record('3', '4.0.0')];
    state.documents['3'] = documentFor('3', 'r1', {
      placesOpenStatus: value(true),
      placesGroupOpeningTimes: value(true),
    });
    renderPage();
    const group = await groupSwitch();
    expect(group.hasAttribute('disabled')).toBe(false);
    expect(helpOf(group)).toBe(
      'Fasst Wochentage mit gleichen Zeiten zu einer Zeile zusammen, z. B. „Mo–Fr 9:00–17:00“. Wirkt erst ab App 5.0.0.'
    );
  });

  it('confirms a save for an older version', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: { status: 'saved', document: documentFor('3', 'r2', { placesOpenStatus: value(false) }) },
    });
    renderPage();
    await statusSwitch();
    selectVersion('3');
    fireEvent.click(await screen.findByRole('button', { name: 'Diese Version bearbeiten' }));
    await screen.findByText('Sie bearbeiten eine ältere Version');
    fireEvent.click(await statusSwitch());
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Für ältere Version speichern' }));
    await screen.findByText('Gespeichert für App 4.0.0 bis vor 5.0.0');
    expect(state.save.mock.lastCall?.[0].data).toMatchObject({
      id: '3',
      changes: { placesOpenStatus: { set: false } },
    });
  });

  it('shows only the version hint before both minimum versions', async () => {
    renderPage();
    await statusSwitch();
    selectVersion('1');
    await screen.findByText('In dieser App-Version gibt es diese Einstellungen noch nicht.');
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Diese Version bearbeiten' })).toBeNull();
  });

  it('shows only a hint when globalSettings is missing and creates nothing', async () => {
    state.records = [];
    renderPage();
    await screen.findByText(
      'Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.'
    );
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByText('Keine Änderungen')).toBeTruthy();
    expect(state.save).not.toHaveBeenCalled();
  });

  it('shows an unreadable file as an error without fields (contract, decision 9)', async () => {
    state.documents['4'] = { ...documentFor('4'), fields: null };
    renderPage();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(
      'Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.'
    );
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByText('Keine Änderungen')).toBeTruthy();
  });

  it('shows a refused save as an error without data', async () => {
    state.save.mockResolvedValue({ ok: true, data: { status: 'rejected', reason: 'pluginInactive' } });
    renderPage();
    fireEvent.click(await statusSwitch());
    fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));
    expect(await screen.findByText('Das Modul ist für diese Instanz nicht aktiv.')).toBeTruthy();
    expect(screen.getByText('Nicht gespeichert')).toBeTruthy();
  });

  it('names differing values of other variants on request', async () => {
    state.documents['3'] = documentFor('3', 'r1', { placesOpenStatus: { state: 'null' } });
    renderPage();
    await statusSwitch();
    fireEvent.click(await screen.findByRole('button', { name: 'In 1 anderen Version abweichend' }));
    expect(screen.getByText('App 4.0.0 bis vor 5.0.0: kein Wert (null)')).toBeTruthy();
  });

  it('returns focus to the trigger when the difference list closes, also with Escape', async () => {
    state.documents['3'] = documentFor('3', 'r1', { placesOpenStatus: value(false) });
    renderPage();
    await statusSwitch();
    const trigger = await screen.findByRole('button', { name: 'In 1 anderen Version abweichend' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Schließen' }), { key: 'Escape' });
    expect(screen.queryByText('App 4.0.0 bis vor 5.0.0: Aus')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
