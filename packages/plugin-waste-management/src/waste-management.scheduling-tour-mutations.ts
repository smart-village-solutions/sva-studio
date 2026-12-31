import { startTransition, type FormEvent } from 'react';

import {
  createWasteManagementTourDateShift,
  deleteWasteManagementTourDateShift,
  updateWasteManagementTourDateShift,
} from './waste-management.api.js';
import { resolveApiErrorCode } from './waste-management.page.support.js';
import {
  toCreateTourDateShiftInput,
  toUpdateTourDateShiftInput,
} from './waste-management.scheduling.shared.js';
import type { WasteSchedulingState } from './use-waste-scheduling-state.js';

type Translate = (key: string, variables?: Readonly<Record<string, string | number>>) => string;

const findExistingShift = (state: WasteSchedulingState) => {
  const form = state.tourShiftForm;
  return form.actualDate !== null &&
    form.expectedActualDate &&
    form.expectedActualDate !== form.originalDate
    ? state.overview?.tourDateShifts.find(
        (shift) =>
          shift.tourId === form.tourId &&
          shift.hasYear === form.hasYear &&
          shift.originalDate === form.originalDate &&
          shift.actualDate !== null
      )
    : undefined;
};

export const createWasteSchedulingTourMutationHandlers = ({
  state,
  pt,
  loadOverview,
}: {
  readonly state: WasteSchedulingState;
  readonly pt: Translate;
  readonly loadOverview: (active?: boolean) => Promise<void>;
}) => ({
  onSubmitTourShift: async (event: FormEvent<HTMLFormElement>, mode = state.dialogMode) => {
    event.preventDefault();
    state.setSaving(true);
    state.setMessage(null);
    state.setLastOutcome(null);
    try {
      const form = state.tourShiftForm;
      const existingShift = mode === 'create' ? findExistingShift(state) : undefined;
      if (mode === 'create' && !existingShift) {
        await createWasteManagementTourDateShift(toCreateTourDateShiftInput(form));
      } else {
        await updateWasteManagementTourDateShift(
          existingShift?.id ?? form.id,
          toUpdateTourDateShiftInput(form)
        );
      }
      await loadOverview(true);
      startTransition(() => {
        state.setDialogOpen(false);
        state.setLastOutcome(mode === 'create' ? 'create-success' : 'update-success');
        state.setMessage({
          kind: 'success',
          text:
            state.tourShiftForm.actualDate === null
              ? pt('scheduling.tour.messages.cancellationSaved')
              : mode === 'create'
                ? pt('scheduling.tour.messages.createSuccess')
                : pt('scheduling.tour.messages.updateSuccess'),
        });
      });
    } catch (saveError) {
      const code = resolveApiErrorCode(saveError);
      state.setMessage({
        kind: 'error',
        text:
          code === 'forbidden'
            ? pt('scheduling.tour.messages.saveForbidden')
            : code === 'conflict'
              ? pt(
                  state.tourShiftForm.actualDate === null
                    ? 'scheduling.tour.messages.cancellationConflict'
                    : 'scheduling.tour.messages.saveConflict'
                )
              : pt('scheduling.tour.messages.saveError'),
      });
    } finally {
      state.setSaving(false);
    }
  },
  onRestoreTourPickup: async () => {
    state.setSaving(true);
    state.setMessage(null);
    state.setLastOutcome(null);
    try {
      await deleteWasteManagementTourDateShift(state.tourShiftForm.id);
      await loadOverview(true);
      state.setLastOutcome('restore-success');
      state.setMessage({
        kind: 'success',
        text: pt('scheduling.tour.messages.cancellationRestored'),
      });
    } catch {
      state.setMessage({ kind: 'error', text: pt('scheduling.tour.messages.restoreError') });
    } finally {
      state.setSaving(false);
    }
  },
});
