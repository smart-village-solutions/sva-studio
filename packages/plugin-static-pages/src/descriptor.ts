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
    // These pages are listed by the StaticContent endpoint outside the unified IAM projection.
    adminResources: contribution.adminResources.map((resource) => ({
      ...resource,
      capabilities: { list: { dedicatedRoute: true } },
    })),
    contentTypes: contribution.contentTypes.map((definition) => ({
      ...definition,
      studioContentType: undefined,
    })),
  },
  translations,
});
