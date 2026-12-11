import {
  createStandardContentPluginDefinition,
  createStandardContentPluginContribution,
  definePluginModuleIamContract,
  definePluginPermissions,
  type PluginDefinition,
} from '@sva/plugin-sdk';

import { POI_CONTENT_TYPE } from './poi.constants.js';
import { pluginPoiTranslations } from './plugin.translations.js';

const contentContribution = createStandardContentPluginContribution({
  pluginId: 'poi',
  displayName: 'Orte',
  contentType: POI_CONTENT_TYPE,
  titleKey: 'poi.navigation.title',
  listBindingKey: 'poiList',
  detailBindingKey: 'poiDetail',
  editorBindingKey: 'poiEditor',
});

const appConfigurationPermissionIds = ['poi.appConfiguration.read', 'poi.appConfiguration.update'] as const;

/**
 * The content plugin also owns the opening-times settings of the app. Their page lives under
 * App › Module in the host and writes through the shared app configuration reconciliation
 * (#2190, ADR-073). The standard contract seeds only `system_admin`, which gets both rights.
 */
const standardPoiContribution: typeof contentContribution = {
  ...contentContribution,
  permissions: [
    ...contentContribution.permissions,
    ...definePluginPermissions('poi', [
      { id: 'poi.appConfiguration.read', titleKey: 'poi.permissions.appConfigurationRead' },
      { id: 'poi.appConfiguration.update', titleKey: 'poi.permissions.appConfigurationUpdate' },
    ]),
  ],
  moduleIam: definePluginModuleIamContract('poi', {
    ...contentContribution.moduleIam,
    permissionIds: [...contentContribution.moduleIam.permissionIds, ...appConfigurationPermissionIds],
    systemRoles: contentContribution.moduleIam.systemRoles.map((role) => ({
      ...role,
      permissionIds: [...role.permissionIds, ...appConfigurationPermissionIds],
    })),
  }),
};

export const pluginPoiPermissionDefinitions = standardPoiContribution.permissions;

export const pluginPoiActionDefinitions = standardPoiContribution.actions;

export const pluginPoi: PluginDefinition = createStandardContentPluginDefinition({
  pluginId: 'poi',
  displayName: 'Orte',
  requiredTenantModuleIds: ['categories'],
  contribution: standardPoiContribution,
  translations: pluginPoiTranslations,
});
