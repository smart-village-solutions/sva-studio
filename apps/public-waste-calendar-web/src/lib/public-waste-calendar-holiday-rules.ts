import {
  applyWasteHolidayRuleToDate,
  type WasteHolidayRuleRecord,
  type WasteHolidayShiftRule,
} from '@sva/waste-management-contracts';
import { normalizeDateOnly } from './public-waste-date-utils.js';

/** Keeps only fully configured rules, in their stored order. */
export const resolvePublicWasteHolidayRules = (
  holidayRules: readonly WasteHolidayRuleRecord[]
): readonly WasteHolidayShiftRule[] =>
  holidayRules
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
    .filter((rule): rule is WasteHolidayShiftRule =>
      Boolean(rule.triggerDate && rule.direction && rule.coverage)
    );

export const applyResolvedPublicWasteHolidayRules = (
  date: string,
  holidayRules: readonly WasteHolidayShiftRule[]
): string =>
  holidayRules.reduce((currentDate, rule) => applyWasteHolidayRuleToDate(currentDate, rule), date);

export const applyPublicWasteHolidayRulesToDate = (
  date: string,
  holidayRules: readonly WasteHolidayRuleRecord[]
): string =>
  applyResolvedPublicWasteHolidayRules(date, resolvePublicWasteHolidayRules(holidayRules));
