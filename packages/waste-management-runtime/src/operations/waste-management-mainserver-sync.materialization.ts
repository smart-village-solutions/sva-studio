import {
  resolveEffectiveWasteTourDateShiftsForYear,
  indexWasteTourPickupCancellations,
  isValidWasteIsoDateOnly,
  isWasteTourGlobalDateShiftApplicable,
  type WasteLocationTourPickupDateRecord,
  type WasteTourRecord,
} from '@sva/waste-management-contracts';
import {
  addDays,
  addDaysWithWeekendClampForAdvance,
  collectRecurrenceDates,
  getEffectiveYearWindow,
  isAllowedByRuleYear,
  isDateAffectedByRule,
  parseIsoDateUtc,
  setIsoDateYear,
  shiftDirection,
  toCoverage,
  toDirectionFromHolidayStrategy,
  type MaterializationRule,
  type WasteMaterializationContext,
} from './waste-management-mainserver-sync.materialization.shared.js';
import { mergeMaterializedPickupDates } from './waste-management-mainserver-sync.materialization.merge.js';

const isRuleApplicableToTour = (rule: MaterializationRule, tour: WasteTourRecord): boolean => {
  if (rule.source !== 'tour' && !isWasteTourGlobalDateShiftApplicable(tour)) return false;
  const tourId = tour.id;
  if (rule.appliesToTourId && rule.appliesToTourId !== tourId) {
    return false;
  }
  if (!rule.appliesToTourIds) {
    return true;
  }
  if (rule.appliesToTourIds.length === 0) {
    return true;
  }
  return rule.appliesToTourIds.includes(tourId);
};

const sortMaterializationRules = (
  left: Pick<MaterializationRule, 'triggerDate' | 'source' | 'shiftDays'>,
  right: Pick<MaterializationRule, 'triggerDate' | 'source' | 'shiftDays'>
): number => {
  const sourcePriority: Record<MaterializationRule['source'], number> = {
    tour: 0,
    global: 1,
    holiday: 2,
  };
  if (left.triggerDate !== right.triggerDate) {
    return left.triggerDate.localeCompare(right.triggerDate);
  }
  if (left.source !== right.source) {
    return sourcePriority[left.source] - sourcePriority[right.source];
  }
  if (left.shiftDays !== right.shiftDays) {
    return left.shiftDays - right.shiftDays;
  }
  return 0;
};

const isShiftRelevantToYearWindow = (
  originalDate: string,
  actualDate: string,
  hasYear: boolean,
  yearWindow: readonly number[]
): boolean => {
  if (!hasYear) {
    return true;
  }

  return (
    isAllowedByRuleYear(originalDate, true, yearWindow) ||
    isAllowedByRuleYear(actualDate, true, yearWindow)
  );
};

const normalizeHolidayTriggerDate = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const expandRuleAcrossYearWindow = (
  rule: MaterializationRule,
  yearWindow: readonly number[]
): readonly MaterializationRule[] => {
  if (rule.hasYear) {
    return [rule];
  }

  return yearWindow.flatMap((year) => {
    const triggerDate = setIsoDateYear(rule.triggerDate, year);
    if (!triggerDate || !parseIsoDateUtc(triggerDate)) {
      return [];
    }

    return [
      {
        ...rule,
        triggerDate,
        hasYear: true,
      },
    ];
  });
};

const buildMaterializationRules = (
  input: WasteMaterializationContext
): readonly MaterializationRule[] => {
  const yearWindow = input.years ?? getEffectiveYearWindow(input.currentYear, input.nextYear);
  const tourRules: MaterializationRule[] = [];
  const tourShiftYears = Array.from(new Set([yearWindow[0] - 1, ...yearWindow]));
  const effectiveTourDateShifts = tourShiftYears.flatMap((year) =>
    resolveEffectiveWasteTourDateShiftsForYear(input.tourDateShifts, year)
  );
  for (const shift of effectiveTourDateShifts) {
    const move = shiftDirection(shift.originalDate, shift.actualDate);
    if (!move) {
      continue;
    }

    const rule: MaterializationRule = {
      source: 'tour' as const,
      appliesToTourId: shift.tourId,
      triggerDate: shift.originalDate,
      shiftDays: move.shiftDays,
      direction: move.direction,
      coverage: toCoverage(shift.followUpMode),
      hasYear: true,
    };
    if (!isShiftRelevantToYearWindow(shift.originalDate, shift.actualDate, true, yearWindow)) {
      continue;
    }
    tourRules.push(rule);
  }

  const globalRules: MaterializationRule[] = [];
  for (const shift of input.globalDateShifts) {
    const move = shiftDirection(shift.originalDate, shift.actualDate);
    if (!move) {
      continue;
    }

    const rule: MaterializationRule = {
      source: 'global' as const,
      triggerDate: shift.originalDate,
      shiftDays: move.shiftDays,
      direction: move.direction,
      coverage: 'single_pickup' as const,
      appliesToTourIds: shift.tourIds,
      hasYear: shift.hasYear,
    };
    if (
      !isShiftRelevantToYearWindow(shift.originalDate, shift.actualDate, shift.hasYear, yearWindow)
    ) {
      continue;
    }
    globalRules.push(...expandRuleAcrossYearWindow(rule, yearWindow));
  }

  const holidayRules: MaterializationRule[] = [];
  for (const rule of input.holidayRules) {
    const holidayDate = normalizeHolidayTriggerDate(rule.holidayDate);
    if (!holidayDate || !rule.scope || !rule.strategy) {
      continue;
    }
    const direction = toDirectionFromHolidayStrategy(rule.strategy);
    if (!direction) {
      continue;
    }

    const candidate: MaterializationRule = {
      source: 'holiday' as const,
      triggerDate: holidayDate,
      shiftDays: 1,
      direction,
      coverage: rule.scope === 'full-week' ? 'rest_of_week' : 'single_pickup',
      hasYear: true,
    };
    if (isAllowedByRuleYear(candidate.triggerDate, candidate.hasYear, yearWindow)) {
      holidayRules.push(candidate);
    }
  }

  return [...tourRules, ...globalRules, ...holidayRules]
    .filter((rule) => !(rule.shiftDays === 0 && rule.coverage === 'rest_of_week'))
    .sort((left, right) => sortMaterializationRules(left, right));
};

const applySingleRule = (
  dates: readonly Pick<WasteLocationTourPickupDateRecord, 'pickupDate' | 'note'>[],
  rule: MaterializationRule
): readonly Pick<WasteLocationTourPickupDateRecord, 'pickupDate' | 'note'>[] => {
  const next = dates.map((entry) => {
    if (!isDateAffectedByRule(entry.pickupDate, rule)) {
      return entry;
    }

    const shifted =
      rule.direction === 'advance'
        ? addDaysWithWeekendClampForAdvance(entry.pickupDate, -rule.shiftDays)
        : addDays(entry.pickupDate, rule.shiftDays);

    return shifted
      ? {
          ...entry,
          pickupDate: shifted,
        }
      : entry;
  });

  const deduplicated = new Map<
    string,
    Pick<WasteLocationTourPickupDateRecord, 'pickupDate' | 'note'>
  >();
  for (const entry of next) {
    if (typeof entry.pickupDate !== 'string' || entry.pickupDate.length === 0) {
      continue;
    }
    const current = deduplicated.get(entry.pickupDate);
    if (!current || (current.note == null && entry.note != null)) {
      deduplicated.set(entry.pickupDate, entry);
    }
  }
  return [...deduplicated.values()].sort((left, right) =>
    left.pickupDate.localeCompare(right.pickupDate)
  );
};

/** Resolves the Studio calendar's displayed date for optimistic cancellation validation. */
export const resolveWasteStudioPickupDate = (
  schedule: Pick<WasteMaterializationContext, 'tourDateShifts' | 'globalDateShifts' | 'holidayRules'>,
  tour: WasteTourRecord,
  originalDate: string,
  displayedYear: number
): string | undefined => {
  const sourceYear = Number(originalDate.slice(0, 4));
  const applicable = isWasteTourGlobalDateShiftApplicable(tour);
  const tourShift = resolveEffectiveWasteTourDateShiftsForYear(
    schedule.tourDateShifts.filter((shift) => shift.tourId === tour.id), sourceYear
  ).find((shift) => shift.originalDate === originalDate);
  if (displayedYear !== sourceYear && !(
    displayedYear === sourceYear + 1 && tourShift?.actualDate.startsWith(`${displayedYear}-`)
  )) return undefined;
  const globalShift = applicable ? [...schedule.globalDateShifts].reverse().find((shift) =>
    shift.originalDate === originalDate && (!shift.tourIds?.length || shift.tourIds.includes(tour.id))
  ) : undefined;
  const shifted = tourShift?.actualDate ?? globalShift?.actualDate ?? originalDate;
  const initial = isValidWasteIsoDateOnly(shifted) ? shifted : originalDate;
  if (!applicable) return initial;
  const rules = buildMaterializationRules({
    ...schedule, tours: [], links: [], currentYear: displayedYear, nextYear: displayedYear,
    years: [displayedYear],
  }).filter((rule) => rule.source === 'holiday');
  return rules.reduce((date, rule) => applySingleRule([{ pickupDate: date, note: null }], rule)[0].pickupDate, initial);
};

export type MaterializedLocationTourPickupDateRecord = Omit<
  WasteLocationTourPickupDateRecord,
  'id' | 'createdAt' | 'updatedAt'
> &
  Readonly<{
    readonly id: string;
    readonly createdAt: string;
    readonly updatedAt: string;
  }>;

const materializeLinkedPickupDates = (input: {
  readonly link: WasteMaterializationContext['links'][number];
  readonly tourById: ReadonlyMap<string, WasteTourRecord>;
  readonly importedByLocationTourKey: ReadonlyMap<
    string,
    readonly Pick<WasteLocationTourPickupDateRecord, 'pickupDate' | 'note'>[]
  >;
  readonly collectionYearWindow: readonly number[];
  readonly syncYearSet: ReadonlySet<number>;
  readonly rules: readonly MaterializationRule[];
  readonly cancelledOrigins?: ReadonlyMap<string, unknown>;
}): readonly MaterializedLocationTourPickupDateRecord[] => {
  const { link } = input;
  const tour = input.tourById.get(link.tourId);
  if (tour?.status !== 'published') return [];

  const locationTourKey = `${link.locationId}::${link.tourId}`;
  let dates: readonly Pick<WasteLocationTourPickupDateRecord, 'pickupDate' | 'note'>[] = [
    ...collectRecurrenceDates(tour, input.collectionYearWindow).map((pickupDate) => ({
      pickupDate,
      note: null,
    })),
    ...(input.importedByLocationTourKey.get(locationTourKey) ?? []),
  ];
  dates = [
    ...dates
      .filter((entry) => !input.cancelledOrigins?.has(entry.pickupDate))
      .reduce((deduplicated, entry) => {
        const current = deduplicated.get(entry.pickupDate);
        if (!current || (current.note == null && entry.note != null)) {
          deduplicated.set(entry.pickupDate, entry);
        }
        return deduplicated;
      }, new Map<string, Pick<WasteLocationTourPickupDateRecord, 'pickupDate' | 'note'>>())
      .values(),
  ].sort((left, right) => left.pickupDate.localeCompare(right.pickupDate));

  for (const rule of input.rules) {
    if (!isRuleApplicableToTour(rule, tour)) continue;
    dates = applySingleRule(dates, rule);
    if (dates.length === 0) break;
  }

  return dates
    .filter((entry) => {
      const parsedDate = parseIsoDateUtc(entry.pickupDate);
      return parsedDate ? input.syncYearSet.has(parsedDate.getUTCFullYear()) : false;
    })
    .map((pickupDate) => ({
      id: `materialized-${link.locationId}-${link.tourId}-${pickupDate.pickupDate}`,
      locationId: link.locationId,
      tourId: link.tourId,
      pickupDate: pickupDate.pickupDate,
      note: pickupDate.note,
      createdAt: '1970-01-01T00:00:00.000Z',
      updatedAt: '1970-01-01T00:00:00.000Z',
    }));
};

const materializeAssignedPickupDates = (
  assignments: WasteMaterializationContext['tourAssignments'],
  tourById: ReadonlyMap<string, WasteTourRecord>,
  syncYearSet: ReadonlySet<number>,
  rules: readonly MaterializationRule[],
  cancellations: ReadonlyMap<string, ReadonlyMap<string, unknown>>
): readonly MaterializedLocationTourPickupDateRecord[] =>
  (assignments ?? []).flatMap((assignment) => {
    const tour = tourById.get(assignment.tourId);
    if (tour?.status !== 'published' || cancellations.get(tour.id)?.has(assignment.pickupDate))
      return [];
    let dates: readonly Pick<WasteLocationTourPickupDateRecord, 'pickupDate' | 'note'>[] = [
      { pickupDate: assignment.pickupDate, note: assignment.note },
    ];
    for (const rule of rules) {
      if (isRuleApplicableToTour(rule, tour)) {
        dates = applySingleRule(dates, rule);
      }
    }

    return dates.flatMap((date) => {
      const parsedDate = parseIsoDateUtc(date.pickupDate);
      if (!parsedDate || !syncYearSet.has(parsedDate.getUTCFullYear())) return [];
      return assignment.locationIds.map((locationId) => ({
        id: `assignment-${assignment.id}-${locationId}`,
        locationId,
        tourId: assignment.tourId,
        pickupDate: date.pickupDate,
        note: date.note,
        createdAt: assignment.createdAt,
        updatedAt: assignment.updatedAt,
      }));
    });
  });

export const buildMaterializedLocationTourPickupDates = (
  input: WasteMaterializationContext
): readonly MaterializedLocationTourPickupDateRecord[] => {
  const yearWindow = input.years ?? getEffectiveYearWindow(input.currentYear, input.nextYear);
  const collectionYearWindow = Array.from(new Set([yearWindow[0] - 1, ...yearWindow])).sort(
    (left, right) => left - right
  );
  const syncYearSet = new Set(yearWindow);
  const rules = buildMaterializationRules({
    ...input,
    currentYear: yearWindow[0],
    nextYear: yearWindow[1],
  });
  const cancellations = indexWasteTourPickupCancellations(input.tourDateShifts);
  const tourById = new Map(input.tours.map((tour) => [tour.id, tour] as const));
  const importedPickupDatesByLocationTourKey = new Map<
    string,
    Array<Pick<WasteLocationTourPickupDateRecord, 'pickupDate' | 'note'>>
  >();
  for (const pickupDate of input.locationTourPickupDates ?? []) {
    const parsedPickupDate = parseIsoDateUtc(pickupDate.pickupDate);
    if (!parsedPickupDate || !collectionYearWindow.includes(parsedPickupDate.getUTCFullYear())) {
      continue;
    }

    const key = `${pickupDate.locationId}::${pickupDate.tourId}`;
    const entries = importedPickupDatesByLocationTourKey.get(key) ?? [];
    entries.push({
      pickupDate: pickupDate.pickupDate,
      note: pickupDate.note,
    });
    importedPickupDatesByLocationTourKey.set(key, entries);
  }
  const calculatedPickupDates = input.links.flatMap((link) =>
    materializeLinkedPickupDates({
      link,
      tourById,
      importedByLocationTourKey: importedPickupDatesByLocationTourKey,
      collectionYearWindow,
      syncYearSet,
      rules,
      cancelledOrigins: cancellations.get(link.tourId),
    })
  );
  const assignedPickupDates = materializeAssignedPickupDates(
    input.tourAssignments,
    tourById,
    syncYearSet,
    rules,
    cancellations
  );

  return mergeMaterializedPickupDates(calculatedPickupDates, assignedPickupDates);
};

export { buildStudioRowsFromMaterialization } from './waste-management-mainserver-sync.materialization.rows.js';
