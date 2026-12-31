import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SvaMainserverError } from './errors.js';

const state = vi.hoisted(() => ({
  withAuthenticatedUser: vi.fn(),
  authorizeContentPrimitiveForUser: vi.fn(),
  authorizeMainserverCreatePrincipal: vi.fn(),
  authorizeMainserverDataProviderAccess: vi.fn(),
  validateCsrf: vi.fn(),
  resolveActorInfo: vi.fn(),
  resolveMutationPrincipalContext: vi.fn(),
  scopeMode: vi.fn(),
  loadCurrentMainserverDataProviderBinding: vi.fn(),
  recordMainserverDataProviderObservation: vi.fn(),
  beginMainserverMutationJournal: vi.fn(),
  finalizeMainserverMutationJournal: vi.fn(),
  createSvaMainserverGenericItem: vi.fn(),
  updateSvaMainserverGenericItem: vi.fn(),
  changeSvaMainserverGenericItemVisibility: vi.fn(),
  listSvaMainserverGenericItems: vi.fn(),
  getSvaMainserverGenericItem: vi.fn(),
  deleteSvaMainserverGenericItem: vi.fn(),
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
  getWorkspaceContext: vi.fn(() => ({ requestId: 'req-1', traceId: 'trace-1' })),
}));

vi.mock('@sva/auth-runtime/server', async (importOriginal) => ({
  readMainserverScopeResolverMode: state.scopeMode,
  resolveMainserverEditorialPrincipals: (
    await importOriginal<typeof import('@sva/auth-runtime/server')>()
  ).resolveMainserverEditorialPrincipals,
  authorizeMainserverCreatePrincipal: state.authorizeMainserverCreatePrincipal,
  ...(await import('../../test/content-record-actions.js')),
  authorizeMainserverDataProviderAccess: state.authorizeMainserverDataProviderAccess,
  resolveEffectivePermissions: vi.fn(async () => ({ ok: true, permissions: [] })),
  withAuthenticatedUser: state.withAuthenticatedUser,
  authorizeContentPrimitiveForUser: state.authorizeContentPrimitiveForUser,
  validateCsrf: state.validateCsrf,
  resolveActorInfo: state.resolveActorInfo,
  resolveMutationPrincipalContext: state.resolveMutationPrincipalContext,
  loadCurrentMainserverDataProviderBinding: state.loadCurrentMainserverDataProviderBinding,
  recordMainserverDataProviderObservation: state.recordMainserverDataProviderObservation,
  beginMainserverMutationJournal: state.beginMainserverMutationJournal,
  finalizeMainserverMutationJournal: state.finalizeMainserverMutationJournal,
}));

vi.mock('@sva/server-runtime', async () => {
  const actual = await vi.importActual<typeof import('@sva/server-runtime')>('@sva/server-runtime');
  return {
    ...actual,
    createSdkLogger: state.createSdkLogger,
    getWorkspaceContext: state.getWorkspaceContext,
  };
});

vi.mock('./service.js', () => ({
  createSvaMainserverGenericItem: state.createSvaMainserverGenericItem,
  updateSvaMainserverGenericItem: state.updateSvaMainserverGenericItem,
  changeSvaMainserverGenericItemVisibility: state.changeSvaMainserverGenericItemVisibility,
  listSvaMainserverGenericItems: state.listSvaMainserverGenericItems,
  getSvaMainserverGenericItem: state.getSvaMainserverGenericItem,
  deleteSvaMainserverGenericItem: state.deleteSvaMainserverGenericItem,
}));

import { dispatchSvaMainserverGenericItemsRequest } from './generic-items-route.js';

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

const mockAuthorizedMutation = () => {
  state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
  state.validateCsrf.mockReturnValue(null);
  state.authorizeContentPrimitiveForUser.mockResolvedValue({
    ok: true,
    actor: {
      instanceId: 'de-musterhausen',
      keycloakSubject: 'subject-1',
      organizationId: '11111111-1111-1111-8111-111111111111',
    },
    permissions: [],
  });
};

const visibilityCases = [
  { collection: 'generic-items', body: { title: 'Freier Eintrag', genericType: 'INFO' } },
  {
    collection: 'faqs',
    body: {
      title: 'Frage',
      genericType: 'FAQ',
      contentBlocks: [{ body: 'Antwort' }],
      payload: { languageCode: 'de', sortWeight: 0 },
    },
  },
  {
    collection: 'cockpit-cards',
    body: {
      title: 'Karte',
      genericType: 'COCKPIT_CARD',
      payload: { languageCode: 'de', sortWeight: 0 },
      categories: [{ name: 'Startseite' }],
    },
  },
];

describe('dispatchSvaMainserverGenericItemsRequest', () => {
  beforeEach(() => {
    state.scopeMode.mockReturnValue('shadow');
    state.authorizeMainserverCreatePrincipal.mockReturnValue({
      allowed: true,
      authorizationMode: 'exact',
      reason: 'allowed',
    });
    state.authorizeMainserverDataProviderAccess.mockResolvedValue({
      allowed: true,
      authorizationMode: 'exact',
      reason: 'allowed',
    });
    state.loadCurrentMainserverDataProviderBinding.mockResolvedValue({
      status: 'verified',
      dataProviderId: 'dp-org-1',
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
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('ignores unrelated routes', async () => {
    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news')
    );

    expect(response).toBeNull();
    expect(state.withAuthenticatedUser).not.toHaveBeenCalled();
  });

  it.each(['generic-items', 'faqs', 'cockpit-cards'])(
    'rejects the retired %s collection GET',
    async (collection) => {
      mockAuthorizedMutation();
      state.listSvaMainserverGenericItems.mockResolvedValue({
        data: [],
        pagination: { page: 1, pageSize: 25, hasNextPage: false },
      });
      const response = await dispatchSvaMainserverGenericItemsRequest(
        createRequest(`https://studio.test/api/v1/mainserver/${collection}`)
      );
      expect(response?.status).toBe(405);
      expect(state.listSvaMainserverGenericItems).not.toHaveBeenCalled();
    }
  );

  it('creates, updates and deletes cockpit cards with discriminator protection', async () => {
    mockAuthorizedMutation();
    const body = {
      title: 'Karte',
      genericType: 'INFO',
      externalId: 'client-controlled-id',
      contentBlocks: [{ body: 'Text' }],
      payload: { languageCode: 'de', sortWeight: 2, openInNewTab: true },
      categories: [{ name: 'Startseite' }],
      mediaContents: [
        { sourceUrl: { url: 'https://example.test/image.jpg' }, contentType: 'image' },
      ],
      webUrls: [{ url: 'https://example.test/details' }],
    };
    state.createSvaMainserverGenericItem.mockResolvedValue({
      id: 'card-1',
      visible: false,
      dataProvider: { id: 'dp-org-1' },
    });
    const createResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/cockpit-cards', {
        method: 'POST',
        body: JSON.stringify(body),
      })
    );
    expect(createResponse?.status).toBe(201);
    await expect(createResponse?.json()).resolves.toMatchObject({ data: { visible: false } });
    expect(state.createSvaMainserverGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({
        initialVisibility: false,
        genericItem: expect.objectContaining({ genericType: 'COCKPIT_CARD' }),
      })
    );
    expect(state.createSvaMainserverGenericItem.mock.calls[0]?.[0]?.genericItem).not.toHaveProperty(
      'externalId'
    );

    state.getSvaMainserverGenericItem.mockResolvedValue({
      id: 'card-1',
      genericType: 'COCKPIT_CARD',
      externalId: 'source-card-1',
      payload: { legacy: 'keep', languageCode: 'de', sortWeight: 1 },
    });
    state.updateSvaMainserverGenericItem.mockResolvedValue({ id: 'card-1' });
    const updateResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/cockpit-cards/card-1', {
        method: 'PATCH',
        body: JSON.stringify(body),
      })
    );
    expect(updateResponse?.status).toBe(200);
    expect(state.updateSvaMainserverGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({
        genericItem: expect.objectContaining({
          genericType: 'COCKPIT_CARD',
          externalId: 'source-card-1',
          payload: {
            legacy: 'keep',
            languageCode: 'de',
            sortWeight: 2,
            openInNewTab: true,
          },
        }),
      })
    );

    state.deleteSvaMainserverGenericItem.mockResolvedValue({ id: 'card-1', deleted: true });
    const deleteResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/cockpit-cards/card-1', {
        method: 'DELETE',
      })
    );
    expect(deleteResponse?.status).toBe(200);
  });

  it.each(visibilityCases)(
    'requires publication rights before creating visible $collection',
    async ({ collection, body }) => {
      mockAuthorizedMutation();
      state.authorizeMainserverCreatePrincipal.mockImplementation(
        ({ action }: { action: string }) => ({
          allowed: action !== 'content.publish',
          authorizationMode: 'exact',
          reason: action === 'content.publish' ? 'missing_action' : 'allowed',
        })
      );

      const response = await dispatchSvaMainserverGenericItemsRequest(
        createRequest(`https://studio.test/api/v1/mainserver/${collection}`, {
          method: 'POST',
          body: JSON.stringify({ ...body, visible: true }),
        })
      );

      expect(response?.status).toBe(403);
      expect(state.authorizeMainserverCreatePrincipal).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'content.publish', actingPrincipalType: 'organization' })
      );
      expect(state.createSvaMainserverGenericItem).not.toHaveBeenCalled();
    }
  );

  it.each(visibilityCases)(
    'persists the selected visibility when updating $collection',
    async ({ collection, body }) => {
      mockAuthorizedMutation();
      state.getSvaMainserverGenericItem
        .mockResolvedValueOnce({ id: 'item-1', genericType: body.genericType, visible: true })
        .mockResolvedValueOnce({ id: 'item-1', genericType: body.genericType, visible: false });
      state.updateSvaMainserverGenericItem.mockResolvedValue({
        id: 'item-1',
        genericType: body.genericType,
        visible: true,
      });

      const response = await dispatchSvaMainserverGenericItemsRequest(
        createRequest(`https://studio.test/api/v1/mainserver/${collection}/item-1`, {
          method: 'PATCH',
          body: JSON.stringify({ ...body, visible: false }),
        })
      );

      expect(state.changeSvaMainserverGenericItemVisibility).toHaveBeenCalledWith(
        expect.objectContaining({ genericItemId: 'item-1', visible: false })
      );
      expect(state.updateSvaMainserverGenericItem).toHaveBeenCalledBefore(
        state.changeSvaMainserverGenericItemVisibility
      );
      expect(response?.status).toBe(200);
      await expect(response?.json()).resolves.toMatchObject({ data: { visible: false } });
    }
  );

  it('keeps reconciliation open when the provider creates a visible record for a draft request', async () => {
    mockAuthorizedMutation();
    state.createSvaMainserverGenericItem.mockResolvedValue({
      id: 'generic-1',
      visible: true,
      dataProvider: { id: 'dp-org-1' },
    });

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items', {
        method: 'POST',
        body: JSON.stringify({ title: 'Entwurf', genericType: 'INFO', visible: false }),
      })
    );

    expect(response?.status).toBe(201);
    await expect(response?.json()).resolves.toMatchObject({
      data: { id: 'generic-1' },
      meta: { reconciliationStatus: 'reconciliation_required' },
    });
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({ lastErrorCode: 'mainserver_visibility_not_persisted' })
    );
  });

  it('creates a visible item when the selected principal may publish it', async () => {
    mockAuthorizedMutation();
    const item = { id: 'generic-1', visible: true, dataProvider: { id: 'dp-org-1' } };
    state.createSvaMainserverGenericItem.mockResolvedValue(item);

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items', {
        method: 'POST',
        body: JSON.stringify({ title: 'Sichtbarer Eintrag', genericType: 'INFO', visible: true }),
      })
    );

    expect(response?.status).toBe(201);
    await expect(response?.json()).resolves.toEqual({ data: item });
    expect(state.createSvaMainserverGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({ initialVisibility: true })
    );
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({ reconciliationStatus: 'complete' })
    );
  });

  it('reports a partial cockpit card save when visibility cannot be changed', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverGenericItem.mockResolvedValue({
      id: 'card-1',
      genericType: 'COCKPIT_CARD',
      visible: true,
    });
    state.updateSvaMainserverGenericItem.mockResolvedValue({ id: 'card-1', visible: true });
    state.changeSvaMainserverGenericItemVisibility.mockRejectedValue(
      new Error('visibility_unavailable')
    );

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/cockpit-cards/card-1', {
        method: 'PATCH',
        body: JSON.stringify({
          title: 'Karte',
          genericType: 'COCKPIT_CARD',
          visible: false,
          payload: { languageCode: 'de', sortWeight: 0 },
          categories: [{ name: 'Startseite' }],
        }),
      })
    );

    expect(response?.status).toBe(502);
    await expect(response?.json()).resolves.toMatchObject({ error: 'visibility_update_failed' });
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        providerOutcome: 'succeeded',
        reconciliationStatus: 'reconciliation_required',
        completedSteps: ['provider_write', 'projection_follow_up_deferred'],
      })
    );
  });

  it('returns not found for non-cockpit-card detail and mutation targets', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverGenericItem.mockResolvedValue({ id: 'other', genericType: 'FAQ' });
    const detail = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/cockpit-cards/other')
    );
    const update = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/cockpit-cards/other', {
        method: 'PATCH',
        body: JSON.stringify({ title: 'Karte' }),
      })
    );
    const remove = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/cockpit-cards/other', {
        method: 'DELETE',
      })
    );
    expect(detail?.status).toBe(404);
    expect(update?.status).toBe(404);
    expect(remove?.status).toBe(404);
  });

  it('enforces the FAQ discriminator on writes', async () => {
    mockAuthorizedMutation();
    state.createSvaMainserverGenericItem.mockResolvedValue({ id: 'faq-1' });

    await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/faqs', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Frage',
          genericType: 'INFO',
          contentBlocks: [{ body: 'Antwort ohne HTML' }],
          payload: { languageCode: 'de', sortWeight: 0 },
        }),
      })
    );

    expect(state.createSvaMainserverGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({ genericItem: expect.objectContaining({ genericType: 'FAQ' }) })
    );
  });

  it('rejects faq writes with html in the answer body before calling the service', async () => {
    mockAuthorizedMutation();

    const createResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/faqs', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Frage',
          genericType: 'FAQ',
          contentBlocks: [{ body: '<p>Antwort</p>' }],
        }),
      })
    );
    const updateResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/faqs/faq-1', {
        method: 'PATCH',
        body: JSON.stringify({
          title: 'Frage',
          genericType: 'FAQ',
          contentBlocks: [{ body: '<script>alert(1)</script>' }],
        }),
      })
    );

    expect(createResponse?.status).toBe(400);
    await expect(createResponse?.json()).resolves.toEqual({
      error: 'invalid_request',
      message: 'HTML in der FAQ-Antwort ist nicht erlaubt.',
    });
    expect(updateResponse?.status).toBe(400);
    await expect(updateResponse?.json()).resolves.toEqual({
      error: 'invalid_request',
      message: 'HTML in der FAQ-Antwort ist nicht erlaubt.',
    });
    expect(state.createSvaMainserverGenericItem).not.toHaveBeenCalled();
    expect(state.updateSvaMainserverGenericItem).not.toHaveBeenCalled();
  });

  it('rejects faq writes without a single plain-text answer and controlled payload fields', async () => {
    mockAuthorizedMutation();

    const missingAnswerResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/faqs', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Frage',
          genericType: 'FAQ',
          payload: { languageCode: 'de', sortWeight: 0 },
        }),
      })
    );
    const invalidPayloadResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/faqs', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Frage',
          genericType: 'FAQ',
          contentBlocks: [{ body: 'Antwort' }],
          payload: { languageCode: 'invalid locale', sortWeight: 1.5 },
        }),
      })
    );
    const unsupportedFieldsResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/faqs', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Frage',
          genericType: 'FAQ',
          contentBlocks: [{ body: 'Antwort' }],
          payload: { languageCode: 'de', sortWeight: 0 },
          categories: [{ name: 'Service' }],
        }),
      })
    );

    expect(missingAnswerResponse?.status).toBe(400);
    await expect(missingAnswerResponse?.json()).resolves.toEqual({
      error: 'invalid_request',
      message: 'Die FAQ-Antwort ist erforderlich.',
    });
    expect(invalidPayloadResponse?.status).toBe(400);
    await expect(invalidPayloadResponse?.json()).resolves.toEqual({
      error: 'invalid_request',
      message: 'Der FAQ-Sprachcode ist ungültig.',
    });
    expect(unsupportedFieldsResponse?.status).toBe(400);
    await expect(unsupportedFieldsResponse?.json()).resolves.toEqual({
      error: 'invalid_request',
      message: 'FAQ unterstützt nur Frage, Antwort und kontrollierten Payload.',
    });
    expect(state.createSvaMainserverGenericItem).not.toHaveBeenCalled();
  });

  it('creates generic items with normalized payload fields', async () => {
    mockAuthorizedMutation();
    state.createSvaMainserverGenericItem.mockResolvedValue({ id: 'generic-1' });

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Freier Eintrag',
          genericType: 'faq',
          author: 'Manipulierter Autor',
          payload: { answer: '42' },
          categories: [{ name: 'Service' }],
          contacts: [{ email: 'faq@example.invalid' }],
          webUrls: [{ url: 'https://example.invalid/faq' }],
          addresses: [{ city: 'Musterhausen' }],
          contentBlocks: [{ body: '<p>Antwort</p>' }],
          mediaContents: [
            { captionText: 'Bild', sourceUrl: { url: 'https://example.invalid/image.jpg' } },
          ],
          dates: [{ dateStart: '2026-08-01' }],
          accessibilityInformations: [{ description: 'Lesbar' }],
          visible: false,
        }),
      })
    );

    expect(response?.status).toBe(201);
    expect(state.createSvaMainserverGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({
        genericItem: expect.objectContaining({
          title: 'Freier Eintrag',
          genericType: 'faq',
          payload: { answer: '42' },
          visible: false,
          categories: [{ name: 'Service' }],
          contacts: [{ email: 'faq@example.invalid' }],
        }),
      })
    );
    expect(state.createSvaMainserverGenericItem.mock.calls[0]?.[0]?.genericItem).not.toHaveProperty(
      'author'
    );
  });

  it('updates generic items through PATCH', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverGenericItem.mockResolvedValue({
      id: 'generic-1',
      genericType: 'faq',
      author: 'Persistierter Autor',
      dataProvider: { id: 'dp-org-1', name: 'Redaktion' },
    });
    state.updateSvaMainserverGenericItem.mockResolvedValue({ id: 'generic-1' });

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items/generic-1', {
        method: 'PATCH',
        body: JSON.stringify({
          title: 'Aktualisiert',
          genericType: 'faq',
          author: 'Manipulierter Autor',
        }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({
        genericItemId: 'generic-1',
        genericItem: expect.objectContaining({
          title: 'Aktualisiert',
          genericType: 'faq',
          author: 'Persistierter Autor',
        }),
      })
    );
  });

  it('uses only generic-item actions for specialized discriminators on generic paths', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverGenericItem.mockResolvedValue({
      id: 'project-1',
      genericType: 'FeaturedProject',
    });
    state.createSvaMainserverGenericItem.mockResolvedValue({ id: 'future-1' });
    state.updateSvaMainserverGenericItem.mockResolvedValue({ id: 'faq-1' });
    state.deleteSvaMainserverGenericItem.mockResolvedValue({ id: 'card-1', deleted: true });

    const detailResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items/project-1')
    );
    const createResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items', {
        method: 'POST',
        body: JSON.stringify({ title: 'Zukünftiger Typ', genericType: 'FUTURE_TYPE' }),
      })
    );
    const updateResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items/faq-1', {
        method: 'PATCH',
        body: JSON.stringify({
          title: 'Technisch bearbeitete FAQ',
          genericType: 'FAQ',
          payload: { languageCode: 'de', custom: 'keep' },
        }),
      })
    );
    const deleteResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items/card-1', {
        method: 'DELETE',
      })
    );

    expect([
      detailResponse?.status,
      createResponse?.status,
      updateResponse?.status,
      deleteResponse?.status,
    ]).toEqual([200, 201, 200, 200]);
    expect(
      state.authorizeContentPrimitiveForUser.mock.calls.map(([input]) => input.action)
    ).toEqual([
      'generic-items.read',
      'generic-items.create',
      'generic-items.update',
      'generic-items.delete',
    ]);
    expect(state.updateSvaMainserverGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({
        genericItemId: 'faq-1',
        genericItem: expect.objectContaining({
          genericType: 'FAQ',
          payload: { languageCode: 'de', custom: 'keep' },
        }),
      })
    );
  });

  it('merges existing faq payload fields during updates and logs faq content type', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverGenericItem.mockResolvedValue({
      id: 'faq-1',
      genericType: 'FAQ',
      payload: { languageCode: 'de', sortWeight: 2, legacy: 'keep' },
    });
    state.updateSvaMainserverGenericItem.mockResolvedValue({ id: 'faq-1' });

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/faqs/faq-1', {
        method: 'PATCH',
        body: JSON.stringify({
          title: 'Frage',
          genericType: 'FAQ',
          contentBlocks: [{ body: 'Antwort' }],
          payload: { languageCode: 'fr', sortWeight: 3 },
        }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({
        genericItemId: 'faq-1',
        genericItem: expect.objectContaining({
          genericType: 'FAQ',
          payload: { languageCode: 'fr', sortWeight: 3, legacy: 'keep' },
        }),
      })
    );
    expect(state.loggerInfo).toHaveBeenCalledWith(
      'Mainserver generic items route succeeded',
      expect.objectContaining({
        content_type: 'faq.faq',
      })
    );
  });

  it('reads generic item details after item authorization', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverGenericItem.mockResolvedValue({ id: 'generic-1' });

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items/generic-1')
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toEqual({ data: { id: 'generic-1' } });
    expect(state.getSvaMainserverGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({ genericItemId: 'generic-1', instanceId: 'de-musterhausen' })
    );
  });

  it.each([
    ['generic-items', 'generic-items.read', undefined],
    ['faqs', 'faq.read', 'FAQ'],
    ['cockpit-cards', 'cockpit-cards.read', 'COCKPIT_CARD'],
  ])(
    'denies %s detail when its DataProvider is outside the principal scope',
    async (path, action, genericType) => {
      mockAuthorizedMutation();
      state.getSvaMainserverGenericItem.mockResolvedValue({
        id: 'item-1',
        dataProvider: { id: 'dp-other' },
        ...(genericType ? { genericType } : {}),
      });
      const request = () =>
        createRequest(`https://studio.test/api/v1/mainserver/${path}/item-1`, {
          headers: { 'X-SVA-Acting-Principal-Type': 'organization' },
        });
      const allowed = await dispatchSvaMainserverGenericItemsRequest(request());
      expect(allowed?.status).toBe(200);
      expect(state.getSvaMainserverGenericItem).toHaveBeenCalledWith(
        expect.objectContaining({
          actingPrincipalType: 'organization',
          credentialFingerprint: 'a'.repeat(64),
        })
      );
      state.authorizeMainserverDataProviderAccess.mockClear();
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
          message: 'Forbidden',
        });
      state.authorizeMainserverDataProviderAccess.mockImplementation(async (input) => ({
        allowed: input.action !== action,
        authorizationMode: 'exact',
        reason: input.action === action ? 'data_provider_mismatch' : 'allowed',
      }));

      const response = await dispatchSvaMainserverGenericItemsRequest(request());

      expect(response?.status).toBe(403);
      expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          action,
          dataProviderId: 'dp-other',
          forceExactScopeAuthorization: true,
        })
      );
    }
  );

  it.each([
    ['generic-items', 'generic-items.read', 'INFORMATION'],
    ['faqs', 'faq.read', 'FAQ'],
    ['cockpit-cards', 'cockpit-cards.read', 'COCKPIT_CARD'],
  ] as const)(
    'checks the %s read action in both automatic editorial sources',
    async (path, readAction, genericType) => {
      mockAuthorizedMutation();
      state.scopeMode.mockReturnValue('automatic');
      state.resolveMutationPrincipalContext.mockImplementation(async (input) => ({
        ok: true,
        context: { ...input, credentialFingerprint: 'a'.repeat(64) },
      }));
      state.getSvaMainserverGenericItem.mockResolvedValue({
        id: 'item-1',
        genericType,
        dataProvider: { id: 'dp-user' },
      });
      state.authorizeMainserverDataProviderAccess.mockImplementation(async (input) => ({
        allowed: input.action === readAction && input.actingPrincipalType === 'user',
        authorizationMode: 'exact',
      }));
      const url = `https://studio.test/api/v1/mainserver/${path}/item-1`;

      const editorial = await dispatchSvaMainserverGenericItemsRequest(createRequest(url));
      expect(editorial?.status).toBe(200);
      await expect(editorial?.json()).resolves.toMatchObject({ data: { id: 'item-1' } });
      expect(
        state.getSvaMainserverGenericItem.mock.calls.map(([input]) => input.actingPrincipalType)
      ).toEqual(['organization', 'user']);
      expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          action: readAction,
          dataProviderId: 'dp-user',
          editorialRead: true,
        })
      );

      state.getSvaMainserverGenericItem.mockClear();
      const bound = await dispatchSvaMainserverGenericItemsRequest(
        createRequest(url, { headers: { 'X-SVA-Acting-Principal-Type': 'organization' } })
      );
      expect(bound?.status).toBe(403);
      expect(state.getSvaMainserverGenericItem).toHaveBeenCalledOnce();
    }
  );

  it.each([
    ['dp-user', 'dp-user', 'user', 2],
    ['dp-org', 'dp-org', 'organization', 1],
    ['dp-foreign', 'dp-foreign', 'organization', 2],
    ['dp-foreign', 'dp-user', 'organization', 2],
    ['dp-user', 'denied', 'organization', 2],
    ['dp-user', 'unavailable', 'organization', 2],
  ] as const)(
    'selects the verified source for %s / %s without combining access',
    async (first, second, selected, count) => {
      mockAuthorizedMutation();
      state.scopeMode.mockReturnValue('automatic');
      state.resolveMutationPrincipalContext.mockImplementation(async (input) => ({
        ok: true,
        context: { ...input, credentialFingerprint: 'a'.repeat(64) },
      }));
      state.loadCurrentMainserverDataProviderBinding.mockImplementation(
        async ({ principalType }) => ({
          dataProviderId: principalType === 'user' ? 'dp-user' : 'dp-org',
        })
      );
      state.getSvaMainserverGenericItem.mockImplementation(
        async ({ actingPrincipalType: source }) => {
          if (source === 'user' && second === 'unavailable') throw new Error('offline');
          return {
            id: 'item-1',
            title: source,
            dataProvider: { id: source === 'user' ? second : first },
          };
        }
      );
      state.authorizeMainserverDataProviderAccess.mockImplementation(
        async ({ action, actingPrincipalType: source }) => ({
          allowed:
            (source !== 'user' || second !== 'denied') &&
            (action === 'generic-items.read' ||
              action === (source === 'user' ? 'generic-items.update' : 'generic-items.delete')),
          authorizationMode: 'exact',
        })
      );
      const url = 'https://studio.test/api/v1/mainserver/generic-items/item-1';
      const result = await dispatchSvaMainserverGenericItemsRequest(createRequest(url));
      expect(result?.status).toBe(200);
      expect(await result?.json()).toMatchObject({
        data: { title: selected },
        meta: {
          access: {
            'generic-items.update': selected === 'user',
            'generic-items.delete': selected === 'organization',
          },
        },
      });
      expect(result?.headers.get('X-SVA-Acting-Principal-Type')).toBe(selected);
      expect(state.getSvaMainserverGenericItem).toHaveBeenCalledTimes(count);
      const explicit = await dispatchSvaMainserverGenericItemsRequest(
        createRequest(url, { headers: { 'X-SVA-Acting-Principal-Type': 'organization' } })
      );
      expect(await explicit?.json()).toMatchObject({ data: { title: 'organization' } });
      expect(state.getSvaMainserverGenericItem).toHaveBeenCalledTimes(count + 1);
    }
  );

  it('returns not found when a faq detail request resolves to a non-faq generic item', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverGenericItem.mockResolvedValue({
      id: 'generic-1',
      genericType: 'INFO',
    });

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/faqs/generic-1')
    );

    expect(response?.status).toBe(404);
    await expect(response?.json()).resolves.toEqual({
      error: 'not_found',
      message: 'FAQ wurde nicht gefunden.',
    });
  });

  it('requires the dedicated route to delete a construction site', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverGenericItem.mockResolvedValueOnce({
      id: '42',
      genericType: 'ConstructionSite',
    });
    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items/42', { method: 'DELETE' })
    );
    expect(response?.status).toBe(404);
    expect(state.deleteSvaMainserverGenericItem).not.toHaveBeenCalled();
  });
  it('deletes generic items', async () => {
    mockAuthorizedMutation();
    state.deleteSvaMainserverGenericItem.mockResolvedValue({ id: 'generic-1', deleted: true });

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items/generic-1', {
        method: 'DELETE',
      })
    );

    expect(response?.status).toBe(200);
    expect(state.deleteSvaMainserverGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({ genericItemId: 'generic-1' })
    );
  });

  it('returns not found when faq update or delete targets a non-faq generic item', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverGenericItem.mockResolvedValue({
      id: 'generic-1',
      genericType: 'INFO',
    });

    const updateResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/faqs/generic-1', {
        method: 'PATCH',
        body: JSON.stringify({ title: 'Aktualisiert', genericType: 'FAQ' }),
      })
    );
    const deleteResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/faqs/generic-1', {
        method: 'DELETE',
      })
    );

    expect(updateResponse?.status).toBe(404);
    await expect(updateResponse?.json()).resolves.toEqual({
      error: 'not_found',
      message: 'FAQ wurde nicht gefunden.',
    });
    expect(deleteResponse?.status).toBe(404);
    await expect(deleteResponse?.json()).resolves.toEqual({
      error: 'not_found',
      message: 'FAQ wurde nicht gefunden.',
    });
    expect(state.updateSvaMainserverGenericItem).not.toHaveBeenCalled();
    expect(state.deleteSvaMainserverGenericItem).not.toHaveBeenCalled();
  });

  it('rejects missing required fields', async () => {
    mockAuthorizedMutation();

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items', {
        method: 'POST',
        body: JSON.stringify({ genericType: 'faq' }),
      })
    );

    expect(response?.status).toBe(400);
    await expect(response?.json()).resolves.toEqual({
      error: 'invalid_request',
      message: 'Der Titel ist erforderlich.',
    });
  });

  it('rejects malformed nested payload sections before calling the service', async () => {
    mockAuthorizedMutation();

    const invalidContactsResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items', {
        method: 'POST',
        body: JSON.stringify({ title: 'Freier Eintrag', genericType: 'faq', contacts: 'invalid' }),
      })
    );
    const invalidContentBlocksResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items', {
        method: 'POST',
        body: JSON.stringify({ title: 'Freier Eintrag', genericType: 'faq', contentBlocks: [{}] }),
      })
    );
    const invalidLocationsResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Freier Eintrag',
          genericType: 'faq',
          locations: ['invalid'],
        }),
      })
    );

    expect(invalidContactsResponse?.status).toBe(400);
    expect(invalidContentBlocksResponse?.status).toBe(400);
    expect(invalidLocationsResponse?.status).toBe(400);
    expect(state.createSvaMainserverGenericItem).not.toHaveBeenCalled();
  });

  it('returns invalid JSON request errors before calling the create service', async () => {
    mockAuthorizedMutation();

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items', {
        method: 'POST',
        body: '{invalid-json',
        headers: {
          'Content-Type': 'application/json',
        },
      })
    );

    expect(response?.status).toBe(400);
    expect(state.createSvaMainserverGenericItem).not.toHaveBeenCalled();
  });

  it('rejects mutating requests when csrf validation fails', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue({ ok: false });

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items', {
        method: 'POST',
        body: JSON.stringify({ title: 'Freier Eintrag', genericType: 'faq' }),
      })
    );

    expect(response?.status).toBe(403);
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBe('not_applied');
    await expect(response?.json()).resolves.toEqual({
      error: 'csrf_validation_failed',
      message: 'Sicherheitsprüfung fehlgeschlagen.',
    });
    expect(state.authorizeContentPrimitiveForUser).not.toHaveBeenCalled();
    expect(state.createSvaMainserverGenericItem).not.toHaveBeenCalled();
  });

  it('marks local authorization rejections before creating generic content as not applied', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'Forbidden',
    });
    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items', {
        method: 'POST',
        body: JSON.stringify({ title: 'Rejected', genericType: 'faq' }),
      })
    );
    expect(response?.status).toBe(403);
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBe('not_applied');
    expect(state.createSvaMainserverGenericItem).not.toHaveBeenCalled();
  });

  it('returns local authorization errors before calling the service', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'Nicht erlaubt.',
    });

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items/generic-1')
    );

    expect(response?.status).toBe(403);
    await expect(response?.json()).resolves.toEqual({
      error: 'forbidden',
      message: 'Nicht erlaubt.',
    });
    expect(state.getSvaMainserverGenericItem).not.toHaveBeenCalled();
  });

  it('returns method-not-allowed for unsupported route methods', async () => {
    mockAuthorizedMutation();

    const response = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items/generic-1', {
        method: 'PUT',
      })
    );

    expect(response?.status).toBe(405);
    await expect(response?.json()).resolves.toEqual({
      error: 'method_not_allowed',
      message: 'Methode wird für diesen Mainserver-Inhalt nicht unterstützt.',
    });
  });

  it('maps upstream and unexpected errors without leaking internal details', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverGenericItem.mockRejectedValueOnce(
      new SvaMainserverError({
        code: 'network_error',
        message: 'Upstream fehlgeschlagen.',
        statusCode: 502,
      })
    );
    state.getSvaMainserverGenericItem.mockRejectedValueOnce(new Error('boom'));

    const upstreamResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items/generic-1')
    );
    const unexpectedResponse = await dispatchSvaMainserverGenericItemsRequest(
      createRequest('https://studio.test/api/v1/mainserver/generic-items/generic-1')
    );

    expect(upstreamResponse?.status).toBe(502);
    await expect(upstreamResponse?.json()).resolves.toEqual({
      error: 'network_error',
      message: 'Upstream fehlgeschlagen.',
    });
    expect(unexpectedResponse?.status).toBe(500);
    await expect(unexpectedResponse?.json()).resolves.toEqual({
      error: 'internal_error',
      message: 'Mainserver-Anfrage ist fehlgeschlagen.',
    });
  });
});
