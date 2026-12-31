export const mailSyncInstancesAdminENResources = {
  serverSaved: 'General template saved. Inheriting instances have been compared and synchronized.',
  remedy: 'Open invitation template and Keycloak comparison',
  title: 'Keycloak template synchronization',
  blocked:
    'Studio automatically synchronizes the invitation template with Keycloak on the next send.',
  sendFailed:
    'The invitation was not sent because the template could not be synchronized with Keycloak.',
  compare: 'Compare Studio and Keycloak',
  studio: 'Saved Studio version',
  keycloak: 'Current Keycloak version',
  unavailable: 'Keycloak is currently unavailable.',
  unsupported:
    'The Keycloak version cannot be imported without losing formatting. Review its HTML and explicitly transfer the desired Studio version.',
  adopt: 'Adopt Keycloak version',
  transfer: 'Transfer Studio version',
  adoptConfirm: 'Replace the saved Studio version with the displayed Keycloak version?',
  restoreDefault: 'Restore Keycloak default',
  restoreDefaultConfirm:
    'Remove the German invitation overrides from the realm and use the active Keycloak theme defaults?',
  transferConfirm: 'Replace the displayed Keycloak messages with the Studio version?',
  open: 'Open / refresh Keycloak comparison',
  loadFailed: 'Could not load the comparison. Please try again.',
  conflict:
    'The version has changed or could not be confirmed. Reopen the comparison. Your draft is retained.',
  savedPending: 'Saved in Studio, but not synchronized. Please check the Keycloak comparison.',
  status: {
    unreviewed: 'Not yet reconciled',
    pending: 'Not synchronized',
    synced: 'Synchronized and confirmed by readback',
    failed: 'Synchronization not confirmed',
    drift: 'External changes detected',
  },
} as const;
