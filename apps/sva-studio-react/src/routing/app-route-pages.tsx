import { useSearch } from '@tanstack/react-router';
import type React from 'react';
import type { MainserverPrincipalControlModel } from '@sva/studio-ui-react';
import { studioPlugins } from '../lib/plugins';
import { useMainserverMutationCapabilities } from '../hooks/use-mainserver-mutation-capabilities';
import { useOrganizationContext } from '../hooks/use-organization-context';
import { useAuth } from '../providers/auth-provider';
import { ContentListPage } from '../routes/content/-content-list-page';
import {
  MainserverPrincipalAlert,
  useMainserverPrincipalControl,
} from './mainserver-principal-control';

type PluginListView = React.ComponentType<{ principalControl?: MainserverPrincipalControlModel }>;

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

  if (PluginList)
    return resolution.kind === 'ready' ? (
      <PluginList principalControl={resolution.control} />
    ) : (
      <MainserverPrincipalAlert reason={resolution.reason} />
    );
  return (
    <div className="space-y-5">
      {resolution.kind === 'unavailable' ? (
        <MainserverPrincipalAlert reason={resolution.reason} hideLoading />
      ) : null}
      <ContentListPage
        key={JSON.stringify([
          user?.id,
          user?.instanceId,
          context?.activeOrganizationId,
          isUpdating,
        ])}
        enabledMainserverMutationActions={
          resolution.kind === 'ready' ? mutationCapabilities.enabledActions : []
        }
        principalControl={resolution.kind === 'ready' ? resolution.control : undefined}
      />
    </div>
  );
};
