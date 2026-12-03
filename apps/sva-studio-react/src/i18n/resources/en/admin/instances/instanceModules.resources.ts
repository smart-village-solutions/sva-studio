export const instanceModulesInstancesAdminENResources = {
  noLifecycle: 'No technical check required',
  notVerified: 'Not verified',
  readinessLabel: 'Readiness',

  title: 'Instance modules',
  subtitle: 'Assign and revoke modules per instance and rebuild the matching IAM baseline.',
  empty: 'Select an instance to manage module assignments.',
  pluginCatalog: {
    title: 'Plugin catalog',
    active: 'Active',
    inDevelopment: 'In development',
    versionLink: 'Show changelog for {{name}} {{version}}',
    changelogTitle: '{{name}} {{version}}',
    changelogDescription: 'Changes in this plugin version',
    unpublished: 'This plugin version has not been published yet.',
  },
  instanceSelect: {
    label: 'Select instance',
    hint: 'Module management always operates on one concrete instance.',
    placeholder: 'Select an instance',
  },
  assigned: {
    title: 'Assigned modules',
    subtitle:
      'These modules are assigned to the selected instance. Modules no longer available are shown separately.',
    empty: 'No modules are currently assigned to this instance.',
  },
  available: {
    title: 'Available modules',
    subtitle: 'These modules can be assigned to the selected instance.',
    empty: 'All known modules are already assigned to this instance.',
  },
  detail: {
    title: 'Module IAM baseline',
    subtitle: 'Shows all globally known modules with an active or inactive tenant status.',
    table: {
      module: 'Module',
      status: 'Status',
      policy: 'Policy',
      origin: 'Origin',
      override: 'Manual override',
      description: 'Description',
    },
    status: {
      active: 'Active',
      inactive: 'Inactive',
      unavailable: 'Unavailable (historical assignment)',
    },
    policy: {
      optional: 'Optional',
      automatic: 'Automatic',
      required: 'Required',
    },
    origin: {
      manual: 'Manual change',
      policyReconcile: 'Policy reconcile',
      migration: 'Existing-data migration',
    },
    override: {
      enabled: 'Enabled',
      disabled: 'Disabled',
      none: 'None',
    },
    notMaterialized: 'Not materialized yet',
    descriptionFallback: 'No module description available.',
  },
  guidance: {
    title: 'Release semantics',
    subtitle:
      'Modules enable business areas. Roles and direct permissions control which actions are allowed inside those areas.',
    moduleTitle: 'Modules enable areas',
    moduleBody:
      'Assigning a module enables a business area for the instance. Visibility and routing follow module assignment plus the matching read permission.',
    roleTitle: 'Roles grant permissions',
    roleBody:
      'Roles bundle permissions such as read, create, or update. The listed module permissions come directly from the canonical module contract.',
  },
  module: {
    permissions: 'Permissions: {{value}}',
    roles: 'Protected system roles: {{value}}',
  },
  actions: {
    assign: 'Assign module',
    revoke: 'Revoke module',
    seedIamBaseline: 'Rebuild IAM baseline',
    bootstrapAdminStructure: 'Initialize tenant admin structure',
  },
  confirmRevoke: {
    title: 'Really revoke module?',
    description:
      'Module {{moduleId}} will be revoked from instance {{instanceId}}. Related permissions and IAM baseline data will be removed.',
    confirm: 'Revoke module',
    cancel: 'Cancel',
  },
  confirmBootstrap: {
    title: 'Really initialize the tenant admin structure?',
    description:
      'For instance {{instanceId}}, `system_admin` and the IAM baseline for the currently assigned modules will be synchronized. No additional legacy default roles are created.',
    confirm: 'Initialize tenant admin structure',
    cancel: 'Cancel',
  },
} as const;
