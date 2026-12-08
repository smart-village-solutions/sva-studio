import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { formatCalendarDate, usePluginTranslation } from '@sva/plugin-sdk';
import { Button } from '@sva/studio-ui-react';

import type { useWasteToursViewModel } from './use-waste-tours-view-model.js';
import { WasteTourDiscardDialog } from './waste-management.tours-assignments-page.js';
import { WasteToursFormContent } from './waste-management.tours-form-content.js';
import {
  toTourAssignmentsSearch,
  toToursListSearch,
} from './waste-management.tours-list-view.navigation.js';
import type { WasteManagementSearchParams } from './search-params.js';
import { mapTourWithPickupDatesToForm } from './waste-management.tours.shared.js';

type WasteViewModel = ReturnType<typeof useWasteToursViewModel>;

const renderTourReviewAction = (
  controller: WasteViewModel,
  tourId: string | undefined,
  canManageTours: boolean,
  hasUnsavedChanges: boolean,
  pt: ReturnType<typeof usePluginTranslation>
) => {
  const tour = controller.selectedTour;
  if (!tour || tour.id !== tourId) return null;

  const reviewedOn = tour.reviewedOn;
  if (reviewedOn) {
    return (
      <time dateTime={reviewedOn} className="text-sm text-muted-foreground">
        {pt('tours.actions.reviewedOn', { value: formatCalendarDate(reviewedOn) ?? reviewedOn })}
      </time>
    );
  }
  if (!canManageTours) return null;

  const reviewDisabledHint = hasUnsavedChanges ? pt('tours.actions.saveBeforeReview') : undefined;

  const markReviewed = async () => {
    const result = await controller.onUpdateTourStatusBulk({ tourIds: [tour.id], review: 'today' });
    if (!result.ok) {
      const errorKeys = {
        forbidden: 'tours.messages.saveForbidden',
        refresh: 'tours.bulkStatusDialog.reviewRefreshError',
        write: 'tours.bulkStatusDialog.reviewError',
      } as const;
      controller.setMessage({ kind: 'error', text: pt(errorKeys[result.reason]) });
    }
  };

  return (
    <Button
      type="button"
      variant="secondary"
      disabled={controller.saving}
      aria-disabled={hasUnsavedChanges || undefined}
      title={reviewDisabledHint}
      aria-description={reviewDisabledHint}
      onClick={hasUnsavedChanges ? undefined : () => void markReviewed()}
    >
      {pt('tours.actions.markReviewed')}
    </Button>
  );
};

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
  const [discardRequested, setDiscardRequested] = useState(false);
  const savedForm =
    assignmentTourId && controller.selectedTour?.id === assignmentTourId
      ? mapTourWithPickupDatesToForm(
          controller.selectedTour,
          controller.schedulingOverview?.locationTourPickupDates ?? []
        )
      : undefined;
  const hasUnsavedChanges = Boolean(
    savedForm && JSON.stringify(controller.tourForm) !== JSON.stringify(savedForm)
  );
  const duplicateSourceTour =
    search.duplicateFromTourId && search.toursView !== 'edit'
      ? controller.overview?.tours.find((tour) => tour.id === search.duplicateFromTourId)
      : undefined;

  return (
    <>
      <WasteToursFormContent
        mode={search.toursView === 'edit' ? 'edit' : 'create'}
        form={controller.tourForm}
        fractions={controller.availableFractions}
        locations={controller.locationOptions}
        customRecurrencePresets={controller.customRecurrencePresets}
        showDuplicationHint={search.toursView !== 'edit' && Boolean(search.duplicateFromTourId)}
        duplicateFromTourName={duplicateSourceTour?.name}
        saving={controller.saving}
        hasUnsavedChanges={hasUnsavedChanges}
        message={controller.message}
        reviewAction={renderTourReviewAction(
          controller,
          assignmentTourId,
          canManageTours,
          hasUnsavedChanges,
          pt
        )}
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
          if (hasUnsavedChanges) {
            setDiscardRequested(true);
            return;
          }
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
      {assignmentTourId && savedForm ? (
        <WasteTourDiscardDialog
          tourId={assignmentTourId}
          view="edit"
          hasChanges={hasUnsavedChanges}
          saving={controller.saving}
          discardRequested={discardRequested}
          onKeepEditing={() => setDiscardRequested(false)}
          onDiscard={() => {
            controller.setTourForm(savedForm);
            controller.setMessage(null);
            setDiscardRequested(false);
          }}
        />
      ) : null}
    </>
  );
};
