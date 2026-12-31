import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  moduleQueryMock,
  evaluateAuthorizeDecisionMock,
  summarizeContentAccessMock,
  resolveEffectivePermissionsMock,
  ensureFeatureMock,
  requireRolesMock,
  resolveActorInfoMock,
  withAuthenticatedUserMock,
  getSessionMock,
  toJsonErrorResponseMock,
} = vi.hoisted(() => ({
  moduleQueryMock: vi.fn(),
  evaluateAuthorizeDecisionMock: vi.fn(),
  summarizeContentAccessMock: vi.fn(),
  resolveEffectivePermissionsMock: vi.fn(),
  ensureFeatureMock: vi.fn(),
  requireRolesMock: vi.fn(),
  resolveActorInfoMock: vi.fn(),
  withAuthenticatedUserMock: vi.fn(),
  getSessionMock: vi.fn(),
  toJsonErrorResponseMock: vi.fn(
    (status, code, message, options) =>
      new Response(JSON.stringify({ error: { code, message }, requestId: options?.requestId }), {
        status,
        headers: { 'Content-Type': 'application/json' },
      })
  ),
}));

vi.mock('@sva/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sva/core')>();
  return {
    ...actual,
    iamRolePermissionAssignmentScopes: ['all', 'own', 'organization'],
    summarizeContentAccess: summarizeContentAccessMock,
  };
});

vi.mock('@sva/iam-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sva/iam-core')>();
  return {
    ...actual,
    evaluateAuthorizeDecision: evaluateAuthorizeDecisionMock,
  };
});

vi.mock('@sva/server-runtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/server-runtime')>()),
  createSdkLogger: () => ({
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  }),
  getWorkspaceContext: () => ({ requestId: 'req-1', traceId: 'trace-1' }),
  toSafeLogPath: (value: string) => new URL(value).pathname,
  toJsonErrorResponse: toJsonErrorResponseMock,
  withRequestContext: async (_input: unknown, work: () => Promise<unknown>) => work(),
}));

vi.mock('../iam-authorization/permission-store.js', () => ({
  resolveEffectivePermissions: resolveEffectivePermissionsMock,
}));

vi.mock('../iam-account-management/feature-flags.js', () => ({
  ensureFeature: ensureFeatureMock,
  getFeatureFlags: () => ({}),
}));

vi.mock('../iam-account-management/shared.js', () => ({
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
  },
  requireRoles: requireRolesMock,
  resolveActorInfo: resolveActorInfoMock,
}));

vi.mock('../plugin-tenant-lifecycle/access.js', () => ({
  isConfiguredPluginTenantEffectivelyActive: moduleQueryMock,
}));

vi.mock('../middleware.js', () => ({
  withAuthenticatedUser: withAuthenticatedUserMock,
}));

vi.mock('../redis-session.js', () => ({
  getSession: getSessionMock,
}));

const {
  authorizeContentAction,
  resolveContentAccess,
  resolveContentActor,
  resolveContentAuthorizationPermissions,
  withAuthenticatedContentHandler,
} = await import('./request-context.js');

describe('content request authorization context', () => {
  beforeEach(() => {
    moduleQueryMock.mockReset().mockResolvedValue(true);
    evaluateAuthorizeDecisionMock.mockReset();
    summarizeContentAccessMock.mockReset();
    resolveEffectivePermissionsMock.mockReset();
    ensureFeatureMock.mockReset();
    requireRolesMock.mockReset();
    resolveActorInfoMock.mockReset();
    withAuthenticatedUserMock.mockReset();
    getSessionMock.mockReset();
    toJsonErrorResponseMock.mockClear();
    resolveEffectivePermissionsMock.mockResolvedValue({ ok: true, permissions: [] });
    evaluateAuthorizeDecisionMock.mockReturnValue({ allowed: true });
    summarizeContentAccessMock.mockReturnValue({
      state: 'granted',
      canRead: true,
      canCreate: true,
      canUpdate: true,
      reasonCode: 'granted',
      organizationIds: ['org-1'],
      sourceKinds: ['role'],
    });
    ensureFeatureMock.mockReturnValue(null);
    requireRolesMock.mockReturnValue(null);
    resolveActorInfoMock.mockResolvedValue({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'account-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
    });
    withAuthenticatedUserMock.mockImplementation(async (_request, handler) =>
      handler({
        sessionId: 'session-1',
        user: { id: 'subject-1', roles: ['editor'], instanceId: 'instance-1' },
      })
    );
    getSessionMock.mockResolvedValue({ activeOrganizationId: 'org-1' });
  });

  it.each(['content.read', 'content.updateMetadata', 'content.transferOwnership'])(
    'requires %s for local transfers in the active session',
    async (missing) => {
      evaluateAuthorizeDecisionMock.mockImplementation(({ action }) => ({
        allowed: action !== missing,
        reason: 'permission_missing',
      }));
      const result = await authorizeContentAction(
        {
          instanceId: 'tenant',
          keycloakSubject: 'subject',
          actorDisplayName: 'Actor',
          activeOrganizationId: 'active',
        },
        'content.transferOwnership',
        {
          contentType: 'generic',
          contentId: 'entry',
          organizationId: 'foreign',
          ownerOrganizationId: 'foreign',
        }
      );
      expect(result?.status).toBe(403);
      expect(evaluateAuthorizeDecisionMock).toHaveBeenCalledWith(
        expect.objectContaining({
          action: missing,
          context: expect.objectContaining({ organizationId: 'active' }),
        }),
        []
      );
    }
  );

  it.each(['content.delete', 'content.updateMetadata', 'content.updatePayload'] as const)(
    'rejects %s without Read',
    async (action) => {
      evaluateAuthorizeDecisionMock.mockImplementation(({ action }) => ({
        allowed: action !== 'content.read',
        reason: 'permission_missing',
      }));
      const result = await authorizeContentAction(
        { instanceId: 'tenant', keycloakSubject: 'subject', actorDisplayName: 'Actor' },
        action,
        { contentType: 'generic', contentId: 'entry' }
      );
      expect(result?.status).toBe(403);
    }
  );

  it('preserves the active organization scope when resource context is omitted', async () => {
    await expect(
      authorizeContentAction(
        {
          instanceId: 'instance-1',
          keycloakSubject: 'subject-1',
          actorDisplayName: 'Actor',
          activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        },
        'content.read'
      )
    ).resolves.toBeNull();

    expect(resolveEffectivePermissionsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: '11111111-1111-1111-8111-111111111111',
      })
    );
    expect(evaluateAuthorizeDecisionMock).toHaveBeenCalledWith(
      expect.objectContaining({
        resource: expect.objectContaining({
          organizationId: '11111111-1111-1111-8111-111111111111',
        }),
        context: expect.objectContaining({
          organizationId: '11111111-1111-1111-8111-111111111111',
        }),
      }),
      []
    );
  });

  it('prefers explicit resource organization over active organization scope', async () => {
    await expect(
      authorizeContentAction(
        {
          instanceId: 'instance-1',
          keycloakSubject: 'subject-1',
          actorDisplayName: 'Actor',
          activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        },
        'content.updateMetadata',
        { organizationId: '22222222-2222-4222-8222-222222222222' }
      )
    ).resolves.toBeNull();

    expect(resolveEffectivePermissionsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: '22222222-2222-4222-8222-222222222222',
      })
    );
  });

  it.each([
    ['news.read', 'news'],
    ['events.read', 'events'],
    ['poi.read', 'poi'],
    ['generic-items.read', 'generic-items'],
    ['faq.read', 'faq'],
    ['cockpit-cards.read', 'cockpit-cards'],
    ['projects.read', 'projects'],
    ['vouchers.read', 'vouchers'],
    ['surveys.read', 'surveys'],
  ] as const)(
    'uses resource type %s for plugin-scoped read actions',
    async (action, resourceType) => {
      await expect(
        authorizeContentAction(
          {
            instanceId: 'instance-1',
            keycloakSubject: 'subject-1',
            actorDisplayName: 'Actor',
            activeOrganizationId: '11111111-1111-1111-8111-111111111111',
          },
          action,
          {
            contentId: 'content-1',
            contentType: `${resourceType}.content`,
          }
        )
      ).resolves.toBeNull();

      expect(evaluateAuthorizeDecisionMock).toHaveBeenCalledWith(
        expect.objectContaining({
          action,
          resource: expect.objectContaining({
            type: resourceType,
            id: 'content-1',
          }),
        }),
        []
      );
    }
  );

  it('returns forbidden and database_unavailable responses for denied or failing authorization checks', async () => {
    evaluateAuthorizeDecisionMock.mockReturnValueOnce({ allowed: false, reason: 'denied' });
    const denied = await authorizeContentAction(
      {
        instanceId: 'instance-1',
        keycloakSubject: 'subject-1',
        actorDisplayName: 'Actor',
      },
      'content.read',
      { contentId: 'content-1', domainCapability: 'content.read' }
    );
    expect(denied?.status).toBe(403);

    resolveEffectivePermissionsMock.mockResolvedValueOnce({ ok: false, error: 'db' });
    const unavailable = await resolveContentAuthorizationPermissions({
      instanceId: 'instance-1',
      keycloakSubject: 'subject-1',
      actorDisplayName: 'Actor',
      requestId: 'req-1',
    });
    expect('error' in unavailable && unavailable.error.status).toBe(503);

    resolveEffectivePermissionsMock.mockRejectedValueOnce(new Error('db down'));
    const thrown = await authorizeContentAction(
      {
        instanceId: 'instance-1',
        keycloakSubject: 'subject-1',
        actorDisplayName: 'Actor',
        requestId: 'req-1',
      },
      'content.read'
    );
    expect(thrown?.status).toBe(503);
  });

  it('summarizes content access and fail-closes on permission lookup failures', async () => {
    await expect(
      resolveContentAccess({
        instanceId: 'instance-1',
        keycloakSubject: 'subject-1',
        actorDisplayName: 'Actor',
        activeOrganizationId: 'org-1',
      })
    ).resolves.toMatchObject({ state: 'granted', canRead: true });

    resolveEffectivePermissionsMock.mockResolvedValueOnce({ ok: false, error: 'db' });
    await expect(
      resolveContentAccess({
        instanceId: 'instance-1',
        keycloakSubject: 'subject-1',
        actorDisplayName: 'Actor',
      })
    ).resolves.toMatchObject({ state: 'blocked', reasonCode: 'context_restricted' });
  });

  it('wraps authenticated content handlers and converts unexpected failures to stable json errors', async () => {
    const success = await withAuthenticatedContentHandler(
      new Request('https://example.test/content'),
      async () => new Response('ok', { status: 200 })
    );
    expect(success.status).toBe(200);

    withAuthenticatedUserMock.mockImplementationOnce(async () => {
      throw new Error('boom');
    });
    const failure = await withAuthenticatedContentHandler(
      new Request('https://example.test/content'),
      async () => new Response('ok', { status: 200 })
    );
    expect(failure.status).toBe(500);
    await expect(failure.json()).resolves.toMatchObject({
      error: { code: 'internal_error', message: 'Unbehandelter Inhaltsfehler.' },
      requestId: 'req-1',
    });
  });

  it('resolves content actors and enforces feature and actor-account requirements without legacy role gates', async () => {
    await expect(
      resolveContentActor(new Request('https://example.test/content'), {
        sessionId: 'session-1',
        user: { id: 'subject-1', roles: ['viewer'], instanceId: 'instance-1' },
      } as never)
    ).resolves.toMatchObject({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'account-1',
        activeOrganizationId: 'org-1',
      },
    });
    expect(requireRolesMock).not.toHaveBeenCalled();

    ensureFeatureMock.mockReturnValueOnce(new Response('disabled', { status: 451 }));
    await expect(
      resolveContentActor(new Request('https://example.test/content'), {
        sessionId: 'session-1',
        user: { id: 'subject-1', roles: ['editor'], instanceId: 'instance-1' },
      } as never)
    ).resolves.toMatchObject({ error: expect.objectContaining({ status: 451 }) });

    resolveActorInfoMock.mockResolvedValueOnce({ error: new Response('db', { status: 503 }) });
    await expect(
      resolveContentActor(new Request('https://example.test/content'), {
        sessionId: 'session-1',
        user: { id: 'subject-1', roles: ['editor'], instanceId: 'instance-1' },
      } as never)
    ).resolves.toMatchObject({ error: expect.objectContaining({ status: 503 }) });

    resolveActorInfoMock.mockResolvedValueOnce({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: undefined,
        requestId: 'req-1',
      },
    });
    const missingAccount = await resolveContentActor(
      new Request('https://example.test/content'),
      {
        sessionId: 'session-1',
        user: { id: 'subject-1', roles: ['editor'], instanceId: 'instance-1' },
      } as never,
      { requireActorAccountId: true }
    );
    expect('error' in missingAccount && missingAccount.error.status).toBe(403);
  });

  it('preserves the selected session organization when the actor is system_admin', async () => {
    getSessionMock.mockResolvedValueOnce({ activeOrganizationId: 'org-1' });

    await expect(
      resolveContentActor(new Request('https://example.test/content'), {
        sessionId: 'session-1',
        user: { id: 'subject-1', roles: ['system_admin'], instanceId: 'instance-1' },
      } as never)
    ).resolves.toMatchObject({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'account-1',
        activeOrganizationId: 'org-1',
      },
    });
  });
});

describe('core content module boundary', () => {
  const actor = { instanceId: 'tenant-a', keycloakSubject: 'subject-a', actorDisplayName: 'Actor' };
  it.each([
    'content.create',
    'content.updatePayload',
    'content.publish',
    'content.readHistory',
    'content.delete',
  ] as const)('rejects %s for an unavailable module despite a core grant', async (action) => {
    moduleQueryMock.mockResolvedValue(false);
    evaluateAuthorizeDecisionMock.mockReturnValue({ allowed: true });
    const response = await authorizeContentAction(
      actor,
      action,
      { contentType: 'faq.faq' },
      { permissions: [] }
    );
    expect(response?.status).toBe(403);
    expect(moduleQueryMock).toHaveBeenCalledWith('tenant-a', 'faq');
  });
  it.each([
    'content.create',
    'content.read',
    'content.updatePayload',
    'content.publish',
    'content.readHistory',
    'content.delete',
  ] as const)(
    'preserves the registered core generic type for %s while still enforcing its permission',
    async (action) => {
      moduleQueryMock.mockClear().mockResolvedValue(false);
      evaluateAuthorizeDecisionMock.mockReturnValue({ allowed: true });
      await expect(
        authorizeContentAction(actor, action, { contentType: 'generic' }, { permissions: [] })
      ).resolves.toBeNull();
      evaluateAuthorizeDecisionMock.mockReturnValue({
        allowed: false,
        reason: 'permission_missing',
      });
      expect(
        (
          await authorizeContentAction(
            actor,
            action,
            { contentType: 'generic' },
            { permissions: [] }
          )
        )?.status
      ).toBe(403);
      expect(moduleQueryMock).not.toHaveBeenCalled();
    }
  );
  it.each(['custom.record', 'unregistered'])(
    'fails closed for an unregistered content namespace %s',
    async (contentType) => {
      moduleQueryMock.mockResolvedValue(false);
      evaluateAuthorizeDecisionMock.mockClear().mockReturnValue({ allowed: true });
      for (const action of [
        'content.create',
        'content.read',
        'content.updatePayload',
        'content.readHistory',
        'content.delete',
      ] as const) {
        expect(
          (await authorizeContentAction(actor, action, { contentType }, { permissions: [] }))
            ?.status
        ).toBe(403);
      }
      expect(evaluateAuthorizeDecisionMock).not.toHaveBeenCalled();
      expect(moduleQueryMock).toHaveBeenCalledWith('tenant-a', contentType.split('.')[0]);
    }
  );
  it('allows a configured custom module through the same existing activation lookup', async () => {
    moduleQueryMock.mockResolvedValue(true);
    evaluateAuthorizeDecisionMock.mockReturnValue({ allowed: true });
    await expect(
      authorizeContentAction(
        actor,
        'content.create',
        { contentType: 'custom.record' },
        { permissions: [] }
      )
    ).resolves.toBeNull();
    expect(moduleQueryMock).toHaveBeenCalledWith('tenant-a', 'custom');
  });
  it('allows active modules and fails closed on module storage errors', async () => {
    moduleQueryMock.mockResolvedValue(true);
    evaluateAuthorizeDecisionMock.mockReturnValue({ allowed: true });
    await expect(
      authorizeContentAction(
        actor,
        'content.create',
        { contentType: 'faq.faq' },
        { permissions: [] }
      )
    ).resolves.toBeNull();
    moduleQueryMock.mockRejectedValue(new Error('module_lookup_failed'));
    expect(
      (
        await authorizeContentAction(
          actor,
          'content.create',
          { contentType: 'faq.faq' },
          { permissions: [] }
        )
      )?.status
    ).toBe(503);
  });
});
