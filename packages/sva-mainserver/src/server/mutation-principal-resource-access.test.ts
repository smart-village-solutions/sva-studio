import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  createDecider: vi.fn(),
  decide: vi.fn(),
  resolvePermissions: vi.fn(),
}));

vi.mock('@sva/auth-runtime/server', () => ({
  authorizeMainserverDataProviderAccess: vi.fn(),
  createMainserverDataProviderAccessDecider: state.createDecider,
  resolveEffectivePermissions: state.resolvePermissions,
}));

import { createMainserverResourceAccessResolver } from './mutation-principal-resource-access.js';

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
const permissions = [{ action: 'jobs.read', resourceType: 'jobs', accessScope: 'own' }];
const items = Array.from({ length: 50 }, (_, index) => ({
  id: `job-${index}`,
  dataProvider: { id: index % 2 === 0 ? ' provider-own ' : 'provider-foreign' },
}));

describe('createMainserverResourceAccessResolver', () => {
  beforeEach(() => {
    for (const mock of Object.values(state)) mock.mockReset();
    state.resolvePermissions.mockResolvedValue({ ok: true, permissions });
    state.decide.mockImplementation(({ dataProviderId }: { dataProviderId: string }) => ({
      allowed: dataProviderId === 'provider-own',
    }));
    state.createDecider.mockResolvedValue(state.decide);
  });

  it('resolves actor data once and decides every item without further lookups', async () => {
    const resolve = await createMainserverResourceAccessResolver({
      actor,
      actions: ['jobs.read'],
      contentType: 'jobs.job',
      forceExactScopeActions: ['jobs.read'],
    });
    const readable = items.filter((item) => resolve(item)['jobs.read']);

    expect(readable).toHaveLength(25);
    expect(state.resolvePermissions).toHaveBeenCalledTimes(1);
    expect(state.resolvePermissions).toHaveBeenCalledWith({
      instanceId: actor.instanceId,
      keycloakSubject: actor.keycloakSubject,
      organizationId: actor.activeOrganizationId,
    });
    expect(state.createDecider).toHaveBeenCalledTimes(1);
    expect(state.createDecider).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'jobs.read',
        contentType: 'jobs.job',
        actorAccountId: actor.actorAccountId,
        activeOrganizationId: actor.activeOrganizationId,
        permissions,
        forceExactScopeAuthorization: true,
      })
    );
    expect(state.createDecider.mock.calls[0]![0]).not.toHaveProperty('contentId');
    expect(state.decide).toHaveBeenCalledTimes(items.length);
    expect(state.decide).toHaveBeenCalledWith({
      dataProviderId: 'provider-own',
      contentId: 'job-0',
    });

    expect(resolve({ id: 'job-without-provider' })).toEqual({ 'jobs.read': false });
    expect(state.decide).toHaveBeenLastCalledWith({
      dataProviderId: '',
      contentId: 'job-without-provider',
    });
  });

  it('denies every action when actor permissions cannot be resolved', async () => {
    state.resolvePermissions.mockResolvedValue({ ok: false });
    const resolve = await createMainserverResourceAccessResolver({
      actor,
      actions: ['poi.read', 'poi.update'],
      contentType: 'poi.point-of-interest',
    });

    expect(resolve(items[0]!)).toEqual({ 'poi.read': false, 'poi.update': false });
    expect(state.createDecider).not.toHaveBeenCalled();
  });

  it('denies an action upfront when its required all-scope grant is missing', async () => {
    const resolve = await createMainserverResourceAccessResolver({
      actor,
      actions: ['jobs.read', 'content.transferOwnership'],
      contentType: 'jobs.job',
      requireAllScopeActions: ['content.transferOwnership'],
    });

    expect(resolve(items[0]!)).toEqual({ 'jobs.read': true, 'content.transferOwnership': false });
    expect(state.createDecider).toHaveBeenCalledTimes(1);
    expect(state.createDecider).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'jobs.read' })
    );
  });
});
