import type { AppConfigurationChange } from '@sva/sva-mainserver';

/** Change helpers of the events draft: how a field's draft becomes a change, or none. */

export type Text = string | null | undefined;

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
 * with surrounding spaces stays as stored until the text itself changes (decision 38).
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

/** A switch back in its loaded position („aus“ without a value) is no change (decision 40). */
export const switchChange = (draft: boolean | undefined, initial: boolean | undefined) =>
  draft === undefined || draft === (initial ?? false) ? undefined : { set: draft };
