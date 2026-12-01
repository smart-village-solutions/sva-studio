## ADDED Requirements

### Requirement: Statische Seiten besitzen einen vollständigen redaktionellen Ablauf

Das Studio SHALL eine Tabelle, einen Onepager und die Detailtabs Inhalt, Verwaltung und Historie für öffentliche HTML-Seiten bieten.

#### Scenario: Gespeicherte Variante wechseln oder als Vorlage verwenden

- **WHEN** ein Redakteur eine Variante auswählt oder aus ihr eine neue erstellt
- **THEN** verwendet das Studio die exakte ID der ausgewählten gespeicherten Variante
- **AND** behandelt ungespeicherte Änderungen vor dem Wechsel
- **AND** erstellt die Kopie erst mit ausdrücklich bestätigter Zielversion

#### Scenario: Geöffnete Variante löschen

- **WHEN** ein autorisierter Redakteur die ausgewählte Variante nach Anzeige der Fallback-Wirkung löscht
- **THEN** öffnet Studio die höchste verbleibende Version oder bei leerem Bestand die Tabelle
- **AND** die Historie erfasst die bestätigte Studio-Mutation
