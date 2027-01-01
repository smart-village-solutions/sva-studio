import { isIamContentStatus, type IamContentListQuery } from '@sva/core';
import { normalizeListSearch, type HostContentListViewData } from '@sva/plugin-sdk';
import { Button, type MainserverPrincipalControlModel } from '@sva/studio-ui-react';
import { isSvaMainserverTransferableContentType } from '@sva/sva-mainserver';
import { Link, useSearch } from '@tanstack/react-router';
import { useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { useContentAccess } from '../hooks/use-content-access';
import { useContents } from '../hooks/use-contents';
import { useMainserverMutationCapabilities } from '../hooks/use-mainserver-mutation-capabilities';
import { useOrganizationContext } from '../hooks/use-organization-context';
import { t } from '../i18n';
import { readMainserverListFilters } from '../lib/mainserver-content-bindings';
import { studioPlugins } from '../lib/plugins';
import { useAuth } from '../providers/auth-provider';
import { ContentListPage } from '../routes/content/-content-list-page';
import {
  resolveContentSortField,
  resolveRouteSortState,
  useRestoreContentListRowFocus,
} from '../routes/content/-content-list-route-state';
import {
  contentErrorMessage,
  ContentListRefreshControls,
  ContentProjectionStatus,
} from '../routes/content/-content-sync-support';
import {
  MainserverPrincipalAlert,
  useMainserverPrincipalControl,
} from './mainserver-principal-control';

export type PluginListView = ComponentType<{
  principalControl?: MainserverPrincipalControlModel;
  contentList?: HostContentListViewData;
  children?: ReactNode;
}>;

/** Plugins that show their own list view in the host content list, by content type. */
const pluginListViewByContentType = new Map(
  studioPlugins.flatMap((plugin) =>
    (plugin.adminResources ?? []).flatMap(({ contentUi }) => {
      const hostContentList = contentUi?.hostContentList;
      const bindingKey = hostContentList?.usePluginListView
        ? contentUi?.bindings?.list?.bindingKey
        : undefined;
      const component = plugin.viewBindings?.find(
        (binding) => binding.bindingKey === bindingKey
      )?.component;
      if (!contentUi || !component) return [];
      return [
        [
          contentUi.contentType,
          {
            View: component as PluginListView,
            usesHostProjection: hostContentList?.dataSource === 'host-projection',
          },
        ] as const,
      ];
    })
  )
);

export const ProjectedPluginList = ({
  contentType,
  View,
  principalControl,
}: {
  contentType: string;
  View: PluginListView;
  principalControl?: MainserverPrincipalControlModel;
}) => {
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const query = useMemo<IamContentListQuery>(() => {
    const sort = resolveRouteSortState(search);
    const status = (search.filters as { status?: unknown } | undefined)?.status ?? search.status;
    return {
      ...normalizeListSearch(search),
      ...(typeof search.pageSize === 'number' && search.pageSize > 0 && search.pageSize <= 100
        ? { pageSize: search.pageSize }
        : {}),
      ...readMainserverListFilters(contentType, (param) => search[param]),
      type: contentType,
      q:
        typeof search.q === 'string'
          ? search.q
          : typeof search.search === 'string'
            ? search.search
            : undefined,
      ...(typeof search.categoryId === 'string' ? { categoryId: search.categoryId } : {}),
      ...(isIamContentStatus(status) ? { status } : {}),
      sortBy: resolveContentSortField(sort?.field, contentType),
      sortDirection: sort?.direction ?? 'desc',
    };
  }, [contentType, search]);
  const list = useContents(query);
  useRestoreContentListRowFocus(list.contents);
  return (
    <View
      principalControl={principalControl}
      contentList={{
        items: list.contents,
        pagination: list.pagination,
        isLoading: list.isLoading,
        isTotalFinal: list.metadata?.isTotalFinal ?? true,
        error: list.error ? contentErrorMessage(list.error) : undefined,
        retry: () => void list.refetch(),
      }}
    >
      <ContentProjectionStatus metadata={list.metadata} />
      <ContentListRefreshControls contentsApi={list} />
    </View>
  );
};

function useContentListScope() {
  const { user } = useAuth();
  const { context, isUpdating } = useOrganizationContext();
  return {
    hasOrganizationContext: context !== null,
    listScope: JSON.stringify([
      user?.id,
      user?.instanceId,
      context?.activeOrganizationId,
      isUpdating,
    ]),
  };
}

function canDisplayProjectedList(
  usesProjection: boolean | undefined,
  resolution: ReturnType<typeof useMainserverPrincipalControl>,
  hasOrganizationContext: boolean
) {
  return (
    usesProjection &&
    (resolution.kind === 'ready' ||
      (hasOrganizationContext && resolution.reason === 'context_unavailable'))
  );
}

export const ContentListRoutePage = () => {
  const { type: contentType, view } = useSearch({ strict: false }) as {
    type?: string;
    view?: string;
  };
  const pluginList = pluginListViewByContentType.get(contentType ?? '');
  const PluginList = pluginList?.View;
  const mutationCapabilities = useMainserverMutationCapabilities();
  const resolution = useMainserverPrincipalControl();

  const { permissionActions } = useContentAccess();
  const [transferListScope, setTransferListScope] = useState<string>();
  const { listScope, hasOrganizationContext } = useContentListScope();
  const pluginListScope = JSON.stringify([listScope, contentType]);
  const principalControl = resolution.kind === 'ready' ? resolution.control : undefined;
  const canOpenTransferList =
    Boolean(PluginList) &&
    resolution.kind === 'ready' &&
    Boolean(contentType && isSvaMainserverTransferableContentType(contentType)) &&
    permissionActions.includes('content.transferOwnership') &&
    mutationCapabilities.enabledActions.includes('content.transferOwnership');
  const showTransferList = canOpenTransferList && transferListScope === pluginListScope;
  const ListView = showTransferList || view === 'map' ? undefined : PluginList;
  const canShowProjectedList = canDisplayProjectedList(
    pluginList?.usesHostProjection,
    resolution,
    hasOrganizationContext
  );

  if (PluginList && !canShowProjectedList && resolution.kind === 'unavailable') {
    return <MainserverPrincipalAlert reason={resolution.reason} />;
  }
  return (
    <div className="space-y-5">
      {resolution.kind === 'unavailable' && (
        <MainserverPrincipalAlert reason={resolution.reason} hideLoading />
      )}
      {ListView && (
        <Button asChild variant="secondary">
          <Link
            to="/admin/content"
            search={(current: Record<string, unknown>) => ({
              ...current,
              type: contentType,
              view: 'map',
            })}
          >
            {t('content.map.map')}
          </Link>
        </Button>
      )}
      {canOpenTransferList && view !== 'map' ? (
        <Button
          variant="secondary"
          onClick={() => setTransferListScope(showTransferList ? undefined : pluginListScope)}
        >
          {t(showTransferList ? 'content.actions.back' : 'content.batch.title')}
        </Button>
      ) : null}
      {ListView && contentType && canShowProjectedList ? (
        <ProjectedPluginList
          key={pluginListScope}
          contentType={contentType}
          View={ListView}
          principalControl={principalControl}
        />
      ) : ListView && principalControl ? (
        <ListView principalControl={principalControl} />
      ) : (
        <ContentListPage
          key={listScope}
          enabledMainserverMutationActions={
            principalControl ? mutationCapabilities.enabledActions : []
          }
          principalControl={principalControl}
        />
      )}
    </div>
  );
};
