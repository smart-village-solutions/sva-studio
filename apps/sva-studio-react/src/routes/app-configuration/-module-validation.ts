import type { z } from 'zod';
import { hasExactHost } from '@sva/sva-mainserver/app-configuration';

/**
 * Client checks of module fields. The register's save rule decides; these helpers only pick the
 * message, so browser and server never disagree (weather, decisions 21 and 30; events, decision 11).
 */

export type UrlErrorCode = 'scheme' | 'credentials' | 'host' | 'characters' | 'length';

/** Message code for an https address, or `undefined` when the save rule accepts it. */
export const urlErrorCode = (value: string, rule: z.ZodType): UrlErrorCode | undefined => {
  if (value.length > 2048) return 'length';
  // The URL parser would drop or encode these; the stored text must be the one that is checked.
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f\\]/u.test(value)) return 'characters';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'scheme';
  }
  // `https:host` parses, but is a scheme shortcut: it is named as such, not as a host problem.
  if (url.protocol !== 'https:' || !/^https:\/\//iu.test(value)) return 'scheme';
  if (url.username || url.password) return 'credentials';
  if (!hasExactHost(value)) return 'host';
  return rule.safeParse(value).success ? undefined : 'scheme';
};

export type NumberBounds = { min?: number; max?: number };

/** Bounds of a number rule (zod `minValue`/`maxValue`), for the message. */
const boundsOf = (rule: z.ZodType<number>): NumberBounds => {
  const { minValue, maxValue } = rule as Partial<Record<'minValue' | 'maxValue', number | null>>;
  return { min: minValue ?? undefined, max: maxValue ?? undefined };
};

/**
 * A whole number typed into a field. Only digits count, so nothing is silently rounded or cut
 * (weather, decision 29a); the save rule checks the bounds.
 */
export const integerDraft = (
  text: string,
  rule: z.ZodType<number>
): { value: number; error?: undefined } | { value?: undefined; error: NumberBounds } => {
  const trimmed = text.trim();
  const value = Number(trimmed);
  return /^\d+$/u.test(trimmed) && rule.safeParse(value).success
    ? { value }
    : { error: boundsOf(rule) };
};

/** The maximum length when the save rule refuses a text as too long, otherwise `undefined`. */
export const textTooLong = (value: string, rule: z.ZodType<string>): number | undefined => {
  const result = rule.safeParse(value);
  const issue = result.success
    ? undefined
    : result.error.issues.find((entry) => entry.code === 'too_big');
  return issue && 'maximum' in issue ? Number(issue.maximum) : undefined;
};
