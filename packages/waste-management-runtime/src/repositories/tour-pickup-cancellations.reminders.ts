import type { WasteTourRecord } from '@sva/waste-management-contracts';
import type { MaterializedLocationTourPickupDateRecord as Pickup } from '../operations/waste-management-mainserver-sync.materialization.js';
import { matchSelectionLocations } from '../operations/waste-management-email-reminder-planning.js';
import { queryRows, type QueryClient } from './address-mutation-shared.js';
import {
  isSafeReminderRetrySql,
  MAIL_TRANSPORT_NOT_AVAILABLE,
  OUTBOX_DISPATCH_CLAIM,
  REMINDER_REPLAN_REQUIRED,
} from './email-reminders.outbox-dispatch.js';
import type { WasteMasterDataRepository } from './master-data.contract.js';

type ReminderCandidate = Readonly<{
  id: string;
  region_id: string | null;
  city_id: string;
  street_id: string;
  house_number_id: string | null;
  member_keys: readonly string[];
}>;

const lockWaitingReminders = (
  client: QueryClient,
  dates: readonly string[],
  fractions: readonly string[]
) =>
  queryRows<ReminderCandidate>(
    client,
    `
    SELECT o.id, s.region_id, s.city_id, s.street_id, s.house_number_id, members.member_keys
    FROM waste_email_reminder_outbox o
    JOIN waste_email_reminder_subscriptions s ON s.id = o.subscription_id
    CROSS JOIN LATERAL (
      SELECT ARRAY(SELECT jsonb_array_elements_text(
        COALESCE((o.payload->'metadata'->>'reminderMemberKeys')::jsonb, to_jsonb(ARRAY[o.dedupe_key]))
      )) AS member_keys
    ) members
    WHERE o.message_kind = 'reminder' AND (
      (o.status = 'pending' AND (o.attempt_count = 0 OR ${isSafeReminderRetrySql('o')}))
      OR (o.status = 'processing' AND o.last_error IS DISTINCT FROM $3)
    )
    AND (o.payload->'metadata'->>'pickupDate' = ANY($1::text[])
      OR right(o.dedupe_key, 10) = ANY($1::text[]))
    AND EXISTS (SELECT 1 FROM unnest(members.member_keys) member(key)
      WHERE split_part(key, ':', 3) = ANY($2::text[]))
    ORDER BY o.id FOR UPDATE OF o
  `,
    [dates, fractions, OUTBOX_DISPATCH_CLAIM]
  );

const pickupKey = (locationId: string, fractionId: string, date: string) =>
  JSON.stringify([locationId, fractionId, date]);

const pickupKeys = (pickups: readonly Pickup[], tours: readonly WasteTourRecord[]) => {
  const fractionsByTour = new Map(tours.map((tour) => [tour.id, tour.wasteFractionIds] as const));
  return new Set(
    pickups.flatMap(({ tourId, locationId, pickupDate }) =>
      (fractionsByTour.get(tourId) ?? []).map((fraction) =>
        pickupKey(locationId, fraction, pickupDate)
      )
    )
  );
};

export const reconcileWaitingReminders = async (
  client: QueryClient,
  repository: WasteMasterDataRepository,
  tour: WasteTourRecord,
  effectiveDate: string,
  pickups: {
    before: () => readonly Pickup[];
    after: () => readonly Pickup[];
    tours: readonly WasteTourRecord[];
  }
) => {
  const waiting = await lockWaitingReminders(client, [effectiveDate], tour.wasteFractionIds);
  if (!waiting.length) return;
  const locations = await repository.listWasteCollectionLocations({ active: true });
  const before = pickupKeys(pickups.before(), pickups.tours);
  const after = pickupKeys(pickups.after(), pickups.tours);
  const cancelled: string[] = [];
  const replan: string[] = [];
  for (const row of waiting) {
    const matching = matchSelectionLocations(locations, {
      regionId: row.region_id ?? undefined,
      cityId: row.city_id,
      streetId: row.street_id,
      houseNumberId: row.house_number_id ?? undefined,
    });
    const invalid = row.member_keys.filter((member) => {
      const fraction = member.split(':')[2];
      const date = member.slice(-10);
      const keys = matching.map((location) => pickupKey(location.id, fraction, date));
      return keys.some((key) => before.has(key)) && !keys.some((key) => after.has(key));
    });
    if (invalid.length === 0) continue;
    (invalid.length === row.member_keys.length ? cancelled : replan).push(row.id);
  }
  if (!(cancelled.length || replan.length)) return;
  await client.query(
    `
    UPDATE waste_email_reminder_outbox
    SET status = CASE WHEN id = ANY($1::uuid[]) THEN 'cancelled' ELSE 'pending' END,
        last_error = CASE WHEN id = ANY($2::uuid[]) THEN $3
          WHEN attempt_count > 0 THEN $4 ELSE 'reminder_no_longer_applicable' END,
        leased_at = NULL, updated_at = NOW()
    WHERE id = ANY($1::uuid[]) OR id = ANY($2::uuid[])
  `,
    [cancelled, replan, REMINDER_REPLAN_REQUIRED, MAIL_TRANSPORT_NOT_AVAILABLE]
  );
};
