import { describe, expect, it, vi } from 'vitest';

import {
  registerProjectionFixture,
  ctx,
  fixture,
  listProjectedContentsForTest as listProjectedContents,
  refreshProjectedContentsForTest as refreshProjectedContents,
  getProjectionTestState,
} from './iam-content-list-projection.test-fixture.js';

import {
  enrichProjectionItemsWithAccess,
  resolveProjectionActorAccountId,
} from './iam-content-list-projection-authorization.server.js';

import { reauthorizeProjectionRecovery } from './iam-content-list-projection.server';

const state = getProjectionTestState();

describe('content projection authorization and blocking', () => {
  registerProjectionFixture();

  it('distinguishes own deletion from team updates and instance reads', () => {
    const item = {
      id: '1', instanceId: 'test', contentType: 'events.event-record', title: 'Event',
      createdAt: '', updatedAt: '', createdBy: 'me', updatedBy: 'me', author: 'me',
      authorDisplayMode: 'user', payload: {}, status: 'draft', validationState: 'valid', historyRef: '1',
    } as const;
    const rows = enrichProjectionItemsWithAccess('test', 'A', [
      { ...item, ownerUserId: 'me' }, { ...item, ownerOrganizationId: 'A' },
      { ...item, ownerOrganizationId: 'B' }, item,
    ], [
      { action: 'events.update', resourceType: 'events', accessScope: 'organization' },
      { action: 'events.delete', resourceType: 'events', accessScope: 'own' },
    ], 'me');
    expect(rows.map(({access}) => [access?.canUpdate, access?.canDelete])).toEqual([
      [true, true], [true, false], [false, false], [false, false],
    ]);
  });

  it.each([
    ['jobs', 'jobs.job'],
    ['construction-sites', 'construction-sites.construction-site'],
  ])('refuses the %s projection when the tenant module is disabled', async (moduleId, type) => {
    state.readConfiguredPluginTenantAccess.mockResolvedValue({ allowed: false });
    const response = await listProjectedContents(ctx, {
      page: 1,
      pageSize: 25,
      type,
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });

    expect(response.status).toBe(403);
    expect(state.readConfiguredPluginTenantAccess).toHaveBeenCalledWith(ctx.user.instanceId, moduleId);
    expect(state.withInstanceScopedDb).not.toHaveBeenCalled();
  });

  it('refuses to load static pages without the tenant module', async () => {
    state.readConfiguredPluginTenantAccess.mockResolvedValue({ allowed: false });
    const response = await listProjectedContents(ctx, {
      page: 1,
      pageSize: 25,
      type: 'static-pages.page',
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });

    expect(response.status).toBe(403);
    expect(state.readConfiguredPluginTenantAccess).toHaveBeenCalledWith(
      ctx.user.instanceId,
      'static-pages'
    );
    expect(state.authorizeContentPrimitiveForUser).not.toHaveBeenCalled();
    expect(state.listSvaMainserverStaticPages).not.toHaveBeenCalled();
  });

  it('requires the static pages Fachleserecht in the automatic mode', async () => {
    const response = await refreshProjectedContents(ctx, { visibleTypes: ['static-pages.page'] });
    expect(response.status).toBe(403);
    expect(state.listSvaMainserverStaticPages).not.toHaveBeenCalled();
  });

  it('uses the tenant-bound actor lookup without provisioning accounts', async () => {
    await expect(
      resolveProjectionActorAccountId({
        ctx,
        instanceId: 'de-musterhausen',
        mainserverTypes: ['news.article'],
        visibilityRules: [],
        permissions: [],
      })
    ).resolves.toBe('account-1');
    expect(state.resolveActorAccountIdWithProvision).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      keycloakSubject: ctx.user.id,
      mayProvisionMissingActorMembership: false,
    });
    expect(state.withInstanceScopedDb).not.toHaveBeenCalled();
  });

  it('does not let a recovery flag bypass content-read authorization', async () => {
    state.resolveEffectivePermissions.mockResolvedValue({ ok: true, permissions: [] });
    const response = await refreshProjectedContents(ctx, {
      visibleTypes: ['news.article'],
      recoverCredentials: true,
    });
    expect(response.status).toBe(403);
    expect(state.readEffectiveSvaMainserverCredentialsWithStatus).not.toHaveBeenCalled();
    expect(state.withInstanceScopedDb).not.toHaveBeenCalled();
  });

  it('derives row access from the resolved permissions without per-item reauthorization calls', async () => {
    fixture.projectionRows = [
      {
        id: 'content-1',
        instance_id: 'de-musterhausen',
        organization_id: 'org-1',
        owner_subject_id: null,
        owner_user_id: 'account-1',
        owner_organization_id: 'org-1',
        content_type: 'generic',
        title: 'Visible',
        published_at: null,
        publish_from: null,
        publish_until: null,
        created_at: '2026-06-20T10:00:00.000Z',
        created_by: 'account-1',
        updated_at: '2026-06-21T10:00:00.000Z',
        updated_by: 'account-1',
        author_display_name: 'Alice',
        payload_json: {},
        status: 'published',
        validation_state: 'valid',
        history_ref: 'history-1',
        current_revision_ref: null,
        last_audit_event_ref: null,
        source_system: 'iam',
        source_entity_type: 'iam.contents',
        source_entity_id: 'content-1',
      },
    ];
    state.authorizeContentPrimitiveForUser.mockImplementation(
      async ({ action }: { action: string }) =>
        action === 'content.read'
          ? {
              ok: true,
              actor: {
                instanceId: 'de-musterhausen',
                keycloakSubject: 'kc-user-1',
              },
              permissions: [
                { action: 'content.read', resourceType: 'content' },
                { action: 'content.create', resourceType: 'content' },
                { action: 'content.updateMetadata', resourceType: 'content' },
              ],
            }
          : {
              ok: false,
              status: 403,
              error: 'forbidden',
              message: 'forbidden',
            }
    );
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [
        { action: 'content.read', resourceType: 'content' },
        { action: 'content.create', resourceType: 'content' },
        { action: 'content.updateMetadata', resourceType: 'content' },
      ],
    });

    const response = await listProjectedContents(ctx, {
      page: 1,
      pageSize: 25,
      visibleTypes: ['generic'],
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });

    await expect(response.json()).resolves.toMatchObject({
      data: [
        expect.objectContaining({
          id: 'content-1',
          access: expect.objectContaining({
            state: 'editable',
            canCreate: true,
            canUpdate: true,
          }),
        }),
      ],
    });
    expect(state.authorizeContentPrimitiveForUser).not.toHaveBeenCalled();
  });

  it('keeps own-scoped readers on the list and filters rows by creator later', async () => {
    fixture.projectionRows = [
      {
        id: 'content-1',
        instance_id: 'de-musterhausen',
        organization_id: 'org-1',
        owner_subject_id: null,
        owner_user_id: 'account-1',
        owner_organization_id: 'org-1',
        content_type: 'generic',
        title: 'Own Row',
        published_at: null,
        publish_from: null,
        publish_until: null,
        created_at: '2026-06-20T10:00:00.000Z',
        created_by: 'account-1',
        updated_at: '2026-06-21T10:00:00.000Z',
        updated_by: 'account-1',
        author_display_name: 'Alice',
        payload_json: {},
        status: 'published',
        validation_state: 'valid',
        history_ref: 'history-1',
        current_revision_ref: null,
        last_audit_event_ref: null,
        source_system: 'iam',
        source_entity_type: 'iam.contents',
        source_entity_id: 'content-1',
      },
      {
        id: 'content-2',
        instance_id: 'de-musterhausen',
        organization_id: 'org-1',
        owner_subject_id: null,
        owner_user_id: 'account-9',
        owner_organization_id: 'org-1',
        content_type: 'generic',
        title: 'Other Row',
        published_at: null,
        publish_from: null,
        publish_until: null,
        created_at: '2026-06-20T10:00:00.000Z',
        created_by: 'account-9',
        updated_at: '2026-06-21T10:00:00.000Z',
        updated_by: 'account-9',
        author_display_name: 'Bob',
        payload_json: {},
        status: 'published',
        validation_state: 'valid',
        history_ref: 'history-2',
        current_revision_ref: null,
        last_audit_event_ref: null,
        source_system: 'iam',
        source_entity_type: 'iam.contents',
        source_entity_id: 'content-2',
      },
    ];
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [{ action: 'content.read', resourceType: 'content', accessScope: 'own' }],
    });

    const response = await listProjectedContents(ctx, {
      page: 1,
      pageSize: 25,
      visibleTypes: ['generic'],
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });

    await expect(response.json()).resolves.toMatchObject({
      data: [expect.objectContaining({ id: 'content-1', title: 'Own Row' })],
      pagination: {
        total: 1,
      },
    });
  });

  it('returns sync metadata instead of failing the full list when the mainserver refresh fails', async () => {
    process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE = 'shadow';
    state.listSvaMainserverNews.mockRejectedValue(
      Object.assign(new Error('upstream down'), { code: 'database_unavailable' })
    );

    const response = await listProjectedContents(ctx, {
      page: 1,
      pageSize: 25,
      visibleTypes: ['news.article'],
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });

    const payload = (await response.json()) as {
      data: Array<{ id: string }>;
      pagination: {
        page: number;
        pageSize: number;
        total: number;
      };
      metadata: {
        hasStaleMainserverContent: boolean;
        hasBlockingSyncGap: boolean;
        mainserverSyncStates: Array<{
          contentType: string;
          hasSnapshot: boolean;
          isStale: boolean;
          lastErrorCode?: string;
        }>;
      };
      requestId: string;
    };

    expect(response.status).toBe(200);
    expect(payload.data).toEqual([]);
    expect(payload.pagination).toEqual({
      page: 1,
      pageSize: 25,
      total: 0,
    });
    expect(payload.metadata.hasStaleMainserverContent).toBe(true);
    expect(payload.metadata.hasBlockingSyncGap).toBe(true);
    expect(payload.metadata.mainserverSyncStates).toEqual([
      expect.objectContaining({
        contentType: 'news.article',
        hasSnapshot: false,
        isStale: true,
      }),
    ]);
    expect(payload.requestId).toBe('req-1');
  });

  it('keeps mainserver rows visible for organization-scoped plugin read permissions', async () => {
    fixture.projectionRows = [
      {
        id: 'news-1',
        instance_id: 'de-musterhausen',
        projection_scope_key: 'de-musterhausen::account-1::org-1::news.article',
        organization_id: 'org-1',
        owner_subject_id: null,
        owner_user_id: null,
        owner_organization_id: 'org-1',
        authorization_mode: 'exact',
        content_type: 'news.article',
        title: 'Rathaus',
        published_at: '2026-06-21T09:00:00.000Z',
        publish_from: null,
        publish_until: null,
        created_at: '2026-06-20T10:00:00.000Z',
        created_by: 'mainserver',
        updated_at: '2026-06-21T10:00:00.000Z',
        updated_by: 'mainserver',
        author_display_name: 'Redaktion',
        payload_json: {},
        status: 'published',
        validation_state: 'valid',
        history_ref: 'history-1',
        current_revision_ref: null,
        last_audit_event_ref: null,
        source_system: 'mainserver',
        source_entity_type: 'news.article',
        source_entity_id: 'news-1',
      },
    ];
    fixture.syncStates.set('news.article::de-musterhausen::account-1::org-1::news.article', {
      sync_scope_key: 'de-musterhausen::account-1::org-1::news.article',
      last_started_at: null,
      last_succeeded_at: new Date().toISOString(),
      last_failed_at: null,
      last_error_code: null,
      last_error_message: null,
      projected_count: 1,
    });
    state.authorizeContentPrimitiveForUser.mockImplementation(
      async ({ action }: { action: string }) =>
        action === 'news.read'
          ? {
              ok: true,
              actor: {
                instanceId: 'de-musterhausen',
                keycloakSubject: 'kc-user-1',
                organizationId: 'org-1',
              },
              permissions: [
                {
                  action,
                  resourceType: 'news',
                  organizationId: 'org-1',
                  accessScope: 'organization',
                },
              ],
            }
          : {
              ok: false,
              status: 403,
              error: 'forbidden',
              message: 'forbidden',
            }
    );
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [
        {
          action: 'news.read',
          resourceType: 'news',
          organizationId: 'org-1',
          accessScope: 'organization',
        },
      ],
    });

    const response = await listProjectedContents(ctx, {
      page: 1,
      pageSize: 25,
      visibleTypes: ['news.article'],
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });

    await expect(response.json()).resolves.toMatchObject({
      data: [expect.objectContaining({ id: 'news-1', organizationId: 'org-1' })],
      pagination: {
        page: 1,
        pageSize: 25,
        total: 1,
      },
      requestId: 'req-1',
    });
  });

  it('keeps own mainserver rows visible when no active organization is set', async () => {
    fixture.projectionRows = [
      {
        id: 'news-1',
        instance_id: 'de-musterhausen',
        projection_scope_key: 'de-musterhausen::account-1::no-organization::news.article',
        organization_id: null,
        owner_subject_id: null,
        owner_user_id: 'account-1',
        owner_organization_id: null,
        content_type: 'news.article',
        title: 'Rathaus',
        published_at: '2026-06-21T09:00:00.000Z',
        publish_from: null,
        publish_until: null,
        created_at: '2026-06-20T10:00:00.000Z',
        created_by: 'mainserver',
        updated_at: '2026-06-21T10:00:00.000Z',
        updated_by: 'mainserver',
        author_display_name: 'Redaktion',
        payload_json: {},
        status: 'published',
        validation_state: 'valid',
        history_ref: 'history-1',
        current_revision_ref: null,
        last_audit_event_ref: null,
        source_system: 'mainserver',
        source_entity_type: 'news.article',
        source_entity_id: 'news-1',
      },
    ];
    fixture.syncStates.set('news.article', {
      last_started_at: null,
      last_succeeded_at: new Date().toISOString(),
      last_failed_at: null,
      last_error_code: null,
      last_error_message: null,
      projected_count: 1,
    });
    state.listSvaMainserverNews.mockResolvedValue({
      data: [
        {
          id: 'news-1',
          title: 'Rathaus',
          contentType: 'news.article',
          payload: {},
          status: 'published',
          author: 'Redaktion',
          createdAt: '2026-06-20T10:00:00.000Z',
          updatedAt: '2026-06-21T10:00:00.000Z',
          publishedAt: '2026-06-21T09:00:00.000Z',
          contentBlocks: [],
        },
      ],
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });
    state.authorizeContentPrimitiveForUser.mockImplementation(
      async ({ action }: { action: string }) =>
        action === 'news.read'
          ? {
              ok: true,
              actor: {
                instanceId: 'de-musterhausen',
                keycloakSubject: 'kc-user-1',
              },
              permissions: [
                {
                  action,
                  resourceType: 'news',
                  organizationId: 'org-1',
                  accessScope: 'organization',
                },
              ],
            }
          : {
              ok: false,
              status: 403,
              error: 'forbidden',
              message: 'forbidden',
            }
    );
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [
        {
          action: 'news.read',
          resourceType: 'news',
          organizationId: 'org-1',
          accessScope: 'organization',
        },
      ],
    });

    const response = await listProjectedContents(
      {
        ...ctx,
        activeOrganizationId: undefined,
      },
      {
        page: 1,
        pageSize: 25,
        visibleTypes: ['news.article'],
        sortBy: 'updatedAt',
        sortDirection: 'desc',
      }
    );

    await expect(response.json()).resolves.toMatchObject({
      data: expect.arrayContaining([expect.objectContaining({ id: 'news-1' })]),
      pagination: {
        page: 1,
        pageSize: 25,
        total: 1,
      },
    });
  });

  it('does not fail the full list for stale legacy org-less mainserver rows in organization-scoped views', async () => {
    fixture.projectionRows = [
      {
        id: 'news-legacy',
        instance_id: 'de-musterhausen',
        organization_id: null,
        owner_subject_id: null,
        content_type: 'news.article',
        title: 'Legacy',
        published_at: null,
        publish_from: null,
        publish_until: null,
        created_at: '2026-06-20T10:00:00.000Z',
        created_by: 'mainserver',
        updated_at: '2026-06-21T10:00:00.000Z',
        updated_by: 'mainserver',
        author_display_name: 'Redaktion',
        payload_json: {},
        status: 'published',
        validation_state: 'valid',
        history_ref: 'history-legacy',
        current_revision_ref: null,
        last_audit_event_ref: null,
        source_system: 'mainserver',
        source_entity_type: 'news.article',
        source_entity_id: 'news-legacy',
      },
    ];
    fixture.syncStates.set('news.article', {
      last_started_at: null,
      last_succeeded_at: '2026-06-20T10:00:00.000Z',
      last_failed_at: null,
      last_error_code: null,
      last_error_message: null,
      projected_count: 1,
    });
    state.listSvaMainserverNews.mockResolvedValue({
      data: [
        {
          id: 'news-1',
          title: 'Rathaus',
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
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });
    state.authorizeContentPrimitiveForUser.mockImplementation(
      async ({ action }: { action: string }) =>
        action === 'news.read'
          ? {
              ok: true,
              actor: {
                instanceId: 'de-musterhausen',
                keycloakSubject: 'kc-user-1',
                organizationId: 'org-1',
              },
              permissions: [
                {
                  action,
                  resourceType: 'news',
                  organizationId: 'org-1',
                  accessScope: 'organization',
                },
              ],
            }
          : {
              ok: false,
              status: 403,
              error: 'forbidden',
              message: 'forbidden',
            }
    );
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [
        {
          action: 'news.read',
          resourceType: 'news',
          organizationId: 'org-1',
          accessScope: 'organization',
        },
      ],
    });

    const response = await listProjectedContents(ctx, {
      page: 1,
      pageSize: 25,
      visibleTypes: ['news.article'],
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });

    expect(response.status).toBe(200);
  });

  it('does not block unfiltered lists when another scope is missing a mainserver snapshot', async () => {
    fixture.projectionRows = [
      {
        id: 'content-1',
        instance_id: 'de-musterhausen',
        organization_id: 'org-1',
        owner_subject_id: null,
        content_type: 'generic',
        title: 'Visible',
        published_at: null,
        publish_from: null,
        publish_until: null,
        created_at: '2026-06-20T10:00:00.000Z',
        created_by: 'account-9',
        updated_at: '2026-06-21T10:00:00.000Z',
        updated_by: 'account-9',
        author_display_name: 'Alice',
        payload_json: {},
        status: 'published',
        validation_state: 'valid',
        history_ref: 'history-1',
        current_revision_ref: null,
        last_audit_event_ref: null,
        source_system: 'iam',
        source_entity_type: 'iam.contents',
        source_entity_id: 'content-1',
      },
      {
        id: 'news-foreign',
        instance_id: 'de-musterhausen',
        organization_id: 'org-2',
        owner_subject_id: null,
        content_type: 'news.article',
        title: 'Foreign',
        published_at: '2026-06-21T09:00:00.000Z',
        publish_from: null,
        publish_until: null,
        created_at: '2026-06-20T10:00:00.000Z',
        created_by: 'mainserver',
        updated_at: '2026-06-21T10:00:00.000Z',
        updated_by: 'mainserver',
        author_display_name: 'Redaktion',
        payload_json: {},
        status: 'published',
        validation_state: 'valid',
        history_ref: 'history-news',
        current_revision_ref: null,
        last_audit_event_ref: null,
        source_system: 'mainserver',
        source_entity_type: 'news.article',
        source_entity_id: 'news-foreign',
      },
    ];
    fixture.syncStates.set('news.article', {
      last_started_at: null,
      last_succeeded_at: '2026-06-20T10:00:00.000Z',
      last_failed_at: null,
      last_error_code: null,
      last_error_message: null,
      projected_count: 1,
    });

    const response = await listProjectedContents(ctx, {
      page: 1,
      pageSize: 25,
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: expect.arrayContaining([expect.objectContaining({ id: 'content-1' })]),
      pagination: {
        page: 1,
        pageSize: 25,
      },
      requestId: 'req-1',
    });
  });

  it('reports the source failure when an explicitly requested type has no snapshot', async () => {
    process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE = 'shadow';
    state.listSvaMainserverNews.mockRejectedValueOnce(
      Object.assign(new Error('upstream down'), { code: 'database_unavailable' })
    );

    const query = {
      page: 1,
      pageSize: 25,
      type: 'news.article',
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    } as const;
    await listProjectedContents(ctx, query);
    await vi.waitFor(() => {
      expect([...fixture.syncStates.values()]).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ last_error_code: 'database_unavailable' }),
        ])
      );
    });
    const response = await listProjectedContents(ctx, query);

    expect(state.listSvaMainserverNews).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      error: {
        code: 'database_unavailable',
        message:
          'Für mindestens einen angefragten Mainserver-Inhaltstyp liegt noch kein synchronisierter Snapshot vor.',
      },
      requestId: 'req-1',
    });
  });

  it('treats the empty visible type sentinel as an empty list instead of forbidden', async () => {
    const response = await listProjectedContents(ctx, {
      page: 1,
      pageSize: 25,
      visibleTypes: ['__no_readable_content__'],
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: [],
      pagination: {
        page: 1,
        pageSize: 25,
        total: 0,
      },
      requestId: 'req-1',
    });
    expect(state.authorizeContentPrimitiveForUser).not.toHaveBeenCalled();
  });

  it('distinguishes an unfiltered request from an explicitly empty type scope with existing rows', async () => {
    fixture.projectionRows = [
      {
        id: 'content-1',
        instance_id: 'de-musterhausen',
        organization_id: 'org-1',
        owner_subject_id: null,
        content_type: 'generic',
        title: 'Visible',
        published_at: null,
        publish_from: null,
        publish_until: null,
        created_at: '2026-06-20T10:00:00.000Z',
        created_by: 'account-9',
        updated_at: '2026-06-21T10:00:00.000Z',
        updated_by: 'account-9',
        author_display_name: 'Alice',
        payload_json: {},
        status: 'published',
        validation_state: 'valid',
        history_ref: 'history-1',
        current_revision_ref: null,
        last_audit_event_ref: null,
        source_system: 'iam',
        source_entity_type: 'iam.contents',
        source_entity_id: 'content-1',
      },
    ];

    const query = {
      page: 1,
      pageSize: 25,
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    } as const;
    const response = await listProjectedContents(ctx, query);

    await expect(response.json()).resolves.toMatchObject({
      data: [expect.objectContaining({ id: 'content-1' })],
      pagination: {
        total: 1,
      },
    });

    for (const type of [undefined, 'generic']) {
      const emptyResponse = await listProjectedContents(ctx, {
        ...query,
        ...(type ? { type } : {}),
        visibleTypes: ['__no_readable_content__'],
      });
      expect(emptyResponse.status).toBe(200);
      await expect(emptyResponse.json()).resolves.toMatchObject({
        data: [],
        pagination: { total: 0 },
      });
    }
  });
  it('reuses current permission resolution and its revision for an unchanged authenticated context', async () => {
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [{ action: 'news.read', resourceType: 'news' }],
      permissionRevision: { instanceRevision: 7, userRevision: 9 },
    });
    expect(
      await reauthorizeProjectionRecovery(
        ctx,
        new Request('https://studio.test/api/v1/iam/contents/refresh'),
        'news.article'
      )
    ).toEqual({ instanceRevision: 7, userRevision: 9 });
  });

  it.each([
    { sessionId: 'different-session' },
    { activeOrganizationId: 'different-organization' },
    { user: { ...ctx.user, id: 'different-subject' } },
    { user: { ...ctx.user, instanceId: 'different-instance' } },
  ])('rejects a changed authenticated context %j without using its permissions', async (change) => {
    state.withAuthenticatedUser.mockImplementation(async (_request, handler) =>
      handler({ ...ctx, ...change })
    );
    expect(
      await reauthorizeProjectionRecovery(ctx, new Request('https://studio.test'), 'news.article')
    ).toBeNull();
    expect(state.resolveEffectivePermissions).not.toHaveBeenCalled();
  });

  it('rejects a logged out or invalidated session', async () => {
    state.withAuthenticatedUser.mockResolvedValue(new Response(null, { status: 401 }));
    expect(
      await reauthorizeProjectionRecovery(ctx, new Request('https://studio.test'), 'news.article')
    ).toBeNull();
    expect(state.resolveEffectivePermissions).not.toHaveBeenCalled();
  });

  it.each([
    { ok: true, permissions: [], permissionRevision: { instanceRevision: 1, userRevision: 2 } },
    { ok: false, error: 'database_unavailable' },
    { ok: true, permissions: [{ action: 'news.read', resourceType: 'news' }] },
  ])(
    'fails closed after permission revocation or missing authorization evidence %j',
    async (resolution) => {
      state.resolveEffectivePermissions.mockResolvedValue(resolution);
      expect(
        await reauthorizeProjectionRecovery(ctx, new Request('https://studio.test'), 'news.article')
      ).toBeNull();
    }
  );

  it('requires the original browser request for continuation validation', async () => {
    expect(await reauthorizeProjectionRecovery(ctx, undefined, 'news.article')).toBeNull();
    expect(state.withAuthenticatedUser).not.toHaveBeenCalled();
  });
  it('fails closed if the fresh authentication infrastructure is unavailable', async () => {
    state.withAuthenticatedUser.mockRejectedValue(
      new Error('private session infrastructure detail')
    );
    expect(
      await reauthorizeProjectionRecovery(ctx, new Request('https://studio.test'), 'news.article')
    ).toBeNull();
    expect(state.resolveEffectivePermissions).not.toHaveBeenCalled();
  });
  it('rejects permission revocation between revision capture and type authorization', async () => {
    state.resolveEffectivePermissions
      .mockResolvedValueOnce({
        ok: true,
        permissions: [{ action: 'news.read', resourceType: 'news' }],
        permissionRevision: { instanceRevision: 1, userRevision: 1 },
      })
      .mockResolvedValueOnce({
        ok: true,
        permissions: [],
        permissionRevision: { instanceRevision: 1, userRevision: 2 },
      });
    expect(
      await reauthorizeProjectionRecovery(ctx, new Request('https://studio.test'), 'news.article')
    ).toBeNull();
  });
});
