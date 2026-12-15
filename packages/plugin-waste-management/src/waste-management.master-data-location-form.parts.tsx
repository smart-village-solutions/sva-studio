import type {
  WasteCityRecord,
  WasteHouseNumberRecord,
  WasteRegionRecord,
  WasteStreetRecord,
} from '@sva/waste-management-contracts';
import { useEffect, useRef, type ReactNode } from 'react';
import { formatCalendarDate, usePluginTranslation } from '@sva/plugin-sdk';
import { Button, StudioFieldGroup } from '@sva/studio-ui-react';

import { StudioSwitch } from '@sva/studio-ui-react';
import type { CollectionLocationFormState } from './waste-management.master-data.forms.js';
import {
  LocationRegionCityFields,
  LocationStreetHouseNumberFields,
} from './waste-management.master-data-location-form.select-groups.js';
import { WastePendingSaveButton } from './waste-management.pending-save-button.js';
import {
  LocationAssignmentsSection,
  type LocationAssignmentsProps,
} from './waste-management.master-data-location-assignments.js';
import {
  filterCoverageAssignmentTours,
  type CoverageAssignment,
} from './waste-management.location-fraction-coverage.js';

export const LocationFormActions = ({
  cancelLabel,
  saveLabel,
  saving,
  onCancel,
}: {
  readonly cancelLabel: string;
  readonly saveLabel: string;
  readonly saving: boolean;
  readonly onCancel: () => void;
}) => (
  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background px-5 py-4 shadow-shell">
    <WastePendingSaveButton type="submit" saving={saving} label={saveLabel} />
    <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
      {cancelLabel}
    </Button>
  </div>
);

export const LocationSelectSection = ({
  form,
  regions,
  filteredCities,
  filteredStreets,
  filteredHouseNumbers,
  cityError,
  cityPostalCodeField,
  onChange,
}: {
  readonly form: CollectionLocationFormState;
  readonly regions: readonly WasteRegionRecord[];
  readonly filteredCities: readonly WasteCityRecord[];
  readonly filteredStreets: readonly WasteStreetRecord[];
  readonly filteredHouseNumbers: readonly WasteHouseNumberRecord[];
  readonly cityError?: string;
  readonly cityPostalCodeField?: ReactNode;
  readonly onChange: (patch: Partial<CollectionLocationFormState>) => void;
}) => (
  <section className="space-y-4 rounded-lg border border-border-subtle bg-card p-4 sm:p-6">
    <StudioFieldGroup
      columns={cityPostalCodeField ? 1 : 2}
      className={cityPostalCodeField ? 'md:grid-cols-3' : undefined}
    >
      <LocationRegionCityFields
        form={form}
        regions={regions}
        filteredCities={filteredCities}
        cityError={cityError}
        onChange={onChange}
      />
      {cityPostalCodeField}
      <LocationStreetHouseNumberFields
        form={form}
        filteredStreets={filteredStreets}
        filteredHouseNumbers={filteredHouseNumbers}
        onChange={onChange}
      />
    </StudioFieldGroup>
  </section>
);

export const LocationStatusSection = ({
  active,
  onChange,
}: {
  readonly active: boolean;
  readonly onChange: (patch: Partial<CollectionLocationFormState>) => void;
}) => {
  const pt = usePluginTranslation('wasteManagement');

  return (
    <section className="space-y-4 rounded-lg border border-border-subtle bg-card p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <StudioSwitch
          checked={active}
          aria-label={pt('masterData.collectionLocations.fields.active')}
          onCheckedChange={(nextActive) => onChange({ active: nextActive })}
        />
        <span className="text-sm text-muted-foreground">
          {active ? pt('common.active') : pt('common.inactive')}
        </span>
      </div>
    </section>
  );
};

export const LocationFormAssignments = ({
  coverageAssignment,
  ...props
}: LocationAssignmentsProps & { readonly coverageAssignment?: CoverageAssignment }) => {
  const pt = usePluginTranslation('wasteManagement');
  const notice = useRef<HTMLDivElement>(null);
  const issue = coverageAssignment?.issues.find(
    ({ locationId }) => locationId === props.locationId
  );
  useEffect(() => {
    if (issue) notice.current?.focus();
  }, [issue]);
  if (!coverageAssignment || !issue) return <LocationAssignmentsSection {...props} />;

  const fraction = props.fractions.find(({ id }) => id === coverageAssignment.fractionId);
  return (
    <div className="space-y-4">
      <div
        ref={notice}
        tabIndex={-1}
        className="space-y-1 rounded-md border border-border-subtle bg-surface-inset p-3 text-sm"
      >
        <p className="font-medium">
          {pt('masterData.locationsWorkspace.coverage.assignmentContext', {
            fraction: fraction?.name ?? coverageAssignment.fractionId,
          })}
        </p>
        <ul className="space-y-1 text-muted-foreground">
          {issue.gaps.map(({ startDate, endDate }) => (
            <li key={`${startDate}:${endDate}`}>
              {pt('masterData.locationsWorkspace.coverage.gap', {
                startDate: formatCalendarDate(startDate) ?? startDate,
                endDate: formatCalendarDate(endDate) ?? endDate,
              })}
            </li>
          ))}
        </ul>
        <p>{pt('masterData.locationsWorkspace.coverage.recheckAfterAssignment')}</p>
      </div>
      {/* Retain matching linked tours so the user can see the saved selection. */}
      <LocationAssignmentsSection
        {...props}
        tours={filterCoverageAssignmentTours(props.tours, [], coverageAssignment)}
      />
    </div>
  );
};
