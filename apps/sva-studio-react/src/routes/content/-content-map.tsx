import React from 'react';
import type { IamContentListQuery } from '@sva/core';
import {
  getHostMapGeocodingConfig,
  readMapStylePreferenceKey,
  readSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  usePluginTranslation,
} from '@sva/plugin-sdk';
import {
  Button,
  prepareStudioMapRuntime,
  StudioMapStyleControl,
  useStudioMapStyle,
  useStudioTableQuery,
} from '@sva/studio-ui-react';
import { Link } from '@tanstack/react-router';
import type { Map as MapLibre, GeoJSONSource } from 'maplibre-gl';
import { t } from '../../i18n';
import { listContentMap } from '../../lib/iam-api-content';
import type { ContentBounds, ContentGroup, ContentMapQuery } from '../../lib/iam-api-content-types';
import type { studioContentTypes } from '../../lib/plugins';
import { resolveStudioContentTypeLabel } from '../../lib/studio-content-types';
import { serializeRouteState, type ContentListRouteState } from './-content-list-route-state';

// Shuffled once, then pinned to technical IDs independently of module order.
const palette = new Map<string, [string, string]>([
  ['generic', ['#365314', 'IN']],
  ['poi.point-of-interest', ['#047857', 'PO']],
  ['events.event-record', ['#b91c1c', 'EV']],
  ['generic-items.generic-item', ['#4338ca', 'GI']],
  ['jobs.job', ['#a16207', 'JO']],
  ['construction-sites.construction-site', ['#7e22ce', 'BA']],
  ['projects.project', ['#1d4ed8', 'PR']],
  ['vouchers.voucher', ['#c2410c', 'GU']],
  ['news.article', ['#be185d', 'NE']],
  ['tours.tour', ['#4d7c0f', 'TO']],
  ['faq.faq', ['#0f766e', 'FA']],
  ['cockpit-cards.cockpit-card', ['#854d0e', 'CO']],
  ['surveys.survey', ['#a21caf', 'UM']],
  ['static-pages.page', ['#0e7490', 'SE']],
]);

type Props = {
  query: IamContentListQuery;
  types: readonly (typeof studioContentTypes)[number][];
  routeState: ContentListRouteState;
};
const mark = (type: string | null) =>
  type ? (palette.get(type) ?? ['#475569', type.slice(0, 2).toUpperCase()]) : ['#334155', '+'];
const fit = (map: MapLibre, b: ContentBounds) =>
  map.fitBounds(b, { padding: 40, maxZoom: 18, duration: 0 });

function draw(map: MapLibre, groups: ContentGroup[], onFailure: () => void) {
  // At most 400 server cells. Merge overlapping symbols without moving their
  // anchors, so a later merge cannot cause new collisions.
  const markers: { x: number; y: number; center: [number, number]; group: ContentGroup }[] = [];
  for (const g of groups) {
    const [w, s, e, n] = g.bounds;
    const center: [number, number] = [(w + e) / 2, (s + n) / 2];
    const { x, y } = map.project(center);
    const nearby = markers.find((m) => (m.x - x) ** 2 + (m.y - y) ** 2 < 46 ** 2);
    if (!nearby) {
      markers.push({ x, y, center, group: { ...g } });
      continue;
    }
    const group = nearby.group;
    const [l, b, r, top] = group.bounds;
    group.bounds = [Math.min(w, l), Math.min(s, b), Math.max(e, r), Math.max(n, top)];
    group.count += g.count;
    group.type = group.type === g.type ? g.type : null;
  }
  const data = {
    type: 'FeatureCollection' as const,
    features: markers.map(({ center, group: { bounds, count, type } }) => {
      const [color, code] = mark(type);
      return {
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: center },
        properties: {
          w: bounds[0],
          s: bounds[1],
          e: bounds[2],
          n: bounds[3],
          color,
          label: count === 1 ? code : String(count),
        },
      };
    }),
  };
  const source = map.getSource<GeoJSONSource>('contents');
  if (source) {
    void source.setData(data).catch(onFailure);
    return;
  }
  map.addSource('contents', { type: 'geojson', data });
  map.addLayer({
    id: 'pins',
    type: 'circle',
    source: 'contents',
    paint: {
      'circle-radius': 20,
      'circle-color': ['get', 'color'],
      'circle-stroke-width': 2,
      'circle-stroke-color': 'white',
    },
  });
  map.addLayer({
    id: 'counts',
    type: 'symbol',
    source: 'contents',
    layout: {
      'text-font': ['Noto Sans Bold'],
      'text-field': ['get', 'label'],
      'text-size': 11,
      'text-allow-overlap': true,
    },
    paint: { 'text-color': 'white' },
  });
}

export default function ContentMap(props: Props) {
  const session = React.useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );
  return <MapView key={JSON.stringify(session)} {...props} />;
}

function MapView({ query, types, routeState }: Props) {
  const host = React.useRef<HTMLDivElement>(null);
  const [map, setMap] = React.useState<MapLibre>();
  const [style, setStyle] = React.useState('');
  const appliedStyle = React.useRef('');
  const [failed, setFailed] = React.useState(false);
  const fail = React.useCallback(() => setFailed(true), []);
  const [area, setArea] = React.useState<ContentMapQuery>({});
  const [selection, select] = React.useState<ContentMapQuery>();
  const [ready, setReady] = React.useState(0);
  const mapT = usePluginTranslation('shared');
  const settings = useStudioMapStyle(style, readMapStylePreferenceKey());
  const overview = useStudioTableQuery(['contents', 'map', query, area], (signal) =>
    listContentMap(query, area, signal)
  );
  const detail = useStudioTableQuery(
    ['contents', 'map', query, selection],
    (signal) => listContentMap(query, selection ?? {}, signal),
    !!selection
  );
  const data = overview.data;
  const error = failed || overview.error || detail.error;
  const initial = React.useRef<ContentBounds | undefined>(undefined);
  const focus = React.useRef<HTMLDivElement>(null);
  const label = (type: string | null) => {
    const def = types.find((d) => d.contentType === type);
    return def ? resolveStudioContentTypeLabel(def) : (type ?? t('content.map.mixed'));
  };
  React.useEffect(() => {
    let disposed = false;
    let instance: MapLibre | undefined;
    void Promise.all([
      getHostMapGeocodingConfig(),
      import('maplibre-gl'),
      import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'),
      import('maplibre-gl/dist/maplibre-gl.css'),
    ])
      .then(async ([config, runtime, worker]) => {
        if (config.killSwitchEnabled || !config.styleUrl) throw new Error('map_disabled');
        runtime.setWorkerUrl(worker.default);
        await prepareStudioMapRuntime(runtime);
        if (disposed || !host.current) return;
        const m = new runtime.Map({
          container: host.current,
          style: config.styleUrl,
          renderWorldCopies: false,
          dragRotate: false,
          maxZoom: 18,
        });
        instance = m;
        m.addControl(new runtime.NavigationControl({ showCompass: false }));
        m.on('style.load', () => setReady((v) => v + 1));
        m.on('error', () => {
          if (!m.isStyleLoaded() && !m.getStyle()?.layers?.length) setFailed(true);
        });
        appliedStyle.current = config.styleUrl;
        setStyle(config.styleUrl);
        setMap(m);
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
      instance?.remove();
    };
  }, []);
  React.useEffect(() => {
    if (map && style && settings.styleUrl !== appliedStyle.current) {
      setReady(0);
      appliedStyle.current = settings.styleUrl;
      map.setStyle(settings.styleUrl);
    }
  }, [map, settings.styleUrl, style]);
  React.useEffect(() => {
    if (!map || !ready || !data) return;
    map.resize();

    if (data?.extent && !initial.current) {
      initial.current = data.extent;
      fit(map, data.extent);
    }
    draw(map, data.groups, fail);
  }, [map, ready, data, fail]);
  const choose = React.useCallback(
    (bounds: ContentBounds) => {
      if (!map) return;
      const [w, s, e, n] = bounds;
      if ((w !== e || s !== n) && map.getZoom() < 17.99) {
        fit(map, bounds);
      } else {
        select({ bounds, details: 1 });
      }
    },
    [map]
  );
  React.useEffect(() => {
    if (!map || !ready) return;
    const click = (event: import('maplibre-gl').MapLayerMouseEvent) => {
      const point = event.features?.[0]?.properties;
      if (data && point) choose([point.w, point.s, point.e, point.n]);
    };
    const move = () => {
      select(undefined);
      if (data) draw(map, data.groups, fail);
      const b = map.getBounds();
      const [w, s, e, n] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
      const dx = e - w,
        dy = n - s;
      const current = area.bounds ?? initial.current;
      if (!current) return;
      const [l, bottom, r, top] = current;
      if (
        area.bounds &&
        initial.current &&
        w <= initial.current[0] &&
        s <= initial.current[1] &&
        e >= initial.current[2] &&
        n >= initial.current[3]
      ) {
        setArea({});
        return;
      }
      if (!area.bounds || (w >= l && s >= bottom && e <= r && n <= top)) {
        if (dx * 2 >= r - l && dy * 2 >= top - bottom) return;
      }
      const bounds: ContentBounds = [
        Math.max(-180, w - dx / 4),
        Math.max(-90, s - dy / 4),
        Math.min(180, e + dx / 4),
        Math.min(90, n + dy / 4),
      ];
      if (bounds[0] <= bounds[2] && bounds[1] <= bounds[3]) setArea({ bounds });
    };
    map.on('click', 'pins', click);
    map.on('moveend', move);
    return () => {
      map.off('click', 'pins', click);
      map.off('moveend', move);
    };
  }, [map, ready, data, area, choose, fail]);
  React.useEffect(() => {
    if (selection) focus.current?.focus();
  }, [selection]);
  React.useEffect(() => {
    if (!data?.syncing) return;
    const timer = setTimeout(() => void overview.refetch(), 5000);
    return () => clearTimeout(timer);
  }, [data, overview.refetch]);
  const shown = Object.values(data?.counts ?? {}).reduce((a, b) => a + b, 0);
  const page = selection?.details ?? 1;
  return (
    <div className="space-y-3">
      {error ? (
        <p role="alert">{t('content.map.error')}</p>
      ) : (
        <>
          {(!ready || overview.isFetching) && <p role="status">{t('content.map.loading')}</p>}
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
              {!shown ? (
                <p>{t('content.map.empty')}</p>
              ) : (
                !data.matching && <p>{t('content.map.outside')}</p>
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
      )}
      <div className={error || (data && !shown) ? 'hidden' : 'relative'}>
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
      {!error && data && shown > 0 && (
        <>
          {selection && (
            <div tabIndex={-1} ref={focus} className="space-y-2 rounded-lg border p-3">
              <Button variant="secondary" onClick={() => select(undefined)}>
                {t('content.map.close')}
              </Button>
              {detail.data?.matching === 0 && <p>{t('content.map.outside')}</p>}
              {detail.isFetching && <p role="status">{t('content.map.loading')}</p>}
              <ul>
                {detail.data?.members?.map(({ id, type, title }) => {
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
          <Button
            variant="secondary"
            onClick={() => {
              if (map && data.extent) fit(map, data.extent);
              setArea({});
              select(undefined);
            }}
          >
            {t('content.map.all')}
          </Button>
          <details>
            <summary>{t('content.map.results')}</summary>
            <ul className="max-h-64 overflow-auto">
              {data.groups.map((g, i) => (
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
