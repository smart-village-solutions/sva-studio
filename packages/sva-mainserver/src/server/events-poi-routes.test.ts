import { authorizeMainserverCreatePrincipal } from '@sva/auth-runtime/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  templateQuery: vi.fn(),
  withAuthenticatedUser: vi.fn(),
  replaceReferences: vi.fn(),
  authorizeContentPrimitiveForUser: vi.fn(),
  authorizeMainserverDataProviderAccess: vi.fn(),
  validateCsrf: vi.fn(),
  resolveActorInfo: vi.fn(),
  resolveMutationPrincipalContext: vi.fn(),
  scopeMode: vi.fn(),
  loadCurrentMainserverDataProviderBinding: vi.fn(),
  recordMainserverDataProviderObservation: vi.fn(),
  beginMainserverMutationJournal: vi.fn(),
  finalizeMainserverMutationJournal: vi.fn(),
  createSvaMainserverEvent: vi.fn(),
  changeSvaMainserverEventVisibility: vi.fn(),
  changeSvaMainserverPoiVisibility: vi.fn(),
  updateSvaMainserverEvent: vi.fn(),
  createSvaMainserverPoi: vi.fn(),
  updateSvaMainserverPoi: vi.fn(),
  listSvaMainserverEvents: vi.fn(),
  getSvaMainserverEventDetail: vi.fn(),
  deleteSvaMainserverEvent: vi.fn(),
  listSvaMainserverPoi: vi.fn(),
  listSvaMainserverStationPoiOptions: vi.fn(),
  getSvaMainserverPoiDetail: vi.fn(),
  deleteSvaMainserverPoi: vi.fn(),
  loggerInfo: vi.fn(),
  loggerDebug: vi.fn(),
  loggerWarn: vi.fn(),
  loggerError: vi.fn(),
  createSdkLogger: vi.fn(() => ({
    debug: state.loggerDebug,
    info: state.loggerInfo,
    warn: state.loggerWarn,
    error: state.loggerError,
  })),
  getWorkspaceContext: vi.fn(() => ({ requestId: 'req-1', traceId: 'trace-1' })),
}));

vi.mock('@sva/auth-runtime/server', async (importOriginal) => ({
  readMainserverScopeResolverMode: state.scopeMode,
  resolveMainserverEditorialPrincipals: (
    await importOriginal<typeof import('@sva/auth-runtime/server')>()
  ).resolveMainserverEditorialPrincipals,
  withMediaService: (_instanceId: string, execute: (service: unknown) => unknown) =>
    execute({ replaceReferences: state.replaceReferences }),
  authorizeMainserverCreatePrincipal: vi.fn(() => ({
    allowed: true,
    authorizationMode: 'exact',
    reason: 'allowed',
  })),
  ...(await import('../../test/content-record-actions.js')),
  authorizeMainserverDataProviderAccess: state.authorizeMainserverDataProviderAccess,
  resolveEffectivePermissions: vi.fn(async () => ({ ok: true, permissions: [] })),
  withInstanceScopedDb: (_id: string, fn: (client: unknown) => unknown) =>
    fn({ query: state.templateQuery }),
  withAuthenticatedUser: state.withAuthenticatedUser,
  authorizeContentPrimitiveForUser: state.authorizeContentPrimitiveForUser,
  validateCsrf: state.validateCsrf,
  resolveActorInfo: state.resolveActorInfo,
  resolveMutationPrincipalContext: state.resolveMutationPrincipalContext,
  loadCurrentMainserverDataProviderBinding: state.loadCurrentMainserverDataProviderBinding,
  recordMainserverDataProviderObservation: state.recordMainserverDataProviderObservation,
  beginMainserverMutationJournal: state.beginMainserverMutationJournal,
  finalizeMainserverMutationJournal: state.finalizeMainserverMutationJournal,
}));

vi.mock('@sva/server-runtime', async () => {
  const actual = await vi.importActual<typeof import('@sva/server-runtime')>('@sva/server-runtime');
  return {
    ...actual,
    createSdkLogger: state.createSdkLogger,
    getWorkspaceContext: state.getWorkspaceContext,
  };
});

vi.mock('./service.js', () => ({
  SvaMainserverError: class SvaMainserverError extends Error {
    public readonly code: string;
    public readonly statusCode?: number;

    public constructor(input: {
      readonly code: string;
      readonly message: string;
      readonly statusCode?: number;
    }) {
      super(input.message);
      this.code = input.code;
      this.statusCode = input.statusCode;
    }
  },
  createSvaMainserverEvent: state.createSvaMainserverEvent,
  changeSvaMainserverEventVisibility: state.changeSvaMainserverEventVisibility,
  changeSvaMainserverPoiVisibility: state.changeSvaMainserverPoiVisibility,
  updateSvaMainserverEvent: state.updateSvaMainserverEvent,
  createSvaMainserverPoi: state.createSvaMainserverPoi,
  updateSvaMainserverPoi: state.updateSvaMainserverPoi,
  listSvaMainserverEvents: state.listSvaMainserverEvents,
  getSvaMainserverEventDetail: state.getSvaMainserverEventDetail,
  deleteSvaMainserverEvent: state.deleteSvaMainserverEvent,
  listSvaMainserverPoi: state.listSvaMainserverPoi,
  listSvaMainserverStationPoiOptions: state.listSvaMainserverStationPoiOptions,
  getSvaMainserverPoiDetail: state.getSvaMainserverPoiDetail,
  deleteSvaMainserverPoi: state.deleteSvaMainserverPoi,
}));

import { SvaMainserverError } from './errors.js';
import { dispatchSvaMainserverEventsRequest } from './events-route';
import { dispatchSvaMainserverPoiRequest } from './poi-route';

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

const createRequest = (url: string, init?: RequestInit): Request =>
  new Request(url, {
    ...init,
    headers: {
      Origin: 'https://studio.test',
      'X-Requested-With': 'XMLHttpRequest',
      ...(init?.method && init.method !== 'GET'
        ? { 'X-SVA-Acting-Principal-Type': 'organization' }
        : {}),
      ...(init?.headers ?? {}),
    },
  });

const mockAuthorizedMutation = () => {
  state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
  state.validateCsrf.mockReturnValue(null);
  state.authorizeContentPrimitiveForUser.mockResolvedValue({
    ok: true,
    actor: {
      instanceId: 'de-musterhausen',
      keycloakSubject: 'subject-1',
      organizationId: '11111111-1111-1111-8111-111111111111',
    },
    permissions: [],
  });
};

describe('mainserver content route contracts', () => {
  beforeEach(() => {
    state.scopeMode.mockReturnValue('shadow');
    state.authorizeMainserverDataProviderAccess.mockResolvedValue({
      allowed: true,
      authorizationMode: 'exact',
      reason: 'allowed',
    });
    state.loadCurrentMainserverDataProviderBinding.mockResolvedValue({
      status: 'verified',
      dataProviderId: 'dp-org-1',
    });
    state.resolveActorInfo.mockResolvedValue({
      actor: {
        instanceId: 'de-musterhausen',
        actorAccountId: '00000000-0000-4000-8000-000000000001',
      },
    });
    state.resolveMutationPrincipalContext.mockResolvedValue({
      ok: true,
      context: {
        version: 1,
        instanceId: 'de-musterhausen',
        actorAccountId: '00000000-0000-4000-8000-000000000001',
        keycloakSubject: 'subject-1',
        activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        actingPrincipalType: 'organization',
        actingPrincipalId: '11111111-1111-1111-8111-111111111111',
        credentialSource: 'organization',
        credentialFingerprint: 'a'.repeat(64),
      },
    });
    state.getSvaMainserverEventDetail.mockResolvedValue({
      data: { id: 'event-1' },
      deviations: [],
    });
    state.recordMainserverDataProviderObservation.mockResolvedValue({
      outcome: 'created',
      binding: { status: 'verified' },
    });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('ignores unrelated routes', async () => {
    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/news')
    );

    expect(response).toBeNull();
    expect(state.withAuthenticatedUser).not.toHaveBeenCalled();
  });

  it('ignores item routes with invalid percent encoding', async () => {
    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events/%E0%A4%A')
    );

    expect(response).toBeNull();
    expect(state.withAuthenticatedUser).not.toHaveBeenCalled();
  });

  it('stores templates in the authorized organization without publishing dates or identities', async () => {
    mockAuthorizedMutation();
    const url = 'https://studio.test/api/v1/mainserver/events/templates';
    state.templateQuery.mockResolvedValue({ rows: [{ id: 'one' }] });
    const draft = {
      title: 'Lesung',
      categories: [],
      pointOfInterestId: '42',
      description: 'Text',
      dates: [{ dateStart: '2027-01-06', timeStart: '12:00' }],
      addresses: [],
      contacts: [],
      urls: [],
      organizer: {},
      priceInformations: [],
      registrationRequired: false,
      maximumAttendees: '',
      media: [],
      visible: true,
      externalId: 'old',
      id: 'old',
    };
    const save = (organizationId: string) =>
      dispatchSvaMainserverEventsRequest(
        createRequest(url, {
          method: 'POST',
          body: JSON.stringify({ name: 'Bibliothek', draft, organizationId }),
        })
      );
    expect((await save('22222222-2222-4222-8222-222222222222'))?.status).toBe(409);
    expect(state.templateQuery).not.toHaveBeenCalled();
    expect((await save(ctx.activeOrganizationId))?.status).toBe(200);
    const args = state.templateQuery.mock.calls[0]?.[1];
    expect(args.slice(0, 3)).toEqual([ctx.user.instanceId, ctx.activeOrganizationId, 'Bibliothek']);
    expect(JSON.parse(args[3])).toEqual({
      ...draft,
      id: undefined,
      externalId: undefined,
      visible: undefined,
      dates: [{ timeStart: '12:00' }],
    });
    expect(state.createSvaMainserverEvent).not.toHaveBeenCalled();
  });

  it('lists events and POI after read authorization', async () => {
    mockAuthorizedMutation();
    state.listSvaMainserverEvents.mockResolvedValue({
      data: [{ id: 'event-1' }, { id: 'excluded', dataProvider: { id: 'foreign' } }],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    state.listSvaMainserverPoi.mockResolvedValue({
      data: [{ id: 'poi-1' }, { id: 'excluded', dataProvider: { id: 'foreign' } }],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });

    const eventsResponse = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events')
    );
    const poiResponse = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi')
    );

    for (const action of ['events.read', 'poi.read']) {
      expect(state.authorizeContentPrimitiveForUser).toHaveBeenCalledWith(
        expect.objectContaining({ action, credentialVisibleCompatibility: true })
      );
    }
    expect(eventsResponse?.status).toBe(200);
    await expect(eventsResponse?.json()).resolves.toEqual({
      data: [{ id: 'event-1' }],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    expect(poiResponse?.status).toBe(200);
    await expect(poiResponse?.json()).resolves.toEqual({
      data: [{ id: 'poi-1' }],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    expect(state.listSvaMainserverEvents).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        page: 1,
        pageSize: 25,
        actingPrincipalType: 'organization',
      })
    );
    expect(state.listSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        page: 1,
        pageSize: 25,
        actingPrincipalType: 'organization',
      })
    );
  });

  it('normalizes invalid pagination query parameters for event and poi lists', async () => {
    mockAuthorizedMutation();
    state.listSvaMainserverEvents.mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    state.listSvaMainserverPoi.mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });

    await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events?page=-2&pageSize=13')
    );
    await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi?page=abc&pageSize=101')
    );

    expect(state.listSvaMainserverEvents).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        page: 1,
        pageSize: 25,
        actingPrincipalType: 'organization',
      })
    );
    expect(state.listSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'de-musterhausen',
        keycloakSubject: 'subject-1',
        activeOrganizationId: '11111111-1111-1111-8111-111111111111',
        page: 1,
        pageSize: 25,
        actingPrincipalType: 'organization',
      })
    );
  });

  it('uses the explicit acting principal for places offered to tour stations', async () => {
    mockAuthorizedMutation();
    const optionsPage = {
      data: [{ id: 'poi-1', name: 'Kirche' }],
      pagination: { page: 2, pageSize: 25, hasNextPage: false },
    };
    state.listSvaMainserverStationPoiOptions.mockResolvedValue(optionsPage);
    const url =
      'https://studio.test/api/v1/mainserver/poi?selection=station&page=2&search=%20Kirche%20';
    const missingPrincipal = await dispatchSvaMainserverPoiRequest(createRequest(url));
    expect(missingPrincipal?.status).toBe(403);
    expect(state.listSvaMainserverStationPoiOptions).not.toHaveBeenCalled();

    const response = await dispatchSvaMainserverPoiRequest(
      createRequest(url, { headers: { 'X-SVA-Acting-Principal-Type': 'organization' } })
    );
    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toEqual(optionsPage);
    expect(state.listSvaMainserverPoi).not.toHaveBeenCalled();
    expect(state.listSvaMainserverStationPoiOptions).toHaveBeenCalledWith(
      expect.objectContaining({
        actingPrincipalType: 'organization',
        page: 2,
        pageSize: 25,
        search: 'Kirche',
      })
    );
  });

  it('reports a technical failure when the bound station selection source is unavailable', async () => {
    mockAuthorizedMutation();
    state.resolveMutationPrincipalContext.mockResolvedValue({
      ok: false,
      status: 'identity_provider_unavailable',
    });

    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi?selection=station', {
        headers: { 'X-SVA-Acting-Principal-Type': 'organization' },
      })
    );

    expect(response?.status).toBe(503);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'identity_provider_unavailable',
    });
    expect(state.listSvaMainserverStationPoiOptions).not.toHaveBeenCalled();
  });

  it('resolves only the requested stored POI IDs in the explicit principal', async () => {
    mockAuthorizedMutation();
    state.listSvaMainserverStationPoiOptions.mockResolvedValue({
      data: [{ id: '431', name: 'Kirche' }],
      pagination: { page: 2, pageSize: 100, hasNextPage: false },
    });
    const url =
      'https://studio.test/api/v1/mainserver/poi?selection=station&ids=431%2C819%2C431&page=2&pageSize=100';
    const response = await dispatchSvaMainserverPoiRequest(
      createRequest(url, { headers: { 'X-SVA-Acting-Principal-Type': 'organization' } })
    );

    expect(response?.status).toBe(200);
    expect(state.listSvaMainserverStationPoiOptions).toHaveBeenCalledWith(
      expect.objectContaining({
        actingPrincipalType: 'organization',
        ids: ['431', '819'],
        page: 2,
        pageSize: 100,
      })
    );
  });

  it.each([
    '',
    '01',
    '1,,2',
    '1,other',
    '1&search=Kirche',
    Array.from({ length: 201 }, (_, index) => index + 1).join(','),
  ])('rejects invalid stored POI selection IDs before reading Mainserver data: %s', async (ids) => {
    mockAuthorizedMutation();
    const url = `https://studio.test/api/v1/mainserver/poi?selection=station&ids=${ids}`;
    const response = await dispatchSvaMainserverPoiRequest(
      createRequest(url, { headers: { 'X-SVA-Acting-Principal-Type': 'organization' } })
    );

    expect(response?.status).toBe(400);
    expect(state.listSvaMainserverStationPoiOptions).not.toHaveBeenCalled();
  });

  it('reads event and POI details after item authorization', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverEventDetail.mockResolvedValue({
      data: { id: 'event-1' },
      deviations: [
        {
          fieldPath: 'dates[]',
          fieldGroup: 'dates',
          code: 'unexpected_type',
          phase: 'read',
          handling: 'omitted',
          retryable: false,
        },
      ],
    });
    state.getSvaMainserverPoiDetail.mockResolvedValue({ data: { id: 'poi-1' }, deviations: [] });

    const eventsResponse = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events/event-1')
    );
    const poiResponse = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1')
    );

    expect(eventsResponse?.status).toBe(200);
    expect(poiResponse?.status).toBe(200);
    expect(state.getSvaMainserverEventDetail).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: 'event-1', instanceId: 'de-musterhausen' })
    );
    expect(state.getSvaMainserverPoiDetail).toHaveBeenCalledWith(
      expect.objectContaining({ poiId: 'poi-1', instanceId: 'de-musterhausen' })
    );
    await expect(eventsResponse?.json()).resolves.toEqual({
      data: { id: 'event-1' },
      meta: { deviations: [expect.objectContaining({ fieldPath: 'dates[]' })] },
    });
    expect(state.loggerWarn).toHaveBeenCalledWith(
      'Mainserver detail response degraded',
      expect.objectContaining({ field_path: 'dates[]', deviation_code: 'unexpected_type' })
    );
  });

  it.each([
    [
      'events',
      dispatchSvaMainserverEventsRequest,
      state.getSvaMainserverEventDetail,
      'events.read',
    ],
    ['poi', dispatchSvaMainserverPoiRequest, state.getSvaMainserverPoiDetail, 'poi.read'],
  ])(
    'denies %s detail when the principal cannot read its DataProvider',
    async (path, dispatch, getDetail, action) => {
      mockAuthorizedMutation();
      getDetail.mockResolvedValue({
        data: { id: 'item-1', dataProvider: { id: 'dp-other' } },
        deviations: [],
      });
      const request = () =>
        createRequest(`https://studio.test/api/v1/mainserver/${path}/item-1`, {
          headers: { 'X-SVA-Acting-Principal-Type': 'organization' },
        });
      const allowed = await dispatch(request());
      expect(allowed?.status).toBe(200);
      expect(getDetail).toHaveBeenCalledWith(
        expect.objectContaining({
          actingPrincipalType: 'organization',
          credentialFingerprint: 'a'.repeat(64),
        })
      );
      state.authorizeMainserverDataProviderAccess.mockClear();
      state.authorizeContentPrimitiveForUser
        .mockResolvedValueOnce({
          ok: true,
          actor: { instanceId: 'de-musterhausen', keycloakSubject: 'subject-1' },
          permissions: [],
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 403,
          error: 'forbidden',
          message: 'Forbidden',
        });
      state.authorizeMainserverDataProviderAccess.mockImplementation(async (input) => ({
        allowed: input.action !== action,
        authorizationMode: 'exact',
        reason: input.action === action ? 'data_provider_mismatch' : 'allowed',
      }));

      const response = await dispatch(request());

      expect(response?.status).toBe(403);
      expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          action,
          dataProviderId: 'dp-other',
          forceExactScopeAuthorization: true,
        })
      );
    }
  );

  it.each([
    ['events', dispatchSvaMainserverEventsRequest, state.getSvaMainserverEventDetail],
    ['poi', dispatchSvaMainserverPoiRequest, state.getSvaMainserverPoiDetail],
  ] as const)(
    'keeps the automatic %s detail readable through the personal source after an organization failure',
    async (path, dispatch, getDetail) => {
      mockAuthorizedMutation();
      state.scopeMode.mockReturnValue('automatic');
      state.resolveMutationPrincipalContext.mockImplementation(async (input) =>
        input.actingPrincipalType === 'organization'
          ? { ok: false, status: 'database_unavailable' }
          : { ok: true, context: { ...input, credentialFingerprint: 'a'.repeat(64) } }
      );
      getDetail.mockResolvedValue({
        data: { id: 'item-1', dataProvider: { id: 'dp-user' } },
        deviations: [],
      });

      const response = await dispatch(
        createRequest(`https://studio.test/api/v1/mainserver/${path}/item-1`)
      );

      expect(response?.status).toBe(200);
      await expect(response?.json()).resolves.toMatchObject({ data: { id: 'item-1' } });
      expect(
        state.resolveMutationPrincipalContext.mock.calls.map(([input]) => input.actingPrincipalType)
      ).toEqual(['organization', 'user']);
      expect(getDetail).toHaveBeenCalledOnce();
      expect(getDetail).toHaveBeenCalledWith(
        expect.objectContaining({ actingPrincipalType: 'user', editorialRead: true })
      );
      expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
        expect.objectContaining({ action: `${path}.read`, dataProviderId: 'dp-user' })
      );
    }
  );

  it.each([
    ['events', 'PATCH', dispatchSvaMainserverEventsRequest, state.getSvaMainserverEventDetail],
    ['events', 'DELETE', dispatchSvaMainserverEventsRequest, state.getSvaMainserverEventDetail],
    ['poi', 'PATCH', dispatchSvaMainserverPoiRequest, state.getSvaMainserverPoiDetail],
    ['poi', 'DELETE', dispatchSvaMainserverPoiRequest, state.getSvaMainserverPoiDetail],
  ] as const)(
    'enforces exact organization scope for %s %s',
    async (kind, method, dispatch, load) => {
      mockAuthorizedMutation();
      load.mockResolvedValue({
        data: { id: 'item-1', dataProvider: { id: 'foreign-provider' } },
        deviations: [],
      });
      state.authorizeMainserverDataProviderAccess.mockImplementation(async (input) => ({
        allowed: input.action.endsWith('.read') || input.forceExactScopeAuthorization !== true,
        authorizationMode: 'exact',
        reason: 'data_provider_mismatch',
      }));
      const response = await dispatch(
        createRequest(`https://studio.test/api/v1/mainserver/${kind}/item-1`, {
          method,
          ...(method === 'PATCH'
            ? { body: JSON.stringify(kind === 'events' ? { title: 'Event' } : { name: 'Ort' }) }
            : {}),
        })
      );
      expect(response?.status).toBe(403);
      expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          action: `${kind}.${method === 'PATCH' ? 'update' : 'delete'}`,
          forceExactScopeAuthorization: true,
          dataProviderId: 'foreign-provider',
        })
      );
      for (const write of [
        state.updateSvaMainserverEvent,
        state.deleteSvaMainserverEvent,
        state.updateSvaMainserverPoi,
        state.deleteSvaMainserverPoi,
      ])
        expect(write).not.toHaveBeenCalled();
    }
  );

  it('creates events with parsed dates, contact, URLs, addresses, recurrence and POI link', async () => {
    mockAuthorizedMutation();
    state.createSvaMainserverEvent.mockResolvedValue({ id: 'event-1' });

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events', {
        method: 'POST',
        body: JSON.stringify({
          title: ' Stadtfest ',
          description: 'Sommerprogramm',
          externalId: 'ext-1',
          keywords: 'stadt,fest',
          repeat: true,
          categoryName: 'Kultur',
          dates: [
            {
              weekday: 'Samstag',
              dateStart: '2026-06-06',
              dateEnd: '2026-06-07',
              timeStart: '10:00',
              timeEnd: '20:00',
              timeDescription: 'ganztägig',
              useOnlyTimeDescription: false,
            },
            null,
          ],
          categories: [{ name: 'Festival' }],
          addresses: [
            {
              id: '42',
              addition: 'Marktplatz',
              street: 'Markt 1',
              zip: '12345',
              city: 'Musterhausen',
              kind: 'venue',
              geoLocation: { latitude: '52.5', longitude: '13.4' },
            },
          ],
          contact: {
            firstName: 'Erika',
            lastName: 'Mustermann',
            phone: '+49 30 123',
            fax: '+49 30 456',
            email: 'event@example.invalid',
            webUrls: [{ url: 'https://example.invalid/contact', description: 'Kontakt' }],
          },
          urls: [{ url: 'https://example.invalid/event', description: 'Programm' }],
          mediaContents: [
            {
              captionText: ' Titelbild ',
              copyright: ' Stadt ',
              contentType: 'image',
              sourceUrl: { url: 'https://example.invalid/event.jpg', description: ' Bühnenfoto ' },
            },
          ],
          tags: [' draußen ', '', 7],
          recurring: 'weekly',
          recurringType: 'weekday',
          recurringInterval: '1',
          recurringWeekdays: [' sa ', '', 0],
          pointOfInterestId: 'poi-1',
          visible: false,
        }),
      })
    );

    expect(response?.status).toBe(201);
    expect(state.createSvaMainserverEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: {
          title: 'Stadtfest',
          description: 'Sommerprogramm',
          externalId: 'ext-1',
          keywords: 'stadt,fest',
          dates: [
            {
              weekday: 'Samstag',
              dateStart: '2026-06-06',
              dateEnd: '2026-06-07',
              timeStart: '10:00',
              timeEnd: '20:00',
              timeDescription: 'ganztägig',
              useOnlyTimeDescription: false,
            },
          ],
          repeat: true,
          categoryName: 'Kultur',
          categories: [{ name: 'Festival' }],
          addresses: [
            {
              id: 42,
              addition: 'Marktplatz',
              street: 'Markt 1',
              zip: '12345',
              city: 'Musterhausen',
              kind: 'venue',
              geoLocation: { latitude: 52.5, longitude: 13.4 },
            },
          ],
          contacts: [
            {
              firstName: 'Erika',
              lastName: 'Mustermann',
              phone: '+49 30 123',
              fax: '+49 30 456',
              email: 'event@example.invalid',
              webUrls: [{ url: 'https://example.invalid/contact', description: 'Kontakt' }],
            },
          ],
          urls: [{ url: 'https://example.invalid/event', description: 'Programm' }],
          mediaContents: [
            {
              captionText: 'Titelbild',
              copyright: 'Stadt',
              contentType: 'image',
              sourceUrl: { url: 'https://example.invalid/event.jpg', description: 'Bühnenfoto' },
            },
          ],
          tags: ['draußen'],
          recurring: 'weekly',
          recurringType: 'weekday',
          recurringInterval: '1',
          // Numeric weekdays are the Mainserver read shape and must survive a write.
          recurringWeekdays: ['sa', '0'],
          pointOfInterestId: 'poi-1',
        },
      })
    );
    expect(state.changeSvaMainserverEventVisibility).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'event-1',
        visible: false,
      })
    );
  });

  it('sanitizes event and POI rich-text descriptions before forwarding them', async () => {
    mockAuthorizedMutation();
    state.createSvaMainserverEvent.mockResolvedValue({ id: 'event-1' });
    state.createSvaMainserverPoi.mockResolvedValue({ id: 'poi-1' });
    const unsafeDescription =
      '<h2 onclick="alert(1)">Titel</h2><script>alert(1)</script><a href="javascript:alert(1)">Link</a>';

    const eventResponse = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events', {
        method: 'POST',
        body: JSON.stringify({ title: 'Veranstaltung', description: unsafeDescription }),
      })
    );
    const poiResponse = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi', {
        method: 'POST',
        body: JSON.stringify({ name: 'Ort', description: unsafeDescription }),
      })
    );

    expect(eventResponse?.status).toBe(201);
    expect(poiResponse?.status).toBe(201);
    expect(state.createSvaMainserverEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: expect.objectContaining({ description: '<h2>Titel</h2><a>Link</a>' }),
      })
    );
    expect(state.createSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({
        poi: expect.objectContaining({ description: '<h2>Titel</h2><a>Link</a>' }),
      })
    );
  });

  it('forwards stored media ids to the host source merge for events and POI', async () => {
    mockAuthorizedMutation();
    state.updateSvaMainserverEvent.mockResolvedValue({ id: 'event-1' });
    state.createSvaMainserverPoi.mockResolvedValue({ id: 'poi-1' });
    const mediaContents = [{ id: 'media-1', sourceUrl: { url: 'https://example.invalid/a.jpg' } }];

    await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events/event-1', {
        method: 'PATCH',
        body: JSON.stringify({ title: 'Flohmarkt', mediaContents }),
      })
    );
    await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi', {
        method: 'POST',
        body: JSON.stringify({ name: 'Ort', mediaContents }),
      })
    );

    expect(state.updateSvaMainserverEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: expect.objectContaining({
          mediaContents: [{ id: 'media-1', sourceUrl: { url: 'https://example.invalid/a.jpg' } }],
        }),
      })
    );
    expect(state.createSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({
        poi: expect.objectContaining({
          mediaContents: [{ id: 'media-1', sourceUrl: { url: 'https://example.invalid/a.jpg' } }],
        }),
      })
    );
  });

  it('updates events with normalized optional fields and nested relations', async () => {
    mockAuthorizedMutation();
    state.updateSvaMainserverEvent.mockResolvedValue({ id: 'event-1' });

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events/event-1', {
        method: 'PATCH',
        body: JSON.stringify({
          title: ' Feierabendmarkt ',
          description: ' Regionales Angebot ',
          externalId: 'event-ext-2',
          keywords: ' markt ',
          repeat: false,
          categoryName: 'Freizeit',
          dates: [
            {
              weekday: ' Freitag ',
              dateStart: '2026-09-11',
              timeDescription: ' abends ',
              useOnlyTimeDescription: true,
            },
          ],
          categories: [{ name: ' Wochenmarkt ', payload: { icon: 'bag' } }],
          addresses: [
            {
              addition: ' Innenhof ',
              city: 'Musterhausen',
              geoLocation: { latitude: '52.6', longitude: '13.5' },
            },
          ],
          contact: {
            firstName: ' Eva ',
            email: 'markt@example.invalid',
            webUrls: [{ url: 'https://example.invalid/markt', description: ' Details ' }],
          },
          urls: [{ url: 'https://example.invalid/programm', description: ' Programm ' }],
          mediaContents: [
            {
              captionText: ' Marktbild ',
              contentType: 'image',
              sourceUrl: {
                url: 'https://example.invalid/markt.jpg',
                description: ' Abendstimmung ',
              },
            },
          ],
          tags: [' regional ', '', null],
          recurring: 'monthly',
          recurringType: 'date',
          recurringInterval: '2',
          recurringWeekdays: [' fr ', '', false],
          pointOfInterestId: 'poi-9',
          visible: false,
        }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'event-1',
        event: {
          title: 'Feierabendmarkt',
          description: 'Regionales Angebot',
          externalId: 'event-ext-2',
          keywords: 'markt',
          repeat: false,
          categoryName: 'Freizeit',
          dates: [
            {
              weekday: 'Freitag',
              dateStart: '2026-09-11',
              timeDescription: 'abends',
              useOnlyTimeDescription: true,
            },
          ],
          categories: [{ name: 'Wochenmarkt', payload: { icon: 'bag' } }],
          addresses: [
            {
              addition: 'Innenhof',
              city: 'Musterhausen',
              geoLocation: { latitude: 52.6, longitude: 13.5 },
            },
          ],
          contacts: [
            {
              firstName: 'Eva',
              email: 'markt@example.invalid',
              webUrls: [{ url: 'https://example.invalid/markt', description: 'Details' }],
            },
          ],
          urls: [{ url: 'https://example.invalid/programm', description: 'Programm' }],
          mediaContents: [
            {
              captionText: 'Marktbild',
              contentType: 'image',
              sourceUrl: { url: 'https://example.invalid/markt.jpg', description: 'Abendstimmung' },
            },
          ],
          tags: ['regional'],
          recurring: 'monthly',
          recurringType: 'date',
          recurringInterval: '2',
          recurringWeekdays: ['fr'],
          pointOfInterestId: 'poi-9',
        },
      })
    );
    expect(state.changeSvaMainserverEventVisibility).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'event-1',
        visible: false,
      })
    );
  });

  it('returns a partial-success error when event visibility fails after create', async () => {
    mockAuthorizedMutation();
    state.createSvaMainserverEvent.mockResolvedValue({ id: 'event-1', title: 'Sommerfest' });
    state.changeSvaMainserverEventVisibility.mockRejectedValue(
      new SvaMainserverError({
        code: 'invalid_response',
        message: 'Sichtbarkeit fehlgeschlagen',
        statusCode: 502,
      })
    );

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Sommerfest',
          visible: false,
        }),
      })
    );

    expect(response?.status).toBe(502);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'invalid_response',
      partialSuccess: true,
      data: {
        id: 'event-1',
        title: 'Sommerfest',
        visible: false,
      },
    });
  });

  it('returns a partial-success error when event visibility fails after update', async () => {
    mockAuthorizedMutation();
    state.updateSvaMainserverEvent.mockResolvedValue({ id: 'event-1', title: 'Feierabendmarkt' });
    state.changeSvaMainserverEventVisibility.mockRejectedValue(
      new SvaMainserverError({
        code: 'invalid_response',
        message: 'Sichtbarkeit fehlgeschlagen',
        statusCode: 502,
      })
    );

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events/event-1', {
        method: 'PATCH',
        body: JSON.stringify({
          title: 'Feierabendmarkt',
          visible: false,
        }),
      })
    );

    expect(response?.status).toBe(502);
    await expect(response?.json()).resolves.toMatchObject({
      error: 'invalid_response',
      partialSuccess: true,
      data: {
        id: 'event-1',
        title: 'Feierabendmarkt',
        visible: false,
      },
    });
  });

  it('accepts expanded event structures with contacts, organizer, prices and accessibility information', async () => {
    mockAuthorizedMutation();
    state.updateSvaMainserverEvent.mockResolvedValue({ id: 'event-9' });

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events/event-9', {
        method: 'PATCH',
        body: JSON.stringify({
          title: 'Lange Nacht',
          contacts: [
            { firstName: 'Eva', email: 'eva@example.invalid' },
            { firstName: 'Tom', phone: '+49 30 123' },
          ],
          organizer: {
            name: 'Stadtmarketing',
            address: { street: 'Marktplatz 1', city: 'Musterhausen' },
            contact: { email: 'orga@example.invalid' },
          },
          priceInformations: [
            { category: 'Erwachsene', amount: 12, description: 'Abendkasse' },
            { category: 'Kinder', amount: 0 },
          ],
          accessibilityInformation: {
            description: 'Stufenlos erreichbar',
            types: 'wheelchair',
            urls: [{ url: 'https://example.invalid/barrierefrei', description: 'Details' }],
          },
        }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'event-9',
        event: expect.objectContaining({
          contacts: [
            { firstName: 'Eva', email: 'eva@example.invalid' },
            { firstName: 'Tom', phone: '+49 30 123' },
          ],
          organizer: {
            name: 'Stadtmarketing',
            address: { street: 'Marktplatz 1', city: 'Musterhausen' },
            contact: { email: 'orga@example.invalid' },
          },
          priceInformations: [
            { category: 'Erwachsene', amount: 12, description: 'Abendkasse' },
            { category: 'Kinder', amount: 0 },
          ],
          accessibilityInformation: {
            description: 'Stufenlos erreichbar',
            types: 'wheelchair',
            urls: [{ url: 'https://example.invalid/barrierefrei', description: 'Details' }],
          },
        }),
      })
    );
  });

  it('creates POI with normalized optional fields, payload, contact, URLs and addresses', async () => {
    mockAuthorizedMutation();
    state.createSvaMainserverPoi.mockResolvedValue({ id: 'poi-1' });

    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi', {
        method: 'POST',
        body: JSON.stringify({
          name: ' Bürgeramt ',
          description: ' Zentrale Annahme ',
          mobileDescription: ' Kurztext ',
          externalId: 'poi-ext-2',
          keywords: ' service ',
          active: true,
          categoryName: 'Service',
          payload: { source: 'portal' },
          categories: [{ name: ' Beratung ', children: [{ name: ' Anmeldung ' }] }],
          addresses: [
            {
              id: '7',
              street: 'Rathausgasse 2',
              city: 'Musterhausen',
              geoLocation: { latitude: '52.4', longitude: '13.2' },
            },
          ],
          contact: {
            lastName: 'Team',
            phone: '+49 30 555',
            webUrls: [{ url: 'https://example.invalid/buergerservice', description: ' Kontakt ' }],
          },
          webUrls: [{ url: 'https://example.invalid/buergeramt', description: ' Infos ' }],
          tags: [' amt ', '', 1],
        }),
      })
    );

    expect(response?.status).toBe(201);
    expect(state.createSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({
        poi: {
          name: 'Bürgeramt',
          description: 'Zentrale Annahme',
          mobileDescription: 'Kurztext',
          externalId: 'poi-ext-2',
          keywords: 'service',
          active: true,
          categoryName: 'Service',
          payload: { source: 'portal' },
          categories: [{ name: 'Beratung', children: [{ name: 'Anmeldung' }] }],
          addresses: [
            {
              id: 7,
              street: 'Rathausgasse 2',
              city: 'Musterhausen',
              geoLocation: { latitude: 52.4, longitude: 13.2 },
            },
          ],
          contact: {
            lastName: 'Team',
            phone: '+49 30 555',
            webUrls: [{ url: 'https://example.invalid/buergerservice', description: 'Kontakt' }],
          },
          webUrls: [{ url: 'https://example.invalid/buergeramt', description: 'Infos' }],
          tags: ['amt'],
        },
      })
    );
  });

  it.each([true, false])('changes only POI visibility to %s', async (visible) => {
    mockAuthorizedMutation();
    state.getSvaMainserverPoiDetail.mockResolvedValue({
      data: { id: 'poi-1', visible: !visible, active: false, dataProvider: { id: 'dp-org-1' } },
      deviations: [],
    });
    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
        method: 'PATCH',
        body: JSON.stringify({ visible }),
      })
    );
    expect(response?.status).toBe(200);
    expect(state.changeSvaMainserverPoiVisibility).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ poiId: 'poi-1', visible })
    );
    expect(state.updateSvaMainserverPoi).not.toHaveBeenCalled();
    expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        action: visible ? 'content.publish' : 'content.changeStatus',
      })
    );
  });

  it('does not change POI visibility when publication is denied', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverPoiDetail.mockResolvedValue({
      data: { id: 'poi-1', visible: false, dataProvider: { id: 'dp-org-1' } },
      deviations: [],
    });
    state.authorizeMainserverDataProviderAccess.mockImplementation(async ({ action }) => ({
      allowed: action !== 'content.publish',
      authorizationMode: 'exact',
      reason: action === 'content.publish' ? 'data_provider_mismatch' : 'allowed',
    }));
    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
        method: 'PATCH',
        body: JSON.stringify({ visible: true }),
      })
    );
    expect(response?.status).toBe(403);
    expect(state.changeSvaMainserverPoiVisibility).not.toHaveBeenCalled();
    expect(state.updateSvaMainserverPoi).not.toHaveBeenCalled();
  });

  it.each([{}, { externalId: 'ext-1' }])(
    'writes and verifies a hidden POI without a second write (%j)',
    async (identity) => {
      mockAuthorizedMutation();
      const draft = {
        id: 'poi-1',
        visible: false,
        status: 'draft',
        dataProvider: { id: 'dp-org-1' },
      };
      state.createSvaMainserverPoi.mockResolvedValue(draft);
      state.getSvaMainserverPoiDetail.mockResolvedValue({ data: draft, deviations: [] });
      const response = await dispatchSvaMainserverPoiRequest(
        createRequest('https://studio.test/api/v1/mainserver/poi', {
          method: 'POST',
          body: JSON.stringify({ name: 'Ort', visible: false, ...identity }),
        })
      );
      expect(response?.status).toBe(201);
      expect(state.createSvaMainserverPoi).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ poi: { name: 'Ort', visible: false, ...identity } })
      );
      expect(state.getSvaMainserverPoiDetail).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ poiId: 'poi-1' })
      );
      expect(state.changeSvaMainserverPoiVisibility).not.toHaveBeenCalled();
      await expect(response?.json()).resolves.toMatchObject({
        data: { visible: false, status: 'draft' },
      });
    }
  );

  it.each([
    [false, 'poi.update'],
    [false, 'content.changeStatus'],
    [true, 'poi.update'],
    [true, 'content.publish'],
  ] as const)(
    'requires the additional authorization for visible=%s and denies %s before writing',
    async (visible, deniedAction) => {
      mockAuthorizedMutation();
      vi.mocked(authorizeMainserverCreatePrincipal).mockImplementation(({ action }) => ({
        allowed: action !== deniedAction,
        authorizationMode: 'exact',
        reason: action === deniedAction ? 'forbidden' : 'allowed',
        resolverMode: 'automatic',
      }));
      const response = await dispatchSvaMainserverPoiRequest(
        createRequest('https://studio.test/api/v1/mainserver/poi', {
          method: 'POST',
          body: JSON.stringify({ name: 'Ort', visible, externalId: 'ext-1' }),
        })
      );
      expect(response?.status).toBe(403);
      expect(state.createSvaMainserverPoi).not.toHaveBeenCalled();
      expect(state.changeSvaMainserverPoiVisibility).not.toHaveBeenCalled();
    }
  );

  it.each([
    { writeVisible: true, readVisible: false },
    { writeVisible: false, readVisible: true },
    { writeVisible: false, readVisible: undefined },
  ])(
    'reports unconfirmed POI draft visibility without another write (%j)',
    async ({ writeVisible, readVisible }) => {
      mockAuthorizedMutation();
      state.createSvaMainserverPoi.mockResolvedValue({
        id: 'poi-1',
        visible: writeVisible,
        dataProvider: { id: 'dp-org-1' },
      });
      if (readVisible === undefined) {
        state.getSvaMainserverPoiDetail.mockRejectedValue(new Error('Readback unavailable'));
      } else {
        state.getSvaMainserverPoiDetail.mockResolvedValue({
          data: { id: 'poi-1', visible: readVisible, dataProvider: { id: 'dp-org-1' } },
          deviations: [],
        });
      }
      const response = await dispatchSvaMainserverPoiRequest(
        createRequest('https://studio.test/api/v1/mainserver/poi', {
          method: 'POST',
          body: JSON.stringify({ name: 'Ort', visible: false }),
        })
      );
      expect(response?.status).toBe(502);
      expect(state.createSvaMainserverPoi).toHaveBeenCalledOnce();
      expect(state.getSvaMainserverPoiDetail).toHaveBeenCalledOnce();
      expect(state.changeSvaMainserverPoiVisibility).not.toHaveBeenCalled();
      expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
        expect.objectContaining({
          contentId: 'poi-1',
          providerOutcome: 'succeeded',
          reconciliationStatus: 'reconciliation_required',
          lastErrorCode: 'poi_draft_visibility_unconfirmed',
        })
      );
      await expect(response?.json()).resolves.toMatchObject({
        error: 'poi_visibility_failed',
        partialSuccess: true,
        details: { contentId: 'poi-1' },
      });
    }
  );

  it('keeps the visibility step for an authorized visible POI with an external ID', async () => {
    mockAuthorizedMutation();
    state.createSvaMainserverPoi.mockResolvedValue({
      id: 'poi-1',
      visible: false,
      dataProvider: { id: 'dp-org-1' },
    });
    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi', {
        method: 'POST',
        body: JSON.stringify({ name: 'Ort', visible: true, externalId: 'ext-1' }),
      })
    );
    expect(response?.status).toBe(201);
    expect(authorizeMainserverCreatePrincipal).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'poi.update' })
    );
    expect(authorizeMainserverCreatePrincipal).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'content.publish' })
    );
    expect(state.changeSvaMainserverPoiVisibility).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ poiId: 'poi-1', visible: true })
    );
  });

  it.each([null, 'true', 1])(
    'rejects invalid POI visibility %s before writing',
    async (visible) => {
      mockAuthorizedMutation();
      const response = await dispatchSvaMainserverPoiRequest(
        createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
          method: 'PATCH',
          body: JSON.stringify({ visible }),
        })
      );
      expect(response?.status).toBe(400);
      expect(state.changeSvaMainserverPoiVisibility).not.toHaveBeenCalled();
      expect(state.updateSvaMainserverPoi).not.toHaveBeenCalled();
    }
  );

  it.each(['dp-org-1', 'dp-other-owner'])(
    'updates an authorized POI owned by %s without requesting voucher rights or transferring ownership',
    async (dataProviderId) => {
      mockAuthorizedMutation();
      state.getSvaMainserverPoiDetail.mockResolvedValue({
        data: { id: 'poi-1', dataProvider: { id: dataProviderId } },
        deviations: [],
      });
      state.updateSvaMainserverPoi.mockResolvedValue({
        id: 'poi-1',
        dataProvider: { id: dataProviderId },
      });
      const response = await dispatchSvaMainserverPoiRequest(
        createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
          method: 'PATCH',
          body: JSON.stringify({
            name: 'Ort',
            vouchers: [{ id: '2' }],
            dataProviderId: 'injected-owner',
          }),
        })
      );
      expect(response?.status).toBe(200);
      expect(state.authorizeMainserverDataProviderAccess).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'poi.update',
          contentId: 'poi-1',
          dataProviderId,
        })
      );
      expect(
        state.authorizeContentPrimitiveForUser.mock.calls.some(([call]) =>
          call.action.startsWith('vouchers.')
        )
      ).toBe(false);
      expect(state.updateSvaMainserverPoi).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          poiId: 'poi-1',
          poi: { name: 'Ort' },
        })
      );
      const written = state.updateSvaMainserverPoi.mock.calls[0]![0];
      expect(written).not.toHaveProperty('dataProviderId');
      expect(written).not.toHaveProperty('voucherResetFingerprint');
    }
  );

  it('denies a foreign POI when the actor lacks provider-scoped update access', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverPoiDetail.mockResolvedValue({
      data: { id: 'poi-1', dataProvider: { id: 'foreign' } },
      deviations: [],
    });
    state.authorizeMainserverDataProviderAccess.mockResolvedValue({
      allowed: false,
      reason: 'access_scope_mismatch',
      authorizationMode: 'exact',
    });
    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Ort' }),
      })
    );
    expect(response?.status).toBe(403);
    expect(state.updateSvaMainserverPoi).not.toHaveBeenCalled();
    expect(state.changeSvaMainserverPoiVisibility).not.toHaveBeenCalled();
  });

  it.each([
    'X-SVA-Voucher-Reset-Mode',
    'X-SVA-Voucher-Reset-Id',
    'X-SVA-Voucher-Reset-Fingerprint',
  ])('rejects stale editor header %s before any mutation', async (header) => {
    mockAuthorizedMutation();
    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
        method: 'PATCH',
        headers: { [header]: 'prepare' },
        body: JSON.stringify({ name: 'Ort' }),
      })
    );
    expect(response?.status).toBe(409);
    await expect(response?.json()).resolves.toMatchObject({ error: 'poi_editor_reload_required' });
    expect(state.updateSvaMainserverPoi).not.toHaveBeenCalled();
    expect(state.changeSvaMainserverPoiVisibility).not.toHaveBeenCalled();
    expect(state.beginMainserverMutationJournal).not.toHaveBeenCalled();
  });

  it('applies editor visibility after saving POI content', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverPoiDetail.mockResolvedValue({
      data: { id: 'poi-1', visible: true },
      deviations: [],
    });
    state.updateSvaMainserverPoi.mockResolvedValue({ id: 'poi-1', visible: true });
    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Ort', visible: false }),
      })
    );
    expect(response?.status).toBe(200);
    expect(state.changeSvaMainserverPoiVisibility).toHaveBeenCalledWith(
      expect.objectContaining({ poiId: 'poi-1', visible: false })
    );
    await expect(response?.json()).resolves.toMatchObject({ data: { visible: false } });
  });

  it('reports partial success when editor visibility fails after the content write', async () => {
    mockAuthorizedMutation();
    state.getSvaMainserverPoiDetail.mockResolvedValue({
      data: { id: 'poi-1', visible: true },
      deviations: [],
    });
    state.updateSvaMainserverPoi.mockResolvedValue({ id: 'poi-1', visible: true });
    state.changeSvaMainserverPoiVisibility.mockRejectedValue(new Error('failed'));
    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Ort', visible: false }),
      })
    );
    expect(response?.status).toBe(502);
    await expect(response?.json()).resolves.toMatchObject({
      partialSuccess: true,
      error: 'poi_visibility_failed',
      details: { contentId: 'poi-1' },
    });
  });

  it('updates POI with parsed optional fields, payload, contact, URLs and addresses', async () => {
    mockAuthorizedMutation();
    state.updateSvaMainserverPoi.mockResolvedValue({ id: 'poi-1' });

    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
        method: 'PATCH',
        body: JSON.stringify({
          name: ' Rathaus ',
          description: 'Zentrale Verwaltung',
          mobileDescription: 'Kurzinfo',
          externalId: 'poi-ext-1',
          keywords: 'service',
          active: false,
          categoryName: 'Verwaltung',
          payload: { source: 'cms' },
          categories: [{ name: 'Bürgerbüro' }],
          addresses: [{ street: 'Rathausplatz 1', city: 'Musterhausen' }],
          contact: { email: 'poi@example.invalid' },
          webUrls: [{ url: 'https://example.invalid/poi' }],
          tags: [' amt '],
        }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({
        poiId: 'poi-1',
        poi: {
          name: 'Rathaus',
          description: 'Zentrale Verwaltung',
          mobileDescription: 'Kurzinfo',
          externalId: 'poi-ext-1',
          keywords: 'service',
          active: false,
          categoryName: 'Verwaltung',
          payload: { source: 'cms' },
          categories: [{ name: 'Bürgerbüro' }],
          addresses: [{ street: 'Rathausplatz 1', city: 'Musterhausen' }],
          contact: { email: 'poi@example.invalid' },
          webUrls: [{ url: 'https://example.invalid/poi' }],
          tags: ['amt'],
        },
      })
    );
  });

  it('preserves explicit empty externalId and keywords values during POI updates', async () => {
    mockAuthorizedMutation();
    state.updateSvaMainserverPoi.mockResolvedValue({ id: 'poi-1' });

    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
        method: 'PATCH',
        body: JSON.stringify({
          name: ' Rathaus ',
          externalId: '   ',
          keywords: '',
        }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({
        poiId: 'poi-1',
        poi: expect.objectContaining({
          name: 'Rathaus',
          externalId: '',
          keywords: '',
        }),
      })
    );
  });

  it('preserves explicit mobile description clearing values during POI updates', async () => {
    mockAuthorizedMutation();
    state.updateSvaMainserverPoi.mockResolvedValue({ id: 'poi-1' });

    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
        method: 'PATCH',
        body: JSON.stringify({
          name: ' Rathaus ',
          mobileDescription: '   ',
        }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({
        poiId: 'poi-1',
        poi: expect.objectContaining({
          name: 'Rathaus',
          mobileDescription: '',
        }),
      })
    );
  });

  it('creates POI with structured editor-owned sections without dropping nested fields', async () => {
    mockAuthorizedMutation();
    state.createSvaMainserverPoi.mockResolvedValue({ id: 'poi-structured-1' });

    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi', {
        method: 'POST',
        body: JSON.stringify({
          name: ' Stadtpark ',
          addresses: [
            {
              addition: ' Nordtor ',
              street: 'Parkallee 1',
              zip: '12345',
              city: 'Musterhausen',
              kind: 'visit',
              geoLocation: { latitude: '52.5', longitude: '13.4' },
            },
          ],
          contact: {
            firstName: 'Anna',
            lastName: 'Muster',
            phone: '+49 30 1234',
            fax: '+49 30 5555',
            email: 'park@example.invalid',
            webUrls: [{ url: 'https://example.invalid/contact', description: ' Kontakt ' }],
          },
          openingHours: [
            {
              weekday: 'MO',
              dateFrom: '2026-06-01',
              dateTo: '2026-09-30',
              timeFrom: '08:00',
              timeTo: '18:00',
              open: true,
              description: ' Sommer ',
            },
            {
              weekday: 'TU',
              timeFrom: '09:00',
              timeTo: '17:00',
              open: false,
              description: ' Winter ',
            },
          ],
          priceInformations: [
            { name: ' Erwachsene ', amount: '12.5', description: ' Eintritt ', category: 'adult' },
            { name: ' Kinder ', amount: 7.5, category: 'child' },
          ],
          operatingCompany: {
            name: ' Stadtwerke ',
            address: { street: 'Betriebshof 1', city: 'Musterhausen' },
            contact: { email: 'betrieb@example.invalid' },
          },
          mediaContents: [
            {
              captionText: ' Parkplan ',
              copyright: ' Stadt ',
              contentType: 'image',
              sourceUrl: { url: 'https://example.invalid/park.jpg', description: ' Karte ' },
            },
          ],
          location: {
            name: ' Stadtpark ',
            district: ' Mitte ',
            regionName: 'Region',
            geoLocation: { latitude: 52.6, longitude: 13.5 },
          },
          certificates: [{ name: ' Familienfreundlich ' }],
          accessibilityInformation: {
            description: ' Stufenlos ',
            types: 'wheelchair',
            urls: [{ url: 'https://example.invalid/accessibility', description: ' Details ' }],
          },
        }),
      })
    );

    expect(response?.status).toBe(201);
    expect(state.createSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({
        poi: expect.objectContaining({
          addresses: [
            {
              addition: 'Nordtor',
              street: 'Parkallee 1',
              zip: '12345',
              city: 'Musterhausen',
              kind: 'visit',
              geoLocation: { latitude: 52.5, longitude: 13.4 },
            },
          ],
          contact: {
            firstName: 'Anna',
            lastName: 'Muster',
            phone: '+49 30 1234',
            fax: '+49 30 5555',
            email: 'park@example.invalid',
            webUrls: [{ url: 'https://example.invalid/contact', description: 'Kontakt' }],
          },
          openingHours: [
            {
              weekday: 'MO',
              dateFrom: '2026-06-01',
              dateTo: '2026-09-30',
              timeFrom: '08:00',
              timeTo: '18:00',
              open: true,
              description: 'Sommer',
            },
            {
              weekday: 'TU',
              timeFrom: '09:00',
              timeTo: '17:00',
              open: false,
              description: 'Winter',
            },
          ],
          priceInformations: [
            { name: 'Erwachsene', amount: 12.5, description: 'Eintritt', category: 'adult' },
            { name: 'Kinder', amount: 7.5, category: 'child' },
          ],
          operatingCompany: {
            name: 'Stadtwerke',
            address: { street: 'Betriebshof 1', city: 'Musterhausen' },
            contact: { email: 'betrieb@example.invalid' },
          },
          mediaContents: [
            {
              captionText: 'Parkplan',
              copyright: 'Stadt',
              contentType: 'image',
              sourceUrl: { url: 'https://example.invalid/park.jpg', description: 'Karte' },
            },
          ],
          location: {
            name: 'Stadtpark',
            district: 'Mitte',
            regionName: 'Region',
            geoLocation: { latitude: 52.6, longitude: 13.5 },
          },
          certificates: [{ name: 'Familienfreundlich' }],
          accessibilityInformation: {
            description: 'Stufenlos',
            types: 'wheelchair',
            urls: [{ url: 'https://example.invalid/accessibility', description: 'Details' }],
          },
        }),
      })
    );
  });

  it('deletes event and POI items after delete authorization', async () => {
    mockAuthorizedMutation();
    state.deleteSvaMainserverEvent.mockResolvedValue({ id: 'event-1', deleted: true });
    state.getSvaMainserverEventDetail
      .mockResolvedValueOnce({ data: { id: 'event-1' }, deviations: [] })
      .mockRejectedValueOnce(
        new SvaMainserverError({ code: 'not_found', message: 'Gone', statusCode: 404 })
      );
    state.deleteSvaMainserverPoi.mockResolvedValue({ id: 'poi-1', deleted: true });

    const eventResponse = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events/event-1', { method: 'DELETE' })
    );
    const poiResponse = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', { method: 'DELETE' })
    );

    expect(eventResponse?.status).toBe(200);
    expect(state.replaceReferences).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      targetType: 'events.event-record',
      targetId: 'event-1',
      references: [],
    });
    expect(poiResponse?.status).toBe(200);
    expect(state.deleteSvaMainserverEvent).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: 'event-1', instanceId: 'de-musterhausen' })
    );
    expect(state.deleteSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({ poiId: 'poi-1', instanceId: 'de-musterhausen' })
    );
  });

  it.each(['still_visible', 'read_failed', 'reference_cleanup_failed'])(
    'keeps reconciliation pending after an incomplete event deletion: %s',
    async (failure) => {
      mockAuthorizedMutation();
      state.deleteSvaMainserverEvent.mockResolvedValue({ id: 'event-1' });
      state.getSvaMainserverEventDetail.mockResolvedValueOnce({
        data: { id: 'event-1' },
        deviations: [],
      });
      if (failure === 'read_failed')
        state.getSvaMainserverEventDetail.mockRejectedValueOnce(new Error('unavailable'));
      if (failure === 'reference_cleanup_failed') {
        state.getSvaMainserverEventDetail.mockRejectedValueOnce(
          new SvaMainserverError({ code: 'not_found', message: 'Gone', statusCode: 404 })
        );
        state.replaceReferences.mockRejectedValueOnce(new Error('unavailable'));
      }
      const response = await dispatchSvaMainserverEventsRequest(
        createRequest('https://studio.test/api/v1/mainserver/events/event-1', { method: 'DELETE' })
      );
      expect(response?.status).toBe(202);
      expect(await response?.json()).toMatchObject({
        meta: { reconciliationStatus: 'reconciliation_required' },
      });
      if (failure !== 'reference_cleanup_failed')
        expect(state.replaceReferences).not.toHaveBeenCalled();
      expect(state.finalizeMainserverMutationJournal).toHaveBeenCalledWith(
        expect.objectContaining({
          providerOutcome: 'succeeded',
          reconciliationStatus: 'reconciliation_required',
        })
      );
    }
  );

  it.each([
    ['events', dispatchSvaMainserverEventsRequest],
    ['poi', dispatchSvaMainserverPoiRequest],
  ] as const)(
    'marks local authorization rejections for %s as not applied',
    async (path, dispatch) => {
      state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
      state.authorizeContentPrimitiveForUser.mockResolvedValue({
        ok: false,
        status: 403,
        error: 'forbidden',
        message: 'Forbidden',
      });
      const response = await dispatch(
        createRequest(`https://studio.test/api/v1/mainserver/${path}`, {
          method: 'POST',
          body: JSON.stringify({ title: 'Rejected', name: 'Rejected' }),
        })
      );
      expect(response?.status).toBe(403);
      expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBe('not_applied');
      expect(state.createSvaMainserverEvent).not.toHaveBeenCalled();
      expect(state.createSvaMainserverPoi).not.toHaveBeenCalled();
    }
  );

  it('rejects mutation requests when CSRF validation fails', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(new Response('CSRF', { status: 403 }));

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events', {
        method: 'POST',
        body: JSON.stringify({ title: 'Stadtfest' }),
      })
    );

    expect(response?.status).toBe(403);
    expect(response?.headers.get('X-SVA-Mutation-Outcome')).toBe('not_applied');
    await expect(response?.json()).resolves.toMatchObject({ error: 'csrf_validation_failed' });
    expect(state.authorizeContentPrimitiveForUser).not.toHaveBeenCalled();
  });

  it('returns local authorization errors before calling GraphQL', async () => {
    state.withAuthenticatedUser.mockImplementation((_request, handler) => handler(ctx));
    state.validateCsrf.mockReturnValue(null);
    state.authorizeContentPrimitiveForUser.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'forbidden',
      message: 'Forbidden',
    });

    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Rathaus' }),
      })
    );

    expect(response?.status).toBe(403);
    await expect(response?.json()).resolves.toEqual({ error: 'forbidden', message: 'Forbidden' });
    expect(state.updateSvaMainserverPoi).not.toHaveBeenCalled();
  });

  it.each([
    ['non-object event body', 'events', { method: 'POST', body: JSON.stringify(null) }],
    [
      'missing event title',
      'events',
      { method: 'POST', body: JSON.stringify({ description: 'ohne Titel' }) },
    ],
    ['non-object poi body', 'poi', { method: 'POST', body: JSON.stringify(null) }],
    [
      'missing POI name',
      'poi',
      { method: 'POST', body: JSON.stringify({ description: 'ohne Name' }) },
    ],
    [
      'non-list POI URLs',
      'poi',
      { method: 'POST', body: JSON.stringify({ name: 'Rathaus', webUrls: 'https://bad' }) },
    ],
    [
      'non-HTTPS event URL',
      'events',
      {
        method: 'POST',
        body: JSON.stringify({ title: 'Stadtfest', urls: [{ url: 'http://example.invalid' }] }),
      },
    ],
    [
      'invalid event address item',
      'events',
      { method: 'POST', body: JSON.stringify({ title: 'Stadtfest', addresses: ['Marktplatz'] }) },
    ],
    [
      'invalid event geo coordinates',
      'events',
      {
        method: 'POST',
        body: JSON.stringify({
          title: 'Stadtfest',
          addresses: [{ geoLocation: { latitude: 91, longitude: 13 } }],
        }),
      },
    ],
    [
      'invalid event contact',
      'events',
      { method: 'POST', body: JSON.stringify({ title: 'Stadtfest', contact: 'Team' }) },
    ],
    [
      'invalid event time',
      'events',
      {
        method: 'POST',
        body: JSON.stringify({ title: 'Stadtfest', dates: [{ timeStart: '19 Uhr' }] }),
      },
    ],
    [
      'invalid event tags',
      'events',
      { method: 'POST', body: JSON.stringify({ title: 'Stadtfest', tags: 'sommer' }) },
    ],
    [
      'invalid category item',
      'poi',
      { method: 'POST', body: JSON.stringify({ name: 'Rathaus', categories: ['Verwaltung'] }) },
    ],
    [
      'invalid category name',
      'poi',
      { method: 'POST', body: JSON.stringify({ name: 'Rathaus', categories: [{ name: '' }] }) },
    ],
  ])('rejects invalid request payloads: %s', async (_label, path, init) => {
    mockAuthorizedMutation();

    const dispatcher =
      path === 'events' ? dispatchSvaMainserverEventsRequest : dispatchSvaMainserverPoiRequest;
    const response = await dispatcher(
      createRequest(`https://studio.test/api/v1/mainserver/${path}`, init)
    );

    expect(response?.status).toBe(400);
    await expect(response?.json()).resolves.toMatchObject({ error: 'invalid_request' });
    expect(state.createSvaMainserverEvent).not.toHaveBeenCalled();
    expect(state.createSvaMainserverPoi).not.toHaveBeenCalled();
  });

  it.each([
    [{ registrationRequired: true, maximumAttendees: 25 }],
    [{ registrationRequired: false, maximumAttendees: 0 }],
    [{ registrationRequired: false, maximumAttendees: null }],
  ])('forwards event participation values %j', async (participation) => {
    mockAuthorizedMutation();
    state.updateSvaMainserverEvent.mockResolvedValue({ id: 'event-1' });

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events/event-1', {
        method: 'PATCH',
        body: JSON.stringify({ title: 'Flohmarkt', ...participation }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverEvent).toHaveBeenCalledWith(
      expect.objectContaining({ event: { title: 'Flohmarkt', ...participation } })
    );
  });

  it('keeps recurrence values when the content list sends a read event back on a status change', async () => {
    mockAuthorizedMutation();
    state.updateSvaMainserverEvent.mockResolvedValue({ id: 'event-1' });

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events/event-1', {
        method: 'PATCH',
        body: JSON.stringify({
          title: 'Flohmarkt',
          recurring: true,
          recurringType: 1,
          recurringInterval: 2,
          recurringWeekdays: [1, 5],
          visible: false,
        }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: {
          title: 'Flohmarkt',
          recurring: 'true',
          recurringType: '1',
          recurringInterval: '2',
          recurringWeekdays: ['1', '5'],
        },
      })
    );
  });

  it('omits participation values that the client did not send', async () => {
    mockAuthorizedMutation();
    state.updateSvaMainserverEvent.mockResolvedValue({ id: 'event-1' });

    await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events/event-1', {
        method: 'PATCH',
        body: JSON.stringify({ title: 'Flohmarkt' }),
      })
    );

    const [[call]] = state.updateSvaMainserverEvent.mock.calls as [
      [{ event: Record<string, unknown> }],
    ];
    expect(call.event).not.toHaveProperty('registrationRequired');
    expect(call.event).not.toHaveProperty('maximumAttendees');
  });

  it.each([
    [{ registrationRequired: 'true' }],
    [{ maximumAttendees: -1 }],
    [{ maximumAttendees: 1.5 }],
    [{ maximumAttendees: '25' }],
    [{ maximumAttendees: 2_147_483_648 }],
  ])('rejects invalid event participation values %j before GraphQL', async (participation) => {
    mockAuthorizedMutation();

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events/event-1', {
        method: 'PATCH',
        body: JSON.stringify({ title: 'Flohmarkt', ...participation }),
      })
    );

    expect(response?.status).toBe(400);
    expect(state.updateSvaMainserverEvent).not.toHaveBeenCalled();
  });

  it('does not log create success when event payload validation fails', async () => {
    mockAuthorizedMutation();

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events', {
        method: 'POST',
        body: JSON.stringify({ description: 'ohne Titel' }),
      })
    );

    expect(response?.status).toBe(400);
    expect(state.loggerInfo).not.toHaveBeenCalledWith(
      'Mainserver content route succeeded',
      expect.objectContaining({ operation: 'mainserver_events_create' })
    );
  });

  it('does not log update success when poi payload validation fails', async () => {
    mockAuthorizedMutation();

    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi/poi-1', {
        method: 'PATCH',
        body: JSON.stringify({ description: 'ohne Name' }),
      })
    );

    expect(response?.status).toBe(400);
    expect(state.loggerInfo).not.toHaveBeenCalledWith(
      'Mainserver content route succeeded',
      expect.objectContaining({ operation: 'mainserver_poi_update' })
    );
  });

  it('does not let logger failures turn successful creates into route errors', async () => {
    mockAuthorizedMutation();
    state.createSvaMainserverEvent.mockResolvedValue({ id: 'event-1' });
    state.loggerInfo.mockImplementation(() => {
      throw new Error('logger transport failed');
    });

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Stadtfest',
        }),
      })
    );

    expect(response?.status).toBe(201);
    await expect(response?.json()).resolves.toEqual({
      data: {
        id: 'event-1',
      },
    });
  });

  it('returns method-not-allowed for unsupported route methods', async () => {
    mockAuthorizedMutation();

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events', { method: 'PUT' })
    );

    expect(response?.status).toBe(405);
    await expect(response?.json()).resolves.toEqual({
      error: 'method_not_allowed',
      message: 'Methode wird für diesen Mainserver-Inhalt nicht unterstützt.',
    });
  });

  it('maps upstream and unexpected errors without leaking internal details', async () => {
    mockAuthorizedMutation();
    state.listSvaMainserverEvents.mockRejectedValueOnce(
      new SvaMainserverError({ code: 'forbidden', message: 'Kein Zugriff', statusCode: 403 })
    );
    state.listSvaMainserverEvents.mockRejectedValueOnce(new Error('database password leaked'));

    const forbiddenResponse = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events')
    );
    const internalResponse = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events')
    );

    expect(forbiddenResponse?.status).toBe(403);
    await expect(forbiddenResponse?.json()).resolves.toEqual({
      error: 'forbidden',
      message: 'Kein Zugriff',
    });
    expect(internalResponse?.status).toBe(500);
    await expect(internalResponse?.json()).resolves.toEqual({
      error: 'internal_error',
      message: 'Mainserver-Anfrage ist fehlgeschlagen.',
    });
    expect(state.loggerWarn).toHaveBeenNthCalledWith(
      1,
      'Mainserver content route failed',
      expect.objectContaining({
        operation: 'mainserver_content_request',
        request_id: 'req-1',
        trace_id: 'trace-1',
        actor_id: 'subject-1',
        instance_id: 'de-musterhausen',
        content_type: 'events.event-record',
        method: 'GET',
        error_code: 'forbidden',
      })
    );
    expect(state.loggerError).toHaveBeenCalledWith(
      'Mainserver content route failed',
      expect.objectContaining({
        operation: 'mainserver_content_request',
        request_id: 'req-1',
        trace_id: 'trace-1',
        actor_id: 'subject-1',
        instance_id: 'de-musterhausen',
        content_type: 'events.event-record',
        method: 'GET',
        error_code: 'internal_error',
      })
    );
  });

  it('keeps nested event category children when parsing mutations', async () => {
    mockAuthorizedMutation();
    state.updateSvaMainserverEvent.mockResolvedValue({ id: 'event-1' });

    const response = await dispatchSvaMainserverEventsRequest(
      createRequest('https://studio.test/api/v1/mainserver/events/event-1', {
        method: 'PATCH',
        body: JSON.stringify({
          title: 'Stadtfest',
          categories: [
            {
              name: ' Kultur ',
              payload: { color: 'green' },
              children: [{ name: ' Bühne ' }],
            },
          ],
        }),
      })
    );

    expect(response?.status).toBe(200);
    expect(state.updateSvaMainserverEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: expect.objectContaining({
          categories: [
            { name: 'Kultur', payload: { color: 'green' }, children: [{ name: 'Bühne' }] },
          ],
        }),
      })
    );
  });

  it('keeps nested POI category children when parsing mutations', async () => {
    mockAuthorizedMutation();
    state.createSvaMainserverPoi.mockResolvedValue({ id: 'poi-1' });

    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Rathaus',
          categories: [{ name: 'Verwaltung', children: [{ name: 'Service' }] }],
        }),
      })
    );

    expect(response?.status).toBe(201);
    expect(state.createSvaMainserverPoi).toHaveBeenCalledWith(
      expect.objectContaining({
        poi: expect.objectContaining({
          categories: [{ name: 'Verwaltung', children: [{ name: 'Service' }] }],
        }),
      })
    );
  });

  it('rejects invalid nested category children before GraphQL', async () => {
    mockAuthorizedMutation();

    const response = await dispatchSvaMainserverPoiRequest(
      createRequest('https://studio.test/api/v1/mainserver/poi', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Rathaus',
          categories: [{ name: 'Verwaltung', children: 'Service' }],
        }),
      })
    );

    expect(response?.status).toBe(400);
    await expect(response?.json()).resolves.toMatchObject({ error: 'invalid_request' });
    expect(state.createSvaMainserverPoi).not.toHaveBeenCalled();
  });
});
