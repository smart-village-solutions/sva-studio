## ADDED Requirements

### Requirement: Keine Modulseite für Klima-Taler

Das Studio MUST NOT eine Modulseite oder Kachel „Klima-Taler“ anbieten (#2202 Z. 34; Carsten, 14.12.2026).

#### Scenario: Modul-Übersicht

- **WHEN** ein Redakteur die Modul-Übersicht öffnet
- **THEN** zeigt sie keine Kachel „Klima-Taler“

### Requirement: Klima-Taler-Werte bleiben erhalten

Der gemeinsame Abgleich MUST `settings.klima-taler` mit allen Kindern beim Speichern anderer Seiten unverändert erhalten und MUST NOT den Bereich anlegen, wenn er fehlt (#2202 Z. 29–30).

#### Scenario: Andere Einstellung gespeichert

- **GIVEN** `settings.klima-taler.offers` enthält `categoryId`, `dataProviderId` und `source`
- **WHEN** ein Redakteur auf einer anderen Seite speichert
- **THEN** sind die drei Werte samt Typ unverändert

#### Scenario: Bereich fehlt

- **GIVEN** `settings.klima-taler` fehlt
- **WHEN** ein Redakteur auf einer anderen Seite speichert
- **THEN** legt der Abgleich `settings.klima-taler` nicht an
