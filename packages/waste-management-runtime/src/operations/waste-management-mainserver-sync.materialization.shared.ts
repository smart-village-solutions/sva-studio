import type {
  WasteTourDateShiftFollowUpMode,
  WasteTourDateShiftRecord,
  WasteTourRecord,
  WasteTourAssignmentRecord,
  WasteGlobalDateShiftRecord,
  WasteHolidayRuleRecord,
  WasteLocationTourLinkRecord,
  WasteLocationTourPickupDateRecord,
} from '@sva/waste-management-contracts';

export type MaterializationRuleCoverage = 'single_pickup' | 'rest_of_week';
export type MaterializationRuleDirection = 'advance' | 'postpone';
export type MaterializationRuleSource = 'tour' | 'global' | 'holiday';

export type MaterializationRule = {
  readonly source: MaterializationRuleSource;
  readonly appliesToTourId?: string;
  readonly appliesToTourIds?: readonly string[];
  readonly triggerDate: string;
  readonly shiftDays: number;
  readonly direction: MaterializationRuleDirection;
  readonly coverage: MaterializationRuleCoverage;
  readonly hasYear: boolean;
};

const MATERIALIZATION_YEAR_OFFSET = 1;
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

export type WasteMaterializationContext = {
  /** Complete explicit period for fraction replacement conflict checks. */
  readonly years?: readonly number[];
  readonly tours: readonly WasteTourRecord[];
  readonly links: readonly WasteLocationTourLinkRecord[];
  readonly locationTourPickupDates?: readonly WasteLocationTourPickupDateRecord[];
  readonly tourAssignments?: readonly WasteTourAssignmentRecord[];
  readonly tourDateShifts: readonly WasteTourDateShiftRecord[];
  readonly globalDateShifts: readonly WasteGlobalDateShiftRecord[];
  readonly holidayRules: readonly WasteHolidayRuleRecord[];
  readonly currentYear: number;
  readonly nextYear: number;
};

export const parseIsoDateUtc = (value: string): Date | undefined => {
  if (!isoDatePattern.test(value)) {
    return undefined;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

export const toIsoDate = (value: Date): string => value.toISOString().slice(0, 10);

export const setIsoDateYear = (value: string, year: number): string | undefined => {
  const date = parseIsoDateUtc(value);
  if (!date) {
    return undefined;
  }

  const expectedMonth = date.getUTCMonth();
  const expectedDay = date.getUTCDate();
  const shiftedDate = new Date(date);
  shiftedDate.setUTCFullYear(year);
  if (shiftedDate.getUTCMonth() !== expectedMonth || shiftedDate.getUTCDate() !== expectedDay) {
    return undefined;
  }

  return toIsoDate(shiftedDate);
};

export const addDays = (value: string, days: number): string | undefined => {
  const date = parseIsoDateUtc(value);
  if (!date) {
    return undefined;
  }
  const shiftedDate = new Date(date);
  shiftedDate.setUTCDate(shiftedDate.getUTCDate() + days);
  return Number.isNaN(shiftedDate.getTime()) ? undefined : toIsoDate(shiftedDate);
};

export const addDaysWithWeekendClampForAdvance = (
  value: string,
  shiftDays: number
): string | undefined => {
  const shiftedDate = addDays(value, shiftDays);
  if (!shiftedDate) {
    return undefined;
  }
  if (shiftDays >= 0) {
    return shiftedDate;
  }
  const date = parseIsoDateUtc(shiftedDate);
  if (!date) {
    return shiftedDate;
  }

  // Historical business behavior: if an advance move would land on Sunday, use Saturday.
  if (date.getUTCDay() === 0) {
    return addDays(shiftedDate, -1);
  }

  return shiftedDate;
};

export const shiftDirection = (
  originalDate: string,
  actualDate: string
): { readonly direction: MaterializationRuleDirection; readonly shiftDays: number } | undefined => {
  const original = parseIsoDateUtc(originalDate);
  const actual = parseIsoDateUtc(actualDate);
  if (!original || !actual) {
    return undefined;
  }
  const dayDistance = Math.round((actual.getTime() - original.getTime()) / (24 * 60 * 60 * 1000));
  if (!Number.isFinite(dayDistance) || dayDistance === 0) {
    return undefined;
  }

  return {
    direction: dayDistance > 0 ? 'postpone' : 'advance',
    shiftDays: Math.abs(dayDistance),
  };
};

export const toCoverage = (
  followUpMode: WasteTourDateShiftFollowUpMode | undefined
): MaterializationRuleCoverage =>
  followUpMode === 'propagate-series' ? 'rest_of_week' : 'single_pickup';

export const toDirectionFromHolidayStrategy = (
  strategy: string | undefined
): MaterializationRuleDirection | undefined => {
  if (strategy === 'advance') {
    return 'advance';
  }
  if (strategy === 'postpone') {
    return 'postpone';
  }
  return undefined;
};

const resolveAdvanceDays = (
  recurrence: WasteTourRecord['recurrence'],
  customRecurrenceIntervalDays: number | undefined
): number | null => {
  if (recurrence === 'weekly') {
    return 7;
  }
  if (recurrence === 'biweekly') {
    return 14;
  }
  if (recurrence === 'fourweekly') {
    return 28;
  }
  if (
    recurrence === 'custom' &&
    typeof customRecurrenceIntervalDays === 'number' &&
    customRecurrenceIntervalDays > 0
  ) {
    return customRecurrenceIntervalDays;
  }
  return null;
};

const advanceRecurrenceDate = (
  current: Date,
  recurrence: WasteTourRecord['recurrence'],
  customRecurrenceIntervalDays: number | undefined
): Date | null => {
  if (recurrence === 'yearly') {
    const next = new Date(current);
    next.setUTCFullYear(next.getUTCFullYear() + 1);
    return next;
  }

  const step = resolveAdvanceDays(recurrence, customRecurrenceIntervalDays);
  if (step === null) {
    return null;
  }

  const next = new Date(current);
  next.setUTCDate(next.getUTCDate() + step);
  return next;
};

export const getEffectiveYearWindow = (
  currentYear: number,
  nextYear: number
): readonly number[] => {
  const normalizedCurrentYear = Number.isInteger(currentYear)
    ? currentYear
    : new Date().getUTCFullYear();
  const normalizedNextYear = Number.isInteger(nextYear)
    ? nextYear
    : normalizedCurrentYear + MATERIALIZATION_YEAR_OFFSET;
  return [normalizedCurrentYear, normalizedNextYear];
};

export const isAllowedByRuleYear = (
  ruleDate: string,
  hasYear: boolean,
  yearWindow: readonly number[]
): boolean => {
  if (!hasYear) {
    return true;
  }
  const parsed = parseIsoDateUtc(ruleDate);
  if (!parsed) {
    return false;
  }
  return yearWindow.includes(parsed.getUTCFullYear());
};

export const collectRecurrenceDates = (
  tour: WasteTourRecord,
  yearWindow: readonly number[]
): readonly string[] => {
  const yearSet = new Set(yearWindow);
  const endOfWindow = new Date(`${Math.max(...yearWindow)}-12-31T00:00:00.000Z`);
  const dates = new Set<string>();

  for (const entry of tour.customDates ?? []) {
    if (!isoDatePattern.test(entry.date)) {
      continue;
    }
    const parsed = parseIsoDateUtc(entry.date);
    if (!parsed) {
      continue;
    }
    if (yearSet.has(parsed.getUTCFullYear())) {
      dates.add(entry.date);
    }
  }

  const recurrence = tour.recurrence ?? 'custom';
  if (recurrence === 'on-demand') {
    return [...dates];
  }

  const startDate = parseIsoDateUtc(tour.firstDate ?? '');
  if (!startDate) {
    return [...dates];
  }

  if (
    advanceRecurrenceDate(startDate, recurrence, tour.customRecurrenceIntervalDays) === null
  ) {
    return [...dates];
  }

  const tourEndDate = tour.endDate ? parseIsoDateUtc(tour.endDate) : null;
  const maxEndDate = tourEndDate && tourEndDate < endOfWindow ? tourEndDate : endOfWindow;

  let current = new Date(startDate);
  while (current <= maxEndDate) {
    const entry = toIsoDate(current);
    if (yearSet.has(current.getUTCFullYear())) {
      dates.add(entry);
    }
    const next = advanceRecurrenceDate(current, recurrence, tour.customRecurrenceIntervalDays);
    if (!next) {
      break;
    }
    current = next;
  }

  return [...dates];
};

const getWeekStartIso = (value: string): string | undefined => {
  const date = parseIsoDateUtc(value);
  if (!date) {
    return undefined;
  }
  const weekday = date.getUTCDay();
  const mondayShift = weekday === 0 ? -6 : 1 - weekday;
  const monday = new Date(date);
  monday.setUTCDate(monday.getUTCDate() + mondayShift);
  return toIsoDate(monday);
};

const isSameWeek = (left: string, right: string): boolean =>
  getWeekStartIso(left) === getWeekStartIso(right);

export const isDateAffectedByRule = (
  date: string,
  rule: Readonly<{
    readonly triggerDate: string;
    readonly direction: MaterializationRuleDirection;
    readonly coverage: MaterializationRuleCoverage;
    readonly shiftDays: number;
  }>
): boolean => {
  if (rule.coverage === 'single_pickup') {
    return date === rule.triggerDate;
  }

  if (rule.shiftDays === 0 || !isSameWeek(date, rule.triggerDate)) {
    return false;
  }

  const parsedDate = parseIsoDateUtc(date);
  const parsedTrigger = parseIsoDateUtc(rule.triggerDate);
  if (!parsedDate || !parsedTrigger) {
    return false;
  }

  const dateWeekday = parsedDate.getUTCDay();
  const triggerWeekday = parsedTrigger.getUTCDay();

  return rule.direction === 'postpone'
    ? dateWeekday >= triggerWeekday
    : dateWeekday <= triggerWeekday;
};

export const applySingleRule = (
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
