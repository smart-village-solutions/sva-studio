import { describe, expect, it, vi } from 'vitest';

const {
  migrateWasteTenantDatabase,
  migrateWasteTenantDatabases,
  parseDatabasePort,
  selectWasteTenantMigrations,
  validateWasteTenantMigrations,
  wasteTenantMigrations,
} = await import('./migrate-waste-tenants.mjs');

const migrationId = '20260816_01_add_waste_city_postal_code';
const tourShiftMigrationId = '20260816_02_tour_date_shift_date_contract';
const germanNumericCollationMigrationId = '20260824_01_add_german_numeric_collation';
const mainserverRevisionMigrationId = '20260827_01_add_mainserver_source_revision';
const disruptionSettingsMigrationId = '20260901_01_add_waste_disruption_settings';
const wasteTourStatusMigrationId = '20260915_01_add_waste_tour_status';
const tourFractionsMigrationId = '20261030_01_expand_waste_tour_fractions';
const emailReminderSettingsMigrationId = '20261018_01_add_waste_email_reminder_settings';
const emailAddressRedactionMigrationId = '20261123_01_allow_waste_subscription_address_redaction';
const cancellationMigrationId = '20261130_01_allow_waste_tour_pickup_cancellations';
const wasteTourReviewMigrationId = '20261128_01_add_waste_tour_review';
const emailReminderTimingMigrationId = '20261203_01_add_waste_email_reminder_timing';

const namesFor = (instanceId: string) => ({
  appRole: `${instanceId}_app`,
  database: `${instanceId}_db`,
  migratorRole: `${instanceId}_migrator`,
  ownerRole: `${instanceId}_owner`,
  publicAppRole: `${instanceId}_public`,
});

const createTenantClient = ({
  appliedMigrationIds = [],
  failMessage = 'database_failure',
  failOnSql,
  collationVerificationSatisfied = true,
  mainserverRevisionVerificationSatisfied = true,
  tourShiftVerificationSatisfied = true,
  verificationSatisfied = true,
}: {
  readonly appliedMigrationIds?: readonly string[];
  readonly failMessage?: string;
  readonly failOnSql?: string;
  readonly collationVerificationSatisfied?: boolean;
  readonly mainserverRevisionVerificationSatisfied?: boolean;
  readonly tourShiftVerificationSatisfied?: boolean;
  readonly verificationSatisfied?: boolean;
} = {}) => ({
  end: vi.fn().mockResolvedValue(undefined),
  query: vi.fn(async (sql: string) => {
    if (failOnSql && sql.includes(failOnSql)) throw new Error(failMessage);
    if (sql.includes('SELECT migration_id')) {
      return { rows: appliedMigrationIds.map((migration_id) => ({ migration_id })) };
    }
    if (sql.includes('FROM pg_trigger AS trigger_row')) {
      return { rows: [{ satisfied: mainserverRevisionVerificationSatisfied }] };
    }
    if (sql.includes('information_schema.columns')) {
      return {
        rows: [
          {
            satisfied: sql.includes('pg_get_indexdef')
              ? tourShiftVerificationSatisfied
              : verificationSatisfied,
          },
        ],
      };
    }
    if (sql.includes('FROM pg_collation')) {
      return { rows: [{ satisfied: collationVerificationSatisfied }] };
    }
    return { rows: [] };
  }),
});

const queriedSql = (client: ReturnType<typeof createTenantClient>) =>
  client.query.mock.calls.map(([sql]) => sql).join('\n');

const createAdminClient = (rows: readonly object[]) => ({
  query: vi.fn(async (sql: string) => ({
    rows: sql.includes('SELECT instance_id') ? rows : [],
  })),
});

describe('Waste-Tenant-Migration', () => {
  it('excludes contract by default and requires an explicit valid confirmation', () => {
    expect(selectWasteTenantMigrations()).toBe(wasteTenantMigrations);
    expect(selectWasteTenantMigrations('false')).toBe(wasteTenantMigrations);
    expect(selectWasteTenantMigrations('true').at(-1)?.id).toBe('20261030_02_contract_waste_tour_fractions');
    expect(() => selectWasteTenantMigrations('yes')).toThrow('waste_migration_contract_confirmation_invalid');
  });
  it('contains the additive postal-code, tour-shift, collation, and source-revision contracts', () => {
    expect(validateWasteTenantMigrations(wasteTenantMigrations)).toBe(wasteTenantMigrations);
    expect(wasteTenantMigrations).toHaveLength(12);
    const reviewMigration = wasteTenantMigrations.find(({ id }) => id === wasteTourReviewMigrationId);
    expect(wasteTenantMigrations.at(-2)).toMatchObject({ id: cancellationMigrationId });
    const timingMigration = wasteTenantMigrations.at(-1);
    expect(timingMigration).toMatchObject({ id: emailReminderTimingMigrationId });
    expect(timingMigration?.statements.join('\n')).not.toMatch(/\b(?:DELETE|DROP|TRUNCATE|UPDATE)\b/u);
    expect(timingMigration?.verification.sql).toContain('waste_email_reminder_subscription_items_timing_check');
    expect(reviewMigration).toMatchObject({ id: wasteTourReviewMigrationId });
    expect(reviewMigration?.statements.some((sql) => /^(?:DELETE|TRUNCATE|UPDATE)\b/u.test(sql.trim()))).toBe(false);
    const redactionMigration = wasteTenantMigrations.find(({ id }) => id === emailAddressRedactionMigrationId);
    expect(redactionMigration?.statements.join('\n')).not.toMatch(/\b(?:DELETE|TRUNCATE|UPDATE)\b/u);
    expect(redactionMigration?.verification.sql).toContain('waste_email_reminder_subscriptions_live_address_check');
    expect(wasteTenantMigrations[0]).toMatchObject({
      id: migrationId,
      statements: ['ALTER TABLE public.waste_cities ADD COLUMN IF NOT EXISTS postal_code TEXT;'],
    });
    expect(wasteTenantMigrations[0]?.statements.join('\n')).not.toMatch(
      /\b(?:DELETE|DROP|TRUNCATE|UPDATE)\b/u
    );
    expect(wasteTenantMigrations[1]).toMatchObject({ id: tourShiftMigrationId });
    expect(wasteTenantMigrations[1]?.statements.join('\n')).toContain(
      'waste_migration_tour_date_shift_data_present'
    );
    expect(wasteTenantMigrations[1]?.statements.join('\n')).toContain(
      'ALTER COLUMN original_date TYPE DATE'
    );
    expect(wasteTenantMigrations[1]?.statements.join('\n')).toContain("data_type <> 'date'");
    expect(wasteTenantMigrations[1]?.verification.sql).toContain('pg_get_indexdef');
    expect(wasteTenantMigrations[1]?.verification.sql).toContain('pg_get_expr');
    expect(wasteTenantMigrations[1]?.verification.sql).toContain('indnkeyatts = 3');
    expect(wasteTenantMigrations[1]?.verification.sql).toContain('nothas_year');
    expect(wasteTenantMigrations[2]).toMatchObject({
      id: germanNumericCollationMigrationId,
      statements: [
        "CREATE COLLATION IF NOT EXISTS public.sva_de_numeric (provider = icu, locale = 'de-u-kn-true-ks-level2', deterministic = false);",
      ],
    });
    expect(wasteTenantMigrations[2]?.verification.sql).toContain('FROM pg_collation');
    expect(wasteTenantMigrations[2]?.verification.sql).toContain(
      'FROM pg_collation AS collation_row'
    );
    expect(wasteTenantMigrations[2]?.verification.sql).toContain("collprovider = 'i'");
    expect(wasteTenantMigrations[2]?.verification.sql).toContain(
      'NOT collation_row.collisdeterministic'
    );
    expect(wasteTenantMigrations[2]?.verification.sql).toContain(
      'collation_row.collversion = pg_collation_actual_version(collation_row.oid)'
    );
    expect(wasteTenantMigrations[3]).toMatchObject({ id: mainserverRevisionMigrationId });
    expect(wasteTenantMigrations[3]?.statements.join('\n')).toContain(
      'CREATE TABLE IF NOT EXISTS public.waste_mainserver_source_state'
    );
    expect(wasteTenantMigrations[3]?.statements.join('\n')).toContain(
      'SECURITY DEFINER SET search_path = pg_catalog'
    );
    expect(wasteTenantMigrations[3]?.verification.sql).toContain('FROM pg_trigger AS trigger_row');
    expect(wasteTenantMigrations[3]?.verification.values).toEqual([28]);
    expect(wasteTenantMigrations[4]).toMatchObject({ id: disruptionSettingsMigrationId });
    expect(wasteTenantMigrations[4]?.statements.join('\n')).toContain(
      'disruption_location_enabled BOOLEAN NOT NULL DEFAULT FALSE'
    );
    expect(wasteTenantMigrations[4]?.statements.join('\n')).toContain(
      'disruption_all_locations_enabled BOOLEAN NOT NULL DEFAULT FALSE'
    );
    expect(wasteTenantMigrations[4]?.verification.sql).toContain("column_default = 'false'");
    expect(wasteTenantMigrations[5]).toMatchObject({ id: wasteTourStatusMigrationId });
    expect(wasteTenantMigrations[5]?.statements.join('\n')).toContain(
      "CASE WHEN active THEN 'published' ELSE 'draft' END"
    );
    expect(wasteTenantMigrations[5]?.statements.join('\n')).toContain(
      'waste_tours_sync_status_active'
    );
    expect(wasteTenantMigrations[5]?.statements.join('\n')).toContain(
      'waste_tours_a_validate_status_write'
    );
    expect(wasteTenantMigrations[5]?.statements.join('\n')).toContain(
      'waste_tours_a_validate_active_write'
    );
    expect(wasteTenantMigrations[5]?.statements).toContain(
      'ALTER TABLE public.waste_tours ALTER COLUMN active DROP DEFAULT;'
    );
    expect(wasteTenantMigrations[5]?.statements).toContain(
      'ALTER TABLE public.waste_tours ALTER COLUMN status DROP DEFAULT;'
    );
    expect(wasteTenantMigrations[5]?.statements.join('\n')).toContain(
      'UPDATE OF waste_fraction_ids, recurrence, custom_recurrence_id, first_date, end_date, custom_dates, status, active'
    );
    expect(wasteTenantMigrations[5]?.verification.sql).toContain('idx_waste_tours_status');
    expect(wasteTenantMigrations[5]?.verification.sql).toContain(
      'sva_mainserver_revision_tours_update'
    );
    expect(wasteTenantMigrations[6]).toMatchObject({ id: emailReminderSettingsMigrationId });
    expect(wasteTenantMigrations[6]?.statements.join('\n')).toContain(
      'email_reminder_config JSONB'
    );
    expect(wasteTenantMigrations[6]?.statements.join('\n')).toContain(
      'email_reminder_signing_secret TEXT'
    );
  });

  it('rejects duplicate migration identifiers before connecting to a tenant', () => {
    expect(() =>
      validateWasteTenantMigrations([wasteTenantMigrations[0], wasteTenantMigrations[0]])
    ).toThrow('waste_migration_catalog_id_invalid');
  });

  it('accepts only valid PostgreSQL ports', () => {
    expect(parseDatabasePort('5432', 'invalid_port')).toBe(5432);
    expect(() => parseDatabasePort('not-a-port', 'invalid_port')).toThrow('invalid_port');
    expect(() => parseDatabasePort('65536', 'invalid_port')).toThrow('invalid_port');
  });

  it('migrates ready and disabled tenant databases in isolated transactions', async () => {
    const adminClient = createAdminClient([
      { database_name: 'alpha_db', instance_id: 'alpha', status: 'ready' },
      { database_name: 'beta_db', instance_id: 'beta', status: 'disabled' },
    ]);
    const tenantClients = new Map<string, ReturnType<typeof createTenantClient>>();
    const connectTenant = vi.fn(async (database: string) => {
      const client = createTenantClient();
      tenantClients.set(database, client);
      return client;
    });

    await expect(
      migrateWasteTenantDatabases({ adminClient, connectTenant, deriveNames: namesFor })
    ).resolves.toEqual({ appliedMigrationCount: 2 * wasteTenantMigrations.length, migratedTenantCount: 2, status: 'ok' });

    for (const database of ['alpha_db', 'beta_db']) {
      const client = tenantClients.get(database);
      if (!client) throw new Error(`missing_test_tenant_client:${database}`);
      expect(queriedSql(client)).toContain('BEGIN;');
      expect(queriedSql(client)).toContain('ADD COLUMN IF NOT EXISTS postal_code TEXT');
      expect(queriedSql(client)).toContain('COMMIT;');
      expect(queriedSql(client)).not.toContain('ROLLBACK;');
      expect(client.end).toHaveBeenCalledOnce();
    }
    const adminSql = adminClient.query.mock.calls.map(([sql]) => sql).join('\n');
    expect(adminSql).toContain('LOCK TABLE iam.instance_waste_provisioning IN SHARE MODE');
    expect(adminSql).toContain('COMMIT;');
    expect(adminSql).not.toContain('ROLLBACK;');
  });

  it('holds the inventory stable and fails before tenant access during provisioning', async () => {
    const connectTenant = vi.fn();
    const adminClient = createAdminClient([
      { database_name: 'alpha_db', instance_id: 'alpha', status: 'provisioning' },
    ]);

    await expect(
      migrateWasteTenantDatabases({ adminClient, connectTenant, deriveNames: namesFor })
    ).rejects.toThrow('waste_migration_provisioning_in_progress');

    expect(connectTenant).not.toHaveBeenCalled();
    const adminSql = adminClient.query.mock.calls.map(([sql]) => sql).join('\n');
    expect(adminSql).toContain('LOCK TABLE iam.instance_waste_provisioning IN SHARE MODE');
    expect(adminSql).toContain('ROLLBACK;');
    expect(adminSql).not.toContain('COMMIT;');
  });

  it('verifies but does not reapply an already recorded migration', async () => {
    const client = createTenantClient({
      appliedMigrationIds: wasteTenantMigrations.map(({ id }) => id),
    });

    await expect(
      migrateWasteTenantDatabase({
        appRole: 'alpha_app',
        client,
        migrations: wasteTenantMigrations,
        ownerRole: 'alpha_owner',
        publicAppRole: 'alpha_public',
      })
    ).resolves.toEqual({ appliedMigrationCount: 0 });

    expect(queriedSql(client)).toContain('information_schema.columns');
    expect(queriedSql(client)).not.toContain('ADD COLUMN IF NOT EXISTS postal_code TEXT');
    expect(queriedSql(client)).not.toContain('INSERT INTO public.sva_waste_schema_migrations');
    expect(queriedSql(client)).toContain('COMMIT;');
    expect(queriedSql(client)).toContain(
      'REVOKE ALL PRIVILEGES ON TABLE public.sva_waste_schema_migrations FROM "alpha_app", "alpha_public"'
    );
    expect(queriedSql(client)).toContain(
      'REVOKE INSERT, UPDATE, DELETE ON TABLE public.waste_mainserver_source_state FROM "alpha_app"'
    );
    expect(queriedSql(client)).toContain(
      'GRANT SELECT ON TABLE public.waste_mainserver_source_state TO "alpha_app"'
    );
  });

  it('rolls back all tenant changes when a migration statement fails', async () => {
    const client = createTenantClient({ failOnSql: 'ADD COLUMN IF NOT EXISTS' });

    await expect(
      migrateWasteTenantDatabase({
        appRole: 'alpha_app',
        client,
        migrations: wasteTenantMigrations,
        ownerRole: 'alpha_owner',
        publicAppRole: 'alpha_public',
      })
    ).rejects.toThrow('database_failure');

    expect(queriedSql(client)).toContain('ROLLBACK;');
    expect(queriedSql(client)).not.toContain('COMMIT;');
    expect(queriedSql(client)).not.toContain('INSERT INTO public.sva_waste_schema_migrations');
  });

  it('rolls back when the additive migration cannot be verified', async () => {
    const client = createTenantClient({ verificationSatisfied: false });

    await expect(
      migrateWasteTenantDatabase({
        appRole: 'alpha_app',
        client,
        migrations: wasteTenantMigrations,
        ownerRole: 'alpha_owner',
        publicAppRole: 'alpha_public',
      })
    ).rejects.toThrow(`waste_migration_verification_failed:${migrationId}`);

    expect(queriedSql(client)).toContain('ROLLBACK;');
    expect(queriedSql(client)).not.toContain('COMMIT;');
    expect(queriedSql(client)).not.toContain('INSERT INTO public.sva_waste_schema_migrations');
  });

  it('rolls back the hard cut when its empty-table preflight fails', async () => {
    const client = createTenantClient({
      failMessage: 'waste_migration_tour_date_shift_data_present',
      failOnSql: 'IF EXISTS (SELECT 1 FROM public.waste_tour_date_shifts LIMIT 1)',
    });

    await expect(
      migrateWasteTenantDatabase({
        appRole: 'alpha_app',
        client,
        migrations: wasteTenantMigrations,
        ownerRole: 'alpha_owner',
        publicAppRole: 'alpha_public',
      })
    ).rejects.toThrow('waste_migration_tour_date_shift_data_present');

    expect(queriedSql(client)).toContain('ROLLBACK;');
    expect(queriedSql(client)).not.toContain('ALTER COLUMN original_date TYPE DATE');
    expect(queriedSql(client)).not.toContain('pg_get_indexdef');
  });

  it('rolls back when the migrated index contract does not match its postcondition', async () => {
    const client = createTenantClient({ tourShiftVerificationSatisfied: false });

    await expect(
      migrateWasteTenantDatabase({
        appRole: 'alpha_app',
        client,
        migrations: wasteTenantMigrations,
        ownerRole: 'alpha_owner',
        publicAppRole: 'alpha_public',
      })
    ).rejects.toThrow(`waste_migration_verification_failed:${tourShiftMigrationId}`);

    expect(queriedSql(client)).toContain('pg_get_indexdef');
    expect(queriedSql(client)).toContain('ROLLBACK;');
    expect(queriedSql(client)).not.toContain('COMMIT;');
  });

  it('rolls back when the source-revision trigger contract cannot be verified', async () => {
    const client = createTenantClient({ mainserverRevisionVerificationSatisfied: false });

    await expect(
      migrateWasteTenantDatabase({
        appRole: 'alpha_app',
        client,
        migrations: wasteTenantMigrations,
        ownerRole: 'alpha_owner',
        publicAppRole: 'alpha_public',
      })
    ).rejects.toThrow(`waste_migration_verification_failed:${mainserverRevisionMigrationId}`);

    expect(queriedSql(client)).toContain('FROM pg_trigger AS trigger_row');
    expect(queriedSql(client)).toContain('ROLLBACK;');
    expect(queriedSql(client)).not.toContain('COMMIT;');
  });

  it('preserves the migration and rollback failures when rollback itself fails', async () => {
    const client = createTenantClient();
    client.query.mockImplementation(async (sql: string) => {
      if (sql.includes('ADD COLUMN IF NOT EXISTS')) throw new Error('database_failure');
      if (sql === 'ROLLBACK;') throw new Error('rollback_failure');
      if (sql.includes('SELECT migration_id')) return { rows: [] };
      return { rows: [] };
    });

    await expect(
      migrateWasteTenantDatabase({
        appRole: 'alpha_app',
        client,
        migrations: wasteTenantMigrations,
        ownerRole: 'alpha_owner',
        publicAppRole: 'alpha_public',
      })
    ).rejects.toMatchObject({
      cause: expect.objectContaining({ message: 'rollback_failure' }),
      errors: [expect.objectContaining({ message: 'database_failure' })],
      message: 'waste_migration_rollback_failed',
    });
  });

  it('fails closed before connecting when the registry database name has drifted', async () => {
    const connectTenant = vi.fn();
    const adminClient = createAdminClient([
      { database_name: 'unexpected_db', instance_id: 'alpha', status: 'ready' },
    ]);

    await expect(
      migrateWasteTenantDatabases({ adminClient, connectTenant, deriveNames: namesFor })
    ).rejects.toThrow('waste_migration_registry_database_mismatch');
    expect(connectTenant).not.toHaveBeenCalled();
  });
});
