import type { AdminResourceDefinition, ContentTypeDefinition } from '@sva/plugin-sdk';

import {
  getMainserverContentBinding,
  mainserverContentBindings,
} from './mainserver-content-bindings.js';

type PluginRegistryContract = Readonly<{
  contentTypes: readonly Pick<
    ContentTypeDefinition,
    'contentType' | 'mainserverGenericType' | 'studioContentType'
  >[];
  adminResources: readonly Pick<AdminResourceDefinition, 'capabilities' | 'contentUi'>[];
}>;

const assertContentTypesMatch = (contentTypes: PluginRegistryContract['contentTypes']): void => {
  for (const definition of contentTypes) {
    const binding = getMainserverContentBinding(definition.contentType);
    if (
      definition.mainserverGenericType !== undefined &&
      binding?.upstreamModel !== 'GenericItem'
    ) {
      throw new Error(`mainserver_content_binding_missing:${definition.contentType}`);
    }
    const requiredReadAction = definition.studioContentType?.requiredReadAction;
    if (binding && !requiredReadAction) {
      throw new Error(`mainserver_content_read_action_missing:${definition.contentType}`);
    }
    if (binding && requiredReadAction !== binding.readAction) {
      throw new Error(
        `mainserver_content_binding_read_action_mismatch:${definition.contentType}:${binding.readAction}:${requiredReadAction}`
      );
    }
  }
};

const assertContentListBindingsMatch = (
  {adminResources,contentTypes}: PluginRegistryContract
): void => {
  for (const { capabilities, contentUi } of adminResources) {
    if (!contentUi) continue;
    const binding = getMainserverContentBinding(contentUi.contentType);
    const list = contentUi.hostContentList;
    if (list?.dataSource === 'host-projection' && !binding && !contentTypes.some(
      type => type.contentType === contentUi.contentType && type.studioContentType?.requiredReadAction && type.mainserverGenericType === undefined
    )) {
      throw new Error(`mainserver_content_binding_missing:${contentUi.contentType}`);
    }
    if (!binding) continue;
    if (
      (capabilities?.list?.dedicatedRoute || list?.usePluginListView) &&
      (list?.dataSource !== 'host-projection' || !list.usePluginListView)
    ) {
      throw new Error(`mainserver_content_list_requires_host_projection:${contentUi.contentType}`);
    }

    const declaredFormats = new Map(
      (contentUi.hostContentList?.searchParams ?? []).map((entry) => [
        entry.param,
        entry.format ?? 'text',
      ])
    );
    for (const filter of binding.payloadFilters ?? []) {
      if (declaredFormats.get(filter.param) !== filter.format) {
        throw new Error(
          `mainserver_content_binding_payload_filter_mismatch:${contentUi.contentType}:${filter.param}`
        );
      }
    }
  }
};

/**
 * Fails fast when the host bindings contradict the plugin SDK registry: a read action that
 * differs from the plugin's `requiredReadAction`, a GenericItem content type the host does not
 * bind, or a payload filter the plugin does not declare as a host content list search param in
 * the same format. A binding whose plugin is not installed has nothing to contradict.
 */
export const assertMainserverContentBindingsMatchRegistry = (
  registry: PluginRegistryContract
): void => {
  assertContentTypesMatch(registry.contentTypes);
  assertContentListBindingsMatch(registry);
};

export const mainserverContentAuthorizationBindings = mainserverContentBindings.map((binding) => ({
  contentType: binding.contentType,
  readAction: binding.readAction,
  ...('organizationOptional' in binding ? { organizationOptional: true } : {}),
}));
