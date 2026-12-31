import type { ProtectedRouteOptions } from './protected.routes.js';
import type { PluginRouteAccessRequirement } from './ui-route-access-decision.js';
import { uiRoutePaths } from './route-paths.js';

export const appTextsReadAccess = {
  kind: 'tenant',
  moduleId: 'app',
  actions: { mode: 'allOf', values: ['app-texts.catalog.read'] },
} as const satisfies PluginRouteAccessRequirement;

export const appTranslationsReadAccess = {
  kind: 'tenant',
  moduleId: 'app-translations',
  actions: { mode: 'allOf', values: ['app-translations.catalog.read'] },
} as const satisfies PluginRouteAccessRequirement;

export const searchReferencesReadAccess = {
  kind: 'tenant',
  moduleId: 'search',
  actions: { mode: 'allOf', values: ['search.references.read'] },
} as const satisfies PluginRouteAccessRequirement;

export type AccountUiRouteGuardKey =
  | 'changelog'
  | 'uiPatterns'
  | 'account'
  | 'accountPrivacy'
  | 'accountPrivacyDetail'
  | 'accountRules'
  | 'appTexts'
  | 'modules'
  | 'content'
  | 'contentCreate'
  | 'contentDetail'
  | 'media'
  | 'interfaces'
  | 'adminUsers'
  | 'adminUserCreate'
  | 'adminUserDetail'
  | 'adminUserLoginMfa'
  | 'adminUserInvitationTemplate'
  | 'adminOrganizations'
  | 'adminOrganizationCreate'
  | 'adminOrganizationDetail'
  | 'adminInstances'
  | 'adminTemplates'
  | 'adminRoles'
  | 'adminRoleCreate'
  | 'adminRoleDetail'
  | 'adminGroups'
  | 'adminGroupCreate'
  | 'adminGroupDetail'
  | 'adminLegalTexts'
  | 'adminLegalTextCreate'
  | 'adminLegalTextDetail'
  | 'adminIam'
  | 'monitoring'
  | 'monitoringJobs'
  | 'monitoringJobDetail';

type AccountUiRouteGuardDefinition = {
  readonly kind: 'admin' | 'protected';
  readonly route: string;
  readonly requiredRoles?: ProtectedRouteOptions['requiredRoles'];
  readonly requiredAnyRoles?: ProtectedRouteOptions['requiredAnyRoles'];
  readonly requiredPermissions?: ProtectedRouteOptions['requiredPermissions'];
  readonly requiredAnyPermissions?: ProtectedRouteOptions['requiredAnyPermissions'];
};

export const accountUiRouteGuardDefinitions: Record<
  AccountUiRouteGuardKey,
  AccountUiRouteGuardDefinition
> = {
  changelog: { kind: 'protected', route: uiRoutePaths.changelog },
  uiPatterns: { kind: 'protected', route: uiRoutePaths.uiPatterns },
  account: { kind: 'protected', route: uiRoutePaths.account },
  accountPrivacy: { kind: 'protected', route: uiRoutePaths.accountPrivacy },
  accountPrivacyDetail: { kind: 'protected', route: uiRoutePaths.accountPrivacyDetail },
  accountRules: { kind: 'protected', route: uiRoutePaths.accountRules },
  appTexts: {
    kind: 'protected',
    route: uiRoutePaths.appTexts,
    requiredAnyPermissions: [
      ...appTextsReadAccess.actions.values,
      ...appTranslationsReadAccess.actions.values,
    ],
  },
  modules: {
    kind: 'protected',
    route: uiRoutePaths.modules,
    requiredAnyPermissions: ['modules.read', 'application-workspace.settings.read'],
    requiredAnyRoles: ['instance_registry_admin'],
  },
  content: { kind: 'protected', route: uiRoutePaths.content },
  contentCreate: { kind: 'protected', route: uiRoutePaths.contentCreate },
  contentDetail: { kind: 'protected', route: uiRoutePaths.contentDetail },
  media: { kind: 'protected', route: uiRoutePaths.media },
  interfaces: {
    kind: 'protected',
    route: uiRoutePaths.interfaces,
    requiredPermissions: ['integration.manage'],
  },
  adminUsers: {
    kind: 'protected',
    route: uiRoutePaths.adminUsers,
    requiredAnyPermissions: ['iam.user.read'],
    requiredAnyRoles: ['instance_registry_admin'],
  },
  adminUserCreate: {
    kind: 'admin',
    route: uiRoutePaths.adminUserCreate,
    requiredPermissions: ['iam.user.write'],
  },
  adminUserDetail: {
    kind: 'admin',
    route: uiRoutePaths.adminUserDetail,
    requiredPermissions: ['iam.user.read'],
  },
  adminUserLoginMfa: {
    kind: 'protected',
    route: uiRoutePaths.adminUserLoginMfa,
    requiredPermissions: ['iam.authenticationPolicy.manage'],
  },
  adminUserInvitationTemplate: {
    kind: 'protected',
    route: uiRoutePaths.adminUserInvitationTemplate,
    requiredPermissions: ['iam.invitationTemplate.manage'],
  },
  adminOrganizations: {
    kind: 'admin',
    route: uiRoutePaths.adminOrganizations,
    requiredPermissions: ['iam.org.read'],
  },
  adminOrganizationCreate: {
    kind: 'admin',
    route: uiRoutePaths.adminOrganizationCreate,
    requiredPermissions: ['iam.org.write'],
  },
  adminOrganizationDetail: {
    kind: 'admin',
    route: uiRoutePaths.adminOrganizationDetail,
    requiredPermissions: ['iam.org.read'],
  },
  adminInstances: {
    kind: 'protected',
    route: uiRoutePaths.adminInstances,
    requiredRoles: ['instance_registry_admin'],
  },
  adminTemplates: {
    kind: 'protected',
    route: uiRoutePaths.adminTemplates,
    requiredAnyPermissions: ['instance.registry.manage'],
    requiredAnyRoles: ['instance_registry_admin'],
  },
  adminRoles: {
    kind: 'protected',
    route: uiRoutePaths.adminRoles,
    requiredAnyPermissions: ['iam.role.read'],
    requiredAnyRoles: ['instance_registry_admin'],
  },
  adminRoleCreate: {
    kind: 'protected',
    route: uiRoutePaths.adminRoleCreate,
    requiredPermissions: ['iam.role.write'],
  },
  adminRoleDetail: {
    kind: 'protected',
    route: uiRoutePaths.adminRoleDetail,
    requiredPermissions: ['iam.role.read'],
  },
  adminGroups: {
    kind: 'protected',
    route: uiRoutePaths.adminGroups,
    requiredPermissions: ['iam.role.read'],
  },
  adminGroupCreate: {
    kind: 'protected',
    route: uiRoutePaths.adminGroupCreate,
    requiredPermissions: ['iam.role.write'],
  },
  adminGroupDetail: {
    kind: 'protected',
    route: uiRoutePaths.adminGroupDetail,
    requiredPermissions: ['iam.role.read'],
  },
  adminLegalTexts: {
    kind: 'protected',
    route: uiRoutePaths.adminLegalTexts,
    requiredPermissions: ['iam.legalText.read'],
  },
  adminLegalTextCreate: {
    kind: 'protected',
    route: uiRoutePaths.adminLegalTextCreate,
    requiredPermissions: ['iam.legalText.write'],
  },
  adminLegalTextDetail: {
    kind: 'protected',
    route: uiRoutePaths.adminLegalTextDetail,
    requiredPermissions: ['iam.legalText.read'],
  },
  adminIam: {
    kind: 'protected',
    route: uiRoutePaths.adminIam,
    requiredAnyPermissions: [
      'iam.user.read',
      'iam.governance.read',
      'iam.dsr.read',
      'iam.deletionRules.read',
    ],
  },
  monitoring: {
    kind: 'protected',
    route: uiRoutePaths.monitoring,
    requiredPermissions: ['iam.monitoring.read'],
  },
  monitoringJobs: {
    kind: 'protected',
    route: uiRoutePaths.monitoringJobs,
    requiredPermissions: ['iam.monitoring.read'],
  },
  monitoringJobDetail: {
    kind: 'protected',
    route: uiRoutePaths.monitoringJobDetail,
    requiredPermissions: ['iam.monitoring.read'],
  },
};
