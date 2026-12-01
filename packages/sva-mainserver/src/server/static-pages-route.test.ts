import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  begin: vi.fn(),
  finalize: vi.fn(),
  pluginAccess: vi.fn(),
  ownership: vi.fn(),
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

vi.mock('@sva/auth-runtime/server', () => ({
  authorizeContentPrimitiveForUser: mocks.authorize,
  beginMainserverMutationJournal: mocks.begin,
  finalizeMainserverMutationJournal: mocks.finalize,
  listStaticPageOwnershipTargets: vi.fn(),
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
}));

vi.mock('./config-store.js', () => ({
  loadSvaMainserverInstanceConfig: vi.fn(async () => ({
    graphqlBaseUrl: 'https://mainserver.test/stadt-a',
    oauthTokenUrl: 'https://mainserver.test/stadt-a/oauth',
  })),
}));
vi.mock('./service.js', () => ({
  getSvaMainserverStaticPage: mocks.get,
  listSvaMainserverStaticPages: mocks.list,
  mutateSvaMainserverStaticPage: mocks.provider,
}));

import { dispatchSvaMainserverStaticPagesRequest as dispatch } from './static-pages-route.js';

const page = {
  id: '8',
  name: 'mitmachen',
  version: '5.2',
  content: '<p>Teilnehmen</p>',
  fingerprint: 'a'.repeat(64),
  canEditHtml: true,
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
  mocks.begin.mockResolvedValue({ id: 'journal-id' });
  mocks.finalize.mockResolvedValue({ id: 'journal-id' });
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

  it('previews the same sanitized HTML used on writes', async () => {
    const response = await dispatch(
      request('/preview', 'POST', { content: '<p>Text</p><script>removed</script>' })
    );
    expect(await response?.json()).toEqual({ data: { content: '<p>Text</p>' } });
    expect(mocks.provider).not.toHaveBeenCalled();
  });
});

describe('static page write journal', () => {
  const update = () =>
    dispatch(request('/8', 'PATCH', { baseline: page.fingerprint, content: page.content }));

  it('journals the write before contacting Mainserver and correlates confirmed history', async () => {
    expect((await update())?.status).toBe(200);
    const operationId = mocks.begin.mock.lastCall?.[0].operationExternalId;
    expect(operationId).toBeTruthy();
    expect(mocks.begin).toHaveBeenCalledWith(
      expect.objectContaining({
        actionId: 'static-pages.update',
        preimage: expect.objectContaining({ variantId: '8', fingerprint: page.fingerprint }),
      })
    );
    expect(mocks.begin.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.provider.mock.invocationCallOrder[0]
    );
    expect(mocks.provider.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.finalize.mock.invocationCallOrder[0]
    );
    expect(mocks.finalize.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.record.mock.invocationCallOrder[0]
    );
    expect(mocks.record).toHaveBeenCalledWith(
      expect.objectContaining({ mutationRef: operationId })
    );
    expect(mocks.finalize).toHaveBeenLastCalledWith(
      expect.objectContaining({
        operationExternalId: operationId,
        contentId: 'core-id',
        providerOutcome: 'succeeded',
        reconciliationStatus: 'complete',
      })
    );
  });

  it('does not send a mutation when the journal cannot be opened', async () => {
    mocks.begin.mockRejectedValueOnce(new Error('database unavailable'));
    expect(await (await update())?.json()).toEqual({ data: { status: 'unavailable' } });
    expect(mocks.provider).not.toHaveBeenCalled();
  });

  it('retains the confirmed provider identity when Studio metadata fails', async () => {
    mocks.record.mockRejectedValueOnce(new Error('database unavailable'));
    expect(await (await update())?.json()).toMatchObject({
      data: { status: 'saved', reconciliationRequired: true },
    });
    expect(mocks.finalize).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        providerOutcome: 'succeeded',
        reconciliationStatus: 'reconciliation_required',
        metadata: expect.objectContaining({
          confirmedVariantId: '8',
          confirmedFingerprint: page.fingerprint,
        }),
      })
    );
  });

  it('leaves uncertain outcomes for reconciliation without recording a history event', async () => {
    mocks.provider.mockRejectedValueOnce(new Error('timeout'));
    expect(await (await update())?.json()).toEqual({ data: { status: 'unconfirmed' } });
    expect(mocks.finalize).toHaveBeenCalledWith(
      expect.objectContaining({
        providerOutcome: 'unknown',
        reconciliationStatus: 'reconciliation_required',
      })
    );
    expect(mocks.record).not.toHaveBeenCalled();
  });
});
