import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { WasteToursState } from '../src/use-waste-tours-state.js';
import { createWasteToursTourMutationHandlers } from '../src/waste-management.tours.tour-mutations.js';

const apiMocks = vi.hoisted(() => ({
  appendWasteManagementDebugLog: vi.fn(),
  createWasteManagementTour: vi.fn(),
  updateWasteManagementTour: vi.fn(),
  updateWasteManagementTourValidityBulk: vi.fn(),
  updateWasteManagementTourStatusBulk: vi.fn(),
  deleteWasteManagementTour: vi.fn(),
  createWasteManagementLocationTourPickupDate: vi.fn(),
  updateWasteManagementLocationTourPickupDate: vi.fn(),
  deleteWasteManagementLocationTourPickupDate: vi.fn(),
}));

vi.mock('../src/waste-management.api.js', () => apiMocks);

vi.mock('../src/waste-management.page.support.js', async () => {
  const actual = await vi.importActual<typeof import('../src/waste-management.page.support.js')>(
    '../src/waste-management.page.support.js'
  );

  return {
    ...actual,
    resolveApiErrorCode: () => null,
  };
});

const pt = (key: string) => key;

const createState = () =>
  ({
    dialogMode: 'edit' as const,
    tourForm: {
      id: 'tour-1',
      name: 'Schadstoffmobil',
      description: '',
      wasteFractionIds: ['fraction-1'],
      recurrence: 'custom' as const,
      customRecurrenceId: '',
      firstDate: '',
      endDate: '',
      customDates: [{ date: '2027-01-01' }, { date: '2027-01-02' }],
      dateLocationAssignments: [
        {
          id: 'pickup-existing',
          pickupDate: '2027-01-01',
          locationId: 'location-1',
          note: '09:00 bis 10:00 Uhr',
        },
        {
          id: 'pickup-new',
          pickupDate: '2027-01-02',
          locationId: 'location-2',
          note: '11:00 bis 12:00 Uhr',
        },
      ],
      status: 'published',
    },
    schedulingOverview: {
      locationTourPickupDates: [
        {
          id: 'pickup-existing',
          tourId: 'tour-1',
          locationId: 'location-1',
          pickupDate: '2027-01-01',
          note: 'alt',
        },
        {
          id: 'pickup-deleted',
          tourId: 'tour-1',
          locationId: 'location-3',
          pickupDate: '2027-01-03',
          note: 'weg',
        },
      ],
    },
    setSaving: vi.fn(),
    setMessage: vi.fn(),
    setLastOutcome: vi.fn(),
    setSelectedTour: vi.fn(),
    setTourForm: vi.fn(),
    setDialogOpen: vi.fn(),
  }) as never;

describe('createWasteToursTourMutationHandlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reconciles pickup-date assignments after updating a tour', async () => {
    const state = createState();
    const loadOverview = vi.fn().mockResolvedValue(undefined);
    apiMocks.updateWasteManagementTour.mockResolvedValue({ id: 'tour-1' });
    apiMocks.createWasteManagementLocationTourPickupDate.mockImplementation(async (input) => input);
    apiMocks.updateWasteManagementLocationTourPickupDate.mockImplementation(async (id, input) => ({ id, ...input }));
    apiMocks.deleteWasteManagementLocationTourPickupDate.mockResolvedValue({});

    const mutations = createWasteToursTourMutationHandlers({ state, pt, loadOverview });

    await mutations.onSubmitTour({ preventDefault: vi.fn() } as never, 'edit');

    expect(apiMocks.updateWasteManagementTour).toHaveBeenCalledWith(
      'tour-1',
      expect.objectContaining({
        name: 'Schadstoffmobil',
        customDates: [
          { date: '2027-01-01', description: undefined },
          { date: '2027-01-02', description: undefined },
        ],
      })
    );
    expect(apiMocks.updateWasteManagementLocationTourPickupDate).toHaveBeenCalledWith(
      'pickup-existing',
      {
        locationId: 'location-1',
        tourId: 'tour-1',
        pickupDate: '2027-01-01',
        note: '09:00 bis 10:00 Uhr',
      }
    );
    expect(apiMocks.createWasteManagementLocationTourPickupDate).toHaveBeenCalledWith({
      id: 'pickup-new',
      locationId: 'location-2',
      tourId: 'tour-1',
      pickupDate: '2027-01-02',
      note: '11:00 bis 12:00 Uhr',
    });
    expect(apiMocks.deleteWasteManagementLocationTourPickupDate).toHaveBeenCalledWith(
      'pickup-deleted'
    );
    expect(loadOverview).toHaveBeenCalledWith(true, true);
  });

  it('restores the persisted ID after removing and re-adding the same assignment', async () => {
    const state = createState();
    state.tourForm.dateLocationAssignments[0].id = 'replacement-id';
    state.tourForm.dateLocationAssignments[0].note = 'alt';
    apiMocks.updateWasteManagementTour.mockResolvedValue({ id: 'tour-1' });
    const loadOverview = vi.fn().mockResolvedValue(undefined);

    await createWasteToursTourMutationHandlers({ state, pt, loadOverview }).onSubmitTour(
      { preventDefault: vi.fn() } as never,
      'edit'
    );

    expect(apiMocks.updateWasteManagementLocationTourPickupDate).not.toHaveBeenCalled();
    const [setForm] = vi.mocked((state as WasteToursState).setTourForm).mock.lastCall ?? [];
    if (typeof setForm !== 'function') throw new Error('Expected a tour form updater');
    expect(setForm(state.tourForm).dateLocationAssignments[0]).toMatchObject({
      id: 'pickup-existing',
      note: 'alt',
    });
  });

  it('drops stale custom-date assignments when a tour is switched to a recurring schedule', async () => {
    const state = createState();
    state.tourForm = {
      ...state.tourForm,
      recurrence: 'weekly',
      customDates: [],
    };
    const loadOverview = vi.fn().mockResolvedValue(undefined);
    apiMocks.updateWasteManagementTour.mockResolvedValue({ id: 'tour-1' });
    apiMocks.createWasteManagementLocationTourPickupDate.mockImplementation(async (input) => input);
    apiMocks.updateWasteManagementLocationTourPickupDate.mockImplementation(async (id, input) => ({ id, ...input }));
    apiMocks.deleteWasteManagementLocationTourPickupDate.mockResolvedValue({});

    const mutations = createWasteToursTourMutationHandlers({ state, pt, loadOverview });

    await mutations.onSubmitTour({ preventDefault: vi.fn() } as never, 'edit');

    expect(apiMocks.updateWasteManagementTour).toHaveBeenCalledWith(
      'tour-1',
      expect.objectContaining({
        recurrence: 'weekly',
        customDates: undefined,
      })
    );
    expect(apiMocks.createWasteManagementLocationTourPickupDate).not.toHaveBeenCalled();
    expect(apiMocks.updateWasteManagementLocationTourPickupDate).not.toHaveBeenCalled();
    expect(apiMocks.deleteWasteManagementLocationTourPickupDate).toHaveBeenCalledTimes(2);
    expect(apiMocks.deleteWasteManagementLocationTourPickupDate).toHaveBeenCalledWith(
      'pickup-existing'
    );
    expect(apiMocks.deleteWasteManagementLocationTourPickupDate).toHaveBeenCalledWith(
      'pickup-deleted'
    );
  });

  it('blocks saving when an assignment misses location or note', async () => {
    const state = createState();
    state.tourForm = {
      ...state.tourForm,
      dateLocationAssignments: [
        {
          id: 'broken',
          pickupDate: '2027-01-01',
          locationId: '',
          note: '',
        },
      ],
    };

    const mutations = createWasteToursTourMutationHandlers({
      state,
      pt,
      loadOverview: vi.fn(),
    });

    await mutations.onSubmitTour({ preventDefault: vi.fn() } as never, 'edit');

    expect(apiMocks.updateWasteManagementTour).not.toHaveBeenCalled();
    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'error',
      text: 'tours.messages.assignmentIncomplete',
    });
  });

  it('creates a tour, forwards duplicate source ids, and reports success', async () => {
    const state = createState();
    state.dialogMode = 'create';
    const loadOverview = vi.fn().mockResolvedValue(undefined);
    apiMocks.createWasteManagementTour.mockResolvedValue({ id: 'tour-1' });

    const mutations = createWasteToursTourMutationHandlers({ state, pt, loadOverview });

    await mutations.onSubmitTour({ preventDefault: vi.fn() } as never, 'create', 'tour-source-1');

    expect(apiMocks.createWasteManagementTour).toHaveBeenCalledWith(
      expect.objectContaining({
        duplicateFromTourId: 'tour-source-1',
      })
    );
    expect(state.setDialogOpen).toHaveBeenCalledWith(false);
    expect(state.setLastOutcome).toHaveBeenCalledWith('create-success');
    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'success',
      text: 'tours.messages.createSuccess',
    });
  });

  it('reports delete success for single-tour deletion', async () => {
    const state = createState();
    const loadOverview = vi.fn().mockResolvedValue(undefined);
    apiMocks.deleteWasteManagementTour.mockResolvedValue({});

    const mutations = createWasteToursTourMutationHandlers({ state, pt, loadOverview });

    await mutations.onDeleteTour({ id: 'tour-1' } as never);

    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'success',
      text: 'tours.messages.deleteSuccess',
    });
  });

  it('resolves with a warning when refresh fails after a successful tour deletion', async () => {
    const state = createState();
    const loadOverview = vi.fn().mockRejectedValue(new Error('refresh'));
    apiMocks.deleteWasteManagementTour.mockResolvedValue({});
    const mutations = createWasteToursTourMutationHandlers({ state, pt, loadOverview });

    await expect(mutations.onDeleteTour({ id: 'tour-1' } as never)).resolves.toBeUndefined();

    expect(state.setMessage).toHaveBeenLastCalledWith({
      kind: 'warning',
      text: 'tours.messages.refreshAfterDeleteError',
    });
    expect(state.setSaving).toHaveBeenLastCalledWith(false);
  });

  it('reports partial bulk delete success and maps delete failures', async () => {
    const partialState = createState();
    const partialLoadOverview = vi.fn().mockResolvedValue(undefined);
    apiMocks.deleteWasteManagementTour.mockReset();
    apiMocks.deleteWasteManagementTour
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('forbidden'));

    const partialMutations = createWasteToursTourMutationHandlers({
      state: partialState,
      pt,
      loadOverview: partialLoadOverview,
    });

    await expect(partialMutations.onDeleteTours(['tour-1', 'tour-2'])).resolves.toEqual({
      failedIds: ['tour-2'],
    });

    expect(partialState.setMessage).toHaveBeenCalledWith({
      kind: 'success',
      text: 'tours.messages.deletePartialSuccess',
    });

    const errorState = createState();
    const errorMutations = createWasteToursTourMutationHandlers({
      state: errorState,
      pt,
      loadOverview: vi.fn().mockResolvedValue(undefined),
    });
    apiMocks.deleteWasteManagementTour.mockReset();
    apiMocks.deleteWasteManagementTour.mockRejectedValueOnce(new Error('invalid_request'));

    await expect(errorMutations.onDeleteTour({ id: 'tour-5' } as never)).rejects.toThrow(
      'invalid_request'
    );

    expect(errorState.setMessage).toHaveBeenCalledWith({
      kind: 'error',
      text: 'tours.messages.deleteError',
    });
  });

  it('reports full bulk delete success and keeps the overview refresh when all deletions succeed', async () => {
    const state = createState();
    const loadOverview = vi.fn().mockResolvedValue(undefined);
    apiMocks.deleteWasteManagementTour.mockReset();
    apiMocks.deleteWasteManagementTour.mockResolvedValue({});

    const mutations = createWasteToursTourMutationHandlers({
      state,
      pt,
      loadOverview,
    });

    await expect(mutations.onDeleteTours(['tour-1', 'tour-2'])).resolves.toEqual({
      failedIds: [],
    });

    expect(loadOverview).toHaveBeenCalledWith(true);
    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'success',
      text: 'tours.messages.deleteSuccess',
    });
  });

  it('does not turn a bulk tour refresh failure into a deletion failure', async () => {
    const state = createState();
    const loadOverview = vi.fn().mockRejectedValue(new Error('refresh'));
    apiMocks.deleteWasteManagementTour.mockReset();
    apiMocks.deleteWasteManagementTour.mockResolvedValue({});
    const mutations = createWasteToursTourMutationHandlers({ state, pt, loadOverview });

    await expect(mutations.onDeleteTours(['tour-1', 'tour-2'])).resolves.toEqual({
      failedIds: [],
    });

    expect(state.setMessage).toHaveBeenLastCalledWith({
      kind: 'warning',
      text: 'tours.messages.refreshAfterDeleteError',
    });
  });

  it('updates tour validity in bulk and refreshes the overview', async () => {
    const state = createState();
    const loadOverview = vi.fn().mockResolvedValue(undefined);
    apiMocks.updateWasteManagementTourValidityBulk.mockResolvedValue({ updatedCount: 2 });
    const mutations = createWasteToursTourMutationHandlers({ state, pt, loadOverview });
    const input = {
      tourIds: ['tour-1', 'tour-2'],
      firstDate: { mode: 'set', value: '2027-01-01' },
      endDate: { mode: 'clear' },
    } as const;

    await expect(mutations.onUpdateTourValidityBulk(input)).resolves.toBe(true);

    expect(apiMocks.updateWasteManagementTourValidityBulk).toHaveBeenCalledWith(input);
    expect(loadOverview).toHaveBeenCalledWith(true);
    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'success',
      text: 'tours.messages.validityUpdateSuccess',
    });
    expect(state.setSaving).toHaveBeenNthCalledWith(1, true);
    expect(state.setSaving).toHaveBeenLastCalledWith(false);
  });

  it('keeps the bulk validity dialog actionable after an update failure', async () => {
    const state = createState();
    const loadOverview = vi.fn().mockResolvedValue(undefined);
    apiMocks.updateWasteManagementTourValidityBulk.mockRejectedValue(new Error('invalid_request'));
    const mutations = createWasteToursTourMutationHandlers({ state, pt, loadOverview });

    await expect(
      mutations.onUpdateTourValidityBulk({
        tourIds: ['tour-1'],
        firstDate: { mode: 'unchanged' },
        endDate: { mode: 'clear' },
      })
    ).resolves.toBe(false);

    expect(loadOverview).not.toHaveBeenCalled();
    expect(state.setMessage).toHaveBeenCalledWith({
      kind: 'error',
      text: 'tours.messages.validityUpdateError',
    });
    expect(state.setSaving).toHaveBeenLastCalledWith(false);
  });

  it('updates tour status in bulk and retains retry state on failure', async () => {
    const successState = createState();
    const loadOverview = vi.fn().mockResolvedValue(undefined);
    apiMocks.updateWasteManagementTourStatusBulk.mockResolvedValueOnce({ updatedCount: 2 });
    const successMutations = createWasteToursTourMutationHandlers({
      state: successState,
      pt,
      loadOverview,
    });
    const input = { tourIds: ['tour-1', 'tour-2'], status: 'archived' } as const;

    await expect(successMutations.onUpdateTourStatusBulk(input)).resolves.toEqual({ ok: true });
    expect(apiMocks.updateWasteManagementTourStatusBulk).toHaveBeenCalledWith(input);
    expect(loadOverview).toHaveBeenCalledWith(true);
    expect(successState.setMessage).toHaveBeenCalledWith({
      kind: 'success',
      text: 'tours.messages.statusBulkUpdateSuccess',
    });

    const failedState = createState();
    apiMocks.updateWasteManagementTourStatusBulk.mockRejectedValueOnce(new Error('network'));
    const failedMutations = createWasteToursTourMutationHandlers({
      state: failedState,
      pt,
      loadOverview: vi.fn(),
    });

    await expect(failedMutations.onUpdateTourStatusBulk(input)).resolves.toEqual({
      ok: false,
      reason: 'write',
    });
    expect(failedState.setMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'error' })
    );

    const staleState = createState();
    apiMocks.updateWasteManagementTourStatusBulk.mockResolvedValueOnce({ updatedCount: 2 });
    const staleMutations = createWasteToursTourMutationHandlers({
      state: staleState,
      pt,
      loadOverview: vi.fn().mockRejectedValue(new Error('refresh')),
    });
    await expect(staleMutations.onUpdateTourStatusBulk(input)).resolves.toEqual({
      ok: false,
      reason: 'refresh',
    });
    expect(staleState.setMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'success' })
    );
  });

  it('maps bulk delete failures and outer delete errors through the shared delete error helper', async () => {
    const failedState = createState();
    const failedMutations = createWasteToursTourMutationHandlers({
      state: failedState,
      pt,
      loadOverview: vi.fn().mockResolvedValue(undefined),
    });
    const failedAllSettledSpy = vi.spyOn(Promise, 'allSettled').mockResolvedValueOnce([
      { status: 'rejected', reason: new Error('forbidden') },
      { status: 'rejected', reason: new Error('forbidden') },
    ] as PromiseSettledResult<unknown>[]);

    await expect(failedMutations.onDeleteTours(['tour-1', 'tour-2'])).rejects.toThrow('forbidden');

    expect(failedState.setMessage).toHaveBeenCalledWith({
      kind: 'error',
      text: 'tours.messages.deleteError',
    });
    failedAllSettledSpy.mockRestore();

    const outerErrorState = createState();
    const outerErrorMutations = createWasteToursTourMutationHandlers({
      state: outerErrorState,
      pt,
      loadOverview: vi.fn().mockResolvedValue(undefined),
    });
    const allSettledSpy = vi.spyOn(Promise, 'allSettled').mockRejectedValueOnce(new Error('boom'));

    await expect(outerErrorMutations.onDeleteTours(['tour-3'])).rejects.toThrow('boom');

    expect(outerErrorState.setMessage).toHaveBeenCalledWith({
      kind: 'error',
      text: 'tours.messages.deleteError',
    });

    allSettledSpy.mockRestore();
  });
});
