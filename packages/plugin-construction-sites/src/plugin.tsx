import {
  createStandardContentPluginContribution,
  createStandardContentPluginDefinition,
} from '@sva/plugin-sdk';
import { constructionSitesMainserverGenericItemOwnership } from './generic-item-ownership.js';
import { pluginConstructionSitesTranslations } from './plugin.translations.js';

const base = createStandardContentPluginContribution({
  pluginId: 'construction-sites',
  displayName: 'Baustellen',
  contentType: constructionSitesMainserverGenericItemOwnership.contentType,
  mainserverGenericType: constructionSitesMainserverGenericItemOwnership.mainserverGenericType,
  titleKey: 'construction-sites.navigation.title',
  listBindingKey: 'constructionSitesList',
  detailBindingKey: 'constructionSitesDetail',
  editorBindingKey: 'constructionSitesEditor',
  hostContentList: {
    usePluginListView: true,
    dataSource: 'host-projection',
    searchParams: [{ param: 'category' }, { param: 'dateStart' }, { param: 'dateEnd' }],
  },
});
export const pluginConstructionSites = createStandardContentPluginDefinition({
  pluginId: 'construction-sites',
  displayName: 'Baustellen',
  translations: pluginConstructionSitesTranslations,
  contribution: base,
});
export const pluginConstructionSitesActionDefinitions = base.actions;
export const pluginConstructionSitesPermissionDefinitions = base.permissions;
