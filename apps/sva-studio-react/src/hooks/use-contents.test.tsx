import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useContentDetail, useContents, useCreateContent } from './use-contents';

const contentListQuery = {
  page: 1,
  pageSize: 25,
  sortBy: 'updatedAt',
  sortDirection: 'desc',
  visibleTypes: ['news.article', 'events.event-record', 'poi.point-of-interest'],
} as const;

const listContentsMock = vi.fn();
const createContentMock = vi.fn();
const refreshProjectedContentsMock = vi.fn();
const getContentMock = vi.fn();
const getContentHistoryMock = vi.fn();
const updateContentMock = vi.fn();
const deleteContentMock = vi.fn();
const asIamErrorMock = vi.fn();
const logBrowserOperationStartMock = vi.fn();
const logBrowserOperationSuccessMock = vi.fn();
const logBrowserOperationFailureMock = vi.fn();
const authMockValue = {
  user: {
    id: 'editor-1',
    name: 'Editor',
    roles: ['editor'],
  },
  isAuthenticated: true,
  isLoading: false,
  error: null,
  refetch: vi.fn(),
  logout: vi.fn(),
  refreshSession: vi.fn(),
  updateProfile: vi.fn(),
};

vi.mock('../lib/iam-api', () => ({
  IamHttpError: class IamHttpError extends Error {
    status: number;
    code: string;

    constructor(input: { status: number; code: string; message: string }) {
      super(input.message);
      this.status = input.status;
      this.code = input.code;
    }
  },
  listContents: (...args: unknown[]) => listContentsMock(...args),
  createContent: (...args: unknown[]) => createContentMock(...args),
  refreshProjectedContents: (...args: unknown[]) => refreshProjectedContentsMock(...args),
  getContent: (...args: unknown[]) => getContentMock(...args),
  getContentHistory: (...args: unknown[]) => getContentHistoryMock(...args),
  updateContent: (...args: unknown[]) => updateContentMock(...args),
  deleteContent: (...args: unknown[]) => deleteContentMock(...args),
  asIamError: (...args: unknown[]) => asIamErrorMock(...args),
}));

vi.mock('../lib/browser-operation-logging', () => ({
  createOperationLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }),
  logBrowserOperationStart: (...args: unknown[]) => logBrowserOperationStartMock(...args),
  logBrowserOperationSuccess: (...args: unknown[]) => logBrowserOperationSuccessMock(...args),
  logBrowserOperationFailure: (...args: unknown[]) => logBrowserOperationFailureMock(...args),
}));

vi.mock('./use-organization-context', () => ({
  useOrganizationContext: () => ({ context: { activeOrganizationId: 'org-1' } }),
}));

vi.mock('../providers/auth-provider', () => ({
  useAuth: () => authMockValue,
}));

describe('useContents', () => {
  beforeEach(() => {
    listContentsMock.mockReset();
    createContentMock.mockReset();
    refreshProjectedContentsMock.mockReset();
    getContentMock.mockReset();
    getContentHistoryMock.mockReset();
    updateContentMock.mockReset();
    deleteContentMock.mockReset();
    asIamErrorMock.mockReset();
    logBrowserOperationStartMock.mockReset();
    logBrowserOperationSuccessMock.mockReset();
    logBrowserOperationFailureMock.mockReset();
    authMockValue.refreshSession.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('attempts silent recovery once for a persisted credential failure and keeps the support result', async () => {
    asIamErrorMock.mockImplementation((error) => error);
    const failure = {
      status: 503,
      code: 'mainserver_credentials_missing',
      requestId: 'original-request',
    };
    listContentsMock.mockRejectedValue(failure);
    refreshProjectedContentsMock.mockResolvedValue({
      data: {
        status: 'failed',
        syncStates: [],
        credentialRecovery: [
          {
            instanceId: 'tenant',
            contentType: 'news.article',
            source: 'user',
            outcome: 'not_possible',
            reasonCode: 'personal_credentials_missing',
            occurredAt: '2026-10-20T10:00:00Z',
            requestId: 'recovery-request',
          },
        ],
      },
    });
    const { result } = renderHook(() => useContents(contentListQuery));
    await waitFor(() =>
      expect(result.current.credentialRecovery?.[0]?.reasonCode).toBe(
        'personal_credentials_missing'
      )
    );
    expect(refreshProjectedContentsMock).toHaveBeenCalledExactlyOnceWith({
      visibleTypes: contentListQuery.visibleTypes,
      recoverCredentials: true,
      originalRequestId: 'original-request',
    });
    await act(async () => {
      await result.current.refetch();
    });
    expect(refreshProjectedContentsMock).toHaveBeenCalledTimes(1);
    expect(result.current.refreshProjectionPending).toBe(false);
  });

  it('discards a late recovery response when the authenticated scope is disabled', async () => {
    asIamErrorMock.mockImplementation((error) => error);
    listContentsMock.mockRejectedValue({ status: 503, code: 'mainserver_credentials_missing' });
    let resolveRecovery!: (value: unknown) => void;
    refreshProjectedContentsMock.mockReturnValue(
      new Promise((resolve) => {
        resolveRecovery = resolve;
      })
    );
    const { result, rerender } = renderHook(
      ({ enabled }) => useContents(contentListQuery, { enabled }),
      { initialProps: { enabled: true } }
    );
    await waitFor(() => expect(refreshProjectedContentsMock).toHaveBeenCalledTimes(1));
    rerender({ enabled: false });
    await act(async () => {
      resolveRecovery({
        data: { status: 'failed', credentialRecovery: [{ reasonCode: 'stale_response' }] },
      });
    });
    expect(result.current.credentialRecovery).toEqual([]);
    expect(result.current.refreshProjectionPending).toBe(false);
  });

  it('loads content list items', async () => {
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    listContentsMock.mockResolvedValue({
      data: [
        {
          id: 'content-1',
          contentType: 'generic',
          title: 'Startseite',
          createdAt: '2026-03-21T10:00:00.000Z',
          updatedAt: '2026-03-21T11:00:00.000Z',
          author: 'Editor',
          payload: { blocks: [] },
          status: 'draft',
        },
      ],
      pagination: { page: 1, pageSize: 1, total: 1 },
      metadata: {
        mainserverSyncStates: [
          {
            contentType: 'news.article',
            lastSucceededAt: '2026-06-24T08:00:00.000Z',
            isStale: false,
            isSyncRunning: false,
            hasSnapshot: true,
          },
        ],
        hasStaleMainserverContent: false,
        hasBlockingSyncGap: false,
        hasRunningMainserverSync: false,
      },
    });

    const { result } = renderHook(() => useContents(contentListQuery));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.contents).toHaveLength(1);
      expect(result.current.metadata?.mainserverSyncStates).toHaveLength(1);
    });
  });

  it('keeps the latest content response when an older filter request resolves later', async () => {
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    let resolveFirst: ((value: unknown) => void) | undefined;
    let resolveSecond: ((value: unknown) => void) | undefined;
    listContentsMock
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          })
      );
    const firstQuery: Parameters<typeof useContents>[0] = {
      ...contentListQuery,
      type: 'faq.faq',
      languageCode: 'd',
    };
    const secondQuery: Parameters<typeof useContents>[0] = {
      ...contentListQuery,
      type: 'faq.faq',
      languageCode: 'de',
    };
    const { result, rerender } = renderHook(
      ({ query }: { query: Parameters<typeof useContents>[0] }) => useContents(query),
      { initialProps: { query: firstQuery } }
    );

    await waitFor(() => expect(listContentsMock).toHaveBeenCalledTimes(1));
    rerender({ query: secondQuery });
    await waitFor(() => expect(listContentsMock).toHaveBeenCalledTimes(2));

    await act(async () => {
      resolveSecond?.({
        data: [{ id: 'current-faq', title: 'Aktuell' }],
        pagination: { page: 1, pageSize: 25, total: 1 },
      });
    });
    await waitFor(() => expect(result.current.contents[0]?.id).toBe('current-faq'));

    await act(async () => {
      resolveFirst?.({
        data: [{ id: 'stale-faq', title: 'Veraltet' }],
        pagination: { page: 1, pageSize: 25, total: 1 },
      });
    });

    expect(result.current.contents[0]?.id).toBe('current-faq');
  });

  it('revalidates in the background with backoff and stops polling when unmounted', async () => {
    vi.useFakeTimers();
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    const payload = {
      data: [],
      pagination: { page: 1, pageSize: 25, total: 0 },
      metadata: {
        mainserverSyncStates: [
          {
            contentType: 'news.article',
            isStale: false,
            isSyncRunning: true,
            hasSnapshot: true,
            snapshotState: 'complete_refreshing',
          },
        ],
        hasStaleMainserverContent: false,
        hasBlockingSyncGap: false,
        hasRunningMainserverSync: true,
      },
    };
    listContentsMock.mockResolvedValue(payload);

    const { result, unmount } = renderHook(() => useContents(contentListQuery));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(listContentsMock).toHaveBeenCalledTimes(1);

    let finishPoll!: (value: typeof payload) => void;
    listContentsMock.mockReturnValueOnce(
      new Promise<typeof payload>((resolve) => {
        finishPoll = resolve;
      })
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(listContentsMock).toHaveBeenCalledTimes(2);
    expect(result.current.isLoading).toBe(false);
    await act(async () => finishPoll(payload));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(listContentsMock).toHaveBeenCalledTimes(2);

    listContentsMock.mockReturnValueOnce(
      new Promise<typeof payload>((resolve) => {
        finishPoll = resolve;
      })
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(listContentsMock).toHaveBeenCalledTimes(3);

    unmount();
    await act(async () => {
      finishPoll(payload);
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(listContentsMock).toHaveBeenCalledTimes(3);
  });

  it('refreshes the projected mainserver snapshot and refetches the current list', async () => {
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    listContentsMock
      .mockResolvedValueOnce({
        data: [],
        pagination: { page: 1, pageSize: 25, total: 0 },
        metadata: {
          mainserverSyncStates: [
            {
              contentType: 'news.article',
              lastSucceededAt: '2026-06-24T08:00:00.000Z',
              isStale: true,
              isSyncRunning: false,
              hasSnapshot: true,
            },
          ],
          hasStaleMainserverContent: true,
          hasBlockingSyncGap: false,
          hasRunningMainserverSync: false,
        },
      })
      .mockResolvedValueOnce({
        data: [
          {
            id: 'content-1',
            contentType: 'news.article',
            title: 'Neu',
            createdAt: '2026-03-21T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'Editor',
            payload: { blocks: [] },
            status: 'draft',
          },
        ],
        pagination: { page: 1, pageSize: 25, total: 1 },
        metadata: {
          mainserverSyncStates: [
            {
              contentType: 'news.article',
              lastSucceededAt: '2026-06-24T08:05:00.000Z',
              isStale: false,
              isSyncRunning: false,
              hasSnapshot: true,
            },
          ],
          hasStaleMainserverContent: false,
          hasBlockingSyncGap: false,
          hasRunningMainserverSync: false,
        },
      });
    refreshProjectedContentsMock.mockResolvedValue({
      data: {
        status: 'completed',
        syncStates: [],
      },
    });

    const { result } = renderHook(() => useContents(contentListQuery));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.metadata?.hasStaleMainserverContent).toBe(true);
    });

    await act(async () => {
      await result.current.refreshProjection({ force: true });
    });

    expect(refreshProjectedContentsMock).toHaveBeenCalledWith({
      visibleTypes: ['news.article'],
      force: true,
    });
    await waitFor(() => {
      expect(result.current.contents).toHaveLength(1);
      expect(result.current.metadata?.hasStaleMainserverContent).toBe(false);
    });
  });

  it('does not start the content list request while disabled', async () => {
    asIamErrorMock.mockImplementation((cause: unknown) => cause);

    const { result } = renderHook(() => useContents(contentListQuery, { enabled: false }));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.contents).toEqual([]);
    });

    expect(listContentsMock).not.toHaveBeenCalled();
  });

  it.each([
    { status: 401, code: 'unauthorized', message: 'Unauthorized' },
    { status: 403, code: 'forbidden', message: 'Forbidden' },
  ])(
    'refreshes the session only when the initial content list fetch fails with 401 (status $status, code $code)',
    async (protectedError) => {
      asIamErrorMock.mockReturnValue(protectedError);
      listContentsMock.mockRejectedValueOnce(new Error('protected-list'));

      const { result } = renderHook(() => useContents(contentListQuery));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
        expect(result.current.error).toBe(protectedError);
        expect(result.current.contents).toEqual([]);
      });

      expect(authMockValue.refreshSession).toHaveBeenCalledTimes(
        protectedError.status === 401 ? 1 : 0
      );
    }
  );

  it('signals a pending refetch and keeps the last successful items when it times out', async () => {
    const timeoutError = { status: 0, code: 'timeout', message: 'request_timeout' };
    let rejectRefetch!: (error: Error) => void;
    const pendingRefetch = new Promise<never>((_, reject) => {
      rejectRefetch = reject;
    });
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    listContentsMock
      .mockResolvedValueOnce({
        data: [
          {
            id: 'content-1',
            contentType: 'generic',
            title: 'Startseite',
            createdAt: '2026-03-21T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'Editor',
            payload: { blocks: [] },
            status: 'draft',
          },
        ],
        pagination: { page: 1, pageSize: 1, total: 1 },
      })
      .mockReturnValueOnce(pendingRefetch);

    const { result } = renderHook(() => useContents(contentListQuery));
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isRefreshing).toBe(false);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.contents).toHaveLength(1);
    });

    asIamErrorMock.mockReturnValue(timeoutError);
    let refetch: Promise<void>;
    act(() => {
      refetch = result.current.refetch();
    });
    await waitFor(() => {
      expect(result.current.isRefreshing).toBe(true);
      expect(result.current.isLoading).toBe(false);
      expect(result.current.contents[0]?.id).toBe('content-1');
    });

    await act(async () => {
      rejectRefetch(new Error('timed-out-refetch'));
      await refetch;
    });

    await waitFor(() => {
      expect(result.current.isRefreshing).toBe(false);
      expect(result.current.error).toBe(timeoutError);
      expect(result.current.contents).toHaveLength(1);
      expect(result.current.contents[0]?.id).toBe('content-1');
    });
  });

  it.each([
    { status: 401, code: 'unauthorized', message: 'Unauthorized' },
    { status: 403, code: 'forbidden', message: 'Forbidden' },
  ])(
    'refreshes the session only when a content list refetch fails with 401 (status $status, code $code)',
    async (protectedError) => {
      asIamErrorMock.mockImplementation((cause: unknown) => cause);
      listContentsMock
        .mockResolvedValueOnce({
          data: [
            {
              id: 'content-1',
              contentType: 'generic',
              title: 'Startseite',
              createdAt: '2026-03-21T10:00:00.000Z',
              updatedAt: '2026-03-21T11:00:00.000Z',
              author: 'Editor',
              payload: { blocks: [] },
              status: 'draft',
            },
          ],
          pagination: { page: 1, pageSize: 1, total: 1 },
        })
        .mockRejectedValueOnce(new Error('protected-refetch'));

      const { result } = renderHook(() => useContents(contentListQuery));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
        expect(result.current.contents).toHaveLength(1);
      });

      asIamErrorMock.mockReturnValue(protectedError);

      await act(async () => {
        await result.current.refetch();
      });

      await waitFor(() => {
        expect(result.current.error).toBe(protectedError);
        expect(result.current.contents).toEqual([]);
      });

      expect(authMockValue.refreshSession).toHaveBeenCalledTimes(
        protectedError.status === 401 ? 1 : 0
      );
    }
  );

  it('runs bulk archive and delete actions with safe audit metadata', async () => {
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    listContentsMock.mockResolvedValue({
      data: [
        {
          id: 'content-1',
          contentType: 'generic',
          title: 'Startseite',
          createdAt: '2026-03-21T10:00:00.000Z',
          updatedAt: '2026-03-21T11:00:00.000Z',
          author: 'Editor',
          payload: { blocks: [] },
          status: 'draft',
        },
        {
          id: 'content-2',
          contentType: 'generic',
          title: 'Archiv',
          createdAt: '2026-03-21T10:00:00.000Z',
          updatedAt: '2026-03-21T11:00:00.000Z',
          author: 'Editor',
          payload: { blocks: [] },
          status: 'archived',
        },
      ],
      pagination: { page: 1, pageSize: 2, total: 2 },
    });
    updateContentMock.mockResolvedValue({ data: { id: 'content-1' } });
    deleteContentMock.mockResolvedValue({ data: { id: 'content-1' } });

    const { result } = renderHook(() => useContents(contentListQuery));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      expect(
        await result.current.archiveContents({
          actionId: 'content.archive',
          contentIds: ['content-1', 'content-2'],
          matchingCount: 2,
          page: 1,
          pageSize: 2,
          selectionMode: 'currentPage',
          sort: { field: 'updatedAt', direction: 'desc' },
          statusFilter: 'all',
        })
      ).toEqual({
        acceptedCount: 1,
        failedContentIds: [],
        failedCount: 0,
        refreshFailed: false,
        skippedCount: 1,
      });
    });

    expect(updateContentMock).toHaveBeenCalledWith('content-1', { status: 'archived' });
    expect(updateContentMock).toHaveBeenCalledTimes(1);
    expect(logBrowserOperationSuccessMock).toHaveBeenCalledWith(
      expect.anything(),
      'content_bulk_action_succeeded',
      expect.objectContaining({
        action_id: 'content.archive',
        selection_mode: 'currentPage',
        matching_count: 2,
        accepted_count: 1,
        skipped_count: 1,
      }),
      'info'
    );

    await act(async () => {
      expect(
        await result.current.deleteContents({
          actionId: 'content.delete',
          contentIds: ['content-1'],
          matchingCount: 1,
          page: 1,
          pageSize: 2,
          selectionMode: 'explicitIds',
          sort: { field: 'updatedAt', direction: 'desc' },
          statusFilter: 'draft',
        })
      ).toEqual({
        acceptedCount: 1,
        failedContentIds: [],
        failedCount: 0,
        refreshFailed: false,
        skippedCount: 0,
      });
    });

    expect(deleteContentMock).toHaveBeenCalledWith('content-1');

    deleteContentMock.mockImplementationOnce(async () => {
      throw new Error('delete failed');
    });
    await act(async () => {
      expect(
        await result.current.deleteContents({
          actionId: 'content.delete',
          contentIds: ['content-2'],
          matchingCount: 1,
          page: 1,
          pageSize: 2,
          selectionMode: 'explicitIds',
        })
      ).toEqual({
        acceptedCount: 0,
        failedContentIds: ['content-2'],
        failedCount: 1,
        refreshFailed: false,
        skippedCount: 0,
      });
    });

    deleteContentMock.mockResolvedValueOnce({ data: { id: 'content-1' } });
    listContentsMock.mockRejectedValueOnce({
      status: 503,
      code: 'database_unavailable',
      message: 'refresh failed',
    });
    await act(async () => {
      expect(
        await result.current.deleteContents({
          actionId: 'content.delete',
          contentIds: ['content-1'],
          matchingCount: 1,
          page: 1,
          pageSize: 2,
          selectionMode: 'explicitIds',
        })
      ).toEqual({
        acceptedCount: 1,
        failedContentIds: [],
        failedCount: 0,
        refreshFailed: true,
        skippedCount: 0,
      });
    });
  });

  it('creates content and stores create errors', async () => {
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    createContentMock.mockResolvedValueOnce({ data: { id: 'content-2' } });

    const { result } = renderHook(() => useCreateContent());

    await act(async () => {
      const created = await result.current.createContent({
        contentType: 'generic',
        title: 'Landing Page',
        payload: { hero: 'Hello' },
        status: 'draft',
      });
      expect(created).toEqual({ id: 'content-2' });
    });

    const conflictError = { status: 409, code: 'conflict', message: 'Conflict' };
    asIamErrorMock.mockReturnValue(conflictError);
    createContentMock.mockRejectedValueOnce(new Error('conflict'));

    await act(async () => {
      const created = await result.current.createContent({
        contentType: 'generic',
        title: 'Landing Page',
        payload: { hero: 'Hello' },
        status: 'draft',
      });
      expect(created).toBeNull();
    });

    expect(result.current.mutationError).toBe(conflictError);
    act(() => {
      result.current.clearMutationError();
    });
    expect(result.current.mutationError).toBeNull();
  });

  it.each([
    { status: 401, code: 'unauthorized', message: 'Unauthorized' },
    { status: 403, code: 'forbidden', message: 'Forbidden' },
  ])(
    'refreshes the session only on 401 create errors (status $status, code $code)',
    async (protectedError) => {
      asIamErrorMock.mockReturnValue(protectedError);
      createContentMock.mockRejectedValueOnce(new Error('protected-create'));

      const { result: createResult } = renderHook(() => useCreateContent());

      await act(async () => {
        const created = await createResult.current.createContent({
          contentType: 'generic',
          title: 'Landing Page',
          payload: { hero: 'Hello' },
          status: 'draft',
        });
        expect(created).toBeNull();
      });

      expect(authMockValue.refreshSession).toHaveBeenCalledTimes(
        protectedError.status === 401 ? 1 : 0
      );
    }
  );

  it('keeps content detail idle when no content id is provided', async () => {
    const { result } = renderHook(() => useContentDetail(null));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.content).toBeNull();
      expect(result.current.history).toEqual([]);
    });
  });

  it('loads content detail with history and updates content', async () => {
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    getContentMock.mockResolvedValue({
      data: {
        id: 'content-1',
        contentType: 'generic',
        title: 'Startseite',
        createdAt: '2026-03-21T10:00:00.000Z',
        updatedAt: '2026-03-21T11:00:00.000Z',
        author: 'Editor',
        payload: { blocks: [] },
        status: 'draft',
        history: [],
      },
    });
    getContentHistoryMock.mockResolvedValue({
      data: [
        {
          id: 'history-1',
          contentId: 'content-1',
          action: 'created',
          actor: 'Editor',
          changedFields: ['title'],
          createdAt: '2026-03-21T10:00:00.000Z',
        },
      ],
      pagination: { page: 1, pageSize: 1, total: 1 },
    });
    updateContentMock.mockResolvedValue({ data: { id: 'content-1' } });

    const { result } = renderHook(() => useContentDetail('content-1'));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.content?.title).toBe('Startseite');
      expect(result.current.history).toHaveLength(1);
    });

    await act(async () => {
      const updated = await result.current.updateContent({
        title: 'Neue Startseite',
      });
      expect(updated).toBe(true);
    });

    expect(updateContentMock).toHaveBeenCalledWith('content-1', {
      title: 'Neue Startseite',
    });
  });

  it.each([
    { status: 401, code: 'unauthorized', message: 'Unauthorized' },
    { status: 403, code: 'forbidden', message: 'Forbidden' },
  ])(
    'stores detail errors and refreshes the session only on 401 detail-load failures (status $status, code $code)',
    async (protectedError) => {
      asIamErrorMock.mockReturnValue(protectedError);
      getContentMock.mockRejectedValueOnce(new Error('protected-detail'));
      getContentHistoryMock.mockResolvedValue({
        data: [],
        pagination: { page: 1, pageSize: 0, total: 0 },
      });

      const { result } = renderHook(() => useContentDetail('content-1'));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
        expect(result.current.error).toBe(protectedError);
      });

      expect(authMockValue.refreshSession).toHaveBeenCalledTimes(
        protectedError.status === 401 ? 1 : 0
      );
    }
  );

  it.each([
    { status: 401, code: 'unauthorized', message: 'Unauthorized' },
    { status: 403, code: 'forbidden', message: 'Forbidden' },
  ])(
    'stores update errors and refreshes the session only on 401 update failures (status $status, code $code)',
    async (protectedError) => {
      asIamErrorMock.mockImplementation((cause: unknown) => cause);
      getContentMock.mockResolvedValue({
        data: {
          id: 'content-1',
          contentType: 'generic',
          title: 'Startseite',
          createdAt: '2026-03-21T10:00:00.000Z',
          updatedAt: '2026-03-21T11:00:00.000Z',
          author: 'Editor',
          payload: { blocks: [] },
          status: 'draft',
          history: [],
        },
      });
      getContentHistoryMock.mockResolvedValue({
        data: [],
        pagination: { page: 1, pageSize: 0, total: 0 },
      });

      const { result } = renderHook(() => useContentDetail('content-1'));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
        expect(result.current.content?.title).toBe('Startseite');
      });

      asIamErrorMock.mockReturnValue(protectedError);
      updateContentMock.mockRejectedValueOnce(new Error('protected-update'));

      await act(async () => {
        const updated = await result.current.updateContent({ title: 'Neu' });
        expect(updated).toBe(false);
      });

      expect(authMockValue.refreshSession).toHaveBeenCalledTimes(
        protectedError.status === 401 ? 1 : 0
      );
      expect(result.current.mutationError).toBe(protectedError);
    }
  );

  it('clears stored mutation errors for create mutations', async () => {
    const createConflict = { status: 409, code: 'conflict', message: 'Conflict' };
    asIamErrorMock.mockReturnValue(createConflict);
    createContentMock.mockRejectedValueOnce(new Error('conflict'));

    const { result: createResult } = renderHook(() => useCreateContent());

    await act(async () => {
      expect(
        await createResult.current.createContent({
          contentType: 'generic',
          title: 'Landing Page',
          payload: { hero: 'Hello' },
          status: 'draft',
        })
      ).toBeNull();
    });

    expect(createResult.current.mutationError).toBe(createConflict);

    act(() => {
      createResult.current.clearMutationError();
    });

    expect(createResult.current.mutationError).toBeNull();
  });

  it('returns false for detail mutations without an id and clears stored mutation errors', async () => {
    const { result: detailResult } = renderHook(() => useContentDetail(null));

    await waitFor(() => {
      expect(detailResult.current.isLoading).toBe(false);
    });

    await act(async () => {
      expect(await detailResult.current.updateContent({ title: 'Neu' })).toBe(false);
    });

    act(() => {
      detailResult.current.clearMutationError();
    });

    expect(detailResult.current.mutationError).toBeNull();
  });

  it('stores non-403 detail and update errors without invalidating permissions', async () => {
    const genericError = { status: 500, code: 'database_unavailable', message: 'db down' };
    asIamErrorMock.mockReturnValue(genericError);
    getContentMock.mockRejectedValueOnce(new Error('db down'));
    getContentHistoryMock.mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 0, total: 0 },
    });

    const { result } = renderHook(() => useContentDetail('content-1'));

    await waitFor(() => {
      expect(result.current.error).toBe(genericError);
    });

    expect(authMockValue.refreshSession).not.toHaveBeenCalled();

    getContentMock.mockResolvedValue({
      data: {
        id: 'content-1',
        contentType: 'generic',
        title: 'Startseite',
        createdAt: '2026-03-21T10:00:00.000Z',
        updatedAt: '2026-03-21T11:00:00.000Z',
        author: 'Editor',
        payload: { blocks: [] },
        status: 'draft',
        history: [],
      },
    });
    getContentHistoryMock.mockResolvedValue({
      data: [],
      pagination: { page: 1, pageSize: 0, total: 0 },
    });

    await act(async () => {
      await result.current.refetch();
    });

    updateContentMock.mockRejectedValueOnce(new Error('db down'));

    await act(async () => {
      expect(await result.current.updateContent({ title: 'Neu' })).toBe(false);
    });

    expect(result.current.mutationError).toBe(genericError);
    expect(authMockValue.refreshSession).not.toHaveBeenCalled();
  });
});
