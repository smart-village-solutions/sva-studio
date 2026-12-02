import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_MAINSERVER_VISIBLE_TYPES } from './iam-content-list-api.shared';
import type { TargetedMutationContentType } from './iam-content-list-projection-model.server';
import { serverEntryRouteDispatchers } from './server-entry-routes.server';

const providerRoutes = vi.hoisted(() => ({
  news: vi.fn(),
  events: vi.fn(),
  poi: vi.fn(),
  tours: vi.fn(),
  genericItems: vi.fn(),
  surveys: vi.fn(),
  constructionSites: vi.fn(),
  jobs: vi.fn(),
  vouchers: vi.fn(),
}));

const mutationRoutes = {
  'news.article': ['news', 'news', 'POST', 'news', 'create'],
  'events.event-record': ['events', 'events', 'PATCH', 'events/42', 'update'],
  'poi.point-of-interest': ['poi', 'poi', 'PATCH', 'poi/42', 'update'],
  'tours.tour': ['tours', 'tours', 'PATCH', 'tours/42', 'update'],
  'generic-items.generic-item': [
    'generic items',
    'genericItems',
    'PATCH',
    'generic-items/42',
    'update',
  ],
  'faq.faq': ['generic items', 'genericItems', 'PATCH', 'faqs/42', 'update'],
  'cockpit-cards.cockpit-card': [
    'generic items',
    'genericItems',
    'PATCH',
    'cockpit-cards/42',
    'update',
  ],
  'projects.project': ['generic items', 'genericItems', 'PATCH', 'projects/42', 'update'],
  'surveys.survey': ['surveys', 'surveys', 'PATCH', 'surveys/42', 'update'],
  'construction-sites.construction-site': [
    'generic items',
    'constructionSites',
    'PATCH',
    'construction-sites/42',
    'update',
  ],
  'jobs.job': ['generic items', 'jobs', 'PATCH', 'jobs/42', 'update'],
  'vouchers.voucher': ['generic items', 'vouchers', 'POST', 'vouchers/commit', 'update'],
} as const satisfies Record<
  TargetedMutationContentType,
  readonly [string, keyof typeof providerRoutes, 'POST' | 'PATCH', string, 'create' | 'update']
>;

const state = vi.hoisted(() => ({
  loadMainserverMutationJournal: vi.fn(),
  markMediaContentSaveFromMainserverMutation: vi.fn(),
  readMainserverMutationFollowUpContext: vi.fn(),
  refreshProjectedContentsForMainserverMutation: vi.fn(),
  loggerWarn: vi.fn(),
}));

vi.mock('@sva/auth-runtime/server', () => ({
  loadMainserverMutationJournal: state.loadMainserverMutationJournal,
  markMediaContentSaveFromMainserverMutation: state.markMediaContentSaveFromMainserverMutation,
}));

vi.mock('@sva/sva-mainserver/server', () => ({
  dispatchSvaMainserverNewsRequest: providerRoutes.news,
  dispatchSvaMainserverEventsRequest: providerRoutes.events,
  dispatchSvaMainserverPoiRequest: providerRoutes.poi,
  toursRoute: { dispatchSvaMainserverToursRequest: providerRoutes.tours },
  dispatchSvaMainserverGenericItemsRequest: providerRoutes.genericItems,
  dispatchSvaMainserverSurveysRequest: providerRoutes.surveys,
  dispatchSvaMainserverConstructionSitesRequest: providerRoutes.constructionSites,
  dispatchSvaMainserverJobsRequest: providerRoutes.jobs,
  dispatchSvaMainserverVouchersRequest: providerRoutes.vouchers,
  readMainserverMutationFollowUpContext: state.readMainserverMutationFollowUpContext,
}));

vi.mock('@sva/server-runtime', () => ({
  createSdkLogger: () => ({
    warn: state.loggerWarn,
  }),
}));

vi.mock('./iam-content-list-projection.server', () => ({
  refreshProjectedContentsForMainserverMutation:
    state.refreshProjectedContentsForMainserverMutation,
}));

import { refreshProjectionAfterMainserverMutation } from './mainserver-projection-refresh.server';

describe('mainserver projection refresh', () => {
  beforeEach(() => {
    for (const route of Object.values(providerRoutes)) route.mockReset().mockResolvedValue(null);
    state.loadMainserverMutationJournal.mockReset();
    state.markMediaContentSaveFromMainserverMutation.mockReset();
    state.markMediaContentSaveFromMainserverMutation.mockResolvedValue('marked');
    state.readMainserverMutationFollowUpContext.mockReset();
    state.refreshProjectedContentsForMainserverMutation.mockReset();
    state.loggerWarn.mockReset();
    state.readMainserverMutationFollowUpContext.mockReturnValue({
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-user-1',
      actorAccountId: 'account-1',
      actorDisplayName: 'Redaktion',
      activeOrganizationId: 'org-1',
      actingPrincipalType: 'organization',
      credentialSource: 'organization',
      credentialFingerprint: 'a'.repeat(64),
      operationExternalId: 'operation-1',
    });
    state.loadMainserverMutationJournal.mockResolvedValue({
      authorizationMode: 'exact',
    });
  });

  it.each(DEFAULT_MAINSERVER_VISIBLE_TYPES.filter((type) => type !== 'static-pages.page'))(
    'dispatches a supported %s mutation to the canonical projection',
    async (contentType) => {
      const [label, providerRoute, method, path, operation] = mutationRoutes[contentType];
      const descriptor = serverEntryRouteDispatchers.find(
        (entry) => entry.label === `mainserver ${label}`
      );
      if (!descriptor) throw new Error(`Missing Studio dispatcher for ${contentType}`);
      const request = new Request(`https://studio.test/api/v1/mainserver/${path}`, { method });
      const response = Response.json({
        data: { id: '42' },
        ...(contentType === 'vouchers.voucher' ? { meta: { operation: 'update' } } : {}),
      });
      providerRoutes[providerRoute].mockResolvedValueOnce(response);

      const dispatch = await descriptor.getDispatcher();
      await expect(dispatch(request)).resolves.toBe(response);
      expect(providerRoutes[providerRoute]).toHaveBeenCalledExactlyOnceWith(request);
      expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenCalledExactlyOnceWith({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-user-1',
        actorAccountId: 'account-1',
        actorDisplayName: 'Redaktion',
        mutationRef: 'operation-1',
        contentType,
        organizationId: 'org-1',
        actingPrincipalType: 'organization',
        credentialFingerprint: 'a'.repeat(64),
        authorizationMode: 'exact',
        operation,
        entityId: '42',
      });
    }
  );

  it('refreshes only the updated tour with the bound principal after a successful PATCH', async () => {
    await refreshProjectionAfterMainserverMutation(
      new Request('https://studio.test/api/v1/mainserver/tours/42', { method: 'PATCH' }),
      Response.json({ data: { id: '42' } }),
      'tours.tour'
    );

    expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        contentType: 'tours.tour',
        entityId: '42',
        operation: 'update',
        organizationId: 'org-1',
        actingPrincipalType: 'organization',
      })
    );
  });

  it.each([
    ['PATCH', 'tours/42/visibility', 'update'],
    ['DELETE', 'tours/42', 'delete'],
  ])('projects tour lifecycle requests with %s', async (method, path, operation) => {
    const descriptor = serverEntryRouteDispatchers.find(
      (entry) => entry.label === 'mainserver tours'
    );
    if (!descriptor) throw new Error('Missing Studio dispatcher for tours');
    providerRoutes.tours.mockResolvedValueOnce(Response.json({ data: { id: '42' } }));

    const dispatch = await descriptor.getDispatcher();
    await dispatch(new Request(`https://studio.test/api/v1/mainserver/${path}`, { method }));

    expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ contentType: 'tours.tour', entityId: '42', operation })
    );
  });

  it('correlates a successful provider mutation with its media save operation', async () => {
    await refreshProjectionAfterMainserverMutation(
      new Request('https://studio.test/api/v1/mainserver/news', {
        method: 'POST',
        headers: {
          'x-sva-content-media-save-operation-id': '00000000-0000-4000-8000-000000000001',
        },
      }),
      Response.json({ data: { id: 'news-1' } }),
      'news.article'
    );

    expect(state.markMediaContentSaveFromMainserverMutation).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      actorSubject: 'kc-user-1',
      operationId: '00000000-0000-4000-8000-000000000001',
      targetType: 'news.article',
      targetId: 'news-1',
    });
  });

  it('does not correlate failed provider mutations with media save operations', async () => {
    await refreshProjectionAfterMainserverMutation(
      new Request('https://studio.test/api/v1/mainserver/news', {
        method: 'POST',
        headers: {
          'x-sva-content-media-save-operation-id': '00000000-0000-4000-8000-000000000001',
        },
      }),
      Response.json({ error: 'failed' }, { status: 503 }),
      'news.article'
    );

    expect(state.markMediaContentSaveFromMainserverMutation).not.toHaveBeenCalled();
  });

  it('uses the immutable mainserver operation id as the history correlation reference', async () => {
    state.readMainserverMutationFollowUpContext.mockReturnValueOnce({
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-user-1',
      actorAccountId: 'account-1',
      actorDisplayName: 'Redaktion',
      activeOrganizationId: 'org-1',
      actingPrincipalType: 'organization',
      credentialSource: 'organization',
      credentialFingerprint: 'a'.repeat(64),
      operationExternalId: 'operation-immutable-1',
    });
    await refreshProjectionAfterMainserverMutation(
      new Request('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        headers: { 'x-sva-operation-id': 'operation-immutable-1' },
      }),
      new Response(JSON.stringify({ data: { id: 'news-1' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
      'news.article'
    );

    expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenCalledWith(
      expect.objectContaining({ mutationRef: 'operation-immutable-1' })
    );
  });

  it('accepts generic item projection refreshes', async () => {
    await refreshProjectionAfterMainserverMutation(
      new Request('https://studio.test/api/v1/mainserver/generic-items', { method: 'POST' }),
      new Response(JSON.stringify({ data: { id: 'generic-1' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
      'generic-items.generic-item'
    );

    expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-user-1',
      actorAccountId: 'account-1',
      actorDisplayName: 'Redaktion',
      mutationRef: 'operation-1',
      contentType: 'generic-items.generic-item',
      organizationId: 'org-1',
      actingPrincipalType: 'organization',
      credentialFingerprint: 'a'.repeat(64),
      authorizationMode: 'exact',
      operation: 'create',
      entityId: 'generic-1',
    });
  });

  it('refreshes bound project updates using the provider id from the response header', async () => {
    await refreshProjectionAfterMainserverMutation(
      new Request('https://studio.test/api/v1/mainserver/projects/project-1', { method: 'PATCH' }),
      new Response(JSON.stringify({ data: { id: 'project-1' } }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'x-sva-mainserver-entity-id': 'provider-project-1',
        },
      }),
      'projects.project'
    );

    expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        contentType: 'projects.project',
        operation: 'update',
        entityId: 'provider-project-1',
      })
    );
  });

  it('derives mutation identity from root response ids and Location headers', async () => {
    await refreshProjectionAfterMainserverMutation(
      new Request('https://studio.test/api/v1/mainserver/news', { method: 'POST' }),
      new Response(JSON.stringify({ id: 'news-root-1' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      }),
      'news.article'
    );
    await refreshProjectionAfterMainserverMutation(
      new Request('https://studio.test/api/v1/mainserver/events', { method: 'POST' }),
      new Response(null, {
        status: 201,
        headers: { location: '/api/v1/mainserver/events/event-location-1' },
      }),
      'events.event-record'
    );

    expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ entityId: 'news-root-1' })
    );
    expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ entityId: 'event-location-1' })
    );
  });

  it('preserves a successful create response when no item identity can be resolved', async () => {
    await expect(
      refreshProjectionAfterMainserverMutation(
        new Request('https://studio.test/api/v1/mainserver/generic-items', { method: 'POST' }),
        new Response('created', { status: 200, headers: { 'content-type': 'text/plain' } }),
        'generic-items.generic-item'
      )
    ).resolves.toBeUndefined();

    expect(state.refreshProjectedContentsForMainserverMutation).not.toHaveBeenCalled();
    expect(state.loggerWarn).toHaveBeenCalledWith(
      'Mainserver mutation succeeded without a resolvable entity identity',
      expect.objectContaining({ contentType: 'generic-items.generic-item', method: 'POST' })
    );
  });

  it.each([
    ['events', 'events.event-record', 'event-9'],
    ['vouchers', 'vouchers.voucher', '2'],
  ] as const)(
    'derives delete refresh identity from the %s request path',
    async (collection, contentType, entityId) => {
      await refreshProjectionAfterMainserverMutation(
        new Request(`https://studio.test/api/v1/mainserver/${collection}/${entityId}`, {
          method: 'DELETE',
        }),
        new Response(JSON.stringify({ data: { id: entityId } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
        contentType
      );

      expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenCalledWith({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-user-1',
        actorAccountId: 'account-1',
        actorDisplayName: 'Redaktion',
        mutationRef: 'operation-1',
        contentType,
        organizationId: 'org-1',
        actingPrincipalType: 'organization',
        credentialFingerprint: 'a'.repeat(64),
        authorizationMode: 'exact',
        operation: 'delete',
        entityId,
      });
    }
  );

  it('derives the entity id from nested mutation paths like visibility updates', async () => {
    await refreshProjectionAfterMainserverMutation(
      new Request('https://studio.test/api/v1/mainserver/news/news-42/visibility', {
        method: 'PATCH',
      }),
      new Response(null, { status: 204 }),
      'news.article'
    );

    expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-user-1',
      actorAccountId: 'account-1',
      actorDisplayName: 'Redaktion',
      mutationRef: 'operation-1',
      contentType: 'news.article',
      organizationId: 'org-1',
      actingPrincipalType: 'organization',
      credentialFingerprint: 'a'.repeat(64),
      authorizationMode: 'exact',
      operation: 'update',
      entityId: 'news-42',
    });
  });

  it('keeps nested survey response ids from replacing the survey path identity', async () => {
    await refreshProjectionAfterMainserverMutation(
      new Request(
        'https://studio.test/api/v1/mainserver/surveys/survey-42/free-text-responses/response-1',
        { method: 'PATCH' }
      ),
      new Response(JSON.stringify({ data: { id: 'response-1' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
      'surveys.survey'
    );

    expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenCalledWith(
      expect.objectContaining({ contentType: 'surveys.survey', entityId: 'survey-42' })
    );
  });

  it('skips targeted entity id derivation when the request path is outside known mainserver collections', async () => {
    await expect(
      refreshProjectionAfterMainserverMutation(
        new Request('https://studio.test/api/v1/other/news/news-42', {
          method: 'PATCH',
        }),
        new Response(null, { status: 204 }),
        'news.article'
      )
    ).resolves.toBeUndefined();
    await expect(
      refreshProjectionAfterMainserverMutation(
        new Request('https://studio.test/api/v1/mainserver/unknown/news-42', {
          method: 'PATCH',
        }),
        new Response(null, { status: 204 }),
        'news.article'
      )
    ).resolves.toBeUndefined();

    expect(state.refreshProjectedContentsForMainserverMutation).not.toHaveBeenCalled();
  });

  it.each(['POST', 'PATCH', 'DELETE'])(
    'reports an incomplete Jobs projection after successful %s',
    async (method) => {
      state.refreshProjectedContentsForMainserverMutation.mockRejectedValueOnce(
        new Error('projection down')
      );
      const result = await refreshProjectionAfterMainserverMutation(
        new Request('https://studio.test/api/v1/mainserver/jobs/42', { method }),
        Response.json({ data: { id: '42' } }),
        'jobs.job'
      );
      expect(result).toBe(false);
    }
  );
  it('retries a failed Jobs follow-up with the same operation identity', async () => {
    const request = new Request('https://studio.test/api/v1/mainserver/jobs/42', {
      method: 'PATCH',
    });
    const response = Response.json({ data: { id: '42' } });
    state.refreshProjectedContentsForMainserverMutation.mockRejectedValueOnce(
      new Error('projection down')
    );
    expect(await refreshProjectionAfterMainserverMutation(request, response, 'jobs.job')).toBe(
      false
    );
    expect(
      await refreshProjectionAfterMainserverMutation(request, response, 'jobs.job')
    ).toBeUndefined();
    expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ mutationRef: 'operation-1', entityId: '42' })
    );
  });
  it('reports missing Jobs follow-up identity as incomplete', async () => {
    state.readMainserverMutationFollowUpContext.mockReturnValueOnce(undefined);
    expect(
      await refreshProjectionAfterMainserverMutation(
        new Request('https://studio.test/api/v1/mainserver/jobs/42', { method: 'PATCH' }),
        Response.json({ data: { id: '42' } }),
        'jobs.job'
      )
    ).toBe(false);
    expect(state.refreshProjectedContentsForMainserverMutation).not.toHaveBeenCalled();
  });
  it('preserves a successful provider write when the projection follow-up fails', async () => {
    state.refreshProjectedContentsForMainserverMutation.mockRejectedValueOnce(
      new Error('projection down')
    );

    await expect(
      refreshProjectionAfterMainserverMutation(
        new Request('https://studio.test/api/v1/mainserver/news/news-1', { method: 'PATCH' }),
        new Response(null, { status: 204 }),
        'news.article'
      )
    ).resolves.toBeUndefined();

    expect(state.loggerWarn).toHaveBeenCalledWith(
      'Mainserver mutation projection refresh failed after a successful provider write',
      expect.objectContaining({
        contentType: 'news.article',
        entityId: 'news-1',
        error: 'projection down',
      })
    );
  });

  it('skips projection refresh for read-only requests and failed responses', async () => {
    await refreshProjectionAfterMainserverMutation(
      new Request('https://studio.test/api/v1/mainserver/news', { method: 'GET' }),
      new Response('{}', { status: 200 }),
      'news.article'
    );
    await refreshProjectionAfterMainserverMutation(
      new Request('https://studio.test/api/v1/mainserver/news', { method: 'POST' }),
      new Response('{}', { status: 503 }),
      'news.article'
    );

    expect(state.refreshProjectedContentsForMainserverMutation).not.toHaveBeenCalled();
  });

  it('skips projection refresh when no mutation principal context was bound', async () => {
    state.readMainserverMutationFollowUpContext.mockReturnValueOnce(undefined);

    await refreshProjectionAfterMainserverMutation(
      new Request('https://studio.test/api/v1/mainserver/news/news-1', { method: 'PATCH' }),
      new Response(JSON.stringify({ data: { id: 'news-1' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
      'news.article'
    );

    expect(state.refreshProjectedContentsForMainserverMutation).not.toHaveBeenCalled();
    expect(state.loggerWarn).toHaveBeenCalledWith(
      'Skipped Mainserver mutation projection refresh without a bound principal context',
      expect.objectContaining({ contentType: 'news.article', method: 'PATCH' })
    );
  });

  it('keeps the mutation fachlich successful when journal loading fails', async () => {
    state.loadMainserverMutationJournal.mockRejectedValueOnce(new Error('db down'));

    await expect(
      refreshProjectionAfterMainserverMutation(
        new Request('https://studio.test/api/v1/mainserver/poi', { method: 'POST' }),
        new Response(JSON.stringify({ data: { id: 'poi-1' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
        'poi.point-of-interest'
      )
    ).resolves.toBeUndefined();

    expect(state.refreshProjectedContentsForMainserverMutation).not.toHaveBeenCalled();
    expect(state.loggerWarn).toHaveBeenCalledTimes(1);
  });

  it('keeps a personal principal with an active organization bound to personal credentials', async () => {
    state.readMainserverMutationFollowUpContext.mockReturnValueOnce({
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-user-1',
      actorAccountId: 'account-1',
      actorDisplayName: 'Persönliche Redaktion',
      activeOrganizationId: 'org-1',
      actingPrincipalType: 'user',
      credentialSource: 'user',
      credentialFingerprint: 'b'.repeat(64),
      operationExternalId: 'operation-user-1',
    });

    await expect(
      refreshProjectionAfterMainserverMutation(
        new Request('https://studio.test/api/v1/mainserver/poi', { method: 'POST' }),
        new Response(JSON.stringify({ data: { id: 'poi-1' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
        'poi.point-of-interest'
      )
    ).resolves.toBeUndefined();

    expect(state.refreshProjectedContentsForMainserverMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        actingPrincipalType: 'user',
        credentialFingerprint: 'b'.repeat(64),
        mutationRef: 'operation-user-1',
      })
    );
  });
});
