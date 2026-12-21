import {
  createLocationDeleteHandler,
  createLocationSubmitHandler,
  createLocationsBulkDeleteHandler,
  reloadLocationData,
  type LocationMutationContext,
} from './waste-management.master-data.location-mutation.helpers.js';
import type { WasteMasterDataState } from './use-waste-master-data-state.js';
import type { WasteManagementSearchParams } from './search-params.js';

import {
  createWasteManagementLocationTourLink,
  createWasteManagementLocationTourLinksBulk,
  getWasteManagementMasterDataOverview,
  WasteManagementApiError,
} from './waste-management.api.js';
import {
  filterCoverageAssignmentTours,
  type CoverageAssignment,
  type CoverageTourChoices,
  type CoverageSaveOutcome,
} from './waste-management.location-fraction-coverage.js';
import { captureWasteTourAssignmentWriteAccess } from './waste-management.ui-access.js';
import { submitWasteLocationTourLinksBulkInChunks } from './waste-management.location-tour-links-bulk-client.js';
import { wasteMasterDataInputMappers } from './waste-management.master-data.forms.js';
import { resolveApiErrorCode } from './waste-management.page.support.js';

const saveCoverageAssignments = async (
  context: LocationMutationContext,
  coverage: CoverageAssignment,
  choices: CoverageTourChoices,
  canContinue: () => boolean
) => {
  const assertCurrent = () => {
    if (!canContinue()) throw new WasteManagementApiError('forbidden');
  };
  const { locationTourLinks } = await getWasteManagementMasterDataOverview({
    scope: 'locations',
    fresh: true,
  });
  assertCurrent();
  const assignments = coverage.issues.flatMap((issue) => {
    const choice = choices.get(issue.locationId);
    if (
      !choice ||
      locationTourLinks.some(
        (link) => link.locationId === issue.locationId && link.tourId === choice.tourId
      )
    )
      return [];
    const matchingTours = filterCoverageAssignmentTours(context.state.availableTours, [], {
      ...coverage,
      issues: [issue],
    });
    if (!matchingTours.some(({ id }) => id === choice.tourId)) {
      throw new WasteManagementApiError('conflict');
    }
    return [{ ...choice, locationId: issue.locationId }];
  });
  for (const assignment of assignments) {
    assertCurrent();
    await createWasteManagementLocationTourLink(assignment);
  }
  assertCurrent();
};

export const createLocationCoverageAssignmentsHandler =
  (context: LocationMutationContext) =>
  async (
    coverage: CoverageAssignment,
    choices: CoverageTourChoices,
    contextKey: string
  ): Promise<CoverageSaveOutcome> => {
    const canContinue = captureWasteTourAssignmentWriteAccess(contextKey);
    if (!canContinue || !choices.size) return 'forbidden';
    context.state.setSaving(true);
    try {
      await saveCoverageAssignments(context, coverage, choices, canContinue);
      await reloadLocationData(context);
      return canContinue() ? 'saved' : 'forbidden';
    } catch (error) {
      if (!canContinue()) return 'forbidden';
      await reloadLocationData(context).catch(() => undefined);
      return resolveApiErrorCode(error) === 'forbidden' ? 'forbidden' : 'failed';
    } finally {
      context.state.setSaving(false);
    }
  };

export const createLocationBulkAssignmentsHandler =
  (context: LocationMutationContext) => async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = context.state.bulkAssignmentsForm;
    context.state.setSaving(true);
    context.state.setMessage(null);
    context.state.setLastOutcome(null);
    try {
      await submitWasteLocationTourLinksBulkInChunks(
        wasteMasterDataInputMappers.toCreateLocationTourLinksBulkInput(
          form,
          context.selectedCollectionLocationIds
        ),
        createWasteManagementLocationTourLinksBulk
      );
      await reloadLocationData(context);
      context.state.setBulkAssignmentsDialogOpen(false);
      context.state.setSelectedLocationIds([]);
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
    onSaveCoverageAssignments: createLocationCoverageAssignmentsHandler(context),
  };
};
