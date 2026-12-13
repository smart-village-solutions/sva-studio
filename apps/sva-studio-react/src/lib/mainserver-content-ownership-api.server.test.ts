import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  dispatch: vi.fn(),
  finalizeJournal: vi.fn(),
  loadRecoverableTransfers: vi.fn(),
  markReconciliationRequired: vi.fn(),
  readFollowUp: vi.fn(),
  refreshProjection: vi.fn(),
  resolveTarget: vi.fn(),
}));

vi.mock('@sva/auth-runtime/server', () => ({
  finalizeMainserverMutationJournal: state.finalizeJournal,
  loadRecoverableMainserverOwnershipTransfers: state.loadRecoverableTransfers,
  markMainserverMutationReconciliationRequired: state.markReconciliationRequired,
  resolveMainserverOwnershipTarget: state.resolveTarget,
}));
vi.mock('@sva/sva-mainserver/server', () => ({
  dispatchSvaMainserverContentOwnershipRequest: state.dispatch,
  readMainserverMutationFollowUpContext: state.readFollowUp,
}));
vi.mock('@sva/server-runtime', () => ({
  createSdkLogger: () => ({ warn: vi.fn() }),
}));
vi.mock('./iam-content-list-projection.server.js', () => ({
  refreshProjectedContentsForMainserverMutation: state.refreshProjection,
}));
vi.mock('./mainserver-projection-refresh.server.js', () => ({
  refreshProjectionAfterMainserverMutation: vi.fn(),
}));

import {
  completeDeferredOwnershipProjection,
  dispatchMainserverContentOwnershipRequest,
} from './mainserver-content-ownership-api.server.js';
import { studioMainserverGenericTypeOwnership } from './mainserver-generic-type-registry.server.js';

const originalActor = {
  instanceId: 'instance-1',
  keycloakSubject: 'kc-original',
  actorAccountId: '33333333-3333-4333-8333-333333333333',
  actorDisplayName: 'Ursprüngliche Person',
  activeOrganizationId: '44444444-4444-4444-8444-444444444444',
  actingPrincipalType: 'organization',
  credentialFingerprint: 'c'.repeat(64),
} as const;

describe('mainserver content ownership API projection follow-up', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.finalizeJournal.mockResolvedValue(undefined);
    state.loadRecoverableTransfers.mockResolvedValue([]);
    state.markReconciliationRequired.mockResolvedValue(undefined);
    state.readFollowUp.mockReturnValue({
      instanceId: 'instance-1',
      keycloakSubject: 'kc-actor',
      actorAccountId: '11111111-1111-4111-8111-111111111111',
      actorDisplayName: 'Ausführende Person',
      actingPrincipalType: 'user',
      credentialFingerprint: 'b'.repeat(64),
      operationExternalId: 'operation-1',
    });
    state.resolveTarget.mockResolvedValue({
      ok: true,
      target: {
        dataProviderId: 'provider-target',
        dataProviderName: 'Zielorganisation',
        connection: {
          keycloakSubject: 'kc-actor',
          actingPrincipalType: 'organization',
          credentialFingerprint: 'a'.repeat(64),
        },
      },
    });
  });

  it('passes the generic type registry of the installed plugins to the dispatcher', async () => {
    state.dispatch.mockResolvedValue(new Response(null, { status: 404 }));

    await dispatchMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/faq.faq/faq-1/authorization'
      )
    );

    expect(state.dispatch).toHaveBeenCalledWith(
      expect.any(Request),
      expect.objectContaining({ genericTypeOwnership: studioMainserverGenericTypeOwnership })
    );
    expect(studioMainserverGenericTypeOwnership).toMatchObject({
      FAQ: 'faq.faq',
      ConstructionSite: 'construction-sites.construction-site',
    });
  });

  it.each([
    ['news.article', 'news-1'],
    ['construction-sites.construction-site', 'construction-1'],
    ['jobs.job', 'job-1'],
  ] as const)(
    'refreshes the confirmed %s entity under target credentials without changing provider success',
    async (contentType, contentId) => {
      state.dispatch.mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              contentId,
              targetPrincipal: {
                type: 'organization',
                id: '22222222-2222-4222-8222-222222222222',
              },
              targetDataProvider: { id: 'provider-target', name: 'Zielorganisation' },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      );

      const response = await dispatchMainserverContentOwnershipRequest(
        new Request(
          `https://studio.test/api/v1/mainserver/content-ownership/${contentType}/${contentId}/transfer`,
          { method: 'POST' }
        )
      );

      expect(response?.status).toBe(200);
      expect(state.refreshProjection).toHaveBeenCalledWith(
        expect.objectContaining({
          contentType,
          entityId: contentId,
          organizationId: '22222222-2222-4222-8222-222222222222',
          actorAccountId: '11111111-1111-4111-8111-111111111111',
          actorDisplayName: 'Ausführende Person',
          transferActorReadContext: {
            keycloakSubject: 'kc-actor',
            actorAccountId: '11111111-1111-4111-8111-111111111111',
            actingPrincipalType: 'user',
            credentialFingerprint: 'b'.repeat(64),
          },
          ownershipPrincipal: {
            type: 'organization',
            id: '22222222-2222-4222-8222-222222222222',
          },
          actingPrincipalType: 'organization',
          credentialFingerprint: 'a'.repeat(64),
          operation: 'update',
        })
      );
      expect(state.finalizeJournal).toHaveBeenCalledWith({
        instanceId: 'instance-1',
        operationExternalId: 'operation-1',
        providerOutcome: 'succeeded',
        reconciliationStatus: 'complete',
        completedSteps: ['target_projection_refreshed'],
        contentId,
      });
    }
  );

  it('keeps local and provider ids separate after a confirmed project transfer', async () => {
    state.dispatch.mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            contentId: 'project-source-1',
            targetPrincipal: {
              type: 'organization',
              id: '22222222-2222-4222-8222-222222222222',
            },
            targetDataProvider: { id: 'provider-target' },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );

    await dispatchMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/projects.project/project-local-1/transfer',
        { method: 'POST' }
      )
    );

    expect(state.refreshProjection).toHaveBeenCalledWith(
      expect.objectContaining({ entityId: 'project-source-1' })
    );
    expect(state.finalizeJournal).toHaveBeenCalledWith(
      expect.objectContaining({ contentId: 'project-local-1' })
    );
  });

  it.each([
    {
      error: 'projection down',
      step: 'target_projection_refresh_failed',
      code: 'content_transfer_projection_refresh_failed',
    },
    {
      error: 'content_transfer_actor_projection_refresh_failed',
      step: 'actor_projection_refresh_failed',
      code: 'content_transfer_actor_projection_refresh_failed',
    },
  ])('keeps a confirmed transfer successful when $step', async ({ error, step, code }) => {
    state.dispatch.mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            contentId: 'news-1',
            targetPrincipal: {
              type: 'organization',
              id: '22222222-2222-4222-8222-222222222222',
            },
            targetDataProvider: { id: 'provider-target' },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    state.refreshProjection.mockRejectedValueOnce(new Error(error));
    state.markReconciliationRequired.mockRejectedValueOnce(new Error('database down'));

    const response = await dispatchMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST' }
      )
    );

    expect(response?.status).toBe(200);
    expect(state.markReconciliationRequired).toHaveBeenCalledWith({
      instanceId: 'instance-1',
      operationExternalId: 'operation-1',
      completedStep: step,
      lastErrorCode: code,
    });
    expect(state.finalizeJournal).not.toHaveBeenCalled();
  });

  it('does not finalize a confirmed transfer while its projection history is deferred', async () => {
    state.dispatch.mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            contentId: 'news-1',
            targetPrincipal: {
              type: 'organization',
              id: '22222222-2222-4222-8222-222222222222',
            },
            targetDataProvider: { id: 'provider-target' },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    state.refreshProjection.mockResolvedValueOnce(true);

    await dispatchMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST' }
      )
    );

    expect(state.finalizeJournal).not.toHaveBeenCalled();
  });

  it('only closes a deferred transfer after the target projection has been refreshed', async () => {
    const operation = {
      instanceId: originalActor.instanceId,
      contentType: 'poi.point-of-interest',
      contentId: 'local-poi-1',
      providerEntityId: 'provider-poi-1',
      operationExternalId: 'operation-deferred',
    };
    const pending = {
      operationExternalId: operation.operationExternalId,
      actor: originalActor,
      expectedDataProviderId: 'provider-target',
      targetPrincipal: { type: 'organization', id: '22222222-2222-4222-8222-222222222222' },
    };
    state.loadRecoverableTransfers.mockImplementation(
      async ({ currentDataProviderId }: { currentDataProviderId: string }) =>
        currentDataProviderId === pending.expectedDataProviderId ? [pending] : []
    );
    state.refreshProjection.mockResolvedValueOnce(true).mockResolvedValueOnce(undefined);

    await expect(completeDeferredOwnershipProjection({
      ...operation, currentDataProviderId: 'provider-source',
    })).resolves.toBe(false);
    expect(state.refreshProjection).not.toHaveBeenCalled();

    const replay = () => completeDeferredOwnershipProjection({
      ...operation, currentDataProviderId: 'provider-target',
    });
    await expect(replay()).resolves.toBe(false);
    expect(state.finalizeJournal).not.toHaveBeenCalled();
    await expect(replay()).resolves.toBe(true);
    expect(state.refreshProjection).toHaveBeenLastCalledWith(expect.objectContaining({
      entityId: operation.providerEntityId,
      mutationRef: operation.operationExternalId,
      preserveExistingContentState: true,
    }));
    expect(state.finalizeJournal).toHaveBeenCalledExactlyOnceWith({
      instanceId: operation.instanceId,
      operationExternalId: operation.operationExternalId,
      providerOutcome: 'succeeded',
      reconciliationStatus: 'complete',
      completedSteps: ['target_projection_refreshed'],
      contentId: operation.contentId,
    });
    expect(state.dispatch).not.toHaveBeenCalled();
  });

  it('writes account transfers into the recipient scope while retaining the audit actor', async () => {
    state.resolveTarget.mockResolvedValueOnce({
      ok: true,
      target: {
        dataProviderId: 'provider-target',
        connection: {
          keycloakSubject: 'kc-recipient',
          actingPrincipalType: 'user',
          credentialFingerprint: 'b'.repeat(64),
        },
      },
    });
    state.dispatch.mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            contentId: 'news-1',
            targetPrincipal: {
              type: 'account',
              id: '22222222-2222-4222-8222-222222222222',
            },
            targetDataProvider: { id: 'provider-target' },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );

    await dispatchMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST' }
      )
    );

    expect(state.refreshProjection).toHaveBeenCalledWith(
      expect.objectContaining({
        actorAccountId: '22222222-2222-4222-8222-222222222222',
        auditActorAccountId: '11111111-1111-4111-8111-111111111111',
        keycloakSubject: 'kc-recipient',
      })
    );
  });

  it('repairs a provider-confirmed projection before dispatching another transfer', async () => {
    state.loadRecoverableTransfers.mockResolvedValueOnce([
      {
        operationExternalId: 'operation-previous',
        actor: originalActor,
        expectedDataProviderId: 'provider-target',
        targetPrincipal: {
          type: 'organization',
          id: '22222222-2222-4222-8222-222222222222',
        },
      },
    ]);
    state.dispatch.mockImplementationOnce(async (_request, options) => {
      await options.reconcilePreviousTransfer({
        instanceId: 'instance-1',
        contentType: 'news.article',
        contentId: 'news-1',
        providerEntityId: 'news-1',
        currentDataProviderId: 'provider-target',
      });
      return new Response(JSON.stringify({ error: 'content_transfer_target_invalid' }), {
        status: 409,
        headers: { 'content-type': 'application/json' },
      });
    });

    await dispatchMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST' }
      )
    );

    expect(state.loadRecoverableTransfers).toHaveBeenCalledWith({
      instanceId: 'instance-1',
      contentType: 'news.article',
      contentId: 'news-1',
      currentDataProviderId: 'provider-target',
    });
    expect(state.refreshProjection).toHaveBeenCalledWith(
      expect.objectContaining({
        mutationRef: 'operation-previous',
        auditActorAccountId: originalActor.actorAccountId,
        actorDisplayName: originalActor.actorDisplayName,
        transferActorReadContext: {
          keycloakSubject: originalActor.keycloakSubject,
          actorAccountId: originalActor.actorAccountId,
          organizationId: originalActor.activeOrganizationId,
          actingPrincipalType: originalActor.actingPrincipalType,
          credentialFingerprint: originalActor.credentialFingerprint,
        },
        preserveExistingContentState: true,
        ownershipPrincipal: {
          type: 'organization',
          id: '22222222-2222-4222-8222-222222222222',
        },
      })
    );
    expect(state.finalizeJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        operationExternalId: 'operation-previous',
        reconciliationStatus: 'complete',
      })
    );
  });

  it('repairs a projected project through its Mainserver entity id', async () => {
    state.loadRecoverableTransfers.mockResolvedValueOnce([
      {
        operationExternalId: 'operation-previous',
        actor: originalActor,
        expectedDataProviderId: 'provider-target',
        targetPrincipal: {
          type: 'organization',
          id: '22222222-2222-4222-8222-222222222222',
        },
      },
    ]);
    state.dispatch.mockImplementationOnce(async (_request, options) => {
      await options.reconcilePreviousTransfer({
        instanceId: 'instance-1',
        contentType: 'projects.project',
        contentId: 'project-local-1',
        providerEntityId: 'project-source-1',
        currentDataProviderId: 'provider-target',
      });
      return new Response(null, { status: 409 });
    });

    await dispatchMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/projects.project/project-local-1/transfer',
        { method: 'POST' }
      )
    );

    expect(state.loadRecoverableTransfers).toHaveBeenCalledWith(
      expect.objectContaining({ contentId: 'project-local-1' })
    );
    expect(state.refreshProjection).toHaveBeenCalledWith(
      expect.objectContaining({ entityId: 'project-source-1' })
    );
    expect(state.finalizeJournal).toHaveBeenCalledWith(
      expect.objectContaining({ contentId: 'project-local-1' })
    );
  });

  it('keeps reconciliation blocked when the recorded target binding has changed', async () => {
    state.loadRecoverableTransfers.mockResolvedValueOnce([
      {
        operationExternalId: 'operation-previous',
        actor: originalActor,
        expectedDataProviderId: 'provider-recorded',
        targetPrincipal: {
          type: 'organization',
          id: '22222222-2222-4222-8222-222222222222',
        },
      },
    ]);
    state.dispatch.mockImplementationOnce(async (_request, options) => {
      await expect(
        options.reconcilePreviousTransfer({
          instanceId: 'instance-1',
          contentType: 'news.article',
          contentId: 'news-1',
          providerEntityId: 'news-1',
          currentDataProviderId: 'provider-recorded',
        })
      ).rejects.toThrow('content_transfer_target_binding_changed');
      return new Response(JSON.stringify({ error: 'content_transfer_reconciliation_required' }), {
        status: 409,
        headers: { 'content-type': 'application/json' },
      });
    });

    const response = await dispatchMainserverContentOwnershipRequest(
      new Request(
        'https://studio.test/api/v1/mainserver/content-ownership/news.article/news-1/transfer',
        { method: 'POST' }
      )
    );

    expect(response?.status).toBe(409);
    expect(state.refreshProjection).not.toHaveBeenCalled();
    expect(state.finalizeJournal).not.toHaveBeenCalled();
  });
});
