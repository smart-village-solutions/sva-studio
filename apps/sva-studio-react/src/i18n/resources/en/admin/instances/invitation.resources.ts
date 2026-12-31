export const invitationInstancesAdminENResources = {
  title: 'Account invitation',
  open: 'Customize account invitation',
  dialogTitle: 'Customize account invitation',
  description:
    'Keycloak continues to create the secure password link and send the email. Only the instance-specific copy is edited here.',
  serverDescription:
    'This template applies to every instance without custom copy. Keycloak still creates the secure password link and sends the email.',
  keycloakDraftHint:
    'Invitations use the Keycloak default. The fields and preview show a Studio draft. Saving makes this draft your custom template.',
  source: 'Template in use: {{source}}',
  sources: {
    instance: 'Instance template',
    server: 'Server template',
    sva_default: 'SVA default',
    keycloak: 'Keycloak default',
  },
  tokens:
    'Allowed placeholders: {{tenantName}}, {{passwordSetupLink}}, {{tenantHomepageLink}}, {{linkExpiresIn}}. The password link must occur exactly once in the message.',
  subject: 'Subject',
  body: 'Message',
  passwordLinkLabel: 'Password link label',
  homepageLinkLabel: 'Homepage link label',
  preview: 'Preview with sample data',
  previewExpiry: '30 minutes',
  save: 'Save template',
  resetInstance: 'Use server template',
  resetInstanceConfirm:
    'Remove the instance template and use the server template or the Keycloak default from now on?',
  resetServer: 'Use Keycloak default',
  resetServerConfirm: 'Remove the server template and use the Keycloak default from now on?',
  saved: 'Saved in Studio. The Keycloak comparison shows the synchronization status.',
  saveConflict:
    'The template changed in the meantime. The current version was loaded; review it and save again.',
  saveFailed: 'The template could not be saved.',
  invalid: 'The template is invalid.',
  pageTitle: 'Templates',
  pageDescription: 'Manage text templates for this Studio installation.',
  destinationTitle: 'Destination after password setup',
  destinationDescription:
    'The default applies to newly created accounts. Existing accounts retain their saved invitation purpose.',
  destinationLabel: 'Default destination for new invitations',
  destinationStudio: 'Studio',
  destinationSsf: 'KasselDIALOG',
  destinationSave: 'Save default destination',
  destinationSaved: 'The default destination was saved.',
  destinationSaveFailed: 'The default destination could not be saved.',
  tenantPageTitle: 'Email templates',
  tenantPageDescription:
    'Manage account invitation and email verification texts for your instance.',
  loading: 'Loading template.',
  loadFailed: 'The template could not be loaded.',
  sampleTenantName: 'Example tenant',
  sampleHomepageUrl: 'https://example.invalid/',
} as const;
