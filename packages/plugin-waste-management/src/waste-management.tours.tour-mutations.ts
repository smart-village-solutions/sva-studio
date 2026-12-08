import { startTransition, type FormEvent } from 'react';
import {
  createWasteManagementTour,
  createWasteManagementLocationTourPickupDate,
  deleteWasteManagementLocationTourPickupDate,
  updateWasteManagementLocationTourPickupDate,
  updateWasteManagementTour,
} from './waste-management.api.js';
import { resolveApiErrorCode } from './waste-management.page.support.js';
import { createWasteToursDeleteMutationHandlers } from './waste-management.tours.delete-mutations.js';
import {
  createTourDateLocationAssignmentKey,
  isCustomDatesRecurrence,
  mapTourToForm,
  normalizeTourDateLocationAssignments,
  toCreateTourInput,
  toUpdateTourInput,
} from './waste-management.tours.shared.js';
import { createUpdateTourValidityBulkHandler } from './waste-management.tours.validity-mutation.js';
import { createUpdateTourStatusBulkHandler } from './waste-management.tours.status-mutation.js';
import {
  validateTourAssignments,
  type WasteToursSubmissionContext,
} from './waste-management.tours.mutation-context.js';
import type { WasteToursState } from './use-waste-tours-state.js';

export type { WasteToursSubmissionContext } from './waste-management.tours.mutation-context.js';

const reconcileTourDateLocationAssignments = async ({
  state,
  tourId,
}: {
  readonly state: WasteToursState;
  readonly tourId: string;
}) => {
  const existingAssignments = (state.schedulingOverview?.locationTourPickupDates ?? []).filter(
    (entry) => entry.tourId === tourId
  );
  const normalizedAssignments = isCustomDatesRecurrence(state.tourForm.recurrence)
    ? normalizeTourDateLocationAssignments(
        state.tourForm.dateLocationAssignments.filter((entry) => entry.pickupDate.length > 0)
      )
    : [];

  const existingByKey = new Map(
    existingAssignments.map((entry) => [createTourDateLocationAssignmentKey(entry), entry])
  );
  const nextByKey = new Map(
    normalizedAssignments.map((entry) => [createTourDateLocationAssignmentKey(entry), entry])
  );

  const createOperations = normalizedAssignments
    .filter((entry) => !existingByKey.has(createTourDateLocationAssignmentKey(entry)))
    .map((entry) =>
      createWasteManagementLocationTourPickupDate({
        id: entry.id,
        locationId: entry.locationId,
        tourId,
        pickupDate: entry.pickupDate,
        note: entry.note,
      })
    );

  const updateOperations = normalizedAssignments.flatMap((entry) => {
    const existing = existingByKey.get(createTourDateLocationAssignmentKey(entry));
    if (!existing || (existing.note ?? '') === entry.note) {
      return [];
    }

    return [
      updateWasteManagementLocationTourPickupDate(existing.id, {
        locationId: entry.locationId,
        tourId,
        pickupDate: entry.pickupDate,
        note: entry.note,
      }),
    ];
  });

  const deleteOperations = existingAssignments.flatMap((entry) =>
    nextByKey.has(createTourDateLocationAssignmentKey(entry))
      ? []
      : [deleteWasteManagementLocationTourPickupDate(entry.id)]
  );

  await Promise.all([...createOperations, ...updateOperations, ...deleteOperations]);
  return normalizedAssignments;
};

const createSubmitTourHandler =
  ({ state, pt, loadOverview }: WasteToursSubmissionContext) =>
  async (
    event: FormEvent<HTMLFormElement>,
    mode = state.dialogMode,
    duplicateFromTourId?: string
  ) => {
    event.preventDefault();
    state.setSaving(true);
    state.setMessage(null);
    state.setLastOutcome(null);
    try {
      if (!validateTourAssignments(state, pt)) {
        return;
      }
      const savedTour =
        mode === 'create'
          ? await createWasteManagementTour(toCreateTourInput(state.tourForm, duplicateFromTourId))
          : await updateWasteManagementTour(state.tourForm.id, toUpdateTourInput(state.tourForm));
      const dateLocationAssignments = await reconcileTourDateLocationAssignments({
        state,
        tourId: savedTour.id,
      });
      await loadOverview(true);
      startTransition(() => {
        state.setSelectedTour(savedTour);
        state.setTourForm((current) =>
          current === state.tourForm
            ? { ...mapTourToForm(savedTour), dateLocationAssignments }
            : current
        );
        state.setDialogOpen(false);
        state.setLastOutcome(mode === 'create' ? 'create-success' : 'update-success');
        state.setMessage({
          kind: 'success',
          text:
            mode === 'create'
              ? pt('tours.messages.createSuccess')
              : pt('tours.messages.updateSuccess'),
        });
      });
    } catch (saveError) {
      const code = resolveApiErrorCode(saveError);
      state.setMessage({
        kind: 'error',
        text:
          code === 'forbidden'
            ? pt('tours.messages.saveForbidden')
            : pt('tours.messages.saveError'),
      });
    } finally {
      state.setSaving(false);
    }
  };

export const createWasteToursTourMutationHandlers = ({
  state,
  pt,
  loadOverview,
}: WasteToursSubmissionContext) => ({
  onSubmitTour: createSubmitTourHandler({ state, pt, loadOverview }),
  ...createWasteToursDeleteMutationHandlers({ state, pt, loadOverview }),
  onUpdateTourValidityBulk: createUpdateTourValidityBulkHandler({ state, pt, loadOverview }),
  onUpdateTourStatusBulk: createUpdateTourStatusBulkHandler({ state, pt, loadOverview }),
});
