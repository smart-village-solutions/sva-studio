## ADDED Requirements

### Requirement: Seite „Mängelmelder / SUE“ in einem eigenen Plugin

Das Studio MUST die Seite `/app-configuration/modules/defect-reports` mit den Reitern „Meldeablauf“ und „Abschluss“ bereitstellen, erreichbar über die Kachel „Mängelmelder“ der Modul-Übersicht. Die Seite MUST zu einem eigenen Plugin gehören; Rechte, Feldzustände, Mindest-App-Version und Versionswähler gelten nach `add-app-configuration-module-contract`.

#### Scenario: Von der Übersicht zum Mängelmelder

- **GIVEN** ein Nutzer mit dem Leserecht des Plugins Mängelmelder / SUE
- **WHEN** er unter „App“ › „Module“ die Kachel „Mängelmelder“ wählt
- **THEN** öffnet sich die Seite „Mängelmelder / SUE“ mit den Reitern „Meldeablauf“ und „Abschluss“

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht das Schreibrecht des Plugins
- **WHEN** er die Seite öffnet
- **THEN** sind alle Felder ausgegraut und es gibt kein Speichern

### Requirement: Schnittstelle bleibt unberührt

Die Seite MUST NOT `settings.sue.apiConfig` oder seine Unterwerte anzeigen oder ändern. Diese Werte und alle anderen Schlüssel außerhalb der Felder aus `design.md` MUST beim Speichern erhalten bleiben.

#### Scenario: Texte ändern bei hinterlegter Verbindung

- **GIVEN** `settings.sue.apiConfig` enthält Verbindungen und API-Schlüssel
- **WHEN** der Redakteur die Fehlermeldung der Gebietsprüfung ändert und speichert
- **THEN** bleibt `settings.sue.apiConfig` unverändert und erscheint nicht in der Antwort des Servers

### Requirement: Texte der Fortschrittsanzeige

Die Seite MUST Titel und Untertitel jedes Schritts aus `sueReportProgress` bearbeiten. Sie MUST NOT Schritte anlegen, entfernen oder umsortieren und MUST alle anderen Schlüssel eines Schritts erhalten. Beide Dateien MUST mit einem Speichern nach Vertrag Entscheidung 11 geschrieben werden.

#### Scenario: Untertitel ändern

- **WHEN** der Redakteur den Untertitel des zweiten Schritts ändert und speichert
- **THEN** ändert sich in `sueReportProgress` nur `[1].subtitle`
- **AND** bleiben `content`, `inputs` und `requiredInputs` unverändert

#### Scenario: Nur ein Ortsname geändert

- **WHEN** der Redakteur nur den Ortsnamen ändert und speichert
- **THEN** wird `sueReportProgress` nicht geschrieben

### Requirement: Werte ohne Angabe

Fehlt ein Wert, MUST die Seite das Verhalten der App aus `design.md` zeigen und im Hilfetext nennen; beim Laden MUST NOT geschrieben werden. „Status ‚Unbearbeitet‘ anzeigen“ MUST bei `null` als „an“ erscheinen. „Vorbelegte Sterne“ MUST bei `null` die Wirkung der App zeigen: Start ohne Wert, „Absenden“ aktiv (`null !== 0`, `SueReportSend.tsx` Z. 42, 52, 184). Geänderte vorbelegte Sterne MUST in Client und Server als ganze Zahl von 0 bis 5 validiert werden. Unveränderte Bestandswerte MUST bei anderen Änderungen erhalten bleiben. Ein geleertes Textfeld außer den Feedback-Texten MUST den Schlüssel entfernen, sodass der App-Standard gilt.

#### Scenario: Fehlermeldung ohne Angabe

- **GIVEN** `settings.sue.limitOfArea.errorMessage` fehlt
- **WHEN** der Redakteur den Reiter „Meldeablauf“ öffnet
- **THEN** nennt der Hilfetext die App-Meldung „Bitte geben Sie nur Standorte für {Ort} ein.“

#### Scenario: Status mit null

- **GIVEN** `settings.sue.showInternalPendingStatus` ist `null`
- **WHEN** der Redakteur den Reiter „Abschluss“ öffnet
- **THEN** steht der Schalter auf „an“

#### Scenario: Vorbelegte Sterne mit null

- **GIVEN** `settings.sue.sueReportScreen.defaultRating` ist `null`
- **WHEN** der Redakteur den Reiter „Abschluss“ öffnet
- **THEN** nennt der Hilfetext, dass die Bewertung ohne Wert startet und „Absenden“ aktiv ist

#### Scenario: Zu viele vorbelegte Sterne

- **WHEN** ein direkter Request `defaultRating: 6` setzt
- **THEN** antwortet der Server mit `invalid` und schreibt nichts

#### Scenario: Textfeld geleert

- **WHEN** der Redakteur die Fehlermeldung leert und speichert
- **THEN** entfernt der Server `settings.sue.limitOfArea.errorMessage`

### Requirement: Mängelmelder nicht eingerichtet

Fehlt `settings.sue` in der gewählten Variante oder ist es leer, MUST die Seite nur einen Hinweis ohne Felder zeigen, und der Server MUST jede Änderung mit `rejected` (`sueNotConfigured`) abweisen (`Object.keys(sue).length`, `ConfigurationsProvider.tsx` Z. 73–74; nur ein nicht leeres `settings.sue` schaltet den Mängelmelder in der App ein, Z. 89–100).

#### Scenario: Speichern ohne `settings.sue`

- **GIVEN** `globalSettings` der gewählten Variante enthält kein `settings.sue`
- **WHEN** ein Save den Ortsnamen setzt
- **THEN** antwortet der Server mit `rejected` (`sueNotConfigured`) und schreibt nichts

### Requirement: Feedback-Texte nur gemeinsam

Die vier Texte unter `feedbackFormTexts` MUST nur gemeinsam gespeichert oder entfernt werden, weil die App das Objekt nur als Ganzes nutzt (`SueReportSend.tsx` Z. 43, 50). Ein einzeln geleerter Text MUST `invalid` ergeben; „Festlegung entfernen“ MUST `feedbackFormTexts` ganz entfernen, sofern es keine weiteren Schlüssel enthält. Sonst MUST die Seite den Reset sperren und der Server MUST ihn nach dem Abgleich mit `invalid` ohne Write ablehnen. Das gilt auch bei direkten API-Aufrufen.

#### Scenario: Nur ein Feedback-Text

- **WHEN** ein Save nur `feedbackHeader` setzt
- **THEN** antwortet der Server mit `invalid` und schreibt nichts

#### Scenario: Einen Feedback-Text leeren

- **GIVEN** alle vier Feedback-Texte sind gesetzt
- **WHEN** ein Save `messageTitle` entfernt
- **THEN** antwortet der Server mit `invalid` und schreibt nichts

#### Scenario: Feedback-Festlegung entfernen

- **GIVEN** `feedbackFormTexts` enthält nur registrierte Schlüssel
- **WHEN** der Redakteur bei den Feedback-Texten „Festlegung entfernen“ wählt und speichert
- **THEN** entfernt der Server `settings.sue.sueReportScreen.feedbackFormTexts` ganz

#### Scenario: Feedback-Festlegung mit weiteren Bestandswerten

- **GIVEN** `feedbackFormTexts` enthält einen unbekannten Schlüssel
- **WHEN** ein direkter Request die Festlegung entfernen will
- **THEN** antwortet der Server mit `invalid` und erhält das Objekt
