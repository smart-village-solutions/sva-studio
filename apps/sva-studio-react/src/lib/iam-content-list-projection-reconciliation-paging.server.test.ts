import { describe, expect, it, vi } from 'vitest';

import {
  registerProjectionFixture,
  ctx,
  fixture,
  listProjectedContentsForTest as listProjectedContents,
  mapInsertedProjectionRow,
  markMainserverProjectionOutdatedForTest as markMainserverProjectionOutdated,
  refreshProjectedContentsForTest as refreshProjectedContents,
  resetProjectionRuntimeForTest,
  getProjectionTestState,
} from './iam-content-list-projection.test-fixture.js';
import { dispatchAggregatedContentListRequest } from './iam-content-list-api.server.js';
import * as syncStateRepository from './iam-content-list-projection-repository-sync-state.server.js';

const state = getProjectionTestState();

const allowTransferSelection = (resourceType: 'news' | 'surveys') => {
  state.resolveEffectivePermissions.mockResolvedValue({
    ok: true,
    permissions: [
      { action: resourceType + '.read', resourceType, accessScope: 'all' },
      { action: 'content.transferOwnership', resourceType: 'content' },
    ],
  });
};

const requestRefresh = (visibleTypes = ['news.article']) =>
  dispatchAggregatedContentListRequest(
    new Request('https://studio.test/api/v1/iam/contents/refresh', {
      method: 'POST',
      body: JSON.stringify({ visibleTypes, force: true }),
    })
  );

describe('content projection reconciliation paging', () => {
  registerProjectionFixture('shadow');

  it('resolves locally assigned owners for the requested page of public HTML variants', async () => {
    state.readConfiguredPluginTenantAccess.mockResolvedValue({ allowed: true });
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [
        { action: 'static-pages.read', resourceType: 'static-pages', accessScope: 'all' },
      ],
    });
    state.listSvaMainserverStaticPages.mockResolvedValue([
      { id: '18', name: 'impressum', version: null, createdAt: null, updatedAt: null },
      {
        id: '27',
        name: 'impressum',
        version: '5.1',
        createdAt: null,
        updatedAt: '2026-06-22T10:00:00.000Z',
      },
    ]);

    const refresh = await refreshProjectedContents(ctx, {
      visibleTypes: ['static-pages.page'],
      force: true,
    });

    await expect(refresh.json()).resolves.toMatchObject({ data: { status: 'completed' } });
    expect(state.listSvaMainserverStaticPages).toHaveBeenCalledOnce();
    expect(fixture.projectionRows).toEqual([
      expect.objectContaining({
        source_entity_id: '18',
        title: 'impressum',
        payload_json: { staticPageOwnershipSourceId: 'test-interface:impressum', staticPageVariant: { name: 'impressum', version: null } },
      }),
      expect.objectContaining({
        source_entity_id: '27',
        title: 'impressum (5.1)',
        payload_json: { staticPageOwnershipSourceId: 'test-interface:impressum', staticPageVariant: { name: 'impressum', version: '5.1' } },
      }),
    ]);
    state.loadContentOwnerNames.mockResolvedValueOnce(new Map([['27', 'Stadtverwaltung']]));
    const response = await listProjectedContents(ctx, {
      visibleTypes: ['static-pages.page'],
      page: 1,
      pageSize: 1,
      sortBy: 'updatedAt',
      sortDirection: 'asc',
    });

    await expect(response.json()).resolves.toMatchObject({
      data: [
        {
          id: '27',
          contentType: 'static-pages.page',
          title: 'impressum (5.1)',
          ownerDisplayName: 'Stadtverwaltung',
          createdAt: '',
          updatedAt: '2026-06-22T10:00:00.000Z',
        },
      ],
      pagination: { total: 2 },
    });
    expect(state.loadContentOwnerNames).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      ctx.user.instanceId,
      [],
      [{ id: '27', sourceId: 'test-interface:impressum' }]
    );

    state.listSvaMainserverStaticPages.mockResolvedValue([
      { id: '18', name: 'impressum', version: null, createdAt: null, updatedAt: null },
    ]);
    await markMainserverProjectionOutdated(ctx.user.instanceId, 'static-pages.page');
    await refreshProjectedContents(ctx, { visibleTypes: ['static-pages.page'] });

    expect(fixture.projectionRows.map((row) => row.source_entity_id)).toEqual(['18']);
  });

  it('continues mainserver pagination after an empty intermediate page', async () => {
    state.listSvaMainserverEvents.mockImplementation(async ({ page }: { page: number }) => ({
      data:
        page === 1
          ? [
              {
                id: 'event-page-1',
                title: 'Erste Seite',
                contentType: 'events.event-record',
                status: 'published',
                dates: [],
                recurringWeekdays: [],
                categories: [],
                addresses: [],
                contacts: [],
                urls: [],
                mediaContents: [],
                priceInformations: [],
                tags: [],
                visible: true,
                createdAt: '2026-06-20T10:00:00.000Z',
                updatedAt: '2026-06-21T10:00:00.000Z',
              },
            ]
          : page === 3
            ? [
                {
                  id: 'event-page-3',
                  title: 'Dritte Seite',
                  contentType: 'events.event-record',
                  status: 'published',
                  dates: [],
                  recurringWeekdays: [],
                  categories: [],
                  addresses: [],
                  contacts: [],
                  urls: [],
                  mediaContents: [],
                  priceInformations: [],
                  tags: [],
                  visible: true,
                  createdAt: '2026-06-20T10:00:00.000Z',
                  updatedAt: '2026-06-21T10:00:00.000Z',
                },
              ]
            : [],
      pagination: { page, pageSize: 25, hasNextPage: page < 3 },
    }));

    const response = await refreshProjectedContents(ctx, {
      visibleTypes: ['events.event-record'],
      force: true,
    });

    expect(response.status).toBe(200);
    expect(state.listSvaMainserverEvents).toHaveBeenCalledTimes(3);
    expect(state.listSvaMainserverEvents).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        page: 2,
        pageSize: 100,
      })
    );
    expect(fixture.projectionRows.map((row) => row.source_entity_id).sort()).toEqual([
      'event-page-1',
      'event-page-3',
    ]);
  });

  it('loads page 1 of every visible mainserver type with page size 100 before page 2', async () => {
    const calls: string[] = [];

    state.listSvaMainserverNews.mockImplementation(
      async ({ page, pageSize }: { page: number; pageSize: number }) => {
        calls.push(`news:${page}:${pageSize}`);
        return {
          data:
            page === 1
              ? [
                  {
                    id: 'news-page-1',
                    title: 'Neueste Nachricht',
                    contentType: 'news.article',
                    payload: { teaser: 'A' },
                    status: 'published',
                    author: 'Redaktion',
                    createdAt: '2026-06-20T10:00:00.000Z',
                    updatedAt: '2026-06-21T10:00:00.000Z',
                    publishedAt: '2026-06-21T09:00:00.000Z',
                    contentBlocks: [],
                  },
                ]
              : [],
          pagination: { page, pageSize, hasNextPage: page === 1 },
        };
      }
    );

    state.listSvaMainserverEvents.mockImplementation(
      async ({ page, pageSize }: { page: number; pageSize: number }) => {
        calls.push(`events:${page}:${pageSize}`);
        return {
          data:
            page === 1
              ? [
                  {
                    id: 'event-page-1',
                    title: 'Neuester Termin',
                    contentType: 'events.event-record',
                    status: 'published',
                    dates: [],
                    recurringWeekdays: [],
                    categories: [],
                    addresses: [],
                    contacts: [],
                    urls: [],
                    mediaContents: [],
                    priceInformations: [],
                    tags: [],
                    visible: true,
                    createdAt: '2026-06-20T10:00:00.000Z',
                    updatedAt: '2026-06-21T10:00:00.000Z',
                  },
                ]
              : [],
          pagination: { page, pageSize, hasNextPage: page === 1 },
        };
      }
    );

    const response = await refreshProjectedContents(ctx, {
      visibleTypes: ['news.article', 'events.event-record'],
      force: true,
    });

    expect(response.status).toBe(200);
    expect(calls).toEqual(['news:1:100', 'events:1:100', 'news:2:100', 'events:2:100']);
  });

  it.each(['page', 'final'] as const)(
    'continues other content types when a %s write is superseded',
    async (phase) => {
      const supersedeNews = () => {
        const started = fixture.syncStates.get(
          'news.article::de-musterhausen::account-1::org-1::news.article'
        );
        const generation = (started?.generation ?? 0) + 1;
        fixture.syncStates.set(
          'news.article::de-musterhausen::account-1::org-1::user::news.article',
          {
            sync_scope_key: 'de-musterhausen::account-1::org-1::user::news.article',
            last_started_at: '2000-01-01T00:00:00.000Z',
            last_succeeded_at: '2000-01-01T00:00:00.000Z',
            generation,
            completed_generation: generation,
            last_failed_at: null,
            last_error_code: null,
            last_error_message: null,
            projected_count: 0,
          }
        );
      };
      state.listSvaMainserverNews.mockImplementation(async () => {
        if (phase === 'page') supersedeNews();
        return {
          credentialSource: 'user',
          data: [],
          pagination: { page: 1, pageSize: 100, hasNextPage: false },
        };
      });
      state.listSvaMainserverEvents.mockImplementation(async () => {
        if (phase === 'final') supersedeNews();
        return {
          data: [
            {
              id: 'event-after-supersession',
              title: 'Aktuelle Veranstaltung',
              contentType: 'events.event-record',
              status: 'published',
              dates: [],
              recurringWeekdays: [],
              categories: [],
              addresses: [],
              contacts: [],
              urls: [],
              mediaContents: [],
              priceInformations: [],
              tags: [],
              visible: true,
              createdAt: '2026-06-20T10:00:00.000Z',
              updatedAt: '2026-06-21T10:00:00.000Z',
            },
          ],
          pagination: { page: 1, pageSize: 100, hasNextPage: false },
        };
      });

      const response = await refreshProjectedContents(ctx, {
        visibleTypes: ['news.article', 'events.event-record'],
        force: true,
      });
      expect(response.status).toBe(200);
      expect((await response.json()) as { data: { status: string } }).toEqual(
        expect.objectContaining({ data: expect.objectContaining({ status: 'failed' }) })
      );
      expect(fixture.projectionRows).toContainEqual(
        expect.objectContaining({ source_entity_id: 'event-after-supersession' })
      );
      expect(
        fixture.syncStates.get(
          'events.event-record::de-musterhausen::account-1::org-1::events.event-record'
        )?.snapshot_state
      ).toBe('complete_fresh');
    }
  );

  it('loads 582 news entries with no more than six page requests', async () => {
    state.listSvaMainserverNews.mockImplementation(
      async ({ page, pageSize }: { page: number; pageSize: number }) => ({
        data: Array.from({ length: page < 6 ? 100 : 82 }, (_, index) => ({
          id: `news-${page}-${index}`,
          title: `News ${page}-${index}`,
          contentType: 'news.article',
          payload: {},
          status: 'published',
          author: 'Redaktion',
          createdAt: '2026-06-20T10:00:00.000Z',
          updatedAt: '2026-06-21T10:00:00.000Z',
          contentBlocks: [],
        })),
        pagination: { page, pageSize, hasNextPage: page < 6 },
      })
    );

    await refreshProjectedContents(ctx, { visibleTypes: ['news.article'], force: true });

    expect(state.listSvaMainserverNews).toHaveBeenCalledTimes(6);
    expect(fixture.projectionRows).toHaveLength(582);
  });

  it('accepts through HTTP before the hot pages and returns partial rows before reconciliation completes', async () => {
    process.env.SVA_CONTENT_PROJECTION_HOT_COMPLETION_ENABLED = 'true';
    process.env.SVA_CONTENT_PROJECTION_PARTIAL_READS_ENABLED = 'true';
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
    const types = ['news.article', 'poi.point-of-interest'];
    const requestNews = () =>
      dispatchAggregatedContentListRequest(
        new Request('https://studio.test/api/v1/iam/contents?type=news.article')
      );
    let releaseFirstPage: (() => void) | undefined;
    const firstPageGate = new Promise<void>((resolve) => {
      releaseFirstPage = resolve;
    });
    let resolvePageTwo:
      | ((value: {
          data: [];
          skippedInvalidCount: number;
          pagination: { page: number; pageSize: number; hasNextPage: false };
        }) => void)
      | undefined;
    state.listSvaMainserverProjection
      .mockImplementationOnce(async () => {
        await firstPageGate;
        return {
          data: [
            {
              id: 'news-hot-1',
              title: 'Hot Page',
              contentType: 'news.article',
              author: 'Redaktion',
              createdAt: '2026-06-20T10:00:00.000Z',
              updatedAt: '2026-06-21T10:00:00.000Z',
            },
          ],
          skippedInvalidCount: 0,
          pagination: { page: 1, pageSize: 100, hasNextPage: true },
        };
      })
      .mockResolvedValueOnce({
        data: [
          {
            id: 'poi-hot-1',
            title: 'Test location',
            contentType: 'poi.point-of-interest',
            createdAt: '2026-06-20T10:00:00.000Z',
            updatedAt: '2026-06-21T10:00:00.000Z',
          },
        ],
        skippedInvalidCount: 0,
        pagination: { page: 1, pageSize: 100, hasNextPage: false },
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePageTwo = resolve;
          })
      );

    const response = await requestRefresh(types);
    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toMatchObject({ data: { status: 'accepted' } });
    expect(fixture.projectionRows).toEqual([]);
    const coldResponse = await requestNews();
    expect(coldResponse?.status).toBe(200);
    await expect(coldResponse?.json()).resolves.toMatchObject({
      data: [],
      metadata: { isTotalFinal: false, availableCount: 0, hasRunningMainserverSync: true },
    });
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(Date.now() + 5 * 60_000));
      const [repeatedResponse, parallelList] = await Promise.all([requestRefresh(types), requestNews()]);
      await expect(parallelList?.json()).resolves.toMatchObject({
        data: [],
        metadata: { isTotalFinal: false, hasRunningMainserverSync: true },
      });
      await expect(repeatedResponse?.json()).resolves.toMatchObject({
        data: { status: 'already_running' },
      });
      expect(state.listSvaMainserverProjection).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
    releaseFirstPage?.();
    await vi.waitFor(() => expect(resolvePageTwo).toBeTypeOf('function'));
    expect(fixture.projectionRows.map((entry) => entry.source_entity_id)).toEqual([
      'news-hot-1',
      'poi-hot-1',
    ]);
    await expect((await requestNews())?.json()).resolves.toMatchObject({
      data: [{ id: 'news-hot-1' }],
      metadata: {
        isTotalFinal: false,
        mainserverSyncStates: [{ refreshPhase: 'reconciliation' }],
      },
    });
    resolvePageTwo?.({
      data: [],
      skippedInvalidCount: 0,
      pagination: { page: 2, pageSize: 100, hasNextPage: false },
    });
    await vi.waitFor(() =>
      expect(
        fixture.syncStates.get('news.article::de-musterhausen::account-1::org-1::news.article')
          ?.last_succeeded_at
      ).toEqual(expect.any(String))
    );
    await expect((await requestNews())?.json()).resolves.toMatchObject({
      data: [{ id: 'news-hot-1' }],
      metadata: { isTotalFinal: true, totalCount: 1 },
    });
  });

  it('holds the rollback POST until the last page is persisted', async () => {
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
    process.env.SVA_CONTENT_PROJECTION_HOT_COMPLETION_ENABLED = 'false';
    let releaseLastPage: (() => void) | undefined;
    const lastPage = new Promise<void>((resolve) => {
      releaseLastPage = resolve;
    });
    state.listSvaMainserverProjection.mockImplementation(async ({ page }: { page: number }) => {
      if (page === 2) await lastPage;
      return {
        data: [],
        skippedInvalidCount: 0,
        pagination: { page, pageSize: 100, hasNextPage: page === 1 },
      };
    });
    const settled = vi.fn();
    const response = requestRefresh().then((result) => {
      settled();
      return result;
    });
    try {
      await vi.waitFor(() => expect(state.listSvaMainserverProjection).toHaveBeenCalledTimes(2));
      expect(settled).not.toHaveBeenCalled();
    } finally {
      releaseLastPage?.();
    }
    await expect((await response)?.json()).resolves.toMatchObject({
      data: { status: 'completed', syncStates: [{ isTotalFinal: true, isSyncRunning: false }] },
    });
  });

  it('refuses a failed run registration before contacting the source', async () => {
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
    process.env.SVA_CONTENT_PROJECTION_HOT_COMPLETION_ENABLED = 'true';
    const register = vi
      .spyOn(syncStateRepository, 'markProjectionSyncStarted')
      .mockRejectedValueOnce(new Error('registration unavailable'));
    try {
      const response = await requestRefresh();
      expect(response?.status).toBe(503);
      expect(state.loggerError).toHaveBeenCalledWith(
        'mainserver_projection_registration_failed',
        expect.anything()
      );
      expect(state.listSvaMainserverProjection).not.toHaveBeenCalled();
    } finally {
      register.mockRestore();
    }
  });

  it('restarts an accepted, interrupted refresh and discards a late page from the previous run', async () => {
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
    process.env.SVA_CONTENT_PROJECTION_HOT_COMPLETION_ENABLED = 'true';
    let releaseInterruptedPage: (() => void) | undefined;
    const interruptedPage = new Promise<void>((resolve) => {
      releaseInterruptedPage = resolve;
    });
    const sourcePage = (id: string) => ({
      data: [{
        id,
        contentType: 'news.article',
        title: id,
        createdAt: '2026-06-20T10:00:00.000Z',
        updatedAt: '2026-06-21T10:00:00.000Z',
      }],
      skippedInvalidCount: 0,
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });
    state.listSvaMainserverProjection
      .mockImplementationOnce(async () => {
        await interruptedPage;
        return sourcePage('before-restart');
      })
      .mockResolvedValueOnce(sourcePage('after-restart'));
    const post = await refreshProjectedContents(ctx, { visibleTypes: ['news.article'], force: true });
    await expect(post.json()).resolves.toMatchObject({ data: { status: 'accepted' } });
    await vi.waitFor(() => expect(state.listSvaMainserverProjection).toHaveBeenCalledTimes(1));

    resetProjectionRuntimeForTest();
    const query = { page: 1, pageSize: 25, type: 'news.article', sortBy: 'updatedAt', sortDirection: 'desc' } as const;
    await listProjectedContents(ctx, query);
    await vi.waitFor(() =>
      expect(fixture.projectionRows).toEqual([
        expect.objectContaining({ source_entity_id: 'after-restart' }),
      ])
    );
    releaseInterruptedPage?.();
    await interruptedPage;
    await vi.waitFor(async () => {
      const response = await listProjectedContents(ctx, query);
      await expect(response.json()).resolves.toMatchObject({ data: [{ id: 'after-restart' }] });
    });
  });

  it('persists slim projection rows without a fachliche payload', async () => {
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
    state.listSvaMainserverProjection.mockResolvedValue({
      data: [
        {
          id: 'news-slim-1',
          contentType: 'news.article',
          title: 'Kompakt',
          createdAt: '2026-06-20T10:00:00.000Z',
          updatedAt: '2026-06-21T10:00:00.000Z',
        },
      ],
      skippedInvalidCount: 0,
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });

    await refreshProjectedContents(ctx, { visibleTypes: ['news.article'], force: true });

    expect(state.listSvaMainserverProjection).toHaveBeenCalledWith(
      expect.objectContaining({
        genericTypeOwnership: {
          FAQ: 'faq.faq',
          COCKPIT_CARD: 'cockpit-cards.cockpit-card',
          ConstructionSite: 'construction-sites.construction-site',
          Job: 'jobs.job',
          FeaturedProject: 'projects.project',
          Voucher: 'vouchers.voucher',
        },
      })
    );
    expect(fixture.projectionRows).toEqual([
      expect.objectContaining({ source_entity_id: 'news-slim-1', payload_json: {} }),
    ]);
  });

  it.each([
    [true, false, 'published'],
    [false, true, 'draft'],
  ] as const)(
    'projects POI visibility %s independently of active %s',
    async (visible, active, status) => {
      process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
      state.listSvaMainserverProjection.mockResolvedValue({
        data: [
          {
            id: 'poi-slim-1',
            contentType: 'poi.point-of-interest',
            title: 'Ort',
            mapPosition: { latitude: 52, longitude: 13 },
            visible,
            active,
            createdAt: '2026-06-20T10:00:00.000Z',
            updatedAt: '2026-06-21T10:00:00.000Z',
          },
        ],
        skippedInvalidCount: 0,
        pagination: { page: 1, pageSize: 100, hasNextPage: false },
      });
      await refreshProjectedContents(ctx, { visibleTypes: ['poi.point-of-interest'], force: true });
      expect(fixture.projectionRows).toEqual([
        expect.objectContaining({
          source_entity_id: 'poi-slim-1',
          status,
          payload_json: { mapPosition: { latitude: 52, longitude: 13 } },
        }),
      ]);
    }
  );

  it('blocks slim projection before the upstream call when credentials are not ready', async () => {
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'partial_credentials',
      missingAttributeNames: ['mainserverUserApplicationSecret'],
    });
    const { loadMainserverProjectionPage } =
      await import('./iam-content-list-projection-source.server.js');

    await expect(
      loadMainserverProjectionPage(
        {
          instanceId: 'de-musterhausen',
          keycloakSubject: 'kc-user-1',
          actorAccountId: 'account-1',
          contentType: 'news.article',
          organizationId: 'org-1',
          actingPrincipalType: 'user',
        },
        { page: 1, pageSize: 100 }
      )
    ).rejects.toMatchObject({ code: 'mainserver_credentials_partial' });
    expect(state.listSvaMainserverProjection).not.toHaveBeenCalled();
  });

  it('persists a stable credential-readiness error without calling the upstream', async () => {
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'partial_credentials',
      missingAttributeNames: ['mainserverUserApplicationSecret'],
    });

    const response = await refreshProjectedContents(ctx, {
      visibleTypes: ['news.article'],
      force: true,
    });
    const payload = (await response.json()) as { data: { status: string } };

    expect(payload.data.status).toBe('failed');
    expect(state.listSvaMainserverProjection).not.toHaveBeenCalled();
    expect(
      fixture.syncStates.get('news.article::de-musterhausen::account-1::org-1::news.article')
    ).toEqual(
      expect.objectContaining({
        last_failed_at: expect.any(String),
        last_error_code: 'mainserver_credentials_partial',
      })
    );
  });

  it('restores the credential cooldown per principal from persisted sync state', async () => {
    const scopeKey = 'de-musterhausen::account-1::org-1::user::news.article';
    fixture.syncStates.set(`news.article::${scopeKey}`, {
      sync_scope_key: scopeKey,
      last_started_at: new Date().toISOString(),
      last_succeeded_at: null,
      last_failed_at: new Date(Date.now() - 60_000).toISOString(),
      last_error_code: 'mainserver_credentials_missing',
      last_error_message: 'Mainserver-Credentials sind nicht einsatzbereit.',
      projected_count: 0,
    });
    const { resetContentProjectionRuntimeStateForTests, triggerMainserverProjectionRefreshBatch } =
      await import('./iam-content-list-projection-sync.server.js');
    resetContentProjectionRuntimeStateForTests();

    const target = {
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-user-1',
      actorAccountId: 'account-1',
      organizationId: 'org-1',
      contentType: 'news.article',
      actingPrincipalType: 'user',
    } as const;
    await triggerMainserverProjectionRefreshBatch([target], {
      force: false,
      awaitCompletion: true,
      trigger: 'scheduler',
    });
    expect(state.listSvaMainserverNews).not.toHaveBeenCalled();

    state.listSvaMainserverNews.mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });
    await triggerMainserverProjectionRefreshBatch(
      [{ ...target, keycloakSubject: 'kc-user-2', actorAccountId: 'account-2' }],
      { force: false, awaitCompletion: true, trigger: 'scheduler' }
    );
    expect(state.listSvaMainserverNews).toHaveBeenCalledTimes(1);
  });

  it.each(['slim', 'legacy'])(
    'filters synchronized %s news by assigned categories',
    async (mode) => {
      process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = mode;
      state.resolveEffectivePermissions.mockResolvedValue({
        ok: true,
        permissions: [{ action: 'news.read', resourceType: 'news' }],
      });
      const base = {
        contentType: 'news.article',
        title: 'Beitrag',
        author: 'Redaktion',
        createdAt: '2026-06-20T10:00:00.000Z',
        updatedAt: '2026-06-21T10:00:00.000Z',
      };
      const pagination = { page: 1, pageSize: 100, hasNextPage: false };
      state.listSvaMainserverProjection.mockResolvedValue({
        data: [
          { ...base, id: 'matching', categoryIds: ['10'] },
          { ...base, id: 'unrelated', categoryIds: ['20'] },
        ],
        skippedInvalidCount: 0,
        pagination,
      });
      state.listSvaMainserverNews.mockResolvedValue({
        data: [
          { ...base, id: 'matching', categories: [{ id: '10', name: 'Kultur' }] },
          {
            ...base,
            id: 'unrelated',
            categories: [],
            payload: {
              categoryId: '10',
              categories: [{ id: '10' }],
              mainserverCategoryIds: ['10'],
            },
          },
        ],
        pagination,
      });

      await refreshProjectedContents(ctx, { visibleTypes: ['news.article'], force: true });
      const response = await listProjectedContents(ctx, {
        type: 'news.article',
        categoryId: '10',
        page: 1,
        pageSize: 25,
        sortBy: 'title',
        sortDirection: 'asc',
      });

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        data: [expect.objectContaining({ id: 'matching' })],
        pagination: { total: 1 },
      });
    }
  );

  it('persists the FAQ language code from slim projection rows', async () => {
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [{ action: 'faq.read', resourceType: 'faq' }],
    });
    state.listSvaMainserverProjection.mockResolvedValue({
      data: [
        {
          id: 'faq-slim-1',
          contentType: 'faq.faq',
          title: 'Frage',
          languageCode: 'de',
          createdAt: '2026-06-20T10:00:00.000Z',
          updatedAt: '2026-06-21T10:00:00.000Z',
        },
      ],
      skippedInvalidCount: 0,
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });

    await refreshProjectedContents(ctx, { visibleTypes: ['faq.faq'], force: true });

    expect(fixture.projectionRows).toEqual([
      expect.objectContaining({
        source_entity_id: 'faq-slim-1',
        payload_json: { languageCode: 'de' },
      }),
    ]);
  });

  it.each(['slim', 'legacy'])(
    'persists the voucher POI ID from %s projection rows',
    async (mode) => {
      process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = mode;
      state.resolveEffectivePermissions.mockResolvedValue({
        ok: true,
        permissions: [{ action: 'vouchers.read', resourceType: 'vouchers' }],
      });
      state.listSvaMainserverProjection.mockResolvedValue({
        data: [
          {
            id: 'faq-slim-1',
            contentType: 'vouchers.voucher',
            title: 'Frage',
            pointOfInterestId: '33394',
            createdAt: '2026-06-20T10:00:00.000Z',
            updatedAt: '2026-06-21T10:00:00.000Z',
          },
        ],
        skippedInvalidCount: 0,
        pagination: { page: 1, pageSize: 100, hasNextPage: false },
      });

      state.listSvaMainserverGenericItems.mockResolvedValue({
        data: [
          {
            id: 'faq-slim-1',
            contentType: 'generic-items.generic-item',
            genericType: 'Voucher',
            title: 'Gutschein',
            pointOfInterestId: '33394',
            createdAt: '2026-06-20T10:00:00.000Z',
            updatedAt: '2026-06-21T10:00:00.000Z',
          },
        ],
        pagination: { page: 1, pageSize: 100, hasNextPage: false },
      });
      await refreshProjectedContents(ctx, { visibleTypes: ['vouchers.voucher'], force: true });

      expect(fixture.projectionRows).toEqual([
        expect.objectContaining({
          source_entity_id: 'faq-slim-1',
          payload_json: expect.objectContaining({ pointOfInterestId: '33394' }),
        }),
      ]);
    }
  );

  it('keeps prior rows, counts skipped rows across pages and blocks selection after a partial sync', async () => {
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
    process.env.SVA_CONTENT_PROJECTION_PARTIAL_READS_ENABLED = 'true';
    allowTransferSelection('news');
    fixture.projectionRows = [
      mapInsertedProjectionRow({
        id: 'news-legacy-1',
        instance_id: 'de-musterhausen',
        projection_scope_key: 'de-musterhausen::account-1::org-1::news.article',
        organization_id: 'org-1',
        owner_subject_id: null,
        owner_user_id: null,
        owner_organization_id: null,
        content_type: 'news.article',
        title: 'Bestehende News',
        published_at: null,
        publish_from: null,
        publish_until: null,
        created_at: '2026-06-20T10:00:00.000Z',
        created_by: 'mainserver',
        updated_at: '2026-06-21T10:00:00.000Z',
        updated_by: 'mainserver',
        author_display_mode: 'organization',
        author_display_name: 'Redaktion',
        payload_json: {},
        status: 'published',
        validation_state: 'valid',
        history_ref: 'mainserver:news.article:news-legacy-1',
        current_revision_ref: null,
        last_audit_event_ref: null,
        source_data_provider_id: null,
        source_data_provider_name: null,
        credential_source: 'organization',
        credential_fingerprint: null,
        authorization_mode: 'credential_visible_compatibility',
        source_system: 'mainserver',
        source_entity_type: 'news.article',
        source_entity_id: 'news-legacy-1',
      }),
    ];
    state.listSvaMainserverProjection.mockResolvedValueOnce({
      data: [],
      skippedInvalidCount: 1,
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });
    const refresh = () =>
      refreshProjectedContents(ctx, { visibleTypes: ['news.article'], force: true });
    await refresh();
    expect(fixture.projectionRows.map((row) => row.source_entity_id)).toEqual(['news-legacy-1']);

    state.listSvaMainserverProjection.mockClear();
    state.listSvaMainserverProjection.mockImplementation(async ({ page }: { page: number }) => ({
      data:
        page === 2
          ? []
          : [
              {
                id: 'news-page-' + page,
                contentType: 'news.article',
                title: 'Seite ' + page,
                createdAt: '2026-06-20T10:00:00.000Z',
                updatedAt: '2026-06-21T10:00:00.000Z',
              },
            ],
      skippedInvalidCount: [0, 2, 1][page - 1],
      pagination: { page, pageSize: 100, hasNextPage: page < 3 },
    }));

    await refresh();

    const query = { type: 'news.article', page: 1, pageSize: 25, sortDirection: 'asc' } as const;
    const result = await (await listProjectedContents(ctx, query)).json();
    expect(result.data.map((item: { id: string }) => item.id).sort()).toEqual([
      'news-legacy-1',
      'news-page-1',
      'news-page-3',
    ]);
    expect(result.metadata).toMatchObject({
      availableCount: 3,
      isTotalFinal: false,
      hasRunningMainserverSync: false,
      mainserverSyncStates: [{ skippedInvalidCount: 3, lastErrorCode: 'projection_invalid_rows' }],
    });
    expect(result.metadata).not.toHaveProperty('totalCount');
    expect((await listProjectedContents(ctx, query, 'all')).status).toBe(409);
    expect(state.listSvaMainserverProjection).toHaveBeenCalledTimes(3);
  });

  it('continues slim GenericItem projection pages from the returned upstream scan offset', async () => {
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
    state.listSvaMainserverProjection
      .mockResolvedValueOnce({
        data: [
          {
            id: 'generic-slim-1',
            contentType: 'generic-items.generic-item',
            title: 'Allgemein 1',
            createdAt: '2026-06-20T10:00:00.000Z',
            updatedAt: '2026-06-21T10:00:00.000Z',
          },
        ],
        skippedInvalidCount: 0,
        pagination: {
          page: 1,
          pageSize: 100,
          hasNextPage: true,
          nextGenericItemScanOffset: 237,
        },
      })
      .mockResolvedValueOnce({
        data: [
          {
            id: 'generic-slim-2',
            contentType: 'generic-items.generic-item',
            title: 'Allgemein 2',
            createdAt: '2026-06-20T10:00:00.000Z',
            updatedAt: '2026-06-21T10:00:00.000Z',
          },
        ],
        skippedInvalidCount: 0,
        pagination: { page: 2, pageSize: 100, hasNextPage: false },
      });

    await refreshProjectedContents(ctx, {
      visibleTypes: ['generic-items.generic-item'],
      force: true,
    });

    expect(state.listSvaMainserverProjection).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        page: 2,
        pageSize: 100,
        genericItemScanOffset: 237,
      })
    );
  });

  it('continues slim projection beyond page 50 and maps the last point', async () => {
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
    allowTransferSelection('news');
    state.listSvaMainserverProjection.mockImplementation(
      async ({ page, pageSize }: { page: number; pageSize: number }) => ({
        data: Array.from({ length: page === 51 ? 1 : pageSize }, (_, i) => ({
          id: 'n' + page + '-' + i,
          contentType: 'news.article',
          title: 'Title',
          mapPosition: { latitude: page, longitude: 13 },
          createdAt: '2026-06-20T10:00:00.000Z',
          updatedAt: '2026-06-21T10:00:00.000Z',
        })),
        skippedInvalidCount: 0,
        pagination: { page, pageSize, hasNextPage: page < 51 },
      })
    );
    await refreshProjectedContents(ctx, { visibleTypes: ['news.article'], force: true });
    expect(fixture.projectionRows).toHaveLength(5001);
    const result = await listProjectedContents(
      ctx,
      { page: 1, pageSize: 25, sortDirection: 'desc', visibleTypes: ['news.article'] },
      undefined,
      {}
    );
    expect(await result.json()).toMatchObject({ matching: 5001, extent: [13, 1, 13, 51] });
    const query = { type: 'news.article', page: 1, pageSize: 25, sortDirection: 'asc' } as const;
    await expect((await listProjectedContents(ctx, query)).json()).resolves.toMatchObject({
      metadata: { isTotalFinal: true, totalCount: 5_001, selectionLimit: 5_000 },
    });
    expect((await listProjectedContents(ctx, query, 'all')).status).toBe(409);
  });
  it('stops repeated slim pages without declaring a complete snapshot', async () => {
    process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
    state.listSvaMainserverProjection.mockImplementation(async ({ page }: { page: number }) => ({
      data: [
        {
          id: 'repeat',
          contentType: 'news.article',
          title: 'Title',
          createdAt: '2026-06-20T10:00:00.000Z',
          updatedAt: '2026-06-21T10:00:00.000Z',
        },
      ],
      skippedInvalidCount: 0,
      pagination: { page, pageSize: 100, hasNextPage: true },
    }));
    await refreshProjectedContents(ctx, { visibleTypes: ['news.article'], force: true });
    expect(state.listSvaMainserverProjection).toHaveBeenCalledTimes(2);
    expect([...fixture.syncStates.values()]).toContainEqual(
      expect.objectContaining({ is_total_final: false })
    );
  });

  it.each([5_000, 5_001])(
    'distinguishes a complete survey response from cutoff at %i rows',
    async (size) => {
      process.env.SVA_CONTENT_PROJECTION_ADAPTER_MODE = 'slim';
      process.env.SVA_CONTENT_PROJECTION_PARTIAL_READS_ENABLED = 'true';
      allowTransferSelection('surveys');
      const data = Array.from({ length: size }, (_, index) => ({
        id: `survey-${index}`,
        contentType: 'surveys.survey',
        title: `Umfrage ${index}`,
        createdAt: '2026-06-20T10:00:00.000Z',
        updatedAt: '2026-06-21T10:00:00.000Z',
      }));
      state.listSvaMainserverProjection
        .mockResolvedValueOnce({
          data: [{ ...data[0], id: 'survey-previous' }],
          skippedInvalidCount: 0,
          pagination: { page: 1, pageSize: 1, hasNextPage: false },
        })
        .mockResolvedValue({
          data,
          skippedInvalidCount: 0,
          pagination: { page: 1, pageSize: size, hasNextPage: false },
        });

      const refresh = () =>
        refreshProjectedContents(ctx, { visibleTypes: ['surveys.survey'], force: true });
      await refresh();
      expect(fixture.projectionRows.map((row) => row.source_entity_id)).toEqual([
        'survey-previous',
      ]);
      await refresh();

      expect(fixture.projectionRows).toHaveLength(size);
      expect(fixture.projectionRows.some((row) => row.source_entity_id === 'survey-previous')).toBe(
        size === 5_001
      );
      expect(fixture.projectionRows.some((row) => row.source_entity_id === 'survey-5000')).toBe(
        false
      );
      const query = {
        type: 'surveys.survey',
        page: 1,
        pageSize: 25,
        sortDirection: 'asc',
      } as const;
      const { metadata } = await (await listProjectedContents(ctx, query)).json();
      expect(metadata.isTotalFinal).toBe(size === 5_000);
      expect(metadata.totalCount).toBe(size === 5_000 ? 5_000 : undefined);
      expect(metadata.availableCount).toBe(size);
      expect((await listProjectedContents(ctx, query, 'all')).status).toBe(409);
      expect([...fixture.syncStates.values()]).toContainEqual(
        expect.objectContaining({
          is_total_final: size === 5_000,
          last_error_code: size === 5_000 ? null : 'projection_limit_reached',
        })
      );
    }
  );

  it('does not mark a partially persisted progressive refresh as successful when a later page fails', async () => {
    state.listSvaMainserverNews
      .mockResolvedValueOnce({
        data: [
          {
            id: 'news-page-1',
            title: 'Seite 1',
            contentType: 'news.article',
            payload: { teaser: 'A' },
            status: 'published',
            author: 'Redaktion',
            createdAt: '2026-06-20T10:00:00.000Z',
            updatedAt: '2026-06-21T10:00:00.000Z',
            publishedAt: '2026-06-21T09:00:00.000Z',
            contentBlocks: [],
          },
        ],
        pagination: { page: 1, pageSize: 25, hasNextPage: true },
      })
      .mockRejectedValueOnce(Object.assign(new Error('private upstream response'), { code: 'network_error' }));

    const response = await listProjectedContents(ctx, {
      page: 1,
      pageSize: 25,
      visibleTypes: ['news.article'],
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });
    const payload = (await response.json()) as {
      metadata: {
        mainserverSyncStates: Array<{
          contentType: string;
          hasSnapshot: boolean;
          lastSucceededAt?: string;
          lastErrorCode?: string;
        }>;
      };
    };

    expect(response.status).toBe(200);
    await vi.waitFor(() =>
      expect(fixture.projectionRows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            source_entity_id: 'news-page-1',
            projection_scope_key: 'de-musterhausen::account-1::org-1::news.article',
          }),
        ])
      )
    );
    expect(payload.metadata.mainserverSyncStates).toEqual([
      expect.objectContaining({
        contentType: 'news.article',
        hasSnapshot: false,
      }),
    ]);
    await vi.waitFor(() => {
      expect(
        fixture.syncStates.get('news.article::de-musterhausen::account-1::org-1::news.article')
      ).toEqual(
        expect.objectContaining({
          last_succeeded_at: null,
          last_failed_at: expect.any(String),
          last_error_code: 'network_error',
        })
      );
    });
    const started = state.loggerInfo.mock.calls.find(([event]) => event === 'mainserver_projection_started');
    expect(started?.[1]).toMatchObject({ refresh_run_id: expect.any(String) });
    expect(state.loggerWarn).toHaveBeenCalledWith(
      'mainserver_projection_page_failed',
      expect.objectContaining({
        refresh_run_id: started?.[1].refresh_run_id,
        error_code: 'network_error',
        phase: 'page',
        page: 2,
      })
    );
    expect(JSON.stringify(state.loggerWarn.mock.calls)).not.toContain('private upstream response');
    const coldResponse = await dispatchAggregatedContentListRequest(
      new Request('https://studio.test/api/v1/iam/contents?type=news.article')
    );
    expect(coldResponse?.status).toBe(503);
    await expect(coldResponse?.json()).resolves.toMatchObject({
      error: {
        safeDetails: {
          sync_error_code: 'network_error',
          run_id: started?.[1].refresh_run_id,
        },
      },
    });
    process.env.SVA_CONTENT_PROJECTION_PARTIAL_READS_ENABLED = 'true';
    const partialResponse = await dispatchAggregatedContentListRequest(
      new Request('https://studio.test/api/v1/iam/contents?type=news.article')
    );
    expect(partialResponse?.status).toBe(200);
    await expect(partialResponse?.json()).resolves.toMatchObject({
      data: [{ id: 'news-page-1' }],
      metadata: {
        isTotalFinal: false,
        hasRunningMainserverSync: false,
        mainserverSyncStates: [{ hasSnapshot: true, lastErrorCode: 'network_error' }],
      },
    });
  });

  it('marks empty mainserver POI projections as successful snapshots', async () => {
    state.listSvaMainserverPoi.mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });

    const response = await refreshProjectedContents(ctx, {
      visibleTypes: ['poi.point-of-interest'],
      force: true,
    });
    const payload = (await response.json()) as {
      data: {
        status: string;
        syncStates: Array<{ contentType: string; hasSnapshot: boolean }>;
      };
    };

    expect(response.status).toBe(200);
    expect(payload.data.status).toBe('completed');
    expect(payload.data.syncStates).toEqual([
      expect.objectContaining({
        contentType: 'poi.point-of-interest',
        hasSnapshot: true,
      }),
    ]);
    expect(fixture.projectionRows).toEqual([]);
    expect(fixture.syncStates.get('poi.point-of-interest')).toEqual(
      expect.objectContaining({
        last_error_code: null,
        projected_count: 0,
      })
    );
  });
});
