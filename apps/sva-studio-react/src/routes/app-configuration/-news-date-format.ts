import { newsDateFormats } from '@sva/sva-mainserver/app-configuration';
import { text } from './-module-page';

/**
 * Date formats in words the editor knows (OpenSpec `add-app-news-configuration`, decision 2). The app
 * formats with moment in German; the example is always Thursday, 12 March 2026, 14:30.
 */

const example: Readonly<Record<string, string>> = {
  YYYY: '2026',
  YY: '26',
  Y: '2026',
  MMMM: 'März',
  MMM: 'März',
  MM: '03',
  M: '3',
  Mo: '3.',
  DD: '12',
  D: '12',
  Do: '12.',
  dddd: 'Donnerstag',
  ddd: 'Do.',
  dd: 'Do',
  HH: '14',
  H: '14',
  hh: '02',
  h: '2',
  mm: '30',
  m: '30',
  ss: '00',
  s: '0',
  L: '12.03.2026',
  LL: '12. März 2026',
  LLL: '12. März 2026 14:30',
  LLLL: 'Donnerstag, 12. März 2026 14:30',
  LT: '14:30',
  LTS: '14:30:00',
};
/** `[text]` as is, a run of the same letter (`Do`, `Mo` and `LT`, `LTS` too), or any other character. */
const tokens = /\[([^\]]*)\]|LTS|LT|[DM]o|([A-Za-z])\2*|[^A-Za-z[]/gu;

/** The example date in `format`, or `undefined` for a format with a part we cannot show. */
export const dateFormatExample = (format: string): string | undefined => {
  let result = '';
  for (const [token, literal, letter] of format.matchAll(tokens)) {
    const isToken = letter !== undefined || /^[A-Za-z]/u.test(token);
    const part = literal ?? (isToken ? example[token] : token);
    if (part === undefined) return undefined;
    result += part;
  }
  return result;
};

/** Day and year letters as the language writes them („TT.MM.JJ“, frame 03). */
const spelled = (format: string) =>
  format.replace(tokens, (token: string) => {
    if (/^D+$/u.test(token)) return text('news.display.dayLetter').repeat(token.length);
    return /^Y+$/u.test(token) ? text('news.display.yearLetter').repeat(token.length) : token;
  });

const isOffered = (format: string) => (newsDateFormats as readonly string[]).includes(format);

export const dateFormatLabel = (format: string) => {
  const shown = dateFormatExample(format);
  if (isOffered(format)) return shown ?? format;
  return shown === undefined
    ? text('news.display.ownFormatPlain', { format })
    : text('news.display.ownFormat', { format: spelled(format), example: shown });
};

/** The offered formats, behind a stored one of its own, which stays selectable. */
export const dateFormatOptions = (stored: string | null | undefined) =>
  [...(stored && !isOffered(stored) ? [stored] : []), ...newsDateFormats].map((value) => ({
    value,
    label: dateFormatLabel(value),
  }));

/** What the app shows without a format. */
export const defaultDateFormat = newsDateFormats[0];
export const isOwnDateFormat = (value: string | null | undefined): value is string =>
  typeof value === 'string' && value !== '' && !isOffered(value);
