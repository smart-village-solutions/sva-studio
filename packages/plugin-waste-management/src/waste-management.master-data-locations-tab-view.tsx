import { Activity, useEffect, useState } from 'react';
import { useWasteMasterDataViewModel } from './use-waste-master-data-view-model.js';
import { WasteMasterDataLocationFormContent } from './waste-management.master-data-location-form-content.js';
import { useWasteLocationsTabNavigation } from './waste-management.master-data-locations-tab-view.helpers.js';
import { WasteMasterDataLocationsWorkspace } from './waste-management.master-data-locations-workspace.js';
import type { WasteManagementSearchParams } from './search-params.js';
import type { CoverageAssignment } from './waste-management.location-fraction-coverage.js';

type WasteViewModel = ReturnType<typeof useWasteMasterDataViewModel>;
type WasteMasterDataLocationsTabViewProps = {
  readonly controller: WasteViewModel;
  readonly search: WasteManagementSearchParams;
  readonly formResetRevision?: number;
};

const WasteMasterDataLocationFormView = ({
  controller,
  search,
  formResetRevision,
  onCancel,
  coverageAssignment,
}: WasteMasterDataLocationsTabViewProps & {
  readonly onCancel: () => void;
  readonly coverageAssignment?: CoverageAssignment;
}) => (
  <WasteMasterDataLocationFormContent
    mode={search.locationsView === 'edit' ? 'edit' : 'create'}
    form={controller.locationForm}
    resetRevision={search.locationsView === 'edit' ? formResetRevision : 0}
    regions={controller.overview?.regions ?? []}
    cities={controller.overview?.cities ?? []}
    streets={controller.overview?.streets ?? []}
    houseNumbers={controller.overview?.houseNumbers ?? []}
    fractions={controller.overview?.fractions ?? []}
    availableTours={controller.availableTours}
    locationTourLinks={controller.overview?.locationTourLinks ?? []}
    saving={controller.saving}
    assignmentOverviewRefreshing={controller.overviewRefreshing}
    coverageAssignment={coverageAssignment}
    onChange={(patch) => controller.setLocationForm((current) => ({ ...current, ...patch }))}
    onCancel={onCancel}
    onSubmit={(values, cityPostalCodeUpdate) =>
      controller.onSubmitLocation(
        values,
        search.locationsView === 'edit' ? 'edit' : 'create',
        cityPostalCodeUpdate
      )
    }
    onReloadAssignments={controller.reloadLocationAssignmentLinks}
  />
);

export const WasteMasterDataLocationsTabView = ({
  controller,
  search,
  formResetRevision,
}: WasteMasterDataLocationsTabViewProps) => {
  const navigation = useWasteLocationsTabNavigation(controller, search);
  const [coverageAssignment, setCoverageAssignment] = useState<CoverageAssignment>();
  useEffect(() => {
    setCoverageAssignment((assignment) =>
      search.locationsView === 'edit' &&
      assignment?.issues[0]?.locationId === search.collectionLocationId
        ? assignment
        : undefined
    );
  }, [search.collectionLocationId, search.locationsView]);

  return (
    <>
      {search.locationsView !== 'list' ? (
        <WasteMasterDataLocationFormView
          controller={controller}
          search={search}
          formResetRevision={formResetRevision}
          onCancel={navigation.toList}
          coverageAssignment={
            coverageAssignment?.issues[0]?.locationId === search.collectionLocationId
              ? coverageAssignment
              : undefined
          }
        />
      ) : null}
      <Activity mode={search.locationsView === 'list' ? 'visible' : 'hidden'}>
        <WasteMasterDataLocationsWorkspace
          search={search}
          onQueryChange={navigation.setQuery}
          onResetFilters={navigation.resetFilters}
          onApplyFilters={navigation.applyFilters}
          fractions={controller.locationCoverageFractions}
          fractionsStatus={controller.locationCoverageFractionsStatus}
          toursStatus={controller.locationCoverageToursStatus}
          auditCollectionLocations={controller.overview?.collectionLocations ?? []}
          auditCities={controller.overview?.cities}
          auditRegions={controller.overview?.regions}
          regions={controller.overview?.regions ?? []}
          cities={controller.overview?.cities ?? []}
          streets={controller.overview?.streets ?? []}
          houseNumbers={controller.overview?.houseNumbers ?? []}
          collectionLocations={controller.filteredCollectionLocations}
          locationTourLinks={controller.overview?.locationTourLinks ?? []}
          selectedLocationIds={controller.selectedLocationIds}
          allFilteredLocationsSelected={controller.allFilteredLocationsSelected}
          selectedCollectionLocationsCount={controller.selectedLocationIds.length}
          hiddenSelectedLocationsCount={controller.hiddenSelectedLocationsCount}
          matchingSelectedLocationsCount={controller.matchingSelectedLocationsCount}
          availableTours={controller.availableTours}
          locationYear={search.locationYear}
          locationTourStatus={search.locationTourStatus}
          page={search.page}
          pageSize={search.pageSize}
          pageCount={controller.collectionLocationPage?.pageCount ?? 0}
          totalItems={controller.collectionLocationPage?.total ?? 0}
          pageResponseReceived={controller.collectionLocationPage !== null}
          sortMode={search.locationSortMode}
          sortDirection={search.locationSortDirection}
          onPageChange={navigation.setPage}
          onSyncPageChange={navigation.syncPage}
          onPageSizeChange={navigation.setPageSize}
          onToggleSelectAll={controller.toggleSelectAllFilteredLocations}
          onToggleLocation={controller.toggleLocationSelection}
          onOpenCreateRegion={controller.openCreateRegionDialog}
          onOpenCreateCity={controller.openCreateCityDialog}
          onOpenCreateStreet={controller.openCreateStreetDialog}
          onOpenCreateHouseNumber={controller.openCreateHouseNumberDialog}
          onOpenCreateLocation={navigation.toCreate}
          onOpenEditRegion={controller.openEditRegionDialog}
          onOpenEditCity={controller.openEditCityDialog}
          onOpenEditStreet={controller.openEditStreetDialog}
          onOpenEditHouseNumber={controller.openEditHouseNumberDialog}
          onOpenBulkAssignments={controller.openBulkAssignmentsDialog}
          onCopyLocation={navigation.toCopy}
          onDeleteLocation={controller.onDeleteLocation}
          onDeleteLocations={controller.onDeleteLocations}
          onOpenEditLocation={(location, assignment) => {
            setCoverageAssignment(assignment);
            navigation.toEdit(location);
          }}
          onOpenEditTour={navigation.toEditTour}
          getLocationLabel={controller.getLocationLabel}
        />
      </Activity>
    </>
  );
};
