import { describe, expect, it } from 'vitest';

import {
  applyWasteHolidayRuleToDate,
  isWasteDateAffectedByHolidayRule,
  type WasteHolidayShiftRule,
} from './holiday-date-shift.js';

const rule = (
  triggerDate: string,
  direction: WasteHolidayShiftRule['direction'],
  coverage: WasteHolidayShiftRule['coverage']
): WasteHolidayShiftRule => ({ triggerDate, direction, coverage });

describe('applyWasteHolidayRuleToDate', () => {
  it('moves only the holiday pickup for a single-pickup rule', () => {
    const ascension = '2026-05-14';

    expect(
      applyWasteHolidayRuleToDate(ascension, rule(ascension, 'advance', 'single_pickup'))
    ).toBe('2026-05-13');
    expect(
      applyWasteHolidayRuleToDate(ascension, rule(ascension, 'postpone', 'single_pickup'))
    ).toBe('2026-05-15');
    expect(
      applyWasteHolidayRuleToDate('2026-05-15', rule(ascension, 'postpone', 'single_pickup'))
    ).toBe('2026-05-15');
  });

  it('postpones the holiday and the rest of its week but not earlier weekdays', () => {
    const postponeWeek = rule('2026-05-14', 'postpone', 'rest_of_week');

    expect(applyWasteHolidayRuleToDate('2026-05-13', postponeWeek)).toBe('2026-05-13');
    expect(applyWasteHolidayRuleToDate('2026-05-14', postponeWeek)).toBe('2026-05-15');
    expect(applyWasteHolidayRuleToDate('2026-05-15', postponeWeek)).toBe('2026-05-16');
    expect(applyWasteHolidayRuleToDate('2026-05-18', postponeWeek)).toBe('2026-05-18');
  });

  it('advances the holiday and the earlier weekdays of its week but not later ones', () => {
    const advanceWeek = rule('2026-05-14', 'advance', 'rest_of_week');

    expect(applyWasteHolidayRuleToDate('2026-05-12', advanceWeek)).toBe('2026-05-11');
    expect(applyWasteHolidayRuleToDate('2026-05-14', advanceWeek)).toBe('2026-05-13');
    expect(applyWasteHolidayRuleToDate('2026-05-15', advanceWeek)).toBe('2026-05-15');
    expect(applyWasteHolidayRuleToDate('2026-05-07', advanceWeek)).toBe('2026-05-07');
  });

  it('moves an advanced pickup from Sunday to Saturday', () => {
    const easterMonday = '2026-04-06';

    expect(
      applyWasteHolidayRuleToDate(easterMonday, rule(easterMonday, 'advance', 'single_pickup'))
    ).toBe('2026-04-04');
    expect(
      applyWasteHolidayRuleToDate('2026-05-11', rule('2026-05-14', 'advance', 'rest_of_week'))
    ).toBe('2026-05-09');
  });

  it('counts the Sunday of a Monday-based week as its earliest day', () => {
    const sunday = '2026-05-17';

    expect(applyWasteHolidayRuleToDate(sunday, rule('2026-05-14', 'advance', 'rest_of_week'))).toBe(
      '2026-05-16'
    );
    expect(
      applyWasteHolidayRuleToDate(sunday, rule('2026-05-14', 'postpone', 'rest_of_week'))
    ).toBe(sunday);
  });

  it('treats a week that crosses the year boundary as one week', () => {
    const newYear = '2027-01-01';

    expect(
      applyWasteHolidayRuleToDate('2026-12-29', rule(newYear, 'advance', 'rest_of_week'))
    ).toBe('2026-12-28');
    expect(applyWasteHolidayRuleToDate(newYear, rule(newYear, 'advance', 'rest_of_week'))).toBe(
      '2026-12-31'
    );
    expect(
      applyWasteHolidayRuleToDate('2026-12-27', rule(newYear, 'advance', 'rest_of_week'))
    ).toBe('2026-12-27');
    expect(
      applyWasteHolidayRuleToDate(newYear, rule('2026-12-31', 'postpone', 'rest_of_week'))
    ).toBe('2027-01-02');
  });

  it('leaves dates unchanged when the date or trigger cannot be parsed', () => {
    expect(
      applyWasteHolidayRuleToDate('not-a-date', rule('2026-05-14', 'postpone', 'rest_of_week'))
    ).toBe('not-a-date');
    expect(
      applyWasteHolidayRuleToDate('2026-05-14', rule('not-a-date', 'advance', 'rest_of_week'))
    ).toBe('2026-05-14');
    expect(
      applyWasteHolidayRuleToDate('not-a-date', rule('not-a-date', 'postpone', 'single_pickup'))
    ).toBe('not-a-date');
    expect(
      applyWasteHolidayRuleToDate('not-a-date', rule('not-a-date', 'advance', 'rest_of_week'))
    ).toBe('not-a-date');
  });
});

describe('isWasteDateAffectedByHolidayRule', () => {
  it('reports whether a rule would touch a date without moving it', () => {
    expect(
      isWasteDateAffectedByHolidayRule('2026-05-15', rule('2026-05-14', 'postpone', 'rest_of_week'))
    ).toBe(true);
    expect(
      isWasteDateAffectedByHolidayRule('2026-05-15', rule('2026-05-14', 'advance', 'rest_of_week'))
    ).toBe(false);
    expect(
      isWasteDateAffectedByHolidayRule(
        '2026-05-15',
        rule('2026-05-14', 'postpone', 'single_pickup')
      )
    ).toBe(false);
  });
});
