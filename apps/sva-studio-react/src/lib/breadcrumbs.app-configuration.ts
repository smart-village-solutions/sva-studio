import { t } from '../i18n';
import type { BreadcrumbItem } from './breadcrumbs';

/**
 * Breadcrumbs of the App area: App-Konfiguration, the settings pages directly under App (#2180
 * Menüfolge) and App › Module. Each page is titled by `interfaces.appConfiguration.<id>.title`.
 */
const modulesLabel = () => t('interfaces.appConfiguration.modules.navigation');

export const appConfigurationBreadcrumbRoutes = (
  mobileAppBreadcrumbs: (label: string) => readonly BreadcrumbItem[]
) => [
  {
    pattern: /^\/app-configuration$/,
    build: () => mobileAppBreadcrumbs(t('interfaces.appConfiguration.title')),
  },
  // Settings pages directly under App.
  ...(['general'] as const).map((pageId) => ({
    pattern: new RegExp(`^/app-configuration/${pageId}$`),
    build: () => mobileAppBreadcrumbs(t(`interfaces.appConfiguration.${pageId}.title`)),
  })),
  {
    pattern: /^\/app-configuration\/modules$/,
    build: () => mobileAppBreadcrumbs(modulesLabel()),
  },
  // Pages under App › Module.
  ...(['weather', 'places', 'events', 'vouchers', 'news'] as const).map((moduleId) => ({
    pattern: new RegExp(`^/app-configuration/modules/${moduleId}$`),
    build: () => [
      ...mobileAppBreadcrumbs(modulesLabel()).slice(0, -1),
      { href: '/app-configuration/modules', label: modulesLabel() },
      { label: t(`interfaces.appConfiguration.${moduleId}.title`) },
    ],
  })),
];
