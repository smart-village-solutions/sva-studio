import {
  Button,
  Calendar,
  Checkbox,
  DateInput,
  DatePicker,
  FormDateInput,
  getStudioFormFieldProps,
  Input,
  InstantInput,
  LocalDateTimeInput,
  Radio,
  SearchableMultiSelect,
  SearchableSelect,
  Select,
  StudioField,
  StudioFieldGroup,
  StudioFormSummary,
  StudioFormSummaryErrors,
  StudioSelectLabelsProvider,
  StudioSwitch,
  TablerIcon,
  Textarea,
  TimeInput,
} from '@sva/studio-ui-react';
import { useState, type ComponentType } from 'react';
import { FormProvider, useForm } from 'react-hook-form';

import { t } from '../../i18n';
import { useLocale } from '../../providers/locale-provider';
import { Label } from '../ui/label';
import type { ExampleProps } from './catalog';
import { RepeatableFieldsExample } from './repeatable-fields-example';

const swatches = [
  ['background', 'bg-background text-foreground'],
  ['card', 'bg-card text-card-foreground'],
  ['muted', 'bg-muted text-muted-foreground'],
  ['primary', 'bg-primary text-primary-foreground'],
  ['secondary', 'bg-secondary text-secondary-foreground'],
  ['accent', 'bg-accent text-accent-foreground'],
  ['status-info', 'bg-status-info text-status-info-foreground'],
  ['status-success', 'bg-status-success text-status-success-foreground'],
  ['status-warning', 'bg-status-warning text-status-warning-foreground'],
  ['status-error', 'bg-status-error text-status-error-foreground'],
] as const;

function TokensExample() {
  return (
    <div className="space-y-5">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {swatches.map(([name, classes]) => (
          <code key={name} className={`rounded-md border border-border p-3 text-sm ${classes}`}>
            {name}
          </code>
        ))}
      </div>
      <div className="space-y-2 rounded-md border border-border bg-card p-4">
        <p className="text-2xl font-semibold">{t('uiPatterns.fixture.title')}</p>
        <p>{t('uiPatterns.fixture.longText')}</p>
        <p className="text-sm text-muted-foreground">{t('uiPatterns.fixture.help')}</p>
      </div>
    </div>
  );
}

function ButtonExample({ state }: ExampleProps) {
  const [last, setLast] = useState('');
  const buttonState = { disabled: state === 'disabled', loading: state === 'loading' };
  const labels = ['primary', 'secondary', 'tertiary', 'destructive'] as const;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        {labels.map((variant) => {
          const label = t(`uiPatterns.fixture.${variant}`);
          return (
            <Button key={variant} variant={variant} {...buttonState} onClick={() => setLast(label)}>
              {label}
            </Button>
          );
        })}
        <Button
          variant="tertiary"
          size="icon"
          aria-label={t('uiPatterns.fixture.icon')}
          {...buttonState}
          onClick={() => setLast(t('uiPatterns.fixture.icon'))}
        >
          <TablerIcon name="edit" size={20} />
        </Button>
        <Button
          variant="secondary"
          size="sm"
          tooltip={t('uiPatterns.fixture.preview')}
          {...buttonState}
          onClick={() => setLast(t('uiPatterns.fixture.preview'))}
        >
          {t('uiPatterns.fixture.preview')}
        </Button>
      </div>
      {last ? (
        <p role="status" className="text-sm text-muted-foreground">
          {last} · {t('uiPatterns.fixture.done')}
        </p>
      ) : null}
    </div>
  );
}

function FieldsExample({ state }: ExampleProps) {
  const [submitted, setSubmitted] = useState(false);
  const [title, setTitle] = useState(state === 'error' ? '' : t('uiPatterns.fixture.text'));
  const [titleInvalid, setTitleInvalid] = useState(state === 'error');
  const titleError = titleInvalid
    ? { type: 'required', message: t('uiPatterns.fixture.blankError') }
    : undefined;
  const titleField = getStudioFormFieldProps({
    id: 'pattern-title',
    error: titleError,
    hasDescription: true,
  });
  const control = { disabled: state === 'disabled', readOnly: state === 'readonly' };
  return (
    <form
      className="space-y-4"
      onChange={() => setSubmitted(false)}
      onSubmit={(event) => {
        event.preventDefault();
        const valid = title.trim().length > 0;
        setTitleInvalid(!valid);
        setSubmitted(valid);
      }}
    >
      <StudioFieldGroup columns={2}>
        <StudioField
          {...titleField}
          label={t('uiPatterns.fixture.title')}
          description={t('uiPatterns.fixture.help')}
          required
        >
          <Input
            value={title}
            onChange={(event) => {
              const nextTitle = event.target.value;
              setTitle(nextTitle);
              if (nextTitle.trim()) setTitleInvalid(false);
            }}
            onInvalid={() => setTitleInvalid(true)}
            required
            {...control}
          />
        </StudioField>
        <div className="space-y-1">
          <Label htmlFor="pattern-number">{t('uiPatterns.fixture.number')}</Label>
          <Input id="pattern-number" type="number" min={0} defaultValue={3} {...control} />
        </div>
      </StudioFieldGroup>
      <StudioField id="pattern-body" label={t('uiPatterns.fixture.body')}>
        <Textarea id="pattern-body" defaultValue={t('uiPatterns.fixture.longText')} {...control} />
      </StudioField>
      {titleField.summaryError ? (
        <StudioFormSummaryErrors errors={[titleField.summaryError]} />
      ) : null}
      <Button type="submit" disabled={control.disabled || control.readOnly}>
        {t('uiPatterns.fixture.primary')}
      </Button>
      {submitted ? (
        <StudioFormSummary kind="success">{t('uiPatterns.fixture.saved')}</StudioFormSummary>
      ) : null}
    </form>
  );
}

function ChoicesExample({ state }: ExampleProps) {
  const disabled = state === 'disabled';
  const checked = state === 'selected';
  const [enabled, setEnabled] = useState(checked);
  return (
    <div className="flex flex-wrap items-start gap-6">
      <label className="flex min-h-11 items-center gap-2">
        <Checkbox defaultChecked={checked} disabled={disabled} />
        {t('uiPatterns.fixture.notifications')}
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <StudioSwitch checked={enabled} onCheckedChange={setEnabled} disabled={disabled} />
        {t('uiPatterns.fixture.preview')}
      </label>
      <fieldset>
        <legend className="text-sm font-medium">{t('uiPatterns.fixture.status')}</legend>
        {(['draft', 'published'] as const).map((value) => (
          <label key={value} className="flex min-h-11 items-center gap-2">
            <Radio
              name="pattern-status"
              value={value}
              defaultChecked={checked && value === 'draft'}
              disabled={disabled}
            />
            {t(`uiPatterns.fixture.${value}`)}
          </label>
        ))}
      </fieldset>
    </div>
  );
}

const fixtureOptions = () =>
  [1, 2, 3, 4, 5, 6].map((number) => ({
    value: String(number),
    label: t(`uiPatterns.fixture.option${number}`),
  }));

function SelectExample({ state }: ExampleProps) {
  const options = state === 'no-results' ? [] : fixtureOptions();
  const [value, setValue] = useState(state === 'selected' ? '1' : '');
  const selectionError =
    state === 'error' && !value
      ? { type: 'required', message: t('uiPatterns.fixture.selectionRequired') }
      : undefined;
  const nativeField = getStudioFormFieldProps({ id: 'pattern-select', error: selectionError });
  const searchableId = 'pattern-search-select';
  const searchableErrorId = `${searchableId}-error`;
  const labels = {
    empty: t('uiPatterns.fixture.noOptions'),
    options: t('uiPatterns.fixture.area'),
    search: t('uiPatterns.fixture.search'),
  };
  return (
    <StudioSelectLabelsProvider value={labels}>
      <div className="grid gap-5 sm:grid-cols-2">
        <StudioField {...nativeField} label={t('uiPatterns.examples.select.title')}>
          <Select
            value={value}
            onChange={(event) => setValue(event.target.value)}
            disabled={state === 'disabled'}
          >
            <option value="">{t('uiPatterns.fixture.select')}</option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </StudioField>
        <StudioField
          id={searchableId}
          label={labels.options}
          error={selectionError?.message}
          errorId={searchableErrorId}
        >
          <SearchableSelect
            id={searchableId}
            showLabel={false}
            value={value}
            onValueChange={setValue}
            options={options}
            label={labels.options}
            searchPlaceholder={labels.search}
            emptyText={labels.empty}
            placeholder={t('uiPatterns.fixture.select')}
            clearLabel={t('uiPatterns.fixture.clear')}
            disabled={state === 'disabled'}
            ariaInvalid={Boolean(selectionError)}
            describedBy={selectionError ? searchableErrorId : undefined}
          />
        </StudioField>
      </div>
    </StudioSelectLabelsProvider>
  );
}

function MultiSelectExample({ state }: ExampleProps) {
  const options = state === 'no-results' ? [] : fixtureOptions();
  const [values, setValues] = useState<readonly string[]>(state === 'selected' ? ['1', '3'] : []);
  const labels = {
    placeholder: t('uiPatterns.fixture.select'),
    emptyText: t('uiPatterns.fixture.noOptions'),
    searchLabel: t('uiPatterns.fixture.search'),
    removeLabel: (label: string) => t('uiPatterns.fixture.removeOption', { label }),
  };
  return (
    <div className="space-y-5">
      <StudioField id="pattern-multi-select" label={t('uiPatterns.examples.multi-select.title')}>
        <SearchableMultiSelect
          id="pattern-multi-select"
          value={values}
          options={options}
          onValueChange={setValues}
          unavailableText={t('uiPatterns.fixture.unavailable')}
          loadingText={t('uiPatterns.fixture.loading')}
          loading={state === 'loading'}
          disabled={state === 'disabled'}
          errorMessage={state === 'error' ? t('uiPatterns.fixture.error') : undefined}
          {...labels}
        />
      </StudioField>
    </div>
  );
}

function DateTimeExample({ state }: ExampleProps) {
  const { locale } = useLocale();
  const initial = state === 'selected' ? '2026-05-12' : '';
  const [date, setDate] = useState(initial);
  const [localDateTime, setLocalDateTime] = useState(initial ? `${initial}T09:00` : '');
  const [instant, setInstant] = useState(initial ? `${initial}T07:00:00Z` : '');
  const [calendarDay, setCalendarDay] = useState<Date | undefined>(
    initial ? new Date(2026, 4, 12) : undefined
  );
  const form = useForm({ defaultValues: { appointment: initial } });
  const control = { disabled: state === 'disabled', readOnly: state === 'readonly' };
  const ids = ['invalid', 'required', 'min', 'max'] as const;
  const error = t('uiPatterns.fixture.blankError');

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <DatePicker
          id="pattern-date-picker"
          label={t('uiPatterns.fixture.date')}
          value={date || null}
          onChange={(value) => setDate(value ?? '')}
          locale={locale === 'en' ? 'en-GB' : 'de-DE'}
          error={state === 'error' ? error : undefined}
          {...control}
          labels={{
            openCalendar: t('uiPatterns.fixture.open'),
            calendar: t('uiPatterns.examples.date-time.title'),
            navigation: t('uiPatterns.examples.navigation.title'),
            previousMonth: t('uiPatterns.fixture.previous'),
            nextMonth: t('uiPatterns.fixture.next'),
            formatHint: t('uiPatterns.fixture.date'),
            today: t('uiPatterns.fixture.date'),
            selected: t('uiPatterns.states.selected'),
            errors: { [ids[0]]: error, [ids[1]]: error, [ids[2]]: error, [ids[3]]: error },
          }}
        />
        <StudioField id="pattern-date-input" label="DateInput">
          <DateInput id="pattern-date-input" value={date} onValueChange={setDate} {...control} />
        </StudioField>
        <FormProvider {...form}>
          <StudioField id="pattern-form-date" label="FormDateInput">
            <FormDateInput name="appointment" id="pattern-form-date" {...control} />
          </StudioField>
        </FormProvider>
        <StudioField id="pattern-time" label={t('uiPatterns.fixture.time')}>
          <TimeInput id="pattern-time" defaultValue="09:00" {...control} />
        </StudioField>
      </div>
      <StudioField id="pattern-local-date-time" label={t('uiPatterns.fixture.dateTime')}>
        <LocalDateTimeInput
          id="pattern-local-date-time"
          label={t('uiPatterns.fixture.dateTime')}
          value={localDateTime}
          onValueChange={setLocalDateTime}
          {...control}
        />
      </StudioField>
      <StudioField id="pattern-instant" label={t('uiPatterns.fixture.instant')}>
        <InstantInput
          id="pattern-instant"
          label={t('uiPatterns.fixture.instant')}
          value={instant}
          onValueChange={setInstant}
          {...control}
        />
      </StudioField>
      <Calendar
        mode="single"
        defaultMonth={new Date(2026, 4)}
        selected={calendarDay}
        onSelect={setCalendarDay}
        disabled={control.disabled || control.readOnly}
      />
    </div>
  );
}

const examples: Readonly<Record<string, ComponentType<ExampleProps>>> = {
  tokens: TokensExample,
  button: ButtonExample,
  input: FieldsExample,
  'repeatable-fields': RepeatableFieldsExample,
  choices: ChoicesExample,
  select: SelectExample,
  'multi-select': MultiSelectExample,
  'date-time': DateTimeExample,
};

export default function PrimitiveExamples(props: ExampleProps) {
  const Example = examples[props.id];
  return <Example {...props} />;
}
