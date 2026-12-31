export const contentENSync = {
  limitReached: 'List incomplete · Sync limit reached',
  invalidRows: 'Invalid records skipped: {{count}}.',
  firstPagesSaved: 'The latest content is available. Older content is still syncing.',
  noAvailableResults: 'The available part of the list currently has no matches.',
  refresh: 'Refresh',
  refreshing: 'Refreshing ...',
  running: 'Mainserver content is currently synchronizing in the background.',
  partial:
    'This list is incomplete. Sorting, filters, and counts apply only to content already available locally.',
  runningWithSnapshot:
    'Mainserver content is currently synchronizing in the background. The last successful snapshot from {{value}} is still shown.',
  stale:
    'The displayed Mainserver content comes from the last successful sync at {{value}}. A background refresh was started.',
  staleWithError:
    'The displayed content comes from the last successful sync at {{value}}. {{reason}}',
  sourceUnreachable:
    'Mainserver could not be reached during the sync. Select Refresh to try again.',
  sourceResponseFailed:
    'Mainserver did not return a usable response during the sync. Select Refresh to try again.',
  superseded: 'A newer sync replaced this run. Refresh the list to see the current state.',
  refreshFailed: 'The Mainserver sync could not finish. Select Refresh to try again.',
  credentialsRequired: 'The sync requires valid Mainserver credentials.',
  configurationRequired:
    'The Mainserver sync requires a valid integration configuration. Contact your administrator.',
  runReference: 'Sync reference for support {{reference}}',
  requestReference: 'Request reference for support {{reference}}',
};
