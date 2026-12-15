import {
  definePluginModuleIamContract,
  definePluginPermissions,
  type PluginDefinition,
} from '@sva/plugin-sdk';

const permissionIds = ['weather.appConfiguration.read', 'weather.appConfiguration.update'];

/**
 * Grants the weather settings of the app. The page lives under App › Module in the host and
 * writes through the shared app configuration reconciliation; this plugin only owns the rights.
 */
export const pluginWeather: PluginDefinition = {
  id: 'weather',
  displayName: 'Wetter',
  permissions: definePluginPermissions('weather', [
    { id: 'weather.appConfiguration.read', titleKey: 'weather.permissions.read' },
    { id: 'weather.appConfiguration.update', titleKey: 'weather.permissions.update' },
  ]),
  moduleIam: definePluginModuleIamContract('weather', {
    moduleId: 'weather',
    permissionIds,
    systemRoles: [{ roleName: 'system_admin', permissionIds }],
  }),
  routes: [],
  navigation: [],
  translations: {
    de: {
      plugins: { weather: { description: 'Wetter-Einstellungen der App unter App › Module.' } },
      weather: {
        permissions: {
          read: 'Wetter-Einstellungen der App ansehen',
          update: 'Wetter-Einstellungen der App bearbeiten',
        },
      },
    },
    en: {
      plugins: { weather: { description: 'App weather settings under App › Modules.' } },
      weather: {
        permissions: {
          read: 'View app weather settings',
          update: 'Edit app weather settings',
        },
      },
    },
  },
};
