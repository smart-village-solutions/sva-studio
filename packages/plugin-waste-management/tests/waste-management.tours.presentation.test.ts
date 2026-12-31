import { describe, expect, it } from 'vitest';

import {
  calculateTourCalendarForYear,
  calculateTourOccurrenceEntriesForYear,
  calculateTourOccurrencesForYear,
  formatTourDateRange,
  formatTourRecurrence,
  formatTourSelectionLabel,
  resolveTourShiftDetails,
} from '../src/waste-management.tours.presentation.js';

describe('waste-management.tours.presentation', () => {
  it('formats all recurrence variants', () => {
    const pt = (key: string) => key;

    expect(formatTourRecurrence(pt, 'weekly')).toBe('tours.recurrence.weekly');
    expect(formatTourRecurrence(pt, 'biweekly')).toBe('tours.recurrence.biweekly');
    expect(formatTourRecurrence(pt, 'fourweekly')).toBe('tours.recurrence.fourweekly');
    expect(formatTourRecurrence(pt, 'yearly')).toBe('tours.recurrence.yearly');
    expect(formatTourRecurrence(pt, 'on-demand')).toBe('tours.recurrence.onDemand');
    expect(formatTourRecurrence(pt, 'custom')).toBe('tours.recurrence.custom');
    expect(formatTourRecurrence(pt, undefined, 'Ferienmodus', 10)).toBe(
      'tours.meta.customRecurrenceLabel'
    );
  });

  it('distinguishes closed, open and individual tour dates in selection labels', () => {
    const labels: Record<string, string> = {
      'tours.fields.firstDate': 'Gültig ab',
      'tours.fields.endDate': 'Gültig bis',
      'tours.fields.customDates': 'Individuelle Termine',
    };
    const pt = (key: string) => labels[key] ?? key;
    expect(formatTourDateRange(pt, { firstDate: '2026-04-01', endDate: '2027-04-08' })).toBe(
      '01.04.2026 – 08.04.2027'
    );
    expect(formatTourDateRange(pt, { firstDate: '2026-04-01' })).toBe('Gültig ab 01.04.2026');
    expect(formatTourDateRange(pt, { endDate: '2026-04-08' })).toBe('Gültig bis 08.04.2026');
    expect(formatTourDateRange(pt, {})).toBeUndefined();
    expect(formatTourSelectionLabel(pt, { name: 'Papier', recurrence: 'custom' })).toBe(
      'Papier (Individuelle Termine)'
    );
  });

  it('collects recurrence-specific dates, ignores invalid ranges, and applies global shifts without explicit tour ids', () => {
    expect(
      calculateTourOccurrencesForYear(
        {
          id: 'tour-biweekly',
          recurrence: 'biweekly',
          firstDate: '2026-01-15',
          endDate: '2026-02-20',
          customDates: [{ date: '2027-01-01' }],
        } as never,
        2026,
        {
          tourDateShifts: [],
          globalDateShifts: [{ originalDate: '2026-01-28', actualDate: '2026-01-30' }],
        } as never
      )
    ).toEqual(['2026-01-15', '2026-01-29', '2026-02-12']);

    expect(
      calculateTourOccurrencesForYear(
        {
          id: 'tour-fourweekly',
          recurrence: 'fourweekly',
          firstDate: '2026-01-29',
          endDate: '2026-02-28',
          customDates: [],
        } as never,
        2026,
        {
          tourDateShifts: [],
          globalDateShifts: [],
        } as never
      )
    ).toEqual(['2026-01-29', '2026-02-26']);

    expect(
      calculateTourOccurrencesForYear(
        {
          id: 'tour-yearly',
          recurrence: 'yearly',
          firstDate: '2025-06-02',
          endDate: '2027-07-01',
          customDates: [{ date: '2026-08-09' }],
        } as never,
        2026,
        {
          tourDateShifts: [
            { tourId: 'tour-yearly', originalDate: '2026-06-01', actualDate: '2026-06-03' },
          ],
          globalDateShifts: [],
        } as never
      )
    ).toEqual(['2026-06-02', '2026-08-09']);

    expect(
      calculateTourOccurrencesForYear(
        {
          id: 'tour-invalid',
          recurrence: 'weekly',
          firstDate: 'invalid',
          endDate: 'also-invalid',
          customDates: [{ date: '2026-09-09' }],
        } as never,
        2026,
        {
          tourDateShifts: [],
          globalDateShifts: [],
        } as never
      )
    ).toEqual(['2026-09-09']);
  });

  it('carries a valid prior-year tour shift into its destination year', () => {
    const entries = calculateTourOccurrenceEntriesForYear(
      {
        id: 'tour-cross-year-shift',
        recurrence: 'weekly',
        firstDate: '2026-12-31',
        endDate: '2027-01-10',
        customDates: [],
      } as never,
      2027,
      {
        tourDateShifts: [
          {
            id: 'shift-cross-year',
            tourId: 'tour-cross-year-shift',
            originalDate: '2026-12-31',
            actualDate: '2027-01-02',
            hasYear: true,
          },
        ],
        globalDateShifts: [],
        holidayRules: [],
      } as never
    );

    expect(entries).toEqual([
      {
        date: '2027-01-02',
        shifted: true,
        originalDate: '2026-12-31',
      },
      {
        date: '2027-01-07',
        shifted: false,
        originalDate: null,
      },
    ]);
  });

  it('returns no occurrences when the tour has no recurrence or no first date', () => {
    expect(
      calculateTourOccurrencesForYear(
        {
          id: 'tour-none',
          recurrence: undefined,
          firstDate: '2026-01-01',
          customDates: [],
        } as never,
        2026,
        {
          tourDateShifts: [],
          globalDateShifts: [],
        } as never
      )
    ).toEqual([]);

    expect(
      calculateTourOccurrencesForYear(
        {
          id: 'tour-no-start',
          recurrence: 'weekly',
          firstDate: undefined,
          customDates: [{ date: '2025-01-01' }],
        } as never,
        2026,
        {
          tourDateShifts: [],
          globalDateShifts: [],
        } as never
      )
    ).toEqual([]);
  });

  it('supports custom recurrence presets with day-based intervals', () => {
    expect(
      calculateTourOccurrencesForYear(
        {
          id: 'tour-preset',
          recurrence: undefined,
          customRecurrenceName: 'Ferienmodus',
          customRecurrenceIntervalDays: 10,
          firstDate: '2026-01-05',
          endDate: '2026-02-01',
          customDates: [],
        } as never,
        2026,
        {
          tourDateShifts: [],
          globalDateShifts: [],
        } as never
      )
    ).toEqual(['2026-01-05', '2026-01-15', '2026-01-25']);
  });

  it('ignores unsupported recurrence strategies, undefined custom date arrays, and unrelated global shifts', () => {
    expect(
      calculateTourOccurrencesForYear(
        {
          id: 'tour-on-demand',
          recurrence: 'on-demand',
          firstDate: '2026-01-01',
          endDate: '2026-01-31',
          customDates: undefined,
        } as never,
        2026,
        {
          tourDateShifts: undefined,
          globalDateShifts: [
            { originalDate: '2026-01-01', actualDate: '2026-01-02', tourIds: ['other-tour'] },
          ],
        } as never
      )
    ).toEqual([]);
  });

  it('applies global shifts that explicitly target the active tour id', () => {
    expect(
      calculateTourOccurrencesForYear(
        {
          id: 'tour-targeted-shift',
          recurrence: 'weekly',
          firstDate: '2026-01-07',
          endDate: '2026-01-07',
          customDates: [],
        } as never,
        2026,
        {
          tourDateShifts: [],
          globalDateShifts: [
            {
              originalDate: '2026-01-06',
              actualDate: '2026-01-08',
              tourIds: ['tour-targeted-shift'],
            },
          ],
        } as never
      )
    ).toEqual(['2026-01-07']);
  });

  it('falls back to an empty global shift list when the scheduling overview omits it', () => {
    expect(
      calculateTourOccurrencesForYear(
        {
          id: 'tour-no-global-shifts',
          recurrence: 'weekly',
          firstDate: '2026-01-07',
          endDate: '2026-01-07',
          customDates: [],
        } as never,
        2026,
        {
          tourDateShifts: [],
          globalDateShifts: undefined,
        } as never
      )
    ).toEqual(['2026-01-07']);
  });

  it('applies full-week holiday postponements to affected tour dates in the same week', () => {
    expect(
      calculateTourOccurrencesForYear(
        {
          id: 'tour-holiday-rule',
          recurrence: 'weekly',
          firstDate: '2026-01-01',
          endDate: '2026-01-01',
          customDates: [{ date: '2026-01-01' }, { date: '2026-01-02' }],
        } as never,
        2026,
        {
          tourDateShifts: [],
          globalDateShifts: [],
          holidayRules: [
            {
              holidayDate: '2025-12-31T23:00:00.000Z',
              holidayName: 'Neujahrstag',
              scope: 'full-week',
              strategy: 'postpone',
            },
          ],
        } as never
      )
    ).toEqual(['2026-01-02', '2026-01-03']);
  });

  it('advances only the holiday pickup for a holiday-only advance rule', () => {
    expect(
      calculateTourOccurrencesForYear(
        {
          id: 'tour-holiday-advance',
          recurrence: 'weekly',
          firstDate: '2026-05-12',
          endDate: '2026-05-12',
          customDates: [{ date: '2026-05-14' }],
        } as never,
        2026,
        {
          tourDateShifts: [],
          globalDateShifts: [],
          holidayRules: [
            {
              holidayDate: '2026-05-14',
              holidayName: 'Christi Himmelfahrt',
              scope: 'holiday-only',
              strategy: 'advance',
            },
          ],
        } as never
      )
    ).toEqual(['2026-05-12', '2026-05-13']);
  });

  it('marks shifted tour occurrences explicitly for calendar rendering', () => {
    expect(
      calculateTourOccurrenceEntriesForYear(
        {
          id: 'tour-shifted-entries',
          recurrence: 'weekly',
          firstDate: '2026-01-01',
          endDate: '2026-01-01',
          customDates: [{ date: '2026-01-01' }, { date: '2026-01-08' }],
        } as never,
        2026,
        {
          tourDateShifts: [],
          globalDateShifts: [],
          holidayRules: [
            {
              holidayDate: '2025-12-31T23:00:00.000Z',
              holidayName: 'Neujahrstag',
              scope: 'full-week',
              strategy: 'postpone',
            },
          ],
        } as never
      )
    ).toEqual([
      { date: '2026-01-02', shifted: true, originalDate: '2026-01-01' },
      { date: '2026-01-08', shifted: false, originalDate: null },
    ]);
  });

  it('counts holiday-driven shifts for a tour across the affected holiday years', () => {
    expect(
      resolveTourShiftDetails(
        {
          id: 'tour-holiday-count',
          recurrence: 'weekly',
          firstDate: '2026-01-01',
          endDate: '2026-01-01',
          customDates: [{ date: '2026-01-01' }, { date: '2026-01-02' }, { date: '2027-01-01' }],
        } as never,
        {
          tourDateShifts: [],
          globalDateShifts: [],
          holidayRules: [
            {
              holidayDate: '2025-12-31T23:00:00.000Z',
              holidayName: 'Neujahrstag',
              scope: 'full-week',
              strategy: 'postpone',
            },
          ],
        } as never
      ).filter((detail) => detail.source === 'holiday')
    ).toHaveLength(2);
  });

  it('resolves tour, global, and calculated holiday shifts into one detail list', () => {
    expect(
      resolveTourShiftDetails(
        {
          id: 'tour-shift-details',
          recurrence: 'weekly',
          firstDate: '2026-01-08',
          endDate: '2026-01-08',
          customDates: [{ date: '2026-01-08' }, { date: '2026-01-15' }, { date: '2026-01-22' }],
        } as never,
        {
          tourDateShifts: [
            {
              id: 'tour-shift-1',
              tourId: 'tour-shift-details',
              originalDate: '2026-01-08',
              actualDate: '2026-01-09',
              reasonType: 'weather',
              reasonKey: 'snow',
              description: 'Schneefall',
            },
          ],
          globalDateShifts: [
            {
              id: 'global-shift-1',
              originalDate: '2026-01-15',
              actualDate: '2026-01-16',
              tourIds: [],
              description: 'Betriebsversammlung',
            },
          ],
          holidayRules: [
            {
              id: 'holiday-1',
              holidayDate: '2026-01-22',
              holidayName: 'Beispieltag',
              scope: 'holiday-only',
              strategy: 'postpone',
            },
          ],
        } as never
      )
    ).toEqual([
      {
        id: 'tour-shift-1',
        source: 'tour',
        originalDate: '2026-01-08',
        actualDate: '2026-01-09',
        reasonType: 'weather',
        reasonKey: 'snow',
        description: 'Schneefall',
      },
      {
        id: 'global-shift-1',
        source: 'global',
        originalDate: '2026-01-15',
        actualDate: '2026-01-16',
        reasonType: undefined,
        reasonKey: undefined,
        description: 'Betriebsversammlung',
      },
      {
        id: 'holiday:2026-01-22:2026-01-23',
        source: 'holiday',
        originalDate: '2026-01-22',
        actualDate: '2026-01-23',
        holidayNames: ['Beispieltag'],
      },
    ]);
  });

  it('uses a year-specific tour shift instead of the annual base rule', () => {
    const tour = {
      id: 'tour-override',
      recurrence: 'yearly',
      firstDate: '2026-05-01',
      endDate: '2027-05-01',
      customDates: [],
    } as never;
    const scheduling = {
      tourDateShifts: [
        {
          id: 'annual',
          tourId: 'tour-override',
          originalDate: '2024-05-01',
          actualDate: '2024-05-02',
          hasYear: false,
        },
        {
          id: 'specific',
          tourId: 'tour-override',
          originalDate: '2026-05-01',
          actualDate: '2026-05-04',
          hasYear: true,
        },
      ],
      globalDateShifts: [],
      holidayRules: [],
    } as never;

    expect(calculateTourOccurrencesForYear(tour, 2026, scheduling)).toEqual(['2026-05-04']);
    expect(calculateTourOccurrencesForYear(tour, 2027, scheduling)).toEqual(['2027-05-02']);
  });
});

describe('annual calendar calculation evidence', () => {
  const scheduling = { tourDateShifts: [], globalDateShifts: [], holidayRules: [] };
  const calculate = (
    tour: Record<string, unknown>,
    data: Record<string, unknown> = scheduling,
    year = 2026
  ) =>
    calculateTourCalendarForYear(
      { id: 'tour-1', recurrence: 'custom', ...tour } as never,
      year,
      data as never
    );

  it('distinguishes missing recurring data from valid empty individual and on-demand tours', () => {
    expect(calculate({ recurrence: 'weekly' }).issues).toEqual(['missingStartDate']);
    expect(calculate({ recurrence: 'custom' }).issues).toEqual([]);
    expect(
      calculate({ recurrence: undefined, customDates: [{ date: '2026-03-01' }] }).issues
    ).toEqual([]);
    expect(calculate({ recurrence: 'on-demand' }).issues).toEqual([]);
    expect(calculate({ customRecurrenceId: 'missing-preset' }).issues).toContain(
      'unresolvedRecurrence'
    );
    expect(
      calculate({ customRecurrenceIntervalDays: 10, firstDate: '2026-12-31' }).entries
    ).toHaveLength(1);
  });

  it('keeps valid partial entries and rejects invalid Gregorian dates without normalizing them', () => {
    const result = calculate({
      recurrence: 'weekly',
      firstDate: '2026-02-31',
      customDates: [{ date: '2026-06-03' }, { date: '2026-13-01' }],
    });
    expect(result.issues).toEqual(['invalidDates']);
    expect(result.entries.map((entry) => entry.date)).toEqual(['2026-06-03']);
    expect(
      calculate({ recurrence: 'weekly', firstDate: '2026-07-01', endDate: '2026-06-01' }).issues
    ).toContain('invalidDates');
  });

  it('does not flag draft, empty, irrelevant or fully configured holiday rules as incomplete', () => {
    const tour = {
      recurrence: 'weekly',
      firstDate: '2026-01-05',
      endDate: '2026-01-05',
      customDates: [],
    };
    for (const holidayRules of [
      [],
      [{ holidayDate: '2026-01-06', configurationStatus: 'draft' }],
      [{ holidayDate: '2027-01-05' }],
      [
        {
          holidayDate: '2026-01-05',
          scope: 'holiday-only',
          strategy: 'postpone',
          configurationStatus: 'draft',
        },
      ],
    ]) {
      expect(calculate(tour, { ...scheduling, holidayRules }).issues).toEqual([]);
    }
    const result = calculate(tour, {
      ...scheduling,
      holidayRules: [{ holidayDate: '2026-01-05' }],
    });
    expect(result.issues).toEqual(['incompleteHolidayRule']);
    expect(result.entries.map((entry) => entry.date)).toEqual(['2026-01-05']);
    expect(
      calculate(tour, {
        ...scheduling,
        holidayRules: [{ holidayDate: '2026-01-06', scope: 'full-week' }],
      }).issues
    ).toContain('incompleteHolidayRule');
  });

  it('uses actual shifted entries before marking months outside validity', () => {
    const tour = {
      recurrence: 'weekly',
      firstDate: '2026-12-31',
      endDate: '2026-12-31',
      customDates: [{ date: '2027-03-02' }],
    };
    const result = calculate(
      tour,
      {
        ...scheduling,
        tourDateShifts: [
          { tourId: 'tour-1', originalDate: '2026-12-31', actualDate: '2027-01-02' },
        ],
      },
      2027
    );
    expect(result.entries.map((entry) => entry.date)).toEqual(['2027-01-02', '2027-03-02']);
    expect(result.outsideValidityMonths.slice(0, 4)).toEqual([false, true, false, true]);
    expect(calculate({ customDates: [] }).outsideValidityMonths).toEqual(Array(12).fill(false));
  });
});

describe('individual tour shift exemption', () => {
  it.each(['custom', 'on-demand', null] as const)(
    'keeps %s dates and tour shifts without global or holiday effects',
    (recurrence) => {
      const tour = {
        id: 'tour-1',
        recurrence,
        customDates: [{ date: '2026-04-08' }, { date: '2025-12-31' }],
      };
      const scheduling = {
        globalDateShifts: [
          {
            id: 'global',
            originalDate: '2026-04-08',
            actualDate: '2026-04-09',
            tourIds: ['tour-1'],
          },
        ],
        holidayRules: [
          {
            holidayDate: '2026-04-06',
            holidayName: 'Ostern',
            scope: 'full-week',
            strategy: 'postpone',
          },
          {
            holidayDate: '2026-01-01',
            holidayName: 'Neujahr',
            scope: 'full-week',
            strategy: 'postpone',
          },
        ],
        tourDateShifts: [],
      };
      const original = structuredClone({ tour, scheduling });
      expect(calculateTourCalendarForYear(tour as never, 2026, scheduling as never)).toMatchObject({
        entries: [{ date: '2026-04-08', shifted: false, originalDate: null }],
        issues: [],
      });
      expect(resolveTourShiftDetails(tour as never, scheduling as never)).toEqual([]);
      const withTourShifts = {
        ...scheduling,
        tourDateShifts: [
          { tourId: 'tour-1', originalDate: '2026-04-08', actualDate: '2026-04-07', hasYear: true },
          { tourId: 'tour-1', originalDate: '2025-12-31', actualDate: '2026-01-02', hasYear: true },
        ],
      };
      expect(calculateTourOccurrencesForYear(tour as never, 2026, withTourShifts as never)).toEqual(
        ['2026-01-02', '2026-04-07']
      );
      expect({ tour, scheduling }).toEqual(original);
    }
  );
});
