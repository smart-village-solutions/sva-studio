import type { z } from 'zod';

import { kinds } from './app-configuration-kinds.js';
import { eventsDerivedFields, eventsFields } from './app-configuration-register-events.js';
import { generalFields } from './app-configuration-register-general.js';
import { newsDerivedFields, newsFields } from './app-configuration-register-news.js';
import { placesFields } from './app-configuration-register-places.js';
import { vouchersFields } from './app-configuration-register-vouchers.js';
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
  ...generalFields,
  ...weatherFields,
  ...placesFields,
  ...eventsFields,
  ...vouchersFields,
  ...newsFields,
} as const;

export type AppConfigurationField = keyof typeof appConfigurationRegister;
export const appConfigurationFields = Object.keys(
  appConfigurationRegister
) as AppConfigurationField[];

export type AppConfigurationKindOf<F extends AppConfigurationField> = (typeof appConfigurationRegister)[F]['kind'];
type ChangeOf<F extends AppConfigurationField> = (typeof kinds)[AppConfigurationKindOf<F>]['change'];
export type AppConfigurationFieldValue<F extends AppConfigurationField> = z.infer<
  (typeof kinds)[AppConfigurationKindOf<F>]['value']
>;

/** Fields that a request may change or decide in a conflict; the others are only projected. */
export type AppConfigurationWritableField = {
  [F in AppConfigurationField]: ChangeOf<F> extends undefined ? never : F;
}[AppConfigurationField];
export const appConfigurationWritableFields = appConfigurationFields.filter(
  (field) => kinds[appConfigurationRegister[field].kind].change !== undefined
) as AppConfigurationWritableField[];

const mapFields = <F extends AppConfigurationField, T>(
  fields: readonly F[],
  map: (field: F) => T
) => Object.fromEntries(fields.map((field) => [field, map(field)]));

export const appConfigurationReadShape = mapFields(
  appConfigurationFields,
  (field) => kinds[appConfigurationRegister[field].kind].read
) as { [F in AppConfigurationField]: (typeof kinds)[AppConfigurationKindOf<F>]['read'] };

export const appConfigurationChangeShape = mapFields(appConfigurationWritableFields, (field) =>
  kinds[appConfigurationRegister[field].kind].change?.optional()
) as { [F in AppConfigurationWritableField]: z.ZodOptional<NonNullable<ChangeOf<F>>> };

/** Group of a field whose conflicts are decided together (contract, decision 10). */
export const appConfigurationGroupOf = (field: string): string | undefined =>
  (appConfigurationRegister[field as AppConfigurationField] as { group?: string } | undefined)
    ?.group;
export const appConfigurationGroupMembers = (group: string) =>
  appConfigurationFields.filter((field) => appConfigurationGroupOf(field) === group);

/**
 * Derived read fields (contract, decision 1): computed from the raw text, shown with the right to
 * read any field of the same plugin, never part of a request.
 */
export const appConfigurationDerivedFields = {
  ...eventsDerivedFields,
  ...newsDerivedFields,
} as const;
export type AppConfigurationDerivedField = keyof typeof appConfigurationDerivedFields;

type Projection = { state: string; value?: unknown; html?: boolean };
type Change = { set: unknown } | { remove: true };

/** The projection a change leads to, in the form that is written (HTML text as paragraphs). */
export const appConfigurationTarget = (field: AppConfigurationField, change: Change): Projection => {
  if ('remove' in change) return { state: 'missing' };
  const { kind } = appConfigurationRegister[field];
  if (kind === 'secret') return { state: 'set' };
  const strategy = kinds[kind] as { written?: (value: string) => object };
  return strategy.written
    ? { state: 'value', ...strategy.written(String(change.set)) }
    : { state: 'value', value: change.set };
};

/**
 * Whether a field already holds what a change leads to. An object switch compares only on or off:
 * its projection also names unknown content and the stored object (contract, decision 12).
 */
export const appConfigurationReaches = (
  field: AppConfigurationField,
  projection: unknown,
  change: Change
): boolean => {
  if (appConfigurationRegister[field].kind !== 'objectSwitch')
    return sameProjection(projection, appConfigurationTarget(field, change));
  const stored = projection as Projection | undefined;
  return 'set' in change && stored?.state === 'value' && stored.value === change.set;
};

const equal = (left: unknown, right: unknown): boolean => {
  if (left === right) return true;
  if (typeof left !== 'object' || typeof right !== 'object' || !left || !right) return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every(
      (key) =>
        key in right &&
        equal((left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key])
    )
  );
};
/** Deep equality of two projections, like `isDeepStrictEqual` but usable in the browser. */
export const sameProjection = (left: unknown, right: unknown) => equal(left, right);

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
