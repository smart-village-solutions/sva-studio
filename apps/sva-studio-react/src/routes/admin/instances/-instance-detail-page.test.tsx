import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DEFAULT_ACCOUNT_INVITATION_TEMPLATE } from '@sva/core';
import React from 'react';
import { HttpResponse, http, studioMswServer } from 'tooling-testing/msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { InstanceDetailPage, readActionFeedbackClassName } from './-instance-detail-page';

const useInstancesMock = vi.fn();
const realInstances = vi.hoisted(() => ({
  enabled: false,
  refreshSession: vi.fn(async () => undefined),
}));
const { pluginReadinessRefreshMock } = vi.hoisted(() => ({
  pluginReadinessRefreshMock: vi.fn(async () => undefined),
}));

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('../../../hooks/use-instances', async () => {
  const actual = await vi.importActual<typeof import('../../../hooks/use-instances')>(
    '../../../hooks/use-instances'
  );
  return {
    useInstances: () => (realInstances.enabled ? actual.useInstances() : useInstancesMock()),
  };
});
vi.mock('../../../providers/auth-provider', () => ({
  useAuth: () => ({ refreshSession: realInstances.refreshSession }),
}));

vi.mock('../../../hooks/use-plugin-tenant-readiness', () => ({
  usePluginTenantReadiness: () => ({
    items: [],
    isLoading: false,
    activeAction: null,
    error: null,
    refresh: pluginReadinessRefreshMock,
    startRepair: vi.fn(),
  }),
}));

const { mockStudioModuleIamContracts } = vi.hoisted(() => ({
  mockStudioModuleIamContracts: [
    {
      moduleId: 'news',
      namespace: 'news',
      ownerPluginId: 'news',
      descriptionKey: 'plugins.news.description',
      permissionIds: ['news.read'],
      systemRoles: [],
    },
    {
      moduleId: 'events',
      namespace: 'events',
      ownerPluginId: 'events',
      descriptionKey: 'plugins.events.description',
      permissionIds: ['events.read'],
      systemRoles: [],
    },
    {
      moduleId: 'media',
      namespace: 'media',
      ownerPluginId: 'host',
      descriptionKey: 'host.media.description',
      permissionIds: ['media.read'],
      systemRoles: [],
    },
  ],
}));

vi.mock('../../../lib/plugins', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../lib/plugins')>()),
  studioModuleIamContracts: mockStudioModuleIamContracts,
}));

const activateTab = async (name: string) => {
  const tab = screen.getByRole('tab', { name });
  tab.focus();
  fireEvent.mouseDown(tab, { button: 0 });
  fireEvent.click(tab);
  fireEvent.keyDown(tab, { key: 'Enter' });
  await waitFor(() => {
    expect(screen.getByRole('tab', { name }).getAttribute('data-state')).toBe('active');
  });
};

const openDoctor = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Doctor öffnen' }));
  await waitFor(() => {
    expect(screen.getByRole('tab', { name: 'Doctor' }).getAttribute('data-state')).toBe('active');
  });
};

const createSelectedInstance = (overrides: Record<string, unknown> = {}) => ({
  instanceId: 'demo',
  displayName: 'Demo',
  status: 'requested',
  parentDomain: 'studio.example.org',
  primaryHostname: 'demo.studio.example.org',
  realmMode: 'existing',
  authRealm: 'demo',
  authClientId: 'sva-studio-login',
  authClientSecretConfigured: true,
  tenantAdminClient: {
    clientId: 'sva-studio-realm-admin',
    secretConfigured: true,
  },
  hostnames: [],
  assignedModules: [],
  provisioningRuns: [],
  auditEvents: [],
  effectiveAccountInvitationTemplate: {
    ...DEFAULT_ACCOUNT_INVITATION_TEMPLATE,
    revision: 0,
  },
  accountInvitationTemplateSource: 'sva_default',
  serverAccountInvitationTemplateRevision: 0,
  keycloakPreflight: {
    overallStatus: 'ready',
    generatedAt: '2026-01-01T00:00:00.000Z',
    checks: [
      {
        checkKey: 'keycloak_admin_access',
        status: 'ready',
        title: 'Keycloak erreichbar',
        summary: 'Technischer Zugriff ist vorhanden.',
      },
    ],
  },
  keycloakPlan: {
    mode: 'existing',
    overallStatus: 'ready',
    generatedAt: '2026-01-01T00:00:00.000Z',
    driftSummary: 'Kein Drift.',
    steps: [
      {
        stepKey: 'client',
        action: 'noop',
        title: 'Client prüfen',
        summary: 'Keine Änderung erforderlich.',
      },
    ],
  },
  keycloakProvisioningRuns: [],
  tenantAdminBootstrap: {
    username: 'demo-admin',
    email: 'demo@example.org',
    firstName: 'Demo',
    lastName: 'Admin',
  },
  keycloakStatus: {
    realmExists: true,
    clientExists: true,
    tenantAdminClientExists: true,
    tenantAdminExists: true,
    tenantAdminHasSystemAdmin: true,
    redirectUrisMatch: true,
    logoutUrisMatch: true,
    webOriginsMatch: true,
    clientSecretConfigured: true,
    tenantClientSecretReadable: true,
    clientSecretAligned: true,
    tenantAdminClientSecretConfigured: true,
    tenantAdminClientSecretReadable: true,
    tenantAdminClientSecretAligned: true,
    pluginOidcClientsAligned: true,
    runtimeSecretSource: 'tenant',
  },
  latestKeycloakProvisioningRun: {
    id: 'run-1',
    intent: 'provision',
    mode: 'existing',
    overallStatus: 'succeeded',
    driftSummary: 'Kein Drift.',
    requestId: 'req-1',
    steps: [],
  },
  tenantIamStatus: {
    configuration: { status: 'ready', summary: 'Konfiguration ok', source: 'registry' },
    access: { status: 'unknown', summary: 'Noch keine Probe', source: 'access_probe' },
    reconcile: { status: 'degraded', summary: 'Backlog vorhanden', source: 'role_reconcile' },
    overall: { status: 'degraded', summary: 'Eingeschränkt', source: 'role_reconcile' },
  },
  provisioningReadiness: {
    state: 'unknown',
    capabilities: [],
    nextAction: { action: 'instance.tenant-iam.probe', retryClass: 'safe' },
  },
  ...overrides,
});

const createInstancesApiState = (overrides: Record<string, unknown> = {}) => ({
  instances: [],
  selectedInstance: createSelectedInstance(),
  instancesAuditRun: null,
  instanceAuditRun: null,
  isLoading: false,
  detailLoading: false,
  statusLoading: false,
  auditLoading: false,
  error: null,
  mutationError: null as {
    status: number;
    code: string;
    message: string;
    classification?: string;
    recommendedAction?: string;
    requestId?: string;
  } | null,
  filters: {
    search: '',
    status: 'all',
  },
  setSearch: vi.fn(),
  setStatus: vi.fn(),
  refetch: vi.fn(),
  loadInstance: vi.fn().mockResolvedValue(true),
  refreshInstancesAudit: vi.fn().mockResolvedValue(true),
  refreshInstanceAudit: vi.fn().mockResolvedValue(true),
  clearSelectedInstance: vi.fn(),
  clearMutationError: vi.fn(),
  createInstance: vi.fn().mockResolvedValue(true),
  retryTenantProvisioning: vi.fn().mockResolvedValue(true),
  updateInstance: vi.fn().mockResolvedValue(true),
  refreshKeycloakPreflight: vi.fn().mockResolvedValue(true),
  planKeycloakProvisioning: vi.fn().mockResolvedValue(true),
  executeKeycloakProvisioning: vi.fn().mockResolvedValue(true),
  loadKeycloakProvisioningRun: vi.fn().mockResolvedValue(true),
  refreshKeycloakStatus: vi.fn().mockResolvedValue(true),
  probeTenantIamAccess: vi.fn().mockResolvedValue(true),
  reconcileKeycloak: vi.fn().mockResolvedValue(true),
  reconcileTenantIamRoles: vi.fn().mockResolvedValue(true),
  activateInstance: vi.fn().mockResolvedValue(true),
  suspendInstance: vi.fn().mockResolvedValue(true),
  archiveInstance: vi.fn().mockResolvedValue(true),
  seedIamBaseline: vi.fn().mockResolvedValue(true),
  assignModule: vi.fn().mockResolvedValue(true),
  revokeModule: vi.fn().mockResolvedValue(true),
  bootstrapAdminStructure: vi.fn().mockResolvedValue(true),
  ...overrides,
});

describe('InstanceDetailPage', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(['requested', 'active'])(
    'keeps admin-client recovery reachable for %s tenants without the login secret',
    async (status) => {
      const selectedInstance = createSelectedInstance({
        status,
        authClientSecretConfigured: false,
      });
      selectedInstance.keycloakPlan = {
        ...selectedInstance.keycloakPlan,
        fingerprint: 'recovery-plan',
      } as typeof selectedInstance.keycloakPlan;
      const api = createInstancesApiState({ selectedInstance });
      useInstancesMock.mockReturnValue(api);
      render(<InstanceDetailPage instanceId="demo" />);
      if (status === 'active') await openDoctor();
      fireEvent.click(
        screen.getByRole('button', { name: 'Tenant-Admin-Client bereitstellen', hidden: true })
      );
      await waitFor(() =>
        expect(api.executeKeycloakProvisioning).toHaveBeenCalledWith('demo', {
          intent: 'provision_admin_client',
          planFingerprint: 'recovery-plan',
          tenantAdminTemporaryPassword: undefined,
        })
      );
    }
  );

  it('keeps the temporary password across a failed reset and clears it after successful retry', async () => {
    const selectedInstance = createSelectedInstance();
    selectedInstance.keycloakPlan = {
      ...selectedInstance.keycloakPlan,
      fingerprint: 'reset-plan',
    } as typeof selectedInstance.keycloakPlan;
    const api = createInstancesApiState({ selectedInstance });
    api.executeKeycloakProvisioning.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    useInstancesMock.mockReturnValue(api);
    render(<InstanceDetailPage instanceId="demo" />);
    const password = screen.getByLabelText('Temporäres Admin-Passwort') as HTMLInputElement;
    fireEvent.change(password, { target: { value: 'Synthetic-Reset-123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tenant-Admin neu setzen', hidden: true }));
    await waitFor(() => expect(api.executeKeycloakProvisioning).toHaveBeenCalledTimes(1));
    expect(password.value).toBe('Synthetic-Reset-123!');
    await openDoctor();
    expect((screen.getByLabelText('Temporäres Admin-Passwort') as HTMLInputElement).value).toBe(
      'Synthetic-Reset-123!'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tenant-Admin neu setzen', hidden: true }));
    await waitFor(() => expect(api.executeKeycloakProvisioning).toHaveBeenCalledTimes(2));
    expect(api.executeKeycloakProvisioning).toHaveBeenLastCalledWith('demo', {
      intent: 'reset_tenant_admin',
      planFingerprint: 'reset-plan',
      tenantAdminTemporaryPassword: 'Synthetic-Reset-123!',
    });
    await waitFor(() =>
      expect((screen.getByLabelText('Temporäres Admin-Passwort') as HTMLInputElement).value).toBe(
        ''
      )
    );
  });

  beforeEach(() => {
    realInstances.enabled = false;
    useInstancesMock.mockReset();
    pluginReadinessRefreshMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads the detail page, shows the new overview first, and saves configuration changes', async () => {
    const loadInstance = vi.fn().mockResolvedValue(true);
    const updateInstance = vi.fn().mockResolvedValue(true);
    const refreshKeycloakStatus = vi.fn().mockResolvedValue(true);
    const reconcileKeycloak = vi.fn().mockResolvedValue(true);

    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        loadInstance,
        updateInstance,
        refreshKeycloakStatus,
        reconcileKeycloak,
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);

    await waitFor(() => {
      expect(loadInstance).toHaveBeenCalledWith('demo');
    });

    expect(screen.getByRole('tab', { name: 'Betrieb' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Doctor' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Einstellungen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Doctor öffnen' })).toBeTruthy();
    expect(screen.getByText('Doctor erkennt aktuell Handlungsbedarf.')).toBeTruthy();
    expect(screen.queryByText('Betrieb, Doctor und Einstellungen')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Doctor öffnen' }));
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Doctor' }).getAttribute('data-state')).toBe('active')
    );
    for (const summary of screen.getAllByText('Technische Details', { selector: 'summary' }))
      fireEvent.click(summary);

    expect(screen.getByText('Überblick')).toBeTruthy();
    expect(screen.getByText('Empfohlene Maßnahme')).toBeTruthy();
    expect(screen.getByText('Validieren')).toBeTruthy();
    expect(
      screen.getAllByRole('button', { name: 'Keycloak-Status prüfen' }).length
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole('button', { name: 'Keycloak-Status prüfen' })[0]!);
    await waitFor(() => {
      expect(refreshKeycloakStatus).toHaveBeenCalledWith('demo');
      expect(reconcileKeycloak).not.toHaveBeenCalled();
    });

    await activateTab('Einstellungen');

    fireEvent.change(screen.getByLabelText('Anzeigename', { selector: '#detail-display-name' }), {
      target: { value: ' Demo Updated ' },
    });
    fireEvent.change(
      screen.getByLabelText('Parent-Domain', { selector: '#detail-parent-domain' }),
      {
        target: { value: ' studio.example.org ' },
      }
    );
    fireEvent.change(screen.getByLabelText('Auth-Realm', { selector: '#detail-auth-realm' }), {
      target: { value: ' demo-updated ' },
    });
    fireEvent.change(
      screen.getByLabelText('Auth-Client-ID', { selector: '#detail-auth-client-id' }),
      {
        target: { value: ' tenant-client ' },
      }
    );
    fireEvent.change(
      screen.getByLabelText('Auth-Issuer-URL', { selector: '#detail-auth-issuer-url' }),
      {
        target: { value: ' https://issuer.example.org ' },
      }
    );
    fireEvent.change(
      screen.getByLabelText('Tenant-Client-Secret', { selector: '#detail-auth-client-secret' }),
      {
        target: { value: ' test-client-secret ' },
      }
    );
    fireEvent.change(
      screen.getByLabelText('Tenant-Admin-Client-ID', {
        selector: '#detail-tenant-admin-client-id',
      }),
      {
        target: { value: ' tenant-admin-client ' },
      }
    );
    fireEvent.change(
      screen.getByLabelText('Tenant-Admin-Client-Secret', {
        selector: '#detail-tenant-admin-client-secret',
      }),
      {
        target: { value: ' test-admin-client-secret ' },
      }
    );
    fireEvent.change(
      screen.getByLabelText('Admin-Benutzername', { selector: '#detail-admin-username' }),
      {
        target: { value: ' updated-admin ' },
      }
    );
    fireEvent.change(screen.getByLabelText('Weiterleitungsziel für Personen ohne Rollen und Berechtigungen'), {
      target: { value: 'https://portal.example.org/welcome' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Instanz speichern' }));

    await waitFor(() => {
      expect(updateInstance).toHaveBeenCalledWith('demo', {
        displayName: 'Demo Updated',
        rolelessRedirectUrl: 'https://portal.example.org/welcome',
        parentDomain: 'studio.example.org',
        realmMode: 'existing',
        authRealm: 'demo-updated',
        authClientId: 'tenant-client',
        authIssuerUrl: 'https://issuer.example.org',
        authClientSecret: 'test-client-secret',
        tenantAdminClient: {
          clientId: 'tenant-admin-client',
          secret: 'test-admin-client-secret',
        },
        tenantAdminBootstrap: {
          username: 'updated-admin',
          email: 'demo@example.org',
          firstName: 'Demo',
          lastName: 'Admin',
        },
      });
    });

    await waitFor(() => {
      expect(
        (
          screen.getByLabelText('Tenant-Client-Secret', {
            selector: '#detail-auth-client-secret',
          }) as HTMLInputElement
        ).value
      ).toBe('');
      expect(
        (
          screen.getByLabelText('Tenant-Admin-Client-Secret', {
            selector: '#detail-tenant-admin-client-secret',
          }) as HTMLInputElement
        ).value
      ).toBe('');
    });
  });

  it('reconciles tenant IAM roles with the fingerprint confirmed by the successful run', async () => {
    const reconcileTenantIamRoles = vi.fn().mockResolvedValue(true);
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        reconcileTenantIamRoles,
        selectedInstance: createSelectedInstance({
          keycloakPlan: {
            mode: 'existing',
            overallStatus: 'ready',
            fingerprint: 'b'.repeat(64),
            generatedAt: '2026-01-01T00:00:00.000Z',
            driftSummary: 'Kein Drift.',
            steps: [],
          },
          latestKeycloakProvisioningRun: {
            id: 'run-1',
            intent: 'provision',
            mode: 'existing',
            overallStatus: 'succeeded',
            driftSummary: 'Kein Drift.',
            steps: [
              {
                stepKey: 'queued',
                title: 'Eingeplant',
                status: 'done',
                summary: 'Bestätigt',
                details: { confirmedPlanFingerprint: 'a'.repeat(64) },
              },
            ],
          },
          provisioningReadiness: {
            state: 'provisioning_blocked',
            capabilities: [],
            nextAction: { action: 'instance.tenant-iam.reconcile', retryClass: 'safe' },
          },
        }),
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);
    fireEvent.click(screen.getByRole('button', { name: 'Tenant-IAM-Rollen abgleichen' }));

    await waitFor(() =>
      expect(reconcileTenantIamRoles).toHaveBeenCalledWith('demo', {
        planFingerprint: 'a'.repeat(64),
      })
    );
  });

  it.each(['active', 'suspended', 'archived'])(
    'keeps %s instances in operation even with missing evidence',
    (status) => {
      useInstancesMock.mockReturnValue(
        createInstancesApiState({ selectedInstance: createSelectedInstance({ status }) })
      );
      render(<InstanceDetailPage instanceId="demo" />);
      expect(screen.getByRole('tab', { name: 'Betrieb' }).getAttribute('data-state')).toBe(
        'active'
      );
      expect(screen.queryByRole('heading', { name: 'Instanz fertig einrichten' })).toBeNull();
      expect(screen.getByText('Betriebszustand:')).toBeTruthy();
    }
  );

  it('navigates from Doctor to activation without mutating until explicit confirmation', async () => {
    const activateInstance = vi.fn().mockResolvedValue(true);
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        activateInstance,
        selectedInstance: createSelectedInstance({
          status: 'validated',
          updatedAt: '2026-09-27T12:00:00Z',
          provisioningReadiness: {
            state: 'awaiting_activation',
            capabilities: [],
            nextAction: { action: 'instance.status.activate', retryClass: 'never' },
          },
        }),
      })
    );
    render(<InstanceDetailPage instanceId="demo" />);
    await openDoctor();
    expect(screen.queryByRole('heading', { name: 'Instanz fertig einrichten' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Zur Aktivierung' }));
    await waitFor(() => expect(document.activeElement?.id).toBe('instance-current-task'));
    expect(activateInstance).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Aktivieren' }));
    expect(activateInstance).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Aktivieren' })
    );
    await waitFor(() => expect(activateInstance).toHaveBeenCalledOnce());
  });

  it.each(['save', 'reset'] as const)(
    'keeps dirty settings out of a template %s HTTP payload',
    async (operation) => {
      realInstances.enabled = true;
      let snapshot = createSelectedInstance({ status: 'active' });
      let payload: Record<string, unknown> | undefined;
      studioMswServer.use(
        http.get('/api/v1/iam/instances', () => HttpResponse.json({ data: [snapshot] })),
        http.get('/api/v1/iam/instances/demo', () => HttpResponse.json({ data: snapshot })),
        http.get('/api/v1/iam/instances/demo/keycloak/status', () =>
          HttpResponse.json({ data: snapshot.keycloakStatus })
        ),
        http.get('/api/v1/iam/instances/demo/audit', () =>
          HttpResponse.json({ data: { instances: [], checks: [], summary: {} } })
        ),
        http.patch('/api/v1/iam/instances/demo', async ({ request }) => {
          payload = (await request.json()) as Record<string, unknown>;
          snapshot = {
            ...snapshot,
            accountInvitationTemplateSource: operation === 'save' ? 'instance' : 'sva_default',
          };
          return HttpResponse.json({ data: snapshot });
        })
      );
      render(<InstanceDetailPage instanceId="demo" />);
      await screen.findByRole('button', { name: 'Doctor öffnen' });
      await activateTab('Einstellungen');
      fireEvent.change(screen.getByLabelText('Anzeigename'), { target: { value: 'Unsaved name' } });
      fireEvent.change(screen.getByLabelText('Auth-Realm'), { target: { value: 'unsaved-realm' } });
      fireEvent.change(screen.getByLabelText('Tenant-Client-Secret'), {
        target: { value: 'unsaved-secret' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Account-Einladung anpassen' }));
      if (operation === 'reset') {
        vi.stubGlobal(
          'confirm',
          vi.fn(() => true)
        );
        fireEvent.click(screen.getByRole('button', { name: 'Servervorlage verwenden' }));
      } else fireEvent.click(screen.getByRole('button', { name: 'Vorlage speichern' }));
      await waitFor(() => expect(payload).toBeDefined());
      expect(payload).toMatchObject({
        displayName: 'Demo',
        authRealm: 'demo',
        accountInvitationTemplateRevision: 0,
      });
      expect(JSON.stringify(payload)).not.toContain('unsaved');
      expect(payload).not.toHaveProperty('authClientSecret');
      if (operation === 'reset') expect(payload?.accountInvitationTemplate).toBeNull();
      else expect(payload?.accountInvitationTemplate).not.toHaveProperty('revision');
      await screen.findByText('Im Studio gespeichert. Den Synchronisierungsstand zeigt der Keycloak-Abgleich.');
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
      await activateTab('Doctor');
      await activateTab('Einstellungen');
      expect((screen.getByLabelText('Anzeigename') as HTMLInputElement).value).toBe('Unsaved name');
      expect((screen.getByLabelText('Auth-Realm') as HTMLInputElement).value).toBe('unsaved-realm');
      expect((screen.getByLabelText('Tenant-Client-Secret') as HTMLInputElement).value).toBe(
        'unsaved-secret'
      );
      expect(screen.getByText('Ungespeicherte Instanzeinstellungen')).toBeTruthy();
    }
  );

  it.each([
    { status: 409, code: 'conflict' },
    { status: 500, code: 'internal_error' },
    { status: 403, code: 'reauth_required' },
  ])('preserves template draft and error through HTTP $code', async ({ status, code }) => {
    realInstances.enabled = true;
    const snapshot = createSelectedInstance({ status: 'active' });
    studioMswServer.use(
      http.get('/api/v1/iam/instances', () => HttpResponse.json({ data: [snapshot] })),
      http.get('/api/v1/iam/instances/demo', () => HttpResponse.json({ data: snapshot })),
      http.get('/api/v1/iam/instances/demo/keycloak/status', () =>
        HttpResponse.json({ data: snapshot.keycloakStatus })
      ),
      http.get('/api/v1/iam/instances/demo/audit', () =>
        HttpResponse.json({ data: { instances: [], checks: [], summary: {} } })
      ),
      http.patch('/api/v1/iam/instances/demo', () =>
        HttpResponse.json({ error: { code, message: 'private diagnostic' } }, { status })
      )
    );
    render(<InstanceDetailPage instanceId="demo" />);
    await screen.findByRole('button', { name: 'Doctor öffnen' });
    await activateTab('Einstellungen');
    fireEvent.change(screen.getByLabelText('Anzeigename'), { target: { value: 'Unsaved name' } });
    fireEvent.click(screen.getByRole('button', { name: 'Account-Einladung anpassen' }));
    const subject = screen.getByLabelText('Betreff');
    fireEvent.change(subject, { target: { value: 'Draft invitation' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vorlage speichern' }));
    await waitFor(() =>
      expect(
        screen.getByText(
          code === 'conflict'
            ? /Vorlage wurde zwischenzeitlich/
            : /Vorlage konnte nicht gespeichert/
        )
      ).toBeTruthy()
    );
    expect((subject as HTMLInputElement).value).toBe('Draft invitation');
    expect(document.body.textContent).not.toContain('private diagnostic');
    expect((screen.getByLabelText('Anzeigename') as HTMLInputElement).value).toBe('Unsaved name');
  });

  it('saves registry configuration while the optional Keycloak plan is unavailable', async () => {
    const updateInstance = vi.fn().mockResolvedValue(true);
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        updateInstance,
        selectedInstance: createSelectedInstance({ keycloakPlan: undefined }),
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);
    await activateTab('Einstellungen');
    fireEvent.change(screen.getByLabelText('Anzeigename', { selector: '#detail-display-name' }), {
      target: { value: 'Demo ohne Plan' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Instanz speichern' }));

    await waitFor(() =>
      expect(updateInstance).toHaveBeenCalledWith(
        'demo',
        expect.objectContaining({ displayName: 'Demo ohne Plan' })
      )
    );
  });

  it('offers a retry action for a failed automated Kassel create run', async () => {
    const retryTenantProvisioning = vi.fn().mockResolvedValue(true);
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        retryTenantProvisioning,
        selectedInstance: createSelectedInstance({
          status: 'failed',
          provisioningReadiness: {
            state: 'provisioning_blocked',
            capabilities: [],
            nextAction: {
              action: 'instance.provisioning.retry',
              retryClass: 'safe',
              runId: 'create-run-1',
            },
          },
          provisioningRuns: [
            {
              id: 'create-run-1',
              instanceId: 'demo',
              operation: 'create',
              status: 'failed',
              idempotencyKey: 'original-create-key',
              snapshotVersion: '3.0',
              desiredSnapshot: { automationMode: 'kassel-traefik-file' },
              attemptCount: 3,
              nextAttemptAt: '2026-01-01T00:10:00.000Z',
              deadlineAt: '2026-01-01T00:30:00.000Z',
              terminalEvidence: {},
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:10:00.000Z',
            },
          ],
        }),
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Mandanten-Provisionierung erneut starten' })
    );

    await waitFor(() => {
      expect(retryTenantProvisioning).toHaveBeenCalledWith('demo');
      expect(
        screen.getByText('Die Mandanten-Provisionierung wurde erneut gestartet.')
      ).toBeTruthy();
    });
  });

  it('does not expose tenant-admin reset as a parallel cockpit action', async () => {
    useInstancesMock.mockReturnValue(createInstancesApiState());

    render(<InstanceDetailPage instanceId="demo" />);

    fireEvent.click(screen.getByRole('button', { name: 'Doctor öffnen' }));
    expect(screen.getByRole('tab', { name: 'Doctor' }).getAttribute('data-state')).toBe('active');

    expect(screen.queryByRole('button', { name: 'Tenant-Admin neu setzen' })).toBeNull();
  });

  it('shows a visible warning when a provisioning run stays queued without a worker', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(new Date('2026-05-06T12:00:00.000Z').getTime());

    const loadInstance = vi.fn().mockResolvedValue(true);

    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        loadInstance,
        selectedInstance: createSelectedInstance({
          realmMode: 'new',
          latestKeycloakProvisioningRun: {
            id: 'run-queued-1',
            intent: 'provision',
            mode: 'new',
            overallStatus: 'planned',
            driftSummary: 'Provisioning-Auftrag erstellt und für den Worker vorgemerkt.',
            requestId: 'req-queued-1',
            createdAt: '2026-05-06T11:59:00.000Z',
            updatedAt: '2026-05-06T11:59:00.000Z',
            steps: [
              {
                stepKey: 'queued',
                title: 'Provisioning-Auftrag einreihen',
                status: 'pending',
                summary:
                  'Der Auftrag wurde gespeichert und wartet auf die Abarbeitung durch den Provisioning-Worker.',
                details: {},
              },
            ],
          },
          keycloakProvisioningRuns: [
            {
              id: 'run-queued-1',
              intent: 'provision',
              mode: 'new',
              overallStatus: 'planned',
              driftSummary: 'Provisioning-Auftrag erstellt und für den Worker vorgemerkt.',
              requestId: 'req-queued-1',
              createdAt: '2026-05-06T11:59:00.000Z',
              updatedAt: '2026-05-06T11:59:00.000Z',
              steps: [
                {
                  stepKey: 'queued',
                  title: 'Provisioning-Auftrag einreihen',
                  status: 'pending',
                  summary:
                    'Der Auftrag wurde gespeichert und wartet auf die Abarbeitung durch den Provisioning-Worker.',
                  details: {},
                },
              ],
            },
          ],
        }),
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);

    expect(loadInstance).toHaveBeenCalledWith('demo');
    expect(screen.getByRole('button', { name: 'Doctor öffnen' })).toBeTruthy();

    expect(
      screen.getByText(
        'Für diesen Provisioning-Auftrag hat noch kein Worker übernommen. Bitte den Provisioning-Worker prüfen oder lokal starten und den Lauf danach erneut anstoßen.'
      )
    ).toBeTruthy();
  });

  it('does not re-run the audit refresh when detail polling replaces the instance object with the same id', async () => {
    const refreshInstanceAudit = vi.fn().mockResolvedValue(true);
    const loadInstance = vi.fn().mockResolvedValue(true);
    const firstState = createInstancesApiState({
      loadInstance,
      refreshInstanceAudit,
      selectedInstance: createSelectedInstance({ displayName: 'Demo A' }),
    });
    const secondState = createInstancesApiState({
      loadInstance,
      refreshInstanceAudit,
      selectedInstance: createSelectedInstance({ displayName: 'Demo B' }),
    });

    useInstancesMock.mockReturnValueOnce(firstState).mockReturnValue(secondState);

    const view = render(<InstanceDetailPage instanceId="demo" />);

    await waitFor(() => {
      expect(refreshInstanceAudit).toHaveBeenCalledTimes(1);
    });

    view.rerender(<InstanceDetailPage instanceId="demo" />);

    await waitFor(() => {
      expect(loadInstance).toHaveBeenCalledWith('demo');
    });
    expect(refreshInstanceAudit).toHaveBeenCalledTimes(1);
  });

  it('computes transient action feedback classes for visible and fading states', () => {
    expect(readActionFeedbackClassName({ tone: 'success', message: 'ok' }, false)).toContain(
      'opacity-100'
    );
    expect(readActionFeedbackClassName({ tone: 'success', message: 'ok' }, true)).toContain(
      'opacity-0'
    );
    expect(readActionFeedbackClassName({ tone: 'success', message: 'ok' }, false)).toContain(
      'border-emerald-500/40'
    );
    expect(readActionFeedbackClassName({ tone: 'success', message: 'ok' }, false)).toContain(
      'dark:text-emerald-200'
    );
    expect(readActionFeedbackClassName({ tone: 'warning', message: 'warn' }, false)).toContain(
      'border-amber-500/40'
    );
    expect(readActionFeedbackClassName({ tone: 'warning', message: 'warn' }, false)).toContain(
      'dark:text-amber-200'
    );
  });

  it('keeps older runs behind the history tab and shows the mismatch hint there', async () => {
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        selectedInstance: createSelectedInstance({
          status: 'active',
          latestKeycloakProvisioningRun: {
            id: 'run-current',
            intent: 'provision',
            mode: 'existing',
            overallStatus: 'succeeded',
            driftSummary: 'Aktueller Run erfolgreich.',
            requestId: 'req-current',
            steps: [],
          },
          keycloakProvisioningRuns: [
            {
              id: 'run-older',
              intent: 'provision',
              mode: 'existing',
              overallStatus: 'failed',
              driftSummary: 'Älterer Run fehlgeschlagen.',
              requestId: 'req-older',
              steps: [],
            },
          ],
        }),
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);

    expect(screen.queryByText('Älterer Run fehlgeschlagen.')).toBeNull();

    await activateTab('Doctor');

    await waitFor(() => {
      expect(screen.getByText('Technische Historie')).toBeTruthy();
      expect(screen.getByText('Älterer Run fehlgeschlagen.')).toBeTruthy();
      expect(
        screen.getByText(
          'Ältere Fehl-Läufe sind weiterhin sichtbar, repräsentieren aber nicht den aktuellen Hauptzustand.'
        )
      ).toBeTruthy();
    });
  });

  it('keeps the detail page usable when keycloak is unavailable', async () => {
    const loadInstance = vi.fn().mockResolvedValue(true);

    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        mutationError: { status: 502, code: 'keycloak_unavailable', message: 'kaputt' },
        selectedInstance: createSelectedInstance({
          keycloakPreflight: undefined,
          keycloakStatus: undefined,
          latestKeycloakProvisioningRun: undefined,
          keycloakProvisioningRuns: [],
          provisioningReadiness: {
            state: 'provisioning_blocked',
            capabilities: [],
            nextAction: { action: 'instance.readiness.refresh', retryClass: 'safe' },
          },
        }),
        loadInstance,
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);

    await waitFor(() => expect(loadInstance).toHaveBeenCalledWith('demo'));
    loadInstance.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Bereitschaft aktualisieren' }));

    await waitFor(() => {
      expect(loadInstance).toHaveBeenCalledWith('demo');
    });
  });

  it('opens current parent-run diagnostics for the server diagnose action', async () => {
    const loadInstance = vi.fn().mockResolvedValue(true);
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        loadInstance,
        selectedInstance: createSelectedInstance({
          provisioningRuns: [
            {
              id: 'parent-failed',
              operation: 'create',
              status: 'failed',
              idempotencyKey: 'idem-1',
              snapshotVersion: '2.0',
              desiredSnapshot: {},
              attemptCount: 1,
              nextAttemptAt: '2026-01-01T00:00:00.000Z',
              deadlineAt: '2026-01-01T00:30:00.000Z',
              terminalEvidence: {},
              payloadFingerprint: 'fingerprint',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:10:00.000Z',
            },
          ],
          provisioningReadiness: {
            state: 'provisioning_blocked',
            capabilities: [],
            nextAction: { action: 'instance.diagnose', retryClass: 'never' },
          },
        }),
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);
    await waitFor(() => expect(loadInstance).toHaveBeenCalledWith('demo'));
    loadInstance.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Diagnose öffnen' }));

    await waitFor(() => {
      expect(loadInstance).toHaveBeenCalledWith('demo');
      expect(screen.getByRole('tab', { name: 'Doctor' }).getAttribute('data-state')).toBe('active');
      expect(screen.getByText('create')).toBeTruthy();
    });
  });

  it('renders all known modules with derived activation status and public descriptions in the modules tab', async () => {
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        selectedInstance: createSelectedInstance({
          assignedModules: ['news', 'media'],
          moduleIamStatus: undefined,
        }),
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);

    await activateTab('Betrieb');

    expect((await screen.findAllByText('news')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('events').length).toBeGreaterThan(0);
    expect(screen.getAllByText('media').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Nachrichten').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Veranstaltungen').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Mediathek').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Modul entziehen' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Modul zuweisen' })).toHaveLength(1);

    expect(
      screen.getAllByText(
        'Nachrichten mit Bildern und Kategorien veröffentlichen, einen Termin planen oder bei sofortiger Veröffentlichung Push senden.'
      ).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText('Einzelne und wiederkehrende Veranstaltungen mit Ort, Uhrzeit und Angaben zu Eintritt und Barrierefreiheit erfassen.')
        .length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(
        'Bilder und Dokumente hochladen, in mehreren Inhalten verwenden und geschützte Dateien bereitstellen.'
      ).length
    ).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'IAM-Basis neu aufbauen' })).toBeTruthy();
  });

  it('shows action feedback in the overview and clears stale feedback before a later failure', async () => {
    const apiState = createInstancesApiState({
      selectedInstance: createSelectedInstance({
        keycloakPreflight: undefined,
        keycloakStatus: undefined,
        latestKeycloakProvisioningRun: undefined,
        keycloakProvisioningRuns: [],
      }),
    }) as ReturnType<typeof createInstancesApiState> & {
      mutationError: { status: number; code: string; message: string } | null;
    };
    apiState.refreshKeycloakPreflight = vi
      .fn()
      .mockResolvedValue({ overallStatus: 'ready', checks: [] });
    apiState.refreshKeycloakStatus = vi.fn().mockResolvedValue(false);
    apiState.mutationError = null;

    useInstancesMock.mockImplementation(() => apiState);

    render(<InstanceDetailPage instanceId="demo" />);

    await openDoctor();

    for (const summary of screen.getAllByText('Technische Details', { selector: 'summary' }))
      fireEvent.click(summary);
    fireEvent.click(screen.getByRole('button', { name: 'Vorbedingungen prüfen' }));

    await waitFor(() => {
      expect(apiState.refreshKeycloakPreflight).toHaveBeenCalledWith('demo');
      expect(screen.getByText('Vorbedingungen wurden aktualisiert.')).toBeTruthy();
    });

    apiState.mutationError = {
      status: 500,
      code: 'keycloak_unavailable',
      message: 'Status konnte nicht gelesen werden.',
    };

    fireEvent.click(screen.getAllByRole('button', { name: 'Keycloak-Status prüfen' })[0]);

    await waitFor(() => {
      expect(apiState.refreshKeycloakStatus).toHaveBeenCalledWith('demo');
    });
    expect(screen.queryByText('Vorbedingungen wurden aktualisiert.')).toBeNull();
  });

  it('polls the detail data automatically while provisioning steps are still running', async () => {
    vi.useFakeTimers();
    try {
      const loadInstance = vi.fn().mockResolvedValue(true);

      useInstancesMock.mockReturnValue(
        createInstancesApiState({
          loadInstance,
          selectedInstance: createSelectedInstance({
            realmMode: 'new',
            keycloakStatus: undefined,
            latestKeycloakProvisioningRun: {
              id: 'run-running',
              intent: 'provision',
              mode: 'new',
              overallStatus: 'running',
              driftSummary: 'Worker läuft noch.',
              requestId: 'req-running',
              steps: [],
            },
            keycloakProvisioningRuns: [],
          }),
        })
      );

      render(<InstanceDetailPage instanceId="demo" />);
      expect(loadInstance).toHaveBeenCalledWith('demo');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
      });

      expect(loadInstance).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not poll automatically when no provisioning step is running', async () => {
    vi.useFakeTimers();
    try {
      const loadInstance = vi.fn().mockResolvedValue(true);

      useInstancesMock.mockReturnValue(
        createInstancesApiState({
          loadInstance,
          selectedInstance: createSelectedInstance({
            latestKeycloakProvisioningRun: {
              id: 'run-complete',
              intent: 'provision',
              mode: 'existing',
              overallStatus: 'succeeded',
              driftSummary: 'Abgeschlossen.',
              requestId: 'req-complete',
              steps: [],
            },
          }),
        })
      );

      render(<InstanceDetailPage instanceId="demo" />);
      expect(loadInstance).toHaveBeenCalledWith('demo');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(6_000);
      });
      expect(loadInstance).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the active tab during same-instance refreshes', async () => {
    const latestSelection = {
      current: createSelectedInstance({
        latestKeycloakProvisioningRun: {
          id: 'run-running',
          intent: 'provision',
          mode: 'new',
          overallStatus: 'running',
          driftSummary: 'Worker läuft noch.',
          requestId: 'req-running',
          steps: [],
        },
      }),
    };

    useInstancesMock.mockImplementation(() =>
      createInstancesApiState({
        selectedInstance: latestSelection.current,
      })
    );

    const view = render(<InstanceDetailPage instanceId="demo" />);

    await activateTab('Doctor');
    expect(screen.getByRole('tab', { name: 'Doctor' }).getAttribute('data-state')).toBe('active');

    latestSelection.current = createSelectedInstance({
      updatedAt: '2026-01-02T00:00:00.000Z',
      latestKeycloakProvisioningRun: {
        id: 'run-running',
        intent: 'provision',
        mode: 'new',
        overallStatus: 'running',
        driftSummary: 'Worker läuft noch immer.',
        requestId: 'req-running',
        steps: [],
      },
    });

    view.rerender(<InstanceDetailPage instanceId="demo" />);

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Doctor' }).getAttribute('data-state')).toBe('active');
    });
  });

  it('surfaces a missing worker env blocker from the latest provisioning run', () => {
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        selectedInstance: createSelectedInstance({
          latestKeycloakProvisioningRun: {
            id: 'run-failed',
            intent: 'provision',
            mode: 'existing',
            overallStatus: 'failed',
            driftSummary: 'Provisioning wurde mit einem Fehler abgebrochen.',
            requestId: 'req-worker',
            steps: [
              {
                stepKey: 'worker_preflight_snapshot',
                title: 'Vorbedingungen prüfen',
                status: 'failed',
                summary: 'Die Vorbedingungen blockieren die Ausführung.',
                details: {
                  preflight: {
                    checks: [
                      {
                        checkKey: 'keycloak_admin_access',
                        status: 'blocked',
                        title: 'Technischer Keycloak-Zugriff',
                        summary:
                          'Der technische Keycloak-Admin-Client konnte den Ziel-Realm nicht lesen.',
                        details: {
                          error: 'Missing required env: KEYCLOAK_ADMIN_BASE_URL',
                        },
                      },
                    ],
                  },
                },
              },
            ],
          },
          keycloakProvisioningRuns: [],
        }),
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);

    expect(
      screen.getByText(
        'Der Provisioning-Worker kann Keycloak derzeit nicht technisch prüfen. Im laufenden Prozess fehlt KEYCLOAK_ADMIN_BASE_URL.'
      )
    ).toBeTruthy();
  });

  it('marks worker-pending projections as non-live keycloak evidence', () => {
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        selectedInstance: createSelectedInstance({
          keycloakPreflight: {
            overallStatus: 'warning',
            checkedAt: '2026-01-01T00:00:00.000Z',
            checks: [
              {
                checkKey: 'keycloak_admin_access',
                status: 'warning',
                title: 'Technischer Keycloak-Zugriff',
                summary:
                  'Die technische Prüfung wird durch den Provisioning-Worker durchgeführt und ist noch nicht gelaufen.',
                details: {
                  source: 'worker_pending',
                },
              },
            ],
          },
          keycloakPlan: {
            mode: 'existing',
            overallStatus: 'ready',
            generatedAt: '2026-01-01T00:00:00.000Z',
            driftSummary:
              'Keycloak und Registry weisen Drift auf und werden beim nächsten Lauf abgeglichen.',
            steps: [],
          },
          latestKeycloakProvisioningRun: undefined,
          keycloakProvisioningRuns: [],
          provisioningReadiness: {
            state: 'provisioning_waiting',
            capabilities: [],
            nextAction: { action: 'instance.keycloak.execute', retryClass: 'conditional' },
          },
        }),
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);

    expect(
      screen.getByText(
        'Die angezeigten Vorbedingungen und der Keycloak-Status sind derzeit nur eine Registry-basierte Vorabschätzung. Ein echter Live-Abgleich erfolgt erst im Provisioning-Worker.'
      )
    ).toBeTruthy();
  });

  it('renders non-keycloak mutation errors together with runtime diagnostics', () => {
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        mutationError: {
          status: 409,
          code: 'conflict',
          message: 'conflict',
          classification: 'registry_or_provisioning_drift',
          recommendedAction: 'provisioning_pruefen',
          requestId: 'req-instance-9',
        },
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);

    const driftAlert = screen
      .getAllByRole('alert')
      .find((alert) =>
        alert.textContent?.includes(
          'Für diese Instanz liegt ein Registry- oder Provisioning-Drift vor. Bitte Keycloak-Status, Preflight und letzten Run gemeinsam prüfen.'
        )
      );

    expect(driftAlert?.textContent).toContain(
      'Für diese Instanz liegt ein Registry- oder Provisioning-Drift vor. Bitte Keycloak-Status, Preflight und letzten Run gemeinsam prüfen.'
    );
    expect(screen.getByText('Diagnose: Registry- oder Provisioning-Drift')).toBeTruthy();
    expect(screen.getByText('Empfohlene Aktion: Provisioning prüfen')).toBeTruthy();
    expect(screen.getAllByText('Request-ID: req-instance-9').length).toBeGreaterThan(0);
    expect(screen.getByText(/Vorbedingungen zuletzt geprüft: Status ready/i)).toBeTruthy();
    expect(screen.getByText('Letzte Provisioning-Vorschau: Kein Drift.')).toBeTruthy();
    expect(
      screen.getByText('Letzter Keycloak-Run: Request-ID req-1, Status succeeded')
    ).toBeTruthy();
  });

  it('shows new-realm configuration as prepared, disables generated secrets, and avoids blocker lists', async () => {
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        selectedInstance: createSelectedInstance({
          realmMode: 'new',
          authClientSecretConfigured: false,
          tenantAdminClient: {
            clientId: 'sva-studio-realm-admin',
            secretConfigured: false,
          },
          keycloakStatus: undefined,
          keycloakPreflight: undefined,
          keycloakPlan: undefined,
          latestKeycloakProvisioningRun: undefined,
          keycloakProvisioningRuns: [],
          provisioningReadiness: {
            state: 'provisioning_waiting',
            capabilities: [],
            nextAction: { action: 'instance.keycloak.execute', retryClass: 'conditional' },
          },
        }),
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);

    await openDoctor();
    expect(screen.getByRole('button', { name: 'Provisioning ausführen' })).toBeTruthy();

    await activateTab('Einstellungen');

    await waitFor(() => {
      expect(screen.getByText('Nutzer-Datenbank und Clients · demo')).toBeTruthy();
    });
    expect(screen.queryByText('Konkrete Blocker')).toBeNull();

    const tenantClientSecret = screen.getByLabelText('Tenant-Client-Secret', {
      selector: '#detail-auth-client-secret',
    }) as HTMLInputElement;
    expect(tenantClientSecret.disabled).toBe(true);
    expect(tenantClientSecret.placeholder).toBe('Wird beim Provisioning automatisch erzeugt');
    expect(
      screen.getAllByText(
        'Bei neuen Realms wird das Secret beim Provisioning automatisch erzeugt und danach in Studio gespeichert.'
      )
    ).toHaveLength(1);

    const tenantAdminClientSecret = screen.getByLabelText('Tenant-Admin-Client-Secret', {
      selector: '#detail-tenant-admin-client-secret',
    }) as HTMLInputElement;
    expect(tenantAdminClientSecret.disabled).toBe(true);
    expect(tenantAdminClientSecret.placeholder).toBe('Wird beim Provisioning automatisch erzeugt');
  });

  it('renders follow-up module actions separately and loads runs from the history tab on demand', async () => {
    const seedIamBaseline = vi.fn().mockResolvedValue(true);
    const loadKeycloakProvisioningRun = vi.fn().mockResolvedValue(true);
    const assignModule = vi.fn().mockResolvedValue(true);
    const revokeModule = vi.fn().mockResolvedValue(true);
    const bootstrapAdminStructure = vi.fn().mockResolvedValue(true);

    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        seedIamBaseline,
        loadKeycloakProvisioningRun,
        assignModule,
        revokeModule,
        bootstrapAdminStructure,
        selectedInstance: createSelectedInstance({
          assignedModules: ['news'],
          latestKeycloakProvisioningRun: {
            id: 'run-current',
            intent: 'provision',
            mode: 'existing',
            overallStatus: 'succeeded',
            driftSummary: 'Aktueller Run erfolgreich.',
            requestId: 'req-current',
            steps: [],
          },
          keycloakProvisioningRuns: [
            {
              id: 'run-history-1',
              intent: 'reset_tenant_admin',
              mode: 'existing',
              overallStatus: 'failed',
              driftSummary: 'Historischer Fehler',
              requestId: null,
              steps: [
                {
                  stepKey: 'cleanup',
                  title: 'Aufräumen',
                  status: 'failed',
                  summary: 'Abgebrochen',
                },
              ],
            },
          ],
          moduleIamStatus: {
            overall: { status: 'degraded', summary: 'IAM-Basis unvollständig', source: 'registry' },
            modules: [
              {
                moduleId: 'news',
                status: 'blocked',
                summary: 'Berechtigungen fehlen',
                permissionIds: [],
              },
            ],
          },
        }),
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);

    await activateTab('Betrieb');
    expect(screen.getByRole('button', { name: 'IAM-Basis neu aufbauen' })).toBeTruthy();
    expect(screen.getAllByText('news').length).toBeGreaterThan(0);
    expect(
      screen.queryByRole('button', { name: 'Tenant-Admin-Struktur initialisieren' })
    ).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'IAM-Basis neu aufbauen' }));
    await waitFor(() =>
      expect(
        (screen.getAllByRole('button', { name: 'Modul zuweisen' })[0] as HTMLButtonElement).disabled
      ).toBe(false)
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Modul zuweisen' })[0]!);

    await waitFor(() => {
      expect(assignModule).toHaveBeenCalledWith('demo', 'events');
      expect(pluginReadinessRefreshMock).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Modul entziehen' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog', { name: 'Modul wirklich entziehen?' })).getByRole(
        'button',
        { name: 'Modul entziehen' }
      )
    );

    await waitFor(() => {
      expect(revokeModule).toHaveBeenCalledWith('demo', 'news');
      expect(pluginReadinessRefreshMock).toHaveBeenCalledTimes(2);
    });

    expect(seedIamBaseline).toHaveBeenCalledWith('demo');
    expect(bootstrapAdminStructure).not.toHaveBeenCalled();

    await activateTab('Doctor');
    expect(screen.getByText('Historischer Fehler')).toBeTruthy();
    fireEvent.click(screen.getByText('Technische Historie', { selector: 'summary' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Run laden' })[1]);

    await waitFor(() => {
      expect(loadKeycloakProvisioningRun).toHaveBeenCalledWith('demo', 'run-history-1');
    });
  });

  it('renders a loading shell when no matching instance detail is selected', () => {
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        selectedInstance: createSelectedInstance({
          instanceId: 'other-instance',
        }),
      })
    );

    render(<InstanceDetailPage instanceId="demo" />);

    expect(screen.getByText('Inhalte werden geladen ...')).toBeTruthy();
    expect(screen.queryByText('Überblick')).toBeNull();
  });
  it('retains a new secret and the dirty settings draft after a failed settings save', async () => {
    const updateInstance = vi.fn().mockResolvedValue(null);
    useInstancesMock.mockReturnValue(createInstancesApiState({ updateInstance }));
    render(<InstanceDetailPage instanceId="demo" />);
    await activateTab('Einstellungen');
    fireEvent.change(screen.getByLabelText('Anzeigename'), { target: { value: 'Unsaved' } });
    fireEvent.change(screen.getByLabelText('Tenant-Client-Secret'), {
      target: { value: 'new-secret' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Instanz speichern' }));
    await waitFor(() => expect(updateInstance).toHaveBeenCalledOnce());
    expect((screen.getByLabelText('Tenant-Client-Secret') as HTMLInputElement).value).toBe(
      'new-secret'
    );
    expect((screen.getByLabelText('Anzeigename') as HTMLInputElement).value).toBe('Unsaved');
    expect(screen.getByText('Ungespeicherte Instanzeinstellungen')).toBeTruthy();
  });
  it('replaces execution with a fresh plan action after a stale fingerprint response', async () => {
    const planKeycloakProvisioning = vi.fn().mockResolvedValueOnce(null);
    const executeKeycloakProvisioning = vi.fn();
    const staleSelectedInstance = {
      ...createSelectedInstance({
        provisioningReadiness: {
          state: 'provisioning_waiting',
          capabilities: [],
          nextAction: { action: 'instance.keycloak.execute', retryClass: 'conditional' },
        },
      }),
      keycloakPlan: { ...createSelectedInstance().keycloakPlan, fingerprint: 'old-plan' },
    };
    const apiState = createInstancesApiState({
      planKeycloakProvisioning,
      executeKeycloakProvisioning,
      mutationError: { status: 409, code: 'keycloak_plan_fingerprint_stale', message: 'private' },
      selectedInstance: staleSelectedInstance,
    }) as ReturnType<typeof createInstancesApiState> & {
      mutationError: { status: number; code: string; message: string } | null;
    };
    useInstancesMock.mockReturnValue(apiState);
    const { rerender } = render(<InstanceDetailPage instanceId="demo" />);
    expect(screen.queryByRole('button', { name: 'Provisioning ausführen' })).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Tenant-Admin-Client bereitstellen', hidden: true })
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Tenant-Admin neu setzen', hidden: true })
    ).toBeNull();
    expect(screen.getByText(/Der bestätigte Plan ist veraltet/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Provisioning-Vorschau laden' }));
    await waitFor(() => expect(planKeycloakProvisioning).toHaveBeenCalledWith('demo'));
    expect(executeKeycloakProvisioning).not.toHaveBeenCalled();

    apiState.mutationError = { status: 503, code: 'keycloak_unavailable', message: 'private' };
    rerender(<InstanceDetailPage instanceId="demo" />);
    await openDoctor();
    expect(
      screen.queryByRole('button', { name: 'Tenant-Admin-Client bereitstellen', hidden: true })
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Tenant-Admin neu setzen', hidden: true })
    ).toBeNull();

    planKeycloakProvisioning.mockImplementationOnce(async () => {
      staleSelectedInstance.keycloakPlan = {
        ...staleSelectedInstance.keycloakPlan,
        fingerprint: 'new-plan',
      };
      apiState.mutationError = null;
      return staleSelectedInstance.keycloakPlan;
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Provisioning-Vorschau laden', hidden: true })
    );
    await waitFor(() => expect(planKeycloakProvisioning).toHaveBeenCalledTimes(2));
    rerender(<InstanceDetailPage instanceId="demo" />);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Tenant-Admin-Client bereitstellen', hidden: true })
      ).toBeTruthy()
    );
    expect(
      screen.getByRole('button', { name: 'Tenant-Admin neu setzen', hidden: true })
    ).toBeTruthy();
    expect(executeKeycloakProvisioning).not.toHaveBeenCalled();
  });
  it('keeps the real stale-plan HTTP response visible without a success reload', async () => {
    realInstances.enabled = true;
    let detailReads = 0;
    let submitted: Record<string, unknown> | undefined;
    const snapshot = createSelectedInstance({
      keycloakPlan: {
        mode: 'existing',
        overallStatus: 'ready',
        generatedAt: '2026-09-27T12:00:00Z',
        fingerprint: 'a'.repeat(64),
        driftSummary: 'Client anlegen',
        steps: [],
      },
      provisioningReadiness: {
        state: 'provisioning_waiting',
        capabilities: [],
        nextAction: { action: 'instance.keycloak.execute', retryClass: 'conditional' },
      },
    });
    studioMswServer.use(
      http.get('/api/v1/iam/instances', () => HttpResponse.json({ data: [snapshot] })),
      http.get('/api/v1/iam/instances/demo', () => {
        detailReads += 1;
        return HttpResponse.json({ data: snapshot });
      }),
      http.get('/api/v1/iam/instances/demo/keycloak/status', () =>
        HttpResponse.json({ data: snapshot.keycloakStatus })
      ),
      http.get('/api/v1/iam/instances/demo/audit', () => HttpResponse.json({ data: null })),
      http.post('/api/v1/iam/instances/demo/keycloak/execute', async ({ request }) => {
        submitted = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          {
            requestId: 'stale-plan-request',
            error: { code: 'keycloak_plan_fingerprint_stale', message: 'private' },
          },
          { status: 409 }
        );
      })
    );
    render(<InstanceDetailPage instanceId="demo" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Provisioning ausführen' }));
    await screen.findByText(/Der bestätigte Plan ist veraltet/);
    expect(submitted).toMatchObject({ intent: 'provision', planFingerprint: 'a'.repeat(64) });
    expect(detailReads).toBe(1);
    expect(screen.queryByRole('button', { name: 'Provisioning ausführen' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Provisioning-Vorschau laden' })).toBeTruthy();
  });
});
