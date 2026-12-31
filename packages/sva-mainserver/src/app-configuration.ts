import { z } from 'zod';

import type {
  AppConfigurationTileListField,
  AppConfigurationValueField,
} from './app-configuration-list-fields.js';
import {
  appConfigurationChangeShape,
  appConfigurationReadShape,
  appConfigurationWritableFields,
  type AppConfigurationDerivedField,
  type AppConfigurationField,
  type AppConfigurationWritableField,
} from './app-configuration-register.js';
import type { IntroSlideKey } from './app-configuration-intro.js';
import type { NewsSectionKey } from './app-configuration-news.js';
import {
  isAppConfigurationTileList,
  parseServiceTileChoiceKey,
  type ServiceTileKey,
} from './app-configuration-service-tiles.js';

export const appConfigurationIdSchema = z
  .string()
  .regex(/^[1-9][0-9]*$/)
  .max(32);
export const appConfigurationRecordSchema = z.object({
  id: appConfigurationIdSchema,
  name: z.string().min(1),
  version: z.string().nullable(),
  updatedAt: z.string().min(1),
});

/** Projection of the fields the caller may read; every field is optional, unknown names fail. */
export const appConfigurationFieldsSchema = z.object(appConfigurationReadShape).partial().strict();
const choice = z.enum(['studio', 'mainserver']);
const writable = new Set<string>(appConfigurationWritableFields);
/**
 * Address of a conflict decision: a writable field, or one key of one tile of a tile list
 * (`voucherTiles[2].title`, contract decision 8).
 */
const choiceKey = z
  .string()
  .max(64)
  .refine((key) => {
    if (writable.has(key)) return true;
    const item = parseServiceTileChoiceKey(key);
    return !!item && isAppConfigurationTileList(item.field);
  });
const revisionSchema = z.string().min(1).max(256);
/**
 * Shape of a save request. Values are only type-checked here; bounds and formats of changed
 * fields are checked by the register's save rules and answered with `invalid`.
 */
export const appConfigurationSaveSchema = z
  .object({
    id: appConfigurationIdSchema,
    baselineRevision: revisionSchema,
    baseline: appConfigurationFieldsSchema,
    changes: z.object(appConfigurationChangeShape).strict(),
    reviewedRevision: revisionSchema.optional(),
    choices: z.partialRecord(choiceKey, choice).optional(),
  })
  .strict();

export const canCopyAppConfigurationName = (name: string): boolean =>
  /^[a-z0-9_]+(?:-[a-z0-9_]+)*$/.test(name);

// Mainserver compares numeric versions using Gem::Version, which ignores trailing zeroes.
export const normalizeAppConfigurationVersion = (version: string): string | undefined => {
  const value = version.trim();
  if (!/^\d+(?:\.\d+)*$/.test(value)) return undefined;
  const canonical = value
    .split('.')
    .map((part) => part.replace(/^0+(?=\d)/, ''))
    .join('.');
  return canonical.replace(/(?:\.0)+$/, '');
};

const appConfigurationVariantVersionSchema = z
  .string()
  .trim()
  .max(64)
  .refine((value) => {
    const normalized = normalizeAppConfigurationVersion(value);
    return normalized !== undefined && normalized !== '0';
  })
  .nullable();

const selection = { id: appConfigurationIdSchema, revision: revisionSchema };
export const appConfigurationVariantCommandSchema = z.discriminatedUnion('operation', [
  z
    .object({
      ...selection,
      operation: z.literal('create'),
      version: appConfigurationVariantVersionSchema,
    })
    .strict(),
  z.object({ ...selection, operation: z.literal('delete') }).strict(),
]);

export type AppConfigurationVariantCommand = z.infer<typeof appConfigurationVariantCommandSchema>;
export type AppConfigurationVariantResult =
  | { status: 'created'; document: AppConfigurationDocument }
  | { status: 'rejected'; reason: 'foreignDocument' }
  | { status: 'deleted' | 'exists' | 'stale' | 'missing' | 'unsupported' | 'unconfirmed' };

export type AppConfigurationRecord = z.infer<typeof appConfigurationRecordSchema>;
export type AppConfigurationFields = z.infer<typeof appConfigurationFieldsSchema>;
export type AppConfigurationSave = z.infer<typeof appConfigurationSaveSchema>;
/** Change of a field with a single value: set it or remove its key. */
export type AppConfigurationChange = NonNullable<
  AppConfigurationSave['changes'][AppConfigurationValueField]
>;
/** Change of a tile list: the edited keys per tile. */
export type AppConfigurationTileListChange = NonNullable<
  AppConfigurationSave['changes'][AppConfigurationTileListField]
>;
/** A conflict to decide: a field, a tile list as a whole or one key of one tile. */
export type AppConfigurationConflict =
  | AppConfigurationWritableField
  | `${AppConfigurationTileListField}[${number}].${ServiceTileKey}`;
export type AppConfigurationDocument = AppConfigurationRecord & {
  revision: string;
  canCopy: boolean;
  /** `null` when the file is not readable as configuration (wrong root, duplicate root key). */
  fields: AppConfigurationFields | null;
  /** Derived read fields (contract, decision 1); only those of plugins the caller may read. */
  derived?: Partial<Record<AppConfigurationDerivedField, boolean>>;
};

/** Reasons for `rejected`: errors that do not concern a value the editor entered. */
export type AppConfigurationRejectReason =
  | 'forbiddenField'
  | 'foreignDocument'
  | 'pluginInactive'
  | 'belowMinAppVersion'
  | 'checkFailed'
  | 'groupChoiceMismatch'
  | 'listConflict'
  | 'invalidOrigin'
  | 'tileNotEditable'
  | 'documentRangeMismatch';
export type AppConfigurationFieldError = {
  field: AppConfigurationField;
  /** `invalidValue` for a changed value outside the field's rules, else a combination rule. */
  code:
    | 'invalidValue'
    | 'addressNeedsNewSecret'
    | 'addressChanged'
    | 'secretUnreadable'
    | 'missingRequired'
    | 'buttonNeedsUrl'
    | 'htmlReplaceRequired'
    | 'requiresEnabled'
    | 'switchOffUnknownContent'
    | 'switchOffWithValues';
  /**
   * The entry and key of a list the error concerns: a service tile by its `origin`, a news section
   * by its place in the request (a new one has no origin).
   */
  item?:
    | { origin: number; key: ServiceTileKey }
    | { index: number; key: NewsSectionKey | IntroSlideKey };
};
export type AppConfigurationSyncResult =
  | { status: 'saved'; document: AppConfigurationDocument }
  | {
      status: 'review';
      document: AppConfigurationDocument;
      conflicts: AppConfigurationConflict[];
    }
  | { status: 'rejected'; reason: AppConfigurationRejectReason }
  | { status: 'invalid'; errors: AppConfigurationFieldError[] }
  | { status: 'unsupported' | 'unconfirmed' | 'missing' };
