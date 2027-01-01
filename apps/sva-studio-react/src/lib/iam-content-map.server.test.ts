import { describe, expect, it } from 'vitest';
import { gzipSync } from 'node:zlib';
import { groupContent, readContentMapQuery } from './iam-content-map.server.js';

const row = (i: number, longitude: number | string, latitude: number | string) => ({
  id: String(i),
  title: 'Title',
  content_type: 'type' + (i % 5),
  payload_json: { points: [{ longitude, latitude }] },
});
describe('content map', () => {
  it.each([5000, 25000])('bounds the first response for %i points', (size) => {
    const rows = Array.from({ length: size }, (_, i) => row(i, i % 100, ((i * 73) % 997) / 20));
    const result = groupContent(rows, {});
    expect(result.groups.length).toBeLessThanOrEqual(400);
    expect(result.groups.reduce((n, g) => n + g.count, 0)).toBe(size);
    expect(JSON.stringify(result)).not.toContain('Title');
    expect(gzipSync(JSON.stringify(result)).length).toBeLessThan(102400);
  });
  it('keeps global counts and pages coincident locations', () => {
    const rows = [
      ...Array.from({ length: 500 }, (_, i) => row(i, '12', '52')),
      row(502, 0, 0),
      row(503, '', 52),
      row(504, 181, 0),
    ];
    const bounds: [number, number, number, number] = [12, 52, 12, 52];
    const result = groupContent(rows, { bounds });
    expect(result.groups).toEqual([{ cell: 0, bounds, count: 500, type: null }]);
    expect(result.counts.type2).toBe(101);
    expect(groupContent(rows, { bounds, details: 20 }).members).toHaveLength(25);
    expect(groupContent(rows, { bounds, details: 21 }).members).toEqual([]);
  });
  it('selects only the merged cells, even when their bounding box contains another pin', () => {
    const rows = [row(1, 0, 0), row(2, 1, 0), row(3, 0, 1), row(4, 1, 1)];
    const query = readContentMapQuery(
      new URLSearchParams('bounds=0,0,1,1&details=1&cells=0,19,380')
    );
    expect(groupContent(rows, query).members?.map((m) => m.id)).toEqual(['1', '2', '3']);
  });
  it('uses the first valid position once', () => {
    const item = row(1, 180, 90);
    item.payload_json.points.unshift(...row(2, 0, 91).payload_json.points);
    expect(groupContent([item], {}).extent).toEqual([180, 90, 180, 90]);
  });
  it.each([
    'cells=0',
    'bounds=0,0,1,1&details=1&cells=400',
    'bounds=1,2,0,0',
    'bounds=1,0,NaN,2',
    'details=2',
    'bounds=1,2,3,4&details=-1',
  ])('rejects %s', (q) => {
    expect(() => readContentMapQuery(new URLSearchParams(q))).toThrow();
  });
});
