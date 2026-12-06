## ADDED Requirements

### Requirement: Wetter-Seite unter App › Module mit eigenen Plugin-Rechten

Das Studio MUST die Übersicht **Anwendungen → App → Module** unter `/app-configuration/modules` für Mandantennutzer mit Modul `app` und Leserecht für mindestens eines der verfügbaren Module anbieten. Die Wetter-Kachel und die Detailseite `/app-configuration/modules/weather` MUST `weather.appConfiguration.read` erfordern. Der gemeinsame Serverpfad MUST dieses Recht vor jeder Wetter-Projektion und zusätzlich `weather.appConfiguration.update` vor Wetter-Prüfabruf oder Änderung prüfen. Das gilt auch für direkte Aufrufe und Konfliktentscheidungen. Wetter-Actions MUST nur die drei Wetter-Felder öffnen; Inhaltsrechte und `application-workspace.settings.*` allein MUST NOT für Wetter genügen. Ein Request mit unerlaubten Änderungen MUST vollständig abgelehnt werden.

#### Scenario: Zugriff ohne Leserecht

- **GIVEN** ein Nutzer hat das Modul `app`, aber nicht `weather.appConfiguration.read`
- **WHEN** er die Seitenleiste öffnet oder `/app-configuration/modules/weather` direkt aufruft
- **THEN** sieht er die Kachel „Wetter“ nicht
- **AND** verweigert der Host den Zugriff auf die Seite

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht `weather.appConfiguration.update`
- **WHEN** er die Seite öffnet
- **THEN** sieht er die Werte schreibgeschützt und kann nicht speichern

### Requirement: Nur die drei Wetter-Pfade über den gemeinsamen Abgleich ändern

Die Seite MUST ausschließlich den bestehenden gemeinsamen Abgleich der App-Konfiguration verwenden und MUST nur `settings.weather.showAlerts`, `settings.waterTemperature.serverUrl` und `settings.waterTemperature.authSecret` in `globalSettings` ändern.

#### Scenario: Fremde Pfade bleiben unverändert

- **GIVEN** `globalSettings` enthält unter `settings.weather` und `settings.waterTemperature` weitere unbekannte Felder
- **WHEN** ein Redakteur eine Wetter-Einstellung ändert und speichert
- **THEN** bleiben alle unbekannten Felder und alle Pfade außerhalb der drei Wetter-Pfade unverändert

### Requirement: Unwetterwarnungen als Schalter mit Zustand „nicht festgelegt“

Die Seite MUST `settings.weather.showAlerts` als Schalter anbieten und einen fehlenden Wert als „Nicht festgelegt“ kennzeichnen. Fehlt der Wert, zeigt die App keine Warnungen (im App-Code festgelegt); die Seite MUST den Schalter dann ausgeschaltet zeigen und das sagen. Ein fehlender Wert MUST NOT beim Laden oder Speichern ergänzt werden; erst das Umschalten schreibt ihn.

#### Scenario: Wert ist nicht gesetzt

- **GIVEN** `settings.weather.showAlerts` fehlt im Bestand
- **WHEN** der Redakteur die Seite öffnet
- **THEN** steht der Schalter auf aus und das Badge „Nicht festgelegt“ ist sichtbar
- **AND** führt Speichern ohne Änderung zu keinem Write

#### Scenario: Warnungen einschalten

- **GIVEN** `settings.weather` fehlt im Bestand
- **WHEN** der Redakteur den Schalter einschaltet und „Einstellungen speichern“ wählt
- **THEN** enthält `globalSettings` danach `settings.weather.showAlerts: true`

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

Die Seite MUST das Ersetzen des Zugangsschlüssels anbieten. Einzeln entfernen MUST nur nach Bestätigung und bei leerer Adresse möglich sein. Das bestätigte Leeren der Adresse MUST den Schlüssel im selben Abgleich entfernen. Hat sich die Dokumentrevision seit dem Laden geändert, MUST eine Änderung des Schlüssels als Konflikt zur Entscheidung vorgelegt werden.

#### Scenario: Schlüssel ersetzen bei fremder Änderung

- **GIVEN** das Dokument wurde nach dem Laden von anderer Stelle geändert
- **WHEN** der Redakteur einen neuen Schlüssel eingibt und speichert
- **THEN** erhält er eine Konfliktentscheidung für den Schlüssel ohne Anzeige alter oder neuer Werte
- **AND** wird erst nach seiner Entscheidung geschrieben

#### Scenario: Schlüssel entfernen

- **GIVEN** es ist keine Adresse gesetzt
- **WHEN** der Redakteur „Entfernen“ bestätigt und speichert
- **THEN** entfernt der Abgleich nur `authSecret`

#### Scenario: Adresse bleibt gesetzt

- **GIVEN** es sind eine Adresse und ein Zugangsschlüssel gesetzt
- **WHEN** ein Request den Schlüssel allein entfernen will
- **THEN** lehnt der Host die Änderung vor Prüfabruf und Write ab
- **AND** beim bestätigten Leeren der Adresse werden beide Werte gemeinsam entfernt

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
- **THEN** zeigt die Seite oberhalb der Reiter den Hinweis „Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap)“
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

### Requirement: Versionswähler mit Hinweis zur gewählten Version

Die Seite MUST im Seitenkopf den Versionswähler aus `add-app-version-selection` zeigen und die gewählte Variante von `globalSettings` bearbeiten. Bei der eindeutigen neuesten Variante MUST ein grüner Hinweis „Aktuelle Version“ erscheinen. Bei einer älteren Variante MUST ein gelber Hinweis „Ältere Version“ erscheinen, der die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ selbst enthält.

#### Scenario: Aktuelle Version

- **WHEN** der Redakteur die Wetter-Seite mit einer eindeutigen neuesten Variante öffnet
- **THEN** ist die neueste Variante gewählt und der Hinweis „Aktuelle Version“ sichtbar

#### Scenario: Ältere Version

- **WHEN** der Redakteur „App 2.1.0 bis vor 3.0.0“ wählt
- **THEN** zeigt der Hinweis „Ältere Version“ die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“
- **AND** sind die Felder schreibgeschützt, ohne Aktionen und ohne Speichern

### Requirement: Nur nutzbare Aktionen

Die Seite MUST Aktionen nur zeigen, wenn sie gerade nutzbar sind. Ohne Schreibrecht, in einer nicht freigeschalteten älteren Version oder bei ungültigen geänderten Eingaben MUST NOT ein Button erscheinen, der nichts bewirken kann; Felder bleiben sichtbar und ausgegraut.

#### Scenario: Ungültige Adresse

- **GIVEN** der Redakteur ändert die Adresse auf einen Wert mit `http://`
- **WHEN** er speichern will
- **THEN** zeigt das Feld den Fehler und „Einstellungen speichern“ ist nicht vorhanden

### Requirement: Zugangsschlüssel Pflicht und vor dem Speichern geprüft

Bei Änderungen an Adresse oder Schlüssel MUST für eine gesetzte Zieladresse ein gültiger Schlüssel vorliegen. Eine neue Adresse MUST mit einem neu eingegebenen Schlüssel geprüft werden. Der Server MUST dafür nach Autorisierung den abgesicherten öffentlichen HTTPS-Client ohne Weiterleitungen mit Zeitlimit verwenden und den Antwortkörper verwerfen. Ein fehlgeschlagener Abruf MUST den Write verhindern und unabhängig von der Fehlerursache dieselbe Meldung liefern. Der Schlüssel MUST NOT an den Browser oder in Logs gelangen. Unveränderte Temperaturwerte MUST reine Warnungsänderungen weder blockieren noch einen Prüfabruf auslösen.

#### Scenario: Schlüssel fehlt

- **GIVEN** eine Adresse ist eingetragen, ein Schlüssel ist nicht hinterlegt
- **WHEN** der Redakteur speichern will
- **THEN** wird nicht gespeichert und das Feld „Zugangsschlüssel“ nennt den Grund

#### Scenario: Schlüssel falsch

- **GIVEN** der Messdienst antwortet beim Prüfabruf mit 401
- **WHEN** der Redakteur speichert
- **THEN** wird nicht gespeichert und die Seite meldet „Messdienst konnte nicht geprüft werden“

#### Scenario: Warnungen ändern bei unverändertem Altbestand

- **GIVEN** die bestehende Adresse ist ungültig oder der bestehende Schlüssel fehlt
- **WHEN** der Redakteur ausschließlich die Unwetterwarnungen ändert
- **THEN** speichert der Host nur die Warnungseinstellung und führt keinen Prüfabruf aus
