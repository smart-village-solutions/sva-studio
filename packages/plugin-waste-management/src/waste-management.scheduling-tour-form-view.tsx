import { useNavigate } from '@tanstack/react-router';
import { formatCalendarDate, usePluginTranslation } from '@sva/plugin-sdk';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
} from '@sva/studio-ui-react';

import { useWasteSchedulingViewModel } from './use-waste-scheduling-view-model.js';
import { WasteSchedulingFormContent } from './waste-management.scheduling-form-content.js';
import { calculateTourOccurrenceEntriesForYearInternal } from './waste-management.tours.presentation.calendar.js';
import type { WasteManagementSearchParams } from './search-params.js';

type WasteViewModel = ReturnType<typeof useWasteSchedulingViewModel>;

const resolveRestoredDate = (controller: WasteViewModel): string | undefined => {
  const { tourShiftForm, overview, availableTours } = controller;
  const tour = availableTours.find((item) => item.id === tourShiftForm.tourId);
  if (!tour || !overview || tourShiftForm.actualDate !== null) return undefined;
  const origin = tourShiftForm.originalDate;
  const originYear = Number(origin.slice(0, 4));
  const schedule = {
    ...overview,
    tourDateShifts: overview.tourDateShifts.filter((shift) => shift.id !== tourShiftForm.id),
  };
  for (const year of [originYear, originYear + 1]) {
    const restored = calculateTourOccurrenceEntriesForYearInternal(tour, year, schedule).find(
      (entry) => entry.origins.includes(origin)
    );
    if (restored) return formatCalendarDate(restored.date) ?? restored.date;
  }
  return undefined;
};

export const WasteSchedulingTourFormView = ({
  controller,
  search,
}: {
  readonly controller: WasteViewModel;
  readonly search: WasteManagementSearchParams;
}) => {
  const navigate = useNavigate();
  const pt = usePluginTranslation('wasteManagement');
  const restoredDate = resolveRestoredDate(controller);
  const restoreAction =
    controller.tourShiftForm.actualDate === null ? (
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="secondary" disabled={controller.saving}>
            {pt('scheduling.tour.actions.restore')}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pt('scheduling.tour.actions.restore')}</AlertDialogTitle>
            <AlertDialogDescription>
              {restoredDate
                ? pt('scheduling.tour.dialog.restoreDate', { date: restoredDate })
                : pt('scheduling.tour.dialog.restoreDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{pt('scheduling.tour.actions.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="primary"
              onClick={() => void controller.onRestoreTourPickup()}
            >
              {pt('scheduling.tour.actions.restore')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    ) : null;

  return (
    <WasteSchedulingFormContent
      variant="tour"
      mode="edit"
      form={controller.tourShiftForm}
      tours={controller.availableTours}
      saving={controller.saving}
      message={controller.message}
      restoreAction={restoreAction}
      onChange={(patch) => controller.setTourShiftForm((current) => ({ ...current, ...patch }))}
      onCancel={() => {
        controller.setDialogOpen(false);
        controller.resetTourShiftForm();
        controller.setMessage(null);
        void navigate({
          to: '/plugins/waste-management',
          search: {
            ...search,
            schedulingView: 'list',
            schedulingEntryType: undefined,
            schedulingEntryId: undefined,
          },
        });
      }}
      onSubmit={(event) => controller.onSubmitTourShift(event, 'edit')}
    />
  );
};
