import { appConfigurationRegister } from '@sva/sva-mainserver/app-configuration';
import type { AppConfigurationField } from '@sva/sva-mainserver';

export const appConfigurationReadAccess = {
  kind: 'tenant',
  moduleId: 'application-workspace',
  actions: { mode: 'allOf', values: ['application-workspace.settings.read'] },
} as const;

export const appConfigurationWriteAccess = {
  ...appConfigurationReadAccess,
  actions: {
    mode: 'allOf',
    values: ['application-workspace.settings.read', 'application-workspace.settings.update'],
  },
} as const;

export const appConfigurationVariantAccess = {
  ...appConfigurationWriteAccess,
  actions: {
    ...appConfigurationWriteAccess.actions,
    values: [...appConfigurationWriteAccess.actions.values, 'integration.manage'],
  },
} as const;

const tenantAccess = (moduleId: string, values: string[]) =>
  ({ kind: 'tenant', moduleId, actions: { mode: 'allOf', values } }) as const;

/** Plugin and access requirements of one field, taken from the field register (ADR-073). */
export const appConfigurationFieldAccess = (field: AppConfigurationField) => {
  const { plugin, readAction, updateAction } = appConfigurationRegister[field];
  return {
    pluginId: plugin,
    read: tenantAccess(plugin, [readAction]),
    update: tenantAccess(plugin, [readAction, updateAction]),
  };
};

/**
 * Settings pages directly under App, next to „Module“ (#2180 Menüfolge: Allgemein → Design →
 * Navigation → Module). Each is a plugin of the register with its own page.
 */
export const appSettingsPageIds = ['app-general'];

/** App modules with their own page under App › Module: every other plugin of the register. */
export const appModuleIds = [
  ...new Set(
    Object.values(appConfigurationRegister)
      .map(({ plugin }) => plugin)
      .filter(
        (plugin) =>
          plugin !== appConfigurationReadAccess.moduleId && !appSettingsPageIds.includes(plugin)
      )
  ),
];

/** Read and write requirements of an app module page. */
export const appModuleAccess = (moduleId: string) => {
  const field = (Object.keys(appConfigurationRegister) as AppConfigurationField[]).find(
    (candidate) => appConfigurationRegister[candidate].plugin === moduleId
  );
  if (!field) throw new Error(`Unknown app module ${moduleId}`);
  return appConfigurationFieldAccess(field);
};
