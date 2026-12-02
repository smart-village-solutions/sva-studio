export const administrationTranslationsDe = {
  templateRequired: 'Für diese Seite wird eine vorhandene gültige SSF-Vorlage benötigt.',
  newLanguageContent: 'Pflichttexte der neuen Sprache',
  newLanguageContentHint:
    'Die neue Sprache benötigt vollständige Ausgangstexte. Nach dem Speichern bearbeitest du diese unter Standardinhalte.',

  pages: {
    'organisation-keys': 'Organisationsschlüssel',
    'access-transfers': 'Aufzeichnungszugriff übertragen',

    overview: 'Übersicht',
    appearance: 'Erscheinungsbild und Inhalte',
    languages: 'Sprachen',
    recordings: 'Aufzeichnungen',
    feedback: 'Feedback',
    'installation-overview': 'Installationsübersicht',
    'default-configuration': 'Standardkonfiguration',
    'default-content': 'Standardinhalte',
  },
  descriptions: {
    overview:
      'Gespeicherte Einstellungen für dieses Amt. Wählen Sie den Bereich, den Sie prüfen möchten.',
    appearance: 'Logo und Texte für Mitarbeitende und Gäste pflegen.',
    languages:
      'Mitarbeitersprache und angebotene Gastsprachen konfigurieren. Dies ändert keine installierten Übersetzungsmodelle.',
    recordings: 'Aufnahmeeinstellungen, Aufbewahrung und Einwilligungstexte pflegen.',
    feedback: 'Bestehende Feedbackformulare für Mitarbeitende und Gäste bearbeiten.',
    'installation-overview': 'Gespeicherte Installationswerte und Mandantenvorgaben.',
    'default-configuration': 'Sprachen und Aufnahmevorgaben für Mandanten konfigurieren.',
    'default-content':
      'Installationsinhalte und die Inhaltsvorlage für Mandanten getrennt pflegen.',
  },
  sections: {
    appearance: 'Erscheinungsbild',
    staff: 'Mitarbeitende',
    guests: 'Gäste',
    settings: 'Einstellungen',
    retention: 'Aufbewahrung und Technik',
    wording: 'Einwilligungen und Freigaben',
    languages: 'Sprachen',
    feedback: 'Feedback',
  },
  languageVersion: 'Sprachfassung',
  staffLanguage: 'Sprache der Mitarbeitenden',
  languageDetails: 'Namen und Icon der Gastsprache',
  viewTemplate: 'Vorlage ansehen',
  templatePreview:
    'Diese Gastsprache ist im Amt nicht ausgewählt. Angezeigt werden die Inhalte der Vorlage.',
  finishEditing:
    'Speichern oder verwerfen Sie Ihre Änderungen, bevor Sie einen anderen Bereich öffnen.',
  guestLinks: { appearance: 'Begrüßung ansehen', feedback: 'Fragebogen ansehen' },
  recordingAccess: 'Schlüssel und Aufzeichnungszugriff',
  applicableRetention: 'Wirksame Frist und Vorlage',
  retentionDraft: 'Entwurf (Stunden)',
  retentionAfterReset: 'Bei Rückkehr zur Vorlage (Stunden)',
  overviewLinks: {
    appearance: 'Inhalte ansehen',
    languages: 'Sprachangebot ansehen',
    recordings: 'Aufzeichnungsregeln ansehen',
    feedback: 'Fragebögen ansehen',
  },
  unfinishedLanguage: 'Neue Sprachfassung ohne Sprachcode',
  recordingWording: 'Texte zu Aufnahmebeginn und Wiederaufnahme',
  conflict:
    'Die gespeicherte Konfiguration wurde zwischenzeitlich geändert. Dein Entwurf bleibt erhalten. Prüfe die Änderungen oder lade den aktuellen Stand neu.',
  reloadDiscard: 'Entwurf verwerfen und aktuellen Stand laden',
  configuredRecording: 'Aufnahmen konfiguriert',
  enabled: 'Aktiviert',
  disabled: 'Deaktiviert',
  open: 'Öffnen',
} as const;
