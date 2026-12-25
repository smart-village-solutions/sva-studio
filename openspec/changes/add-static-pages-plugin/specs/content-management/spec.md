## ADDED Requirements

### Requirement: Statische Seiten besitzen einen vollständigen redaktionellen Ablauf

Das Studio SHALL eine Tabelle, einen Onepager und die Detailtabs Inhalt, Verwaltung und Historie für öffentliche HTML-Seiten bieten.

#### Scenario: Statische Seiten in der gemeinsamen Inhaltsverwaltung

- **WHEN** das Mandantenmodul aktiv ist und die Redaktion das passende Studio-Recht besitzt
- **THEN** erscheinen statische Seiten im Inhaltsmenü, in der gemeinsamen Liste und bei Neuanlage, soweit die jeweilige Aktion erlaubt ist
- **AND** der bestehende Mainserver-Abgleich übernimmt pro sichtbarer Variante nur Metadaten mit der exakten Varianten-ID
- **AND** Studio wertet für eingeschränkte Lesescopes die bestätigte Studio-Zuordnung und Variantenmitgliedschaft aus. Ein wirksames `all` umfasst auch gelieferten Altbestand ohne Zuordnung.

#### Scenario: Gespeicherte Variante wechseln oder als Vorlage verwenden

- **WHEN** ein Redakteur eine Variante auswählt oder aus ihr eine neue erstellt
- **THEN** verwendet das Studio die exakte ID der ausgewählten gespeicherten Variante
- **AND** behandelt ungespeicherte Änderungen vor dem Wechsel
- **AND** erstellt die Kopie erst mit ausdrücklich bestätigter Zielversion

#### Scenario: Geöffnete Variante löschen

- **WHEN** ein autorisierter Redakteur die ausgewählte Variante nach Anzeige der Fallback-Wirkung löscht
- **THEN** öffnet Studio die höchste verbleibende Version oder bei leerem Bestand die Tabelle
- **AND** Studio trägt die bestätigte Mutation in die Historie ein oder zeigt an, dass die Aktualisierung der Studio-Daten fehlgeschlagen ist
