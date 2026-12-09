import { z } from 'zod';

/**
 * Field register of the shared app configuration (OpenSpec `add-app-configuration-module-contract`,
 * ADR-073). Every editable field has exactly one entry naming its document, JSON path, kind,
 * owning plugin with read and update action, and the first app version that evaluates it.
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

// The text is stored as typed, but checked through the URL parser, which drops tabs and line
// breaks, encodes spaces, turns backslashes into slashes and accepts `https:host`. Such input is
// refused, so the stored address is the one that was checked (weather, decision 30).
const httpsUrl = z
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
const secretValue = z
  .string()
  .min(1)
  .max(1024)
  .regex(/^[\x21-\x7E](?:[\x20-\x7E]*[\x21-\x7E])?$/);

/**
 * How a field is projected and written:
 * - `boolean`, `number`, `text`: plain values; `null` in the file is its own state.
 * - `url`: text where `""` and `null` count as missing.
 * - `secret`: only `missing`, `unsupported` or `set`, never the value.
 */
const kinds = {
  boolean: { read: valueField(z.boolean()), value: z.boolean() },
  number: { read: valueField(z.number()), value: z.number() },
  text: { read: valueField(z.string()), value: z.string() },
  url: { read: valueField(z.string()), value: z.string() },
  secret: { read: secretField, value: z.string() },
} as const;
export type AppConfigurationFieldKind = keyof typeof kinds;

const owners = {
  workspace: {
    plugin: 'application-workspace',
    readAction: 'application-workspace.settings.read',
    updateAction: 'application-workspace.settings.update',
  },
  weather: {
    plugin: 'weather',
    readAction: 'weather.appConfiguration.read',
    updateAction: 'weather.appConfiguration.update',
  },
} as const;

type Entry<K extends AppConfigurationFieldKind> = {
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
const entry = <K extends AppConfigurationFieldKind>(value: Entry<K>) => value;

export const appConfigurationRegister = {
  alternativeLocation: entry({
    document: 'globalSettings',
    path: ['settings', 'locationService', 'showAlternativeLocationButton'],
    kind: 'boolean',
    ...owners.workspace,
    save: z.boolean(),
    removable: true,
  }),
  tileTitleLines: entry({
    document: 'globalSettings',
    path: ['appDesignSystem', 'serviceTiles', 'numberOfLines'],
    kind: 'number',
    ...owners.workspace,
    save: z.number().int().positive(),
    removable: true,
  }),
  weatherAlerts: entry({
    document: 'globalSettings',
    path: ['settings', 'weather', 'showAlerts'],
    kind: 'boolean',
    ...owners.weather,
    minAppVersion: '4.0.2',
    save: z.boolean(),
    removable: false,
  }),
  waterTemperatureUrl: entry({
    document: 'globalSettings',
    path: ['settings', 'waterTemperature', 'serverUrl'],
    kind: 'url',
    ...owners.weather,
    minAppVersion: '3.0.0',
    save: httpsUrl,
    removable: true,
  }),
  waterTemperatureSecret: entry({
    document: 'globalSettings',
    path: ['settings', 'waterTemperature', 'authSecret'],
    kind: 'secret',
    ...owners.weather,
    minAppVersion: '3.0.0',
    save: secretValue,
    removable: true,
  }),
} as const;

export type AppConfigurationField = keyof typeof appConfigurationRegister;
export const appConfigurationFields = Object.keys(
  appConfigurationRegister
) as AppConfigurationField[];

type KindOf<F extends AppConfigurationField> = (typeof appConfigurationRegister)[F]['kind'];
export type AppConfigurationFieldValue<F extends AppConfigurationField> = z.infer<
  (typeof kinds)[KindOf<F>]['value']
>;

const mapFields = <T>(map: (field: AppConfigurationField) => T) =>
  Object.fromEntries(appConfigurationFields.map((field) => [field, map(field)])) as {
    [F in AppConfigurationField]: T;
  };

export const appConfigurationReadShape = mapFields(
  (field) => kinds[appConfigurationRegister[field].kind].read
) as { [F in AppConfigurationField]: (typeof kinds)[KindOf<F>]['read'] };

type ChangeSchema<T extends z.ZodType> = z.ZodUnion<
  [z.ZodObject<{ set: T }, z.core.$strict>, z.ZodObject<{ remove: z.ZodLiteral<true> }, z.core.$strict>]
>;
const changeOf = <T extends z.ZodType>(value: T): ChangeSchema<T> =>
  z.union([z.object({ set: value }).strict(), z.object({ remove: z.literal(true) }).strict()]);
/** A change sets a value of the field's type or removes the key; `null` is never a change. */
export const appConfigurationChangeShape = mapFields((field) =>
  changeOf(kinds[appConfigurationRegister[field].kind].value).optional()
) as {
  [F in AppConfigurationField]: z.ZodOptional<ChangeSchema<(typeof kinds)[KindOf<F>]['value']>>;
};

/** Document types that have at least one registered field. */
export const appConfigurationDocuments = [
  ...new Set(appConfigurationFields.map((field) => appConfigurationRegister[field].document)),
];

export const appConfigurationFieldsOf = (document: string) =>
  appConfigurationFields.filter((field) => appConfigurationRegister[field].document === document);

/**
 * Registered document type of a file name. The Mainserver treats names case-insensitively and its
 * GraphQL write lowercases them, so `globalsettings` is the same file as `globalSettings`.
 */
export const appConfigurationDocumentOf = (name: string): string | undefined =>
  appConfigurationDocuments.find((document) => document.toLowerCase() === name.toLowerCase());
