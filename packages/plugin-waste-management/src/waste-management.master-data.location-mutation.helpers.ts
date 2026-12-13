import type { CollectionLocationFormState } from './waste-management.master-data.forms.js';
import {
  createWasteManagementCollectionLocation,
  deleteWasteManagementCollectionLocation,
  createWasteManagementLocationTourLinksBulk,
  updateWasteManagementCollectionLocation,
  updateWasteManagementCity,
  WasteManagementApiError,
} from './waste-management.api.js';
import { submitWasteLocationTourLinksBulkInChunks } from './waste-management.location-tour-links-bulk-client.js';
import { wasteMasterDataInputMappers } from './waste-management.master-data.forms.js';
import { applySuccess, type WasteMasterDataState } from './use-waste-master-data-state.js';
import { resolveApiErrorCode } from './waste-management.page.support.js';
import type { WasteManagementSearchParams } from './search-params.js';
import { filterCoverageAssignmentTours } from './waste-management.location-fraction-coverage.js';

type Translate = (key: string, variables?: Readonly<Record<string, string | number>>) => string;

type LocationMutationContext = {
  readonly state: WasteMasterDataState;
  readonly pt: Translate;
  readonly search: WasteManagementSearchParams;
  readonly loadOverview: (active?: boolean) => Promise<void>;
  readonly loadCollectionLocationList: () => Promise<void>;
  readonly selectedCollectionLocationIds: readonly string[];
};

const reloadLocationData = async (context: LocationMutationContext): Promise<void> => {
  await Promise.all([context.loadOverview(true), context.loadCollectionLocationList()]);
};

const resolveLocationMode = (state: WasteMasterDataState, search: WasteManagementSearchParams) =>
  search.locationsView === 'edit' ? 'edit' : state.locationDialogMode;

const resolveLocationSaveErrorMessage = (error: unknown, pt: Translate) => {
  const code = resolveApiErrorCode(error);
  if (code === 'forbidden') {
    return pt('masterData.collectionLocations.messages.saveForbidden');
  }
  if (
    error instanceof WasteManagementApiError &&
    error.message.length > 0 &&
    error.message !== error.code
  ) {
    return pt('masterData.collectionLocations.messages.saveErrorWithReason', {
      reason: error.message,
    });
  }
  return pt('masterData.collectionLocations.messages.saveError');
};

const runDeleteMessage = (pt: Translate, code: string | null | undefined, bulk: boolean) => {
  const messageKeyPrefix = bulk
    ? 'masterData.collectionLocations.bulk.messages'
    : 'masterData.collectionLocations.messages';
  if (code === 'forbidden') {
    return pt(`${messageKeyPrefix}.deleteForbidden`);
  }
  if (code === 'conflict') {
    return pt(`${messageKeyPrefix}.deleteConflict`);
  }
  return pt(`${messageKeyPrefix}.deleteError`);
};

const runLocationSave = async (
  submittedForm: CollectionLocationFormState,
  mode: 'create' | 'edit'
) => {
  if (mode === 'create') {
    await createWasteManagementCollectionLocation(
      wasteMasterDataInputMappers.toCreateCollectionLocationInput(submittedForm)
    );
    return;
  }

  await updateWasteManagementCollectionLocation(
    submittedForm.id,
    wasteMasterDataInputMappers.toUpdateCollectionLocationInput(submittedForm)
  );
};

export const createLocationSubmitHandler =
  (context: LocationMutationContext) =>
  async (
    submittedForm: CollectionLocationFormState,
    mode = resolveLocationMode(context.state, context.search),
    cityPostalCodeUpdate?: Readonly<{ cityId: string; postalCode: string }>
  ) => {
    context.state.setSaving(true);
    context.state.setMessage(null);
    context.state.setLastOutcome(null);
    try {
      await runLocationSave(submittedForm, mode);
      if (cityPostalCodeUpdate) {
        try {
          await updateWasteManagementCity(cityPostalCodeUpdate.cityId, {
            postalCode: cityPostalCodeUpdate.postalCode,
          });
        } catch {
          await reloadLocationData(context);
          context.state.setMessage({
            kind: 'warning',
            text: context.pt('masterData.collectionLocations.messages.postalCodeSaveWarning'),
          });
          return;
        }
      }
      await reloadLocationData(context);
      applySuccess(
        () => context.state.setLocationDialogOpen(false),
        context.state.setMessage,
        mode === 'create'
          ? context.pt('masterData.collectionLocations.messages.createSuccess')
          : context.pt('masterData.collectionLocations.messages.updateSuccess'),
        () =>
          context.state.setLastOutcome(
            mode === 'create' ? 'location-create-success' : 'location-update-success'
          )
      );
    } catch (saveError) {
      context.state.setMessage({
        kind: 'error',
        text: resolveLocationSaveErrorMessage(saveError, context.pt),
      });
    } finally {
      context.state.setSaving(false);
    }
  };

export const createLocationDeleteHandler =
  (context: LocationMutationContext) => async (location: { readonly id: string }) => {
    context.state.setSaving(true);
    context.state.setMessage(null);
    context.state.setLastOutcome(null);
    try {
      try {
        await deleteWasteManagementCollectionLocation(location.id);
      } catch (deleteError) {
        context.state.setMessage({
          kind: 'error',
          text: runDeleteMessage(context.pt, resolveApiErrorCode(deleteError), false),
        });
        throw deleteError;
      }

      context.state.setSelectedLocationIds((current) =>
        current.filter((selectedId) => selectedId !== location.id)
      );
      try {
        await reloadLocationData(context);
        context.state.setMessage({
          kind: 'success',
          text: context.pt('masterData.collectionLocations.messages.deleteSuccess'),
        });
      } catch {
        context.state.setMessage({
          kind: 'warning',
          text: context.pt('masterData.collectionLocations.messages.refreshAfterDeleteError'),
        });
      }
    } finally {
      context.state.setSaving(false);
    }
  };

export const createLocationsBulkDeleteHandler =
  (context: LocationMutationContext) => async (locationIds: readonly string[]) => {
    context.state.setSaving(true);
    context.state.setMessage(null);
    context.state.setLastOutcome(null);
    try {
      for (const [index, locationId] of locationIds.entries()) {
        try {
          await deleteWasteManagementCollectionLocation(locationId);
        } catch (deleteError) {
          if (resolveApiErrorCode(deleteError) === 'not_found') {
            continue;
          }

          const remainingLocationIds = locationIds.slice(index);
          context.state.setSelectedLocationIds(remainingLocationIds);
          if (index > 0) {
            try {
              await reloadLocationData(context);
            } catch {
              // The retained IDs still provide a safe retry set when reconciliation is unavailable.
            }
          }
          context.state.setMessage({
            kind: 'error',
            text:
              index > 0
                ? context.pt('masterData.collectionLocations.bulk.messages.deletePartialError', {
                    value: remainingLocationIds.length,
                  })
                : runDeleteMessage(context.pt, resolveApiErrorCode(deleteError), true),
          });
          throw deleteError;
        }
      }
      context.state.setSelectedLocationIds([]);
      try {
        await reloadLocationData(context);
        context.state.setMessage({
          kind: 'success',
          text: context.pt('masterData.collectionLocations.bulk.messages.deleteSuccess'),
        });
      } catch {
        context.state.setMessage({
          kind: 'warning',
          text: context.pt('masterData.collectionLocations.bulk.messages.refreshAfterDeleteError'),
        });
      }
    } finally {
      context.state.setSaving(false);
    }
  };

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
