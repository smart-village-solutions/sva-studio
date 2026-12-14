## ADDED Requirements

### Requirement: Keine Modulseite für Bürgerbeteiligung / Consul

Das Studio MUST NOT eine Modulseite oder Kachel „Bürgerbeteiligung / Consul“ anbieten und MUST NOT einen Consul-Schlüssel in der App-Konfiguration anlegen (#2204 Z. 19; Carsten, 14.12.2026).

#### Scenario: Modul-Übersicht

- **WHEN** ein Redakteur die Modul-Übersicht öffnet
- **THEN** zeigt sie keine Kachel „Bürgerbeteiligung / Consul“

#### Scenario: Speichern einer anderen Seite

- **GIVEN** `globalSettings` enthält keinen Consul-Schlüssel
- **WHEN** ein Redakteur auf einer anderen Seite speichert
- **THEN** enthält `globalSettings` weiterhin keinen Consul-Schlüssel

### Requirement: Einstieg ins Modul gehört zur Navigation

Navigationseinträge auf Consul-Screens MUST bei der Navigation (#2183) bleiben; dieser Change MUST NOT Navigationseinträge schreiben (#2204 Z. 19).

#### Scenario: Consul-Eintrag

- **GIVEN** die Navigation enthält einen Eintrag auf `ConsulHomeScreen`
- **WHEN** ein Redakteur auf einer Modulseite speichert
- **THEN** bleibt der Eintrag unverändert
