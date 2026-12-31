## ADDED Requirements

### Requirement: Seite „Profile“ unter App

Das Studio MUST die Seite `/app-configuration/profile` mit dem Seitenleisten-Eintrag „Profile“ unter „App“ und den Reitern „Profilseite“ und „Funktionen“ bereitstellen. Die Seite MUST zu einem eigenen Plugin gehören, die Push-Felder MUST zum Plugin `notifications` gehören; Lesen, Speichern und Rechte je Feld MUST nach `add-app-configuration-module-contract` geprüft werden, auch bei direkten API-Aufrufen.

#### Scenario: Aus der Seitenleiste zu Profile

- **GIVEN** ein Nutzer mit dem Leserecht des Profil-Plugins
- **WHEN** er unter „App“ den Eintrag „Profile“ wählt
- **THEN** öffnet sich die Seite mit den Reitern „Profilseite“ und „Funktionen“

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Profil-Plugin ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat Lese-, aber keine Schreibrechte des Profil-Plugins und von `notifications`
- **WHEN** er die Seite öffnet
- **THEN** sind alle Felder ausgegraut und es gibt kein Speichern

#### Scenario: Schreibrecht nur für Push

- **GIVEN** ein Nutzer darf das Profil-Plugin nur lesen, hat aber das Schreibrecht von `notifications`
- **WHEN** er die Seite öffnet
- **THEN** sind nur die Push-Felder bearbeitbar

### Requirement: Zwei Dateien mit einem Speichern

Die Seite MUST `globalSettings` als Leitdokument und `profile` (Name exakt, Wurzel Objekt) als Folgedokument nach `add-app-configuration-module-contract` Entscheidung 11 behandeln. Geschrieben MUST zuerst `profile`, dann `globalSettings` werden. Das Studio MUST NOT die Datei `profile` anlegen.

#### Scenario: Nur Funktionen geändert

- **WHEN** der Redakteur nur den Push-Schalter ändert und speichert
- **THEN** wird nur `globalSettings` geschrieben

#### Scenario: Datei profile fehlt

- **GIVEN** für die App gibt es keine Datei `profile`
- **WHEN** der Redakteur im Reiter „Funktionen“ ändert und speichert
- **THEN** wird `globalSettings` gespeichert und `profile` nicht angelegt

### Requirement: Profilseite bearbeiten

Der Reiter „Profilseite“ MUST Kopfbild (`picture.uri`), Dachzeile (`headline`), Titel (`title`) und Beschreibung (`description`) anbieten. Leeren eines Textfelds MUST den jeweiligen Textschlüssel entfernen. Zum Entfernen der Bild-URL MUST die Seite die Aktion „Bild entfernen“ verwenden. Eine geänderte Bild-URL MUST ausschließlich `picture.uri` ändern. Nur „Bild entfernen“ MUST das ganze `picture` entfernen, nach Bestätigung einschließlich des Hinweises auf vorhandenes `aspectRatio`. Der Server MUST bei verändertem Bildbestand zuerst einen Konflikt melden. Nach dem Abgleich MUST er die Löschung bei zusätzlichen Schlüsseln im aktuellen Objekt mit `invalid` ohne Write ablehnen. Die Seite MUST die Aktion bei bekannten zusätzlichen Schlüsseln sperren. Das bestehende Schreibrecht für das registrierte Bildfeld MUST auch für diese Aktion gelten. Eine geänderte Bild-Adresse MUST `https` nutzen und darf keine Zugangsdaten enthalten, sonst `invalid`. Alle anderen Schlüssel von `profile` MUST erhalten bleiben.

#### Scenario: Titel ändern

- **GIVEN** `profile` enthält `webUrl` und `rootRouteName`
- **WHEN** der Redakteur den Titel ändert und speichert
- **THEN** ändert sich nur `title`; `webUrl` und `rootRouteName` bleiben unverändert

#### Scenario: Dachzeile leeren

- **GIVEN** `headline` ist gesetzt
- **WHEN** der Redakteur das Feld leert und speichert
- **THEN** fehlt der Schlüssel `headline` in `profile`

#### Scenario: Bild entfernen

- **GIVEN** `picture` enthält `uri` und `aspectRatio`
- **WHEN** der Redakteur „Bild entfernen“ wählt, das Entfernen der Bildmetadaten bestätigt und speichert
- **THEN** enthält `profile` keinen Schlüssel `picture`

#### Scenario: Bild-Adresse mit Zugangsdaten

- **WHEN** ein Request als Kopfbild eine Adresse mit Benutzername und Passwort setzt
- **THEN** antwortet der Server mit `invalid` und schreibt nichts

#### Scenario: Kopfbild mit unbekannten Metadaten

- **GIVEN** `picture` enthält zusätzlich einen unbekannten Schlüssel
- **WHEN** ein direkter Request das Bild zu entfernen versucht
- **THEN** antwortet der Server mit `invalid` und erhält das ganze Objekt

#### Scenario: Kopfmetadaten nach dem Laden geändert

- **GIVEN** `picture.aspectRatio` wurde seit dem Laden geändert
- **WHEN** der Redakteur die zuvor geladene Bildkonfiguration zu entfernen versucht
- **THEN** meldet der Server einen Konflikt und schreibt nichts

### Requirement: Buttons der Profilseite

Je Eintrag in `subQuery.buttons` MUST die Seite die Beschriftung (`buttonTitle`) und den Schalter „Hervorgehoben“ anbieten. „Hervorgehoben“ MUST umgekehrt zu `invert` sein: fehlend, `null` oder `false` = an; aus schreibt `invert: true`, an schreibt `invert: false`. Die Buttons MUST eine Liste mit fester Struktur nach `add-app-configuration-module-contract` sein; Anzahl, Reihenfolge, Ziel und Symbol MUST erhalten bleiben. Eine geleerte Beschriftung MUST `buttonTitle` entfernen; die App zeigt dann „<Titel> öffnen“.

#### Scenario: Button ohne invert

- **GIVEN** ein Button ohne `invert`
- **WHEN** der Redakteur den Reiter „Profilseite“ öffnet
- **THEN** steht „Hervorgehoben“ auf „an“

#### Scenario: Hervorgehoben aus und wieder an

- **GIVEN** ein Button hat `invert: true`
- **WHEN** der Redakteur „Hervorgehoben“ einschaltet und speichert
- **THEN** steht im Button `invert: false`

#### Scenario: Beschriftung ändern

- **GIVEN** ein Button mit Ziel und Symbol
- **WHEN** der Redakteur die Beschriftung ändert und speichert
- **THEN** ändert sich nur `buttonTitle`; Ziel, Symbol und Position bleiben

### Requirement: Profilfunktionen

Der Reiter „Funktionen“ MUST die Schalter `settings.pushNotifications` und `settings.conversations` sowie den Text `settings.settingsScreenListItemTitles.pushNotifications` anbieten. Fehlt ein Schalter oder ist er `null`, MUST er „aus“ zeigen, und der Hilfetext MUST die Wirkung ohne Angabe nennen. Beginnt der Bereich vor App 5.0.0, MUST der Push-Hilfetext nennen, dass die App bis 4.3.0 die Zeile in den Einstellungen trotzdem zeigt. Der Hilfetext MUST außerdem erklären, dass eine Änderung der Push-Anmeldung erst nach einem Neustart der App wirkt.

#### Scenario: Push ohne Angabe

- **GIVEN** `settings.pushNotifications` fehlt und die Variante gilt ab 5.0.0
- **WHEN** der Redakteur den Reiter „Funktionen“ öffnet
- **THEN** steht der Push-Schalter auf „aus“
- **AND** führt Speichern ohne Änderung zu keinem Write

#### Scenario: Ältere Variante ohne Push-Angabe

- **GIVEN** eine Variante „App 4.1.0 bis vor 5.0.0“ ohne `settings.pushNotifications`
- **WHEN** der Redakteur den Reiter „Funktionen“ öffnet
- **THEN** nennt der Hilfetext, dass die App bis 4.3.0 die Push-Zeile trotzdem zeigt

### Requirement: Anmeldedienst bleibt verborgen

Die Seite MUST `settings.profile` weder anzeigen noch ändern. Kein Wert daraus MUST in Antwort, Konflikt, Fehlermeldung oder Log erscheinen.

#### Scenario: Anmeldedienst unverändert

- **GIVEN** `settings.profile` enthält `clientId` und `clientSecret`
- **WHEN** der Redakteur Push einschaltet und speichert
- **THEN** bleibt `settings.profile` unverändert
- **AND** enthält die Antwort an den Browser keinen Wert aus `settings.profile`

### Requirement: Wirkung je App-Version

Die Felder MUST nach `add-app-configuration-module-contract` Entscheidung 7 mit diesen Mindest-App-Versionen behandelt werden: Profilseite und `conversations` 4.1.0, `pushNotifications` 1.6.0, Bezeichnung 4.1.2.

#### Scenario: Variante vor App 4.1.0

- **GIVEN** die Variante „App 4.0.0 bis vor 4.1.0“ ist freigeschaltet
- **WHEN** der Redakteur den Reiter „Funktionen“ öffnet
- **THEN** ist der Push-Schalter bearbeitbar
- **AND** sind Bezeichnung und Postfach-Schalter schreibgeschützt mit „Wirkt erst ab App 4.1.2.“ bzw. „Wirkt erst ab App 4.1.0.“
