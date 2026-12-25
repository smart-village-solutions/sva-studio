import { standardEditorPermissionKeys, resolveStandardEditorPermissionScope } from '@sva/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EffectivePermission } from '@sva/iam-core';

import {
  authorizeMainserverCreatePrincipal,
  authorizeMainserverDataProviderAccess,
  authorizeMainserverDataProviderAccessBatch,
} from './mainserver-content-authorization.js';

const state = vi.hoisted(() => ({
  loadBinding: vi.fn(),
  readCredentials: vi.fn(),
}));

vi.mock('./mainserver-data-provider-bindings.js', () => ({
  loadCurrentMainserverDataProviderBinding: state.loadBinding,
}));

vi.mock('../mainserver-effective-credentials.js', () => ({
  readEffectiveSvaMainserverCredentialsWithStatus: state.readCredentials,
}));

const permission = (accessScope?: 'all' | 'organization' | 'own'): EffectivePermission =>
  ({
    action: 'news.update',
    resourceType: 'news',
    ...(accessScope ? { accessScope } : {}),
  }) as EffectivePermission;

const context = {
  instanceId: 'instance-1',
  keycloakSubject: 'subject-1',
  actorAccountId: '11111111-1111-4111-8111-111111111111',
  activeOrganizationId: '22222222-2222-4222-8222-222222222222',
  action: 'news.update',
  contentType: 'news.article',
  contentId: 'news-1',
  actingPrincipalType: 'user',
  credentialFingerprint: 'a'.repeat(64),
  contentAuthorPolicy: 'org_or_personal' as const,
} as const;

describe('Mainserver content authorization', () => {
  beforeEach(() => {
    process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE = 'automatic';
    state.loadBinding.mockReset();
    state.readCredentials.mockReset();
    state.readCredentials.mockImplementation(async (input: { actingPrincipalType: string }) => ({
      status: 'ok',
      source: input.actingPrincipalType,
      credentials: { apiKey: 'key', apiSecret: 'secret' },
      credentialFingerprint:
        input.actingPrincipalType === 'organization' ? 'b'.repeat(64) : 'a'.repeat(64),
    }));
  });

  afterEach(() => {
    delete process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE;
  });

  it('enforces the create scope against the selected principal', () => {
    expect(
      authorizeMainserverCreatePrincipal({
        ...context,
        permissions: [permission('own')],
        actingPrincipalType: 'user',
      }).allowed
    ).toBe(true);
    expect(
      authorizeMainserverCreatePrincipal({
        ...context,
        permissions: [permission('own')],
        actingPrincipalType: 'organization',
      }).allowed
    ).toBe(false);
    expect(
      authorizeMainserverCreatePrincipal({
        ...context,
        permissions: [permission('organization')],
        actingPrincipalType: 'user',
      }).allowed
    ).toBe(true);
    expect(
      authorizeMainserverCreatePrincipal({
        ...context,
        permissions: [permission('organization')],
        actingPrincipalType: 'organization',
      }).allowed
    ).toBe(true);
  });

  it.each([
    ['own', 'user', true],
    ['own', 'organization', false],
    ['organization', 'user', true],
    ['organization', 'organization', true],
    ['all', 'user', true],
    ['all', 'organization', true],
  ] as const)(
    'evaluates create scope %s for the %s principal',
    (accessScope, actingPrincipalType, expectedAllowed) => {
      expect(
        authorizeMainserverCreatePrincipal({
          ...context,
          permissions: [permission(accessScope)],
          actingPrincipalType,
        })
      ).toMatchObject({
        allowed: expectedAllowed,
        authorizationMode: 'exact',
        resolverMode: 'automatic',
      });
    }
  );

  it('keeps verified personal reads available when the organization lookup fails', async () => {
    const input = {
      ...context,
      action: 'news.read',
      dataProviderId: 'personal-provider',
      editorialRead: true as const,
      permissions: [{ ...permission('organization'), action: 'news.read' }],
    };
    state.readCredentials.mockResolvedValueOnce({ status: 'identity_provider_unavailable' });
    state.loadBinding.mockResolvedValue({ dataProviderId: 'personal-provider' });
    await expect(authorizeMainserverDataProviderAccess(input)).resolves.toMatchObject({
      allowed: true,
      reason: 'allowed',
    });
    expect(state.readCredentials).toHaveBeenCalledWith(
      expect.objectContaining({ actingPrincipalType: 'organization', editorialRead: true })
    );

    await expect(authorizeMainserverDataProviderAccess(input)).resolves.toMatchObject({
      allowed: false,
      reason: 'data_provider_mismatch',
    });
    await expect(
      authorizeMainserverDataProviderAccess({
        ...input,
        dataProviderId: '',
        permissions: [{ ...permission('all'), action: 'news.read' }],
      })
    ).resolves.toMatchObject({ allowed: true });
  });

  it.each(['automatic', 'shadow', 'compatibility'])(
    'requires a confirmed personal owner for writes under org_only in %s mode',
    async (mode) => {
      process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE = mode;
      state.loadBinding.mockResolvedValue({ dataProviderId: 'personal-provider' });
      const input = {
        ...context,
        contentAuthorPolicy: 'org_only' as const,
        permissions: [permission('own')],
      };
      await expect(
        authorizeMainserverDataProviderAccess({ ...input, dataProviderId: 'personal-provider' })
      ).resolves.toMatchObject({ allowed: true, authorizationMode: 'exact' });
      await expect(
        authorizeMainserverDataProviderAccess({
          ...input,
          permissions: [permission('all')],
          dataProviderId: 'other-provider',
        })
      ).resolves.toMatchObject({ allowed: false, reason: 'data_provider_mismatch' });
      await expect(
        authorizeMainserverDataProviderAccess({
          ...input,
          action: 'content.publish',
          dataProviderId: 'personal-provider',
        })
      ).resolves.toMatchObject({ allowed: false, reason: 'forbidden' });
      expect(state.readCredentials).not.toHaveBeenCalled();
    }
  );

  it('fails closed while the current own binding is missing', async () => {
    state.loadBinding.mockResolvedValue(undefined);
    await expect(
      authorizeMainserverDataProviderAccess({
        ...context,
        permissions: [permission('own')],
        dataProviderId: 'provider-foreign',
      })
    ).resolves.toEqual({
      allowed: false,
      authorizationMode: 'exact',
      reason: 'forbidden',
      resolverMode: 'automatic',
    });
  });

  it('authorizes an unbound source only with global transfer scope', async () => {
    const transferContext = {
      ...context,
      action: 'content.transferOwnership',
      permissions: [
        {
          action: 'content.transferOwnership',
          resourceType: 'content',
          accessScope: 'all',
        } as EffectivePermission,
      ],
      dataProviderId: 'provider-orphaned',
    };

    await expect(authorizeMainserverDataProviderAccess(transferContext)).resolves.toMatchObject({
      allowed: true,
      authorizationMode: 'exact',
    });
    expect(state.loadBinding).not.toHaveBeenCalled();

    await expect(
      authorizeMainserverDataProviderAccess({
        ...transferContext,
        permissions: [
          {
            action: 'content.transferOwnership',
            resourceType: 'content',
            accessScope: 'own',
          } as EffectivePermission,
        ],
      })
    ).resolves.toMatchObject({ allowed: false, reason: 'forbidden' });
  });

  it('rejects a missing DataProvider as an upstream contract failure', async () => {
    await expect(
      authorizeMainserverDataProviderAccess({
        ...context,
        permissions: [permission('own')],
        dataProviderId: '   ',
      })
    ).resolves.toEqual({
      allowed: false,
      authorizationMode: 'exact',
      reason: 'data_provider_missing',
      resolverMode: 'automatic',
    });
    expect(state.readCredentials).not.toHaveBeenCalled();
  });

  it('enforces the provider once the own binding is verified', async () => {
    state.loadBinding.mockResolvedValue({ dataProviderId: 'provider-user' });
    await expect(
      authorizeMainserverDataProviderAccess({
        ...context,
        permissions: [permission('own')],
        dataProviderId: 'provider-user',
      })
    ).resolves.toMatchObject({ allowed: true, authorizationMode: 'exact' });
    await expect(
      authorizeMainserverDataProviderAccess({
        ...context,
        permissions: [permission('own')],
        dataProviderId: 'provider-foreign',
      })
    ).resolves.toEqual({
      allowed: false,
      authorizationMode: 'exact',
      reason: 'data_provider_mismatch',
      resolverMode: 'automatic',
    });
  });

  it('fails closed for org_or_personal until both bindings are current', async () => {
    state.loadBinding.mockImplementation(async (input: { principalType: string }) =>
      input.principalType === 'user' ? { dataProviderId: 'provider-user' } : undefined
    );
    await expect(
      authorizeMainserverDataProviderAccess({
        ...context,
        permissions: [permission('organization')],
        dataProviderId: 'provider-foreign',
      })
    ).resolves.toMatchObject({
      allowed: false,
      authorizationMode: 'exact',
      reason: 'forbidden',
    });
  });

  it('allows a matching organization binding without a personal binding', async () => {
    state.loadBinding.mockImplementation(async (input: { principalType: string }) =>
      input.principalType === 'organization'
        ? { dataProviderId: 'provider-organization' }
        : undefined
    );

    await expect(
      authorizeMainserverDataProviderAccess({
        ...context,
        permissions: [permission('organization')],
        dataProviderId: 'provider-organization',
      })
    ).resolves.toMatchObject({
      allowed: true,
      authorizationMode: 'exact',
      reason: 'allowed',
    });
  });

  it.each(['database_unavailable', 'identity_provider_unavailable'] as const)(
    'preserves the retryable %s status while resolving a secondary principal binding',
    async (status) => {
      state.loadBinding.mockResolvedValue({ dataProviderId: 'provider-user' });
      state.readCredentials.mockResolvedValue({ status });

      await expect(
        authorizeMainserverDataProviderAccess({
          ...context,
          permissions: [permission('organization')],
          dataProviderId: 'provider-foreign',
        })
      ).resolves.toEqual({
        allowed: false,
        authorizationMode: 'exact',
        reason: status,
        resolverMode: 'automatic',
      });
    }
  );

  it('keeps organization reads independent from org_only create policy', async () => {
    state.loadBinding.mockImplementation(async (input: { principalType: string }) =>
      input.principalType === 'organization'
        ? { dataProviderId: 'provider-organization' }
        : undefined
    );

    await expect(
      authorizeMainserverDataProviderAccess({
        ...context,
        actingPrincipalType: 'organization',
        contentAuthorPolicy: 'org_only',
        permissions: [permission('organization')],
        dataProviderId: 'provider-organization',
      })
    ).resolves.toMatchObject({
      allowed: true,
      authorizationMode: 'exact',
      reason: 'allowed',
    });
    expect(state.readCredentials).toHaveBeenCalledWith(
      expect.objectContaining({ actingPrincipalType: 'user' })
    );
  });

  it.each(['provider-user', 'provider-organization'] as const)(
    'allows %s in organization scope under org_only once both bindings are current',
    async (dataProviderId) => {
      state.loadBinding.mockImplementation(async (input: { principalType: string }) => ({
        dataProviderId:
          input.principalType === 'organization' ? 'provider-organization' : 'provider-user',
      }));

      await expect(
        authorizeMainserverDataProviderAccess({
          ...context,
          actingPrincipalType: 'organization',
          contentAuthorPolicy: 'org_only',
          permissions: [permission('organization')],
          dataProviderId,
        })
      ).resolves.toMatchObject({ allowed: true, authorizationMode: 'exact' });
    }
  );

  it.each(['news.read', 'news.update'])(
    'allows %s for either verified owner without the other binding',
    async (action) => {
      for (const principalType of ['user', 'organization'] as const) {
        state.loadBinding.mockImplementation(async (input: { principalType: string }) =>
          input.principalType === principalType
            ? { dataProviderId: 'matching-provider' }
            : undefined
        );
        const input = {
          ...context,
          action,
          actingPrincipalType: principalType,
          permissions: [{ ...permission('organization'), action }],
        };
        await expect(
          authorizeMainserverDataProviderAccess({
            ...input,
            dataProviderId: 'matching-provider',
          })
        ).resolves.toMatchObject({ allowed: true, authorizationMode: 'exact' });
        await expect(
          authorizeMainserverDataProviderAccess({
            ...input,
            dataProviderId: 'foreign-provider',
          })
        ).resolves.toMatchObject({ allowed: false });
      }
    }
  );

  it('enforces organization scope exactly once both current bindings exist', async () => {
    state.loadBinding.mockImplementation(async (input: { principalType: string }) => ({
      dataProviderId:
        input.principalType === 'organization' ? 'provider-organization' : 'provider-user',
    }));

    await expect(
      authorizeMainserverDataProviderAccess({
        ...context,
        permissions: [permission('organization')],
        dataProviderId: 'provider-organization',
      })
    ).resolves.toMatchObject({ allowed: true, authorizationMode: 'exact' });
    await expect(
      authorizeMainserverDataProviderAccess({
        ...context,
        permissions: [permission('organization')],
        dataProviderId: 'provider-foreign',
      })
    ).resolves.toEqual({
      allowed: false,
      authorizationMode: 'exact',
      reason: 'data_provider_mismatch',
      resolverMode: 'automatic',
    });
    expect(state.readCredentials).toHaveBeenCalledWith(
      expect.objectContaining({ actingPrincipalType: 'organization' })
    );
    expect(state.readCredentials).not.toHaveBeenCalledWith(
      expect.objectContaining({ actingPrincipalType: 'user' })
    );
    expect(state.loadBinding).toHaveBeenCalledWith(
      expect.objectContaining({
        principalType: 'user',
        credentialFingerprint: 'a'.repeat(64),
      })
    );
  });

  it.each([
    ['user', 'c'.repeat(64), 'provider-user'],
    ['organization', 'd'.repeat(64), 'provider-organization'],
  ] as const)(
    'uses the immutable %s fingerprint for exact organization-scope evaluation',
    async (actingPrincipalType, credentialFingerprint, dataProviderId) => {
      state.loadBinding.mockImplementation(
        async (input: { principalType: 'organization' | 'user' }) => ({
          dataProviderId:
            input.principalType === 'organization' ? 'provider-organization' : 'provider-user',
        })
      );

      await expect(
        authorizeMainserverDataProviderAccess({
          ...context,
          actingPrincipalType,
          credentialFingerprint,
          permissions: [permission('organization')],
          dataProviderId,
        })
      ).resolves.toMatchObject({ allowed: true, authorizationMode: 'exact' });

      expect(state.loadBinding).toHaveBeenCalledWith(
        expect.objectContaining({
          principalType: actingPrincipalType,
          credentialFingerprint,
        })
      );
      expect(state.readCredentials).not.toHaveBeenCalledWith(
        expect.objectContaining({ actingPrincipalType })
      );
    }
  );

  it('evaluates organization scope as own when no active organization exists', async () => {
    state.loadBinding.mockResolvedValue({ dataProviderId: 'provider-user' });
    const withoutOrganization = {
      ...context,
      activeOrganizationId: undefined,
      permissions: [permission('organization')],
      actingPrincipalType: 'user' as const,
    };

    await expect(
      authorizeMainserverDataProviderAccess({
        ...withoutOrganization,
        dataProviderId: 'provider-user',
      })
    ).resolves.toMatchObject({ allowed: true, authorizationMode: 'exact' });
    await expect(
      authorizeMainserverDataProviderAccess({
        ...withoutOrganization,
        dataProviderId: 'provider-foreign',
      })
    ).resolves.toEqual({
      allowed: false,
      authorizationMode: 'exact',
      reason: 'data_provider_mismatch',
      resolverMode: 'automatic',
    });
  });

  it('defaults to shadow evaluation and records an exact denial without enforcing it', async () => {
    delete process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE;
    state.loadBinding.mockResolvedValue({ dataProviderId: 'provider-user' });

    await expect(
      authorizeMainserverDataProviderAccess({
        ...context,
        permissions: [permission('own')],
        dataProviderId: 'provider-foreign',
      })
    ).resolves.toEqual({
      allowed: true,
      authorizationMode: 'credential_visible_compatibility',
      reason: 'allowed',
      resolverMode: 'shadow',
      candidateAuthorizationMode: 'exact',
      candidateAllowed: false,
      shadowDifference: true,
    });
  });

  it('provides a rollback mode that enforces credential-visible compatibility only', async () => {
    process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE = 'compatibility';
    state.loadBinding.mockResolvedValue({ dataProviderId: 'provider-user' });

    await expect(
      authorizeMainserverDataProviderAccess({
        ...context,
        permissions: [permission('own')],
        dataProviderId: 'provider-user',
      })
    ).resolves.toEqual({
      allowed: true,
      authorizationMode: 'credential_visible_compatibility',
      reason: 'allowed',
      resolverMode: 'compatibility',
    });
  });

  it('lets a sensitive caller enforce exact scope semantics in compatibility mode', async () => {
    process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE = 'compatibility';
    state.loadBinding.mockResolvedValue({ dataProviderId: 'provider-user' });

    await expect(
      authorizeMainserverDataProviderAccess({
        ...context,
        permissions: [permission('own')],
        dataProviderId: 'provider-foreign',
        forceExactScopeAuthorization: true,
      })
    ).resolves.toEqual({
      allowed: false,
      authorizationMode: 'exact',
      reason: 'data_provider_mismatch',
      resolverMode: 'compatibility',
    });
  });

  it.each([
    'news.update',
    'news.delete',
    'events.update',
    'events.delete',
    'poi.update',
    'poi.delete',
  ])('enforces explicit exact %s ownership even in shadow mode', async (action) => {
    process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE = 'shadow';
    state.loadBinding.mockImplementation(async ({ principalType }: { principalType: string }) => ({
      dataProviderId: principalType === 'organization' ? 'provider-organization' : 'provider-user',
    }));
    const input = {
      ...context,
      action,
      forceExactScopeAuthorization: true,
      permissions: [{ ...permission('organization'), action, resourceType: action.split('.')[0]! }],
    };
    await expect(
      authorizeMainserverDataProviderAccess({ ...input, dataProviderId: 'provider-organization' })
    ).resolves.toMatchObject({ allowed: true, authorizationMode: 'exact' });
    await expect(
      authorizeMainserverDataProviderAccess({ ...input, dataProviderId: 'provider-foreign' })
    ).resolves.toMatchObject({
      allowed: false,
      reason: 'data_provider_mismatch',
      authorizationMode: 'exact',
    });
    await expect(
      authorizeMainserverDataProviderAccess({
        ...input,
        dataProviderId: 'provider-foreign',
        permissions: [{ ...input.permissions[0]!, accessScope: 'all' }],
      })
    ).resolves.toMatchObject({ allowed: true, authorizationMode: 'exact' });
  });

  it('allows unscoped and all permissions without a binding', async () => {
    for (const accessScope of [undefined, 'all'] as const) {
      await expect(
        authorizeMainserverDataProviderAccess({
          ...context,
          permissions: [permission(accessScope)],
          dataProviderId: 'provider-foreign',
        })
      ).resolves.toMatchObject({ allowed: true, authorizationMode: 'exact' });
    }
    expect(state.readCredentials).not.toHaveBeenCalled();
  });
  it.each(
    standardEditorPermissionKeys.filter(
      (key) => resolveStandardEditorPermissionScope(key) === 'organization'
    )
  )(
    'enforces organisation OR personal ownership for %s even with broad credentials',
    async (action) => {
      process.env.SVA_MAINSERVER_SCOPE_RESOLVER_MODE = 'compatibility';
      state.loadBinding.mockImplementation(async (input: { principalType: string }) => ({
        dataProviderId: input.principalType === 'user' ? 'personal-provider' : 'org-provider',
      }));
      const scopedInput = {
        ...context,
        action,
        permissions: [
          {
            action,
            resourceType: action.split('.')[0]!,
            accessScope: 'organization',
          } as EffectivePermission,
        ],
        forceExactScopeAuthorization: true,
      };
      for (const dataProviderId of ['personal-provider', 'org-provider']) {
        expect(
          (await authorizeMainserverDataProviderAccess({ ...scopedInput, dataProviderId })).allowed
        ).toBe(true);
      }
      expect(
        (
          await authorizeMainserverDataProviderAccess({
            ...scopedInput,
            dataProviderId: 'foreign-provider',
          })
        ).allowed
      ).toBe(false);
      expect(
        (await authorizeMainserverDataProviderAccess({ ...scopedInput, dataProviderId: '' }))
          .allowed
      ).toBe(false);
      expect(
        (
          await authorizeMainserverDataProviderAccess({
            ...scopedInput,
            activeOrganizationId: undefined,
            dataProviderId: 'personal-provider',
          })
        ).allowed
      ).toBe(true);
      expect(
        (
          await authorizeMainserverDataProviderAccess({
            ...scopedInput,
            activeOrganizationId: undefined,
            dataProviderId: 'org-provider',
          })
        ).allowed
      ).toBe(false);
    }
  );

  describe('batch decisions for lists', () => {
    const { contentId: _contentId, ...listContext } = context;
    const scopedCheck = (action: string) => ({
      ...listContext,
      action,
      forceExactScopeAuthorization: true,
      permissions: [{ ...permission('organization'), action, resourceType: action.split('.')[0]! }],
    });
    const lookups = () =>
      state.loadBinding.mock.calls.length + state.readCredentials.mock.calls.length;

    beforeEach(() => {
      state.loadBinding.mockImplementation(
        async ({ principalType }: { principalType: string }) => ({
          dataProviderId:
            principalType === 'organization' ? 'provider-organization' : 'provider-user',
        })
      );
    });

    it('looks up each principal binding once for all checks and targets', async () => {
      const targets = ['provider-user', ' provider-organization ', 'provider-foreign', ''].map(
        (dataProviderId, index) => ({ dataProviderId, contentId: `poi-${index}` })
      );

      const decisions = await authorizeMainserverDataProviderAccessBatch({
        checks: [scopedCheck('poi.read'), scopedCheck('poi.update')],
        targets,
      });

      expect(
        decisions.map((check) => check.map(({ allowed, reason }) => ({ allowed, reason })))
      ).toEqual(
        Array.from({ length: 2 }, () => [
          { allowed: true, reason: 'allowed' },
          { allowed: true, reason: 'allowed' },
          { allowed: false, reason: 'data_provider_mismatch' },
          { allowed: false, reason: 'data_provider_missing' },
        ])
      );
      // One user and one organization binding for the whole batch.
      expect(state.loadBinding).toHaveBeenCalledTimes(2);
    });

    it('matches the single-item decision for each target', async () => {
      const check = scopedCheck('news.update');
      const targets = ['provider-user', 'provider-organization', 'provider-foreign', ''].map(
        (dataProviderId) => ({ dataProviderId, contentId: 'news-1' })
      );
      const [decisions] = await authorizeMainserverDataProviderAccessBatch({
        checks: [check],
        targets,
      });

      for (const [index, target] of targets.entries()) {
        await expect(
          authorizeMainserverDataProviderAccess({ ...check, ...target })
        ).resolves.toEqual(decisions?.[index]);
      }
    });

    it('skips binding lookups when no target needs them', async () => {
      await expect(
        authorizeMainserverDataProviderAccessBatch({
          checks: [{ ...listContext, permissions: [permission('all')] }],
          targets: [{ dataProviderId: 'provider-foreign' }],
        })
      ).resolves.toMatchObject([[{ allowed: true }]]);
      await expect(
        authorizeMainserverDataProviderAccessBatch({
          checks: [scopedCheck('poi.read')],
          targets: [{ dataProviderId: ' ' }],
        })
      ).resolves.toMatchObject([[{ allowed: false, reason: 'data_provider_missing' }]]);
      await expect(
        authorizeMainserverDataProviderAccessBatch({
          checks: [scopedCheck('poi.read')],
          targets: [],
        })
      ).resolves.toEqual([[]]);
      await expect(
        authorizeMainserverDataProviderAccessBatch({ checks: [], targets: [] })
      ).resolves.toEqual([]);
      expect(lookups()).toBe(0);
    });

    it('denies every binding-dependent target when the lookup fails', async () => {
      state.loadBinding.mockRejectedValue(new Error('db down'));
      const [decisions] = await authorizeMainserverDataProviderAccessBatch({
        checks: [scopedCheck('poi.read')],
        targets: [{ dataProviderId: 'provider-user' }, { dataProviderId: 'provider-organization' }],
      });
      expect(decisions).toMatchObject([
        { allowed: false, reason: 'database_unavailable' },
        { allowed: false, reason: 'database_unavailable' },
      ]);
      expect(state.loadBinding).toHaveBeenCalledTimes(2);
    });
  });
});
