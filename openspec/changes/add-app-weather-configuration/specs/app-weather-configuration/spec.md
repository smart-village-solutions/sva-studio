## ADDED Requirements

### Requirement: Wetter-Seite unter App › Module mit bestehenden Rechten

Das Studio MUST die Übersicht **Anwendungen → App → Module** unter `/app-configuration/modules` und dahinter die Wetter-Detailseite `/app-configuration/modules/weather` für Mandantennutzer mit Modul `app` und dem Recht `application-workspace.settings.read` bereitstellen. Speichern MUST zusätzlich `application-workspace.settings.update` erfordern.

#### Scenario: Zugriff ohne Leserecht

- **GIVEN** ein Nutzer hat das Modul `app`, aber nicht `application-workspace.settings.read`
- **WHEN** er die Seitenleiste öffnet oder `/app-configuration/modules/weather` direkt aufruft
- **THEN** sieht er keinen Eintrag „Module“ unter „App“
- **AND** verweigert der Host den Zugriff auf die Seite

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht `application-workspace.settings.update`
- **WHEN** er die Seite öffnet
- **THEN** sieht er die Werte schreibgeschützt und kann nicht speichern

### Requirement: Nur die drei Wetter-Pfade über den gemeinsamen Abgleich ändern

Die Seite MUST ausschließlich den bestehenden gemeinsamen Abgleich der App-Konfiguration verwenden und MUST nur `settings.weather.showAlerts`, `settings.waterTemperature.serverUrl` und `settings.waterTemperature.authSecret` in `globalSettings` ändern.

#### Scenario: Fremde Pfade bleiben unverändert

- **GIVEN** `globalSettings` enthält unter `settings.weather` und `settings.waterTemperature` weitere unbekannte Felder
- **WHEN** ein Redakteur eine Wetter-Einstellung ändert und speichert
- **THEN** bleiben alle unbekannten Felder und alle Pfade außerhalb der drei Wetter-Pfade unverändert

### Requirement: Unwetterwarnungen als Schalter mit Zustand „nicht festgelegt“

Die Seite MUST `settings.weather.showAlerts` als Schalter anbieten und einen fehlenden Wert als „Nicht festgelegt“ mit Hinweis auf den App-Standard kennzeichnen. „Auf App-Standard zurücksetzen“ MUST den Schlüssel entfernen. Ein fehlender Wert MUST NOT beim Laden oder Speichern durch einen Default ersetzt werden.

#### Scenario: Wert ist nicht gesetzt

- **GIVEN** `settings.weather.showAlerts` fehlt im Bestand
- **WHEN** der Redakteur die Seite öffnet
- **THEN** steht der Schalter auf aus und das Badge „Nicht festgelegt“ ist sichtbar
- **AND** führt Speichern ohne Änderung zu keinem Write

#### Scenario: Warnungen einschalten

- **GIVEN** `settings.weather` fehlt im Bestand
- **WHEN** der Redakteur den Schalter einschaltet und „Einstellungen speichern“ wählt
- **THEN** enthält `globalSettings` danach `settings.weather.showAlerts: true`

#### Scenario: Auf App-Standard zurücksetzen

- **GIVEN** `settings.weather.showAlerts` ist gesetzt
- **WHEN** der Redakteur „Auf App-Standard zurücksetzen“ wählt und speichert
- **THEN** entfernt der Abgleich nur den Schlüssel `showAlerts`

#### Scenario: Inkompatibler Bestand

- **GIVEN** `settings.weather` ist im Bestand kein Objekt
- **WHEN** der Redakteur `showAlerts` ändern will
- **THEN** meldet die Seite den Zustand „nicht unterstützt“
- **AND** findet kein Write statt

### Requirement: Zugangsschlüssel wird nie ausgeliefert

Der gemeinsame Vertrag MUST eine Feldart Geheimnis bereitstellen, deren Projektion nur `missing`, `unsupported` und `set` kennt. Der Wert von `settings.waterTemperature.authSecret` MUST NOT an den Browser, in die Konflikttabelle, in Fehlermeldungen oder in Logs gelangen.

#### Scenario: Schlüssel ist hinterlegt

- **GIVEN** `authSecret` ist im Bestand gesetzt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt die Seite „Hinterlegt“
- **AND** enthält keine Serverantwort den Wert

### Requirement: Zugangsschlüssel ersetzen und entfernen

Die Seite MUST für den Zugangsschlüssel Ersetzen und Entfernen anbieten; Entfernen MUST eine Bestätigung erfordern. Hat sich die Dokumentrevision seit dem Laden geändert, MUST eine Änderung des Schlüssels als Konflikt zur Entscheidung vorgelegt werden.

#### Scenario: Schlüssel ersetzen bei fremder Änderung

- **GIVEN** das Dokument wurde nach dem Laden von anderer Stelle geändert
- **WHEN** der Redakteur einen neuen Schlüssel eingibt und speichert
- **THEN** erhält er eine Konfliktentscheidung für den Schlüssel ohne Anzeige alter oder neuer Werte
- **AND** wird erst nach seiner Entscheidung geschrieben

#### Scenario: Schlüssel entfernen

- **WHEN** der Redakteur „Entfernen“ bestätigt und speichert
- **THEN** entfernt der Abgleich nur `authSecret`
- **AND** bleibt `serverUrl` unverändert

### Requirement: Adresse des Wassertemperatur-Dienstes validieren

Eine geänderte `settings.waterTemperature.serverUrl` MUST eine absolute `https://`-URL sein; die Regel MUST im Save-Schema serverseitig gelten. Leeren MUST den Schlüssel entfernen. Ein vorhandener ungültiger Bestandswert MUST angezeigt und darf nicht automatisch verändert werden.

#### Scenario: Ungültige Adresse

- **WHEN** ein Request `serverUrl` mit `http://` oder als relative Adresse enthält
- **THEN** lehnt der Server die Änderung vor dem Write ab

### Requirement: Navigation in höchstens zwei Ebenen

Die Seitenleiste MUST unter der Gruppe „App“ einen Eintrag „Module“ zeigen, der auf eine Übersicht der App-Module führt. Die Übersicht MUST die Module unter thematischen Gruppenüberschriften anordnen. Die Wetter-Konfiguration MUST als Detailseite hinter dieser Übersicht liegen; eine dritte Navigationsebene MUST NOT entstehen.

#### Scenario: Von der Übersicht zur Wetter-Detailseite

- **GIVEN** ein Redakteur mit Leserecht öffnet „App“ › „Module“
- **WHEN** er die Kachel „Wetter“ wählt
- **THEN** öffnet sich die Wetter-Detailseite mit Breadcrumb „Anwendungen / App / Module“
- **AND** bleibt in der Seitenleiste „Module“ ausgewählt

### Requirement: Benötigte Schnittstelle anzeigen

Die Wetter-Detailseite MUST darauf hinweisen, dass das Modul die Schnittstelle zum Wetterdienst (OpenWeatherMap) benötigt, und MUST auf die Schnittstellenverwaltung unter System verlinken.

#### Scenario: Hinweis auf die Schnittstelle

- **WHEN** der Redakteur die Wetter-Detailseite öffnet
- **THEN** zeigt die Seite oberhalb der Abschnitte den Hinweis „Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap)“
- **AND** führt der Link „Zu den Schnittstellen“ zur Schnittstellenverwaltung

### Requirement: Widget-Platzierung bleibt unberührt

Die Wetter-Detailseite MUST NOT anzeigen oder ändern, ob und wo Widgets auf der Startseite erscheinen, und MUST NOT in `globalSettings.widgets` schreiben.

#### Scenario: Speichern lässt die Widget-Liste unverändert

- **GIVEN** `globalSettings.widgets` enthält beliebige Einträge
- **WHEN** der Redakteur Wetter-Einstellungen speichert
- **THEN** ist `globalSettings.widgets` nach dem Speichern byte-gleich zum Stand davor

### Requirement: Ein gemeinsames Speichern für die Wetter-Seite

Die Seite MUST alle geänderten Wetter-Einstellungen mit einer gemeinsamen Aktion „Einstellungen speichern“ übernehmen. Liegt ein Konflikt vor, MUST die Aktion „Abgleich bestätigen“ heißen und erst nach einer Entscheidung für jedes abweichende Feld ausführbar sein.

#### Scenario: Konflikt beim Speichern

- **GIVEN** das Dokument wurde nach dem Laden an anderer Stelle geändert
- **WHEN** der Redakteur „Einstellungen speichern“ wählt
- **THEN** zeigt die Seite die abweichenden Felder mit Auswahl „Meine Änderung“ oder „Stand im Mainserver“
- **AND** wird erst nach allen Entscheidungen mit „Abgleich bestätigen“ geschrieben
