import type { z } from 'zod';
import type { AppConfigurationChange, AppConfigurationFields } from '@sva/sva-mainserver';
import { text } from './-module-page';
import { integerDraft } from './-module-validation';

/** Change helpers of the module drafts: how a field's draft becomes a change, or none. */

export type Text = string | null | undefined;

/** Loaded draft of a text or number field: `null` for a `null` in the file, `undefined` without a value. */
export const loadedText = (stored: AppConfigurationFields[keyof AppConfigurationFields]): Text => {
  if (stored?.state === 'null') return null;
  return stored?.state === 'value' ? String(stored.value) : undefined;
};

/** Text without visible characters counts as emptied. */
export const blankAsEmpty = (value: string | undefined) =>
  value?.trim() === '' ? undefined : value;

/** Stored text and draft are the same text; with `trim`, surrounding spaces do not count. */
export const sameText = (draft: Text, initial: Text, trim: boolean) =>
  draft === initial ||
  (trim &&
    typeof draft === 'string' &&
    typeof initial === 'string' &&
    draft.trim() === initial.trim());

/**
 * A text change: emptied = removal, unchanged = nothing; `trim` where the save rule trims. Stock
 * with surrounding spaces stays as stored until the text itself changes (events, decision 38).
 */
export const textChange = (
  draft: Text,
  initial: Text,
  trim: boolean
): AppConfigurationChange | undefined => {
  if (sameText(draft, initial, trim)) return undefined;
  const next = typeof draft === 'string' && trim ? draft.trim() : draft;
  if (next === undefined || next === '')
    return initial === undefined ? undefined : { remove: true };
  return next === null ? undefined : { set: next };
};

/** A switch back in its loaded position („aus“ without a value) is no change (events, decision 40). */
export const switchChange = (draft: boolean | undefined, initial: boolean | undefined) =>
  draft === undefined || draft === (initial ?? false) ? undefined : { set: draft };

/** Message for a typed number outside its rule; the loaded one is never checked (events, decision 14). */
export const numberError = (draft: Text, initial: Text, rule: z.ZodType<number>) => {
  if (typeof draft !== 'string' || draft === initial) return undefined;
  const { error } = integerDraft(draft, rule);
  return (
    error &&
    text('common.fieldError.numberRange', { min: error.min ?? '', max: error.max ?? '' })
  );
};

/** A number change; one outside its rule sends nothing. */
export const numberChange = (draft: Text, initial: Text, rule: z.ZodType<number>) => {
  if (typeof draft !== 'string' || draft === initial) return textChange(draft, initial, false);
  const parsed = integerDraft(draft, rule);
  return parsed.value === undefined || draft.trim() === initial ? undefined : { set: parsed.value };
};
