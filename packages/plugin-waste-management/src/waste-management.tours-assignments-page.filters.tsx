import { useMemo, useState } from 'react';
import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button, Checkbox, Input, Select, StudioField } from '@sva/studio-ui-react';

import type { TourAssignmentLocationOption } from './waste-management.tours.locations.js';
import {
  filterTourAssignmentLocations,
  getTourAssignmentFilterOptions,
  resolveValidTourAssignmentScope,
} from './waste-management.tours-assignments-page.options.js';
import { WastePanelTableTopBar } from './waste-management.table-frame.js';

type Option = readonly [string, string];
type FilterProps = Readonly<{
  searchQuery: string;
  regionFilter: string;
  cityFilter: string;
  streetFilter: string;
  includeMatchingOtherTours: boolean;
  regionOptions: readonly Option[];
  cityOptions: readonly Option[];
  streetOptions: readonly Option[];
  onSearchQueryChange: (value: string) => void;
  onRegionFilterChange: (value: string) => void;
  onCityFilterChange: (value: string) => void;
  onStreetFilterChange: (value: string) => void;
  onIncludeMatchingOtherToursChange: (value: boolean) => void;
  onResetFilters: () => void;
}>;

const TourAssignmentLocationFilter = ({
  id,
  label,
  unsetLabel,
  value,
  options,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly unsetLabel: string;
  readonly value: string;
  readonly options: readonly Option[];
  readonly onChange: (value: string) => void;
}) => (
  <div className="min-w-[180px]">
    <StudioField id={id} label={label}>
      <Select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{unsetLabel}</option>
        {options.map(([optionId, name]) => (
          <option key={optionId} value={optionId}>
            {name}
          </option>
        ))}
      </Select>
    </StudioField>
  </div>
);

export const TourAssignmentsPageFilters = ({
  searchQuery,
  regionFilter,
  cityFilter,
  streetFilter,
  includeMatchingOtherTours,
  regionOptions,
  cityOptions,
  streetOptions,
  onSearchQueryChange,
  onRegionFilterChange,
  onCityFilterChange,
  onStreetFilterChange,
  onIncludeMatchingOtherToursChange,
  onResetFilters,
}: FilterProps) => {
  const pt = usePluginTranslation('wasteManagement');
  const activeFilters = [
    ['filters.searchLabel', searchQuery.trim()],
    ['masterData.collectionLocations.fields.regionId', regionOptions.find(([id]) => id === regionFilter)?.[1]],
    ['masterData.collectionLocations.fields.cityId', cityOptions.find(([id]) => id === cityFilter)?.[1]],
    ['masterData.collectionLocations.fields.streetId', streetOptions.find(([id]) => id === streetFilter)?.[1]],
  ] as const;
  return (
    <WastePanelTableTopBar
      activeFilters={activeFilters.map(([key, value]) =>
        value ? <span key={key}>{pt(key)} · {value}</span> : null
      )}
    >
      <div className="flex w-full flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <StudioField id="waste-tour-assignment-search" label={pt('filters.searchLabel')}>
            <Input
              id="waste-tour-assignment-search"
              value={searchQuery}
              placeholder={pt('tours.assignments.workspace.searchPlaceholder')}
              onChange={(event) => onSearchQueryChange(event.target.value)}
            />
          </StudioField>
        </div>
        <TourAssignmentLocationFilter
          id="waste-tour-assignment-region-filter"
          label={pt('masterData.collectionLocations.fields.regionId')}
          unsetLabel={pt('masterData.collectionLocations.fields.regionUnset')}
          value={regionFilter}
          options={regionOptions}
          onChange={onRegionFilterChange}
        />
        <TourAssignmentLocationFilter
          id="waste-tour-assignment-city-filter"
          label={pt('masterData.collectionLocations.fields.cityId')}
          unsetLabel={pt('masterData.collectionLocations.fields.cityUnset')}
          value={cityFilter}
          options={cityOptions}
          onChange={onCityFilterChange}
        />
        <TourAssignmentLocationFilter
          id="waste-tour-assignment-street-filter"
          label={pt('masterData.collectionLocations.fields.streetId')}
          unsetLabel={pt('masterData.collectionLocations.fields.streetUnset')}
          value={streetFilter}
          options={streetOptions}
          onChange={onStreetFilterChange}
        />
        <Button
          type="button"
          variant="tertiary"
          disabled={
            !searchQuery && !regionFilter && !cityFilter && !streetFilter && !includeMatchingOtherTours
          }
          onClick={onResetFilters}
        >
          {pt('tours.assignments.actions.resetFilters')}
        </Button>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <Checkbox
          checked={includeMatchingOtherTours}
          onChange={(event) => onIncludeMatchingOtherToursChange(event.currentTarget.checked)}
        />
        {pt('tours.assignments.workspace.includeMatchingOtherTours')}
      </label>
    </WastePanelTableTopBar>
  );
};

export const useTourAssignmentLocationFilters = (
  locations: readonly TourAssignmentLocationOption[],
  resetPage: () => void
) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [streetFilter, setStreetFilter] = useState('');
  const [includeMatchingOtherTours, setIncludeMatchingOtherTours] = useState(false);

  const { regionOptions, cityOptions, streetOptions } = useMemo(
    () => getTourAssignmentFilterOptions(locations, regionFilter, cityFilter),
    [locations, regionFilter, cityFilter]
  );

  const filteredLocations = useMemo(
    () =>
      filterTourAssignmentLocations(
        locations,
        searchQuery,
        regionFilter,
        cityFilter,
        streetFilter,
        includeMatchingOtherTours
      ),
    [locations, searchQuery, regionFilter, cityFilter, streetFilter, includeMatchingOtherTours]
  );

  const changeSearchQuery = (query: string) => {
    setSearchQuery(query);
    resetPage();
  };

  const changeStreetFilter = (street: string) => {
    setStreetFilter(street);
    resetPage();
  };

  const resetFilters = () => {
    setSearchQuery('');
    setRegionFilter('');
    setCityFilter('');
    setStreetFilter('');
    setIncludeMatchingOtherTours(false);
    resetPage();
  };

  const changeScope = (region: string, city: string) => {
    const { nextCity, nextStreet } = resolveValidTourAssignmentScope(
      locations,
      region,
      city,
      streetFilter
    );
    setRegionFilter(region);
    setCityFilter(nextCity);
    setStreetFilter(nextStreet);
    resetPage();
  };

  return {
    filteredLocations,
    filterProps: {
      searchQuery,
      regionFilter,
      cityFilter,
      streetFilter,
      includeMatchingOtherTours,
      regionOptions,
      cityOptions,
      streetOptions,
      onSearchQueryChange: changeSearchQuery,
      onRegionFilterChange: (value: string) => changeScope(value, cityFilter),
      onCityFilterChange: (value: string) => changeScope(regionFilter, value),
      onStreetFilterChange: changeStreetFilter,
      onIncludeMatchingOtherToursChange: (value) => {
        setIncludeMatchingOtherTours(value);
        resetPage();
      },
      onResetFilters: resetFilters,
    } satisfies FilterProps,
  };
};
