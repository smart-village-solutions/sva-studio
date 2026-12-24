import { describe, expect, it } from 'vitest';

import { appModuleAccess, appModuleIds, appSettingsPageIds } from './app-configuration-access';

describe('App module access', () => {
  it('derives each module page access from the field register', () => {
    expect(appModuleIds).toEqual(['weather', 'poi', 'events', 'vouchers', 'news']);
    expect(appModuleAccess('weather').read.actions.values).toEqual([
      'weather.appConfiguration.read',
    ]);
    expect(appModuleAccess('weather').update.actions.values).toEqual([
      'weather.appConfiguration.read',
      'weather.appConfiguration.update',
    ]);
    expect(appModuleAccess('poi')).toMatchObject({
      pluginId: 'poi',
      read: { moduleId: 'poi', actions: { values: ['poi.appConfiguration.read'] } },
      update: {
        moduleId: 'poi',
        actions: { values: ['poi.appConfiguration.read', 'poi.appConfiguration.update'] },
      },
    });
    expect(appModuleAccess('events').update.actions.values).toEqual([
      'events.appConfiguration.read',
      'events.appConfiguration.update',
    ]);
    expect(appModuleAccess('vouchers').update.actions.values).toEqual([
      'vouchers.appConfiguration.read',
      'vouchers.appConfiguration.update',
    ]);
  });

  it('lists the read rights that open App › Module', () => {
    // Same list as `appModuleReadPermissions` in packages/routing/src/app-admin-route-definitions.ts;
    // a new module in the register fails here until both lists name it.
    expect(
      appModuleIds.map((moduleId) => appModuleAccess(moduleId).read.actions.values[0]).sort()
    ).toEqual([
      'events.appConfiguration.read',
      'news.appConfiguration.read',
      'poi.appConfiguration.read',
      'vouchers.appConfiguration.read',
      'weather.appConfiguration.read',
    ]);
  });

  it('keeps the settings pages directly under App out of App › Module (#2180 Menüfolge)', () => {
    expect(appSettingsPageIds).toEqual(['app-general']);
    expect(appModuleIds).not.toContain('app-general');
    expect(appModuleAccess('app-general').update.actions.values).toEqual([
      'app-general.appConfiguration.read',
      'app-general.appConfiguration.update',
    ]);
  });
});
