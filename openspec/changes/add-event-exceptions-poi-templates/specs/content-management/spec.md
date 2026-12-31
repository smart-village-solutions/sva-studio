## ADDED Requirements

### Requirement: Serienausnahmen
Das Studio MUST die Wiederholung wirksam schalten und mehrere Ausnahmen einer Serie dauerhaft zur Bearbeitung anbieten.

#### Scenario: Wochenmarkt mit Ausfällen
- **WHEN** die Redaktion für fünf Mittwoche zwei Ausnahmen auswählt und speichert
- **THEN** zeigt der Kalender drei Termine und der erneut geöffnete Editor beide Ausnahmen
- **AND** nach Entfernen einer Ausnahme und Speichern erscheinen vier Termine

### Requirement: Veranstaltungsort aus POI
Das Studio MUST eine optionale, mandantengebundene POI-Verknüpfung unterstützen.

#### Scenario: Veranstaltungsort wechseln
- **WHEN** die Redaktion einen zugänglichen POI per Name sucht und auswählt
- **THEN** sieht sie die Ortsdaten und nach dem Speichern und Öffnen dieselbe Zuordnung
- **AND** sie kann den POI wechseln oder entfernen und den Ort manuell pflegen

#### Scenario: Fremde ID
- **WHEN** ein Schreibversuch eine unzugängliche POI-ID enthält
- **THEN** wird keine neue Verknüpfung gespeichert

### Requirement: Benannte Veranstaltungsvorlagen
Das Studio MUST eindeutig benannte Vorlagen unabhängig von Veranstaltungen speichern, anzeigen, bearbeiten und löschen können.

#### Scenario: Lesung mehrfach anlegen
- **WHEN** die Redaktion eine Vorlage beim Anlegen auswählt
- **THEN** übernimmt sie Titel, Beschreibung, Kategorien, Ort, POI, Veranstalter, Kontakte, Preise, Teilnahmebedingungen, Medienreferenzen, Links und Uhrzeiten soweit vorhanden
- **AND** Datum, Veröffentlichungsstatus, Push und Datensatzidentität werden nicht übernommen
- **AND** Änderungen am neuen Termin lassen die Vorlage unverändert und die Vorlage erscheint nie im Kalender
