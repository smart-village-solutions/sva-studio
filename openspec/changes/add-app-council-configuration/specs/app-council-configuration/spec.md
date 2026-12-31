## ADDED Requirements

### Requirement: Seite Ratsinformation unter App › Module

Das Studio MUST die Seite „Ratsinformation“ unter App › Module mit einer Kachel in der Modul-Übersicht bereitstellen. Die Seite MUST zu einem eigenen Plugin gehören. Lesen MUST das Leserecht dieses Plugins und ein aktives Plugin erfordern, Speichern zusätzlich sein Schreibrecht, nach `add-app-configuration-module-contract`.

#### Scenario: Von der Übersicht zur Ratsinformation

- **GIVEN** ein Nutzer mit dem Leserecht des Plugins öffnet „App“ › „Module“
- **WHEN** er die Kachel „Ratsinformation“ wählt
- **THEN** öffnet sich die Seite mit dem Feld „GraphQL-Endpunkt des Ratsinformations-Dienstes“

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht das Schreibrecht des Plugins
- **WHEN** er die Seite öffnet
- **THEN** ist das Feld schreibgeschützt und es gibt kein Speichern

### Requirement: Adresse des Ratsinformations-Dienstes

Die Seite MUST `settings.oParl.uri` als optionales Feld für den GraphQL-Endpunkt anbieten. Client und Server MUST geänderte Werte nach der vorhandenen `httpsUrl`-Regel aus Wetter prüfen. Ungültige Änderungen MUST `invalid` ohne Write ergeben. Unveränderter Bestand MUST erhalten bleiben. Fehlt der Wert oder ist er `null`, MUST der Hilfetext nennen, dass die Ratsinformation der App dann nur einen Fehlertext zeigt. Leeren des Felds und „Festlegung entfernen“ MUST den Schlüssel entfernen. Die Seite MUST NOT `null` schreiben.

#### Scenario: Ohne Angabe

- **GIVEN** `settings.oParl.uri` fehlt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist das Feld leer und der Hilfetext nennt das Verhalten der App
- **AND** wird ohne Änderung nichts geschrieben

#### Scenario: Adresse entfernen

- **GIVEN** `settings.oParl.uri` ist gesetzt
- **WHEN** der Redakteur das Feld leert und speichert
- **THEN** fehlt der Schlüssel `uri` in `settings.oParl`

#### Scenario: Ungültige GraphQL-Adresse

- **WHEN** ein direkter Request eine GraphQL-Adresse ohne HTTPS oder mit Zugangsdaten speichert
- **THEN** antwortet der Server mit `invalid` und behält die bisherige Adresse

### Requirement: Andere Schlüssel bleiben erhalten

Die Seite MUST nur `settings.oParl.uri` in `globalSettings` über den gemeinsamen Abgleich ändern. `settings.oParl.KarlsruheUri`, `.MannheimUri`, `.StuttgartUri` und alle übrigen Schlüssel MUST erhalten bleiben und werden nicht angezeigt.

#### Scenario: Städte-Adressen bleiben erhalten

- **GIVEN** `settings.oParl` enthält `uri` und `KarlsruheUri`
- **WHEN** der Redakteur die Adresse ändert und speichert
- **THEN** ist `settings.oParl.KarlsruheUri` unverändert

### Requirement: Wirkung je App-Version

Die Seite MUST den Versionswähler aus `add-app-version-selection` für `globalSettings` zeigen. Das Feld MUST die Mindest-App-Version 3.0.0 nach `add-app-configuration-module-contract` einhalten.

#### Scenario: Variante vor 3.0.0

- **GIVEN** die gewählte Variante gilt nur für Apps vor 3.0.0
- **WHEN** ein Save `settings.oParl.uri` ändert
- **THEN** antwortet der Server mit `rejected`, Grund `belowMinAppVersion`, und schreibt nichts
