import { describe, expect, it } from 'vitest';
import type {
  WasteTourDateShiftFollowUpMode,
  WasteTourRecord,
} from '@sva/waste-management-contracts';

import {
  buildMaterializedLocationTourPickupDates,
  buildStudioRowsFromMaterialization,
} from './waste-management-mainserver-sync.materialization.js';

const buildTour = (override: Partial<WasteTourRecord> = {}): WasteTourRecord =>
  ({
    id: 'tour-1',
    name: 'Testtour',
    wasteFractionIds: ['fraction-1'],
    recurrence: 'on-demand',
    status: 'published',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...override,
  }) as unknown as WasteTourRecord;

describe('waste-management-mainserver-sync.materialization', () => {
  it('cancels the original recurrence, imported date and assignment before shifts are applied', () => {
    const timestamps = { createdAt: '', updatedAt: '' };
    const originalDate = '2026-05-12';
    const replacementDate = '2026-05-13';
    const shift = { id: 'move', tourId: 'tour-1', originalDate, actualDate: replacementDate, hasYear: true, ...timestamps };
    const input: Parameters<typeof buildMaterializedLocationTourPickupDates>[0] = {
      tours: [
        buildTour({ recurrence: 'weekly', firstDate: originalDate, endDate: '2026-05-19' }),
        buildTour({ id: 'tour-2', recurrence: 'weekly', firstDate: replacementDate, endDate: replacementDate }),
      ],
      links: [
        { id: 'link', tourId: 'tour-1', locationId: 'linked', ...timestamps },
        { id: 'other-link', tourId: 'tour-2', locationId: 'linked', ...timestamps },
      ],
      locationTourPickupDates: [{ id: 'import', tourId: 'tour-1', locationId: 'linked', pickupDate: originalDate, note: null, ...timestamps }],
      tourAssignments: [{ id: 'assignment', tourId: 'tour-1', locationIds: ['assigned'], pickupDate: originalDate, note: null, ...timestamps }],
      tourDateShifts: [shift, { ...shift, id: 'cancel', actualDate: null }],
      globalDateShifts: [],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    };
    expect(buildMaterializedLocationTourPickupDates(input).map(({ tourId, pickupDate }) =>
      `${tourId}:${pickupDate}`).sort()).toEqual(['tour-1:2026-05-19', 'tour-2:2026-05-13']);
    expect(buildMaterializedLocationTourPickupDates({ ...input, tourDateShifts: [shift] }))
      .toContainEqual(expect.objectContaining({ tourId: 'tour-1', locationId: 'assigned', pickupDate: replacementDate }));
  });

  it.each([
    ['on-demand', undefined, false],
    ['custom', undefined, false],
    [null, undefined, false],
    ['weekly', undefined, true],
    [null, 10, true],
  ] as const)(
    'applies global rules according to the schedule of %s tours with interval %s',
    (recurrence, customRecurrenceIntervalDays, applyGlobalRules) => {
      const timestamps = { createdAt: '', updatedAt: '' };
      const input: Parameters<typeof buildMaterializedLocationTourPickupDates>[0] = {
        tours: [
          buildTour({
            recurrence,
            customRecurrenceIntervalDays,
            customDates: [{ date: '2026-04-08' }],
          }),
        ],
        links: [{ id: 'link', tourId: 'tour-1', locationId: 'linked', ...timestamps }],
        locationTourPickupDates: [
          {
            id: 'import',
            tourId: 'tour-1',
            locationId: 'linked',
            pickupDate: '2026-04-09',
            note: 'Import',
            ...timestamps,
          },
        ],
        tourAssignments: [
          {
            id: 'assignment',
            tourId: 'tour-1',
            locationIds: ['assigned'],
            pickupDate: '2026-04-08',
            note: '09–10 Uhr',
            ...timestamps,
          },
        ],
        tourDateShifts: [],
        globalDateShifts: [
          {
            id: 'global',
            originalDate: '2026-04-08',
            actualDate: '2026-04-09',
            hasYear: true,
            tourIds: ['tour-1'],
            ...timestamps,
          },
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
            ...timestamps,
          },
        ],
        currentYear: 2026,
        nextYear: 2027,
      };
      const original = structuredClone(input);
      expect(
        buildMaterializedLocationTourPickupDates(input).map(({ locationId, pickupDate, note }) => ({
          locationId,
          pickupDate,
          note,
        }))
      ).toEqual([
        {
          locationId: 'assigned',
          pickupDate: applyGlobalRules ? '2026-04-09' : '2026-04-08',
          note: '09–10 Uhr',
        },
        {
          locationId: 'linked',
          pickupDate: applyGlobalRules ? '2026-04-09' : '2026-04-08',
          note: null,
        },
        {
          locationId: 'linked',
          pickupDate: applyGlobalRules ? '2026-04-10' : '2026-04-09',
          note: 'Import',
        },
      ]);
      expect(input).toEqual(original);
    }
  );

  describe('city-wide pickup inheritance', () => {
    const buildInput = (): Parameters<typeof buildStudioRowsFromMaterialization>[0] => {
      const timestamps = { createdAt: '', updatedAt: '' };
      return {
        pickupDates: buildMaterializedLocationTourPickupDates({
          tours: [buildTour()],
          links: [],
          locationTourPickupDates: [],
          tourAssignments: [
            {
              id: 'morning',
              tourId: 'tour-1',
              pickupDate: '2026-06-10',
              note: '09–11 Uhr, Rathaus',
              locationIds: ['city-wide'],
              ...timestamps,
            },
            {
              id: 'afternoon',
              tourId: 'tour-1',
              pickupDate: '2026-06-10',
              note: '14–16 Uhr, Bahnhof',
              locationIds: ['city-wide'],
              ...timestamps,
            },
          ],
          tourDateShifts: [],
          globalDateShifts: [],
          holidayRules: [],
          currentYear: 2026,
          nextYear: 2027,
        }),
        tours: [buildTour({ description: '<p>Schadstoffmobil</p>' })],
        fractions: [
          {
            id: 'fraction-1',
            name: 'Schadstoffmobil',
            pdfShortLabel: 'SM',
            color: '#111',
            active: true,
            reminderConfig: {
              reminderCount: 'none',
              channels: { push: false, email: false, calendar: false },
            },
            ...timestamps,
          },
        ],
        cities: [
          {
            id: 'city-1',
            name: 'Musterhausen',
            postalCode: '12345',
            regionId: 'region-1',
            ...timestamps,
          },
          { id: 'city-2', name: 'Nachbarort', ...timestamps },
        ],
        streets: [
          { id: 'street-1', cityId: 'city-1', name: 'Hauptstraße', ...timestamps },
          { id: 'street-2', cityId: 'city-1', name: 'Bahnhofstraße', ...timestamps },
          { id: 'street-other', cityId: 'city-2', name: 'Fremde Straße', ...timestamps },
          { id: 'street-inactive', cityId: 'city-1', name: 'Inaktive Straße', ...timestamps },
        ],
        houseNumbers: [{ id: 'house-1', streetId: 'street-1', number: '5', ...timestamps }],
        locations: [
          { id: 'city-wide', cityId: 'city-1', active: true, ...timestamps },
          {
            id: 'street-location',
            cityId: 'city-1',
            streetId: 'street-1',
            active: true,
            ...timestamps,
          },
          {
            id: 'house-location',
            cityId: 'city-1',
            streetId: 'street-1',
            houseNumberId: 'house-1',
            active: true,
            ...timestamps,
          },
          {
            id: 'second-street',
            cityId: 'city-1',
            streetId: 'street-2',
            active: true,
            ...timestamps,
          },
          {
            id: 'inactive',
            cityId: 'city-1',
            streetId: 'street-inactive',
            active: false,
            ...timestamps,
          },
          {
            id: 'other-city',
            cityId: 'city-2',
            streetId: 'street-other',
            active: true,
            ...timestamps,
          },
          {
            id: 'invalid-street',
            cityId: 'city-1',
            streetId: 'street-other',
            active: true,
            ...timestamps,
          },
        ],
      };
    };

    it('transfers every city assignment to active street and house-number addresses with all stop notes', () => {
      const input = buildInput();
      const rows = buildStudioRowsFromMaterialization(input);
      expect(rows).toHaveLength(3);
      for (const street of ['Hauptstraße', 'Hauptstraße 5', 'Bahnhofstraße']) {
        expect(rows.filter((row) => row.street === street)).toEqual([
          expect.objectContaining({
            pickupDate: '2026-06-10',
            wasteType: 'SM',
            city: 'Musterhausen',
            zip: '12345',
            note: 'Schadstoffmobil\n09–11 Uhr, Rathaus\n14–16 Uhr, Bahnhof',
          }),
        ]);
      }
      expect(input.pickupDates.every((pickup) => pickup.locationId === 'city-wide')).toBe(true);
    });

    it('deduplicates direct and inherited appointments and duplicate target addresses', () => {
      const input = buildInput();
      const rows = buildStudioRowsFromMaterialization({
        ...input,
        pickupDates: [
          ...input.pickupDates,
          { ...input.pickupDates[0]!, id: 'direct', locationId: 'street-location' },
        ],
        locations: [...input.locations, { ...input.locations[1]!, id: 'duplicate-street' }],
      });
      expect(rows).toHaveLength(3);
      expect(new Set(rows.map((row) => row.key)).size).toBe(3);
      expect(rows).toEqual(buildStudioRowsFromMaterialization(input));
    });

    it('keeps merged stop notes stable when assignment order changes', () => {
      const input = buildInput();
      const forward = buildStudioRowsFromMaterialization(input);
      const reversed = buildStudioRowsFromMaterialization({
        ...input,
        pickupDates: [...input.pickupDates].reverse(),
      });
      expect(reversed).toEqual(forward);
    });

    it('renders merged rich-text stops as decoded plain text and deduplicates equivalent notes', () => {
      const input = buildInput();
      const morning = input.pickupDates[0]!;
      const afternoon = input.pickupDates[1]!;
      const rows = buildStudioRowsFromMaterialization({
        ...input,
        pickupDates: [
          { ...morning, note: '<p>09–11 Uhr, Rathaus &amp; Markt</p><script>alert(1)</script>' },
          { ...morning, id: 'duplicate', note: '<strong>09–11 Uhr, Rathaus &amp; Markt</strong>' },
          { ...afternoon, note: '<p>14–16 Uhr, <strong>Bahnhof</strong></p>' },
        ],
      });

      expect(rows).toHaveLength(3);
      for (const row of rows) {
        expect(row.note).toBe('Schadstoffmobil\n09–11 Uhr, Rathaus & Markt\n14–16 Uhr, Bahnhof');
        expect(row.note).not.toMatch(/<[^>]*>|&amp;|alert/u);
      }
    });

    it.each([
      null,
      undefined,
      '',
      '  ',
      '<script>alert(1)</script>',
      '<strong>09–11 Uhr, Rathaus</strong>',
    ])(
      'preserves the original format of a single stop note alongside empty or equivalent note %s',
      (duplicateNote) => {
        const input = buildInput();
        const rows = buildStudioRowsFromMaterialization({
          ...input,
          pickupDates: [
            { ...input.pickupDates[0]!, note: '<p>09–11 Uhr, Rathaus</p>' },
            { ...input.pickupDates[1]!, note: duplicateNote },
          ],
        });
        const [singleNoteRow] = buildStudioRowsFromMaterialization({
          ...input,
          pickupDates: [{ ...input.pickupDates[0]!, note: '<p>09–11 Uhr, Rathaus</p>' }],
        });

        expect(rows).toHaveLength(3);
        expect(singleNoteRow!.note).toBe(
          '<div><p>Schadstoffmobil</p></div><div><p>09–11 Uhr, Rathaus</p></div>'
        );
        for (const row of rows) expect(row.note).toBe(singleNoteRow!.note);
      }
    );

    it.each(['Alle Straßen', '  alle straßen  '])(
      'inherits imported all-streets source %s and preserves its existing catch-all address',
      (allStreetsName) => {
        const input = buildInput();
        const importedInput = {
          ...input,
          streets: [
            ...input.streets,
            {
              id: 'all-streets',
              cityId: 'city-1',
              name: allStreetsName,
              createdAt: '',
              updatedAt: '',
            },
          ],
          houseNumbers: [
            ...(input.houseNumbers ?? []),
            {
              id: 'all-houses',
              streetId: 'all-streets',
              number: 'Alle Hausnummern',
              createdAt: '',
              updatedAt: '',
            },
          ],
          locations: input.locations.map((location) =>
            location.id === 'city-wide'
              ? { ...location, streetId: 'all-streets', houseNumberId: 'all-houses' }
              : location
          ),
        };
        const rows = buildStudioRowsFromMaterialization(importedInput);
        expect(rows).toHaveLength(4);
        for (const street of [
          allStreetsName.trim(),
          'Hauptstraße',
          'Hauptstraße 5',
          'Bahnhofstraße',
        ]) {
          expect(rows.filter((row) => row.street === street)).toHaveLength(1);
        }
        expect(new Set(rows.map((row) => row.key)).size).toBe(4);
        const onlyCatchAllRows = buildStudioRowsFromMaterialization({
          ...importedInput,
          locations: importedInput.locations.filter((location) => location.id === 'city-wide'),
        });
        expect(onlyCatchAllRows).toHaveLength(1);
        expect(onlyCatchAllRows.every((row) => row.street === allStreetsName.trim())).toBe(true);
      }
    );

    it('respects regional restrictions and falls back to the city region for targets without one', () => {
      const input = buildInput();
      const rows = buildStudioRowsFromMaterialization({
        ...input,
        locations: input.locations.map((location) => ({
          ...location,
          ...(location.id === 'city-wide' ? { regionId: 'region-1' } : {}),
          ...(location.id === 'second-street' ? { regionId: 'region-2' } : {}),
        })),
      });
      expect(rows.map((row) => row.street)).toEqual(['Hauptstraße', 'Hauptstraße 5']);
    });

    it('keeps a directly assigned street appointment local to that address', () => {
      const input = buildInput();
      const rows = buildStudioRowsFromMaterialization({
        ...input,
        pickupDates: [{ ...input.pickupDates[0]!, locationId: 'street-location' }],
      });
      expect(rows).toEqual([expect.objectContaining({ street: 'Hauptstraße' })]);
    });

    it('skips inactive city-wide sources and unpublished tours', () => {
      const input = buildInput();
      expect(
        buildStudioRowsFromMaterialization({
          ...input,
          locations: input.locations.map((location) =>
            location.id === 'city-wide' ? { ...location, active: false } : location
          ),
        })
      ).toEqual([]);
      expect(
        buildStudioRowsFromMaterialization({ ...input, tours: [buildTour({ status: 'draft' })] })
      ).toEqual([]);
    });
  });

  it('uses the central tour validity window for every linked location', () => {
    const result = buildMaterializedLocationTourPickupDates({
      tours: [buildTour({ recurrence: 'weekly', firstDate: '2026-01-01', endDate: '2026-01-15' })],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '',
          updatedAt: '',
        },
      ],
      locationTourPickupDates: [],
      tourAssignments: [],
      tourDateShifts: [],
      globalDateShifts: [],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(result.map((entry) => entry.pickupDate)).toEqual([
      '2026-01-01',
      '2026-01-08',
      '2026-01-15',
    ]);
  });

  it('materializes explicit assignments without a general location-tour link', () => {
    const result = buildMaterializedLocationTourPickupDates({
      tours: [
        {
          id: 'tour-1',
          name: 'Schadstoffmobil',
          wasteFractionIds: ['fraction-1'],
          recurrence: null,
          status: 'published',
          createdAt: '',
          updatedAt: '',
        },
      ],
      links: [],
      locationTourPickupDates: [],
      tourAssignments: [
        {
          id: 'assignment-1',
          tourId: 'tour-1',
          pickupDate: '2026-06-10',
          note: '14–16 Uhr',
          locationIds: ['location-1', 'location-2'],
          createdAt: '',
          updatedAt: '',
        },
      ],
      tourDateShifts: [],
      globalDateShifts: [],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(result).toEqual([
      expect.objectContaining({
        locationId: 'location-1',
        tourId: 'tour-1',
        pickupDate: '2026-06-10',
        note: '14–16 Uhr',
      }),
      expect.objectContaining({
        locationId: 'location-2',
        tourId: 'tour-1',
        pickupDate: '2026-06-10',
        note: '14–16 Uhr',
      }),
    ]);
  });

  it('keeps tour-specific shifts for individual assignments without a subsequent holiday shift', () => {
    const result = buildMaterializedLocationTourPickupDates({
      tours: [buildTour()],
      links: [],
      locationTourPickupDates: [],
      tourAssignments: [
        {
          id: 'assignment-1',
          tourId: 'tour-1',
          pickupDate: '2026-01-01',
          note: 'Sondertermin',
          locationIds: ['location-1'],
          createdAt: '',
          updatedAt: '',
        },
      ],
      tourDateShifts: [
        {
          id: 'shift-1',
          tourId: 'tour-1',
          originalDate: '2026-01-01',
          actualDate: '2026-01-02',
          hasYear: true,
          followUpMode: 'none',
          createdAt: '',
          updatedAt: '',
        },
      ],
      globalDateShifts: [],
      holidayRules: [
        {
          id: 'holiday-1',
          holidayDate: '2026-01-02',
          holidayName: 'Folgefeiertag',
          year: 2026,
          stateCode: 'BB',
          sourceStatus: 'confirmed',
          configurationStatus: 'configured',
          conflictStatus: 'none',
          scope: 'holiday-only',
          strategy: 'postpone',
          createdAt: '',
          updatedAt: '',
        },
      ],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(result).toEqual([
      expect.objectContaining({
        pickupDate: '2026-01-02',
        note: 'Sondertermin',
      }),
    ]);
  });

  it('preserves multiple explicit assignments for the same tour, date, and location', () => {
    const result = buildMaterializedLocationTourPickupDates({
      tours: [buildTour()],
      links: [],
      locationTourPickupDates: [],
      tourAssignments: [
        {
          id: 'assignment-1',
          tourId: 'tour-1',
          pickupDate: '2026-06-10',
          note: 'Vormittags',
          locationIds: ['location-1'],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'assignment-2',
          tourId: 'tour-1',
          pickupDate: '2026-06-10',
          note: 'Nachmittags',
          locationIds: ['location-1'],
          createdAt: '2026-01-02T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
        },
      ],
      tourDateShifts: [],
      globalDateShifts: [],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(result).toHaveLength(2);
    expect(result.map((entry) => entry.note)).toEqual(['Vormittags', 'Nachmittags']);
  });

  it('applies single pickup shift to exactly one original date', () => {
    const pickupDates = buildMaterializedLocationTourPickupDates({
      tours: [
        buildTour({
          customDates: [{ date: '2026-01-06' }, { date: '2026-01-13' }],
        }),
      ],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [],
      tourDateShifts: [
        {
          id: 'shift-1',
          tourId: 'tour-1',
          originalDate: '2026-01-06',
          actualDate: '2026-01-05',
          hasYear: true,
          followUpMode: 'none' as WasteTourDateShiftFollowUpMode,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      globalDateShifts: [],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(pickupDates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ pickupDate: '2026-01-05' }),
        expect.objectContaining({ pickupDate: '2026-01-13' }),
      ])
    );
    expect(pickupDates).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ pickupDate: '2026-01-06' })])
    );
  });

  it('applies rest-of-week advance shifts for Monday shift fallback to Saturday', () => {
    const pickupDates = buildMaterializedLocationTourPickupDates({
      tours: [
        buildTour({
          customDates: [{ date: '2026-01-26' }, { date: '2026-01-27' }, { date: '2026-01-28' }],
        }),
      ],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [],
      tourDateShifts: [
        {
          id: 'shift-2',
          tourId: 'tour-1',
          originalDate: '2026-01-27',
          actualDate: '2026-01-26',
          hasYear: true,
          followUpMode: 'propagate-series' as WasteTourDateShiftFollowUpMode,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      globalDateShifts: [],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(pickupDates.map((entry) => entry.pickupDate)).toEqual(
      expect.arrayContaining(['2026-01-24', '2026-01-26', '2026-01-28'])
    );
  });

  it('maps materialized dates to synchronized row entries', () => {
    const rows = buildStudioRowsFromMaterialization({
      pickupDates: [
        {
          id: 'materialized-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          pickupDate: '2026-01-05',
          note: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'materialized-2',
          locationId: 'location-2',
          tourId: 'tour-1',
          pickupDate: '2026-01-06',
          note: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tours: [buildTour()],
      fractions: [
        {
          id: 'fraction-1',
          name: 'Restmüll',
          pdfShortLabel: 'rm-60-1100',
          color: '#111',
          active: true,
          reminderConfig: {
            reminderCount: 'none',
            channels: {
              push: false,
              email: false,
              calendar: false,
            },
          },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locations: [
        {
          id: 'location-1',
          cityId: 'city-1',
          streetId: 'street-1',
          houseNumberId: 'house-1',
          active: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'location-2',
          cityId: 'city-1',
          streetId: 'street-1',
          houseNumberId: 'house-2',
          active: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      houseNumbers: [
        {
          id: 'house-1',
          number: '5',
          streetId: 'street-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'house-2',
          number: '7',
          streetId: 'street-2',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      cities: [
        {
          id: 'city-1',
          name: 'Musterhausen',
          postalCode: '12345',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      streets: [
        {
          id: 'street-1',
          cityId: 'city-1',
          name: 'Hauptstraße',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual(
      expect.objectContaining({
        pickupDate: '2026-01-05',
        wasteType: 'RM-60-1100',
        street: 'Hauptstraße 5',
        zip: '12345',
        city: 'Musterhausen',
      })
    );
    expect(rows[1]).toEqual(
      expect.objectContaining({
        pickupDate: '2026-01-06',
        street: 'Hauptstraße',
      })
    );
  });

  it('skips inactive or unresolved collection locations during sync materialization', () => {
    const rows = buildStudioRowsFromMaterialization({
      pickupDates: [
        {
          id: 'materialized-1',
          locationId: 'location-inactive',
          tourId: 'tour-1',
          pickupDate: '2026-01-05',
          note: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'materialized-2',
          locationId: 'location-without-street',
          tourId: 'tour-1',
          pickupDate: '2026-01-06',
          note: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tours: [buildTour()],
      fractions: [
        {
          id: 'fraction-1',
          name: 'Restmüll',
          pdfShortLabel: 'Restmüll',
          color: '#111',
          active: true,
          reminderConfig: {
            reminderCount: 'none',
            channels: {
              push: false,
              email: false,
              calendar: false,
            },
          },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locations: [
        {
          id: 'location-inactive',
          cityId: 'city-1',
          streetId: 'street-1',
          active: false,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'location-without-street',
          cityId: 'city-1',
          active: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      cities: [
        {
          id: 'city-1',
          name: 'Musterhausen',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      streets: [
        {
          id: 'street-1',
          cityId: 'city-1',
          name: 'Hauptstraße',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    expect(rows).toEqual([]);
  });

  it('expands yearless shifts and preserves calendar dates for yearly recurrences', () => {
    const pickupDates = buildMaterializedLocationTourPickupDates({
      tours: [
        buildTour({
          recurrence: 'yearly',
          firstDate: '2024-01-01',
        }),
      ],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [],
      tourDateShifts: [
        {
          id: 'shift-1',
          tourId: 'tour-1',
          originalDate: '2026-01-01',
          actualDate: '2026-01-02',
          hasYear: false,
          followUpMode: 'none' as WasteTourDateShiftFollowUpMode,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      globalDateShifts: [],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(pickupDates.map((entry) => entry.pickupDate)).toEqual(['2026-01-02', '2027-01-02']);
    expect(pickupDates).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ pickupDate: '2026-12-31' }),
        expect.objectContaining({ pickupDate: '2027-01-01' }),
      ])
    );
  });

  it('prefers a year-specific tour shift over the annual base rule', () => {
    const pickupDates = buildMaterializedLocationTourPickupDates({
      tours: [buildTour({ recurrence: 'yearly', firstDate: '2024-01-01' })],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [],
      tourDateShifts: [
        {
          id: 'annual',
          tourId: 'tour-1',
          originalDate: '2024-01-01',
          actualDate: '2024-01-02',
          hasYear: false,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'specific',
          tourId: 'tour-1',
          originalDate: '2026-01-01',
          actualDate: '2026-01-04',
          hasYear: true,
          createdAt: '',
          updatedAt: '',
        },
      ],
      globalDateShifts: [],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(pickupDates.map((entry) => entry.pickupDate)).toEqual(['2026-01-04', '2027-01-02']);
  });

  it('prefers tour-specific shifts over global shifts for the same original date', () => {
    const pickupDates = buildMaterializedLocationTourPickupDates({
      tours: [
        buildTour({
          customDates: [{ date: '2026-05-05' }],
        }),
      ],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [],
      tourDateShifts: [
        {
          id: 'tour-shift-1',
          tourId: 'tour-1',
          originalDate: '2026-05-05',
          actualDate: '2026-05-07',
          hasYear: true,
          followUpMode: 'none' as WasteTourDateShiftFollowUpMode,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      globalDateShifts: [
        {
          id: 'global-shift-1',
          originalDate: '2026-05-05',
          actualDate: '2026-05-06',
          hasYear: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(pickupDates.map((entry) => entry.pickupDate)).toEqual(['2026-05-07']);
  });

  it('keeps shifts whose actual date lands inside the synchronized year window', () => {
    const pickupDates = buildMaterializedLocationTourPickupDates({
      tours: [
        buildTour({
          customDates: [{ date: '2025-12-31' }],
        }),
      ],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [],
      tourDateShifts: [
        {
          id: 'shift-1',
          tourId: 'tour-1',
          originalDate: '2025-12-31',
          actualDate: '2026-01-02',
          hasYear: true,
          followUpMode: 'none' as WasteTourDateShiftFollowUpMode,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      globalDateShifts: [],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(pickupDates.map((entry) => entry.pickupDate)).toEqual(['2026-01-02']);
  });

  it('preserves imported pickup-date notes through materialization and shifting', () => {
    const pickupDates = buildMaterializedLocationTourPickupDates({
      tours: [buildTour()],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [
        {
          id: 'pickup-imported-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          pickupDate: '2026-01-06',
          note: 'Schnee-Ersatztermin',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tourDateShifts: [
        {
          id: 'shift-1',
          tourId: 'tour-1',
          originalDate: '2026-01-06',
          actualDate: '2026-01-05',
          hasYear: true,
          followUpMode: 'none' as WasteTourDateShiftFollowUpMode,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      globalDateShifts: [],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(pickupDates).toEqual([
      expect.objectContaining({
        pickupDate: '2026-01-05',
        note: 'Schnee-Ersatztermin',
      }),
    ]);
  });

  it('materializes links without validity ranges and deduplicates duplicate output rows', () => {
    const pickupDates = buildMaterializedLocationTourPickupDates({
      tours: [
        buildTour({
          customDates: [{ date: '2026-02-10' }],
        }),
        buildTour({
          id: 'tour-2',
          customDates: [{ date: '2026-03-01' }],
        }),
      ],
      links: [
        {
          id: 'link-out-of-range',
          locationId: 'location-9',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'link-duplicate-a',
          locationId: 'location-2',
          tourId: 'tour-2',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'link-duplicate-b',
          locationId: 'location-2',
          tourId: 'tour-2',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [],
      tourDateShifts: [],
      globalDateShifts: [],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(pickupDates).toEqual([
      expect.objectContaining({
        locationId: 'location-2',
        tourId: 'tour-2',
        pickupDate: '2026-03-01',
      }),
      expect.objectContaining({
        locationId: 'location-9',
        tourId: 'tour-1',
        pickupDate: '2026-02-10',
      }),
    ]);
  });

  it('keeps a shifted date because links no longer define validity ranges', () => {
    const pickupDates = buildMaterializedLocationTourPickupDates({
      tours: [
        buildTour({
          customDates: [{ date: '2026-04-15' }],
        }),
      ],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [],
      tourDateShifts: [
        {
          id: 'shift-1',
          tourId: 'tour-1',
          originalDate: '2026-04-15',
          actualDate: '2026-04-16',
          hasYear: true,
          followUpMode: 'none' as WasteTourDateShiftFollowUpMode,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      globalDateShifts: [],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(pickupDates).toEqual([expect.objectContaining({ pickupDate: '2026-04-16' })]);
  });

  it('applies global shifts only to matching tours and prefers imported notes when dates are deduplicated', () => {
    const pickupDates = buildMaterializedLocationTourPickupDates({
      tours: [
        buildTour({ recurrence: 'weekly', id: 'tour-1', customDates: [{ date: '2026-05-05' }] }),
        buildTour({ recurrence: 'weekly', id: 'tour-2', customDates: [{ date: '2026-05-05' }] }),
      ],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'link-2',
          locationId: 'location-1',
          tourId: 'tour-2',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [
        {
          id: 'pickup-imported-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          pickupDate: '2026-05-05',
          note: 'Importierter Hinweis',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tourDateShifts: [],
      globalDateShifts: [
        {
          id: 'global-shift-1',
          originalDate: '2026-05-05',
          actualDate: '2026-05-06',
          hasYear: true,
          tourIds: ['tour-1'],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      holidayRules: [],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(pickupDates).toEqual([
      expect.objectContaining({
        locationId: 'location-1',
        tourId: 'tour-1',
        pickupDate: '2026-05-06',
        note: 'Importierter Hinweis',
      }),
      expect.objectContaining({
        locationId: 'location-1',
        tourId: 'tour-2',
        pickupDate: '2026-05-05',
        note: null,
      }),
    ]);
  });

  it('applies configured holiday rules and skips invalid scheduling records outside the sync window', () => {
    const pickupDates = buildMaterializedLocationTourPickupDates({
      tours: [
        buildTour({ recurrence: 'weekly', customDates: [{ date: '2026-12-25' }] }),
        buildTour({
          recurrence: 'weekly',
          id: 'tour-archived',
          status: 'archived',
          customDates: [{ date: '2026-06-01' }],
        }),
        buildTour({
          recurrence: 'weekly',
          id: 'tour-draft',
          status: 'draft',
          customDates: [{ date: '2026-06-02' }],
        }),
      ],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'link-2',
          locationId: 'location-1',
          tourId: 'tour-archived',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'link-3',
          locationId: 'location-1',
          tourId: 'tour-draft',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [
        {
          id: 'pickup-imported-old',
          locationId: 'location-1',
          tourId: 'tour-1',
          pickupDate: '2024-12-31',
          note: 'Zu alt',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'pickup-imported-invalid',
          locationId: 'location-1',
          tourId: 'tour-1',
          pickupDate: 'invalid-date',
          note: 'Ungültig',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tourDateShifts: [],
      globalDateShifts: [],
      holidayRules: [
        {
          id: 'holiday-1',
          holidayDate: '2026-12-25',
          holidayName: 'Weihnachten',
          year: 2026,
          stateCode: 'BB',
          sourceStatus: 'confirmed',
          configurationStatus: 'configured',
          conflictStatus: 'none',
          scope: 'holiday-only',
          strategy: 'advance',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'holiday-2',
          holidayDate: '',
          holidayName: 'Ignorieren',
          year: 2026,
          stateCode: 'BB',
          sourceStatus: 'confirmed',
          configurationStatus: 'configured',
          conflictStatus: 'none',
          scope: 'full-week',
          strategy: 'advance',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      currentYear: 2026,
      nextYear: 2027,
    });

    expect(pickupDates).toEqual([
      expect.objectContaining({
        tourId: 'tour-1',
        pickupDate: '2026-12-24',
      }),
    ]);
  });

  it('ignores holiday rules with non-string holiday dates instead of throwing', () => {
    expect(() =>
      buildMaterializedLocationTourPickupDates({
        tours: [
          buildTour({
            customDates: [{ date: '2026-12-25' }],
          }),
        ],
        links: [
          {
            id: 'link-1',
            locationId: 'location-1',
            tourId: 'tour-1',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        locationTourPickupDates: [],
        tourDateShifts: [],
        globalDateShifts: [],
        holidayRules: [
          {
            id: 'holiday-invalid-date',
            holidayDate: new Date('2026-12-24T00:00:00.000Z') as unknown as string,
            holidayName: 'Fehlerhafte Altlast',
            year: 2026,
            stateCode: 'BB',
            sourceStatus: 'confirmed',
            configurationStatus: 'configured',
            conflictStatus: 'none',
            scope: 'holiday-only',
            strategy: 'advance',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'holiday-valid',
            holidayDate: '2026-12-25',
            holidayName: 'Weihnachten',
            year: 2026,
            stateCode: 'BB',
            sourceStatus: 'confirmed',
            configurationStatus: 'configured',
            conflictStatus: 'none',
            scope: 'holiday-only',
            strategy: 'advance',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        currentYear: 2026,
        nextYear: 2027,
      })
    ).not.toThrow();
  });

  it('preserves notes but skips rows without resolved city, street, or waste type during row projection', () => {
    const rows = buildStudioRowsFromMaterialization({
      pickupDates: [
        {
          id: 'materialized-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          pickupDate: '2026-01-05',
          note: 'Schnee-Ersatztermin',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'materialized-2',
          locationId: 'location-missing-city',
          tourId: 'tour-1',
          pickupDate: '2026-01-06',
          note: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tours: [
        buildTour({
          wasteFractionIds: ['fraction-1', 'fraction-blank'],
        }),
      ],
      fractions: [
        {
          id: 'fraction-1',
          name: 'Restmüll',
          pdfShortLabel: 'Restmüll',
          color: '#111',
          active: true,
          reminderConfig: {
            reminderCount: 'none',
            channels: {
              push: false,
              email: false,
              calendar: false,
            },
          },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'fraction-blank',
          name: '   ',
          color: '#222',
          active: true,
          reminderConfig: {
            reminderCount: 'none',
            channels: {
              push: false,
              email: false,
              calendar: false,
            },
          },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locations: [
        {
          id: 'location-1',
          cityId: 'city-1',
          streetId: 'street-1',
          active: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'location-missing-city',
          cityId: 'city-missing',
          streetId: 'street-1',
          active: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      cities: [
        {
          id: 'city-1',
          name: 'Musterhausen',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      streets: [
        {
          id: 'street-1',
          cityId: 'city-1',
          name: 'Hauptstraße',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    expect(rows).toEqual([
      expect.objectContaining({
        pickupDate: '2026-01-05',
        wasteType: 'RESTMÜLL',
        note: 'Schnee-Ersatztermin',
        key: '2026-01-05::restmüll::hauptstraße::::musterhausen::schnee-ersatztermin',
      }),
    ]);
  });

  it('combines sanitized tour and pickup notes for the mainserver with the tour note first', () => {
    const rows = buildStudioRowsFromMaterialization({
      pickupDates: [
        {
          id: 'materialized-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          pickupDate: '2026-01-05',
          note: '<p onclick="alert(1)">Individuell <a href="javascript:alert(1)">Link</a></p><script>alert(1)</script>',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tours: [
        buildTour({
          description: '<p>Allgemein <strong>bereitstellen</strong>.</p>',
        }),
      ],
      fractions: [
        {
          id: 'fraction-1',
          name: 'Restmüll',
          pdfShortLabel: 'Restmüll',
          color: '#111',
          active: true,
          reminderConfig: {
            reminderCount: 'none',
            channels: { push: false, email: false, calendar: false },
          },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locations: [
        {
          id: 'location-1',
          cityId: 'city-1',
          streetId: 'street-1',
          active: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      cities: [
        {
          id: 'city-1',
          name: 'Musterhausen',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      streets: [
        {
          id: 'street-1',
          cityId: 'city-1',
          name: 'Hauptstraße',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    expect(rows).toEqual([
      expect.objectContaining({
        note: '<div><p>Allgemein <strong>bereitstellen</strong>.</p></div><div><p>Individuell <a>Link</a></p></div>',
        key: expect.stringContaining(
          '::<div><p>allgemein <strong>bereitstellen</strong>.</p></div><div><p>individuell <a>link</a></p></div>'
        ),
      }),
    ]);
  });

  it('includes semantically identical tour and pickup notes only once', () => {
    const rows = buildStudioRowsFromMaterialization({
      pickupDates: [
        {
          id: 'materialized-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          pickupDate: '2026-01-05',
          note: '<strong>Bereitstellung am Vorabend.</strong>',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tours: [buildTour({ description: '<p>Bereitstellung am Vorabend.</p>' })],
      fractions: [
        {
          id: 'fraction-1',
          name: 'Restmüll',
          pdfShortLabel: 'Restmüll',
          color: '#111',
          active: true,
          reminderConfig: {
            reminderCount: 'none',
            channels: { push: false, email: false, calendar: false },
          },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locations: [
        {
          id: 'location-1',
          cityId: 'city-1',
          streetId: 'street-1',
          active: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      cities: [
        {
          id: 'city-1',
          name: 'Musterhausen',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      streets: [
        {
          id: 'street-1',
          cityId: 'city-1',
          name: 'Hauptstraße',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });

    expect(rows).toEqual([expect.objectContaining({ note: '<p>Bereitstellung am Vorabend.</p>' })]);
  });
});
