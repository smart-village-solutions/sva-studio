import { it, expect, vi } from 'vitest';
import { candidates, readDevice } from '../src/thingsboard.js';
import { createPluginServerHandlers, type MeasurementHost } from '../src/server.js';
const tenant = crypto.randomUUID();
const id = crypto.randomUUID();
const row = { name: 'Station', id: { id }, tenantId: { id: tenant } };
const read = async (path: string) => {
  if (path.startsWith('device/')) return row;
  if (path.includes('attributes/'))
    return [
      { key: 'map', value: 'false' },
      { key: 'private', value: 'internal' },
    ];
  if (path.includes('timeseries'))
    return {
      Bodenfeuchte_80cm: [{ ts: 42, value: null }],
      Lufttemperatur: [{ ts: 42, value: '0' }],
      private: [{ ts: 45, value: 'internal' }],
    };
  return { data: [row], hasNext: false, totalElements: 1 };
};
it('keeps zero degrees, ignores missing channels and does not coerce map strings', async () => {
  const [device] = await candidates(read, tenant);
  expect(device).toEqual({
    id,
    label: 'Station',
    visible: null,
    values: [{ channel: 'Lufttemperatur', value: 0, timestamp: 42, unit: '°C' }],
  });
  await expect(readDevice(read, crypto.randomUUID(), id)).rejects.toThrow('device_mismatch');
});
it('rejects repeated pages and missing inventory before reading telemetry', async () => {
  const repeated = vi.fn(async () => ({ data: [row], hasNext: true, totalElements: 2 }));
  await expect(candidates(repeated, tenant)).rejects.toThrow('invalid_inventory');
  expect(repeated).toHaveBeenCalledTimes(2);
  await expect(
    candidates(async () => ({ data: [row], hasNext: false, totalElements: 2 }), tenant)
  ).rejects.toThrow('incomplete_inventory');
});
it('does not request secrets without organization and does not expose provider errors', async () => {
  const host: MeasurementHost = {
    connection: vi.fn(async () => {
      throw new Error('confidential response');
    }),
    configured: vi.fn(),
    assign: vi.fn(),
    snapshot: vi.fn(),
    configure: vi.fn(),
    mapState: vi.fn(),
  };
  const handler = createPluginServerHandlers(host)['measurement-stations.configuration'];
  if (!handler) throw new Error('handler missing');
  const context = {
    scope: 'tenant' as const,
    sessionId: 'session',
    actor: { id: 'actor', instanceId: 'tenant', roles: [] },
    pluginId: 'measurement-stations',
    handlerId: 'measurement-stations.configuration',
    request: new Request('https://studio.example'),
    pathParams: {},
  };
  expect((await handler(context)).status).toBe(403);
  expect(host.connection).not.toHaveBeenCalled();
  const response = await handler({ ...context, activeOrganizationId: crypto.randomUUID() });
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain('confidential');
});

it('requires an exact typed change and matching public evidence before closing a pending operation', async () => {
  const operation = crypto.randomUUID();
  const change = { field: 'map', expected: false, target: true } as const;
  const source = {
    id: 'interface',
    name: 'Demo',
    origin: 'http://127.0.0.1:18081',
    read: async (path: string) =>
      path === 'auth/user'
        ? row
        : path.includes('attributes/')
          ? [{ key: 'map', value: true }]
          : read(path),
    change: vi.fn(async () => ({
      operation,
      value: true,
      visible: true,
      timestamp: 123,
      count: 1,
    })),
  };
  const prepare = vi.fn(async () => ({ ...change, operation, deviceId: id, tenant }));
  const assign = vi.fn();
  const host: MeasurementHost = {
    prepare,
    cancel: vi.fn(),
    assign,
    connection: async () => source,
    configured: async () => ({
      interfaceId: source.id,
      tenant,
      origin: source.origin,
      name: 'Demo',
      staleHours: 24,
    }),
    snapshot: vi.fn(),
    configure: vi.fn(),
    mapState: async () => ({ url: source.origin, timestamp: 123, count: 1, visible: false }),
  };
  const handlerId = 'measurement-stations.change';
  const handler = createPluginServerHandlers(host)[handlerId];
  if (!handler) throw new Error('handler missing');
  const call = (value: unknown) =>
    handler({
      scope: 'tenant',
      sessionId: 'session',
      actor: { id: 'actor', instanceId: 'tenant', roles: [] },
      pluginId: 'measurement-stations',
      handlerId,
      pathParams: {},
      activeOrganizationId: crypto.randomUUID(),
      request: new Request('https://studio.example', {
        method: 'POST',
        body: JSON.stringify({ id, revision: 'first', change: value }),
      }),
    });
  expect((await call({ ...change, target: 'true' })).status).toBe(400);
  expect(prepare).not.toHaveBeenCalled();
  expect((await call(change)).status).toBe(503);
  expect(assign).not.toHaveBeenCalled();
  host.mapState = async () => ({ url: source.origin, timestamp: 123, count: 1, visible: true });
  expect((await call(null)).status).toBe(200);
  expect(source.change).toHaveBeenLastCalledWith(expect.objectContaining({ operation }), true);
  expect(assign).toHaveBeenCalledTimes(1);
});
