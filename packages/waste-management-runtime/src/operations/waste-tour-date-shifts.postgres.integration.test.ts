import { randomUUID } from 'node:crypto';
import { writeWasteTourPickupCancellation } from '../repositories/tour-pickup-cancellations.js';
import { createWasteEmailReminderRepository } from '../repositories/email-reminders.js';
import { createWasteMasterDataRepository } from '@sva/waste-management-runtime/repositories';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { wasteTenantMigrations } from '../../../../deploy/portainer/waste-tenant-migration-catalog.mjs';
import { applySchemaStatements } from './waste-management-operations.schema.js';
import { createSqlExecutor } from './waste-management-operations.shared.js';
import { buildMaterializedLocationTourPickupDates } from './waste-management-mainserver-sync.materialization.js';

const tourId = '10000000-0000-4000-8000-000000000001';
const firstShiftId = '20000000-0000-4000-8000-000000000001';
const secondShiftId = '20000000-0000-4000-8000-000000000002';
const annualShiftId = '20000000-0000-4000-8000-000000000003';
const annualCollisionFirstId = '20000000-0000-4000-8000-000000000004';
const annualCollisionSecondId = '20000000-0000-4000-8000-000000000005';

type PgFailure = Error & {
  readonly code?: string;
  readonly constraint?: string;
};

const databaseUrl = process.env.WASTE_DATE_SHIFT_TEST_DATABASE_URL;
if (!databaseUrl) {
  throw new Error('WASTE_DATE_SHIFT_TEST_DATABASE_URL is required for this integration test');
}

const pool = new Pool({ connectionString: databaseUrl, max: 4 });
const repository = createWasteMasterDataRepository(createSqlExecutor(pool));

const buildShift = (id: string, hasYear: boolean) => ({
  id,
  tourId,
  originalDate: '2026-12-24',
  actualDate: '2026-12-23',
  hasYear,
  description: id,
});

const withClient = async <T>(work: (client: PoolClient) => Promise<T>): Promise<T> => {
  const client = await pool.connect();
  try {
    return await work(client);
  } finally {
    client.release();
  }
};

describe('Waste tour date shifts against PostgreSQL', () => {
  beforeAll(async () => {
    for (const statement of applySchemaStatements('public')) {
      await pool.query(statement);
    }
    await pool.query(
      `INSERT INTO waste_tours (id, name, recurrence, first_date, end_date)
       VALUES ($1::uuid, 'Integration tour', 'weekly', '2026-01-01'::date, '2026-12-31'::date);`,
      [tourId]
    );
  }, 60_000);

  afterAll(async () => {
    await pool.end();
  });

  it('applies and verifies the versioned tenant migrations against PostgreSQL', async () => {
    for (const migration of wasteTenantMigrations) {
      for (const statement of migration.statements) await pool.query(statement);
      const verification = await pool.query<{ satisfied: boolean }>(migration.verification.sql, [
        ...migration.verification.values,
      ]);
      expect(verification.rows[0]?.satisfied, migration.id).toBe(true);
    }
  });

  it('creates DATE columns and the three exact partial unique indexes', async () => {
    const columns = await pool.query<{ column_name: string; data_type: string }>(
      `SELECT column_name, data_type
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'waste_tour_date_shifts'
         AND column_name IN ('original_date', 'actual_date')
       ORDER BY column_name;`
    );
    expect(columns.rows).toEqual([
      { column_name: 'actual_date', data_type: 'date' },
      { column_name: 'original_date', data_type: 'date' },
    ]);

    const indexes = await pool.query<{ indexname: string; indexdef: string }>(
      `SELECT indexname, indexdef
       FROM pg_indexes
       WHERE schemaname = 'public'
         AND indexname IN (
           'uq_waste_tour_date_shifts_annual_origin',
           'uq_waste_tour_date_shifts_cancelled_origin',
           'uq_waste_tour_date_shifts_specific_origin'
         )
       ORDER BY indexname;`
    );
    expect(indexes.rows).toHaveLength(3);
    expect(indexes.rows[0]?.indexdef).toContain(
      'EXTRACT(month FROM original_date), EXTRACT(day FROM original_date)'
    );
    expect(indexes.rows[0]?.indexdef).toContain('WHERE (NOT has_year)');
    expect(indexes.rows[1]?.indexdef).toContain('(tour_id, original_date) WHERE (actual_date IS NULL)');
    expect(indexes.rows[2]?.indexdef).toContain('WHERE (has_year AND (actual_date IS NOT NULL))');
  });

  it('preserves saved shifts when migrating an existing date-only schema', async () => {
    await withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const scoped = createWasteMasterDataRepository(createSqlExecutor(client));
        const shift = buildShift(randomUUID(), true);
        await client.query('DROP INDEX uq_waste_tour_date_shifts_cancelled_origin');
        await client.query('DROP INDEX uq_waste_tour_date_shifts_specific_origin');
        await client.query('CREATE UNIQUE INDEX uq_waste_tour_date_shifts_specific_origin ON waste_tour_date_shifts (tour_id, original_date) WHERE has_year');
        await client.query('ALTER TABLE waste_tour_date_shifts DROP CONSTRAINT waste_tour_date_shifts_effect_check');
        await client.query('ALTER TABLE waste_tour_date_shifts ALTER COLUMN actual_date SET NOT NULL');
        await scoped.insertWasteTourDateShift(shift);
        const cancellation = { ...shift, id: randomUUID(), actualDate: null };
        await client.query('SAVEPOINT before_waste_cancellation_migration');
        await expect(scoped.insertWasteTourDateShift(cancellation)).rejects.toMatchObject({ code: '23502' });
        await client.query('ROLLBACK TO SAVEPOINT before_waste_cancellation_migration');
        const migration = wasteTenantMigrations.find(({ id }) => id === '20261130_01_allow_waste_tour_pickup_cancellations');
        if (!migration) throw new Error('missing cancellation migration');
        for (const statement of migration.statements) await client.query(statement);
        expect(await scoped.getWasteTourDateShiftById(shift.id)).toMatchObject(shift);
        await scoped.insertWasteTourDateShift(cancellation);
        expect(await scoped.getWasteTourDateShiftById(cancellation.id)).toMatchObject(cancellation);
        for (const verification of [wasteTenantMigrations[1].verification, migration.verification]) {
          expect((await client.query(verification.sql, [...verification.values])).rows[0]?.satisfied).toBe(true);
        }
      } finally {
        await client.query('ROLLBACK');
      }
    });
  });

  it('keeps a shift and an explicit cancellation for the same origin, including under SQL DMY', async () => {
    const originalDate = '2026-06-18';
    const [shiftId, cancelledId, duplicateId] = [
      '20000000-0000-4000-8000-000000000011',
      '20000000-0000-4000-8000-000000000012',
      '20000000-0000-4000-8000-000000000013',
    ];
    const cancellation = { ...buildShift(cancelledId, true), originalDate, actualDate: null };
    await withClient(async (client) => {
      await client.query('BEGIN');
      try {
        await client.query("SET LOCAL DateStyle TO 'SQL, DMY'");
        const scoped = createWasteMasterDataRepository(createSqlExecutor(client));
        await scoped.insertWasteTourDateShift({ ...buildShift(shiftId, true), originalDate });
        await scoped.insertWasteTourDateShift(cancellation);
        expect(await scoped.getWasteTourDateShiftById(cancelledId)).toMatchObject(cancellation);
        await expect(scoped.insertWasteTourDateShift({ ...cancellation, id: duplicateId }))
          .rejects.toMatchObject({ code: '23505', constraint: 'uq_waste_tour_date_shifts_cancelled_origin' });
      } finally {
        await client.query('ROLLBACK');
      }
    });
    await expect(repository.insertWasteTourDateShift({ ...cancellation, hasYear: false }))
      .rejects.toMatchObject({ code: '23514', constraint: 'waste_tour_date_shifts_effect_check' });
  });

  it('accepts exactly one of two concurrent cancellations for the same tour and origin', async () => {
    const first = { ...buildShift(randomUUID(), true), originalDate: '2026-06-18', actualDate: null };
    const second = { ...first, id: randomUUID() };
    try {
      const results = await Promise.allSettled([
        repository.insertWasteTourDateShift(first),
        repository.insertWasteTourDateShift(second),
      ]);
      expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
      expect(results.find(({ status }) => status === 'rejected')).toMatchObject({
        reason: { code: '23505', constraint: 'uq_waste_tour_date_shifts_cancelled_origin' },
      });
    } finally {
      await pool.query('DELETE FROM waste_tour_date_shifts WHERE id = ANY($1::uuid[])', [[first.id, second.id]]);
    }
  });

  it.each(['waste_global_date_shifts', 'waste_holiday_rules', 'waste_tour_date_shifts'])(
    'rejects a cancellation snapshot during a concurrent write to %s',
    async (table) => {
      await withClient(async (writer) => {
        await writer.query('BEGIN');
        try {
          await writer.query(`LOCK TABLE ${table} IN ROW EXCLUSIVE MODE`);
          await withClient(async (canceller) => {
            const scoped = createWasteMasterDataRepository(createSqlExecutor(canceller));
            const candidate = { ...buildShift(randomUUID(), true), actualDate: null };
            await canceller.query('BEGIN');
            try {
              await expect(writeWasteTourPickupCancellation(canceller, scoped, candidate, 'insert'))
                .rejects.toMatchObject({ reasonCode: 'tour_pickup_stale' });
            } finally {
              await canceller.query('ROLLBACK');
            }
            expect(await scoped.getWasteTourDateShiftById(candidate.id)).toBeNull();
          });
        } finally {
          await writer.query('ROLLBACK');
        }
      });
    }
  );

  it.each([
    ['tour shift', '2026-06-19'],
    ['preset tour shift', '2026-06-19'],
    ['distant global shift', '2029-06-19'],
  ] as const)('suppresses a leased pickup after a %s and preserves the surviving member', async (shift, movedDate) => {
    await withClient(async (client) => {
      await client.query('BEGIN');
      try {
        const scoped = createWasteMasterDataRepository(createSqlExecutor(client));
        const reminder = createWasteEmailReminderRepository(createSqlExecutor(client));
        const [fraction, other, city, location, subscription, otherTour, order] =
          Array.from({ length: 7 }, () => randomUUID());
        const originalDate = '2026-06-18';
        const leasedAt = '2026-06-18T06:00:00.000Z';
        await client.query(
          "INSERT INTO waste_fractions(id,name,pdf_short_label,color) VALUES ($1,'Test','TEST','#000000'),($2,'Other','OTH','#000000')",
          [fraction, other]
        );
        await client.query(
          "UPDATE waste_tours SET recurrence='weekly',status='published',active=true WHERE id=$1",
          [tourId]
        );
        if (shift === 'preset tour shift') {
          const presetId = randomUUID();
          await client.query(
            "INSERT INTO waste_custom_recurrence_presets (id, name, interval_days) VALUES ($1,'Preset',7)",
            [presetId]
          );
          await client.query(
            'UPDATE waste_tours SET recurrence = NULL, custom_recurrence_id = $2 WHERE id = $1',
            [tourId, presetId]
          );
        }
        await client.query('SELECT replace_waste_tour_fractions($1,$2)', [tourId, [fraction]]);
        await client.query(
          "INSERT INTO waste_tours (id,name,recurrence,first_date,end_date,status,active) VALUES ($1,'Other tour','weekly',$2,$2,'published',true)",
          [otherTour, movedDate]
        );
        await client.query('SELECT replace_waste_tour_fractions($1,$2)', [otherTour, [other]]);
        await client.query("INSERT INTO waste_cities (id,name) VALUES ($1,'City')", [city]);
        await client.query('INSERT INTO waste_collection_locations (id,city_id,active) VALUES ($1,$2,true)', [location, city]);
        await client.query('INSERT INTO waste_location_tour_links (location_id,tour_id) VALUES ($1,$2),($1,$3)', [location, tourId, otherTour]);
        if (shift !== 'distant global shift') {
          await scoped.insertWasteTourDateShift({
            ...buildShift(randomUUID(), true), originalDate, actualDate: movedDate,
          });
        } else {
          await scoped.upsertWasteGlobalDateShift({
            id: randomUUID(), originalDate, actualDate: movedDate, hasYear: true, tourIds: [tourId],
          });
        }
        const expectedDate = shift === 'distant global shift' ? undefined : movedDate;
        await client.query(`
          INSERT INTO waste_email_reminder_subscriptions
            (id,email,email_hash,city_id,street_id,location_label,consent_version,consent_accepted_at,doi_token_hash,unsubscribe_token_hash,expires_at,status)
            VALUES ($1::uuid,'fixture@example.invalid','hash',$2,'all','City','v1',NOW(),$1::text,$1::text,'2099-01-01','active')
        `, [subscription, city]);
        const memberKeys = [fraction, other].map((id) => `reminder:${subscription}:${id}:slot:first:${movedDate}`);
        await client.query(`
          INSERT INTO waste_email_reminder_outbox
            (id,subscription_id,message_kind,transport_id,template_key,send_at,dedupe_key,payload,status,leased_at,attempt_count)
            VALUES ($1,$2,'reminder','mail','reminder',$3,$4,$5,'processing',$3,1)
        `, [order, subscription, leasedAt, `reminder-group:${subscription}:${movedDate}:${leasedAt}`, {
          metadata: { pickupDate: movedDate, reminderMemberKeys: JSON.stringify(memberKeys) },
        }]);
        const claimedOrder = randomUUID();
        await client.query(`
          INSERT INTO waste_email_reminder_outbox
            (id,subscription_id,message_kind,transport_id,template_key,send_at,dedupe_key,payload,status,leased_at,attempt_count,last_error)
            VALUES ($1,$2,'reminder','mail','reminder',$3,$4,'{}','processing',$3,1,'dispatch_claimed')
        `, [claimedOrder, subscription, leasedAt, `reminder:${subscription}:${fraction}:first:${movedDate}`]);
        const [waitingRetry, unknownDelivery] = [randomUUID(), randomUUID()];
        await client.query(`
          INSERT INTO waste_email_reminder_outbox
            (id, subscription_id, message_kind, transport_id, template_key, send_at, dedupe_key, payload, status, attempt_count, last_error)
            VALUES ($1,$2,'reminder','mail','reminder',$3,$4,'{}','pending',2,'mail_transport_not_available'),
              ($5,$2,'reminder','mail','reminder',$3,$6,'{}','failed',1,'mail_dispatch_outcome_unknown')
        `, [waitingRetry, subscription, leasedAt, `reminder:${subscription}:${fraction}:retry:${movedDate}`,
          unknownDelivery, `reminder:${subscription}:${fraction}:unknown:${movedDate}`]);
        const candidate = { ...buildShift(randomUUID(), true), originalDate, actualDate: null };
        await expect(writeWasteTourPickupCancellation(client, scoped, candidate, 'insert', originalDate))
          .rejects.toMatchObject({ reasonCode: 'tour_pickup_stale' });
        await client.query('SAVEPOINT cancelled_pickup_write');
        await expect(writeWasteTourPickupCancellation(client, {
          ...scoped, insertWasteTourDateShift: async () => { throw new Error('fixture_write_failure'); },
        }, candidate, 'insert', expectedDate)).rejects.toThrow('fixture_write_failure');
        await client.query('ROLLBACK TO SAVEPOINT cancelled_pickup_write');
        expect((await client.query('SELECT status FROM waste_email_reminder_outbox WHERE id = $1',
          [order])).rows[0]).toEqual({ status: 'processing' });
        await writeWasteTourPickupCancellation(client, scoped, candidate, 'insert', expectedDate);
        await withClient(async (planner) => {
          const advisory = await planner.query(`
            SELECT pg_try_advisory_xact_lock(hashtext(current_schema()), hashtext('waste-fraction-deletion')) AS acquired
          `);
          expect(advisory.rows[0]).toEqual({ acquired: false });
        });
        expect((await client.query('SELECT status,last_error FROM waste_email_reminder_outbox WHERE id = $1',
          [waitingRetry])).rows[0]).toEqual({ status: 'cancelled', last_error: 'mail_transport_not_available' });
        expect((await client.query('SELECT status,last_error FROM waste_email_reminder_outbox WHERE id = $1',
          [unknownDelivery])).rows[0]).toEqual({ status: 'failed', last_error: 'mail_dispatch_outcome_unknown' });

        expect(await scoped.getWasteTourDateShiftById(candidate.id)).toMatchObject({ actualDate: null });
        expect((await client.query('SELECT status,last_error,leased_at FROM waste_email_reminder_outbox WHERE id = $1', [order])).rows[0])
          .toEqual({ status: 'pending', last_error: 'reminder_replan_required', leased_at: null });
        expect(await reminder.claimOutboxEntryForDispatch({ outboxId: order, leasedAt })).toBe(false);
        expect((await client.query('SELECT status,last_error FROM waste_email_reminder_outbox WHERE id = $1',
          [claimedOrder])).rows[0]).toEqual({ status: 'processing', last_error: 'dispatch_claimed' });
      } finally {
        await client.query('ROLLBACK');
      }
    });
  });

  it.each([
    ['ISO, MDY', 'weekly', '2026-12-23'],
    ['SQL, DMY', 'weekly', '2026-12-23'],
    ['ISO, MDY', 'on-demand', '2026-12-24'],
    ['SQL, DMY', 'on-demand', '2026-12-24'],
  ] as const)(
    'materializes holiday pickups under %s DateStyle for %s tours',
    async (dateStyle, recurrence, expectedDate) => {
      await repository.upsertWasteHolidayRule({
        id: '30000000-0000-4000-8000-000000000001',
        holidayDate: '2026-12-25',
        holidayName: 'Weihnachten',
        year: 2026,
        stateCode: 'BB',
        sourceStatus: 'confirmed',
        configurationStatus: 'configured',
        conflictStatus: 'none',
        scope: 'full-week',
        strategy: 'advance',
      });
      const holidayRules = await withClient(async (client) => {
        await client.query('BEGIN READ ONLY');
        try {
          await client.query("SELECT set_config('DateStyle', $1, true)", [dateStyle]);
          return await createWasteMasterDataRepository(
            createSqlExecutor(client)
          ).listWasteHolidayRules({ year: 2026, stateCode: 'BB' });
        } finally {
          await client.query('ROLLBACK');
        }
      });
      expect(holidayRules[0]?.holidayDate).toBe('2026-12-25');

      const dates = buildMaterializedLocationTourPickupDates({
        tours: [
          {
            id: tourId,
            name: 'Bio',
            wasteFractionIds: [],
            recurrence,
            status: 'published',
            createdAt: '',
            updatedAt: '',
          },
        ],
        links: [],
        tourAssignments: [
          {
            id: 'assignment',
            tourId,
            pickupDate: '2026-12-24',
            locationIds: ['location'],
            createdAt: '',
            updatedAt: '',
          },
        ],
        tourDateShifts: [],
        globalDateShifts: [],
        holidayRules,
        currentYear: 2026,
        nextYear: 2027,
      });
      expect(dates.map(({ pickupDate }) => pickupDate)).toEqual([expectedDate]);
    }
  );

  it('allows exactly one concurrent insert for equal specificity', async () => {
    const outcomes = await Promise.allSettled([
      repository.upsertWasteTourDateShift(buildShift(firstShiftId, true)),
      repository.upsertWasteTourDateShift(buildShift(secondShiftId, true)),
    ]);
    const fulfilled = outcomes.filter((outcome) => outcome.status === 'fulfilled');
    const rejected = outcomes.filter(
      (outcome): outcome is PromiseRejectedResult => outcome.status === 'rejected'
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const failure = rejected[0]?.reason as PgFailure;
    expect(failure.code).toBe('23505');
    expect(failure.constraint).toBe('uq_waste_tour_date_shifts_specific_origin');
  });

  it('rejects an insert with an existing id without changing the stored row', async () => {
    const [existing] = await repository.listWasteTourDateShifts({ hasYear: true });
    expect(existing).toBeDefined();
    if (!existing) return;

    await expect(
      repository.insertWasteTourDateShift({
        ...buildShift(existing.id, true),
        originalDate: '2026-10-01',
        actualDate: '2026-10-02',
        description: 'must not overwrite',
      })
    ).rejects.toMatchObject({ code: '23505', constraint: 'waste_tour_date_shifts_pkey' });

    await expect(repository.getWasteTourDateShiftById(existing.id)).resolves.toMatchObject({
      originalDate: '2026-12-24',
      actualDate: '2026-12-23',
      description: existing.id,
    });
  });

  it('allows exactly one concurrent annual insert for the same month and day', async () => {
    const firstAnnual = {
      ...buildShift(annualCollisionFirstId, false),
      originalDate: '2025-11-05',
      actualDate: '2025-11-06',
    };
    const secondAnnual = {
      ...buildShift(annualCollisionSecondId, false),
      originalDate: '2027-11-05',
      actualDate: '2027-11-06',
    };

    const outcomes = await Promise.allSettled([
      repository.insertWasteTourDateShift(firstAnnual),
      repository.insertWasteTourDateShift(secondAnnual),
    ]);
    const fulfilled = outcomes.filter((outcome) => outcome.status === 'fulfilled');
    const rejected = outcomes.filter(
      (outcome): outcome is PromiseRejectedResult => outcome.status === 'rejected'
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toMatchObject({
      code: '23505',
      constraint: 'uq_waste_tour_date_shifts_annual_origin',
    });
  });

  it('allows annual and year-specific rules together and updates the existing row', async () => {
    await repository.upsertWasteTourDateShift(buildShift(annualShiftId, false));
    const specificRows = await repository.listWasteTourDateShifts({ hasYear: true });
    expect(specificRows).toHaveLength(1);

    const existing = specificRows[0];
    expect(existing).toBeDefined();
    if (!existing) return;

    await repository.upsertWasteTourDateShift({
      ...buildShift(existing.id, true),
      actualDate: '2026-12-22',
      description: 'updated own row',
    });

    const rows = await repository.listWasteTourDateShifts();
    expect(rows).toHaveLength(3);
    expect(rows.find((row) => row.id === existing.id)).toMatchObject({
      actualDate: '2026-12-22',
      description: 'updated own row',
    });
  });

  it('returns ISO date-only strings under SQL DMY DateStyle', async () => {
    const rows = await withClient(async (client) => {
      await client.query(`SET datestyle TO 'SQL, DMY';`);
      const clientRepository = createWasteMasterDataRepository(createSqlExecutor(client));
      return await clientRepository.listWasteTourDateShifts();
    });

    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.originalDate).toMatch(/^20(?:2[567])-(?:11-05|12-24)$/u);
      expect(row.actualDate).toMatch(/^20(?:2[567])-(?:11-06|12-2[23])$/u);
      expect(typeof row.originalDate).toBe('string');
      expect(typeof row.actualDate).toBe('string');
      expect(row.originalDate).not.toBeInstanceOf(Date);
      expect(row.actualDate).not.toBeInstanceOf(Date);
    }
  });
});
