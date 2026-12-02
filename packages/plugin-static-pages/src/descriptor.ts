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

export const pluginStaticPages = createStandardContentPluginDefinition({
  pluginId: 'static-pages',
  displayName: 'Statische Seiten',
  contribution: {
    ...contribution,
    // Keep the variant table for direct links and navigation from the editor.
    adminResources: contribution.adminResources.map((resource) => ({
      ...resource,
      capabilities: { list: { dedicatedRoute: true } },
    })),
  },
  translations,
});
