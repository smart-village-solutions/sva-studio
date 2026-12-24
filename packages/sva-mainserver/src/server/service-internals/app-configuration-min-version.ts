import type { AppConfigurationRecord } from '../../app-configuration.js';
import { minAppVersionEffect, resolveAppVersionRanges } from '../../app-version-ranges.js';

/**
 * A change to a field that the selected variant's apps do not evaluate yet is rejected (module
 * contract, decision 7). Unreadable version numbers make every range unknown, so they reject too.
 * The check runs for the changes before the comparison and for the fields it restores as loaded
 * after it (decision 24); the variants are read at most once.
 */
export const minAppVersionCheck = (
  list: () => Promise<readonly AppConfigurationRecord[]>,
  entry: AppConfigurationRecord
) => {
  let records: ReturnType<typeof list> | undefined;
  return async (minimums: readonly string[]) => {
    if (!minimums.length) return false;
    const ranges = resolveAppVersionRanges(await (records ??= list()), entry.name);
    const range = ranges.status === 'ok' && ranges.ranges.find(({ id }) => id === entry.id);
    return !range || minimums.some((minimum) => minAppVersionEffect(range, minimum) === 'none');
  };
};
