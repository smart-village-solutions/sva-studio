import { z } from 'zod';

import { htmlTextProjection, paragraphsOf } from './app-configuration-html-text.js';
import { newsSectionEditSchema, newsSectionSchema } from './app-configuration-news.js';

/**
 * Field kinds and building blocks of the field register (OpenSpec
 * `add-app-configuration-module-contract`, ADR-073). Module register files combine them into
 * entries; `app-configuration-register.ts` derives the schemas.
 */

const missing = z.object({ state: z.literal('missing') }).strict();
const unsupported = z.object({ state: z.literal('unsupported') }).strict();
const unavailableField = z.discriminatedUnion('state', [
  missing,
  z.object({ state: z.literal('null') }).strict(),
  unsupported,
]);
const valueField = <T extends z.ZodType>(value: T) =>
  z.union([unavailableField, z.object({ state: z.literal('value'), value }).strict()]);

/** A secret is projected without its value: the browser only learns whether it is set. */
const secretField = z.union([missing, unsupported, z.object({ state: z.literal('set') }).strict()]);

/** HTML text is shown as plain text; `html` marks stock that is more than paragraphs. */
const htmlTextField = z.union([
  unavailableField,
  z.object({ state: z.literal('value'), value: z.string(), html: z.boolean() }).strict(),
]);

/** A change sets a value of the field's kind or removes the key; `null` is never a change. */
const plainChange = <T extends z.ZodType>(value: T) =>
  z.union([z.object({ set: value }).strict(), z.object({ remove: z.literal(true) }).strict()]);
/** HTML stock is only overwritten or removed with `replaceHtml` (events, decision 5). */
const htmlTextChange = z.union([
  z.object({ set: z.string(), replaceHtml: z.literal(true).optional() }).strict(),
  z.object({ remove: z.literal(true), replaceHtml: z.literal(true).optional() }).strict(),
]);

/**
 * One service tile of a tile list (vouchers, design „Verträge und Abgleich“): its index in the
 * loaded file (`origin`), its identity (vouchers, decision 3), the read-only details and one state
 * per editable key. The keys and their rules live in `app-configuration-service-tiles.ts`.
 */
const serviceTile = z
  .object({
    origin: z.number().int().min(0),
    identity: z.string(),
    /** Hash of the whole stored tile, unknown keys included: tells tiles of equal identity apart. */
    fingerprint: z.string(),
    editable: z.boolean(),
    target: z.object({ routeName: z.string().nullable(), query: z.string().nullable() }).strict(),
    categoryId: z.union([z.string(), z.number()]).nullable(),
    categoryCount: z.number().int().min(0),
    hasIcon: z.boolean(),
    tile: valueField(z.string()),
    accessibilityLabel: valueField(z.string()),
    title: valueField(z.string()),
    headerImage: valueField(z.string()),
    showFilter: valueField(z.boolean()),
    limit: valueField(z.number()),
    order: valueField(z.string()),
  })
  .strict();
/** Changed keys of one tile, addressed by its `origin`; only edited keys are sent. */
const serviceTileEdit = z
  .object({
    origin: z.number().int().min(0).max(9999),
    changes: z
      .object({
        tile: plainChange(z.string()).optional(),
        accessibilityLabel: plainChange(z.string()).optional(),
        title: plainChange(z.string()).optional(),
        headerImage: plainChange(z.string()).optional(),
        showFilter: plainChange(z.boolean()).optional(),
        limit: plainChange(z.number()).optional(),
        order: plainChange(z.string()).optional(),
      })
      .strict(),
  })
  .strict();

/**
 * Field kinds as strategies: read schema, value type, change schema (`undefined` = projection
 * only) and, where it differs from the typed value, the projection of what is written.
 * - `boolean`, `number`, `text`: plain values; `null` in the file is its own state unless the entry
 *   says `nullAsMissing`.
 * - `url`: text where `""` and `null` count as missing.
 * - `secret`: only `missing`, `unsupported` or `set`, never the value.
 * - `choice`: one of the entry's `options`; any other stored value is `unsupported`.
 * - `htmlText`: plain text written as escaped paragraphs (events, decision 5).
 * - `readonlyList`: shown, never changed (events, decision 6).
 * - `serviceTiles`: a list of service tiles with a fixed structure, reconciled per tile and key
 *   (vouchers, decision 3; contract, decision 8); see `server/app-configuration-service-tiles.ts`.
 * - `newsSections`: a list that grows, shrinks and is reordered as a whole (news, decision 4); see
 *   `server/app-configuration-news-sections.ts`.
 * A projector per kind lives in `server/app-configuration-projection.ts`.
 */
export const kinds = {
  boolean: { read: valueField(z.boolean()), value: z.boolean(), change: plainChange(z.boolean()) },
  number: { read: valueField(z.number()), value: z.number(), change: plainChange(z.number()) },
  text: { read: valueField(z.string()), value: z.string(), change: plainChange(z.string()) },
  url: { read: valueField(z.string()), value: z.string(), change: plainChange(z.string()) },
  secret: { read: secretField, value: z.string(), change: plainChange(z.string()) },
  choice: { read: valueField(z.string()), value: z.string(), change: plainChange(z.string()) },
  htmlText: {
    read: htmlTextField,
    value: z.string(),
    change: htmlTextChange,
    written: (value: string) => htmlTextProjection(paragraphsOf(value)),
  },
  readonlyList: { read: valueField(z.array(z.string())), value: z.never(), change: undefined },
  serviceTiles: {
    read: valueField(z.array(serviceTile)),
    value: z.never(),
    change: z.object({ tiles: z.array(serviceTileEdit).min(1).max(200) }).strict(),
  },
  newsSections: {
    read: valueField(z.array(newsSectionSchema)),
    value: z.never(),
    // Size and texts are checked against the loaded list and answered with `invalid`.
    change: plainChange(z.array(newsSectionEditSchema).max(1000)),
  },
} as const;
export type ServiceTileProjection = z.infer<typeof serviceTile>;
export type ServiceTileEdit = z.infer<typeof serviceTileEdit>;
export type AppConfigurationFieldKind = keyof typeof kinds;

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
// The app sends the key as raw Authorization header: visible ASCII only, spaces only inside
// (weather, decision 28).
export const secretValue = z
  .string()
  .min(1)
  .max(1024)
  .regex(/^[\x21-\x7E](?:[\x20-\x7E]*[\x21-\x7E])?$/);
/** Text stored trimmed, with at least one character. */
export const trimmedText = (max: number) => z.string().trim().min(1).max(max);
/** A whole number within the bounds. */
export const countBetween = (min: number, max: number) => z.number().int().min(min).max(max);
/** Plain text of at most 1000 characters with at least one non-blank line (events, decision 5). */
export const formIntroText = z
  .string()
  .max(1000)
  .refine((value) => value.trim() !== '');
/** A `choice` field: its options are stated once and give the save rule. */
export const choiceOf = <const O extends readonly [string, ...string[]]>(options: O) => ({
  kind: 'choice' as const,
  options,
  save: z.enum(options),
});

export type Entry<K extends AppConfigurationFieldKind> = {
  document: string;
  path: readonly string[];
  kind: K;
  plugin: string;
  readAction: string;
  updateAction: string;
  /** First app version that evaluates the field; absent = all versions. */
  minAppVersion?: string;
  /** Rules for a changed value beyond its type (bounds, formats). */
  save: z.ZodType<z.infer<(typeof kinds)[K]['value']>>;
  /** Whether `{ remove: true }` may delete the key. Switches cannot be reset. */
  removable: boolean;
  /** Allowed stored values of a `choice`; set through `choiceOf`. */
  options?: readonly string[];
  /** `null` in the file behaves like a missing key in the app (module spec, column "null"). */
  nullAsMissing?: true;
  /** Fields decided together in a conflict (contract, decision 10); `<plugin>.<name>`. */
  group?: string;
};
export const entry = <K extends AppConfigurationFieldKind>(value: Entry<K>) => value;

/** Owner of a module field: plugin `<id>` with `<id>.appConfiguration.read` / `.update`. */
export const moduleOwner = <const P extends string>(plugin: P) =>
  ({
    plugin,
    readAction: `${plugin}.appConfiguration.read`,
    updateAction: `${plugin}.appConfiguration.update`,
  }) as const;
