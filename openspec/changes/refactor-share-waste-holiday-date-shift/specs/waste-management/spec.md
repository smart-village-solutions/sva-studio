## ADDED Requirements

### Requirement: Studio-Vorschau und öffentlicher Kalender teilen die Berechnung der Feiertagsverschiebung

Das System SHALL die Verschiebung eines normalisierten Abholdatums durch eine ausgewählte Feiertagsregel für Studio-Vorschau und öffentlichen Abfallkalender mit derselben browserfähigen Implementierung berechnen. Normalisierung der Eingaben, Regelauswahl, Anwendungsreihenfolge und Hinweise auf unvollständige Regeln SHALL beim jeweiligen Verbraucher bleiben; die Regelauswahl darf sich zwischen den Verbrauchern unterscheiden.

#### Scenario: Gleiche ausgewählte Regel ergibt dasselbe Datum

- **WHEN** Studio-Vorschau und öffentlicher Kalender dieselbe ausgewählte Feiertagsregel auf dasselbe normalisierte Datum anwenden
- **THEN** ergibt sich in beiden dasselbe Datum
- **AND** ein vorgezogener Termin, der auf einen Sonntag fiele, liegt auf dem Samstag davor
- **AND** eine Restwochen-Regel wirkt nur innerhalb der montagsbasierten Woche des Feiertags, ab dem Feiertag beim Verschieben und bis zum Feiertag beim Vorziehen
- **AND** das gilt für die ausgewählte Regel auch, wenn die Woche über den Jahreswechsel reicht

#### Scenario: Verbraucherspezifische Schritte bleiben erhalten

- **WHEN** für einen Termin manuelle Tour- oder globale Verschiebungen und Feiertagsregeln gelten
- **THEN** wendet der öffentliche Kalender die Feiertagsregeln weiterhin nach den manuellen Verschiebungen und in gespeicherter Reihenfolge an
- **AND** der öffentliche Kalender ignoriert Regeln ohne Geltungsumfang, Verschiebungsrichtung oder gültiges Datum
- **AND** Studio weist weiterhin auf unvollständige Regeln hin, die einen berechneten Termin betreffen würden
