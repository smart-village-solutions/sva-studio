/** Validates and applies a cancellation within the caller's Waste tenant transaction. */
import {
  isWasteTourGlobalDateShiftApplicable,
  type WasteTourDateShiftRecord,
  type WasteTourRecord,
} from '@sva/waste-management-contracts';

import {
  buildMaterializedLocationTourPickupDates,
  resolveWasteStudioPickupDate,
} from '../operations/waste-management-mainserver-sync.materialization.js';
import { collectRecurrenceDates } from '../operations/waste-management-mainserver-sync.materialization.shared.js';
import type { QueryClient } from './address-mutation-shared.js';
import { reconcileWaitingReminders } from './tour-pickup-cancellations.reminders.js';
import type { WasteMasterDataRepository } from './master-data.contract.js';

type CancellationInput = Omit<WasteTourDateShiftRecord, 'createdAt' | 'updatedAt'>;
type Schedule = Awaited<ReturnType<typeof loadSchedule>>;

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

export const lockWastePickupCancellationSchedule = async (client: QueryClient): Promise<void> => {
  await lockWasteReminderPlanning(client);
  try {
    // Keep the inputs stable across the snapshot and the outbox write. Fail fast on other writer lock orders.
    await client.query(`LOCK TABLE waste_tours, waste_custom_recurrence_presets,
      waste_collection_locations, waste_location_tour_links, waste_location_tour_pickup_dates,
      waste_tour_assignments, waste_tour_assignment_locations, waste_tour_date_shifts,
      waste_global_date_shifts, waste_holiday_rules IN EXCLUSIVE MODE NOWAIT`);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === '55P03') {
      throw new WasteTourPickupCancellationError('tour_pickup_stale');
    }
    throw error;
  }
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

const cancellationYears = (schedule: Schedule, input: CancellationInput, tour: WasteTourRecord) => {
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
  if (isWasteTourGlobalDateShiftApplicable(tour)) {
    for (const shift of schedule.globalDateShifts) {
      if (shift.tourIds?.length && !shift.tourIds.includes(tour.id)) continue;
      const targetYear = yearOf(shift.actualDate);
      const effectiveYear = shift.hasYear
        ? targetYear
        : ownYear + targetYear - yearOf(shift.originalDate);
      // Include date arithmetic and holiday adjustments at the year's boundary.
      for (const year of [effectiveYear - 1, effectiveYear, effectiveYear + 1]) {
        if (year > 0 && year <= 9999) years.add(year);
      }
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

const reconcileCancellationReminders = async (
  client: QueryClient,
  repository: WasteMasterDataRepository,
  schedule: Schedule,
  tour: WasteTourRecord,
  input: CancellationInput,
  years: readonly number[]
) => {
  if (tour.status === 'published' && tour.wasteFractionIds.length > 0) {
    const effectiveDate = resolveOperativePickupDate(schedule, tour, input.originalDate, years);
    if (effectiveDate) {
      await reconcileWaitingReminders(client, repository, tour, effectiveDate, {
        before: () => materialize(schedule, years),
        after: () =>
          materialize(
            {
              ...schedule,
              tourDateShifts: [
                ...schedule.tourDateShifts,
                { ...input, createdAt: '', updatedAt: '' },
              ],
            },
            years
          ),
        tours: schedule.tours,
      });
    }
  }
};

export const writeWasteTourPickupCancellation = async (
  client: QueryClient,
  repository: WasteMasterDataRepository,
  input: CancellationInput,
  write: 'insert' | 'upsert',
  expectedActualDate?: string
): Promise<void> => {
  await lockWastePickupCancellationSchedule(client);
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
  if (
    tour &&
    expectedActualDate &&
    !existing &&
    resolveWasteStudioPickupDate(schedule, tour, input.originalDate, yearOf(expectedActualDate)) !==
      expectedActualDate
  ) {
    throw new WasteTourPickupCancellationError('tour_pickup_stale');
  }
  // Metadata edits preserve the existing cancellation and its reminder state.
  if (tour && !existing)
    await reconcileCancellationReminders(
      client,
      repository,
      schedule,
      tour,
      input,
      cancellationYears(schedule, input, tour)
    );
  if (write === 'insert') await repository.insertWasteTourDateShift(input);
  else await repository.upsertWasteTourDateShift(input);
};
