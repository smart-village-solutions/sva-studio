import { createHash } from 'node:crypto';

import type {
  AppConfigurationConflict,
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationRejectReason,
  AppConfigurationSave,
} from '../app-configuration.js';
import type { AppConfigurationListField } from '../app-configuration-list-fields.js';

/**
 * List fields in the shared reconciliation (contract, decision 8). A list kind supplies a
 * `ListStrategy`; `reconcileAppConfiguration` asks it next to the plain fields, so one request may
 * change both and gets one answer and one write.
 */

export type ListContext = {
  current: AppConfigurationFields;
  revision: string;
  input: AppConfigurationSave;
};
export type ListOutcome =
  | { status: 'rejected'; reason: AppConfigurationRejectReason }
  | { status: 'unsupported' }
  | {
      status: 'compared';
      conflicts: AppConfigurationConflict[];
      /** A conflict without a valid decision: the editor has to review. */
      undecided: boolean;
      errors: AppConfigurationFieldError[];
      write: (content: string) => string;
    };
export type ListStrategy<F extends AppConfigurationListField> = {
  isChanged: (field: F, input: AppConfigurationSave) => boolean;
  /** Minimum app versions of changed keys inside the entries (contract, decisions 1 and 7). */
  minAppVersions?: (field: F, input: AppConfigurationSave) => string[];
  /** Checks new and changed entries; the change comes back as it is written, `undefined` = none. */
  validate: (
    field: F,
    input: AppConfigurationSave
  ) => { errors: AppConfigurationFieldError[]; change: AppConfigurationSave['changes'][F] };
  reconcile: (field: F, context: ListContext) => ListOutcome;
};

/** JSON with sorted object keys, so equal values give the same text. */
export const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
      .join(',')}}`;
  return JSON.stringify(value);
};

/** Hash of a whole stored entry, unknown keys included. */
export const fingerprint = (value: unknown) =>
  createHash('sha256').update(canonical(value)).digest('hex').slice(0, 32);

/** Two entries that name the same loaded entry; new ones (`null`) may repeat. */
export const hasRepeatedOrigin = (origins: readonly (number | null)[]) => {
  const named = origins.filter((origin) => origin !== null);
  return new Set(named).size !== named.length;
};

/** A list as a whole is never kept against the Mainserver (contract, decision 8). */
export const refusesWholeList = (field: AppConfigurationListField, input: AppConfigurationSave) =>
  input.choices?.[field] === 'studio';

/**
 * Conflict of a list that changed since loading: decided only by „Stand im Mainserver übernehmen“
 * for exactly the reviewed revision; my edits are dropped then.
 */
export const wholeListConflict = (
  field: AppConfigurationListField,
  { revision, input }: ListContext
): ListOutcome => ({
  status: 'compared',
  conflicts: [field],
  undecided: input.choices?.[field] !== 'mainserver' || input.reviewedRevision !== revision,
  errors: [],
  write: (content) => content,
});
