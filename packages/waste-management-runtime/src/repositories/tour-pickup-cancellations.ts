/** Validates and applies a cancellation within the caller's Waste tenant transaction. */
import type { WasteTourDateShiftRecord, WasteTourRecord } from '@sva/waste-management-contracts';

import {
  buildMaterializedLocationTourPickupDates,
  resolveWasteStudioPickupDate,
} from '../operations/waste-management-mainserver-sync.materialization.js';
import { collectRecurrenceDates } from '../operations/waste-management-mainserver-sync.materialization.shared.js';
import { matchSelectionLocations } from '../operations/waste-management-email-reminder-planning.js';
import { queryRows, type QueryClient } from './address-mutation-shared.js';
import {
  isSafeReminderRetrySql,
  MAIL_TRANSPORT_NOT_AVAILABLE,
  OUTBOX_DISPATCH_CLAIM,
  REMINDER_REPLAN_REQUIRED,
} from './email-reminders.outbox-dispatch.js';
import type { WasteMasterDataRepository } from './master-data.contract.js';

type CancellationInput = Omit<WasteTourDateShiftRecord, 'createdAt' | 'updatedAt'>;
type Schedule = Awaited<ReturnType<typeof loadSchedule>>;
type Pickup = ReturnType<typeof buildMaterializedLocationTourPickupDates>[number];

export class WasteTourPickupCancellationError extends Error {
  constructor(
    readonly reasonCode:
      'tour_pickup_invalid_origin' | 'tour_pickup_stale' | 'tour_date_shift_kind_conflict'
  ) {
    super(reasonCode);
  }
}

/** Share the advisory lock used by reminder planning and fraction deletion. */
export const lockWasteReminderPlanning = async (client: QueryClient): Promise<void> => {
  await client.query("SET LOCAL lock_timeout = '5s'");
  await client.query(
    "SELECT pg_advisory_xact_lock(hashtext(current_schema()), hashtext('waste-fraction-deletion'))"
  );
};

const loadSchedule = async (repository: WasteMasterDataRepository) => {
  const [
    tours,
    links,
    locationTourPickupDates,
    tourAssignments,
    tourDateShifts,
    globalDateShifts,
    holidayRules,
  ] = await Promise.all([
    repository.listWasteTours(),
    repository.listWasteLocationTourLinks(),
    repository.listWasteLocationTourPickupDates(),
    repository.listWasteTourAssignments(),
    repository.listWasteTourDateShifts(),
    repository.listWasteGlobalDateShifts(),
    repository.listWasteHolidayRules(),
  ]);
  return {
    tours,
    links,
    locationTourPickupDates,
    tourAssignments,
    tourDateShifts,
    globalDateShifts,
    holidayRules,
  };
};

const yearOf = (date: string) => Number(date.slice(0, 4));

const validateWasteTourPickupCancellation = (
  tour: WasteTourRecord | null,
  input: CancellationInput,
  explicitOrigins: readonly string[] = []
): void => {
  const supported =
    tour &&
    (tour.recurrence === 'weekly' ||
      tour.recurrence === 'biweekly' ||
      tour.recurrence === 'fourweekly' ||
      tour.recurrence === 'yearly' ||
      (tour.recurrence === 'custom' && (tour.customRecurrenceIntervalDays ?? 0) > 0));
  if (
    !supported ||
    !input.hasYear ||
    input.followUpMode != null ||
    (!collectRecurrenceDates(tour, [yearOf(input.originalDate)]).includes(input.originalDate) &&
      !explicitOrigins.includes(input.originalDate))
  ) {
    throw new WasteTourPickupCancellationError('tour_pickup_invalid_origin');
  }
};

const cancellationYears = (schedule: Schedule, input: CancellationInput) => {
  const ownYear = yearOf(input.originalDate);
  const years = new Set(
    [ownYear - 1, ownYear, ownYear + 1].filter((year) => year > 0 && year <= 9999)
  );
  for (const shift of schedule.tourDateShifts) {
    if (
      shift.tourId === input.tourId &&
      shift.hasYear &&
      shift.originalDate === input.originalDate &&
      shift.actualDate
    ) {
      years.add(yearOf(shift.actualDate));
    }
  }
  return [...years].sort((left, right) => left - right);
};

const materialize = (schedule: Schedule, years: readonly number[]) =>
  buildMaterializedLocationTourPickupDates({
    ...schedule,
    years,
    currentYear: years[0],
    nextYear: years[1] ?? years[0],
  });

const resolveOperativePickupDate = (
  schedule: Schedule,
  tour: WasteTourRecord,
  originalDate: string,
  years: readonly number[]
) =>
  materialize(
    {
      ...schedule,
      tours: [{ ...tour, status: 'published' }],
      links: [],
      locationTourPickupDates: [],
      tourAssignments: [
        {
          id: 'origin',
          locationIds: ['origin'],
          tourId: tour.id,
          pickupDate: originalDate,
          note: null,
          createdAt: '',
          updatedAt: '',
        },
      ],
    },
    years
  )[0]?.pickupDate;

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

const reconcileWaitingReminders = async (
  client: QueryClient,
  repository: WasteMasterDataRepository,
  schedule: Schedule,
  tour: WasteTourRecord,
  input: CancellationInput,
  years: readonly number[]
) => {
  if (tour.status !== 'published' || tour.wasteFractionIds.length === 0) return;
  const effectiveDate = resolveOperativePickupDate(schedule, tour, input.originalDate, years);
  if (!effectiveDate) return;
  const waiting = await lockWaitingReminders(client, [effectiveDate], tour.wasteFractionIds);
  if (!waiting.length) return;
  const locations = await repository.listWasteCollectionLocations({ active: true });
  const afterSchedule = {
    ...schedule,
    tourDateShifts: [...schedule.tourDateShifts, { ...input, createdAt: '', updatedAt: '' }],
  };
  const before = pickupKeys(materialize(schedule, years), schedule.tours);
  const after = pickupKeys(materialize(afterSchedule, years), schedule.tours);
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

export const writeWasteTourPickupCancellation = async (
  client: QueryClient,
  repository: WasteMasterDataRepository,
  input: CancellationInput,
  write: 'insert' | 'upsert',
  expectedActualDate?: string
): Promise<void> => {
  await lockWasteReminderPlanning(client);
  await client.query('SELECT id FROM waste_tours WHERE id = $1::uuid FOR UPDATE', [input.tourId]);
  const schedule = await loadSchedule(repository);
  const existing = schedule.tourDateShifts.find((shift) => shift.id === input.id);
  if (
    existing &&
    (existing.actualDate !== null ||
      existing.tourId !== input.tourId ||
      existing.originalDate !== input.originalDate)
  ) {
    throw new WasteTourPickupCancellationError('tour_date_shift_kind_conflict');
  }
  const tour = schedule.tours.find((item) => item.id === input.tourId) ?? null;
  validateWasteTourPickupCancellation(tour, input, [
    ...schedule.locationTourPickupDates
      .filter((date) => date.tourId === input.tourId)
      .map((date) => date.pickupDate),
    ...schedule.tourAssignments
      .filter((date) => date.tourId === input.tourId)
      .map((date) => date.pickupDate),
  ]);
  const years = cancellationYears(schedule, input);
  if (
    tour &&
    expectedActualDate &&
    !existing &&
    resolveWasteStudioPickupDate(schedule, tour, input.originalDate, yearOf(expectedActualDate)) !==
      expectedActualDate
  ) {
    throw new WasteTourPickupCancellationError('tour_pickup_stale');
  }
  if (tour && !existing)
    await reconcileWaitingReminders(client, repository, schedule, tour, input, years);
  if (write === 'insert') await repository.insertWasteTourDateShift(input);
  else await repository.upsertWasteTourDateShift(input);
};
