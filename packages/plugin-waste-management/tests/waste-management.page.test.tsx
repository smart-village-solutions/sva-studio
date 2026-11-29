import React from 'react';
import type { WasteTourRecord } from '@sva/waste-management-contracts';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  invalidateSessionAccessSnapshot,
  publishSessionAccessSnapshot,
  registerPluginTranslationResolver,
  resetSessionAccessSnapshot,
} from '@sva/plugin-sdk';

import { WasteManagementPage } from '../src/waste-management.page.js';

const navigateMock = vi.fn();
const searchMock = vi.fn((): Record<string, unknown> => ({
  tab: 'tools',
  q: 'Restmüll',
  page: 2,
  pageSize: 50,
  status: 'active',
  shiftContext: 'tour',
}));
const wastePermissions = [
  'waste-management.read',
  'waste-management.settings.manage',
  'waste-management.tours.manage',
  'waste-management.scheduling.manage',
  'waste-management.master-data.manage',
  'waste-management.import.execute',
  'waste-management.export.execute',
  'waste-management.seed.execute',
  'waste-management.reset.execute',
  'iam.monitoring.read',
] as const;
const editorAccess = {
  isResolved: true,
  subjectId: 'editor-1',
  instanceId: 'tenant-a',
  organizationId: 'org-1',
  assignedModules: ['waste-management'],
  permissionActions: wastePermissions,
  roles: [],
};

vi.mock('@tanstack/react-router', () => ({
  useBlocker: () => ({ status: 'idle' }),
  Link: ({
    children,
    params,
    to,
  }: {
    children: React.ReactNode;
    params?: { jobId?: string };
    to: string;
  }) => <a href={params?.jobId ? to.replace('$jobId', params.jobId) : to}>{children}</a>,
  useNavigate: () => navigateMock,
  useLocation: () => JSON.stringify(searchMock()),
  useSearch: () => searchMock(),
}));

const clickMenuItemContaining = (textFragment: string) => {
  const menuItem = screen
    .getAllByRole('menuitem')
    .find((candidate) => candidate.textContent?.includes(textFragment));
  expect(menuItem).toBeDefined();
  if (!menuItem) {
    throw new Error(`missing menu item containing ${textFragment}`);
  }
  fireEvent.click(menuItem);
};

const wasteManagementApiMocks = vi.hoisted(() => ({
  createWasteManagementLocationTourPickupDate: vi.fn(async () => ({ id: 'pickup-date-1' })),
  updateWasteManagementLocationTourPickupDate: vi.fn(async () => ({ id: 'pickup-date-1' })),
  deleteWasteManagementLocationTourPickupDate: vi.fn(async () => ({ id: 'pickup-date-1' })),
  createWasteManagementTourAssignment: vi.fn(async () => ({ id: 'assignment-1' })),
  updateWasteManagementTourAssignment: vi.fn(async () => ({ id: 'assignment-1' })),
  deleteWasteManagementTourAssignment: vi.fn(async () => ({ id: 'assignment-1' })),
  createWasteManagementCity: vi.fn(async () => ({
    id: 'city-3',
    name: 'Musterstadt West',
    regionId: 'region-1',
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T10:00:00.000Z',
  })),
  createWasteManagementCollectionLocation: vi.fn(async () => ({
    id: 'location-3',
    cityId: 'city-1',
    regionId: 'region-1',
    streetId: 'street-1',
    houseNumberId: 'house-1',
    active: true,
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T10:00:00.000Z',
  })),
  createWasteManagementLocationTourLinksBulk: vi.fn(async () => ({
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
  })),
  createWasteManagementFraction: vi.fn(async () => ({
    data: {
      id: 'fraction-3',
      name: 'Papier',
      color: '#123456',
      active: true,
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T10:00:00.000Z',
    },
    syncStatus: 'queued',
    syncJob: { id: 'job-sync-1', jobTypeId: 'waste-management.sync-waste-types', status: 'queued' },
  })),
  createWasteManagementHouseNumber: vi.fn(async () => ({
    id: 'house-3',
    number: '42a',
    streetId: 'street-1',
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T10:00:00.000Z',
  })),
  createWasteManagementRegion: vi.fn(async () => ({
    id: 'region-3',
    name: 'Region West',
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T10:00:00.000Z',
  })),
  createWasteManagementStreet: vi.fn(async () => ({
    id: 'street-3',
    name: 'Bahnhofstraße',
    cityId: 'city-1',
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T10:00:00.000Z',
  })),
  createWasteManagementTour: vi.fn(async () => ({
    id: 'tour-3',
    name: 'Papier Mitte',
    wasteFractionIds: ['fraction-2'],
    recurrence: 'biweekly',
    firstDate: '2026-05-19',
    status: 'published',
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T10:00:00.000Z',
  })),
  createWasteManagementTourDateShift: vi.fn(async () => ({
    id: 'shift-3',
    tourId: 'tour-1',
    originalDate: '2026-12-24',
    actualDate: '2026-12-23',
    hasYear: true,
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T10:00:00.000Z',
  })),
  createWasteManagementGlobalDateShift: vi.fn(async () => ({
    id: 'global-shift-3',
    originalDate: '2026-01-01',
    actualDate: '2026-01-02',
    hasYear: true,
    tourIds: ['tour-1'],
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T10:00:00.000Z',
  })),
  createWasteManagementLocationTourLink: vi.fn(async () => ({
    id: 'link-3',
    locationId: 'location-1',
    tourId: 'tour-1',
    startDate: '2026-05-01',
    endDate: '2026-12-31',
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T10:00:00.000Z',
  })),
  getWasteManagementMasterDataOverview: vi.fn(async () => ({
    fractions: [],
    regions: [],
    cities: [],
    streets: [],
    houseNumbers: [],
    collectionLocations: [],
    locationTourLinks: [],
  })),
  getWasteCollectionLocationPage: vi.fn(async () => ({
    items: [],
    page: 1,
    pageSize: 25,
    total: 0,
    pageCount: 0,
  })),
  getWasteCollectionLocationIds: vi.fn(async () => [] as readonly string[]),
  getWasteManagementHistoryOverview: vi.fn(async () => ({
    audit: { items: [], total: 0 },
    technical: { items: [], total: 0 },
  })),
  getLatestWasteManagementJob: vi.fn(async () => null),
  getWasteManagementJobDetail: vi.fn(async () => ({
    id: 'job-sync-1',
    instanceId: 'tenant-a',
    pluginId: 'waste-management',
    jobTypeId: 'waste-management.sync-waste-types',
    queueName: 'plugin-operations',
    status: 'succeeded',
    inputPayload: { operation: 'sync-waste-types' },
    attempts: 1,
    maxAttempts: 5,
    idempotencyKey: 'idem-sync-1',
    scheduledAt: '2026-05-10T10:00:00.000Z',
    createdAt: '2026-05-10T10:00:00.000Z',
    updatedAt: '2026-05-10T10:00:05.000Z',
    finishedAt: '2026-05-10T10:00:05.000Z',
    history: [],
  })),
  getWasteManagementImportCatalog: vi.fn(() => [
    {
      profileId: 'waste-management.geografie-abholorte',
      displayName: 'Geografie und Abholpunkte',
      description: 'Importiert Regionen und Abholpunkte.',
      sourceFormats: [
        'text/csv',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ],
      requiredColumns: [
        { key: 'region_id', required: true },
        { key: 'city_id', required: true },
      ],
      optionalColumns: [{ key: 'street_id', required: false }],
      validationRules: ['required columns must exist'],
      mappingTemplates: [
        {
          templateId: 'waste-management.geografie-abholorte.canonical-csv-v1',
          displayName: 'Canonical CSV v1',
          description: 'Standardvorlage',
          sourceFormat: 'text/csv',
        },
        {
          templateId: 'waste-management.geografie-abholorte.canonical-xlsx-v1',
          displayName: 'Canonical XLSX v1',
          description: 'Excel-Vorlage',
          sourceFormat: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      ],
    },
  ]),
  getWasteManagementSchedulingOverview: vi.fn(async () => ({
    globalDateShifts: [],
    tourDateShifts: [],
  })),
  getWasteManagementToursOverview: vi.fn(async () => ({
    tours: [],
  })),
  getWasteManagementSettings: vi.fn(async () => null),
  getWasteMainserverSyncStatus: vi.fn(async () => ({
    sourceState: 'clean' as const,
    expectedYearWindow: [2026, 2027] as const,
  })),
  updateWasteManagementSettings: vi.fn(async () => null),
  startWasteManagementMigrations: vi.fn(async () => ({
    id: 'job-1',
    jobTypeId: 'waste-management.apply-migrations',
    status: 'pending',
  })),
  startWasteManagementInitialize: vi.fn(async () => ({
    id: 'job-0',
    jobTypeId: 'waste-management.initialize-data-source',
    status: 'pending',
  })),
  startWasteManagementImport: vi.fn(async () => ({
    id: 'job-import-1',
    jobTypeId: 'waste-management.import-data',
    status: 'pending',
  })),
  uploadWasteManagementImportSource: vi.fn(
    async () => 'plugin-operation-input:00000000-0000-4000-8000-000000000001'
  ),
  startWasteManagementSeed: vi.fn(async () => ({
    id: 'job-2',
    jobTypeId: 'waste-management.seed-data',
    status: 'pending',
  })),
  startWasteManagementMainserverSync: vi.fn(async () => ({
    id: 'job-mainserver-sync-1',
    jobTypeId: 'waste-management.sync-mainserver',
    status: 'pending',
  })),
  startWasteManagementSyncWasteTypes: vi.fn(async () => ({
    id: 'job-sync-1',
    jobTypeId: 'waste-management.sync-waste-types',
    status: 'pending',
  })),
  startWasteManagementReset: vi.fn(async () => ({
    id: 'job-3',
    jobTypeId: 'waste-management.reset-data',
    status: 'pending',
  })),
  updateWasteManagementFraction: vi.fn(async () => ({
    data: {
      id: 'fraction-1',
      name: 'Restmüll Plus',
      color: '#111111',
      active: true,
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T12:00:00.000Z',
    },
    syncStatus: 'queued',
    syncJob: { id: 'job-sync-1', jobTypeId: 'waste-management.sync-waste-types', status: 'queued' },
  })),
  updateWasteManagementCity: vi.fn(async () => ({
    id: 'city-1',
    name: 'Musterstadt Nord',
    regionId: 'region-1',
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T12:00:00.000Z',
  })),
  updateWasteManagementCollectionLocation: vi.fn(async () => ({
    id: 'location-1',
    cityId: 'city-1',
    regionId: 'region-1',
    streetId: 'street-1',
    houseNumberId: 'house-2',
    active: true,
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T12:00:00.000Z',
  })),
  updateWasteManagementRegion: vi.fn(async () => ({
    id: 'region-1',
    name: 'Region Mitte Plus',
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T12:00:00.000Z',
  })),
  updateWasteManagementHouseNumber: vi.fn(async () => ({
    id: 'house-1',
    number: '14',
    streetId: 'street-1',
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T12:00:00.000Z',
  })),
  updateWasteManagementStreet: vi.fn(async () => ({
    id: 'street-1',
    name: 'Hauptstraße Nord',
    cityId: 'city-1',
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T12:00:00.000Z',
  })),
  updateWasteManagementTour: vi.fn(async () => ({
    id: 'tour-1',
    name: 'Restmüll Nord Plus',
    wasteFractionIds: ['fraction-1'],
    recurrence: 'weekly',
    firstDate: '2026-05-12',
    status: 'published',
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T12:00:00.000Z',
  })),
  updateWasteManagementTourDateShift: vi.fn(async () => ({
    id: 'shift-1',
    tourId: 'tour-1',
    originalDate: '2026-12-24',
    actualDate: '2026-12-22',
    hasYear: true,
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T12:00:00.000Z',
  })),
  updateWasteManagementGlobalDateShift: vi.fn(async () => ({
    id: 'global-shift-1',
    originalDate: '2026-01-01',
    actualDate: '2026-01-03',
    hasYear: true,
    tourIds: ['tour-1', 'tour-2'],
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T12:00:00.000Z',
  })),
  updateWasteManagementLocationTourLink: vi.fn(async () => ({
    id: 'link-1',
    locationId: 'location-1',
    tourId: 'tour-1',
    startDate: '2026-05-01',
    endDate: '2026-12-31',
    createdAt: '2026-05-09T10:00:00.000Z',
    updatedAt: '2026-05-09T12:00:00.000Z',
  })),
}));

vi.mock('../src/waste-management.api.js', () => wasteManagementApiMocks);

describe('WasteManagementPage', () => {
  afterEach(() => {
    cleanup();
    resetSessionAccessSnapshot();
  });

  beforeEach(() => {
    publishSessionAccessSnapshot(editorAccess);
    navigateMock.mockReset();
    searchMock.mockReset();
    searchMock.mockImplementation(() => ({
      tab: 'tools',
      q: 'Restmüll',
      page: 2,
      pageSize: 50,
      status: 'active',
      shiftContext: 'tour',
    }));
    wasteManagementApiMocks.getWasteManagementMasterDataOverview.mockReset();
    wasteManagementApiMocks.getWasteManagementMasterDataOverview.mockImplementation(async () => ({
      fractions: [],
      regions: [],
      cities: [],
      streets: [],
      houseNumbers: [],
      collectionLocations: [],
      locationTourLinks: [],
    }));
    wasteManagementApiMocks.getWasteCollectionLocationPage.mockReset();
    wasteManagementApiMocks.getWasteCollectionLocationPage.mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 25,
      total: 0,
      pageCount: 0,
    });
    wasteManagementApiMocks.getWasteCollectionLocationIds.mockReset();
    wasteManagementApiMocks.getWasteCollectionLocationIds.mockResolvedValue([]);
    wasteManagementApiMocks.getWasteManagementHistoryOverview.mockReset();
    wasteManagementApiMocks.getWasteManagementHistoryOverview.mockImplementation(async () => ({
      audit: { items: [], total: 0 },
      technical: { items: [], total: 0 },
    }));
    wasteManagementApiMocks.getLatestWasteManagementJob.mockReset();
    wasteManagementApiMocks.getLatestWasteManagementJob.mockResolvedValue(null);
    wasteManagementApiMocks.getWasteManagementJobDetail.mockReset();
    wasteManagementApiMocks.getWasteManagementJobDetail.mockImplementation(async () => ({
      id: 'job-sync-1',
      instanceId: 'tenant-a',
      pluginId: 'waste-management',
      jobTypeId: 'waste-management.sync-waste-types',
      queueName: 'plugin-operations',
      status: 'succeeded',
      inputPayload: { operation: 'sync-waste-types' },
      attempts: 1,
      maxAttempts: 5,
      idempotencyKey: 'idem-sync-1',
      scheduledAt: '2026-05-10T10:00:00.000Z',
      createdAt: '2026-05-10T10:00:00.000Z',
      updatedAt: '2026-05-10T10:00:05.000Z',
      finishedAt: '2026-05-10T10:00:05.000Z',
      history: [],
    }));
    wasteManagementApiMocks.getWasteManagementImportCatalog.mockReset();
    wasteManagementApiMocks.getWasteManagementImportCatalog.mockImplementation(() => [
      {
        profileId: 'waste-management.geografie-abholorte',
        displayName: 'Geografie und Abholpunkte',
        description: 'Importiert Regionen und Abholpunkte.',
        sourceFormats: [
          'text/csv',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ],
        requiredColumns: [
          { key: 'region_id', required: true },
          { key: 'city_id', required: true },
        ],
        optionalColumns: [{ key: 'street_id', required: false }],
        validationRules: ['required columns must exist'],
        mappingTemplates: [
          {
            templateId: 'waste-management.geografie-abholorte.canonical-csv-v1',
            displayName: 'Canonical CSV v1',
            description: 'Standardvorlage',
            sourceFormat: 'text/csv',
          },
          {
            templateId: 'waste-management.geografie-abholorte.canonical-xlsx-v1',
            displayName: 'Canonical XLSX v1',
            description: 'Excel-Vorlage',
            sourceFormat: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
        ],
      },
    ]);
    wasteManagementApiMocks.getWasteManagementSettings.mockReset();
    wasteManagementApiMocks.getWasteManagementSettings.mockImplementation(async () => null);
    wasteManagementApiMocks.getWasteMainserverSyncStatus.mockReset();
    wasteManagementApiMocks.getWasteMainserverSyncStatus.mockImplementation(async () => ({
      sourceState: 'clean',
      expectedYearWindow: [2026, 2027],
    }));
    wasteManagementApiMocks.getWasteManagementToursOverview.mockReset();
    wasteManagementApiMocks.getWasteManagementToursOverview.mockImplementation(async () => ({
      tours: [],
    }));
    wasteManagementApiMocks.getWasteManagementSchedulingOverview.mockReset();
    wasteManagementApiMocks.getWasteManagementSchedulingOverview.mockImplementation(async () => ({
      globalDateShifts: [],
      tourDateShifts: [],
    }));
    wasteManagementApiMocks.updateWasteManagementSettings.mockReset();
    wasteManagementApiMocks.updateWasteManagementSettings.mockImplementation(async () => null);
    wasteManagementApiMocks.createWasteManagementFraction.mockReset();
    wasteManagementApiMocks.createWasteManagementFraction.mockImplementation(async () => ({
      data: {
        id: 'fraction-3',
        name: 'Papier',
        color: '#123456',
        active: true,
        createdAt: '2026-05-09T10:00:00.000Z',
        updatedAt: '2026-05-09T10:00:00.000Z',
      },
      syncStatus: 'queued',
      syncJob: {
        id: 'job-sync-1',
        jobTypeId: 'waste-management.sync-waste-types',
        status: 'queued',
      },
    }));
    wasteManagementApiMocks.createWasteManagementCity.mockReset();
    wasteManagementApiMocks.createWasteManagementCity.mockImplementation(async () => ({
      id: 'city-3',
      name: 'Musterstadt West',
      regionId: 'region-1',
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T10:00:00.000Z',
    }));
    wasteManagementApiMocks.createWasteManagementCollectionLocation.mockReset();
    wasteManagementApiMocks.createWasteManagementCollectionLocation.mockImplementation(
      async () => ({
        id: 'location-3',
        cityId: 'city-1',
        regionId: 'region-1',
        streetId: 'street-1',
        houseNumberId: 'house-1',
        active: true,
        createdAt: '2026-05-09T10:00:00.000Z',
        updatedAt: '2026-05-09T10:00:00.000Z',
      })
    );
    wasteManagementApiMocks.createWasteManagementLocationTourLinksBulk.mockReset();
    wasteManagementApiMocks.createWasteManagementLocationTourLinksBulk.mockImplementation(
      async () => ({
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
      })
    );
    wasteManagementApiMocks.createWasteManagementHouseNumber.mockReset();
    wasteManagementApiMocks.createWasteManagementHouseNumber.mockImplementation(async () => ({
      id: 'house-3',
      number: '42a',
      streetId: 'street-1',
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T10:00:00.000Z',
    }));
    wasteManagementApiMocks.createWasteManagementRegion.mockReset();
    wasteManagementApiMocks.createWasteManagementRegion.mockImplementation(async () => ({
      id: 'region-3',
      name: 'Region West',
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T10:00:00.000Z',
    }));
    wasteManagementApiMocks.createWasteManagementStreet.mockReset();
    wasteManagementApiMocks.createWasteManagementStreet.mockImplementation(async () => ({
      id: 'street-3',
      name: 'Bahnhofstraße',
      cityId: 'city-1',
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T10:00:00.000Z',
    }));
    wasteManagementApiMocks.createWasteManagementTour.mockReset();
    wasteManagementApiMocks.createWasteManagementTour.mockImplementation(async () => ({
      id: 'tour-3',
      name: 'Papier Mitte',
      wasteFractionIds: ['fraction-2'],
      recurrence: 'biweekly',
      firstDate: '2026-05-19',
      status: 'draft',
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T10:00:00.000Z',
    }));
    wasteManagementApiMocks.createWasteManagementTourDateShift.mockReset();
    wasteManagementApiMocks.createWasteManagementTourDateShift.mockImplementation(async () => ({
      id: 'shift-3',
      tourId: 'tour-1',
      originalDate: '2026-12-24',
      actualDate: '2026-12-23',
      hasYear: true,
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T10:00:00.000Z',
    }));
    wasteManagementApiMocks.createWasteManagementGlobalDateShift.mockReset();
    wasteManagementApiMocks.createWasteManagementGlobalDateShift.mockImplementation(async () => ({
      id: 'global-shift-3',
      originalDate: '2026-01-01',
      actualDate: '2026-01-02',
      hasYear: true,
      tourIds: ['tour-1'],
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T10:00:00.000Z',
    }));
    wasteManagementApiMocks.createWasteManagementLocationTourLink.mockReset();
    wasteManagementApiMocks.createWasteManagementLocationTourLink.mockImplementation(async () => ({
      id: 'link-3',
      locationId: 'location-1',
      tourId: 'tour-1',
      startDate: '2026-05-01',
      endDate: '2026-12-31',
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T10:00:00.000Z',
    }));
    wasteManagementApiMocks.startWasteManagementMigrations.mockReset();
    wasteManagementApiMocks.startWasteManagementMigrations.mockImplementation(async () => ({
      id: 'job-1',
      jobTypeId: 'waste-management.apply-migrations',
      status: 'pending',
    }));
    wasteManagementApiMocks.startWasteManagementInitialize.mockReset();
    wasteManagementApiMocks.startWasteManagementInitialize.mockImplementation(async () => ({
      id: 'job-0',
      jobTypeId: 'waste-management.initialize-data-source',
      status: 'pending',
    }));
    wasteManagementApiMocks.startWasteManagementImport.mockReset();
    wasteManagementApiMocks.startWasteManagementImport.mockImplementation(async () => ({
      id: 'job-import-1',
      jobTypeId: 'waste-management.import-data',
      status: 'pending',
    }));
    wasteManagementApiMocks.uploadWasteManagementImportSource.mockReset();
    wasteManagementApiMocks.uploadWasteManagementImportSource.mockResolvedValue(
      'plugin-operation-input:00000000-0000-4000-8000-000000000001'
    );
    wasteManagementApiMocks.startWasteManagementSeed.mockReset();
    wasteManagementApiMocks.startWasteManagementSeed.mockImplementation(async () => ({
      id: 'job-2',
      jobTypeId: 'waste-management.seed-data',
      status: 'pending',
    }));
    wasteManagementApiMocks.startWasteManagementReset.mockReset();
    wasteManagementApiMocks.startWasteManagementReset.mockImplementation(async () => ({
      id: 'job-3',
      jobTypeId: 'waste-management.reset-data',
      status: 'pending',
    }));
    wasteManagementApiMocks.updateWasteManagementFraction.mockReset();
    wasteManagementApiMocks.updateWasteManagementFraction.mockImplementation(async () => ({
      data: {
        id: 'fraction-1',
        name: 'Restmüll Plus',
        color: '#111111',
        active: true,
        createdAt: '2026-05-09T10:00:00.000Z',
        updatedAt: '2026-05-09T12:00:00.000Z',
      },
      syncStatus: 'queued',
      syncJob: {
        id: 'job-sync-1',
        jobTypeId: 'waste-management.sync-waste-types',
        status: 'queued',
      },
    }));
    wasteManagementApiMocks.updateWasteManagementCity.mockReset();
    wasteManagementApiMocks.updateWasteManagementCity.mockImplementation(async () => ({
      id: 'city-1',
      name: 'Musterstadt Nord',
      regionId: 'region-1',
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T12:00:00.000Z',
    }));
    wasteManagementApiMocks.updateWasteManagementCollectionLocation.mockReset();
    wasteManagementApiMocks.updateWasteManagementCollectionLocation.mockImplementation(
      async () => ({
        id: 'location-1',
        cityId: 'city-1',
        regionId: 'region-1',
        streetId: 'street-1',
        houseNumberId: 'house-2',
        active: true,
        createdAt: '2026-05-09T10:00:00.000Z',
        updatedAt: '2026-05-09T12:00:00.000Z',
      })
    );
    wasteManagementApiMocks.updateWasteManagementRegion.mockReset();
    wasteManagementApiMocks.updateWasteManagementRegion.mockImplementation(async () => ({
      id: 'region-1',
      name: 'Region Mitte Plus',
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T12:00:00.000Z',
    }));
    wasteManagementApiMocks.updateWasteManagementHouseNumber.mockReset();
    wasteManagementApiMocks.updateWasteManagementHouseNumber.mockImplementation(async () => ({
      id: 'house-1',
      number: '14',
      streetId: 'street-1',
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T12:00:00.000Z',
    }));
    wasteManagementApiMocks.updateWasteManagementLocationTourLink.mockReset();
    wasteManagementApiMocks.updateWasteManagementLocationTourLink.mockImplementation(async () => ({
      id: 'link-1',
      locationId: 'location-1',
      tourId: 'tour-1',
      startDate: '2026-05-01',
      endDate: '2026-12-31',
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T12:00:00.000Z',
    }));
    wasteManagementApiMocks.updateWasteManagementStreet.mockReset();
    wasteManagementApiMocks.updateWasteManagementStreet.mockImplementation(async () => ({
      id: 'street-1',
      name: 'Hauptstraße Nord',
      cityId: 'city-1',
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T12:00:00.000Z',
    }));
    wasteManagementApiMocks.updateWasteManagementTour.mockReset();
    wasteManagementApiMocks.updateWasteManagementTour.mockImplementation(async () => ({
      id: 'tour-1',
      name: 'Restmüll Nord Plus',
      wasteFractionIds: ['fraction-1'],
      recurrence: 'weekly',
      firstDate: '2026-05-12',
      status: 'published',
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T12:00:00.000Z',
    }));
    wasteManagementApiMocks.updateWasteManagementTourDateShift.mockReset();
    wasteManagementApiMocks.updateWasteManagementTourDateShift.mockImplementation(async () => ({
      id: 'shift-1',
      tourId: 'tour-1',
      originalDate: '2026-12-24',
      actualDate: '2026-12-22',
      hasYear: true,
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T12:00:00.000Z',
    }));
    wasteManagementApiMocks.updateWasteManagementGlobalDateShift.mockReset();
    wasteManagementApiMocks.updateWasteManagementGlobalDateShift.mockImplementation(async () => ({
      id: 'global-shift-1',
      originalDate: '2026-01-01',
      actualDate: '2026-01-03',
      hasYear: true,
      tourIds: ['tour-1', 'tour-2'],
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T12:00:00.000Z',
    }));
    registerPluginTranslationResolver((key, variables) => {
      if (variables && typeof variables === 'object') {
        return Object.entries(variables as Record<string, string | number>).reduce(
          (message, [name, value]) => message.replace(`{{${name}}}`, String(value)),
          key
        );
      }
      return key;
    });
  });

  it('renders the plugin shell from normalized search params without a redundant settings shortcut', async () => {
    wasteManagementApiMocks.startWasteManagementSeed.mockResolvedValueOnce({
      id: 'job-2',
      jobTypeId: 'waste-management.seed-data',
      status: 'queued',
    });
    wasteManagementApiMocks.getWasteManagementSettings.mockResolvedValueOnce({
      instanceId: 'tenant-a',
      provider: 'supabase',
      projectUrl: 'https://tenant-a.supabase.co',
      schemaName: 'wm',
      enabled: true,
      calendarWebUrl: 'https://bb-prignitz.abfallkalender.smart-village.app/',
      databaseUrlConfigured: true,
      serviceRoleKeyConfigured: true,
      visibleStatus: 'ok',
      customRecurrencePresets: [],
    });

    render(<WasteManagementPage />);

    expect(screen.getByText('wasteManagement.page.title')).toBeTruthy();
    const webVersionLink = await screen.findByRole('link', {
      name: 'wasteManagement.page.webVersionLinkLabel',
    });
    expect(webVersionLink.getAttribute('href')).toBe(
      'https://bb-prignitz.abfallkalender.smart-village.app/'
    );
    expect(screen.queryByDisplayValue('Restmüll')).toBeNull();
    expect(
      screen.queryByRole('textbox', { name: 'wasteManagement.filters.searchLabel' })
    ).toBeNull();
    expect(screen.queryByLabelText('wasteManagement.filters.statusLabel')).toBeNull();
    expect(screen.queryByLabelText('wasteManagement.filters.shiftContextLabel')).toBeNull();
    expect(screen.queryByText(/wasteManagement\.meta\.search:/)).toBeNull();
    const expectedTabs = [
      'wasteManagement.tabs.fractions.title',
      'wasteManagement.tabs.tours.title',
      'wasteManagement.tabs.locations.title',
      'wasteManagement.tabs.scheduling.title',
      'wasteManagement.tabs.output.title',
      'wasteManagement.tabs.tools.title',
      'wasteManagement.tabs.settings.title',
    ];
    for (const tabLabel of expectedTabs) {
      const tab = screen.getByRole('tab', { name: tabLabel });
      expect(tab.querySelector('svg')).toBeTruthy();
      expect(tab.querySelector('svg')?.getAttribute('stroke-width')).toBe('2');
    }
    expect(screen.getAllByText('wasteManagement.tools.meta.advancedTitle').length).toBeGreaterThan(
      0
    );
    expect(
      screen.queryByRole('button', { name: 'wasteManagement.actions.openSettings' })
    ).toBeNull();

    fireEvent.click(
      screen.getByText('wasteManagement.tools.meta.advancedTitle', { selector: 'summary' })
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'wasteManagement.tools.actions.startSeed' })
    );

    await waitFor(() => {
      expect(wasteManagementApiMocks.startWasteManagementSeed).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('wasteManagement.tools.messages.jobStarted')).toBeTruthy();
    expect(await screen.findByText('wasteManagement.tools.meta.lastJobTitle')).toBeTruthy();
    expect(
      await screen.findByText('wasteManagement.tools.progress.jobStatuses.succeeded')
    ).toBeTruthy();
  });

  it('keeps the route and blocks waste forms while permissions cannot be loaded', () => {
    publishSessionAccessSnapshot({ ...editorAccess, isResolved: false, hasError: true });

    render(<WasteManagementPage />);

    expect(screen.getByText('wasteManagement.page.accessUnavailable')).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('preserves the workspace height, sync status and tab focus after an access check', async () => {
    const measure = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 0, 800, 1600));
    const { container } = render(<WasteManagementPage />);
    await screen.findByText('wasteManagement.page.syncStatus.cleanTitle');
    measure.mockRestore();
    const page = container.firstElementChild as HTMLElement;
    const activeTab = screen.getByRole('tab', { selected: true });
    activeTab.focus();

    act(() => invalidateSessionAccessSnapshot());
    expect(activeTab.isConnected).toBe(true);
    expect(activeTab.closest('[hidden]')).toBeTruthy();
    expect(screen.queryByText('wasteManagement.page.syncStatus.cleanTitle')).toBeNull();
    expect(page.style.minHeight).toBe('1600px');
    activeTab.blur();

    wasteManagementApiMocks.getWasteMainserverSyncStatus.mockReturnValueOnce(
      new Promise(() => {
        // Keep the refresh pending while the cached status is displayed.
      })
    );
    act(() => publishSessionAccessSnapshot(editorAccess));
    expect(screen.getByRole('tab', { selected: true })).toBe(activeTab);
    expect(screen.getByText('wasteManagement.page.syncStatus.cleanTitle')).toBeTruthy();
    expect(wasteManagementApiMocks.getWasteMainserverSyncStatus).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(activeTab);
    expect(page.style.minHeight).toBe('');
  });

  it('does not load settings for the page header when the user cannot access settings', async () => {
    publishSessionAccessSnapshot({
      ...editorAccess,
      permissionActions: ['waste-management.read', 'waste-management.import.execute'],
    });

    render(<WasteManagementPage />);

    expect(screen.getByText('wasteManagement.page.title')).toBeTruthy();
    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementSettings).not.toHaveBeenCalled();
    });
    expect(
      screen.queryByRole('link', {
        name: 'wasteManagement.page.webVersionLinkLabel',
      })
    ).toBeNull();
  });

  it('starts the import job through the waste tools facade with an explicit xlsx source format', async () => {
    class MockFileReader {
      public result: string | null = null;
      public error: DOMException | null = null;
      public onload: null | (() => void) = null;
      public onerror: null | (() => void) = null;

      readAsDataURL(file: Blob) {
        this.result = `data:${file.type};base64,ZmFrZQ==`;
        this.onload?.();
      }
    }

    vi.stubGlobal('FileReader', MockFileReader as unknown as typeof FileReader);
    render(<WasteManagementPage />);

    fireEvent.click(
      screen.getByRole('button', { name: 'wasteManagement.tools.imports.wizard.actions.continue' })
    );

    const sourceFormatSelect = await screen.findByLabelText(
      'wasteManagement.tools.imports.sourceFormatLabel'
    );
    fireEvent.change(sourceFormatSelect, {
      target: { value: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    });
    const blobRefInput = document.querySelector('input[type="file"]');
    if (!(blobRefInput instanceof HTMLInputElement)) {
      throw new Error('Expected import blobRef input to be rendered');
    }
    fireEvent.change(blobRefInput, {
      target: {
        files: [
          new File(['catalog'], 'catalog.xlsx', {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }),
        ],
      },
    });
    const continueToConfirmationButton = await screen.findByRole('button', {
      name: 'wasteManagement.tools.imports.wizard.actions.continueToConfirmation',
    });
    fireEvent.click(continueToConfirmationButton);
    const startImportButton = screen.getByRole('button', {
      name: 'wasteManagement.tools.actions.startImport',
    });
    fireEvent.click(startImportButton);

    await waitFor(() => {
      expect(wasteManagementApiMocks.startWasteManagementImport).toHaveBeenCalledWith({
        importProfileId: 'waste-management.geografie-abholorte',
        sourceFormat: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        blobRef: 'plugin-operation-input:00000000-0000-4000-8000-000000000001',
        dryRun: false,
        delimiterOverride: undefined,
      });
    });

    vi.unstubAllGlobals();
  });

  it('starts the initialize job through the waste tools facade', async () => {
    render(<WasteManagementPage />);

    fireEvent.click(
      screen.getByText('wasteManagement.tools.meta.advancedTitle', { selector: 'summary' })
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'wasteManagement.audit.dataSourceInitialized' })
    );

    await waitFor(() => {
      expect(wasteManagementApiMocks.startWasteManagementInitialize).toHaveBeenCalledWith({
        targetSchema: 'public',
      });
    });
  });

  it('confirms and starts the reset job through the high-risk tools dialog', async () => {
    render(<WasteManagementPage />);

    fireEvent.click(
      screen.getByText('wasteManagement.tools.meta.advancedTitle', { selector: 'summary' })
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'wasteManagement.tools.actions.startReset' })
    );
    fireEvent.change(screen.getByLabelText('wasteManagement.tools.reset.tokenLabel'), {
      target: { value: 'RESET' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'wasteManagement.tools.reset.confirmAction' })
    );

    await waitFor(() => {
      expect(wasteManagementApiMocks.startWasteManagementReset).toHaveBeenCalledWith({
        confirmationToken: 'RESET',
      });
    });
  });

  it('discards a pending reset confirmation when only reset access is revoked', () => {
    render(<WasteManagementPage />);
    fireEvent.click(
      screen.getByText('wasteManagement.tools.meta.advancedTitle', { selector: 'summary' })
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'wasteManagement.tools.actions.startReset' })
    );
    fireEvent.change(screen.getByLabelText('wasteManagement.tools.reset.tokenLabel'), {
      target: { value: 'RESET' },
    });

    act(() => invalidateSessionAccessSnapshot());
    act(() =>
      publishSessionAccessSnapshot({
        ...editorAccess,
        permissionActions: wastePermissions.filter(
          (action) => action !== 'waste-management.reset.execute'
        ),
      })
    );

    expect(screen.getByRole('tab', { selected: true }).textContent).toContain('tools');
    expect(
      screen.queryByRole('button', { name: 'wasteManagement.tools.reset.confirmAction' })
    ).toBeNull();
    expect(wasteManagementApiMocks.startWasteManagementReset).not.toHaveBeenCalled();
  });

  it('loads and renders the technical waste history in Datentools', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'tools',
      q: '',
      page: 1,
      pageSize: 10,
      status: 'all',
      shiftContext: 'all',
    }));
    wasteManagementApiMocks.getWasteManagementHistoryOverview.mockImplementation(async () => ({
      audit: {
        total: 1,
        items: [
          {
            id: 'log-1',
            actionId: 'waste-management.fraction.created',
            actionNamespace: 'waste-management',
            actionOwner: 'waste-management',
            outcome: 'success',
            occurredAt: '2026-05-09T12:00:00.000Z',
            resourceType: 'waste_fraction',
            resourceId: 'fraction-1',
            requestId: 'req-1',
          },
        ],
      },
      technical: {
        total: 1,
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
      },
    }));

    render(<WasteManagementPage />);

    expect((await screen.findAllByText('migration.succeeded')).length).toBeGreaterThan(0);
    expect(wasteManagementApiMocks.getWasteManagementHistoryOverview).toHaveBeenCalledWith({
      page: 1,
      pageSize: 8,
    });
    expect(screen.getAllByText('wasteManagement.overview.outcome.success').length).toBeGreaterThan(
      0
    );
  });

  it('loads and saves settings through the host api client', async () => {
    let savedSchemaName = 'wm';
    searchMock.mockImplementation(() => ({
      tab: 'settings',
      q: '',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'all',
    }));
    wasteManagementApiMocks.getWasteManagementSettings.mockImplementation(async () => ({
      instanceId: 'tenant-a',
      provider: 'supabase',
      projectUrl: 'https://tenant-a.supabase.co',
      schemaName: savedSchemaName,
      enabled: true,
      selectedInterfaceId: 'supabase-1',
      selectedInterfaceName: 'Supabase A',
      selectedInterfaceTypeKey: 'supabase',
      availableInterfaces: [
        {
          id: 'supabase-1',
          name: 'Supabase A',
          typeKey: 'supabase',
          enabled: true,
          visibleStatus: 'ok',
          isSelected: true,
        },
      ],
      calendarWebUrl: 'https://bb-prignitz.abfallkalender.smart-village.app/',
      databaseUrlConfigured: true,
      serviceRoleKeyConfigured: true,
      visibleStatus: 'ok',
    }));
    wasteManagementApiMocks.updateWasteManagementSettings.mockImplementation(async () => ({
      instanceId: 'tenant-a',
      provider: 'supabase',
      projectUrl: 'https://tenant-a.supabase.co',
      schemaName: 'wm',
      enabled: true,
      selectedInterfaceId: 'supabase-1',
      selectedInterfaceName: 'Supabase A',
      selectedInterfaceTypeKey: 'supabase',
      availableInterfaces: [
        {
          id: 'supabase-1',
          name: 'Supabase A',
          typeKey: 'supabase',
          enabled: true,
          visibleStatus: 'ok',
          isSelected: true,
        },
      ],
      calendarWebUrl: 'https://abfall.example.de',
      databaseUrlConfigured: true,
      serviceRoleKeyConfigured: true,
      visibleStatus: 'ok',
    }));

    render(<WasteManagementPage />);

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementSettings).toHaveBeenCalledTimes(2);
    });

    const calendarWebUrlInput = await screen.findByLabelText(
      'wasteManagement.settings.fields.calendarWebUrl'
    );

    await waitFor(() => {
      expect((calendarWebUrlInput as HTMLInputElement).value).toBe(
        'https://bb-prignitz.abfallkalender.smart-village.app/'
      );
    });

    fireEvent.change(calendarWebUrlInput, {
      target: { value: 'https://abfall.example.de' },
    });

    savedSchemaName = 'wm_updated';
    act(() => invalidateSessionAccessSnapshot());
    await act(async () => publishSessionAccessSnapshot(editorAccess));
    expect(
      screen.getByLabelText<HTMLInputElement>('wasteManagement.settings.fields.calendarWebUrl')
        .value
    ).toBe('https://abfall.example.de');

    fireEvent.click(screen.getByRole('button', { name: 'wasteManagement.settings.actions.save' }));

    await waitFor(() => {
      expect(wasteManagementApiMocks.updateWasteManagementSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          selectedInterfaceId: 'supabase-1',
          calendarWebUrl: 'https://abfall.example.de',
          schemaName: 'wm_updated',
        })
      );
    });
  });

  it('keeps the settings page stable when opening the custom recurrence dialog', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'settings',
      q: '',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'all',
    }));
    wasteManagementApiMocks.getWasteManagementSettings.mockImplementation(async () => ({
      instanceId: 'tenant-a',
      provider: 'supabase',
      projectUrl: 'https://tenant-a.supabase.co',
      schemaName: 'wm',
      enabled: true,
      selectedInterfaceId: 'supabase-1',
      selectedInterfaceName: 'Supabase A',
      selectedInterfaceTypeKey: 'supabase',
      availableInterfaces: [
        {
          id: 'supabase-1',
          name: 'Supabase A',
          typeKey: 'supabase',
          enabled: true,
          visibleStatus: 'ok',
          isSelected: true,
        },
      ],
      calendarWebUrl: 'https://bb-prignitz.abfallkalender.smart-village.app/',
      databaseUrlConfigured: true,
      serviceRoleKeyConfigured: true,
      visibleStatus: 'ok',
      customRecurrencePresets: [],
    }));

    render(<WasteManagementPage />);

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'wasteManagement.settings.actions.addCustomRecurrence',
      })
    );

    const intervalSelect = await screen.findByLabelText(
      'wasteManagement.settings.fields.customRecurrenceIntervalDays'
    );

    fireEvent.change(intervalSelect, {
      target: { value: '14' },
    });

    await waitFor(() => {
      expect((intervalSelect as HTMLSelectElement).value).toBe('14');
    });
    expect(
      screen.getByLabelText('wasteManagement.settings.fields.customRecurrenceName')
    ).toBeTruthy();
  });

  it('adds a custom recurrence preset and persists it with the global settings save', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'settings',
      q: '',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'all',
    }));
    wasteManagementApiMocks.getWasteManagementSettings.mockImplementation(async () => ({
      instanceId: 'tenant-a',
      provider: 'supabase',
      projectUrl: 'https://tenant-a.supabase.co',
      schemaName: 'wm',
      enabled: true,
      selectedInterfaceId: 'supabase-1',
      selectedInterfaceName: 'Supabase A',
      selectedInterfaceTypeKey: 'supabase',
      availableInterfaces: [
        {
          id: 'supabase-1',
          name: 'Supabase A',
          typeKey: 'supabase',
          enabled: true,
          visibleStatus: 'ok',
          isSelected: true,
        },
      ],
      calendarWebUrl: 'https://bb-prignitz.abfallkalender.smart-village.app/',
      databaseUrlConfigured: true,
      serviceRoleKeyConfigured: true,
      visibleStatus: 'ok',
      customRecurrencePresets: [],
    }));
    wasteManagementApiMocks.updateWasteManagementSettings.mockResolvedValueOnce({
      instanceId: 'tenant-a',
      provider: 'supabase',
      projectUrl: 'https://tenant-a.supabase.co',
      schemaName: 'wm',
      enabled: true,
      selectedInterfaceId: 'supabase-1',
      selectedInterfaceName: 'Supabase A',
      selectedInterfaceTypeKey: 'supabase',
      availableInterfaces: [
        {
          id: 'supabase-1',
          name: 'Supabase A',
          typeKey: 'supabase',
          enabled: true,
          visibleStatus: 'ok',
          isSelected: true,
        },
      ],
      calendarWebUrl: 'https://bb-prignitz.abfallkalender.smart-village.app/',
      databaseUrlConfigured: true,
      serviceRoleKeyConfigured: true,
      visibleStatus: 'ok',
      customRecurrencePresets: [
        {
          id: 'custom-14-days',
          name: '14 Tage',
          description: '',
          intervalDays: 14,
        },
      ],
    });

    render(<WasteManagementPage />);

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'wasteManagement.settings.actions.addCustomRecurrence',
      })
    );

    const nameInput = await screen.findByLabelText(
      'wasteManagement.settings.fields.customRecurrenceName'
    );
    const intervalSelect = screen.getByLabelText(
      'wasteManagement.settings.fields.customRecurrenceIntervalDays'
    );

    fireEvent.change(nameInput, {
      target: { value: '14 Tage' },
    });
    fireEvent.change(intervalSelect, {
      target: { value: '14' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'wasteManagement.settings.actions.saveCustomRecurrence' })
    );
    fireEvent.click(screen.getByRole('button', { name: 'wasteManagement.settings.actions.save' }));

    await waitFor(() => {
      expect(wasteManagementApiMocks.updateWasteManagementSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          customRecurrencePresets: [
            expect.objectContaining({
              name: '14 Tage',
              intervalDays: 14,
            }),
          ],
        })
      );
    });
    expect(await screen.findByText('14 Tage')).toBeTruthy();
  });

  it('loads and renders the filtered master-data overview', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'fractions',
      masterDataTab: 'fractions',
      q: 'Rest',
      page: 1,
      pageSize: 25,
      status: 'active',
      shiftContext: 'all',
      regionId: 'region-1',
    }));
    wasteManagementApiMocks.getWasteManagementMasterDataOverview.mockResolvedValue({
      fractions: [
        {
          id: 'fraction-1',
          name: 'Restmüll',
          color: '#111111',
          active: true,
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
        {
          id: 'fraction-2',
          name: 'Biomüll',
          color: '#008000',
          active: false,
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      regions: [
        {
          id: 'region-1',
          name: 'Region Mitte',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      cities: [
        {
          id: 'city-1',
          name: 'Musterstadt',
          regionId: 'region-1',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
        {
          id: 'city-2',
          name: 'Nebenort',
          regionId: 'region-2',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      streets: [
        {
          id: 'street-1',
          name: 'Hauptstraße',
          cityId: 'city-1',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      houseNumbers: [
        {
          id: 'house-1',
          number: '12',
          streetId: 'street-1',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      collectionLocations: [
        {
          id: 'location-1',
          cityId: 'city-1',
          regionId: 'region-1',
          streetId: 'street-1',
          houseNumberId: 'house-1',
          active: true,
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      locationTourLinks: [],
    });

    render(<WasteManagementPage />);

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementMasterDataOverview).toHaveBeenCalledTimes(1);
    });

    expect((await screen.findAllByText('Restmüll')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Biomüll')).toBeNull();

    const searchInput = screen.getByRole<HTMLInputElement>('searchbox', {
      name: 'wasteManagement.filters.searchLabel',
    });
    fireEvent.change(searchInput, { target: { value: 'Restmüll Nord' } });
    act(() => invalidateSessionAccessSnapshot());
    await act(async () => publishSessionAccessSnapshot(editorAccess));
    expect(searchInput.value).toBe('Restmüll Nord');
  });

  it('creates a waste fraction from the master-data dialog and reloads the overview', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'fractions',
      masterDataTab: 'fractions',
      fractionsView: 'create',
      q: '',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'all',
    }));
    wasteManagementApiMocks.getWasteManagementMasterDataOverview
      .mockResolvedValueOnce({
        fractions: [],
        regions: [],
        cities: [],
        streets: [],
        houseNumbers: [],
        collectionLocations: [],
        locationTourLinks: [],
      })
      .mockResolvedValueOnce({
        fractions: [
          {
            id: 'fraction-3',
            name: 'Papier',
            color: '#123456',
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
      });

    render(<WasteManagementPage />);

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementMasterDataOverview).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(
      await screen.findByLabelText('wasteManagement.masterData.fractions.fields.name'),
      {
        target: { value: 'Papier' },
      }
    );
    fireEvent.change(
      screen.getByLabelText('wasteManagement.masterData.fractions.fields.description'),
      {
        target: { value: 'Blaue Tonne' },
      }
    );
    fireEvent.change(
      screen.getByLabelText('wasteManagement.masterData.fractions.fields.pdfShortLabel'),
      {
        target: { value: 'PAP' },
      }
    );
    fireEvent.change(document.getElementById('waste-fraction-color-text') as HTMLInputElement, {
      target: { value: '#123456' },
    });
    fireEvent.click(
      screen.getAllByRole('button', {
        name: 'wasteManagement.masterData.fractions.createView.actions.savePrimary',
      })[0]!
    );

    await waitFor(() => {
      expect(wasteManagementApiMocks.createWasteManagementFraction).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Papier',
          description: 'Blaue Tonne',
          pdfShortLabel: 'PAP',
          color: '#123456',
          active: true,
        })
      );
    });
  });

  it('shows a retry action when the follow-up wasteTypes sync cannot be started', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'fractions',
      masterDataTab: 'fractions',
      fractionsView: 'create',
      q: '',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'all',
    }));
    wasteManagementApiMocks.getWasteManagementMasterDataOverview
      .mockResolvedValueOnce({
        fractions: [],
        regions: [],
        cities: [],
        streets: [],
        houseNumbers: [],
        collectionLocations: [],
        locationTourLinks: [],
      })
      .mockResolvedValueOnce({
        fractions: [
          {
            id: 'fraction-3',
            name: 'Papier',
            color: '#123456',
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
      });
    wasteManagementApiMocks.createWasteManagementFraction.mockResolvedValueOnce({
      data: {
        id: 'fraction-3',
        name: 'Papier',
        color: '#123456',
        active: true,
        createdAt: '2026-05-09T10:00:00.000Z',
        updatedAt: '2026-05-09T10:00:00.000Z',
      },
      syncStatus: 'failed',
    });

    render(<WasteManagementPage />);

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementMasterDataOverview).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(
      await screen.findByLabelText('wasteManagement.masterData.fractions.fields.name'),
      {
        target: { value: 'Papier' },
      }
    );
    fireEvent.change(
      screen.getByLabelText('wasteManagement.masterData.fractions.fields.pdfShortLabel'),
      {
        target: { value: 'PAP' },
      }
    );
    fireEvent.change(document.getElementById('waste-fraction-color-text') as HTMLInputElement, {
      target: { value: '#123456' },
    });
    fireEvent.click(
      screen.getAllByRole('button', {
        name: 'wasteManagement.masterData.fractions.createView.actions.savePrimary',
      })[0]!
    );

    expect(
      await screen.findByRole('button', {
        name: 'wasteManagement.masterData.fractions.actions.retrySync',
      })
    ).toBeTruthy();
  });

  it('shows a retry action when the queued wasteTypes sync later fails in the worker', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'fractions',
      masterDataTab: 'fractions',
      fractionsView: 'create',
      q: '',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'all',
    }));
    wasteManagementApiMocks.getWasteManagementMasterDataOverview
      .mockResolvedValueOnce({
        fractions: [],
        regions: [],
        cities: [],
        streets: [],
        houseNumbers: [],
        collectionLocations: [],
        locationTourLinks: [],
      })
      .mockResolvedValue({
        fractions: [
          {
            id: 'fraction-3',
            name: 'Papier',
            color: '#123456',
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
      });
    wasteManagementApiMocks.createWasteManagementFraction.mockResolvedValueOnce({
      data: {
        id: 'fraction-3',
        name: 'Papier',
        color: '#123456',
        active: true,
        createdAt: '2026-05-09T10:00:00.000Z',
        updatedAt: '2026-05-09T10:00:00.000Z',
      },
      syncStatus: 'failed',
    });
    wasteManagementApiMocks.startWasteManagementSyncWasteTypes.mockResolvedValueOnce({
      id: 'job-sync-late-failure',
      jobTypeId: 'waste-management.sync-waste-types',
      status: 'queued',
    });
    wasteManagementApiMocks.getWasteManagementJobDetail.mockResolvedValueOnce({
      id: 'job-sync-late-failure',
      instanceId: 'tenant-a',
      pluginId: 'waste-management',
      jobTypeId: 'waste-management.sync-waste-types',
      queueName: 'plugin-operations',
      status: 'failed',
      inputPayload: { operation: 'sync-waste-types' },
      attempts: 1,
      maxAttempts: 5,
      idempotencyKey: 'idem-sync-late-failure',
      scheduledAt: '2026-05-10T10:00:00.000Z',
      createdAt: '2026-05-10T10:00:00.000Z',
      updatedAt: '2026-05-10T10:00:05.000Z',
      finishedAt: '2026-05-10T10:00:05.000Z',
      history: [],
    });

    render(<WasteManagementPage />);

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementMasterDataOverview).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(
      await screen.findByLabelText('wasteManagement.masterData.fractions.fields.name'),
      {
        target: { value: 'Papier' },
      }
    );
    fireEvent.change(
      screen.getByLabelText('wasteManagement.masterData.fractions.fields.pdfShortLabel'),
      {
        target: { value: 'PAP' },
      }
    );
    fireEvent.change(document.getElementById('waste-fraction-color-text') as HTMLInputElement, {
      target: { value: '#123456' },
    });
    fireEvent.click(
      screen.getAllByRole('button', {
        name: 'wasteManagement.masterData.fractions.createView.actions.savePrimary',
      })[0]!
    );
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'wasteManagement.masterData.fractions.actions.retrySync',
      })
    );

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementJobDetail).toHaveBeenCalledWith(
        'job-sync-late-failure',
        {
          signal: expect.any(AbortSignal),
        }
      );
    });

    expect(
      screen.getByRole('button', { name: 'wasteManagement.masterData.fractions.actions.retrySync' })
    ).toBeTruthy();
  });

  it('creates a waste collection location from the master-data dialog', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'locations',
      masterDataTab: 'locations',
      locationsView: 'create',
      q: '',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'all',
    }));
    wasteManagementApiMocks.getWasteManagementMasterDataOverview.mockResolvedValueOnce({
      fractions: [],
      regions: [
        {
          id: 'region-1',
          name: 'Region Mitte',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      cities: [
        {
          id: 'city-1',
          name: 'Musterstadt',
          regionId: 'region-1',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      streets: [
        {
          id: 'street-1',
          name: 'Hauptstraße',
          cityId: 'city-1',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      houseNumbers: [
        {
          id: 'house-1',
          number: '12',
          streetId: 'street-1',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      collectionLocations: [],
      locationTourLinks: [],
    });

    render(<WasteManagementPage />);

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementMasterDataOverview).toHaveBeenCalledWith({
        scope: 'locations',
        signal: expect.any(AbortSignal),
      });
      expect(wasteManagementApiMocks.getWasteManagementMasterDataOverview).toHaveBeenCalledWith({
        scope: 'fractions',
        signal: expect.any(AbortSignal),
      });
    });

    const regionSelect = document.getElementById(
      'waste-location-region-id'
    ) as HTMLSelectElement | null;
    const citySelect = document.getElementById(
      'waste-location-city-id'
    ) as HTMLSelectElement | null;
    const streetSelect = document.getElementById(
      'waste-location-street-id'
    ) as HTMLSelectElement | null;
    const houseNumberSelect = document.getElementById(
      'waste-location-house-number-id'
    ) as HTMLSelectElement | null;
    expect(regionSelect).toBeTruthy();
    expect(citySelect).toBeTruthy();
    expect(streetSelect).toBeTruthy();
    expect(houseNumberSelect).toBeTruthy();
    if (!regionSelect || !citySelect || !streetSelect || !houseNumberSelect) {
      throw new Error('missing collection location selects');
    }
    regionSelect.value = 'region-1';
    fireEvent.change(regionSelect);
    citySelect.value = 'city-1';
    fireEvent.change(citySelect);
    streetSelect.value = 'street-1';
    fireEvent.change(streetSelect);
    houseNumberSelect.value = 'house-1';
    fireEvent.change(houseNumberSelect);
    fireEvent.click(
      screen.getAllByRole('button', {
        name: 'wasteManagement.masterData.collectionLocations.actions.create',
      })[0]!
    );

    await waitFor(() => {
      expect(wasteManagementApiMocks.createWasteManagementCollectionLocation).toHaveBeenCalledTimes(
        1
      );
    });
  });

  it('creates waste location-tour links in bulk from selected collection locations', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'locations',
      masterDataTab: 'locations',
      q: '',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'all',
    }));
    wasteManagementApiMocks.getWasteManagementMasterDataOverview
      .mockResolvedValueOnce({
        fractions: [],
        regions: [
          {
            id: 'region-1',
            name: 'Region Mitte',
            createdAt: '2026-05-09T10:00:00.000Z',
            updatedAt: '2026-05-09T10:00:00.000Z',
          },
        ],
        cities: [
          {
            id: 'city-1',
            name: 'Musterstadt',
            regionId: 'region-1',
            createdAt: '2026-05-09T10:00:00.000Z',
            updatedAt: '2026-05-09T10:00:00.000Z',
          },
        ],
        streets: [],
        houseNumbers: [],
        collectionLocations: [
          {
            id: 'location-1',
            cityId: 'city-1',
            regionId: 'region-1',
            active: true,
            createdAt: '2026-05-09T10:00:00.000Z',
            updatedAt: '2026-05-09T10:00:00.000Z',
          },
          {
            id: 'location-2',
            cityId: 'city-1',
            regionId: 'region-1',
            active: true,
            createdAt: '2026-05-09T10:00:00.000Z',
            updatedAt: '2026-05-09T10:00:00.000Z',
          },
        ],
        locationTourLinks: [],
      })
      .mockResolvedValueOnce({
        fractions: [],
        regions: [
          {
            id: 'region-1',
            name: 'Region Mitte',
            createdAt: '2026-05-09T10:00:00.000Z',
            updatedAt: '2026-05-09T10:00:00.000Z',
          },
        ],
        cities: [
          {
            id: 'city-1',
            name: 'Musterstadt',
            regionId: 'region-1',
            createdAt: '2026-05-09T10:00:00.000Z',
            updatedAt: '2026-05-09T10:00:00.000Z',
          },
        ],
        streets: [],
        houseNumbers: [],
        collectionLocations: [
          {
            id: 'location-1',
            cityId: 'city-1',
            regionId: 'region-1',
            active: true,
            createdAt: '2026-05-09T10:00:00.000Z',
            updatedAt: '2026-05-09T10:00:00.000Z',
          },
          {
            id: 'location-2',
            cityId: 'city-1',
            regionId: 'region-1',
            active: true,
            createdAt: '2026-05-09T10:00:00.000Z',
            updatedAt: '2026-05-09T10:00:00.000Z',
          },
        ],
        locationTourLinks: [],
      });
    wasteManagementApiMocks.getWasteManagementToursOverview.mockResolvedValue({
      tours: [
        {
          id: 'tour-1',
          name: 'Restmüll Nord',
          wasteFractionIds: ['fraction-1'],
          recurrence: 'weekly',
          firstDate: '2026-05-12',
          status: 'published',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
    });
    const pageItems = [
      {
        id: 'location-1',
        cityId: 'city-1',
        regionId: 'region-1',
        active: true,
        createdAt: '2026-05-09T10:00:00.000Z',
        updatedAt: '2026-05-09T10:00:00.000Z',
        cityName: 'Musterstadt',
        regionName: 'Region Mitte',
        tours: [],
      },
      {
        id: 'location-2',
        cityId: 'city-1',
        regionId: 'region-1',
        active: true,
        createdAt: '2026-05-09T10:00:00.000Z',
        updatedAt: '2026-05-09T10:00:00.000Z',
        cityName: 'Musterstadt',
        regionName: 'Region Mitte',
        tours: [],
      },
    ];
    wasteManagementApiMocks.getWasteCollectionLocationPage.mockResolvedValue({
      items: pageItems,
      page: 1,
      pageSize: 25,
      total: 2,
      pageCount: 1,
    });
    wasteManagementApiMocks.getWasteCollectionLocationIds.mockResolvedValue([
      'location-1',
      'location-2',
    ]);

    render(<WasteManagementPage />);

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementMasterDataOverview).toHaveBeenCalledWith({
        scope: 'locations',
        signal: expect.any(AbortSignal),
      });
      expect(wasteManagementApiMocks.getWasteManagementMasterDataOverview).toHaveBeenCalledWith({
        scope: 'fractions',
        signal: expect.any(AbortSignal),
      });
    });

    const locationCheckboxes = Array.from(
      document.querySelectorAll('tbody input[type="checkbox"]')
    );
    const firstSelectableLocation = locationCheckboxes[0];
    const secondSelectableLocation = locationCheckboxes[1];
    expect(firstSelectableLocation).toBeDefined();
    expect(secondSelectableLocation).toBeDefined();
    if (!firstSelectableLocation || !secondSelectableLocation) {
      throw new Error('expected selectable location checkboxes');
    }
    fireEvent.click(firstSelectableLocation);
    fireEvent.click(secondSelectableLocation);
    fireEvent.click(
      screen.getByRole('button', {
        name: /wasteManagement\.masterData\.collectionLocations\.bulk\.actions\.openAssign/i,
      })
    );

    const bulkTourSelect = document.getElementById(
      'waste-bulk-tour-link-tour-id'
    ) as HTMLSelectElement | null;
    expect(bulkTourSelect).toBeTruthy();
    if (!bulkTourSelect) {
      throw new Error('missing bulk tour select');
    }
    bulkTourSelect.value = 'tour-1';
    fireEvent.change(bulkTourSelect);
    fireEvent.click(
      screen.getByRole('button', {
        name: 'wasteManagement.masterData.collectionLocations.bulk.actions.assign',
      })
    );

    await waitFor(() => {
      expect(
        wasteManagementApiMocks.createWasteManagementLocationTourLinksBulk
      ).toHaveBeenCalledWith({
        locationIds: ['location-1', 'location-2'],
        tourId: 'tour-1',
        startDate: undefined,
        endDate: undefined,
      });
    });
  });

  it('loads and renders the filtered tours overview', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'tours',
      q: 'Rest',
      page: 1,
      pageSize: 25,
      status: 'active',
      shiftContext: 'all',
      wasteFractionId: 'fraction-1',
    }));
    wasteManagementApiMocks.getWasteManagementToursOverview.mockResolvedValue({
      tours: [
        {
          id: 'tour-1',
          name: 'Restmüll Nord',
          description: 'Wöchentliche Innenstadt-Tour',
          wasteFractionIds: ['fraction-1'],
          recurrence: 'weekly',
          firstDate: '2026-05-12',
          endDate: '2026-12-31',
          status: 'published',
          locationCount: 12,
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
        {
          id: 'tour-2',
          name: 'Biomüll Süd',
          wasteFractionIds: ['fraction-2'],
          recurrence: 'weekly',
          status: 'draft',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
    });

    render(<WasteManagementPage />);

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementToursOverview).toHaveBeenCalledTimes(1);
    });

    expect(await screen.findByText('Restmüll Nord')).toBeTruthy();
    expect(screen.queryByText('Wöchentliche Innenstadt-Tour')).toBeNull();
    expect(screen.queryByText('Biomüll Süd')).toBeNull();
  });

  const setUpTourAssignmentOverview = () => {
    searchMock.mockReturnValue({
      tab: 'tours',
      q: '',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'all',
    });
    const timestamps = {
      createdAt: '2026-05-09T10:00:00.000Z',
      updatedAt: '2026-05-09T10:00:00.000Z',
    };
    wasteManagementApiMocks.getWasteManagementToursOverview.mockResolvedValue({
      tours: ['tour-1', 'tour-2'].map((id) => ({
        id,
        name: id,
        wasteFractionIds: [],
        recurrence: 'weekly',
        status: 'published',
        ...timestamps,
      })),
    });
    wasteManagementApiMocks.getWasteManagementMasterDataOverview.mockResolvedValue({
      fractions: [],
      houseNumbers: [],
      regions: [{ id: 'region-1', name: 'Prignitz', ...timestamps }],
      cities: [{ id: 'city-1', name: 'Perleberg', regionId: 'region-1', ...timestamps }],
      streets: [{ id: 'street-1', name: 'Pferdeschwemme', cityId: 'city-1', ...timestamps }],
      collectionLocations: [
        {
          id: 'location-1',
          regionId: 'region-1',
          cityId: 'city-1',
          streetId: 'street-1',
          active: true,
          ...timestamps,
        },
      ],
      locationTourLinks: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-2',
          ...timestamps,
        },
      ],
    });
  };

  it('shows loading while fetching the first sync status after leaving tour assignments', async () => {
    setUpTourAssignmentOverview();
    searchMock.mockReturnValue({ ...searchMock(), toursView: 'assignments', tourId: 'tour-1' });
    const view = render(<WasteManagementPage />);
    expect(wasteManagementApiMocks.getWasteMainserverSyncStatus).not.toHaveBeenCalled();

    const status = { sourceState: 'clean', expectedYearWindow: [2026, 2027] } as const;
    let finishStatus!: (value: typeof status) => void;
    wasteManagementApiMocks.getWasteMainserverSyncStatus.mockReturnValueOnce(
      new Promise((resolve) => {
        finishStatus = resolve;
      })
    );
    searchMock.mockReturnValue({ ...searchMock(), toursView: 'list' });
    view.rerender(<WasteManagementPage />);

    expect(screen.queryByText('wasteManagement.page.syncStatus.errorTitle')).toBeNull();
    expect(screen.getByText('wasteManagement.page.syncStatus.loadingTitle')).toBeTruthy();
    await act(async () => finishStatus(status));
    expect(screen.queryByText('wasteManagement.page.syncStatus.loadingTitle')).toBeNull();
  });

  it.each(['Perleberg', 'Pferdeschwemme'])(
    'keeps the tour assignment draft for %s without polling the hidden sync status',
    async (query) => {
      vi.useFakeTimers();
      try {
        setUpTourAssignmentOverview();

        searchMock.mockReturnValue({ ...searchMock(), toursView: 'assignments', tourId: 'tour-1' });
        const view = render(<WasteManagementPage />);
        await vi.waitFor(async () => {
          await act(async () => vi.advanceTimersByTimeAsync(1));
          expect(screen.getByLabelText('wasteManagement.filters.searchLabel')).toBeTruthy();
        });
        const dialog = screen;
        const search = dialog.getByLabelText<HTMLInputElement>(
          'wasteManagement.filters.searchLabel'
        );
        const region = dialog.getByLabelText<HTMLSelectElement>(
          'wasteManagement.masterData.collectionLocations.fields.regionId'
        );
        const city = dialog.getByLabelText<HTMLSelectElement>(
          'wasteManagement.masterData.collectionLocations.fields.cityId'
        );
        const street = dialog.getByLabelText<HTMLSelectElement>(
          'wasteManagement.masterData.collectionLocations.fields.streetId'
        );
        const sortCity = () =>
          dialog.getByRole('button', {
            name: 'wasteManagement.masterData.locationsWorkspace.table.city',
          });
        const location = () =>
          dialog.getByRole<HTMLInputElement>('checkbox', {
            name: /wasteManagement.tours.assignments.workspace.selectLocation/,
          });
        fireEvent.change(search, { target: { value: query } });
        fireEvent.change(region, { target: { value: 'region-1' } });
        fireEvent.change(city, { target: { value: 'city-1' } });
        fireEvent.change(street, { target: { value: 'street-1' } });
        expect(sortCity().closest('th')?.getAttribute('aria-sort')).toBe('ascending');
        fireEvent.click(sortCity());
        expect(location().checked).toBe(false);
        fireEvent.click(location());

        await act(async () => {
          await vi.advanceTimersByTimeAsync(10_000);
        });

        expect(wasteManagementApiMocks.getWasteMainserverSyncStatus).not.toHaveBeenCalled();
        expect(search.value).toBe(query);
        expect(region.value).toBe('region-1');
        expect(city.value).toBe('city-1');
        expect(street.value).toBe('street-1');
        expect(sortCity().closest('th')?.getAttribute('aria-sort')).toBe('descending');
        expect(location().checked).toBe(true);

        searchMock.mockReturnValue({ ...searchMock(), tourId: 'tour-2' });
        view.rerender(<WasteManagementPage />);
        expect(
          screen.getByLabelText<HTMLInputElement>('wasteManagement.filters.searchLabel').value
        ).toBe('');
        expect(location().checked).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    }
  );

  const openEditedAssignment = async () => {
    setUpTourAssignmentOverview();
    searchMock.mockReturnValue({ ...searchMock(), toursView: 'assignments', tourId: 'tour-1' });
    render(<WasteManagementPage />);
    await screen.findByRole('checkbox', {
      name: /wasteManagement.tours.assignments.workspace.selectLocation/,
    });
    const dialog = screen;
    fireEvent.change(dialog.getByLabelText('wasteManagement.filters.searchLabel'), {
      target: { value: 'Pferdeschwemme' },
    });
    fireEvent.click(
      dialog.getByRole('checkbox', {
        name: /wasteManagement.tours.assignments.workspace.selectLocation/,
      })
    );
    return dialog
      .getByRole('button', {
        name: 'wasteManagement.tours.assignments.actions.save',
      })
      .closest('form')!;
  };

  it('restores the same tour draft after access is confirmed for the same context', async () => {
    const form = await openEditedAssignment();
    act(() => invalidateSessionAccessSnapshot());
    expect(form.closest('[hidden]')).toBeTruthy();
    expect(screen.getByText('wasteManagement.page.accessLoading')).toBeTruthy();
    fireEvent.submit(form);
    expect(wasteManagementApiMocks.createWasteManagementLocationTourLink).not.toHaveBeenCalled();

    act(() => publishSessionAccessSnapshot(editorAccess));
    await screen.findByLabelText('wasteManagement.filters.searchLabel');
    const dialog = screen;
    expect(dialog.getByText('tour-1')).toBeTruthy();
    expect(
      dialog.getByLabelText<HTMLInputElement>('wasteManagement.filters.searchLabel').value
    ).toBe('Pferdeschwemme');
    const location = await dialog.findByRole<HTMLInputElement>('checkbox', {
      name: /wasteManagement.tours.assignments.workspace.selectLocation/,
    });
    expect(location.checked).toBe(true);
  });

  it.each([
    [
      'write access is revoked',
      {
        ...editorAccess,
        permissionActions: wastePermissions.filter(
          (action) => action !== 'waste-management.tours.manage'
        ),
      },
    ],
    ['the organization changes', { ...editorAccess, organizationId: 'org-2' }],
    ['the account changes', { ...editorAccess, subjectId: 'editor-2' }],
    ['the tenant changes', { ...editorAccess, instanceId: 'tenant-b' }],
  ] as const)('discards the tour draft when %s', async (reason, nextAccess) => {
    const form = await openEditedAssignment();
    act(() => invalidateSessionAccessSnapshot());
    act(() => publishSessionAccessSnapshot(nextAccess));
    if (reason === 'write access is revoked') {
      expect(screen.queryByLabelText('wasteManagement.filters.searchLabel')).toBeNull();
    }
    fireEvent.submit(form);
    expect(wasteManagementApiMocks.createWasteManagementLocationTourLink).not.toHaveBeenCalled();

    act(() => publishSessionAccessSnapshot(editorAccess));
    await screen.findByRole('checkbox', {
      name: /wasteManagement.tours.assignments.workspace.selectLocation/,
    });
    const dialog = screen;
    expect(
      dialog.getByLabelText<HTMLInputElement>('wasteManagement.filters.searchLabel').value
    ).toBe('');
    expect(
      dialog.getByRole<HTMLInputElement>('checkbox', {
        name: /wasteManagement.tours.assignments.workspace.selectLocation/,
      }).checked
    ).toBe(false);
  });

  it('creates a waste tour from the tours dialog and reloads the overview', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'tours',
      toursView: 'create',
      q: '',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'all',
    }));
    wasteManagementApiMocks.getWasteManagementMasterDataOverview.mockResolvedValue({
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
      streets: [
        {
          id: 'street-1',
          name: 'Hauptstraße',
          cityId: 'city-1',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      houseNumbers: [
        {
          id: 'house-1',
          number: '12',
          streetId: 'street-1',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      collectionLocations: [
        {
          id: 'location-1',
          cityId: 'city-1',
          regionId: 'region-1',
          streetId: 'street-1',
          houseNumberId: 'house-1',
          active: true,
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      locationTourLinks: [
        {
          id: 'link-1',
          locationId: 'location-1',
          tourId: 'tour-1',
          startDate: '2026-05-01',
          endDate: '2026-12-31',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
    });
    wasteManagementApiMocks.getWasteManagementToursOverview
      .mockResolvedValueOnce({ tours: [] })
      .mockResolvedValueOnce({
        tours: [
          {
            id: 'tour-3',
            name: 'Papier Mitte',
            wasteFractionIds: ['fraction-1'],
            recurrence: 'biweekly',
            firstDate: '2026-05-19',
            status: 'draft',
            createdAt: '2026-05-09T10:00:00.000Z',
            updatedAt: '2026-05-09T10:00:00.000Z',
          },
        ],
      });

    render(<WasteManagementPage />);

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementToursOverview).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(await screen.findByLabelText('wasteManagement.tours.fields.name'), {
      target: { value: 'Papier Mitte' },
    });
    fireEvent.change(screen.getByLabelText('wasteManagement.tours.fields.recurrence'), {
      target: { value: 'biweekly' },
    });
    fireEvent.change(screen.getByLabelText('wasteManagement.tours.fields.firstDate'), {
      target: { value: '2026-05-19' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'wasteManagement.tours.fields.wasteFractions' })
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Restmüll' }));
    fireEvent.click(
      screen.getAllByRole('button', { name: 'wasteManagement.tours.actions.create' })[0]!
    );

    await waitFor(() => {
      expect(wasteManagementApiMocks.createWasteManagementTour).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Papier Mitte',
          wasteFractionIds: ['fraction-1'],
          recurrence: 'biweekly',
          firstDate: '2026-05-19',
        })
      );
    });
  });

  it('loads and renders the filtered scheduling overview', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'scheduling',
      q: 'Feier',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'global',
      tourId: 'tour-1',
    }));
    wasteManagementApiMocks.getWasteManagementSchedulingOverview.mockResolvedValueOnce({
      globalDateShifts: [
        {
          id: 'global-shift-1',
          originalDate: '2026-01-01',
          actualDate: '2026-01-02',
          hasYear: true,
          description: 'Feiertagsverschiebung',
          tourIds: ['tour-1'],
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
      tourDateShifts: [
        {
          id: 'tour-shift-1',
          tourId: 'tour-2',
          originalDate: '2026-12-24',
          actualDate: '2026-12-23',
          hasYear: true,
          description: 'Vorverlegt',
          createdAt: '2026-05-09T10:00:00.000Z',
          updatedAt: '2026-05-09T10:00:00.000Z',
        },
      ],
    });

    render(<WasteManagementPage />);

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementSchedulingOverview).toHaveBeenCalledTimes(1);
    });

    expect((await screen.findAllByText('Feiertagsverschiebung')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Vorverlegt')).toBeNull();
  });

  it.each([
    { recurrence: 'weekly', firstDate: '2026-05-19', endDate: '2026-12-31' },
    {
      recurrence: 'custom',
      customDates: [{ date: '2026-06-02', description: 'TEST Einzeltermin' }],
    },
    {
      recurrence: null,
      customRecurrenceId: 'preset-test',
      firstDate: '2026-05-19',
      endDate: '2026-12-31',
    },
    { recurrence: 'on-demand' },
  ] satisfies Partial<WasteTourRecord>[])(
    'duplicates $recurrence / $customRecurrenceId without re-entering source fields',
    async (schedule) => {
      searchMock.mockImplementation(() => ({
        tab: 'tours',
        toursView: 'list',
        q: '',
        page: 1,
        pageSize: 25,
        status: 'all',
        shiftContext: 'all',
      }));
      const source: WasteTourRecord = {
        id: 'tour-source-1',
        name: 'TEST Bio Nord',
        description: 'TEST Tourbeschreibung',
        wasteFractionIds: ['fraction-1'],
        status: 'published',
        createdAt: '2026-05-09T10:00:00.000Z',
        updatedAt: '2026-05-09T10:00:00.000Z',
        ...schedule,
      };
      const sourceBefore = structuredClone(source);
      wasteManagementApiMocks.getWasteManagementMasterDataOverview.mockResolvedValue({
        fractions: [
          {
            id: 'fraction-1',
            name: 'Restmüll',
            active: true,
            createdAt: source.createdAt,
            updatedAt: source.updatedAt,
          },
        ],
        regions: [],
        cities: [],
        streets: [],
        houseNumbers: [],
        collectionLocations: [],
        locationTourLinks: [],
      });
      wasteManagementApiMocks.getWasteManagementToursOverview.mockResolvedValue({
        tours: [source],
        customRecurrencePresets: [
          {
            id: 'preset-test',
            name: 'TEST 10 Tage',
            intervalDays: 10,
            createdAt: source.createdAt,
            updatedAt: source.updatedAt,
          },
        ],
      });
      wasteManagementApiMocks.createWasteManagementTour.mockReset();
      wasteManagementApiMocks.createWasteManagementTour.mockResolvedValue({
        ...source,
        id: 'tour-copy-1',
        status: 'draft',
      });

      const listView = render(<WasteManagementPage />);
      fireEvent.click(
        await screen.findByRole('button', { name: 'wasteManagement.tours.actions.duplicate' })
      );
      const duplicateNavigation = navigateMock.mock.calls.find(
        ([options]) => options.search?.duplicateFromTourId === source.id
      )?.[0];
      expect(duplicateNavigation?.search).toMatchObject({
        toursView: 'create',
        duplicateFromTourId: source.id,
      });
      // A fresh mount must retain the copied values even after local form state is lost.
      listView.unmount();
      searchMock.mockImplementation(() => duplicateNavigation.search);
      render(<WasteManagementPage />);

      await waitFor(() => {
        expect(
          (screen.getByLabelText('wasteManagement.tours.fields.name') as HTMLInputElement).value
        ).toBe('TEST Bio Nord (Kopie)');
      });
      expect(
        (screen.getByLabelText('wasteManagement.tours.fields.recurrence') as HTMLSelectElement)
          .value
      ).toBe(source.customRecurrenceId ? 'preset:preset-test' : source.recurrence);
      const fractions = screen.getByRole('button', {
        name: 'wasteManagement.tours.fields.wasteFractions',
      });
      fireEvent.click(fractions);
      expect(screen.getByRole('checkbox', { name: 'Restmüll' })).toHaveProperty('checked', true);
      fireEvent.click(fractions);
      if (source.firstDate) {
        expect(
          (screen.getByLabelText('wasteManagement.tours.fields.firstDate') as HTMLInputElement)
            .value
        ).toBe('19.05.2026');
        expect(
          (screen.getByLabelText('wasteManagement.tours.fields.endDate') as HTMLInputElement).value
        ).toBe('31.12.2026');
      }
      if (source.customDates?.length) {
        expect(screen.getByDisplayValue('TEST Einzeltermin')).toBeTruthy();
      }
      expect(screen.getByText('wasteManagement.tours.messages.duplicateHint')).toBeTruthy();
      expect(wasteManagementApiMocks.createWasteManagementTour).not.toHaveBeenCalled();
      fireEvent.click(
        screen.getAllByRole('button', { name: 'wasteManagement.tours.actions.create' })[0]!
      );

      await waitFor(() => {
        expect(wasteManagementApiMocks.createWasteManagementTour).toHaveBeenCalledWith(
          expect.objectContaining({
            id: expect.any(String),
            name: 'TEST Bio Nord (Kopie)',
            description: source.description,
            wasteFractionIds: source.wasteFractionIds,
            recurrence: source.customRecurrenceId ? undefined : source.recurrence,
            customRecurrenceId: source.customRecurrenceId,
            firstDate: source.firstDate,
            endDate: source.endDate,
            customDates: source.customDates,
            status: 'draft',
            duplicateFromTourId: source.id,
          })
        );
      });
      expect(wasteManagementApiMocks.createWasteManagementTour.mock.calls[0]?.[0].id).not.toBe(
        source.id
      );
      expect(wasteManagementApiMocks.updateWasteManagementTour).not.toHaveBeenCalled();
      expect(
        wasteManagementApiMocks.updateWasteManagementLocationTourPickupDate
      ).not.toHaveBeenCalled();
      expect(
        wasteManagementApiMocks.deleteWasteManagementLocationTourPickupDate
      ).not.toHaveBeenCalled();
      expect(source).toEqual(sourceBefore);
    }
  );

  it('creates a tour-related waste date shift from the scheduling dialog', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'scheduling',
      schedulingView: 'create',
      schedulingEntryType: 'tour-shift',
      q: '',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'tour',
    }));
    wasteManagementApiMocks.getWasteManagementToursOverview.mockResolvedValue({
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
    });
    wasteManagementApiMocks.getWasteManagementSchedulingOverview
      .mockResolvedValueOnce({ globalDateShifts: [], tourDateShifts: [] })
      .mockResolvedValueOnce({
        globalDateShifts: [],
        tourDateShifts: [
          {
            id: 'shift-3',
            tourId: 'tour-1',
            originalDate: '2026-12-24',
            actualDate: '2026-12-23',
            hasYear: true,
            createdAt: '2026-05-09T10:00:00.000Z',
            updatedAt: '2026-05-09T10:00:00.000Z',
          },
        ],
      });

    render(<WasteManagementPage />);

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementSchedulingOverview).toHaveBeenCalled();
    });

    await screen.findByRole('option', { name: 'Restmüll Nord' });
    fireEvent.change(screen.getByLabelText('wasteManagement.scheduling.tour.fields.tourId'), {
      target: { value: 'tour-1' },
    });
    fireEvent.change(screen.getByLabelText('wasteManagement.scheduling.tour.fields.originalDate'), {
      target: { value: '2026-12-24' },
    });
    fireEvent.change(screen.getByLabelText('wasteManagement.scheduling.tour.fields.actualDate'), {
      target: { value: '2026-12-23' },
    });
    fireEvent.change(screen.getByLabelText('wasteManagement.scheduling.tour.fields.reasonType'), {
      target: { value: 'manual-adjustment' },
    });
    fireEvent.change(screen.getByLabelText('wasteManagement.scheduling.tour.fields.reasonKey'), {
      target: { value: 'xmas-pull-forward' },
    });
    fireEvent.change(screen.getByLabelText('wasteManagement.scheduling.tour.fields.followUpMode'), {
      target: { value: 'propagate-series' },
    });
    fireEvent.click(
      screen.getAllByRole('button', { name: 'wasteManagement.scheduling.tour.actions.create' })[0]!
    );

    await waitFor(() => {
      expect(wasteManagementApiMocks.createWasteManagementTourDateShift).toHaveBeenCalledWith(
        expect.objectContaining({
          tourId: 'tour-1',
          originalDate: '2026-12-24',
          actualDate: '2026-12-23',
          hasYear: true,
          reasonType: 'manual-adjustment',
          reasonKey: 'xmas-pull-forward',
          followUpMode: 'propagate-series',
        })
      );
    });
  });

  it('creates a global waste date shift from the scheduling dialog', async () => {
    searchMock.mockImplementation(() => ({
      tab: 'scheduling',
      schedulingView: 'create',
      schedulingEntryType: 'global-shift',
      q: '',
      page: 1,
      pageSize: 25,
      status: 'all',
      shiftContext: 'global',
    }));
    wasteManagementApiMocks.getWasteManagementToursOverview.mockResolvedValue({
      tours: [
        ...['Restmüll Nord', 'Bioabfall Süd', 'Papier', 'Glas', 'Sperrmüll', 'Grünschnitt'].map(
          (name, index) => ({
            id: `tour-${index + 1}`,
            name,
            wasteFractionIds: ['fraction-1'],
            recurrence: 'weekly',
            status: 'published',
            createdAt: '2026-05-09T10:00:00.000Z',
            updatedAt: '2026-05-09T10:00:00.000Z',
          })
        ),
      ],
    });
    wasteManagementApiMocks.getWasteManagementSchedulingOverview
      .mockResolvedValueOnce({ globalDateShifts: [], tourDateShifts: [] })
      .mockResolvedValueOnce({
        globalDateShifts: [
          {
            id: 'global-shift-3',
            originalDate: '2026-01-01',
            actualDate: '2026-01-02',
            hasYear: true,
            tourIds: ['tour-1'],
            createdAt: '2026-05-09T10:00:00.000Z',
            updatedAt: '2026-05-09T10:00:00.000Z',
          },
        ],
        tourDateShifts: [],
      });

    render(<WasteManagementPage />);

    await waitFor(() => {
      expect(wasteManagementApiMocks.getWasteManagementSchedulingOverview).toHaveBeenCalled();
    });

    fireEvent.change(
      await screen.findByLabelText('wasteManagement.scheduling.global.fields.originalDate'),
      {
        target: { value: '2026-01-01' },
      }
    );
    fireEvent.change(screen.getByLabelText('wasteManagement.scheduling.global.fields.actualDate'), {
      target: { value: '2026-01-02' },
    });
    fireEvent.change(screen.getByLabelText('wasteManagement.scheduling.global.fields.reasonType'), {
      target: { value: 'holiday' },
    });
    fireEvent.change(screen.getByLabelText('wasteManagement.scheduling.global.fields.reasonKey'), {
      target: { value: 'new-year' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'wasteManagement.scheduling.global.fields.tourIds' })
    );
    const tourSearch = screen.getByRole('textbox', {
      name: 'wasteManagement.scheduling.global.fields.searchTours',
    });
    fireEvent.change(tourSearch, { target: { value: 'Nord' } });
    expect(screen.queryByRole('checkbox', { name: 'Papier' })).toBeNull();
    fireEvent.click(await screen.findByText('Restmüll Nord'));
    fireEvent.change(tourSearch, { target: { value: 'Süd' } });
    fireEvent.click(screen.getByText('Bioabfall Süd'));
    fireEvent.click(
      screen.getAllByRole('button', {
        name: 'wasteManagement.scheduling.global.actions.create',
      })[0]!
    );

    await waitFor(() => {
      expect(wasteManagementApiMocks.createWasteManagementGlobalDateShift).toHaveBeenCalledWith(
        expect.objectContaining({
          originalDate: '2026-01-01',
          actualDate: '2026-01-02',
          hasYear: true,
          reasonType: 'holiday',
          reasonKey: 'new-year',
          tourIds: ['tour-1', 'tour-2'],
        })
      );
    });
  });
});
