import { contentDEErrors } from './content.errors.partial.resources.js';
import { contentDESync } from './content.sync.partial.resources.js';
export const contentDEResources = {
  map: {
    progress: 'Bisher {{total}} Treffer geladen, davon {{shown}} mit Position',
    clear: '{{label}} entfernen ({{value}})',
    q: 'Suche',
    jobFilters: 'Stellenfilter',
    constructionSiteFilters: 'Baustellenfilter',
    staticPageVersion: 'Version',

    view: 'Ansicht',
    table: 'Tabelle',
    map: 'Karte',
    loading: 'Karte wird geladen …',
    error: 'Die Karte konnte nicht geladen werden. Die gefilterte Tabelle bleibt verfügbar.',
    empty: 'Keine Treffer mit gültiger Position.',
    summary: '{{shown}} von {{total}} mit Position · {{missing}} ohne Position',
    incomplete: 'Vorläufiger oder begrenzter Datenstand',
    mixed: 'Gemischte Gruppe',
    results: 'Kartentreffer',
    previous: 'Zurück',
    next: 'Weiter',
    all: 'Alle anzeigen',
    outside: 'Keine Treffer in diesem Ausschnitt.',
    close: 'Treffer schließen',
    count: '{{count}} Treffer',
  },
  leaveGuard: {
    save: 'Speichern und fortfahren',
    sessionRecovery:
      'Ihre Sitzung muss erneut geprüft werden. Ihre Eingaben bleiben in diesem geöffneten Editor erhalten. Melden Sie sich bei Bedarf in einem neuen Tab an und prüfen Sie danach Konto und Organisation. Es wird nichts automatisch gespeichert.',
    sessionRecoveryFailed:
      'Die Wiederaufnahme ist noch nicht möglich. Melden Sie sich mit demselben Konto und derselben Organisation an und prüfen Sie erneut.',
    signInNewTab: 'In neuem Tab anmelden',
    resumeEditor: 'Sitzung und Kontext prüfen',
    title: 'Ungespeicherte Eingaben verwerfen?',
    description:
      'Es gibt offene Eingaben oder einen noch nicht bestätigten Speichervorgang. Beim Verlassen gehen offene Eingaben in dieser Ansicht verloren. Bereits gestartete Speichervorgänge werden dadurch nicht zurückgenommen.',
    discard: 'Verwerfen und verlassen',
    stay: 'Weiterbearbeiten',
  },
  page: {
    title: 'Inhalte',
    subtitle:
      'Verwalten Sie generische Inhalte mit Kernmetadaten, JSON-Zusatzdaten und auditierbarer Historie.',
  },
  filters: {
    clearVoucherLocation: 'Gutscheine aller Orte anzeigen',
    typeLabel: 'Typ',
    typeAll: 'Alle Typen',
    quickTypeLabel: 'Schnellfilter nach Typ',
    quickAll: 'Alle',
    otherTypeLabel: 'Weitere Typen',
    otherTypePlaceholder: 'Typ auswählen',
    languageCodeLabel: 'Sprachcode',
    statusLabel: 'Status',
    statusAll: 'Alle Status',
  },
  pagination: {
    ariaLabel: 'Inhaltsseiten',
    previous: 'Zurück',
    next: 'Weiter',
    pageLabel: 'Seite {{page}} von {{total}}',
    resultsLabel: '{{start}}–{{end}} von {{total}} Inhalten',
    partialPageLabel: 'Lokale Seite {{page}}',
    partialResultsLabel: 'Lokal verfügbare Inhalte {{start}}–{{end}} von derzeit {{total}}',
    pageSizeLabel: 'Seitengröße',
  },
  actions: {
    create: 'Neuer Inhalt',
    createForType: '{{type}} erstellen',
    createNews: 'Neue Nachricht',
    createEvent: 'Neue Veranstaltung',
    createPoi: 'Neuer Ort',
    createSurvey: 'Neue Umfrage',
    createFaq: 'Neuer FAQ-Eintrag',
    createGenericItem: 'Neuer generischer Inhalt',
    createCockpitCard: 'Neue Kachel',
    createProject: 'Neues Projekt',
    createNow: 'Inhalt anlegen',
    edit: 'Bearbeiten',
    editTitle: '{{title}} bearbeiten',
    openReadOnly: 'Nur lesen',
    openReadOnlyTitle: '{{title}} nur lesen',
    blocked: 'Gesperrt',
    save: 'Änderungen speichern',
    cancel: 'Abbrechen',
    back: 'Zur Übersicht',
    archive: 'Archivieren',
    delete: 'Löschen',
    deleteConfirmTitle: 'Inhalt endgültig löschen?',
    deleteConfirmDescription:
      'Der Inhalt „{{title}}“ wird endgültig gelöscht. Diese Aktion kann nicht rückgängig gemacht werden.',
    selection: 'Auswahl',
    publishSelection: 'Auswahl veröffentlichen',
    hideSelection: 'Auswahl ausblenden',
    bulkStatusConfirm: '{{count}} ausgewählte Gutscheine erhalten den Status „{{status}}“.',
    bulkStatusError:
      '{{failedCount}} Gutscheine konnten nicht aktualisiert werden. Die fehlgeschlagene Auswahl bleibt erhalten.',
    bulkStatusSuccess: 'Die Sichtbarkeit der ausgewählten Gutscheine wurde geändert.',
    deleteVoucherWarning:
      'Dabei können Restdaten und verwaiste Verknüpfungen, etwa zu Kontingenten oder Einlösungen, zurückbleiben.',
    deleteBulkConfirmTitle: 'Ausgewählte Inhalte endgültig löschen?',
    deleteBulkConfirmDescription:
      '{{count}} ausgewählte Inhalte werden endgültig gelöscht. Diese Aktion kann nicht rückgängig gemacht werden.',
    deletePending: 'Wird gelöscht ...',
    dismissFeedback: 'Schließen',
    reloadCurrentContext: 'Aktuellen Kontext neu laden',
  },
  fields: {
    title: 'Überschrift',
    contentType: 'Typ',
    status: 'Status',
    publishedAt: 'Veröffentlichungsdatum',
    payload: 'Zusatzdaten (JSON)',
  },
  status: {
    draft: 'Entwurf',
    inReview: 'In Prüfung',
    approved: 'Freigegeben',
    published: 'Veröffentlicht',
    archived: 'Archiviert',
  },
  statusDialog: {
    open: 'Status von {{title}} ändern',
    title: 'Status ändern',
    description: 'Wählen Sie den neuen Status für „{{title}}“.',
    current: 'Aktuell',
    error: 'Der Status konnte nicht geändert werden. Bitte versuchen Sie es erneut.',
  },
  table: {
    caption: 'Tabelle der verwalteten Inhalte',
    ariaLabel: 'Inhalte',
    headerTitle: 'Überschrift',
    headerType: 'Typ',
    headerOwner: 'Inhaber',
    ownerUnavailable: 'Unbekannt',
    pushSent: 'Push versendet am {{date}}',
    pushPlanned: 'Push geplant für {{date}}',
    pushStopped: 'Push neu terminieren',
    pushFailed: 'Push nicht bestätigt',
    headerPublished: 'Veröffentlichungsdatum',
    headerCreated: 'Erstellungsdatum',
    headerUpdated: 'Änderungsdatum',
    headerAuthor: 'Autor',
    headerPayload: 'Zusatzdaten',
    headerStatus: 'Status',
    headerAccess: 'Bearbeitbarkeit',
    headerContext: 'Kontext',
    headerActions: 'Aktionen',
    notAvailable: 'Nicht verfügbar',
    notPublished: 'Nicht gesetzt',
  },
  editor: {
    createTitle: 'Neuen Inhalt anlegen',
    createSubtitle:
      'Definieren Sie die Basisangaben und hinterlegen Sie die generischen JSON-Zusatzdaten.',
    editTitle: 'Inhalt bearbeiten',
    editSubtitle: 'Aktualisieren Sie Metadaten, Status und Zusatzdaten des ausgewählten Inhalts.',
  },
  tabs: {
    ariaLabel: 'Inhaltsbereiche',
    mobileLabel: 'Bereich auswählen',
    general: 'Allgemein',
    generalTitle: 'Allgemeine Angaben',
    generalDescription:
      'Pflegen Sie Überschrift, Status, Veröffentlichungsdatum und die generischen Zusatzdaten.',
    historyDescription: 'Prüfen Sie die automatische Änderungshistorie dieses Inhalts.',
  },
  typePicker: {
    title: 'Inhaltstyp wählen',
    subtitle: 'Wählen Sie den Inhaltstyp aus, für den Sie einen neuen Eintrag anlegen möchten.',
    help: 'Es werden nur Inhaltstypen angezeigt, die im aktuellen Kontext tatsächlich angelegt werden dürfen.',
    openCreate: 'Erstellungsseite öffnen',
    fallbackDescription: '{{type}} im gemeinsamen Inhaltsbereich anlegen und verwalten.',
    typeDescriptions: {
      news: 'Meldungen, Artikel und redaktionelle Beiträge für die App erstellen und pflegen.',
      events: 'Veranstaltungen im gemeinsamen Inhaltsbereich anlegen und verwalten.',
      poi: 'Orte und relevante Anlaufstellen für die App anlegen und pflegen.',
      surveys:
        'Umfragen als weiteren Inhaltstyp anlegen, bearbeiten und in der internen Auswertung begleiten.',
    },
    empty: {
      title: 'Keine anlegbaren Inhaltstypen',
      body: 'Im aktuellen Kontext steht kein Inhaltstyp mit Erstellungsrecht zur Verfügung.',
    },
  },
  meta: {
    title: 'Metadaten',
    createHint: 'Metadaten wie Autor, Zeitstempel und ID werden nach dem ersten Speichern ergänzt.',
    author: 'Autor',
    authorPseudonymized: 'Pseudonymisiert',
    authorDeleted: 'Gelöscht',
    createdAt: 'Erstellt am',
    updatedAt: 'Geändert am',
    id: 'Inhalts-ID',
    access: 'Zugriffsstatus',
    accessContext: 'Organisationskontext: {{value}}',
  },
  principal: {
    user: 'Persönlich',
    organization: 'Organisation',
    contextLoading: 'Der Autorenkontext wird geladen. Schreibaktionen sind vorübergehend gesperrt.',
    contextUnavailable:
      'Der Autorenkontext konnte nicht eindeutig bestimmt werden. Schreibaktionen bleiben gesperrt.',
    resourceLoading:
      'Der Ressourcenprincipal wird geladen. Schreibaktionen sind vorübergehend gesperrt.',
    resourceDenied: 'Du hast keinen Lesezugriff auf diesen Inhalt.',
    resourceUnavailable:
      'Der Ressourcenprincipal konnte nicht eindeutig bestimmt werden. Schreibaktionen bleiben gesperrt.',
    mainserverNotReady: 'Mainserver-Anbindung nicht bereit. Bitte Administration kontaktieren.',
  },
  ownership: {
    title: 'Inhaber',
    currentOwner: 'Aktueller Inhaber',
    noOwner: 'Kein eindeutiger Inhaber zugeordnet',
    externalOwner: '{{name}} (extern)',
    ownerUnresolved: 'Keinem Account oder keiner Organisation eindeutig zugeordnet.',
    ownerResolutionFailed: 'Die Account- oder Organisationszuordnung konnte nicht geprüft werden.',
    account: 'Persönlicher Account',
    organization: 'Organisation',
    verificationRequired:
      'Die DataProvider-Zuordnung wird beim bestätigten Transfer sicher geprüft.',
    transferUnavailable: 'Die Übertragung ist für diesen Inhaltstyp noch nicht verfügbar.',
    transferForbidden: 'Du kannst diesen Inhalt bearbeiten, aber nicht übertragen.',
    transferAction: 'Inhalt übertragen',
    dialogTitle: 'Inhalt übertragen',
    dialogDescription:
      'Wähle einen aktiven Zielinhaber derselben Instanz und prüfe die Auswirkung vor der Bestätigung.',
    targetOwner: 'Neuer Inhaber',
    targetPlaceholder: 'Account oder Organisation auswählen …',
    search: 'Account oder Organisation suchen',
    loading: 'Zielinhaber werden geladen …',
    loadError: 'Geeignete Zielinhaber konnten nicht geladen werden.',
    noTargets: 'Keine geeigneten Zielinhaber gefunden.',
    refineSearch: 'Weitere Ergebnisse sind verfügbar. Grenze die Suche weiter ein.',
    confirmation: 'Ich bestätige die Übertragung an den ausgewählten Inhaber.',
    accessWarning: 'Nach der Übertragung kannst du den Zugriff auf diesen Inhalt verlieren.',
    localAuthorEffect: 'Die sichtbare Autorenanzeige bleibt bei diesem lokalen Inhalt unverändert.',
    mainserverAuthorEffect:
      'Die DataProvider-Zuordnung des Inhalts wird geändert; eine getrennte Autorenangabe bleibt unverändert.',
    cancel: 'Abbrechen',
    confirm: 'Jetzt übertragen',
    transferring: 'Wird übertragen …',
    success: 'Der Inhalt wurde erfolgreich übertragen.',
    error: 'Der Inhalt konnte nicht übertragen werden.',
    permissionMissing: 'Dir fehlt die Berechtigung, diesen Inhalt zu übertragen.',
    targetInvalid: 'Der ausgewählte Zielinhaber ist nicht mehr verfügbar.',
    bindingInvalid:
      'Die DataProvider-Zuordnung hat sich geändert oder ist nicht eindeutig. Bitte lade die Auswahl neu.',
    credentialsMissing:
      'Für den ausgewählten Zielinhaber sind keine verwendbaren Zugangsdaten hinterlegt.',
    targetVerificationFailed:
      'Die DataProvider-Zuordnung des Zielinhabers konnte nicht bestätigt werden.',
    unsupported: 'Dieser Inhaltstyp unterstützt die Übertragung nicht.',
    checking: 'Die Berechtigung zur Übertragung wird geprüft.',
    checkFailed: 'Die Berechtigung zur Übertragung konnte nicht geprüft werden.',
    providerRejected: 'Der Mainserver hat die Übertragung abgelehnt.',
    reconciliationRequired:
      'Das Ergebnis der Übertragung ist nicht eindeutig. Bitte starte keinen weiteren Versuch und lasse den Vorgang prüfen.',
  },
  access: {
    states: {
      editable: 'Bearbeitbar',
      readOnly: 'Nur lesbar',
      blocked: 'Gesperrt',
      serverDenied: 'Serverseitig verweigert',
    },
    reasons: {
      contentReadMissing: 'Leserechte fehlen oder sind im aktuellen Kontext eingeschränkt.',
      contentUpdateMissing: 'Schreibrechte fehlen im aktuellen Kontext.',
      contextRestricted: 'Der aktuelle Kontext liefert keine auswertbare Inhaltsberechtigung.',
      serverForbidden: 'Die letzte Serverprüfung hat die Aktion verweigert.',
    },
    context: {
      organizationIds: 'Organisationen: {{value}}',
      sourceKinds: 'Herkunft: {{value}}',
      none: 'Kein zusätzlicher Kontext',
    },
  },
  history: {
    title: 'Historie',
    createHint: 'Historieneinträge werden nach dem ersten Speichern automatisch erzeugt.',
    empty: 'Für diesen Inhalt liegt noch keine Historie vor.',
    byline: 'von {{actor}}',
    changedFields: 'Geänderte Felder: {{fields}}',
    actions: {
      created: 'Inhalt erstellt',
      updated: 'Inhalt aktualisiert',
      statusChanged: 'Status geändert',
    },
  },
  revisions: {
    title: 'Revisionen',
  },
  empty: {
    title: 'Noch keine Inhalte vorhanden',
    body: 'Legen Sie den ersten Inhalt an, um Liste, Status und Historie zu nutzen.',
  },
  messages: {
    deleteSuccessTitle: 'Inhalt gelöscht',
    deleteSuccess: 'Der Inhalt mit der ID {{id}} wurde endgültig gelöscht.',
    deleteBulkSuccess: '{{count}} Inhalte wurden endgültig gelöscht.',
    deleteError: 'Der Inhalt konnte nicht gelöscht werden.',
    deleteBulkError:
      '{{failedCount}} Inhalte konnten nicht gelöscht werden. Die fehlgeschlagene Auswahl bleibt erhalten.',
    deleteRefreshError:
      'Die Löschung war erfolgreich, aber die Inhaltsliste konnte nicht aktualisiert werden.',
    loading: 'Inhalte werden geladen ...',
    refreshing: 'Inhalte werden aktualisiert …',
    loadError: 'Inhalte konnten nicht geladen werden.',
    saveError: 'Inhalt konnte nicht gespeichert werden.',
    actionsDisabled:
      'Aktionen bleiben deaktiviert, bis die erforderlichen Berechtigungen im aktuellen Kontext vorliegen.',
    readOnly:
      'Der Inhalt ist im aktuellen Kontext nur lesbar. Felder und Speichern bleiben deaktiviert.',
    accessLoadError:
      'Der globale Inhaltskontext konnte nicht vollständig geladen werden. Einzelne Statusangaben bleiben erhalten.',
  },
  recovery: {
    checking: 'Der Zugang wird automatisch erneut geprüft.',
    failed:
      'Die Inhalte konnten nicht aktualisiert werden. Die automatische Zugangsprüfung war nicht möglich oder nicht erfolgreich.',
    unknown: 'Nicht verfügbar',
    noSnapshot:
      'Mindestens ein Inhaltstyp konnte noch nicht geladen werden. Die Übersicht ist möglicherweise unvollständig; dies bedeutet nicht, dass keine Inhalte existieren.',
    snapshotRetained:
      'Bereits geladene Inhalte bleiben sichtbar. Für die betroffenen Inhaltstypen gilt weiterhin der angezeigte letzte erfolgreiche Datenstand.',
    contact: 'Bitte kopieren Sie die Diagnoseangaben und senden Sie diese an {{email}}.',
    supportLabel: 'Diagnoseangaben für den Support',
    copy: 'Diagnoseangaben kopieren',
    copied: 'Die Diagnoseangaben wurden kopiert.',
    sources: {
      user: 'Persönlicher Zugang',
      organization: 'Organisationszugang',
      unknown: 'Zugangsquelle nicht bestimmbar',
    },
    outcomes: {
      checking: 'Versuch begonnen; Abschluss nicht bestätigt',
      restored: 'Bekannte Credential-Version lokal zurückgesichert',
      reloaded: 'Vorhandene Credentials erneut gelesen',
      not_possible: 'Wiederherstellung nicht möglich',
      failed: 'Versuch fehlgeschlagen',
    },
    reasons: {
      encryptionUnavailable:
        'Die sichere Verschlüsselung ist nicht verfügbar. Es wurden keine Credentials zurückgeschrieben.',
      contentFailed:
        'Die vorhandenen Credentials sind wieder verfügbar, der anschließende Inhaltsabruf ist jedoch fehlgeschlagen.',
      notApplicable:
        'Für diesen Fehler ist keine automatische Rücksicherung von Credentials möglich.',
      personalMissing:
        'In Keycloak fehlen die persönlichen Mainserver-Zugangsdaten. Es wurden keine neuen Zugangsdaten angelegt.',
      personalPartial: 'Die persönlichen Mainserver-Zugangsdaten in Keycloak sind unvollständig.',
      keycloakUnavailable:
        'Keycloak konnte nicht zuverlässig gelesen werden. Das Fehlen von Zugangsdaten ist nicht bestätigt.',
      databaseUnavailable:
        'Die Organisationsdaten konnten nicht zuverlässig gelesen oder gespeichert werden.',
      organizationState:
        'Der gespeicherte Organisationszustand erlaubt keine eindeutige Rücksicherung einer zuvor freigegebenen Version.',
      accountMismatch:
        'Die Zuordnung des technischen Keycloak-Accounts zur Organisation ist nicht eindeutig bestätigt.',
      keycloakIncomplete:
        'Der zugeordnete Keycloak-Account enthält kein vollständiges kanonisches Credential-Paar.',
      versionMismatch:
        'Die Keycloak-Kopie stimmt nicht mit den noch vorhandenen Organisationscredentials überein. Es wurde nichts überschrieben.',
      bindingNotVerified:
        'Die Keycloak-Version besitzt keine eindeutige aktuelle verifizierte Organisationsbindung.',
      concurrentChange:
        'Ein paralleler Vorgang hat den Zustand geändert. Die Rücksicherung hat nichts überschrieben.',
      decryptionFailed:
        'Gespeicherte Zugangsdaten konnten nicht entschlüsselt werden. Sie wurden nicht ersetzt.',
      readbackFailed:
        'Die lokale Rücksicherung konnte anschließend nicht vollständig zurückgelesen werden.',
      principalNotAllowed:
        'Der benötigte Zugang ist im aktuellen Organisationskontext nicht zulässig.',
      notClaimed:
        'Der automatische Versuch konnte nicht eindeutig reserviert werden oder wurde bereits bearbeitet.',
      interrupted:
        'Ein Wiederherstellungsversuch wurde begonnen, sein Abschluss ist jedoch nicht bestätigt.',
      restored:
        'Die bekannte Credential-Version wurde lokal zurückgesichert; der Inhaltsabruf ist weiterhin nicht erfolgreich.',
      reloaded:
        'Die vorhandenen Credentials wurden erneut gelesen; der Inhaltsabruf ist weiterhin nicht erfolgreich.',
      failed: 'Der automatische Versuch konnte nicht erfolgreich abgeschlossen werden.',
    },
    supportText:
      'Instanz: {{instance}}\nFunktion/Inhaltstyp: {{contentType}}\nErfasst (UTC): {{time}}\nQuelle: {{source}}\nFehlercode: {{code}}\nWiederherstellungsgrund: {{reason}}\nErgebnis: {{outcome}}\nUrsprüngliche Request-ID: {{requestId}}\nRecovery-Request-ID: {{recoveryRequestId}}',
    copyFailure:
      'Kopieren war nicht möglich. Sie können den Text im Feld markieren und manuell kopieren.',
  },
  sync: contentDESync,
  diagnostics: {
    title: 'Mainserver-Autorendiagnose',
    description:
      'Instanzbezogene, schreibgeschützte Übersicht der automatisch ermittelten DataProvider-Bindungen und Studio-Mutationen.',
    loading: 'Autorendiagnose wird geladen ...',
    loadError: 'Die Mainserver-Autorendiagnose konnte nicht geladen werden.',
    retry: 'Erneut laden',
    readOnlyNotice:
      'Bindungen entstehen ausschließlich automatisch aus bestätigter Mainserver-Evidenz. Eine manuelle Zuordnung ist nicht verfügbar.',
    metrics: {
      verifiedBindings: 'Bestätigte Bindungen',
      conflicts: 'Bindungskonflikte',
      rotations: 'Principals mit Rotation',
      compatibility: 'Kompatibilitätsentscheidungen',
      exact: 'Exakte Entscheidungen',
      modeSwitches: 'Automatische Moduswechsel',
      shadowEvaluations: 'Shadow-Auswertungen',
      shadowDifferences: 'Shadow-Abweichungen',
      reconciliationRequired: 'Abgleich erforderlich',
      reconciliationFailed: 'Abgleich fehlgeschlagen',
    },
  },
  errors: contentDEErrors,
  validation: {
    titleRequired: 'Die Überschrift ist ein Pflichtfeld.',
    payloadJsonInvalid: 'Die Zusatzdaten müssen gültiges JSON sein.',
    publishedAtRequired: 'Für veröffentlichte Inhalte ist ein Veröffentlichungsdatum erforderlich.',
    publishedAtInvalid:
      'Bitte geben Sie ein gültiges Veröffentlichungsdatum in der Fachzeitzone Europe/Berlin ein.',
  },
} as const;
