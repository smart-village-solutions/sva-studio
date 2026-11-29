import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StudioTableQueryProvider } from '@sva/studio-ui-react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GroupDetailPage } from './-group-detail-page';

const useGroupsMock = vi.fn();
const useRolesMock = vi.fn();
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
    to,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useLocation: () => ({ state: locationState }),
  useNavigate: () => navigateMock,
}));

vi.mock('../../../hooks/use-groups', () => ({
  useGroups: () => useGroupsMock(),
}));

vi.mock('../../../hooks/use-roles', () => ({
  useRoles: () => useRolesMock(),
}));

vi.mock('../../../providers/auth-provider', () => ({
  useAuth: () => ({ user: { id: 'account-1', instanceId: 'de-musterhausen' } }),
}));

vi.mock('../../../hooks/use-organization-context', () => ({
  useOrganizationContext: () => ({ context: { activeOrganizationId: 'org-1' } }),
}));

const detailFixture = {
  id: 'group-1',
  groupKey: 'admins',
  displayName: 'Admins',
  description: 'Administrative Gruppe',
  groupType: 'role_bundle',
  isActive: true,
  memberCount: 1,
  roleCount: 1,
  assignedRoleIds: ['role-1'],
  memberships: [
    {
      groupId: 'group-1',
      accountId: 'account-1',
      keycloakSubject: 'kc-1',
      displayName: 'Max Mustermann',
      assignedByAccountId: 'admin-1',
      validFrom: '2026-04-01T09:00:00.000Z',
      validUntil: '2026-04-30T09:00:00.000Z',
    },
  ],
};

const createGroupsState = (overrides: Record<string, unknown> = {}) => ({
  groups: [],
  isLoading: false,
  error: null,
  detailError: null,
  mutationError: null,
  refetch: vi.fn(),
  clearMutationError: vi.fn(),
  createGroup: vi.fn().mockResolvedValue(true),
  updateGroup: vi.fn().mockResolvedValue(true),
  deleteGroup: vi.fn().mockResolvedValue(true),
  loadGroupDetail: vi.fn().mockResolvedValue(detailFixture),
  assignRole: vi.fn().mockResolvedValue(true),
  removeRole: vi.fn().mockResolvedValue(true),
  assignMembership: vi.fn().mockResolvedValue(true),
  removeMembership: vi.fn().mockResolvedValue(true),
  ...overrides,
});

describe('GroupDetailPage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    useGroupsMock.mockReset();
    useRolesMock.mockReset();
    navigateMock.mockReset();
    locationState = {};
    useRolesMock.mockReturnValue({
      roles: [
        { id: 'role-1', roleName: 'Editor' },
        { id: 'role-2', roleName: 'Manager' },
      ],
      isLoading: false,
      error: null,
      mutationError: null,
      refetch: vi.fn(),
      clearMutationError: vi.fn(),
    });
  });

  it('consumes create feedback on the generated detail page', async () => {
    locationState = {
      preserved: true,
      studioSaveFeedback: {
        kind: 'created',
        resourceId: 'group-1',
        resourceType: 'groups',
      },
    };
    useGroupsMock.mockReturnValue(createGroupsState());

    render(<GroupDetailPage groupId="group-1" />);

    expect(await screen.findByRole('button', { name: 'Gespeichert' })).toBeTruthy();
    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith({
        to: '/admin/groups/$groupId',
        params: { groupId: 'group-1' },
        replace: true,
        state: expect.any(Function),
      });
    });

    const navigation = navigateMock.mock.calls.at(-1)?.[0] as
      { state?: (previous: Record<string, unknown>) => Record<string, unknown> } | undefined;
    expect(navigation?.state?.(locationState)).toEqual({ preserved: true });
  });

  it('preserves a concurrently added role and description when saving only the group name', async () => {
    let finishRefresh!: (value: typeof detailFixture) => void;
    const refresh = new Promise<typeof detailFixture>((resolve) => {
      finishRefresh = resolve;
    });
    const updated = {
      ...detailFixture,
      description: 'Extern aktualisiert',
      assignedRoleIds: ['role-1', 'role-2'],
      memberships: [{ ...detailFixture.memberships[0]!, displayName: 'Neue Person' }],
    };
    const groups = createGroupsState({
      loadGroupDetail: vi
        .fn()
        .mockResolvedValueOnce(detailFixture)
        .mockReturnValueOnce(refresh)
        .mockResolvedValue(updated),
    });
    useGroupsMock.mockReturnValue(groups);
    const route = (show: boolean) => (
      <StudioTableQueryProvider scope={1}>
        {show ? <GroupDetailPage groupId="group-1" /> : null}
      </StudioTableQueryProvider>
    );
    const view = render(route(true));
    await screen.findByText('Max Mustermann');
    view.rerender(route(false));
    view.rerender(route(true));
    fireEvent.change(screen.getByLabelText('Anzeigename', { selector: '#edit-group-name' }), {
      target: { value: 'Neuer Name' },
    });
    await act(async () => finishRefresh(updated));
    await screen.findByText('Neue Person');
    fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
    await screen.findByRole('button', { name: 'Gespeichert' });
    expect(groups.updateGroup).toHaveBeenCalledWith('group-1', { displayName: 'Neuer Name' });
    expect(groups.removeRole).not.toHaveBeenCalled();
    expect(groups.assignRole).not.toHaveBeenCalled();
  });

  it('retries only unapplied changes after a partial group save', async () => {
    let finishRemoval!: (result: boolean) => void;
    const removal = new Promise<boolean>((resolve) => {
      finishRemoval = resolve;
    });
    const partiallySaved = {
      ...detailFixture,
      displayName: 'Neuer Name',
      assignedRoleIds: ['role-1', 'role-2'],
    };
    const groups = createGroupsState({
      loadGroupDetail: vi
        .fn()
        .mockResolvedValueOnce(detailFixture)
        .mockResolvedValueOnce(partiallySaved)
        .mockResolvedValue({ ...partiallySaved, assignedRoleIds: ['role-2'] }),
      removeRole: vi.fn().mockReturnValueOnce(removal).mockResolvedValueOnce(true),
    });
    useGroupsMock.mockReturnValue(groups);
    const route = (scope: number | null) => (
      <StudioTableQueryProvider scope={scope}>
        <GroupDetailPage groupId="group-1" />
      </StudioTableQueryProvider>
    );
    const view = render(route(1));

    const name = await screen.findByLabelText('Anzeigename', { selector: '#edit-group-name' });
    fireEvent.change(name, { target: { value: 'Neuer Name' } });
    fireEvent.click(screen.getByLabelText('Editor'));
    fireEvent.click(screen.getByLabelText('Manager'));
    fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));

    await waitFor(() => expect(groups.removeRole).toHaveBeenCalledOnce());
    view.rerender(route(null));
    expect(screen.queryByLabelText('Editor')).toBeNull();
    await act(async () => finishRemoval(false));
    view.rerender(route(2));
    await screen.findByLabelText('Editor');
    expect(screen.getByLabelText('Editor')).toHaveProperty('checked', false);
    expect(screen.getByLabelText('Manager')).toHaveProperty('checked', true);
    fireEvent.click(await screen.findByRole('button', { name: 'Änderungen speichern' }));

    await screen.findByRole('button', { name: 'Gespeichert' });
    expect(groups.updateGroup).toHaveBeenCalledTimes(1);
    expect(groups.assignRole).toHaveBeenCalledTimes(1);
    expect(groups.removeRole.mock.calls).toEqual([
      ['group-1', 'role-1'],
      ['group-1', 'role-1'],
    ]);
  });

  it('loads the detail view and persists edits, roles, and memberships', async () => {
    const loadGroupDetail = vi
      .fn()
      .mockResolvedValueOnce(detailFixture)
      .mockResolvedValueOnce({ ...detailFixture, memberships: [] })
      .mockResolvedValueOnce({ ...detailFixture, assignedRoleIds: ['role-2'], memberships: [] })
      .mockResolvedValue({ ...detailFixture, assignedRoleIds: ['role-2'], memberships: [] });
    const updateGroup = vi.fn().mockResolvedValue(true);
    const assignRole = vi.fn().mockResolvedValue(true);
    const removeRole = vi.fn().mockResolvedValue(true);
    const assignMembership = vi.fn().mockResolvedValue(true);
    const removeMembership = vi.fn().mockResolvedValue(true);
    useGroupsMock.mockReturnValue(
      createGroupsState({
        loadGroupDetail,
        updateGroup,
        assignRole,
        removeRole,
        assignMembership,
        removeMembership,
      })
    );

    render(<GroupDetailPage groupId="group-1" />);

    await waitFor(() => {
      expect(loadGroupDetail).toHaveBeenCalledWith('group-1', expect.any(AbortSignal));
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Entfernen' }));
    await waitFor(() => {
      expect(removeMembership).toHaveBeenCalledWith('group-1', 'kc-1');
    });

    fireEvent.change(screen.getByLabelText('Anzeigename', { selector: '#edit-group-name' }), {
      target: { value: ' Admins Updated ' },
    });
    fireEvent.change(
      screen.getByLabelText('Beschreibung', { selector: '#edit-group-description' }),
      {
        target: { value: ' Neue Beschreibung ' },
      }
    );
    fireEvent.click(screen.getByLabelText('Editor'));
    fireEvent.click(screen.getByLabelText('Manager'));
    fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));

    await waitFor(() => {
      expect(updateGroup).toHaveBeenCalledWith('group-1', {
        displayName: 'Admins Updated',
        description: 'Neue Beschreibung',
      });
    });
    expect(assignRole).toHaveBeenCalledWith('group-1', 'role-2');
    expect(removeRole).toHaveBeenCalledWith('group-1', 'role-1');

    fireEvent.change(
      screen.getByLabelText('Keycloak-Subject', { selector: '#group-membership-subject' }),
      {
        target: { value: ' user-2 ' },
      }
    );
    fireEvent.change(
      screen.getByLabelText('Gültig ab', { selector: '#group-membership-valid-from' }),
      { target: { value: '2026-04-10' } }
    );
    fireEvent.change(
      document.getElementById(
        (
          screen.getByLabelText('Gültig ab', {
            selector: '#group-membership-valid-from',
          }) as HTMLInputElement
        ).id + '-time'
      ) as HTMLInputElement,
      { target: { value: '12:00' } }
    );
    fireEvent.change(
      screen.getByLabelText('Gültig bis', { selector: '#group-membership-valid-until' }),
      { target: { value: '2026-04-20' } }
    );
    fireEvent.change(
      document.getElementById(
        (
          screen.getByLabelText('Gültig bis', {
            selector: '#group-membership-valid-until',
          }) as HTMLInputElement
        ).id + '-time'
      ) as HTMLInputElement,
      { target: { value: '12:00' } }
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mitgliedschaft zuweisen' }));

    await waitFor(() => {
      expect(assignMembership).toHaveBeenCalledWith('group-1', {
        keycloakSubject: 'user-2',
        validFrom: '2026-04-10T10:00:00.000Z',
        validUntil: '2026-04-20T10:00:00.000Z',
      });
    });
  });

  it('blocks membership assignment when a non-empty validity date is invalid in Europe/Berlin', async () => {
    const assignMembership = vi.fn().mockResolvedValue(true);
    useGroupsMock.mockReturnValue(createGroupsState({ assignMembership }));

    render(<GroupDetailPage groupId="group-1" />);

    await waitFor(() => {
      expect(
        screen.getByLabelText('Keycloak-Subject', { selector: '#group-membership-subject' })
      ).toBeTruthy();
    });

    fireEvent.change(
      screen.getByLabelText('Keycloak-Subject', { selector: '#group-membership-subject' }),
      {
        target: { value: 'user-2' },
      }
    );
    fireEvent.change(
      screen.getByLabelText('Gültig ab', { selector: '#group-membership-valid-from' }),
      { target: { value: '2026-03-29' } }
    );
    fireEvent.change(
      document.getElementById(
        (
          screen.getByLabelText('Gültig ab', {
            selector: '#group-membership-valid-from',
          }) as HTMLInputElement
        ).id + '-time'
      ) as HTMLInputElement,
      { target: { value: '02:30' } }
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mitgliedschaft zuweisen' }));

    await waitFor(() => {
      expect(assignMembership).not.toHaveBeenCalled();
    });
    expect(screen.getByRole('alert').textContent).toContain(
      'Bitte geben Sie gültige Gültigkeitsdaten in der Fachzeitzone Europe/Berlin ein.'
    );
  });

  it('renders mutation errors and deletes after confirmation', async () => {
    const deleteGroup = vi.fn().mockResolvedValue(true);
    useGroupsMock.mockReturnValue(
      createGroupsState({
        deleteGroup,
        mutationError: {
          status: 503,
          code: 'database_unavailable',
          message: 'kaputt',
          requestId: 'req-mutation-1',
        },
      })
    );

    render(<GroupDetailPage groupId="group-1" />);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'Die IAM-Datenbank ist derzeit nicht erreichbar. Bitte später erneut versuchen.'
      );
    });
    expect(screen.getByText('Request-ID: req-mutation-1')).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: 'Gruppe löschen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gruppe löschen' }));

    await waitFor(() => {
      expect(deleteGroup).toHaveBeenCalledWith('group-1');
    });
  });

  it('disables membership removal for legacy entries without a keycloak subject', async () => {
    const loadGroupDetail = vi.fn().mockResolvedValue({
      ...detailFixture,
      memberships: [
        {
          ...detailFixture.memberships[0],
          accountId: 'account-legacy-1',
          keycloakSubject: '',
        },
      ],
    });
    const removeMembership = vi.fn().mockResolvedValue(true);
    useGroupsMock.mockReturnValue(
      createGroupsState({
        loadGroupDetail,
        removeMembership,
      })
    );

    render(<GroupDetailPage groupId="group-1" />);

    await waitFor(() => {
      expect(loadGroupDetail).toHaveBeenCalledWith('group-1', expect.any(AbortSignal));
    });

    expect(await screen.findByRole('button', { name: 'Entfernen' })).toHaveProperty(
      'disabled',
      true
    );
    expect(removeMembership).not.toHaveBeenCalled();
  });

  it('renders the not-found state when the detail is missing', async () => {
    useGroupsMock.mockReturnValue(
      createGroupsState({
        loadGroupDetail: vi.fn().mockResolvedValue(null),
      })
    );

    render(<GroupDetailPage groupId="missing" />);

    await waitFor(() => {
      expect(screen.getByText('Die angeforderte Gruppe wurde nicht gefunden.')).toBeTruthy();
    });
  });

  it('renders a diagnostic alert instead of not-found when detail loading fails', async () => {
    useGroupsMock.mockReturnValue(
      createGroupsState({
        loadGroupDetail: vi.fn().mockResolvedValue(null),
        detailError: {
          status: 503,
          code: 'database_unavailable',
          message: 'kaputt',
          requestId: 'req-detail-1',
        },
      })
    );

    render(<GroupDetailPage groupId="group-1" />);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'Die IAM-Datenbank ist derzeit nicht erreichbar. Bitte später erneut versuchen.'
      );
    });
    expect(screen.getByText('Request-ID: req-detail-1')).toBeTruthy();
    expect(screen.queryByText('Die angeforderte Gruppe wurde nicht gefunden.')).toBeNull();
  });

  it('shows a schema-drift specific detail error message when the backend classifies the failure accordingly', async () => {
    useGroupsMock.mockReturnValue(
      createGroupsState({
        loadGroupDetail: vi.fn().mockResolvedValue(null),
        detailError: {
          status: 503,
          code: 'database_unavailable',
          message: 'kaputt',
          requestId: 'req-detail-2',
          safeDetails: {
            reason_code: 'schema_drift',
            schema_object: 'iam.accounts',
            query_stage: 'group_memberships',
          },
        },
      })
    );

    render(<GroupDetailPage groupId="group-1" />);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'Gruppendetails konnten wegen einer Server- oder Migrationsinkonsistenz nicht vollständig geladen werden. Bitte Deployment und Migrationen prüfen.'
      );
    });
    expect(screen.getByText('Request-ID: req-detail-2')).toBeTruthy();
  });

  it('loads the group detail only once during the initial render even when hook objects are recreated', async () => {
    const loadGroupDetail = vi.fn().mockResolvedValue(detailFixture);

    useGroupsMock.mockImplementation(() =>
      createGroupsState({
        loadGroupDetail,
      })
    );

    render(<GroupDetailPage groupId="group-1" />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Admins' })).toBeTruthy();
    });

    await waitFor(() => {
      expect(loadGroupDetail).toHaveBeenCalledTimes(1);
    });
  });
});
