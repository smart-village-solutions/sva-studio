// @vitest-environment node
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
