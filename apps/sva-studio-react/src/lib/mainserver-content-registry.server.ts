import type { ContentTypeDefinition } from '@sva/plugin-sdk';

import {
  getMainserverContentBinding,
  mainserverContentBindings,
} from './mainserver-content-bindings.js';

type PluginContentTypeContract = Pick<
  ContentTypeDefinition,
  'contentType' | 'mainserverGenericType' | 'studioContentType'
>;

/**
 * Fails fast when the host bindings contradict the plugin SDK registry: a read action that
 * differs from the plugin's `requiredReadAction`, or a GenericItem content type the host does
 * not bind. A binding whose plugin is not installed has nothing to contradict and stays valid.
 */
export const assertMainserverContentBindingsMatchRegistry = (
  contentTypes: readonly PluginContentTypeContract[]
): void => {
  for (const definition of contentTypes) {
    const binding = getMainserverContentBinding(definition.contentType);
    if (
      definition.mainserverGenericType !== undefined &&
      binding?.upstreamModel !== 'GenericItem'
    ) {
      throw new Error(`mainserver_content_binding_missing:${definition.contentType}`);
    }
    const requiredReadAction = definition.studioContentType?.requiredReadAction;
    if (binding && requiredReadAction !== undefined && requiredReadAction !== binding.readAction) {
      throw new Error(
        `mainserver_content_binding_read_action_mismatch:${definition.contentType}:${binding.readAction}:${requiredReadAction}`
      );
    }
  }
};

export const mainserverContentAuthorizationBindings = mainserverContentBindings.map((binding) => ({
  contentType: binding.contentType,
  readAction: binding.readAction,
  ...('organizationOptional' in binding ? { organizationOptional: true } : {}),
}));
