import {
  createStandardContentPluginContribution,
  createStandardContentPluginDefinition,
} from '@sva/plugin-sdk';
import { translations } from './translations.js';

const contribution = createStandardContentPluginContribution({
  pluginId: 'static-pages',
  displayName: 'Statische Seiten',
  contentType: 'static-pages.page',
  titleKey: 'static-pages.navigation.title',
  listBindingKey: 'staticPagesList',
  detailBindingKey: 'staticPagesDetail',
  editorBindingKey: 'staticPagesCreate',
});

const createActions = ['static-pages.read', 'static-pages.create'] as const;

export const pluginStaticPages = createStandardContentPluginDefinition({
  pluginId: 'static-pages',
  displayName: 'Statische Seiten',
  contribution: {
    ...contribution,
    // Keep the variant table for direct links and navigation from the editor.
    adminResources: contribution.adminResources.map((resource) => ({
      ...resource,
      capabilities: { list: { dedicatedRoute: true } },
      permissions: { ...resource.permissions, create: createActions },
      accessRequirements: {
        ...resource.accessRequirements,
        create: {
          kind: 'tenant',
          moduleId: 'static-pages',
          actions: { mode: 'allOf', values: createActions },
        },
      },
    })),
  },
  translations,
});
