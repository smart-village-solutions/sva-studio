import type {
  WasteCollectionLocationRecord,
  WasteLocationTourLinkRecord,
  WasteTourRecord,
} from '@sva/waste-management-contracts';
import { formatCalendarDate, usePluginTranslation } from '@sva/plugin-sdk';
import { Badge, SearchableSelect, StudioTableValueAction } from '@sva/studio-ui-react';

import type {
  CoverageAssignment,
  CoverageTourChoices,
  WasteLocationFractionCoverageIssue,
} from './waste-management.location-fraction-coverage.js';
import { filterCoverageAssignmentTours } from './waste-management.location-fraction-coverage.js';
import type {
  WasteMasterDataLocationsTableMaps,
  WasteMasterDataLocationsTableProps,
} from './waste-management.master-data-locations-table.types.js';
import {
  WasteLocationsRowTours,
  resolveLocationRowProjection,
} from './waste-management.master-data-locations-table.views.row.js';
import { formatTourDateRange } from './waste-management.tours.presentation.js';
import { WasteTableSortButton } from './waste-management.tours.table.parts.js';

const prefix = 'masterData.locationsWorkspace.coverage';
export const coverageColumns = [
  { field: 'city', key: 'masterData.locationsWorkspace.table.city' },
  { field: 'address', key: `${prefix}.addressColumn` },
  { field: 'status', key: `${prefix}.statusColumn` },
  { field: 'gap', key: `${prefix}.gapsColumn` },
  { field: 'tours', key: `${prefix}.assignedTours` },
] as const;
export type CoverageSort = {
  field: (typeof coverageColumns)[number]['field'];
  direction: 'asc' | 'desc';
};
export type CoverageRow = {
  location: WasteCollectionLocationRecord;
  issue?: WasteLocationFractionCoverageIssue;
};

export const CoverageTableHeader = ({
  sort,
  onSort,
  canAssign,
}: {
  sort: CoverageSort;
  onSort: (field: CoverageSort['field']) => void;
  canAssign: boolean;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  const ariaDirection = sort.direction === 'asc' ? 'ascending' : 'descending';
  return (
    <thead className="bg-surface-inset text-left text-[13px] text-foreground">
      <tr className="border-b border-border/70">
        {coverageColumns.map(({ field, key }) => (
          <th
            key={field}
            scope="col"
            className="px-3 py-3"
            aria-sort={sort.field === field ? ariaDirection : undefined}
          >
            <WasteTableSortButton
              label={pt(key)}
              active={sort.field === field}
              direction={sort.direction}
              onClick={() => onSort(field)}
            />
          </th>
        ))}
        {canAssign ? (
          <th scope="col" className="min-w-60 px-3 py-3">
            {pt(`${prefix}.assignTour`)}
          </th>
        ) : null}
      </tr>
    </thead>
  );
};

const CoverageGaps = ({ issue }: Pick<CoverageRow, 'issue'>) => {
  const pt = usePluginTranslation('wasteManagement');
  return issue ? (
    <ul className="space-y-1">
      {issue.gaps.map(({ startDate, endDate }) => (
        <li key={startDate} className="whitespace-nowrap">
          {pt(`${prefix}.range`, {
            startDate: formatCalendarDate(startDate) ?? startDate,
            endDate: formatCalendarDate(endDate) ?? endDate,
          })}
        </li>
      ))}
    </ul>
  ) : null;
};

const CoverageTourSelect = ({
  locationId,
  label,
  choice,
  tours,
  saving,
  onChoose,
}: {
  locationId: string;
  label: string;
  choice: string;
  tours: readonly WasteTourRecord[];
  saving: boolean;
  onChoose: (tourId: string) => void;
}) => {
  const pt = usePluginTranslation('wasteManagement');
  const options = tours.map((tour) => ({
    value: tour.id,
    label: tour.name,
    description: formatTourDateRange(pt, tour),
  }));
  const description = options.find((option) => option.value === choice)?.description;
  const id = `waste-coverage-tour-${locationId}`;
  if (!options.length && !choice)
    return <span className="text-muted-foreground">{pt(`${prefix}.noMatchingTours`)}</span>;
  return (
    <>
      <SearchableSelect
        id={id}
        label={pt(`${prefix}.assignTourForLocation`, { value: label })}
        showLabel={false}
        value={choice}
        options={options}
        placeholder={pt('masterData.collectionLocations.bulk.fields.tourUnset')}
        searchPlaceholder={pt(`${prefix}.searchTours`)}
        emptyText={pt(`${prefix}.noMatchingTours`)}
        clearLabel={pt(`${prefix}.clearTour`)}
        disabled={saving}
        describedBy={description ? `${id}-validity` : undefined}
        onValueChange={onChoose}
      />
      {description ? (
        <p id={`${id}-validity`} className="mt-1 text-xs text-muted-foreground">
          {description}
        </p>
      ) : null}
    </>
  );
};

type CoverageTableRowProps = Pick<
  WasteMasterDataLocationsTableProps,
  'search' | 'onOpenEditTour' | 'getLocationLabel'
> & {
  row: CoverageRow;
  maps: WasteMasterDataLocationsTableMaps;
  coverage: CoverageAssignment;
  tours: readonly WasteTourRecord[];
  links: readonly WasteLocationTourLinkRecord[];
  choices: CoverageTourChoices;
  canAssign: boolean;
  saving: boolean;
  onChoose: (locationId: string, tourId: string) => void;
  onEditLocation: (location: WasteCollectionLocationRecord, coverage: CoverageAssignment) => void;
};

const statusVariant = {
  missing: 'destructive',
  incomplete: 'secondary',
  covered: 'outline',
} as const;

export const CoverageTableRow = ({
  row: { location, issue },
  maps,
  coverage,
  tours,
  links,
  choices,
  canAssign,
  saving,
  search,
  onOpenEditTour,
  getLocationLabel,
  onChoose,
  onEditLocation,
}: CoverageTableRowProps) => {
  const pt = usePluginTranslation('wasteManagement');
  const { cityName, regionName, streetName, houseNumberName, linkedTours } =
    resolveLocationRowProjection(location, maps);
  const city = cityName ?? pt('masterData.locationsWorkspace.table.cityUnavailable');
  const street = streetName ?? pt('masterData.collectionLocations.meta.allStreets');
  const houseNumber =
    houseNumberName ??
    (streetName ? pt('masterData.collectionLocations.meta.allHouseNumbers') : undefined);
  const status = issue?.kind ?? 'covered';
  const singleCoverage = issue ? { ...coverage, issues: [issue] } : null;
  return (
    <tr className="border-b border-border-subtle align-top text-sm text-foreground">
      <th scope="row" className="px-3 py-3 text-left">
        {singleCoverage ? (
          <StudioTableValueAction
            type="button"
            onClick={() => onEditLocation(location, singleCoverage)}
          >
            {city}
          </StudioTableValueAction>
        ) : (
          city
        )}
        {regionName ? (
          <p className="text-xs font-normal text-muted-foreground">{regionName}</p>
        ) : null}
      </th>
      <td className="min-w-36 px-3 py-3">
        {street}
        {houseNumber ? (
          <span className="block text-xs text-muted-foreground">{houseNumber}</span>
        ) : null}
      </td>
      <td className="min-w-36 px-3 py-3">
        <Badge variant={statusVariant[status]}>{pt(`${prefix}.${status}`)}</Badge>
      </td>
      <td className="px-3 py-3">
        <CoverageGaps issue={issue} />
      </td>
      <WasteLocationsRowTours
        linkedTours={linkedTours}
        search={search}
        onOpenEditTour={onOpenEditTour}
      />
      {canAssign ? (
        <td className="min-w-60 px-3 py-3">
          {singleCoverage ? (
            <CoverageTourSelect
              locationId={location.id}
              label={getLocationLabel(location)}
              choice={choices.get(location.id)?.tourId ?? ''}
              tours={filterCoverageAssignmentTours(tours, links, singleCoverage)}
              saving={saving}
              onChoose={(tourId) => onChoose(location.id, tourId)}
            />
          ) : null}
        </td>
      ) : null}
    </tr>
  );
};
