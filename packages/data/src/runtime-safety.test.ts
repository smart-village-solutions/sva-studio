import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const testDirectory = dirname(fileURLToPath(import.meta.url));
const readRepoFile = (relativePath: string) =>
  readFileSync(resolve(testDirectory, '..', '..', relativePath), 'utf8');

test('@sva/data stays a db-operations and compatibility package', () => {
  const indexSource = readRepoFile('data/src/index.ts').trim();
  const serverSource = readRepoFile('data/src/server.ts').trim();
  const iamCreateRepositorySource = readRepoFile(
    'data/src/iam/repositories/create-repository.ts'
  ).trim();
  const iamStatementsSource = readRepoFile('data/src/iam/repositories/statements.ts').trim();
  const iamTypesSource = readRepoFile('data/src/iam/repositories/types.ts').trim();
  const instanceIntegrationsSource = readRepoFile(
    'data/src/integrations/instance-integrations.ts'
  ).trim();
  const instanceIntegrationsServerSource = readRepoFile(
    'data/src/integrations/instance-integrations.server.ts'
  ).trim();
  const readmeSource = readRepoFile('data/README.md');
  const packageJsonSource = readRepoFile('data/package.json');
  const projectJsonSource = readRepoFile('data/project.json');

  expect(indexSource).toBe(
    "export { createDataClient } from '@sva/data-client';\nexport type { DataClientOptions } from '@sva/data-client';\nexport * from '@sva/data-repositories';"
  );
  assert.equal(serverSource, "export * from '@sva/data-repositories/server';");
  assert.equal(
    iamCreateRepositorySource,
    "export { createIamSeedRepository } from '@sva/data-repositories';"
  );
  assert.equal(iamStatementsSource, "export { iamSeedStatements } from '@sva/data-repositories';");
  assert.match(iamTypesSource, /from '@sva\/data-repositories';/);
  assert.match(instanceIntegrationsSource, /createCachedInstanceIntegrationLoader/);
  assert.match(instanceIntegrationsSource, /from '@sva\/data-repositories';/);
  assert.equal(
    instanceIntegrationsServerSource,
    "export {\n  loadInstanceIntegrationRecord,\n  resetInstanceIntegrationServerState,\n  saveInstanceIntegrationRecord,\n} from '@sva/data-repositories/server';\n\nexport type { InstanceIntegrationServerLoaderOptions } from '@sva/data-repositories/server';"
  );

  assert.match(readmeSource, /Dünne Kompatibilitätsshims und Boundary-Tests/);
  assert.match(readmeSource, /Nicht erlaubt:/);
  assert.match(readmeSource, /neue führende Persistenzimplementierungen/);
  assert.match(readmeSource, /neue fachliche Orchestrierung/);
  assert.match(readmeSource, /neue Sammelimporte als Bequemlichkeits-Fassade/);
  assert.match(packageJsonSource, /"svaPackageRoles": \[\s*"db-operations",\s*"compat"\s*\]/);
  assert.match(projectJsonSource, /"role:db-operations"/);
  assert.match(projectJsonSource, /"role:compat"/);
});

test('geo hierarchy migration validates only paths affected by the new edge', () => {
  const sql = readRepoFile('data/migrations/0016_iam_geo_hierarchy.sql');

  expect(sql).toMatch(/max_result_depth INTEGER/);
  assert.match(sql, /parent\.descendant_id = NEW\.ancestor_id/);
  assert.match(sql, /child\.ancestor_id = NEW\.descendant_id/);
  assert.doesNotMatch(
    sql,
    /WHERE h\.ancestor_id = NEW\.ancestor_id\s+OR h\.descendant_id = NEW\.descendant_id/
  );
});

test('bootstrap script validates usernames and uses identifier-safe grants', () => {
  const script = readRepoFile('data/scripts/bootstrap-app-user.sh');

  expect(script).toMatch(/IAM_DATABASE_URL username must match \^\[a-zA-Z0-9_\]\{1,63\}\$\./);
  assert.match(script, /POSTGRES_DB must match \^\[a-zA-Z0-9_\]\{1,63\}\$\./);
  assert.match(
    script,
    /-v postgres_db="\$\{POSTGRES_DB\}" -v app_user="\$\{app_user\}" -v app_password="\$\{app_password\}"/
  );
  assert.match(script, /GRANT CONNECT ON DATABASE :"postgres_db" TO :"app_user";/);
  assert.match(script, /GRANT CREATE ON DATABASE :"postgres_db" TO :"app_user";/);
  assert.match(script, /GRANT USAGE, CREATE ON SCHEMA public TO :"app_user";/);
  assert.match(script, /GRANT iam_app TO :"app_user";/);
  assert.match(script, /\\if :role_exists/);
  assert.doesNotMatch(script, /DO \\\$\\\$/);
  assert.doesNotMatch(script, /GRANT iam_app TO "\$\{app_user\}"/);
});

test('runtime bootstrap preserves tenant identity by reconciling existing active registry entries only', () => {
  const script = readRepoFile('../deploy/portainer/bootstrap-entrypoint.sh');

  expect(script).toContain("SELECT id FROM iam.instances WHERE status = 'active' ORDER BY id");
  expect(script).not.toContain('INSERT INTO iam.instances (id, display_name');
  expect(script).not.toContain('INSERT INTO iam.instance_hostnames');
  expect(script).not.toMatch(/UPDATE iam\.instance_hostnames\s+SET\s+is_primary = false/);
  expect(script).toContain('hostname.hostname = instances.primary_hostname');
});

test('migration script supports profile-specific postgres targets', () => {
  const script = readRepoFile('data/scripts/run-migrations.sh');

  expect(script).toMatch(/POSTGRES_SERVICE="\$\{POSTGRES_SERVICE:-postgres\}"/);
  assert.match(script, /POSTGRES_PASSWORD="\$\{POSTGRES_PASSWORD:-sva_local_dev_password\}"/);
  assert.match(
    script,
    /SVA_LOCAL_POSTGRES_CONTAINER_NAME="\$\{SVA_LOCAL_POSTGRES_CONTAINER_NAME:-\}"/
  );
  assert.match(script, /GOOSE_WRAPPER="\$\{GOOSE_WRAPPER:-packages\/data\/scripts\/goosew\.sh\}"/);
  assert.match(script, /Invalid goose command: '\$\{GOOSE_COMMAND\}'/);
  assert.match(
    script,
    /db_string="postgres:\/\/\$\{POSTGRES_USER\}@\$\{POSTGRES_HOST\}:\$\{POSTGRES_PORT\}\/\$\{POSTGRES_DB\}\?sslmode=disable"/
  );
  assert.match(script, /exec env PGPASSWORD="\$\{POSTGRES_PASSWORD\}" "\$\{GOOSE_WRAPPER\}"/);
});

test('destructive integration scripts isolate themselves from the default local development database', () => {
  const seedScript = readRepoFile('data/scripts/test-seeds.sh');
  const rlsScript = readRepoFile('data/scripts/test-rls.sh');
  const encryptionScript = readRepoFile('data/scripts/test-encryption.sh');

  for (const script of [seedScript, rlsScript, encryptionScript]) {
    expect(script).toMatch(
      /PROTECTED_DB_NAMES_REGEX="\$\{PROTECTED_DB_NAMES_REGEX:-\^\(sva_studio\|postgres\)\$\}"/
    );
    assert.match(script, /TEST_DB_NAME="\$\{TEST_DB_NAME:-\$\{sanitized_db_name:0:63\}\}"/);
    assert.match(script, /Refusing to run .* against protected database/);
    assert.match(script, /DROP DATABASE IF EXISTS "\$\{TEST_DB_NAME\}";/);
  }

  assert.match(
    seedScript,
    /POSTGRES_DB="\$\{TEST_DB_NAME\}" bash packages\/data\/scripts\/run-migrations\.sh up/
  );
  assert.match(
    seedScript,
    /POSTGRES_DB="\$\{TEST_DB_NAME\}" bash packages\/data\/scripts\/run-seeds\.sh/
  );

  assert.match(
    rlsScript,
    /POSTGRES_DB="\$\{TEST_DB_NAME\}" bash packages\/data\/scripts\/run-migrations\.sh up-to 22/
  );

  assert.match(
    encryptionScript,
    /IAM_DATABASE_URL="\$\{IAM_DATABASE_URL:-postgres:\/\/sva:sva_local_dev_password@localhost:5432\/\$\{TEST_DB_NAME\}\}"/
  );
  assert.match(
    encryptionScript,
    /POSTGRES_DB="\$\{TEST_DB_NAME\}" bash packages\/data\/scripts\/run-seeds\.sh/
  );
});

test('self-service permission change migration keeps admin inserts and rollback fail-closed', () => {
  const sql = readRepoFile('data/migrations/0042_iam_self_service_permission_change_requests.sql');

  expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS request_origin TEXT NOT NULL DEFAULT 'admin'/);
  assert.match(
    sql,
    /UPDATE iam\.permission_change_requests[\s\S]*SET request_note = COALESCE\(request_note, ''\)/
  );
  assert.match(
    sql,
    /IF EXISTS \(\s*SELECT 1[\s\S]*WHERE role_id IS NULL[\s\S]*RAISE EXCEPTION 'Cannot restore role_id NOT NULL/
  );
  assert.doesNotMatch(
    sql,
    /ALTER TABLE iam\.permission_change_requests\s+ALTER COLUMN role_id SET NOT NULL;[\s\S]*ALTER TABLE iam\.permission_change_requests\s+ALTER COLUMN request_note DROP NOT NULL/
  );
});

test('sidebar application permission migration adds navigation permissions for existing roles', () => {
  const sql = readRepoFile('data/migrations/0046_iam_sidebar_application_permissions.sql');

  expect(sql).toMatch(/'app\.read', 'app\.read', 'app', 'Show the app link in the sidebar'/);
  assert.match(
    sql,
    /'cockpit\.read', 'cockpit\.read', 'cockpit', 'Show the cockpit link in the sidebar'/
  );
  assert.match(sql, /WHERE role_key IN \('system_admin', 'instance_registry_admin'\)/);
  assert.match(sql, /grant_origin_kind,\s*access_scope/);
  assert.match(sql, /'seed',\s*'all'/);
  assert.match(
    sql,
    /DELETE FROM iam\.role_permissions[\s\S]*permission_key IN \('app\.read', 'cockpit\.read'\)/
  );
  assert.match(
    sql,
    /DELETE FROM iam\.permissions[\s\S]*permission_key IN \('app\.read', 'cockpit\.read'\)/
  );
});

test('sidebar application permission cache invalidation migration notifies affected instances', () => {
  const sql = readRepoFile(
    'data/migrations/0047_iam_sidebar_application_permission_cache_invalidation.sql'
  );

  expect(sql).toMatch(/iam_permission_snapshot_invalidation/);
  assert.match(sql, /json_build_object\(/);
  assert.match(sql, /'instanceId',\s*instance_id/);
  assert.match(sql, /'reason',\s*'sidebar_application_permissions_migrated'/);
  assert.match(sql, /'reason',\s*'sidebar_application_permissions_rolled_back'/);
  assert.match(sql, /SELECT pg_notify/);
});

test('platform tenant role split migration neutralizes tenant-side root role artifacts additively', () => {
  const sql = readRepoFile('data/migrations/0050_iam_platform_tenant_role_split.sql');
  const touchedInstancesOccurrences = sql.match(/WITH touched_instances AS \(/g) ?? [];

  expect(sql).toMatch(/CREATE TEMP TABLE migration_0050_touched_instances ON COMMIT DROP AS/);
  assert.match(sql, /DELETE FROM iam\.account_roles/);
  assert.match(sql, /DELETE FROM iam\.group_roles/);
  assert.match(
    sql,
    /DELETE FROM iam\.role_permissions[\s\S]*permission_key = 'instance\.registry\.manage'/
  );
  assert.match(sql, /\[legacy-root-role-in-tenant\]/);
  assert.match(sql, /\[legacy-bootstrap-role\]/);
  assert.match(sql, /is_system_role = false/);
  assert.match(sql, /platform_tenant_role_split_migrated/);
  assert.match(sql, /FROM migration_0050_touched_instances;/);
  assert.equal(touchedInstancesOccurrences.length, 2);
});

test('permission gate backfill migration seeds the new permission model for tenant governance paths', () => {
  const sql = readRepoFile('data/migrations/0051_iam_permission_gate_backfill.sql');

  expect(sql).toMatch(/'iam\.legalText\.read'/);
  assert.match(sql, /'iam\.governance\.write'/);
  assert.match(sql, /'iam\.dsr\.export'/);
  assert.match(sql, /'iam\.deletionRules\.write'/);
  assert.match(sql, /'iam\.monitoring\.read'/);
  assert.doesNotMatch(sql, /'app_manager', 'iam\.legalText\.read'/);
  assert.match(sql, /'support_admin', 'iam\.dsr\.write'/);
  assert.match(sql, /'security_admin', 'iam\.governance\.export'/);
  assert.match(sql, /grant_origin_kind,\s*access_scope/);
  assert.match(sql, /ON CONFLICT \(instance_id, permission_key\) DO UPDATE/);
  assert.match(sql, /iam_permission_snapshot_invalidation/);
  assert.match(sql, /permission_gate_backfill_migrated/);
  assert.match(sql, /permission_gate_backfill_rolled_back/);
});

test('experimental shell permission migration backfills the additive ui gate for existing roles', () => {
  const sql = readRepoFile('data/migrations/0052_iam_experimental_shell_permission.sql');

  expect(sql).toMatch(/'experimental\.read'/);
  assert.match(sql, /'experimental',\s*NULL,\s*'allow'/);
  assert.match(
    sql,
    /permission_key IN \('app\.read', 'cockpit\.read', 'iam\.monitoring\.read', 'feature\.toggle'\)/
  );
  assert.match(sql, /grant_origin_kind,\s*access_scope/);
  assert.match(sql, /'seed',\s*'all'/);
  assert.match(sql, /iam_permission_snapshot_invalidation/);
  assert.match(sql, /experimental_shell_permission_migrated/);
  assert.match(sql, /DELETE FROM iam\.permissions[\s\S]*permission_key = 'experimental\.read'/);
});

test('legacy standard role grant cleanup migration removes historical seed grants from deprecated tenant defaults', () => {
  const sql = readRepoFile('data/migrations/0053_iam_legacy_standard_role_grant_cleanup.sql');

  expect(sql).toMatch(/migration_0053_touched_instances/);
  assert.match(sql, /grant_origin_kind = 'seed'/);
  assert.match(
    sql,
    /role_key IN \(\s*'app_manager',\s*'feature-manager',\s*'interface-manager',\s*'designer',\s*'editor',\s*'moderator'\s*\)/
  );
  assert.match(
    sql,
    /permission_key IN \(\s*'app\.read',\s*'cockpit\.read',\s*'experimental\.read'/
  );
  assert.match(sql, /'iam\.monitoring\.write'/);
  assert.match(
    sql,
    /INSERT INTO iam\.role_permissions \(instance_id, role_id, permission_id, grant_origin_kind, access_scope\)/
  );
  assert.match(sql, /legacy_standard_role_grants_cleaned/);
  assert.match(sql, /legacy_standard_role_grants_restored/);
});

test('categories permission migration backfills additive plugin permissions without deleting existing tenant data', () => {
  const sql = readRepoFile('data/migrations/0054_iam_categories_permissions.sql');

  expect(sql).toMatch(/'categories\.read'/);
  assert.match(sql, /'categories\.create'/);
  assert.match(sql, /'categories\.update'/);
  assert.match(sql, /'categories\.delete'/);
  assert.match(sql, /ON CONFLICT \(instance_id, permission_key\) DO UPDATE/);
  assert.match(sql, /'system_admin', 'categories\.read'/);
  assert.match(sql, /'system_admin', 'categories\.delete'/);
  assert.match(
    sql,
    /INSERT INTO iam\.role_permissions \(instance_id, role_id, permission_id, grant_origin_kind, access_scope\)/
  );
  assert.match(sql, /ON CONFLICT \(instance_id, role_id, permission_id\) DO NOTHING/);
  assert.match(sql, /iam_permission_snapshot_invalidation/);
  assert.match(sql, /categories_permissions_migrated/);
  assert.match(sql, /non-destructive rollback intentionally omitted/i);
  assert.doesNotMatch(sql, /DELETE FROM iam\.permissions/);
  assert.doesNotMatch(sql, /DELETE FROM iam\.role_permissions/);
});

test('content author display migration keeps existing personal content user-authored', () => {
  const sql = readRepoFile('data/migrations/0062_iam_content_author_display_mode.sql');

  expect(sql).toMatch(
    /UPDATE iam\.contents\s+SET author_display_mode = 'user'\s+WHERE organization_id IS NULL;/
  );
  assert.match(
    sql,
    /UPDATE iam\.content_list_projection\s+SET author_display_mode = 'user'\s+WHERE source_system = 'iam'\s+AND organization_id IS NULL;/
  );
  assert.match(
    sql,
    /SET author_display_mode = content\.author_display_mode\s+FROM iam\.contents AS content/
  );
});

test('admin account hard-delete migration anonymizes retained content account references only via set null', () => {
  const sql = readRepoFile('data/migrations/0066_iam_admin_account_hard_delete.sql');
  const schemaSnapshot = readRepoFile('../docs/development/studio-db-schema-final.sql');
  const stillBlockingRestrictPaths = [
    'account_profile_corrections_account_membership_fk',
    'data_subject_export_jobs_target_membership_fk',
    'data_subject_requests_target_membership_fk',
    'delegations_membership_delegatee_fk',
    'delegations_membership_delegator_fk',
    'impersonation_sessions_membership_actor_fk',
    'impersonation_sessions_membership_target_fk',
    'legal_holds_account_membership_fk',
    'legal_text_acceptances_membership_fk',
    'permission_change_requests_membership_requester_fk',
    'permission_change_requests_membership_target_fk',
  ];

  expect(sql).toMatch(
    /ALTER TABLE iam\.content_history\s+ALTER COLUMN actor_account_id DROP NOT NULL;/
  );
  assert.match(sql, /ALTER TABLE iam\.contents\s+ALTER COLUMN author_account_id DROP NOT NULL,/);
  assert.match(
    sql,
    /ALTER TABLE iam\.contents[\s\S]*ALTER COLUMN creator_account_id DROP NOT NULL,/
  );
  assert.match(
    sql,
    /ALTER TABLE iam\.contents[\s\S]*ALTER COLUMN updater_account_id DROP NOT NULL;/
  );
  assert.match(
    sql,
    /ALTER TABLE iam\.content_history[\s\S]*DROP CONSTRAINT IF EXISTS content_history_actor_account_id_fkey,[\s\S]*ADD CONSTRAINT content_history_actor_account_id_fkey[\s\S]*REFERENCES iam\.accounts\(id\) ON DELETE SET NULL;/
  );
  assert.match(
    sql,
    /ALTER TABLE iam\.contents[\s\S]*DROP CONSTRAINT IF EXISTS contents_author_account_id_fkey,[\s\S]*ADD CONSTRAINT contents_author_account_id_fkey[\s\S]*REFERENCES iam\.accounts\(id\) ON DELETE SET NULL;/
  );
  assert.match(
    sql,
    /ALTER TABLE iam\.contents[\s\S]*DROP CONSTRAINT IF EXISTS contents_creator_account_id_fkey,[\s\S]*ADD CONSTRAINT contents_creator_account_id_fkey[\s\S]*REFERENCES iam\.accounts\(id\) ON DELETE SET NULL;/
  );
  assert.match(
    sql,
    /ALTER TABLE iam\.contents[\s\S]*DROP CONSTRAINT IF EXISTS contents_updater_account_id_fkey,[\s\S]*ADD CONSTRAINT contents_updater_account_id_fkey[\s\S]*REFERENCES iam\.accounts\(id\) ON DELETE SET NULL;/
  );
  for (const constraintName of stillBlockingRestrictPaths) {
    assert.doesNotMatch(sql, new RegExp(constraintName));
    assert.match(schemaSnapshot, new RegExp(`${constraintName}[\\s\\S]*ON DELETE RESTRICT;`));
  }
  assert.match(schemaSnapshot, /CREATE TABLE iam\.content_history \([\s\S]*actor_account_id uuid,/);
  assert.match(
    schemaSnapshot,
    /CREATE TABLE iam\.contents \([\s\S]*author_account_id uuid,[\s\S]*creator_account_id uuid,[\s\S]*updater_account_id uuid,/
  );
  assert.match(
    schemaSnapshot,
    /content_history_actor_account_id_fkey FOREIGN KEY \(actor_account_id\) REFERENCES iam\.accounts\(id\) ON DELETE SET NULL;/
  );
  assert.match(
    schemaSnapshot,
    /contents_author_account_id_fkey FOREIGN KEY \(author_account_id\) REFERENCES iam\.accounts\(id\) ON DELETE SET NULL;/
  );
  assert.match(
    schemaSnapshot,
    /contents_creator_account_id_fkey FOREIGN KEY \(creator_account_id\) REFERENCES iam\.accounts\(id\) ON DELETE SET NULL;/
  );
  assert.match(
    schemaSnapshot,
    /contents_updater_account_id_fkey FOREIGN KEY \(updater_account_id\) REFERENCES iam\.accounts\(id\) ON DELETE SET NULL;/
  );
  assert.match(
    sql,
    /RAISE EXCEPTION 'Cannot restore content account hard-delete constraints while anonymized rows exist\.'/
  );
});

test('activity log hard-delete compatibility migration removes immutable account foreign keys additively', () => {
  const sql = readRepoFile('data/migrations/0068_iam_activity_log_account_hard_delete_compat.sql');
  const schemaSnapshot = readRepoFile('../docs/development/studio-db-schema-final.sql');

  expect(sql).toMatch(
    /ALTER TABLE iam\.activity_logs[\s\S]*DROP CONSTRAINT IF EXISTS activity_logs_account_id_fkey,/
  );
  assert.match(
    sql,
    /ALTER TABLE iam\.activity_logs[\s\S]*DROP CONSTRAINT IF EXISTS activity_logs_subject_id_fkey;/
  );
  assert.match(
    sql,
    /ALTER TABLE iam\.platform_activity_logs[\s\S]*DROP CONSTRAINT IF EXISTS platform_activity_logs_account_id_fkey;/
  );
  assert.match(
    sql,
    /RAISE EXCEPTION 'Cannot restore activity log account foreign keys while orphaned audit references exist\.';/
  );
  assert.doesNotMatch(schemaSnapshot, /activity_logs_account_id_fkey FOREIGN KEY/);
  assert.doesNotMatch(schemaSnapshot, /activity_logs_subject_id_fkey FOREIGN KEY/);
  assert.doesNotMatch(schemaSnapshot, /platform_activity_logs_account_id_fkey FOREIGN KEY/);
});

test('content projection deleted-account fallback migration keeps trigger inserts compatible with anonymized content rows', () => {
  const sql = readRepoFile(
    'data/migrations/0069_iam_content_projection_deleted_account_fallback.sql'
  );
  const schemaSnapshot = readRepoFile('../docs/development/studio-db-schema-final.sql');

  expect(sql).toMatch(/COALESCE\(NEW\.creator_account_id::text, '__iam_author_deleted__'\)/);
  assert.match(sql, /COALESCE\(NEW\.updater_account_id::text, '__iam_author_deleted__'\)/);
  assert.match(
    schemaSnapshot,
    /COALESCE\(NEW\.creator_account_id::text, '__iam_author_deleted__'\)/
  );
  assert.match(
    schemaSnapshot,
    /COALESCE\(NEW\.updater_account_id::text, '__iam_author_deleted__'\)/
  );
});

test('categories instance-module migration backfills additive module assignments for mainserver content tenants', () => {
  const sql = readRepoFile('data/migrations/0055_iam_categories_instance_modules.sql');

  expect(sql).toMatch(/INSERT INTO iam\.instance_modules \(instance_id, module_id\)/);
  assert.match(sql, /SELECT DISTINCT/);
  assert.match(sql, /'categories'/);
  assert.match(sql, /module_id IN \('news', 'events', 'poi'\)/);
  assert.match(sql, /ON CONFLICT \(instance_id, module_id\) DO NOTHING/);
  assert.match(sql, /non-destructive rollback intentionally omitted/i);
  assert.doesNotMatch(sql, /DELETE FROM iam\.instance_modules/);
});

test('system admin core permission backfill migration restores missing tenant iam account-management grants additively', () => {
  const sql = readRepoFile('data/migrations/0056_iam_system_admin_core_permissions.sql');

  expect(sql).toMatch(/'iam\.user\.read'/);
  assert.match(sql, /'iam\.user\.write'/);
  assert.match(sql, /'iam\.role\.read'/);
  assert.match(sql, /'iam\.role\.write'/);
  assert.match(sql, /'iam\.org\.read'/);
  assert.match(sql, /'iam\.org\.write'/);
  assert.match(sql, /'system_admin', 'iam\.user\.read'/);
  assert.match(sql, /'system_admin', 'iam\.org\.write'/);
  assert.match(sql, /ON CONFLICT \(instance_id, permission_key\) DO UPDATE/);
  assert.match(
    sql,
    /INSERT INTO iam\.role_permissions \(instance_id, role_id, permission_id, grant_origin_kind, access_scope\)/
  );
  assert.match(sql, /ON CONFLICT \(instance_id, role_id, permission_id\) DO NOTHING/);
  assert.match(sql, /iam_permission_snapshot_invalidation/);
  assert.match(sql, /system_admin_core_permissions_migrated/);
  assert.match(sql, /non-destructive rollback intentionally omitted/i);
  assert.doesNotMatch(sql, /DELETE FROM iam\.permissions/);
  assert.doesNotMatch(sql, /DELETE FROM iam\.role_permissions/);
});

test('modules read permission migration backfills all tenants and grants only system administrators', () => {
  const sql = readRepoFile('data/migrations/0080_iam_modules_read_permission.sql');

  expect(sql).toMatch(/'modules\.read'/);
  assert.match(sql, /FROM iam\.instances instances/);
  assert.match(sql, /ON CONFLICT \(instance_id, permission_key\) DO UPDATE/);
  assert.match(sql, /WHERE roles\.role_key = 'system_admin'/);
  assert.match(
    sql,
    /INSERT INTO iam\.role_permissions \(instance_id, role_id, permission_id, grant_origin_kind, access_scope\)/
  );
  assert.match(sql, /ON CONFLICT \(instance_id, role_id, permission_id\) DO NOTHING/);
  assert.match(
    sql,
    /INSERT INTO iam\.permission_cache_instance_revisions \(instance_id, revision, updated_at\)/
  );
  assert.match(sql, /revision = iam\.permission_cache_instance_revisions\.revision \+ 1/);
  assert.match(sql, /'event', 'PermissionRevisionChanged'/);
  assert.match(sql, /'revisionScope', 'instance'/);
  assert.match(sql, /'newRevision', revision/);
  assert.match(sql, /iam_permission_snapshot_invalidation/);
  assert.match(sql, /modules_read_permission_migrated/);
  assert.match(sql, /non-destructive rollback intentionally omitted/i);
  assert.doesNotMatch(sql, /role_key IN/);
  assert.doesNotMatch(sql, /DELETE FROM iam\.permissions/);
  assert.doesNotMatch(sql, /DELETE FROM iam\.role_permissions/);
});

test('postal-code enrichment jobs are unique per instance while active', () => {
  const sql = readRepoFile(
    'data/migrations/0082_iam_waste_postal_code_enrichment_active_job_unique.sql'
  );
  const schemaSnapshot = readRepoFile('../docs/development/studio-db-schema-final.sql');

  for (const source of [sql, schemaSnapshot]) {
    expect(source).toMatch(
      /CREATE UNIQUE INDEX idx_studio_jobs_active_waste_postal_code_enrichment/
    );
    expect(source).toMatch(/ON iam\.studio_jobs(?: USING btree)? \(instance_id, job_type_id\)/);
    expect(source).toMatch(/job_type_id = 'waste-management\.enrich-postal-codes'/);
    expect(source).toMatch(/'queued'[^\n]*'running'[^\n]*'retrying'/);
  }
  expect(sql).toMatch(
    /DROP INDEX IF EXISTS iam\.idx_studio_jobs_active_waste_postal_code_enrichment/
  );
});

test('plugin activation policy migration preserves existing module assignments as manual enables', () => {
  const sql = readRepoFile('data/migrations/0088_iam_instance_module_activation_policy.sql');
  const schemaSnapshot = readRepoFile('../docs/development/studio-db-schema-final.sql');
  const upSql = sql.split('-- +goose Down')[0] ?? '';

  expect(upSql).toMatch(/ADD COLUMN activation_policy text NOT NULL DEFAULT 'optional'/);
  assert.match(upSql, /ADD COLUMN effective_active boolean NOT NULL DEFAULT true/);
  assert.match(
    upSql,
    /UPDATE iam\.instance_modules\s+SET\s+activation_origin = 'migration',\s+manual_override = 'enabled';/
  );
  assert.doesNotMatch(upSql, /DELETE FROM iam\.instance_modules/);
  assert.doesNotMatch(upSql, /TRUNCATE (?:TABLE )?iam\.instance_modules/);
  for (const source of [upSql, schemaSnapshot]) {
    expect(source).toMatch(
      /manual_override = 'enabled'(?:::text)?\)?\s+AND \(?activation_policy = 'optional'/
    );
    expect(source).toMatch(/activation_origin = 'policy_reconcile'/);
  }
});

test('instance time-zone migration and schema snapshot provide a safe generic default', () => {
  const sql = readRepoFile('data/migrations/0093_iam_instance_time_zone.sql');
  const schemaSnapshot = readRepoFile('../docs/development/studio-db-schema-final.sql');
  const upSql = sql.split('-- +goose Down')[0] ?? '';
  const downSql = sql.split('-- +goose Down')[1] ?? '';

  for (const source of [upSql, schemaSnapshot]) {
    expect(source).toMatch(
      /time_zone text (?:DEFAULT 'Europe\/Berlin'::text NOT NULL|NOT NULL DEFAULT 'Europe\/Berlin')/
    );
    expect(source).toMatch(/instances_time_zone_nonempty_chk/);
    expect(source).toMatch(/char_length\(btrim\(time_zone\)\)/i);
  }

  expect(downSql).toMatch(/DROP COLUMN time_zone/);
});

test('instance realm migration and schema snapshot enforce exclusive realm ownership', () => {
  const sql = readRepoFile('data/migrations/0094_iam_instance_auth_realm_unique.sql');
  const schemaSnapshot = readRepoFile('../docs/development/studio-db-schema-final.sql');
  const upSql = sql.split('-- +goose Down')[0] ?? '';
  const downSql = sql.split('-- +goose Down')[1] ?? '';

  expect(upSql.indexOf('LOCK TABLE iam.instances')).toBeLessThan(
    upSql.indexOf('ADD CONSTRAINT instances_auth_realm_unique')
  );
  expect(upSql).toMatch(/GROUP BY auth_realm\s+HAVING COUNT\(\*\) > 1/);
  expect(upSql).toContain('Cannot enforce exclusive Keycloak realm ownership');
  expect(upSql).not.toMatch(/\b(?:DELETE|UPDATE)\s+iam\.instances\b/);
  for (const source of [upSql, schemaSnapshot]) {
    expect(source).toMatch(/ADD CONSTRAINT instances_auth_realm_unique UNIQUE \(auth_realm\)/);
  }

  expect(downSql).toMatch(/DROP CONSTRAINT instances_auth_realm_unique/);
});

test('queued step migration keeps the earliest legacy step before enforcing uniqueness', () => {
  const sql = readRepoFile('data/migrations/0095_iam_keycloak_queued_step_unique.sql');
  const schemaSnapshot = readRepoFile('../docs/development/studio-db-schema-final.sql');
  const upSql = sql.split('-- +goose Down')[0] ?? '';

  expect(upSql).toMatch(
    /ROW_NUMBER\(\) OVER \(PARTITION BY run_id ORDER BY created_at ASC, id ASC\)/
  );
  expect(upSql.indexOf('DELETE FROM iam.instance_keycloak_provisioning_steps')).toBeLessThan(
    upSql.indexOf('CREATE UNIQUE INDEX idx_instance_keycloak_provisioning_steps_queued_unique')
  );
  for (const source of [upSql, schemaSnapshot]) {
    expect(source).toMatch(
      /CREATE UNIQUE INDEX idx_instance_keycloak_provisioning_steps_queued_unique[\s\S]+ON iam\.instance_keycloak_provisioning_steps[\s\S]+WHERE (?:\()?step_key = 'queued'/
    );
  }
});

test('instance provisioning orchestration migration and snapshot preserve leases and evidence', () => {
  const sql = readRepoFile('data/migrations/0096_iam_instance_provisioning_orchestration.sql');
  const schemaSnapshot = readRepoFile('../docs/development/studio-db-schema-final.sql');
  const upSql = sql.split('-- +goose Down')[0] ?? '';
  const downSql = sql.split('-- +goose Down')[1] ?? '';

  for (const source of [upSql, schemaSnapshot]) {
    expect(source).toMatch(/snapshot_version[\s\S]+desired_snapshot/);
    expect(source).toMatch(/child_keycloak_run_id[\s\S]+instance_keycloak_provisioning_runs/);
    expect(source).toMatch(/instance_provisioning_lease_pair_chk/);
    expect(source).toMatch(/instance_provisioning_completion_chk/);
    expect(source).toMatch(/idx_instance_provisioning_runs_claim/);
    expect(source).toMatch(/snapshot_version = '2\.0'/);
  }
  expect(upSql).not.toMatch(/\b(?:DELETE\s+FROM|TRUNCATE\s+TABLE)\b/);
  expect(downSql).toMatch(/DROP COLUMN IF EXISTS snapshot_version/);
});

test('server invitation template scope keeps inherited reads tenant-visible and writes platform-only', () => {
  const sql = readRepoFile('data/migrations/0099_iam_server_account_invitation_template_scope.sql');
  const schemaSnapshot = readRepoFile('../docs/development/studio-db-schema-final.sql');
  const upSql = sql.split('-- +goose Down')[0] ?? '';
  const downSql = sql.split('-- +goose Down')[1] ?? '';

  expect(upSql).toMatch(
    /ALTER POLICY server_account_invitation_templates_platform_scope[\s\S]+USING \(true\)[\s\S]+WITH CHECK \(iam\.current_instance_id\(\) IS NULL\)/
  );
  expect(schemaSnapshot).toMatch(
    /CREATE POLICY server_account_invitation_templates_platform_scope[\s\S]+USING \(true\) WITH CHECK \(\(iam\.current_instance_id\(\) IS NULL\)\)/
  );
  expect(downSql).toMatch(
    /USING \(iam\.current_instance_id\(\) IS NULL\)[\s\S]+WITH CHECK \(iam\.current_instance_id\(\) IS NULL\)/
  );
});

test('standalone app role can read and update the server invitation template after migration', () => {
  const sql = readRepoFile(
    'data/migrations/0100_iam_server_account_invitation_template_app_grant.sql'
  );
  const upSql = sql.split('-- +goose Down')[0] ?? '';

  expect(upSql).toMatch(/IF EXISTS \(SELECT 1 FROM pg_roles WHERE rolname = 'sva_app'\)/);
  expect(upSql).toMatch(
    /GRANT SELECT, UPDATE ON iam\.server_account_invitation_templates TO sva_app;/
  );
  expect(upSql).not.toMatch(/\b(?:INSERT|DELETE|ALL PRIVILEGES)\b/);
});

test('organization type migration and schema snapshot support associations and institutions', () => {
  const sql = readRepoFile(
    'data/migrations/0084_iam_organization_types_association_institution.sql'
  );
  const schemaSnapshot = readRepoFile('../docs/development/studio-db-schema-final.sql');
  const upSql = sql.split('-- +goose Down')[0] ?? '';
  const downSql = sql.split('-- +goose Down')[1] ?? '';

  for (const source of [upSql, schemaSnapshot]) {
    expect(source).toContain("'association'");
    expect(source).toContain("'institution'");
  }

  expect(downSql).not.toContain("'association'");
  expect(downSql).not.toContain("'institution'");
});

test('iam ownership authorization model migration replaces legacy ownership, direct permissions and deny effects', () => {
  const sql = readRepoFile('data/migrations/0061_iam_content_ownership_authorization_model.sql');

  expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS owner_user_id UUID NULL/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS owner_organization_id UUID NULL/);
  assert.doesNotMatch(sql, /owner_user_id = creator_account_id/);
  assert.doesNotMatch(sql, /owner_organization_id = organization_id/);
  assert.match(sql, /Existing rows without canonical owner columns remain ownerless intentionally/);
  assert.match(
    sql,
    /ALTER TABLE iam\.content_list_projection[\s\S]*ADD COLUMN IF NOT EXISTS owner_user_id UUID NULL/
  );
  assert.match(
    sql,
    /ALTER TABLE iam\.content_list_projection[\s\S]*ADD COLUMN IF NOT EXISTS owner_organization_id UUID NULL/
  );
  assert.match(sql, /DROP CONSTRAINT IF EXISTS content_list_projection_scope_key/);
  assert.match(sql, /UNIQUE NULLS NOT DISTINCT[\s\S]*owner_user_id[\s\S]*owner_organization_id/);
  assert.match(sql, /DROP TABLE IF EXISTS iam\.account_permissions/);
  assert.match(sql, /DROP COLUMN IF EXISTS effect/);
  assert.match(sql, /RAISE EXCEPTION 'iam\.permissions contains deny rows/);
  assert.doesNotMatch(sql, /DELETE FROM iam\.permissions/);
  assert.match(sql, /DROP INDEX IF EXISTS iam\.idx_permissions_instance_action_resource_effect/);
});

test('content projection legacy primary key migration preserves scoped mainserver snapshots', () => {
  const sql = readRepoFile('data/migrations/0064_content_projection_legacy_primary_key.sql');

  expect(sql).toMatch(/DROP CONSTRAINT IF EXISTS content_list_projection_pkey/);
  assert.match(sql, /content_list_projection_scope_key/);
  assert.match(sql, /Mainserver entity may be materialized for multiple organization\/user scopes/);
  assert.match(sql, /rollback is intentionally omitted/i);
  assert.doesNotMatch(sql, /ADD CONSTRAINT content_list_projection_pkey/);
  assert.doesNotMatch(sql, /DELETE FROM iam\.content_list_projection/);
});

test('runtime artifact verification runs workspace node helper via bash', () => {
  const script = readFileSync(
    resolve(testDirectory, '..', '..', '..', 'scripts/ci/verify-runtime-artifact.sh'),
    'utf8'
  );

  expect(script).toMatch(
    /bash "\$\{WORKSPACE_ROOT\}\/scripts\/ci\/run-workspace-node\.sh" <<'NODE'/
  );
  assert.match(
    script,
    /KEYCLOAK_PORT="\$\{KEYCLOAK_PORT\}" bash "\$\{WORKSPACE_ROOT\}\/scripts\/ci\/run-workspace-node\.sh" <<'NODE'/
  );
  assert.doesNotMatch(
    script,
    /(^|[^[:alnum:]_])"\$\{WORKSPACE_ROOT\}\/scripts\/ci\/run-workspace-node\.sh" <<'NODE'/
  );
  expect(script).toContain('SVA_PLUGIN_OPERATION_WORKER_ENABLED=false');
});

test('runtime artifact checks avoid stale images and dev JSX false positives', () => {
  const imageVerifyScript = readFileSync(
    resolve(testDirectory, '..', '..', '..', 'scripts/ci/verify-studio-image.sh'),
    'utf8'
  );
  const runtimeVerifyScript = readFileSync(
    resolve(testDirectory, '..', '..', '..', 'scripts/ci/verify-runtime-artifact.sh'),
    'utf8'
  );
  const portainerDockerfile = readFileSync(
    resolve(testDirectory, '..', '..', '..', 'deploy/portainer/Dockerfile'),
    'utf8'
  );
  const rootDockerfile = readFileSync(
    resolve(testDirectory, '..', '..', '..', 'Dockerfile'),
    'utf8'
  );
  const productionJsxRuntimeGuard = readFileSync(
    resolve(testDirectory, '..', '..', '..', 'scripts/ci/check-production-jsx-runtime.ts'),
    'utf8'
  );
  const dockerignore = readFileSync(
    resolve(testDirectory, '..', '..', '..', '.dockerignore'),
    'utf8'
  );
  const patchRuntimeArtifact = readFileSync(
    resolve(testDirectory, '..', '..', '..', 'scripts/ci/patch-runtime-artifact.ts'),
    'utf8'
  );
  const serverRuntimeGuardDist = readFileSync(
    resolve(testDirectory, '..', '..', '..', 'scripts/ci/server-runtime-guard-dist.ts'),
    'utf8'
  );
  const syncInjectedWorkspacePackages = readFileSync(
    resolve(testDirectory, '..', '..', '..', 'scripts/ci/sync-injected-workspace-packages.ts'),
    'utf8'
  );
  const studioProjectJson = readFileSync(
    resolve(testDirectory, '..', '..', '..', 'apps/sva-studio-react/project.json'),
    'utf8'
  );

  expect(imageVerifyScript).toMatch(/docker pull "\$\{IMAGE_REF\}"/);
  assert.doesNotMatch(imageVerifyScript, /skipped-local/);
  assert.match(
    imageVerifyScript,
    /docker image inspect "\$\{IMAGE_REF\}" > "\$\{IMAGE_INSPECT_PATH\}"/
  );
  assert.match(imageVerifyScript, /--slurpfile manifest "\$\{RUNTIME_MANIFEST_PATH\}"/);
  assert.match(imageVerifyScript, /--rawfile packages "\$\{PACKAGE_INVENTORY_PATH\}"/);
  assert.match(imageVerifyScript, /verify-studio-image-contract\.mjs/);
  assert.match(imageVerifyScript, /run_postgres_sql_with_retry\(\)/);
  assert.match(imageVerifyScript, /for _ in \$\(seq 1 10\); do/);
  assert.match(imageVerifyScript, /run_postgres_sql_with_retry "sva_studio"/);
  assert.match(imageVerifyScript, /-e "POSTGRES_HOST=\$\{POSTGRES_NAME\}"/);
  assert.match(imageVerifyScript, /STUDIO_JOB_WORKER_DB_PASSWORD=verify-worker-password/);
  assert.match(imageVerifyScript, /SVA_BOOTSTRAP_ENABLE_INSTANCE_RECONCILE=false/);
  assert.match(imageVerifyScript, /--entrypoint \.\/bootstrap-entrypoint\.sh/);
  assert.match(
    imageVerifyScript,
    /--entrypoint node \\\n {4}"\$\{IMAGE_REF\}" \.\/migrate-graphile-worker\.mjs/
  );
  assert.match(imageVerifyScript, /worker-bootstrap/);
  assert.match(imageVerifyScript, /graphile-worker-migrations/);

  assert.match(runtimeVerifyScript, /grep -E -q 'jsxDEV\|jsx-dev-runtime'/);
  assert.match(runtimeVerifyScript, /"\$\{SERVER_INDEX_PATH\}"/);
  assert.match(runtimeVerifyScript, /"\$\{PATCHED_SERVER_ENTRY_PATH\}"/);
  assert.match(runtimeVerifyScript, /"\$\{SERVER_CHUNK_PATH\}"/);
  assert.match(
    runtimeVerifyScript,
    /NITRO_SERVICE_ENTRY_PATH="\$\{APP_DIR\}\/\.output\/server\/_libs\/_\.mjs"/
  );
  assert.match(
    runtimeVerifyScript,
    /grep -Fq '\.\/_chunks\/ssr-renderer\.mjs' "\$\{SERVER_INDEX_PATH\}"/
  );
  assert.match(runtimeVerifyScript, /grep -Fq '\.\/_libs\/_\.mjs' "\$\{SERVER_INDEX_PATH\}"/);
  assert.match(
    runtimeVerifyScript,
    /grep -Fq '\.\.\/_ssr\/ssr\.mjs' "\$\{NITRO_SERVICE_ENTRY_PATH\}"/
  );
  assert.match(runtimeVerifyScript, /run_postgres_sql_with_retry\(\)/);
  assert.match(runtimeVerifyScript, /for _ in \$\(seq 1 10\); do/);
  assert.match(runtimeVerifyScript, /run_postgres_sql_with_retry "sva_studio"/);
  assert.doesNotMatch(
    runtimeVerifyScript,
    /grep -R -E 'jsxDEV\|jsx-dev-runtime' "\$\{APP_DIR\}\/\.output\/server"/
  );

  for (const dockerfile of [rootDockerfile, portainerDockerfile]) {
    assert.match(
      dockerfile,
      /pnpm exec tsx scripts\/ci\/check-production-jsx-runtime\.ts \/workspace\/apps\/sva-studio-react/
    );
    assert.doesNotMatch(
      dockerfile,
      /find \/workspace\/apps\/sva-studio-react\/\.output\/server -type f/
    );
  }
  assert.match(productionJsxRuntimeGuard, /collectRuntimeSpecifiers/);
  assert.match(productionJsxRuntimeGuard, /pendingModules/);
  assert.match(productionJsxRuntimeGuard, /stripKnownOptionalJsxDevReferences/);
  assert.match(portainerDockerfile, /RUN apk add --no-cache bash git/);
  assert.match(
    dockerignore,
    /^docs\n!docs\/changelog\/\n!docs\/changelog\/\*\*\n!docs\/user-documentation\/\ndocs\/user-documentation\/\*\n!docs\/user-documentation\/page-catalog\.json$/m
  );
  assert.match(dockerignore, /^\.git$/m);

  assert.match(patchRuntimeArtifact, /findPnpmPackageDir/);
  assert.match(
    patchRuntimeArtifact,
    /path\.join\(pnpmDir, entry\.name, 'node_modules', \.\.\.packageSegments\)/
  );
  assert.match(
    patchRuntimeArtifact,
    /path\.join\(currentDir, 'node_modules', \.\.\.packageSegments\)/
  );
  assert.match(
    patchRuntimeArtifact,
    /finalServerEntrySource\.includes\(nitroSsrServiceImportPath\)/
  );
  assert.match(
    patchRuntimeArtifact,
    /finalServerEntrySource\.includes\(nitroSsrRendererImportPath\)/
  );
  assert.doesNotMatch(patchRuntimeArtifact, /node_modules', '\.pnpm', 'node_modules'/);
  assert.doesNotMatch(patchRuntimeArtifact, /requireFromApp\.resolve/);

  assert.match(syncInjectedWorkspacePackages, /node_modules', '\.pnpm'/);
  assert.match(
    syncInjectedWorkspacePackages,
    /const replaceInjectedDist = async \(sourceDistDir: string, injectedPackageDir: string\) =>/
  );
  assert.match(
    syncInjectedWorkspacePackages,
    /await cp\(sourceDistDir, targetDistDir, \{ force: true, recursive: true \}\)/
  );
  assert.match(
    syncInjectedWorkspacePackages,
    /await replaceInjectedDist\(liveSourceDistDir, injectedCopy\.dir\)/
  );
  assert.match(
    syncInjectedWorkspacePackages,
    /if \(injectedCopy\.realDir === workspacePackage\.realDir\)/
  );

  assert.match(
    serverRuntimeGuardDist,
    /const replaceInjectedDist = \(sourceDistDir: string, injectedPackageDir: string\): void =>/
  );
  assert.match(
    serverRuntimeGuardDist,
    /const backupDistDir = path\.join\(injectedPackageDir, `\.dist-backup-\$\{swapSuffix\}`\);/
  );
  assert.match(serverRuntimeGuardDist, /fs\.renameSync\(targetDistDir, backupDistDir\)/);
  assert.match(serverRuntimeGuardDist, /fs\.renameSync\(stagedDistDir, targetDistDir\)/);
  assert.match(serverRuntimeGuardDist, /maxRetries: 5/);
  assert.doesNotMatch(
    serverRuntimeGuardDist,
    /fs\.rmSync\(targetDistDir, \{ recursive: true, force: true \}\)/
  );

  assert.match(
    studioProjectJson,
    /generate-studio-changelog-artifact\.ts --output \.generated\/studio-changelog\.json/
  );
  assert.doesNotMatch(studioProjectJson, /fs\.copyFileSync\('\.generated\/studio-changelog\.json'/);
  assert.match(
    studioProjectJson,
    /run-workspace-node\.sh --import tsx \.\.\/\.\.\/scripts\/ci\/patch-runtime-artifact\.ts \./
  );
  assert.doesNotMatch(
    studioProjectJson,
    /patch-runtime-artifact\.ts \. && bash \.\.\/\.\.\/scripts\/ci\/run-workspace-node\.sh --import tsx \.\.\/\.\.\/scripts\/ci\/sync-injected-workspace-packages\.ts \./
  );
  assert.match(
    runtimeVerifyScript,
    /"injected-workspace-sync": "\$\{INJECTED_WORKSPACE_SYNC_STATUS\}"/
  );
  assert.match(
    runtimeVerifyScript,
    /- \\`injected-workspace-sync\\`: \\`\$\{INJECTED_WORKSPACE_SYNC_STATUS\}\\`/
  );
});

test('production JSX guard limits plain Vite module comments to the optional helper', { timeout: 15_000 }, () => {
  const root = mkdtempSync(resolve(tmpdir(), 'runtime-guard-'));
  const server = resolve(root, '.output/server');
  const entry = resolve(server, 'index.mjs');
  const guard = resolve(testDirectory, '../../../scripts/ci/check-production-jsx-runtime.ts');
  const check = () => execFileSync('node', ['--import', 'tsx', guard, root]);
  const marker = '// ../../node_modules/.pnpm/hast-util-to-jsx-runtime@2.3.6/node_modules/hast-util-to-jsx-runtime/lib/index.js\n';
  const helper = 'function developmentCreate(filePath, jsxDEV) {\n  return jsxDEV(type, props, key, isStaticChildren, {\n  });\n}\n';
  try {
    mkdirSync(server, { recursive: true });
    writeFileSync(entry, marker + '// Optional development helper\n' + helper);
    check();
    writeFileSync(entry, marker + helper + 'jsxDEV(type, props);\n');
    expect(check).toThrowError(/Command failed/);
    writeFileSync(entry, marker + '// ../../src/other.js\n' + helper);
    expect(check).toThrowError(/Command failed/);
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});

test(
  'portable docker runtime guard follows reachable modules and excludes known compiler references',
  { timeout: 30_000 },
  () => {
    const tempRoot = mkdtempSync(resolve(tmpdir(), 'runtime-guard-'));
    const serverDir = resolve(tempRoot, '.output/server');
    const ssrDir = resolve(serverDir, '_ssr');
    const libraryDir = resolve(serverDir, '_libs');
    const chunksDir = resolve(serverDir, '_chunks');
    const otelChunkDir = resolve(serverDir, 'chunks/_');
    const recoveryChunkDir = resolve(serverDir, 'chunks/build');
    const guardScript = resolve(
      testDirectory,
      '..',
      '..',
      '..',
      'scripts/ci/check-production-jsx-runtime.ts'
    );

    try {
      mkdirSync(ssrDir, { recursive: true });
      mkdirSync(libraryDir, { recursive: true });
      mkdirSync(chunksDir, { recursive: true });
      mkdirSync(otelChunkDir, { recursive: true });
      mkdirSync(recoveryChunkDir, { recursive: true });
      writeFileSync(serverDir + '/index.mjs', 'import "./_chunks/ssr-renderer.mjs";\n');
      writeFileSync(
        resolve(chunksDir, 'ssr-renderer.mjs'),
        'export { service } from "../_libs/service.mjs";\n'
      );
      writeFileSync(
        resolve(libraryDir, 'service.mjs'),
        'export const service = import("../_ssr/ssr.mjs");\n'
      );
      writeFileSync(
        resolve(ssrDir, 'ssr.mjs'),
        'import "./server-test.mjs"; import "../_libs/hast-util-to-jsx-runtime+[...].mjs"; import "../_libs/typescript.mjs";\n'
      );
      const typeScriptCompilerReferences =
        'function getRuntime(base, options) {\n  return base ? `${base}/${options.jsx === 5 ? "jsx-dev-runtime" : "jsx-runtime"}` : void 0;\n}\nfunction getFactory(compilerOptions, isStaticChildren) {\n  return compilerOptions.jsx === 5 ? "jsxDEV" : isStaticChildren ? "jsxs" : "jsx";\n}\n';
      writeFileSync(resolve(libraryDir, 'typescript.mjs'), typeScriptCompilerReferences);
      writeFileSync(resolve(ssrDir, 'server-test.mjs'), 'export const chunk = "prod-runtime";\n');
      writeFileSync(resolve(ssrDir, 'commonjs.cjs'), 'require("./resolution-target");\n');
      writeFileSync(resolve(ssrDir, 'resolution-target.cjs'), 'export const decoy = "jsxDEV";\n');
      writeFileSync(
        resolve(ssrDir, 'resolution-target.js'),
        'export const actual = "prod-runtime";\n'
      );
      writeFileSync(
        resolve(otelChunkDir, 'server.mjs'),
        'export const preload = "prod-runtime";\n'
      );
      writeFileSync(
        resolve(recoveryChunkDir, 'server.mjs'),
        'export const recovery = "prod-runtime";\n'
      );
      writeFileSync(
        resolve(libraryDir, 'hast-util-to-jsx-runtime+[...].mjs'),
        '//#region ../../node_modules/.pnpm/hast-util-to-jsx-runtime@2.3.6/node_modules/hast-util-to-jsx-runtime/lib/index.js\n// Optional development helper\nfunction developmentCreate(filePath, jsxDEV) {\n  return jsxDEV(type, props, key, isStaticChildren, {\n  });\n}\n//#endregion\nexport const coalescedModule = "prod-runtime";\n'
      );

      execFileSync('node', ['--import', 'tsx', guardScript, tempRoot]);

      writeFileSync(
        resolve(libraryDir, 'typescript.mjs'),
        `${typeScriptCompilerReferences}import "react/jsx-dev-runtime";\n`
      );
      expect(() => execFileSync('node', ['--import', 'tsx', guardScript, tempRoot])).toThrowError(
        /Command failed/
      );
      writeFileSync(resolve(libraryDir, 'typescript.mjs'), typeScriptCompilerReferences);

      writeFileSync(resolve(ssrDir, 'server-test.mjs'), 'import "./commonjs.cjs";\n');
      execFileSync('node', ['--import', 'tsx', guardScript, tempRoot]);
      writeFileSync(
        resolve(ssrDir, 'resolution-target.cjs'),
        'export const decoy = "prod-runtime";\n'
      );
      writeFileSync(resolve(ssrDir, 'resolution-target.js'), 'export const actual = "jsxDEV";\n');
      expect(() => execFileSync('node', ['--import', 'tsx', guardScript, tempRoot])).toThrowError(
        /Command failed/
      );
      writeFileSync(
        resolve(ssrDir, 'resolution-target.js'),
        'export const actual = "prod-runtime";\n'
      );
      writeFileSync(resolve(ssrDir, 'template-target.mjs'), 'export const template = "jsxDEV";\n');
      writeFileSync(resolve(ssrDir, 'server-test.mjs'), 'import(`./template-target.mjs`);\n');
      expect(() => execFileSync('node', ['--import', 'tsx', guardScript, tempRoot])).toThrowError(
        /Command failed/
      );
      writeFileSync(resolve(ssrDir, 'extensionless-target'), 'module.exports = "jsxDEV";\n');
      writeFileSync(resolve(ssrDir, 'server-test.mjs'), 'require("./extensionless-target");\n');
      expect(() => execFileSync('node', ['--import', 'tsx', guardScript, tempRoot])).toThrowError(
        /Command failed/
      );
      writeFileSync(resolve(ssrDir, 'payload.custom'), 'module.exports = "jsxDEV";\n');
      writeFileSync(resolve(ssrDir, 'server-test.mjs'), 'require("./payload.custom");\n');
      expect(() => execFileSync('node', ['--import', 'tsx', guardScript, tempRoot])).toThrowError(
        /Development-JSX: .*payload\.custom/
      );
      writeFileSync(
        resolve(ssrDir, 'server-test.mjs'),
        'require("./payload.custom");\nimport("./payload.custom");\n'
      );
      expect(() => execFileSync('node', ['--import', 'tsx', guardScript, tempRoot])).toThrowError(
        /Development-JSX: .*payload\.custom/
      );
      writeFileSync(resolve(ssrDir, 'server-test.mjs'), 'import("./payload.custom");\n');
      execFileSync('node', ['--import', 'tsx', guardScript, tempRoot]);
      writeFileSync(resolve(ssrDir, 'payload.json'), '{ "marker": "jsxDEV" }\n');
      writeFileSync(resolve(ssrDir, 'addon.node'), 'require("./missing"); jsxDEV\n');
      writeFileSync(
        resolve(ssrDir, 'server-test.mjs'),
        'require("./payload.json");\nrequire("./addon.node");\n'
      );
      execFileSync('node', ['--import', 'tsx', guardScript, tempRoot]);
      writeFileSync(resolve(ssrDir, 'server-test.mjs'), 'export const chunk = "prod-runtime";\n');

      writeFileSync(resolve(otelChunkDir, 'server.mjs'), 'const preload = "jsxDEV";\n');
      expect(() => execFileSync('node', ['--import', 'tsx', guardScript, tempRoot])).toThrowError(
        /Command failed/
      );

      writeFileSync(
        resolve(otelChunkDir, 'server.mjs'),
        'export const preload = "prod-runtime";\n'
      );
      writeFileSync(resolve(recoveryChunkDir, 'server.mjs'), 'const recovery = "jsxDEV";\n');
      expect(() => execFileSync('node', ['--import', 'tsx', guardScript, tempRoot])).toThrowError(
        /Command failed/
      );

      writeFileSync(
        resolve(recoveryChunkDir, 'server.mjs'),
        'export const recovery = "prod-runtime";\n'
      );
      writeFileSync(
        resolve(libraryDir, 'hast-util-to-jsx-runtime+[...].mjs'),
        '//#region ../../node_modules/.pnpm/hast-util-to-jsx-runtime@2.3.6/node_modules/hast-util-to-jsx-runtime/lib/index.js\nfunction developmentCreate(filePath, jsxDEV) {\n  return jsxDEV(type, props, key, isStaticChildren, {\n  });\n}\nconst inlinedDevelopmentTransform = "jsxDEV";\n//#endregion\nexport const coalescedModule = "prod-runtime";\n'
      );
      expect(() => execFileSync('node', ['--import', 'tsx', guardScript, tempRoot])).toThrowError(
        /Command failed/
      );

      writeFileSync(
        resolve(libraryDir, 'hast-util-to-jsx-runtime+[...].mjs'),
        '//#region ../../node_modules/.pnpm/hast-util-to-jsx-runtime@2.3.6/node_modules/hast-util-to-jsx-runtime/lib/index.js\nfunction developmentCreate(filePath, jsxDEV) {\n  return jsxDEV(type, props, key, isStaticChildren, {\n  });\n}\n//#endregion\nexport const coalescedModule = "prod-runtime";\n'
      );
      writeFileSync(resolve(ssrDir, 'server-test.mjs'), 'import "react/jsx-dev-runtime";\n');

      expect(() => execFileSync('node', ['--import', 'tsx', guardScript, tempRoot])).toThrowError(
        /Command failed/
      );
    } finally {
      rmSync(tempRoot, { force: true, recursive: true });
    }
  }
);

test(
  'injected workspace sync copies dist into pnpm store package copies',
  { timeout: 15_000 },
  () => {
    const tempRoot = mkdtempSync(resolve(tmpdir(), 'sync-injected-workspace-'));
    const appDir = resolve(tempRoot, 'apps', 'demo-app');
    const sourcePackageDir = resolve(tempRoot, 'packages', 'demo-lib');
    const sourceDistDir = resolve(sourcePackageDir, 'dist');
    const injectedPackageDir = resolve(
      tempRoot,
      'node_modules',
      '.pnpm',
      '@sva+demo-lib@file+packages+demo-lib',
      'node_modules',
      '@sva',
      'demo-lib'
    );
    const syncScriptPath = resolve(
      testDirectory,
      '..',
      '..',
      '..',
      'scripts',
      'ci',
      'sync-injected-workspace-packages.ts'
    );
    const workspaceNodeScriptPath = resolve(
      testDirectory,
      '..',
      '..',
      '..',
      'scripts',
      'ci',
      'run-workspace-node.sh'
    );

    try {
      mkdirSync(sourceDistDir, { recursive: true });
      mkdirSync(appDir, { recursive: true });
      mkdirSync(injectedPackageDir, { recursive: true });

      writeFileSync(
        resolve(tempRoot, 'pnpm-workspace.yaml'),
        'packages:\n  - apps/*\n  - packages/*\n'
      );
      writeFileSync(resolve(appDir, 'package.json'), JSON.stringify({ name: 'demo-app' }));
      writeFileSync(
        resolve(sourcePackageDir, 'package.json'),
        JSON.stringify({ name: '@sva/demo-lib', type: 'module' })
      );
      writeFileSync(resolve(sourceDistDir, 'index.js'), 'export const synced = true;\n');
      writeFileSync(
        resolve(injectedPackageDir, 'package.json'),
        JSON.stringify({ name: '@sva/demo-lib', type: 'module' })
      );
      mkdirSync(resolve(appDir, 'node_modules', '@sva'), { recursive: true });
      symlinkSync(injectedPackageDir, resolve(appDir, 'node_modules', '@sva', 'demo-lib'), 'dir');

      execFileSync('bash', [workspaceNodeScriptPath, '--import', 'tsx', syncScriptPath, appDir], {
        cwd: resolve(testDirectory, '..', '..', '..'),
        stdio: 'pipe',
      });

      expect(readFileSync(resolve(injectedPackageDir, 'dist', 'index.js'), 'utf8')).toBe(
        'export const synced = true;\n'
      );
    } finally {
      rmSync(tempRoot, { force: true, recursive: true });
    }
  }
);

test('public waste build syncs injected workspace packages before vite resolves server imports', () => {
  const publicWastePackageJson = readFileSync(
    resolve(testDirectory, '..', '..', '..', 'apps/public-waste-calendar-web/package.json'),
    'utf8'
  );
  const publicWasteProjectJson = readFileSync(
    resolve(testDirectory, '..', '..', '..', 'apps/public-waste-calendar-web/project.json'),
    'utf8'
  );

  expect(publicWastePackageJson).toMatch(
    /pnpm exec tsx \.\.\/\.\.\/scripts\/ci\/sync-injected-workspace-packages\.ts \. && rm -rf dist && vite build --outDir dist\/client && pnpm exec tsc -p tsconfig\.server\.json/
  );
  assert.match(
    publicWasteProjectJson,
    /"dependsOn": \["\^build"\][\s\S]*"inputs": \[[\s\S]*sync-injected-workspace-packages\.ts[\s\S]*\]/
  );
});

test('sva-studio-react vite SSR config resolves mail-runtime from workspace source', () => {
  const viteConfig = readRepoFile('../apps/sva-studio-react/vite.config.ts');

  expect(viteConfig).toMatch(
    /'@sva\/mail-runtime': resolveAppPath\('\.\.\/\.\.\/packages\/mail-runtime\/src\/index\.ts'\)/
  );
  assert.match(viteConfig, /'@sva\/mail-runtime',/);
  assert.match(viteConfig, /'\.localhost'/);
  assert.doesNotMatch(viteConfig, /lvh\.me/);
});

test('sva-studio-react resolves the SSF runtime through one workspace module graph', () => {
  const viteConfig = readRepoFile('../apps/sva-studio-react/vite.config.ts');

  expect(viteConfig).toMatch(
    /'@sva\/plugin-ssf\/runtime': resolveAppPath\('\.\.\/\.\.\/packages\/plugin-ssf\/src\/runtime\.ts'\)/
  );
});

test('sva-studio-react vite SSR config resolves DSR persistence from workspace source', () => {
  const viteConfig = readRepoFile('../apps/sva-studio-react/vite.config.ts');

  expect(viteConfig).toMatch(
    /'@sva\/iam-governance\/dsr-persistence': resolveAppPath\(\s*'\.\.\/\.\.\/packages\/iam-governance\/src\/dsr-persistence\.ts'\s*\)/
  );
});

test('sva-studio-react vitest shared config resolves mail-runtime from workspace source', () => {
  const vitestSharedConfig = readRepoFile('../apps/sva-studio-react/vitest.shared.ts');

  expect(vitestSharedConfig).toMatch(
    /'@sva\/mail-runtime': fileURLToPath\(\s*new URL\('\.\.\/\.\.\/packages\/mail-runtime\/src\/index\.ts', import\.meta\.url\)\s*\)/
  );
});

test('sva-studio-react vitest shared config resolves the SSF runtime from workspace source', () => {
  const vitestConfig = readRepoFile('../apps/sva-studio-react/vitest.shared.ts');

  expect(vitestConfig).toMatch(
    /'@sva\/plugin-ssf\/runtime': fileURLToPath\(\s*new URL\('\.\.\/\.\.\/packages\/plugin-ssf\/src\/runtime\.ts', import\.meta\.url\)\s*\)/
  );
});
