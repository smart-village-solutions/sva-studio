import React from 'react';
import { getHostMapGeocodingConfig, readMapStylePreferenceKey } from '@sva/plugin-sdk';
import { prepareStudioMapRuntime, useStudioMapStyle } from '@sva/studio-ui-react';
import type { Map as MapLibre, GeoJSONSource } from 'maplibre-gl';
import type {
  ContentBounds,
  ContentGroup,
  ContentMapQuery,
  ContentMapResult,
} from '../../lib/iam-api-content-types';
// Shuffled once, then pinned to technical IDs independently of module order.
const palette = new Map<string, [string, string]>([
  ['measurement-stations.station', ['#155e75', 'MS']],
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

export const mark = (type: string | null) =>
  type ? (palette.get(type) ?? ['#475569', type.slice(0, 2).toUpperCase()]) : ['#334155', '+'];
const fit = (map: MapLibre, b: ContentBounds) =>
  map.fitBounds(b, { padding: 40, maxZoom: 18, duration: 0 });

function draw(map: MapLibre, groups: ContentGroup[], onFailure: () => void) {
  // At most 400 server cells. Merge overlapping symbols without moving their
  // anchors, so a later merge cannot cause new collisions.
  const markers: {
    x: number;
    y: number;
    center: [number, number];
    cells: number[];
    group: ContentGroup;
  }[] = [];
  for (const g of groups) {
    const [w, s, e, n] = g.bounds;
    const center: [number, number] = [(w + e) / 2, (s + n) / 2];
    const { x, y } = map.project(center);
    const nearby = markers.find((m) => (m.x - x) ** 2 + (m.y - y) ** 2 < 46 ** 2);
    if (!nearby) {
      markers.push({ x, y, center, cells: [g.cell], group: { ...g } });
      continue;
    }
    nearby.cells.push(g.cell);
    const group = nearby.group;
    const [l, b, r, top] = group.bounds;
    group.bounds = [Math.min(w, l), Math.min(s, b), Math.max(e, r), Math.max(n, top)];
    group.count += g.count;
    group.type = group.type === g.type ? g.type : null;
  }
  const data = {
    type: 'FeatureCollection' as const,
    features: markers.map(({ center, cells, group: { bounds, count, type } }) => {
      const [color, code] = mark(type);
      return {
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: center },
        properties: {
          cells: cells.join(','),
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

export function useContentMap(
  data: ContentMapResult | undefined,
  extent: ContentBounds | undefined,
  area: ContentMapQuery,
  setArea: (area: ContentMapQuery) => void,
  select: (query?: ContentMapQuery) => void
) {
  const { host, map, ready, settings, failed, fail } = useMapRuntime();
  const initial = React.useRef<ContentBounds | undefined>(undefined);
  React.useEffect(() => {
    if (!map || !ready || !data) return;
    map.resize();

    if (extent && !area.bounds && extent.some((value, i) => value !== initial.current?.[i])) {
      initial.current = extent;
      fit(map, extent);
    }
    draw(map, data.groups, fail);
  }, [map, ready, data, fail, extent, area.bounds]);
  const choose = React.useCallback(
    (bounds: ContentBounds, cells?: number[]) => {
      if (!map) return;
      const [w, s, e, n] = bounds;
      if ((w !== e || s !== n) && map.getZoom() < 17.99) {
        fit(map, bounds);
      } else {
        select(
          cells && (area.bounds || extent)
            ? { bounds: area.bounds ?? extent, cells, details: 1 }
            : { bounds, details: 1 }
        );
      }
    },
    [map, area.bounds, extent, select]
  );
  React.useEffect(() => {
    if (!map || !ready) return;
    const click = (event: import('maplibre-gl').MapLayerMouseEvent) => {
      const point = event.features?.[0]?.properties;
      if (data && point)
        choose([point.w, point.s, point.e, point.n], String(point.cells).split(',').map(Number));
    };
    const move = () => {
      select(undefined);
      if (data) draw(map, data.groups, fail);
      updateArea(map, area, extent, setArea);
    };
    map.on('click', 'pins', click);
    map.on('moveend', move);
    return () => {
      map.off('click', 'pins', click);
      map.off('moveend', move);
    };
  }, [map, ready, data, area, choose, fail, extent, select, setArea]);

  function showAll() {
    if (map && extent) fit(map, extent);
    setArea({});
    select(undefined);
  }
  return { host, ready, settings, failed, choose, showAll };
}

function useMapRuntime() {
  const host = React.useRef<HTMLDivElement>(null);
  const [map, setMap] = React.useState<MapLibre>();
  const [style, setStyle] = React.useState('');
  const appliedStyle = React.useRef('');
  const [failed, setFailed] = React.useState(false);
  const fail = React.useCallback(() => setFailed(true), []);
  const [ready, setReady] = React.useState(0);
  const settings = useStudioMapStyle(style, readMapStylePreferenceKey());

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

  return { host, map, ready, settings, failed, fail };
}

function updateArea(
  map: MapLibre,
  area: ContentMapQuery,
  extent: ContentBounds | undefined,
  setArea: (area: ContentMapQuery) => void
) {
  const b = map.getBounds();
  const [w, s, e, n] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  const dx = e - w,
    dy = n - s;
  const current = area.bounds ?? extent;
  if (!current) return;
  const [l, bottom, r, top] = current;
  if (
    area.bounds &&
    extent &&
    w <= extent[0] &&
    s <= extent[1] &&
    e >= extent[2] &&
    n >= extent[3]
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
}
