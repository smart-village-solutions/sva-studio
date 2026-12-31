import type {
  AppConfigurationFieldError,
  AppConfigurationFields,
  AppConfigurationSave,
} from '../app-configuration.js';
import type { AppConfigurationWritableField } from '../app-configuration-register.js';
import type { AppConfigurationDerive } from './app-configuration-projection.js';

/** Changes that remain after the conflict decisions, typed per field. */
export type Effective = AppConfigurationSave['changes'];
export type RuleContext = {
  /** Raw text of the current file. */
  raw: string;
  /** Its projection. */
  current: AppConfigurationFields;
  input: AppConfigurationSave;
};
export type Rule = (effective: Effective, context: RuleContext) => AppConfigurationFieldError[];

/**
 * Behaviour of one module plugin in the shared reconciliation (a strategy per plugin). Only the
 * modules whose fields a request changes take part.
 */
export type ModuleRules = {
  /**
   * Fields that are read-only together: while one of them is unreadable, a change to any of them
   * answers `unsupported` (events, decision 21).
   */
  lockedTogether?: readonly (readonly AppConfigurationWritableField[])[];
  /** Changes that follow from others, applied after the conflict decisions. */
  expand?: (effective: Effective, context: RuleContext) => Effective;
  /** Combination rules on the merged result; an error answers `invalid` without a write. */
  rules?: readonly Rule[];
  /**
   * Containers to remove once a removal inside them leaves only keys the app treats as absent.
   * Checked only after this reconciliation removed a key below `path`.
   */
  pruneOnRemove?: readonly {
    path: readonly string[];
    isEmptyKey: (key: string, value: unknown) => boolean;
  }[];
  /** Derived read fields of the plugin (contract, decision 1). */
  derive?: AppConfigurationDerive;
  /** External check right before the write; `false` answers `rejected` / `checkFailed`. */
  verify?: (before: string, after: string) => Promise<boolean>;
};
