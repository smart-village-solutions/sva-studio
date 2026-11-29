import { STUDIO_TABLE_DATA_CHANGED } from '@sva/plugin-sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createWasteManagementCity,
  createWasteManagementCollectionLocation,
  createWasteManagementHouseNumber,
  createWasteManagementLocationTourLinksBulk,
  deleteWasteManagementHolidayRule,
  deleteWasteAddressEntity,
  deleteWasteManagementFraction,
  previewWasteManagementFractionDeletion,
  createWasteManagementFraction,
  createWasteManagementGlobalDateShift,
  createWasteManagementLocationTourPickupDate,
  createWasteManagementLocationTourLink,
  createWasteManagementRegion,
  createWasteManagementStreet,
  createWasteManagementTour,
  createWasteManagementTourDateShift,
  createWasteManagementTourAssignment,
  createWasteAnnualTourTransfer,
  deleteWasteManagementLocationTourLink,
  deleteWasteManagementLocationTourPickupDate,
  deleteWasteManagementTourAssignment,
  getWasteManagementHistoryOverview,
  getWasteManagementImportCatalog,
  getWasteManagementJobDetail,
  getLatestWasteManagementJob,
  getWasteManagementMasterDataOverview,
  getWasteCollectionLocationIds,
  getWasteCollectionLocationPage,
  getWasteManagementSchedulingOverview,
  getWasteManagementSettings,
  getWasteMainserverSyncStatus,
  getWasteManagementToursOverview,
  mergeWasteManagementTours,
  previewWasteAnnualTourTransfer,
  startWasteManagementInitialize,
  startWasteManagementImport,
  uploadWasteManagementImportSource,
  startWasteManagementExport,
  startWasteManagementMigrations,
  startWasteManagementPostalCodeEnrichment,
  startWasteManagementHolidaySync,
  startWasteManagementReset,
  startWasteManagementSeed,
  startWasteManagementSyncWasteTypes,
  updateWasteManagementHolidayRule,
  updateWasteManagementFraction,
  updateWasteManagementCity,
  updateWasteManagementCollectionLocation,
  updateWasteManagementGlobalDateShift,
  updateWasteManagementHouseNumber,
  updateWasteManagementLocationTourLink,
  updateWasteManagementLocationTourPickupDate,
  updateWasteManagementRegion,
  updateWasteManagementStreet,
  updateWasteManagementTour,
  updateWasteManagementTourValidityBulk,
  updateWasteManagementTourStatusBulk,
  updateWasteManagementTourDateShift,
  updateWasteManagementTourAssignment,
  updateWasteManagementSettings,
  WasteManagementApiError,
} from '../src/waste-management.api.js';
import { wasteMainserverSyncStatusChanges } from '../src/waste-management.api.shared.js';

describe('waste-management api client', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn(() => 'idem-1'),
    });
  });

  const createJobResponse = (jobTypeId: string) =>
    new Response(
      JSON.stringify({
        data: {
          id: `job:${jobTypeId}`,
          pluginId: 'waste-management',
          jobTypeId,
          status: 'pending',
        },
      }),
      { status: 202, headers: { 'Content-Type': 'application/json' } }
    );

  it('invalidates the sync status only after the successful data write', async () => {
    const onChange = vi.fn();
    wasteMainserverSyncStatusChanges.addEventListener('change', onChange);
    const response = (status: number) => new Response(JSON.stringify({ data: {} }), { status });
    fetchMock
      .mockResolvedValueOnce(response(200))
      .mockResolvedValueOnce(response(400))
      .mockResolvedValueOnce(response(200));

    try {
      await previewWasteAnnualTourTransfer({ sourceYear: 2026 });
      expect(onChange).not.toHaveBeenCalled();

      const removeStreet = () => deleteWasteAddressEntity('street', 'source', 'snapshot', 'target');
      await expect(removeStreet()).rejects.toBeInstanceOf(WasteManagementApiError);
      expect(onChange).not.toHaveBeenCalled();

      await removeStreet();
      expect(onChange).toHaveBeenCalledOnce();
    } finally {
      wasteMainserverSyncStatusChanges.removeEventListener('change', onChange);
    }
  });

  it('preserves the HTTP status on a failed sync status read', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401,
      })
    );
    await expect(getWasteMainserverSyncStatus(new AbortController().signal)).rejects.toMatchObject({
      httpStatus: 401,
    });
  });

  it('sends the optional merge target with the delete confirmation', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { counts: {} } }), { status: 200 })
    );
    await deleteWasteAddressEntity('street', 'source', 'snapshot', 'target');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/streets/source',
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ confirmationToken: 'snapshot', targetEntityId: 'target' }),
      })
    );
  });

  it('discards cached waste rows only after the delete succeeds', async () => {
    const onTableChanged = vi.fn();
    window.addEventListener(STUDIO_TABLE_DATA_CHANGED, onTableChanged);
    fetchMock
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { counts: {} } })));

    try {
      await expect(deleteWasteAddressEntity('street', 'source', 'snapshot')).rejects.toThrow();
      expect(onTableChanged).not.toHaveBeenCalled();

      await deleteWasteAddressEntity('street', 'source', 'snapshot');
      expect(onTableChanged).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ detail: { resource: 'waste', deleted: true } })
      );
    } finally {
      window.removeEventListener(STUDIO_TABLE_DATA_CHANGED, onTableChanged);
    }
  });

  it('refreshes cached waste rows without clearing them after removing a tour assignment', async () => {
    const onTableChanged = vi.fn();
    window.addEventListener(STUDIO_TABLE_DATA_CHANGED, onTableChanged);
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data: { id: 'link-1' } })));

    try {
      await deleteWasteManagementLocationTourLink('link-1');
      expect(onTableChanged).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ detail: { resource: 'waste', deleted: false } })
      );
    } finally {
      window.removeEventListener(STUDIO_TABLE_DATA_CHANGED, onTableChanged);
    }
  });

  it('waits for a completed tour merge before discarding cached waste rows', async () => {
    const onTableChanged = vi.fn();
    window.addEventListener(STUDIO_TABLE_DATA_CHANGED, onTableChanged);
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { kind: 'preview' } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { kind: 'merged' } })));
    const input = { tourIds: ['source', 'target'], targetTourId: 'target' };

    try {
      await mergeWasteManagementTours(input);
      expect(onTableChanged).not.toHaveBeenCalled();

      await mergeWasteManagementTours({ ...input, confirmationToken: 'preview-token' });
      expect(onTableChanged).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ detail: { resource: 'waste', deleted: true } })
      );
    } finally {
      window.removeEventListener(STUDIO_TABLE_DATA_CHANGED, onTableChanged);
    }
  });

  it('loads waste settings through the host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            instanceId: 'tenant-a',
            provider: 'supabase',
            projectUrl: 'https://tenant-a.supabase.co',
            schemaName: 'wm',
            enabled: true,
            disruptionLocationEnabled: true,
            disruptionAllLocationsEnabled: false,
            databaseUrlConfigured: true,
            serviceRoleKeyConfigured: true,
            visibleStatus: 'ok',
            customRecurrencePresets: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(getWasteManagementSettings()).resolves.toMatchObject({
      instanceId: 'tenant-a',
      projectUrl: 'https://tenant-a.supabase.co',
      visibleStatus: 'ok',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/settings',
      expect.objectContaining({
        credentials: 'include',
      })
    );
  });

  it('loads the waste history overview through the host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            audit: {
              items: [
                {
                  id: 'log-1',
                  actionId: 'waste-management.fraction.created',
                  actionNamespace: 'waste-management',
                  actionOwner: 'waste-management',
                  outcome: 'success',
                  occurredAt: '2026-05-09T12:00:00.000Z',
                },
              ],
              total: 1,
            },
            technical: {
              items: [
                {
                  id: 'job-1',
                  eventType: 'migration.succeeded',
                  outcome: 'success',
                  occurredAt: '2026-05-09T12:05:00.000Z',
                  source: 'job',
                  jobId: 'job-1',
                  jobTypeId: 'waste-management.apply-migrations',
                },
              ],
              total: 1,
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(
      getWasteManagementHistoryOverview({ q: 'fraction', page: 2, pageSize: 10 })
    ).resolves.toMatchObject({
      audit: {
        total: 1,
        items: [expect.objectContaining({ actionId: 'waste-management.fraction.created' })],
      },
      technical: {
        total: 1,
        items: [expect.objectContaining({ eventType: 'migration.succeeded' })],
      },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/history?page=2&pageSize=10&q=fraction',
      expect.objectContaining({
        credentials: 'include',
      })
    );
  });

  it('restores the latest postal-code job through the waste-scoped history facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            audit: { items: [], total: 0 },
            technical: { items: [], total: 0 },
            latestPostalCodeJob: {
              id: 'postal-job-active',
              jobTypeId: 'waste-management.enrich-postal-codes',
              status: 'running',
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(
      getLatestWasteManagementJob('waste-management.enrich-postal-codes')
    ).resolves.toMatchObject({ id: 'postal-job-active', status: 'running' });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/history?page=1&pageSize=1',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('loads a single plugin operation job detail through the host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            id: 'job-1',
            instanceId: 'tenant-a',
            pluginId: 'waste-management',
            jobTypeId: 'waste-management.apply-migrations',
            queueName: 'plugin-operations',
            status: 'running',
            inputPayload: { operation: 'apply-migrations' },
            attempts: 1,
            maxAttempts: 5,
            idempotencyKey: 'idem-1',
            scheduledAt: '2026-05-10T10:00:00.000Z',
            createdAt: '2026-05-10T10:00:00.000Z',
            updatedAt: '2026-05-10T10:00:05.000Z',
            history: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(getWasteManagementJobDetail('job-1')).resolves.toMatchObject({
      id: 'job-1',
      status: 'running',
      jobTypeId: 'waste-management.apply-migrations',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/plugin-operations/jobs/job-1',
      expect.objectContaining({
        credentials: 'include',
      })
    );
  });

  it('loads the waste master-data overview through the host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            fractions: [
              {
                id: 'fraction-1',
                name: 'Restmüll',
                color: '#111111',
                active: true,
                createdAt: '2026-05-09T10:00:00.000Z',
                updatedAt: '2026-05-09T10:00:00.000Z',
              },
            ],
            regions: [],
            cities: [],
            streets: [],
            houseNumbers: [],
            collectionLocations: [],
            locationTourLinks: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(getWasteManagementMasterDataOverview()).resolves.toMatchObject({
      fractions: [expect.objectContaining({ name: 'Restmüll' })],
      regions: [],
      cities: [],
      streets: [],
      houseNumbers: [],
      collectionLocations: [],
      locationTourLinks: [],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/master-data',
      expect.objectContaining({
        credentials: 'include',
      })
    );
  });

  it('requests scoped waste master-data reads for fractions', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            fractions: [{ id: 'fraction-1', name: 'Restmüll', active: true }],
            regions: [],
            cities: [],
            streets: [],
            houseNumbers: [],
            collectionLocations: [],
            locationTourLinks: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(
      getWasteManagementMasterDataOverview({ scope: 'fractions' })
    ).resolves.toMatchObject({
      fractions: [expect.objectContaining({ id: 'fraction-1' })],
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/master-data?scope=fractions',
      expect.objectContaining({
        credentials: 'include',
      })
    );
  });

  it('requests scoped waste master-data reads for locations', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            fractions: [],
            regions: [{ id: 'region-1', name: 'Nord' }],
            cities: [],
            streets: [],
            houseNumbers: [],
            collectionLocations: [],
            locationTourLinks: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(
      getWasteManagementMasterDataOverview({ scope: 'locations' })
    ).resolves.toMatchObject({
      regions: [expect.objectContaining({ id: 'region-1' })],
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/master-data?scope=locations',
      expect.objectContaining({
        credentials: 'include',
      })
    );
  });

  it('deduplicates overlapping waste master-data reads', async () => {
    let resolveResponse: ((response: Response) => void) | null = null;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        resolveResponse = resolve;
      })
    );

    const firstRequest = getWasteManagementMasterDataOverview();
    const secondRequest = getWasteManagementMasterDataOverview();

    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveResponse?.(
      new Response(
        JSON.stringify({
          data: {
            fractions: [{ id: 'fraction-1', name: 'Restmüll', active: true }],
            regions: [],
            cities: [],
            streets: [],
            houseNumbers: [],
            collectionLocations: [],
            locationTourLinks: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(firstRequest).resolves.toMatchObject({
      fractions: [expect.objectContaining({ id: 'fraction-1' })],
    });
    await expect(secondRequest).resolves.toMatchObject({
      fractions: [expect.objectContaining({ id: 'fraction-1' })],
    });
  });

  it('reads assignments independently of an already running location overview request', async () => {
    const previous = Promise.withResolvers<Response>();
    const response = (locationTourLinks: readonly object[]) =>
      new Response(JSON.stringify({ data: { locationTourLinks } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    const link = { id: 'link-1', locationId: 'location-1', tourId: 'tour-1' };
    fetchMock.mockReturnValueOnce(previous.promise).mockResolvedValueOnce(response([link]));
    const earlierRead = getWasteManagementMasterDataOverview({ scope: 'locations' });

    await expect(
      getWasteManagementMasterDataOverview({ scope: 'locations', fresh: true })
    ).resolves.toMatchObject({ locationTourLinks: [link] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/waste-management/master-data?scope=locations',
      expect.objectContaining({ cache: 'no-store' })
    );

    previous.resolve(response([]));
    await expect(earlierRead).resolves.toMatchObject({ locationTourLinks: [] });
  });

  it('creates and updates waste fractions through the host facade', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'fraction-3',
              name: 'Papier',
              pdfShortLabel: 'PPK',
              color: '#123456',
              active: true,
              translations: { de: 'Papier', en: 'Paper' },
              description: null,
              containerSize: null,
              reminderConfig: {
                reminderCount: 'none',
                channels: { push: false, email: false, calendar: false },
              },
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T10:00:00.000Z',
            },
            syncStatus: 'queued',
            syncJob: {
              id: 'job-1',
              instanceId: 'tenant-a',
              pluginId: 'waste-management',
              jobTypeId: 'waste-management.sync-waste-types',
              queueName: 'plugin-operations',
              status: 'queued',
              inputPayload: { operation: 'sync-waste-types' },
              attempts: 0,
              maxAttempts: 5,
              idempotencyKey: 'idem-1',
              scheduledAt: '2026-05-09T10:00:00.000Z',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T10:00:00.000Z',
              history: [],
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'fraction-3',
              name: 'Papier Plus',
              pdfShortLabel: 'PPK+',
              color: '#123456',
              active: true,
              translations: { de: 'Papier Plus', en: 'Paper Plus' },
              description: null,
              containerSize: null,
              reminderConfig: {
                reminderCount: 'once',
                channels: { push: true, email: false, calendar: false },
                push: {
                  slots: [{ id: 'fraction-3:push:first', maxLeadDays: 2, defaultLeadDays: 1 }],
                },
              },
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T12:00:00.000Z',
            },
            syncStatus: 'queued',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    await expect(
      createWasteManagementFraction({
        id: 'fraction-3',
        name: 'Papier',
        pdfShortLabel: 'PPK',
        translations: { de: 'Papier', en: 'Paper' },
        color: '#123456',
        active: true,
        reminderConfig: {
          reminderCount: 'none',
          channels: { push: false, email: false, calendar: false },
        },
      })
    ).resolves.toMatchObject({
      data: expect.objectContaining({
        id: 'fraction-3',
        name: 'Papier',
        pdfShortLabel: 'PPK',
      }),
      syncStatus: 'queued',
    });
    await expect(
      updateWasteManagementFraction('fraction-3', {
        name: 'Papier Plus',
        pdfShortLabel: 'PPK+',
        translations: { de: 'Papier Plus', en: 'Paper Plus' },
        color: '#123456',
        active: true,
        reminderConfig: {
          reminderCount: 'once',
          channels: { push: true, email: false, calendar: false },
          push: {
            slots: [{ id: 'fraction-3:push:first', maxLeadDays: 2, defaultLeadDays: 1 }],
          },
        },
      })
    ).resolves.toMatchObject({
      data: expect.objectContaining({
        id: 'fraction-3',
        name: 'Papier Plus',
        pdfShortLabel: 'PPK+',
      }),
      syncStatus: 'queued',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/fractions',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          id: 'fraction-3',
          name: 'Papier',
          pdfShortLabel: 'PPK',
          translations: { de: 'Papier', en: 'Paper' },
          color: '#123456',
          active: true,
          reminderConfig: {
            reminderCount: 'none',
            channels: { push: false, email: false, calendar: false },
          },
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/fractions/fraction-3',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          name: 'Papier Plus',
          pdfShortLabel: 'PPK+',
          translations: { de: 'Papier Plus', en: 'Paper Plus' },
          color: '#123456',
          active: true,
          reminderConfig: {
            reminderCount: 'once',
            channels: { push: true, email: false, calendar: false },
            push: {
              slots: [{ id: 'fraction-3:push:first', maxLeadDays: 2, defaultLeadDays: 1 }],
            },
          },
        }),
      })
    );
  });

  it('binds a single fraction deletion to its preview, variant and target', async () => {
    const input = { fractionId: 'source', mode: 'replace' as const, targetFractionId: 'target' };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { token: 'preview-token' } }), { status: 200 })
    );
    await previewWasteManagementFractionDeletion(input);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/waste-management/fractions/impact-preview',
      expect.objectContaining({ method: 'POST', body: JSON.stringify(input) })
    );
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { id: 'source' } }), { status: 200 })
    );
    const confirmation = {
      mode: 'replace' as const,
      targetFractionId: 'target',
      confirmationToken: 'preview-token',
    };
    await deleteWasteManagementFraction('source', confirmation);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/waste-management/fractions/source',
      expect.objectContaining({ method: 'DELETE', body: JSON.stringify(confirmation) })
    );
  });
  it('deletes waste fractions through the host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { id: 'fraction-3' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await deleteWasteManagementFraction('fraction-3');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/fractions/fraction-3',
      expect.objectContaining({
        method: 'DELETE',
      })
    );
  });

  it('creates and updates waste regions through the host facade', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'region-3',
              name: 'Region West',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T10:00:00.000Z',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'region-3',
              name: 'Region West Plus',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T12:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    await createWasteManagementRegion({
      id: 'region-3',
      name: 'Region West',
    });
    await updateWasteManagementRegion('region-3', {
      name: 'Region West Plus',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/regions',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          id: 'region-3',
          name: 'Region West',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/regions/region-3',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          name: 'Region West Plus',
        }),
      })
    );
  });

  it('creates and updates waste collection locations through the host facade', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'location-3',
              cityId: 'city-1',
              regionId: 'region-1',
              streetId: 'street-1',
              houseNumberId: 'house-1',
              active: true,
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T10:00:00.000Z',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'location-3',
              cityId: 'city-1',
              regionId: 'region-1',
              streetId: 'street-1',
              houseNumberId: 'house-2',
              active: true,
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T12:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    await createWasteManagementCollectionLocation({
      id: 'location-3',
      cityId: 'city-1',
      regionId: 'region-1',
      streetId: 'street-1',
      houseNumberId: 'house-1',
      active: true,
    });
    await updateWasteManagementCollectionLocation('location-3', {
      cityId: 'city-1',
      regionId: 'region-1',
      streetId: 'street-1',
      houseNumberId: 'house-2',
      active: true,
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/collection-locations',
      expect.objectContaining({
        method: 'POST',
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/collection-locations/location-3',
      expect.objectContaining({
        method: 'PUT',
      })
    );
  });

  it('loads the server-ordered collection-location page and filtered ids', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: { items: [], page: 2, pageSize: 50, total: 75, pageCount: 2 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { ids: ['location-1', 'location-2'] } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    await expect(
      getWasteCollectionLocationPage({
        q: ' Nord ',
        status: 'active',
        regionId: 'region-1',
        cityId: 'city-1',
        streetId: 'street-1',
        houseNumberId: 'house-1',
        tourId: 'tour-1',
        sortMode: 'tourCount',
        tourYear: 2027,
        tourStatus: 'published',
        sortDirection: 'desc',
        page: 2,
        pageSize: 50,
      })
    ).resolves.toMatchObject({ page: 2, total: 75 });
    await expect(
      getWasteCollectionLocationIds({
        q: undefined,
        status: 'inactive',
        regionId: undefined,
        cityId: 'city-1',
        streetId: 'street-1',
        houseNumberId: 'house-1',
        tourId: undefined,
      })
    ).resolves.toEqual(['location-1', 'location-2']);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/collection-locations?q=Nord&status=active&regionId=region-1&cityId=city-1&streetId=street-1&houseNumberId=house-1&tourId=tour-1&sortMode=tourCount&sortDirection=desc&tourYear=2027&tourStatus=published&page=2&pageSize=50',
      expect.anything()
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/collection-locations/selection?status=inactive&cityId=city-1&streetId=street-1&houseNumberId=house-1',
      expect.anything()
    );
  });

  it('creates and updates waste streets through the host facade', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'street-3',
              name: 'Parkweg',
              cityId: 'city-1',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T10:00:00.000Z',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'street-3',
              name: 'Parkweg Nord',
              cityId: 'city-2',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T12:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    await createWasteManagementStreet({
      id: 'street-3',
      name: 'Parkweg',
      cityId: 'city-1',
    });
    await updateWasteManagementStreet('street-3', {
      name: 'Parkweg Nord',
      cityId: 'city-2',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/streets',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          id: 'street-3',
          name: 'Parkweg',
          cityId: 'city-1',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/streets/street-3',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          name: 'Parkweg Nord',
          cityId: 'city-2',
        }),
      })
    );
  });

  it('creates and updates waste house numbers through the host facade', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'house-3',
              number: '14',
              streetId: 'street-1',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T10:00:00.000Z',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'house-3',
              number: '14a',
              streetId: 'street-2',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T12:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    await createWasteManagementHouseNumber({
      id: 'house-3',
      number: '14',
      streetId: 'street-1',
    });
    await updateWasteManagementHouseNumber('house-3', {
      number: '14a',
      streetId: 'street-2',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/house-numbers',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          id: 'house-3',
          number: '14',
          streetId: 'street-1',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/house-numbers/house-3',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          number: '14a',
          streetId: 'street-2',
        }),
      })
    );
  });

  it('creates waste location-tour links in bulk through the host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            createdCount: 2,
            items: [
              {
                id: 'link-10',
                locationId: 'location-1',
                tourId: 'tour-1',
                startDate: '2026-05-01',
                createdAt: '2026-05-09T10:00:00.000Z',
                updatedAt: '2026-05-09T10:00:00.000Z',
              },
              {
                id: 'link-11',
                locationId: 'location-2',
                tourId: 'tour-1',
                startDate: '2026-05-01',
                createdAt: '2026-05-09T10:00:00.000Z',
                updatedAt: '2026-05-09T10:00:00.000Z',
              },
            ],
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await createWasteManagementLocationTourLinksBulk({
      locationIds: ['location-1', 'location-2'],
      tourId: 'tour-1',
      startDate: '2026-05-01',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/location-tour-links/bulk',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          locationIds: ['location-1', 'location-2'],
          tourId: 'tour-1',
          startDate: '2026-05-01',
        }),
      })
    );
  });

  it('creates and updates waste location-tour links through the host facade', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'link-3',
              locationId: 'location-1',
              tourId: 'tour-1',
              startDate: '2026-05-01',
              endDate: '2026-12-31',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T10:00:00.000Z',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'link-3',
              locationId: 'location-1',
              tourId: 'tour-1',
              startDate: '2026-05-01',
              endDate: '2027-01-15',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T12:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    await createWasteManagementLocationTourLink({
      id: 'link-3',
      locationId: 'location-1',
      tourId: 'tour-1',
      startDate: '2026-05-01',
      endDate: '2026-12-31',
    });
    await updateWasteManagementLocationTourLink('link-3', {
      locationId: 'location-1',
      tourId: 'tour-1',
      startDate: '2026-05-01',
      endDate: '2027-01-15',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/location-tour-links',
      expect.objectContaining({
        method: 'POST',
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/location-tour-links/link-3',
      expect.objectContaining({
        method: 'PUT',
      })
    );
  });

  it('deletes waste location-tour links through the host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await deleteWasteManagementLocationTourLink('link/delete me');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/location-tour-links/link%2Fdelete%20me',
      expect.objectContaining({
        method: 'DELETE',
      })
    );
  });

  it('creates and updates waste cities through the host facade', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'city-3',
              name: 'Musterstadt West',
              regionId: 'region-1',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T10:00:00.000Z',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'city-3',
              name: 'Musterstadt Nord',
              regionId: 'region-1',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T12:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    await createWasteManagementCity({
      id: 'city-3',
      name: 'Musterstadt West',
      regionId: 'region-1',
    });
    await updateWasteManagementCity('city-3', {
      name: 'Musterstadt Nord',
      regionId: 'region-1',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/cities',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          id: 'city-3',
          name: 'Musterstadt West',
          regionId: 'region-1',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/cities/city-3',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          name: 'Musterstadt Nord',
          regionId: 'region-1',
        }),
      })
    );
  });

  it('loads the waste tours overview through the host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            tours: [
              {
                id: 'tour-1',
                name: 'Restmüll Nord',
                wasteFractionIds: ['fraction-1'],
                recurrence: 'weekly',
                status: 'published',
                createdAt: '2026-05-09T10:00:00.000Z',
                updatedAt: '2026-05-09T10:00:00.000Z',
              },
            ],
            customRecurrencePresets: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(getWasteManagementToursOverview()).resolves.toMatchObject({
      tours: [expect.objectContaining({ name: 'Restmüll Nord' })],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/tours',
      expect.objectContaining({
        credentials: 'include',
      })
    );
  });

  it('creates and updates waste tours through the host facade', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'tour-3',
              name: 'Papier Mitte',
              wasteFractionIds: ['fraction-2'],
              recurrence: 'biweekly',
              firstDate: '2026-05-19',
              status: 'draft',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T10:00:00.000Z',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'tour-3',
              name: 'Papier Mitte Plus',
              wasteFractionIds: ['fraction-2'],
              recurrence: 'biweekly',
              firstDate: '2026-05-19',
              status: 'published',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T12:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    await createWasteManagementTour({
      id: 'tour-3',
      name: 'Papier Mitte',
      wasteFractionIds: ['fraction-2'],
      recurrence: 'biweekly',
      customRecurrenceId: undefined,
      firstDate: '2026-05-19',
      status: 'draft',
    });
    await updateWasteManagementTour('tour-3', {
      name: 'Papier Mitte Plus',
      wasteFractionIds: ['fraction-2'],
      recurrence: 'biweekly',
      customRecurrenceId: undefined,
      firstDate: '2026-05-19',
      status: 'published',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/tours',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          id: 'tour-3',
          name: 'Papier Mitte',
          wasteFractionIds: ['fraction-2'],
          recurrence: 'biweekly',
          customRecurrenceId: undefined,
          firstDate: '2026-05-19',
          status: 'draft',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/tours/tour-3',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          name: 'Papier Mitte Plus',
          wasteFractionIds: ['fraction-2'],
          recurrence: 'biweekly',
          customRecurrenceId: undefined,
          firstDate: '2026-05-19',
          status: 'published',
        }),
      })
    );
  });

  it('updates selected tour validity through the atomic host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { updatedCount: 2 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await expect(
      updateWasteManagementTourValidityBulk({
        tourIds: ['tour-1', 'tour-2'],
        firstDate: { mode: 'unchanged' },
        endDate: { mode: 'set', value: '2026-12-31' },
      })
    ).resolves.toEqual({ updatedCount: 2 });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/tours/bulk-validity',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          tourIds: ['tour-1', 'tour-2'],
          firstDate: { mode: 'unchanged' },
          endDate: { mode: 'set', value: '2026-12-31' },
        }),
      })
    );
  });

  it('updates selected tour status through the atomic host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { updatedCount: 2 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await expect(
      updateWasteManagementTourStatusBulk({
        tourIds: ['tour-1', 'tour-2'],
        status: 'archived',
      })
    ).resolves.toEqual({ updatedCount: 2 });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/tours/bulk-status',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ tourIds: ['tour-1', 'tour-2'], status: 'archived' }),
      })
    );
  });

  it('previews and creates an annual tour transfer with an explicit idempotency key', async () => {
    const preview = {
      sourceYear: 2026,
      targetYear: 2027,
      previewFingerprint: `sha256:${'a'.repeat(64)}`,
      tours: [],
      summary: {
        transferable: 0,
        alreadyEffective: 0,
        blocked: 0,
        selected: 0,
        relationships: 0,
        excluded: 0,
      },
    };
    const result = {
      sourceYear: 2026,
      targetYear: 2027,
      createdTourIds: ['target-1'],
      existingTourIds: [],
      createdCount: 1,
      existingCount: 0,
      listTarget: { tourValidityPeriod: 'next', status: 'draft' },
    };
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: preview }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: result }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    await previewWasteAnnualTourTransfer({ sourceYear: 2026 });
    await createWasteAnnualTourTransfer(
      {
        sourceYear: 2026,
        selectedTourIds: ['source-1'],
        replacementDates: [],
        acknowledgedConflictTourIds: [],
        previewFingerprint: preview.previewFingerprint,
      },
      'annual-idem-1'
    );

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/tours/annual-transfer/preview',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ sourceYear: 2026 }) })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/tours/annual-transfer',
      expect.objectContaining({
        method: 'POST',
      })
    );
    const createHeaders = fetchMock.mock.calls[1]?.[1]?.headers as Headers;
    expect(createHeaders.get('Idempotency-Key')).toBe('annual-idem-1');
  });

  it('loads the waste scheduling overview through the host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            tourDateShifts: [
              {
                id: 'tour-shift-1',
                tourId: 'tour-1',
                originalDate: '2026-12-24',
                actualDate: '2026-12-23',
                hasYear: true,
                createdAt: '2026-05-09T10:00:00.000Z',
                updatedAt: '2026-05-09T10:00:00.000Z',
              },
            ],
            locationTourPickupDates: [],
            holidayRules: [],
            globalDateShifts: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(getWasteManagementSchedulingOverview()).resolves.toMatchObject({
      tourDateShifts: [expect.objectContaining({ tourId: 'tour-1' })],
      globalDateShifts: [],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/scheduling',
      expect.objectContaining({
        credentials: 'include',
      })
    );
  });

  it('reads fresh scheduling data independently of a still-running overview request', async () => {
    const { promise: firstResponse, resolve: resolveFirstResponse } =
      Promise.withResolvers<Response>();
    const scheduling = (tourId: string) =>
      Response.json({
        data: {
          tourDateShifts: [{ tourId }],
          globalDateShifts: [],
          holidayRules: [],
          locationTourPickupDates: [],
        },
      });
    fetchMock.mockReturnValueOnce(firstResponse).mockResolvedValueOnce(scheduling('current-tour'));
    const previousRequest = getWasteManagementSchedulingOverview();

    try {
      const freshRequest = getWasteManagementSchedulingOverview({ fresh: true });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        '/api/v1/waste-management/scheduling',
        expect.objectContaining({ cache: 'no-store' })
      );
      await expect(freshRequest).resolves.toMatchObject({
        tourDateShifts: [{ tourId: 'current-tour' }],
      });
    } finally {
      resolveFirstResponse(scheduling('previous-tour'));
      await expect(previousRequest).resolves.toMatchObject({
        tourDateShifts: [{ tourId: 'previous-tour' }],
      });
    }
  });

  it('creates, updates and deletes location-tour pickup dates through the host facade', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'pickup-3',
              locationId: 'location-1',
              tourId: 'tour-1',
              pickupDate: '2026-05-19',
              note: 'Dienstag 14:00-16:30 Uhr, Parkplatz am Rathaus',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T10:00:00.000Z',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'pickup-3',
              locationId: 'location-1',
              tourId: 'tour-1',
              pickupDate: '2026-05-20',
              note: 'Mittwoch 10:00-12:00 Uhr, Markt',
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T12:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { id: 'pickup-3' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    await createWasteManagementLocationTourPickupDate({
      id: 'pickup-3',
      locationId: 'location-1',
      tourId: 'tour-1',
      pickupDate: '2026-05-19',
      note: 'Dienstag 14:00-16:30 Uhr, Parkplatz am Rathaus',
    });
    await updateWasteManagementLocationTourPickupDate('pickup-3', {
      locationId: 'location-1',
      tourId: 'tour-1',
      pickupDate: '2026-05-20',
      note: 'Mittwoch 10:00-12:00 Uhr, Markt',
    });
    await deleteWasteManagementLocationTourPickupDate('pickup-3');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/location-tour-pickup-dates',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          id: 'pickup-3',
          locationId: 'location-1',
          tourId: 'tour-1',
          pickupDate: '2026-05-19',
          note: 'Dienstag 14:00-16:30 Uhr, Parkplatz am Rathaus',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/location-tour-pickup-dates/pickup-3',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          locationId: 'location-1',
          tourId: 'tour-1',
          pickupDate: '2026-05-20',
          note: 'Mittwoch 10:00-12:00 Uhr, Markt',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/waste-management/location-tour-pickup-dates/pickup-3',
      expect.objectContaining({
        method: 'DELETE',
      })
    );
  });

  it('creates, updates and deletes generic tour assignments with multiple locations', async () => {
    const assignment = {
      id: 'assignment-1',
      tourId: 'tour-1',
      pickupDate: '2026-07-01',
      note: null,
      locationIds: ['city-1', 'street-1'],
      createdAt: '',
      updatedAt: '',
    };
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: assignment }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { ...assignment, note: 'Marktplatz' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { id: assignment.id } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    await createWasteManagementTourAssignment({
      id: assignment.id,
      tourId: assignment.tourId,
      pickupDate: assignment.pickupDate,
      locationIds: assignment.locationIds,
    });
    await updateWasteManagementTourAssignment(assignment.id, {
      tourId: assignment.tourId,
      pickupDate: assignment.pickupDate,
      note: 'Marktplatz',
      locationIds: assignment.locationIds,
    });
    await deleteWasteManagementTourAssignment(assignment.id);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/tour-assignments',
      expect.objectContaining({ method: 'POST' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/tour-assignments/assignment-1',
      expect.objectContaining({ method: 'PUT' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/waste-management/tour-assignments/assignment-1',
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  it('creates and updates tour-related waste date shifts through the host facade', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'shift-3',
              tourId: 'tour-1',
              originalDate: '2026-12-24',
              actualDate: '2026-12-23',
              hasYear: true,
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T10:00:00.000Z',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'shift-3',
              tourId: 'tour-1',
              originalDate: '2026-12-24',
              actualDate: '2026-12-22',
              hasYear: true,
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T12:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    await createWasteManagementTourDateShift({
      id: 'shift-3',
      tourId: 'tour-1',
      originalDate: '2026-12-24',
      actualDate: '2026-12-23',
      hasYear: true,
      reasonType: 'manual-adjustment',
      reasonKey: 'xmas-pull-forward',
      followUpMode: 'propagate-series',
    });
    await updateWasteManagementTourDateShift('shift-3', {
      tourId: 'tour-1',
      originalDate: '2026-12-24',
      actualDate: '2026-12-22',
      hasYear: true,
      reasonType: 'manual-adjustment',
      reasonKey: 'xmas-pull-forward',
      followUpMode: 'mark-follow-up-dates',
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/tour-date-shifts',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          id: 'shift-3',
          tourId: 'tour-1',
          originalDate: '2026-12-24',
          actualDate: '2026-12-23',
          hasYear: true,
          reasonType: 'manual-adjustment',
          reasonKey: 'xmas-pull-forward',
          followUpMode: 'propagate-series',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/tour-date-shifts/shift-3',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          tourId: 'tour-1',
          originalDate: '2026-12-24',
          actualDate: '2026-12-22',
          hasYear: true,
          reasonType: 'manual-adjustment',
          reasonKey: 'xmas-pull-forward',
          followUpMode: 'mark-follow-up-dates',
        }),
      })
    );
  });

  it('creates and updates global waste date shifts through the host facade', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'global-shift-3',
              originalDate: '2026-01-01',
              actualDate: '2026-01-02',
              hasYear: true,
              tourIds: ['tour-1'],
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T10:00:00.000Z',
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: 'global-shift-3',
              originalDate: '2026-01-01',
              actualDate: '2026-01-03',
              hasYear: true,
              tourIds: ['tour-1', 'tour-2'],
              createdAt: '2026-05-09T10:00:00.000Z',
              updatedAt: '2026-05-09T12:00:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    await createWasteManagementGlobalDateShift({
      id: 'global-shift-3',
      originalDate: '2026-01-01',
      actualDate: '2026-01-02',
      hasYear: true,
      reasonType: 'holiday',
      reasonKey: 'new-year',
      tourIds: ['tour-1'],
    });
    await updateWasteManagementGlobalDateShift('global-shift-3', {
      originalDate: '2026-01-01',
      actualDate: '2026-01-03',
      hasYear: true,
      reasonType: 'global-deviation',
      reasonKey: 'holiday-backlog',
      tourIds: ['tour-1', 'tour-2'],
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/global-date-shifts',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          id: 'global-shift-3',
          originalDate: '2026-01-01',
          actualDate: '2026-01-02',
          hasYear: true,
          reasonType: 'holiday',
          reasonKey: 'new-year',
          tourIds: ['tour-1'],
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/global-date-shifts/global-shift-3',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          originalDate: '2026-01-01',
          actualDate: '2026-01-03',
          hasYear: true,
          reasonType: 'global-deviation',
          reasonKey: 'holiday-backlog',
          tourIds: ['tour-1', 'tour-2'],
        }),
      })
    );
  });

  it('saves waste settings with the canonical json headers', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            instanceId: 'tenant-a',
            provider: 'supabase',
            projectUrl: 'https://tenant-a.supabase.co',
            schemaName: 'wm',
            enabled: true,
            disruptionLocationEnabled: true,
            disruptionAllLocationsEnabled: false,
            databaseUrlConfigured: true,
            serviceRoleKeyConfigured: true,
            visibleStatus: 'ok',
            customRecurrencePresets: [],
          },
          syncStatus: 'queued',
          syncJob: { id: 'job-waste-types-1' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const result = await updateWasteManagementSettings({
      provider: 'supabase',
      projectUrl: 'https://tenant-a.supabase.co',
      schemaName: 'wm',
      enabled: true,
      disruptionLocationEnabled: true,
      disruptionAllLocationsEnabled: false,
      databaseUrl: 'postgres://db',
      serviceRoleKey: 'srv-key',
      customRecurrencePresets: [],
      deletedPresetFallbacks: {},
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/settings',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          provider: 'supabase',
          projectUrl: 'https://tenant-a.supabase.co',
          schemaName: 'wm',
          enabled: true,
          disruptionLocationEnabled: true,
          disruptionAllLocationsEnabled: false,
          databaseUrl: 'postgres://db',
          serviceRoleKey: 'srv-key',
          customRecurrencePresets: [],
          deletedPresetFallbacks: {},
        }),
        headers: expect.any(Headers),
      })
    );
    const firstCall = fetchMock.mock.calls[0];
    expect(firstCall).toBeDefined();
    const [, init] = firstCall ?? [];
    const headers = init?.headers as Headers;
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(result).toMatchObject({
      data: {
        disruptionLocationEnabled: true,
        disruptionAllLocationsEnabled: false,
      },
      syncStatus: 'queued',
      syncJob: { id: 'job-waste-types-1' },
    });
  });

  it('starts the waste holiday sync through the host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            instanceId: 'tenant-a',
            provider: 'supabase',
            projectUrl: 'https://tenant-a.supabase.co',
            schemaName: 'wm',
            enabled: true,
            databaseUrlConfigured: true,
            serviceRoleKeyConfigured: true,
            visibleStatus: 'ok',
            holidayStateCode: 'NW',
            lastHolidaySyncStatus: 'success',
            customRecurrencePresets: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(startWasteManagementHolidaySync()).resolves.toMatchObject({
      holidayStateCode: 'NW',
      lastHolidaySyncStatus: 'success',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/settings/holiday-sync',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      })
    );
  });

  it('updates a waste holiday rule through the host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            id: 'holiday-rule-1',
            holidayDate: '2026-01-01',
            holidayName: 'Neujahr',
            year: 2026,
            stateCode: 'NW',
            sourceStatus: 'confirmed',
            configurationStatus: 'configured',
            conflictStatus: 'none',
            scope: 'holiday-only',
            strategy: 'advance',
            createdAt: '2026-05-10T10:00:00.000Z',
            updatedAt: '2026-05-10T10:30:00.000Z',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(
      updateWasteManagementHolidayRule('holiday-rule-1', {
        scope: 'holiday-only',
        strategy: 'advance',
      })
    ).resolves.toMatchObject({
      id: 'holiday-rule-1',
      configurationStatus: 'configured',
      scope: 'holiday-only',
      strategy: 'advance',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/holiday-rules/holiday-rule-1',
      expect.objectContaining({
        method: 'PUT',
        credentials: 'include',
      })
    );
  });

  it('deletes a waste holiday rule through the host facade', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { id: 'holiday-rule-1' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await expect(deleteWasteManagementHolidayRule('holiday-rule-1')).resolves.toMatchObject({
      id: 'holiday-rule-1',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/holiday-rules/holiday-rule-1',
      expect.objectContaining({
        method: 'DELETE',
        credentials: 'include',
      })
    );
  });

  it('starts initialize, migration, seed, sync, postal-code and reset jobs with idempotency keys', async () => {
    fetchMock
      .mockResolvedValueOnce(createJobResponse('waste-management.initialize-data-source'))
      .mockResolvedValueOnce(createJobResponse('waste-management.apply-migrations'))
      .mockResolvedValueOnce(createJobResponse('waste-management.seed-data'))
      .mockResolvedValueOnce(createJobResponse('waste-management.sync-waste-types'))
      .mockResolvedValueOnce(createJobResponse('waste-management.enrich-postal-codes'))
      .mockResolvedValueOnce(createJobResponse('waste-management.reset-data'));

    await startWasteManagementInitialize({ targetSchema: 'wm' });
    await startWasteManagementMigrations({ targetSchema: 'wm', requestedByVersion: '2026.05.0' });
    await startWasteManagementSeed();
    await startWasteManagementSyncWasteTypes();
    await startWasteManagementPostalCodeEnrichment();
    await startWasteManagementReset({ confirmationToken: 'RESET' });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/waste-management/tools/initialize',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ targetSchema: 'wm' }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/waste-management/tools/migrations',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ targetSchema: 'wm', requestedByVersion: '2026.05.0' }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/waste-management/tools/seed',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ seedKey: 'baseline' }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/api/v1/waste-management/tools/sync-waste-types',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({}),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      '/api/v1/waste-management/tools/postal-codes/enrich',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({}),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      6,
      '/api/v1/waste-management/tools/reset',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ confirmationToken: 'RESET' }),
      })
    );

    for (const [, init] of fetchMock.mock.calls) {
      const headers = init?.headers as Headers;
      expect(headers.get('Idempotency-Key')).toBe('idem-1');
    }
  });

  it('exposes a stable waste import catalog and starts import jobs with idempotency keys', async () => {
    fetchMock.mockResolvedValueOnce(createJobResponse('waste-management.import-data'));

    expect(getWasteManagementImportCatalog()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          profileId: 'waste-management.geografie-abholorte',
          sourceFormats: expect.arrayContaining([
            'text/csv',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          ]),
        }),
        expect.objectContaining({
          profileId: 'waste-management.touren',
          sourceFormats: expect.arrayContaining([
            'text/csv',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          ]),
        }),
        expect.objectContaining({
          profileId: 'waste-management.ausweichtermine',
          sourceFormats: expect.arrayContaining([
            'text/csv',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          ]),
        }),
      ])
    );

    await startWasteManagementImport({
      importProfileId: 'waste-management.geografie-abholorte',
      sourceFormat: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      blobRef: 'data:text/csv;base64,Y2F0YWxvZw==',
      dryRun: true,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/tools/imports',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          importProfileId: 'waste-management.geografie-abholorte',
          sourceFormat: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          blobRef: 'data:text/csv;base64,Y2F0YWxvZw==',
          dryRun: true,
        }),
      })
    );

    const firstCall = fetchMock.mock.calls[0];
    expect(firstCall).toBeDefined();
    const [, init] = firstCall ?? [];
    const headers = init?.headers as Headers;
    expect(headers.get('Idempotency-Key')).toBe('idem-1');
  });

  it('uploads import files before job creation and returns the opaque source reference', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            blobRef: 'plugin-operation-input:00000000-0000-4000-8000-000000000001',
            sizeBytes: 3,
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      )
    );
    const file = new File(['zip'], 'waste.zip', { type: 'application/zip' });

    await expect(uploadWasteManagementImportSource(file, 'application/zip')).resolves.toBe(
      'plugin-operation-input:00000000-0000-4000-8000-000000000001'
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/tools/imports/upload',
      expect.objectContaining({ method: 'POST', body: file })
    );
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    expect(headers.get('Content-Type')).toBe('application/zip');
  });

  it('starts a canonical waste export through the protected export endpoint', async () => {
    fetchMock.mockResolvedValueOnce(createJobResponse('waste-management.export-data'));

    await startWasteManagementExport({
      profileIds: ['waste-management.fraktionen'],
      targetFormat: 'application/json',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/waste-management/tools/exports',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          profileIds: ['waste-management.fraktionen'],
          targetFormat: 'application/json',
        }),
      })
    );
  });

  it('maps host errors into WasteManagementApiError', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: 'forbidden',
          message: 'Keine Berechtigung',
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(getWasteManagementSettings()).rejects.toEqual(
      expect.objectContaining<Partial<WasteManagementApiError>>({
        name: 'WasteManagementApiError',
        code: 'forbidden',
        message: 'Keine Berechtigung',
      })
    );
  });
});
