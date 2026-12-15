import { Button, type MainserverPrincipalControlModel } from '@sva/studio-ui-react';
import { useSearch } from '@tanstack/react-router';
import { useState, type ComponentType } from 'react';
import { useContentAccess } from '../hooks/use-content-access';
import { useMainserverMutationCapabilities } from '../hooks/use-mainserver-mutation-capabilities';
import { useOrganizationContext } from '../hooks/use-organization-context';
import { t } from '../i18n';
import { studioPlugins } from '../lib/plugins';
import { useAuth } from '../providers/auth-provider';
import { ContentListPage } from '../routes/content/-content-list-page';
import {
  MainserverPrincipalAlert,
  useMainserverPrincipalControl,
} from './mainserver-principal-control';

type PluginListView = ComponentType<{ principalControl?: MainserverPrincipalControlModel }>;

/** Plugins that show their own list view in the host content list, by content type. */
const pluginListViewByContentType: ReadonlyMap<string, PluginListView> = new Map(
  studioPlugins.flatMap((plugin) =>
    (plugin.adminResources ?? []).flatMap(({ contentUi }) => {
      const bindingKey = contentUi?.hostContentList?.usePluginListView
        ? contentUi.bindings?.list?.bindingKey
        : undefined;
      const component = plugin.viewBindings?.find(
        (binding) => binding.bindingKey === bindingKey
      )?.component;
      return contentUi && component ? [[contentUi.contentType, component as PluginListView]] : [];
    })
  )
);

export const ContentListRoutePage = () => {
  const search = useSearch({ strict: false }) as { type?: string };
  const PluginList = search.type ? pluginListViewByContentType.get(search.type) : undefined;
  const mutationCapabilities = useMainserverMutationCapabilities();
  const resolution = useMainserverPrincipalControl();
  const { user } = useAuth();
  const { context, isUpdating } = useOrganizationContext();

  const { permissionActions } = useContentAccess();
  const [transferListScope, setTransferListScope] = useState<string>();
  const listScope = JSON.stringify([
    user?.id,
    user?.instanceId,
    context?.activeOrganizationId,
    isUpdating,
  ]);
  const pluginListScope = JSON.stringify([listScope, search.type]);
  const canOpenTransferList =
    Boolean(PluginList) &&
    resolution.kind === 'ready' &&
    (search.type === 'construction-sites.construction-site' || search.type === 'jobs.job') &&
    permissionActions.includes('content.transferOwnership') &&
    mutationCapabilities.enabledActions.includes('content.transferOwnership');
  const showTransferList = canOpenTransferList && transferListScope === pluginListScope;

  if (PluginList && resolution.kind === 'unavailable') {
    return <MainserverPrincipalAlert reason={resolution.reason} />;
  }
  return (
    <div className="space-y-5">
      {resolution.kind === 'unavailable' ? (
        <MainserverPrincipalAlert reason={resolution.reason} hideLoading />
      ) : null}
      {canOpenTransferList ? (
        <Button
          variant="secondary"
          onClick={() => setTransferListScope(showTransferList ? undefined : pluginListScope)}
        >
          {t(showTransferList ? 'content.actions.back' : 'content.batch.title')}
        </Button>
      ) : null}
      {PluginList && !showTransferList && resolution.kind === 'ready' ? (
        <PluginList principalControl={resolution.control} />
      ) : (
        <ContentListPage
          key={listScope}
          enabledMainserverMutationActions={
            resolution.kind === 'ready' ? mutationCapabilities.enabledActions : []
          }
          principalControl={resolution.kind === 'ready' ? resolution.control : undefined}
        />
      )}
    </div>
  );
};
