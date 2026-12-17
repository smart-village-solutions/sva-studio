/**
 * Texts of the news page under App › Module (#2188). Labels and help follow the Figma page „App ·
 * Nachrichten“ and the spec `add-app-news-configuration`; texts without a source are ours and
 * listed as open questions in the PR.
 */
export const appConfigurationNewsDEResources = {
  title: 'Nachrichten',
  titleReadOnly: 'Nachrichten ansehen',
  description: 'Legt fest, wie die App Nachrichten anzeigt und in welche Bereiche sie gegliedert sind.',
  readOnly:
    'Sie können diese Einstellungen ansehen, aber nicht ändern. Dafür fehlt das Recht „Nachrichten-Einstellungen der App bearbeiten“.',
  areas: 'Nachrichtenbereiche',
  conflictTitle: 'Die Nachrichten-Einstellungen wurden inzwischen an anderer Stelle geändert',
  homeOverrideTitle: 'Eigene Werte auf der Startseite',
  homeOverrideText:
    'Auf der Startseite der App gelten für einen Nachrichtenblock eigene Bereiche oder eine eigene Anzahl. Diese pflegen Sie auf der Seite „Startseite“.',
  display: {
    tab: 'Anzeige',
    description: 'Datum und Anzahl in Nachrichtenlisten und in der Nachricht.',
    listDate: 'Datum in Nachrichtenlisten',
    listDateHelp: 'Auf der Startseite und in der Übersicht.',
    detailDate: 'Datum in der Nachricht',
    detailDateHelp: 'Oben in der geöffneten Nachricht.',
    dateDefault: 'Ohne Angabe gilt: {{example}}.',
    dateNull: 'Die App zeigt das Datum dann unformatiert, zum Beispiel 2026-03-12T14:30:00+01:00.',
    ownFormat: 'Eigenes Format: {{format}} (z. B. {{example}})',
    ownFormatPlain: 'Eigenes Format: {{format}}',
    ownFormatHelp: 'Dieses Format steht schon in der Datei. Es bleibt, bis Sie ein anderes auswählen.',
    // Letters of a date format as the language writes them: day and year (Figma frame 03).
    dayLetter: 'T',
    yearLetter: 'J',
    limit: 'Nachrichten pro Ladevorgang',
    limitUnit: 'Nachrichten',
    limitHelp:
      'So viele Nachrichten lädt die Übersicht auf einmal, weitere beim Scrollen. Gilt nur für die Liste, die über einen Bereich auf der Startseite geöffnet wird. Höchstens 50.',
    limitDefault: 'Ohne Angabe gilt: 15.',
    limitNull: 'Der Standard von 15 greift dann nicht.',
  },
  sections: {
    tab: 'Nachrichtenbereiche',
    description: 'Jeder Bereich erscheint als eigener Block auf der Startseite, in dieser Reihenfolge.',
    missing: 'Die App zeigt einen Bereich „Nachrichten“ mit allen Nachrichten.',
    missingAction: 'Legen Sie Bereiche an, wenn Sie Nachrichten nach Kategorien trennen möchten.',
    addFirst: 'Ersten Bereich anlegen',
    add: 'Bereich hinzufügen',
    limitReached: 'Höchstens {{max}} Bereiche.',
    header: '{{position}} · {{title}} · {{categories}}',
    newSection: 'Neuer Bereich',
    untitled: 'Ohne Überschrift',
    allNews: 'Alle Nachrichten',
    category: 'Kategorie {{name}}',
    categoryCount: '{{count}} Kategorien',
    fields: {
      title: 'Überschrift',
      titleHelp: 'Über dem Block auf der Startseite und als Titel der Übersicht. Höchstens 80 Zeichen.',
      titleDetail: 'Titel in der Nachricht',
      titleDetailHelp: 'Oben in der geöffneten Nachricht und in den Merklisten. Höchstens 80 Zeichen.',
      button: 'Button-Text (optional)',
      buttonHelp: 'Button unter dem Block auf der Startseite. Leer lassen zeigt keinen Button. Höchstens 80 Zeichen.',
      categoryId: 'Kategorie',
      categoryIdHelp: 'Leer lassen zeigt alle Nachrichten.',
      indexCategoryIds: 'Weitere Kategorien für die Übersicht (optional)',
      indexCategoryIdsHelp: 'Mehrere Werte möglich.',
    },
    sameTitles: '{{titles}} (gleiche Überschriften, andere Angaben)',
    up: 'Nach oben',
    down: 'Nach unten',
    remove: 'Bereich entfernen',
    moved: '„{{title}}“ steht jetzt an Position {{position}} von {{count}}.',
    removeLastTitle: 'Letzten Bereich entfernen?',
    removeLastText:
      'Ohne eigenen Bereich zeigt die App wieder ihren Standardbereich „Nachrichten“ mit allen Nachrichten.',
    cancel: 'Abbrechen',
  },
  categories: {
    search: 'Kategorien suchen',
    empty: 'Keine Kategorie gefunden',
    notNews: 'Kategorie mit ID {{id}} (keine Nachrichtenkategorie)',
    byId: 'Kategorie mit ID {{id}}',
    remove: '{{name}} entfernen',
    loading: 'Kategorien werden geladen …',
    loaded: 'Die Kategorien sind geladen.',
    error: 'Die Kategorien konnten nicht geladen werden.',
    errorText: 'Texte und Reihenfolge lassen sich trotzdem bearbeiten. Gewählte Kategorien bleiben erhalten.',
    retry: 'Erneut laden',
  },
  conflict: {
    listHelp:
      'Die Nachrichtenbereiche wurden im Mainserver geändert. Übernehmen Sie diesen Stand; Ihre Änderungen an den Bereichen müssen Sie danach neu vornehmen.',
  },
  errors: {
    titleRequired: 'Bitte eine Überschrift angeben.',
    titleDetailRequired: 'Bitte einen Titel in der Nachricht angeben.',
  },
};
