import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  usePluginTranslation,
  readMapStylePreferenceKey,
  subscribeSessionAccessSnapshot,
} from '@sva/plugin-sdk';
import { Button, StudioMapStyleControl, useStudioMapStyle } from '@sva/studio-ui-react';
import {
  ConstructionSiteDrawing,
  invalidDraft,
  type MapProps,
  type MapStatus,
} from './construction-sites.map-drawing.js';
import { ConstructionSiteMapRuntime } from './construction-sites.map-runtime.js';
import { MapTools, MapShapes } from './construction-sites.map-controls.js';
import { ConstructionSiteSourceDetails } from './construction-sites.source-preview.js';
function useMap(props: MapProps) {
  const [defaultStyleUrl, setDefaultStyleUrl] = useState('');
  const preferenceKey = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readMapStylePreferenceKey,
    readMapStylePreferenceKey
  );
  const mapStyle = useStudioMapStyle(defaultStyleUrl, preferenceKey);
  const resolveStyle = useRef(mapStyle.resolveStyleUrl);
  useEffect(() => {
    resolveStyle.current = mapStyle.resolveStyleUrl;
  }, [mapStyle.resolveStyleUrl]);
  const [state, setState] = useState<MapStatus>({
    ready: false,
    error: false,
    invalid: false,
    drawing: false,
    tool: 'select',
    undo: false,
    redo: false,
  });
  const [controller] = useState(
    () => new ConstructionSiteDrawing(props, (patch) => setState((s) => ({ ...s, ...patch })))
  );
  controller.props = props;
  const [map] = useState(
    () =>
      new ConstructionSiteMapRuntime(
        controller,
        () => setState((s) => ({ ...s, error: true })),
        (style) => {
          setDefaultStyleUrl(style);
          return resolveStyle.current(style);
        }
      )
  );
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (container.current) return map.mount(container.current);
  }, [map]);
  useEffect(() => {
    controller.reconcile();
  }, [controller, props.geometry, props.disabled, state.ready]);
  useEffect(() => {
    map.updateMarker();
  }, [map, props.latitude, props.longitude, props.disabled, state.ready, state.tool]);
  useEffect(() => {
    if (state.ready) map.updateSourceGeometry();
  }, [map, props.sourcePreview?.geometry, state.ready]);
  useEffect(() => {
    controller.select(props.selectedFeatureId);
  }, [
    controller,
    props.selectedFeatureId,
    props.geometry,
    props.disabled,
    state.ready,
    state.tool,
    state.selected,
  ]);
  useEffect(() => {
    if (state.ready) map.setStyle(mapStyle.styleUrl);
  }, [map, mapStyle.styleUrl, state.ready]);
  return { state, controller, map, container, mapStyle };
}
export function ConstructionSiteMap(props: MapProps) {
  const pt = usePluginTranslation('construction-sites');
  const view = useMap(props);
  const { state, controller } = view;
  const { error } = state;
  const features = props.geometry?.features ?? [];
  const atLimit = features.length >= 10;
  return (
    <div className="min-w-0 space-y-4">
      <MapTools props={props} controller={controller} state={state} />
      <MapDraftStatus props={props} controller={controller} state={state} />
      {error ? (
        <p role="status" className="rounded-lg border border-border bg-muted p-3 text-sm">
          {pt('messages.mapUnavailable')}
        </p>
      ) : null}
      <div
        className={
          error ? 'min-w-0' : 'grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]'
        }
      >
        <MapViewport view={view} hasImportedGeometry={Boolean(props.sourcePreview?.geometry)} />
        <div className="min-w-0 space-y-4">
          {props.sourcePreview ? (
            <ConstructionSiteSourceDetails source={props.sourcePreview} />
          ) : null}
          <MapShapes props={props} controller={controller} state={state} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground" role="status">
        {pt('geometry.limits', {
          count: features.reduce(
            (sum, feature) =>
              sum +
              (feature.geometry.type === 'Polygon'
                ? feature.geometry.coordinates[0].length
                : feature.geometry.coordinates.length),
            0
          ),
        })}
      </p>
      {atLimit ? (
        <p role="status" className="text-sm">
          {pt('geometry.formLimit')}
        </p>
      ) : null}
    </div>
  );
}

function MapViewport({
  view,
  hasImportedGeometry,
}: {
  view: ReturnType<typeof useMap>;
  hasImportedGeometry: boolean;
}) {
  const pt = usePluginTranslation('construction-sites');
  const mapT = usePluginTranslation('shared');
  const {
    state: { error, ready },
    map,
    container,
    mapStyle,
  } = view;
  return (
    <div
      className="min-w-0"
      hidden={error}
      role="region"
      aria-busy={!ready}
      aria-label={pt('geometry.map')}
    >
      <div className="relative">
        <div
          ref={container}
          className="h-80 w-full overflow-hidden rounded-lg border border-border"
        />
        <StudioMapStyleControl
          t={mapT}
          styleUrl={mapStyle.styleUrl}
          onChange={mapStyle.chooseStyle}
          disabled={!ready}
        />
        {ready ? (
          <div className="absolute bottom-3 left-3 flex gap-1">
            <Button
              type="button"
              variant="secondary"
              aria-label={pt('geometry.zoomIn')}
              onClick={() => map.map?.zoomIn()}
            >
              +
            </Button>
            <Button
              type="button"
              variant="secondary"
              aria-label={pt('geometry.zoomOut')}
              onClick={() => map.map?.zoomOut()}
            >
              −
            </Button>
          </div>
        ) : null}
      </div>
      {ready && hasImportedGeometry ? (
        <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm" role="list">
          <li className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-6 shrink-0 border-t-[3px] border-dashed border-primary"
            />
            {pt('source.importedGeometry')}
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="w-6 shrink-0 border-t-[3px] border-primary" />
            {pt('source.studioGeometry')}
          </li>
        </ul>
      ) : null}
    </div>
  );
}

function MapDraftStatus({
  props,
  controller,
  state,
}: {
  props: MapProps;
  controller: ConstructionSiteDrawing;
  state: MapStatus;
}) {
  const pt = usePluginTranslation('construction-sites');
  const { drawing, invalid } = state;
  const coordinateDraftInvalid = invalidDraft(props.geometry);
  return (
    <>
      {drawing || invalid ? (
        <div className="space-y-2 rounded-lg border border-border bg-muted p-3">
          <p role="status" className="text-sm">
            {pt(invalid ? 'geometry.invalid' : 'geometry.drawing')}
          </p>
          {!props.disabled && !coordinateDraftInvalid ? (
            <Button type="button" variant="secondary" onClick={() => controller.cancel()}>
              {pt('geometry.cancelDrawing')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
