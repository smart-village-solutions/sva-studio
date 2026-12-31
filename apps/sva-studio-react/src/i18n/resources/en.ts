import { uiPatternsENResources } from './en/ui-patterns.resources.js';
import { accountENResources } from './en/account.resources.js';
import { adminENResources } from './en/admin.resources.js';
import { contentENBatch } from './en/content.batch.resources.js';
import { contentENResources } from './en/content.resources.js';
import { homeENResources } from './en/home.resources.js';
import { hostENResources } from './en/host.resources.js';
import { interfacesENResources } from './en/interfaces.resources.js';
import { mediaENResources } from './en/media.resources.js';
import { monitoringENResources } from './en/monitoring.resources.js';
import { permissionDenialENResources } from './en/permissionDenial.resources.js';
import { placeholderENResources } from './en/placeholder.resources.js';
import { pluginsENResources } from './en/plugins.resources.js';
import { sharedENResources } from './en/shared.resources.js';
import { shellENResources } from './en/shell.resources.js';
import { studioTableENResources } from './en/studioTable.resources.js';

export const enResources = {
  account: accountENResources,
  admin: adminENResources,
  content: { ...contentENResources, batch: contentENBatch },
  home: homeENResources,
  host: hostENResources,
  interfaces: interfacesENResources,
  media: mediaENResources,
  monitoring: monitoringENResources,
  permissionDenial: permissionDenialENResources,
  placeholder: placeholderENResources,
  plugins: pluginsENResources,
  shared: sharedENResources,
  shell: shellENResources,
  uiPatterns: uiPatternsENResources,
  studioTable: studioTableENResources,
} as const;
