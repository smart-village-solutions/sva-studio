import {
  platformAccess,
  feedbackReviewAccess,
  tenantReadAccess,
  tenantManageAccess,
  transferAccess,
  keyReadAccess,
  actions,
  permissions,
  moduleIam,
} from './descriptor-access.js';
import { SSF_TRANSFER_PERMISSION } from './recording-permissions.js';
import { operationSchemas, pluginRecordingBase } from './organisation-key-contracts.js';
import type { PluginDescriptor } from '@sva/plugin-sdk';

import { FEEDBACK_REVIEW_API, FEEDBACK_REVIEW_PAGE } from './feedback-review-contract.js';
import { SSF_ADMIN_ACTIONS } from './admin-contracts.js';
import {
  SSF_SYSTEM_CONTENT_V2_ADMIN_PATH,
  SSF_TENANT_CONTENT_V2_ADMIN_PATH,
} from './content-v2-admin-contracts.js';
import {
  SSF_RUNTIME_ENDPOINT_PATH,
  SSF_RUNTIME_V2_ENDPOINT_PATH,
  SSF_RUNTIME_V2_SERVER_HANDLER_ID,
  SSF_RUNTIME_TENANT_HEADER,
  SSF_RUNTIME_SERVER_HANDLER_ID,
  SSF_RUNTIME_SERVICE_ACTION,
  SSF_RUNTIME_SERVICE_ID,
} from './constants.js';
import { ssfPluginTranslations } from './plugin.translations.js';

export const SSF_RECORDING_DIRECTORY_ENDPOINT_PATH =
  '/internal/plugins/ssf/v2/recording-directory' as const;
export const SSF_RECORDING_DIRECTORY_SERVER_HANDLER_ID = 'ssf.recording-directory-v2' as const;

const keyPages = [
  {
    page: 'organisation-keys',
    actionId: SSF_ADMIN_ACTIONS.tenantManage,
    accessRequirement: tenantManageAccess,
  },
  {
    page: 'access-transfers',
    actionId: SSF_TRANSFER_PERMISSION,
    accessRequirement: transferAccess,
  },
] as const;
export const SSF_AUTHORIZATION_RECONCILE_JOB_TYPE_ID = 'ssf.reconcile-authorization' as const;

const jobTypes = [
  {
    jobTypeId: SSF_AUTHORIZATION_RECONCILE_JOB_TYPE_ID,
    queue: 'plugin-operations',
    displayName: 'SSF authorization reconcile',
  },
] as const;

export const ssfPlugin = {
  id: 'ssf',
  displayName: 'Smart Speech Flow',
  actions,
  permissions,
  moduleIam,
  jobTypes,
  tenantLifecycle: {
    contractVersion: 1,
    operations: [
      {
        operation: 'provision',
        jobTypeId: SSF_AUTHORIZATION_RECONCILE_JOB_TYPE_ID,
      },
      {
        operation: 'reconcile',
        jobTypeId: SSF_AUTHORIZATION_RECONCILE_JOB_TYPE_ID,
      },
      { operation: 'readiness', jobTypeId: SSF_AUTHORIZATION_RECONCILE_JOB_TYPE_ID },
    ],
    readinessChecks: [
      {
        checkId: 'ssf.loginReady',
        titleKey: 'ssf.readiness.login',
        required: true,
        repairOperation: 'reconcile',
      },
    ],
  },
  translations: ssfPluginTranslations,
  routes: [
    {
      id: 'ssf-tenant-feedback-results',
      path: FEEDBACK_REVIEW_PAGE,
      actionId: SSF_ADMIN_ACTIONS.feedbackReview,
      accessRequirement: feedbackReviewAccess,
      serverHandlerId: 'ssf.feedback.review',
      documentation: { kind: 'page', id: 'ssf.tenant-feedback-results', pageType: 'overview' },
    },
    ...keyPages.map(({ page, actionId, accessRequirement }) => ({
      id: `ssf-tenant-${page}` as const,
      path: `/plugins/ssf/${page}`,
      editorLeaveGuard: true as const,
      actionId,
      accessRequirement,
      documentation: {
        kind: 'page' as const,
        id: `ssf.tenant-${page}`,
        pageType: 'setup' as const,
      },
    })),
    ...(['overview', 'appearance', 'languages', 'recordings', 'feedback'] as const).map((page) => ({
      id: `ssf-tenant-${page}` as const,
      path: `/plugins/ssf/${page}`,
      documentation: {
        kind: 'page' as const,
        id: `ssf.tenant-${page}`,
        pageType: page === 'overview' ? ('overview' as const) : ('setup' as const),
      },
      ...(page === 'overview' ? {} : { editorLeaveGuard: true as const }),
      actionId: SSF_ADMIN_ACTIONS.tenantRead,
      serverHandlerId: 'ssf.tenant-content-v2.read',
      accessRequirement: tenantReadAccess,
    })),
    ...(['overview', 'default-configuration', 'default-content'] as const).map((page) => ({
      id: `ssf-system-${page}` as const,
      path: `/plugins/ssf/system/${page}`,
      documentation: {
        kind: 'page' as const,
        id: `ssf.system-${page}`,
        pageType: page === 'overview' ? ('overview' as const) : ('setup' as const),
      },
      ...(page === 'overview' ? {} : { editorLeaveGuard: true as const }),
      actionId: SSF_ADMIN_ACTIONS.systemRead,
      serverHandlerId: 'ssf.system-content-v2.read',
      accessRequirement: platformAccess,
    })),
  ],
  navigation: [
    ...(['overview', 'appearance', 'languages', 'recordings'] as const).map((page) => ({
      id: `ssf.tenant-navigation-${page}`,
      to: `/plugins/ssf/${page}`,
      titleKey: `ssf.administration.pages.${page}`,
      section: 'applications' as const,
      group: { id: 'ssf.application', titleKey: 'ssf.navigation.tenant' },
      actionId: SSF_ADMIN_ACTIONS.tenantRead,
      accessRequirement: tenantReadAccess,
    })),
    {
      id: 'ssf.tenant-navigation-feedback-results',
      to: FEEDBACK_REVIEW_PAGE,
      titleKey: 'ssf.administration.pages.feedback-results',
      section: 'applications',
      group: { id: 'ssf.application', titleKey: 'ssf.navigation.tenant' },
      actionId: SSF_ADMIN_ACTIONS.feedbackReview,
      accessRequirement: feedbackReviewAccess,
    },
    {
      id: 'ssf.tenant-navigation-feedback',
      to: '/plugins/ssf/feedback',
      titleKey: 'ssf.administration.pages.feedback',
      section: 'applications',
      group: { id: 'ssf.application', titleKey: 'ssf.navigation.tenant' },
      actionId: SSF_ADMIN_ACTIONS.tenantRead,
      accessRequirement: tenantReadAccess,
    },
    ...keyPages.map(({ page, actionId, accessRequirement }) => ({
      id: `ssf.tenant-navigation-${page}`,
      to: `/plugins/ssf/${page}`,
      titleKey: `ssf.administration.pages.${page}`,
      section: 'applications' as const,
      group: { id: 'ssf.application', titleKey: 'ssf.navigation.tenant' },
      actionId,
      accessRequirement,
    })),
    ...(['overview', 'default-configuration', 'default-content'] as const).map((page) => ({
      id: `ssf.system-navigation-${page}`,
      to: `/plugins/ssf/system/${page}`,
      titleKey: `ssf.administration.pages.${page === 'overview' ? 'installation-overview' : page}`,
      section: 'applications' as const,
      group: { id: 'ssf.installation', titleKey: 'ssf.navigation.tenant' },
      actionId: SSF_ADMIN_ACTIONS.systemRead,
      accessRequirement: platformAccess,
    })),
  ],
  serverHandlers: [
    {
      id: 'ssf.feedback.review',
      path: FEEDBACK_REVIEW_API,
      method: 'GET',
      actionId: SSF_ADMIN_ACTIONS.feedbackReview,
      accessRequirement: feedbackReviewAccess,
    },
    ...Object.values(operationSchemas).map((operation) => ({
      id: operation.id,
      path: pluginRecordingBase + operation.path,
      method: operation.method,
      actionId:
        operation.id === 'ssf.organisation-keys.read'
          ? 'ssf.organisation-keys.inspect'
          : operation.id.startsWith('ssf.access-transfer.')
            ? SSF_TRANSFER_PERMISSION
            : SSF_ADMIN_ACTIONS.tenantManage,
      accessRequirement:
        operation.id === 'ssf.organisation-keys.read'
          ? keyReadAccess
          : operation.id.startsWith('ssf.access-transfer.')
            ? transferAccess
            : tenantManageAccess,
    })),
    {
      id: 'ssf.access-transfer.people',
      path: pluginRecordingBase + '/access-transfer/people',
      method: 'GET',
      actionId: SSF_TRANSFER_PERMISSION,
      accessRequirement: transferAccess,
    },
    {
      id: SSF_RECORDING_DIRECTORY_SERVER_HANDLER_ID,
      path: SSF_RECORDING_DIRECTORY_ENDPOINT_PATH,
      method: 'GET',
      actionId: SSF_RUNTIME_SERVICE_ACTION,
      accessRequirement: {
        kind: 'service',
        serviceId: SSF_RUNTIME_SERVICE_ID,
        tenantBinding: { kind: 'header', headerName: SSF_RUNTIME_TENANT_HEADER },
      },
    },
    {
      id: SSF_RUNTIME_SERVER_HANDLER_ID,
      path: SSF_RUNTIME_ENDPOINT_PATH,
      method: 'GET',
      actionId: SSF_RUNTIME_SERVICE_ACTION,
      accessRequirement: {
        kind: 'service',
        serviceId: SSF_RUNTIME_SERVICE_ID,
        tenantBinding: { kind: 'header', headerName: SSF_RUNTIME_TENANT_HEADER },
      },
    },
    {
      id: SSF_RUNTIME_V2_SERVER_HANDLER_ID,
      path: SSF_RUNTIME_V2_ENDPOINT_PATH,
      method: 'GET',
      actionId: SSF_RUNTIME_SERVICE_ACTION,
      accessRequirement: {
        kind: 'service',
        serviceId: SSF_RUNTIME_SERVICE_ID,
        tenantBinding: { kind: 'header', headerName: SSF_RUNTIME_TENANT_HEADER },
      },
    },
    {
      id: 'ssf.system-content-v2.read',
      path: SSF_SYSTEM_CONTENT_V2_ADMIN_PATH,
      method: 'GET',
      actionId: SSF_ADMIN_ACTIONS.systemRead,
      accessRequirement: platformAccess,
    },
    {
      id: 'ssf.system-content-v2.write',
      path: SSF_SYSTEM_CONTENT_V2_ADMIN_PATH,
      method: 'PUT',
      actionId: SSF_ADMIN_ACTIONS.systemManage,
      accessRequirement: platformAccess,
    },
    {
      id: 'ssf.tenant-content-v2.read',
      path: SSF_TENANT_CONTENT_V2_ADMIN_PATH,
      method: 'GET',
      actionId: SSF_ADMIN_ACTIONS.tenantRead,
      accessRequirement: tenantReadAccess,
    },
    {
      id: 'ssf.tenant-content-v2.write',
      path: SSF_TENANT_CONTENT_V2_ADMIN_PATH,
      method: 'PUT',
      actionId: SSF_ADMIN_ACTIONS.tenantManage,
      accessRequirement: tenantManageAccess,
    },
  ],
  contentHistory: { mode: 'none', reasonCode: 'infrastructure_only' },
} as const satisfies PluginDescriptor;
