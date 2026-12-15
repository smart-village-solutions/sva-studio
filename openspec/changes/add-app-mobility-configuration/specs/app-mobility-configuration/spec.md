## ADDED Requirements

### Requirement: Seite ÖPNV und Mobilität in einem eigenen Plugin

Das Studio MUST die Seite `/app-configuration/modules/mobility` unter „App“ › „Module“ bereitstellen. Die Seite MUST zu einem eigenen Plugin gehören. Lesen MUST das Leserecht dieses Plugins und ein aktives Plugin erfordern, Speichern zusätzlich sein Schreibrecht. Rechte je Feld, Feldzustände und Versionswähler gelten nach `add-app-configuration-module-contract`.

#### Scenario: Von der Übersicht zu ÖPNV und Mobilität

- **GIVEN** ein Nutzer mit dem Leserecht des Plugins öffnet „App“ › „Module“
- **WHEN** er die Kachel „ÖPNV und Mobilität“ wählt
- **THEN** öffnet sich die Seite „ÖPNV und Mobilität“

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht das Schreibrecht des Plugins
- **WHEN** er die Seite öffnet
- **THEN** sind alle Felder schreibgeschützt und es gibt kein Speichern

### Requirement: Nur freigegebene Pfade ändern

Die Seite MUST nur `settings.bbnavi`, `settings.bus.uri`, `.apiKey`, `.areaId` und `.initialFilter` in `globalSettings` ändern. `settings.bus.federalState`, `settings.busBb`, die Datei `bb-bus-top10` und alle übrigen Pfade MUST erhalten bleiben.

#### Scenario: Alter BUS-Anschluss bleibt erhalten

- **GIVEN** `settings.busBb` enthält `uri`, `isMultiCity` und `v2.karlsruheAreaId`
- **WHEN** der Redakteur die Adresse des Routenplaners ändert und speichert
- **THEN** sind `settings.busBb` und `settings.bus.federalState` nach dem Speichern unverändert

### Requirement: Adressen und Gebiet

Die Seite MUST `settings.bbnavi` und `settings.bus.uri` als Textfelder und `settings.bus.areaId` als Zahlenfeld anbieten. Client und Server MUST geänderte Adressen mit der vorhandenen `httpsUrl`-Regel aus Wetter prüfen. Der Hilfetext für `bbnavi` MUST nennen, dass die App Adresskoordinaten an das gewählte Ziel übergibt. Ein geleertes Textfeld und „Festlegung entfernen“ MUST den Schlüssel entfernen. Der Hilfetext MUST den dann geltenden App-Standard nennen.

Fehlt ein von der App unterstütztes `settings.bus.federalState`, MUST die Seite die Einrichtung von BUS sperren und auf die Mainserver-Pflege des Bundeslands hinweisen. Der Server MUST die Voraussetzung nach dem Abgleich bei Änderungen zur Einrichtung von BUS prüfen. Das Entfernen der BUS-Adresse zusammen mit einem vorhandenen Schlüssel MUST weiterhin möglich sein. Die Routenplaner-Felder MUST von dieser Prüfung unabhängig bleiben.

#### Scenario: BUS ohne gültiges Bundesland

- **GIVEN** in der gewählten Variante fehlt `settings.bus.federalState` oder die App unterstützt dessen Wert nicht
- **WHEN** ein direkter Save eine BUS-Verbindung einrichten will
- **THEN** antwortet der Server mit `invalid` und schreibt nichts
- **AND** nennt die Seite die notwendige Pflege des Bundeslands im Mainserver

#### Scenario: Routenplaner entfernen

- **GIVEN** `settings.bbnavi` ist gesetzt
- **WHEN** der Redakteur das Feld leert und speichert
- **THEN** entfernt der Abgleich nur den Schlüssel `settings.bbnavi`
- **AND** zeigt die App keinen Link zum Routenplaner

#### Scenario: Gebiet fehlt

- **GIVEN** `settings.bus.areaId` fehlt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** nennt der Hilfetext, dass die App dann kein Gebiet vorauswählt

### Requirement: Zugangsschlüssel als Geheimnis

`settings.bus.apiKey` MUST die Feldart Geheimnis nach `add-app-weather-configuration` Entscheidung 8 und `add-app-configuration-module-contract` Entscheidung 6 nutzen. Der Wert MUST NOT an den Browser, in Konflikte, Fehlermeldungen oder Logs gelangen. Die App erhält `globalSettings` einschließlich eines gesetzten BUS-Schlüssels. Die Seite MUST bei der Eingabe darauf hinweisen und eine Bestätigung verlangen, dass der Schlüssel für die App-Auslieferung und die angezeigte BUS-Origin freigegeben ist. Wechselt die normalisierte Origin, MUST ein vorhandener Schlüssel im selben Save ausdrücklich entfernt oder durch einen für das neue Ziel bestätigten Schlüssel ersetzt werden. Wird die BUS-Adresse entfernt, MUST ein vorhandener Schlüssel mit entfernt werden. Der Server MUST diese Regeln nach den Konfliktentscheidungen prüfen und MUST einen Schlüssel nur für die bestätigte Origin speichern.

#### Scenario: Schlüssel ist hinterlegt

- **GIVEN** `settings.bus.apiKey` ist gesetzt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt das Feld nur, dass ein Schlüssel hinterlegt ist
- **AND** enthält keine Antwort der Studio-API den Wert

#### Scenario: BUS-Ziel mit bestehendem Schlüssel ändern

- **GIVEN** ein BUS-Ziel und ein Schlüssel sind gesetzt
- **WHEN** ein Request die BUS-Origin ändert und den Schlüssel unverändert lässt
- **THEN** antwortet der Server mit `invalid` und schreibt weder Adresse noch Schlüssel

#### Scenario: BUS-Adresse hat sich seit der Schlüsseleingabe geändert

- **GIVEN** der Redakteur hat einen Schlüssel für die geladene Origin bestätigt
- **WHEN** der abgeglichene Stand eine andere Origin enthält
- **THEN** verwirft der Server den Save ohne Write und verlangt eine Bestätigung für das tatsächliche Ziel

### Requirement: Startansicht der BUS-Startseite

Die Seite MUST `settings.bus.initialFilter` als geordnete Mehrfachauswahl aus `lifeSituations`, `search`, `aToZ` und `top10` anbieten. Die Seite MUST den Zustand `null` anzeigen (`add-app-configuration-module-contract` Entscheidung 6). „Festlegung entfernen“ und das Abwählen aller Ansichten MUST den Schlüssel löschen; dann gilt der App-Standard. Das Studio MUST NOT `null` oder `[]` schreiben.

#### Scenario: Reihenfolge der Startansicht

- **WHEN** der Redakteur „Suche“ und „Lebenslagen“ wählt, „Lebenslagen“ nach oben schiebt und speichert
- **THEN** enthält `settings.bus.initialFilter` `["lifeSituations", "search"]`

#### Scenario: Startansicht entfernen

- **GIVEN** `settings.bus.initialFilter` ist gesetzt
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** fehlt der Schlüssel `initialFilter` in `settings.bus`
- **AND** zeigt die App Lebenslagen, Suche und A–Z

#### Scenario: Startansicht ist `null`

- **GIVEN** `settings.bus.initialFilter` ist `null`
- **WHEN** der Redakteur die Seite öffnet, beim Zustand `null` „Festlegung entfernen“ wählt und speichert
- **THEN** fehlt der Schlüssel `initialFilter` in `settings.bus`
- **AND** zeigt die App Lebenslagen, Suche und A–Z

#### Scenario: Alle Ansichten abgewählt

- **GIVEN** `settings.bus.initialFilter` ist `["top10"]`
- **WHEN** der Redakteur „Top 10“ abwählt und speichert
- **THEN** fehlt der Schlüssel `initialFilter` in `settings.bus`
- **AND** enthält `settings.bus` weder `null` noch `[]` unter `initialFilter`

### Requirement: Wirkung erst ab App 5.0.0

Die Felder unter `settings.bus` MUST die Mindest-App-Version 5.0.0 tragen, `settings.bbnavi` 2.1.3, und nach `add-app-configuration-module-contract` Entscheidung 7 behandelt werden.

#### Scenario: Variante für App 4.3.0

- **GIVEN** der Redakteur hat eine Variante gewählt, die nur App-Versionen vor 5.0.0 betrifft
- **WHEN** er die Seite öffnet
- **THEN** sind die BUS-Felder schreibgeschützt mit dem Hinweis „Wirkt erst ab App 5.0.0.“
