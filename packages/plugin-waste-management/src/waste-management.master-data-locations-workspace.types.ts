import type { WastePageSize } from './pagination-search-params.js';
import type {
  WasteCityRecord,
  WasteCollectionLocationRecord,
  WasteFractionRecord,
  WasteHouseNumberRecord,
  WasteLocationTourLinkRecord,
  WasteRegionRecord,
  WasteStreetRecord,
  WasteTourRecord,
  WasteCollectionLocationSortDirection,
  WasteCollectionLocationSortMode,
} from '@sva/waste-management-contracts';
import type {
  CoverageAssignment,
  CoverageSaveOutcome,
  CoverageTourChoices,
} from './waste-management.location-fraction-coverage.js';
import type { LocationCoverageTableView } from './waste-management.master-data-locations-table.types.js';
import type { WasteManagementSearchParams } from './search-params.js';
import type { WasteLocationCoverageDataStatus } from './use-waste-master-data-state.js';

export type WasteMasterDataLocationsWorkspaceProps = {
  readonly search?: WasteManagementSearchParams;
  readonly onQueryChange?: (query: string) => void;
  readonly onResetFilters?: () => void;
  readonly onApplyFilters?: (patch: Partial<WasteManagementSearchParams>) => void;
  readonly tools?: import('react').ReactNode;
  readonly coverageView?: LocationCoverageTableView;
  readonly coverageContextKey?: string | null;
  readonly savingCoverage?: boolean;
  readonly onSaveCoverageAssignments?: (
    coverage: CoverageAssignment,
    choices: CoverageTourChoices,
    contextKey: string
  ) => Promise<CoverageSaveOutcome>;
  readonly fractions?: readonly WasteFractionRecord[];
  readonly fractionsStatus?: WasteLocationCoverageDataStatus;
  readonly toursStatus?: WasteLocationCoverageDataStatus;
  readonly auditCollectionLocations?: readonly WasteCollectionLocationRecord[];
  readonly auditCities?: readonly WasteCityRecord[];
  readonly auditRegions?: readonly WasteRegionRecord[];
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
  readonly pageResponseReceived?: boolean;
  readonly sortMode: WasteCollectionLocationSortMode;
  readonly sortDirection: WasteCollectionLocationSortDirection;
  readonly onPageChange: (page: number) => void;
  readonly onSyncPageChange?: (page: number) => void;
  readonly onPageSizeChange: (pageSize: WastePageSize) => void;
  readonly onToggleSelectAll: (checked: boolean) => void;
  readonly onToggleLocation: (locationId: string, checked: boolean) => void;
  readonly onOpenCreateRegion: () => void;
  readonly onOpenCreateCity: () => void;
  readonly onOpenCreateStreet: () => void;
  readonly onOpenCreateHouseNumber: () => void;
  readonly onOpenCreateLocation: () => void;
  readonly onOpenEditRegion: (region: WasteRegionRecord) => void;
  readonly onOpenEditCity: (city: WasteCityRecord) => void;
  readonly onOpenEditStreet: (street: WasteStreetRecord) => void;
  readonly onOpenEditHouseNumber: (houseNumber: WasteHouseNumberRecord) => void;
  readonly onCopyLocation: (location: WasteCollectionLocationRecord) => void;
  readonly onDeleteLocation: (location: WasteCollectionLocationRecord) => Promise<void>;
  readonly onDeleteLocations: (locationIds: readonly string[]) => Promise<void>;
  readonly onOpenEditLocation: (
    location: WasteCollectionLocationRecord,
    coverage?: CoverageAssignment
  ) => void;
  readonly onOpenEditTour?: (tourId: string) => void;
  readonly onOpenBulkAssignments: () => void;
  readonly getLocationLabel: (location: WasteCollectionLocationRecord) => string;
};
