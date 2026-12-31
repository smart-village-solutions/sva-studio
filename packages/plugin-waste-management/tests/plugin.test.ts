import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import {
  createPluginRegistry,
  createPluginTenantReadinessReadModel,
  evaluatePluginTenantAccess,
} from '@sva/plugin-sdk';

import {
  pluginWasteManagement,
  wasteManagementActionDefinitions,
  wasteManagementAuditEventDefinitions,
  wasteManagementPermissionDefinitions,
} from '../src/plugin.js';
import { wasteManagementModuleIam } from '../src/waste-management.module-iam.js';

describe('pluginWasteManagement contract', () => {
  it('registers the declared actions with the plugin permissions', () => {
    const registry = createPluginRegistry([pluginWasteManagement]);
    expect(registry.get('waste-management')?.actions?.map(({ id }) => id)).toEqual(
      wasteManagementActionDefinitions.map(({ id }) => id)
    );
  });

  it('keeps the browser and server entries aligned with the plugin package', () => {
    const currentDir = dirname(fileURLToPath(import.meta.url));
    const manifest = JSON.parse(
      readFileSync(resolve(currentDir, '../plugin.manifest.json'), 'utf8')
    ) as {
      readonly entryPoints?: {
        readonly browser?: string;
        readonly server?: string;
        readonly jobs?: string;
      };
      readonly runtimeRequirements?: {
        readonly jobs?: string;
      };
    };

    expect(manifest.entryPoints?.browser).toBe('./dist/index.js');
    expect(manifest.entryPoints?.server).toBe('./dist/server.js');
    expect(manifest.entryPoints?.jobs).toBe('./dist/server-jobs.js');
    expect(manifest.runtimeRequirements?.jobs).toBe('waste-management.operations');
  });

  it('declares each existing Waste method and path once as a server handler', () => {
    const descriptors = pluginWasteManagement.serverHandlers ?? [];
    expect(descriptors).toHaveLength(71);
    expect(new Set(descriptors.map(({ path }) => path)).size).toBe(54);
    expect(new Set(descriptors.map(({ method, path }) => `${method} ${path}`)).size).toBe(71);
    expect(descriptors).toContainEqual(expect.objectContaining({
      path: '/api/v1/waste-management/email-monitoring/search',
      method: 'POST',
      actionId: 'waste-management.email-reminder-monitoring.read',
    }));
    expect(descriptors).toContainEqual(expect.objectContaining({
      path: '/api/v1/waste-management/fractions/impact-preview', method: 'POST',
      actionId: 'waste-management.master-data.manage',
    }));
    expect(descriptors).toContainEqual(
      expect.objectContaining({
        path: '/api/v1/waste-management/tours/merge',
        method: 'POST',
        actionId: 'waste-management.tours.manage',
      })
    );
    expect(descriptors).toContainEqual(
      expect.objectContaining({
        path: '/api/v1/waste-management/tours/annual-transfer',
        method: 'POST',
        actionId: 'waste-management.annual-transfer.execute',
      })
    );
  });

  it('declares the canonical free plugin route, module iam and job registrations', () => {
    expect(pluginWasteManagement.actions).toEqual(wasteManagementActionDefinitions);
    expect(wasteManagementActionDefinitions).toHaveLength(11);
    expect(wasteManagementActionDefinitions.slice(0, 10).map(({ id }) => id)).toEqual(
      wasteManagementPermissionDefinitions.map(({ id }) => id)
    );
    expect(wasteManagementActionDefinitions[10]).toMatchObject({
      id: 'waste-management.annual-transfer.execute',
      accessRequirement: {
        kind: 'tenant',
        moduleId: 'waste-management',
        actions: {
          mode: 'allOf',
          values: ['waste-management.tours.manage', 'waste-management.scheduling.manage'],
        },
      },
    });
    expect(pluginWasteManagement.navigation).toEqual([
      expect.objectContaining({
        id: 'waste-management.email-monitoring.navigation',
        requiredAction: 'waste-management.email-reminder-monitoring.read',
        section: 'system',
      }),
      {
        id: 'waste-management.navigation',
        to: '/plugins/waste-management',
        titleKey: 'wasteManagement.navigation.title',
        section: 'dataManagement',
        requiredAction: 'waste-management.read',
        accessRequirement: {
          kind: 'tenant',
          moduleId: 'waste-management',
          actions: { mode: 'allOf', values: ['waste-management.read'] },
        },
      },
    ]);
    expect(pluginWasteManagement.permissions).toEqual(wasteManagementPermissionDefinitions);
    expect(
      pluginWasteManagement.permissions
        .filter(
          ({ id }) =>
            id !== 'waste-management.export.execute' &&
            id !== 'waste-management.email-reminder-monitoring.read'
        )
        .map(({ descriptionKey: _descriptionKey, ...permission }) => permission)
    ).toEqual([
      { id: 'waste-management.read', titleKey: 'wasteManagement.permissions.read.title' },
      {
        id: 'waste-management.master-data.manage',
        titleKey: 'wasteManagement.permissions.masterDataManage.title',
      },
      {
        id: 'waste-management.tours.manage',
        titleKey: 'wasteManagement.permissions.toursManage.title',
      },
      {
        id: 'waste-management.scheduling.manage',
        titleKey: 'wasteManagement.permissions.schedulingManage.title',
      },
      {
        id: 'waste-management.import.execute',
        titleKey: 'wasteManagement.permissions.importExecute.title',
      },
      {
        id: 'waste-management.seed.execute',
        titleKey: 'wasteManagement.permissions.seedExecute.title',
      },
      {
        id: 'waste-management.reset.execute',
        titleKey: 'wasteManagement.permissions.resetExecute.title',
      },
      {
        id: 'waste-management.settings.manage',
        titleKey: 'wasteManagement.permissions.settingsManage.title',
      },
    ]);
    expect(pluginWasteManagement.permissions).toContainEqual(
      expect.objectContaining({
        id: 'waste-management.export.execute',
        titleKey: 'wasteManagement.permissions.exportExecute.title',
      })
    );
    expect(pluginWasteManagement.moduleIam).toEqual({
      moduleId: 'waste-management',
      permissionIds: [
        'waste-management.email-reminder-monitoring.read',
        'waste-management.read',
        'waste-management.master-data.manage',
        'waste-management.tours.manage',
        'waste-management.scheduling.manage',
        'waste-management.import.execute',
        'waste-management.export.execute',
        'waste-management.seed.execute',
        'waste-management.reset.execute',
        'waste-management.settings.manage',
      ],
      systemRoles: [
        {
          roleName: 'system_admin',
          permissionIds: [
            'waste-management.email-reminder-monitoring.read',
            'waste-management.read',
            'waste-management.master-data.manage',
            'waste-management.tours.manage',
            'waste-management.scheduling.manage',
            'waste-management.import.execute',
            'waste-management.export.execute',
            'waste-management.seed.execute',
            'waste-management.reset.execute',
            'waste-management.settings.manage',
          ],
        },
      ],
    });
    expect(pluginWasteManagement.moduleIam).toEqual(wasteManagementModuleIam);
    expect(pluginWasteManagement.routes).toHaveLength(2);
    expect(
      pluginWasteManagement.routes.find(({ id }) => id === 'waste-management.email-monitoring')
    ).toMatchObject({
      path: '/plugins/waste-management/email-monitoring',
      guard: 'waste-management.email-reminder-monitoring.read',
      accessRequirement: {
        kind: 'tenant',
        moduleId: 'waste-management',
        actions: { mode: 'allOf', values: ['waste-management.email-reminder-monitoring.read'] },
      },
    });
    expect(pluginWasteManagement.serverHandlers).toContainEqual(
      expect.objectContaining({
        path: '/api/v1/waste-management/email-monitoring',
        method: 'GET',
        actionId: 'waste-management.email-reminder-monitoring.read',
      })
    );
    expect(
      pluginWasteManagement.routes.find(({ id }) => id === 'waste-management.home')
    ).toMatchObject({
      id: 'waste-management.home',
      path: '/plugins/waste-management',
      guard: 'waste-management.read',
    });
    expect(
      pluginWasteManagement.routes
        .find(({ id }) => id === 'waste-management.home')
        ?.validateSearch?.({ tab: 'settings', page: '2' })
    ).toEqual({
      tab: 'settings',
      masterDataTab: 'locations',
      addressEntityType: 'region',
      addressParentId: undefined,
      addressSortBy: 'name',
      addressSortDirection: 'asc',
      fractionsView: 'list',
      toursView: 'list',
      locationsView: 'list',
      schedulingView: 'list',
      q: '',
      page: 2,
      pageSize: 100,
      fractionsStatus: 'all',
      status: 'all',
      tourStatus: 'all',
      tourValidityPeriod: 'all',
      shiftContext: 'all',
      fractionsSortBy: 'name',
      fractionsSortDirection: 'asc',
      locationSortMode: 'address',
      locationSortDirection: 'asc',
      regionId: undefined,
      cityId: undefined,
      wasteFractionId: undefined,
      collectionLocationId: undefined,
      tourId: undefined,
      duplicateFromTourId: undefined,
      tourWasteFractionId: undefined,
      firstDateFrom: undefined,
      firstDateTo: undefined,
      endDateFrom: undefined,
      endDateTo: undefined,
      schedulingEntryType: undefined,
      schedulingEntryId: undefined,
      schedulingTourId: undefined,
      schedulingOriginalDate: undefined,
      tourDateShiftId: undefined,
      globalDateShiftId: undefined,
    });
    expect(
      pluginWasteManagement.routes
        .find(({ id }) => id === 'waste-management.home')
        ?.validateSearch?.({})
    ).toEqual({
      tab: 'fractions',
      masterDataTab: 'fractions',
      addressEntityType: 'region',
      addressParentId: undefined,
      addressSortBy: 'name',
      addressSortDirection: 'asc',
      fractionsView: 'list',
      toursView: 'list',
      locationsView: 'list',
      schedulingView: 'list',
      q: '',
      page: 1,
      pageSize: 100,
      fractionsStatus: 'all',
      status: 'all',
      tourStatus: 'all',
      tourValidityPeriod: 'all',
      shiftContext: 'all',
      fractionsSortBy: 'name',
      fractionsSortDirection: 'asc',
      locationSortMode: 'address',
      locationSortDirection: 'asc',
      regionId: undefined,
      cityId: undefined,
      wasteFractionId: undefined,
      collectionLocationId: undefined,
      tourId: undefined,
      duplicateFromTourId: undefined,
      tourWasteFractionId: undefined,
      firstDateFrom: undefined,
      firstDateTo: undefined,
      endDateFrom: undefined,
      endDateTo: undefined,
      schedulingEntryType: undefined,
      schedulingEntryId: undefined,
      schedulingTourId: undefined,
      schedulingOriginalDate: undefined,
      tourDateShiftId: undefined,
      globalDateShiftId: undefined,
    });
    expect(pluginWasteManagement.jobTypes?.map((jobType) => jobType.jobTypeId)).toEqual([
      'waste-management.provision-tenant-database',
      'waste-management.tenant-readiness',
      'waste-management.initialize-data-source',
      'waste-management.apply-migrations',
      'waste-management.import-data',
      'waste-management.export-data',
      'waste-management.seed-data',
      'waste-management.reset-data',
      'waste-management.sync-mainserver',
      'waste-management.sync-waste-types',
      'waste-management.enrich-postal-codes',
      'waste-management.materialize-email-reminders',
      'waste-management.process-email-reminder-outbox',
    ]);
    const legacyProfileIds = new Set([
      'waste-management.geografie-abholorte',
      'waste-management.touren',
      'waste-management.ausweichtermine',
      'waste-management.ortsbezogene-tourtermine',
    ]);
    expect(
      pluginWasteManagement.importProfiles
        ?.filter(({ profileId }) => legacyProfileIds.has(profileId))
        .map(({ dataProfileId: _dataProfileId, sourceFormats, ...profile }) => ({
          ...profile,
          sourceFormats: sourceFormats.filter((format) => format !== 'application/json'),
        }))
    ).toEqual([
      {
        profileId: 'waste-management.geografie-abholorte',
        jobTypeId: 'waste-management.import-data',
        displayName: 'Geografie und Abholpunkte',
        sourceFormats: [
          'text/csv',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ],
        schemaVersion: '1.0.0',
        schemaStrategy: 'waste-management.geografie-abholorte.schema',
        mappingStrategy: 'waste-management.geografie-abholorte.mapping',
        validation: { mode: 'preflight-and-commit' },
      },
      {
        profileId: 'waste-management.touren',
        jobTypeId: 'waste-management.import-data',
        displayName: 'Touren',
        sourceFormats: [
          'text/csv',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ],
        schemaVersion: '2.0.0',
        schemaStrategy: 'waste-management.touren.schema',
        mappingStrategy: 'waste-management.touren.mapping',
        validation: { mode: 'preflight-and-commit' },
      },
      {
        profileId: 'waste-management.ausweichtermine',
        jobTypeId: 'waste-management.import-data',
        displayName: 'Ausweichtermine',
        sourceFormats: [
          'text/csv',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ],
        schemaVersion: '2.0.0',
        schemaStrategy: 'waste-management.ausweichtermine.schema',
        mappingStrategy: 'waste-management.ausweichtermine.mapping',
        validation: { mode: 'preflight-and-commit' },
      },
      {
        profileId: 'waste-management.ortsbezogene-tourtermine',
        jobTypeId: 'waste-management.import-data',
        displayName: 'Tourzuordnungen nach Fraktionen',
        sourceFormats: ['text/csv'],
        schemaVersion: '1.0.0',
        schemaStrategy: 'waste-management.ortsbezogene-tourtermine.schema',
        mappingStrategy: 'waste-management.ortsbezogene-tourtermine.mapping',
        validation: { mode: 'preflight-and-commit' },
      },
    ]);
    expect(pluginWasteManagement.importProfiles?.map(({ profileId }) => profileId)).toEqual([
      'waste-management.fraktionen',
      'waste-management.geografie-abholorte',
      'waste-management.abstandspresets',
      'waste-management.touren',
      'waste-management.abholort-tour-zuordnungen',
      'waste-management.tour-einsaetze',
      'waste-management.ausweichtermine',
      'waste-management.feiertagsregeln',
      'waste-management.portable-einstellungen',
      'waste-management.schadstoffmobil-termine',
      'waste-management.datenpaket',
      'waste-management.ortsbezogene-tourtermine',
    ]);
    expect(pluginWasteManagement.exportProfiles).toHaveLength(9);
  });

  it('adapts provision and reconcile to the existing tenant database job', () => {
    expect(pluginWasteManagement.tenantLifecycle).toEqual({
      contractVersion: 1,
      operations: [
        {
          operation: 'provision',
          jobTypeId: 'waste-management.provision-tenant-database',
        },
        {
          operation: 'reconcile',
          jobTypeId: 'waste-management.provision-tenant-database',
        },
        {
          operation: 'suspend',
          jobTypeId: 'waste-management.provision-tenant-database',
        },
        {
          operation: 'reactivate',
          jobTypeId: 'waste-management.provision-tenant-database',
        },
        {
          operation: 'readiness',
          jobTypeId: 'waste-management.tenant-readiness',
        },
      ],
      readinessChecks: [
        {
          checkId: 'waste-management.tenant-provisioning',
          titleKey: 'wasteManagement.readiness.provisioning',
          required: true,
          repairOperation: 'reconcile',
        },
        {
          checkId: 'waste-management.tenant-database-interface',
          titleKey: 'wasteManagement.readiness.managedInterface',
          required: true,
          repairOperation: 'reconcile',
        },
        {
          checkId: 'waste-management.iam-data-source-schema',
          titleKey: 'wasteManagement.readiness.iamSchema',
          required: true,
        },
      ],
    });
  });

  it('rejects old ready evidence without the required Waste IAM schema check', () => {
    const model = createPluginTenantReadinessReadModel({
      definition: {
        pluginId: pluginWasteManagement.id,
        ...pluginWasteManagement.tenantLifecycle!,
      },
      activation: {
        activationPolicy: 'optional',
        effectiveActive: true,
        updatedAt: '2026-09-27T10:00:00.000Z',
      },
      evidence: {
        accessState: 'active',
        readinessStatus: 'ready',
        desiredOperation: 'readiness',
        desiredGeneration: 1,
        completedGeneration: 1,
        readinessRevision: 'waste-tenant-database-v1',
        readinessChecks: [
          { checkId: 'waste-management.tenant-provisioning', status: 'ready' },
          { checkId: 'waste-management.tenant-database-interface', status: 'ready' },
        ],
        updatedAt: '2026-09-27T10:00:00.000Z',
      },
    });

    expect(model).toMatchObject({ status: 'blocked', evidenceState: 'invalid' });
    expect(evaluatePluginTenantAccess(model)).toEqual({
      allowed: false,
      reason: 'evidence_invalid',
    });
  });

  it('registers the canonical waste audit events for settings, master data and technical tools', () => {
    expect(pluginWasteManagement.auditEvents).toEqual(wasteManagementAuditEventDefinitions);
    expect(
      pluginWasteManagement.auditEvents?.filter(
        ({ eventType }) => eventType !== 'waste-management.export.started'
      )
    ).toEqual([
      {
        eventType: 'waste-management.settings.updated',
        titleKey: 'wasteManagement.audit.settingsUpdated',
      },
      {
        eventType: 'waste-management.fraction.created',
        titleKey: 'wasteManagement.audit.fractionCreated',
      },
      {
        eventType: 'waste-management.fraction.updated',
        titleKey: 'wasteManagement.audit.fractionUpdated',
      },
      {
        eventType: 'waste-management.region.created',
        titleKey: 'wasteManagement.audit.regionCreated',
      },
      {
        eventType: 'waste-management.region.updated',
        titleKey: 'wasteManagement.audit.regionUpdated',
      },
      {
        eventType: 'waste-management.region.deleted',
        titleKey: 'wasteManagement.audit.regionDeleted',
      },
      { eventType: 'waste-management.city.created', titleKey: 'wasteManagement.audit.cityCreated' },
      { eventType: 'waste-management.city.updated', titleKey: 'wasteManagement.audit.cityUpdated' },
      { eventType: 'waste-management.city.deleted', titleKey: 'wasteManagement.audit.cityDeleted' },
      {
        eventType: 'waste-management.street.created',
        titleKey: 'wasteManagement.audit.streetCreated',
      },
      {
        eventType: 'waste-management.street.updated',
        titleKey: 'wasteManagement.audit.streetUpdated',
      },
      {
        eventType: 'waste-management.street.deleted',
        titleKey: 'wasteManagement.audit.streetDeleted',
      },
      {
        eventType: 'waste-management.house-number.created',
        titleKey: 'wasteManagement.audit.houseNumberCreated',
      },
      {
        eventType: 'waste-management.house-number.updated',
        titleKey: 'wasteManagement.audit.houseNumberUpdated',
      },
      {
        eventType: 'waste-management.house-number.deleted',
        titleKey: 'wasteManagement.audit.houseNumberDeleted',
      },
      {
        eventType: 'waste-management.collection-location.created',
        titleKey: 'wasteManagement.audit.collectionLocationCreated',
      },
      {
        eventType: 'waste-management.collection-location.updated',
        titleKey: 'wasteManagement.audit.collectionLocationUpdated',
      },
      {
        eventType: 'waste-management.location-tour-link.created',
        titleKey: 'wasteManagement.audit.locationTourLinkCreated',
      },
      {
        eventType: 'waste-management.location-tour-link.updated',
        titleKey: 'wasteManagement.audit.locationTourLinkUpdated',
      },
      {
        eventType: 'waste-management.location-tour-link.deleted',
        titleKey: 'wasteManagement.audit.locationTourLinkDeleted',
      },
      {
        eventType: 'waste-management.location-tour-link.bulk-created',
        titleKey: 'wasteManagement.audit.locationTourLinkBulkCreated',
      },
      { eventType: 'waste-management.tour.created', titleKey: 'wasteManagement.audit.tourCreated' },
      { eventType: 'waste-management.tour.updated', titleKey: 'wasteManagement.audit.tourUpdated' },
      {
        eventType: 'waste-management.tour.validity-bulk-updated',
        titleKey: 'wasteManagement.audit.tourValidityBulkUpdated',
      },
      {
        eventType: 'waste-management.tour.merged',
        titleKey: 'wasteManagement.audit.tourMerged',
      },
      {
        eventType: 'waste-management.tour.status-bulk-updated',
        titleKey: 'wasteManagement.audit.tourStatusBulkUpdated',
      },
      {
        eventType: 'waste-management.tour.review-bulk-updated',
        titleKey: 'wasteManagement.audit.tourReviewBulkUpdated',
      },
      {
        eventType: 'waste-management.annual-tour-transfer.created',
        titleKey: 'wasteManagement.audit.annualTourTransferCreated',
      },
      {
        eventType: 'waste-management.tour-date-shift.created',
        titleKey: 'wasteManagement.audit.tourDateShiftCreated',
      },
      {
        eventType: 'waste-management.tour-date-shift.updated',
        titleKey: 'wasteManagement.audit.tourDateShiftUpdated',
      },
      {
        eventType: 'waste-management.tour-date-shift.deleted',
        titleKey: 'wasteManagement.audit.tourDateShiftDeleted',
      },
      {
        eventType: 'waste-management.global-date-shift.created',
        titleKey: 'wasteManagement.audit.globalDateShiftCreated',
      },
      {
        eventType: 'waste-management.global-date-shift.updated',
        titleKey: 'wasteManagement.audit.globalDateShiftUpdated',
      },
      {
        eventType: 'waste-management.global-date-shift.deleted',
        titleKey: 'wasteManagement.audit.globalDateShiftDeleted',
      },
      {
        eventType: 'waste-management.migrations.started',
        titleKey: 'wasteManagement.audit.migrationsStarted',
      },
      {
        eventType: 'waste-management.import.started',
        titleKey: 'wasteManagement.audit.importStarted',
      },
      { eventType: 'waste-management.seed.started', titleKey: 'wasteManagement.audit.seedStarted' },
      {
        eventType: 'waste-management.reset.started',
        titleKey: 'wasteManagement.audit.resetStarted',
      },
      {
        eventType: 'waste-management.mainserver-sync.started',
        titleKey: 'wasteManagement.audit.mainserverSyncStarted',
      },
      {
        eventType: 'waste-management.sync-waste-types.started',
        titleKey: 'wasteManagement.audit.syncWasteTypesStarted',
      },
      {
        eventType: 'waste-management.postal-code-enrichment.started',
        titleKey: 'wasteManagement.audit.postalCodeEnrichmentStarted',
      },
      {
        eventType: 'waste-management.datasource.reconfigured',
        titleKey: 'wasteManagement.audit.dataSourceInitialized',
      },
    ]);
    expect(pluginWasteManagement.auditEvents).toContainEqual({
      eventType: 'waste-management.export.started',
      titleKey: 'wasteManagement.audit.exportStarted',
    });
  });
});
