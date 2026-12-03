import { randomUUID } from 'node:crypto';
import type { MailDispatchPayload } from '@sva/core';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createSqlExecutor } from '../operations/waste-management-operations.shared.js';
import { applySchemaStatements } from '../operations/waste-management-operations.schema.js';
import { createWasteEmailReminderRepository } from './email-reminders.js';
import { loadWasteEmailMonitoring } from './email-reminders.monitoring.js';
import { outboxDispatchStatements } from './email-reminders.outbox-dispatch.js';

const databaseUrl = process.env.WASTE_DATE_SHIFT_TEST_DATABASE_URL;
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl, max: 2 }) : null;
const schema = `waste_email_delivery_${randomUUID().replaceAll('-', '')}`;
let client: PoolClient;
let concurrent: PoolClient;
const createRepository = (connection = client) =>
  createWasteEmailReminderRepository(createSqlExecutor(connection));

const createSubscription = async () => {
  const id = randomUUID();
  const city = await client.query('INSERT INTO waste_cities (name) VALUES ($1) RETURNING id', [id]);
  await client.query(
    `INSERT INTO waste_email_reminder_subscriptions
     (id, status, email, email_hash, city_id, street_id, location_label, consent_version,
      consent_accepted_at, expires_at, doi_token_hash, unsubscribe_token_hash)
     VALUES ($1, 'active', 'fixture@example.invalid', $2, $3, 'fixture-street', 'Fixture', 'v1',
       NOW(), NOW() + INTERVAL '48 hours', $4, $5)`,
    [id, `email-${id}`, city.rows[0]?.id, `doi-${id}`, `unsub-${id}`]
  );
  return id;
};

const makePayload = (
  subscriptionId: string,
  memberKeys?: readonly string[]
): MailDispatchPayload => ({
  orderId: subscriptionId,
  transportId: 'smtp',
  messageKind: 'transactional',
  templateKey: 'waste.email-reminder.reminder',
  addresses: [{ kind: 'to', email: 'fixture@example.invalid' }],
  templatePayload: { fractionName: 'Fixture' },
  metadata: {
    pickupDate: '2027-01-04',
    ...(memberKeys ? { reminderMemberKeys: JSON.stringify(memberKeys) } : {}),
  },
});

const inTransaction = async <T>(connection: PoolClient, work: () => Promise<T>): Promise<T> => {
  await connection.query('BEGIN');
  try {
    const result = await work();
    await connection.query('COMMIT');
    return result;
  } catch (error) {
    await connection.query('ROLLBACK');
    throw error;
  }
};

describe.skipIf(!databaseUrl)('Email reminder outbox against PostgreSQL', () => {
  beforeAll(async () => {
    if (!pool) return;
    client = await pool.connect();
    concurrent = await pool.connect();
    for (const statement of applySchemaStatements(schema)) await client.query(statement);
    await client.query(`SET search_path TO ${schema}, public`);
    await concurrent.query(`SET search_path TO ${schema}, public`);
  }, 60_000);

  afterAll(async () => {
    client?.release();
    concurrent?.release();
    if (pool) {
      await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await pool.end();
    }
  });

  it('reads legacy and individual timings from the same subscription and rejects incomplete timings', async () => {
    const subscriptionId = await createSubscription();
    const { rows: [fraction] } = await client.query<{ id: string }>(
      "INSERT INTO waste_fractions (name, pdf_short_label) VALUES ('Timing fixture', 'TIME') RETURNING id"
    );
    const fractionId = fraction!.id;
    await client.query(
      `INSERT INTO waste_email_reminder_subscription_items
       (subscription_id, fraction_id, slot_id, lead_days, reminder_local_time)
       VALUES ($1, $2, 'legacy', NULL, NULL), ($1, $2, 'custom', 0, '09:15')`,
      [subscriptionId, fractionId]
    );
    await expect(client.query(
      `INSERT INTO waste_email_reminder_subscription_items
       (subscription_id, fraction_id, slot_id, lead_days)
       VALUES ($1, $2, 'incomplete', 0)`,
      [subscriptionId, fractionId]
    )).rejects.toMatchObject({ code: '23514' });
    const subscriptions = await createRepository().listActiveSubscriptions();
    expect(subscriptions.find(({ id }) => id === subscriptionId)?.items).toEqual(expect.arrayContaining([
      { fractionId, slotId: 'legacy' },
      { fractionId, slotId: 'custom', timing: { leadDays: 0, time: '09:15' } },
    ]));
  });

  it('keeps a prefixed transport failure from the previous worker retryable', async () => {
    const subscriptionId = await createSubscription();
    const id = randomUUID();
    const pickupDate = '2026-09-03';
    const retryAt = '2026-09-02T06:20:00.000Z';
    const dedupeKey = `reminder:${subscriptionId}:paper:paper:first:${pickupDate}`;
    const repository = createRepository();
    await repository.enqueueOutboxEntry({
      id,
      subscriptionId,
      messageKind: 'reminder',
      transportId: 'old-smtp',
      templateKey: 'waste.email-reminder.reminder',
      sendAt: retryAt,
      dedupeKey,
      payload: makePayload(subscriptionId),
    });
    await client.query(
      "UPDATE waste_email_reminder_outbox SET attempt_count = 1, last_error = 'mail_transport_not_available:old-smtp' WHERE id = $1",
      [id]
    );
    expect(await repository.markUnresolvedReminderDeliveries({ now: retryAt })).toBe(0);
    expect(await repository.hasDueReminderOutboxEntries({ now: retryAt })).toBe(true);
    expect(await inTransaction(client, () => repository.loadLockedReminderPlanningOrders({
      subscriptionId,
      pickupDates: [pickupDate],
      dedupeKeys: [dedupeKey],
    }))).toEqual([expect.objectContaining({ dedupeKey, status: 'pending', attemptCount: 1, retryAt })]);
    expect(await repository.leaseDueOutboxEntries({ now: '2026-09-02T06:19:59.000Z', limit: 1 })).toEqual([]);
    expect(await repository.leaseDueOutboxEntries({ now: retryAt, limit: 1 })).toEqual([
      expect.objectContaining({ id, attemptCount: 2 }),
    ]);
    expect(await repository.claimOutboxEntryForDispatch({ outboxId: id, leasedAt: retryAt })).toBe(true);
    expect(await repository.markOutboxEntrySent({ outboxId: id, leasedAt: retryAt, now: retryAt })).toBe(true);
  });

  it.each([undefined, 'provider-message-1'])(
    'marks a delivered message sent with provider ID %s',
    async (providerMessageId) => {
      const subscriptionId = await createSubscription();
      const outboxId = randomUUID();
      const leasedAt = '2026-10-20T06:00:00.000Z';
      await client.query(
        `INSERT INTO waste_email_reminder_outbox
       (id, subscription_id, message_kind, transport_id, template_key, send_at, dedupe_key,
        status, leased_at, last_error, payload)
       VALUES ($1, $2, 'reminder', 'smtp', 'template', $3, $1::uuid::text,
         'processing', $3, 'dispatch_claimed', '{}')`,
        [outboxId, subscriptionId, leasedAt]
      );

      const statement = outboxDispatchStatements.markOutboxEntrySent({
        outboxId,
        now: '2026-10-20T06:01:00.000Z',
        leasedAt,
        ...(providerMessageId ? { providerMessageId } : {}),
      });
      const result = await client.query(statement.text, statement.values);

      expect(result.rowCount).toBe(1);
      const saved = await client.query<{ status: string; last_error: string | null }>(
        'SELECT status, last_error FROM waste_email_reminder_outbox WHERE id = $1::uuid',
        [outboxId]
      );
      expect(saved.rows[0]).toEqual({
        status: 'sent',
        last_error: providerMessageId ? `provider_message_id:${providerMessageId}` : null,
      });
    }
  );

  it('reconciles only the accepted reminder after a crash and leaves the next reminder dispatchable', async () => {
    const subscriptionId = await createSubscription();
    const waitingSubscriptionId = await createSubscription();
    const outboxId = randomUUID();
    const waitingOutboxId = randomUUID();
    const dueAt = '2027-01-03T06:00:00.000Z';
    const leasedAt = '2027-01-03T06:01:00.000Z';
    const repository = createRepository();
    const payload = makePayload(subscriptionId, [
      `reminder:${subscriptionId}:member:first:2027-01-04`,
    ]);
    await repository.enqueueOutboxEntry({
      id: outboxId,
      subscriptionId,
      messageKind: 'reminder',
      transportId: 'smtp',
      templateKey: 'waste.email-reminder.reminder',
      sendAt: dueAt,
      dedupeKey: `reminder-group:${subscriptionId}:2027-01-04:${dueAt}`,
      payload: { ...payload, templatePayload: { fractionName: 'Biotonne, Papiertonne' } },
    });
    await repository.enqueueOutboxEntry({
      id: waitingOutboxId,
      subscriptionId: waitingSubscriptionId,
      messageKind: 'reminder',
      transportId: 'smtp',
      templateKey: 'waste.email-reminder.reminder',
      sendAt: '2027-01-03T06:00:30.000Z',
      dedupeKey: waitingOutboxId,
      payload: makePayload(waitingSubscriptionId),
    });
    const expired = '2027-01-03T07:00:00.000Z';
    const nextWorker = createRepository(concurrent);
    expect((await repository.leaseDueOutboxEntries({ now: leasedAt, leasedAt, limit: 1 }))[0]?.id).toBe(
      outboxId
    );
    let providerHandoffs = 0;
    await expect(
      inTransaction(client, async () => {
        expect(await repository.claimOutboxEntryForDispatch({ outboxId, leasedAt })).toBe(true);
        expect(await nextWorker.markUnresolvedReminderDeliveries({ now: expired })).toBe(0);
        expect((await concurrent.query(
          'SELECT status, attempt_count, leased_at FROM waste_email_reminder_outbox WHERE id = $1',
          [waitingOutboxId]
        )).rows).toEqual([{ status: 'pending', attempt_count: 0, leased_at: null }]);
        providerHandoffs += 1;
        await repository.markOutboxEntrySent({
          outboxId,
          leasedAt,
          now: leasedAt,
          providerMessageId: 'accepted',
        });
        throw new Error('crash before commit');
      })
    ).rejects.toThrow('crash before commit');
    expect(await nextWorker.markUnresolvedReminderDeliveries({ now: expired })).toBe(1);
    expect((await nextWorker.leaseDueOutboxEntries({ now: expired, limit: 1 }))[0]?.id).toBe(waitingOutboxId);
    await nextWorker.unsubscribeByTokenHash({ tokenHash: `unsub-${waitingSubscriptionId}`, now: expired });
    expect(await repository.leaseDueOutboxEntries({ now: expired, limit: 1 })).toEqual([]);
    expect(providerHandoffs).toBe(1);
    expect(
      (
        await client.query(
          'SELECT status, last_error FROM waste_email_reminder_outbox WHERE id = $1',
          [outboxId]
        )
      ).rows
    ).toEqual([{ status: 'failed', last_error: 'mail_dispatch_outcome_unknown' }]);
    const monitoring = await loadWasteEmailMonitoring(createSqlExecutor(client), {
      page: 1,
      pageSize: 25,
      deliveryPage: 1,
      subscriptionId,
    });
    expect(monitoring.deliveries).toMatchObject([
      {
        id: outboxId,
        error: 'outcome_unknown',
        fraction: 'Biotonne, Papiertonne',
      },
    ]);
    expect(
      await repository.unsubscribeByTokenHash({
        tokenHash: `unsub-${subscriptionId}`,
        now: expired,
      })
    ).toMatchObject({ status: 'unsubscribed' });
    const revoked = await client.query(
      `SELECT s.email, s.email_hash, o.payload, o.last_error, o.status
       FROM waste_email_reminder_subscriptions s
       JOIN waste_email_reminder_outbox o ON o.subscription_id = s.id
       WHERE o.id = $1`,
      [outboxId]
    );
    expect(revoked.rows).toEqual([
      {
        email: null,
        email_hash: null,
        payload: {
          templatePayload: { fractionName: 'Biotonne, Papiertonne' },
          metadata: { pickupDate: '2027-01-04' },
        },
        last_error: 'mail_dispatch_outcome_unknown',
        status: 'failed',
      },
    ]);
  });

  it('atomically replaces a waiting legacy order and serializes two planners and leases', async () => {
    const subscriptionId = await createSubscription();
    const plannedAt = '2027-01-03T06:00:00.000Z';
    const pickupDate = '2027-01-04';
    const waitingKey = `reminder:${subscriptionId}:paper:paper:first:${pickupDate}`;
    const sentKey = `reminder:${subscriptionId}:bio:bio:first:${pickupDate}`;
    const groupKey = `reminder-group:${subscriptionId}:${pickupDate}:${plannedAt}`;
    const waitingId = randomUUID();
    const sentId = randomUUID();
    const actualEntry = (id: string, dedupeKey: string, memberKeys?: readonly string[]) => ({
      id,
      subscriptionId,
      messageKind: 'reminder' as const,
      transportId: 'smtp',
      templateKey: 'waste.email-reminder.reminder',
      sendAt: plannedAt,
      dedupeKey,
      payload: makePayload(subscriptionId, memberKeys),
    });
    const repository = createRepository();
    await repository.enqueueOutboxEntry(actualEntry(waitingId, waitingKey));
    await repository.enqueueOutboxEntry(actualEntry(sentId, sentKey));
    await client.query(
      "UPDATE waste_email_reminder_outbox SET status = 'sent', attempt_count = 1 WHERE id = $1",
      [sentId]
    );

    const plan = async (connection: PoolClient, abort = false) =>
      inTransaction(connection, async () => {
        const planning = createRepository(connection);
        const orders = await planning.loadLockedReminderPlanningOrders({
          subscriptionId,
          pickupDates: [pickupDate],
          dedupeKeys: [waitingKey, sentKey, groupKey],
        });
        expect(orders).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ dedupeKey: sentKey, status: 'sent', attemptCount: 1 }),
          ])
        );
        const result = await planning.enqueueOutboxEntry(
          actualEntry(randomUUID(), groupKey, [waitingKey])
        );
        await planning.cancelInvalidReminderOutboxEntries({
          now: plannedAt,
          validDedupeKeys: [groupKey],
        });
        if (abort) throw new Error('abort transition');
        return result;
      });
    const readOrders = async () => {
      const { rows } = await client.query(
        'SELECT dedupe_key, status FROM waste_email_reminder_outbox WHERE subscription_id = $1 ORDER BY dedupe_key',
        [subscriptionId]
      );
      return rows;
    };
    await expect(plan(client, true)).rejects.toThrow('abort transition');
    expect(await readOrders()).toEqual([
      { dedupe_key: sentKey, status: 'sent' },
      { dedupe_key: waitingKey, status: 'pending' },
    ]);
    const planningResults = await Promise.all([plan(client), plan(concurrent)]);
    expect(planningResults.sort()).toEqual(['inserted', 'refreshed']);
    expect(await readOrders()).toEqual(
      expect.arrayContaining([
        { dedupe_key: groupKey, status: 'pending' },
        { dedupe_key: sentKey, status: 'sent' },
        { dedupe_key: waitingKey, status: 'cancelled' },
      ])
    );
    expect(await readOrders()).toHaveLength(3);
    const leases = await Promise.all([
      repository.leaseDueOutboxEntries({ now: plannedAt, limit: 1 }),
      createRepository(concurrent).leaseDueOutboxEntries({ now: plannedAt, limit: 1 }),
    ]);
    expect(leases.flat()).toEqual([
      expect.objectContaining({
        dedupeKey: groupKey,
        payload: expect.objectContaining({
          metadata: expect.objectContaining({
            reminderMemberKeys: JSON.stringify([waitingKey]),
          }),
        }),
      }),
    ]);
  });

  it('keeps the original group on a safe retry and drops it on revocation', async () => {
    const subscriptionId = await createSubscription();
    const outboxId = randomUUID();
    const plannedAt = '2027-02-03T06:00:00.000Z';
    const retryAt = '2027-02-03T06:10:00.000Z';
    const pickupDate = '2027-02-04';
    const dedupeKey = `reminder-group:${subscriptionId}:${pickupDate}:${plannedAt}`;
    const memberKeys = [`reminder:${subscriptionId}:paper:paper:first:${pickupDate}`];
    const payload = makePayload(subscriptionId, memberKeys);
    const repository = createRepository();
    await repository.enqueueOutboxEntry({
      id: outboxId,
      subscriptionId,
      messageKind: 'reminder',
      transportId: 'smtp',
      templateKey: 'waste.email-reminder.reminder',
      sendAt: plannedAt,
      dedupeKey,
      payload: {
        ...payload,
        metadata: { ...payload.metadata, pickupDate, originalSendAt: plannedAt },
      },
    });
    const leased = await repository.leaseDueOutboxEntries({ now: plannedAt, limit: 10 });
    expect(leased.find(({ id }) => id === outboxId)?.dedupeKey).toBe(dedupeKey);
    await inTransaction(client, async () => {
      expect(await repository.claimOutboxEntryForDispatch({ outboxId, leasedAt: plannedAt })).toBe(
        true
      );
      expect(
        await repository.markOutboxEntryFailed({
          outboxId,
          leasedAt: plannedAt,
          now: plannedAt,
          errorMessage: 'mail_transport_not_available',
          retryAt,
        })
      ).toBe(true);
    });
    const saved = await client.query(
      'SELECT dedupe_key, send_at, status, payload FROM waste_email_reminder_outbox WHERE id = $1',
      [outboxId]
    );
    expect(saved.rows[0]).toMatchObject({
      dedupe_key: dedupeKey,
      send_at: new Date(retryAt),
      status: 'pending',
      payload: {
        metadata: { originalSendAt: plannedAt, reminderMemberKeys: JSON.stringify(memberKeys) },
      },
    });
    expect(
      await createRepository(concurrent).unsubscribeByTokenHash({
        tokenHash: `unsub-${subscriptionId}`,
        now: '2027-02-03T06:05:00.000Z',
      })
    ).toMatchObject({ status: 'unsubscribed' });
    expect(await repository.leaseDueOutboxEntries({ now: retryAt, limit: 10 })).toEqual([]);
    expect(
      (
        await client.query(
          'SELECT status, payload FROM waste_email_reminder_outbox WHERE id = $1',
          [outboxId]
        )
      ).rows
    ).toEqual([{
      status: 'cancelled',
      payload: { templatePayload: { fractionName: 'Fixture' }, metadata: { pickupDate } },
    }]);
  });
});
