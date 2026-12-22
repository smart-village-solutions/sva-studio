import {
  createToursAssignmentsTranslations,
  createToursYearCalendarTranslations,
} from './plugin.translations.shared.scheduling.js';

export const wasteManagementPluginTranslationsDEToursDetails = {
  annualTransfer: {
    open: 'Tourensatz ins Folgejahr übernehmen',
    title: 'Jahresplanung ins Folgejahr übernehmen',
    description: 'Wählen Sie das Quelljahr. Das direkte Folgejahr wird automatisch festgelegt.',
    sourceYear: 'Quelljahr',
    targetYear: 'Unveränderliches Folgejahr: {{year}}',
    loadPreview: 'Vorschau erstellen',
    refreshPreview: 'Vorschau aktualisieren',
    review: 'Auswahl prüfen',
    confirm: 'Als Entwurf übernehmen',
    back: 'Zurück',
    cancel: 'Abbrechen',
    close: 'Schließen',
    loading: 'Vorschau wird erstellt…',
    creating: 'Tourensatz wird angelegt…',
    transferable: 'Wird übernommen',
    alreadyEffective: 'Gilt bereits im Folgejahr',
    blocked: 'Prüfung erforderlich',
    selectTour: 'Tour {{name}} übernehmen',
    acknowledgeConflict: 'Mögliche parallele Planung für {{name}} geprüft und bestätigt',
    replacementDate: 'Ersatzdatum für {{name}} im Zieljahr {{year}}',
    summaryDetailed:
      '{{transferable}} übernehmbar, {{alreadyEffective}} gelten bereits, {{blocked}} blockiert. Ausgewählt: {{selected}} Touren mit {{relationships}} Beziehungen; {{excluded}} Daten außerhalb des Quelljahres werden ausgeschlossen.',
    recurrence: 'Turnus: {{value}}',
    firstTargetDate: 'Erster Termin im Folgejahr: {{date}}',
    overrideFirstTargetDate: 'Abweichender erster regulärer Termin für {{name}}',
    overrideFirstTargetDateHint:
      'Leer lassen, um den bisherigen Turnus fortzusetzen. Die Vorschau zeigt den berechneten Termin.',
    tourCounts:
      'Abfallarten: {{wasteFractions}}, konkrete Tourtermine: {{customDates}}, Abholpunkte: {{locations}}, ortsbezogene Termine: {{pickupDates}}, Einsätze: {{assignments}}, Verschiebungen: {{shifts}}, ausgeschlossen: {{excluded}}',
    period: 'Gültigkeitszeitraum: {{source}} → {{target}}',
    dateExample: '{{source}} → {{target}}',
    conflicts: 'Mögliche parallele Planung',
    conflictDetails: 'Ausschlaggebende Merkmale: {{features}}',
    conflictFeatures: {
      'waste-fractions': 'gleiche Abfallarten',
      locations: 'gleiche Abholpunkte',
      cadence: 'gleicher Tagesabstand',
      date: 'gemeinsamer Termin',
      'stable-target-id': 'bereits vorhandenes Ziel derselben Quelltour',
    },
    alreadyEffectiveReason: 'Diese Tour wirkt bereits im Folgejahr und wird nicht dupliziert.',
    blockedReasons: {
      invalidPlanningData:
        'Die Planungsdaten sind unvollständig oder ungültig und müssen zuerst an der Quelltour korrigiert werden.',
      replacementDateRequired:
        'Mindestens ein Kalenderdatum benötigt ein ausdrückliches Ersatzdatum im Folgejahr.',
      targetDateCollision:
        'Mehrere Quelldaten würden auf dasselbe Zieldatum fallen. Legen Sie eindeutige Ersatzdaten fest.',
      targetIdentityConflict:
        'Ein bereits vorhandenes Ziel derselben Quelltour weicht fachlich ab und wird nicht überschrieben.',
      unknown:
        'Die Tour kann nicht sicher übernommen werden. Prüfen Sie die Planungsdaten der Quelltour.',
    },
    replacementValidityStart:
      'Ersatzdatum für den Gültigkeitsbeginn von {{name}} im Zieljahr {{year}}',
    replacementValidityEnd: 'Ersatzdatum für das Gültigkeitsende von {{name}} im Zieljahr {{year}}',
    noTours: 'Für dieses Quelljahr wurden keine relevanten Touren gefunden.',
    previewError: 'Die Vorschau konnte nicht erstellt werden.',
    createError: 'Der Tourensatz konnte nicht angelegt werden.',
    stale: 'Die Planung hat sich geändert. Bitte prüfen Sie die aktualisierte Vorschau erneut.',
    result:
      '{{created}} Touren wurden als Entwurf für {{year}} angelegt; {{existing}} bereits identische Touren wurden wiederverwendet.',
    showResult: 'Tourentwürfe im Folgejahr anzeigen',
    steps: 'Schritt {{current}} von 3',
    weekdays: {
      sunday: 'Sonntag',
      monday: 'Montag',
      tuesday: 'Dienstag',
      wednesday: 'Mittwoch',
      thursday: 'Donnerstag',
      friday: 'Freitag',
      saturday: 'Samstag',
    },
  },
  shiftDetails: {
    open: '{{count}} Verschiebungen für {{name}} anzeigen',
    title: 'Verschiebungen: {{name}}',
    description: '{{value}} Verschiebungen für diese Tour.',
    dateChange: '{{originalDate}} → {{actualDate}}',
    holidays: 'Feiertag: {{value}}',
    reasonKey: 'Grundschlüssel: {{value}}',
    close: 'Schließen',
    sources: {
      tour: 'Tourspezifische Verschiebung',
      global: 'Globale Verschiebung',
      holiday: 'Berechnete Feiertagsverschiebung',
    },
  },
  recurrence: {
    weekly: 'Wöchentlich',
    biweekly: 'Zweiwöchentlich',
    fourweekly: 'Vierwöchentlich',
    yearly: 'Jährlich',
    onDemand: 'Bedarfsabhängig',
    custom: 'Individuell',
  },
  customDates: {
    title: 'Individuelle Termine',
    description:
      'Wählen Sie Termine im Jahreskalender aus. Kommentare, Abholpunkte und Hinweise pflegen Sie anschließend direkt je Termin in der Liste.',
    empty: 'Es sind noch keine individuellen Termine ausgewählt.',
    commentHint: 'Optionaler Kommentar für diesen Einzeltermin',
    actions: {
      close: 'Schließen',
      clearLocation: 'Abholpunktauswahl aufheben',
      openPicker: 'Tage im Kalender auswählen',
      apply: 'Auswahl übernehmen',
      removeDate: 'Tag entfernen',
      addAssignment: 'Abholpunkt zuweisen',
      removeAssignment: 'Zuordnung entfernen',
      editAssignments: 'Termin bearbeiten',
      closeAssignments: 'Bearbeitung schließen',
    },
    fields: {
      date: 'Termin',
      comment: 'Kommentar',
      commentPlaceholder: 'z. B. Sonderabholung wegen Veranstaltung',
      assignments: 'Abholpunkte',
      location: 'Abholpunkt',
      locationPlaceholder: 'Vorhandenen Abholpunkt auswählen',
      locationSearchPlaceholder: 'Abholpunkt suchen',
      locationSearchEmpty: 'Kein passender Abholpunkt gefunden.',
      note: 'Hinweis',
      notePlaceholder: 'z. B. 14:00-16:30 Uhr am Rathausplatz',
      actions: 'Aktionen',
    },
    assignmentSection: {
      title: 'Abholpunkte für diesen Termin',
      description:
        'Ordnen Sie diesem Einzeltermin einen oder mehrere vorhandene Abholpunkte samt Hinweis zu.',
      empty: 'Für diesen Termin sind noch keine Abholpunkte hinterlegt.',
      summaryEmpty: 'Noch keine Abholpunkte',
      summaryCount: '{{value}} Abholpunkte hinterlegt',
      summaryHintEmpty: 'Öffnen Sie den Termin, um die passenden Stationen zu pflegen.',
      summaryHintReady:
        'Öffnen Sie den Termin, um vorhandene Zuordnungen zu prüfen oder zu ändern.',
    },
    messages: {
      duplicateLocation: 'Dieser Abholpunkt ist für den ausgewählten Termin bereits vorhanden.',
    },
    dialog: {
      title: 'Einzeltermine auswählen',
      description:
        'Klicken Sie im Jahreskalender einzelne Tage an oder ab, um individuelle Termine für diese Tour festzulegen.',
      removeTitle: 'Einzeltermin entfernen',
      removeDescription:
        'Der Termin {{value}} wird zusammen mit allen zugehörigen Abholpunkt-Zuordnungen aus dem Entwurf entfernt.',
      removeAssignmentTitle: 'Abholpunkt-Zuordnung entfernen',
      removeAssignmentDescription:
        'Die Zuordnung „{{location}}“ für den Termin {{date}} wird samt Hinweis aus dem Entwurf entfernt.',
      removeAssignmentUnknownLocation: 'Noch nicht ausgewählter Abholpunkt',
      removeConfirm: 'Entfernen',
      removeCancel: 'Abbrechen',
    },
    meta: {
      selectedCount: '{{value}} ausgewählte Tage',
      selectedSummary: '{{value}} Termine hinterlegt',
    },
  },
  assignments: createToursAssignmentsTranslations({
    title: 'Tour-Zuordnung',
    discard: {
      title: 'Änderungen verwerfen?',
      description:
        'Wenn Sie die Zuordnung verlassen, gehen Ihre ungespeicherten Änderungen verloren.',
      keepEditing: 'Weiter bearbeiten',
      discardAndReturn: 'Verwerfen und zurück',
    },
    actions: {
      backToList: 'Zurück zur Tourenliste',
      resetFilters: 'Filter zurücksetzen',
      cancel: 'Abbrechen',
      save: 'Änderungen speichern',
      saving: 'Speichert…',
    },
    workspace: {
      availableTitle: 'Abholpunkte der Tour',
      selectedCount: '{{value}} ausgewählt',
      visibleCount: '{{value}} Treffer',
      hiddenSelectedCount: '{{value}} außerhalb des Filters ausgewählt',
      noLocations: 'Keine Abholpunkte passen auf die aktuellen Filter.',
      tableLabel: 'Abholpunkte der Tour',
      tableCaption: 'Sortierbare Abholpunkte für die Tour-Zuordnung',
      searchPlaceholder: 'Ort oder Straße suchen',
      includeMatchingOtherTours:
        'Abholpunkte mit Zuordnung zu einer anderen Tour derselben Abfallart im selben Kalenderjahr einblenden',
      selectLocation: 'Abholpunkt {{value}} auswählen',
    },
    messages: {
      createSuccess: 'Die Abfall-Tour-Zuordnung wurde angelegt.',
      updateSuccess: 'Die Abfall-Tour-Zuordnung wurde aktualisiert.',
      saveError: 'Die Abfall-Tour-Zuordnung konnte nicht gespeichert werden.',
      saveForbidden: 'Für das Speichern von Abfall-Tour-Zuordnungen fehlt die Berechtigung.',
    },
  }),
  yearCalendar: createToursYearCalendarTranslations({
    title: 'Jahreskalender',
    description: 'Zeigt die geplanten Termine für {{value}} inklusive bekannter Verschiebungen.',
    descriptionFallback: 'Zeigt die geplanten Termine inklusive bekannter Verschiebungen.',
    actions: {
      chooseOccurrence: 'Abfuhr am {{date}} auswählen',
      editCancellation: 'Ausfall am {{date}} der Tour {{name}} bearbeiten',
      changeOccurrence: 'Termin {{date}} der Tour {{name}} ändern',
 open: 'Jahreskalender', previousYear: 'Vorjahr', nextYear: 'Folgejahr' },
    meta: {
      originalOccurrence: 'Ursprünglicher Termin: {{date}}',
      chooseOrigin: 'Wählen Sie die Abholung anhand ihres ursprünglichen Termins.',
      loading: 'Termine werden geladen …',
      outsideValidity: 'Außerhalb des Gültigkeitszeitraums.',
      unavailable: 'Termine können derzeit nicht berechnet werden.',
      partial: 'Die Terminübersicht ist möglicherweise unvollständig.',
      missingStartDate: 'Für die regelmäßige Tour fehlt das Startdatum.',
      unresolvedRecurrence: 'Der hinterlegte Abholrhythmus kann derzeit nicht ausgewertet werden.',
      invalidDates:
        'Die Terminangaben enthalten ungültige Datumswerte oder einen ungültigen Zeitraum.',
      incompleteHolidayRule:
        'Für betroffene Termine ist die Feiertagsregelung noch nicht vollständig festgelegt.',
      loadError: 'Die Planungsdaten konnten nicht geladen werden.',
      noDatesInMonth: 'Keine berechneten Termine in diesem Monat.',
      year: 'Jahr {{value}}',
      dateListTitle: 'Geplante Termine',
      noDates: 'Keine berechneten Termine in diesem Jahr.',
      shiftedReplacementFor: 'Ersatztermin für {{value}}',
    },
  }),
  messages: {
    loading: 'Touren werden geladen.',
    loadError: 'Die Abfall-Touren konnten nicht geladen werden.',
    loadForbidden: 'Für die Abfall-Touren fehlt die Berechtigung.',
    emptyTitle: 'Keine Touren gefunden',
    emptyBody: 'Passen Sie die Filter an oder hinterlegen Sie Touren in der Abfall-Datenquelle.',
    createSuccess: 'Die Abfall-Tour wurde angelegt.',
    updateSuccess: 'Die Abfall-Tour wurde aktualisiert.',
    validityUpdateSuccess: 'Der Gültigkeitszeitraum von {{value}} Touren wurde aktualisiert.',
    validityUpdateError: 'Die Gültigkeitszeiträume konnten nicht aktualisiert werden.',
    statusBulkUpdateSuccess: 'Der Status von {{value}} Touren wurde aktualisiert.',
    statusBulkUpdateError: 'Der Status der ausgewählten Touren konnte nicht aktualisiert werden.',
    duplicateHint:
      'Alle Abholpunkt-Zuordnungen, Einzeltermine und tourbezogenen Datumsverschiebungen werden nach dem Speichern übernommen. Für die Zuordnungen gilt der Zeitraum der neuen Tour.',
    assignmentIncomplete:
      'Bitte hinterlegen Sie für jede Termin-Ort-Zuordnung sowohl einen Abholpunkt als auch einen Hinweis.',
    saveSchedulingBeforeShift:
      'Speichern Sie zuerst die geänderte Terminlogik, bevor Sie einen Ausweichtermin anlegen.',
    deleteSuccess: 'Die Abfall-Tour wurde gelöscht.',
    deletePartialSuccess: '{{count}} von {{total}} Abfall-Touren wurden gelöscht.',
    saveError: 'Die Abfall-Tour konnte nicht gespeichert werden.',
    saveForbidden: 'Für das Speichern von Abfall-Touren fehlt die Berechtigung.',
    deleteError: 'Die Abfall-Tour konnte nicht gelöscht werden.',
    deleteForbidden: 'Für das Löschen von Abfall-Touren fehlt die Berechtigung.',
    deleteConflict: 'Die Abfall-Tour kann wegen bestehender Zuordnungen nicht gelöscht werden.',
    refreshAfterDeleteError:
      'Mindestens eine Abfall-Tour wurde gelöscht, aber die Übersicht konnte nicht aktualisiert werden. Bitte laden Sie die Seite neu.',
  },
} as const;
