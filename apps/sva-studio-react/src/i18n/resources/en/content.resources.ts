import { contentENErrors } from './content.errors.partial.resources.js';

export const contentENResources = {
  leaveGuard: {
    save: 'Save and continue',
    sessionRecovery:
      'Your session must be checked again. Your input remains in this open editor. If needed, sign in in a new tab, then check your account and organization. Nothing will be saved automatically.',
    sessionRecoveryFailed:
      'The editor cannot be resumed yet. Sign in with the same account and organization, then check again.',
    signInNewTab: 'Sign in in a new tab',
    resumeEditor: 'Check session and context',

    title: 'Discard unsaved changes?',
    description:
      'There is open input or an unconfirmed save. Leaving this view discards open input. Saves that have already started are not undone.',
    discard: 'Discard and leave',
    stay: 'Continue editing',
  },
  page: {
    title: 'Content',
    subtitle: 'Manage generic content with core metadata, JSON payloads, and auditable history.',
  },
  filters: {
    clearVoucherLocation: 'Show vouchers from all locations',
    typeLabel: 'Type',
    typeAll: 'All types',
    quickTypeLabel: 'Quick filter by type',
    quickAll: 'All',
    otherTypeLabel: 'More types',
    otherTypePlaceholder: 'Select type',
    languageCodeLabel: 'Language code',
    statusLabel: 'Status',
    statusAll: 'All statuses',
  },
  pagination: {
    ariaLabel: 'Content pages',
    previous: 'Previous',
    next: 'Next',
    pageLabel: 'Page {{page}} of {{total}}',
    resultsLabel: '{{start}}–{{end}} of {{total}} content items',
    partialPageLabel: 'Local page {{page}}',
    partialResultsLabel: 'Locally available content {{start}}–{{end}} of currently {{total}}',
    pageSizeLabel: 'Page size',
  },
  actions: {
    create: 'New content',
    createForType: 'Create {{type}}',
    createNews: 'New news entry',
    createEvent: 'New event',
    createPoi: 'New place',
    createSurvey: 'New survey',
    createFaq: 'New FAQ entry',
    createGenericItem: 'New generic item',
    createCockpitCard: 'New cockpit card',
    createProject: 'New project',
    createNow: 'Create content',
    edit: 'Edit',
    editTitle: 'Edit {{title}}',
    openReadOnly: 'Read only',
    openReadOnlyTitle: 'Open {{title}} read-only',
    blocked: 'Blocked',
    save: 'Save changes',
    cancel: 'Cancel',
    back: 'Back to overview',
    archive: 'Archive',
    delete: 'Delete',
    deleteConfirmTitle: 'Delete content permanently?',
    deleteConfirmDescription:
      'The content item “{{title}}” will be permanently deleted. This action cannot be undone.',
    selection: 'Selection',
    publishSelection: 'Publish selection',
    hideSelection: 'Hide selection',
    bulkStatusConfirm: '{{count}} selected vouchers will be set to “{{status}}”.',
    bulkStatusError:
      '{{failedCount}} vouchers could not be updated. The failed selection is retained.',
    bulkStatusSuccess: 'Visibility was updated for the selected vouchers.',
    deleteVoucherWarning:
      'Residual data and orphaned links, such as quota or redemption references, may remain.',
    deleteBulkConfirmTitle: 'Delete selected content permanently?',
    deleteBulkConfirmDescription:
      '{{count}} selected content items will be permanently deleted. This action cannot be undone.',
    deletePending: 'Deleting ...',
    dismissFeedback: 'Dismiss',
    reloadCurrentContext: 'Reload current context',
  },
  fields: {
    title: 'Title',
    contentType: 'Type',
    status: 'Status',
    publishedAt: 'Published at',
    payload: 'Payload (JSON)',
  },
  status: {
    draft: 'Draft',
    inReview: 'In review',
    approved: 'Approved',
    published: 'Published',
    archived: 'Archived',
  },
  statusDialog: {
    open: 'Change status of {{title}}',
    title: 'Change status',
    description: 'Choose the new status for “{{title}}”.',
    current: 'Current',
    error: 'The status could not be changed. Please try again.',
  },
  table: {
    caption: 'Table of managed content items',
    ariaLabel: 'Content',
    headerTitle: 'Title',
    headerType: 'Type',
    headerPublished: 'Published at',
    headerCreated: 'Created at',
    headerUpdated: 'Updated at',
    headerAuthor: 'Author',
    headerPayload: 'Payload',
    headerStatus: 'Status',
    headerAccess: 'Access',
    headerContext: 'Context',
    headerActions: 'Actions',
    notAvailable: 'Not available',
    notPublished: 'Not set',
  },
  editor: {
    createTitle: 'Create content',
    createSubtitle: 'Define the core fields and provide the generic JSON payload.',
    editTitle: 'Edit content',
    editSubtitle: 'Update metadata, status, and payload for the selected content item.',
  },
  tabs: {
    ariaLabel: 'Content areas',
    mobileLabel: 'Choose area',
    general: 'General',
    generalTitle: 'General details',
    generalDescription: 'Maintain title, status, publication date, and the generic payload.',
    historyDescription: 'Review the automatic change history for this content item.',
  },
  typePicker: {
    title: 'Choose content type',
    subtitle: 'Select the content type for which you want to create a new entry.',
    help: 'Only content types that can actually be created in the current context are shown.',
    openCreate: 'Open create page',
    fallbackDescription: 'Create and manage {{type}} within the shared content area.',
    typeDescriptions: {
      news: 'Create and maintain news items, articles, and editorial stories for the app.',
      events: 'Create and manage events within the shared content area.',
      poi: 'Create and maintain places and relevant points of interest for the app.',
      surveys:
        'Create surveys as a regular content type and manage their internal evaluation flow.',
    },
    empty: {
      title: 'No creatable content types',
      body: 'No content type with create permission is available in the current context.',
    },
  },
  meta: {
    title: 'Metadata',
    createHint: 'Metadata such as author, timestamps, and ID are added after the first save.',
    author: 'Author',
    authorPseudonymized: 'Pseudonymized',
    authorDeleted: 'Deleted',
    createdAt: 'Created at',
    updatedAt: 'Updated at',
    id: 'Content ID',
    access: 'Access state',
    accessContext: 'Organization context: {{value}}',
  },
  principal: {
    user: 'Personally',
    organization: 'Organization',
    contextLoading: 'The author context is loading. Write actions are temporarily blocked.',
    contextUnavailable:
      'The author context could not be determined unambiguously. Write actions remain blocked.',
    resourceLoading: 'The resource principal is loading. Write actions are temporarily blocked.',
    resourceUnavailable:
      'The resource principal could not be determined unambiguously. Write actions remain blocked.',
    mainserverNotReady:
      'The local Mainserver connection for this principal is not ready. Saving is blocked. Ask your administrator to check the connection.',
  },
  ownership: {
    title: 'Owner',
    currentOwner: 'Current owner',
    noOwner: 'No unambiguous owner assigned',
    ownerUnresolved: 'Not unambiguously assigned to an account or organization.',
    ownerResolutionFailed: 'The account or organization assignment could not be checked.',
    account: 'Personal account',
    organization: 'Organization',
    verificationRequired:
      'The DataProvider assignment will be verified securely when the transfer is confirmed.',
    transferUnavailable: 'Ownership transfer is not yet available for this content type.',
    transferForbidden: 'You can edit this content, but you cannot transfer it.',
    transferAction: 'Transfer content',
    dialogTitle: 'Transfer content',
    dialogDescription:
      'Choose an active target owner from this instance and review the effect before confirming.',
    targetOwner: 'New owner',
    targetPlaceholder: 'Select an account or organization…',
    search: 'Search accounts or organizations',
    loading: 'Loading target owners…',
    loadError: 'Eligible target owners could not be loaded.',
    noTargets: 'No eligible target owners found.',
    refineSearch: 'More results are available. Refine your search to narrow them down.',
    confirmation: 'I confirm the transfer to the selected owner.',
    accessWarning: 'You may lose access to this content after the transfer.',
    localAuthorEffect: 'The visible author attribution remains unchanged for this local content.',
    mainserverAuthorEffect:
      'The content DataProvider assignment changes; a separate author attribution remains unchanged.',
    cancel: 'Cancel',
    confirm: 'Transfer now',
    transferring: 'Transferring…',
    success: 'The content was transferred successfully.',
    error: 'The content could not be transferred.',
    permissionMissing: 'You do not have permission to transfer this content.',
    targetInvalid: 'The selected target owner is no longer available.',
    bindingInvalid:
      'The DataProvider assignment changed or is ambiguous. Please reload the selection.',
    credentialsMissing: 'No usable credentials are configured for the selected target owner.',
    targetVerificationFailed: 'The target owner DataProvider assignment could not be confirmed.',
    unsupported: 'This content type does not support ownership transfer.',
    providerRejected: 'The Mainserver rejected the transfer.',
    reconciliationRequired:
      'The transfer result is ambiguous. Do not retry and have the operation reviewed.',
  },
  access: {
    states: {
      editable: 'Editable',
      readOnly: 'Read only',
      blocked: 'Blocked',
      serverDenied: 'Denied by server',
    },
    reasons: {
      contentReadMissing: 'Read permissions are missing or restricted in the current context.',
      contentUpdateMissing: 'Write permissions are missing in the current context.',
      contextRestricted: 'The current context does not provide a usable content permission.',
      serverForbidden: 'The last server-side check denied this action.',
    },
    context: {
      organizationIds: 'Organizations: {{value}}',
      sourceKinds: 'Origin: {{value}}',
      none: 'No extra context',
    },
  },
  history: {
    title: 'History',
    createHint: 'History entries are generated automatically after the first save.',
    empty: 'No history exists for this content yet.',
    byline: 'by {{actor}}',
    changedFields: 'Changed fields: {{fields}}',
    actions: {
      created: 'Content created',
      updated: 'Content updated',
      statusChanged: 'Status changed',
    },
  },
  revisions: {
    title: 'Revisions',
  },
  empty: {
    title: 'No content yet',
    body: 'Create the first content item to use the list, status, and history views.',
  },
  messages: {
    deleteSuccessTitle: 'Content deleted',
    deleteSuccess: 'The content item with ID {{id}} was permanently deleted.',
    deleteBulkSuccess: '{{count}} content items were permanently deleted.',
    deleteError: 'The content item could not be deleted.',
    deleteBulkError:
      '{{failedCount}} content items could not be deleted. The failed selection is retained.',
    deleteRefreshError: 'Deletion succeeded, but the content list could not be refreshed.',
    loading: 'Loading content ...',
    loadError: 'Content could not be loaded.',
    saveError: 'Content could not be saved.',
    actionsDisabled:
      'Actions stay disabled until the required permissions are available in the current context.',
    readOnly: 'This content is read-only in the current context. Fields and save stay disabled.',
    accessLoadError:
      'The global content context could not be loaded completely. Per-item states remain available.',
  },
  recovery: {
    checking: 'Access is being checked again automatically.',
    failed:
      'Content could not be refreshed. The automatic access check was unavailable or unsuccessful.',
    unknown: 'Unavailable',
    noSnapshot:
      'At least one content type has not been loaded. This overview may be incomplete; this does not mean that no content exists.',
    snapshotRetained:
      'Previously loaded content remains visible. The displayed last successful refresh still applies to affected content types.',
    contact: 'Please copy the diagnostic information and send it to {{email}}.',
    supportLabel: 'Diagnostic information for support',
    copy: 'Copy diagnostic information',
    copied: 'Diagnostic information copied.',
    sources: {
      user: 'Personal access',
      organization: 'Organization access',
      unknown: 'Access source undetermined',
    },
    outcomes: {
      checking: 'Attempt started; completion not confirmed',
      restored: 'Known credential version restored locally',
      reloaded: 'Existing credentials read again',
      not_possible: 'Recovery not possible',
      failed: 'Attempt failed',
    },
    reasons: {
      encryptionUnavailable: 'Secure encryption is unavailable. No credentials were written.',
      contentFailed:
        'Existing credentials are available again, but the subsequent content request failed.',
      notApplicable: 'Automatic credential recovery is not available for this failure.',
      personalMissing:
        'Personal Mainserver credentials are missing in Keycloak. No new credentials were created.',
      personalPartial: 'Personal Mainserver credentials in Keycloak are incomplete.',
      keycloakUnavailable:
        'Keycloak could not be read reliably. Missing credentials have not been confirmed.',
      databaseUnavailable: 'Organization data could not be read or saved reliably.',
      organizationState:
        'The stored organization state does not permit restoring an unambiguous previously approved version.',
      accountMismatch:
        'The technical Keycloak account has not been unambiguously confirmed for this organization.',
      keycloakIncomplete:
        'The associated Keycloak account does not contain a complete canonical credential pair.',
      versionMismatch:
        'The Keycloak copy differs from the remaining organization credentials. Nothing was overwritten.',
      bindingNotVerified:
        'The Keycloak version has no unambiguous currently verified organization binding.',
      concurrentChange:
        'A concurrent operation changed the state. Recovery did not overwrite anything.',
      decryptionFailed: 'Stored credentials could not be decrypted and were not replaced.',
      readbackFailed: 'Local recovery could not be fully confirmed by reading it back.',
      principalNotAllowed:
        'The required access is not permitted in the current organization context.',
      notClaimed:
        'The automatic attempt could not be reserved unambiguously or was already handled.',
      interrupted: 'A recovery attempt was started, but its completion has not been confirmed.',
      restored:
        'The known credential version was restored locally; the content request is still unsuccessful.',
      reloaded: 'Existing credentials were read again; the content request is still unsuccessful.',
      failed: 'The automatic attempt could not complete successfully.',
    },
    supportText:
      'Instance: {{instance}}\nFunction/content type: {{contentType}}\nRecorded (UTC): {{time}}\nSource: {{source}}\nError code: {{code}}\nRecovery reason: {{reason}}\nOutcome: {{outcome}}\nOriginal request ID: {{requestId}}\nRecovery request ID: {{recoveryRequestId}}',
    copyFailure: 'Copying was unavailable. Select the text in the field and copy it manually.',
  },
  sync: {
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
      'The displayed Mainserver content comes from the last successful sync at {{value}}. The last background refresh reported {{errorCode}}.',
  },
  diagnostics: {
    title: 'Mainserver authoring diagnostics',
    description:
      'Instance-scoped, read-only overview of automatically derived DataProvider bindings and Studio mutations.',
    loading: 'Loading authoring diagnostics ...',
    loadError: 'The Mainserver authoring diagnostics could not be loaded.',
    retry: 'Load again',
    readOnlyNotice:
      'Bindings are created automatically from confirmed Mainserver evidence only. Manual assignment is not available.',
    metrics: {
      verifiedBindings: 'Verified bindings',
      conflicts: 'Binding conflicts',
      rotations: 'Principals with rotation',
      compatibility: 'Compatibility decisions',
      exact: 'Exact decisions',
      modeSwitches: 'Automatic mode switches',
      shadowEvaluations: 'Shadow evaluations',
      shadowDifferences: 'Shadow differences',
      reconciliationRequired: 'Reconciliation required',
      reconciliationFailed: 'Reconciliation failed',
    },
  },
  errors: contentENErrors,
  validation: {
    titleRequired: 'Title is required.',
    payloadJsonInvalid: 'The payload must be valid JSON.',
    publishedAtRequired: 'Published content requires a publication date.',
    publishedAtInvalid:
      'Please enter a valid publication date in the Europe/Berlin business time zone.',
  },
} as const;
