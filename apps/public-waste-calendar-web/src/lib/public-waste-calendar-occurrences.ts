import {
  resolveEffectiveWasteTourDateShiftsForYear,
  indexWasteTourPickupCancellations,
  isWasteTourGlobalDateShiftApplicable,
  type WasteHolidayRuleRecord,
} from '@sva/waste-management-contracts';
import {
  applyHolidayRule,
  type HolidayRuleDirection,
  type HolidayRuleCoverage,
} from './public-waste-calendar-holiday-rules.js';
export { applyPublicWasteHolidayRulesToDate } from './public-waste-calendar-holiday-rules.js';

import type {
  PublicWasteCalendarEntry,
  PublicWasteResolvedSelection,
} from './public-waste-contract.js';
import {
  addYearsUtc,
  createDateAdvanceStrategy,
  formatDateOnlyUtc,
  isDateWithinRange,
  normalizeDateOnly,
  parseDateOnlyUtc,
  startOfPreviousYearUtc,
} from './public-waste-date-utils.js';

type PublicWasteLinkedFraction = {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly shortLabel?: string;
  readonly color?: string;
};

type PublicWasteLinkedTour = {
  readonly linkId: string;
  readonly locationId: string;
  readonly tour: {
    readonly id: string;
    readonly name: string;
    readonly description?: string;
    readonly recurrence?:
      'weekly' | 'biweekly' | 'fourweekly' | 'yearly' | 'on-demand' | 'custom' | null;
    readonly customRecurrenceIntervalDays?: number;
    readonly firstDate?: string;
    readonly endDate?: string;
    readonly customDates?: readonly {
      readonly date: string;
      readonly description?: string;
    }[];
    readonly fractions: readonly PublicWasteLinkedFraction[];
  };
};

type PublicWasteTourDateShift = {
  readonly id: string;
  readonly tourId: string;
  readonly originalDate: string;
  readonly actualDate: string | null;
  readonly hasYear: boolean;
  readonly description?: string;
};

type PublicWasteGlobalDateShift = {
  readonly id: string;
  readonly originalDate: string;
  readonly actualDate: string;
  readonly description?: string;
  readonly tourIds?: readonly string[];
};

export type CalculatePublicWasteCalendarEntriesInput = {
  readonly referenceDate: string;
  readonly selection: PublicWasteResolvedSelection;
  readonly linkedTours: readonly PublicWasteLinkedTour[];
  readonly tourDateShifts: readonly PublicWasteTourDateShift[];
  readonly globalDateShifts: readonly PublicWasteGlobalDateShift[];
  readonly holidayRules?: readonly WasteHolidayRuleRecord[];
};

type Occurrence = {
  readonly date: string;
  readonly note: string | null;
};

const compareEntries = (left: PublicWasteCalendarEntry, right: PublicWasteCalendarEntry): number =>
  left.date.localeCompare(right.date) ||
  left.fractionLabel.localeCompare(right.fractionLabel, 'de');

const buildShiftMap = <
  TShift extends {
    readonly originalDate: string;
    readonly actualDate: string;
    readonly description?: string;
  },
>(
  shifts: readonly TShift[]
): Map<string, { readonly actualDate: string; readonly description: string | null }> =>
  new Map(
    shifts
      .map((shift) => {
        const originalDate = normalizeDateOnly(shift.originalDate);
        const actualDate = normalizeDateOnly(shift.actualDate);
        if (!originalDate || !actualDate) {
          return null;
        }
        return [
          originalDate,
          { actualDate, description: shift.description?.trim() || null },
        ] as const;
      })
      .filter(
        (
          entry
        ): entry is readonly [
          string,
          { readonly actualDate: string; readonly description: string | null },
        ] => entry !== null
      )
  );

const calculateTourOccurrences = (
  tour: PublicWasteLinkedTour['tour'],
  windowStart: string,
  windowEnd: string
): readonly Occurrence[] => {
  const occurrences = new Map<string, string | null>();

  const recurringStartDate = normalizeDateOnly(tour.firstDate);
  if ((tour.recurrence || tour.customRecurrenceIntervalDays) && recurringStartDate) {
    const recurringEndDate = normalizeDateOnly(tour.endDate) ?? windowEnd;
    const advance = createDateAdvanceStrategy(tour.recurrence, tour.customRecurrenceIntervalDays);
    if (advance) {
      const current = parseDateOnlyUtc(recurringStartDate);
      const end = parseDateOnlyUtc(recurringEndDate);
      while (current <= end) {
        const date = formatDateOnlyUtc(current);
        if (isDateWithinRange(date, windowStart, windowEnd)) {
          occurrences.set(date, occurrences.get(date) ?? null);
        }
        advance(current);
      }
    }
  }

  for (const customDate of tour.customDates ?? []) {
    const date = normalizeDateOnly(customDate.date);
    if (!date || !isDateWithinRange(date, windowStart, windowEnd)) {
      continue;
    }
    occurrences.set(date, customDate.description?.trim() || null);
  }

  return Array.from(occurrences.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, note]) => ({ date, note }));
};

export const calculatePublicWasteCalendarEntries = (
  input: CalculatePublicWasteCalendarEntriesInput
): readonly PublicWasteCalendarEntry[] => {
  const normalizedReferenceDate = normalizeDateOnly(input.referenceDate);
  if (!normalizedReferenceDate) {
    return [];
  }
  const windowStart = startOfPreviousYearUtc(normalizedReferenceDate);
  const windowEnd = addYearsUtc(normalizedReferenceDate, 1);
  const entries = new Map<string, PublicWasteCalendarEntry>();
  const holidayRules = (input.holidayRules ?? [])
    .map((rule) => ({
      triggerDate: normalizeDateOnly(rule.holidayDate),
      direction:
        rule.strategy === 'advance' ? 'advance' : rule.strategy === 'postpone' ? 'postpone' : null,
      coverage:
        rule.scope === 'full-week'
          ? 'rest_of_week'
          : rule.scope === 'holiday-only'
            ? 'single_pickup'
            : null,
    }))
    .filter(
      (
        rule
      ): rule is {
        readonly triggerDate: string;
        readonly direction: HolidayRuleDirection;
        readonly coverage: HolidayRuleCoverage;
      } => Boolean(rule.triggerDate) && rule.direction !== null && rule.coverage !== null
    );

  const cancellations = indexWasteTourPickupCancellations(input.tourDateShifts);
  for (const linkedTour of input.linkedTours) {
    const cancelledOrigins = cancellations.get(linkedTour.tour.id);
    const occurrences = calculateTourOccurrences(linkedTour.tour, windowStart, windowEnd);
    const occurrenceYears = Array.from(
      new Set(occurrences.map((occurrence) => Number(occurrence.date.slice(0, 4))))
    ).filter(Number.isSafeInteger);
    const relevantTourDateShifts = occurrenceYears.flatMap((year) =>
      resolveEffectiveWasteTourDateShiftsForYear(
        input.tourDateShifts.filter((shift) => shift.tourId === linkedTour.tour.id),
        year
      )
    );
    const applyGlobalRules = isWasteTourGlobalDateShiftApplicable(linkedTour.tour);
    const relevantGlobalDateShifts = (applyGlobalRules ? input.globalDateShifts : []).filter(
      (shift) => !shift.tourIds || shift.tourIds.includes(linkedTour.tour.id)
    );
    const tourShiftMap = buildShiftMap(relevantTourDateShifts);
    const globalShiftMap = buildShiftMap(relevantGlobalDateShifts);

    for (const occurrence of occurrences) {
      if (cancelledOrigins?.has(occurrence.date)) continue;
      const tourShift = tourShiftMap.get(occurrence.date);
      const globalShift = globalShiftMap.get(occurrence.date);
      const manuallyShiftedDate =
        tourShift?.actualDate ?? globalShift?.actualDate ?? occurrence.date;
      const shiftedDate = (applyGlobalRules ? holidayRules : []).reduce(
        (currentDate, rule) => applyHolidayRule(currentDate, rule),
        manuallyShiftedDate
      );
      const note = tourShift?.description ?? globalShift?.description ?? occurrence.note;

      if (!isDateWithinRange(shiftedDate, windowStart, windowEnd)) {
        continue;
      }

      for (const fraction of linkedTour.tour.fractions) {
        const entryId = `${linkedTour.tour.id}:${shiftedDate}:${fraction.id}`;
        entries.set(entryId, {
          id: entryId,
          date: shiftedDate,
          fractionId: fraction.id,
          fractionLabel: fraction.label,
          ...(fraction.description ? { fractionDescription: fraction.description } : {}),
          ...(fraction.shortLabel ? { fractionShortLabel: fraction.shortLabel } : {}),
          ...(fraction.color ? { fractionColor: fraction.color } : {}),
          ...(linkedTour.tour.name.trim() ? { tourName: linkedTour.tour.name.trim() } : {}),
          ...(linkedTour.tour.description?.trim()
            ? { tourDescription: linkedTour.tour.description.trim() }
            : {}),
          ...(shiftedDate !== occurrence.date ? { isShifted: true } : {}),
          note,
        });
      }
    }
  }

  return Array.from(entries.values()).sort(compareEntries);
};
