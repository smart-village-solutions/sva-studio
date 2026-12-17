import {
  createStandardContentPluginContribution,
  createStandardContentPluginDefinition,
  definePluginActions,
  definePluginPermissions,
  definePluginModuleIamContract,
} from '@sva/plugin-sdk';
import { pluginVouchersTranslations } from './plugin.translations.js';
const base = createStandardContentPluginContribution({
  pluginId: 'vouchers',
  displayName: 'Gutscheine',
  contentType: 'vouchers.voucher',
  mainserverGenericType: 'Voucher',
  titleKey: 'vouchers.navigation.title',
  listBindingKey: 'vouchersList',
  detailBindingKey: 'vouchersDetail',
  editorBindingKey: 'vouchersEditor',
  hostContentList: { searchParams: [{ param: 'poiId', format: 'numeric-id' }] },
});
/**
 * The content plugin also owns the tiles of the voucher start page in the app. Their page lives
 * under App › Module in the host and writes through the shared app configuration reconciliation
 * (#2191, ADR-073). Like every right of the plugin, only `system_admin` gets them by default.
 */
const permissions = definePluginPermissions('vouchers', [
  ...base.permissions,
  { id: 'vouchers.publish', titleKey: 'vouchers.permissions.publish' },
  { id: 'vouchers.appConfiguration.read', titleKey: 'vouchers.permissions.appConfigurationRead' },
  { id: 'vouchers.appConfiguration.update', titleKey: 'vouchers.permissions.appConfigurationUpdate' },
]);
const actions = definePluginActions('vouchers', [
  ...base.actions,
  {
    id: 'vouchers.publish',
    titleKey: 'vouchers.actions.publish',
    requiredAction: 'vouchers.publish',
    accessRequirement: {
      kind: 'tenant',
      moduleId: 'vouchers',
      actions: { mode: 'allOf', values: ['vouchers.publish'] },
    },
  },
]);
const permissionIds = permissions.map((item) => item.id);
export const pluginVouchers = createStandardContentPluginDefinition({
  pluginId: 'vouchers',
  displayName: 'Gutscheine',
  requiredTenantModuleIds: ['poi'],
  contribution: {
    ...base,
    actions,
    permissions,
    moduleIam: definePluginModuleIamContract('vouchers', {
      moduleId: 'vouchers',
      permissionIds,
      systemRoles: [{ roleName: 'system_admin', permissionIds }],
    }),
  },
  translations: pluginVouchersTranslations,
});
export const pluginVouchersActionDefinitions = actions;
export const pluginVouchersPermissionDefinitions = permissions;
