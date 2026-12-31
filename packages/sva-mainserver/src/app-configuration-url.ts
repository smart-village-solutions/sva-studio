import { z } from 'zod';

/** URL rules shared by the register and list entries (weather, events, intro slides). */

const asciiLabel = /^[\x21-\x7e]*$/u;
/** Letters, digits and hyphens; an empty label is the trailing dot; `[…]` is an IPv6 address. */
const hostnameLabel = /^(?:[a-z0-9-]*|\[[0-9a-f:.]+\])$/u;
/** A label with umlauts: no ASCII beyond letters, digits and hyphens, and no look-alike forms. */
const unicodeLabel = (label: string) =>
  label === label.normalize('NFKC') && /^(?:[a-z0-9-]|\P{ASCII})*$/u.test(label);

/**
 * The host as typed is the host the URL parser reads (weather, decision 30; events, decision 27).
 * The parser silently drops extra slashes, empty credentials (`https://@host`), invisible
 * characters (soft hyphen, zero-width space), folds full-width letters, decodes `%` and reads
 * `0x7f.1` as `127.0.0.1`. ASCII labels must match exactly and hold only letters, digits and
 * hyphens; a label with umlauts must become an `xn--` label and must not change under NFKC, so
 * `münchen.de` stays allowed and look-alikes such as a full-width `ｍ` are refused (events,
 * decision 41). Only the host counts: a port, also a redundant `:443`, is harmless and stays as
 * typed (events, decision 37).
 */
export const hasExactHost = (value: string) => {
  const authority = value.slice('https://'.length).split(/[/?#]/u, 1)[0] ?? '';
  if (!authority || /[@%]/u.test(authority) || /\p{Cf}/u.test(authority)) return false;
  let hostname: string;
  try {
    hostname = new URL(value).hostname;
  } catch {
    return false;
  }
  const typed = authority
    .replace(/:[^:\]]*$/u, '')
    .toLowerCase()
    .split('.');
  const parsed = hostname.split('.');
  return (
    typed.length === parsed.length &&
    typed.every((label, index) =>
      asciiLabel.test(label)
        ? hostnameLabel.test(label) && label === parsed[index]
        : unicodeLabel(label) && parsed[index]?.startsWith('xn--')
    )
  );
};

// The text is stored as typed, but checked through the URL parser, which drops tabs and line
// breaks, encodes spaces, turns backslashes into slashes and accepts `https:host`. Such input is
// refused, so the stored address is the one that was checked (weather, decision 30).
export const httpsUrl = z
  .string()
  .trim()
  .max(2048)
  .regex(/^https:\/\//i)
  // eslint-disable-next-line no-control-regex
  .refine((value) => !/[\s\u0000-\u001f\u007f\\]/u.test(value))
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password;
    } catch {
      return false;
    }
  })
  .refine(hasExactHost);
