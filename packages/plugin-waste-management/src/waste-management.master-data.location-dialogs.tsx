import type {
  CollectionLocationFormState,
  LocationTourLinkBulkFormState,
} from './waste-management.master-data.forms.js';
import type { useWasteMasterDataViewModel } from './use-waste-master-data-view-model.js';
import {
  BulkLocationAssignmentsDialog,
  CollectionLocationDialog,
} from './waste-management.master-data-location-dialogs.js';
import { filterCoverageAssignmentTours } from './waste-management.location-fraction-coverage.js';

type Controller = ReturnType<typeof useWasteMasterDataViewModel>;

export const WasteMasterDataLocationDialogs = ({
  controller,
}: {
  readonly controller: Controller;
}) => {
  const coverage = controller.bulkAssignmentsForm.coverageAssignment;
  const tours = coverage
    ? filterCoverageAssignmentTours(
        controller.availableTours,
        controller.overview?.locationTourLinks ?? [],
        coverage
      )
    : controller.availableTours;
  const locationsById = new Map(
    controller.overview?.collectionLocations.map((location) => [location.id, location])
  );
  const selectedLocations = coverage
    ? coverage.issues.flatMap(({ locationId }) => {
        const location = locationsById.get(locationId);
        return location ? [{ id: locationId, label: controller.getLocationLabel(location) }] : [];
      })
    : controller.selectedLocations;

  return (
    <>
      <CollectionLocationDialog
        open={controller.locationDialogOpen}
        mode={controller.locationDialogMode}
        form={controller.locationForm}
        regions={controller.overview?.regions ?? []}
        cities={controller.overview?.cities ?? []}
        streets={controller.overview?.streets ?? []}
        houseNumbers={controller.overview?.houseNumbers ?? []}
        saving={controller.saving}
        message={controller.locationDialogOpen ? controller.message : null}
        onOpenChange={(open) => {
          controller.setLocationDialogOpen(open);
          if (!open) controller.resetLocationForm();
        }}
        onChange={(patch) =>
          controller.setLocationForm((current: CollectionLocationFormState) => ({
            ...current,
            ...patch,
          }))
        }
        onSubmit={(values) => controller.onSubmitLocation(values)}
      />
      <BulkLocationAssignmentsDialog
        open={controller.bulkAssignmentsDialogOpen}
        form={controller.bulkAssignmentsForm}
        selectedLocationCount={coverage?.issues.length ?? controller.selectedLocationIds.length}
        selectedLocations={selectedLocations}
        tours={tours}
        saving={controller.saving}
        message={controller.bulkAssignmentsDialogOpen ? controller.message : null}
        onOpenChange={(open) => {
          controller.setBulkAssignmentsDialogOpen(open);
          if (!open) controller.resetBulkAssignmentsForm();
        }}
        onChange={(patch) =>
          controller.setBulkAssignmentsForm((current: LocationTourLinkBulkFormState) => ({
            ...current,
            ...patch,
          }))
        }
        onSubmit={controller.onSubmitBulkAssignments}
      />
    </>
  );
};
