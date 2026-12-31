import { describe, expect, it } from 'vitest';

import {
  pluginEvents,
  pluginEventsActionDefinitions,
  pluginEventsPermissionDefinitions,
} from '../src/plugin.js';
import { pluginEventsTranslations } from '../src/plugin.translations.js';

describe('pluginEvents contract', () => {
  it('uses the approved German editorial terminology', () => {
    expect(pluginEvents.displayName).toBe('Events');
    expect(pluginEventsTranslations.de.events.navigation.title).toBe('Veranstaltungen');
    expect(pluginEventsTranslations.de.events.fields.title).toBe('Überschrift');
    expect(pluginEventsTranslations.en.events.navigation.title).toBe('Events');
  });

  it('keeps the canonical standard content contract', () => {
    expect(pluginEvents.navigation).toEqual([
      {
        id: 'events.navigation',
        to: '/admin/events',
        titleKey: 'events.navigation.title',
        section: 'dataManagement',
        requiredAction: 'events.read',
        accessRequirement: {
          kind: 'tenant',
          moduleId: 'events',
          actions: { mode: 'allOf', values: ['events.read'] },
          resourceContext: 'collection',
        },
      },
    ]);
    expect(pluginEvents.actions?.map((action) => action.id)).toEqual([
      'events.create',
      'events.edit',
      'events.update',
      'events.delete',
    ]);
    expect(pluginEvents.actions).toEqual(pluginEventsActionDefinitions);
    expect(pluginEvents.permissions).toEqual(pluginEventsPermissionDefinitions);
    expect(pluginEvents.adminResources).toEqual([
      expect.objectContaining({
        resourceId: 'events.content',
        basePath: 'events',
        contentUi: {
          contentType: 'events.event-record',
          bindings: {
            list: { bindingKey: 'eventsList' },
            detail: { bindingKey: 'eventsDetail' },
            editor: { bindingKey: 'eventsEditor' },
          },
        },
      }),
    ]);
  });
});

describe('pluginEvents app settings rights (#2189, ADR-073)', () => {
  const appConfiguration = ['events.appConfiguration.read', 'events.appConfiguration.update'];

  it('declares the rights for the events settings of the app', () => {
    expect(pluginEvents.permissions?.map((permission) => permission.id)).toEqual(
      expect.arrayContaining(['events.read', ...appConfiguration])
    );
    expect(pluginEventsTranslations.de.events.permissions).toEqual({
      read: 'Veranstaltungen lesen',
      appConfigurationRead: 'Event-Einstellungen der App ansehen',
      appConfigurationUpdate: 'Event-Einstellungen der App bearbeiten',
    });
    expect(pluginEventsTranslations.en.events.permissions).toEqual({
      read: 'Read events',
      appConfigurationRead: 'View the app’s event settings',
      appConfigurationUpdate: 'Edit the app’s event settings',
    });
  });

  it('seeds the rights into the module IAM baseline and the system admin role', () => {
    expect(pluginEvents.moduleIam?.permissionIds).toEqual(
      expect.arrayContaining(['events.read', ...appConfiguration])
    );
    expect(pluginEvents.moduleIam?.systemRoles[0]).toMatchObject({ roleName: 'system_admin' });
    expect(pluginEvents.moduleIam?.systemRoles[0]?.permissionIds).toEqual(
      expect.arrayContaining(['events.delete', ...appConfiguration])
    );
  });
});
