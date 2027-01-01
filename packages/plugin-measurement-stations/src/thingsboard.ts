import { z } from 'zod';
import { readPublicSite, device, type Device } from './measurements.js';

export type ReadSource = (path: string) => Promise<unknown>;
const entity = z.object({
  id: z.object({ id: z.string().uuid() }),
  tenantId: z.object({ id: z.string().uuid() }),
  name: z.string().min(1),
  label: z.string().nullish(),
});
const page = z.object({
  data: z.array(entity).max(100),
  hasNext: z.boolean(),
  totalElements: z.number().int().nonnegative(),
});
const samples = z.record(
  z.string(),
  z.array(
    z.object({
      ts: z.number().int().positive(),
      value: z.union([z.number(), z.string()]).nullish(),
    })
  )
);
const attributes = z.array(z.object({ key: z.string(), value: z.unknown() }));
const depths = [10, 30, 60, 80];
const channels = [...depths.map((depth) => 'Bodenfeuchte_' + depth + 'cm'), 'Lufttemperatur'];
const keys = [
  'Anzeigename',
  'Beschreibung',
  'Nutzungsart',
  'Vegetation',
  'Messhinweis',
  'Standortbild',
  'Bildtext',
  'latitude',
  'longitude',
  'map',
  ...['Bodenart', 'Humusgehalt'].flatMap((key) => [
    key,
    ...depths.map((d) => key + '_' + d + 'cm'),
  ]),
];
const number = (raw: unknown) =>
  typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
const text = (raw: unknown) =>
  typeof raw === 'string' && raw.trim().length <= 64 ? raw.trim() : undefined;

async function readMeasurements(read: ReadSource, row: z.infer<typeof entity>): Promise<Device> {
  const base = 'plugins/telemetry/DEVICE/' + row.id.id + '/values/';
  const a = Object.fromEntries(
    attributes
      .parse(await read(base + 'attributes/SERVER_SCOPE?keys=' + keys.join(',')))
      .map((x) => [x.key, x.value])
  );
  const latest = samples.parse(await read(base + 'timeseries?keys=' + channels.join(',')));
  const values = channels.flatMap((channel) => {
    const sample = latest[channel]?.[0];
    if (!sample || !Number.isFinite(number(sample.value))) return [];
    const depth = depths.find((d) => channel === 'Bodenfeuchte_' + d + 'cm');
    const profile = (key: string) => text(a[key + '_' + depth + 'cm'] ?? a[key]);
    return [
      {
        channel,
        timestamp: sample.ts,
        value: number(sample.value),
        unit: depth ? 'Vol.-%' : '°C',
        ...(depth ? { depth, soil: profile('Bodenart'), humus: profile('Humusgehalt') } : {}),
      },
    ];
  });
  const latitude = number(a.latitude),
    longitude = number(a.longitude);
  const editorial = readPublicSite(
    {
      ...a,
      latitude: a.latitude == null ? '' : latitude,
      longitude: a.longitude == null ? '' : longitude,
    },
    'device'
  );
  return device.parse({
    editorial,
    id: row.id.id,
    label: editorial?.Anzeigename || text(a.Anzeigename) || row.label || row.name,
    values,
    visible: typeof a.map === 'boolean' ? a.map : null,
    ...(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : {}),
  });
}
export async function readDevice(read: ReadSource, tenant: string, id: string) {
  const row = entity.parse(await read('device/' + z.string().uuid().parse(id)));
  if (row.id.id !== id || row.tenantId.id !== tenant) throw new Error('device_mismatch');
  return readMeasurements(read, row);
}
export async function readTenant(read: ReadSource) {
  return z.object({ tenantId: z.object({ id: z.string().uuid() }) }).parse(await read('auth/user'))
    .tenantId.id;
}
export async function candidates(read: ReadSource, tenant: string) {
  const all = new Map<string, z.infer<typeof entity>>();
  let total: number | undefined;
  for (let i = 0; i < 10; i++) {
    const result = page.parse(
      await read('tenant/devices?pageSize=100&page=' + i + '&sortProperty=name&sortOrder=ASC')
    );
    total ??= result.totalElements;
    if (total !== result.totalElements || total > 1000) throw new Error('incomplete_inventory');
    for (const row of result.data) {
      if (row.tenantId.id !== tenant || all.has(row.id.id)) throw new Error('invalid_inventory');
      all.set(row.id.id, row);
    }
    if (!result.hasNext) break;
    if (i === 9 || !result.data.length) throw new Error('incomplete_inventory');
  }
  if (all.size !== total) throw new Error('incomplete_inventory');
  const devices: Device[] = [];
  const rows = [...all.values()];
  for (let i = 0; i < rows.length; i += 4) {
    const batch = await Promise.all(rows.slice(i, i + 4).map((row) => readMeasurements(read, row)));
    devices.push(...batch.filter((d) => d.values.length));
  }
  return devices;
}
