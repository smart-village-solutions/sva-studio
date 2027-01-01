import type {
  ContentBounds,
  ContentGroup,
  ContentMapQuery,
  ContentMapResult,
} from './iam-api-content-types.js';
import { InvalidContentListQueryError } from './iam-content-list-api.shared.js';
import type { ProjectionRow } from './iam-content-list-projection-model.server.js';

export const readContentMapQuery = (params: URLSearchParams): ContentMapQuery => {
  const details = params.has('details') ? Number(params.get('details')) : undefined;
  if (!params.has('bounds') && details === undefined) return {};
  const values = params.get('bounds')?.split(',') ?? [];
  const [west, south, east, north] = values.map(Number);
  if (
    values.length !== 4 ||
    values.some((v) => !v.trim() || !Number.isFinite(Number(v))) ||
    west < -180 ||
    east > 180 ||
    south < -90 ||
    north > 90 ||
    west > east ||
    south > north ||
    (details !== undefined && (!Number.isSafeInteger(details) || details < 1))
  ) {
    throw new InvalidContentListQueryError();
  }
  return { bounds: [west, south, east, north], details };
};

const coordinate = (value: unknown) =>
  typeof value === 'number'
    ? value
    : typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim())
      ? Number(value)
      : NaN;

const position = (payload: unknown) => {
  if (!payload || typeof payload !== 'object') return;
  const { points } = payload as Record<string, unknown>;
  if (!Array.isArray(points)) return;
  for (const geo of points) {
    const x = coordinate(geo?.longitude);
    const y = coordinate(geo?.latitude);
    if (Math.abs(x) <= 180 && Math.abs(y) <= 90) return { x, y };
  }
};

const extend = (b: ContentBounds, x: number, y: number) => {
  b[0] = Math.min(b[0], x);
  b[1] = Math.min(b[1], y);
  b[2] = Math.max(b[2], x);
  b[3] = Math.max(b[3], y);
};

type MapRow = Pick<
  ProjectionRow,
  'id' | 'resolved_content_id' | 'title' | 'content_type' | 'payload_json'
>;
export const groupContent = (rows: readonly MapRow[], query: ContentMapQuery): ContentMapResult => {
  const counts = new Map<string, number>();
  const points = [];
  let extent: ContentBounds | undefined;
  const area = query.bounds;
  for (const row of rows) {
    const point = position(row.payload_json);
    if (!point) continue;
    const { x, y } = point;
    const type = row.content_type;
    counts.set(type, (counts.get(type) ?? 0) + 1);
    extent ??= [x, y, x, y];
    extend(extent, x, y);
    if (area && (x < area[0] || y < area[1] || x > area[2] || y > area[3])) continue;
    const id = type === 'projects.project' ? (row.resolved_content_id ?? row.id) : row.id;
    points.push({ x, y, type, id, title: row.title });
  }
  const result: ContentMapResult = {
    total: rows.length,
    counts: Object.fromEntries(counts),
    extent,
    groups: [],
    matching: points.length,
  };
  if (query.details) {
    const offset = (query.details - 1) * 25;
    result.members = points
      .sort((a, b) => a.type.localeCompare(b.type) || a.id.localeCompare(b.id))
      .slice(offset, offset + 25)
      .map(({ id, type, title }) => ({ id, type, title }));
    return result;
  }
  if (!extent) return result;
  const [w, s, e, n] = area ?? extent;
  const cells = new Map<number, ContentGroup>();
  // Inclusive outer edges must stay inside the 20 x 20 grid.
  const index = (v: number, min: number, max: number) =>
    max === min ? 0 : Math.min(19, Math.floor((20 * (v - min)) / (max - min)));
  for (const { x, y, type, id } of points) {
    const key = index(y, s, n) * 20 + index(x, w, e);
    const group = cells.get(key);
    if (!group) {
      cells.set(key, { bounds: [x, y, x, y], count: 1, type, id });
    } else {
      extend(group.bounds, x, y);
      group.count++;
      delete group.id;
      if (group.type !== type) group.type = null;
    }
  }
  result.groups = [...cells.values()];
  return result;
};
