import { usePluginTranslation } from '@sva/plugin-sdk';
import { SearchableSelect, StudioField } from '@sva/studio-ui-react';
import type {
  WasteHazardousImportLocation,
  WasteHazardousImportPreview,
} from '@sva/waste-management-contracts';

const labelLocation = (location: WasteHazardousImportLocation) =>
  [location.city, location.postalCode, location.region, location.street, location.houseNumber]
    .filter(Boolean)
    .join(' · ');
const getLocationLabels = (preview: WasteHazardousImportPreview) =>
  new Map(preview.locations.map((location) => [location.id, labelLocation(location)]));

export const HazardousImportStatus = ({
  loading,
  failed,
  preview,
}: {
  readonly loading: boolean;
  readonly failed: boolean;
  readonly preview?: WasteHazardousImportPreview;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  return (
    <>
      {loading && <p role="status">{pt('tools.imports.hazardous.pending')}</p>}
      {failed && <p role="alert">{pt('tools.imports.hazardous.loadError')}</p>}
      {preview && preview.tours.length === 0 && <p>{pt('tools.imports.hazardous.noTours')}</p>}
      {preview?.errors.length ? (
        <ul role="alert" className="list-disc space-y-1 pl-5 text-destructive">
          {preview.errors.map(({ code, line }) => (
            <li key={`${code}-${line}`}>
              {pt(`tools.imports.hazardous.${code === 'tour' ? 'tourUnavailable' : code}`, {
                line,
              })}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
};

export const HazardousImportLocationFields = ({
  preview,
  fieldId,
  locations,
  disabled,
  onSelect,
}: {
  readonly preview: WasteHazardousImportPreview;
  readonly fieldId: string;
  readonly locations: Readonly<Record<string, string>>;
  readonly disabled: boolean;
  readonly onSelect: (line: number, value: string) => void;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  const unresolved = preview.rows.filter((row) => !row.locationId);
  if (unresolved.length === 0 || preview.errors.length > 0) return null;
  const locationOptions = preview.locations
    .filter((location) => location.cityWide)
    .map((location) => ({ value: location.id, label: labelLocation(location) }));
  const locationLabels = getLocationLabels(preview);
  if (locationOptions.length === 0)
    return <p role="alert">{pt('tools.imports.hazardous.noLocations')}</p>;
  return (
    <div className="space-y-3">
      <p>{pt('tools.imports.hazardous.unresolved', { count: unresolved.length })}</p>
      {unresolved.map((row) => (
        <StudioField
          key={row.line}
          id={`${fieldId}-${row.line}`}
          label={pt('tools.imports.hazardous.location', { line: row.line, city: row.city })}
          description={[row.date, row.note, row.region, row.postalCode].filter(Boolean).join(' · ')}
        >
          <SearchableSelect
            id={`${fieldId}-${row.line}`}
            label={pt('tools.imports.hazardous.location', { line: row.line, city: row.city })}
            options={locationOptions}
            placeholder={pt('tools.imports.hazardous.chooseLocation')}
            searchPlaceholder={pt('tours.customDates.fields.locationSearchPlaceholder')}
            emptyText={pt('tours.customDates.fields.locationSearchEmpty')}
            clearLabel={pt('tours.customDates.actions.clearLocation')}
            value={locations[row.line] ?? ''}
            selectedOption={
              locations[row.line]
                ? {
                    value: locations[row.line],
                    label: locationLabels.get(locations[row.line]) ?? '',
                  }
                : null
            }
            disabled={disabled}
            onValueChange={(value) => {
              onSelect(row.line, value);
            }}
          />
        </StudioField>
      ))}
    </div>
  );
};

export const HazardousImportDetails = ({
  preview,
}: {
  readonly preview: WasteHazardousImportPreview;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  const locationLabels = getLocationLabels(preview);
  return (
    <>
      <p role="status">
        {pt('tools.imports.hazardous.counts', {
          year: preview.year ?? '',
          added: preview.added,
          removed: preview.removed.length,
          unchanged: preview.unchanged,
        })}
      </p>
      <p className="text-sm text-muted-foreground">{pt('tools.imports.hazardous.replaceHint')}</p>
      {preview.removed.length > 0 && (
        <details open>
          <summary>{pt('tools.imports.hazardous.removedTitle')}</summary>
          <ul className="list-disc space-y-1 pl-5">
            {preview.removed.map((row) => (
              <li key={row.id}>
                {[row.date, row.note, ...row.locationIds.map((id) => locationLabels.get(id))]
                  .filter(Boolean)
                  .join(' · ')}
              </li>
            ))}
          </ul>
        </details>
      )}
      <details>
        <summary>{pt('tools.imports.hazardous.rowsTitle')}</summary>
        <ul className="list-disc space-y-1 pl-5">
          {preview.rows.map((row) => (
            <li key={row.line}>
              {[
                row.date,
                row.note,
                locationLabels.get(row.locationId ?? ''),
                row.added ? pt('tools.imports.hazardous.new') : undefined,
              ]
                .filter(Boolean)
                .join(' · ')}
            </li>
          ))}
        </ul>
      </details>
    </>
  );
};
