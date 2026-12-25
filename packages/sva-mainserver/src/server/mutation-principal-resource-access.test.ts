import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  authorizeBatch: vi.fn(),
  resolvePermissions: vi.fn(),
}));

vi.mock('@sva/auth-runtime/server', () => ({
  authorizeMainserverDataProviderAccess: vi.fn(),
  authorizeMainserverDataProviderAccessBatch: state.authorizeBatch,
  resolveEffectivePermissions: state.resolvePermissions,
}));

import { filterMainserverItemsByResourceAccess } from './mutation-principal-resource-access.js';

const actor = {
  instanceId: 'instance-1',
  keycloakSubject: 'kc-actor',
  actorAccountId: '11111111-1111-4111-8111-111111111111',
  activeOrganizationId: '22222222-2222-4222-8222-222222222222',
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
const permissions = [{ action: 'poi.read', resourceType: 'poi', accessScope: 'own' }];
const items = [
  { id: 'poi-1', dataProvider: { id: ' provider-own ' } },
  { id: 'poi-2', dataProvider: { id: 'provider-foreign' } },
  { id: 'poi-3', dataProvider: null },
  { id: 'poi-4', dataProvider: { id: 'provider-own' } },
];

describe('filterMainserverItemsByResourceAccess', () => {
  beforeEach(() => {
    for (const mock of Object.values(state)) mock.mockReset();
    state.resolvePermissions.mockResolvedValue({ ok: true, permissions });
  });

  it('checks all items and actions with one permission lookup and one batch', async () => {
    state.authorizeBatch.mockResolvedValue([
      [{ allowed: true }, { allowed: false }, { allowed: false }, { allowed: true }],
      [{ allowed: true }, { allowed: true }, { allowed: false }, { allowed: false }],
    ]);

    await expect(
      filterMainserverItemsByResourceAccess({
        actor,
        actions: ['poi.read', 'poi.update'],
        contentType: 'poi.point-of-interest',
        forceExactScopeActions: ['poi.read', 'poi.update'],
        items,
      })
    ).resolves.toEqual([items[0]]);

    expect(state.resolvePermissions).toHaveBeenCalledTimes(1);
    expect(state.resolvePermissions).toHaveBeenCalledWith({
      instanceId: actor.instanceId,
      keycloakSubject: actor.keycloakSubject,
      organizationId: actor.activeOrganizationId,
    });
    expect(state.authorizeBatch).toHaveBeenCalledTimes(1);
    const [{ checks, targets }] = state.authorizeBatch.mock.calls[0]!;
    expect(checks).toEqual([
      expect.objectContaining({
        action: 'poi.read',
        contentType: 'poi.point-of-interest',
        actorAccountId: actor.actorAccountId,
        activeOrganizationId: actor.activeOrganizationId,
        permissions,
        forceExactScopeAuthorization: true,
      }),
      expect.objectContaining({ action: 'poi.update', forceExactScopeAuthorization: true }),
    ]);
    expect(checks[0]).not.toHaveProperty('contentId');
    expect(targets).toEqual([
      { dataProviderId: 'provider-own', contentId: 'poi-1' },
      { dataProviderId: 'provider-foreign', contentId: 'poi-2' },
      { dataProviderId: '', contentId: 'poi-3' },
      { dataProviderId: 'provider-own', contentId: 'poi-4' },
    ]);
  });

  it('loads nothing for an empty list', async () => {
    await expect(
      filterMainserverItemsByResourceAccess({
        actor,
        actions: ['poi.read'],
        contentType: 'poi.point-of-interest',
        items: [],
      })
    ).resolves.toEqual([]);
    expect(state.resolvePermissions).not.toHaveBeenCalled();
    expect(state.authorizeBatch).not.toHaveBeenCalled();
  });

  it('preserves a temporary error when actor permissions cannot be resolved', async () => {
    state.resolvePermissions.mockResolvedValue({ ok: false });
    await expect(
      filterMainserverItemsByResourceAccess({
        actor,
        actions: ['poi.read'],
        contentType: 'poi.point-of-interest',
        items,
      })
    ).rejects.toMatchObject({ code: 'database_unavailable', statusCode: 503 });
    expect(state.authorizeBatch).not.toHaveBeenCalled();
  });

  it('preserves a temporary binding error in a batch with a readable item', async () => {
    state.authorizeBatch.mockResolvedValue([
      [{ allowed: true }, { allowed: false, reason: 'identity_provider_unavailable' }],
    ]);

    await expect(
      filterMainserverItemsByResourceAccess({
        actor,
        actions: ['poi.read'],
        contentType: 'poi.point-of-interest',
        items: items.slice(0, 2),
      })
    ).rejects.toMatchObject({ code: 'identity_provider_unavailable', statusCode: 503 });
  });

  it('returns no items when a required all-scope grant is missing', async () => {
    await expect(
      filterMainserverItemsByResourceAccess({
        actor,
        actions: ['poi.read', 'content.transferOwnership'],
        contentType: 'poi.point-of-interest',
        requireAllScopeActions: ['content.transferOwnership'],
        items,
      })
    ).resolves.toEqual([]);
    expect(state.authorizeBatch).not.toHaveBeenCalled();
  });
});
