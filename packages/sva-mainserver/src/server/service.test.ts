// fallow-ignore-file code-duplication
import { buildClientSchema, parse, validate, type IntrospectionQuery } from 'graphql';
import { afterEach, describe, expect, it, vi } from 'vitest';
import mainserverSchemaSnapshot from '../generated/schema.snapshot.json';
import { jobFixture } from './jobs-test-fixture.js';

const state = vi.hoisted(() => ({
  loadSvaMainserverInstanceConfig: vi.fn(),
  readEffectiveSvaMainserverCredentialsWithStatus: vi.fn(),
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@opentelemetry/api', () => ({
  SpanStatusCode: {
    OK: 1,
    ERROR: 2,
  },
  metrics: {
    getMeter: () => ({
      createHistogram: () => ({ record: vi.fn() }),
      createCounter: () => ({ add: vi.fn() }),
      createObservableGauge: () => ({ addCallback: vi.fn() }),
    }),
  },
  trace: {
    getTracer: () => ({
      startActiveSpan: async (
        _name: string,
        callback: (span: {
          setAttributes: (attrs: Record<string, unknown>) => void;
          setStatus: (status: Record<string, unknown>) => void;
          recordException: (error: unknown) => void;
          end: () => void;
        }) => Promise<unknown>
      ) =>
        callback({
          setAttributes: () => undefined,
          setStatus: () => undefined,
          recordException: () => undefined,
          end: () => undefined,
        }),
    }),
  },
}));

vi.mock('@sva/auth-runtime/server', () => ({
  readEffectiveSvaMainserverCredentialsWithStatus:
    state.readEffectiveSvaMainserverCredentialsWithStatus,
}));

vi.mock('./config-store.js', () => ({
  loadSvaMainserverInstanceConfig: state.loadSvaMainserverInstanceConfig,
}));

vi.mock('@sva/server-runtime', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sva/server-runtime')>();

  return {
    ...actual,
    createSdkLogger: () => state.logger,
    getWorkspaceContext: () => ({
      requestId: 'req-mainserver',
      traceId: 'trace-mainserver',
      workspaceId: 'de-musterhausen',
    }),
    initializeOtelSdk: async () => ({ status: 'ready' as const }),
  };
});

import {
  getSvaMainserverConstructionSite,
  prepareSvaMainserverConstructionSite,
  getSvaMainserverJob,
  prepareSvaMainserverJob,
  writeSvaMainserverJob,
  recoverSvaMainserverJob,
  deleteSvaMainserverJob,
  verifySvaMainserverJobDeleted,
  writeSvaMainserverConstructionSite,
  recoverSvaMainserverConstructionSite,
  changeSvaMainserverEventVisibility,
  changeSvaMainserverGenericItemVisibility,
  changeSvaMainserverNewsVisibility,
  createOrUpdateSvaMainserverStaticContent,
  createSvaMainserverEvent,
  createSvaMainserverGenericItem,
  createSvaMainserverNews,
  createSvaMainserverPoi,
  createSvaMainserverSurvey,
  createSvaMainserverService,
  createSvaMainserverWastePickupTimes,
  deleteSvaMainserverEvent,
  deleteSvaMainserverGenericItem,
  deleteSvaMainserverNews,
  deleteSvaMainserverPoi,
  deleteSvaMainserverSurvey,
  deleteSvaMainserverWastePickupTimes,
  getSvaMainserverConnectionStatus,
  getSvaMainserverEvent,
  getSvaMainserverEventDetail,
  getSvaMainserverGenericItem,
  getSvaMainserverMutationRootTypename,
  getSvaMainserverNews,
  getSvaMainserverPoi,
  getSvaMainserverPoiDetail,
  getSvaMainserverQueryRootTypename,
  getSvaMainserverSurvey,
  getSvaMainserverSurveyResults,
  listSvaMainserverCategories,
  listSvaMainserverEvents,
  listSvaMainserverGenericItems,
  listSvaMainserverNews,
  listSvaMainserverPoi,
  listSvaMainserverProjection,
  listSvaMainserverSurveys,
  listSvaMainserverWasteSyncSnapshot,
  releaseSvaMainserverSurveyFreeTextResponse,
  resetSvaMainserverServiceState,
  updateSvaMainserverEvent,
  updateSvaMainserverGenericItem,
  updateSvaMainserverNews,
  updateSvaMainserverPoi,
  updateSvaMainserverSurvey,
} from './service';
import { SvaMainserverError } from './errors';
import { withUpdatedPayload } from './service-internals/shared.js';
import { constructionSiteWriteFields } from '../generated/construction-sites.js';
import type { RawRecord, WriteShape } from './vouchers-snapshot.js';

const baseConfig = {
  instanceId: 'de-musterhausen',
  providerKey: 'sva_mainserver' as const,
  graphqlBaseUrl: 'https://mainserver.example.invalid/graphql',
  oauthTokenUrl: 'https://mainserver.example.invalid/oauth/token',
  enabled: true,
};

const createJsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const createDeferred = <TValue>() => {
  let resolve: ((value: TValue) => void) | undefined;
  let reject: ((reason?: unknown) => void) | undefined;
  const promise = new Promise<TValue>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {
    promise,
    resolve: (value: TValue) => resolve?.(value),
    reject: (reason?: unknown) => reject?.(reason),
  };
};

describe('createSvaMainserverService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    state.loadSvaMainserverInstanceConfig.mockReset();
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockReset();
    state.logger.debug.mockReset();
    state.logger.info.mockReset();
    state.logger.warn.mockReset();
    state.logger.error.mockReset();
    resetSvaMainserverServiceState();
  });

  it('caches credentials for sixty seconds by default', async () => {
    let nowMs = 0;
    const readCredentials = vi.fn().mockResolvedValue({
      apiKey: 'key-1',
      apiSecret: 'secret-1',
    });

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockImplementation(async () => createJsonResponse(200, { data: { __typename: 'Query' } }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials,
      fetchImpl,
      now: () => nowMs,
    });

    await service.getQueryRootTypename({
      instanceId: baseConfig.instanceId,
      keycloakSubject: 'subject-1',
    });
    nowMs += 30_000;
    await service.getQueryRootTypename({
      instanceId: baseConfig.instanceId,
      keycloakSubject: 'subject-1',
    });

    expect(readCredentials).toHaveBeenCalledTimes(1);
  });

  it('caches access tokens until the skew window is reached', async () => {
    let nowMs = 0;
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockImplementation(async () => createJsonResponse(200, { data: { __typename: 'Query' } }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
      now: () => nowMs,
    });

    await service.getQueryRootTypename({
      instanceId: baseConfig.instanceId,
      keycloakSubject: 'subject-1',
    });
    nowMs += 10_000;
    await service.getQueryRootTypename({
      instanceId: baseConfig.instanceId,
      keycloakSubject: 'subject-1',
    });

    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('renews access tokens once the skew window is reached', async () => {
    let nowMs = 0;
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Query' } }))
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-2', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Query' } }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
      now: () => nowMs,
    });

    await service.getQueryRootTypename({
      instanceId: baseConfig.instanceId,
      keycloakSubject: 'subject-1',
    });
    nowMs += 70_000;
    await service.getQueryRootTypename({
      instanceId: baseConfig.instanceId,
      keycloakSubject: 'subject-1',
    });

    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it('evicts least recently used credential cache entries when the max size is exceeded', async () => {
    let nowMs = 0;
    const readCredentials = vi
      .fn()
      .mockResolvedValueOnce({ apiKey: 'key-1', apiSecret: 'secret-1' })
      .mockResolvedValueOnce({ apiKey: 'key-2', apiSecret: 'secret-2' })
      .mockResolvedValueOnce({ apiKey: 'key-1b', apiSecret: 'secret-1b' });

    const service = createSvaMainserverService({
      loadInstanceConfig: async ({ instanceId }) => ({
        ...baseConfig,
        instanceId,
      }),
      readCredentials,
      fetchImpl: vi
        .fn()
        .mockResolvedValueOnce(
          createJsonResponse(200, { access_token: 'token-1', expires_in: 120 })
        )
        .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Query' } }))
        .mockResolvedValueOnce(
          createJsonResponse(200, { access_token: 'token-2', expires_in: 120 })
        )
        .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Query' } }))
        .mockResolvedValueOnce(
          createJsonResponse(200, { access_token: 'token-3', expires_in: 120 })
        )
        .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Query' } })),
      now: () => nowMs,
      credentialCacheMaxSize: 1,
      tokenCacheMaxSize: 1,
    });

    await service.getQueryRootTypename({ instanceId: 'de-one', keycloakSubject: 'subject-1' });
    nowMs += 1;
    await service.getQueryRootTypename({ instanceId: 'de-two', keycloakSubject: 'subject-2' });
    nowMs += 1;
    await service.getQueryRootTypename({ instanceId: 'de-one', keycloakSubject: 'subject-1' });

    expect(readCredentials).toHaveBeenCalledTimes(3);
  });

  it('executes query and mutation diagnostics with typed responses', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Query' } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Mutation' } }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'connected',
      queryRootTypename: 'Query',
      mutationRootTypename: 'Mutation',
    });
  });

  it('rejects categories responses that omit required category ids', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            categories: [
              {
                name: 'Allgemein',
                position: 1,
                tagList: 'amt',
              },
            ],
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listCategories({ instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' })
    ).rejects.toMatchObject({
      code: 'invalid_response',
      statusCode: 502,
    });
  });

  it('rejects categories responses that omit required category names', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            categories: [
              {
                id: 'cat-root',
                name: null,
                position: 1,
                tagList: 'amt',
              },
            ],
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listCategories({ instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' })
    ).rejects.toMatchObject({
      code: 'invalid_response',
      statusCode: 502,
    });
  });

  it('rejects categories responses with blank required ids and names', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            categories: [
              {
                id: '   ',
                name: 'Allgemein',
                position: 1,
              },
              {
                id: 'cat-child',
                name: '   ',
                position: 2,
              },
            ],
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listCategories({ instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' })
    ).rejects.toMatchObject({
      code: 'invalid_response',
      statusCode: 502,
    });
  });

  it.each([
    ['a non-object category', 'invalid-category'],
    ['a non-numeric position', { id: 'cat-1', name: 'Allgemein', position: 'first' }],
    ['missing data types', { id: 'cat-1', name: 'Allgemein', position: 1, tagList: '' }],
    [
      'a non-string data type',
      { id: 'cat-1', name: 'Allgemein', position: 1, dataTypes: ['news_item', 42] },
    ],
    ['a non-string tag list', { id: 'cat-1', name: 'Allgemein', tagList: ['amt'] }],
    ['a non-object parent', { id: 'cat-1', name: 'Allgemein', parent: 'cat-root' }],
    ['a parent with a non-string name', { id: 'cat-1', name: 'Allgemein', parent: { name: 42 } }],
  ])('rejects categories responses containing %s', async (_label, category) => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { categories: [category] } }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listCategories({ instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' })
    ).rejects.toMatchObject({
      code: 'invalid_response',
      statusCode: 502,
    });
  });

  it('rejects categories responses when the top-level categories field is missing', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: {} }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listCategories({ instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' })
    ).rejects.toMatchObject({
      code: 'invalid_response',
      statusCode: 502,
    });
  });

  it('treats null categories responses as an empty snapshot', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            categories: null,
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listCategories({ instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' })
    ).resolves.toEqual([]);
  });

  it('returns the fetched flat category snapshot with parent names', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            categories: [
              {
                id: 'cat-root',
                name: 'Allgemein',
                position: 1,
                tagList: 'amt, buerger',
                dataTypes: [],
                parent: null,
              },
              {
                id: 'cat-child',
                name: 'Unterkategorie',
                position: 2,
                tagList: 'vor-ort',
                dataTypes: ['event_record', 'news_item'],
                parent: {
                  name: 'Allgemein',
                },
              },
            ],
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listCategories({ instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' })
    ).resolves.toEqual([
      {
        id: 'cat-root',
        name: 'Allgemein',
        dataTypes: [],
        position: 1,
        tagList: 'amt, buerger',
      },
      {
        id: 'cat-child',
        name: 'Unterkategorie',
        dataTypes: ['event_record', 'news_item'],
        position: 2,
        tagList: 'vor-ort',
        parent: {
          name: 'Allgemein',
        },
      },
    ]);

    const categoriesRequest = JSON.parse(fetchImpl.mock.calls[1]?.[1]?.body as string) as {
      query?: string;
      operationName?: string;
      variables?: unknown;
    };
    expect(categoriesRequest.operationName).toBe('SvaMainserverCategoriesList');
    expect(categoriesRequest.variables).toBeUndefined();
    expect(categoriesRequest.query).toContain('parent {');
    expect(categoriesRequest.query).toContain('dataTypes');
    expect(categoriesRequest.query).not.toContain('children {');
  });

  it('does not retry category mutations after an ambiguous transport failure', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockRejectedValueOnce(new TypeError('response lost'))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            saveCategory: {
              category: {
                id: 'cat-1',
                name: 'Neu',
                active: true,
                children: [],
                dataTypes: [],
              },
              affectedDescendantIds: [],
              errors: [],
            },
          },
        })
      );
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.saveCategory({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        category: {
          name: 'Neu',
          active: true,
          parentId: null,
          position: null,
          iconName: null,
          email: null,
          dataTypes: [],
        },
      })
    ).rejects.toMatchObject({ code: 'network_error' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('rejects an update response for a different category id', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            saveCategory: {
              category: {
                id: 'cat-other',
                name: 'Neu',
                active: true,
                children: [],
                dataTypes: [],
              },
              affectedDescendantIds: [],
              errors: [],
            },
          },
        })
      );
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.saveCategory({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        category: {
          id: 'cat-1',
          name: 'Neu',
          active: true,
          parentId: null,
          position: null,
          iconName: null,
          email: null,
          dataTypes: [],
        },
      })
    ).rejects.toMatchObject({
      code: 'category_management_invalid_response',
      statusCode: 502,
    });
  });

  it('rejects a delete response for a different category id', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            deleteCategory: {
              deletedCategoryId: 'cat-other',
              usage: {
                children: 0,
                resourceAssignments: 0,
                externalServiceAssignments: 0,
                dataResourceSettings: 0,
                notificationConfigurations: 0,
              },
              errors: [],
            },
          },
        })
      );
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.deleteCategory({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        categoryId: 'cat-1',
      })
    ).rejects.toMatchObject({
      code: 'category_management_invalid_response',
      statusCode: 502,
    });
  });

  it('distinguishes missing Mainserver category-management access from local Studio permissions', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(403, { error: 'forbidden' }));
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listCategoryManagement({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).rejects.toMatchObject({
      code: 'category_management_access_denied',
      statusCode: 403,
    });
  });

  it.each([
    [
      { message: 'Access not permitted!', path: ['categories'] },
      'category_management_access_denied',
      403,
    ],
    [
      { extensions: { code: 'CATEGORY_MANAGEMENT_ACCESS_DENIED' } },
      'category_management_access_denied',
      403,
    ],
    [
      { message: 'Access not permitted!', path: ['categories', 0, 'contact'] },
      'graphql_error',
      502,
    ],
    [{ message: 'Resolver failed', path: ['categories'] }, 'graphql_error', 502],
  ])(
    'classifies a GraphQL error from the categories management read (%j)',
    async (error, code, statusCode) => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce(
          createJsonResponse(200, { access_token: 'token-1', expires_in: 120 })
        )
        .mockResolvedValueOnce(
          createJsonResponse(200, { errors: [error], data: { categories: null } })
        );
      const service = createSvaMainserverService({
        loadInstanceConfig: async () => baseConfig,
        readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
        fetchImpl,
      });

      await expect(
        service.listCategoryManagement({
          instanceId: baseConfig.instanceId,
          keycloakSubject: 'subject-1',
        })
      ).rejects.toMatchObject({ code, statusCode });
    }
  );

  it.each(['invalid value', 'a'.repeat(129)])(
    'rejects invalid data type identifier %s in management responses',
    async (dataType) => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce(
          createJsonResponse(200, { access_token: 'token-1', expires_in: 120 })
        )
        .mockResolvedValueOnce(
          createJsonResponse(200, {
            data: {
              categories: [
                {
                  id: 'cat-1',
                  name: 'Allgemein',
                  active: true,
                  position: null,
                  iconName: null,
                  dataTypes: [dataType],
                  createdAt: null,
                  updatedAt: null,
                  parent: null,
                  children: [],
                  contact: null,
                },
              ],
            },
          })
        );
      const service = createSvaMainserverService({
        loadInstanceConfig: async () => baseConfig,
        readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
        fetchImpl,
      });

      await expect(
        service.listCategoryManagement({
          instanceId: baseConfig.instanceId,
          keycloakSubject: 'subject-1',
        })
      ).rejects.toMatchObject({
        code: 'category_management_invalid_response',
        statusCode: 502,
      });
    }
  );

  it('preserves payload values and explicit clears while replacing client timestamps', () => {
    const now = Date.parse('2026-10-04T18:00:00.000Z');
    vi.spyOn(Date, 'now').mockReturnValue(now);
    const previous = { studioUpdatedAt: new Date(now + 10).toISOString(), retained: true };
    expect(
      withUpdatedPayload(
        { nested: { value: false }, studioUpdatedAt: 'client-value', studioUpdateId: 'client-id' },
        previous
      )
    ).toEqual({
      nested: { value: false },
      studioUpdatedAt: new Date(now + 11).toISOString(),
      studioUpdateId: expect.any(String),
    });
    expect(withUpdatedPayload(null, previous)).toEqual({
      studioUpdatedAt: new Date(now + 11).toISOString(),
      studioUpdateId: expect.any(String),
    });
    expect(withUpdatedPayload(undefined, undefined)).toEqual({
      studioUpdatedAt: new Date(now).toISOString(),
      studioUpdateId: expect.any(String),
    });
    expect(withUpdatedPayload({}, { studioUpdatedAt: 'invalid' })).toEqual({
      studioUpdatedAt: new Date(now).toISOString(),
      studioUpdateId: expect.any(String),
    });
  });

  it.each([
    { payload: ['array'] },
    { payload: 'unstructured string' },
    { payload: 42 },
    { payload: false },
  ])('rejects unsupported payload $payload instead of discarding its contents', ({ payload }) => {
    expect(() => withUpdatedPayload(payload, payload)).toThrow(SvaMainserverError);
  });

  it.each(
    (['generic', 'news', 'event', 'poi'] as const).flatMap((kind) =>
      (['object', 'json-object', 'array', 'scalar', 'invalid-string'] as const).map(
        (payloadFormat) => ({
          kind,
          payloadFormat,
        })
      )
    )
  )(
    'updates $kind with stale $payloadFormat detail payload without blocking legacy records',
    async ({ kind, payloadFormat }) => {
      const now = Date.parse('2026-10-04T18:00:00.000Z');
      vi.spyOn(Date, 'now').mockReturnValue(now);
      const id = `${kind}-1`;
      const detailField = {
        generic: 'genericItem',
        news: 'newsItem',
        event: 'eventRecord',
        poi: 'pointOfInterest',
      }[kind];
      const mutationField = {
        generic: 'createGenericItem',
        news: 'createNewsItem',
        event: 'createEventRecord',
        poi: 'createPointOfInterest',
      }[kind];
      const originalPayload = {
        source: 'import',
        nested: { preserve: ['a', 'b'] },
        studioUpdatedAt: new Date(now).toISOString(),
      };
      const storedPayload = {
        object: originalPayload,
        'json-object': JSON.stringify(originalPayload),
        array: ['legacy'],
        scalar: 42,
        'invalid-string': 'legacy-string',
      }[payloadFormat];
      const supportsWorkaround =
        kind === 'news' || ['object', 'json-object'].includes(payloadFormat);
      let stored: Record<string, unknown> = {
        id,
        title: 'Unchanged',
        name: 'Unchanged',
        lunches: [],
        genericType: 'COCKPIT_CARD',
        publishedAt: '2026-10-01T10:00:00.000Z',
        visible: true,
        payload: storedPayload,
        dataProvider: { id: '533', name: 'Provider' },
      };
      const staleDetail = { ...stored };
      const writes: Record<string, unknown>[] = [];
      const fetchImpl = vi.fn(async (url: unknown, init?: RequestInit) => {
        if (String(url).endsWith('/oauth/token'))
          return createJsonResponse(200, { access_token: 'token-1', expires_in: 120 });
        const body = JSON.parse(String(init?.body)) as {
          query?: string;
          operationName?: string;
          variables?: Record<string, unknown>;
        };
        if (!body.operationName)
          return createJsonResponse(200, { access_token: 'token-1', expires_in: 120 });
        if (body.operationName === 'SvaMainserverPoiVoucherGuard')
          return createJsonResponse(200, { data: { pointOfInterest: { vouchers: [] } } });
        if (/(Detail|UpdateSnapshot)$/.test(body.operationName))
          return createJsonResponse(200, { data: { [detailField]: staleDetail } });
        const variables = body.variables ?? {};
        writes.push(variables);
        // Reproduce the deployed server: forceCreate is ignored here and relations are
        // excluded from comparison. Only a changed payload gets past status=unchanged.
        if (
          variables.id &&
          variables.payload !== undefined &&
          JSON.stringify(variables.payload) !== JSON.stringify(stored.payload)
        ) {
          expect(body.query).toContain('$payload: JSON');
          expect(body.query).toContain('payload: $payload');
          stored = { ...stored, ...variables };
        }
        return createJsonResponse(200, { data: { [mutationField]: stored } });
      });
      const service = createSvaMainserverService({
        loadInstanceConfig: async () => baseConfig,
        readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
        fetchImpl,
      });
      const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };
      const update = (url: string) => {
        switch (kind) {
          case 'generic':
            return service.updateGenericItem({
              ...connection,
              genericItemId: id,
              genericItem: { title: 'Unchanged', genericType: 'COCKPIT_CARD', webUrls: [{ url }] },
            });
          case 'news':
            return service.updateNews({
              ...connection,
              newsId: id,
              news: {
                title: 'Unchanged',
                publishedAt: '2026-10-01T10:00:00.000Z',
                sourceUrl: { url },
              },
            });
          case 'event':
            return service.updateEvent({
              ...connection,
              eventId: id,
              event: { title: 'Unchanged', urls: [{ url }] },
            });
          case 'poi':
            return service.updatePoi({
              ...connection,
              poiId: id,
              poi: { name: 'Unchanged', mediaContents: [{ sourceUrl: { url } }] },
            });
        }
      };
      await expect(update('https://example.test/first')).resolves.toMatchObject({ id });
      await expect(update('https://example.test/second')).resolves.toMatchObject({ id });
      expect(writes).toHaveLength(2);
      writes.forEach((variables) => {
        expect(variables).toMatchObject({
          id,
          forceCreate: true,
        });
        expect(variables).not.toHaveProperty('dataProviderId');
        if (supportsWorkaround) {
          expect(variables.payload).toMatchObject({
            ...(['object', 'json-object'].includes(payloadFormat) ? originalPayload : {}),
            studioUpdatedAt: new Date(
              now + (['object', 'json-object'].includes(payloadFormat) ? 1 : 0)
            ).toISOString(),
            studioUpdateId: expect.stringMatching(/^[0-9a-f-]{36}$/),
          });
        } else {
          expect(variables).not.toHaveProperty('payload');
        }
      });
      if (supportsWorkaround) {
        expect((writes[0].payload as Record<string, unknown>).studioUpdateId).not.toBe(
          (writes[1].payload as Record<string, unknown>).studioUpdateId
        );
        expect(JSON.stringify(stored)).toContain('https://example.test/second');
      } else {
        expect(stored.payload).toEqual(storedPayload);
      }
      expect(originalPayload.studioUpdatedAt).toBe(new Date(now).toISOString());
    }
  );

  describe('news push via createNewsItem', () => {
    const publishedAt = '2025-04-14T09:30:00Z';
    const sentAt = '2025-04-14T09:31:00Z';
    const news = {
      publishedAt,
      categories: [{ name: 'Test' }],
      dataProvider: { id: 'dp-1' },
      payload: { wasteLocationKeys: [{ street: 'A', zip: '12345', city: 'B' }] },
    };
    const item = {
      ...news,
      id: 'news-1',
      title: 'Aktuell',
      visible: true,
      payload: { ...news.payload, extra: 'unverändert' },
      contentBlocks: [
        {
          id: 'block',
          body: 'Neuer Text',
          mediaContents: [
            {
              id: 'image',
              contentType: 'image',
              sourceUrl: { id: 'url', url: 'https://example.org/a.jpg' },
            },
          ],
        },
      ],
    };
    const dispatch = (changes: Record<string, unknown>) => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
        .mockResolvedValueOnce(
          createJsonResponse(200, { data: { newsItem: { ...item, ...changes } } })
        )
        .mockResolvedValueOnce(
          createJsonResponse(200, {
            data: { createNewsItem: { ...item, pushNotificationsSentAt: sentAt } },
          })
        );
      const service = createSvaMainserverService({
        loadInstanceConfig: async () => baseConfig,
        readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
        fetchImpl,
      });
      const result = service.sendNewsPush({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        newsId: item.id,
        news,
      });
      return { fetchImpl, result };
    };
    it('sends the latest content and approved audience on the existing ID', async () => {
      const { fetchImpl, result } = dispatch({});
      await expect(result).resolves.toBe(sentAt);
      const body = JSON.parse(fetchImpl.mock.calls[2]![1].body);
      expect(body.operationName).toBe('SvaMainserverCreateNews');
      expect(body.variables).toMatchObject({
        id: item.id,
        pushNotification: true,
        forceCreate: true,
        publishedAt,
        title: item.title,
        categories: news.categories,
        payload: item.payload,
      });
      expect(body.variables.contentBlocks).toEqual([
        {
          body: 'Neuer Text',
          mediaContents: [{ contentType: 'image', sourceUrl: { url: 'https://example.org/a.jpg' } }],
        },
      ]);
    });
    it.each([
      { visible: false },
      { publishedAt: sentAt },
      { payload: {} },
      { dataProvider: { id: 'dp-2' } },
      { contentBlocks: [null] },
      { payload: { ...item.payload, imageUrl: 42 } },
      { announcements: [{ id: 'a' }] },
    ])('rejects unsafe replay %o', async (changes) => {
      const { fetchImpl, result } = dispatch(changes);
      await expect(result).rejects.toThrow();
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    });
    it('does not enqueue again after concurrent dispatch', async () => {
      const { fetchImpl, result } = dispatch({ pushNotificationsSentAt: sentAt });
      await expect(result).resolves.toBe(sentAt);
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    });
  });

  it('lists, creates, updates and deletes news with typed GraphQL variables', async () => {
    const item = {
      id: 'news-1',
      title: 'News',
      author: 'Editor',
      payload: { teaser: 'Kurztext', body: '<p>Body</p>', category: 'Allgemein' },
      publishedAt: '2026-04-14T09:30:00.000Z',
      createdAt: '2026-04-14T09:00:00.000Z',
      updatedAt: '2026-04-14T09:30:00.000Z',
      visible: true,
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { newsItems: [item] } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createNewsItem: item } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { newsItem: item } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createNewsItem: item } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: { destroyRecord: { id: 1, status: 'ok', statusCode: 200 } },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });
    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };
    const news = {
      title: item.title,
      publishedAt: item.publishedAt,
      categoryName: 'Allgemein',
      contentBlocks: [{ intro: 'Kurztext', body: '<p>Body</p>' }],
      pushNotification: true,
    };

    await expect(service.listNews({ ...connection, page: 1, pageSize: 25 })).resolves.toEqual({
      data: [
        expect.objectContaining({ id: 'news-1', status: 'published', contentType: 'news.article' }),
      ],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    await expect(service.createNews({ ...connection, news })).resolves.toEqual(
      expect.objectContaining({ id: 'news-1' })
    );
    await expect(service.updateNews({ ...connection, newsId: 'news-1', news })).resolves.toEqual(
      expect.objectContaining({ id: 'news-1' })
    );
    await expect(service.deleteNews({ ...connection, newsId: 'news-1' })).resolves.toEqual({
      id: 'news-1',
    });

    const requestBodies = fetchImpl.mock.calls.slice(1).map(
      ([, init]) =>
        JSON.parse(init?.body as string) as {
          operationName: string;
          variables?: Record<string, unknown>;
        }
    );
    expect(requestBodies[0]).toMatchObject({
      operationName: 'SvaMainserverNewsList',
      variables: { limit: 26, skip: 0, order: 'publishedAt_DESC' },
    });
    expect(requestBodies[1]?.variables).not.toHaveProperty('forceCreate');
    expect(requestBodies[1]?.variables).not.toHaveProperty('payload');
    expect(requestBodies[3]).toMatchObject({
      operationName: 'SvaMainserverCreateNews',
      variables: {
        id: 'news-1',
        forceCreate: true,
        title: 'News',
        publishedAt: '2026-04-14T09:30:00.000Z',
        categoryName: 'Allgemein',
        contentBlocks: [{ intro: 'Kurztext', body: '<p>Body</p>' }],
        pushNotification: true,
      },
    });
    expect(requestBodies[4]).toMatchObject({
      operationName: 'SvaMainserverDestroyNews',
      variables: { id: 'news-1', recordType: 'NewsItem' },
    });
  });

  it('exposes the resolved credential source on list responses', async () => {
    const item = {
      id: 'news-1',
      title: 'News',
      payload: { teaser: 'Kurztext', body: '<p>Body</p>' },
      publishedAt: '2026-04-14T09:30:00.000Z',
      createdAt: '2026-04-14T09:00:00.000Z',
      updatedAt: '2026-04-14T09:30:00.000Z',
      visible: true,
    };
    const readCredentials = vi.fn().mockResolvedValue({
      apiKey: 'key-1',
      apiSecret: 'secret-1',
      credentialSource: 'user' as const,
    });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { newsItems: [item] } }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials,
      fetchImpl,
    });

    await expect(
      service.listNews({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        activeOrganizationId: 'org-1',
        page: 1,
        pageSize: 25,
      })
    ).resolves.toMatchObject({
      credentialSource: 'user',
      data: [expect.objectContaining({ id: 'news-1' })],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    expect(readCredentials).toHaveBeenCalledTimes(1);
  });

  it('preserves Job organization identity and nested edits through the public service lifecycle', async () => {
    let stored: RawRecord | null = jobFixture();
    const original = structuredClone(stored);
    state.loadSvaMainserverInstanceConfig.mockResolvedValue(baseConfig);
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'organization',
      credentials: { apiKey: 'key-1', apiSecret: 'secret-1' },
    });
    const operations: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.body instanceof URLSearchParams)
          return createJsonResponse(200, { access_token: 'token-1', expires_in: 120 });
        const { operationName, variables } = JSON.parse(String(init?.body)) as {
          operationName: string;
          variables: RawRecord;
        };
        operations.push(operationName);
        switch (operationName) {
          case 'SvaMainserverJobDetail':
            return createJsonResponse(200, { data: { genericItem: stored } });
          case 'SvaMainserverJobCollision':
            return createJsonResponse(200, {
              data: {
                categories: [
                  { id: '1', name: 'Vollzeit', active: true, tagList: 'generic_item_job' },
                ],
                genericItems: [],
              },
            });
          case 'SvaMainserverJobDeletionVerification':
            return createJsonResponse(200, {
              data: {
                categories: [
                  { id: '1', name: 'Vollzeit', active: true, tagList: 'generic_item_job' },
                ],
                genericItem: stored,
              },
            });
          case 'SvaMainserverJobCategoriesGuard':
            return createJsonResponse(200, {
              data: {
                categories: [
                  { id: '1', name: 'Vollzeit', active: true, tagList: 'generic_item_job' },
                ],
              },
            });
          case 'SvaMainserverJobWrite':
            stored = { ...stored, ...variables };
            stored.mediaContents = (stored.mediaContents as RawRecord[]).map((media) => ({
              height: null,
              width: null,
              ...media,
            }));
            return createJsonResponse(200, { data: { createGenericItem: { id: '42' } } });
          case 'SvaMainserverDestroyRecord':
            stored = null;
            return createJsonResponse(200, {
              data: { destroyRecord: { id: '42', statusCode: 200 } },
            });
          default:
            throw new Error(`Unexpected Job operation: ${operationName}`);
        }
      })
    );
    const connection = {
      instanceId: baseConfig.instanceId,
      keycloakSubject: 'subject-1',
      activeOrganizationId: 'org-1',
      actingPrincipalType: 'organization' as const,
    };
    const current = await getSvaMainserverJob({ ...connection, jobId: '42' });
    const prepared = prepareSvaMainserverJob(
      {
        ...current.data.input,
        title: 'Neue Stelle',
        contacts: current.data.input.contacts.map((contact) => ({
          ...contact,
          email: 'updated@example.org',
        })),
        mediaContents: current.data.input.mediaContents.map((media) => ({
          ...media,
          sourceUrl: { ...media.sourceUrl, url: 'https://example.org/updated.pdf' },
        })),
      },
      'public-job-operation',
      current.item
    );
    const saved = await writeSvaMainserverJob({ ...connection, prepared });
    expect(saved).toMatchObject({
      id: '42',
      title: 'Neue Stelle',
      input: {
        contacts: [expect.objectContaining({ email: 'updated@example.org' })],
        mediaContents: [
          expect.objectContaining({
            sourceUrl: expect.objectContaining({ url: 'https://example.org/updated.pdf' }),
          }),
        ],
      },
    });
    expect(stored).toMatchObject({
      companies: original.companies,
      dates: original.dates,
      payload: original.payload,
    });
    expect((stored!.mediaContents as RawRecord[])[0]?.payload).toMatchObject({ opaque: true });
    expect(await recoverSvaMainserverJob({ ...connection, prepared })).toEqual(saved);
    expect(operations.filter((operation) => operation === 'SvaMainserverJobWrite')).toHaveLength(1);
    await expect(
      deleteSvaMainserverJob({ ...connection, jobId: '42', fingerprint: saved.contentFingerprint })
    ).resolves.toBe('42');
    await expect(
      verifySvaMainserverJobDeleted({ ...connection, jobId: '42' })
    ).resolves.toBeUndefined();
    expect(
      operations.filter((operation) => operation === 'SvaMainserverDestroyRecord')
    ).toHaveLength(1);
    expect(state.readEffectiveSvaMainserverCredentialsWithStatus.mock.calls[0]?.[0]).toMatchObject(
      connection
    );
  });

  it('keeps construction organization credentials and opaque media metadata through update and recovery', async () => {
    const blank = (shape: WriteShape) =>
      Object.fromEntries(
        Object.entries(shape).map(([key, value]) => [key, typeof value === 'object' ? [] : null])
      );
    const mediaId = '40000000-0000-4000-8000-000000000001';
    let stored: RawRecord = {
      ...blank(constructionSiteWriteFields),
      id: '42',
      title: 'Brücke',
      genericType: 'ConstructionSite',
      visible: false,
      updatedAt: '2026-11-01T12:00:00Z',
      dataProvider: { id: 'provider-1' },
      ancestry: null,
      memberId: null,
      pointOfInterest: null,
      quota: null,
      discountType: null,
      genericItems: [],
      genericItemMessages: [],
      pushNotifications: [],
      payload: { opaque: 'preserve', restrictions: [{ description: 'Alt', opaque: 'preserve' }] },
      dates: [
        {
          ...blank(constructionSiteWriteFields.dates),
          dateStart: '2026-11-01',
          dateEnd: '2026-11-10',
        },
      ],
      mediaContents: [
        {
          ...blank(constructionSiteWriteFields.mediaContents),
          contentType: 'image',
          captionText: 'Alt',
          copyright: 'Redaktion',
          sourceUrl: { url: 'https://cdn.test/image.png', description: 'Bild' },
          payload: { studioMediaAssetId: mediaId, opaque: 'preserve' },
        },
      ],
    };
    state.loadSvaMainserverInstanceConfig.mockResolvedValue(baseConfig);
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'organization',
      credentials: { apiKey: 'key-1', apiSecret: 'secret-1' },
    });
    let writes = 0;
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.body instanceof URLSearchParams)
        return createJsonResponse(200, { access_token: 'token-1', expires_in: 120 });
      const body = JSON.parse(init?.body as string) as {
        operationName: string;
        variables: RawRecord;
      };
      if (body.operationName === 'SvaMainserverConstructionSiteWrite') {
        writes++;
        stored = { ...stored, ...body.variables };
        return createJsonResponse(200, { data: { createGenericItem: { id: stored.id } } });
      }
      if (body.operationName !== 'SvaMainserverConstructionSiteDetail')
        throw new Error('unexpected_construction_operation');
      return createJsonResponse(200, { data: { genericItem: stored } });
    });
    vi.stubGlobal('fetch', fetchImpl);
    const connection = {
      instanceId: baseConfig.instanceId,
      keycloakSubject: 'subject-1',
      activeOrganizationId: 'org-1',
      actingPrincipalType: 'organization' as const,
    };
    const current = await getSvaMainserverConstructionSite({ ...connection, siteId: '42' });
    expect(current.data.writeBlockedReason).toBeUndefined();
    const prepared = prepareSvaMainserverConstructionSite(
      {
        ...current.data.input,
        title: 'Brücke neu',
        mediaContents: current.data.input.mediaContents.map((media) => ({
          ...media,
          captionText: 'Neu',
        })),
        restrictions: current.data.input.restrictions.map((restriction) => ({
          ...restriction,
          description: 'Neu',
        })),
      },
      'operation-organization',
      current.item
    );
    expect(prepared.previousMediaIds).toEqual([mediaId]);
    const saved = await writeSvaMainserverConstructionSite({ ...connection, prepared });
    expect(saved.input.mediaContents[0]?.captionText).toBe('Neu');
    expect(stored.payload).toMatchObject({
      opaque: 'preserve',
      restrictions: [{ description: 'Neu', opaque: 'preserve' }],
    });
    expect(stored.mediaContents).toEqual([
      expect.objectContaining({
        payload: { studioMediaAssetId: mediaId, opaque: 'preserve' },
      }),
    ]);
    await expect(
      recoverSvaMainserverConstructionSite({ ...connection, prepared })
    ).resolves.toMatchObject({ id: '42', title: 'Brücke neu' });
    expect(writes).toBe(1);
    expect(state.readEffectiveSvaMainserverCredentialsWithStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        activeOrganizationId: 'org-1',
        actingPrincipalType: 'organization',
      })
    );
  });

  it('routes default news helpers through the default service', async () => {
    const item = {
      id: 'news-1',
      title: 'News',
      payload: { teaser: 'Kurztext', body: '<p>Body</p>' },
      publishedAt: '2026-04-14T09:30:00.000Z',
    };
    state.loadSvaMainserverInstanceConfig.mockResolvedValue(baseConfig);
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'key-1', apiSecret: 'secret-1' },
    });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { newsItems: [item] } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { newsItem: item } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createNewsItem: item } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { newsItem: item } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createNewsItem: item } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { destroyRecord: { id: 1, statusCode: 200 } } })
      );
    vi.stubGlobal('fetch', fetchImpl);
    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };
    const news = {
      title: item.title,
      publishedAt: item.publishedAt,
      payload: item.payload,
    };

    await expect(
      listSvaMainserverNews({ ...connection, page: 1, pageSize: 25 })
    ).resolves.toMatchObject({
      data: [expect.objectContaining({ id: 'news-1' })],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    await expect(getSvaMainserverNews({ ...connection, newsId: 'news-1' })).resolves.toMatchObject({
      id: 'news-1',
    });
    await expect(createSvaMainserverNews({ ...connection, news })).resolves.toMatchObject({
      id: 'news-1',
    });
    await expect(
      updateSvaMainserverNews({ ...connection, newsId: 'news-1', news })
    ).resolves.toMatchObject({
      id: 'news-1',
    });
    await expect(deleteSvaMainserverNews({ ...connection, newsId: 'news-1' })).resolves.toEqual({
      id: 'news-1',
    });
  });

  it('lists, reads, updates results and moderates surveys with typed GraphQL variables', async () => {
    const survey = {
      id: 'survey-1',
      title: { de: 'Stadtpark-Befragung' },
      shortDescription: { de: 'Kurze Umfrage' },
      description: { de: 'Bitte teilen Sie Ihre Meinung.' },
      status: 'ACTIVE',
      startAt: '2026-07-01T08:00:00.000Z',
      endAt: null,
      resultVisibility: 'AFTER_SURVEY_END',
      targetAreaIds: ['district-1'],
      showResultsInApp: true,
      isAnonymous: true,
      privacyNotice: { de: 'Teilnahme anonym.' },
      transparencyNotice: { de: 'Ergebnisse intern auswertbar.' },
      questionCount: 1,
      participationCount: 7,
      submissionCount: 9,
      questions: [
        {
          id: 'question-1',
          surveyId: 'survey-1',
          title: { de: 'Wie bewerten Sie den Park?' },
          description: { de: 'Mehrfachauswahl moeglich' },
          type: 'MULTIPLE_CHOICE_WITH_TEXT',
          required: true,
          position: 1,
          createdAt: '2026-07-01T08:00:00.000Z',
          updatedAt: '2026-07-01T08:00:00.000Z',
          options: [
            {
              id: 'option-1',
              questionId: 'question-1',
              title: { de: 'Sehr gut' },
              position: 1,
              enablesFreeText: false,
            },
            {
              id: 'option-2',
              questionId: 'question-1',
              title: { de: 'Verbesserungsbedarf' },
              position: 2,
              enablesFreeText: true,
            },
          ],
        },
      ],
      results: {
        surveyId: 'survey-1',
        participationCount: 7,
        submissionCount: 9,
        questions: [
          {
            questionId: 'question-1',
            type: 'MULTIPLE_CHOICE_WITH_TEXT',
            totalResponses: 9,
            optionResults: [
              {
                optionId: 'option-1',
                title: { de: 'Sehr gut' },
                votes: 4,
                percentage: 44.4,
                freeTextResponses: [],
              },
              {
                optionId: 'option-2',
                title: { de: 'Verbesserungsbedarf' },
                votes: 5,
                percentage: 55.6,
                freeTextResponses: [
                  {
                    id: 'free-text-1',
                    text: 'Mehr Schattenplaetze',
                    status: 'INTERNAL',
                    createdAt: '2026-07-01T09:00:00.000Z',
                  },
                ],
              },
            ],
            freeTextResponses: [
              {
                id: 'free-text-1',
                text: 'Mehr Schattenplaetze',
                status: 'INTERNAL',
                createdAt: '2026-07-01T09:00:00.000Z',
              },
            ],
          },
        ],
      },
      createdAt: '2026-07-01T08:00:00.000Z',
      updatedAt: '2026-07-01T08:30:00.000Z',
      publishedAt: '2026-07-01T08:00:00.000Z',
      archivedAt: null,
    };
    const releasedSurvey = {
      ...survey,
      results: {
        ...survey.results,
        questions: [
          {
            ...survey.results.questions[0],
            optionResults: [
              survey.results.questions[0].optionResults[0],
              {
                ...survey.results.questions[0].optionResults[1],
                freeTextResponses: [
                  {
                    id: 'free-text-1',
                    text: 'Mehr Schattenplaetze',
                    status: 'PUBLIC',
                    createdAt: '2026-07-01T09:00:00.000Z',
                  },
                ],
              },
            ],
            freeTextResponses: [
              {
                id: 'free-text-1',
                text: 'Mehr Schattenplaetze',
                status: 'PUBLIC',
                createdAt: '2026-07-01T09:00:00.000Z',
              },
            ],
          },
        ],
      },
    };

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { surveys: [survey] } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { surveys: [survey] } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { surveys: [survey] } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            createOrUpdateSurvey: {
              success: true,
              action: 'CREATED',
              survey,
              deletedSurveyId: null,
              errors: [],
            },
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            createOrUpdateSurvey: {
              success: true,
              action: 'UPDATED',
              survey,
              deletedSurveyId: null,
              errors: [],
            },
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            createOrUpdateSurvey: {
              success: true,
              action: 'UPDATED',
              survey: releasedSurvey,
              deletedSurveyId: null,
              errors: [],
            },
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            createOrUpdateSurvey: {
              success: true,
              action: 'DELETED',
              survey: null,
              deletedSurveyId: 'survey-1',
              errors: [],
            },
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });
    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };
    const surveyInput = {
      title: { de: 'Stadtpark-Befragung' },
      shortDescription: { de: 'Kurze Umfrage' },
      description: { de: 'Bitte teilen Sie Ihre Meinung.' },
      status: 'ACTIVE' as const,
      startAt: '2026-07-01T08:00:00.000Z',
      resultVisibility: 'AFTER_SURVEY_END' as const,
      targetAreaIds: ['district-1'],
      showResultsInApp: true,
      isAnonymous: true,
      privacyNotice: { de: 'Teilnahme anonym.' },
      transparencyNotice: { de: 'Ergebnisse intern auswertbar.' },
      questions: [
        {
          id: 'question-1',
          title: { de: 'Wie bewerten Sie den Park?' },
          description: { de: 'Mehrfachauswahl moeglich' },
          type: 'MULTIPLE_CHOICE_WITH_TEXT' as const,
          required: true,
          position: 1,
          options: [
            {
              id: 'option-1',
              title: { de: 'Sehr gut' },
              position: 1,
              enablesFreeText: false,
            },
            {
              id: 'option-2',
              title: { de: 'Verbesserungsbedarf' },
              position: 2,
              enablesFreeText: true,
            },
          ],
        },
      ],
    };

    await expect(service.listSurveys({ ...connection, page: 1, pageSize: 25 })).resolves.toEqual({
      data: [
        expect.objectContaining({
          id: 'survey-1',
          contentType: 'surveys.survey',
          status: 'ACTIVE',
        }),
      ],
      pagination: { page: 1, pageSize: 25, hasNextPage: false, total: 1 },
    });
    await expect(service.getSurvey({ ...connection, surveyId: 'survey-1' })).resolves.toMatchObject(
      {
        id: 'survey-1',
      }
    );
    await expect(
      service.getSurveyResults({ ...connection, surveyId: 'survey-1' })
    ).resolves.toMatchObject({
      surveyId: 'survey-1',
      questions: [
        expect.objectContaining({
          freeTextResponses: [expect.objectContaining({ status: 'INTERNAL' })],
        }),
      ],
    });
    await expect(
      service.createSurvey({ ...connection, survey: surveyInput })
    ).resolves.toMatchObject({
      success: true,
      action: 'CREATED',
      survey: expect.objectContaining({ id: 'survey-1' }),
      errors: [],
    });
    await expect(
      service.updateSurvey({ ...connection, surveyId: 'survey-1', survey: surveyInput })
    ).resolves.toMatchObject({
      success: true,
      action: 'UPDATED',
      survey: expect.objectContaining({ id: 'survey-1' }),
      errors: [],
    });
    await expect(
      service.releaseSurveyFreeTextResponse({
        ...connection,
        surveyId: 'survey-1',
        freeTextResponseId: 'free-text-1',
      })
    ).resolves.toMatchObject({
      success: true,
      survey: expect.objectContaining({
        results: expect.objectContaining({
          questions: [
            expect.objectContaining({
              freeTextResponses: [expect.objectContaining({ status: 'PUBLIC' })],
            }),
          ],
        }),
      }),
      errors: [],
    });
    await expect(
      service.deleteSurvey({ ...connection, surveyId: 'survey-1' })
    ).resolves.toMatchObject({
      success: true,
      action: 'DELETED',
      deletedSurveyId: 'survey-1',
      errors: [],
    });

    const requestBodies = fetchImpl.mock.calls.slice(1).map(
      ([, init]) =>
        JSON.parse(init?.body as string) as {
          operationName: string;
          variables?: Record<string, unknown>;
        }
    );
    expect(requestBodies.map((body) => body.operationName)).toEqual([
      'SvaMainserverSurveysList',
      'SvaMainserverSurveyDetail',
      'SvaMainserverSurveyResults',
      'SvaMainserverCreateOrUpdateSurvey',
      'SvaMainserverCreateOrUpdateSurvey',
      'SvaMainserverCreateOrUpdateSurvey',
      'SvaMainserverCreateOrUpdateSurvey',
    ]);
    expect(requestBodies[0]?.variables).toEqual({ order: 'updatedAt_DESC' });
    expect(requestBodies[1]?.variables).toEqual({ ids: ['survey-1'] });
    expect(requestBodies[2]?.variables).toEqual({ ids: ['survey-1'] });
    expect(requestBodies[3]?.variables).toMatchObject({
      input: expect.objectContaining({
        title: { de: 'Stadtpark-Befragung' },
        status: 'ACTIVE',
        date: {
          dateStart: '2026-07-01T08:00:00.000Z',
        },
        payload: {
          startAt: '2026-07-01T08:00:00.000Z',
          resultVisibility: 'AFTER_SURVEY_END',
          showResultsInApp: true,
          privacyNotice: { de: 'Teilnahme anonym.' },
          transparencyNotice: { de: 'Ergebnisse intern auswertbar.' },
        },
        isAnonymous: true,
      }),
    });
    expect(JSON.stringify(requestBodies[3]?.variables)).not.toContain(
      'allowsMultipleSubmissionsPerDevice'
    );
    expect(JSON.stringify(requestBodies[3]?.variables)).not.toContain(
      '"resultVisibility":"AFTER_SURVEY_END","targetAreaIds"'
    );
    expect(requestBodies[4]?.variables).toMatchObject({
      input: expect.objectContaining({
        id: 'survey-1',
        status: 'ACTIVE',
        date: {
          dateStart: '2026-07-01T08:00:00.000Z',
        },
        payload: {
          startAt: '2026-07-01T08:00:00.000Z',
          resultVisibility: 'AFTER_SURVEY_END',
          showResultsInApp: true,
          privacyNotice: { de: 'Teilnahme anonym.' },
          transparencyNotice: { de: 'Ergebnisse intern auswertbar.' },
        },
      }),
    });
    expect(requestBodies[5]?.variables).toEqual({
      input: {
        id: 'survey-1',
        freeTextResponses: [{ id: 'free-text-1', status: 'PUBLIC' }],
      },
    });
    expect(requestBodies[6]?.variables).toEqual({
      input: {
        id: 'survey-1',
        delete: true,
      },
    });
  });

  it('carries survey payload fallback fields through list and detail queries', async () => {
    const survey = {
      id: 'survey-1',
      title: { de: 'Stadtpark-Befragung' },
      status: 'ACTIVE',
      targetAreaIds: ['district-1'],
      showResultsInApp: null,
      isAnonymous: true,
      questionCount: 0,
      participationCount: 0,
      submissionCount: 0,
      questions: [],
      payload: {
        startAt: '2026-07-10T08:00:00.000Z',
        resultVisibility: 'AFTER_SURVEY_END',
        showResultsInApp: true,
        privacyNotice: { de: 'Teilnahme anonym.' },
        ignoredByContract: 'still-allowed',
      },
      createdAt: '2026-07-01T08:00:00.000Z',
      updatedAt: '2026-07-01T08:30:00.000Z',
    };

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { surveys: [survey] } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { surveys: [survey] } }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });
    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };

    await expect(service.listSurveys({ ...connection, page: 1, pageSize: 25 })).resolves.toEqual({
      data: [
        expect.objectContaining({
          id: 'survey-1',
          startAt: '2026-07-10T08:00:00.000Z',
          resultVisibility: 'AFTER_SURVEY_END',
          showResultsInApp: true,
          privacyNotice: { de: 'Teilnahme anonym.' },
        }),
      ],
      pagination: { page: 1, pageSize: 25, hasNextPage: false, total: 1 },
    });
    await expect(service.getSurvey({ ...connection, surveyId: 'survey-1' })).resolves.toMatchObject(
      {
        id: 'survey-1',
        startAt: '2026-07-10T08:00:00.000Z',
        resultVisibility: 'AFTER_SURVEY_END',
        showResultsInApp: true,
        privacyNotice: { de: 'Teilnahme anonym.' },
      }
    );

    const requestBodies = fetchImpl.mock.calls
      .slice(1)
      .map(
        ([, init]) => JSON.parse(init?.body as string) as { operationName: string; query?: string }
      );
    expect(requestBodies).toMatchObject([
      { operationName: 'SvaMainserverSurveysList' },
      { operationName: 'SvaMainserverSurveyDetail' },
    ]);
    expect(requestBodies[0]?.query).toContain('payload');
    expect(requestBodies[1]?.query).toContain('payload');
    expect(requestBodies[0]?.query).not.toContain('startAt');
    expect(requestBodies[0]?.query).not.toContain('endAt');
    expect(requestBodies[0]?.query).not.toContain('resultVisibility');
    expect(requestBodies[0]?.query).not.toContain('showResultsInApp');
    expect(requestBodies[0]?.query).not.toContain('privacyNotice');
    expect(requestBodies[0]?.query).not.toContain('transparencyNotice');
    expect(requestBodies[1]?.query).not.toContain('startAt');
    expect(requestBodies[1]?.query).not.toContain('endAt');
    expect(requestBodies[1]?.query).not.toContain('resultVisibility');
    expect(requestBodies[1]?.query).not.toContain('showResultsInApp');
    expect(requestBodies[1]?.query).not.toContain('privacyNotice');
    expect(requestBodies[1]?.query).not.toContain('transparencyNotice');
  });

  it('filters archived surveys before paginating the snapshot', async () => {
    const activeSurveys = Array.from({ length: 25 }, (_, index) => ({
      id: `survey-${String(index + 1).padStart(2, '0')}`,
      status: 'ACTIVE',
      updatedAt: '2026-07-01T08:00:00Z',
    }));
    const surveys = [
      { id: 'archived-1', status: 'ARCHIVED', updatedAt: '2026-07-02T08:00:00Z' },
      ...activeSurveys,
    ];
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockImplementation(async () => createJsonResponse(200, { data: { surveys } }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });
    const input = {
      instanceId: baseConfig.instanceId,
      keycloakSubject: 'subject-1',
      page: 1,
      pageSize: 25,
    };

    const visible = await service.listSurveys(input);
    expect(visible.data.map((survey) => survey.id)).toEqual(activeSurveys.map((survey) => survey.id));
    expect(visible.pagination).toMatchObject({ hasNextPage: false, total: 25 });

    const all = await service.listSurveys({ ...input, includeArchived: true });
    expect(all.data[0]?.id).toBe('archived-1');
    expect(all.pagination).toMatchObject({ hasNextPage: true, total: 26 });

    for (const [, init] of fetchImpl.mock.calls.slice(1)) {
      expect(JSON.parse(String(init?.body))).toMatchObject({
        operationName: 'SvaMainserverSurveysList',
        query: expect.not.stringMatching(/\barchived\s*:/),
        variables: { order: 'updatedAt_DESC' },
      });
    }
  });

  it('routes default survey helpers through the default service', async () => {
    const survey = {
      id: 'survey-1',
      title: { de: 'Stadtpark-Befragung' },
      status: 'DRAFT',
      resultVisibility: 'NONE',
      targetAreaIds: [],
      showResultsInApp: false,
      isAnonymous: true,
      questionCount: 0,
      participationCount: 0,
      submissionCount: 0,
      questions: [],
      createdAt: '2026-07-01T08:00:00.000Z',
      updatedAt: '2026-07-01T08:00:00.000Z',
      results: {
        surveyId: 'survey-1',
        participationCount: 0,
        submissionCount: 0,
        questions: [],
      },
    };

    state.loadSvaMainserverInstanceConfig.mockResolvedValue(baseConfig);
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'key-1', apiSecret: 'secret-1' },
    });

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { surveys: [survey] } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { surveys: [survey] } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { surveys: [survey] } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            createOrUpdateSurvey: {
              success: true,
              action: 'CREATED',
              survey,
              deletedSurveyId: null,
              errors: [],
            },
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            createOrUpdateSurvey: {
              success: true,
              action: 'UPDATED',
              survey,
              deletedSurveyId: null,
              errors: [],
            },
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            createOrUpdateSurvey: {
              success: true,
              action: 'UPDATED',
              survey,
              deletedSurveyId: null,
              errors: [],
            },
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            createOrUpdateSurvey: {
              success: true,
              action: 'DELETED',
              survey: null,
              deletedSurveyId: 'survey-1',
              errors: [],
            },
          },
        })
      );
    vi.stubGlobal('fetch', fetchImpl);

    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };

    await expect(
      listSvaMainserverSurveys({ ...connection, page: 1, pageSize: 25 })
    ).resolves.toMatchObject({
      data: [expect.objectContaining({ id: 'survey-1', contentType: 'surveys.survey' })],
      pagination: { page: 1, pageSize: 25, hasNextPage: false, total: 1 },
    });
    await expect(
      getSvaMainserverSurvey({ ...connection, surveyId: 'survey-1' })
    ).resolves.toMatchObject({
      id: 'survey-1',
    });
    await expect(
      getSvaMainserverSurveyResults({ ...connection, surveyId: 'survey-1' })
    ).resolves.toMatchObject({
      surveyId: 'survey-1',
    });
    await expect(
      createSvaMainserverSurvey({
        ...connection,
        survey: {
          title: { de: 'Stadtpark-Befragung' },
          status: 'DRAFT',
          resultVisibility: 'NONE',
          showResultsInApp: false,
          isAnonymous: true,
        },
      })
    ).resolves.toMatchObject({
      success: true,
      action: 'CREATED',
    });
    await expect(
      updateSvaMainserverSurvey({
        ...connection,
        surveyId: 'survey-1',
        survey: {
          title: { de: 'Stadtpark-Befragung' },
          status: 'DRAFT',
          resultVisibility: 'NONE',
          showResultsInApp: false,
          isAnonymous: true,
        },
      })
    ).resolves.toMatchObject({
      success: true,
      action: 'UPDATED',
    });
    await expect(
      releaseSvaMainserverSurveyFreeTextResponse({
        ...connection,
        surveyId: 'survey-1',
        freeTextResponseId: 'free-text-1',
      })
    ).resolves.toMatchObject({
      success: true,
    });
    await expect(
      deleteSvaMainserverSurvey({ ...connection, surveyId: 'survey-1' })
    ).resolves.toMatchObject({
      success: true,
      deletedSurveyId: 'survey-1',
    });
  });

  it('maps structured survey mutation errors without leaking raw upstream payloads', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            createOrUpdateSurvey: {
              success: false,
              action: null,
              survey: null,
              deletedSurveyId: null,
              errors: [
                {
                  code: 'INVALID_STATUS_TRANSITION',
                  message: 'Aktive Umfrage kann nicht direkt geloescht werden.',
                  field: 'status',
                },
              ],
            },
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.updateSurvey({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        surveyId: 'survey-1',
        survey: {
          status: 'ARCHIVED',
        },
      })
    ).resolves.toEqual({
      success: false,
      errors: [
        {
          code: 'INVALID_STATUS_TRANSITION',
          message: 'Aktive Umfrage kann nicht direkt geloescht werden.',
          field: 'status',
        },
      ],
    });
  });

  it('keeps incomplete existing survey details readable', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            surveys: [
              {
                id: 'survey-1',
                title: null,
                status: 'ACTIVE',
                resultVisibility: 'NONE',
                targetAreaIds: [],
                showResultsInApp: false,
                isAnonymous: true,
                questionCount: 0,
                participationCount: 0,
                submissionCount: 0,
                questions: [],
                createdAt: '2026-07-01T08:00:00.000Z',
                updatedAt: '2026-07-01T08:00:00.000Z',
              },
            ],
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.getSurvey({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        surveyId: 'survey-1',
      })
    ).resolves.toMatchObject({
      id: 'survey-1',
      title: { de: '' },
      status: 'ACTIVE',
    });
  });

  it('returns not_found for missing survey results instead of invalid_response', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { surveys: [] } }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.getSurveyResults({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        surveyId: 'survey-missing',
      })
    ).rejects.toMatchObject({
      code: 'not_found',
      statusCode: 404,
    });
  });

  it('maps null survey results to an empty survey result payload', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { surveys: [{ id: 'survey-1', results: null }] } })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.getSurveyResults({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        surveyId: 'survey-1',
      })
    ).resolves.toEqual({
      surveyId: 'survey-1',
      participationCount: 0,
      submissionCount: 0,
      questions: [],
    });
  });

  it('maps survey results from the dedicated results query without requiring full survey detail fields', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            surveys: [
              {
                id: 'survey-1',
                results: {
                  surveyId: 'survey-1',
                  participationCount: 8,
                  submissionCount: 6,
                  questions: [
                    {
                      questionId: 'question-1',
                      type: 'FREE_TEXT',
                      totalResponses: 6,
                      optionResults: [],
                      freeTextResponses: [
                        {
                          id: 'free-text-1',
                          text: 'Mehr Schattenplätze wären gut.',
                          status: 'INTERNAL',
                          createdAt: '2026-07-01T08:00:00.000Z',
                        },
                      ],
                    },
                  ],
                },
              },
            ],
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.getSurveyResults({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        surveyId: 'survey-1',
      })
    ).resolves.toEqual({
      surveyId: 'survey-1',
      participationCount: 8,
      submissionCount: 6,
      questions: [
        {
          questionId: 'question-1',
          type: 'FREE_TEXT',
          totalResponses: 6,
          optionResults: [],
          freeTextResponses: [
            {
              id: 'free-text-1',
              text: 'Mehr Schattenplätze wären gut.',
              status: 'INTERNAL',
              createdAt: '2026-07-01T08:00:00.000Z',
            },
          ],
        },
      ],
    });
  });

  it('fails closed when the mainserver returns more surveys than the local full-scan contract supports', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            surveys: Array.from({ length: 10_001 }, (_, index) => ({
              id: `survey-${index + 1}`,
              title: { de: `Umfrage ${index + 1}` },
              status: 'ACTIVE',
              isAnonymous: true,
              showResultsInApp: false,
              resultVisibility: 'NONE',
              targetAreaIds: [],
              questions: [],
              createdAt: '2026-06-20T10:00:00.000Z',
              updatedAt: '2026-06-21T10:00:00.000Z',
            })),
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listSurveys({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        page: 1,
        pageSize: 25,
      })
    ).rejects.toMatchObject({
      code: 'invalid_response',
      statusCode: 502,
    });
  });

  it('creates or updates static content with typed GraphQL variables', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { publicJsonFile: { id: '1707' } } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { createOrUpdateStaticContent: { id: 77 } } })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.createOrUpdateStaticContent({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        staticContent: {
          name: 'wasteTypes',
          content: '{"bio":{"label":"Biotonne"}}',
        },
      })
    ).resolves.toEqual({ id: '77' });

    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      baseConfig.graphqlBaseUrl,
      expect.objectContaining({
        method: 'POST',
        body: expect.stringMatching(/publicJsonFile/),
      })
    );
    expect(fetchImpl).toHaveBeenNthCalledWith(
      3,
      baseConfig.graphqlBaseUrl,
      expect.objectContaining({
        method: 'POST',
      })
    );
    const thirdCallBody = String(fetchImpl.mock.calls[2]?.[1]?.body ?? '');
    expect(thirdCallBody).toContain('createOrUpdateStaticContent');
    expect(thirdCallBody).toContain('"name":"wastetypes"');
    expect(thirdCallBody).toContain('"id":"1707"');
    expect(thirdCallBody).toContain('"dataType":"json"');
    expect(thirdCallBody).toContain('"version":""');
    expect(thirdCallBody).not.toContain('"dataType":"JSON"');
  });

  describe.each([
    { label: 'create', existingId: null },
    { label: 'update', existingId: '1707' },
  ])('static content $label transport', ({ existingId }) => {
    it.each(['http-503', 'network', 'timeout', 'invalid-response'] as const)(
      'does not repeat an ambiguously completed mutation after %s',
      async (failure) => {
        const fetchImpl = vi
          .fn()
          .mockResolvedValueOnce(
            createJsonResponse(200, { access_token: 'token-1', expires_in: 120 })
          )
          .mockResolvedValueOnce(
            createJsonResponse(200, { data: { publicJsonFile: { id: existingId } } })
          )
          .mockImplementationOnce(async () => {
            if (failure === 'invalid-response')
              return createJsonResponse(200, { data: { createOrUpdateStaticContent: null } });
            if (failure === 'http-503') return new Response('unavailable', { status: 503 });
            if (failure === 'network') throw new TypeError('connection closed after write');
            const error = new Error('request timed out after write');
            error.name = 'TimeoutError';
            throw error;
          })
          .mockResolvedValue(
            createJsonResponse(200, {
              data: { createOrUpdateStaticContent: { id: 'retried-write' } },
            })
          );
        const service = createSvaMainserverService({
          loadInstanceConfig: async () => baseConfig,
          readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
          fetchImpl,
          retryBaseDelayMs: 0,
          randomIntImpl: () => 0,
        });

        await expect(
          service.createOrUpdateStaticContent({
            instanceId: baseConfig.instanceId,
            keycloakSubject: 'subject-1',
            staticContent: { name: 'wasteTypes', content: '{"bio":{"label":"Bio"}}' },
          })
        ).rejects.toMatchObject({
          statusCode: failure === 'invalid-response' ? 502 : 503,
          cause: { retry: { kind: 'terminal' } },
        });
        expect(fetchImpl).toHaveBeenCalledTimes(3);
        const body = JSON.parse(String(fetchImpl.mock.calls[2]?.[1]?.body));
        expect(body.operationName).toBe(
          existingId
            ? 'SvaMainserverCreateOrUpdateStaticContentWithId'
            : 'SvaMainserverCreateOrUpdateStaticContent'
        );
      }
    );
  });

  it('does not mark a failed lookup as an ambiguous write', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(new Response('forbidden', { status: 403 }));
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });
    const error = await service
      .createOrUpdateStaticContent({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        staticContent: { name: 'wasteTypes', content: '{}' },
      })
      .catch((failure: unknown) => failure);
    expect(error).toMatchObject({ statusCode: 403 });
    expect(error).not.toHaveProperty('cause');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('still retries a transient static content read before a single mutation', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(new Response('unavailable', { status: 503 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { publicJsonFile: { id: '1707' } } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { createOrUpdateStaticContent: { id: '1707' } } })
      );
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
      retryBaseDelayMs: 0,
      randomIntImpl: () => 0,
    });
    await expect(
      service.createOrUpdateStaticContent({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        staticContent: { name: 'wasteTypes', content: '{"bio":{"label":"Bio"}}' },
      })
    ).resolves.toEqual({ id: '1707' });
    expect(fetchImpl).toHaveBeenCalledTimes(4);
    expect(JSON.parse(String(fetchImpl.mock.calls[1]?.[1]?.body)).operationName).toBe(
      'SvaMainserverPublicJsonFile'
    );
    expect(JSON.parse(String(fetchImpl.mock.calls[2]?.[1]?.body)).operationName).toBe(
      'SvaMainserverPublicJsonFile'
    );
    expect(JSON.parse(String(fetchImpl.mock.calls[3]?.[1]?.body)).operationName).toBe(
      'SvaMainserverCreateOrUpdateStaticContentWithId'
    );
  });

  it('routes the default static content helper through the default service', async () => {
    state.loadSvaMainserverInstanceConfig.mockResolvedValue(baseConfig);
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'key-1', apiSecret: 'secret-1' },
    });

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { publicJsonFile: { id: '1707' } } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { createOrUpdateStaticContent: { id: 'static-1' } } })
      );

    vi.stubGlobal('fetch', fetchImpl);

    await expect(
      createOrUpdateSvaMainserverStaticContent({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        staticContent: {
          name: 'wasteTypes',
          content: '{"bio":{"label":"Biotonne"}}',
        },
      })
    ).resolves.toEqual({ id: 'static-1' });
  });

  it('lists, reads, writes and deletes events and POI with typed GraphQL variables', async () => {
    const eventItem = {
      id: 'event-1',
      title: 'Sommerfest',
      description: 'Fest im Park',
      externalId: 'event-ext-1',
      keywords: 'festival',
      parentId: 12,
      dates: [
        {
          dateStart: '2026-06-01T10:00:00.000Z',
          dateEnd: '2026-06-01T18:00:00.000Z',
          timeStart: '10:00',
          timeEnd: '18:00',
        },
      ],
      listDate: '2026-06-01T10:00:00.000Z',
      sortDate: '2026-06-01T10:00:00.000Z',
      repeat: true,
      repeatDuration: { startDate: '2026-06-01', endDate: '2026-06-14', everyYear: false },
      recurring: true,
      recurringType: 1,
      recurringInterval: 2,
      recurringWeekdays: [1, 5],
      category: { id: 'cat-1', name: 'Kultur' },
      categories: [{ name: 'Kultur', children: [{ name: 'Open Air' }] }],
      addresses: [
        {
          street: 'Parkweg 1',
          zip: '12345',
          city: 'Musterhausen',
          geoLocation: { latitude: '52.1', longitude: '13.1' },
        },
      ],
      location: { name: 'Stadtpark', geoLocation: { latitude: '52.2', longitude: '13.2' } },
      contacts: [
        { firstName: 'Ada', lastName: 'Lovelace', phone: '+491234', email: 'ada@example.test' },
      ],
      urls: [{ url: 'https://example.test/event', description: 'Tickets' }],
      mediaContents: [
        { captionText: 'Buehne', sourceUrl: { url: 'https://example.test/event.jpg' } },
      ],
      organizer: { name: 'Kulturamt', email: 'kultur@example.test' },
      priceInformations: [{ name: 'Regulaer', amount: 12.5, groupPrice: false }],
      accessibilityInformation: { description: 'Barrierearm', types: 'wheelchair' },
      tagList: ['sommer'],
      createdAt: '2026-05-01T10:00:00.000Z',
      updatedAt: '2026-05-02T10:00:00.000Z',
      visible: true,
    };
    const poiItem = {
      lunches: [],
      id: 'poi-1',
      name: 'Stadtpark',
      description: 'Gruene Mitte',
      mobileDescription: 'Park',
      externalId: 'poi-ext-1',
      keywords: 'park',
      active: true,
      category: { id: 'cat-2', name: 'Freizeit' },
      categories: [{ name: 'Freizeit' }],
      payload: { source: 'mainserver' },
      addresses: [{ street: 'Parkweg 1', zip: '12345', city: 'Musterhausen' }],
      contact: { phone: '+491234', email: 'park@example.test' },
      openingHours: [{ weekday: 'MO', timeFrom: '08:00', timeTo: '20:00', open: true }],
      operatingCompany: { name: 'Stadt Musterhausen', email: 'stadt@example.test' },
      webUrls: [{ url: 'https://example.test/poi', description: 'Info' }],
      mediaContents: [{ captionText: 'Park', sourceUrl: { url: 'https://example.test/poi.jpg' } }],
      location: { name: 'Stadtpark', geoLocation: { latitude: '52.3', longitude: '13.3' } },
      priceInformations: [{ name: 'Eintritt', amount: 0 }],
      certificates: [{ id: 'cert-1', name: 'Familienfreundlich' }],
      accessibilityInformation: { description: 'Stufenlos', types: 'wheelchair' },
      tagList: ['park'],
      createdAt: '2026-05-03T10:00:00.000Z',
      updatedAt: '2026-05-04T10:00:00.000Z',
      visible: true,
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: { eventRecords: [eventItem, { ...eventItem, id: 'event-hidden', visible: false }] },
        })
      )
      .mockResolvedValueOnce(createJsonResponse(200, { data: { eventRecord: eventItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createEventRecord: eventItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { eventRecord: eventItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createEventRecord: eventItem } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { destroyRecord: { id: 1, statusCode: 200 } } })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: { pointsOfInterest: [poiItem, { ...poiItem, id: 'poi-hidden', visible: false }] },
        })
      )
      .mockResolvedValueOnce(createJsonResponse(200, { data: { pointOfInterest: poiItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createPointOfInterest: poiItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { pointOfInterest: poiItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createPointOfInterest: poiItem } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { pointOfInterest: { vouchers: [] } } })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { destroyRecord: { id: 2, statusCode: 200 } } })
      );
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });
    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };

    await expect(service.listEvents({ ...connection, page: 1, pageSize: 25 })).resolves.toEqual({
      data: [
        expect.objectContaining({
          id: 'event-1',
          contentType: 'events.event-record',
          categoryName: 'Kultur',
          contacts: [expect.objectContaining({ email: 'ada@example.test' })],
          repeatDuration: { startDate: '2026-06-01', endDate: '2026-06-14', everyYear: false },
        }),
      ],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    await expect(service.getEvent({ ...connection, eventId: 'event-1' })).resolves.toMatchObject({
      id: 'event-1',
    });
    await expect(
      service.createEvent({
        ...connection,
        event: {
          title: 'Sommerfest',
          description: eventItem.description,
          externalId: eventItem.externalId,
          keywords: eventItem.keywords,
          parentId: eventItem.parentId,
          dates: eventItem.dates,
          repeat: eventItem.repeat,
          repeatDuration: eventItem.repeatDuration,
          categoryName: 'Kultur',
          categories: eventItem.categories,
          addresses: eventItem.addresses,
          location: { name: 'Stadtpark', geoLocation: { latitude: 52.2, longitude: 13.2 } },
          contacts: eventItem.contacts,
          urls: eventItem.urls,
          mediaContents: eventItem.mediaContents,
          organizer: eventItem.organizer,
          priceInformations: eventItem.priceInformations,
          accessibilityInformation: eventItem.accessibilityInformation,
          tags: eventItem.tagList,
          recurring: 'true',
          recurringType: '1',
          recurringInterval: '2',
          recurringWeekdays: ['MO', 'FR'],
          pointOfInterestId: 'poi-1',
        },
      })
    ).resolves.toMatchObject({ id: 'event-1' });
    await expect(
      service.updateEvent({
        ...connection,
        eventId: 'event-1',
        event: {
          title: 'Sommerfest',
          repeat: true,
          recurring: 'true',
          recurringType: '1',
          recurringInterval: '2',
          recurringWeekdays: ['MO'],
        },
      })
    ).resolves.toMatchObject({ id: 'event-1' });
    await expect(service.deleteEvent({ ...connection, eventId: 'event-1' })).resolves.toEqual({
      id: 'event-1',
    });

    await expect(service.listPoi({ ...connection, page: 1, pageSize: 25 })).resolves.toEqual({
      data: [
        expect.objectContaining({
          id: 'poi-1',
          contentType: 'poi.point-of-interest',
          categoryName: 'Freizeit',
          contact: expect.objectContaining({ email: 'park@example.test' }),
          certificates: [{ id: 'cert-1', name: 'Familienfreundlich' }],
        }),
      ],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    await expect(service.getPoi({ ...connection, poiId: 'poi-1' })).resolves.toMatchObject({
      id: 'poi-1',
    });
    await expect(
      service.createPoi({
        ...connection,
        poi: {
          name: 'Stadtpark',
          description: poiItem.description,
          mobileDescription: poiItem.mobileDescription,
          externalId: poiItem.externalId,
          keywords: poiItem.keywords,
          active: true,
          categoryName: 'Freizeit',
          payload: { source: 'mainserver' },
          categories: poiItem.categories,
          addresses: poiItem.addresses,
          contact: poiItem.contact,
          priceInformations: poiItem.priceInformations,
          openingHours: poiItem.openingHours,
          operatingCompany: poiItem.operatingCompany,
          webUrls: poiItem.webUrls,
          mediaContents: poiItem.mediaContents,
          location: { name: 'Stadtpark', geoLocation: { latitude: 52.3, longitude: 13.3 } },
          certificates: poiItem.certificates,
          accessibilityInformation: poiItem.accessibilityInformation,
          tags: poiItem.tagList,
        },
      })
    ).resolves.toMatchObject({ id: 'poi-1' });
    await expect(
      service.updatePoi({
        ...connection,
        poiId: 'poi-1',
        poi: { name: 'Stadtpark', active: false, openingHours: poiItem.openingHours },
      })
    ).resolves.toMatchObject({ id: 'poi-1' });
    await expect(service.deletePoi({ ...connection, poiId: 'poi-1' })).resolves.toEqual({
      id: 'poi-1',
    });

    const requestBodies = fetchImpl.mock.calls.slice(1).map(
      ([, init]) =>
        JSON.parse(init?.body as string) as {
          operationName: string;
          variables?: Record<string, unknown>;
        }
    );
    expect(
      requestBodies.filter((body) => body.operationName === 'SvaMainserverPoiVoucherGuard')
    ).toHaveLength(1);
    const businessBodies = requestBodies.filter(
      (body) => body.operationName !== 'SvaMainserverPoiVoucherGuard'
    );
    expect(businessBodies.map((body) => body.operationName)).toEqual([
      'SvaMainserverEventList',
      'SvaMainserverEventDetail',
      'SvaMainserverCreateEvent',
      'SvaMainserverEventUpdateSnapshot',
      'SvaMainserverCreateEvent',
      'SvaMainserverDestroyRecord',
      'SvaMainserverPoiList',
      'SvaMainserverPoiDetail',
      'SvaMainserverCreatePoi',
      'SvaMainserverPoiDetail',
      'SvaMainserverCreatePoi',
      'SvaMainserverDestroyRecord',
    ]);
    expect(businessBodies[2]?.variables).not.toHaveProperty('forceCreate');
    expect(businessBodies[2]?.variables).not.toHaveProperty('payload');
    expect(businessBodies[8]?.variables).not.toHaveProperty('forceCreate');
    expect(businessBodies[8]?.variables?.payload).toEqual({ source: 'mainserver' });
    expect(businessBodies[4]?.variables).toMatchObject({
      id: 'event-1',
      forceCreate: true,
      repeat: true,
    });
    expect(businessBodies[5]?.variables).toEqual({ id: 'event-1', recordType: 'EventRecord' });
    expect(businessBodies[10]?.variables).toMatchObject({
      id: 'poi-1',
      forceCreate: true,
      active: false,
    });
    expect(businessBodies[11]?.variables).toEqual({ id: 'poi-1', recordType: 'PointOfInterest' });
  });

  it('routes default event and POI helpers through the default service', async () => {
    const eventItem = {
      id: 'event-1',
      title: 'Event',
      visible: true,
      recurringWeekdays: [1],
    };
    const poiItem = {
      lunches: [],
      id: 'poi-1',
      name: 'POI',
      payload: {},
      visible: true,
    };
    state.loadSvaMainserverInstanceConfig.mockResolvedValue(baseConfig);
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'key-1', apiSecret: 'secret-1' },
    });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { eventRecords: [eventItem] } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { eventRecord: eventItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createEventRecord: eventItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { eventRecord: eventItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createEventRecord: eventItem } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { destroyRecord: { id: 1, statusCode: 200 } } })
      )
      .mockResolvedValueOnce(createJsonResponse(200, { data: { pointsOfInterest: [poiItem] } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { pointOfInterest: poiItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createPointOfInterest: poiItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { pointOfInterest: poiItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createPointOfInterest: poiItem } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { pointOfInterest: { vouchers: [] } } })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { destroyRecord: { id: 2, statusCode: 200 } } })
      );
    vi.stubGlobal('fetch', fetchImpl);
    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };

    await expect(
      listSvaMainserverEvents({ ...connection, page: 1, pageSize: 25 })
    ).resolves.toMatchObject({
      data: [expect.objectContaining({ id: 'event-1' })],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    await expect(
      getSvaMainserverEvent({ ...connection, eventId: 'event-1' })
    ).resolves.toMatchObject({ id: 'event-1' });
    await expect(
      createSvaMainserverEvent({ ...connection, event: { title: 'Event' } })
    ).resolves.toMatchObject({
      id: 'event-1',
    });
    await expect(
      updateSvaMainserverEvent({ ...connection, eventId: 'event-1', event: { title: 'Event' } })
    ).resolves.toMatchObject({
      id: 'event-1',
    });
    await expect(deleteSvaMainserverEvent({ ...connection, eventId: 'event-1' })).resolves.toEqual({
      id: 'event-1',
    });
    await expect(
      listSvaMainserverPoi({ ...connection, page: 1, pageSize: 25 })
    ).resolves.toMatchObject({
      data: [expect.objectContaining({ id: 'poi-1' })],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    await expect(getSvaMainserverPoi({ ...connection, poiId: 'poi-1' })).resolves.toMatchObject({
      id: 'poi-1',
    });
    await expect(
      createSvaMainserverPoi({ ...connection, poi: { name: 'POI' } })
    ).resolves.toMatchObject({ id: 'poi-1' });
    await expect(
      updateSvaMainserverPoi({ ...connection, poiId: 'poi-1', poi: { name: 'POI' } })
    ).resolves.toMatchObject({
      id: 'poi-1',
    });
    await expect(deleteSvaMainserverPoi({ ...connection, poiId: 'poi-1' })).resolves.toEqual({
      id: 'poi-1',
    });
  });

  it('lists, reads, writes and deletes generic items with typed GraphQL variables', async () => {
    const genericItem = {
      id: 'generic-1',
      title: 'Freier Eintrag',
      genericType: 'faq',
      description: 'Lange Beschreibung',
      author: 'Redaktion',
      keywords: 'faq,service',
      externalId: 'generic-ext-1',
      publicationDate: '2026-07-01',
      publishedAt: '2026-07-01T10:00:00.000Z',
      payload: { answer: '42', tags: ['wichtig'] },
      visible: true,
      categories: [{ name: 'Service' }],
      contacts: [{ firstName: 'Ada', email: 'faq@example.test' }],
      webUrls: [{ url: 'https://example.test/faq', description: 'Details' }],
      addresses: [{ street: 'Rathausplatz 1', city: 'Musterhausen' }],
      contentBlocks: [{ body: '<p>Antwort</p>' }],
      openingHours: [{ weekday: 'MO', timeFrom: '08:00', timeTo: '16:00', open: true }],
      mediaContents: [
        { captionText: 'Titelbild', sourceUrl: { url: 'https://example.test/faq.jpg' } },
      ],
      locations: [{ name: 'Rathaus', geoLocation: { latitude: '52.4', longitude: '13.4' } }],
      dates: [{ dateStart: '2026-08-01', timeStart: '09:00' }],
      accessibilityInformations: [{ description: 'Leicht lesbar', types: 'plain-language' }],
      priceInformations: [{ name: 'Eintritt', amount: 0 }],
      createdAt: '2026-06-01T10:00:00.000Z',
      updatedAt: '2026-06-02T10:00:00.000Z',
    };

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            genericItems: [genericItem, { ...genericItem, id: 'generic-hidden', visible: false }],
          },
        })
      )
      .mockResolvedValueOnce(createJsonResponse(200, { data: { genericItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createGenericItem: genericItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { genericItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createGenericItem: genericItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { genericItem } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { destroyRecord: { id: 3, statusCode: 200 } } })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });
    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };

    await expect(
      service.listGenericItems({ ...connection, page: 1, pageSize: 25 })
    ).resolves.toEqual({
      data: [
        expect.objectContaining({
          id: 'generic-1',
          contentType: 'generic-items.generic-item',
          genericType: 'faq',
          payload: { answer: '42', tags: ['wichtig'] },
        }),
      ],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });

    await expect(
      service.getGenericItem({ ...connection, genericItemId: 'generic-1' })
    ).resolves.toMatchObject({
      id: 'generic-1',
      genericType: 'faq',
    });

    await expect(
      service.createGenericItem({
        ...connection,
        initialVisibility: false,
        genericItem: {
          title: 'Freier Eintrag',
          genericType: 'faq',
          author: genericItem.author,
          keywords: genericItem.keywords,
          externalId: genericItem.externalId,
          publicationDate: genericItem.publicationDate,
          publishedAt: genericItem.publishedAt,
          payload: genericItem.payload,
          categories: genericItem.categories,
          contacts: genericItem.contacts,
          webUrls: genericItem.webUrls,
          addresses: genericItem.addresses,
          contentBlocks: genericItem.contentBlocks,
          openingHours: genericItem.openingHours,
          mediaContents: genericItem.mediaContents,
          locations: [{ name: 'Rathaus', geoLocation: { latitude: 52.4, longitude: 13.4 } }],
          dates: genericItem.dates,
          accessibilityInformations: genericItem.accessibilityInformations,
          priceInformations: genericItem.priceInformations,
        },
      })
    ).resolves.toMatchObject({ id: 'generic-1', payload: { answer: '42', tags: ['wichtig'] } });

    await expect(
      service.updateGenericItem({
        ...connection,
        genericItemId: 'generic-1',
        genericItem: {
          title: 'Freier Eintrag',
          genericType: 'faq',
          visible: false,
          payload: { answer: '43' },
        },
      })
    ).resolves.toMatchObject({ id: 'generic-1' });

    await expect(
      service.deleteGenericItem({ ...connection, genericItemId: 'generic-1' })
    ).resolves.toEqual({
      id: 'generic-1',
    });

    const requestBodies = fetchImpl.mock.calls.slice(1).map(
      ([, init]) =>
        JSON.parse(init?.body as string) as {
          operationName: string;
          variables?: Record<string, unknown>;
        }
    );
    expect(requestBodies.map((body) => body.operationName)).toEqual([
      'SvaMainserverGenericItemList',
      'SvaMainserverGenericItemDetail',
      'SvaMainserverCreateGenericItem',
      'SvaMainserverGenericItemDetail',
      'SvaMainserverCreateGenericItem',
      'SvaMainserverGenericItemDetail',
      'SvaMainserverDestroyRecord',
    ]);
    expect(requestBodies[2]?.variables).not.toHaveProperty('forceCreate');
    expect(requestBodies[2]?.variables?.payload).toEqual(genericItem.payload);
    expect(requestBodies[2]?.variables?.visible).toBe(false);
    expect(requestBodies[4]?.variables).toMatchObject({
      id: 'generic-1',
      forceCreate: true,
      genericType: 'faq',
      payload: { answer: '43' },
    });
    expect(requestBodies[2]?.variables).not.toHaveProperty('teaser');
    expect(requestBodies[4]?.variables).not.toHaveProperty('teaser');
    expect(requestBodies[4]?.variables).not.toHaveProperty('visible');
    const genericItemMutation = String(fetchImpl.mock.calls[5]?.[1]?.body);
    expect(genericItemMutation).not.toContain('$teaser: String');
    expect(genericItemMutation).not.toContain('teaser: $teaser');
    expect(genericItemMutation).not.toContain('\n  teaser\n');
    expect(genericItemMutation).toContain('$visible: Boolean');
    expect(genericItemMutation).toContain('visible: $visible');
    expect(requestBodies[6]?.variables).toEqual({ id: 'generic-1', recordType: 'GenericItem' });
  });

  it('routes default generic item helpers through the default service', async () => {
    const genericItem = {
      id: 'generic-1',
      title: 'Freier Eintrag',
      genericType: 'faq',
      payload: { answer: '42' },
      visible: true,
    };

    state.loadSvaMainserverInstanceConfig.mockResolvedValue(baseConfig);
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'key-1', apiSecret: 'secret-1' },
    });

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { genericItems: [genericItem] } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { genericItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createGenericItem: genericItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { genericItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createGenericItem: genericItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { genericItem } }))
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { destroyRecord: { id: 4, statusCode: 200 } } })
      );
    vi.stubGlobal('fetch', fetchImpl);

    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };

    await expect(
      listSvaMainserverGenericItems({ ...connection, page: 1, pageSize: 25 })
    ).resolves.toMatchObject({
      data: [expect.objectContaining({ id: 'generic-1' })],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    await expect(
      getSvaMainserverGenericItem({ ...connection, genericItemId: 'generic-1' })
    ).resolves.toMatchObject({
      id: 'generic-1',
    });
    await expect(
      createSvaMainserverGenericItem({
        ...connection,
        genericItem: { title: 'Freier Eintrag', genericType: 'faq' },
      })
    ).resolves.toMatchObject({ id: 'generic-1' });
    await expect(
      updateSvaMainserverGenericItem({
        ...connection,
        genericItemId: 'generic-1',
        genericItem: { title: 'Freier Eintrag', genericType: 'faq' },
      })
    ).resolves.toMatchObject({ id: 'generic-1' });
    await expect(
      deleteSvaMainserverGenericItem({ ...connection, genericItemId: 'generic-1' })
    ).resolves.toEqual({
      id: 'generic-1',
    });
  });

  it('keeps explicit mobile description clearing values in POI update mutations', async () => {
    state.loadSvaMainserverInstanceConfig.mockResolvedValue(baseConfig);
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'key-1', apiSecret: 'secret-1' },
    });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            pointOfInterest: { id: 'poi-1', name: 'POI', payload: {}, visible: true, lunches: [] },
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            createPointOfInterest: {
              id: 'poi-1',
              name: 'POI',
              payload: {},
              visible: true,
              lunches: [],
            },
          },
        })
      );
    vi.stubGlobal('fetch', fetchImpl);

    await expect(
      updateSvaMainserverPoi({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        poiId: 'poi-1',
        poi: {
          name: 'POI',
          mobileDescription: '',
        },
      })
    ).resolves.toMatchObject({ id: 'poi-1' });

    const requestBody = JSON.parse(fetchImpl.mock.calls[2]?.[1]?.body as string) as {
      variables?: Record<string, unknown>;
    };
    expect(requestBody.variables).toMatchObject({
      id: 'poi-1',
      name: 'POI',
      mobileDescription: '',
      forceCreate: true,
    });
  });

  it('keeps explicit operator and accessibility clearing values in POI update mutations', async () => {
    state.loadSvaMainserverInstanceConfig.mockResolvedValue(baseConfig);
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'key-1', apiSecret: 'secret-1' },
    });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            pointOfInterest: { id: 'poi-1', name: 'POI', payload: {}, visible: true, lunches: [] },
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            createPointOfInterest: {
              id: 'poi-1',
              name: 'POI',
              payload: {},
              visible: true,
              lunches: [],
            },
          },
        })
      );
    vi.stubGlobal('fetch', fetchImpl);

    await expect(
      updateSvaMainserverPoi({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        poiId: 'poi-1',
        poi: {
          name: 'POI',
          operatingCompany: {},
          accessibilityInformation: {},
        },
      })
    ).resolves.toMatchObject({ id: 'poi-1' });

    const requestBody = JSON.parse(fetchImpl.mock.calls[2]?.[1]?.body as string) as {
      variables?: Record<string, unknown>;
    };
    expect(requestBody.variables).toMatchObject({
      id: 'poi-1',
      name: 'POI',
      operatingCompany: {},
      accessibilityInformation: {},
      forceCreate: true,
    });
  });

  it('normalizes unsupported visible-list page sizes back to the canonical contract', async () => {
    const item = {
      id: 'news-1',
      title: 'News',
      payload: { teaser: 'Kurztext', body: '<p>Body</p>' },
      publishedAt: '2026-04-14T09:30:00.000Z',
      visible: true,
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { newsItems: [item] } }));
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listNews({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        page: 1,
        pageSize: 13,
      })
    ).resolves.toEqual({
      data: [expect.objectContaining({ id: 'news-1' })],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });

    const requestBody = JSON.parse(fetchImpl.mock.calls[1]?.[1]?.body as string) as {
      variables?: Record<string, unknown>;
    };
    expect(requestBody.variables).toMatchObject({
      limit: 26,
      skip: 0,
      order: 'publishedAt_DESC',
    });
  });

  it('supports updatedAt ordering for internal news sync callers', async () => {
    const item = {
      id: 'news-1',
      title: 'News',
      payload: { teaser: 'Kurztext', body: '<p>Body</p>' },
      publishedAt: '2026-04-14T09:30:00.000Z',
      updatedAt: '2026-07-08T08:15:00.000Z',
      visible: true,
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { newsItems: [item] } }));
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listNews({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        page: 1,
        pageSize: 25,
        orderBy: 'updatedAt_DESC',
      })
    ).resolves.toEqual({
      data: [expect.objectContaining({ id: 'news-1' })],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });

    const requestBody = JSON.parse(fetchImpl.mock.calls[1]?.[1]?.body as string) as {
      variables?: Record<string, unknown>;
    };
    expect(requestBody.variables).toMatchObject({
      limit: 26,
      skip: 0,
      order: 'updatedAt_DESC',
    });
  });

  it('keeps large survey page sizes for internal full-sync callers', async () => {
    const surveys = Array.from({ length: 101 }, (_, index) => ({
      id: `survey-${index + 1}`,
      title: { de: `Umfrage ${index + 1}` },
      status: 'ACTIVE',
      isAnonymous: true,
      showResultsInApp: false,
      resultVisibility: 'NONE',
      targetAreaIds: [],
      questions: [],
      createdAt: '2026-06-20T10:00:00.000Z',
      updatedAt: '2026-06-21T10:00:00.000Z',
    }));
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { surveys } }));
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listSurveys({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        page: 1,
        pageSize: 5_000,
      })
    ).resolves.toMatchObject({
      data: expect.arrayContaining([
        expect.objectContaining({ id: 'survey-1', contentType: 'surveys.survey' }),
        expect.objectContaining({ id: 'survey-101', contentType: 'surveys.survey' }),
      ]),
      pagination: { page: 1, pageSize: 5_000, hasNextPage: false, total: 101 },
    });
  });

  it('sorts surveys deterministically before applying local pagination slices', async () => {
    const surveys = Array.from({ length: 130 }, (_value, index) => {
      const surveyNumber = 130 - index;
      const surveyId = `survey-${String(surveyNumber).padStart(3, '0')}`;

      return {
        id: surveyId,
        title: { de: `Umfrage ${surveyNumber}` },
        status: 'ACTIVE',
        isAnonymous: true,
        showResultsInApp: false,
        resultVisibility: 'NONE',
        targetAreaIds: [],
        questions: [],
        createdAt: '2026-06-20T10:00:00.000Z',
        updatedAt: '2026-06-21T10:00:00.000Z',
      };
    });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { surveys } }));
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listSurveys({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        page: 2,
        pageSize: 101,
      })
    ).resolves.toMatchObject({
      data: expect.arrayContaining([
        expect.objectContaining({ id: 'survey-102' }),
        expect.objectContaining({ id: 'survey-103' }),
        expect.objectContaining({ id: 'survey-130' }),
      ]),
      pagination: { page: 2, pageSize: 101, hasNextPage: false, total: 130 },
    });
  });

  it(
    'keeps the highest allowed visible-list page reachable when the has-next probe crosses the scan limit',
    { timeout: 20_000 },
    async () => {
      const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        if (
          init?.body instanceof URLSearchParams ||
          (typeof init?.body === 'string' && init.body.startsWith('grant_type='))
        ) {
          return createJsonResponse(200, { access_token: 'token-1', expires_in: 120 });
        }

        const requestBody = JSON.parse(init.body as string) as {
          variables?: { limit?: number; skip?: number };
        };
        const skip = requestBody.variables?.skip ?? 0;
        const limit = requestBody.variables?.limit ?? 100;
        const remaining = Math.max(0, 10001 - skip);
        const batchCount = Math.min(limit, remaining);
        const newsItems = Array.from({ length: batchCount }, (_value, index) => ({
          id: `news-${skip + index + 1}`,
          title: `News ${skip + index + 1}`,
          payload: { teaser: 'Kurztext', body: '<p>Body</p>' },
          publishedAt: '2026-04-14T09:30:00.000Z',
          visible: true,
        }));

        return createJsonResponse(200, { data: { newsItems } });
      });

      const service = createSvaMainserverService({
        loadInstanceConfig: async () => baseConfig,
        readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
        fetchImpl,
      });

      await expect(
        service.listNews({
          instanceId: baseConfig.instanceId,
          keycloakSubject: 'subject-1',
          page: 100,
          pageSize: 100,
        })
      ).resolves.toEqual({
        data: Array.from({ length: 100 }, (_value, index) =>
          expect.objectContaining({ id: `news-${9901 + index}` })
        ),
        pagination: { page: 100, pageSize: 100, hasNextPage: true },
      });
    }
  );

  it('maps supported news payload metadata, ignores obsolete text fields and hides invisible news', async () => {
    const publishedAt = '2026-04-14T09:30:00.000Z';
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            newsItems: [
              {
                id: 'news-1',
                title: null,
                payload: JSON.stringify({
                  teaser: 'Kurztext',
                  body: '<p>Body</p>',
                  externalUrl: 'https://example.test',
                }),
                publicationDate: publishedAt,
              },
              {
                id: 'news-2',
                title: 'Hidden',
                payload: '{invalid',
                publishedAt,
                visible: false,
              },
            ],
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listNews({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        page: 1,
        pageSize: 25,
      })
    ).resolves.toEqual({
      data: [
        expect.objectContaining({
          id: 'news-1',
          title: '',
          payload: {
            externalUrl: 'https://example.test',
            teaser: 'Kurztext',
            body: '<p>Body</p>',
          },
          contentBlocks: [],
          createdAt: publishedAt,
          updatedAt: publishedAt,
          publishedAt,
        }),
      ],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
  });

  it('keeps invisible upstream news in studio mode', async () => {
    const publishedAt = '2026-04-14T09:30:00.000Z';
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            newsItems: [
              {
                id: 'news-visible',
                title: 'Visible',
                payload: { teaser: 'Kurztext', body: '<p>Body</p>' },
                publishedAt,
                visible: true,
              },
              {
                id: 'news-draft',
                title: 'Draft',
                payload: { teaser: 'Entwurf', body: '<p>Draft</p>' },
                publishedAt,
                visible: false,
              },
            ],
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listNews({
        instanceId: 'instance-1',
        keycloakSubject: 'user-1',
        page: 1,
        pageSize: 25,
        includeInvisible: true,
      })
    ).resolves.toMatchObject({
      data: expect.arrayContaining([
        expect.objectContaining({ id: 'news-visible', visible: true }),
        expect.objectContaining({ id: 'news-draft', visible: false }),
      ]),
    });
  });

  it('filters studio news by editorial status after including invisible items', async () => {
    const now = new Date().toISOString();
    const futurePublishedAt = new Date(Date.now() + 60_000).toISOString();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            newsItems: [
              {
                id: 'news-visible',
                title: 'Visible',
                payload: { teaser: 'Kurztext', body: '<p>Body</p>' },
                publishedAt: now,
                visible: true,
              },
              {
                id: 'news-draft',
                title: 'Draft',
                payload: { teaser: 'Entwurf', body: '<p>Draft</p>' },
                publishedAt: now,
                visible: false,
              },
              {
                id: 'news-scheduled',
                title: 'Scheduled',
                payload: { teaser: 'Geplant', body: '<p>Scheduled</p>' },
                publishedAt: futurePublishedAt,
                visible: true,
              },
            ],
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listNews({
        instanceId: 'instance-1',
        keycloakSubject: 'user-1',
        page: 1,
        pageSize: 25,
        includeInvisible: true,
        visibilityFilter: 'hidden',
        editorialStatusFilter: 'draft',
      })
    ).resolves.toMatchObject({
      data: [expect.objectContaining({ id: 'news-draft', visible: false })],
    });
  });

  it('keeps invisible upstream events in studio mode when requested', async () => {
    const eventItem = {
      id: 'event-visible',
      title: 'Visible',
      visible: true,
      category: { id: 'cat-1', name: 'Kultur' },
      categories: [{ name: 'Kultur' }],
      dates: [{ dateStart: '2026-06-01', dateEnd: '2026-06-01' }],
      addresses: [],
      contacts: [],
      urls: [],
      mediaContents: [],
      tags: [],
      createdAt: '2026-06-01T10:00:00.000Z',
      updatedAt: '2026-06-02T10:00:00.000Z',
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            eventRecords: [eventItem, { ...eventItem, id: 'event-hidden', visible: false }],
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listEvents({
        instanceId: 'instance-1',
        keycloakSubject: 'user-1',
        page: 1,
        pageSize: 25,
        includeInvisible: true,
      })
    ).resolves.toMatchObject({
      data: expect.arrayContaining([
        expect.objectContaining({ id: 'event-visible', visible: true }),
        expect.objectContaining({ id: 'event-hidden', visible: false }),
      ]),
    });
  });

  it('keeps invisible upstream poi in studio mode when requested', async () => {
    const poiItem = {
      id: 'poi-visible',
      name: 'Visible',
      visible: true,
      payload: { source: 'mainserver' },
      category: { id: 'cat-1', name: 'Freizeit' },
      categories: [{ name: 'Freizeit' }],
      addresses: [],
      webUrls: [],
      mediaContents: [],
      priceInformations: [],
      certificates: [],
      tagList: [],
      createdAt: '2026-06-01T10:00:00.000Z',
      updatedAt: '2026-06-02T10:00:00.000Z',
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            pointsOfInterest: [poiItem, { ...poiItem, id: 'poi-hidden', visible: false }],
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listPoi({
        instanceId: 'instance-1',
        keycloakSubject: 'user-1',
        page: 1,
        pageSize: 25,
        includeInvisible: true,
      })
    ).resolves.toMatchObject({
      data: expect.arrayContaining([
        expect.objectContaining({ id: 'poi-visible', visible: true }),
        expect.objectContaining({ id: 'poi-hidden', visible: false }),
      ]),
    });
  });

  it('searches and pages station options upstream and drops unpublished and foreign places', async () => {
    const dataProvider = { id: 'provider-1' };
    const visible = { id: '37', name: 'Kirche', dataProvider, visible: true };
    const hidden = { id: '38', name: 'Nicht veröffentlicht', dataProvider, visible: false };
    const foreign = {
      id: '39',
      name: 'Anderer Anbieter',
      dataProvider: { id: 'provider-2' },
      visible: true,
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data_provider: dataProvider }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: { pointsOfInterest: [visible, hidden, foreign, ...Array(23).fill(hidden)] },
        })
      );
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listStationPoiOptions({
        instanceId: 'instance-1',
        keycloakSubject: 'user-1',
        page: 2,
        pageSize: 25,
        search: 'Kirche',
      })
    ).resolves.toEqual({
      data: [{ id: '37', name: 'Kirche' }],
      pagination: { page: 2, pageSize: 25, hasNextPage: true },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    const request = JSON.parse(String(fetchImpl.mock.calls[2]?.[1]?.body)) as {
      operationName: string;
      variables: unknown;
      query: string;
    };
    expect(request.operationName).toBe('SvaMainserverStationPoiOptions');
    expect(request.variables).toEqual({
      dataProviderId: 'provider-1',
      search: 'Kirche',
      skip: 25,
      limit: 26,
    });
    expect(request.query).toContain('id name visible dataProvider { id }');
    expect(request.query).not.toContain('mediaContents');
    const schema = buildClientSchema(mainserverSchemaSnapshot.data as IntrospectionQuery);
    expect(validate(schema, parse(request.query))).toEqual([]);
  });

  it('bounds stored station POI lookup to the requested IDs and excludes hidden or foreign places', async () => {
    const dataProvider = { id: 'provider-1' };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data_provider: dataProvider }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            pointsOfInterest: [
              { id: '431', name: 'Kirche', visible: true, dataProvider },
              { id: '819', name: 'Entwurf', visible: false, dataProvider },
              { id: '901', name: 'Fremder Ort', visible: true, dataProvider: { id: 'provider-2' } },
              { id: '999', name: 'Nicht verknüpft', visible: true, dataProvider },
            ],
          },
        })
      );
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.listStationPoiOptions({
        instanceId: 'instance-1',
        keycloakSubject: 'user-1',
        page: 2,
        pageSize: 100,
        ids: ['431', '819', '901'],
      })
    ).resolves.toEqual({
      data: [{ id: '431', name: 'Kirche' }],
      pagination: { page: 2, pageSize: 100, hasNextPage: false },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    const request = JSON.parse(String(fetchImpl.mock.calls[2]?.[1]?.body)) as {
      variables: unknown;
    };
    expect(request.variables).toEqual({
      dataProviderId: 'provider-1',
      ids: ['431', '819', '901'],
      skip: 100,
      limit: 101,
    });
  });

  it('calls changeVisibility with recordType NewsItem', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            changeVisibility: { id: 1, status: 'ok', statusCode: 200 },
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await service.changeNewsVisibility({
      instanceId: 'instance-1',
      keycloakSubject: 'user-1',
      newsId: 'news-1',
      visible: false,
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"recordType":"NewsItem"'),
      })
    );
  });

  it('calls changeVisibility with recordType EventRecord', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            changeVisibility: { id: 1, status: 'ok', statusCode: 200 },
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await service.changeEventVisibility({
      instanceId: 'instance-1',
      keycloakSubject: 'user-1',
      eventId: 'event-1',
      visible: false,
    });

    const requestBody = JSON.parse(fetchImpl.mock.calls[1]?.[1]?.body as string) as {
      operationName: string;
      variables: Record<string, unknown>;
    };

    expect(requestBody.operationName).toBe('SvaMainserverChangeNewsVisibility');
    expect(requestBody.variables).toMatchObject({
      recordType: 'EventRecord',
      visible: false,
    });
  });

  it('rejects invalid changeVisibility responses', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            changeVisibility: { id: 1, status: 'failed', statusCode: 500 },
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.changeNewsVisibility({
        instanceId: 'instance-1',
        keycloakSubject: 'user-1',
        newsId: 'news-1',
        visible: false,
      })
    ).rejects.toMatchObject({
      code: 'invalid_response',
      statusCode: 502,
    });
  });

  it('maps invalid news payloads to an empty payload fallback', async () => {
    const publishedAt = '2026-04-14T09:30:00.000Z';
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            newsItem: {
              id: 'news-1',
              title: 'Broken payload',
              payload: '{invalid',
              publishedAt,
            },
          },
        })
      );

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.getNews({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        newsId: 'news-1',
      })
    ).resolves.toMatchObject({
      id: 'news-1',
      payload: {},
    });
  });

  it('maps full nested news fields and writes payload mutation variables', async () => {
    const publishedAt = '2026-04-14T09:30:00.000Z';
    const fullItem = {
      id: 'news-full',
      title: 'Volle News',
      author: 'Redaktion',
      keywords: 'Rathaus',
      externalId: 'ext-1',
      fullVersion: true,
      charactersToBeShown: '240',
      newsType: 'press',
      publicationDate: '2026-04-14T08:00:00.000Z',
      publishedAt,
      showPublishDate: true,
      payload: {},
      sourceUrl: { url: 'https://example.test/news', description: 'Quelle' },
      address: {
        id: '7',
        addition: '2. OG',
        street: 'Markt 1',
        zip: '12345',
        city: 'Musterhausen',
        kind: 'venue',
        geoLocation: { latitude: '52.1', longitude: '13.1' },
      },
      categories: [{ name: 'Allgemein', children: [{ name: 'Rathaus' }] }],
      contentBlocks: [
        {
          title: 'Abschnitt',
          intro: 'Kurztext',
          body: '<p>Body</p>',
          mediaContents: [
            {
              captionText: 'Bild',
              copyright: 'SVA',
              contentType: 'image',
              height: 100,
              width: 200,
              sourceUrl: { url: 'https://example.test/image.jpg' },
            },
          ],
        },
      ],
      dataProvider: { id: 'provider-1', name: 'Provider' },
      settings: {
        alwaysRecreateOnImport: 'false',
        displayOnlySummary: 'true',
        onlySummaryLinkText: 'Mehr',
      },
      announcements: [{ id: 'shout-1', title: 'Hinweis' }],
      likeCount: 5,
      likedByMe: false,
      pushNotificationsSentAt: '2026-04-14T10:00:00.000Z',
      visible: true,
      createdAt: publishedAt,
      updatedAt: publishedAt,
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { newsItem: fullItem } }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { createNewsItem: fullItem } }));
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });
    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };

    await expect(service.getNews({ ...connection, newsId: 'news-full' })).resolves.toMatchObject({
      id: 'news-full',
      keywords: 'Rathaus',
      charactersToBeShown: 240,
      sourceUrl: { url: 'https://example.test/news', description: 'Quelle' },
      address: expect.objectContaining({
        city: 'Musterhausen',
        geoLocation: { latitude: 52.1, longitude: 13.1 },
      }),
      categories: [{ name: 'Allgemein', children: [{ name: 'Rathaus' }] }],
      contentBlocks: [
        expect.objectContaining({
          mediaContents: [expect.objectContaining({ height: 100, width: 200 })],
        }),
      ],
      dataProvider: { id: 'provider-1', name: 'Provider' },
      settings: {
        alwaysRecreateOnImport: 'false',
        displayOnlySummary: 'true',
        onlySummaryLinkText: 'Mehr',
      },
      announcements: [{ id: 'shout-1', title: 'Hinweis' }],
      likeCount: 5,
      likedByMe: false,
      pushNotificationsSentAt: '2026-04-14T10:00:00.000Z',
    });

    await expect(
      service.createNews({
        ...connection,
        news: {
          title: fullItem.title,
          author: fullItem.author,
          keywords: fullItem.keywords,
          externalId: fullItem.externalId,
          fullVersion: fullItem.fullVersion,
          charactersToBeShown: 240,
          newsType: fullItem.newsType,
          publicationDate: fullItem.publicationDate,
          publishedAt,
          showPublishDate: true,
          categoryName: 'Allgemein',
          categories: [{ name: 'Allgemein', children: [{ name: 'Rathaus' }] }],
          sourceUrl: { url: 'https://example.test/news', description: 'Quelle' },
          address: {
            street: 'Markt 1',
            zip: '12345',
            city: 'Musterhausen',
            geoLocation: { latitude: 52.1, longitude: 13.1 },
          },
          contentBlocks: [
            {
              body: '<p>Body</p>',
              mediaContents: [{ sourceUrl: { url: 'https://example.test/image.jpg' } }],
            },
          ],
          pointOfInterestId: 'poi-1',
          pushNotification: true,
          payload: {
            custom: 'retained',
            wasteLocationKeys: [{ street: 'Markt 1', zip: '12345', city: 'Musterhausen' }],
          },
        },
      })
    ).resolves.toMatchObject({ id: 'news-full' });

    const createBody = JSON.parse(fetchImpl.mock.calls[2]?.[1]?.body as string) as {
      variables: Record<string, unknown>;
    };
    expect(createBody.variables).toMatchObject({
      title: 'Volle News',
      author: 'Redaktion',
      keywords: 'Rathaus',
      categoryName: 'Allgemein',
      pushNotification: true,
      pointOfInterestId: 'poi-1',
      payload: {
        custom: 'retained',
        wasteLocationKeys: [{ street: 'Markt 1', zip: '12345', city: 'Musterhausen' }],
      },
    });
  });

  it('normalizes sparse news fields without synthesizing blocks from obsolete payload text', async () => {
    const publishedAt = '2026-04-14T09:30:00.000Z';
    const sparseItem = {
      id: 'news-sparse',
      title: 'Sparse',
      author: null,
      keywords: null,
      externalId: null,
      fullVersion: null,
      charactersToBeShown: 'abc',
      newsType: null,
      publicationDate: null,
      publishedAt,
      showPublishDate: null,
      payload: JSON.stringify({
        teaser: 'Alt',
        body: '<p>Alt</p>',
        imageUrl: 'https://example.test/legacy.jpg',
      }),
      sourceUrl: { url: null, description: 'Ohne URL' },
      address: {
        geoLocation: { latitude: Number.POSITIVE_INFINITY, longitude: 'bad' },
      },
      categories: [
        { name: null },
        { name: 'Allgemein', iconName: null, position: null, children: [{ name: null }] },
      ],
      contentBlocks: [],
      dataProvider: { id: null, name: null, logo: { url: null }, address: {} },
      settings: {
        alwaysRecreateOnImport: null,
        displayOnlySummary: null,
        onlySummaryLinkText: null,
      },
      announcements: [{ id: null, title: null, description: null }],
      likeCount: null,
      likedByMe: null,
      visible: true,
    };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { newsItem: sparseItem } }));
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.getNews({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
        newsId: 'news-sparse',
      })
    ).resolves.toMatchObject({
      id: 'news-sparse',
      categories: [{ name: 'Allgemein', children: [] }],
      contentBlocks: [],
      announcements: [{}],
      likeCount: 0,
      likedByMe: false,
    });
  });

  it('rejects invalid news responses and missing update publication dates', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { newsItem: null } }));
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });
    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };

    await expect(service.getNews({ ...connection, newsId: 'news-missing' })).rejects.toMatchObject({
      code: 'not_found',
      statusCode: 404,
    });
    await expect(
      service.createNews({
        ...connection,
        news: {
          title: 'No date',
          publishedAt: '  ',
          payload: { teaser: 'Kurztext', body: '<p>Body</p>' },
        },
      })
    ).rejects.toMatchObject({
      code: 'invalid_response',
      statusCode: 400,
    });
  });

  it('keeps news items without publication dates readable and rejects failed destroy responses', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(
        createJsonResponse(200, {
          data: {
            newsItems: [
              {
                id: 'news-1',
                title: 'No date',
                payload: { teaser: 'Kurztext', body: '<p>Body</p>' },
              },
            ],
          },
        })
      )
      .mockResolvedValueOnce(
        createJsonResponse(200, { data: { destroyRecord: { id: 1, statusCode: 500 } } })
      );
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });
    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };

    await expect(service.listNews({ ...connection, page: 1, pageSize: 25 })).resolves.toMatchObject(
      {
        data: [
          expect.objectContaining({
            id: 'news-1',
            publishedAt: '1970-01-01T00:00:00.000Z',
            createdAt: '1970-01-01T00:00:00.000Z',
            updatedAt: '1970-01-01T00:00:00.000Z',
          }),
        ],
      }
    );
    await expect(service.deleteNews({ ...connection, newsId: 'news-1' })).rejects.toMatchObject({
      code: 'invalid_response',
      statusCode: 502,
    });
  });

  it('maps missing credentials to a stable error response', async () => {
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => null,
    });

    await expect(
      service.getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'error',
      errorCode: 'missing_credentials',
    });
  });

  it('maps identity provider failures to identity_provider_unavailable', async () => {
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => {
        throw new Error('keycloak unavailable');
      },
    });

    await expect(
      service.getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'error',
      errorCode: 'identity_provider_unavailable',
    });
  });

  it('maps transport-style credential errors with code properties to identity_provider_unavailable', async () => {
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => {
        const error = new Error('connect ECONNREFUSED');
        (error as Error & { code?: string }).code = 'ECONNREFUSED';
        throw error;
      },
    });

    await expect(
      service.getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'error',
      errorCode: 'identity_provider_unavailable',
    });
  });

  it('passes the tenant instance id into credential loading', async () => {
    const readCredentials = vi.fn().mockResolvedValue({
      apiKey: 'key-1',
      apiSecret: 'secret-1',
    });

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials,
      fetchImpl: vi
        .fn()
        .mockResolvedValueOnce(
          createJsonResponse(200, { access_token: 'token-1', expires_in: 120 })
        )
        .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Query' } }))
        .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Mutation' } })),
    });

    await service.getConnectionStatus({
      instanceId: baseConfig.instanceId,
      keycloakSubject: 'subject-1',
    });

    expect(readCredentials).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      keycloakSubject: 'subject-1',
    });
  });

  it('forwards the active organization into the default credential reader', async () => {
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentials: {
        apiKey: 'key-1',
        apiSecret: 'secret-1',
      },
    });

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      fetchImpl: vi
        .fn()
        .mockResolvedValueOnce(
          createJsonResponse(200, { access_token: 'token-1', expires_in: 120 })
        )
        .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Query' } }))
        .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Mutation' } })),
    });

    await service.getConnectionStatus({
      instanceId: baseConfig.instanceId,
      keycloakSubject: 'subject-1',
      activeOrganizationId: 'org-1',
    });

    expect(state.readEffectiveSvaMainserverCredentialsWithStatus).toHaveBeenCalledWith({
      instanceId: 'de-musterhausen',
      keycloakSubject: 'subject-1',
      activeOrganizationId: 'org-1',
    });
  });

  it('preserves typed identity provider errors from credential loading', async () => {
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => {
        throw new SvaMainserverError({
          code: 'identity_provider_unavailable',
          message: 'idp down',
          statusCode: 503,
        });
      },
    });

    await expect(
      service.getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'error',
      errorCode: 'identity_provider_unavailable',
      errorMessage: 'idp down',
    });
  });

  it('maps graphql errors from the upstream endpoint', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { errors: [{ message: 'boom' }] }))
      .mockResolvedValueOnce(createJsonResponse(200, { errors: [{ message: 'boom' }] }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
    });

    await expect(
      service.getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'error',
      errorCode: 'graphql_error',
      errorMessage: expect.stringContaining('boom'),
    });
  });

  it('maps 401 and 403 responses from the upstream endpoint', async () => {
    const createServiceForStatus = (status: number) =>
      createSvaMainserverService({
        loadInstanceConfig: async () => baseConfig,
        readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
        fetchImpl: vi
          .fn()
          .mockResolvedValueOnce(
            createJsonResponse(200, { access_token: 'token-1', expires_in: 120 })
          )
          .mockResolvedValueOnce(new Response('forbidden', { status }))
          .mockResolvedValueOnce(new Response('forbidden', { status })),
      });

    await expect(
      createServiceForStatus(401).getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'error',
      errorCode: 'unauthorized',
    });

    await expect(
      createServiceForStatus(403).getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'error',
      errorCode: 'forbidden',
    });
  });

  it('maps non-auth token endpoint status codes to token_request_failed', async () => {
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl: vi.fn().mockResolvedValueOnce(new Response('upstream down', { status: 500 })),
      retryBaseDelayMs: 0,
      randomIntImpl: () => 0,
    });

    await expect(
      service.getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'error',
      errorCode: 'token_request_failed',
    });
  });

  it('maps non-auth graphql status codes to network_error', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(new Response('bad gateway', { status: 502 }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
      retryBaseDelayMs: 0,
      randomIntImpl: () => 0,
    });

    await expect(
      service.getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'error',
      errorCode: 'network_error',
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      baseConfig.graphqlBaseUrl,
      expect.objectContaining({
        redirect: 'manual',
      })
    );
  });

  it('retries once for transient 503 responses before succeeding', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response('temporarily unavailable', { status: 503 }))
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Query' } }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
      retryBaseDelayMs: 0,
      randomIntImpl: () => 0,
    });

    await expect(
      service.getQueryRootTypename({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({ __typename: 'Query' });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('cancels the first response body before retrying after transient 503', async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    const transientResponse = {
      status: 503,
      body: {
        cancel,
      },
    } as unknown as Response;

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(transientResponse)
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { data: { __typename: 'Query' } }));

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
      retryBaseDelayMs: 0,
      randomIntImpl: () => 0,
    });

    await expect(
      service.getQueryRootTypename({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({ __typename: 'Query' });

    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('maps timeout failures to a stable network error', async () => {
    const timeoutError = new Error('timeout');
    timeoutError.name = 'TimeoutError';

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl: vi.fn().mockRejectedValue(timeoutError),
      retryBaseDelayMs: 0,
      randomIntImpl: () => 0,
    });

    await expect(
      service.getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'error',
      errorCode: 'network_error',
    });
  });

  it('does not retry non-retryable errors after a transient first failure', async () => {
    const retryable = new TypeError('socket closed');
    const nonRetryable = new Error('fatal downstream error');

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl: vi.fn().mockRejectedValueOnce(retryable).mockRejectedValueOnce(nonRetryable),
      retryBaseDelayMs: 0,
      randomIntImpl: () => 0,
    });

    await expect(
      service.getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'error',
      errorCode: 'network_error',
      errorMessage: 'fatal downstream error',
    });
  });

  it('maps non-json GraphQL responses to invalid_response', async () => {
    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl: vi
        .fn()
        .mockResolvedValueOnce(
          createJsonResponse(200, { access_token: 'token-1', expires_in: 120 })
        )
        .mockResolvedValueOnce(
          new Response('not-json', { status: 200, headers: { 'Content-Type': 'text/plain' } })
        ),
      retryBaseDelayMs: 0,
      randomIntImpl: () => 0,
    });

    await expect(
      service.getConnectionStatus({
        instanceId: baseConfig.instanceId,
        keycloakSubject: 'subject-1',
      })
    ).resolves.toMatchObject({
      status: 'error',
      errorCode: 'invalid_response',
    });
  });

  it('waits for the parallel diagnostic request to settle before returning an error status', async () => {
    const delayedGraphql = createDeferred<Response>();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(200, { access_token: 'token-1', expires_in: 120 }))
      .mockResolvedValueOnce(createJsonResponse(200, { errors: [{ message: 'boom' }] }))
      .mockImplementationOnce(async () => delayedGraphql.promise);

    const service = createSvaMainserverService({
      loadInstanceConfig: async () => baseConfig,
      readCredentials: async () => ({ apiKey: 'key-1', apiSecret: 'secret-1' }),
      fetchImpl,
      retryBaseDelayMs: 0,
      randomIntImpl: () => 0,
    });

    let settled = false;
    const statusPromise = service
      .getConnectionStatus({ instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' })
      .then((status) => {
        settled = true;
        return status;
      });

    await Promise.resolve();
    await Promise.resolve();
    expect(settled).toBe(false);

    delayedGraphql.resolve(createJsonResponse(200, { data: { __typename: 'Mutation' } }));

    await expect(statusPromise).resolves.toMatchObject({
      status: 'error',
      errorCode: 'graphql_error',
      errorMessage: expect.stringContaining('boom'),
    });
  });

  it('routes diagnostic, projection, detail, visibility and waste helpers through the default service', async () => {
    state.loadSvaMainserverInstanceConfig.mockResolvedValue(baseConfig);
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'key-1', apiSecret: 'secret-1' },
    });

    const operationNames: string[] = [];
    const fetchImpl = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      if (init?.body instanceof URLSearchParams) {
        return createJsonResponse(200, { access_token: 'token-1', expires_in: 120 });
      }

      const request = JSON.parse(String(init?.body)) as {
        operationName: string;
      };
      operationNames.push(request.operationName);

      const data = (() => {
        switch (request.operationName) {
          case 'SvaMainserverQueryRootTypename':
            return { __typename: 'Query' };
          case 'SvaMainserverMutationRootTypename':
            return { __typename: 'Mutation' };
          case 'SvaMainserverCategoriesList':
            return { categories: [{ id: 'category-1', name: 'Kultur', dataTypes: [] }] };
          case 'SvaMainserverNewsProjectionList':
            return { newsItems: [] };
          case 'SvaMainserverChangeNewsVisibility':
            return { changeVisibility: { id: 1, status: 'ok', statusCode: 200 } };
          case 'SvaMainserverEventDetail':
          case 'SvaMainserverEventUpdateSnapshot':
            return {
              eventRecord: {
                id: 'event-1',
                title: 'Event',
                visible: true,
                recurringWeekdays: [],
              },
            };
          case 'SvaMainserverGenericItemDetail':
            return {
              genericItem: {
                id: 'generic-1',
                genericType: 'Generic',
                title: 'Inhalt',
                visible: true,
              },
            };
          case 'SvaMainserverPoiDetail':
            return {
              pointOfInterest: {
                id: 'poi-1',
                name: 'POI',
                payload: {},
                visible: true,
                lunches: [],
              },
            };
          case 'SvaMainserverWasteAddresses':
            return { wasteAddresses: [] };
          case 'SvaMainserverCreateWastePickUpTimes':
            return { createWastePickUpTimes: { success: true, errors: [] } };
          case 'SvaMainserverDestroyWastePickUpTimeByIds':
            return { destroyWastePickUpTime: { id: 'pickup-1' } };
          default:
            throw new Error(`Unexpected GraphQL operation: ${request.operationName}`);
        }
      })();

      return createJsonResponse(200, { data });
    });
    vi.stubGlobal('fetch', fetchImpl);

    const connection = { instanceId: baseConfig.instanceId, keycloakSubject: 'subject-1' };
    const wasteItem = {
      id: 'pickup-1',
      pickupDate: '2026-08-10',
      wasteType: 'Papier',
      street: 'Markt 1',
    };

    await expect(getSvaMainserverConnectionStatus(connection)).resolves.toMatchObject({
      status: 'connected',
      queryRootTypename: 'Query',
      mutationRootTypename: 'Mutation',
    });
    await expect(getSvaMainserverQueryRootTypename(connection)).resolves.toEqual({
      __typename: 'Query',
    });
    await expect(getSvaMainserverMutationRootTypename(connection)).resolves.toEqual({
      __typename: 'Mutation',
    });
    await expect(listSvaMainserverCategories(connection)).resolves.toEqual([
      { id: 'category-1', name: 'Kultur', dataTypes: [] },
    ]);
    await expect(
      listSvaMainserverProjection({
        ...connection,
        contentType: 'news.article',
        genericTypeOwnership: {},
        page: 1,
        pageSize: 25,
      })
    ).resolves.toMatchObject({
      data: [],
      pagination: { page: 1, pageSize: 25, hasNextPage: false },
    });
    await expect(
      changeSvaMainserverNewsVisibility({ ...connection, newsId: 'news-1', visible: false })
    ).resolves.toBeUndefined();
    await expect(
      getSvaMainserverEventDetail({ ...connection, eventId: 'event-1' })
    ).resolves.toMatchObject({ data: { id: 'event-1' } });
    await expect(
      changeSvaMainserverEventVisibility({ ...connection, eventId: 'event-1', visible: false })
    ).resolves.toBeUndefined();
    await expect(
      changeSvaMainserverGenericItemVisibility({
        ...connection,
        genericItemId: 'generic-1',
        visible: false,
      })
    ).resolves.toBeUndefined();
    await expect(
      getSvaMainserverPoiDetail({ ...connection, poiId: 'poi-1' })
    ).resolves.toMatchObject({ data: { id: 'poi-1' } });
    await expect(listSvaMainserverWasteSyncSnapshot(connection)).resolves.toEqual({
      pickupTimes: [],
    });
    await expect(
      createSvaMainserverWastePickupTimes({ ...connection, items: [wasteItem] })
    ).resolves.toBeUndefined();
    await expect(
      deleteSvaMainserverWastePickupTimes({ ...connection, items: [wasteItem] })
    ).resolves.toBeUndefined();

    expect(operationNames).toEqual(
      expect.arrayContaining([
        'SvaMainserverCategoriesList',
        'SvaMainserverNewsProjectionList',
        'SvaMainserverChangeNewsVisibility',
        'SvaMainserverEventDetail',
        'SvaMainserverPoiDetail',
        'SvaMainserverWasteAddresses',
        'SvaMainserverCreateWastePickUpTimes',
        'SvaMainserverDestroyWastePickUpTimeByIds',
      ])
    );
    expect(
      operationNames.filter(
        (operationName) => operationName === 'SvaMainserverChangeNewsVisibility'
      )
    ).toHaveLength(3);
    expect(operationNames).not.toContain('SvaMainserverChangeGenericItemVisibility');
  });
});
