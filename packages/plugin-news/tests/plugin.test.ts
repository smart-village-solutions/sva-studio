import { describe, expect, it } from 'vitest';

import {
  pluginNews,
  pluginNewsActionDefinitions,
  pluginNewsPermissionDefinitions,
} from '../src/plugin.js';
import { pluginNewsTranslations } from '../src/plugin.translations.js';

describe('pluginNews contract', () => {
  it('keeps the canonical standard content contract', () => {
    expect(pluginNews.navigation).toEqual([
      {
        id: 'news.navigation',
        to: '/admin/news',
        titleKey: 'news.navigation.title',
        section: 'dataManagement',
        requiredAction: 'news.read',
        accessRequirement: {
          kind: 'tenant',
          moduleId: 'news',
          actions: { mode: 'allOf', values: ['news.read'] },
          resourceContext: 'collection',
        },
      },
    ]);
    expect(pluginNews.actions).toEqual(pluginNewsActionDefinitions);
    expect(pluginNews.permissions).toEqual(pluginNewsPermissionDefinitions);
    expect(pluginNews.adminResources).toEqual([
      expect.objectContaining({
        resourceId: 'news.content',
        basePath: 'news',
        contentUi: {
          contentType: 'news.article',
          bindings: {
            list: { bindingKey: 'newsList' },
            detail: { bindingKey: 'newsDetail' },
            editor: { bindingKey: 'newsEditor' },
          },
        },
      }),
    ]);
  });
});

describe('news rights of the app configuration (#2188, ADR-073)', () => {
  const appConfiguration = ['news.appConfiguration.read', 'news.appConfiguration.update'];

  it('names the rights in the role management in both languages', () => {
    expect(pluginNewsTranslations.de.news.permissions).toMatchObject({
      appConfigurationRead: 'Nachrichten-Einstellungen der App ansehen',
      appConfigurationUpdate: 'Nachrichten-Einstellungen der App bearbeiten',
    });
    expect(pluginNewsTranslations.en.news.permissions).toMatchObject({
      appConfigurationRead: 'View the app’s news settings',
      appConfigurationUpdate: 'Edit the app’s news settings',
    });
  });

  it('seeds the rights into the module IAM baseline and only the system admin role', () => {
    expect(pluginNews.moduleIam?.permissionIds).toEqual(expect.arrayContaining(appConfiguration));
    expect(pluginNews.moduleIam?.systemRoles).toEqual([
      { roleName: 'system_admin', permissionIds: expect.arrayContaining(appConfiguration) },
    ]);
  });
});
