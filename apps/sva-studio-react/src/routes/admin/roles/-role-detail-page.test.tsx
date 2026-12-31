import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';

import { RoleDetailPage, sortPermissionIdsByCatalog } from './-role-detail-page';

const useRolesMock = vi.fn();
const useRolePermissionsMock = vi.fn();
const useUsersMock = vi.fn();
const navigateMock = vi.fn();
let locationState: Record<string, unknown> = {};

vi.mock('../../../hooks/use-iam-resource-access', () => ({
  useIamResourceAccess: () => ({
    read: { status: 'allowed' },
    create: { status: 'allowed' },
    update: { status: 'allowed' },
    delete: { status: 'allowed' },
  }),
  isIamAccessAllowed: (decision: { status: string }) => decision.status === 'allowed',
}));

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    params?: Record<string, string>;
    search?: Record<string, string>;
  }) => {
    let href = to;
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        href = href.replace(`$${key}`, value);
      }
    }
    if (search?.tab) {
      href = `${href}?tab=${search.tab}`;
    }
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  },
  useNavigate: () => navigateMock,
  useLocation: () => ({ state: locationState }),
}));

vi.mock('../../../hooks/use-roles', () => ({
  useRoles: () => useRolesMock(),
}));

vi.mock('../../../hooks/use-role-permissions', () => ({
  useRolePermissions: () => useRolePermissionsMock(),
}));

vi.mock('../../../hooks/use-users', () => ({
  useUsers: () => useUsersMock(),
}));

describe('RoleDetailPage', () => {
  beforeEach(() => {
    useRolesMock.mockReset();
    useRolePermissionsMock.mockReset();
    navigateMock.mockReset();
    locationState = {};

    useRolePermissionsMock.mockReturnValue({
      permissions: [
        {
          id: 'perm-1',
          instanceId: 'de-musterhausen',
          permissionKey: 'content.read',
          description: 'Lesen',
          isScopeAssignable: true,
          supportedAccessScopes: ['all', 'own', 'organization'],
        },
        {
          id: 'perm-2',
          instanceId: 'de-musterhausen',
          permissionKey: 'content.updatePayload',
          description: 'Schreiben',
          isScopeAssignable: true,
          supportedAccessScopes: ['all', 'own', 'organization'],
        },
        {
          id: 'perm-3',
          instanceId: 'de-musterhausen',
          permissionKey: 'iam.configure',
          description: 'Konfigurieren',
        },
        {
          id: 'perm-4',
          instanceId: 'de-musterhausen',
          permissionKey: 'news.read',
          description: 'News lesen',
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    useUsersMock.mockReturnValue({
      users: [
        {
          id: 'user-1',
          keycloakSubject: 'subject-1',
          displayName: 'Alice Editor',
          email: 'alice@example.org',
          status: 'active',
          roles: [{ roleId: 'role-2', roleKey: 'editor', roleName: 'Editor', roleLevel: 20 }],
        },
        {
          id: 'user-2',
          keycloakSubject: 'subject-2',
          displayName: 'Bob Manager',
          email: 'bob@example.org',
          status: 'active',
          roles: [{ roleId: 'role-other', roleKey: 'manager', roleName: 'Manager', roleLevel: 40 }],
        },
      ],
      total: 2,
      page: 1,
      pageSize: 100,
      isLoading: false,
      error: null,
      filters: { page: 1, pageSize: 100, search: '', status: 'all', role: '' },
      setSearch: vi.fn(),
      setStatus: vi.fn(),
      setRole: vi.fn(),
      setPage: vi.fn(),
      refetch: vi.fn(),
      createUser: vi.fn(),
      updateUser: vi.fn().mockResolvedValue(null),
      deactivateUser: vi.fn(),
      bulkDeactivate: vi.fn(),
      syncUsersFromKeycloak: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders tabbed role detail page and saves general data', async () => {
    const updateRole = vi.fn().mockResolvedValue(true);
    locationState = {
      studioSaveFeedback: {
        kind: 'created',
        resourceId: 'role-2',
        resourceType: 'roles',
      },
    };

    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-2',
          roleKey: 'editor',
          roleName: 'Editor',
          externalRoleName: 'editor',
          managedBy: 'studio',
          description: 'Editorial role',
          isSystemRole: false,
          roleLevel: 20,
          memberCount: 3,
          syncState: 'failed',
          syncError: { code: 'IDP_UNAVAILABLE' },
          permissions: [
            { id: 'perm-2', permissionKey: 'content.updatePayload', description: null },
          ],
        },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole,
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-2" activeTab="general" />);

    expect(screen.getByRole('heading', { name: 'Editor' })).toBeTruthy();
    expect(screen.queryByText('Technischer Rollenschlüssel')).toBeNull();
    expect(screen.queryByText(/Rollenlevel/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Technische Details anzeigen' }));
    expect(screen.getByText('Technischer Rollenschlüssel')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Gespeichert' })).toBeTruthy();
    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith({
        to: '/admin/roles/$roleId',
        params: { roleId: 'role-2' },
        replace: true,
        state: expect.any(Function),
      });
    });
    expect(screen.getByRole('tab', { name: 'Allgemein' }).getAttribute('aria-selected')).toBe(
      'true'
    );
    fireEvent.change(screen.getByLabelText('Anzeigename'), { target: { value: 'Content Editor' } });
    fireEvent.change(screen.getByLabelText('Beschreibung'), {
      target: { value: 'Updated description' },
    });
    fireEvent.submit(
      screen.getByRole('button', { name: 'Allgemeine Daten speichern' }).closest('form')!
    );

    await waitFor(() => {
      expect(updateRole).toHaveBeenCalledWith('role-2', {
        displayName: 'Content Editor',
        description: 'Updated description',
      });
    });
  });

  it('resets edited general fields back to the persisted role values', async () => {
    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-2',
          roleKey: 'editor',
          roleName: 'Editor',
          externalRoleName: 'editor',
          managedBy: 'studio',
          description: 'Editorial role',
          isSystemRole: false,
          roleLevel: 20,
          memberCount: 3,
          syncState: 'synced',
          permissions: [
            { id: 'perm-2', permissionKey: 'content.updatePayload', description: null },
          ],
        },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-2" activeTab="general" />);

    expect((screen.getByLabelText('Beschreibung') as HTMLTextAreaElement).disabled).toBe(false);
    fireEvent.change(screen.getByLabelText('Anzeigename'), { target: { value: 'Changed name' } });
    fireEvent.change(screen.getByLabelText('Beschreibung'), {
      target: { value: 'Changed description' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Änderungen zurücksetzen' }));

    await waitFor(() => {
      expect((screen.getByLabelText('Anzeigename') as HTMLInputElement).value).toBe('Editor');
      expect((screen.getByLabelText('Beschreibung') as HTMLTextAreaElement).value).toBe(
        'Editorial role'
      );
      expect(screen.queryByLabelText('Rollenlevel')).toBeNull();
    });
  });

  it.each(['all', 'own', 'organization', undefined] as const)(
    'preserves %s for transfer while adding Read with the default scope',
    async (scope) => {
      const catalog = useRolePermissionsMock();
      useRolePermissionsMock.mockReturnValue({
        ...catalog,
        permissions: catalog.permissions.map((permission: { id: string }) =>
          permission.id === 'perm-2'
            ? { ...permission, permissionKey: 'content.transferOwnership' }
            : permission
        ),
      });
      const updateRole = vi.fn().mockResolvedValue(true);

      useRolesMock.mockReturnValue({
        roles: [
          {
            id: 'role-2',
            roleKey: 'editor',
            roleName: 'Editor',
            externalRoleName: 'editor',
            managedBy: 'studio',
            description: 'Editorial role',
            isSystemRole: false,
            roleLevel: 20,
            memberCount: 3,
            syncState: 'synced',
            permissions: [
              {
                id: 'perm-2',
                permissionKey: 'content.transferOwnership',
                description: null,
                accessScope: scope,
                isScopeAssignable: true,
                supportedAccessScopes: ['all', 'own', 'organization'],
              },
            ],
          },
        ],
        isLoading: false,
        error: null,
        mutationError: null,
        reconcileReport: null,
        refetch: vi.fn(),
        clearMutationError: vi.fn(),
        createRole: vi.fn(),
        updateRole,
        deleteRole: vi.fn(),
        retryRoleSync: vi.fn(),
        reconcile: vi.fn(),
      });

      render(<RoleDetailPage roleId="role-2" activeTab="permissions" />);

      expect(
        screen.getByRole('tab', { name: 'Berechtigungen' }).getAttribute('aria-selected')
      ).toBe('true');
      const scopeOptions = screen.getAllByRole('combobox', {
        name: /Geltungsbereich/,
      })[0]?.textContent;
      expect(scopeOptions).toContain('Alle Inhalte dieser Instanz');
      expect(scopeOptions).toContain('Nur eigene Inhalte');
      expect(scopeOptions).toContain('Eigene Inhalte und Inhalte der aktiven Organisation');

      if (scope === undefined) {
        fireEvent.change(screen.getByLabelText('Rechte suchen'), { target: { value: 'content' } });
        fireEvent.click(screen.getByRole('button', { name: 'Sichtbare Rechte vergeben' }));
      } else {
        fireEvent.click(screen.getAllByLabelText(/Inhalte anzeigen/)[0]!);
      }
      const saveButtons = screen.getAllByRole('button', { name: 'Rechte speichern' });
      expect(saveButtons).toHaveLength(2);
      fireEvent.click(saveButtons[1]!);

      await waitFor(() => {
        expect(updateRole).toHaveBeenCalledWith('role-2', {
          permissionAssignments: [
            { permissionId: 'perm-1', accessScope: 'all' },
            scope ? { permissionId: 'perm-2', accessScope: scope } : { permissionId: 'perm-2' },
          ],
        });
      });
    }
  );

  it('sends binary permission assignments without accessScope for non-scope permissions', async () => {
    const updateRole = vi.fn().mockResolvedValue(true);

    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-2',
          roleKey: 'editor',
          roleName: 'Editor',
          externalRoleName: 'editor',
          managedBy: 'studio',
          description: 'Editorial role',
          isSystemRole: false,
          roleLevel: 20,
          memberCount: 3,
          syncState: 'synced',
          permissions: [],
        },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole,
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-2" activeTab="permissions" />);

    fireEvent.click(screen.getAllByLabelText(/Konfigurieren Verwaltung/)[0]!);
    fireEvent.click(screen.getAllByRole('button', { name: 'Rechte speichern' })[1]!);

    await waitFor(() => {
      expect(updateRole).toHaveBeenCalledWith('role-2', {
        permissionAssignments: [{ permissionId: 'perm-3' }],
      });
    });
  });

  it('supports removing visible permissions and falls back to humanized action labels', async () => {
    const updateRole = vi.fn().mockResolvedValue(true);

    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-2',
          roleKey: 'editor',
          roleName: 'Editor',
          externalRoleName: 'editor',
          managedBy: 'studio',
          description: 'Editorial role',
          isSystemRole: false,
          roleLevel: 20,
          memberCount: 3,
          syncState: 'synced',
          permissions: [
            { id: 'perm-1', permissionKey: 'content.read', description: null },
            { id: 'perm-5', permissionKey: 'content.custom_action', description: null },
          ],
        },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole,
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    useRolePermissionsMock.mockReturnValue({
      permissions: [
        {
          id: 'perm-1',
          instanceId: 'de-musterhausen',
          permissionKey: 'content.read',
          description: 'Lesen',
        },
        {
          id: 'perm-5',
          instanceId: 'de-musterhausen',
          permissionKey: 'content.custom_action',
          description: 'Spezial',
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-2" activeTab="permissions" />);

    expect(screen.getAllByText('Custom Action').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Sichtbare Rechte entziehen' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Rechte speichern' })[1]!);

    await waitFor(() => {
      expect(updateRole).toHaveBeenCalledWith('role-2', {
        permissionAssignments: [],
      });
    });
  });

  it('sorts permission ids by catalog keys without depending on incoming id order', () => {
    expect(
      sortPermissionIdsByCatalog(
        ['perm-2', 'perm-4', 'perm-1'],
        [
          { id: 'perm-1', permissionKey: 'content.read' },
          { id: 'perm-2', permissionKey: 'content.updatePayload' },
          { id: 'perm-4', permissionKey: 'news.read' },
        ]
      )
    ).toEqual(['perm-1', 'perm-2', 'perm-4']);
  });

  it('can reveal technical permission details and links to the IAM cockpit', () => {
    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-2',
          roleKey: 'editor',
          roleName: 'Editor',
          externalRoleName: 'editor',
          managedBy: 'studio',
          description: 'Editorial role',
          isSystemRole: false,
          roleLevel: 20,
          memberCount: 3,
          syncState: 'synced',
          permissions: [
            { id: 'perm-2', permissionKey: 'content.updatePayload', description: null },
          ],
        },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-2" activeTab="permissions" />);

    const cockpitLinks = screen.getAllByRole('link', { name: 'Zugriff im Detail prüfen' });
    expect(cockpitLinks).toHaveLength(2);
    expect(cockpitLinks[0]?.getAttribute('href')).toBe('/admin/iam?tab=rights');
    expect(cockpitLinks[1]?.getAttribute('href')).toBe('/admin/iam?tab=rights');
    expect(screen.queryByText('content.read')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Technische Details anzeigen' }));

    expect(screen.getAllByText('content.read').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('content.updatePayload').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('news.read').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Inhalte').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Nachrichten').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Lesen').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Inhalt bearbeiten').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Zugeordnet').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Nicht zugeordnet').length).toBeGreaterThanOrEqual(1);
  });

  it('renders system roles as read-only on the detail page', () => {
    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-1',
          roleKey: 'system_admin',
          roleName: 'system_admin',
          externalRoleName: 'system_admin',
          managedBy: 'studio',
          description: 'System administration',
          isSystemRole: true,
          roleLevel: 90,
          memberCount: 1,
          syncState: 'synced',
          permissions: [
            { id: 'perm-3', permissionKey: 'iam.configure', description: 'System konfigurieren' },
          ],
        },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-1" activeTab="general" />);

    expect(
      screen.getByText('Die Rechte dieser Systemrolle können hier nicht geändert werden.')
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Allgemeine Daten speichern' }).hasAttribute('disabled')
    ).toBe(true);
  });

  it('treats legacy tenant bootstrap roles as editable when the API marks them editable', () => {
    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-legacy-editor',
          roleKey: 'editor',
          roleName: 'editor',
          externalRoleName: 'editor',
          managedBy: 'studio',
          description: 'Legacy tenant bootstrap role',
          isSystemRole: true,
          editability: 'editable',
          roleLevel: 30,
          memberCount: 2,
          syncState: 'synced',
          permissions: [
            { id: 'perm-2', permissionKey: 'content.updatePayload', description: null },
          ],
        },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-legacy-editor" activeTab="general" />);

    expect(
      screen.queryByText('Die Rechte dieser Systemrolle können hier nicht geändert werden.')
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Allgemeine Daten speichern' }).hasAttribute('disabled')
    ).toBe(true);
    fireEvent.change(screen.getByLabelText('Anzeigename'), {
      target: { value: 'Legacy Editor' },
    });
    expect(
      screen.getByRole('button', { name: 'Allgemeine Daten speichern' }).hasAttribute('disabled')
    ).toBe(false);
  });

  it('navigates between tabs through tab buttons', () => {
    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-2',
          roleKey: 'editor',
          roleName: 'Editor',
          externalRoleName: 'editor',
          managedBy: 'studio',
          description: 'Editorial role',
          isSystemRole: false,
          roleLevel: 20,
          memberCount: 3,
          syncState: 'synced',
          permissions: [
            { id: 'perm-2', permissionKey: 'content.updatePayload', description: null },
          ],
        },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-2" activeTab="general" />);

    fireEvent.click(screen.getByRole('tab', { name: 'Berechtigungen' }));

    expect(navigateMock).toHaveBeenCalledWith({
      to: '/admin/roles/$roleId',
      params: { roleId: 'role-2' },
      search: { tab: 'permissions' },
      replace: true,
    });
  });

  it('updates user assignments from the assignments tab', async () => {
    const updateUser = vi.fn().mockResolvedValue(null);

    useUsersMock.mockReturnValue({
      users: [
        {
          id: 'user-1',
          keycloakSubject: 'subject-1',
          displayName: 'Alice Editor',
          email: 'alice@example.org',
          status: 'active',
          roles: [{ roleId: 'role-2', roleKey: 'editor', roleName: 'Editor', roleLevel: 20 }],
        },
        {
          id: 'user-2',
          keycloakSubject: 'subject-2',
          displayName: 'Bob Manager',
          email: 'bob@example.org',
          status: 'active',
          roles: [{ roleId: 'role-other', roleKey: 'manager', roleName: 'Manager', roleLevel: 40 }],
        },
      ],
      total: 2,
      page: 1,
      pageSize: 100,
      isLoading: false,
      error: null,
      filters: { page: 1, pageSize: 100, search: '', status: 'all', role: '' },
      setSearch: vi.fn(),
      setStatus: vi.fn(),
      setRole: vi.fn(),
      setPage: vi.fn(),
      refetch: vi.fn(),
      createUser: vi.fn(),
      updateUser,
      deactivateUser: vi.fn(),
      bulkDeactivate: vi.fn(),
      syncUsersFromKeycloak: vi.fn(),
    });

    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-2',
          roleKey: 'editor',
          roleName: 'Editor',
          externalRoleName: 'editor',
          managedBy: 'studio',
          description: 'Editorial role',
          isSystemRole: false,
          roleLevel: 20,
          memberCount: 3,
          syncState: 'synced',
          permissions: [
            { id: 'perm-2', permissionKey: 'content.updatePayload', description: null },
          ],
        },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-2" activeTab="assignments" />);

    fireEvent.click(screen.getByRole('button', { name: 'Entfernen' }));
    await waitFor(() => {
      expect(updateUser).toHaveBeenCalledWith('user-1', {
        roleIds: [],
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Zuweisen' }));
    await waitFor(() => {
      expect(updateUser).toHaveBeenCalledWith('user-2', {
        roleIds: ['role-other', 'role-2'],
      });
    });
  });

  it('shows sync tab as Keycloak metadata sync only', () => {
    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-2',
          roleKey: 'editor',
          roleName: 'Editor',
          externalRoleName: 'editor',
          managedBy: 'studio',
          description: 'Editorial role',
          isSystemRole: false,
          roleLevel: 20,
          memberCount: 3,
          syncState: 'failed',
          lastSyncedAt: '2026-03-31 10:15:00.000000+00',
          syncError: { code: 'IDP_UNAVAILABLE' },
          permissions: [
            { id: 'perm-2', permissionKey: 'content.updatePayload', description: null },
          ],
        },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-2" activeTab="sync" />);

    expect(
      screen.getByText('Hier sehen Sie, ob die Rollendaten mit Keycloak abgeglichen wurden.')
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Rechte und Zuweisungen bleiben in Studio. Sie sind nicht Teil des Abgleichs.'
      )
    ).toBeTruthy();
    expect(screen.getByText('Status des Abgleichs')).toBeTruthy();
    expect(screen.getAllByText('31.03.2026, 12:15')).toHaveLength(2);
    expect(screen.getByText('IDP_UNAVAILABLE')).toBeTruthy();
    expect(screen.getByText('Berechtigungen der Rolle')).toBeTruthy();
    expect(screen.getByText('Benutzerzuweisungen zur Rolle')).toBeTruthy();
  });

  it('renders runtime diagnostics on role detail errors', () => {
    const refetch = vi.fn();

    useRolesMock.mockReturnValue({
      roles: [],
      isLoading: false,
      error: {
        name: 'IamHttpError',
        message: 'reconcile failed',
        status: 503,
        code: 'keycloak_unavailable',
        classification: 'keycloak_reconcile',
        diagnosticStatus: 'manuelle_pruefung_erforderlich',
        recommendedAction: 'rollenabgleich_pruefen',
        requestId: 'req-role-detail-3',
      },
      mutationError: null,
      reconcileReport: null,
      refetch,
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-2" activeTab="general" />);

    expect(
      screen.getByText(
        'Der Rollenabgleich mit Keycloak ist fehlgeschlagen oder muss geprüft werden. Bitte sehen Sie sich das Ergebnis des Abgleichs an.'
      )
    ).toBeTruthy();
    expect(screen.getByText('Diagnose: Keycloak-Reconcile')).toBeTruthy();
    expect(screen.getByText('Empfohlene Aktion: Rollenabgleich prüfen')).toBeTruthy();
    expect(screen.getByText('Request-ID: req-role-detail-3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('renders loading and not-found states before a role becomes available', () => {
    useRolesMock.mockReturnValueOnce({
      roles: [],
      isLoading: true,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    const { rerender } = render(<RoleDetailPage roleId="role-missing" activeTab="general" />);
    expect(screen.getByText('Rollen werden geladen ...')).toBeTruthy();

    useRolesMock.mockReturnValueOnce({
      roles: [],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    rerender(<RoleDetailPage roleId="role-missing" activeTab="general" />);
    expect(screen.getByText('Die angeforderte Rolle wurde nicht gefunden.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Zur Rollenliste' }).getAttribute('href')).toBe(
      '/admin/roles'
    );
  });

  it('supports keyboard tab navigation and sync actions', () => {
    const retryRoleSync = vi.fn();
    const refetch = vi.fn();

    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-2',
          roleKey: 'editor',
          roleName: 'Editor',
          externalRoleName: 'editor',
          managedBy: 'studio',
          description: 'Editorial role',
          isSystemRole: false,
          roleLevel: 20,
          memberCount: 3,
          syncState: 'failed',
          lastSyncedAt: null,
          syncError: null,
          permissions: [
            { id: 'perm-2', permissionKey: 'content.updatePayload', description: null },
          ],
        },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch,
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
      retryRoleSync,
      reconcile: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-2" activeTab="sync" />);

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Synchronisierung' }), { key: 'ArrowLeft' });
    expect(navigateMock).toHaveBeenCalledWith({
      to: '/admin/roles/$roleId',
      params: { roleId: 'role-2' },
      search: { tab: 'assignments' },
      replace: true,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Erneut synchronisieren' }));
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(retryRoleSync).toHaveBeenCalledWith('role-2');
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('renders permission bulk assignment flows', async () => {
    const updateRole = vi.fn().mockResolvedValue(true);

    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-2',
          roleKey: 'editor',
          roleName: 'Editor',
          externalRoleName: 'editor',
          managedBy: 'studio',
          description: 'Editorial role',
          isSystemRole: false,
          roleLevel: 20,
          memberCount: 1,
          syncState: 'synced',
          permissions: [
            { id: 'perm-2', permissionKey: 'content.updatePayload', description: null },
          ],
        },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole,
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    const { rerender } = render(<RoleDetailPage roleId="role-2" activeTab="permissions" />);

    useRolePermissionsMock.mockReturnValue({
      permissions: [
        {
          id: 'perm-1',
          instanceId: 'de-musterhausen',
          permissionKey: 'content.read',
          description: 'Lesen',
          isScopeAssignable: true,
          supportedAccessScopes: ['all', 'own', 'organization'],
        },
        {
          id: 'perm-2',
          instanceId: 'de-musterhausen',
          permissionKey: 'content.updatePayload',
          description: 'Schreiben',
          isScopeAssignable: true,
          supportedAccessScopes: ['all', 'own', 'organization'],
        },
        {
          id: 'perm-3',
          instanceId: 'de-musterhausen',
          permissionKey: 'iam.configure',
          description: 'Konfigurieren',
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    rerender(<RoleDetailPage roleId="role-2" activeTab="permissions" />);
    fireEvent.change(screen.getByLabelText('Rechte suchen'), { target: { value: 'content' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sichtbare Rechte vergeben' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Rechte speichern' })[1]!);

    await waitFor(() => {
      expect(updateRole).toHaveBeenLastCalledWith('role-2', {
        permissionAssignments: [
          { permissionId: 'perm-1', accessScope: 'all' },
          { permissionId: 'perm-2' },
        ],
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Alle Rechte entziehen' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Rechte speichern' })[1]!);

    await waitFor(() => {
      expect(updateRole).toHaveBeenLastCalledWith('role-2', {
        permissionAssignments: [],
      });
    });
  });

  it('renders the external read-only hint plus assignment load errors', () => {
    useRolesMock.mockReturnValue({
      roles: [
        {
          id: 'role-2',
          roleKey: 'editor',
          roleName: 'Editor',
          externalRoleName: 'realm-editor',
          managedBy: 'keycloak',
          description: 'External role',
          isSystemRole: false,
          roleLevel: 20,
          memberCount: 0,
          syncState: 'failed',
          syncError: { code: 'MISSING_ROLE' },
          permissions: [],
          lastSyncedAt: null,
        },
      ],
      isLoading: false,
      error: null,
      mutationError: new Error('mutation failed'),
      reconcileReport: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
      createRole: vi.fn(),
      updateRole: vi.fn(),
      deleteRole: vi.fn(),
      retryRoleSync: vi.fn(),
      reconcile: vi.fn(),
    });

    useUsersMock.mockReturnValue({
      users: [],
      total: 0,
      page: 1,
      pageSize: 100,
      isLoading: false,
      error: new Error('users unavailable'),
      filters: { page: 1, pageSize: 100, search: '', status: 'all', role: '' },
      setSearch: vi.fn(),
      setStatus: vi.fn(),
      setRole: vi.fn(),
      setPage: vi.fn(),
      refetch: vi.fn(),
      createUser: vi.fn(),
      updateUser: vi.fn(),
      deactivateUser: vi.fn(),
      bulkDeactivate: vi.fn(),
      syncUsersFromKeycloak: vi.fn(),
    });

    render(<RoleDetailPage roleId="role-2" activeTab="assignments" />);

    expect(
      screen.getByText('Diese Rolle wird außerhalb von Studio verwaltet. Ändern Sie sie dort.')
    ).toBeTruthy();
    expect(screen.getByText('Rollen konnten nicht geladen werden.')).toBeTruthy();
    expect(screen.getByText('Die Benutzerzuweisungen konnten nicht geladen werden.')).toBeTruthy();
  });
});
