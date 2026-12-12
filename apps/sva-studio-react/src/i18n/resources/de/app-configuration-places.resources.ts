/**
 * Texts of the places page under App › Module (#2190). Labels and help texts follow the Figma page
 * „App · Orte“ (frames 01–04); texts without a frame are ours and listed as open questions in the PR.
 */
export const appConfigurationPlacesDEResources = {
  title: 'Orte',
  titleReadOnly: 'Orte ansehen',
  description: 'Legt fest, wie die App Öffnungszeiten in der Ortsansicht darstellt.',
  readOnly:
    'Sie können diese Einstellungen ansehen, aber nicht ändern. Dafür fehlt das Recht „Orte-Einstellungen der App bearbeiten“.',
  conflictTitle: 'Die Orte-Einstellungen wurden inzwischen an anderer Stelle geändert',
  openingTimes: {
    title: 'Öffnungszeiten',
    description: 'Legen Sie fest, wie die App Öffnungszeiten in der Ortsansicht eines Orts darstellt.',
  },
  notSetAction: 'Erst das Umschalten legt den Wert fest.',
  notEvaluatedByAppVersion: 'Wird von dieser App-Version nicht ausgewertet.',
  null: 'In der Datei steht kein Wert (null).',
  nullInline: 'kein Wert (null)',
  openStatus: {
    label: 'Status „Geöffnet / Geschlossen“ anzeigen',
    help: 'Zeigt in der Ortsansicht, ob der Ort gerade geöffnet ist. Die Öffnungszeiten selbst bleiben immer sichtbar.',
    notSetDefault: 'Ohne Angabe gilt: Status wird angezeigt.',
    nullDefault: 'Die App blendet den Status dann aus.',
  },
  groupOpeningTimes: {
    label: 'Gleiche Öffnungszeiten zusammenfassen',
    help: 'Fasst Wochentage mit gleichen Zeiten zu einer Zeile zusammen, z. B. „Mo–Fr 9:00–17:00“.',
    helpOff: 'Ausgeschaltet steht jeder Tag einzeln.',
    notSetDefault: 'Ohne Angabe gilt: zusammengefasst.',
    nullDefault: 'Die App fasst dann zusammen.',
  },
};
