import { CONSTRUCTION_SITES_GENERIC_TYPE } from './construction-sites-contract.js';
import type { MainserverMutationActor } from './mutation-principal.js';
import type { AuthenticatedRequestContext } from '@sva/auth-runtime/server';
import {
  reserveGalleryWrite,
  finishGalleryWrite,
  galleryWriteConflict,
  rejectGalleryWrite,
} from './gallery-media.js';
import { errorJson, isRecord, isResponse, json } from './content-route-core.js';
import {
  authorizeMutation,
  contentTypeFor,
  pluginActionFor,
  type ContentKind,
} from './generic-items-route-access.js';
import { validateFaqWriteOrResponse } from './generic-items-route-faq.js';
import { validateCockpitCardWriteOrResponse } from './generic-items-route-cockpit-cards.js';
import {
  parseGenericItemOrResponse,
  preserveCockpitCardIdentity,
  withoutEditorialAuthor,
} from './generic-items-route-write-input.js';
import {
  authorizeMainserverCreateForPrincipal,
  authorizeMainserverExistingContent,
  finalizeMainserverMutation,
  recordCreatedMainserverDataProvider,
  resolveMainserverVisibilityAction,
  runMainserverMutationWithFailureFinalization,
  toMainserverAdditionalActions,
} from './mutation-principal.js';
import {
  createSvaMainserverGenericItem,
  deleteSvaMainserverGenericItem,
  getSvaMainserverGenericItem,
} from './service.js';

export const handleCreateRequest = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  contentKind: ContentKind,
  requestId: string | undefined,
  logSuccess: (operation: string, contentId?: string) => void
) => {
  const actor = await authorizeMutation(request, ctx, contentKind, 'create', requestId);
  if (isResponse(actor)) {
    return actor;
  }

  return runMainserverMutationWithFailureFinalization({
    actor,
    operation: async () => {
      const genericItem =
        contentKind === 'faq'
          ? await validateFaqWriteOrResponse(request)
          : contentKind === 'cockpit-cards'
            ? await validateCockpitCardWriteOrResponse(request)
            : await parseGenericItemOrResponse(request);
      if (isResponse(genericItem)) return genericItem;
      if (genericItem.genericType === 'Job')
        return errorJson(409, 'job_dedicated_editor_required', 'job_dedicated_editor_required');

      const initialVisibility = genericItem.visible === true;
      const principalAuthorization = await authorizeMainserverCreateForPrincipal({
        actor,
        action: pluginActionFor(contentKind, 'create'),
        contentType: contentTypeFor(contentKind),
        additionalActions: toMainserverAdditionalActions(
          resolveMainserverVisibilityAction(false, initialVisibility)
        ),
      });
      if (isResponse(principalAuthorization)) return principalAuthorization;

      const data = await createSvaMainserverGenericItem({
        ...actor,
        initialVisibility,
        genericItem:
          contentKind === 'faq'
            ? { ...withoutEditorialAuthor(genericItem), genericType: 'FAQ' }
            : contentKind === 'cockpit-cards'
              ? { ...preserveCockpitCardIdentity(genericItem, null), genericType: 'COCKPIT_CARD' }
              : withoutEditorialAuthor(genericItem),
      });
      const bindingResult = await recordCreatedMainserverDataProvider({
        actor,
        created: data,
        reread: async () => await getSvaMainserverGenericItem({ ...actor, genericItemId: data.id }),
        contentType: contentTypeFor(contentKind),
      });
      const visibilityConfirmed = data.visible === initialVisibility;
      const reconciliationRequired =
        !visibilityConfirmed ||
        bindingResult.outcome === 'conflict' ||
        bindingResult.outcome === 'reconciliation_required';
      await finalizeMainserverMutation({
        actor,
        providerOutcome: 'succeeded',
        reconciliationStatus: reconciliationRequired ? 'reconciliation_required' : 'complete',
        completedSteps: ['provider_write', 'binding_observation'],
        contentId: data.id,
        observedDataProviderId: data.dataProvider?.id ?? bindingResult.observedDataProviderId,
        ...(!visibilityConfirmed ? { lastErrorCode: 'mainserver_visibility_not_persisted' } : {}),
      });
      logSuccess('mainserver_generic-items_create', data.id);
      return json(
        {
          data,
          ...(reconciliationRequired
            ? { meta: { reconciliationStatus: 'reconciliation_required' } }
            : {}),
        },
        201
      );
    },
  });
};

export const finalizeGenericItemDeletion = (
  actor: MainserverMutationActor,
  contentId: string,
  observedDataProviderId?: string,
  mediaCleared = false
) =>
  finalizeMainserverMutation({
    actor,
    providerOutcome: 'succeeded',
    reconciliationStatus: 'complete',
    completedSteps: mediaCleared
      ? ['provider_write', 'tombstone', 'media_references']
      : ['provider_write', 'tombstone'],
    contentId,
    observedDataProviderId,
  });

export const handleDeleteRequest = async (
  request: Request,
  ctx: AuthenticatedRequestContext,
  contentKind: ContentKind | 'construction-sites',
  requestId: string | undefined,
  itemId: string,
  logSuccess: (operation: string, contentId?: string) => void
) => {
  const actor = await authorizeMutation(request, ctx, contentKind, 'delete', requestId, itemId);
  if (isResponse(actor)) {
    return actor;
  }

  return runMainserverMutationWithFailureFinalization({
    actor,
    contentId: itemId,
    operation: async () => {
      const existingItem = await getSvaMainserverGenericItem({ ...actor, genericItemId: itemId });
      if (existingItem?.genericType === 'Job')
        return errorJson(409, 'job_dedicated_editor_required', 'job_dedicated_editor_required');
      if (
        (contentKind === 'construction-sites') !==
        (existingItem?.genericType === CONSTRUCTION_SITES_GENERIC_TYPE)
      )
        return errorJson(404, 'not_found', 'not_found');
      if (contentKind === 'faq' && existingItem?.genericType !== 'FAQ') {
        return errorJson(404, 'not_found', 'FAQ wurde nicht gefunden.');
      }
      if (contentKind === 'cockpit-cards' && existingItem?.genericType !== 'COCKPIT_CARD')
        return errorJson(404, 'not_found', 'Kachel wurde nicht gefunden.');
      const providerAuthorization = await authorizeMainserverExistingContent({
        actor,
        action: pluginActionFor(contentKind, 'delete'),
        contentType: contentTypeFor(contentKind),
        contentId: itemId,
        item: existingItem,
        ...(contentKind === 'construction-sites' ? { forceExactScopeAuthorization: true } : {}),
      });
      if (isResponse(providerAuthorization)) return providerAuthorization;
      const site = contentKind === 'construction-sites';
      const targetType = contentTypeFor(contentKind);
      if (site) {
        const { payload } = existingItem;
        const previous = isRecord(payload) ? payload.studioConstructionSiteOperation : undefined;
        const reserved = await reserveGalleryWrite(
          actor,
          {
            targetType,
            targetId: itemId,
            previousOperationId: typeof previous === 'string' ? previous : undefined,
          },
          undefined
        );
        if (!reserved) return galleryWriteConflict('construction_site_content_conflict');
      }
      let data;
      try {
        data = await deleteSvaMainserverGenericItem({ ...actor, genericItemId: itemId });
      } catch (error) {
        if (site) await rejectGalleryWrite(actor, targetType);
        throw error;
      }
      if (site) {
        try {
          await finishGalleryWrite(actor, targetType, (service) =>
            service.replaceReferences({
              instanceId: actor.instanceId,
              targetType,
              targetId: itemId,
              references: [],
            })
          );
        } catch {
          await finalizeMainserverMutation({
            actor,
            contentId: itemId,
            observedDataProviderId: existingItem.dataProvider?.id,
            providerOutcome: 'succeeded',
            reconciliationStatus: 'reconciliation_required',
            completedSteps: ['provider_write', 'tombstone'],
            lastErrorCode: 'media_reference_cleanup_failed',
          });
          return json(
            {
              data: { ...data, reconciliationRequired: true },
              meta: { reconciliationStatus: 'reconciliation_required' },
            },
            202
          );
        }
      }
      await finalizeGenericItemDeletion(actor, itemId, existingItem?.dataProvider?.id, site);
      logSuccess('mainserver_generic-items_delete', itemId);
      return json({ data });
    },
  });
};
