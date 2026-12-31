import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  mode: vi.fn(),
  pluginAccess: vi.fn(),
  connection: vi.fn(),
  ownership: vi.fn(),
  ownerNames: vi.fn(),
  provider: vi.fn(),
  list: vi.fn(),
  get: vi.fn(),
  record: vi.fn(),
  transfer: vi.fn(),
}));
const context = {
  user: { instanceId: 'stadt-a', id: 'alice', displayName: 'Alice' },
  activeOrganizationId: 'org-a',
};

vi.mock('@sva/auth-runtime/server', async (original) => ({
  resolveMainserverEditorialPrincipals: (
    await original<typeof import('@sva/auth-runtime/server')>()
  ).resolveMainserverEditorialPrincipals,
  authorizeContentPrimitiveForUser: mocks.authorize,
  readMainserverScopeResolverMode: mocks.mode,
  listStaticPageOwnershipTargets: vi.fn(),
  loadContentOwnerNames: mocks.ownerNames,
  loadStaticPageOwnership: mocks.ownership,
  readConfiguredPluginTenantAccess: mocks.pluginAccess,
  recordStaticPageMutation: mocks.record,
  resolveActorAccountIdWithProvision: vi.fn(async () => 'account-a'),
  resolveMutationPrincipalContext: vi.fn(async () => ({
    ok: true,
    context: {
      actingPrincipalType: 'user',
      actingPrincipalId: 'account-a',
      credentialSource: 'user',
      credentialFingerprint: 'verified',
    },
  })),
  staticPagesContentType: 'static-pages.page',
  transferStaticPageOwnership: mocks.transfer,
  validateCsrf: (request: Request) =>
    request.headers.get('x-requested-with') ? null : new Response(null, { status: 403 }),
  withAuthenticatedUser: async (
    _request: Request,
    run: (ctx: typeof context) => Promise<Response>
  ) => run(context),
  withExternalContentMutationLock: async (input: { execute: () => Promise<Response> }) =>
    input.execute(),
  withInstanceScopedDb: async (_instanceId: string, run: (client: object) => Promise<unknown>) =>
    run({}),
}));

vi.mock('./config-store.js', () => ({
  loadSvaMainserverConnection: mocks.connection,
}));
vi.mock('./service.js', () => ({
  getSvaMainserverStaticPage: mocks.get,
  listSvaMainserverStaticPages: mocks.list,
  mutateSvaMainserverStaticPage: mocks.provider,
}));

import { dispatchSvaMainserverStaticPagesRequest as dispatch } from './static-pages-route.js';

const connection = {
  interfaceId: 'sva-mainserver:stadt-a',
  config: {
    graphqlBaseUrl: 'https://mainserver.test/stadt-a',
    oauthTokenUrl: 'https://mainserver.test/stadt-a/oauth',
  },
};
const page = {
  id: '8',
  name: 'mitmachen',
  version: '5.2',
  content: '<p>Teilnehmen</p>',
  fingerprint: 'a'.repeat(64),
  canCopySource: true,
};
const sibling = { ...page, id: '9', version: null };
const account = { type: 'account', id: 'account-a' };
const organization = { type: 'organization', id: 'org-a' };
const request = (path: string, method: string, body?: unknown, csrf = true) =>
  new Request('https://studio.test/api/v1/mainserver/static-pages' + path, {
    method,
    headers: csrf ? { 'x-requested-with': 'XMLHttpRequest' } : {},
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const allowed = { ok: true };
const denied = { ok: false, status: 403 };
const authorizer =
  (scope: 'all' | 'organization' | 'own', deniedAction?: string) =>
  ({
    action,
    resource,
  }: {
    action: string;
    resource: { ownerUserId?: string; ownerOrganizationId?: string };
  }) => {
    if (action === deniedAction) return denied;
    if (action === 'static-pages.read' || action === 'static-pages.create') return allowed;
    if (scope === 'all') return allowed;
    if (resource.ownerUserId === account.id) return allowed;
    return scope === 'organization' && resource.ownerOrganizationId === organization.id
      ? allowed
      : denied;
  };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.mode.mockReturnValue('shadow');
  mocks.connection.mockResolvedValue(connection);
  mocks.pluginAccess.mockResolvedValue({ allowed: true });
  mocks.authorize.mockImplementation(authorizer('all'));
  mocks.ownership.mockResolvedValue(undefined);
  mocks.get.mockResolvedValue(page);
  mocks.list.mockResolvedValue([page, sibling]);
  mocks.provider.mockResolvedValue({ status: 'saved', page });
  mocks.record.mockResolvedValue('core-id');
  mocks.transfer.mockResolvedValue({});
});

describe('static page authorization', () => {
  it('distinguishes an unavailable catalog from a confirmed missing variant', async () => {
    mocks.mode.mockReturnValue('automatic');
    mocks.list.mockRejectedValueOnce(new Error('catalog unavailable')).mockResolvedValueOnce([]);

    expect((await dispatch(request('/8', 'GET')))?.status).toBe(503);
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it('authorizes each exact variant after combining the two current catalogs', async () => {
    mocks.mode.mockReturnValue('automatic');
    mocks.list.mockImplementation(async ({ actingPrincipalType }) =>
      actingPrincipalType === 'user' ? [page] : [sibling]
    );
    mocks.authorize.mockImplementation(({ action, resource }) =>
      action !== 'static-pages.read' || !resource.contentId || resource.ownerUserId === account.id
        ? allowed
        : denied
    );
    mocks.ownership.mockResolvedValue({ id: 'core-id', owner: account, variantIds: ['8'] });
    mocks.get.mockImplementation(async (_connection, id) => (id === '8' ? page : sibling));
    mocks.ownerNames.mockResolvedValue(new Map());

    const list = await dispatch(request('', 'GET'));
    expect(await list?.json()).toEqual({ data: [page] });
    const detail = await dispatch(request('/8', 'GET'));
    expect(await detail?.json()).toMatchObject({ data: { id: '8', variants: [{ id: '8' }] } });
    expect((await dispatch(request('/9', 'GET')))?.status).toBe(403);
  });

  it('uses the single list read and a local batch to show known variant owners', async () => {
    mocks.ownerNames.mockResolvedValueOnce(new Map([['8', 'Stadtverwaltung']]));
    const response = await dispatch(request('', 'GET'));

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toEqual({
      data: [{ ...page, ownerDisplayName: 'Stadtverwaltung' }, sibling],
    });
    expect(mocks.list).toHaveBeenCalledOnce();
    expect(mocks.get).not.toHaveBeenCalled();
    const sourceId = mocks.ownerNames.mock.lastCall?.[3]?.[0]?.sourceId;
    expect(sourceId).toBeTruthy();
    expect(mocks.ownerNames).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      context.user.instanceId,
      [],
      [
        { id: '8', sourceId },
        { id: '9', sourceId },
      ]
    );
  });
  it('reads the new endpoints while keeping the page binding and scope after a configuration edit', async () => {
    mocks.authorize.mockImplementation(authorizer('own'));
    mocks.ownership.mockResolvedValue({ id: 'core-id', owner: account, variantIds: ['8', '9'] });
    const first = await (await dispatch(request('/8', 'GET')))?.json();
    const before = mocks.ownership.mock.lastCall?.[0];
    const updatedConfig = {
      graphqlBaseUrl: 'https://renamed.mainserver.test/graphql',
      oauthTokenUrl: 'https://login.mainserver.test/oauth',
    };
    mocks.connection.mockResolvedValueOnce({ ...connection, config: updatedConfig });

    const current = await (await dispatch(request('/8', 'GET')))?.json();

    expect(mocks.get).toHaveBeenLastCalledWith(
      expect.objectContaining({ staticPageConfig: updatedConfig }),
      '8'
    );
    expect(mocks.ownership.mock.lastCall?.[0]).toEqual(before);
    expect(current).toMatchObject({
      data: { scopeKey: first.data.scopeKey, historyId: 'core-id', canUpdate: true },
    });

    mocks.connection.mockResolvedValueOnce({ ...connection, config: updatedConfig });
    const mutation = await dispatch(
      request('/8', 'PATCH', { baseline: page.fingerprint, content: page.content })
    );
    expect(mutation?.status).toBe(200);
    expect(mocks.provider).toHaveBeenLastCalledWith(
      expect.objectContaining({
        staticPageConfig: updatedConfig,
        actingPrincipalType: 'user',
        existingContent: true,
      }),
      expect.objectContaining({ action: 'update', id: '8' })
    );
    expect(mocks.record).toHaveBeenLastCalledWith(expect.objectContaining(before));
  });

  it('does not contact the provider for a disabled plugin or a missing CSRF header', async () => {
    mocks.pluginAccess.mockResolvedValueOnce({ allowed: false });
    expect((await dispatch(request('/8', 'GET')))?.status).toBe(403);
    expect(
      (await dispatch(request('/8', 'PATCH', { baseline: page.fingerprint, content: '' }, false)))
        ?.status
    ).toBe(403);
    expect(mocks.get).not.toHaveBeenCalled();
    expect(mocks.provider).not.toHaveBeenCalled();
  });

  it('updates a confirmed personal page when the organization connection is unavailable', async () => {
    mocks.authorize.mockImplementation(authorizer('own'));
    mocks.ownership.mockResolvedValue({ id: 'core-id', owner: account, variantIds: ['8'] });
    mocks.get.mockRejectedValueOnce(new Error('organization credentials unavailable'));

    const response = await dispatch(
      request('/8', 'PATCH', { baseline: page.fingerprint, content: page.content })
    );

    expect(response?.status).toBe(200);
    expect(mocks.get).toHaveBeenLastCalledWith(
      expect.objectContaining({ actingPrincipalType: 'user', editorialRead: true }),
      '8'
    );
    expect(mocks.provider).toHaveBeenCalledWith(
      expect.objectContaining({ actingPrincipalType: 'user', existingContent: true }),
      expect.objectContaining({ action: 'update', id: '8' })
    );
  });

  it.each([
    { scope: 'own', owner: account, variantIds: ['8'], expected: 200 },
    { scope: 'own', owner: account, variantIds: ['9'], expected: 403 },
    { scope: 'own', owner: organization, variantIds: ['8'], expected: 403 },
    { scope: 'organization', owner: organization, variantIds: ['8'], expected: 200 },
    { scope: 'organization', owner: account, variantIds: ['8'], expected: 200 },
    { scope: 'organization', owner: undefined, variantIds: [], expected: 403 },
    { scope: 'all', owner: undefined, variantIds: [], expected: 200 },
  ] as const)(
    'checks $scope against the exact variant before writing',
    async ({ scope, owner, variantIds, expected }) => {
      mocks.authorize.mockImplementation(authorizer(scope));
      mocks.ownership.mockResolvedValue({ id: 'core-id', owner, variantIds });
      const result = await dispatch(
        request('/8', 'PATCH', { baseline: page.fingerprint, content: page.content })
      );
      expect(result?.status).toBe(expected);
      expect(mocks.provider).toHaveBeenCalledTimes(expected === 200 ? 1 : 0);
    }
  );

  it('never applies an ID missing from the authenticated municipality', async () => {
    mocks.get.mockResolvedValue(null);
    const result = await dispatch(request('/8', 'DELETE', { baseline: page.fingerprint }));
    expect(result?.status).toBe(404);
    expect(mocks.get).toHaveBeenCalledWith(expect.objectContaining({ instanceId: 'stadt-a' }), '8');
    expect(mocks.provider).not.toHaveBeenCalled();
  });

  it('requires delete in addition to an otherwise valid update grant', async () => {
    mocks.authorize.mockImplementation(authorizer('all', 'static-pages.delete'));
    expect((await dispatch(request('/8', 'DELETE', { baseline: page.fingerprint })))?.status).toBe(
      403
    );
    expect(mocks.provider).not.toHaveBeenCalled();
  });

  it('requires scope over all variants when creating another version for an existing key', async () => {
    mocks.authorize.mockImplementation(authorizer('own'));
    mocks.ownership.mockResolvedValue({ id: 'core-id', owner: account, variantIds: ['8'] });
    expect(
      (
        await dispatch(
          request('', 'POST', { name: page.name, version: '5.3', content: page.content })
        )
      )?.status
    ).toBe(403);
    expect(mocks.provider).not.toHaveBeenCalled();
  });

  it('denies target lookup and transfer if one variant cannot be edited', async () => {
    mocks.ownership.mockResolvedValue({ id: 'core-id', owner: account, variantIds: ['8', '9'] });
    mocks.authorize.mockImplementation(({ action, resource }) =>
      action === 'static-pages.update' && resource.contentId === '9' ? denied : allowed
    );
    expect((await dispatch(request('/8/targets', 'GET')))?.status).toBe(403);
    expect(
      (
        await dispatch(
          request('/8/transfer', 'POST', {
            type: 'organization',
            id: 'e40f11e3-1a44-440f-8bf2-f125d665f01a',
          })
        )
      )?.status
    ).toBe(403);
    expect(mocks.transfer).not.toHaveBeenCalled();
  });

  it('transfers all variants without issuing a provider mutation', async () => {
    mocks.ownership.mockResolvedValue({ id: 'core-id', owner: account, variantIds: ['8', '9'] });
    const target = { type: 'organization', id: 'e40f11e3-1a44-440f-8bf2-f125d665f01a' };
    const response = await dispatch(request('/8/transfer', 'POST', target));
    expect(response?.status).toBe(200);
    expect(mocks.transfer).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'stadt-a',
        contentId: 'core-id',
        targetPrincipal: target,
        expectedSourcePrincipal: account,
        staticPageVariantIds: ['8', '9'],
      })
    );
    expect(mocks.provider).not.toHaveBeenCalled();
  });

  it('keeps verified ownership when the write source omits a known family variant', async () => {
    mocks.ownership.mockResolvedValue({ id: 'core-id', owner: account, variantIds: ['8', '9'] });
    mocks.list.mockResolvedValue([page]);

    const response = await dispatch(
      request('/8', 'PATCH', { baseline: page.fingerprint, content: page.content })
    );

    expect(response?.status).toBe(200);
    expect(mocks.record).toHaveBeenCalledWith(
      expect.objectContaining({ operation: 'update', variantIds: ['8', '9'] })
    );
  });

  it('does not transfer a family when the write source omits a known variant', async () => {
    mocks.ownership.mockResolvedValue({ id: 'core-id', owner: account, variantIds: ['8', '9'] });
    mocks.list.mockResolvedValue([page]);
    const target = { type: 'organization', id: 'e40f11e3-1a44-440f-8bf2-f125d665f01a' };

    expect((await dispatch(request('/8/targets', 'GET')))?.status).toBe(409);
    const response = await dispatch(request('/8/transfer', 'POST', target));

    expect(response?.status).toBe(409);
    expect(mocks.transfer).not.toHaveBeenCalled();
  });

  it('binds a legacy page and transfers it in one Studio persistence operation', async () => {
    const target = { type: 'organization', id: '550e8400-e29b-41d4-a716-446655440000' };
    const response = await dispatch(request('/8/transfer', 'POST', target));
    expect(await response?.json()).toEqual({ data: { status: 'transferred' } });
    expect(mocks.record).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        operation: 'adopt',
        initialOwner: target,
        variantIds: ['8', '9'],
      })
    );
    expect(mocks.transfer).not.toHaveBeenCalled();
    expect(mocks.provider).not.toHaveBeenCalled();
  });

  it('requires update scope for every variant before offering a copy', async () => {
    mocks.authorize.mockImplementation(authorizer('own'));
    mocks.ownership.mockResolvedValue({ id: 'core-id', owner: account, variantIds: ['8'] });
    const result = await dispatch(request('/8', 'GET'));
    expect(await result?.json()).toMatchObject({ data: { canUpdate: true, canCopy: false } });
  });

  it('offers HTML editing when the existing source is ineligible for a copy', async () => {
    const content = '<table><tr><td>Altbestand</td></tr></table>';
    mocks.get.mockResolvedValue({ ...page, content, canCopySource: false });
    const result = await dispatch(request('/8', 'GET'));
    expect(await result?.json()).toMatchObject({
      data: { content, canUpdate: true, canCopy: false },
    });
  });

  it.each([
    { owner: { type: 'account', id: 'other-account' }, status: 403 },
    { owner: account, status: 200 },
  ])(
    'checks the retained owner when recreating an empty family ($status)',
    async ({ owner, status }) => {
      mocks.authorize.mockImplementation(authorizer('own'));
      mocks.ownership.mockResolvedValue({ id: 'core-id', owner, variantIds: [] });
      mocks.list.mockResolvedValue([]);
      const response = await dispatch(
        request('', 'POST', {
          name: page.name,
          version: page.version,
          content: page.content,
        })
      );
      expect(response?.status).toBe(status);
      expect(mocks.transfer).not.toHaveBeenCalled();
      if (status === 403) {
        expect(mocks.provider).not.toHaveBeenCalled();
        expect(mocks.record).not.toHaveBeenCalled();
      } else {
        expect(mocks.record).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({
            initialOwner: undefined,
            currentOwner: owner,
            variantIds: [page.id],
          })
        );
      }
    }
  );

  it('previews the same sanitized HTML used on writes', async () => {
    const response = await dispatch(
      request('/preview', 'POST', { content: '<p>Text</p><script>removed</script>' })
    );
    expect(await response?.json()).toEqual({ data: { content: '<p>Text</p>' } });
    expect(mocks.provider).not.toHaveBeenCalled();
  });

  it.each([
    { path: '/preview', method: 'POST' },
    { path: '/8', method: 'PATCH' },
  ])(
    'rejects malformed JSON on $method $path before contacting the provider',
    async ({ path, method }) => {
      const response = await dispatch(new Request(request(path, method), { body: '{' }));

      expect(response?.status).toBe(400);
      expect(mocks.get).not.toHaveBeenCalled();
      expect(mocks.provider).not.toHaveBeenCalled();
    }
  );
});

describe('Studio metadata after a static page write', () => {
  const update = (onConfirmedMutation?: (instanceId: string) => Promise<void>) =>
    dispatch(
      request('/8', 'PATCH', { baseline: page.fingerprint, content: page.content }),
      onConfirmedMutation
    );

  it('records history after Mainserver confirms the update', async () => {
    const invalidateProjection = vi.fn(async () => undefined);
    expect(await (await update(invalidateProjection))?.json()).toMatchObject({
      data: { status: 'saved' },
    });
    expect(mocks.provider).toHaveBeenCalledOnce();
    expect(mocks.provider.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.record.mock.invocationCallOrder[0]
    );
    expect(mocks.record).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        operation: 'update',
        variantId: '8',
        mutationRef: expect.any(String),
      })
    );
    expect(invalidateProjection).toHaveBeenCalledExactlyOnceWith('stadt-a');
    expect(invalidateProjection.mock.invocationCallOrder[0]).toBeGreaterThan(
      mocks.record.mock.invocationCallOrder[0]
    );
  });

  it('reports the confirmed write when list invalidation fails', async () => {
    const invalidateProjection = vi.fn().mockRejectedValue(new Error('projection unavailable'));
    const response = await update(invalidateProjection);

    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({ data: { status: 'saved' } });
    expect(invalidateProjection).toHaveBeenCalledExactlyOnceWith('stadt-a');
    expect(mocks.provider).toHaveBeenCalledOnce();
    expect(mocks.record).toHaveBeenCalledOnce();
  });

  it.each(['saved', 'deleted'] as const)(
    'reports a confirmed %s outcome even if Studio metadata cannot be saved',
    async (status) => {
      mocks.provider.mockResolvedValueOnce(
        status === 'saved' ? { status, page } : { status, id: page.id }
      );
      mocks.record.mockRejectedValueOnce(new Error('database unavailable'));
      const response =
        status === 'saved'
          ? await update()
          : await dispatch(request('/8', 'DELETE', { baseline: page.fingerprint }));
      expect(await response?.json()).toMatchObject({
        data: { status, reconciliationRequired: true },
      });
      expect(mocks.provider).toHaveBeenCalledOnce();
    }
  );

  it('preserves the published page link if initial ownership cannot be saved', async () => {
    const created = { ...page, id: '10' };
    mocks.list.mockResolvedValueOnce([]);
    mocks.provider.mockResolvedValueOnce({ status: 'saved', page: created });
    mocks.record.mockRejectedValueOnce(new Error('database unavailable'));
    const response = await dispatch(
      request('', 'POST', {
        name: created.name,
        version: created.version,
        content: created.content,
      })
    );
    expect(await response?.json()).toMatchObject({
      data: { status: 'saved', page: { id: '10' }, reconciliationRequired: true },
    });
    expect(mocks.provider).toHaveBeenCalledOnce();
    expect(mocks.record).toHaveBeenCalledWith(
      expect.objectContaining({ initialOwner: account, variantIds: ['10'] })
    );
  });

  it('does not record a history event or repeat the write when Mainserver times out', async () => {
    const invalidateProjection = vi.fn(async () => undefined);
    mocks.provider.mockRejectedValueOnce(new Error('timeout'));
    expect(await (await update(invalidateProjection))?.json()).toEqual({
      data: { status: 'unconfirmed' },
    });
    expect(mocks.provider).toHaveBeenCalledOnce();
    expect(mocks.record).not.toHaveBeenCalled();
    expect(invalidateProjection).not.toHaveBeenCalled();
  });
});
