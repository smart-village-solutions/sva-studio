export const publicWasteDE = {
  calendar: {
    title: 'Abfallkalender',
    loading: 'Abfallkalender wird geladen.',
  },
  pdf: {
    action: 'PDF / Druckversion',
    downloadYear: 'PDF für {{year}} herunterladen',
    downloadingYear: 'PDF für {{year}} wird erstellt…',
    noYears: 'Für die aktuelle Auswahl sind keine PDF-Kalender verfügbar.',
  },
  calendarExport: {
    action: 'Kalender exportieren',
    reminders: 'Kalendererinnerungen',
    reminderNumber: '{{number}}. Erinnerung',
    leadDays: 'Vorlauf',
    time: 'Uhrzeit',
    collectionDay: 'Am Tag der Abholung',
    oneDayBefore: '1 Tag vorher',
    daysBefore: '{{days}} Tage vorher',
    invalidTime: 'Bitte geben Sie eine gültige Uhrzeit ein.',
    download: 'ICS-Datei herunterladen',
    hint: 'Ihre Kalender-App erinnert Sie zu den gewählten Zeiten (deutsche Ortszeit).',
    noReminders: 'Der Export enthält die aktiven Abholtermine ohne zusätzliche Erinnerungen.',
    partialSupport: 'Für die aktuelle Auswahl sind nicht für alle Fraktionen Kalender-Erinnerungen verfügbar. Der Export enthält daher keine Alarme.',
  },
  selection: {
    back: 'Zurück',
    fractionsWithEmailReminder:
      'Diese Auswahl steuert Liste, Kalenderexport, PDF/Druckversion und E-Mail-Erinnerung gemeinsam.',
    fractionsWithoutEmailReminder:
      'Diese Auswahl steuert Liste, Kalenderexport und PDF/Druckversion gemeinsam.',
  },
  errors: {
    boundRegionUnavailable:
      'Die angegebene Region ist ungültig oder für den öffentlichen Abfallkalender nicht verfügbar.',
    loadFailed: 'Die öffentlichen Abfallkalender-Daten konnten nicht geladen werden.',
  },
  reminder: {
    action: 'E-Mail-Erinnerung',
    description: 'Wählen Sie, wann Sie per E-Mail an die Abholung erinnert werden möchten.',
    sendTime: 'Die Uhrzeiten gelten in deutscher Ortszeit.',
    email: 'E-Mail-Adresse',
    consentFallback: 'Ich stimme der Verarbeitung meiner Daten zu.',
    privacy: 'Datenschutzerklärung',
    unsupported:
      'Für die aktuelle Auswahl sind nicht für alle Abfallarten E-Mail-Erinnerungen verfügbar. Passen Sie die Auswahl an.',
    submit: 'E-Mail-Erinnerung anfordern',
    submitting: 'Wird angefordert…',
    unavailable: 'Der E-Mail-Erinnerungsdienst ist derzeit nicht verfügbar.',
    invalidInput:
      'Bitte geben Sie eine gültige E-Mail-Adresse ein und bestätigen Sie die Datenschutz-Einwilligung.',
    requestFailed: 'Die Erinnerung konnte nicht angefordert werden.',
  },
};
