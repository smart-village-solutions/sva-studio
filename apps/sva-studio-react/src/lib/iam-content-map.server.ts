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
  const cells = params.get('cells')?.split(',');
  if (
    cells &&
    (!details ||
      cells.length > 400 ||
      cells.some((cell) => !/^\d{1,3}$/.test(cell) || Number(cell) > 399))
  )
    throw new InvalidContentListQueryError();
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
  return {
    bounds: [west, south, east, north],
    details,
    ...(cells ? { cells: cells.map(Number) } : {}),
  };
};

const coordinate = (value: unknown) =>
  typeof value === 'number'
    ? value
    : typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim())
      ? Number(value)
      : NaN;

const position = (payload: unknown) => {
  if (!payload || typeof payload !== 'object') return;
  const { points: alternatives, mapPosition } = payload as Record<string, unknown>;
  const points = mapPosition ? [mapPosition] : alternatives;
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
  if (!extent && !area) return result;
  const [w, s, e, n] = area ?? extent!;
  const cells = new Map<number, ContentGroup>();
  const index = (v: number, min: number, max: number) =>
    max === min ? 0 : Math.min(19, Math.floor((20 * (v - min)) / (max - min)));
  const cellFor = (x: number, y: number) => index(y, s, n) * 20 + index(x, w, e);
  if (query.details) {
    const keys = new Set(query.cells);
    const members = keys.size ? points.filter(({ x, y }) => keys.has(cellFor(x, y))) : points;
    result.matching = members.length;
    const offset = (query.details - 1) * 25;
    result.members = members
      .sort((a, b) => a.type.localeCompare(b.type) || a.id.localeCompare(b.id))
      .slice(offset, offset + 25)
      .map(({ id, type, title }) => ({ id, type, title }));
    return result;
  }
  for (const { x, y, type, id } of points) {
    const key = cellFor(x, y);
    const group = cells.get(key);
    if (!group) {
      cells.set(key, { cell: key, bounds: [x, y, x, y], count: 1, type, id });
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

// Keep competing scopes together until selectProjectionRows has chosen the winner.
// Legacy positions and local project bindings still use the shared JS resolution.
export function mapProjectionSql(from: string, query: ContentMapQuery, params: unknown[]) {
  let restriction = '';
  if (query.bounds) {
    const [west, south, east, north] = query.bounds.map(
      (value) => '$' + params.push(value) + '::float8'
    );
    restriction = `WHERE source_system <> 'mainserver' OR content_type = 'projects.project'
      OR (source_entity_type,source_entity_id) IN (
        SELECT source_entity_type,source_entity_id FROM iam.content_list_projection
        WHERE instance_id=$1 AND source_system='mainserver'
        GROUP BY source_entity_type,source_entity_id HAVING count(*)>1
      )
      OR CASE WHEN jsonb_typeof(payload_json #> '{mapPosition,longitude}')='number'
        AND jsonb_typeof(payload_json #> '{mapPosition,latitude}')='number'
      THEN (payload_json #>> '{mapPosition,longitude}')::float8 BETWEEN ${west} AND ${east}
        AND (payload_json #>> '{mapPosition,latitude}')::float8 BETWEEN ${south} AND ${north}
      ELSE TRUE END`;
  }
  return `WITH visible AS (
    SELECT projection.id,projection.content_type,projection.organization_id,projection.owner_user_id,
      projection.owner_organization_id,projection.updated_at::text,projection.credential_source,
      projection.authorization_mode,projection.source_system,projection.source_entity_type,
      projection.source_entity_id,owner_reference.content_id AS resolved_content_id,
      projection.title, projection.payload_json
    ${from}
  )
  SELECT id,content_type,organization_id,owner_user_id,owner_organization_id,updated_at,credential_source,
    authorization_mode,source_system,source_entity_type,source_entity_id,resolved_content_id,title,
    jsonb_build_object(
    'mapPosition', CASE WHEN content_type='measurement-stations.station'
      THEN jsonb_build_object('latitude',payload_json->'latitude','longitude',payload_json->'longitude')
      ELSE payload_json->'mapPosition' END,
    'points', CASE WHEN payload_json ? 'mapPosition' THEN '[]'::jsonb
      ELSE jsonb_path_query_array(payload_json, 'lax $.addresses[*].geoLocation')
      || jsonb_path_query_array(payload_json, 'lax $.location.geoLocation')
      || jsonb_path_query_array(payload_json, 'lax $.locations[*].geoLocation') END,
    'jobList', payload_json -> 'jobList',
    'constructionSiteList', payload_json -> 'constructionSiteList',
    'staticPageVariant', payload_json -> 'staticPageVariant'
  ) AS payload_json
  FROM visible ${restriction}`;
}
