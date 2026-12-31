import { describe, expect, it } from 'vitest';

import {
  configureContentPermissionMetadata,
  getManagedPermissionMetadata,
  isRootOnlyPermissionKey,
  isTenantVisiblePermissionKey,
  listManagedPermissionMetadata,
} from './managed-permissions.js';

describe('managed-permissions', () => {
  it('publishes the centrally managed waste-management permissions for admin flows', () => {
    expect(listManagedPermissionMetadata()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          permissionKey: 'app.read',
          moduleId: 'app',
        }),
        expect.objectContaining({
          permissionKey: 'cockpit.read',
          moduleId: 'cockpit',
        }),
        expect.objectContaining({
          permissionKey: 'iam.accounts.delete',
          moduleId: 'iam',
        }),
        expect.objectContaining({
          permissionKey: 'waste-management.read',
          moduleId: 'waste-management',
        }),
        expect.objectContaining({
          permissionKey: 'waste-management.settings.manage',
          moduleId: 'waste-management',
        }),
      ])
    );
  });

  it('resolves managed permission metadata by key', () => {
    expect(getManagedPermissionMetadata('waste-management.tours.manage')).toEqual({
      permissionKey: 'waste-management.tours.manage',
      moduleId: 'waste-management',
      description: 'Touren im Waste-Management verwalten',
      runtimeScope: 'instance',
    });
    expect(getManagedPermissionMetadata('content.read')).toEqual({
      permissionKey: 'content.read',
      moduleId: 'content',
      runtimeScope: 'record',
      isScopeAssignable: true,
      supportedAccessScopes: ['all', 'own', 'organization'],
    });
    expect(getManagedPermissionMetadata('app.read')).toEqual({
      permissionKey: 'app.read',
      moduleId: 'app',
      description: 'App-Link in der Sidebar anzeigen',
      runtimeScope: 'instance',
    });
    expect(getManagedPermissionMetadata('iam.accounts.delete')).toEqual({
      permissionKey: 'iam.accounts.delete',
      moduleId: 'iam',
      description: 'Tenant-Accounts löschen',
      runtimeScope: 'instance',
    });
    expect(getManagedPermissionMetadata('instance.registry.manage')).toEqual({
      permissionKey: 'instance.registry.manage',
      moduleId: 'instance',
      description: 'Manage instance registry and provisioning',
      runtimeScope: 'instance',
    });
  });

  it('distinguishes tenant-visible permissions from root-only permissions', () => {
    expect(isRootOnlyPermissionKey('instance.registry.manage')).toBe(true);
    expect(isTenantVisiblePermissionKey('instance.registry.manage')).toBe(false);
    expect(isTenantVisiblePermissionKey('content.read')).toBe(true);
  });

  it('classifies every managed permission with an explicit runtime scope', () => {
    for (const permission of listManagedPermissionMetadata()) {
      expect(permission.runtimeScope).toMatch(/^(instance|record|organization_context)$/);
    }
  });

  it('does not duplicate record-scoped permissions declared by module contracts', () => {
    configureContentPermissionMetadata([
      { requiredReadAction: 'news.read' },
      { requiredReadAction: 'news.read' },
    ]);
    const newsReadPermissions = listManagedPermissionMetadata().filter(
      (permission) => permission.permissionKey === 'news.read'
    );

    expect(newsReadPermissions).toHaveLength(1);
  });
});

it('replaces registered scopes without inventing actions or inheriting a previous snapshot', () => {
  configureContentPermissionMetadata([
    { requiredReadAction: 'example.first.read', requiredDeleteAction: 'example.first.delete' },
    { requiredReadAction: 'example.second.read', requiredUpdateAction: 'example.second.update' },
  ]);
  for (const key of [
    'example.first.read',
    'example.first.delete',
    'example.second.read',
    'example.second.update',
    'content.transferOwnership',
    'content.publish',
  ]) {
    expect(getManagedPermissionMetadata(key)).toMatchObject({
      runtimeScope: 'record',
      isScopeAssignable: true,
      supportedAccessScopes: ['all', 'own', 'organization'],
    });
  }
  for (const key of [
    'example.first.create',
    'example.second.delete',
    'example.first.update',
    'news.read',
  ]) {
    expect(getManagedPermissionMetadata(key)).toBeUndefined();
  }
  configureContentPermissionMetadata([]);
  expect(getManagedPermissionMetadata('example.second.read')).toBeUndefined();
});
