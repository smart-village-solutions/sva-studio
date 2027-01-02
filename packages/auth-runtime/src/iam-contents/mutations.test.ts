import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  authorizeContentActionMock: vi.fn(),
  authorizeUpdateContentActionsMock: vi.fn(),
  createContentMock: vi.fn(),
  createFailureResponseFromResponseMock: vi.fn(),
  createFailureResponseMock: vi.fn(),
  completeCreateIdempotencyMock: vi.fn(),
  createApiErrorMock: vi.fn(),
  deleteContentMock: vi.fn(),
  isContentStateValidationErrorMock: vi.fn(),
  loadContentByIdMock: vi.fn(),
  loadContentDetailMock: vi.fn(),
  loadContentRowByIdMock: vi.fn(),
  logCreateFailureMock: vi.fn(),
  mapContentListItemMock: vi.fn(),
  parseCreateRequestMock: vi.fn(),
  parseRequestBodyMock: vi.fn(),
  readPathSegmentMock: vi.fn(),
  reserveCreateIdempotencyMock: vi.fn(),
  resolveContentAccessMock: vi.fn(),
  updateContentMock: vi.fn(),
  transferContentOwnershipMock: vi.fn(),
  validateContentTypePayloadMock: vi.fn(),
  validateCsrfMock: vi.fn(),
}));

vi.mock('../iam-account-management/api-helpers.js', () => ({
  asApiItem: vi.fn(),
  createApiError: (...args: unknown[]) => state.createApiErrorMock(...args),
  parseRequestBody: (...args: unknown[]) => state.parseRequestBodyMock(...args),
  readPathSegment: (...args: unknown[]) => state.readPathSegmentMock(...args),
}));

vi.mock('../iam-account-management/shared.js', () => ({
  completeIdempotency: vi.fn(),
  reserveIdempotency: vi.fn(),
}));

vi.mock('../db.js', () => ({
  jsonResponse: (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
}));

vi.mock('../iam-account-management/csrf.js', () => ({
  validateCsrf: (...args: unknown[]) => state.validateCsrfMock(...args),
}));

vi.mock('./content-type-registry.js', () => ({
  validateContentTypePayload: (...args: unknown[]) => state.validateContentTypePayloadMock(...args),
}));

vi.mock('./mutation-authorization.js', () => ({
  authorizeUpdateContentActions: (...args: unknown[]) =>
    state.authorizeUpdateContentActionsMock(...args),
}));

vi.mock('./mutation-helpers.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('./mutation-helpers.js')>(),
  rejectDedicatedEditorCoreMutation: (contentType: string) =>
    ['vouchers.voucher', 'jobs.job'].includes(contentType)
      ? new Response(null, { status: 409 })
      : null,
  createFailureResponse: (...args: unknown[]) => state.createFailureResponseMock(...args),
  createFailureResponseFromResponse: (...args: unknown[]) =>
    state.createFailureResponseFromResponseMock(...args),
  logCreateFailure: (...args: unknown[]) => state.logCreateFailureMock(...args),
  parseCreateRequest: (...args: unknown[]) => state.parseCreateRequestMock(...args),
  reserveCreateIdempotency: (...args: unknown[]) => state.reserveCreateIdempotencyMock(...args),
  completeCreateIdempotency: (...args: unknown[]) => state.completeCreateIdempotencyMock(...args),
}));

vi.mock('./request-context.js', () => ({
  authorizeContentAction: (...args: unknown[]) => state.authorizeContentActionMock(...args),
  resolveContentAccess: (...args: unknown[]) => state.resolveContentAccessMock(...args),
}));

vi.mock('./repository.js', () => ({
  ContentRevisionConflict: class extends Error {},
  ContentOwnershipTransferError: class ContentOwnershipTransferError extends Error {
    constructor(readonly code: string) {
      super(code);
    }
  },
  createContent: (...args: unknown[]) => state.createContentMock(...args),
  deleteContent: (...args: unknown[]) => state.deleteContentMock(...args),
  loadContentById: (...args: unknown[]) => state.loadContentByIdMock(...args),
  loadContentDetail: (...args: unknown[]) => state.loadContentDetailMock(...args),
  loadContentRowById: (...args: unknown[]) => state.loadContentRowByIdMock(...args),
  updateContent: (...args: unknown[]) => state.updateContentMock(...args),
  transferContentOwnership: (...args: unknown[]) => state.transferContentOwnershipMock(...args),
}));

vi.mock('./repository-mappers.js', () => ({
  mapContentListItem: (...args: unknown[]) => state.mapContentListItemMock(...args),
}));

vi.mock('./repository-state-validation.js', () => ({
  isContentStateValidationError: (...args: unknown[]) =>
    state.isContentStateValidationErrorMock(...args),
}));

vi.mock('./schemas.js', () => ({
  transferContentOwnershipSchema: {},
  updateContentSchema: {},
}));

const {
  createContentResponse,
  deleteContentResponse,
  transferContentOwnershipResponse,
  updateContentResponse,
} = await import('./mutations.js');
const { ContentOwnershipTransferError } = await import('./repository.js');

const actor = {
  instanceId: 'instance-1',
  keycloakSubject: 'subject-1',
  actorAccountId: 'account-1',
  actorDisplayName: 'Actor',
  requestId: 'request-1',
  activeOrganizationId: '11111111-1111-4111-8111-111111111111',
} as const;

describe('content mutations', () => {
  beforeEach(() => {
    for (const mock of Object.values(state)) {
      mock.mockReset();
    }

    state.parseCreateRequestMock.mockResolvedValue({
      idempotencyKey: 'idem-1',
      rawBody: '{"contentType":"news.article"}',
      parsedData: {
        contentType: 'news.article',
        title: 'Titel',
        payload: { body: 'Text' },
        status: 'draft',
        validationState: 'valid',
      },
      payload: { body: 'Text' },
    });
    state.reserveCreateIdempotencyMock.mockResolvedValue(null);
    state.authorizeContentActionMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: 'forbidden', message: 'Keine Berechtigung für diese Inhaltsoperation.' },
          requestId: 'request-1',
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      )
    );
    state.createFailureResponseFromResponseMock.mockResolvedValue(
      new Response('forbidden', { status: 403 })
    );
    state.createFailureResponseMock.mockImplementation(
      async (
        _actor: unknown,
        _idempotencyKey: string,
        status: number,
        code: string,
        message: string
      ) =>
        new Response(JSON.stringify({ error: { code, message } }), {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
    );
    state.createApiErrorMock.mockImplementation(
      (status: number, code: string, message: string) =>
        new Response(JSON.stringify({ error: { code, message } }), {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
    );
    state.resolveContentAccessMock.mockResolvedValue({ canRead: true });
    state.loadContentDetailMock.mockResolvedValue({ id: 'content-1', history: [] });
    state.createContentMock.mockResolvedValue('content-1');
    state.completeCreateIdempotencyMock.mockResolvedValue(undefined);
    state.authorizeUpdateContentActionsMock.mockResolvedValue(null);
    state.validateCsrfMock.mockReturnValue(null);
    state.readPathSegmentMock.mockReturnValue('content-1');
    state.parseRequestBodyMock.mockResolvedValue({ ok: true, data: { title: 'Neu' } });
    state.loadContentByIdMock.mockResolvedValue({
      id: 'content-1',
      contentType: 'news.article',
      organizationId: '11111111-1111-4111-8111-111111111111',
      status: 'draft',
    });
    state.validateContentTypePayloadMock.mockReturnValue({ ok: true, payload: { body: 'Text' } });
    state.updateContentMock.mockResolvedValue('content-1');
    state.transferContentOwnershipMock.mockResolvedValue({
      contentId: 'content-1',
      sourcePrincipal: {
        type: 'account',
        id: '00000000-0000-4000-8000-000000000010',
      },
      targetPrincipal: {
        type: 'organization',
        id: '00000000-0000-4000-8000-000000000020',
      },
      authorDisplayName: 'Autor',
    });
    state.loadContentRowByIdMock.mockResolvedValue({
      id: 'content-1',
      content_type: 'news.article',
      instance_id: 'instance-1',
      organization_id: '11111111-1111-4111-8111-111111111111',
      owner_subject_id: null,
      title: 'Titel',
      published_at: null,
      publish_from: null,
      publish_until: null,
      created_at: '2026-04-26T10:00:00.000Z',
      created_by: 'creator-1',
      updated_at: '2026-04-26T10:00:00.000Z',
      updated_by: 'updater-1',
      author_display_mode: 'organization',
      author_display_name: 'Actor',
      payload_json: {},
      status: 'draft',
      validation_state: 'valid',
      history_ref: 'history-1',
      current_revision_ref: null,
      last_audit_event_ref: null,
    });
    state.mapContentListItemMock.mockReturnValue({
      id: 'content-1',
      contentType: 'news.article',
      organizationId: '11111111-1111-4111-8111-111111111111',
    });
    state.deleteContentMock.mockResolvedValue('content-1');
    state.isContentStateValidationErrorMock.mockReturnValue(false);
    state.createApiErrorMock.mockImplementation((status: number) => new Response(null, { status }));
  });

  it('reserves the idempotency key before authorization short-circuits create requests', async () => {
    const response = await createContentResponse(
      new Request('https://studio.test/api/v1/iam/contents'),
      actor
    );

    expect(response.status).toBe(403);
    expect(state.reserveCreateIdempotencyMock).toHaveBeenCalledWith(
      actor,
      'idem-1',
      '{"contentType":"news.article"}'
    );
    expect(state.authorizeContentActionMock).toHaveBeenCalledWith(
      actor,
      'content.create',
      expect.objectContaining({
        contentType: 'news.article',
        domainCapability: 'content.create',
        organizationId: '11111111-1111-4111-8111-111111111111',
      })
    );
    expect(state.reserveCreateIdempotencyMock.mock.invocationCallOrder[0]).toBeLessThan(
      state.authorizeContentActionMock.mock.invocationCallOrder[0]
    );
    expect(state.createFailureResponseFromResponseMock).toHaveBeenCalledOnce();
    expect(state.createContentMock).not.toHaveBeenCalled();
  });

  it('returns early for parsed create responses and idempotency replay responses', async () => {
    const parseResponse = new Response('invalid', { status: 400 });
    state.parseCreateRequestMock.mockResolvedValueOnce(parseResponse);
    expect(
      await createContentResponse(new Request('https://studio.test/api/v1/iam/contents'), actor)
    ).toBe(parseResponse);

    const replayResponse = new Response('replay', { status: 201 });
    state.authorizeContentActionMock.mockResolvedValueOnce(null);
    state.reserveCreateIdempotencyMock.mockResolvedValueOnce(replayResponse);
    expect(
      await createContentResponse(new Request('https://studio.test/api/v1/iam/contents'), actor)
    ).toBe(replayResponse);
  });

  it('creates content successfully and completes idempotency with the response body', async () => {
    state.authorizeContentActionMock.mockResolvedValueOnce(null);

    const response = await createContentResponse(
      new Request('https://studio.test/api/v1/iam/contents'),
      actor
    );

    expect(response.status).toBe(201);
    expect(state.createContentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'instance-1',
        actorAccountId: 'account-1',
        organizationId: '11111111-1111-4111-8111-111111111111',
      })
    );
    expect(state.completeCreateIdempotencyMock).toHaveBeenCalledOnce();
  });

  it('derives create ownership only from the active organization context', async () => {
    state.parseCreateRequestMock.mockResolvedValueOnce({
      idempotencyKey: 'idem-1',
      rawBody:
        '{"contentType":"news.article","organizationId":"22222222-2222-4222-8222-222222222222"}',
      parsedData: {
        contentType: 'news.article',
        organizationId: '22222222-2222-4222-8222-222222222222',
        title: 'Titel',
        payload: { body: 'Text' },
        status: 'draft',
        validationState: 'valid',
      },
      payload: { body: 'Text' },
    });
    state.authorizeContentActionMock.mockResolvedValueOnce(null);

    const response = await createContentResponse(
      new Request('https://studio.test/api/v1/iam/contents'),
      actor
    );

    expect(response.status).toBe(201);
    expect(state.authorizeContentActionMock).toHaveBeenCalledWith(
      actor,
      'content.create',
      expect.objectContaining({
        organizationId: '11111111-1111-4111-8111-111111111111',
      })
    );
    expect(state.createContentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: '11111111-1111-4111-8111-111111111111',
      })
    );
  });

  it('maps create validation and database failures to the shared failure helpers', async () => {
    state.authorizeContentActionMock.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    state.createContentMock.mockRejectedValueOnce({ code: 'content_publication_window_invalid' });
    state.isContentStateValidationErrorMock.mockImplementation((error: unknown) =>
      Boolean(error && typeof error === 'object' && 'code' in (error as Record<string, unknown>))
    );

    const validationResponse = await createContentResponse(
      new Request('https://studio.test/api/v1/iam/contents'),
      actor
    );
    expect(validationResponse.status).toBe(400);
    expect(state.createFailureResponseMock).toHaveBeenCalledOnce();
    expect(state.createFailureResponseFromResponseMock).not.toHaveBeenCalled();

    state.createContentMock.mockRejectedValueOnce(new Error('db down'));
    const failureResponse = await createContentResponse(
      new Request('https://studio.test/api/v1/iam/contents'),
      actor
    );
    expect(failureResponse.status).toBe(503);
    expect(state.logCreateFailureMock).toHaveBeenCalledOnce();
  });

  it('maps author display validation failures to stable invalid request responses', async () => {
    state.authorizeContentActionMock.mockResolvedValue(null);
    state.isContentStateValidationErrorMock.mockImplementation((error: unknown) =>
      Boolean(error && typeof error === 'object' && 'code' in (error as Record<string, unknown>))
    );
    state.createContentMock
      .mockRejectedValueOnce({ code: 'content_author_display_mode_not_allowed' })
      .mockRejectedValueOnce({ code: 'content_author_organization_not_found' });

    const modeResponse = await createContentResponse(
      new Request('https://studio.test/api/v1/iam/contents'),
      actor
    );
    const modeBody = (await modeResponse.json()) as {
      error: { message: string; details?: { reason_code?: string } };
    };

    expect(modeResponse.status).toBe(400);
    expect(modeBody.error.message).toBe(
      'Die gewählte Autorenanzeige ist für diese Organisation nicht erlaubt.'
    );

    const organizationResponse = await createContentResponse(
      new Request('https://studio.test/api/v1/iam/contents'),
      actor
    );
    const organizationBody = (await organizationResponse.json()) as {
      error: { message: string; details?: { reason_code?: string } };
    };

    expect(organizationResponse.status).toBe(400);
    expect(organizationBody.error.message).toBe(
      'Die Organisation für die Autorenanzeige wurde nicht gefunden.'
    );
    expect(state.createFailureResponseMock).toHaveBeenCalledTimes(2);
    expect(state.createFailureResponseMock).toHaveBeenNthCalledWith(
      1,
      actor,
      'idem-1',
      400,
      'invalid_request',
      'Die gewählte Autorenanzeige ist für diese Organisation nicht erlaubt.'
    );
    expect(state.createFailureResponseMock).toHaveBeenNthCalledWith(
      2,
      actor,
      'idem-1',
      400,
      'invalid_request',
      'Die Organisation für die Autorenanzeige wurde nicht gefunden.'
    );
  });

  it('requires an organization and a draft when creating a station', async () => {
    const request = new Request('https://studio.test/api/v1/iam/contents');
    const station = { contentType: 'measurement-stations.station', title: 'Park' };
    state.parseCreateRequestMock.mockResolvedValueOnce({
      parsedData: { ...station, status: 'published' },
    });
    expect((await createContentResponse(request, actor)).status).toBe(400);
    state.parseCreateRequestMock.mockResolvedValueOnce({
      parsedData: { ...station, status: 'draft' },
    });
    const personal = { ...actor, activeOrganizationId: undefined };
    expect((await createContentResponse(request, personal)).status).toBe(400);
    expect(state.createContentMock).not.toHaveBeenCalled();
  });

  it('keeps station ownership, editor fields and exact revision after authorization', async () => {
    const url = 'https://studio.test/api/v1/iam/contents/content-1';
    const request = new Request(url, { headers: { 'If-Match': '"first"' } });
    state.loadContentByIdMock.mockResolvedValue({
      id: 'content-1',
      contentType: 'measurement-stations.station',
      organizationId: actor.activeOrganizationId,
      ownerOrganizationId: actor.activeOrganizationId,
    });
    state.parseRequestBodyMock.mockResolvedValueOnce({ ok: true, data: { organizationId: 'other' } });
    expect((await updateContentResponse(request, actor)).status).toBe(409);
    state.parseRequestBodyMock.mockResolvedValueOnce({ ok: true, data: { status: 'published' } });
    expect((await updateContentResponse(request, actor)).status).toBe(409);
    expect((await updateContentResponse(new Request(url), actor)).status).toBe(409);
    expect(state.updateContentMock).not.toHaveBeenCalled();
    const { ContentRevisionConflict } = await import('./repository.js');
    state.updateContentMock.mockRejectedValueOnce(new ContentRevisionConflict());
    expect((await updateContentResponse(request, actor)).status).toBe(409);
    const personal = { ...actor, activeOrganizationId: undefined };
    expect((await updateContentResponse(request, personal)).status).toBe(200);
    expect(state.updateContentMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        expectedRevision: 'first',
        expectedSourcePrincipal: { type: 'organization', id: actor.activeOrganizationId },
        title: 'Neu',
      })
    );
    expect(state.updateContentMock.mock.lastCall?.[0]).not.toHaveProperty('organizationId');
  });

  it('handles update request validation, authorization and success paths', async () => {
    const csrfResponse = new Response('csrf', { status: 403 });
    state.validateCsrfMock.mockReturnValueOnce(csrfResponse);
    expect(
      await updateContentResponse(
        new Request('https://studio.test/api/v1/iam/contents/content-1'),
        actor
      )
    ).toBe(csrfResponse);

    state.readPathSegmentMock.mockReturnValueOnce('');
    const missingId = await updateContentResponse(
      new Request('https://studio.test/api/v1/iam/contents/content-1'),
      actor
    );
    expect(missingId.status).toBe(400);

    state.parseRequestBodyMock.mockResolvedValueOnce({ ok: false, message: 'invalid body' });
    const invalidBody = await updateContentResponse(
      new Request('https://studio.test/api/v1/iam/contents/content-1'),
      actor
    );
    expect(invalidBody.status).toBe(400);

    state.loadContentByIdMock.mockResolvedValueOnce(undefined);
    const notFound = await updateContentResponse(
      new Request('https://studio.test/api/v1/iam/contents/content-1'),
      actor
    );
    expect(notFound.status).toBe(404);

    state.authorizeUpdateContentActionsMock.mockResolvedValueOnce(
      new Response('forbidden', { status: 403 })
    );
    const denied = await updateContentResponse(
      new Request('https://studio.test/api/v1/iam/contents/content-1'),
      actor
    );
    expect(denied.status).toBe(403);

    const ok = await updateContentResponse(
      new Request('https://studio.test/api/v1/iam/contents/content-1'),
      actor
    );
    expect(ok.status).toBe(200);
    expect(state.updateContentMock).toHaveBeenCalled();
  });

  it('passes visible author updates through normal update authorization', async () => {
    state.parseRequestBodyMock.mockResolvedValueOnce({
      ok: true,
      data: { authorDisplayName: 'Stadt Musterhausen' },
    });

    const response = await updateContentResponse(
      new Request('https://studio.test/api/v1/iam/contents/content-1'),
      actor
    );

    expect(response.status).toBe(200);
    expect(state.authorizeUpdateContentActionsMock).toHaveBeenCalledWith(
      actor,
      'content-1',
      expect.anything(),
      { authorDisplayName: 'Stadt Musterhausen' }
    );
    expect(state.updateContentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        authorDisplayName: 'Stadt Musterhausen',
      })
    );
  });

  it('handles delete request validation, authorization and success paths', async () => {
    const csrfResponse = new Response('csrf', { status: 403 });
    state.validateCsrfMock.mockReturnValueOnce(csrfResponse);
    expect(
      await deleteContentResponse(
        new Request('https://studio.test/api/v1/iam/contents/content-1'),
        actor
      )
    ).toBe(csrfResponse);

    state.readPathSegmentMock.mockReturnValueOnce('');
    const missingId = await deleteContentResponse(
      new Request('https://studio.test/api/v1/iam/contents/content-1'),
      actor
    );
    expect(missingId.status).toBe(400);

    state.loadContentRowByIdMock.mockResolvedValueOnce(undefined);
    const notFound = await deleteContentResponse(
      new Request('https://studio.test/api/v1/iam/contents/content-1'),
      actor
    );
    expect(notFound.status).toBe(404);

    state.authorizeContentActionMock.mockResolvedValueOnce(
      new Response('forbidden', { status: 403 })
    );
    const denied = await deleteContentResponse(
      new Request('https://studio.test/api/v1/iam/contents/content-1'),
      actor
    );
    expect(denied.status).toBe(403);

    state.authorizeContentActionMock.mockResolvedValueOnce(null);
    const ok = await deleteContentResponse(
      new Request('https://studio.test/api/v1/iam/contents/content-1'),
      actor
    );
    expect(ok.status).toBe(200);
    expect(state.deleteContentMock).toHaveBeenCalled();
  });

  it('authorizes ownership transfer only against the current source content', async () => {
    state.parseRequestBodyMock.mockResolvedValueOnce({
      ok: true,
      data: {
        targetPrincipal: {
          type: 'organization',
          id: '00000000-0000-4000-8000-000000000020',
        },
      },
    });
    state.loadContentByIdMock.mockResolvedValueOnce({
      id: 'content-1',
      contentType: 'generic',
      organizationId: '00000000-0000-4000-8000-000000000030',
      ownerUserId: '00000000-0000-4000-8000-000000000010',
      status: 'draft',
    });
    state.authorizeContentActionMock.mockResolvedValueOnce(null);

    const response = await transferContentOwnershipResponse(
      new Request('https://studio.test/api/v1/iam/contents/content-1/transfer-ownership', {
        method: 'POST',
      }),
      actor
    );

    expect(response.status).toBe(200);
    expect(state.authorizeContentActionMock).toHaveBeenCalledWith(
      actor,
      'content.transferOwnership',
      {
        contentId: 'content-1',
        contentType: 'generic',
        domainCapability: 'content.transfer_ownership',
        organizationId: '00000000-0000-4000-8000-000000000030',
        ownerUserId: '00000000-0000-4000-8000-000000000010',
        ownerOrganizationId: undefined,
      }
    );
    expect(state.transferContentOwnershipMock).toHaveBeenCalledWith(
      expect.objectContaining({
        instanceId: 'instance-1',
        contentId: 'content-1',
        targetPrincipal: {
          type: 'organization',
          id: '00000000-0000-4000-8000-000000000020',
        },
      })
    );
  });

  it('handles ownership transfer validation, authorization and repository failures', async () => {
    const request = () =>
      new Request('https://studio.test/api/v1/iam/contents/content-1/transfer-ownership', {
        method: 'POST',
      });
    const csrfResponse = new Response('csrf', { status: 403 });
    state.validateCsrfMock.mockReturnValueOnce(csrfResponse);
    expect(await transferContentOwnershipResponse(request(), actor)).toBe(csrfResponse);

    state.readPathSegmentMock.mockReturnValueOnce('');
    expect((await transferContentOwnershipResponse(request(), actor)).status).toBe(400);

    state.parseRequestBodyMock.mockResolvedValueOnce({ ok: false, message: 'invalid body' });
    expect((await transferContentOwnershipResponse(request(), actor)).status).toBe(400);

    state.parseRequestBodyMock.mockResolvedValue({
      ok: true,
      data: {
        targetPrincipal: {
          type: 'account',
          id: '00000000-0000-4000-8000-000000000020',
        },
      },
    });
    state.loadContentByIdMock.mockResolvedValueOnce(undefined);
    expect((await transferContentOwnershipResponse(request(), actor)).status).toBe(404);

    const deniedResponse = new Response('denied', { status: 403 });
    state.authorizeContentActionMock.mockResolvedValueOnce(deniedResponse);
    expect(await transferContentOwnershipResponse(request(), actor)).toBe(deniedResponse);

    state.authorizeContentActionMock.mockResolvedValue(null);
    for (const [code, status] of [
      ['content_not_found', 404],
      ['ownership_target_not_found', 404],
      ['ownership_target_inactive', 409],
      ['ownership_target_unchanged', 409],
      ['ownership_source_changed', 409],
    ] as const) {
      state.transferContentOwnershipMock.mockRejectedValueOnce(
        new ContentOwnershipTransferError(code)
      );
      expect((await transferContentOwnershipResponse(request(), actor)).status).toBe(status);
    }

    state.transferContentOwnershipMock.mockRejectedValueOnce(new Error('database down'));
    expect((await transferContentOwnershipResponse(request(), actor)).status).toBe(503);
  });
  it.each(['vouchers.voucher', 'jobs.job'])(
    'keeps %s creation and content/status changes out of generic Core mutations',
    async (contentType) => {
      state.parseCreateRequestMock.mockResolvedValue({ parsedData: { contentType } });
      expect(
        (
          await createContentResponse(
            new Request('https://studio.test/api/v1/iam/contents', { method: 'POST' }),
            actor
          )
        ).status
      ).toBe(409);
      expect(state.createContentMock).not.toHaveBeenCalled();
      state.loadContentByIdMock.mockResolvedValue({ id: 'voucher-core', contentType });
      state.parseRequestBodyMock.mockResolvedValue({ ok: true, data: { status: 'archived' } });
      expect(
        (
          await updateContentResponse(
            new Request('https://studio.test/api/v1/iam/contents/voucher-core', {
              method: 'PATCH',
            }),
            actor
          )
        ).status
      ).toBe(409);
      expect(state.updateContentMock).not.toHaveBeenCalled();
    }
  );
  it.each(['vouchers.voucher', 'jobs.job'])(
    'prevents generic Core deletion and ownership transfer of %s',
    async (contentType) => {
      state.authorizeContentActionMock.mockResolvedValue(undefined);
      state.loadContentRowByIdMock.mockResolvedValue({ id: 'voucher-core' });
      state.mapContentListItemMock.mockReturnValue({ id: 'voucher-core', contentType });
      expect(
        (
          await deleteContentResponse(
            new Request('https://studio.test/api/v1/iam/contents/voucher-core', {
              method: 'DELETE',
            }),
            actor
          )
        ).status
      ).toBe(409);
      expect(state.deleteContentMock).not.toHaveBeenCalled();
      state.loadContentByIdMock.mockResolvedValue({ id: 'voucher-core', contentType });
      expect(
        (
          await transferContentOwnershipResponse(
            new Request('https://studio.test/api/v1/iam/contents/voucher-core/ownership', {
              method: 'POST',
            }),
            actor
          )
        ).status
      ).toBe(409);
      expect(state.transferContentOwnershipMock).not.toHaveBeenCalled();
    }
  );
});
