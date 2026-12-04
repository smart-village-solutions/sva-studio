import { parsePoint, type Coordinates } from './tour-coordinates.js';

export const maxRouteFileBytes = 5 * 1024 * 1024;
const maxRoutePoints = 10_000;
const kmlExtensionNamespace = 'http://www.google.com/kml/ext/2.2';

type RouteFormat = 'gpx' | 'kml';
export type RouteImportError =
  | 'routeImportUnsupported'
  | 'routeImportKmlTrack'
  | 'routeImportTooLarge'
  | 'routeImportInvalid'
  | 'routeImportMultiple'
  | 'routeImportTooFewPoints'
  | 'routeImportTooManyPoints';

type RouteImport = { points: Coordinates[] } | { error: RouteImportError };

const childrenNamed = (element: Element, name: string) =>
  Array.from(element.children).filter(
    (child) => child.localName === name && child.namespaceURI === element.namespaceURI
  );

const gpxLine = (element: Element, pointName: string) =>
  childrenNamed(element, pointName).map((point): [string, string] => [
    point.getAttribute('lat') ?? '',
    point.getAttribute('lon') ?? '',
  ]);

const gpxLines = (root: Element) => [
  ...childrenNamed(root, 'trk').flatMap((track) =>
    childrenNamed(track, 'trkseg').map((segment) => gpxLine(segment, 'trkpt'))
  ),
  ...childrenNamed(root, 'rte').map((route) => gpxLine(route, 'rtept')),
];

const kmlLines = (root: Element) =>
  Array.from(root.getElementsByTagNameNS(root.namespaceURI, 'LineString')).map((line) => {
    const [block, duplicate] = childrenNamed(line, 'coordinates');
    if (duplicate) return null;
    const coordinates = block?.textContent?.trim();
    if (!coordinates) return [];
    return coordinates.split(/\s+/u).map((tuple): [string, string] => {
      const [longitude = '', latitude = '', , extra] = tuple.split(',');
      return extra === undefined ? [latitude, longitude] : ['', ''];
    });
  });

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u;

const parseImportedPoint = ([latitude, longitude]: [string, string]) => {
  if (!decimal.test(latitude.trim()) || !decimal.test(longitude.trim())) {
    throw new Error('coordinatesInvalid');
  }
  return parsePoint(latitude, longitude);
};

export function parseTourRouteFile(xml: string, format: RouteFormat): RouteImport {
  if (/<!DOCTYPE/i.test(xml)) return { error: 'routeImportInvalid' };

  const document = new DOMParser().parseFromString(xml, 'application/xml');
  const root = document.documentElement;
  if (root.localName !== format || document.getElementsByTagNameNS('*', 'parsererror').length) {
    return { error: 'routeImportInvalid' };
  }

  if (format === 'kml' && root.getElementsByTagNameNS(kmlExtensionNamespace, 'Track').length) {
    return { error: 'routeImportKmlTrack' };
  }

  const lines =
    format === 'gpx' ? gpxLines(root).filter((line) => line.length > 0) : kmlLines(root);
  if (lines.includes(null)) return { error: 'routeImportInvalid' };
  if (lines.length > 1) return { error: 'routeImportMultiple' };

  const coordinates = lines[0] ?? [];
  if (coordinates.length < 2) return { error: 'routeImportTooFewPoints' };
  if (coordinates.length > maxRoutePoints) return { error: 'routeImportTooManyPoints' };
  try {
    return { points: coordinates.map(parseImportedPoint) };
  } catch {
    return { error: 'routeImportInvalid' };
  }
}

export async function readTourRouteFile(file: File): Promise<RouteImport> {
  const format = file.name.match(/\.(gpx|kml)$/i)?.[1]?.toLowerCase();
  if (format !== 'gpx' && format !== 'kml') return { error: 'routeImportUnsupported' };
  if (file.size > maxRouteFileBytes) return { error: 'routeImportTooLarge' };

  try {
    return parseTourRouteFile(await file.text(), format);
  } catch {
    return { error: 'routeImportInvalid' };
  }
}
