import React from 'react';
import { useRouterState } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import type { AppConfigurationRecord } from '@sva/sva-mainserver';
import { readAppConfiguration } from '../../lib/app-configuration-sync-api';
import { useAuth } from '../../providers/auth-provider';
import { useOrganizationContext } from '../../hooks/use-organization-context';

/*
 * Mounted by the root route on every page, so it holds only the state and imports nothing from
 * the field register; `-app-versions.tsx` with the version ranges loads with the module pages.
 */

const appModulesPath = '/app-configuration/modules';

type Records =
  { status: 'loading' | 'error' } | { status: 'ready'; records: AppConfigurationRecord[] };
type Selection = { readonly [name: string]: string | undefined };
type AppVersionContextValue = {
  records: Records;
  selection: Selection;
  unlocked: { name: string; id: string } | undefined;
  select: (name: string, id: string) => void;
  unlock: (name: string, id: string) => void;
};

export const AppVersionContext = React.createContext<AppVersionContextValue | undefined>(
  undefined
);

/** Selection and unlock state per configuration file. Kept only in memory, never in the URL. */
function AppVersionProvider({ children }: { children: React.ReactNode }) {
  const read = useServerFn(readAppConfiguration);
  const [records, setRecords] = React.useState<Records>({ status: 'loading' });
  const [selection, setSelection] = React.useState<Selection>({});
  const [unlocked, setUnlocked] = React.useState<AppVersionContextValue['unlocked']>();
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
  const value = React.useMemo<AppVersionContextValue>(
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
