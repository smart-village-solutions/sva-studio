import {
  createStandardContentPluginContribution,
  createStandardContentPluginDefinition,
  definePluginModuleIamContract,
  definePluginPermissions,
  definePluginActions,
  type PluginDescriptor,
} from '@sva/plugin-sdk';
import { translations } from './translations.js';

const pluginId = 'measurement-stations';
export const contentType = 'measurement-stations.station';
const displayName = 'Messstellen';
const contribution = createStandardContentPluginContribution({
  pluginId,
  displayName,
  contentType,
  titleKey: 'measurement-stations.title',
  listBindingKey: 'measurementStationsList',
  detailBindingKey: 'measurementStationsDetail',
  editorBindingKey: 'measurementStationsEditor',
  hostContentList: { usePluginListView: true, dataSource: 'host-projection' },
});
const access = (action: string) =>
  ({
    kind: 'tenant',
    moduleId: pluginId,
    ...(['read', 'assign', 'publish'].includes(action)
      ? { resourceContext: 'collection' as const }
      : {}),
    actions: {
      mode: 'allOf',
      values: ['assign', 'publish'].includes(action)
        ? [
            ...(action === 'publish' ? ['measurement-stations.publish'] : []),
            'measurement-stations.assign',
            'measurement-stations.read',
            'measurement-stations.update',
          ]
        : [pluginId + '.' + action],
    },
  }) as const;
const extra = ['configure', 'assign', 'publish', 'map'].map((action) => ({
  id: pluginId + '.' + action,
  titleKey: pluginId + '.permissions.' + action,
  accessRequirement: access(action),
}));
const permissions = definePluginPermissions(pluginId, [
  ...contribution.permissions,
  ...extra.map(({ id, titleKey }) => ({ id, titleKey })),
]);
const permissionIds = permissions.map((permission) => permission.id);
export const pluginMeasurementStations: PluginDescriptor = {
  ...createStandardContentPluginDefinition({ pluginId, displayName, contribution, translations }),
  permissions,
  actions: definePluginActions(pluginId, [
    ...contribution.actions,
    {
      id: 'measurement-stations.read',
      titleKey: 'measurement-stations.permissions.read',
      accessRequirement: access('read'),
    },
    ...extra,
  ]),
  moduleIam: definePluginModuleIamContract(pluginId, {
    moduleId: pluginId,
    permissionIds,
    systemRoles: [{ roleName: 'system_admin', permissionIds }],
  }),
  serverHandlers: [
    {
      id: 'measurement-stations.change',
      path: '/api/v1/plugins/measurement-stations/change',
      method: 'POST',
      actionId: 'measurement-stations.publish',
      accessRequirement: access('publish'),
    },
    {
      id: 'measurement-stations.mapState',
      path: '/api/v1/plugins/measurement-stations/map',
      method: 'GET',
      actionId: 'measurement-stations.map',
      accessRequirement: access('map'),
    },
    {
      id: 'measurement-stations.configuration',
      path: '/api/v1/plugins/measurement-stations/settings',
      method: 'GET',
      actionId: 'measurement-stations.configure',
      accessRequirement: access('configure'),
    },
    {
      id: 'measurement-stations.saveSettings',
      path: '/api/v1/plugins/measurement-stations/settings',
      method: 'POST',
      actionId: 'measurement-stations.configure',
      accessRequirement: access('configure'),
    },
    {
      id: 'measurement-stations.devices',
      path: '/api/v1/plugins/measurement-stations/devices',
      method: 'GET',
      actionId: 'measurement-stations.assign',
      accessRequirement: access('assign'),
    },
    {
      id: 'measurement-stations.bind',
      path: '/api/v1/plugins/measurement-stations/assignment',
      method: 'POST',
      actionId: 'measurement-stations.assign',
      accessRequirement: access('assign'),
    },
    {
      id: 'measurement-stations.snapshot',
      path: '/api/v1/plugins/measurement-stations/assignment',
      method: 'GET',
      actionId: 'measurement-stations.read',
      accessRequirement: access('read'),
    },
  ],
  settings: { routeId: 'measurement-stations.settings' },
  routes: [
    {
      id: 'measurement-stations.settings',
      path: '/plugins/measurement-stations/settings',
      actionId: 'measurement-stations.configure',
      accessRequirement: access('configure'),
      documentation: { kind: 'page', id: 'measurement-stations.settings', pageType: 'detail' },
    },
    {
      id: 'measurement-stations.map',
      path: '/plugins/measurement-stations/map',
      actionId: 'measurement-stations.map',
      accessRequirement: access('map'),
      documentation: { kind: 'page', id: 'measurement-stations.map', pageType: 'detail' },
    },
  ],
  navigation: [
    ...contribution.navigation,
    {
      id: 'measurement-stations.map',
      to: '/plugins/measurement-stations/map',
      section: 'applications',
      titleKey: 'measurement-stations.map',
      requiredAction: 'measurement-stations.map',
      accessRequirement: access('map'),
    },
  ],
};
