import type { Map, StyleSpecification } from 'maplibre-gl';
import type { TerraDraw } from 'terra-draw';

export const sourceLayer = 'construction-site-source';
const isConstructionOverlay = (id: string) => id.startsWith('td-') || id === sourceLayer;
export const preserveConstructionDrawingStyle = (
  previous: StyleSpecification | undefined,
  next: StyleSpecification
): StyleSpecification => {
  if (!previous) return next;
  const sources = Object.fromEntries(
    Object.entries(previous.sources).filter(([id]) => isConstructionOverlay(id))
  );
  const layers = previous.layers.filter(
    (layer) =>
      'source' in layer && typeof layer.source === 'string' && isConstructionOverlay(layer.source)
  );
  return { ...next, sources: { ...next.sources, ...sources }, layers: [...next.layers, ...layers] };
};

const luminance = (channels: number[]) =>
  channels.reduce((sum, n, i) => {
    const s = n / 255;
    return (
      sum + (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!
    );
  }, 0);
// Map tiles have their own theme. Keep the semantic hue but cap brightness for legible contours on light tiles.
const canvasColor = (token: string, contour = false): `#${string}` => {
  let channels = getComputedStyle(document.documentElement)
    .getPropertyValue(token)
    .trim()
    .split(/\s+/)
    .map(Number)
    .slice(0, 3);
  if (channels.length !== 3 || channels.some((n) => !Number.isFinite(n))) channels = [0, 90, 158];
  while (contour && luminance(channels) > 0.12) channels = channels.map((n) => Math.round(n * 0.9));
  return `#${channels.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
};
export const constructionLineColor = () => canvasColor('--primary', true);
export const constructionLineWidth = 4;

export function applyConstructionStyles(draw: TerraDraw, map: Map) {
  const primary = constructionLineColor();
  const background = canvasColor('--background');
  draw.setModeStyles('linestring', {
    lineStringColor: primary,
    lineStringWidth: constructionLineWidth,
    coordinatePointColor: background,
    coordinatePointOutlineColor: primary,
  });
  draw.setModeStyles('polygon', {
    fillColor: primary,
    fillOpacity: 0.16,
    outlineColor: primary,
    outlineWidth: 2,
  });
  draw.setModeStyles('select', {
    selectedLineStringColor: primary,
    selectedLineStringWidth: constructionLineWidth,
    selectedPolygonColor: primary,
    selectedPolygonOutlineColor: primary,
    selectionPointColor: background,
    selectionPointOutlineColor: primary,
    midPointColor: background,
    midPointOutlineColor: primary,
  });
  draw.setModeStyles('render', {
    lineStringColor: primary,
    polygonFillColor: primary,
    polygonOutlineColor: primary,
  });
  for (const [layer, property] of [
    ['fill', 'fill-color'],
    ['line', 'line-color'],
    ['point', 'circle-color'],
  ] as const) {
    const id = `${sourceLayer}-${layer}`;
    if (map.getLayer(id)) map.setPaintProperty(id, property, primary);
  }
}
