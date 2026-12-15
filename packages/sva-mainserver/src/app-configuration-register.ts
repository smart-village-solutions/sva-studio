import { z } from 'zod';

import { kinds } from './app-configuration-kinds.js';
import { placesFields } from './app-configuration-register-places.js';
import { weatherFields } from './app-configuration-register-weather.js';
import { workspaceFields } from './app-configuration-register-workspace.js';

export type { AppConfigurationFieldKind } from './app-configuration-kinds.js';

/**
 * Field register of the shared app configuration (OpenSpec `add-app-configuration-module-contract`,
 * ADR-073). Every editable field has exactly one entry naming its document, JSON path, kind,
 * owning plugin with read and update action, and the first app version that evaluates it. Each
 * module keeps its entries in its own file; a new module adds its file here.
 */
export const appConfigurationRegister = {
  ...workspaceFields,
  ...weatherFields,
  ...placesFields,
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
