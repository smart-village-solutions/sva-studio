import React from 'react';
import { useServerFn } from '@tanstack/react-start';
import { resolveFollowerVariant } from '@sva/sva-mainserver/app-configuration';
import type { AppConfigurationDocument, AppVersionRange } from '@sva/sva-mainserver';
import { readAppConfiguration } from '../../lib/app-configuration-sync-api';
import { AppVersionContext } from './-app-modules-area';

/**
 * The follow document of the chosen lead variant (contract, decision 11): the variant with exactly
 * the same range, or a single unversioned one from the newest lead variant. The server checks the
 * same rule again on saving; the page only reads.
 */
export type Follower =
  | { status: 'loading' | 'missing' | 'unreadable' | 'error' }
  /** No variant for the chosen versions: shown read-only (or not at all) with its hint. */
  | { status: 'mismatch' }
  | {
      status: 'ready';
      document: AppConfigurationDocument;
      range: AppVersionRange;
      /** A single unversioned file serves every app version („Gilt für alle App-Versionen.“). */
      allVersions: boolean;
    };

export function useFollowerDocument(lead: string, leadId: string, followerName: string) {
  const context = React.useContext(AppVersionContext);
  const read = useServerFn(readAppConfiguration);
  const records = context?.records.status === 'ready' ? context.records.records : undefined;
  const resolved = records
    ? resolveFollowerVariant(records, lead, leadId, followerName)
    : undefined;
  const id =
    resolved?.status === 'matched' || resolved?.status === 'allVersions'
      ? resolved.range.id
      : undefined;
  const [loaded, setLoaded] = React.useState<Follower>({ status: 'loading' });
  const [version, setVersion] = React.useState(0);
  React.useEffect(() => {
    if (!id) return;
    let active = true;
    setLoaded({ status: 'loading' });
    read({ data: { id } })
      .then((result) => {
        if (!active || !resolved || !('range' in resolved)) return;
        const data = result.ok ? result.data : undefined;
        if (data === undefined || Array.isArray(data)) return setLoaded({ status: 'error' });
        if (data === null) return setLoaded({ status: 'missing' });
        if ('status' in data) return setLoaded({ status: 'error' });
        setLoaded(
          data.fields
            ? {
                status: 'ready',
                document: data,
                range: resolved.range,
                allVersions: resolved.status === 'allVersions',
              }
            : { status: 'unreadable' }
        );
      })
      .catch(() => active && setLoaded({ status: 'error' }));
    return () => {
      active = false;
    };
    // `resolved` follows from the records and ids; the id carries its identity.
  }, [read, id, version]);
  const replace = React.useCallback(
    (document: AppConfigurationDocument) =>
      setLoaded((previous) => (previous.status === 'ready' ? { ...previous, document } : previous)),
    []
  );
  const reload = React.useCallback(() => setVersion((value) => value + 1), []);
  const follower: Follower = !resolved
    ? { status: 'loading' }
    : resolved.status === 'missing'
      ? { status: 'missing' }
      : resolved.status === 'mismatch'
        ? { status: 'mismatch' }
        : resolved.status === 'invalid' || resolved.status === 'foreignLead'
          ? { status: 'error' }
          : loaded.status === 'ready' && loaded.document.id !== id
            ? { status: 'loading' }
            : loaded;
  return { follower, replace, reload };
}
