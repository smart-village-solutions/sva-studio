// @vitest-environment node
import {toPublicSite} from '@sva/plugin-measurement-stations/server';
import { randomUUID } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import { measurementHost as host, readStationHealth } from './measurement-stations.server.js';

const io = vi.hoisted(() => ({
  query: vi.fn(),
  load: vi.fn(),
  audit: vi.fn(),
  transport: vi.fn(),
  secret: vi.fn(),
}));
vi.mock('./instance-interface-record-mapping.server.js', () => ({ parseSecretConfig: io.secret }));
vi.mock('./instance-interface-record-helpers.server.js', () => ({
  buildSecretCiphertext: vi.fn(),
}));
vi.mock('@sva/server-runtime', () => ({ fetchPublicHttps: io.transport }));
vi.mock('@sva/auth-runtime/plugin-server-host', () => ({
  pluginServerHost: {
    withInstanceDb: async (
      _instance: string,
      run: (db: { query: typeof io.query }) => Promise<unknown>
    ) => run({ query: io.query }),
    insertActivityLog: io.audit,
    loadDefaultExternalInterfaceRecord: io.load,
  },
}));
const scope = { instance: 'de-teststadt-dev', org: randomUUID(), subject: 'actor' };
const id = randomUUID(),
  origin = 'https://wasserkarte.smartspeechflow.de';
const binding = {
  origin,
  interfaceId: 'source',
  name: 'Pilot',
  tenant: randomUUID(),
  staleHours: 24,
};
const source = {
  id: 'source',
  displayName: 'Pilot',
  instanceId: scope.instance,
  enabled: true,
  typeKey: 'thingsboard',
  ownerKind: 'host',
  baseUrl: origin,
};
const snapshot = {
  id: randomUUID(),
  label: 'Park',
  visible: false,
  values: [
    {
      channel: 'Bodenfeuchte_30cm',
      value: 13,
      soil: 'Ss',
      depth: 30,
      timestamp: 123,
      unit: 'Vol.-%' as const,
    },
  ],
};
const patch = { field: 'map', expected: false, target: true } as const;
const command = {
  ...patch,
  deviceId: snapshot.id,
  operation: randomUUID(),
  tenant: binding.tenant,
};
const row = { device_id: snapshot.id, pending_change: null, snapshot };
const result = (...rows: unknown[]) => ({ rows, rowCount: rows.length });
const ok = result({ id: 'member' }),
  empty = result();
const cache = {
  deviceCacheTimestamp: 123,
  deviceCount: 1,
  devices: [{ id: snapshot.id, attributes: { map: true } }],
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('SVA_PUBLIC_BASE_URL', 'https://studio-dev.smart-village.app');
  vi.stubEnv('SVA_DEPLOYMENT_ENVIRONMENT', 'development');
  io.query.mockResolvedValue(ok);
  io.load.mockResolvedValue(source);
  io.secret.mockReturnValue({ apiKey: 'fixture' });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it('rejects inaccessible and mismatched sources before any outgoing request', async () => {
  io.query.mockResolvedValueOnce(empty);
  expect(await host.connection(scope)).toBeNull();
  expect(io.load).not.toHaveBeenCalled();
  for (const override of [
    { enabled: false },
    { instanceId: 'other' },
    { typeKey: 'other' },
    { ownerKind: 'plugin' },
    { baseUrl: '' },
    { baseUrl: 'https://other.invalid' },
  ]) {
    io.load.mockResolvedValueOnce({ ...source, ...override });
    expect(await host.connection(scope)).toBeNull();
  }
  expect(io.secret).not.toHaveBeenCalled();
  io.secret.mockReturnValueOnce({});
  expect(await host.connection(scope)).toBeNull();
  expect(io.transport).not.toHaveBeenCalled();
});
it('restricts authenticated requests and treats only explicit rejection as cancellation', async () => {
  const api = await host.connection(scope);
  if (!api?.change) throw Error('missing demo connection');
  for (const path of ['admin/users', 'tenant/devices?x=..'])
    await expect(api.read(path)).rejects.toThrow('invalid_source_path');
  expect(io.transport).not.toHaveBeenCalled();
  io.transport.mockResolvedValueOnce(Response.json({ tenantId: 'demo' }));
  expect(await api.read('auth/user')).toEqual({ tenantId: 'demo' });
  expect(String(io.transport.mock.calls[0][0])).toBe(origin + '/api/auth/user');
  expect(io.transport.mock.calls[0][1]).toMatchObject({
    redirect: 'error',
    headers: { 'X-Authorization': 'ApiKey fixture' },
  });
  io.transport
    .mockResolvedValueOnce(Response.json({ error: 'rejected' }, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ operation: command.operation }));
  expect(await api.change(command, false)).toBe(false);
  expect(await api.change(command, true)).toEqual({ operation: command.operation });
  expect(io.transport.mock.calls.slice(1).map((call) => call[0])).toEqual([
    origin + '/studio/change',
    origin + '/studio/status',
  ]);
  for (const response of [
    new Response(null),
    new Response('failed', { status: 500 }),
    new Response(new Uint8Array(1048577)),
  ]) {
    io.transport.mockResolvedValueOnce(response);
    await expect(api.read('auth/user')).rejects.toThrow();
  }
});
it('validates compressed and plain map caches before reporting visibility', async () => {
  io.transport
    .mockResolvedValueOnce(new Response(gzipSync(JSON.stringify(cache))))
    .mockResolvedValueOnce(Response.json(cache));
  expect(await host.mapState(scope, snapshot.id)).toEqual({
    url: origin,
    count: 1,
    visible: true,
    timestamp: 123,
  });
  expect(await host.mapState(scope)).toEqual({ url: origin, count: 1, timestamp: 123 });
  const editorial = toPublicSite('Park', { network: 'Pilot', description: 'Demo', latitude: 52, longitude: 12 });
  io.transport.mockResolvedValueOnce(Response.json({
    ...cache, devices: [{id: snapshot.id, attributes: {map: true, ...editorial, Bodenart: 'Ss'}}],
  }));
  expect(await host.mapState(scope, snapshot.id)).toMatchObject({editorial,visible:true});
  for (const data of [
    {},
    { ...cache, deviceCount: 0 },
    { ...cache, deviceCount: 2, devices: [...cache.devices, ...cache.devices] },
  ]) {
    io.transport.mockResolvedValueOnce(Response.json(data));
    expect(await host.mapState(scope)).toEqual({ url: origin });
  }
  io.load.mockResolvedValueOnce(null);
  expect(await host.mapState(scope)).toEqual({ url: origin });
  vi.stubEnv('SVA_WATER_MAP_INSTANCE_ID', 'demo');
  const local = { ...scope, instance: 'demo' };
  vi.stubEnv('SVA_WATER_MAP_ORIGIN', 'http://example.test');
  expect(await host.mapState(local)).toBeNull();
  vi.stubEnv('SVA_WATER_MAP_ORIGIN', 'https://example.test');
  io.transport.mockResolvedValueOnce(Response.json(cache));
  expect(await host.mapState(local, id)).toMatchObject({ count: 1, visible: false });
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('SVA_WATER_MAP_ORIGIN', 'http://127.0.0.1:18081');
  vi.stubGlobal('fetch', io.transport);
  io.transport.mockResolvedValueOnce(Response.json(cache));
  expect(await host.mapState(local)).toMatchObject({ count: 1 });
});
it('keeps configuration, detail and health scoped and audits successful configuration', async () => {
  io.query.mockResolvedValueOnce(empty).mockResolvedValueOnce(result(binding));
  expect(await host.configured(scope)).toBeNull();
  expect(await host.configured(scope)).toEqual(binding);
  io.query.mockResolvedValueOnce(empty).mockResolvedValueOnce(empty);
  await expect(host.configure(scope, binding)).rejects.toThrow('assignment_conflict');
  expect(io.audit).not.toHaveBeenCalled();
  await host.configure(scope, binding);
  expect(io.audit).toHaveBeenCalledOnce();
  io.query.mockResolvedValueOnce(empty).mockResolvedValueOnce(result({ snapshot }));
  expect(await host.snapshot(scope, id)).toBeNull();
  expect(await host.snapshot(scope, id)).toEqual({ snapshot });
  expect(io.query.mock.calls.at(-1)?.[1]).toEqual([
    scope.instance,
    scope.org,
    scope.subject,
    id,
    origin,
  ]);
  const db = { query: io.query };
  io.query.mockResolvedValueOnce(result({ content_id: id, latest: 42, oldest: 10, hours: 24 }));
  expect((await readStationHealth(db, scope.instance, [id])).get(id)).toEqual({
    latest: 42,
    oldest: 10,
    hours: 24,
  });
});
it('reserves one operation against the exact saved value and resumes by operation id', async () => {
  if (!host.prepare || !host.cancel) throw Error('missing operation support');
  const prepare = host.prepare;
  for (const invalid of [
    empty,
    result({ ...row, pending_change: command }),
    result({ ...row, device_id: id }),
    result({ ...row, snapshot: { ...snapshot, visible: true } }),
  ]) {
    io.query.mockResolvedValueOnce(empty).mockResolvedValueOnce(invalid);
    await expect(prepare(scope, binding, id, 'r1', patch)).rejects.toThrow('assignment_conflict');
  }
  io.query.mockResolvedValueOnce(empty).mockResolvedValueOnce(result(row));
  const operation = await prepare(scope, binding, id, 'r1', patch);
  expect(operation).toEqual({ ...command, operation: expect.any(String) });
  expect(JSON.parse(io.query.mock.calls.at(-1)?.[1][2])).toEqual(operation);
  io.query
    .mockResolvedValueOnce(empty)
    .mockResolvedValueOnce(result({ ...row, pending_change: operation }));
  expect(await prepare(scope, binding, id, 'r1', null)).toEqual(operation);
  io.query.mockResolvedValueOnce(empty).mockResolvedValueOnce(result(row));
  await expect(prepare(scope, binding, id, 'r1', null)).rejects.toThrow('assignment_conflict');
  io.query.mockResolvedValueOnce(empty).mockResolvedValueOnce(result(row));
  expect(
    await prepare(scope, binding, id, 'r1', {
      field: 'Bodenart_30cm',
      expected: 'Ss',
      target: 'Sl3',
    })
  ).toMatchObject({ target: 'Sl3' });
  const payload_json={description:'Updated',latitude:52,longitude:12,network:'Pilot',sensor:'internal'};
  const target=toPublicSite('Park',payload_json);
  const expected={...target,Beschreibung:'Old'};
  const station={...row,title:'Park',payload_json,snapshot:{...snapshot,editorial:expected}};
  const submit=(name:string)=>{
    io.query.mockResolvedValueOnce(empty).mockResolvedValueOnce(result(station));
    return prepare(scope,binding,id,'r1',{field:'editorial',expected,target:{...target,Anzeigename:name}});
  };
  await expect(submit('Forged')).rejects.toThrow('assignment_conflict');
  expect(await submit('Park')).toMatchObject({expected,target});
  await host.cancel(scope, id, operation.operation);
  expect(io.query.mock.calls.at(-1)?.[1]).toEqual([scope.instance, id, operation.operation]);
});
it('rejects lost membership, revision, competing assignments and unresolved operations', async () => {
  for (const sequence of [
    [empty],
    [ok, empty],
    [ok, ok, result({ ...row, pending_change: command })],
    [ok, ok, result({ ...row, device_id: id })],
    [ok, ok, empty, empty],
  ]) {
    io.query.mockResolvedValueOnce(empty).mockResolvedValueOnce(empty);
    for (const step of sequence) io.query.mockResolvedValueOnce(step);
    await expect(host.assign(scope, binding, id, 'r1', snapshot)).rejects.toThrow(
      'assignment_conflict'
    );
  }
  expect(io.audit).not.toHaveBeenCalled();
});
it('records binding and publication history but no editorial revision on refresh', async () => {
  for (const previous of [empty, result(row), result({ ...row, pending_change: command })]) {
    io.query
      .mockResolvedValueOnce(empty)
      .mockResolvedValueOnce(empty)
      .mockResolvedValueOnce(ok)
      .mockResolvedValueOnce(ok)
      .mockResolvedValueOnce(previous);
    const published = previous.rows[0] !== undefined && previous.rows[0] !== row;
    await host.assign(
      scope,
      binding,
      id,
      'r1',
      published ? { ...snapshot, visible: true } : snapshot,
      published ? { ...command, confirmedAt: 123 } : undefined
    );
  }
  expect(io.audit.mock.calls.map((call) => call[1].pluginAction.actionId)).toEqual([
    'measurement-stations.assign',
    'measurement-stations.publish',
  ]);
  expect(
    io.query.mock.calls
      .filter((call) => call[0].includes('INSERT INTO iam.content_history'))
      .map((call) => call[1][6])
  ).toEqual(['deviceId', 'map']);
});
