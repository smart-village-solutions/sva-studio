import { beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({
  dispatch: vi.fn(),
  generic: vi.fn(),
  config: vi.fn(),
  current: {
    user: { id: 'user', instanceId: 'town' },
    activeOrganizationId: 'org',
    sessionId: 'session',
  },
  mode: vi.fn(),
  moduleAccess: vi.fn(),
  permissions: vi.fn(),
  credentials: vi.fn(),
}));
vi.mock('@sva/auth-runtime/server', async (original) => ({
  resolveMainserverEditorialPrincipals: (
    await original<typeof import('@sva/auth-runtime/server')>()
  ).resolveMainserverEditorialPrincipals,
  resolveEffectivePermissions: state.permissions,
  readMainserverScopeResolverMode: state.mode,
  readConfiguredPluginTenantAccess: state.moduleAccess,
  readEffectiveSvaMainserverCredentialsWithStatus: state.credentials,
  withAuthenticatedUser: async (_request: Request, callback: (ctx: unknown) => Promise<Response>) =>
    callback(state.current),
}));
vi.mock('@sva/sva-mainserver/server', () => {
  // Like the real adapters, each dispatcher only answers for its own collection; generic items
  // takes the rest of the GenericItem family. The second argument records who handled it.
  const routed = (segment: string) => (request: Request) =>
    new URL(request.url).pathname.startsWith(`/api/v1/mainserver/${segment}/`)
      ? state.dispatch(request, segment)
      : null;
  return {
    dispatchSvaMainserverNewsRequest: routed('news'),
    dispatchSvaMainserverEventsRequest: routed('events'),
    dispatchSvaMainserverPoiRequest: routed('poi'),
    dispatchSvaMainserverGenericItemsRequest: (request: Request) =>
      state.dispatch(request, 'generic-items'),
    dispatchSvaMainserverVouchersRequest: routed('vouchers'),
    dispatchSvaMainserverJobsRequest: routed('jobs'),
    dispatchSvaMainserverConstructionSitesRequest: routed('construction-sites'),
    getSvaMainserverGenericItem: state.generic,
    loadSvaMainserverSettings: state.config,
  };
});
vi.mock('./plugin-catalog.server.js', () => ({
  studioServerPluginSnapshot: {
    registry: {
      studioContentTypes: [
        { contentType: 'news.article', detailPath: '/admin/news/$id' },
        { contentType: 'poi.point-of-interest', detailPath: '/admin/poi/$id' },
        { contentType: 'faq.faq', detailPath: '/admin/faq/$id' },
        { contentType: 'generic-items.generic-item', detailPath: '/admin/generic-items/$id' },
        { contentType: 'projects.project', detailPath: '/admin/projects/$id' },
        { contentType: 'jobs.job', detailPath: '/admin/jobs/$id' },
        {
          contentType: 'construction-sites.construction-site',
          detailPath: '/admin/construction-sites/$id',
        },
        { contentType: 'vouchers.voucher', detailPath: '/admin/vouchers/$id' },
      ],
    },
  },
}));
vi.mock('./mainserver-generic-type-registry.server.js', () => ({
  studioMainserverGenericTypeRegistry: new Map([
    ['FAQ', 'faq.faq'],
    ['FeaturedProject', 'projects.project'],
    ['Job', 'jobs.job'],
    ['ConstructionSite', 'construction-sites.construction-site'],
    ['Voucher', 'vouchers.voucher'],
  ]),
}));
import { resolveSearchCandidate, searchMainserverHost } from './search-mainserver.server.js';
import { mainserverContentBindings } from './mainserver-content-bindings.js';
import type { SearchUserContext } from '@sva/plugin-search/server';
let context: SearchUserContext = {
  scope: 'tenant',
  request: new Request('https://studio.example/api/v1/plugins/search/query', {
    headers: { Cookie: 'session=private' },
  }),
  actor: { id: 'user', roles: [], instanceId: 'town' },
  sessionId: 'session',
  activeOrganizationId: 'org',
  pluginId: 'search',
  handlerId: 'search.query',
  pathParams: {},
};
const query = { q: 'city', types: [], categories: [], provider: '', page: 1 };
beforeEach(() => {
  vi.clearAllMocks();
  state.mode.mockReturnValue('shadow');
  state.moduleAccess.mockResolvedValue({ allowed: true });
  context = {
    ...context,
    request: new Request('https://studio.example/api/v1/plugins/search/query', {
      headers: { Cookie: 'session=private' },
    }),
  };
  state.current.activeOrganizationId = 'org';
  state.credentials.mockResolvedValue({
    status: 'ok',
    source: 'organization',
    organizationId: 'org',
    credentialFingerprint: 'fingerprint-a',
  });
  state.permissions.mockResolvedValue({
    ok: true,
    permissions: mainserverContentBindings.map(({ readAction }) => ({
      action: readAction,
      resourceType: readAction.split('.')[0],
    })),
  });
  state.dispatch.mockReset().mockImplementation(async () =>
    Response.json({
      data: {
        id: '42',
        title: '<b>City</b>',
        visible: true,
        description: '<p>Safe text</p>',
        dataProvider: { id: '1', name: 'Provider' },
        categories: [{ name: 'Culture' }],
      },
    })
  );
});
describe('search uses existing resource reads', () => {
  it('uses the policy-selected personal reader without changing the active organization', async () => {
    state.credentials.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentialFingerprint: 'personal',
    });
    await resolveSearchCandidate(context, query, { model: 'NewsItem', id: '42' });
    const request = state.dispatch.mock.calls[0]?.[0] as Request;
    expect(request.headers.get('X-SVA-Acting-Principal-Type')).toBe('user');
    expect(state.credentials).toHaveBeenCalledWith({
      instanceId: 'town',
      keycloakSubject: 'user',
      activeOrganizationId: 'org',
    });
    expect(state.current.activeOrganizationId).toBe('org');
    state.dispatch.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect(await resolveSearchCandidate(context, query, { model: 'NewsItem', id: '43' })).toEqual({
      kind: 'denied',
    });
    expect(state.credentials).toHaveBeenCalledTimes(1);
    expect(state.dispatch).toHaveBeenCalledTimes(2);
  });
  it('checks both authorized sources and accepts a personal result in the active organization', async () => {
    state.mode.mockReturnValue('automatic');
    state.credentials.mockImplementation(async ({ actingPrincipalType }) => ({
      status: 'ok',
      source: actingPrincipalType,
      credentialFingerprint: actingPrincipalType,
    }));
    state.dispatch.mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(
      resolveSearchCandidate(context, query, { model: 'NewsItem', id: '42' })
    ).resolves.toMatchObject({
      kind: 'allowed',
    });
    expect(
      state.dispatch.mock.calls.map(([request]) =>
        request.headers.get('X-SVA-Acting-Principal-Type')
      )
    ).toEqual(['organization', 'user']);
    expect(state.credentials.mock.calls.map(([input]) => input)).toEqual(
      ['organization', 'user'].map((actingPrincipalType) => ({
        instanceId: 'town',
        keycloakSubject: 'user',
        activeOrganizationId: 'org',
        actingPrincipalType,
        editorialRead: true,
      }))
    );
  });

  it('does not issue detail reads when automatic credential resolution is unavailable', async () => {
    state.credentials.mockResolvedValue({ status: 'acting_principal_not_allowed' });
    expect(await resolveSearchCandidate(context, query, { model: 'NewsItem', id: '42' })).toEqual({
      kind: 'unresolved',
    });
    expect(state.dispatch).not.toHaveBeenCalled();
  });
  it('only returns presentation data after the existing detail route allows it', async () => {
    const result = await resolveSearchCandidate(context, query, { model: 'NewsItem', id: '42' });
    expect(result).toMatchObject({
      kind: 'allowed',
      document: { title: 'City', excerpt: 'Safe text', href: '/admin/news/42' },
    });
    const request = state.dispatch.mock.calls[0]?.[0] as Request;
    expect(new URL(request.url).pathname).toBe('/api/v1/mainserver/news/42');
    expect(request.headers.get('X-SVA-Acting-Principal-Type')).toBe('organization');
  });
  it('rechecks a stale POI hit against the current detail after an ownership transfer', async () => {
    const candidate = { model: 'PointOfInterest', id: '42', providerId: 'old' } as const;
    const lookup = () => resolveSearchCandidate(
      { ...context, request: context.request.clone() },
      query,
      candidate
    );
    const detail = (id: string, visible = true) =>
      Response.json({ data: { id: '42', name: 'Rathaus', visible, dataProvider: { id } } });
    state.dispatch
      .mockResolvedValueOnce(detail('old'))
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(detail('new'))
      .mockResolvedValueOnce(detail('new', false));

    await expect(lookup()).resolves.toMatchObject({
      kind: 'allowed',
      document: { title: 'Rathaus', href: '/admin/poi/42', providerId: 'old' },
    });
    await expect(lookup()).resolves.toEqual({ kind: 'denied' });
    await expect(lookup()).resolves.toMatchObject({
      kind: 'allowed',
      document: { href: '/admin/poi/42', providerId: 'new' },
    });
    await expect(lookup()).resolves.toEqual({ kind: 'unresolved' });
    expect(state.dispatch).toHaveBeenCalledTimes(4);
  });
  it('counts actual 403 decisions but treats not-found and technical failures as unresolved', async () => {
    for (const status of [403, 404, 503]) {
      state.dispatch.mockResolvedValueOnce(new Response(null, { status }));
      expect(await resolveSearchCandidate(context, query, { model: 'NewsItem', id: '42' })).toEqual(
        { kind: status === 403 ? 'denied' : 'unresolved' }
      );
    }
  });
  it('excludes the selected type without a matching read action from the denial count', async () => {
    state.permissions.mockResolvedValue({
      ok: true,
      permissions: [{ action: 'events.read', resourceType: 'events' }],
    });
    state.dispatch.mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(
      resolveSearchCandidate(
        context,
        { ...query, types: ['news.article'] },
        { model: 'NewsItem', id: '42' }
      )
    ).resolves.toEqual({ kind: 'excluded' });
    expect(state.dispatch).not.toHaveBeenCalled();
  });

  it('excludes a type with a disabled module even when its read action exists', async () => {
    state.moduleAccess.mockResolvedValue({ allowed: false });
    state.generic.mockResolvedValue({ id: '42', genericType: 'Job', visible: true });
    state.dispatch.mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(
      resolveSearchCandidate(context, { ...query, types: ['jobs.job'] }, { model: 'GenericItem', id: '42' })
    ).resolves.toEqual({ kind: 'excluded' });
    expect(state.dispatch).not.toHaveBeenCalled();
  });
  it('never exposes stale invisible candidates', async () => {
    state.dispatch.mockResolvedValueOnce(
      Response.json({ data: { id: '42', visible: false, title: 'Secret' } })
    );
    expect(await resolveSearchCandidate(context, query, { model: 'NewsItem', id: '42' })).toEqual({
      kind: 'unresolved',
    });
  });
  it('classifies GenericItems before using their own Fach permission route', async () => {
    state.generic.mockResolvedValue({ id: '42', genericType: 'FAQ', visible: true });
    state.dispatch.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect(
      await resolveSearchCandidate(context, query, { model: 'GenericItem', id: '42' })
    ).toEqual({ kind: 'denied' });
    expect(new URL((state.dispatch.mock.calls[0]?.[0] as Request).url).pathname).toBe(
      '/api/v1/mainserver/faqs/42'
    );
  });
  it('does not count a different requested type as a permission denial', async () => {
    state.dispatch.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect(
      await resolveSearchCandidate(
        context,
        { ...query, types: ['poi.point-of-interest'] },
        { model: 'NewsItem', id: '42' }
      )
    ).toEqual({ kind: 'excluded' });
    expect(state.dispatch).not.toHaveBeenCalled();
  });
  it('rejects stale hidden GenericItems before their detail data can escape', async () => {
    state.generic.mockResolvedValue({ id: '42', genericType: 'FAQ', visible: false });
    expect(
      await resolveSearchCandidate(context, query, { model: 'GenericItem', id: '42' })
    ).toEqual({ kind: 'unresolved' });
    expect(state.dispatch).not.toHaveBeenCalled();
  });
  it('binds the result set to the current Mainserver credential fingerprint', async () => {
    const first = await searchMainserverHost.contextStamp(context);
    state.credentials.mockResolvedValue({
      status: 'ok',
      source: 'organization',
      organizationId: 'org',
      credentialFingerprint: 'fingerprint-b',
    });
    expect(await searchMainserverHost.contextStamp(context)).not.toBe(first);
    state.credentials.mockResolvedValue({ status: 'missing_credentials' });
    expect(await searchMainserverHost.contextStamp(context)).toBeNull();
  });
  it('counts denials only within the selected category/provider scope', async () => {
    state.dispatch.mockImplementation(async () => new Response(null, { status: 403 }));
    const filtered = { ...query, provider: '1', categories: ['Culture'] };
    expect(
      await resolveSearchCandidate(context, filtered, {
        model: 'NewsItem',
        id: '42',
        providerId: '2',
        categories: ['Culture'],
      })
    ).toEqual({ kind: 'excluded' });
    expect(
      await resolveSearchCandidate(context, filtered, {
        model: 'NewsItem',
        id: '42',
        providerId: '1',
        categories: ['Culture'],
      })
    ).toEqual({ kind: 'denied' });
    expect(
      await resolveSearchCandidate(context, filtered, { model: 'NewsItem', id: '42' })
    ).toEqual({ kind: 'unresolved' });
  });
  it('invalidates old organization, module and permission contexts', async () => {
    const stamp = await searchMainserverHost.contextStamp(context);
    state.moduleAccess.mockResolvedValue({ allowed: false });
    expect(await searchMainserverHost.contextStamp(context)).not.toBe(stamp);
    state.moduleAccess.mockResolvedValue({ allowed: true });
    state.permissions.mockResolvedValue({ ok: true, permissions: [] });
    expect(await searchMainserverHost.contextStamp(context)).not.toBe(stamp);
    state.current.activeOrganizationId = 'other';
    expect(await searchMainserverHost.contextStamp(context)).toBeNull();
  });
});

it.each([
  [
    'FeaturedProject',
    'projects.project',
    {
      id: 'local-project',
      status: 'published',
      published: true,
      description: 'Intro',
      fullText: 'Body',
    },
  ],
  [
    'Job',
    'jobs.job',
    {
      id: '42',
      genericType: 'Job',
      visible: true,
      input: { categories: [{ name: 'Culture' }], description: 'Body' },
    },
  ],
  [
    'ConstructionSite',
    'construction-sites.construction-site',
    {
      id: '42',
      genericType: 'ConstructionSite',
      visible: true,
      input: { categories: [{ name: 'Culture' }], description: 'Body' },
    },
  ],
])(
  'preserves authorized source metadata for mapped %s details',
  async (genericType, contentType, detail) => {
    state.generic.mockResolvedValue({
      id: '42',
      genericType,
      visible: true,
      title: 'Source title',
      categories: [{ name: 'Culture' }],
      dataProvider: { id: '1', name: 'Provider' },
      contentBlocks: [{ body: '<p>Current source text</p>' }],
    });
    state.dispatch.mockResolvedValueOnce(Response.json({ data: detail }));
    const result = await resolveSearchCandidate(
      context,
      { ...query, categories: ['Culture'] },
      { model: 'GenericItem', id: '42' }
    );
    expect(result).toMatchObject({
      kind: 'allowed',
      document: {
        id: detail.id,
        contentType,
        categories: ['Culture'],
        excerpt: 'Current source text',
        providerName: 'Provider',
      },
    });
  }
);
it('discards a project that becomes a draft between source and typed reads', async () => {
  state.generic.mockResolvedValue({ id: '42', genericType: 'FeaturedProject', visible: true });
  state.dispatch.mockResolvedValueOnce(
    Response.json({ data: { id: '42', status: 'draft', published: false } })
  );
  expect(await resolveSearchCandidate(context, query, { model: 'GenericItem', id: '42' })).toEqual({
    kind: 'unresolved',
  });
});
it.each([
  ['Job', '/api/v1/mainserver/jobs/42', 'jobs'],
  ['ConstructionSite', '/api/v1/mainserver/construction-sites/42', 'construction-sites'],
  ['Voucher', '/api/v1/mainserver/vouchers/42', 'vouchers'],
  ['FAQ', '/api/v1/mainserver/faqs/42', 'generic-items'],
])('reads %s GenericItems through their own adapter route', async (genericType, path, handler) => {
  state.generic.mockResolvedValue({ id: '42', genericType, visible: true });

  await resolveSearchCandidate(context, query, { model: 'GenericItem', id: '42' });

  expect(state.dispatch).toHaveBeenCalledTimes(1);
  const [request, handledBy] = state.dispatch.mock.calls[0] ?? [];
  expect(new URL((request as Request).url).pathname).toBe(path);
  expect(handledBy).toBe(handler);
});
