import { it, expect, vi } from 'vitest';
import { toPublicSite } from '../src/measurements.js';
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
    editorial: expect.objectContaining({ Anzeigename: '', latitude: '', longitude: '' }),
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
    networkOrganization: vi.fn(async () => null),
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
  expect((await handler({ ...context, collectionScope: 'all' })).status).toBe(403);
  const owner = crypto.randomUUID();
  host.networkOrganization = vi.fn(async () => owner);
  for (const activeOrganizationId of [undefined, crypto.randomUUID()]) {
    await handler({ ...context, collectionScope: 'all', activeOrganizationId });
    expect(host.configured).toHaveBeenLastCalledWith({
      instance: 'tenant', org: owner, subject: 'actor', tenantWide: true,
    });
  }
  expect((await handler({ ...context, collectionScope: 'organization' })).status).toBe(403);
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
    networkOrganization: vi.fn(async () => null),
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

function pilot() {
  const network = { name: 'Pilot', interfaceId: 'interface', staleHours: 24 };
  const origin = 'https://demo.example';
  const source = {
    id: network.interfaceId,
    name: 'Wasserkarte',
    origin,
    read: vi.fn(async (path: string): Promise<unknown> => {
      if (path === 'auth/user') return row;
      if (path.includes('attributes/'))
        return Object.entries({
          latitude: 52,
          longitude: '12',
          Anzeigename: 'Park',
          Bodenart: 'Ss',
          Bodenart_30cm: 'Sl3',
          Humusgehalt: 'h2',
          map: true,
        }).map(([key, value]) => ({ key, value }));
      if (path.includes('timeseries'))
        return {
          Bodenfeuchte_30cm: [{ ts: 42, value: 14 }],
          Bodenfeuchte_10cm: [{ ts: 42, value: 0 }],
        };
      return read(path);
    }),
    change: vi.fn(),
  };
  const binding = { ...network, origin, tenant };
  const host: MeasurementHost = {
    networkOrganization: vi.fn(async () => null),
    configured: async () => binding,
    configure: vi.fn(),
    connection: async () => source,
    snapshot: async () => ({ pending: false }),
    assign: vi.fn(),
    mapState: async () => ({ url: origin, visible: true, count: 3, timestamp: 200 }),
    cancel: vi.fn(),
    prepare: vi.fn(async () => ({
      deviceId: id,
      tenant,
      operation: 'op',
      field: 'Bodenart_30cm' as const,
      expected: 'Ss',
      target: 'Sl3',
    })),
  };
  const run = async (name: string, input?: unknown) => {
    const handlerId = 'measurement-stations.' + name;
    const handler = createPluginServerHandlers(host)[handlerId];
    if (!handler) throw Error('missing handler');
    const response = await handler({
      handlerId,
      scope: 'tenant',
      actor: { id: 'actor', instanceId: 'test', roles: [] },
      sessionId: 'session',
      pluginId: 'measurement-stations',
      activeOrganizationId: 'org',
      pathParams: {},
      request: new Request(
        'https://studio.example/?id=' + id,
        input ? { method: 'POST', body: JSON.stringify(input) } : {}
      ),
    });
    return { status: response.status, ...(await response.json()) };
  };
  return { network, host, source, binding, run };
}
const bindInput = { id, deviceId: id, revision: 'first' };
it('checks the interface before configuration and never returns connection secrets', async () => {
  const { run, network, host, binding } = pilot();
  expect(await run('configuration')).toEqual({
    status: 200,
    data: { network, connection: { id: 'interface', name: 'Wasserkarte' } },
  });
  expect((await run('saveSettings', { ...network, interfaceId: 'other' })).status).toBe(409);
  expect(host.configure).not.toHaveBeenCalled();
  expect(await run('saveSettings', network)).toEqual({ status: 200, data: network });
  expect(host.configure).toHaveBeenCalledWith(expect.objectContaining({ org: 'org' }), binding);
  expect((await run('mapState')).data).toMatchObject({ network: 'Pilot', count: 3 });
  host.mapState = async () => null;
  expect((await run('mapState')).data).toBeNull();
  host.configured = async () => null;
  host.connection = async () => null;
  expect((await run('mapState')).data).toBeNull();
  expect((await run('configuration')).data).toEqual({ connection: null, network: null });
  expect((await run('devices')).status).toBe(409);
  expect((await run('bind', bindInput)).status).toBe(409);
});
it('binds only the configured tenant and preserves depth overrides and coordinates', async () => {
  const { run, source, host, binding } = pilot();
  const inventory = await run('devices');
  expect(inventory.data.devices).toMatchObject([
    {
      label: 'Park',
      latitude: 52,
      longitude: 12,
      values: [
        { soil: 'Ss', value: 0 },
        { soil: 'Sl3', value: 14 },
      ],
    },
  ]);
  expect((await run('bind', bindInput)).data).toEqual(inventory.data.devices[0]);
  expect(host.assign).toHaveBeenCalledWith(
    expect.anything(),
    binding,
    id,
    'first',
    inventory.data.devices[0]
  );
  expect((await run('snapshot')).data).toEqual({ pending: false });
  source.read.mockResolvedValueOnce({ tenantId: { id: crypto.randomUUID() } });
  expect((await run('bind', bindInput)).status).toBe(409);
  source.origin = 'https://other.example';
  expect((await run('devices')).status).toBe(409);
  expect(host.assign).toHaveBeenCalledTimes(1);
});
it('checks soil readback and cancels only explicitly rejected operations', async () => {
  const { host, run, source } = pilot();
  const input = {
    id,
    revision: 'first',
    change: { field: 'Bodenart_30cm', expected: 'Ss', target: 'Sl3' },
  };
  const receipt = { operation: 'op', value: 'Sl3', visible: true, count: 3, timestamp: 199 };
  source.change
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce({ ...receipt, operation: 'stale' })
    .mockResolvedValueOnce({ ...receipt, timestamp: 201 })
    .mockResolvedValue(receipt);
  expect((await run('change', input)).status).toBe(409);
  expect((await run('change', input)).status).toBe(503);
  expect((await run('change', input)).status).toBe(503);
  expect(host.cancel).toHaveBeenCalledTimes(1);
  expect(host.assign).not.toHaveBeenCalled();
  expect((await run('change', input)).data).toEqual(receipt);
  expect(host.assign).toHaveBeenCalledOnce();
  delete host.prepare;
  expect((await run('change', input)).status).toBe(403);
});

it('publishes the saved public fields only after device and visible export agree', async () => {
  const { run, host, source } = pilot();
  const target = toPublicSite('Park', {
    network: 'Pilot',
    description: '',
    latitude: 52,
    longitude: 12,
    maintenance: 'internal',
  });
  expect(JSON.stringify(target)).not.toContain('internal');
  const change = {
    field: 'editorial' as const,
    target,
    expected: { ...target, longitude: '' as const, Anzeigename: '' },
  };
  const send = () => run('change', { id, revision: 'r1', change });
  host.prepare = async () => ({ ...change, operation: 'op', deviceId: id, tenant });
  source.change.mockResolvedValue({
    operation: 'op',
    value: target,
    visible: true,
    timestamp: 200,
    count: 3,
  });
  expect((await send()).status).toBe(503);
  expect(host.assign).not.toHaveBeenCalled();
  host.mapState = async () => ({
    url: source.origin,
    editorial: target,
    visible: true,
    timestamp: 200,
    count: 3,
  });
  expect((await send()).status).toBe(200);
  expect(host.assign).toHaveBeenCalledOnce();
  expect(
    (
      await run('change', {
        id,
        revision: 'r1',
        change: { ...change, target: { ...target, maintenance: 'private' } },
      })
    ).status
  ).toBe(400);
});
