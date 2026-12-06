## ADDED Requirements

### Requirement: Orte-Seite unter App › Module mit eigenen Plugin-Rechten

Das Studio MUST die Detailseite `/app-configuration/modules/places` hinter der Modul-Übersicht für Mandantennutzer mit Modul `app` und dem Recht `poi.appConfiguration.read` des Plugins `poi` bereitstellen. Speichern MUST zusätzlich `poi.appConfiguration.update` erfordern. Der Host MUST diese Rechte serverseitig prüfen; Inhaltsrechte und `application-workspace.settings.*` allein MUST NOT genügen.

#### Scenario: Von der Übersicht zu Orte

- **GIVEN** ein Redakteur mit Leserecht öffnet „App“ › „Module“
- **WHEN** er die Kachel „Orte“ wählt
- **THEN** öffnet sich die Orte-Seite mit Breadcrumb „Anwendungen / App / Module“
- **AND** bleibt in der Seitenleiste „Module“ ausgewählt

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht `poi.appConfiguration.update`
- **WHEN** er die Seite öffnet
- **THEN** heißt die Seite „Orte ansehen“, die Schalter sind schreibgeschützt und Speichern ist nicht möglich

### Requirement: Nur die zwei Öffnungszeiten-Pfade ändern

Die Seite MUST ausschließlich den bestehenden gemeinsamen Abgleich verwenden und MUST nur `settings.showOpeningTimes` und `settings.openingTimes.groupByWeekday` in `globalSettings` ändern.

#### Scenario: Fremde Pfade bleiben unverändert

- **GIVEN** `globalSettings` enthält unter `settings` und `settings.openingTimes` weitere unbekannte Felder
- **WHEN** ein Redakteur eine Öffnungszeiten-Einstellung ändert und speichert
- **THEN** bleiben alle anderen Felder unverändert

### Requirement: Schalter, auch ohne gespeicherten Wert

Die Seite MUST beide Werte als Schalter anbieten. Fehlt ein Wert in globalSettings, verhält sich die App so, wie es in ihrem Code festgelegt ist (für beide Werte: eingeschaltet, siehe `design.md`). Die Seite MUST dann den Schalter eingeschaltet zeigen und das Badge „Nicht festgelegt“ anzeigen. Ein fehlender Wert MUST NOT beim Laden oder Speichern ergänzt werden; erst das Umschalten schreibt ihn.

#### Scenario: Wert ist nicht gesetzt

- **GIVEN** `settings.showOpeningTimes` fehlt im Bestand
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist der Schalter „Status „Geöffnet / Geschlossen“ anzeigen“ eingeschaltet und das Badge „Nicht festgelegt“ sichtbar
- **AND** führt Speichern ohne Änderung zu keinem Write

#### Scenario: Zusammenfassen ausschalten

- **GIVEN** `settings.openingTimes` fehlt im Bestand
- **WHEN** der Redakteur „Gleiche Öffnungszeiten zusammenfassen“ ausschaltet und speichert
- **THEN** enthält `globalSettings` danach `settings.openingTimes.groupByWeekday: false`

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

### Requirement: Versionswähler mit Hinweis zur gewählten Version

Die Seite MUST im Seitenkopf den Versionswähler aus `add-app-version-selection` zeigen und die gewählte Variante bearbeiten, mit grünem Hinweis „Aktuelle Version“ bei der eindeutigen neuesten Variante und gelbem Hinweis „Ältere Version“ samt Aktionen im Hinweiskasten bei älteren Varianten (wie `add-app-weather-configuration`, Entscheidung 4). Aktionen MUST nur erscheinen, wenn sie gerade nutzbar sind (ebd., Entscheidung 15).

#### Scenario: Ältere Version auf der Seite „Orte“

- **WHEN** der Redakteur „App 2.1.0 bis vor 3.0.0“ wählt
- **THEN** zeigt der Hinweis „Ältere Version“ die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“
- **AND** sind die Felder schreibgeschützt, ohne Aktionen und ohne Speichern
