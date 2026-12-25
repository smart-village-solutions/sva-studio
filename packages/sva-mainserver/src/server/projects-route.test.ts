import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  authorize: vi.fn(),
  authorizeMainserverDataProviderAccess: vi.fn(),
  bindReference: vi.fn(),
  completeIdempotency: vi.fn(),
  listReferences: vi.fn(),
  loadCore: vi.fn(),
  loadReferenceByContentId: vi.fn(),
  loadReferenceBySourceEntity: vi.fn(),
  loadReferenceByOperation: vi.fn(),
  prepareExternalContent: vi.fn(),
  reserveIdempotency: vi.fn(),
  resolveActorInfo: vi.fn(),
  resolveMutationPrincipalContext: vi.fn(),
  loadCurrentMainserverDataProviderBinding: vi.fn(),
  recordMainserverDataProviderObservation: vi.fn(),
  beginMainserverMutationJournal: vi.fn(),
  finalizeMainserverMutationJournal: vi.fn(),
  updateCore: vi.fn(),
  updateReconciliation: vi.fn(),
  validateCsrf: vi.fn(),
  withAuthenticatedUser: vi.fn(),
  withLock: vi.fn(),
  changeVisibility: vi.fn(),
  createGenericItem: vi.fn(),
  deleteGenericItem: vi.fn(),
  getGenericItem: vi.fn(),
  listGenericItems: vi.fn(),
  updateGenericItem: vi.fn(),
  loggerInfo: vi.fn(),
  loggerDebug: vi.fn(),
  loggerWarn: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock('@sva/auth-runtime/server', () => ({
  readMainserverScopeResolverMode: () => 'shadow',
  authorizeMainserverCreatePrincipal: vi.fn(() => ({
    allowed: true,
    authorizationMode: 'exact',
    reason: 'allowed',
  })),
  authorizeMainserverDataProviderAccess: state.authorizeMainserverDataProviderAccess,
  resolveEffectivePermissions: vi.fn(async () => ({ ok: true, permissions: [] })),
  authorizeContentPrimitiveForUser: state.authorize,
  bindExternalContentReference: state.bindReference,
  completeIdempotency: state.completeIdempotency,
  listExternalContentReferences: state.listReferences,
  loadExternalContentCore: state.loadCore,
  loadExternalContentReferenceByContentId: state.loadReferenceByContentId,
  loadExternalContentReferenceBySourceEntity: state.loadReferenceBySourceEntity,
  loadExternalContentReferenceByOperation: state.loadReferenceByOperation,
  prepareExternalContent: state.prepareExternalContent,
  reserveIdempotency: state.reserveIdempotency,
  resolveActorInfo: state.resolveActorInfo,
  resolveMutationPrincipalContext: state.resolveMutationPrincipalContext,
  loadCurrentMainserverDataProviderBinding: state.loadCurrentMainserverDataProviderBinding,
  recordMainserverDataProviderObservation: state.recordMainserverDataProviderObservation,
  beginMainserverMutationJournal: state.beginMainserverMutationJournal,
  finalizeMainserverMutationJournal: state.finalizeMainserverMutationJournal,
  updateExternalContentCore: state.updateCore,
  updateExternalContentReconciliationStatus: state.updateReconciliation,
  validateCsrf: state.validateCsrf,
  withAuthenticatedUser: state.withAuthenticatedUser,
  withExternalContentMutationLock: state.withLock,
}));

vi.mock('@sva/server-runtime', async () => {
  const actual = await vi.importActual<typeof import('@sva/server-runtime')>('@sva/server-runtime');
  return {
    ...actual,
    createSdkLogger: () => ({
      debug: state.loggerDebug,
      info: state.loggerInfo,
      warn: state.loggerWarn,
      error: state.loggerError,
    }),
    getWorkspaceContext: () => ({ requestId: 'request-1', traceId: 'trace-1' }),
  };
});

vi.mock('./service.js', () => ({
  changeSvaMainserverGenericItemVisibility: state.changeVisibility,
  createSvaMainserverGenericItem: state.createGenericItem,
  deleteSvaMainserverGenericItem: state.deleteGenericItem,
  getSvaMainserverGenericItem: state.getGenericItem,
  listSvaMainserverGenericItems: state.listGenericItems,
  updateSvaMainserverGenericItem: state.updateGenericItem,
}));

import { dispatchSvaMainserverProjectsRequest } from './projects-route.js';
import { SvaMainserverError } from './errors.js';
import { createMainserverContextBinding } from './content-route-context.js';

const organizationId = '11111111-1111-4111-8111-111111111111';
const accountId = '22222222-2222-4222-8222-222222222222';
const contentId = '33333333-3333-4333-8333-333333333333';
const referenceId = '44444444-4444-4444-8444-444444444444';

const ctx = {
  sessionId: 'session-1',
  activeOrganizationId: organizationId,
  user: {
    id: 'subject-1',
    instanceId: 'tenant-1',
    roles: ['editor'],
    displayName: 'Redaktion',
  },
};

const core = {
  id: contentId,
  contentType: 'projects.project',
  instanceId: 'tenant-1',
  organizationId,
  ownerUserId: accountId,
  ownerOrganizationId: organizationId,
  title: 'Projekt',
  publishedAt: '2026-01-03T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
  createdBy: accountId,
  updatedAt: '2026-01-02T00:00:00.000Z',
  updatedBy: accountId,
  authorDisplayMode: 'organization' as const,
  author: 'Gemeinde',
  payload: { language: 'de', status: 'published', deleted: false },
  status: 'published' as const,
  validationState: 'valid' as const,
  historyRef: 'history-1',
};

const reference = {
  id: referenceId,
  instanceId: 'tenant-1',
  contentId,
  sourceSystem: 'mainserver',
  sourceEntityType: 'GenericItem',
  sourceEntityId: 'external-1',
  operationExternalId: 'operation-1',
  reconciliationStatus: 'bound' as const,
};

const genericItem = {
  id: 'external-1',
  title: 'Projekt',
  contentType: 'generic-items.generic-item' as const,
  status: 'published' as const,
  genericType: 'FeaturedProject',
  visible: true,
  author: 'Gemeinde',
  externalId: 'operation-1',
  payload: { language: 'de', status: 'published', deleted: false },
  categories: [],
  contacts: [],
  webUrls: [],
  addresses: [],
  contentBlocks: [{ intro: 'Kurz', body: '<p>Text</p>', mediaContents: [] }],
  openingHours: [],
  priceInformations: [],
  mediaContents: [],
  locations: [],
  dates: [],
  accessibilityInformations: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

const input = {
  language: 'de',
  title: 'Projekt',
  description: 'Kurz',
  fullText: '<p>Text</p>',
  images: [],
  status: 'published',
  author: { type: 'organization', id: organizationId, displayName: 'Gemeinde' },
};

const request = (path: string, init?: RequestInit) =>
  new Request(`https://studio.test${path}`, {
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

const prepareDefaults = () => {
  state.authorizeMainserverDataProviderAccess.mockResolvedValue({
    allowed: true,
    authorizationMode: 'exact',
    reason: 'allowed',
  });
  state.loadCurrentMainserverDataProviderBinding.mockResolvedValue({
    status: 'verified',
    dataProviderId: 'dp-org-1',
  });
  state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
  state.validateCsrf.mockReturnValue(null);
  state.authorize.mockResolvedValue({
    ok: true,
    actor: {
      instanceId: 'tenant-1',
      keycloakSubject: 'subject-1',
      organizationId,
    },
    permissions: [],
  });
  state.resolveActorInfo.mockResolvedValue({
    actor: { instanceId: 'tenant-1', actorAccountId: accountId },
  });
  state.resolveMutationPrincipalContext.mockResolvedValue({
    ok: true,
    context: {
      version: 1,
      instanceId: 'tenant-1',
      actorAccountId: accountId,
      keycloakSubject: 'subject-1',
      activeOrganizationId: organizationId,
      actingPrincipalType: 'organization',
      actingPrincipalId: organizationId,
      credentialSource: 'organization',
      credentialFingerprint: 'a'.repeat(64),
    },
  });
  state.recordMainserverDataProviderObservation.mockResolvedValue({
    outcome: 'created',
    binding: { status: 'verified' },
  });
  state.listGenericItems.mockResolvedValue({
    data: [],
    pagination: { page: 1, pageSize: 100, hasNextPage: false },
  });
  state.loadReferenceByContentId.mockResolvedValue(undefined);
  state.loadReferenceBySourceEntity.mockResolvedValue(undefined);
  state.withLock.mockImplementation(({ execute }) => execute());
};

describe('projects route', () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it('reads every upstream page and lists every existing FeaturedProject regardless of payload markers', async () => {
    prepareDefaults();
    state.listReferences.mockResolvedValue([reference]);
    state.loadCore.mockResolvedValue(core);
    state.listGenericItems
      .mockResolvedValueOnce({
        data: [{ ...genericItem, genericType: 'PROJECT' }],
        pagination: { page: 1, pageSize: 100, hasNextPage: true },
      })
      .mockResolvedValueOnce({
        data: [genericItem, { ...genericItem, id: 'deleted', payload: { deleted: true } }],
        pagination: { page: 2, pageSize: 100, hasNextPage: false },
      });

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects?page=1&pageSize=25')
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toEqual({
      data: [
        expect.objectContaining({ id: contentId, title: 'Projekt' }),
        expect.objectContaining({ id: 'deleted', title: 'Projekt' }),
      ],
      pagination: { page: 1, pageSize: 25, hasNextPage: false, total: 2 },
    });
    expect(state.listGenericItems).toHaveBeenCalledTimes(2);
  });

  it('lists Mainserver projects when optional local references are unavailable', async () => {
    prepareDefaults();
    state.listGenericItems.mockResolvedValue({
      data: [genericItem],
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });
    state.listReferences.mockRejectedValue(new Error('must not be used'));
    state.loadCore.mockRejectedValue(new Error('must not be used'));

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects')
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toEqual(
      expect.objectContaining({ pagination: expect.objectContaining({ total: 1 }) })
    );
    expect(state.listReferences).toHaveBeenCalledTimes(1);
    expect(state.loadCore).not.toHaveBeenCalled();
  });

  it('keeps incomplete external projects in the complete list', async () => {
    prepareDefaults();
    state.listReferences.mockResolvedValue([]);
    state.listGenericItems.mockResolvedValue({
      data: [{ ...genericItem, id: 'invalid-project', title: ' ' }, genericItem],
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects')
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({
      data: [
        expect.objectContaining({ id: 'external-1' }),
        expect.objectContaining({ id: 'invalid-project', title: ' ' }),
      ],
      pagination: { total: 2 },
    });
    expect(state.loggerWarn).not.toHaveBeenCalledWith(
      'Skipping FeaturedProject that violates the projection contract',
      expect.objectContaining({ source_entity_id: 'invalid-project' })
    );
  });

  it('keeps local IAM ownership separate from upstream author metadata', async () => {
    prepareDefaults();
    state.loadReferenceByContentId.mockResolvedValue(reference);
    state.loadCore.mockResolvedValue({
      ...core,
      authorDisplayMode: 'user',
      author: 'Person Redaktion',
      ownerUserId: accountId,
      ownerOrganizationId: undefined,
    });
    state.getGenericItem.mockResolvedValue(genericItem);

    const response = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`)
    );

    await expect(response?.json()).resolves.toMatchObject({
      data: {
        id: contentId,
        author: {
          type: 'organization',
          id: 'mainserver:external-1',
          displayName: 'Gemeinde',
        },
      },
    });
  });

  it('resolves resource access against the local project id for external references', async () => {
    prepareDefaults();
    state.loadReferenceByContentId.mockResolvedValue(reference);
    state.loadCore.mockResolvedValue({
      ...core,
      ownerOrganizationId: '55555555-5555-4555-8555-555555555555',
    });
    state.getGenericItem.mockResolvedValue(genericItem);

    const response = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, {
        headers: { 'X-SVA-Acting-Principal-Type': 'organization' },
      })
    );

    expect(response?.status).toBe(200);
    expect(state.authorize).toHaveBeenCalledWith(
      expect.objectContaining({ resource: { contentId, contentType: 'projects.project' } })
    );
    expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledTimes(7);
    expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
      expect.objectContaining({ contentId })
    );
    expect(state.authorizeMainserverDataProviderAccess).not.toHaveBeenCalledWith(
      expect.objectContaining({ contentId: genericItem.id })
    );
    await expect(response?.json()).resolves.toMatchObject({
      meta: {
        access: {
          'projects.read': true,
          'projects.update': true,
          'projects.delete': true,
          'content.publish': true,
          'content.changeStatus': true,
          'content.archive': true,
          'content.restore': true,
        },
      },
    });
  });

  it('authorizes mutations before reading the provider item', async () => {
    prepareDefaults();
    state.authorize.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'Nicht erlaubt',
    });

    const response = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    );

    await expect(response?.json()).resolves.toEqual({
      error: 'forbidden',
      message: 'Nicht erlaubt',
    });
    expect(response?.status).toBe(403);
    expect(state.loadReferenceByContentId).toHaveBeenCalledTimes(2);
    expect(state.getGenericItem).not.toHaveBeenCalled();
  });

  it('rejects stale editor organization contexts while retaining the legacy transition', async () => {
    prepareDefaults();
    state.loadReferenceByContentId.mockResolvedValue(reference);
    state.getGenericItem.mockResolvedValue(genericItem);
    state.loadCore.mockResolvedValue(core);
    state.updateGenericItem.mockResolvedValue(genericItem);

    const stale = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-SVA-Context-Binding': 'v1.stale-context',
        },
        body: JSON.stringify(input),
      })
    );
    expect(stale?.status).toBe(409);
    await expect(stale?.json()).resolves.toMatchObject({
      error: 'stale_mainserver_context',
    });
    expect(state.getGenericItem).not.toHaveBeenCalled();

    const missingV2Binding = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-SVA-Mainserver-Contract-Version': '2',
        },
        body: JSON.stringify(input),
      })
    );
    expect(missingV2Binding?.status).toBe(409);
    await expect(missingV2Binding?.json()).resolves.toMatchObject({
      error: 'stale_mainserver_context',
    });

    const currentContextBinding = createMainserverContextBinding({
      user: { id: ctx.user.id, instanceId: ctx.user.instanceId },
      activeOrganizationId: ctx.activeOrganizationId,
    });
    const current = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-SVA-Mainserver-Contract-Version': '2',
          'X-SVA-Context-Binding': currentContextBinding,
        },
        body: JSON.stringify(input),
      })
    );
    expect(current?.status).toBe(200);

    const legacy = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    );
    expect(legacy?.status).toBe(200);
  });

  it('pre-reads again with the newly selected personal principal before updating', async () => {
    prepareDefaults();
    state.resolveMutationPrincipalContext.mockResolvedValueOnce({
      ok: true,
      context: {
        version: 1,
        instanceId: 'tenant-1',
        actorAccountId: accountId,
        keycloakSubject: 'subject-1',
        activeOrganizationId: organizationId,
        actingPrincipalType: 'user',
        actingPrincipalId: accountId,
        credentialSource: 'user',
        credentialFingerprint: 'b'.repeat(64),
      },
    });
    state.loadReferenceByContentId.mockResolvedValue(reference);
    state.getGenericItem.mockResolvedValue(genericItem);
    state.loadCore.mockResolvedValue(core);
    state.updateGenericItem.mockResolvedValue(genericItem);

    const response = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-SVA-Acting-Principal-Type': 'user',
        },
        body: JSON.stringify(input),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.getGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({
        genericItemId: 'external-1',
        actingPrincipalType: 'user',
        credentialFingerprint: 'b'.repeat(64),
      })
    );
    expect(state.updateGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({
        actingPrincipalType: 'user',
        credentialFingerprint: 'b'.repeat(64),
      })
    );
  });

  it('fails closed before create side effects when authorization or validation fails', async () => {
    prepareDefaults();
    state.authorize.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'Nicht erlaubt',
    });

    const forbidden = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'operation-1' },
        body: JSON.stringify(input),
      })
    );

    expect(forbidden?.status).toBe(403);
    expect(forbidden?.headers.get('X-SVA-Mutation-Outcome')).toBe('not_applied');
    expect(state.resolveMutationPrincipalContext).not.toHaveBeenCalled();
    expect(state.reserveIdempotency).not.toHaveBeenCalled();
    expect(state.createGenericItem).not.toHaveBeenCalled();

    vi.clearAllMocks();
    prepareDefaults();
    const invalid = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'operation-2' },
        body: JSON.stringify({ ...input, title: ' ' }),
      })
    );

    expect(invalid?.status).toBe(400);
    expect(state.resolveActorInfo).toHaveBeenCalledTimes(1);
    expect(state.reserveIdempotency).not.toHaveBeenCalled();
    expect(state.createGenericItem).not.toHaveBeenCalled();
  });

  it('creates local core and stable external reference before binding the provider result', async () => {
    prepareDefaults();
    state.loadReferenceByOperation.mockResolvedValue(undefined);
    state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
    state.prepareExternalContent.mockResolvedValue({
      contentId,
      reference: { ...reference, sourceEntityId: undefined, reconciliationStatus: 'pending' },
    });
    state.loadCore.mockResolvedValue(core);
    state.createGenericItem.mockResolvedValue({
      ...genericItem,
      dataProvider: { id: 'dp-org-1', name: 'Gemeinde' },
    });
    state.bindReference.mockResolvedValue(reference);

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json', 'Idempotency-Key': 'operation-1',
          'X-SVA-Operation-Id': 'journal-create-1',
        },
        body: JSON.stringify(input),
      })
    );

    expect(response?.status).toBe(201);
    expect(state.listGenericItems).not.toHaveBeenCalled();
    expect(state.prepareExternalContent).toHaveBeenCalledWith(
      expect.objectContaining({
        contentType: 'projects.project',
        operationExternalId: 'operation-1',
        status: 'published',
      })
    );
    expect(state.createGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({
        genericItem: expect.objectContaining({
          genericType: 'FeaturedProject',
          externalId: 'operation-1',
          visible: true,
        }),
      })
    );
    expect(state.recordMainserverDataProviderObservation).toHaveBeenCalledTimes(1);
    expect(state.changeVisibility).toHaveBeenCalledWith(
      expect.objectContaining({ genericItemId: 'external-1', visible: true })
    );
    expect(state.bindReference).toHaveBeenCalledWith(
      expect.objectContaining({ sourceEntityId: 'external-1' })
    );
    expect(state.completeIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'COMPLETED' })
    );
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledTimes(1);
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        operationExternalId: 'journal-create-1',
        completedSteps: expect.arrayContaining(['project_core_updated']),
      })
    );
    expect(state.createGenericItem.mock.invocationCallOrder[0]!).toBeLessThan(
      state.recordMainserverDataProviderObservation.mock.invocationCallOrder[0]!
    );
    expect(state.recordMainserverDataProviderObservation.mock.invocationCallOrder[0]!).toBeLessThan(
      state.changeVisibility.mock.invocationCallOrder[0]!
    );
    expect(state.changeVisibility.mock.invocationCallOrder[0]!).toBeLessThan(
      state.prepareExternalContent.mock.invocationCallOrder[0]!
    );
    expect(state.prepareExternalContent.mock.invocationCallOrder[0]!).toBeLessThan(
      state.bindReference.mock.invocationCallOrder[0]!
    );
    expect(state.bindReference.mock.invocationCallOrder[0]!).toBeLessThan(
      state.finalizeMainserverMutationJournal.mock.invocationCallOrder[0]!
    );
    expect(state.finalizeMainserverMutationJournal.mock.invocationCallOrder[0]!).toBeLessThan(
      state.completeIdempotency.mock.invocationCallOrder[0]!
    );
  });

  it('uses the resolved organization principal independently of a legacy request author', async () => {
    prepareDefaults();
    state.authorize.mockResolvedValue({
      ok: true,
      actor: { instanceId: 'tenant-1', keycloakSubject: 'subject-1' },
      permissions: [],
    });
    state.loadReferenceByOperation.mockResolvedValue(undefined);
    state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
    state.prepareExternalContent.mockResolvedValue({
      contentId,
      reference: { ...reference, sourceEntityId: undefined, reconciliationStatus: 'pending' },
    });
    state.loadCore.mockResolvedValue({ ...core, status: 'draft', publishedAt: undefined });
    state.createGenericItem.mockResolvedValue({ ...genericItem, visible: false });
    state.bindReference.mockResolvedValue(reference);

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'operation-draft' },
        body: JSON.stringify({
          ...input,
          status: 'draft',
          author: { type: 'person', id: accountId, displayName: 'Redaktion' },
        }),
      })
    );

    expect(response?.status).toBe(201);
    expect(state.prepareExternalContent).toHaveBeenCalledWith(
      expect.objectContaining({
        authorDisplayMode: 'organization',
        organizationId,
        status: 'draft',
      })
    );
    const createdItem = state.createGenericItem.mock.calls[0]?.[0]?.genericItem;
    expect(createdItem).not.toHaveProperty('author');
    expect(createdItem?.payload).not.toHaveProperty('author');
    expect(state.changeVisibility).toHaveBeenCalledWith(
      expect.objectContaining({ visible: false })
    );
  });

  it('reports unknown provider results without requiring local reconciliation state', async () => {
    prepareDefaults();
    state.loadReferenceByOperation.mockResolvedValue(undefined);
    state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
    state.prepareExternalContent.mockResolvedValue({
      contentId,
      reference: { ...reference, sourceEntityId: undefined, reconciliationStatus: 'pending' },
    });
    state.loadCore.mockResolvedValue(core);
    state.createGenericItem.mockRejectedValue(new Error('connection_lost'));

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'operation-1' },
        body: JSON.stringify(input),
      })
    );

    expect(response?.status).toBe(500);
    expect(state.updateReconciliation).not.toHaveBeenCalled();
    expect(state.completeIdempotency).not.toHaveBeenCalled();
    expect(state.changeVisibility).not.toHaveBeenCalled();
    expect(state.prepareExternalContent).not.toHaveBeenCalled();
    expect(state.deleteGenericItem).not.toHaveBeenCalled();
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalled();
  });

  it('does not invent a provider rollback when visibility fails after create', async () => {
    prepareDefaults();
    state.loadReferenceByOperation.mockResolvedValue(undefined);
    state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
    state.createGenericItem.mockResolvedValue(genericItem);
    state.changeVisibility.mockRejectedValue(new Error('visibility_lost'));

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'operation-1' },
        body: JSON.stringify(input),
      })
    );

    expect(response?.status).toBe(500);
    expect(state.createGenericItem).toHaveBeenCalledTimes(1);
    expect(state.changeVisibility).toHaveBeenCalledTimes(1);
    expect(state.prepareExternalContent).not.toHaveBeenCalled();
    expect(state.bindReference).not.toHaveBeenCalled();
    expect(state.deleteGenericItem).not.toHaveBeenCalled();
    expect(state.completeIdempotency).not.toHaveBeenCalled();
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalled();
  });

  it('read-merges hidden fields on serialized updates and physically deletes the GenericItem', async () => {
    prepareDefaults();
    state.loadReferenceByContentId.mockResolvedValue(reference);
    state.getGenericItem.mockResolvedValue(genericItem);
    state.loadCore.mockResolvedValue(core);
    state.updateGenericItem.mockResolvedValue(genericItem);

    const updateResponse = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    );
    expect(updateResponse?.status).toBe(200);
    expect(state.withLock).toHaveBeenCalled();
    expect(state.updateCore).toHaveBeenCalledWith(
      expect.objectContaining({ contentId, status: 'published' })
    );
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({ completedSteps: expect.arrayContaining(['project_core_updated']) })
    );
    const visibilityCallsAfterUpdate = state.changeVisibility.mock.calls.length;

    const deleteResponse = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, { method: 'DELETE' })
    );
    expect(deleteResponse?.status).toBe(200);
    expect(state.deleteGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({ genericItemId: 'external-1' })
    );
    expect(state.changeVisibility).toHaveBeenCalledTimes(visibilityCallsAfterUpdate);
  });

  it('updates the canonical project Core when PATCH addresses the provider ID', async () => {
    prepareDefaults();
    state.loadReferenceByContentId.mockResolvedValue(undefined);
    state.loadReferenceBySourceEntity.mockResolvedValue(reference);
    state.loadCore.mockResolvedValue(core);
    state.getGenericItem.mockResolvedValue(genericItem);
    state.updateGenericItem.mockResolvedValue(genericItem);

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects/external-1', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    );
    expect(response?.status).toBe(200);
    expect(state.loadReferenceBySourceEntity).toHaveBeenCalledWith(expect.objectContaining({
      sourceEntityId: 'external-1',
    }));
    expect(state.updateCore).toHaveBeenCalledWith(expect.objectContaining({ contentId }));
  });

  it('stops a provider-ID PATCH when the local reference lookup fails', async () => {
    prepareDefaults();
    state.loadReferenceByContentId.mockResolvedValue(undefined);
    state.loadReferenceBySourceEntity.mockRejectedValue(new Error('database_lost'));

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects/external-1', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    );

    expect(response?.status).toBe(500);
    expect(state.getGenericItem).not.toHaveBeenCalled();
    expect(state.updateGenericItem).not.toHaveBeenCalled();
    expect(state.finalizeMainserverMutationJournal).not.toHaveBeenCalled();
  });

  it('updates the canonical project Core when PATCH addresses a separate legacy Core ID', async () => {
    prepareDefaults();
    const legacyContentId = '55555555-5555-4555-8555-555555555555';
    const legacyReference = {
      ...reference, id: '66666666-6666-4666-8666-666666666666',
      contentId: legacyContentId, sourceEntityType: 'projects.project',
    };
    state.loadReferenceByContentId
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(legacyReference);
    state.loadReferenceBySourceEntity.mockResolvedValue(reference);
    state.loadCore.mockResolvedValue(core);
    state.getGenericItem.mockResolvedValue(genericItem);
    state.updateGenericItem.mockResolvedValue(genericItem);

    const response = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${legacyContentId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.loadReferenceBySourceEntity).toHaveBeenCalledWith(expect.objectContaining({
      sourceEntityId: genericItem.id,
    }));
    expect(state.updateCore).toHaveBeenCalledWith(expect.objectContaining({ contentId }));
    expect(state.updateCore).not.toHaveBeenCalledWith(expect.objectContaining({
      contentId: legacyContentId,
    }));
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({ completedSteps: expect.arrayContaining(['project_core_updated']) })
    );
  });

  it('updates and physically deletes externally created Mainserver projects without a local core', async () => {
    prepareDefaults();
    state.loadReferenceByContentId.mockResolvedValue(undefined);
    state.getGenericItem.mockResolvedValue(genericItem);
    state.updateGenericItem.mockResolvedValue(genericItem);

    const updateResponse = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects/external-1', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    );

    expect(updateResponse?.status).toBe(200);
    expect(state.updateGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({ genericItemId: 'external-1' })
    );
    expect(state.loadCore).not.toHaveBeenCalled();
    expect(state.updateCore).not.toHaveBeenCalled();
    expect(state.withLock).toHaveBeenCalledWith(
      expect.objectContaining({ referenceId: 'external-1' })
    );

    const deleteResponse = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects/external-1', { method: 'DELETE' })
    );

    expect(deleteResponse?.status).toBe(200);
    await expect(deleteResponse?.json()).resolves.toEqual({ data: { id: 'external-1' } });
    expect(state.deleteGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({ genericItemId: 'external-1' })
    );
  });

  it('returns null for unrelated paths and rejects unsupported methods', async () => {
    prepareDefaults();

    await expect(
      dispatchSvaMainserverProjectsRequest(request('/api/v1/mainserver/news'))
    ).resolves.toBeNull();

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', { method: 'PUT' })
    );
    expect(response?.status).toBe(405);
  });

  it('loads a project detail regardless of payload markers and enforces missing and unauthorized contexts', async () => {
    prepareDefaults();
    state.loadCore.mockResolvedValue(core);
    state.loadReferenceByContentId.mockResolvedValue(reference);
    state.getGenericItem.mockResolvedValue(genericItem);

    const success = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`)
    );
    expect(success?.status).toBe(200);
    expect(success?.headers.get('x-sva-context-binding')).toMatch(/^v1\.[A-Za-z0-9_-]+$/);
    await expect(success?.json()).resolves.toMatchObject({
      data: {
        author: {
          type: 'organization',
          id: 'mainserver:external-1',
          displayName: 'Gemeinde',
        },
      },
    });

    state.loadReferenceByContentId.mockResolvedValueOnce(undefined);
    state.getGenericItem.mockRejectedValueOnce(
      new SvaMainserverError({ code: 'not_found', message: 'missing', statusCode: 404 })
    );
    const missing = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects/missing-external-id')
    );
    expect(missing?.status).toBe(404);

    state.loadReferenceByContentId.mockResolvedValueOnce(undefined);
    state.getGenericItem.mockRejectedValueOnce(
      new SvaMainserverError({ code: 'network_error', message: 'offline', statusCode: 503 })
    );
    const unavailable = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects/existing-but-unavailable')
    );
    expect(unavailable?.status).toBe(503);

    state.getGenericItem.mockResolvedValueOnce({
      ...genericItem,
      payload: { ...genericItem.payload, deleted: true },
    });
    const legacyPayloadMarker = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`)
    );
    expect(legacyPayloadMarker?.status).toBe(200);

    state.authorize.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'Nicht erlaubt',
    });
    const forbidden = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects')
    );
    expect(forbidden?.status).toBe(403);
  });

  it.each([true, false])(
    'checks projects.read against the current DataProvider without a local core (%s)',
    async (allowed) => {
      prepareDefaults();
      state.getGenericItem.mockResolvedValue({
        ...genericItem,
        dataProvider: { id: 'dp-current', name: 'Current provider' },
      });
      state.authorizeMainserverDataProviderAccess.mockImplementation(async ({ action }) => ({
        allowed: action === 'projects.read' ? allowed : true,
        authorizationMode: 'exact',
      }));

      const response = await dispatchSvaMainserverProjectsRequest(
        request('/api/v1/mainserver/projects/external-1', {
          headers: { 'X-SVA-Acting-Principal-Type': 'organization' },
        })
      );

      expect(state.getGenericItem).toHaveBeenCalledWith(
        expect.objectContaining({ actingPrincipalType: 'organization', genericItemId: 'external-1' })
      );
      expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'projects.read',
          dataProviderId: 'dp-current',
          forceExactScopeAuthorization: true,
        })
      );
      expect(response?.status).toBe(allowed ? 200 : 403);
      const body = await response?.json();
      if (allowed) {
        expect(body).toMatchObject({
          data: { id: 'external-1' },
          meta: { access: { 'projects.read': true } },
        });
      } else {
        expect(body).not.toHaveProperty('data');
      }
    }
  );

  it('preserves a temporary credential resolution failure on explicit project reads', async () => {
    prepareDefaults();
    state.resolveMutationPrincipalContext.mockResolvedValueOnce({
      ok: false,
      status: 'database_unavailable',
    });

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects/external-1', {
        headers: { 'X-SVA-Acting-Principal-Type': 'organization' },
      })
    );

    expect(response?.status).toBe(503);
    await expect(response?.json()).resolves.toMatchObject({ error: 'database_unavailable' });
    expect(state.getGenericItem).not.toHaveBeenCalled();
  });

  it.each(['database_unavailable', 'identity_provider_unavailable'])(
    'preserves a temporary %s failure in the project read scope check',
    async (reason) => {
      prepareDefaults();
      state.getGenericItem.mockResolvedValue(genericItem);
      state.authorizeMainserverDataProviderAccess.mockImplementation(async ({ action }) => ({
        allowed: action !== 'projects.read',
        authorizationMode: 'exact',
        reason: action === 'projects.read' ? reason : 'allowed',
      }));

      const response = await dispatchSvaMainserverProjectsRequest(
        request('/api/v1/mainserver/projects/external-1', {
          headers: { 'X-SVA-Acting-Principal-Type': 'organization' },
        })
      );

      expect(response?.status).toBe(503);
      const body = await response?.json();
      expect(body).toMatchObject({ error: reason });
      expect(body).not.toHaveProperty('data');
    }
  );

  it('rejects non-project provider records but reads incomplete existing projects', async () => {
    prepareDefaults();
    state.loadCore.mockResolvedValue(core);
    state.loadReferenceByContentId.mockResolvedValue(reference);
    state.getGenericItem.mockResolvedValueOnce({ ...genericItem, genericType: 'PROJECT' });

    const wrongType = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`)
    );
    expect(wrongType?.status).toBe(404);

    state.getGenericItem.mockResolvedValueOnce({ ...genericItem, title: '' });
    const invalidProjection = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`)
    );
    expect(invalidProjection?.status).toBe(200);
    expect(await invalidProjection?.json()).toEqual(
      expect.objectContaining({ data: expect.objectContaining({ title: '' }) })
    );
  });

  it('handles create preconditions, replays and conflicts without provider mutations', async () => {
    prepareDefaults();
    state.validateCsrf.mockReturnValueOnce(new Response(null, { status: 403 }));
    expect(
      (
        await dispatchSvaMainserverProjectsRequest(
          request('/api/v1/mainserver/projects', { method: 'POST', body: JSON.stringify(input) })
        )
      )?.status
    ).toBe(403);

    expect(
      (
        await dispatchSvaMainserverProjectsRequest(
          request('/api/v1/mainserver/projects', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
          })
        )
      )?.status
    ).toBe(400);

    state.loadReferenceByOperation.mockResolvedValue(undefined);
    state.reserveIdempotency.mockResolvedValueOnce({
      status: 'replay',
      responseBody: { data: { id: contentId } },
      responseStatus: 201,
    });
    const replay = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'operation-1' },
        body: JSON.stringify(input),
      })
    );
    expect(replay?.status).toBe(201);

    state.reserveIdempotency.mockResolvedValueOnce({ status: 'conflict', message: 'already used' });
    const conflict = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'operation-1' },
        body: JSON.stringify(input),
      })
    );
    expect(conflict?.status).toBe(409);
    expect(state.createGenericItem).not.toHaveBeenCalled();
  });

  it('repairs a previously prepared create by its stable external id', async () => {
    prepareDefaults();
    state.loadReferenceByOperation.mockResolvedValue({ ...reference, sourceEntityId: undefined });
    state.loadCore.mockResolvedValue(core);
    state.bindReference.mockResolvedValue(reference);
    state.listGenericItems.mockResolvedValue({
      data: [genericItem],
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'operation-1' },
        body: JSON.stringify(input),
      })
    );

    expect(response?.status).toBe(201);
    expect(state.createGenericItem).not.toHaveBeenCalled();
    expect(state.bindReference).toHaveBeenCalledWith(
      expect.objectContaining({ referenceId, sourceEntityId: 'external-1' })
    );
    expect(state.completeIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'COMPLETED', responseStatus: 201 })
    );
  });

  it('continues a prepared create without reserving idempotency when no provider item exists', async () => {
    prepareDefaults();
    state.loadReferenceByOperation.mockResolvedValue({
      ...reference,
      sourceEntityId: undefined,
      reconciliationStatus: 'pending',
    });
    state.listGenericItems.mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });
    state.reserveIdempotency.mockResolvedValue({
      status: 'replay',
      responseBody: { data: { id: 'replayed-project' } },
      responseStatus: 201,
    });
    state.createGenericItem.mockResolvedValue(genericItem);
    state.bindReference.mockResolvedValue(reference);

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'operation-1' },
        body: JSON.stringify(input),
      })
    );

    expect(response?.status).toBe(201);
    expect(state.reserveIdempotency).not.toHaveBeenCalled();
    expect(state.createGenericItem).toHaveBeenCalledTimes(1);
    expect(state.prepareExternalContent).not.toHaveBeenCalled();
    expect(state.bindReference).toHaveBeenCalledWith(
      expect.objectContaining({ referenceId, sourceEntityId: 'external-1' })
    );
  });

  it('replays the completed create without recreating a physically deleted project', async () => {
    prepareDefaults();
    state.loadReferenceByOperation.mockResolvedValue(reference);
    state.getGenericItem.mockRejectedValue(
      new SvaMainserverError({
        code: 'not_found',
        message: 'GenericItem wurde nicht gefunden.',
        statusCode: 404,
      })
    );
    state.reserveIdempotency.mockResolvedValue({
      status: 'replay',
      responseBody: { data: { id: contentId } },
      responseStatus: 201,
    });

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'operation-1' },
        body: JSON.stringify(input),
      })
    );

    expect(response?.status).toBe(201);
    await expect(response?.json()).resolves.toEqual({ data: { id: contentId } });
    expect(state.reserveIdempotency).toHaveBeenCalledTimes(1);
    expect(state.createGenericItem).not.toHaveBeenCalled();
    expect(state.bindReference).not.toHaveBeenCalled();
  });

  it('completes a new reservation when a deleted project idempotency record expired', async () => {
    prepareDefaults();
    state.loadReferenceByOperation.mockResolvedValue(reference);
    state.getGenericItem.mockRejectedValue(
      new SvaMainserverError({
        code: 'not_found',
        message: 'GenericItem wurde nicht gefunden.',
        statusCode: 404,
      })
    );
    state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'operation-1' },
        body: JSON.stringify(input),
      })
    );

    expect(response?.status).toBe(409);
    expect(state.completeIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: 'operation-1',
        responseStatus: 409,
        status: 'FAILED',
      })
    );
    expect(state.createGenericItem).not.toHaveBeenCalled();
  });

  it('preserves provider create success when local create follow-up is unavailable', async () => {
    prepareDefaults();
    state.loadReferenceByOperation.mockResolvedValue(undefined);
    state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
    state.prepareExternalContent.mockRejectedValue(new Error('database_lost'));
    state.createGenericItem.mockResolvedValue({
      ...genericItem,
      dataProvider: { id: 'dp-org-1', name: 'Gemeinde' },
    });
    state.changeVisibility.mockResolvedValue(undefined);

    const response = await dispatchSvaMainserverProjectsRequest(
      request('/api/v1/mainserver/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'operation-1' },
        body: JSON.stringify(input),
      })
    );

    expect(response?.status).toBe(201);
    await expect(response?.json()).resolves.not.toHaveProperty('meta');
    expect(state.completeIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'COMPLETED',
        responseStatus: 201,
      })
    );
    expect(state.loggerWarn).toHaveBeenCalledWith(
      'Project local follow-up failed after provider create',
      expect.objectContaining({ operation: 'mainserver_projects_local_follow_up' })
    );
    expect(state.deleteGenericItem).not.toHaveBeenCalled();
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        reconciliationStatus: 'reconciliation_required',
        completedSteps: expect.not.arrayContaining(['project_core_updated']),
      })
    );
    expect(state.finalizeMainserverMutationJournal.mock.invocationCallOrder[0]).toBeLessThan(
      state.completeIdempotency.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY
    );
  });

  it('ignores legacy author claims and preserves provider success across local finalize failures', async () => {
    prepareDefaults();
    state.loadReferenceByContentId.mockResolvedValue(reference);
    state.getGenericItem.mockResolvedValue(genericItem);
    state.loadCore.mockResolvedValue(core);
    state.updateGenericItem.mockResolvedValue(genericItem);
    state.updateCore.mockRejectedValue(new Error('database_lost'));

    const update = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...input,
          author: { type: 'person', id: 'different-person', displayName: 'Fremd' },
        }),
      })
    );
    expect(update?.status).toBe(200);
    const updatedItem = state.updateGenericItem.mock.calls[0]?.[0]?.genericItem;
    expect(updatedItem).toHaveProperty('author', 'Gemeinde');
    expect(updatedItem?.payload).not.toHaveProperty('author');
    expect(state.updateReconciliation).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'reconciliation_required',
        errorCode: 'local_finalize_failed',
      })
    );
    expect(state.loggerWarn).toHaveBeenCalledWith(
      'Project local follow-up failed after provider update',
      expect.objectContaining({ operation: 'mainserver_projects_local_follow_up' })
    );

    state.updateCore.mockResolvedValue(undefined);
    state.deleteGenericItem.mockRejectedValueOnce(new Error('provider_lost'));
    const deletion = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, { method: 'DELETE' })
    );
    expect(deletion?.status).toBe(500);
    expect(state.updateReconciliation).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'reconciliation_required',
        errorCode: 'provider_delete_failed',
      })
    );
  });

  it('leaves provider PATCH reconciliation open when its referenced Core cannot be read', async () => {
    prepareDefaults();
    state.loadReferenceByContentId.mockResolvedValue(reference);
    state.loadCore.mockRejectedValue(new Error('database_lost'));
    state.getGenericItem.mockResolvedValue(genericItem);
    state.updateGenericItem.mockResolvedValue(genericItem);

    const response = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateGenericItem).toHaveBeenCalledOnce();
    expect(state.updateCore).not.toHaveBeenCalled();
    expect(state.updateReconciliation).toHaveBeenCalledWith(expect.objectContaining({
      status: 'reconciliation_required', errorCode: 'local_finalize_failed',
    }));
    expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        providerOutcome: 'succeeded', reconciliationStatus: 'reconciliation_required',
        completedSteps: expect.not.arrayContaining(['project_core_updated']),
      })
    );
  });

  it('preserves provider-only author metadata and never updates a foreign local content core', async () => {
    prepareDefaults();
    state.loadReferenceByContentId.mockResolvedValue(reference);
    state.getGenericItem.mockResolvedValue(genericItem);
    state.loadCore.mockResolvedValue({ ...core, contentType: 'news.article' });
    state.updateGenericItem.mockResolvedValue(genericItem);

    const response = await dispatchSvaMainserverProjectsRequest(
      request(`/api/v1/mainserver/projects/${contentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...input,
          author: {
            type: 'organization',
            id: `mainserver:${genericItem.id}`,
            displayName: 'Gemeinde',
          },
        }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateGenericItem).toHaveBeenCalledWith(
      expect.objectContaining({
        genericItem: expect.objectContaining({
          author: 'Gemeinde',
        }),
      })
    );
    const updatedItem = state.updateGenericItem.mock.calls[0]?.[0]?.genericItem;
    expect(updatedItem?.payload).not.toHaveProperty('author');
    expect(state.updateCore).not.toHaveBeenCalled();
  });
});
