import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jobActorFixture } from './jobs-test-fixture.js';

const state = vi.hoisted(() => ({
  withAuthenticatedUser: vi.fn(),
  authorizeContentPrimitiveForUser: vi.fn(),
  resolveActorInfo: vi.fn(),
  reserveIdempotency: vi.fn(),
  completeIdempotency: vi.fn(),
  validateCsrf: vi.fn(),
  listSvaMainserverCategories: vi.fn(),
  listSvaMainserverCategoryManagement: vi.fn(),
  saveSvaMainserverCategory: vi.fn(),
  deleteSvaMainserverCategory: vi.fn(),
  resolveMainserverResourceActor: vi.fn(),
  permissions: vi.fn(),
  pluginAccess: vi.fn(),
}));

vi.mock('@sva/auth-runtime/server', async (original) => ({
  ...(await original<typeof import('@sva/auth-runtime/server')>()),
  resolveEffectivePermissions: state.permissions,
  readConfiguredPluginTenantAccess: state.pluginAccess,
  withAuthenticatedUser: state.withAuthenticatedUser,
  authorizeContentPrimitiveForUser: state.authorizeContentPrimitiveForUser,
  resolveActorInfo: state.resolveActorInfo,
  reserveIdempotency: state.reserveIdempotency,
  completeIdempotency: state.completeIdempotency,
  validateCsrf: state.validateCsrf,
}));
vi.mock('./mutation-principal.js', () => ({
  resolveMainserverResourceActor: state.resolveMainserverResourceActor,
}));

vi.mock('./service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./service.js')>();
  return {
    ...actual,
    listSvaMainserverCategories: state.listSvaMainserverCategories,
    listSvaMainserverCategoryManagement: state.listSvaMainserverCategoryManagement,
    saveSvaMainserverCategory: state.saveSvaMainserverCategory,
    deleteSvaMainserverCategory: state.deleteSvaMainserverCategory,
  };
});

import { dispatchSvaMainserverCategoriesRequest } from './categories-route.js';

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

describe('dispatchSvaMainserverCategoriesRequest', () => {
  beforeEach(() => {
    state.validateCsrf.mockReturnValue(null);
    state.permissions.mockResolvedValue({
      ok: true,
      permissions: [{ action: 'jobs.create', resourceType: 'jobs', accessScope: 'all' }],
    });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  const allow = (action: string) => {
    state.authorizeContentPrimitiveForUser.mockImplementation(
      ({ action: requested }: { action: string }) =>
        requested === action
          ? {
              ok: true,
              actor: {
                instanceId: 'de-musterhausen',
                keycloakSubject: 'subject-1',
                organizationId: '22222222-2222-2222-8222-222222222222',
              },
              permissions: [action],
            }
          : { ok: false, status: 403, error: 'forbidden', message: 'forbidden' }
    );
  };

  it('ignores unrelated routes without touching auth', async () => {
    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/news')
    );

    expect(response).toBeNull();
    expect(state.withAuthenticatedUser).not.toHaveBeenCalled();
  });

  it('ignores malformed category item paths without throwing', async () => {
    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories/%zz')
    );

    expect(response).toBeNull();
    expect(state.withAuthenticatedUser).not.toHaveBeenCalled();
  });

  it('returns method_not_allowed for unsupported methods on the matched categories path', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories', { method: 'PUT' })
    );

    expect(state.authorizeContentPrimitiveForUser).not.toHaveBeenCalled();
    expect(response?.status).toBe(405);
    await expect(response?.json()).resolves.toEqual({
      error: 'method_not_allowed',
      message: 'Methode wird für Mainserver-Kategorien nicht unterstützt.',
    });
  });

  it('returns local authorization failures without calling the service', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'Keine Berechtigung.',
      permissionDenial: {
        required_permissions: ['categories.read'],
        requirement_mode: 'allOf',
        denial_reason: 'permission_missing',
      },
    });

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories')
    );

    expect(state.listSvaMainserverCategories).not.toHaveBeenCalled();
    expect(response?.status).toBe(403);
    await expect(response?.json()).resolves.toEqual({
      error: 'forbidden',
      message: 'Keine Berechtigung.',
      details: {
        required_permissions: ['categories.read'],
        requirement_mode: 'allOf',
        denial_reason: 'permission_missing',
      },
    });
  });

  it('lists categories through a dedicated route boundary', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: {
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        organizationId: '22222222-2222-2222-8222-222222222222',
      },
      permissions: [],
    });
    state.listSvaMainserverCategories.mockResolvedValue([
      { id: 'cat-1', name: 'Allgemein', dataTypes: [] },
    ]);

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories')
    );

    expect(state.authorizeContentPrimitiveForUser).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'categories.read' })
    );
    expect(state.listSvaMainserverCategories).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      keycloakSubject: 'subject-1',
      activeOrganizationId: '22222222-2222-2222-8222-222222222222',
    });
    await expect(response?.json()).resolves.toEqual({
      data: [{ id: 'cat-1', name: 'Allgemein' }],
    });
  });

  it('filters active categories for a requested content data type while keeping universal categories', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.read');
    state.listSvaMainserverCategories.mockResolvedValue([
      { id: 'universal', name: 'Allgemein', dataTypes: [] },
      { id: 'news', name: 'Presse', dataTypes: ['news_item'] },
      { id: 'event', name: 'Kultur', dataTypes: ['event_record'] },
      { id: 'multi', name: 'Amtlich', dataTypes: ['news_item', 'event_record'] },
      { id: 'poi', name: 'Ort', dataTypes: ['point_of_interest'] },
    ]);

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories?dataType=event_record')
    );

    expect(state.listSvaMainserverCategories).toHaveBeenCalledTimes(1);
    await expect(response?.json()).resolves.toEqual({
      data: [
        { id: 'universal', name: 'Allgemein' },
        { id: 'event', name: 'Kultur' },
        { id: 'multi', name: 'Amtlich' },
      ],
    });
  });

  it('includes universal and tour categories in the tour editor lookup', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.read');
    state.listSvaMainserverCategories.mockResolvedValue([
      { id: 'universal', name: 'Allgemein', dataTypes: [] },
      { id: 'tour', name: 'Wandern', dataTypes: ['tour'] },
      { id: 'poi', name: 'Ort', dataTypes: ['point_of_interest'] },
    ]);

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories?dataType=tour')
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toEqual({
      data: [
        { id: 'universal', name: 'Allgemein' },
        { id: 'tour', name: 'Wandern' },
      ],
    });
  });

  it.each(['cockpit-cards.read', 'cockpit-cards.create'])(
    'limits %s to compatible cockpit options',
    async (action) => {
      state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
      allow(action);
      state.listSvaMainserverCategories.mockResolvedValue([
        { id: '1', name: 'Allgemein', dataTypes: [] },
        { id: '2', name: 'Service', dataTypes: ['generic_item_cockpit_card'] },
        { id: '4', name: 'Studio', dataTypes: ['COCKPIT_CARD'] },
        { id: '3', name: 'Presse', dataTypes: ['news_item'] },
      ]);
      const url = 'https://studio.test/api/v1/mainserver/categories';
      const response = await dispatchSvaMainserverCategoriesRequest(
        new Request(url + '?dataType=generic_item_cockpit_card')
      );
      expect(state.authorizeContentPrimitiveForUser).toHaveBeenCalledWith(
        expect.objectContaining({ action, resource: { contentType: 'cockpit-cards.cockpit-card' } })
      );
      await expect(response?.json()).resolves.toEqual({
        data: [
          { id: '1', name: 'Allgemein' },
          { id: '2', name: 'Service' },
          { id: '4', name: 'Studio' },
        ],
      });
      for (const suffix of [
        '',
        '?dataType=generic_item_cockpit_card&view=management',
        '?dataType=generic_item_cockpit_card&dataType=news_item',
      ]) {
        expect(
          (await dispatchSvaMainserverCategoriesRequest(new Request(url + suffix)))?.status
        ).toBe(403);
      }
    }
  );

  it('allows construction editors to read only compatible choices without category-management rights', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('construction-sites.read');
    state.listSvaMainserverCategories.mockResolvedValue([
      { id: 'universal', name: 'Allgemein', dataTypes: [] },
      { id: 'construction', name: 'Verkehr', dataTypes: ['generic_item_construction_site'] },
      { id: 'news', name: 'Presse', dataTypes: ['news_item'] },
    ]);
    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/categories?dataType=generic_item_construction_site'
      )
    );
    expect(response?.status).toBe(200);
    expect(state.authorizeContentPrimitiveForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'construction-sites.read',
        resource: { contentType: 'construction-sites.construction-site' },
      })
    );
    await expect(response?.json()).resolves.toEqual({
      data: [
        { id: 'universal', name: 'Allgemein' },
        { id: 'construction', name: 'Verkehr' },
      ],
    });
  });

  it('denies the construction lookup without construction read or create permission', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.read');
    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/categories?dataType=generic_item_construction_site'
      )
    );
    expect(response?.status).toBe(403);
    expect(state.listSvaMainserverCategories).not.toHaveBeenCalled();
  });

  it.each(['construction-sites.read', 'construction-sites.create'])(
    'loads construction choices with the selected principal and only %s',
    async (action) => {
      state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
      allow(action);
      state.listSvaMainserverCategories.mockResolvedValue([]);
      for (const principal of ['organization', 'user']) {
        const scopedActor = {
          instanceId: 'de-musterhausen',
          keycloakSubject: 'subject-1',
          actingPrincipalType: principal,
        };
        state.resolveMainserverResourceActor.mockResolvedValue(scopedActor);
        const request = new Request(
          'https://studio.test/api/v1/mainserver/categories?dataType=generic_item_construction_site',
          {
            headers: { 'X-SVA-Acting-Principal-Type': principal },
          }
        );
        expect((await dispatchSvaMainserverCategoriesRequest(request))?.status).toBe(200);
        expect(state.resolveMainserverResourceActor).toHaveBeenCalledWith(
          expect.objectContaining({ request, ctx })
        );
        expect(state.listSvaMainserverCategories).toHaveBeenLastCalledWith(scopedActor);
      }
      state.resolveMainserverResourceActor.mockResolvedValue(undefined);
      const denied = new Request(
        'https://studio.test/api/v1/mainserver/categories?dataType=generic_item_construction_site',
        {
          headers: { 'X-SVA-Acting-Principal-Type': 'user' },
        }
      );
      expect((await dispatchSvaMainserverCategoriesRequest(denied))?.status).toBe(403);
      expect(state.listSvaMainserverCategories).toHaveBeenCalledTimes(2);
    }
  );

  it.each(
    (
      [
        ['GET', '/categories'],
        ['GET', '/categories?dataType=event_record'],
        ['GET', '/categories?view=management&dataType=generic_item_construction_site'],
        ['GET', '/categories/cat-1?dataType=generic_item_construction_site'],
        ['GET', '/categories?dataType=generic_item_construction_site&dataType=news_item'],
        ['POST', '/categories?dataType=generic_item_construction_site'],
        ['DELETE', '/categories/cat-1?dataType=generic_item_construction_site'],
      ] as const
    ).flatMap(([method, path]) =>
      ['construction-sites.read', 'construction-sites.create'].map(
        (action) => [method, path, action] as const
      )
    )
  )(
    'does not grant category administration through %s %s with %s',
    async (method, path, action) => {
      state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
      allow(action);
      const response = await dispatchSvaMainserverCategoriesRequest(
        new Request(`https://studio.test/api/v1/mainserver${path}`, { method })
      );
      expect(response?.status).toBe(403);
      expect(state.listSvaMainserverCategories).not.toHaveBeenCalled();
      expect(state.listSvaMainserverCategoryManagement).not.toHaveBeenCalled();
      expect(state.saveSvaMainserverCategory).not.toHaveBeenCalled();
      expect(state.deleteSvaMainserverCategory).not.toHaveBeenCalled();
    }
  );

  describe('news lookup of the app configuration (#2188)', () => {
    const newsUrl = 'https://studio.test/api/v1/mainserver/categories?dataType=news_item';
    const categories = [
      { id: '1', name: 'Allgemein', dataTypes: [], tagList: 'x', iconName: 'i' },
      { id: '2', name: 'Amtsblatt', dataTypes: ['news_item'], tagList: 'y' },
      { id: '3', name: 'Feste', dataTypes: ['event_record'] },
    ];
    /** A role without `categories.read`; the module right itself is decided by the real evaluation. */
    const allowNews = (action: string) => {
      allow('none');
      state.permissions.mockResolvedValue({
        ok: true,
        permissions: [{ action, resourceType: 'news.appConfiguration', accessScope: 'all' }],
      });
    };
    const lookup = async (url = newsUrl) => {
      state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
      state.listSvaMainserverCategories.mockResolvedValue(categories);
      return dispatchSvaMainserverCategoriesRequest(new Request(url));
    };

    it('gives only id and name with the module right and the active plugin', async () => {
      allowNews('news.appConfiguration.read');
      state.pluginAccess.mockResolvedValue({ allowed: true });
      const response = await lookup();
      expect(response?.status).toBe(200);
      expect(state.pluginAccess).toHaveBeenCalledWith('de-musterhausen', 'news');
      await expect(response?.json()).resolves.toEqual({
        data: [
          { id: '1', name: 'Allgemein' },
          { id: '2', name: 'Amtsblatt' },
        ],
      });
    });

    it('keeps the full answer with categories.read', async () => {
      allow('categories.read');
      const response = await lookup();
      await expect(response?.json()).resolves.toEqual({
        data: [
          { id: '1', name: 'Allgemein', tagList: 'x', iconName: 'i' },
          { id: '2', name: 'Amtsblatt', tagList: 'y' },
        ],
      });
    });

    it('refuses without either right and with an inactive plugin', async () => {
      allowNews('news.read');
      expect((await lookup())?.status).toBe(403);
      allowNews('news.appConfiguration.read');
      state.pluginAccess.mockResolvedValue({ allowed: false });
      expect((await lookup())?.status).toBe(403);
      expect(state.listSvaMainserverCategories).not.toHaveBeenCalled();
    });

    it.each(['?view=management&dataType=news_item', '', '?dataType=event_record', '?dataType=news_item&dataType=tour'])(
      'does not open "%s" with the module right',
      async (query) => {
        allowNews('news.appConfiguration.read');
        state.pluginAccess.mockResolvedValue({ allowed: true });
        const response = await lookup(`https://studio.test/api/v1/mainserver/categories${query}`);
        expect(response?.status).toBe(403);
        expect(state.listSvaMainserverCategories).not.toHaveBeenCalled();
      }
    );
  });

  it.each([
    'https://studio.test/api/v1/mainserver/categories?dataType=unknown',
    'https://studio.test/api/v1/mainserver/categories?dataType=',
    'https://studio.test/api/v1/mainserver/categories?dataType=news_item&dataType=event_record',
  ])('rejects invalid category data type filters before the upstream read', async (url) => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.read');

    const response = await dispatchSvaMainserverCategoriesRequest(new Request(url));

    expect(state.listSvaMainserverCategories).not.toHaveBeenCalled();
    expect(response?.status).toBe(400);
    await expect(response?.json()).resolves.toEqual({
      error: 'invalid_request',
      message: 'Der Kategorien-Datentypfilter ist ungültig.',
    });
  });

  it('loads the explicit management view without changing the active-only read', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.read');
    state.listSvaMainserverCategoryManagement.mockResolvedValue([
      { id: 'inactive', name: 'Archiv', active: false },
    ]);

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories?view=management')
    );

    expect(state.listSvaMainserverCategories).not.toHaveBeenCalled();
    expect(state.listSvaMainserverCategoryManagement).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      keycloakSubject: 'subject-1',
      activeOrganizationId: '22222222-2222-2222-8222-222222222222',
    });
    await expect(response?.json()).resolves.toEqual({
      data: [{ id: 'inactive', name: 'Archiv', active: false }],
    });
  });

  it('rejects a create request before the upstream call when its idempotency key is missing', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.create');

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Neu',
          active: true,
          parentId: null,
          position: null,
          iconName: null,
          email: null,
          dataTypes: [],
        }),
      })
    );

    expect(state.saveSvaMainserverCategory).not.toHaveBeenCalled();
    expect(response?.status).toBe(400);
    await expect(response?.json()).resolves.toEqual({
      error: 'idempotency_key_required',
      message: 'Header Idempotency-Key ist erforderlich.',
    });
  });

  it('rejects mutations that fail the shared CSRF validation before authorization', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(
      new Response(JSON.stringify({ error: 'csrf_validation_failed' }), { status: 403 })
    );

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories/cat-1', {
        method: 'DELETE',
      })
    );

    expect(response?.status).toBe(403);
    expect(state.authorizeContentPrimitiveForUser).not.toHaveBeenCalled();
    expect(state.deleteSvaMainserverCategory).not.toHaveBeenCalled();
  });

  it('validates a create body before reserving its idempotency key', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.create');

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'invalid-create', 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '', active: true, dataTypes: [] }),
      })
    );

    expect(response?.status).toBe(400);
    expect(state.reserveIdempotency).not.toHaveBeenCalled();
    expect(state.saveSvaMainserverCategory).not.toHaveBeenCalled();
  });

  it('rejects invalid category identifiers before the upstream call', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.create');

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'invalid-identifiers', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Neu',
          active: true,
          parentId: null,
          position: null,
          iconName: null,
          email: null,
          dataTypes: ['news_item', 'invalid\nvalue'],
        }),
      })
    );

    expect(response?.status).toBe(400);
    expect(state.reserveIdempotency).not.toHaveBeenCalled();
    expect(state.saveSvaMainserverCategory).not.toHaveBeenCalled();
  });

  it.each([
    ['a position above GraphQL Int', { position: 2_147_483_648, iconName: null }],
    ['an icon name containing whitespace', { position: null, iconName: 'invalid icon' }],
    ['an overlong icon name', { position: null, iconName: 'a'.repeat(256) }],
    ['an unsupported icon URL protocol', { position: null, iconName: 'ftp://icons.test/icon.svg' }],
  ])('rejects %s before idempotency or the upstream call', async (_label, invalidFields) => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.create');

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'invalid-fields', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Neu',
          active: true,
          parentId: null,
          email: null,
          dataTypes: [],
          ...invalidFields,
        }),
      })
    );

    expect(response?.status).toBe(400);
    expect(state.reserveIdempotency).not.toHaveBeenCalled();
    expect(state.saveSvaMainserverCategory).not.toHaveBeenCalled();
  });

  it('creates a category once and stores its terminal response for idempotent replay', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.create');
    state.resolveActorInfo.mockResolvedValue({
      actor: { actorAccountId: '33333333-3333-3333-8333-333333333333' },
    });
    state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
    state.saveSvaMainserverCategory.mockResolvedValue({
      category: { id: 'cat-1', name: 'Neu', active: true, children: [], dataTypes: [] },
      affectedDescendantIds: [],
      errors: [],
    });

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'category-create-1', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: ' Neu ',
          active: true,
          parentId: null,
          position: 2_147_483_647,
          iconName: 'https://icons.example.test/town-hall.svg',
          email: null,
          dataTypes: ['news_item'],
        }),
      })
    );

    expect(state.saveSvaMainserverCategory).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      keycloakSubject: 'subject-1',
      activeOrganizationId: '22222222-2222-2222-8222-222222222222',
      category: {
        name: 'Neu',
        active: true,
        parentId: null,
        position: 2_147_483_647,
        iconName: 'https://icons.example.test/town-hall.svg',
        email: null,
        dataTypes: ['news_item'],
      },
    });
    expect(state.completeIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint:
          'POST:/api/v1/mainserver/categories#organization:22222222-2222-2222-8222-222222222222',
        idempotencyKey: 'category-create-1',
        responseStatus: 201,
        status: 'COMPLETED',
      })
    );
    expect(state.reserveIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint:
          'POST:/api/v1/mainserver/categories#organization:22222222-2222-2222-8222-222222222222',
      })
    );
    expect(response?.status).toBe(201);
  });

  it('replays a terminal create response without another upstream call', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.create');
    state.resolveActorInfo.mockResolvedValue({
      actor: { actorAccountId: '33333333-3333-3333-8333-333333333333' },
    });
    state.reserveIdempotency.mockResolvedValue({
      status: 'replay',
      responseStatus: 201,
      responseBody: { category: { id: 'cat-1' }, affectedDescendantIds: [], errors: [] },
    });

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'category-create-1' },
        body: JSON.stringify({
          name: 'Neu',
          active: true,
          parentId: null,
          position: null,
          iconName: null,
          email: null,
          dataTypes: [],
        }),
      })
    );

    expect(state.saveSvaMainserverCategory).not.toHaveBeenCalled();
    expect(response?.status).toBe(201);
  });

  it('returns structured save failures as a typed terminal response', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.create');
    state.resolveActorInfo.mockResolvedValue({
      actor: { actorAccountId: '33333333-3333-3333-8333-333333333333' },
    });
    state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
    state.saveSvaMainserverCategory.mockResolvedValue({
      affectedDescendantIds: [],
      errors: [{ code: 'CATEGORY_INVALID_PARENT', field: 'parentId', message: 'Ungültig' }],
    });

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'category-create-error', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Neu',
          active: true,
          parentId: 'missing',
          position: null,
          iconName: null,
          email: null,
          dataTypes: [],
        }),
      })
    );

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toEqual({
      affectedDescendantIds: [],
      errors: [{ code: 'CATEGORY_INVALID_PARENT', field: 'parentId', message: 'Ungültig' }],
    });
    expect(state.completeIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({ responseStatus: 200, status: 'FAILED' })
    );
  });

  it('rejects updates without an explicit active value before the upstream call', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.update');

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories/cat-1', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Neu',
          parentId: null,
          position: null,
          iconName: null,
          email: null,
          dataTypes: [],
        }),
      })
    );

    expect(response?.status).toBe(400);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'category_management_invalid_request',
    });
    expect(state.saveSvaMainserverCategory).not.toHaveBeenCalled();
  });

  it('rejects full updates that omit nullable fields instead of clearing them implicitly', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.update');

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories/cat-1', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Neu',
          active: true,
          dataTypes: [],
        }),
      })
    );

    expect(response?.status).toBe(400);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'category_management_invalid_request',
    });
    expect(state.saveSvaMainserverCategory).not.toHaveBeenCalled();
  });

  it('updates and deletes only after their distinct actions have been authorized', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.update');
    state.saveSvaMainserverCategory.mockResolvedValue({
      category: { id: 'cat-1', name: 'Neu', active: true, children: [], dataTypes: [] },
      affectedDescendantIds: [],
      errors: [],
    });

    const update = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories/cat-1', {
        method: 'PUT',
        body: JSON.stringify({
          name: 'Neu',
          active: true,
          parentId: null,
          position: null,
          iconName: null,
          email: null,
          dataTypes: [],
        }),
      })
    );
    expect(update?.status).toBe(200);
    expect(state.saveSvaMainserverCategory).toHaveBeenCalledWith(
      expect.objectContaining({ category: expect.objectContaining({ id: 'cat-1' }) })
    );

    vi.resetAllMocks();
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('categories.delete');
    state.deleteSvaMainserverCategory.mockResolvedValue({
      deletedCategoryId: 'cat-1',
      usage: {
        children: 0,
        resourceAssignments: 0,
        externalServiceAssignments: 0,
        dataResourceSettings: 0,
        notificationConfigurations: 0,
      },
      errors: [],
    });
    const deletion = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories/cat-1', { method: 'DELETE' })
    );
    expect(deletion?.status).toBe(200);
    expect(state.deleteSvaMainserverCategory).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: 'cat-1' })
    );
  });

  it('preserves the prior generic internal error contract', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: true,
      actor: {
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
      },
      permissions: [],
    });
    state.listSvaMainserverCategories.mockRejectedValue(new Error('boom'));

    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories')
    );

    expect(response?.status).toBe(500);
    await expect(response?.json()).resolves.toEqual({
      error: 'internal_error',
      message: 'Mainserver-Kategorien-Anfrage ist fehlgeschlagen.',
    });
  });
  it.each(['jobs.read', 'jobs.create'])(
    'denies an organization Job lookup with only personal %s',
    async (action) => {
      state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
      allow(action);
      state.resolveMainserverResourceActor.mockResolvedValue(
        jobActorFixture({
          instanceId: 'de-musterhausen',
          principal: 'organization',
          organizationId: ctx.activeOrganizationId,
        })
      );
      state.permissions.mockResolvedValue({
        ok: true,
        permissions: [{ action, resourceType: 'jobs', accessScope: 'own' }],
      });
      state.listSvaMainserverCategories.mockResolvedValue([]);
      const response = await dispatchSvaMainserverCategoriesRequest(
        new Request('https://studio.test/api/v1/mainserver/categories?dataType=generic_item_job', {
          headers: { 'x-sva-acting-principal-type': 'organization' },
        })
      );
      expect(response?.status).toBe(403);
      expect(state.listSvaMainserverCategories).not.toHaveBeenCalled();
    }
  );
  it.each(['jobs.read', 'jobs.create'])(
    'allows an actor-matching Job lookup with %s',
    async (action) => {
      state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
      allow(action);
      for (const principal of ['user', 'organization'] as const) {
        state.resolveMainserverResourceActor.mockResolvedValue(
          jobActorFixture({
            instanceId: 'de-musterhausen',
            principal,
            organizationId: ctx.activeOrganizationId,
          })
        );
        state.permissions.mockResolvedValue({
          ok: true,
          permissions: [
            {
              action,
              resourceType: 'jobs',
              accessScope: principal === 'user' ? 'own' : 'organization',
            },
          ],
        });
        state.listSvaMainserverCategories.mockResolvedValue([]);
        const response = await dispatchSvaMainserverCategoriesRequest(
          new Request(
            'https://studio.test/api/v1/mainserver/categories?dataType=generic_item_job',
            { headers: { 'x-sva-acting-principal-type': principal } }
          )
        );
        expect(response?.status).toBe(200);
      }
    }
  );
  it('denies a Job lookup if actor permissions cannot be resolved', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('jobs.read');
    state.resolveMainserverResourceActor.mockResolvedValue(jobActorFixture());
    state.permissions.mockResolvedValue({ ok: false, error: 'database_unavailable' });
    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories?dataType=generic_item_job', {
        headers: { 'x-sva-acting-principal-type': 'user' },
      })
    );
    expect(response?.status).toBe(503);
    expect(state.listSvaMainserverCategories).not.toHaveBeenCalled();
  });
  it('requires a resolved selected principal for a Job category lookup', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('jobs.read');
    state.resolveMainserverResourceActor.mockResolvedValue(undefined);
    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories?dataType=generic_item_job')
    );
    expect(response?.status).toBe(403);
    expect(state.listSvaMainserverCategories).not.toHaveBeenCalled();
  });
  it('allows a Job creator to look up only exactly tagged employment names with the selected principal', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    allow('jobs.create');
    const selected = jobActorFixture({
      instanceId: 'de-musterhausen',
      principal: 'organization',
      organizationId: ctx.activeOrganizationId,
    });
    state.resolveMainserverResourceActor.mockResolvedValue(selected);
    state.listSvaMainserverCategories.mockResolvedValue([
      { id: '1', name: 'Vollzeit', tagList: 'other, generic_item_job', dataTypes: [] },
      {
        id: '2',
        name: 'Wrong',
        tagList: 'generic_item_job_extra',
        dataTypes: ['generic_item_job'],
      },
      { id: '3', name: 'Untagged', tagList: '', dataTypes: [] },
    ]);
    const response = await dispatchSvaMainserverCategoriesRequest(
      new Request('https://studio.test/api/v1/mainserver/categories?dataType=generic_item_job', {
        headers: { 'x-sva-acting-principal-type': 'organization' },
      })
    );
    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({ data: [{ id: '1', name: 'Vollzeit' }] });
    expect(state.listSvaMainserverCategories).toHaveBeenCalledWith(selected);
    expect(state.authorizeContentPrimitiveForUser).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'jobs.create', resource: { contentType: 'jobs.job' } })
    );
    expect(state.saveSvaMainserverCategory).not.toHaveBeenCalled();
  });
});
