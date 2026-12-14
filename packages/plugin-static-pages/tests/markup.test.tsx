import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { act, useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { Editor } from '../src/editor-controls.js';

afterEach(cleanup);

it('preserves a stored H1 when the real editor changes the following paragraph', async () => {
  const update = vi.fn();
  render(
    <Editor
      value="<h1>Titel</h1><p>Absatz</p>"
      setValue={update}
      disabled={false}
      pt={(key) => key}
    />
  );
  const element = await screen.findByRole('textbox', { name: 'fields.body' });
  await waitFor(() => expect(element.getAttribute('contenteditable')).toBe('true'));
  const tiptap = (
    element as HTMLElement & {
      editor: { commands: { insertContentAt: (position: number, content: string) => boolean } };
    }
  ).editor;
  act(() => {
    tiptap.commands.insertContentAt(14, '!');
  });
  expect(update).toHaveBeenLastCalledWith('<h1>Titel</h1><p>Absatz!</p>');
});

it('keeps the visual editor open after publishing a line break and a link', async () => {
  const update = vi.fn();
  const view = render(
    <Editor value="<p>Text</p>" setValue={update} disabled={false} pt={(key) => key} />
  );
  const element = await screen.findByRole('textbox', { name: 'fields.body' });
  await waitFor(() => expect(element.getAttribute('contenteditable')).toBe('true'));
  const tiptap = (
    element as HTMLElement & {
      editor: { commands: { setContent: (value: string) => boolean } };
    }
  ).editor;
  act(() => {
    tiptap.commands.setContent(
      '<p>Text<br><a href="https://example.com" target="_blank" rel="noopener noreferrer">Link</a></p>'
    );
  });
  const emitted = update.mock.lastCall?.[0];
  expect(emitted).toContain('<br>');
  // The write sanitizer serializes void tags with a slash and orders link attributes.
  const published =
    '<p>Text<br /><a href="https://example.com" target="_blank" rel="noopener noreferrer">Link</a></p>';
  view.rerender(<Editor value={published} setValue={update} disabled={false} pt={(key) => key} />);
  expect(screen.getByRole('textbox', { name: 'fields.body' }).getAttribute('contenteditable')).toBe(
    'true'
  );
  expect(update).toHaveBeenCalledTimes(1);
  const switchMode = screen.getByRole('button', { name: 'static-pages.editor.html' });
  fireEvent.click(switchMode);
  expect(
    screen.getByRole('textbox', { name: 'fields.body static-pages.editor.html' })
  ).toBeTruthy();
  fireEvent.click(switchMode);
  expect(screen.getByRole('textbox', { name: 'fields.body' }).getAttribute('contenteditable')).toBe(
    'true'
  );
  expect(update).toHaveBeenCalledTimes(1);

  act(() => tiptap.commands.setContent(published.replace('>Link<', '>Geänderter Link<')));
  expect(update).toHaveBeenLastCalledWith(expect.stringContaining('>Geänderter Link<'));
  expect(update).toHaveBeenCalledTimes(2);
});

it('shows editable source and explains why visual editing is unavailable', async () => {
  const update = vi.fn();
  const source = '<div><p>Bestand</p></div>';
  render(<Editor value={source} setValue={update} disabled={false} pt={(key) => key} />);
  await waitFor(() => expect(screen.getByDisplayValue(source)).toHaveProperty('readOnly', false));
  expect(screen.getByRole('status').textContent).toBe('static-pages.editor.visualUnavailable');
  expect(update).not.toHaveBeenCalled();
  const edited = '<div><p>Bearbeitet&nbsp;</p></div>';
  const input = screen.getByDisplayValue(source);
  fireEvent.change(input, { target: { value: edited } });
  fireEvent.blur(input);
  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenLastCalledWith(edited);
});

it('allows editing legacy lists with bare text and line breaks in visual mode', async () => {
  const update = vi.fn();
  const source =
    '<h2>Hinweis\u00a0</h2><ul><li>Eintrag\u00a0<br />\u00a0</li><li>Weiterer Eintrag</li></ul><p><br />Abschluss</p>';
  render(<Editor value={source} setValue={update} disabled={false} pt={(key) => key} />);
  const element = await screen.findByRole('textbox', { name: 'fields.body' });
  await waitFor(() => expect(element.getAttribute('contenteditable')).toBe('true'));
  expect(update).not.toHaveBeenCalled();

  const tiptap = (
    element as HTMLElement & { editor: { commands: { setContent: (value: string) => boolean } } }
  ).editor;
  act(() => tiptap.commands.setContent(source.replace('Weiterer Eintrag', 'Neuer Eintrag')));
  expect(update).toHaveBeenLastCalledWith(expect.stringContaining('<li><p>Neuer Eintrag</p></li>'));
});

it('continues editing an HTML draft when the visual schema cannot represent it', async () => {
  function Draft({ disabled = false }: { disabled?: boolean }) {
    const [value, setValue] = useState('<p>Bestand</p>');
    return <Editor value={value} setValue={setValue} disabled={disabled} pt={(key) => key} />;
  }
  const view = render(<Draft />);
  await waitFor(() => {
    expect(
      screen.getByRole('textbox', { name: 'fields.body' }).getAttribute('contenteditable')
    ).toBe('true');
  });
  const switchMode = screen.getByRole('button', { name: 'static-pages.editor.html' });
  fireEvent.click(switchMode);
  const source = screen.getByRole('textbox', { name: 'fields.body static-pages.editor.html' });
  fireEvent.change(source, { target: { value: '<div><p>Bestand</p></div>' } });
  expect(source).toHaveProperty('readOnly', false);
  view.rerender(<Draft disabled />);
  expect(source).toHaveProperty('readOnly', true);
  view.rerender(<Draft />);
  expect(source).toHaveProperty('readOnly', false);
  fireEvent.click(switchMode);
  expect(source).toHaveProperty('value', '<div><p>Bestand</p></div>');
  fireEvent.change(source, { target: { value: '<p>Geändert</p>' } });
  fireEvent.click(switchMode);
  expect(screen.getByRole('textbox', { name: 'fields.body' }).textContent).toBe('Geändert');
});
