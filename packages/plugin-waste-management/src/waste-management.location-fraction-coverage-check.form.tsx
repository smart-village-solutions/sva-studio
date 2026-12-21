import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, Checkbox, DateInput, Input, Select, StudioField } from '@sva/studio-ui-react';
import type { WasteFractionRecord } from '@sva/waste-management-contracts';
import { IconChecklist } from '@tabler/icons-react';
import type { FormEvent } from 'react';

import type { useCoverageCheckForm } from './use-waste-location-coverage-check.js';
import type { WasteLocationCoverageDataStatus } from './use-waste-master-data-state.js';

const CoverageDateFields = ({
  year,
  startDate,
  endDate,
  onYearChange,
  onStartDateChange,
  onEndDateChange,
}: Readonly<{
  year: string;
  startDate: string;
  endDate: string;
  onYearChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
}>) => {
  const pt = usePluginTranslation('wasteManagement');
  return (
    <>
      <StudioField
        id="waste-location-coverage-year"
        label={pt('masterData.locationsWorkspace.coverage.year')}
      >
        <Input
          id="waste-location-coverage-year"
          type="number"
          min={2000}
          max={2100}
          step={1}
          value={year}
          onChange={(event) => onYearChange(event.currentTarget.value)}
        />
      </StudioField>
      <StudioField
        id="waste-location-coverage-start"
        label={pt('masterData.locationsWorkspace.coverage.startDate')}
      >
        <DateInput
          label={pt('masterData.locationsWorkspace.coverage.startDate')}
          id="waste-location-coverage-start"
          value={startDate}
          onValueChange={(value) => onStartDateChange(value)}
        />
      </StudioField>
      <StudioField
        id="waste-location-coverage-end"
        label={pt('masterData.locationsWorkspace.coverage.endDate')}
      >
        <DateInput
          label={pt('masterData.locationsWorkspace.coverage.endDate')}
          id="waste-location-coverage-end"
          value={endDate}
          onValueChange={(value) => onEndDateChange(value)}
        />
      </StudioField>
    </>
  );
};

const IncludeDraftsField = ({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  return (
    <label
      className="flex items-center gap-2 text-sm lg:col-span-full"
      htmlFor="waste-location-coverage-include-drafts"
    >
      <Checkbox
        id="waste-location-coverage-include-drafts"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      {pt('masterData.locationsWorkspace.coverage.includeDrafts')}
    </label>
  );
};

const CoverageCheckForm = ({
  fractions,
  disabled,
  form,
  onSubmit,
}: {
  fractions: readonly WasteFractionRecord[];
  disabled: boolean;
  form: ReturnType<typeof useCoverageCheckForm>;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  return (
    <form
      className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(10rem,1fr)_6rem_9rem_9rem_auto] lg:items-start"
      onSubmit={onSubmit}
      noValidate
    >
      <StudioField
        id="waste-location-coverage-fraction"
        label={pt('masterData.locationsWorkspace.coverage.fraction')}
      >
        <Select
          id="waste-location-coverage-fraction"
          value={form.fractionId}
          disabled={disabled}
          onChange={(event) => form.setFractionId(event.currentTarget.value)}
        >
          <option value="">{pt('masterData.locationsWorkspace.coverage.fractionUnset')}</option>
          {fractions.map((fraction) => (
            <option key={fraction.id} value={fraction.id}>
              {fraction.name}
            </option>
          ))}
        </Select>
      </StudioField>
      <CoverageDateFields
        year={form.year}
        startDate={form.startDate}
        endDate={form.endDate}
        onYearChange={form.changeYear}
        onStartDateChange={form.changeStartDate}
        onEndDateChange={form.changeEndDate}
      />
      <Button
        type="submit"
        className="self-end lg:mt-6 lg:self-start"
        disabled={disabled || form.checking}
        aria-busy={form.checking}
      >
        <IconChecklist aria-hidden="true" className="h-4 w-4" />
        {pt(
          form.checking
            ? 'masterData.locationsWorkspace.coverage.checking'
            : 'masterData.locationsWorkspace.coverage.check'
        )}
      </Button>
      <IncludeDraftsField checked={form.includeDrafts} onChange={form.setIncludeDrafts} />
    </form>
  );
};

const coverageKey = 'masterData.locationsWorkspace.coverage';

const CoverageDataNotice = ({
  resource,
  status,
  empty = false,
}: {
  resource: 'fractions' | 'tours';
  status: WasteLocationCoverageDataStatus;
  empty?: boolean;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  if (status === 'error') {
    return (
      <p className="mt-2 text-sm text-destructive" role="alert">
        {pt(`${coverageKey}.${resource}LoadError`)}
      </p>
    );
  }
  if (status === 'ready' && !empty) return null;
  const key = status === 'ready' ? 'fractionsEmpty' : `${resource}Loading`;
  return (
    <p className="mt-2 text-sm text-muted-foreground" role="status">
      {pt(`${coverageKey}.${key}`)}
    </p>
  );
};

export const CoverageFields = ({
  form,
  fractions,
  fractionsStatus = 'ready',
  toursStatus = 'ready',
  locked,
  onRunCheck,
}: {
  form: ReturnType<typeof useCoverageCheckForm>;
  fractions: readonly WasteFractionRecord[];
  fractionsStatus?: WasteLocationCoverageDataStatus;
  toursStatus?: WasteLocationCoverageDataStatus;
  locked: boolean;
  onRunCheck: (event: FormEvent<HTMLFormElement>) => void;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  return (
    <section
      id="waste-location-coverage"
      className="mb-3 rounded-md border border-border-subtle bg-card p-4"
      aria-labelledby="waste-location-coverage-title"
    >
      <h3 id="waste-location-coverage-title" className="text-lg font-semibold">
        {pt(`${coverageKey}.title`)}
      </h3>
      <fieldset disabled={locked}>
        <CoverageCheckForm
          fractions={fractions}
          form={form}
          onSubmit={onRunCheck}
          disabled={fractionsStatus !== 'ready' || toursStatus !== 'ready' || !fractions.length}
        />
      </fieldset>
      <CoverageDataNotice resource="fractions" status={fractionsStatus} empty={!fractions.length} />
      <CoverageDataNotice resource="tours" status={toursStatus} />
      {form.errorKey ? (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {pt(form.errorKey)}
        </p>
      ) : null}
      <details className="mt-2 text-sm text-muted-foreground">
        <summary className="cursor-pointer">{pt(`${coverageKey}.details`)}</summary>
        <p className="mt-2">{pt(`${coverageKey}.assignmentNotice`)}</p>
        {form.includeDrafts ? <p className="mt-1">{pt(`${coverageKey}.planningNotice`)}</p> : null}
      </details>
    </section>
  );
};
