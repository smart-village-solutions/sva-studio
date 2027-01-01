import type { PluginViewBinding } from '@sva/plugin-sdk';
import {
  StudioLoadingState,
  useStudioTableQuery,
  type MainserverPrincipalContextOption,
  type MainserverPrincipalControlModel,
} from '@sva/studio-ui-react';
import { useParams } from '@tanstack/react-router';
import React from 'react';
import { getContent } from '../lib/iam-api';
import { Alert, AlertDescription } from '../components/ui/alert';
import { useMainserverMutationCapabilities } from '../hooks/use-mainserver-mutation-capabilities';
import { useOrganizationContext } from '../hooks/use-organization-context';
import { t } from '../i18n';
import { getMainserverContentBinding } from '../lib/mainserver-content-bindings';
import { studioBuildTimeRegistry } from '../lib/plugins';
import { useAuth } from '../providers/auth-provider';
import { useEffectiveAccess } from '../providers/effective-access-provider';
import { ContentEditorLeaveBoundary } from './content-editor-leave-boundary';
import {
  MainserverPrincipalBoundary,
  useMainserverPrincipalControl,
} from './mainserver-principal-control';
import { MainserverResourcePrincipalBoundary } from './mainserver-resource-principal-boundary';

type PluginViewComponent = React.ComponentType<Record<string, unknown>>;

const CategoriesRoutePage = ({ Page }: Readonly<{ Page: PluginViewComponent }>) => {
  const mutationCapabilities = useMainserverMutationCapabilities();
  const organizationContext = useOrganizationContext();
  const dataTypeOptions = [...studioBuildTimeRegistry.mainserverGenericTypeRegistry.entries()].map(
    ([value, contentType]) => {
      const definition = studioBuildTimeRegistry.contentTypes.find(
        (candidate) => candidate.contentType === contentType
      );
      return {
        value,
        label: definition?.titleKey
          ? t(definition.titleKey)
          : (definition?.displayName ?? contentType),
      };
    }
  );
  if (organizationContext.isLoading || organizationContext.isUpdating)
    return <StudioLoadingState>{t('content.principal.contextLoading')}</StudioLoadingState>;
  if (organizationContext.context === null || organizationContext.error !== null)
    return (
      <Alert className="border-destructive/40 bg-destructive/5 text-destructive">
        <AlertDescription>{t('content.principal.contextUnavailable')}</AlertDescription>
      </Alert>
    );
  return (
    <Page
      key={organizationContext.context.activeOrganizationId ?? 'personal'}
      dataTypeOptions={dataTypeOptions}
      enabledMutationActions={mutationCapabilities.enabledActions}
      mutationActionsError={mutationCapabilities.error !== null}
      mutationActionsLoading={mutationCapabilities.isLoading}
      onReloadMutationActions={mutationCapabilities.reload}
    />
  );
};

const TourDetailRoute = ({ Page }: { Page: PluginViewComponent }) => {
  const { enabledActions, isLoading } = useMainserverMutationCapabilities();
  const { isCurrent } = useEffectiveAccess();
  const principal = useMainserverPrincipalControl();
  const { id } = useParams({ strict: false });
  const control = principal.kind === 'ready' ? principal.control : undefined;
  const selectable = control?.kind === 'selectable' && typeof id === 'string';
  const projected = useStudioTableQuery(
    ['tours', 'principal', id],
    async (signal) =>
      (await getContent(String(id), { contentType: 'tours.tour', signal })).data.credentialSource ??
      null,
    selectable && isCurrent
  );
  const initial =
    control?.kind === 'selectable'
      ? control.options.find((option) => option.value === projected.data)?.value
      : undefined;
  const authorizationPending =
    (selectable && projected.state === 'loading') ||
    !isCurrent ||
    isLoading ||
    (principal.kind === 'unavailable' && principal.reason === 'context_loading');
  return (
    <ContentEditorLeaveBoundary protectContextChanges>
      <Page
        canUpdate={enabledActions.includes('tours.update')}
        canDelete={enabledActions.includes('tours.delete')}
        authorizationPending={authorizationPending}
        principalControl={control && initial ? { ...control, value: initial } : control}
      />
    </ContentEditorLeaveBoundary>
  );
};

const PluginContentView = ({
  Page,
  pluginId,
  binding,
  contentType,
  viewKind,
}: Readonly<{
  Page: PluginViewComponent;
  pluginId: string;
  binding: PluginViewBinding;
  contentType: string;
  viewKind: 'detail' | 'editor';
}>) => {
  const { user } = useAuth();
  const mutationCapabilities = useMainserverMutationCapabilities();
  const organizationContext = useOrganizationContext();
  const makePage = (principalControl?: MainserverPrincipalControlModel) => (
    <Page
      principalControl={principalControl}
      instanceId={user?.instanceId}
      canUpdate={mutationCapabilities.enabledActions.includes(`${pluginId}.update`)}
    />
  );

  if (viewKind === 'detail') {
    return (
      <ContentEditorLeaveBoundary>
        <MainserverResourcePrincipalBoundary contentType={contentType}>
          {(principalControl) => makePage(principalControl)}
        </MainserverResourcePrincipalBoundary>
      </ContentEditorLeaveBoundary>
    );
  }

  return (
    <ContentEditorLeaveBoundary>
      <MainserverPrincipalBoundary>
        {(principalControl) => {
          if (!binding.allowPrincipalContextSwitch) return makePage(principalControl);
          const activeOrganizationId = organizationContext.context?.activeOrganizationId;
          const memberOrganizations = user?.roles?.includes('system_admin')
            ? (organizationContext.context?.organizations.filter(
                (organization) => organization.isActive
              ) ?? [])
            : [];
          const contextOptions: MainserverPrincipalContextOption[] = [
            ...(activeOrganizationId &&
            principalControl.kind === 'fixed' &&
            principalControl.value === 'organization'
              ? [
                  {
                    value: 'personal' as const,
                    label: t('shell.header.organizationContextPersonal'),
                  },
                ]
              : []),
            ...memberOrganizations
              .filter((organization) => organization.organizationId !== activeOrganizationId)
              .map((organization) => ({
                value: `organization:${organization.organizationId}` as const,
                label: organization.displayName,
              })),
          ];
          return makePage({
            ...principalControl,
            contextOptions,
            onContextChange: (selection) => {
              if (selection === 'personal') {
                void organizationContext.switchOrganization(null);
                return;
              }
              const organization = memberOrganizations.find(
                (candidate) => `organization:${candidate.organizationId}` === selection
              );
              if (organization)
                void organizationContext.switchOrganization(organization.organizationId);
            },
          });
        }}
      </MainserverPrincipalBoundary>
    </ContentEditorLeaveBoundary>
  );
};

export const createHostOwnedPluginView = (
  pluginId: string,
  binding: PluginViewBinding,
  Page: React.ComponentType<never>
): React.ComponentType => {
  const Component = Page as unknown as PluginViewComponent;
  if (binding.bindingKey === 'categories') {
    return () => <CategoriesRoutePage Page={Component} />;
  }
  const resource = studioBuildTimeRegistry.adminResources.find((candidate) =>
    Object.values(candidate.contentUi?.bindings ?? {}).some(
      (view) => view?.bindingKey === binding.bindingKey
    )
  );
  const matchedView = Object.entries(resource?.contentUi?.bindings ?? {}).find(
    ([, view]) => view?.bindingKey === binding.bindingKey
  );
  const viewKind = matchedView?.[0] as 'list' | 'detail' | 'editor' | undefined;
  // Lists skip the editor-oriented host context. The per-binding wrapper keeps each list route a
  // distinct component, so switching between lists that share a page still remounts it.
  if (pluginId === 'tours' && viewKind === 'detail')
    return () => <TourDetailRoute Page={Component} />;
  if (!resource?.contentUi?.contentType || !viewKind || viewKind === 'list')
    return () => <Component />;
  // Local projections and StaticContent enforce permissions in their own APIs without a DataProvider.
  const { contentType, hostContentList } = resource.contentUi;
  const localProjection =
    hostContentList?.dataSource === 'host-projection' &&
    !getMainserverContentBinding(contentType) &&
    studioBuildTimeRegistry.contentTypes.some(
      (type) =>
        type.contentType === contentType &&
        type.studioContentType?.requiredReadAction &&
        type.mainserverGenericType === undefined
    );
  if (pluginId === 'static-pages' || localProjection)
    return () => (
      <ContentEditorLeaveBoundary protectContextChanges>
        <Component />
      </ContentEditorLeaveBoundary>
    );
  return () => (
    <PluginContentView
      Page={Component}
      pluginId={pluginId}
      binding={binding}
      contentType={contentType}
      viewKind={viewKind}
    />
  );
};
