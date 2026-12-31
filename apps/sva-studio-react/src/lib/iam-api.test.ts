import { createInstanceWriteActions } from '../hooks/instance-actions.write';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetRequestSingleFlight } from './request-singleflight';
import {
  getTenantEmailVerificationTemplate,
  updateTenantEmailVerificationTemplate,
} from './iam-api-tenant-mail-templates';

const browserLoggerMock = vi.hoisted(() => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@sva/monitoring-client/logging', () => ({
  createBrowserLogger: () => browserLoggerMock,
}));

import {
  asIamError,
  startMediaInventoryScan,
  getMediaInventoryScan,
  activateInstance,
  assignInstanceModule,
  bootstrapInstanceAdminStructure,
  assignGroupMembership,
  assignGroupRole,
  archiveInstance,
  assignOrganizationMembership,
  bulkDeactivateUsers,
  bulkReprovisionMainserverUsers,
  createUser,
  createLegalText,
  createInstance,
  retryInstanceProvisioning,
  getAdminDeletionRules,
  getMyDeletionRules,
  updateInstance,
  createGroup,
  createOrganization,
  deleteGroup,
  executeInstanceKeycloakProvisioning,
  rotateInstanceSecret,
  fetchWithRequestTimeout,
  getMyPendingLegalTexts,
  getMyProfile,
  getDataExportStatus,
  buildMyDataExportDownloadUrl,
  getInstance,
  getInstanceAuditRun,
  getInstanceKeycloakPreflight,
  getInstanceKeycloakProvisioningRun,
  getInstanceKeycloakStatus,
  getSingleInstanceAuditRun,
  getRuntimeHealth,
  getLatestAuthorizePerformanceRun,
  getMyDataSubjectRights,
  getMyDataSubjectRightsCase,
  deleteOrganization,
  deleteUser,
  getPluginOperationJob,
  getGroup,
  getOrganization,
  getMyOrganizationContext,
  IamHttpError,
  listAdminDsrCases,
  listGovernanceCases,
  listGroups,
  listContentOwnershipTargets,
  listContents,
  listInstances,
  listKeycloakRoles,
  listOrganizations,
  listPluginOperationJobs,
  startAuthorizePerformanceRun,
  planInstanceKeycloakProvisioning,
  provisionOrganizationMainserver,
  probeTenantIamAccess,
  reconcileRoles,
  reconcileInstanceKeycloak,
  reconcileTenantIamRoles,
  removeGroupMembership,
  removeGroupRole,
  requestDataExport,
  requestLegalConsentExport,
  readIamErrorResponse,
  saveAdminDeletionRules,
  saveMyDeletionRulesContentPreference,
  revokeInstanceModule,
  seedInstanceIamBaseline,
  syncUsersFromKeycloak,
  removeOrganizationMembership,
  suspendInstance,
  transferContentOwnership,
  updateLegalText,
  updateMyProfile,
  updateMyOrganizationContext,
  updateOrganizationMembership,
  updateGroup,
  updateOrganization,
  EFFECTIVE_ACCESS_INVALIDATION_REQUIRED_EVENT,
  LEGAL_ACCEPTANCE_REQUIRED_EVENT,
  normalizeRuntimeHealthResponse,
} from './iam-api';

const createJsonResponse = (body: unknown, init?: ResponseInit) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });

const createDeferredResponse = () => {
  let resolveResponse: ((response: Response) => void) | null = null;
  const responsePromise = new Promise<Response>((resolve) => {
    resolveResponse = resolve;
  });

  const resolve = (response: Response) => {
    if (!resolveResponse) {
      throw new Error('Expected deferred response resolver to be registered.');
    }
    resolveResponse(response);
  };

  return {
    responsePromise,
    resolve,
  };
};

describe('iam-api organization helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    resetRequestSingleFlight();
    vi.stubEnv('NODE_ENV', 'test');
    browserLoggerMock.debug.mockReset();
    browserLoggerMock.info.mockReset();
    browserLoggerMock.warn.mockReset();
    browserLoggerMock.error.mockReset();
  });

  it('reads and resets verification templates through the session tenant endpoint', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => createJsonResponse({ data: { source: 'server' } }));
    vi.stubGlobal('fetch', fetchMock);
    await getTenantEmailVerificationTemplate();
    const payload = { operation: 'save' as const, expectedRevision: 3, template: null };
    await updateTenantEmailVerificationTemplate(payload);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/iam/users/me/email-verification-template',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/iam/users/me/email-verification-template',
      expect.objectContaining({
        method: 'PATCH',
        credentials: 'include',
        body: JSON.stringify(payload),
      })
    );
  });

  it('uses a fresh idempotency key for an explicit tenant provisioning retry', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { instanceId: 'demo', status: 'provisioning' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'retry-request-1' });

    await retryInstanceProvisioning('demo');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/instances/demo/provisioning/retry',
      expect.objectContaining({
        method: 'POST',
        body: '{}',
        headers: expect.objectContaining({ 'Idempotency-Key': 'retry-request-1' }),
      })
    );
  });

  it('builds organization list queries and sends credentials', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      createJsonResponse({
        data: [],
        pagination: { page: 2, pageSize: 10, total: 0 },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await listOrganizations({
      page: 2,
      pageSize: 10,
      search: 'alpha',
      organizationType: 'municipality',
      status: 'active',
      sortBy: 'parentDisplayName',
      sortDirection: 'desc',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/organizations?page=2&pageSize=10&sortBy=parentDisplayName&sortDirection=desc&search=alpha&organizationType=municipality&status=active',
      expect.objectContaining({
        credentials: 'include',
      })
    );
  });

  it('sends the FAQ language filter with the shared content-list request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        createJsonResponse({ data: [], pagination: { page: 1, pageSize: 25, total: 0 } })
      );
    vi.stubGlobal('fetch', fetchMock);

    await listContents({
      page: 1,
      pageSize: 25,
      type: 'faq.faq',
      languageCode: 'de',
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/contents?page=1&pageSize=25&sortBy=updatedAt&sortDirection=desc&type=faq.faq&languageCode=de',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('sends the voucher POI filter with the shared content-list request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        createJsonResponse({ data: [], pagination: { page: 1, pageSize: 25, total: 0 } })
      );
    vi.stubGlobal('fetch', fetchMock);

    await listContents({
      page: 1,
      pageSize: 25,
      type: 'vouchers.voucher',
      poiId: '33394',
      sortBy: 'updatedAt',
      sortDirection: 'desc',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/contents?page=1&pageSize=25&sortBy=updatedAt&sortDirection=desc&type=vouchers.voucher&poiId=33394',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('sends the Jobs filters to the shared list without serializing unset values', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      createJsonResponse({ data: [], pagination: { page: 2, pageSize: 25, total: 0 } })
    );
    vi.stubGlobal('fetch', fetchMock);
    await listContents({
      type: 'jobs.job', q: 'Straße & Brücke', page: 2, pageSize: 25,
      sortBy: 'updatedAt', sortDirection: 'desc', jobFilters: { visible: 'false' },
    });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]), 'https://studio.test');
    expect(url.pathname).toBe('/api/v1/iam/contents');
    expect(url.searchParams.get('q')).toBe('Straße & Brücke');
    expect(url.searchParams.get('visible')).toBe('false');
    expect(url.searchParams.has('employmentType')).toBe(false);
  });

  it('sends the construction site filters to the shared list', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      createJsonResponse({ data: [], pagination: { page: 1, pageSize: 25, total: 0 } })
    );
    vi.stubGlobal('fetch', fetchMock);
    await listContents({
      type: 'construction-sites.construction-site', q: 'Brücke', page: 1, pageSize: 25,
      sortBy: 'updatedAt', sortDirection: 'desc',
      constructionSiteFilters: { category: 'Straße & Brücke', dateStart: '2026-03-03' },
    });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]), 'https://studio.test');
    expect(url.pathname).toBe('/api/v1/iam/contents');
    expect(url.searchParams.get('category')).toBe('Straße & Brücke');
    expect(url.searchParams.get('dateStart')).toBe('2026-03-03');
    expect(url.searchParams.has('dateEnd')).toBe(false);
  });

  it('lists and transfers typed content ownership targets', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () =>
        createJsonResponse({ data: [], pagination: { page: 3, pageSize: 10, total: 0 } })
      );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'ownership-transfer-1' });

    await listContentOwnershipTargets('content/with slash', {
      type: 'organization',
      page: 3,
      pageSize: 10,
      q: 'Stadt Guben',
    });
    await listContentOwnershipTargets('content-2', { type: 'account' });
    await transferContentOwnership('content/with slash', {
      targetPrincipal: {
        type: 'organization',
        id: '00000000-0000-4000-8000-000000000020',
      },
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/iam/contents/content%2Fwith%20slash/ownership-targets?type=organization&page=3&pageSize=10&q=Stadt+Guben',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/iam/contents/content-2/ownership-targets?type=account&page=1&pageSize=25',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/iam/contents/content%2Fwith%20slash/transfer-ownership',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          targetPrincipal: {
            type: 'organization',
            id: '00000000-0000-4000-8000-000000000020',
          },
        }),
      })
    );
  });

  it('starts organization Mainserver provisioning with an idempotency key', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        createJsonResponse({ data: { id: 'org-1', mainserverProvisioning: { status: 'ready' } } })
      );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'provision-org-1' });

    await provisionOrganizationMainserver('org-1');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/organizations/org-1/provision-mainserver',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({}),
        headers: expect.objectContaining({ 'Idempotency-Key': 'provision-org-1' }),
      })
    );
  });

  it('sends module assignment, bootstrap, revoke, and baseline seed mutations to the instance IAM endpoints', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => createJsonResponse({ data: { instanceId: 'demo' } }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-test-2' });

    await assignInstanceModule('demo', 'news');
    await bootstrapInstanceAdminStructure('demo', ['news', 'media']);
    await revokeInstanceModule('demo', 'news');
    await seedInstanceIamBaseline('demo');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/iam/instances/demo/modules/assign',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ moduleId: 'news' }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/iam/instances/demo/modules/bootstrap-admin-structure',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ moduleIds: ['news', 'media'] }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/iam/instances/demo/modules/revoke',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ moduleId: 'news', confirmation: 'REVOKE' }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/api/v1/iam/instances/demo/modules/seed-iam-baseline',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({}),
      })
    );
  });

  it('treats user hard delete as a successful no-content mutation', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 204,
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(deleteUser('user-1')).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/users/user-1',
      expect.objectContaining({
        credentials: 'include',
        method: 'DELETE',
      })
    );
  });

  it('deduplicates overlapping reads of my organization context', async () => {
    const deferredResponse = createDeferredResponse();
    const fetchMock = vi.fn().mockReturnValueOnce(deferredResponse.responsePromise);
    vi.stubGlobal('fetch', fetchMock);

    const firstRequest = getMyOrganizationContext();
    const secondRequest = getMyOrganizationContext();

    expect(fetchMock).toHaveBeenCalledTimes(1);

    deferredResponse.resolve(createJsonResponse({ data: { activeOrganizationId: 'org-1' } }));

    await expect(firstRequest).resolves.toMatchObject({ data: { activeOrganizationId: 'org-1' } });
    await expect(secondRequest).resolves.toMatchObject({ data: { activeOrganizationId: 'org-1' } });
  });

  it('can read organization context fresh without joining an older in-flight read', async () => {
    const olderResponse = createDeferredResponse();
    const fetchMock = vi
      .fn()
      .mockReturnValueOnce(olderResponse.responsePromise)
      .mockResolvedValueOnce(createJsonResponse({ data: { activeOrganizationId: 'org-2' } }));
    vi.stubGlobal('fetch', fetchMock);

    const olderRequest = getMyOrganizationContext();
    const freshRequest = getMyOrganizationContext({ fresh: true });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    await expect(freshRequest).resolves.toMatchObject({ data: { activeOrganizationId: 'org-2' } });
    olderResponse.resolve(createJsonResponse({ data: { activeOrganizationId: 'org-1' } }));
    await expect(olderRequest).resolves.toMatchObject({ data: { activeOrganizationId: 'org-1' } });
  });

  it('deduplicates overlapping reads of pending legal texts', async () => {
    const deferredResponse = createDeferredResponse();
    const fetchMock = vi.fn().mockReturnValueOnce(deferredResponse.responsePromise);
    vi.stubGlobal('fetch', fetchMock);

    const firstRequest = getMyPendingLegalTexts();
    const secondRequest = getMyPendingLegalTexts();

    expect(fetchMock).toHaveBeenCalledTimes(1);

    deferredResponse.resolve(
      createJsonResponse({
        data: [{ legalTextId: 'lt-1', legalTextVersion: 'v1', locale: 'de' }],
      })
    );

    await expect(firstRequest).resolves.toMatchObject({
      data: [expect.objectContaining({ legalTextId: 'lt-1' })],
    });
    await expect(secondRequest).resolves.toMatchObject({
      data: [expect.objectContaining({ legalTextId: 'lt-1' })],
    });
  });

  it('calls the deletion-rules admin and self-service endpoints with the expected payloads', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () =>
        createJsonResponse({ instanceId: 'de-musterhausen', canEdit: true })
      );
    vi.stubGlobal('fetch', fetchMock);

    await getAdminDeletionRules('de-musterhausen');
    await saveAdminDeletionRules({
      instanceId: 'de-musterhausen',
      deactivateAfterDays: 90,
      pseudonymizeAfterDays: 180,
      deleteAfterDays: 365,
      defaultContentStrategy: 'retain',
      allowContentPreferenceOverride: true,
    });
    await getMyDeletionRules();
    await saveMyDeletionRulesContentPreference({ strategy: 'with_owner_lifecycle' });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/iam/admin/deletion-rules?instanceId=de-musterhausen',
      expect.objectContaining({
        credentials: 'include',
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/iam/admin/deletion-rules',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          instanceId: 'de-musterhausen',
          deactivateAfterDays: 90,
          pseudonymizeAfterDays: 180,
          deleteAfterDays: 365,
          defaultContentStrategy: 'retain',
          allowContentPreferenceOverride: true,
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/iam/me/deletion-rules',
      expect.objectContaining({
        credentials: 'include',
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/iam/me/deletion-rules/content-preference',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ strategy: 'with_owner_lifecycle' }),
      })
    );
  });

  it('normalizes legacy runtime health responses', () => {
    const health = normalizeRuntimeHealthResponse({
      checks: {
        db: true,
        errors: {},
        keycloak: false,
        redis: true,
      },
      path: '/api/v1/iam/health/ready',
      status: 'not_ready',
      timestamp: '2026-04-26T06:12:54.026Z',
    } as never);

    expect(health.checks.services).toEqual({
      authorizationCache: { status: 'unknown' },
      database: { status: 'ready' },
      jobWorker: { status: 'unknown' },
      keycloak: { status: 'not_ready' },
      redis: { status: 'ready' },
    });
    expect(health.checks.auth).toEqual({});
    expect(health.checks.authorizationCache).toEqual({
      coldStart: false,
      consecutiveRedisFailures: 0,
      recomputePerMinute: 0,
      status: 'empty',
    });
  });

  it('preserves structured worker health from a not-ready response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        createJsonResponse(
          {
            checks: {
              authorizationCache: {
                coldStart: false,
                consecutiveRedisFailures: 0,
                recomputePerMinute: 0,
                status: 'ready',
              },
              auth: {},
              db: true,
              diagnostics: {
                jobWorker: { reason_code: 'studio_job_worker_claim_failed' },
              },
              errors: { jobWorker: 'Studio job worker is not running.' },
              keycloak: true,
              redis: true,
              services: {
                authorizationCache: { status: 'ready' },
                database: { status: 'ready' },
                jobWorker: {
                  reasonCode: 'studio_job_worker_claim_failed',
                  status: 'not_ready',
                },
                keycloak: { status: 'ready' },
                redis: { status: 'ready' },
              },
            },
            path: '/api/v1/iam/health/ready',
            status: 'not_ready',
            timestamp: '2026-08-17T10:00:00.000Z',
          },
          { status: 503 }
        )
      )
    );

    await expect(getRuntimeHealth()).resolves.toMatchObject({
      status: 'not_ready',
      checks: {
        services: {
          jobWorker: {
            reasonCode: 'studio_job_worker_claim_failed',
            status: 'not_ready',
          },
        },
      },
    });
  });

  it('rejects unrelated json error payloads returned with status 503', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(createJsonResponse({ error: 'unavailable' }, { status: 503 }))
    );

    await expect(getRuntimeHealth()).rejects.toMatchObject({
      code: 'invalid_runtime_health_response',
      status: 503,
    });
  });

  it('sends JSON headers for organization mutations', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => createJsonResponse({ data: { id: 'org-1' } }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-test-1' });

    await createOrganization({
      organizationKey: 'alpha',
      displayName: 'Alpha',
      organizationType: 'county',
      contentAuthorPolicy: 'org_only',
    });
    await updateOrganization('org-1', { displayName: 'Alpha 2' });
    await assignOrganizationMembership('org-1', { accountId: 'account-1', visibility: 'external' });
    await updateOrganizationMembership('org-1', 'account-1', {
      visibility: 'internal',
      isDefaultContext: true,
    });
    await removeOrganizationMembership('org-1', 'account-1');
    await updateMyOrganizationContext('org-1');
    await getMyOrganizationContext();
    await getOrganization('org-1');
    await deleteOrganization('org-1');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/iam/organizations',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          'Idempotency-Key': 'uuid-test-1',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/iam/organizations/org-1',
      expect.objectContaining({
        method: 'PATCH',
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/iam/organizations/org-1/memberships',
      expect.objectContaining({
        method: 'POST',
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/api/v1/iam/organizations/org-1/memberships/account-1',
      expect.objectContaining({
        method: 'PATCH',
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      '/api/v1/iam/organizations/org-1/memberships/account-1',
      expect.objectContaining({
        method: 'DELETE',
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      6,
      '/api/v1/iam/me/context',
      expect.objectContaining({
        method: 'PUT',
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      7,
      '/api/v1/iam/me/context',
      expect.objectContaining({
        credentials: 'include',
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      8,
      '/api/v1/iam/organizations/org-1',
      expect.objectContaining({
        credentials: 'include',
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      9,
      '/api/v1/iam/organizations/org-1',
      expect.objectContaining({
        method: 'DELETE',
      })
    );
  });

  it('sends the personal organization context as explicit null', async () => {
    const fetchMock = vi.fn().mockResolvedValue(createJsonResponse({ data: {} }));
    vi.stubGlobal('fetch', fetchMock);

    await updateMyOrganizationContext(null);

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/me/context',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ organizationId: null }),
      })
    );
  });

  it('converts API error payloads to IamHttpError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'organization_inactive',
              message: 'inactive',
            },
            requestId: 'req-1',
          }),
          { status: 409, headers: { 'content-type': 'application/json' } }
        )
      )
    );

    await expect(updateOrganization('org-1', { displayName: 'Alpha 2' })).rejects.toMatchObject({
      status: 409,
      code: 'organization_inactive',
      classification: 'unknown',
      diagnosticStatus: 'degradiert',
      recommendedAction: 'erneut_versuchen',
      requestId: 'req-1',
    });
  });

  it('dispatches the legal acceptance event on the corresponding error code', async () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', {});
    vi.stubGlobal('dispatchEvent', dispatchEvent);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'legal_acceptance_required',
              message: 'consent missing',
            },
            requestId: 'req-legal',
          }),
          { status: 403, headers: { 'content-type': 'application/json' } }
        )
      )
    );

    await expect(updateOrganization('org-1', { displayName: 'Alpha 2' })).rejects.toMatchObject({
      status: 403,
      code: 'legal_acceptance_required',
      requestId: 'req-legal',
    });
    expect(dispatchEvent).toHaveBeenCalledWith(expect.any(CustomEvent));
    expect((dispatchEvent.mock.calls[0]?.[0] as CustomEvent).type).toBe(
      LEGAL_ACCEPTANCE_REQUIRED_EVENT
    );
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
  });

  it('dispatches effective-access invalidation for stale signals and forbidden responses', async () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', {});
    vi.stubGlobal('dispatchEvent', dispatchEvent);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'permission_snapshot_stale' }), {
          status: 409,
          headers: { 'content-type': 'application/json' },
        })
      )
    );

    await expect(updateOrganization('org-1', { displayName: 'Alpha 2' })).rejects.toMatchObject({
      code: 'permission_snapshot_stale',
    });
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    expect((dispatchEvent.mock.calls[0]?.[0] as CustomEvent).type).toBe(
      EFFECTIVE_ACCESS_INVALIDATION_REQUIRED_EVENT
    );

    dispatchEvent.mockClear();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'forbidden' }), {
          status: 403,
          headers: { 'content-type': 'application/json' },
        })
      )
    );
    await expect(updateOrganization('org-1', { displayName: 'Alpha 2' })).rejects.toMatchObject({
      code: 'forbidden',
    });
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    expect((dispatchEvent.mock.calls[0]?.[0] as CustomEvent).type).toBe(
      EFFECTIVE_ACCESS_INVALIDATION_REQUIRED_EVENT
    );
  });

  it('can read a permission snapshot 403 without recursively invalidating effective access', async () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', {});
    vi.stubGlobal('dispatchEvent', dispatchEvent);

    await expect(
      readIamErrorResponse(
        new Response(JSON.stringify({ error: 'forbidden' }), {
          status: 403,
          headers: { 'content-type': 'application/json' },
        }),
        { emitEffectiveAccessInvalidation: false }
      )
    ).resolves.toMatchObject({ status: 403, code: 'forbidden' });
    expect(dispatchEvent).not.toHaveBeenCalled();
  });

  it('does not invalidate effective access for a mainserver dependency rejection', async () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', {});
    vi.stubGlobal('dispatchEvent', dispatchEvent);

    await expect(
      readIamErrorResponse(
        new Response(
          JSON.stringify({
            error: {
              code: 'mainserver_provisioning_failed',
              message: 'Der Mainserver hat die Provisionierung abgelehnt.',
              details: {
                dependency: 'sva_mainserver',
                reason_code: 'mainserver_tenant_forbidden',
              },
            },
          }),
          { status: 403, headers: { 'content-type': 'application/json' } }
        )
      )
    ).resolves.toMatchObject({ status: 403, code: 'mainserver_provisioning_failed' });
    expect(dispatchEvent).not.toHaveBeenCalled();
  });

  it('preserves validated permission denial details from structured IAM errors', async () => {
    await expect(
      readIamErrorResponse(
        new Response(
          JSON.stringify({
            error: {
              code: 'forbidden',
              message: 'Keine Berechtigung.',
              details: {
                required_permissions: ['iam.org.write'],
                requirement_mode: 'allOf',
                denial_reason: 'permission_missing',
              },
            },
          }),
          { status: 403, headers: { 'content-type': 'application/json' } }
        ),
        { emitEffectiveAccessInvalidation: false }
      )
    ).resolves.toMatchObject({
      permissionDenial: {
        required_permissions: ['iam.org.write'],
        requirement_mode: 'allOf',
        denial_reason: 'permission_missing',
      },
    });
  });

  it('preserves validated unknown-module diagnostics from structured IAM errors', async () => {
    await expect(
      readIamErrorResponse(
        new Response(
          JSON.stringify({
            error: {
              code: 'unknown_module_contract',
              message: 'Der IAM-Vertrag fehlt.',
              details: {
                moduleIds: ['legacy-module'],
                errorCodes: ['unknown_module_contract:legacy-module'],
              },
            },
          }),
          { status: 409, headers: { 'content-type': 'application/json' } }
        )
      )
    ).resolves.toMatchObject({
      safeDetails: {
        moduleIds: ['legacy-module'],
        errorCodes: ['unknown_module_contract:legacy-module'],
      },
    });
  });

  it('preserves validated permission denial details from flat IAM errors', async () => {
    await expect(
      readIamErrorResponse(
        new Response(
          JSON.stringify({
            error: 'forbidden',
            details: {
              required_permissions: ['iam.dsr.read'],
              requirement_mode: 'allOf',
              denial_reason: 'permission_missing',
            },
          }),
          { status: 403, headers: { 'content-type': 'application/json' } }
        ),
        { emitEffectiveAccessInvalidation: false }
      )
    ).resolves.toMatchObject({
      permissionDenial: {
        required_permissions: ['iam.dsr.read'],
        requirement_mode: 'allOf',
        denial_reason: 'permission_missing',
      },
    });
  });

  it('supports the flat error response shape and request id header', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: 'organization_inactive',
            message: 'inactive',
          }),
          {
            status: 409,
            headers: {
              'content-type': 'application/json',
              'X-Request-Id': 'req-header-1',
            },
          }
        )
      )
    );

    await expect(updateOrganization('org-1', { displayName: 'Alpha 2' })).rejects.toMatchObject({
      status: 409,
      code: 'organization_inactive',
      classification: 'unknown',
      diagnosticStatus: 'degradiert',
      recommendedAction: 'erneut_versuchen',
      requestId: 'req-header-1',
    });
    expect(browserLoggerMock.error).toHaveBeenCalledWith(
      'IAM API request failed',
      expect.objectContaining({
        request_id: 'req-header-1',
        status: 409,
        code: 'organization_inactive',
      })
    );
  });

  it('logs only safe diagnostic details for json api failures in development', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'internal_error',
              message: 'boom',
              details: {
                reason_code: 'missing_column',
                schema_object: 'iam.account_groups.origin',
                expected_migration: '0019_iam_account_groups_origin_compat.sql',
                email: 'alice@example.com',
              },
            },
            requestId: 'req-json-500',
          }),
          { status: 500, headers: { 'content-type': 'application/json' } }
        )
      )
    );

    await expect(updateOrganization('org-1', { displayName: 'Alpha 2' })).rejects.toMatchObject({
      status: 500,
      code: 'internal_error',
      classification: 'database_or_schema_drift',
      diagnosticStatus: 'degradiert',
      recommendedAction: 'migration_pruefen',
      safeDetails: {
        reason_code: 'missing_column',
        schema_object: 'iam.account_groups.origin',
        expected_migration: '0019_iam_account_groups_origin_compat.sql',
      },
      requestId: 'req-json-500',
    });

    expect(browserLoggerMock.error).toHaveBeenCalledWith('IAM API request failed', {
      request_id: 'req-json-500',
      status: 500,
      code: 'internal_error',
      details: {
        reason_code: 'missing_column',
        schema_object: 'iam.account_groups.origin',
        expected_migration: '0019_iam_account_groups_origin_compat.sql',
      },
    });
    expect(browserLoggerMock.error.mock.calls[0]?.[1]).not.toHaveProperty('email');
    expect(browserLoggerMock.error.mock.calls[0]?.[1]).not.toHaveProperty('body');
    expect(browserLoggerMock.error.mock.calls[0]?.[1]).not.toHaveProperty('payload');
  });

  it('wraps unknown values in asIamError', () => {
    const resolved = asIamError('boom');

    expect(resolved).toBeInstanceOf(IamHttpError);
    expect(resolved).toMatchObject({
      status: 500,
      code: 'internal_error',
      classification: 'unknown',
      diagnosticStatus: 'degradiert',
      recommendedAction: 'support_kontaktieren',
      message: 'boom',
    });
  });

  it('prefers explicit runtime diagnostics from API payloads', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'keycloak_unavailable',
              message: 'boom',
              classification: 'keycloak_reconcile',
              status: 'manuelle_pruefung_erforderlich',
              recommendedAction: 'rollenabgleich_pruefen',
              safeDetails: {
                sync_error_code: 'IDP_FORBIDDEN',
                sync_state: 'failed',
              },
            },
            requestId: 'req-reconcile',
          }),
          { status: 503, headers: { 'content-type': 'application/json' } }
        )
      )
    );

    await expect(reconcileRoles()).rejects.toMatchObject({
      status: 503,
      code: 'keycloak_unavailable',
      classification: 'keycloak_reconcile',
      diagnosticStatus: 'manuelle_pruefung_erforderlich',
      recommendedAction: 'rollenabgleich_pruefen',
      safeDetails: {
        sync_error_code: 'IDP_FORBIDDEN',
        sync_state: 'failed',
      },
      requestId: 'req-reconcile',
    });
  });

  it('normalizes mixed-version diagnostic payloads and legacy sync detail keys', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'keycloak_unavailable',
              message: 'boom',
              classification: 'future_server_value',
              status: 'unexpected_status',
              recommendedAction: 'future_action',
              details: {
                syncState: 'failed',
                syncError: {
                  code: 'IDP_FORBIDDEN',
                },
              },
            },
            requestId: 'req-mixed-version',
          }),
          { status: 503, headers: { 'content-type': 'application/json' } }
        )
      )
    );

    await expect(reconcileRoles()).rejects.toMatchObject({
      status: 503,
      code: 'keycloak_unavailable',
      classification: 'keycloak_reconcile',
      diagnosticStatus: 'manuelle_pruefung_erforderlich',
      recommendedAction: 'rollenabgleich_pruefen',
      safeDetails: {
        sync_error_code: 'IDP_FORBIDDEN',
        sync_state: 'failed',
      },
      requestId: 'req-mixed-version',
    });
  });

  it('surfaces non-json success payloads as typed errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('ok', {
          status: 200,
          headers: { 'content-type': 'text/plain' },
        })
      )
    );

    await expect(getOrganization('org-1')).rejects.toMatchObject({
      status: 200,
      code: 'non_json_response',
    });
  });

  it('wraps network failures in asIamError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));

    const error = asIamError(
      await updateOrganization('org-1', { displayName: 'Alpha 2' }).catch((error_) => error_)
    );

    expect(error).toMatchObject({
      status: 500,
      code: 'internal_error',
      message: 'network down',
    });
  });

  it('maps timed out transport requests to timeout errors', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              reject(init.signal?.reason ?? new DOMException('Aborted', 'AbortError'));
            },
            { once: true }
          );
        });
      })
    );

    const request = fetchWithRequestTimeout('/api/v1/iam/organizations', undefined, {
      timeoutMs: 50,
    });
    const expectation = expect(request).rejects.toMatchObject({
      status: 0,
      code: 'timeout',
      message: 'request_timeout',
    });

    await vi.advanceTimersByTimeAsync(50);

    await expectation;
  });

  it('maps externally aborted requests to aborted errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              reject(init.signal?.reason ?? new DOMException('Aborted', 'AbortError'));
            },
            { once: true }
          );
        });
      })
    );
    const controller = new AbortController();

    const request = fetchWithRequestTimeout('/api/v1/iam/organizations', undefined, {
      signal: controller.signal,
      timeoutMs: 5_000,
    });
    const expectation = expect(request).rejects.toMatchObject({
      status: 0,
      code: 'aborted',
      message: 'request_aborted',
    });

    controller.abort();

    await expectation;
  });

  it('uses crypto.randomUUID for idempotency keys', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { id: 'org-1' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-test-1' });

    await createOrganization({
      organizationKey: 'alpha',
      displayName: 'Alpha',
      organizationType: 'county',
      contentAuthorPolicy: 'org_only',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/organizations',
      expect.objectContaining({
        headers: expect.objectContaining({
          'Idempotency-Key': 'uuid-test-1',
        }),
      })
    );
  });

  it('uses the heavy request timeout budget for createUser', async () => {
    const deferredResponse = createDeferredResponse();
    const fetchMock = vi.fn().mockReturnValue(deferredResponse.responsePromise);
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-create-user-1' });

    const request = createUser({
      email: 'alice@example.com',
      firstName: 'Alice',
      lastName: 'Example',
      roleIds: [],
      groupIds: [],
      sendPasswordSetupEmail: false,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/users',
      expect.objectContaining({
        method: 'POST',
        signal: expect.any(AbortSignal),
      })
    );
    expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 20_000);

    deferredResponse.resolve(createJsonResponse({ data: { userId: 'user-1' } }));
    await expect(request).resolves.toMatchObject({ data: { userId: 'user-1' } });
  });

  it('posts to the mainserver reprovisioning endpoint with csrf headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { status: 'updated' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const { reprovisionMainserverUser } = await import('./iam-api');
    await expect(reprovisionMainserverUser('user-77')).resolves.toMatchObject({
      data: { status: 'updated' },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/users/user-77/reprovision-mainserver',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        }),
        body: JSON.stringify({}),
      })
    );
  });

  it('falls back to http status messages when json error payloads omit message and code', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: {} }), {
          status: 502,
          headers: {
            'content-type': 'application/json',
            'X-Request-Id': 'req-empty-error',
          },
        })
      )
    );

    await expect(updateOrganization('org-1', { displayName: 'Alpha 2' })).rejects.toMatchObject({
      status: 502,
      code: 'internal_error',
      message: 'http_502',
      requestId: 'req-empty-error',
    });
    expect(browserLoggerMock.error).toHaveBeenCalledWith(
      'IAM API request failed',
      expect.objectContaining({
        code: 'internal_error',
        request_id: 'req-empty-error',
      })
    );
  });
});
describe('iam-api user sync helper', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv('NODE_ENV', 'test');
    browserLoggerMock.debug.mockReset();
    browserLoggerMock.info.mockReset();
    browserLoggerMock.warn.mockReset();
    browserLoggerMock.error.mockReset();
  });

  it('starts a bounded inventory job with CSRF headers and reads its report', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockImplementation(
      async () =>
        new Response(JSON.stringify({ data: { id: 'scan-1', status: 'queued' } }), {
          status: 202,
          headers: { 'Content-Type': 'application/json' },
        })
    );
    await startMediaInventoryScan({ limit: 3, cursor: 'next' });
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/iam/media/inventory-scans',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'X-Requested-With': 'XMLHttpRequest' }),
        body: JSON.stringify({ limit: 3, cursor: 'next' }),
      })
    );
    await getMediaInventoryScan('scan-1');
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/iam/media/inventory-scans/scan-1',
      expect.anything()
    );
  });

  it('posts to the keycloak sync endpoint with CSRF headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            importedCount: 1,
            updatedCount: 2,
            skippedCount: 3,
            totalKeycloakUsers: 6,
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    await syncUsersFromKeycloak();

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/users/sync-keycloak',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        }),
        body: '{}',
        credentials: 'include',
      })
    );
  });

  it('logs non-json API failures in development with request id fallback', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('<html>boom</html>', {
          status: 500,
          headers: {
            'content-type': 'text/html',
            'X-Request-Id': 'req-non-json',
          },
        })
      )
    );

    await expect(syncUsersFromKeycloak()).rejects.toMatchObject({
      status: 500,
      code: 'non_json_response',
      requestId: 'req-non-json',
    });
    expect(browserLoggerMock.error).toHaveBeenCalledWith(
      'IAM API request failed',
      expect.objectContaining({
        request_id: 'req-non-json',
        status: 500,
        code: 'non_json_response',
      })
    );
    expect(browserLoggerMock.error.mock.calls[0]?.[1]).not.toHaveProperty('body');
    expect(browserLoggerMock.error.mock.calls[0]?.[1]).not.toHaveProperty('payload');
  });

  it('does not log API failures in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'internal_error', message: 'boom' }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        })
      )
    );

    await expect(syncUsersFromKeycloak()).rejects.toMatchObject({
      status: 500,
      code: 'internal_error',
    });
    expect(browserLoggerMock.error).not.toHaveBeenCalled();
  });
});

describe('iam-api Keycloak role helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv('NODE_ENV', 'test');
  });

  it('loads the separate Keycloak role catalog', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [], pagination: { page: 1, pageSize: 1, total: 0 } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await listKeycloakRoles();

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/keycloak-roles',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('uses the dedicated tenant IAM role reconciliation endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { outcome: 'success' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-role-reconcile' });

    await reconcileTenantIamRoles('demo', { planFingerprint: 'a'.repeat(64) });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/instances/demo/tenant-iam/roles/reconcile',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ planFingerprint: 'a'.repeat(64) }),
      })
    );
  });
});

describe('iam-api group helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv('NODE_ENV', 'test');
  });

  it('uses the canonical groups endpoints and mutation headers', async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              id: 'group-1',
            },
            pagination: { page: 1, pageSize: 1, total: 1 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-group-1' });

    await listGroups();
    await getGroup('group-1');
    await createGroup({ groupKey: 'admins', displayName: 'Admins', roleIds: ['role-1'] });
    await updateGroup('group-1', { displayName: 'Admins Updated', isActive: false });
    await deleteGroup('group-1');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/iam/groups',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/iam/groups/group-1',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/iam/groups',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          'Idempotency-Key': 'uuid-group-1',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/api/v1/iam/groups/group-1',
      expect.objectContaining({ method: 'PATCH' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      '/api/v1/iam/groups/group-1',
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  it('covers group membership, role assignment and reconciliation endpoints', async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ data: { ok: true } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-group-op' });

    await assignGroupRole('group-1', { roleId: 'role-1' });
    await removeGroupRole('group-1', 'role-1');
    await assignGroupMembership('group-1', { keycloakSubject: 'kc-1' });
    await removeGroupMembership('group-1', 'kc-1');
    await reconcileRoles();

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/iam/groups/group-1/roles',
      expect.objectContaining({ method: 'POST' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/iam/groups/group-1/roles/role-1',
      expect.objectContaining({ method: 'DELETE' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/iam/groups/group-1/memberships',
      expect.objectContaining({ method: 'POST' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/api/v1/iam/groups/group-1/memberships',
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ keycloakSubject: 'kc-1' }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      '/api/v1/iam/admin/reconcile',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({}),
      })
    );
  });
});

describe('iam-api instance helpers', () => {
  it('routes secret rotation through the dedicated critical endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(createJsonResponse({ data: { id: 'run-rotate' } }));
    vi.stubGlobal('fetch', fetchMock);

    await rotateInstanceSecret('demo', 'a'.repeat(64));

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/instances/demo/keycloak/rotate-secret',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          intent: 'rotate_client_secret',
          planFingerprint: 'a'.repeat(64),
        }),
      })
    );
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv('NODE_ENV', 'test');
    browserLoggerMock.debug.mockReset();
    browserLoggerMock.info.mockReset();
    browserLoggerMock.warn.mockReset();
    browserLoggerMock.error.mockReset();
  });

  it('uses the canonical instance endpoints with reauth and idempotency headers', async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ data: { instanceId: 'demo', status: 'active' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-instance-1' });

    await listInstances({ search: 'demo', status: 'active' });
    await getInstance('demo');
    await getInstanceAuditRun({
      includeOnlyActive: false,
      instanceIds: ['demo', 'bb-guben'],
    });
    await getSingleInstanceAuditRun('demo');
    await createInstance({
      instanceId: 'demo',
      displayName: 'Demo',
      parentDomain: 'studio.example.org',
      realmMode: 'new',
      authRealm: 'demo',
      authClientId: 'sva-studio',
    });
    await updateInstance('demo', {
      displayName: 'Demo Updated',
      parentDomain: 'studio.example.org',
      realmMode: 'existing',
      authRealm: 'demo',
      authClientId: 'sva-studio',
    });
    await getRuntimeHealth();
    await getInstanceKeycloakStatus('demo');
    await getInstanceKeycloakPreflight('demo');
    await planInstanceKeycloakProvisioning('demo');
    await executeInstanceKeycloakProvisioning('demo', {
      intent: 'provision',
      planFingerprint: 'a'.repeat(64),
      tenantAdminTemporaryPassword: 'test-temp-password',
    });
    await getInstanceKeycloakProvisioningRun('demo', 'run-1');
    await reconcileInstanceKeycloak('demo', {
      planFingerprint: 'a'.repeat(64),
      tenantAdminTemporaryPassword: 'test-temp-password',
    });
    await probeTenantIamAccess('demo');
    await activateInstance('demo');
    await suspendInstance('demo');
    await archiveInstance('demo');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/iam/instances?search=demo&status=active',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/iam/instances/demo',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/iam/instances/audit?instanceId=demo&instanceId=bb-guben&includeOnlyActive=false',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/api/v1/iam/instances/demo/audit',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      '/api/v1/iam/instances',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Idempotency-Key': 'uuid-instance-1',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      6,
      '/api/v1/iam/instances/demo',
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.not.objectContaining({
          'X-SVA-Reauth-Confirmed': 'true',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      7,
      '/api/v1/iam/health/ready',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      8,
      '/api/v1/iam/instances/demo/keycloak/status',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      9,
      '/api/v1/iam/instances/demo/keycloak/preflight',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      10,
      '/api/v1/iam/instances/demo/keycloak/plan',
      expect.objectContaining({
        method: 'POST',
        headers: expect.not.objectContaining({
          'X-SVA-Reauth-Confirmed': 'true',
        }),
        body: JSON.stringify({}),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      11,
      '/api/v1/iam/instances/demo/keycloak/execute',
      expect.objectContaining({
        method: 'POST',
        headers: expect.not.objectContaining({
          'X-SVA-Reauth-Confirmed': 'true',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      12,
      '/api/v1/iam/instances/demo/keycloak/runs/run-1',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      13,
      '/api/v1/iam/instances/demo/keycloak/reconcile',
      expect.objectContaining({
        method: 'POST',
        headers: expect.not.objectContaining({
          'X-SVA-Reauth-Confirmed': 'true',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      14,
      '/api/v1/iam/instances/demo/tenant-iam/access-probe',
      expect.objectContaining({
        method: 'POST',
        headers: expect.not.objectContaining({
          'X-SVA-Reauth-Confirmed': 'true',
        }),
        body: JSON.stringify({}),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      15,
      '/api/v1/iam/instances/demo/activate',
      expect.objectContaining({
        method: 'POST',
        headers: expect.not.objectContaining({
          'X-SVA-Reauth-Confirmed': 'true',
        }),
        body: JSON.stringify({ status: 'active' }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      16,
      '/api/v1/iam/instances/demo/suspend',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ status: 'suspended' }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      17,
      '/api/v1/iam/instances/demo/archive',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ status: 'archived' }),
      })
    );
  });

  it('builds audit helper URLs for collection and detail reads', async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ data: null }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    await getInstanceAuditRun();
    await getInstanceAuditRun({ includeOnlyActive: true, instanceIds: ['demo'] });
    await getSingleInstanceAuditRun('demo');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/iam/instances/audit',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/iam/instances/audit?instanceId=demo&includeOnlyActive=true',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/iam/instances/demo/audit',
      expect.objectContaining({ credentials: 'include' })
    );
  });
});

describe('iam-api profile helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv('NODE_ENV', 'test');
  });

  it('uses the profile, legal text and bulk user endpoints with the expected contracts', async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-user-op' });

    await getMyProfile();
    await updateMyProfile({ displayName: 'Alice Example' });
    await getMyPendingLegalTexts();
    await createLegalText({
      name: 'Datenschutz',
      legalTextVersion: '2026-05',
      locale: 'de-DE',
      contentHtml: '<p>Datenschutz</p>',
      status: 'draft',
      targetRoleIds: ['11111111-1111-1111-1111-111111111111'],
      targetGroupIds: [
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      ],
    });
    await updateLegalText('legal-1', {
      targetRoleIds: ['22222222-2222-2222-2222-222222222222'],
      targetGroupIds: ['cccccccc-cccc-cccc-cccc-cccccccccccc'],
    });
    await bulkDeactivateUsers(['user-1', 'user-2']);
    await bulkReprovisionMainserverUsers(['user-1', 'user-2']);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/iam/users/me/profile',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/iam/users/me/profile',
      expect.objectContaining({ method: 'PATCH' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/iam/me/legal-texts/pending',
      expect.objectContaining({ credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/api/v1/iam/legal-texts',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          name: 'Datenschutz',
          legalTextVersion: '2026-05',
          locale: 'de-DE',
          contentHtml: '<p>Datenschutz</p>',
          status: 'draft',
          targetRoleIds: ['11111111-1111-1111-1111-111111111111'],
          targetGroupIds: [
            'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
            'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
          ],
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      '/api/v1/iam/legal-texts/legal-1',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({
          targetRoleIds: ['22222222-2222-2222-2222-222222222222'],
          targetGroupIds: ['cccccccc-cccc-cccc-cccc-cccccccccccc'],
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      6,
      '/api/v1/iam/users/bulk-deactivate',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Idempotency-Key': 'uuid-user-op',
        }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      7,
      '/api/v1/iam/users/bulk-reprovision-mainserver',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Idempotency-Key': 'uuid-user-op',
        }),
        body: JSON.stringify({ userIds: ['user-1', 'user-2'] }),
      })
    );
    expect(fetchMock.mock.calls[6]?.[1]).toMatchObject({
      signal: expect.any(AbortSignal),
    });
  });
});

describe('iam-api transparency helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv('NODE_ENV', 'test');
  });

  it('starts self-service exports via POST with an idempotency key and JSON body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            exportJobId: 'export-1',
            status: 'queued',
            format: 'json',
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('crypto', { randomUUID: () => 'idem-export-1' });

    await requestDataExport({ format: 'json', async: true });

    expect(fetchMock).toHaveBeenCalledWith(
      '/iam/me/data-export',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Idempotency-Key': 'idem-export-1',
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ format: 'json', async: true }),
        credentials: 'include',
      })
    );
  });

  it('returns plain text export payloads without forcing JSON parsing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('csv-export', {
          status: 200,
          headers: { 'content-type': 'text/csv' },
        })
      )
    );
    vi.stubGlobal('crypto', { randomUUID: () => 'idem-export-2' });

    await expect(requestDataExport({ format: 'csv', async: false })).resolves.toEqual({
      data: 'csv-export',
    });
  });

  it('requests legal consent exports with query parameters and optional account ids', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('consent-export', {
        status: 200,
        headers: { 'content-type': 'text/csv' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      requestLegalConsentExport({
        instanceId: 'inst-1',
        format: 'csv',
        accountId: 'account-7',
      })
    ).resolves.toEqual({
      data: 'consent-export',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/iam/governance/legal-consents/export?instanceId=inst-1&format=csv&accountId=account-7',
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: 'application/json, text/plain, text/csv, application/xml',
        }),
        credentials: 'include',
      })
    );
  });

  it('parses legal consent JSON exports without assuming an API envelope', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            format: 'json',
            rows: [{ accountId: 'account-7' }],
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
      )
    );

    await expect(
      requestLegalConsentExport({
        instanceId: 'inst-1',
        format: 'json',
      })
    ).resolves.toEqual({
      format: 'json',
      rows: [{ accountId: 'account-7' }],
    });
  });

  it('forwards abort signals for governance and DSR list requests', async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            data: [],
            pagination: { page: 1, pageSize: 12, total: 0 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
    );
    const controller = new AbortController();
    vi.stubGlobal('fetch', fetchMock);

    await listGovernanceCases(
      {
        page: 1,
        pageSize: 12,
        type: 'delegation',
        status: 'open',
        search: 'alice',
        sortBy: 'updatedAt',
        sortDirection: 'asc',
      },
      { signal: controller.signal }
    );
    await listAdminDsrCases(
      {
        page: 2,
        pageSize: 20,
        type: 'request',
        status: 'queued',
        search: 'bob',
        sortBy: 'completedAt',
        sortDirection: 'desc',
      },
      { signal: controller.signal }
    );
    await getMyDataSubjectRights();
    await getMyDataSubjectRightsCase('case-1');
    await getDataExportStatus('job-1');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/iam/governance/workflows?page=1&pageSize=12&sortBy=updatedAt&sortDirection=asc&type=delegation&status=open&search=alice',
      expect.objectContaining({
        signal: expect.any(AbortSignal),
        credentials: 'include',
        headers: expect.objectContaining({ Accept: 'application/json' }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/iam/admin/data-subject-rights/cases?page=2&pageSize=20&sortBy=completedAt&sortDirection=desc&type=request&status=queued&search=bob',
      expect.objectContaining({
        signal: expect.any(AbortSignal),
        credentials: 'include',
        headers: expect.objectContaining({ Accept: 'application/json' }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/iam/me/data-subject-rights/requests',
      expect.any(Object)
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/iam/me/data-subject-rights/cases/case-1',
      expect.any(Object)
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      '/iam/me/data-export/status?jobId=job-1',
      expect.any(Object)
    );
    expect(buildMyDataExportDownloadUrl('job-1', 'csv')).toBe(
      '/iam/me/data-export/status?jobId=job-1&download=csv'
    );
  });

  it('builds plugin operation job list queries with filters', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [],
          pagination: { page: 1, pageSize: 25, total: 0 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    await listPluginOperationJobs({
      view: 'history',
      page: 2,
      pageSize: 10,
      status: 'failed',
      pluginId: 'news',
      jobTypeId: 'news.import-articles',
      q: 'corr-1',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/plugin-operations/jobs?view=history&page=2&pageSize=10&status=failed&pluginId=news&jobTypeId=news.import-articles&q=corr-1',
      expect.objectContaining({
        credentials: 'include',
      })
    );
  });

  it('unwraps plugin operation job detail responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              id: 'job-1',
              status: 'running',
              history: [],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      )
    );

    await expect(getPluginOperationJob('job-1')).resolves.toMatchObject({
      id: 'job-1',
      status: 'running',
    });
  });

  it('loads the latest authorize performance run from monitoring', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              generatedAt: '2026-05-25T18:00:00.000Z',
              measuredOn: 'server',
              actor: {
                instanceId: 'tenant-a',
                keycloakSubject: 'kc-user-1',
              },
              request: {
                action: 'content.read',
                resourceType: 'content',
              },
              configuration: {
                measuredRequests: 12,
                warmupRequests: 2,
              },
              scenarios: [],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      )
    );

    await expect(getLatestAuthorizePerformanceRun()).resolves.toMatchObject({
      actor: {
        instanceId: 'tenant-a',
      },
      request: {
        action: 'content.read',
      },
    });
  });

  it('starts an authorize performance run through the monitoring endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            generatedAt: '2026-05-25T18:00:00.000Z',
            measuredOn: 'server',
            actor: {
              instanceId: 'tenant-a',
              keycloakSubject: 'kc-user-1',
            },
            request: {
              action: 'content.read',
              resourceType: 'content',
              resourceId: 'article-1',
            },
            configuration: {
              measuredRequests: 12,
              warmupRequests: 2,
            },
            scenarios: [],
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      startAuthorizePerformanceRun({
        action: 'content.read',
        resourceType: 'content',
        resourceId: 'article-1',
        measuredRequests: 12,
        warmupRequests: 2,
      })
    ).resolves.toMatchObject({
      request: {
        resourceId: 'article-1',
      },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/iam/authorize-performance',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          action: 'content.read',
          resourceType: 'content',
          resourceId: 'article-1',
          measuredRequests: 12,
          warmupRequests: 2,
        }),
        signal: expect.any(AbortSignal),
      })
    );
  });
});


it('sends a confirmed, idempotency-keyed DELETE only to the local Studio instance endpoint', async () => {
  resetRequestSingleFlight();
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data: { instanceId: 'demo', deleted: true } }), { headers: { 'content-type': 'application/json' } }));
  const actions = createInstanceWriteActions({ mutate: async (action) => (await action()).data, updateSelectedForInstance: vi.fn(), mergeProvisioningRuns: (_current, next) => next ? [next] : [] });
  await actions.deleteInstance('demo', '2026-11-08T00:00:00.000Z', 'DELETE demo');
  expect(fetchMock).toHaveBeenCalledWith('/api/v1/iam/instances/demo', expect.objectContaining({
    method: 'DELETE', credentials: 'include',
    body: JSON.stringify({ instanceId: 'demo', expectedUpdatedAt: '2026-11-08T00:00:00.000Z', confirmation: 'DELETE demo' }),
  }));
  const headers = new Headers(fetchMock.mock.calls.at(-1)?.[1]?.headers);
  expect(headers.get('Idempotency-Key')).toBeTruthy();
});
