import {
  normalizeIamTab,
  normalizeOrganizationDetailTab,
  normalizeRoleDetailTab,
} from './route-search.js';
import { uiRoutePaths } from './route-paths.js';
import { page, type UiRouteDefinition } from './app-route-definitions.js';

/**
 * Read rights of the app modules with a page under App › Module. The overview opens with any of
 * them (module contract, decision 4). The app test `app-configuration-access.test.ts` names the
 * same list from the field register; change both together.
 */
const appModuleReadPermissions = [
  'weather.appConfiguration.read',
  'poi.appConfiguration.read',
  'events.appConfiguration.read',
  'vouchers.appConfiguration.read',
  'news.appConfiguration.read',
] as const;

export const adminUiRouteDefinitions: readonly UiRouteDefinition[] = [
  {
    binding: 'appTexts',
    path: uiRoutePaths.appTexts,
    guard: 'appTexts',
    requiredModuleIds: ['app'],
    documentation: page('mobile-app.texts', 'overview'),
  },
  {
    binding: 'appConfiguration',
    path: uiRoutePaths.appConfiguration,
    guard: 'account',
    requiredModuleIds: ['app', 'application-workspace'],
    requiredPermissions: ['application-workspace.settings.read'],
    documentation: page('mobile-app.configuration', 'overview'),
  },
  {
    binding: 'appGeneral',
    path: uiRoutePaths.appGeneral,
    guard: 'account',
    requiredModuleIds: ['app', 'app-general'],
    requiredPermissions: ['app-general.appConfiguration.read'],
    documentation: page('mobile-app.general', 'detail'),
  },
  {
    binding: 'appModules',
    path: uiRoutePaths.appModules,
    guard: 'account',
    requiredModuleIds: ['app'],
    requiredAnyPermissions: appModuleReadPermissions,
    documentation: page('mobile-app.modules', 'overview'),
  },
  {
    binding: 'appModuleWeather',
    path: uiRoutePaths.appModuleWeather,
    guard: 'account',
    requiredModuleIds: ['app', 'weather'],
    requiredPermissions: ['weather.appConfiguration.read'],
    documentation: page('mobile-app.modules.weather', 'detail'),
  },
  {
    binding: 'appModulePlaces',
    path: uiRoutePaths.appModulePlaces,
    guard: 'account',
    requiredModuleIds: ['app', 'poi'],
    requiredPermissions: ['poi.appConfiguration.read'],
    documentation: page('mobile-app.modules.places', 'detail'),
  },
  {
    binding: 'appModuleEvents',
    path: uiRoutePaths.appModuleEvents,
    guard: 'account',
    requiredModuleIds: ['app', 'events'],
    requiredPermissions: ['events.appConfiguration.read'],
    documentation: page('mobile-app.modules.events', 'detail'),
  },
  {
    binding: 'appModuleVouchers',
    path: uiRoutePaths.appModuleVouchers,
    guard: 'account',
    requiredModuleIds: ['app', 'vouchers'],
    requiredPermissions: ['vouchers.appConfiguration.read'],
    documentation: page('mobile-app.modules.vouchers', 'detail'),
  },
  {
    binding: 'appModuleNews',
    path: uiRoutePaths.appModuleNews,
    guard: 'account',
    requiredModuleIds: ['app', 'news'],
    requiredPermissions: ['news.appConfiguration.read'],
    documentation: page('mobile-app.modules.news', 'detail'),
  },
  {
    binding: 'adminAppTranslations',
    path: uiRoutePaths.adminAppTranslations,
    guard: 'adminInstances',
    documentation: page('admin.app-translations', 'overview'),
  },
  {
    binding: 'adminUsers',
    path: uiRoutePaths.adminUsers,
    guard: 'adminUsers',
    documentation: page('admin.users.list', 'list'),
  },
  {
    binding: 'adminUserCreate',
    path: uiRoutePaths.adminUserCreate,
    guard: 'adminUserCreate',
    documentation: page('admin.users.create', 'create'),
  },
  {
    binding: 'adminUserDetail',
    path: uiRoutePaths.adminUserDetail,
    guard: 'adminUserDetail',
    documentation: page('admin.users.detail', 'detail'),
  },
  {
    binding: 'adminUserLoginMfa',
    path: uiRoutePaths.adminUserLoginMfa,
    guard: 'adminUserLoginMfa',
    documentation: page('admin.users.authentication-policy', 'detail'),
  },
  {
    binding: 'adminUserInvitationTemplate',
    path: uiRoutePaths.adminUserInvitationTemplate,
    guard: 'adminUserInvitationTemplate',
    documentation: page('admin.users.invitation-template', 'detail'),
  },
  {
    binding: 'adminOrganizations',
    path: uiRoutePaths.adminOrganizations,
    guard: 'adminOrganizations',
    documentation: page('admin.organizations.list', 'list'),
  },
  {
    binding: 'adminOrganizationCreate',
    path: uiRoutePaths.adminOrganizationCreate,
    guard: 'adminOrganizationCreate',
    documentation: page('admin.organizations.create', 'create'),
  },
  {
    binding: 'adminOrganizationDetail',
    path: uiRoutePaths.adminOrganizationDetail,
    guard: 'adminOrganizationDetail',
    documentation: page('admin.organizations.detail', 'detail'),
    validateSearch: (search: Record<string, unknown>) => ({
      tab: normalizeOrganizationDetailTab(search.tab),
    }),
  },
  {
    binding: 'adminInstances',
    path: uiRoutePaths.adminInstances,
    guard: 'adminInstances',
    documentation: page('admin.instances.list', 'list'),
  },
  {
    binding: 'adminInstanceCreate',
    path: uiRoutePaths.adminInstanceCreate,
    guard: 'adminInstances',
    documentation: page('admin.instances.create', 'create'),
  },
  {
    binding: 'adminInstanceDetail',
    path: uiRoutePaths.adminInstanceDetail,
    guard: 'adminInstances',
    documentation: page('admin.instances.detail', 'detail'),
  },
  {
    binding: 'adminTemplates',
    path: uiRoutePaths.adminTemplates,
    guard: 'adminTemplates',
    documentation: page('admin.templates', 'detail'),
  },
  {
    binding: 'adminRoles',
    path: uiRoutePaths.adminRoles,
    guard: 'adminRoles',
    documentation: page('admin.roles.list', 'list'),
  },
  {
    binding: 'adminRoleCreate',
    path: uiRoutePaths.adminRoleCreate,
    guard: 'adminRoleCreate',
    documentation: page('admin.roles.create', 'create'),
  },
  {
    binding: 'adminRoleDetail',
    path: uiRoutePaths.adminRoleDetail,
    guard: 'adminRoleDetail',
    documentation: page('admin.roles.detail', 'detail'),
    validateSearch: (search: Record<string, unknown>) => ({
      tab: normalizeRoleDetailTab(search.tab),
    }),
  },
  {
    binding: 'adminGroups',
    path: uiRoutePaths.adminGroups,
    guard: 'adminGroups',
    documentation: page('admin.groups.list', 'list'),
  },
  {
    binding: 'adminGroupCreate',
    path: uiRoutePaths.adminGroupCreate,
    guard: 'adminGroupCreate',
    documentation: page('admin.groups.create', 'create'),
  },
  {
    binding: 'adminGroupDetail',
    path: uiRoutePaths.adminGroupDetail,
    guard: 'adminGroupDetail',
    documentation: page('admin.groups.detail', 'detail'),
  },
  {
    binding: 'adminLegalTexts',
    path: uiRoutePaths.adminLegalTexts,
    guard: 'adminLegalTexts',
    documentation: page('admin.legal-texts.list', 'list'),
  },
  {
    binding: 'adminLegalTextCreate',
    path: uiRoutePaths.adminLegalTextCreate,
    guard: 'adminLegalTextCreate',
    documentation: page('admin.legal-texts.create', 'create'),
  },
  {
    binding: 'adminLegalTextDetail',
    path: uiRoutePaths.adminLegalTextDetail,
    guard: 'adminLegalTextDetail',
    documentation: page('admin.legal-texts.detail', 'detail'),
  },
  {
    binding: 'adminIam',
    path: uiRoutePaths.adminIam,
    guard: 'adminIam',
    documentation: page('admin.iam.overview', 'overview'),
    validateSearch: (search: Record<string, unknown>) => ({ tab: normalizeIamTab(search.tab) }),
  },
  {
    binding: 'adminIamGovernanceDetail',
    path: uiRoutePaths.adminIamGovernanceDetail,
    guard: 'adminIam',
    documentation: page('admin.iam.governance-detail', 'detail'),
  },
  {
    binding: 'adminIamDsrDetail',
    path: uiRoutePaths.adminIamDsrDetail,
    guard: 'adminIam',
    documentation: page('admin.iam.dsr-detail', 'detail'),
  },
] as const;
