## ADDED Requirements

### Requirement: Wetter-Felder im Feldregister

Das Feldregister nach `add-app-configuration-module-contract` MUST für Wetter im Dokumenttyp `globalSettings` genau drei Einträge des Plugins `weather` mit `weather.appConfiguration.read` und `.update` führen: `weatherAlerts` (`settings.weather.showAlerts`, Schalter, ab App 4.0.2), `waterTemperatureUrl` (`settings.waterTemperature.serverUrl`, Text, ab App 3.0.0) und `waterTemperatureSecret` (`settings.waterTemperature.authSecret`, Geheimnis, ab App 3.0.0).

#### Scenario: Antwort nur mit Wetter-Feldern

- **GIVEN** eine Rolle hat nur `weather.appConfiguration.read`
- **WHEN** sie `globalSettings` liest
- **THEN** enthält die Antwort genau `weatherAlerts`, `waterTemperatureUrl` und `waterTemperatureSecret`
- **AND** enthält sie weder `alternativeLocation` noch `tileTitleLines`

### Requirement: Wetter-Rechte nach dem gemeinsamen Vertrag

Lesen, Speichern, Konfliktentscheidungen und Prüfabruf für Wetter-Felder MUST der Server nach den Rechten je Feld aus `add-app-configuration-module-contract` prüfen, auch bei direkten Aufrufen. Vor dem Prüfabruf MUST `weather.appConfiguration.update` vorliegen. Inhaltsrechte, Rechte anderer Module und `application-workspace.settings.*` MUST NOT Wetter-Felder öffnen.

#### Scenario: Allgemeine Rechte genügen nicht

- **GIVEN** eine Rolle hat nur `application-workspace.settings.read` und `.update`
- **WHEN** ein Request `weatherAlerts` ändert
- **THEN** antwortet der Server mit `rejected`, Grund `forbiddenField`
- **AND** findet weder Prüfabruf noch Write statt

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht `weather.appConfiguration.update`
- **WHEN** er die Seite öffnet
- **THEN** sieht er die Werte schreibgeschützt und kann nicht speichern

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Plugin `weather` ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer mit Wetter-Rechten die Detailseite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen
- **AND** fehlt die Kachel „Wetter“ auf der Übersicht

### Requirement: Wetter-Seite und Kachel unter App › Module

Die Detailseite `/app-configuration/modules/weather` und die Kachel „Wetter“ auf der Übersicht `/app-configuration/modules` MUST das aktive Plugin `weather` und `weather.appConfiguration.read` erfordern. Der Eintrag „Module“ und die Übersicht MUST nach `add-app-configuration-module-contract` erreichbar sein, also auch für eine Rolle nur mit `weather.appConfiguration.read`.

#### Scenario: Kachel ohne Wetter-Leserecht

- **GIVEN** ein Nutzer hat das Modul `app` und das Leserecht eines anderen Moduls, aber nicht `weather.appConfiguration.read`
- **WHEN** er die Übersicht „Module“ öffnet
- **THEN** sieht er die Kachel „Wetter“ nicht

#### Scenario: Direktaufruf ohne Wetter-Leserecht

- **GIVEN** ein Nutzer hat nicht `weather.appConfiguration.read`
- **WHEN** er `/app-configuration/modules/weather` direkt aufruft
- **THEN** verweigert der Host den Zugriff auf die Seite

#### Scenario: Nur Wetter-Leserecht

- **GIVEN** eine Rolle hat neben dem Modul `app` nur `weather.appConfiguration.read`
- **WHEN** der Nutzer „App“ öffnet
- **THEN** zeigt die Seitenleiste „Module“
- **AND** zeigt die Übersicht die Kachel „Wetter“

### Requirement: Nur die drei Wetter-Pfade über den gemeinsamen Abgleich ändern

Die Seite MUST ausschließlich den bestehenden gemeinsamen Abgleich der App-Konfiguration verwenden und MUST nur `settings.weather.showAlerts`, `settings.waterTemperature.serverUrl` und `settings.waterTemperature.authSecret` in `globalSettings` ändern.

#### Scenario: Fremde Pfade bleiben unverändert

- **GIVEN** `globalSettings` enthält unter `settings.weather` und `settings.waterTemperature` weitere unbekannte Felder
- **WHEN** ein Redakteur eine Wetter-Einstellung ändert und speichert
- **THEN** bleiben alle unbekannten Felder und alle Pfade außerhalb der drei Wetter-Pfade unverändert

### Requirement: Unwetterwarnungen als Schalter

Die Seite MUST `settings.weather.showAlerts` als Schalter anbieten. Ein fehlender Wert MUST NOT als „nicht festgelegt“ gekennzeichnet werden. Fehlt der Wert, zeigt die App ab 4.0.2 keine Warnungen; die Seite MUST den Schalter dann ausgeschaltet zeigen und das sagen. Ein fehlender Wert MUST NOT beim Laden oder Speichern ergänzt werden; erst das Umschalten schreibt ihn. Ein- und wieder Ausschalten MUST keine Änderung sein.

#### Scenario: Wert ist nicht gesetzt

- **GIVEN** `settings.weather.showAlerts` fehlt im Bestand
- **WHEN** der Redakteur die Seite öffnet
- **THEN** steht der Schalter auf aus, ohne Badge
- **AND** führt Speichern ohne Änderung zu keinem Write

#### Scenario: Warnungen einschalten

- **GIVEN** `settings.weather` fehlt im Bestand
- **WHEN** der Redakteur den Schalter einschaltet und „Einstellungen speichern“ wählt
- **THEN** enthält `globalSettings` danach `settings.weather.showAlerts: true`

#### Scenario: Schalter zurück in die Ausgangsstellung

- **GIVEN** `settings.weather.showAlerts` fehlt im Bestand
- **WHEN** der Redakteur den Schalter ein- und wieder ausschaltet
- **THEN** meldet die Seite keine ungespeicherte Änderung und Speichern führt zu keinem Write

#### Scenario: Inkompatibler Bestand

- **GIVEN** `settings.weather` ist im Bestand kein Objekt
- **WHEN** der Redakteur `showAlerts` ändern will
- **THEN** meldet die Seite den Zustand „nicht unterstützt“
- **AND** findet kein Write statt

### Requirement: Wetter-Felder erst ab ihrer App-Version

Die Seite MUST die Mindest-App-Versionen des Feldregisters nach `add-app-configuration-module-contract` anwenden. Beginnt eine Variante vor App 4.0.2, MUST NOT die Seite „keine Warnungen“ als App-Standard nennen, weil ältere Apps Warnungen immer zeigen. Endet sie nach 4.0.2, MUST der Schalter bearbeitbar bleiben und „Wirkt erst ab App 4.0.2.“ zeigen.

#### Scenario: Variante vor App 4.0.2

- **GIVEN** die gewählte Variante gilt „App 3.0.0 bis vor 4.0.0“ und ist zum Bearbeiten freigeschaltet
- **WHEN** der Redakteur die Seite ansieht
- **THEN** ist der Schalter schreibgeschützt mit „Wirkt erst ab App 4.0.2.“
- **AND** sind Adresse und Zugangsschlüssel bearbeitbar

#### Scenario: Variante über App 4.0.2 hinweg

- **GIVEN** die gewählte Variante gilt „ab App 4.0.0“
- **WHEN** der Redakteur die Seite ansieht
- **THEN** ist der Schalter bearbeitbar und zeigt „Wirkt erst ab App 4.0.2.“
- **AND** nennt der Hilfetext nicht „keine Warnungen“ als App-Standard

#### Scenario: Variante vor App 3.0.0

- **GIVEN** die gewählte Variante gilt „App 2.1.0 bis vor 3.0.0“
- **WHEN** der Redakteur die Seite ansieht
- **THEN** zeigt die Seite nur den Versionshinweis und „In dieser App-Version gibt es diese Einstellungen noch nicht.“

#### Scenario: Änderung unter der Mindest-Version per API

- **GIVEN** die Variante gilt „App 3.0.0 bis vor 4.0.0“
- **WHEN** ein Request `weatherAlerts` ändert
- **THEN** antwortet der Server mit `rejected`, Grund `belowMinAppVersion`, ohne Write

### Requirement: Zugangsschlüssel wird nie ausgeliefert

Der gemeinsame Vertrag MUST eine Feldart Geheimnis bereitstellen, deren Projektion nur `missing`, `unsupported` und `set` kennt. `""` und `null` im Bestand MUST als `missing` gelten. Der Wert von `settings.waterTemperature.authSecret` MUST NOT an den Browser, in die Konflikttabelle, in Fehlermeldungen oder in Logs gelangen.

#### Scenario: Schlüssel ist hinterlegt

- **GIVEN** `authSecret` ist im Bestand gesetzt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt die Seite „Hinterlegt“
- **AND** enthält keine Serverantwort den Wert

#### Scenario: Leerer Schlüssel im Bestand

- **GIVEN** `authSecret` ist `""` oder `null` und keine Adresse ist gesetzt
- **WHEN** der Redakteur die Seite öffnet und den Schlüssel entfernt
- **THEN** zeigt die Seite „Nicht hinterlegt“
- **AND** entfernt der Abgleich den Schlüssel ohne Status `unsupported`

#### Scenario: Kein Schlüssel im Log

- **GIVEN** ein Request mit neuem Schlüssel scheitert am Prüfabruf oder am Write
- **WHEN** der Server Fehler protokolliert
- **THEN** enthält keine Logzeile und keine Antwort den Schlüssel

### Requirement: Zugangsschlüssel ersetzen und entfernen

Die Seite MUST das Ersetzen des Zugangsschlüssels anbieten. Einzeln entfernen MUST nach Bestätigung möglich sein, auch bei gesetzter Adresse. Der Hilfetext MUST sagen, dass der Schlüssel nur nötig ist, wenn der Messdienst ihn verlangt. Hat sich die Dokumentrevision seit dem Laden geändert, MUST eine Änderung des Schlüssels als Konflikt zur Entscheidung vorgelegt werden.

#### Scenario: Schlüssel ersetzen bei fremder Änderung

- **GIVEN** das Dokument wurde nach dem Laden von anderer Stelle geändert
- **WHEN** der Redakteur einen neuen Schlüssel eingibt und speichert
- **THEN** erhält er eine Konfliktentscheidung für den Schlüssel ohne Anzeige alter oder neuer Werte
- **AND** wird erst nach seiner Entscheidung geschrieben

#### Scenario: Schlüssel entfernen ohne Adresse

- **GIVEN** es ist keine Adresse gesetzt
- **WHEN** der Redakteur „Entfernen“ bestätigt und speichert
- **THEN** entfernt der Abgleich nur `authSecret`
- **AND** findet kein Prüfabruf statt

#### Scenario: Schlüssel entfernen bei gesetzter Adresse

- **GIVEN** es sind eine Adresse und ein Zugangsschlüssel gesetzt
- **WHEN** der Redakteur „Entfernen“ bestätigt und speichert
- **THEN** führt der Server den Prüfabruf ohne Header `Authorization` aus
- **AND** entfernt der Abgleich bei Status 200 nur `authSecret`

#### Scenario: Hilfetext zum Schlüssel

- **WHEN** der Redakteur den Reiter „Wassertemperatur“ öffnet
- **THEN** zeigt das Feld „Zugangsschlüssel (optional)“ den Hilfetext „Nur nötig, wenn der Messdienst einen Schlüssel verlangt. Vor dem Speichern prüft das Studio Adresse und Schlüssel beim Messdienst. Der Schlüssel wird nie angezeigt.“

### Requirement: Adresse des Wassertemperatur-Dienstes validieren

Eine geänderte `serverUrl` MUST eine absolute URL sein, die mit `https://` beginnt, ohne Benutzername und Passwort, ohne Leerraum, Steuerzeichen und umgekehrten Schrägstrich und mit höchstens 2048 Zeichen; die Regel MUST im Client und im Save-Schema gelten. So MUST der gespeicherte Text derselbe sein, den der Prüfabruf verwendet. Leeren MUST `serverUrl` und `authSecret` im selben Abgleich entfernen. `""` und `null` im Bestand MUST als fehlend gelten. Ein ungültiger Bestandswert MUST angezeigt werden und MUST NOT automatisch verändert werden.

#### Scenario: Ungültige Adresse

- **WHEN** ein Request `serverUrl` mit `http://`, als relative Adresse, mit `https://user:pass@…` oder mit mehr als 2048 Zeichen enthält
- **THEN** antwortet der Server mit `invalid` für `waterTemperatureUrl` und schreibt nichts
- **AND** zeigt die Seite denselben Fehler schon vor dem Absenden am Feld

#### Scenario: Adresse, die der URL-Parser verändert

- **WHEN** ein Request `serverUrl` als `https:host`, mit Leerzeichen oder Tabulator oder mit `\` enthält
- **THEN** antwortet der Server mit `invalid` für `waterTemperatureUrl` und schreibt nichts
- **AND** nennt die Seite schon vor dem Absenden die nicht erlaubten Zeichen bzw. den Anfang `https://`

#### Scenario: Adresse leeren

- **GIVEN** Adresse und Zugangsschlüssel sind gesetzt
- **WHEN** der Redakteur die Adresse leert und speichert
- **THEN** entfernt der Abgleich `serverUrl` und `authSecret`
- **AND** findet kein Prüfabruf statt

#### Scenario: Adresse leeren nach Eingabe eines neuen Schlüssels

- **GIVEN** eine Adresse ist gesetzt und der Redakteur hat einen neuen Schlüssel eingegeben
- **WHEN** er die Adresse leert
- **THEN** blendet die Seite das Eingabefeld und die Schlüssel-Aktionen aus und verwirft den eingegebenen Schlüssel
- **AND** sendet das Speichern keinen neuen Schlüssel

#### Scenario: Unlesbarer Schlüssel im Bestand

- **GIVEN** `authSecret` ist im Bestand weder Text noch `""` oder `null` (Zustand `unsupported`)
- **WHEN** ein Request die Adresse ändert oder leert
- **THEN** antwortet der Server nach den Konfliktentscheidungen mit `invalid`, Feldfehler `secretUnreadable` an `waterTemperatureSecret`, ohne Prüfabruf und Write
- **AND** zeigt die Seite den Hinweis schon vor dem Absenden am Schlüssel, ohne „Einstellungen speichern“

### Requirement: Navigation in höchstens zwei Ebenen

Die Seitenleiste MUST unter der Gruppe „App“ einen Eintrag „Module“ zeigen, der auf eine Übersicht der App-Module führt. Die Übersicht MUST die Module unter thematischen Gruppenüberschriften anordnen. Die Wetter-Konfiguration MUST als Detailseite hinter dieser Übersicht liegen; eine dritte Navigationsebene MUST NOT entstehen.

#### Scenario: Von der Übersicht zur Wetter-Detailseite

- **GIVEN** ein Redakteur mit Leserecht öffnet „App“ › „Module“
- **WHEN** er die Kachel „Wetter“ wählt
- **THEN** öffnet sich die Wetter-Detailseite mit Breadcrumb „Anwendungen / App / Module“
- **AND** bleibt in der Seitenleiste „Module“ ausgewählt

### Requirement: Benötigte Schnittstelle anzeigen

Die Wetter-Detailseite MUST in einem Info-Hinweis nennen, dass das Modul die Schnittstelle zum Wetterdienst (OpenWeatherMap) benötigt und diese im Mainserver gepflegt wird. Die Seite MUST NOT auf die Schnittstellenverwaltung verlinken.

#### Scenario: Hinweis auf die Schnittstelle

- **WHEN** der Redakteur die Wetter-Detailseite öffnet
- **THEN** zeigt die Seite oberhalb der Reiter den Hinweis „Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap). Sie wird im Mainserver gepflegt.“
- **AND** enthält der Hinweis keinen Link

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

Die Seite MUST im Seitenkopf den Versionswähler aus `add-app-version-selection` für die Datei `globalSettings` zeigen, die Datei dort nennen und die gewählte Variante bearbeiten. Bei der eindeutigen neuesten Variante MUST ein grüner Hinweis „Aktuelle Version“ erscheinen. Bei einer älteren Variante MUST ein gelber Hinweis „Ältere Version“ erscheinen, der „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ selbst enthält.

#### Scenario: Aktuelle Version

- **WHEN** der Redakteur die Wetter-Seite mit einer eindeutigen neuesten Variante öffnet
- **THEN** ist die neueste Variante gewählt und der Hinweis „Aktuelle Version“ sichtbar
- **AND** nennt der Wähler die Datei `globalSettings`

#### Scenario: Ältere Version

- **WHEN** der Redakteur „App 4.1.0 bis vor 5.0.0“ wählt
- **THEN** zeigt der Hinweis „Ältere Version“ die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“
- **AND** sind die Felder schreibgeschützt, ohne Aktionen und ohne Speichern

### Requirement: Fehlende globalSettings nur mit Hinweis

Fehlt `globalSettings` für die App oder ist die Datei nicht lesbar, MUST die Wetter-Seite den Hinweis nach `add-app-configuration-module-contract` ohne Felder zeigen. Das Studio MUST NOT die Datei anlegen.

#### Scenario: globalSettings fehlt

- **WHEN** ein Redakteur die Wetter-Seite für eine App ohne `globalSettings` öffnet
- **THEN** sieht er den Hinweis, keine Felder und die Speicherleiste „Keine Änderungen“
- **AND** wird keine Datei angelegt

### Requirement: Nur nutzbare Aktionen

Die Seite MUST Aktionen nur zeigen, wenn sie gerade nutzbar sind. Ohne Schreibrecht, in einer nicht freigeschalteten älteren Version oder bei ungültigen geänderten Eingaben MUST NOT ein Button erscheinen, der nichts bewirken kann; Felder bleiben sichtbar und ausgegraut.

#### Scenario: Ungültige Adresse

- **GIVEN** der Redakteur ändert die Adresse auf einen Wert mit `http://`
- **WHEN** er speichern will
- **THEN** zeigt das Feld den Fehler und „Einstellungen speichern“ ist nicht vorhanden

#### Scenario: Neue Adresse bei hinterlegtem Schlüssel

- **GIVEN** Adresse und Schlüssel sind gesetzt
- **WHEN** der Redakteur nur die Adresse ändert
- **THEN** zeigt die Seite am Schlüssel den Hinweis zu `addressNeedsNewSecret`, bevor er speichert
- **AND** ist „Einstellungen speichern“ nicht vorhanden, bis er einen neuen Schlüssel eingibt oder den Schlüssel entfernt

#### Scenario: Während des Speicherns

- **WHEN** der Redakteur speichert
- **THEN** sind die Felder und die Konfliktauswahl bis zur Antwort gesperrt
- **AND** bleibt der Fokus auf der Speicheraktion

### Requirement: Zugangsschlüssel optional, alter Schlüssel nie an neue Adresse

Eine Adresse ohne Zugangsschlüssel MUST speicherbar sein. Ändert ein Request die Adresse, während ein alter Schlüssel hinterlegt ist, MUST er im selben Speichern einen neuen Schlüssel setzen oder den Schlüssel entfernen. Sonst MUST der Server nach den Konfliktentscheidungen ohne Prüfabruf und Write mit `invalid`, Feldfehler `addressNeedsNewSecret` an `waterTemperatureSecret`, antworten. Hat ein anderer Schreiber die Adresse seit dem Laden geändert und setzt der Request einen neuen Schlüssel ohne eigene Adresse, MUST der Server ebenso mit `invalid`, Feldfehler `addressChanged`, antworten. Reine Warnungsänderungen MUST NOT daran scheitern.

#### Scenario: Adresse ohne Schlüssel

- **GIVEN** weder Adresse noch Schlüssel sind hinterlegt
- **WHEN** der Redakteur eine Adresse einträgt, keinen Schlüssel eingibt und speichert
- **THEN** führt der Server den Prüfabruf ohne Header `Authorization` aus
- **AND** schreibt er bei Status 200 nur `serverUrl`

#### Scenario: Neue Adresse mit altem Schlüssel

- **GIVEN** Adresse und Schlüssel sind gesetzt
- **WHEN** ein Request nur die Adresse ändert
- **THEN** antwortet der Server mit `invalid`, Feldfehler `addressNeedsNewSecret` an `waterTemperatureSecret`, ohne Prüfabruf

#### Scenario: Neuer Schlüssel bei fremd geänderter Adresse

- **GIVEN** der Redakteur hat die Adresse U0 geladen und gibt einen neuen Schlüssel ein
- **AND** ein anderer Schreiber hat die Adresse inzwischen auf U1 geändert
- **WHEN** der Redakteur im Abgleich „Meine Änderung“ für den Schlüssel wählt und bestätigt
- **THEN** antwortet der Server mit `invalid`, Feldfehler `addressChanged` an `waterTemperatureSecret`, ohne Prüfabruf und Write
- **AND** zeigt die Seite am Schlüssel „Die Adresse wurde inzwischen an anderer Stelle geändert. Laden Sie die Seite neu und geben Sie den Schlüssel für die aktuelle Adresse ein.“

#### Scenario: Neue Adresse und Schlüssel entfernt

- **GIVEN** Adresse und Schlüssel sind gesetzt
- **WHEN** der Redakteur die Adresse ändert, den Schlüssel entfernt und speichert
- **THEN** führt der Server den Prüfabruf an die neue Adresse ohne Header `Authorization` aus
- **AND** ändert er bei Status 200 `serverUrl` und entfernt `authSecret`

#### Scenario: Warnungen ändern bei unverändertem Altbestand

- **GIVEN** die bestehende Adresse ist ungültig
- **WHEN** der Redakteur ausschließlich die Unwetterwarnungen ändert
- **THEN** speichert der Host nur die Warnungseinstellung und führt keinen Prüfabruf aus

### Requirement: Prüfabruf vor dem Speichern

Ändert ein Request Adresse oder Schlüssel und bleibt eine Adresse gesetzt, MUST der Server vor dem Write nach Autorisierung und Konfliktentscheidung die Adresse per `GET` über `fetchPublicHttps` abrufen: ohne Weiterleitungen, mit festem Zeitlimit, Antwortkörper verworfen. Den Header `Authorization` mit dem Schlüssel als Rohwert MUST er nur bei gesetztem Schlüssel senden. Nur Status 200 MUST als Erfolg gelten. Sonst MUST er ohne Write mit `rejected`, Grund `checkFailed`, antworten.

#### Scenario: Schlüssel falsch

- **GIVEN** der Messdienst antwortet beim Prüfabruf mit 401
- **WHEN** der Redakteur speichert
- **THEN** antwortet der Server mit `rejected`, Grund `checkFailed`, und schreibt nichts
- **AND** meldet die Seite „Messdienst konnte nicht geprüft werden.“

#### Scenario: Erfolg nur mit Status 200

- **GIVEN** der Messdienst antwortet mit 204 oder mit einer Weiterleitung
- **WHEN** der Redakteur speichert
- **THEN** antwortet der Server mit `rejected`, Grund `checkFailed`

#### Scenario: Header wie in der App

- **GIVEN** der Redakteur gibt den Schlüssel `abc` ein
- **WHEN** der Server den Prüfabruf ausführt
- **THEN** sendet er den Header `Authorization: abc` ohne Präfix

### Requirement: Format des Zugangsschlüssels

Ein neu eingegebener Schlüssel MUST 1 bis 1024 Zeichen haben und MUST nur aus sichtbaren ASCII-Zeichen (U+0021 bis U+007E) bestehen; Leerzeichen MUST nur innerhalb stehen. Die Regel MUST im Client und im Save-Schema gelten, weil die App den Schlüssel als HTTP-Header sendet (entschieden durch @dev11heidi, 09.12.2026). Ein Verstoß MUST ohne Prüfabruf und Write mit `invalid` für `waterTemperatureSecret` enden.

#### Scenario: Zeilenumbruch im Schlüssel

- **WHEN** ein Request einen Schlüssel mit CR oder LF enthält
- **THEN** antwortet der Server mit `invalid` für `waterTemperatureSecret`
- **AND** findet kein Prüfabruf statt

#### Scenario: Umlaut im Schlüssel

- **WHEN** ein Request einen Schlüssel mit einem Zeichen außerhalb von ASCII enthält, z. B. „ü“ oder „€“, oder mit Leerzeichen am Anfang oder Ende
- **THEN** antwortet der Server mit `invalid` für `waterTemperatureSecret`
- **AND** zeigt die Seite schon vor dem Absenden „Der Schlüssel darf nur Buchstaben ohne Umlaute, Ziffern und Satzzeichen enthalten; Leerzeichen nur innerhalb.“
