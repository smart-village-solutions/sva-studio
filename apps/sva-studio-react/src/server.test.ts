// @vitest-environment node
// fallow-ignore-file code-duplication
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createStartHandlerMock = vi.fn();
const createNodeBeaconMock = vi.fn();
const startBeaconMock = vi.fn();
const stopBeaconMock = vi.fn();
const beaconSignalHandlers = new Map<string, () => void>();
const processOnce = process.once.bind(process);
const createSdkLoggerMock = vi.fn();
const dispatchAuthRouteRequestMock = vi.fn();
const dispatchSsfAdminLoginDirectoryRequestMock = vi.fn();
const dispatchPluginServerHandlerMock = vi.fn();
const createStudioPluginServerHandlerDispatcherMock = vi.fn();
const dispatchInstanceProvisionerRequestMock = vi.fn();
const dispatchMainserverNewsRequestMock = vi.fn();
const dispatchMainserverEventsRequestMock = vi.fn();
const dispatchMainserverPoiRequestMock = vi.fn();
const dispatchMainserverSurveysRequestMock = vi.fn();
const dispatchMainserverGenericItemsRequestMock = vi.fn();
const dispatchMainserverMetadataRequestMock = vi.fn();
const dispatchAggregatedContentListRequestMock = vi.fn();
const dispatchMapGeocodingRequestMock = vi.fn();
const ensurePluginOperationWorkerStartedMock = vi.fn();
const ensurePrivilegedStudioJobWorkerStartedMock = vi.fn();
const getWorkspaceContextMock = vi.fn();
const runWithoutWorkspaceContextMock = vi.fn();
const withRequestContextMock = vi.fn();
const createServerFunctionRequestDiagnosticsMock = vi.fn();
const readServerFunctionResponseBodyForDiagnosticsMock = vi.fn();
const resolveServerFunctionBranchDecisionMock = vi.fn();
const registerStudioPluginOperationHandlersMock = vi.fn();
const startWasteEmailReminderProcessingMock = vi.fn();
const ensurePluginActivationPoliciesConfiguredMock = vi.fn();
const startPluginActivationPolicyFleetReconcileInBackgroundMock = vi.fn();

vi.mock('@tanstack/react-start/server', () => ({
  createStartHandler: createStartHandlerMock,
  defaultStreamHandler: {},
}));

vi.mock('@tanstack/react-start/server-entry', () => ({
  createServerEntry: vi.fn((entry) => entry),
}));

vi.mock('@fallow-cli/beacon', () => ({
  createNodeBeacon: createNodeBeaconMock,
}));

vi.mock('@sva/server-runtime', () => ({
  createSdkLogger: createSdkLoggerMock,
  getWorkspaceContext: getWorkspaceContextMock,
  runWithoutWorkspaceContext: runWithoutWorkspaceContextMock,
  withRequestContext: withRequestContextMock,
}));

vi.mock('@sva/routing/server', () => ({
  dispatchAuthRouteRequest: dispatchAuthRouteRequestMock,
}));

vi.mock('#studio-ssf-admin-login-directory', () => ({
  dispatchStudioSsfAdminLoginDirectoryRequest: dispatchSsfAdminLoginDirectoryRequestMock,
}));

vi.mock('./lib/instance-provisioner-proxy.server', () => ({
  dispatchInstanceProvisionerRequest: dispatchInstanceProvisionerRequestMock,
}));

vi.mock('@sva/auth-runtime/server', () => ({
  dispatchSsfAdminLoginDirectoryRequest: dispatchSsfAdminLoginDirectoryRequestMock,
  ensureStudioJobWorkerStarted: ensurePluginOperationWorkerStartedMock,
  ensurePluginOperationWorkerStarted: ensurePluginOperationWorkerStartedMock,
  ensurePrivilegedStudioJobWorkerStarted: ensurePrivilegedStudioJobWorkerStartedMock,
}));

vi.mock('./lib/mainserver-news-api.server', () => ({
  dispatchMainserverNewsRequest: dispatchMainserverNewsRequestMock,
}));

vi.mock('./lib/mainserver-events-api.server', () => ({
  dispatchMainserverEventsRequest: dispatchMainserverEventsRequestMock,
}));

vi.mock('./lib/mainserver-poi-api.server', () => ({
  dispatchMainserverPoiRequest: dispatchMainserverPoiRequestMock,
}));

vi.mock('./lib/mainserver-surveys-api.server', () => ({
  dispatchMainserverSurveysRequest: dispatchMainserverSurveysRequestMock,
}));

vi.mock('./lib/mainserver-generic-items-api.server', () => ({
  dispatchMainserverGenericItemsRequest: dispatchMainserverGenericItemsRequestMock,
}));

vi.mock('./lib/mainserver-metadata-api.server', () => ({
  dispatchMainserverMetadataRequest: dispatchMainserverMetadataRequestMock,
}));

vi.mock('./lib/iam-content-list-api.server', () => ({
  dispatchAggregatedContentListRequest: dispatchAggregatedContentListRequestMock,
}));

vi.mock('./lib/map-geocoding-api.server', () => ({
  dispatchMapGeocodingRequest: dispatchMapGeocodingRequestMock,
}));

vi.mock('./lib/server-function-request-diagnostics.server', () => ({
  createServerFunctionRequestDiagnostics: createServerFunctionRequestDiagnosticsMock,
  normalizeServerFnBase: vi.fn(() => '/_server'),
  readServerFunctionResponseBodyForDiagnostics: readServerFunctionResponseBodyForDiagnosticsMock,
  resolveServerFunctionBranchDecision: resolveServerFunctionBranchDecisionMock,
}));

vi.mock('#studio-plugin-operation-runtime', () => ({
  registerStudioPluginOperationHandlers: registerStudioPluginOperationHandlersMock,
  startWasteEmailReminderProcessing: startWasteEmailReminderProcessingMock,
}));

vi.mock('./lib/plugin-server-runtime.server', () => ({
  createStudioPluginServerHandlerDispatcher: createStudioPluginServerHandlerDispatcherMock,
}));

vi.mock('./lib/plugin-activation-policy-bootstrap.server', () => ({
  ensurePluginActivationPoliciesConfigured: ensurePluginActivationPoliciesConfiguredMock,
  startPluginActivationPolicyFleetReconcileInBackground:
    startPluginActivationPolicyFleetReconcileInBackgroundMock,
}));

describe('server transport', () => {
  beforeEach(() => {
    vi.spyOn(process, 'once').mockImplementation((event, listener) => {
      if (event === 'SIGTERM' || event === 'SIGINT') {
        beaconSignalHandlers.set(event, listener as () => void);
        return process;
      }
      return processOnce(event, listener);
    });
    ensurePluginActivationPoliciesConfiguredMock.mockResolvedValue(undefined);
    getWorkspaceContextMock.mockReturnValue({ requestId: 'req-default' });
    runWithoutWorkspaceContextMock.mockImplementation((callback) => callback());
    withRequestContextMock.mockImplementation(async (_input, callback) => callback());
    dispatchPluginServerHandlerMock.mockResolvedValue(null);
    dispatchSsfAdminLoginDirectoryRequestMock.mockResolvedValue(null);
    createStudioPluginServerHandlerDispatcherMock.mockResolvedValue(
      dispatchPluginServerHandlerMock
    );
    dispatchInstanceProvisionerRequestMock.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    beaconSignalHandlers.clear();
    vi.unstubAllEnvs();
    vi.resetModules();
    createStartHandlerMock.mockReset();
    createNodeBeaconMock.mockReset();
    startBeaconMock.mockReset();
    stopBeaconMock.mockReset();
    createSdkLoggerMock.mockReset();
    dispatchAuthRouteRequestMock.mockReset();
    dispatchSsfAdminLoginDirectoryRequestMock.mockReset();
    dispatchPluginServerHandlerMock.mockReset();
    createStudioPluginServerHandlerDispatcherMock.mockReset();
    dispatchInstanceProvisionerRequestMock.mockReset();
    dispatchMainserverNewsRequestMock.mockReset();
    dispatchMainserverEventsRequestMock.mockReset();
    dispatchMainserverPoiRequestMock.mockReset();
    dispatchMainserverSurveysRequestMock.mockReset();
    dispatchMainserverGenericItemsRequestMock.mockReset();
    dispatchMainserverMetadataRequestMock.mockReset();
    dispatchAggregatedContentListRequestMock.mockReset();
    dispatchMapGeocodingRequestMock.mockReset();
    ensurePluginOperationWorkerStartedMock.mockReset();
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    ensurePrivilegedStudioJobWorkerStartedMock.mockReset();
    ensurePrivilegedStudioJobWorkerStartedMock.mockResolvedValue(undefined);
    getWorkspaceContextMock.mockReset();
    runWithoutWorkspaceContextMock.mockReset();
    withRequestContextMock.mockReset();
    createServerFunctionRequestDiagnosticsMock.mockReset();
    readServerFunctionResponseBodyForDiagnosticsMock.mockReset();
    resolveServerFunctionBranchDecisionMock.mockReset();
    registerStudioPluginOperationHandlersMock.mockReset();
    startWasteEmailReminderProcessingMock.mockReset();
    ensurePluginActivationPoliciesConfiguredMock.mockReset();
    startPluginActivationPolicyFleetReconcileInBackgroundMock.mockReset();
  });

  it('starts the server beacon only with a full server key', async () => {
    vi.stubEnv('SVA_PLUGIN_OPERATION_WORKER_ENABLED', 'false');
    vi.stubEnv('BEACON_API_KEY', 'fallow_pub_k1_browser_only');
    createStartHandlerMock.mockReturnValue(vi.fn());
    await import('./server');
    expect(createNodeBeaconMock).not.toHaveBeenCalled();

    vi.resetModules();
    vi.stubEnv('BEACON_API_KEY', 'fallow_live_k1_test_only');
    vi.stubEnv('SVA_DEPLOYMENT_ENVIRONMENT', 'production');
    await import('./server');
    expect(createNodeBeaconMock).not.toHaveBeenCalled();

    vi.resetModules();
    vi.stubEnv('SVA_DEPLOYMENT_ENVIRONMENT', 'staging');
    vi.stubEnv('GIT_SHA', '0123456789abcdef0123456789abcdef01234567');
    createNodeBeaconMock.mockReturnValue({ start: startBeaconMock, stop: stopBeaconMock });
    await import('./server');

    expect(createNodeBeaconMock).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: 'fallow_live_k1_test_only',
        endpoint: 'https://api.fallow.cloud',
        projectId: 'smart-village-solutions/sva-studio',
        commitSha: '0123456789abcdef0123456789abcdef01234567',
        coverageOrigin: 'unknown',
        environment: 'staging',
        runtimeSurface: 'server',
      })
    );
    expect(startBeaconMock).toHaveBeenCalledOnce();
    const beforeSend = createNodeBeaconMock.mock.calls.at(-1)?.[0].beforeSend;
    expect(beforeSend({ functions: [{ hitCount: 0 }, { hitCount: 2 }] })).toEqual({
      functions: [{ hitCount: 2 }],
    });
    expect(beforeSend({ functions: [{ hitCount: 0 }] })).toBeNull();
    expect(beaconSignalHandlers.has('SIGTERM')).toBe(true);
    expect(beaconSignalHandlers.has('SIGINT')).toBe(true);
  });

  it.each(['SIGTERM', 'SIGINT'])('drains the final Node period on %s', async (signal) => {
    vi.stubEnv('SVA_PLUGIN_OPERATION_WORKER_ENABLED', 'false');
    vi.stubEnv('SVA_DEPLOYMENT_ENVIRONMENT', 'staging');
    vi.stubEnv('BEACON_API_KEY', 'fallow_live_k1_test_only');
    createNodeBeaconMock.mockReturnValue({ start: startBeaconMock, stop: stopBeaconMock });
    stopBeaconMock.mockResolvedValue(undefined);
    createStartHandlerMock.mockReturnValue(vi.fn());
    await import('./server');

    beaconSignalHandlers.get(signal)?.();
    expect(stopBeaconMock).toHaveBeenCalledOnce();
  });

  it('bypasses auth requests before TanStack Start', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const startFetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchMainserverGenericItemsRequestMock.mockResolvedValue(null);
    dispatchMainserverMetadataRequestMock.mockResolvedValue(null);
    dispatchAggregatedContentListRequestMock.mockResolvedValue(null);
    dispatchMapGeocodingRequestMock.mockResolvedValue(null);
    const loginUrl = 'https://known.studio.example.org/auth/login';
    const location =
      'https://identity.example.org/realms/known/protocol/openid-connect/auth?redirect_uri=https%3A%2F%2Fknown.studio.example.org%2Fauth%2Fcallback';
    dispatchAuthRouteRequestMock.mockResolvedValue(
      new Response('auth', { status: 302, headers: { 'content-type': 'text/html', location } })
    );
    createStartHandlerMock.mockReturnValue(startFetch);

    const mod = await import('./server');
    const response = await mod.default.fetch(new Request(loginUrl));

    expect(registerStudioPluginOperationHandlersMock).toHaveBeenCalledTimes(1);
    await vi.waitFor(() =>
      expect(startPluginActivationPolicyFleetReconcileInBackgroundMock).toHaveBeenCalledOnce()
    );
    expect(startWasteEmailReminderProcessingMock).toHaveBeenCalledOnce();
    expect(registerStudioPluginOperationHandlersMock.mock.invocationCallOrder[0]).toBeLessThan(
      startPluginActivationPolicyFleetReconcileInBackgroundMock.mock.invocationCallOrder[0] ?? 0
    );
    expect(dispatchAuthRouteRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchAuthRouteRequestMock).toHaveBeenCalledWith(
      expect.objectContaining({ url: loginUrl })
    );
    expect(startFetch).not.toHaveBeenCalled();
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('content-security-policy')).toContain("frame-ancestors 'self'");
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(location);
    await expect(response.text()).resolves.toBe('auth');
  });

  it('dispatches declared plugin server routes before auth and TanStack Start', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const pluginResponse = new Response('plugin', { status: 200 });
    const startFetch = vi.fn().mockResolvedValue(new Response('start'));
    createStartHandlerMock.mockReturnValue(startFetch);
    dispatchPluginServerHandlerMock.mockResolvedValue(pluginResponse);

    const mod = await import('./server');
    const request = new Request('http://localhost:3000/api/v1/plugins/news/items');
    const response = await mod.default.fetch(request);

    expect(createStudioPluginServerHandlerDispatcherMock).toHaveBeenCalledTimes(1);
    expect(dispatchPluginServerHandlerMock).toHaveBeenCalledWith(request);
    expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
    expect(startFetch).not.toHaveBeenCalled();
    expect(response).toBe(pluginResponse);
  });

  it.each([
    { path: '/auth/login', status: 401 },
    { path: '/api/v1/iam/contents', status: 403 },
    { path: '/api/v1/mainserver/news', status: 500 },
    { path: '/api/v1/app-translations/translate', status: 429 },
    { path: '/api/v1/app-translations/translate', status: 503 },
    { path: '/api/v1/monitoring/client-errors', status: 400 },
  ])('keeps the native error body readable for $path ($status)', async ({ path, status }) => {
    const { finalizeProtectedApiResponse } = await import(
      './lib/server-entry-error-finalization.server'
    );
    const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
    const getLogger = vi.fn().mockResolvedValue(logger);
    const body = { error: { code: 'request_failed' } };
    const response = await finalizeProtectedApiResponse(
      new Request(`http://localhost:3000${path}`),
      Response.json(body, { status }),
      'req-stream',
      getLogger
    );

    expect(response.status).toBe(status);
    expect(response.headers.get('X-Request-Id')).toBe('req-stream');
    expect(response.body?.locked).toBe(false);
    await expect(response.json()).resolves.toEqual(body);
    if (path === '/api/v1/monitoring/client-errors') {
      expect(getLogger).not.toHaveBeenCalled();
    } else {
      expect(status >= 500 ? logger.error : logger.warn).toHaveBeenCalledWith(
        'Studio API request failed',
        expect.objectContaining({
          error_code: 'request_failed',
          http_status: status,
          route_template: path,
        })
      );
    }
  });

  it('correlates an otherwise unlogged 503 from the SSR handler', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
    createSdkLoggerMock.mockReturnValue(logger);
    createStartHandlerMock.mockReturnValue(
      vi.fn().mockResolvedValue(new Response('backend unavailable', { status: 503 }))
    );

    const mod = await import('./server');
    const response = await mod.default.fetch(
      new Request('https://known.studio.example.org/private-path?token=must-not-log')
    );

    expect(response.status).toBe(503);
    expect(response.headers.get('X-Request-Id')).toBe('req-default');
    await expect(response.text()).resolves.toBe('backend unavailable');
    expect(logger.error).toHaveBeenCalledExactlyOnceWith('Studio request failed', {
      event: 'studio.request.failed',
      operation: 'studio_request_failed',
      request_id: 'req-default',
      http_status: 503,
      host: 'known.studio.example.org',
      method: 'GET',
      phase: 'response',
    });
  });

  it('adds the request ID and one safe operational event to early protected API failures', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
    const pluginResponse = Response.json({ error: 'forbidden' }, { status: 403 });
    createSdkLoggerMock.mockReturnValue(logger);
    dispatchPluginServerHandlerMock.mockResolvedValue(pluginResponse);
    createStartHandlerMock.mockReturnValue(vi.fn());

    const mod = await import('./server');
    const response = await mod.default.fetch(
      new Request('http://localhost:3000/api/v1/iam/contents/secret-content-id?token=must-not-log')
    );

    expect(response.headers.get('X-Request-Id')).toBe('req-default');
    const failureEvents = logger.warn.mock.calls.filter(([, metadata]) =>
      (metadata as { event?: unknown }).event === 'studio.request.failed'
    );
    expect(failureEvents).toHaveLength(1);
    expect(logger.warn).toHaveBeenCalledWith(
      'Studio API request failed',
      expect.objectContaining({
        event: 'studio.request.failed',
        operation: 'studio_request_failed',
        request_id: 'req-default',
        http_status: 403,
        error_code: 'forbidden',
        route_template: '/api/v1/iam/contents/*',
        method: 'GET',
        phase: 'response',
      })
    );
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('must-not-log');
  });

  it('returns the same request ID and one final event for protected dispatch exceptions', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
    createSdkLoggerMock.mockReturnValue(logger);
    dispatchPluginServerHandlerMock.mockRejectedValue(new Error('private upstream detail'));
    createStartHandlerMock.mockReturnValue(vi.fn());

    const mod = await import('./server');
    const response = await mod.default.fetch(
      new Request('http://localhost:3000/api/v1/mainserver/news?secret=not-logged')
    );

    expect(response.status).toBe(500);
    expect(response.headers.get('X-Request-Id')).toBe('req-default');
    await expect(response.json()).resolves.toMatchObject({
      error: { code: 'internal_error' },
      requestId: 'req-default',
    });
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      'Studio API request failed',
      expect.objectContaining({
        request_id: 'req-default',
        http_status: 500,
        error_code: 'internal_error',
        phase: 'dispatch',
      })
    );
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('private upstream detail');
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('secret=not-logged');
  });

  it('logs only allowlisted credential reason codes from protected error responses', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() };
    createSdkLoggerMock.mockReturnValue(logger);
    dispatchPluginServerHandlerMock.mockResolvedValue(
      Response.json(
        {
          error: 'organization_mainserver_credentials_missing',
          details: { reasonCode: 'partial_credentials', apiSecret: 'never-log-this' },
        },
        { status: 409 }
      )
    );
    createStartHandlerMock.mockReturnValue(vi.fn());

    const mod = await import('./server');
    await mod.default.fetch(new Request('http://localhost:3000/api/v1/mainserver/events'));

    expect(logger.warn).toHaveBeenCalledWith(
      'Studio API request failed',
      expect.objectContaining({
        error_code: 'organization_mainserver_credentials_missing',
        reason_code: 'partial_credentials',
      })
    );
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('never-log-this');
  });

  it('dispatches declared Waste domain paths through the plugin snapshot', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const pluginResponse = new Response('waste', { status: 200 });
    const startFetch = vi.fn().mockResolvedValue(new Response('start'));
    createStartHandlerMock.mockReturnValue(startFetch);
    dispatchPluginServerHandlerMock.mockResolvedValue(pluginResponse);

    const mod = await import('./server');
    const request = new Request('http://localhost:3000/api/v1/waste-management/tours/tour-1');
    const response = await mod.default.fetch(request);

    expect(dispatchPluginServerHandlerMock).toHaveBeenCalledWith(request);
    expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
    expect(startFetch).not.toHaveBeenCalled();
    expect(response).toBe(pluginResponse);
  });

  it('dispatches internal SSF runtime configuration before auth and TanStack Start', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const pluginResponse = new Response('plugin', { status: 200 });
    const startFetch = vi.fn().mockResolvedValue(new Response('start'));
    createStartHandlerMock.mockReturnValue(startFetch);
    dispatchPluginServerHandlerMock.mockResolvedValue(pluginResponse);

    const mod = await import('./server');
    const request = new Request(
      'http://localhost:3000/internal/plugins/ssf/v1/runtime-configuration'
    );
    const response = await mod.default.fetch(request);

    expect(dispatchPluginServerHandlerMock).toHaveBeenCalledWith(request);
    expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
    expect(startFetch).not.toHaveBeenCalled();
    expect(response).toBe(pluginResponse);
  }, 10_000);

  it('dispatches the SSF directory without constructing the tenant plugin dispatcher', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SVA_PLUGIN_OPERATION_WORKER_ENABLED', 'false');
    const directoryResponse = Response.json({ tenants: [] });
    const startFetch = vi.fn().mockResolvedValue(new Response('start'));
    createStartHandlerMock.mockReturnValue(startFetch);
    dispatchSsfAdminLoginDirectoryRequestMock.mockResolvedValue(directoryResponse);
    ensurePluginActivationPoliciesConfiguredMock.mockRejectedValue(
      new Error('broken plugin catalog')
    );
    createStudioPluginServerHandlerDispatcherMock.mockRejectedValue(
      new Error('broken tenant plugin')
    );

    const mod = await import('./server');
    const request = new Request(
      'http://localhost:3000/internal/plugins/ssf/v1/admin-login-tenants'
    );
    const response = await mod.default.fetch(request);

    expect(dispatchSsfAdminLoginDirectoryRequestMock).toHaveBeenCalledWith(request);
    expect(ensurePluginActivationPoliciesConfiguredMock).not.toHaveBeenCalled();
    expect(createStudioPluginServerHandlerDispatcherMock).not.toHaveBeenCalled();
    expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
    expect(startFetch).not.toHaveBeenCalled();
    expect(response).toBe(directoryResponse);
  }, 10_000);

  it.each(
    ['runtime-configuration', 'admin-login-tenants'].flatMap((endpoint) =>
      ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto'].map((header) => ({
        endpoint,
        header,
      }))
    )
  )(
    'rejects internal SSF $endpoint through an ingress carrying $header',
    async ({ endpoint, header }) => {
      const startFetch = vi.fn();
      createStartHandlerMock.mockReturnValue(startFetch);
      const mod = await import('./server');
      const response = await mod.default.fetch(
        new Request(`http://localhost:3000/internal/plugins/ssf/v1/${endpoint}`, {
          headers: { [header]: 'public-ingress' },
        })
      );
      expect(response.status).toBe(404);
      expect(dispatchPluginServerHandlerMock).not.toHaveBeenCalled();
      expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
      expect(startFetch).not.toHaveBeenCalled();
    }
  );

  it('bypasses mainserver news requests before auth routing', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const startFetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(new Response('news', { status: 200 }));
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchMainserverGenericItemsRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);

    const mod = await import('./server');
    const response = await mod.default.fetch(
      new Request('http://localhost:3000/api/v1/mainserver/news')
    );

    expect(dispatchMainserverNewsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
    expect(startFetch).not.toHaveBeenCalled();
    await expect(response.text()).resolves.toBe('news');
  });

  it('bypasses Mainserver capability requests before content and auth routing', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const startFetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchMainserverGenericItemsRequestMock.mockResolvedValue(null);
    dispatchMainserverMetadataRequestMock.mockResolvedValue(
      Response.json({ data: { enabledActions: ['surveys.create'] } })
    );
    createStartHandlerMock.mockReturnValue(startFetch);

    const mod = await import('./server');
    const response = await mod.default.fetch(
      new Request('http://localhost:3000/api/v1/mainserver/mutation-capabilities')
    );

    expect(dispatchMainserverMetadataRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
    expect(startFetch).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual({
      data: { enabledActions: ['surveys.create'] },
    });
  });

  it('bypasses mainserver events requests before poi and auth routing', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const startFetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(new Response('events', { status: 200 }));
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchMainserverGenericItemsRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);

    const mod = await import('./server');
    const response = await mod.default.fetch(
      new Request('http://localhost:3000/api/v1/mainserver/events')
    );

    expect(dispatchMainserverNewsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverEventsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverPoiRequestMock).not.toHaveBeenCalled();
    expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
    expect(startFetch).not.toHaveBeenCalled();
    await expect(response.text()).resolves.toBe('events');
  });

  it('bypasses mainserver poi requests before auth routing', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const startFetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(new Response('poi', { status: 200 }));
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchMainserverGenericItemsRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);

    const mod = await import('./server');
    const response = await mod.default.fetch(
      new Request('http://localhost:3000/api/v1/mainserver/poi')
    );

    expect(dispatchMainserverNewsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverEventsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverPoiRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
    expect(startFetch).not.toHaveBeenCalled();
    await expect(response.text()).resolves.toBe('poi');
  });

  it('bypasses mainserver surveys requests before auth routing', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const startFetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(
      new Response('surveys', { status: 200 })
    );
    dispatchMainserverGenericItemsRequestMock.mockResolvedValue(null);
    dispatchMainserverMetadataRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);

    const mod = await import('./server');
    const response = await mod.default.fetch(
      new Request('http://localhost:3000/api/v1/mainserver/surveys')
    );

    expect(dispatchMainserverNewsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverEventsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverPoiRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverSurveysRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverGenericItemsRequestMock).not.toHaveBeenCalled();
    expect(dispatchMainserverMetadataRequestMock).not.toHaveBeenCalled();
    expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
    expect(startFetch).not.toHaveBeenCalled();
    await expect(response.text()).resolves.toBe('surveys');
  });

  it('bypasses mainserver generic item requests before auth routing', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const startFetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchMainserverGenericItemsRequestMock.mockResolvedValue(
      new Response('generic-items', { status: 200 })
    );
    dispatchMainserverMetadataRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);

    const mod = await import('./server');
    const response = await mod.default.fetch(
      new Request('http://localhost:3000/api/v1/mainserver/generic-items')
    );

    expect(dispatchMainserverNewsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverEventsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverPoiRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverSurveysRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverGenericItemsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverMetadataRequestMock).not.toHaveBeenCalled();
    expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
    expect(startFetch).not.toHaveBeenCalled();
    await expect(response.text()).resolves.toBe('generic-items');
  });

  it('bypasses mainserver categories requests before auth routing', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const startFetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchMainserverGenericItemsRequestMock.mockResolvedValue(null);
    dispatchMainserverMetadataRequestMock.mockResolvedValue(
      new Response('categories', { status: 200 })
    );
    dispatchAggregatedContentListRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);

    const mod = await import('./server');
    const response = await mod.default.fetch(
      new Request('http://localhost:3000/api/v1/mainserver/categories')
    );

    expect(dispatchMainserverNewsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverEventsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverPoiRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverSurveysRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverGenericItemsRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchMainserverMetadataRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchAggregatedContentListRequestMock).not.toHaveBeenCalled();
    expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
    expect(startFetch).not.toHaveBeenCalled();
    await expect(response.text()).resolves.toBe('categories');
  });

  it('bypasses map geocoding requests before auth routing', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const startFetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchMainserverGenericItemsRequestMock.mockResolvedValue(null);
    dispatchMainserverMetadataRequestMock.mockResolvedValue(null);
    dispatchAggregatedContentListRequestMock
      .mockResolvedValueOnce(new Response('contents', { status: 200 }))
      .mockResolvedValueOnce(null);
    dispatchMapGeocodingRequestMock.mockResolvedValue(new Response('map', { status: 200 }));
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);

    const mod = await import('./server');
    const aggregatedResponse = await mod.default.fetch(
      new Request(
        'http://localhost:3000/api/v1/iam/contents?page=1&pageSize=25&visibleType=news.article'
      )
    );
    const response = await mod.default.fetch(
      new Request('http://localhost:3000/api/v1/iam/map-geocoding/config')
    );

    expect(dispatchAggregatedContentListRequestMock).toHaveBeenCalledTimes(2);
    await expect(aggregatedResponse.text()).resolves.toBe('contents');
    expect(dispatchMainserverNewsRequestMock).toHaveBeenCalledTimes(2);
    expect(dispatchMainserverEventsRequestMock).toHaveBeenCalledTimes(2);
    expect(dispatchMainserverPoiRequestMock).toHaveBeenCalledTimes(2);
    expect(dispatchMainserverSurveysRequestMock).toHaveBeenCalledTimes(2);
    expect(dispatchMainserverGenericItemsRequestMock).toHaveBeenCalledTimes(2);
    expect(dispatchMainserverMetadataRequestMock).toHaveBeenCalledTimes(2);
    expect(dispatchMapGeocodingRequestMock).toHaveBeenCalledTimes(1);
    expect(dispatchAuthRouteRequestMock).not.toHaveBeenCalled();
    expect(startFetch).not.toHaveBeenCalled();
    await expect(response.text()).resolves.toBe('map');
  });

  it('bypasses diagnostics for non server-function requests in development', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    const startFetch = vi.fn().mockResolvedValue(new Response('plain', { status: 200 }));
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);
    withRequestContextMock.mockImplementation(async (_input, callback) => callback());
    getWorkspaceContextMock.mockReturnValue({ requestId: 'req-non-server' });
    createSdkLoggerMock.mockReturnValue({ info: vi.fn() });
    createServerFunctionRequestDiagnosticsMock.mockReturnValue({
      isServerFnRequest: false,
      requestId: 'req-non-server',
    });

    const mod = await import('./server');
    const response = await mod.default.fetch(new Request('http://localhost:3000/admin/users'));

    expect(withRequestContextMock).toHaveBeenCalledTimes(1);
    expect(startFetch).toHaveBeenCalledTimes(1);
    expect(createSdkLoggerMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ component: 'server-function-transport' })
    );
    await expect(response.text()).resolves.toBe('plain');
  });

  it('refreshes development handlers and rechecks the idempotent worker controller', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    const startFetch = vi.fn().mockResolvedValue(new Response('plain', { status: 200 }));
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchMainserverMetadataRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);
    withRequestContextMock.mockImplementation(async (_input, callback) => callback());
    getWorkspaceContextMock.mockReturnValue({ requestId: 'req-refresh' });
    createSdkLoggerMock.mockReturnValue({ info: vi.fn() });
    createServerFunctionRequestDiagnosticsMock.mockReturnValue({
      isServerFnRequest: false,
      requestId: 'req-refresh',
    });

    const mod = await import('./server');

    await mod.default.fetch(new Request('http://localhost:3000/admin/users'));
    await Promise.resolve();
    const registrationCountAfterFirstRequest =
      registerStudioPluginOperationHandlersMock.mock.calls.length;
    await mod.default.fetch(new Request('http://localhost:3000/admin/users?page=2'));
    await Promise.resolve();

    expect(registrationCountAfterFirstRequest).toBeGreaterThanOrEqual(1);
    expect(registerStudioPluginOperationHandlersMock.mock.calls.length).toBeGreaterThan(
      registrationCountAfterFirstRequest
    );
    expect(ensurePluginOperationWorkerStartedMock).toHaveBeenCalledTimes(2);
    expect(startFetch).toHaveBeenCalledTimes(2);
  });

  it('logs routed server-function requests in development', async () => {
    vi.stubEnv('NODE_ENV', 'development');

    const startFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: false }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      })
    );
    ensurePluginOperationWorkerStartedMock.mockResolvedValue(undefined);
    const logger = { error: vi.fn(), info: vi.fn() };
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);
    createSdkLoggerMock.mockReturnValue(logger);
    getWorkspaceContextMock.mockReturnValue({ requestId: 'req-server-fn' });
    withRequestContextMock.mockImplementation(async (_input, callback) => callback());
    createServerFunctionRequestDiagnosticsMock.mockReturnValue({
      isServerFnRequest: true,
      requestId: 'req-server-fn',
      method: 'POST',
      path: '/_server/demo',
      serverFnBase: '/_server',
      accept: 'application/json',
      contentType: 'application/json',
    });
    readServerFunctionResponseBodyForDiagnosticsMock.mockResolvedValue('{"ok":false}');
    resolveServerFunctionBranchDecisionMock.mockReturnValue('html_router_fallback');

    const mod = await import('./server');
    const response = await mod.default.fetch(
      new Request('http://localhost:3000/_server/demo', { method: 'POST' })
    );

    expect(logger.info).toHaveBeenNthCalledWith(
      1,
      'Server function request received',
      expect.objectContaining({ request_id: 'req-server-fn', path: '/_server/demo' })
    );
    expect(logger.info).toHaveBeenNthCalledWith(
      2,
      'Server function request routed',
      expect.objectContaining({ branch_decision: 'html_router_fallback', http_status: 500 })
    );
    await expect(response.json()).resolves.toEqual({ ok: false });
  });

  it('delegates in production within request context without server-function diagnostics', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SVA_SERVER_ENTRY_DEBUG', 'true');

    const startFetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const logger = { error: vi.fn(), info: vi.fn() };
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);
    createSdkLoggerMock.mockReturnValue(logger);

    const mod = await import('./server');
    const response = await mod.default.fetch(new Request('http://localhost:3000/admin/users'));

    expect(startFetch).toHaveBeenCalledTimes(1);
    expect(withRequestContextMock).toHaveBeenCalledOnce();
    expect(withRequestContextMock).toHaveBeenCalledWith(
      expect.objectContaining({ fallbackWorkspaceId: 'platform' }),
      expect.any(Function)
    );
    expect(createServerFunctionRequestDiagnosticsMock).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenNthCalledWith(
      1,
      'Server entry request received',
      expect.objectContaining({ path: '/admin/users' })
    );
    expect(logger.info).toHaveBeenNthCalledWith(
      2,
      'Server entry delegated to start handler',
      expect.objectContaining({ diagnostics_enabled: false })
    );
    expect(logger.info).toHaveBeenNthCalledWith(
      3,
      'Server entry response completed',
      expect.objectContaining({ diagnostics_enabled: false, status: 204 })
    );
    await expect(response.text()).resolves.toBe('');
  });

  it('establishes request context before mainserver and auth dispatch', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    let activeRequestContext = false;
    const observedContextStates: boolean[] = [];

    runWithoutWorkspaceContextMock.mockImplementation((callback) => callback());
    withRequestContextMock.mockImplementation(async (_input, callback) => {
      activeRequestContext = true;
      try {
        return await callback();
      } finally {
        activeRequestContext = false;
      }
    });
    dispatchMainserverNewsRequestMock.mockImplementation(async () => {
      observedContextStates.push(activeRequestContext);
      return null;
    });
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchMainserverGenericItemsRequestMock.mockResolvedValue(null);
    dispatchMainserverMetadataRequestMock.mockResolvedValue(null);
    dispatchAggregatedContentListRequestMock.mockResolvedValue(null);
    dispatchMapGeocodingRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockImplementation(async () => {
      observedContextStates.push(activeRequestContext);
      return new Response('auth');
    });
    createStartHandlerMock.mockReturnValue(vi.fn());

    const mod = await import('./server');
    await mod.default.fetch(new Request('http://localhost:3000/auth/login'));

    expect(observedContextStates).toEqual([true, true]);
  });

  it('starts independent worker bootstrap through the detached context boundary', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    dispatchMainserverNewsRequestMock.mockResolvedValue(new Response('news'));
    createStartHandlerMock.mockReturnValue(vi.fn());

    const mod = await import('./server');
    await mod.default.fetch(new Request('http://localhost:3000/api/mainserver/news'));

    expect(runWithoutWorkspaceContextMock).toHaveBeenCalledOnce();
    expect(runWithoutWorkspaceContextMock).toHaveBeenCalledWith(expect.any(Function));
  });

  it('logs debug completion for non-server-function requests in development', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('SVA_SERVER_ENTRY_DEBUG', 'true');

    const startFetch = vi.fn().mockResolvedValue(new Response('plain', { status: 202 }));
    const logger = { info: vi.fn() };
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);
    withRequestContextMock.mockImplementation(async (_input, callback) => callback());
    getWorkspaceContextMock.mockReturnValue({ requestId: null });
    createSdkLoggerMock.mockReturnValue(logger);
    createServerFunctionRequestDiagnosticsMock.mockReturnValue({
      isServerFnRequest: false,
      requestId: 'unknown',
    });

    const mod = await import('./server');
    const response = await mod.default.fetch(new Request('http://localhost:3000/admin/groups'));

    expect(createServerFunctionRequestDiagnosticsMock).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: 'unknown' })
    );
    expect(logger.info).toHaveBeenNthCalledWith(
      1,
      'Server entry request received',
      expect.objectContaining({ path: '/admin/groups' })
    );
    expect(logger.info).toHaveBeenNthCalledWith(
      2,
      'Server entry delegated to start handler',
      expect.objectContaining({ diagnostics_enabled: true, server_fn_request: false })
    );
    expect(logger.info).toHaveBeenNthCalledWith(
      3,
      'Server entry response completed',
      expect.objectContaining({ diagnostics_enabled: true, server_fn_request: false, status: 202 })
    );
    await expect(response.text()).resolves.toBe('plain');
  });

  it('does not block request handling on plugin worker bootstrap', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const startFetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    ensurePluginOperationWorkerStartedMock.mockImplementation(() => new Promise(() => undefined));
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);

    const mod = await import('./server');
    const responsePromise = mod.default.fetch(new Request('http://localhost:3000/admin/users'));

    await expect(responsePromise).resolves.toBeInstanceOf(Response);
    expect(startFetch).toHaveBeenCalledTimes(1);
  });

  it('starts only the privileged worker lane during provisioner process bootstrap', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SVA_PLUGIN_OPERATION_WORKER_LANE', 'privileged');
    let resolveActivationPolicies: (() => void) | undefined;
    ensurePluginActivationPoliciesConfiguredMock.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveActivationPolicies = resolve;
        })
    );
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(vi.fn().mockResolvedValue(new Response('ok')));

    await import('./server');
    await vi.waitFor(() => {
      expect(ensurePluginActivationPoliciesConfiguredMock).toHaveBeenCalledOnce();
    });
    expect(ensurePrivilegedStudioJobWorkerStartedMock).not.toHaveBeenCalled();

    resolveActivationPolicies?.();
    await vi.waitFor(() => {
      expect(ensurePrivilegedStudioJobWorkerStartedMock).toHaveBeenCalledOnce();
    });
    expect(ensurePluginOperationWorkerStartedMock).not.toHaveBeenCalled();
    expect(startPluginActivationPolicyFleetReconcileInBackgroundMock).not.toHaveBeenCalled();
    expect(startWasteEmailReminderProcessingMock).not.toHaveBeenCalled();
  });

  it('exits with an error after a terminal worker failure', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(vi.fn().mockResolvedValue(new Response('ok')));

    await import('./server');
    await vi.waitFor(() => expect(ensurePluginOperationWorkerStartedMock).toHaveBeenCalledOnce());
    const options = ensurePluginOperationWorkerStartedMock.mock.calls[0]?.[0] as
      | {
          onTerminalFailure?: (failure: { error: unknown; lane: string }) => void;
        }
      | undefined;

    expect(options?.onTerminalFailure).toBeTypeOf('function');
    options?.onTerminalFailure?.({ error: new Error('worker crashed'), lane: 'default' });

    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
  });

  it('waits for plugin operation handlers before dispatching auth routes', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    let resolveHandlerRegistration: (() => void) | undefined;
    const handlerRegistrationPromise = new Promise<void>((resolve) => {
      resolveHandlerRegistration = resolve;
    });
    const authResponse = new Response('auth', { status: 200 });

    registerStudioPluginOperationHandlersMock.mockImplementation(() => handlerRegistrationPromise);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(authResponse);
    createStartHandlerMock.mockReturnValue(
      vi.fn().mockResolvedValue(new Response('start', { status: 200 }))
    );

    const mod = await import('./server');
    const responsePromise = mod.default.fetch(
      new Request('http://localhost:3000/api/v1/plugin-operations/jobs')
    );

    const requestStateBeforeRegistration = await Promise.race([
      Promise.resolve(responsePromise).then(() => 'resolved'),
      new Promise<'pending'>((resolve) => {
        setTimeout(() => resolve('pending'), 0);
      }),
    ]);

    expect(requestStateBeforeRegistration).toBe('pending');

    resolveHandlerRegistration?.();

    await expect(responsePromise).resolves.toBe(authResponse);
    expect(dispatchAuthRouteRequestMock).toHaveBeenCalledTimes(1);
  });

  it('waits for lifecycle handlers but does not start a local worker when the lane is disabled', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SVA_PLUGIN_OPERATION_WORKER_ENABLED', 'false');

    let resolveHandlerRegistration: (() => void) | undefined;
    const handlerRegistrationPromise = new Promise<void>((resolve) => {
      resolveHandlerRegistration = resolve;
    });
    const authResponse = new Response('auth', { status: 200 });

    const startFetch = vi.fn().mockResolvedValue(new Response('start', { status: 200 }));
    registerStudioPluginOperationHandlersMock.mockImplementation(() => handlerRegistrationPromise);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(authResponse);
    createStartHandlerMock.mockReturnValue(startFetch);

    const mod = await import('./server');
    const responsePromise = mod.default.fetch(
      new Request('http://localhost:3000/api/v1/plugin-operations/jobs')
    );

    await vi.waitFor(() => expect(dispatchMapGeocodingRequestMock).toHaveBeenCalledOnce());
    const authDispatchedBeforeRegistration = await vi
      .waitFor(() => expect(dispatchAuthRouteRequestMock).toHaveBeenCalledOnce(), { timeout: 250 })
      .then(
        () => true,
        () => false
      );
    expect(authDispatchedBeforeRegistration).toBe(false);

    resolveHandlerRegistration?.();

    await expect(responsePromise).resolves.toBe(authResponse);
    expect(ensurePluginOperationWorkerStartedMock).not.toHaveBeenCalled();
    expect(registerStudioPluginOperationHandlersMock).toHaveBeenCalledOnce();
    expect(startPluginActivationPolicyFleetReconcileInBackgroundMock).toHaveBeenCalledOnce();
  });

  it('retries plugin operation handler registration after a transient import-time failure', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const startFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('first', { status: 200 }))
      .mockResolvedValueOnce(new Response('second', { status: 200 }));
    const logger = { error: vi.fn(), info: vi.fn() };
    const registrationError = new Error('missing runtime requirement');

    registerStudioPluginOperationHandlersMock
      .mockRejectedValueOnce(registrationError)
      .mockResolvedValueOnce(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);
    createSdkLoggerMock.mockReturnValue(logger);

    const mod = await import('./server');

    const firstResponse = await mod.default.fetch(new Request('http://localhost:3000/admin/users'));
    const secondResponse = await mod.default.fetch(
      new Request('http://localhost:3000/admin/groups')
    );

    await expect(firstResponse.text()).resolves.toBe('first');
    await expect(secondResponse.text()).resolves.toBe('second');
    expect(registerStudioPluginOperationHandlersMock).toHaveBeenCalledTimes(2);
    expect(ensurePluginOperationWorkerStartedMock).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      'Plugin worker bootstrap failed',
      expect.objectContaining({
        operation: 'plugin_operation_worker_bootstrap',
        error: 'missing runtime requirement',
      })
    );
  });

  it('retries worker bootstrap after a transient startup failure and logs the failure', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    const startFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('first', { status: 200 }))
      .mockResolvedValueOnce(new Response('second', { status: 200 }));
    const logger = { error: vi.fn(), info: vi.fn() };
    const bootstrapError = new Error('database unavailable');
    ensurePluginOperationWorkerStartedMock
      .mockRejectedValueOnce(bootstrapError)
      .mockResolvedValueOnce(undefined);
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(startFetch);
    createSdkLoggerMock.mockReturnValue(logger);

    const mod = await import('./server');

    const firstResponse = await mod.default.fetch(new Request('http://localhost:3000/admin/users'));
    const secondResponse = await mod.default.fetch(
      new Request('http://localhost:3000/admin/groups')
    );

    await expect(firstResponse.text()).resolves.toBe('first');
    await expect(secondResponse.text()).resolves.toBe('second');
    expect(ensurePluginOperationWorkerStartedMock).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledWith(
      'Plugin worker bootstrap failed',
      expect.objectContaining({
        operation: 'plugin_operation_worker_bootstrap',
        error: 'database unavailable',
      })
    );
  });

  it('rechecks the worker controller after a completed bootstrap', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    dispatchMainserverNewsRequestMock.mockResolvedValue(null);
    dispatchMainserverEventsRequestMock.mockResolvedValue(null);
    dispatchMainserverPoiRequestMock.mockResolvedValue(null);
    dispatchMainserverSurveysRequestMock.mockResolvedValue(null);
    dispatchAuthRouteRequestMock.mockResolvedValue(null);
    createStartHandlerMock.mockReturnValue(vi.fn().mockResolvedValue(new Response('ok')));

    const mod = await import('./server');
    await mod.default.fetch(new Request('http://localhost:3000/health/live'));
    await vi.waitFor(() => {
      expect(ensurePluginOperationWorkerStartedMock).toHaveBeenCalledOnce();
    });

    await mod.default.fetch(new Request('http://localhost:3000/health/ready'));
    await vi.waitFor(() => {
      expect(ensurePluginOperationWorkerStartedMock).toHaveBeenCalledTimes(2);
    });
  });
});
