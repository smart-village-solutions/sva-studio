import React from 'react';
import { resolveAppVersionRanges } from '@sva/sva-mainserver/app-configuration';
import type { AppConfigurationRecord, AppVersionRange } from '@sva/sva-mainserver';
import { AppVersionContext } from './-app-modules-area';

export { AppModulesArea } from './-app-modules-area';

/** The single newest variant, unless several variants share the newest version. */
const defaultRange = (ranges: AppVersionRange[]) => {
  const [newest, ...tied] = ranges.filter((range) => range.kind === 'newest' || range.kind === 'all');
  return newest && tied.length === 0 && !newest.duplicate ? newest : undefined;
};

export type AppVersionSelection =
  | { status: 'loading' | 'error' | 'missing' }
  | { status: 'invalid'; invalid: AppConfigurationRecord[] }
  | {
      status: 'ready';
      ranges: AppVersionRange[];
      selected: AppVersionRange | undefined;
      newest: AppVersionRange | undefined;
      /** Older variants and duplicates stay read-only until unlocked; duplicates never unlock. */
      editable: boolean;
      select: (id: string) => void;
      selectNewest: () => void;
      unlock: () => void;
    };

export const useAppVersion = (name: string): AppVersionSelection => {
  const context = React.useContext(AppVersionContext);
  if (!context) throw new Error('useAppVersion requires AppModulesArea');
  const { records, selection, unlocked, select, unlock } = context;
  if (records.status !== 'ready') return records;
  const resolved = resolveAppVersionRanges(records.records, name);
  if (resolved.status === 'invalid')
    return {
      status: 'invalid',
      invalid: records.records.filter((record) => resolved.invalid.includes(record.id)),
    };
  const { ranges } = resolved;
  if (ranges.length === 0) return { status: 'missing' };
  const newest = defaultRange(ranges);
  const selected = ranges.find((range) => range.id === selection[name]) ?? newest;
  const isNewest = selected !== undefined && selected === newest;
  return {
    status: 'ready',
    ranges,
    selected,
    newest,
    editable:
      isNewest ||
      (!!selected && !selected.duplicate && unlocked?.name === name && unlocked.id === selected.id),
    select: (id) => select(name, id),
    selectNewest: () => newest && select(name, newest.id),
    unlock: () => selected && !selected.duplicate && unlock(name, selected.id),
  };
};
