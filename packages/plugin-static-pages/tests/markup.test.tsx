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

it('keeps content that the visual schema would flatten in read-only source mode', async () => {
  const update = vi.fn();
  const source = '<div><p>Bestand</p></div>';
  render(<Editor value={source} setValue={update} disabled={false} pt={(key) => key} />);
  await waitFor(() => expect(screen.getByDisplayValue(source)).toHaveProperty('readOnly', true));
  expect(update).not.toHaveBeenCalled();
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
