import type {
  WasteCityRecord,
  WasteCollectionLocationRecord,
  WasteHouseNumberRecord,
  WasteLocationTourLinkRecord,
  WasteManagementMasterDataOverview,
  WasteRegionRecord,
  WasteStreetRecord,
  WasteTourRecord,
} from '@sva/waste-management-contracts';

import {
  getTourValidityYearRanges,
  sharesTourValidityYear,
} from './waste-management.tours.validity-filter.js';

const findRegionName = (
  regions: readonly WasteRegionRecord[],
  regionId?: string
): string | undefined =>
  regionId ? regions.find((region) => region.id === regionId)?.name : undefined;

const findCityName = (cities: readonly WasteCityRecord[], cityId: string): string =>
  cities.find((city) => city.id === cityId)?.name ?? cityId;

const findStreetName = (
  streets: readonly WasteStreetRecord[],
  streetId?: string
): string | undefined =>
  streetId ? streets.find((street) => street.id === streetId)?.name : undefined;

const findHouseNumberValue = (
  houseNumbers: readonly WasteHouseNumberRecord[],
  houseNumberId?: string
): string | undefined =>
  houseNumberId ? houseNumbers.find((entry) => entry.id === houseNumberId)?.number : undefined;

export const formatCollectionLocationLabel = (
  pt: (key: string) => string,
  data: Pick<WasteManagementMasterDataOverview, 'regions' | 'cities' | 'streets' | 'houseNumbers'>,
  location: WasteCollectionLocationRecord
): string => {
  const parts = [
    findRegionName(data.regions, location.regionId),
    findCityName(data.cities, location.cityId),
    findStreetName(data.streets, location.streetId) ??
      pt('masterData.collectionLocations.meta.allStreets'),
    findHouseNumberValue(data.houseNumbers, location.houseNumberId) ??
      pt('masterData.collectionLocations.meta.allHouseNumbers'),
  ].filter((value): value is string => Boolean(value));

  return parts.join(' / ');
};

export type TourAssignmentLocationOption = Readonly<{
  id: string;
  label: string;
  regionId: string;
  regionName: string;
  cityId: string;
  cityName: string;
  streetId: string;
  streetName: string;
  houseNumberId: string;
  houseNumberName: string;
  assignedLinkId?: string;
  hasMatchingOtherTour?: boolean;
}>;

export const resolveTourLocationOptions = (
  pt: (key: string) => string,
  data: WasteManagementMasterDataOverview | null
): readonly { id: string; label: string }[] =>
  (data?.collectionLocations ?? []).map((location) => ({
    id: location.id,
    label: formatCollectionLocationLabel(
      pt,
      data ?? { regions: [], cities: [], streets: [], houseNumbers: [] },
      location
    ),
  }));

const resolveMatchingTourIds = (tourId: string | undefined, tours: readonly WasteTourRecord[]) => {
  const currentTour = tours.find((tour) => tour.id === tourId);
  const matchingTourIds = new Set<string>();
  if (currentTour) {
    const years = getTourValidityYearRanges(currentTour);
    const fractionIds = new Set(currentTour.wasteFractionIds);
    for (const tour of tours) {
      if (
        tour.id !== tourId &&
        tour.status !== 'archived' &&
        tour.wasteFractionIds.some((id) => fractionIds.has(id)) &&
        sharesTourValidityYear(years, tour)
      ) {
        matchingTourIds.add(tour.id);
      }
    }
  }
  return matchingTourIds;
};

export const resolveTourAssignmentLocationOptions = (
  pt: (key: string) => string,
  data: WasteManagementMasterDataOverview | null,
  tourId?: string,
  tours: readonly WasteTourRecord[] = []
): readonly TourAssignmentLocationOption[] => {
  if (!data) return [];
  const matchingTourIds = resolveMatchingTourIds(tourId, tours);
  const assignedLinkIdByLocationId = new Map<string, string>();
  const locationsWithMatchingTour = new Set<string>();
  if (tourId) {
    for (const link of data.locationTourLinks ?? []) {
      if (link.tourId === tourId) {
        assignedLinkIdByLocationId.set(link.locationId, link.id);
      }
      if (matchingTourIds.has(link.tourId)) {
        locationsWithMatchingTour.add(link.locationId);
      }
    }
  }

  return data.collectionLocations.map((location) => ({
    id: location.id,
    label: formatCollectionLocationLabel(pt, data, location),
    regionId: location.regionId ?? '',
    regionName: findRegionName(data.regions, location.regionId) ?? '',
    cityId: location.cityId,
    cityName: findCityName(data.cities, location.cityId),
    streetId: location.streetId ?? '',
    streetName: findStreetName(data.streets, location.streetId) ?? '',
    houseNumberId: location.houseNumberId ?? '',
    houseNumberName: findHouseNumberValue(data.houseNumbers, location.houseNumberId) ?? '',
    assignedLinkId: assignedLinkIdByLocationId.get(location.id),
    hasMatchingOtherTour: locationsWithMatchingTour.has(location.id),
  }));
};

export const resolveTourAssignmentItems = (
  pt: (key: string) => string,
  data: WasteManagementMasterDataOverview | null,
  tour: WasteTourRecord
): readonly {
  id: string;
  label: string;
}[] =>
  !data
    ? []
    : (data.locationTourLinks ?? [])
        .filter((link: WasteLocationTourLinkRecord) => link.tourId === tour.id)
        .flatMap((link) => {
          const location = data.collectionLocations.find((entry) => entry.id === link.locationId);
          if (!location) {
            return [];
          }
          return [
            {
              id: link.id,
              label: formatCollectionLocationLabel(pt, data, location),
            },
          ];
        });
