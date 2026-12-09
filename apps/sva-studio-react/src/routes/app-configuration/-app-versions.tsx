import React from 'react';
import { useRouterState } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { resolveAppVersionRanges } from '@sva/sva-mainserver/app-configuration';
import type { AppConfigurationRecord, AppVersionRange } from '@sva/sva-mainserver';
import { readAppConfiguration } from '../../lib/app-configuration-sync-api';
import { useAuth } from '../../providers/auth-provider';
import { useOrganizationContext } from '../../hooks/use-organization-context';

export const appModulesPath = '/app-configuration/modules';

type Records =
  { status: 'loading' | 'error' } | { status: 'ready'; records: AppConfigurationRecord[] };
type Selection = { readonly [name: string]: string | undefined };
type Context = {
  records: Records;
  selection: Selection;
  unlocked: { name: string; id: string } | undefined;
  select: (name: string, id: string) => void;
  unlock: (name: string, id: string) => void;
};

const AppVersionContext = React.createContext<Context | undefined>(undefined);

/** Selection and unlock state per configuration file. Kept only in memory, never in the URL. */
function AppVersionProvider({ children }: { children: React.ReactNode }) {
  const read = useServerFn(readAppConfiguration);
  const [records, setRecords] = React.useState<Records>({ status: 'loading' });
  const [selection, setSelection] = React.useState<Selection>({});
  const [unlocked, setUnlocked] = React.useState<Context['unlocked']>();
  React.useEffect(() => {
    let active = true;
    read({ data: {} })
      .then((result) => {
        if (!active) return;
        setRecords(
          result.ok && Array.isArray(result.data)
            ? { status: 'ready', records: result.data }
            : { status: 'error' }
        );
      })
      .catch(() => active && setRecords({ status: 'error' }));
    return () => {
      active = false;
    };
  }, [read]);
  const value = React.useMemo<Context>(
    () => ({
      records,
      selection,
      unlocked,
      select: (name, id) => {
        setSelection((previous) => ({ ...previous, [name]: id }));
        setUnlocked(undefined);
      },
      unlock: (name, id) => setUnlocked({ name, id }),
    }),
    [records, selection, unlocked]
  );
  return <AppVersionContext.Provider value={value}>{children}</AppVersionContext.Provider>;
}

/**
 * Provides the version state to App › Module and its detail pages. Leaving the area, reloading or
 * switching user, instance or organization starts again at the newest variant.
 */
export function AppModulesArea({ children }: { children: React.ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const auth = useAuth();
  const organization = useOrganizationContext();
  if (pathname !== appModulesPath && !pathname.startsWith(`${appModulesPath}/`)) return children;
  const identity = JSON.stringify([
    auth.user?.id,
    auth.user?.instanceId,
    organization.context?.activeOrganizationId,
  ]);
  return <AppVersionProvider key={identity}>{children}</AppVersionProvider>;
}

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
