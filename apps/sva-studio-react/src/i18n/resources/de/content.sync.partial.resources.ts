export const contentDESync = {
  limitReached: 'Liste unvollständig · Abgleichgrenze erreicht',
  invalidRows: 'Übersprungene ungültige Datensätze: {{count}}.',
  firstPagesSaved: 'Die neuesten Inhalte wurden geladen. Weitere Inhalte werden abgeglichen.',
  noAvailableResults: 'Im verfügbaren Teilstand gibt es derzeit keine Treffer.',
  refresh: 'Aktualisieren',
  refreshing: 'Synchronisiert ...',
  running: 'Die Mainserver-Inhalte werden gerade im Hintergrund synchronisiert.',
  partial:
    'Die Liste ist unvollständig. Sortierung, Filter und Anzahl beziehen sich nur auf die bereits lokal verfügbaren Inhalte.',
  runningWithSnapshot:
    'Die Mainserver-Inhalte werden gerade im Hintergrund synchronisiert. Angezeigt wird der letzte erfolgreiche Stand von {{value}}.',
  stale:
    'Die angezeigten Mainserver-Inhalte stammen aus dem letzten erfolgreichen Abgleich von {{value}}. Ein Hintergrundabgleich wurde angestoßen.',
  staleWithError:
    'Die angezeigten Inhalte stammen aus dem letzten erfolgreichen Abgleich von {{value}}. {{reason}}',
  sourceUnreachable:
    'Der Mainserver war beim Abgleich nicht erreichbar. Versuche es über „Aktualisieren“ erneut.',
  sourceResponseFailed:
    'Der Mainserver hat beim Abgleich keine verwendbare Antwort geliefert. Versuche es über „Aktualisieren“ erneut.',
  superseded:
    'Ein neuerer Abgleich hat diesen Lauf abgelöst. Aktualisiere die Liste, um den aktuellen Stand abzurufen.',
  refreshFailed:
    'Der Mainserver-Abgleich konnte nicht abgeschlossen werden. Versuche es über „Aktualisieren“ erneut.',
  credentialsRequired: 'Für den Abgleich fehlt ein gültiger Mainserver-Zugang.',
  configurationRequired:
    'Der Mainserver-Abgleich benötigt eine gültige Schnittstellenkonfiguration. Wende dich an die Administration.',
  runReference: 'Abgleichreferenz für den Support {{reference}}',
  requestReference: 'Anfragereferenz für den Support {{reference}}',
};

export const contentDEList = {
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
};
