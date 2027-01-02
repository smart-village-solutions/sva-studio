import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { IamContentListItem } from '@sva/core';

const { authorizeContentActionMock, resolveContentAuthorizationPermissionsMock } = vi.hoisted(
  () => ({
    authorizeContentActionMock: vi.fn(),
    resolveContentAuthorizationPermissionsMock: vi.fn(),
  })
);

vi.mock('./request-context.js', () => ({
  authorizeContentAction: authorizeContentActionMock,
  resolveContentAuthorizationPermissions: resolveContentAuthorizationPermissionsMock,
}));

vi.mock('../plugin-tenant-lifecycle/access.js', () => ({
  isConfiguredPluginTenantEffectivelyActive: async (instance: string, plugin: string) =>
    instance === 'instance-1' && plugin === 'measurement-stations',
}));

const { authorizeUpdateContentActions, resolveUpdateContentActions } =
  await import('./mutation-authorization.js');

const actual = await vi.importActual<typeof import('./request-context.js')>('./request-context.js');

const content = (
  status: IamContentListItem['status'] = 'draft',
  organizationId = '11111111-1111-4111-8111-111111111111'
): IamContentListItem =>
  ({
    id: 'content-1',
    instanceId: 'instance-1',
    contentType: 'generic',
    organizationId,
    title: 'Content',
    createdAt: '2026-04-26T10:00:00.000Z',
    createdBy: 'actor-1',
    updatedAt: '2026-04-26T10:00:00.000Z',
    updatedBy: 'actor-1',
    authorDisplayMode: 'organization',
    author: 'Actor',
    payload: {},
    status,
    validationState: 'valid',
    historyRef: 'history-1',
  }) satisfies IamContentListItem;

const actor = {
  instanceId: 'instance-1',
  keycloakSubject: 'subject-1',
  actorDisplayName: 'Actor',
  requestId: 'request-1',
  traceId: 'trace-1',
};

const expectAuthorizationCall = (
  callIndex: number,
  primitiveAction: string,
  expectedResource: Record<string, unknown>
) => {
  expect(authorizeContentActionMock).toHaveBeenNthCalledWith(
    callIndex,
    actor,
    primitiveAction,
    expect.objectContaining(expectedResource),
    expect.objectContaining({ permissions: [] })
  );
};

describe('content mutation authorization', () => {
  beforeEach(() => {
    authorizeContentActionMock.mockReset();
    resolveContentAuthorizationPermissionsMock.mockReset();
    resolveContentAuthorizationPermissionsMock.mockResolvedValue({ permissions: [] });
  });

  it.each([
    ['org-a', 'org-a', undefined, true],
    ['org-b', 'org-a', undefined, false],
    [undefined, 'org-a', undefined, false],
    ['org-a', undefined, 'other', false],
    [undefined, undefined, 'actor-1', true],
  ] as const)(
    'checks current organization %s against source %s / %s for transfer',
    async (activeOrganizationId, ownerOrganizationId, ownerUserId, allowed) => {
      const response = await actual.authorizeContentAction(
        { ...actor, actorAccountId: 'actor-1', activeOrganizationId },
        'content.transferOwnership',
        {
          contentId: 'entry',
          contentType: 'generic',
          organizationId: 'org-a',
          ownerOrganizationId,
          ownerUserId,
        },
        {
          permissions: [
            {
              action: 'content.transferOwnership',
              resourceType: 'content',
              accessScope: 'organization',
            },
            { action: 'content.read', resourceType: 'content', accessScope: 'all' },
            { action: 'content.updateMetadata', resourceType: 'content', accessScope: 'all' },
          ],
        }
      );
      expect(response?.status ?? 200).toBe(allowed ? 200 : 403);
    }
  );

  it.each([
    ['organization', 'org-own', null],
    ['organization', 'org-other', 403],
    ['all', 'org-other', null],
  ] as const)(
    'enforces %s publish grants for owner %s',
    async (accessScope, ownerOrganizationId, status) => {
      authorizeContentActionMock.mockImplementation(actual.authorizeContentAction);
      resolveContentAuthorizationPermissionsMock.mockResolvedValue({
        permissions: [
          { action: 'content.read', resourceType: 'content', accessScope: 'all' },
          {
            action: 'content.publish',
            resourceType: 'content',
            accessScope,
          },
        ],
      });
      const response = await authorizeUpdateContentActions(
        { ...actor, actorAccountId: 'actor-1', activeOrganizationId: 'org-own' },
        'content-1',
        { ...content(), organizationId: 'org-own', ownerOrganizationId },
        { status: 'published' }
      );
      expect(response?.status ?? null).toBe(status);
    }
  );

  it.each([
    [undefined, 'all', undefined, 200],
    ['other', 'all', undefined, 200],
    ['owner', 'organization', 'owner', 200],
    ['other', 'organization', 'other', 403],
    [undefined, 'organization', undefined, 403],
    [undefined, 'own', undefined, 403],
    [undefined, undefined, 'owner', 403],
    ['other', undefined, 'other', 403],
    ['owner', undefined, 'owner', 200],
  ] as const)(
    'authorizes station updates with session %s, scope %s and grant organization %s',
    async (activeOrganizationId, accessScope, organizationId, status) => {
      authorizeContentActionMock.mockImplementation(actual.authorizeContentAction);
      resolveContentAuthorizationPermissionsMock.mockResolvedValue({
        permissions: [
          { action: 'content.updateMetadata', resourceType: 'content', accessScope: 'all' },
          { action: 'content.updatePayload', resourceType: 'content', accessScope: 'all' },
          {
            action: 'measurement-stations.read',
            resourceType: 'measurement-stations',
            accessScope: 'all',
          },
          {
            action: 'measurement-stations.update',
            resourceType: 'measurement-stations',
            accessScope,
            organizationId,
          },
        ],
      });
      const response = await authorizeUpdateContentActions(
        { ...actor, actorAccountId: 'actor-1', activeOrganizationId },
        'content-1',
        {
          ...content('draft', 'owner'),
          contentType: 'measurement-stations.station',
          ownerOrganizationId: 'owner',
        },
        { title: 'Updated', payload: {} }
      );
      expect(response?.status ?? 200).toBe(status);
    }
  );

  it('rejects a status-only patch without a transition before any write', async () => {
    await expect(
      authorizeUpdateContentActions(actor, 'content-1', content(), { status: 'draft' })
    ).resolves.toMatchObject({ status: 400 });
  });

  it.each([
    ['draft', 'archived', 'content.archive'],
    ['archived', 'draft', 'content.restore'],
    ['draft', 'in_review', 'content.changeStatus'],
    ['draft', 'published', 'content.publish'],
  ] as const)('requires source Read for %s to %s', async (before, status, action) => {
    authorizeContentActionMock.mockImplementation(actual.authorizeContentAction);
    resolveContentAuthorizationPermissionsMock.mockResolvedValue({
      permissions: [{ action, resourceType: 'content', accessScope: 'all' }],
    });
    await expect(
      authorizeUpdateContentActions(actor, 'content-1', content(before), { status })
    ).resolves.toMatchObject({ status: 403 });
  });

  it('resolves update capabilities to primitive actions', () => {
    expect(resolveUpdateContentActions(content(), { title: 'Updated' })).toEqual([
      { domainCapability: 'content.update_metadata', primitiveAction: 'content.updateMetadata' },
    ]);
    expect(resolveUpdateContentActions(content(), { payload: { body: 'Text' } })).toEqual([
      { domainCapability: 'content.update_payload', primitiveAction: 'content.updatePayload' },
    ]);
    expect(resolveUpdateContentActions(content(), { status: 'published' })).toEqual([
      { domainCapability: 'content.publish', primitiveAction: 'content.publish' },
    ]);
    expect(resolveUpdateContentActions(content(), { status: 'archived' })).toEqual([
      { domainCapability: 'content.archive', primitiveAction: 'content.archive' },
    ]);
    expect(resolveUpdateContentActions(content('archived'), { status: 'draft' })).toEqual([
      { domainCapability: 'content.restore', primitiveAction: 'content.restore' },
    ]);
    expect(resolveUpdateContentActions(content('draft'), { status: 'in_review' })).toEqual([
      { domainCapability: 'content.change_status', primitiveAction: 'content.changeStatus' },
    ]);
    expect(resolveUpdateContentActions(content(), {})).toEqual([]);
  });

  it('deduplicates combined capability requirements in deterministic order', () => {
    expect(
      resolveUpdateContentActions(content(), {
        title: 'Updated',
        validationState: 'pending',
        payload: { body: 'Text' },
        status: 'published',
      })
    ).toEqual([
      { domainCapability: 'content.update_metadata', primitiveAction: 'content.updateMetadata' },
      { domainCapability: 'content.update_payload', primitiveAction: 'content.updatePayload' },
      { domainCapability: 'content.publish', primitiveAction: 'content.publish' },
    ]);
  });

  it('authorizes resolved primitive actions with domain capability context', async () => {
    authorizeContentActionMock.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

    await expect(
      authorizeUpdateContentActions(actor, 'content-1', content(), {
        title: 'Updated',
        payload: { body: 'Text' },
      })
    ).resolves.toBeNull();

    expectAuthorizationCall(1, 'content.updateMetadata', {
      domainCapability: 'content.update_metadata',
      organizationId: '11111111-1111-4111-8111-111111111111',
    });
    expectAuthorizationCall(2, 'content.updatePayload', {
      domainCapability: 'content.update_payload',
      organizationId: '11111111-1111-4111-8111-111111111111',
    });
    expect(resolveContentAuthorizationPermissionsMock).toHaveBeenCalledTimes(1);
    expect(resolveContentAuthorizationPermissionsMock).toHaveBeenCalledWith(actor, undefined);
  });

  it('checks source and destination organization for reassignment', async () => {
    authorizeContentActionMock.mockResolvedValue(null);

    await expect(
      authorizeUpdateContentActions(actor, 'content-1', content(), {
        organizationId: '22222222-2222-4222-8222-222222222222',
      })
    ).resolves.toBeNull();

    expectAuthorizationCall(1, 'content.updateMetadata', {
      domainCapability: 'content.update_metadata',
      organizationId: '11111111-1111-4111-8111-111111111111',
    });
    expectAuthorizationCall(2, 'content.updateMetadata', {
      domainCapability: 'content.update_metadata',
      organizationId: '22222222-2222-4222-8222-222222222222',
    });
    expect(authorizeContentActionMock).toHaveBeenCalledTimes(2);
    expect(resolveContentAuthorizationPermissionsMock).toHaveBeenNthCalledWith(1, actor, undefined);
    expect(resolveContentAuthorizationPermissionsMock).toHaveBeenNthCalledWith(
      2,
      actor,
      '22222222-2222-4222-8222-222222222222'
    );
    expect(resolveContentAuthorizationPermissionsMock).toHaveBeenCalledTimes(2);
  });

  it('checks status and payload actions against current and destination organizations during reassignment', async () => {
    authorizeContentActionMock.mockResolvedValue(null);

    await expect(
      authorizeUpdateContentActions(actor, 'content-1', content(), {
        organizationId: '22222222-2222-4222-8222-222222222222',
        payload: { body: 'Text' },
        status: 'published',
      })
    ).resolves.toBeNull();

    expectAuthorizationCall(1, 'content.updateMetadata', {
      domainCapability: 'content.update_metadata',
      organizationId: '11111111-1111-4111-8111-111111111111',
    });
    expectAuthorizationCall(2, 'content.updatePayload', {
      domainCapability: 'content.update_payload',
      organizationId: '11111111-1111-4111-8111-111111111111',
    });
    expectAuthorizationCall(3, 'content.publish', {
      domainCapability: 'content.publish',
      organizationId: '11111111-1111-4111-8111-111111111111',
    });
    expectAuthorizationCall(4, 'content.updateMetadata', {
      domainCapability: 'content.update_metadata',
      organizationId: '22222222-2222-4222-8222-222222222222',
    });
    expectAuthorizationCall(5, 'content.updatePayload', {
      domainCapability: 'content.update_payload',
      organizationId: '22222222-2222-4222-8222-222222222222',
    });
    expectAuthorizationCall(6, 'content.publish', {
      domainCapability: 'content.publish',
      organizationId: '22222222-2222-4222-8222-222222222222',
    });
    expect(authorizeContentActionMock).toHaveBeenCalledTimes(6);
    expect(resolveContentAuthorizationPermissionsMock).toHaveBeenCalledTimes(2);
  });

  it('stops on authorization denial before later actions are evaluated', async () => {
    const denied = new Response(null, { status: 403 });
    authorizeContentActionMock.mockResolvedValueOnce(denied);

    await expect(
      authorizeUpdateContentActions(actor, 'content-1', content(), {
        title: 'Updated',
        payload: { body: 'Text' },
      })
    ).resolves.toBe(denied);

    expect(authorizeContentActionMock).toHaveBeenCalledTimes(1);
  });
});
