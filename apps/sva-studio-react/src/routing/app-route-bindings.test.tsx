// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentType } from 'react';
import { createMainserverReadHeaders, MainserverApiError } from '@sva/plugin-sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MainserverPrincipalControl,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';

const routeState = vi.hoisted(() => ({
  params: {} as Record<string, unknown>,
  search: {} as Record<string, unknown>,
  normalizeIamTab: vi.fn((tab: unknown) => `iam:${String(tab ?? '')}`),
  useLoaderData: vi.fn<(...args: unknown[]) => unknown>(),
  normalizeOrganizationDetailTab: vi.fn((tab: unknown) => `organization:${String(tab ?? '')}`),
  normalizeRoleDetailTab: vi.fn((tab: unknown) => `role:${String(tab ?? '')}`),
  authUser: null as null | {
    id: string;
    displayName?: string;
    name?: string;
    instanceId?: string;
    roles?: string[];
    assignedModules?: string[];
  },
  organizationContext: {
    activeOrganizationId: undefined as string | undefined,
    organizations: [] as Array<{
      organizationId: string;
      organizationKey: string;
      displayName: string;
      organizationType: 'municipality';
      contentAuthorPolicy: 'org_only' | 'org_or_personal';
      isActive: boolean;
      isDefaultContext: boolean;
    }>,
  },
  organizationContextIsLoading: false,
  organizationContextIsUpdating: false,
  organizationContextError: null as null | Error,
  switchOrganization: vi.fn(),
  refetchOrganizationContext: vi.fn(),
  enabledMainserverMutationActions: [] as string[],
  contentPermissionActions: [] as string[],
  mutationCapabilitiesError: null as null | { code: string },
  mutationCapabilitiesIsLoading: false,
  reloadMutationCapabilities: vi.fn(),
  getContent: vi.fn(),
  requestMainserverJson: vi.fn(),
  faqLabel: 'FAQ',
  appCatalogReadActions: [] as string[],
  appCatalogAccessCurrent: true,
  keepPageDuringRevalidation: false,
  useContents: vi.fn(),
}));

vi.mock('../hooks/use-contents', () => ({ useContents: routeState.useContents }));

vi.mock('../providers/locale-provider', () => ({ useLocale: () => ({ locale: 'de' }) }));

vi.mock('../../../../packages/plugin-app-translations/src/catalog.page.js', () => ({
  CatalogsPage: ({
    sourceOnly,
    canReadSource,
  }: {
    sourceOnly?: boolean;
    canReadSource?: boolean;
  }) => (
    <div
      data-testid="translation-catalog-scope"
      data-source-only={sourceOnly}
      data-can-read-source={canReadSource}
    >
      instance
      <input aria-label="App text" />
    </div>
  ),
  PlatformTranslationCatalogsPage: () => (
    <div data-testid="translation-catalog-scope">platform</div>
  ),
  TranslationCatalogsPage: () => null,
}));

vi.mock('@sva/plugin-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/plugin-sdk')>()),
  requestMainserverJson: routeState.requestMainserverJson,
}));

vi.mock('@sva/studio-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/studio-ui-react')>()),
  ContentOwnershipPanel: ({
    canTransfer,
    currentOwner,
    supported,
  }: {
    canTransfer: boolean;
    currentOwner: {
      displayName: string;
      principalResolution?: 'resolved' | 'unresolved' | 'failed';
    };
    supported: boolean;
  }) => (
    <div
      data-can-transfer={String(canTransfer)}
      data-principal-resolution={currentOwner.principalResolution}
      data-supported={String(supported)}
      data-testid="content-ownership-panel"
    >
      {currentOwner.displayName}
    </div>
  ),
  ContentOwnershipSlotsProvider: ({
    children,
    value,
  }: {
    children: React.ReactNode;
    value: { panel: React.ReactNode };
  }) => (
    <>
      {value.panel}
      {children}
    </>
  ),
}));

vi.mock('../routes/app-configuration/-editor', () => ({
  AppConfigurationEditor: () => <h1>App-Konfiguration</h1>,
}));

vi.mock('../routes/app-configuration/-places-page', () => ({
  AppModulePlacesPage: () => <div data-testid="app-module-places-page">places</div>,
}));

vi.mock('../routes/app-configuration/-events-page', () => ({
  AppModuleEventsPage: () => <div data-testid="app-module-events-page">events</div>,
}));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  lazyRouteComponent: (await importOriginal<typeof import('@tanstack/react-router')>()).lazyRouteComponent,
  useBlocker: () => ({ status: 'idle', proceed: undefined, reset: undefined }),
  useLoaderData: routeState.useLoaderData,
  useParams: () => routeState.params,
  useSearch: () => routeState.search,
  useLocation: () => ({ pathname: '/admin/media', state: {} }),
  useRouterState: () => true,
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children?: unknown }) => <>{children}</>,
}));

vi.mock('@sva/routing', () => ({
  normalizeIamTab: routeState.normalizeIamTab,
  normalizeRoleDetailTab: routeState.normalizeRoleDetailTab,
}));

vi.mock('@sva/routing/route-search', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sva/routing/route-search')>()),
  normalizeIamTab: routeState.normalizeIamTab,
  normalizeRoleDetailTab: routeState.normalizeRoleDetailTab,
  normalizeOrganizationDetailTab: routeState.normalizeOrganizationDetailTab,
}));

vi.mock('../i18n', () => ({
  i18nResources: {},
  mergeI18nResources: vi.fn(),
  resetMergedI18nResources: vi.fn(),
  resetTranslatorCache: vi.fn(),
  t: (key: string, values?: { name?: string }) =>
    (
      ({
        'content.ownership.externalOwner': values?.name + ' (extern)',
        'interfaces.messages.loading': 'Interfaces loading fallback',
        'shell.sidebar.sections.dataManagement': 'Data management',
        'shell.sidebar.media': 'Media',
        'shell.sidebar.categories': 'Categories',
        'faq.navigation.title': routeState.faqLabel,
        'cockpitCards.navigation.title': 'Cockpit cards',
        'projects.navigation.title': 'Projects',
        'shell.sidebar.sections.applications': 'Applications',
        'shell.sidebar.app': 'App',
        'shell.sidebar.sections.system': 'System',
        'shell.sidebar.modules': 'Modules',
        'shell.sidebar.monitoring': 'Monitoring',
        'monitoring.page.title': 'Monitoring',
        'monitoring.jobs.page.title': 'Monitoring Jobs',
        'monitoring.jobs.detail.title': 'Job Details',
        'content.principal.contextLoading': 'Author context loading',
        'content.principal.contextUnavailable': 'Author context unavailable',
        'content.principal.resourceLoading': 'Resource principal loading',
        'content.principal.resourceDenied': 'Read access denied',
        'content.principal.resourceUnavailable': 'Resource principal unavailable',
        'shell.sidebar.help': 'Help',
        'shell.sidebar.support': 'Support',
        'shell.sidebar.license': 'License',
      }) as Record<string, string>
    )[key] ?? key,
}));

vi.mock('../providers/effective-access-provider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../providers/effective-access-provider')>()),
  useEffectiveAccess: () => ({
    isCurrent: routeState.appCatalogAccessCurrent,
    keepPageDuringRevalidation: routeState.keepPageDuringRevalidation,
    snapshot: { status: 'ready', scope: { kind: 'tenant', organizationId: 'org' }, generation: 1 },
    decide: ({ actions }: { actions: { values: string[] } }) => ({
      status: actions.values.every((action) => routeState.appCatalogReadActions.includes(action))
        ? 'allowed'
        : 'denied',
    }),
  }),
}));

vi.mock('../lib/plugins', async () => {
  const [news, events, genericItems, faq, cockpitCards, projects, poi, surveys, categories] =
    await Promise.all([
      import('@sva/plugin-news'),
      import('@sva/plugin-events'),
      import('@sva/plugin-generic-items'),
      import('@sva/plugin-faq'),
      import('@sva/plugin-cockpit-cards'),
      import('@sva/plugin-projects'),
      import('@sva/plugin-poi'),
      import('@sva/plugin-surveys'),
      import('@sva/plugin-categories'),
    ]);
  const entries = [
    [
      'news',
      'news.article',
      news,
      [
        ['newsList', 'NewsListPage'],
        ['newsDetail', 'NewsEditPage'],
        ['newsEditor', 'NewsCreatePage'],
      ],
    ],
    [
      'events',
      'events.event-record',
      events,
      [
        ['eventsList', 'EventsListPage'],
        ['eventsDetail', 'EventsEditPage'],
        ['eventsEditor', 'EventsCreatePage'],
      ],
    ],
    [
      'generic-items',
      'generic-items.generic-item',
      genericItems,
      [
        ['genericItemsList', 'GenericItemsListPage'],
        ['genericItemsDetail', 'GenericItemsEditPage'],
        ['genericItemsEditor', 'GenericItemsCreatePage'],
      ],
    ],
    [
      'faq',
      'faq.faq',
      faq,
      [
        ['faqList', 'FaqListPage'],
        ['faqDetail', 'FaqEditPage'],
        ['faqEditor', 'FaqCreatePage'],
      ],
    ],
    [
      'cockpit-cards',
      'cockpit-cards.cockpit-card',
      cockpitCards,
      [
        ['cockpitCardsList', 'CockpitCardsListPage'],
        ['cockpitCardsDetail', 'CockpitCardsEditPage'],
        ['cockpitCardsEditor', 'CockpitCardsCreatePage'],
      ],
    ],
    [
      'projects',
      'projects.project',
      projects,
      [
        ['projectsList', 'ProjectsListPage'],
        ['projectsDetail', 'ProjectsEditPage'],
        ['projectsEditor', 'ProjectsCreatePage'],
      ],
    ],
    [
      'poi',
      'poi.point-of-interest',
      poi,
      [
        ['poiList', 'PoiListPage'],
        ['poiDetail', 'PoiEditPage'],
        ['poiEditor', 'PoiCreatePage'],
      ],
    ],
    [
      'surveys',
      'surveys.survey',
      surveys,
      [
        ['surveysList', 'SurveysListPage'],
        ['surveysDetail', 'SurveyEditPage'],
        ['surveysEditor', 'SurveyCreatePage'],
      ],
    ],
    [
      'measurement-stations',
      'measurement-stations.station',
      {
        StationDetail: () => <div data-testid="station-detail" />,
        StationEditor: () => <div data-testid="station-editor" />,
      },
      [['measurementStationsDetail', 'StationDetail'], ['measurementStationsEditor', 'StationEditor']],
    ],
    [
      'jobs',
      'jobs.job',
      {
        JobsEditPage: () => <div data-testid="jobs-edit-page" />,
        JobsListPage: ({
          contentList,
        }: {
          contentList?: import('@sva/plugin-sdk').HostContentListViewData;
        }) => (
          <div data-testid="jobs-list">
            {contentList?.items.map(({ id, title }) => <span key={id}>{title}</span>)}
          </div>
        ),
      },
      [['jobsDetail', 'JobsEditPage'], ['jobsList', 'JobsListPage']],
    ],
  ] as const;
  const studioPlugins = entries.map(([id, contentType, pages, views]) => ({
    id,
    displayName: id,
    routes: [],
    adminResources: [
      {
        resourceId: `${id}.content`,
        contentUi: {
          contentType,
          ...(id === 'jobs' || id === 'faq' || id === 'measurement-stations'
            ? { hostContentList: { usePluginListView: true, dataSource: 'host-projection' } }
            : {}),
          bindings: Object.fromEntries(
            views.map(([bindingKey]) => [
              bindingKey.endsWith('List') ||
              bindingKey.endsWith('Editor') ||
              bindingKey.endsWith('Detail')
                ? bindingKey.toLowerCase().includes('list')
                  ? 'list'
                  : bindingKey.toLowerCase().includes('editor')
                    ? 'editor'
                    : 'detail'
                : 'detail',
              { bindingKey },
            ])
          ),
        },
      },
    ],
    viewBindings: views
      .filter(
        ([bindingKey]) =>
          !['newsList', 'eventsList', 'genericItemsList', 'poiList', 'surveysList', 'projectsList', 'cockpitCardsList'].includes(
            bindingKey
          )
      )
      .map(([bindingKey, componentName]) => ({
        bindingKey,
        component: (pages as unknown as Readonly<Record<string, never>>)[componentName],
        ...(bindingKey === 'newsEditor' ? { allowPrincipalContextSwitch: true } : {}),
      })),
  }));
  studioPlugins.push({
    id: 'categories',
    displayName: 'Categories',
    routes: [],
    adminResources: [],
    viewBindings: [{ bindingKey: 'categories', component: categories.CategoriesPage }],
  } as never);
  studioPlugins.push({
    id: 'construction-sites',
    displayName: 'Construction sites',
    routes: [],
    adminResources: [
      {
        resourceId: 'construction-sites.content',
        basePath: 'construction-sites',
        titleKey: 'construction-sites.navigation.title',
        guard: 'content',
        views: {
          list: { bindingKey: 'content' },
          create: { bindingKey: 'contentCreate' },
          detail: { bindingKey: 'contentDetail' },
        },
        contentUi: {
          contentType: 'construction-sites.construction-site',
          bindings: {
            list: { bindingKey: 'constructionSitesList' },
            detail: { bindingKey: 'constructionSitesDetail' },
          },
          hostContentList: { usePluginListView: true, dataSource: 'host-projection' },
        },
      },
    ],
    viewBindings: [
      {
        bindingKey: 'constructionSitesList',
        component: ({
          principalControl,
          contentList,
        }: {
          principalControl?: MainserverPrincipalControlModel;
          contentList?: import('@sva/plugin-sdk').HostContentListViewData;
        }) => (
          <>
            <div data-testid="construction-list-principal">{principalControl?.value}</div>
            <div data-testid="construction-list-rows">{contentList?.items.map(({ title }) => title).join(', ')}</div>
          </>
        ),
      },
      {
        bindingKey: 'constructionSitesDetail',
        component: () => <div data-testid="construction-sites-edit-page" />,
      },
    ],
  } as never);
  const { appTranslationsPlugin, pluginViewBindings } = await import(
    '@sva/plugin-app-translations'
  );
  studioPlugins.push({ ...appTranslationsPlugin, viewBindings: pluginViewBindings } as never);
  const adminResources = studioPlugins.flatMap((plugin) => plugin.adminResources ?? []);
  return {
    studioPlugins,
    studioAdminResources: adminResources,
    studioContentTypes: [],
    studioBuildTimeRegistry: {
      adminResources,
      contentTypes: [
        { contentType: 'faq', titleKey: 'faq.navigation.title' },
        {
          contentType: 'measurement-stations.station',
          studioContentType: { requiredReadAction: 'measurement-stations.read' },
        },
      ],
      mainserverGenericTypeRegistry: new Map([['FAQ', 'faq']]),
      pluginPermissionRegistry: new Map(),
    },
  };
});

vi.mock('../providers/auth-provider', () => ({
  useAuth: () => ({
    hasResolvedSession: true,
    isAuthenticated: Boolean(routeState.authUser),
    user: routeState.authUser,
  }),
}));

vi.mock('../hooks/use-organization-context', () => ({
  ORGANIZATION_CONTEXT_CHANGE_EVENT: 'studio:before-organization-switch',
  useOrganizationContext: () => ({
    context: routeState.organizationContext,
    isLoading: routeState.organizationContextIsLoading,
    isUpdating: routeState.organizationContextIsUpdating,
    error: routeState.organizationContextError,
    switchOrganization: routeState.switchOrganization,
    refetch: routeState.refetchOrganizationContext,
  }),
}));

vi.mock('../hooks/use-content-access', () => ({
  useContentAccess: () => ({ permissionActions: routeState.contentPermissionActions }),
}));

vi.mock('../hooks/use-mainserver-mutation-capabilities', () => ({
  useMainserverMutationCapabilities: () => ({
    enabledActions: routeState.enabledMainserverMutationActions,
    isLoading: routeState.mutationCapabilitiesIsLoading,
    error: routeState.mutationCapabilitiesError,
    reload: routeState.reloadMutationCapabilities,
  }),
}));

vi.mock('../lib/iam-api', () => ({
  getContent: routeState.getContent,
}));

vi.mock('../routes/account/-account-profile-page', () => ({
  AccountProfilePage: () => <div data-testid="account-profile-page" />,
}));

vi.mock('../routes/account/-account-privacy-page', () => ({
  AccountPrivacyPage: () => <div data-testid="account-privacy-page" />,
}));

vi.mock('../routes/account/-account-privacy-detail-page', () => ({
  AccountPrivacyDetailPage: ({ caseId }: { caseId: string }) => (
    <div data-testid="account-privacy-detail-page">{caseId}</div>
  ),
}));

vi.mock('../routes/account/-account-rules-page', () => ({
  AccountRulesPage: () => <div data-testid="account-rules-page" />,
}));

vi.mock('../routes/admin/api/-phase1-test-page', () => ({
  Phase1TestPage: () => <div data-testid="phase1-test-page" />,
}));

vi.mock('../routes/admin/-iam-page', () => ({
  IamViewerPage: ({ activeTab }: { activeTab: string }) => (
    <div data-testid="iam-viewer-page">{activeTab}</div>
  ),
}));

vi.mock('../routes/admin/-iam-governance-detail-page', () => ({
  IamGovernanceDetailPage: ({ caseId }: { caseId: string }) => (
    <div data-testid="iam-governance-detail-page">{caseId}</div>
  ),
}));

vi.mock('../routes/admin/-iam-dsr-detail-page', () => ({
  IamDsrDetailPage: ({ caseId }: { caseId: string }) => (
    <div data-testid="iam-dsr-detail-page">{caseId}</div>
  ),
}));

vi.mock('../routes/admin/groups/-group-create-page', () => ({
  GroupCreatePage: () => <div data-testid="group-create-page" />,
}));

vi.mock('../routes/admin/groups/-groups-page', () => ({
  GroupsPage: () => <div data-testid="groups-page" />,
}));

vi.mock('../routes/admin/groups/-group-detail-page', () => ({
  GroupDetailPage: ({ groupId }: { groupId: string }) => (
    <div data-testid="group-detail-page">{groupId}</div>
  ),
}));

vi.mock('../routes/admin/instances/-instance-create-page', () => ({
  InstanceCreatePage: () => <div data-testid="instance-create-page" />,
}));

vi.mock('../routes/admin/instances/-instance-detail-page', () => ({
  InstanceDetailPage: ({ instanceId }: { instanceId: string }) => (
    <div data-testid="instance-detail-page">{instanceId}</div>
  ),
}));

vi.mock('../routes/admin/instances/-instances-page', () => ({
  InstancesPage: () => <div data-testid="instances-page" />,
}));

vi.mock('../routes/admin/templates/-templates-page', () => ({
  TemplatesPage: () => <div data-testid="templates-page" />,
}));

vi.mock('../routes/admin/legal-texts/-legal-text-create-page', () => ({
  LegalTextCreatePage: () => <div data-testid="legal-text-create-page" />,
}));

vi.mock('../routes/admin/legal-texts/-legal-text-detail-page', () => ({
  LegalTextDetailPage: ({ legalTextVersionId }: { legalTextVersionId: string }) => (
    <div data-testid="legal-text-detail-page">{legalTextVersionId}</div>
  ),
}));

vi.mock('../routes/admin/legal-texts/-legal-texts-page', () => ({
  LegalTextsPage: () => <div data-testid="legal-texts-page" />,
}));

vi.mock('../routes/admin/modules/-modules-page', () => ({
  ModulesPage: () => <div data-testid="modules-page">modules</div>,
}));

vi.mock('../routes/admin/media/-media-page', () => ({
  MediaPage: () => <div data-testid="media-page" />,
}));

vi.mock('../routes/admin/media/-media-usage-page', () => ({
  MediaUsagePage: () => <div data-testid="media-usage-page" />,
}));

vi.mock('../routes/admin/organizations/-organization-create-page', () => ({
  OrganizationCreatePage: () => <div data-testid="organization-create-page" />,
}));

vi.mock('../routes/admin/organizations/-organizations-page', () => ({
  OrganizationsPage: () => <div data-testid="organizations-page" />,
}));

vi.mock('../routes/admin/organizations/-organization-detail-page', () => ({
  OrganizationDetailPage: ({
    organizationId,
    activeTab,
  }: {
    organizationId: string;
    activeTab: string;
  }) => <div data-testid="organization-detail-page">{`${organizationId}:${activeTab}`}</div>,
}));

vi.mock('../routes/admin/roles/-role-create-page', () => ({
  RoleCreatePage: () => <div data-testid="role-create-page" />,
}));

vi.mock('../routes/admin/roles/-roles-page', () => ({
  RolesPage: () => <div data-testid="roles-page" />,
}));

vi.mock('../routes/admin/roles/-role-detail-page', () => ({
  RoleDetailPage: ({ roleId, activeTab }: { roleId: string; activeTab: string }) => (
    <div data-testid="role-detail-page">{`${roleId}:${activeTab}`}</div>
  ),
}));

vi.mock('../routes/admin/users/-user-create-page', () => ({
  UserCreatePage: () => <div data-testid="user-create-page" />,
}));

vi.mock('../routes/admin/users/-user-list-page', () => ({
  UserListPage: () => <div data-testid="user-list-page" />,
}));

vi.mock('../routes/admin/users/-user-edit-page', () => ({
  UserEditPage: ({ userId }: { userId: string }) => (
    <div data-testid="user-edit-page">{userId}</div>
  ),
}));

vi.mock('../routes/content/-content-editor-page', () => ({
  ContentEditorPage: ({
    mode,
    contentId,
    activeTab,
  }: {
    mode: string;
    contentId?: string;
    activeTab?: string;
  }) => (
    <div data-testid="content-editor-page">{`${mode}:${contentId ?? ''}:${activeTab ?? ''}`}</div>
  ),
  normalizeContentEditorTab: (tab: unknown) =>
    typeof tab === 'string' && (tab === 'general' || tab === 'history') ? tab : 'general',
}));

vi.mock('../routes/content/-content-list-page', () => ({
  ContentListPage: ({
    enabledMainserverMutationActions,
    principalControl,
  }: {
    enabledMainserverMutationActions?: readonly string[];
    principalControl?: { value: string };
  }) => (
    <div
      data-mutation-actions={enabledMainserverMutationActions?.join(',')}
      data-principal={principalControl?.value}
      data-testid="content-list-page"
    />
  ),
}));

vi.mock('../routes/content/-content-type-picker-page', () => ({
  ContentTypePickerPage: () => <div data-testid="content-type-picker-page" />,
}));

vi.mock('../routes/-home-page', () => ({
  HomePage: () => <div data-testid="home-page" />,
}));

vi.mock('../routes/-placeholder-page', () => ({
  PlaceholderPage: ({ section, title }: { section: string; title: string }) => (
    <div data-testid="placeholder-page">{`${section}|${title}`}</div>
  ),
}));

vi.mock('../routes/interfaces/-interfaces-page', () => ({
  InterfacesPage: () => <div data-testid="interfaces-page" />,
}));

vi.mock('../routes/monitoring/-jobs-page', () => ({
  MonitoringJobsPage: () => <div data-testid="monitoring-jobs-page" />,
}));

vi.mock('../routes/monitoring/-overview-page', () => ({
  MonitoringOverviewPage: () => <div data-testid="monitoring-overview-page" />,
}));

vi.mock('../routes/monitoring/-job-detail-page', () => ({
  MonitoringJobDetailPage: ({ jobId }: { jobId: string }) => (
    <div data-testid="monitoring-job-detail-page">{jobId}</div>
  ),
}));

vi.mock('@sva/plugin-news', () => {
  const NewsDetailPage = ({
    mode,
    principalControl,
  }: {
    mode: 'create' | 'edit';
    principalControl?: MainserverPrincipalControlModel;
  }) =>
    mode === 'create' ? (
      <div data-testid="news-create-page" data-principal-value={principalControl?.value}>
        <input aria-label="News draft" />
        <MainserverPrincipalControl
          id="news-acting-principal"
          label="Erstellen als"
          value={principalControl?.value ?? 'user'}
          options={
            principalControl?.kind === 'selectable'
              ? principalControl.options
              : [
                  {
                    value: principalControl?.value ?? 'user',
                    label: principalControl?.kind === 'fixed' ? principalControl.label : 'User',
                  },
                ]
          }
          onChange={vi.fn()}
          contextOptions={principalControl?.contextOptions}
          onContextChange={principalControl?.onContextChange}
        />
        <span data-testid="news-create-principal-kind">{principalControl?.kind ?? 'none'}</span>
        <span data-testid="news-create-principal-value">{principalControl?.value ?? ''}</span>
        <span data-testid="news-create-principal-label">
          {principalControl?.kind === 'fixed' ? principalControl.label : ''}
        </span>
        <span data-testid="news-create-principal-options">
          {principalControl?.kind === 'selectable'
            ? principalControl.options.map((option) => option.label).join('|')
            : ''}
        </span>
      </div>
    ) : (
      <div data-testid="news-edit-page" data-principal-value={principalControl?.value} />
    );
  return {
    NewsListPage: () => <div data-testid="news-list-page" />,
    NewsCreatePage: ({
      principalControl,
    }: {
      principalControl?: MainserverPrincipalControlModel;
    }) => <NewsDetailPage mode="create" principalControl={principalControl} />,
    NewsDetailPage,
    NewsEditPage: ({ principalControl }: { principalControl?: { value: string } }) => (
      <div data-testid="news-edit-page" data-principal-value={principalControl?.value} />
    ),
  };
});

vi.mock('@sva/plugin-events', () => ({
  EventsListPage: () => <div data-testid="events-list-page" />,
  EventsCreatePage: ({ principalControl }: { principalControl?: { value: string } }) => (
    <div data-testid="events-create-page" data-principal-value={principalControl?.value} />
  ),
  EventsEditPage: ({ principalControl }: { principalControl?: { value: string } }) => (
    <div data-testid="events-edit-page" data-principal-value={principalControl?.value} />
  ),
}));

vi.mock('@sva/plugin-generic-items', () => ({
  GenericItemsListPage: () => <div data-testid="generic-items-list-page" />,
  GenericItemsCreatePage: ({ principalControl }: { principalControl?: { value: string } }) => (
    <div data-testid="generic-items-create-page" data-principal-value={principalControl?.value} />
  ),
  GenericItemsEditPage: ({ principalControl }: { principalControl?: { value: string } }) => (
    <div data-testid="generic-items-edit-page" data-principal-value={principalControl?.value} />
  ),
}));

vi.mock('@sva/plugin-faq', () => ({
  FaqCreatePage: ({ principalControl }: { principalControl?: { value: string } }) => (
    <div data-testid="faq-create-page" data-principal-value={principalControl?.value} />
  ),
  FaqEditPage: ({ principalControl }: { principalControl?: { value: string } }) => (
    <div data-testid="faq-edit-page" data-principal-value={principalControl?.value} />
  ),
  FaqListPage: (props: { contentList?: import('@sva/plugin-sdk').HostContentListViewData }) => (
    <div data-testid="faq-list-page" data-prop-keys={Object.keys(props).join(',')}>
      {props.contentList?.items.map(({ id, title }) => <span key={id}>{title}</span>)}
    </div>
  ),
}));

vi.mock('@sva/plugin-cockpit-cards', () => ({
  CockpitCardsCreatePage: ({ principalControl }: { principalControl?: { value: string } }) => (
    <div data-testid="cockpit-cards-create-page" data-principal-value={principalControl?.value} />
  ),
  CockpitCardsEditPage: ({ principalControl }: { principalControl?: { value: string } }) => (
    <div data-testid="cockpit-cards-edit-page" data-principal-value={principalControl?.value} />
  ),
  CockpitCardsListPage: () => <div data-testid="cockpit-cards-list-page" />,
}));

vi.mock('@sva/plugin-projects', () => ({
  ProjectsCreatePage: ({ principalControl }: { principalControl?: { value: string } }) => (
    <div data-testid="projects-create-page" data-principal-value={principalControl?.value} />
  ),
  ProjectsEditPage: ({ principalControl }: { principalControl?: { value: string } }) => (
    <div data-testid="projects-edit-page" data-principal-value={principalControl?.value} />
  ),
}));

vi.mock('@sva/plugin-poi', () => ({
  PoiListPage: () => <div data-testid="poi-list-page" />,
  PoiCreatePage: ({
    instanceId,
    principalControl,
  }: {
    instanceId?: string;
    principalControl?: { value: string };
  }) => (
    <div data-testid="poi-create-page" data-principal-value={principalControl?.value}>
      {instanceId ?? ''}
    </div>
  ),
  PoiEditPage: ({
    instanceId,
    principalControl,
  }: {
    instanceId?: string;
    principalControl?: { value: string };
  }) => (
    <div data-testid="poi-edit-page" data-principal-value={principalControl?.value}>
      {instanceId ?? ''}
    </div>
  ),
}));

vi.mock('@sva/plugin-surveys', () => ({
  SurveysListPage: () => <div data-testid="surveys-list-page" />,
  SurveyCreatePage: ({ principalControl }: { principalControl?: { value: string } }) => (
    <div data-testid="surveys-create-page" data-principal-value={principalControl?.value} />
  ),
  SurveyEditPage: ({
    canUpdate,
    principalControl,
  }: {
    canUpdate?: boolean;
    principalControl?: { value: string };
  }) => (
    <div
      data-can-update={String(canUpdate)}
      data-testid="surveys-edit-page"
      data-principal-value={principalControl?.value}
    />
  ),
}));

vi.mock('@sva/plugin-categories', () => ({
  CategoriesPage: ({
    dataTypeOptions,
    enabledMutationActions,
    mutationActionsError,
    mutationActionsLoading,
    onReloadMutationActions,
  }: {
    dataTypeOptions?: unknown;
    enabledMutationActions?: unknown;
    mutationActionsError?: boolean;
    mutationActionsLoading?: boolean;
    onReloadMutationActions?: () => void;
  }) => (
    <>
      <div
        data-actions={JSON.stringify(enabledMutationActions)}
        data-actions-error={String(mutationActionsError)}
        data-actions-loading={String(mutationActionsLoading)}
        data-options={JSON.stringify(dataTypeOptions)}
        data-testid="categories-page"
      >
        plugin categories
      </div>
      <button type="button" onClick={onReloadMutationActions}>
        reload capabilities
      </button>
    </>
  ),
}));

describe('appRouteBindings', () => {
  beforeEach(() => {
    routeState.useContents.mockReset().mockReturnValue({
      contents: [],
      pagination: { page: 1, pageSize: 25, total: 0 },
      metadata: null,
    });
    routeState.appCatalogReadActions = [];
    routeState.appCatalogAccessCurrent = true;
    routeState.keepPageDuringRevalidation = false;
    routeState.params = {};
    routeState.search = {};
    routeState.useLoaderData.mockReset();
    routeState.normalizeIamTab.mockClear();
    routeState.normalizeOrganizationDetailTab.mockClear();
    routeState.normalizeRoleDetailTab.mockClear();
    routeState.authUser = null;
    routeState.organizationContext = {
      activeOrganizationId: undefined,
      organizations: [],
    };
    routeState.organizationContextIsLoading = false;
    routeState.organizationContextIsUpdating = false;
    routeState.organizationContextError = null;
    routeState.switchOrganization.mockReset();
    routeState.refetchOrganizationContext.mockReset();
    routeState.enabledMainserverMutationActions = [];
    routeState.contentPermissionActions = [];
    routeState.mutationCapabilitiesError = null;
    routeState.mutationCapabilitiesIsLoading = false;
    routeState.reloadMutationCapabilities.mockReset();
    routeState.faqLabel = 'FAQ';
    routeState.getContent.mockReset();
    routeState.requestMainserverJson.mockReset();
    routeState.requestMainserverJson.mockResolvedValue({
      data: { dataProvider: { id: 'provider-1', name: 'Frischer DataProvider' } },
    });
    routeState.getContent.mockResolvedValue({
      data: {
        credentialSource: 'user',
        sourceDataProviderName: 'Persönlicher DataProvider',
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('keeps excluded content and translation routes inert in the SSF profile', async () => {
    const { appRouteBindings: ssfBindings } = await import('./app-route-bindings.ssf');
    const { default: NotFound } = await import('../components/NotFound');
    const urlsAndBindings = [
      ['/admin/content', ssfBindings.content],
      ['/admin/content/new', ssfBindings.contentCreate],
      ['/admin/content/$id', ssfBindings.contentDetail],
      ['/content', ssfBindings.content],
      ['/content/new', ssfBindings.contentCreate],
      ['/content/$contentId', ssfBindings.contentDetail],
      ['appTexts', ssfBindings.appTexts],
      ['adminAppTranslations', ssfBindings.adminAppTranslations],
    ] as const;
    for (const [url, binding] of urlsAndBindings) {
      expect(binding, url).toBe(NotFound);
    }
    expect(ssfBindings).not.toHaveProperty('appConfiguration');
    expect(routeState.getContent).not.toHaveBeenCalled();
    expect(routeState.requestMainserverJson).not.toHaveBeenCalled();
  });

  it.each([
    { permissions: ['app-texts.catalog.read'], sourceOnly: true, canReadSource: true },
    { permissions: ['app-translations.catalog.read'], sourceOnly: false, canReadSource: false },
    {
      permissions: ['app-texts.catalog.read', 'app-translations.catalog.read'],
      sourceOnly: false,
      canReadSource: true,
    },
  ])(
    'binds the shared catalog to the permitted language paths ($permissions)',
    async ({ permissions, sourceOnly, canReadSource }) => {
      routeState.appCatalogReadActions = permissions;
      routeState.authUser = {
        id: 'editor',
        instanceId: 'tenant',
        assignedModules: sourceOnly ? ['app'] : ['app', 'app-translations'],
      };
      const { appRouteBindings } = await import('./app-route-bindings');
      const view = render(<appRouteBindings.appTexts />);
      const catalog = screen.getByTestId('translation-catalog-scope');
      expect(catalog.textContent).toBe('instance');
      expect(catalog.getAttribute('data-source-only')).toBe(String(sourceOnly));
      expect(catalog.getAttribute('data-can-read-source')).toBe(String(canReadSource));
      view.rerender(<appRouteBindings.adminAppTranslations />);
      expect(screen.getByTestId('translation-catalog-scope').textContent).toBe('platform');
    }
  );

  it('keeps unsaved App-Texte edits during same-context access revalidation', async () => {
    routeState.appCatalogReadActions = ['app-texts.catalog.read'];
    routeState.authUser = { id: 'editor', instanceId: 'tenant', assignedModules: ['app'] };
    const { appRouteBindings } = await import('./app-route-bindings');
    const view = render(<appRouteBindings.appTexts />);
    const input = screen.getByRole('textbox', { name: 'App text' });
    fireEvent.change(input, { target: { value: 'Unsaved text' } });

    routeState.appCatalogAccessCurrent = false;
    routeState.keepPageDuringRevalidation = true;
    view.rerender(<appRouteBindings.appTexts />);
    expect(screen.getByDisplayValue('Unsaved text')).toBe(input);

    routeState.keepPageDuringRevalidation = false;
    view.rerender(<appRouteBindings.appTexts />);
    expect(screen.queryByRole('textbox', { name: 'App text' })).toBeNull();
  });

  it('opens the App-Konfiguration editor directly on its own Studio route', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');
    expect(appRouteBindings.appConfiguration.preload).toBeTypeOf('function');
    await appRouteBindings.appConfiguration.preload?.();
    render(<appRouteBindings.appConfiguration />);

    expect(await screen.findByRole('heading', { name: 'App-Konfiguration' })).toBeTruthy();
  });

  it('wraps plugin editor contributions with host principal context in the SSF profile', async () => {
    routeState.authUser = {
      id: 'user-1',
      displayName: 'Philipp Wilimzig',
    };

    const { studioRoutePlugins } = await import('./app-route-bindings.ssf');
    const newsEditor = studioRoutePlugins
      .find((plugin) => plugin.id === 'news')
      ?.viewBindings?.find((binding) => binding.bindingKey === 'newsEditor')?.component;
    expect(newsEditor).toBeDefined();

    const NewsEditor = newsEditor as ComponentType;
    render(<NewsEditor />);

    await waitFor(() => {
      expect(screen.getByTestId('news-create-principal-value').textContent).toBe('user');
    });
  });

  it('renders remaining placeholder bindings with translated section and title metadata', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');

    expect(appRouteBindings).not.toHaveProperty('app');
    const cases: Array<[keyof typeof appRouteBindings, string]> = [
      ['help', 'Help|Help'],
      ['support', 'Support|Support'],
      ['license', 'License|License'],
    ];

    for (const [bindingKey, expectedText] of cases) {
      const Binding = appRouteBindings[bindingKey];
      render(<Binding />);
      expect(screen.getByTestId('placeholder-page').textContent).toBe(expectedText);
      cleanup();
    }
  });

  it('binds survey create and edit routes to the survey plugin pages', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');

    const createView = render(<appRouteBindings.surveysEditor />);
    expect(screen.getByTestId('surveys-create-page')).toBeTruthy();
    createView.unmount();

    routeState.params = { id: 'survey-1' };
    routeState.enabledMainserverMutationActions = ['surveys.update'];
    render(<appRouteBindings.surveysDetail />);
    await waitFor(() => {
      expect(screen.getByTestId('surveys-edit-page').getAttribute('data-can-update')).toBe('true');
    });
  });

  it(
    'renders the concrete categories plugin page instead of the placeholder',
    { timeout: 60_000 },
    async () => {
      const { appRouteBindings } = await import('./app-route-bindings');

      const view = render(<appRouteBindings.categories />);

      expect(screen.getByTestId('categories-page').textContent).toBe('plugin categories');
      expect(
        JSON.parse(screen.getByTestId('categories-page').getAttribute('data-options') ?? '[]')
      ).toContainEqual({
        value: 'FAQ',
        label: 'FAQ',
      });
      routeState.faqLabel = 'Frequently asked questions';
      view.rerender(<appRouteBindings.categories />);
      expect(
        JSON.parse(screen.getByTestId('categories-page').getAttribute('data-options') ?? '[]')
      ).toContainEqual({
        value: 'FAQ',
        label: 'Frequently asked questions',
      });
      expect(
        JSON.parse(screen.getByTestId('categories-page').getAttribute('data-actions') ?? '[]')
      ).toEqual([]);
      expect(screen.getByTestId('categories-page').getAttribute('data-actions-error')).toBe(
        'false'
      );
      expect(screen.getByTestId('categories-page').getAttribute('data-actions-loading')).toBe(
        'false'
      );
      fireEvent.click(screen.getByRole('button', { name: 'reload capabilities' }));
      expect(routeState.reloadMutationCapabilities).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('placeholder-page')).toBeNull();
    }
  );

  it('keeps the CMS news list mounted across an organization context reload', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');
    routeState.search = { type: 'news.article' };
    const view = render(<appRouteBindings.content />);
    const list = screen.getByTestId('content-list-page');

    routeState.organizationContextIsLoading = true;
    view.rerender(<appRouteBindings.content />);
    expect(screen.getByText('Author context loading')).toBeTruthy();
    expect(screen.getByTestId('content-list-page')).toBe(list);

    routeState.organizationContextIsLoading = false;
    view.rerender(<appRouteBindings.content />);
    expect(screen.getByTestId('content-list-page')).toBe(list);
  });

  it('unmounts categories while the organization context changes', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');
    routeState.organizationContext.activeOrganizationId = 'organization-1';
    const view = render(<appRouteBindings.categories />);
    expect(screen.getByTestId('categories-page')).toBeTruthy();

    routeState.organizationContextIsUpdating = true;
    view.rerender(<appRouteBindings.categories />);
    expect(screen.queryByTestId('categories-page')).toBeNull();
    expect(screen.getByText('Author context loading')).toBeTruthy();

    routeState.organizationContextIsUpdating = false;
    routeState.organizationContext.activeOrganizationId = 'organization-2';
    view.rerender(<appRouteBindings.categories />);
    expect(screen.getByTestId('categories-page')).toBeTruthy();
  });

  it('blocks categories while the organization context is unavailable', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');
    routeState.organizationContextError = new Error('unavailable');
    const view = render(<appRouteBindings.categories />);
    expect(screen.queryByTestId('categories-page')).toBeNull();
    expect(screen.getByText('Author context unavailable')).toBeTruthy();

    routeState.organizationContextError = null;
    view.rerender(<appRouteBindings.categories />);
    expect(screen.getByTestId('categories-page')).toBeTruthy();
  });

  it('mounts plugin list bindings without injecting the editor host context', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');
    const { studioRoutePlugins: ssfRoutePlugins } = await import('./app-route-bindings.ssf');
    const SsfFaqList = ssfRoutePlugins
      .find((plugin) => plugin.id === 'faq')
      ?.viewBindings?.find((binding) => binding.bindingKey === 'faqList')
      ?.component as ComponentType;

    for (const FaqList of [appRouteBindings.faqList, SsfFaqList]) {
      render(<FaqList />);
      expect(screen.getByTestId('faq-list-page').getAttribute('data-prop-keys')).toBe('');
      cleanup();
    }
  });

  it('gives every host fallback list its own route component so switching lists remounts', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');
    const fallbackLists = (
      ['newsList', 'eventsList', 'genericItemsList', 'poiList', 'surveysList'] as const
    ).map((bindingKey) => appRouteBindings[bindingKey]);

    expect(new Set(fallbackLists).size).toBe(fallbackLists.length);
  });

  it('renders plugin and host fallback lists in personal and organization contexts', async () => {
    routeState.authUser = { id: 'user-1', displayName: 'Philipp Wilimzig' };
    const organization = {
      organizationId: 'org-2',
      organizationKey: 'org-2',
      displayName: 'Redaktion Musterhausen',
      organizationType: 'municipality' as const,
      contentAuthorPolicy: 'org_or_personal' as const,
      isActive: true,
      isDefaultContext: true,
    };
    const { appRouteBindings } = await import('./app-route-bindings');

    for (const [activeOrganizationId, expectedPrincipal] of [
      [undefined, 'user'],
      ['org-2', 'organization'],
    ] as const) {
      routeState.organizationContext = { activeOrganizationId, organizations: [organization] };

      render(<appRouteBindings.faqList />);
      render(<appRouteBindings.newsList />);

      expect(screen.getByTestId('faq-list-page')).toBeTruthy();
      expect(screen.getByTestId('content-list-page').getAttribute('data-principal')).toBe(
        expectedPrincipal
      );
      cleanup();
    }
  });

  it('binds the places module page lazily (#2190)', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');
    const PlacesPage = appRouteBindings.appModulePlaces;
    if (!PlacesPage) throw new Error('missing places binding');
    expect(PlacesPage.preload).toBeTypeOf('function');
    await PlacesPage.preload?.();

    render(<PlacesPage />);

    expect((await screen.findByTestId('app-module-places-page')).textContent).toBe('places');
  });

  it('binds the events module page lazily (#2189)', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');
    const EventsPage = appRouteBindings.appModuleEvents;
    if (!EventsPage) throw new Error('missing events binding');
    expect(EventsPage.preload).toBeTypeOf('function');
    await EventsPage.preload?.();

    render(<EventsPage />);

    expect((await screen.findByTestId('app-module-events-page')).textContent).toBe('events');
  });

  it('renders the concrete modules binding instead of the system placeholder', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');

    render(<appRouteBindings.modules />);

    expect(screen.getByTestId('modules-page').textContent).toBe('modules');
  });

  it('passes the organization principal into the news create page when policy requires it', async () => {
    routeState.authUser = {
      id: 'user-1',
      displayName: 'Philipp Wilimzig',
    };
    routeState.organizationContext = {
      activeOrganizationId: 'org-1',
      organizations: [
        {
          organizationId: 'org-1',
          organizationKey: 'org-1',
          displayName: 'Stadt Musterhausen',
          organizationType: 'municipality',
          contentAuthorPolicy: 'org_only',
          isActive: true,
          isDefaultContext: true,
        },
        {
          organizationId: 'org-2',
          organizationKey: 'org-2',
          displayName: 'Redaktion Musterhausen',
          organizationType: 'municipality',
          contentAuthorPolicy: 'org_or_personal',
          isActive: true,
          isDefaultContext: false,
        },
      ],
    };

    const { appRouteBindings } = await import('./app-route-bindings');

    render(<appRouteBindings.newsEditor />);

    await waitFor(() => {
      expect(screen.getByTestId('news-create-principal-value').textContent).toBe('organization');
      expect(screen.getByTestId('news-create-principal-label').textContent).toBe(
        'Stadt Musterhausen'
      );
    });
  });

  it('offers both principals and defaults to the organization for an active organization', async () => {
    routeState.authUser = {
      id: 'user-1',
      displayName: 'Philipp Wilimzig',
    };
    routeState.organizationContext = {
      activeOrganizationId: 'org-2',
      organizations: [
        {
          organizationId: 'org-2',
          organizationKey: 'org-2',
          displayName: 'Redaktion Musterhausen',
          organizationType: 'municipality',
          contentAuthorPolicy: 'org_or_personal',
          isActive: true,
          isDefaultContext: true,
        },
      ],
    };

    const { appRouteBindings } = await import('./app-route-bindings');

    render(<appRouteBindings.newsEditor />);

    await waitFor(() => {
      expect(screen.getByTestId('news-create-principal-kind').textContent).toBe('selectable');
    });
    expect(screen.getByTestId('news-create-principal-value').textContent).toBe('organization');
    expect(screen.getByTestId('news-create-principal-options').textContent).toBe(
      'Redaktion Musterhausen|Philipp Wilimzig'
    );
  });

  it('switches a system admin to a member organization on News create without losing the draft', async () => {
    routeState.authUser = {
      id: 'user-1',
      displayName: 'Svs Admin',
      roles: ['system_admin'],
    };
    routeState.organizationContext = {
      activeOrganizationId: undefined,
      organizations: [
        {
          organizationId: 'org-1',
          organizationKey: 'guben',
          displayName: 'Stadt Guben',
          organizationType: 'municipality',
          contentAuthorPolicy: 'org_only',
          isActive: true,
          isDefaultContext: true,
        },
      ],
    };

    const { appRouteBindings } = await import('./app-route-bindings');
    const view = render(<appRouteBindings.newsEditor />);
    const draft = screen.getByRole('textbox', { name: 'News draft' }) as HTMLInputElement;
    fireEvent.change(draft, { target: { value: 'Unveröffentlichter Entwurf' } });
    expect(screen.getAllByLabelText('Erstellen als')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Erstellen als'), {
      target: { value: 'organization:org-1' },
    });
    expect(routeState.switchOrganization).toHaveBeenCalledWith('org-1');

    routeState.organizationContextIsUpdating = true;
    view.rerender(<appRouteBindings.newsEditor />);
    expect(screen.getByRole('textbox', { name: 'News draft' })).toBe(draft);
    expect(draft.value).toBe('Unveröffentlichter Entwurf');
    expect(draft.closest('fieldset')?.disabled).toBe(true);

    routeState.organizationContextIsUpdating = false;
    routeState.organizationContextError = new Error('failed');
    view.rerender(<appRouteBindings.newsEditor />);
    expect(screen.getByRole('textbox', { name: 'News draft' })).toBe(draft);
    expect(draft.closest('fieldset')?.disabled).toBe(true);
    expect(screen.getByLabelText('Erstellen als').matches(':disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'shared.errorFallback.retry' }));
    expect(routeState.refetchOrganizationContext).toHaveBeenCalledTimes(1);

    routeState.organizationContextError = null;
    routeState.organizationContext.activeOrganizationId = 'org-1';
    view.rerender(<appRouteBindings.newsEditor />);
    expect(screen.getByRole('textbox', { name: 'News draft' })).toBe(draft);
    expect(draft.value).toBe('Unveröffentlichter Entwurf');
    expect(draft.closest('fieldset')?.disabled).toBe(false);
    expect(screen.getByTestId('news-create-principal-value').textContent).toBe('organization');
    expect(screen.getByTestId('news-create-principal-label').textContent).toBe('Stadt Guben');
  });

  it('stays stable with an authenticated user while the org context is still empty', async () => {
    routeState.authUser = {
      id: 'user-1',
      displayName: 'Philipp Wilimzig',
    };

    const { appRouteBindings } = await import('./app-route-bindings');

    render(<appRouteBindings.newsEditor />);

    await waitFor(() => {
      expect(screen.getByTestId('news-create-principal-value').textContent).toBe('user');
    });
  });

  it('blocks Mainserver editors when the active organization is missing from the context', async () => {
    routeState.authUser = {
      id: 'user-1',
      displayName: 'Philipp Wilimzig',
    };
    routeState.organizationContext = {
      activeOrganizationId: 'org-missing',
      organizations: [],
    };

    const { appRouteBindings } = await import('./app-route-bindings');

    render(<appRouteBindings.newsEditor />);

    expect(screen.queryByTestId('news-create-page')).toBeNull();
    expect(screen.getByText('Author context unavailable')).toBeTruthy();
  });

  it('blocks Mainserver editors when the active organization has no author policy', async () => {
    routeState.authUser = {
      id: 'user-1',
      displayName: 'Philipp Wilimzig',
    };
    routeState.organizationContext = {
      activeOrganizationId: 'org-1',
      organizations: [
        {
          organizationId: 'org-1',
          organizationKey: 'org-1',
          displayName: 'Stadt Musterhausen',
          organizationType: 'municipality',
          contentAuthorPolicy: undefined as never,
          isActive: true,
          isDefaultContext: true,
        },
      ],
    };

    const { appRouteBindings } = await import('./app-route-bindings');

    render(<appRouteBindings.newsEditor />);

    expect(screen.queryByTestId('news-create-page')).toBeNull();
    expect(screen.getByText('Author context unavailable')).toBeTruthy();
  });

  it('blocks Mainserver editors while the organization context is switching', async () => {
    routeState.authUser = {
      id: 'user-1',
      displayName: 'Philipp Wilimzig',
    };
    routeState.organizationContextIsUpdating = true;

    const { appRouteBindings } = await import('./app-route-bindings');

    render(<appRouteBindings.newsEditor />);

    expect(screen.queryByTestId('news-create-page')).toBeNull();
    expect(screen.getByText('Author context loading')).toBeTruthy();
  });

  it('keeps the content list readable without enabling mutations when author context fails', async () => {
    routeState.authUser = {
      id: 'user-1',
      displayName: 'Philipp Wilimzig',
    };
    routeState.organizationContext = {
      activeOrganizationId: 'org-missing',
      organizations: [],
    };
    routeState.enabledMainserverMutationActions = ['news.update', 'news.delete'];
    routeState.organizationContextIsLoading = true;

    const { appRouteBindings } = await import('./app-route-bindings');

    const view = render(<appRouteBindings.content />);

    expect(screen.getByRole('status').textContent).toBe('Author context loading');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByTestId('content-list-page').getAttribute('data-mutation-actions')).toBe('');

    routeState.organizationContextIsLoading = false;
    view.rerender(<appRouteBindings.content />);

    expect(screen.getByText('Author context unavailable')).toBeTruthy();
    expect(screen.getByTestId('content-list-page').getAttribute('data-principal')).toBeNull();
    expect(screen.getByTestId('content-list-page').getAttribute('data-mutation-actions')).toBe('');
  });

  it('forwards the resolved principal contract to every Mainserver editor route', async () => {
    routeState.authUser = {
      id: 'user-1',
      displayName: 'Philipp Wilimzig',
      instanceId: 'de-musterhausen',
    };
    routeState.params = { id: 'content-1' };

    const { appRouteBindings } = await import('./app-route-bindings');
    const cases: Array<[ComponentType, string]> = [
      [appRouteBindings.newsEditor, 'news-create-page'],
      [appRouteBindings.newsDetail, 'news-edit-page'],
      [appRouteBindings.eventsEditor, 'events-create-page'],
      [appRouteBindings.eventsDetail, 'events-edit-page'],
      [appRouteBindings.genericItemsEditor, 'generic-items-create-page'],
      [appRouteBindings.genericItemsDetail, 'generic-items-edit-page'],
      [appRouteBindings.faqEditor, 'faq-create-page'],
      [appRouteBindings.faqDetail, 'faq-edit-page'],
      [appRouteBindings.cockpitCardsEditor, 'cockpit-cards-create-page'],
      [appRouteBindings.cockpitCardsDetail, 'cockpit-cards-edit-page'],
      [appRouteBindings.projectsEditor, 'projects-create-page'],
      [appRouteBindings.projectsDetail, 'projects-edit-page'],
      [appRouteBindings.poiEditor, 'poi-create-page'],
      [appRouteBindings.poiDetail, 'poi-edit-page'],
      [appRouteBindings.surveysEditor, 'surveys-create-page'],
      [appRouteBindings.surveysDetail, 'surveys-edit-page'],
    ];

    for (const [Binding, testId] of cases) {
      render(<Binding />);
      await waitFor(() => {
        expect(screen.getByTestId(testId).getAttribute('data-principal-value')).toBe('user');
      });
      cleanup();
    }
  });

  it('uses a personal resource principal for every edit route even when create is org-only', async () => {
    routeState.authUser = {
      id: 'user-1',
      displayName: 'Philipp Wilimzig',
      instanceId: 'de-musterhausen',
    };
    routeState.params = { id: 'content-1' };
    routeState.organizationContext = {
      activeOrganizationId: 'org-1',
      organizations: [
        {
          organizationId: 'org-1',
          organizationKey: 'org-1',
          displayName: 'Stadt Musterhausen',
          organizationType: 'municipality',
          contentAuthorPolicy: 'org_only',
          isActive: true,
          isDefaultContext: true,
        },
      ],
    };

    const { appRouteBindings } = await import('./app-route-bindings');
    const cases: Array<[ComponentType, string, string, string]> = [
      [appRouteBindings.newsDetail, 'news-edit-page', 'news.article', 'news'],
      [appRouteBindings.eventsDetail, 'events-edit-page', 'events.event-record', 'events'],
      [
        appRouteBindings.genericItemsDetail,
        'generic-items-edit-page',
        'generic-items.generic-item',
        'generic-items',
      ],
      [appRouteBindings.faqDetail, 'faq-edit-page', 'faq.faq', 'faqs'],
      [
        appRouteBindings.cockpitCardsDetail,
        'cockpit-cards-edit-page',
        'cockpit-cards.cockpit-card',
        'cockpit-cards',
      ],
      [appRouteBindings.projectsDetail, 'projects-edit-page', 'projects.project', 'projects'],
      [appRouteBindings.poiDetail, 'poi-edit-page', 'poi.point-of-interest', 'poi'],
      [appRouteBindings.surveysDetail, 'surveys-edit-page', 'surveys.survey', 'surveys'],
    ];

    for (const [Binding, testId, contentType, collection] of cases) {
      render(<Binding />);
      await waitFor(() => {
        expect(screen.getByTestId(testId).getAttribute('data-principal-value')).toBe('user');
      });
      expect(routeState.getContent).toHaveBeenLastCalledWith('content-1', { contentType });
      expect(routeState.requestMainserverJson).toHaveBeenCalledWith(
        expect.objectContaining({
          url: `/api/v1/mainserver/${collection}/content-1`,
        })
      );
      cleanup();
    }
  });

  it.each(['user', 'organization'] as const)(
    'loads legacy vouchers with the %s principal without generic-item access',
    async (principal) => {
      routeState.params = { id: '6829' };
      routeState.getContent.mockResolvedValue({ data: { credentialSource: principal } });
      routeState.requestMainserverJson.mockImplementation(async ({ url }: { url: string }) => {
        if (url !== '/api/v1/mainserver/vouchers/6829') throw new Error('Forbidden');
        return { data: { dataProvider: { id: 'provider-1' } } };
      });
      const { MainserverResourcePrincipalBoundary } =
        await import('./mainserver-resource-principal-boundary');
      render(
        <MainserverResourcePrincipalBoundary contentType="vouchers.voucher">
          {(control) => <div data-testid="voucher-principal">{control.value}</div>}
        </MainserverResourcePrincipalBoundary>
      );

      await waitFor(() => {
        expect(screen.getByTestId('voucher-principal').textContent).toBe(principal);
      });
      expect(routeState.getContent).toHaveBeenCalledWith('6829', {
        contentType: 'vouchers.voucher',
      });
      expect(routeState.requestMainserverJson).toHaveBeenCalledWith({
        url: '/api/v1/mainserver/vouchers/6829',
        init: { headers: createMainserverReadHeaders(principal) },
      });
      expect(screen.queryByText('Resource principal unavailable')).toBeNull();
    }
  );

  it.each([404, 403])('uses the live Jobs reader only after a missing projection (%s)', async (status) => {
    routeState.params = { id: '909' };
    const { IamHttpError } = await import('../lib/iam-http-client');
    routeState.getContent.mockRejectedValue(
      new IamHttpError({ status, code: status === 404 ? 'not_found' : 'forbidden', message: 'Test' })
    );
    routeState.requestMainserverJson.mockResolvedValue({
      data: { dataProvider: { id: 'provider-1' } },
    });
    const { MainserverResourcePrincipalBoundary } =
      await import('./mainserver-resource-principal-boundary');
    render(
      <MainserverResourcePrincipalBoundary contentType="jobs.job">
        {(control) => <div data-testid="job-principal">{control.value}</div>}
      </MainserverResourcePrincipalBoundary>
    );

    if (status === 404) {
      expect((await screen.findByTestId('job-principal')).textContent).toBe('user');
      expect(routeState.requestMainserverJson).toHaveBeenCalledWith({
        url: '/api/v1/mainserver/jobs/909',
        init: { headers: createMainserverReadHeaders('user') },
      });
    } else {
      expect((await screen.findByRole('alert')).textContent).toContain('Read access denied');
      expect(routeState.requestMainserverJson).not.toHaveBeenCalled();
    }
  });

  it.each([
    ['poiDetail', 'poi-edit-page', 'poi.point-of-interest', 'poi'],
    ['newsDetail', 'news-edit-page', 'news.article', 'news'],
  ] as const)(
    'opens %s with the active organization when the projection is missing',
    async (binding, testId, contentType, collection) => {
      routeState.params = { id: '4711' };
      routeState.organizationContext = {
        activeOrganizationId: 'org-1',
        organizations: [
          {
            organizationId: 'org-1',
            organizationKey: 'org-1',
            displayName: 'Abfallwirtschaft',
            organizationType: 'municipality',
            contentAuthorPolicy: 'org_only',
            isActive: true,
            isDefaultContext: true,
          },
        ],
      };
      const { IamHttpError } = await import('../lib/iam-http-client');
      routeState.getContent.mockRejectedValue(
        new IamHttpError({ status: 404, code: 'not_found', message: 'Test' })
      );

      const { appRouteBindings } = await import('./app-route-bindings');
      const Binding = appRouteBindings[binding];
      render(<Binding />);

      expect((await screen.findByTestId(testId)).getAttribute('data-principal-value')).toBe(
        'organization'
      );
      expect(routeState.getContent).toHaveBeenCalledWith('4711', { contentType });
      expect(routeState.requestMainserverJson).toHaveBeenCalledWith({
        url: `/api/v1/mainserver/${collection}/4711`,
        init: { headers: createMainserverReadHeaders('organization') },
      });
    }
  );

  it.each(['jobs.job', 'poi.point-of-interest'])(
    'keeps the %s editor closed when the live reader denies access without a projection',
    async (contentType) => {
      routeState.params = { id: '909' };
      const { IamHttpError } = await import('../lib/iam-http-client');
      routeState.getContent.mockRejectedValue(
        new IamHttpError({ status: 404, code: 'not_found', message: 'Test' })
      );
      routeState.requestMainserverJson.mockRejectedValue(new Error('Forbidden'));
      const { MainserverResourcePrincipalBoundary } =
        await import('./mainserver-resource-principal-boundary');
      render(
        <MainserverResourcePrincipalBoundary contentType={contentType}>
          {() => <div data-testid="content-editor" />}
        </MainserverResourcePrincipalBoundary>
      );

      expect((await screen.findByRole('alert')).textContent).toContain(
        'Resource principal unavailable'
      );
      expect(routeState.requestMainserverJson).toHaveBeenCalledOnce();
      expect(screen.queryByTestId('content-editor')).toBeNull();
    }
  );

  it.each([
    ['not_found', 200, true],
    ['not_found', 404, true],
    ['organization_mainserver_credentials_missing', 404, true],
    ['forbidden', 404, true],
    ['database_unavailable', 404, true],
    ['network_error', 404, true],
    ['forbidden', 403, false],
  ] as const)(
    'tries the other detail source after an unsuccessful source read (%s, IAM %s)',
    async (code, iamStatus, retries) => {
      routeState.params = { id: '4711' };
      routeState.organizationContext = {
        activeOrganizationId: 'org-1',
        organizations: [
          {
            organizationId: 'org-1',
            organizationKey: 'org-1',
            displayName: 'Gemeinde',
            organizationType: 'municipality',
            contentAuthorPolicy: 'org_or_personal',
            isActive: true,
            isDefaultContext: true,
          },
        ],
      };
      const { IamHttpError } = await import('../lib/iam-http-client');
      if (iamStatus === 200) {
        routeState.getContent.mockResolvedValue({ data: { id: '4711' } });
      } else {
        routeState.getContent.mockRejectedValue(
          new IamHttpError({
            status: iamStatus,
            code: iamStatus === 404 ? 'not_found' : 'forbidden',
            message: 'Test',
          })
        );
      }
      routeState.requestMainserverJson
        .mockRejectedValueOnce(new MainserverApiError('acting_principal_type_required'))
        .mockRejectedValueOnce(new MainserverApiError(code));
      const { appRouteBindings } = await import('./app-route-bindings');
      render(<appRouteBindings.poiDetail />);

      if (retries) {
        expect((await screen.findByTestId('poi-edit-page')).getAttribute('data-principal-value')).toBe(
          'user'
        );
        expect(routeState.requestMainserverJson).toHaveBeenNthCalledWith(2, {
          url: '/api/v1/mainserver/poi/4711',
          init: { headers: createMainserverReadHeaders('organization') },
        });
        expect(routeState.requestMainserverJson).toHaveBeenNthCalledWith(3, {
          url: '/api/v1/mainserver/poi/4711',
          init: { headers: createMainserverReadHeaders('user') },
        });
      } else {
        expect((await screen.findByRole('alert')).textContent).toContain('Read access denied');
        expect(routeState.requestMainserverJson).not.toHaveBeenCalled();
      }
    }
  );

  it.each([undefined, 'organization'] as const)(
    'opens a personal Jobs direct link using the server selection despite projection %s',
    async (credentialSource) => {
      routeState.params = { id: '909' };
      routeState.organizationContext = {
        activeOrganizationId: 'org-1',
        organizations: [{
          organizationId: 'org-1', organizationKey: 'town', displayName: 'Town',
          organizationType: 'municipality', contentAuthorPolicy: 'org_only',
          isActive: true, isDefaultContext: true,
        }],
      };
      routeState.getContent.mockResolvedValue({ data: { credentialSource } });
      routeState.requestMainserverJson.mockImplementation(async ({ onResponse }) => {
        onResponse?.({ actingPrincipalType: 'user' });
        return { data: { dataProvider: { id: 'provider-1' } } };
      });
      const { MainserverResourcePrincipalBoundary } =
        await import('./mainserver-resource-principal-boundary');
      render(
        <MainserverResourcePrincipalBoundary contentType="jobs.job">
          {(control) => <div data-testid="job-principal">{control.value}</div>}
        </MainserverResourcePrincipalBoundary>
      );
      expect((await screen.findByTestId('job-principal')).textContent).toBe('user');
      expect(routeState.requestMainserverJson).toHaveBeenCalledWith({
        url: '/api/v1/mainserver/jobs/909', onResponse: expect.any(Function),
      });
    }
  );

  it('does not replace a denied explicit Jobs source with the projected source', async () => {
    routeState.params = { id: '909' };
    routeState.search = { principal: 'organization' };
    routeState.organizationContext = {
      activeOrganizationId: 'org-1',
      organizations: [{
        organizationId: 'org-1', organizationKey: 'town', displayName: 'Town',
        organizationType: 'municipality', contentAuthorPolicy: 'org_only',
        isActive: true, isDefaultContext: true,
      }],
    };
    routeState.getContent.mockResolvedValue({ data: { credentialSource: 'user' } });
    routeState.requestMainserverJson.mockRejectedValueOnce(new MainserverApiError('forbidden'));
    const { MainserverResourcePrincipalBoundary } =
      await import('./mainserver-resource-principal-boundary');
    render(
      <MainserverResourcePrincipalBoundary contentType="jobs.job">
        {() => <div data-testid="job-editor" />}
      </MainserverResourcePrincipalBoundary>
    );
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByTestId('job-editor')).toBeNull();
    expect(routeState.requestMainserverJson).toHaveBeenCalledOnce();
    expect(routeState.requestMainserverJson).toHaveBeenCalledWith({
      url: '/api/v1/mainserver/jobs/909',
      init: { headers: createMainserverReadHeaders('organization') },
    });
  });

  it.each(['org_or_personal', 'org_only'] as const)(
    'uses the personal Jobs list link with the %s policy',
    async (contentAuthorPolicy) => {
      routeState.params = { id: '909' };
      routeState.search = { principal: 'user' };
      routeState.organizationContext = {
        activeOrganizationId: 'org-1',
        organizations: [{
          organizationId: 'org-1',
          organizationKey: 'org-1',
          displayName: 'Town',
          organizationType: 'municipality',
          contentAuthorPolicy,
          isActive: true,
          isDefaultContext: true,
        }],
      };
      const { IamHttpError } = await import('../lib/iam-http-client');
      routeState.getContent.mockRejectedValue(
        new IamHttpError({ status: 404, code: 'not_found', message: 'Test' })
      );
      routeState.requestMainserverJson.mockResolvedValue({
        data: { dataProvider: { id: 'provider-1' } },
      });
      const { MainserverResourcePrincipalBoundary } =
        await import('./mainserver-resource-principal-boundary');
      render(
        <MainserverResourcePrincipalBoundary contentType="jobs.job">
          {(control) => <div data-testid="job-principal">{control.value}</div>}
        </MainserverResourcePrincipalBoundary>
      );

      expect((await screen.findByTestId('job-principal')).textContent).toBe('user');
      expect(routeState.requestMainserverJson).toHaveBeenCalledWith({
        url: '/api/v1/mainserver/jobs/909',
        init: { headers: createMainserverReadHeaders('user') },
      });
    }
  );

  it('shows the signed-in actor instead of a different projected POI owner', async () => {
    routeState.params = { id: 'poi-1' };
    routeState.authUser = { id: 'user-1', displayName: 'Redaktion' };
    routeState.getContent.mockResolvedValue({
      data: { credentialSource: 'user', sourceDataProviderName: 'Fremder Inhaber' },
    });
    const { MainserverResourcePrincipalBoundary } =
      await import('./mainserver-resource-principal-boundary');
    render(
      <MainserverResourcePrincipalBoundary contentType="poi.point-of-interest">
        {(control) => control.kind === 'fixed' && <span>{control.label}</span>}
      </MainserverResourcePrincipalBoundary>
    );
    expect(await screen.findByText('Redaktion')).toBeTruthy();
    expect(screen.queryByText('Fremder Inhaber')).toBeNull();
  });

  it('retains the mounted detail editor but disables it while its principal context is rechecked', async () => {
    routeState.params = { id: 'content-1' };
    routeState.authUser = { id: 'user-1', instanceId: 'de-musterhausen' };
    const { MainserverResourcePrincipalBoundary } =
      await import('./mainserver-resource-principal-boundary');
    const editor = (control: MainserverPrincipalControlModel) => (
      <input aria-label="Retained draft" defaultValue={control.value} />
    );
    const view = render(
      <MainserverResourcePrincipalBoundary contentType="news.article">
        {editor}
      </MainserverResourcePrincipalBoundary>
    );
    const input = await screen.findByLabelText('Retained draft');
    fireEvent.change(input, { target: { value: 'Unsaved edit' } });
    routeState.organizationContextIsLoading = true;
    routeState.getContent.mockReturnValueOnce(new Promise(() => undefined));
    view.rerender(
      <MainserverResourcePrincipalBoundary contentType="news.article">
        {editor}
      </MainserverResourcePrincipalBoundary>
    );
    await waitFor(() => expect(input.closest('fieldset')?.disabled).toBe(true));
    expect(screen.getByLabelText('Retained draft')).toBe(input);
    expect((input as HTMLInputElement).value).toBe('Unsaved edit');
  });

  it('renders a regular loading status before showing an edit route', async () => {
    routeState.params = { id: 'content-1' };
    let resolveContent: ((value: unknown) => void) | undefined;
    routeState.getContent.mockReturnValue(
      new Promise((resolve) => {
        resolveContent = resolve;
      })
    );

    const { appRouteBindings } = await import('./app-route-bindings');
    render(<appRouteBindings.newsDetail />);

    expect(screen.getByRole('status').textContent).toContain('Resource principal loading');
    expect(screen.queryByText('Resource principal unavailable')).toBeNull();
    expect(screen.queryByTestId('news-edit-page')).toBeNull();

    resolveContent?.({
      data: {
        credentialSource: 'user',
        sourceDataProviderName: 'Personal DataProvider',
      },
    });

    await waitFor(() => {
      expect(screen.getByTestId('news-edit-page').getAttribute('data-principal-value')).toBe(
        'user'
      );
    });
    expect(screen.queryByText('Resource principal loading')).toBeNull();
  });

  it('keeps the news editor in place while its resource access is rechecked', async () => {
    routeState.params = { id: 'content-1' };
    routeState.authUser = { id: 'user-1', instanceId: 'de-musterhausen' };
    const { appRouteBindings } = await import('./app-route-bindings');
    const view = render(<appRouteBindings.newsDetail />);
    const editor = await screen.findByTestId('news-edit-page');

    routeState.getContent.mockReturnValueOnce(new Promise(() => undefined));
    routeState.organizationContextIsLoading = true;
    view.rerender(<appRouteBindings.newsDetail />);

    expect(screen.getByTestId('news-edit-page')).toBe(editor);
    expect(editor.closest('fieldset')?.disabled).toBe(true);
    expect(screen.getByText('Resource principal loading').classList.contains('sr-only')).toBe(true);
  });

  it.each([
    ['measurementStationsDetail', 'station-detail'],
    ['measurementStationsEditor', 'station-editor'],
  ] as const)('opens local %s without a Mainserver resource lookup', async (binding, testId) => {
    routeState.authUser = { id: 'editor', instanceId: 'test' };
    routeState.params = { id: 'local-station' };
    const { appRouteBindings } = await import('./app-route-bindings');
    const Page = appRouteBindings[binding];
    render(<Page />);
    expect(await screen.findByTestId(testId)).toBeTruthy();
    expect(routeState.requestMainserverJson).not.toHaveBeenCalled();
    expect(routeState.getContent).not.toHaveBeenCalled();
  });

  it.each([
    ['newsDetail', 'news.article'],
    ['jobsDetail', 'jobs.job'],
    ['constructionSitesDetail', 'construction-sites.construction-site'],
  ] as const)(
    'enables the %s ownership panel only after server-side transfer authorization',
    async (binding, contentType) => {
      routeState.authUser = { id: 'user-1', instanceId: 'de-musterhausen' };
      routeState.params = { id: 'content-1' };
      routeState.enabledMainserverMutationActions = ['content.transferOwnership'];
      routeState.requestMainserverJson
        .mockResolvedValueOnce({
          data: { dataProvider: { id: 'provider-1', name: 'Frischer DataProvider' } },
        })
        .mockResolvedValueOnce({
          data: { canTransfer: true },
          currentOwner: {
            principal: { type: 'account', id: 'account-1' },
            principalResolution: 'resolved',
            displayName: 'Aktueller Account',
          },
        });

      const { appRouteBindings } = await import('./app-route-bindings');
      const Page = appRouteBindings[binding];
      render(<Page />);

      await waitFor(() => {
        expect(
          screen.getByTestId('content-ownership-panel').getAttribute('data-can-transfer')
        ).toBe('true');
      });
      expect(screen.getByTestId('content-ownership-panel').textContent).toBe('Aktueller Account');
      expect(
        screen.getByTestId('content-ownership-panel').getAttribute('data-principal-resolution')
      ).toBe('resolved');
      expect(routeState.requestMainserverJson).toHaveBeenCalledWith(
        expect.objectContaining({
          url: `/api/v1/mainserver/content-ownership/${contentType}/content-1/authorization`,
        })
      );
    }
  );

  it('keeps server transfer authorization independent from delayed capability loading', async () => {
    routeState.authUser = { id: 'user-1', instanceId: 'de-musterhausen' };
    routeState.params = { id: 'content-1' };
    routeState.requestMainserverJson
      .mockResolvedValueOnce({
        data: { dataProvider: { id: 'provider-1', name: 'Frischer DataProvider' } },
      })
      .mockResolvedValueOnce({
        data: { canTransfer: true },
        currentOwner: {
          principal: { type: 'account', id: 'account-1' },
          principalResolution: 'resolved',
          displayName: 'Aktueller Account',
        },
      });

    const { appRouteBindings } = await import('./app-route-bindings');
    const view = render(<appRouteBindings.newsDetail />);

    await waitFor(() => {
      expect(screen.getByTestId('content-ownership-panel').textContent).toBe('Aktueller Account');
    });
    expect(screen.getByTestId('content-ownership-panel').getAttribute('data-supported')).toBe(
      'false'
    );
    expect(screen.getByTestId('content-ownership-panel').getAttribute('data-can-transfer')).toBe(
      'true'
    );

    routeState.enabledMainserverMutationActions = ['content.transferOwnership'];
    view.rerender(<appRouteBindings.newsDetail />);

    await waitFor(() => {
      expect(screen.getByTestId('content-ownership-panel').getAttribute('data-supported')).toBe(
        'true'
      );
    });
    expect(screen.getByTestId('content-ownership-panel').getAttribute('data-can-transfer')).toBe(
      'true'
    );
    expect(routeState.requestMainserverJson).toHaveBeenCalledTimes(2);
  });

  it('reloads server transfer authorization when the authenticated user changes', async () => {
    routeState.params = { id: 'content-1' };
    routeState.authUser = { id: 'user-1', instanceId: 'de-musterhausen' };
    routeState.enabledMainserverMutationActions = ['content.transferOwnership'];
    let resolveRevalidation: ((value: unknown) => void) | undefined;
    routeState.requestMainserverJson
      .mockResolvedValueOnce({
        data: { dataProvider: { id: 'provider-1', name: 'Frischer DataProvider' } },
      })
      .mockResolvedValueOnce({
        data: { canTransfer: true },
        currentOwner: {
          principal: { type: 'account', id: 'account-1' },
          principalResolution: 'resolved',
          displayName: 'Aktueller Account',
        },
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRevalidation = resolve;
          })
      );

    const { appRouteBindings } = await import('./app-route-bindings');
    const view = render(<appRouteBindings.newsDetail />);

    await waitFor(() => {
      expect(screen.getByTestId('content-ownership-panel').getAttribute('data-can-transfer')).toBe(
        'true'
      );
    });

    routeState.authUser = { id: 'user-2', instanceId: 'de-musterhausen' };
    view.rerender(<appRouteBindings.newsDetail />);

    expect(screen.getByTestId('content-ownership-panel').getAttribute('data-can-transfer')).toBe(
      'false'
    );
    await act(async () => {
      resolveRevalidation?.({
        data: { canTransfer: false },
        currentOwner: {
          principal: { type: 'account', id: 'account-1' },
          principalResolution: 'resolved',
          displayName: 'Aktueller Account',
        },
      });
    });
    await waitFor(() => {
      expect(screen.getByTestId('content-ownership-panel').getAttribute('data-can-transfer')).toBe(
        'false'
      );
    });
    expect(routeState.requestMainserverJson).toHaveBeenCalledTimes(3);
  });

  it('shows unresolved ownership even when transfer authorization is denied', async () => {
    routeState.params = { id: 'content-1' };
    routeState.requestMainserverJson
      .mockResolvedValueOnce({
        data: { dataProvider: { id: 'provider-1', name: 'Frischer DataProvider' } },
      })
      .mockResolvedValueOnce({
        data: { canTransfer: false },
        currentOwner: {
          principalResolution: 'unresolved',
          displayName: 'Nicht zugeordneter DataProvider',
        },
      });

    const { appRouteBindings } = await import('./app-route-bindings');
    render(<appRouteBindings.newsDetail />);

    await waitFor(() => {
      expect(
        screen.getByTestId('content-ownership-panel').getAttribute('data-principal-resolution')
      ).toBe('unresolved');
    });
    expect(screen.getByTestId('content-ownership-panel').getAttribute('data-can-transfer')).toBe(
      'false'
    );
    expect(screen.getByTestId('content-ownership-panel').textContent).toBe(
      'Nicht zugeordneter DataProvider (extern)'
    );
  });

  it('loads survey ownership status although surveys cannot be transferred', async () => {
    routeState.params = { id: 'survey-1' };
    routeState.requestMainserverJson
      .mockResolvedValueOnce({
        data: { dataProvider: { id: 'provider-1', name: 'Survey DataProvider' } },
      })
      .mockResolvedValueOnce({
        data: { canTransfer: false },
        currentOwner: {
          principalResolution: 'resolved',
          principal: { type: 'organization', id: 'org-1' },
          displayName: 'Survey-Organisation',
        },
      });

    const { appRouteBindings } = await import('./app-route-bindings');
    render(<appRouteBindings.surveysDetail />);

    await waitFor(() => {
      expect(screen.getByTestId('content-ownership-panel').textContent).toBe('Survey-Organisation');
    });
    expect(routeState.requestMainserverJson).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/api/v1/mainserver/content-ownership/surveys.survey/survey-1/authorization',
      })
    );
    expect(screen.getByTestId('content-ownership-panel').getAttribute('data-supported')).toBe(
      'false'
    );
  });

  it('uses the current editor principal when the owner projection has no credential source', async () => {
    routeState.params = { id: 'content-1' };
    routeState.authUser = {
      id: 'user-1',
      displayName: 'System Administration',
      instanceId: 'de-musterhausen',
    };
    routeState.getContent.mockResolvedValue({
      data: {
        credentialSource: undefined,
        sourceDataProviderName: 'Unresolved DataProvider',
      },
    });

    const { appRouteBindings } = await import('./app-route-bindings');
    render(<appRouteBindings.newsDetail />);

    await waitFor(() => {
      expect(screen.getByTestId('news-edit-page').getAttribute('data-principal-value')).toBe(
        'user'
      );
    });
    expect(screen.queryByText('Resource principal unavailable')).toBeNull();
    expect(routeState.requestMainserverJson).toHaveBeenCalledWith(
      expect.objectContaining({
        init: expect.objectContaining({ headers: expect.any(Headers) }),
        url: '/api/v1/mainserver/news/content-1',
      })
    );
  });

  it('retries a missing projected principal when the editor context becomes ready', async () => {
    routeState.params = { id: 'content-1' };
    routeState.authUser = {
      id: 'user-1',
      displayName: 'System Administration',
      instanceId: 'de-musterhausen',
    };
    routeState.organizationContextIsLoading = true;
    routeState.getContent.mockResolvedValue({
      data: {
        credentialSource: undefined,
        sourceDataProviderName: 'Unresolved DataProvider',
      },
    });

    const { appRouteBindings } = await import('./app-route-bindings');
    const view = render(<appRouteBindings.newsDetail />);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Resource principal unavailable');
    });

    routeState.organizationContextIsLoading = false;
    view.rerender(<appRouteBindings.newsDetail />);

    await waitFor(() => {
      expect(screen.getByTestId('news-edit-page').getAttribute('data-principal-value')).toBe(
        'user'
      );
    });
    expect(routeState.getContent).toHaveBeenCalledTimes(2);
  });

  it('shows the persistent error state when loading the resource principal fails', async () => {
    routeState.params = { id: 'content-1' };
    routeState.getContent.mockRejectedValue(new Error('Mainserver unavailable'));

    const { appRouteBindings } = await import('./app-route-bindings');
    render(<appRouteBindings.newsDetail />);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Resource principal unavailable');
    });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByTestId('news-edit-page')).toBeNull();
  });

  it('passes the host principal to the construction overview and waits for a ready context', async () => {
    routeState.search = { type: 'construction-sites.construction-site' };
    routeState.organizationContext = {
      activeOrganizationId: 'org-1',
      organizations: [
        {
          organizationId: 'org-1',
          organizationKey: 'org-1',
          displayName: 'Town',
          organizationType: 'municipality',
          contentAuthorPolicy: 'org_only',
          isActive: true,
          isDefaultContext: true,
        },
      ],
    };
    const { appRouteBindings } = await import('./app-route-bindings');
    const page = render(<appRouteBindings.content />);
    expect(screen.getByTestId('construction-list-principal').textContent).toBe('organization');
    routeState.organizationContextIsLoading = true;
    page.rerender(<appRouteBindings.content />);
    expect(screen.queryByTestId('construction-list-principal')).toBeNull();
    expect(screen.getByText('Author context loading')).toBeTruthy();
  });

  it.each([
    ['construction-sites.construction-site', 'construction-list-principal'],
    ['jobs.job', 'jobs-list'],
  ])('opens the shared transfer list from %s with effective transfer access', async (type, testId) => {
    routeState.search = { type };
    routeState.enabledMainserverMutationActions = ['content.transferOwnership'];
    const { appRouteBindings } = await import('./app-route-bindings');
    const page = render(<appRouteBindings.content />);
    expect(screen.getByTestId(testId)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'content.batch.title' })).toBeNull();

    routeState.contentPermissionActions = ['content.transferOwnership'];
    page.rerender(<appRouteBindings.content />);
    fireEvent.click(screen.getByRole('button', { name: 'content.batch.title' }));
    expect(screen.queryByTestId(testId)).toBeNull();
    expect(screen.getByTestId('content-list-page').getAttribute('data-mutation-actions')).toBe(
      'content.transferOwnership'
    );
    expect(routeState.search.type).toBe(type);

    fireEvent.click(screen.getByRole('button', { name: 'content.actions.back' }));
    expect(screen.getByTestId(testId)).toBeTruthy();
  });

  it('passes the filtered host projection to the Jobs view during a refresh', async () => {
    routeState.search = {
      type: 'jobs.job', page: 2, pageSize: 25, q: 'Planung',
      employmentType: 'Vollzeit', visible: 'false', temporal: 'planned',
    };
    routeState.useContents.mockReturnValue({
      contents: [{ id: 'job-1', title: 'Planung' }],
      pagination: { page: 2, pageSize: 25, total: 28 },
      metadata: {
        hasRunningMainserverSync: true,
        isTotalFinal: false,
        mainserverSyncStates: [{ contentType: 'jobs.job', isSyncRunning: true }],
      },
    });
    const { appRouteBindings } = await import('./app-route-bindings');
    render(<appRouteBindings.content />);

    expect(screen.getByTestId('jobs-list').textContent).toBe('Planung');
    expect(routeState.useContents).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'jobs.job', q: 'Planung', page: 2, pageSize: 25,
        jobFilters: { employmentType: 'Vollzeit', visible: 'false', temporal: 'planned' },
      })
    );
    expect(routeState.requestMainserverJson).not.toHaveBeenCalled();
  });

  it('keeps projected Jobs visible when writing context is unavailable for the current organization', async () => {
    routeState.search = { type: 'jobs.job' };
    routeState.organizationContext = { activeOrganizationId: 'org-1', organizations: [] };
    routeState.organizationContextError = new Error('unavailable');
    routeState.useContents.mockReturnValue({
      contents: [{ id: 'job-1', title: 'Planung' }],
      pagination: { page: 1, pageSize: 25, total: 1 },
    });
    const { appRouteBindings } = await import('./app-route-bindings');
    render(<appRouteBindings.content />);

    expect(screen.getByTestId('jobs-list').textContent).toBe('Planung');
  });

  it('uses the same host projection for another registered view and its language filter', async () => {
    routeState.search = { type: 'faq.faq', languageCode: ' DE-de ' };
    routeState.useContents.mockReturnValue({
      contents: [{ id: 'faq-1', title: 'Öffnungszeiten' }],
      pagination: { page: 1, pageSize: 25, total: 1 },
    });
    const { appRouteBindings } = await import('./app-route-bindings');
    render(<appRouteBindings.content />);

    expect(screen.getByTestId('faq-list-page').textContent).toBe('Öffnungszeiten');
    expect(routeState.useContents).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'faq.faq', languageCode: 'de-de', page: 1, pageSize: 25, sortBy: undefined,
      })
    );
    expect(routeState.requestMainserverJson).not.toHaveBeenCalled();
  });

  it('passes the construction site snapshot and range filters to the registered overview', async () => {
    routeState.search = {
      type: 'construction-sites.construction-site', q: 'Brücke',
      category: 'Verkehr', dateStart: '2026-03-03', dateEnd: '2026-03-10',
    };
    routeState.useContents.mockReturnValue({
      contents: [{ id: 'site-1', title: 'Brücke' }],
      pagination: { page: 1, pageSize: 25, total: 1 },
    });
    const { appRouteBindings } = await import('./app-route-bindings');
    render(<appRouteBindings.content />);

    expect(screen.getByTestId('construction-list-rows').textContent).toBe('Brücke');
    expect(routeState.useContents).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'construction-sites.construction-site', q: 'Brücke',
        constructionSiteFilters: { category: 'Verkehr', dateStart: '2026-03-03', dateEnd: '2026-03-10' },
      })
    );
    expect(routeState.requestMainserverJson).not.toHaveBeenCalled();
  });

  it('offers organization or personal principal choice when contentAuthorPolicy is org_or_personal', async () => {
    routeState.authUser = {
      id: 'user-1',
      displayName: 'Max Mustermann',
    };
    routeState.organizationContext = {
      activeOrganizationId: 'org-1',
      organizations: [
        {
          organizationId: 'org-1',
          organizationKey: 'org-1',
          displayName: 'Organisation Musterstadt',
          organizationType: 'municipality',
          contentAuthorPolicy: 'org_or_personal',
          isActive: true,
          isDefaultContext: true,
        },
      ],
    };

    const { appRouteBindings } = await import('./app-route-bindings');

    render(<appRouteBindings.newsEditor />);

    await waitFor(() => {
      expect(screen.getByTestId('news-create-principal-kind').textContent).toBe('selectable');
    });
    expect(screen.getByTestId('news-create-principal-value').textContent).toBe('organization');
    expect(screen.getByTestId('news-create-principal-options').textContent).toBe(
      'Organisation Musterstadt|Max Mustermann'
    );
  });

  it('can preload the changelog route before rendering its server releases', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');
    routeState.useLoaderData.mockReturnValue([
      { tag: 'studio-v1.4.0', name: 'Studio 1.4.0', publishedAt: '2026-11-13T17:57:57Z', body: '' },
    ]);

    expect(appRouteBindings.changelog.preload).toBeTypeOf('function');
    await appRouteBindings.changelog.preload?.();
    render(<appRouteBindings.changelog />);

    expect(screen.getByRole('heading', { name: 'Studio 1.4.0', level: 2 })).toBeTruthy();
    expect(screen.queryByText('Interfaces loading fallback')).toBeNull();
  });

  it('renders lazy bindings and route-param based bindings with normalized params and search values', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');

    routeState.params = {
      id: 'content-7',
      groupId: 'group-5',
      instanceId: 'instance-3',
      caseId: 'case-3',
      legalTextVersionId: 'legal-2',
      organizationId: 'org-4',
      roleId: 'role-6',
      userId: 'user-8',
      jobId: 'job-9',
    };
    routeState.search = {
      tab: 'members',
    };

    for (const binding of [
      appRouteBindings.interfaces,
      appRouteBindings.adminGroups,
      appRouteBindings.adminGroupDetail,
      appRouteBindings.adminOrganizations,
      appRouteBindings.adminOrganizationDetail,
      appRouteBindings.adminRoles,
      appRouteBindings.adminUserDetail,
      appRouteBindings.monitoring,
      appRouteBindings.monitoringJobs,
      appRouteBindings.monitoringJobDetail,
    ]) {
      expect(binding.preload).toBeTypeOf('function');
      await binding.preload?.();
    }

    render(<appRouteBindings.interfaces />);
    await waitFor(() => expect(screen.getByTestId('interfaces-page')).toBeTruthy());
    cleanup();

    render(<appRouteBindings.adminGroups />);
    await waitFor(() => expect(screen.getByTestId('groups-page')).toBeTruthy());
    cleanup();

    render(<appRouteBindings.adminGroupDetail />);
    await waitFor(() =>
      expect(screen.getByTestId('group-detail-page').textContent).toBe('group-5')
    );
    cleanup();

    render(<appRouteBindings.adminOrganizations />);
    await waitFor(() => expect(screen.getByTestId('organizations-page')).toBeTruthy());
    cleanup();

    render(<appRouteBindings.adminOrganizationDetail />);
    await waitFor(() =>
      expect(screen.getByTestId('organization-detail-page').textContent).toBe(
        'org-4:organization:members'
      )
    );
    expect(routeState.normalizeOrganizationDetailTab).toHaveBeenCalledWith('members');
    cleanup();

    render(<appRouteBindings.adminRoles />);
    await waitFor(() => expect(screen.getByTestId('roles-page')).toBeTruthy());
    cleanup();

    render(<appRouteBindings.adminUserDetail />);
    await waitFor(() => expect(screen.getByTestId('user-edit-page').textContent).toBe('user-8'));
    cleanup();

    render(<appRouteBindings.contentCreate />);
    expect(screen.getByTestId('content-type-picker-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.contentDetail />);
    expect(screen.getByTestId('content-editor-page').textContent).toBe('edit:content-7:general');
    cleanup();

    render(<appRouteBindings.adminInstanceDetail />);
    expect(screen.getByTestId('instance-detail-page').textContent).toBe('instance-3');
    cleanup();

    render(<appRouteBindings.adminRoleDetail />);
    expect(routeState.normalizeRoleDetailTab).toHaveBeenCalledWith('members');
    expect(screen.getByTestId('role-detail-page').textContent).toBe('role-6:role:members');
    cleanup();

    render(<appRouteBindings.adminLegalTextDetail />);
    expect(screen.getByTestId('legal-text-detail-page').textContent).toBe('legal-2');
    cleanup();

    render(<appRouteBindings.adminIam />);
    expect(routeState.normalizeIamTab).toHaveBeenCalledWith('members');
    expect(screen.getByTestId('iam-viewer-page').textContent).toBe('iam:members');
    cleanup();

    render(<appRouteBindings.adminIamGovernanceDetail />);
    expect(screen.getByTestId('iam-governance-detail-page').textContent).toBe('case-3');
    cleanup();

    render(<appRouteBindings.adminIamDsrDetail />);
    expect(screen.getByTestId('iam-dsr-detail-page').textContent).toBe('case-3');
    cleanup();

    render(<appRouteBindings.accountPrivacyDetail />);
    expect(screen.getByTestId('account-privacy-detail-page').textContent).toBe('case-3');
    cleanup();

    render(<appRouteBindings.newsList />);
    expect(screen.getByTestId('content-list-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.newsEditor />);
    expect(screen.getByTestId('news-create-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.newsDetail />);
    await waitFor(() => expect(screen.getByTestId('news-edit-page')).toBeTruthy());
    cleanup();

    render(<appRouteBindings.monitoring />);
    await waitFor(() => expect(screen.getByTestId('monitoring-overview-page')).toBeTruthy());
    cleanup();

    render(<appRouteBindings.monitoringJobs />);
    await waitFor(() => expect(screen.getByTestId('monitoring-jobs-page')).toBeTruthy());
    cleanup();

    render(<appRouteBindings.monitoringJobDetail />);
    await waitFor(() =>
      expect(screen.getByTestId('monitoring-job-detail-page').textContent).toBe('job-9')
    );
  });

  it('falls back to empty string route params when router params are not strings', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');

    routeState.params = {
      id: 123,
      caseId: null,
      groupId: null,
      instanceId: false,
      legalTextVersionId: { value: 'legal-2' },
      organizationId: ['org-4'],
      roleId: undefined,
      userId: 0,
    };
    routeState.search = {
      tab: undefined,
    };

    render(<appRouteBindings.contentDetail />);
    expect(screen.getByTestId('content-editor-page').textContent).toBe('edit::general');
    cleanup();

    render(<appRouteBindings.adminInstanceDetail />);
    expect(screen.getByTestId('instance-detail-page').textContent).toBe('');
    cleanup();

    render(<appRouteBindings.adminRoleDetail />);
    expect(routeState.normalizeRoleDetailTab).toHaveBeenCalledWith(undefined);
    expect(screen.getByTestId('role-detail-page').textContent).toBe(':role:');
    cleanup();

    render(<appRouteBindings.adminLegalTextDetail />);
    expect(screen.getByTestId('legal-text-detail-page').textContent).toBe('');
    cleanup();

    render(<appRouteBindings.adminGroupDetail />);
    await waitFor(() => expect(screen.getByTestId('group-detail-page').textContent).toBe(''));
    cleanup();

    render(<appRouteBindings.adminOrganizationDetail />);
    await waitFor(() =>
      expect(screen.getByTestId('organization-detail-page').textContent).toBe(':organization:')
    );
    cleanup();

    render(<appRouteBindings.adminUserDetail />);
    await waitFor(() => expect(screen.getByTestId('user-edit-page').textContent).toBe(''));
    cleanup();

    render(<appRouteBindings.adminIamGovernanceDetail />);
    expect(screen.getByTestId('iam-governance-detail-page').textContent).toBe('');
    cleanup();

    render(<appRouteBindings.adminIamDsrDetail />);
    expect(screen.getByTestId('iam-dsr-detail-page').textContent).toBe('');
    cleanup();

    render(<appRouteBindings.accountPrivacyDetail />);
    expect(screen.getByTestId('account-privacy-detail-page').textContent).toBe('');
  });

  it('exposes the direct page bindings for the canonical route keys', async () => {
    const { appRouteBindings } = await import('./app-route-bindings');
    routeState.authUser = { id: 'user-1', instanceId: 'de-musterhausen' };
    routeState.params = { id: 'content-1' };

    render(<appRouteBindings.home />);
    expect(screen.getByTestId('home-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.account />);
    expect(screen.getByTestId('account-profile-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.accountPrivacy />);
    expect(screen.getByTestId('account-privacy-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.accountPrivacyDetail />);
    expect(screen.getByTestId('account-privacy-detail-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.accountRules />);
    expect(screen.getByTestId('account-rules-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.content />);
    expect(screen.getByTestId('content-list-page').getAttribute('data-principal')).toBe('user');
    expect(screen.getByTestId('content-list-page').getAttribute('data-mutation-actions')).toBe('');
    cleanup();

    render(<appRouteBindings.media />);
    expect(screen.getByTestId('media-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.mediaUsage />);
    expect(screen.getByTestId('media-usage-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.adminUsers />);
    expect(screen.getByTestId('user-list-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.adminUserCreate />);
    expect(screen.getByTestId('user-create-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.adminOrganizationCreate />);
    expect(screen.getByTestId('organization-create-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.adminInstances />);
    expect(screen.getByTestId('instances-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.adminInstanceCreate />);
    expect(screen.getByTestId('instance-create-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.adminRoleCreate />);
    expect(screen.getByTestId('role-create-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.adminGroupCreate />);
    expect(screen.getByTestId('group-create-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.adminLegalTexts />);
    expect(screen.getByTestId('legal-texts-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.adminLegalTextCreate />);
    expect(screen.getByTestId('legal-text-create-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.adminApiPhase1Test />);
    expect(screen.getByTestId('phase1-test-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.eventsList />);
    expect(screen.getByTestId('content-list-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.eventsEditor />);
    expect(screen.getByTestId('events-create-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.eventsDetail />);
    await waitFor(() => expect(screen.getByTestId('events-edit-page')).toBeTruthy());
    cleanup();

    render(<appRouteBindings.genericItemsList />);
    expect(screen.getByTestId('content-list-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.genericItemsEditor />);
    expect(screen.getByTestId('generic-items-create-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.genericItemsDetail />);
    await waitFor(() => expect(screen.getByTestId('generic-items-edit-page')).toBeTruthy());
    cleanup();

    render(<appRouteBindings.projectsList />);
    expect(screen.getByTestId('content-list-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.projectsEditor />);
    expect(screen.getByTestId('projects-create-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.projectsDetail />);
    await waitFor(() => expect(screen.getByTestId('projects-edit-page')).toBeTruthy());
    cleanup();

    render(<appRouteBindings.poiList />);
    expect(screen.getByTestId('content-list-page')).toBeTruthy();
    cleanup();

    render(<appRouteBindings.poiEditor />);
    expect(screen.getByTestId('poi-create-page')).toBeTruthy();
    expect(screen.getByTestId('poi-create-page').textContent).toBe('de-musterhausen');
    cleanup();

    render(<appRouteBindings.poiDetail />);
    await waitFor(() => expect(screen.getByTestId('poi-edit-page')).toBeTruthy());
    expect(screen.getByTestId('poi-edit-page').textContent).toBe('de-musterhausen');
  });
});

describe('search plugin access context', () => {
  it('shows an organization error with recovery instead of an endless loading state', async () => {
    routeState.organizationContextError = new Error('unavailable');
    const { SearchPluginRoutePage } = await import('./app-route-bindings');
    render(<SearchPluginRoutePage Page={() => <div>Search results</div>} />);
    expect(screen.getByRole('alert').textContent).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'shared.errorFallback.retry' }));
    expect(routeState.refetchOrganizationContext).toHaveBeenCalled();
    expect(screen.queryByText('Search results')).toBeNull();
    routeState.organizationContextError = null;
  });
});
