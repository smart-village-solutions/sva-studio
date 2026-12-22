import { describe, expect, it } from 'vitest';

import { normalizeWasteManagementSearchParams } from '../src/search-params.js';
import { normalizeWasteEmailMonitoringSearch } from '../src/search-params.email-monitoring.js';

describe('waste-management search params', () => {
  it('uses the tour visits list even with shift editor parameters in the URL', () => {
    expect(
      normalizeWasteManagementSearchParams({
        tab: 'tourAssignments',
        tourId: 'tour-1',
        schedulingView: 'edit',
        schedulingEntryType: 'tour-shift',
        schedulingEntryId: 'shift-1',
      })
    ).toMatchObject({
      tab: 'tourAssignments',
      tourId: 'tour-1',
      schedulingView: 'list',
      schedulingEntryType: undefined,
      schedulingEntryId: undefined,
    });
  });

  it('validates the tour review filter', () => {
    expect(normalizeWasteManagementSearchParams({ tourReview: 'reviewed' }).tourReview).toBe(
      'reviewed'
    );
    expect(normalizeWasteManagementSearchParams({ tourReview: 'unreviewed' }).tourReview).toBe(
      'unreviewed'
    );
    expect(
      normalizeWasteManagementSearchParams({ tourReview: 'unknown' }).tourReview
    ).toBeUndefined();
  });

  it('defaults to 100 rows while honoring every explicit allowed page size', () => {
    expect(normalizeWasteManagementSearchParams({}).pageSize).toBe(100);
    for (const pageSize of [10, 25, 50, 100]) {
      expect(normalizeWasteManagementSearchParams({ pageSize: String(pageSize) }).pageSize).toBe(
        pageSize
      );
    }
  });

  it('uses the first page with all rows and keeps reminder list and delivery sizes independent', () => {
    expect(normalizeWasteManagementSearchParams({ page: 3, pageSize: 'all' })).toMatchObject({
      page: 1,
      pageSize: 'all',
    });
    expect(normalizeWasteEmailMonitoringSearch({
      page: 4,
      pageSize: 50,
      deliveryPage: 3,
      deliveryPageSize: 'all',
    })).toMatchObject({
      page: 4,
      pageSize: 50,
      deliveryPage: 1,
      deliveryPageSize: 'all',
    });
  });

  it('accepts only a valid Abholorte tour year', () => {
    expect(
      normalizeWasteManagementSearchParams({ tab: 'locations', locationYear: '2027' }).locationYear
    ).toBe(2027);
    expect(
      normalizeWasteManagementSearchParams({ tab: 'locations', locationYear: '20x7' }).locationYear
    ).toBeUndefined();
    expect(
      normalizeWasteManagementSearchParams({ tab: 'locations', locationYear: '2101' }).locationYear
    ).toBeUndefined();
  });
  it('accepts only a valid Abholorte tour status', () => {
    expect(
      normalizeWasteManagementSearchParams({ locationTourStatus: 'draft' }).locationTourStatus
    ).toBe('draft');
    expect(
      normalizeWasteManagementSearchParams({ locationTourStatus: 'published' }).locationTourStatus
    ).toBe('published');
    expect(
      normalizeWasteManagementSearchParams({ locationTourStatus: 'archived' }).locationTourStatus
    ).toBe('archived');
    expect(
      normalizeWasteManagementSearchParams({ locationTourStatus: 'all' }).locationTourStatus
    ).toBeUndefined();
    expect(
      normalizeWasteManagementSearchParams({ locationTourStatus: 'bogus' }).locationTourStatus
    ).toBeUndefined();
  });
  it('normalizes invalid values to the canonical defaults', () => {
    expect(
      normalizeWasteManagementSearchParams({
        tab: 'bogus',
        addressEntityType: 'region',
        addressParentId: undefined,
        addressSortBy: 'name',
        addressSortDirection: 'asc',
        masterDataTab: 'bogus',
        q: '  ',
        page: '0',
        pageSize: '999',
        status: 'nope',
        tourValidityPeriod: 'later',
        shiftContext: 'unknown',
        regionId: '  ',
      })
    ).toEqual({
      tab: 'fractions',
      addressEntityType: 'region',
      addressParentId: undefined,
      addressSortBy: 'name',
      addressSortDirection: 'asc',
      masterDataTab: 'fractions',
      fractionsView: 'list',
      toursView: 'list',
      locationsView: 'list',
      schedulingView: 'list',
      q: '',
      page: 1,
      pageSize: 100,
      fractionsStatus: 'all',
      status: 'all',
      tourStatus: 'all',
      tourValidityPeriod: 'all',
      shiftContext: 'all',
      fractionsSortBy: 'name',
      fractionsSortDirection: 'asc',
      locationSortMode: 'address',
      locationSortDirection: 'asc',
      regionId: undefined,
      cityId: undefined,
      wasteFractionId: undefined,
      tourWasteFractionId: undefined,
      collectionLocationId: undefined,
      tourId: undefined,
      duplicateFromTourId: undefined,
      firstDateFrom: undefined,
      firstDateTo: undefined,
      endDateFrom: undefined,
      endDateTo: undefined,
      schedulingEntryType: undefined,
      schedulingEntryId: undefined,
      schedulingTourId: undefined,
      schedulingOriginalDate: undefined,
      tourDateShiftId: undefined,
      globalDateShiftId: undefined,
    });
  });

  it('keeps recognized deep-link values stable', () => {
    expect(
      normalizeWasteManagementSearchParams({
        tab: 'locations',
        addressEntityType: 'region',
        addressParentId: undefined,
        addressSortBy: 'name',
        addressSortDirection: 'asc',
        masterDataTab: 'locations',
        q: 'Bio',
        page: '3',
        pageSize: '50',
        fractionsStatus: 'inactive',
        status: 'active',
        tourValidityPeriod: 'current',
        shiftContext: 'tour',
        fractionsSortBy: 'color',
        fractionsSortDirection: 'desc',
        locationSortMode: 'addressWithRegion',
        locationSortDirection: 'desc',
        regionId: 'region-1',
        cityId: 'city-1',
        wasteFractionId: 'fraction-1',
        tourWasteFractionId: 'fraction-2',
        collectionLocationId: 'location-1',
        tourId: 'tour-1',
        firstDateFrom: '2026-01-01',
        firstDateTo: '2026-03-31',
        endDateFrom: '2026-10-01',
        endDateTo: '2026-12-31',
        schedulingEntryType: 'tour-shift',
        schedulingEntryId: 'tour-shift-1',
      })
    ).toEqual({
      tab: 'locations',
      addressEntityType: 'region',
      addressParentId: undefined,
      addressSortBy: 'name',
      addressSortDirection: 'asc',
      masterDataTab: 'locations',
      fractionsView: 'list',
      toursView: 'list',
      locationsView: 'list',
      schedulingView: 'list',
      q: 'Bio',
      page: 3,
      pageSize: 50,
      fractionsStatus: 'inactive',
      status: 'active',
      tourStatus: 'all',
      tourValidityPeriod: 'current',
      shiftContext: 'tour',
      fractionsSortBy: 'color',
      fractionsSortDirection: 'desc',
      locationSortMode: 'addressWithRegion',
      locationSortDirection: 'desc',
      regionId: 'region-1',
      cityId: 'city-1',
      wasteFractionId: 'fraction-1',
      tourWasteFractionId: 'fraction-2',
      collectionLocationId: 'location-1',
      tourId: 'tour-1',
      duplicateFromTourId: undefined,
      firstDateFrom: '2026-01-01',
      firstDateTo: '2026-03-31',
      endDateFrom: '2026-10-01',
      endDateTo: '2026-12-31',
      schedulingEntryType: 'tour-shift',
      schedulingEntryId: 'tour-shift-1',
      schedulingTourId: undefined,
      schedulingOriginalDate: undefined,
      tourDateShiftId: undefined,
      globalDateShiftId: undefined,
    });
  });

  it('synchronizes masterDataTab with the active master-data tab', () => {
    expect(
      normalizeWasteManagementSearchParams({
        tab: 'fractions',
        addressEntityType: 'region',
        addressParentId: undefined,
        addressSortBy: 'name',
        addressSortDirection: 'asc',
        masterDataTab: 'locations',
      })
    ).toEqual({
      tab: 'fractions',
      addressEntityType: 'region',
      addressParentId: undefined,
      addressSortBy: 'name',
      addressSortDirection: 'asc',
      masterDataTab: 'fractions',
      fractionsView: 'list',
      toursView: 'list',
      locationsView: 'list',
      schedulingView: 'list',
      q: '',
      page: 1,
      pageSize: 100,
      fractionsStatus: 'all',
      status: 'all',
      tourStatus: 'all',
      tourValidityPeriod: 'all',
      shiftContext: 'all',
      fractionsSortBy: 'name',
      fractionsSortDirection: 'asc',
      locationSortMode: 'address',
      locationSortDirection: 'asc',
      regionId: undefined,
      cityId: undefined,
      wasteFractionId: undefined,
      tourWasteFractionId: undefined,
      collectionLocationId: undefined,
      tourId: undefined,
      duplicateFromTourId: undefined,
      firstDateFrom: undefined,
      firstDateTo: undefined,
      endDateFrom: undefined,
      endDateTo: undefined,
      schedulingEntryType: undefined,
      schedulingEntryId: undefined,
      schedulingTourId: undefined,
      schedulingOriginalDate: undefined,
      tourDateShiftId: undefined,
      globalDateShiftId: undefined,
    });
  });

  it('falls back to canonical fraction sort defaults for invalid sort values', () => {
    expect(
      normalizeWasteManagementSearchParams({
        fractionsSortBy: 'bogus',
        fractionsSortDirection: 'sideways',
      })
    ).toEqual({
      tab: 'fractions',
      addressEntityType: 'region',
      addressParentId: undefined,
      addressSortBy: 'name',
      addressSortDirection: 'asc',
      masterDataTab: 'fractions',
      fractionsView: 'list',
      toursView: 'list',
      locationsView: 'list',
      schedulingView: 'list',
      q: '',
      page: 1,
      pageSize: 100,
      fractionsStatus: 'all',
      status: 'all',
      tourStatus: 'all',
      tourValidityPeriod: 'all',
      shiftContext: 'all',
      fractionsSortBy: 'name',
      fractionsSortDirection: 'asc',
      locationSortMode: 'address',
      locationSortDirection: 'asc',
      regionId: undefined,
      cityId: undefined,
      wasteFractionId: undefined,
      tourWasteFractionId: undefined,
      collectionLocationId: undefined,
      tourId: undefined,
      duplicateFromTourId: undefined,
      firstDateFrom: undefined,
      firstDateTo: undefined,
      endDateFrom: undefined,
      endDateTo: undefined,
      schedulingEntryType: undefined,
      schedulingEntryId: undefined,
      schedulingTourId: undefined,
      schedulingOriginalDate: undefined,
      tourDateShiftId: undefined,
      globalDateShiftId: undefined,
    });
  });

  it('falls back to the default page size when an unsupported page size is used', () => {
    expect(
      normalizeWasteManagementSearchParams({
        page: '3',
        pageSize: '20',
      })
    ).toEqual({
      tab: 'fractions',
      addressEntityType: 'region',
      addressParentId: undefined,
      addressSortBy: 'name',
      addressSortDirection: 'asc',
      masterDataTab: 'fractions',
      fractionsView: 'list',
      toursView: 'list',
      locationsView: 'list',
      schedulingView: 'list',
      q: '',
      page: 3,
      pageSize: 100,
      fractionsStatus: 'all',
      status: 'all',
      tourStatus: 'all',
      tourValidityPeriod: 'all',
      shiftContext: 'all',
      fractionsSortBy: 'name',
      fractionsSortDirection: 'asc',
      locationSortMode: 'address',
      locationSortDirection: 'asc',
      regionId: undefined,
      cityId: undefined,
      wasteFractionId: undefined,
      tourWasteFractionId: undefined,
      collectionLocationId: undefined,
      tourId: undefined,
      duplicateFromTourId: undefined,
      firstDateFrom: undefined,
      firstDateTo: undefined,
      endDateFrom: undefined,
      endDateTo: undefined,
      schedulingEntryType: undefined,
      schedulingEntryId: undefined,
      schedulingTourId: undefined,
      schedulingOriginalDate: undefined,
      tourDateShiftId: undefined,
      globalDateShiftId: undefined,
    });
  });

  it('normalizes duplicateFromTourId as optional trimmed search param', () => {
    expect(
      normalizeWasteManagementSearchParams({
        tab: 'tours',
        toursView: 'create',
        duplicateFromTourId: '  tour-42  ',
      })
    ).toEqual({
      tab: 'tours',
      addressEntityType: 'region',
      addressParentId: undefined,
      addressSortBy: 'name',
      addressSortDirection: 'asc',
      masterDataTab: 'locations',
      fractionsView: 'list',
      toursView: 'create',
      locationsView: 'list',
      schedulingView: 'list',
      q: '',
      page: 1,
      pageSize: 100,
      fractionsStatus: 'all',
      status: 'all',
      tourStatus: 'all',
      tourValidityPeriod: 'all',
      shiftContext: 'all',
      fractionsSortBy: 'name',
      fractionsSortDirection: 'asc',
      locationSortMode: 'address',
      locationSortDirection: 'asc',
      regionId: undefined,
      cityId: undefined,
      wasteFractionId: undefined,
      tourWasteFractionId: undefined,
      collectionLocationId: undefined,
      tourId: undefined,
      duplicateFromTourId: 'tour-42',
      firstDateFrom: undefined,
      firstDateTo: undefined,
      endDateFrom: undefined,
      endDateTo: undefined,
      schedulingEntryType: undefined,
      schedulingEntryId: undefined,
      schedulingTourId: undefined,
      schedulingOriginalDate: undefined,
      tourDateShiftId: undefined,
      globalDateShiftId: undefined,
    });
  });

  it('falls back to all for invalid fractionsStatus values and keeps recognized values stable', () => {
    expect(
      normalizeWasteManagementSearchParams({
        tab: 'fractions',
        addressEntityType: 'region',
        addressParentId: undefined,
        addressSortBy: 'name',
        addressSortDirection: 'asc',
        masterDataTab: 'fractions',
        fractionsStatus: 'bogus',
      })
    ).toEqual({
      tab: 'fractions',
      addressEntityType: 'region',
      addressParentId: undefined,
      addressSortBy: 'name',
      addressSortDirection: 'asc',
      masterDataTab: 'fractions',
      fractionsView: 'list',
      toursView: 'list',
      locationsView: 'list',
      schedulingView: 'list',
      q: '',
      page: 1,
      pageSize: 100,
      fractionsStatus: 'all',
      status: 'all',
      tourStatus: 'all',
      tourValidityPeriod: 'all',
      shiftContext: 'all',
      fractionsSortBy: 'name',
      fractionsSortDirection: 'asc',
      locationSortMode: 'address',
      locationSortDirection: 'asc',
      regionId: undefined,
      cityId: undefined,
      wasteFractionId: undefined,
      tourWasteFractionId: undefined,
      collectionLocationId: undefined,
      tourId: undefined,
      duplicateFromTourId: undefined,
      firstDateFrom: undefined,
      firstDateTo: undefined,
      endDateFrom: undefined,
      endDateTo: undefined,
      schedulingTourId: undefined,
      schedulingOriginalDate: undefined,
      tourDateShiftId: undefined,
      globalDateShiftId: undefined,
    });

    expect(
      normalizeWasteManagementSearchParams({
        tab: 'fractions',
        addressEntityType: 'region',
        addressParentId: undefined,
        addressSortBy: 'name',
        addressSortDirection: 'asc',
        masterDataTab: 'fractions',
        fractionsStatus: 'inactive',
      })
    ).toEqual(
      expect.objectContaining({
        fractionsStatus: 'inactive',
      })
    );
  });

  it('normalizes optional date range filters as trimmed ISO dates only', () => {
    expect(
      normalizeWasteManagementSearchParams({
        tab: 'tours',
        firstDateFrom: ' 2026-01-01 ',
        firstDateTo: '2026-02-30',
        endDateFrom: 'bogus',
        endDateTo: '2026-12-31',
      })
    ).toEqual(
      expect.objectContaining({
        firstDateFrom: '2026-01-01',
        firstDateTo: undefined,
        endDateFrom: undefined,
        endDateTo: '2026-12-31',
      })
    );
  });

  it('keeps valid tour-shift creation context only on the matching create route', () => {
    expect(
      normalizeWasteManagementSearchParams({
        tab: 'scheduling',
        schedulingView: 'create',
        schedulingEntryType: 'tour-shift',
        schedulingTourId: '  tour-42  ',
        schedulingOriginalDate: ' 2026-12-24 ',
      })
    ).toEqual(
      expect.objectContaining({
        schedulingTourId: 'tour-42',
        schedulingOriginalDate: '2026-12-24',
      })
    );

    const invalidDateSearch = normalizeWasteManagementSearchParams({
      tab: 'scheduling',
      schedulingView: 'create',
      schedulingEntryType: 'tour-shift',
      schedulingTourId: 'tour-42',
      schedulingOriginalDate: '2026-02-30',
    });
    expect(invalidDateSearch).toEqual(
      expect.objectContaining({
        schedulingTourId: 'tour-42',
        schedulingOriginalDate: undefined,
      })
    );
    expect(invalidDateSearch).not.toHaveProperty('schedulingContextInvalid');

    expect(
      normalizeWasteManagementSearchParams({
        tab: 'tours',
        schedulingView: 'list',
        schedulingEntryType: 'tour-shift',
        schedulingTourId: 'tour-42',
        schedulingOriginalDate: '2026-12-24',
      })
    ).toEqual(
      expect.objectContaining({
        schedulingTourId: undefined,
        schedulingOriginalDate: undefined,
      })
    );
  });

  it('normalizes tourWasteFractionId as a dedicated optional trimmed search param', () => {
    expect(
      normalizeWasteManagementSearchParams({
        tab: 'tours',
        wasteFractionId: 'fraction-master-data',
        tourWasteFractionId: '  fraction-tour-filter  ',
      })
    ).toEqual(
      expect.objectContaining({
        wasteFractionId: 'fraction-master-data',
        tourWasteFractionId: 'fraction-tour-filter',
      })
    );
  });
});

describe('address sorting search params', () => {
  it.each([
    ['region', 'parent', 'name'],
    ['street', 'postalCode', 'name'],
    ['houseNumber', 'postalCode', 'name'],
    ['city', 'postalCode', 'postalCode'],
    ['city', 'parent', 'parent'],
    ['street', 'parent', 'parent'],
    ['houseNumber', 'parent', 'parent'],
    ['city', 'bogus', 'name'],
  ])('validates %s sort field %s', (addressEntityType, addressSortBy, expected) => {
    expect(
      normalizeWasteManagementSearchParams({
        addressEntityType,
        addressSortBy,
        addressSortDirection: 'desc',
      })
    ).toMatchObject({ addressSortBy: expected, addressSortDirection: 'desc' });
  });
  it('defaults an unsupported direction to ascending', () => {
    expect(
      normalizeWasteManagementSearchParams({
        addressEntityType: 'city',
        addressSortDirection: 'sideways',
      })
    ).toMatchObject({ addressSortBy: 'name', addressSortDirection: 'asc' });
  });
});
