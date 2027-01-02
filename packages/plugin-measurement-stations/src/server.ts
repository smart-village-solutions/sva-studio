import type {
  PluginServerExecutionHandler,
  PluginServerHandlerExecutionContext,
} from '@sva/plugin-sdk';
import { z } from 'zod';
import { soil } from './soil.js';
import { isDeepStrictEqual } from 'node:util';
import { baseline, publicSite, network, type Device } from './measurements.js';
import { candidates, readDevice, readTenant, type ReadSource } from './thingsboard.js';

export { toPublicSite, readPublicSite } from './measurements.js';
export type Scope = { instance: string; org: string; subject: string; tenantWide?: boolean };
type Config = z.infer<typeof network>;
const code = z.string().refine((value) => Object.keys(soil).includes(value));
const patch = z
  .discriminatedUnion('field', [
    z.strictObject({ field: z.literal('editorial'), expected: baseline, target: publicSite }),
    z.strictObject({ field: z.literal('map'), expected: z.boolean(), target: z.boolean() }),
    z.strictObject({
      field: z.enum(['Bodenart_10cm', 'Bodenart_30cm', 'Bodenart_60cm']),
      expected: code,
      target: code,
    }),
  ])
  .refine((value) => !isDeepStrictEqual(value.expected, value.target));
export type Command = z.infer<typeof patch> & {
  operation: string;
  deviceId: string;
  tenant: string;
};
type Source = {
  change?: (command: Command, resume: boolean) => Promise<unknown>;
  id: string;
  name: string;
  origin: string;
  read: ReadSource;
};
export type Binding = Config & { origin: string; tenant: string };
export type MeasurementHost = {
  networkOrganization: (instance: string) => Promise<string | null>;
  prepare?: (
    scope: Scope,
    binding: Binding,
    id: string,
    revision: string,
    change: z.infer<typeof patch> | null
  ) => Promise<Command>;
  cancel?: (scope: Scope, id: string, operation: string) => Promise<void>;
  mapState: (
    scope: Scope,
    deviceId?: string
  ) => Promise<{
    editorial?: Device['editorial'];
    visible?: boolean;
    url: string;
    count?: number;
    timestamp?: number;
  } | null>;
  connection: (scope: Scope) => Promise<Source | null>;
  configured: (scope: Scope) => Promise<Binding | null>;
  configure: (scope: Scope, value: Binding) => Promise<void>;
  snapshot: (scope: Scope, id: string) => Promise<unknown>;
  assign: (
    scope: Scope,
    value: Binding,
    id: string,
    revision: string,
    snapshot: Device,
    completed?: Command & { confirmedAt: number }
  ) => Promise<void>;
};
type Context = PluginServerHandlerExecutionContext;
const body = z.strictObject({
  id: z.string().uuid(),
  deviceId: z.string().uuid(),
  revision: z.string().min(1).max(128),
});
const respond = (data: unknown, status = 200) =>
  Response.json({ data }, { status, headers: { 'Cache-Control': 'no-store' } });

const withScope = (host: MeasurementHost) =>
  (run: (scope: Scope, request: Request) => Promise<Response>) => async (ctx: Context) => {
    if (
      ctx.scope !== 'tenant' ||
      !ctx.actor.instanceId ||
      ctx.pluginId !== 'measurement-stations'
    )
      return respond(null, 403);
    try {
      const instance = ctx.actor.instanceId;
      const owner = ctx.collectionScope === 'all' ? await host.networkOrganization(instance) : null;
      const org = owner ?? ctx.activeOrganizationId;
      if (!org) return respond(null, 403);
      return await run({ instance, org, subject: ctx.actor.id, ...(owner ? { tenantWide: true } : {}) }, ctx.request);
    } catch (error) {
      if (error instanceof z.ZodError) return respond(null, 400);
      if (error instanceof Error && error.message === 'assignment_conflict')
        return respond(null, 409);
      return respond(null, 503);
    }
  };
const connected = async (host: MeasurementHost, scope: Scope) => {
  const config = await host.configured(scope);
  if (!config) return null;
  const source = await host.connection(scope);
  if (
    !source ||
    source.id !== config.interfaceId ||
    source.origin !== config.origin ||
    (await readTenant(source.read)) !== config.tenant
  )
    return null;
  return { source, config };
};

async function changeStation(host: MeasurementHost, scope: Scope, request: Request) {
  const { id, revision, change } = body
    .omit({ deviceId: true })
    .extend({ change: patch.nullable() })
    .parse(await request.json());
  const active = await connected(host, scope);
  if (!active?.source.change || !host.prepare || !host.cancel) return respond(null, 403);
  const cmd = await host.prepare(scope, active.config, id, revision, change);
  const result = await active.source.change(cmd, change === null);
  if (result === false) {
    await host.cancel(scope, id, cmd.operation);
    return respond(null, 409);
  }
  return confirmChange(host, scope, id, revision, active, cmd, result);
}
async function confirmChange(
  host: MeasurementHost,
  scope: Scope,
  id: string,
  revision: string,
  active: NonNullable<Awaited<ReturnType<typeof connected>>>,
  cmd: Command,
  result: unknown
) {
  const receipt = z
    .object({
      operation: z.string(),
      visible: z.boolean(),
      value: z.union([z.boolean(), z.string(), publicSite]),
      timestamp: z.number(),
      count: z.number(),
    })
    .safeParse(result);
  if (
    !receipt.success ||
    receipt.data.operation !== cmd.operation ||
    !isDeepStrictEqual(receipt.data.value, cmd.target)
  )
    return respond(null, 503);
  const current = await readDevice(active.source.read, active.config.tenant, cmd.deviceId);
  const observed =
    cmd.field === 'editorial'
      ? current.editorial
      : cmd.field === 'map'
        ? current.visible
        : current.values.find((v) => 'Bodenart_' + v.depth + 'cm' === cmd.field)?.soil;
  const map = await host.mapState(scope, cmd.deviceId);
  if (
    !isDeepStrictEqual(observed, cmd.target) ||
    (cmd.field === 'editorial' &&
      current.visible &&
      !isDeepStrictEqual(map?.editorial, cmd.target)) ||
    current.visible !== receipt.data.visible ||
    map?.visible !== current.visible ||
    !map.timestamp ||
    map.timestamp < receipt.data.timestamp ||
    map.count !== receipt.data.count
  )
    return respond(null, 503);
  await host.assign(scope, active.config, id, revision, current, {
    ...cmd,
    confirmedAt: map.timestamp,
  });
  return respond(receipt.data);
}
export function createPluginServerHandlers(
  host: MeasurementHost
): Record<string, PluginServerExecutionHandler> {
  const handle = withScope(host);
  return {
    'measurement-stations.mapState': handle(async (scope) => {
      const config = await host.configured(scope);
      if (!config) return respond(null);
      const state = await host.mapState(scope);
      return respond(state ? { ...state, network: config.name } : null);
    }),
    'measurement-stations.configuration': handle(async (scope) => {
      const config = await host.configured(scope);
      const source = await host.connection(scope);
      return respond({
        connection: source ? { id: source.id, name: source.name } : null,
        network: config
          ? { interfaceId: config.interfaceId, name: config.name, staleHours: config.staleHours }
          : null,
      });
    }),
    'measurement-stations.saveSettings': handle(async (scope, request) => {
      const value = network.parse(await request.json());
      const source = await host.connection(scope);
      if (!source || source.id !== value.interfaceId) return respond(null, 409);
      const tenant = await readTenant(source.read);
      await source
        .read('tenant/devices?pageSize=1&page=0')
        .then((result) => z.object({ data: z.array(z.unknown()) }).parse(result));
      await host.configure(scope, { ...value, tenant, origin: source.origin });
      return respond(value);
    }),
    'measurement-stations.devices': handle(async (scope) => {
      const active = await connected(host, scope);
      if (!active) return respond(null, 409);
      return respond({
        network: active.config.name,
        devices: await candidates(active.source.read, active.config.tenant),
      });
    }),
    'measurement-stations.snapshot': handle(async (scope, request) => {
      const id = z.string().uuid().parse(new URL(request.url).searchParams.get('id'));
      return respond(await host.snapshot(scope, id));
    }),
    'measurement-stations.change': handle(async (scope, request) => {
      return changeStation(host, scope, request);
    }),
    'measurement-stations.bind': handle(async (scope, request) => {
      const input = body.parse(await request.json());
      const active = await connected(host, scope);
      if (!active) return respond(null, 409);
      const current = await readDevice(active.source.read, active.config.tenant, input.deviceId);
      if (!current.values.length) return respond(null, 409);
      await host.assign(scope, active.config, input.id, input.revision, current);
      return respond(current);
    }),
  };
}
