## ADDED Requirements

### Requirement: Gutschein-Seite unter App › Module mit eigenen Plugin-Rechten

Das Studio MUST die Detailseite `/app-configuration/modules/vouchers` hinter der Modul-Übersicht für Mandantennutzer mit Modul `app` und dem Recht `vouchers.appConfiguration.read` des Plugins `vouchers` bereitstellen. Speichern MUST zusätzlich `vouchers.appConfiguration.update` erfordern. Der Host MUST diese Rechte serverseitig prüfen; Inhaltsrechte und `application-workspace.settings.*` allein MUST NOT genügen.

#### Scenario: Von der Übersicht zu Gutschein

- **GIVEN** ein Redakteur mit Leserecht öffnet „App“ › „Module“
- **WHEN** er die Kachel „Gutschein“ wählt
- **THEN** öffnet sich die Gutschein-Seite mit den Kacheln der Gutschein-Startseite

### Requirement: Datei voucherHome über den gemeinsamen Abgleich

Die Seite MUST die Datei `voucherHome` aller App-Versionen über den gemeinsamen Abgleich lesen und schreiben. Fehlt die Datei, MUST die Seite „Nicht festgelegt“ mit einer Erklärung zeigen und MUST NOT die Datei anlegen.

#### Scenario: Datei fehlt

- **GIVEN** für die App gibt es keine Datei `voucherHome`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt sie „Nicht festgelegt“ und eine Erklärung ohne Reiter
- **AND** findet kein Write statt

#### Scenario: Wurzel ist keine Liste

- **GIVEN** `voucherHome` ist kein Array
- **WHEN** der Redakteur die Seite öffnet
- **THEN** meldet die Seite „nicht unterstützt“ und nichts ist bearbeitbar

### Requirement: Kacheln bearbeiten und Bestand erhalten

Die Seite MUST je Kachel einen Reiter in der Reihenfolge der Datei zeigen und MUST NOT Kacheln anlegen, entfernen oder umsortieren. Sie MUST je Kachel Kachelbild, Screenreader-Text, Titel der Liste, Kopfbild, Kategorie-Auswahl, Anzahl pro Ladevorgang und Sortierung bearbeitbar machen. Alle übrigen Schlüssel einer Kachel MUST beim Speichern erhalten bleiben.

#### Scenario: Bearbeiten erhält Kategorien

- **GIVEN** die zweite Kachel enthält `params.queryVariables.categoryIds`
- **WHEN** der Redakteur ihren Titel ändert und speichert
- **THEN** ändert sich nur `params.title`
- **AND** enthält sie `categoryIds` unverändert

#### Scenario: Anzahl der Kacheln bleibt

- **GIVEN** `voucherHome` enthält drei Kacheln
- **WHEN** der Redakteur die Seite öffnet
- **THEN** gibt es drei Reiter und keine Aktion zum Hinzufügen, Entfernen oder Umsortieren

#### Scenario: Pflichtangabe fehlt

- **WHEN** der Screenreader-Text einer Kachel leer ist
- **THEN** zeigt das Feld einen Fehler, der Reiter dieser Kachel ist markiert und Speichern ist nicht möglich

#### Scenario: Unbekannte Sortierung

- **GIVEN** eine Kachel hat `order: "publicationDate_DESC"`
- **WHEN** der Redakteur die Seite öffnet und etwas anderes ändert und speichert
- **THEN** zeigt die Sortierung „Eigene Sortierung“
- **AND** bleibt der Wert unverändert

### Requirement: Kacheln mit anderem Ziel nur anzeigen

Kacheln, deren `routeName` nicht `VoucherIndex` oder deren `params.query` nicht `vouchers` ist, MUST schreibgeschützt erscheinen. 

#### Scenario: Kachel zur Karte

- **GIVEN** eine Kachel hat `routeName: "Map"`
- **WHEN** der Redakteur ihren Reiter wählt
- **THEN** sieht er den Hinweis „Diese Kachel öffnet keine Gutscheinliste“ und keine bearbeitbaren Felder

### Requirement: Ein gemeinsames Speichern

Die Seite MUST alle Änderungen mit „Einstellungen speichern“ übernehmen; die Kachelliste gilt bei Konflikten als ein Feld.

#### Scenario: Konflikt bei den Kacheln

- **GIVEN** `voucherHome` wurde nach dem Laden an anderer Stelle geändert
- **WHEN** der Redakteur ebenfalls eine Kachel ändert und speichert
- **THEN** zeigt die Seite „Meine Änderung“ oder „Stand im Mainserver“ für die ganze Liste
- **AND** wird erst nach der Entscheidung mit „Abgleich bestätigen“ geschrieben

### Requirement: Einstellungen gelten für alle App-Versionen

Die Seite MUST ohne Versionswähler arbeiten und Änderungen in jede Variante der bearbeiteten Datei der Kommune schreiben, nach den Regeln aus `add-app-weather-configuration` (Entscheidung 4): unterschiedliche Werte am Feld kennzeichnen, je Variante mit Konfliktprüfung schreiben, Teilfehler melden, bei nicht lesbarer Versionsnummer Speichern sperren.

#### Scenario: Speichern in alle Varianten

- **GIVEN** es gibt die bearbeitete Datei für „2.1.0“ und „3.0.0“
- **WHEN** der Redakteur auf der Seite „Gutschein“ eine Einstellung ändert und speichert
- **THEN** enthalten beide Varianten den neuen Wert
