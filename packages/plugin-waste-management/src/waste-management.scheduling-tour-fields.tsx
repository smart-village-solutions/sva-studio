import { isWasteTourValidityApplicable } from '@sva/waste-management-contracts';
import {
  Checkbox,
  DateInput,
  Input,
  Select,
  StudioField,
  StudioFieldGroup,
  Textarea,
} from '@sva/studio-ui-react';
import type { WasteTourRecord } from '@sva/waste-management-contracts';

import {
  wasteFollowUpModeOptions,
  wasteReasonTypeOptions,
} from './waste-management.scheduling.options.js';
import type { TourDateShiftFormState } from './waste-management.scheduling.shared.js';
import { formatTourSelectionLabel } from './waste-management.tours.presentation.js';

type Translate = (key: string, variables?: Readonly<Record<string, string | number>>) => string;

const WasteSchedulingTourReasonFields = ({
  form,
  pt,
  onChange,
}: {
  readonly form: TourDateShiftFormState;
  readonly pt: Translate;
  readonly onChange: (patch: Partial<TourDateShiftFormState>) => void;
}) => (
  <>
    <StudioField id="waste-tour-shift-reason-type" label={pt('scheduling.tour.fields.reasonType')}>
      <Select
        id="waste-tour-shift-reason-type"
        value={form.reasonType}
        onChange={(event) =>
          onChange({ reasonType: event.target.value as TourDateShiftFormState['reasonType'] })
        }
      >
        <option value="">{pt('scheduling.tour.fields.reasonTypeUnset')}</option>
        {wasteReasonTypeOptions.map((reasonType) => (
          <option key={reasonType} value={reasonType}>
            {pt(`scheduling.reasonTypes.${reasonType}`)}
          </option>
        ))}
      </Select>
    </StudioField>
    <StudioField id="waste-tour-shift-reason-key" label={pt('scheduling.tour.fields.reasonKey')}>
      <Input
        id="waste-tour-shift-reason-key"
        value={form.reasonKey}
        onChange={(event) => onChange({ reasonKey: event.target.value })}
      />
    </StudioField>
    <StudioField
      id="waste-tour-shift-follow-up-mode"
      label={pt('scheduling.tour.fields.followUpMode')}
    >
      <Select
        id="waste-tour-shift-follow-up-mode"
        value={form.followUpMode}
        onChange={(event) =>
          onChange({ followUpMode: event.target.value as TourDateShiftFormState['followUpMode'] })
        }
      >
        <option value="">{pt('scheduling.tour.fields.followUpModeUnset')}</option>
        {wasteFollowUpModeOptions.map((followUpMode) => (
          <option key={followUpMode} value={followUpMode}>
            {pt(`scheduling.followUpModes.${followUpMode}`)}
          </option>
        ))}
      </Select>
    </StudioField>
    <StudioField
      id="waste-tour-shift-has-year"
      label={pt('scheduling.tour.fields.hasYear')}
      description={pt('scheduling.tour.fields.hasYearHint')}
    >
      <div className="flex items-center gap-3">
        <Checkbox
          id="waste-tour-shift-has-year"
          checked={form.hasYear}
          onChange={(event) => onChange({ hasYear: event.currentTarget.checked })}
        />
        <span className="text-sm text-muted-foreground">
          {form.hasYear ? pt('common.yes') : pt('common.no')}
        </span>
      </div>
    </StudioField>
  </>
);

type TourFieldsProps = {
  readonly form: TourDateShiftFormState;
  readonly tours: readonly WasteTourRecord[];
  readonly pt: Translate;
  readonly onChange: (patch: Partial<TourDateShiftFormState>) => void;
};

const WasteSchedulingTourEffectField = ({ form, tours, pt, onChange }: TourFieldsProps) => {
  const selectedTour = tours.find((tour) => tour.id === form.tourId);
  const canCancel = selectedTour !== undefined && isWasteTourValidityApplicable(selectedTour);
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{pt('scheduling.tour.fields.effect')}</legend>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="radio"
          name="tour-shift-effect"
          checked={form.actualDate !== null}
          onChange={() => onChange({ actualDate: '', hasYear: true })}
        />
        {pt('scheduling.tour.fields.effectShift')}
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="radio"
          name="tour-shift-effect"
          checked={form.actualDate === null}
          disabled={!canCancel}
          onChange={() =>
            onChange({
              actualDate: null,
              hasYear: true,
            })
          }
        />
        {pt('scheduling.tour.fields.effectCancel')}
      </label>
    </fieldset>
  );
};

const WasteSchedulingTourReplacementField = ({
  form,
  pt,
  onChange,
}: Omit<TourFieldsProps, 'tours'>) =>
  form.actualDate !== null ? (
    <StudioField id="waste-tour-shift-actual-date" label={pt('scheduling.tour.fields.actualDate')}>
      <DateInput
        label={pt('scheduling.tour.fields.actualDate')}
        id="waste-tour-shift-actual-date"
        value={form.actualDate}
        onValueChange={(value) => onChange({ actualDate: value })}
      />
    </StudioField>
  ) : null;

export const WasteSchedulingTourFields = ({
  form,
  tours,
  pt,
  onChange,
  mode = 'create',
}: TourFieldsProps & { readonly mode?: 'edit' | 'create' }) => {
  const effectField =
    mode === 'create' ? (
      <WasteSchedulingTourEffectField form={form} tours={tours} pt={pt} onChange={onChange} />
    ) : null;
  return (
    <StudioFieldGroup>
      {form.expectedActualDate ? effectField : null}
      <StudioField id="waste-tour-shift-tour" label={pt('scheduling.tour.fields.tourId')}>
        <Select
          id="waste-tour-shift-tour"
          value={form.tourId}
          disabled={mode === 'edit' && form.actualDate === null}
          onChange={(event) => {
            const tourId = event.target.value;
            const nextTour = tours.find((tour) => tour.id === tourId);
            onChange({
              tourId,
              expectedActualDate: undefined,
              ...(form.actualDate === null &&
              (!nextTour || !isWasteTourValidityApplicable(nextTour))
                ? { actualDate: '' }
                : {}),
            });
          }}
        >
          <option value="">{pt('scheduling.tour.fields.tourUnset')}</option>
          {tours.map((tour) => (
            <option key={tour.id} value={tour.id}>
              {formatTourSelectionLabel(pt, tour)}
            </option>
          ))}
        </Select>
      </StudioField>
      <StudioField
        id="waste-tour-shift-original-date"
        label={pt('scheduling.tour.fields.originalDate')}
      >
        <DateInput
          label={pt('scheduling.tour.fields.originalDate')}
          id="waste-tour-shift-original-date"
          value={form.originalDate}
          disabled={mode === 'edit' && form.actualDate === null}
          onValueChange={(value) =>
            onChange({ originalDate: value, expectedActualDate: undefined })
          }
        />
      </StudioField>
      {!form.expectedActualDate ? effectField : null}
      <WasteSchedulingTourReplacementField form={form} pt={pt} onChange={onChange} />
      <StudioField
        id="waste-tour-shift-description"
        label={pt(
          form.actualDate === null
            ? 'scheduling.tour.fields.cancellationReason'
            : 'scheduling.tour.fields.description'
        )}
      >
        <Textarea
          id="waste-tour-shift-description"
          value={form.description}
          onChange={(event) => onChange({ description: event.target.value })}
        />
      </StudioField>
      {form.actualDate !== null ? (
        <WasteSchedulingTourReasonFields form={form} pt={pt} onChange={onChange} />
      ) : null}
    </StudioFieldGroup>
  );
};
