import { describe, expect, it } from 'vitest';

import type { WasteHolidayRuleRecord } from '@sva/waste-management-contracts';
import { calculatePublicWasteCalendarEntries } from './public-waste-calendar-occurrences.js';

describe('public waste calendar occurrences', () => {
  it('derives location entries from linked recurring tours, custom dates, and date shifts', () => {
    const entries = calculatePublicWasteCalendarEntries({
      referenceDate: '2026-05-18',
      selection: {
        cityId: 'c-1',
        streetId: 's-1',
        houseNumberId: 'h-1',
      },
      linkedTours: [
        {
          linkId: 'link-1',
          locationId: 'loc-1',
          tour: {
            id: 'tour-bio',
            name: 'Biotour',
            description: 'Regelabfuhr fuer die Innenstadt.',
            recurrence: 'biweekly',
            firstDate: '2026-05-20',
            endDate: '2026-06-30',
            customDates: [{ date: '2026-06-05', description: 'Zusatzleerung' }],
            fractions: [{ id: 'bio', label: 'Biotonne', color: '#00AA00' }],
          },
        },
        {
          linkId: 'link-2',
          locationId: 'loc-1',
          tour: {
            id: 'tour-paper',
            name: 'Papiertour',
            description: 'Blaue Tonne fuer Papier und Kartonagen.',
            recurrence: 'weekly',
            firstDate: '2026-05-21',
            endDate: '2026-05-28',
            customDates: [],
            fractions: [{ id: 'paper', label: 'Papier', color: '#0000FF' }],
          },
        },
        {
          linkId: 'link-3',
          locationId: 'loc-1',
          tour: {
            id: 'tour-custom-preset',
            name: 'Ferientour',
            description: 'Abweichender Ferienrhythmus.',
            recurrence: null,
            customRecurrenceIntervalDays: 10,
            firstDate: '2026-05-19',
            endDate: '2026-06-10',
            customDates: [],
            fractions: [{ id: 'rest', label: 'Restmüll', color: '#444444' }],
          },
        },
      ],
      tourDateShifts: [
        {
          id: 'shift-tour-1',
          tourId: 'tour-bio',
          originalDate: '2026-06-03',
          actualDate: '2026-06-04',
          hasYear: true,
          description: 'Verschoben wegen Feiertag',
        },
      ],
      globalDateShifts: [
        {
          id: 'shift-global-1',
          originalDate: '2026-05-21',
          actualDate: '2026-05-22',
          description: 'Straßenfest',
          tourIds: ['tour-paper'],
        },
      ],
    });

    expect(entries).toEqual([
      {
        id: 'tour-custom-preset:2026-05-19:rest',
        date: '2026-05-19',
        fractionId: 'rest',
        fractionLabel: 'Restmüll',
        fractionColor: '#444444',
        tourName: 'Ferientour',
        tourDescription: 'Abweichender Ferienrhythmus.',
        note: null,
      },
      {
        id: 'tour-bio:2026-05-20:bio',
        date: '2026-05-20',
        fractionId: 'bio',
        fractionLabel: 'Biotonne',
        fractionColor: '#00AA00',
        tourName: 'Biotour',
        tourDescription: 'Regelabfuhr fuer die Innenstadt.',
        note: null,
      },
      {
        id: 'tour-paper:2026-05-22:paper',
        date: '2026-05-22',
        fractionId: 'paper',
        fractionLabel: 'Papier',
        fractionColor: '#0000FF',
        tourName: 'Papiertour',
        tourDescription: 'Blaue Tonne fuer Papier und Kartonagen.',
        note: 'Straßenfest',
        isShifted: true,
      },
      {
        id: 'tour-paper:2026-05-28:paper',
        date: '2026-05-28',
        fractionId: 'paper',
        fractionLabel: 'Papier',
        fractionColor: '#0000FF',
        tourName: 'Papiertour',
        tourDescription: 'Blaue Tonne fuer Papier und Kartonagen.',
        note: null,
      },
      {
        id: 'tour-custom-preset:2026-05-29:rest',
        date: '2026-05-29',
        fractionId: 'rest',
        fractionLabel: 'Restmüll',
        fractionColor: '#444444',
        tourName: 'Ferientour',
        tourDescription: 'Abweichender Ferienrhythmus.',
        note: null,
      },
      {
        id: 'tour-bio:2026-06-04:bio',
        date: '2026-06-04',
        fractionId: 'bio',
        fractionLabel: 'Biotonne',
        fractionColor: '#00AA00',
        tourName: 'Biotour',
        tourDescription: 'Regelabfuhr fuer die Innenstadt.',
        note: 'Verschoben wegen Feiertag',
        isShifted: true,
      },
      {
        id: 'tour-bio:2026-06-05:bio',
        date: '2026-06-05',
        fractionId: 'bio',
        fractionLabel: 'Biotonne',
        fractionColor: '#00AA00',
        tourName: 'Biotour',
        tourDescription: 'Regelabfuhr fuer die Innenstadt.',
        note: 'Zusatzleerung',
      },
      {
        id: 'tour-custom-preset:2026-06-08:rest',
        date: '2026-06-08',
        fractionId: 'rest',
        fractionLabel: 'Restmüll',
        fractionColor: '#444444',
        tourName: 'Ferientour',
        tourDescription: 'Abweichender Ferienrhythmus.',
        note: null,
      },
      {
        id: 'tour-bio:2026-06-17:bio',
        date: '2026-06-17',
        fractionId: 'bio',
        fractionLabel: 'Biotonne',
        fractionColor: '#00AA00',
        tourName: 'Biotour',
        tourDescription: 'Regelabfuhr fuer die Innenstadt.',
        note: null,
      },
    ]);
  });

  it('keeps occurrences whose original date is outside the requested window when a shift moves them into it', () => {
    const entries = calculatePublicWasteCalendarEntries({
      referenceDate: '2026-01-01',
      selection: {
        cityId: 'c-1',
        streetId: 's-1',
      },
      linkedTours: [
        {
          linkId: 'link-1',
          locationId: 'loc-1',
          tour: {
            id: 'tour-rest',
            name: 'Restmüll',
            recurrence: 'weekly',
            firstDate: '2025-12-31',
            endDate: '2025-12-31',
            fractions: [{ id: 'rest', label: 'Restmüll', color: '#444444' }],
          },
        },
      ],
      tourDateShifts: [
        {
          id: 'shift-tour-1',
          tourId: 'tour-rest',
          originalDate: '2025-12-31',
          actualDate: '2026-01-02',
          hasYear: true,
          description: 'Verschoben nach Neujahr',
        },
      ],
      globalDateShifts: [],
    });

    expect(entries).toEqual([
      {
        id: 'tour-rest:2026-01-02:rest',
        date: '2026-01-02',
        fractionId: 'rest',
        fractionLabel: 'Restmüll',
        fractionColor: '#444444',
        tourName: 'Restmüll',
        note: 'Verschoben nach Neujahr',
        isShifted: true,
      },
    ]);
  });

  it('includes past occurrences back to the start of the previous year', () => {
    const entries = calculatePublicWasteCalendarEntries({
      referenceDate: '2026-12-31',
      selection: {
        cityId: 'c-1',
        streetId: 's-1',
      },
      linkedTours: [
        {
          linkId: 'link-1',
          locationId: 'loc-1',
          tour: {
            id: 'tour-paper',
            name: 'Papiertour',
            recurrence: null,
            customDates: [{ date: '2025-01-08' }],
            fractions: [{ id: 'paper', label: 'Papier', color: '#0000FF' }],
          },
        },
      ],
      tourDateShifts: [],
      globalDateShifts: [],
    });

    expect(entries).toEqual([
      {
        id: 'tour-paper:2025-01-08:paper',
        date: '2025-01-08',
        fractionId: 'paper',
        fractionLabel: 'Papier',
        fractionColor: '#0000FF',
        tourName: 'Papiertour',
        note: null,
      },
    ]);
  });

  it('applies configured holiday postponements to public calendar entries', () => {
    const entries = calculatePublicWasteCalendarEntries({
      referenceDate: '2026-01-01',
      selection: {
        cityId: 'c-1',
        streetId: 's-1',
      },
      linkedTours: [
        {
          linkId: 'link-1',
          locationId: 'loc-1',
          tour: {
            id: 'tour-rest',
            name: 'Restmüll',
            recurrence: 'weekly',
            firstDate: '2026-01-01',
            endDate: '2026-01-08',
            fractions: [{ id: 'rest', label: 'Restmüll', color: '#444444' }],
          },
        },
      ],
      tourDateShifts: [],
      globalDateShifts: [],
      holidayRules: [
        {
          id: 'holiday-1',
          holidayDate: '2026-01-01',
          holidayName: 'Neujahr',
          year: 2026,
          stateCode: 'BB',
          sourceStatus: 'confirmed',
          configurationStatus: 'configured',
          conflictStatus: 'none',
          scope: 'holiday-only',
          strategy: 'postpone',
          createdAt: '2025-01-01T00:00:00.000Z',
          updatedAt: '2025-01-01T00:00:00.000Z',
        },
      ],
    });

    expect(entries).toEqual([
      {
        id: 'tour-rest:2026-01-02:rest',
        date: '2026-01-02',
        fractionId: 'rest',
        fractionLabel: 'Restmüll',
        fractionColor: '#444444',
        tourName: 'Restmüll',
        note: null,
        isShifted: true,
      },
      {
        id: 'tour-rest:2026-01-08:rest',
        date: '2026-01-08',
        fractionId: 'rest',
        fractionLabel: 'Restmüll',
        fractionColor: '#444444',
        tourName: 'Restmüll',
        note: null,
      },
    ]);
  });

  it('prefers a year-specific tour shift over an annual base rule', () => {
    const entries = calculatePublicWasteCalendarEntries({
      referenceDate: '2026-05-01',
      selection: { cityId: 'city-1', streetId: 'street-1' },
      linkedTours: [
        {
          linkId: 'link-1',
          locationId: 'location-1',
          tour: {
            id: 'tour-1',
            name: 'Bio',
            recurrence: 'yearly',
            firstDate: '2025-05-01',
            endDate: '2027-05-01',
            fractions: [{ id: 'bio', label: 'Bio' }],
          },
        },
      ],
      tourDateShifts: [
        {
          id: 'annual',
          tourId: 'tour-1',
          originalDate: '2024-05-01',
          actualDate: '2024-05-02',
          hasYear: false,
        },
        {
          id: 'specific',
          tourId: 'tour-1',
          originalDate: '2026-05-01',
          actualDate: '2026-05-04',
          hasYear: true,
        },
      ],
      globalDateShifts: [],
    });

    expect(entries.map((entry) => entry.date)).toContain('2026-05-04');
    expect(entries.map((entry) => entry.date)).toContain('2025-05-02');
    expect(entries.map((entry) => entry.date)).not.toContain('2026-05-02');
  });
});

describe('public waste calendar holiday rules', () => {
  const holidayRule = (
    id: string,
    holidayDate: string,
    scope?: WasteHolidayRuleRecord['scope'],
    strategy?: WasteHolidayRuleRecord['strategy']
  ): WasteHolidayRuleRecord => ({
    id,
    holidayDate,
    holidayName: id,
    year: 2026,
    stateCode: 'BB',
    sourceStatus: 'confirmed',
    configurationStatus: scope && strategy ? 'configured' : 'draft',
    conflictStatus: 'none',
    ...(scope ? { scope } : {}),
    ...(strategy ? { strategy } : {}),
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  });

  const weeklyTour = (id: string, firstDate: string, endDate: string) => ({
    linkId: `link-${id}`,
    locationId: 'location-1',
    tour: {
      id,
      name: id,
      recurrence: 'weekly' as const,
      firstDate,
      endDate,
      fractions: [{ id: 'rest', label: 'Rest' }],
    },
  });

  const calculate = (
    input: Partial<Parameters<typeof calculatePublicWasteCalendarEntries>[0]> &
      Pick<Parameters<typeof calculatePublicWasteCalendarEntries>[0], 'linkedTours'>
  ) =>
    calculatePublicWasteCalendarEntries({
      referenceDate: '2026-05-01',
      selection: { cityId: 'city-1', streetId: 'street-1' },
      tourDateShifts: [],
      globalDateShifts: [],
      ...input,
    })
      .map((entry) => `${entry.tourName}:${entry.date}${entry.isShifted ? '*' : ''}`)
      .sort();

  // Wednesday 13 May is moved into the rest of the holiday's week (Friday 15 May).
  it.each([
    {
      kind: 'global',
      globalDateShifts: [{ id: 'shift-1', originalDate: '2026-05-13', actualDate: '2026-05-15' }],
    },
    {
      kind: 'tour',
      tourDateShifts: [
        {
          id: 'shift-1',
          tourId: 'rest',
          originalDate: '2026-05-13',
          actualDate: '2026-05-15',
          hasYear: true,
        },
      ],
    },
  ])('applies holiday rules after a manual $kind shift', ({ globalDateShifts, tourDateShifts }) => {
    expect(
      calculate({
        linkedTours: [weeklyTour('rest', '2026-05-06', '2026-05-20')],
        holidayRules: [holidayRule('ascension', '2026-05-14', 'full-week', 'postpone')],
        globalDateShifts: globalDateShifts ?? [],
        tourDateShifts: tourDateShifts ?? [],
      })
    ).toEqual(['rest:2026-05-06', 'rest:2026-05-16*', 'rest:2026-05-20']);
  });

  it('ignores holiday rules without scope, strategy or a valid date', () => {
    expect(
      calculate({
        linkedTours: [weeklyTour('rest', '2026-05-14', '2026-05-21')],
        holidayRules: [
          holidayRule('no-scope', '2026-05-14', undefined, 'postpone'),
          holidayRule('no-strategy', '2026-05-14', 'full-week'),
          holidayRule('no-date', 'not-a-date', 'full-week', 'postpone'),
        ],
      })
    ).toEqual(['rest:2026-05-14', 'rest:2026-05-21']);
  });

  it('applies holiday rules in their stored order', () => {
    // The first rule moves Wednesday onto the second rule's holiday.
    expect(
      calculate({
        linkedTours: [weeklyTour('rest', '2026-05-13', '2026-05-13')],
        holidayRules: [
          holidayRule('first', '2026-05-13', 'holiday-only', 'postpone'),
          holidayRule('second', '2026-05-14', 'holiday-only', 'postpone'),
        ],
      })
    ).toEqual(['rest:2026-05-15*']);
  });

  it('advances only the holiday pickup for a holiday-only advance rule', () => {
    expect(
      calculate({
        linkedTours: [
          weeklyTour('thursday', '2026-05-14', '2026-05-14'),
          weeklyTour('wednesday', '2026-05-13', '2026-05-13'),
        ],
        holidayRules: [holidayRule('ascension', '2026-05-14', 'holiday-only', 'advance')],
      })
    ).toEqual(['thursday:2026-05-13*', 'wednesday:2026-05-13']);
  });
});

describe('individual tour shift exemption', () => {
  it.each(['custom', 'on-demand', null] as const)(
    'keeps %s dates fixed but permits a tour-specific shift',
    (recurrence) => {
      const input: Parameters<typeof calculatePublicWasteCalendarEntries>[0] = {
        referenceDate: '2026-04-01',
        selection: { cityId: 'city', streetId: 'street' },
        linkedTours: [
          {
            linkId: 'link',
            locationId: 'location',
            tour: {
              id: 'tour',
              name: 'Schadstoffmobil',
              recurrence,
              customDates: [{ date: '2026-04-08', description: '09–10 Uhr' }],
              fractions: [{ id: 'sm', label: 'SM' }],
            },
          },
        ],
        tourDateShifts: [],
        globalDateShifts: [
          { id: 'global', originalDate: '2026-04-08', actualDate: '2026-04-09', tourIds: ['tour'] },
        ],
        holidayRules: [
          {
            id: 'holiday',
            holidayDate: '2026-04-06',
            holidayName: 'Ostermontag',
            year: 2026,
            stateCode: 'BB',
            sourceStatus: 'confirmed',
            configurationStatus: 'configured',
            conflictStatus: 'none',
            scope: 'full-week',
            strategy: 'postpone',
            createdAt: '',
            updatedAt: '',
          },
        ],
      };
      const original = structuredClone(input);
      expect(calculatePublicWasteCalendarEntries(input)).toEqual([
        expect.objectContaining({ date: '2026-04-08', fractionId: 'sm', note: '09–10 Uhr' }),
      ]);
      expect(
        calculatePublicWasteCalendarEntries({
          ...input,
          tourDateShifts: [
            {
              id: 'shift',
              tourId: 'tour',
              originalDate: '2026-04-08',
              actualDate: '2026-04-07',
              hasYear: true,
            },
          ],
        })
      ).toEqual([
        expect.objectContaining({ date: '2026-04-07', isShifted: true, note: '09–10 Uhr' }),
      ]);
      expect(input).toEqual(original);
    }
  );
});
