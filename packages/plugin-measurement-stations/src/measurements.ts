import { z } from 'zod';

export const measurement = z.strictObject({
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
