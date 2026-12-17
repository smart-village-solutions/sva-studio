import {
  evaluateTenantPluginAccess,
  readConfiguredPluginTenantAccess,
  resolveEffectivePermissions,
  type AuthenticatedRequestContext,
} from '@sva/auth-runtime/server';

import { appConfigurationRegister } from '../app-configuration-register.js';
import type { SvaMainserverConnectionInput } from '../types.js';

/**
 * Right to look up news categories for the app configuration (OpenSpec
 * `add-app-news-configuration`, decision 12): plugin `news` active and
 * `news.appConfiguration.read`, decided like the fields of the page. Returns the caller, or
 * `undefined` without the right.
 */
export const authorizeNewsCategoryLookup = async (
  ctx: AuthenticatedRequestContext
): Promise<SvaMainserverConnectionInput | undefined> => {
  const { instanceId, id: keycloakSubject } = ctx.user;
  const { plugin: pluginId, readAction } = appConfigurationRegister.newsSections;
  if (!instanceId) return undefined;
  const resolved = await resolveEffectivePermissions({
    instanceId,
    keycloakSubject,
    organizationId: ctx.activeOrganizationId,
  });
  if (!resolved.ok) return undefined;
  const { status } = evaluateTenantPluginAccess({
    requirement: {
      kind: 'tenant',
      moduleId: pluginId,
      actions: { mode: 'allOf', values: [readAction] },
    },
    instanceId,
    organizationId: ctx.activeOrganizationId,
    pluginId,
    permissions: resolved.permissions,
  });
  if (status !== 'allowed') return undefined;
  if (!(await readConfiguredPluginTenantAccess(instanceId, pluginId)).allowed) return undefined;
  return { instanceId, keycloakSubject, activeOrganizationId: ctx.activeOrganizationId };
};
