import { standardEditorPermissionKeys, resolveStandardEditorPermissionScope } from '@sva/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  authorizePrincipal: vi.fn(),
  authorizeProvider: vi.fn(),
  beginJournal: vi.fn(),
  emitAudit: vi.fn(),
  readResolverMode: vi.fn(),
  resolvePermissions: vi.fn(),
}));

vi.mock('@sva/auth-runtime/server', async () => ({
  ...(await import('../../test/content-record-actions.js')),
  authorizeMainserverCreatePrincipal: state.authorizePrincipal,
  authorizeMainserverDataProviderAccess: state.authorizeProvider,
  beginMainserverMutationJournal: state.beginJournal,
  emitAuthAuditEvent: state.emitAudit,
  readMainserverScopeResolverMode: state.readResolverMode,
  resolveEffectivePermissions: state.resolvePermissions,
}));

import { authorizeMainserverActionPreflight } from './mutation-principal-action-preflight.js';
import {
  authorizeMainserverCreateForPrincipal,
  authorizeMainserverExistingContent,
} from './mutation-principal-authorization.js';
import { resolveMainserverResourceAccess } from './mutation-principal-resource-access.js';

const actor = {
  instanceId: 'instance-1',
  keycloakSubject: 'kc-actor',
  actorAccountId: '11111111-1111-4111-8111-111111111111',
  operationExternalId: 'operation-1',
  mutationPrincipalContext: {
    version: 1 as const,
    instanceId: 'instance-1',
    actorAccountId: '11111111-1111-4111-8111-111111111111',
    keycloakSubject: 'kc-actor',
    actingPrincipalType: 'user' as const,
    actingPrincipalId: '11111111-1111-4111-8111-111111111111',
    credentialSource: 'user' as const,
    credentialFingerprint: 'a'.repeat(64),
  },
};

const item = { id: 'news-1', dataProvider: { id: 'provider-source' } };
const permission = (accessScope?: 'all' | 'organization' | 'own') => ({
  action: 'content.transferOwnership',
  resourceType: 'content',
  ...(accessScope ? { accessScope } : {}),
});

describe('Mainserver orphaned ownership transfer scope', () => {
  beforeEach(() => {
    for (const mock of Object.values(state)) mock.mockReset();
    state.authorizeProvider.mockResolvedValue({
      allowed: true,
      authorizationMode: 'credential_visible_compatibility',
      resolverMode: 'compatibility',
      shadowDifference: false,
    });
    state.authorizePrincipal.mockReturnValue({
      allowed: true,
      authorizationMode: 'exact',
      reason: 'allowed',
      resolverMode: 'automatic',
    });
    state.beginJournal.mockResolvedValue(undefined);
    state.emitAudit.mockResolvedValue(undefined);
    state.readResolverMode.mockReturnValue('shadow');
  });

  it.each(['news.read', 'news.update', 'content.transferOwnership'])(
    'blocks transfer without %s before journaling',
    async (missing) => {
      state.resolvePermissions.mockResolvedValue({ ok: true, permissions: [permission('all')] });
      state.authorizeProvider.mockImplementation(({ action }) => ({
        allowed: action !== missing,
        reason: 'forbidden',
        authorizationMode: 'exact',
        resolverMode: 'automatic',
      }));
      const result = await authorizeMainserverExistingContent({
        actor,
        action: 'content.transferOwnership',
        contentType: 'news.article',
        contentId: item.id,
        item,
      });
      expect(result).toBeInstanceOf(Response);
      expect(state.beginJournal).not.toHaveBeenCalled();
    }
  );

  it('preflights transfer permission without creating a mutation journal', async () => {
    state.resolvePermissions.mockResolvedValue({
      ok: true,
      permissions: [permission('own')],
    });

    await expect(
      authorizeMainserverActionPreflight({
        actor,
        action: 'content.transferOwnership',
        contentType: 'news.article',
        contentId: 'news-1',
      })
    ).resolves.toBeNull();

    expect(state.authorizePrincipal).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'content.transferOwnership',
        contentId: 'news-1',
        permissions: [permission('own')],
      })
    );
    expect(state.beginJournal).not.toHaveBeenCalled();
    expect(state.authorizeProvider).not.toHaveBeenCalled();
    expect(state.emitAudit).not.toHaveBeenCalled();
  });

  it('denies the journal-free preflight when the transfer permission does not apply', async () => {
    state.resolvePermissions.mockResolvedValue({ ok: true, permissions: [] });
    state.authorizePrincipal.mockReturnValueOnce({
      allowed: false,
      authorizationMode: 'exact',
      reason: 'forbidden',
      resolverMode: 'automatic',
    });

    const response = await authorizeMainserverActionPreflight({
      actor,
      action: 'content.transferOwnership',
      contentType: 'news.article',
      contentId: 'news-1',
    });

    expect(response?.status).toBe(403);
    expect(state.beginJournal).not.toHaveBeenCalled();
    expect(state.emitAudit).toHaveBeenCalledOnce();
  });

  it.each(['own', 'organization'] as const)(
    'rejects a compatibility-mode %s grant when an all grant is required',
    async (accessScope) => {
      state.resolvePermissions.mockResolvedValue({
        ok: true,
        permissions: [permission(accessScope)],
      });

      const result = await authorizeMainserverExistingContent({
        actor,
        action: 'content.transferOwnership',
        contentType: 'news.article',
        contentId: 'news-1',
        item,
        requiredAccessScope: 'all',
      });

      expect(result).toBeInstanceOf(Response);
      expect((result as Response).status).toBe(403);
      expect(state.authorizeProvider).not.toHaveBeenCalled();
      expect(state.emitAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          pluginAction: expect.objectContaining({
            reasonCode: 'access_scope_mismatch',
            mainserverMutation: expect.objectContaining({ resolverMode: 'shadow' }),
          }),
        })
      );
    }
  );

  const globalNewsGrants = ['news.read', 'news.update'].map((action) => ({
    action,
    resourceType: 'news',
    accessScope: 'all',
  }));

  it.each(['news.read', 'news.update'])(
    'does not use a scoped %s grant for an unresolved owner',
    async (action) => {
      state.resolvePermissions.mockResolvedValue({
        ok: true,
        permissions: [
          permission('all'),
          ...globalNewsGrants.map((grant) =>
            grant.action === action ? { ...grant, accessScope: 'own' } : grant
          ),
        ],
      });
      state.authorizeProvider.mockImplementation(({ permissions }) => ({
        allowed: permissions.length > 0,
        authorizationMode: 'exact',
        resolverMode: 'automatic',
        reason: 'forbidden',
      }));
      const result = await authorizeMainserverExistingContent({
        actor,
        action: 'content.transferOwnership',
        contentType: 'news.article',
        contentId: 'news-1',
        item,
        requiredAccessScope: 'all',
      });
      expect(result).toMatchObject({ status: 403 });
      expect(state.beginJournal).not.toHaveBeenCalled();
    }
  );

  it('allows an exact all grant even when the provider resolver is in compatibility mode', async () => {
    state.resolvePermissions.mockResolvedValue({
      ok: true,
      permissions: [...globalNewsGrants, permission('all')],
    });

    const result = await authorizeMainserverExistingContent({
      actor,
      action: 'content.transferOwnership',
      contentType: 'news.article',
      contentId: 'news-1',
      item,
      requiredAccessScope: 'all',
    });

    expect(result).not.toBeInstanceOf(Response);
    expect(state.authorizeProvider.mock.calls.map(([input]) => input.action)).toEqual([
      'news.read',
      'news.update',
      'content.transferOwnership',
    ]);
  });

  it('treats a canonical unscoped grant as global', async () => {
    state.resolvePermissions.mockResolvedValue({
      ok: true,
      permissions: [...globalNewsGrants, permission()],
    });

    const result = await authorizeMainserverExistingContent({
      actor,
      action: 'content.transferOwnership',
      contentType: 'news.article',
      contentId: 'news-1',
      item,
      requiredAccessScope: 'all',
      forceExactScopeAuthorization: true,
    });

    expect(result).not.toBeInstanceOf(Response);
    expect(state.authorizeProvider).toHaveBeenCalledWith(
      expect.objectContaining({ forceExactScopeAuthorization: true })
    );
  });

  it('reports no UI access for a scoped grant when an all grant is required', async () => {
    state.resolvePermissions.mockResolvedValue({
      ok: true,
      permissions: [permission('own')],
    });

    await expect(
      resolveMainserverResourceAccess({
        actor,
        actions: ['content.transferOwnership'],
        contentType: 'news.article',
        contentId: 'news-1',
        item,
        requireAllScopeActions: ['content.transferOwnership'],
      })
    ).resolves.toEqual({ 'content.transferOwnership': false });
    expect(state.authorizeProvider).not.toHaveBeenCalled();
  });

  it('evaluates the same constrained global candidate that satisfied the scope precondition', async () => {
    const constrainedAll = { ...permission('all'), resourceId: 'news-other' };
    state.resolvePermissions.mockResolvedValue({
      ok: true,
      permissions: [...globalNewsGrants, constrainedAll, permission('own')],
    });
    state.authorizeProvider.mockImplementation(({ action }) => ({
      allowed: action !== 'content.transferOwnership',
      authorizationMode: 'exact',
      resolverMode: 'automatic',
      reason: 'forbidden',
      shadowDifference: false,
    }));

    const result = await authorizeMainserverExistingContent({
      actor,
      action: 'content.transferOwnership',
      contentType: 'news.article',
      contentId: 'news-1',
      item,
      requiredAccessScope: 'all',
      forceExactScopeAuthorization: true,
    });

    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(403);
    expect(state.authorizeProvider).toHaveBeenCalledWith(
      expect.objectContaining({ permissions: [constrainedAll] })
    );
  });

  it('does not combine a constrained global candidate with a narrower UI grant', async () => {
    const constrainedAll = { ...permission('all'), organizationId: 'org-other' };
    state.resolvePermissions.mockResolvedValue({
      ok: true,
      permissions: [constrainedAll, permission('organization')],
    });
    state.authorizeProvider.mockResolvedValueOnce({
      allowed: false,
      authorizationMode: 'exact',
      resolverMode: 'automatic',
      reason: 'forbidden',
      shadowDifference: false,
    });

    await expect(
      resolveMainserverResourceAccess({
        actor,
        actions: ['content.transferOwnership'],
        contentType: 'news.article',
        contentId: 'news-1',
        item,
        requireAllScopeActions: ['content.transferOwnership'],
        forceExactScopeActions: ['content.transferOwnership'],
      })
    ).resolves.toEqual({ 'content.transferOwnership': false });
    expect(state.authorizeProvider).toHaveBeenCalledWith(
      expect.objectContaining({ permissions: [constrainedAll] })
    );
  });
});

describe('standard editor exact checks', () => {
  beforeEach(() => {
    for (const mock of Object.values(state)) mock.mockReset();
    state.readResolverMode.mockReturnValue('compatibility');
    state.emitAudit.mockResolvedValue(undefined);
    state.authorizeProvider.mockImplementation(async (input) => ({
      allowed: input.forceExactScopeAuthorization !== true,
      authorizationMode: 'exact',
      resolverMode: 'compatibility',
      reason: 'data_provider_mismatch',
    }));
  });
  it.each([true, false])(
    'requires push permission for the selected create principal (allowed=%s)',
    async (allowed) => {
      state.resolvePermissions.mockResolvedValue({ ok: true, permissions: [] });
      state.authorizePrincipal.mockImplementation((input) => ({
        allowed: input.action !== 'news.pushNotification' || allowed,
        authorizationMode: 'exact',
        resolverMode: 'automatic',
        reason: allowed ? 'allowed' : 'forbidden',
      }));
      const result = await authorizeMainserverCreateForPrincipal({
        actor,
        action: 'news.create',
        contentType: 'news.article',
        additionalActions: ['news.pushNotification'],
      });
      expect(state.authorizePrincipal).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'news.pushNotification',
          actorAccountId: actor.actorAccountId,
          actingPrincipalType: 'user',
        })
      );
      if (allowed) {
        expect(result).not.toBeInstanceOf(Response);
        expect(state.beginJournal).toHaveBeenCalledOnce();
      } else {
        expect(result).toBeInstanceOf(Response);
        expect((result as Response).status).toBe(403);
        expect(state.beginJournal).not.toHaveBeenCalled();
      }
    }
  );

  it.each(
    standardEditorPermissionKeys.filter(
      (key) => resolveStandardEditorPermissionScope(key) === 'organization'
    )
  )(
    'denies foreign %s resources in both direct mutations and action projections',
    async (action) => {
      state.resolvePermissions.mockResolvedValue({
        ok: true,
        permissions: [{ action, resourceType: action.split('.')[0], accessScope: 'organization' }],
      });
      const result = await authorizeMainserverExistingContent({
        actor,
        action,
        contentType: 'news.article',
        contentId: item.id,
        item,
      });
      expect(result).toBeInstanceOf(Response);
      expect((result as Response).status).toBe(403);
      expect(state.beginJournal).not.toHaveBeenCalled();
      await expect(
        resolveMainserverResourceAccess({
          actor,
          actions: [action],
          contentType: 'news.article',
          item,
        })
      ).resolves.toEqual({ [action]: false });
      expect(state.authorizeProvider).toHaveBeenCalledWith(
        expect.objectContaining({ action, forceExactScopeAuthorization: true })
      );
    }
  );
});
