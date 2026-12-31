import { describe, expect, it, vi } from 'vitest';

const createWasteManagementCollectionLocationMock = vi.hoisted(() => vi.fn(async () => undefined));
const updateWasteManagementCollectionLocationMock = vi.hoisted(() => vi.fn(async () => undefined));
const deleteWasteManagementCollectionLocationMock = vi.hoisted(() => vi.fn(async () => undefined));
const createWasteManagementLocationTourLinksBulkMock = vi.hoisted(() =>
  vi.fn(async () => undefined)
);

const createWasteManagementLocationTourLinkMock = vi.hoisted(() =>
  vi.fn<(input: { id: string; tourId: string; locationId: string }) => Promise<void>>(
    async () => undefined
  )
);
const getWasteManagementMasterDataOverviewMock = vi.hoisted(() =>
  vi.fn(
    async (): Promise<{ locationTourLinks: Array<{ tourId: string; locationId: string }> }> => ({
      locationTourLinks: [],
    })
  )
);

import { createWasteMasterDataLocationMutations } from '../src/waste-management.master-data.location-mutations.js';
import { WasteManagementApiError } from '../src/waste-management.api.js';

vi.mock('../src/waste-management.api.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/waste-management.api.js')>();
  return {
    ...actual,
    createWasteManagementCollectionLocation: createWasteManagementCollectionLocationMock,
    createWasteManagementLocationTourLinksBulk: createWasteManagementLocationTourLinksBulkMock,
    createWasteManagementLocationTourLink: createWasteManagementLocationTourLinkMock,
    getWasteManagementMasterDataOverview: getWasteManagementMasterDataOverviewMock,
    deleteWasteManagementCollectionLocation: deleteWasteManagementCollectionLocationMock,
    updateWasteManagementCollectionLocation: updateWasteManagementCollectionLocationMock,
  };
});

vi.mock('../src/waste-management.ui-access.js', () => ({
  captureWasteTourAssignmentWriteAccess: (key: string) =>
    key === 'verified-context' ? () => true : null,
}));

describe('createWasteMasterDataLocationMutations', () => {
  const createState = () =>
    ({
      locationForm: {
        id: 'location-1',
        regionId: 'region-1',
        cityId: 'city-1',
        streetId: 'street-1',
        houseNumberId: 'house-1',
        active: true,
      },
      bulkAssignmentsForm: {
        tourId: 'tour-1',
        startDate: '',
        endDate: '',
      },
      locationDialogMode: 'create',
      setSaving: vi.fn(),
      setMessage: vi.fn(),
      setLastOutcome: vi.fn(),
      setLocationDialogOpen: vi.fn(),
      setSelectedLocationIds: vi.fn(),
      setBulkAssignmentsDialogOpen: vi.fn(),
    }) as never;

  const createSearch = () => ({
    tab: 'locations',
    masterDataTab: 'locations',
    fractionsView: 'list',
    toursView: 'list',
    locationsView: 'edit',
    schedulingView: 'list',
    q: '',
    page: 1,
    pageSize: 25,
    status: 'all',
    shiftContext: 'all',
    fractionsSortBy: 'name',
    fractionsSortDirection: 'asc',
  });

  it('submits edit views through the update path even if the dialog state still says create', async () => {
    const state = createState();

    const loadOverview = vi.fn(async () => undefined);
    const pt = (key: string) => key;
    const handlers = createWasteMasterDataLocationMutations({
      state,
      pt,
      search: createSearch(),
      loadOverview,
      loadCollectionLocationList: vi.fn(async () => undefined),
      selectedCollectionLocationIds: [],
    });

    await handlers.onSubmitLocation({
      id: 'location-1',
      regionId: 'region-1',
      cityId: 'city-1',
      streetId: 'street-1',
      houseNumberId: 'house-1',
      active: true,
    });

    expect(updateWasteManagementCollectionLocationMock).toHaveBeenCalledWith(
      'location-1',
      expect.objectContaining({
        regionId: 'region-1',
        cityId: 'city-1',
        streetId: 'street-1',
        houseNumberId: 'house-1',
      })
    );
    expect(createWasteManagementCollectionLocationMock).not.toHaveBeenCalled();
    expect(loadOverview).toHaveBeenCalledWith(true);
    expect(state.setLastOutcome).toHaveBeenCalledWith('location-update-success');
  });

  it('uses the create path and reports a success outcome for new locations', async () => {
    const state = createState();
    const loadOverview = vi.fn(async () => undefined);
    const handlers = createWasteMasterDataLocationMutations({
      state,
      pt: (key: string) => key,
      search: {
        ...createSearch(),
        locationsView: 'list',
      },
      loadOverview,
      loadCollectionLocationList: vi.fn(async () => undefined),
      selectedCollectionLocationIds: [],
    });

    await handlers.onSubmitLocation({
      id: 'location-1',
      regionId: 'region-1',
      cityId: 'city-1',
      streetId: 'street-1',
      houseNumberId: 'house-1',
      active: true,
    }, 'create');

    expect(createWasteManagementCollectionLocationMock).toHaveBeenCalledTimes(1);
    expect(state.setLocationDialogOpen).toHaveBeenCalledWith(false);
    expect(state.setLastOutcome).toHaveBeenCalledWith('location-create-success');
  });

  it('uses RHF-submitted collection-location values as the real create source instead of stale state form data', async () => {
    const state = createState();
    state.locationForm = {
      id: 'location-1',
      regionId: 'stale-region',
      cityId: 'stale-city',
      streetId: 'stale-street',
      houseNumberId: 'stale-house',
      active: false,
    };
    const loadOverview = vi.fn(async () => undefined);
    const handlers = createWasteMasterDataLocationMutations({
      state,
      pt: (key: string) => key,
      search: {
        ...createSearch(),
        locationsView: 'create',
      },
      loadOverview,
      loadCollectionLocationList: vi.fn(async () => undefined),
      selectedCollectionLocationIds: [],
    });

    await handlers.onSubmitLocation(
      {
        id: 'location-1',
        regionId: 'region-2',
        cityId: 'city-2',
        streetId: 'street-2',
        houseNumberId: 'house-2',
        active: true,
      },
      'create'
    );

    expect(createWasteManagementCollectionLocationMock).toHaveBeenCalledWith({
      id: 'location-1',
      regionId: 'region-2',
      cityId: 'city-2',
      streetId: 'street-2',
      houseNumberId: 'house-2',
      active: true,
    });
  });

  it('surfaces a backend save reason for collection-location create failures when one is available', async () => {
    createWasteManagementCollectionLocationMock.mockRejectedValueOnce(
      new WasteManagementApiError(
        'database_unavailable',
        'Die Waste-Datenquelle verlangt derzeit eine Straße. "Alle Straßen" kann nicht gespeichert werden.'
      )
    );
    const state = createState();
    const loadOverview = vi.fn(async () => undefined);
    const handlers = createWasteMasterDataLocationMutations({
      state,
      pt: (key: string) => key,
      search: {
        ...createSearch(),
        locationsView: 'create',
      },
      loadOverview,
      loadCollectionLocationList: vi.fn(async () => undefined),
      selectedCollectionLocationIds: [],
    });

    await handlers.onSubmitLocation(
      {
        id: 'location-1',
        regionId: 'region-1',
        cityId: 'city-1',
        streetId: '',
        houseNumberId: '',
        active: true,
      },
      'create'
    );

    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'error',
      text: 'masterData.collectionLocations.messages.saveErrorWithReason',
    });
  });

  it('maps delete branches for single and bulk deletions', async () => {
    const state = createState();
    const loadOverview = vi.fn(async () => undefined);
    const loadCollectionLocationList = vi.fn(async () => undefined);
    const handlers = createWasteMasterDataLocationMutations({
      state,
      pt: (key: string) => key,
      search: createSearch(),
      loadOverview,
      loadCollectionLocationList,
      selectedCollectionLocationIds: ['location-1', 'location-2'],
    });

    await handlers.onDeleteLocation({ id: 'location-1' });
    expect(deleteWasteManagementCollectionLocationMock).toHaveBeenCalledWith('location-1');
    expect(state.setSelectedLocationIds).toHaveBeenCalled();
    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'success',
      text: 'masterData.collectionLocations.messages.deleteSuccess',
    });
    expect(loadCollectionLocationList).toHaveBeenCalledTimes(1);

    const singleDeleteError = new WasteManagementApiError('conflict', 'Konflikt');
    deleteWasteManagementCollectionLocationMock.mockRejectedValueOnce(singleDeleteError);
    await expect(handlers.onDeleteLocation({ id: 'location-2' })).rejects.toBe(singleDeleteError);
    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'error',
      text: 'masterData.collectionLocations.messages.deleteConflict',
    });

    deleteWasteManagementCollectionLocationMock.mockResolvedValue(undefined);
    await handlers.onDeleteLocations(['location-1', 'location-2']);
    expect(deleteWasteManagementCollectionLocationMock).toHaveBeenCalledWith('location-1');
    expect(deleteWasteManagementCollectionLocationMock).toHaveBeenCalledWith('location-2');
    expect(state.setSelectedLocationIds).toHaveBeenCalledWith([]);
    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'success',
      text: 'masterData.collectionLocations.bulk.messages.deleteSuccess',
    });
    expect(loadCollectionLocationList).toHaveBeenCalledTimes(2);

    const bulkDeleteError = new WasteManagementApiError('forbidden', 'Verboten');
    deleteWasteManagementCollectionLocationMock.mockRejectedValueOnce(bulkDeleteError);
    await expect(handlers.onDeleteLocations(['location-3'])).rejects.toBe(bulkDeleteError);
    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'error',
      text: 'masterData.collectionLocations.bulk.messages.deleteForbidden',
    });
  });

  it('submits bulk assignments and maps forbidden failures', async () => {
    const state = createState();
    const loadOverview = vi.fn(async () => undefined);
    const handlers = createWasteMasterDataLocationMutations({
      state,
      pt: (key: string) => key,
      search: createSearch(),
      loadOverview,
      loadCollectionLocationList: vi.fn(async () => undefined),
      selectedCollectionLocationIds: ['location-1', 'location-2'],
    });

    await handlers.onSubmitBulkAssignments({
      preventDefault: vi.fn(),
    } as unknown as React.FormEvent<HTMLFormElement>);

    expect(createWasteManagementLocationTourLinksBulkMock).toHaveBeenCalledTimes(1);
    expect(state.setBulkAssignmentsDialogOpen).toHaveBeenCalledWith(false);
    expect(state.setSelectedLocationIds).toHaveBeenCalledWith([]);
    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'success',
      text: 'masterData.collectionLocations.bulk.messages.assignSuccess',
    });

    createWasteManagementLocationTourLinksBulkMock.mockRejectedValueOnce(
      new WasteManagementApiError('forbidden', 'Verboten')
    );
    await handlers.onSubmitBulkAssignments({
      preventDefault: vi.fn(),
    } as unknown as React.FormEvent<HTMLFormElement>);
    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'error',
      text: 'masterData.collectionLocations.bulk.messages.assignForbidden',
    });
  });

  it('assigns different tours from the same check and skips a saved pair on retry', async () => {
    const gap = { startDate: '2027-07-01', endDate: '2027-12-31' };
    const state = Object.assign(createState(), {
      availableTours: [
        { id: 'tour-1', status: 'published', wasteFractionIds: ['paper'] },
        { id: 'tour-2', status: 'published', wasteFractionIds: ['paper'] },
      ],
    });
    const coverage = {
      fractionId: 'paper',
      includeDrafts: false,
      issues: ['location-a', 'location-b', 'location-c'].map((locationId) => ({
        locationId,
        kind: 'missing' as const,
        gaps: [gap],
      })),
    };
    const choices = new Map([
      ['location-a', { id: 'link-a', tourId: 'tour-1' }],
      ['location-b', { id: 'link-b', tourId: 'tour-2' }],
    ]);
    const loadOverview = vi.fn(async () => undefined);
    const handlers = createWasteMasterDataLocationMutations({
      state,
      pt: (key) => key,
      search: createSearch(),
      loadOverview,
      loadCollectionLocationList: vi.fn(async () => undefined),
      selectedCollectionLocationIds: ['unrelated-selected-location'],
    });
    createWasteManagementLocationTourLinksBulkMock.mockClear();
    createWasteManagementLocationTourLinkMock.mockClear();
    createWasteManagementLocationTourLinkMock
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('save failed'));

    const submit = () => handlers.onSaveCoverageAssignments(coverage, choices, 'verified-context');
    expect(await handlers.onSaveCoverageAssignments(coverage, choices, 'other-context')).toBe(
      'forbidden'
    );
    expect(createWasteManagementLocationTourLinkMock).not.toHaveBeenCalled();
    expect(await submit()).toBe('failed');

    expect(createWasteManagementLocationTourLinkMock.mock.calls).toEqual([
      [{ id: 'link-a', tourId: 'tour-1', locationId: 'location-a' }],
      [{ id: 'link-b', tourId: 'tour-2', locationId: 'location-b' }],
    ]);
    expect(state.setBulkAssignmentsDialogOpen).not.toHaveBeenCalled();
    expect(loadOverview).toHaveBeenCalledWith(true);

    getWasteManagementMasterDataOverviewMock.mockResolvedValueOnce({
      locationTourLinks: [{ tourId: 'tour-1', locationId: 'location-a' }],
    });
    expect(await submit()).toBe('saved');

    expect(createWasteManagementLocationTourLinkMock).toHaveBeenCalledTimes(3);
    expect(createWasteManagementLocationTourLinkMock).toHaveBeenLastCalledWith({
      id: 'link-b',
      tourId: 'tour-2',
      locationId: 'location-b',
    });
    expect(createWasteManagementLocationTourLinksBulkMock).not.toHaveBeenCalled();
    expect(state.setBulkAssignmentsDialogOpen).not.toHaveBeenCalled();
    expect(state.setSelectedLocationIds).not.toHaveBeenCalled();
  });

  it('chunks master-data bulk assignments into multiple API requests when more than 100 locations are selected', async () => {
    const state = createState();
    const loadOverview = vi.fn(async () => undefined);
    const selectedCollectionLocationIds = Array.from({ length: 205 }, (_, index) => `location-${index + 1}`);
    createWasteManagementLocationTourLinksBulkMock.mockClear();
    const handlers = createWasteMasterDataLocationMutations({
      state,
      pt: (key: string) => key,
      search: createSearch(),
      loadOverview,
      loadCollectionLocationList: vi.fn(async () => undefined),
      selectedCollectionLocationIds,
    });

    await handlers.onSubmitBulkAssignments({
      preventDefault: vi.fn(),
    } as unknown as React.FormEvent<HTMLFormElement>);

    expect(createWasteManagementLocationTourLinksBulkMock).toHaveBeenCalledTimes(3);
    expect(createWasteManagementLocationTourLinksBulkMock).toHaveBeenNthCalledWith(1, {
      locationIds: selectedCollectionLocationIds.slice(0, 100),
      tourId: 'tour-1',
      startDate: undefined,
      endDate: undefined,
    });
    expect(createWasteManagementLocationTourLinksBulkMock).toHaveBeenNthCalledWith(2, {
      locationIds: selectedCollectionLocationIds.slice(100, 200),
      tourId: 'tour-1',
      startDate: undefined,
      endDate: undefined,
    });
    expect(createWasteManagementLocationTourLinksBulkMock).toHaveBeenNthCalledWith(3, {
      locationIds: selectedCollectionLocationIds.slice(200),
      tourId: 'tour-1',
      startDate: undefined,
      endDate: undefined,
    });
    expect(loadOverview).toHaveBeenCalledWith(true);
    expect(state.setBulkAssignmentsDialogOpen).toHaveBeenCalledWith(false);
    expect(state.setSelectedLocationIds).toHaveBeenCalledWith([]);
  });
});
