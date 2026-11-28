import rawPluginCatalog from '../../plugin-catalog.json';
import { installedPluginCatalogConfig } from 'virtual:studio-installed-plugin-catalog';
import { resolveNamedWorkspacePluginCatalog } from './plugin-catalog-config.js';

export const pluginCatalogConfig = [
  ...resolveNamedWorkspacePluginCatalog(rawPluginCatalog, 'studio'),
  ...installedPluginCatalogConfig,
];
