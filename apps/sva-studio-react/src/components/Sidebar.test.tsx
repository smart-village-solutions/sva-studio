/**
 * Unit-Tests für Sidebar-Rendering, Abschnittsstruktur und Collapse-Verhalten.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  summarizeContentAccess,
  tenantCorePermissionCatalog,
  type IamContentAccessSummary,
} from '@sva/core';
import { appTranslationsPlugin } from '@sva/plugin-app-translations';
import type { PluginNavigationItem } from '@sva/plugin-sdk';

import { mergeI18nResources } from '../i18n';
import { StudioBrandingProvider } from '../providers/studio-branding-provider';
import editorialRoleContract from '../test/fixtures/editor-role-baseline.json';
import Sidebar from './Sidebar';

const LICENSE_URL = 'https://github.com/smart-village-solutions/sva-studio/blob/main/LICENSE';
const COMMUNITY_URL = 'https://verwaltungen-havelland.humhub.smart-village.app/s/sva-community/';
const HELP_DOCUMENTATION_URL =
  'https://smart-village-solutions.github.io/sva-studio-user-documentation/';
const SUPPORT_ISSUES_URL = 'https://github.com/smart-village-solutions/sva-studio/issues';
const COCKPIT_URL = 'https://cockpit.guben.de';

const useAuthMock = vi.fn();
const useContentAccessMock = vi.fn();
const useOrganizationContextMock = vi.fn();
const decideAccessMock = vi.fn();
const useRouterStateMock = vi.fn();
const localStorageState = new Map<string, string>();
let wideViewport = true;
const viewportListeners = new Set<() => void>();
type RouterLocationMock = Readonly<{
  pathname: string;
  search: Readonly<Record<string, unknown>>;
}>;
type PluginNavigationItemMock = {
  id: string;
  to?: string;
  href?: string;
  titleKey: string;
  section: PluginNavigationItem['section'];
  requiredAction?: string;
  actionId?: string;
  accessRequirement?: PluginNavigationItem['accessRequirement'];
  group?: PluginNavigationItem['group'];
};
const studioPluginNavigationMock = vi.hoisted(() => ({
  items: [
    {
      id: 'news.navigation',
      to: '/plugins/news/review',
      titleKey: 'news.navigation.title',
      section: 'dataManagement',
      requiredAction: 'news.read',
    },
  ] as PluginNavigationItemMock[],
}));
const studioPluginActionLookupMock = vi.hoisted(() => ({
  get: vi.fn(),
}));
const studioContentTypesMock = vi.hoisted(() => ({
  items: [] as Array<{
    contentType: string;
    displayName: string;
    titleKey?: string;
    requiredReadAction: string;
    requiredCreateAction: string;
    createPath: string;
    detailPath: string;
  }>,
}));

const readRouterLocationMock = (): RouterLocationMock => {
  const value = useRouterStateMock();
  return typeof value === 'string' ? { pathname: value, search: {} } : value;
};

const serializeSearch = (search: Readonly<Record<string, unknown>>): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (typeof value === 'string' || typeof value === 'number') {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? `?${query}` : '';
};

beforeAll(async () => {
  const { pluginNews } = await import('@sva/plugin-news');
  mergeI18nResources(pluginNews.translations ?? {});
  mergeI18nResources(appTranslationsPlugin.translations ?? {});
  mergeI18nResources({
    de: { ssf: { navigation: { tenant: 'SSF-Konfiguration' } } },
    en: { ssf: { navigation: { tenant: 'SSF configuration' } } },
  });
});

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    children,
    search,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    children: React.ReactNode;
    activeOptions?: unknown;
    search?: (current: Readonly<Record<string, unknown>>) => Record<string, unknown>;
  }) =>
    (() => {
      const anchorProps: Record<string, unknown> = { ...props };
      delete anchorProps.activeOptions;
      const location = readRouterLocationMock();
      const nextSearch = search ? search(location.search) : {};
      return (
        <a href={`${to}${serializeSearch(nextSearch)}`} {...anchorProps}>
          {children}
        </a>
      );
    })(),
  useRouterState: (options?: { select?: (state: { location: RouterLocationMock }) => unknown }) => {
    const state = { location: readRouterLocationMock() };
    return options?.select ? options.select(state) : state;
  },
}));

vi.mock('../providers/auth-provider', () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock('../hooks/use-content-access', () => ({
  useContentAccess: () => useContentAccessMock(),
}));

vi.mock('../hooks/use-organization-context', () => ({
  useOrganizationContext: () => useOrganizationContextMock(),
}));

vi.mock('../providers/effective-access-provider', async (importOriginal) => {
  const { evaluateUiAccess } = await importOriginal<typeof import('../providers/effective-access-provider')>();
  return { evaluateUiAccess, useEffectiveAccess: () => ({ decide: decideAccessMock }) };
});

vi.mock('../lib/plugins', () => ({
  get studioContentTypes() {
    return studioContentTypesMock.items;
  },
  get studioPluginNavigation() {
    return studioPluginNavigationMock.items;
  },
  getStudioPluginAction: (actionId: string) => studioPluginActionLookupMock.get(actionId),
  getStudioPluginNavigationModuleId: (item: PluginNavigationItemMock) =>
    item.id.split('.')[0] ?? null,
}));

const unauthenticatedAuthState = {
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
  refetch: vi.fn(),
  logout: vi.fn(),
  refreshSession: vi.fn(),
};

type SidebarContentAccessState = {
  readonly access: IamContentAccessSummary | null;
  readonly permissionActions: readonly string[];
  readonly isLoading: boolean;
  readonly error: unknown;
};

const defaultEditableAccessState: IamContentAccessSummary = {
  state: 'editable' as const,
  canRead: true,
  canCreate: true,
  canUpdate: true,
  organizationIds: [],
  sourceKinds: ['direct_role'],
};

const defaultReadOnlyAccessState: IamContentAccessSummary = {
  state: 'read_only' as const,
  canRead: true,
  canCreate: false,
  canUpdate: false,
  organizationIds: [],
  sourceKinds: ['direct_role'],
};

const defaultBlockedAccessState: IamContentAccessSummary = {
  state: 'blocked' as const,
  canRead: false,
  canCreate: false,
  canUpdate: false,
  reasonCode: 'content_read_missing',
  organizationIds: [],
  sourceKinds: [],
};

const defaultBlockedDirectRoleAccessState: IamContentAccessSummary = {
  ...defaultBlockedAccessState,
  sourceKinds: ['direct_role'],
};

const createAuthenticatedAuthState = (user: Record<string, unknown>) => ({
  ...unauthenticatedAuthState,
  user,
  isAuthenticated: true,
});

const createSidebarUser = (overrides: Record<string, unknown> = {}) => ({
  id: 'user-1',
  name: 'Test User',
  roles: ['editor'],
  ...overrides,
});

const createContentAccessState = (
  overrides: Partial<SidebarContentAccessState> = {}
): SidebarContentAccessState => ({
  access: null,
  permissionActions: ['news.read'],
  isLoading: false,
  error: null,
  ...overrides,
});

const setupSidebarSession = (
  input: Readonly<{
    user?: Record<string, unknown> | null;
    contentAccess?: ReturnType<typeof createContentAccessState>;
  }>
) => {
  useAuthMock.mockReturnValue(
    input.user ? createAuthenticatedAuthState(input.user) : unauthenticatedAuthState
  );
  const contentAccess = input.contentAccess ?? createContentAccessState();
  const userPermissionActions = Array.isArray(input.user?.permissionActions)
    ? input.user.permissionActions.filter((value): value is string => typeof value === 'string')
    : [];
  useContentAccessMock.mockReturnValue({
    ...contentAccess,
    permissionActions: [...new Set([...userPermissionActions, ...contentAccess.permissionActions])],
  });
};

const renderSidebar = (
  input: Readonly<{
    route?: string;
    search?: Readonly<Record<string, unknown>>;
    user?: Record<string, unknown> | null;
    contentAccess?: ReturnType<typeof createContentAccessState>;
    props?: React.ComponentProps<typeof Sidebar>;
  }> = {}
) => {
  useRouterStateMock.mockReturnValue({ pathname: input.route ?? '/', search: input.search ?? {} });
  setupSidebarSession({
    user: input.user,
    contentAccess: input.contentAccess,
  });
  return render(<Sidebar {...input.props} />);
};

beforeEach(() => {
  useOrganizationContextMock.mockReturnValue({ context: null });
  useRouterStateMock.mockReturnValue({ pathname: '/', search: {} });
  useContentAccessMock.mockReturnValue({
    access: null,
    permissionActions: ['news.read'],
    isLoading: false,
    error: null,
  });
  studioPluginNavigationMock.items = [
    {
      id: 'news.navigation',
      to: '/plugins/news/review',
      titleKey: 'news.navigation.title',
      section: 'dataManagement',
      requiredAction: 'news.read',
    },
    {
      id: 'cockpit.navigation',
      href: COCKPIT_URL,
      titleKey: 'shell.sidebar.cockpit',
      section: 'applications',
    },
  ];
  studioContentTypesMock.items = [];
  studioPluginActionLookupMock.get.mockReset();
  studioPluginActionLookupMock.get.mockReturnValue(undefined);
  decideAccessMock.mockReset();
  decideAccessMock.mockReturnValue({ status: 'allowed', reason: 'allowed_by_permission' });
  localStorageState.clear();
  wideViewport = true;
  viewportListeners.clear();
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({
      get matches() {
        return wideViewport;
      },
      addEventListener: (_event: string, listener: () => void) => viewportListeners.add(listener),
      removeEventListener: (_event: string, listener: () => void) =>
        viewportListeners.delete(listener),
    }),
  });
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => localStorageState.get(key) ?? null,
      setItem: (key: string, value: string) => {
        localStorageState.set(key, value);
      },
      removeItem: (key: string) => {
        localStorageState.delete(key);
      },
    },
  });
});

afterEach(() => {
  cleanup();
  useAuthMock.mockReset();
  useRouterStateMock.mockReset();
  vi.unstubAllEnvs();
});

it('zeigt den Tenant-Namen vor dem App-Titel und nutzt die Tenant-ID als Fallback', () => {
  const { rerender } = renderSidebar({
    user: createSidebarUser({
      instanceId: 'tenant-a',
      instanceDisplayName: 'Stadt Musterhausen',
    }),
  });

  expect(screen.getByText('Stadt Musterhausen')).toBeTruthy();

  setupSidebarSession({ user: createSidebarUser({ instanceId: 'tenant-a' }) });
  rerender(<Sidebar />);

  expect(screen.getByText('tenant-a')).toBeTruthy();
});

describe('Sidebar', () => {
  it('only shows Studio patterns when the host enables them', () => {
    const { rerender } = renderSidebar();
    expect(screen.queryByRole('link', { name: 'Studio-Muster' })).toBeNull();

    rerender(<Sidebar showUiPatterns />);
    expect(screen.getByRole('link', { name: 'Studio-Muster' }).getAttribute('href')).toBe(
      '/ui-patterns'
    );
    expect(screen.queryByRole('button', { name: 'Formulare und Auswahl' })).toBeNull();
  });

  it('opens the current pattern group and marks only the selected example across its states', () => {
    renderSidebar({
      route: '/ui-patterns',
      search: { example: 'select', state: 'disabled' },
      props: { showUiPatterns: true },
    });

    const group = screen.getByRole('button', { name: 'Formulare und Auswahl' });
    expect(group.getAttribute('aria-expanded')).toBe('true');
    const selected = screen.getByRole('link', { name: 'Einfachauswahl mit Suche' });
    expect(selected.getAttribute('aria-current')).toBe('page');
    expect(selected.getAttribute('href')).toBe('/ui-patterns?example=select');
    const other = screen.getByRole('link', { name: 'Mehrfachauswahl mit Suche' });
    expect(other.getAttribute('aria-current')).toBeNull();
    expect(other.getAttribute('href')).toBe('/ui-patterns?example=multi-select');
    expect(screen.getByRole('link', { name: 'Studio-Muster' }).getAttribute('aria-current')).toBeNull();
  });

  it('renders the document menu while the same session and organization load', () => {
    const user = { id: 'user-1', instanceId: 'tenant-a', roles: ['editor'], assignedModules: ['media'] };
    const initialNavigation = {
      user,
      organizationId: 'org-1',
      permissions: [{ action: 'media.read', resourceType: 'media' }],
    };
    useAuthMock.mockReturnValue({ ...unauthenticatedAuthState, isLoading: true, hasResolvedSession: false });
    useOrganizationContextMock.mockReturnValue({ context: null, isLoading: true });
    useContentAccessMock.mockReturnValue(createContentAccessState({ isLoading: true, permissionActions: [] }));
    const view = render(<Sidebar initialNavigation={initialNavigation} />);
    const media = screen.getByRole('link', { name: 'Medien' });

    useAuthMock.mockReturnValue(createAuthenticatedAuthState(user));
    view.rerender(<Sidebar initialNavigation={initialNavigation} />);
    expect(screen.getByRole('link', { name: 'Medien' })).toBe(media);

    useOrganizationContextMock.mockReturnValue({ context: { activeOrganizationId: 'org-2' } });
    view.rerender(<Sidebar initialNavigation={initialNavigation} />);
    expect(screen.queryByRole('link', { name: 'Medien' })).toBeNull();

    useOrganizationContextMock.mockReturnValue({ context: { activeOrganizationId: 'org-1' } });
    view.rerender(<Sidebar initialNavigation={initialNavigation} />);
    expect(screen.queryByRole('link', { name: 'Medien' })).toBeNull();
  });

  it('keeps confirmed navigation during access refresh only for the same scope', () => {
    const user = createSidebarUser({ instanceId: 'instance-1' });
    const { rerender } = renderSidebar({
      user,
      contentAccess: createContentAccessState({ access: defaultEditableAccessState }),
    });
    expect(screen.getByText('Datenverwaltung')).toBeTruthy();

    const loading = createContentAccessState({ isLoading: true, permissionActions: [] });
    useContentAccessMock.mockReturnValue(loading);
    rerender(<Sidebar />);
    expect(screen.getByText('Datenverwaltung')).toBeTruthy();

    useContentAccessMock.mockReturnValue(
      createContentAccessState({ access: defaultBlockedAccessState, permissionActions: [] })
    );
    rerender(<Sidebar />);
    expect(screen.queryByText('Datenverwaltung')).toBeNull();

    useContentAccessMock.mockReturnValue(
      createContentAccessState({ access: defaultEditableAccessState })
    );
    rerender(<Sidebar />);
    expect(screen.getByText('Datenverwaltung')).toBeTruthy();

    useOrganizationContextMock.mockReturnValue({ context: { activeOrganizationId: 'org-2' } });
    useContentAccessMock.mockReturnValue(loading);
    rerender(<Sidebar />);
    expect(screen.queryByText('Datenverwaltung')).toBeNull();
  });

  const enableRegisteredContentTypes = () => {
    studioPluginNavigationMock.items = [];
    studioContentTypesMock.items = [
      {
        contentType: 'news.article',
        displayName: 'Nachrichten',
        requiredReadAction: 'news.read',
        requiredCreateAction: 'news.create',
        createPath: '/admin/news/new',
        detailPath: '/admin/news/$id',
      },
      {
        contentType: 'events.event-record',
        displayName: 'Veranstaltungen',
        requiredReadAction: 'events.read',
        requiredCreateAction: 'events.create',
        createPath: '/admin/events/new',
        detailPath: '/admin/events/$id',
      },
      {
        contentType: 'poi.point-of-interest',
        displayName: 'Orte',
        requiredReadAction: 'poi.read',
        requiredCreateAction: 'poi.create',
        createPath: '/admin/poi/new',
        detailPath: '/admin/poi/$id',
      },
    ];
  };

  describe.each(['test-one', 'test-two'])('editorial role acceptance in %s', (instanceId) => {
    it('shows editorial navigation from the MCP grant contract without user or role administration', () => {
      enableRegisteredContentTypes();
      const permissionActions = editorialRoleContract.permissions.map(
        ({ permissionKey }) => permissionKey
      );
      renderSidebar({
        route: '/admin/content',
        user: createSidebarUser({
          instanceId,
          roles: [editorialRoleContract.roleKey],
          assignedModules: ['news', 'events', 'poi', 'media', 'categories'],
        }),
        contentAccess: createContentAccessState({
          access: summarizeContentAccess(permissionActions.map((action) => ({ action }))),
          permissionActions,
        }),
      });

      for (const name of ['Nachrichten', 'Veranstaltungen', 'Orte', 'Medien', 'Kategorien']) {
        expect(screen.getByRole('link', { name })).toBeTruthy();
      }
      expect(screen.getByRole('link', { name: 'Inhalt erstellen' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Benutzer' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Accounts' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Rollen' })).toBeNull();
    });

    it('retains administrative navigation with the canonical system-admin permissions', () => {
      enableRegisteredContentTypes();
      const permissionActions = [
        ...new Set([
          ...tenantCorePermissionCatalog.map(({ key }) => key),
          ...editorialRoleContract.permissions.map(({ permissionKey }) => permissionKey),
        ]),
      ];
      renderSidebar({
        route: '/admin/content',
        user: createSidebarUser({
          instanceId,
          roles: ['system_admin'],
          assignedModules: ['news', 'events', 'poi', 'media', 'categories'],
        }),
        contentAccess: createContentAccessState({
          access: summarizeContentAccess(permissionActions.map((action) => ({ action }))),
          permissionActions,
        }),
      });

      fireEvent.click(screen.getByRole('button', { name: 'Benutzer' }));
      expect(screen.getByRole('link', { name: 'Accounts' }).getAttribute('href')).toBe(
        '/admin/users'
      );
      expect(screen.getByRole('link', { name: 'Rollen' }).getAttribute('href')).toBe(
        '/admin/roles'
      );
      expect(screen.getByRole('link', { name: 'Nachrichten' })).toBeTruthy();
    });

    it('honors an individually removed media permission instead of inferring it from the editor role name', () => {
      enableRegisteredContentTypes();
      const permissionActions = editorialRoleContract.permissions
        .filter(({ permissionKey }) => permissionKey !== 'media.read')
        .map(({ permissionKey }) => permissionKey);
      renderSidebar({
        route: '/admin/content',
        user: createSidebarUser({
          instanceId,
          roles: [editorialRoleContract.roleKey],
          assignedModules: ['news', 'events', 'poi', 'media', 'categories'],
        }),
        contentAccess: createContentAccessState({
          access: summarizeContentAccess(permissionActions.map((action) => ({ action }))),
          permissionActions,
        }),
      });

      expect(screen.queryByRole('link', { name: 'Medien' })).toBeNull();
      expect(screen.getByRole('link', { name: 'Kategorien' })).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Nachrichten' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Benutzer' })).toBeNull();
    });
  });

  it('uses the server-selected app name', () => {
    useRouterStateMock.mockReturnValue({ pathname: '/', search: {} });
    setupSidebarSession({ user: createSidebarUser() });

    render(
      <StudioBrandingProvider branding="kassel-dialog">
        <Sidebar />
      </StudioBrandingProvider>
    );

    expect(screen.getByText('KasselDIALOG')).toBeTruthy();
    expect(screen.queryByText('SVA Studio')).toBeNull();
  });

  it('gibt während des zentralen Access-Ladens trotz verfügbarer Dev-Auth keine geschützten Links frei', () => {
    renderSidebar({
      user: createSidebarUser({
        instanceId: 'tenant-a',
        isDevAuthAvailable: true,
        permissionActions: ['news.read', 'media.read', 'admin.users.manage'],
      }),
      contentAccess: createContentAccessState({
        access: null,
        permissionActions: [],
        isLoading: true,
      }),
    });

    expect(screen.queryByRole('link', { name: 'News' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Medien' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Benutzer' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Inhalt erstellen' })).toBeNull();
  });

  it('rendert im Loading-Zustand keine interaktiven Links', () => {
    useAuthMock.mockReturnValue(unauthenticatedAuthState);

    render(<Sidebar isLoading />);

    expect(screen.getByLabelText('Seitenleiste')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Bereichsnavigation' })).toBeTruthy();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('rendert die neuen Abschnittsüberschriften und das Benutzer-Untermenü über explizite Admin-Permissions', () => {
    renderSidebar({
      user: createSidebarUser({
        name: 'Admin',
        roles: ['system_admin'],
        instanceId: 'de-musterhausen',
        assignedModules: ['cockpit'],
        permissionActions: [
          'experimental.read',
          'iam.user.read',
          'iam.user.write',
          'iam.role.read',
          'iam.role.write',
          'iam.org.read',
          'iam.org.write',
          'iam.legalText.read',
          'iam.governance.read',
          'iam.monitoring.read',
          'integration.manage',
        ],
      }),
      contentAccess: createContentAccessState({
        access: defaultEditableAccessState,
        permissionActions: ['news.read', 'app.read', 'cockpit.read', 'modules.read'],
      }),
    });

    expect(screen.getByText('Datenverwaltung')).toBeTruthy();
    expect(screen.getByText('Anwendungen')).toBeTruthy();
    expect(screen.getByText('System')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Übersicht' }).className).toContain('rounded-lg');
    expect(screen.getByRole('link', { name: 'Übersicht' }).className).toContain(
      'text-sidebar-foreground'
    );
    expect(screen.getByRole('link', { name: 'Übersicht' }).getAttribute('aria-current')).toBe(
      'page'
    );
    expect(screen.getByRole('link', { name: 'Übersicht' }).getAttribute('href')).toBe('/');
    const overviewSection = screen.getByRole('link', { name: 'Übersicht' }).closest('section');
    const dataManagementSection = screen.getByText('Datenverwaltung').closest('section');
    expect(overviewSection).toBeTruthy();
    expect(dataManagementSection).toBeTruthy();
    expect(overviewSection).not.toBe(dataManagementSection);
    expect(
      screen
        .getByRole('link', { name: 'Übersicht' })
        .compareDocumentPosition(screen.getByText('Datenverwaltung')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Inhalte' }));
    expect(screen.getByRole('link', { name: 'Alle' }).getAttribute('href')).toBe(
      '/admin/content?page=1'
    );
    expect(screen.queryByRole('link', { name: 'App' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Cockpit' }).getAttribute('href')).toBe(COCKPIT_URL);
    expect(screen.getByRole('link', { name: 'Cockpit' }).getAttribute('target')).toBe('_blank');

    const usersToggle = screen.getByRole('button', { name: 'Benutzer' });
    fireEvent.click(usersToggle);

    expect(screen.getByRole('link', { name: 'Accounts' }).getAttribute('href')).toBe(
      '/admin/users'
    );
    expect(screen.getByRole('link', { name: 'Organisationen' }).getAttribute('href')).toBe(
      '/admin/organizations'
    );
    expect(screen.queryByRole('link', { name: 'Instanzen' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Rollen' }).getAttribute('href')).toBe('/admin/roles');
    expect(screen.getByRole('link', { name: 'Gruppen' }).getAttribute('href')).toBe(
      '/admin/groups'
    );
    expect(screen.getByRole('link', { name: 'Rechtstexte' }).getAttribute('href')).toBe(
      '/admin/legal-texts'
    );
    expect(screen.getByRole('link', { name: 'Datenschutz' }).getAttribute('href')).toBe(
      '/admin/iam'
    );
    expect(screen.getByRole('link', { name: 'Schnittstellen' }).getAttribute('href')).toBe(
      '/interfaces'
    );
    expect(screen.getByRole('link', { name: 'Packages' }).getAttribute('href')).toBe('/modules');
    expect(screen.getByRole('link', { name: 'Monitoring' }).getAttribute('href')).toBe(
      '/monitoring'
    );
    expect(screen.getByRole('link', { name: 'Hilfe' }).getAttribute('href')).toBe(
      HELP_DOCUMENTATION_URL
    );
    expect(screen.getByRole('link', { name: 'Support' }).getAttribute('href')).toBe(
      SUPPORT_ISSUES_URL
    );
    expect(screen.getByRole('link', { name: 'Lizenz' }).getAttribute('href')).toBe(LICENSE_URL);
  });

  it('gruppiert alle lesbaren Inhaltstypen unter der kanonischen Inhaltsroute', () => {
    enableRegisteredContentTypes();
    renderSidebar({
      route: '/admin/content',
      user: createSidebarUser({
        assignedModules: ['news', 'events', 'poi'],
      }),
      contentAccess: createContentAccessState({
        access: defaultEditableAccessState,
        permissionActions: ['news.read', 'events.read', 'poi.read'],
      }),
    });

    expect(screen.getByRole('button', { name: 'Inhalte' }).getAttribute('aria-expanded')).toBe(
      'true'
    );
    expect(screen.getByRole('link', { name: 'Alle' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Nachrichten' }).getAttribute('href')).toBe(
      '/admin/content?type=news.article&page=1'
    );
    expect(screen.getByRole('link', { name: 'Veranstaltungen' }).getAttribute('href')).toBe(
      '/admin/content?type=events.event-record&page=1'
    );
    expect(screen.getByRole('link', { name: 'Orte' }).getAttribute('href')).toBe(
      '/admin/content?type=poi.point-of-interest&page=1'
    );
  });

  it('zeigt den primären Erstellen-Einstieg in der Datenverwaltung bei mindestens einem anlegbaren Inhaltstyp', () => {
    enableRegisteredContentTypes();
    renderSidebar({
      user: createSidebarUser({ assignedModules: ['news'] }),
      contentAccess: createContentAccessState({
        access: defaultEditableAccessState,
        permissionActions: ['news.read', 'news.create'],
      }),
    });

    const dataManagementSection = screen.getByText('Datenverwaltung').closest('section');
    expect(dataManagementSection).toBeTruthy();
    const links = within(dataManagementSection as HTMLElement).getAllByRole('link');
    expect(links[0]?.textContent).toContain('Inhalt erstellen');
    expect(links[0]?.getAttribute('href')).toBe('/admin/content/new');
    expect(
      within(dataManagementSection as HTMLElement).queryByRole('link', { name: 'Übersicht' })
    ).toBeNull();
    expect(links[0]?.className).toContain('bg-action-primary');

    fireEvent.click(screen.getByRole('button', { name: 'Seitenleiste einklappen' }));
    const collapsedCreateLink = screen.getByRole('link', { name: 'Inhalt erstellen' });
    expect(collapsedCreateLink.getAttribute('title')).toBe('Inhalt erstellen');
    expect(collapsedCreateLink.className).toContain('min-w-11');
  });

  it('blendet den Erstellen-Einstieg ohne passende Permission oder Modulzuweisung aus', () => {
    enableRegisteredContentTypes();
    const { rerender } = renderSidebar({
      user: createSidebarUser({ assignedModules: ['news'] }),
      contentAccess: createContentAccessState({
        access: defaultReadOnlyAccessState,
        permissionActions: ['news.read'],
      }),
    });

    expect(screen.queryByRole('link', { name: 'Inhalt erstellen' })).toBeNull();

    setupSidebarSession({
      user: createSidebarUser({ assignedModules: [] }),
      contentAccess: createContentAccessState({
        access: defaultEditableAccessState,
        permissionActions: ['news.read', 'news.create'],
      }),
    });
    rerender(<Sidebar />);

    expect(screen.queryByRole('link', { name: 'Inhalt erstellen' })).toBeNull();
  });

  it('zeigt hosteigene Inhaltstypen ohne fiktive Content-Modulzuweisung', () => {
    studioPluginNavigationMock.items = [];
    studioContentTypesMock.items = [
      {
        contentType: 'generic',
        displayName: 'Generisch',
        requiredReadAction: 'content.read',
        requiredCreateAction: 'content.create',
        createPath: '/admin/content/new',
        detailPath: '/admin/content/$contentId',
      },
    ];
    renderSidebar({
      route: '/admin/content',
      user: createSidebarUser({ assignedModules: [] }),
      contentAccess: createContentAccessState({
        access: defaultEditableAccessState,
        permissionActions: ['content.read'],
      }),
    });

    expect(screen.getByRole('link', { name: 'Generisch' }).getAttribute('href')).toBe(
      '/admin/content?type=generic&page=1'
    );
  });

  it('zeigt typbezogene Navigation auch ohne generisches content.read', () => {
    enableRegisteredContentTypes();
    renderSidebar({
      route: '/admin/content',
      user: createSidebarUser({ assignedModules: ['news'] }),
      contentAccess: createContentAccessState({
        access: defaultBlockedDirectRoleAccessState,
        permissionActions: ['news.read'],
      }),
    });

    expect(screen.getByRole('button', { name: 'Inhalte' }).getAttribute('aria-expanded')).toBe(
      'true'
    );
    expect(screen.getByRole('link', { name: 'Nachrichten' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Alle' }).getAttribute('href')).toBe(
      '/admin/content?page=1'
    );
  });

  it('markiert den Typfilter eindeutig und startet Inhaltsbereiche mit Standardfiltern', () => {
    enableRegisteredContentTypes();
    renderSidebar({
      route: '/admin/content',
      search: {
        type: 'news.article',
        status: 'published',
        page: 4,
        pageSize: 50,
        sortBy: 'title',
        sortDirection: 'asc',
      },
      user: createSidebarUser({ assignedModules: ['news', 'events'] }),
      contentAccess: createContentAccessState({
        access: defaultEditableAccessState,
        permissionActions: ['news.read', 'events.read', 'poi.read'],
      }),
    });

    expect(screen.getByRole('link', { name: 'Nachrichten' }).getAttribute('aria-current')).toBe(
      'page'
    );
    expect(screen.getByRole('link', { name: 'Alle' }).getAttribute('aria-current')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Orte' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Veranstaltungen' }).getAttribute('href')).toBe(
      '/admin/content?pageSize=50&type=events.event-record&page=1'
    );
    expect(screen.getByRole('link', { name: 'Alle' }).getAttribute('href')).toBe(
      '/admin/content?pageSize=50&page=1'
    );
  });

  it('hält den passenden Inhalts-Unterpunkt auf typbezogenen Detailrouten aktiv', () => {
    enableRegisteredContentTypes();
    renderSidebar({
      route: '/admin/events/event-7',
      user: createSidebarUser({ assignedModules: ['events'] }),
      contentAccess: createContentAccessState({
        access: defaultEditableAccessState,
        permissionActions: ['events.read'],
      }),
    });

    expect(screen.getByRole('button', { name: 'Inhalte' }).getAttribute('aria-expanded')).toBe(
      'true'
    );
    expect(screen.getByRole('link', { name: 'Veranstaltungen' }).getAttribute('aria-current')).toBe(
      'page'
    );
    expect(screen.getByRole('link', { name: 'Alle' }).getAttribute('aria-current')).toBeNull();
  });

  it('blendet Gruppen ohne Instanzkontext aus', () => {
    renderSidebar({
      user: createSidebarUser({
        name: 'Admin',
        roles: ['system_admin'],
        permissionActions: ['iam.user.read', 'iam.role.read', 'iam.org.read'],
      }),
    });

    const usersToggle = screen.getByRole('button', { name: 'Benutzer' });
    fireEvent.click(usersToggle);

    expect(screen.queryByRole('link', { name: 'Gruppen' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Rollen' }).getAttribute('href')).toBe('/admin/roles');
  });

  it('zeigt Benutzerliste und Rollen auch fuer Plattform-Admins ohne Tenant-Role-Permissions an', () => {
    renderSidebar({
      user: createSidebarUser({
        name: 'Platform Admin',
        roles: ['instance_registry_admin'],
        permissionActions: [],
        permissionStatus: 'degraded',
      }),
      contentAccess: createContentAccessState({
        access: null,
        permissionActions: [],
      }),
    });

    const usersToggle = screen.getByRole('button', { name: 'Benutzer' });
    fireEvent.click(usersToggle);

    expect(screen.getByRole('link', { name: 'Accounts' }).getAttribute('href')).toBe(
      '/admin/users'
    );
    expect(screen.getByRole('link', { name: 'Rollen' }).getAttribute('href')).toBe('/admin/roles');
    expect(screen.queryByRole('link', { name: 'Gruppen' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Templates' }).getAttribute('href')).toBe(
      '/admin/templates'
    );
    expect(screen.queryByRole('link', { name: 'E-Mail-Vorlagen' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Packages' }).getAttribute('href')).toBe('/modules');
  });

  it('groups shared app texts under App and expands the active root path', () => {
    renderSidebar({
      user: createSidebarUser({ roles: ['instance_registry_admin'] }),
      route: '/admin/app-translations',
    });
    const group = screen.getByRole('button', { name: 'App' });
    expect(group.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', { name: 'Gemeinsame App-Texte' }).getAttribute('href')).toBe(
      '/admin/app-translations'
    );
    expect(screen.queryByRole('link', { name: 'Sprachen' })).toBeNull();
    fireEvent.click(group);
    expect(screen.queryByRole('link', { name: 'Gemeinsame App-Texte' })).toBeNull();
  });

  it('offers German app texts with host rights even without an assigned multilingual module', () => {
    renderSidebar({
      user: createSidebarUser({
        instanceId: 'demo',
        roles: ['editor'],
        permissionActions: ['app-texts.catalog.read'],
        assignedModules: ['app'],
      }),
      route: '/app-texts',
    });
    expect(screen.getByRole('link', { name: 'App-Texte' }).getAttribute('href')).toBe('/app-texts');
    expect(screen.queryByRole('link', { name: 'Gemeinsame App-Texte' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Sprachen' })).toBeNull();
  });

  it.each([
    ['app-translations.catalog.read'],
    ['app-texts.catalog.read', 'app-translations.catalog.read'],
  ])('offers one App-Texte link for translation access (%j)', (...permissionActions) => {
    studioPluginNavigationMock.items = [...(appTranslationsPlugin.navigation ?? [])];
    renderSidebar({
      user: createSidebarUser({
        instanceId: 'demo',
        roles: ['system_admin'],
        assignedModules: ['app', 'app-translations'],
        permissionActions,
      }),
      route: '/app-texts',
    });
    const group = screen.getByRole('button', { name: 'App' });
    expect(group.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('button', { name: 'App' })).toHaveLength(1);
    expect(screen.queryByRole('link', { name: 'Mehrsprachigkeit' })).toBeNull();
    expect(screen.getByRole('link', { name: 'App-Texte' }).getAttribute('href')).toBe('/app-texts');
    fireEvent.click(group);
    expect(screen.queryByRole('link', { name: 'App-Texte' })).toBeNull();
  });

  it('shows App-Konfiguration inside the App submenu for eligible users', () => {
    renderSidebar({
      user: createSidebarUser({
        instanceId: 'demo',
        assignedModules: ['app', 'application-workspace'],
        permissionActions: ['application-workspace.settings.read'],
      }),
      route: '/app-configuration',
    });

    expect(screen.getByText('Anwendungen')).toBeTruthy();
    const appGroup = screen.getByRole('button', { name: 'App' });
    expect(appGroup.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', { name: 'App-Konfiguration' }).getAttribute('href')).toBe(
      '/app-configuration'
    );
    fireEvent.click(appGroup);
    expect(screen.queryByRole('link', { name: 'App-Konfiguration' })).toBeNull();
  });

  it('shows App › Module with only a module read right and keeps it selected on a module page', () => {
    decideAccessMock.mockImplementation((requirement: { moduleId?: string }) =>
      requirement.moduleId === 'weather'
        ? { status: 'allowed', reason: 'allowed_by_permission' }
        : { status: 'denied', reason: 'tenant_permission_missing' }
    );
    renderSidebar({
      user: createSidebarUser({
        instanceId: 'demo',
        assignedModules: ['app', 'weather'],
        permissionActions: ['weather.appConfiguration.read'],
      }),
      route: '/app-configuration/modules/weather',
    });

    const modules = screen.getByRole('link', { name: 'Module' });
    expect(modules.getAttribute('href')).toBe('/app-configuration/modules');
    expect(modules.getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('link', { name: 'App-Konfiguration' })).toBeNull();
  });

  it('selects Module, not App-Konfiguration, on a module page for a user with both rights', () => {
    decideAccessMock.mockReturnValue({ status: 'allowed', reason: 'allowed_by_permission' });
    renderSidebar({
      user: createSidebarUser({
        instanceId: 'demo',
        assignedModules: ['app', 'application-workspace', 'weather'],
        permissionActions: ['application-workspace.settings.read', 'weather.appConfiguration.read'],
      }),
      route: '/app-configuration/modules/weather',
    });

    expect(screen.getByRole('link', { name: 'Module' }).getAttribute('aria-current')).toBe('page');
    expect(
      screen.getByRole('link', { name: 'App-Konfiguration' }).getAttribute('aria-current')
    ).toBeNull();
  });

  it.each([
    { page: 'places', moduleId: 'poi', issue: '#2190' },
    { page: 'events', moduleId: 'events', issue: '#2189' },
  ])('keeps Module selected on the $page page for a user with both rights ($issue)', ({
    page,
    moduleId,
  }) => {
    decideAccessMock.mockReturnValue({ status: 'allowed', reason: 'allowed_by_permission' });
    renderSidebar({
      user: createSidebarUser({
        instanceId: 'demo',
        assignedModules: ['app', 'application-workspace', moduleId],
        permissionActions: [
          'application-workspace.settings.read',
          `${moduleId}.appConfiguration.read`,
        ],
      }),
      route: `/app-configuration/modules/${page}`,
    });

    expect(screen.getByRole('link', { name: 'Module' }).getAttribute('aria-current')).toBe('page');
    expect(
      screen.getByRole('link', { name: 'App-Konfiguration' }).getAttribute('aria-current')
    ).toBeNull();
  });

  it('shows App › Allgemein with only the Allgemein read right, not Module (#2181)', () => {
    decideAccessMock.mockImplementation((requirement: { moduleId?: string }) =>
      requirement.moduleId === 'app-general'
        ? { status: 'allowed', reason: 'allowed_by_permission' }
        : { status: 'denied', reason: 'tenant_permission_missing' }
    );
    renderSidebar({
      user: createSidebarUser({
        instanceId: 'demo',
        assignedModules: ['app', 'app-general'],
        permissionActions: ['app-general.appConfiguration.read'],
      }),
      route: '/app-configuration/general',
    });

    const general = screen.getByRole('link', { name: 'Allgemein' });
    expect(general.getAttribute('href')).toBe('/app-configuration/general');
    expect(general.getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('link', { name: 'Module' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'App-Konfiguration' })).toBeNull();
  });

  it('hides App › Allgemein for the App-Konfiguration right alone (#2181)', () => {
    decideAccessMock.mockImplementation((requirement: { moduleId?: string }) =>
      requirement.moduleId === 'application-workspace'
        ? { status: 'allowed', reason: 'allowed_by_permission' }
        : { status: 'denied', reason: 'tenant_permission_missing' }
    );
    renderSidebar({
      user: createSidebarUser({
        instanceId: 'demo',
        assignedModules: ['app', 'application-workspace'],
        permissionActions: ['application-workspace.settings.read'],
      }),
      route: '/app-configuration',
    });

    expect(screen.queryByRole('link', { name: 'Allgemein' })).toBeNull();
  });

  it('hides App › Module without any module read right', () => {
    // Only the shared settings are allowed; every app module (weather, places, events, …) is denied.
    decideAccessMock.mockImplementation((requirement: { moduleId?: string }) =>
      requirement.moduleId === 'application-workspace'
        ? { status: 'allowed', reason: 'allowed_by_permission' }
        : { status: 'denied', reason: 'tenant_permission_missing' }
    );
    renderSidebar({
      user: createSidebarUser({
        instanceId: 'demo',
        assignedModules: ['app', 'application-workspace'],
        permissionActions: ['application-workspace.settings.read'],
      }),
      route: '/app-configuration',
    });

    expect(screen.getByRole('link', { name: 'App-Konfiguration' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Module' })).toBeNull();
  });

  it('hides App-Konfiguration when the editor access check denies it', () => {
    decideAccessMock.mockReturnValue({ status: 'denied', reason: 'tenant_permission_missing' });
    renderSidebar({
      user: createSidebarUser({
        instanceId: 'demo',
        assignedModules: ['app', 'application-workspace'],
        permissionActions: ['app-texts.catalog.read'],
      }),
      route: '/app-texts',
    });

    expect(screen.getByRole('link', { name: 'App-Texte' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'App-Konfiguration' })).toBeNull();
  });

  it('does not expose the central app group in a municipal session', () => {
    renderSidebar({ user: createSidebarUser({ instanceId: 'demo', roles: ['system_admin'] }) });
    expect(screen.queryByRole('button', { name: 'App' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Gemeinsame App-Texte' })).toBeNull();
  });

  it('zeigt die Einladungsvorlage nur mit Tenant-Kontext und eigener Permission', () => {
    const user = createSidebarUser({
      instanceId: 'de-musterhausen',
      roles: ['editor'],
      permissionActions: ['iam.invitationTemplate.manage'],
    });
    const view = renderSidebar({ user });
    fireEvent.click(screen.getByRole('button', { name: 'Benutzer' }));
    expect(screen.getByRole('link', { name: 'E-Mail-Vorlagen' }).getAttribute('href')).toBe(
      '/admin/users/invitation-template'
    );

    view.unmount();
    renderSidebar({
      user: { ...user, permissionActions: ['iam.user.write'] },
      contentAccess: createContentAccessState({ permissionActions: [] }),
    });
    expect(screen.queryByRole('link', { name: 'E-Mail-Vorlagen' })).toBeNull();
  });

  it('rendert Schnittstellen mit integration.manage auch ohne Legacy-Rollenname', () => {
    renderSidebar({
      user: createSidebarUser({
        name: 'Interface Manager',
        roles: ['custom_operator'],
        permissionActions: ['integration.manage', 'experimental.read'],
      }),
      contentAccess: createContentAccessState({
        access: {
          ...defaultReadOnlyAccessState,
          reasonCode: 'content_update_missing',
        },
      }),
    });

    expect(screen.getByRole('link', { name: 'Schnittstellen' }).getAttribute('href')).toBe(
      '/interfaces'
    );
    expect(screen.getByRole('link', { name: 'Hilfe' }).getAttribute('href')).toBe(
      HELP_DOCUMENTATION_URL
    );
    expect(screen.getByRole('link', { name: 'Support' }).getAttribute('href')).toBe(
      SUPPORT_ISSUES_URL
    );
    expect(screen.getByRole('link', { name: 'Lizenz' }).getAttribute('href')).toBe(LICENSE_URL);
    expect(screen.queryByRole('button', { name: 'Benutzer' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Packages' })).toBeNull();
  });

  it('zeigt den Modullink fuer Tenant-Nutzer mit modules.read', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'tenant-user',
        name: 'Tenant User',
        instanceId: 'de-musterhausen',
      }),
      contentAccess: createContentAccessState({
        access: defaultReadOnlyAccessState,
        permissionActions: ['modules.read'],
      }),
    });

    expect(screen.getByRole('link', { name: 'Packages' }).getAttribute('href')).toBe('/modules');
    expect(screen.queryByRole('link', { name: 'Monitoring' })).toBeNull();
  });

  it('blendet den Modullink fuer Tenant-Nutzer ohne modules.read aus', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'tenant-user',
        name: 'Tenant User',
        instanceId: 'de-musterhausen',
      }),
      contentAccess: createContentAccessState({
        access: defaultReadOnlyAccessState,
        permissionActions: [],
      }),
    });

    expect(screen.queryByRole('link', { name: 'Packages' })).toBeNull();
  });

  it('shows Packages to a delegated search-reference reader', () => {
    studioPluginActionLookupMock.get.mockImplementation((id) =>
      id === 'search.references.read'
        ? { accessRequirement: { kind: 'tenant', moduleId: 'search', actions: { mode: 'allOf', values: [id] } } }
        : undefined
    );
    renderSidebar({
      user: createSidebarUser({ instanceId: 'de-musterhausen', assignedModules: ['search'] }),
      contentAccess: createContentAccessState({ permissionActions: ['search.references.read'] }),
    });
    expect(screen.getByRole('link', { name: 'Packages' }).getAttribute('href')).toBe('/modules');
  });

  it('rendert die Anwendergemeinschaft vor Hilfe innerhalb der Bereichsnavigation', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'experimental-user',
        name: 'Experimental User',
        permissionActions: ['experimental.read'],
      }),
    });

    const navigation = screen.getByRole('navigation', { name: 'Bereichsnavigation' });
    const communityLink = within(navigation).getByRole('link', { name: 'Anwendergemeinschaft' });
    const helpLink = within(navigation).getByRole('link', { name: 'Hilfe' });

    expect(communityLink.getAttribute('href')).toBe(COMMUNITY_URL);
    expect(communityLink.getAttribute('target')).toBe('_blank');
    expect(
      communityLink.compareDocumentPosition(helpLink) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    expect(helpLink.getAttribute('href')).toBe(HELP_DOCUMENTATION_URL);
    expect(within(navigation).getByRole('link', { name: 'Support' }).getAttribute('href')).toBe(
      SUPPORT_ISSUES_URL
    );
    expect(within(navigation).getByRole('link', { name: 'Lizenz' }).getAttribute('href')).toBe(
      LICENSE_URL
    );
  });

  it('follows the responsive default without persisting automatic viewport changes', () => {
    wideViewport = false;
    const view = renderSidebar();
    expect(screen.getByRole('button', { name: 'Seitenleiste ausklappen' })).toBeTruthy();
    expect(localStorageState.has('sva-studio-sidebar-collapsed')).toBe(false);
    act(() => {
      wideViewport = true;
      viewportListeners.forEach((listener) => listener());
    });
    expect(screen.getByRole('button', { name: 'Seitenleiste einklappen' })).toBeTruthy();
    expect(localStorageState.has('sva-studio-sidebar-collapsed')).toBe(false);
    view.unmount();
    expect(viewportListeners.size).toBe(0);
  });

  it.each(['0', '1'])(
    'preserves legacy collapse preference %s across viewport changes',
    (preference) => {
      localStorageState.set('sva-studio-sidebar-collapsed', preference);
      wideViewport = false;
      renderSidebar();
      const action = preference === '1' ? 'Seitenleiste ausklappen' : 'Seitenleiste einklappen';
      expect(screen.getByRole('button', { name: action })).toBeTruthy();
      act(() => {
        wideViewport = true;
        viewportListeners.forEach((listener) => listener());
      });
      expect(screen.getByRole('button', { name: action })).toBeTruthy();
      expect(localStorageState.get('sva-studio-sidebar-collapsed')).toBe(preference);
      fireEvent.click(screen.getByRole('button', { name: action }));
      const toggledAction = preference === '1' ? 'Seitenleiste einklappen' : 'Seitenleiste ausklappen';
      expect(document.activeElement).toBe(screen.getByRole('button', { name: toggledAction }));
      expect(localStorageState.get('sva-studio-sidebar-collapsed')).toBe(
        preference === '1' ? '0' : '1'
      );
    }
  );

  it('zeigt Unterpunkte als Flyout, wenn die Desktop-Sidebar eingeklappt ist', () => {
    window.localStorage.setItem('sva-studio-sidebar-collapsed', '1');
    renderSidebar({
      user: createSidebarUser({
        name: 'Admin',
        roles: ['system_admin'],
        instanceId: 'de-musterhausen',
        permissionActions: [
          'iam.user.read',
          'iam.user.write',
          'iam.role.read',
          'iam.role.write',
          'iam.org.read',
          'iam.org.write',
          'iam.governance.read',
        ],
      }),
    });

    expect(screen.getByRole('button', { name: 'Seitenleiste ausklappen' })).toBeTruthy();

    const usersToggle = screen.getByRole('button', { name: 'Benutzer' });
    fireEvent.click(usersToggle);

    expect(screen.getByRole('link', { name: 'Accounts' }).getAttribute('href')).toBe(
      '/admin/users'
    );
    expect(screen.queryByRole('link', { name: 'Instanzen' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Gruppen' }).getAttribute('href')).toBe(
      '/admin/groups'
    );
    expect(screen.getByRole('link', { name: 'Datenschutz' }).getAttribute('href')).toBe(
      '/admin/iam'
    );
  });

  it('schaltet die Sidebar um und verwaltet Flyout-Fokus und Hover im eingeklappten Zustand', () => {
    renderSidebar({
      user: createSidebarUser({
        name: 'Admin',
        roles: ['system_admin'],
        permissionActions: ['iam.user.read'],
      }),
    });

    fireEvent.click(screen.getByRole('button', { name: 'Seitenleiste einklappen' }));
    expect(screen.getByRole('button', { name: 'Seitenleiste ausklappen' })).toBeTruthy();

    const usersToggle = screen.getByRole('button', { name: 'Benutzer' });
    const usersItem = usersToggle.closest('li');
    if (!usersItem) throw new Error('users item missing');

    fireEvent.focus(usersToggle);
    expect(screen.getByRole('link', { name: 'Accounts' })).toBeTruthy();

    fireEvent.blur(usersToggle, { relatedTarget: document.body });
    expect(screen.queryByRole('link', { name: 'Accounts' })).toBeNull();

    fireEvent.mouseEnter(usersItem);
    expect(screen.getByRole('link', { name: 'Accounts' })).toBeTruthy();

    fireEvent.click(screen.getByRole('link', { name: 'Accounts' }));
    expect(screen.queryByRole('link', { name: 'Accounts' })).toBeNull();

    fireEvent.mouseEnter(usersItem);
    expect(screen.getByRole('link', { name: 'Accounts' })).toBeTruthy();

    fireEvent.mouseLeave(usersItem);
    expect(screen.queryByRole('link', { name: 'Accounts' })).toBeNull();
  });

  it('schliesst die mobile Navigation nach einem Klick auf einen Link', () => {
    const onMobileOpenChange = vi.fn();
    useAuthMock.mockReturnValue(unauthenticatedAuthState);

    render(<Sidebar isMobileOpen onMobileOpenChange={onMobileOpenChange} />);

    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Seitenleiste' })).getByRole('link', {
        name: 'Übersicht',
      })
    );

    expect(onMobileOpenChange).toHaveBeenCalledWith(false);
  });

  it('versteckt den Inhalte-Link ohne effektive Content-Leseberechtigung', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'user-2',
        name: 'Viewer',
        roles: ['viewer'],
      }),
      contentAccess: createContentAccessState({
        access: defaultBlockedAccessState,
      }),
    });

    expect(screen.queryByRole('button', { name: 'Inhalte' })).toBeNull();
  });

  it('versteckt den Medien-Link ohne media.read-Berechtigung oder ohne Modulzuweisung', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'user-2',
        name: 'Editor',
        assignedModules: ['news'],
      }),
    });

    expect(screen.queryByRole('link', { name: 'Medien' })).toBeNull();
  });

  it('zeigt den Medien-Link nur bei zugewiesenem Modul und media.read-Berechtigung', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'user-2',
        name: 'Editor',
        assignedModules: ['media'],
      }),
      contentAccess: createContentAccessState({
        permissionActions: ['media.read'],
      }),
    });

    expect(screen.getByRole('link', { name: 'Medien' }).getAttribute('href')).toBe('/admin/media');
  });

  it('zeigt den Medien-Link auch ohne content.read, solange media-Modul und media.read vorhanden sind', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'user-2',
        name: 'Editor',
        assignedModules: ['media'],
      }),
      contentAccess: createContentAccessState({
        access: defaultBlockedDirectRoleAccessState,
        permissionActions: ['media.read'],
      }),
    });

    expect(screen.getByRole('link', { name: 'Medien' }).getAttribute('href')).toBe('/admin/media');
    expect(screen.queryByRole('button', { name: 'Inhalte' })).toBeNull();
  });

  it('zeigt den Kategorien-Link auch ohne content.read, solange categories.read vorhanden ist', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'user-2',
        name: 'Editor',
        assignedModules: ['categories'],
      }),
      contentAccess: createContentAccessState({
        access: defaultBlockedDirectRoleAccessState,
        permissionActions: ['categories.read'],
      }),
    });

    expect(screen.getByRole('link', { name: 'Kategorien' }).getAttribute('href')).toBe(
      '/categories'
    );
    expect(screen.queryByRole('button', { name: 'Inhalte' })).toBeNull();
  });

  it('versteckt den Kategorien-Link ohne zugewiesenes Kategorien-Modul trotz categories.read', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'user-2',
        name: 'Editor',
        assignedModules: ['news'],
      }),
      contentAccess: createContentAccessState({
        access: defaultBlockedDirectRoleAccessState,
        permissionActions: ['categories.read'],
      }),
    });

    expect(screen.queryByRole('link', { name: 'Kategorien' })).toBeNull();
  });

  it('versteckt den Kategorien-Link ohne categories.read trotz content.read', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'user-2',
        name: 'Editor',
        assignedModules: ['categories'],
      }),
      contentAccess: createContentAccessState({
        access: defaultEditableAccessState,
      }),
    });

    expect(screen.getByRole('button', { name: 'Inhalte' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Kategorien' })).toBeNull();
  });

  it('blendet die App-Redaktion ohne App-Zuweisung trotz Katalogrechten aus', () => {
    studioPluginNavigationMock.items = [...(appTranslationsPlugin.navigation ?? [])];
    renderSidebar({
      user: createSidebarUser({
        instanceId: 'demo',
        assignedModules: ['app-translations'],
        permissionActions: [
          'experimental.read',
          'app.read',
          'app-texts.catalog.read',
          'app-translations.catalog.read',
        ],
      }),
    });

    expect(screen.queryByRole('button', { name: 'App' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'App' })).toBeNull();
  });

  it.each(['sva-studio', 'kassel-dialog'] as const)(
    'zeigt den autorisierten Cockpit-Link unter %s',
    (branding) => {
      setupSidebarSession({
        user: createSidebarUser({
          id: 'user-4',
          name: 'Cockpit Reader',
          permissionActions: ['experimental.read'],
          assignedModules: ['cockpit'],
        }),
        contentAccess: createContentAccessState({
          access: defaultReadOnlyAccessState,
          permissionActions: ['cockpit.read'],
        }),
      });
      render(
        <StudioBrandingProvider branding={branding}>
          <Sidebar />
        </StudioBrandingProvider>
      );

      expect(screen.getByText('Anwendungen')).toBeTruthy();
      expect(screen.queryByRole('link', { name: 'App' })).toBeNull();
      expect(screen.getByRole('link', { name: 'Cockpit' }).getAttribute('href')).toBe(COCKPIT_URL);
    }
  );

  it('blendet Cockpit ohne Modulzuweisung trotz cockpit.read aus', () => {
    renderSidebar({
      user: createSidebarUser({ permissionActions: ['experimental.read'] }),
      contentAccess: createContentAccessState({
        access: defaultReadOnlyAccessState,
        permissionActions: ['cockpit.read'],
      }),
    });

    expect(screen.queryByRole('link', { name: 'Cockpit' })).toBeNull();
  });

  it('zeigt keinen Cockpit-Link, wenn das Plugin keinen Navigationsbeitrag liefert', () => {
    studioPluginNavigationMock.items = [];
    renderSidebar({
      user: createSidebarUser({ permissionActions: ['experimental.read'] }),
      contentAccess: createContentAccessState({
        access: defaultReadOnlyAccessState,
        permissionActions: ['cockpit.read'],
      }),
    });

    expect(screen.queryByRole('link', { name: 'Cockpit' })).toBeNull();
  });

  it('behält benötigte fremde Inhaltsmodule in der KasselDIALOG-Navigation', () => {
    studioPluginNavigationMock.items = [
      {
        id: 'ssf.tenant-navigation',
        to: '/plugins/ssf/configuration',
        titleKey: 'ssf.navigation.tenant',
        section: 'applications',
        requiredAction: 'ssf.configuration.tenant.read',
      },
    ];
    studioContentTypesMock.items = [
      {
        contentType: 'news.article',
        displayName: 'Nachrichten',
        requiredReadAction: 'news.read',
        requiredCreateAction: 'news.create',
        createPath: '/admin/news/new',
        detailPath: '/admin/news/$id',
      },
    ];
    setupSidebarSession({
      user: createSidebarUser({
        roles: ['system_admin'],
        assignedModules: ['ssf', 'news'],
        permissionActions: ['experimental.read', 'integration.manage'],
      }),
      contentAccess: createContentAccessState({
        access: defaultReadOnlyAccessState,
        permissionActions: [
          'app.read',
          'cockpit.read',
          'modules.read',
          'news.create',
          'news.read',
          'ssf.configuration.tenant.read',
        ],
      }),
    });

    render(
      <StudioBrandingProvider branding="kassel-dialog">
        <Sidebar />
      </StudioBrandingProvider>
    );

    expect(screen.getByText('Anwendungen')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'KasselDIALOG' }).getAttribute('href')).toBe(
      '/plugins/ssf/configuration'
    );
    expect(screen.getByRole('link', { name: 'Inhalt erstellen' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'App' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Cockpit' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Inhalte' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Schnittstellen' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Packages' })).toBeNull();
  });

  it.each([
    {
      scope: 'root',
      roles: ['instance_registry_admin'],
      instanceId: undefined,
      route: '/admin/app-translations',
    },
  ])(
    'hides the App menu for $scope administrators in KasselDIALOG',
    ({ roles, instanceId, route }) => {
      studioPluginNavigationMock.items = [];
      useRouterStateMock.mockReturnValue({ pathname: route, search: {} });
      setupSidebarSession({
        user: createSidebarUser({
          roles,
          instanceId,
          assignedModules: ['app'],
          permissionActions: ['app-texts.catalog.read', 'app.read', 'experimental.read'],
        }),
      });

      render(
        <StudioBrandingProvider branding="kassel-dialog">
          <Sidebar />
        </StudioBrandingProvider>
      );

      expect(screen.getByRole('link', { name: 'Übersicht' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'App' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'App' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'App-Texte' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Gemeinsame App-Texte' })).toBeNull();
    }
  );

  it('behält im Standard-Studio den generischen SSF-Navigationstitel bei', () => {
    studioPluginNavigationMock.items = [
      {
        id: 'ssf.tenant-navigation',
        to: '/plugins/ssf/configuration',
        titleKey: 'ssf.navigation.tenant',
        section: 'applications',
        requiredAction: 'ssf.configuration.tenant.read',
      },
    ];

    setupSidebarSession({
      user: createSidebarUser({
        roles: ['system_admin'],
        assignedModules: ['ssf'],
      }),
      contentAccess: createContentAccessState({
        access: defaultReadOnlyAccessState,
        permissionActions: ['ssf.configuration.tenant.read'],
      }),
    });

    render(
      <StudioBrandingProvider branding="sva-studio">
        <Sidebar />
      </StudioBrandingProvider>
    );

    expect(screen.getByRole('link', { name: 'SSF-Konfiguration' }).getAttribute('href')).toBe(
      '/plugins/ssf/configuration'
    );
  });

  it('keeps an explicitly assigned App editor discoverable in KasselDIALOG', () => {
    studioPluginNavigationMock.items = [];
    setupSidebarSession({
      user: createSidebarUser({
        instanceId: 'tenant-a',
        roles: ['system_admin'],
        assignedModules: ['app'],
        permissionActions: ['app-texts.catalog.read'],
      }),
      contentAccess: createContentAccessState({ permissionActions: ['app-texts.catalog.read'] }),
    });
    render(
      <StudioBrandingProvider branding="kassel-dialog">
        <Sidebar />
      </StudioBrandingProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: 'App' }));
    expect(screen.getByRole('link', { name: 'App-Texte' }).getAttribute('href')).toBe('/app-texts');
  });

  it('groups authorised plugin leaves using branding without replacing their task labels', () => {
    studioPluginNavigationMock.items = ['overview', 'languages'].map((page) => ({
      id: `ssf.tenant-navigation-${page}`,
      to: `/plugins/ssf/${page}`,
      titleKey: page === 'overview' ? 'shell.sidebar.overview' : 'shell.sidebar.languages',
      section: 'applications',
      group: { id: 'ssf.application', titleKey: 'ssf.navigation.tenant' },
      accessRequirement: {
        kind: 'tenant',
        moduleId: 'ssf',
        actions: { mode: 'allOf', values: ['ssf.configuration.tenant.read'] },
      },
    }));
    useRouterStateMock.mockReturnValue({ pathname: '/plugins/ssf/languages', search: {} });
    setupSidebarSession({
      user: createSidebarUser({ instanceId: 'tenant-a', assignedModules: ['ssf'] }),
      contentAccess: createContentAccessState({
        permissionActions: ['ssf.configuration.tenant.read'],
      }),
    });
    render(
      <StudioBrandingProvider branding="kassel-dialog">
        <Sidebar />
      </StudioBrandingProvider>
    );
    expect(
      screen.getByRole('button', { name: 'KasselDIALOG' }).getAttribute('aria-expanded')
    ).toBe('true');
    expect(screen.getByRole('link', { name: 'Sprachen' }).getAttribute('href')).toBe(
      '/plugins/ssf/languages'
    );
  });

  it('blendet den Bereich Anwendungen ohne zugängliche Einträge aus', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'user-5',
        name: 'Restricted User',
        permissionActions: ['experimental.read'],
      }),
      contentAccess: createContentAccessState({
        access: defaultReadOnlyAccessState,
      }),
    });

    expect(screen.queryByText('Anwendungen')).toBeNull();
    expect(screen.queryByRole('link', { name: 'App' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Cockpit' })).toBeNull();
  });

  it('zeigt experimentelle Footer-Links auch ohne Fachrechte, aber keine fachlichen Experimental-Menues', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'user-6',
        name: 'Experimental Only',
        permissionActions: ['experimental.read'],
      }),
      contentAccess: createContentAccessState({
        access: defaultReadOnlyAccessState,
      }),
    });

    expect(screen.getByRole('link', { name: 'Hilfe' }).getAttribute('href')).toBe(
      HELP_DOCUMENTATION_URL
    );
    expect(screen.getByRole('link', { name: 'Support' }).getAttribute('href')).toBe(
      SUPPORT_ISSUES_URL
    );
    expect(screen.getByRole('link', { name: 'Lizenz' }).getAttribute('href')).toBe(LICENSE_URL);
    expect(screen.queryByRole('link', { name: 'App' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Cockpit' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Monitoring' })).toBeNull();
  });

  it('zeigt den Changelog ohne administrative oder experimentelle Rechte', () => {
    renderSidebar({
      user: createSidebarUser({ roles: [], permissionActions: [] }),
      contentAccess: createContentAccessState({ access: defaultReadOnlyAccessState }),
    });
    expect(screen.getByRole('link', { name: 'Changelog' }).getAttribute('href')).toBe('/changelog');
  });

  it('versteckt experimentelle Navigation ohne experimental.read trotz vorhandener Fachrechte', () => {
    renderSidebar({
      user: createSidebarUser({
        id: 'user-7',
        name: 'No Experimental',
        permissionActions: ['iam.monitoring.read'],
      }),
      contentAccess: createContentAccessState({
        access: defaultReadOnlyAccessState,
        permissionActions: ['app.read', 'cockpit.read'],
      }),
    });

    expect(screen.queryByRole('link', { name: 'App' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Cockpit' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Monitoring' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Hilfe' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Support' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Lizenz' })).toBeNull();
  });

  it('rendert benutzerdefinierte Plugin-Navigation innerhalb der Datenverwaltung und markiert sie als aktiv', () => {
    renderSidebar({
      route: '/plugins/news/review',
      user: createSidebarUser({
        name: 'Editor',
        assignedModules: ['news'],
      }),
      contentAccess: createContentAccessState({
        access: defaultEditableAccessState,
      }),
    });

    const navigation = screen.getByRole('navigation', { name: 'Bereichsnavigation' });
    const newsLink = within(navigation).getByRole('link', { name: 'Nachrichten' });

    expect(newsLink.getAttribute('href')).toBe('/plugins/news/review');
    expect(newsLink.getAttribute('aria-current')).toBe('page');
  });

  it('blendet Plugin-Navigation fail-closed aus, wenn das Modul der aktiven Instanz nicht zugewiesen ist', () => {
    renderSidebar({
      user: createSidebarUser({
        name: 'Editor',
        assignedModules: [],
      }),
    });

    expect(screen.queryByRole('link', { name: 'Nachrichten' })).toBeNull();
  });

  it('zeigt autorisierte Plattform-Plugin-Navigation ohne Tenant-Modulzuweisung', () => {
    const accessRequirement = {
      kind: 'platform',
      roles: { mode: 'allOf', values: ['instance_registry_admin'] },
    } as const;
    studioPluginNavigationMock.items = [
      {
        id: 'news.platform',
        to: '/plugins/news/platform',
        titleKey: 'news.navigation.title',
        section: 'system',
        accessRequirement,
      },
    ];

    renderSidebar({
      user: createSidebarUser({ roles: ['instance_registry_admin'], assignedModules: [] }),
    });

    expect(decideAccessMock).toHaveBeenCalledWith(accessRequirement);
    expect(screen.getByRole('link', { name: 'Nachrichten' })).toBeTruthy();
  });

  it('blendet Plugin-Navigation ohne passende Payload-Update-Berechtigung aus', () => {
    studioPluginNavigationMock.items = [
      {
        id: 'news.write',
        to: '/plugins/news/review',
        titleKey: 'news.navigation.title',
        section: 'dataManagement',
        requiredAction: 'content.updatePayload',
      },
    ];
    renderSidebar({
      user: createSidebarUser({
        name: 'Reader',
      }),
      contentAccess: createContentAccessState({
        access: {
          ...defaultReadOnlyAccessState,
          canCreate: true,
        },
      }),
    });

    expect(screen.queryByRole('link', { name: 'Nachrichten' })).toBeNull();
  });

  it('löst Plugin-Navigation über die Action-Registry auf, wenn actionId gesetzt ist', () => {
    studioPluginNavigationMock.items = [
      {
        id: 'news.publish',
        to: '/plugins/news/publish',
        titleKey: 'news.navigation.title',
        section: 'dataManagement',
        actionId: 'news.publish',
      },
    ];
    studioPluginActionLookupMock.get.mockReturnValue({
      actionId: 'news.publish',
      namespace: 'news',
      actionName: 'publish',
      ownerPluginId: 'news',
      titleKey: 'news.actions.publish',
      requiredAction: 'news.read',
    });
    renderSidebar({
      user: createSidebarUser({
        name: 'Editor',
        assignedModules: ['news'],
      }),
      contentAccess: createContentAccessState({
        access: defaultEditableAccessState,
      }),
    });

    expect(screen.getByRole('link', { name: 'news.actions.publish' }).getAttribute('href')).toBe(
      '/plugins/news/publish'
    );
    expect(studioPluginActionLookupMock.get).toHaveBeenCalledWith('news.publish');
  });

  it('blendet Plugin-Navigation aus, wenn ihre kanonische Access-Anforderung abgelehnt wird', () => {
    const accessRequirement = {
      kind: 'tenant',
      actions: { mode: 'allOf', values: ['news.read'] },
    } as const;
    studioPluginNavigationMock.items = [
      {
        id: 'news.navigation',
        to: '/plugins/news/review',
        titleKey: 'news.navigation.title',
        section: 'dataManagement',
        accessRequirement,
      },
    ];
    decideAccessMock.mockReturnValue({ status: 'denied', reason: 'permission_missing' });

    renderSidebar({
      user: createSidebarUser({ assignedModules: ['news'] }),
      contentAccess: createContentAccessState({ permissionActions: ['news.read'] }),
    });

    expect(decideAccessMock).toHaveBeenCalledWith(accessRequirement);
    expect(screen.queryByRole('link', { name: 'Nachrichten' })).toBeNull();
  });

  it('wertet die kanonische Access-Anforderung der referenzierten Plugin-Action aus', () => {
    const accessRequirement = {
      kind: 'tenant',
      actions: { mode: 'allOf', values: ['news.publish'] },
    } as const;
    studioPluginNavigationMock.items = [
      {
        id: 'news.publish',
        to: '/plugins/news/publish',
        titleKey: 'news.navigation.title',
        section: 'dataManagement',
        actionId: 'news.publish',
      },
    ];
    studioPluginActionLookupMock.get.mockReturnValue({
      actionId: 'news.publish',
      namespace: 'news',
      actionName: 'publish',
      ownerPluginId: 'news',
      titleKey: 'news.actions.publish',
      accessRequirement,
    });
    decideAccessMock.mockReturnValue({ status: 'denied', reason: 'permission_missing' });

    renderSidebar({
      user: createSidebarUser({ assignedModules: ['news'] }),
      contentAccess: createContentAccessState({ permissionActions: ['news.publish'] }),
    });

    expect(decideAccessMock).toHaveBeenCalledWith(accessRequirement);
    expect(screen.queryByRole('link', { name: 'news.actions.publish' })).toBeNull();
  });

  it('blendet Plugin-Navigation fail-closed aus, wenn nur eine feingranulare Update-Berechtigung verlangt wird', () => {
    studioPluginNavigationMock.items = [
      {
        id: 'news.publish',
        to: '/plugins/news/publish',
        titleKey: 'news.navigation.title',
        section: 'dataManagement',
        requiredAction: 'content.updatePayload',
      },
    ];
    renderSidebar({
      user: createSidebarUser({
        name: 'Editor',
      }),
      contentAccess: createContentAccessState({
        permissionActions: [],
      }),
    });

    expect(screen.queryByRole('link', { name: 'Nachrichten' })).toBeNull();
  });
});
