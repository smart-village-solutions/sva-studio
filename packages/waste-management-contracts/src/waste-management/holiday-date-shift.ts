// Browser-safe holiday date shifting shared by the Studio preview and the public calendar.
// Callers own input normalization, rule selection and the order in which rules are applied.

export type WasteHolidayShiftDirection = 'advance' | 'postpone';
export type WasteHolidayShiftCoverage = 'single_pickup' | 'rest_of_week';

/** A configured holiday rule with an already normalized `YYYY-MM-DD` trigger date. */
export type WasteHolidayShiftRule = Readonly<{
  triggerDate: string;
  direction: WasteHolidayShiftDirection;
  coverage: WasteHolidayShiftCoverage;
}>;

const parseDateOnlyUtc = (value: string): Date => new Date(`${value}T00:00:00Z`);

const addDays = (value: string, days: number): string | undefined => {
  const parsed = parseDateOnlyUtc(value);
  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
};

// An advanced pickup never lands on a Sunday: it moves on to the Saturday before.
const advanceOneDay = (value: string): string | undefined => {
  const shifted = addDays(value, -1);
  return shifted && parseDateOnlyUtc(shifted).getUTCDay() === 0 ? addDays(shifted, -1) : shifted;
};

const getWeekStartIso = (value: string): string | undefined => {
  const parsed = parseDateOnlyUtc(value);
  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }
  const weekday = parsed.getUTCDay();
  const mondayShift = weekday === 0 ? -6 : 1 - weekday;
  parsed.setUTCDate(parsed.getUTCDate() + mondayShift);
  return parsed.toISOString().slice(0, 10);
};

/**
 * A single-pickup rule affects only the holiday itself. A rest-of-week rule affects the
 * Monday-based week of the holiday: from the holiday on when postponing, up to it when advancing.
 * Weekdays are compared with Sunday as 0, so the week's Sunday counts as its earliest day:
 * advancing always includes it, postponing reaches it only when the holiday is that Sunday.
 */
export const isWasteDateAffectedByHolidayRule = (
  date: string,
  rule: WasteHolidayShiftRule
): boolean => {
  if (rule.coverage === 'single_pickup') {
    return date === rule.triggerDate;
  }

  if (getWeekStartIso(date) !== getWeekStartIso(rule.triggerDate)) {
    return false;
  }

  const parsedDate = parseDateOnlyUtc(date);
  const parsedTrigger = parseDateOnlyUtc(rule.triggerDate);
  if (Number.isNaN(parsedDate.getTime()) || Number.isNaN(parsedTrigger.getTime())) {
    return false;
  }

  const dateWeekday = parsedDate.getUTCDay();
  const triggerWeekday = parsedTrigger.getUTCDay();

  return rule.direction === 'postpone'
    ? dateWeekday >= triggerWeekday
    : dateWeekday <= triggerWeekday;
};

/**
 * Moves an affected date one day in the rule's direction; an advanced date that would land on a
 * Sunday moves on to the Saturday before. Unaffected or unparsable dates stay unchanged.
 */
export const applyWasteHolidayRuleToDate = (date: string, rule: WasteHolidayShiftRule): string => {
  if (!isWasteDateAffectedByHolidayRule(date, rule)) {
    return date;
  }

  return (rule.direction === 'advance' ? advanceOneDay(date) : addDays(date, 1)) ?? date;
};
