## ADDED Requirements

### Requirement: Seite „Ehrenamt“ unter App › Module

Das Studio MUST die Seite `/app-configuration/modules/volunteer` hinter der Modul-Übersicht bereitstellen. Die Seite MUST zu einem eigenen Plugin gehören; Rechte, Feldzustände und Versionen MUST nach `add-app-configuration-module-contract` gelten. Leitdokument MUST `globalSettings` sein, Folgedokumente die drei Kachel-Dateien.

#### Scenario: Von der Übersicht zum Ehrenamt

- **GIVEN** ein Nutzer mit dem Leserecht des Ehrenamt-Plugins öffnet „App“ › „Module“
- **WHEN** er die Kachel „Ehrenamt“ wählt
- **THEN** öffnet sich die Seite „Ehrenamt“

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Ehrenamt-Plugin ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen

### Requirement: Kacheln nur beschriften und ordnen

Für `volunteerHomeTiles`, `volunteerHomeTiles-loggedIn` und `volunteerPersonalTiles` MUST die Seite nur die Reihenfolge und `accessibilityLabel` ändern, in `volunteerPersonalTiles` zusätzlich `title`. Ein geleertes `title` oder `accessibilityLabel` MUST den Schlüssel nur entfernen, wenn die Kachel mit dem jeweils anderen Wert einen nicht leeren zugänglichen Namen behält. Client und Server MUST Änderungen ohne verbleibenden Namen als Feldfehler ablehnen. Der Server MUST die endgültige Beschriftung nach dem Abgleich prüfen. Bloßes Umsortieren und Änderungen anderer Kacheln MUST namenlosen Altbestand erhalten. Alle übrigen Schlüssel, auch `params.title`, MUST erhalten bleiben.

#### Scenario: Umsortieren erhält Schlüssel

- **GIVEN** eine Kachel enthält `tile`, `routeName`, `params.query` und `params.rootRouteName`
- **WHEN** der Redakteur sie nach unten verschiebt und speichert
- **THEN** steht sie an der neuen Stelle mit unveränderten übrigen Schlüsseln

#### Scenario: Beschriftung leeren

- **GIVEN** eine Kachel in `volunteerPersonalTiles` hat `title` und `accessibilityLabel`
- **WHEN** der Redakteur `title` leert und speichert
- **THEN** fehlt `title` in der Kachel, `accessibilityLabel` und `params.title` bleiben

#### Scenario: Letzte Beschreibung einer Bildkachel geleert

- **GIVEN** eine Bildkachel hat nur `accessibilityLabel` als Namen
- **WHEN** ein Request den Wert entfernt
- **THEN** antwortet der Server mit `invalid` und schreibt die Datei nicht

### Requirement: Kacheln nicht hinzufügen, entfernen oder umleiten

Ändert ein Request `routeName` oder `params.query`, zeigt `origin` auf einen Eintrag mit anderer Kennung; der Server MUST ohne Write mit `rejected`, Grund `invalidOrigin`, antworten (Vertrag Entscheidung 8). Enthält ein Request einen neuen Eintrag (`origin: null`) oder fehlt ein Eintrag des geladenen Stands, MUST der Server ohne Write mit `rejected` und dem modulspezifischen Grund `tileStructureChanged` antworten (Vertrag Entscheidung 5).

#### Scenario: Kachel hinzufügen per API

- **WHEN** ein Request einen neuen Eintrag in `volunteerHomeTiles` enthält
- **THEN** antwortet der Server mit `rejected`, Grund `tileStructureChanged`, und schreibt nichts

#### Scenario: Kachel entfernen per API

- **WHEN** ein Request einen Eintrag des geladenen Stands von `volunteerPersonalTiles` weglässt
- **THEN** antwortet der Server mit `rejected`, Grund `tileStructureChanged`, und schreibt nichts

#### Scenario: Ziel ändern per API

- **WHEN** ein Request `routeName` einer Kachel ändert und `origin` auf ihren geladenen Eintrag zeigt
- **THEN** antwortet der Server mit `rejected`, Grund `invalidOrigin`, und schreibt nichts

### Requirement: Abgleich je Kachel

Die Kachel-Listen MUST als Listen mit fester Struktur nach `add-app-configuration-module-contract` abgeglichen werden. Kennung einer Kachel MUST `routeName` zusammen mit `params.query` sein. Fehlt eine Kachel-Datei, MUST das Studio sie nicht anlegen.

#### Scenario: Beschriftung bei fremder Änderung an anderer Kachel

- **GIVEN** seit dem Laden hat jemand im Mainserver die Beschriftung einer anderen Kachel geändert, Struktur und Kennungen sind gleich
- **WHEN** der Redakteur eine Beschriftung ändert und speichert
- **THEN** wird seine Änderung ohne Konflikt geschrieben und die fremde bleibt erhalten

### Requirement: Ehrenamts-Termine zeigen

Die Seite MUST `hdvt.events` in `globalSettings` als Schalter „Ehrenamts-Termine zeigen“ anbieten. Der Hilfetext MUST die Wirkung nennen: Widget und Startseite ab App 3.0.0, Veranstaltungsliste ab App 3.3.0 (`EventRecords.js` Z. 76). Fehlend und `null` MUST als aus erscheinen, mit dem Zusatz „Ohne Angabe gilt: aus.“; ohne Änderung MUST nichts geschrieben werden. Fehlt `hdvt`, MUST der Abgleich ihn beim Einschalten anlegen; Nachbarn in `hdvt` MUST erhalten bleiben.

#### Scenario: Einschalten ohne `hdvt`

- **GIVEN** `hdvt` fehlt in `globalSettings`
- **WHEN** der Redakteur den Schalter einschaltet und speichert
- **THEN** enthält `globalSettings` `hdvt.events: true`

#### Scenario: Nachbar bleibt

- **GIVEN** `hdvt` enthält `reporting: true`
- **WHEN** der Redakteur den Schalter ausschaltet und speichert
- **THEN** enthält `hdvt` `events: false` und weiter `reporting: true`

### Requirement: Ein Speichern für alle Dateien

Die Seite MUST Änderungen an `globalSettings` und den Kachel-Dateien mit einem „Einstellungen speichern“ nach den Regeln für mehrere Dateien aus `add-app-configuration-module-contract` übernehmen. Eine unveränderte Datei MUST NOT geschrieben werden.

#### Scenario: Nur ein Dokument geändert

- **WHEN** der Redakteur nur eine Beschriftung im persönlichen Bereich ändert und speichert
- **THEN** wird nur `volunteerPersonalTiles` geschrieben
