import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { useSyncExternalStore, type PropsWithChildren } from 'react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  readSessionAccessSnapshot,
  readVerifiedSessionAccessSnapshot,
  resetSessionAccessSnapshot,
  subscribeSessionAccessSnapshot,
} from '@sva/plugin-sdk';
import { useStudioTableQuery } from '@sva/studio-ui-react';

import { EffectiveAccessProvider, useEffectiveAccess } from './effective-access-provider';
import {
  revalidateEffectiveAccessAfterSessionCheck,
  requestEffectiveAccessInvalidation,
  requestEffectiveAccessRevalidation,
} from './effective-access-invalidation';

const fetchWithRequestTimeoutMock = vi.fn();
const refetchOrganizationContextMock = vi.fn<() => Promise<void>>();
const iamMocks = vi.hoisted(() => ({
  readIamErrorResponse: vi.fn(),
}));
type AuthMockUser = {
  id: string;
  instanceId?: string;
  assignedModules: string[];
  roles: string[];
  moduleAccessPending?: boolean;
};

const authMockValue: {
  hasResolvedSession: boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
  isRecoveringSession: boolean;
  user: AuthMockUser | null;
} = {
  hasResolvedSession: true,
  isAuthenticated: true,
  isLoading: false,
  isRecoveringSession: false,
  user: {
    id: 'user-1',
    instanceId: 'instance-1' as string | undefined,
    assignedModules: ['news'],
    roles: ['custom_role'],
  },
};
const organizationContextMockValue = {
  context: { activeOrganizationId: 'org-1' as string | null },
  error: null as null | { code: string },
  isLoading: false,
  refetch: refetchOrganizationContextMock,
};

vi.mock('../lib/iam-api', () => ({
  EFFECTIVE_ACCESS_INVALIDATION_REQUIRED_EVENT: 'sva:effective-access-invalidation-required',
  IamHttpError: class IamHttpError extends Error {
    status: number;
    code: string;
    constructor(input: { status: number; code: string; message: string }) {
      super(input.message);
      this.status = input.status;
      this.code = input.code;
    }
  },
  asIamError: (cause: unknown) =>
    cause && typeof cause === 'object' && 'code' in cause
      ? cause
      : { status: 503, code: 'database_unavailable', message: 'database_unavailable' },
  fetchWithRequestTimeout: (...args: unknown[]) => fetchWithRequestTimeoutMock(...args),
  readIamErrorResponse: (...args: unknown[]) => iamMocks.readIamErrorResponse(...args),
}));

vi.mock('../lib/browser-operation-logging', () => ({
  createOperationLogger: () => ({}),
  logBrowserOperationFailure: vi.fn(),
}));

vi.mock('../hooks/use-organization-context', () => ({
  useOrganizationContext: () => organizationContextMockValue,
}));

vi.mock('./auth-provider', () => ({
  useAuth: () => authMockValue,
}));

const response = (
  permissions: readonly {
    action: string;
    accessScope?: 'all' | 'own' | 'organization';
  }[],
  instanceId = 'instance-1',
  snapshotVersion?: string
) => ({
  ok: true,
  json: async () => ({ instanceId, permissions, snapshotVersion }),
});

const verifiedResponse = (resourceId = 'record-1', userRevision = 2) => ({
  ok: true,
  json: async () => ({
    instanceId: 'instance-1',
    organizationId: 'org-1',
    subject: { actorUserId: 'user-1', effectiveUserId: 'user-1', isImpersonating: false },
    permissionRevision: { instanceRevision: 1, userRevision },
    permissions: [{ action: 'news.read', resourceType: 'news', resourceId }],
  }),
});

describe('EffectiveAccessProvider', () => {
  const wrapper = ({ children }: PropsWithChildren) => (
    <EffectiveAccessProvider>{children}</EffectiveAccessProvider>
  );

  beforeEach(() => {
    vi.clearAllMocks();
    fetchWithRequestTimeoutMock.mockReset();
    resetSessionAccessSnapshot();
    authMockValue.hasResolvedSession = true;
    authMockValue.isAuthenticated = true;
    authMockValue.isLoading = false;
    authMockValue.isRecoveringSession = false;
    authMockValue.user = {
      id: 'user-1',
      instanceId: 'instance-1',
      assignedModules: ['news'],
      roles: ['custom_role'],
    };
    organizationContextMockValue.context.activeOrganizationId = 'org-1';
    organizationContextMockValue.error = null;
    organizationContextMockValue.isLoading = false;
    refetchOrganizationContextMock.mockResolvedValue(undefined);
    fetchWithRequestTimeoutMock.mockResolvedValue(response([{ action: 'news.read' }]));
    iamMocks.readIamErrorResponse.mockResolvedValue({
      status: 403,
      code: 'forbidden',
      message: 'forbidden',
    });
  });

  afterEach(() => {
    cleanup();
    resetSessionAccessSnapshot();
  });

  it('loads one tenant snapshot and applies permission and module gates', async () => {
    fetchWithRequestTimeoutMock.mockResolvedValueOnce(
      response([{ action: 'news.read' }], 'instance-1', 'ir1-ur2')
    );
    const { result } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));

    expect(result.current.permissionActions).toEqual(['news.read']);
    expect(result.current.snapshot).toMatchObject({ snapshotVersion: 'ir1-ur2' });
    expect(
      result.current.decide({
        kind: 'tenant',
        actions: { mode: 'allOf', values: ['news.read'] },
        moduleId: 'news',
      })
    ).toEqual({ status: 'allowed', reason: 'allowed_by_permission' });
    expect(
      result.current.decide({
        kind: 'tenant',
        actions: { mode: 'allOf', values: ['news.read'] },
        moduleId: 'events',
      })
    ).toEqual({ status: 'denied', reason: 'module_assignment_missing' });
  });

  it('clears the old scope immediately and ignores a late response from it', async () => {
    let resolveFirst: ((value: ReturnType<typeof response>) => void) | undefined;
    const firstRequest = new Promise<ReturnType<typeof response>>((resolve) => {
      resolveFirst = resolve;
    });
    fetchWithRequestTimeoutMock
      .mockReturnValueOnce(firstRequest)
      .mockResolvedValueOnce(response([{ action: 'events.read' }]));

    const { result, rerender } = renderHook(() => useEffectiveAccess(), { wrapper });
    await waitFor(() => expect(result.current.snapshot.status).toBe('loading'));

    organizationContextMockValue.context.activeOrganizationId = 'org-2';
    rerender();
    await waitFor(() => expect(result.current.permissionActions).toEqual(['events.read']));

    await act(async () => {
      resolveFirst?.(response([{ action: 'news.read' }]));
      await firstRequest;
    });

    expect(result.current.permissionActions).toEqual(['events.read']);
    expect(result.current.snapshot.scope).toMatchObject({
      kind: 'tenant',
      organizationId: 'org-2',
    });
  });

  it.each([
    { recovering: false, pendingModules: false },
    { recovering: true, pendingModules: false },
    { recovering: false, pendingModules: true },
  ])('keeps rows during checks ($recovering, $pendingModules)', async ({ recovering, pendingModules }) => {
    authMockValue.user!.moduleAccessPending = pendingModules;
    let finishSession!: (value: boolean) => void;
    const session = new Promise<boolean>((resolve) => {
      finishSession = resolve;
    });
    onTestFinished(async () => act(async () => finishSession(false)));
    let finishPermissions!: (value: ReturnType<typeof verifiedResponse>) => void;
    const permissions = new Promise<ReturnType<typeof verifiedResponse>>((resolve) => {
      finishPermissions = resolve;
    });
    let finishRows!: (value: string) => void;
    const rows = new Promise<string>((resolve) => {
      finishRows = resolve;
    });
    const read = vi.fn().mockResolvedValueOnce('existing rows').mockReturnValueOnce(rows);
    const readOther = vi.fn().mockResolvedValue('other rows');
    fetchWithRequestTimeoutMock
      .mockResolvedValueOnce(verifiedResponse())
      .mockReturnValueOnce(permissions);

    function Table({ other = false }: { other?: boolean }) {
      const { data } = useStudioTableQuery(['table', other], other ? readOther : read);
      return data ? (
        <table aria-label={other ? 'Other' : 'Users'}>
          <tbody>
            <tr>
              <td>{data}</td>
            </tr>
          </tbody>
        </table>
      ) : null;
    }
    const view = render(
      <>
        <Table key="users" />
        <Table key="other" other />
      </>,
      { wrapper }
    );
    await screen.findByText('existing rows');
    await screen.findByText('other rows');
    view.rerender(
      <>
        <Table key="users" />
      </>
    );
    const table = screen.getByRole('table', { name: 'Users' });

    act(() => revalidateEffectiveAccessAfterSessionCheck(() => session));
    authMockValue.isRecoveringSession = recovering;
    view.rerender(<Table key="users" />);
    expect(fetchWithRequestTimeoutMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('table', { name: 'Users' })).toBe(table);
    expect(read).toHaveBeenCalledTimes(1);
    expect(readVerifiedSessionAccessSnapshot()).toBeUndefined();
    view.rerender(
      <>
        <Table key="users" />
        <Table key="other" other />
      </>
    );
    expect(readOther).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('table', { name: 'Other' })).toBeNull();

    await act(async () => {
      authMockValue.isRecoveringSession = false;
      view.rerender(
        <>
          <Table key="users" />
          <Table key="other" other />
        </>
      );
      finishSession(true);
    });
    expect(fetchWithRequestTimeoutMock).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('table', { name: 'Users' })).toBe(table);
    expect(readVerifiedSessionAccessSnapshot()).toBeUndefined();
    expect(screen.queryByRole('table', { name: 'Other' })).toBeNull();

    await act(async () => finishPermissions(verifiedResponse()));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('table', { name: 'Users' })).toBe(table);
    expect(table.textContent).toBe('existing rows');
    expect(readSessionAccessSnapshot().isResolved).toBe(true);
    await act(async () => finishRows('updated rows'));
    expect(await screen.findByText('updated rows')).toBeTruthy();
  });

  it('keeps category rows visible when the same grants arrive with reordered fields', async () => {
    const body = await verifiedResponse().json();
    const grant = {
      action: 'categories.read',
      resourceType: 'categories',
      sourceRoleIds: ['direct-role', 'group-role'],
      provenance: { sourceKinds: ['direct_role', 'group_role'] },
      sourceGroupIds: ['category-editors'],
    };
    const { provenance, sourceGroupIds, ...rest } = grant;
    fetchWithRequestTimeoutMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...body, permissions: [grant] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ...body, permissions: [{ ...rest, sourceGroupIds, provenance }] }),
      });
    let finishRows!: (value: string) => void;
    const rows = new Promise<string>((resolve) => {
      finishRows = resolve;
    });
    const read = vi.fn().mockResolvedValueOnce('existing categories').mockReturnValueOnce(rows);
    const { result } = renderHook(() => useStudioTableQuery(['categories'], read), { wrapper });
    await waitFor(() => expect(result.current.data).toBe('existing categories'));

    await act(async () => requestEffectiveAccessRevalidation());
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    expect(result.current.data).toBe('existing categories');

    await act(async () => finishRows('updated categories'));
    await waitFor(() => expect(result.current.data).toBe('updated categories'));
  });

  it('discards the visible snapshot on explicit invalidation during a session check', async () => {
    let finishSession!: (value: boolean) => void;
    const session = new Promise<boolean>((resolve) => {
      finishSession = resolve;
    });
    fetchWithRequestTimeoutMock
      .mockResolvedValueOnce(verifiedResponse())
      .mockResolvedValueOnce(verifiedResponse('record-2'));
    const read = vi.fn().mockResolvedValueOnce('old rows').mockResolvedValueOnce('new rows');
    const { result } = renderHook(
      () => ({
        table: useStudioTableQuery(['table'], read),
        snapshot: useEffectiveAccess().snapshot,
      }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.table.data).toBe('old rows'));

    act(() => revalidateEffectiveAccessAfterSessionCheck(() => session));
    expect(result.current.table.data).toBe('old rows');
    act(requestEffectiveAccessInvalidation);
    expect(result.current.table.data).toBeUndefined();
    expect(result.current.snapshot.status).toBe('loading');
    expect(readVerifiedSessionAccessSnapshot()).toBeUndefined();
    expect(fetchWithRequestTimeoutMock).toHaveBeenCalledTimes(1);

    await act(async () => finishSession(true));
    await waitFor(() => expect(result.current.table.data).toBe('new rows'));
    expect(fetchWithRequestTimeoutMock).toHaveBeenCalledTimes(2);
  });

  it('keeps an open plugin page and its unsaved input mounted during an unchanged revalidation', async () => {
    let finishPermissions!: (value: ReturnType<typeof verifiedResponse>) => void;
    const permissions = new Promise<ReturnType<typeof verifiedResponse>>((resolve) => {
      finishPermissions = resolve;
    });
    fetchWithRequestTimeoutMock
      .mockResolvedValueOnce(verifiedResponse())
      .mockReturnValueOnce(permissions);

    function PluginPage() {
      const access = useSyncExternalStore(
        subscribeSessionAccessSnapshot,
        readSessionAccessSnapshot
      );
      return access.isResolved ? (
        <section>
          <h1>Plugin editor</h1>
          <input aria-label="Title" />
        </section>
      ) : (
        <p>Checking access</p>
      );
    }

    render(<PluginPage />, { wrapper });
    const editor = await screen.findByRole('textbox', { name: 'Title' });
    fireEvent.change(editor, { target: { value: 'Unsaved draft' } });
    const visibleAccess = readSessionAccessSnapshot();
    const changed = vi.fn();
    const unsubscribe = subscribeSessionAccessSnapshot(changed);

    act(requestEffectiveAccessRevalidation);
    await waitFor(() => expect(fetchWithRequestTimeoutMock).toHaveBeenCalledTimes(2));
    expect(readVerifiedSessionAccessSnapshot()).toBeUndefined();
    expect(readSessionAccessSnapshot()).toBe(visibleAccess);
    expect(screen.getByRole('textbox', { name: 'Title' })).toBe(editor);

    await act(async () => finishPermissions(verifiedResponse()));
    expect(readVerifiedSessionAccessSnapshot()).toBe(visibleAccess);
    expect(screen.getByDisplayValue('Unsaved draft')).toBe(editor);
    expect(changed).not.toHaveBeenCalled();
    unsubscribe();

    fetchWithRequestTimeoutMock.mockResolvedValueOnce(verifiedResponse('record-2'));
    await act(async () => requestEffectiveAccessRevalidation());
    expect(screen.getByRole('textbox', { name: 'Title' })).not.toBe(editor);
    expect(screen.queryByDisplayValue('Unsaved draft')).toBeNull();
  });

  it.each([
    'changed grant',
    'changed revision',
    'missing revision',
    'denied',
    'hard invalidation',
  ] as const)('drops old rows on %s during revalidation', async (outcome) => {
    let finishPermissions!: (value: unknown) => void;
    const permissions = new Promise((resolve) => {
      finishPermissions = resolve;
    });
    fetchWithRequestTimeoutMock
      .mockResolvedValueOnce(verifiedResponse())
      .mockReturnValueOnce(permissions)
      .mockResolvedValueOnce(verifiedResponse('record-2'));
    let finishRows!: (value: string) => void;
    const rows = new Promise<string>((resolve) => {
      finishRows = resolve;
    });
    const read = vi.fn().mockResolvedValueOnce('old rows').mockReturnValueOnce(rows);
    const { result } = renderHook(() => useStudioTableQuery(['table'], read), { wrapper });
    await waitFor(() => expect(result.current.data).toBe('old rows'));
    act(requestEffectiveAccessRevalidation);
    await waitFor(() => expect(fetchWithRequestTimeoutMock).toHaveBeenCalledTimes(2));
    expect(result.current.data).toBe('old rows');

    if (outcome === 'hard invalidation') {
      act(requestEffectiveAccessInvalidation);
      expect(result.current.data).toBeUndefined();
      await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
      await act(async () => finishPermissions(verifiedResponse()));
      expect(read).toHaveBeenCalledTimes(2);
    } else if (outcome === 'denied') {
      await act(async () => finishPermissions({ ok: false }));
      expect(result.current.data).toBeUndefined();
      expect(read).toHaveBeenCalledTimes(1);
      return;
    } else {
      const previousRefresh = result.current.refresh;
      const nextResponse = {
        'changed grant': verifiedResponse('record-2'),
        'changed revision': verifiedResponse('record-1', 3),
        'missing revision': response([{ action: 'news.read' }]),
      }[outcome];
      await act(async () => finishPermissions(nextResponse));
      await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
      expect(await previousRefresh()).toBeUndefined();
    }
    expect(result.current.data).toBeUndefined();
    await act(async () => finishRows('new rows'));
    await waitFor(() => expect(result.current.data).toBe('new rows'));
  });

  it('never displays a previous organization table response after switching organizations', async () => {
    let finishOldRead!: (value: string) => void;
    const oldRead = new Promise<string>((resolve) => {
      finishOldRead = resolve;
    });
    const read = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce('organization 1')
      .mockReturnValueOnce(oldRead)
      .mockResolvedValueOnce('organization 2');
    const { result, rerender } = renderHook(() => useStudioTableQuery(['table'], read), {
      wrapper,
    });
    await waitFor(() => expect(result.current.data).toBe('organization 1'));
    let refresh!: Promise<string | undefined>;
    act(() => {
      refresh = result.current.refresh();
    });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    organizationContextMockValue.context.activeOrganizationId = 'org-2';
    rerender();
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.data).toBe('organization 2'));
    await act(async () => finishOldRead('stale organization 1'));
    expect(await refresh).toBeUndefined();
    expect(result.current.data).toBe('organization 2');
  });

  it('does not publish the previous user access while identical roles are being reloaded', async () => {
    fetchWithRequestTimeoutMock.mockResolvedValueOnce(response([{ action: 'news.create' }]));
    const { result, rerender } = renderHook(() => useEffectiveAccess(), { wrapper });
    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));
    expect(result.current.isCurrent).toBe(true);
    expect(readSessionAccessSnapshot()).toMatchObject({
      subjectId: 'user-1',
      permissionActions: ['news.create'],
    });

    let resolveNext: ((value: ReturnType<typeof response>) => void) | undefined;
    fetchWithRequestTimeoutMock.mockReturnValueOnce(
      new Promise<ReturnType<typeof response>>((resolve) => {
        resolveNext = resolve;
      })
    );
    authMockValue.user = { ...authMockValue.user!, id: 'user-2' };
    rerender();

    await waitFor(() => expect(result.current.snapshot.status).toBe('loading'));
    expect(result.current.isCurrent).toBe(false);
    expect(readSessionAccessSnapshot()).toMatchObject({
      isResolved: false,
      subjectId: 'user-2',
      permissionActions: [],
    });

    await act(async () => {
      resolveNext?.(response([{ action: 'news.create' }]));
    });
    await waitFor(() => expect(readSessionAccessSnapshot().isResolved).toBe(true));
    expect(result.current.isCurrent).toBe(true);
    expect(readSessionAccessSnapshot().subjectId).toBe('user-2');
  });

  it('retries only effective access without refreshing or revoking the session', async () => {
    fetchWithRequestTimeoutMock
      .mockRejectedValueOnce({ status: 503, code: 'database_unavailable' })
      .mockRejectedValueOnce({ status: 503, code: 'database_unavailable' });
    const { result } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(result.current.snapshot.status).toBe('error'));
    expect(result.current.permissionActions).toEqual([]);
    expect(readSessionAccessSnapshot().isResolved).toBe(false);
    expect(readSessionAccessSnapshot().hasError).toBe(true);

    act(() => result.current.retry());
    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));
    expect(result.current.permissionActions).toEqual(['news.read']);
    expect(fetchWithRequestTimeoutMock).toHaveBeenCalled();
    expect(fetchWithRequestTimeoutMock.mock.calls).toSatisfy((calls: unknown[][]) =>
      calls.every(([path]) => typeof path === 'string' && path.startsWith('/iam/me/permissions?'))
    );
  });

  it('recovers a transient permission lookup failure with one automatic retry', async () => {
    fetchWithRequestTimeoutMock.mockRejectedValueOnce({
      status: 503,
      code: 'database_unavailable',
    });
    const { result } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));
    expect(fetchWithRequestTimeoutMock).toHaveBeenCalledTimes(2);
    expect(result.current.permissionActions).toEqual(['news.read']);
  });

  it('preserves IAM error codes from permission snapshot responses', async () => {
    const failedResponse = { ok: false, status: 403 };
    fetchWithRequestTimeoutMock.mockResolvedValueOnce(failedResponse);
    const { result } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(result.current.snapshot.status).toBe('error'));

    expect(iamMocks.readIamErrorResponse).toHaveBeenCalledWith(failedResponse, {
      emitEffectiveAccessInvalidation: false,
    });
    expect(result.current.snapshot).toMatchObject({ errorCode: 'forbidden' });
  });

  it('classifies invalid permission snapshot payloads as invalid responses', async () => {
    fetchWithRequestTimeoutMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ instanceId: 'instance-1', permissions: null }),
    });
    const { result } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(result.current.snapshot.status).toBe('error'));

    expect(result.current.snapshot).toMatchObject({ errorCode: 'invalid_response' });
  });

  it('classifies a non-object permission snapshot as an invalid response', async () => {
    fetchWithRequestTimeoutMock.mockResolvedValueOnce({
      ok: true,
      json: async () => null,
    });
    const { result } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(result.current.snapshot.status).toBe('error'));

    expect(result.current.snapshot).toMatchObject({ errorCode: 'invalid_response' });
  });

  it('sorts and deduplicates permission actions', async () => {
    fetchWithRequestTimeoutMock.mockResolvedValueOnce(
      response([{ action: 'news.update' }, { action: 'news.read' }, { action: 'news.update' }])
    );
    const { result } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));

    expect(result.current.permissionActions).toEqual(['news.read', 'news.update']);
  });

  it('publishes only unscoped grants as global plugin mutation capabilities', async () => {
    fetchWithRequestTimeoutMock.mockResolvedValueOnce(
      response([
        { action: 'news.read' },
        { action: 'news.update', accessScope: 'own' },
        { action: 'news.delete', accessScope: 'organization' },
      ])
    );
    const { result } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(readSessionAccessSnapshot().isResolved).toBe(true));

    expect(readSessionAccessSnapshot()).toMatchObject({
      permissionActions: ['news.delete', 'news.read', 'news.update'],
      unscopedPermissionActions: ['news.read'],
    });
    expect(result.current.unscopedPermissionActions).toEqual(['news.read']);
  });

  it('keeps access unresolved while the authentication session is unresolved', async () => {
    authMockValue.hasResolvedSession = false;
    authMockValue.isLoading = true;
    const { result, rerender } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(result.current.snapshot.status).toBe('loading'));
    authMockValue.isLoading = false;
    rerender();

    await waitFor(() => expect(result.current.snapshot.status).toBe('unresolved'));
    expect(fetchWithRequestTimeoutMock).not.toHaveBeenCalled();
  });

  it('keeps access unresolved after a resolved session without a user', async () => {
    authMockValue.user = null;
    const { result } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(result.current.snapshot.status).toBe('unresolved'));

    expect(fetchWithRequestTimeoutMock).not.toHaveBeenCalled();
  });

  it('projects organization loading and errors without requesting permissions', async () => {
    organizationContextMockValue.isLoading = true;
    const { result, rerender } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(result.current.snapshot.status).toBe('loading'));
    organizationContextMockValue.isLoading = false;
    organizationContextMockValue.error = { code: 'organization_context_failed' };
    rerender();

    await waitFor(() =>
      expect(result.current.snapshot).toMatchObject({
        status: 'error',
        errorCode: 'organization_context_failed',
      })
    );
    expect(fetchWithRequestTimeoutMock).not.toHaveBeenCalled();
  });

  it('refetches a failed organization context before invalidating effective access', async () => {
    let resolveRefetch: (() => void) | undefined;
    refetchOrganizationContextMock.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveRefetch = resolve;
      })
    );
    organizationContextMockValue.error = { code: 'organization_context_failed' };
    const { result, rerender } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(result.current.snapshot.status).toBe('error'));
    act(() => result.current.retry());

    expect(refetchOrganizationContextMock).toHaveBeenCalledTimes(1);
    expect(fetchWithRequestTimeoutMock).not.toHaveBeenCalled();

    organizationContextMockValue.error = null;
    await act(async () => {
      resolveRefetch?.();
      await Promise.resolve();
    });
    rerender();

    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));
    expect(fetchWithRequestTimeoutMock).toHaveBeenCalledTimes(1);
  });

  it('loads instance permissions without an organization query when no organization is active', async () => {
    organizationContextMockValue.context.activeOrganizationId = null;
    const { result } = renderHook(() => useEffectiveAccess(), { wrapper });

    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));

    expect(fetchWithRequestTimeoutMock).toHaveBeenCalledWith(
      '/iam/me/permissions?instanceId=instance-1',
      expect.any(Object),
      { timeoutMs: 10_000 }
    );
  });

  it('rejects use outside the effective access provider', () => {
    expect(() => renderHook(() => useEffectiveAccess())).toThrow(
      'useEffectiveAccess must be used within EffectiveAccessProvider'
    );
  });

  it('deduplicates local and server-triggered invalidation per snapshot generation', async () => {
    const { result } = renderHook(() => useEffectiveAccess(), { wrapper });
    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));

    act(() => {
      result.current.invalidate();
      result.current.invalidate();
    });
    await waitFor(() => expect(fetchWithRequestTimeoutMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));

    act(() => {
      globalThis.dispatchEvent(new CustomEvent('sva:effective-access-invalidation-required'));
      globalThis.dispatchEvent(new CustomEvent('sva:effective-access-invalidation-required'));
    });
    await waitFor(() => expect(fetchWithRequestTimeoutMock).toHaveBeenCalledTimes(3));
  });

  it('uses only technical roles for platform access without loading tenant permissions', async () => {
    authMockValue.user = {
      id: 'user-1',
      instanceId: undefined,
      assignedModules: ['news'],
      roles: ['instance_registry_admin'],
    };

    const { result } = renderHook(() => useEffectiveAccess(), { wrapper });
    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));

    expect(fetchWithRequestTimeoutMock).not.toHaveBeenCalled();
    expect(
      result.current.decide({
        kind: 'platform',
        roles: { mode: 'anyOf', values: ['instance_registry_admin'] },
      })
    ).toEqual({ status: 'allowed', reason: 'allowed_by_permission' });

    const visibleSnapshot = result.current.snapshot;
    act(requestEffectiveAccessRevalidation);
    await waitFor(() =>
      expect(readVerifiedSessionAccessSnapshot()?.roles).toEqual(['instance_registry_admin'])
    );
    expect(result.current.snapshot).toBe(visibleSnapshot);
    expect(fetchWithRequestTimeoutMock).not.toHaveBeenCalled();
  });

  it('revokes module-gated access when the session module projection changes', async () => {
    const { result, rerender } = renderHook(() => useEffectiveAccess(), { wrapper });
    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));

    authMockValue.user = {
      id: 'user-1',
      instanceId: 'instance-1',
      assignedModules: [],
      roles: ['custom_role'],
    };
    rerender();
    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));

    expect(
      result.current.decide({
        kind: 'tenant',
        actions: { mode: 'allOf', values: ['news.read'] },
        moduleId: 'news',
      })
    ).toEqual({ status: 'denied', reason: 'module_assignment_missing' });
  });
});
