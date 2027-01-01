import { isBulkActionableContent, type RegisteredContentRow } from './-content-list-row-actions';
import { readNormalizedRouteState, updateRouteState } from './-content-list-route-state';
import type { RegisteredStudioContentType } from '@sva/plugin-sdk';
import { studioContentTypes } from '../../lib/plugins';
import { deleteMainserverItem } from './-content-list-row-actions';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mergeI18nResources, resetMergedI18nResources, resetTranslatorCache } from '../../i18n';
import { ContentListRoutePage } from '../../routing/app-route-pages';
import {
  ContentListPage as ContentListPageComponent,
  type ContentListPageProps,
} from './-content-list-page';

const ContentListPage = (props: ContentListPageProps) => (
  <ContentListPageComponent
    principalControl={{ kind: 'fixed', value: 'user', label: 'Persönlich' }}
    {...props}
  />
);

const useContentsMock = vi.fn();
const useContentAccessMock = vi.fn();
const useAuthMock = vi.fn();
const useOrganizationContextMock = vi.fn();
const deleteNewsMock = vi.hoisted(() => vi.fn());
const deleteEventMock = vi.hoisted(() => vi.fn());
const deleteFaqMock = vi.hoisted(() => vi.fn());
const deletePoiMock = vi.hoisted(() => vi.fn());
const deleteSurveyMock = vi.hoisted(() => vi.fn());
const deleteProjectMock = vi.hoisted(() => vi.fn());
const navigateMock = vi.fn();
let searchState: Record<string, unknown> = {};
let locationState: Record<string, unknown> = {};
const DEFAULT_VISIBLE_TYPES = [
  'generic',
  'news.article',
  'events.event-record',
  'faq.faq',
  'poi.point-of-interest',
  'surveys.survey',
] as const;
const DEFAULT_QUERY = {
  page: 1,
  pageSize: 25,
  sortBy: 'updatedAt',
  sortDirection: 'desc',
  visibleTypes: DEFAULT_VISIBLE_TYPES,
} as const;
const DISABLED_QUERY = {
  ...DEFAULT_QUERY,
  visibleTypes: ['__no_readable_content__'],
} as const;
const { mockedStudioContentTypes } = vi.hoisted(() => ({
  mockedStudioContentTypes: [
    {
      contentType: 'generic',
      displayName: 'Inhalte',
      requiredReadAction: 'content.read',
      requiredCreateAction: 'content.create',
      createPath: '/admin/content/new',
      detailPath: '/admin/content/$contentId',
    },
    {
      contentType: 'news.article',
      displayName: 'News',
      titleKey: 'news.navigation.title',
      requiredReadAction: 'news.read',
      requiredCreateAction: 'news.create',
      createPath: '/admin/news/new',
      detailPath: '/admin/news/$contentId',
    },
    {
      contentType: 'events.event-record',
      displayName: 'Events',
      titleKey: 'events.navigation.title',
      requiredReadAction: 'events.read',
      requiredCreateAction: 'events.create',
      createPath: '/admin/events/new',
      detailPath: '/admin/events/$contentId',
    },
    {
      contentType: 'faq.faq',
      displayName: 'FAQ',
      requiredReadAction: 'faq.read',
      requiredCreateAction: 'faq.create',
      createPath: '/admin/faq/new',
      detailPath: '/admin/faq/$id',
    },
    {
      contentType: 'poi.point-of-interest',
      displayName: 'Orte',
      requiredReadAction: 'poi.read',
      requiredCreateAction: 'poi.create',
      createPath: '/admin/poi/new',
      detailPath: '/admin/poi/$contentId',
    },
    {
      contentType: 'surveys.survey',
      displayName: 'Umfragen',
      requiredReadAction: 'surveys.read',
      requiredCreateAction: 'surveys.create',
      createPath: '/admin/surveys/new',
      detailPath: '/admin/surveys/$contentId',
    },
    {
      contentType: 'generic-items.generic-item',
      displayName: 'Generische Inhalte',
      requiredReadAction: 'generic-items.read',
      requiredCreateAction: 'generic-items.create',
      createPath: '/admin/generic-items/new',
      detailPath: '/admin/generic-items/$contentId',
    },
    {
      contentType: 'cockpit-cards.cockpit-card',
      displayName: 'Kacheln',
      requiredReadAction: 'cockpit-cards.read',
      requiredCreateAction: 'cockpit-cards.create',
      createPath: '/admin/cockpit-cards/new',
      detailPath: '/admin/cockpit-cards/$contentId',
    },
    {
      contentType: 'vouchers.voucher',
      displayName: 'Gutscheine',
      requiredReadAction: 'vouchers.read',
      requiredCreateAction: 'vouchers.create',
      createPath: '/admin/vouchers/new',
      detailPath: '/admin/vouchers/$id',
    },
    {
      contentType: 'projects.project',
      displayName: 'Projekte',
      requiredReadAction: 'projects.read',
      requiredCreateAction: 'projects.create',
      createPath: '/admin/projects/new',
      detailPath: '/admin/projects/$contentId',
    },
    {
      contentType: 'static-pages.page',
      displayName: 'Statische Seiten',
      requiredReadAction: 'static-pages.read',
      requiredCreateAction: 'static-pages.create',
      createPath: '/admin/static-pages/new',
      detailPath: '/admin/static-pages/$id',
    },
  ] as const,
}));

const listSelectionMock = vi.hoisted(() => vi.fn());
const listCategoriesMock = vi.hoisted(() => vi.fn());

vi.mock('../../lib/iam-api-content', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/iam-api-content')>()),
  listContentSelection: listSelectionMock,
}));

vi.mock('@sva/plugin-categories', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/plugin-categories')>()),
  listCategories: listCategoriesMock,
}));

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigateMock,
  useLocation: () => ({ state: locationState }),
  useRouterState: () => true,
  useSearch: () => searchState,
  Link: ({
    children,
    to,
    params,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    params?: Record<string, string>;
  }) => {
    const href =
      typeof params?.contentId === 'string'
        ? to.replace('$contentId', params.contentId)
        : typeof params?.id === 'string'
          ? to.replace('$id', params.id)
          : to;
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  },
}));

vi.mock('../../hooks/use-contents', () => ({
  useContents: (...args: unknown[]) => useContentsMock(...args),
}));

vi.mock('../../hooks/use-content-access', () => ({
  useContentAccess: () => useContentAccessMock(),
}));

vi.mock('../../hooks/use-organization-context', () => ({
  useOrganizationContext: () => useOrganizationContextMock(),
}));

vi.mock('../../hooks/use-mainserver-mutation-capabilities', () => ({
  useMainserverMutationCapabilities: () => ({ enabledActions: [] }),
}));

vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock('@sva/plugin-news', () => ({
  deleteNews: (...args: unknown[]) => deleteNewsMock(...args),
}));

vi.mock('@sva/plugin-events', () => ({
  deleteEvent: (...args: unknown[]) => deleteEventMock(...args),
}));

vi.mock('@sva/plugin-faq', () => ({
  deleteFaq: (...args: unknown[]) => deleteFaqMock(...args),
}));

vi.mock('@sva/plugin-poi', () => ({
  deletePoi: (...args: unknown[]) => deletePoiMock(...args),
}));

vi.mock('@sva/plugin-surveys', () => ({
  deleteSurvey: (...args: unknown[]) => deleteSurveyMock(...args),
}));

vi.mock('@sva/plugin-projects', () => ({
  deleteProject: (...args: unknown[]) => deleteProjectMock(...args),
}));

vi.mock('../../lib/plugins', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/plugins')>()),
  studioContentTypes: mockedStudioContentTypes.map((definition) => {
    const namespace = definition.contentType.split('.')[0];
    const handlers: Record<string, typeof deleteNewsMock> = {
      news: deleteNewsMock,
      events: deleteEventMock,
      faq: deleteFaqMock,
      poi: deletePoiMock,
      surveys: deleteSurveyMock,
      projects: deleteProjectMock,
    };
    const execute = namespace ? handlers[namespace] : undefined;
    return {
      ...definition,
      ...(execute
        ? {
            mutations: {
              delete: {
                requiredAction: `${namespace}.delete`,
                ...(namespace === 'surveys' ? { requiresMainserverMutationAction: true } : {}),
                execute,
              },
              ...(['news', 'events', 'poi', 'surveys'].includes(namespace ?? '')
                ? {
                    status: {
                      requiredAction: `${namespace}.update`,
                      supportedStatuses:
                        namespace === 'surveys'
                          ? ['draft', 'published', 'archived']
                          : ['draft', 'published'],
                      ...(namespace === 'surveys'
                        ? { requiresMainserverMutationAction: true }
                        : {}),
                      execute: vi.fn(),
                    },
                  }
                : {}),
            },
          }
        : {}),
    };
  }),
}));

const registryDefinitions = studioContentTypes as RegisteredStudioContentType[];
const originalDefinitions = [...registryDefinitions];

describe('ContentListPage', () => {
  beforeEach(() => {
    registryDefinitions.splice(0, registryDefinitions.length, ...originalDefinitions);
    resetMergedI18nResources();
    mergeI18nResources({
      de: {
        news: { navigation: { title: 'Nachrichten' } },
        events: { navigation: { title: 'Veranstaltungen' } },
      },
      en: {
        news: { navigation: { title: 'News' } },
        events: { navigation: { title: 'Events' } },
      },
    });
    resetTranslatorCache();
    useContentsMock.mockReset();
    useContentAccessMock.mockReset();
    useAuthMock.mockReset();
    useOrganizationContextMock.mockReset();
    deleteNewsMock.mockReset();
    deleteEventMock.mockReset();
    deleteFaqMock.mockReset();
    deletePoiMock.mockReset();
    deleteSurveyMock.mockReset();
    deleteProjectMock.mockReset();
    navigateMock.mockReset();
    searchState = {};
    locationState = {};
    listCategoriesMock.mockReset();
    listCategoriesMock.mockResolvedValue([{ id: '21', name: 'Kultur' }, { id: '22', name: 'Kultur' }]);
    useAuthMock.mockReturnValue({
      user: {
        id: 'user-1',
        instanceId: 'de-musterhausen',
        roles: ['system_admin'],
        permissionActions: [
          'content.read',
          'content.create',
          'faq.read',
          'faq.delete',
          'news.read',
          'news.create',
          'news.update',
          'news.delete',
          'poi.read',
          'poi.create',
          'poi.delete',
          'events.read',
          'events.create',
          'events.delete',
          'surveys.read',
          'surveys.create',
          'surveys.delete',
        ],
      },
      isLoading: false,
      hasResolvedSession: true,
    });
    useOrganizationContextMock.mockReturnValue({
      context: { activeOrganizationId: 'org-1', organizations: [] },
      isLoading: false,
      isUpdating: false,
      error: null,
      refetch: vi.fn(),
      switchOrganization: vi.fn(),
    });
    useContentAccessMock.mockReturnValue({
      access: {
        state: 'editable',
        canRead: true,
        canCreate: true,
        canUpdate: true,
        canDelete: true,
        organizationIds: ['org-1'],
        sourceKinds: ['direct_role'],
      },
      permissionActions: [
        'content.read',
        'content.create',
        'faq.read',
        'faq.delete',
        'news.read',
        'news.create',
        'news.update',
        'news.delete',
        'poi.read',
        'poi.create',
        'poi.delete',
        'events.read',
        'events.create',
        'events.delete',
        'surveys.read',
        'surveys.create',
        'surveys.update',
        'surveys.delete',
      ],
      isLoading: false,
      error: null,
    });
  });

  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
    vi.unstubAllGlobals();
    resetMergedI18nResources();
    resetTranslatorCache();
  });

  const createContentsApiResult = (overrides: Record<string, unknown> = {}) => ({
    contents: [],
    pagination: { page: 1, pageSize: 25, total: 0 },
    metadata: null,
    isLoading: false,
    isRefreshing: false,
    error: null,
    mutationError: null,
    refetch: vi.fn(),
    refetchWithOutcome: vi.fn(async () => true),
    refreshProjection: vi.fn(async () => true),
    refreshProjectionPending: false,
    clearMutationError: vi.fn(),
    archiveContents: vi.fn(),
    deleteContents: vi.fn(),
    ...overrides,
  });

  const createPendingAccessResult = (isLoading = true) => ({
    access: null,
    permissionActions: [],
    isLoading,
    error: null,
  });

  const expectDisabledDefaultContentQuery = () => {
    expect(useContentsMock).toHaveBeenCalledWith(DISABLED_QUERY, { enabled: false });
  };

  const renderWithUnresolvedContentAccess = (isLoading = true) => {
    useContentAccessMock.mockReturnValue(createPendingAccessResult(isLoading));
    useContentsMock.mockReturnValue(createContentsApiResult());

    render(<ContentListPage />);
    expectDisabledDefaultContentQuery();
  };

  const renderWithStableQuerySearchState = () => {
    searchState = {
      filters: { status: 'all' },
      sort: { field: 'updatedAt', direction: 'desc' },
      page: 1,
      pageSize: 25,
    };
    useContentsMock.mockReturnValue(createContentsApiResult());

    const view = render(<ContentListPage />);
    view.rerender(<ContentListPage />);

    expect(useContentsMock).toHaveBeenCalledTimes(2);
    expect(useContentsMock.mock.calls[0]?.[0]).toBe(useContentsMock.mock.calls[1]?.[0]);
  };

  it('shows the active search and clears it without losing the category', () => {
    searchState = { q: 'Park', categoryId: '21', page: 2, pageSize: 25 };
    useContentsMock.mockReturnValue(createContentsApiResult());
    render(<ContentListPage />);
    fireEvent.click(screen.getByRole('button', { name: /Park/ }));
    const next = navigateMock.mock.calls.at(-1)?.[0].search(searchState);
    expect(next).toMatchObject({ page: 1, categoryId: '21' });
    expect(next.q).toBeUndefined();
  });

  it('keeps filters and the table page when switching views', () => {
    const initial = {
      type: 'poi.point-of-interest',
      page: 3,
      pageSize: 25,
      status: 'published',
      categoryId: '21',
      sort: '-updatedAt',
    };
    const map = updateRouteState(initial, { view: 'map' });
    expect(map).toEqual({ ...initial, view: 'map' });
    expect(updateRouteState(map, { view: undefined })).toEqual(initial);
    expect(updateRouteState(map, { page: 1, status: 'draft' })).toMatchObject({
      view: 'map',
      page: 1,
      status: 'draft',
    });
  });

  it('renders contents, filters them and links to create and edit routes', () => {
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'content-1',
            contentType: 'news.article',
            title: 'Startseite',
            publishedAt: '2026-03-21T10:00:00.000Z',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'Editor',
            ownerDisplayName: 'Öffentlichkeitsarbeit',
            externalOwner: true,
            payload: { hero: 'Willkommen' },
            status: 'published',
            access: {
              state: 'editable',
              canRead: true,
              canCreate: true,
              canUpdate: true,
              canDelete: true,
              organizationIds: ['org-1'],
              sourceKinds: ['direct_role'],
            },
          },
          {
            id: 'content-2',
            contentType: 'poi.point-of-interest',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '',
            title: 'Archiv',
            author: 'Redaktion',
            payload: { blocks: ['A'] },
            status: 'archived',
            access: {
              state: 'read_only',
              canRead: true,
              canCreate: true,
              canUpdate: false,
              reasonCode: 'content_update_missing',
              organizationIds: ['org-1'],
              sourceKinds: ['group_role'],
            },
          },
        ],
        pagination: { page: 1, pageSize: 25, total: 2 },
      })
    );

    const view = render(<ContentListPage />);

    expect(useContentsMock).toHaveBeenCalledWith(DEFAULT_QUERY, { enabled: true });
    expect(screen.getByRole('heading', { name: 'Inhalte' })).toBeTruthy();
    expect(screen.queryByText(/Aktueller Zugriffsstatus:/)).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Inhaltsliste', level: 2 })).toBeNull();
    expect(screen.getByRole('link', { name: 'Neuer Inhalt' }).getAttribute('href')).toBe(
      '/admin/content/new'
    );
    expect(screen.getByText('1–2 von 2 Inhalten')).toBeTruthy();
    expect(screen.queryAllByRole('checkbox', { name: /Inhalte:.*auswählen/ })).toHaveLength(0);
    expect(
      screen.getAllByRole('link', { name: 'Startseite bearbeiten' })[0]?.getAttribute('href')
    ).toBe('/admin/news/content-1');
    expect(screen.getAllByRole('link', { name: 'Archiv nur lesen' })[0]?.getAttribute('href')).toBe(
      '/admin/poi/content-2'
    );
    expect(screen.getAllByRole('button', { name: 'Löschen' }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('content-1')).toHaveLength(2);
    expect(screen.getAllByText('content-2')).toHaveLength(2);
    expect(screen.getAllByRole('columnheader', { name: 'Änderungsdatum' })).toHaveLength(1);
    expect(screen.getByRole('columnheader', { name: 'Inhaber' })).toBeTruthy();
    expect(screen.getAllByText('Öffentlichkeitsarbeit (extern)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Unbekannt').length).toBeGreaterThan(0);
    expect(screen.getAllByText('20.03.2026, 11:00')).toHaveLength(4);
    expect(screen.getAllByText('21.03.2026, 11:00')).toHaveLength(2);
    expect(screen.getAllByText('21.03.2026, 12:00')).toHaveLength(2);
    expect(screen.getAllByText('Nicht verfügbar')).toHaveLength(2);
    const statusButton = screen.getAllByRole('button', {
      name: 'Status von Startseite ändern',
    })[0] as HTMLElement;
    expect(statusButton).toBeTruthy();
    expect(statusButton.className).toContain('min-h-11');
    expect(statusButton.className).toContain('min-w-11');
    expect(screen.queryByRole('button', { name: 'Status von Archiv ändern' })).toBeNull();

    fireEvent.click(statusButton);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Status ändern' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Entwurf' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Veröffentlicht Aktuell' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.getAllByText('Nachrichten').length).toBeGreaterThan(0);
    expect(screen.queryByText('News')).toBeNull();

    fireEvent.change(screen.getByLabelText('Status'), {
      target: { value: 'archived' },
    });

    const searchUpdater = navigateMock.mock.calls.at(-1)?.[0]?.search as
      ((current: Record<string, unknown>) => Record<string, unknown>) | undefined;
    searchState = searchUpdater?.(searchState) ?? searchState;
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'content-2',
            contentType: 'poi.point-of-interest',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            title: 'Archiv',
            author: 'Redaktion',
            payload: { blocks: ['A'] },
            status: 'archived',
            access: {
              state: 'read_only',
              canRead: true,
              canCreate: true,
              canUpdate: false,
              reasonCode: 'content_update_missing',
              organizationIds: ['org-1'],
              sourceKinds: ['group_role'],
            },
          },
        ],
        pagination: { page: 1, pageSize: 25, total: 1 },
      })
    );
    view.rerender(<ContentListPage />);

    expect(useContentsMock).toHaveBeenLastCalledWith(
      {
        page: 1,
        pageSize: 25,
        status: 'archived',
        sortBy: 'updatedAt',
        sortDirection: 'desc',
        visibleTypes: DEFAULT_VISIBLE_TYPES,
      },
      { enabled: true }
    );
    expect(screen.getAllByText('Archiv').length).toBeGreaterThan(0);
  });

  it.each([
    ['news.article', 'Neue Nachricht', '/admin/news/new', 'news.read', 'news.create'],
    [
      'events.event-record',
      'Neue Veranstaltung',
      '/admin/events/new',
      'events.read',
      'events.create',
    ],
    ['poi.point-of-interest', 'Neuer Ort', '/admin/poi/new', 'poi.read', 'poi.create'],
    ['surveys.survey', 'Neue Umfrage', '/admin/surveys/new', 'surveys.read', 'surveys.create'],
    ['faq.faq', 'Neuer FAQ-Eintrag', '/admin/faq/new', 'faq.read', 'faq.create'],
    [
      'generic-items.generic-item',
      'Neuer generischer Inhalt',
      '/admin/generic-items/new',
      'generic-items.read',
      'generic-items.create',
    ],
    [
      'cockpit-cards.cockpit-card',
      'Neue Kachel',
      '/admin/cockpit-cards/new',
      'cockpit-cards.read',
      'cockpit-cards.create',
    ],
    [
      'projects.project',
      'Neues Projekt',
      '/admin/projects/new',
      'projects.read',
      'projects.create',
    ],
  ])('links directly to the filtered %s editor', (type, label, path, readAction, createAction) => {
    searchState = { type };
    useContentsMock.mockReturnValue(createContentsApiResult());
    const access = useContentAccessMock();
    useContentAccessMock.mockReturnValue({
      ...access,
      permissionActions: [...access.permissionActions, readAction, createAction],
    });

    render(<ContentListPage />);

    expect(screen.getByRole('link', { name: label }).getAttribute('href')).toBe(path);
    expect(screen.queryByRole('link', { name: 'Neuer Inhalt' })).toBeNull();
  });

  it.each([false, true])(
    'matches the static page list and row link to the module assignment %s',
    (assigned) => {
      const auth = useAuthMock();
      const assignedModules = assigned ? ['static-pages'] : [];
      useAuthMock.mockReturnValue({ ...auth, user: { ...auth.user, assignedModules } });
      const access = useContentAccessMock();
      useContentAccessMock.mockReturnValue({
        ...access,
        permissionActions: [...access.permissionActions, 'static-pages.read'],
      });
      useContentsMock.mockReturnValue(
        createContentsApiResult({
          contents: [
            {
              id: '27',
              title: 'impressum (5.1)',
              contentType: 'static-pages.page',
              createdAt: '',
              updatedAt: '2026-03-21T10:00:00Z',
              status: 'published',
              payload: {},
            },
          ],
        })
      );

      render(<ContentListPage />);

      const links = screen.queryAllByRole('link', { name: 'impressum (5.1)' });
      expect(useContentsMock.mock.lastCall?.[0].visibleTypes.includes('static-pages.page')).toBe(
        assigned
      );
      if (assigned) {
        expect(links[0]?.getAttribute('href')).toBe('/admin/static-pages/27');
        expect(screen.getAllByText('Nicht verfügbar').length).toBeGreaterThan(0);
      } else {
        expect(links).toHaveLength(0);
      }
    }
  );

  it('keeps the general creation flow when the filtered type cannot be created', () => {
    searchState = { type: 'faq.faq' };
    useContentsMock.mockReturnValue(createContentsApiResult());

    render(<ContentListPage />);

    expect(screen.getByRole('link', { name: 'Neuer Inhalt' }).getAttribute('href')).toBe(
      '/admin/content/new'
    );
  });

  it('places the collapsed author diagnostics after the content table', () => {
    useContentAccessMock.mockReturnValue({
      access: {
        state: 'editable',
        canRead: true,
        canCreate: true,
        canUpdate: true,
        canDelete: true,
        organizationIds: ['org-1'],
        sourceKinds: ['direct_role'],
      },
      permissionActions: ['content.read', 'iam.monitoring.read'],
      isLoading: false,
      error: null,
    });
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'content-1',
            contentType: 'generic',
            title: 'Startseite',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'Editor',
            payload: {},
            status: 'published',
            access: {
              state: 'editable',
              canRead: true,
              canCreate: true,
              canUpdate: true,
              canDelete: true,
              organizationIds: ['org-1'],
              sourceKinds: ['direct_role'],
            },
          },
        ],
        pagination: { page: 1, pageSize: 25, total: 1 },
      })
    );

    render(<ContentListPage />);

    const table = screen.getByRole('table', { name: 'Inhalte' });
    const toggle = screen.getByRole('button', { name: 'Mainserver-Autorendiagnose' });

    expect(table.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('does not load contents before content access has resolved', () => {
    renderWithUnresolvedContentAccess();
  });

  it('keeps a destructive result visible after navigation and consumes the route feedback', async () => {
    locationState = {
      preserved: 'value',
      studioActionFeedback: {
        kind: 'destructive-complete',
        resourceType: 'events',
        resourceId: 'event-42',
      },
    };
    useContentsMock.mockReturnValue(createContentsApiResult());

    render(<ContentListPage />);

    expect(await screen.findByText('Inhalt gelöscht')).toBeTruthy();
    expect(
      screen.getByText('Der Inhalt mit der ID event-42 wurde endgültig gelöscht.')
    ).toBeTruthy();
    expect(navigateMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: '/admin/content', replace: true })
    );

    const navigation = navigateMock.mock.calls[0]?.[0] as {
      state: (previous: Record<string, unknown>) => Record<string, unknown>;
    };
    expect(navigation.state(locationState)).toEqual({
      preserved: 'value',
      studioActionFeedback: undefined,
    });
  });

  it('deletes a mainserver content row when delete permission exists', async () => {
    const refetch = vi.fn(async () => undefined);
    const content = {
      id: 'survey-1',
      contentType: 'surveys.survey',
      title: 'Beteiligung',
      publishedAt: '2026-03-21T10:00:00.000Z',
      createdAt: '2026-03-20T10:00:00.000Z',
      updatedAt: '2026-03-21T11:00:00.000Z',
      author: 'mainserver',
      credentialSource: 'organization',
      payload: { questionCount: 3 },
      status: 'published',
      access: {
        state: 'editable',
        canRead: true,
        canCreate: true,
        canUpdate: true,
        canDelete: true,
        organizationIds: ['org-1'],
        sourceKinds: ['direct_role'],
      },
    };
    const Harness = ({ enabled, canDelete = true }: { enabled: boolean; canDelete?: boolean }) => {
      const [isLoading, setIsLoading] = React.useState(false);
      useContentsMock.mockReturnValue(
        createContentsApiResult({
          contents: isLoading ? [] : [{ ...content, access: { ...content.access, canDelete } }],
          pagination: { page: 1, pageSize: 25, total: 1 },
          isLoading,
          refetch,
          refetchWithOutcome: async () => {
            setIsLoading(true);
            await refetch();
            return true;
          },
        })
      );
      return (
        <ContentListPage
          enabledMainserverMutationActions={enabled ? ['surveys.delete', 'surveys.update'] : []}
          principalControl={{ kind: 'fixed', value: 'organization', label: 'Organisation' }}
        />
      );
    };
    deleteSurveyMock.mockResolvedValue(undefined);

    const view = render(<Harness enabled={false} />);
    expect(
      (screen.getAllByRole('button', { name: 'Löschen' })[0] as HTMLButtonElement).disabled
    ).toBe(true);
    expect(screen.queryByRole('button', { name: /Status von Beteiligung ändern/ })).toBeNull();

    view.rerender(<Harness enabled canDelete={false} />);
    const denied = screen.getAllByRole('button', { name: 'Löschen' })[0];
    expect(denied?.matches(':disabled')).toBe(true);
    denied?.click();
    expect(screen.queryByRole('alertdialog')).toBeNull();

    view.rerender(<Harness enabled />);
    expect(
      screen.getAllByRole('button', { name: /Status von Beteiligung ändern/ }).length
    ).toBeGreaterThan(0);

    const deleteButton = screen.getAllByRole('button', { name: 'Löschen' })[0]!;
    expect(deleteButton.className).toContain('bg-action-destructive');
    expect(deleteButton.className).not.toContain('text-muted-foreground');
    deleteButton.focus();
    fireEvent.click(deleteButton);

    const dialog = screen.getByRole('alertdialog', { name: 'Inhalt endgültig löschen?' });
    expect(within(dialog).getByText(/Beteiligung/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => {
      expect(deleteSurveyMock).toHaveBeenCalledWith('survey-1', 'organization');
    });
    await waitFor(() => {
      expect(refetch).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Inhalte' }));
    });
  });

  it('routes faq deletion through the faq client', async () => {
    const refetch = vi.fn(async () => undefined);

    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'faq-1',
            contentType: 'faq.faq',
            title: 'FAQ',
            publishedAt: '2026-03-21T10:00:00.000Z',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'mainserver',
            payload: { languageCode: 'de', sortWeight: 0 },
            status: 'published',
            access: {
              state: 'editable',
              canRead: true,
              canCreate: true,
              canUpdate: true,
              canDelete: true,
              organizationIds: ['org-1'],
              sourceKinds: ['direct_role'],
            },
          },
        ],
        pagination: { page: 1, pageSize: 25, total: 1 },
        refetch,
        refetchWithOutcome: async () => {
          await refetch();
          return true;
        },
      })
    );
    deleteFaqMock.mockResolvedValue(undefined);
    useOrganizationContextMock.mockReturnValue({
      context: null,
      isLoading: false,
      isUpdating: false,
      error: null,
      refetch: vi.fn(),
      switchOrganization: vi.fn(),
    });

    render(<ContentListPage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Löschen' })[0]!);
    const dialog = screen.getByRole('alertdialog', { name: 'Inhalt endgültig löschen?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Löschen' }));

    await waitFor(() => {
      expect(deleteFaqMock).toHaveBeenCalledWith('faq-1', 'user');
    });
    await waitFor(() => {
      expect(refetch).toHaveBeenCalled();
    });
  });

  it('reports a refresh warning after a successful row deletion', async () => {
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'faq-1',
            contentType: 'faq.faq',
            title: 'FAQ',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'mainserver',
            payload: {},
            status: 'published',
            access: {
              state: 'editable',
              canRead: true,
              canCreate: true,
              canUpdate: true,
              canDelete: true,
              organizationIds: ['org-1'],
              sourceKinds: ['direct_role'],
            },
          },
        ],
        pagination: { page: 1, pageSize: 25, total: 1 },
        refetchWithOutcome: vi.fn(async () => false),
      })
    );
    deleteFaqMock.mockResolvedValue(undefined);

    render(<ContentListPage />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Löschen' })[0]!);
    const dialog = screen.getByRole('alertdialog', { name: 'Inhalt endgültig löschen?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Löschen' }));

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    expect(
      screen.getByText(
        'Die Löschung war erfolgreich, aber die Inhaltsliste konnte nicht aktualisiert werden.'
      )
    ).toBeTruthy();
  });

  it('keeps the row dialog open with a persistent error when deletion fails', async () => {
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'faq-1',
            contentType: 'faq.faq',
            title: 'FAQ',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'mainserver',
            payload: {},
            status: 'published',
            access: {
              state: 'editable',
              canRead: true,
              canCreate: true,
              canUpdate: true,
              canDelete: true,
              organizationIds: ['org-1'],
              sourceKinds: ['direct_role'],
            },
          },
        ],
        pagination: { page: 1, pageSize: 25, total: 1 },
      })
    );
    deleteFaqMock.mockRejectedValueOnce(new Error('delete failed'));

    render(<ContentListPage />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Löschen' })[0]!);
    const dialog = screen.getByRole('alertdialog', { name: 'Inhalt endgültig löschen?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Löschen' }));

    expect((await within(dialog).findByRole('alert')).textContent).toContain(
      'Der Inhalt konnte nicht gelöscht werden.'
    );
    expect(screen.getByRole('alertdialog', { name: 'Inhalt endgültig löschen?' })).toBeTruthy();
  });

  it('encodes content ids when building row detail links', () => {
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'news/with?#slug',
            contentType: 'news.article',
            title: 'Reservierte Zeichen',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'Editor',
            payload: {},
            status: 'published',
            access: {
              state: 'editable',
              canRead: true,
              canCreate: true,
              canUpdate: true,
              canDelete: true,
              organizationIds: ['org-1'],
              sourceKinds: ['direct_role'],
            },
          },
        ],
        pagination: { page: 1, pageSize: 25, total: 1 },
      })
    );

    render(<ContentListPage />);

    expect(
      screen
        .getAllByRole('link', { name: 'Reservierte Zeichen bearbeiten' })[0]
        ?.getAttribute('href')
    ).toBe('/admin/news/news%2Fwith%3F%23slug');
  });

  it('shows loading, empty and error states', () => {
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        error: { code: 'database_unavailable' },
      })
    );

    const { rerender } = render(<ContentListPage />);
    expect(
      screen.getByText(
        'Die Inhaltsdaten konnten wegen eines Datenbankproblems nicht verarbeitet werden.'
      )
    ).toBeTruthy();
    expect(screen.queryByText('Noch keine Inhalte vorhanden')).toBeNull();

    useContentsMock.mockReturnValue(createContentsApiResult());
    rerender(<ContentListPage />);
    expect(screen.getByText('Noch keine Inhalte vorhanden')).toBeTruthy();

    useContentsMock.mockReturnValue(
      createContentsApiResult({
        isLoading: true,
      })
    );

    rerender(<ContentListPage />);
    expect(screen.getByText('Inhalte werden geladen ...')).toBeTruthy();
  });

  it('announces a list refresh while keeping the current rows and filters visible', () => {
    const contents = [
      {
        id: 'news-1',
        contentType: 'news.article',
        title: 'Gemeindefest',
        createdAt: '2026-03-20T10:00:00.000Z',
        updatedAt: '2026-03-21T11:00:00.000Z',
        author: 'Editor',
        payload: {},
        status: 'published',
      },
    ];
    useContentsMock.mockReturnValue(createContentsApiResult({ contents, isRefreshing: true }));
    const { rerender } = render(<ContentListPage />);

    expect(screen.getByText('Inhalte werden aktualisiert …').closest('[role="status"]')).toBeTruthy();
    expect(screen.getAllByText('Gemeindefest').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Aktualisieren' })).toBeTruthy();
    expect(screen.queryByText('Inhalte werden geladen ...')).toBeNull();

    useContentsMock.mockReturnValue(createContentsApiResult({ contents }));
    rerender(<ContentListPage />);
    expect(screen.queryByText('Inhalte werden aktualisiert …')).toBeNull();
  });

  it('explains an upstream failure with a support reference instead of an empty list message', () => {
    useContentsMock.mockReturnValue(createContentsApiResult({
      error: {
        code: 'internal_error',
        status: 503,
        safeDetails: { sync_error_code: 'network_error', run_id: 'sync-1' },
      },
    }));

    render(<ContentListPage />);

    expect(screen.getByText(/Der Mainserver war beim Abgleich nicht erreichbar/)).toBeTruthy();
    expect(screen.getByText('Abgleichreferenz für den Support sync-1')).toBeTruthy();
    expect(screen.queryByText('Noch keine Inhalte vorhanden')).toBeNull();
  });

  it('shows the projection sync status and triggers a manual refresh', async () => {
    const refreshProjection = vi.fn(async () => true);
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        metadata: {
          mainserverSyncStates: [
            {
              contentType: 'news.article',
              lastSucceededAt: '2026-06-24T08:00:00.000Z',
              isStale: true,
              isSyncRunning: false,
              hasSnapshot: true,
              lastErrorCode: 'mainserver_unavailable',
            },
          ],
          hasStaleMainserverContent: true,
          hasBlockingSyncGap: false,
          hasRunningMainserverSync: false,
          isTotalFinal: false,
        },
        refreshProjection,
      })
    );

    render(<ContentListPage />);

    expect(screen.getAllByText(/letzten erfolgreichen Abgleich/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/unvollständig/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' }));

    await waitFor(() => {
      expect(refreshProjection).toHaveBeenCalledWith({ force: true });
    });
  });

  it('does not show a sync status for a fresh completed projection', () => {
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        metadata: {
          mainserverSyncStates: [
            {
              contentType: 'news.article',
              lastSucceededAt: '2026-06-24T08:00:00.000Z',
              isStale: false,
              isSyncRunning: false,
              hasSnapshot: true,
            },
          ],
          hasStaleMainserverContent: false,
          hasBlockingSyncGap: false,
          hasRunningMainserverSync: false,
        },
      })
    );

    render(<ContentListPage />);

    expect(screen.queryByText(/letzter erfolgreicher Mainserver-Abgleich/i)).toBeNull();
  });

  it('only clamps the URL page after the requested result has a final total', () => {
    searchState = { type: 'news.article', status: 'published', page: 4, pageSize: 25 };
    const pagination = { page: 4, pageSize: 25, total: 40 };
    const metadata = {
      mainserverSyncStates: [],
      hasStaleMainserverContent: false,
      hasBlockingSyncGap: false,
      hasRunningMainserverSync: true,
      isTotalFinal: false,
    };
    useContentsMock.mockReturnValue(createContentsApiResult({ pagination, metadata }));
    const view = render(<ContentListPage />);
    expect(navigateMock).not.toHaveBeenCalled();

    useContentsMock.mockReturnValue(
      createContentsApiResult({
        pagination,
        metadata: { ...metadata, hasRunningMainserverSync: false, isTotalFinal: true },
      })
    );
    view.rerender(<ContentListPage />);
    expect(navigateMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: '/admin/content', replace: true })
    );
    expect(navigateMock.mock.lastCall?.[0]?.search(searchState)).toMatchObject({
      type: 'news.article',
      status: 'published',
      page: 2,
      pageSize: 25,
    });
  });

  it('navigates materialized local pages without presenting a final page count', () => {
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'news-1',
            contentType: 'news.article',
            title: 'Erste Nachricht',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T10:00:00.000Z',
            author: 'Editor',
            payload: {},
            status: 'published',
          },
        ],
        pagination: { page: 1, pageSize: 1, total: 2 },
        metadata: {
          mainserverSyncStates: [],
          hasStaleMainserverContent: false,
          hasBlockingSyncGap: false,
          hasRunningMainserverSync: true,
          isTotalFinal: false,
        },
      })
    );

    render(<ContentListPage />);

    expect(screen.getByRole('navigation', { name: 'Inhaltsseiten' })).toBeTruthy();
    expect(screen.getByText('Lokale Seite 1')).toBeTruthy();
    expect(screen.queryByText('Seite 1 von 2')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));

    expect(navigateMock).toHaveBeenCalled();
    const searchUpdater = navigateMock.mock.calls[0]?.[0]?.search as
      ((current: Record<string, unknown>) => Record<string, unknown>) | undefined;
    expect(searchUpdater?.({})).toEqual(expect.objectContaining({ page: 2 }));
  });

  it('filters by status and falls back to the generic load error for unknown errors', () => {
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'content-1',
            contentType: 'news.article',
            title: 'Startseite',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'Editor',
            payload: { long: 'x'.repeat(100) },
            status: 'draft',
          },
          {
            id: 'content-2',
            contentType: 'events.event-record',
            title: 'Live',
            publishedAt: 'invalid-date',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'Redaktion',
            payload: { hero: 'Willkommen' },
            status: 'published',
          },
        ],
        error: { code: 'unexpected_error' },
        pagination: { page: 1, pageSize: 25, total: 2 },
      })
    );

    render(<ContentListPage />);

    expect(screen.getByText('Inhalte konnten nicht geladen werden.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Status'), {
      target: { value: 'published' },
    });

    const searchUpdater = navigateMock.mock.calls.at(-1)?.[0]?.search as
      ((current: Record<string, unknown>) => Record<string, unknown>) | undefined;
    expect(searchUpdater?.(searchState)).toEqual({
      page: 1,
      pageSize: 25,
      status: 'published',
    });
  });

  it('renders forbidden errors and hides cached rows without current content access', () => {
    useContentAccessMock.mockReturnValue({
      access: {
        state: 'server_denied',
        canRead: false,
        canCreate: false,
        canUpdate: false,
        reasonCode: 'server_forbidden',
        organizationIds: [],
        sourceKinds: [],
      },
      permissionActions: ['news.read'],
      isLoading: false,
      error: { code: 'forbidden', status: 403, message: 'forbidden' },
    });
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'content-3',
            contentType: 'news.article',
            title: 'Bedingungen',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'Compliance',
            payload: undefined,
            status: 'approved',
            access: {
              state: 'server_denied',
              canRead: false,
              canCreate: false,
              canUpdate: false,
              reasonCode: 'server_forbidden',
              organizationIds: [],
              sourceKinds: [],
            },
          },
        ],
        error: { code: 'forbidden' },
        pagination: { page: 1, pageSize: 25, total: 1 },
      })
    );

    render(<ContentListPage />);

    expect(screen.getByText('Unzureichende Berechtigungen für diese Inhaltsaktion.')).toBeTruthy();
    expect(screen.queryByText(/Aktueller Zugriffsstatus:/)).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Neuer Inhalt' }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(screen.queryByRole('link', { name: 'Bedingungen' })).toBeNull();
    expect(screen.queryByText('Bedingungen')).toBeNull();
  });

  it('keeps Mainserver row mutations disabled without a resolved author context', () => {
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'news-1',
            contentType: 'news.article',
            title: 'Kontextlos lesbar',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'Redaktion',
            credentialSource: 'user',
            payload: {},
            status: 'draft',
            access: {
              state: 'editable',
              canRead: true,
              canCreate: true,
              canUpdate: true,
              canDelete: true,
              organizationIds: [],
              sourceKinds: ['direct_role'],
            },
          },
        ],
        pagination: { page: 1, pageSize: 25, total: 1 },
      })
    );

    render(
      <ContentListPage
        enabledMainserverMutationActions={['news.update', 'news.delete']}
        principalControl={undefined}
      />
    );

    expect(
      screen.queryByRole('button', { name: /Status von Kontextlos lesbar ändern/ })
    ).toBeNull();
    expect(
      (screen.getAllByRole('button', { name: 'Löschen' })[0] as HTMLButtonElement).disabled
    ).toBe(true);
    expect(
      screen.getAllByRole('link', { name: 'Kontextlos lesbar bearbeiten' }).length
    ).toBeGreaterThan(0);
  });

  it('explains when content can be read but category options cannot', async () => {
    listCategoriesMock.mockRejectedValueOnce(Object.assign(new Error('forbidden'), { code: 'forbidden' }));
    useContentsMock.mockReturnValue(createContentsApiResult());
    render(<ContentListPage />);

    expect(await screen.findByText(/Leseberechtigung für Kategorien/)).toBeTruthy();
    const trigger = screen.getByLabelText<HTMLButtonElement>('Kategorie', { selector: 'button' });
    expect(trigger.disabled).toBe(true);
    expect(useContentsMock).toHaveBeenCalledWith(DEFAULT_QUERY, { enabled: true });
  });

  it('shows distinct labels for categories with the same name', async () => {
    useContentsMock.mockReturnValue(createContentsApiResult());
    render(<ContentListPage />);

    const trigger = screen.getByLabelText<HTMLButtonElement>('Kategorie', { selector: 'button' });
    await waitFor(() => expect(trigger.disabled).toBe(false));
    fireEvent.click(trigger);
    expect(screen.getByRole('option', { name: 'Kultur (ID 21)' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Kultur (ID 22)' })).toBeTruthy();
  });

  it('explains the limit and lets users transfer a visible item individually', async () => {
    useContentAccessMock.mockReturnValue({
      access: { canCreate: false },
      permissionActions: ['news.read', 'content.transferOwnership'],
      isLoading: false,
      error: null,
    });
    useContentsMock.mockReturnValue(createContentsApiResult({
      contents: [{
        id: '1', contentType: 'news.article', title: 'Artikel 1',
        historyRef: 'mainserver:news:1', credentialSource: 'user',
        status: 'draft', payload: {}, author: 'Redaktion',
        createdAt: '2026-03-20T10:00:00.000Z',
        updatedAt: '2026-03-21T11:00:00.000Z',
      }],
      metadata: {
        mainserverSyncStates: [],
        isTotalFinal: true,
        selectionLimit: 5_000,
      },
    }));

    render(<ContentListPage enabledMainserverMutationActions={['content.transferOwnership']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Inhalte zur Übertragung auswählen' }));

    const selectAll = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Treffer auf allen Seiten auswählen',
    });
    expect(selectAll.disabled).toBe(true);
    expect(screen.getByText(/Listenlimit von 5\.000 Inhalten pro Typ ist erreicht/)).toBeTruthy();
    const row = screen.getAllByRole('checkbox', { name: 'Inhalte: Zeile news.article:1 auswählen' })[0];
    if (!row) throw new Error('Expected an individual selection checkbox');
    fireEvent.click(row);
    expect(screen.getByText('Ausgewählt: 1')).toBeTruthy();

    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/operations/')) {
        return Response.json({ data: { providerOutcome: 'succeeded', reconciliationStatus: 'complete' } });
      }
      if (url.endsWith('/transfer')) return Response.json({});
      const data = url.includes('type=organization')
        ? [{ principal: { type: 'organization', id: 'target' }, displayName: 'Redaktion' }]
        : [];
      return Response.json(
        { data, pagination: { total: data.length } },
        { headers: { 'X-SVA-Context-Binding': 'v1.test' } }
      );
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Auswahl übertragen' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Inhalte übertragen' }));
    fireEvent.click(dialog.getByRole('combobox', { name: /Neuer Inhaber/ }));
    fireEvent.click(await dialog.findByRole('option', { name: /Redaktion/ }));
    fireEvent.click(dialog.getByRole('checkbox', { name: /Ich bestätige die Übertragung/ }));
    fireEvent.click(dialog.getByRole('button', { name: 'Jetzt übertragen' }));

    const result = await screen.findByRole('heading', { name: 'Ergebnis der Übertragung' });
    expect(await screen.findByText('Übertragen', { selector: 'li span' })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(result));
  });

  it('keeps a closed unfinished job and refreshes the current list after it resumes', async () => {
    useContentAccessMock.mockReturnValue({
      access: { canCreate: false },
      permissionActions: ['news.read', 'content.transferOwnership'],
      isLoading: false,
      error: null,
    });
    const { id, instanceId } = useAuthMock().user;
    const storageKey = `studio.content-transfer.v1:${JSON.stringify([instanceId, id, 'org-1'])}`;
    window.sessionStorage.setItem(storageKey, JSON.stringify({
      binding: 'v1.test',
      target: { type: 'organization', id: 'target' },
      operations: [{
        item: {
          id: '1', contentType: 'news.article', title: 'Artikel 1',
          historyRef: 'mainserver:news:1', principal: 'user',
        },
        operationId: '56cdbc0d-bb6e-4cbd-956c-a716dbef35c0',
        status: 'queued',
      }],
    }));
    const oldRefetch = vi.fn(async () => undefined);
    const currentRefetch = vi.fn(async () => undefined);
    let complete: (response: Response) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => {
      complete = resolve;
    })));
    useContentsMock.mockReturnValue(createContentsApiResult({ refetch: oldRefetch }));
    const renderPage = () => (
      <ContentListPage enabledMainserverMutationActions={['content.transferOwnership']} />
    );
    const view = render(renderPage());

    fireEvent.click(screen.getByRole('button', { name: 'Ergebnis schließen' }));
    expect(screen.queryByRole('heading', { name: 'Ergebnis der Übertragung' })).toBeNull();
    expect(window.sessionStorage.getItem(storageKey)).toContain('"status":"queued"');
    fireEvent.click(screen.getByRole('button', { name: 'Offenen Auftrag anzeigen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Auftrag fortsetzen' }));

    searchState = { page: 2, categoryId: '21' };
    useContentsMock.mockReturnValue(createContentsApiResult({ refetch: currentRefetch }));
    view.rerender(renderPage());
    await act(async () => complete(Response.json({ error: 'forbidden' }, { status: 403 })));

    expect(screen.getByText('Abgelehnt')).toBeTruthy();
    expect(currentRefetch).toHaveBeenCalledOnce();
    expect(oldRefetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ergebnis schließen' }));
    expect(window.sessionStorage.getItem(storageKey)).toBeNull();
  });

  it('preserves transfer selections across pages, then excludes a row from all filtered hits', async () => {
    useContentAccessMock.mockReturnValue({
      access: { canCreate: false },
      permissionActions: ['news.read', 'content.transferOwnership'],
      isLoading: false,
      error: null,
    });
    const item = (id: string) => ({
      id, contentType: 'news.article', title: `Artikel ${id}`,
      createdAt: '2026-03-20T10:00:00.000Z',
      updatedAt: '2026-03-21T11:00:00.000Z',
      historyRef: `mainserver:news:${id}`,
      author: 'Redaktion', credentialSource: 'user', payload: {}, status: 'draft',
    });
    const setPage = (page: number, categoryId = 'category/1') => {
      searchState = { page, pageSize: 1, categoryId };
      useContentsMock.mockReturnValue(createContentsApiResult({
        contents: [item(String(page))],
        pagination: { page, pageSize: 1, total: 3 },
      }));
    };
    listSelectionMock.mockResolvedValue({ data: ['1', '2', '3'].map(item) });
    setPage(1);
    const renderPage = () => (
      <ContentListPage enabledMainserverMutationActions={['content.transferOwnership']} />
    );
    const view = render(renderPage());
    fireEvent.click(screen.getByRole('button', { name: 'Inhalte zur Übertragung auswählen' }));
    const row1 = screen.getAllByRole('checkbox', { name: 'Inhalte: Zeile news.article:1 auswählen' })[0];
    if (!row1) throw new Error('Missing transfer checkbox for row 1');
    fireEvent.click(row1);
    expect(screen.getByText('Ausgewählt: 1')).toBeTruthy();

    vi.stubGlobal('fetch', vi.fn(async () =>
      Response.json({ data: [], pagination: { total: 0 } })
    ));
    const reviewButton = screen.getByRole('button', { name: 'Auswahl übertragen' });
    fireEvent.click(reviewButton);
    const dialog = screen.getByRole('dialog', { name: 'Inhalte übertragen' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(document.activeElement).toBe(reviewButton));

    setPage(2);
    view.rerender(renderPage());
    expect(screen.getByText('Ausgewählt: 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Treffer auf allen Seiten auswählen' }));
    await waitFor(() => expect(screen.getByText('Ausgewählt: 3')).toBeTruthy());
    expect(listSelectionMock).toHaveBeenCalledWith(expect.objectContaining({ categoryId: 'category/1' }));
    const row2 = screen.getAllByRole('checkbox', { name: 'Inhalte: Zeile news.article:2 auswählen' })[0];
    if (!row2) throw new Error('Missing transfer checkbox for row 2');
    fireEvent.click(row2);
    expect(screen.getByText('Ausgewählt: 2')).toBeTruthy();

    setPage(1, '22');
    view.rerender(renderPage());
    expect(screen.queryByText('Ausgewählt: 2')).toBeNull();
    expect(screen.getByRole('button', { name: 'Inhalte zur Übertragung auswählen' })).toBeTruthy();

    // Returning to a previous filter must still discard its original in-flight request.
    let resolveSelection: (result: { data: ReturnType<typeof item>[] }) => void = () => undefined;
    listSelectionMock.mockReturnValueOnce(new Promise((resolve) => { resolveSelection = resolve; }));
    fireEvent.click(screen.getByRole('button', { name: 'Inhalte zur Übertragung auswählen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Treffer auf allen Seiten auswählen' }));
    setPage(1, '21');
    view.rerender(renderPage());
    setPage(1, '22');
    view.rerender(renderPage());
    fireEvent.click(screen.getByRole('button', { name: 'Inhalte zur Übertragung auswählen' }));
    await act(async () => resolveSelection({ data: [item('3')] }));
    expect(screen.getByText('Ausgewählt: 0')).toBeTruthy();
  });

  it('hydrates host list controls from route search state and updates canonical params', () => {
    searchState = {
      filters: { status: 'archived' },
      page: 2,
      pageSize: 1,
      sort: { field: 'updatedAt', direction: 'desc' },
    };

    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'content-1',
            contentType: 'news.article',
            title: 'Archiv alt',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T10:00:00.000Z',
            author: 'Editor',
            payload: { hero: 'A' },
            status: 'archived',
          },
          {
            id: 'content-2',
            contentType: 'news.article',
            title: 'Archiv neu',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-22T10:00:00.000Z',
            author: 'Editor',
            payload: { hero: 'B' },
            status: 'archived',
          },
        ],
        pagination: { page: 2, pageSize: 1, total: 2 },
      })
    );

    render(<ContentListPage />);

    expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('archived');
    fireEvent.change(screen.getByLabelText('Status'), {
      target: { value: 'published' },
    });

    expect(navigateMock).toHaveBeenCalled();

    const searchUpdater = navigateMock.mock.calls[0]?.[0]?.search as
      ((current: Record<string, unknown>) => Record<string, unknown>) | undefined;
    expect(searchUpdater).toBeTypeOf('function');
    expect(searchUpdater?.(searchState)).toEqual({
      page: 1,
      pageSize: 1,
      sort: '-updatedAt',
      status: 'published',
    });
  });

  it('bietet Nachrichten und Veranstaltungen als Schnellfilter ohne Dropdown-Duplikate an', () => {
    searchState = {
      status: 'published',
      page: 4,
      pageSize: 50,
      sortBy: 'title',
      sortDirection: 'asc',
    };
    useContentsMock.mockReturnValue(createContentsApiResult());

    render(<ContentListPage />);

    const quickFilterGroup = screen.getByRole('group', {
      name: 'Schnellfilter nach Typ',
    });
    expect(within(quickFilterGroup).getByRole('button', { name: 'Alle' })).toBeTruthy();
    expect(within(quickFilterGroup).getByRole('button', { name: 'Nachrichten' })).toBeTruthy();
    expect(within(quickFilterGroup).getByRole('button', { name: 'Veranstaltungen' })).toBeTruthy();

    const typeSelect = screen.getByLabelText('Weitere Typen');
    expect(within(typeSelect).queryByRole('option', { name: 'Nachrichten' })).toBeNull();
    expect(within(typeSelect).queryByRole('option', { name: 'Veranstaltungen' })).toBeNull();
    expect(within(typeSelect).getByRole('option', { name: 'Orte' })).toBeTruthy();
    expect(within(typeSelect).getByRole('option', { name: 'FAQ' })).toBeTruthy();

    fireEvent.click(within(quickFilterGroup).getByRole('button', { name: 'Nachrichten' }));

    const searchUpdater = navigateMock.mock.calls.at(-1)?.[0]?.search as
      ((current: Record<string, unknown>) => Record<string, unknown>) | undefined;
    expect(searchUpdater?.(searchState)).toEqual({
      type: 'news.article',
      status: 'published',
      page: 1,
      pageSize: 50,
      sort: 'title',
    });
  });

  it('bildet aktiven Schnellfilter und weitere Typauswahl kanonisch ab', () => {
    searchState = {
      type: 'news.article',
      status: 'approved',
      page: 3,
      pageSize: 25,
    };
    useContentsMock.mockReturnValue(createContentsApiResult());

    render(<ContentListPage />);

    expect(screen.getByRole('button', { name: 'Nachrichten' }).getAttribute('aria-pressed')).toBe(
      'true'
    );
    expect(screen.getByRole('button', { name: 'Alle' }).getAttribute('aria-pressed')).toBe('false');
    expect((screen.getByLabelText('Weitere Typen') as HTMLSelectElement).value).toBe('');

    fireEvent.change(screen.getByLabelText('Weitere Typen'), {
      target: { value: 'poi.point-of-interest' },
    });

    const searchUpdater = navigateMock.mock.calls.at(-1)?.[0]?.search as
      ((current: Record<string, unknown>) => Record<string, unknown>) | undefined;
    expect(searchUpdater?.(searchState)).toEqual({
      type: 'poi.point-of-interest',
      status: 'approved',
      page: 1,
      pageSize: 25,
    });
  });

  it('carries the POI voucher filter through query and pagination and removes it on type change', () => {
    searchState = { type: 'vouchers.voucher', poiId: ' 33394 ', page: 2 };
    useContentsMock.mockReturnValue(createContentsApiResult());
    render(<ContentListPage />);
    expect(useContentsMock).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'vouchers.voucher', poiId: '33394', page: 2 }),
      { enabled: true }
    );
    expect(readNormalizedRouteState(searchState)).toMatchObject({ poiId: '33394' });
    expect(updateRouteState(searchState, { page: 3 })).toMatchObject({ poiId: '33394', page: 3 });
    expect(updateRouteState(searchState, { type: 'news.article' })).not.toHaveProperty('poiId');
  });

  it('clears only the voucher location filter and returns to the first page', () => {
    searchState = {
      type: 'vouchers.voucher',
      poiId: '33394',
      status: 'published',
      page: 3,
      pageSize: 50,
      sortBy: 'title',
      sortDirection: 'asc',
    };
    useContentsMock.mockReturnValue(createContentsApiResult());
    render(<ContentListPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Gutscheine aller Orte anzeigen' }));

    const updater = navigateMock.mock.calls.at(-1)?.[0]?.search as (
      current: Record<string, unknown>
    ) => Record<string, unknown>;
    expect(updater(searchState)).toEqual({
      type: 'vouchers.voucher',
      status: 'published',
      page: 1,
      pageSize: 50,
      sort: 'title',
    });
  });

  it('does not offer a location reset for an unfiltered voucher list', () => {
    searchState = { type: 'vouchers.voucher' };
    useContentsMock.mockReturnValue(createContentsApiResult());
    render(<ContentListPage />);
    expect(screen.queryByRole('button', { name: 'Gutscheine aller Orte anzeigen' })).toBeNull();
  });

  it('bindet den FAQ-Sprachfilter an URL und Listenabfrage und entfernt ihn bei Typwechsel', () => {
    searchState = {
      type: 'faq.faq',
      languageCode: ' DE ',
      status: 'published',
      page: 3,
      pageSize: 25,
    };
    useContentsMock.mockReturnValue(createContentsApiResult());

    render(<ContentListPage />);

    expect((screen.getByLabelText('Sprachcode') as HTMLInputElement).value).toBe('de');
    expect(useContentsMock).toHaveBeenCalledWith(
      {
        page: 3,
        pageSize: 25,
        type: 'faq.faq',
        languageCode: 'de',
        status: 'published',
        sortBy: undefined,
        sortDirection: 'desc',
        visibleTypes: DEFAULT_VISIBLE_TYPES,
      },
      { enabled: true }
    );

    fireEvent.change(screen.getByLabelText('Sprachcode'), { target: { value: ' EN-us ' } });
    const languageUpdater = navigateMock.mock.calls.at(-1)?.[0]?.search as
      ((current: Record<string, unknown>) => Record<string, unknown>) | undefined;
    expect(languageUpdater?.(searchState)).toEqual({
      type: 'faq.faq',
      languageCode: 'en-us',
      status: 'published',
      page: 1,
      pageSize: 25,
    });

    fireEvent.change(screen.getByLabelText('Sprachcode'), { target: { value: ' ' } });
    const clearLanguageUpdater = navigateMock.mock.calls.at(-1)?.[0]?.search as
      ((current: Record<string, unknown>) => Record<string, unknown>) | undefined;
    expect(clearLanguageUpdater?.(searchState)).toEqual({
      type: 'faq.faq',
      status: 'published',
      page: 1,
      pageSize: 25,
    });

    fireEvent.change(screen.getByLabelText('Weitere Typen'), {
      target: { value: 'poi.point-of-interest' },
    });
    const typeUpdater = navigateMock.mock.calls.at(-1)?.[0]?.search as
      ((current: Record<string, unknown>) => Record<string, unknown>) | undefined;
    expect(typeUpdater?.(searchState)).toEqual({
      type: 'poi.point-of-interest',
      status: 'published',
      page: 1,
      pageSize: 25,
    });
  });

  it.each(['faq.faq', 'cockpit-cards.cockpit-card'])(
    'keeps the default projected order for %s until the user sorts explicitly',
    (type) => {
      useContentsMock.mockReturnValue(createContentsApiResult());
      searchState = updateRouteState({}, { type });
      const view = render(<ContentListPage />);
      expect(useContentsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ type, sortBy: undefined }),
        { enabled: true }
      );

      searchState = { type, sort: { field: 'title', direction: 'asc' } };
      view.rerender(<ContentListPage />);
      expect(useContentsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ type, sortBy: 'title', sortDirection: 'asc' }),
        { enabled: true }
      );
      expect(updateRouteState(searchState, { page: 2 })).toMatchObject({ sort: 'title', page: 2 });
    }
  );

  it('zeigt den Sprachfilter ausschließlich für FAQ-Inhalte', () => {
    searchState = { type: 'news.article', languageCode: 'de' };
    useContentsMock.mockReturnValue(createContentsApiResult());

    render(<ContentListPage />);

    expect(screen.queryByLabelText('Sprachcode')).toBeNull();
    expect(useContentsMock).toHaveBeenCalledWith(
      expect.not.objectContaining({ languageCode: expect.anything() }),
      { enabled: true }
    );
  });

  it('blendet Schnellfilter ohne typbezogene Leseberechtigung aus', () => {
    useContentAccessMock.mockReturnValue({
      access: {
        state: 'editable',
        canRead: true,
        canCreate: true,
        canUpdate: true,
        canDelete: true,
        organizationIds: ['org-1'],
        sourceKinds: ['direct_role'],
      },
      permissionActions: ['content.read', 'news.read', 'poi.read'],
      isLoading: false,
      error: null,
    });
    useContentsMock.mockReturnValue(createContentsApiResult());

    render(<ContentListPage />);

    const quickFilterGroup = screen.getByRole('group', {
      name: 'Schnellfilter nach Typ',
    });
    expect(within(quickFilterGroup).getByRole('button', { name: 'Nachrichten' })).toBeTruthy();
    expect(within(quickFilterGroup).queryByRole('button', { name: 'Veranstaltungen' })).toBeNull();
    expect(
      within(screen.getByLabelText('Weitere Typen')).getByRole('option', { name: 'Orte' })
    ).toBeTruthy();
  });

  it('keeps the content list query reference stable across rerenders without search changes', () => {
    renderWithStableQuerySearchState();
  });

  it('updates the content list query when readable content types resolve', () => {
    searchState = {
      filters: { status: 'all' },
      sort: { field: 'updatedAt', direction: 'desc' },
      page: 1,
      pageSize: 25,
    };

    useContentAccessMock.mockReturnValueOnce(createPendingAccessResult()).mockReturnValue({
      access: {
        state: 'editable',
        canRead: true,
        canCreate: true,
        canUpdate: true,
        canDelete: true,
        organizationIds: ['org-1'],
        sourceKinds: ['direct_role'],
      },
      permissionActions: [
        'content.read',
        'content.create',
        'faq.read',
        'faq.delete',
        'news.read',
        'news.create',
        'news.update',
        'news.delete',
        'poi.read',
        'poi.create',
        'poi.delete',
        'events.read',
        'events.create',
        'events.delete',
        'surveys.read',
      ],
      isLoading: false,
      error: null,
    });
    useContentsMock.mockReturnValue(createContentsApiResult());

    const view = render(<ContentListPage />);
    view.rerender(<ContentListPage />);

    expect(useContentsMock.mock.calls[0]?.[0]).toEqual(DISABLED_QUERY);
    expect(useContentsMock.mock.calls[1]?.[0]).toEqual(DEFAULT_QUERY);
  });

  it('normalizes legacy query aliases from route search state into canonical list controls', () => {
    searchState = {
      status: 'published',
      page: '2',
      pageSize: '1',
      sorting: '-updatedAt',
    };

    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'content-1',
            contentType: 'news.article',
            title: 'Live alt',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T10:00:00.000Z',
            author: 'Editor',
            payload: { hero: 'A' },
            status: 'published',
          },
          {
            id: 'content-2',
            contentType: 'news.article',
            title: 'Live neu',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-22T10:00:00.000Z',
            author: 'Editor',
            payload: { hero: 'B' },
            status: 'published',
          },
        ],
        pagination: { page: 2, pageSize: 1, total: 2 },
      })
    );

    render(<ContentListPage />);

    expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('published');
    expect(useContentsMock).toHaveBeenCalledWith(
      {
        page: 2,
        pageSize: 1,
        status: 'published',
        sortBy: 'updatedAt',
        sortDirection: 'desc',
        visibleTypes: [
          'generic',
          'news.article',
          'events.event-record',
          'faq.faq',
          'poi.point-of-interest',
          'surveys.survey',
        ],
      },
      { enabled: true }
    );
  });

  it('hides generic bulk actions for mainserver-backed content items', async () => {
    searchState = {
      filters: { status: 'all' },
      page: 1,
      pageSize: 2,
      sort: { field: 'updatedAt', direction: 'desc' },
    };

    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'content-1',
            contentType: 'news.article',
            title: 'Startseite',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-23T10:00:00.000Z',
            author: 'Editor',
            payload: { hero: 'A' },
            status: 'draft',
          },
          {
            id: 'content-2',
            contentType: 'poi.point-of-interest',
            title: 'Archiv',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-22T10:00:00.000Z',
            author: 'Editor',
            payload: { hero: 'B' },
            status: 'published',
          },
        ],
        pagination: { page: 1, pageSize: 2, total: 3 },
      })
    );

    render(<ContentListPage />);

    expect(screen.queryByRole('button', { name: 'Löschen (Auswahl)' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Archivieren (Auswahl)' })).toBeNull();
    expect(screen.queryAllByRole('checkbox', { name: /Inhalte:.*auswählen/ })).toHaveLength(0);
  });

  it('keeps selection on revalidation and clears open confirmations when the organization changes', () => {
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'local-1',
            contentType: 'generic',
            title: 'Lokaler Inhalt',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-23T10:00:00.000Z',
            author: 'Editor',
            payload: { hero: 'A' },
            status: 'draft',
          },
        ],
        pagination: { page: 1, pageSize: 1, total: 1 },
      })
    );
    useContentAccessMock.mockReturnValue({
      access: {
        state: 'editable',
        canRead: true,
        canCreate: true,
        canUpdate: true,
        canDelete: true,
        organizationIds: ['org-1'],
        sourceKinds: ['direct_role'],
      },
      permissionActions: ['content.read', 'content.archive', 'content.delete'],
      unscopedPermissionActions: ['content.read', 'content.archive', 'content.delete'],
      isLoading: false,
      error: null,
    });

    const view = render(<ContentListRoutePage />);

    expect(screen.getByRole('button', { name: 'Archivieren (Auswahl)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Löschen (Auswahl)' })).toBeTruthy();
    expect(
      screen.getAllByRole('checkbox', { name: 'Inhalte: Zeile local-1 auswählen' })
    ).toHaveLength(2);

    const rowCheckbox = () =>
      screen.getAllByRole<HTMLInputElement>('checkbox', {
        name: 'Inhalte: Zeile local-1 auswählen',
      })[0]!;
    fireEvent.click(rowCheckbox());
    expect(rowCheckbox().checked).toBe(true);

    const confirmedAccess = useContentAccessMock.getMockImplementation()!();
    const organization = useOrganizationContextMock.getMockImplementation()!();
    useOrganizationContextMock.mockReturnValue({ ...organization, isLoading: true });
    useContentAccessMock.mockReturnValue(createPendingAccessResult());
    view.rerender(<ContentListRoutePage />);
    expect(screen.queryByRole('button', { name: 'Archivieren (Auswahl)' })).toBeNull();

    useOrganizationContextMock.mockReturnValue(organization);
    useContentAccessMock.mockReturnValue(confirmedAccess);
    view.rerender(<ContentListRoutePage />);
    expect(rowCheckbox().checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Löschen (Auswahl)' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();

    useOrganizationContextMock.mockReturnValue({ ...organization, isUpdating: true });
    view.rerender(<ContentListRoutePage />);
    expect(screen.queryByRole('alertdialog')).toBeNull();

    useOrganizationContextMock.mockReturnValue({
      ...organization,
      context: { ...organization.context, activeOrganizationId: 'org-2' },
    });
    view.rerender(<ContentListRoutePage />);
    expect(rowCheckbox().checked).toBe(false);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('retains failed bulk deletions in the shared dialog until a retry succeeds', async () => {
    const deleteContents = vi
      .fn()
      .mockResolvedValueOnce({
        acceptedCount: 1,
        failedContentIds: ['local-2'],
        failedCount: 1,
        refreshFailed: false,
        skippedCount: 0,
      })
      .mockResolvedValueOnce({
        acceptedCount: 1,
        failedContentIds: [],
        failedCount: 0,
        refreshFailed: false,
        skippedCount: 0,
      });
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'local-1',
            contentType: 'generic',
            title: 'Lokaler Inhalt 1',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-23T10:00:00.000Z',
            author: 'Editor',
            payload: {},
            status: 'draft',
          },
          {
            id: 'local-2',
            contentType: 'generic',
            title: 'Lokaler Inhalt 2',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-23T10:00:00.000Z',
            author: 'Editor',
            payload: {},
            status: 'draft',
          },
        ],
        pagination: { page: 1, pageSize: 25, total: 2 },
        deleteContents,
      })
    );
    useContentAccessMock.mockReturnValue({
      access: null,
      permissionActions: ['content.read', 'content.delete'],
      unscopedPermissionActions: ['content.read', 'content.delete'],
      isLoading: false,
      error: null,
    });

    render(<ContentListPage />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Inhalte: Alle Zeilen auswählen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Löschen (Auswahl)' }));
    const dialog = screen.getByRole('alertdialog', {
      name: 'Ausgewählte Inhalte endgültig löschen?',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Löschen' }));

    expect((await within(dialog).findByRole('alert')).textContent).toContain(
      '1 Inhalte konnten nicht gelöscht werden.'
    );
    expect(deleteContents).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ contentIds: ['local-1', 'local-2'] })
    );

    fireEvent.click(within(dialog).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    expect(deleteContents).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ contentIds: ['local-2'] })
    );
    expect(screen.getByText('1 Inhalte wurden endgültig gelöscht.')).toBeTruthy();
  });

  it('hides local bulk mutations and selection when only scoped actions are available', async () => {
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'local-1',
            contentType: 'generic',
            title: 'Lokaler Inhalt',
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-23T10:00:00.000Z',
            author: 'Editor',
            payload: { hero: 'A' },
            status: 'draft',
          },
        ],
        pagination: { page: 1, pageSize: 1, total: 1 },
      })
    );
    useContentAccessMock.mockReturnValue({
      access: {
        state: 'editable',
        canRead: true,
        canCreate: false,
        canUpdate: true,
        canDelete: true,
        organizationIds: ['org-1'],
        sourceKinds: ['direct_role'],
      },
      permissionActions: ['content.read', 'content.archive', 'content.delete'],
      unscopedPermissionActions: ['content.read'],
      isLoading: false,
      error: null,
    });

    render(<ContentListPage />);

    expect(screen.queryByRole('button', { name: 'Archivieren (Auswahl)' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Löschen (Auswahl)' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Inhalte: Alle Zeilen auswählen' })).toBeNull();
  });

  it('uses a sentinel visible type when no readable content types are available', () => {
    useAuthMock.mockReturnValue({
      user: {
        id: 'user-1',
        instanceId: 'de-musterhausen',
        roles: ['system_admin'],
        permissionActions: [],
      },
    });
    useContentAccessMock.mockReturnValue({
      access: null,
      permissionActions: [],
      isLoading: false,
      error: null,
    });
    useContentsMock.mockReturnValue(createContentsApiResult());

    render(<ContentListPage />);

    expect(useContentsMock).toHaveBeenCalledWith(
      {
        page: 1,
        pageSize: 25,
        sortBy: 'updatedAt',
        sortDirection: 'desc',
        visibleTypes: ['__no_readable_content__'],
      },
      { enabled: false }
    );
  });

  it('waits for content access before requesting the content list while access is loading', () => {
    renderWithUnresolvedContentAccess();
  });

  it('waits for content access before requesting the content list before the first load starts', () => {
    renderWithUnresolvedContentAccess(false);
  });

  it('does not start the content list request before the auth session has resolved', () => {
    useAuthMock.mockReturnValue({
      user: null,
      isLoading: true,
      hasResolvedSession: false,
    });
    useContentAccessMock.mockReturnValue({
      access: null,
      permissionActions: [],
      isLoading: false,
      error: null,
    });
    useContentsMock.mockReturnValue(createContentsApiResult({ isLoading: false }));

    render(<ContentListPage />);

    expect(useContentsMock).toHaveBeenCalledWith(
      {
        page: 1,
        pageSize: 25,
        sortBy: 'updatedAt',
        sortDirection: 'desc',
        visibleTypes: ['__no_readable_content__'],
      },
      { enabled: false }
    );
    expect(screen.getByText('Inhalte werden geladen ...')).toBeTruthy();
  });

  it('normalizes legacy string sort params from route state before querying the content list', () => {
    searchState = {
      sort: '-title',
    };

    useContentsMock.mockReturnValue(createContentsApiResult());

    render(<ContentListPage />);

    expect(useContentsMock).toHaveBeenCalledWith(
      {
        page: 1,
        pageSize: 25,
        sortBy: 'title',
        sortDirection: 'desc',
        visibleTypes: [
          'generic',
          'news.article',
          'events.event-record',
          'faq.faq',
          'poi.point-of-interest',
          'surveys.survey',
        ],
      },
      { enabled: true }
    );
  });

  it('exposes only server-supported sort actions and resets the page on sort changes', () => {
    searchState = { page: 3, pageSize: 25 };
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            id: 'content-1',
            contentType: 'news.article',
            title: 'Startseite',
            publishedAt: undefined,
            createdAt: '2026-03-20T10:00:00.000Z',
            updatedAt: '2026-03-21T11:00:00.000Z',
            author: 'Editor',
            payload: {},
            status: 'published',
            access: {
              state: 'read_only',
              canRead: true,
              canCreate: false,
              canUpdate: false,
              organizationIds: [],
              sourceKinds: [],
            },
          },
        ],
        pagination: { page: 3, pageSize: 25, total: 51 },
      })
    );

    render(<ContentListPage />);

    expect(screen.queryByRole('button', { name: 'Typ' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Status' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Überschrift' }));

    const navigation = navigateMock.mock.calls.at(-1)?.[0] as {
      search: (current: Record<string, unknown>) => Record<string, unknown>;
    };
    expect(navigation.search({ page: 3, pageSize: 25 })).toMatchObject({
      page: 1,
      pageSize: 25,
      sort: 'title',
    });
  });
  const mutationRow = {
    id: 'item-1',
    contentType: 'news.article',
    title: 'Mutation entry',
    createdAt: '2026-10-07T12:00:00Z',
    updatedAt: '2026-10-07T12:00:00Z',
    author: 'Editor',
    payload: {},
    status: 'draft',
    credentialSource: 'user',
    access: {
      state: 'editable',
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      organizationIds: [],
      sourceKinds: [],
    },
  };

  it.each([true, false])(
    'deletes vouchers only with voucher permission and a non-blocking warning: %s',
    async (allowed) => {
      const remove = vi.fn(async () => undefined);
      const voucherIndex = registryDefinitions.findIndex(
        (definition) => definition.contentType === 'vouchers.voucher'
      );
      registryDefinitions[voucherIndex] = {
        ...registryDefinitions[voucherIndex]!,
        mutations: { delete: { requiredAction: 'vouchers.delete', execute: remove } },
      };
      const access = useContentAccessMock();
      useContentAccessMock.mockReturnValue({
        ...access,
        permissionActions: [
          ...access.permissionActions,
          'content.delete',
          'vouchers.read',
          ...(allowed ? ['vouchers.delete'] : []),
        ],
      });
      const refetchWithOutcome = vi.fn(async () => true);
      useContentsMock.mockReturnValue(
        createContentsApiResult({
          contents: [{ ...mutationRow, contentType: 'vouchers.voucher' }],
          refetchWithOutcome,
        })
      );
      render(<ContentListPage />);
      const button = screen.getAllByRole('button', { name: 'Löschen' })[0]! as HTMLButtonElement;
      expect(button.disabled).toBe(!allowed);
      if (!allowed) {
        expect(remove).not.toHaveBeenCalled();
        return;
      }
      fireEvent.click(button);
      const dialog = screen.getByRole('alertdialog');
      expect(within(dialog).getByText(/Restdaten.*verwaiste Verknüpfungen/)).toBeTruthy();
      expect(remove).not.toHaveBeenCalled();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
      expect(remove).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      fireEvent.click(screen.getAllByRole('button', { name: 'Löschen' })[0]!);
      const reopenedDialog = await screen.findByRole('alertdialog');
      fireEvent.click(within(reopenedDialog).getByRole('button', { name: 'Löschen' }));
      await waitFor(() => expect(remove).toHaveBeenCalledExactlyOnceWith('item-1', 'user'));
      await waitFor(() => expect(refetchWithOutcome).toHaveBeenCalledOnce());
    }
  );

  it('bulk deletes permitted vouchers through their own mutation and retries only failed rows', async () => {
    searchState = { type: 'vouchers.voucher' };
    const remove = vi
      .fn(async () => undefined)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('delete failed'));
    const voucherIndex = registryDefinitions.findIndex(
      (definition) => definition.contentType === 'vouchers.voucher'
    );
    registryDefinitions[voucherIndex] = {
      ...registryDefinitions[voucherIndex]!,
      mutations: { delete: { requiredAction: 'vouchers.delete', execute: remove } },
    };
    const access = useContentAccessMock();
    const setPermission = (allowed: boolean) =>
      useContentAccessMock.mockReturnValue({
        ...access,
        permissionActions: [
          'content.delete',
          'vouchers.read',
          ...(allowed ? ['vouchers.delete'] : []),
        ],
      });
    setPermission(false);
    const deleteContents = vi.fn();
    const refetchWithOutcome = vi.fn(async () => true);
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          { ...mutationRow, contentType: 'vouchers.voucher' },
          { ...mutationRow, contentType: 'vouchers.voucher', id: 'item-2' },
        ],
        deleteContents,
        refetchWithOutcome,
      })
    );

    const view = render(<ContentListPage />);
    const selectAll = 'Inhalte: Alle Zeilen auswählen';
    expect(screen.queryByRole('checkbox', { name: selectAll })).toBeNull();

    setPermission(true);
    view.rerender(<ContentListPage />);
    fireEvent.click(screen.getByRole('checkbox', { name: selectAll }));
    expect(screen.queryByRole('button', { name: 'Archivieren (Auswahl)' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Löschen (Auswahl)' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/2 ausgewählte Inhalte.*Restdaten/)).toBeTruthy();
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Löschen' }));

    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(remove.mock.calls).toEqual([
      ['item-1', 'user'],
      ['item-2', 'user'],
    ]);
    expect(within(dialog).getByText(/1 ausgewählte Inhalte/)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(remove).toHaveBeenCalledTimes(3);
    expect(remove).toHaveBeenLastCalledWith('item-2', 'user');
    expect(deleteContents).not.toHaveBeenCalled();
    expect(refetchWithOutcome).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['published', 'draft', 'Auswahl veröffentlichen'],
    ['draft', 'published', 'Auswahl ausblenden'],
  ] as const)(
    'sets voucher selection to %s with publish permission',
    async (target, source, label) => {
      searchState = { type: 'vouchers.voucher' };
      const execute = vi
        .fn(async () => undefined)
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('status update failed'));
      const index = registryDefinitions.findIndex(
        (definition) => definition.contentType === 'vouchers.voucher'
      );
      registryDefinitions[index] = {
        ...registryDefinitions[index]!,
        mutations: {
          delete: { requiredAction: 'vouchers.delete', execute: vi.fn() },
          status: {
            requiredAction: 'vouchers.publish',
            supportedStatuses: ['draft', 'published'],
            execute,
          },
        },
      };
      const refetchWithOutcome = vi.fn(async () => true);
      useContentsMock.mockReturnValue(
        createContentsApiResult({
          contents: [
            { ...mutationRow, contentType: 'vouchers.voucher', status: source },
            { ...mutationRow, contentType: 'vouchers.voucher', status: source, id: 'item-2' },
            {
              ...mutationRow,
              contentType: 'vouchers.voucher',
              status: target,
              id: 'item-3',
              access: { ...mutationRow.access, canUpdate: false },
            },
            {
              ...mutationRow,
              contentType: 'vouchers.voucher',
              status: source,
              id: 'item-4',
              access: { ...mutationRow.access, canUpdate: false },
            },
          ],
          refetchWithOutcome,
        })
      );
      const access = useContentAccessMock();
      useContentAccessMock.mockReturnValue({ ...access, permissionActions: ['vouchers.read'] });
      const view = render(<ContentListPage />);
      const selectAll = 'Inhalte: Alle Zeilen auswählen';
      expect(screen.queryByRole('checkbox', { name: selectAll })).toBeNull();

      useContentAccessMock.mockReturnValue({
        ...access,
        permissionActions: ['vouchers.read', 'vouchers.publish', 'vouchers.delete'],
      });
      view.rerender(<ContentListPage />);
      expect(screen.getByRole('button', { name: label })).toHaveProperty('disabled', true);
      fireEvent.click(screen.getByRole('checkbox', { name: selectAll }));
      expect(screen.getByRole('button', { name: label })).toHaveProperty('disabled', true);
      fireEvent.click(
        screen.getAllByRole('checkbox', { name: 'Inhalte: Zeile item-4 auswählen' })[0]!
      );
      expect(screen.getByRole('button', { name: label })).toHaveProperty('disabled', false);
      fireEvent.click(screen.getByRole('button', { name: label }));
      const dialog = screen.getByRole('alertdialog', { name: label });
      expect(within(dialog).getByText(/2 ausgewählte Gutscheine/)).toBeTruthy();
      fireEvent.click(within(dialog).getByRole('button', { name: label }));
      expect(await within(dialog).findByRole('alert')).toBeTruthy();
      expect(execute.mock.calls).toEqual([
        ['item-1', target, 'user'],
        ['item-2', target, 'user'],
      ]);
      fireEvent.click(within(dialog).getByRole('button', { name: label }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(execute).toHaveBeenCalledTimes(3);
      expect(execute).toHaveBeenLastCalledWith('item-2', target, 'user');
      expect(refetchWithOutcome).toHaveBeenCalledTimes(2);
    }
  );

  it('uses the shared list, dialog, delete and refresh path for an additional contribution', async () => {
    const remove = vi.fn(async () => undefined);
    const status = vi.fn(async () => undefined);
    registryDefinitions.push({
      contentType: 'sample.entry',
      displayName: 'Sample',
      requiredReadAction: 'sample.read',
      requiredCreateAction: 'sample.create',
      createPath: '/admin/sample/new',
      detailPath: '/admin/sample/$id',
      mutations: {
        delete: { requiredAction: 'sample.delete', execute: remove },
        status: {
          requiredAction: 'sample.update',
          supportedStatuses: ['draft', 'published'],
          execute: status,
        },
      },
    });
    const access = useContentAccessMock();
    useContentAccessMock.mockReturnValue({
      ...access,
      permissionActions: [
        ...access.permissionActions,
        'sample.read',
        'sample.create',
        'sample.delete',
        'sample.update',
      ],
    });
    const refetch = vi.fn(async () => undefined);
    const refetchWithOutcome = vi.fn(async () => true);
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [{ ...mutationRow, contentType: 'sample.entry' }],
        refetch,
        refetchWithOutcome,
      })
    );
    render(<ContentListPage />);
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Status von Mutation entry ändern' })[0]!
    );
    fireEvent.click(screen.getByRole('button', { name: 'Veröffentlicht' }));
    await waitFor(() =>
      expect(status).toHaveBeenCalledExactlyOnceWith('item-1', 'published', 'user')
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(refetch).toHaveBeenCalledOnce();
    fireEvent.click(screen.getAllByRole('button', { name: 'Löschen' })[0]!);
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Löschen' })
    );
    await waitFor(() => expect(remove).toHaveBeenCalledExactlyOnceWith('item-1', 'user'));
    await waitFor(() => expect(refetchWithOutcome).toHaveBeenCalledOnce());
  });

  it('does not offer or directly execute missing or removed capabilities', async () => {
    const index = registryDefinitions.findIndex(
      (definition) => definition.contentType === 'news.article'
    );
    registryDefinitions[index] = { ...registryDefinitions[index]!, mutations: undefined };
    useContentsMock.mockReturnValue(createContentsApiResult({ contents: [mutationRow] }));
    render(<ContentListPage />);
    expect(
      (screen.getAllByRole('button', { name: 'Löschen' })[0]! as HTMLButtonElement).disabled
    ).toBe(true);
    expect(screen.queryByRole('button', { name: 'Status von Mutation entry ändern' })).toBeNull();
    await expect(
      deleteMainserverItem('news.article', 'item-1', 'user', ['news.delete'], [])
    ).rejects.toThrow('unsupported_content_delete');
    registryDefinitions.splice(index, 1);
    await expect(
      deleteMainserverItem('news.article', 'item-1', 'user', ['news.delete'], [])
    ).rejects.toThrow('unsupported_content_delete');
    expect(deleteNewsMock).not.toHaveBeenCalled();
  });

  it('rechecks delete permission when the confirmation is submitted', async () => {
    useContentsMock.mockReturnValue(createContentsApiResult({ contents: [mutationRow] }));
    const view = render(<ContentListPage />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Löschen' })[0]!);
    const access = useContentAccessMock();
    useContentAccessMock.mockReturnValue({
      ...access,
      permissionActions: access.permissionActions.filter(
        (action: string) => action !== 'news.delete'
      ),
    });
    view.rerender(<ContentListPage />);
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Löschen' })
    );
    await waitFor(() =>
      expect(screen.getByText('Der Inhalt konnte nicht gelöscht werden.')).toBeTruthy()
    );
    expect(deleteNewsMock).not.toHaveBeenCalled();
  });

  it('rechecks current row access when the confirmation is submitted', async () => {
    useContentsMock.mockReturnValue(createContentsApiResult({ contents: [mutationRow] }));
    const view = render(<ContentListPage />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Löschen' })[0]!);
    useContentsMock.mockReturnValue(
      createContentsApiResult({
        contents: [
          {
            ...mutationRow,
            access: {
              ...mutationRow.access,
              state: 'server_denied',
              canRead: false,
              canUpdate: false,
            },
          },
        ],
      })
    );
    view.rerender(<ContentListPage />);
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Löschen' })
    );
    await waitFor(() =>
      expect(screen.getByText('Der Inhalt konnte nicht gelöscht werden.')).toBeTruthy()
    );
    expect(deleteNewsMock).not.toHaveBeenCalled();
  });
});

it.each([
  'jobs.job',
  'faq.faq',
  'tours.tour',
  'construction-sites.construction-site',
])('keeps projected %s out of Core bulk mutations', (contentType) => {
  expect(isBulkActionableContent({ contentType } as RegisteredContentRow)).toBe(false);
});

it('keeps local Core content bulk actionable', () => {
  expect(isBulkActionableContent({ contentType: 'generic' } as RegisteredContentRow)).toBe(true);
});
