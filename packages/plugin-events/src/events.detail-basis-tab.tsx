import { formatDateTimeInEditorTimeZone } from '@sva/plugin-sdk';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import {
  SearchableMultiSelect,
  Button,
  Checkbox,
  Input,
  Select,
  StudioField,
} from '@sva/studio-ui-react';

import { seriesDays, formatDateOnlyForEditor } from './events.date-only.js';
import { normalizeWeekdayOffsets } from './events.detail-form-input-serializers.js';
import type { EventsDetailFormValues } from './events.detail-form.js';
import type { EventCategoryOption, EventContentItem } from './events.types.js';
import { StudioDetailCard } from '@sva/studio-ui-react';

const formatMetaDate = (value?: string) =>
  value ? (formatDateTimeInEditorTimeZone(value) ?? value) : '--.--.-- --:--';

function EventExceptions({ pt }: { pt: (key: string) => string }) {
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

export function EventsDetailBasisTab({
  availableCategories,
  categoryOptionsError,
  categoryOptionsLoading,
  loadedItem,
  mode,
  pt,
  section,
}: Readonly<{
  availableCategories: readonly EventCategoryOption[];
  categoryOptionsError?: string | null;
  categoryOptionsLoading: boolean;
  loadedItem: EventContentItem | null;
  mode: 'create' | 'edit';
  pt: (key: string) => string;
  section?: 'title' | 'categories' | 'recurrence';
}>) {
  const { control, setValue } = useFormContext<EventsDetailFormValues>();
  const title = useWatch({ control, name: 'title' }) ?? '';
  const repeat = useWatch({ control, name: 'basis.repeat' }) ?? false;
  const recurringType = useWatch({ control, name: 'basis.recurringType' }) ?? '';
  const recurringInterval = useWatch({ control, name: 'basis.recurringInterval' }) ?? '';
  const recurringWeekdays = useWatch({ control, name: 'basis.recurringWeekdays' }) ?? [];
  const recurringTypeOptions = [
    { value: '', label: pt('fields.recurringTypePlaceholder') },
    { value: '0', label: pt('fields.recurringTypeOptions.days') },
    { value: '1', label: pt('fields.recurringTypeOptions.weeks') },
    { value: '2', label: pt('fields.recurringTypeOptions.months') },
    { value: '3', label: pt('fields.recurringTypeOptions.years') },
  ];
  // Values are Mainserver weekday offsets from Monday.
  const recurringWeekdayOptions = [
    {
      value: '0',
      label: pt('fields.recurringWeekdayOptions.monday'),
      shortLabel: pt('fields.recurringWeekdayShortOptions.monday'),
    },
    {
      value: '1',
      label: pt('fields.recurringWeekdayOptions.tuesday'),
      shortLabel: pt('fields.recurringWeekdayShortOptions.tuesday'),
    },
    {
      value: '2',
      label: pt('fields.recurringWeekdayOptions.wednesday'),
      shortLabel: pt('fields.recurringWeekdayShortOptions.wednesday'),
    },
    {
      value: '3',
      label: pt('fields.recurringWeekdayOptions.thursday'),
      shortLabel: pt('fields.recurringWeekdayShortOptions.thursday'),
    },
    {
      value: '4',
      label: pt('fields.recurringWeekdayOptions.friday'),
      shortLabel: pt('fields.recurringWeekdayShortOptions.friday'),
    },
    {
      value: '5',
      label: pt('fields.recurringWeekdayOptions.saturday'),
      shortLabel: pt('fields.recurringWeekdayShortOptions.saturday'),
    },
    {
      value: '6',
      label: pt('fields.recurringWeekdayOptions.sunday'),
      shortLabel: pt('fields.recurringWeekdayShortOptions.sunday'),
    },
  ];

  if (section === 'title')
    return (
      <StudioField id="event-title" label={pt('fields.title')} required>
        <Input
          id="event-title"
          required
          value={title}
          onChange={(event) => setValue('title', event.target.value, { shouldDirty: true })}
        />
      </StudioField>
    );
  return (
    <div className="space-y-6">
      {!section || section === 'categories' ? (
        <StudioDetailCard
          title={pt(section === 'categories' ? 'fields.categories' : 'cards.basis.identity.title')}
          description={pt('cards.basis.identity.description')}
        >
          {!section ? (
            <StudioField id="event-title" label={pt('fields.title')} required>
              <Input
                id="event-title"
                required
                value={title}
                onChange={(event) => setValue('title', event.target.value, { shouldDirty: true })}
              />
            </StudioField>
          ) : null}
          <StudioField
            id="event-categories"
            label={pt('fields.categories')}
            description={pt('fields.categoriesHelp')}
          >
            <Controller
              name="basis.categories"
              control={control}
              render={({ field }) => (
                <SearchableMultiSelect
                  options={availableCategories.map(({ name }) => ({ label: name, value: name }))}
                  emptyText={pt('fields.categoriesEmpty')}
                  errorMessage={categoryOptionsError ? pt('create.categoryUnavailable') : undefined}
                  loading={categoryOptionsLoading}
                  helpText=""
                  id="event-category"
                  placeholder={pt('fields.categoriesSearchPlaceholder')}
                  loadingText={pt('messages.categoryOptionsLoading')}
                  searchLabel={pt('fields.categoriesSearch')}
                  unavailableText={pt('fields.categoryUnavailable')}
                  removeLabel={(name) => pt('actions.removeCategory').replace('{{name}}', name)}
                  value={field.value}
                  onValueChange={field.onChange}
                />
              )}
            />
          </StudioField>
        </StudioDetailCard>
      ) : null}

      {!section || section === 'recurrence' ? (
        <StudioDetailCard
          title={pt('cards.basis.recurrence.title')}
          description={pt('cards.basis.recurrence.description')}
        >
          <StudioField id="event-repeat" label={pt('fields.repeat')}>
            <Checkbox
              id="event-repeat"
              checked={repeat}
              onChange={(event) => {
                const nextRepeat = event.target.checked;
                setValue('basis.repeat', nextRepeat, { shouldDirty: true });
                setValue('basis.recurring', String(nextRepeat), { shouldDirty: true });
                if (nextRepeat) {
                  setValue('basis.recurringType', '0', { shouldDirty: true });
                  setValue('basis.recurringInterval', '1', { shouldDirty: true });
                } else {
                  setValue('basis.recurringExceptions', [], { shouldDirty: true });
                  setValue('basis.recurringType', '', { shouldDirty: true });
                  setValue('basis.recurringInterval', '', { shouldDirty: true });
                  setValue('basis.recurringWeekdays', [], { shouldDirty: true });
                }
              }}
            />
          </StudioField>
          {repeat ? (
            <>
              <StudioField id="event-recurring-type" label={pt('fields.recurringType')}>
                <Select
                  id="event-recurring-type"
                  value={recurringType}
                  onChange={(event) => {
                    setValue('basis.recurring', 'true', { shouldDirty: true });
                    const nextRecurringType = event.target.value;
                    setValue('basis.recurringType', nextRecurringType, { shouldDirty: true });
                    if (nextRecurringType !== '1') {
                      setValue('basis.recurringWeekdays', [], { shouldDirty: true });
                    }
                  }}
                >
                  {recurringTypeOptions.map((option) => (
                    <option key={option.value || 'empty'} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </StudioField>
              <StudioField id="event-recurring-interval" label={pt('fields.recurringInterval')}>
                <Input
                  id="event-recurring-interval"
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={recurringInterval}
                  max="3660"
                  onChange={(event) => {
                    setValue('basis.recurring', 'true', { shouldDirty: true });
                    setValue('basis.recurringInterval', event.target.value, { shouldDirty: true });
                  }}
                />
              </StudioField>
              {recurringType === '1' ? (
                <StudioField id="event-recurring-weekdays" label={pt('fields.recurringWeekdays')}>
                  <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1">
                    {recurringWeekdayOptions.map((option) => (
                      <Button
                        key={option.value}
                        type="button"
                        variant={recurringWeekdays.includes(option.value) ? 'primary' : 'secondary'}
                        size="sm"
                        aria-pressed={recurringWeekdays.includes(option.value)}
                        aria-label={option.label}
                        className="min-w-11 rounded-full px-3"
                        onClick={() => {
                          setValue('basis.recurring', 'true', { shouldDirty: true });
                          const nextWeekdays = normalizeWeekdayOffsets(
                            recurringWeekdays.includes(option.value)
                              ? recurringWeekdays.filter((entry) => entry !== option.value)
                              : [...recurringWeekdays, option.value]
                          );
                          setValue('basis.recurringWeekdays', nextWeekdays, { shouldDirty: true });
                        }}
                      >
                        {option.shortLabel}
                      </Button>
                    ))}
                  </div>
                </StudioField>
              ) : null}
              <EventExceptions pt={pt} />
            </>
          ) : null}
        </StudioDetailCard>
      ) : null}

      {mode === 'edit' && !section ? (
        <StudioDetailCard
          title={pt('cards.basis.meta.title')}
          description={pt('cards.basis.meta.description')}
        >
          <dl className="grid gap-4 rounded-lg border border-border-subtle bg-surface-inset p-4 text-sm md:grid-cols-2">
            <div className="space-y-1">
              <dt className="font-medium text-foreground">{pt('fields.createdAt')}</dt>
              <dd className="text-muted-foreground">{formatMetaDate(loadedItem?.createdAt)}</dd>
            </div>
            <div className="space-y-1">
              <dt className="font-medium text-foreground">{pt('fields.updatedAt')}</dt>
              <dd className="text-muted-foreground">{formatMetaDate(loadedItem?.updatedAt)}</dd>
            </div>
          </dl>
        </StudioDetailCard>
      ) : null}
    </div>
  );
}
