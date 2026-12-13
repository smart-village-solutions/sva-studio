import { t } from '../i18n';
import type { BreadcrumbItem } from './breadcrumbs';

const overviewBreadcrumb = (): BreadcrumbItem => ({
  href: '/',
  label: t('shell.sidebar.overview'),
});

const mobileAppBreadcrumbs = (label: string): readonly BreadcrumbItem[] => [
  overviewBreadcrumb(),
  { label: t('shell.sidebar.mobileApp') },
  { label },
];

const modulesLabel = () => t('interfaces.appConfiguration.modules.navigation');

const contentEditorBreadcrumbs = (
  label: string,
  list?: Pick<BreadcrumbItem, 'label' | 'search'>
): readonly BreadcrumbItem[] => [
  overviewBreadcrumb(),
  { href: '/admin/content', ...(list ?? { label: t('content.page.title') }) },
  { label },
];

const jobsBreadcrumb = () => ({
  label: t('jobs.list.title'),
  search: { type: 'jobs.job', page: 1 } as const,
});
const constructionSitesBreadcrumb = () => ({
  label: t('construction-sites.list.title'),
  search: { type: 'construction-sites.construction-site', page: 1 } as const,
});

export const breadcrumbRoutes: ReadonlyArray<
  Readonly<{
    build: () => ReadonlyArray<BreadcrumbItem>;
    pattern: RegExp;
  }>
> = [
  {
    pattern: /^\/changelog$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.changelog') }],
  },
  {
    pattern: /^\/$/,
    build: () => [{ label: t('shell.sidebar.overview') }],
  },
  {
    pattern: /^\/account\/privacy\/[^/]+$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/account', label: t('account.profile.title') },
      { href: '/account/privacy', label: t('account.privacy.title') },
      { label: t('account.privacy.detail.title') },
    ],
  },
  {
    pattern: /^\/account\/privacy$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/account', label: t('account.profile.title') },
      { label: t('account.privacy.title') },
    ],
  },
  {
    pattern: /^\/account\/rules$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/account', label: t('account.profile.title') },
      { label: t('account.rules.title') },
    ],
  },
  {
    pattern: /^\/account$/,
    build: () => [overviewBreadcrumb(), { label: t('account.profile.title') }],
  },
  {
    pattern: /^\/admin\/content\/new$/,
    build: () => contentEditorBreadcrumbs(t('content.typePicker.title')),
  },
  {
    pattern: /^\/admin\/content\/[^/]+$/,
    build: () => contentEditorBreadcrumbs(t('content.editor.editTitle')),
  },
  {
    pattern: /^\/admin\/content$/,
    build: () => [overviewBreadcrumb(), { label: t('content.page.title') }],
  },
  {
    pattern: /^\/admin\/static-pages$/,
    build: () => [overviewBreadcrumb(), { label: t('static-pages.navigation.title') }],
  },
  {
    pattern: /^\/admin\/static-pages\/new$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/static-pages', label: t('static-pages.navigation.title') },
      { label: t('static-pages.actions.create') },
    ],
  },
  {
    pattern: /^\/admin\/static-pages\/[^/]+$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/static-pages', label: t('static-pages.navigation.title') },
      { label: t('static-pages.actions.edit') },
    ],
  },
  {
    pattern: /^\/admin\/news\/new$/,
    build: () => contentEditorBreadcrumbs(t('news.editor.createTitle')),
  },
  {
    pattern: /^\/admin\/news\/[^/]+$/,
    build: () => contentEditorBreadcrumbs(t('news.editor.editTitle')),
  },
  {
    pattern: /^\/admin\/events\/new$/,
    build: () => contentEditorBreadcrumbs(t('events.editor.createTitle')),
  },
  {
    pattern: /^\/admin\/events\/[^/]+$/,
    build: () => contentEditorBreadcrumbs(t('events.editor.editTitle')),
  },
  {
    pattern: /^\/admin\/poi\/new$/,
    build: () => contentEditorBreadcrumbs(t('poi.editor.createTitle')),
  },
  {
    pattern: /^\/admin\/poi\/[^/]+$/,
    build: () => contentEditorBreadcrumbs(t('poi.editor.editTitle')),
  },
  {
    pattern: /^\/admin\/tours\/new$/,
    build: () => contentEditorBreadcrumbs(t('tours.create')),
  },
  {
    pattern: /^\/admin\/tours\/[^/]+$/,
    build: () => contentEditorBreadcrumbs(t('tours.edit')),
  },
  {
    pattern: /^\/admin\/jobs\/new$/,
    build: () => contentEditorBreadcrumbs(t('jobs.editor.create'), jobsBreadcrumb()),
  },
  {
    pattern: /^\/admin\/jobs\/[^/]+$/,
    build: () => contentEditorBreadcrumbs(t('jobs.editor.edit'), jobsBreadcrumb()),
  },
  {
    pattern: /^\/admin\/construction-sites\/new$/,
    build: () =>
      contentEditorBreadcrumbs(
        t('construction-sites.editor.create'),
        constructionSitesBreadcrumb()
      ),
  },
  {
    pattern: /^\/admin\/construction-sites\/[^/]+$/,
    build: () =>
      contentEditorBreadcrumbs(t('construction-sites.editor.edit'), constructionSitesBreadcrumb()),
  },
  {
    pattern: /^\/admin\/generic-items\/new$/,
    build: () => contentEditorBreadcrumbs(t('genericItems.editor.createTitle')),
  },
  {
    pattern: /^\/admin\/generic-items\/[^/]+$/,
    build: () => contentEditorBreadcrumbs(t('genericItems.editor.editTitle')),
  },
  {
    pattern: /^\/admin\/vouchers\/new$/,
    build: () => contentEditorBreadcrumbs(t('vouchers.editor.create')),
  },
  {
    pattern: /^\/admin\/vouchers\/[^/]+$/,
    build: () => contentEditorBreadcrumbs(t('vouchers.editor.edit')),
  },
  {
    pattern: /^\/admin\/faq\/new$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/content', label: t('content.page.title') },
      { label: t('faq.editor.createTitle') },
    ],
  },
  {
    pattern: /^\/admin\/faq\/[^/]+$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/content', label: t('content.page.title') },
      { label: t('faq.editor.editTitle') },
    ],
  },
  {
    pattern: /^\/admin\/cockpit-cards\/new$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/content', label: t('content.page.title') },
      { label: t('cockpit-cards.editor.createTitle') },
    ],
  },
  {
    pattern: /^\/admin\/cockpit-cards\/[^/]+$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/content', label: t('content.page.title') },
      { label: t('cockpit-cards.editor.editTitle') },
    ],
  },
  {
    pattern: /^\/admin\/projects\/new$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/content', label: t('content.page.title') },
      { label: t('projects.editor.createTitle') },
    ],
  },
  {
    pattern: /^\/admin\/projects\/[^/]+$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/content', label: t('content.page.title') },
      { label: t('projects.editor.editTitle') },
    ],
  },
  {
    pattern: /^\/admin\/surveys\/new$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/content', label: t('content.page.title') },
      { label: t('surveys.pages.createTitle') },
    ],
  },
  {
    pattern: /^\/admin\/surveys\/[^/]+$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/content', label: t('content.page.title') },
      { label: t('surveys.pages.editTitle') },
    ],
  },
  {
    pattern: /^\/admin\/app-translations$/,
    build: () => mobileAppBreadcrumbs(t('appTranslations.ui.standardsTitle')),
  },
  {
    pattern: /^\/app-texts$/,
    build: () => mobileAppBreadcrumbs(t('appTranslations.ui.sourceTitle')),
  },
  {
    pattern: /^\/app-configuration$/,
    build: () => mobileAppBreadcrumbs(t('interfaces.appConfiguration.title')),
  },
  {
    pattern: /^\/app-configuration\/modules$/,
    build: () => mobileAppBreadcrumbs(modulesLabel()),
  },
  // Pages under App › Module, each titled by `interfaces.appConfiguration.<id>.title`.
  ...(['weather', 'places'] as const).map((moduleId) => ({
    pattern: new RegExp(`^/app-configuration/modules/${moduleId}$`),
    build: () => [
      ...mobileAppBreadcrumbs(modulesLabel()).slice(0, -1),
      { href: '/app-configuration/modules', label: modulesLabel() },
      { label: t(`interfaces.appConfiguration.${moduleId}.title`) },
    ],
  })),
  {
    pattern: /^\/admin\/languages$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.languages') }],
  },
  {
    pattern: /^\/plugins\/app-translations$/,
    build: () => [
      overviewBreadcrumb(),
      { label: t('shell.sidebar.app') },
      { label: t('appTranslations.ui.title') },
    ],
  },
  {
    pattern: /^\/interfaces$/,
    build: () => [overviewBreadcrumb(), { label: t('interfaces.page.title') }],
  },
  {
    pattern: /^\/plugins\/waste-management$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.breadcrumbs.wasteCalendar') }],
  },
  {
    pattern: /^\/admin\/users\/invitation-template$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/users', label: t('shell.sidebar.userManagement') },
      { label: t('admin.instances.invitation.tenantPageTitle') },
    ],
  },
  {
    pattern: /^\/admin\/users\/authentication-policy$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/users', label: t('shell.sidebar.userManagement') },
      { label: t('shell.sidebar.loginMfa') },
    ],
  },
  {
    pattern: /^\/admin\/users\/[^/]+$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/users', label: t('shell.sidebar.userManagement') },
      { label: t('admin.users.edit.title') },
    ],
  },
  {
    pattern: /^\/admin\/users$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.userManagement') }],
  },
  {
    pattern: /^\/admin\/organizations$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.organizationManagement') }],
  },
  {
    pattern: /^\/admin\/roles\/[^/]+$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/roles', label: t('shell.sidebar.roleManagement') },
      { label: t('admin.roles.editDialog.title') },
    ],
  },
  {
    pattern: /^\/admin\/roles$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.roleManagement') }],
  },
  {
    pattern: /^\/admin\/groups$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.groupManagement') }],
  },
  {
    pattern: /^\/admin\/legal-texts$/,
    build: () => [overviewBreadcrumb(), { label: t('admin.legalTexts.page.title') }],
  },
  {
    pattern: /^\/admin\/iam$/,
    build: () => [overviewBreadcrumb(), { label: t('admin.iam.page.title') }],
  },
  {
    pattern: /^\/admin\/iam\/governance\/[^/]+$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/iam', label: t('admin.iam.page.title') },
      { label: t('admin.iam.governance.detail.title') },
    ],
  },
  {
    pattern: /^\/admin\/iam\/dsr\/[^/]+$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/iam', label: t('admin.iam.page.title') },
      { label: t('admin.iam.dsr.detail.title') },
    ],
  },
  {
    pattern: /^\/admin\/api\/phase1-test$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.adminApiTest') }],
  },
  {
    pattern: /^\/admin\/media\/[^/]+\/usage$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/media', label: t('media.page.title') },
      { label: t('media.usage.pageTitle') },
    ],
  },
  {
    pattern: /^\/admin\/media\/new$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/media', label: t('media.page.title') },
      { label: t('media.editor.createTitle') },
    ],
  },
  {
    pattern: /^\/admin\/media\/[^/]+$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/admin/media', label: t('media.page.title') },
      { label: t('media.editor.detailTitle') },
    ],
  },
  {
    pattern: /^\/admin\/media$/,
    build: () => [overviewBreadcrumb(), { label: t('media.page.title') }],
  },
  {
    pattern: /^\/media$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.media') }],
  },
  {
    pattern: /^\/categories$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.categories') }],
  },
  {
    pattern: /^\/app$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.app') }],
  },
  {
    pattern: /^\/modules$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.modules') }],
  },
  {
    pattern: /^\/monitoring$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.monitoring') }],
  },
  {
    pattern: /^\/monitoring\/jobs\/[^/]+$/,
    build: () => [
      overviewBreadcrumb(),
      { href: '/monitoring/jobs', label: t('monitoring.jobs.page.title') },
      { label: t('monitoring.jobs.detail.title') },
    ],
  },
  {
    pattern: /^\/monitoring\/jobs$/,
    build: () => [overviewBreadcrumb(), { label: t('monitoring.jobs.page.title') }],
  },
  {
    pattern: /^\/help$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.help') }],
  },
  {
    pattern: /^\/support$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.support') }],
  },
  {
    pattern: /^\/license$/,
    build: () => [overviewBreadcrumb(), { label: t('shell.sidebar.license') }],
  },
];
