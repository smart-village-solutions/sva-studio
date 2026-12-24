import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { InstancesPage } from './-instances-page';

const useInstancesMock = vi.fn();
const listMainserverInterfacesMock = vi.hoisted(() => vi.fn());
vi.mock('../../../lib/iam-api-instances', () => ({
  listRootMainserverInterfaces: listMainserverInterfacesMock,
}));

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    params?: Record<string, string>;
  }) => (
    <a
      href={params?.instanceId ? `${to.replace('$instanceId', params.instanceId)}` : to}
      {...props}
    >
      {children}
    </a>
  ),
}));

vi.mock('../../../hooks/use-instances', () => ({
  useInstances: () => useInstancesMock(),
}));

const createInstancesApiState = (overrides: Record<string, unknown> = {}) => ({
  instances: [
    {
      instanceId: 'demo',
      displayName: 'Demo',
      status: 'active',
      parentDomain: 'studio.example.org',
      primaryHostname: 'demo.studio.example.org',
    },
  ],
  selectedInstance: null,
  instancesAuditRun: null,
  isLoading: false,
  detailLoading: false,
  statusLoading: false,
  auditLoading: false,
  error: null,
  mutationError: null,
  filters: {
    search: '',
    status: 'all',
  },
  setSearch: vi.fn(),
  setStatus: vi.fn(),
  refetch: vi.fn(),
  loadInstance: vi.fn().mockResolvedValue(true),
  refreshInstancesAudit: vi.fn().mockResolvedValue(true),
  clearSelectedInstance: vi.fn(),
  clearMutationError: vi.fn(),
  createInstance: vi.fn().mockResolvedValue(true),
  updateInstance: vi.fn().mockResolvedValue(true),
  refreshKeycloakStatus: vi.fn().mockResolvedValue(true),
  reconcileKeycloak: vi.fn().mockResolvedValue(true),
  activateInstance: vi.fn().mockResolvedValue(true),
  suspendInstance: vi.fn().mockResolvedValue(true),
  archiveInstance: vi.fn().mockResolvedValue(true),
  ...overrides,
});

describe('InstancesPage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    useInstancesMock.mockReset();
    listMainserverInterfacesMock.mockReset();
    listMainserverInterfacesMock.mockResolvedValue({
      data: {
        entries: [{ instanceId: 'demo', displayName: 'Demo', status: 'missing', config: null }],
      },
    });
  });

  it('shows a page error without labeling every instance as a failed read', async () => {
    listMainserverInterfacesMock.mockRejectedValue(new Error('inventory unavailable'));
    useInstancesMock.mockReturnValue(createInstancesApiState());

    render(<InstancesPage />);

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain(
        'Mainserver-Schnittstellen konnten nicht geladen'
      )
    );
    expect(screen.queryByText('Lesefehler')).toBeNull();
  });

  it('renders the overview table and the Mainserver inventory without an activation shortcut', async () => {
    const setSearch = vi.fn();
    const setStatus = vi.fn();
    const activateInstance = vi.fn();
    const suspendInstance = vi.fn();
    const archiveInstance = vi.fn();
    const refreshInstancesAudit = vi.fn();
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        setSearch,
        setStatus,
        activateInstance,
        suspendInstance,
        archiveInstance,
        refreshInstancesAudit,
      })
    );

    render(<InstancesPage />);

    expect(screen.getByRole('heading', { name: 'Instanzverwaltung' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Instanzliste' })).toBeTruthy();
    expect(screen.getAllByText('Demo').length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Fehlt')).length).toBeGreaterThan(0);
    const hostnameLink = screen.getAllByRole('link', { name: 'demo.studio.example.org' })[0];
    expect(hostnameLink.getAttribute('href')).toBe('https://demo.studio.example.org');
    expect(hostnameLink.getAttribute('target')).toBe('_blank');
    expect(hostnameLink.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByRole('link', { name: 'Instanz anlegen' }).getAttribute('href')).toBe(
      '/admin/instances/new'
    );
    expect(
      screen.getAllByRole('link', { name: 'Demo', exact: true })[0]?.getAttribute('href')
    ).toBe('/admin/instances/demo');
    expect(screen.queryByRole('link', { name: 'Bearbeiten' })).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('Nach Instanz-ID oder Anzeigename suchen'), {
      target: { value: 'alpha' },
    });
    fireEvent.change(screen.getByLabelText('Status'), {
      target: { value: 'active' },
    });
    expect(screen.queryByRole('button', { name: 'Aktivieren' })).toBeNull();
    fireEvent.click(screen.getAllByText('Weitere Aktionen')[0]!);
    fireEvent.click(screen.getAllByRole('button', { name: 'Suspendieren' })[0]!);
    fireEvent.click(screen.getAllByRole('button', { name: 'Archivieren' })[0]!);
    fireEvent.click(screen.getAllByRole('button', { name: 'Gesamt-Audit starten' })[0]!);

    expect(setSearch).toHaveBeenCalledWith('alpha');
    expect(setStatus).toHaveBeenCalledWith('active');
    expect(activateInstance).not.toHaveBeenCalled();
    expect(suspendInstance).toHaveBeenCalledWith('demo');
    expect(archiveInstance).toHaveBeenCalledWith('demo');
    expect(refreshInstancesAudit).toHaveBeenCalledWith();
  });

  it('renders page-level errors and empty state', () => {
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        instances: [],
        error: { status: 403, code: 'forbidden', message: 'forbidden' },
      })
    );

    render(<InstancesPage />);

    expect(screen.getByText('Es sind aktuell keine Instanzen vorhanden.')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain(
      'Keine Berechtigung für die Instanzverwaltung.'
    );
  });

  it('renders audit trigger errors from mutationError', () => {
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        mutationError: { status: 403, code: 'forbidden', message: 'forbidden' },
      })
    );

    render(<InstancesPage />);

    expect(screen.getByRole('alert').textContent).toContain(
      'Keine Berechtigung für die Instanzverwaltung.'
    );
  });

  it('renders the overall audit result when available', () => {
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        instancesAuditRun: {
          generatedAt: '2026-06-10T10:00:00.000Z',
          overallStatus: 'warn',
          summary: {
            totalInstances: 1,
            passedInstances: 0,
            warnedInstances: 1,
            failedInstances: 0,
            skippedInstances: 0,
          },
          checks: [],
          instances: [
            {
              instanceId: 'demo',
              displayName: 'Demo',
              primaryHostname: 'demo.studio.example.org',
              status: 'active',
              overallStatus: 'warn',
              checks: [
                {
                  checkId: 'instance.url.reachable',
                  title: 'Instanz erreichbar',
                  scope: 'instance',
                  status: 'warn',
                  expected: 'HTTP 200',
                  actual: 'HTTP 302',
                  evidenceSource: 'httpProbe',
                  message: 'Probe folgt Redirect.',
                },
              ],
            },
          ],
        },
      })
    );

    render(<InstancesPage />);

    fireEvent.click(screen.getAllByText('Audit')[0]!);
    expect(screen.getAllByText('Audit').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Demo').length).toBeGreaterThan(0);
    expect(screen.getByText('Instanz erreichbar')).toBeTruthy();
    expect(screen.getByText('HTTP 302')).toBeTruthy();
  });
});

describe('Studio tenant deletion confirmation', () => {
  afterEach(cleanup);
  beforeEach(() => {
    listMainserverInterfacesMock.mockResolvedValue({ data: { entries: [] } });
  });
  it('requires the exact target phrase before deleting an archived tenant', async () => {
    const deleteInstance = vi.fn().mockResolvedValue({ deleted: true });
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        instances: [
          {
            instanceId: 'old',
            displayName: 'Old',
            status: 'archived',
            parentDomain: 'example.test',
            primaryHostname: 'old.example.test',
            updatedAt: '2026-11-08T00:00:00.000Z',
          },
        ],
        deleteInstance,
      })
    );
    render(<InstancesPage />);
    fireEvent.click(screen.getAllByText('Weitere Aktionen', { selector: 'summary' })[0]!);
    fireEvent.click(screen.getAllByText('Endgültig löschen')[0]!);
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Mainserver und Keycloak bleiben unverändert');
    const submit = within(dialog).getByRole('button', { name: 'Endgültig löschen' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    const input = within(dialog).getByLabelText('Zur Bestätigung DELETE old eingeben.');
    fireEvent.change(input, { target: { value: 'DELETE other' } });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    expect(deleteInstance).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'DELETE old' } });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(deleteInstance).toHaveBeenCalledWith('old', '2026-11-08T00:00:00.000Z', 'DELETE old')
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('does not offer deletion for active tenants', () => {
    useInstancesMock.mockReturnValue(createInstancesApiState());
    render(<InstancesPage />);
    fireEvent.click(screen.getAllByText('Weitere Aktionen', { selector: 'summary' })[0]!);
    expect(screen.queryByText('Endgültig löschen')).toBeNull();
  });
});
