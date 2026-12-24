import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GroupCreatePage } from './-group-create-page';

const useGroupsMock = vi.fn();
const navigateMock = vi.fn().mockResolvedValue(undefined);

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params,
    search,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    params?: Record<string, string>;
    search?: Record<string, string>;
  }) => {
    const path = to.replace(/\$(\w+)/g, (_, key) => params?.[key] ?? '');
    const query = search ? `?${new URLSearchParams(search)}` : '';
    return (
      <a href={path + query} {...props}>
        {children}
      </a>
    );
  },
  useNavigate: () => navigateMock,
}));

vi.mock('../../../hooks/use-groups', () => ({
  useGroups: () => useGroupsMock(),
}));

const createGroupsState = (overrides: Record<string, unknown> = {}) => ({
  groups: [
    {
      id: 'group-1',
      groupKey: 'admins_team',
      displayName: 'Admins Team',
      description: 'Administrative Gruppe',
      groupType: 'role_bundle',
      isActive: true,
      memberCount: 0,
      roleCount: 0,
    },
  ],
  isLoading: false,
  error: null,
  mutationError: null,
  refetch: vi.fn(),
  clearMutationError: vi.fn(),
  createGroup: vi.fn().mockResolvedValue('group-1'),
  updateGroup: vi.fn().mockResolvedValue(true),
  deleteGroup: vi.fn().mockResolvedValue(true),
  loadGroupDetail: vi.fn().mockResolvedValue(null),
  assignRole: vi.fn().mockResolvedValue(true),
  removeRole: vi.fn().mockResolvedValue(true),
  assignMembership: vi.fn().mockResolvedValue(true),
  removeMembership: vi.fn().mockResolvedValue(true),
  ...overrides,
});

describe('GroupCreatePage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    useGroupsMock.mockReset();
    navigateMock.mockClear();
  });

  it('creates a group with normalized key and offers the detail page without redirecting', async () => {
    const createGroup = vi.fn().mockResolvedValue('group-99');
    useGroupsMock.mockReturnValue(createGroupsState({ createGroup }));

    render(<GroupCreatePage />);

    fireEvent.change(
      screen.getByLabelText('Technischer Gruppenschlüssel', { selector: '#create-group-key' }),
      {
        target: { value: ' Admins Team ' },
      }
    );
    fireEvent.change(screen.getByLabelText('Anzeigename', { selector: '#create-group-name' }), {
      target: { value: ' Admins Team ' },
    });
    fireEvent.change(
      screen.getByLabelText('Beschreibung', { selector: '#create-group-description' }),
      {
        target: { value: ' Administrative Gruppe ' },
      }
    );
    fireEvent.click(screen.getByRole('button', { name: 'Gruppe anlegen' }));

    await waitFor(() => {
      expect(createGroup).toHaveBeenCalledWith({
        groupKey: 'admins_team',
        displayName: 'Admins Team',
        description: 'Administrative Gruppe',
      });
    });
    expect(screen.getByRole('link', { name: 'Details öffnen' }).getAttribute('href')).toBe(
      '/admin/groups/group-99'
    );
    expect(document.activeElement).toBe(screen.getByRole('status'));

    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('renders mutation errors', () => {
    useGroupsMock.mockReturnValue(
      createGroupsState({
        mutationError: { status: 400, code: 'invalid_request', message: 'invalid group type' },
      })
    );

    render(<GroupCreatePage />);

    expect(screen.getByRole('alert').textContent).toContain(
      'Die Gruppenänderung enthält ungültige Daten.'
    );
  });
});
