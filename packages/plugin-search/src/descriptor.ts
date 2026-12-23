import {
  definePluginActions,
  definePluginPermissions,
  definePluginModuleIamContract,
  type PluginDescriptor,
} from '@sva/plugin-sdk';
import { parseSearchQuery } from './search-contract.js';
import { searchTranslations } from './plugin.translations.js';
export const searchAccessRequirement = {
  kind: 'tenant',
  moduleId: 'search',
  actions: { mode: 'allOf', values: ['search.read'] },
} as const;
const searchReferencesRead = {
  kind: 'tenant',
  moduleId: 'search',
  actions: { mode: 'allOf', values: ['search.references.read'] },
} as const;
const searchReferencesManage = {
  kind: 'tenant',
  moduleId: 'search',
  actions: { mode: 'allOf', values: ['search.references.read', 'search.references.manage'] },
} as const;
const referencePermissionIds = ['search.references.read', 'search.references.manage'] as const;

export const pluginSearch: PluginDescriptor = {
  id: 'search',
  displayName: 'Suche',
  routes: [
    {
      id: 'search.results',
      path: '/plugins/search',
      actionId: 'search.read',
      accessRequirement: searchAccessRequirement,
      documentation: { kind: 'page', id: 'search.results', pageType: 'overview' },
      validateSearch: parseSearchQuery,
    },
  ],
  navigation: [],
  permissions: definePluginPermissions('search', [
    { id: 'search.read', titleKey: 'search.readTitle', descriptionKey: 'search.readDescription' },
    ...referencePermissionIds.map((id) => ({
      id,
      titleKey: `${id}.title`,
      descriptionKey: `${id}.description`,
    })),
  ]),
  actions: definePluginActions('search', [
    { id: 'search.read', titleKey: 'search.readTitle', accessRequirement: searchAccessRequirement },
    {
      id: 'search.references.read',
      titleKey: 'search.references.read.title',
      accessRequirement: searchReferencesRead,
    },
    {
      id: 'search.references.manage',
      titleKey: 'search.references.manage.title',
      accessRequirement: searchReferencesManage,
    },
  ]),
  moduleIam: definePluginModuleIamContract('search', {
    moduleId: 'search',
    permissionIds: ['search.read', ...referencePermissionIds],
    systemRoles: [
      { roleName: 'system_admin', permissionIds: ['search.read', ...referencePermissionIds] },
    ],
  }),
  jobTypes: [
    {
      jobTypeId: 'search.references.index',
      displayName: 'Suchverweise',
      queue: 'search-references',
      descriptionKey: 'search.references.indexJob',
      startPolicy: 'dedicated',
    },
  ],
  serverHandlers: [
    {
      id: 'search.references.list',
      path: '/api/v1/plugins/search/references',
      method: 'GET',
      actionId: 'search.references.read',
      accessRequirement: searchReferencesRead,
    },
    {
      id: 'search.references.save',
      path: '/api/v1/plugins/search/references',
      method: 'POST',
      actionId: 'search.references.manage',
      accessRequirement: searchReferencesManage,
    },
    {
      id: 'search.availability',
      path: '/api/v1/plugins/search/availability',
      method: 'GET',
      actionId: 'search.read',
      accessRequirement: searchAccessRequirement,
    },
    {
      id: 'search.query',
      path: '/api/v1/plugins/search/query',
      method: 'GET',
      actionId: 'search.read',
      accessRequirement: searchAccessRequirement,
    },
  ],
  contentHistory: { mode: 'none', reasonCode: 'infrastructure_only' },
  translations: searchTranslations,
};
