import { describe, expect, it, vi } from 'vitest';

import {
  createInstanceKeycloakPlanReader,
  createInstanceKeycloakPreflightReader,
  createInstanceKeycloakStatusReader,
} from './provisioning-auth.js';
import type { KeycloakProvisioningInput, KeycloakReadState } from './provisioning-auth-types.js';

const ssfClientRequirement = {
  contractVersion: '1.0',
  pluginId: 'ssf',
  clientId: 'ssf',
  audience: 'ssf',
  enabled: false,
} as const;

const input: KeycloakProvisioningInput = {
  instanceId: 'demo',
  primaryHostname: 'demo.example.org',
  realmMode: 'existing',
  authRealm: 'demo',
  authClientId: 'sva-studio',
  authClientSecretConfigured: true,
  authClientSecret: 'secret',
  tenantAdminClient: {
    clientId: 'tenant-admin',
    secretConfigured: true,
  },
  tenantAdminClientSecret: 'tenant-secret',
  tenantAdminBootstrap: {
    username: 'tenant-admin',
    email: 'tenant-admin@example.org',
    firstName: 'Tenant',
    lastName: 'Admin',
  },
  pluginOidcClients: [ssfClientRequirement],
};

const readState = vi.fn(async (): Promise<KeycloakReadState> => ({
  client: {},
  expectedClient: {
    redirectUris: ['https://demo.example.org/*'],
    postLogoutRedirectUris: ['https://demo.example.org/*'],
    webOrigins: ['https://demo.example.org'],
    rootUrl: 'https://demo.example.org',
  },
  expectedTenantAdminClient: {
    redirectUris: ['https://demo.example.org/*'],
    postLogoutRedirectUris: ['https://demo.example.org/*'],
    webOrigins: ['https://demo.example.org'],
    rootUrl: 'https://demo.example.org',
    standardFlowEnabled: true,
    directAccessGrantsEnabled: true,
    serviceAccountsEnabled: true,
  },
  realm: { realm: 'demo', enabled: true },
  clientRepresentation: {
    id: 'client-1',
    clientId: 'sva-studio',
    redirectUris: ['https://demo.example.org/*'],
    attributes: {
      'post.logout.redirect.uris': 'https://demo.example.org/*',
      managed_by: 'studio',
      instance_id: 'demo',
      artifact_key: 'login_client',
    },
    webOrigins: ['https://demo.example.org'],
    rootUrl: 'https://demo.example.org',
  },
  tenantAdminServiceAccess: {
    defaultRealmRoleId: 'default-role',
    defaultRealmRoleAssigned: false,
    directRoleNames: ['manage-users', 'view-users', 'view-realm', 'manage-realm', 'view-clients'],
    effectiveRoleNames: [
      'manage-users',
      'view-users',
      'view-realm',
      'manage-realm',
      'view-clients',
    ],
    rolesSafe: true,
  },
  tenantAdminClientRepresentation: {
    id: 'tenant-admin-client-1',
    clientId: 'tenant-admin',
    redirectUris: ['https://demo.example.org/*'],
    attributes: {
      'post.logout.redirect.uris': 'https://demo.example.org/*',
      managed_by: 'studio',
      instance_id: 'demo',
      artifact_key: 'tenant_admin_client',
    },
    webOrigins: ['https://demo.example.org'],
    rootUrl: 'https://demo.example.org',
    standardFlowEnabled: true,
    directAccessGrantsEnabled: true,
    serviceAccountsEnabled: true,
  },
  pluginOidcClients: [
    {
      requirement: ssfClientRequirement,
      clientRepresentation: {
        id: 'ssf-client-1',
        clientId: 'ssf',
        enabled: false,
        protocol: 'openid-connect',
        publicClient: false,
        rootUrl: '',
        redirectUris: [],
        webOrigins: [],
        standardFlowEnabled: false,
        implicitFlowEnabled: false,
        directAccessGrantsEnabled: false,
        serviceAccountsEnabled: false,
        attributes: {
          'post.logout.redirect.uris': '',
          managed_by: 'studio',
          instance_id: 'demo',
          artifact_key: 'plugin_client:ssf',
        },
      },
      protocolMappers: [
        {
          name: 'studio-ssf-audience',
          protocol: 'openid-connect',
          protocolMapper: 'oidc-audience-mapper',
          config: {
            'included.client.audience': 'ssf',
            'included.custom.audience': '',
            'id.token.claim': 'false',
            'access.token.claim': 'true',
            'lightweight.claim': 'false',
            'introspection.token.claim': 'true',
          },
        },
      ],
    },
  ],
  protocolMappers: [
    {
      name: 'instanceId',
      protocol: 'openid-connect',
      protocolMapper: 'oidc-usermodel-attribute-mapper',
      config: {
        'user.attribute': 'instanceId',
        'claim.name': 'instanceId',
      },
    },
  ],
  tenantAdminStatus: {
    tenantAdminExists: true,
    tenantAdminHasSystemAdmin: true,
  },
  tenantAdminRepresentation: {
    id: 'tenant-admin-user',
    username: 'tenant-admin',
    attributes: { managed_by: ['studio'], instance_id: ['demo'], artifact_key: ['tenant_admin'] },
  },
  keycloakClientSecret: 'secret',
  tenantAdminClientSecret: 'tenant-secret',
  systemAdminRole: {
    externalName: 'system_admin',
    attributes: {
      managed_by: ['studio'],
      instance_id: ['demo'],
      role_key: ['system_admin'],
    },
  },
}));

describe('provisioning-auth readers', () => {
  it('builds preflight and status from an injected Keycloak state reader', async () => {
    const preflight = createInstanceKeycloakPreflightReader(readState);
    const status = createInstanceKeycloakStatusReader(readState);

    await expect(preflight(input)).resolves.toEqual(
      expect.objectContaining({ overallStatus: 'ready' })
    );
    await expect(status(input)).resolves.toEqual(
      expect.objectContaining({
        realmExists: true,
        clientExists: true,
        clientSecretAligned: true,
      })
    );
  });

  it('keeps plugin OIDC alignment neutral for a missing realm without requirements', async () => {
    const status = createInstanceKeycloakStatusReader(
      vi.fn(async (): Promise<KeycloakReadState> => ({ realm: null }) as KeycloakReadState)
    );

    await expect(status({ ...input, pluginOidcClients: [] })).resolves.toMatchObject({
      realmExists: false,
      pluginOidcClientsAligned: true,
    });
    await expect(
      status({
        ...input,
        pluginOidcClients: [
          {
            contractVersion: '1.0',
            pluginId: 'ssf',
            clientId: 'ssf',
            audience: 'ssf',
            enabled: false,
          },
        ],
      })
    ).resolves.toMatchObject({
      realmExists: false,
      pluginOidcClientsAligned: false,
    });
  });

  it('maps state reader failures into blocked preflight and fallback plans', async () => {
    const failingReadState = vi.fn(async (): Promise<KeycloakReadState> => {
      throw new Error('keycloak unavailable');
    });
    const preflight = createInstanceKeycloakPreflightReader(
      failingReadState,
      () => 'mapped access error'
    );
    const plan = createInstanceKeycloakPlanReader(failingReadState, preflight);

    await expect(preflight(input)).resolves.toEqual(
      expect.objectContaining({
        overallStatus: 'blocked',
        checks: expect.arrayContaining([
          expect.objectContaining({
            checkKey: 'keycloak_admin_access',
            details: expect.objectContaining({ error: 'mapped access error' }),
          }),
        ]),
      })
    );
    await expect(plan(input)).resolves.toEqual(
      expect.objectContaining({ overallStatus: 'blocked' })
    );
  });

  it('keeps the proven Studio realm baseline applicable in live plans', async () => {
    const preflight = createInstanceKeycloakPreflightReader(readState);
    const plan = createInstanceKeycloakPlanReader(readState, preflight);

    await expect(plan({ ...input, realmBaselineApplicable: true })).resolves.toEqual(
      expect.objectContaining({
        steps: expect.arrayContaining([
          expect.objectContaining({
            stepKey: 'realm_baseline',
            details: expect.objectContaining({ applicable: true }),
          }),
          expect.objectContaining({
            stepKey: 'smtp_password',
            details: expect.objectContaining({ applicable: true }),
          }),
        ]),
      })
    );
  });

  it.each([undefined, null])(
    'blocks an unreadable expected service-account state (%s)',
    async (access) => {
      const stateReader = vi.fn(async (): Promise<KeycloakReadState> => ({
        ...(await readState(input)),
        tenantAdminServiceAccess: access,
      }));
      const preflight = createInstanceKeycloakPreflightReader(stateReader);
      const checks = await preflight(input);
      expect(checks.overallStatus).toBe('blocked');
      expect(checks.checks.find((check) => check.checkKey === 'tenant_admin_client')).toMatchObject(
        {
          status: 'blocked',
          details: { reasonCode: 'tenant_admin_service_access_unreadable' },
        }
      );
      const plan = await createInstanceKeycloakPlanReader(stateReader, preflight)(input);
      expect(plan.overallStatus).toBe('blocked');
      expect(plan.steps.find((step) => step.stepKey === 'tenant_admin_client')).toMatchObject({
        action: 'update',
        status: 'blocked',
      });
      const inconsistentPreflight = async () => ({ ...checks, overallStatus: 'ready' as const });
      expect(
        (await createInstanceKeycloakPlanReader(stateReader, inconsistentPreflight)(input))
          .overallStatus
      ).toBe('blocked');
    }
  );

  it('binds service-account default-role isolation and effective permissions into the plan fingerprint', async () => {
    let access: NonNullable<KeycloakReadState['tenantAdminServiceAccess']> = {
      defaultRealmRoleId: 'actual-default-id',
      defaultRealmRoleAssigned: true,
      directRoleNames: ['manage-users'],
      effectiveRoleNames: ['manage-users', 'view-identity-providers'],
      rolesSafe: false,
    };
    const stateReader = vi.fn(async (): Promise<KeycloakReadState> => ({
      ...(await readState(input)),
      tenantAdminServiceAccess: access,
    }));
    const plan = createInstanceKeycloakPlanReader(
      stateReader,
      createInstanceKeycloakPreflightReader(stateReader)
    );
    const before = await plan(input);
    expect(before.steps.find((step) => step.stepKey === 'tenant_admin_client')).toMatchObject({
      action: 'update',
      details: { serviceAccess: access },
    });
    access = {
      ...access,
      defaultRealmRoleAssigned: false,
      effectiveRoleNames: ['manage-users'],
      rolesSafe: true,
    };
    const after = await plan(input);
    expect(after.steps.find((step) => step.stepKey === 'tenant_admin_client')?.action).toBe(
      'verify'
    );
    expect(after.fingerprint).not.toBe(before.fingerprint);
    expect((await plan(input)).fingerprint).toBe(after.fingerprint);
    access = { ...access, effectiveRoleNames: ['manage-users', 'impersonation'], rolesSafe: false };
    const changedPermissions = await plan(input);
    expect(changedPermissions.fingerprint).not.toBe(after.fingerprint);
    expect(
      changedPermissions.steps.find((step) => step.stepKey === 'tenant_admin_client')?.action
    ).toBe('update');

    access = {
      ...access,
      effectiveRoleNames: ['manage-users'],
      rolesSafe: true,
      adminApiScope: { id: 'api-scope', assigned: false },
    };
    const missingScope = await plan(input);
    expect(missingScope.steps.find((step) => step.stepKey === 'tenant_admin_client')).toMatchObject(
      {
        action: 'update',
        details: {
          summaryKey: 'admin.instances.operations.keycloakSteps.tenantAdminApiScope.missing',
          serviceAccess: { adminApiScope: { id: 'api-scope', assigned: false } },
        },
      }
    );
    access = { ...access, adminApiScope: { id: 'api-scope', assigned: true } };
    const assignedScope = await plan(input);
    expect(assignedScope.steps.find((step) => step.stepKey === 'tenant_admin_client')?.action).toBe(
      'verify'
    );
    expect(assignedScope.fingerprint).not.toBe(missingScope.fingerprint);
  });

  it('marks tenant admin client drift as an update in the plan preview', async () => {
    const driftedReadState = vi.fn(async (): Promise<KeycloakReadState> => ({
      ...(await readState(input)),
      tenantAdminClientRepresentation: {
        id: 'tenant-admin-client-1',
        clientId: 'tenant-admin',
        redirectUris: ['https://legacy.example.org/callback'],
        attributes: {
          'post.logout.redirect.uris': 'https://legacy.example.org/logout',
          managed_by: 'studio',
          instance_id: 'demo',
          artifact_key: 'tenant_admin_client',
        },
        webOrigins: ['https://legacy.example.org'],
        rootUrl: 'https://legacy.example.org',
      },
    }));
    const preflight = createInstanceKeycloakPreflightReader(driftedReadState);
    const plan = createInstanceKeycloakPlanReader(driftedReadState, preflight);

    await expect(plan(input)).resolves.toEqual(
      expect.objectContaining({
        steps: expect.arrayContaining([
          expect.objectContaining({
            stepKey: 'tenant_admin_client',
            action: 'update',
            details: expect.objectContaining({
              clientExists: true,
              rootUrlMatch: false,
              redirectUrisMatch: false,
              logoutUrisMatch: false,
              webOriginsMatch: false,
            }),
          }),
        ]),
      })
    );
  });

  it('marks tenant admin flow flag drift as an update in the plan preview', async () => {
    const driftedReadState = vi.fn(async (): Promise<KeycloakReadState> => ({
      ...(await readState(input)),
      tenantAdminClientRepresentation: {
        ...(await readState(input)).tenantAdminClientRepresentation,
        directAccessGrantsEnabled: false,
        serviceAccountsEnabled: false,
        standardFlowEnabled: false,
      },
    }));
    const preflight = createInstanceKeycloakPreflightReader(driftedReadState);
    const plan = createInstanceKeycloakPlanReader(driftedReadState, preflight);

    await expect(plan(input)).resolves.toEqual(
      expect.objectContaining({
        steps: expect.arrayContaining([
          expect.objectContaining({
            stepKey: 'tenant_admin_client',
            action: 'update',
            details: expect.objectContaining({
              directAccessGrantsEnabledMatch: false,
              serviceAccountsEnabledMatch: false,
              standardFlowEnabledMatch: false,
            }),
          }),
        ]),
      })
    );
  });

  it('reports SSF client drift and verifies the exact disabled state after reconciliation', async () => {
    const currentState = await readState(input);
    const ssfClientState = currentState.pluginOidcClients[0];
    if (!ssfClientState) throw new Error('missing_ssf_client_state');
    const driftedReadState = vi.fn(async (): Promise<KeycloakReadState> => ({
      ...currentState,
      pluginOidcClients: [
        {
          ...ssfClientState,
          clientRepresentation: {
            ...ssfClientState.clientRepresentation,
            enabled: true,
            redirectUris: ['https://provider.example/callback'],
          },
        },
      ],
    }));
    const driftedPlan = createInstanceKeycloakPlanReader(
      driftedReadState,
      createInstanceKeycloakPreflightReader(driftedReadState)
    );
    const alignedPlan = createInstanceKeycloakPlanReader(
      readState,
      createInstanceKeycloakPreflightReader(readState)
    );

    await expect(driftedPlan(input)).resolves.toEqual(
      expect.objectContaining({
        steps: expect.arrayContaining([
          expect.objectContaining({ stepKey: 'plugin_client_ssf', action: 'update' }),
        ]),
      })
    );
    await expect(alignedPlan(input)).resolves.toEqual(
      expect.objectContaining({
        steps: expect.arrayContaining([
          expect.objectContaining({ stepKey: 'plugin_client_ssf', action: 'verify' }),
        ]),
      })
    );
  });
});
