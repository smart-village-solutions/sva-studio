import type { GeoJSONSourceSpecification } from 'maplibre-gl';
import { z } from 'zod';
import { constructionSiteGeometrySchema } from './construction-sites.geometry.js';

export const CONSTRUCTION_SITES_TYPE = 'construction-sites.construction-site' as const;
export const CONSTRUCTION_SITES_GENERIC_TYPE = 'ConstructionSite' as const;
const sourceIndex = z.number().int().nonnegative().max(10000).optional();
const text = z.string().max(100000);
const coordinate = (min: number, max: number) => z.number().finite().min(min).max(max).nullable();
export const constructionSiteDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  });
const mediaSchema = z
  .object({
    sourceIndex,
    contentType: z.enum(['image', 'audio', 'video', 'logo', 'attachement']),
    hostMediaAssetId: z.string().uuid().optional(),
    sourceUrl: z
      .object({
        url: z
          .string()
          .url()
          .refine((value) => /^https?:\/\//i.test(value)),
        description: z.string().max(2000),
      })
      .strict(),
    captionText: z.string().max(10000),
    copyright: z.string().max(2000),
  })
  .strict();

export const constructionSiteInputSchema = z
  .object({
    title: z.string().trim().min(1).max(500),
    direction: z.string().max(2000),
    cause: z.string().max(10000),
    restrictions: z
      .array(z.object({ sourceIndex, description: z.string().max(10000) }).strict())
      .max(100),
    contentBlocks: z.array(z.object({ sourceIndex, body: text }).strict()).max(100),
    dates: z
      .array(z.object({ sourceIndex, dateStart: z.string(), dateEnd: z.string() }).strict())
      .min(1)
      .max(100),
    locations: z
      .array(
        z
          .object({
            sourceIndex,
            name: z.string().max(2000),
            latitude: coordinate(-90, 90),
            longitude: coordinate(-180, 180),
          })
          .strict()
      )
      .max(100),
    categories: z.array(z.object({ name: z.string().trim().min(1).max(1000) }).strict()).max(100),
    mediaContents: z.array(mediaSchema).max(100),
    visible: z.boolean(),
    geometry: constructionSiteGeometrySchema.nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    value.dates.forEach((date, index) => {
      for (const key of ['dateStart', 'dateEnd'] as const) {
        if ((index === 0 || date[key]) && !constructionSiteDateSchema.safeParse(date[key]).success)
          ctx.addIssue({ code: 'custom', path: ['dates', index, key], message: 'invalid_date' });
      }
      if (date.dateStart && date.dateEnd && date.dateEnd < date.dateStart)
        ctx.addIssue({
          code: 'custom',
          path: ['dates', index, 'dateEnd'],
          message: 'invalid_date_range',
        });
    });
    value.locations.forEach((location, index) => {
      if ((location.latitude === null) !== (location.longitude === null))
        ctx.addIssue({
          code: 'custom',
          path: ['locations', index, 'latitude'],
          message: 'incomplete_coordinates',
        });
    });
    for (const key of [
      'contentBlocks',
      'dates',
      'locations',
      'restrictions',
      'mediaContents',
    ] as const) {
      const indices = value[key].flatMap((item) =>
        item.sourceIndex === undefined ? [] : [item.sourceIndex]
      );
      if (new Set(indices).size !== indices.length)
        ctx.addIssue({ code: 'custom', path: [key], message: 'duplicate_source_index' });
    }
  });

export type ConstructionSiteInput = z.infer<typeof constructionSiteInputSchema>;
export type ConstructionSiteSourcePreview = Readonly<{
  geometry?: Readonly<{
    data: Exclude<GeoJSONSourceSpecification['data'], string>;
    bounds: [number, number, number, number];
  }>;
  periods: readonly string[];
  dateRanges?: readonly {
    dateStart: string;
    dateEnd: string;
    timeStart?: string;
    timeEnd?: string;
  }[];
  restrictions: readonly string[];
  links: readonly { url: string; description?: string }[];
  attribution?: string;
}>;
export type ConstructionSiteRecord = Readonly<{
  id: string;
  genericType: 'ConstructionSite';
  title: string;
  visible: boolean;
  updatedAt: string;
  input: ConstructionSiteInput;
  contentFingerprint: string;
  sourcePreview?: ConstructionSiteSourcePreview;
  writeBlockedReason?: string;
  reconciliationRequired?: boolean;
  dataProvider?: Readonly<{ id: string; name?: string }>;
}>;
export type ConstructionSiteListItem = Pick<
  ConstructionSiteRecord,
  'id' | 'genericType' | 'title' | 'visible' | 'updatedAt' | 'dataProvider'
> &
  Readonly<{
    input: Pick<ConstructionSiteInput, 'dates' | 'categories'> & {
      locations: readonly Pick<ConstructionSiteInput['locations'][number], 'name'>[];
    };
  }>;
export type ConstructionSiteList = Readonly<{
  data: readonly ConstructionSiteListItem[];
  pagination: Readonly<{ page: number; pageSize: number; hasNextPage: boolean; total: number }>;
}>;
export type ConstructionSiteTemporalState = 'planned' | 'ongoing' | 'ended' | 'incomplete';
export function constructionSiteTemporalState(
  date: Readonly<{ dateStart: string; dateEnd: string }> | undefined,
  today: string
): ConstructionSiteTemporalState {
  if (
    !date ||
    !constructionSiteDateSchema.safeParse(date.dateStart).success ||
    !constructionSiteDateSchema.safeParse(date.dateEnd).success ||
    date.dateEnd < date.dateStart
  )
    return 'incomplete';
  if (date.dateStart > today) return 'planned';
  return date.dateEnd < today ? 'ended' : 'ongoing';
}
export function createConstructionSiteDefaults(today: string): ConstructionSiteInput {
  return {
    title: '',
    direction: '',
    cause: '',
    restrictions: [],
    contentBlocks: [{ body: '' }],
    dates: [{ dateStart: today, dateEnd: today }],
    locations: [],
    categories: [],
    mediaContents: [],
    visible: false,
  };
}
