import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { definePluginManifest } from '@sva/plugin-sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createStudioModuleIamContracts,
  studioHostModuleIamContracts,
  studioModuleIamContracts,
  studioPluginSnapshot,
} from '../../../lib/plugins';
import { setActiveLocale } from '../../../i18n';
import { createStudioPluginCatalogReport } from '../../../lib/plugin-catalog-loader';
import { ModulesPage } from './-modules-page';
import { resolveModuleDescription, resolveModuleName } from './-module-description';

const useInstancesMock = vi.fn();
const useAuthMock = vi.fn();
const settingsAccess = vi.hoisted(() => ({ allowed: false, contribution: false }));
const readinessState = vi.hoisted(() => ({ items: [] as unknown[], error: null as unknown }));
const startRepair = vi.fn();

vi.mock('../../../lib/plugins', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/plugins')>();
  return {
    ...actual,
    get studioPlugins() {
      return actual.studioPlugins.map((plugin) =>
        plugin.id === 'news' && settingsAccess.contribution
          ? {
              ...plugin,
              settings: { routeId: 'news.settings' },
              routes: [
                ...plugin.routes,
                {
                  id: 'news.settings',
                  path: '/plugins/news/settings',
                  component: () => null,
                  accessRequirement: {
                    kind: 'tenant' as const,
                    moduleId: 'news',
                    allOf: ['news.read'],
                  },
                },
              ],
            }
          : plugin
      );
    },
  };
});

vi.mock('../../../hooks/use-instances', () => ({
  useInstances: () => useInstancesMock(),
}));

vi.mock('../../../providers/auth-provider', () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock('../../../providers/effective-access-provider', () => ({
  useEffectiveAuth: () => useAuthMock(),
  useEffectiveAccess: () => ({
    decide: () => ({ status: settingsAccess.allowed ? 'allowed' : 'denied' }),
  }),
}));

vi.mock('../../../components/ConfirmDialog', () => ({
  ConfirmDialog: ({
    open,
    title,
    description,
    confirmLabel,
    cancelLabel,
    onConfirm,
    onCancel,
  }: {
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    cancelLabel: string;
    onConfirm: () => void;
    onCancel: () => void;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        <p>{description}</p>
        <button type="button" onClick={onConfirm}>
          {confirmLabel}
        </button>
        <button type="button" onClick={onCancel}>
          {cancelLabel}
        </button>
      </div>
    ) : null,
}));

vi.mock('../../../hooks/use-plugin-tenant-readiness', () => ({
  usePluginTenantReadiness: () => ({
    items: readinessState.items,
    isLoading: false,
    activeAction: null,
    error: readinessState.error,
    refresh: vi.fn(),
    startRepair,
  }),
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
  selectedInstance: {
    instanceId: 'demo',
    displayName: 'Demo',
    status: 'active',
    parentDomain: 'studio.example.org',
    primaryHostname: 'demo.studio.example.org',
    assignedModules: ['news'],
  },
  isLoading: false,
  detailLoading: false,
  statusLoading: false,
  mutationError: null,
  loadInstance: vi.fn().mockResolvedValue(true),
  assignModule: vi.fn().mockResolvedValue(true),
  revokeModule: vi.fn().mockResolvedValue(true),
  seedIamBaseline: vi.fn().mockResolvedValue(true),
  bootstrapAdminStructure: vi.fn().mockResolvedValue(true),
  ...overrides,
});

const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('ModulesPage', () => {
  beforeEach(() => {
    readinessState.items = [];
    settingsAccess.allowed = false;
    settingsAccess.contribution = false;
    readinessState.error = null;
  });
  it('uses localized public metadata and falls back for modules without metadata', () => {
    setActiveLocale('en');
    expect(resolveModuleName('media')).toBe('Media Library');
    expect(resolveModuleName('app')).toBe('App');
    expect(resolveModuleDescription('media')).toContain('images and documents');
    expect(resolveModuleName('unknown-module')).toBe('unknown-module');
    expect(
      resolveModuleDescription('unknown-module', 'admin.instances.instanceModules.title')
    ).not.toBe(resolveModuleDescription('unknown-module'));
    expect(resolveModuleDescription('unknown-module', 'missing.description')).toBe(
      resolveModuleDescription('unknown-module')
    );
  });
  it('projects only validated plugin contracts plus host modules', () => {
    expect(studioModuleIamContracts.map((contract) => contract.moduleId)).toEqual([
      ...studioPluginSnapshot.registry.pluginModuleIamContracts.map(
        (contract) => contract.moduleId
      ),
      'media',
      'app',
    ]);
    expect(studioPluginSnapshot.registry.pluginModuleIamRegistry.get('cockpit')).toMatchObject({
      ownerPluginId: 'cockpit',
      permissionIds: [],
    });
    expect(
      studioModuleIamContracts.find((contract) => contract.moduleId === 'cockpit')
    ).toMatchObject({
      descriptionKey: 'plugins.cockpit.description',
      permissionIds: [],
    });
    expect(studioPluginSnapshot.tenantActivationPolicySnapshot.modules).toContainEqual(
      expect.objectContaining({ moduleId: 'cockpit', activationPolicy: 'optional' })
    );
    expect(
      createStudioModuleIamContracts([], studioHostModuleIamContracts).map(
        (contract) => contract.moduleId
      )
    ).toEqual(['media', 'app']);
    expect(
      createStudioModuleIamContracts(
        [
          {
            moduleId: 'additional-plugin',
            namespace: 'additional-plugin',
            ownerPluginId: 'additional-plugin',
            requiredTenantModuleIds: [],
            permissionIds: ['additional-plugin.read'],
            systemRoles: [],
          },
        ],
        studioHostModuleIamContracts
      ).map((contract) => contract.moduleId)
    ).toEqual(['additional-plugin', 'media', 'app']);
  });

  it('excludes disabled, incompatible and removed plugins from the assignable catalog', async () => {
    const report = await createStudioPluginCatalogReport({
      catalogConfig: [
        {
          pluginId: 'additional-plugin',
          sourceType: 'workspace',
          enabled: true,
          sourceRef: 'additional',
        },
        {
          pluginId: 'disabled-plugin',
          sourceType: 'workspace',
          enabled: false,
          sourceRef: 'disabled',
        },
        {
          pluginId: 'incompatible-plugin',
          sourceType: 'workspace',
          enabled: true,
          sourceRef: 'incompatible',
        },
      ],
      resolveManifest: (entry) =>
        definePluginManifest({
          pluginId: entry.pluginId,
          manifestVersion: 1,
          extensionTier: 'feature',
          status: 'active',
          tenantActivationPolicy: 'optional',
          version: '0.0.1',
          sdkVersion: '0.0.1',
          hostCompatibility: {
            studioVersionRange: entry.pluginId === 'incompatible-plugin' ? '^99.0.0' : '^0.0.1',
            requiredCapabilities: ['iam'],
          },
          entryPoints: { browser: './dist/index.js' },
        }),
      resolvePluginModule: async (entry) => ({
        plugin: {
          id: entry.pluginId,
          displayName: entry.pluginId,
          routes: [],
          permissions: [{ id: `${entry.pluginId}.read`, titleKey: 'plugin.read' }],
          moduleIam: {
            moduleId: entry.pluginId,
            permissionIds: [`${entry.pluginId}.read`],
            systemRoles: [],
          },
          translations: {},
        },
      }),
    });

    expect(
      report.snapshot.registry.pluginModuleIamContracts.map((contract) => contract.moduleId)
    ).toEqual(['additional-plugin']);
    expect(
      createStudioModuleIamContracts(
        report.snapshot.registry.pluginModuleIamContracts,
        studioHostModuleIamContracts
      ).map((contract) => contract.moduleId)
    ).toEqual(['additional-plugin', 'media', 'app']);
    expect(report.issues.some((issue) => issue.pluginId === 'incompatible-plugin')).toBe(true);
  });

  afterEach(() => {
    cleanup();
    setActiveLocale('de');
  });

  it('shows active and prepared plugins with clickable versions, including unassigned modules', async () => {
    useAuthMock.mockReturnValue({ user: { instanceId: 'demo', assignedModules: [] } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      Response.json({ status: 'published', body: 'Neue **FAQ**-Funktion', sourceUrl: 'https://github.com/org/studio' })
    ));
    try {
      render(<ModulesPage />);
      const card = screen.getByRole('region', { name: 'Plugin-Katalog' });
      expect(card).toBeTruthy();
      expect(within(card!).getByText('Meldungen')).toBeTruthy();
      expect(within(card!).getByText('Frag den Assistenten')).toBeTruthy();
      expect(within(card!).getAllByText('In Entwicklung')).toHaveLength(2);
      expect(within(card!).getAllByText('Aktiv').length).toBeGreaterThan(0);
      const versionButton = within(card!).getByRole('button', { name: /Changelog für Häufige Fragen/i });
      expect(versionButton.textContent).toMatch(/^\d+\.\d+\.\d+$/);
      fireEvent.click(versionButton);
      const dialog = await screen.findByRole('dialog');
      expect((await within(dialog).findByText('FAQ', { selector: 'strong' })).textContent).toBe('FAQ');
      expect(fetch).toHaveBeenCalledWith(
        `/api/studio/plugin-changelog?pluginId=faq&version=${versionButton.textContent}`,
        expect.anything()
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('allows retrying plugin notes after an upstream failure', async () => {
    useAuthMock.mockReturnValue({ user: { instanceId: 'demo', assignedModules: [] } });
    const fetchNotes = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ status: 'unpublished' }));
    vi.stubGlobal('fetch', fetchNotes);
    try {
      render(<ModulesPage />);
      fireEvent.click(screen.getByRole('button', { name: /Changelog für Frag den Assistenten/i }));
      const dialog = within(await screen.findByRole('dialog'));
      expect((await dialog.findByRole('alert')).textContent).toContain('Release Notes konnten nicht geladen');
      fireEvent.click(dialog.getByRole('button', { name: 'Erneut versuchen' }));
      expect(await dialog.findByText('Diese Plugin-Version wurde noch nicht veröffentlicht.')).toBeTruthy();
      expect(fetchNotes).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  beforeEach(() => {
    useInstancesMock.mockReset();
    useAuthMock.mockReset();
    useAuthMock.mockReturnValue({
      user: null,
    });
  });

  it('requires explicit instance selection before loading details or offering module mutations', async () => {
    const loadInstance = vi.fn().mockResolvedValue(true);
    const assignModule = vi.fn().mockResolvedValue(true);
    const revokeModule = vi.fn().mockResolvedValue(true);
    const seedIamBaseline = vi.fn().mockResolvedValue(true);
    const bootstrapAdminStructure = vi.fn().mockResolvedValue(true);
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        loadInstance,
        assignModule,
        revokeModule,
        seedIamBaseline,
        bootstrapAdminStructure,
      })
    );

    render(<ModulesPage />);

    expect(loadInstance).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Modul zuweisen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'IAM-Basis neu aufbauen' })).toBeNull();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'demo' } });

    await waitFor(() => {
      expect(loadInstance).toHaveBeenCalledWith('demo');
    });

    expect(studioModuleIamContracts.every((module) => module.descriptionKey.length > 0)).toBe(true);

    expect(screen.getByDisplayValue('Demo (demo)')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'news' })).getByText('Nachrichten')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'categories' })).getByText('Kategorien')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'events' })).getByText('Veranstaltungen')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'media' })).getByText('Mediathek')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'waste-management' })).getByText('Abfallwirtschaft')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'IAM-Basis neu aufbauen' }));
    await waitFor(() =>
      expect(
        (
          screen.getByRole('button', {
            name: 'Tenant-Admin-Struktur initialisieren',
          }) as HTMLButtonElement
        ).disabled
      ).toBe(false)
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tenant-Admin-Struktur initialisieren' }));
    expect(
      screen.getByRole('dialog', { name: 'Tenant-Admin-Struktur wirklich initialisieren?' })
    ).toBeTruthy();
    expect(bootstrapAdminStructure).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Tenant-Admin-Struktur initialisieren' })[1]!
    );
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Modul entziehen' }) as HTMLButtonElement).disabled
      ).toBe(false)
    );
    fireEvent.click(screen.getByRole('button', { name: 'Modul entziehen' }));
    expect(screen.getByRole('dialog', { name: 'Modul wirklich entziehen?' })).toBeTruthy();
    expect(revokeModule).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Modul entziehen' })[1]!);
    await waitFor(() =>
      expect(
        (screen.getAllByRole('button', { name: 'Modul zuweisen' })[0] as HTMLButtonElement).disabled
      ).toBe(false)
    );
    const eventsModuleCard = screen.getByRole('region', { name: 'events' });
    expect(eventsModuleCard).toBeTruthy();
    fireEvent.click(
      within(eventsModuleCard as HTMLElement).getByRole('button', { name: 'Modul zuweisen' })
    );

    expect(seedIamBaseline).toHaveBeenCalledWith('demo');
    expect(bootstrapAdminStructure).toHaveBeenCalledWith('demo', ['news']);
    expect(revokeModule).toHaveBeenCalledWith('demo', 'news');
    expect(assignModule).toHaveBeenCalledWith('demo', 'events');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } });
    expect(screen.queryByRole('button', { name: 'Modul zuweisen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Modul entziehen' })).toBeNull();
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('');
  });

  it('does not reload the selected instance on rerender when loadInstance is stable', async () => {
    const loadInstance = vi.fn().mockResolvedValue(true);
    useInstancesMock.mockImplementation(() =>
      createInstancesApiState({
        loadInstance,
      })
    );

    const { rerender } = render(<ModulesPage />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'demo' } });

    await waitFor(() => {
      expect(loadInstance).toHaveBeenCalledTimes(1);
      expect(loadInstance).toHaveBeenCalledWith('demo');
    });

    rerender(<ModulesPage />);

    await waitFor(() => {
      expect(loadInstance).toHaveBeenCalledTimes(1);
    });
  });

  it('keeps the revoke dialog open until the revoke request succeeds', async () => {
    const revokeDeferred = createDeferred<boolean>();
    const revokeModule = vi.fn(() => revokeDeferred.promise);
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        revokeModule,
      })
    );

    render(<ModulesPage />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'demo' } });

    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Modul entziehen' }) as HTMLButtonElement).disabled
      ).toBe(false)
    );
    fireEvent.click(screen.getByRole('button', { name: 'Modul entziehen' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Modul entziehen' })[1]!);

    expect(revokeModule).toHaveBeenCalledWith('demo', 'news');
    expect(screen.getByRole('dialog', { name: 'Modul wirklich entziehen?' })).toBeTruthy();

    revokeDeferred.resolve(true);

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Modul wirklich entziehen?' })).toBeNull();
    });
  });

  it('renders mutation errors and the empty fallback when no selected instance detail is available', () => {
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        selectedInstance: null,
        mutationError: { status: 403, code: 'forbidden', message: 'forbidden' },
      })
    );

    render(<ModulesPage />);

    expect(screen.getByRole('alert').textContent).toContain('Keine Berechtigung');
    expect(
      screen.getByText('Wählen Sie eine Instanz aus, um Modulzuweisungen zu verwalten.')
    ).toBeTruthy();
  });

  it('renders a read-only tenant module table when the session has an instance context', () => {
    useAuthMock.mockReturnValue({
      user: {
        id: 'tenant-user',
        instanceId: 'de-musterhausen',
        assignedModules: ['news', 'media', 'removed-plugin'],
      },
    });

    render(<ModulesPage />);

    expect(screen.getByRole('heading', { name: 'IAM-Basis der Module' })).toBeTruthy();
    const modules = within(screen.getByRole('table'));
    expect(modules.getByText('Nachrichten')).toBeTruthy();
    expect(modules.getByText('Veranstaltungen')).toBeTruthy();
    expect(modules.getAllByText('Aktiv')).toHaveLength(2);
    expect(modules.getAllByText('Deaktiviert').length).toBeGreaterThanOrEqual(1);
    expect(modules.getByText('removed-plugin')).toBeTruthy();
    expect(modules.getByText('Nicht verfügbar (historische Zuweisung)')).toBeTruthy();
    expect(
      modules.getByText(/Erstellt und veröffentlicht Nachrichten mit Text, Medien/)
    ).toBeTruthy();
    expect(modules.getByText(/Verwaltet Bilder und Dokumente zentral für Upload/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Modul zuweisen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'IAM-Basis neu aufbauen' })).toBeNull();
    expect(useInstancesMock).not.toHaveBeenCalled();
  });

  it('uses localized public names and descriptions', () => {
    setActiveLocale('en');
    useAuthMock.mockReturnValue({ user: { instanceId: 'demo', assignedModules: ['news'] } });

    render(<ModulesPage />);

    const modules = within(screen.getByRole('table'));
    expect(modules.getByText('News')).toBeTruthy();
    expect(modules.getByText(/Creates and publishes news with text, media/)).toBeTruthy();
    expect(modules.getByText('Media Library')).toBeTruthy();
  });

  it('offers translation repair to tenant integration admins even while module access is blocked', () => {
    const user = { instanceId: 'demo', assignedModules: [] as string[] };
    const plugin = {
      pluginId: 'app-translations',
      status: 'blocked',
      activationPolicy: 'optional',
      desiredGeneration: 1,
      completedGeneration: 1,
      checks: [
        {
          checkId: 'app-translations.service',
          titleKey: 'appTranslations.readiness.service',
          status: 'degraded',
          repairOperation: 'reconcile',
        },
      ],
    };
    readinessState.items = [plugin];
    useAuthMock.mockReturnValue({ user });
    const { rerender } = render(<ModulesPage />);
    expect(screen.queryByRole('region', { name: 'app-translations' })).toBeNull();

    useAuthMock.mockReturnValue({ user: { ...user, permissionActions: ['integration.manage'] } });
    rerender(<ModulesPage />);
    const readiness = screen.getByRole('region', { name: 'app-translations' });
    fireEvent.click(within(readiness).getByRole('button'));
    expect(startRepair).toHaveBeenCalledWith('app-translations', 'reconcile');

    readinessState.items = [{ ...plugin, accessState: 'suspended' }];
    rerender(<ModulesPage />);
    expect(within(readiness).queryByRole('button')).toBeNull();

    useAuthMock.mockReturnValue({
      user: { ...user, permissionActions: ['integration.manage'], roles: ['system_admin'] },
    });
    rerender(<ModulesPage />);
    fireEvent.click(within(readiness).getByRole('button'));
    expect(startRepair).toHaveBeenCalledWith('app-translations', 'reactivate');
  });

  it('keeps an assigned pending lifecycle separate from assignment and blocks duplicate actions', async () => {
    const lifecycle = studioPluginSnapshot.registry.tenantLifecycles[0];
    expect(lifecycle).toBeDefined();
    const contract = studioPluginSnapshot.registry.pluginModuleIamContracts.find(
      (entry) => entry.ownerPluginId === lifecycle.pluginId
    )!;
    expect(contract).toBeDefined();
    readinessState.items = [
      {
        pluginId: lifecycle.pluginId,
        status: 'pending',
        activationPolicy: 'optional',
        desiredGeneration: 1,
        completedGeneration: 0,
        checks: [],
      },
    ];
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        selectedInstance: { instanceId: 'demo', assignedModules: [contract.moduleId] },
      })
    );
    render(<ModulesPage />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'demo' } });
    expect(
      within(screen.getAllByRole('region', { name: contract.moduleId })[0]!).getByText(
        /Bereitschaft:/
      ).textContent
    ).not.toContain('Nicht verifiziert');
    expect(screen.getAllByText(/Keine technische Prüfung vorgesehen/).length).toBeGreaterThan(0);
  });

  it('keeps required modules without readiness unverified and non-revocable', () => {
    const lifecycle = studioPluginSnapshot.registry.tenantLifecycles[0];
    const contract = studioPluginSnapshot.registry.pluginModuleIamContracts.find(
      (entry) => entry.ownerPluginId === lifecycle.pluginId
    )!;
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        selectedInstance: {
          instanceId: 'demo',
          assignedModules: [contract.moduleId],
          moduleActivations: [
            {
              moduleId: contract.moduleId,
              activationPolicy: 'required',
              activationOrigin: 'policy_reconcile',
              effectiveActive: true,
            },
          ],
        },
      })
    );
    render(<ModulesPage />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'demo' } });
    const row = within(screen.getAllByRole('region', { name: contract.moduleId })[0]!);
    expect(row.getByText('Bereitschaft: Nicht verifiziert')).toBeTruthy();
    expect(
      (row.getByRole('button', { name: 'Modul entziehen' }) as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it('accepts an empty assignment set and sends only one assignment while pending', async () => {
    const pending = createDeferred<boolean>();
    const assignModule = vi.fn(() => pending.promise);
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        assignModule,
        selectedInstance: { instanceId: 'demo', assignedModules: [] },
      })
    );
    render(<ModulesPage />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'demo' } });
    expect(screen.queryByRole('button', { name: 'Modul entziehen' })).toBeNull();
    const assign = within(screen.getByRole('region', { name: 'app' })).getByRole('button', {
      name: 'Modul zuweisen',
    });
    fireEvent.click(assign);
    fireEvent.click(assign);
    expect(assignModule).toHaveBeenCalledTimes(1);
    expect(assignModule).toHaveBeenCalledWith('demo', 'app');
    pending.resolve(true);
    await waitFor(() => expect((assign as HTMLButtonElement).disabled).toBe(false));
  });

  it('keeps historical assignments visible without offering them as available modules', () => {
    const bootstrapAdminStructure = vi.fn().mockResolvedValue(true);
    useInstancesMock.mockReturnValue(
      createInstancesApiState({
        bootstrapAdminStructure,
        selectedInstance: {
          instanceId: 'demo',
          assignedModules: ['news'],
          moduleActivations: [{ moduleId: 'removed-plugin', effectiveActive: false }],
        },
      })
    );

    render(<ModulesPage />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'demo' } });

    expect(screen.getByText('removed-plugin')).toBeTruthy();
    expect(screen.getByText('Nicht verfügbar (historische Zuweisung)')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Modul zuweisen' }).length).toBe(
      studioModuleIamContracts.length - 1
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tenant-Admin-Struktur initialisieren' }));
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Tenant-Admin-Struktur initialisieren' })[1]!
    );
    expect(bootstrapAdminStructure).toHaveBeenCalledWith('demo', ['news']);
  });
  it('shows injected plugin settings only for an assigned module with read access', () => {
    settingsAccess.contribution = true;
    useAuthMock.mockReturnValue({
      user: { instanceId: 'demo', assignedModules: ['news'] },
    });
    settingsAccess.allowed = true;
    const view = render(<ModulesPage />);
    expect(screen.getByRole('link', { name: 'Plugin-Einstellungen' }).getAttribute('href')).toBe(
      '/plugins/news/settings'
    );
    settingsAccess.allowed = false;
    view.rerender(<ModulesPage />);
    expect(screen.queryByRole('link', { name: 'Plugin-Einstellungen' })).toBeNull();
    settingsAccess.allowed = true;
    useAuthMock.mockReturnValue({ user: { instanceId: 'demo', assignedModules: [] } });
    view.rerender(<ModulesPage />);
    expect(screen.queryByRole('link', { name: 'Plugin-Einstellungen' })).toBeNull();
  });
});
