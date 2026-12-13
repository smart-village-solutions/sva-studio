import {
  createLocationDeleteHandler,
  createLocationSubmitHandler,
  createLocationsBulkDeleteHandler,
  reloadLocationData,
  type LocationMutationContext,
} from './waste-management.master-data.location-mutation.helpers.js';
import type { WasteMasterDataState } from './use-waste-master-data-state.js';
import type { WasteManagementSearchParams } from './search-params.js';

import { createWasteManagementLocationTourLinksBulk } from './waste-management.api.js';
import { filterCoverageAssignmentTours } from './waste-management.location-fraction-coverage.js';
import { submitWasteLocationTourLinksBulkInChunks } from './waste-management.location-tour-links-bulk-client.js';
import { wasteMasterDataInputMappers } from './waste-management.master-data.forms.js';
import { resolveApiErrorCode } from './waste-management.page.support.js';

export const createLocationBulkAssignmentsHandler =
  (context: LocationMutationContext) => async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = context.state.bulkAssignmentsForm;
    const coverage = form.coverageAssignment;
    if (
      coverage &&
      !filterCoverageAssignmentTours(
        context.state.availableTours,
        context.state.overview?.locationTourLinks ?? [],
        coverage
      ).some(({ id }) => id === form.tourId)
    ) {
      context.state.setMessage({
        kind: 'error',
        text: context.pt('masterData.locationsWorkspace.coverage.noMatchingTours'),
      });
      return;
    }
    context.state.setSaving(true);
    context.state.setMessage(null);
    context.state.setLastOutcome(null);
    try {
      await submitWasteLocationTourLinksBulkInChunks(
        wasteMasterDataInputMappers.toCreateLocationTourLinksBulkInput(
          form,
          coverage?.issues.map(({ locationId }) => locationId) ??
            context.selectedCollectionLocationIds
        ),
        createWasteManagementLocationTourLinksBulk
      );
      await reloadLocationData(context);
      context.state.setBulkAssignmentsDialogOpen(false);
      if (!coverage) context.state.setSelectedLocationIds([]);
      context.state.setMessage({
        kind: 'success',
        text: context.pt('masterData.collectionLocations.bulk.messages.assignSuccess'),
      });
    } catch (saveError) {
      const code = resolveApiErrorCode(saveError);
      context.state.setMessage({
        kind: 'error',
        text:
          code === 'forbidden'
            ? context.pt('masterData.collectionLocations.bulk.messages.assignForbidden')
            : context.pt('masterData.collectionLocations.bulk.messages.assignError'),
      });
    } finally {
      context.state.setSaving(false);
    }
  };

type Translate = (key: string, variables?: Readonly<Record<string, string | number>>) => string;

export const createWasteMasterDataLocationMutations = ({
  state,
  pt,
  search,
  loadOverview,
  loadCollectionLocationList,
  selectedCollectionLocationIds,
}: {
  state: WasteMasterDataState;
  pt: Translate;
  search: WasteManagementSearchParams;
  loadOverview: (active?: boolean) => Promise<void>;
  loadCollectionLocationList: () => Promise<void>;
  selectedCollectionLocationIds: readonly string[];
}) => {
  const context = {
    state,
    pt,
    search,
    loadOverview,
    loadCollectionLocationList,
    selectedCollectionLocationIds,
  };

  return {
    onSubmitLocation: createLocationSubmitHandler(context),
    onDeleteLocation: createLocationDeleteHandler(context),
    onDeleteLocations: createLocationsBulkDeleteHandler(context),
    onSubmitBulkAssignments: createLocationBulkAssignmentsHandler(context),
  };
};
