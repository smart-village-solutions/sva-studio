import { withNewsPushChange } from './news-push.js';
import type { AuthenticatedRequestContext } from '@sva/auth-runtime/server';
import { isResponse, json } from './content-route-core.js';
import { SvaMainserverError } from './errors.js';
import { collectBlockMedia, validateEditorialAudio } from './editorial-audio.js';
import { authorizeOrResponse, NEWS_CONTENT_TYPE, type RouteMatch } from './news-route-access.js';
import { parseAuthorizedNewsInput, parseVisibilityInput } from './news-route-input.js';
import { preserveExistingNewsMetadata } from './news-route-metadata.js';
import { createNewsItemMutationHandler, emitNewsAuditEvent } from './news-route-workflow.js';
import {
  type MainserverMutationActor,
  authorizeMainserverExistingContent,
  finalizeMainserverMutation,
  finalizeMainserverMutationFailure,
  resolveMainserverVisibilityAction,
  toMainserverAdditionalActions,
} from './mutation-principal.js';
import {
  changeSvaMainserverNewsVisibility,
  deleteSvaMainserverNews,
  getSvaMainserverNews,
  sendSvaMainserverNewsPush,
  updateSvaMainserverNews,
} from './service.js';
import type { SvaMainserverNewsInput } from '../types.js';

export const handleItemUpdate = async (
  request: Request,
  route: Extract<RouteMatch, { readonly kind: 'item' }>,
  ctx: AuthenticatedRequestContext,
  requestId: string | undefined,
  logSuccess: (operation: string, newsId?: string) => void
) => {
  let providerWriteStarted = false;
  return createNewsItemMutationHandler({
    providerWriteStarted: () => providerWriteStarted,
    route,
    action: 'news.update',
    requestId,
    parse: async (inputRequest) =>
      await parseAuthorizedNewsInput(inputRequest, ctx, { allowPushNotification: true }),
    execute: async (actor, parsed) => {
      let response: Response;
      const push = parsed.news.pushNotification === true || parsed.pushSchedule !== undefined;
      const auditUpdate = async (result: 'success' | 'failure', error?: unknown) => {
        const event = {
          ctx,
          instanceId: actor.instanceId,
          result,
          newsId: route.newsId,
          ...(result === 'failure'
            ? { reasonCode: error instanceof SvaMainserverError ? error.code : 'internal_error' }
            : {}),
        };
        await emitNewsAuditEvent({ ...event, actionId: 'news.update' });
        if (push) await emitNewsAuditEvent({ ...event, actionId: 'news.pushNotification' });
      };
      if (push) {
        const pushAuthorization = await authorizeOrResponse(
          ctx,
          'news.pushNotification',
          route.newsId
        );
        if (isResponse(pushAuthorization)) return pushAuthorization;
      }
      try {
        const existing = await getSvaMainserverNews({ ...actor, newsId: route.newsId });
        const providerAuthorization = await authorizeMainserverExistingContent({
          forceExactScopeAuthorization: true,
          actor,
          action: 'news.update',
          contentType: NEWS_CONTENT_TYPE,
          contentId: route.newsId,
          item: existing,
          additionalActions: [
            ...toMainserverAdditionalActions(
              resolveMainserverVisibilityAction(existing.visible, parsed.visible)
            ),
            ...(push ? ['news.pushNotification'] : []),
            ...(parsed.pushSchedule ? ['news.read'] : []),
          ],
        });
        if (isResponse(providerAuthorization)) return providerAuthorization;
        await validateEditorialAudio(
          {
            request,
            ctx,
            instanceId: actor.instanceId,
            targetType: NEWS_CONTENT_TYPE,
            targetId: route.newsId,
          },
          collectBlockMedia(parsed.news.contentBlocks),
          collectBlockMedia(existing.contentBlocks)
        );
        response = await withNewsPushChange(actor, route.newsId, existing, parsed, () =>
          updateNewsForRoute(
            { kind: 'item', newsId: route.newsId },
            actor,
            preserveExistingNewsMetadata(parsed.news, existing),
            parsed.visible,
            existing.visible,
            () => {
              providerWriteStarted = true;
            }
          )
        );
        if (!response.ok) return response;
        await finalizeMainserverMutation({
          actor,
          providerOutcome: 'succeeded',
          reconciliationStatus: 'complete',
          completedSteps: ['provider_write'],
          contentId: route.newsId,
          observedDataProviderId: existing.dataProvider?.id,
        });
      } catch (error) {
        await finalizeMainserverMutationFailure({
          actor,
          error,
          providerOutcome: providerWriteStarted ? 'unknown' : 'failed',
          completedSteps: providerWriteStarted ? [] : ['provider_write_not_started'],
          contentId: route.newsId,
        });
        await auditUpdate('failure', error);
        throw error;
      }
      await auditUpdate('success');
      logSuccess('mainserver_news_update', route.newsId);
      return response;
    },
  })(request, ctx);
};

export const handleItemDelete = async (
  request: Request,
  route: Extract<RouteMatch, { readonly kind: 'item' }>,
  ctx: AuthenticatedRequestContext,
  requestId: string | undefined,
  logSuccess: (operation: string, newsId?: string) => void
) => {
  return createNewsItemMutationHandler({
    route,
    action: 'news.delete',
    requestId,
    parse: async () => ({ newsId: route.newsId }),
    execute: async (actor) => {
      let response: Response;
      try {
        const existing = await getSvaMainserverNews({ ...actor, newsId: route.newsId });
        const providerAuthorization = await authorizeMainserverExistingContent({
          forceExactScopeAuthorization: true,
          actor,
          action: 'news.delete',
          contentType: NEWS_CONTENT_TYPE,
          contentId: route.newsId,
          item: existing,
        });
        if (isResponse(providerAuthorization)) return providerAuthorization;
        response = await withNewsPushChange(actor, route.newsId, existing, { deleted: true }, () =>
          deleteNewsForRoute({ kind: 'item', newsId: route.newsId }, actor)
        );
        if (!response.ok) return response;
        await finalizeMainserverMutation({
          actor,
          providerOutcome: 'succeeded',
          reconciliationStatus: 'complete',
          completedSteps: ['provider_write', 'tombstone'],
          contentId: route.newsId,
          observedDataProviderId: existing.dataProvider?.id,
        });
      } catch (error) {
        await finalizeMainserverMutationFailure({
          actor,
          error,
          contentId: route.newsId,
        });
        await emitNewsAuditEvent({
          ctx,
          instanceId: actor.instanceId,
          actionId: 'news.delete',
          result: 'failure',
          newsId: route.newsId,
          reasonCode: error instanceof SvaMainserverError ? error.code : 'internal_error',
        });
        throw error;
      }
      await emitNewsAuditEvent({
        ctx,
        instanceId: actor.instanceId,
        actionId: 'news.delete',
        result: 'success',
        newsId: route.newsId,
      });
      logSuccess('mainserver_news_delete', route.newsId);
      return response;
    },
  })(request, ctx);
};

export const handleVisibilityUpdate = async (
  request: Request,
  route: Extract<RouteMatch, { readonly kind: 'itemVisibility' }>,
  ctx: AuthenticatedRequestContext,
  requestId: string | undefined,
  logSuccess: (operation: string, newsId?: string) => void
) => {
  return createNewsItemMutationHandler({
    route,
    action: 'news.update',
    requestId,
    parse: async (inputRequest) => await parseVisibilityInput(inputRequest),
    execute: async (actor, parsed) => {
      let response: Response;
      try {
        const existing = await getSvaMainserverNews({ ...actor, newsId: route.newsId });
        const providerAuthorization = await authorizeMainserverExistingContent({
          forceExactScopeAuthorization: true,
          actor,
          action: 'news.update',
          contentType: NEWS_CONTENT_TYPE,
          contentId: route.newsId,
          item: existing,
          additionalActions: toMainserverAdditionalActions(
            resolveMainserverVisibilityAction(existing.visible, parsed.visible)
          ),
        });
        if (isResponse(providerAuthorization)) return providerAuthorization;
        response = await withNewsPushChange(actor, route.newsId, existing, parsed, () =>
          changeNewsVisibilityForRoute(route, actor, parsed.visible)
        );
        if (!response.ok) return response;
        await finalizeMainserverMutation({
          actor,
          providerOutcome: 'succeeded',
          reconciliationStatus: 'complete',
          completedSteps: ['provider_write'],
          contentId: route.newsId,
          observedDataProviderId: existing.dataProvider?.id,
        });
      } catch (error) {
        await finalizeMainserverMutationFailure({
          actor,
          error,
          contentId: route.newsId,
        });
        await emitNewsAuditEvent({
          ctx,
          instanceId: actor.instanceId,
          actionId: 'news.visibility.update',
          result: 'failure',
          newsId: route.newsId,
          reasonCode: error instanceof SvaMainserverError ? error.code : 'internal_error',
        });
        throw error;
      }
      await emitNewsAuditEvent({
        ctx,
        instanceId: actor.instanceId,
        actionId: 'news.visibility.update',
        result: 'success',
        newsId: route.newsId,
      });
      logSuccess('mainserver_news_visibility_update', route.newsId);
      return response;
    },
  })(request, ctx);
};

const updateNewsForRoute = async (
  route: Extract<RouteMatch, { kind: 'item' }>,
  actor: MainserverMutationActor,
  news: SvaMainserverNewsInput,
  visible: boolean | undefined,
  wasVisible: boolean,
  onProviderWrite: () => void
) => {
  onProviderWrite();
  const publishFirst = !wasVisible && news.pushNotification;
  let data = await updateSvaMainserverNews({
    ...actor,
    newsId: route.newsId,
    news: publishFirst ? { ...news, pushNotification: false } : news,
  });
  if (visible !== undefined) {
    await changeSvaMainserverNewsVisibility({ ...actor, newsId: route.newsId, visible });
  }
  if (publishFirst && !data.pushNotificationsSentAt) {
    const pushNotificationsSentAt = await sendSvaMainserverNewsPush({
      ...actor,
      newsId: route.newsId,
      news: { ...news, dataProvider: data.dataProvider },
    });
    data = { ...data, pushNotificationsSentAt };
  }
  return json({ data: visible === undefined ? data : { ...data, visible } });
};

const changeNewsVisibilityForRoute = async (
  route: Extract<RouteMatch, { kind: 'itemVisibility' }>,
  actor: MainserverMutationActor,
  visible: boolean
) => {
  await changeSvaMainserverNewsVisibility({ ...actor, newsId: route.newsId, visible });
  return json({ data: { id: route.newsId, visible } });
};

const deleteNewsForRoute = async (
  route: Extract<RouteMatch, { kind: 'item' }>,
  actor: {
    readonly instanceId: string;
    readonly keycloakSubject: string;
    readonly activeOrganizationId?: string;
  }
) => {
  const data = await deleteSvaMainserverNews({ ...actor, newsId: route.newsId });
  return json({ data });
};
