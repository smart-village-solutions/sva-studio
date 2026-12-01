import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MainserverUserProvisioningError } from '../iam-account-management/mainserver-user-provisioning-error.js';
import type { CreateIdentityUserInput } from '../identity-provider-port.js';

const state = vi.hoisted(() => ({
  client: { query: vi.fn() },
  loadDefaultExternalInterfaceRecord: vi.fn(),
  loadInstanceById: vi.fn(),
  loadMappedUsersBySubject: vi.fn(),
  loadOrganizationDetail: vi.fn(),
  reserveOrganizationMainserverProvisioning: vi.fn(),
  updateOrganizationMainserverProvisioningState: vi.fn(),
  writeActiveOrganizationProvisioningCredentials: vi.fn(),
  recordMainserverDataProviderObservation: vi.fn(),
  readEffectiveSvaMainserverCredentialsWithStatus: vi.fn(),
  requireLeasedProvisioningOrganizationMainserverCredentials: vi.fn(),
  provisionMainserverUserCredentials: vi.fn(),
  fetchMainserverUpstream: vi.fn(),
  parseMainserverJsonBody: vi.fn(),
  normalizeProvisioningUpstreamUrl: vi.fn(async (value: string) => value),
  persistProvisionedMainserverCredentials: vi.fn(),
  persistCreatedUser: vi.fn(),
  resolveIdentityProviderForInstance: vi.fn(),
  emitActivityLog: vi.fn(),
  logger: { info: vi.fn(), error: vi.fn() },
}));

vi.mock('@sva/data-repositories/server', () => ({
  loadDefaultExternalInterfaceRecord: state.loadDefaultExternalInterfaceRecord,
  loadInstanceById: state.loadInstanceById,
}));
vi.mock('@sva/iam-admin', () => ({
  loadMappedUsersBySubject: state.loadMappedUsersBySubject,
  loadOrganizationDetail: state.loadOrganizationDetail,
  reserveOrganizationMainserverProvisioning: state.reserveOrganizationMainserverProvisioning,
  updateOrganizationMainserverProvisioningState:
    state.updateOrganizationMainserverProvisioningState,
  writeActiveOrganizationProvisioningCredentials:
    state.writeActiveOrganizationProvisioningCredentials,
}));
vi.mock('@sva/server-runtime', () => ({ createSdkLogger: () => state.logger }));
vi.mock('../iam-contents/mainserver-data-provider-bindings.js', () => ({
  recordMainserverDataProviderObservation: state.recordMainserverDataProviderObservation,
}));
vi.mock('../mainserver-effective-credentials.js', () => ({
  readEffectiveSvaMainserverCredentialsWithStatus:
    state.readEffectiveSvaMainserverCredentialsWithStatus,
}));
vi.mock('./organization-mainserver-leased-credentials.js', () => ({
  requireLeasedProvisioningOrganizationMainserverCredentials:
    state.requireLeasedProvisioningOrganizationMainserverCredentials,
}));
vi.mock('../iam-account-management/mainserver-user-provisioning.js', () => ({
  provisionMainserverUserCredentials: state.provisionMainserverUserCredentials,
}));
vi.mock('../iam-account-management/mainserver-upstream-http.js', () => ({
  fetchMainserverUpstream: state.fetchMainserverUpstream,
  parseMainserverJsonBody: state.parseMainserverJsonBody,
}));
vi.mock('../iam-account-management/mainserver-upstream-url-validation.js', () => ({
  normalizeProvisioningUpstreamUrl: state.normalizeProvisioningUpstreamUrl,
}));
vi.mock('../iam-account-management/mainserver-credential-persistence.js', () => ({
  persistProvisionedMainserverCredentials: state.persistProvisionedMainserverCredentials,
}));
vi.mock('../iam-account-management/user-create-persistence.js', () => ({
  persistCreatedUser: state.persistCreatedUser,
}));
vi.mock('../iam-account-management/shared.js', () => ({
  emitActivityLog: state.emitActivityLog,
  resolveIdentityProviderForInstance: state.resolveIdentityProviderForInstance,
  trackKeycloakCall: (_operation: string, work: () => Promise<unknown>) => work(),
  withInstanceScopedDb: (_instanceId: string, work: (client: unknown) => Promise<unknown>) =>
    work(state.client),
}));

const organization = {
  id: '11111111-1111-4111-8111-111111111111',
  organizationKey: 'stadt-koeln',
  displayName: 'Städtische Werke Köln',
  organizationType: 'company' as const,
  contentAuthorPolicy: 'org_only' as const,
  isActive: true,
  depth: 0,
  hierarchyPath: [],
  childCount: 0,
  membershipCount: 0,
  metadata: {},
  memberships: [],
  children: [],
  mainserverApplicationSecretSet: false,
  mainserverProvisioning: {
    status: 'not_provisioned' as const,
    attemptCount: 0,
    operationInProgress: false,
  },
};

const actorInput = {
  instanceId: 'de-koeln',
  organizationId: organization.id,
  actorAccountId: '22222222-2222-4222-8222-222222222222',
  actorSubject: 'kc-admin-1',
  trigger: 'explicit_retry' as const,
  operationReference: 'operation-1',
};

const prepareNewProvisioningAccount = () => {
  state.reserveOrganizationMainserverProvisioning.mockResolvedValue({
    acquired: true,
    state: {
      provisioningStatus: 'provisioning',
      attemptCount: 1,
      mainserverApplicationSecretSet: false,
    },
  });
  const provider = {
    listUsers: vi.fn().mockResolvedValue([]),
    createUser: vi
      .fn<(input: CreateIdentityUserInput) => Promise<{ externalId: string }>>()
      .mockResolvedValue({ externalId: 'kc-technical-1' }),
    deactivateUser: vi.fn(),
  };
  state.resolveIdentityProviderForInstance.mockResolvedValue({ provider });
  state.loadMappedUsersBySubject.mockResolvedValue(new Map());
  state.persistCreatedUser.mockResolvedValue({
    responseData: {
      id: '33333333-3333-4333-8333-333333333333',
      keycloakSubject: 'kc-technical-1',
      displayName: organization.displayName,
      email: 'stadtische.werke.koln.stadt.koln@smart-village.app',
      status: 'active',
      isTechnicalAccount: true,
      roles: [],
      mainserverUserApplicationSecretSet: false,
    },
    roleNames: [],
  });
  state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
    status: 'ok',
    source: 'user',
    credentials: { apiKey: 'actor-app', apiSecret: 'actor-secret' },
    credentialFingerprint: 'c'.repeat(64),
  });
  return provider;
};

describe('organization Mainserver provisioning', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.loadOrganizationDetail.mockResolvedValue(organization);
    state.loadInstanceById.mockResolvedValue({ displayName: 'Stadt Köln' });
    state.updateOrganizationMainserverProvisioningState.mockResolvedValue({});
    state.writeActiveOrganizationProvisioningCredentials.mockResolvedValue(true);
    state.recordMainserverDataProviderObservation.mockResolvedValue({ outcome: 'created' });
    state.requireLeasedProvisioningOrganizationMainserverCredentials.mockResolvedValue({
      credentials: { apiKey: 'org-app', apiSecret: 'org-secret' },
      credentialFingerprint: 'a'.repeat(64),
    });
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue({
      enabled: true,
      publicConfig: {
        graphqlBaseUrl: 'https://mainserver.example/graphql',
        oauthTokenUrl: 'https://mainserver.example/oauth/token',
      },
    });
  });

  it('derives deterministic ASCII-safe identities and adds a stable collision suffix', async () => {
    const { deriveOrganizationTechnicalIdentity } =
      await import('./organization-mainserver-provisioning.js');
    expect(
      deriveOrganizationTechnicalIdentity({
        organizationId: organization.id,
        organizationDisplayName: organization.displayName,
        tenantDisplayName: 'Stadt Köln',
      })
    ).toEqual({
      email: 'stadtische.werke.koln.stadt.koln@smart-village.app',
      username: 'stadtische.werke.koln.stadt.koln@smart-village.app',
      firstName: 'Städtische Werke Köln',
      lastName: 'Stadt Köln',
    });
    expect(
      deriveOrganizationTechnicalIdentity({
        organizationId: organization.id,
        organizationDisplayName: organization.displayName,
        tenantDisplayName: 'Stadt Köln',
        collisionSafe: true,
      }).email
    ).toBe('stadtische.werke.koln.stadt.koln.11111111@smart-village.app');
  });

  it.each([
    {
      label: 'normalizes umlauts, sharp s and combining marks',
      organizationDisplayName: 'ÄÖÜ ß Café',
      tenantDisplayName: 'Crème Brûlée',
      expectedEmail: 'aou.ss.cafe.creme.brulee@smart-village.app',
    },
    {
      label: 'uses both fallbacks for empty values',
      organizationDisplayName: '',
      tenantDisplayName: '',
      expectedEmail: 'organization.tenant@smart-village.app',
    },
    {
      label: 'uses both fallbacks for separator-only values',
      organizationDisplayName: ' ._- / ',
      tenantDisplayName: '---___...',
      expectedEmail: 'organization.tenant@smart-village.app',
    },
    {
      label: 'collapses internal separators and removes edge separators',
      organizationDisplayName: '...Alpha___Beta---',
      tenantDisplayName: '__North / East..',
      expectedEmail: 'alpha.beta.north.east@smart-village.app',
    },
    {
      label: 'truncates each normalized segment without leaving a trailing separator',
      organizationDisplayName: 'abcdefghijklmnopqrstuvw-xyz',
      tenantDisplayName: '12345678901234567890123-tenant',
      expectedEmail: 'abcdefghijklmnopqrstuvw.12345678901234567890123@smart-village.app',
    },
  ])('$label', async ({ organizationDisplayName, tenantDisplayName, expectedEmail }) => {
    const { deriveOrganizationTechnicalIdentity } =
      await import('./organization-mainserver-provisioning.js');

    expect(
      deriveOrganizationTechnicalIdentity({
        organizationId: organization.id,
        organizationDisplayName,
        tenantDisplayName,
      })
    ).toMatchObject({
      email: expectedEmail,
      username: expectedEmail,
    });
  });

  it.each([
    ['**Team Abfallwirtschaft', 'Frankfurt (Oder)', 'Team Abfallwirtschaft', 'Frankfurt Oder'],
    ['Bauen & Wohnen / Team [Nord]', 'Stadt <West>', 'Bauen Wohnen Team Nord', 'Stadt West'],
    ['東京 市民サービス', 'بلدية المدينة', '東京 市民サービス', 'بلدية المدينة'],
    ['Café d’Art – Süd', 'Köln', 'Café d Art Süd', 'Köln'],
    ['*** 🏛️ ***', '', 'Organization', 'Tenant'],
    ['\u0000\nTeam\tNord\u007f', '  Stadt\nWest  ', 'Team Nord', 'Stadt West'],
    ['A'.repeat(300), 'B'.repeat(300), 'A'.repeat(255), 'B'.repeat(255)],
    ['𐐀'.repeat(255), '𐐀'.repeat(255), '𐐀'.repeat(127), '𐐀'.repeat(127)],
    ['A'.repeat(253) + '𐐀Z', 'A'.repeat(254) + '𐐀', 'A'.repeat(253) + '𐐀', 'A'.repeat(254)],
  ])('derives valid technical names for %j in %j', async (name, tenant, firstName, lastName) => {
    const { deriveOrganizationTechnicalIdentity } =
      await import('./organization-mainserver-provisioning.js');
    expect(
      deriveOrganizationTechnicalIdentity({
        organizationId: organization.id,
        organizationDisplayName: name,
        tenantDisplayName: tenant,
      })
    ).toMatchObject({ firstName, lastName });
  });

  it('keeps the original Studio display name while sending valid technical names to Keycloak', async () => {
    const provider = prepareNewProvisioningAccount();
    const displayName = '**Team Abfallwirtschaft';
    state.loadOrganizationDetail.mockResolvedValue({ ...organization, displayName });
    state.loadInstanceById.mockResolvedValue({ displayName: 'Frankfurt (Oder)' });
    provider.createUser.mockImplementation(async (input) => {
      // Keycloak 26.8.1 person-name-prohibited-characters contract.
      const prohibited = /[<>&"\v$%!#?§;*~/\\|^=[\]{}()\p{Cc}]/u;
      if (prohibited.test(input.firstName ?? '') || prohibited.test(input.lastName ?? '')) {
        throw new Error('error-person-name-invalid-character');
      }
      return { externalId: 'kc-technical-1' };
    });
    state.provisionMainserverUserCredentials.mockResolvedValueOnce({
      dataProviderId: '4711',
      mainserverUserApplicationId: 'org-app',
      mainserverUserApplicationSecret: 'org-secret',
    });
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValueOnce({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'actor-app', apiSecret: 'actor-secret' },
      credentialFingerprint: 'c'.repeat(64),
    });
    const { provisionOrganizationMainserver } =
      await import('./organization-mainserver-provisioning.js');
    await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
      outcome: 'ready',
      organization: { displayName },
    });
    expect(provider.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: 'Team Abfallwirtschaft',
        lastName: 'Frankfurt Oder',
      })
    );
    expect(state.persistCreatedUser).toHaveBeenCalledWith(
      state.client,
      expect.objectContaining({
        payload: expect.objectContaining({ displayName, firstName: 'Team Abfallwirtschaft' }),
      })
    );
    expect(state.provisionMainserverUserCredentials).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          firstName: 'Team Abfallwirtschaft',
          lastName: 'Frankfurt Oder',
        }),
      })
    );
  });

  it('keeps an attached account and its email when retrying with special characters in names', async () => {
    const provider = prepareNewProvisioningAccount();
    const account = {
      id: '33333333-3333-4333-8333-333333333333',
      keycloakSubject: 'kc-technical-1',
      email: 'existing@smart-village.app',
      displayName: '**Team Abfallwirtschaft',
      isTechnicalAccount: true,
    };
    state.client.query.mockResolvedValueOnce({
      rows: [{ keycloak_subject: account.keycloakSubject }],
    });
    state.loadMappedUsersBySubject.mockResolvedValueOnce(
      new Map([[account.keycloakSubject, account]])
    );
    const { resolveOrganizationTechnicalAccount } =
      await import('./organization-mainserver-technical-account.js');
    await expect(
      resolveOrganizationTechnicalAccount({
        ...actorInput,
        organizationDisplayName: account.displayName,
        tenantDisplayName: 'Frankfurt (Oder)',
        technicalAccountId: account.id,
        identityProvider: await state.resolveIdentityProviderForInstance(),
      })
    ).resolves.toMatchObject({
      account,
      identity: {
        email: account.email,
        username: account.email,
        firstName: 'Team Abfallwirtschaft',
        lastName: 'Frankfurt Oder',
      },
    });
    expect(provider.createUser).not.toHaveBeenCalled();
    expect(provider.listUsers).not.toHaveBeenCalled();
    expect(state.persistCreatedUser).not.toHaveBeenCalled();
  });

  it('normalizes very long homogeneous and mixed-separator inputs', async () => {
    const { deriveOrganizationTechnicalIdentity } =
      await import('./organization-mainserver-provisioning.js');
    const identity = deriveOrganizationTechnicalIdentity({
      organizationId: organization.id,
      organizationDisplayName: 'a'.repeat(100_000),
      tenantDisplayName: `${'._- '.repeat(25_000)}Tenant${' -_.'.repeat(25_000)}`,
      collisionSafe: true,
    });

    expect(identity.email).toBe('aaaaaaaaaaaaaaaaaaaaaaaa.tenant.11111111@smart-village.app');
  });

  it('returns an already-ready reservation without creating or provisioning another account', async () => {
    state.reserveOrganizationMainserverProvisioning.mockResolvedValue({
      acquired: false,
      state: {
        provisioningStatus: 'ready',
        attemptCount: 1,
        mainserverApplicationSecretSet: true,
      },
    });
    const { provisionOrganizationMainserver } =
      await import('./organization-mainserver-provisioning.js');
    await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
      outcome: 'ready',
    });
    expect(state.reserveOrganizationMainserverProvisioning).toHaveBeenCalledWith(
      state.client,
      expect.objectContaining({ allowReadyRefresh: true })
    );
    expect(state.resolveIdentityProviderForInstance).not.toHaveBeenCalled();
    expect(state.provisionMainserverUserCredentials).not.toHaveBeenCalled();
  });

  it('skips before creating a technical account when the integration is not configured', async () => {
    state.reserveOrganizationMainserverProvisioning.mockResolvedValue({
      acquired: true,
      state: {
        provisioningStatus: 'provisioning',
        attemptCount: 1,
        mainserverApplicationSecretSet: false,
      },
    });
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue(null);

    const { provisionOrganizationMainserver } =
      await import('./organization-mainserver-provisioning.js');
    await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
      outcome: 'skipped',
    });
    expect(state.resolveIdentityProviderForInstance).not.toHaveBeenCalled();
    expect(state.updateOrganizationMainserverProvisioningState).toHaveBeenCalledWith(
      state.client,
      expect.objectContaining({
        provisioningStatus: 'not_provisioned',
        provisioningPhase: 'integration_not_configured',
        releaseLease: true,
      })
    );
  });

  it.each(['missing_credentials', 'partial_credentials'] as const)(
    'keeps automatic organization creation neutral when personal bootstrap credentials are %s',
    async (status) => {
      prepareNewProvisioningAccount();
      state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
        status,
      });

      const { provisionOrganizationMainserver } =
        await import('./organization-mainserver-provisioning.js');
      await expect(
        provisionOrganizationMainserver({ ...actorInput, trigger: 'organization_create' })
      ).resolves.toMatchObject({ outcome: 'skipped', errorCode: status });
      expect(state.resolveIdentityProviderForInstance).not.toHaveBeenCalled();
      expect(state.updateOrganizationMainserverProvisioningState).toHaveBeenCalledWith(
        state.client,
        expect.objectContaining({
          provisioningStatus: 'not_provisioned',
          provisioningPhase: 'personal_credentials_missing',
        })
      );
    }
  );

  it('keeps explicit retry fail-closed for partial personal bootstrap credentials', async () => {
    prepareNewProvisioningAccount();
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValue({
      status: 'partial_credentials',
    });

    const { provisionOrganizationMainserver } =
      await import('./organization-mainserver-provisioning.js');
    await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
      outcome: 'failed',
      errorCode: 'partial_credentials',
    });
  });

  it('marks a lost Mainserver response for reconciliation without compensating the account', async () => {
    const provider = prepareNewProvisioningAccount();
    const { MainserverUserProvisioningError } =
      await import('../iam-account-management/mainserver-user-provisioning-error.js');
    state.provisionMainserverUserCredentials.mockRejectedValue(
      new MainserverUserProvisioningError({
        code: 'network_error',
        message: 'lost response',
        statusCode: 503,
        retryable: true,
        outcomeUnknown: true,
      })
    );

    const { provisionOrganizationMainserver } =
      await import('./organization-mainserver-provisioning.js');
    await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
      outcome: 'reconciliation_required',
      errorCode: 'network_error',
    });
    expect(provider.deactivateUser).not.toHaveBeenCalled();
    expect(state.updateOrganizationMainserverProvisioningState).toHaveBeenLastCalledWith(
      state.client,
      expect.objectContaining({
        provisioningStatus: 'reconciliation_required',
        provisioningPhase: 'mainserver_request',
        releaseLease: true,
      })
    );
  });

  it.each([
    {
      statusCode: 403,
      upstreamCode: 'forbidden',
      expectedCode: 'mainserver_tenant_forbidden',
    },
    {
      statusCode: 422,
      upstreamCode: 'invalid_role',
      expectedCode: 'mainserver_request_rejected',
    },
  ])(
    'records a deterministic Mainserver $statusCode rejection as failed instead of requiring reconciliation',
    async ({ statusCode, upstreamCode, expectedCode }) => {
      prepareNewProvisioningAccount();
      const { MainserverUserProvisioningError } =
        await import('../iam-account-management/mainserver-user-provisioning-error.js');
      state.provisionMainserverUserCredentials.mockRejectedValue(
        new MainserverUserProvisioningError({
          code: upstreamCode,
          message: 'Mainserver provisioning rejected',
          statusCode,
          retryable: false,
        })
      );

      const { provisionOrganizationMainserver } =
        await import('./organization-mainserver-provisioning.js');
      await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
        outcome: 'failed',
        errorCode: expectedCode,
      });
      expect(state.updateOrganizationMainserverProvisioningState).toHaveBeenLastCalledWith(
        state.client,
        expect.objectContaining({
          provisioningStatus: 'failed',
          provisioningPhase: 'mainserver_request',
          lastErrorCode: expectedCode,
          releaseLease: true,
        })
      );
    }
  );

  it.each([403, 422])(
    'preserves token request failures with status %s instead of classifying them as provisioning rejections',
    async (statusCode) => {
      prepareNewProvisioningAccount();
      const { MainserverUserProvisioningError } =
        await import('../iam-account-management/mainserver-user-provisioning-error.js');
      state.provisionMainserverUserCredentials.mockRejectedValue(
        new MainserverUserProvisioningError({
          code: 'token_request_failed',
          message: 'Mainserver token request rejected',
          statusCode,
          retryable: false,
        })
      );

      const { provisionOrganizationMainserver } =
        await import('./organization-mainserver-provisioning.js');
      await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
        outcome: 'failed',
        errorCode: 'token_request_failed',
      });
      expect(state.updateOrganizationMainserverProvisioningState).toHaveBeenLastCalledWith(
        state.client,
        expect.objectContaining({
          provisioningStatus: 'failed',
          provisioningPhase: 'mainserver_request',
          lastErrorCode: 'token_request_failed',
          releaseLease: true,
        })
      );
    }
  );

  it.each([403, 422])(
    'preserves data provider verification failures with status %s',
    async (statusCode) => {
      const { MainserverUserProvisioningError } =
        await import('../iam-account-management/mainserver-user-provisioning-error.js');
      const { toSafeProvisioningErrorCode } =
        await import('./organization-mainserver-provisioning.shared.js');

      expect(
        toSafeProvisioningErrorCode(
          new MainserverUserProvisioningError({
            code: 'data_provider_verification_failed',
            message: 'DataProvider identity could not be verified',
            statusCode,
          })
        )
      ).toBe('data_provider_verification_failed');
    }
  );

  it('compensates a newly created Keycloak account when local attachment fails before upstream', async () => {
    const provider = prepareNewProvisioningAccount();
    state.persistCreatedUser.mockRejectedValue(new Error('database unavailable'));

    const { provisionOrganizationMainserver } =
      await import('./organization-mainserver-provisioning.js');
    await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
      outcome: 'failed',
    });
    expect(provider.deactivateUser).toHaveBeenCalledWith('kc-technical-1');
    expect(state.provisionMainserverUserCredentials).not.toHaveBeenCalled();
  });

  it('keeps a conflicting create-response binding for reconciliation without overwriting it', async () => {
    prepareNewProvisioningAccount();
    state.provisionMainserverUserCredentials.mockResolvedValue({
      dataProviderId: '4711',
      mainserverUserApplicationId: 'org-app',
      mainserverUserApplicationSecret: 'org-secret',
    });
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockReset().mockResolvedValueOnce({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'actor-app', apiSecret: 'actor-secret' },
      credentialFingerprint: 'c'.repeat(64),
    });
    state.recordMainserverDataProviderObservation.mockResolvedValue({ outcome: 'conflict' });

    const { provisionOrganizationMainserver } =
      await import('./organization-mainserver-provisioning.js');
    await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
      outcome: 'reconciliation_required',
      errorCode: 'data_provider_binding_conflict',
    });
    expect(state.updateOrganizationMainserverProvisioningState).toHaveBeenLastCalledWith(
      state.client,
      expect.objectContaining({
        provisioningStatus: 'reconciliation_required',
        provisioningPhase: 'binding_conflict',
      })
    );
  });

  it('creates one purpose-bound technical account and persists credentials plus create-response binding', async () => {
    state.reserveOrganizationMainserverProvisioning.mockResolvedValue({
      acquired: true,
      state: {
        provisioningStatus: 'provisioning',
        attemptCount: 1,
        mainserverApplicationSecretSet: false,
      },
    });
    const provider = {
      listUsers: vi.fn().mockResolvedValue([]),
      createUser: vi.fn().mockResolvedValue({ externalId: 'kc-technical-1' }),
      deactivateUser: vi.fn(),
    };
    state.resolveIdentityProviderForInstance.mockResolvedValue({ provider });
    state.loadMappedUsersBySubject.mockResolvedValue(new Map());
    state.persistCreatedUser.mockResolvedValue({
      responseData: {
        id: '33333333-3333-4333-8333-333333333333',
        keycloakSubject: 'kc-technical-1',
        displayName: organization.displayName,
        email: 'stadtische.werke.koln.stadt.koln@smart-village.app',
        status: 'active',
        isTechnicalAccount: true,
        roles: [],
        mainserverUserApplicationSecretSet: false,
      },
      roleNames: [],
    });
    state.provisionMainserverUserCredentials.mockResolvedValue({
      dataProviderId: '4711',
      mainserverUserApplicationId: 'org-app',
      mainserverUserApplicationSecret: 'org-secret',
    });
    state.readEffectiveSvaMainserverCredentialsWithStatus.mockResolvedValueOnce({
      status: 'ok',
      source: 'user',
      credentials: { apiKey: 'actor-app', apiSecret: 'actor-secret' },
      credentialFingerprint: 'c'.repeat(64),
    });

    const { provisionOrganizationMainserver } =
      await import('./organization-mainserver-provisioning.js');
    await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
      outcome: 'ready',
    });
    expect(provider.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'stadtische.werke.koln.stadt.koln@smart-village.app',
        attributes: {
          instanceId: 'de-koeln',
          organizationId: organization.id,
          accountPurpose: 'organization_mainserver',
        },
      })
    );
    expect(state.persistCreatedUser).toHaveBeenCalledWith(
      state.client,
      expect.objectContaining({
        payload: expect.objectContaining({
          isTechnicalAccount: true,
          roleIds: [],
          groupIds: [],
        }),
      })
    );
    expect(state.provisionMainserverUserCredentials).toHaveBeenCalledWith(
      expect.objectContaining({
        actorSubject: 'kc-admin-1',
        keycloakSubject: 'kc-technical-1',
        payload: expect.objectContaining({
          isTechnicalAccount: true,
          roleIds: [],
          groupIds: [],
        }),
      })
    );
    expect(state.writeActiveOrganizationProvisioningCredentials).toHaveBeenCalledWith(
      state.client,
      expect.objectContaining({
        operationReference: 'operation-1',
        mainserverApplicationId: 'org-app',
        mainserverApplicationSecret: 'org-secret',
      })
    );
    expect(
      state.writeActiveOrganizationProvisioningCredentials.mock.invocationCallOrder[0]
    ).toBeLessThan(state.persistProvisionedMainserverCredentials.mock.invocationCallOrder[0] ?? 0);
    expect(state.requireLeasedProvisioningOrganizationMainserverCredentials).toHaveBeenCalledWith({
      instanceId: 'de-koeln',
      organizationId: organization.id,
      operationReference: 'operation-1',
    });
    expect(state.recordMainserverDataProviderObservation).toHaveBeenCalledWith({
      instanceId: 'de-koeln',
      principalType: 'organization',
      principalId: organization.id,
      credentialFingerprint: 'a'.repeat(64),
      dataProviderId: '4711',
      evidenceKind: 'create_response',
    });
  });

  it('does not activate organization credentials when the Keycloak readback fails', async () => {
    prepareNewProvisioningAccount();
    state.provisionMainserverUserCredentials.mockResolvedValue({
      dataProviderId: '4711',
      mainserverUserApplicationId: 'org-app',
      mainserverUserApplicationSecret: 'org-secret',
    });
    state.persistProvisionedMainserverCredentials.mockRejectedValueOnce(
      new MainserverUserProvisioningError({
        code: 'mainserver_credentials_unavailable',
        message: 'readback failed',
        statusCode: 503,
        retryable: true,
      })
    );

    const { provisionOrganizationMainserver } =
      await import('./organization-mainserver-provisioning.js');
    await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
      outcome: 'reconciliation_required',
      errorCode: 'mainserver_credentials_unavailable',
    });
    expect(state.persistProvisionedMainserverCredentials).toHaveBeenCalledOnce();
    expect(state.writeActiveOrganizationProvisioningCredentials).toHaveBeenCalledOnce();
  });

  it('does not mutate Keycloak credentials after the provisioning lease was lost', async () => {
    prepareNewProvisioningAccount();
    state.provisionMainserverUserCredentials.mockResolvedValue({
      dataProviderId: '4711',
      mainserverUserApplicationId: 'org-app',
      mainserverUserApplicationSecret: 'org-secret',
    });
    state.updateOrganizationMainserverProvisioningState.mockImplementation(
      async (_client: unknown, input: { provisioningPhase: string }) =>
        input.provisioningPhase === 'account_credentials_persistence' ? null : {}
    );

    const { provisionOrganizationMainserver } =
      await import('./organization-mainserver-provisioning.js');
    await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
      outcome: 'reconciliation_required',
      errorCode: 'organization_provisioning_lease_lost',
    });
    expect(state.persistProvisionedMainserverCredentials).not.toHaveBeenCalled();
    expect(state.writeActiveOrganizationProvisioningCredentials).not.toHaveBeenCalled();
  });

  it('verifies existing credentials before attempting a new upstream provisioning', async () => {
    state.reserveOrganizationMainserverProvisioning.mockResolvedValue({
      acquired: true,
      state: {
        provisioningStatus: 'provisioning',
        attemptCount: 2,
        mainserverApplicationId: 'existing-app',
        mainserverApplicationSecretSet: true,
        technicalAccountId: '33333333-3333-4333-8333-333333333333',
      },
    });
    state.requireLeasedProvisioningOrganizationMainserverCredentials.mockResolvedValue({
      credentials: { apiKey: 'existing-app', apiSecret: 'existing-secret' },
      credentialFingerprint: 'b'.repeat(64),
    });
    const provider = {
      getUserAttributes: vi.fn().mockResolvedValue({ accountPurpose: ['organization_mainserver'] }),
      updateUser: vi.fn().mockResolvedValue(undefined),
    };
    state.resolveIdentityProviderForInstance.mockResolvedValue({ provider });
    state.client.query.mockResolvedValue({ rows: [{ keycloak_subject: 'kc-technical-1' }] });
    state.loadMappedUsersBySubject.mockResolvedValue(
      new Map([
        [
          'kc-technical-1',
          {
            id: '33333333-3333-4333-8333-333333333333',
            keycloakSubject: 'kc-technical-1',
            displayName: organization.displayName,
            status: 'active',
            isTechnicalAccount: true,
            roles: [],
            mainserverUserApplicationSecretSet: false,
          },
        ],
      ])
    );
    state.loadDefaultExternalInterfaceRecord.mockResolvedValue({
      enabled: true,
      publicConfig: {
        graphqlBaseUrl: 'https://mainserver.example/graphql',
        oauthTokenUrl: 'https://mainserver.example/oauth/token',
      },
    });
    state.fetchMainserverUpstream
      .mockResolvedValueOnce(new Response('{}', { status: 200 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    state.parseMainserverJsonBody
      .mockResolvedValueOnce({ access_token: 'org-token' })
      .mockResolvedValueOnce({ data_provider: { id: 4711, name: 'Organisation' } });

    const { provisionOrganizationMainserver } =
      await import('./organization-mainserver-provisioning.js');
    await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
      outcome: 'ready',
    });
    expect(state.provisionMainserverUserCredentials).not.toHaveBeenCalled();
    expect(state.requireLeasedProvisioningOrganizationMainserverCredentials).toHaveBeenCalledWith({
      instanceId: 'de-koeln',
      organizationId: organization.id,
      operationReference: 'operation-1',
    });
    expect(state.readEffectiveSvaMainserverCredentialsWithStatus).not.toHaveBeenCalled();
    expect(state.persistProvisionedMainserverCredentials).toHaveBeenCalledWith({
      identityProvider: provider,
      instanceId: 'de-koeln',
      keycloakSubject: 'kc-technical-1',
      credentials: {
        dataProviderId: '4711',
        mainserverUserApplicationId: 'existing-app',
        mainserverUserApplicationSecret: 'existing-secret',
      },
      trackKeycloakCall: expect.any(Function),
    });
    expect(state.persistProvisionedMainserverCredentials.mock.invocationCallOrder[0]).toBeLessThan(
      state.recordMainserverDataProviderObservation.mock.invocationCallOrder[0] ?? 0
    );
    expect(state.recordMainserverDataProviderObservation).toHaveBeenCalledWith(
      expect.objectContaining({
        dataProviderId: '4711',
        dataProviderName: 'Organisation',
        evidenceKind: 'identity_endpoint',
      })
    );
  });

  it.each([
    [new Error('organization_provisioning_lease_lost'), 'organization_provisioning_lease_lost'],
    [
      new MainserverUserProvisioningError({
        code: 'organization_mainserver_credentials_missing',
        message: 'missing',
        statusCode: 409,
      }),
      'organization_mainserver_credentials_missing',
    ],
    [
      new MainserverUserProvisioningError({
        code: 'database_unavailable',
        message: 'db down',
        statusCode: 503,
        retryable: true,
      }),
      'database_unavailable',
    ],
  ])(
    'fails closed with a precise code when the leased readback of existing credentials fails (%s)',
    async (error, errorCode) => {
      state.reserveOrganizationMainserverProvisioning.mockResolvedValue({
        acquired: true,
        state: {
          provisioningStatus: 'provisioning',
          attemptCount: 2,
          mainserverApplicationId: 'existing-app',
          mainserverApplicationSecretSet: true,
          technicalAccountId: '33333333-3333-4333-8333-333333333333',
        },
      });
      state.requireLeasedProvisioningOrganizationMainserverCredentials.mockRejectedValue(error);

      const { provisionOrganizationMainserver } =
        await import('./organization-mainserver-provisioning.js');
      await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
        outcome: 'reconciliation_required',
        errorCode,
      });
      expect(state.fetchMainserverUpstream).not.toHaveBeenCalled();
      expect(state.persistProvisionedMainserverCredentials).not.toHaveBeenCalled();
      expect(state.recordMainserverDataProviderObservation).not.toHaveBeenCalled();
    }
  );

  it('reports a lost lease when the readback after persisting new credentials fails', async () => {
    prepareNewProvisioningAccount();
    state.provisionMainserverUserCredentials.mockResolvedValue({
      dataProviderId: '4711',
      mainserverUserApplicationId: 'org-app',
      mainserverUserApplicationSecret: 'org-secret',
    });
    state.requireLeasedProvisioningOrganizationMainserverCredentials.mockRejectedValue(
      new Error('organization_provisioning_lease_lost')
    );

    const { provisionOrganizationMainserver } =
      await import('./organization-mainserver-provisioning.js');
    await expect(provisionOrganizationMainserver(actorInput)).resolves.toMatchObject({
      errorCode: 'organization_provisioning_lease_lost',
    });
    expect(state.persistProvisionedMainserverCredentials).toHaveBeenCalledOnce();
    expect(state.recordMainserverDataProviderObservation).not.toHaveBeenCalled();
  });
});
