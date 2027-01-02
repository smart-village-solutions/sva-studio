// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { expect, it, vi } from 'vitest';
import {
  readStationHealth,
  measurementHost as host,
} from './measurement-stations.server.js';

import { isAllowedThingsBoardOrigin,isDemoWriter } from './instance-interface-thingsboard-record.server.js';
const audit = vi.hoisted(() => vi.fn());
vi.mock('./instance-interface-record-mapping.server.js', () => ({ parseSecretConfig: () => ({}) }));
vi.mock('@sva/auth-runtime/plugin-server-host', () => ({
  pluginServerHost: {
    insertActivityLog: audit,
    withInstanceDb: async (
      instance: string,
      work: (db: import('pg').PoolClient) => Promise<unknown>
    ) => {
      const db = await pool.connect();
      try {
        await db.query('BEGIN');
        await db.query('SET LOCAL ROLE iam_app');
        await db.query("SELECT set_config('app.instance_id',$1,true)", [instance]);
        const value = await work(db);
        await db.query('COMMIT');
        return value;
      } catch (error) {
        await db.query('ROLLBACK');
        throw error;
      } finally {
        db.release();
      }
    },
  },
}));
const port = process.env.MEASUREMENT_TEST_PORT;
const pool = new Pool({
  host: '127.0.0.1',
  port: Number(port),
  database: 'sva_studio',
  user: 'sva',
  password: process.env.POSTGRES_PASSWORD,
});
it.skipIf(
  !port || !process.env.SVA_LOCAL_POSTGRES_CONTAINER_NAME?.startsWith('sva-migration-validation-')
)(
  'isolates assignments and records exactly one revision for concurrent attempts',
  async () => {
    const instance = 'station-' + randomUUID();
    const org = randomUUID(),
      subject = randomUUID(),
      user = randomUUID();
    const scope = { instance, org, subject };
    const b = {
      interfaceId: randomUUID(),
      origin: 'https://example.test',
      tenant: randomUUID(),
      name: 'Pilot',
      staleHours: 24,
    };
    const d = {
      id: randomUUID(),
      label: 'Demo',
      visible: false,
      values: [{ channel: 'Lufttemperatur', value: 3, unit: '°C' as const, timestamp: 123 }],
    };
    try {
      await pool.query(
        "INSERT INTO iam.instances(id,display_name,primary_hostname,auth_realm,auth_client_id,tenant_admin_client_id) VALUES ($1,'Pilot',$1||'.example.test',$1,$1,$1)",
        [instance]
      );
      await pool.query(
        "INSERT INTO iam.organizations(id,instance_id,organization_key,display_name) VALUES($1,$2,'test','Pilot')",
        [org, instance]
      );
      await pool.query(
        'INSERT INTO iam.accounts(id,instance_id,keycloak_subject,status) VALUES ($1,$2,$3,$4)',
        [user, instance, subject, 'active']
      );
      await pool.query(
        'INSERT INTO iam.instance_memberships(instance_id,account_id) VALUES($1,$2)',
        [instance, user]
      );
      await pool.query(
        'INSERT INTO iam.account_organizations(instance_id,organization_id,account_id) VALUES ($1,$2,$3)',
        [instance, org, user]
      );
      await pool.query(
        "INSERT INTO iam.instance_external_interfaces(id,instance_id,type_key,owner_kind,owner_id,display_name,alias,category,base_url,status_check_kind) VALUES ($1,$2,'thingsboard','host','host','TB','thingsboard','api',$3,'thingsboard')",
        [b.interfaceId, instance, b.origin]
      );
      // A competing transaction must not acquire the rename lock during either write.
      const competingLocks: boolean[] = [];
      audit.mockImplementation(async () => {
        const { rows } = await pool.query(
          "SELECT pg_try_advisory_xact_lock(hashtext($1),hashtext('measurement_network')) AS acquired",
          [instance]
        );
        competingLocks.push(rows[0].acquired);
      });
      const personal = { ...scope, subject: randomUUID(), tenantWide: true };
      const account = randomUUID();
      await pool.query('INSERT INTO iam.accounts(id,instance_id,keycloak_subject,status) VALUES ($1,$2,$3,$4)',
        [account, instance, personal.subject, 'active']);
      await pool.query('INSERT INTO iam.instance_memberships(instance_id,account_id) VALUES($1,$2)',
        [instance, account]);
      expect(await host.networkOrganization(instance)).toBeNull();
      await expect(host.configure(personal, b)).rejects.toThrow('assignment_conflict');
      await host.configure(scope, b);
      expect(await host.networkOrganization(instance)).toBe(org);
      expect(await host.configured(personal)).toEqual(b);
      expect(await host.configured({ ...personal, tenantWide: false })).toBeNull();
      expect(await host.configured(scope)).toEqual(b);
      const ids = [randomUUID(), randomUUID()];
      for (const id of ids)
        await pool.query(
          `INSERT INTO iam.contents(id,instance_id,content_type,title,organization_id,owner_organization_id,author_display_name,payload_json,status,history_ref,current_revision_ref)
 VALUES ($1,$2,'measurement-stations.station','Demo',$3,$3,'Pilot','{"network":"Pilot"}','draft','first','first')`,
          [id, instance, org]
        );
      const results = await Promise.allSettled(
        ids.map((id) => host.assign(scope, b, id, 'first', d))
      );
      const winner = ids[results.findIndex((r) => r.status === 'fulfilled')];
      if (!winner) throw (results[0] as PromiseRejectedResult).reason;
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      await expect(host.configure(scope, { ...b, name: 'Other' })).rejects.toThrow(
        'assignment_conflict'
      );
      expect(competingLocks).toEqual([false, false]);
      const page = await readStationHealth(pool, instance, ids);
      expect(page.size).toBe(1);
      expect(page.get(winner)).toEqual({ latest: 123, oldest: 123, hours: 24 });
      expect(await host.snapshot(scope, winner)).toMatchObject({ snapshot: d });
      expect(await host.snapshot({ ...scope, org: randomUUID() }, winner)).toBeNull();
      expect(await host.snapshot({ ...scope, instance: 'other' }, winner)).toBeNull();
      await expect(host.assign(scope, b, winner, 'first', d)).rejects.toThrow(
        'assignment_conflict'
      );
      expect(
        (await pool.query('SELECT id FROM iam.content_history WHERE content_id=$1', [winner]))
          .rowCount
      ).toBe(1);
      const revision = (
        await pool.query('SELECT current_revision_ref FROM iam.contents WHERE id=$1', [winner])
      ).rows[0].current_revision_ref;
      const change = { field: 'map', expected: false, target: true } as const;
      if (!host.prepare) throw new Error('missing prepare');
      expect(await host.snapshot(personal, winner)).toMatchObject({ snapshot: d });
      expect(await host.snapshot({ ...personal, org: randomUUID() }, winner)).toBeNull();
      expect(await host.snapshot({ ...personal, instance: 'other' }, winner)).toBeNull();
      const command = await host.prepare(personal, b, winner, revision, change);
      expect(await host.prepare(scope, b, winner, revision, null)).toEqual(command);
      await expect(
        host.prepare({ ...scope, org: randomUUID() }, b, winner, revision, null)
      ).rejects.toThrow('assignment_conflict');
      await expect(host.prepare(scope, b, winner, revision, change)).rejects.toThrow(
        'assignment_conflict'
      );
      await expect(host.assign(scope, b, winner, revision, d)).rejects.toThrow(
        'assignment_conflict'
      );
      const finish = () =>
        host.assign(
          scope,
          b,
          winner,
          revision,
          { ...d, visible: true },
          { ...command, confirmedAt: 123 }
        );
      await finish();
      await expect(finish()).rejects.toThrow('assignment_conflict');
      expect(await host.snapshot(scope, winner)).toMatchObject({
        pending: false,
        lastExport: { visible: true, timestamp: 123 },
        snapshot: { visible: true },
      });
      expect(
        (await pool.query('SELECT id FROM iam.content_history WHERE content_id=$1', [winner]))
          .rowCount
      ).toBe(2);
    } finally {
      await pool.end();
    }
  },
  20000
);

it('limits the protected map writer to the configured demo instance in development', () => {
  const origin = 'https://wasserkarte.smartspeechflow.de';
  try {
    vi.stubEnv('SVA_WATER_MAP_ORIGIN', origin);
    vi.stubEnv('SVA_WATER_MAP_INSTANCE_ID', 'demo');
    vi.stubEnv('SVA_THINGSBOARD_ORIGIN', origin);
    vi.stubEnv('NODE_ENV', 'production');
    expect(isDemoWriter('demo', origin)).toBe(false);
    vi.stubEnv('NODE_ENV', 'development');
    expect(isDemoWriter('demo', origin)).toBe(true);
    expect(isDemoWriter('other', origin)).toBe(false);
    vi.stubEnv('SVA_THINGSBOARD_ORIGIN', 'https://other.example');
    expect(isDemoWriter('demo', origin)).toBe(false);
    vi.stubEnv('SVA_WATER_MAP_ORIGIN', 'https://other.example');
    expect(isDemoWriter('demo', 'https://other.example')).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});

it('enables the hosted demo only for Teststadt on the Dev deployment', () => {
  const origin = 'https://wasserkarte.smartspeechflow.de';
  const tenant = 'de-teststadt-dev';
  try {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SVA_PUBLIC_BASE_URL', 'https://studio-dev.smart-village.app');
    vi.stubEnv('SVA_DEPLOYMENT_ENVIRONMENT', 'development');
    expect(isDemoWriter(tenant, origin)).toBe(true);
    expect(isAllowedThingsBoardOrigin(origin, tenant)).toBe(true);
    expect(isDemoWriter(tenant, 'https://other.example')).toBe(false);
    expect(isAllowedThingsBoardOrigin(origin, 'other')).toBe(false);
    expect(isDemoWriter('other', origin)).toBe(false);
    vi.stubEnv('SVA_PUBLIC_BASE_URL', 'https://other.example');
    expect(isDemoWriter(tenant, origin)).toBe(false);
    vi.stubEnv('SVA_PUBLIC_BASE_URL', 'https://studio-dev.smart-village.app');
    for (const environment of ['staging', 'production', undefined]) {
      vi.stubEnv('SVA_DEPLOYMENT_ENVIRONMENT', environment);
      expect(isDemoWriter(tenant, origin)).toBe(false);
      expect(isAllowedThingsBoardOrigin(origin, tenant)).toBe(false);
    }
  } finally {
    vi.unstubAllEnvs();
  }
});
