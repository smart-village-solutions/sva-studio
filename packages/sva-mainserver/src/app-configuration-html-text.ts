/**
 * `formIntroText` of events is HTML in the app. The Studio edits it as plain text and writes one
 * `<p>` per non-empty line; stock that is more than such paragraphs stays read-only until it is
 * replaced (events, decision 5).
 */

const entities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const decoded: Record<string, string> = Object.fromEntries(
  Object.entries(entities).map(([character, entity]) => [entity, character])
);
const allowedEntity = /&(?:amp|lt|gt|quot|#39);/g;
const onlyParagraphs = /^\s*(?:<p>[^<]*<\/p>\s*)+$/;
const paragraph = /<p>([^<]*)<\/p>/g;

/**
 * Plain text of a stored value that consists of paragraphs only: text without `<` and `&`, or a
 * sequence of attribute-free `<p>` whose content has no `<` and `&` only in the five entities the
 * Studio writes. Anything else is HTML stock (`html: true`) and keeps its raw value.
 */
export const htmlTextProjection = (raw: string): { value: string; html: boolean } => {
  if (!raw.includes('<') && !raw.includes('&')) return { value: raw, html: false };
  if (!onlyParagraphs.test(raw)) return { value: raw, html: true };
  const lines = [...raw.matchAll(paragraph)].map((match) => match[1] ?? '');
  if (lines.some((line) => line.replace(allowedEntity, '').includes('&')))
    return { value: raw, html: true };
  return {
    value: lines
      .map((line) => line.replace(allowedEntity, (entity) => decoded[entity] ?? entity))
      .join('\n'),
    html: false,
  };
};

/** The stored form of typed text: special characters escaped, one `<p>` per non-empty line. */
export const paragraphsOf = (text: string): string =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map(
      (line) =>
        `<p>${line.replace(/[&<>"']/g, (character) => entities[character] ?? character)}</p>`
    )
    .join('');
