import React from 'react';
import type { IamContentListQuery } from '@sva/core';
import {
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import { Button, StudioMapStyleControl, useStudioTableQuery } from '@sva/studio-ui-react';
import { Link } from '@tanstack/react-router';
import { t } from '../../i18n';
import { listContentMap } from '../../lib/iam-api-content';
import type { ContentMapQuery, ContentMapResult } from '../../lib/iam-api-content-types';
import type { studioContentTypes } from '../../lib/plugins';
import { resolveStudioContentTypeLabel } from '../../lib/studio-content-types';
import { serializeRouteState, type ContentListRouteState } from './-content-list-route-state';

import { useContentMap, mark } from './-content-map-runtime';
type Props = {
  query: IamContentListQuery;
  types: readonly (typeof studioContentTypes)[number][];
  routeState: ContentListRouteState;
};
export default function ContentMap(props: Props) {
  const session = React.useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  return <MapView key={JSON.stringify(session)} {...props} />;
}

function MapView({ query, types, routeState }: Props) {
  const [area, setArea] = React.useState<ContentMapQuery>({});
  const [selection, select] = React.useState<ContentMapQuery>();
  const mapT = usePluginTranslation('shared');
  const { overview, global, viewport, data, detail } = useMapQueries(query, area, selection);
  const { host, ready, settings, failed, choose, showAll } = useContentMap(
    data,
    global?.extent,
    area,
    setArea,
    select
  );
  const error = failed || overview.error || viewport.error || detail.error;
  const focus = React.useRef<HTMLDivElement>(null);
  const label = (type: string | null) => {
    const def = types.find((d) => d.contentType === type);
    return def ? resolveStudioContentTypeLabel(def) : (type ?? t('content.map.mixed'));
  };
  React.useEffect(() => {
    if (selection) focus.current?.focus();
  }, [selection]);
  const shown = Object.values(global?.counts ?? {}).reduce((a, b) => a + b, 0);
  const page = selection?.details ?? 1;
  return (
    <div className="space-y-3">
      {error ? (
        <p role="alert">{t('content.map.error')}</p>
      ) : (
        <MapStatus
          data={global}
          shown={shown}
          loading={!ready || overview.isFetching || viewport.isFetching}
          outside={!!shown && data?.matching === 0}
          label={label}
        />
      )}
      <div className={error || (global && !shown) ? 'hidden' : 'relative'}>
        <div
          ref={host}
          className="h-[55vh] min-h-80 w-full overflow-hidden rounded-lg border"
          aria-label={t('content.map.map')}
        />
        <StudioMapStyleControl
          t={mapT}
          styleUrl={settings.styleUrl}
          onChange={settings.chooseStyle}
        />
      </div>
      {!error && global && shown > 0 && (
        <>
          {selection && (
            <div tabIndex={-1} ref={focus} className="space-y-2 rounded-lg border p-3">
              <Button variant="secondary" onClick={() => select(undefined)}>
                {t('content.map.close')}
              </Button>
              {detail.data?.matching === 0 && <p>{t('content.map.outside')}</p>}
              {detail.isFetching && <p role="status">{t('content.map.loading')}</p>}
              <MemberLinks
                members={detail.data?.members}
                types={types}
                routeState={routeState}
                label={label}
              />
              {detail.data && detail.data.matching > 25 && (
                <>
                  <Button
                    disabled={page === 1}
                    onClick={() => select({ ...selection, details: page - 1 })}
                  >
                    {t('content.map.previous')}
                  </Button>
                  <Button
                    disabled={page * 25 >= detail.data.matching}
                    onClick={() => select({ ...selection, details: page + 1 })}
                  >
                    {t('content.map.next')}
                  </Button>
                </>
              )}
            </div>
          )}
          <Button variant="secondary" onClick={showAll}>
            {t('content.map.all')}
          </Button>
          <details>
            <summary>{t('content.map.results')}</summary>
            <ul className="max-h-64 overflow-auto">
              {data?.groups.map((g, i) => (
                <li key={i}>
                  <Button variant="tertiary" onClick={() => choose(g.bounds)}>
                    {label(g.type)} · {t('content.map.count', { count: g.count })} ·{' '}
                    {g.bounds[1].toFixed(4)}, {g.bounds[0].toFixed(4)}
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}

function MapStatus({
  data,
  shown,
  loading,
  outside,
  label,
}: {
  data?: ContentMapResult;
  shown: number;
  loading: boolean;
  outside: boolean;
  label: (type: string | null) => string;
}) {
  return (
    <>
      {' '}
      {(loading || data?.syncing) && (
        <div role="status">
          <progress className="w-full" aria-label={t('content.map.loading')} />
          {data?.syncing
            ? t('content.map.progress', { total: data.total, shown })
            : t('content.map.loading')}
        </div>
      )}
      {data && (
        <div aria-live="polite">
          <p>
            {t('content.map.summary', {
              shown,
              total: data.total,
              missing: data.total - shown,
            })}
          </p>
          {data.incomplete && <p>{t('content.map.incomplete')}</p>}
          {!shown && !data.syncing && !data.incomplete ? (
            <p>{t('content.map.empty')}</p>
          ) : (
            outside && <p>{t('content.map.outside')}</p>
          )}
          <ul className="flex flex-wrap gap-3">
            {Object.entries(data.counts).map(([type, count]) => (
              <li key={type} className="flex items-center gap-1">
                <svg width="16" height="16" aria-hidden="true">
                  <circle cx="8" cy="8" r="7" fill={mark(type)[0]} />
                </svg>
                {mark(type)[1]} · {label(type)} ({count})
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function MemberLinks({
  members,
  types,
  routeState,
  label,
}: Pick<Props, 'types' | 'routeState'> & {
  members: ContentMapResult['members'];
  label: (type: string | null) => string;
}) {
  return (
    <ul>
      {members?.map(({ id, type, title }) => {
        const definition = types.find((d) => d.contentType === type);
        const path = definition?.detailPath
          .replace('$contentId', encodeURIComponent(id))
          .replace('$id', encodeURIComponent(id));
        return (
          path && (
            <li key={type + id}>
              <Link
                className="underline"
                to={path}
                state={(state) => ({
                  ...state,
                  contentListReturn: {
                    search: serializeRouteState(routeState),
                    rowId: id,
                  },
                })}
              >
                {label(type)} · {title}
              </Link>
            </li>
          )
        );
      })}
    </ul>
  );
}

function useMapQueries(
  query: IamContentListQuery,
  area: ContentMapQuery,
  selection?: ContentMapQuery
) {
  const overview = useStudioTableQuery(['contents', 'map', query, {}], (signal) =>
    listContentMap(query, {}, signal)
  );
  const global = overview.data;
  const viewport = useStudioTableQuery(
    ['contents', 'map', query, area, overview.dataUpdatedAt],
    (signal) => listContentMap(query, area, signal),
    !!area.bounds
  );
  const data = area.bounds ? viewport.data : global;
  const detail = useStudioTableQuery(
    ['contents', 'map', query, selection, overview.dataUpdatedAt],
    (signal) => listContentMap(query, selection ?? {}, signal),
    !!selection
  );
  React.useEffect(() => {
    if (!global?.syncing || overview.isFetching) return;
    const timer = setTimeout(() => void overview.refetch(), 5000);
    return () => clearTimeout(timer);
  }, [global?.syncing, overview.refetch, overview.isFetching, overview.dataUpdatedAt]);

  return { overview, global, viewport, data, detail };
}
