import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { IamHttpError } from '../../../lib/iam-api';
import { OrganizationsPage } from './-organizations-page';

const useOrganizationsMock = vi.fn();
const iamAccessAllowedMock = vi.fn();

vi.mock('../../../hooks/use-iam-resource-access', () => ({
  useIamResourceAccess: () => ({
    read: { status: iamAccessAllowedMock() ? 'allowed' : 'denied' },
    create: { status: iamAccessAllowedMock() ? 'allowed' : 'denied' },
    update: { status: iamAccessAllowedMock() ? 'allowed' : 'denied' },
    delete: { status: iamAccessAllowedMock() ? 'allowed' : 'denied' },
  }),
  isIamAccessAllowed: (decision: { status: string }) => decision.status === 'allowed',
}));

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    search,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    search?: Readonly<Record<string, string>>;
  }) => (
    <a href={search?.tab ? `${to}?tab=${search.tab}` : to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('../../../hooks/use-organizations', () => ({
  useOrganizations: () => useOrganizationsMock(),
}));

const createOrganizationsApiState = (overrides: Record<string, unknown> = {}) => ({
  organizations: [
    {
      id: 'org-1',
      organizationKey: 'landkreis-alpha',
      displayName: 'Landkreis Alpha',
      parentOrganizationId: undefined,
      parentDisplayName: undefined,
      organizationType: 'county',
      contentAuthorPolicy: 'org_only',
      isActive: true,
      depth: 0,
      hierarchyPath: [],
      childCount: 2,
      membershipCount: 4,
    },
  ],
  total: 1,
  page: 1,
  pageSize: 25,
  isLoading: false,
  error: null,
  mutationError: null,
  selectedOrganization: null,
  detailLoading: false,
  filters: {
    page: 1,
    pageSize: 25,
    search: '',
    organizationType: 'all',
    status: 'all',
    sortBy: 'displayName',
    sortDirection: 'asc',
  },
  setSearch: vi.fn(),
  setOrganizationType: vi.fn(),
  setStatus: vi.fn(),
  setSorting: vi.fn(),
  setPage: vi.fn(),
  refetch: vi.fn(),
  loadOrganization: vi.fn(),
  clearSelectedOrganization: vi.fn(),
  clearMutationError: vi.fn(),
  createOrganization: vi.fn(),
  updateOrganization: vi.fn(),
  deleteOrganization: vi.fn().mockResolvedValue(true),
  assignMembership: vi.fn(),
  removeMembership: vi.fn(),
  ...overrides,
});

describe('OrganizationsPage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    useOrganizationsMock.mockReset();
    iamAccessAllowedMock.mockReset();
    iamAccessAllowedMock.mockReturnValue(true);
  });

  it('renders list content and route links', () => {
    useOrganizationsMock.mockReturnValue(createOrganizationsApiState());

    render(<OrganizationsPage />);

    expect(screen.getByRole('heading', { name: 'Organisationsverwaltung' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Organisation anlegen' }).getAttribute('href')).toBe(
      '/admin/organizations/new'
    );
    expect(screen.getAllByRole('link', { name: 'Landkreis Alpha' })[0]!.getAttribute('href')).toBe(
      '/admin/organizations/$organizationId?tab=organization'
    );
    expect(
      screen.getAllByRole('link', { name: 'Mitglieder verwalten' })[0]!.getAttribute('href')
    ).toBe('/admin/organizations/$organizationId?tab=memberships');
    expect(screen.getByText('1 Organisationen gefunden.')).toBeTruthy();
  });

  it('uses external sorting without hierarchy indentation or a localized type sort action', () => {
    const state = createOrganizationsApiState();
    useOrganizationsMock.mockReturnValue(state);

    render(<OrganizationsPage />);

    expect(screen.queryByRole('button', { name: 'Typ' })).toBeNull();
    expect(
      screen
        .getAllByText('Landkreis Alpha')
        .every((element) => !element.parentElement?.hasAttribute('style'))
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Organisation' }));
    expect(state.setSorting).toHaveBeenCalledWith('displayName', 'desc');
  });

  it('toggles the organization status inline', async () => {
    const updateOrganization = vi.fn().mockResolvedValue({ id: 'org-1' });
    useOrganizationsMock.mockReturnValue(createOrganizationsApiState({ updateOrganization }));

    render(<OrganizationsPage />);

    fireEvent.click(screen.getAllByRole('switch', { name: 'Aktivstatus für Landkreis Alpha' })[0]!);

    await waitFor(() => {
      expect(updateOrganization).toHaveBeenCalledWith('org-1', { isActive: false });
    });
  });

  it('forwards filter and pagination actions', () => {
    const setSearch = vi.fn();
    const setOrganizationType = vi.fn();
    const setStatus = vi.fn();
    const setPage = vi.fn();

    useOrganizationsMock.mockReturnValue(
      createOrganizationsApiState({
        setSearch,
        setOrganizationType,
        setStatus,
        setPage,
        total: 52,
        page: 2,
      })
    );

    render(<OrganizationsPage />);

    fireEvent.change(screen.getByLabelText('Suche'), { target: { value: 'Alpha' } });
    fireEvent.change(screen.getByLabelText('Typ'), { target: { value: 'institution' } });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'active' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));

    expect(setSearch).toHaveBeenCalledWith('Alpha');
    expect(setOrganizationType).toHaveBeenCalledWith('institution');
    expect(setStatus).toHaveBeenCalledWith('active');
    expect(setPage).toHaveBeenNthCalledWith(1, 1);
    expect(setPage).toHaveBeenNthCalledWith(2, 3);
  });

  it('shows retryable list errors', () => {
    const refetch = vi.fn();
    useOrganizationsMock.mockReturnValue(
      createOrganizationsApiState({
        error: new IamHttpError({ status: 400, code: 'forbidden', message: 'forbidden' }),
        refetch,
      })
    );

    render(<OrganizationsPage />);

    expect(screen.getByRole('alert').textContent).toContain('Unzureichende Berechtigungen');
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('shows dismissible mutation errors', () => {
    const clearMutationError = vi.fn();
    useOrganizationsMock.mockReturnValue(
      createOrganizationsApiState({
        mutationError: new IamHttpError({ status: 409, code: 'conflict', message: 'conflict' }),
        clearMutationError,
      })
    );

    render(<OrganizationsPage />);

    expect(screen.getByRole('alert').textContent).toContain(
      'Die Organisationsänderung steht in Konflikt mit dem aktuellen Zustand.'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(clearMutationError).toHaveBeenCalledTimes(1);
  });

  it('deletes organizations via the confirmation dialog', async () => {
    const deleteOrganization = vi.fn().mockResolvedValue(true);
    useOrganizationsMock.mockReturnValue(createOrganizationsApiState({ deleteOrganization }));

    render(<OrganizationsPage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Löschen' })[0]!);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Organisation löschen' })).toBeTruthy();
    });
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Löschen' })
    );

    await waitFor(() => expect(deleteOrganization).toHaveBeenCalledWith('org-1'));
  });

  it('closes the confirmation dialog after a failed deletion so the mutation error can be seen', async () => {
    const deleteOrganization = vi.fn().mockResolvedValue(false);
    useOrganizationsMock.mockReturnValue(createOrganizationsApiState({ deleteOrganization }));

    render(<OrganizationsPage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Löschen' })[0]!);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Organisation löschen' })).toBeTruthy();
    });
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Löschen' })
    );

    await waitFor(() => expect(deleteOrganization).toHaveBeenCalledWith('org-1'));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Organisation löschen' })).toBeNull();
    });
  });

  it('removes create and delete controls and disables status mutation without write access', () => {
    iamAccessAllowedMock.mockReturnValue(false);
    useOrganizationsMock.mockReturnValue(createOrganizationsApiState());

    render(<OrganizationsPage />);

    expect(screen.queryByRole('link', { name: 'Organisation anlegen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Löschen' })).toBeNull();
    expect(screen.getAllByRole('switch').every((control) => control.hasAttribute('disabled'))).toBe(
      true
    );
  });
});
