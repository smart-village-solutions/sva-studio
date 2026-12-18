import { isStudioMapstickStyle, prepareStudioMapRuntime } from '@sva/studio-ui-react';
import { getHostMapGeocodingConfig } from '@sva/plugin-sdk';
import {
  TerraDraw,
  TerraDrawLineStringMode,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
  TerraDrawRenderMode,
  TerraDrawModeUndoRedo,
  TerraDrawSessionUndoRedo,
  ValidateNotSelfIntersecting,
} from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import {
  ConstructionSiteDrawing,
  featureInput,
  type MapProps,
} from './construction-sites.map-drawing.js';
import {
  applyConstructionStyles,
  constructionLineColor,
  constructionLineWidth,
  preserveConstructionDrawingStyle,
  sourceLayer,
} from './construction-sites.map-style.js';

type MapModule = typeof import('maplibre-gl');
let runtime: Promise<MapModule> | undefined;
const load = () =>
  (runtime ??= Promise.all([
    import('maplibre-gl'),
    import('maplibre-gl/dist/maplibre-gl.css'),
    import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'),
  ])
    .then(([module, , worker]) => {
      module.setWorkerUrl(worker.default);
      return module;
    })
    .catch((error: unknown) => {
      runtime = undefined;
      throw error;
    }));

function createDrawing(map: import('maplibre-gl').Map) {
  const flags = {
    feature: {
      draggable: true,
      coordinates: { draggable: true, midpoints: true, deletable: true },
    },
  };
  return new TerraDraw({
    adapter: new TerraDrawMapLibreGLAdapter({ map, coordinatePrecision: 6 }),
    modes: [
      new TerraDrawLineStringMode(),
      new TerraDrawPolygonMode({
        validation: (f, { updateType }) =>
          updateType === 'finish' || updateType === 'commit'
            ? ValidateNotSelfIntersecting(f)
            : { valid: true },
      }),
      new TerraDrawSelectMode({ flags: { linestring: flags, polygon: flags } }),
      new TerraDrawRenderMode({ modeName: 'render', styles: {} }),
    ],
    undoRedo: {
      modeLevel: new TerraDrawModeUndoRedo(),
      sessionLevel: new TerraDrawSessionUndoRedo(),
    },
  });
}
const point = (props: MapProps): [number, number] | undefined => {
  const { latitude, longitude } = props;
  return latitude !== null &&
    longitude !== null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
    ? [longitude, latitude]
    : undefined;
};
const coordinates = (props: MapProps) =>
  featureInput(props.geometry).flatMap((f) =>
    f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates
  );

/** Single MapLibre lifecycle for the existing editor; coordinates never bypass the draft validator. */
export class ConstructionSiteMapRuntime {
  map: import('maplibre-gl').Map | null = null;
  marker: import('maplibre-gl').Marker | null = null;
  private styleUrl = '';
  private sourceGeometry?: NonNullable<MapProps['sourcePreview']>['geometry'];
  private active = true;
  private generation = 0;
  private themeObserver?: MutationObserver;
  constructor(
    private drawing: ConstructionSiteDrawing,
    private onError: () => void,
    private onStyleReady: (style: string) => string = (style) => style
  ) {}
  mount(container: HTMLElement) {
    this.active = true;
    const generation = ++this.generation;
    void getHostMapGeocodingConfig()
      .then(async (config) => {
        if (config.killSwitchEnabled || !config.styleUrl) throw new Error('map_unavailable');
        const module = await load();
        if (isStudioMapstickStyle(config.styleUrl)) await prepareStudioMapRuntime(module);
        if (!this.active || generation !== this.generation) return;
        this.createMap(module, container, this.onStyleReady(config.styleUrl));
      })
      .catch(() => {
        if (this.active && generation === this.generation) this.onError();
      });
    return () => this.dispose();
  }
  private createMap(module: MapModule, container: HTMLElement, style: string) {
    const props = this.drawing.props;
    const center = point(props) ?? coordinates(props)[0];
    const map = new module.Map({
      container,
      style,
      center: center ?? [10.4, 51.16],
      zoom: center ? 14 : 6,
      attributionControl: false,
    });
    this.map = map;
    this.styleUrl = style;
    map.addControl(new module.AttributionControl({ compact: true }));
    const marker = new module.Marker({ draggable: false });
    this.marker = marker;
    this.updateMarker();
    map.on('click', (event) => this.updatePoint(event.lngLat.lat, event.lngLat.lng));
    marker.on('dragend', () => {
      const p = marker.getLngLat();
      this.updatePoint(p.lat, p.lng);
    });
    map.on('error', () => {
      if (this.active) this.onError();
    });
    map.on('load', () => {
      if (!this.active || this.map !== map) return;
      try {
        this.startDrawing(module, map);
      } catch {
        this.onError();
      }
    });
  }
  private startDrawing(module: MapModule, map: import('maplibre-gl').Map) {
    const positions = coordinates(this.drawing.props);
    const location = point(this.drawing.props);
    this.updateSourceGeometry(false);
    const sourceBounds = this.sourceGeometry?.bounds;
    if (positions.length || (sourceBounds && location)) {
      const bounds = new module.LngLatBounds();
      for (const position of positions) bounds.extend(position);
      if (location) bounds.extend(location);
      if (sourceBounds) {
        bounds.extend([sourceBounds[0], sourceBounds[1]]);
        bounds.extend([sourceBounds[2], sourceBounds[3]]);
      }
      map.fitBounds(bounds, { padding: 40, maxZoom: 14, duration: 0 });
    } else if (sourceBounds) {
      map.fitBounds(sourceBounds, { padding: 48, maxZoom: 16, duration: 0 });
    }
    const draw = createDrawing(map);
    this.drawing.start(draw);
    applyConstructionStyles(draw, map);
    this.themeObserver = new MutationObserver(() => applyConstructionStyles(draw, map));
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style', 'data-theme', 'data-theme-mode'],
    });
  }
  updateSourceGeometry(fit = true) {
    const map = this.map;
    const geometry = this.drawing.props.sourcePreview?.geometry;
    if (!map || this.sourceGeometry === geometry) return;
    try {
      const source = map.getSource<import('maplibre-gl').GeoJSONSource>(sourceLayer);
      if (source) {
        source.setData(geometry?.data ?? { type: 'FeatureCollection', features: [] });
      } else if (geometry) {
        const color = constructionLineColor();
        map.addSource(sourceLayer, { type: 'geojson', data: geometry.data });
        map.addLayer({
          id: `${sourceLayer}-fill`,
          source: sourceLayer,
          type: 'fill',
          filter: ['==', ['geometry-type'], 'Polygon'],
          paint: { 'fill-color': color, 'fill-opacity': 0.18 },
        });
        map.addLayer({
          id: `${sourceLayer}-line`,
          source: sourceLayer,
          type: 'line',
          filter: ['!=', ['geometry-type'], 'Point'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': color,
            'line-width': constructionLineWidth,
            'line-dasharray': [2, 1.5],
          },
        });
        map.addLayer({
          id: `${sourceLayer}-point`,
          source: sourceLayer,
          type: 'circle',
          filter: ['==', ['geometry-type'], 'Point'],
          paint: { 'circle-color': color, 'circle-radius': 6 },
        });
      }
      if (geometry && fit)
        map.fitBounds(geometry.bounds, { padding: 48, maxZoom: 16, duration: 0 });
      this.sourceGeometry = geometry;
    } catch {
      this.onError();
    }
  }
  private updatePoint(latitude: number, longitude: number) {
    if (!this.drawing.props.disabled && this.drawing.tool === 'location')
      this.drawing.props.onChange(
        Math.round(latitude * 1e6) / 1e6,
        Math.round(longitude * 1e6) / 1e6
      );
  }
  setStyle(style: string) {
    if (!this.map || !style || style === this.styleUrl) return;
    try {
      this.map.setStyle(style, { transformStyle: preserveConstructionDrawingStyle });
      this.styleUrl = style;
    } catch {
      this.onError();
    }
  }
  updateMarker() {
    const { marker, map } = this;
    if (!marker || !map) return;
    marker.setDraggable(!this.drawing.props.disabled && this.drawing.tool === 'location');
    const location = point(this.drawing.props);
    if (location) marker.setLngLat(location).addTo(map);
    else marker.remove();
  }
  private dispose() {
    this.active = false;
    this.themeObserver?.disconnect();
    this.drawing.stop();
    this.marker?.remove();
    this.map?.remove();
    this.marker = null;
    this.map = null;
    this.sourceGeometry = undefined;
  }
}
