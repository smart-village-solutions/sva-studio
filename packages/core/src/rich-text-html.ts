import sanitizeHtml from 'sanitize-html';

import {
  normalizeStaticPageHtmlAttribute,
  RICH_TEXT_ALLOWED_SCHEMES,
  RICH_TEXT_ALLOWED_TAGS,
  STATIC_PAGE_HTML_ATTRIBUTES,
  STATIC_PAGE_HTML_TAGS,
} from './rich-text-html-policy.js';

const sanitizeHtmlWithPolicy = (value: string, staticPage: boolean): string =>
  sanitizeHtml(value, {
    allowedTags: [...(staticPage ? STATIC_PAGE_HTML_TAGS : RICH_TEXT_ALLOWED_TAGS)],
    allowedAttributes: {
      ...(staticPage ? STATIC_PAGE_HTML_ATTRIBUTES : {}),
      a: ['href', 'target', 'rel'],
      ol: ['start'],
    },
    allowedSchemes: [...RICH_TEXT_ALLOWED_SCHEMES],
    allowProtocolRelative: false,
    transformTags: {
      ...(staticPage && {
        '*': (tagName: string, attributes: Record<string, string>) => {
          const names: readonly string[] | undefined =
            STATIC_PAGE_HTML_ATTRIBUTES[tagName as keyof typeof STATIC_PAGE_HTML_ATTRIBUTES];
          for (const name of names ?? []) {
            if (!(name in attributes)) continue;
            const value = normalizeStaticPageHtmlAttribute(name, attributes[name]);
            if (value === null) delete attributes[name];
            else attributes[name] = value;
          }
          return { tagName, attribs: attributes };
        },
      }),
      a: (tagName, attributes) => ({
        tagName,
        attribs: {
          ...(attributes.href ? { href: attributes.href } : {}),
          ...(attributes.target === '_blank'
            ? { target: '_blank', rel: 'noopener noreferrer' }
            : {}),
        },
      }),
      ol: (tagName, attributes) => {
        const attribs: Record<string, string> = {};
        const start = attributes.start;
        if (start && /^-?\d+$/.test(start)) {
          attribs.start = start;
        }
        return { tagName, attribs };
      },
    },
  });

export const sanitizeRichTextHtml = (value: string): string => sanitizeHtmlWithPolicy(value, false);

export const sanitizeStaticPageHtml = (value: string): string => sanitizeHtmlWithPolicy(value, true);
