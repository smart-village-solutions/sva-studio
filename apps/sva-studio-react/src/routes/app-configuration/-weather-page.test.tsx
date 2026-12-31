import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModulesArea } from './-app-versions';
import { AppModuleWeatherPage } from './-weather-page';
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

const SECRET = 'geheimer-wert';
const fields = {
  weatherAlerts: { state: 'missing' },
  waterTemperatureUrl: { state: 'value', value: 'https://wasser.example.org/temperatur' },
  waterTemperatureSecret: { state: 'set' },
};
const documentFor = (id: string, revision = 'r1', overrides: Record<string, unknown> = {}) => ({
  ...state.records.find((entry) => entry.id === id),
  canCopy: false,
  revision,
  fields: { ...fields, ...overrides },
});

const page = () => (
  <AppModulesArea>
    <AppModuleWeatherPage />
  </AppModulesArea>
);
const renderPage = () => render(page());
const alertsSwitch = () => screen.findByRole('switch', { name: 'Unwetterwarnungen anzeigen' });
const address = () => screen.getByRole('textbox', { name: 'Adresse des Messdienstes' });
const lastChanges = () => state.save.mock.lastCall?.[0].data.changes;
const saveButton = () => screen.queryByRole('button', { name: 'Einstellungen speichern' });
const clickSave = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Einstellungen speichern' }));

beforeEach(() => {
  // Newest 4.1.0, a partial 4.0.0, a 3.0.0 before the switch exists, legacy before every field.
  resetPageState({
    pathname: '/app-configuration/modules/weather',
    records: [record('1', null), record('2', '3.0.0'), record('3', '4.0.0'), record('4', '4.1.0')],
    documentFor: (id) => documentFor(id),
  });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('Weather page', () => {
  it('shows the newest variant with the current-version notice and the interface hint', async () => {
    renderPage();
    const toggle = await alertsSwitch();
    expect(screen.getByRole('heading', { level: 1, name: 'Wetter' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'App-Version' })).toHaveProperty('value', '4');
    expect(screen.getByText('Datei „globalSettings“')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'App ab 4.1.0 (neueste)' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'App 3.0.0 bis vor 4.0.0' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Ältere Apps (ohne Version)' })).toBeTruthy();
    expect(screen.getByText('Aktuelle Version')).toBeTruthy();
    expect(
      screen.getByText('Änderungen gelten für die App ab 4.1.0 und alle künftigen Versionen.')
    ).toBeTruthy();
    const interfaceHint = screen.getByText('Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap)');
    expect(interfaceHint.closest('div.rounded-lg')?.querySelector('a')).toBeNull();
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    // No badge and no „Noch nicht festgelegt“: the switch and its help say it (#2554).
    expect(screen.queryByText('Nicht festgelegt')).toBeNull();
    expect(screen.getByText('Ohne Angabe gilt: keine Warnungen.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /zurücksetzen/i })).toBeNull();
    expect(screen.getByText('Alle Änderungen gespeichert · zuletzt geprüft im Mainserver')).toBeTruthy();
    expect(saveButton()).toBeNull();
  });

  it('writes the switch without a dialog and names the saved range', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: {
        status: 'saved',
        document: documentFor('4', 'r2', { weatherAlerts: { state: 'value', value: true } }),
      },
    });
    renderPage();
    fireEvent.click(await alertsSwitch());
    expect(screen.getByText('Ungespeicherte Änderungen')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'App-Version' })).toHaveProperty('disabled', true);
    expect(
      screen.getByText('Datei „globalSettings“ · Erst speichern oder Änderungen verwerfen')
    ).toBeTruthy();
    clickSave();
    await screen.findByText('Gespeichert für App ab 4.1.0 (neueste)');
    expect(lastChanges()).toEqual({ weatherAlerts: { set: true } });
    expect(state.save.mock.lastCall?.[0].data).toMatchObject({ id: '4', baselineRevision: 'r1' });
    expect(screen.getByRole('combobox', { name: 'App-Version' })).toHaveProperty('disabled', false);
  });

  it.each([
    ['http://wasser.example.org', 'Die Adresse muss mit https:// beginnen'],
    ['wasser/temperatur', 'Die Adresse muss mit https:// beginnen'],
    ['https://user:pass@wasser.example.org', 'keinen Benutzernamen und kein Passwort'],
    [`https://wasser.example.org/${'a'.repeat(2048)}`, 'höchstens 2048 Zeichen'],
  ])('rejects the address %s with a field error and no save action', async (value, message) => {
    renderPage();
    await alertsSwitch();
    fireEvent.change(address(), { target: { value } });
    expect(screen.getByText(new RegExp(message))).toBeTruthy();
    expect(address().getAttribute('aria-invalid')).toBe('true');
    expect(saveButton()).toBeNull();
    expect(
      screen.getByText(
        'Ungespeicherte Änderungen · Speichern erst nach Korrektur der markierten Felder möglich'
      )
    ).toBeTruthy();
  });

  it.each([' https://wasser.example.org ', '   '])(
    'saves alerts without changing an untouched stored address %j or its key',
    async (url) => {
      state.documents['4'] = documentFor('4', 'r1', {
        waterTemperatureUrl: { state: 'value', value: url },
      });
      state.save.mockResolvedValue({ ok: true, data: { status: 'unconfirmed' } });
      renderPage();
      const toggle = await alertsSwitch();
      expect(saveButton()).toBeNull();
      fireEvent.click(toggle);
      clickSave();
      await waitFor(() => expect(lastChanges()).toEqual({ weatherAlerts: { set: true } }));
    }
  );

  it('removes address and key together when the address is cleared', async () => {
    state.save.mockResolvedValue({ ok: true, data: { status: 'unconfirmed' } });
    renderPage();
    await alertsSwitch();
    expect(screen.queryByRole('button', { name: 'Festlegung entfernen' })).toBeNull();
    fireEvent.change(address(), { target: { value: '' } });
    expect(screen.getByText('Wird beim Speichern entfernt')).toBeTruthy();
    clickSave();
    await waitFor(() =>
      expect(lastChanges()).toEqual({
        waterTemperatureUrl: { remove: true },
        waterTemperatureSecret: { remove: true },
      })
    );
  });

  it('replaces the key with a checked password field and never shows it', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: { status: 'saved', document: documentFor('4', 'r2') },
    });
    renderPage();
    await alertsSwitch();
    expect(screen.getByText('Hinterlegt')).toBeTruthy();
    expect(
      screen.getByText(/^Nur nötig, wenn der Messdienst einen Schlüssel verlangt\./)
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Schlüssel ersetzen' }));
    expect(screen.getByText('Wird beim Speichern ersetzt')).toBeTruthy();
    const input = screen.getByLabelText('Neuer Zugangsschlüssel');
    expect(input.getAttribute('type')).toBe('password');
    fireEvent.change(input, { target: { value: 'zeile\u0007eins' } });
    expect(screen.getByText(/keine Zeilenumbrüche oder Steuerzeichen/)).toBeTruthy();
    expect(saveButton()).toBeNull();
    fireEvent.change(input, { target: { value: SECRET } });
    fireEvent.click(screen.getByRole('button', { name: 'Anzeigen' }));
    expect(input.getAttribute('type')).toBe('text');
    clickSave();
    await screen.findByText('Gespeichert für App ab 4.1.0 (neueste)');
    expect(lastChanges()).toEqual({ waterTemperatureSecret: { set: SECRET } });
    expect(document.body.textContent).not.toContain(SECRET);
  });

  it('removes only the key after confirming, while the address stays', async () => {
    state.save.mockResolvedValue({ ok: true, data: { status: 'unconfirmed' } });
    renderPage();
    await alertsSwitch();
    fireEvent.click(screen.getByRole('button', { name: 'Schlüssel entfernen' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Zugangsschlüssel entfernen?')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Schlüssel entfernen' }));
    expect(screen.getByText('Wird beim Speichern entfernt')).toBeTruthy();
    clickSave();
    await waitFor(() => expect(lastChanges()).toEqual({ waterTemperatureSecret: { remove: true } }));
  });

  it('saves an address without a key', async () => {
    state.documents['4'] = documentFor('4', 'r1', {
      waterTemperatureUrl: { state: 'missing' },
      waterTemperatureSecret: { state: 'missing' },
    });
    state.save.mockResolvedValue({ ok: true, data: { status: 'unconfirmed' } });
    renderPage();
    await alertsSwitch();
    expect(screen.getByText('Nicht hinterlegt')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Schlüssel hinterlegen' })).toBeTruthy();
    fireEvent.change(address(), { target: { value: 'https://offen.example.org' } });
    clickSave();
    await waitFor(() =>
      expect(lastChanges()).toEqual({ waterTemperatureUrl: { set: 'https://offen.example.org' } })
    );
  });

  it('shows the combination rule at the key before saving and the failed check as message', async () => {
    state.save.mockResolvedValueOnce({ ok: true, data: { status: 'rejected', reason: 'checkFailed' } });
    renderPage();
    await alertsSwitch();
    fireEvent.change(address(), { target: { value: 'https://neu.example.org' } });
    // No save button for a change the server always refuses (weather, decision 15).
    expect(screen.getByText(/Der bisherige Schlüssel wird nicht an eine andere Adresse gesendet\./)).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Wassertemperatur.*Fehler/ })).toBeTruthy();
    expect(screen.getByRole('group', { name: /^Zugangsschlüssel/ }).getAttribute('aria-describedby')).toMatch(
      /-error$/
    );
    expect(saveButton()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Schlüssel entfernen' }));
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Schlüssel entfernen' })
    );
    clickSave();
    await screen.findByText('Messdienst konnte nicht geprüft werden.');
  });

  it('asks per field in a conflict and shows the key only by state', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: {
        status: 'review',
        document: documentFor('4', 'r2', { weatherAlerts: { state: 'value', value: false } }),
        conflicts: ['weatherAlerts', 'waterTemperatureSecret'],
      },
    });
    renderPage();
    fireEvent.click(await alertsSwitch());
    fireEvent.click(screen.getByRole('button', { name: 'Schlüssel ersetzen' }));
    fireEvent.change(screen.getByLabelText('Neuer Zugangsschlüssel'), { target: { value: SECRET } });
    clickSave();
    await screen.findByText('Abweichende Felder');
    expect(
      screen.getByText(
        'Unwetterwarnungen anzeigen · beim Laden: ohne Angabe · Ihre Änderung: An · jetzt im Mainserver: Aus'
      )
    ).toBeTruthy();
    expect(screen.getByText(/Zugangsschlüssel · beim Laden: hinterlegt · Ihre Änderung: wird ersetzt/)).toBeTruthy();
    expect(screen.getByText('Nicht gespeichert · Konflikt muss zuerst aufgelöst werden')).toBeTruthy();
    const confirm = screen.getByRole('button', { name: 'Abgleich bestätigen' });
    expect(confirm).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByRole('combobox', { name: 'Unwetterwarnungen anzeigen: welcher Stand gilt?' }), {
      target: { value: 'studio' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Zugangsschlüssel: welcher Stand gilt?' }), {
      target: { value: 'mainserver' },
    });
    expect(confirm).toHaveProperty('disabled', false);
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(state.save.mock.lastCall?.[0].data).toMatchObject({
        reviewedRevision: 'r2',
        choices: { weatherAlerts: 'studio', waterTemperatureSecret: 'mainserver' },
      })
    );
    const output = document.body.textContent ?? '';
    expect(output.split(SECRET).length).toBe(1);
  });

  it('only asks to confirm when the Mainserver changed without contradicting the edit', async () => {
    state.save.mockResolvedValueOnce({
      ok: true,
      data: {
        status: 'review',
        document: documentFor('4', 'r2', { weatherAlerts: { state: 'value', value: true } }),
        conflicts: [],
      },
    });
    renderPage();
    fireEvent.click(await alertsSwitch());
    clickSave();
    await screen.findByText('Der Stand im Mainserver hat sich inzwischen geändert');
    expect(screen.queryByText('Abweichende Felder')).toBeNull();
    expect(screen.getByText('Nicht gespeichert · Abgleich muss zuerst bestätigt werden')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abgleich bestätigen' }));
    await waitFor(() =>
      expect(state.save.mock.lastCall?.[0].data).toMatchObject({ reviewedRevision: 'r2' })
    );
  });

  it('keeps unsaved edits while the session recovers and the same user returns', async () => {
    const view = renderPage();
    fireEvent.click(await alertsSwitch());
    // Foreground 401: the user is cleared, then silent recovery restores the same user.
    state.user = null;
    state.organization = undefined;
    view.rerender(page());
    state.user = { id: 'user', instanceId: 'sandbox' };
    view.rerender(page());
    state.organization = { activeOrganizationId: 'org' };
    view.rerender(page());
    expect((await alertsSwitch()).getAttribute('aria-checked')).toBe('true');
    expect(saveButton()).toBeTruthy();
    expect(state.read.mock.calls.filter(([call]) => call.data.id === undefined)).toHaveLength(1);
  });

  it('starts again for a confirmed other organization', async () => {
    const view = renderPage();
    fireEvent.click(await alertsSwitch());
    state.organization = { activeOrganizationId: 'other' };
    view.rerender(page());
    await waitFor(() =>
      expect(state.read.mock.calls.filter(([call]) => call.data.id === undefined)).toHaveLength(2)
    );
    expect((await alertsSwitch()).getAttribute('aria-checked')).toBe('false');
  });

  it('drops a pending review once every change is undone', async () => {
    state.documents['4'] = documentFor('4', 'r1', { weatherAlerts: { state: 'value', value: false } });
    state.save.mockResolvedValueOnce({
      ok: true,
      data: { status: 'review', document: documentFor('4', 'r2'), conflicts: [] },
    });
    renderPage();
    const toggle = await alertsSwitch();
    fireEvent.click(toggle);
    clickSave();
    await screen.findByRole('button', { name: 'Abgleich bestätigen' });
    fireEvent.click(toggle);
    expect(screen.queryByRole('button', { name: 'Abgleich bestätigen' })).toBeNull();
    expect(screen.queryByText('Der Stand im Mainserver hat sich inzwischen geändert')).toBeNull();
    expect(screen.getByText('Alle Änderungen gespeichert · zuletzt geprüft im Mainserver')).toBeTruthy();
    // The page now shows the Mainserver state of the review (alerts without a value any more) …
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('Ohne Angabe gilt: keine Warnungen.')).toBeTruthy();
    // … and a new edit starts a fresh reconciliation: the dropped review does not come back.
    fireEvent.click(toggle);
    expect(screen.queryByRole('button', { name: 'Abgleich bestätigen' })).toBeNull();
    clickSave();
    await waitFor(() => expect(state.save).toHaveBeenCalledTimes(2));
    expect(state.save.mock.lastCall?.[0].data).toMatchObject({
      baselineRevision: 'r2',
      reviewedRevision: undefined,
      choices: undefined,
    });
  });

  it('keeps the reconciliation and its choices usable after an invalid combination', async () => {
    // Loaded without a key; meanwhile the Mainserver got another address and a key.
    state.documents['4'] = documentFor('4', 'r1', { waterTemperatureSecret: { state: 'missing' } });
    const invalid = {
      ok: true,
      data: { status: 'invalid', errors: [{ field: 'waterTemperatureSecret', code: 'addressNeedsNewSecret' }] },
    };
    state.save
      .mockResolvedValueOnce({
        ok: true,
        data: {
          status: 'review',
          document: documentFor('4', 'r2', {
            waterTemperatureUrl: { state: 'value', value: 'https://fremd.example.org' },
          }),
          conflicts: ['waterTemperatureUrl'],
        },
      })
      .mockResolvedValueOnce(invalid)
      .mockResolvedValueOnce(invalid);
    renderPage();
    await alertsSwitch();
    fireEvent.change(address(), { target: { value: 'https://neu.example.org' } });
    clickSave();
    const choice = await screen.findByRole('combobox', { name: 'Adresse des Messdienstes: welcher Stand gilt?' });
    fireEvent.change(choice, { target: { value: 'studio' } });
    const confirm = screen.getByRole('button', { name: 'Abgleich bestätigen' });
    fireEvent.click(confirm);
    await screen.findByText(/Geben Sie einen neuen Schlüssel ein oder entfernen Sie den Schlüssel/);
    expect(confirm).toHaveProperty('disabled', true);
    expect(
      screen.getByText('Ungespeicherte Änderungen · Speichern erst nach Korrektur der markierten Felder möglich')
    ).toBeTruthy();
    fireEvent.change(choice, { target: { value: 'mainserver' } });
    expect(confirm).toHaveProperty('disabled', false);
    fireEvent.change(choice, { target: { value: 'studio' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(confirm).toHaveProperty('disabled', true));
    // Typing a key keeps the conflict choice.
    fireEvent.click(screen.getByRole('button', { name: 'Schlüssel hinterlegen' }));
    fireEvent.change(screen.getByLabelText('Neuer Zugangsschlüssel'), { target: { value: 'neuer-key' } });
    expect(choice).toHaveProperty('value', 'studio');
    expect(confirm).toHaveProperty('disabled', false);
  });

  it('drops a typed key when the address is cleared and offers no key without address', async () => {
    state.documents['4'] = documentFor('4', 'r1', { waterTemperatureSecret: { state: 'missing' } });
    state.save.mockResolvedValue({ ok: true, data: { status: 'unconfirmed' } });
    renderPage();
    await alertsSwitch();
    fireEvent.click(screen.getByRole('button', { name: 'Schlüssel hinterlegen' }));
    fireEvent.change(screen.getByLabelText('Neuer Zugangsschlüssel'), { target: { value: 'neuer-key' } });
    fireEvent.change(address(), { target: { value: '' } });
    expect(screen.queryByLabelText('Neuer Zugangsschlüssel')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Schlüssel hinterlegen' })).toBeNull();
    expect(screen.getByText('Nicht hinterlegt')).toBeTruthy();
    // Typing the address again does not bring the dropped key back.
    fireEvent.change(address(), { target: { value: 'https://wasser.example.org/temperatur' } });
    expect(screen.queryByLabelText('Neuer Zugangsschlüssel')).toBeNull();
    fireEvent.change(address(), { target: { value: '' } });
    clickSave();
    await waitFor(() => expect(lastChanges()).toEqual({ waterTemperatureUrl: { remove: true } }));
  });

  it('refuses to change the address while the stored key is unreadable', async () => {
    state.documents['4'] = documentFor('4', 'r1', { waterTemperatureSecret: { state: 'unsupported' } });
    renderPage();
    await alertsSwitch();
    fireEvent.change(address(), { target: { value: '' } });
    expect(screen.getByText(/Der hinterlegte Schlüssel ist nicht lesbar/)).toBeTruthy();
    expect(saveButton()).toBeNull();
    fireEvent.change(address(), { target: { value: 'https://neu.example.org' } });
    expect(screen.getByText(/Der hinterlegte Schlüssel ist nicht lesbar/)).toBeTruthy();
    expect(saveButton()).toBeNull();
  });

  it('refuses addresses that would be stored differently from what is checked', async () => {
    renderPage();
    await alertsSwitch();
    for (const value of ['https://wasser.example.org/a b', 'https://wasser.example.org\\a']) {
      fireEvent.change(address(), { target: { value } });
      expect(screen.getByText(/keine Leerzeichen, Steuerzeichen oder umgekehrten Schrägstriche/)).toBeTruthy();
    }
    fireEvent.change(address(), { target: { value: 'https:wasser.example.org' } });
    expect(screen.getByText(/Die Adresse muss mit https:\/\/ beginnen/)).toBeTruthy();
    expect(saveButton()).toBeNull();
  });

  it('locks the inputs while saving and keeps the save button focusable', async () => {
    let answer: (value: unknown) => void = () => undefined;
    state.save.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderPage();
    const toggle = await alertsSwitch();
    fireEvent.click(toggle);
    const button = screen.getByRole('button', { name: 'Einstellungen speichern' });
    fireEvent.click(button);
    await screen.findByText('Wird gespeichert …');
    // A disabled fieldset disables its controls in the browser; jsdom does not apply it.
    expect(toggle.closest('fieldset')?.disabled).toBe(true);
    expect(address().closest('fieldset')?.disabled).toBe(true);
    expect(button.closest('fieldset')).toBeNull();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    answer({ ok: true, data: { status: 'unconfirmed' } });
    await waitFor(() => expect(toggle.closest('fieldset')?.disabled).toBe(false));
  });

  it('treats a null switch like a missing one (weather, decision 4)', async () => {
    state.documents['4'] = documentFor('4', 'r1', { weatherAlerts: { state: 'null' } });
    renderPage();
    const toggle = await alertsSwitch();
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(toggle.hasAttribute('disabled')).toBe(false);
    expect(screen.queryByText('Nicht festgelegt')).toBeNull();
    expect(screen.getByText('Ohne Angabe gilt: keine Warnungen.')).toBeTruthy();
  });

  it('shows an unsupported switch value as such and keeps it read only', async () => {
    state.documents['4'] = documentFor('4', 'r1', { weatherAlerts: { state: 'unsupported' } });
    renderPage();
    const toggle = await alertsSwitch();
    expect(toggle.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Vorhandener Wert nicht unterstützt')).toBeTruthy();
    expect(screen.getByText(/Ein vorhandener Wert oder sein übergeordnetes Objekt/)).toBeTruthy();
    expect(screen.queryByText('Nicht festgelegt')).toBeNull();
  });

  it('toggles the switch with a click on its title', async () => {
    renderPage();
    const toggle = await alertsSwitch();
    fireEvent.click(screen.getByText('Unwetterwarnungen anzeigen', { selector: 'label' }));
    expect(toggle.getAttribute('aria-checked')).toBe('true');
  });

  it('treats the switch back in its loaded position as no change (PR review, like Places)', async () => {
    renderPage();
    const toggle = await alertsSwitch();
    fireEvent.click(toggle);
    expect(saveButton()).toBeTruthy();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(saveButton()).toBeNull();
    expect(screen.getByText('Alle Änderungen gespeichert · zuletzt geprüft im Mainserver')).toBeTruthy();
  });

  it('says that nothing was saved when the save is refused', async () => {
    state.save.mockResolvedValueOnce({ ok: false, error: 'denied' });
    renderPage();
    fireEvent.click(await alertsSwitch());
    clickSave();
    expect(await screen.findByText(/Nichts gespeichert: Die Anmeldung ist abgelaufen/)).toBeTruthy();
  });

  it('says that it is loading while the versions are read', async () => {
    state.read.mockImplementation(() => new Promise(() => undefined));
    renderPage();
    expect((await screen.findByRole('status')).textContent).toBe('Einstellungen werden geladen …');
  });

  it('shows only the loading state until the rights are known, never the read-only page', () => {
    state.snapshot = 'loading';
    state.canWrite = false;
    renderPage();
    expect(screen.getByRole('status').textContent).toBe('Einstellungen werden geladen …');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryByText('Nur lesen')).toBeNull();
  });

  it('accepts only visible ASCII keys and names a changed address at the key', async () => {
    state.save.mockResolvedValueOnce({
      ok: true,
      data: { status: 'invalid', errors: [{ field: 'waterTemperatureSecret', code: 'addressChanged' }] },
    });
    renderPage();
    await alertsSwitch();
    fireEvent.click(screen.getByRole('tab', { name: /Wassertemperatur/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Schlüssel ersetzen' }));
    const input = screen.getByLabelText('Neuer Zugangsschlüssel');
    fireEvent.change(input, { target: { value: 'schlüssel' } });
    expect(screen.getByText(/nur Buchstaben ohne Umlaute, Ziffern und Satzzeichen/)).toBeTruthy();
    expect(saveButton()).toBeNull();
    fireEvent.change(input, { target: { value: 'neuer-key' } });
    clickSave();
    await screen.findByText(/Die Adresse wurde inzwischen an anderer Stelle geändert/);
  });

  it('is read only without the update right', async () => {
    state.canWrite = false;
    renderPage();
    const toggle = await alertsSwitch();
    expect(screen.getByRole('heading', { level: 1, name: 'Wetter ansehen' })).toBeTruthy();
    expect(screen.getByText('Nur lesen')).toBeTruthy();
    expect(toggle).toHaveProperty('disabled', true);
    expect(address()).toHaveProperty('disabled', true);
    expect(screen.queryByRole('button', { name: 'Schlüssel ersetzen' })).toBeNull();
    expect(screen.queryByText('Alle Änderungen gespeichert · zuletzt geprüft im Mainserver')).toBeNull();
  });

  it('shows only a hint when globalSettings is missing', async () => {
    state.records = [];
    renderPage();
    await screen.findByText(
      'Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.'
    );
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByText('Keine Änderungen')).toBeTruthy();
  });

  it('keeps an older variant read only until it is unlocked and confirms its save', async () => {
    state.save.mockResolvedValue({
      ok: true,
      data: { status: 'saved', document: documentFor('3', 'r2') },
    });
    renderPage();
    await alertsSwitch();
    fireEvent.change(screen.getByRole('combobox', { name: 'App-Version' }), { target: { value: '3' } });
    await screen.findByText('Ältere Version');
    expect(
      screen.getByText(
        'Diese Einstellungen gelten nur für App-Versionen ab 4.0.0 und vor 4.1.0. Die aktuelle App ist davon nicht betroffen.'
      )
    ).toBeTruthy();
    expect((await alertsSwitch()).hasAttribute('disabled')).toBe(true);
    expect(saveButton()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Diese Version bearbeiten' }));
    await screen.findByText('Sie bearbeiten eine ältere Version');
    const toggle = await alertsSwitch();
    // Starts below 4.0.2 and ends above: editable, with the hint and without the "no warnings" default.
    expect(toggle.hasAttribute('disabled')).toBe(false);
    expect(screen.getByText(/Wirkt erst ab App 4\.0\.2\./)).toBeTruthy();
    expect(screen.queryByText(/keine Warnungen/)).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Zur neuesten Version wechseln' })).toHaveProperty('disabled', true);
    clickSave();
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Änderungen für eine ältere Version speichern?')).toBeTruthy();
    expect(state.save).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Für ältere Version speichern' }));
    await screen.findByText('Gespeichert für App 4.0.0 bis vor 4.1.0');
    expect(screen.getByText('Die Einstellungen der neuesten Version bleiben unverändert.')).toBeTruthy();
    expect(state.save.mock.lastCall?.[0].data.id).toBe('3');
  });

  it('keeps the switch read only in a variant that ends before 4.0.2', async () => {
    renderPage();
    await alertsSwitch();
    fireEvent.change(screen.getByRole('combobox', { name: 'App-Version' }), { target: { value: '2' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Diese Version bearbeiten' }));
    await screen.findByText('Sie bearbeiten eine ältere Version');
    expect((await alertsSwitch()).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/Wirkt erst ab App 4\.0\.2\./)).toBeTruthy();
    expect(screen.queryByText(/keine Warnungen/)).toBeNull();
    expect(address()).toHaveProperty('disabled', false);
  });

  it('shows that the settings do not exist before app 3.0.0', async () => {
    renderPage();
    await alertsSwitch();
    fireEvent.change(screen.getByRole('combobox', { name: 'App-Version' }), { target: { value: '1' } });
    await screen.findByText('In dieser App-Version gibt es diese Einstellungen noch nicht.');
    expect(screen.queryByRole('switch')).toBeNull();
    // Nothing to edit there, so nothing to unlock (weather, decision 15).
    expect(screen.queryByRole('button', { name: 'Diese Version bearbeiten' })).toBeNull();
  });

  it('names differing values of other variants on request', async () => {
    state.documents['3'] = documentFor('3', 'r1', { weatherAlerts: { state: 'value', value: true } });
    renderPage();
    await alertsSwitch();
    fireEvent.click(await screen.findByRole('button', { name: 'In 1 anderen Version abweichend' }));
    expect(screen.getByText('App 4.0.0 bis vor 4.1.0: An')).toBeTruthy();
    expect(screen.getByText('App ab 4.1.0 (neueste) (diese Version): ohne Angabe')).toBeTruthy();
  });

  it('blocks the page for an unreadable version number', async () => {
    state.records = [record('4', '4.1.0'), record('5', 'v3')];
    renderPage();
    await screen.findByText(
      'Eine Variante hat eine ungültige Versionsnummer (v3). Die App bekommt dann keine Einstellungen.'
    );
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByRole('link', { name: 'Zur App-Konfiguration' })).toBeTruthy();
  });
});
