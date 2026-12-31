export const usersAdminDEResources = {
  page: {
    title: 'Benutzerverwaltung',
    subtitle: 'Benutzerkonten suchen, filtern und verwalten',
    platformTitle: 'Plattform-Benutzer',
    platformSubtitle: 'Root-Benutzer aus dem Plattform-Realm suchen, filtern und synchronisieren',
  },
  table: {
    caption: 'Tabelle mit allen Benutzern in der aktuellen Instanz',
    platformCaption: 'Tabelle mit allen Benutzern im Plattform-Realm',
    ariaLabel: 'Benutzertabelle',
    platformAriaLabel: 'Plattform-Benutzertabelle',
    headerName: 'Name',
    headerEmail: 'E-Mail',
    headerRole: 'Rolle',
    headerStatus: 'Status',
    headerKeycloak: 'Keycloak',
    headerLastLogin: 'Letzter Login',
    headerActions: 'Aktionen',
    selectAll: 'Alle Nutzer markieren',
    selectOne: 'Nutzer {{name}} markieren',
  },
  mapping: {
    mapped: 'Zugeordnet',
    unmapped: 'Nicht zugeordnet',
    manualReview: 'Manuell prüfen',
  },
  editability: {
    editable: 'Bearbeitbar',
    readOnly: 'Nur ansehen',
    blocked: 'Blockiert',
  },
  keycloakRoles: {
    title: 'Keycloak-Rollen',
    description:
      'Diese Rollen gelten für angebundene Anwendungen und verleihen keine Studio-Berechtigungen.',
    dialogTitle: 'Keycloak-Rollen für {{name}}',
    dialogDescription:
      'Sehen Sie, welche Rollen direkt zugewiesen sind und welche über andere Rollen gelten.',
    open: 'Keycloak-Rollen öffnen',
    openForUser: 'Keycloak-Rollen für {{name}} öffnen',
    loading: 'Keycloak-Rollen werden geladen ...',
    empty: 'Im Tenant-Realm sind keine Rollen verfügbar.',
    error: 'Die Keycloak-Rollen konnten nicht geladen oder geändert werden.',
    assignSuccess: 'Die Rolle {{role}} wurde direkt zugewiesen.',
    removeSuccess: 'Die direkte Zuweisung der Rolle {{role}} wurde entfernt.',
    directSummary: 'Direkt: {{roles}}',
    direct: 'Direkt',
    inherited: 'Geerbt',
    directHint: 'Diese Rolle ist direkt zugewiesen und kann hier entzogen werden.',
    inheritedHint: 'Diese Rolle gilt über eine andere Rolle. Sie können sie auch direkt zuweisen.',
    unassignedHint: 'Diese Rolle kann direkt zugewiesen werden.',
    protectedHint: 'Diese technische oder geschützte Rolle ist hier schreibgeschützt.',
    systemAdminHint:
      'System-Administrator wird ausschließlich über die geschützte lokale Studio-Rollenzuweisung verwaltet.',
    category: {
      assignable: 'Realm-Rolle',
      systemAdmin: 'Geschützte Studio-Rolle',
      builtin: 'Keycloak-Builtin',
      client: 'Clientrolle',
      service: 'Service-Rolle',
      platform: 'Plattformrolle',
    },
  },
  actions: {
    create: 'Nutzer anlegen',
    creating: 'Nutzer wird angelegt ...',
    edit: 'Bearbeiten',
    delete: 'Löschen',
    activate: 'Aktivieren',
    deactivate: 'Deaktivieren',
    bulkDeactivate: 'Auswahl deaktivieren',
    syncKeycloak: 'Aus Keycloak synchronisieren',
    syncing: 'Synchronisiert ...',
    sendPasswordSetupEmail: 'Passwort-Einladung erneut senden',
    sendingPasswordSetupEmail: 'Passwort-Einladung wird gesendet ...',
    reprovisionMainserverData: 'Mainserver-Daten aktualisieren',
    reprovisioningMainserverData: 'Mainserver-Daten werden aktualisiert ...',
    retry: 'Erneut versuchen',
  },
  filters: {
    searchLabel: 'Suche',
    searchPlaceholder: 'Nach Name oder E-Mail suchen',
    statusLabel: 'Status',
    statusAll: 'Alle',
    statusActive: 'Aktiv',
    statusInactive: 'Inaktiv',
    statusPending: 'Ausstehend',
    includeTechnicalAccounts: 'Auch technische Accounts anzeigen',
  },
  pagination: {
    pageLabel: 'Seite {{page}} von {{totalPages}}',
    previous: 'Zurück',
    next: 'Weiter',
  },
  createDialog: {
    title: 'Nutzer anlegen',
    description:
      'Erstellt ein Benutzerkonto. Ob eine Einladungs-E-Mail versendet wird, wählen Sie unten aus.',
    groupsLabel: 'Gruppen auswählen',
    groupsHint: 'Wählen Sie eine Gruppe, um mehrere passende Rechte gemeinsam zu vergeben.',
    groupsEmpty: 'Es sind keine aktiven Gruppen verfügbar.',
    advancedRolesTitle: 'Direkte Rollen optional ergänzen',
    advancedRolesHint:
      'Geben Sie eine Rolle zusätzlich direkt, wenn die ausgewählte Gruppe nicht alle benötigten Rechte enthält.',
    rolePlaceholder: 'Es sind keine direkten Rollen verfügbar.',
    confirmedExternalOwner: 'Bestätigten externen Inhaber still anlegen',
    confirmedExternalOwnerHint:
      'Ich habe die Person geprüft. Studio legt einen inaktiven Zugang ohne Einladung, Rollen, Gruppen oder neuen Mainserver-Provider an. Die Verknüpfung erfolgt erst nach Prüfung des bestehenden Mainserver-Zugangs.',
    sendPasswordSetupEmail: 'Einladungs-E-Mail zum Passwort setzen senden',
    invitationPurpose: 'Ziel nach dem Passwortsetzen',
    invitationPurposeDefault: 'Systemstandard verwenden',
    invitationPurposeStudio: 'Studio',
    invitationPurposeSsf: 'KasselDIALOG',
    invitationPurposeHint: 'Die Auswahl wird für spätere Einladungen dieses Kontos gespeichert.',
    isTechnicalAccount: 'Technisches Konto',
    isTechnicalAccountHint:
      'Technische Konten sind von den automatischen Regeln zum Deaktivieren, Entfernen persönlicher Angaben und Löschen ausgenommen. Anmeldung, Rollen und Gruppen bleiben davon unberührt.',
  },
  confirm: {
    activateTitle: 'Nutzer aktivieren',
    activateDescription: 'Die ausgewählte Person wird wieder aktiviert.',
    singleTitle: 'Nutzer deaktivieren',
    singleDescription: 'Die ausgewählte Person wird deaktiviert.',
    bulkTitle: 'Mehrere Nutzer deaktivieren',
    bulkDescription: 'Alle markierten Nutzer werden deaktiviert (maximal 50).',
    bulkReprovisionTitle: 'Mainserver-Daten mehrerer Nutzer aktualisieren',
    bulkReprovisionDescription:
      'Die Mainserver-Daten aller markierten Nutzer werden aktualisiert (maximal 50). Teil-Erfolge werden einzeln ausgewiesen.',
    deleteTitle: 'Nutzerkonto dauerhaft löschen',
    deleteDescription:
      'Dieses Konto wird dauerhaft aus Studio und dem Anmeldedienst Keycloak entfernt. Zugehörige Inhalte bleiben je nach geltender Regel ohne Zuordnung zur Person erhalten oder werden als gelöscht markiert.',
    deleteSystemAdminDisabled:
      'Konten mit aktiver Rolle System-Administrator können erst nach Entzug dieser Rolle gelöscht werden.',
  },
  edit: {
    title: 'Nutzer bearbeiten',
    tabsAriaLabel: 'Nutzerdetails Tabs',
    save: 'Änderungen speichern',
    saveSuccess: 'Nutzerdaten wurden gespeichert.',
    passwordSetupEmailSuccess: 'Die Einladungs-E-Mail zum Passwort setzen wurde versendet.',
    mainserverReprovisionSuccess: 'Die Mainserver-Daten wurden aktualisiert.',
    invitationWarning:
      'Der Nutzer wurde angelegt, aber die Einladungs-E-Mail zum Passwort setzen konnte nicht versendet werden.',
    mainserverApplicationIdLabel: 'Mainserver Application-ID',
    mainserverApplicationSecretLabel: 'Mainserver Application-Secret',
    mainserverApplicationSecretPlaceholder: 'Neuen Zugangsschlüssel eingeben',
    mainserverApplicationSecretConfigured: 'Ein Zugangsschlüssel ist bereits hinterlegt.',
    mainserverApplicationSecretMissing: 'Es ist noch kein Zugangsschlüssel hinterlegt.',
    mainserverApplicationSecretHint:
      'Lassen Sie das Feld leer, wenn der bestehende Zugangsschlüssel bleiben soll.',
    isTechnicalAccount: 'Technisches Konto',
    isTechnicalAccountHint:
      'Technische Konten sind von den automatischen Regeln zum Deaktivieren, Entfernen persönlicher Angaben und Löschen ausgenommen. Anmeldung, Rollen und Gruppen bleiben davon unberührt.',
    removeTechnicalAccountWarning:
      'Wenn Sie die Markierung entfernen, gelten für dieses Konto ab dem nächsten Prüflauf wieder die automatischen Löschregeln. Frühere Änderungen am Kontostatus werden dadurch nicht rückgängig gemacht.',
    statusSection: {
      title: 'Kontostatus',
      inactiveHint:
        'Inaktive Konten können sich nicht anmelden. Beim Speichern dieses Status werden bestehende Sitzungen beendet. Rollen und Gruppen bleiben erhalten.',
    },
    assignmentsSection: {
      title: 'Rollen und Gruppen',
      description: 'Diese Zuweisungen bestimmen, welche Rechte das Konto erhält.',
    },
    additionalSection: {
      title: 'Weitere Angaben',
    },
    rolesLabel: 'Rollen auswählen',
    groupsLabel: 'Gruppen auswählen',
    competenceLanguages: 'Kompetenzsprachen',
    competenceLanguagesHint:
      'Sprachcodes durch Kommas trennen, z. B. de, en-GB. Maximal 40. Unabhängig von der Oberflächensprache.',
    notesLabel: 'Notizen',
    notesCounter: '{{count}} / 2000 Zeichen',
    validation: {
      notesTooLong: 'Notizen dürfen höchstens 2000 Zeichen enthalten.',
    },
    effectivePermissionsTitle: 'Derzeit verfügbare Rechte',
    effectivePermissionsHint:
      'Diese Rechte erhält die Person derzeit über ihre Rollen und Gruppen.',
    permissionsLoading: 'Berechtigungskatalog wird geladen ...',
    permissionDescriptionFallback: 'Keine zusätzliche Beschreibung vorhanden.',
    permissionsEmpty: 'Keine effektiven Berechtigungen vorhanden.',
    permissionTrace: {
      title: 'Welche Rechte gelten?',
      description:
        'Sehen Sie, über welche Rollen und Gruppen ein Recht gilt oder warum es nicht gilt.',
      effectiveTitle: 'Derzeit gültige Zuweisungen',
      inactiveTitle: 'Derzeit nicht gültige Zuweisungen',
      directAssignmentsTitle: 'Direkte Zuweisungen',
      resourceType: 'Ressource: {{value}}',
      organization: 'Organisation: {{value}}',
      scope: 'Geltungsbereich: {{value}}',
      inheritedOrganization: 'Vererbt ab Organisation: {{value}}',
      inheritedGeoUnit: 'Geo-Freigabe ab: {{value}}',
      restrictedGeoUnit: 'Geo-Restriktion: {{value}}',
      inactiveReasonLabel: 'Inaktivitätsgrund: {{value}}',
      validityRange: 'Gültigkeit: {{from}} bis {{to}}',
      validityFrom: 'Gültigkeit ab {{from}}',
      validityTo: 'Gültigkeit bis {{to}}',
      status: {
        effective: 'wirksam',
        inactive: 'noch nicht wirksam',
        expired: 'abgelaufen',
        disabled: 'deaktiviert',
      },
      inactiveReason: {
        assignmentNotStarted: 'Zuweisung noch nicht aktiv',
        assignmentExpired: 'Zuweisung abgelaufen',
        membershipNotStarted: 'Mitgliedschaft noch nicht aktiv',
        membershipExpired: 'Mitgliedschaft abgelaufen',
        groupDisabled: 'Gruppe deaktiviert',
        hierarchyRestricted: 'Hierarchie-Restriktion greift',
      },
      runtimeScope: {
        instance: 'instanzweit',
        record: 'datensatzbezogen',
        organizationContext: 'organisationskontextbezogen',
      },
      source: {
        directPermission: 'Direkte Berechtigung',
        directRole: 'Direkte Rolle',
        groupRole: 'Gruppe',
      },
    },
    historyEmpty: 'Keine Historieneinträge vorhanden.',
    historyLoading: 'Historie wird geladen ...',
    historyRetry: 'Historie erneut laden',
    historyOccurredAt: 'Zeitpunkt: {{value}}',
    historyMetadata: 'Metadaten: {{value}}',
    avatarAlt: 'Profilbild von {{name}}',
    roleValidityRange: 'Gültig: {{from}} bis {{to}}',
    roleValidityFrom: 'Gültig ab {{from}}',
    roleValidityTo: 'Gültig bis {{to}}',
    groupOrigin: 'Herkunft: {{value}}',
    organizations: {
      title: 'Organisationen',
      description:
        'Ordnen Sie diesem Konto Organisationen zu. Ohne System-Administrator-Rolle wird die Standardorganisation verwendet, wenn keine andere aktive Organisation ausgewählt ist.',
      empty: 'Keine Organisationsmitgliedschaften vorhanden.',
      searchLabel: 'Organisation suchen',
      searchPlaceholder: 'Nach Organisationsname oder Schlüssel filtern',
      selectLabel: 'Organisation auswählen',
      selectPlaceholder: 'Organisation für neue Zuordnung auswählen',
      assignDefaultLabel: 'Als Standardorganisation auswählen',
      defaultContextLabel: 'Standardorganisation',
      createdAt: 'Zugeordnet am {{value}}',
      assignAction: 'Organisation zuweisen',
      updateAction: 'Mitgliedschaft für {{name}} aktualisieren',
      removeAction: '{{name}} entfernen',
    },
    historyCategory: {
      iam: 'IAM',
      governance: 'Governance',
      dsr: 'Datenschutz',
    },
    historyPerspective: {
      actor: 'Als Auslöser',
      target: 'Als Ziel',
      actor_and_target: 'Auslöser und Ziel',
    },
    tab: {
      personal: 'Persönliche Daten',
      management: 'Verwaltung',
      organizations: 'Organisationen',
      permissions: 'Berechtigungen',
      history: 'Historie',
    },
    unsavedDialog: {
      title: 'Nicht gespeicherte Änderungen',
      description: 'Es gibt ungespeicherte Änderungen. Trotzdem den Tab wechseln?',
      confirm: 'Verwerfen und wechseln',
      cancel: 'Zurück zum Formular',
    },
  },
  detail: {
    backToList: 'Zur Benutzerliste',
  },
  messages: {
    emptyState: 'Keine Nutzer gefunden.',
    loading: 'Nutzer werden geladen ...',
    error: 'Nutzer konnten nicht geladen werden.',
    mutationError: 'Die Nutzeraktion konnte nicht abgeschlossen werden.',
    bulkReprovisionSuccessCount: '{{count}} Nutzer erfolgreich aktualisiert.',
    bulkReprovisionFailureCount: '{{count}} Nutzer konnten nicht aktualisiert werden.',
    bulkReprovisionFailuresLabel: 'Fehlgeschlagene Mainserver-Aktualisierungen',
    bulkReprovisionFailureItem: '{{id}}: {{code}} - {{message}}',
    resultCount: '{{count}} Nutzer gefunden.',
    statusSwitchLabel: 'Aktivstatus für {{name}}',
    technicalAccountBadge: 'Technisches Konto',
    mainserverCredentialsMissing: 'Mainserver-Daten fehlen',
    mainserverApplicationIdMissing: 'Mainserver Application-ID fehlt',
    mainserverApplicationSecretMissing: 'Mainserver Application-Secret fehlt',
    syncRunning: 'Synchronisierung läuft ...',
    syncEmpty: 'Keine neuen oder geänderten Benutzer gefunden. {{skippedCount}} übersprungen.',
    syncResult:
      '{{checkedCount}} geprüft: {{correctedCount}} korrigiert, {{manualReviewCount}} manuell prüfen. {{importedCount}} importiert, {{updatedCount}} aktualisiert, {{skippedCount}} übersprungen.',
    syncDiagnostics: 'Realm {{authRealm}}, Quelle {{providerSource}}.',
    syncObjectDiagnostics: '{{count}} Benutzerobjekte mit Diagnose: {{codes}}',
    diagnosticCodes: 'Diagnose: {{codes}}',
    syncOutcome: {
      success: 'Der Sync wurde deterministisch ohne offenen Nachlauf abgeschlossen.',
      partialFailure:
        'Der Sync wurde mit teilweisen Fehlern oder manuellem Nachlauf abgeschlossen.',
      blocked: 'Der Sync wurde durch Drift oder fehlende Laufzeitvoraussetzungen blockiert.',
      failed: 'Der Sync endete ohne verwertbares Ergebnis.',
    },
    syncProviderSource: {
      instance: 'Instanz-Realm',
      global: 'globaler Realm',
      fallback_global: 'globaler Fallback-Realm',
      platform: 'Plattform-Realm',
    },
  },
  errors: {
    forbidden: 'Unzureichende Berechtigungen für diese Nutzeraktion.',
    recoveryRunning:
      'Die Sitzung wird gerade wiederhergestellt oder ist instabil. Bitte erneut anmelden.',
    csrfValidationFailed:
      'Sicherheitsprüfung fehlgeschlagen. Bitte Seite neu laden und erneut versuchen.',
    rateLimited: 'Zu viele Anfragen in kurzer Zeit. Bitte kurz warten und erneut versuchen.',
    conflict:
      'Die Nutzeränderung steht in Konflikt mit dem aktuellen Zustand. Bitte aktualisieren und erneut versuchen.',
    keycloakReconcile:
      'Der Benutzerabgleich mit Keycloak ist fehlgeschlagen oder muss geprüft werden. Bitte sehen Sie sich das Ergebnis des Abgleichs an.',
    tenantAdminClientNotConfigured:
      'Der technische Zugang zum Anmeldedienst fehlt für diese Instanz. Bitte lassen Sie die Einrichtung der Instanz prüfen.',
    tenantAdminClientSecretMissing:
      'Der Zugangsschlüssel zum Anmeldedienst fehlt für diese Instanz. Bitte lassen Sie die Einrichtung der Instanz prüfen.',
    keycloakUnavailable:
      'Die Verbindung zu Keycloak ist derzeit nicht verfügbar. Bitte später erneut versuchen.',
    databaseUnavailable:
      'Die IAM-Datenbank ist derzeit nicht erreichbar. Bitte später erneut versuchen.',
    mainserverConfigurationIncomplete:
      'Die Verbindung zum Mainserver ist noch nicht vollständig eingerichtet. Bitte lassen Sie die Verbindung prüfen.',
    mainserverCredentialsMissing:
      'Für diese Aktualisierung fehlen die Zugangsdaten des verwendeten Kontos zum Mainserver.',
    mainserverCredentialsUnavailable:
      'Die Zugangsdaten des verwendeten Kontos zum Mainserver sind derzeit nicht verfügbar.',
    mainserverCredentialsInvalid:
      'Der Mainserver hat die hinterlegten Zugangsdaten abgelehnt. Bitte lassen Sie diese prüfen.',
    mainserverUserConflict:
      'Der Mainserver-Benutzer ist bereits mit einer anderen Identität verknüpft. Eine Wiederholung löst den Konflikt nicht. Bitte den Mainserver-Betrieb mit der angezeigten Request-ID kontaktieren.',
    mainserverProvisioningFailed:
      'Die Aktualisierung der Mainserver-Daten ist am Mainserver fehlgeschlagen. Bitte die Mainserver-Integration prüfen und erneut versuchen.',
    mainserverTenantForbidden:
      'Der Mainserver hat die Einrichtung für diese Organisation abgelehnt. Bitte prüfen Sie die aktive Organisation und ihre Zuordnung.',
    mainserverRequestRejected:
      'Der Mainserver hat die Anfrage zur Einrichtung abgelehnt. Bitte lassen Sie die Verbindung und die angeforderte Rolle prüfen.',
    lastAdminProtection:
      'Der letzte aktive System-Administrator kann nicht entfernt oder deaktiviert werden.',
    selfProtection: 'Das aktuell angemeldete Konto kann nicht auf diese Weise deaktiviert werden.',
    systemAdminDeleteProtection:
      'Konten mit aktiver Rolle System-Administrator können erst nach Entzug dieser Rolle gelöscht werden.',
    featureDisabled: 'Die Nutzerverwaltung ist derzeit deaktiviert.',
    unauthorized: 'Die Sitzung ist nicht mehr gültig. Bitte erneut anmelden.',
    unexpectedHttp: 'Unerwartete Serverantwort (HTTP {{status}}).',
    unexpectedClient: 'Technischer Fehler beim Laden der Nutzer: {{message}}',
    unexpectedMutationClient: 'Technischer Fehler bei der Nutzeraktion: {{message}}',
  },
} as const;
