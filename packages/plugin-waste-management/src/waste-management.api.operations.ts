import { wasteManagementOperationsContract } from '@sva/waste-management-contracts';
import type { StudioJobDetail, StudioJobResponse } from '@sva/plugin-sdk';
import type {
  WasteGlobalDateShiftRecord,
  WasteHolidayRuleRecord,
  WasteHazardousImportOptions,
  WasteHazardousImportPreview,
  WasteLocationTourPickupDateRecord,
  WasteManagementSettingsRecord,
  WasteTourDateShiftRecord,
  WasteTourAssignmentRecord,
} from '@sva/waste-management-contracts';

import type {
  CreateWasteManagementGlobalDateShiftInput,
  CreateWasteManagementLocationTourPickupDateInput,
  CreateWasteManagementTourDateShiftInput,
  CreateWasteManagementTourAssignmentInput,
  PreviewWasteLocationTourPickupDateImportInput,
  PreviewWasteLocationTourPickupDateImportResult,
  StartWasteManagementImportInput,
  StartWasteManagementMainserverSyncInput,
  StartWasteManagementMigrationsInput,
  StartWasteManagementResetInput,
  StartWasteManagementSeedInput,
  UpdateWasteManagementGlobalDateShiftInput,
  UpdateWasteManagementHolidayRuleInput,
  UpdateWasteManagementLocationTourPickupDateInput,
  UpdateWasteManagementTourDateShiftInput,
  UpdateWasteManagementTourAssignmentInput,
  WasteManagementSettingsInput,
} from './waste-management.api.types.js';
import {
  requestWasteManagementJob,
  requestWasteManagementJobDetail,
  requestLatestWasteManagementJob,
  requestWasteManagementMutation,
  requestWasteManagementMutationResponse,
} from './waste-management.api.shared.js';

export * from './waste-management.api.operations.tours.js';

export const createWasteManagementTourAssignment = async (
  input: CreateWasteManagementTourAssignmentInput
): Promise<WasteTourAssignmentRecord> =>
  requestWasteManagementMutation('/api/v1/waste-management/tour-assignments', input);

export const updateWasteManagementTourAssignment = async (
  assignmentId: string,
  input: UpdateWasteManagementTourAssignmentInput
): Promise<WasteTourAssignmentRecord> =>
  requestWasteManagementMutation(
    `/api/v1/waste-management/tour-assignments/${encodeURIComponent(assignmentId)}`,
    input,
    'PUT'
  );

export const deleteWasteManagementTourAssignment = async (
  assignmentId: string
): Promise<Readonly<{ id: string }>> =>
  requestWasteManagementMutation(
    `/api/v1/waste-management/tour-assignments/${encodeURIComponent(assignmentId)}`,
    undefined,
    'DELETE'
  );

export const createWasteManagementTourDateShift = async (
  input: CreateWasteManagementTourDateShiftInput
): Promise<WasteTourDateShiftRecord> =>
  requestWasteManagementMutation('/api/v1/waste-management/tour-date-shifts', input);

export const updateWasteManagementTourDateShift = async (
  shiftId: string,
  input: UpdateWasteManagementTourDateShiftInput
): Promise<WasteTourDateShiftRecord> =>
  requestWasteManagementMutation(
    `/api/v1/waste-management/tour-date-shifts/${encodeURIComponent(shiftId)}`,
    input,
    'PUT'
  );

export const deleteWasteManagementTourDateShift = async (
  shiftId: string
): Promise<Readonly<{ id: string }>> =>
  requestWasteManagementMutation(
    `/api/v1/waste-management/tour-date-shifts/${encodeURIComponent(shiftId)}`,
    undefined,
    'DELETE'
  );

export const createWasteManagementGlobalDateShift = async (
  input: CreateWasteManagementGlobalDateShiftInput
): Promise<WasteGlobalDateShiftRecord> =>
  requestWasteManagementMutation('/api/v1/waste-management/global-date-shifts', input);

export const createWasteManagementLocationTourPickupDate = async (
  input: CreateWasteManagementLocationTourPickupDateInput
): Promise<WasteLocationTourPickupDateRecord> =>
  requestWasteManagementMutation('/api/v1/waste-management/location-tour-pickup-dates', input);

export const updateWasteManagementGlobalDateShift = async (
  shiftId: string,
  input: UpdateWasteManagementGlobalDateShiftInput
): Promise<WasteGlobalDateShiftRecord> =>
  requestWasteManagementMutation(
    `/api/v1/waste-management/global-date-shifts/${encodeURIComponent(shiftId)}`,
    input,
    'PUT'
  );

export const deleteWasteManagementGlobalDateShift = async (
  shiftId: string
): Promise<Readonly<{ id: string }>> =>
  requestWasteManagementMutation(
    `/api/v1/waste-management/global-date-shifts/${encodeURIComponent(shiftId)}`,
    undefined,
    'DELETE'
  );

export const updateWasteManagementLocationTourPickupDate = async (
  pickupDateId: string,
  input: UpdateWasteManagementLocationTourPickupDateInput
): Promise<WasteLocationTourPickupDateRecord> =>
  requestWasteManagementMutation(
    `/api/v1/waste-management/location-tour-pickup-dates/${encodeURIComponent(pickupDateId)}`,
    input,
    'PUT'
  );

export const deleteWasteManagementLocationTourPickupDate = async (
  pickupDateId: string
): Promise<Readonly<{ id: string }>> =>
  requestWasteManagementMutation(
    `/api/v1/waste-management/location-tour-pickup-dates/${encodeURIComponent(pickupDateId)}`,
    undefined,
    'DELETE'
  );

export type WasteManagementSettingsMutationResponse = Readonly<{
  data: WasteManagementSettingsRecord;
  requestId?: string;
  syncStatus?: 'queued' | 'failed';
  syncJob?: StudioJobResponse['data'];
}>;

export const updateWasteManagementSettings = async (
  input: WasteManagementSettingsInput
): Promise<WasteManagementSettingsMutationResponse> =>
  requestWasteManagementMutationResponse('/api/v1/waste-management/settings', input, 'PUT');

export const startWasteManagementHolidaySync =
  async (): Promise<WasteManagementSettingsRecord | null> =>
    requestWasteManagementMutation('/api/v1/waste-management/settings/holiday-sync', {}, 'POST');

export const retryWasteTenantProvisioning = async () =>
  requestWasteManagementJob('/api/v1/waste-management/settings/provisioning/retry', {});

export const updateWasteManagementHolidayRule = async (
  ruleId: string,
  input: UpdateWasteManagementHolidayRuleInput
): Promise<WasteHolidayRuleRecord> =>
  requestWasteManagementMutation(
    `/api/v1/waste-management/holiday-rules/${encodeURIComponent(ruleId)}`,
    input,
    'PUT'
  );

export const deleteWasteManagementHolidayRule = async (
  ruleId: string
): Promise<Readonly<{ id: string }>> =>
  requestWasteManagementMutation(
    `/api/v1/waste-management/holiday-rules/${encodeURIComponent(ruleId)}`,
    undefined,
    'DELETE'
  );

export const startWasteManagementInitialize = async (
  input: Readonly<{ targetSchema?: string }> = {}
) => requestWasteManagementJob('/api/v1/waste-management/tools/initialize', input);

export const startWasteManagementMigrations = async (input: StartWasteManagementMigrationsInput) =>
  requestWasteManagementJob('/api/v1/waste-management/tools/migrations', input);

export const startWasteManagementImport = async (input: StartWasteManagementImportInput) =>
  requestWasteManagementJob('/api/v1/waste-management/tools/imports', input);

export {
  startWasteManagementExport,
  uploadWasteManagementImportSource,
} from './waste-management.api.operations.data-exchange.js';

export const previewWasteLocationTourPickupDateImport = async (
  input: PreviewWasteLocationTourPickupDateImportInput
): Promise<PreviewWasteLocationTourPickupDateImportResult> =>
  requestWasteManagementMutation('/api/v1/waste-management/tools/imports/preview', input);

export const previewWasteHazardousImport = (
  blobRef: string,
  hazardous: WasteHazardousImportOptions
): Promise<WasteHazardousImportPreview> =>
  requestWasteManagementMutation('/api/v1/waste-management/tools/imports/preview', {
    importProfileId: wasteManagementOperationsContract.importProfileIds.hazardousCollectionDates,
    sourceFormat: 'text/csv',
    blobRef,
    hazardous,
  });

export const startWasteManagementSeed = async (input: StartWasteManagementSeedInput = {}) =>
  requestWasteManagementJob('/api/v1/waste-management/tools/seed', {
    seedKey: input.seedKey ?? 'baseline',
  });

export const startWasteManagementMainserverSync = async (
  input: StartWasteManagementMainserverSyncInput = {}
) => requestWasteManagementJob('/api/v1/waste-management/tools/mainserver-sync', input);

export const startWasteManagementSyncWasteTypes = async () =>
  requestWasteManagementJob('/api/v1/waste-management/tools/sync-waste-types', {});

export const startWasteManagementPostalCodeEnrichment = async () =>
  requestWasteManagementJob('/api/v1/waste-management/tools/postal-codes/enrich', {});

export const startWasteManagementReset = async (input: StartWasteManagementResetInput) =>
  requestWasteManagementJob('/api/v1/waste-management/tools/reset', input);

export const deleteWasteManagementHistoryJob = async (
  jobId: string
): Promise<Readonly<{ id: string }>> =>
  requestWasteManagementMutation(
    `/api/v1/plugin-operations/jobs/${encodeURIComponent(jobId)}`,
    undefined,
    'DELETE'
  );

export const getWasteManagementJobDetail = async (
  jobId: string,
  init?: RequestInit
): Promise<StudioJobDetail> => requestWasteManagementJobDetail(jobId, init);

export const getLatestWasteManagementJob = requestLatestWasteManagementJob;
