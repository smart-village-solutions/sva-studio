import { ContentEditorLeaveBoundary } from './content-editor-leave-boundary';
import type { AppRouteBindings as BaseAppRouteBindings } from '@sva/routing';
import { appTextsReadAccess, appTranslationsReadAccess } from '@sva/routing/guards';
import type { PluginDefinition, PluginViewBinding } from '@sva/plugin-sdk';
import { lazyRouteComponent, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import React from 'react';
import { useAuth } from '../providers/auth-provider';
import { useLocale } from '../providers/locale-provider';
import { useEffectiveAccess } from '../providers/effective-access-provider';
import { useOrganizationContext } from '../hooks/use-organization-context';
import { Button, StudioLoadingState } from '@sva/studio-ui-react';
import { t } from '../i18n';
import {
  ContentEditorPage,
  normalizeContentEditorTab,
} from '../routes/content/-content-editor-page';
import { ContentTypePickerPage } from '../routes/content/-content-type-picker-page';
import { studioPlugins } from '../lib/plugins';
import { coreAppRouteBindings } from './app-route-bindings.core';
import { readStringParam } from './mainserver-resource-principal';
import { createHostOwnedPluginView } from './app-plugin-view-adapter';
import { ContentListRoutePage, ProjectedPluginList, type PluginListView } from './app-route-pages';

export {
  resolveMainserverPrincipalControl,
  type MainserverPrincipalResolution,
} from './mainserver-principal-control';

const ContentDetailRoutePage = () => {
  const params = useParams({ strict: false });
  const search = useSearch({ strict: false });
  const navigate = useNavigate();

  return (
    <ContentEditorPage
      mode="edit"
      contentId={readStringParam(params.id)}
      activeTab={normalizeContentEditorTab(search.tab)}
      onTabChange={(tab) =>
        void navigate({
          search: { tab } as never,
          replace: true,
        })
      }
    />
  );
};

const AppConfigurationRoutePage = lazyRouteComponent(
  () => import('../routes/app-configuration/-editor'),
  'AppConfigurationEditor'
);

const AppModulesRoutePage = lazyRouteComponent(
  () => import('../routes/app-configuration/-modules-page'),
  'AppModulesPage'
);

const AppModuleWeatherRoutePage = lazyRouteComponent(
  () => import('../routes/app-configuration/-weather-page'),
  'AppModuleWeatherPage'
);
const AppModulePlacesRoutePage = lazyRouteComponent(
  () => import('../routes/app-configuration/-places-page'),
  'AppModulePlacesPage'
);
const AppModuleEventsRoutePage = lazyRouteComponent(
  () => import('../routes/app-configuration/-events-page'),
  'AppModuleEventsPage'
);
const AppModuleVouchersRoutePage = lazyRouteComponent(
  () => import('../routes/app-configuration/-vouchers-page'),
  'AppModuleVouchersPage'
);
const AppGeneralRoutePage = lazyRouteComponent(
  () => import('../routes/app-configuration/-general-page'),
  'AppGeneralPage'
);
const AppModuleNewsRoutePage = lazyRouteComponent(
  () => import('../routes/app-configuration/-news-page'),
  'AppModuleNewsPage'
);

type AppTextsView = React.ComponentType<{ sourceOnly: boolean; canReadSource: boolean }>;

const AppTextsRoutePage = ({ Page }: { Page: AppTextsView }) => {
  const { user } = useAuth();
  const access = useEffectiveAccess();
  if (!access.isCurrent && !access.keepPageDuringRevalidation)
    return <StudioLoadingState>{t('content.principal.contextLoading')}</StudioLoadingState>;

  const canReadSource = access.decide(appTextsReadAccess).status === 'allowed';
  const canReadTranslations = access.decide(appTranslationsReadAccess).status === 'allowed';
  if (!user?.assignedModules?.includes('app') || (!canReadSource && !canReadTranslations))
    return <p role="alert">{t('home.authError.insufficientRole')}</p>;

  const scope = access.snapshot.scope;
  const organizationId = scope.kind === 'tenant' ? scope.organizationId : null;
  return (
    <Page
      key={JSON.stringify([
        user.id,
        user.instanceId,
        organizationId,
        canReadSource,
        canReadTranslations,
      ])}
      sourceOnly={!canReadTranslations}
      canReadSource={canReadSource}
    />
  );
};

const hostAppRouteBindings = {
  ...coreAppRouteBindings,
  appConfiguration: AppConfigurationRoutePage,
  appModules: AppModulesRoutePage,
  appModuleWeather: AppModuleWeatherRoutePage,
  appModulePlaces: AppModulePlacesRoutePage,
  appModuleEvents: AppModuleEventsRoutePage,
  appModuleVouchers: AppModuleVouchersRoutePage,
  appModuleNews: AppModuleNewsRoutePage,
  appGeneral: AppGeneralRoutePage,
  content: ContentListRoutePage,
  contentCreate: ContentTypePickerPage,
  contentDetail: ContentDetailRoutePage,
} satisfies BaseAppRouteBindings;

export const SearchPluginRoutePage = ({
  Page,
}: {
  readonly Page: React.ComponentType<{ contextKey?: string; locale?: 'de' | 'en' }>;
}) => {
  const { user } = useAuth();
  const { locale } = useLocale();
  const access = useEffectiveAccess();
  const organization = useOrganizationContext();
  if (organization.isLoading || organization.isUpdating)
    return <StudioLoadingState>{t('content.principal.contextLoading')}</StudioLoadingState>;
  if (organization.error || !organization.context)
    return (
      <div role="alert" className="space-y-3">
        <p>{t('content.principal.contextUnavailable')}</p>
        <Button
          variant="secondary"
          onClick={() => {
            void organization.refetch();
          }}
        >
          {t('shared.errorFallback.retry')}
        </Button>
      </div>
    );
  const contextKey = JSON.stringify([
    user?.id,
    user?.instanceId,
    organization.context.activeOrganizationId,
    access.snapshot,
  ]);
  return <Page key={contextKey} contextKey={contextKey} locale={locale} />;
};

export const studioRoutePlugins: readonly PluginDefinition[] = studioPlugins.map((plugin) => ({
  ...plugin,
  routes:
    plugin.id === 'search'
      ? plugin.routes.map((route) => ({
          ...route,
          component: () => (
            <SearchPluginRoutePage
              Page={
                route.component as React.ComponentType<{
                  contextKey?: string;
                  locale?: 'de' | 'en';
                }>
              }
            />
          ),
        }))
      : plugin.routes.map((route) => {
          if (!route.editorLeaveGuard) return route;
          const Page = route.component as React.ComponentType;
          return {
            ...route,
            component: () => (
              <ContentEditorLeaveBoundary protectContextChanges>
                <Page />
              </ContentEditorLeaveBoundary>
            ),
          };
        }),
  viewBindings: (() => {
    const contributed = [...(plugin.viewBindings ?? [])];
    for (const resource of plugin.adminResources ?? []) {
      const listBinding = resource.contentUi?.bindings?.list?.bindingKey;
      if (listBinding && !contributed.some((binding) => binding.bindingKey === listBinding)) {
        contributed.push({ bindingKey: listBinding, component: ContentListRoutePage });
      }
    }
    return contributed.map((binding: PluginViewBinding) => {
      const dedicatedList = plugin.adminResources?.find(
        (resource) =>
          resource.capabilities?.list?.dedicatedRoute &&
          resource.contentUi?.hostContentList?.dataSource === 'host-projection' &&
          resource.contentUi.bindings?.list?.bindingKey === binding.bindingKey
      )?.contentUi;
      if (dedicatedList) {
        return {
          ...binding,
          component: () => (
            <ProjectedPluginList
              contentType={dedicatedList.contentType}
              View={binding.component as PluginListView}
            />
          ),
        };
      }
      return {
        ...binding,
        component:
          plugin.id === 'app-translations' && binding.bindingKey === 'appTexts'
            ? () => <AppTextsRoutePage Page={binding.component as AppTextsView} />
            : (createHostOwnedPluginView(
                plugin.id,
                binding,
                binding.component as React.ComponentType<never>
              ) as unknown as PluginViewBinding['component']),
      };
    });
  })(),
}));

const contributedRouteComponents = Object.fromEntries(
  studioRoutePlugins.flatMap((plugin) =>
    (plugin.viewBindings ?? []).map(({ bindingKey, component }) => [bindingKey, component])
  )
);

export const appRouteBindings = Object.assign(
  {},
  hostAppRouteBindings,
  contributedRouteComponents
) as typeof hostAppRouteBindings & Readonly<Record<string, React.ComponentType>>;
