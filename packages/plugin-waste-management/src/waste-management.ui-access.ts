import {
  readSessionAccessSnapshot,
  readVerifiedSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
  type SessionAccessSnapshot,
} from '@sva/plugin-sdk';
import { useMemo, useSyncExternalStore } from 'react';

import type { WasteManagementTabId } from './search-params.js';

const readOnlyTabIds = [
  'fractions',
  'tours',
  'locations',
  'masterData',
  'scheduling',
  'tourAssignments',
] as const satisfies readonly WasteManagementTabId[];

export type WasteManagementUiAccess = Readonly<{
  visibleTabIds: readonly WasteManagementTabId[];
  canAccessSettings: boolean;
  canAccessTools: boolean;
  canDuplicateTour: boolean;
  canManageTours: boolean;
  canManageScheduling: boolean;
  canManageMasterData: boolean;
  canRunInitialize: boolean;
  canRunMigrations: boolean;
  canEnrichPostalCodes: boolean;
  canRunImport: boolean;
  canRunExport: boolean;
  canRunSeed: boolean;
  canRunReset: boolean;
  canRunMainserverSync: boolean;
  canDeleteHistoryEntries: boolean;
  canOpenJobDetails: boolean;
}>;

export const deriveWasteManagementUiAccess = (
  permissionActions: readonly string[],
  currentTab?: WasteManagementTabId
): WasteManagementUiAccess => {
  const grantedPermissions = new Set(permissionActions);
  const canAccessSettings = grantedPermissions.has('waste-management.settings.manage');
  const canRunInitialize = canAccessSettings;
  const canRunMigrations = canAccessSettings;
  const canRunImport = grantedPermissions.has('waste-management.import.execute');
  const canRunExport = grantedPermissions.has('waste-management.export.execute');
  const canRunSeed = grantedPermissions.has('waste-management.seed.execute');
  const canRunReset = grantedPermissions.has('waste-management.reset.execute');
  const canEnrichPostalCodes = grantedPermissions.has('waste-management.master-data.manage');
  const canManageMasterData = canEnrichPostalCodes;
  const canManageTours = grantedPermissions.has('waste-management.tours.manage');
  const canManageScheduling = grantedPermissions.has('waste-management.scheduling.manage');
  const canAccessTools =
    canRunInitialize ||
    canRunMigrations ||
    canRunImport ||
    canRunExport ||
    canRunSeed ||
    canRunReset ||
    canEnrichPostalCodes ||
    canManageScheduling;
  const visibleTabIds: WasteManagementTabId[] = [...readOnlyTabIds];

  if (canAccessSettings) {
    visibleTabIds.push('output');
  }

  if (canAccessTools) {
    visibleTabIds.push('tools');
  }

  if (canAccessSettings) {
    visibleTabIds.push('settings');
  }

  if (currentTab && visibleTabIds.includes(currentTab) === false) {
    visibleTabIds.push(currentTab);
  }

  return {
    visibleTabIds,
    canAccessSettings,
    canAccessTools,
    canDuplicateTour: canManageTours && canManageScheduling,
    canManageTours,
    canManageScheduling,
    canManageMasterData,
    canRunInitialize,
    canRunMigrations,
    canEnrichPostalCodes,
    canRunImport,
    canRunExport,
    canRunSeed,
    canRunReset,
    canRunMainserverSync: canManageScheduling,
    canDeleteHistoryEntries: false,
    canOpenJobDetails: grantedPermissions.has('iam.monitoring.read'),
  };
};

const canReadWasteManagement = (access: SessionAccessSnapshot) =>
  access.isResolved &&
  access.assignedModules.includes('waste-management') &&
  access.permissionActions.includes('waste-management.read');

const getWasteManagementContextKey = ({
  subjectId,
  instanceId,
  organizationId,
}: SessionAccessSnapshot): string | null =>
  subjectId && instanceId && organizationId !== undefined
    ? JSON.stringify([subjectId, instanceId, organizationId])
    : null;

export const getWasteManagementNavigationContext = (access: SessionAccessSnapshot) =>
  canReadWasteManagement(access) || !access.isResolved
    ? getWasteManagementContextKey(access)
    : null;

export const captureWasteTourAssignmentWriteAccess = (contextKey: string) => {
  const access = readVerifiedSessionAccessSnapshot();
  if (
    !access ||
    !canReadWasteManagement(access) ||
    !access.permissionActions.includes('waste-management.tours.manage') ||
    getWasteManagementContextKey(access) !== contextKey
  ) {
    return null;
  }

  return () => readVerifiedSessionAccessSnapshot() === access;
};

export const useWasteManagementUiAccess = (currentTab?: WasteManagementTabId) => {
  const sessionAccess = useSyncExternalStore(
    subscribeSessionAccessSnapshot,
    readSessionAccessSnapshot,
    readSessionAccessSnapshot
  );

  return useMemo(
    () => ({
      ...deriveWasteManagementUiAccess(
        sessionAccess.permissionActions,
        sessionAccess.isResolved ? undefined : currentTab
      ),
      isResolved: sessionAccess.isResolved,
      hasError: sessionAccess.hasError,
      canRead: canReadWasteManagement(sessionAccess),
      contextKey: getWasteManagementContextKey(sessionAccess),
    }),
    [currentTab, sessionAccess]
  );
};
