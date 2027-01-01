import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as sharedUi from '@sva/studio-ui-react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { matchesPattern, patterns, pluginReferenceUrl, statesFor } from './catalog';
import Layout from './layout-examples';
import News from './news-example';
import Primitive from './primitive-examples';
import Specialized from './specialized-examples';

vi.mock('@sva/plugin-sdk', async (load) => ({
  ...(await load<typeof import('@sva/plugin-sdk')>()),
  getHostMapGeocodingConfig: async () => ({ killSwitchEnabled: true }),
}));
vi.mock('../../providers/locale-provider', () => ({ useLocale: () => ({ locale: 'de' }) }));
vi.mock('../AppBreadcrumbs', () => ({ AppBreadcrumbs: () => null }));

afterEach(cleanup);

const demos = { primitive: Primitive, layout: Layout, specialized: Specialized, news: News };

describe('Studio UI patterns catalog', () => {
  it('assigns every public visual export and supporting provider to an example', () => {
    const exportNames = Object.keys(sharedUi).filter((name) => /^[A-Z][a-z]/.test(name));
    expect(new Set(patterns.flatMap((pattern) => pattern.shared ?? []))).toEqual(
      new Set(exportNames)
    );
    expect(new Set(patterns.map((pattern) => pattern.id)).size).toBe(patterns.length);
    for (const { id, related = [] } of patterns) {
      expect(related).not.toContain(id);
      expect(patterns.map((pattern) => pattern.id)).toEqual(expect.arrayContaining([...related]));
    }
  });

  it('finds localized labels and component names without case or accent sensitivity', () => {
    const multiSelect = patterns.find(({ id }) => id === 'multi-select');
    if (!multiSelect) throw new Error('Missing multi-select example');
    expect(matchesPattern(multiSelect, 'MEHRFACHAUSWAHL Suche', 'Mehrfachauswahl mit Suche')).toBe(
      true
    );
    expect(matchesPattern(multiSelect, 'SearchableMultiSelect', 'Mehrfachauswahl')).toBe(true);
    expect(matchesPattern(multiSelect, 'référence', 'Référence')).toBe(true);
    expect(matchesPattern(multiSelect, 'something else', 'Mehrfachauswahl')).toBe(false);
  });

  it('links installed plugins to their release repository and workspace plugins to their sources', () => {
    expect(
      pluginReferenceUrl({ sourceType: 'workspace', sourceRef: 'packages/plugin-news' })
    ).toMatch(/\/tree\/main\/packages\/plugin-news$/);
    expect(
      pluginReferenceUrl({
        sourceType: 'installed-distribution',
        sourceRef: '@sva/plugin-app',
        releaseRepository: 'smart-village-solutions/app',
      })
    ).toBe('https://github.com/smart-village-solutions/app');
  });

  it.each(patterns.map((pattern) => [pattern.id, pattern] as const))(
    'renders the %s example and every listed preset',
    (_id, pattern) => {
      const Example = demos[pattern.family];
      const result = render(<Example id={pattern.id} state="default" />);
      expect(result.container.innerHTML).not.toBe('');
      for (const state of statesFor(pattern)) {
        result.rerender(<Example key={state} id={pattern.id} state={state} />);
        expect(result.container.innerHTML).not.toBe('');
      }
    }
  );

  it('keeps coordinates editable when map rendering is disabled', async () => {
    render(<Specialized id="map" state="default" />);
    await screen.findByText('Karte nicht verfügbar');
    const latitude = screen.getByLabelText('Breitengrad') as HTMLInputElement;
    fireEvent.change(latitude, { target: { value: '52.1' } });
    expect(latitude.value).toBe('52.1');
  });

  it('shows button variants and disables them in the disabled preset', () => {
    render(<Primitive id="button" state="disabled" />);
    expect(screen.getAllByRole('button')).toHaveLength(6);
    for (const button of screen.getAllByRole('button'))
      expect(button.hasAttribute('disabled')).toBe(true);
  });

  it('keeps entered link values in order and protects the last required row', async () => {
    render(<Primitive id="repeatable-fields" state="default" />);
    const addresses = () => screen.getAllByRole<HTMLInputElement>('textbox', { name: 'Webadresse' });
    const removeLink = (position: number) =>
      screen.getByRole<HTMLButtonElement>('button', { name: `Link ${position} entfernen` });

    fireEvent.change(addresses()[0], { target: { value: 'https://example.org/edited' } });
    fireEvent.click(screen.getByRole('button', { name: 'Link 1 nach unten verschieben' }));
    expect(addresses().map(({ value }) => value)).toEqual([
      'https://example.org/contact',
      'https://example.org/edited',
    ]);
    await waitFor(() => expect(document.activeElement).toBe(addresses()[1]));

    fireEvent.click(screen.getByRole('button', { name: 'Link hinzufügen' }));
    expect(addresses()).toHaveLength(3);
    await waitFor(() => expect(document.activeElement).toBe(addresses()[2]));
    fireEvent.click(removeLink(3));
    await waitFor(() => expect(document.activeElement).toBe(addresses()[1]));

    fireEvent.click(removeLink(1));
    expect(addresses().map(({ value }) => value)).toEqual(['https://example.org/edited']);
    expect(removeLink(1).disabled).toBe(true);
  });

  it('accepts a fixture image through the shared media picker without fetching a library', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected request'));
    try {
      render(<Specialized id="media" state="open" />);
      const dialog = await screen.findByRole('dialog', { name: 'Beispielmedium' });
      fireEvent.click(await within(dialog).findByRole('button', { name: 'Auswählen' }));
      fireEvent.click(await within(dialog).findByRole('button', { name: 'Übernehmen' }));
      const selector = await screen.findByRole('combobox', { name: 'Beispielmedium' });
      expect((selector as HTMLSelectElement).value).toBe('pattern-media-1');
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });

  it('holds a news draft after save failure and restores the filtered page after retry', () => {
    render(<News id="news-draft" state="default" />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Suchen' }), { target: { value: 'e' } });
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    const firstRecord = screen
      .getAllByRole('link')
      .find((link) => link.hasAttribute('data-pattern-record'));
    if (!firstRecord) throw new Error('Expected a record on page two');
    const changedTitle = `${firstRecord.textContent} – geändert`;
    fireEvent.click(firstRecord);

    fireEvent.change(screen.getByRole('textbox', { name: /^Titel/ }), {
      target: { value: changedTitle },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Text' }), {
      target: { value: 'Beispielinhalt' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Speicherfehler simulieren' }));
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert').textContent).toContain('Die Aktion ist fehlgeschlagen.');
    expect((screen.getByRole('textbox', { name: /^Titel/ }) as HTMLInputElement).value).toBe(
      changedTitle
    );
    fireEvent.click(
      within(screen.getByRole('alert')).getByRole('button', { name: 'Erneut versuchen' })
    );
    expect(screen.getByRole('heading', { name: changedTitle })).toBeDefined();

    fireEvent.click(screen.getByRole('link', { name: 'Zurück zur Liste' }));
    expect((screen.getByRole('searchbox', { name: 'Suchen' }) as HTMLInputElement).value).toBe('e');
    expect(screen.getByRole('navigation', { name: 'Seitennavigation' }).textContent).toContain(
      'Seite 2'
    );
    fireEvent.click(screen.getAllByRole('link', { name: changedTitle })[0]);
    expect((screen.getByRole('textbox', { name: 'Text' }) as HTMLTextAreaElement).value).toBe(
      'Beispielinhalt'
    );
  });

  it('prompts before leaving a dirty draft and lets the user keep editing', () => {
    render(<News id="news-draft" state="dirty" />);
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('Ungesicherte Änderungen');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    expect((screen.getByRole('textbox', { name: /^Titel/ }) as HTMLInputElement).value).toBe(
      'Ein neuer Treffpunkt im Viertel'
    );
  });
});
