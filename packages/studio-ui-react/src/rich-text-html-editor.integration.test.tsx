// @vitest-environment jsdom

import * as React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { RichTextHtmlEditor } from './rich-text-html-editor.js';

const labels = {
  mode: 'Editoransicht',
  visualMode: 'WYSIWYG',
  htmlMode: 'HTML',
  visualModeUnavailable: 'Die visuelle Ansicht würde den HTML-Code verändern.',
  blockType: 'Textformat',
  bulletList: 'Aufzählung',
  orderedList: 'Nummerierung',
  bold: 'Fett',
  italic: 'Kursiv',
  underline: 'Unterstrichen',
  clearFormatting: 'Formatierung entfernen',
  undo: 'Zurück',
  redo: 'Vorwärts',
  link: 'Link setzen',
  linkPrompt: 'Link-URL',
} as const;

function ControlledEditor({
  onChange,
  initialValue = '<p>Alpha Beta</p>',
  preserveMarkup = false,
  disabled = false,
  allowHeadingOne = false,
  htmlProfile,
}: Readonly<{
  onChange?: (value: string) => void;
  initialValue?: string;
  preserveMarkup?: boolean;
  disabled?: boolean;
  allowHeadingOne?: boolean;
  htmlProfile?: 'static-page';
}>) {
  const [value, setValue] = React.useState(initialValue);

  return (
    <RichTextHtmlEditor
      id="integration-editor"
      describedBy="editor-help"
      value={value}
      preserveMarkup={preserveMarkup}
      htmlProfile={htmlProfile}
      disabled={disabled}
      onChange={(nextValue) => {
        setValue(nextValue);
        onChange?.(nextValue);
      }}
      blockTypeOptions={[
        { value: 'paragraph', label: 'Absatz' },
        ...(allowHeadingOne ? [{ value: 'heading-1', label: 'Überschrift 1' } as const] : []),
        { value: 'heading-2', label: 'Überschrift 2' },
      ]}
      toolbarLabels={labels}
    />
  );
}

const selectAlpha = async (editor: HTMLElement) => {
  editor.focus();
  const paragraph = editor.querySelector('p');
  const textNode = paragraph
    ? document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT).nextNode()
    : null;
  if (!textNode) {
    throw new Error('Editor text node is missing');
  }

  const range = document.createRange();
  range.setStart(textNode, 0);
  range.setEnd(textNode, 5);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  document.dispatchEvent(new Event('selectionchange', { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe('RichTextHtmlEditor integration', () => {
  beforeAll(() => {
    Object.defineProperty(Range.prototype, 'getClientRects', {
      configurable: true,
      value: () => [] as unknown as DOMRectList,
    });
    Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
      configurable: true,
      value: () => DOMRect.fromRect(),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('applies links and headings to a real TipTap selection', async () => {
    Object.defineProperty(window, 'prompt', {
      configurable: true,
      value: vi.fn(() => 'example.com'),
    });
    render(<ControlledEditor />);
    const editor = await screen.findByRole('textbox');

    await selectAlpha(editor);
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Link setzen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Link setzen' }));
    await waitFor(() => expect(editor.innerHTML).toContain('<a'));
    expect(editor.innerHTML).toContain('href="https://example.com"');
    expect(editor.innerHTML).toContain('Alpha</a>');

    fireEvent.change(screen.getByRole('combobox', { name: 'Textformat' }), {
      target: { value: 'heading-2' },
    });
    await waitFor(() => expect(editor.innerHTML).toContain('<h2>'));
  });

  it('applies underline formatting to a real TipTap selection', async () => {
    render(<ControlledEditor />);
    const editor = await screen.findByRole('textbox');

    await selectAlpha(editor);
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Unterstrichen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Unterstrichen' }));

    await waitFor(() => expect(editor.innerHTML).toContain('<u>Alpha</u>'));
  });

  it('removes mixed formatting from a real TipTap selection', async () => {
    render(<ControlledEditor initialValue="<p><strong><em>Alpha</em></strong> Beta</p>" />);
    const editor = await screen.findByRole('textbox');

    await selectAlpha(editor);
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Formatierung entfernen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Formatierung entfernen' }));

    await waitFor(() => expect(editor.innerHTML).toContain('<p>Alpha Beta</p>'));
    expect(editor.innerHTML).not.toContain('<strong>');
    expect(editor.innerHTML).not.toContain('<em>');
  });

  it('normalizes source HTML through the configured TipTap schema before returning to WYSIWYG', async () => {
    const onChange = vi.fn();
    render(<ControlledEditor onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'HTML' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'HTML' }), {
      target: { value: '<h2 data-unsupported="true">Überschrift</h2>' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'HTML' }));

    const editor = await screen.findByRole('textbox');
    await waitFor(() => expect(editor.querySelector('h2')?.textContent).toBe('Überschrift'));
    expect(editor.innerHTML).not.toContain('data-unsupported');
    const normalizedHtml = onChange.mock.lastCall?.[0];
    expect(normalizedHtml).toContain('<h2>Überschrift</h2>');
    expect(normalizedHtml).not.toContain('data-unsupported');
  });

  it('displays existing markup that the editor cannot preserve as editable source', () => {
    const initialValue = '<h1>Bestehende Überschrift</h1>';
    const onChange = vi.fn();
    render(<ControlledEditor preserveMarkup initialValue={initialValue} onChange={onChange} />);

    const source = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'HTML' });
    expect(source.value).toBe(initialValue);
    expect(source.readOnly).toBe(false);
    const notice = screen.getByRole('status');
    expect(notice.textContent).toBe(labels.visualModeUnavailable);
    expect(source.getAttribute('aria-describedby')).toBe(`editor-help ${notice.id}`);
    expect(onChange).not.toHaveBeenCalled();
    const raw = '<h1>Bearbeitet&nbsp;</h1>';
    fireEvent.change(source, { target: { value: raw } });
    fireEvent.blur(source);
    expect(source.value).toBe(raw);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(raw);
  });

  it('keeps the HTML draft when switching to WYSIWYG would discard markup', async () => {
    const onChange = vi.fn();
    render(<ControlledEditor preserveMarkup initialValue="" onChange={onChange} />);
    const editor = await screen.findByRole('textbox');
    expect(editor.getAttribute('contenteditable')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'HTML' }));
    const source = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'HTML' });
    const draft = '<h1>Neue Überschrift</h1>';
    fireEvent.change(source, { target: { value: draft } });
    fireEvent.click(screen.getByRole('button', { name: 'HTML' }));

    expect(screen.getByRole('textbox', { name: 'HTML' })).toBe(source);
    expect(source.value).toBe(draft);
    expect(source.readOnly).toBe(false);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'HTML' }).disabled).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(draft);

    const supportedDraft = '<p>Neuer Absatz</p>';
    fireEvent.change(source, { target: { value: supportedDraft } });
    fireEvent.click(screen.getByRole('button', { name: 'HTML' }));

    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'HTML' })).toBeNull());
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('textbox').querySelector('p')?.textContent).toBe('Neuer Absatz');
    expect(onChange).toHaveBeenLastCalledWith(supportedDraft);
  });

  it('keeps supported markup in the visual editor when editing is disabled', () => {
    render(<ControlledEditor preserveMarkup disabled />);

    const editor = screen.getByRole('textbox');
    expect(editor.textContent).toBe('Alpha Beta');
    expect(editor.getAttribute('contenteditable')).toBe('false');
  });

  it('opens supported HTML with line breaks between blocks in the visual editor', () => {
    const onChange = vi.fn();
    const initialValue = [
      '<h1>Vereine in Ragösen</h1>',
      '<p><strong>Männergesangsverein „Lyra“ e.V.</strong></p>',
      '<p>Weitere Kontaktdaten der Vereine finden Sie unter Services → Kultur → Vereine.</p>',
    ].join('\n');
    render(
      <ControlledEditor
        preserveMarkup
        allowHeadingOne
        initialValue={initialValue}
        onChange={onChange}
      />
    );

    const editor = screen.getByRole('textbox');
    expect(editor.getAttribute('contenteditable')).toBe('true');
    expect(editor.querySelector('h1')?.textContent).toBe('Vereine in Ragösen');
    expect(editor.querySelector('p > strong')?.textContent).toBe('Männergesangsverein „Lyra“ e.V.');
    expect(editor.lastElementChild?.textContent).toContain('Services → Kultur → Vereine.');
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([
    [
      'same-window link',
      '<p><a href="/vereine">Vereine</a></p>',
      'a[href="/vereine"]:not([target])',
    ],
    ['new-tab link', '<p><a href="/vereine" target="_blank">Vereine</a></p>', 'a[target="_blank"]'],
    ['legacy formatting', '<p><b>Vereine</b> <i>vor Ort</i>&nbsp;</p>', 'strong'],
    ['source line wrapping', '<p>  <strong>Mehrere\nWörter</strong>  </p>', 'strong'],
    ['formatted list', '<ul>\n<li>Erster</li>\n<li>Zweiter</li>\n</ul>', 'li'],
    ['plain text', 'Vereine vor Ort', 'p'],
    ['alignments', '<p style="text-align: center;">Vereine</p>', 'p[style]'],
    [
      'inline image',
      '<p><img src="https://example.test/a.jpg" alt="Wappen"> Text</p>',
      'img[alt="Wappen"]',
    ],
    [
      'captioned image',
      '<figure class="image"><img src="/wappen.jpg" alt="Wappen"><figcaption>Wappen</figcaption></figure>',
      'figure img[alt="Wappen"]',
    ],
    [
      'table',
      '<figure class="table"><table><thead><tr><th scope="col">Verein</th></tr></thead><tbody><tr><td>Lyra</td></tr></tbody></table></figure>',
      'table th[scope="col"]',
    ],
  ])('opens a static page with %s and keeps it editable', (_, initialValue, selector) => {
    const onChange = vi.fn();
    render(
      <ControlledEditor
        preserveMarkup
        htmlProfile="static-page"
        initialValue={initialValue}
        onChange={onChange}
      />
    );
    const editor = screen.getByRole('textbox');
    expect(editor.getAttribute('contenteditable')).toBe('true');
    expect(editor.querySelector(selector)).not.toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps a page with an image and a same-window link editable after a text change', () => {
    const onChange = vi.fn();
    const initialValue =
      '<p>Alpha Beta <a href="/vereine">Vereine</a> <img src="/wappen.jpg" alt="Wappen"></p>';
    render(
      <ControlledEditor
        preserveMarkup
        htmlProfile="static-page"
        initialValue={initialValue}
        onChange={onChange}
      />
    );
    const editor = screen.getByRole('textbox');
    const { editor: tiptap } = editor as HTMLElement & { editor: import('@tiptap/react').Editor };
    act(() => {
      tiptap.commands.insertContentAt(6, '!');
    });
    expect(onChange).toHaveBeenLastCalledWith(
      '<p>Alpha! Beta <a href="/vereine">Vereine</a> <img src="/wappen.jpg" alt="Wappen"></p>'
    );
    expect(editor.getAttribute('contenteditable')).toBe('true');
  });

  it('retains the HTML draft when an image attribute would be removed', () => {
    const initialValue = '<p><img src="/wappen.jpg" onerror="alert(1)" alt="Wappen"></p>';
    const onChange = vi.fn();
    render(
      <ControlledEditor
        preserveMarkup
        htmlProfile="static-page"
        initialValue={initialValue}
        onChange={onChange}
      />
    );
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'HTML' }).value).toBe(
      initialValue
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each(['td', 'th'])(
    'keeps table structure when deleting backward at the start of %s',
    (cell) => {
      const initialValue = `<table><tbody><tr><${cell}><p>Alpha</p></${cell}><td><p>Beta</p></td></tr></tbody></table>`;
      const onChange = vi.fn();
      render(
        <ControlledEditor
          preserveMarkup
          htmlProfile="static-page"
          initialValue={initialValue}
          onChange={onChange}
        />
      );
      const element = screen.getByRole('textbox');
      const { editor } = element as HTMLElement & { editor: import('@tiptap/react').Editor };
      act(() => {
        editor.commands.setTextSelection(5);
        expect(editor.state.selection.$from.parent.textContent).toBe('Alpha');
        expect(editor.state.selection.$from.parentOffset).toBe(0);
        editor.commands.joinBackward();
      });
      expect(element.querySelector('table tr')?.children).toHaveLength(2);
      expect(element.querySelector(`table ${cell}`)?.textContent).toBe('Alpha');
      expect(onChange).not.toHaveBeenCalled();
    }
  );

  it('keeps legacy list text editable without adding paragraphs on open', () => {
    const onChange = vi.fn();
    render(
      <ControlledEditor
        preserveMarkup
        initialValue="<ul><li>Eintrag<br />Weiterer Text</li></ul><p>Ende</p>"
        onChange={onChange}
      />
    );

    const editor = screen.getByRole('textbox');
    expect(editor.getAttribute('contenteditable')).toBe('true');
    expect(editor.querySelector('li > p')?.textContent).toBe('EintragWeiterer Text');
    expect(onChange).not.toHaveBeenCalled();
  });
});
