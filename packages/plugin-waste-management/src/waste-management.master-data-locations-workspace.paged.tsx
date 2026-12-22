import { usePagedRouteSync } from './waste-management.table-frame.js';
import { usePluginTranslation } from '@sva/plugin-sdk';
import { StudioLoadingState } from '@sva/studio-ui-react';

import type { WasteMasterDataLocationsWorkspaceProps } from './waste-management.master-data-locations-workspace.types.js';
import { WasteMasterDataLocationsTableSection } from './waste-management.master-data-locations-workspace.parts.js';

export const WasteMasterDataPagedLocationsTable = ({
  collectionLocations,
  page,
  pageSize,
  pageCount,
  totalItems,
  pageResponseReceived = true,
  onSyncPageChange,
  ...props
}: Pick<
  WasteMasterDataLocationsWorkspaceProps,
  | 'regions'
  | 'search'
  | 'onQueryChange'
  | 'onResetFilters'
  | 'onApplyFilters'
  | 'tools'
  | 'coverageView'
  | 'cities'
  | 'streets'
  | 'houseNumbers'
  | 'collectionLocations'
  | 'locationTourLinks'
  | 'selectedLocationIds'
  | 'allFilteredLocationsSelected'
  | 'selectedCollectionLocationsCount'
  | 'hiddenSelectedLocationsCount'
  | 'matchingSelectedLocationsCount'
  | 'availableTours'
  | 'locationYear'
  | 'locationTourStatus'
  | 'page'
  | 'pageSize'
  | 'pageCount'
  | 'totalItems'
  | 'pageResponseReceived'
  | 'sortMode'
  | 'sortDirection'
  | 'onPageChange'
  | 'onSyncPageChange'
  | 'onPageSizeChange'
  | 'onToggleSelectAll'
  | 'onToggleLocation'
  | 'onOpenCreateRegion'
  | 'onOpenCreateCity'
  | 'onOpenCreateStreet'
  | 'onOpenCreateHouseNumber'
  | 'onOpenCreateLocation'
  | 'onOpenBulkAssignments'
  | 'onCopyLocation'
  | 'onDeleteLocation'
  | 'onDeleteLocations'
  | 'onOpenEditLocation'
  | 'onOpenEditTour'
  | 'getLocationLabel'
>) => {
  const pt = usePluginTranslation('wasteManagement');
  const safePage = pageResponseReceived ? (pageCount > 0 ? Math.min(page, pageCount) : 1) : page;
  usePagedRouteSync({
    page,
    safePage: props.coverageView ? page : safePage,
    onPageChange: props.onPageChange,
    onSyncPageChange,
  });

  if (!pageResponseReceived && !props.coverageView) {
    return <StudioLoadingState>{pt('masterData.messages.loading')}</StudioLoadingState>;
  }

  return (
    <WasteMasterDataLocationsTableSection
      {...props}
      collectionLocations={collectionLocations}
      page={safePage}
      pageSize={pageSize}
      pageCount={pageCount}
      totalItems={totalItems}
    />
  );
};
