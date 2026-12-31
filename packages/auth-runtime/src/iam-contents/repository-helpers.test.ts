import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ContentStateValidationError } from './repository-state-validation.js';
import type {
  ContentRow,
  CreateContentInput,
  DeleteContentInput,
  UpdateContentInput,
} from './repository-types.js';

const state = vi.hoisted(() => ({
  emitActivityLogMock: vi.fn(),
  resolveDomainCapabilityMock: vi.fn(),
}));

vi.mock('@sva/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sva/core')>();

  return {
    ...actual,
    resolveIamContentDomainCapabilityForPrimitiveAction: (...args: unknown[]) =>
      state.resolveDomainCapabilityMock(...args),
  };
});

vi.mock('../iam-account-management/shared.js', () => ({
  emitActivityLog: (...args: unknown[]) => state.emitActivityLogMock(...args),
  withInstanceScopedDb: vi.fn(),
}));

const {
  insertContentHistory,
  isContentMutationFinalized,
  loadCurrentContentRow,
  resolveContentUpdateReplay,
  resolveContentMutationMetadata,
} = await import('./repository-shared.js');
const {
  emitContentCreatedActivity,
  emitContentDeletedActivity,
  emitContentUpdatedActivity,
  emitExternalContentUpdatedActivity,
  insertContentRow,
  persistContentUpdateHistory,
  resolveCreateAuthorDisplay,
  resolveUpdateAuthorDisplay,
  updateContentRevisionRefs,
  updateContentRow,
  validatePublicationWindow,
} = await import('./repository-write-helpers.js');

const createClient = () => ({
  query: vi.fn(),
});

const createContentRow = (overrides: Partial<ContentRow> = {}): ContentRow => ({
  id: 'content-1',
  content_type: 'news.article',
  instance_id: 'instance-1',
  organization_id: null,
  owner_subject_id: null,
  owner_user_id: null,
  owner_organization_id: null,
  title: 'Titel',
  published_at: null,
  publish_from: null,
  publish_until: null,
  created_at: '2026-05-01T08:00:00.000Z',
  created_by: 'account-1',
  updated_at: '2026-05-01T08:00:00.000Z',
  updated_by: 'account-1',
  author_display_mode: 'organization',
  author_display_name: 'Autor',
  payload_json: { body: 'Text' },
  status: 'draft',
  validation_state: 'valid',
  history_ref: 'history-1',
  current_revision_ref: 'history-1',
  last_audit_event_ref: null,
  ...overrides,
});

const createCreateInput = (overrides: Partial<CreateContentInput> = {}): CreateContentInput => ({
  instanceId: 'instance-1',
  actorAccountId: '00000000-0000-0000-0000-000000000001',
  actorDisplayName: 'Autor',
  requestId: 'request-1',
  traceId: 'trace-1',
  contentType: 'news.article',
  title: 'Titel',
  payload: { body: 'Text' },
  status: 'draft',
  validationState: 'valid',
  ...overrides,
});

const createUpdateInput = (overrides: Partial<UpdateContentInput> = {}): UpdateContentInput => ({
  instanceId: 'instance-1',
  actorAccountId: '00000000-0000-0000-0000-000000000001',
  actorDisplayName: 'Autor',
  requestId: 'request-1',
  traceId: 'trace-1',
  contentId: 'content-1',
  ...overrides,
});

const createDeleteInput = (overrides: Partial<DeleteContentInput> = {}): DeleteContentInput => ({
  instanceId: 'instance-1',
  actorAccountId: '00000000-0000-0000-0000-000000000001',
  actorDisplayName: 'Autor',
  requestId: 'request-1',
  traceId: 'trace-1',
  contentId: 'content-1',
  ...overrides,
});

describe('iam content repository helpers', () => {
  beforeEach(() => {
    state.emitActivityLogMock.mockReset();
    state.resolveDomainCapabilityMock.mockReset();
    state.emitActivityLogMock.mockResolvedValue(undefined);
    state.resolveDomainCapabilityMock.mockReturnValue('content.manage');
  });

  it('loads the current content row and returns the first result', async () => {
    const client = createClient();
    const row = createContentRow();
    client.query.mockResolvedValue({ rows: [row, createContentRow({ id: 'content-2' })] });

    await expect(loadCurrentContentRow(client, 'instance-1', 'content-1')).resolves.toBe(row);

    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE content.instance_id = $1'),
      ['instance-1', 'content-1']
    );
  });

  it('serializes mutation finalization and detects an existing history entry', async () => {
    const client = createClient();
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'history-1' }] });

    await expect(
      isContentMutationFinalized(client, {
        instanceId: 'instance-1',
        contentId: 'content-1',
        mutationRef: 'mutation-1',
      })
    ).resolves.toBe(true);

    expect(client.query).toHaveBeenNthCalledWith(
      1,
      'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2));',
      ['instance-1', 'content-1:mutation-1']
    );
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('AND mutation_ref = $3'),
      ['instance-1', 'content-1', 'mutation-1']
    );
  });

  it('skips a superseded transfer with existing history under the Core lock', async () => {
    const client = createClient();
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'history-1' }] })
      .mockResolvedValueOnce({ rows: [{ succeeded: true, unresolved: false }] });
    await expect(resolveContentUpdateReplay(client, createUpdateInput({
      mutationRef: 'transfer-t1',
      confirmedExternalOwner: { type: 'organization', id: 'owner-b' },
    }))).resolves.toEqual({ mutationFinalized: true, skip: true });
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining("newer.provider_outcome = 'succeeded'"), ['instance-1', 'transfer-t1']
    );
  });

  it('rejects a superseded transfer whose Core history is absent', async () => {
    const client = createClient();
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ succeeded: true, unresolved: false }] });
    await expect(resolveContentUpdateReplay(client, createUpdateInput({
      mutationRef: 'transfer-t1',
      confirmedExternalOwner: { type: 'organization', id: 'owner-b' },
    }))).rejects.toThrow('ownership_source_changed');
  });

  it('keeps a historized transfer open while a newer transfer is unconfirmed', async () => {
    const client = createClient();
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'history-1' }] })
      .mockResolvedValueOnce({ rows: [{ succeeded: false, unresolved: true }] });
    await expect(resolveContentUpdateReplay(client, createUpdateInput({
      mutationRef: 'transfer-t1',
      confirmedExternalOwner: { type: 'organization', id: 'owner-b' },
    }))).rejects.toThrow('ownership_source_changed');
  });

  it('retries a historized transfer after the newer transfer failed', async () => {
    const client = createClient();
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'history-1' }] })
      .mockResolvedValueOnce({ rows: [{ succeeded: false, unresolved: false }] });
    await expect(resolveContentUpdateReplay(client, createUpdateInput({
      mutationRef: 'transfer-t1',
      confirmedExternalOwner: { type: 'organization', id: 'owner-b' },
    }))).resolves.toEqual({ mutationFinalized: true, skip: false });
  });

  it('creates content history entries and throws when the database does not return an id', async () => {
    const client = createClient();
    client.query.mockResolvedValueOnce({ rows: [{ id: 'history-2' }] });

    await expect(
      insertContentHistory(client, {
        instanceId: 'instance-1',
        contentId: 'content-1',
        actorAccountId: '00000000-0000-0000-0000-000000000001',
        actorDisplayName: 'Autor',
        action: 'updated',
        changedFields: ['title'],
        previousStatus: 'draft',
        nextStatus: 'draft',
        summary: 'Inhalt aktualisiert',
        snapshot: { body: 'Neu' },
      })
    ).resolves.toBe('history-2');

    client.query.mockResolvedValueOnce({ rows: [{}] });

    await expect(
      insertContentHistory(client, {
        instanceId: 'instance-1',
        contentId: 'content-1',
        actorAccountId: '00000000-0000-0000-0000-000000000001',
        actorDisplayName: 'Autor',
        action: 'updated',
        changedFields: ['title'],
        snapshot: { body: 'Neu' },
      })
    ).rejects.toThrow('content_history_create_failed');
  });

  it('resolves update vs status-change mutation metadata', () => {
    expect(resolveContentMutationMetadata('draft', 'draft')).toEqual({
      activityEventType: 'iam.content.updated',
      historyAction: 'updated',
      historySummary: 'Inhalt aktualisiert',
    });

    expect(resolveContentMutationMetadata('draft', 'published')).toEqual({
      activityEventType: 'iam.content.status_changed',
      historyAction: 'status_changed',
      historySummary: 'Status geändert',
    });
  });

  it('validates publication windows before writes', () => {
    expect(() =>
      validatePublicationWindow({
        publishFrom: '2026-05-01T08:00:00.000Z',
        publishUntil: '2026-05-02T08:00:00.000Z',
      })
    ).not.toThrow();

    expect(() =>
      validatePublicationWindow({
        publishFrom: '2026-05-02T08:00:00.000Z',
        publishUntil: '2026-05-01T08:00:00.000Z',
      })
    ).toThrow(new ContentStateValidationError('content_publication_window_invalid'));
  });

  it('inserts content rows and throws when the database does not return an id', async () => {
    const client = createClient();
    client.query.mockResolvedValueOnce({ rows: [{ id: 'content-2' }] });

    await expect(insertContentRow(client, createCreateInput())).resolves.toBe('content-2');

    client.query.mockResolvedValueOnce({ rows: [{}] });

    await expect(insertContentRow(client, createCreateInput())).rejects.toThrow(
      'content_create_failed'
    );
  });

  it('does not grant ownership to the active team when the provider is unresolved', async () => {
    const client = createClient();
    client.query
      .mockResolvedValueOnce({ rows: [{ display_name: 'Team A' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'content-2' }] });
    await insertContentRow(
      client,
      createCreateInput({
        organizationId: '00000000-0000-0000-0000-000000000002',
        externalOwnershipUnassigned: true,
      })
    );
    expect(client.query.mock.calls[1]?.[1]?.slice(3, 5)).toEqual([null, null]);
  });

  it('uses the active organization display name as create author when available', async () => {
    const client = createClient();
    client.query
      .mockResolvedValueOnce({ rows: [{ display_name: 'Stadt Musterhausen' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'content-2' }] });

    await expect(
      insertContentRow(
        client,
        createCreateInput({
          organizationId: '00000000-0000-0000-0000-000000000002',
        })
      )
    ).resolves.toBe('content-2');

    expect(client.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('FROM iam.organizations'),
      ['instance-1', '00000000-0000-0000-0000-000000000002']
    );
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO iam.contents'),
      expect.arrayContaining(['Stadt Musterhausen'])
    );
    expect(client.query.mock.calls[1]?.[1]).toEqual(
      expect.arrayContaining(['00000000-0000-0000-0000-000000000002', null, 'Stadt Musterhausen'])
    );
  });

  it('enforces organization author policy for create author display mode', async () => {
    const client = createClient();
    client.query.mockResolvedValueOnce({
      rows: [{ display_name: 'Stadt Musterhausen', content_author_policy: 'org_only' }],
    });

    await expect(
      resolveCreateAuthorDisplay(
        client,
        createCreateInput({
          organizationId: '00000000-0000-0000-0000-000000000002',
          authorDisplayMode: 'user',
        })
      )
    ).rejects.toThrow(new ContentStateValidationError('content_author_display_mode_not_allowed'));

    client.query.mockResolvedValueOnce({
      rows: [{ display_name: 'Stadt Musterhausen', content_author_policy: 'org_or_personal' }],
    });
    await expect(
      resolveCreateAuthorDisplay(
        client,
        createCreateInput({
          organizationId: '00000000-0000-0000-0000-000000000002',
          authorDisplayMode: 'user',
        })
      )
    ).resolves.toEqual({
      authorDisplayMode: 'user',
      authorDisplayName: 'Autor',
    });
  });

  it('uses the provider author when first binding a confirmed personal transfer', async () => {
    const client = createClient();
    await expect(resolveCreateAuthorDisplay(client, createCreateInput({
      confirmedExternalOwner: {
        type: 'account',
        id: '00000000-0000-0000-0000-000000000002',
      },
      authorDisplayMode: 'user',
      authorDisplayName: 'Provider-Autorin',
      actorDisplayName: 'Ausführende Person',
    }))).resolves.toEqual({
      authorDisplayMode: 'user',
      authorDisplayName: 'Provider-Autorin',
    });
  });

  it('keeps a personal provider author on first binding to an organization that permits it', async () => {
    const client = createClient();
    client.query.mockResolvedValueOnce({
      rows: [{ display_name: 'Zielorganisation', content_author_policy: 'org_or_personal' }],
    });
    await expect(resolveCreateAuthorDisplay(client, createCreateInput({
      organizationId: '00000000-0000-0000-0000-000000000002',
      confirmedExternalOwner: {
        type: 'organization', id: '00000000-0000-0000-0000-000000000002',
      },
      authorDisplayMode: 'user',
      authorDisplayName: 'Provider-Autorin',
      actorDisplayName: 'Ausführende Person',
    }))).resolves.toEqual({
      authorDisplayMode: 'user', authorDisplayName: 'Provider-Autorin',
    });
  });

  it('derives update author display snapshots from the selected mode', async () => {
    const client = createClient();
    client.query.mockResolvedValueOnce({
      rows: [{ display_name: 'Stadt Musterhausen', content_author_policy: 'org_or_personal' }],
    });

    await expect(
      resolveUpdateAuthorDisplay(
        client,
        createContentRow({ organization_id: '00000000-0000-0000-0000-000000000002' }),
        createUpdateInput({ authorDisplayMode: 'organization' })
      )
    ).resolves.toEqual({
      authorDisplayMode: 'organization',
      authorDisplayName: 'Stadt Musterhausen',
    });

    client.query.mockResolvedValueOnce({ rows: [] });
    await expect(
      resolveUpdateAuthorDisplay(
        client,
        createContentRow({ organization_id: null, author_display_mode: 'user' }),
        createUpdateInput({ authorDisplayMode: 'organization' })
      )
    ).rejects.toThrow(new ContentStateValidationError('content_author_organization_not_found'));
  });

  it('preserves user author snapshots when organization moves only revalidate policy', async () => {
    const client = createClient();
    client.query.mockResolvedValueOnce({
      rows: [{ display_name: 'Neue Organisation', content_author_policy: 'org_or_personal' }],
    });

    await expect(
      resolveUpdateAuthorDisplay(
        client,
        createContentRow({
          organization_id: '00000000-0000-0000-0000-000000000001',
          author_display_mode: 'user',
          author_display_name: 'Ursprüngliche Autorin',
        }),
        createUpdateInput({
          organizationId: '00000000-0000-0000-0000-000000000002',
          actorDisplayName: 'Bearbeiter',
        })
      )
    ).resolves.toEqual({
      authorDisplayMode: 'user',
      authorDisplayName: 'Ursprüngliche Autorin',
    });
  });

  it('validates an organization author against the confirmed transfer target', async () => {
    const client = createClient();
    client.query.mockResolvedValueOnce({
      rows: [{ display_name: 'Zielorganisation', content_author_policy: 'org_or_personal' }],
    });

    await expect(
      resolveUpdateAuthorDisplay(
        client,
        createContentRow({ organization_id: null, author_display_mode: 'user' }),
        createUpdateInput({
          confirmedExternalOwner: {
            type: 'organization',
            id: '00000000-0000-0000-0000-000000000002',
          },
          authorDisplayMode: 'organization',
        })
      )
    ).resolves.toEqual({
      authorDisplayMode: 'organization',
      authorDisplayName: 'Zielorganisation',
    });
    expect(client.query).toHaveBeenCalledWith(expect.stringContaining('FROM iam.organizations'), [
      'instance-1',
      '00000000-0000-0000-0000-000000000002',
    ]);
  });

  it('preserves a newer author snapshot when only transfer ownership is replayed', async () => {
    const client = createClient();

    await expect(
      resolveUpdateAuthorDisplay(
        client,
        createContentRow({
          author_display_mode: 'user',
          author_display_name: 'Spätere Autorin',
        }),
        createUpdateInput({
          confirmedExternalOwner: {
            type: 'account',
            id: '00000000-0000-0000-0000-000000000002',
          },
          preserveExistingContentState: true,
          authorDisplayMode: 'user',
          authorDisplayName: 'Transferredaktion',
        })
      )
    ).resolves.toEqual({
      authorDisplayMode: 'user',
      authorDisplayName: 'Spätere Autorin',
    });
  });

  it('uses the current provider author when the new owner invalidates the old mode', async () => {
    const client = createClient();

    await expect(
      resolveUpdateAuthorDisplay(
        client,
        createContentRow({
          author_display_mode: 'organization',
          author_display_name: 'Alte Organisation',
        }),
        createUpdateInput({
          confirmedExternalOwner: {
            type: 'account',
            id: '00000000-0000-0000-0000-000000000002',
          },
          preserveExistingContentState: true,
          authorDisplayMode: 'user',
          authorDisplayName: 'Aktuelle Autorin',
        })
      )
    ).resolves.toEqual({
      authorDisplayMode: 'user',
      authorDisplayName: 'Aktuelle Autorin',
    });
  });

  it('uses the confirmed target organization name for organization author mode', async () => {
    const client = createClient();
    client.query.mockResolvedValueOnce({
      rows: [{ display_name: 'Zielorganisation', content_author_policy: 'org_or_personal' }],
    });

    await expect(
      resolveUpdateAuthorDisplay(
        client,
        createContentRow({
          organization_id: '00000000-0000-0000-0000-000000000001',
          author_display_mode: 'organization',
          author_display_name: 'Quellorganisation',
        }),
        createUpdateInput({
          confirmedExternalOwner: {
            type: 'organization',
            id: '00000000-0000-0000-0000-000000000002',
          },
          preserveExistingContentState: true,
          authorDisplayMode: 'organization',
          authorDisplayName: 'Quellorganisation',
        })
      )
    ).resolves.toEqual({
      authorDisplayMode: 'organization',
      authorDisplayName: 'Zielorganisation',
    });
  });

  it.each([false, true])('uses the confirmed organization name despite provider fallback author (replay: %s)', async (preserveExistingContentState) => {
    const client = createClient();
    client.query.mockResolvedValueOnce({
      rows: [{ display_name: 'Zielorganisation', content_author_policy: 'org_only' }],
    });

    await expect(
      resolveUpdateAuthorDisplay(
        client,
        createContentRow({ author_display_mode: 'user', author_display_name: 'Autorin' }),
        createUpdateInput({
          confirmedExternalOwner: {
            type: 'organization',
            id: '00000000-0000-0000-0000-000000000002',
          },
          authorDisplayMode: 'organization',
          authorDisplayName: 'mainserver',
          preserveExistingContentState,
        })
      )
    ).resolves.toEqual({
      authorDisplayMode: 'organization',
      authorDisplayName: 'Zielorganisation',
    });
  });

  it('updates content rows and revision references with normalized values', async () => {
    const client = createClient();
    client.query.mockResolvedValue({ rows: [] });

    await updateContentRow(client, createUpdateInput(), {
      organizationId: '00000000-0000-0000-0000-000000000002',
      authorDisplayMode: 'organization',
      authorDisplayName: 'Stadt Musterhausen',
      title: 'Neuer Titel',
      payloadJson: '{"body":"Neu"}',
      status: 'published',
      validationState: 'valid',
      publishedAt: '2026-05-03T08:00:00.000Z',
      publishFrom: '2026-05-02T08:00:00.000Z',
      publishUntil: '2026-05-04T08:00:00.000Z',
      ownerUserId: null,
      ownerOrganizationId: '00000000-0000-0000-0000-000000000002',
    });
    await updateContentRevisionRefs(client, 'instance-1', 'content-1', 'history-2');

    expect(client.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('UPDATE iam.contents'),
      expect.arrayContaining([
        'instance-1',
        'content-1',
        '00000000-0000-0000-0000-000000000002',
        'organization',
        'Stadt Musterhausen',
        'Neuer Titel',
        '{"body":"Neu"}',
        'published',
        'valid',
        '2026-05-03T08:00:00.000Z',
        '2026-05-02T08:00:00.000Z',
        '2026-05-04T08:00:00.000Z',
        '00000000-0000-0000-0000-000000000001',
      ])
    );
    expect(client.query.mock.calls[0]?.[0]).toContain('owner_user_id = CASE WHEN $14::boolean');
    expect(client.query.mock.calls[0]?.[1]?.slice(-3)).toEqual([
      false,
      null,
      '00000000-0000-0000-0000-000000000002',
    ]);
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('SET history_ref = $3, current_revision_ref = $3'),
      ['instance-1', 'content-1', 'history-2']
    );
  });

  it('amends an existing transfer history without creating a second revision', async () => {
    const client = createClient();
    client.query.mockResolvedValue({ rows: [] });

    await persistContentUpdateHistory(
      client,
      createUpdateInput({ mutationRef: 'transfer-1' }),
      createContentRow(),
      {
        changedFields: ['ownerUserId', 'ownerOrganizationId'],
        status: 'draft',
        payload: { body: 'Text' },
        historyAction: 'updated',
        historySummary: 'Inhalt aktualisiert',
        mutationFinalized: true,
      }
    );

    expect(client.query).toHaveBeenCalledOnce();
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE iam.content_history'),
      ['instance-1', 'content-1', 'transfer-1', ['ownerUserId', 'ownerOrganizationId']]
    );
  });

  it('labels new confirmed transfer history as an ownership transfer', async () => {
    const client = createClient();
    client.query.mockResolvedValueOnce({ rows: [{ id: 'history-1' }] });
    client.query.mockResolvedValueOnce({ rows: [] });

    await persistContentUpdateHistory(
      client,
      createUpdateInput({
        mutationRef: 'transfer-1',
        confirmedExternalOwner: {
          type: 'organization',
          id: '00000000-0000-0000-0000-000000000002',
        },
      }),
      createContentRow(),
      {
        changedFields: ['ownerOrganizationId'],
        status: 'draft',
        payload: { body: 'Text' },
        historyAction: 'updated',
        historySummary: 'Inhalt aktualisiert',
        mutationFinalized: false,
      }
    );

    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO iam.content_history'),
      expect.arrayContaining(['Inhaber übertragen'])
    );
  });

  it('inserts a newly bound transfer with the confirmed personal owner', async () => {
    const client = createClient();
    client.query.mockResolvedValueOnce({ rows: [{ id: 'content-1' }] });

    await insertContentRow(
      client,
      createCreateInput({
        actorAccountId: '00000000-0000-0000-0000-000000000001',
        confirmedExternalOwner: {
          type: 'account',
          id: '00000000-0000-0000-0000-000000000002',
        },
        authorDisplayMode: 'user',
      })
    );

    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO iam.contents'),
      expect.arrayContaining([
        '00000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-000000000002',
      ])
    );
    expect(client.query.mock.calls[0]?.[1]?.[3]).toBe('00000000-0000-0000-0000-000000000002');
  });

  it('emits created and deleted audit activities with content action metadata', async () => {
    const client = createClient();

    await emitContentCreatedActivity(
      client,
      createCreateInput({ status: 'published' }),
      'content-1'
    );
    await emitContentDeletedActivity(client, createDeleteInput(), createContentRow());

    expect(state.emitActivityLogMock).toHaveBeenNthCalledWith(
      1,
      client,
      expect.objectContaining({
        eventType: 'iam.content.created',
        payload: expect.objectContaining({
          action: 'content.create',
          primitive_action: 'content.create',
          domain_capability: 'content.manage',
          payload_change: 'payload_created',
          status: 'published',
        }),
      })
    );
    expect(state.emitActivityLogMock).toHaveBeenNthCalledWith(
      2,
      client,
      expect.objectContaining({
        eventType: 'iam.content.deleted',
        payload: expect.objectContaining({
          action: 'content.delete',
          primitive_action: 'content.delete',
          domain_capability: 'content.manage',
          title: 'Titel',
        }),
      })
    );
  });

  it('emits confirmed external ownership as transfer audit', async () => {
    const client = createClient();
    await emitContentUpdatedActivity(
      client,
      createUpdateInput({
        confirmedExternalOwner: {
          type: 'organization',
          id: '00000000-0000-0000-0000-000000000002',
        },
      }),
      createContentRow({ owner_user_id: '00000000-0000-0000-0000-000000000001' }),
      {
        eventType: 'iam.content.updated',
        action: 'content.updateMetadata',
        changedFields: ['ownerUserId', 'ownerOrganizationId'],
        nextStatus: 'draft',
        nextTitle: 'Titel',
        nextOwnerUserId: null,
        nextOwnerOrganizationId: '00000000-0000-0000-0000-000000000002',
        nextAuthorDisplayMode: 'organization',
        nextAuthorDisplayName: 'Zielorganisation',
      }
    );

    expect(state.emitActivityLogMock).toHaveBeenCalledWith(
      client,
      expect.objectContaining({
        eventType: 'iam.content.ownership_transferred',
        payload: expect.objectContaining({
          action: 'content.transferOwnership',
          source_principal: {
            type: 'account',
            id: '00000000-0000-0000-0000-000000000001',
          },
          target_principal: {
            type: 'organization',
            id: '00000000-0000-0000-0000-000000000002',
          },
        }),
      })
    );
  });

  it.each([
    { owner_user_id: 'stale-user', owner_organization_id: 'target-org' },
    { owner_user_id: null, owner_organization_id: 'target-org' },
  ])('omits an unverified source from transfer repair audit for %j', async (owner) => {
    const client = createClient();
    await emitContentUpdatedActivity(
      client,
      createUpdateInput({ confirmedExternalOwner: { type: 'organization', id: 'target-org' } }),
      createContentRow(owner),
      {
        eventType: 'iam.content.updated', action: 'content.updateMetadata',
        changedFields: ['ownerUserId', 'ownerOrganizationId'],
        nextStatus: 'draft', nextTitle: 'Titel', nextOwnerUserId: null,
        nextOwnerOrganizationId: 'target-org', nextAuthorDisplayMode: 'organization',
        nextAuthorDisplayName: 'Zielorganisation',
      }
    );
    expect(state.emitActivityLogMock.mock.calls.at(-1)?.[1].payload).not.toHaveProperty('source_principal');
  });

  it('emits update audit semantics for a newly bound external content core', async () => {
    const client = createClient();

    await emitExternalContentUpdatedActivity(
      client,
      createCreateInput({ status: 'published' }),
      'content-1',
      ['title', 'payload', 'status']
    );

    expect(state.emitActivityLogMock).toHaveBeenCalledWith(
      client,
      expect.objectContaining({
        eventType: 'iam.content.updated',
        payload: expect.objectContaining({
          action: 'content.updatePayload',
          primitive_action: 'content.updatePayload',
          changed_fields: ['title', 'payload', 'status'],
          next_status: 'published',
          payload_change: 'payload_updated',
        }),
      })
    );
  });

  it('emits updated audit activities for payload and metadata changes', async () => {
    const client = createClient();
    state.resolveDomainCapabilityMock
      .mockReturnValueOnce(undefined)
      .mockReturnValueOnce('content.manage');

    await emitContentUpdatedActivity(client, createUpdateInput(), createContentRow(), {
      eventType: 'iam.content.updated',
      action: 'content.updateMetadata',
      changedFields: ['title', 'ownerUserId', 'ownerOrganizationId', 'authorDisplayName'],
      nextStatus: 'draft',
      nextTitle: 'Titel',
      nextOwnerUserId: '00000000-0000-0000-0000-000000000002',
      nextOwnerOrganizationId: '00000000-0000-0000-0000-000000000003',
      nextAuthorDisplayName: 'Stadt Musterhausen',
    });
    await emitContentUpdatedActivity(client, createUpdateInput(), createContentRow(), {
      eventType: 'iam.content.status_changed',
      action: 'content.updatePayload',
      changedFields: ['payload'],
      nextStatus: 'draft',
      nextTitle: 'Titel',
      nextOwnerUserId: null,
      nextOwnerOrganizationId: null,
      nextAuthorDisplayName: 'Autor',
    });

    expect(state.emitActivityLogMock).toHaveBeenNthCalledWith(
      1,
      client,
      expect.objectContaining({
        eventType: 'iam.content.updated',
        payload: expect.objectContaining({
          action: 'content.updateMetadata',
          domain_capability: null,
          payload_change: 'payload_unchanged',
          previous_status: 'draft',
          next_status: 'draft',
          field_changes: {
            ownerUserId: {
              previous: null,
              next: '00000000-0000-0000-0000-000000000002',
            },
            ownerOrganizationId: {
              previous: null,
              next: '00000000-0000-0000-0000-000000000003',
            },
            authorDisplayName: {
              previous: 'Autor',
              next: 'Stadt Musterhausen',
            },
          },
        }),
      })
    );
    expect(state.emitActivityLogMock).toHaveBeenNthCalledWith(
      2,
      client,
      expect.objectContaining({
        eventType: 'iam.content.status_changed',
        payload: expect.objectContaining({
          action: 'content.updatePayload',
          domain_capability: 'content.manage',
          payload_change: 'payload_updated',
        }),
      })
    );
  });
});
