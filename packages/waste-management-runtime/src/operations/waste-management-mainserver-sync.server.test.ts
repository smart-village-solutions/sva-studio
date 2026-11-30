import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type StudioJobProgress } from '@sva/core';
import {
  deriveWasteMainserverSyncStatus,
  type WasteMainserverSyncItem,
} from '@sva/waste-management-contracts';

type WasteSyncClientState = {
  readonly tours: readonly {
    id: string;
    name: string;
    description?: string;
    wasteFractionIds: readonly string[];
    recurrence: string;
    customDates: readonly { date: string }[];
    status: 'draft' | 'published' | 'archived';
    createdAt: string;
    updatedAt: string;
  }[];
  readonly fractions: readonly {
    id: string;
    name: string;
    pdfShortLabel?: string;
    color: string;
    active: true | false;
    reminderCount: string;
    reminderChannelPushEnabled: boolean;
    reminderChannelEmailEnabled: boolean;
    reminderChannelCalendarEnabled: boolean;
    createdAt: string;
    updatedAt: string;
  }[];
  readonly links: readonly {
    id: string;
    locationId: string;
    tourId: string;
    createdAt: string;
    updatedAt: string;
  }[];
  readonly locations: readonly {
    id: string;
    cityId: string;
    streetId?: string;
    houseNumberId?: string;
    active: true | false;
    createdAt: string;
    updatedAt: string;
  }[];
  readonly houseNumbers?: readonly {
    id: string;
    number: string;
    streetId: string;
    createdAt: string;
    updatedAt: string;
  }[];
  readonly tourAssignments?: readonly {
    id: string;
    tourId: string;
    wasteFractionId: string;
    startDate: string;
    endDate?: string;
    recurrence: string;
    recurrenceInterval: number;
    weekdays: readonly number[];
    createdAt: string;
    updatedAt: string;
  }[];
  readonly locationTourPickupDates: readonly {
    id: string;
    locationId: string;
    tourId: string;
    pickupDate: string;
    note: string | null;
    createdAt: string;
    updatedAt: string;
  }[];
  readonly cities: readonly {
    id: string;
    name: string;
    postalCode?: string;
    createdAt: string;
    updatedAt: string;
  }[];
  readonly streets: readonly {
    id: string;
    cityId: string;
    name: string;
    createdAt: string;
    updatedAt: string;
  }[];
  readonly tourDateShifts: readonly {
    id: string;
    tourId?: string;
    locationId?: string;
    originalDate: string;
    actualDate: string;
    hasYear: boolean;
    reasonType: string;
    reasonKey?: string;
    followUpMode?: string;
    description?: string;
    createdAt: string;
    updatedAt: string;
    tourIds?: readonly string[];
  }[];
  readonly globalDateShifts: readonly {
    id: string;
    originalDate: string;
    actualDate: string;
    hasYear: boolean;
    reasonType: string;
    reasonKey?: string;
    tourIds?: readonly string[];
    description?: string;
    createdAt: string;
    updatedAt: string;
  }[];
  readonly holidayRules: readonly {
    id: string;
    holidayDate: string;
    holidayName: string;
    year: number;
    stateCode: string;
    sourceStatus: string;
    configurationStatus: string;
    conflictStatus: string;
    scope?: string;
    strategy?: string;
    createdAt: string;
    updatedAt: string;
  }[];
};

const listSvaMainserverWasteSyncSnapshotMock = vi.hoisted(() =>
  vi.fn(
    async (): Promise<{
      pickupTimes: Array<{
        id?: string;
        pickupDate: string;
        wasteType: string;
        street: string;
        zip?: string;
        city?: string;
      }>;
    }> => ({ pickupTimes: [] })
  )
);
const createSvaMainserverWastePickupTimesMock = vi.hoisted(() => vi.fn(async () => undefined));
const deleteSvaMainserverWastePickupTimesMock = vi.hoisted(() => vi.fn(async () => undefined));
const withWasteClientMock = vi.hoisted(() => vi.fn());

const createWasteClientContext = (state: WasteSyncClientState) => ({
  client: {
    query: vi.fn(async (_sql: string) => ({ rowCount: 0, rows: [] })),
    release: vi.fn(),
  },
  repository: {
    getWasteMainserverSourceRevision: vi.fn(async () => ({
      sourceRevision: '7',
      changedAt: '2026-01-14T12:00:00.000Z',
    })),
    listWasteTours: vi.fn(async () => state.tours),
    listWasteFractions: vi.fn(async () => state.fractions),
    listWasteLocationTourLinks: vi.fn(async () => state.links),
    listWasteCollectionLocations: vi.fn(async () => state.locations),
    listWasteHouseNumbers: vi.fn(async () => state.houseNumbers ?? []),
    listWasteLocationTourPickupDates: vi.fn(async () => state.locationTourPickupDates),
    listWasteTourAssignments: vi.fn(async () => state.tourAssignments ?? []),
    listWasteCities: vi.fn(async () => state.cities),
    listWasteStreets: vi.fn(async () => state.streets),
    listWasteTourDateShifts: vi.fn(async () => state.tourDateShifts),
    listWasteGlobalDateShifts: vi.fn(async () => state.globalDateShifts),
    listWasteHolidayRules: vi.fn(async () => state.holidayRules),
  },
});

const setWasteClientState = (state: WasteSyncClientState) => {
  withWasteClientMock.mockImplementationOnce(
    async (
      _deps: unknown,
      _instanceId: string,
      work: (context: ReturnType<typeof createWasteClientContext>) => Promise<unknown>
    ) => work(createWasteClientContext(state))
  );
};

const setDefaultWasteClientState = (state: WasteSyncClientState) => {
  withWasteClientMock.mockImplementation(
    async (
      _deps: unknown,
      _instanceId: string,
      work: (context: ReturnType<typeof createWasteClientContext>) => Promise<unknown>
    ) => work(createWasteClientContext(state))
  );
};

const emptyWasteClientState = (): WasteSyncClientState => ({
  tours: [],
  fractions: [],
  links: [],
  locations: [],
  houseNumbers: [],
  locationTourPickupDates: [],
  tourAssignments: [],
  cities: [],
  streets: [],
  tourDateShifts: [],
  globalDateShifts: [],
  holidayRules: [],
});

vi.mock('@sva/sva-mainserver/server', () => ({
  CREATE_WASTE_PICKUP_TIMES_BATCH_SIZE: 100,
  listSvaMainserverWasteSyncSnapshot: listSvaMainserverWasteSyncSnapshotMock,
  createSvaMainserverWastePickupTimes: createSvaMainserverWastePickupTimesMock,
  deleteSvaMainserverWastePickupTimes: deleteSvaMainserverWastePickupTimesMock,
}));

vi.mock('./waste-management-operations.shared.js', () => ({
  withWasteClient: withWasteClientMock,
}));

import {
  buildWasteSyncKey,
  runWasteManagementMainserverSync,
  runWasteManagementMainserverSyncForInstance as runWasteManagementMainserverSyncForInstanceWithDeps,
} from './waste-management-mainserver-sync.server.js';

const runWasteManagementMainserverSyncForInstance: typeof runWasteManagementMainserverSyncForInstanceWithDeps = (input) =>
  runWasteManagementMainserverSyncForInstanceWithDeps({
    ...input,
    runtimeDeps: {
      ...input.runtimeDeps,
      listMainserverWasteSyncSnapshot: listSvaMainserverWasteSyncSnapshotMock,
      createMainserverWastePickupTimes: createSvaMainserverWastePickupTimesMock,
      deleteMainserverWastePickupTimes: deleteSvaMainserverWastePickupTimesMock,
    },
  });

describe('waste-management-mainserver-sync.server', () => {
  beforeEach(() => {
    listSvaMainserverWasteSyncSnapshotMock.mockReset();
    listSvaMainserverWasteSyncSnapshotMock.mockResolvedValue({ pickupTimes: [] });
    createSvaMainserverWastePickupTimesMock.mockReset();
    createSvaMainserverWastePickupTimesMock.mockResolvedValue(undefined);
    deleteSvaMainserverWastePickupTimesMock.mockReset();
    deleteSvaMainserverWastePickupTimesMock.mockResolvedValue(undefined);
    withWasteClientMock.mockReset();
    setDefaultWasteClientState(emptyWasteClientState());
  });

  it('sends inherited city pickups through the existing writer and does not recreate them on the next sync', async () => {
    const timestamps = { createdAt: '', updatedAt: '' };
    setDefaultWasteClientState({
      ...emptyWasteClientState(),
      tours: [
        {
          id: 'tour-1',
          name: 'Schadstoffmobil',
          wasteFractionIds: ['fraction-1'],
          recurrence: 'custom',
          customDates: [{ date: '2026-06-10' }],
          description: '09–11 Uhr, Rathaus',
          status: 'published',
          ...timestamps,
        },
      ],
      fractions: [
        {
          id: 'fraction-1',
          name: 'Schadstoffmobil',
          pdfShortLabel: 'SM',
          color: '#111',
          active: true,
          reminderCount: 'none',
          reminderChannelPushEnabled: false,
          reminderChannelEmailEnabled: false,
          reminderChannelCalendarEnabled: false,
          ...timestamps,
        },
      ],
      links: [
        { id: 'city-link', locationId: 'city-wide', tourId: 'tour-1', ...timestamps },
        { id: 'direct-link', locationId: 'street-location', tourId: 'tour-1', ...timestamps },
      ],
      locations: [
        { id: 'city-wide', cityId: 'city-1', active: true, ...timestamps },
        {
          id: 'street-location',
          cityId: 'city-1',
          streetId: 'street-1',
          active: true,
          ...timestamps,
        },
        {
          id: 'second-street',
          cityId: 'city-1',
          streetId: 'street-2',
          active: true,
          ...timestamps,
        },
      ],
      cities: [{ id: 'city-1', name: 'Musterhausen', postalCode: '12345', ...timestamps }],
      streets: [
        { id: 'street-1', cityId: 'city-1', name: 'Hauptstraße', ...timestamps },
        { id: 'street-2', cityId: 'city-1', name: 'Bahnhofstraße', ...timestamps },
      ],
    });
    const input = {
      instanceId: 'instance-1',
      runtimeDeps: { now: () => new Date('2026-01-15T00:00:00.000Z') },
      syncInput: { operation: 'sync-mainserver' as const },
    };
    const first = await runWasteManagementMainserverSyncForInstance(input);
    expect(first.createItems).toEqual([
      expect.objectContaining({
        street: 'Hauptstraße',
        city: 'Musterhausen',
        zip: '12345',
        pickupDate: '2026-06-10',
        wasteType: 'SM',
        note: '09–11 Uhr, Rathaus',
      }),
      expect.objectContaining({
        street: 'Bahnhofstraße',
        city: 'Musterhausen',
        zip: '12345',
        pickupDate: '2026-06-10',
        wasteType: 'SM',
        note: '09–11 Uhr, Rathaus',
      }),
    ]);
    expect(createSvaMainserverWastePickupTimesMock).toHaveBeenCalledOnce();
    expect(createSvaMainserverWastePickupTimesMock).toHaveBeenCalledWith(
      expect.objectContaining({ items: first.createItems })
    );

    listSvaMainserverWasteSyncSnapshotMock.mockResolvedValue({
      pickupTimes: [...first.createItems],
    });
    createSvaMainserverWastePickupTimesMock.mockClear();
    const second = await runWasteManagementMainserverSyncForInstance(input);
    expect(second.createCount).toBe(0);
    expect(second.deleteCount).toBe(0);
    expect(createSvaMainserverWastePickupTimesMock).not.toHaveBeenCalled();
    expect(deleteSvaMainserverWastePickupTimesMock).not.toHaveBeenCalled();
  });

  it('loads source revision and materialization data in one repeatable-read snapshot', async () => {
    const context = createWasteClientContext(emptyWasteClientState());
    withWasteClientMock.mockImplementationOnce(
      async (
        _deps: unknown,
        _instanceId: string,
        work: (value: ReturnType<typeof createWasteClientContext>) => Promise<unknown>
      ) => work(context)
    );

    const result = await runWasteManagementMainserverSyncForInstance({
      instanceId: 'instance-1',
      runtimeDeps: { now: () => new Date('2026-01-15T00:00:00.000Z') },
      syncInput: { operation: 'sync-mainserver' },
    });

    expect(context.client.query.mock.calls.map(([sql]) => sql)).toEqual([
      'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;',
      'COMMIT;',
    ]);
    expect(context.repository.getWasteMainserverSourceRevision).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ sourceRevision: '7', yearWindow: [2026, 2027] });
  });

  it('keeps the completed sync pending when the source changes after its snapshot', async () => {
    let currentSourceRevision = '7';
    const context = createWasteClientContext(emptyWasteClientState());
    context.repository.getWasteMainserverSourceRevision.mockImplementationOnce(async () => ({
      sourceRevision: currentSourceRevision,
      changedAt: '2026-01-14T12:00:00.000Z',
    }));
    withWasteClientMock.mockImplementationOnce(
      async (
        _deps: unknown,
        _instanceId: string,
        work: (value: ReturnType<typeof createWasteClientContext>) => Promise<unknown>
      ) => work(context)
    );
    listSvaMainserverWasteSyncSnapshotMock.mockImplementationOnce(async () => {
      currentSourceRevision = '8';
      return { pickupTimes: [] };
    });

    const result = await runWasteManagementMainserverSyncForInstance({
      instanceId: 'instance-1',
      runtimeDeps: { now: () => new Date('2026-01-15T00:00:00.000Z') },
      syncInput: { operation: 'sync-mainserver' },
    });

    expect(result.sourceRevision).toBe('7');
    expect(
      deriveWasteMainserverSyncStatus({
        currentYear: 2026,
        jobsAvailable: true,
        sourceRevision: { sourceRevision: currentSourceRevision },
        lastSuccessfulSync: {
          id: 'job-1',
          status: 'succeeded',
          finishedAt: '2026-01-15T00:01:00.000Z',
          sourceRevision: result.sourceRevision,
          yearWindow: result.yearWindow,
        },
      }).sourceState
    ).toBe('pending');
  });

  it('computes create and delete sets from normalized Studio and Mainserver rows', async () => {
    const result = await runWasteManagementMainserverSync({
      studioRows: [
        {
          key: '2026-01-10::restmüll::hauptstraße::musterhausen',
          pickupDate: '2026-01-10',
          wasteType: 'Restmüll',
          street: 'Hauptstraße',
          zip: '16928',
          city: 'Musterhausen',
        },
      ],
      mainserverRows: [
        {
          id: 'pickup-2',
          key: '2026-01-17::restmüll::hauptstraße::musterhausen',
          pickupDate: '2026-01-17',
          wasteType: 'Restmüll',
          street: 'Hauptstraße',
          zip: '16928',
          city: 'Musterhausen',
        },
      ],
      dryRun: true,
    });

    expect(result.createCount).toBe(1);
    expect(result.deleteCount).toBe(1);
    expect(result.createItems).toEqual([
      expect.objectContaining({
        pickupDate: '2026-01-10',
      }),
    ]);
    expect(result.deleteItems).toEqual([
      expect.objectContaining({
        id: 'pickup-2',
      }),
    ]);
  });

  it('plans replacement of a legacy display-name waste type with its app key', async () => {
    const result = await runWasteManagementMainserverSync({
      studioRows: [{
        key: '2026-01-10::rm-60-1100::hauptstraße::::musterhausen::',
        pickupDate: '2026-01-10',
        wasteType: 'RM-60-1100',
        street: 'Hauptstraße',
        city: 'Musterhausen',
      }],
      mainserverRows: [{
        id: 'legacy-pickup-1',
        key: '2026-01-10::restmüll (60–1.100 l)::hauptstraße::::musterhausen::',
        pickupDate: '2026-01-10',
        wasteType: 'Restmüll (60–1.100 L)',
        street: 'Hauptstraße',
        city: 'Musterhausen',
      }],
      dryRun: true,
    });

    expect(result.createItems).toEqual([expect.objectContaining({ wasteType: 'RM-60-1100' })]);
    expect(result.deleteItems).toEqual([
      expect.objectContaining({ id: 'legacy-pickup-1', wasteType: 'Restmüll (60–1.100 L)' }),
    ]);
    expect(result.deleteByIdCount).toBe(1);
  });

  it('executes create and delete callbacks only for the computed diff', async () => {
    const createItems = vi.fn(async () => undefined);
    const deleteItems = vi.fn(async () => undefined);

    const result = await runWasteManagementMainserverSync({
      studioRows: [
        {
          key: '2026-01-10::restmüll::hauptstraße::musterhausen',
          pickupDate: '2026-01-10',
          wasteType: 'Restmüll',
          street: 'Hauptstraße',
          city: 'Musterhausen',
        },
      ],
      mainserverRows: [],
      dryRun: false,
      createItems,
      deleteItems,
    });

    expect(createItems).toHaveBeenCalledWith([
      expect.objectContaining({
        pickupDate: '2026-01-10',
      }),
    ]);
    expect(deleteItems).not.toHaveBeenCalled();
    expect(result.errorCount).toBe(0);
    expect(result.createBatchCount).toBe(1);
    expect(result.deleteByIdCount).toBe(0);
    expect(result.deleteByValueCount).toBe(0);
  });

  it.each([false, true])(
    'replaces same-day notes and converges after a transient create failure=%s',
    async (failFirstCreate) => {
      const original: WasteMainserverSyncItem = {
        id: 'existing-stop',
        pickupDate: '2026-08-18',
        wasteType: 'SM',
        street: 'Hauptstraße',
        zip: '16928',
        city: 'Pritzwalk',
        note: '09–11 Uhr, Rathaus',
      };
      const target = {
        ...original,
        id: undefined,
        note: '<div>09–11 Uhr, Rathaus</div><div>14–16 Uhr, Bahnhof</div>',
      };
      const asRow = (item: WasteMainserverSyncItem) => ({ ...item, key: buildWasteSyncKey(item) });
      let remote = [original];
      let shouldFailCreate = failFirstCreate;
      const createItems = vi.fn(async (items: readonly WasteMainserverSyncItem[]) => {
        if (shouldFailCreate) {
          shouldFailCreate = false;
          throw new Error('temporary_remote_failure');
        }
        for (const item of items) {
          // The bulk API ignores note when finding an existing pickup and only saves new records.
          if (
            !remote.some(
              (existing) =>
                existing.pickupDate === item.pickupDate &&
                existing.wasteType === item.wasteType &&
                existing.street === item.street &&
                existing.zip === item.zip &&
                existing.city === item.city
            )
          )
            remote.push({ ...item, id: 'replacement' });
        }
      });
      const deleteItems = vi.fn(async (items: readonly WasteMainserverSyncItem[]) => {
        remote = remote.filter((item) => !items.some((deleted) => deleted.id === item.id));
      });
      const run = () =>
        runWasteManagementMainserverSync({
          studioRows: [asRow(target)],
          mainserverRows: remote.map(asRow),
          dryRun: false,
          createItems,
          deleteItems,
        });
      if (failFirstCreate) {
        await expect(run()).rejects.toThrow('temporary_remote_failure');
        expect(remote).toEqual([]);
      }
      await run();
      expect(remote).toEqual([{ ...target, id: 'replacement' }]);
      createItems.mockClear();
      deleteItems.mockClear();
      expect(await run()).toMatchObject({ createCount: 0, deleteCount: 0 });
      expect(createItems).not.toHaveBeenCalled();
      expect(deleteItems).not.toHaveBeenCalled();
    }
  );

  it('deletes the last remote pickup when cancellation empties the local schedule', async () => {
    const previous = {
      id: 'cancelled-pickup', pickupDate: '2026-08-18',
      wasteType: 'SM', street: 'Hauptstraße', zip: '16928', city: 'Pritzwalk',
    };
    let remote = [{ ...previous, key: buildWasteSyncKey(previous) }];
    let local: Omit<(typeof remote)[number], 'id'>[] = [];
    const createItems = vi.fn(async (items: readonly WasteMainserverSyncItem[]) => {
      remote = items.map((item) => ({ ...previous, ...item, id: 'restored', key: buildWasteSyncKey(item) }));
    });
    const deleteItems = vi.fn(async () => { remote = []; });
    const sync = (dryRun: boolean) => runWasteManagementMainserverSync({
      studioRows: local, mainserverRows: remote, dryRun, createItems, deleteItems,
    });
    expect(await sync(true)).toMatchObject({ deleteCount: 1, createCount: 0 });
    expect(deleteItems).not.toHaveBeenCalled();
    expect(await sync(false)).toMatchObject({ deleteCount: 1, createCount: 0 });
    expect(await sync(false)).toMatchObject({ deleteCount: 0, createCount: 0 });
    expect(deleteItems).toHaveBeenCalledOnce();
    expect(createItems).not.toHaveBeenCalled();
    const { id: _id, ...restored } = previous;
    local = [{ ...restored, key: buildWasteSyncKey(restored) }];
    expect(await sync(false)).toMatchObject({ deleteCount: 0, createCount: 1 });
    expect(await sync(false)).toMatchObject({ deleteCount: 0, createCount: 0 });
  });

  it('does not create replacements when deleting their stale records fails', async () => {
    const createItems = vi.fn(async () => undefined);
    await expect(
      runWasteManagementMainserverSync({
        studioRows: [
          {
            key: 'new',
            pickupDate: '2026-08-18',
            wasteType: 'SM',
            street: 'Hauptstraße',
            note: 'All stops',
          },
        ],
        mainserverRows: [
          {
            key: 'old',
            id: 'existing',
            pickupDate: '2026-08-18',
            wasteType: 'SM',
            street: 'Hauptstraße',
            note: 'First stop',
          },
        ],
        dryRun: false,
        createItems,
        deleteItems: async () => {
          throw new Error('delete_failed');
        },
      })
    ).rejects.toThrow('delete_failed');
    expect(createItems).not.toHaveBeenCalled();
  });

  it('reports batch and delete-strategy counts in the sync result', async () => {
    const result = await runWasteManagementMainserverSync({
      studioRows: Array.from({ length: 205 }, (_, index) => ({
        key: `2026-01-${String((index % 28) + 1).padStart(2, '0')}::restmüll::hauptstraße ${index + 1}::musterhausen`,
        pickupDate: `2026-01-${String((index % 28) + 1).padStart(2, '0')}`,
        wasteType: 'Restmüll',
        street: `Hauptstraße ${index + 1}`,
        city: 'Musterhausen',
      })),
      mainserverRows: [
        {
          id: 'pickup-1',
          key: '2026-03-01::restmüll::altstraße 1::musterhausen',
          pickupDate: '2026-03-01',
          wasteType: 'Restmüll',
          street: 'Altstraße 1',
          city: 'Musterhausen',
        },
        {
          key: '2026-03-02::restmüll::altstraße 2::musterhausen',
          pickupDate: '2026-03-02',
          wasteType: 'Restmüll',
          street: 'Altstraße 2',
          city: 'Musterhausen',
        },
      ],
      dryRun: true,
    });

    expect(result.createCount).toBe(205);
    expect(result.createBatchCount).toBe(3);
    expect(result.deleteCount).toBe(2);
    expect(result.deleteByIdCount).toBe(1);
    expect(result.deleteByValueCount).toBe(1);
  });

  it('finishes a long sequence of small batches, including the final partial create batch', async () => {
    const createTotals = { count: 0, batches: 0, lastSize: 0 };
    let deleteCount = 0;
    const makeRows = (count: number, note: string) =>
      Array.from({ length: count }, (_, index) => {
        const item = {
          pickupDate: '2026-08-18',
          wasteType: 'RM',
          street: `Teststraße ${index}`,
          zip: '00000',
          city: 'Teststadt',
          note,
        };
        return { ...item, key: buildWasteSyncKey(item) };
      });

    const result = await runWasteManagementMainserverSync({
      studioRows: makeRows(1979, 'Aktueller Hinweis'),
      mainserverRows: makeRows(1966, 'Alter Hinweis'),
      dryRun: false,
      batchSize: 2,
      deleteItems: async (items) => {
        expect(createTotals.batches).toBe(0);
        deleteCount += items.length;
      },
      createItems: async (items) => {
        expect(deleteCount).toBe(1966);
        createTotals.batches += 1;
        createTotals.count += items.length;
        createTotals.lastSize = items.length;
      },
    });

    expect(createTotals).toEqual({ count: 1979, batches: 990, lastSize: 1 });
    expect(result).toMatchObject({
      totalBatchCount: 1973,
      processedItemCount: 3945,
      finalDeleteCount: 1966,
      finalCreateCount: 1979,
    });
  });

  it('reports phased and batch-level progress during create and delete execution', async () => {
    const progressEvents: StudioJobProgress[] = [];

    const result = await runWasteManagementMainserverSyncForInstance({
      instanceId: 'instance-1',
      runtimeDeps: {
        now: vi
          .fn<() => Date>()
          .mockReturnValueOnce(new Date('2026-06-16T10:17:17.102Z'))
          .mockReturnValueOnce(new Date('2026-06-16T10:17:17.125Z'))
          .mockReturnValueOnce(new Date('2026-06-16T10:17:18.000Z'))
          .mockReturnValueOnce(new Date('2026-06-16T10:17:18.250Z'))
          .mockReturnValueOnce(new Date('2026-06-16T10:17:18.500Z'))
          .mockReturnValueOnce(new Date('2026-06-16T10:17:18.750Z')),
      },
      syncInput: {
        operation: 'sync-mainserver',
      },
      progressReporter: {
        reportProgress: async (progress) => {
          progressEvents.push(progress);
        },
      },
      batchSize: 2,
    });

    expect(progressEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          currentStepKey: 'load-studio-state',
          currentStepLabel: 'load-studio-state',
          completedSteps: 1,
          totalSteps: 6,
        }),
        expect.objectContaining({
          currentStepKey: 'load-mainserver-snapshot',
          currentStepLabel: 'load-mainserver-snapshot',
          completedSteps: 2,
          totalSteps: 6,
        }),
        expect.objectContaining({
          currentStepKey: 'diff-sync-state',
          currentStepLabel: 'diff-sync-state',
          completedSteps: 3,
          totalSteps: 6,
        }),
        expect.objectContaining({
          currentStepKey: 'create-batches',
          currentStepLabel: 'Create-Batches 1/1',
          details: expect.objectContaining({
            operationMode: 'create',
            totalItemCount: 0,
            totalBatchCount: 0,
            processedItemCount: 0,
          }),
        }),
        expect.objectContaining({
          currentStepKey: 'delete-batches',
          currentStepLabel: 'Delete-Batches 1/1',
          details: expect.objectContaining({
            operationMode: 'delete',
            totalItemCount: 0,
            totalBatchCount: 0,
            processedItemCount: 0,
          }),
        }),
        expect.objectContaining({
          currentStepKey: 'complete-operation',
          currentStepLabel: 'complete-operation',
          completedSteps: 6,
          totalSteps: 6,
        }),
      ])
    );
    expect(result).toMatchObject({
      totalBatchCount: 0,
      processedItemCount: 0,
      finalCreateCount: 0,
      finalDeleteCount: 0,
      studioSnapshotCount: 0,
      mainserverSnapshotCount: 0,
    });
  });

  it('forwards the job credential context to mainserver reads and writes', async () => {
    await runWasteManagementMainserverSyncForInstance({
      instanceId: 'instance-1',
      syncInput: {
        operation: 'sync-mainserver',
        keycloakSubject: 'user-1',
        activeOrganizationId: 'org-1',
      },
    });

    expect(listSvaMainserverWasteSyncSnapshotMock).toHaveBeenCalledWith({
      instanceId: 'instance-1',
      keycloakSubject: 'user-1',
      activeOrganizationId: 'org-1',
    });
    expect(createSvaMainserverWastePickupTimesMock).not.toHaveBeenCalled();
    expect(deleteSvaMainserverWastePickupTimesMock).not.toHaveBeenCalled();
  });

  it('does not delete mainserver rows outside the synchronized year window', async () => {
    listSvaMainserverWasteSyncSnapshotMock.mockResolvedValueOnce({
      pickupTimes: [
        {
          id: 'pickup-2030',
          pickupDate: '2030-01-10',
          wasteType: 'Restmüll',
          street: 'Hauptstraße',
          city: 'Musterhausen',
        },
      ],
    });

    const result = await runWasteManagementMainserverSyncForInstance({
      instanceId: 'instance-1',
      runtimeDeps: {
        now: () => new Date('2026-06-15T00:00:00.000Z'),
      },
      syncInput: {
        operation: 'sync-mainserver',
      },
    });

    expect(result.deleteCount).toBe(0);
    expect(deleteSvaMainserverWastePickupTimesMock).not.toHaveBeenCalled();
  });

  it('replaces a mainserver row when Studio adds a ZIP code', async () => {
    const studioItem = {
      pickupDate: '2026-01-10',
      wasteType: 'Restmüll',
      street: 'Hauptstraße',
      zip: '16928',
      city: 'Musterhausen',
    };
    const mainserverItem = {
      id: 'pickup-1',
      pickupDate: '2026-01-10',
      wasteType: 'Restmüll',
      street: 'Hauptstraße',
      city: 'Musterhausen',
    };
    const result = await runWasteManagementMainserverSync({
      studioRows: [
        {
          ...studioItem,
          key: buildWasteSyncKey(studioItem),
        },
      ],
      mainserverRows: [
        {
          ...mainserverItem,
          key: buildWasteSyncKey(mainserverItem),
        },
      ],
      dryRun: true,
    });

    expect(result.createCount).toBe(1);
    expect(result.deleteCount).toBe(1);
  });

  it('preserves an existing mainserver ZIP when Studio has no postal code', async () => {
    const studioItem = {
      pickupDate: '2026-01-10',
      wasteType: 'Restmüll',
      street: 'Hauptstraße',
      city: 'Musterhausen',
    };
    const mainserverItem = {
      id: 'pickup-1',
      ...studioItem,
      zip: '16928',
    };

    const result = await runWasteManagementMainserverSync({
      studioRows: [{ ...studioItem, key: buildWasteSyncKey(studioItem) }],
      mainserverRows: [{ ...mainserverItem, key: buildWasteSyncKey(mainserverItem) }],
      dryRun: true,
    });

    expect(result.createCount).toBe(0);
    expect(result.deleteCount).toBe(0);
  });

  it('keeps ZIP city and note positions distinct in sync keys', () => {
    expect(
      buildWasteSyncKey({
        pickupDate: '2026-01-10',
        wasteType: 'Restmüll',
        street: 'Hauptstraße',
        city: '12345',
        note: 'Berlin',
      })
    ).not.toBe(
      buildWasteSyncKey({
        pickupDate: '2026-01-10',
        wasteType: 'Restmüll',
        street: 'Hauptstraße',
        zip: '12345',
        city: 'Berlin',
      })
    );
  });

  it('includes imported location pickup dates in the mainserver sync materialization', async () => {
    setWasteClientState({
      tours: [
        {
          id: 'tour-1',
          name: 'Rundtour',
          description: '<p>Behälter am Vorabend <strong>bereitstellen</strong>.</p>',
          wasteFractionIds: ['fraction-1'],
          recurrence: 'on-demand',
          customDates: [],
          status: 'published',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      fractions: [
        {
          id: 'fraction-1',
          name: 'Restmüll',
          pdfShortLabel: 'Restmüll',
          color: '#f00',
          active: true,
          reminderCount: 'none',
          reminderChannelPushEnabled: false,
          reminderChannelEmailEnabled: false,
          reminderChannelCalendarEnabled: false,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locations: [
        {
          id: 'location-1',
          cityId: 'city-1',
          streetId: 'street-1',
          active: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [
        {
          id: 'pickup-date-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          pickupDate: '2026-02-03',
          note: 'Schnee-Ersatztermin',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      cities: [
        {
          id: 'city-1',
          name: 'Musterhausen',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      streets: [
        {
          id: 'street-1',
          cityId: 'city-1',
          name: 'Hauptstraße',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tourDateShifts: [],
      globalDateShifts: [],
      holidayRules: [],
    });

    const result = await runWasteManagementMainserverSyncForInstance({
      instanceId: 'instance-1',
      runtimeDeps: {
        now: () => new Date('2026-01-15T00:00:00.000Z'),
      },
      syncInput: {
        operation: 'sync-mainserver',
      },
    });

    expect(result.createItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          pickupDate: '2026-02-03',
          note: '<div><p>Behälter am Vorabend <strong>bereitstellen</strong>.</p></div><div>Schnee-Ersatztermin</div>',
          wasteType: 'RESTMÜLL',
          street: 'Hauptstraße',
          city: 'Musterhausen',
        }),
      ])
    );
    expect(createSvaMainserverWastePickupTimesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        items: expect.arrayContaining([
          expect.objectContaining({
            pickupDate: '2026-02-03',
            note: '<div><p>Behälter am Vorabend <strong>bereitstellen</strong>.</p></div><div>Schnee-Ersatztermin</div>',
          }),
        ]),
      })
    );
  });

  it('materializes studio rows from tour recurrence and date-shift rules before sync', async () => {
    setWasteClientState({
      tours: [
        {
          id: 'tour-1',
          name: 'Rundtour',
          wasteFractionIds: ['fraction-1'],
          recurrence: 'on-demand',
          customDates: [{ date: '2026-01-06' }, { date: '2026-01-13' }],
          status: 'published',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      fractions: [
        {
          id: 'fraction-1',
          name: 'Restmüll',
          pdfShortLabel: 'Restmüll',
          color: '#f00',
          active: true,
          reminderCount: 'none',
          reminderChannelPushEnabled: false,
          reminderChannelEmailEnabled: false,
          reminderChannelCalendarEnabled: false,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locations: [
        {
          id: 'location-1',
          cityId: 'city-1',
          streetId: 'street-1',
          houseNumberId: 'house-1',
          active: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      houseNumbers: [
        {
          id: 'house-1',
          number: '5',
          streetId: 'street-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [],
      cities: [
        {
          id: 'city-1',
          name: 'Musterhausen',
          postalCode: '12345',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      streets: [
        {
          id: 'street-1',
          cityId: 'city-1',
          name: 'Hauptstraße',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tourDateShifts: [
        {
          id: 'shift-1',
          tourId: 'tour-1',
          originalDate: '2026-01-06',
          actualDate: '2026-01-05',
          hasYear: true,
          reasonType: 'holiday',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      globalDateShifts: [],
      holidayRules: [],
    });

    const result = await runWasteManagementMainserverSyncForInstance({
      instanceId: 'instance-1',
      runtimeDeps: {
        now: () => new Date('2026-01-15T00:00:00.000Z'),
      },
      syncInput: {
        operation: 'sync-mainserver',
        keycloakSubject: 'user-1',
      },
    });

    expect(withWasteClientMock).toHaveBeenCalled();
    expect(result.createCount).toBe(2);
    expect(createSvaMainserverWastePickupTimesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'instance-1',
        keycloakSubject: 'user-1',
        items: expect.arrayContaining([
          expect.objectContaining({
            pickupDate: '2026-01-05',
            wasteType: 'RESTMÜLL',
            street: 'Hauptstraße 5',
            zip: '12345',
            city: 'Musterhausen',
          }),
          expect.objectContaining({
            pickupDate: '2026-01-13',
            wasteType: 'RESTMÜLL',
            street: 'Hauptstraße 5',
            zip: '12345',
            city: 'Musterhausen',
          }),
        ]),
      })
    );
    expect(deleteSvaMainserverWastePickupTimesMock).not.toHaveBeenCalled();
  });

  it('deletes a previously synchronized pickup after its tour is archived at a newer source revision', async () => {
    const timestamp = '2026-01-01T00:00:00.000Z';
    const tour = {
      id: 'tour-1',
      name: 'Rundtour',
      wasteFractionIds: ['fraction-1'],
      recurrence: 'on-demand',
      customDates: [{ date: '2026-02-03' }],
      status: 'published' as const,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const state: WasteSyncClientState = {
      ...emptyWasteClientState(),
      tours: [tour],
      fractions: [
        {
          id: 'fraction-1',
          name: 'Restmüll',
          pdfShortLabel: 'Restmüll',
          color: '#f00',
          active: true,
          reminderCount: 'none',
          reminderChannelPushEnabled: false,
          reminderChannelEmailEnabled: false,
          reminderChannelCalendarEnabled: false,
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      ],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: tour.id,
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      ],
      locations: [
        {
          id: 'location-1',
          cityId: 'city-1',
          streetId: 'street-1',
          active: true,
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      ],
      cities: [{ id: 'city-1', name: 'Musterhausen', createdAt: timestamp, updatedAt: timestamp }],
      streets: [
        {
          id: 'street-1',
          cityId: 'city-1',
          name: 'Hauptstraße',
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      ],
    };
    let sourceRevision = '7';
    let currentState = state;
    withWasteClientMock.mockImplementation(
      async (
        _deps: unknown,
        _instanceId: string,
        work: (context: ReturnType<typeof createWasteClientContext>) => Promise<unknown>
      ) => {
        const context = createWasteClientContext(currentState);
        context.repository.getWasteMainserverSourceRevision.mockResolvedValue({
          sourceRevision,
          changedAt: timestamp,
        });
        return work(context);
      }
    );
    const syncInput = { operation: 'sync-mainserver' as const };
    const runtimeDeps = { now: () => new Date('2026-01-15T00:00:00.000Z') };

    const published = await runWasteManagementMainserverSyncForInstance({
      instanceId: 'instance-1',
      runtimeDeps,
      syncInput,
    });
    expect(published).toMatchObject({ sourceRevision: '7', createCount: 1, deleteCount: 0 });
    const createdPickup = published.createItems[0];
    if (!createdPickup) throw new Error('published_tour_pickup_missing');
    expect(createdPickup).toMatchObject({
      pickupDate: '2026-02-03',
      wasteType: 'RESTMÜLL',
      street: 'Hauptstraße',
      city: 'Musterhausen',
    });

    currentState = { ...state, tours: [{ ...tour, status: 'archived' }] };
    sourceRevision = '8';
    listSvaMainserverWasteSyncSnapshotMock.mockResolvedValueOnce({
      pickupTimes: [{ ...createdPickup, id: 'mainserver-pickup-1' }],
    });
    createSvaMainserverWastePickupTimesMock.mockClear();

    const archived = await runWasteManagementMainserverSyncForInstance({
      instanceId: 'instance-1',
      runtimeDeps,
      syncInput,
    });
    expect(archived).toMatchObject({
      sourceRevision: '8',
      studioItemCount: 0,
      mainserverItemCount: 1,
      createCount: 0,
      deleteCount: 1,
      deleteByIdCount: 1,
    });
    expect(createSvaMainserverWastePickupTimesMock).not.toHaveBeenCalled();
    expect(deleteSvaMainserverWastePickupTimesMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        instanceId: 'instance-1',
        items: [expect.objectContaining({ id: 'mainserver-pickup-1' })],
      })
    );
  });

  it('splits larger sync writes into batches and returns aggregated runtime statistics', async () => {
    const nowMock = vi
      .fn<() => Date>()
      .mockReturnValueOnce(new Date('2026-01-15T00:00:00.000Z'))
      .mockReturnValueOnce(new Date('2026-01-15T00:00:00.100Z'))
      .mockReturnValueOnce(new Date('2026-01-15T00:00:00.200Z'))
      .mockReturnValueOnce(new Date('2026-01-15T00:00:00.300Z'))
      .mockReturnValueOnce(new Date('2026-01-15T00:00:00.400Z'))
      .mockReturnValueOnce(new Date('2026-01-15T00:00:00.500Z'))
      .mockReturnValueOnce(new Date('2026-01-15T00:00:00.600Z'))
      .mockReturnValueOnce(new Date('2026-01-15T00:00:00.700Z'))
      .mockReturnValueOnce(new Date('2026-01-15T00:00:00.800Z'))
      .mockReturnValueOnce(new Date('2026-01-15T00:00:00.900Z'));

    const progressEvents: StudioJobProgress[] = [];

    setWasteClientState({
      tours: [
        {
          id: 'tour-1',
          name: 'Rundtour',
          wasteFractionIds: ['fraction-1'],
          recurrence: 'on-demand',
          customDates: [{ date: '2026-01-06' }, { date: '2026-01-13' }, { date: '2026-01-20' }],
          status: 'published',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      fractions: [
        {
          id: 'fraction-1',
          name: 'Restmüll',
          pdfShortLabel: 'Restmüll',
          color: '#f00',
          active: true,
          reminderCount: 'none',
          reminderChannelPushEnabled: false,
          reminderChannelEmailEnabled: false,
          reminderChannelCalendarEnabled: false,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      links: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locations: [
        {
          id: 'location-1',
          cityId: 'city-1',
          streetId: 'street-1',
          active: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      locationTourPickupDates: [],
      cities: [
        {
          id: 'city-1',
          name: 'Musterhausen',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      streets: [
        {
          id: 'street-1',
          cityId: 'city-1',
          name: 'Hauptstraße',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      tourDateShifts: [],
      globalDateShifts: [],
      holidayRules: [],
    } as unknown as WasteSyncClientState);
    listSvaMainserverWasteSyncSnapshotMock.mockResolvedValueOnce({
      pickupTimes: [
        {
          id: 'pickup-delete-1',
          pickupDate: '2026-02-03',
          wasteType: 'Papier',
          street: 'Hauptstraße',
          city: 'Musterhausen',
        },
      ],
    });

    const result = await runWasteManagementMainserverSyncForInstance({
      instanceId: 'instance-1',
      runtimeDeps: { now: nowMock },
      syncInput: {
        operation: 'sync-mainserver',
      },
      progressReporter: {
        reportProgress: async (progress) => {
          progressEvents.push(progress);
        },
      },
      batchSize: 2,
    });

    expect(createSvaMainserverWastePickupTimesMock).toHaveBeenCalledTimes(2);
    expect(deleteSvaMainserverWastePickupTimesMock).toHaveBeenCalledTimes(1);
    expect(progressEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          currentStepKey: 'create-batches',
          currentStepLabel: 'Create-Batches 1/2',
          details: expect.objectContaining({
            operationMode: 'create',
            totalItemCount: 4,
            totalBatchCount: 2,
            currentBatchIndex: 1,
            currentBatchSize: 2,
            processedItemCount: 3,
            createCount: 2,
            deleteCount: 1,
            lastSuccessfulBatchAt: '2026-01-15T00:00:00.400Z',
          }),
        }),
        expect.objectContaining({
          currentStepKey: 'create-batches',
          currentStepLabel: 'Create-Batches 2/2',
          details: expect.objectContaining({
            operationMode: 'create',
            totalItemCount: 4,
            totalBatchCount: 2,
            currentBatchIndex: 2,
            currentBatchSize: 1,
            processedItemCount: 4,
            createCount: 3,
            deleteCount: 1,
          }),
        }),
        expect.objectContaining({
          currentStepKey: 'delete-batches',
          currentStepLabel: 'Delete-Batches 1/1',
          details: expect.objectContaining({
            operationMode: 'delete',
            totalItemCount: 4,
            totalBatchCount: 1,
            currentBatchIndex: 1,
            currentBatchSize: 1,
            processedItemCount: 1,
            createCount: 0,
            deleteCount: 1,
          }),
        }),
      ])
    );
    expect(result).toMatchObject({
      createCount: 3,
      deleteCount: 1,
      totalBatchCount: 3,
      processedItemCount: 4,
      finalCreateCount: 3,
      finalDeleteCount: 1,
      studioSnapshotCount: 3,
      mainserverSnapshotCount: 1,
      averageBatchDurationMs: 100,
      longestBatchDurationMs: 100,
    });
  });

  it('keeps global totals for empty phases and aligns create batch counts with the effective batch size', async () => {
    const progressEvents: StudioJobProgress[] = [];

    const result = await runWasteManagementMainserverSync({
      studioRows: Array.from({ length: 3 }, (_, index) => ({
        key: `2026-01-0${index + 1}::restmüll::hauptstraße ${index + 1}::musterhausen`,
        pickupDate: `2026-01-0${index + 1}`,
        wasteType: 'Restmüll',
        street: `Hauptstraße ${index + 1}`,
        city: 'Musterhausen',
      })),
      mainserverRows: [],
      dryRun: false,
      batchSize: 2,
      createItems: async () => undefined,
      deleteItems: async () => undefined,
      onBatchProgress: async (details) => {
        progressEvents.push({
          completedSteps: details.operationMode === 'create' ? 5 : 4,
          totalSteps: 6,
          currentStepKey: details.operationMode === 'create' ? 'create-batches' : 'delete-batches',
          currentStepLabel:
            details.operationMode === 'create' ? 'Create-Batches 1/1' : 'Delete-Batches 1/1',
          details,
        });
      },
    });

    expect(result.createBatchCount).toBe(2);
    expect(progressEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          currentStepKey: 'delete-batches',
          details: expect.objectContaining({
            totalItemCount: 3,
            totalBatchCount: 0,
            processedItemCount: 0,
          }),
        }),
      ])
    );
  });

  it('fails fast when a non-dry-run sync is missing the required writer callback', async () => {
    await expect(
      runWasteManagementMainserverSync({
        studioRows: [
          {
            key: '2026-01-10::restmüll::hauptstraße::musterhausen',
            pickupDate: '2026-01-10',
            wasteType: 'Restmüll',
            street: 'Hauptstraße',
            city: 'Musterhausen',
          },
        ],
        mainserverRows: [],
        dryRun: false,
      })
    ).rejects.toThrow('waste_mainserver_sync_missing_create_writer');
  });
});
