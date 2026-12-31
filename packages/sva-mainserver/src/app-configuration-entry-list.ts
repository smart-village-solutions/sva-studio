/**
 * Lists whose entries can be added, removed and reordered (contract, decision 8): news sections,
 * intro slides. Each entry names its index in the loaded list (`origin`), a new one `null`; only
 * the keys of the table below are edited, everything else in an entry stays as stored. Used by the
 * server and the page alike.
 */

export type EntryKey = {
  /** Name of the key in the stored entry. */
  path: string;
  required: boolean;
  /** First app version that evaluates the key (contract, decision 1). */
  minAppVersion?: string;
  /** Values the app evaluates only from a later version (contract, decision 1: per value). */
  valueMinAppVersions?: Readonly<Record<string, string>>;
  /** The value is written as typed: no trimming (an ID, a choice). */
  untrimmed?: true;
};
export type EntryError<K extends string> = {
  index: number;
  key: K;
  code: 'invalidValue' | 'missingRequired';
};
type Edit = { origin: number | null };

const sameValue = (left: unknown, right: unknown) =>
  left === right ||
  (Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((value, position) => value === right[position]));

export const defineEntryList = <K extends string, E extends Edit & Partial<Record<K, unknown>>>(
  keys: Record<K, EntryKey>,
  rules: {
    /** Rules for one new or changed entry beyond the required keys; stock is never checked. */
    checkEntry?: (entry: E, changed: readonly K[]) => { key: K; code: 'invalidValue' }[];
    isSizeAllowed: (count: number, loadedCount: number) => boolean;
  }
) => {
  const keyNames = Object.keys(keys) as K[];
  type Values = Partial<Record<K, unknown>>;

  /** The value that is written: texts trimmed; an empty text or list means no key. */
  const writtenValue = (entry: Values, key: K) => {
    const value = entry[key];
    const trimmed = typeof value === 'string' && !keys[key].untrimmed ? value.trim() : value;
    return trimmed === '' || (Array.isArray(trimmed) && !trimmed.length) ? undefined : trimmed;
  };

  /**
   * Keys that differ from the loaded entry; for a new one every key with a value. A value exactly
   * as stored is no change, nor is an emptied key that was stored empty.
   */
  const changedKeys = (entry: Values, loaded: Values | undefined) =>
    keyNames.filter((key) => {
      const target = writtenValue(entry, key);
      if (!loaded) return target !== undefined;
      return (
        !sameValue(entry[key], loaded[key]) &&
        !sameValue(target, loaded[key]) &&
        !(target === undefined && writtenValue(loaded, key) === undefined)
      );
    });

  const loadedOf = <L>(entry: Edit, loaded: readonly L[]) =>
    entry.origin === null ? undefined : loaded[entry.origin];

  /** Whether nothing was added, removed, moved or changed. */
  const isUnchanged = (entries: readonly E[], loaded: readonly Values[]) =>
    entries.length === loaded.length &&
    entries.every(
      (entry, position) => entry.origin === position && !changedKeys(entry, loaded[position]).length
    );

  /** Required keys and the entry rules, only for new and changed entries. */
  const check = (entries: readonly E[], loaded: readonly Values[]): EntryError<K>[] =>
    entries.flatMap((entry, index) => {
      const stored = loadedOf(entry, loaded);
      const changed = changedKeys(entry, stored);
      if (stored && !changed.length) return [];
      const missing = keyNames
        .filter((key) => keys[key].required && writtenValue(entry, key) === undefined)
        .map((key) => ({ index, key, code: 'missingRequired' as const }));
      const invalid = (rules.checkEntry?.(entry, changed) ?? [])
        .filter(({ key }) => !missing.some((error) => error.key === key))
        .map((error) => ({ index, ...error }));
      return [...missing, ...invalid].sort(
        (left, right) => keyNames.indexOf(left.key) - keyNames.indexOf(right.key)
      );
    });

  /**
   * Minimum app versions of the changed keys and of their new values. A removed key has none: an
   * app that does not know it is not affected by its removal (review #2602).
   */
  const minAppVersions = (entry: E, loaded: Values | undefined) =>
    changedKeys(entry, loaded).flatMap((key) => {
      const value = writtenValue(entry, key);
      if (value === undefined) return [];
      const byValue =
        typeof value === 'string' ? keys[key].valueMinAppVersions?.[value] : undefined;
      return [keys[key].minAppVersion, byValue].filter((version) => version !== undefined);
    });

  return {
    keys,
    keyNames,
    writtenValue,
    changedKeys,
    loadedOf,
    isUnchanged,
    check,
    isSizeAllowed: rules.isSizeAllowed,
    minAppVersions,
  } as const;
};
export type EntryList<K extends string, E extends Edit & Partial<Record<K, unknown>>> = ReturnType<
  typeof defineEntryList<K, E>
>;
