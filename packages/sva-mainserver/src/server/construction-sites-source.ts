/** Projects source information for the detail view, outside the construction-site write contract. */
import { z } from 'zod';
import type { IamProjectedConstructionSiteFields } from '@sva/core';
import type { RawRecord } from './vouchers-snapshot.js';

const position = z
  .tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-90).max(90)])
  .rest(z.number().finite())
  .transform(([lng, lat]): [number, number] => [lng, lat]);
const line = z.array(position).min(2).max(5000);
const ring = line.min(4).refine((points) => {
  const first = points[0];
  const last = points[points.length - 1];
  return first?.[0] === last?.[0] && first?.[1] === last?.[1];
});
const polygon = z.array(ring).min(1).max(100);
const geometry = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Point'), coordinates: position }),
  z.object({ type: z.literal('LineString'), coordinates: line }),
  z.object({ type: z.literal('MultiLineString'), coordinates: z.array(line).min(1).max(100) }),
  z.object({ type: z.literal('Polygon'), coordinates: polygon }),
  z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(polygon).min(1).max(100) }),
]);
const feature = z.object({ type: z.literal('Feature'), geometry });
const sourceGeometry = z.union([
  geometry.transform((shape) => [shape]),
  feature.transform(({ geometry: shape }) => [shape]),
  z
    .object({ type: z.literal('FeatureCollection'), features: z.array(feature).min(1).max(100) })
    .transform(({ features }) => features.map(({ geometry: shape }) => shape)),
]);

function readGeometry(value: unknown) {
  const parsed = sourceGeometry.safeParse(value);
  if (!parsed.success) return undefined;
  const points = parsed.data.flatMap((shape) => {
    switch (shape.type) {
      case 'Point':
        return [shape.coordinates];
      case 'LineString':
        return shape.coordinates;
      case 'MultiLineString':
      case 'Polygon':
        return shape.coordinates.flat();
      case 'MultiPolygon':
        return shape.coordinates.flat(2);
    }
  });
  if (points.length > 10_000) return undefined;
  const bounds = points.reduce<[number, number, number, number]>(
    ([west, south, east, north], [lng, lat]) => [
      Math.min(west, lng),
      Math.min(south, lat),
      Math.max(east, lng),
      Math.max(north, lat),
    ],
    [Infinity, Infinity, -Infinity, -Infinity]
  );
  return {
    data: {
      type: 'FeatureCollection' as const,
      features: parsed.data.map((shape) => ({
        type: 'Feature' as const,
        geometry: shape,
        properties: {},
      })),
    },
    bounds,
  };
}

const sourceText = z.string().trim().min(1).max(10_000);
const sourceTime = z.iso.time().optional().catch(undefined);
const dateRange = z
  .object({
    dateStart: z.iso.date(),
    dateEnd: z.iso.date(),
    timeStart: sourceTime,
    timeEnd: sourceTime,
  })
  .refine(({ dateStart, dateEnd }) => dateStart <= dateEnd);
const link = z.object({
  url: z.url({ protocol: /^https?$/ }).max(2048),
  description: sourceText.optional().catch(undefined),
});
const rows = (value: unknown): RawRecord[] =>
  Array.isArray(value)
    ? value.filter((row) => row && typeof row === 'object' && !Array.isArray(row))
    : [];
const listFieldText = (value: unknown): string => typeof value === 'string' ? value : '';

export function mapConstructionSiteListFields(source: RawRecord): IamProjectedConstructionSiteFields {
  const [date] = rows(source.dates);
  return {
    location: listFieldText(rows(source.locations)[0]?.name),
    dateStart: listFieldText(date?.dateStart),
    dateEnd: listFieldText(date?.dateEnd),
    categoryNames: rows(source.categories).map(({ name }) => listFieldText(name)).filter(Boolean),
  };
}
const texts = (values: unknown[]): string[] => [
  ...new Set(values.flatMap((value) => sourceText.safeParse(value).data ?? [])),
];

function readDateRanges(dates: readonly RawRecord[], lbvPeriod: string | undefined) {
  return dates.flatMap((date, index) =>
    sourceText.safeParse(date.timeDescription).success || (index === 0 && lbvPeriod)
      ? []
      : (dateRange.safeParse(date).data ?? [])
  );
}

export function readConstructionSiteSource(value: RawRecord, payload: RawRecord) {
  const importedGeometry = readGeometry(payload.geometry);
  const lbv = z.record(z.string(), z.unknown()).safeParse(payload.lbv).data ?? {};
  const dates = rows(value.dates);
  const lbvPeriod = sourceText.safeParse(lbv.Dauer_der_Bauphase ?? lbv.DAUER_DER_BAUPHASE).data;
  const lbvRestriction = sourceText.safeParse(
    lbv.Verkehrseinschränkung ?? lbv.VERKEHRSEINSCHRÄNKUNG
  ).data;
  const periods = texts([...dates.map((date) => date.timeDescription), lbvPeriod]);
  const restrictions = texts([
    ...rows(payload.restrictions).map((restriction) => restriction.description),
    lbvRestriction,
  ]);
  const links = rows(value.webUrls).flatMap((url) => link.safeParse(url).data ?? []);
  const dateRanges = readDateRanges(dates, lbvPeriod);
  const hasImportMetadata =
    payload.geometry != null ||
    sourceText.safeParse(payload.source).success ||
    Boolean(lbvRestriction);
  const hasStructuredSourceDetails =
    dateRanges.some(({ timeStart, timeEnd }) => timeStart || timeEnd) ||
    (hasImportMetadata && (dateRanges.length > 0 || restrictions.length > 0));
  if (!importedGeometry && !periods.length && !links.length && !hasStructuredSourceDetails)
    return undefined;

  return {
    ...(importedGeometry ? { geometry: importedGeometry } : {}),
    ...(dateRanges.length ? { dateRanges } : {}),
    periods,
    restrictions,
    links,
    ...(payload.source === 'lbv-sh' ? { attribution: '© Geokompetenz/LVermGeo SH/CC BY 4.0' } : {}),
  };
}
