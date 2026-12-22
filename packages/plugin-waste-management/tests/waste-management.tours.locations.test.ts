import { describe, expect, it } from 'vitest';
import type { WasteManagementMasterDataOverview, WasteTourRecord } from '@sva/waste-management-contracts';

import { resolveTourAssignmentLocationOptions } from '../src/waste-management.tours.locations.js';

describe('resolveTourAssignmentLocationOptions', () => {
  it('keeps absent address fields empty and localizes the combined selection label', () => {
    const pt = (key: string) => key;

    expect(
      resolveTourAssignmentLocationOptions(
        pt,
        {
          regions: [{ id: 'region-1', name: 'Amt Meyenburg' }],
          cities: [{ id: 'city-1', name: 'Brügge' }],
          streets: [],
          houseNumbers: [],
          collectionLocations: [
            {
              id: 'location-1',
              regionId: 'region-1',
              cityId: 'city-1',
              active: true,
            },
          ],
          locationTourLinks: [{ id: 'link-1', locationId: 'location-1', tourId: 'tour-1' }],
        } as never,
        'tour-1'
      )
    ).toEqual([
      expect.objectContaining({
        id: 'location-1',
        regionName: 'Amt Meyenburg',
        cityName: 'Brügge',
        streetName: '',
        houseNumberName: '',
        label: 'Amt Meyenburg / Brügge / masterData.collectionLocations.meta.allStreets / masterData.collectionLocations.meta.allHouseNumbers',
        assignedLinkId: 'link-1',
      }),
    ]);
  });

  it('finds other draft and published assignments with a shared fraction and calendar year', () => {
    const tour = (id: string, values: Partial<WasteTourRecord> = {}): WasteTourRecord => ({
      id,
      name: id,
      wasteFractionIds: ['bio'],
      firstDate: '2027-01-01',
      endDate: '2027-06-30',
      status: 'published',
      createdAt: '',
      updatedAt: '',
      ...values,
    });
    const current = tour('current', {
      firstDate: '2027-07-01',
      endDate: '2028-03-31',
      status: 'draft',
    });
    const otherTours = [
      tour('same-year-draft', { status: 'draft' }),
      tour('same-year-published', { wasteFractionIds: ['residual', 'bio'] }),
      tour('previous-year', { firstDate: '2026-01-01', endDate: '2026-12-31' }),
      tour('archived', { status: 'archived' }),
      tour('other-fraction', { wasteFractionIds: ['paper'] }),
      tour('individual-date', {
        firstDate: undefined,
        endDate: undefined,
        customDates: [{ date: '2028-12-31' }],
      }),
      tour('undated', { firstDate: undefined, endDate: undefined }),
      tour('open-ended', { firstDate: '2026-01-01', endDate: undefined }),
    ];
    const data: WasteManagementMasterDataOverview = {
      fractions: [],
      regions: [],
      cities: [],
      streets: [],
      houseNumbers: [],
      collectionLocations: otherTours.map(({ id }) => ({
        id,
        cityId: 'city-1',
        active: true,
        createdAt: '',
        updatedAt: '',
      })),
      locationTourLinks: [
        ...otherTours.map(({ id }) => ({
          id: `link-${id}`,
          locationId: id,
          tourId: id,
          createdAt: '',
          updatedAt: '',
        })),
        {
          id: 'existing',
          locationId: 'same-year-draft',
          tourId: current.id,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    const options = resolveTourAssignmentLocationOptions((key) => key, data, current.id, [
      current,
      ...otherTours,
    ]);

    expect(options.filter((option) => option.hasMatchingOtherTour).map(({ id }) => id)).toEqual([
      'same-year-draft',
      'same-year-published',
      'individual-date',
      'open-ended',
    ]);
    expect(options[0]?.assignedLinkId).toBe('existing');
  });
});
