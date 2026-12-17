import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  query: vi.fn(),
  url: vi.fn(),
  credentials: vi.fn(),
  providerStatus: vi.fn(),
  permissions: vi.fn(),
  authorize: vi.fn(),
  roles: vi.fn(),
}));
vi.mock('@sva/iam-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/iam-core')>()),
  evaluateAuthorizeDecision: state.authorize,
}));
vi.mock('./iam-authorization/permission-store.queries.js', () => ({
  loadPermissionsWithClient: state.permissions,
}));
vi.mock('./effective-session-roles.js', () => ({
  loadPersistedEffectiveRoleNames: state.roles,
}));
vi.mock('./mainserver-effective-credentials.js', () => ({
  readEffectiveSvaMainserverCredentialsWithStatus: state.credentials,
}));
vi.mock('@sva/data-repositories/server', () => ({
  loadDefaultExternalInterfaceRecord: state.load,
  saveMainserverTranslationServiceBinding: state.save,
}));
vi.mock('./db.js', () => ({
  withIamAppDb: (work: (client: unknown) => unknown) => work({ query: state.query }),
}));
vi.mock('./app-translations-deepl.js', () => ({
  getDeepLSetupStatus: state.providerStatus,
}));
vi.mock('./upstream-url-validation.js', () => ({ normalizePublicUpstreamUrl: state.url }));
import { Client } from 'pg';
import type { StudioJobExecutionHandlerContext } from './plugin-operations/types.js';
import {
  canSynchronizeAppTranslationNews,
  reconcileAppTranslationServiceBinding,
  readAppTranslationServiceBinding,
  synchronizeAppTranslationNews,
} from './app-translations-binding.js';
import { assertPersonalAppTranslationReactivationAllowed } from './app-translations-setup-credentials.js';
const context = () =>
  ({
    job: { id: '11111111-1111-4111-8111-111111111111', instanceId: 'de-town' },
    tenantLifecycle: { operation: 'provision', generation: 1 },
  }) as StudioJobExecutionHandlerContext;
const binding = {
  issuer: 'https://identity.example/realms/demo',
  audience: 'sva-studio-app-translations',
  clientId: 'main',
  subject: 'service-subject',
};
const metadata = () => ({
  schemaVersion: 1,
  instanceId: 'de-town',
  studioUrl: 'https://de-town.studio.example/api/v1/app-translations/translate',
  binding,
});
let connection: {
  id: string;
  instanceId: string;
  enabled: boolean;
  publicConfig: Record<string, unknown>;
};
let fetcher: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('SVA_PUBLIC_BASE_URL', 'https://studio.example');
  connection = {
    id: 'main',
    instanceId: 'de-town',
    enabled: true,
    publicConfig: {
      graphqlBaseUrl: 'https://town.main.example/graphql',
      oauthTokenUrl: 'https://town.main.example/oauth/token',
    },
  };
  state.providerStatus.mockReturnValue({ ready: false, selectedLocales: [] });
  state.load.mockImplementation(async (_, type) => {
    if (type === 'sva_mainserver') return connection;
    if (type !== 'deepl') return null;
    const status = state.providerStatus();
    return {
      id: 'deepl',
      typeKey: 'deepl',
      publicConfig: {
        revision: '1',
        credentialRevision: '1',
        plan: 'pro',
        englishVariant: 'en-GB',
        selectedLocales: status.selectedLocales,
        availableLanguages: [],
      },
    };
  });
  state.query.mockResolvedValue({
    rows: [
      { primary_hostname: 'de-town.studio.example', generation: '1', assignment_revision: '123' },
    ],
  });
  state.url.mockImplementation(async (url: string) => url);
  state.save.mockResolvedValue(true);
  state.credentials.mockResolvedValue({ status: 'missing_credentials' });
  fetcher = vi.fn().mockImplementation(async () => Response.json(metadata()));
  vi.stubGlobal('fetch', fetcher);
});
it('discovers only from the registered Mainserver and saves the confirmed binding', async () => {
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(true);
  expect(fetcher).toHaveBeenCalledWith(
    'https://town.main.example/api/v1/app_translations/service_identity',
    expect.objectContaining({ redirect: 'error', signal: expect.any(AbortSignal) })
  );
  expect(state.save).toHaveBeenCalledWith(
    expect.objectContaining({
      connection,
      binding,
      generation: '1',
      hostname: 'de-town.studio.example',
    })
  );
});
it.each([
  'instance',
  'destination',
  'audience',
  'secret',
  'http',
  'oversize',
  'unavailable',
  'private',
  'private-issuer',
  'conflict',
])('does not authorize invalid or conflicting discovery: %s', async (change) => {
  const data = metadata();
  if (change === 'instance') data.instanceId = 'de-other';
  if (change === 'destination')
    data.studioUrl = 'https://other.studio.example/api/v1/app-translations/translate';
  if (change === 'audience') data.binding = { ...binding, audience: 'account' };
  if (change === 'secret') Object.assign(data, { access_token: 'not-accepted' });
  if (change === 'http') data.binding = { ...binding, issuer: 'http://identity.example' };
  if (change === 'conflict')
    connection.publicConfig.translationService = { ...binding, subject: 'manual-other' };
  if (change === 'private') state.url.mockResolvedValue(null);
  if (change === 'private-issuer')
    state.url.mockImplementation(async (url: string) => (url === binding.issuer ? null : url));
  fetcher.mockImplementation(async () =>
    change === 'oversize'
      ? new Response('x'.repeat(8193))
      : change === 'unavailable'
        ? new Response('', { status: 503 })
        : Response.json(data)
  );
  const reportFailure = vi.fn();
  expect(await reconcileAppTranslationServiceBinding(context(), reportFailure)).toBe(false);
  if (change === 'conflict')
    expect(reportFailure).toHaveBeenCalledExactlyOnceWith('binding_mismatch');
  expect(state.save).not.toHaveBeenCalled();
});
it('accepts the former Studio Staging identity only for the Demo transfer to Studio Dev', async () => {
  vi.stubEnv('SVA_DEPLOYMENT_ENVIRONMENT', 'development');
  vi.stubEnv('SVA_PUBLIC_BASE_URL', 'https://studio-dev.smart-village.app');
  state.query.mockResolvedValue({
    rows: [
      {
        primary_hostname: 'demo.studio-dev.smart-village.app',
        generation: '1',
        assignment_revision: '123',
      },
    ],
  });
  const demo = { ...context(), job: { ...context().job, instanceId: 'demo' } };
  connection.instanceId = 'demo';
  fetcher.mockImplementation(async () =>
    Response.json({
      ...metadata(),
      instanceId: 'demo',
      studioUrl: 'https://studio-staging.smart-village.app/api/v1/app-translations/translate',
    })
  );
  expect(await reconcileAppTranslationServiceBinding(demo)).toBe(true);
  vi.stubEnv('SVA_DEPLOYMENT_ENVIRONMENT', 'staging');
  expect(await reconcileAppTranslationServiceBinding(demo)).toBe(false);
});

const interruptedResponseBody = () =>
  new ReadableStream({
    start(controller) {
      controller.error(new TypeError('terminated'));
    },
  });

const configureDemoBinding = () => {
  const devGateway = 'https://studio-dev.smart-village.app/api/v1/app-translations/translate';
  vi.stubEnv('SVA_DEPLOYMENT_ENVIRONMENT', 'development');
  vi.stubEnv('SVA_PUBLIC_BASE_URL', 'https://studio-dev.smart-village.app');
  const job = context();
  Object.assign(job.job, { instanceId: 'demo' });
  Object.assign(job.tenantLifecycle!, { operation: 'reconcile' });
  connection.instanceId = 'demo';
  const identity = { ...metadata(), instanceId: 'demo', studioUrl: devGateway };
  state.query.mockImplementation(async (sql: string) => ({
    rows: sql.includes('organization_mainserver_credentials')
      ? [{ organization_id: 'technical-org' }]
      : [
          {
            primary_hostname: 'demo.studio-dev.smart-village.app',
            generation: '1',
            assignment_revision: '123',
          },
        ],
  }));
  state.credentials.mockResolvedValue({
    status: 'ok',
    source: 'organization',
    credentials: { apiKey: 'technical-client', apiSecret: 'technical-secret' },
  });
  state.save.mockImplementation(async () => {
    connection.publicConfig.translationService = binding;
    return true;
  });
  const stagingIdentity = {
    ...identity,
    studioUrl: 'https://studio-staging.smart-village.app/api/v1/app-translations/translate',
  };
  return { job, identity, stagingIdentity };
};

it.each([
  { discoveryStatus: 200, setupStatus: null },
  { discoveryStatus: 404, setupStatus: 200 },
  { discoveryStatus: 503, setupStatus: 200 },
  { discoveryStatus: 503, setupStatus: 409 },
])(
  'confirms the first Demo Dev policy with discovery $discoveryStatus and setup $setupStatus',
  async ({ discoveryStatus, setupStatus }) => {
    const { job, identity, stagingIdentity } = configureDemoBinding();
    fetcher.mockResolvedValueOnce(
      discoveryStatus === 200
        ? Response.json(stagingIdentity)
        : new Response(setupStatus === 409 ? interruptedResponseBody() : null, {
            status: discoveryStatus,
          })
    );
    if (setupStatus !== null) {
      fetcher
        .mockResolvedValueOnce(Response.json({ access_token: 'setup-token' }))
        .mockResolvedValueOnce(
          setupStatus === 200
            ? Response.json(identity)
            : Response.json(
                { error: 'mainserver_translation_setup_conflict' },
                { status: setupStatus }
              )
        );
    }
    if (setupStatus === 409) {
      const reportFailure = vi.fn();
      await expect(reconcileAppTranslationServiceBinding(job, reportFailure)).resolves.toBe(false);
      expect(reportFailure).toHaveBeenCalledExactlyOnceWith('mainserver_identity_unavailable');
      expect(state.save).not.toHaveBeenCalled();
      expect(fetcher).toHaveBeenCalledTimes(3);
      fetcher.mockResolvedValueOnce(Response.json(stagingIdentity));
    }
    const firstPolicy = {
      newsEnabled: false,
      locales: [],
      languageNames: { de: 'Deutsch' },
      generation: 1,
    };
    fetcher
      .mockResolvedValueOnce(Response.json({ access_token: 'policy-token' }))
      .mockResolvedValueOnce(Response.json({ ...identity, ...firstPolicy }));

    await expect(reconcileAppTranslationServiceBinding(job)).resolves.toBe(true);
    await expect(synchronizeAppTranslationNews(job)).resolves.toBe(true);

    const mainserverWrites = fetcher.mock.calls
      .filter(([url, request]) => url.endsWith('/service_identity') && request.method === 'POST')
      .map(([, request]) => JSON.parse(request.body));
    const destination = { instanceId: 'demo', studioUrl: identity.studioUrl };
    expect(mainserverWrites).toEqual([
      ...(discoveryStatus === 200 ? [] : [destination]),
      { ...destination, ...firstPolicy, serviceSubject: binding.subject },
    ]);
  }
);

it.each([
  { step: 'discovery', failure: 502, retryable: true },
  { step: 'discovery', failure: new TypeError('fetch failed'), retryable: true },
  { step: 'oauth', failure: 500, retryable: true },
  { step: 'oauth', failure: new DOMException('Timed out', 'TimeoutError'), retryable: true },
  { step: 'setup', failure: 503, retryable: true },
  { step: 'setup', failure: new TypeError('fetch failed'), retryable: true },
  { step: 'oauth', failure: 401, retryable: false },
])(
  'classifies a $step failure ($failure) during the first Demo Dev reconcile',
  async ({ step, failure, retryable }) => {
    const { job, identity, stagingIdentity } = configureDemoBinding();
    const reportFailure = vi.fn();
    if (step !== 'discovery') fetcher.mockResolvedValueOnce(new Response(null, { status: 503 }));
    if (step === 'setup')
      fetcher.mockResolvedValueOnce(Response.json({ access_token: 'setup-token' }));
    if (typeof failure === 'number')
      fetcher.mockResolvedValueOnce(new Response(null, { status: failure }));
    else fetcher.mockRejectedValueOnce(failure);

    await expect(reconcileAppTranslationServiceBinding(job, reportFailure)).resolves.toBe(false);
    expect(reportFailure).toHaveBeenCalledExactlyOnceWith(
      retryable ? 'mainserver_identity_unavailable' : 'identity_reconcile_failed'
    );
    expect(state.save).not.toHaveBeenCalled();
    if (!retryable) return;

    fetcher
      .mockResolvedValueOnce(Response.json(stagingIdentity))
      .mockResolvedValueOnce(Response.json({ access_token: 'policy-token' }))
      .mockResolvedValueOnce(
        Response.json({
          ...identity,
          newsEnabled: false,
          locales: [],
          languageNames: { de: 'Deutsch' },
          generation: 1,
        })
      );
    await expect(reconcileAppTranslationServiceBinding(job)).resolves.toBe(true);
    await expect(synchronizeAppTranslationNews(job)).resolves.toBe(true);
  }
);

it('retries Demo discovery when the identity response stream is interrupted', async () => {
  const { job } = configureDemoBinding();
  const reportFailure = vi.fn();
  fetcher.mockResolvedValueOnce(new Response(interruptedResponseBody()));

  await expect(reconcileAppTranslationServiceBinding(job, reportFailure)).resolves.toBe(false);
  expect(reportFailure).toHaveBeenCalledExactlyOnceWith('mainserver_identity_unavailable');
  expect(state.save).not.toHaveBeenCalled();
});

it('does not classify a cancelled Demo job as a temporary Mainserver failure', async () => {
  const { job } = configureDemoBinding();
  const controller = new AbortController();
  const reportFailure = vi.fn();
  fetcher.mockImplementationOnce(async () => {
    controller.abort();
    throw controller.signal.reason;
  });

  await expect(
    reconcileAppTranslationServiceBinding({ ...job, abortSignal: controller.signal }, reportFailure)
  ).resolves.toBe(false);
  expect(reportFailure).toHaveBeenCalledExactlyOnceWith('identity_reconcile_failed');
  expect(state.save).not.toHaveBeenCalled();
});

it('enables the language write in deployed Studio Dev only for Demo', () => {
  vi.stubEnv('SVA_DEPLOYMENT_ENVIRONMENT', 'development');
  expect(canSynchronizeAppTranslationNews('demo')).toBe(false);
  vi.stubEnv('SVA_PUBLIC_BASE_URL', 'https://studio-dev.smart-village.app');
  expect(canSynchronizeAppTranslationNews('demo')).toBe(true);
  expect(canSynchronizeAppTranslationNews('de-town')).toBe(false);
});

it('does not fetch for disabled, absent or inactive assignments', async () => {
  connection.enabled = false;
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(false);
  state.load.mockResolvedValue(null);
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(false);
  state.load.mockResolvedValue({ ...connection, enabled: true });
  state.query.mockResolvedValue({ rows: [] });
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(false);
  expect(fetcher).not.toHaveBeenCalled();
});
it('does not report success when the assignment or module changed during discovery', async () => {
  state.save.mockResolvedValue(false);
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('accepts the configured central Studio service endpoint while retaining the tenant identity check', async () => {
  fetcher.mockImplementation(async () =>
    Response.json({
      ...metadata(),
      studioUrl: 'https://studio.example/api/v1/app-translations/translate',
    })
  );
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(true);
  fetcher.mockImplementation(async () =>
    Response.json({
      ...metadata(),
      instanceId: 'de-other',
      studioUrl: 'https://studio.example/api/v1/app-translations/translate',
    })
  );
  state.save.mockClear();
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(false);
  expect(state.save).not.toHaveBeenCalled();
});
it.each(['readiness', 'suspend'])('does not enroll identities from a %s job', async (operation) => {
  const job = context();
  Object.assign(job.tenantLifecycle!, { operation });
  expect(await reconcileAppTranslationServiceBinding(job)).toBe(false);
  expect(fetcher).not.toHaveBeenCalled();
});

it('does not save a binding when the discovery deadline aborts a pending response stream', async () => {
  const deadline = new AbortController();
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
  fetcher.mockImplementation(
    async (_url: string, options: RequestInit) =>
      new Response(
        new ReadableStream({
          start(controller) {
            options.signal!.addEventListener('abort', () =>
              controller.error(new DOMException('Timed out', 'TimeoutError'))
            );
          },
        })
      )
  );
  try {
    const result = reconcileAppTranslationServiceBinding(context());
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    deadline.abort();
    expect(await result).toBe(false);
    expect(state.save).not.toHaveBeenCalled();
    expect(timeout).toHaveBeenCalledWith(12000);
  } finally {
    timeout.mockRestore();
  }
});

const testDatabaseUrl = process.env.APP_TRANSLATIONS_TEST_DATABASE_URL;
it.skipIf(!testDatabaseUrl)(
  'checks the actual discovery scope under RLS, including the claimed reactivation',
  async () => {
    const url = new URL(testDatabaseUrl!);
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test'))
      throw new Error('disposable_test_database_required');
    const client = new Client({ connectionString: testDatabaseUrl });
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query(`INSERT INTO iam.external_interface_types(type_key,owner_kind,owner_id,display_name,category,public_schema_json,secret_schema_json,status_check_kind)
      VALUES ('sva_mainserver','host','host','Main','api','{}','{}','sva_mainserver') ON CONFLICT DO NOTHING`);
      await client.query(`INSERT INTO iam.instances(id,display_name,primary_hostname,tenant_admin_client_id,auth_realm,auth_client_id)
      VALUES ('de-town','Test','de-town.studio.example','tenant-admin','de-town','studio')`);
      await client.query(
        "INSERT INTO iam.instance_modules(instance_id,module_id,effective_active) VALUES ('de-town','app-translations',true)"
      );
      const job = context();
      await client.query(
        `INSERT INTO iam.studio_jobs(id,instance_id,plugin_id,job_type_id,queue_name,status,input_payload,idempotency_key,scheduled_at)
      VALUES ($1::uuid,'de-town','app-translations','app-translations.lifecycle','plugin-operations','running','{}',$1::text,now())`,
        [job.job.id]
      );
      await client.query(
        `INSERT INTO iam.instance_plugin_lifecycle(instance_id,plugin_id,desired_operation,claimed_generation,active_job_id)
      VALUES ('de-town','app-translations','provision',1,$1)`,
        [job.job.id]
      );
      await client.query(
        `INSERT INTO iam.instance_external_interfaces(id,instance_id,type_key,owner_kind,owner_id,display_name,alias,is_default,category,status_check_kind,public_config_json)
      VALUES ('main','de-town','sva_mainserver','host','host','Main','default',true,'api','sva_mainserver',$1)`,
        [JSON.stringify(connection.publicConfig)]
      );
      const organizationId = '11111111-1111-4111-8111-111111111112';
      const accountId = '11111111-1111-4111-8111-111111111113';
      await client.query(
        `INSERT INTO iam.organizations(id,instance_id,organization_key,display_name) VALUES ($1,'de-town','technical','Test')`,
        [organizationId]
      );
      await client.query(
        `INSERT INTO iam.accounts(id,instance_id,keycloak_subject,is_technical_account,status) VALUES ($1,'de-town','technical',true,'active')`,
        [accountId]
      );
      await client.query(
        `INSERT INTO iam.organization_mainserver_credentials(instance_id,organization_id,technical_account_id,provisioning_status,mainserver_application_id,mainserver_application_secret_ciphertext) VALUES ('de-town',$1,$2,'ready','test-client','test-ciphertext')`,
        [organizationId, accountId]
      );
      await client.query('SET LOCAL ROLE iam_app');
      state.query.mockImplementation((sql, values) => client.query(sql, values));
      expect(await reconcileAppTranslationServiceBinding(job)).toBe(true);
      state.credentials.mockResolvedValue({
        status: 'ok',
        source: 'organization',
        credentials: { apiKey: 'technical-client', apiSecret: 'technical-secret' },
      });
      fetcher
        .mockResolvedValueOnce(new Response('', { status: 503 }))
        .mockResolvedValueOnce(Response.json({ access_token: 'setup-token' }))
        .mockResolvedValueOnce(Response.json(metadata()));
      expect(await reconcileAppTranslationServiceBinding(job)).toBe(true);
      expect(state.credentials).toHaveBeenLastCalledWith(
        expect.objectContaining({
          activeOrganizationId: organizationId,
          actingPrincipalType: 'organization',
        })
      );
      const secondOrganizationId = '11111111-1111-4111-8111-111111111114';
      const secondAccountId = '11111111-1111-4111-8111-111111111115';
      await client.query(
        `INSERT INTO iam.organizations(id,instance_id,organization_key,display_name) VALUES ($1,'de-town','management','Management')`,
        [secondOrganizationId]
      );
      await client.query(
        `INSERT INTO iam.accounts(id,instance_id,keycloak_subject,is_technical_account,status) VALUES ($1,'de-town','management',true,'active')`,
        [secondAccountId]
      );
      await client.query(
        `INSERT INTO iam.organization_mainserver_credentials(instance_id,organization_id,technical_account_id,provisioning_status,mainserver_application_id,mainserver_application_secret_ciphertext) VALUES ('de-town',$1,$2,'ready','management-client','test-ciphertext')`,
        [secondOrganizationId, secondAccountId]
      );
      state.credentials.mockClear();
      fetcher
        .mockResolvedValueOnce(new Response('', { status: 503 }))
        .mockResolvedValueOnce(Response.json({ access_token: 'restricted-token' }))
        .mockResolvedValueOnce(new Response('', { status: 403 }))
        .mockResolvedValueOnce(Response.json({ access_token: 'management-token' }))
        .mockResolvedValueOnce(Response.json(metadata()));
      expect(await reconcileAppTranslationServiceBinding(job)).toBe(true);
      expect(state.credentials.mock.calls.map(([input]) => input.activeOrganizationId)).toEqual([
        organizationId,
        secondOrganizationId,
      ]);
      // A later candidate must be rechecked after the first upstream denial.
      state.credentials.mockClear();
      fetcher
        .mockResolvedValueOnce(new Response('', { status: 503 }))
        .mockResolvedValueOnce(Response.json({ access_token: 'restricted-token' }))
        .mockImplementationOnce(async () => {
          await client.query('UPDATE iam.accounts SET is_blocked=true WHERE id=$1', [
            secondAccountId,
          ]);
          return new Response('', { status: 403 });
        });
      expect(await reconcileAppTranslationServiceBinding(job)).toBe(false);
      expect(state.credentials).toHaveBeenCalledOnce();
      state.credentials.mockClear();
      await client.query(`UPDATE iam.accounts SET is_blocked=true WHERE id=$1`, [accountId]);
      fetcher.mockResolvedValueOnce(new Response('', { status: 503 }));
      expect(await reconcileAppTranslationServiceBinding(job)).toBe(false);
      expect(state.credentials).not.toHaveBeenCalled();
      fetcher.mockClear();
      await client.query(
        "UPDATE iam.instance_plugin_lifecycle SET access_state='suspended' WHERE instance_id='de-town'"
      );
      expect(await reconcileAppTranslationServiceBinding(job)).toBe(false);
      expect(fetcher).not.toHaveBeenCalled();
      await client.query(
        "UPDATE iam.instance_plugin_lifecycle SET desired_operation='reactivate' WHERE instance_id='de-town'"
      );
      Object.assign(job.tenantLifecycle!, { operation: 'reactivate' });
      expect(await reconcileAppTranslationServiceBinding(job)).toBe(true);
      fetcher.mockClear();
      Object.assign(job.tenantLifecycle!, { generation: 2 });
      expect(await reconcileAppTranslationServiceBinding(job)).toBe(false);
      expect(fetcher).not.toHaveBeenCalled();
    } finally {
      await client.query('ROLLBACK');
      await client.end();
    }
  }
);

it('reads binding readiness without network requests or configuration writes', async () => {
  expect(await readAppTranslationServiceBinding('de-town')).toBe(false);
  connection.publicConfig.translationService = binding;
  expect(await readAppTranslationServiceBinding('de-town')).toBe(true);
  connection.enabled = false;
  expect(await readAppTranslationServiceBinding('de-town')).toBe(false);
  expect(fetcher).not.toHaveBeenCalled();
  expect(state.save).not.toHaveBeenCalled();
});

const prepareSetup = () => {
  state.query.mockImplementation(async (sql: string, values?: unknown[]) => ({
    rows: sql.includes('organization_mainserver_credentials')
      ? (values?.[1] as string[]).includes('technical-org')
        ? []
        : [{ organization_id: 'technical-org' }]
      : [
          {
            primary_hostname: 'de-town.studio.example',
            generation: '1',
            assignment_revision: '123',
          },
        ],
  }));
  state.credentials.mockResolvedValue({
    status: 'ok',
    source: 'organization',
    credentials: { apiKey: 'technical-client', apiSecret: 'technical-secret' },
  });
  fetcher
    .mockResolvedValueOnce(new Response('', { status: 503 }))
    .mockResolvedValueOnce(Response.json({ access_token: 'setup-token', token_type: 'Bearer' }))
    .mockResolvedValueOnce(Response.json(metadata()));
};

const preparePersonalSetup = (operation: 'reconcile' | 'reactivate' = 'reconcile') => {
  prepareSetup();
  state.credentials.mockResolvedValue({
    status: 'ok',
    source: 'user',
    credentials: { apiKey: 'personal-client', apiSecret: 'personal-secret' },
  });
  state.authorize.mockReturnValue({ allowed: true });
  state.roles.mockResolvedValue(['system_admin']);
  const job = context();
  Object.assign(job.job, {
    actorAccountId: 'tenant-admin',
    inputPayload: { usePersonalMainserverCredentials: true },
  });
  Object.assign(job.tenantLifecycle!, { operation });
  return job;
};

it.each(['reconcile', 'reactivate'] as const)(
  'uses the initiating administrator for %s without an organization',
  async (operation) => {
    const job = preparePersonalSetup(operation);
    expect(await reconcileAppTranslationServiceBinding(job)).toBe(true);
    expect(fetcher.mock.calls[1][1].body.get('client_id')).toBe('personal-client');
    expect(fetcher.mock.calls[2][1].headers.Authorization).toBe('Bearer setup-token');

    connection.publicConfig.translationService = binding;
    state.providerStatus.mockReturnValue({ ready: true, selectedLocales: ['en'] });
    fetcher
      .mockResolvedValueOnce(Response.json({ access_token: 'personal-policy-token' }))
      .mockResolvedValueOnce(
        Response.json({
          ...metadata(),
          studioUrl: 'https://studio.example/api/v1/app-translations/translate',
          generation: 1,
          newsEnabled: true,
          locales: ['en'],
          languageNames: { de: 'Deutsch', en: 'English' },
        })
      );
    await expect(synchronizeAppTranslationNews(job)).resolves.toBe(true);
    expect(fetcher.mock.calls[4][1].headers.Authorization).toBe('Bearer personal-policy-token');
    expect(state.credentials.mock.calls).toEqual([
      [{ instanceId: 'de-town', keycloakSubject: 'tenant-admin', actingPrincipalType: 'user' }],
      [{ instanceId: 'de-town', keycloakSubject: 'tenant-admin', actingPrincipalType: 'user' }],
    ]);
    expect(state.permissions).toHaveBeenCalledTimes(4);
    expect(
      state.query.mock.calls.some(([sql]) => sql.includes('organization_mainserver_credentials'))
    ).toBe(false);
  }
);

it('does not send a setup request when the personal actor loses access during OAuth', async () => {
  const job = preparePersonalSetup();
  state.authorize.mockReturnValueOnce({ allowed: true }).mockReturnValueOnce({ allowed: false });
  expect(await reconcileAppTranslationServiceBinding(job)).toBe(false);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(state.save).not.toHaveBeenCalled();
});

it('does not reactivate when the personal actor loses the admin role during OAuth', async () => {
  const job = preparePersonalSetup('reactivate');
  state.roles.mockResolvedValueOnce(['system_admin']).mockResolvedValueOnce(['editor']);
  const reportFailure = vi.fn();
  expect(await reconcileAppTranslationServiceBinding(job, reportFailure)).toBe(false);
  expect(reportFailure).toHaveBeenCalledWith('mainserver_setup_actor_forbidden');
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(state.save).not.toHaveBeenCalled();
});

it('rejects a revoked reactivation actor even without a Mainserver connection', async () => {
  const job = preparePersonalSetup('reactivate');
  state.load.mockResolvedValue(null);
  state.roles.mockResolvedValueOnce(['system_admin']).mockResolvedValueOnce(['editor']);

  await expect(assertPersonalAppTranslationReactivationAllowed(job.job)).resolves.toBeUndefined();
  const scopedClient = { query: vi.fn().mockResolvedValue({ rows: [{}] }) };
  await expect(
    assertPersonalAppTranslationReactivationAllowed(job.job, scopedClient)
  ).rejects.toMatchObject({
    cause: { category: 'permanent', code: 'mainserver_setup_actor_forbidden' },
  });
  expect(scopedClient.query).toHaveBeenCalledOnce();
  expect(state.credentials).not.toHaveBeenCalled();
  expect(fetcher).not.toHaveBeenCalled();
});

it.each(['identity_provider_unavailable', 'database_unavailable'] as const)(
  'reports %s separately from missing setup credentials',
  async (status) => {
    const job = preparePersonalSetup('reactivate');
    if (status === 'database_unavailable') Object.assign(job.job, { inputPayload: {} });
    state.credentials.mockResolvedValue({ status });
    const reportFailure = vi.fn();

    expect(await reconcileAppTranslationServiceBinding(job, reportFailure)).toBe(false);
    expect(reportFailure).toHaveBeenCalledWith('mainserver_setup_credentials_unavailable');
    expect(fetcher).toHaveBeenCalledOnce();
  }
);

it('reports an unavailable organization lookup as retryable setup availability', async () => {
  prepareSetup();
  const defaultQuery = state.query.getMockImplementation()!;
  state.query.mockImplementation((sql, values) => {
    if (sql.includes('organization_mainserver_credentials')) throw new Error('unavailable');
    return defaultQuery(sql, values);
  });
  const reportFailure = vi.fn();

  expect(await reconcileAppTranslationServiceBinding(context(), reportFailure)).toBe(false);
  expect(reportFailure).toHaveBeenCalledWith('mainserver_setup_credentials_unavailable');
  expect(state.credentials).not.toHaveBeenCalled();
});

it('does not resolve personal credentials for an actor absent from the target instance', async () => {
  const job = preparePersonalSetup();
  const defaultQuery = state.query.getMockImplementation()!;
  state.query.mockImplementation((sql, values) =>
    sql.includes('FROM iam.accounts') ? { rows: [] } : defaultQuery(sql, values)
  );
  expect(await reconcileAppTranslationServiceBinding(job)).toBe(false);
  expect(state.query).toHaveBeenCalledWith(
    expect.stringContaining('instance_id=$1 AND keycloak_subject=$2'),
    ['de-town', 'tenant-admin']
  );
  expect(state.credentials).not.toHaveBeenCalled();
  expect(fetcher).toHaveBeenCalledOnce();
});

it('does not substitute an organization after the Mainserver denies the personal actor', async () => {
  const job = preparePersonalSetup();
  fetcher
    .mockReset()
    .mockResolvedValueOnce(new Response('', { status: 503 }))
    .mockResolvedValueOnce(Response.json({ access_token: 'setup-token' }))
    .mockResolvedValueOnce(new Response('', { status: 403 }));
  expect(await reconcileAppTranslationServiceBinding(job)).toBe(false);
  expect(state.credentials).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(state.save).not.toHaveBeenCalled();
});

const prepareMultipleSetupCredentials = (responses: Response[]) => {
  prepareSetup();
  state.query.mockImplementation(async (sql: string, values?: unknown[]) => ({
    rows: sql.includes('organization_mainserver_credentials')
      ? [{ organization_id: 'restricted-org' }, { organization_id: 'management-org' }]
          .filter(({ organization_id }) => !(values?.[1] as string[]).includes(organization_id))
          .slice(0, 1)
      : [
          {
            primary_hostname: 'de-town.studio.example',
            generation: '1',
            assignment_revision: '123',
          },
        ],
  }));
  state.credentials.mockImplementation(async (input) => ({
    status: 'ok',
    source: 'organization',
    credentials: { apiKey: input.activeOrganizationId, apiSecret: 'technical-secret' },
  }));
  fetcher.mockReset().mockResolvedValueOnce(new Response('', { status: 503 }));
  for (const response of responses) fetcher.mockResolvedValueOnce(response);
};

it.each(['provision', 'reconcile', 'reactivate'])(
  'uses the next existing technical organization after a forbidden setup during %s',
  async (operation) => {
    const denied = new Response('forbidden', { status: 403 });
    const cancel = vi.spyOn(denied.body!, 'cancel');
    if (operation === 'reconcile') cancel.mockRejectedValueOnce(new TypeError('terminated'));
    prepareMultipleSetupCredentials([
      Response.json({ access_token: 'restricted-token' }),
      denied,
      Response.json({ access_token: 'management-token' }),
      Response.json(metadata()),
    ]);
    const job = context();
    Object.assign(job.tenantLifecycle!, { operation });
    expect(await reconcileAppTranslationServiceBinding(job)).toBe(true);
    expect(state.credentials.mock.calls.map(([input]) => input.activeOrganizationId)).toEqual([
      'restricted-org',
      'management-org',
    ]);
    expect(fetcher.mock.calls[1][1].body.get('client_id')).toBe('restricted-org');
    expect(fetcher.mock.calls[3][1].body.get('client_id')).toBe('management-org');
    expect(fetcher.mock.calls[4][1].headers.Authorization).toBe('Bearer management-token');
    expect(
      fetcher.mock.calls
        .slice(1)
        .every(([, init]) => init.signal === fetcher.mock.calls[1][1].signal)
    ).toBe(true);
    expect(cancel).toHaveBeenCalledOnce();
    expect(state.save).toHaveBeenCalledOnce();
  }
);

it.each([400, 401, 409, 422, 429, 500, 503])(
  'does not try another identity after a setup response with status %s',
  async (status) => {
    prepareMultipleSetupCredentials([
      Response.json({ access_token: 'first-token' }),
      new Response('', { status }),
    ]);
    expect(await reconcileAppTranslationServiceBinding(context())).toBe(false);
    expect(state.credentials).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(state.save).not.toHaveBeenCalled();
  }
);

it('does not save or fall back to personal credentials when all technical identities are forbidden', async () => {
  prepareMultipleSetupCredentials([
    Response.json({ access_token: 'first-token' }),
    new Response('', { status: 403 }),
    Response.json({ access_token: 'second-token' }),
    new Response('', { status: 403 }),
  ]);
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(false);
  expect(state.credentials).toHaveBeenCalledTimes(2);
  expect(
    state.credentials.mock.calls.every(
      ([input]) => input.actingPrincipalType === 'organization' && input.keycloakSubject === ''
    )
  ).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(5);
  expect(state.save).not.toHaveBeenCalled();
});

it('does not attempt a second setup after the lifecycle scope changes', async () => {
  prepareMultipleSetupCredentials([
    Response.json({ access_token: 'first-token' }),
    new Response('', { status: 403 }),
    Response.json({ access_token: 'second-token' }),
  ]);
  state.query.mockImplementation(async (sql: string, values?: unknown[]) => ({
    rows: sql.includes('organization_mainserver_credentials')
      ? [{ organization_id: 'restricted-org' }, { organization_id: 'management-org' }]
          .filter(({ organization_id }) => !(values?.[1] as string[]).includes(organization_id))
          .slice(0, 1)
      : fetcher.mock.calls.length > 3
        ? []
        : [
            {
              primary_hostname: 'de-town.studio.example',
              generation: '1',
              assignment_revision: '123',
            },
          ],
  }));
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(false);
  expect(fetcher).toHaveBeenCalledTimes(4);
  expect(state.save).not.toHaveBeenCalled();
});

it('does not use a technical account blocked after the first permission denial', async () => {
  prepareMultipleSetupCredentials([
    Response.json({ access_token: 'first-token' }),
    new Response('', { status: 403 }),
  ]);
  state.query.mockImplementation(async (sql: string) => ({
    rows: sql.includes('organization_mainserver_credentials')
      ? fetcher.mock.calls.length >= 3
        ? []
        : [{ organization_id: 'restricted-org' }]
      : [
          {
            primary_hostname: 'de-town.studio.example',
            generation: '1',
            assignment_revision: '123',
          },
        ],
  }));
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(false);
  expect(state.credentials).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(state.save).not.toHaveBeenCalled();
});

it.each(['provision', 'reconcile', 'reactivate'])(
  'repairs missing Mainserver setup during %s using only ready organization credentials',
  async (operation) => {
    const job = context();
    Object.assign(job, { tenantLifecycle: { ...job.tenantLifecycle, operation } });
    prepareSetup();
    expect(await reconcileAppTranslationServiceBinding(job)).toBe(true);
    expect(state.credentials).toHaveBeenCalledWith({
      instanceId: 'de-town',
      keycloakSubject: '',
      activeOrganizationId: 'technical-org',
      actingPrincipalType: 'organization',
    });
    expect(fetcher).toHaveBeenNthCalledWith(
      3,
      'https://town.main.example/api/v1/app_translations/service_identity',
      expect.objectContaining({
        method: 'POST',
        redirect: 'error',
        headers: expect.objectContaining({ Authorization: 'Bearer setup-token' }),
        body: JSON.stringify({ instanceId: 'de-town', studioUrl: metadata().studioUrl }),
      })
    );
    expect(state.save).toHaveBeenCalledOnce();
  }
);

it('preserves an existing binding without attempting setup when discovery fails', async () => {
  prepareSetup();
  connection.publicConfig.translationService = binding;
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(false);
  expect(state.credentials).not.toHaveBeenCalled();
  expect(fetcher).toHaveBeenCalledOnce();
});

it('does not set up the old destination when the instance hostname changes during OAuth', async () => {
  prepareSetup();
  state.query.mockImplementation(async (sql: string) => ({
    rows: sql.includes('organization_mainserver_credentials')
      ? [{ organization_id: 'technical-org' }]
      : [
          {
            primary_hostname:
              fetcher.mock.calls.length > 1 ? 'new.studio.example' : 'de-town.studio.example',
            generation: '1',
            assignment_revision: '123',
          },
        ],
  }));
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(false);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(state.save).not.toHaveBeenCalled();
});

it.each([
  'no-organization',
  'missing-credentials',
  'private-oauth',
  'stale-job',
  'invalid-token',
  'failed-setup',
])('does not authorize or complete unsafe setup: %s', async (change) => {
  prepareSetup();
  if (change === 'no-organization')
    state.query.mockImplementation(async (sql: string) => ({
      rows: sql.includes('organization_mainserver_credentials')
        ? []
        : [
            {
              primary_hostname: 'de-town.studio.example',
              generation: '1',
              assignment_revision: '123',
            },
          ],
    }));
  if (change === 'missing-credentials')
    state.credentials.mockResolvedValue({ status: 'missing_credentials' });
  if (change === 'private-oauth')
    state.url.mockImplementation(async (url: string) => (url.includes('oauth') ? null : url));
  if (change === 'stale-job')
    state.query.mockImplementation(async (sql: string) => ({
      rows: sql.includes('organization_mainserver_credentials')
        ? [{ organization_id: 'technical-org' }]
        : fetcher.mock.calls.length > 1
          ? []
          : [
              {
                primary_hostname: 'de-town.studio.example',
                generation: '1',
                assignment_revision: '123',
              },
            ],
    }));
  if (change === 'invalid-token' || change === 'failed-setup') {
    fetcher
      .mockReset()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(
        change === 'invalid-token'
          ? Response.json({ access_token: 'x'.repeat(8193) })
          : Response.json({ access_token: 'setup-token' })
      )
      .mockResolvedValueOnce(new Response('', { status: 403 }));
  }
  expect(await reconcileAppTranslationServiceBinding(context())).toBe(false);
  expect(state.save).not.toHaveBeenCalled();
  expect(fetcher).toHaveBeenCalledTimes(
    change === 'failed-setup' ? 3 : ['stale-job', 'invalid-token'].includes(change) ? 2 : 1
  );
});

it.each([
  ['provision', true, ['en', 'hu'], ['en', 'hu'], { de: 'Deutsch', en: 'English', hu: 'Magyar' }],
  [
    'reconcile',
    true,
    ['pt-PT', 'es', 'fr'],
    ['es', 'fr', 'pt-PT'],
    { de: 'Deutsch', es: 'Español', fr: 'Français', 'pt-PT': 'Português (Portugal)' },
  ],
  ['reconcile', false, ['en'], [], { de: 'Deutsch' }],
  ['suspend', true, ['en'], [], { de: 'Deutsch' }],
] as const)(
  'synchronizes %s with the central gateway and verified language selection',
  async (operation, ready, selectedLocales, locales, languageNames) => {
    const newsEnabled = locales.length > 0;
    const studioUrl = 'https://studio.example/api/v1/app-translations/translate';
    connection.publicConfig.translationService = binding;
    state.providerStatus.mockReturnValue({ ready, selectedLocales });
    prepareMultipleSetupCredentials([]);
    fetcher
      .mockReset()
      .mockResolvedValueOnce(Response.json({ access_token: 'technical-token' }))
      .mockResolvedValueOnce(
        Response.json({
          ...metadata(),
          studioUrl,
          generation: 1,
          newsEnabled,
          locales,
          languageNames,
        })
      );
    const job = context();
    Object.assign(job.tenantLifecycle!, { operation });
    await expect(synchronizeAppTranslationNews(job)).resolves.toBe(true);

    expect(fetcher.mock.calls[1][0]).toBe(
      'https://town.main.example/api/v1/app_translations/service_identity'
    );
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({
      instanceId: 'de-town',
      studioUrl,
      generation: 1,
      serviceSubject: binding.subject,
      newsEnabled,
      locales,
      languageNames,
    });
  }
);

it.each([
  ['reconcile', 400],
  ['reconcile', 422],
  ['suspend', 400],
] as const)('handles rejected policy during %s (%s)', async (operation, status) => {
  connection.publicConfig.translationService = binding;
  state.providerStatus.mockReturnValue({ ready: false, selectedLocales: [] });
  prepareMultipleSetupCredentials([]);
  fetcher
    .mockReset()
    .mockResolvedValueOnce(Response.json({ access_token: 'technical-token' }))
    .mockResolvedValueOnce(new Response('', { status }));
  const job = context();
  Object.assign(job.tenantLifecycle!, { operation });
  await expect(synchronizeAppTranslationNews(job)).rejects.toThrow(
    'mainserver_identity_unavailable'
  );
});
