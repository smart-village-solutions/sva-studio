import type { WastePageSize } from './pagination-search-params.js';
import type {
  WasteCityRecord,
  WasteCollectionLocationRecord,
  WasteHouseNumberRecord,
  WasteLocationTourLinkRecord,
  WasteRegionRecord,
  WasteStreetRecord,
  WasteTourRecord,
  WasteCollectionLocationSortDirection,
  WasteCollectionLocationSortMode,
} from '@sva/waste-management-contracts';
import type { WasteManagementSearchParams } from './search-params.js';

export type LocationCoverageTableView = {
  readonly toolbar: import('react').ReactNode;
  readonly rows: import('react').ReactNode;
  readonly footer: import('react').ReactNode;
};

export type WasteMasterDataLocationsTableProps = {
  readonly coverageView?: LocationCoverageTableView;
  readonly search?: WasteManagementSearchParams;
  readonly onQueryChange?: (query: string) => void;
  readonly onResetFilters?: () => void;
  readonly onApplyFilters?: (patch: Partial<WasteManagementSearchParams>) => void;
  readonly tools?: import('react').ReactNode;
  readonly regions: readonly WasteRegionRecord[];
  readonly cities: readonly WasteCityRecord[];
  readonly streets: readonly WasteStreetRecord[];
  readonly houseNumbers: readonly WasteHouseNumberRecord[];
  readonly collectionLocations: readonly WasteCollectionLocationRecord[];
  readonly locationTourLinks: readonly WasteLocationTourLinkRecord[];
  readonly selectedLocationIds: readonly string[];
  readonly allFilteredLocationsSelected: boolean;
  readonly selectedCollectionLocationsCount: number;
  readonly hiddenSelectedLocationsCount?: number;
  readonly matchingSelectedLocationsCount?: number;
  readonly availableTours: readonly WasteTourRecord[];
  readonly locationYear?: number;
  readonly locationTourStatus?: WasteManagementSearchParams['locationTourStatus'];
  readonly page: number;
  readonly pageSize: WastePageSize;
  readonly pageCount: number;
  readonly totalItems: number;
  readonly sortMode: WasteCollectionLocationSortMode;
  readonly sortDirection: WasteCollectionLocationSortDirection;
  readonly onPageChange: (page: number) => void;
  readonly onPageSizeChange: (pageSize: WastePageSize) => void;
  readonly onToggleSelectAll: (checked: boolean) => void;
  readonly onToggleLocation: (locationId: string, checked: boolean) => void;
  readonly onOpenCreateRegion: () => void;
  readonly onOpenCreateCity: () => void;
  readonly onOpenCreateStreet: () => void;
  readonly onOpenCreateHouseNumber: () => void;
  readonly onOpenCreateLocation: () => void;
  readonly onOpenBulkAssignments: () => void;
  readonly onCopyLocation: (location: WasteCollectionLocationRecord) => void;
  readonly onDeleteLocation: (location: WasteCollectionLocationRecord) => Promise<void>;
  readonly onDeleteLocations: (locationIds: readonly string[]) => Promise<void>;
  readonly onOpenEditLocation: (location: WasteCollectionLocationRecord) => void;
  readonly onOpenEditTour?: (tourId: string) => void;
  readonly getLocationLabel: (location: WasteCollectionLocationRecord) => string;
};
export type WasteMasterDataLocationsTableMaps = {
  readonly regionsById: ReadonlyMap<string, WasteRegionRecord>;
  readonly citiesById: ReadonlyMap<string, WasteCityRecord>;
  readonly streetsById: ReadonlyMap<string, WasteStreetRecord>;
  readonly houseNumbersById: ReadonlyMap<string, WasteHouseNumberRecord>;
  readonly toursById: ReadonlyMap<string, WasteTourRecord>;
  readonly locationYear?: number;
  readonly locationTourStatus?: WasteManagementSearchParams['locationTourStatus'];
  readonly locationTourNamesByLocationId: ReadonlyMap<string, readonly string[]>;
  readonly locationToursByLocationId: ReadonlyMap<string, readonly WasteTourRecord[]>;
};
