export const cockpitCardsHistoryTranslations = {
  de: {
    loading: 'Historie wird geladen.',
    error: 'Historie konnte nicht geladen werden.',
    empty: 'Noch keine Historie verfügbar.',
    createHint: 'Speichere die Kachel, bevor die Historie verfügbar ist.',
    sourceNotice:
      'Diese Historie enthält ausschließlich Änderungen, die über das Studio ausgeführt wurden.',
    emptySummary: 'Keine weiteren Änderungsdetails.',
    tableLabel: 'Kachelhistorie',
    columns: {
      time: 'Zeitpunkt',
      action: 'Aktion',
      actor: 'Bearbeitet von',
      summary: 'Zusammenfassung',
    },
    actions: { created: 'Angelegt', updated: 'Aktualisiert', statusChanged: 'Status geändert' },
  },
  en: {
    loading: 'Loading history.',
    error: 'Could not load history.',
    empty: 'No history available yet.',
    createHint: 'Save the cockpit card before history becomes available.',
    sourceNotice: 'This history only contains changes made through Studio.',
    emptySummary: 'No further change details.',
    tableLabel: 'Cockpit card history',
    columns: {
      time: 'Time',
      action: 'Action',
      actor: 'Actor',
      summary: 'Summary',
    },
    actions: { created: 'Created', updated: 'Updated', statusChanged: 'Status changed' },
  },
} as const;
