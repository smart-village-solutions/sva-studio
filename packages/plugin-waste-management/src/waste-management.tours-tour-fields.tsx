import {
  DateInput,
  Input,
  Select,
  StudioField,
  StudioFieldGroup,
  Textarea,
} from '@sva/studio-ui-react';
import type {
  WasteCustomRecurrencePresetRecord,
  WasteFractionRecord,
} from '@sva/waste-management-contracts';
import type { ReactNode } from 'react';

import { WasteToursCustomDatesField } from './waste-management.tours-custom-dates.js';
import {
  createCustomRecurrenceOptions,
  createTourRecurrencePatch,
  createTourRecurrenceSelectValue,
  shouldShowTourCustomDates,
  shouldShowTourDateRangeFields,
} from './waste-management.tours-form.support.js';
import { WasteToursFractionSelection } from './waste-management.tours.fractions.js';
import type { TourFormState } from './waste-management.tours.types.js';

type Translate = (key: string, variables?: Readonly<Record<string, string | number>>) => string;

export const WasteTourPublicationHint = ({ visible, pt }: { visible: boolean; pt: Translate }) =>
  visible ? (
    <div className="space-y-1 text-sm text-muted-foreground" aria-live="polite">
      <p>{pt('tours.bulkStatusDialog.publicCalendarEffect')}</p>
      <p>{pt('tours.bulkStatusDialog.appCalendarEffect')}</p>
    </div>
  ) : null;

const TourSection = ({
  title,
  description,
  children,
}: {
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
}) => (
  <div className="space-y-4 rounded-lg border border-border-subtle bg-card p-4 sm:p-6">
    <div className="space-y-1">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
    {children}
  </div>
);

export const WasteToursTourFields = ({
  form,
  fractions,
  locations,
  customRecurrencePresets,
  saving = false,
  statusReadOnly = false,
  pt,
  onChange,
}: {
  readonly form: TourFormState;
  readonly fractions: readonly WasteFractionRecord[];
  readonly locations: readonly { id: string; label: string }[];
  readonly customRecurrencePresets: readonly WasteCustomRecurrencePresetRecord[];
  readonly saving?: boolean;
  readonly statusReadOnly?: boolean;
  readonly pt: Translate;
  readonly onChange: (patch: Partial<TourFormState>) => void;
}) => {
  const selectValue = createTourRecurrenceSelectValue(form);
  const showsDateRange = shouldShowTourDateRangeFields(form);
  const showsCustomDates = shouldShowTourCustomDates(form);
  const customRecurrenceOptions = createCustomRecurrenceOptions(customRecurrencePresets, pt);

  return (
    <div className="space-y-6">
      <TourSection
        title={pt('tours.sections.basics')}
        description={pt('tours.sections.basicsHint')}
      >
        <StudioFieldGroup>
          <StudioField
            id="waste-tour-name"
            label={pt('tours.fields.name')}
            description={pt('tours.fieldHints.name')}
            required
          >
            <Input
              id="waste-tour-name"
              value={form.name}
              onChange={(event) => onChange({ name: event.target.value })}
            />
          </StudioField>
          <StudioField
            id="waste-tour-fractions"
            label={pt('tours.fields.wasteFractions')}
            description={pt('tours.fieldHints.wasteFractions')}
          >
            <WasteToursFractionSelection
              id="waste-tour-fractions"
              fractions={fractions}
              selectedFractionIds={form.wasteFractionIds}
              disabled={saving}
              pt={pt}
              onChange={(wasteFractionIds) => onChange({ wasteFractionIds })}
            />
          </StudioField>
          <StudioField
            id="waste-tour-description"
            label={pt('tours.fields.description')}
            description={pt('tours.fieldHints.description')}
          >
            <Textarea
              id="waste-tour-description"
              value={form.description}
              rows={4}
              onChange={(event) => onChange({ description: event.target.value })}
            />
          </StudioField>
        </StudioFieldGroup>
      </TourSection>

      <TourSection
        title={pt('tours.sections.scheduling')}
        description={pt('tours.sections.schedulingHint')}
      >
        <StudioFieldGroup>
          <StudioField
            id="waste-tour-recurrence"
            label={pt('tours.fields.recurrence')}
            description={pt('tours.fieldHints.recurrence')}
          >
            <Select
              id="waste-tour-recurrence"
              value={selectValue}
              onChange={(event) => onChange(createTourRecurrencePatch(event.target.value, form))}
            >
              <option value="custom">{pt('tours.recurrence.custom')}</option>
              <option value="weekly">{pt('tours.recurrence.weekly')}</option>
              <option value="biweekly">{pt('tours.recurrence.biweekly')}</option>
              <option value="fourweekly">{pt('tours.recurrence.fourweekly')}</option>
              <option value="yearly">{pt('tours.recurrence.yearly')}</option>
              <option value="on-demand">{pt('tours.recurrence.onDemand')}</option>
              {customRecurrenceOptions.length > 0 ? (
                <optgroup label={pt('tours.fields.customRecurrenceGroup')}>
                  {customRecurrenceOptions.map((preset) => (
                    <option key={preset.value} value={preset.value}>
                      {preset.label}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </Select>
          </StudioField>
          {showsDateRange ? (
            <>
              <StudioField id="waste-tour-first-date" label={pt('tours.fields.firstDate')}>
                <DateInput
                  label={pt('tours.fields.firstDate')}
                  id="waste-tour-first-date"
                  value={form.firstDate}
                  onValueChange={(value) => onChange({ firstDate: value })}
                />
              </StudioField>
              <StudioField id="waste-tour-end-date" label={pt('tours.fields.endDate')}>
                <DateInput
                  label={pt('tours.fields.endDate')}
                  id="waste-tour-end-date"
                  value={form.endDate}
                  onValueChange={(value) => onChange({ endDate: value })}
                />
              </StudioField>
            </>
          ) : null}
          {showsCustomDates ? (
            <StudioField
              id="waste-tour-custom-dates"
              className="min-w-0"
              label={pt('tours.fields.customDates')}
              description={pt('tours.fieldHints.customDates')}
            >
              <WasteToursCustomDatesField
                customDates={form.customDates}
                dateLocationAssignments={form.dateLocationAssignments}
                locations={locations}
                firstDate={form.firstDate}
                endDate={form.endDate}
                disabled={saving}
                onChange={(customDates) => onChange({ customDates })}
                onAssignmentsChange={(dateLocationAssignments) =>
                  onChange({ dateLocationAssignments })
                }
              />
            </StudioField>
          ) : null}
        </StudioFieldGroup>
      </TourSection>

      <TourSection
        title={pt('tours.sections.visibility')}
        description={pt('tours.sections.visibilityHint')}
      >
        <StudioField
          id="waste-tour-status"
          label={pt('tours.fields.status')}
          description={
            statusReadOnly ? pt('tours.statusHints.newTourDraft') : pt('tours.statusHints.status')
          }
        >
          <Select
            id="waste-tour-status"
            value={form.status}
            disabled={saving || statusReadOnly}
            onChange={(event) =>
              onChange({ status: event.target.value as TourFormState['status'] })
            }
          >
            <option value="draft">{pt('tours.status.draft')}</option>
            <option value="published">{pt('tours.status.published')}</option>
            <option value="archived">{pt('tours.status.archived')}</option>
          </Select>
        </StudioField>
        <WasteTourPublicationHint visible={!statusReadOnly && form.status === 'published'} pt={pt} />
      </TourSection>
    </div>
  );
};
