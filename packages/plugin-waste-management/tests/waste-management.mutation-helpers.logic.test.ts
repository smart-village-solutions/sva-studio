import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CollectionLocationFormState } from '../src/waste-management.master-data.forms.js';
import {
  createLocationDeleteHandler,
  createLocationSubmitHandler,
  createLocationsBulkDeleteHandler,
} from '../src/waste-management.master-data.location-mutation.helpers.js';
import { createLocationBulkAssignmentsHandler } from '../src/waste-management.master-data.location-mutations.js';
import { createToursAssignmentSubmitHandler } from '../src/waste-management.tours.assignment-mutation.helpers.js';

const createWasteManagementCollectionLocationMock = vi.hoisted(() => vi.fn(async () => undefined));
const updateWasteManagementCollectionLocationMock = vi.hoisted(() => vi.fn(async () => undefined));
const updateWasteManagementCityMock = vi.hoisted(() => vi.fn(async () => undefined));
const deleteWasteManagementCollectionLocationMock = vi.hoisted(() => vi.fn(async () => undefined));
const createWasteManagementLocationTourLinksBulkMock = vi.hoisted(() =>
  vi.fn(async () => undefined)
);
const createWasteManagementLocationTourLinkMock = vi.hoisted(() => vi.fn(async () => undefined));
const deleteWasteManagementLocationTourLinkMock = vi.hoisted(() => vi.fn(async () => undefined));
const updateWasteManagementLocationTourLinkMock = vi.hoisted(() => vi.fn(async () => undefined));
const getWasteManagementMasterDataOverviewMock = vi.hoisted(() => vi.fn());
const submitWasteLocationTourLinksBulkInChunksMock = vi.hoisted(() => vi.fn(async () => undefined));
const applySuccessMock = vi.hoisted(() =>
  vi.fn((close, setMessage, message, setOutcome) => {
    close();
    setMessage({ kind: 'success', text: message });
    setOutcome();
  })
);

vi.mock('../src/waste-management.api.js', () => ({
  WasteManagementApiError: class WasteManagementApiError extends Error {
    code: string;

    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  },
  createWasteManagementCollectionLocation: (
    ...args: Parameters<typeof createWasteManagementCollectionLocationMock>
  ) => createWasteManagementCollectionLocationMock(...args),
  updateWasteManagementCollectionLocation: (
    ...args: Parameters<typeof updateWasteManagementCollectionLocationMock>
  ) => updateWasteManagementCollectionLocationMock(...args),
  updateWasteManagementCity: (...args: Parameters<typeof updateWasteManagementCityMock>) =>
    updateWasteManagementCityMock(...args),
  deleteWasteManagementCollectionLocation: (
    ...args: Parameters<typeof deleteWasteManagementCollectionLocationMock>
  ) => deleteWasteManagementCollectionLocationMock(...args),
  createWasteManagementLocationTourLinksBulk: (
    ...args: Parameters<typeof createWasteManagementLocationTourLinksBulkMock>
  ) => createWasteManagementLocationTourLinksBulkMock(...args),
  createWasteManagementLocationTourLink: (
    ...args: Parameters<typeof createWasteManagementLocationTourLinkMock>
  ) => createWasteManagementLocationTourLinkMock(...args),
  deleteWasteManagementLocationTourLink: (
    ...args: Parameters<typeof deleteWasteManagementLocationTourLinkMock>
  ) => deleteWasteManagementLocationTourLinkMock(...args),
  updateWasteManagementLocationTourLink: (
    ...args: Parameters<typeof updateWasteManagementLocationTourLinkMock>
  ) => updateWasteManagementLocationTourLinkMock(...args),
  getWasteManagementMasterDataOverview: getWasteManagementMasterDataOverviewMock,
}));

vi.mock('../src/waste-management.location-tour-links-bulk-client.js', () => ({
  submitWasteLocationTourLinksBulkInChunks: (
    ...args: Parameters<typeof submitWasteLocationTourLinksBulkInChunksMock>
  ) => submitWasteLocationTourLinksBulkInChunksMock(...args),
}));

vi.mock('../src/use-waste-master-data-state.js', () => ({
  applySuccess: (...args: Parameters<typeof applySuccessMock>) => applySuccessMock(...args),
}));

vi.mock('../src/waste-management.page.support.js', () => ({
  resolveApiErrorCode: (error: unknown) =>
    typeof error === 'object' && error !== null && 'code' in error
      ? ((error as { code?: string }).code ?? null)
      : null,
}));

const createLocationState = () => ({
  bulkAssignmentsForm: {
    tourId: 'tour-1',
    startDate: '2026-06-01',
    endDate: '2026-06-30',
  },
  locationDialogMode: 'create' as const,
  setSaving: vi.fn(),
  setMessage: vi.fn(),
  setLastOutcome: vi.fn(),
  setLocationDialogOpen: vi.fn(),
  setSelectedLocationIds: vi.fn(),
  setBulkAssignmentsDialogOpen: vi.fn(),
});

const createLocationForm = (): CollectionLocationFormState => ({
  id: 'location-1',
  regionId: 'region-1',
  cityId: 'city-1',
  streetId: 'street-1',
  houseNumberId: 'house-1',
  active: true,
});

const pt = (key: string, variables?: Readonly<Record<string, string | number>>) =>
  variables ? `${key}:${JSON.stringify(variables)}` : key;

describe('waste-management mutation helper logic', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('submits a new location, reloads overview and applies success state', async () => {
    const state = createLocationState();
    const loadOverview = vi.fn(async () => undefined);
    const loadCollectionLocationList = vi.fn(async () => undefined);
    const handler = createLocationSubmitHandler({
      state: state as never,
      pt,
      search: { locationsView: 'list' } as never,
      loadOverview,
      loadCollectionLocationList,
      selectedCollectionLocationIds: [],
    });

    await handler(createLocationForm());

    expect(createWasteManagementCollectionLocationMock).toHaveBeenCalledOnce();
    expect(loadOverview).toHaveBeenCalledWith(true);
    expect(loadCollectionLocationList).toHaveBeenCalledOnce();
    expect(applySuccessMock).toHaveBeenCalledOnce();
    expect(state.setLocationDialogOpen).toHaveBeenCalledWith(false);
    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'success',
      text: 'masterData.collectionLocations.messages.createSuccess',
    });
    expect(state.setLastOutcome).toHaveBeenCalledWith('location-create-success');
  });

  it('updates the selected city postal code after saving the collection location', async () => {
    const state = {
      ...createLocationState(),
      overview: {
        cities: [{ id: 'city-1', name: 'Weisen', regionId: 'region-1' }],
      },
    };
    const handler = createLocationSubmitHandler({
      state: state as never,
      pt,
      search: { locationsView: 'edit' } as never,
      loadOverview: vi.fn(async () => undefined),
      loadCollectionLocationList: vi.fn(async () => undefined),
      selectedCollectionLocationIds: [],
    });

    await handler(createLocationForm(), 'edit', { cityId: 'city-1', postalCode: '19336' });

    expect(updateWasteManagementCityMock).toHaveBeenCalledWith('city-1', {
      postalCode: '19336',
    });
    expect(updateWasteManagementCollectionLocationMock).toHaveBeenCalledOnce();
    expect(updateWasteManagementCollectionLocationMock.mock.invocationCallOrder[0]).toBeLessThan(
      updateWasteManagementCityMock.mock.invocationCallOrder[0] ?? 0
    );
  });

  it('reports a partial save when the postal code update fails after the location was saved', async () => {
    updateWasteManagementCityMock.mockRejectedValueOnce(new Error('city update failed'));
    const state = {
      ...createLocationState(),
      overview: {
        cities: [{ id: 'city-1', name: 'Weisen', regionId: 'region-1' }],
      },
    };
    const loadOverview = vi.fn(async () => undefined);
    const loadCollectionLocationList = vi.fn(async () => undefined);
    const handler = createLocationSubmitHandler({
      state: state as never,
      pt,
      search: { locationsView: 'edit' } as never,
      loadOverview,
      loadCollectionLocationList,
      selectedCollectionLocationIds: [],
    });

    await handler(createLocationForm(), 'edit', { cityId: 'city-1', postalCode: '19336' });

    expect(updateWasteManagementCollectionLocationMock).toHaveBeenCalledOnce();
    expect(loadOverview).toHaveBeenCalledWith(true);
    expect(loadCollectionLocationList).toHaveBeenCalledOnce();
    expect(applySuccessMock).not.toHaveBeenCalled();
    expect(state.setLocationDialogOpen).not.toHaveBeenCalled();
    expect(state.setMessage).toHaveBeenLastCalledWith({
      kind: 'warning',
      text: 'masterData.collectionLocations.messages.postalCodeSaveWarning',
    });
  });

  it('maps delete conflicts to the singular delete error message', async () => {
    const state = createLocationState();
    const loadOverview = vi.fn(async () => undefined);
    const deleteError = { code: 'conflict' };
    deleteWasteManagementCollectionLocationMock.mockRejectedValueOnce(deleteError);
    const handler = createLocationDeleteHandler({
      state: state as never,
      pt,
      search: { locationsView: 'list' } as never,
      loadOverview,
      loadCollectionLocationList: vi.fn(async () => undefined),
      selectedCollectionLocationIds: [],
    });

    await expect(handler({ id: 'location-9' })).rejects.toBe(deleteError);

    expect(state.setMessage).toHaveBeenLastCalledWith({
      kind: 'error',
      text: 'masterData.collectionLocations.messages.deleteConflict',
    });
  });

  it('preserves a successful location deletion when the following refresh fails', async () => {
    const state = createLocationState();
    const handler = createLocationDeleteHandler({
      state: state as never,
      pt,
      search: { locationsView: 'list' } as never,
      loadOverview: vi.fn(async () => {
        throw new Error('refresh failed');
      }),
      loadCollectionLocationList: vi.fn(async () => undefined),
      selectedCollectionLocationIds: ['location-1'],
    });

    await expect(handler({ id: 'location-1' })).resolves.toBeUndefined();

    expect(state.setSelectedLocationIds).toHaveBeenCalledOnce();
    expect(state.setMessage).toHaveBeenLastCalledWith({
      kind: 'warning',
      text: 'masterData.collectionLocations.messages.refreshAfterDeleteError',
    });
  });

  it('retains only undeleted location ids after a partial bulk failure', async () => {
    const state = createLocationState();
    const deleteError = { code: 'forbidden' };
    deleteWasteManagementCollectionLocationMock
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(deleteError);
    const loadOverview = vi.fn(async () => undefined);
    const loadCollectionLocationList = vi.fn(async () => undefined);
    const handler = createLocationsBulkDeleteHandler({
      state: state as never,
      pt,
      search: { locationsView: 'list' } as never,
      loadOverview,
      loadCollectionLocationList,
      selectedCollectionLocationIds: ['location-1', 'location-2', 'location-3'],
    });

    await expect(handler(['location-1', 'location-2', 'location-3'])).rejects.toBe(deleteError);

    expect(deleteWasteManagementCollectionLocationMock).not.toHaveBeenCalledWith('location-3');
    expect(state.setSelectedLocationIds).toHaveBeenCalledWith(['location-2', 'location-3']);
    expect(loadOverview).toHaveBeenCalledWith(true);
    expect(loadCollectionLocationList).toHaveBeenCalledOnce();
    expect(state.setMessage).toHaveBeenLastCalledWith({
      kind: 'error',
      text: 'masterData.collectionLocations.bulk.messages.deletePartialError:{"value":2}',
    });
  });

  it('treats already absent locations as an idempotent bulk-delete success', async () => {
    const state = createLocationState();
    deleteWasteManagementCollectionLocationMock
      .mockRejectedValueOnce({ code: 'not_found' })
      .mockResolvedValueOnce(undefined);
    const handler = createLocationsBulkDeleteHandler({
      state: state as never,
      pt,
      search: { locationsView: 'list' } as never,
      loadOverview: vi.fn(async () => undefined),
      loadCollectionLocationList: vi.fn(async () => undefined),
      selectedCollectionLocationIds: ['location-1', 'location-2'],
    });

    await expect(handler(['location-1', 'location-2'])).resolves.toBeUndefined();
    expect(state.setSelectedLocationIds).toHaveBeenCalledWith([]);
    expect(state.setMessage).toHaveBeenLastCalledWith({
      kind: 'success',
      text: 'masterData.collectionLocations.bulk.messages.deleteSuccess',
    });
  });

  it('maps forbidden bulk assignment errors to the dedicated bulk message', async () => {
    const state = createLocationState();
    const loadOverview = vi.fn(async () => undefined);
    submitWasteLocationTourLinksBulkInChunksMock.mockRejectedValueOnce({ code: 'forbidden' });
    const handler = createLocationBulkAssignmentsHandler({
      state: state as never,
      pt,
      search: { locationsView: 'list' } as never,
      loadOverview,
      loadCollectionLocationList: vi.fn(async () => undefined),
      selectedCollectionLocationIds: ['location-1', 'location-2'],
    });

    await handler({ preventDefault: vi.fn() } as never);

    expect(state.setMessage).toHaveBeenLastCalledWith({
      kind: 'error',
      text: 'masterData.collectionLocations.bulk.messages.assignForbidden',
    });
  });

  it('confirms updated assignments through a fresh read after writes', async () => {
    const initial = [
      { id: 'link-1', locationId: 'location-1', tourId: 'tour-1' },
      { id: 'link-2', locationId: 'location-2', tourId: 'tour-1' },
    ];
    const confirmed = [initial[1], { id: 'link-3', locationId: 'location-3', tourId: 'tour-1' }];
    const state = {
      masterDataOverview: { locationTourLinks: initial },
      setMasterDataOverview: vi.fn(),
      setSaving: vi.fn(),
      setMessage: vi.fn(),
    };
    getWasteManagementMasterDataOverviewMock
      .mockResolvedValueOnce(state.masterDataOverview)
      .mockResolvedValueOnce({ locationTourLinks: confirmed });
    const handler = createToursAssignmentSubmitHandler({
      state: state as never,
      pt,
    });

    await expect(
      handler(
        'tour-1',
        new Map([
          ['location-1', false],
          ['location-3', true],
        ]),
        () => true
      )
    ).resolves.toBe(true);

    expect(submitWasteLocationTourLinksBulkInChunksMock).toHaveBeenCalledOnce();
    expect(deleteWasteManagementLocationTourLinkMock).toHaveBeenCalledExactlyOnceWith('link-1');
    expect(updateWasteManagementLocationTourLinkMock).not.toHaveBeenCalled();
    expect(getWasteManagementMasterDataOverviewMock).toHaveBeenLastCalledWith({
      scope: 'locations', fresh: true,
    });
    expect(state.setMasterDataOverview).toHaveBeenLastCalledWith({ locationTourLinks: confirmed });
    expect(state.setMessage).toHaveBeenLastCalledWith({
      kind: 'success',
      text: 'tours.assignments.messages.updateSuccess',
    });
  });

  it('keeps the editor open on readback failure and deletes only the remaining link on retry', async () => {
    const first = { id: 'link-1', locationId: 'location-1', tourId: 'tour-1' };
    const second = { id: 'link-2', locationId: 'location-2', tourId: 'tour-1' };
    const state = {
      masterDataOverview: { locationTourLinks: [first, second] },
      setMasterDataOverview: vi.fn(),
      setSaving: vi.fn(),
      setMessage: vi.fn(),
    };
    getWasteManagementMasterDataOverviewMock
      .mockResolvedValueOnce(state.masterDataOverview)
      .mockRejectedValueOnce(new Error('readback unavailable'))
      .mockResolvedValueOnce({ locationTourLinks: [second] })
      .mockResolvedValueOnce({ locationTourLinks: [] });
    deleteWasteManagementLocationTourLinkMock
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('temporary failure'))
      .mockResolvedValueOnce(undefined);
    const handler = createToursAssignmentSubmitHandler({ state: state as never, pt });
    const changes = new Map([[first.locationId, false], [second.locationId, false]]);

    await expect(handler('tour-1', changes, () => true)).resolves.toBe(false);
    expect(state.setMessage).toHaveBeenLastCalledWith({
      kind: 'error',
      text: 'tours.assignments.messages.saveError',
    });
    await expect(handler('tour-1', changes, () => true)).resolves.toBe(true);
    expect(deleteWasteManagementLocationTourLinkMock.mock.calls).toEqual([
      ['link-1'], ['link-2'], ['link-2'],
    ]);
  });
});
