import { describe, expect, it } from 'vitest';

import {
  pluginPoi,
  pluginPoiActionDefinitions,
  pluginPoiPermissionDefinitions,
} from '../src/plugin.js';
import { pluginPoiTranslations } from '../src/plugin.translations.js';

describe('pluginPoi contract', () => {
  it('keeps the canonical standard content contract', () => {
    expect(pluginPoi.navigation).toEqual([
      {
        id: 'poi.navigation',
        to: '/admin/poi',
        titleKey: 'poi.navigation.title',
        section: 'dataManagement',
        requiredAction: 'poi.read',
        accessRequirement: {
          kind: 'tenant',
          moduleId: 'poi',
          actions: { mode: 'allOf', values: ['poi.read'] },
          resourceContext: 'collection',
        },
      },
    ]);
    expect(pluginPoi.actions?.map((action) => action.id)).toEqual([
      'poi.create',
      'poi.edit',
      'poi.update',
      'poi.delete',
    ]);
    expect(pluginPoi.actions).toEqual(pluginPoiActionDefinitions);
    expect(pluginPoi.permissions).toEqual(pluginPoiPermissionDefinitions);
    expect(pluginPoi.adminResources).toEqual([
      expect.objectContaining({
        resourceId: 'poi.content',
        basePath: 'poi',
        contentUi: {
          contentType: 'poi.point-of-interest',
          bindings: {
            list: { bindingKey: 'poiList' },
            detail: { bindingKey: 'poiDetail' },
            editor: { bindingKey: 'poiEditor' },
          },
        },
      }),
    ]);
  });
});

describe('pluginPoi app settings rights (#2190, ADR-073)', () => {
  const appConfiguration = ['poi.appConfiguration.read', 'poi.appConfiguration.update'];

  it('adds the rights for the opening-times settings and keeps the content rights', () => {
    expect(pluginPoi.permissions?.map((permission) => permission.id)).toEqual([
      'poi.read',
      'poi.create',
      'poi.update',
      'poi.delete',
      ...appConfiguration,
    ]);
    expect(pluginPoiTranslations.de.poi.permissions).toEqual({
      appConfigurationRead: 'Orte-Einstellungen der App ansehen',
      appConfigurationUpdate: 'Orte-Einstellungen der App bearbeiten',
    });
    expect(pluginPoiTranslations.en.poi.permissions).toEqual({
      appConfigurationRead: 'View app place settings',
      appConfigurationUpdate: 'Edit app place settings',
    });
  });

  it('seeds the rights into the module IAM baseline and only the system admin role', () => {
    expect(pluginPoi.moduleIam?.permissionIds).toEqual(
      expect.arrayContaining(['poi.read', ...appConfiguration])
    );
    expect(pluginPoi.moduleIam?.systemRoles).toEqual([
      {
        roleName: 'system_admin',
        permissionIds: ['poi.read', 'poi.create', 'poi.update', 'poi.delete', ...appConfiguration],
      },
    ]);
  });
});
