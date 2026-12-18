import {
  createStandardContentPluginDefinition,
  createStandardContentPluginContribution,
  definePluginModuleIamContract,
  definePluginPermissions,
  type PluginDefinition,
} from '@sva/plugin-sdk';

import { EVENTS_CONTENT_TYPE } from './events.constants.js';
import { pluginEventsTranslations } from './plugin.translations.js';

const contentContribution = createStandardContentPluginContribution({
  pluginId: 'events',
  displayName: 'Events',
  contentType: EVENTS_CONTENT_TYPE,
  titleKey: 'events.navigation.title',
  listBindingKey: 'eventsList',
  detailBindingKey: 'eventsDetail',
  editorBindingKey: 'eventsEditor',
});

const appConfigurationPermissionIds = [
  'events.appConfiguration.read',
  'events.appConfiguration.update',
] as const;

/**
 * The content plugin also owns the events settings of the app. Their page lives under App › Module
 * in the host and writes through the shared app configuration reconciliation (#2189, ADR-073).
 */
const standardEventsContribution: typeof contentContribution = {
  ...contentContribution,
  permissions: [
    ...contentContribution.permissions,
    ...definePluginPermissions('events', [
      { id: 'events.appConfiguration.read', titleKey: 'events.permissions.appConfigurationRead' },
      {
        id: 'events.appConfiguration.update',
        titleKey: 'events.permissions.appConfigurationUpdate',
      },
    ]),
  ],
  moduleIam: definePluginModuleIamContract('events', {
    ...contentContribution.moduleIam,
    permissionIds: [...contentContribution.moduleIam.permissionIds, ...appConfigurationPermissionIds],
    systemRoles: contentContribution.moduleIam.systemRoles.map((role) => ({
      ...role,
      permissionIds: [...role.permissionIds, ...appConfigurationPermissionIds],
    })),
  }),
};

export const pluginEventsPermissionDefinitions = standardEventsContribution.permissions;

export const pluginEventsActionDefinitions = standardEventsContribution.actions;

export const pluginEvents: PluginDefinition = createStandardContentPluginDefinition({
  pluginId: 'events',
  displayName: 'Events',
  requiredTenantModuleIds: ['categories'],
  contribution: standardEventsContribution,
  translations: pluginEventsTranslations,
});
