import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  authorize: vi.fn(),
  mode: vi.fn(),
  moduleAccess: vi.fn(),
  list: vi.fn(),
  detail: vi.fn(),
  findToursSharingStops: vi.fn(),
  validateCsrf: vi.fn(),
  resolveMutationActor: vi.fn(),
  create: vi.fn(),
  editorRead: vi.fn(),
  update: vi.fn(),
  resolveResourceActor: vi.fn(),
  resolveResourceAccess: vi.fn(),
  capability: vi.fn(),
  authorizeExisting: vi.fn(),
  resolveLifecycleAccess: vi.fn(),
  execute: vi.fn(),
  finalize: vi.fn(),
  finalizeFailure: vi.fn(),
}));

vi.mock('@sva/auth-runtime/server', async (original) => ({
  resolveMainserverEditorialPrincipals: (
    await original<typeof import('@sva/auth-runtime/server')>()
  ).resolveMainserverEditorialPrincipals,
  authorizeContentPrimitiveForUser: state.authorize,
  readMainserverScopeResolverMode: state.mode,
  readConfiguredPluginTenantAccess: state.moduleAccess,
  validateCsrf: state.validateCsrf,
  withAuthenticatedUser: (_request: Request, respond: (ctx: unknown) => Promise<Response>) =>
    respond({ user: { id: 'user', instanceId: 'tenant' } }),
}));
vi.mock('./service-internals/service-context.js', () => ({
  createServiceContext: () => ({
    loadValidatedInstanceConfig: async () => ({}),
    executeGraphqlWithConfig: state.execute,
  }),
}));
vi.mock('./tour-reads.js', () => ({ createTourReads: () => state }));
vi.mock('./mutation-principal-actor.js', () => ({
  resolveMainserverResourceActorOrResponse: state.resolveResourceActor,
}));
vi.mock('./mutation-principal.js', () => ({
  authorizeMainserverExistingContent: state.authorizeExisting,
  resolveMainserverResourceAccess: state.resolveLifecycleAccess,
  finalizeMainserverMutation: state.finalize,
  finalizeMainserverMutationFailure: state.finalizeFailure,
  resolveMainserverMutationActor: state.resolveMutationActor,
  resolveMainserverResourceActor: state.resolveResourceActor,
}));
vi.mock('./tour-create.js', () => ({ handleTourCreate: state.create }));
vi.mock('./tour-editor.js', () => ({
  createTourEditor: () => ({ read: state.editorRead }),
  handleTourUpdate: state.update,
  hasExactTourEditorAccess: state.resolveResourceAccess,
}));
vi.mock('./mainserver-mutation-capabilities.js', () => ({
  isMainserverMutationCapabilityEnabled: state.capability,
}));

import { dispatchSvaMainserverToursRequest } from './tours-route.js';

const request = (path = '', method = 'GET') =>
  new Request(`https://studio.test/api/v1/mainserver/tours${path}`, { method });
const actor = { instanceId: 'tenant', keycloakSubject: 'user' };

beforeEach(() => {
  vi.resetAllMocks();
  state.mode.mockReturnValue('shadow');
  state.authorize.mockResolvedValue({ ok: true, actor });
  state.moduleAccess.mockResolvedValue({ allowed: true });
  state.capability.mockReturnValue(false);
});

describe('Studio tour read routes', () => {
  it('rejects the retired Tours collection GET', async () => {
    expect((await dispatchSvaMainserverToursRequest(request()))?.status).toBe(405);
  });

  it('checks permissions and effective module state before provider calls', async () => {
    state.authorize.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'Forbidden',
    });
    expect((await dispatchSvaMainserverToursRequest(request('/1')))?.status).toBe(403);
    expect(state.authorize).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'tours.read', resource: { contentType: 'tours.tour' } })
    );
    state.moduleAccess.mockResolvedValueOnce({ allowed: false });
    expect((await dispatchSvaMainserverToursRequest(request('/1')))?.status).toBe(403);
    expect(state.moduleAccess).toHaveBeenCalledWith(actor.instanceId, 'tours');
    expect(state.detail).not.toHaveBeenCalled();
    expect(state.list).not.toHaveBeenCalled();
  });

  it('uses a verified read scope without requiring the author selector', async () => {
    state.mode.mockReturnValue('automatic');
    state.authorize.mockResolvedValue({ ok: true, actor: { ...actor, organizationId: 'org' } });
    state.resolveResourceActor.mockImplementation(async ({ request }) => ({
      ...actor,
      actingPrincipalType: request.headers.get('x-sva-acting-principal-type'),
    }));
    state.detail
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: '1', dataProvider: { id: 'dp-user' } });
    state.resolveLifecycleAccess.mockResolvedValue({ 'tours.read': true });
    expect((await dispatchSvaMainserverToursRequest(request('/1')))?.status).toBe(200);
    expect(state.detail).toHaveBeenNthCalledWith(2, { ...actor, actingPrincipalType: 'user' }, '1');
    expect(state.resolveLifecycleAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        forceExactScopeActions: ['tours.read'],
        item: { id: '1', dataProvider: { id: 'dp-user' } },
      })
    );
    state.detail.mockResolvedValue({ id: '2', dataProvider: { id: 'foreign' } });
    state.resolveLifecycleAccess.mockResolvedValue({ 'tours.read': false });
    expect((await dispatchSvaMainserverToursRequest(request('/2')))?.status).toBe(403);
  });

  it('never retries a denied explicit source in automatic mode', async () => {
    state.mode.mockReturnValue('automatic');
    state.authorize.mockResolvedValue({ ok: true, actor: { ...actor, organizationId: 'org' } });
    state.resolveResourceActor.mockResolvedValue(new Response(null, { status: 403 }));
    const input = request('/1');
    input.headers.set('x-sva-acting-principal-type', 'user');
    expect((await dispatchSvaMainserverToursRequest(input))?.status).toBe(403);
    expect(state.resolveResourceActor).toHaveBeenCalledOnce();
    expect(state.detail).not.toHaveBeenCalled();
  });

  it.each([
    ['shadow', undefined, 'user'],
    ['compatibility', 'org', 'organization'],
    ['shadow', 'org', 'user'],
  ] as const)(
    'supplies a concrete default principal in %s mode',
    async (mode, organizationId, expected) => {
      state.mode.mockReturnValue(mode);
      state.authorize.mockResolvedValue({ ok: true, actor: { ...actor, organizationId } });
      state.resolveResourceActor.mockImplementation(
        async ({ request, useDefaultReadPrincipal }) => {
          expect(request.headers.has('x-sva-acting-principal-type')).toBe(false);
          return useDefaultReadPrincipal ? { ...actor, actingPrincipalType: expected } : undefined;
        }
      );
      state.detail.mockResolvedValue({ id: '1', dataProvider: { id: 'dp' } });
      state.resolveLifecycleAccess.mockResolvedValue({ 'tours.read': true });
      expect((await dispatchSvaMainserverToursRequest(request('/1')))?.status).toBe(200);
      expect(state.detail).toHaveBeenCalledExactlyOnceWith(
        { ...actor, actingPrincipalType: expected },
        '1'
      );
    }
  );

  it('uses the active context for detail without a selected author', async () => {
    state.authorize.mockResolvedValue({ ok: true, actor: { ...actor, organizationId: 'org' } });
    const connection = {
      ...actor,
      activeOrganizationId: 'org',
      actingPrincipalType: 'organization',
    };
    state.resolveResourceActor.mockResolvedValueOnce(connection);
    state.detail.mockResolvedValue(null);
    expect((await dispatchSvaMainserverToursRequest(request('/1')))?.status).toBe(404);
    expect(state.detail).toHaveBeenCalledWith(connection, '1');
  });

  it('uses the authorized selected principal for detail and does not fall back when denied', async () => {
    const input = request('/1');
    input.headers.set('x-sva-acting-principal-type', 'user');
    const personalActor = { ...actor, activeOrganizationId: 'org', actingPrincipalType: 'user' };
    state.authorize.mockResolvedValue({ ok: true, actor: { ...actor, organizationId: 'org' } });
    state.resolveResourceActor
      .mockResolvedValueOnce(personalActor)
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    state.resolveLifecycleAccess.mockResolvedValue({ 'tours.read': true });
    state.detail.mockResolvedValue({ id: '1' });

    expect((await dispatchSvaMainserverToursRequest(input))?.status).toBe(200);
    expect(state.detail).toHaveBeenCalledWith(personalActor, '1');
    expect((await dispatchSvaMainserverToursRequest(input))?.status).toBe(403);
    expect(state.detail).toHaveBeenCalledOnce();
  });

  it('checks read scope even in shadow mode', async () => {
    state.resolveResourceActor.mockResolvedValue(actor);
    state.detail.mockResolvedValue({ id: '1', dataProvider: { id: 'foreign' } });
    state.resolveLifecycleAccess.mockResolvedValue({ 'tours.read': false });
    expect((await dispatchSvaMainserverToursRequest(request('/1')))?.status).toBe(403);
  });

  it('uses personal credentials without an organization and rejects edits', async () => {
    state.resolveResourceActor.mockResolvedValueOnce({ ...actor, actingPrincipalType: 'user' });
    state.resolveLifecycleAccess.mockResolvedValue({ 'tours.read': true });
    state.detail.mockResolvedValue({ id: '1' });
    expect((await dispatchSvaMainserverToursRequest(request('/1')))?.status).toBe(200);
    expect(state.detail).toHaveBeenCalledWith({ ...actor, actingPrincipalType: 'user' }, '1');
    expect((await dispatchSvaMainserverToursRequest(request('/1', 'PATCH')))?.status).toBe(503);
    expect(state.list).not.toHaveBeenCalled();
  });

  it('applies create authorization, module activation and CSRF before resolving a write principal', async () => {
    state.validateCsrf.mockReturnValueOnce('csrf');
    const createRequest = request('', 'POST');
    expect((await dispatchSvaMainserverToursRequest(createRequest))?.status).toBe(403);
    expect(state.authorize).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'tours.create' })
    );
    expect(state.resolveMutationActor).not.toHaveBeenCalled();
    state.resolveMutationActor.mockResolvedValue(actor);
    state.create.mockResolvedValue(new Response(null, { status: 201 }));
    expect((await dispatchSvaMainserverToursRequest(createRequest))?.status).toBe(201);
    expect(state.create).toHaveBeenCalledOnce();
  });
});

describe('Studio tour editor routes', () => {
  it('fails closed for editor read and update until the capability is enabled', async () => {
    expect((await dispatchSvaMainserverToursRequest(request('/1/editor')))?.status).toBe(503);
    expect((await dispatchSvaMainserverToursRequest(request('/1', 'PATCH')))?.status).toBe(503);
    expect(state.capability).toHaveBeenCalledWith('tours.update');
    expect(state.editorRead).not.toHaveBeenCalled();
    expect(state.update).not.toHaveBeenCalled();
  });

  it('returns editor data and a context binding after exact authorization for the selected principal', async () => {
    state.capability.mockReturnValue(true);
    state.authorize.mockResolvedValue({ ok: true, actor: { ...actor, organizationId: 'org' } });
    const resourceActor = {
      ...actor,
      activeOrganizationId: 'org',
      actingPrincipalType: 'user',
    };
    const data = { id: '1', revision: 'revision' };
    state.resolveResourceActor.mockResolvedValue(resourceActor);
    state.editorRead.mockResolvedValue(data);
    state.resolveResourceAccess.mockResolvedValue(true);

    const nativeRequest = request('/1/editor');
    nativeRequest.headers.set('x-sva-acting-principal-type', 'user');
    // Nitro's request inherits from Request without Undici's private state.
    const input: Request = Object.create(Request.prototype, {
      url: { value: nativeRequest.url },
      method: { value: nativeRequest.method },
      headers: { value: nativeRequest.headers },
    });
    const response = await dispatchSvaMainserverToursRequest(input);

    expect(response?.status).toBe(200);
    expect(response?.headers.get('X-SVA-Context-Binding')).toMatch(/^v1\./);
    await expect(response?.json()).resolves.toEqual({ data });
    expect(
      state.resolveResourceActor.mock.calls[0]?.[0].request.headers.get(
        'x-sva-acting-principal-type'
      )
    ).toBe('user');
    expect(state.resolveResourceAccess).toHaveBeenCalledWith(resourceActor, data);
    state.resolveResourceAccess.mockResolvedValueOnce(false);
    expect((await dispatchSvaMainserverToursRequest(input))?.status).toBe(403);
  });

  it('checks CSRF and principal authorization before updating as the selected principal', async () => {
    state.capability.mockReturnValue(true);
    const patch = request('/1', 'PATCH');
    state.validateCsrf.mockReturnValueOnce('csrf');
    expect((await dispatchSvaMainserverToursRequest(patch))?.status).toBe(403);
    expect(state.resolveMutationActor).not.toHaveBeenCalled();

    const personalActor = {
      ...actor,
      activeOrganizationId: 'org',
      actingPrincipalType: 'user',
    };
    patch.headers.set('x-sva-acting-principal-type', 'user');
    state.resolveMutationActor.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect((await dispatchSvaMainserverToursRequest(patch))?.status).toBe(403);
    expect(state.update).not.toHaveBeenCalled();

    state.resolveMutationActor.mockResolvedValueOnce(personalActor);
    state.update.mockResolvedValueOnce(Response.json({ data: { id: '1' } }));
    expect((await dispatchSvaMainserverToursRequest(patch))?.status).toBe(200);
    expect(state.authorize).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'tours.update',
        resource: { contentType: 'tours.tour', contentId: '1' },
      })
    );
    expect(state.update).toHaveBeenCalledWith(
      patch,
      personalActor,
      '1',
      expect.anything(),
      expect.objectContaining({ user: expect.anything() })
    );
  });
});

describe('Studio tour lifecycle routes', () => {
  const personalActor = { ...actor, activeOrganizationId: 'org', actingPrincipalType: 'user' };
  const existing = { id: '1', visible: false, dataProvider: { id: 'provider' }, tourStops: [] };
  const visibilityRequest = (visible: unknown) =>
    new Request('https://studio.test/api/v1/mainserver/tours/1/visibility', {
      method: 'PATCH',
      body: JSON.stringify({ visible }),
    });

  beforeEach(() => {
    state.capability.mockReturnValue(true);
    state.authorize.mockResolvedValue({ ok: true, actor: { ...actor, organizationId: 'org' } });
    state.resolveMutationActor.mockResolvedValue(personalActor);
    state.authorizeExisting.mockResolvedValue({});
    state.detail.mockResolvedValue(existing);
    state.findToursSharingStops.mockResolvedValue([]);
  });

  it.each([
    [true, 'content.publish'],
    [false, 'content.changeStatus'],
  ])('writes visibility %s once and confirms it with a fresh read', async (visible, permission) => {
    const saved = { ...existing, visible };
    state.detail
      .mockResolvedValueOnce({ ...existing, visible: !visible })
      .mockResolvedValueOnce(saved);
    state.execute.mockResolvedValue({ changeVisibility: { id: '1', statusCode: 200 } });

    const response = await dispatchSvaMainserverToursRequest(visibilityRequest(visible));

    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({ data: saved });
    expect(state.authorizeExisting).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'tours.update',
        additionalActions: [permission],
        forceExactScopeAuthorization: true,
      })
    );
    expect(state.execute).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        operationName: 'SvaMainserverChangeNewsVisibility',
        actingPrincipalType: 'user',
        activeOrganizationId: 'org',
        variables: { id: '1', recordType: 'Tour', visible },
        allowRetry: false,
      }),
      {}
    );
    expect(state.detail).toHaveBeenCalledTimes(2);
  });

  it('blocks deletion when the Mainserver capability is unconfirmed', async () => {
    state.capability.mockReturnValueOnce(false);
    expect((await dispatchSvaMainserverToursRequest(request('/1', 'DELETE')))?.status).toBe(503);
    expect(state.capability).toHaveBeenCalledWith('tours.delete');
    expect(state.detail).not.toHaveBeenCalled();
    expect(state.execute).not.toHaveBeenCalled();
  });

  it('checks read and delete rights and only shows authorized linked tours', async () => {
    state.resolveLifecycleAccess.mockResolvedValueOnce({
      'tours.delete': true,
      'tours.read': false,
    });
    expect((await dispatchSvaMainserverToursRequest(request('/1/deletion-impact')))?.status).toBe(
      403
    );
    expect(state.findToursSharingStops).not.toHaveBeenCalled();

    state.detail.mockResolvedValue({ ...existing, tourStops: [{ id: '10' }] });
    const allowed = { id: '2', name: 'Another tour' };
    state.findToursSharingStops.mockResolvedValue([allowed, { id: '3', name: 'Restricted tour' }]);
    state.resolveLifecycleAccess
      .mockResolvedValueOnce({ 'tours.delete': true, 'tours.read': true })
      .mockResolvedValueOnce({ 'tours.read': true })
      .mockResolvedValueOnce({ 'tours.read': false });

    const response = await dispatchSvaMainserverToursRequest(request('/1/deletion-impact'));
    expect(await response?.json()).toEqual({
      data: { otherTours: [allowed], hasSharedStops: true },
    });
    expect(state.findToursSharingStops).toHaveBeenCalledWith(expect.anything(), '1', ['10']);
    expect(state.execute).not.toHaveBeenCalled();
  });

  it('reports a shared station without disclosing a tour the user cannot read', async () => {
    state.detail.mockResolvedValue({ ...existing, tourStops: [{ id: '10' }] });
    state.findToursSharingStops.mockResolvedValue([{ id: '2', name: 'Restricted tour' }]);
    state.resolveLifecycleAccess
      .mockResolvedValueOnce({ 'tours.delete': true, 'tours.read': true })
      .mockResolvedValueOnce({ 'tours.read': false });

    const response = await dispatchSvaMainserverToursRequest(request('/1/deletion-impact'));
    expect(await response?.json()).toEqual({ data: { otherTours: [], hasSharedStops: true } });
  });

  it('blocks direct deletes when other tours share a station without writing', async () => {
    state.detail.mockResolvedValue({ ...existing, tourStops: [{ id: '10' }] });
    state.findToursSharingStops.mockResolvedValue([{ id: '2', name: 'Other tour' }]);
    const response = await dispatchSvaMainserverToursRequest(request('/1', 'DELETE'));
    expect(response?.status).toBe(409);
    expect(response?.headers.get('x-sva-mutation-outcome')).toBe('not_applied');
    expect(state.execute).not.toHaveBeenCalled();
  });

  it('passes a shared stop conflict from the existing provider mutation to the preview', async () => {
    state.detail.mockResolvedValue({ ...existing, tourStops: [{ id: '10' }] });
    state.execute.mockResolvedValue({
      destroyRecord: { id: 1, statusCode: 409, status: 'Tour stops are assigned to another tour' },
    });

    const response = await dispatchSvaMainserverToursRequest(request('/1', 'DELETE'));

    expect(response?.status).toBe(409);
    expect(response?.headers.get('x-sva-mutation-outcome')).toBe('not_applied');
    expect(await response?.json()).toMatchObject({ error: 'tour_delete_shared_stops' });
    expect(state.execute).toHaveBeenCalledTimes(1);
    expect(state.finalize).not.toHaveBeenCalled();
  });

  it('blocks deletion when the last read finds a newly added station', async () => {
    state.detail.mockResolvedValueOnce(existing).mockResolvedValueOnce({
      ...existing,
      tourStops: [{ id: '10' }],
    });
    const response = await dispatchSvaMainserverToursRequest(request('/1', 'DELETE'));
    expect(response?.status).toBe(409);
    expect(response?.headers.get('x-sva-mutation-outcome')).toBe('not_applied');
    expect(state.detail).toHaveBeenCalledTimes(2);
    expect(state.execute).not.toHaveBeenCalled();
  });

  it.each([[[]], [[{ id: '10' }]]])(
    'deletes an authorized tour and confirms absence (stops %j)',
    async (tourStops) => {
      const candidate = { ...existing, tourStops };
      state.detail
        .mockResolvedValueOnce(candidate)
        .mockResolvedValueOnce(candidate)
        .mockResolvedValueOnce(null);
      state.execute.mockResolvedValue({ destroyRecord: { id: 1, statusCode: 200 } });

      const response = await dispatchSvaMainserverToursRequest(request('/1', 'DELETE'));

      expect(response?.status).toBe(200);
      expect(state.authorizeExisting).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'tours.delete' })
      );
      expect(state.execute).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          operationName: 'SvaMainserverDestroyRecord',
          actingPrincipalType: 'user',
          activeOrganizationId: 'org',
          variables: { id: '1', recordType: 'Tour' },
          allowRetry: false,
        }),
        {}
      );
      expect(state.finalize).toHaveBeenCalledWith(
        expect.objectContaining({
          completedSteps: ['provider_write', 'tombstone'],
        })
      );
    }
  );

  it('does not write invalid visibility, out-of-scope records or denied transitions', async () => {
    expect((await dispatchSvaMainserverToursRequest(visibilityRequest('true')))?.status).toBe(400);
    state.detail.mockResolvedValueOnce(null);
    expect((await dispatchSvaMainserverToursRequest(request('/1', 'DELETE')))?.status).toBe(404);
    state.authorizeExisting.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect((await dispatchSvaMainserverToursRequest(visibilityRequest(true)))?.status).toBe(403);
    expect(state.execute).not.toHaveBeenCalled();
  });

  it('records an unconfirmed accepted delete for reconciliation', async () => {
    state.execute.mockResolvedValue({ destroyRecord: { id: 1, statusCode: 200 } });

    const response = await dispatchSvaMainserverToursRequest(request('/1', 'DELETE'));

    expect(response?.status).toBe(502);
    expect(await response?.json()).toMatchObject({ error: 'tour_lifecycle_unconfirmed' });
    expect(state.finalize).not.toHaveBeenCalled();
    expect(state.finalizeFailure).toHaveBeenCalledWith(
      expect.objectContaining({
        providerOutcome: 'unknown',
        completedSteps: ['provider_write'],
      })
    );
  });
});
