import { useNavigate } from '@tanstack/react-router';
import { usePluginTranslation } from '@sva/plugin-sdk';

import { useWasteToursViewModel } from './use-waste-tours-view-model.js';
import { WasteToursFormContent } from './waste-management.tours-form-content.js';
import {
  toTourAssignmentsSearch,
  toToursListSearch,
} from './waste-management.tours-list-view.navigation.js';
import type { WasteManagementSearchParams } from './search-params.js';
import { mapTourWithPickupDatesToForm } from './waste-management.tours.shared.js';

type WasteViewModel = ReturnType<typeof useWasteToursViewModel>;

export const WasteToursFormView = ({
  controller,
  search,
  canManageTours = false,
  canManageScheduling = false,
  canManageAssignments = false,
}: {
  readonly controller: WasteViewModel;
  readonly search: WasteManagementSearchParams;
  readonly canManageTours?: boolean;
  readonly canManageScheduling?: boolean;
  readonly canManageAssignments?: boolean;
}) => {
  const navigate = useNavigate();
  const pt = usePluginTranslation('wasteManagement');
  const assignmentTourId = search.toursView === 'edit' ? search.tourId : undefined;
  const reviewTour =
    canManageTours && controller.selectedTour?.id === assignmentTourId
      ? controller.selectedTour
      : null;
  const hasUnsavedChanges =
    reviewTour !== null &&
    JSON.stringify(controller.tourForm) !==
      JSON.stringify(
        mapTourWithPickupDatesToForm(
          reviewTour,
          controller.schedulingOverview?.locationTourPickupDates ?? []
        )
      );

  const markReviewed = async (tourId: string) => {
    if (hasUnsavedChanges || controller.saving) return;
    const result = await controller.onUpdateTourStatusBulk({ tourIds: [tourId], review: 'today' });
    if (!result.ok) {
      const errorKeys = {
        forbidden: 'tours.messages.saveForbidden',
        refresh: 'tours.bulkStatusDialog.reviewRefreshError',
        write: 'tours.bulkStatusDialog.reviewError',
      } as const;
      controller.setMessage({ kind: 'error', text: pt(errorKeys[result.reason]) });
    }
  };
  const duplicateSourceTour =
    search.duplicateFromTourId && search.toursView !== 'edit'
      ? controller.overview?.tours.find((tour) => tour.id === search.duplicateFromTourId)
      : undefined;

  return (
    <WasteToursFormContent
      mode={search.toursView === 'edit' ? 'edit' : 'create'}
      form={controller.tourForm}
      fractions={controller.availableFractions}
      locations={controller.locationOptions}
      customRecurrencePresets={controller.customRecurrencePresets}
      showDuplicationHint={search.toursView !== 'edit' && Boolean(search.duplicateFromTourId)}
      duplicateFromTourName={duplicateSourceTour?.name}
      saving={controller.saving}
      message={controller.message}
      reviewDisabled={hasUnsavedChanges}
      onMarkReviewed={reviewTour ? () => void markReviewed(reviewTour.id) : undefined}
      persistedTour={controller.selectedTour ?? undefined}
      assignmentContextLoading={controller.assignmentContextLoading}
      onOpenAssignments={
        canManageAssignments && assignmentTourId
          ? () =>
              void navigate({
                to: '/plugins/waste-management',
                search: toTourAssignmentsSearch(search, assignmentTourId),
              })
          : undefined
      }
      onOpenCalendar={() => {
        if (controller.selectedTour) void controller.openCalendar(controller.selectedTour);
      }}
      search={search}
      canManageScheduling={canManageScheduling}
      onChange={(patch) => controller.setTourForm((current) => ({ ...current, ...patch }))}
      onCancel={() => {
        controller.setDialogOpen(false);
        controller.resetTourForm();
        controller.setSelectedTour(null);
        controller.setMessage(null);
        void navigate({
          to: '/plugins/waste-management',
          search: toToursListSearch(search),
        });
      }}
      onSubmit={(event) =>
        controller.onSubmitTour(
          event,
          search.toursView === 'edit' ? 'edit' : 'create',
          search.toursView === 'edit' ? undefined : search.duplicateFromTourId
        )
      }
    />
  );
};
