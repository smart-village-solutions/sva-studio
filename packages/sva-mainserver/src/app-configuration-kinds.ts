import { z } from 'zod';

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

/**
 * How a field is projected and written:
 * - `boolean`, `number`, `text`: plain values; `null` in the file is its own state.
 * - `url`: text where `""` and `null` count as missing.
 * - `secret`: only `missing`, `unsupported` or `set`, never the value.
 */
export const kinds = {
  boolean: { read: valueField(z.boolean()), value: z.boolean() },
  number: { read: valueField(z.number()), value: z.number() },
  text: { read: valueField(z.string()), value: z.string() },
  url: { read: valueField(z.string()), value: z.string() },
  secret: { read: secretField, value: z.string() },
} as const;
export type AppConfigurationFieldKind = keyof typeof kinds;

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
  });
// The app sends the key as raw Authorization header: visible ASCII only, spaces only inside
// (weather, decision 28).
export const secretValue = z
  .string()
  .min(1)
  .max(1024)
  .regex(/^[\x21-\x7E](?:[\x20-\x7E]*[\x21-\x7E])?$/);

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
};
export const entry = <K extends AppConfigurationFieldKind>(value: Entry<K>) => value;

/** Owner of a module field: plugin `<id>` with `<id>.appConfiguration.read` / `.update`. */
export const moduleOwner = <const P extends string>(plugin: P) =>
  ({
    plugin,
    readAction: `${plugin}.appConfiguration.read`,
    updateAction: `${plugin}.appConfiguration.update`,
  }) as const;
