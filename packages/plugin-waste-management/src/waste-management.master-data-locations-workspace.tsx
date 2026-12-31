import { usePluginTranslation } from '@sva/plugin-sdk';
import { Button } from '@sva/studio-ui-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { WasteLocationFractionCoverageCheck } from './waste-management.location-fraction-coverage-check.js';
import { createLocationsTableMaps } from './waste-management.master-data-locations-table.helpers.js';
import { WasteMasterDataPagedLocationsTable } from './waste-management.master-data-locations-workspace.paged.js';
import type { WasteMasterDataLocationsWorkspaceProps } from './waste-management.master-data-locations-workspace.types.js';

import { useWasteManagementUiAccess } from './waste-management.ui-access.js';

const noFractions: NonNullable<WasteMasterDataLocationsWorkspaceProps['fractions']> = [];

export const WasteMasterDataLocationsWorkspace = (
  props: WasteMasterDataLocationsWorkspaceProps
) => {
  const pt = usePluginTranslation('wasteManagement');
  const access = useWasteManagementUiAccess('locations');
  const contextKey =
    props.coverageContextKey ??
    (access.canRead && access.canManageTours ? access.contextKey : null);
  const [coverageOpen, setCoverageOpen] = useState(false);
  const checkButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  useLayoutEffect(() => {
    if (!coverageOpen && returnFocus.current) {
      returnFocus.current = false;
      checkButtonRef.current?.focus();
    }
  }, [coverageOpen]);
  return (
    <WasteLocationFractionCoverageCheck
      open={coverageOpen}
      onEnd={() => {
        returnFocus.current = true;
        setCoverageOpen(false);
      }}
      locations={props.auditCollectionLocations ?? props.collectionLocations}
      cities={props.auditCities ?? props.cities}
      regions={props.auditRegions ?? props.regions}
      fractions={props.fractions ?? noFractions}
      fractionsStatus={props.fractionsStatus}
      toursStatus={props.toursStatus}
      tours={props.availableTours}
      links={props.locationTourLinks}
      maps={createLocationsTableMaps({
        ...props,
        locationTourStatus: undefined,
        locationYear: undefined,
      })}
      contextKey={contextKey}
      saving={Boolean(props.savingCoverage)}
      onSave={props.onSaveCoverageAssignments}
      search={props.search}
      onOpenEditTour={props.onOpenEditTour}
      onOpenEditLocation={props.onOpenEditLocation}
      getLocationLabel={props.getLocationLabel}
    >
      {(form, view) => (
        <>
          {form}
          <WasteMasterDataPagedLocationsTable
            {...props}
            coverageView={view}
            tools={
              <Button
                ref={checkButtonRef}
                type="button"
                variant="secondary"
                aria-expanded={coverageOpen}
                aria-controls="waste-location-coverage"
                onClick={() => setCoverageOpen(!coverageOpen)}
              >
                {pt('filters.coverage')}
              </Button>
            }
          />
        </>
      )}
    </WasteLocationFractionCoverageCheck>
  );
};
