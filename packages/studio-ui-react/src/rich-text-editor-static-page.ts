import Link from '@tiptap/extension-link';
import { Extension, Node } from '@tiptap/react';
import { STATIC_PAGE_HTML_ATTRIBUTES } from '@sva/core/rich-text-html-policy';

const staticPageNode = (
  name: string,
  tag: string,
  config: {
    content?: string;
    group?: string;
    inline?: boolean;
    atom?: boolean;
    isolating?: boolean;
  }
) =>
  Node.create({
    name,
    ...config,
    addAttributes: () =>
      Object.fromEntries(
        (STATIC_PAGE_HTML_ATTRIBUTES[tag as keyof typeof STATIC_PAGE_HTML_ATTRIBUTES] ?? []).map(
          (attribute) => [attribute, { default: null }]
        )
      ),
    parseHTML: () => [{ tag }],
    renderHTML: ({ HTMLAttributes }) =>
      config.content ? [tag, HTMLAttributes, 0] : [tag, HTMLAttributes],
  });

export const staticPageEditorExtensions = [
  // Defaults apply to new links only. Parsing must keep existing same-window links.
  Link.configure({
    openOnClick: false,
    HTMLAttributes: { target: null, rel: null },
  }),
  Extension.create({
    name: 'staticPageTextAlignment',
    addGlobalAttributes: () => [
      {
        types: ['paragraph', 'heading'],
        attributes: { style: { default: null } },
      },
    ],
  }),
  staticPageNode('staticPageFigureImage', 'img', { atom: true }).extend({
    priority: 110,
    parseHTML: () => [{ tag: 'figure > img' }],
  }),
  staticPageNode('staticPageImage', 'img', { group: 'inline', inline: true, atom: true }),
  staticPageNode('staticPageFigure', 'figure', {
    group: 'block',
    content: '(staticPageFigureImage | staticPageTable) staticPageFigcaption?',
  }),
  staticPageNode('staticPageFigcaption', 'figcaption', { content: 'inline*' }),
  staticPageNode('staticPageTable', 'table', {
    group: 'block',
    content: 'staticPageCaption? (staticPageTableSection | staticPageTableRow)+',
  }),
  staticPageNode('staticPageCaption', 'caption', { content: 'inline*' }),
  ...(['thead', 'tbody', 'tfoot'] as const).map((tag) =>
    staticPageNode(`staticPage${tag}`, tag, {
      group: 'staticPageTableSection',
      content: 'staticPageTableRow+',
    })
  ),
  staticPageNode('staticPageTableRow', 'tr', { content: 'staticPageTableCell+' }),
  staticPageNode('staticPageTd', 'td', {
    group: 'staticPageTableCell',
    content: 'block+',
    isolating: true,
  }),
  staticPageNode('staticPageTh', 'th', {
    group: 'staticPageTableCell',
    content: 'block+',
    isolating: true,
  }),
];
