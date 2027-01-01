import {
  applyWasteHolidayRuleToDate,
  isValidWasteIsoDateOnly,
  isWasteDateAffectedByHolidayRule,
  type WasteHolidayShiftRule,
} from '@sva/waste-management-contracts';
import type { TourCalendarIssue } from './waste-management.tours.presentation.calendar.js';

import type { WasteManagementSchedulingOverview } from './waste-management.api.js';

const editorDateOnlyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const formatDateOnlyParts = (value: Date): string | undefined => {
  const parts = editorDateOnlyFormatter.formatToParts(value);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;

  return year && month && day ? `${year}-${month}-${day}` : undefined;
};

export const normalizeDateOnly = (value: string): string => {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? value : (formatDateOnlyParts(parsed) ?? value);
};

export const resolveHolidayRulesForYear = (
  scheduling: WasteManagementSchedulingOverview,
  year: number
) =>
  (scheduling.holidayRules ?? [])
    .map((rule) => ({ ...rule, holidayDate: normalizeDateOnly(rule.holidayDate) }))
    .filter((rule) => rule.holidayDate.startsWith(`${year}-`) && rule.scope && rule.strategy)
    .map((rule) => ({
      triggerDate: rule.holidayDate,
      holidayName: rule.holidayName,
      direction:
        rule.strategy === 'advance' ? 'advance' : rule.strategy === 'postpone' ? 'postpone' : null,
      coverage: rule.scope === 'full-week' ? 'rest_of_week' : 'single_pickup',
    }))
    .filter(
      (rule): rule is WasteHolidayShiftRule & { readonly holidayName: string } =>
        rule.direction !== null
    );

// Only warn when an actually calculated date proves that incomplete configuration matters.
const recordIncompleteHolidayRules = (
  date: string,
  scheduling: WasteManagementSchedulingOverview,
  issues?: Set<TourCalendarIssue>
) => {
  if (!issues) return;
  for (const rule of scheduling.holidayRules ?? []) {
    if (rule.scope && rule.strategy) continue;
    const triggerDate = normalizeDateOnly(rule.holidayDate);
    if (!isValidWasteIsoDateOnly(triggerDate)) continue;
    const coverage = rule.scope === 'full-week' ? 'rest_of_week' : 'single_pickup';
    const directions = rule.strategy ? [rule.strategy] : (['advance', 'postpone'] as const);
    if (
      directions.some((direction) =>
        isWasteDateAffectedByHolidayRule(date, { triggerDate, coverage, direction })
      )
    ) {
      issues.add('incompleteHolidayRule');
    }
  }
};

export const applyTourHolidayRules = (
  initialDate: string,
  scheduling: WasteManagementSchedulingOverview,
  rules: ReturnType<typeof resolveHolidayRulesForYear>,
  issues?: Set<TourCalendarIssue>
) => {
  const holidayNames: string[] = [];
  recordIncompleteHolidayRules(initialDate, scheduling, issues);
  const date = rules.reduce((currentDate, rule) => {
    recordIncompleteHolidayRules(currentDate, scheduling, issues);
    const nextDate = applyWasteHolidayRuleToDate(currentDate, rule);
    if (nextDate !== currentDate) holidayNames.push(rule.holidayName);
    return nextDate;
  }, initialDate);
  recordIncompleteHolidayRules(date, scheduling, issues);
  return { date, holidayNames };
};
