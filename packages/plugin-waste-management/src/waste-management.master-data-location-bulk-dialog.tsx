import type { WasteTourRecord } from '@sva/waste-management-contracts';
import { usePluginTranslation } from '@sva/plugin-sdk';
import {
  Badge,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Select,
  StudioField,
  StudioFieldGroup,
} from '@sva/studio-ui-react';
import { IconX } from '@tabler/icons-react';
import { useRef, type FormEvent } from 'react';

import type { LocationTourLinkBulkFormState } from './waste-management.master-data.forms.js';
import { StatusNotice, type StatusMessage } from './waste-management.page.support.js';
import { WastePendingSaveButton } from './waste-management.pending-save-button.js';
import { formatTourSelectionLabel } from './waste-management.tours.presentation.js';

type BulkDialogProps = {
  readonly open: boolean;
  readonly form: LocationTourLinkBulkFormState;
  readonly selectedLocationCount: number;
  readonly selectedLocations: readonly { id: string; label: string }[];
  readonly tours: readonly WasteTourRecord[];
  readonly saving: boolean;
  readonly message: StatusMessage | null;
  readonly onOpenChange: (open: boolean) => void;
  readonly onChange: (patch: Partial<LocationTourLinkBulkFormState>) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

const SelectedLocationsSummary = ({
  locations,
}: Readonly<{ locations: BulkDialogProps['selectedLocations'] }>) => {
  const pt = usePluginTranslation('wasteManagement');
  return (
    <div className="space-y-2 rounded-md border border-border-subtle p-3">
      <p className="text-sm font-medium">
        {pt('masterData.collectionLocations.bulk.selectedTitle')}
      </p>
      <div className="flex flex-wrap gap-2">
        {locations.map((location) => (
          <Badge key={location.id} variant="outline">
            {location.label}
          </Badge>
        ))}
      </div>
    </div>
  );
};

const BulkAssignmentHeader = ({
  saving,
  selectedLocationCount,
}: Pick<BulkDialogProps, 'saving' | 'selectedLocationCount'>) => {
  const pt = usePluginTranslation('wasteManagement');
  return (
    <>
      <DialogClose asChild>
        <Button
          type="button"
          variant="tertiary"
          size="icon"
          className="absolute right-4 top-4"
          aria-label={pt('masterData.locationsWorkspace.coverage.close')}
          disabled={saving}
        >
          <IconX aria-hidden="true" className="h-4 w-4" />
        </Button>
      </DialogClose>
      <DialogHeader className="pr-10">
        <DialogTitle>{pt('masterData.collectionLocations.bulk.dialog.title')}</DialogTitle>
        <DialogDescription>
          {pt('masterData.collectionLocations.bulk.dialog.description', {
            value: selectedLocationCount,
          })}
        </DialogDescription>
      </DialogHeader>
    </>
  );
};

const BulkAssignmentFields = ({
  form,
  tours,
  selectedLocations,
  message,
  onChange,
}: Pick<BulkDialogProps, 'form' | 'tours' | 'selectedLocations' | 'message' | 'onChange'>) => {
  const pt = usePluginTranslation('wasteManagement');
  return (
    <div
      role="region"
      aria-label={pt('masterData.collectionLocations.bulk.selectedTitle')}
      tabIndex={0}
      className="min-h-0 flex-1 space-y-4 overflow-y-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <StatusNotice message={message} />
      <StudioFieldGroup>
        <StudioField
          id="waste-bulk-tour-link-tour-id"
          label={pt('masterData.collectionLocations.bulk.fields.tourId')}
        >
          <Select
            id="waste-bulk-tour-link-tour-id"
            value={form.tourId}
            onChange={(event) => onChange({ tourId: event.target.value })}
          >
            <option value="">{pt('masterData.collectionLocations.bulk.fields.tourUnset')}</option>
            {tours.map((tour) => (
              <option key={tour.id} value={tour.id}>
                {formatTourSelectionLabel(pt, tour)}
              </option>
            ))}
          </Select>
        </StudioField>
      </StudioFieldGroup>
      <SelectedLocationsSummary locations={selectedLocations} />
      {form.coverageAssignment && tours.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {pt('masterData.locationsWorkspace.coverage.noMatchingTours')}
        </p>
      ) : null}
    </div>
  );
};

export const BulkLocationAssignmentsDialog = ({
  open,
  form,
  selectedLocationCount,
  selectedLocations,
  tours,
  saving,
  message,
  onOpenChange,
  onChange,
  onSubmit,
}: BulkDialogProps) => {
  const pt = usePluginTranslation('wasteManagement');
  const returnFocus = useRef<HTMLElement | null>(null);
  const submitLabel = saving
    ? pt('masterData.collectionLocations.bulk.actions.saving')
    : pt('masterData.collectionLocations.bulk.actions.assign');
  const missingCoverageTour =
    Boolean(form.coverageAssignment) && !tours.some(({ id }) => id === form.tourId);

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !saving && onOpenChange(nextOpen)}>
      <DialogContent
        className="flex max-h-[90dvh] flex-col overflow-hidden"
        onOpenAutoFocus={() => {
          returnFocus.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          const target = returnFocus.current?.isConnected
            ? returnFocus.current
            : document.getElementById('waste-location-coverage-fraction');
          if (target) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <BulkAssignmentHeader saving={saving} selectedLocationCount={selectedLocationCount} />
        <form className="flex min-h-0 flex-1 flex-col gap-4" onSubmit={onSubmit}>
          <BulkAssignmentFields
            form={form}
            tours={tours}
            selectedLocations={selectedLocations}
            message={message}
            onChange={onChange}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              {pt('masterData.collectionLocations.bulk.actions.cancel')}
            </Button>
            <WastePendingSaveButton
              type="submit"
              saving={saving}
              disabled={selectedLocationCount === 0 || missingCoverageTour}
              label={submitLabel}
            />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
