## ADDED Requirements

### Requirement: Orte-Seite unter App › Module mit bestehenden Rechten

Das Studio MUST die Detailseite `/app-configuration/modules/places` hinter der Modul-Übersicht für Mandantennutzer mit Modul `app` und dem Recht `application-workspace.settings.read` bereitstellen. Speichern MUST zusätzlich `application-workspace.settings.update` erfordern.

#### Scenario: Von der Übersicht zu Orte

- **GIVEN** ein Redakteur mit Leserecht öffnet „App“ › „Module“
- **WHEN** er die Kachel „Orte“ wählt
- **THEN** öffnet sich die Orte-Seite mit Breadcrumb „Anwendungen / App / Module“
- **AND** bleibt in der Seitenleiste „Module“ ausgewählt

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht `application-workspace.settings.update`
- **WHEN** er die Seite öffnet
- **THEN** heißt die Seite „Orte ansehen“, die Schalter sind schreibgeschützt und Speichern ist nicht möglich

### Requirement: Nur die zwei Öffnungszeiten-Pfade ändern

Die Seite MUST ausschließlich den bestehenden gemeinsamen Abgleich verwenden und MUST nur `settings.showOpeningTimes` und `settings.openingTimes.groupByWeekday` in `globalSettings` ändern.

#### Scenario: Fremde Pfade bleiben unverändert

- **GIVEN** `globalSettings` enthält unter `settings` und `settings.openingTimes` weitere unbekannte Felder
- **WHEN** ein Redakteur eine Öffnungszeiten-Einstellung ändert und speichert
- **THEN** bleiben alle anderen Felder unverändert

### Requirement: Schalter mit App-Standard „an“

Die Seite MUST beide Werte als Schalter anbieten. Fehlt ein Wert, MUST der Schalter eingeschaltet erscheinen, das Badge „Nicht festgelegt“ zeigen und den App-Standard nennen. Ein fehlender Wert MUST NOT beim Laden oder Speichern durch einen Default ersetzt werden. „Auf App-Standard zurücksetzen“ MUST den Schlüssel entfernen.

#### Scenario: Wert ist nicht gesetzt

- **GIVEN** `settings.showOpeningTimes` fehlt im Bestand
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist der Schalter „Status „Geöffnet / Geschlossen“ anzeigen“ eingeschaltet und das Badge „Nicht festgelegt“ sichtbar
- **AND** führt Speichern ohne Änderung zu keinem Write

#### Scenario: Zusammenfassen ausschalten

- **GIVEN** `settings.openingTimes` fehlt im Bestand
- **WHEN** der Redakteur „Gleiche Öffnungszeiten zusammenfassen“ ausschaltet und speichert
- **THEN** enthält `globalSettings` danach `settings.openingTimes.groupByWeekday: false`

#### Scenario: Auf App-Standard zurücksetzen

- **GIVEN** `settings.showOpeningTimes` ist gesetzt
- **WHEN** der Redakteur „Auf App-Standard zurücksetzen“ wählt und speichert
- **THEN** entfernt der Abgleich nur den Schlüssel `showOpeningTimes`

#### Scenario: Inkompatibler Bestand

- **GIVEN** `settings.openingTimes` ist im Bestand kein Objekt
- **WHEN** der Redakteur das Zusammenfassen ändern will
- **THEN** meldet die Seite den Zustand „nicht unterstützt“
- **AND** findet kein Write statt

### Requirement: Beschriftung nach tatsächlicher Wirkung

Die Seite MUST `settings.showOpeningTimes` als Anzeige des Status „Geöffnet / Geschlossen“ beschriften und MUST darauf hinweisen, dass die Öffnungszeiten selbst immer sichtbar bleiben.

#### Scenario: Redakteur liest die Einstellung

- **WHEN** der Redakteur die Seite öffnet
- **THEN** lautet der Titel „Status „Geöffnet / Geschlossen“ anzeigen“
- **AND** sagt die Beschreibung, dass die Öffnungszeiten selbst immer sichtbar bleiben

### Requirement: Ein gemeinsames Speichern für die Orte-Seite

Die Seite MUST alle Änderungen mit „Einstellungen speichern“ übernehmen. Liegt ein Konflikt vor, MUST die Aktion „Abgleich bestätigen“ heißen und erst nach einer Entscheidung für jedes abweichende Feld ausführbar sein.

#### Scenario: Konflikt beim Speichern

- **GIVEN** das Dokument wurde nach dem Laden an anderer Stelle bei `showOpeningTimes` geändert
- **WHEN** der Redakteur denselben Wert ändert und speichert
- **THEN** zeigt die Seite das Feld mit Auswahl „Meine Änderung“ oder „Stand im Mainserver“
- **AND** wird erst nach der Entscheidung mit „Abgleich bestätigen“ geschrieben
