import {
  IconAppWindow,
  IconAdjustmentsHorizontal,
  IconApps,
  IconFileText as IconArticle,
  IconTags as IconCategory,
  IconDeviceMobile,
  IconFileText,
  IconGauge,
  IconLanguage,
  IconLayoutDashboard,
  IconPhoto,
  IconPlugConnected,
  IconPlus,
  IconSettings,
} from '@tabler/icons-react';
import {
  appConfigurationReadAccess,
  appModuleAccess,
  appModuleIds,
} from '../lib/app-configuration-access';
import { t } from '../i18n';
import {
  resolveContentRoutePrefix,
  updateContentTypeSearch,
} from '../lib/sidebar-content-navigation';
import {
  getStudioPluginAction,
  getStudioPluginNavigationModuleId,
  studioContentTypes,
  studioPluginNavigation,
} from '../lib/plugins';
import { filterCreatableStudioContentTypes, resolveStudioContentTypeLabel } from '../lib/studio-content-types';
import {
  hasRequiredContentAccess,
  isModuleAssignedToUser,
  type SidebarAccess,
} from './sidebar-access';
import type { SidebarItem, SidebarLeafItem } from './sidebar-model';

const pluginIconBySection = {
  dataManagement: IconArticle,
  applications: IconAppWindow,
  system: IconPlugConnected,
} as const;

const resolvePluginNavigationItems = (access: SidebarAccess) => {
  const { user, brandingProfile, contentAccessApi, decideAccess, canAccessCockpitLink } = access;
  const pluginNavigationItems = studioPluginNavigation
    .filter(
      (item): item is typeof item & { section: Exclude<typeof item.section, 'header'> } =>
        item.section !== 'header'
    )
    .filter((item) => item.id !== 'cockpit.navigation' || canAccessCockpitLink)
    .map((item) => {
      const action = item.actionId ? getStudioPluginAction(item.actionId) : undefined;
      return {
        item,
        resolvedTitleKey:
          item.id === 'ssf.tenant-navigation'
            ? brandingProfile.ssfTenantNavigationTitleKey
            : item.group
              ? item.titleKey
              : (action?.titleKey ?? item.titleKey),
        resolvedRequiredAction: action?.requiredAction ?? item.requiredAction,
        resolvedAccessRequirement: action?.accessRequirement ?? item.accessRequirement,
      };
    })
    .filter(({ resolvedAccessRequirement, resolvedRequiredAction }) =>
      resolvedAccessRequirement
        ? decideAccess(resolvedAccessRequirement).status === 'allowed'
        : hasRequiredContentAccess(
            resolvedRequiredAction,
            contentAccessApi.access
              ? {
                  ...contentAccessApi.access,
                  permissionActions: contentAccessApi.permissionActions,
                }
              : null,
            contentAccessApi.isLoading
          )
    )
    .map(({ item, resolvedTitleKey, resolvedAccessRequirement }) => ({
      kind: 'link' as const,
      id: `plugin-${item.id}`,
      to: item.to,
      href: item.href,
      label: t(resolvedTitleKey),
      icon:
        item.id === 'app-translations.navigation'
          ? IconLanguage
          : item.id === 'cockpit.navigation'
            ? IconGauge
            : pluginIconBySection[item.section],
      section: item.section,
      moduleId: getStudioPluginNavigationModuleId(item),
      accessScope: resolvedAccessRequirement?.kind,
      group: item.group,
    }))
    .filter(
      (item) => item.accessScope === 'platform' || isModuleAssignedToUser(item.moduleId, user)
    );
  return pluginNavigationItems.filter(
    (item) =>
      !item.group ||
      (user?.instanceId ? item.accessScope === 'tenant' : item.accessScope === 'platform')
  );
};

/** Group only already-authorised leaves; flat plugins retain their existing shape/order. */
const groupPluginApplications = (
  items: ReturnType<typeof resolvePluginNavigationItems>,
  ssfTitleKey: string
): SidebarItem[] => {
  const result: SidebarItem[] = [];
  for (const item of items) {
    if (!item.group) {
      result.push(item);
      continue;
    }
    const existing = result.find((candidate) => candidate.id === item.group?.id);
    if (existing?.kind === 'group') {
      result[result.indexOf(existing)] = { ...existing, children: [...existing.children, item] };
    } else {
      result.push({
        kind: 'group',
        id: item.group.id,
        label: t(item.moduleId === 'ssf' ? ssfTitleKey : item.group.titleKey),
        icon: item.icon,
        children: [item],
      });
    }
  }
  return result;
};

/** Settings pages under App in the order of #2180 (Allgemein → Design → Navigation → Module). */
const appSettingsPages = [
  { moduleId: 'app-general', pageId: 'general', icon: IconAdjustmentsHorizontal },
] as const;

const buildAppConfigurationItems = ({ user, decideAccess }: SidebarAccess): SidebarLeafItem[] => {
  if (!user?.instanceId || !isModuleAssignedToUser('app', user)) return [];
  const allowed = (requirement: Parameters<SidebarAccess['decideAccess']>[0]) =>
    decideAccess(requirement).status === 'allowed';
  return [
    ...(allowed(appConfigurationReadAccess)
      ? [
          {
            kind: 'link' as const,
            id: 'app-configuration',
            to: '/app-configuration',
            // „Module“ stays selected on its pages below /app-configuration (weather, decision 3).
            exact: true,
            label: t('interfaces.appConfiguration.title'),
            icon: IconSettings,
          },
        ]
      : []),
    // Settings pages directly under App, each with its own plugin right (#2180 Menüfolge).
    ...appSettingsPages
      .filter(({ moduleId }) => allowed(appModuleAccess(moduleId).read))
      .map(({ pageId, icon }) => ({
        kind: 'link' as const,
        id: `app-${pageId}`,
        to: `/app-configuration/${pageId}`,
        label: t(`interfaces.appConfiguration.${pageId}.title`),
        icon,
      })),
    // Reachable with the read right of any app module (module contract, decision 4).
    ...(appModuleIds.some((moduleId) => allowed(appModuleAccess(moduleId).read))
      ? [
          {
            kind: 'link' as const,
            id: 'app-modules',
            to: '/app-configuration/modules',
            label: t('interfaces.appConfiguration.modules.navigation'),
            icon: IconApps,
          },
        ]
      : []),
  ];
};

export const buildSidebarPrimaryItems = (access: SidebarAccess) => {
  const {
    user,
    brandingProfile,
    contentAccessApi,
    canAccessWorkspace,
    canAccessContent,
    canAccessMedia,
    canAccessCategories,
    canAccessAppTexts,
    canAccessAdminInstances,
  } = access;
  const pluginNavigationItems = resolvePluginNavigationItems(access);
  const pluginDataManagementItems = pluginNavigationItems.filter(
    (item) => item.section === 'dataManagement'
  );
  const pluginApplicationItems = pluginNavigationItems.filter(
    (item) => item.section === 'applications'
  );
  const pluginSystemItems = pluginNavigationItems.filter((item) => item.section === 'system');
  const readableContentTypes = studioContentTypes.filter((definition) => {
    const moduleId = definition.requiredReadAction.startsWith('content.')
      ? null
      : definition.requiredReadAction.split('.')[0];
    return (
      contentAccessApi.permissionActions.includes(definition.requiredReadAction) &&
      isModuleAssignedToUser(moduleId, user)
    );
  });
  const creatableContentTypes = filterCreatableStudioContentTypes(
    studioContentTypes,
    contentAccessApi.permissionActions
  ).filter(({ requiredCreateAction }) =>
    isModuleAssignedToUser(
      requiredCreateAction.startsWith('content.') ? null : requiredCreateAction.split('.')[0],
      user
    )
  );
  const contentChildren: SidebarLeafItem[] = [
    ...(canAccessContent || readableContentTypes.length > 0
      ? [
          {
            kind: 'link' as const,
            id: 'content-all',
            to: '/admin/content',
            label: t('shell.sidebar.contentAll'),
            icon: IconArticle,
            exact: true,
            contentType: null,
            search: (current: Readonly<Record<string, unknown>>) =>
              updateContentTypeSearch(current, null),
          },
        ]
      : []),
    ...readableContentTypes.map((definition) => ({
      kind: 'link' as const,
      id: `content-type-${definition.contentType}`,
      to: '/admin/content',
      label: resolveStudioContentTypeLabel(definition),
      icon: IconArticle,
      exact: true,
      contentType: definition.contentType,
      activePathPrefixes: [
        resolveContentRoutePrefix(definition.createPath),
        resolveContentRoutePrefix(definition.detailPath),
      ],
      search: (current: Readonly<Record<string, unknown>>) =>
        updateContentTypeSearch(current, definition.contentType),
    })),
  ];

  const dataManagementItems: SidebarItem[] = [
    ...((brandingProfile.showContentNavigation || creatableContentTypes.length > 0) &&
    canAccessWorkspace &&
    creatableContentTypes.length > 0
      ? [
          {
            kind: 'link' as const,
            id: 'create-content',
            to: '/admin/content/new',
            label: t('shell.sidebar.createContent'),
            icon: IconPlus,
            exact: true,
            appearance: 'primary' as const,
          },
        ]
      : []),
    ...((brandingProfile.showContentNavigation || readableContentTypes.length > 0) &&
    canAccessWorkspace &&
    contentChildren.length > 0
      ? [
          {
            kind: 'group' as const,
            id: 'content',
            label: t('shell.sidebar.content'),
            icon: IconArticle,
            children: contentChildren,
            activeChildStrategy: 'contentType' as const,
            knownContentTypes: studioContentTypes.map((definition) => definition.contentType),
          },
        ]
      : []),
    ...(canAccessCategories
      ? [
          {
            kind: 'link' as const,
            id: 'categories',
            to: '/categories',
            label: t('shell.sidebar.categories'),
            icon: IconCategory,
          },
        ]
      : []),
    ...(canAccessMedia
      ? [
          {
            kind: 'link' as const,
            id: 'media',
            to: '/admin/media',
            label: t('shell.sidebar.media'),
            icon: IconPhoto,
          },
        ]
      : []),
    ...pluginDataManagementItems,
  ];

  const appChildren: SidebarLeafItem[] = [
    ...(canAccessAppTexts && !canAccessAdminInstances
      ? [
          {
            kind: 'link' as const,
            id: 'app-texts',
            to: '/app-texts',
            label: t('shell.sidebar.appTexts'),
            icon: IconFileText,
          },
        ]
      : []),
    ...buildAppConfigurationItems(access),
    ...pluginApplicationItems.filter(
      (item) => item.moduleId === 'app-translations' && isModuleAssignedToUser('app', user)
    ),
  ];
  const applicationItems: SidebarItem[] = [
    ...(appChildren.length > 0
      ? [
          {
            kind: 'group' as const,
            id: 'app',
            label: t('shell.sidebar.app'),
            icon: IconDeviceMobile,
            children: appChildren,
          },
        ]
      : []),
    ...groupPluginApplications(
      pluginApplicationItems.filter((item) => item.moduleId !== 'app-translations'),
      brandingProfile.ssfTenantNavigationTitleKey
    ),
  ];

  const overviewItem: SidebarLeafItem = {
    kind: 'link',
    id: 'overview',
    to: '/',
    label: t('shell.sidebar.overview'),
    icon: IconLayoutDashboard,
    exact: true,
  };

  return { overviewItem, dataManagementItems, applicationItems, pluginSystemItems };
};
