import { readMainserverDetailObservation } from './mutation-principal-resource-access.js';
import { parseContentBlocks } from './news-route-blocks.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  sendSvaMainserverNewsPush: vi.fn(),
  enqueue: vi.fn(),
  query: vi.fn(),
  withAuthenticatedUser: vi.fn(),
  authorizeContentPrimitiveForUser: vi.fn(),
  completeIdempotency: vi.fn(),
  emitAuthAuditEvent: vi.fn(),
  reserveIdempotency: vi.fn(),
  resolveActorInfo: vi.fn(),
  resolveMutationPrincipalContext: vi.fn(),
  scopeMode: vi.fn(),
  loadCurrentMainserverDataProviderBinding: vi.fn(),
  authorizeMainserverDataProviderAccess: vi.fn(),
  recordMainserverDataProviderObservation: vi.fn(),
  beginMainserverMutationJournal: vi.fn(),
  finalizeMainserverMutationJournal: vi.fn(),
  loadMainserverMutationJournal: vi.fn(),
  validateCsrf: vi.fn(),
  listSvaMainserverNews: vi.fn(),
  getSvaMainserverNews: vi.fn(),
  createSvaMainserverNews: vi.fn(),
  updateSvaMainserverNews: vi.fn(),
  changeSvaMainserverNewsVisibility: vi.fn(),
  deleteSvaMainserverNews: vi.fn(),
  loggerInfo: vi.fn(),
  loggerDebug: vi.fn(),
  loggerWarn: vi.fn(),
  loggerError: vi.fn(),
  createSdkLogger: vi.fn(() => ({
    debug: state.loggerDebug,
    info: state.loggerInfo,
    warn: state.loggerWarn,
    error: state.loggerError,
  })),
  getWorkspaceContext: vi.fn(() => ({ requestId: 'req-news', traceId: 'trace-news' })),
}));

vi.mock('@sva/auth-runtime/server', async (importOriginal) => ({
  withInstanceScopedDb: async (_instance: string, work: (client: object) => Promise<unknown>) =>
    work({ query: state.query }),
  enqueueStudioJobWithClient: state.enqueue,
  readConfiguredPluginTenantAccess: async () => ({ allowed: true }),
  resolveMainserverEditorialPrincipals: (
    await importOriginal<typeof import('@sva/auth-runtime/server')>()
  ).resolveMainserverEditorialPrincipals,
  readMainserverScopeResolverMode: state.scopeMode,
  authorizeMainserverCreatePrincipal: vi.fn(() => ({
    allowed: true,
    authorizationMode: 'exact',
    resolverMode: 'automatic',
    reason: 'allowed',
  })),
  ...(await import('../../test/content-record-actions.js')),
  authorizeMainserverDataProviderAccess: state.authorizeMainserverDataProviderAccess,
  resolveEffectivePermissions: vi.fn(async () => ({ ok: true, permissions: [] })),
  withAuthenticatedUser: state.withAuthenticatedUser,
  authorizeContentPrimitiveForUser: state.authorizeContentPrimitiveForUser,
  completeIdempotency: state.completeIdempotency,
  emitAuthAuditEvent: state.emitAuthAuditEvent,
  reserveIdempotency: state.reserveIdempotency,
  resolveActorInfo: state.resolveActorInfo,
  resolveMutationPrincipalContext: state.resolveMutationPrincipalContext,
  loadCurrentMainserverDataProviderBinding: state.loadCurrentMainserverDataProviderBinding,
  recordMainserverDataProviderObservation: state.recordMainserverDataProviderObservation,
  beginMainserverMutationJournal: state.beginMainserverMutationJournal,
  finalizeMainserverMutationJournal: state.finalizeMainserverMutationJournal,
  loadMainserverMutationJournal: state.loadMainserverMutationJournal,
  validateCsrf: state.validateCsrf,
}));

vi.mock('@sva/server-runtime', async () => {
  const actual = await vi.importActual<typeof import('@sva/server-runtime')>('@sva/server-runtime');
  return {
    ...actual,
    createSdkLogger: state.createSdkLogger,
    getWorkspaceContext: state.getWorkspaceContext,
  };
});

vi.mock('./service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./service.js')>();
  return {
    ...actual,
    listSvaMainserverNews: state.listSvaMainserverNews,
    sendSvaMainserverNewsPush: state.sendSvaMainserverNewsPush,
    getSvaMainserverNews: state.getSvaMainserverNews,
    createSvaMainserverNews: state.createSvaMainserverNews,
    updateSvaMainserverNews: state.updateSvaMainserverNews,
    changeSvaMainserverNewsVisibility: state.changeSvaMainserverNewsVisibility,
    deleteSvaMainserverNews: state.deleteSvaMainserverNews,
  };
});

import { SvaMainserverError } from './errors.js';
import { readMainserverMutationFollowUpContext } from './mutation-principal.js';
import { dispatchSvaMainserverNewsRequest } from './news-route';

const ctx = {
  sessionId: 'session-1',
  activeOrganizationId: '11111111-1111-1111-8111-111111111111',
  user: {
    id: 'subject-1',
    email: 'editor@example.invalid',
    displayName: 'Editor',
    roles: ['editor'],
    instanceId: 'de-musterhausen',
  },
};

const newsInput = {
  title: 'Neue News',
  author: 'Editor',
  keywords: 'Rathaus, Termin',
  externalId: 'ext-1',
  fullVersion: true,
  charactersToBeShown: 240,
  newsType: 'press',
  publishedAt: '2026-04-14T09:30:00.000Z',
  publicationDate: '2026-04-14T09:00:00.000Z',
  showPublishDate: true,
  categoryName: 'Allgemein',
  categories: [{ name: 'Allgemein' }],
  sourceUrl: { url: 'https://example.invalid/news', description: 'Quelle' },
  address: {
    street: 'Markt 1',
    zip: '12345',
    city: 'Musterhausen',
    geoLocation: { latitude: 52.1, longitude: 13.1 },
  },
  contentBlocks: [
    {
      title: 'Abschnitt',
      intro: 'Kurztext',
      body: '<p>Body</p>',
      mediaContents: [
        { contentType: 'image', sourceUrl: { url: 'https://example.invalid/image.jpg' } },
      ],
    },
  ],
  pointOfInterestId: 'poi-1',
  pushNotification: true,
};

const updateNewsInput = {
  ...newsInput,
  pushNotification: undefined,
};

const createRequest = (url: string, init?: RequestInit): Request =>
  new Request(url, {
    ...init,
    headers: {
      Origin: 'https://studio.test',
      'X-Requested-With': 'XMLHttpRequest',
      ...(init?.method && init.method !== 'GET'
        ? { 'X-SVA-Acting-Principal-Type': 'organization' }
        : {}),
      ...(init?.headers ?? {}),
    },
  });

describe('dispatchSvaMainserverNewsRequest', () => {
  beforeEach(() => {
    state.sendSvaMainserverNewsPush.mockResolvedValue('2025-01-01T00:01:01Z');
    state.scopeMode.mockReturnValue('shadow');
    state.query.mockResolvedValue({ rows: [] });
    state.loadCurrentMainserverDataProviderBinding.mockResolvedValue({
      status: 'verified',
      dataProviderId: 'dp-org-1',
    });
    state.authorizeMainserverDataProviderAccess.mockResolvedValue({
      allowed: true,
      authorizationMode: 'exact',
      resolverMode: 'automatic',
      reason: 'allowed',
    });
    state.resolveActorInfo.mockResolvedValue({
      actor: {
        instanceId: 'de-musterhausen',
        actorAccountId: '00000000-0000-4000-8000-000000000001',
      },
    });
    state.resolveMutationPrincipalContext.mockResolvedValue({
      ok: true,
      context: {
        version: 1,
        instanceId: 'de-musterhausen',
        actorAccountId: '00000000-0000-4000-8000-000000000001',
        keycloakSubject: 'subject-1',
        activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        actingPrincipalType: 'organization',
        actingPrincipalId: '11111111-1111-1111-8111-111111111111',
        credentialSource: 'organization',
        credentialFingerprint: 'a'.repeat(64),
      },
    });
    state.recordMainserverDataProviderObservation.mockResolvedValue({
      outcome: 'created',
      binding: { status: 'verified' },
    });
    state.getSvaMainserverNews.mockResolvedValue({
      id: 'news-1',
      visible: true,
      dataProvider: { id: 'dp-org-1', name: 'Redaktion' },
    });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it.each([
    [undefined, 200, ['organization', 'user']],
    ['organization', 503, ['organization']],
  ] as const)(
    'keeps technical credential failures distinct for the detail in context %s',
    async (principal, status, sources) => {
      state.scopeMode.mockReturnValue('automatic');
      state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
      state.authorizeContentPrimitiveForUser.mockResolvedValue({
        ok: true,
        actor: { instanceId: ctx.user.instanceId, keycloakSubject: ctx.user.id },
        permissions: [],
      });
      state.resolveMutationPrincipalContext.mockImplementation(async ({ actingPrincipalType }) =>
        actingPrincipalType === 'organization'
          ? { ok: false, status: 'database_unavailable' }
          : {
              ok: true,
              context: {
                instanceId: ctx.user.instanceId,
                keycloakSubject: ctx.user.id,
                activeOrganizationId: ctx.activeOrganizationId,
                actingPrincipalType: 'user',
                credentialFingerprint: 'b'.repeat(64),
              },
            }
      );

      const request = createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        ...(principal ? { headers: { 'X-SVA-Acting-Principal-Type': principal } } : {}),
      });
      state.getSvaMainserverNews.mockResolvedValue({
        id: 'news-1',
        dataProvider: { id: 'dp-org-1', name: 'Redaktion' },
        updatedAt: '2026-12-01T10:00:00Z',
      });
      const response = await dispatchSvaMainserverNewsRequest(request);
      expect(readMainserverDetailObservation(request)).toEqual(
        status === 200
          ? {
              instanceId: ctx.user.instanceId,
              id: 'news-1',
              providerId: 'dp-org-1',
              providerName: 'Redaktion',
              type: 'news.article',
              updatedAt: '2026-12-01T10:00:00Z',
            }
          : undefined
      );
      expect(response?.status).toBe(status);
      expect(
        state.resolveMutationPrincipalContext.mock.calls.map(([input]) => input.actingPrincipalType)
      ).toEqual(sources);
      if (status === 200) {
        expect(state.getSvaMainserverNews).toHaveBeenCalledOnce();
        expect(state.getSvaMainserverNews).toHaveBeenCalledWith(
          expect.objectContaining({ actingPrincipalType: 'user', editorialRead: true })
        );
      } else {
        expect(state.getSvaMainserverNews).not.toHaveBeenCalled();
      }
    }
  );

  describe('read-only save recovery', () => {
    const operationId = 'operation-recovery-1';
    const requestStatus = () =>
      dispatchSvaMainserverNewsRequest(
        createRequest(`https://studio.test/api/v1/mainserver/news/operations/${operationId}`, {
          headers: { 'X-SVA-Acting-Principal-Type': 'organization' },
        })
      );
    beforeEach(() => {
      state.withAuthenticatedUser.mockImplementation(async (_request, handler) => handler(ctx));
      state.authorizeContentPrimitiveForUser.mockResolvedValue({
        ok: true,
        actor: {
          instanceId: 'de-musterhausen',
          keycloakSubject: 'subject-1',
        },
      });
      state.loadMainserverMutationJournal.mockResolvedValue({
        operationExternalId: operationId,
        actionId: 'news.create',
        contentType: 'news.article',
        contentId: 'news-1',
        providerOutcome: 'succeeded',
        reconciliationStatus: 'complete',
        completedSteps: ['authorized', 'provider_write'],
      });
    });
    it('returns only the confirmed result under current permission and exact read scope', async () => {
      const response = await requestStatus();
      expect(await response?.json()).toEqual({
        data: { operationId, outcome: 'succeeded', contentId: 'news-1' },
      });
      expect(response?.headers.get('cache-control')).toContain('no-store');
      expect(state.loadMainserverMutationJournal).toHaveBeenCalledWith({
        instanceId: 'de-musterhausen',
        operationExternalId: operationId,
        readScope: {
          actorAccountId: '00000000-0000-4000-8000-000000000001',
          activeOrganizationId: ctx.activeOrganizationId,
          actingPrincipalType: 'organization',
        },
      });
      expect(state.beginMainserverMutationJournal).not.toHaveBeenCalled();
      expect(state.reserveIdempotency).not.toHaveBeenCalled();
      expect(state.createSvaMainserverNews).not.toHaveBeenCalled();
      expect(state.updateSvaMainserverNews).not.toHaveBeenCalled();
      expect(state.getSvaMainserverNews).not.toHaveBeenCalled();
    });
    it('does not treat an old failed entry as proof of an unapplied write', async () => {
      state.loadMainserverMutationJournal.mockResolvedValue({
        actionId: 'news.update',
        contentType: 'news.article',
        contentId: 'news-1',
        providerOutcome: 'failed',
        completedSteps: ['authorized'],
      });
      expect(await (await requestStatus())?.json()).toEqual({
        data: { operationId, outcome: 'unknown' },
      });
    });
    it('hides missing or differently scoped operations', async () => {
      state.loadMainserverMutationJournal.mockResolvedValue(undefined);
      expect((await requestStatus())?.status).toBe(404);
    });
    it('rejects revoked permission before disclosing a private operation', async () => {
      state.authorizeContentPrimitiveForUser.mockResolvedValue({
        ok: false,
        status: 403,
        error: 'forbidden',
        message: 'Denied',
      });
      expect((await requestStatus())?.status).toBe(403);
      expect(state.loadMainserverMutationJournal).toHaveBeenCalledOnce();
    });
    it('checks only the original action and allows editors with scoped resource grants', async () => {
      const response = await requestStatus();
      expect(response?.status).toBe(200);
      expect(state.authorizeContentPrimitiveForUser).toHaveBeenCalledOnce();
      expect(state.authorizeContentPrimitiveForUser).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'news.create',
          resource: { contentType: 'news.article', contentId: 'news-1' },
        })
      );
    });
    it('requires an explicit principal even in compatibility mode', async () => {
      const response = await dispatchSvaMainserverNewsRequest(
        createRequest(`https://studio.test/api/v1/mainserver/news/operations/${operationId}`)
      );
      expect(response?.status).toBe(400);
      expect(state.loadMainserverMutationJournal).not.toHaveBeenCalled();
    });
  });

  it('ignores unrelated routes', async () => {
    await expect(
      dispatchSvaMainserverNewsRequest(new Request('https://studio.test/api/v1/iam/contents'))
    ).resolves.toBeNull();
  });

  it('lists news after content read authorization', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: {
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        organizationId: '11111111-1111-1111-8111-111111111111',
      },
      permissions: [],
    });
    state.listSvaMainserverNews.mockResolvedValue({
      data: [{ id: 'news-1' }, { id: 'excluded', dataProvider: { id: 'foreign' } }],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });

    const response = await dispatchSvaMainserverNewsRequest(
      new Request('https://studio.test/api/v1/mainserver/news')
    );

    expect(state.authorizeContentPrimitiveForUser).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'news.read', credentialVisibleCompatibility: true })
    );
    expect(state.listSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        includeInvisible: false,
        visibilityFilter: 'all',
        editorialStatusFilter: 'all',
        page: 1,
        pageSize: 25,
        actingPrincipalType: 'organization',
      })
    );
    await expect(response?.json()).resolves.toEqual({
      data: [{ id: 'news-1' }],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
  });

  it('respects personal credentials selected by organization policy for headerless lists', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'tenant', keycloakSubject: 'subject', organizationId: 'org' },
      permissions: [],
    });
    state.resolveMutationPrincipalContext.mockImplementation(async (input) =>
      input.actingPrincipalType === 'organization'
        ? { ok: false, status: 'organization_mainserver_credentials_missing' }
        : {
            ok: true,
            context: {
              ...input,
              actingPrincipalType: 'user',
              actingPrincipalId: input.actorAccountId,
              contentAuthorPolicy: 'org_or_personal',
              credentialSource: 'user',
              credentialFingerprint: 'a'.repeat(64),
            },
          }
    );
    state.listSvaMainserverNews.mockResolvedValue({ data: [] });
    const url = 'https://studio.test/api/v1/mainserver/news';
    expect((await dispatchSvaMainserverNewsRequest(new Request(url)))?.status).toBe(200);
    expect(state.listSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({ actingPrincipalType: 'user', activeOrganizationId: 'org' })
    );
    const explicit = new Request(url, {
      headers: { 'x-sva-acting-principal-type': 'organization' },
    });
    expect((await dispatchSvaMainserverNewsRequest(explicit))?.status).toBe(409);
    expect(state.listSvaMainserverNews).toHaveBeenCalledOnce();
  });

  it('passes includeInvisible=true through the studio news list route', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: {
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        organizationId: '11111111-1111-1111-8111-111111111111',
      },
      permissions: [],
    });
    state.listSvaMainserverNews.mockResolvedValue({
      data: [{ id: 'news-visible' }, { id: 'news-draft' }],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });

    const response = await dispatchSvaMainserverNewsRequest(
      new Request('https://studio.test/api/v1/mainserver/news?includeInvisible=true')
    );

    expect(state.listSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        includeInvisible: true,
        visibilityFilter: 'all',
        editorialStatusFilter: 'all',
        page: 1,
        pageSize: 25,
        actingPrincipalType: 'organization',
      })
    );
    await expect(response?.json()).resolves.toEqual({
      data: [{ id: 'news-visible' }, { id: 'news-draft' }],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
  });

  it('returns resource-scoped mutation access with a principal-bound detail read', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: {
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        organizationId: '11111111-1111-1111-8111-111111111111',
      },
      permissions: [],
    });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        headers: {
          'X-SVA-Acting-Principal-Type': 'organization',
          'X-SVA-Mainserver-Contract-Version': '2',
        },
      })
    );

    expect(state.getSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        keycloakSubject: 'subject-1',
        newsId: 'news-1',
        actingPrincipalType: 'organization',
        credentialFingerprint: 'a'.repeat(64),
      })
    );
    expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledTimes(6);
    expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'news.read',
        dataProviderId: 'dp-org-1',
        forceExactScopeAuthorization: true,
      })
    );
    await expect(response?.json()).resolves.toEqual({
      data: {
        id: 'news-1',
        visible: true,
        dataProvider: { id: 'dp-org-1', name: 'Redaktion' },
      },
      meta: {
        access: {
          'news.read': true,
          'news.delete': true,
          'news.pushNotification': true,
          'news.update': true,
          'content.changeStatus': true,
          'content.publish': true,
        },
      },
    });
  });
  it('denies a principal-bound detail when the DataProvider does not grant read access', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.authorizeContentPrimitiveForUser
      .mockResolvedValueOnce({
        ok: true,
        actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
        permissions: [],
      })
      .mockResolvedValueOnce({ ok: false, status: 403, error: 'forbidden', message: 'Forbidden' });
    state.authorizeMainserverDataProviderAccess.mockImplementation(async (input) => ({
      allowed: input.action !== 'news.read',
      authorizationMode: 'exact',
      resolverMode: 'automatic',
      reason: input.action === 'news.read' ? 'data_provider_mismatch' : 'allowed',
    }));

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        headers: { 'X-SVA-Acting-Principal-Type': 'organization' },
      })
    );

    expect(response?.status).toBe(403);
    expect(state.getSvaMainserverNews).toHaveBeenCalledTimes(1);
    await expect(response?.json()).resolves.toMatchObject({ error: 'forbidden' });
  });
  it('normalizes invalid pagination query parameters for news lists', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.listSvaMainserverNews.mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });

    await dispatchSvaMainserverNewsRequest(
      new Request('https://studio.test/api/v1/mainserver/news?page=0&pageSize=999')
    );

    expect(state.listSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        includeInvisible: false,
        visibilityFilter: 'all',
        editorialStatusFilter: 'all',
        page: 1,
        pageSize: 25,
        actingPrincipalType: 'organization',
      })
    );
  });

  it('passes visibility and editorial status filters through the studio news list route', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.listSvaMainserverNews.mockResolvedValue({
      data: [{ id: 'news-draft' }],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });

    await dispatchSvaMainserverNewsRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/news?includeInvisible=true&visibilityFilter=hidden&editorialStatusFilter=draft'
      )
    );

    expect(state.listSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        includeInvisible: true,
        visibilityFilter: 'hidden',
        editorialStatusFilter: 'draft',
        page: 1,
        pageSize: 25,
        actingPrincipalType: 'organization',
      })
    );
  });

  it('confirms an authentication rejection before dispatch without a provider write', async () => {
    state.withAuthenticatedUser.mockResolvedValueOnce(
      Response.json({ error: 'unauthorized' }, { status: 401 })
    );
    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news', { method: 'POST' })
    );
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBe('not_applied');
    expect(state.createSvaMainserverNews).not.toHaveBeenCalled();
    expect(state.beginMainserverMutationJournal).not.toHaveBeenCalled();
  });

  it('keeps an applied content update unknown when a subsequent visibility write returns 4xx', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.validateCsrf.mockReturnValue(null);
    state.updateSvaMainserverNews.mockResolvedValueOnce({ id: 'news-1', title: 'Changed' });
    state.changeSvaMainserverNewsVisibility.mockRejectedValueOnce(
      new SvaMainserverError({
        code: 'graphql_error',
        message: 'Denied after content write',
        statusCode: 403,
      })
    );
    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({ ...updateNewsInput, visible: false }),
      })
    );
    expect(response?.status).toBe(403);
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBe('unknown');
    expect(state.updateSvaMainserverNews).toHaveBeenCalledOnce();
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({ providerOutcome: 'unknown' })
    );
  });

  describe('geplanter News-Push', () => {
    const publishedAt = '2099-01-01T00:00:00+01:00';
    const patch = (fields: Record<string, unknown>) =>
      dispatchSvaMainserverNewsRequest(
        createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
          method: 'PATCH',
          body: JSON.stringify({ ...updateNewsInput, visible: true, publishedAt, ...fields }),
        })
      );
    beforeEach(() => {
      state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
      state.validateCsrf.mockReturnValue(null);
      state.authorizeContentPrimitiveForUser.mockResolvedValue({
        ok: true,
        actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
        permissions: [],
      });
      state.getSvaMainserverNews.mockResolvedValue({
        id: 'news-1',
        publishedAt,
        categories: newsInput.categories,
        visible: true,
        dataProvider: { id: 'dp-org-1' },
      });
      state.updateSvaMainserverNews.mockResolvedValue({ id: 'news-1', publishedAt });
    });
    it.each(['news.read', 'news.update'])(
      'verlangt %s vor dem Anlegen mit Termin',
      async (missing) => {
        state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
        state.authorizeContentPrimitiveForUser.mockImplementation(async ({ action }) =>
          action === missing
            ? { ok: false, status: 403, error: 'forbidden', message: 'Nicht erlaubt' }
            : {
                ok: true,
                actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
                permissions: [],
              }
        );
        const result = await dispatchSvaMainserverNewsRequest(
          createRequest('https://studio.test/api/v1/mainserver/news', {
            method: 'POST',
            headers: { 'Idempotency-Key': 'denied-schedule' },
            body: JSON.stringify({
              ...updateNewsInput,
              visible: true,
              publishedAt,
              pushSchedule: 'publication',
            }),
          })
        );
        expect(result?.status).toBe(403);
        expect(state.createSvaMainserverNews).not.toHaveBeenCalled();
        expect(state.enqueue).not.toHaveBeenCalled();
      }
    );
    it('speichert einen individuellen Termin getrennt von der neuen Nachricht', async () => {
      state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
      state.createSvaMainserverNews.mockResolvedValue({
        id: 'news-1',
        publishedAt,
        categories: newsInput.categories,
        visible: true,
        dataProvider: { id: 'dp-org-1' },
      });
      const pushSchedule = '2099-01-01T01:00:00.000Z';
      const response = await dispatchSvaMainserverNewsRequest(
        createRequest('https://studio.test/api/v1/mainserver/news', {
          method: 'POST',
          headers: { 'Idempotency-Key': 'new-push' },
          body: JSON.stringify({ ...updateNewsInput, visible: true, publishedAt, pushSchedule }),
        })
      );
      expect(response?.status).toBe(201);
      await expect(response?.json()).resolves.toMatchObject({
        data: { pushScheduledAt: pushSchedule },
      });
      expect(state.enqueue).toHaveBeenCalledOnce();
      expect(state.createSvaMainserverNews.mock.calls[0]?.[0].news).not.toHaveProperty(
        'pushSchedule'
      );
    });
    it('veröffentlicht einen Entwurf vor dem Sofortversand', async () => {
      state.getSvaMainserverNews.mockResolvedValue({
        id: 'news-1',
        publishedAt,
        visible: false,
        dataProvider: { id: 'dp-org-1' },
      });
      const response = await patch({ publishedAt: '2025-01-01T00:00:00Z', pushNotification: true });
      expect(response?.status).toBe(200);
      expect(
        state.updateSvaMainserverNews.mock.calls.map(([input]) => input.news.pushNotification)
      ).toEqual([false]);
      expect(state.changeSvaMainserverNewsVisibility.mock.invocationCallOrder[0]).toBeLessThan(
        state.sendSvaMainserverNewsPush.mock.invocationCallOrder[0] ?? 0
      );
    });
    it('reiht die Ankündigung eine Minute später ohne sofortigen Versand ein', async () => {
      const response = await patch({ pushSchedule: 'publication' });
      expect(response?.status).toBe(200);
      expect(state.enqueue).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          runAt: new Date('2098-12-31T23:01:00Z'),
          maxAttempts: 1,
          instanceId: 'de-musterhausen',
        })
      );
      expect(state.updateSvaMainserverNews.mock.calls[0]?.[0].news.pushNotification).not.toBe(true);
      await expect(response?.json()).resolves.toMatchObject({
        data: { pushScheduledAt: '2098-12-31T23:01:00.000Z' },
      });
    });
    it.each([{ visible: false }, { publishedAt: '2099-01-02T00:00:00Z' }])(
      'stoppt bei %o',
      async (change) => {
        state.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({
          rows: [{ id: 'job', status: 'queued', scheduled_at: new Date(), input_payload: {} }],
        });
        const result = await patch(change);
        await expect(result?.json()).resolves.toMatchObject({ data: { pushStopped: true } });
        expect(state.query).toHaveBeenCalledWith(
          expect.stringContaining("status='cancelled'"),
          expect.anything()
        );
        expect(state.enqueue).not.toHaveBeenCalled();
      }
    );
    it('sperrt einen weiteren Auftrag nach Versand', async () => {
      state.getSvaMainserverNews.mockResolvedValue({
        id: 'news-1',
        publishedAt,
        categories: newsInput.categories,
        visible: true,
        dataProvider: { id: 'dp-org-1' },
        pushNotificationsSentAt: publishedAt,
      });
      expect((await patch({ pushSchedule: 'publication' }))?.status).toBe(409);
      expect(state.updateSvaMainserverNews).not.toHaveBeenCalled();
      expect(state.enqueue).not.toHaveBeenCalled();
    });
    const runWorker = async () => {
      const { newsPushAudience } = await import('./news-route-metadata.js');
      const { newsPushRegistration } = await import('./news-push.js');
      return newsPushRegistration.handler({
        job: {
          id: 'job',
          instanceId: 'de-musterhausen',
          actorAccountId: 'account',
          correlationId: 'news-1',
          scheduledAt: '2025-01-01T00:01:00Z',
          inputPayload: {
            keycloakSubject: 'subject-1',
            credentialFingerprint: 'a'.repeat(64),
            actingPrincipalType: 'organization',
            audience: newsPushAudience(newsInput),
            publication: true,
            publishedAt: '2025-01-01T00:00:00Z',
          },
        },
      } as unknown as Parameters<typeof newsPushRegistration.handler>[0]);
    };
    it.each([{ visible: false }, { publishedAt: '2025-01-01T00:02:00Z' }])(
      'verwirft überholte Aufträge %o',
      async (change) => {
        state.getSvaMainserverNews.mockResolvedValue({
          id: 'news-1',
          visible: true,
          publishedAt: '2025-01-01T00:00:00Z',
          ...change,
        });
        await expect(runWorker()).rejects.toThrow('news_push_publication_changed');
        expect(state.updateSvaMainserverNews).not.toHaveBeenCalled();
      }
    );
    it('sendet den aktuellen Inhalt einmal und erkennt den Versand beim Wiederanlauf', async () => {
      const item = {
        ...newsInput,
        id: 'news-1',
        visible: true,
        publishedAt: '2025-01-01T00:00:00Z',
        dataProvider: { id: 'dp-org-1' },
      };
      const sent = { ...item, pushNotificationsSentAt: '2025-01-01T00:01:01Z' };
      state.getSvaMainserverNews.mockResolvedValueOnce(item).mockResolvedValue(sent);
      await runWorker();
      await runWorker();
      expect(state.updateSvaMainserverNews).not.toHaveBeenCalled();
      expect(state.sendSvaMainserverNewsPush).toHaveBeenCalledOnce();
      expect(state.sendSvaMainserverNewsPush).toHaveBeenCalledWith(
        expect.objectContaining({ newsId: 'news-1', news: item })
      );
    });
    it('sendet bei entfallener Zielgruppe auch außerhalb des Editors nicht', async () => {
      state.getSvaMainserverNews.mockResolvedValue({
        ...newsInput,
        id: 'news-1',
        visible: true,
        publishedAt: '2025-01-01T00:00:00Z',
        payload: { wasteLocationKeys: [{ street: 'A', city: 'B', zip: '12345' }] },
      });
      await expect(runWorker()).rejects.toThrow('news_push_audience_changed');
      expect(state.sendSvaMainserverNewsPush).not.toHaveBeenCalled();
    });
    it('stoppt vor dem Schreiben, wenn die letzte Straße entfernt wird', async () => {
      state.getSvaMainserverNews.mockResolvedValue({
        ...newsInput,
        id: 'news-1',
        publishedAt,
        visible: true,
        dataProvider: { id: 'dp-org-1' },
        payload: { wasteLocationKeys: [{ street: 'A', city: 'B', zip: '12345' }] },
      });
      state.query
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 'job', status: 'queued' }] });
      const result = await patch({ payload: { wasteLocationKeys: [] } });
      await expect(result?.json()).resolves.toMatchObject({ data: { pushStopped: true } });
      expect(state.query.mock.invocationCallOrder[2]).toBeLessThan(
        state.updateSvaMainserverNews.mock.invocationCallOrder[0]!
      );
    });
    it('verweigert den Versand nach paralleler Änderung der Sichtbarkeit', async () => {
      state.getSvaMainserverNews.mockResolvedValueOnce({
        id: 'news-1',
        publishedAt,
        visible: false,
        dataProvider: { id: 'dp-org-1' },
      });
      expect((await patch({ pushSchedule: 'publication' }))?.status).toBe(409);
      expect(state.updateSvaMainserverNews).not.toHaveBeenCalled();
    });
  });
  it('creates news and applies draft visibility in the same route flow', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.resolveActorInfo.mockResolvedValue({
      actor: {
        instanceId: 'de-musterhausen',
        actorAccountId: '00000000-0000-4000-8000-000000000001',
      },
    });
    state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
    state.completeIdempotency.mockResolvedValue(undefined);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.createSvaMainserverNews.mockResolvedValue({ id: 'news-1' });

    const ok = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'idem-1' },
        body: JSON.stringify({ ...newsInput, payload: { injected: true }, visible: true }),
      })
    );
    await expect(ok?.json()).resolves.toEqual({ data: { id: 'news-1', visible: true } });
    expect(ok?.status).toBe(201);
    expect(state.reserveIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({
        actorAccountId: '00000000-0000-4000-8000-000000000001',
        endpoint: 'POST:/api/v1/mainserver/news',
        idempotencyKey: 'idem-1',
      })
    );
    expect(state.completeIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({ responseStatus: 201 })
    );
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        contentId: 'news-1',
        observedDataProviderId: 'dp-org-1',
      })
    );
    expect(state.emitAuthAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'plugin_action_authorized',
        pluginAction: expect.objectContaining({
          actionId: 'news.create',
          actionNamespace: 'news',
          actionOwner: 'sva-mainserver',
          resourceType: 'news',
          resourceId: 'news-1',
          result: 'success',
        }),
      })
    );
    const createCall = state.createSvaMainserverNews.mock.calls[0]?.[0] as
      { news?: Record<string, unknown> } | undefined;
    expect(createCall?.news).toEqual(
      expect.objectContaining({ contentBlocks: newsInput.contentBlocks, pushNotification: true })
    );
    expect(createCall?.news?.externalId).toBe(newsInput.externalId);
    expect(createCall?.news).not.toHaveProperty('author');
    expect(createCall?.news).not.toHaveProperty('payload');
    expect(state.changeSvaMainserverNewsVisibility).not.toHaveBeenCalled();

    const draftBody = JSON.stringify({
      ...newsInput,
      externalId: undefined,
      visible: false,
      pushNotification: false,
    });
    for (const id of ['news-2', 'news-3']) {
      state.createSvaMainserverNews.mockResolvedValueOnce({ id });
      const draft = await dispatchSvaMainserverNewsRequest(
        createRequest('https://studio.test/api/v1/mainserver/news', {
          method: 'POST',
          headers: { 'Idempotency-Key': `idem-draft-${id}` },
          body: draftBody,
        })
      );
      await expect(draft?.json()).resolves.toEqual({ data: { id, visible: false } });
      expect(state.changeSvaMainserverNewsVisibility).toHaveBeenCalledWith(
        expect.objectContaining({ newsId: id, visible: false })
      );
    }
    const draftIds = state.createSvaMainserverNews.mock.calls
      .slice(1)
      .map(([input]) => (input as { news: { externalId?: string } }).news.externalId);
    expect(draftIds).toEqual([
      expect.stringMatching(/^studio-news:[a-f0-9-]{36}$/),
      expect.stringMatching(/^studio-news:[a-f0-9-]{36}$/),
    ]);
    expect(draftIds[0]).not.toBe(draftIds[1]);

    const rejected = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'idem-2' },
        body: JSON.stringify({ ...newsInput, publishedAt: '' }),
      })
    );
    expect(rejected?.status).toBe(400);
    expect(state.createSvaMainserverNews).toHaveBeenCalledTimes(3);
  });

  it('rejects push on create before calling the Mainserver when the dedicated permission is missing', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
    state.authorizeContentPrimitiveForUser
      .mockResolvedValueOnce({
        ok: true,
        actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
        permissions: [],
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        error: 'forbidden',
        message: 'Keine Berechtigung für Push-Benachrichtigungen.',
        permissionDenial: {
          required_permissions: ['news.pushNotification'],
          requirement_mode: 'allOf',
          denial_reason: 'permission_missing',
        },
      });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'idem-push-denied' },
        body: JSON.stringify({ ...newsInput, visible: true }),
      })
    );

    expect(response?.status).toBe(403);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'forbidden',
      details: { required_permissions: ['news.pushNotification'] },
    });
    expect(state.createSvaMainserverNews).not.toHaveBeenCalled();
  });

  it.each([
    ['missing visibility', { visible: undefined }],
    ['draft', { visible: false }],
    ['scheduled', { visible: true, publishedAt: '2099-04-14T09:30:00.000Z' }],
  ])(
    'rejects Push delivery for %s news before calling the Mainserver',
    async (_state, overrides) => {
      state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
      state.validateCsrf.mockReturnValue(null);
      state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
      state.authorizeContentPrimitiveForUser.mockResolvedValue({
        ok: true,
        actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
        permissions: [],
      });

      const response = await dispatchSvaMainserverNewsRequest(
        createRequest('https://studio.test/api/v1/mainserver/news', {
          method: 'POST',
          headers: { 'Idempotency-Key': `idem-push-${_state}` },
          body: JSON.stringify({ ...newsInput, ...overrides, pushNotification: true }),
        })
      );

      expect(response?.status).toBe(400);
      await expect(response?.json()).resolves.toMatchObject({ error: 'invalid_request' });
      expect(state.createSvaMainserverNews).not.toHaveBeenCalled();
    }
  );

  it('rejects waste targets on create without waste-management read permission', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser
      .mockResolvedValueOnce({
        ok: true,
        actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
        permissions: [],
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        error: 'forbidden',
        message: 'Keine Berechtigung für Waste-Ziele.',
      });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'idem-waste-denied' },
        body: JSON.stringify({
          ...newsInput,
          visible: true,
          payload: {
            wasteLocationKeys: [{ street: 'Hauptstraße 2', zip: '12345', city: 'Musterstadt' }],
          },
        }),
      })
    );

    expect(response?.status).toBe(403);
    expect(state.authorizeContentPrimitiveForUser).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ action: 'waste-management.read' })
    );
    expect(state.reserveIdempotency).not.toHaveBeenCalled();
    expect(state.createSvaMainserverNews).not.toHaveBeenCalled();
  });

  it('requires the news update permission before updating news', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.updateSvaMainserverNews.mockResolvedValue({ id: 'news-1' });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify(updateNewsInput),
      })
    );

    expect(state.authorizeContentPrimitiveForUser).toHaveBeenCalledTimes(1);
    expect(state.authorizeContentPrimitiveForUser).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'news.update' })
    );
    await expect(response?.json()).resolves.toEqual({ data: { id: 'news-1' } });
    expect(state.emitAuthAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'plugin_action_authorized',
        pluginAction: expect.objectContaining({
          actionId: 'news.update',
          resourceId: 'news-1',
          result: 'success',
        }),
      })
    );
  });

  it('updates news and applies visibility changes without a second route authorization', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.updateSvaMainserverNews.mockResolvedValue({ id: 'news-1' });
    state.getSvaMainserverNews.mockResolvedValue({
      id: 'news-1',
      author: 'Persistierter Autor',
      externalId: 'studio-news:existing',
      dataProvider: { id: 'dp-org-1', name: 'Redaktion' },
    });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({ ...updateNewsInput, externalId: undefined, visible: false }),
      })
    );

    await expect(response?.json()).resolves.toEqual({ data: { id: 'news-1', visible: false } });
    expect(state.changeSvaMainserverNewsVisibility).toHaveBeenCalledWith(
      expect.objectContaining({ newsId: 'news-1', visible: false })
    );
    expect(state.updateSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        news: expect.objectContaining({
          author: 'Persistierter Autor',
          externalId: 'studio-news:existing',
        }),
      })
    );
    expect(state.authorizeContentPrimitiveForUser).toHaveBeenCalledTimes(1);
  });

  it('merges news payload updates without losing unrelated existing properties', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.updateSvaMainserverNews.mockResolvedValue({ id: 'news-1' });
    state.getSvaMainserverNews.mockResolvedValue({
      id: 'news-1',
      visible: true,
      payload: {
        retained: 'existing',
        wasteLocationKeys: [{ street: 'Altweg 1', zip: '12345', city: 'Musterstadt' }],
      },
    });

    await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({
          ...updateNewsInput,
          payload: {
            wasteLocationKeys: [
              { street: ' Hauptstraße 2 ', zip: ' 12345 ', city: ' Musterstadt ' },
              { street: 'Hauptstraße 2', zip: '12345', city: 'Musterstadt' },
            ],
          },
        }),
      })
    );

    expect(state.updateSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        news: expect.objectContaining({
          payload: {
            retained: 'existing',
            wasteLocationKeys: [{ street: 'Hauptstraße 2', zip: '12345', city: 'Musterstadt' }],
          },
        }),
      })
    );
  });

  it('rejects waste target updates without waste-management read permission', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser
      .mockResolvedValueOnce({
        ok: true,
        actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
        permissions: [],
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        error: 'forbidden',
        message: 'Keine Berechtigung für Waste-Ziele.',
      });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({
          ...updateNewsInput,
          payload: {
            wasteLocationKeys: [{ street: 'Hauptstraße 2', zip: '12345', city: 'Musterstadt' }],
          },
        }),
      })
    );

    expect(response?.status).toBe(403);
    expect(state.authorizeContentPrimitiveForUser).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ action: 'waste-management.read' })
    );
    expect(state.getSvaMainserverNews).not.toHaveBeenCalled();
    expect(state.updateSvaMainserverNews).not.toHaveBeenCalled();
  });

  it('preserves stored waste targets after push delivery when an API client submits changes', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.updateSvaMainserverNews.mockResolvedValue({ id: 'news-1' });
    state.getSvaMainserverNews.mockResolvedValue({
      id: 'news-1',
      visible: true,
      pushNotificationsSentAt: '2026-08-12T10:00:00.000Z',
      payload: {
        retained: 'existing',
        wasteLocationKeys: [{ street: 'Altweg 1', zip: '12345', city: 'Musterstadt' }],
      },
    });

    await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({
          ...updateNewsInput,
          payload: {
            wasteLocationKeys: [{ street: 'Hauptstraße 2', zip: '12345', city: 'Musterstadt' }],
          },
        }),
      })
    );

    expect(state.updateSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        news: expect.objectContaining({
          payload: {
            retained: 'existing',
            wasteLocationKeys: [{ street: 'Altweg 1', zip: '12345', city: 'Musterstadt' }],
          },
        }),
      })
    );
  });

  it('removes only waste location targets when an explicit empty target list is submitted', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.updateSvaMainserverNews.mockResolvedValue({ id: 'news-1' });
    state.getSvaMainserverNews.mockResolvedValue({
      id: 'news-1',
      visible: true,
      payload: {
        retained: 'existing',
        wasteLocationKeys: [{ street: 'Altweg 1', zip: '12345', city: 'Musterstadt' }],
      },
    });

    await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({
          ...updateNewsInput,
          payload: { wasteLocationKeys: [] },
        }),
      })
    );

    expect(state.updateSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        news: expect.objectContaining({ payload: { retained: 'existing' } }),
      })
    );
  });

  it('ignores unrelated submitted payload keys and preserves stored metadata', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.updateSvaMainserverNews.mockResolvedValue({ id: 'news-1' });
    state.getSvaMainserverNews.mockResolvedValue({
      id: 'news-1',
      visible: true,
      payload: {
        retained: 'existing',
        wasteLocationKeys: [{ street: 'Altweg 1', zip: '12345', city: 'Musterstadt' }],
      },
    });

    await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({
          ...updateNewsInput,
          payload: { retained: 'submitted', injected: true },
        }),
      })
    );

    expect(state.updateSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        news: expect.objectContaining({
          payload: {
            retained: 'existing',
            wasteLocationKeys: [{ street: 'Altweg 1', zip: '12345', city: 'Musterstadt' }],
          },
        }),
      })
    );
  });

  it('preserves the complete existing payload when an update omits payload', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.updateSvaMainserverNews.mockResolvedValue({ id: 'news-1' });
    state.getSvaMainserverNews.mockResolvedValue({
      id: 'news-1',
      visible: true,
      payload: {
        retained: 'existing',
        wasteLocationKeys: [{ street: 'Altweg 1', zip: '12345', city: 'Musterstadt' }],
      },
    });

    await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify(updateNewsInput),
      })
    );

    expect(state.updateSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        news: expect.objectContaining({
          payload: {
            retained: 'existing',
            wasteLocationKeys: [{ street: 'Altweg 1', zip: '12345', city: 'Musterstadt' }],
          },
        }),
      })
    );
  });

  it('logs workflow-mapped update failures with request context', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.updateSvaMainserverNews.mockRejectedValue(
      new SvaMainserverError({
        code: 'graphql_error',
        message: 'GraphQL fehlgeschlagen.',
        statusCode: 502,
      })
    );

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify(updateNewsInput),
      })
    );

    expect(response?.status).toBe(502);
    await expect(response?.json()).resolves.toEqual({
      error: 'graphql_error',
      message: 'GraphQL fehlgeschlagen.',
    });
    expect(state.loggerError).toHaveBeenCalledWith(
      'Mainserver News route failed',
      expect.objectContaining({
        operation: 'mainserver_news_update',
        request_id: 'req-news',
        trace_id: 'trace-news',
        content_id: 'news-1',
        method: 'PATCH',
        error_code: 'graphql_error',
      })
    );
  });

  it('normalizes nested optional news input before updating', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.updateSvaMainserverNews.mockResolvedValue({ id: 'news-1' });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({
          title: ' Verschachtelte News ',
          publishedAt: '2026-04-14T09:30:00.000Z',
          charactersToBeShown: '120',
          showPublishDate: false,
          sourceUrl: null,
          categories: [
            {
              name: ' Verwaltung ',
              payload: { color: 'blue' },
              children: [{ name: ' Rathaus ' }],
            },
          ],
          address: {
            id: '42',
            addition: ' Eingang B ',
            street: ' Markt 1 ',
            zip: ' 12345 ',
            city: ' Musterhausen ',
            kind: ' venue ',
            geoLocation: { latitude: '52.1', longitude: '13.1' },
          },
          contentBlocks: [
            {
              title: ' Block ',
              intro: ' Intro ',
              body: ' Inhalt ',
              mediaContents: [
                {
                  captionText: ' Bild ',
                  copyright: ' Redaktion ',
                  contentType: ' image ',
                  height: '720',
                  width: '1280',
                  sourceUrl: {
                    url: 'http://example.invalid/image.jpg',
                    description: ' Titelbild ',
                  },
                },
              ],
            },
          ],
        }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        news: expect.objectContaining({
          title: 'Verschachtelte News',
          charactersToBeShown: 120,
          showPublishDate: false,
          categories: [
            { name: 'Verwaltung', payload: { color: 'blue' }, children: [{ name: 'Rathaus' }] },
          ],
          address: expect.objectContaining({
            id: 42,
            addition: 'Eingang B',
            street: 'Markt 1',
            zip: '12345',
            city: 'Musterhausen',
            kind: 'venue',
            geoLocation: { latitude: 52.1, longitude: 13.1 },
          }),
          contentBlocks: [
            expect.objectContaining({
              title: 'Block',
              intro: 'Intro',
              body: 'Inhalt',
              mediaContents: [
                {
                  captionText: 'Bild',
                  copyright: 'Redaktion',
                  contentType: 'image',
                  height: 720,
                  width: 1280,
                  sourceUrl: {
                    url: 'http://example.invalid/image.jpg',
                    description: 'Titelbild',
                  },
                },
              ],
            }),
          ],
        }),
      })
    );
  });

  it.each([
    ['without content blocks', undefined],
    ['with null content blocks', null],
    ['with an empty content block list', []],
    [
      'with a content block without visible body text',
      [{ title: 'Nur Struktur', body: '<p><br /></p>' }],
    ],
  ])('accepts news %s', async (_description, contentBlocks) => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.updateSvaMainserverNews.mockResolvedValue({ id: 'news-1' });

    const body = {
      title: 'Nachricht ohne Inhalt',
      publishedAt: '2026-04-14T09:30:00.000Z',
      ...(contentBlocks !== undefined ? { contentBlocks } : {}),
    };
    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify(body),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverNews).toHaveBeenCalledTimes(1);
    const updateInput = state.updateSvaMainserverNews.mock.calls[0]?.[0] as {
      news: Record<string, unknown>;
    };
    if (contentBlocks === undefined || contentBlocks === null) {
      expect(updateInput.news).not.toHaveProperty('contentBlocks');
    } else {
      expect(updateInput.news.contentBlocks).toEqual(contentBlocks);
    }
  });

  it('sanitizes news rich-text blocks before forwarding them', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.updateSvaMainserverNews.mockResolvedValue({ id: 'news-1' });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({
          ...updateNewsInput,
          contentBlocks: [
            {
              intro: '<p onclick="alert(1)">Intro</p><script>alert(1)</script>',
              body: '<p onclick="alert(1)">Text</p><script>alert(1)</script><a href="javascript:alert(1)">Link</a>',
            },
          ],
        }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        news: expect.objectContaining({
          contentBlocks: [{ intro: '<p>Intro</p>', body: '<p>Text</p><a>Link</a>' }],
        }),
      })
    );
  });

  it('rejects invalid full-model shapes before GraphQL', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });

    const invalidBodies: readonly unknown[] = [
      [],
      { ...updateNewsInput, publicationDate: 'invalid-date' },
      { ...updateNewsInput, charactersToBeShown: 'not-a-number' },
      { ...updateNewsInput, charactersToBeShown: 1.5 },
      { ...updateNewsInput, sourceUrl: 'https://example.invalid/news' },
      { ...updateNewsInput, sourceUrl: { url: 'http://example.invalid/news' } },
      { ...updateNewsInput, categories: 'Allgemein' },
      { ...updateNewsInput, categories: [null] },
      { ...updateNewsInput, categories: [{ name: '' }] },
      { ...updateNewsInput, categories: [{ name: 'Allgemein', children: 'Rathaus' }] },
      { ...updateNewsInput, address: 'Markt 1' },
      { ...updateNewsInput, address: { geoLocation: '52,13' } },
      { ...updateNewsInput, address: { geoLocation: { latitude: 100, longitude: 13 } } },
      { ...updateNewsInput, contentBlocks: 'Body' },
      { ...updateNewsInput, contentBlocks: [null] },
      { ...updateNewsInput, contentBlocks: [{ title: 123 }] },
      { ...updateNewsInput, contentBlocks: [{ intro: false }] },
      { ...updateNewsInput, contentBlocks: [{ body: { html: '<p>Text</p>' } }] },
      { ...updateNewsInput, contentBlocks: [{ body: 'x'.repeat(50_001) }] },
      { ...updateNewsInput, contentBlocks: [{ mediaContents: 'Bild' }] },
      { ...updateNewsInput, contentBlocks: [{ mediaContents: [null] }] },
      {
        ...updateNewsInput,
        contentBlocks: [
          { mediaContents: [{ sourceUrl: { url: 'ftp://example.invalid/image.jpg' } }] },
        ],
      },
    ];

    for (const body of invalidBodies) {
      const response = await dispatchSvaMainserverNewsRequest(
        createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
          method: 'PATCH',
          body: JSON.stringify(body),
        })
      );

      expect(response?.status).toBe(400);
      await expect(response?.json()).resolves.toEqual(
        expect.objectContaining({ error: 'invalid_request' })
      );
    }

    expect(state.updateSvaMainserverNews).not.toHaveBeenCalled();
  });

  it('rejects invalid payload, invalid visibility and read-only fields before GraphQL', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });

    const invalidPayload = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({ ...updateNewsInput, payload: 'Alt' }),
      })
    );
    expect(invalidPayload?.status).toBe(400);

    for (const wasteLocationKeys of [
      'Hauptstraße 1',
      [null],
      [{ street: '', zip: '12345', city: 'Musterstadt' }],
      [{ street: 'Hauptstraße 1', zip: 12345, city: 'Musterstadt' }],
      [{ street: 'Hauptstraße 1', zip: '12345', city: 'Musterstadt', unexpected: true }],
    ]) {
      const response = await dispatchSvaMainserverNewsRequest(
        createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
          method: 'PATCH',
          body: JSON.stringify({ ...updateNewsInput, payload: { wasteLocationKeys } }),
        })
      );
      expect(response?.status).toBe(400);
      await expect(response?.json()).resolves.toEqual(
        expect.objectContaining({ error: 'invalid_request' })
      );
    }

    const readOnly = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({ ...updateNewsInput, likeCount: 1 }),
      })
    );
    expect(readOnly?.status).toBe(400);

    const invalidVisibility = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({ ...updateNewsInput, visible: 'nope' }),
      })
    );
    expect(invalidVisibility?.status).toBe(400);

    state.updateSvaMainserverNews.mockResolvedValue({ id: 'news-1' });

    const pushOnUpdate = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({ ...newsInput, visible: true }),
      })
    );
    expect(pushOnUpdate?.status).toBe(200);
    expect(state.updateSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        newsId: 'news-1',
        news: expect.objectContaining({
          title: newsInput.title,
          contentBlocks: newsInput.contentBlocks,
          pushNotification: true,
        }),
      })
    );
    expect(state.updateSvaMainserverNews.mock.calls[0]?.[0]?.news).not.toHaveProperty('author');
  });

  it('checks scoped push on the resource even when updating the content is allowed', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.getSvaMainserverNews.mockResolvedValue({
      id: 'news-1',
      visible: true,
      dataProvider: { id: 'foreign-provider' },
    });
    state.authorizeMainserverDataProviderAccess.mockImplementation(async (input) => ({
      allowed: input.action !== 'news.pushNotification',
      authorizationMode: 'exact',
      reason: 'data_provider_mismatch',
    }));
    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({ ...newsInput, visible: true }),
      })
    );
    expect(response?.status).toBe(403);
    expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'news.pushNotification',
        forceExactScopeAuthorization: true,
        dataProviderId: 'foreign-provider',
      })
    );
    expect(state.updateSvaMainserverNews).not.toHaveBeenCalled();
  });

  it('rejects push on update before reading or writing Mainserver data when permission is missing', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser
      .mockResolvedValueOnce({
        ok: true,
        actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
        permissions: [],
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        error: 'forbidden',
        message: 'Keine Berechtigung für Push-Benachrichtigungen.',
        permissionDenial: {
          required_permissions: ['news.pushNotification'],
          requirement_mode: 'allOf',
          denial_reason: 'permission_missing',
        },
      });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', {
        method: 'PATCH',
        body: JSON.stringify({ ...newsInput, visible: true }),
      })
    );

    expect(response?.status).toBe(403);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'forbidden',
      details: { required_permissions: ['news.pushNotification'] },
    });
    expect(state.getSvaMainserverNews).not.toHaveBeenCalled();
    expect(state.updateSvaMainserverNews).not.toHaveBeenCalled();
  });

  it.each([
    ['PATCH', 'news-1', 'news.update'],
    ['PATCH', 'news-1/visibility', 'news.update'],
    ['DELETE', 'news-1', 'news.delete'],
  ] as const)('enforces exact organization scope for %s %s', async (method, path, action) => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.getSvaMainserverNews.mockResolvedValue({
      id: 'news-1',
      dataProvider: { id: 'foreign-provider' },
    });
    state.authorizeMainserverDataProviderAccess.mockImplementation(async (input) => ({
      allowed: input.action.endsWith('.read') || input.forceExactScopeAuthorization !== true,
      authorizationMode: 'exact',
      reason: 'data_provider_mismatch',
    }));
    const response = await dispatchSvaMainserverNewsRequest(
      createRequest(`https://studio.test/api/v1/mainserver/news/${path}`, {
        method,
        ...(method === 'PATCH'
          ? {
              body: JSON.stringify(
                path.endsWith('visibility') ? { visible: true } : updateNewsInput
              ),
            }
          : {}),
      })
    );
    expect(response?.status).toBe(403);
    expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        action,
        forceExactScopeAuthorization: true,
        dataProviderId: 'foreign-provider',
      })
    );
    expect(state.updateSvaMainserverNews).not.toHaveBeenCalled();
    expect(state.deleteSvaMainserverNews).not.toHaveBeenCalled();
    expect(state.changeSvaMainserverNewsVisibility).not.toHaveBeenCalled();
  });

  it('deletes news via mainserver hard delete', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.deleteSvaMainserverNews.mockResolvedValue({ id: 'news-1' });
    state.finalizeMainserverMutationJournal.mockResolvedValue({
      id: 'journal-delete-1',
      operationExternalId: 'req-news',
      actionId: 'news.delete',
      contentType: 'news.article',
      contentId: 'news-1',
      observedDataProviderId: 'dp-org-1',
      authorizationMode: 'exact',
      resolverMode: 'shadow',
      candidateAuthorizationMode: 'exact',
      candidateAllowed: true,
      shadowDifference: true,
      providerOutcome: 'succeeded',
      reconciliationStatus: 'complete',
      attemptCount: 1,
      completedSteps: ['authorized', 'provider_write', 'tombstone'],
    });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', { method: 'DELETE' })
    );

    expect(state.authorizeContentPrimitiveForUser).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'news.delete' })
    );
    expect(state.deleteSvaMainserverNews).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        actingPrincipalType: 'organization',
        credentialFingerprint: 'a'.repeat(64),
        newsId: 'news-1',
      })
    );
    expect(state.beginMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        actionId: 'news.delete',
        contentType: 'news.article',
        contentId: 'news-1',
        preimage: expect.objectContaining({ id: 'news-1' }),
      })
    );
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        providerOutcome: 'succeeded',
        reconciliationStatus: 'complete',
        completedSteps: expect.arrayContaining(['provider_write', 'tombstone']),
        contentId: 'news-1',
      })
    );
    await expect(response?.json()).resolves.toEqual({ data: { id: 'news-1' } });
    expect(state.emitAuthAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'plugin_action_authorized',
        pluginAction: expect.objectContaining({
          actionId: 'news.delete',
          resourceId: 'news-1',
          result: 'success',
          reasonCode: 'mainserver_provider_succeeded',
          mainserverMutation: expect.objectContaining({
            dataProviderId: 'dp-org-1',
            resolverMode: 'shadow',
            candidateAuthorizationMode: 'exact',
            candidateAllowed: true,
            shadowDifference: true,
            operationExternalId: expect.any(String),
            providerOutcome: 'succeeded',
            reconciliationStatus: 'complete',
          }),
        }),
      })
    );
  });

  it('handles PATCH /api/v1/mainserver/news/:id/visibility', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.changeSvaMainserverNewsVisibility.mockResolvedValue(undefined);
    state.getSvaMainserverNews.mockResolvedValue({
      id: 'news-1',
      visible: false,
      dataProvider: { id: 'dp-org-1', name: 'Redaktion' },
    });

    const request = createRequest('https://studio.test/api/v1/mainserver/news/news-1/visibility', {
      method: 'PATCH',
      body: JSON.stringify({ visible: true }),
      headers: { 'content-type': 'application/json' },
    });

    await dispatchSvaMainserverNewsRequest(request);

    expect(readMainserverMutationFollowUpContext(request)).toEqual({
      instanceId: 'de-musterhausen',
      keycloakSubject: 'subject-1',
      actorAccountId: '00000000-0000-4000-8000-000000000001',
      actorDisplayName: 'Editor',
      activeOrganizationId: '11111111-1111-1111-8111-111111111111',
      actingPrincipalType: 'organization',
      credentialSource: 'organization',
      credentialFingerprint: 'a'.repeat(64),
      operationExternalId: expect.any(String),
    });

    expect(state.changeSvaMainserverNewsVisibility).toHaveBeenCalledWith(
      expect.objectContaining({ newsId: 'news-1', visible: true })
    );
    expect(state.authorizeMainserverDataProviderAccess).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ action: 'news.read', dataProviderId: 'dp-org-1' })
    );
    expect(state.authorizeMainserverDataProviderAccess).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ action: 'news.update', dataProviderId: 'dp-org-1' })
    );
    expect(state.authorizeMainserverDataProviderAccess).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ action: 'content.publish', dataProviderId: 'dp-org-1' })
    );
    expect(state.beginMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({ actionId: 'content.publish' })
    );
    expect(state.emitAuthAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'plugin_action_authorized',
        outcome: 'success',
        pluginAction: expect.objectContaining({
          actionId: 'content.publish',
          resourceId: 'news-1',
          mainserverMutation: expect.objectContaining({
            actingPrincipalType: 'organization',
            credentialSource: 'organization',
            credentialFingerprint: 'a'.repeat(64),
            dataProviderId: 'dp-org-1',
            authorizationMode: 'exact',
          }),
        }),
      })
    );
    expect(state.emitAuthAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'plugin_action_authorized',
        pluginAction: expect.objectContaining({
          actionId: 'news.visibility.update',
          resourceId: 'news-1',
          result: 'success',
        }),
      })
    );
  });

  it('rejects publication when the separate publish permission is missing', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.getSvaMainserverNews.mockResolvedValue({
      id: 'news-1',
      visible: false,
      dataProvider: { id: 'dp-org-1', name: 'Redaktion' },
    });
    state.authorizeMainserverDataProviderAccess
      .mockResolvedValueOnce({ allowed: true, authorizationMode: 'exact', reason: 'allowed' })
      .mockResolvedValueOnce({
        allowed: false,
        authorizationMode: 'exact',
        reason: 'forbidden',
      });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1/visibility', {
        method: 'PATCH',
        body: JSON.stringify({ visible: true }),
        headers: { 'content-type': 'application/json' },
      })
    );

    expect(response?.status).toBe(403);
    expect(state.changeSvaMainserverNewsVisibility).not.toHaveBeenCalled();
    expect(state.beginMainserverMutationJournal).not.toHaveBeenCalled();
  });

  it.each([
    [true, 'content.publish'],
    [false, 'content.changeStatus'],
  ] as const)(
    'sets visibility to %s for personal content under org_only using %s',
    async (visible, action) => {
      state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
      state.validateCsrf.mockReturnValue(null);
      state.authorizeContentPrimitiveForUser.mockResolvedValue({
        ok: true,
        actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      });
      state.resolveMutationPrincipalContext.mockImplementationOnce(async (input) => ({
        ok: true,
        context: {
          ...input,
          actingPrincipalId: input.actorAccountId,
          credentialSource: 'user',
          credentialFingerprint: 'b'.repeat(64),
          contentAuthorPolicy: 'org_only',
        },
      }));
      state.loadCurrentMainserverDataProviderBinding.mockResolvedValue({
        status: 'verified',
        dataProviderId: 'personal-provider',
      });
      state.getSvaMainserverNews.mockResolvedValue({
        id: 'news-1',
        visible: !visible,
        dataProvider: { id: 'personal-provider' },
      });

      const response = await dispatchSvaMainserverNewsRequest(
        createRequest('https://studio.test/api/v1/mainserver/news/news-1/visibility', {
          method: 'PATCH',
          body: JSON.stringify({ visible }),
          headers: {
            'Content-Type': 'application/json',
            'X-SVA-Acting-Principal-Type': 'user',
          },
        })
      );

      expect(response?.status).toBe(200);
      expect(state.resolveMutationPrincipalContext).toHaveBeenCalledWith(
        expect.objectContaining({ actingPrincipalType: 'user', existingContent: true })
      );
      expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          actingPrincipalType: 'user',
          contentAuthorPolicy: 'org_only',
          action,
          dataProviderId: 'personal-provider',
        })
      );
      expect(state.changeSvaMainserverNewsVisibility).toHaveBeenCalledWith(
        expect.objectContaining({
          actingPrincipalType: 'user',
          credentialFingerprint: 'b'.repeat(64),
          existingContent: true,
          visible,
        })
      );
    }
  );

  it('returns a retryable response when provider binding authorization is unavailable', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.authorizeMainserverDataProviderAccess.mockResolvedValue({
      allowed: false,
      authorizationMode: 'exact',
      reason: 'database_unavailable',
      resolverMode: 'automatic',
    });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1/visibility', {
        method: 'PATCH',
        body: JSON.stringify({ visible: true }),
        headers: { 'content-type': 'application/json' },
      })
    );

    expect(response?.status).toBe(503);
    await expect(response?.json()).resolves.toEqual({
      error: 'database_unavailable',
      message: 'Die DataProvider-Bindung konnte nicht geprüft werden.',
    });
    expect(state.changeSvaMainserverNewsVisibility).not.toHaveBeenCalled();
    expect(state.beginMainserverMutationJournal).not.toHaveBeenCalled();
  });

  it('rejects mutating requests without CSRF and idempotency safeguards', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf
      .mockReturnValueOnce(new Response('csrf', { status: 403 }))
      .mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });

    const csrf = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news/news-1', { method: 'DELETE' })
    );
    expect(csrf?.status).toBe(403);
    await expect(csrf?.json()).resolves.toEqual({
      error: 'csrf_validation_failed',
      message: 'Sicherheitsprüfung fehlgeschlagen.',
    });

    const missingIdempotency = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news', {
        method: 'POST',
        body: JSON.stringify({ ...newsInput, visible: true }),
      })
    );
    expect(missingIdempotency?.status).toBe(400);
    await expect(missingIdempotency?.json()).resolves.toEqual({
      error: 'idempotency_key_required',
      message: 'Header Idempotency-Key ist erforderlich.',
    });
  });

  it('replays and rejects idempotent news create requests before GraphQL', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.resolveActorInfo.mockResolvedValue({
      actor: {
        instanceId: 'de-musterhausen',
        actorAccountId: '00000000-0000-4000-8000-000000000001',
      },
    });
    state.reserveIdempotency
      .mockResolvedValueOnce({
        status: 'replay',
        responseStatus: 201,
        responseBody: { data: { id: 'news-replay' } },
      })
      .mockResolvedValueOnce({
        status: 'conflict',
        message: 'Idempotency-Key wurde bereits verwendet.',
      });

    const replay = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'idem-replay' },
        body: JSON.stringify({ ...newsInput, visible: true }),
      })
    );
    expect(replay?.status).toBe(201);
    await expect(replay?.json()).resolves.toEqual({ data: { id: 'news-replay' } });

    const conflict = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'idem-conflict' },
        body: JSON.stringify({ ...newsInput, visible: true }),
      })
    );
    expect(conflict?.status).toBe(409);
    expect(conflict?.headers.get('X-SVA-Mutation-Outcome')).toBe('unknown');
    await expect(conflict?.json()).resolves.toEqual({
      error: 'idempotency_key_reuse',
      message: 'Idempotency-Key wurde bereits verwendet.',
    });
    expect(state.createSvaMainserverNews).not.toHaveBeenCalled();
  });

  it('completes failed create requests for idempotent replay', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.resolveActorInfo.mockResolvedValue({
      actor: {
        instanceId: 'de-musterhausen',
        actorAccountId: '00000000-0000-4000-8000-000000000001',
      },
    });
    state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
    state.completeIdempotency.mockResolvedValue(undefined);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.createSvaMainserverNews.mockRejectedValue(
      new SvaMainserverError({
        code: 'graphql_error',
        message: 'GraphQL fehlgeschlagen.',
        statusCode: 502,
      })
    );
    state.finalizeMainserverMutationJournal.mockResolvedValue({
      id: 'journal-create-failed',
      operationExternalId: 'idem-failed',
      actionId: 'news.create',
      contentType: 'news.article',
      authorizationMode: 'exact',
      providerOutcome: 'unknown',
      reconciliationStatus: 'reconciliation_required',
      attemptCount: 1,
      completedSteps: ['authorized'],
    });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'idem-failed' },
        body: JSON.stringify({ ...newsInput, visible: true }),
      })
    );

    expect(response?.status).toBe(502);
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBe('unknown');
    await expect(response?.json()).resolves.toEqual({
      error: 'graphql_error',
      message: 'GraphQL fehlgeschlagen.',
    });
    expect(state.completeIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: 'idem-failed',
        responseStatus: 502,
        status: 'FAILED',
      })
    );
    expect(state.loggerWarn).toHaveBeenCalledWith(
      'Mainserver News create failed',
      expect.objectContaining({
        operation: 'mainserver_news_create',
        request_id: 'req-news',
        trace_id: 'trace-news',
        error_code: 'graphql_error',
      })
    );
    expect(state.emitAuthAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'plugin_action_failed',
        pluginAction: expect.objectContaining({
          actionId: 'news.create',
          reasonCode: 'graphql_error',
          result: 'failure',
          mainserverMutation: expect.objectContaining({
            authorizationMode: 'exact',
            operationExternalId: expect.any(String),
            providerOutcome: 'unknown',
            reconciliationStatus: 'reconciliation_required',
          }),
        }),
      })
    );
  });

  it('maps local authorization and upstream errors to stable error responses', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'Keine Berechtigung.',
    });

    const denied = await dispatchSvaMainserverNewsRequest(
      new Request('https://studio.test/api/v1/mainserver/news')
    );
    expect(denied?.status).toBe(403);
    await expect(denied?.json()).resolves.toEqual({
      error: 'forbidden',
      message: 'Keine Berechtigung.',
    });

    state.authorizeContentPrimitiveForUser.mockResolvedValueOnce({
      ok: true,
      actor: {
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        organizationId: '11111111-1111-1111-8111-111111111111',
      },
      permissions: [],
    });
    state.listSvaMainserverNews.mockRejectedValueOnce(
      new SvaMainserverError({
        code: 'organization_mainserver_credentials_missing',
        message: 'Für die aktive Organisation fehlen Mainserver-Credentials.',
        statusCode: 409,
      })
    );

    const upstream = await dispatchSvaMainserverNewsRequest(
      new Request('https://studio.test/api/v1/mainserver/news')
    );
    expect(upstream?.status).toBe(409);
    await expect(upstream?.json()).resolves.toEqual({
      error: 'organization_mainserver_credentials_missing',
      message: 'Für die aktive Organisation fehlen Mainserver-Credentials.',
    });
  });

  it('rejects unauthorized news creates before actor resolution and idempotency work', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'Keine Berechtigung für diese Inhaltsoperation.',
    });

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'idem-denied' },
        body: JSON.stringify(newsInput),
      })
    );

    expect(response?.status).toBe(403);
    await expect(response?.json()).resolves.toEqual({
      error: 'forbidden',
      message: 'Keine Berechtigung für diese Inhaltsoperation.',
    });
    expect(state.resolveActorInfo).not.toHaveBeenCalled();
    expect(state.reserveIdempotency).not.toHaveBeenCalled();
    expect(state.completeIdempotency).not.toHaveBeenCalled();
  });

  it('logs and maps early create workflow failures before execute runs', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValueOnce({
      ok: true,
      actor: {
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        organizationId: '11111111-1111-1111-8111-111111111111',
      },
      permissions: [],
    });
    state.resolveActorInfo.mockResolvedValue({
      actor: {
        instanceId: 'de-musterhausen',
        actorAccountId: '00000000-0000-4000-8000-000000000001',
      },
    });
    state.reserveIdempotency.mockRejectedValue(new Error('db down'));

    const response = await dispatchSvaMainserverNewsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'idem-early-fail' },
        body: JSON.stringify({ ...newsInput, visible: true }),
      })
    );

    expect(response?.status).toBe(500);
    await expect(response?.json()).resolves.toEqual({
      error: 'internal_error',
      message: 'Mainserver-News-Anfrage ist fehlgeschlagen.',
    });
    expect(state.loggerError).toHaveBeenCalledWith(
      'Mainserver News route failed',
      expect.objectContaining({
        operation: 'mainserver_news_create',
        request_id: 'req-news',
        trace_id: 'trace-news',
        method: 'POST',
        error_code: 'internal_error',
      })
    );
    expect(state.completeIdempotency).not.toHaveBeenCalled();
  });

  it('returns stable errors for missing instance context and unsupported methods', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValueOnce({
      ok: false,
      status: 400,
      error: 'missing_instance',
      message: 'Kein Instanzkontext.',
    });

    const missingInstance = await dispatchSvaMainserverNewsRequest(
      new Request('https://studio.test/api/v1/mainserver/news')
    );
    expect(missingInstance?.status).toBe(400);
    await expect(missingInstance?.json()).resolves.toEqual({
      error: 'missing_instance',
      message: 'Kein Instanzkontext.',
    });

    const unsupported = await dispatchSvaMainserverNewsRequest(
      new Request('https://studio.test/api/v1/mainserver/news', { method: 'PUT' })
    );
    expect(unsupported?.status).toBe(405);
    await expect(unsupported?.json()).resolves.toEqual({
      error: 'method_not_allowed',
      message: 'Methode wird für Mainserver-News nicht unterstützt.',
    });
  });
});

it('preserves an explicitly emptied media list while leaving an omitted list untouched', () => {
  expect(parseContentBlocks([{ mediaContents: [] }])).toEqual([{ mediaContents: [] }]);
  expect(parseContentBlocks([{ title: 'Text only' }])).toEqual([{ title: 'Text only' }]);
});

it.each([{ x: 0.2, y: 0.8 }, null])(
  'passes validated media focus to the upstream content input: %j',
  (focusPoint) => {
    expect(
      parseContentBlocks([
        {
          mediaContents: [
            {
              sourceUrl: { url: 'https://media.test/image.png' },
              payload: { focusPoint, forgedSource: true },
            },
          ],
        },
      ])
    ).toEqual([
      {
        mediaContents: [
          { sourceUrl: { url: 'https://media.test/image.png' }, payload: { focusPoint } },
        ],
      },
    ]);
  }
);
it.each([
  { x: -1, y: 0.5 },
  { x: 0.5, y: 2 },
  { x: '0.5', y: 0.5 },
])('rejects an invalid target media focus: %j', (focusPoint) => {
  expect(parseContentBlocks([{ mediaContents: [{ payload: { focusPoint } }] }])).toBeInstanceOf(
    Response
  );
});

describe('News-Push-Termine', () => {
  it.each([
    ['publication', true, false, 200],
    ['2099-01-01T00:02:00+01:00', true, false, 200],
    ['2099-01-01T00:00:00+01:00', true, false, 400],
    ['2098-12-31T22:59:00Z', true, false, 400],
    ['publication', false, false, 400],
    ['publication', true, true, 400],
    ['invalid', true, false, 400],
  ] as const)(
    'prüft %s mit visible=%s und sofort=%s',
    async (pushSchedule, visible, pushNotification, status) => {
      const { parseAuthorizedNewsInput } = await import('./news-route-input.js');
      const result = await parseAuthorizedNewsInput(
        createRequest('https://studio.test/', {
          method: 'POST',
          body: JSON.stringify({
            title: 'Termin',
            publishedAt: '2099-01-01T00:00:00+01:00',
            visible,
            pushSchedule,
            pushNotification,
          }),
        }),
        {} as Parameters<typeof parseAuthorizedNewsInput>[1],
        { allowPushNotification: true }
      );
      expect(result instanceof Response ? result.status : 200).toBe(status);
      if (!(result instanceof Response)) expect(result.pushSchedule).toBe(pushSchedule);
    }
  );
});
