import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { definePluginManifest } from '@sva/plugin-sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createStudioModuleIamContracts,
  studioHostModuleIamContracts,
  studioModuleIamContracts,
  studioPluginCatalog,
  studioPluginSnapshot,
} from '../../../lib/plugins';
import { setActiveLocale } from '../../../i18n';
import { createStudioPluginCatalogReport } from '../../../lib/plugin-catalog-loader';
import type { PackageSearch } from '@sva/routing/route-search';
import { ModulesPage as StudioModulesPage } from './-modules-page';
import { PackageDetail } from './-package-detail';
import { resolveModuleDescription, resolveModuleName } from './-module-description';
import { SearchReferencesSettings } from './-search-references-settings';

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: ({
    to,
    params,
    children,
  }: {
    to: string;
    params?: { packageId: string };
    children: React.ReactNode;
  }) => <a href={to.replace('$packageId', params?.packageId ?? '')}>{children}</a>,
}));

const ModulesPage = () => {
  const [search, setSearch] = useState<PackageSearch>({});
  return <StudioModulesPage search={search} onSearch={setSearch} />;
};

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

  it('groups roadmap entries and plugins in development under Geplant', () => {
    useAuthMock.mockReturnValue({ user: { instanceId: 'demo', assignedModules: [] } });
    render(<ModulesPage />);
    expect(screen.getByRole('heading', { name: 'Redaktion und Inhalte' })).toBeTruthy();
    const searchLink = screen.getByRole('link', { name: 'Suche' });
    expect(searchLink.getAttribute('href')).toBe('/modules/search');
    const searchMetadata = searchLink.closest('li')?.querySelectorAll('dd');
    const searchVersion = studioPluginCatalog.find(({ pluginId }) => pluginId === 'search')
      ?.manifest.version;
    expect(Array.from(searchMetadata ?? [], ({ textContent }) => textContent)).toEqual(
      expect.arrayContaining(['Smart Village Solutions SVS GmbH', searchVersion])
    );
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Geplant' }));
    expect(screen.getByRole('status').textContent).toContain('54');
    expect(screen.getAllByRole('link')).toHaveLength(54);
    expect(screen.getByRole('link', { name: resolveModuleName('assistant') })).toBeTruthy();
    expect(screen.getByRole('link', { name: resolveModuleName('notifications') })).toBeTruthy();
    expect(screen.getByText(/Bilder zu einer Galerie zusammenstellen/)).toBeTruthy();
    const issueReportingMetadata = screen
      .getByRole('link', { name: 'Mängelmelder (mit Schnittstelle)' })
      .closest('li')
      ?.querySelectorAll('dd');
    expect(Array.from(issueReportingMetadata ?? [], ({ textContent }) => textContent)).toEqual([
      'TSA Public Service GmbH',
    ]);
    expect(
      screen.getByRole('link', { name: 'Mängelmelder (einfach)' }).closest('li')?.textContent
    ).toContain('Smart Village Solutions SVS GmbH');
    fireEvent.click(screen.getByRole('button', { name: 'Tabelle' }));
    const table = within(screen.getByRole('table'));
    expect(table.getAllByRole('row')).toHaveLength(55);
    expect(table.getByRole('link', { name: 'Bilderslider' })).toBeTruthy();
    expect(table.queryByText(/Bilder zu einer Galerie zusammenstellen/)).toBeNull();
    expect(table.queryByRole('columnheader', { name: 'Beschreibung' })).toBeNull();
    expect(table.queryByRole('columnheader', { name: 'Instanzzuordnung' })).toBeNull();
  });

  it('shows the short description in the catalog and the full description on the detail page', () => {
    useAuthMock.mockReturnValue({ user: { instanceId: 'demo', assignedModules: [] } });
    const { rerender } = render(<ModulesPage />);
    const tourCard = screen.getByRole('link', { name: 'Touren' }).closest('li');
    expect(tourCard?.textContent).toContain('Freizeit- und Tourismustouren anlegen');
    expect(tourCard?.textContent).not.toContain('Legen Sie Touren an');

    rerender(<PackageDetail packageId="tours" search={{}} tab="overview" onTab={vi.fn()} />);
    expect(
      screen.getByText(/Legen Sie Touren an und bearbeiten Sie Verlauf und Stationen/)
    ).toBeTruthy();
  });

  it('loads the delivered version in its detail tab and allows retry after an upstream failure', async () => {
    useAuthMock.mockReturnValue({ user: { instanceId: 'demo', assignedModules: [] } });
    const fetchNotes = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ status: 'unpublished' }));
    vi.stubGlobal('fetch', fetchNotes);
    try {
      render(<PackageDetail packageId="assistant" search={{}} tab="versions" onTab={vi.fn()} />);
      const panel = within(screen.getByRole('tabpanel'));
      expect((await panel.findByRole('alert')).textContent).toContain(
        'Release Notes konnten nicht geladen'
      );
      fireEvent.click(panel.getByRole('button', { name: 'Erneut versuchen' }));
      expect(
        await panel.findByText('Diese Plugin-Version wurde noch nicht veröffentlicht.')
      ).toBeTruthy();
      expect(fetchNotes).toHaveBeenCalledTimes(2);
      expect(fetchNotes).toHaveBeenCalledWith(
        expect.stringMatching(
          /^\/api\/studio\/plugin-changelog\?pluginId=assistant&version=\d+\.\d+\.\d+$/u
        ),
        expect.anything()
      );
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
    fireEvent.change(screen.getByRole('combobox', { name: 'Instanz auswählen' }), {
      target: { value: 'demo' },
    });

    await waitFor(() => {
      expect(loadInstance).toHaveBeenCalledWith('demo');
    });

    expect(studioModuleIamContracts.every((module) => module.descriptionKey.length > 0)).toBe(true);

    expect(screen.getByDisplayValue('Demo (demo)')).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'news' })).getByText('Nachrichten')
    ).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'categories' })).getByText('Kategorien')
    ).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'events' })).getByText('Veranstaltungen')
    ).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'media' })).getByText('Mediathek')
    ).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'waste-management' })).getByText('Abfallwirtschaft')
    ).toBeTruthy();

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
    fireEvent.change(screen.getByRole('combobox', { name: 'Instanz auswählen' }), {
      target: { value: '' },
    });
    expect(screen.queryByRole('button', { name: 'Modul zuweisen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Modul entziehen' })).toBeNull();
    expect(
      (screen.getByRole('combobox', { name: 'Instanz auswählen' }) as HTMLSelectElement).value
    ).toBe('');
  });

  it('does not reload the selected instance on rerender when loadInstance is stable', async () => {
    const loadInstance = vi.fn().mockResolvedValue(true);
    useInstancesMock.mockImplementation(() =>
      createInstancesApiState({
        loadInstance,
      })
    );

    const { rerender } = render(<ModulesPage />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Instanz auswählen' }), {
      target: { value: 'demo' },
    });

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
    fireEvent.change(screen.getByRole('combobox', { name: 'Instanz auswählen' }), {
      target: { value: 'demo' },
    });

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

  it('shows and filters the three package statuses without offering tenant mutations', () => {
    useAuthMock.mockReturnValue({
      user: {
        id: 'tenant-user',
        instanceId: 'de-musterhausen',
        assignedModules: ['news', 'media', 'removed-plugin'],
      },
    });

    render(<ModulesPage />);
    expect(screen.getByRole('heading', { name: 'Packages' })).toBeTruthy();
    const statusFilter = within(screen.getByRole('group', { name: 'Status' }));
    expect(statusFilter.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Geplant',
      'Verfügbar',
      'Aktiv',
    ]);
    const newsCard = screen.getByRole('link', { name: resolveModuleName('news') }).closest('li');
    expect(newsCard?.textContent).toContain('Aktiv');
    expect(
      screen.getByRole('link', { name: 'Benutzer und Rollen' }).closest('li')?.textContent
    ).toContain('Aktiv');
    expect(screen.getByText('removed-plugin')).toBeTruthy();
    expect(screen.getByText('Nicht verfügbar (historische Zuweisung)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Modul zuweisen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'IAM-Basis neu aufbauen' })).toBeNull();
    expect(useInstancesMock).not.toHaveBeenCalled();

    fireEvent.click(statusFilter.getByRole('button', { name: 'Aktiv' }));
    expect(screen.getByRole('link', { name: resolveModuleName('news') })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Benutzer und Rollen' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: resolveModuleName('events') })).toBeNull();

    fireEvent.click(statusFilter.getByRole('button', { name: 'Verfügbar' }));
    expect(screen.getByRole('link', { name: resolveModuleName('events') })).toBeTruthy();
    expect(screen.queryByRole('link', { name: resolveModuleName('news') })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Benutzer und Rollen' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tabelle' }));
    const table = within(screen.getByRole('table'));
    expect(table.getByRole('columnheader', { name: 'Status' })).toBeTruthy();
    expect(table.queryByRole('columnheader', { name: 'Instanzzuordnung' })).toBeNull();
  });

  it('uses localized public names and descriptions', () => {
    setActiveLocale('en');
    useAuthMock.mockReturnValue({ user: { instanceId: 'demo', assignedModules: ['news'] } });
    render(<ModulesPage />);
    expect(screen.getByRole('link', { name: 'News' })).toBeTruthy();
    expect(screen.getByText(/Publish news with images and categories/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Media Library' })).toBeTruthy();
  });

  it('keeps the tenant catalog free of operational cards even for integration admins', () => {
    readinessState.items = [{ pluginId: 'app-translations', status: 'ready' }];
    useAuthMock.mockReturnValue({
      user: { instanceId: 'demo', assignedModules: [], permissionActions: ['integration.manage'] },
    });
    render(<ModulesPage />);

    expect(
      screen.getByRole('link', { name: resolveModuleName('app-translations') }).getAttribute('href')
    ).toBe('/modules/app-translations');
    expect(screen.queryByRole('heading', { name: 'Plugin-Betriebsbereitschaft' })).toBeNull();
  });

  it('lets integration admins repair a blocked translation package from its settings', () => {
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
    readinessState.items = [plugin, { ...plugin, pluginId: 'another-plugin' }];
    const packageName = resolveModuleName('app-translations');
    const onTab = vi.fn();
    const detail = (
      <PackageDetail packageId="app-translations" search={{}} tab="settings" onTab={onTab} />
    );
    useAuthMock.mockReturnValue({ user });
    const { rerender } = render(detail);
    expect(screen.queryByRole('tab', { name: 'Einstellungen' })).toBeNull();

    useAuthMock.mockReturnValue({ user: { ...user, permissionActions: ['integration.manage'] } });
    rerender(<PackageDetail {...detail.props} tab="overview" />);
    expect(screen.getByRole('tab', { name: 'Einstellungen' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Betriebsbereitschaft' })).toBeNull();

    rerender(<PackageDetail {...detail.props} />);
    expect(screen.getByRole('heading', { name: 'Betriebsbereitschaft' })).toBeTruthy();
    const readiness = screen.getByRole('region', { name: packageName });
    expect(screen.getAllByRole('region', { name: packageName })).toHaveLength(1);
    expect(screen.queryByRole('region', { name: 'another-plugin' })).toBeNull();
    fireEvent.click(within(readiness).getByRole('button'));
    expect(startRepair).toHaveBeenCalledWith('app-translations', 'reconcile');

    readinessState.items = [{ ...plugin, accessState: 'suspended' }];
    rerender(<PackageDetail {...detail.props} />);
    expect(within(readiness).queryByRole('button')).toBeNull();

    useAuthMock.mockReturnValue({
      user: { ...user, permissionActions: ['integration.manage'], roles: ['system_admin'] },
    });
    rerender(<PackageDetail {...detail.props} />);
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
    fireEvent.change(screen.getByRole('combobox', { name: 'Instanz auswählen' }), {
      target: { value: 'demo' },
    });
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
    fireEvent.change(screen.getByRole('combobox', { name: 'Instanz auswählen' }), {
      target: { value: 'demo' },
    });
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
    fireEvent.change(screen.getByRole('combobox', { name: 'Instanz auswählen' }), {
      target: { value: 'demo' },
    });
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
    fireEvent.change(screen.getByRole('combobox', { name: 'Instanz auswählen' }), {
      target: { value: 'demo' },
    });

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
  it('shows contributed settings only for an assigned package with read access', () => {
    settingsAccess.contribution = true;
    useAuthMock.mockReturnValue({ user: { instanceId: 'demo', assignedModules: ['news'] } });
    settingsAccess.allowed = true;
    const detail = <PackageDetail packageId="news" search={{}} tab="settings" onTab={vi.fn()} />;
    const view = render(detail);
    expect(
      screen.getByRole('link', { name: 'Package-Einstellungen öffnen' }).getAttribute('href')
    ).toBe('/plugins/news/settings');
    settingsAccess.allowed = false;
    view.rerender(<PackageDetail {...detail.props} />);
    expect(screen.queryByRole('tab', { name: 'Einstellungen' })).toBeNull();
    settingsAccess.allowed = true;
    useAuthMock.mockReturnValue({ user: { instanceId: 'demo', assignedModules: [] } });
    view.rerender(<PackageDetail {...detail.props} />);
    expect(screen.queryByRole('tab', { name: 'Einstellungen' })).toBeNull();
  });

  it('publishes a curated search reference from the Search settings tab', async () => {
    settingsAccess.allowed = true;
    useAuthMock.mockReturnValue({ user: { instanceId: 'demo', assignedModules: ['search'] } });
    const fields = {
      id: '51281c4f-5509-41b6-ad2a-b91efadca5d7',
      revision: 1,
      title: 'Bürgerbüro',
      keywords: ['Ausweis', 'Termin vereinbaren'],
      description: 'Sprechstunde buchen',
      url: 'https://town.example/termin',
    };
    const firstSave = createDeferred<Response>();
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ items: [], configured: true }))
      .mockReturnValueOnce(firstSave.promise)
      .mockResolvedValueOnce(Response.json({ id: fields.id, revision: fields.revision }))
      .mockResolvedValueOnce(
        Response.json({
          items: [{ ...fields, status: 'published', indexing: 'pending' }],
          configured: true,
        })
      );
    vi.stubGlobal('fetch', request);
    try {
      render(<PackageDetail packageId="search" search={{}} tab="settings" onTab={vi.fn()} />);
      const panel = within(screen.getByRole('tabpanel'));
      fireEvent.click(await panel.findByRole('button', { name: 'Suchverweis anlegen' }));
      fireEvent.change(panel.getByLabelText('Titel'), { target: { value: fields.title } });
      fireEvent.change(panel.getByLabelText(/Suchbegriffe/), {
        target: { value: fields.keywords.join('\n') },
      });
      fireEvent.change(panel.getByLabelText('Kurzbeschreibung'), {
        target: { value: fields.description },
      });
      fireEvent.change(panel.getByLabelText('HTTPS-Link'), { target: { value: fields.url } });
      fireEvent.click(panel.getByRole('button', { name: 'Veröffentlichen' }));
      expect(panel.getByLabelText('Titel').closest('fieldset')?.disabled).toBe(true);
      firstSave.reject(new Error('connection lost'));
      expect((await panel.findByRole('alert')).textContent).toContain(
        'Die Änderung konnte nicht gespeichert werden.'
      );
      expect(panel.getByLabelText('Titel').closest('fieldset')?.disabled).toBe(false);
      fireEvent.click(panel.getByRole('button', { name: 'Veröffentlichen' }));
      expect(await panel.findByRole('link', { name: fields.title })).toBeTruthy();
      const createId = request.mock.calls[1]?.[1].headers['Idempotency-Key'];
      expect(createId).toMatch(/^[a-f0-9-]{36}$/u);
      expect(request.mock.calls[2]?.[1].headers['Idempotency-Key']).toBe(createId);
      expect(request).toHaveBeenCalledWith(
        '/api/v1/plugins/search/references',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'Idempotency-Key': createId,
          },
          body: JSON.stringify({
            title: fields.title,
            keywords: fields.keywords,
            description: fields.description,
            url: fields.url,
            action: 'published',
          }),
        })
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shows the purpose first and omits settings and versions on a planned detail', () => {
    useAuthMock.mockReturnValue({ user: { instanceId: 'demo', assignedModules: [] } });
    render(
      <PackageDetail
        packageId="preview-23"
        search={{ scope: 'planned' }}
        tab="versions"
        onTab={vi.fn()}
      />
    );
    expect(screen.getByRole('heading', { name: 'Mängelmelder (mit Schnittstelle)' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Übersicht', selected: true })).toBeTruthy();
    expect(screen.getByText(/Open311-Schnittstelle/)).toBeTruthy();
    expect(screen.getByText('TSA Public Service GmbH')).toBeTruthy();
    expect(screen.getByText('Geplant', { selector: 'dd' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Versionen' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Einstellungen' })).toBeNull();
  });

  it('uses the selected instance for the detail status of a platform admin', async () => {
    useAuthMock.mockReturnValue({ user: { roles: ['instance_registry_admin'] } });
    const fetchInstance = vi
      .fn()
      .mockResolvedValue(
        Response.json({ data: { instanceId: 'demo', assignedModules: ['news'] } })
      );
    vi.stubGlobal('fetch', fetchInstance);
    try {
      render(
        <PackageDetail
          packageId="news"
          search={{ instance: 'demo' }}
          tab="overview"
          onTab={vi.fn()}
        />
      );
      expect(await screen.findByText('Aktiv', { selector: 'dd' })).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Search reference settings', () => {
  const entry = {
    id: '51281c4f-5509-41b6-ad2a-b91efadca5d7',
    revision: 3,
    title: 'Bürgerbüro',
    keywords: ['Ausweis'],
    description: 'Sprechstunde buchen',
    url: 'https://town.example/termin',
    status: 'published',
    indexing: 'ready',
  };

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lets a reader retry loading and append the next page without offering updates', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ items: [entry], configured: true, next: entry.id }))
      .mockResolvedValueOnce(
        Response.json({
          items: [{ ...entry, id: '51281c4f-5509-41b6-ad2a-b91efadca5d8', title: 'Rathaus' }],
          configured: true,
        })
      );
    vi.stubGlobal('fetch', request);
    render(<SearchReferencesSettings canManage={false} />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'konnten nicht geladen werden'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' }));
    expect(await screen.findByRole('link', { name: entry.title })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Bearbeiten|Zurücknehmen|anlegen/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Weitere Suchverweise laden' }));
    expect(await screen.findByRole('link', { name: 'Rathaus' })).toBeTruthy();
    expect(screen.getByRole('link', { name: entry.title })).toBeTruthy();
    expect(request).toHaveBeenLastCalledWith(
      `/api/v1/plugins/search/references?after=${entry.id}`,
      expect.any(Object)
    );
  });

  it('lets an operator cancel withdrawal and retry cleanup of a withdrawn reference', async () => {
    const withdrawn = { ...entry, status: 'withdrawn', indexing: 'failed' };
    const updated = { ...withdrawn, title: 'Neues Bürgerbüro', revision: 4 };
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ items: [withdrawn], configured: false }))
      .mockResolvedValueOnce(new Response(null, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ items: [updated], configured: false }))
      .mockResolvedValueOnce(Response.json({ id: entry.id, revision: 5 }))
      .mockResolvedValueOnce(
        Response.json({ items: [{ ...updated, revision: 5, indexing: 'none' }], configured: false })
      );
    vi.stubGlobal('fetch', request);
    render(<SearchReferencesSettings canManage />);

    const withdrawLabel = { name: `${entry.title} zurücknehmen` };
    fireEvent.click(await screen.findByRole('button', withdrawLabel));
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(request).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', withdrawLabel));
    fireEvent.click(screen.getByRole('button', { name: 'Zurücknehmen' }));
    expect((await screen.findByRole('alert')).textContent).toContain('inzwischen geändert');
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' }));
    const updatedWithdrawLabel = { name: `${updated.title} zurücknehmen` };
    fireEvent.click(await screen.findByRole('button', updatedWithdrawLabel));
    fireEvent.click(screen.getByRole('button', { name: 'Zurücknehmen' }));
    await screen.findByText('Der Verweis wurde aus der Studiosuche zurückgenommen.');
    await waitFor(() => expect(screen.queryByRole('button', updatedWithdrawLabel)).toBeNull());
    expect(request).toHaveBeenCalledWith(
      '/api/v1/plugins/search/references',
      expect.objectContaining({
        body: JSON.stringify({
          action: 'withdrawn',
          identity: { id: entry.id, revision: updated.revision },
        }),
      })
    );
  });

  it('validates a changed URL before saving an existing published reference', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ items: [entry], configured: true }));
    vi.stubGlobal('fetch', request);
    render(<SearchReferencesSettings canManage />);

    fireEvent.click(await screen.findByRole('button', { name: `${entry.title} bearbeiten` }));
    const link = screen.getByLabelText('HTTPS-Link');
    fireEvent.change(link, { target: { value: 'http://town.example/termin' } });
    expect(screen.queryByRole('button', { name: 'Entwurf speichern' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Änderungen veröffentlichen' }));
    expect(link.getAttribute('aria-invalid')).toBe('true');
    expect((await screen.findByRole('alert')).textContent).toContain('gültigen HTTPS-Link');
    expect(request).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByLabelText('HTTPS-Link')).toBeNull();
  });
});
