// @vitest-environment node
import { reconcileExternalOwners } from './iam-content-list-projection-repository-transfer.server.js';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { afterAll, expect, it } from 'vitest';
import type { MainserverProjectionRowInput } from './iam-content-list-projection-model.server.js';
import {
  buildMainserverProjectionPayloadJson,
  legacyMainserverProjectionUpsertSql,
  scopedMainserverProjectionUpsertSql,
} from './iam-content-list-projection-repository-sql.server.js';

const databaseUrl = process.env.CONTENT_PROJECTION_TEST_DATABASE_URL;
if (!databaseUrl)
  throw new Error('CONTENT_PROJECTION_TEST_DATABASE_URL must point to a test database');
const pool = new Pool({ connectionString: databaseUrl });
afterAll(() => pool.end());

const schema = readFileSync(
  new URL('../../../../docs/development/studio-db-schema-final.sql', import.meta.url),
  'utf8'
);
const table = schema.match(/CREATE TABLE iam\.content_list_projection \(([\s\S]*?)\n\);/)?.[1];
const constraint = schema.match(/ADD CONSTRAINT content_list_projection_scope_key [^;]+;/)?.[0];
if (!table || !constraint) throw new Error('Content list projection schema missing from snapshot');

const organizationId = '10000000-0000-4000-8000-000000000001';
const userId = '20000000-0000-4000-8000-000000000002';
const row: MainserverProjectionRowInput = {
  id: 'poi-1',
  instanceId: 'projection-test',
  organizationId,
  contentType: 'poi.point-of-interest',
  title: 'Test location',
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  createdBy: 'mainserver',
  updatedBy: 'mainserver',
  author: 'mainserver',
  authorDisplayMode: 'organization',
  payload: {},
  status: 'published',
  validationState: 'valid',
  historyRef: 'mainserver:poi.point-of-interest:poi-1',
  sourceEntityType: 'poi.point-of-interest',
  sourceEntityId: 'poi-1',
};

it.each([
  { mode: 'scoped', sql: scopedMainserverProjectionUpsertSql },
  { mode: 'legacy', sql: legacyMainserverProjectionUpsertSql },
])('updates and clears existing projection owners in PostgreSQL ($mode)', async ({ mode, sql }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`CREATE TEMP TABLE content_list_projection (${table})`);
    await client.query(`ALTER TABLE pg_temp.content_list_projection ${constraint}`);
    if (mode === 'legacy') {
      await client.query(
        'ALTER TABLE pg_temp.content_list_projection ALTER COLUMN projection_scope_key DROP NOT NULL'
      );
    }

    // Keep the production statement and its conflict behavior, using only the transaction's fixture table.
    const upsert = (input: MainserverProjectionRowInput) =>
      client.query(
        sql.replaceAll('iam.content_list_projection', 'pg_temp.content_list_projection'),
        [buildMainserverProjectionPayloadJson([input], userId, 'projection-test-scope')]
      );
    const readOwners = async () =>
      (
        await client.query(
          'SELECT owner_user_id, owner_organization_id, authorization_mode FROM pg_temp.content_list_projection'
        )
      ).rows;

    await upsert(row);
    expect(await readOwners()).toEqual([
      {
        owner_user_id: null,
        owner_organization_id: null,
        authorization_mode: 'credential_visible_compatibility',
      },
    ]);
    await upsert({
      ...row,
      ownerUserId: userId,
      ownerOrganizationId: organizationId,
      authorizationMode: 'exact',
    });
    expect(await readOwners()).toEqual([
      {
        owner_user_id: userId,
        owner_organization_id: organizationId,
        authorization_mode: 'exact',
      },
    ]);
    await upsert({ ...row, authorizationMode: 'exact' });
    expect(await readOwners()).toEqual([
      {
        owner_user_id: null,
        owner_organization_id: null,
        authorization_mode: 'exact',
      },
    ]);
  } finally {
    try {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }
});

it('reconciles verified owners once and rolls back an audit failure', async () => {
  const client = await pool.connect();
  const target = {
    instanceId: row.instanceId,
    contentType: 'news.article',
    keycloakSubject: 'reader',
  } as const;
  try {
    await client.query('BEGIN');
    for (const name of [
      'instance_external_interfaces',
      'accounts',
      'organizations',
      'contents',
      'content_history',
      'external_content_references',
      'mainserver_data_provider_bindings',
      'mainserver_mutation_journal',
      'content_list_projection',
      'activity_logs',
    ]) {
      const definition = schema.split('CREATE TABLE iam.' + name + ' (')[1]?.split('\n);')[0];
      if (!definition) throw new Error('Missing fixture table ' + name);
      await client.query('CREATE TEMP TABLE ' + name + ' (' + definition + ')');
    }
    await client.query(`INSERT INTO pg_temp.instance_external_interfaces
      (id,instance_id,type_key,owner_kind,owner_id,display_name,alias,is_default,category,public_config_json,status_check_kind)
      VALUES ('main','projection-test','sva_mainserver','host','host','Test','default',true,'api',
        '{"graphqlBaseUrl":"https://test.invalid/graphql","oauthTokenUrl":"https://test.invalid/oauth"}','sva_mainserver');
      INSERT INTO pg_temp.accounts (id, keycloak_subject, instance_id, status)
      VALUES ('${userId}','test','projection-test','active');
      INSERT INTO pg_temp.organizations (id,organization_key,display_name,instance_id)
      VALUES ('${organizationId}','test','Test','projection-test');
      INSERT INTO pg_temp.mainserver_data_provider_bindings
        (instance_id,principal_type,principal_id,credential_fingerprint,data_provider_id,evidence_kind)
      VALUES ('projection-test','user','${userId}',repeat('a',64),'1','identity_endpoint'),
        ('projection-test','organization','${organizationId}',repeat('b',64),'2','identity_endpoint');
      INSERT INTO pg_temp.contents (id,instance_id,content_type,title,author_display_name,payload_json,status,history_ref,owner_user_id)
      VALUES (gen_random_uuid(),'projection-test','news.article','Test','Author','{}','published','initial','${userId}');
      INSERT INTO pg_temp.external_content_references
        (instance_id,content_id,source_system,source_entity_type,source_entity_id,operation_external_id,reconciliation_status)
      SELECT instance_id,id,'mainserver',content_type,'1','test','bound' FROM pg_temp.contents;`);
    const observe = (provider: string, day: number) =>
      reconcileExternalOwners(
        {
          query: async <T>(sql: string, params?: readonly unknown[]) => {
            const { rowCount, rows } = await client.query(sql.replaceAll(' iam.', ' pg_temp.'), [
              ...(params ?? []),
            ]);
            return { rowCount, rows: rows as T[] };
          },
        },
        target,
        [
          {
            ...row,
            contentType: target.contentType,
            sourceEntityType: target.contentType,
            sourceEntityId: '1',
            authorizationMode: 'exact',
            credentialFingerprint: 'a'.repeat(64),
            sourceDataProviderId: provider,
            sourceDataProviderName: 'Provider ' + provider,
            ownerUserId: userId,
            updatedAt: '2026-12-0' + day + 'T12:00:00Z',
          },
        ]
      );
    const owner = async () =>
      (
        await client.query(
          'SELECT owner_user_id,owner_organization_id,organization_id FROM pg_temp.contents'
        )
      ).rows[0];
    const transfer = await pool.connect();
    try {
      await transfer.query('BEGIN');
      await transfer.query(
        "SELECT pg_advisory_xact_lock(hashtext('projection-test'),hashtext('news.article:1'))"
      );
      expect((await observe('2', 1)).accepted).toHaveLength(0);
    } finally {
      await transfer.query('ROLLBACK');
      transfer.release();
    }
    await observe('1', 1);
    await client.query(`INSERT INTO pg_temp.mainserver_mutation_journal
      (instance_id,operation_external_id,acting_principal_type,acting_principal_id,credential_source,
        credential_fingerprint,action_id,content_type,content_id,authorization_mode)
      VALUES ('projection-test','transfer','user','${userId}','user',repeat('a',64),
        'content.transferOwnership','news.article','1','exact')`);
    expect((await observe('2', 2)).accepted).toHaveLength(0);
    await client.query("UPDATE pg_temp.mainserver_mutation_journal SET provider_outcome='failed'");
    await client.query("UPDATE pg_temp.instance_external_interfaces SET id = 'different'");
    expect((await observe('2', 2)).accepted).toHaveLength(0);
    await client.query("UPDATE pg_temp.instance_external_interfaces SET id = 'main'");
    await observe('2', 2);
    await observe('2', 2);
    await observe('1', 1);
    await observe('1', 2);
    expect(await owner()).toEqual({
      owner_user_id: null,
      owner_organization_id: organizationId,
      organization_id: organizationId,
    });
    expect(
      (await client.query('SELECT summary,actor_account_id FROM pg_temp.content_history')).rows
    ).toEqual([{ summary: 'Externe Änderung des Inhabers', actor_account_id: null }]);
    await client.query(
      "ALTER TABLE pg_temp.activity_logs ADD CHECK (event_type = 'fail') NOT VALID"
    );
    await client.query('SAVEPOINT before_failure');
    await expect(observe('1', 3)).rejects.toThrow(/check constraint/i);
    await client.query('ROLLBACK TO before_failure');
    expect((await owner()).owner_organization_id).toBe(organizationId);
    await client.query(
      'ALTER TABLE pg_temp.activity_logs DROP CONSTRAINT activity_logs_event_type_check'
    );
    await observe('1', 3);
    expect((await owner()).owner_user_id).toBe(userId);
    expect((await client.query('SELECT * FROM pg_temp.activity_logs')).rows).toHaveLength(2);
    const external = await observe('unknown', 4);
    expect(external.accepted[0]).toMatchObject({
      sourceDataProviderName: 'Provider unknown',
      ownerUserId: undefined,
      ownerOrganizationId: undefined,
    });
    expect(await owner()).toEqual({
      owner_user_id: null,
      owner_organization_id: null,
      organization_id: null,
    });
    await observe('unknown', 4);
    await client.query(
      "UPDATE pg_temp.mainserver_data_provider_bindings SET status = 'conflict' WHERE data_provider_id = '2'"
    );
    await client.query(`ALTER TABLE pg_temp.content_list_projection ${constraint}`);
    await client.query(
      scopedMainserverProjectionUpsertSql.replaceAll(
        'iam.content_list_projection',
        'pg_temp.content_list_projection'
      ),
      [
        buildMainserverProjectionPayloadJson(
          [
            {
              ...row,
              contentType: target.contentType,
              sourceEntityType: target.contentType,
              sourceEntityId: '1',
              sourceDataProviderId: '2',
              ownerOrganizationId: organizationId,
              authorizationMode: 'exact',
              updatedAt: '2026-12-05T12:00:00Z',
            },
          ],
          userId,
          'old-scope'
        ),
      ]
    );
    expect((await client.query('SELECT * FROM pg_temp.content_list_projection')).rows).toHaveLength(
      1
    );
    await observe('2', 5);
    expect((await client.query('SELECT * FROM pg_temp.content_list_projection')).rows).toHaveLength(
      0
    );
    expect((await owner()).owner_organization_id).toBeNull();
    expect(
      (
        await client.query(
          'SELECT confirmed_provider_id,confirmed_provider_name FROM pg_temp.external_content_references'
        )
      ).rows
    ).toEqual([{ confirmed_provider_id: '2', confirmed_provider_name: 'Provider 2' }]);
    await client.query("UPDATE pg_temp.mainserver_data_provider_bindings SET status = 'verified'");
    await observe('2', 5);
    await observe('2', 5);
    expect((await owner()).owner_organization_id).toBe(organizationId);
    expect(
      (
        await client.query(
          "SELECT count(*)::int AS total FROM pg_temp.activity_logs WHERE event_type = 'iam.content.external_owner_changed'"
        )
      ).rows[0].total
    ).toBe(4);
    expect(
      (
        await client.query(
          "SELECT count(*)::int AS total FROM pg_temp.activity_logs WHERE event_type = 'iam.content.owner_reconciled'"
        )
      ).rows[0].total
    ).toBe(1);

    // New credentials can identify a different provider for the very same organization.
    await client.query(
      "UPDATE pg_temp.mainserver_data_provider_bindings SET data_provider_id = '3' WHERE data_provider_id = '2'"
    );
    await observe('3', 6);
    await observe('3', 6);
    expect((await owner()).owner_organization_id).toBe(organizationId);
    const providerChanges = async () =>
      (
        await client.query(`
      SELECT h.changed_fields, h.summary, a.payload->>'previous_provider' AS previous
      FROM pg_temp.content_history h JOIN pg_temp.activity_logs a ON a.payload->>'history_id' = h.id::text
      WHERE a.event_type = 'iam.content.external_owner_changed' AND a.payload->>'provider' = '3'
    `)
      ).rows;
    expect(await providerChanges()).toEqual([
      {
        changed_fields: ['sourceDataProviderId'],
        summary: 'Externe Änderung des Inhabers',
        previous: '2',
      },
    ]);

    // The Studio transfer already has a history entry when its provider is read back.
    await client.query(`
      UPDATE pg_temp.mainserver_mutation_journal SET provider_outcome='succeeded',
        reconciliation_status='complete', observed_data_provider_id='1';
      UPDATE pg_temp.contents SET owner_user_id='${userId}', owner_organization_id=NULL, organization_id=NULL;
      INSERT INTO pg_temp.content_history
        (id, instance_id, content_id, actor_display_name, action, summary, snapshot_json, mutation_ref, created_at)
      SELECT gen_random_uuid(), instance_id, id, 'Editor', 'updated', 'Inhaber übertragen', '{}', 'transfer',
        statement_timestamp() FROM pg_temp.contents;
    `);
    const countHistory = async () =>
      (await client.query('SELECT count(*) FROM pg_temp.content_history')).rows;
    const before = await countHistory();
    await observe('1', 7);
    expect(await countHistory()).toEqual(before);
    expect(
      (await client.query('SELECT confirmed_provider_id FROM pg_temp.external_content_references'))
        .rows
    ).toEqual([{ confirmed_provider_id: '1' }]);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
});
