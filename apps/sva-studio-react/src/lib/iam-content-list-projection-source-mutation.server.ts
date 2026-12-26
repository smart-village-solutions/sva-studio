import { loadCurrentMainserverDataProviderBinding } from '@sva/auth-runtime/server';
import type { IamContentListItem } from '@sva/core';
import { createSdkLogger } from '@sva/server-runtime';
import {
  getSvaMainserverEvent,
  getSvaMainserverGenericItem,
  getSvaMainserverNews,
  getSvaMainserverPoi,
  toursRoute,
  getSvaMainserverSurvey,
} from '@sva/sva-mainserver/server';

import {
  mapEventItem,
  mapGenericItem,
  mapNewsItem,
  mapPoiItem,
  mapTourItem,
  mapSurveyItem,
} from './iam-content-list-mainserver.js';
import type {
  ContentProjectionSyncTarget,
  MainserverProjectionMutationOperation,
  MainserverProjectionRowInput,
} from './iam-content-list-projection-model.server.js';
import { buildProjectionLogContext } from './iam-content-list-projection-repository.server.js';
import {
  getMainserverContentBinding,
  type MainserverCollectionContentType,
  type MainserverGenericItemContentType,
} from './mainserver-content-bindings.js';

const contentProjectionLogger = createSdkLogger({
  component: 'iam-content-list-projection',
  level: 'info',
});

type MainserverMutationProjectionLoader = (
  input: Readonly<{
    target: ContentProjectionSyncTarget;
    entityId: string;
    credentialSource: IamContentListItem['credentialSource'];
    projectedOrganizationId: string | undefined;
  }>
) => Promise<MainserverProjectionRowInput>;

export const requireMutationProjectionPrincipalContext = (
  target: ContentProjectionSyncTarget
): Readonly<{
  actingPrincipalType: 'organization' | 'user';
  credentialFingerprint: string;
  authorizationMode: 'credential_visible_compatibility' | 'exact';
}> => {
  if (!target.actingPrincipalType || !target.credentialFingerprint || !target.authorizationMode) {
    throw new Error('mainserver_projection_mutation_principal_context_required');
  }
  return {
    actingPrincipalType: target.actingPrincipalType,
    credentialFingerprint: target.credentialFingerprint,
    authorizationMode: target.authorizationMode,
  };
};

export const toMutationProjectionConnectionContext = (target: ContentProjectionSyncTarget) => {
  const context = requireMutationProjectionPrincipalContext(target);
  return {
    actingPrincipalType: context.actingPrincipalType,
    credentialFingerprint: context.credentialFingerprint,
    ...(context.actingPrincipalType === 'user' && target.organizationId
      ? { existingContent: true as const }
      : {}),
  } as const;
};

export const loadGenericItemForSiblingRefresh = async (
  target: ContentProjectionSyncTarget,
  operation: MainserverProjectionMutationOperation,
  entityId: string
) => {
  if (operation === 'delete') return { failed: false, item: undefined } as const;
  try {
    return {
      failed: false,
      item: await getSvaMainserverGenericItem({
        activeOrganizationId: target.organizationId,
        ...toMutationProjectionConnectionContext(target),
        genericItemId: entityId,
        instanceId: target.instanceId,
        keycloakSubject: target.keycloakSubject,
      }),
    } as const;
  } catch (error) {
    return { failed: true, item: undefined, error } as const;
  }
};

export const buildGenericItemSiblingRow = (
  target: ContentProjectionSyncTarget,
  item: Awaited<ReturnType<typeof getSvaMainserverGenericItem>>
): MainserverProjectionRowInput => {
  const principal = requireMutationProjectionPrincipalContext(target);
  return {
    ...mapGenericItem(item, target.instanceId, []),
    contentType: target.contentType,
    ...(target.organizationId ? { organizationId: target.organizationId } : {}),
    credentialSource: principal.actingPrincipalType,
    credentialFingerprint: principal.credentialFingerprint,
    authorizationMode: principal.authorizationMode,
    sourceEntityType: target.contentType,
    sourceEntityId: item.id,
  };
};

const createGenericItemMutationLoader =
  (
    contentType: MainserverGenericItemContentType,
    overrideContentType: boolean
  ): MainserverMutationProjectionLoader =>
  async ({ target, entityId, credentialSource, projectedOrganizationId }) => {
    const item = await getSvaMainserverGenericItem({
      activeOrganizationId: target.organizationId,
      ...toMutationProjectionConnectionContext(target),
      genericItemId: entityId,
      instanceId: target.instanceId,
      keycloakSubject: target.keycloakSubject,
    });
    return {
      ...mapGenericItem(item, target.instanceId, []),
      ...(overrideContentType ? { contentType } : {}),
      ...(projectedOrganizationId ? { organizationId: projectedOrganizationId } : {}),
      credentialSource,
      sourceEntityType: contentType,
      sourceEntityId: item.id,
    };
  };

export const mainserverMutationProjectionLoaders: Record<
  MainserverCollectionContentType,
  MainserverMutationProjectionLoader
> = {
  'events.event-record': async ({
    target,
    entityId,
    credentialSource,
    projectedOrganizationId,
  }) => {
    const item = await getSvaMainserverEvent({
      activeOrganizationId: target.organizationId,
      ...toMutationProjectionConnectionContext(target),
      eventId: entityId,
      instanceId: target.instanceId,
      keycloakSubject: target.keycloakSubject,
    });
    return {
      ...mapEventItem(item, target.instanceId, []),
      ...(projectedOrganizationId ? { organizationId: projectedOrganizationId } : {}),
      credentialSource,
      sourceEntityType: 'events.event-record',
      sourceEntityId: item.id,
    };
  },
  'generic-items.generic-item': createGenericItemMutationLoader(
    'generic-items.generic-item',
    false
  ),
  'vouchers.voucher': createGenericItemMutationLoader('vouchers.voucher', true),
  'faq.faq': createGenericItemMutationLoader('faq.faq', true),
  'cockpit-cards.cockpit-card': createGenericItemMutationLoader('cockpit-cards.cockpit-card', true),
  'construction-sites.construction-site': createGenericItemMutationLoader(
    'construction-sites.construction-site',
    true
  ),
  'jobs.job': createGenericItemMutationLoader('jobs.job', true),
  'projects.project': createGenericItemMutationLoader('projects.project', true),
  'news.article': async ({ target, entityId, credentialSource, projectedOrganizationId }) => {
    const item = await getSvaMainserverNews({
      activeOrganizationId: target.organizationId,
      ...toMutationProjectionConnectionContext(target),
      instanceId: target.instanceId,
      keycloakSubject: target.keycloakSubject,
      newsId: entityId,
    });
    return {
      ...mapNewsItem(item, target.instanceId, []),
      ...(projectedOrganizationId ? { organizationId: projectedOrganizationId } : {}),
      credentialSource,
      sourceEntityType: 'news.article',
      sourceEntityId: item.id,
    };
  },
  'tours.tour': async ({ target, entityId, credentialSource, projectedOrganizationId }) => {
    const item = await toursRoute.getSvaMainserverTour(
      {
        activeOrganizationId: target.organizationId,
        ...toMutationProjectionConnectionContext(target),
        instanceId: target.instanceId,
        keycloakSubject: target.keycloakSubject,
      },
      entityId
    );
    if (!item) throw new Error('tour_projection_scope_mismatch');
    return {
      ...mapTourItem(item, target.instanceId),
      ...(projectedOrganizationId ? { organizationId: projectedOrganizationId } : {}),
      credentialSource,
      sourceEntityType: 'tours.tour',
      sourceEntityId: item.id,
    };
  },
  'poi.point-of-interest': async ({
    target,
    entityId,
    credentialSource,
    projectedOrganizationId,
  }) => {
    const item = await getSvaMainserverPoi({
      activeOrganizationId: target.organizationId,
      ...toMutationProjectionConnectionContext(target),
      instanceId: target.instanceId,
      keycloakSubject: target.keycloakSubject,
      poiId: entityId,
    });
    return {
      ...mapPoiItem(item, target.instanceId, []),
      ...(projectedOrganizationId ? { organizationId: projectedOrganizationId } : {}),
      credentialSource,
      sourceEntityType: 'poi.point-of-interest',
      sourceEntityId: item.id,
    };
  },
  'surveys.survey': async ({ target, entityId, credentialSource, projectedOrganizationId }) => {
    const item = await getSvaMainserverSurvey({
      activeOrganizationId: target.organizationId,
      ...toMutationProjectionConnectionContext(target),
      instanceId: target.instanceId,
      keycloakSubject: target.keycloakSubject,
      surveyId: entityId,
    });
    return {
      ...mapSurveyItem(item, target.instanceId, []),
      ...(projectedOrganizationId ? { organizationId: projectedOrganizationId } : {}),
      credentialSource,
      sourceEntityType: 'surveys.survey',
      sourceEntityId: item.id,
    };
  },
};

export const loadMainserverProjectionMutationRow = async (
  target: ContentProjectionSyncTarget,
  entityId: string
): Promise<MainserverProjectionRowInput> => {
  const projectedOrganizationId = target.organizationId;
  const principalContext = requireMutationProjectionPrincipalContext(target);
  const credentialSource: IamContentListItem['credentialSource'] =
    principalContext.actingPrincipalType;
  const loader =
    mainserverMutationProjectionLoaders[target.contentType as MainserverCollectionContentType];
  if (loader) {
    const row = await loader({
      target,
      entityId,
      credentialSource,
      projectedOrganizationId,
    });
    return {
      ...row,
      credentialSource,
      credentialFingerprint: principalContext.credentialFingerprint,
      authorizationMode: principalContext.authorizationMode,
    };
  }

  throw new Error(
    `Unsupported targeted projection refresh for content type "${target.contentType}".`
  );
};

export const enrichMutationProjectionRowWithBinding = async (
  target: ContentProjectionSyncTarget,
  row: MainserverProjectionRowInput
): Promise<MainserverProjectionRowInput> => {
  const principalContext = requireMutationProjectionPrincipalContext(target);
  const transferredAuthorDisplayMode = target.ownershipPrincipal
    ? target.ownershipPrincipal.type === 'account'
      ? 'user'
      : 'organization'
    : undefined;
  const rowWithoutSyntheticOwner = {
    ...row,
    ...(transferredAuthorDisplayMode ? { authorDisplayMode: transferredAuthorDisplayMode } : {}),
    ownerUserId: undefined,
    ownerOrganizationId: undefined,
    credentialSource: principalContext.actingPrincipalType,
    credentialFingerprint: principalContext.credentialFingerprint,
    authorizationMode: principalContext.authorizationMode,
  } satisfies MainserverProjectionRowInput;

  const requiresExactOwnership = getMainserverContentBinding(
    target.contentType
  )?.exactProjectionOwnership;
  if (
    (!requiresExactOwnership && principalContext.authorizationMode !== 'exact') ||
    !row.sourceDataProviderId
  ) {
    return rowWithoutSyntheticOwner;
  }

  const ownershipType = target.ownershipPrincipal?.type ?? principalContext.actingPrincipalType;
  const principalId =
    target.ownershipPrincipal?.id ??
    (principalContext.actingPrincipalType === 'organization'
      ? target.organizationId
      : target.actorAccountId);
  if (!principalId) {
    return rowWithoutSyntheticOwner;
  }

  try {
    const binding = await loadCurrentMainserverDataProviderBinding({
      instanceId: target.instanceId,
      principalType: ownershipType === 'account' ? 'user' : ownershipType,
      principalId,
      credentialFingerprint: principalContext.credentialFingerprint,
    });
    if (binding?.dataProviderId !== row.sourceDataProviderId) {
      return rowWithoutSyntheticOwner;
    }

    return {
      ...rowWithoutSyntheticOwner,
      authorizationMode: 'exact',
      ...(ownershipType === 'organization'
        ? { ownerOrganizationId: principalId }
        : { ownerUserId: principalId }),
    };
  } catch (error) {
    contentProjectionLogger.warn('mainserver_projection_mutation_binding_failed', {
      ...buildProjectionLogContext(target, 'mutation_follow_up'),
      error_code: error instanceof Error ? error.name : 'unknown_error',
    });
    return rowWithoutSyntheticOwner;
  }
};

export const assertVerifiedTransferOwner = (
  target: ContentProjectionSyncTarget,
  row: MainserverProjectionRowInput
): void => {
  const principal = target.ownershipPrincipal;
  if (!principal) return;
  const matches =
    principal.type === 'account'
      ? row.ownerUserId === principal.id && !row.ownerOrganizationId
      : row.ownerOrganizationId === principal.id && !row.ownerUserId;
  if (matches) return;
  throw Object.assign(new Error('Transferziel ist nicht als aktueller Inhaber bestätigt.'), {
    code: 'content_transfer_target_ownership_unverified',
  });
};
