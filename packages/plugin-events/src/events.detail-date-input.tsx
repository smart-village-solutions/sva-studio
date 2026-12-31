import { useCallback, useRef } from 'react';
import { useController, useFormContext, useWatch } from 'react-hook-form';
import { resolveEditorLocale } from '@sva/plugin-sdk';
import { seriesDays, formatDateOnlyForEditor } from './events.date-only.js';
import {
  StudioField,
  SearchableMultiSelect,
  DatePicker,
  type DatePickerError,
  type DatePickerLabels,
} from '@sva/studio-ui-react';

import type { EventsDetailFormValues } from './events.detail-form.js';
import { indexedId, type EventsContentTranslator } from './events.detail-content-section-fields.js';

export function EventsDateInput({
  index,
  name,
  pt,
}: Readonly<{
  index: number;
  name: 'dateStart' | 'dateEnd';
  pt: EventsContentTranslator;
}>) {
  const { control } = useFormContext<EventsDetailFormValues>();
  const invalid = useRef<DatePickerError | null>(null);
  const onValidationChange = useCallback((error: DatePickerError | null) => {
    invalid.current = error;
  }, []);
  const { field, fieldState } = useController({
    control,
    name: `content.dates.${index}.${name}`,
    rules: {
      validate: () => (invalid.current ? pt(`datePicker.errors.${invalid.current}`) : true),
    },
  });
  const start = useWatch({ control, name: `content.dates.${index}.dateStart` });
  const label = pt(`fields.${name}`);
  const labels: DatePickerLabels = {
    openCalendar: `${label}: ${pt('datePicker.openCalendar')}`,
    calendar: `${label}: ${pt('datePicker.calendar')}`,
    navigation: pt('datePicker.navigation'),
    previousMonth: pt('datePicker.previousMonth'),
    nextMonth: pt('datePicker.nextMonth'),
    formatHint: pt('datePicker.formatHint'),
    today: pt('datePicker.today'),
    selected: pt('datePicker.selected'),
    errors: {
      invalid: pt('datePicker.errors.invalid'),
      required: pt('datePicker.errors.required'),
      min: pt('datePicker.errors.min'),
      max: pt('datePicker.errors.max'),
    },
  };
  return (
    <DatePicker
      ref={field.ref}
      id={indexedId(name === 'dateStart' ? 'event-date-start' : 'event-date-end', index)}
      label={label}
      value={field.value || null}
      labels={labels}
      locale={resolveEditorLocale().startsWith('en') ? 'en-GB' : 'de-DE'}
      min={name === 'dateEnd' ? start || undefined : undefined}
      onBlur={field.onBlur}
      error={fieldState.error?.message}
      onValidationChange={onValidationChange}
      onChange={(value, error) => {
        onValidationChange(error);
        field.onChange(value ?? '');
      }}
    />
  );
}

export function EventExceptions({ pt }: { pt: (key: string) => string }) {
  const { control, setValue } = useFormContext<EventsDetailFormValues>();
  const basis = useWatch({ control, name: 'basis' });
  const dates = useWatch({ control, name: 'content.dates' });
  const days = seriesDays(
    dates?.[0]?.dateStart ?? '',
    dates?.[0]?.dateEnd ?? '',
    basis.recurringType,
    basis.recurringInterval,
    basis.recurringWeekdays
  );
  const excluded = basis.recurringExceptions ?? [];
  return (
    <StudioField id="event-exceptions" label={pt('fields.exceptions')}>
      <SearchableMultiSelect
        id="event-exceptions"
        options={days.map((day) => ({ value: day, label: formatDateOnlyForEditor(day) ?? day }))}
        emptyText={pt('fields.noDates')}
        helpText={pt('fields.exceptionHint')}
        placeholder={pt('fields.selectDates')}
        searchLabel={pt('fields.selectDates')}
        unavailableText={pt('fields.noDates')}
        loadingText={pt('fields.selectDates')}
        removeLabel={(name) => pt('actions.removeException').replace('{{name}}', name)}
        value={[...excluded]}
        onValueChange={(value) => {
          setValue('basis.recurring', 'true', { shouldDirty: true });
          setValue('basis.recurringExceptions', value, { shouldDirty: true });
        }}
      />
      {(dates?.length !== 1 || !days.length || excluded.some((day) => !days.includes(day))) && (
        <p role="status">{pt('fields.seriesInvalid')}</p>
      )}
    </StudioField>
  );
}
