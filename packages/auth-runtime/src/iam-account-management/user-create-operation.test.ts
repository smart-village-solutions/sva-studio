import { DEFAULT_ACCOUNT_INVITATION_TEMPLATE } from '@sva/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  synchronizeMailTemplate: vi.fn(),
  persistCreatedUser: vi.fn(),
  prepareCreatedUserAssignments: vi.fn(),
  ensureManagedRealmRolesExist: vi.fn(),
  resolveIdentityProviderForInstance: vi.fn(),
  resolveAuthConfigForInstance: vi.fn(),
  loadServerAccountInvitationTemplate: vi.fn(),
  readInstanceRegistryPluginTenantLifecycleRegistry: vi.fn(() => new Map()),
  persistPluginTenantLifecycleReconcileIntents: vi.fn(async () => []),
  provisionMainserverUserCredentials: vi.fn(),
  trackKeycloakCall: vi.fn(async (_operation: string, execute: () => Promise<unknown>) =>
    execute()
  ),
  withInstanceScopedDb: vi.fn(
    async (_instanceId: string, work: (client: object) => Promise<unknown>) => work({})
  ),
  logger: {
    error: vi.fn(),
  },
  accountCreateContribution: vi.fn(
    async ({
      execute,
    }: {
      execute: (context: { readClaims: () => Promise<unknown> }) => Promise<unknown>;
    }) => execute({ readClaims: async () => ({ attributes: {} }) })
  ),
  readAccountCreateContribution: vi.fn(),
}));

vi.mock('../iam-instance-registry/mail-template-sync.js', () => ({
  synchronizeMailTemplate: state.synchronizeMailTemplate,
}));
vi.mock('./user-create-persistence.js', () => ({
  persistCreatedUser: state.persistCreatedUser,
  prepareCreatedUserAssignments: state.prepareCreatedUserAssignments,
}));

vi.mock('./shared-managed-role-sync.js', () => ({
  ensureManagedRealmRolesExist: state.ensureManagedRealmRolesExist,
}));

vi.mock('./shared.js', () => ({
  logger: state.logger,
  resolveIdentityProviderForInstance: state.resolveIdentityProviderForInstance,
  trackKeycloakCall: state.trackKeycloakCall,
  withInstanceScopedDb: state.withInstanceScopedDb,
}));

vi.mock('../config.js', () => ({
  resolveAuthConfigForInstance: state.resolveAuthConfigForInstance,
}));

vi.mock('@sva/data-repositories/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/data-repositories/server')>()),
  loadServerAccountInvitationTemplate: state.loadServerAccountInvitationTemplate,
}));

vi.mock('../iam-instance-registry/plugin-activation-policy-snapshot.js', () => ({
  readInstanceRegistryPluginTenantLifecycleRegistry:
    state.readInstanceRegistryPluginTenantLifecycleRegistry,
  readAccountCreateContribution: state.readAccountCreateContribution,
}));

vi.mock('../iam-instance-registry/repository.js', () => ({
  withRegistryRepository: vi.fn(async (work: (repository: object) => Promise<unknown>) =>
    work({
      persistPluginTenantLifecycleReconcileIntents:
        state.persistPluginTenantLifecycleReconcileIntents,
    })
  ),
}));

vi.mock('./mainserver-user-provisioning.js', () => ({
  provisionMainserverUserCredentials: state.provisionMainserverUserCredentials,
}));

describe('executeCreateUser', () => {
  beforeEach(() => {
    state.synchronizeMailTemplate.mockResolvedValue({ status: 'synced' });
    vi.clearAllMocks();
    state.persistCreatedUser.mockResolvedValue({
      responseData: {
        id: 'account-1',
        keycloakSubject: 'kc-user-1',
        displayName: 'Alice Example',
        status: 'active',
        roles: [],
        mainserverUserApplicationSecretSet: false,
      },
      roleNames: [],
    });
    state.prepareCreatedUserAssignments.mockResolvedValue({
      effectiveRoleIds: [],
      effectiveRoles: [],
    });
    state.resolveAuthConfigForInstance.mockResolvedValue({
      clientId: 'sva-studio',
      redirectUri: 'https://tenant.example.test/auth/callback',
      postLogoutRedirectUri: 'https://tenant.example.test/',
    });
    state.loadServerAccountInvitationTemplate.mockResolvedValue({ revision: 0 });
    state.readInstanceRegistryPluginTenantLifecycleRegistry.mockReturnValue(new Map());
    state.persistPluginTenantLifecycleReconcileIntents.mockResolvedValue([]);
    state.provisionMainserverUserCredentials.mockResolvedValue(null);
    state.readAccountCreateContribution.mockReturnValue(state.accountCreateContribution);
  });

  it('creates a Core user without SSF claims when no plugin contribution is installed', async () => {
    state.readAccountCreateContribution.mockReturnValueOnce(undefined);
    const createUser = vi.fn(async () => ({ externalId: 'kc-user-1' }));
    const { executeCreateUser } = await import('./user-create-operation.js');

    await executeCreateUser({
      actor: { instanceId: 'instance-1', actorAccountId: 'actor-1' },
      actorSubject: 'kc-actor-1',
      identityProvider: {
        provider: { createUser, syncRoles: vi.fn(async () => undefined) },
        realm: 'tenant-realm',
        source: 'instance',
        clientId: 'tenant-admin',
        adminRealm: 'tenant-realm',
        executionMode: 'tenant_admin',
      },
      payload: {
        email: 'alice@example.com',
        roleIds: [],
        sendPasswordSetupEmail: false,
      },
    });

    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({ attributes: { instanceId: 'instance-1' } })
    );
    expect(state.accountCreateContribution).not.toHaveBeenCalled();
  }, 15_000);

  it('prepares a confirmed external person without activation, provisioning or invitation', async () => {
    state.readAccountCreateContribution.mockReturnValueOnce(undefined);
    const createUser = vi.fn(async () => ({ externalId: 'kc-user-1' }));
    const { executeCreateUser } = await import('./user-create-operation.js');

    const result = await executeCreateUser({
      actor: { instanceId: 'instance-1', actorAccountId: 'actor-1' },
      actorSubject: 'kc-actor-1',
      identityProvider: {
        provider: { createUser, syncRoles: vi.fn(async () => undefined) },
        realm: 'tenant-realm',
        source: 'instance',
        clientId: 'tenant-admin',
        adminRealm: 'tenant-realm',
        executionMode: 'tenant_admin',
      },
      payload: {
        email: 'alice@example.com',
        confirmedExternalOwner: true,
        roleIds: [],
        sendPasswordSetupEmail: false,
      },
    });

    expect(result.invitation.status).toBe('not_requested');
    expect(state.provisionMainserverUserCredentials).not.toHaveBeenCalled();
    expect(state.synchronizeMailTemplate).not.toHaveBeenCalled();
    expect(state.persistCreatedUser).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        payload: expect.objectContaining({
          status: 'inactive',
          roleIds: [],
          groupIds: [],
          sendPasswordSetupEmail: false,
        }),
      })
    );
    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false, attributes: { instanceId: 'instance-1' } })
    );
    expect(state.accountCreateContribution).not.toHaveBeenCalled();
  }, 15_000);

  it('stores the server default unless an authorized create choice overrides it', async () => {
    state.loadServerAccountInvitationTemplate.mockResolvedValue({
      revision: 2,
      defaultPurpose: 'ssf',
    });
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        syncRoles: vi.fn(async () => undefined),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };
    const { executeCreateUser } = await import('./user-create-operation.js');
    const base = {
      actor: { instanceId: 'instance-1', actorAccountId: 'actor-1' },
      actorSubject: 'kc-actor-1',
      identityProvider,
    };

    await executeCreateUser({
      ...base,
      payload: { email: 'alice@example.com', roleIds: [], sendPasswordSetupEmail: false },
    });
    expect(state.persistCreatedUser).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ payload: expect.objectContaining({ invitationPurpose: 'ssf' }) })
    );

    await executeCreateUser({
      ...base,
      payload: {
        email: 'bob@example.com',
        roleIds: [],
        invitationPurpose: 'studio',
        sendPasswordSetupEmail: false,
      },
    });
    expect(state.persistCreatedUser).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ payload: expect.objectContaining({ invitationPurpose: 'studio' }) })
    );
    expect(state.loadServerAccountInvitationTemplate).toHaveBeenCalledTimes(1);
  });

  it('fails closed before the Keycloak write when the installed contribution is not ready', async () => {
    state.accountCreateContribution.mockRejectedValueOnce(
      new Error('conflict:SSF-Mandant ist noch nicht bereit.')
    );
    const createUser = vi.fn(async () => ({ externalId: 'kc-user-1' }));
    const { executeCreateUser } = await import('./user-create-operation.js');

    await expect(
      executeCreateUser({
        actor: { instanceId: 'instance-1', actorAccountId: 'actor-1' },
        actorSubject: 'kc-actor-1',
        identityProvider: {
          provider: { createUser, syncRoles: vi.fn(async () => undefined) },
          realm: 'tenant-realm',
          source: 'instance',
          clientId: 'tenant-admin',
          adminRealm: 'tenant-realm',
          executionMode: 'tenant_admin',
        },
        payload: { email: 'alice@example.com', roleIds: [], sendPasswordSetupEmail: false },
      })
    ).rejects.toThrow('conflict:SSF-Mandant ist noch nicht bereit.');

    expect(createUser).not.toHaveBeenCalled();
  });

  it.each([
    { instanceIds: undefined },
    { instanceIds: ['bb-frankfurt'] },
    { instanceIds: ['bb-frankfurt-oder', 'other-instance'] },
  ])(
    'restores the Studio instance after Mainserver provisioning changed it to $instanceIds',
    async ({ instanceIds }) => {
      const attributes = {
        ...(instanceIds ? { instanceId: instanceIds } : {}),
        locale: ['de'],
        mainserverUserApplicationId: ['mainserver-app-1'],
        mainserverUserApplicationSecret: ['mainserver-secret-1'],
      };
      const getUserAttributes = vi
        .fn()
        .mockResolvedValueOnce(attributes)
        .mockResolvedValueOnce({ ...attributes, instanceId: ['bb-frankfurt-oder'] });
      const updateUser = vi.fn(async () => undefined);
      const { persistProvisionedMainserverCredentials } =
        await import('./mainserver-credential-persistence.js');

      await persistProvisionedMainserverCredentials({
        identityProvider: { getUserAttributes, updateUser },
        instanceId: 'bb-frankfurt-oder',
        keycloakSubject: 'kc-user-1',
        credentials: {
          dataProviderId: '4711',
          mainserverUserApplicationId: 'mainserver-app-1',
          mainserverUserApplicationSecret: 'mainserver-secret-1',
        },
        trackKeycloakCall: state.trackKeycloakCall,
      });

      expect(updateUser).toHaveBeenCalledExactlyOnceWith('kc-user-1', {
        attributes: { ...attributes, instanceId: ['bb-frankfurt-oder'] },
      });
      expect(getUserAttributes).toHaveBeenLastCalledWith(
        'kc-user-1',
        expect.arrayContaining([
          'instanceId',
          'mainserverUserApplicationId',
          'mainserverUserApplicationSecret',
        ])
      );
    }
  );

  it.each([
    { instanceIds: undefined },
    { instanceIds: ['bb-frankfurt'] },
    { instanceIds: ['bb-frankfurt-oder', 'other-instance'] },
  ])(
    'rejects a credential readback whose Studio instance is still $instanceIds',
    async ({ instanceIds }) => {
      const attributes = {
        mainserverUserApplicationId: ['mainserver-app-1'],
        mainserverUserApplicationSecret: ['mainserver-secret-1'],
      };
      const { persistProvisionedMainserverCredentials } =
        await import('./mainserver-credential-persistence.js');

      await expect(
        persistProvisionedMainserverCredentials({
          identityProvider: {
            getUserAttributes: vi
              .fn()
              .mockResolvedValueOnce({ ...attributes, instanceId: ['bb-frankfurt'] })
              .mockResolvedValueOnce({
                ...attributes,
                ...(instanceIds ? { instanceId: instanceIds } : {}),
              }),
            updateUser: vi.fn(async () => undefined),
          },
          instanceId: 'bb-frankfurt-oder',
          keycloakSubject: 'kc-user-1',
          credentials: {
            dataProviderId: '4711',
            mainserverUserApplicationId: 'mainserver-app-1',
            mainserverUserApplicationSecret: 'mainserver-secret-1',
          },
          trackKeycloakCall: state.trackKeycloakCall,
        })
      ).rejects.toMatchObject({ code: 'mainserver_instance_scope_mismatch', statusCode: 409 });
    }
  );

  it('skips the Keycloak write when the Mainserver attributes are already current', async () => {
    const updateUser = vi.fn(async () => undefined);
    const identityProvider = {
      provider: {
        getUserAttributes: vi.fn(async () => ({
          instanceId: ['instance-1'],
          locale: ['de'],
          mainserverUserApplicationId: ['mainserver-app-1'],
          mainserverUserApplicationSecret: ['mainserver-secret-1'],
        })),
        updateUser,
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { persistProvisionedMainserverCredentials } =
      await import('./mainserver-credential-persistence.js');
    await persistProvisionedMainserverCredentials({
      identityProvider: identityProvider.provider,
      instanceId: 'instance-1',
      keycloakSubject: 'kc-user-1',
      credentials: {
        dataProviderId: '4711',
        mainserverUserApplicationId: 'mainserver-app-1',
        mainserverUserApplicationSecret: 'mainserver-secret-1',
      },
      trackKeycloakCall: state.trackKeycloakCall,
    });

    expect(identityProvider.provider.getUserAttributes).toHaveBeenCalledWith('kc-user-1');
    expect(updateUser).not.toHaveBeenCalled();
  }, 15_000);

  it('rejects a partial canonical readback after writing provisioned credentials', async () => {
    const getUserAttributes = vi
      .fn()
      .mockResolvedValueOnce({ locale: ['de'] })
      .mockResolvedValueOnce({
        locale: ['de'],
        mainserverUserApplicationId: ['mainserver-app-1'],
      });
    const identityProvider = {
      provider: {
        getUserAttributes,
        updateUser: vi.fn(async () => undefined),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { persistProvisionedMainserverCredentials } =
      await import('./mainserver-credential-persistence.js');
    await expect(
      persistProvisionedMainserverCredentials({
        identityProvider: identityProvider.provider,
        instanceId: 'instance-1',
        keycloakSubject: 'kc-user-1',
        credentials: {
          dataProviderId: '4711',
          mainserverUserApplicationId: 'mainserver-app-1',
          mainserverUserApplicationSecret: 'mainserver-secret-1',
        },
        trackKeycloakCall: state.trackKeycloakCall,
      })
    ).rejects.toMatchObject({
      name: 'MainserverUserProvisioningError',
      code: 'mainserver_credentials_partial',
      statusCode: 409,
    });
    expect(getUserAttributes).toHaveBeenCalledTimes(2);
  });

  it('rejects a stale canonical readback after writing provisioned credentials', async () => {
    const { persistProvisionedMainserverCredentials } =
      await import('./mainserver-credential-persistence.js');

    await expect(
      persistProvisionedMainserverCredentials({
        identityProvider: {
          getUserAttributes: vi
            .fn()
            .mockResolvedValueOnce({})
            .mockResolvedValueOnce({
              mainserverUserApplicationId: ['other-app'],
              mainserverUserApplicationSecret: ['other-secret'],
            }),
          updateUser: vi.fn(async () => undefined),
        },
        instanceId: 'instance-1',
        keycloakSubject: 'kc-user-1',
        credentials: {
          dataProviderId: '4711',
          mainserverUserApplicationId: 'mainserver-app-1',
          mainserverUserApplicationSecret: 'mainserver-secret-1',
        },
        trackKeycloakCall: state.trackKeycloakCall,
      })
    ).rejects.toMatchObject({ code: 'mainserver_credentials_stale', statusCode: 409 });
  });

  it('normalizes provisioned credentials identically for the write and expected fingerprint', async () => {
    const updateUser = vi.fn(async () => undefined);
    const { persistProvisionedMainserverCredentials } =
      await import('./mainserver-credential-persistence.js');

    await expect(
      persistProvisionedMainserverCredentials({
        identityProvider: {
          getUserAttributes: vi
            .fn()
            .mockResolvedValueOnce({})
            .mockResolvedValueOnce({
              instanceId: ['instance-1'],
              mainserverUserApplicationId: ['mainserver-app-1'],
              mainserverUserApplicationSecret: ['mainserver-secret-1'],
            }),
          updateUser,
        },
        instanceId: 'instance-1',
        keycloakSubject: 'kc-user-1',
        credentials: {
          dataProviderId: '4711',
          mainserverUserApplicationId: '  mainserver-app-1  ',
          mainserverUserApplicationSecret: '  mainserver-secret-1  ',
        },
        trackKeycloakCall: state.trackKeycloakCall,
      })
    ).resolves.toBeUndefined();
    expect(updateUser).toHaveBeenCalledWith('kc-user-1', {
      attributes: {
        instanceId: ['instance-1'],
        mainserverUserApplicationId: ['mainserver-app-1'],
        mainserverUserApplicationSecret: ['mainserver-secret-1'],
      },
    });
  });

  it('rejects empty normalized credentials before reading or updating keycloak', async () => {
    const getUserAttributes = vi.fn();
    const updateUser = vi.fn();
    const { persistProvisionedMainserverCredentials } =
      await import('./mainserver-credential-persistence.js');

    await expect(
      persistProvisionedMainserverCredentials({
        identityProvider: { getUserAttributes, updateUser },
        instanceId: 'instance-1',
        keycloakSubject: 'kc-user-1',
        credentials: {
          dataProviderId: '4711',
          mainserverUserApplicationId: '   ',
          mainserverUserApplicationSecret: 'mainserver-secret-1',
        },
        trackKeycloakCall: state.trackKeycloakCall,
      })
    ).rejects.toMatchObject({ code: 'invalid_response', statusCode: 502 });
    expect(getUserAttributes).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('reports an unavailable canonical readback after writing provisioned credentials', async () => {
    const { persistProvisionedMainserverCredentials } =
      await import('./mainserver-credential-persistence.js');

    await expect(
      persistProvisionedMainserverCredentials({
        identityProvider: {
          getUserAttributes: vi
            .fn()
            .mockResolvedValueOnce({})
            .mockRejectedValueOnce(new Error('keycloak unavailable')),
          updateUser: vi.fn(async () => undefined),
        },
        instanceId: 'instance-1',
        keycloakSubject: 'kc-user-1',
        credentials: {
          dataProviderId: '4711',
          mainserverUserApplicationId: 'mainserver-app-1',
          mainserverUserApplicationSecret: 'mainserver-secret-1',
        },
        trackKeycloakCall: state.trackKeycloakCall,
      })
    ).rejects.toMatchObject({
      code: 'mainserver_credentials_unavailable',
      statusCode: 503,
      retryable: true,
    });
  });

  it('creates a user without sending an invite when the payload disables it', async () => {
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        syncRoles: vi.fn(async () => undefined),
        executeActionsEmail: vi.fn(async () => undefined),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    const result = await executeCreateUser({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
      },
      actorSubject: 'kc-actor-1',
      identityProvider,
      payload: {
        email: 'alice@example.com',
        firstName: 'Alice',
        roleIds: [],
        sendPasswordSetupEmail: false,
      },
    });

    expect(identityProvider.provider.executeActionsEmail).not.toHaveBeenCalled();
    expect(result.invitation.status).toBe('not_requested');
  }, 15_000);

  it('does not schedule an SSF reconcile after creating a user', async () => {
    const ssfLifecycle = {
      pluginId: 'ssf',
      contractRevision: 'ssf-contract-1',
      operations: [],
      readinessChecks: [],
    };
    state.readInstanceRegistryPluginTenantLifecycleRegistry.mockReturnValue(
      new Map([['ssf', ssfLifecycle]])
    );
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        syncRoles: vi.fn(async () => undefined),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    await executeCreateUser({
      actor: { instanceId: 'instance-1', actorAccountId: 'actor-1' },
      actorSubject: 'kc-actor-1',
      identityProvider,
      payload: {
        email: 'alice@example.com',
        roleIds: [],
        sendPasswordSetupEmail: false,
      },
    });

    expect(state.persistPluginTenantLifecycleReconcileIntents).not.toHaveBeenCalled();
  });

  it('does not invoke a failing SSF reconcile scheduler after commit', async () => {
    state.readInstanceRegistryPluginTenantLifecycleRegistry.mockReturnValue(
      new Map([
        [
          'ssf',
          {
            pluginId: 'ssf',
            contractRevision: 'ssf-contract-1',
            operations: [],
            readinessChecks: [],
          },
        ],
      ])
    );
    state.persistPluginTenantLifecycleReconcileIntents.mockRejectedValueOnce(
      new Error('registry unavailable')
    );
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        syncRoles: vi.fn(async () => undefined),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    await expect(
      executeCreateUser({
        actor: {
          instanceId: 'instance-1',
          actorAccountId: 'actor-1',
          requestId: 'req-1',
          traceId: 'trace-1',
        },
        actorSubject: 'kc-actor-1',
        identityProvider,
        payload: {
          email: 'alice@example.com',
          roleIds: [],
          sendPasswordSetupEmail: false,
        },
      })
    ).resolves.toMatchObject({ invitation: { status: 'not_requested' } });

    expect(state.persistPluginTenantLifecycleReconcileIntents).not.toHaveBeenCalled();
  });

  it('keeps personal Mainserver provisioning active for a normally created technical account', async () => {
    state.prepareCreatedUserAssignments.mockResolvedValueOnce({
      effectiveRoleIds: ['role-system-admin'],
      effectiveRoles: [{ role_name: 'system_admin' }],
    });
    state.provisionMainserverUserCredentials.mockResolvedValue({
      mainserverUserApplicationId: 'mainserver-app-1',
      mainserverUserApplicationSecret: 'mainserver-secret-1',
    });
    state.persistCreatedUser.mockResolvedValue({
      responseData: {
        id: 'account-1',
        keycloakSubject: 'kc-user-1',
        displayName: 'Alice Example',
        status: 'active',
        roles: [],
        mainserverUserApplicationSecretSet: false,
      },
      roleNames: ['system_admin'],
    });
    let attributes: Record<string, readonly string[]> = { locale: ['de'] };
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        getUserAttributes: vi.fn(async () => attributes),
        updateUser: vi.fn(async (_subject: string, payload: { attributes: typeof attributes }) => {
          attributes = payload.attributes;
        }),
        syncRoles: vi.fn(async () => undefined),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    await executeCreateUser({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
      actorSubject: 'kc-actor-1',
      identityProvider,
      payload: {
        email: 'alice@example.com',
        firstName: 'Alice',
        lastName: 'Example',
        isTechnicalAccount: true,
        roleIds: [],
        sendPasswordSetupEmail: false,
      },
    });

    expect(state.persistCreatedUser).toHaveBeenCalled();
    expect(identityProvider.provider.syncRoles).toHaveBeenCalledWith('kc-user-1', ['system_admin']);
    expect(state.provisionMainserverUserCredentials).toHaveBeenCalledWith({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
      actorSubject: 'kc-actor-1',
      keycloakSubject: 'kc-user-1',
      payload: {
        email: 'alice@example.com',
        firstName: 'Alice',
        lastName: 'Example',
        invitationPurpose: 'studio',
        isTechnicalAccount: true,
        roleIds: [],
        sendPasswordSetupEmail: false,
      },
    });
    expect(identityProvider.provider.getUserAttributes).toHaveBeenCalledWith('kc-user-1');
    expect(identityProvider.provider.updateUser).toHaveBeenCalledWith('kc-user-1', {
      attributes: {
        instanceId: ['instance-1'],
        locale: ['de'],
        mainserverUserApplicationId: ['mainserver-app-1'],
        mainserverUserApplicationSecret: ['mainserver-secret-1'],
      },
    });
    expect(identityProvider.provider.syncRoles.mock.invocationCallOrder[0]).toBeLessThan(
      state.persistCreatedUser.mock.invocationCallOrder[0] ?? 0
    );
    expect(identityProvider.provider.syncRoles.mock.invocationCallOrder[0]).toBeLessThan(
      state.provisionMainserverUserCredentials.mock.invocationCallOrder[0] ?? 0
    );
    expect(state.provisionMainserverUserCredentials.mock.invocationCallOrder[0]).toBeLessThan(
      identityProvider.provider.updateUser.mock.invocationCallOrder[0] ?? 0
    );
  });

  it('keeps the local user active when Mainserver provisioning fails after persistence', async () => {
    state.provisionMainserverUserCredentials.mockRejectedValue(new Error('mainserver unavailable'));
    const deactivateUser = vi.fn(async () => undefined);
    state.resolveIdentityProviderForInstance.mockResolvedValue({
      provider: { deactivateUser },
      realm: 'tenant-realm',
      source: 'instance',
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin',
    });
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        syncRoles: vi.fn(async () => undefined),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    const result = await executeCreateUser({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
      actorSubject: 'kc-actor-1',
      identityProvider,
      payload: {
        email: 'alice@example.com',
        firstName: 'Alice',
        roleIds: [],
        sendPasswordSetupEmail: false,
      },
    });

    expect(result.user).toMatchObject({
      id: 'account-1',
      keycloakSubject: 'kc-user-1',
      mainserverUserApplicationSecretSet: false,
    });
    expect(result.invitation.status).toBe('not_requested');
    expect(state.resolveIdentityProviderForInstance).not.toHaveBeenCalled();
    expect(deactivateUser).not.toHaveBeenCalled();
    expect(state.logger.error).toHaveBeenCalledWith(
      'IAM user mainserver provisioning failed',
      expect.objectContaining({
        workspace_id: 'instance-1',
      })
    );
  });

  it('keeps the local user active when persisting provisioned Mainserver attributes back to Keycloak fails', async () => {
    state.provisionMainserverUserCredentials.mockResolvedValue({
      mainserverUserApplicationId: 'mainserver-app-1',
      mainserverUserApplicationSecret: 'mainserver-secret-1',
    });
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        getUserAttributes: vi.fn(async () => ({
          locale: ['de'],
        })),
        updateUser: vi.fn(async () => {
          throw new Error('update failed');
        }),
        syncRoles: vi.fn(async () => undefined),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    const result = await executeCreateUser({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
      actorSubject: 'kc-actor-1',
      identityProvider,
      payload: {
        email: 'alice@example.com',
        firstName: 'Alice',
        roleIds: [],
        sendPasswordSetupEmail: false,
      },
    });

    expect(result.user).toMatchObject({
      id: 'account-1',
      keycloakSubject: 'kc-user-1',
      mainserverUserApplicationSecretSet: false,
    });
    expect(state.logger.error).toHaveBeenCalledWith(
      'IAM user mainserver provisioning failed',
      expect.objectContaining({
        workspace_id: 'instance-1',
      })
    );
  });

  it('sends an UPDATE_PASSWORD invitation after successful creation when requested', async () => {
    const executeActionsEmail = vi.fn(async function (
      this: { assertWriteAvailability: () => void },
      _userId: string,
      _input: {
        actions: readonly string[];
        clientId?: string;
        redirectUri?: string;
      }
    ) {
      this.assertWriteAvailability();
    });
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        syncRoles: vi.fn(async () => undefined),
        listUsers: vi.fn(async () => [{ externalId: 'kc-user-1', email: 'alice@example.com' }]),
        assertWriteAvailability: vi.fn(),
        executeActionsEmail,
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    const result = await executeCreateUser({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
      },
      actorSubject: 'kc-actor-1',
      identityProvider,
      payload: {
        email: 'alice@example.com',
        firstName: 'Alice',
        roleIds: [],
        sendPasswordSetupEmail: true,
      },
    });

    expect(identityProvider.provider.executeActionsEmail).toHaveBeenCalledWith('kc-user-1', {
      actions: ['VERIFY_EMAIL', 'UPDATE_PASSWORD'],
      clientId: 'sva-studio',
      redirectUri: 'https://tenant.example.test/auth/callback',
    });
    expect(identityProvider.provider.assertWriteAvailability).toHaveBeenCalledTimes(1);
    expect(result.invitation.status).toBe('sent');
  });

  it('keeps user creation successful and blocks an invitation when automatic synchronization fails', async () => {
    state.synchronizeMailTemplate.mockResolvedValue({ status: 'failed' });
    state.resolveAuthConfigForInstance.mockResolvedValue({
      clientId: 'sva-studio',
      redirectUri: 'https://tenant.example.test/auth/callback',
      postLogoutRedirectUri: 'https://tenant.example.test/',
      accountInvitationTemplate: { ...DEFAULT_ACCOUNT_INVITATION_TEMPLATE, revision: 2 },
      tenantDisplayName: 'Demo',
      tenantHomepageUrl: 'https://tenant.example.test/',
    });
    const executeActionsEmail = vi.fn(async () => undefined);
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        syncRoles: vi.fn(async () => undefined),
        listUsers: vi.fn(async () => [{ externalId: 'kc-user-1', email: 'alice@example.com' }]),
        executeActionsEmail,
        getRealmEmailTheme: vi.fn(async () => 'sva-kern2'),
        getRealmLocalizationTexts: vi.fn(async () => ({})),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    const result = await executeCreateUser({
      actor: { instanceId: 'instance-1', actorAccountId: 'actor-1' },
      actorSubject: 'kc-actor-1',
      identityProvider,
      payload: {
        email: 'alice@example.com',
        firstName: 'Alice',
        roleIds: [],
        sendPasswordSetupEmail: true,
      },
    });

    expect(result.user.id).toBe('account-1');
    expect(result.invitation).toMatchObject({
      status: 'failed',
      error: { code: 'invitation_template_not_synchronized', retryable: false },
    });
    expect(executeActionsEmail).not.toHaveBeenCalled();
  });

  it('sends a confirmed invitation without rewriting realm texts or theme', async () => {
    state.resolveAuthConfigForInstance.mockResolvedValue({
      clientId: 'sva-studio',
      redirectUri: 'https://tenant.example.test/auth/callback',
      postLogoutRedirectUri: 'https://tenant.example.test/',
      accountInvitationTemplate: { ...DEFAULT_ACCOUNT_INVITATION_TEMPLATE, revision: 3 },
      tenantDisplayName: 'Demo',
      tenantHomepageUrl: 'https://tenant.example.test/',
    });
    let emailTheme = 'base';
    let messages: Readonly<Record<string, string>> = {};
    const executeActionsEmail = vi.fn(async () => undefined);
    const updateRealmLocalizationTexts = vi.fn(
      async (_locale: string, values: Readonly<Record<string, string>>) => {
        messages = { ...messages, ...values };
      }
    );
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        syncRoles: vi.fn(async () => undefined),
        listUsers: vi.fn(async () => [{ externalId: 'kc-user-1', email: 'alice@example.com' }]),
        executeActionsEmail,
        getRealmEmailTheme: vi.fn(async () => emailTheme),
        getRealmLocalizationTexts: vi.fn(async () => messages),
        updateRealmEmailTheme: vi.fn(async (value: string) => {
          emailTheme = value;
        }),
        updateRealmLocalizationTexts,
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    const result = await executeCreateUser({
      actor: { instanceId: 'instance-1', actorAccountId: 'actor-1' },
      actorSubject: 'kc-actor-1',
      identityProvider,
      payload: {
        email: 'alice@example.com',
        firstName: 'Alice',
        roleIds: [],
        sendPasswordSetupEmail: true,
      },
    });

    expect(identityProvider.provider.updateRealmEmailTheme).not.toHaveBeenCalled();
    expect(updateRealmLocalizationTexts).not.toHaveBeenCalled();
    expect(executeActionsEmail).toHaveBeenCalledTimes(1);
    expect(result.invitation.status).toBe('sent');
  });

  it('keeps user creation successful and marks the invitation as failed when email delivery fails', async () => {
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        syncRoles: vi.fn(async () => undefined),
        listUsers: vi.fn(async () => [{ externalId: 'kc-user-1', email: 'alice@example.com' }]),
        executeActionsEmail: vi.fn(async () => {
          throw new Error('smtp failed');
        }),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    const result = await executeCreateUser({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
      actorSubject: 'kc-actor-1',
      identityProvider,
      payload: {
        email: 'alice@example.com',
        firstName: 'Alice',
        roleIds: [],
        sendPasswordSetupEmail: true,
      },
    });

    expect(result.user.id).toBe('account-1');
    expect(result).toMatchObject({
      invitation: {
        status: 'failed',
        error: {
          code: 'internal_error',
          message: 'Einladungs-E-Mail konnte nicht versendet werden.',
          retryable: false,
        },
      },
    });
    expect(state.logger.error).toHaveBeenCalledWith(
      'IAM user invitation email failed',
      expect.objectContaining({
        workspace_id: 'instance-1',
      })
    );
  });

  it('waits until the created Keycloak user is queryable before sending the invitation email', async () => {
    vi.useFakeTimers();
    const listUsers = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ externalId: 'kc-user-1', email: 'alice@example.com' }]);
    const executeActionsEmail = vi.fn(async () => undefined);
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        syncRoles: vi.fn(async () => undefined),
        listUsers,
        executeActionsEmail,
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    const resultPromise = executeCreateUser({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
      },
      actorSubject: 'kc-actor-1',
      identityProvider,
      payload: {
        email: 'alice@example.com',
        firstName: 'Alice',
        roleIds: [],
        sendPasswordSetupEmail: true,
      },
    });

    await vi.runAllTimersAsync();
    const result = await resultPromise;

    expect(result.invitation.status).toBe('sent');
    expect(listUsers).toHaveBeenCalledTimes(2);
    expect(listUsers).toHaveBeenNthCalledWith(1, { email: 'alice@example.com' });
    expect(listUsers).toHaveBeenNthCalledWith(2, { email: 'alice@example.com' });
    expect(executeActionsEmail).toHaveBeenCalledWith('kc-user-1', {
      actions: ['VERIFY_EMAIL', 'UPDATE_PASSWORD'],
      clientId: 'sva-studio',
      redirectUri: 'https://tenant.example.test/auth/callback',
    });

    vi.useRealTimers();
  });

  it('returns a precise invitation failure when the created user does not become queryable in Keycloak in time', async () => {
    vi.useFakeTimers();
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        syncRoles: vi.fn(async () => undefined),
        listUsers: vi.fn(async () => []),
        executeActionsEmail: vi.fn(async () => undefined),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    const resultPromise = executeCreateUser({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
      actorSubject: 'kc-actor-1',
      identityProvider,
      payload: {
        email: 'alice@example.com',
        firstName: 'Alice',
        roleIds: [],
        sendPasswordSetupEmail: true,
      },
    });

    await vi.runAllTimersAsync();
    const result = await resultPromise;

    expect(result).toMatchObject({
      invitation: {
        status: 'failed',
        error: {
          code: 'keycloak_user_not_ready',
          retryable: true,
        },
      },
    });
    expect(identityProvider.provider.executeActionsEmail).not.toHaveBeenCalled();

    vi.useRealTimers();
  });

  it('ensures managed realm roles exist before syncing mapped roles to the created identity user', async () => {
    const assignments = {
      effectiveRoleIds: ['role-system-admin', 'role-editor'],
      effectiveRoles: [{ role_name: 'system_admin' }, { role_name: 'editor' }],
    };
    state.prepareCreatedUserAssignments.mockResolvedValueOnce(assignments);
    state.persistCreatedUser.mockResolvedValue({
      responseData: {
        id: 'account-1',
        keycloakSubject: 'kc-user-1',
        displayName: 'Alice Example',
        status: 'active',
        roles: [],
        mainserverUserApplicationSecretSet: false,
      },
      roleNames: ['system_admin', 'editor'],
    });
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        syncRoles: vi.fn(async () => undefined),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');
    await executeCreateUser({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
      actorSubject: 'kc-actor-1',
      identityProvider,
      payload: {
        email: 'alice@example.com',
        firstName: 'Alice',
        roleIds: ['role-1', 'role-2'],
        sendPasswordSetupEmail: false,
      },
    });

    expect(state.ensureManagedRealmRolesExist).toHaveBeenCalledWith({
      instanceId: 'instance-1',
      identityProvider,
      roleKeys: ['system_admin'],
      actorAccountId: 'actor-1',
      requestId: 'req-1',
      traceId: 'trace-1',
    });
    expect(identityProvider.provider.syncRoles).toHaveBeenCalledWith('kc-user-1', ['system_admin']);
    expect(state.persistCreatedUser).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ assignments })
    );
  });

  it('deletes the created external user through the same provider when persistence fails', async () => {
    state.persistCreatedUser.mockRejectedValue(new Error('db write failed'));
    const deleteUser = vi.fn(async () => undefined);
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        deleteUser,
        syncRoles: vi.fn(async () => undefined),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');

    await expect(
      executeCreateUser({
        actor: {
          instanceId: 'instance-1',
          actorAccountId: 'actor-1',
          requestId: 'req-1',
          traceId: 'trace-1',
        },
        actorSubject: 'kc-actor-1',
        identityProvider,
        payload: {
          email: 'alice@example.com',
          firstName: 'Alice',
          roleIds: [],
          sendPasswordSetupEmail: false,
        },
      })
    ).rejects.toThrow('db write failed');

    expect(deleteUser).toHaveBeenCalledWith('kc-user-1');
    expect(state.provisionMainserverUserCredentials).not.toHaveBeenCalled();
    expect(state.logger.error).toHaveBeenCalledWith(
      'IAM user creation failed',
      expect.objectContaining({
        workspace_id: 'instance-1',
      })
    );
  });

  it('logs compensation failures when the created external user cannot be deleted', async () => {
    state.persistCreatedUser.mockRejectedValue(new Error('db write failed'));
    const identityProvider = {
      provider: {
        createUser: vi.fn(async () => ({ externalId: 'kc-user-1' })),
        deleteUser: vi.fn(async () => {
          throw new Error('delete failed');
        }),
        syncRoles: vi.fn(async () => undefined),
      },
      realm: 'tenant-realm',
      source: 'instance' as const,
      clientId: 'tenant-admin',
      adminRealm: 'tenant-realm',
      executionMode: 'tenant_admin' as const,
    };

    const { executeCreateUser } = await import('./user-create-operation.js');

    await expect(
      executeCreateUser({
        actor: {
          instanceId: 'instance-1',
          actorAccountId: 'actor-1',
          requestId: 'req-1',
          traceId: 'trace-1',
        },
        actorSubject: 'kc-actor-1',
        identityProvider,
        payload: {
          email: 'alice@example.com',
          firstName: 'Alice',
          roleIds: [],
          sendPasswordSetupEmail: false,
        },
      })
    ).rejects.toThrow('db write failed');

    expect(state.logger.error).toHaveBeenCalledWith(
      'IAM user create compensation failed',
      expect.objectContaining({
        workspace_id: 'instance-1',
      })
    );
  });
});
