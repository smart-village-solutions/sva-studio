import { DEFAULT_ACCOUNT_INVITATION_TEMPLATE } from '@sva/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  synchronizeMailTemplate: vi.fn(),
  getWorkspaceContext: vi.fn(() => ({ requestId: 'req-1' })),
  resolveUserMutationActor: vi.fn(),
  requireUserId: vi.fn(),
  resolveUserMutationTargetContext: vi.fn(),
  requireUserMutationIdentityProvider: vi.fn(),
  requireIdempotencyKey: vi.fn(),
  toPayloadHash: vi.fn(() => 'payload-hash'),
  reserveIdempotency: vi.fn(),
  completeIdempotency: vi.fn(async () => undefined),
  withInstanceScopedDb: vi.fn(
    async (_instanceId: string, work: (client: object) => Promise<unknown>) => work({})
  ),
  resolveUserDetail: vi.fn(),
  resolveActorMaxRoleLevel: vi.fn(async () => 100),
  ensureActorCanManageTarget: vi.fn(() => ({ ok: true })),
  resolveAuthConfigForInstance: vi.fn(),
  resolveInvitationDestination: vi.fn(),
  trackKeycloakCall: vi.fn(async (_operation: string, execute: () => Promise<unknown>) =>
    execute()
  ),
  emitActivityLog: vi.fn(async () => undefined),
  iamUserOperationsCounter: {
    add: vi.fn(),
  },
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
  },
}));

vi.mock('@sva/server-runtime', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sva/server-runtime')>();
  return {
    ...actual,
    getWorkspaceContext: state.getWorkspaceContext,
    createSdkLogger: () => state.logger,
  };
});

vi.mock('../iam-instance-registry/mail-template-sync.js',()=>({synchronizeMailTemplate:state.synchronizeMailTemplate}));
vi.mock('../db.js', () => ({
  jsonResponse: (status: number, payload: unknown) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { 'content-type': 'application/json' },
    }),
}));

vi.mock('../config.js', () => ({
  resolveAuthConfigForInstance: state.resolveAuthConfigForInstance,
}));

vi.mock('./invitation-destination.js', () => ({
  resolveInvitationDestination: state.resolveInvitationDestination,
}));

vi.mock('./api-helpers.js', () => ({
  createApiError: (status: number, code: string, message: string, requestId?: string) =>
    new Response(
      JSON.stringify({
        error: { code, message },
        ...(requestId ? { requestId } : {}),
      }),
      { status, headers: { 'content-type': 'application/json' } }
    ),
  requireIdempotencyKey: state.requireIdempotencyKey,
  toPayloadHash: state.toPayloadHash,
}));

vi.mock('./shared.js', () => ({
  completeIdempotency: state.completeIdempotency,
  iamUserOperationsCounter: state.iamUserOperationsCounter,
  logger: state.logger,
  reserveIdempotency: state.reserveIdempotency,
  trackKeycloakCall: state.trackKeycloakCall,
  withInstanceScopedDb: state.withInstanceScopedDb,
}));

vi.mock('./shared-actor-authorization.js', () => ({
  ensureActorCanManageTarget: state.ensureActorCanManageTarget,
  resolveActorMaxRoleLevel: state.resolveActorMaxRoleLevel,
}));

vi.mock('./shared-activity.js', () => ({
  emitActivityLog: state.emitActivityLog,
}));

vi.mock('./user-mutation-request-context.shared.js', () => ({
  requireUserId: state.requireUserId,
  requireUserMutationIdentityProvider: state.requireUserMutationIdentityProvider,
  resolveUserMutationActor: state.resolveUserMutationActor,
  resolveUserMutationTargetContext: state.resolveUserMutationTargetContext,
}));

vi.mock('./user-detail-query.js', () => ({
  resolveUserDetail: state.resolveUserDetail,
}));

describe('sendPasswordSetupEmailInternal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.synchronizeMailTemplate.mockResolvedValue({status:'synced'});
    state.resolveInvitationDestination.mockResolvedValue({
      clientId: 'sva-studio',
      redirectUri: 'https://tenant.example.test/auth/callback',
    });
    state.ensureActorCanManageTarget.mockReturnValue({ ok: true });
    state.resolveUserMutationActor.mockResolvedValue({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
    });
    state.requireUserId.mockReturnValue('user-1');
    state.requireIdempotencyKey.mockReturnValue({ key: 'idem-1' });
    state.reserveIdempotency.mockResolvedValue({ status: 'reserved' });
    state.resolveUserDetail.mockResolvedValue({
      id: 'user-1',
      keycloakSubject: 'kc-user-1',
      displayName: 'Alice Example',
      roles: [],
    });
    state.resolveAuthConfigForInstance.mockResolvedValue({
      clientId: 'sva-studio',
      redirectUri: 'https://tenant.example.test/auth/callback',
      postLogoutRedirectUri: 'https://tenant.example.test/',
    });
    state.requireUserMutationIdentityProvider.mockResolvedValue({
      provider: {
        executeActionsEmail: vi.fn(async () => undefined),
      },
    });
    state.resolveUserMutationTargetContext.mockResolvedValue({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
      identityProvider: {
        provider: {
          executeActionsEmail: vi.fn(async () => undefined),
        },
      },
      userId: 'user-1',
    });
  });

  it('sends the password setup email and returns sent', async () => {
    const { sendPasswordSetupEmailInternal } =
      await import('./user-password-setup-email-handler.js');

    const response = await sendPasswordSetupEmailInternal(
      new Request('http://localhost/api/v1/iam/users/user-1/send-password-setup-email', {
        method: 'POST',
        body: '{}',
      }),
      {
        sessionId: 'session-1',
        user: {
          id: 'kc-actor-1',
          instanceId: 'instance-1',
          roles: ['system_admin'],
        },
      }
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      data: { status: 'sent' },
      requestId: 'req-1',
    });
    const targetContext = await state.resolveUserMutationTargetContext.mock.results[0]?.value;
    const identityProvider = targetContext.identityProvider;
    expect(identityProvider.provider.executeActionsEmail).toHaveBeenCalledWith('kc-user-1', {
      actions: ['VERIFY_EMAIL', 'UPDATE_PASSWORD'],
      clientId: 'sva-studio',
      redirectUri: 'https://tenant.example.test/auth/callback',
    });
    expect(state.emitActivityLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        subjectId: 'user-1',
        eventType: 'user.password_setup_email_sent',
        result: 'success',
        payload: expect.objectContaining({
          title: 'Einladungs-E-Mail zum Passwort setzen versendet',
          description: 'Für dieses Konto wurde eine E-Mail zum Setzen des Passworts versendet.',
          operation: 'send_password_setup_email',
        }),
      })
    );
    expect(state.completeIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: 'POST:/api/v1/iam/users/$userId/send-password-setup-email',
        responseStatus: 200,
        status: 'COMPLETED',
      })
    );
  });

  it('uses the saved SSF purpose on resend', async () => {
    state.resolveUserDetail.mockResolvedValue({
      id: 'user-1',
      keycloakSubject: 'kc-user-1',
      displayName: 'Alice Example',
      roles: [],
      invitationPurpose: 'ssf',
    });
    state.resolveInvitationDestination.mockResolvedValue({
      clientId: 'ssf-frontend',
      redirectUri: 'https://dialog.kassel.de/login',
    });
    const { sendPasswordSetupEmailInternal } =
      await import('./user-password-setup-email-handler.js');
    const response = await sendPasswordSetupEmailInternal(
      new Request('http://localhost/api/v1/iam/users/user-1/send-password-setup-email', {
        method: 'POST',
        body: '{}',
      }),
      {
        sessionId: 'session-1',
        user: { id: 'kc-actor-1', instanceId: 'instance-1', roles: ['system_admin'] },
      }
    );
    expect(response.status).toBe(200);
    expect(state.resolveInvitationDestination).toHaveBeenCalledWith(
      expect.objectContaining({ purpose: 'ssf' })
    );
    const targetContext = await state.resolveUserMutationTargetContext.mock.results[0]?.value;
    expect(targetContext.identityProvider.provider.executeActionsEmail).toHaveBeenCalledWith(
      'kc-user-1',
      {
        actions: ['VERIFY_EMAIL', 'UPDATE_PASSWORD'],
        clientId: 'ssf-frontend',
        redirectUri: 'https://dialog.kassel.de/login',
      }
    );
  });

  it('blocks resend when automatic synchronization fails', async () => {
    state.synchronizeMailTemplate.mockResolvedValue({status:'failed'});
    state.resolveAuthConfigForInstance.mockResolvedValue({
      clientId: 'sva-studio',
      redirectUri: 'https://tenant.example.test/auth/callback',
      postLogoutRedirectUri: 'https://tenant.example.test/',
      accountInvitationTemplate: { ...DEFAULT_ACCOUNT_INVITATION_TEMPLATE, revision: 2 },
      tenantDisplayName: 'Demo',
      tenantHomepageUrl: 'https://tenant.example.test/',
    });
    const executeActionsEmail = vi.fn(async () => undefined);
    state.resolveUserMutationTargetContext.mockResolvedValue({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
      identityProvider: {
        provider: {
          executeActionsEmail,
          getRealmEmailTheme: vi.fn(async () => 'sva-kern2'),
          getRealmLocalizationTexts: vi.fn(async () => ({})),
        },
      },
      userId: 'user-1',
    });
    const { sendPasswordSetupEmailInternal } =
      await import('./user-password-setup-email-handler.js');

    const response = await sendPasswordSetupEmailInternal(
      new Request('http://localhost/api/v1/iam/users/user-1/send-password-setup-email', {
        method: 'POST',
        body: '{}',
      }),
      {
        sessionId: 'session-1',
        user: { id: 'kc-actor-1', instanceId: 'instance-1', roles: ['system_admin'] },
      }
    );

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('invitation_template_not_synchronized');
    expect(executeActionsEmail).not.toHaveBeenCalled();
  });

  it('reports a missing SSF destination and does not send on resend', async () => {
    state.resolveUserDetail.mockResolvedValue({
      id: 'user-1',
      keycloakSubject: 'kc-user-1',
      displayName: 'Alice Example',
      roles: [],
      invitationPurpose: 'ssf',
    });
    state.resolveInvitationDestination.mockRejectedValue(
      new Error('ssf_invitation_client_not_ready')
    );
    const executeActionsEmail = vi.fn(async () => undefined);
    state.resolveUserMutationTargetContext.mockResolvedValue({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
      identityProvider: { provider: { executeActionsEmail } },
      userId: 'user-1',
    });
    const { sendPasswordSetupEmailInternal } =
      await import('./user-password-setup-email-handler.js');

    const response = await sendPasswordSetupEmailInternal(
      new Request('http://localhost/api/v1/iam/users/user-1/send-password-setup-email', {
        method: 'POST',
        body: '{}',
      }),
      {
        sessionId: 'session-1',
        user: { id: 'kc-actor-1', instanceId: 'instance-1', roles: ['system_admin'] },
      }
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'ssf_invitation_unavailable',
        message:
          'Die KasselDIALOG-Einladung konnte nicht versendet werden, weil das SSF-Anmeldeziel für diese Instanz nicht bereit ist.',
      },
      requestId: 'req-1',
    });
    expect(executeActionsEmail).not.toHaveBeenCalled();
  });

  it('returns not_found when the target user does not exist', async () => {
    state.resolveUserDetail.mockResolvedValue(null);
    const { sendPasswordSetupEmailInternal } =
      await import('./user-password-setup-email-handler.js');

    const response = await sendPasswordSetupEmailInternal(
      new Request('http://localhost/api/v1/iam/users/user-1/send-password-setup-email', {
        method: 'POST',
        body: '{}',
      }),
      {
        sessionId: 'session-1',
        user: {
          id: 'kc-actor-1',
          instanceId: 'instance-1',
          roles: ['system_admin'],
        },
      }
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: { code: 'not_found', message: 'Nutzer nicht gefunden.' },
      requestId: 'req-1',
    });
  });

  it('replays an existing idempotent response', async () => {
    state.reserveIdempotency.mockResolvedValue({
      status: 'replay',
      responseStatus: 200,
      responseBody: {
        data: { status: 'sent' },
        requestId: 'req-1',
      },
    });
    const { sendPasswordSetupEmailInternal } =
      await import('./user-password-setup-email-handler.js');

    const response = await sendPasswordSetupEmailInternal(
      new Request('http://localhost/api/v1/iam/users/user-1/send-password-setup-email', {
        method: 'POST',
        body: '{}',
      }),
      {
        sessionId: 'session-1',
        user: {
          id: 'kc-actor-1',
          instanceId: 'instance-1',
          roles: ['system_admin'],
        },
      }
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      data: { status: 'sent' },
      requestId: 'req-1',
    });
    expect(state.resolveUserDetail).not.toHaveBeenCalled();
  });

  it('returns an idempotency conflict when the key was reused with a different payload', async () => {
    state.reserveIdempotency.mockResolvedValue({
      status: 'conflict',
      message: 'idempotency mismatch',
    });
    const { sendPasswordSetupEmailInternal } =
      await import('./user-password-setup-email-handler.js');

    const response = await sendPasswordSetupEmailInternal(
      new Request('http://localhost/api/v1/iam/users/user-1/send-password-setup-email', {
        method: 'POST',
        body: '{}',
      }),
      {
        sessionId: 'session-1',
        user: {
          id: 'kc-actor-1',
          instanceId: 'instance-1',
          roles: ['system_admin'],
        },
      }
    );

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: { code: 'idempotency_key_reuse', message: 'idempotency mismatch' },
      requestId: 'req-1',
    });
  });

  it('returns forbidden when the actor cannot manage the target user', async () => {
    state.ensureActorCanManageTarget.mockReturnValue({
      ok: false,
      code: 'forbidden',
      message: 'Forbidden target',
    });
    const { sendPasswordSetupEmailInternal } =
      await import('./user-password-setup-email-handler.js');

    const response = await sendPasswordSetupEmailInternal(
      new Request('http://localhost/api/v1/iam/users/user-1/send-password-setup-email', {
        method: 'POST',
        body: '{}',
      }),
      {
        sessionId: 'session-1',
        user: {
          id: 'kc-actor-1',
          instanceId: 'instance-1',
          roles: ['system_admin'],
        },
      }
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: { code: 'forbidden', message: 'Forbidden target' },
      requestId: 'req-1',
    });
    expect(state.completeIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({
        responseStatus: 403,
        status: 'FAILED',
      })
    );
  });

  it('returns keycloak_unavailable when the provider cannot send execute-actions emails', async () => {
    state.resolveUserMutationTargetContext.mockResolvedValue({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
      identityProvider: {
        provider: {},
      },
      userId: 'user-1',
    });
    const { sendPasswordSetupEmailInternal } =
      await import('./user-password-setup-email-handler.js');

    const response = await sendPasswordSetupEmailInternal(
      new Request('http://localhost/api/v1/iam/users/user-1/send-password-setup-email', {
        method: 'POST',
        body: '{}',
      }),
      {
        sessionId: 'session-1',
        user: {
          id: 'kc-actor-1',
          instanceId: 'instance-1',
          roles: ['system_admin'],
        },
      }
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'keycloak_unavailable',
        message: 'Einladungs-E-Mail zum Passwort setzen konnte nicht an Keycloak übergeben werden.',
      },
      requestId: 'req-1',
    });
  });

  it('maps execute-actions-email failures to keycloak_unavailable and writes the failure audit', async () => {
    state.resolveUserMutationTargetContext.mockResolvedValue({
      actor: {
        instanceId: 'instance-1',
        actorAccountId: 'actor-1',
        requestId: 'req-1',
        traceId: 'trace-1',
      },
      identityProvider: {
        provider: {
          executeActionsEmail: vi.fn(async () => {
            throw new Error('smtp-down');
          }),
        },
      },
      userId: 'user-1',
    });
    const { sendPasswordSetupEmailInternal } =
      await import('./user-password-setup-email-handler.js');

    const response = await sendPasswordSetupEmailInternal(
      new Request('http://localhost/api/v1/iam/users/user-1/send-password-setup-email', {
        method: 'POST',
        body: '{}',
      }),
      {
        sessionId: 'session-1',
        user: {
          id: 'kc-actor-1',
          instanceId: 'instance-1',
          roles: ['system_admin'],
        },
      }
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'internal_error',
        message: 'Einladungs-E-Mail zum Passwort setzen konnte nicht gesendet werden.',
      },
      requestId: 'req-1',
    });
    expect(state.emitActivityLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        subjectId: 'user-1',
        eventType: 'user.password_setup_email_failed',
        result: 'failure',
        payload: expect.objectContaining({
          title: 'Versand der Einladungs-E-Mail zum Passwort setzen fehlgeschlagen',
          description:
            'Die E-Mail zum Setzen des Passworts konnte für dieses Konto nicht versendet werden.',
          operation: 'send_password_setup_email',
        }),
      })
    );
    expect(state.completeIdempotency).toHaveBeenCalledWith(
      expect.objectContaining({
        responseStatus: 500,
        status: 'FAILED',
      })
    );
  });
});
