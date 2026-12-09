import type { PluginDescriptor } from '@sva/plugin-sdk';

import { SSF_ADMIN_ACTIONS } from './admin-contracts.js';
import { feedbackReviewAccess, tenantReadAccess } from './descriptor-access.js';
import { FEEDBACK_REVIEW_API, FEEDBACK_REVIEW_PAGE } from './feedback-review-contract.js';

export const feedbackReviewRoute = {
  id: 'ssf-tenant-feedback-results',
  path: FEEDBACK_REVIEW_PAGE,
  actionId: SSF_ADMIN_ACTIONS.feedbackReview,
  accessRequirement: feedbackReviewAccess,
  serverHandlerId: 'ssf.feedback.review',
  documentation: { kind: 'page', id: 'ssf.tenant-feedback-results', pageType: 'overview' },
} as const satisfies PluginDescriptor['routes'][number];

export const feedbackNavigation = [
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
] satisfies NonNullable<PluginDescriptor['navigation']>;

export const feedbackReviewHandler = {
  id: 'ssf.feedback.review',
  path: FEEDBACK_REVIEW_API,
  method: 'GET',
  actionId: SSF_ADMIN_ACTIONS.feedbackReview,
  accessRequirement: feedbackReviewAccess,
} satisfies NonNullable<PluginDescriptor['serverHandlers']>[number];
