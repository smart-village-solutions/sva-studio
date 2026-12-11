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

/** App modules with their own page under App › Module: every plugin of the register but the shared settings. */
export const appModuleIds = [
  ...new Set(
    Object.values(appConfigurationRegister)
      .map(({ plugin }) => plugin)
      .filter((plugin) => plugin !== appConfigurationReadAccess.moduleId)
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
