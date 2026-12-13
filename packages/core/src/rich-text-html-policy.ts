export const RICH_TEXT_ALLOWED_TAGS = [
  'a',
  'b',
  'blockquote',
  'br',
  'code',
  'div',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'li',
  'ol',
  'p',
  'pre',
  's',
  'span',
  'strong',
  'u',
  'ul',
] as const;

export const RICH_TEXT_ALLOWED_SCHEMES = ['http', 'https', 'mailto', 'tel'] as const;

export const STATIC_PAGE_HTML_ATTRIBUTES = {
  img: ['src', 'alt', 'title', 'width', 'height'],
  figure: ['class'],
  p: ['style'],
  h1: ['style'],
  h2: ['style'],
  h3: ['style'],
  h4: ['style'],
  h5: ['style'],
  h6: ['style'],
  td: ['colspan', 'rowspan'],
  th: ['colspan', 'rowspan', 'scope'],
} satisfies Record<string, string[]>;

export const STATIC_PAGE_HTML_TAGS = [
  ...RICH_TEXT_ALLOWED_TAGS,
  'img',
  'figure',
  'figcaption',
  'table',
  'caption',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
] as const;

const normalizeImageSource = (value: string): string | null => {
  // Only passive images over HTTP(S) or root-relative paths on the current origin.
  if (/[\s\\\p{Cc}]/u.test(value)) return null;
  return /^(?:https?:\/\/[^/]|\/(?!\/))/iu.test(value) ? value : null;
};

const textAlignments = new Set(['left', 'right', 'center', 'justify', 'start', 'end']);

const normalizeTextAlignment = (value: string): string | null => {
  const separator = value.indexOf(':');
  if (separator === -1 || value.slice(0, separator).trim().toLowerCase() !== 'text-align')
    return null;
  const declaration = value.slice(separator + 1).trim();
  const alignment = (declaration.endsWith(';') ? declaration.slice(0, -1) : declaration)
    .trim()
    .toLowerCase();
  return textAlignments.has(alignment) ? `text-align:${alignment}` : null;
};

export const normalizeStaticPageHtmlAttribute = (
  attribute: string,
  value: string
): string | null => {
  switch (attribute) {
    case 'src':
      return normalizeImageSource(value);
    case 'width':
    case 'height':
    case 'colspan':
    case 'rowspan':
      return /^\d{1,4}$/u.test(value) ? value : null;
    case 'scope':
      return /^(row|col|rowgroup|colgroup)$/u.test(value) ? value : null;
    case 'class':
      return /^(?:image|image-style-(?:side|align-left|align-center|align-right|block-align-left|block-align-right)|table)(?: (?:image|image-style-(?:side|align-left|align-center|align-right|block-align-left|block-align-right)|table))*$/u.test(
        value
      )
        ? value
        : null;
    case 'style':
      return normalizeTextAlignment(value);
    default:
      return value;
  }
};
