import { useMemo, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { formatCalendarDate, usePluginTranslation } from '@sva/plugin-sdk';
import { Button, StudioNotice } from '@sva/studio-ui-react';

import type { useWasteToursViewModel } from './use-waste-tours-view-model.js';
import { WasteTourDiscardDialog } from './waste-management.tours-assignments-page.js';
import { WasteToursFormContent } from './waste-management.tours-form-content.js';
import {
  toEditTourSearch,
  toTourAssignmentsSearch,
  toToursListSearch,
} from './waste-management.tours-list-view.navigation.js';
import type { WasteManagementSearchParams } from './search-params.js';
import {
  createDefaultTourForm,
  mapTourToDuplicateForm,
  mapTourWithPickupDatesToForm,
} from './waste-management.tours.shared.js';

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

const useTourFormBaseline = (controller: WasteViewModel, search: WasteManagementSearchParams) => {
  const { selectedTour, schedulingOverview, tourForm } = controller;
  const duplicateSource = controller.overview?.tours.find(
    (tour) => tour.id === search.duplicateFromTourId
  );
  const createBaseline = useMemo(
    () => (duplicateSource ? mapTourToDuplicateForm(duplicateSource) : createDefaultTourForm()),
    [duplicateSource]
  );

  if (search.toursView === 'edit') {
    return selectedTour && selectedTour.id === search.tourId
      ? mapTourWithPickupDatesToForm(
          selectedTour,
          schedulingOverview?.locationTourPickupDates ?? []
        )
      : undefined;
  }
  if (controller.lastOutcome === 'create-success') return undefined;
  return { ...createBaseline, id: tourForm.id };
};

const useTourFormDiscard = (
  controller: WasteViewModel,
  search: WasteManagementSearchParams,
  navigate: ReturnType<typeof useNavigate>
) => {
  const [discardRequested, setDiscardRequested] = useState(false);
  const baseline = useTourFormBaseline(controller, search);
  const hasUnsavedChanges = Boolean(
    baseline && JSON.stringify(controller.tourForm) !== JSON.stringify(baseline)
  );
  const leaveForList = (discardConfirmed = false) => {
    controller.setDialogOpen(false);
    controller.resetTourForm();
    controller.setSelectedTour(null);
    controller.setLastOutcome(null);
    controller.setMessage(null);
    void navigate({
      to: '/plugins/waste-management',
      search: toToursListSearch(search),
      ...(discardConfirmed ? { ignoreBlocker: true } : {}),
    });
  };

  return {
    hasUnsavedChanges,
    discardRequested,
    onKeepEditing: () => setDiscardRequested(false),
    onCancel: () => {
      if (hasUnsavedChanges) setDiscardRequested(true);
      else leaveForList();
    },
    onDiscard: () => {
      setDiscardRequested(false);
      if (search.toursView === 'edit' && baseline) {
        controller.setTourForm(baseline);
        controller.setMessage(null);
      } else {
        leaveForList(true);
      }
    },
  };
};

const WasteTourCreatedNotice = ({
  search,
  tourId,
  onReturnToList,
}: {
  search: WasteManagementSearchParams;
  tourId: string;
  onReturnToList: () => void;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  return (
    <StudioNotice
      tone="success"
      role="status"
      focusOnMount
      title={pt('tours.messages.createSuccess')}
      actions={
        <>
          <Button asChild>
            <Link
              to="/plugins/waste-management"
              search={toEditTourSearch(search, tourId)}
            >
              {pt('tours.actions.edit')}
            </Link>
          </Button>
          <Button type="button" variant="secondary" onClick={onReturnToList}>
            {pt('tours.assignments.actions.backToList')}
          </Button>
        </>
      }
    />
  );
};

type WasteToursFormViewProps = {
  readonly controller: WasteViewModel;
  readonly search: WasteManagementSearchParams;
  readonly canManageTours?: boolean;
  readonly canManageScheduling?: boolean;
  readonly canManageAssignments?: boolean;
};

export const WasteToursFormView = ({
  controller,
  search,
  canManageTours = false,
  canManageScheduling = false,
  canManageAssignments = false,
}: WasteToursFormViewProps) => {
  const navigate = useNavigate();
  const pt = usePluginTranslation('wasteManagement');
  const mode = search.toursView === 'edit' ? 'edit' : 'create';
  const assignmentTourId = mode === 'edit' ? search.tourId : undefined;
  const discard = useTourFormDiscard(controller, search, navigate);
  const duplicateSourceTour = controller.overview?.tours.find(
    (tour) => tour.id === search.duplicateFromTourId
  );

  if (mode === 'create' && controller.lastOutcome === 'create-success' && controller.selectedTour) {
    return (
      <WasteTourCreatedNotice
        search={search}
        tourId={controller.selectedTour.id}
        onReturnToList={discard.onCancel}
      />
    );
  }

  return (
    <>
      <WasteToursFormContent
        mode={mode}
        form={controller.tourForm}
        fractions={controller.availableFractions}
        locations={controller.locationOptions}
        customRecurrencePresets={controller.customRecurrencePresets}
        showDuplicationHint={mode === 'create' && Boolean(search.duplicateFromTourId)}
        duplicateFromTourName={duplicateSourceTour?.name}
        saving={controller.saving}
        hasUnsavedChanges={discard.hasUnsavedChanges}
        message={controller.message}
        reviewAction={renderTourReviewAction(
          controller,
          assignmentTourId,
          canManageTours,
          discard.hasUnsavedChanges,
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
        onCancel={discard.onCancel}
        onSubmit={(event) => controller.onSubmitTour(event, mode, search.duplicateFromTourId)}
      />
      <WasteTourDiscardDialog
        tourId={assignmentTourId}
        duplicateFromTourId={search.duplicateFromTourId}
        view={mode}
        hasChanges={discard.hasUnsavedChanges}
        saving={controller.saving}
        discardRequested={discard.discardRequested}
        onKeepEditing={discard.onKeepEditing}
        onDiscard={discard.onDiscard}
      />
    </>
  );
};
