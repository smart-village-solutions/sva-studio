import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getEffectiveAccessInvalidationGeneration } from '../providers/effective-access-invalidation';
import { useGroups } from './use-groups';

const listGroupsMock = vi.fn();
const getGroupMock = vi.fn();
const createGroupMock = vi.fn();
const updateGroupMock = vi.fn();
const deleteGroupMock = vi.fn();
const assignGroupRoleMock = vi.fn();
const removeGroupRoleMock = vi.fn();
const assignGroupMembershipMock = vi.fn();
const removeGroupMembershipMock = vi.fn();
const asIamErrorMock = vi.fn();
const { groupsLogger } = vi.hoisted(() => ({
  groupsLogger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));
const authMockValue = {
  user: {
    id: 'admin-1',
    name: 'Admin',
    instanceId: 'de-test',
    roles: ['system_admin'],
  },
  isAuthenticated: true,
  isLoading: false,
  error: null,
  refetch: vi.fn(),
  logout: vi.fn(),
  refreshSession: vi.fn(),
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
  listGroups: (...args: unknown[]) => listGroupsMock(...args),
  getGroup: (...args: unknown[]) => getGroupMock(...args),
  createGroup: (...args: unknown[]) => createGroupMock(...args),
  updateGroup: (...args: unknown[]) => updateGroupMock(...args),
  deleteGroup: (...args: unknown[]) => deleteGroupMock(...args),
  assignGroupRole: (...args: unknown[]) => assignGroupRoleMock(...args),
  removeGroupRole: (...args: unknown[]) => removeGroupRoleMock(...args),
  assignGroupMembership: (...args: unknown[]) => assignGroupMembershipMock(...args),
  removeGroupMembership: (...args: unknown[]) => removeGroupMembershipMock(...args),
  asIamError: (...args: unknown[]) => asIamErrorMock(...args),
}));

vi.mock('../providers/auth-provider', () => ({
  useAuth: () => authMockValue,
}));

vi.mock('../lib/browser-operation-logging', () => ({
  createOperationLogger: () => groupsLogger,
  logBrowserOperationStart: (
    logger: typeof groupsLogger,
    eventName: string,
    meta: Record<string, unknown> = {}
  ) => logger.debug(eventName, { result: 'started', ...meta }),
  logBrowserOperationSuccess: (
    logger: typeof groupsLogger,
    eventName: string,
    meta: Record<string, unknown> = {}
  ) => logger.info(eventName, { result: 'succeeded', ...meta }),
  logBrowserOperationFailure: (
    logger: typeof groupsLogger,
    eventName: string,
    error: { status?: number; code?: string; requestId?: string; message?: string },
    meta: Record<string, unknown> = {}
  ) =>
    logger.warn(eventName, {
      result: 'failed',
      ...meta,
      ...(typeof error.status === 'number' ? { status: error.status } : {}),
      ...(typeof error.code === 'string' ? { error_code: error.code } : {}),
      ...(typeof error.requestId === 'string' ? { request_id: error.requestId } : {}),
      error_message: error.message ?? String(error),
    }),
}));

const createGroupListItem = (overrides: Record<string, unknown> = {}) => ({
  id: 'group-1',
  groupKey: 'admins',
  displayName: 'Admins',
  description: 'Administrative Gruppe',
  groupType: 'role_bundle',
  isActive: true,
  memberCount: 2,
  roleCount: 1,
  ...overrides,
});

const createGroupDetail = (overrides: Record<string, unknown> = {}) => ({
  ...createGroupListItem(),
  assignedRoleIds: ['role-1'],
  memberships: [],
  ...overrides,
});

describe('useGroups', () => {
  beforeEach(() => {
    listGroupsMock.mockReset();
    getGroupMock.mockReset();
    createGroupMock.mockReset();
    updateGroupMock.mockReset();
    deleteGroupMock.mockReset();
    assignGroupRoleMock.mockReset();
    removeGroupRoleMock.mockReset();
    assignGroupMembershipMock.mockReset();
    removeGroupMembershipMock.mockReset();
    asIamErrorMock.mockReset();
    authMockValue.refreshSession.mockReset();
    groupsLogger.debug.mockReset();
    groupsLogger.info.mockReset();
    groupsLogger.warn.mockReset();
    groupsLogger.error.mockReset();
  });

  it('loads groups on mount', async () => {
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    listGroupsMock.mockResolvedValue({
      data: [createGroupListItem()],
      pagination: {
        page: 1,
        pageSize: 1,
        total: 1,
      },
    });

    const { result } = renderHook(() => useGroups());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.groups).toHaveLength(1);
    });
  });

  it('loads group details', async () => {
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    listGroupsMock.mockResolvedValue({
      data: [createGroupListItem()],
      pagination: {
        page: 1,
        pageSize: 1,
        total: 1,
      },
    });
    getGroupMock.mockResolvedValue({ data: createGroupDetail() });

    const { result } = renderHook(() => useGroups());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await expect(result.current.loadGroupDetail('group-1')).resolves.toMatchObject({
        id: 'group-1',
        assignedRoleIds: ['role-1'],
      });
    });

    expect(getGroupMock).toHaveBeenCalledWith('group-1');
  });

  it('normalizes legacy group detail payloads with roles and members', async () => {
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    listGroupsMock.mockResolvedValueOnce({
      data: [],
      pagination: {
        page: 1,
        pageSize: 1,
        total: 0,
      },
    });
    getGroupMock.mockResolvedValueOnce({
      data: {
        id: 'group-1',
        groupKey: 'admins',
        displayName: 'Admins',
        description: 'Administrative Gruppe',
        instanceId: 'de-musterhausen',
        groupType: 'role_bundle',
        isActive: true,
        memberCount: 1,
        roleCount: 1,
        roles: [{ roleId: 'role-legacy' }],
        members: [
          {
            accountId: 'account-1',
            groupId: 'group-1',
            displayName: 'Ada Admin',
            validFrom: '2026-04-01T00:00:00.000Z',
            validTo: '2026-05-01T00:00:00.000Z',
          },
        ],
      },
    });

    const { result } = renderHook(() => useGroups());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await expect(result.current.loadGroupDetail('group-1')).resolves.toMatchObject({
        assignedRoleIds: ['role-legacy'],
        memberships: [
          expect.objectContaining({
            instanceId: 'de-musterhausen',
            accountId: 'account-1',
            keycloakSubject: '',
            validFrom: '2026-04-01T00:00:00.000Z',
            validUntil: '2026-05-01T00:00:00.000Z',
            assignedAt: '2026-04-01T00:00:00.000Z',
          }),
        ],
      });
    });
  });

  it('returns created group ids and refreshes the list', async () => {
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    listGroupsMock
      .mockResolvedValueOnce({
        data: [createGroupListItem()],
        pagination: {
          page: 1,
          pageSize: 1,
          total: 1,
        },
      })
      .mockResolvedValueOnce({
        data: [
          createGroupListItem(),
          createGroupListItem({
            id: 'group-2',
            groupKey: 'team_editors',
            displayName: 'Team Editors',
          }),
        ],
        pagination: {
          page: 1,
          pageSize: 2,
          total: 2,
        },
      });
    createGroupMock.mockResolvedValue({ data: { id: 'group-2' } });

    const { result } = renderHook(() => useGroups());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.groups).toHaveLength(1);
    });

    await act(async () => {
      await expect(
        result.current.createGroup({ groupKey: 'team_editors', displayName: 'Team Editors' })
      ).resolves.toBe('group-2');
    });

    expect(result.current.groups).toHaveLength(2);
  });

  it('forwards mutation payloads for role and membership updates', async () => {
    const initialAccessGeneration = getEffectiveAccessInvalidationGeneration();
    asIamErrorMock.mockImplementation((cause: unknown) => cause);
    listGroupsMock.mockResolvedValue({
      data: [createGroupListItem()],
      pagination: {
        page: 1,
        pageSize: 1,
        total: 1,
      },
    });
    assignGroupRoleMock.mockResolvedValue({ data: { id: 'group-1' } });
    removeGroupRoleMock.mockResolvedValue({ data: { id: 'group-1' } });
    assignGroupMembershipMock.mockResolvedValue({ data: { id: 'group-1' } });
    removeGroupMembershipMock.mockResolvedValue({ data: { id: 'group-1' } });

    const { result } = renderHook(() => useGroups());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await expect(result.current.assignRole('group-1', 'role-2')).resolves.toBe(true);
      await expect(result.current.removeRole('group-1', 'role-1')).resolves.toBe(true);
      await expect(
        result.current.assignMembership('group-1', { keycloakSubject: 'user-123' })
      ).resolves.toBe(true);
      await expect(result.current.removeMembership('group-1', 'user-123')).resolves.toBe(true);
    });

    expect(assignGroupRoleMock).toHaveBeenCalledWith('group-1', { roleId: 'role-2' });
    expect(removeGroupRoleMock).toHaveBeenCalledWith('group-1', 'role-1');
    expect(assignGroupMembershipMock).toHaveBeenCalledWith('group-1', {
      keycloakSubject: 'user-123',
    });
    expect(removeGroupMembershipMock).toHaveBeenCalledWith('group-1', 'user-123');
    expect(getEffectiveAccessInvalidationGeneration()).toBe(initialAccessGeneration + 4);
  });

  it.each([
    { status: 401, code: 'unauthorized', message: 'Unauthorized' },
    { status: 403, code: 'forbidden', message: 'Forbidden' },
  ])(
    'invalidates permissions when initial fetch returns a protected error (status $status, code $code)',
    async (protectedError) => {
      asIamErrorMock.mockReturnValue(protectedError);
      listGroupsMock.mockRejectedValueOnce(new Error('protected-list'));

      const { result } = renderHook(() => useGroups());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
        expect(result.current.error).toBe(protectedError);
        expect(result.current.groups).toHaveLength(0);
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
    'stores page error and invalidates permissions when detail fetch returns a protected error (status $status, code $code)',
    async (protectedError) => {
      asIamErrorMock.mockReturnValue(protectedError);
      listGroupsMock.mockResolvedValueOnce({
        data: [],
        pagination: {
          page: 1,
          pageSize: 1,
          total: 0,
        },
      });
      getGroupMock.mockRejectedValueOnce(new Error('protected-detail'));

      const { result } = renderHook(() => useGroups());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await expect(result.current.loadGroupDetail('group-1')).resolves.toBeNull();
      });

      expect(authMockValue.refreshSession).toHaveBeenCalledTimes(
        protectedError.status === 401 ? 1 : 0
      );
      expect(result.current.error).toBeNull();
      expect(result.current.detailError).toBe(protectedError);
    }
  );

  it('returns an empty detail result for a deleted group during a cache refresh', async () => {
    const missing = { status: 404, code: 'not_found', message: 'Not found' };
    asIamErrorMock.mockReturnValue(missing);
    getGroupMock.mockRejectedValueOnce(new Error('missing group'));

    const { result } = renderHook(() => useGroups());
    await act(async () => {
      await expect(
        result.current.loadGroupDetail('group-1', new AbortController().signal)
      ).resolves.toBeNull();
    });

    expect(result.current.detailError).toBe(missing);
  });

  it('keeps list data visible when a row detail fetch fails', async () => {
    const databaseError = {
      status: 503,
      code: 'database_unavailable',
      message: 'IAM-Datenbank ist nicht erreichbar.',
      requestId: 'req-detail-1',
    };
    asIamErrorMock.mockReturnValue(databaseError);
    listGroupsMock.mockResolvedValueOnce({
      data: [createGroupListItem()],
      pagination: {
        page: 1,
        pageSize: 1,
        total: 1,
      },
    });
    getGroupMock.mockRejectedValueOnce(new Error('db down'));

    const { result } = renderHook(() => useGroups());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.groups).toHaveLength(1);
    });

    await act(async () => {
      await expect(result.current.loadGroupDetail('group-1')).resolves.toBeNull();
    });

    expect(result.current.groups).toHaveLength(1);
    expect(result.current.error).toBeNull();
    expect(result.current.detailError).toBe(databaseError);
    expect(groupsLogger.warn).toHaveBeenCalledWith(
      'group_detail_error_classified',
      expect.objectContaining({
        result: 'failed',
        operation: 'get_group',
        group_id: 'group-1',
        status: 503,
        error_code: 'database_unavailable',
        request_id: 'req-detail-1',
      })
    );
  });

  it('returns false and stores mutation error when create fails without 403', async () => {
    const conflictError = { status: 409, code: 'conflict', message: 'Conflict' };
    asIamErrorMock.mockReturnValue(conflictError);
    listGroupsMock.mockResolvedValueOnce({
      data: [
        {
          id: 'group-1',
          groupKey: 'editors',
          displayName: 'Editors',
          description: undefined,
          groupType: 'role_bundle',
          isActive: true,
          memberCount: 0,
          roleCount: 0,
        },
      ],
      pagination: {
        page: 1,
        pageSize: 1,
        total: 1,
      },
    });
    createGroupMock.mockRejectedValueOnce(new Error('conflict-create'));

    const { result } = renderHook(() => useGroups());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.groups).toHaveLength(1);
    });

    await act(async () => {
      const created = await result.current.createGroup({
        groupKey: 'editors',
        displayName: 'Editors',
      });
      expect(created).toBeNull();
    });

    expect(result.current.error).toBeNull();
    expect(result.current.mutationError).toBe(conflictError);
    expect(authMockValue.refreshSession).not.toHaveBeenCalled();
  });

  it.each([
    { status: 401, code: 'unauthorized', message: 'Unauthorized' },
    { status: 403, code: 'forbidden', message: 'Forbidden' },
  ])(
    'invalidates permissions when createGroup fails with a protected error (status $status, code $code)',
    async (protectedError) => {
      asIamErrorMock.mockReturnValue(protectedError);
      listGroupsMock.mockResolvedValueOnce({
        data: [
          {
            id: 'group-1',
            groupKey: 'editors',
            displayName: 'Editors',
            description: undefined,
            groupType: 'role_bundle',
            isActive: true,
            memberCount: 0,
            roleCount: 0,
          },
        ],
        pagination: {
          page: 1,
          pageSize: 1,
          total: 1,
        },
      });
      createGroupMock.mockRejectedValueOnce(new Error('protected-create'));

      const { result } = renderHook(() => useGroups());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
        expect(result.current.groups).toHaveLength(1);
      });

      await act(async () => {
        const created = await result.current.createGroup({
          groupKey: 'editors',
          displayName: 'Editors',
        });
        expect(created).toBeNull();
      });

      expect(authMockValue.refreshSession).toHaveBeenCalledTimes(
        protectedError.status === 401 ? 1 : 0
      );
      expect(result.current.mutationError).toBe(protectedError);
    }
  );

  it.each([
    { status: 401, code: 'unauthorized', message: 'Unauthorized' },
    { status: 403, code: 'forbidden', message: 'Forbidden' },
  ])(
    'invalidates permissions when membership removal fails with a protected error (status $status, code $code)',
    async (protectedError) => {
      asIamErrorMock.mockReturnValue(protectedError);
      listGroupsMock.mockResolvedValueOnce({
        data: [],
        pagination: {
          page: 1,
          pageSize: 1,
          total: 0,
        },
      });
      removeGroupMembershipMock.mockRejectedValueOnce(new Error('forbidden-delete-membership'));

      const { result } = renderHook(() => useGroups());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        const removed = await result.current.removeMembership('group-1', 'user-123');
        expect(removed).toBe(false);
      });

      expect(authMockValue.refreshSession).toHaveBeenCalledTimes(
        protectedError.status === 401 ? 1 : 0
      );
      expect(result.current.error).toBeNull();
      expect(result.current.mutationError).toBe(protectedError);
    }
  );
});
