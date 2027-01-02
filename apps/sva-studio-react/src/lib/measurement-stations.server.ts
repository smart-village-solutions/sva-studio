import { z } from 'zod';
import { gunzipSync } from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { pluginServerHost } from '@sva/auth-runtime/plugin-server-host';
import { isDeepStrictEqual } from 'node:util';
import {toPublicSite,readPublicSite} from '@sva/plugin-measurement-stations/server';
import type { Binding, Command, MeasurementHost, Scope } from '@sva/plugin-measurement-stations/server';
import { parseSecretConfig } from './instance-interface-record-mapping.server.js';
import {
  isAllowedThingsBoardOrigin,
  protectedDemo,
  mapOrigin, isDemoWriter,
} from './instance-interface-thingsboard-record.server.js';

const { withInstanceDb, loadDefaultExternalInterfaceRecord } = pluginServerHost;
const member = (scope: Scope) => `SELECT a.id FROM iam.accounts a
 JOIN iam.instance_memberships im ON im.account_id=a.id AND im.instance_id=a.instance_id
 WHERE a.instance_id=$1 AND a.keycloak_subject=$3 AND a.status='active' AND NOT a.is_blocked
 AND a.soft_deleted_at IS NULL AND a.permanently_deleted_at IS NULL
 AND a.deletion_lifecycle_state='active' AND a.deactivated_at IS NULL
 AND EXISTS (${scope.tenantWide
    ? 'SELECT 1 FROM iam.measurement_networks own WHERE own.instance_id=$1 AND own.organization_id=$2'
    : 'SELECT 1 FROM iam.account_organizations m WHERE m.instance_id=$1 AND m.organization_id=$2 AND m.account_id=a.id'})`;
const params = (s: Scope) => [s.instance, s.org, s.subject];
// Take the lock before the statement snapshot used for the first binding or rename.
const networkLock = "SELECT pg_advisory_xact_lock(hashtext($1),hashtext('measurement_network'))";
const networkColumns = `interface_id AS "interfaceId",origin,tenant_id AS tenant,name,stale_hours AS "staleHours"`;
async function readJson(response: Response, compressed = false) {
  const reader = response.body?.getReader();
  if (!reader || !response.ok) {
    await reader?.cancel();
    throw new Error('source_unavailable');
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 1024 * 1024) {
      await reader.cancel();
      throw new Error('response_limit');
    }
    chunks.push(value);
  }
  const raw = Buffer.concat(chunks);
  const bytes =
    compressed && raw[0] === 31 && raw[1] === 139
      ? gunzipSync(raw, { maxOutputLength: 4194304 })
      : raw;
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}
const conflict = (): never => {
  throw new Error('assignment_conflict');
};
export const measurementHost: MeasurementHost = {
  async mapState(scope, deviceId) {
    const url = mapOrigin(scope.instance);
    if (!url || new URL(url).origin !== url) return null;
    const local = process.env.NODE_ENV === 'development' && url === 'http://127.0.0.1:18081';
    if (!local && !url.startsWith('https://')) return null;
    try {
      let data: unknown;
      if (url === protectedDemo) {
        const source = await measurementHost.connection(scope);
        if (source?.origin !== url) return { url };
        data = await source.read('cache/devices.json.gz');
      } else {
        const response = await (
          local ? fetch : (await import('@sva/server-runtime')).fetchPublicHttps
        )(url + '/api/cache/devices.json.gz', {
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        });
        data = await readJson(response, true);
      }
      const cache = z
        .object({
          deviceCount: z.number().int().nonnegative(),
          deviceCacheTimestamp: z.number().positive(),
          devices: z.array(
            z.object({ id: z.string().uuid(), attributes: z.looseObject({ map: z.literal(true) }) })
          ),
        })
        .parse(data);
      if (
        cache.devices.length !== cache.deviceCount ||
        new Set(cache.devices.map((item) => item.id)).size !== cache.deviceCount
      )
        return { url };
      const found = cache.devices.find(item=>item.id===deviceId);
      return {
        url,
        ...(deviceId ? { visible: Boolean(found) } : {}),
        ...(found ? {editorial:readPublicSite(found.attributes)}:{}),
        count: cache.deviceCount,
        timestamp: cache.deviceCacheTimestamp,
      };
    } catch {
      return { url };
    }
  },
  async connection(scope) {
    const allowed = await withInstanceDb(scope.instance, async (db) =>
      (await db.query(
        `${member(scope)} AND NOT EXISTS (SELECT 1 FROM iam.measurement_networks n WHERE n.instance_id=$1 AND n.organization_id<>$2)`,
        params(scope)
      )).rowCount === 1
    );
    if (!allowed) return null;
    const entry = await loadDefaultExternalInterfaceRecord(scope.instance, 'thingsboard');
    if (
      !entry?.enabled ||
      entry.instanceId !== scope.instance ||
      entry.ownerKind !== 'host' ||
      entry.typeKey !== 'thingsboard' ||
      !entry.baseUrl ||
      !isAllowedThingsBoardOrigin(entry.baseUrl, scope.instance)
    )
      return null;
    const origin = entry.baseUrl;
    const key = parseSecretConfig(entry.secretConfigCiphertext, entry.id).apiKey;
    if (!key) return null;

    const transport = origin.startsWith('https:')
      ? (await import('@sva/server-runtime')).fetchPublicHttps
      : fetch;
    let deadline = AbortSignal.timeout(20000);
    return {
      id: entry.id,
      name: entry.displayName,
      origin,
      change: isDemoWriter(scope.instance, origin)
        ? async (command, resume) => {
            const response = await transport(
              origin + (resume ? '/studio/status' : '/studio/change'),
              {
                method: 'POST',
                redirect: 'error',
                signal: AbortSignal.timeout(20000),
                headers: { 'X-Authorization': 'ApiKey ' + key, 'Content-Type': 'application/json' },
                body: JSON.stringify(command),
              }
            );
            deadline = AbortSignal.timeout(20000);
            if (response.status === 409) {
              const rejection = z
                .object({ error: z.literal('rejected') })
                .parse(await readJson(new Response(response.body)));
              if (rejection.error === 'rejected') return false;
            }
            return readJson(response);
          }
        : undefined,
      read: async (path) => {
        const cache = origin === protectedDemo && path === 'cache/devices.json.gz';
        if (
          !cache &&
          (!/^(?:auth\/user|tenant\/devices\?|device\/[a-f0-9-]+$|plugins\/telemetry\/DEVICE\/[a-f0-9-]+\/values\/(?:attributes\/SERVER_SCOPE|timeseries)\?)/i.test(
            path
          ) ||
            path.includes('..'))
        )
          throw new Error('invalid_source_path');
        const url = new URL('/api/' + path, origin);
        if (url.origin !== origin) throw new Error('invalid_source_path');
        return readJson(
          await transport(url, {
            method: 'GET',
            redirect: 'error',
            signal: AbortSignal.any([deadline, AbortSignal.timeout(5000)]),
            headers: { 'X-Authorization': 'ApiKey ' + key, Accept: 'application/json' },
          }),
          cache
        );
      },
    };
  },
  networkOrganization: (instance) => withInstanceDb(instance, async (db) =>
    (await db.query<{ organization_id: string }>(
      'SELECT organization_id FROM iam.measurement_networks WHERE instance_id=$1', [instance]
    )).rows[0]?.organization_id ?? null
  ),
  configured: (scope) => withInstanceDb(scope.instance, async (db) =>
    (await db.query<Binding>(
      `SELECT ${networkColumns} FROM iam.measurement_networks
 WHERE instance_id=$1 AND organization_id=$2 AND EXISTS (${member(scope)})`,
      params(scope)
    )).rows[0] ?? null
  ),
  configure: (scope, b) =>
    withInstanceDb(scope.instance, async (db) => {
      await db.query(networkLock, [scope.instance]);
      const result = await db.query(
        `INSERT INTO iam.measurement_networks AS n (instance_id,organization_id,interface_id,origin,tenant_id,name,stale_hours)
 SELECT $1,$2,$4,$5,$6,$7,$8 WHERE EXISTS (${member(scope)})
 AND EXISTS(SELECT 1 FROM iam.instance_external_interfaces WHERE instance_id=$1 AND id=$4 AND base_url=$5 AND type_key='thingsboard' AND enabled)
 ON CONFLICT(instance_id) DO UPDATE SET name=excluded.name,stale_hours=excluded.stale_hours
 WHERE n.organization_id=excluded.organization_id AND n.interface_id=excluded.interface_id AND n.tenant_id=excluded.tenant_id AND n.origin=excluded.origin
 AND (n.name=excluded.name OR NOT EXISTS(SELECT 1 FROM iam.measurement_assignments a WHERE a.instance_id=n.instance_id))`,
        [...params(scope), b.interfaceId, b.origin, b.tenant, b.name, b.staleHours]
      );
      if (result.rowCount !== 1) conflict();
      await pluginServerHost.insertActivityLog(db, {
        instanceId: scope.instance,
        actorUserId: scope.subject,
        eventType: 'plugin_action_authorized',
        outcome: 'success',
        pluginAction: {
          actionId: 'measurement-stations.configure',
          actionNamespace: 'measurement-stations',
          actionOwner: 'measurement-stations',
          result: 'success',
          resourceType: 'measurement-stations.network',
          resourceId: b.interfaceId,
        },
      });
    }),
  snapshot: (scope, id) => withInstanceDb(scope.instance, async (db) => {
    const origin = mapOrigin(scope.instance) ?? '';
    const result = await db.query(
            `SELECT a.snapshot,a.last_export AS "lastExport",a.pending_change IS NOT NULL AS pending, n.origin=$5 AS writable,a.observed_at AS "observedAt",n.stale_hours AS "staleHours"
 FROM iam.measurement_assignments a JOIN iam.measurement_networks n USING(instance_id)
 JOIN iam.contents c ON c.instance_id=a.instance_id AND c.id=a.content_id
 WHERE a.instance_id=$1 AND n.organization_id=$2 AND c.owner_organization_id=$2 AND c.content_type='measurement-stations.station'
 AND EXISTS (${member(scope)}) AND a.content_id=$4 AND a.valid_until IS NULL`,
      [...params(scope), id, isDemoWriter(scope.instance, origin) ? origin : '']
    );
    return result.rows[0] ?? null;
  }),
  prepare: (scope, b, id, revision, change) =>
    withInstanceDb(scope.instance, async (db) => {
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))', [
        scope.instance,
        id,
      ]);
      const row = (
        await db.query<{
          device_id: string;
          title:string;payload_json:unknown;
          pending_change: Command | null;
          snapshot: Parameters<MeasurementHost['assign']>[4];
        }>(
          `SELECT a.device_id,a.pending_change,a.snapshot,c.title,c.payload_json FROM iam.measurement_assignments a
     JOIN iam.measurement_networks n USING(instance_id) JOIN iam.contents c ON c.instance_id=a.instance_id AND c.id=a.content_id
     JOIN iam.instance_external_interfaces i ON i.instance_id=n.instance_id AND i.id=n.interface_id
     WHERE a.instance_id=$1 AND n.organization_id=$2 AND c.owner_organization_id=$2 AND EXISTS (${member(scope)})
     AND a.content_id=$4 AND c.current_revision_ref=$5 AND c.content_type='measurement-stations.station'
     AND a.valid_until IS NULL AND a.tenant_id=$6 AND a.origin=$7 AND n.interface_id=$8 AND n.tenant_id=a.tenant_id
     AND i.enabled AND i.base_url=a.origin AND n.origin=a.origin AND n.name=c.payload_json->>'network' FOR UPDATE OF a,c,n,i`,
          [...params(scope), id, revision, b.tenant, b.origin, b.interfaceId]
        )
      ).rows[0];
      if (!row) return conflict();
      if (!change) return row.pending_change ?? conflict();
      if(change.field==='editorial' && !isDeepStrictEqual(change.target,toPublicSite(row.title,row.payload_json)))return conflict();
      const before =
        change.field === 'editorial' ? row.snapshot.editorial : change.field === 'map'
          ? row.snapshot.visible
          : row.snapshot.values.find((v) => 'Bodenart_' + v.depth + 'cm' === change.field)?.soil;
      if (
        row.pending_change ||
        !isDeepStrictEqual(before,change.expected) ||
        row.snapshot.visible === null ||
        row.device_id !== row.snapshot.id
      )
        return conflict();
      const command = {
        ...change,
        deviceId: row.device_id,
        operation: randomUUID(),
        tenant: b.tenant,
      };
      await db.query(
        'UPDATE iam.measurement_assignments SET pending_change=$3 WHERE instance_id=$1 AND content_id=$2 AND valid_until IS NULL',
        [scope.instance, id, JSON.stringify(command)]
      );
      return command;
    }),
  cancel: (scope, id, operation) =>
    withInstanceDb(scope.instance, async (db) => {
      await db.query(
        `UPDATE iam.measurement_assignments SET pending_change=NULL WHERE instance_id=$1 AND content_id=$2 AND pending_change->>'operation'=$3 AND valid_until IS NULL`,
        [scope.instance, id, operation]
      );
    }),
  assign: (scope, b, id, revision, snapshot, completed) =>
    withInstanceDb(scope.instance, async (db) => {
      await db.query(networkLock, [scope.instance]);
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))', [
        scope.instance,
        id,
      ]);
      const actor = (await db.query<{ id: string }>(member(scope), params(scope))).rows[0];
      if (!actor) return conflict();
      const station = await db.query(
        `SELECT c.id FROM iam.contents c JOIN iam.measurement_networks n USING(instance_id)
 JOIN iam.instance_external_interfaces i ON i.instance_id=n.instance_id AND i.id=n.interface_id
 WHERE c.instance_id=$1 AND c.owner_organization_id=$2 AND c.id=$3 AND c.current_revision_ref=$4 AND c.content_type='measurement-stations.station'
 AND n.organization_id=$2 AND n.tenant_id=$5 AND n.origin=$6 AND n.interface_id=$7 AND n.name=c.payload_json->>'network'
 AND i.enabled AND i.base_url=n.origin FOR UPDATE OF c,n,i`,
        [scope.instance, scope.org, id, revision, b.tenant, b.origin, b.interfaceId]
      );
      if (!station.rowCount) return conflict();
      const previous = (
        await db.query<{ device_id: string; pending_change: Command | null }>(
          `SELECT device_id,pending_change FROM iam.measurement_assignments WHERE instance_id=$1 AND content_id=$2 AND valid_until IS NULL FOR UPDATE`,
          [scope.instance, id]
        )
      ).rows[0];
      if (previous?.pending_change?.operation !== completed?.operation) return conflict();
      if (previous?.device_id === snapshot.id) {
        await db.query(
          'UPDATE iam.measurement_assignments SET pending_change=NULL,last_export=COALESCE($4::jsonb,last_export),snapshot=$3,observed_at=now() WHERE instance_id=$1 AND content_id=$2 AND valid_until IS NULL',
          [
            scope.instance,
            id,
            JSON.stringify(snapshot),
            completed
              ? JSON.stringify({ visible: snapshot.visible, timestamp: completed.confirmedAt })
              : null,
          ]
        );
        if (!completed) return;
      } else {
        // A replacement may not strand a previously visible endpoint. Keep it locked until the export is verifiable.
        if (previous) return conflict();
        const inserted = await db.query(
          `INSERT INTO iam.measurement_assignments(instance_id,content_id,origin,tenant_id,device_id,snapshot)
 VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
          [scope.instance, id, b.origin, b.tenant, snapshot.id, JSON.stringify(snapshot)]
        );
        if (!inserted.rowCount) return conflict();
      }
      const history = randomUUID();
      await pluginServerHost.insertActivityLog(db, {
        instanceId: scope.instance,
        accountId: actor.id,
        actorUserId: scope.subject,
        eventType: 'plugin_action_authorized',
        outcome: 'success',
        pluginAction: {
          actionId: completed ? 'measurement-stations.publish' : 'measurement-stations.assign',
          actionNamespace: 'measurement-stations',
          actionOwner: 'measurement-stations',
          result: 'success',
          resourceType: 'measurement-stations.station',
          resourceId: id,
        },
      });
      await db.query(
        `INSERT INTO iam.content_history(id,instance_id,content_id,actor_account_id,actor_display_name,action,changed_fields,snapshot_json)
 SELECT $1,$2,$3,$4,o.display_name,'updated',ARRAY[$7::text],$5::jsonb FROM iam.organizations o WHERE o.instance_id=$2 AND o.id=$6`,
        [
          history,
          scope.instance,
          id,
          actor.id,
          JSON.stringify(completed ?? { deviceId: snapshot.id }),
          scope.org,
          completed?.field ?? 'deviceId',
        ]
      );
      await db.query(
        `UPDATE iam.contents SET history_ref=$3,current_revision_ref=$3,updated_at=now(),updater_account_id=$4 WHERE instance_id=$1 AND id=$2`,
        [scope.instance, id, history, actor.id]
      );
    }),
};

export async function readStationHealth(
  client: Parameters<typeof import('@sva/auth-runtime/server').loadContentOwnerNames>[0],
  instanceId: string,
  ids: readonly string[]
) {
  const result = await client.query<{
    content_id: string;
    latest: number | null;
    oldest: number | null;
    hours: number;
  }>(
    `
 SELECT a.content_id, max((v->>'timestamp')::float8) AS latest,min((v->>'timestamp')::float8) AS oldest,n.stale_hours AS hours
 FROM iam.measurement_assignments a JOIN iam.measurement_networks n USING(instance_id)
 JOIN iam.contents c ON c.instance_id=a.instance_id AND c.id=a.content_id AND c.owner_organization_id=n.organization_id
 LEFT JOIN LATERAL jsonb_array_elements(a.snapshot->'values') v ON true
 WHERE a.instance_id=$1 AND a.content_id=ANY($2::uuid[]) AND a.valid_until IS NULL AND c.content_type='measurement-stations.station'
 GROUP BY a.content_id,n.stale_hours`,
    [instanceId, ids]
  );
  return new Map(
    result.rows.map((row) => [
      row.content_id,
      { latest: row.latest, oldest: row.oldest, hours: row.hours },
    ])
  );
}
