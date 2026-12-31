import { describe, expect, it, vi } from 'vitest';

import {
  registerProjectionFixture,
  ctx,
  fixture,
  listProjectedContentsForTest as listProjectedContents,
  getProjectionTestState,
} from './iam-content-list-projection.test-fixture.js';

import { mainserverContentBindings } from './mainserver-content-bindings.js';

const state = getProjectionTestState();

const projectionRow = (
  contentType: string,
  id: string,
  title: string,
  sourceDataProviderName: string
) => ({
  id,
  instance_id: 'de-musterhausen',
  projection_scope_key: `de-musterhausen::account-1::org-1::${contentType}`,
  organization_id: 'org-1',
  owner_subject_id: null,
  owner_user_id: 'account-1',
  owner_organization_id: 'org-1',
  content_type: contentType,
  title,
  published_at: null,
  publish_from: null,
  publish_until: null,
  created_at: '2026-06-19T10:00:00.000Z',
  created_by: 'mainserver',
  updated_at: '2026-06-20T10:00:00.000Z',
  updated_by: 'mainserver',
  author_display_name: 'Redaktion',
  payload_json: {},
  status: 'published' as const,
  validation_state: 'valid' as const,
  history_ref: `history-${id}`,
  current_revision_ref: null,
  last_audit_event_ref: null,
  source_system: 'mainserver' as const,
  source_entity_type: contentType,
  source_entity_id: id,
  source_data_provider_name: sourceDataProviderName,
});

// A local content row from `iam.contents`; the projection deduplicates these by id.
const localContentRow = (id: string, title: string) => ({
  ...projectionRow('generic', id, title, 'Studio'),
  source_system: 'iam' as const,
  source_entity_type: 'iam.contents',
});

const markProjected = (contentType: string, count: number, isTotalFinal = true) => {
  fixture.syncStates.set(contentType, {
    last_started_at: null,
    last_succeeded_at: new Date().toISOString(),
    last_failed_at: null,
    last_error_code: null,
    last_error_message: null,
    projected_count: count,
    is_total_final: isTotalFinal,
  });
};

const markSourcesProjected = (type: string) => {
  for (const source of ['user', 'organization']) {
    const scope = `de-musterhausen::account-1::org-1::${source}::${type}`;
    fixture.syncStates.set(`${type}::${scope}`, {
      sync_scope_key: scope,
      last_started_at: null,
      last_succeeded_at: new Date().toISOString(),
      last_failed_at: null,
      last_error_code: null,
      last_error_message: null,
      projected_count: fixture.projectionRows.filter(
        (item) => item.projection_scope_key === scope && item.instance_id === ctx.user.instanceId
      ).length,
      is_total_final: true,
    });
  }
};

const readPermission = (contentType: string) => {
  const [resourceType = contentType] = contentType.split('.');
  return { action: `${resourceType}.read`, resourceType };
};

// Reads the first two pages (page size 2) in both directions.
const readTitlePages = async (
  query: { readonly type?: string; readonly visibleTypes: readonly string[] },
  total: number
) => {
  const readPage = async (page: number, sortDirection: 'asc' | 'desc') => {
    const response = await listProjectedContents(ctx, {
      ...query,
      visibleTypes: [...query.visibleTypes],
      page,
      pageSize: 2,
      sortBy: 'title',
      sortDirection,
    });
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      data: Array<{ title: string }>;
      pagination: { total: number };
    };
    expect(payload.pagination.total).toBe(total);
    return payload.data.map(({ title }) => title);
  };

  return {
    asc: [await readPage(1, 'asc'), await readPage(2, 'asc')],
    desc: [await readPage(1, 'desc'), await readPage(2, 'desc')],
  };
};

const listTitlePages = async (contentType: string, titles: readonly string[]) => {
  // Imported and editorially created entries (different data providers) alternate so both kinds
  // share one ordering.
  fixture.projectionRows = titles.map((title, index) =>
    projectionRow(contentType, `row-${index}`, title, index % 2 === 0 ? 'Biletado' : 'Studio')
  );
  markProjected(contentType, titles.length);
  state.resolveEffectivePermissions.mockResolvedValue({
    ok: true,
    permissions: [readPermission(contentType)],
  });

  return readTitlePages({ type: contentType, visibleTypes: [contentType] }, titles.length);
};

describe('content projection title order', () => {
  registerProjectionFixture('shadow');

  it('counts a bound project once by its editor ID before slicing either list', async () => {
    const type = 'projects.project';
    const local = { ...localContentRow('project-core', 'Alt'), content_type: type };
    const external = {
      ...projectionRow(type, '42', 'Aktuell', 'Studio'),
      resolved_content_id: local.id,
      authorization_mode: 'exact' as const,
      credential_source: 'user' as const,
    };
    fixture.projectionRows = [local, external, projectionRow(type, '43', 'Weiter', 'Studio')];
    markProjected(type, 2);
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [readPermission(type)],
    });
    for (const selectedType of [undefined, type]) {
      fixture.projectionRows.reverse();
      const query = {
        visibleTypes: [type],
        type: selectedType,
        pageSize: 1,
        sortBy: 'title',
        sortDirection: 'asc',
      } as const;
      const first = await listProjectedContents(ctx, { ...query, page: 1 });
      expect(await first.json()).toMatchObject({
        data: [{ id: local.id, title: 'Aktuell', credentialSource: 'user' }],
        pagination: { total: 2 },
      });
      const second = await listProjectedContents(ctx, { ...query, page: 2 });
      expect(await second.json()).toMatchObject({
        data: [{ id: '43', title: 'Weiter' }],
        pagination: { total: 2 },
      });
    }
  });

  it('paginates the union of per-type scopes without merging equal IDs across types', async () => {
    process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE = 'automatic';
    const news = 'news.article';
    const events = 'events.event-record';
    const denied = 'faq.faq';
    const visibleTypes = [news, events, denied];
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [
        { ...readPermission(news), accessScope: 'own' },
        { ...readPermission(events), accessScope: 'organization' },
      ],
    });
    const row = (type: string, id: string, title: string, source: 'user' | 'organization') => ({
      ...projectionRow(type, id, title, source),
      projection_scope_key: `de-musterhausen::account-1::org-1::${source}::${type}`,
      credential_source: source,
      owner_user_id: id === 'org' ? null : 'account-1',
      owner_organization_id: id === 'org' ? 'org-1' : null,
      authorization_mode: 'exact' as const,
    });
    fixture.projectionRows = [
      row(denied, 'shared', 'A', 'user'),
      row(news, 'shared', 'B', 'user'),
      row(news, 'shared', 'B', 'organization'),
      row(news, 'org', 'C', 'organization'),
      row(events, 'org', 'D', 'organization'),
      row(events, 'shared', 'E', 'user'),
      { ...row(events, 'shared', 'F', 'user'), instance_id: 'other-tenant' },
    ];
    for (const type of visibleTypes) {
      markSourcesProjected(type);
    }
    const read = async (page: number, type?: string) => {
      const response = await listProjectedContents(ctx, {
        visibleTypes,
        type,
        page,
        pageSize: 2,
        sortBy: 'title',
        sortDirection: 'asc',
      });
      expect(response.status).toBe(200);
      return response.json();
    };
    const ownNews = { contentType: news, id: 'shared', title: 'B' };
    const orgEvent = { contentType: events, id: 'org', title: 'D' };
    const ownEvent = { contentType: events, id: 'shared', title: 'E' };
    expect(await read(1)).toMatchObject({ data: [ownNews, orgEvent], pagination: { total: 3 } });
    expect(await read(2)).toMatchObject({ data: [ownEvent], pagination: { total: 3 } });
    expect(await read(1, news)).toMatchObject({ data: [ownNews], pagination: { total: 1 } });
    expect(await read(1, events)).toMatchObject({
      data: [orgEvent, ownEvent],
      pagination: { total: 2 },
    });
  });

  it.each(
    mainserverContentBindings.map(
      (binding) => [
        binding.contentType,
        binding.readAction,
        'readModuleId' in binding ? binding.readModuleId : undefined,
      ] as const
    )
  )(
    'reads %s with the same role scope in the aggregate list and typed list',
    async (type, action, readModuleId) => {
      process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE = 'automatic';
      const row = (
        id: string,
        source: 'user' | 'organization',
        owner: 'own' | 'organization' | 'foreign-user' | 'foreign-organization' | 'unassigned'
      ) => ({
        ...projectionRow(type, id, id, source),
        projection_scope_key: `de-musterhausen::account-1::org-1::${source}::${type}`,
        credential_source: source,
        owner_user_id: owner === 'own' ? 'account-1' : owner === 'foreign-user' ? 'account-2' : null,
        owner_organization_id:
          owner === 'organization' ? 'org-1' : owner === 'foreign-organization' ? 'org-2' : null,
        authorization_mode: 'exact' as const,
        payload_json:
          type === 'static-pages.page'
            ? {
                staticPageVariant: { name: id, version: null },
                staticPageOwnershipSourceId: `family:${id}`,
              }
            : {},
      });
      fixture.projectionRows = [
        row('a', 'organization', 'own'),
        row('a', 'user', 'own'),
        row('b', 'user', 'organization'),
        row('b', 'organization', 'organization'),
        row('c', 'user', 'foreign-user'),
        row('d', 'organization', 'foreign-organization'),
        row('e', 'organization', 'unassigned'),
        {
          ...row('legacy', 'user', 'own'),
          projection_scope_key: `de-musterhausen::account-1::org-1::${type}`,
          credential_source: null,
        },
        { ...row('foreign-tenant', 'organization', 'organization'), instance_id: 'other-tenant' },
      ];
      if (type === 'static-pages.page') {
        fixture.staticPageOwners.set('family:a', { variantIds: ['a'], ownerUserId: 'account-1' });
        fixture.staticPageOwners.set('family:b', {
          variantIds: ['b'],
          ownerOrganizationId: 'org-1',
        });
        fixture.staticPageOwners.set('family:c', { variantIds: ['c'], ownerUserId: 'account-2' });
        fixture.staticPageOwners.set('family:d', {
          variantIds: ['d'],
          ownerOrganizationId: 'org-2',
        });
        fixture.staticPageOwners.set('family:e', {
          variantIds: ['old-id'],
          ownerUserId: 'account-1',
        });
      }
      markSourcesProjected(type);
      for (const [accessScope, ids] of [
        ['own', ['a']],
        ['organization', ['a', 'b']],
        ['all', ['a', 'b', 'c', 'd', 'e']],
      ] as const) {
        state.resolveEffectivePermissions.mockResolvedValue({
          ok: true,
          permissions: [{ action, resourceType: action.split('.')[0], accessScope }],
        });
        for (const selectedType of [undefined, type]) {
          fixture.projectionRows.reverse();
          const response = await listProjectedContents(ctx, {
            type: selectedType,
            visibleTypes: [type],
            page: 1,
            pageSize: 10,
            sortBy: 'title',
            sortDirection: 'asc',
          });
          expect(response.status).toBe(200);
          expect(await response.json()).toMatchObject({
            data: ids.map((id) => ({
              id,
              ...(id === 'a' ? { credentialSource: 'user' } : {}),
              ...(id === 'b' ? { credentialSource: 'organization' } : {}),
            })),
            pagination: { total: ids.length },
            metadata: { isTotalFinal: true },
          });
        }
      }
      const request = { type, page: 1, pageSize: 10, sortBy: 'title', sortDirection: 'asc' } as const;
      const orgScope = `de-musterhausen::account-1::org-1::organization::${type}`;
      const key = `${type}::${orgScope}`;
      fixture.syncStates.set(key, {
        ...fixture.syncStates.get(key)!,
        last_succeeded_at: null,
        is_total_final: false,
        last_failed_at: new Date().toISOString(),
        last_error_code: 'mainserver_credentials_stale',
      });
      fixture.projectionRows = fixture.projectionRows.filter(
        (item) => item.credential_source === 'user'
      );
      const partial = await listProjectedContents(ctx, request);
      expect(await partial.json()).toMatchObject({
        data: [{ id: 'a' }, { id: 'b', credentialSource: 'user' }, { id: 'c' }],
        pagination: { total: 3 },
        metadata: {
          isTotalFinal: false,
          hasBlockingSyncGap: false,
          hasStaleMainserverContent: true,
        },
      });
      if (readModuleId) {
        state.readConfiguredPluginTenantAccess.mockResolvedValue({ allowed: false });
        const disabled = await listProjectedContents(ctx, request);
        expect(disabled.status).toBe(403);
        expect(await disabled.json()).not.toHaveProperty('pagination');
      }
      state.readConfiguredPluginTenantAccess.mockResolvedValue({ allowed: true });
      state.resolveEffectivePermissions.mockResolvedValue({ ok: true, permissions: [] });
      const denied = await listProjectedContents(ctx, request);
      expect(denied.status).toBe(403);
      expect(await denied.json()).not.toHaveProperty('pagination');
    }
  );

  it('computes the latest static page variant before applying filters and the page window', async () => {
    const type = 'static-pages.page';
    const page = (id: string, version: string | null) => ({
      ...projectionRow(type, id, `Impressum ${version ?? ''}`, 'Studio'),
      payload_json: { staticPageVariant: { name: 'impressum', version } },
    });
    fixture.projectionRows = [page('1', null), page('2', '5.2'), page('3', '5.10')];
    markProjected(type, fixture.projectionRows.length);
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [readPermission(type)],
    });
    const query = {
      type,
      page: 2,
      pageSize: 1,
      q: 'impressum',
      sortBy: 'title',
      sortDirection: 'asc',
      staticPageVersion: 'versioned',
    } as const;
    const response = await listProjectedContents(ctx, query);
    expect(await response.json()).toMatchObject({
      data: [{ id: '3', payload: { staticPageVariant: { latest: true, version: '5.10' } } }],
      pagination: { total: 2, page: 2 },
    });
  });

  it('applies construction site title, category and overlap filters before pagination', async () => {
    const type = 'construction-sites.construction-site';
    const site = {
      location: 'Am Markt',
      categoryNames: ['Verkehr'],
      dateStart: '2026-03-01',
      dateEnd: '2026-03-08',
    };
    const row = (id: string, title: string) => ({
      ...projectionRow(type, id, title, 'Studio'),
      owner_organization_id: null,
      authorization_mode: 'exact' as const,
      payload_json: { constructionSiteList: site },
    });
    fixture.projectionRows = [
      row('site-1', 'Brücke West'),
      row('site-2', 'Brücke Ost'),
      {
        ...row('site-3', 'Umleitung'),
        payload_json: { constructionSiteList: { ...site, location: 'Brücke' } },
      },
      { ...row('site-4', 'Brücke'), owner_user_id: 'other-account' },
      {
        ...row('site-5', 'Brücke'),
        payload_json: { constructionSiteList: { ...site, categoryNames: ['Wasser'] } },
      },
      {
        ...row('site-6', 'Brücke'),
        payload_json: { constructionSiteList: { ...site, dateEnd: '2026-03-02' } },
      },
      { ...row('site-7', 'Brücke'), payload_json: {} },
    ];
    markProjected(type, fixture.projectionRows.length);
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [{ ...readPermission(type), accessScope: 'own' }],
    });
    const response = await listProjectedContents(ctx, {
      type,
      page: 2,
      pageSize: 1,
      q: 'Brücke',
      constructionSiteFilters: {
        category: 'Verkehr',
        dateStart: '2026-03-03',
        dateEnd: '2026-03-10',
      },
      sortBy: 'title',
      sortDirection: 'asc',
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: [{ id: 'site-1' }],
      pagination: { page: 2, pageSize: 1, total: 2 },
      metadata: { isTotalFinal: false, availableCount: 2 },
    });
  });

  it.each(['automatic', 'compatibility'])(
    'serves authorized, filtered Jobs from a snapshot during a slow refresh in %s mode',
    async (mode) => {
      process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE = mode;
      const type = 'jobs.job';
      const job = {
        employer: 'Kommune',
        employmentType: 'Vollzeit',
        visible: true,
        publicationDate: '2000-01-01',
        dateEnd: '2099-12-31',
      };
      const ownRow = (id: string, title: string) => ({
        ...projectionRow(type, id, title, 'Studio'),
        owner_organization_id: null,
        authorization_mode: 'exact' as const,
        payload_json: { jobList: job },
      });
      fixture.projectionRows = [
        ownRow('job-1', 'Bauplanung'),
        ownRow('job-2', 'Planung für Verkehr'),
        {
          ...ownRow('job-3', 'Verkehr'),
          payload_json: { jobList: { ...job, employer: 'Planung' } },
        },
        { ...ownRow('job-4', 'Planung'), owner_user_id: 'other-account' },
        { ...ownRow('job-5', 'Planung'), payload_json: {} },
        { ...ownRow('job-6', 'Planung'), authorization_mode: 'credential_visible_compatibility' },
      ];
      const scopeKey = `de-musterhausen::account-1::org-1::${type}`;
      fixture.syncStates.set(`${type}::${scopeKey}`, {
        sync_scope_key: scopeKey,
        last_started_at: null,
        last_succeeded_at: '2020-06-20T10:00:00.000Z',
        last_failed_at: null,
        last_error_code: null,
        last_error_message: null,
        projected_count: fixture.projectionRows.length,
        is_total_final: true,
      });
      state.readConfiguredPluginTenantAccess.mockResolvedValue({ allowed: true });
      state.resolveEffectivePermissions.mockResolvedValue({
        ok: true,
        permissions: [{ ...readPermission(type), accessScope: 'own' }],
      });
      process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
      state.listSvaMainserverProjection.mockImplementation(() => new Promise(() => undefined));
      const query = {
        type,
        page: 2,
        pageSize: 1,
        q: 'Planung',
        jobFilters: { employmentType: 'Vollzeit', visible: 'true', temporal: 'ongoing' },
        sortBy: 'updatedAt',
        sortDirection: 'desc',
      } as const;
      const response = await listProjectedContents(ctx, query);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        data: [{ id: 'job-2' }],
        pagination: { page: 2, pageSize: 1, total: 2 },
        metadata: { isTotalFinal: false, availableCount: 2 },
      });
      await vi.waitFor(() => expect(state.listSvaMainserverProjection).toHaveBeenCalled());
      const requests = state.listSvaMainserverProjection.mock.calls.length;
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        vi.setSystemTime(Date.now() + 27_000);
        const first = await listProjectedContents(ctx, {
          ...query,
          page: 1,
          sortBy: 'title',
          sortDirection: 'asc',
        });
        expect(await first.json()).toMatchObject({
          data: [{ id: 'job-1' }],
          pagination: { page: 1, total: 2 },
          metadata: { isTotalFinal: false },
        });
        expect(state.listSvaMainserverProjection).toHaveBeenCalledTimes(requests);
      } finally {
        vi.useRealTimers();
      }
    }
  );

  it('filters exact category membership before pagination and freezes the complete authorized selection', async () => {
    const contentType = 'events.event-record';
    fixture.projectionRows = [
      {
        ...projectionRow(contentType, 'other-id', 'A', 'Studio'),
        payload_json: { mainserverCategoryIds: ['20'] },
      },
      {
        ...projectionRow(contentType, 'legacy-name', 'B', 'Studio'),
        payload_json: { categoryName: 'Kultur', categoryId: '10', categories: [{ id: '10' }] },
      },
      {
        ...projectionRow(contentType, 'main-category', 'C', 'Studio'),
        payload_json: { mainserverCategoryIds: ['10'] },
      },
      {
        ...projectionRow(contentType, 'member', 'D', 'Studio'),
        payload_json: { mainserverCategoryIds: ['10'] },
      },
      {
        ...projectionRow(contentType, 'other-tenant', 'E', 'Studio'),
        instance_id: 'de-fremd',
        payload_json: { mainserverCategoryIds: ['10'] },
      },
    ];
    markProjected(contentType, 4);
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [
        readPermission(contentType),
        { action: 'content.transferOwnership', resourceType: 'content' },
      ],
    });

    const query = {
      type: contentType,
      categoryId: '10',
      page: 1,
      pageSize: 1,
      sortBy: 'title',
      sortDirection: 'asc',
    } as const;
    const page = await listProjectedContents(ctx, query);
    expect(page.status).toBe(200);
    expect(await page.json()).toMatchObject({
      data: [{ id: 'main-category', ownerDisplayName: 'Studio' }],
      pagination: { total: 2, pageSize: 1 },
    });

    const selection = await listProjectedContents(ctx, query, 'all');
    expect(selection.status).toBe(200);
    const { data } = await selection.json();
    expect(data.map(({ id }: { id: string }) => id)).toEqual(['main-category', 'member']);
    expect(data[0]).not.toHaveProperty('payload');
    expect(data[0]).not.toHaveProperty('ownerDisplayName');
    expect(state.loadContentOwnerNames).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      ctx.user.instanceId,
      [],
      []
    );

    markProjected(contentType, 4, false);
    expect((await listProjectedContents(ctx, query)).status).toBe(200);
    expect((await listProjectedContents(ctx, query, 'all')).status).toBe(409);
  });

  it('reports the projection limit and rejects all-selection even when the sync ended successfully', async () => {
    const contentType = 'events.event-record';
    fixture.projectionRows = [projectionRow(contentType, 'event-1', 'Veranstaltung', 'Studio')];
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [
        readPermission(contentType),
        { action: 'content.transferOwnership', resourceType: 'content' },
      ],
    });
    const query = {
      type: contentType,
      page: 1,
      pageSize: 25,
      sortBy: 'title',
      sortDirection: 'asc',
    } as const;

    markProjected(contentType, 4_999);
    expect((await listProjectedContents(ctx, query, 'all')).status).toBe(200);

    markProjected(contentType, 5_000);
    const page = await listProjectedContents(ctx, query);
    expect(page.status).toBe(200);
    await expect(page.json()).resolves.toMatchObject({
      data: [{ id: 'event-1' }],
      metadata: { selectionLimit: 5_000 },
    });
    expect((await listProjectedContents(ctx, query, 'all')).status).toBe(409);

    markProjected(contentType, 4_999);
    const syncState = fixture.syncStates.get(contentType);
    if (!syncState) throw new Error('Expected a synchronized projection');
    fixture.syncStates.set(contentType, { ...syncState, completed_page: 50 });
    expect((await listProjectedContents(ctx, query, 'all')).status).toBe(409);
  });

  it('sorts imported and Studio-created events by German title order before pagination', async () => {
    const pages = await listTitlePages('events.event-record', [
      '„IM OSTEN – Geschichten aus der Sonderzone“',
      'Ärger im Park',
      '"Zirkus Roncalli"',
      'Flohmarkt von A–Z',
    ]);

    expect(pages.asc).toEqual([
      ['Ärger im Park', 'Flohmarkt von A–Z'],
      ['„IM OSTEN – Geschichten aus der Sonderzone“', '"Zirkus Roncalli"'],
    ]);
    expect(pages.desc).toEqual([
      ['"Zirkus Roncalli"', '„IM OSTEN – Geschichten aus der Sonderzone“'],
      ['Flohmarkt von A–Z', 'Ärger im Park'],
    ]);
  });

  it('sorts local Studio contents and Mainserver events together in the unfiltered list', async () => {
    fixture.projectionRows = [
      projectionRow('events.event-record', 'event-1', '„IM OSTEN“', 'Biletado'),
      localContentRow('content-1', '"Zirkus"'),
      projectionRow('events.event-record', 'event-2', 'Öko-Markt', 'Studio'),
      localContentRow('content-2', 'apfelfest'),
    ];
    markProjected('events.event-record', 2);
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [
        { action: 'content.read', resourceType: 'content' },
        readPermission('events.event-record'),
      ],
    });

    const pages = await readTitlePages({ visibleTypes: ['generic', 'events.event-record'] }, 4);

    expect(pages.asc).toEqual([
      ['apfelfest', '„IM OSTEN“'],
      ['Öko-Markt', '"Zirkus"'],
    ]);
    expect(pages.desc).toEqual([
      ['"Zirkus"', 'Öko-Markt'],
      ['„IM OSTEN“', 'apfelfest'],
    ]);
  });

  it.each(['faq.faq', 'cockpit-cards.cockpit-card'])(
    'preserves the default editorial order for %s before pagination',
    async (contentType) => {
      fixture.projectionRows = [
        ['missing', 'Legacy', {}],
        ['last', 'Apfel', { languageCode: 'de', sortWeight: 10 }],
        ['third', 'Zebra', { languageCode: 'de', sortWeight: 1 }],
        ['second', 'Apfel', { languageCode: ' DE ', sortWeight: 1 }],
        ['first', 'English', { languageCode: 'en', sortWeight: -1 }],
      ].map(([id, title, payload]) => ({
        ...projectionRow(contentType, String(id), String(title), 'Studio'),
        payload_json: payload as Record<string, string | number>,
      }));
      markProjected(contentType, fixture.projectionRows.length);
      state.resolveEffectivePermissions.mockResolvedValue({
        ok: true,
        permissions: [readPermission(contentType)],
      });

      const readPage = async (page: number) => {
        const response = await listProjectedContents(ctx, {
          type: contentType,
          page,
          pageSize: 2,
          sortDirection: 'desc',
        });
        expect(response.status).toBe(200);
        const result = await response.json();
        expect(result.pagination.total).toBe(5);
        return result.data.map(({ title }: { title: string }) => title);
      };

      expect(await readPage(1)).toEqual(['Apfel', 'Zebra']);
      expect(await readPage(2)).toEqual(['Apfel', 'English']);
      expect(await readPage(3)).toEqual(['Legacy']);
    }
  );

  it.each(['poi.point-of-interest', 'faq.faq', 'cockpit-cards.cockpit-card', 'projects.project'])(
    'applies the same title order to %s across pages',
    async (contentType) => {
      const pages = await listTitlePages(contentType, ['Zentrum', '„Apfel“', 'ozean', 'Öko']);

      expect(pages.asc).toEqual([
        ['„Apfel“', 'Öko'],
        ['ozean', 'Zentrum'],
      ]);
      expect(pages.desc).toEqual([
        ['Zentrum', 'ozean'],
        ['Öko', '„Apfel“'],
      ]);
    }
  );
});
