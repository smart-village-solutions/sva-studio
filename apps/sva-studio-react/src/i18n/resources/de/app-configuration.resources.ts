import { appConfigurationPlacesDEResources } from './app-configuration-places.resources';

/** Texts of the App area: App-Konfiguration, App-Module and app versions. */
export const appConfigurationDEResources = {
  createVariant: 'Neue Variante anlegen',
  deleteVariant: 'Variante löschen',
  confirmCreateVariant: 'Kopie anlegen',
  confirmDeleteVariant: 'Endgültig löschen',
  cancelVariant: 'Abbrechen',
  targetVersion: 'Version der neuen Variante',
  targetVersionHelp:
    'Positive Versionsnummer, z. B. 2.1.0. Für eine unversionierte Kopie leer lassen.',
  variantVersionError:
    'Gib eine positive Versionsnummer mit Punkten ein oder lass das Feld leer.',
  variantNameUnsupported:
    'Der Mainserver würde den Dateinamen beim Anlegen verändern. Diese Datei kann im Studio derzeit nicht kopiert werden.',
  copyDescription:
    'Vorlage: {{name}} · {{version}} (ID {{id}}). Die neue Variante übernimmt das vollständige JSON der Vorlage.',
  deleteDescription:
    '{{name}} · {{version}} (ID {{id}}) wird vollständig gelöscht. Die App kann danach eine andere Variante verwenden.',
  variantDenied: 'Für diese Aktion fehlt das zusätzliche Recht zur Integrationsverwaltung.',
  variant: {
    created: 'Die Kopie wurde im Mainserver bestätigt.',
    deleted: 'Die Variante wurde im Mainserver gelöscht.',
    exists: 'Diese Zielversion ist bereits vorhanden.',
    stale:
      'Die ausgewählte Variante hat sich geändert. Lade die Dateiliste neu und prüfe die aktuelle Variante.',
    missing: 'Die ausgewählte Variante ist nicht mehr vorhanden. Aktualisiere die Dateiliste.',
    unsupported: 'Der Mainserver kann diese Datei nicht unverändert kopieren.',
    unconfirmed:
      'Das Ergebnis im Mainserver konnte nicht bestätigt werden. Aktualisiere die Dateiliste vor einem neuen Versuch.',
  },
  save: 'Im Mainserver speichern',
  saved: 'Stand im Mainserver geprüft.',
  variantMissing: 'Die gewählte Variante ist nicht mehr vorhanden.',
  file: 'JSON-Datei',
  selectFile: 'Datei auswählen',
  selectVersion: 'Version auswählen',
  refresh: 'Dateiliste aktualisieren',
  noEditor: 'Für diese Datei gibt es noch kein Studio-Formular oder das Dokument ist ungültig.',
  confirmSync: 'Auswahl bestätigen und speichern',
  unconfirmed:
    'Der gespeicherte Stand konnte nicht bestätigt werden. Prüfe die aktuelle Fassung vor einem erneuten Speichern.',
  reviewTitle: 'Mainserver-Stand hat sich geändert',
  reviewHelp:
    'Prüfe die Werte der bearbeitbaren Felder. Bei widersprüchlichen Änderungen wählst du für jedes Feld den Wert, der erhalten bleiben soll. Andere Änderungen des Mainservers bleiben erhalten.',
  mainserverValue: 'Aktuell im Mainserver',
  choice: 'Wert beibehalten',
  chooseValue: 'Wert auswählen',
  keepStudio: 'Meine Änderung',
  keepMainserver: 'Mainserver-Wert',
  title: 'App-Konfiguration',
  description: 'Konfigurationsdateien und ihre Einstellungen pro App-Version verwalten.',
  version: 'App-Version',
  loading: 'Konfiguration wird geladen …',
  discard: 'Änderungen verwerfen',
  loadError:
    'Die Konfiguration konnte nicht geladen werden. Prüfe Berechtigung und Mainserver-Anbindung. Vorhandene Formularänderungen bleiben erhalten.',
  unversioned: 'Unversioniert',
  general: 'Allgemein',
  design: 'Design',
  alternativeLocation: 'Alternative Standortwahl anzeigen',
  lines: 'Zeilen für Service-Kacheltitel',
  linesHelp: 'Positive ganze Zahl. Leer bedeutet „nicht gesetzt“.',
  linesError: 'Gib eine positive ganze Zahl innerhalb des sicheren Zahlenbereichs ein.',
  missing: 'Nicht gesetzt',
  unsupported: 'Vorhandener Wert nicht unterstützt',
  yes: 'Ja',
  no: 'Nein',
  field: 'Einstellung',
  before: 'Geladen',
  after: 'Lokal geändert',
  unsupportedHelp:
    'Ein vorhandener Wert oder sein übergeordnetes Objekt hat einen anderen Typ. Die Vorschau verändert diesen Bestand nicht.',
  null: 'Leer (null)',
  common: {
    on: 'An',
    off: 'Aus',
    notSet: 'Nicht festgelegt',
    notSetYet: 'Noch nicht festgelegt.',
    notSetInline: 'nicht festgelegt',
    missingFile:
      'Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.',
    notInVersion: 'In dieser App-Version gibt es diese Einstellungen noch nicht.',
    fromAppVersion: 'Wirkt erst ab App {{version}}.',
    readOnlyTitle: 'Nur lesen',
    noChanges: 'Keine Änderungen',
    allSaved: 'Alle Änderungen gespeichert · zuletzt geprüft im Mainserver',
    unsaved: 'Ungespeicherte Änderungen',
    unsavedInvalid:
      'Ungespeicherte Änderungen · Speichern erst nach Korrektur der markierten Felder möglich',
    conflictPending: 'Nicht gespeichert · Konflikt muss zuerst aufgelöst werden',
    reviewPending: 'Nicht gespeichert · Abgleich muss zuerst bestätigt werden',
    saveDenied: 'Nichts gespeichert: Die Anmeldung ist abgelaufen oder Ihnen fehlt das Recht. Laden Sie die Seite neu.',
    saveSettings: 'Einstellungen speichern',
    saving: 'Wird gespeichert …',
    confirmSync: 'Abgleich bestätigen',
    loading: 'Einstellungen werden geladen …',
    tabChanged: 'geändert',
    tabError: 'Fehler',
    notSaved: 'Nicht gespeichert',
    invalid: 'Bitte korrigieren Sie die markierten Felder.',
    fieldError: {
      invalidValue: 'Dieser Wert ist ungültig.',
    },
    rejected: {
      forbiddenField: 'Für mindestens eine Änderung fehlt Ihnen das Recht.',
      foreignDocument: 'Diese Datei gehört nicht zu dieser Seite.',
      pluginInactive: 'Das Modul ist für diese Instanz nicht aktiv.',
      belowMinAppVersion: 'Mindestens eine Einstellung wirkt in der gewählten App-Version noch nicht.',
      checkFailed: 'Messdienst konnte nicht geprüft werden.',
    },
    conflict: {
      description:
        'Bitte je Feld entscheiden, welcher Stand gilt. Erst danach wird gespeichert. Ihre Eingaben bleiben erhalten.',
      fieldsTitle: 'Abweichende Felder',
      revisionTitle: 'Der Stand im Mainserver hat sich inzwischen geändert',
      revisionText:
        'Ihre Änderungen widersprechen ihm nicht. Andere Änderungen im Mainserver bleiben erhalten. Bestätigen Sie den Abgleich, um zu speichern.',
      summary: '{{field}} · beim Laden: {{loaded}} · Ihre Änderung: {{mine}} · jetzt im Mainserver: {{mainserver}}',
      question: '{{field}}: welcher Stand gilt?',
      choose: 'Bitte wählen',
      keepMine: 'Meine Änderung',
      keepMainserver: 'Stand im Mainserver',
      choiceHelp: 'Meine Änderung ({{mine}}) oder Stand im Mainserver ({{mainserver}})',
    },
  },
  modules: {
    navigation: 'Module',
    emptyTitle: 'Kein App-Modul verfügbar',
    emptyText: 'Für diese Instanz ist kein App-Modul mit eigener Seite aktiv, das Sie öffnen dürfen.',
    title: 'Module',
    description:
      'Wählen Sie ein Modul der App, um seine Einstellungen zu bearbeiten. Ob und wo ein Modul auf der Startseite erscheint, wird in der Startseiten-Verwaltung festgelegt.',
    groupTitle: '{{group}} ({{count}})',
    groups: {
      content: {
        title: 'Inhalte',
        description: 'Redaktionelle Inhalte, die die App anzeigt.',
      },
      service: {
        title: 'Alltag und Service',
        description: 'Dienste für den Alltag in der Kommune.',
      },
      participation: {
        title: 'Beteiligung und Engagement',
        description: 'Mitmachen, melden und sich engagieren.',
      },
      information: {
        title: 'Information und Sicherheit',
        description: 'Amtliche Informationen, Warnungen und Hilfe.',
      },
    },
    weather: {
      title: 'Wetter',
      description: 'Unwetterwarnungen und Wassertemperatur',
    },
    poi: {
      title: 'Orte',
      description: 'Einstellungen für Orte und Karte',
    },
  },
  versions: {
    label: 'App-Version',
    file: 'Datei „{{name}}“',
    newest: 'App ab {{from}} (neueste)',
    range: 'App {{from}} bis vor {{to}}',
    legacy: 'Ältere Apps (ohne Version)',
    all: 'Alle App-Versionen',
    duplicate: '{{label}} · doppelt',
    choose: 'Variante wählen',
    locked: 'Erst speichern oder Änderungen verwerfen',
    loadError: 'Die App-Versionen konnten nicht geladen werden.',
    currentTitle: 'Aktuelle Version',
    currentText: 'Änderungen gelten für die App ab {{from}} und alle künftigen Versionen.',
    currentAll: 'Änderungen gelten für alle App-Versionen.',
    olderTitle: 'Ältere Version',
    editingOlderTitle: 'Sie bearbeiten eine ältere Version',
    olderText:
      'Diese Einstellungen gelten nur für {{scope}}. Die aktuelle App ist davon nicht betroffen.',
    scopeRange: 'App-Versionen ab {{from}} und vor {{to}}',
    scopeFrom: 'App-Versionen ab {{from}}',
    scopeLegacy: 'App-Versionen vor {{to}} und Apps ohne Version',
    editThis: 'Diese Version bearbeiten',
    toNewest: 'Zur neuesten Version wechseln',
    duplicateTitle: 'Doppelte Versionsnummer',
    duplicateText:
      'Mehrere Varianten haben dieselbe Versionsnummer. Sie sind nur lesbar. Korrigieren Sie die Nummer unter „App-Konfiguration“.',
    duplicateNewestText:
      'Mehrere Varianten haben dieselbe höchste Versionsnummer. Wählen Sie eine Variante zum Lesen und korrigieren Sie die Nummer unter „App-Konfiguration“.',
    invalidTitle:
      'Eine Variante hat eine ungültige Versionsnummer ({{versions}}). Die App bekommt dann keine Einstellungen.',
    invalidText:
      'Korrigieren Sie die Nummer unter „App-Konfiguration“. Bis dahin kann hier nicht gespeichert werden.',
    toConfiguration: 'Zur App-Konfiguration',
    confirmTitle: 'Änderungen für eine ältere Version speichern?',
    confirmText:
      'Die Änderungen gelten nur für {{scope}}. Die aktuelle App ist davon nicht betroffen.',
    confirmSave: 'Für ältere Version speichern',
    cancel: 'Abbrechen',
    savedFor: 'Gespeichert für {{range}}',
    newestUnchanged: 'Die Einstellungen der neuesten Version bleiben unverändert.',
    differsOne: 'In 1 anderen Version abweichend',
    differsMany: 'In {{count}} anderen Versionen abweichend',
    differsTitle: '{{field}} in anderen Versionen',
    thisVersion: '{{range}} (diese Version)',
    close: 'Schließen',
  },
  weather: {
    title: 'Wetter',
    titleReadOnly: 'Wetter ansehen',
    description:
      'Legt fest, ob die App Unwetterwarnungen zeigt und woher das Widget „Wassertemperatur“ seine Werte bezieht.',
    readOnly:
      'Sie können diese Einstellungen ansehen, aber nicht ändern. Dafür fehlt das Recht „Wetter-Einstellungen der App bearbeiten“.',
    interfaceTitle: 'Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap)',
    interfaceText: 'Sie wird im Mainserver gepflegt.',
    areas: 'Wetter-Bereiche',
    conflictTitle: 'Die Wetter-Einstellungen wurden inzwischen an anderer Stelle geändert',
    alerts: {
      tab: 'Unwetterwarnungen',
      description: 'Legen Sie fest, ob die App amtliche Unwetterwarnungen oben auf der Wetter-Seite zeigt.',
      label: 'Unwetterwarnungen anzeigen',
      help: 'Zeigt amtliche Warnungen von OpenWeatherMap oben auf der Wetter-Seite.',
      helpOff: 'Ausgeschaltet zeigt die App keine Warnungen.',
      notSetDefault: 'Ohne Angabe gilt: keine Warnungen.',
      notSetAction: 'Erst das Einschalten oder Ausschalten legt den Wert fest.',
    },
    water: {
      tab: 'Wassertemperatur',
      description:
        'Legen Sie fest, woher das Widget „Wassertemperatur“ seine Werte bezieht. Ob und wo das Widget erscheint, wird in der Startseiten-Verwaltung der App festgelegt.',
      url: 'Adresse des Messdienstes',
      urlHelp: 'Muss mit https:// beginnen. Leer lassen entfernt Adresse und Zugangsschlüssel.',
      urlScheme:
        'Die Adresse muss mit https:// beginnen, zum Beispiel https://messdienst.example.org/wasser.',
      urlCredentials: 'Die Adresse darf keinen Benutzernamen und kein Passwort enthalten.',
      urlCharacters:
        'Die Adresse darf keine Leerzeichen, Steuerzeichen oder umgekehrten Schrägstriche (\\) enthalten.',
      urlLength: 'Die Adresse darf höchstens 2048 Zeichen lang sein.',
      secret: 'Zugangsschlüssel (optional)',
      secretName: 'Zugangsschlüssel',
      secretHelp:
        'Nur nötig, wenn der Messdienst einen Schlüssel verlangt. Vor dem Speichern prüft das Studio Adresse und Schlüssel beim Messdienst. Der Schlüssel wird nie angezeigt.',
      secretSet: 'Hinterlegt',
      secretMissing: 'Nicht hinterlegt',
      secretSetInline: 'hinterlegt',
      secretMissingInline: 'nicht hinterlegt',
      secretReplacing: 'Wird beim Speichern ersetzt',
      secretRemoving: 'Wird beim Speichern entfernt',
      replace: 'Schlüssel ersetzen',
      add: 'Schlüssel hinterlegen',
      cancelReplace: 'Ersetzen abbrechen',
      remove: 'Schlüssel entfernen',
      cancelRemove: 'Entfernen abbrechen',
      newSecret: 'Neuer Zugangsschlüssel',
      show: 'Anzeigen',
      hide: 'Verbergen',
      secretEmpty: 'Bitte einen Schlüssel eingeben.',
      secretLength: 'Der Schlüssel darf höchstens 1024 Zeichen lang sein.',
      secretControl: 'Der Schlüssel darf keine Zeilenumbrüche oder Steuerzeichen enthalten.',
      secretCharacters:
        'Der Schlüssel darf nur Buchstaben ohne Umlaute, Ziffern und Satzzeichen enthalten; Leerzeichen nur innerhalb.',
      addressChanged:
        'Die Adresse wurde inzwischen an anderer Stelle geändert. Laden Sie die Seite neu und geben Sie den Schlüssel für die aktuelle Adresse ein.',
      secretUnreadable:
        'Der hinterlegte Schlüssel ist nicht lesbar. Die Adresse lässt sich erst ändern oder leeren, wenn der Schlüssel im Mainserver korrigiert ist.',
      addressNeedsNewSecret:
        'Die Adresse wurde geändert. Geben Sie einen neuen Schlüssel ein oder entfernen Sie den Schlüssel. Der bisherige Schlüssel wird nicht an eine andere Adresse gesendet.',
      notSecretTitle: 'Der Schlüssel ist nicht geheim',
      notSecretText:
        'Er wird mit der App-Konfiguration an alle App-Installationen ausgeliefert. Nur Schlüssel verwenden, die ausschließlich Lesezugriff auf den Messdienst geben.',
      removeTitle: 'Zugangsschlüssel entfernen?',
      removeText:
        'Nach dem Speichern sendet die App keinen Schlüssel mehr an den Messdienst. Verlangt der Dienst einen Schlüssel, zeigt das Widget „Wassertemperatur“ keine Werte mehr.',
      removeCancel: 'Abbrechen',
      conflictSecretMine: 'wird ersetzt',
      conflictSecretRemove: 'wird entfernt',
      conflictSecretMainserver: '{{state}}, möglicherweise geändert (der Wert wird nie angezeigt)',
      conflictSecretHelp: 'Meinen neuen Schlüssel speichern oder den im Mainserver behalten',
    },
  },
  places: appConfigurationPlacesDEResources,
} as const;
