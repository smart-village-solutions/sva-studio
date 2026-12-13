import { createWasteManagementSettingsTranslations } from './plugin.translations.shared.sections.js';

export const wasteManagementPluginTranslationsDESettings =
  createWasteManagementSettingsTranslations({
    common: {
      actions: 'Aktionen',
    },
    technical: {
      title: 'Bereitstellung',
      description:
        'Die Abfalldatenbank wird automatisch für diese Instanz bereitgestellt und verwaltet.',
    },
    fields: {
      projectUrl: 'Projekt-URL',
      schemaName: 'Schema',
      databaseUrl: 'Datenbank-URL',
      serviceRoleKey: 'Service-Role-Key',
      enabled: 'Datenquelle aktivieren',
      selectedInterface: 'Schnittstelle',
      selectedInterfacePlaceholder: 'Schnittstelle auswählen',
      calendarWebUrl: 'Link zur Webversion',
      calendarEmbedCode: 'Einbettungscode',
      holidayStateCode: 'Bundesland für Feiertage',
      holidayStateCodePlaceholder: 'Bundesland auswählen',
      customRecurrenceName: 'Name',
      customRecurrenceDescription: 'Beschreibung',
      customRecurrenceIntervalDays: 'Abstand in Tagen',
      customRecurrenceFallback: 'Fallback beim Löschen',
      disruptionLocationEnabled: 'Hinweise für meine Straße aktivieren',
      disruptionAllLocationsEnabled: 'Hinweise für alle Straßen aktivieren',
    },
    meta: {
      provisioningStatus_not_configured: 'Nicht eingerichtet',
      provisioningStatus_provisioning: 'Wird bereitgestellt',
      provisioningStatus_ready: 'Bereit',
      provisioningStatus_failed: 'Fehlgeschlagen',
      provisioningStatus_disabled: 'Deaktiviert',
      visibleStatus: 'Status: {{value}}',
      databaseUrlConfigured: 'Datenbank-URL hinterlegt: {{value}}',
      serviceRoleKeyConfigured: 'Service-Key hinterlegt: {{value}}',
      lastCheckedAt: 'Letzter Check: {{value}}',
      databaseUrlConfiguredLabel: 'Datenbank-URL',
      serviceRoleKeyConfiguredLabel: 'Service-Key',
      lastCheckedAtLabel: 'Letzter Check',
      selectedInterfaceLabel: 'Gewählte Schnittstelle',
      selectedInterfaceEmpty: 'Nicht ausgewählt',
      holidayStateCodeLabel: 'Feiertags-Bundesland',
      holidayStateCodeEmpty: 'Nicht gesetzt',
      lastHolidaySyncStatusLabel: 'Letzter Feiertagssync',
      lastHolidaySyncStatusEmpty: 'Noch nicht ausgeführt',
      lastSuccessfulHolidaySyncAtLabel: 'Letzter erfolgreicher Abgleich',
      holidaySyncSuccess: 'Erfolgreich',
      holidaySyncPartialSuccess: 'Teilweise erfolgreich',
      holidaySyncFailed: 'Fehlgeschlagen',
      customRecurrenceIntervalDays: 'Alle {{value}} Tage',
      provisioningUpdatedAtLabel: 'Zuletzt aktualisiert',
      provisioningErrorCodeLabel: 'Fehlercode',
      provisioningErrorCodeEmpty: 'Kein Fehler',
    },
    actions: {
      save: 'Einstellungen speichern',
      copyCalendarEmbedCode: 'Code kopieren',
      saving: 'Speichert…',
      saved: 'Gespeichert',
      cancel: 'Abbrechen',
      runHolidaySync: 'Feiertage neu synchronisieren',
      runningHolidaySync: 'Synchronisiert Feiertage…',
      addCustomRecurrence: 'Abstand hinzufügen',
      editCustomRecurrence: 'Bearbeiten',
      deleteCustomRecurrence: 'Löschen',
      saveCustomRecurrence: 'Abstand übernehmen',
      retryProvisioning: 'Bereitstellung erneut starten',
      retryingProvisioning: 'Wird erneut gestartet…',
    },
    messages: {
      loading: 'Einstellungen werden geladen.',
      loadError: 'Die Abfall-Einstellungen konnten nicht geladen werden.',
      loadForbidden: 'Für die Abfall-Einstellungen fehlt die Berechtigung.',
      saveSuccess: 'Die Abfall-Einstellungen wurden gespeichert und serverseitig geprüft.',
      saveSuccessWithHolidaySync:
        'Die Abfall-Einstellungen wurden gespeichert. Feiertagssync: {{status}}.',
      saveError: 'Die Abfall-Einstellungen konnten nicht gespeichert werden.',
      saveForbidden: 'Für das Speichern der Abfall-Einstellungen fehlt die Berechtigung.',
      holidaySyncSuccess: 'Feiertagssync abgeschlossen: {{status}}.',
      holidaySyncError: 'Die Feiertage konnten nicht neu synchronisiert werden.',
      holidaySyncForbidden: 'Für das erneute Synchronisieren der Feiertage fehlt die Berechtigung.',
      interfaceSelectionTitle: 'Auswahl der Schnittstelle',
      interfaceSelectionDescription:
        'Wählen Sie die Schnittstelle, auf deren Basis das Abfall-Modul arbeiten soll. Die Eignung wird derzeit nicht eingeschränkt.',
      holidayStateTitle: 'Auswahl des Bundeslandes',
      calendarWebUrlDescription:
        'Tragen Sie hier den Link zur öffentlichen Webversion des Abfallkalenders ein. Er wird im Plugin als Verweis ausgegeben.',
      calendarWebUrlTitle: 'Link zur Webversion',
      calendarEmbedCodeCopied: 'Einbettungscode kopiert.',
      calendarEmbedCodeCopyFailed: 'Markieren und kopieren Sie den Einbettungscode im Textfeld.',
      holidayStateDescription:
        'Wählen Sie das Bundesland für die Feiertage aus und speichern Sie die Änderung, um den Feiertagsabgleich für die nächsten zehn Jahre auszulösen.',
      holidayStateOverwriteWarningTitle: 'Bestehende Feiertage überschreiben?',
      holidayStateOverwriteWarningDescription:
        'Für diese Instanz wurden bereits Feiertage importiert. Beim Speichern werden die bestehenden Feiertage überschrieben und mit dem gewählten Bundesland neu aufgebaut.',
      customRecurrencesTitle: 'Eigene Turnusse',
      customRecurrencesDescription:
        'Definieren Sie zusätzliche Abholabstände, die anschließend im Tour-Formular als weitere Turnusoptionen erscheinen.',
      customRecurrencesEmpty: 'Es sind noch keine eigenen Abstände hinterlegt.',
      customRecurrenceCreateTitle: 'Eigenen Abstand anlegen',
      customRecurrenceEditTitle: 'Eigenen Abstand bearbeiten',
      customRecurrenceDeleteTitle: 'Eigenen Abstand löschen',
      customRecurrenceDeleteDescription:
        'Der Abstand {{name}} wird entfernt. Falls zugeordnete Touren existieren, verwendet der Server den gewählten Fallback.',
      customRecurrenceFallbackHint:
        'Optional: Wählen Sie direkt einen Fallback, falls dieser Abstand bereits Touren zugeordnet ist.',
      customRecurrenceFallbackPlaceholder: 'Keinen Fallback vorauswählen',
      noInterfacesAvailable:
        'Es wurden noch keine externen Schnittstellen für diese Instanz hinterlegt.',
      retryProvisioningSuccess: 'Die Bereitstellung wurde erneut gestartet.',
      retryProvisioningError: 'Die Bereitstellung konnte nicht erneut gestartet werden.',
      retryProvisioningForbidden:
        'Für den erneuten Start der Bereitstellung fehlt die Berechtigung.',
      disruptionNotificationsTitle: 'Störungshinweise in der App',
      disruptionNotificationsDescription:
        'Legen Sie fest, welche außerordentlichen Abfallhinweise im nächsten wasteTypes-Abgleich für diesen Mandanten bereitgestellt werden.',
      disruptionLocationHelp:
        'Ermöglicht Hinweise für den ausgewählten Abholpunkt beziehungsweise „Meine Straße“.',
      disruptionAllLocationsHelp:
        'Ermöglicht Hinweise für alle Abholpunkte beziehungsweise „Alle Straßen“.',
      wasteTypesSyncStarted: 'Die Synchronisierung der Abfallarten wurde gestartet.',
      wasteTypesSyncWarning:
        'Die Einstellungen wurden gespeichert, aber wasteTypes konnte nicht mit dem Mainserver synchronisiert werden.',
    },
  });
