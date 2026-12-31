import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { HttpResponse, http, studioMswServer } from 'tooling-testing/msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UserEditPage } from './-user-edit-page';
import {
  buildGroupMembershipById,
  hasUserFormChanges,
  splitPermissionTrace,
  toUserUpdatePayload,
} from './user-edit-model';
import { userErrorMessage } from './-user-error-message';

const useUserMock = vi.fn();
const useRolesMock = vi.fn();
const useGroupsMock = vi.fn();
const useOrganizationsMock = vi.fn();
const useRolePermissionsMock = vi.fn();
const getUserTimelineMock = vi.fn();
const navigateMock = vi.fn();
const refreshSessionMock = vi.fn();
const useRealUserHook = vi.hoisted(() => ({ current: false }));
const routerState = vi.hoisted(() => ({
  locationState: {} as Record<string, unknown>,
}));

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to:string }) => <a href={to}>{children}</a>,
  useLocation: () => ({ state: routerState.locationState }),
  useNavigate: () => navigateMock,
}));

vi.mock('../../../hooks/use-iam-resource-access', () => ({
  useIamResourceAccess: () => ({
    read: { status: 'allowed' },
    create: { status: 'allowed' },
    update: { status: 'allowed' },
    delete: { status: 'allowed' },
  }),
  isIamAccessAllowed: (decision: { status: string }) => decision.status === 'allowed',
}));

vi.mock('../../../hooks/use-user', async () => {
  const actual =
    await vi.importActual<typeof import('../../../hooks/use-user')>('../../../hooks/use-user');
  return {
    useUser: (...args: Parameters<typeof actual.useUser>) =>
      useRealUserHook.current ? actual.useUser(...args) : useUserMock(...args),
  };
});

vi.mock('../../../hooks/use-roles', () => ({
  useRoles: () => useRolesMock(),
}));

vi.mock('../../../hooks/use-groups', () => ({
  useGroups: () => useGroupsMock(),
}));

vi.mock('../../../hooks/use-organizations', () => ({
  useOrganizations: () => useOrganizationsMock(),
}));

vi.mock('../../../hooks/use-role-permissions', () => ({
  useRolePermissions: () => useRolePermissionsMock(),
}));

vi.mock('../../../lib/iam-api', async () => {
  const actual =
    await vi.importActual<typeof import('../../../lib/iam-api')>('../../../lib/iam-api');
  return {
    ...actual,
    getUserTimeline: (...args: Parameters<typeof actual.getUserTimeline>) =>
      getUserTimelineMock(...args),
  };
});

vi.mock('../../../providers/auth-provider', () => ({
  useAuth: () => ({
    user: {
      id: 'admin-1',
      name: 'Admin',
      roles: ['system_admin'],
      instanceId: 'instance-1',
    },
    isAuthenticated: true,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    logout: vi.fn(),
    refreshSession: refreshSessionMock,
  }),
}));

vi.mock('../../../lib/browser-operation-logging', () => ({
  createOperationLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }),
  logBrowserOperationFailure: vi.fn(),
  logBrowserOperationStart: vi.fn(),
  logBrowserOperationSuccess: vi.fn(),
}));

vi.mock('../../../lib/iam-user-events', () => ({
  subscribeIamUsersUpdated: () => () => undefined,
}));

vi.mock('../../../providers/effective-access-invalidation', () => ({
  requestEffectiveAccessInvalidation: vi.fn(),
}));

describe('UserEditPage', () => {
  afterEach(() => {
    cleanup();
  });

  const baseUser = {
    id: 'user-1',
    keycloakSubject: 'subject-1',
    username: 'alice.admin',
    displayName: 'Alice Admin',
    firstName: 'Alice',
    lastName: 'Admin',
    email: 'alice@example.com',
    status: 'active' as const,
    notes: '',
    avatarUrl: 'https://example.com/avatar.png',
    roles: [{ roleId: 'role-1', roleName: 'system_admin', roleLevel: 90 }],
    groups: [
      {
        groupId: 'group-1',
        groupKey: 'admins',
        displayName: 'Admins',
        groupType: 'role_bundle',
        origin: 'manual' as const,
      },
    ],
    organizationMemberships: [
      {
        organizationId: 'org-1',
        organizationKey: 'musterstadt',
        displayName: 'Musterstadt',
        organizationType: 'municipality' as const,
        isActive: true,
        visibility: 'internal' as const,
        isDefaultContext: true,
        createdAt: '2026-03-04T09:00:00.000Z',
      },
    ],
    permissions: ['content.read'],
    mainserverUserApplicationId: 'app-id-1',
    mainserverUserApplicationSecretSet: true,
  };

  beforeEach(() => {
    useUserMock.mockReset();
    useRolesMock.mockReset();
    useGroupsMock.mockReset();
    useOrganizationsMock.mockReset();
    useRolePermissionsMock.mockReset();
    getUserTimelineMock.mockReset();
    navigateMock.mockReset();
    refreshSessionMock.mockReset();
    useRealUserHook.current = false;
    routerState.locationState = {};
    getUserTimelineMock.mockResolvedValue({ data: [] });
    studioMswServer.use(
      http.get('/api/v1/iam/users/:userId/keycloak-roles', ({ params }) =>
        HttpResponse.json({
          data: {
            userRef: String(params.userId),
            mappingStatus: 'mapped',
            roles: [],
          },
        })
      )
    );
    useGroupsMock.mockReturnValue({
      groups: [],
      isLoading: false,
      error: null,
      mutationError: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createGroup: vi.fn(),
      updateGroup: vi.fn(),
      deleteGroup: vi.fn(),
    });
    useOrganizationsMock.mockReturnValue({
      organizations: [
        {
          id: 'org-1',
          organizationKey: 'musterstadt',
          displayName: 'Musterstadt',
          organizationType: 'municipality',
          isActive: true,
          depth: 0,
          hierarchyPath: [],
          childCount: 0,
          membershipCount: 1,
          contentAuthorPolicy: 'org_only',
        },
        {
          id: 'org-2',
          organizationKey: 'stadtwerke',
          displayName: 'Stadtwerke',
          organizationType: 'company',
          isActive: true,
          depth: 0,
          hierarchyPath: [],
          childCount: 0,
          membershipCount: 0,
          contentAuthorPolicy: 'org_only',
        },
      ],
      total: 2,
      page: 1,
      pageSize: 100,
      isLoading: false,
      error: null,
      mutationError: null,
      selectedOrganization: null,
      detailLoading: false,
      filters: { page: 1, pageSize: 100, search: '', organizationType: 'all', status: 'active' },
      setSearch: vi.fn(),
      setOrganizationType: vi.fn(),
      setStatus: vi.fn(),
      setPage: vi.fn(),
      refetch: vi.fn(),
      loadOrganization: vi.fn(),
      clearSelectedOrganization: vi.fn(),
      clearMutationError: vi.fn(),
      createOrganization: vi.fn(),
      updateOrganization: vi.fn(),
      deleteOrganization: vi.fn(),
      assignMembership: vi.fn(),
      updateMembership: vi.fn(),
      removeMembership: vi.fn(),
    });
    useRolePermissionsMock.mockReturnValue({
      permissions: [
        {
          id: 'perm-read',
          instanceId: 'de-musterhausen',
          permissionKey: 'content.read',
          description: 'Inhalte lesen',
        },
        {
          id: 'perm-write',
          instanceId: 'de-musterhausen',
          permissionKey: 'content.updatePayload',
          description: 'Inhalte bearbeiten',
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
  });

  it('renders loading state', () => {
    useUserMock.mockReturnValue({
      user: null,
      isLoading: true,
      error: null,
      refetch: vi.fn(),
      save: vi.fn(),
    });

    useRolesMock.mockReturnValue({
      roles: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    expect(screen.getByRole('status')).toBeTruthy();
  });

  it('shows an invitation warning when the password setup email could not be delivered', () => {
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn(),
    });

    useRolesMock.mockReturnValue({
      roles: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" invitationStatus="failed" />);
    expect(screen.getByRole('link',{name:'Einladungsvorlage und Keycloak-Abgleich öffnen'}).getAttribute('href')).toBe('/admin/users/invitation-template');

    expect(
      screen.getByText(
        'Der Nutzer wurde angelegt, aber die Einladungs-E-Mail zum Passwort setzen konnte nicht versendet werden.'
      )
    ).toBeTruthy();
  });

  it('preserves invite search parameters when consuming create save feedback', async () => {
    routerState.locationState = {
      studioSaveFeedback: {
        kind: 'created',
        resourceId: 'user-1',
        resourceType: 'users',
      },
    };
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn(),
    });
    useRolesMock.mockReturnValue({
      roles: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" invitationStatus="failed" />);

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith({
        to: '/admin/users/$userId',
        params: { userId: 'user-1' },
        search: true,
        replace: true,
        state: expect.any(Function),
      });
    });
    expect(
      screen.getByText(
        'Der Nutzer wurde angelegt, aber die Einladungs-E-Mail zum Passwort setzen konnte nicht versendet werden.'
      )
    ).toBeTruthy();
  });

  it('shows the precise invitation warning when the create flow forwarded a specific delivery failure', () => {
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn(),
    });

    useRolesMock.mockReturnValue({
      roles: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(
      <UserEditPage
        userId="user-1"
        invitationStatus="failed"
        invitationErrorMessage="Der Nutzer wurde angelegt, aber Keycloak war fuer den Einladungsversand noch nicht bereit."
      />
    );

    expect(
      screen.getByText(
        'Der Nutzer wurde angelegt, aber Keycloak war fuer den Einladungsversand noch nicht bereit.'
      )
    ).toBeTruthy();
  });

  it('resends the password setup email and shows a success notice', async () => {
    const resendPasswordSetupEmail = vi.fn(async () => true);
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn(),
      resendPasswordSetupEmail,
    });

    useRolesMock.mockReturnValue({
      roles: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Passwort-Einladung erneut senden' }));

    await waitFor(() => expect(resendPasswordSetupEmail).toHaveBeenCalledTimes(1));
    expect(
      screen.getByText('Die Einladungs-E-Mail zum Passwort setzen wurde versendet.')
    ).toBeTruthy();
  });

  it('reprovisions mainserver data and shows a success notice', async () => {
    const reprovisionMainserverData = vi.fn(async () => true);
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn(),
      resendPasswordSetupEmail: vi.fn(async () => true),
      reprovisionMainserverData,
    });

    useRolesMock.mockReturnValue({
      roles: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Mainserver-Daten aktualisieren' }));

    await waitFor(() => expect(reprovisionMainserverData).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Die Mainserver-Daten wurden aktualisiert.')).toBeTruthy();
  });

  it('detects form changes without serializing the whole form', () => {
    const baseline = {
      firstName: 'Alice',
      lastName: 'Admin',
      displayName: 'Alice Admin',
      email: 'alice@example.com',
      phone: '',
      position: '',
      department: '',
      status: 'active' as const,
      preferredLanguage: 'de',
      competenceLanguages: '',
      timezone: 'Europe/Berlin',
      notes: '',
      roleIds: ['role-1'],
      groupIds: ['group-1'],
      mainserverUserApplicationId: 'app-id-1',
      mainserverUserApplicationSecret: '',
      mainserverUserApplicationSecretSet: true,
      isTechnicalAccount: false,
    };

    expect(hasUserFormChanges(baseline, { ...baseline })).toBe(false);
    expect(hasUserFormChanges(baseline, { ...baseline, displayName: 'Alice Updated' })).toBe(true);
    expect(hasUserFormChanges(baseline, { ...baseline, roleIds: ['role-1', 'role-2'] })).toBe(true);
  });

  it('builds group membership lookups by group id once for constant-time access', () => {
    const membershipById = buildGroupMembershipById([
      {
        groupId: 'group-1',
        groupKey: 'admins',
        displayName: 'Admins',
        groupType: 'role_bundle',
        origin: 'manual' as const,
      },
      {
        groupId: 'group-2',
        groupKey: 'authors',
        displayName: 'Authors',
        groupType: 'role_bundle',
        origin: 'sync' as const,
      },
    ]);

    expect(membershipById.get('group-1')).toMatchObject({ displayName: 'Admins' });
    expect(membershipById.get('group-2')).toMatchObject({ origin: 'sync' });
    expect(membershipById.get('group-3')).toBeUndefined();
  });

  it('builds the update payload with trimmed write-only secret data', () => {
    expect(
      toUserUpdatePayload({
        firstName: 'Alice',
        lastName: 'Admin',
        displayName: 'Alice Admin',
        email: 'alice@example.com',
        phone: '',
        position: '',
        department: '',
        status: 'active',
        preferredLanguage: 'de',
        competenceLanguages: '',
        timezone: 'Europe/Berlin',
        notes: 'note',
        roleIds: ['role-1'],
        groupIds: ['group-1'],
        mainserverUserApplicationId: '  app-id-1  ',
        mainserverUserApplicationSecret: '  secret  ',
        mainserverUserApplicationSecretSet: true,
        isTechnicalAccount: true,
      })
    ).toEqual({
      firstName: 'Alice',
      lastName: 'Admin',
      displayName: 'Alice Admin',
      email: 'alice@example.com',
      phone: undefined,
      position: undefined,
      department: undefined,
      status: 'active',
      preferredLanguage: 'de',
      competenceLanguages: [],
      timezone: 'Europe/Berlin',
      notes: 'note',
      roleIds: ['role-1'],
      groupIds: ['group-1'],
      mainserverUserApplicationId: 'app-id-1',
      mainserverUserApplicationSecret: 'secret',
      isTechnicalAccount: true,
    });
  });

  it('splits permission trace entries into effective and inactive lists', () => {
    expect(
      splitPermissionTrace([
        {
          permissionKey: 'content.read',
          action: 'content.read',
          resourceType: 'content',
          isEffective: true,
          status: 'effective',
          sourceKind: 'direct_role',
        },
        {
          permissionKey: 'content.archive',
          action: 'content.archive',
          resourceType: 'content',
          isEffective: false,
          status: 'expired',
          sourceKind: 'direct_role',
        },
      ])
    ).toEqual({
      effective: [
        expect.objectContaining({
          permissionKey: 'content.read',
        }),
      ],
      inactive: [
        expect.objectContaining({
          permissionKey: 'content.archive',
        }),
      ],
    });
  });

  it('renders localized initial load errors when user is missing', () => {
    useUserMock.mockReturnValue({
      user: null,
      isLoading: false,
      error: {
        status: 503,
        code: 'keycloak_unavailable',
        message: 'sync failed',
      },
      refetch: vi.fn(),
      save: vi.fn(),
    });

    useRolesMock.mockReturnValue({
      roles: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-404" />);

    expect(screen.getByRole('alert').textContent).toContain(
      'Die Verbindung zu Keycloak ist derzeit nicht verfügbar. Bitte später erneut versuchen.'
    );
  });

  it('renders tabs and allows switching', () => {
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn().mockResolvedValue(null),
    });

    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    expect(screen.getByRole('heading', { name: 'Alice Admin' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Profilbild von Alice Admin' })).toBeTruthy();
    expect(screen.getAllByText(/Benutzername: alice\.admin/).length).toBeGreaterThan(0);
    expect((screen.getByLabelText('Benutzername') as HTMLInputElement).value).toBe('alice.admin');

    fireEvent.click(screen.getByRole('tab', { name: 'Berechtigungen' }));
    expect(screen.getAllByText('content.read').length).toBeGreaterThan(0);

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Berechtigungen' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Historie' }).getAttribute('aria-selected')).toBe(
      'true'
    );

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Historie' }), { key: 'Home' });
    expect(
      screen.getByRole('tab', { name: 'Persönliche Daten' }).getAttribute('aria-selected')
    ).toBe('true');
  });

  it('renders effective and inactive permission traces in the permissions tab', () => {
    useUserMock.mockReturnValue({
      user: {
        ...baseUser,
        permissionTrace: [
          {
            permissionKey: 'content.read',
            action: 'content.read',
            resourceType: 'content',
            runtimeScope: 'record' as const,
            isEffective: true,
            status: 'effective' as const,
            sourceKind: 'group_role' as const,
            roleName: 'system_admin',
            groupDisplayName: 'Admins',
            organizationId: 'org-1',
            inheritedFromOrganizationId: 'org-root',
            inheritedFromGeoUnitId: 'geo-root',
            restrictedByGeoUnitId: 'geo-child',
            scope: { geoUnitId: 'geo-1' },
          },
          {
            permissionKey: 'content.archive',
            action: 'content.archive',
            resourceType: 'content',
            runtimeScope: 'instance' as const,
            isEffective: false,
            status: 'expired' as const,
            sourceKind: 'direct_role' as const,
            roleName: 'system_admin',
            inactiveReason: 'assignment_expired' as const,
          },
        ],
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn().mockResolvedValue(null),
    });

    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    fireEvent.click(screen.getByRole('tab', { name: 'Berechtigungen' }));

    expect(screen.getByText('Welche Rechte gelten?')).toBeTruthy();
    expect(screen.getByText('Derzeit gültige Zuweisungen')).toBeTruthy();
    expect(screen.getByText('Derzeit nicht gültige Zuweisungen')).toBeTruthy();
    expect(screen.getByText('content.read')).toBeTruthy();
    expect(screen.getByText('content.archive')).toBeTruthy();
    expect(screen.getByText(/Organisation: org-1/)).toBeTruthy();
    expect(screen.getByText(/Vererbt ab Organisation: org-root/)).toBeTruthy();
    expect(screen.getByText(/Geo-Freigabe ab: geo-root/)).toBeTruthy();
    expect(screen.getByText(/Geo-Restriktion: geo-child/)).toBeTruthy();
    expect(screen.getByText('datensatzbezogen')).toBeTruthy();
    expect(screen.getByText('instanzweit')).toBeTruthy();
    expect(screen.getByText(/Inaktivitätsgrund: Zuweisung abgelaufen/)).toBeTruthy();
  });

  it('renders and manages organization memberships in the dedicated tab', async () => {
    const refetch = vi.fn();
    const assignMembership = vi.fn(async () => ({ id: 'org-2' }));
    const updateMembership = vi.fn(async () => ({ id: 'org-1' }));
    const removeMembership = vi.fn(async () => ({ id: 'org-1' }));
    const setSearch = vi.fn();

    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch,
      clearMutationError: vi.fn(),
      save: vi.fn(),
    });
    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });
    useOrganizationsMock.mockReturnValue({
      organizations: [
        {
          id: 'org-1',
          organizationKey: 'musterstadt',
          displayName: 'Musterstadt',
          organizationType: 'municipality',
          isActive: true,
          depth: 0,
          hierarchyPath: [],
          childCount: 0,
          membershipCount: 1,
          contentAuthorPolicy: 'org_only',
        },
        {
          id: 'org-2',
          organizationKey: 'stadtwerke',
          displayName: 'Stadtwerke',
          organizationType: 'company',
          isActive: true,
          depth: 0,
          hierarchyPath: [],
          childCount: 0,
          membershipCount: 0,
          contentAuthorPolicy: 'org_only',
        },
      ],
      total: 2,
      page: 1,
      pageSize: 100,
      isLoading: false,
      error: null,
      mutationError: null,
      selectedOrganization: null,
      detailLoading: false,
      filters: { page: 1, pageSize: 100, search: '', organizationType: 'all', status: 'active' },
      setSearch,
      setOrganizationType: vi.fn(),
      setStatus: vi.fn(),
      setPage: vi.fn(),
      refetch: vi.fn(),
      loadOrganization: vi.fn(),
      clearSelectedOrganization: vi.fn(),
      clearMutationError: vi.fn(),
      createOrganization: vi.fn(),
      updateOrganization: vi.fn(),
      deleteOrganization: vi.fn(),
      assignMembership,
      updateMembership,
      removeMembership,
    });

    const { rerender } = render(<UserEditPage userId="user-1" />);

    fireEvent.click(screen.getByRole('tab', { name: 'Organisationen' }));

    expect(screen.getByText('Musterstadt')).toBeTruthy();
    expect(screen.getByText('musterstadt')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Organisation auswählen' }));
    fireEvent.change(screen.getByPlaceholderText('Nach Organisationsname oder Schlüssel filtern'), {
      target: { value: 'Stadtwerke' },
    });
    expect(setSearch).toHaveBeenCalledWith('Stadtwerke');
    fireEvent.click(screen.getByRole('option', { name: 'Stadtwerke (stadtwerke)' }));
    expect(setSearch).toHaveBeenLastCalledWith('');

    useOrganizationsMock.mockReturnValue({
      organizations: [
        {
          id: 'org-1',
          organizationKey: 'musterstadt',
          displayName: 'Musterstadt',
          organizationType: 'municipality',
          isActive: true,
          depth: 0,
          hierarchyPath: [],
          childCount: 0,
          membershipCount: 1,
          contentAuthorPolicy: 'org_only',
        },
      ],
      total: 101,
      page: 1,
      pageSize: 100,
      isLoading: false,
      error: null,
      mutationError: null,
      selectedOrganization: null,
      detailLoading: false,
      filters: { page: 1, pageSize: 100, search: '', organizationType: 'all', status: 'active' },
      setSearch,
      setOrganizationType: vi.fn(),
      setStatus: vi.fn(),
      setPage: vi.fn(),
      refetch: vi.fn(),
      loadOrganization: vi.fn(),
      clearSelectedOrganization: vi.fn(),
      clearMutationError: vi.fn(),
      createOrganization: vi.fn(),
      updateOrganization: vi.fn(),
      deleteOrganization: vi.fn(),
      assignMembership,
      updateMembership,
      removeMembership,
    });

    rerender(<UserEditPage userId="user-1" />);

    expect(screen.getByRole('button', { name: 'Organisation auswählen' }).textContent).toContain(
      'Stadtwerke (stadtwerke)'
    );

    expect(screen.queryByText(/Sichtbarkeit/)).toBeNull();
    fireEvent.click(screen.getByLabelText('Als Standardorganisation auswählen'));
    fireEvent.click(screen.getByRole('button', { name: 'Organisation zuweisen' }));

    await waitFor(() => {
      expect(assignMembership).toHaveBeenCalledWith('org-2', {
        accountId: 'user-1',
        isDefaultContext: true,
      });
      expect(refetch).toHaveBeenCalled();
    });
    expect(setSearch).toHaveBeenLastCalledWith('');

    fireEvent.click(
      screen.getByRole('button', { name: 'Mitgliedschaft für Musterstadt aktualisieren' })
    );

    await waitFor(() => {
      expect(updateMembership).toHaveBeenCalledWith('org-1', 'user-1', {
        isDefaultContext: true,
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Musterstadt entfernen' }));

    await waitFor(() => {
      expect(removeMembership).toHaveBeenCalledWith('org-1', 'user-1');
    });
  });

  it('resets a pending organization assignment when the route is reused for another user', async () => {
    const firstUser = baseUser;
    const secondUser = {
      ...baseUser,
      id: 'user-2',
      keycloakSubject: 'subject-2',
      displayName: 'Bob Builder',
      email: 'bob@example.com',
      organizationMemberships: [],
    };

    useUserMock.mockReturnValue({
      user: firstUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      save: vi.fn(),
    });
    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    const { rerender } = render(<UserEditPage userId="user-1" />);

    fireEvent.click(screen.getByRole('tab', { name: 'Organisationen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Organisation auswählen' }));
    fireEvent.click(screen.getByRole('option', { name: 'Stadtwerke (stadtwerke)' }));

    expect(screen.getByRole('button', { name: 'Organisation auswählen' }).textContent).toContain(
      'Stadtwerke'
    );
    expect(
      (screen.getByRole('button', { name: 'Organisation zuweisen' }) as HTMLButtonElement).disabled
    ).toBe(false);

    useUserMock.mockReturnValue({
      user: secondUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      save: vi.fn(),
    });

    rerender(<UserEditPage userId="user-2" />);

    expect(screen.getByRole('button', { name: 'Organisation auswählen' }).textContent).toContain(
      'Organisation für neue Zuordnung auswählen'
    );
    expect(
      (screen.getByRole('button', { name: 'Organisation zuweisen' }) as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it('loads unified history entries and renders role validity windows', async () => {
    useUserMock.mockReturnValue({
      user: {
        ...baseUser,
        roles: [
          {
            roleId: 'role-1',
            roleName: 'system_admin',
            roleLevel: 90,
            validFrom: '2026-03-01T10:00:00.000Z',
            validTo: '2026-03-31T10:00:00.000Z',
          },
        ],
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn(),
    });
    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });
    getUserTimelineMock.mockResolvedValue({
      data: [
        {
          id: 'event-1',
          category: 'governance',
          eventType: 'delegation',
          title: 'Delegation erstellt',
          description: 'Rolle editor wurde temporär delegiert',
          occurredAt: '2026-03-16T09:00:00.000Z',
          perspective: 'actor_and_target',
          metadata: { status: 'approved' },
        },
      ],
    });

    render(<UserEditPage userId="user-1" />);

    expect(screen.getByText(/Gültig:/)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Historie' }));

    await waitFor(() => {
      expect(getUserTimelineMock).toHaveBeenCalledWith('user-1');
      expect(screen.getByText('Delegation erstellt')).toBeTruthy();
      expect(screen.getByText('Auslöser und Ziel')).toBeTruthy();
    });
  });

  it('renders avatar initials and one-sided role validity labels without an avatar image', () => {
    useUserMock.mockReturnValue({
      user: {
        ...baseUser,
        avatarUrl: undefined,
        displayName: 'Alice Admin',
        roles: [
          {
            roleId: 'role-1',
            roleName: 'system_admin',
            roleLevel: 90,
            validFrom: '2026-03-01T10:00:00.000Z',
          },
        ],
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn(),
    });
    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    const { rerender } = render(<UserEditPage userId="user-1" />);

    expect(screen.getByText('AA')).toBeTruthy();
    expect(screen.getByText(/Gültig ab /)).toBeTruthy();

    useUserMock.mockReturnValue({
      user: {
        ...baseUser,
        avatarUrl: undefined,
        displayName: '   ',
        roles: [
          {
            roleId: 'role-1',
            roleName: 'system_admin',
            roleLevel: 90,
            validTo: '2026-03-31T10:00:00.000Z',
          },
        ],
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn(),
    });

    rerender(<UserEditPage userId="user-1" />);

    expect(screen.getByText('NA')).toBeTruthy();
    expect(screen.getByText(/Gültig bis /)).toBeTruthy();
  });

  it('submits updates and shows success state', async () => {
    const save = vi.fn().mockResolvedValue({
      ...baseUser,
      displayName: 'Alice Updated',
      firstName: 'Alice',
      lastName: 'Updated',
      notes: 'saved note',
      mainserverUserApplicationId: 'app-id-1',
      mainserverUserApplicationSecretSet: true,
    });

    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save,
    });

    useRolesMock.mockReturnValue({
      roles: [
        { id: 'role-1', roleName: 'system_admin' },
        { id: 'role-2', roleName: 'editor' },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    fireEvent.change(screen.getByLabelText('Anzeigename'), { target: { value: 'Alice Updated' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Verwaltung' }));
    const notesField = document.querySelector('textarea');
    expect(notesField).toBeTruthy();
    fireEvent.change(notesField as HTMLTextAreaElement, { target: { value: 'saved note' } });
    fireEvent.change(screen.getByLabelText('Kompetenzsprachen'), { target: { value: 'DE, en-us' } });
    const saveButtons = screen.getAllByRole('button', { name: 'Änderungen speichern' });
    expect(saveButtons).toHaveLength(2);
    fireEvent.click(saveButtons[1]!);

    await waitFor(() => {
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ competenceLanguages: ['de', 'en-US'] }));
      expect(save).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Nutzerdaten wurden gespeichert.')).toBeNull();
    });
  });

  it('opens the owning tab and focuses an invalid email from submit and summary selection', async () => {
    const save = vi.fn();
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      mutationError: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      save,
    });
    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    fireEvent.change(screen.getByLabelText('E-Mail'), { target: { value: 'invalid' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Verwaltung' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Änderungen speichern' })[1]!);

    await waitFor(() => {
      expect(save).not.toHaveBeenCalled();
      expect(screen.getByRole('alert').textContent).toContain(
        'Bitte eine gültige E-Mail-Adresse eingeben.'
      );
      expect(
        screen.getByRole('tab', { name: 'Persönliche Daten' }).getAttribute('aria-selected')
      ).toBe('true');
      expect(document.activeElement).toBe(screen.getByLabelText('E-Mail'));
    });

    expect(screen.getByLabelText('E-Mail').getAttribute('aria-invalid')).toBe('true');

    fireEvent.click(screen.getByRole('tab', { name: 'Verwaltung' }));
    fireEvent.click(
      screen.getByRole('link', { name: 'Bitte eine gültige E-Mail-Adresse eingeben.' })
    );

    await waitFor(() => {
      expect(
        screen.getByRole('tab', { name: 'Persönliche Daten' }).getAttribute('aria-selected')
      ).toBe('true');
      expect(document.activeElement).toBe(screen.getByLabelText('E-Mail'));
    });
  });

  it('saves user edits and resends the password setup email through HTTP', async () => {
    useRealUserHook.current = true;
    let updatePayload: unknown;
    let resendRequests = 0;

    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    studioMswServer.use(
      http.get('/api/v1/iam/users/user-msw-edit', () => HttpResponse.json({ data: baseUser })),
      http.patch('/api/v1/iam/users/user-msw-edit', async ({ request }) => {
        updatePayload = await request.json();
        return HttpResponse.json({
          data: { ...baseUser, displayName: 'Alice HTTP Updated' },
        });
      }),
      http.post('/api/v1/iam/users/user-msw-edit/send-password-setup-email', () => {
        resendRequests += 1;
        return HttpResponse.json({ data: { status: 'sent' } });
      })
    );

    render(<UserEditPage userId="user-msw-edit" />);

    await waitFor(() => {
      expect(screen.getByLabelText('Anzeigename')).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Anzeigename'), {
      target: { value: 'Alice HTTP Updated' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Änderungen speichern' })[0]!);

    await waitFor(() => {
      expect(updatePayload).toEqual(
        expect.objectContaining({
          displayName: 'Alice HTTP Updated',
          mainserverUserApplicationId: 'app-id-1',
        })
      );
    });
    expect(updatePayload).not.toHaveProperty('mainserverUserApplicationSecret');

    fireEvent.click(screen.getByRole('button', { name: 'Passwort-Einladung erneut senden' }));

    await waitFor(() => {
      expect(resendRequests).toBe(1);
      expect(
        screen.getByText('Die Einladungs-E-Mail zum Passwort setzen wurde versendet.')
      ).toBeTruthy();
    });
  });

  it('submits selected role ids when assigning an additional role', async () => {
    const save = vi.fn().mockResolvedValue({
      ...baseUser,
      roles: [
        { roleId: 'role-1', roleName: 'system_admin', roleLevel: 90 },
        { roleId: 'role-2', roleName: 'editor', roleLevel: 10 },
      ],
      mainserverUserApplicationId: 'app-id-1',
      mainserverUserApplicationSecretSet: true,
    });

    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save,
    });

    useRolesMock.mockReturnValue({
      roles: [
        { id: 'role-1', roleName: 'system_admin' },
        { id: 'role-2', roleName: 'editor' },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    fireEvent.click(screen.getByRole('tab', { name: 'Verwaltung' }));
    const editorCheckbox = screen.getByRole('checkbox', { name: 'editor' }) as HTMLInputElement;
    fireEvent.click(editorCheckbox);

    await waitFor(() => {
      expect(editorCheckbox.checked).toBe(true);
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'Änderungen speichern' })[1]!);

    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({
        firstName: 'Alice',
        lastName: 'Admin',
        displayName: 'Alice Admin',
        email: 'alice@example.com',
        phone: undefined,
        position: undefined,
        department: undefined,
        status: 'active',
        preferredLanguage: 'de',
        competenceLanguages: [],
        timezone: 'Europe/Berlin',
        notes: undefined,
        roleIds: ['role-1', 'role-2'],
        groupIds: ['group-1'],
        isTechnicalAccount: false,
        mainserverUserApplicationId: 'app-id-1',
        mainserverUserApplicationSecret: undefined,
      });
    });
  });

  it('hides the root-only instance_registry_admin role from tenant role assignments', () => {
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn(),
    });

    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-1',
          roleName: 'system_admin',
          roleKey: 'system_admin',
          externalRoleName: 'system_admin',
        },
        {
          id: 'role-root',
          roleName: 'instance_registry_admin',
          roleKey: 'instance_registry_admin',
          externalRoleName: 'instance_registry_admin',
        },
        { id: 'role-2', roleName: 'editor', roleKey: 'editor', externalRoleName: 'editor' },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    fireEvent.click(screen.getByRole('tab', { name: 'Verwaltung' }));

    expect(screen.getByRole('checkbox', { name: 'system_admin' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'editor' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'instance_registry_admin' })).toBeNull();
  });

  it('presents the explained account status ahead of the permission assignments', () => {
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn(),
    });
    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Verwaltung' }));

    const statusSection = screen.getByRole('heading', { name: 'Kontostatus' }).closest('section');
    const assignmentSection = screen
      .getByRole('heading', { name: 'Rollen und Gruppen' })
      .closest('section');
    const statusSelect = screen.getByRole('combobox', { name: 'Status' });
    const roleCheckbox = screen.getByRole('checkbox', { name: 'system_admin' });

    expect(statusSection?.contains(statusSelect)).toBe(true);
    expect(assignmentSection?.contains(roleCheckbox)).toBe(true);
    expect(statusSection?.contains(roleCheckbox)).toBe(false);
    expect(
      statusSelect.compareDocumentPosition(roleCheckbox) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    const descriptionId = statusSelect.getAttribute('aria-describedby');
    expect(
      descriptionId ? document.getElementById(descriptionId)?.textContent : null
    ).toContain('Inaktive Konten können sich nicht anmelden');
  });

  it('filters inactive groups from the management selection', async () => {
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn(),
    });

    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    useGroupsMock.mockReturnValue({
      groups: [
        { id: 'group-1', groupKey: 'admins', displayName: 'Admins', isActive: true },
        { id: 'group-2', groupKey: 'legacy', displayName: 'Legacy', isActive: false },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createGroup: vi.fn(),
      updateGroup: vi.fn(),
      deleteGroup: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    fireEvent.click(screen.getByRole('tab', { name: 'Verwaltung' }));

    expect(screen.getByRole('checkbox', { name: /Admins/i })).toBeTruthy();
    expect(screen.queryByText('Legacy')).toBeNull();
  });

  it('renders the mainserver credential fields and keeps the secret write-only', async () => {
    const save = vi.fn().mockResolvedValue({
      ...baseUser,
      mainserverUserApplicationId: 'updated-app-id',
      mainserverUserApplicationSecretSet: true,
    });

    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save,
    });

    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    fireEvent.click(screen.getByRole('tab', { name: 'Verwaltung' }));
    expect((screen.getByLabelText('Mainserver Application-ID') as HTMLInputElement).value).toBe(
      'app-id-1'
    );
    expect(screen.getByText('Ein Zugangsschlüssel ist bereits hinterlegt.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Mainserver Application-ID'), {
      target: { value: 'updated-app-id' },
    });
    fireEvent.change(screen.getByPlaceholderText('Neuen Zugangsschlüssel eingeben'), {
      target: { value: 'new-secret' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Änderungen speichern' })[1]!);

    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({
        firstName: 'Alice',
        lastName: 'Admin',
        displayName: 'Alice Admin',
        email: 'alice@example.com',
        phone: undefined,
        position: undefined,
        department: undefined,
        status: 'active',
        preferredLanguage: 'de',
        competenceLanguages: [],
        timezone: 'Europe/Berlin',
        notes: undefined,
        roleIds: ['role-1'],
        groupIds: ['group-1'],
        isTechnicalAccount: false,
        mainserverUserApplicationId: 'updated-app-id',
        mainserverUserApplicationSecret: 'new-secret',
      });
    });
  });

  it('shows permissions empty state and handles unsaved-tab dialog', async () => {
    useUserMock.mockReturnValue({
      user: {
        ...baseUser,
        permissions: [],
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save: vi.fn().mockResolvedValue(baseUser),
    });

    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    fireEvent.click(screen.getByRole('tab', { name: 'Berechtigungen' }));
    expect(screen.getByText('Keine effektiven Berechtigungen vorhanden.')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Verwaltung' }));
    const notesField = document.querySelector('textarea');
    expect(notesField).toBeTruthy();
    fireEvent.change(notesField as HTMLTextAreaElement, { target: { value: 'unsaved text' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Historie' }));

    expect(screen.getByRole('alertdialog', { name: 'Nicht gespeicherte Änderungen' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Formular' }));
    expect(screen.queryByRole('alertdialog', { name: 'Nicht gespeicherte Änderungen' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Historie' }));
    fireEvent.click(screen.getByRole('button', { name: 'Verwerfen und wechseln' }));

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Historie' }).getAttribute('aria-selected')).toBe(
        'true'
      );
      expect(screen.getByText('Keine Historieneinträge vorhanden.')).toBeTruthy();
    });
  }, 15000);

  it('shows localized save errors instead of the generic load error', () => {
    const refetch = vi.fn();
    const clearMutationError = vi.fn();
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      mutationError: {
        status: 503,
        code: 'keycloak_unavailable',
        message: 'sync failed',
      },
      refetch,
      clearMutationError,
      save: vi.fn(),
    });

    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    expect(screen.getByRole('alert').textContent).toContain(
      'Die Verbindung zu Keycloak ist derzeit nicht verfügbar. Bitte später erneut versuchen.'
    );
    expect(screen.getByRole('alert').textContent).not.toContain(
      'Nutzer konnten nicht geladen werden.'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));

    expect(clearMutationError).toHaveBeenCalledTimes(1);
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('renders mutation-specific client errors without the load wording', () => {
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      mutationError: {
        status: 500,
        code: 'internal_error',
        message: 'Einladungs-E-Mail zum Passwort setzen konnte nicht gesendet werden.',
      },
      refetch: vi.fn(),
      save: vi.fn(),
    });

    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    expect(screen.getByRole('alert').textContent).toContain(
      'Technischer Fehler bei der Nutzeraktion: Einladungs-E-Mail zum Passwort setzen konnte nicht gesendet werden.'
    );
    expect(screen.getByRole('alert').textContent).not.toContain(
      'Technischer Fehler beim Laden der Nutzer'
    );
  });

  it.each([
    [
      'invitation_template_not_synchronized',
      'Die Einladung wurde nicht gesendet, weil der Abgleich der Vorlage mit Keycloak fehlgeschlagen ist.',
    ],
    ['invalid_request', 'Die Nutzeraktion konnte nicht abgeschlossen werden.'],
    ['forbidden', 'Unzureichende Berechtigungen für diese Nutzeraktion.'],
    [
      'csrf_validation_failed',
      'Sicherheitsprüfung fehlgeschlagen. Bitte Seite neu laden und erneut versuchen.',
    ],
    ['rate_limited', 'Zu viele Anfragen in kurzer Zeit. Bitte kurz warten und erneut versuchen.'],
    [
      'conflict',
      'Die Nutzeränderung steht in Konflikt mit dem aktuellen Zustand. Bitte aktualisieren und erneut versuchen.',
    ],
    [
      'tenant_admin_client_not_configured',
      'Der technische Zugang zum Anmeldedienst fehlt für diese Instanz. Bitte lassen Sie die Einrichtung der Instanz prüfen.',
    ],
    [
      'tenant_admin_client_secret_missing',
      'Der Zugangsschlüssel zum Anmeldedienst fehlt für diese Instanz. Bitte lassen Sie die Einrichtung der Instanz prüfen.',
    ],
    [
      'keycloak_unavailable',
      'Die Verbindung zu Keycloak ist derzeit nicht verfügbar. Bitte später erneut versuchen.',
    ],
    [
      'database_unavailable',
      'Die IAM-Datenbank ist derzeit nicht erreichbar. Bitte später erneut versuchen.',
    ],
    [
      'mainserver_configuration_incomplete',
      'Die Verbindung zum Mainserver ist noch nicht vollständig eingerichtet. Bitte lassen Sie die Verbindung prüfen.',
    ],
    [
      'mainserver_credentials_missing',
      'Für diese Aktualisierung fehlen die Zugangsdaten des verwendeten Kontos zum Mainserver.',
    ],
    [
      'mainserver_credentials_unavailable',
      'Die Zugangsdaten des verwendeten Kontos zum Mainserver sind derzeit nicht verfügbar.',
    ],
    [
      'mainserver_credentials_invalid',
      'Der Mainserver hat die hinterlegten Zugangsdaten abgelehnt. Bitte lassen Sie diese prüfen.',
    ],
    [
      'mainserver_user_conflict',
      'Der Mainserver-Benutzer ist bereits mit einer anderen Identität verknüpft. Eine Wiederholung löst den Konflikt nicht. Bitte den Mainserver-Betrieb mit der angezeigten Request-ID kontaktieren.',
    ],
    [
      'mainserver_provisioning_failed',
      'Die Aktualisierung der Mainserver-Daten ist am Mainserver fehlgeschlagen. Bitte die Mainserver-Integration prüfen und erneut versuchen.',
    ],
    [
      'last_admin_protection',
      'Der letzte aktive System-Administrator kann nicht entfernt oder deaktiviert werden.',
    ],
    [
      'self_protection',
      'Das aktuell angemeldete Konto kann nicht auf diese Weise deaktiviert werden.',
    ],
  ])('maps %s save errors to the localized alert message', (code, expectedMessage) => {
    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      mutationError: {
        status: 503,
        code,
        message: 'save failed',
      },
      refetch: vi.fn(),
      save: vi.fn(),
    });

    useRolesMock.mockReturnValue({
      roles: [{ id: 'role-1', roleName: 'system_admin' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    expect(screen.getByRole('alert').textContent).toContain(expectedMessage);
  });

  it('falls back to the generic message for null and unknown errors', () => {
    expect(userErrorMessage(null)).toBe('Nutzer konnten nicht geladen werden.');
    expect(userErrorMessage(null, 'mutation')).toBe(
      'Die Nutzeraktion konnte nicht abgeschlossen werden.'
    );
    expect(
      userErrorMessage(
        {
          status: 400,
          code: 'invalid_request',
          message: 'invalid payload',
        } as never,
        'mutation'
      )
    ).toBe('Die Nutzeraktion konnte nicht abgeschlossen werden.');
    expect(
      userErrorMessage({
        status: 404,
        code: 'internal_error',
        message: 'http_404',
      } as never)
    ).toBe('Unerwartete Serverantwort (HTTP 404).');
    expect(
      userErrorMessage({
        status: 500,
        code: 'internal_error',
        message: 'Failed to fetch',
      } as never)
    ).toBe('Technischer Fehler beim Laden der Nutzer: Failed to fetch');
    expect(
      userErrorMessage(
        {
          status: 0,
          code: 'non_json_response',
          message: 'upstream proxy text',
        } as never,
        'mutation'
      )
    ).toBe('Technischer Fehler bei der Nutzeraktion: upstream proxy text');
    expect(
      userErrorMessage(
        {
          status: 500,
          code: 'internal_error',
          message: '   ',
        } as never,
        'mutation'
      )
    ).toBe('Die Nutzeraktion konnte nicht abgeschlossen werden.');
    expect(
      userErrorMessage({
        status: 500,
        code: 'unknown_error',
        message: 'reconcile',
        classification: 'keycloak_reconcile',
      } as never)
    ).toBe(
      'Der Benutzerabgleich mit Keycloak ist fehlgeschlagen oder muss geprüft werden. Bitte sehen Sie sich das Ergebnis des Abgleichs an.'
    );
    expect(
      userErrorMessage({
        status: 503,
        code: 'unknown_error',
        message: 'recovery',
        diagnosticStatus: 'recovery_laeuft',
      } as never)
    ).toBe('Die Sitzung wird gerade wiederhergestellt oder ist instabil. Bitte erneut anmelden.');
    expect(
      userErrorMessage({
        status: 500,
        code: 'unknown_error',
        message: 'unexpected failure',
      } as never)
    ).toBe('Nutzer konnten nicht geladen werden.');
    expect(
      userErrorMessage(
        {
          status: 500,
          code: 'unknown_error',
          message: 'unexpected failure',
        } as never,
        'mutation'
      )
    ).toBe('Die Nutzeraktion konnte nicht abgeschlossen werden.');
  });

  it('does not submit duplicate role ids when a selected role is toggled again', async () => {
    const save = vi.fn().mockResolvedValue(baseUser);

    useUserMock.mockReturnValue({
      user: baseUser,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      save,
    });

    useRolesMock.mockReturnValue({
      roles: [
        { id: 'role-1', roleName: 'system_admin' },
        { id: 'role-2', roleName: 'editor' },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
    });

    render(<UserEditPage userId="user-1" />);

    fireEvent.click(screen.getByRole('tab', { name: 'Verwaltung' }));
    const systemAdminCheckbox = screen.getByRole('checkbox', { name: 'system_admin' });

    fireEvent.change(systemAdminCheckbox, { target: { checked: true } });
    fireEvent.change(systemAdminCheckbox, { target: { checked: true } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Änderungen speichern' })[1]!);

    await waitFor(() => {
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          roleIds: ['role-1'],
        })
      );
    });
  });
});
