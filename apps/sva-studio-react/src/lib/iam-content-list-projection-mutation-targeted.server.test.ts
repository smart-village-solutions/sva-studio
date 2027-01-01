import type { SvaMainserverPoiItem } from '@sva/sva-mainserver';
import { describe, expect, it, vi } from 'vitest';

import { mapPoiItem } from './iam-content-list-mainserver.js';
import {
  registerProjectionFixture,
  fixture,
  ctx,
  listProjectedContentsForTest,
  refreshProjectedContentsForTest,
  refreshProjectedContentsForMainserverMutationForTest as refreshProjectedContentsForMainserverMutation,
  getProjectionTestState,
} from './iam-content-list-projection.test-fixture.js';

const state = getProjectionTestState();
const replay = vi.hoisted(() => ({
  query: vi.fn(),
  recordMutation: vi.fn(),
  finalizeJournal: vi.fn(),
}));

vi.mock('../../../../packages/auth-runtime/src/iam-account-management/shared.js', () => ({
  withInstanceScopedDb: async (
    _instanceId: string,
    work: (client: { query: typeof replay.query }) => unknown
  ) => work({ query: replay.query }),
}));
vi.mock('../../../../packages/auth-runtime/src/iam-contents/external-content-mutations.js', () => ({
  recordSuccessfulExternalContentMutation: replay.recordMutation,
}));
vi.mock(
  '../../../../packages/auth-runtime/src/iam-contents/mainserver-mutation-journal.js',
  () => ({
    finalizeMainserverMutationJournal: replay.finalizeJournal,
  })
);

describe('targeted content projection mutations', () => {
  registerProjectionFixture();

  it('checks personal credentials as existing content for a follow-up in an active organization', async () => {
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentialFingerprint: 'b'.repeat(64),
    });
    state.getSvaMainserverPoi.mockResolvedValue({
      id: 'poi-42',
      name: 'Rathaus',
      contentType: 'poi.point-of-interest',
      active: true,
      visible: true,
      categories: [],
      addresses: [],
      openingHours: [],
      webUrls: [],
      tags: [],
      createdAt: '2026-06-20T10:00:00Z',
      updatedAt: '2026-06-21T10:00:00Z',
    });
    await refreshProjectedContentsForMainserverMutation({
      contentType: 'poi.point-of-interest',
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-user-1',
      actorAccountId: 'account-1',
      actingPrincipalType: 'user',
      organizationId: 'org-1',
      operation: 'update',
      entityId: 'poi-42',
    });
    const context = expect.objectContaining({
      actingPrincipalType: 'user',
      activeOrganizationId: 'org-1',
      existingContent: true,
    });
    expect(state.readEffectiveSvaMainserverCredentialsWithStatus).toHaveBeenCalledWith(context);
    expect(state.getSvaMainserverPoi).toHaveBeenCalledWith(context);
  });

  it('acknowledges a confirmed POI update while the targeted Mainserver read is still pending', async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    state.deferMainserverMutationProjection.mockResolvedValue(true);
    state.getSvaMainserverPoi.mockImplementation(async () => {
      await pending;
      return {
        id: 'poi-42',
        name: 'Rathaus',
        contentType: 'poi.point-of-interest',
        active: true,
        visible: true,
        categories: [],
        addresses: [],
        openingHours: [],
        webUrls: [],
        tags: [],
        createdAt: '2026-06-20T10:00:00Z',
        updatedAt: '2026-06-21T10:00:00Z',
      };
    });
    try {
      await expect(
        refreshProjectedContentsForMainserverMutation({
          contentType: 'poi.point-of-interest',
          instanceId: 'de-musterhausen',
          keycloakSubject: 'kc-user-1',
          actorAccountId: 'account-1',
          actorDisplayName: 'Redaktion',
          mutationRef: 'confirmed-poi',
          organizationId: 'org-1',
          operation: 'update',
          entityId: 'poi-42',
          deferConfirmedProjection: true,
        })
      ).resolves.toBe(true);
      expect(state.deferMainserverMutationProjection).toHaveBeenCalledWith({
        instanceId: 'de-musterhausen',
        operationExternalId: 'confirmed-poi',
        pending: true,
      });
      expect(fixture.projectionRows).toHaveLength(0);
    } finally {
      finish();
    }
    await vi.waitFor(() =>
      expect(fixture.projectionRows).toEqual([
        expect.objectContaining({ source_entity_id: 'poi-42' }),
      ])
    );
    expect(state.listSvaMainserverPoi).not.toHaveBeenCalled();
  });

  it('passes the same confirmed POI update to persistence directly and on replay', async () => {
    const poi = {
      id: 'poi-mutation-1',
      name: 'Mutation POI',
      contentType: 'poi.point-of-interest',
      active: true,
      categories: [],
      addresses: [],
      openingHours: [],
      webUrls: [],
      tags: [],
      visible: true,
      createdAt: '2026-06-20T10:00:00.000Z',
      updatedAt: '2026-06-21T10:00:00.000Z',
    } satisfies Parameters<typeof mapPoiItem>[0];
    state.getSvaMainserverPoi.mockResolvedValue(poi);

    await refreshProjectedContentsForMainserverMutation({
      contentType: 'poi.point-of-interest',
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-user-1',
      actorAccountId: 'account-1',
      actorDisplayName: 'Redaktion',
      mutationRef: 'mutation-1',
      organizationId: 'org-1',
      operation: 'update',
      entityId: 'poi-mutation-1',
    });

    expect(state.getSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({
        activeOrganizationId: 'org-1',
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-user-1',
        poiId: 'poi-mutation-1',
      })
    );
    expect(fixture.syncStates.get('poi.point-of-interest')).toEqual(
      expect.objectContaining({
        last_error_code: null,
        projected_count: 1,
      })
    );
    expect(fixture.projectionRows).toEqual([
      expect.objectContaining({
        organization_id: 'org-1',
        source_entity_id: 'poi-mutation-1',
      }),
    ]);
    expect(state.recordSuccessfulExternalContentMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        actorAccountId: 'account-1',
        actorDisplayName: 'Redaktion',
        authorDisplayMode: 'organization',
        contentType: 'poi.point-of-interest',
        mutationRef: 'mutation-1',
        operation: 'update',
        sourceEntityId: 'poi-mutation-1',
        sourceSystem: 'mainserver',
      })
    );

    state.revealField.mockReturnValueOnce('Redaktion');
    replay.query.mockResolvedValueOnce({
      rows: [
        {
          operation_external_id: 'mutation-1',
          action_id: 'poi.update',
          content_type: 'poi.point-of-interest',
          content_id: poi.id,
          provider_content_id: poi.id,
          actor_account_id: 'account-1',
          keycloak_subject: 'kc-user-1',
          display_name_ciphertext: 'fixture-ciphertext',
          deferred_at: '2026-06-21T10:01:00.000Z',
          last_error_code: null,
        },
      ],
    });
    replay.recordMutation.mockResolvedValueOnce('local-poi-1');
    const { reconcileDeferredMainserverMutationProjections } = await vi.importActual<
      Pick<
        typeof import('@sva/auth-runtime/server'),
        'reconcileDeferredMainserverMutationProjections'
      >
    >(
      '../../../../packages/auth-runtime/src/iam-contents/mainserver-mutation-projection-reconciliation.js'
    );
    await expect(
      reconcileDeferredMainserverMutationProjections({
        instanceId: 'de-musterhausen',
        actingPrincipalType: 'organization',
        actingPrincipalId: 'org-1',
        activeOrganizationId: 'org-1',
        credentialFingerprint: 'b'.repeat(64),
        rows: [
          {
            ...mapPoiItem(poi, 'de-musterhausen', []),
            organizationId: 'org-1',
            sourceEntityType: poi.contentType,
            sourceEntityId: poi.id,
          },
        ],
      })
    ).resolves.toBe(1);
    expect(replay.recordMutation.mock.calls).toStrictEqual(
      state.recordSuccessfulExternalContentMutation.mock.calls
    );
  });

  it.each([undefined, 'org-1'])(
    'attributes a personal Mainserver event mutation to the actor (organization: %s)',
    async (organizationId) => {
      state.getSvaMainserverEvent.mockResolvedValue({
        id: 'event-personal-1',
        title: 'Persönlicher Termin',
        contentType: 'events.event-record',
        dates: [],
        addresses: [],
        contacts: [],
        urls: [],
        tags: [],
        createdAt: '2026-09-25T13:59:00.000Z',
        updatedAt: '2026-09-25T13:59:00.000Z',
      });

      await refreshProjectedContentsForMainserverMutation({
        contentType: 'events.event-record',
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-user-1',
        actorAccountId: 'account-1',
        actorDisplayName: 'Redaktion',
        mutationRef: 'mutation-personal-1',
        actingPrincipalType: 'user',
        organizationId,
        credentialFingerprint: 'a'.repeat(64),
        operation: 'create',
        entityId: 'event-personal-1',
      });

      expect(state.recordSuccessfulExternalContentMutation).toHaveBeenCalledWith(
        expect.objectContaining({
          actorAccountId: 'account-1',
          authorDisplayMode: 'user',
          authorDisplayName: 'Redaktion',
          sourceEntityId: 'event-personal-1',
        })
      );
    }
  );

  it('creates a survey and refreshes its projection with its verified DataProvider', async () => {
    const { createSvaMainserverService } = await vi.importActual<
      typeof import('@sva/sva-mainserver/server')
    >('@sva/sva-mainserver/server');
    const connection = { instanceId: 'de-musterhausen', keycloakSubject: 'kc-user-1' };
    const credentialFingerprint = 'b'.repeat(64);
    const oauthTokenUrl = 'https://mainserver.example.invalid/oauth/token';
    const survey = {
      id: 'survey-created-1',
      title: { de: 'Neue Umfrage' },
      status: 'ACTIVE',
      dataProvider: { id: 'provider-org', name: 'Redaktion' },
    };
    let savedSurvey: typeof survey | undefined;
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => ({
        instanceId: connection.instanceId,
        providerKey: 'sva_mainserver',
        graphqlBaseUrl: 'https://mainserver.example.invalid/graphql',
        oauthTokenUrl,
        enabled: true,
      }),
      readCredentials: async () => ({ apiKey: 'key', apiSecret: 'secret', credentialFingerprint }),
      fetchImpl: async (url, init) => {
        if (String(url) === oauthTokenUrl) {
          return Response.json({ access_token: 'token', expires_in: 120 });
        }
        const { operationName, variables, query } = JSON.parse(String(init?.body)) as {
          operationName: string;
          variables: { ids?: string[] };
          query: string;
        };
        if (operationName === 'SvaMainserverCreateOrUpdateSurvey') {
          savedSurvey = survey;
          return Response.json({
            data: {
              createOrUpdateSurvey: { success: true, action: 'CREATED', survey, errors: [] },
            },
          });
        }
        expect(operationName).toBe('SvaMainserverSurveyDetail');
        expect(variables.ids).toEqual([survey.id]);
        // The legacy Mainserver archive argument requires an elapsed end date.
        const surveys = savedSurvey && !/\barchived\s*:/.test(query) ? [savedSurvey] : [];
        return Response.json({ data: { surveys } });
      },
    });
    state.getSvaMainserverSurvey.mockImplementation(service.getSurvey);
    state.loadCurrentMainserverDataProviderBinding.mockResolvedValue({
      dataProviderId: survey.dataProvider.id,
    });

    const created = await service.createSurvey({
      ...connection,
      survey: { title: survey.title, status: 'ACTIVE' },
    });
    expect(created).toMatchObject({
      success: true,
      survey: { id: survey.id, status: 'ACTIVE', dataProvider: survey.dataProvider },
    });

    await refreshProjectedContentsForMainserverMutation({
      ...connection,
      authorizationMode: 'exact',
      contentType: 'surveys.survey',
      actorAccountId: 'account-1',
      organizationId: 'org-1',
      operation: 'create',
      credentialFingerprint,
      entityId: survey.id,
    });

    expect(fixture.projectionRows).toEqual([
      expect.objectContaining({
        source_entity_id: survey.id,
        source_data_provider_id: survey.dataProvider.id,
        owner_organization_id: 'org-1',
        authorization_mode: 'exact',
      }),
    ]);
  });

  it('records survey mutations through the targeted projection loader', async () => {
    state.getSvaMainserverSurvey.mockResolvedValue({
      id: 'survey-mutation-1',
      contentType: 'surveys.survey',
      title: { de: 'Mutation Umfrage' },
      status: 'ACTIVE',
      resultVisibility: 'NONE',
      targetAreaIds: [],
      showResultsInApp: false,
      isAnonymous: true,
      questions: [],
      questionCount: 0,
      participationCount: 0,
      submissionCount: 0,
      createdAt: '2026-06-20T10:00:00.000Z',
      updatedAt: '2026-06-21T10:00:00.000Z',
    });

    await refreshProjectedContentsForMainserverMutation({
      contentType: 'surveys.survey',
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-user-1',
      actorAccountId: 'account-1',
      actorDisplayName: 'Redaktion',
      mutationRef: 'survey-mutation-ref',
      organizationId: 'org-1',
      operation: 'update',
      entityId: 'survey-mutation-1',
    });

    expect(state.getSvaMainserverSurvey).toHaveBeenCalledWith(
      expect.objectContaining({
        activeOrganizationId: 'org-1',
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-user-1',
        surveyId: 'survey-mutation-1',
      })
    );
    expect(state.recordSuccessfulExternalContentMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        contentType: 'surveys.survey',
        mutationRef: 'survey-mutation-ref',
        operation: 'update',
        sourceEntityId: 'survey-mutation-1',
      })
    );
  });

  it('does not invent user ownership for mutation projection refreshes', async () => {
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'key', apiSecret: 'secret' },
      credentialFingerprint: 'c'.repeat(64),
    });
    state.getSvaMainserverPoi.mockResolvedValue({
      id: 'poi-user-1',
      name: 'User POI',
      contentType: 'poi.point-of-interest',
      status: 'published',
      active: true,
      categories: [],
      addresses: [],
      priceInformations: [],
      openingHours: [],
      webUrls: [],
      mediaContents: [],
      certificates: [],
      tags: [],
      visible: true,
      createdAt: '2026-06-20T10:00:00.000Z',
      updatedAt: '2026-06-21T10:00:00.000Z',
    });

    await refreshProjectedContentsForMainserverMutation({
      actingPrincipalType: 'user',
      authorizationMode: 'credential_visible_compatibility',
      contentType: 'poi.point-of-interest',
      credentialFingerprint: 'c'.repeat(64),
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-user-1',
      actorAccountId: 'account-1',
      operation: 'create',
      entityId: 'poi-user-1',
    });

    expect(fixture.projectionRows).toEqual([
      expect.objectContaining({
        organization_id: null,
        owner_user_id: null,
        projection_scope_key:
          'de-musterhausen::account-1::no-organization::user::poi.point-of-interest',
        source_entity_id: 'poi-user-1',
      }),
    ]);
  });

  it('derives a targeted personal owner only from the exact verified binding of the immutable context', async () => {
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'key', apiSecret: 'secret' },
      credentialFingerprint: 'c'.repeat(64),
    });
    state.loadCurrentMainserverDataProviderBinding.mockResolvedValue({
      dataProviderId: 'provider-user',
    });
    state.getSvaMainserverPoi.mockResolvedValue({
      id: 'poi-user-exact-1',
      name: 'Persönlicher POI',
      contentType: 'poi.point-of-interest',
      status: 'published',
      active: true,
      categories: [],
      addresses: [],
      priceInformations: [],
      openingHours: [],
      webUrls: [],
      mediaContents: [],
      certificates: [],
      tags: [],
      visible: true,
      dataProvider: { id: 'provider-user', name: 'Persönlich' },
      createdAt: '2026-06-20T10:00:00.000Z',
      updatedAt: '2026-06-21T10:00:00.000Z',
    });

    await refreshProjectedContentsForMainserverMutation({
      actingPrincipalType: 'user',
      authorizationMode: 'exact',
      contentType: 'poi.point-of-interest',
      credentialFingerprint: 'c'.repeat(64),
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-user-1',
      actorAccountId: 'account-1',
      organizationId: 'org-1',
      operation: 'update',
      entityId: 'poi-user-exact-1',
    });

    expect(state.getSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({
        activeOrganizationId: 'org-1',
        actingPrincipalType: 'user',
        credentialFingerprint: 'c'.repeat(64),
      })
    );
    expect(state.loadCurrentMainserverDataProviderBinding).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      principalType: 'user',
      principalId: 'account-1',
      credentialFingerprint: 'c'.repeat(64),
    });
    expect(fixture.projectionRows).toEqual([
      expect.objectContaining({
        organization_id: 'org-1',
        owner_user_id: 'account-1',
        owner_organization_id: null,
        credential_source: 'user',
        credential_fingerprint: 'c'.repeat(64),
        authorization_mode: 'exact',
        source_data_provider_id: 'provider-user',
      }),
    ]);
  });

  it('keeps a late pre-transfer page from restoring source visibility and lets a third account refresh', async () => {
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockImplementation(
      async (input: { keycloakSubject: string }) => ({
        status: 'ok',
        source: 'user',
        credentials: { apiKey: 'key', apiSecret: 'secret' },
        credentialFingerprint:
          input.keycloakSubject === 'kc-target' ? 'b'.repeat(64) : 'a'.repeat(64),
      })
    );
    const poi = {
      id: 'poi-transfer-1',
      name: 'Übertragener POI',
      contentType: 'poi.point-of-interest',
      status: 'published',
      active: true,
      categories: [],
      addresses: [],
      priceInformations: [],
      openingHours: [],
      webUrls: [],
      mediaContents: [],
      certificates: [],
      tags: [],
      visible: true,
      dataProvider: { id: 'provider-target', name: 'Zielaccount' },
      createdAt: '2026-06-20T10:00:00.000Z',
      updatedAt: '2026-06-21T10:00:00.000Z',
    } satisfies SvaMainserverPoiItem;
    state.getSvaMainserverPoi.mockResolvedValue(poi);
    state.loadCurrentMainserverDataProviderBinding.mockResolvedValue({
      dataProviderId: 'provider-target',
    });

    const existingProjection = {
      actingPrincipalType: 'user',
      authorizationMode: 'credential_visible_compatibility',
      contentType: 'poi.point-of-interest',
      credentialFingerprint: 'a'.repeat(64),
      instanceId: 'de-musterhausen',
      operation: 'update',
      entityId: 'poi-transfer-1',
    } as const;
    await refreshProjectedContentsForMainserverMutation({
      ...existingProjection,
      keycloakSubject: 'kc-source',
      actorAccountId: 'account-source',
    });
    await refreshProjectedContentsForMainserverMutation({
      ...existingProjection,
      keycloakSubject: 'kc-third',
      actorAccountId: 'account-third',
    });
    const transfer = () =>
      refreshProjectedContentsForMainserverMutation({
        actingPrincipalType: 'user',
        authorizationMode: 'exact',
        contentType: 'poi.point-of-interest',
        credentialFingerprint: 'b'.repeat(64),
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-target',
        actorAccountId: 'account-target',
        auditActorAccountId: 'account-source',
        actorDisplayName: 'Ausführende Person',
        mutationRef: 'transfer-1',
        ownershipPrincipal: { type: 'account', id: 'account-target' },
        operation: 'update',
        entityId: 'poi-transfer-1',
      });

    state.resolveActorAccountIdWithProvision.mockImplementation(
      async ({ keycloakSubject }: { keycloakSubject: string }) =>
        keycloakSubject.replace('kc-', 'account-')
    );
    state.resolveEffectivePermissions.mockResolvedValue({
      ok: true,
      permissions: [{ action: 'poi.read', resourceType: 'poi', accessScope: 'all' }],
    });
    const accountContext = (id: string) => ({
      sessionId: ctx.sessionId,
      user: { ...ctx.user, id },
    });
    const sourceContext = accountContext('kc-source');
    const thirdContext = accountContext('kc-third');
    const page = (data: readonly (typeof poi)[]) => ({
      credentialSource: 'user',
      data,
      pagination: { page: 1, pageSize: 100, hasNextPage: false },
    });
    const refreshOptions = { visibleTypes: [poi.contentType], force: true };
    state.listSvaMainserverPoi.mockImplementationOnce(async () => {
      await transfer();
      return page([{ ...poi, dataProvider: { id: 'provider-source', name: 'Quellaccount' } }]);
    });
    const superseded = await refreshProjectedContentsForTest(sourceContext, refreshOptions);
    expect(await superseded.json()).toMatchObject({ data: { status: 'failed' } });

    expect(fixture.projectionRows).toEqual([
      expect.objectContaining({
        owner_user_id: 'account-target',
        projection_scope_key:
          'de-musterhausen::account-target::no-organization::user::poi.point-of-interest',
        source_entity_id: 'poi-transfer-1',
      }),
    ]);
    expect(
      [...fixture.syncStates.entries()].find(([key]) => key.includes('::account-third::'))?.[1]
    ).toMatchObject({ snapshot_invalidated: true });
    expect(state.recordSuccessfulExternalContentMutation).toHaveBeenLastCalledWith(
      expect.objectContaining({
        actorAccountId: 'account-source',
        authorDisplayMode: 'user',
        authorDisplayName: 'mainserver',
        mutationRef: 'transfer-1',
        ownershipPrincipal: { type: 'account', id: 'account-target' },
      })
    );

    state.listSvaMainserverPoi.mockImplementation(
      async ({ keycloakSubject }: { keycloakSubject: string }) =>
        page(keycloakSubject === 'kc-third' ? [poi] : [])
    );
    const query = {
      page: 1,
      pageSize: 25,
      visibleTypes: [poi.contentType],
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    } as const;
    const sourceRetry = await refreshProjectedContentsForTest(sourceContext, refreshOptions);
    await expect(sourceRetry.json()).resolves.toMatchObject({ data: { status: 'completed' } });
    const sourceList = await listProjectedContentsForTest(sourceContext, query);
    expect(await sourceList.json()).toMatchObject({
      data: [],
      metadata: { isTotalFinal: true, totalCount: 0 },
    });

    const thirdRetry = await refreshProjectedContentsForTest(thirdContext, refreshOptions);
    await expect(thirdRetry.json()).resolves.toMatchObject({ data: { status: 'completed' } });
    const thirdList = await listProjectedContentsForTest(thirdContext, query);
    expect(await thirdList.json()).toMatchObject({
      data: [{ id: poi.id }],
      metadata: { isTotalFinal: true, totalCount: 1 },
    });
  });

  it.each([
    { accessScope: 'all', visible: true, actorReadError: undefined },
    { accessScope: 'own', visible: false, actorReadError: undefined },
    { accessScope: 'organization', visible: false, actorReadError: undefined },
    { accessScope: 'all', visible: false, actorReadError: 'not_found' },
    { accessScope: 'all', visible: false, actorReadError: 'network_error' },
  ] as const)(
    'rechecks the actor projection for $accessScope with provider error $actorReadError',
    async ({ accessScope, visible, actorReadError }) => {
      state.resolveEffectivePermissions.mockResolvedValue({
        ok: true,
        permissions: [{ action: 'poi.read', resourceType: 'poi', accessScope }],
      });
      const poi = {
        id: 'poi-transferred',
        contentType: 'poi.point-of-interest',
        visible: true,
        dataProvider: { id: 'provider-target', name: 'Zielorganisation' },
        createdAt: '2026-06-20T10:00:00.000Z',
        updatedAt: '2026-06-21T10:00:00.000Z',
      };
      state.getSvaMainserverPoi
        .mockResolvedValueOnce({ ...poi, name: 'Vor der Übertragung' })
        .mockImplementation(async ({ actingPrincipalType }) => {
          if (actingPrincipalType === 'user' && actorReadError) {
            throw Object.assign(new Error('Provider read failed'), { code: actorReadError });
          }
          return {
            ...poi,
            name: actingPrincipalType === 'user' ? 'Persönliche Sicht' : 'Organisationssicht',
          };
        });
      state.loadCurrentMainserverDataProviderBinding.mockResolvedValue({
        dataProviderId: 'provider-target',
      });

      await refreshProjectedContentsForMainserverMutation({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-actor',
        actorAccountId: 'account-actor',
        contentType: 'poi.point-of-interest',
        actingPrincipalType: 'user',
        credentialFingerprint: 'a'.repeat(64),
        operation: 'update',
        entityId: poi.id,
      });

      const refresh = refreshProjectedContentsForMainserverMutation({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-actor',
        actorAccountId: 'account-actor',
        actorDisplayName: 'Ausführende Person',
        contentType: 'poi.point-of-interest',
        organizationId: 'org-target',
        actingPrincipalType: 'organization',
        authorizationMode: 'exact',
        credentialFingerprint: 'b'.repeat(64),
        mutationRef: 'transfer-poi',
        ownershipPrincipal: { type: 'organization', id: 'org-target' },
        transferActorReadContext: {
          keycloakSubject: 'kc-actor',
          actorAccountId: 'account-actor',
          actingPrincipalType: 'user',
          credentialFingerprint: 'a'.repeat(64),
        },
        operation: 'update',
        entityId: 'poi-transferred',
      });

      if (actorReadError === 'network_error') {
        await expect(refresh).rejects.toThrow('content_transfer_actor_projection_refresh_failed');
      } else {
        await refresh;
      }

      const actorRow = fixture.projectionRows.find((row) =>
        row.projection_scope_key?.includes('::no-organization::user::')
      );
      if (visible) {
        expect(actorRow).toEqual(
          expect.objectContaining({
            title: 'Persönliche Sicht',
            owner_organization_id: 'org-target',
            owner_user_id: null,
            credential_source: 'user',
          })
        );
      } else {
        expect(actorRow).toBeUndefined();
      }
      expect(fixture.projectionRows).toContainEqual(
        expect.objectContaining({
          title: 'Organisationssicht',
          owner_organization_id: 'org-target',
          credential_source: 'organization',
        })
      );
      expect(state.getSvaMainserverPoi).toHaveBeenCalledTimes(accessScope === 'all' ? 3 : 2);
      expect(state.listSvaMainserverPoi).not.toHaveBeenCalled();
      expect(state.recordSuccessfulExternalContentMutation).toHaveBeenCalledTimes(1);
    }
  );

  it('passes an organization transfer target to the content core audit', async () => {
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'organization',
      credentials: { apiKey: 'key', apiSecret: 'secret' },
      credentialFingerprint: 'b'.repeat(64),
    });
    state.getSvaMainserverPoi.mockResolvedValue({
      id: 'poi-transfer-organization-1',
      name: 'Übertragener POI',
      contentType: 'poi.point-of-interest',
      status: 'published',
      active: true,
      categories: [],
      addresses: [],
      priceInformations: [],
      openingHours: [],
      webUrls: [],
      mediaContents: [],
      certificates: [],
      tags: [],
      visible: true,
      dataProvider: { id: 'provider-target', name: 'Zielorganisation' },
      createdAt: '2026-06-20T10:00:00.000Z',
      updatedAt: '2026-06-21T10:00:00.000Z',
    });
    state.loadCurrentMainserverDataProviderBinding.mockResolvedValue({
      dataProviderId: 'provider-target',
    });

    await refreshProjectedContentsForMainserverMutation({
      actingPrincipalType: 'organization',
      authorizationMode: 'exact',
      contentType: 'poi.point-of-interest',
      credentialFingerprint: 'b'.repeat(64),
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-target',
      actorAccountId: 'account-source',
      actorDisplayName: 'Ausführende Person',
      mutationRef: 'transfer-organization-1',
      organizationId: 'org-target',
      ownershipPrincipal: { type: 'organization', id: 'org-target' },
      operation: 'update',
      entityId: 'poi-transfer-organization-1',
    });

    expect(fixture.projectionRows).toEqual([
      expect.objectContaining({
        organization_id: 'org-target',
        owner_organization_id: 'org-target',
        source_entity_id: 'poi-transfer-organization-1',
      }),
    ]);
    expect(state.recordSuccessfulExternalContentMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        actorAccountId: 'account-source',
        ownershipPrincipal: { type: 'organization', id: 'org-target' },
        organizationId: 'org-target',
        authorDisplayMode: 'organization',
      })
    );
  });

  it('does not write a transfer when the refreshed provider owner differs from the target', async () => {
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'organization',
      credentials: { apiKey: 'key', apiSecret: 'secret' },
      credentialFingerprint: 'b'.repeat(64),
    });
    state.getSvaMainserverPoi.mockResolvedValue({
      id: 'poi-transfer-organization-1',
      name: 'Erneut übertragener POI',
      contentType: 'poi.point-of-interest',
      status: 'published',
      active: true,
      categories: [],
      addresses: [],
      priceInformations: [],
      openingHours: [],
      webUrls: [],
      mediaContents: [],
      certificates: [],
      tags: [],
      visible: true,
      dataProvider: { id: 'provider-other', name: 'Andere Organisation' },
      createdAt: '2026-06-20T10:00:00.000Z',
      updatedAt: '2026-06-21T10:00:00.000Z',
    });
    state.loadCurrentMainserverDataProviderBinding.mockResolvedValue({
      dataProviderId: 'provider-target',
    });

    await expect(
      refreshProjectedContentsForMainserverMutation({
        actingPrincipalType: 'organization',
        authorizationMode: 'exact',
        contentType: 'poi.point-of-interest',
        credentialFingerprint: 'b'.repeat(64),
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-target',
        actorAccountId: 'account-source',
        actorDisplayName: 'Ausführende Person',
        mutationRef: 'transfer-organization-1',
        organizationId: 'org-target',
        ownershipPrincipal: { type: 'organization', id: 'org-target' },
        operation: 'update',
        entityId: 'poi-transfer-organization-1',
      })
    ).rejects.toMatchObject({ code: 'content_transfer_target_ownership_unverified' });
    expect(fixture.projectionRows).toEqual([]);
    expect(state.recordSuccessfulExternalContentMutation).not.toHaveBeenCalled();
    expect(state.deferMainserverMutationProjection).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      operationExternalId: 'transfer-organization-1',
    });
  });

  it('ignores direct mainserver mutation refreshes without an actor account id', async () => {
    await expect(
      refreshProjectedContentsForMainserverMutation({
        contentType: 'news.article',
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-user-1',
        operation: 'update',
        entityId: 'news-1',
      })
    ).resolves.toBeUndefined();

    expect(state.getSvaMainserverNews).not.toHaveBeenCalled();
    expect(state.listSvaMainserverNews).not.toHaveBeenCalled();
    expect(fixture.projectionRows).toEqual([]);
  });

  it('rejects a mutation follow-up when the credential version changed', async () => {
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'new-key', apiSecret: 'new-secret' },
      credentialFingerprint: 'b'.repeat(64),
    });

    await expect(
      refreshProjectedContentsForMainserverMutation({
        actingPrincipalType: 'user',
        authorizationMode: 'exact',
        contentType: 'news.article',
        credentialFingerprint: 'a'.repeat(64),
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-user-1',
        actorAccountId: 'account-1',
        actorDisplayName: 'Redaktion',
        mutationRef: 'operation-news-update-stale',
        operation: 'update',
        entityId: 'news-1',
      })
    ).rejects.toMatchObject({ code: 'mainserver_credentials_stale' });

    expect(state.getSvaMainserverNews).not.toHaveBeenCalled();
    expect(state.readEffectiveSvaMainserverCredentialsWithStatus).toHaveBeenCalledOnce();
    expect(state.deferMainserverMutationProjection).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      operationExternalId: 'operation-news-update-stale',
    });
    expect(fixture.projectionRows).toEqual([]);
  });

  it('skips a targeted mutation follow-up during the persisted credential cooldown', async () => {
    const syncScopeKey = 'de-musterhausen::account-1::org-1::organization::news.article';
    fixture.syncStates.set(`news.article::${syncScopeKey}`, {
      sync_scope_key: syncScopeKey,
      last_started_at: '2026-09-13T12:00:00.000Z',
      last_succeeded_at: null,
      last_failed_at: new Date().toISOString(),
      last_error_code: 'mainserver_credentials_partial',
      last_error_message: 'credentials not ready',
      projected_count: 0,
    });

    await expect(
      refreshProjectedContentsForMainserverMutation({
        contentType: 'news.article',
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-user-1',
        actorAccountId: 'account-1',
        organizationId: 'org-1',
        operation: 'update',
        entityId: 'news-1',
      })
    ).resolves.toBeUndefined();

    expect(state.readEffectiveSvaMainserverCredentialsWithStatus).not.toHaveBeenCalled();
    expect(state.getSvaMainserverNews).not.toHaveBeenCalled();
  });

  it('does not close a confirmed transfer when a targeted follow-up cannot be deferred', async () => {
    const syncScopeKey = 'de-musterhausen::account-1::org-1::organization::news.article';
    fixture.syncStates.set(`news.article::${syncScopeKey}`, {
      sync_scope_key: syncScopeKey,
      last_started_at: '2026-09-13T12:00:00.000Z',
      last_succeeded_at: null,
      last_failed_at: new Date().toISOString(),
      last_error_code: 'mainserver_credentials_stale',
      last_error_message: 'credentials not ready',
      projected_count: 0,
    });
    state.deferMainserverMutationProjection.mockResolvedValue(false);
    state.loadMainserverMutationJournal.mockResolvedValue({ completedSteps: [] });

    await expect(
      refreshProjectedContentsForMainserverMutation({
        contentType: 'news.article',
        instanceId: 'de-musterhausen',
        keycloakSubject: 'kc-user-1',
        actorAccountId: 'account-1',
        auditActorAccountId: 'account-1',
        actorDisplayName: 'Redaktion',
        mutationRef: 'news-transfer-not-deferred',
        organizationId: 'org-1',
        ownershipPrincipal: { type: 'organization', id: 'org-1' },
        actingPrincipalType: 'organization',
        authorizationMode: 'exact',
        credentialFingerprint: 'a'.repeat(64),
        operation: 'update',
        entityId: 'news-1',
      })
    ).rejects.toThrow('content_transfer_projection_reconciliation_unavailable');
    expect(state.getSvaMainserverNews).not.toHaveBeenCalled();
  });

  it('defers successful mutation history without an upstream read during credential cooldown', async () => {
    const syncScopeKey = 'de-musterhausen::account-1::org-1::organization::news.article';
    fixture.syncStates.set(`news.article::${syncScopeKey}`, {
      sync_scope_key: syncScopeKey,
      last_started_at: '2026-09-13T12:00:00.000Z',
      last_succeeded_at: null,
      last_failed_at: new Date().toISOString(),
      last_error_code: 'mainserver_credentials_stale',
      last_error_message: 'credentials not ready',
      projected_count: 0,
    });
    await refreshProjectedContentsForMainserverMutation({
      contentType: 'news.article',
      instanceId: 'de-musterhausen',
      keycloakSubject: 'kc-user-1',
      actorAccountId: 'account-1',
      actorDisplayName: 'Redaktion',
      mutationRef: 'operation-news-update-1',
      organizationId: 'org-1',
      operation: 'update',
      entityId: 'news-1',
    });

    expect(state.getSvaMainserverNews).not.toHaveBeenCalled();
    expect(state.recordSuccessfulExternalContentMutation).not.toHaveBeenCalled();
    expect(state.deferMainserverMutationProjection).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      operationExternalId: 'operation-news-update-1',
    });
  });
});
