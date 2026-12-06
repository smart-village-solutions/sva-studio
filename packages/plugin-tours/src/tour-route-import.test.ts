// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';

import { parseRoute } from './tour-coordinates.js';
import { maxRouteFileBytes, parseTourRouteFile, readTourRouteFile } from './tour-route-import.js';

const segment = '<trkseg><trkpt lat="52" lon="13"/><trkpt lat="53" lon="14"/></trkseg>';
const gpx = (contents: string) =>
  `<gpx xmlns="http://www.topografix.com/GPX/1/1">${contents}</gpx>`;
const kml = (contents: string) =>
  `<k:kml xmlns:k="http://www.opengis.net/kml/2.2">${contents}</k:kml>`;
const line = (coordinates: string) =>
  `<k:LineString><k:coordinates>${coordinates}</k:coordinates></k:LineString>`;

describe('tour route file import', () => {
  it('reads an ordered GPX track and ignores waypoints', () => {
    const xml = gpx(`<wpt lat="0" lon="0"/><trk>${segment}</trk>`);
    expect(parseTourRouteFile(xml, 'gpx')).toEqual({ points: parseRoute('52 13\n53 14') });
  });

  it('reads GPX route points when a route is supplied', () => {
    const xml = gpx('<rte><rtept lat="52" lon="13"/><rtept lat="53" lon="14"/></rte>');
    expect(parseTourRouteFile(xml, 'gpx')).toEqual({ points: parseRoute('52 13\n53 14') });
  });

  it('reads a KML LineString in document order and normalizes longitude first', () => {
    const xml = kml(
      `<k:Document><k:Placemark>${line('13,52,4\n14,53')}</k:Placemark></k:Document>`
    );
    expect(parseTourRouteFile(xml, 'kml')).toEqual({ points: parseRoute('52 13\n53 14') });
  });

  it('allows an empty GPX segment alongside one continuous segment', () => {
    expect(parseTourRouteFile(gpx(`<trk><trkseg/>${segment}</trk>`), 'gpx')).toEqual({
      points: parseRoute('52 13\n53 14'),
    });
  });

  it('rejects Google tracks, including mixed KML that would otherwise import partially', () => {
    const track =
      '<gx:Track xmlns:gx="http://www.google.com/kml/ext/2.2"><gx:coord>16 54 0</gx:coord><gx:coord>17 55 0</gx:coord></gx:Track>';
    for (const geometry of [track, line('13,52 14,53') + track]) {
      expect(parseTourRouteFile(kml(`<k:Placemark>${geometry}</k:Placemark>`), 'kml')).toEqual({
        error: 'routeImportKmlTrack',
      });
    }
  });

  it('rejects a KML line with multiple coordinate blocks', () => {
    const xml = kml(
      '<k:LineString><k:coordinates>13,52 14,53</k:coordinates><k:coordinates>16,54 17,55</k:coordinates></k:LineString>'
    );
    expect(parseTourRouteFile(xml, 'kml')).toEqual({ error: 'routeImportInvalid' });
  });

  it('rejects disconnected GPX and KML lines', () => {
    expect(parseTourRouteFile(gpx(`<trk>${segment}${segment}</trk>`), 'gpx')).toEqual({
      error: 'routeImportMultiple',
    });
    expect(parseTourRouteFile(kml(line('13,52 14,53') + line('15,54 16,55')), 'kml')).toEqual({
      error: 'routeImportMultiple',
    });
  });

  it('rejects invalid XML, DTDs, missing coordinates and out-of-range points', () => {
    expect(parseTourRouteFile('<gpx>', 'gpx')).toEqual({ error: 'routeImportInvalid' });
    expect(parseTourRouteFile(`<!DOCTYPE gpx>${gpx('')}`, 'gpx')).toEqual({
      error: 'routeImportInvalid',
    });
    expect(parseTourRouteFile(kml(line('13,52 14,0x37')), 'kml')).toEqual({
      error: 'routeImportInvalid',
    });
    expect(parseTourRouteFile(kml(line('13,52 14,91')), 'kml')).toEqual({
      error: 'routeImportInvalid',
    });
    expect(parseTourRouteFile(kml(line('13,52 14,')), 'kml')).toEqual({
      error: 'routeImportInvalid',
    });
    expect(parseTourRouteFile(kml(line('13,52')), 'kml')).toEqual({
      error: 'routeImportTooFewPoints',
    });
  });

  it('uses the existing route point limit and checks the file size before reading', async () => {
    expect(parseTourRouteFile(kml(line('13,52 '.repeat(10_001))), 'kml')).toEqual({
      error: 'routeImportTooManyPoints',
    });
    await expect(readTourRouteFile(new File([], 'tour.xml'))).resolves.toEqual({
      error: 'routeImportUnsupported',
    });
    const largeFile = new File([new Uint8Array(maxRouteFileBytes + 1)], 'tour.GPX');
    await expect(readTourRouteFile(largeFile)).resolves.toEqual({ error: 'routeImportTooLarge' });
  });
});
