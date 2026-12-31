import { normalizeStaticPageHtmlAttribute } from '@sva/core/rich-text-html-policy';
import type { Editor } from '@tiptap/react';
import type { RichTextBlockTypeValue } from './rich-text-editor-types.js';

const createEmptyHtml = () => '<p></p>';

export const normalizeEditorHtml = (value: string) =>
  value.trim().length > 0 ? value : createEmptyHtml();

const isInlineNode = (node: ChildNode | null) =>
  node?.nodeType === Node.TEXT_NODE ||
  (node instanceof Element && node.matches('a, b, br, code, em, i, img, s, span, strong, u'));

const normalizeInlineWhitespace = (block: Element) => {
  const walker = block.ownerDocument.createTreeWalker(
    block,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT
  );
  let atWhitespace = true;
  let previousText: Text | undefined;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Text) {
      const collapsed = node.data.replace(/[\t\n\f\r ]+/g, ' ');
      node.data = atWhitespace ? collapsed.replace(/^ /, '') : collapsed;
      if (node.data) {
        previousText = node;
        atWhitespace = node.data.endsWith(' ');
      }
    } else if (node instanceof Element && node.matches('br, img')) {
      if (node.localName === 'br' && previousText)
        previousText.data = previousText.data.replace(/ $/, '');
      atWhitespace = node.localName === 'br';
      previousText = undefined;
    }
  }
  if (previousText) previousText.data = previousText.data.replace(/ $/, '');
};

const normalizeStaticPageMarks = (content: DocumentFragment) => {
  for (const link of content.querySelectorAll('a[target="_blank"]')) {
    const rel = (link.getAttribute('rel') ?? '').trim().toLowerCase().split(/\s+/u);
    if (rel.every((value) => ['', 'noopener', 'noreferrer'].includes(value))) {
      link.setAttribute('rel', 'noopener noreferrer');
    }
  }
  for (const element of content.querySelectorAll('b, i, span, [style]')) {
    const tag = element.localName;
    const style = element.getAttribute('style');
    const alignment = style === null ? null : normalizeStaticPageHtmlAttribute('style', style);
    if (alignment !== null) element.setAttribute('style', alignment);
    if (element.attributes.length > 0) continue;
    if (tag === 'span') {
      element.replaceWith(...element.childNodes);
    } else if (tag === 'b' || tag === 'i') {
      const mark = content.ownerDocument.createElement(tag === 'b' ? 'strong' : 'em');
      mark.append(...element.childNodes);
      element.replaceWith(mark);
    }
  }
};

const normalizeStaticPageMarkup = (content: DocumentFragment) => {
  normalizeStaticPageMarks(content);
  // The parser supplies a paragraph for top-level inline content.
  let paragraph: HTMLParagraphElement | undefined;
  for (const node of Array.from(content.childNodes)) {
    if (!isInlineNode(node)) {
      paragraph = undefined;
      continue;
    }
    if (!paragraph) {
      paragraph = content.ownerDocument.createElement('p');
      content.insertBefore(paragraph, node);
    }
    paragraph.appendChild(node);
  }

  for (const block of content.querySelectorAll('p, h1, h2, h3, h4, h5, h6, figcaption, caption')) {
    if (!block.closest('pre')) normalizeInlineWhitespace(block);
  }
  content.normalize();
};

const removeFormattingWhitespace = (root: DocumentFragment, staticPage: boolean) => {
  const containers = staticPage
    ? [root, ...root.querySelectorAll('ul, ol, figure, table, thead, tbody, tfoot, tr')]
    : [root];
  for (const container of containers) {
    for (const node of Array.from(container.childNodes)) {
      if (node.nodeType !== Node.TEXT_NODE || !/^[\t\n\f\r ]*$/.test(node.nodeValue ?? ''))
        continue;
      if (
        staticPage &&
        container === root &&
        isInlineNode(node.previousSibling) &&
        isInlineNode(node.nextSibling)
      ) {
        continue;
      }
      node.remove();
    }
  }
};

export const hasSameEditorMarkup = (
  left: string,
  right: string,
  profile?: 'static-page'
): boolean => {
  if (left === right) return true;
  // Compare parsed nodes in inert templates so serializer differences do not count as edits.
  const source = document.createElement('template');
  const rendered = document.createElement('template');
  source.innerHTML = left;
  rendered.innerHTML = right;
  if (source.content.isEqualNode(rendered.content)) return true;

  const staticPage = profile === 'static-page';
  const wrappedText = staticPage ? ':is(li, td, th) > p:only-child' : 'li > p:only-child';
  for (const content of [source.content, rendered.content]) {
    removeFormattingWhitespace(content, staticPage);
    if (staticPage) normalizeStaticPageMarkup(content);

    // The editor wraps bare list and table text in a paragraph.
    for (const paragraph of content.querySelectorAll(wrappedText)) {
      if (paragraph.attributes.length === 0 && paragraph.parentNode?.childNodes.length === 1) {
        paragraph.replaceWith(...paragraph.childNodes);
      }
    }
  }
  return source.content.isEqualNode(rendered.content);
};

const SAFE_LINK_PROTOCOLS = new Set(['http', 'https', 'mailto', 'tel']);

export const normalizeLinkHref = (value: string) => {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return '';
  }

  const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(trimmed);
  if (!schemeMatch) {
    return `https://${trimmed}`;
  }

  return SAFE_LINK_PROTOCOLS.has(schemeMatch[1].toLowerCase()) ? trimmed : '';
};

export const promptForEditorLink = (editor: Editor, prompt: string, profile?: 'static-page') => {
  const currentHref = editor.getAttributes('link').href ?? '';
  const nextHref = globalThis.window?.prompt(prompt, currentHref)?.trim();
  if (nextHref === undefined || (profile === 'static-page' && nextHref === currentHref)) return;

  const href =
    profile === 'static-page' && /^(?:\/(?!\/)|\.{1,2}\/|[#?])/u.test(nextHref)
      ? nextHref
      : normalizeLinkHref(nextHref);
  const commands = editor.chain().focus().extendMarkRange('link');
  if (href.length === 0) {
    commands.unsetLink().run();
    return;
  }
  const attributes =
    profile === 'static-page' && !editor.isActive('link')
      ? { href, target: '_blank', rel: 'noopener noreferrer' }
      : { href };
  commands.setLink(attributes).run();
};

export const getHeadingLevel = (value: RichTextBlockTypeValue) =>
  value.startsWith('heading-')
    ? (Number(value.replace('heading-', '')) as 1 | 2 | 3 | 4 | 5 | 6)
    : null;
