import { z } from 'zod';

export const site = z
  .strictObject({
    network: z.string().trim().min(1).max(128),
    description: z.string().trim().max(2000),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    usage: z.enum(['', 'RA', 'G', 'A', 'AG', 'B', 'VB', 'GB', 'SST', 'FP']).optional(),
    vegetation: z.string().trim().max(250).optional(),
    guidance: z.string().trim().max(600).optional(),
    photo: z
      .enum(['', 'park', 'orchard', 'garden', 'field'])
      .or(z.string().regex(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(?:jpg|png|webp)$/))
      .optional(),
    photoAlt: z.string().trim().max(180).optional(),
    sensor: z.string().trim().max(250).optional(),
    installation: z.string().trim().max(500).optional(),
    maintenance: z.string().trim().max(1000).optional(),
    operation: z.enum(['', 'active', 'service', 'inactive']).optional(),
  })
  .refine((value) => Boolean(value.photo) === Boolean(value.photoAlt));

export const publicSite = z.strictObject({
  Anzeigename: z.string().trim().min(1).max(255),
  latitude: site.shape.latitude,
  longitude: site.shape.longitude,
  Beschreibung: site.shape.description,
  Nutzungsart: z.string().max(32),
  Vegetation: z.string().max(250),
  Messhinweis: z.string().max(600),
  Standortbild: site.shape.photo.unwrap(),
  Bildtext: z.string().max(180),
});
export const baseline = publicSite.extend({
  Anzeigename: publicSite.shape.Anzeigename.or(z.literal('')),
  latitude: site.shape.latitude.or(z.literal('')),
  longitude: site.shape.longitude.or(z.literal('')),
});
export type PublicSite = z.infer<typeof publicSite>;
export function toPublicSite(title: string, payload: unknown): PublicSite {
  const s = site.parse(payload);
  return publicSite.parse({
    Anzeigename: title,
    latitude: s.latitude,
    longitude: s.longitude,
    Beschreibung: s.description,
    Nutzungsart: s.usage ?? '',
    Vegetation: s.vegetation ?? '',
    Messhinweis: s.guidance ?? '',
    Standortbild: s.photo ?? '',
    Bildtext: s.photoAlt ?? '',
  });
}
export function readPublicSite(a: Record<string, unknown>, source: 'device' | 'export' = 'export') {
  const result =
    source === 'device'
      ? baseline.safeParse(
          Object.fromEntries(Object.keys(publicSite.shape).map((k) => [k, a[k] ?? '']))
        )
      : publicSite.strip().safeParse(a);
  return result.success ? result.data : undefined;
}
const measurement = z.strictObject({
  channel: z.string(),
  timestamp: z.number().int().positive(),
  value: z.number().finite(),
  unit: z.enum(['Vol.-%', '°C']),
  depth: z.number().optional(),
  soil: z.string().optional(),
  humus: z.string().optional(),
});
export const device = z.strictObject({
  id: z.string().uuid(),
  label: z.string().max(255),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  editorial: baseline.optional(),
  visible: z.boolean().nullable(),
  values: z.array(measurement),
});
export type Device = z.infer<typeof device>;
export const network = z.strictObject({
  name: z.string().trim().min(1).max(128),
  staleHours: z.number().int().min(1).max(8760),
  interfaceId: z.string().min(1).max(128),
});
export const settings = z.object({
  connection: z.object({ id: z.string(), name: z.string() }).nullable(),
  network: network.nullable(),
});
export const assignment = z
  .object({
    snapshot: device,
    pending: z.boolean().optional(),
    lastExport: z.object({ visible: z.boolean(), timestamp: z.number().positive() }).nullish(),
    writable: z.boolean().optional(),
    observedAt: z.string(),
    staleHours: z.number(),
  })
  .nullable();
export const stationApi = '/api/v1/plugins/measurement-stations/';
