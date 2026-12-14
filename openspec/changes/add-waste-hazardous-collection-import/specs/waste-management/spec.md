## ADDED Requirements

### Requirement: Schadstoffmobil-Jahresliste importieren

Das System SHALL CSV-Jahreslisten ohne interne IDs für vorhandene Tourentwürfe verarbeiten und vorhandene Abholorte verwenden.

#### Scenario: Vorschau einer Landkreis-CSV

- **WHEN** eine berechtigte Person eine Jahresliste mit Ortsteil, Datum, Wochentag, Zeit und Standort hochlädt
- **THEN** zeigt Studio geplante Termine und den Abgleich mit dem gewählten Tourentwurf
- **AND** unklare Abholorte müssen vor der Übernahme über eine benannte Auswahl geklärt werden
- **AND** verschiedene Halte am selben Ort und Datum bleiben erhalten

#### Scenario: Korrigierte Jahresliste bestätigen

- **WHEN** die berechtigte Person eine vollständige Vorschau bestätigt
- **THEN** übernimmt der Importjob die ausgewiesenen Änderungen für das Jahr der Datei atomar
- **AND** ein geänderter Datenstand erfordert eine neue Vorschau
- **AND** dieselbe Jahresliste erzeugt keine weiteren Einsätze
