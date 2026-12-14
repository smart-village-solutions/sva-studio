import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTranslator } from '../../i18n/translate';
import { displayValue, effectHelp, SwitchRow, ValueRow } from './-module-fields';

afterEach(cleanup);

describe('Shared field rows', () => {
  it('reads out badge and unit with the input (review finding)', () => {
    render(
      <ValueRow
        label="Punkte"
        help="Hilfe"
        stored={{ state: 'null' }}
        value={null}
        input="number"
        unit="Stück"
        editable
        removable
        onChange={vi.fn()}
      />
    );
    const field = screen.getByRole('textbox', { name: 'Punkte' });
    const described = (field.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent);
    expect(described).toEqual(['Leer in der Datei', 'Stück', 'Hilfe']);
  });

  it('moves focus to the input when „Festlegung entfernen“ removes itself', () => {
    render(
      <ValueRow
        label="Punkte"
        stored={{ state: 'value' }}
        value="3"
        input="number"
        editable
        removable
        onChange={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Festlegung entfernen' }));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Punkte' }));
  });

  it('quotes calendar sources in the marks of each language', () => {
    const key = 'interfaces.appConfiguration.events.list.sourceItem';
    expect(createTranslator('de')(key, { type: 'Märkte' })).toBe('„Märkte“');
    expect(createTranslator('en')(key, { type: 'Markets' })).toBe('“Markets”');
  });

  it('shows a switch without value without badge, offers no reset, and its title toggles (#2554)', () => {
    const onChange = vi.fn();
    render(
      <SwitchRow
        label="Umschalter"
        help="Hilfe"
        value={undefined}
        stored={{ state: 'missing' }}
        editable
        onChange={onChange}
      />
    );
    expect(screen.queryByText('Nicht festgelegt')).toBeNull();
    expect(screen.getByRole('switch', { name: 'Umschalter' }).getAttribute('aria-checked')).toBe(
      'false'
    );
    expect(screen.queryByRole('button', { name: 'Festlegung entfernen' })).toBeNull();
    fireEvent.click(screen.getByText('Umschalter', { selector: 'label' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('shows an unsupported switch value with its help and no "Nicht festgelegt"', () => {
    render(
      <SwitchRow
        label="Umschalter"
        help="Hilfe"
        value={undefined}
        stored={{ state: 'unsupported' }}
        editable={false}
        onChange={vi.fn()}
      />
    );
    expect(screen.getByText('Vorhandener Wert nicht unterstützt')).toBeTruthy();
    expect(screen.getByText(/Ein vorhandener Wert oder sein übergeordnetes Objekt/)).toBeTruthy();
    expect(screen.queryByText('Hilfe')).toBeNull();
  });

  it('offers "Festlegung entfernen" for a set number and removes on click', () => {
    const onChange = vi.fn();
    render(
      <ValueRow
        label="Punkte pro Tag"
        help="h"
        stored={{ state: 'value' }}
        value="3"
        input="number"
        unit="Punkte"
        editable
        removable
        onChange={onChange}
      />
    );
    const input = screen.getByRole('textbox', { name: 'Punkte pro Tag' });
    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(screen.getByText('Punkte')).toBeTruthy();
    expect(screen.queryByText('Nicht festgelegt')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Festlegung entfernen' }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('treats an emptied input as removal and shows the app default as placeholder', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ValueRow
        label="Pro Ladevorgang"
        help="h"
        stored={{ state: 'value' }}
        value="20"
        placeholder="15"
        input="number"
        editable
        removable
        onChange={onChange}
      />
    );
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith(undefined);
    rerender(
      <ValueRow
        label="Pro Ladevorgang"
        help="h"
        stored={{ state: 'value' }}
        value={undefined}
        placeholder="15"
        input="number"
        editable
        removable
        onChange={onChange}
      />
    );
    // No badge: the empty field with the app default as placeholder says it (#2554).
    expect(screen.queryByText('Nicht festgelegt')).toBeNull();
    expect(screen.getByRole('textbox').getAttribute('placeholder')).toBe('15');
    expect(screen.queryByRole('button', { name: 'Festlegung entfernen' })).toBeNull();
  });

  it('shows "Leer in der Datei" with removal for an untouched null', () => {
    const onChange = vi.fn();
    render(
      <ValueRow
        label="Termine"
        help="Abweichend"
        stored={{ state: 'null' }}
        value={null}
        placeholder="15"
        input="number"
        editable
        removable
        onChange={onChange}
      />
    );
    expect(screen.getByText('Leer in der Datei')).toBeTruthy();
    expect(screen.getByRole('textbox').getAttribute('placeholder')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Festlegung entfernen' }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('shows no actions and a disabled input when read only', () => {
    render(
      <ValueRow
        label="Punkte"
        help="h"
        stored={{ state: 'value' }}
        value="3"
        input="number"
        editable={false}
        removable
        onChange={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: 'Festlegung entfernen' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Punkte' })).toHaveProperty('disabled', true);
  });

  it('links help, warning and error to the input', () => {
    render(
      <ValueRow
        label="Link"
        help="Muss mit https:// beginnen."
        stored={{ state: 'value' }}
        value="http://alt.example.org"
        input="url"
        warning="Dieser Wert entspricht nicht den Regeln."
        error="Die Adresse muss mit https:// beginnen."
        editable
        removable={false}
        onChange={vi.fn()}
      />
    );
    const input = screen.getByRole('textbox', { name: 'Link' });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const described = (input.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent);
    expect(described).toEqual([
      'Muss mit https:// beginnen.',
      'Dieser Wert entspricht nicht den Regeln.',
      'Die Adresse muss mit https:// beginnen.',
    ]);
  });

  it('keeps the app default only where the field fully takes effect', () => {
    const lines = ['Ein Punkt je Veranstaltung.', { appDefault: 'Ohne Angabe: 5.' }];
    expect(effectHelp('full', '3.2.3', lines)).toBe('Ein Punkt je Veranstaltung. Ohne Angabe: 5.');
    expect(effectHelp('partial', '3.2.3', lines)).toBe(
      'Ein Punkt je Veranstaltung. Wirkt erst ab App 3.2.3.'
    );
  });

  it('displays projected values by kind for conflicts and other variants', () => {
    expect(displayValue('eventsCalendarToggle', { state: 'value', value: true })).toBe('An');
    expect(displayValue('eventsCalendarToggle', { state: 'null' })).toBe('ohne Angabe');
    expect(displayValue('eventsLimit', { state: 'value', value: 20 })).toBe('20');
    expect(displayValue('eventsLimit', { state: 'null' })).toBe('leer in der Datei');
    expect(displayValue('eventsLimit', undefined)).toBe('ohne Angabe');
    expect(displayValue('eventsLimit', { state: 'unsupported' })).toBe(
      'Vorhandener Wert nicht unterstützt'
    );
  });
});
