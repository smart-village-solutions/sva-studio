import { describe, expect, it } from 'vitest';
import {
  beginSessionAccessRevalidation,
  publishSessionAccessSnapshot,
  readSessionAccessSnapshot,
  resetSessionAccessSnapshot,
} from '@sva/plugin-sdk';

import {
  captureWasteTourAssignmentWriteAccess,
  deriveWasteManagementUiAccess,
  getWasteManagementNavigationContext,
} from '../src/waste-management.ui-access.js';

describe('waste-management.ui-access', () => {
  it('keeps the displayed context while holding tour assignment writes for verification', () => {
    const snapshot = {
      isResolved: true,
      subjectId: 'account-1',
      instanceId: 'tenant-1',
      organizationId: null,
      permissionActions: ['waste-management.read', 'waste-management.tours.manage'],
      assignedModules: ['waste-management'],
      roles: [],
    };
    try {
      publishSessionAccessSnapshot(snapshot);
      const context = JSON.stringify(['account-1', 'tenant-1', null]);
      expect(getWasteManagementNavigationContext(readSessionAccessSnapshot())).toBe(context);
      const canContinue = captureWasteTourAssignmentWriteAccess(context);
      expect(canContinue?.()).toBe(true);
      beginSessionAccessRevalidation();
      expect(getWasteManagementNavigationContext(readSessionAccessSnapshot())).toBe(context);
      expect(captureWasteTourAssignmentWriteAccess(context)).toBeNull();
      expect(canContinue?.()).toBe(false);
      publishSessionAccessSnapshot(snapshot);
      expect(captureWasteTourAssignmentWriteAccess(context)?.()).toBe(true);
    } finally {
      resetSessionAccessSnapshot();
    }
  });
  it('keeps read-only users away from settings and tools tabs', () => {
    const access = deriveWasteManagementUiAccess(['waste-management.read']);

    expect(access.visibleTabIds).toEqual(['fractions', 'tours', 'locations', 'masterData', 'scheduling', 'tourAssignments']);
    expect(access.canAccessSettings).toBe(false);
    expect(access.canAccessTools).toBe(false);
    expect(access.canRunInitialize).toBe(false);
    expect(access.canRunMigrations).toBe(false);
    expect(access.canRunImport).toBe(false);
    expect(access.canRunExport).toBe(false);
    expect(access.canRunSeed).toBe(false);
    expect(access.canRunReset).toBe(false);
    expect(access.canEnrichPostalCodes).toBe(false);
    expect(access.canDuplicateTour).toBe(false);
    expect(access.canManageScheduling).toBe(false);
    expect(access.canOpenJobDetails).toBe(false);
  });

  it('exposes monitoring job links only with monitoring read access', () => {
    expect(
      deriveWasteManagementUiAccess(['waste-management.import.execute']).canOpenJobDetails
    ).toBe(false);
    expect(
      deriveWasteManagementUiAccess(['waste-management.import.execute', 'iam.monitoring.read'])
        .canOpenJobDetails
    ).toBe(true);
  });

  it('allows postal-code enrichment only with master-data management access', () => {
    const access = deriveWasteManagementUiAccess([
      'waste-management.read',
      'waste-management.master-data.manage',
    ]);

    expect(access.canEnrichPostalCodes).toBe(true);
    expect(access.canAccessTools).toBe(true);
    expect(access.visibleTabIds).toContain('tools');
  });

  it('maps granular permissions to the matching settings and tools capabilities', () => {
    const access = deriveWasteManagementUiAccess([
      'waste-management.read',
      'waste-management.settings.manage',
      'waste-management.import.execute',
      'waste-management.export.execute',
      'waste-management.reset.execute',
    ]);

    expect(access.visibleTabIds).toEqual([
      'fractions',
      'tours',
      'locations',
      'masterData',
      'scheduling',
      'tourAssignments',
      'output',
      'tools',
      'settings',
    ]);
    expect(access.canAccessSettings).toBe(true);
    expect(access.canAccessTools).toBe(true);
    expect(access.canRunInitialize).toBe(true);
    expect(access.canRunMigrations).toBe(true);
    expect(access.canRunImport).toBe(true);
    expect(access.canRunExport).toBe(true);
    expect(access.canRunSeed).toBe(false);
    expect(access.canRunReset).toBe(true);
    expect(access.canDuplicateTour).toBe(false);
    expect(access.canManageScheduling).toBe(false);
  });

  it('shows duplicate action only when user can manage tours and scheduling', () => {
    expect(
      deriveWasteManagementUiAccess(['waste-management.read', 'waste-management.tours.manage'])
        .canDuplicateTour
    ).toBe(false);

    expect(
      deriveWasteManagementUiAccess([
        'waste-management.read',
        'waste-management.tours.manage',
        'waste-management.scheduling.manage',
      ]).canDuplicateTour
    ).toBe(true);
  });

  it('allows the mainserver sync action with scheduling management access', () => {
    const access = deriveWasteManagementUiAccess([
      'waste-management.read',
      'waste-management.scheduling.manage',
    ]);

    expect(access.canRunMainserverSync).toBe(true);
    expect(access.canManageScheduling).toBe(true);
    expect(access.canAccessTools).toBe(true);
    expect(access.visibleTabIds).toEqual([
      'fractions',
      'tours',
      'locations',
      'masterData',
      'scheduling',
      'tourAssignments',
      'tools',
    ]);
  });
});
