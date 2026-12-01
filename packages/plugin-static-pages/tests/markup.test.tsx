import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { act } from 'react';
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
