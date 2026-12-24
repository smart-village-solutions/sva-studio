import type { UiPatternsSearch } from '@sva/routing/route-search';
import { useRouterState } from '@tanstack/react-router';
import {
  IconAdjustmentsHorizontal,
  IconBell,
  IconComponents,
  IconForms,
  IconLayoutGrid,
  IconSitemap,
  IconTable,
  IconTool,
} from '@tabler/icons-react';
import React from 'react';
import { t } from '../i18n';
import type { SidebarAccess } from './sidebar-access';
import type { SidebarSection } from './sidebar-model';
import { buildSidebarPrimaryItems } from './sidebar-primary-items';
import { buildSidebarSystemItems } from './sidebar-system-items';
import { groups, patterns, patternsPath } from './ui-patterns/catalog';

const patternGroupIcons = {
  foundations: IconLayoutGrid,
  actions: IconAdjustmentsHorizontal,
  forms: IconForms,
  tables: IconTable,
  feedback: IconBell,
  editors: IconTool,
  workflows: IconSitemap,
} as const;

export const useSidebarPatternsSection = (enabled: boolean): SidebarSection | null => {
  const inCatalog = useRouterState({ select: (state) => state.location.pathname === patternsPath });
  if (!enabled) return null;

  return {
    id: 'ui-patterns',
    items: [
      {
        kind: 'link',
        id: 'ui-patterns-overview',
        to: patternsPath,
        exact: true,
        label: t('uiPatterns.title'),
        icon: IconComponents,
        matchesSearch: (search) => search.example === undefined,
      },
      ...(inCatalog
        ? groups.map((group) => ({
            kind: 'group' as const,
            id: `ui-patterns-${group}`,
            label: t(`uiPatterns.groups.${group}`),
            icon: patternGroupIcons[group],
            children: patterns
              .filter((pattern) => pattern.group === group)
              .map(({ id }) => ({
                kind: 'link' as const,
                id: `ui-patterns-example-${id}`,
                to: patternsPath,
                label: t(`uiPatterns.examples.${id}.title`),
                icon: patternGroupIcons[group],
                search: () => ({ example: id } satisfies UiPatternsSearch),
                matchesSearch: (search: Readonly<Record<string, unknown>>) => search.example === id,
              })),
          }))
        : []),
    ],
  };
};

export const useSidebarSections = (access: SidebarAccess): readonly SidebarSection[] =>
  React.useMemo<readonly SidebarSection[]>(() => {
    const { overviewItem, dataManagementItems, applicationItems, pluginSystemItems } =
      buildSidebarPrimaryItems(access);
    const systemItems = buildSidebarSystemItems(access, pluginSystemItems);
    return [
      {
        id: 'overview',
        items: [overviewItem],
      },
      ...(dataManagementItems.length > 0
        ? [
            {
              id: 'data-management',
              label: t('shell.sidebar.sections.dataManagement'),
              items: dataManagementItems,
            },
          ]
        : []),
      ...(applicationItems.length > 0
        ? [
            {
              id: 'applications',
              label: t('shell.sidebar.sections.applications'),
              items: applicationItems,
            },
          ]
        : []),
      ...(systemItems.length > 0
        ? [
            {
              id: 'system',
              label: t('shell.sidebar.sections.system'),
              items: systemItems,
            },
          ]
        : []),
    ];
  }, [
    access.canAccessAdminOrganizations,
    access.canAccessAdminInstances,
    access.canAccessAdminLegalTexts,
    access.canAccessAdminPrivacy,
    access.canAccessAdminRoles,
    access.canAccessAdminUsers,
    access.canAccessTenantInvitationTemplate,
    access.canAccessAppTexts,
    access.canAccessCockpitLink,
    access.canAccessInterfaces,
    access.canAccessMedia,
    access.canAccessModules,
    access.canAccessSystemTools,
    access.canAccessWorkspace,
    access.canAccessContent,
    access.brandingProfile.showContentNavigation,
    access.brandingProfile.ssfTenantNavigationTitleKey,
    access.contentAccessApi.access,
    access.contentAccessApi.isLoading,
    access.contentAccessApi.permissionActions,
    access.decideAccess,
    access.user,
  ]);
