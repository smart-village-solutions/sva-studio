import DOMPurify from 'dompurify';
import {
  normalizeStaticPageHtmlAttribute,
  RICH_TEXT_ALLOWED_SCHEMES,
  RICH_TEXT_ALLOWED_TAGS,
  STATIC_PAGE_HTML_ATTRIBUTES,
  STATIC_PAGE_HTML_TAGS,
} from '@sva/core/rich-text-html-policy';

const SAFE_BLANK_TARGET_REL = 'noopener noreferrer';

const isAllowedHref = (value: string): boolean => {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('//')) {
    return false;
  }

  if (trimmed.startsWith('/') || trimmed.startsWith('#') || trimmed.startsWith('?')) {
    return true;
  }

  try {
    const parsed = new URL(trimmed, 'https://studio.smart-village.app');
    return RICH_TEXT_ALLOWED_SCHEMES.some((scheme) => parsed.protocol === `${scheme}:`);
  } catch {
    return false;
  }
};

const normalizeAllowedAttributes = (value: string, profile?: 'static-page'): string => {
  const template = document.createElement('template');
  template.innerHTML = value;

  for (const element of Array.from(template.content.querySelectorAll('*'))) {
    const tag = element.localName;
    if (profile === 'static-page') {
      const allowed: readonly string[] =
        STATIC_PAGE_HTML_ATTRIBUTES[tag as keyof typeof STATIC_PAGE_HTML_ATTRIBUTES] ?? [];
      for (const { name, value } of Array.from(element.attributes)) {
        if (['href', 'target', 'rel', 'start'].includes(name)) continue;
        const normalized = allowed.includes(name)
          ? normalizeStaticPageHtmlAttribute(name, value)
          : null;
        if (normalized === null) element.removeAttribute(name);
        else element.setAttribute(name, normalized);
      }
    }

    if (tag === 'a') {
      const href = element.getAttribute('href');
      if (href !== null && !isAllowedHref(href)) {
        element.removeAttribute('href');
      }

      if (element.getAttribute('target') === '_blank') {
        element.setAttribute('rel', SAFE_BLANK_TARGET_REL);
      } else {
        element.removeAttribute('target');
        element.removeAttribute('rel');
      }
    } else {
      element.removeAttribute('href');
      element.removeAttribute('target');
      element.removeAttribute('rel');
    }

    if (tag === 'ol') {
      const start = element.getAttribute('start');
      if (start && !/^-?\d+$/.test(start)) {
        element.removeAttribute('start');
      }
    } else {
      element.removeAttribute('start');
    }
  }

  return template.innerHTML;
};

export const sanitizeRichTextEditorHtml = (value: string, profile?: 'static-page'): string => {
  if (typeof document === 'undefined') {
    return value;
  }

  const sanitized = DOMPurify.sanitize(value, {
    ALLOWED_TAGS: [...(profile === 'static-page' ? STATIC_PAGE_HTML_TAGS : RICH_TEXT_ALLOWED_TAGS)],
    ALLOWED_ATTR: [
      'href',
      'target',
      'rel',
      'start',
      ...(profile === 'static-page' ? Object.values(STATIC_PAGE_HTML_ATTRIBUTES).flat() : []),
    ],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
  });

  return normalizeAllowedAttributes(sanitized, profile);
};
