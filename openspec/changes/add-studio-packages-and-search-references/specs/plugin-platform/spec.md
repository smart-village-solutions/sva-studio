## ADDED Requirements

### Requirement: Package-Katalog und Detailansicht im Studio

Das Studio SHALL ausgelieferte Packages und geplante Kandidaten in einem gemeinsamen Katalog anzeigen. Es SHALL die Kartenansicht nach Fachgebieten gruppieren und eine Tabellenansicht ohne Beschreibung anbieten. Details SHALL Zweck und Verfügbarkeit erläutern und bei vorhandenen Rechten Einstellungen anbieten. Ausgelieferte Plugins SHALL die Versionshinweise zur ausgelieferten Version anzeigen.

#### Scenario: Vorschau für geplante Packages

- **WHEN** ein Studio-Betreiber die Planungsvorschau auswählt
- **THEN** stehen alle 52 Planungskandidaten mit Beschreibung und Detailansicht bereit
- **AND** die Planungsvorschau enthält keine Aktivierungsaktionen und Versionsangaben

### Requirement: Mandantengebundene Suchverweise

Das Studio SHALL berechtigten Betreibern ermöglichen, Suchverweise mit Titel, Suchbegriffen, Beschreibung und HTTPS-Ziel als Entwurf zu speichern, zu veröffentlichen, zu aktualisieren und zurückzunehmen. Das Studio SHALL für die Projektion die bestehende Meilisearch-Schnittstelle des Tenants und deren auf den Verweisindex beschränkten Schlüssel verwenden. Die Studiosuche SHALL Treffer aus diesem Index anhand der aktuellen veröffentlichten Revision des aktiven Mandanten serverseitig bestätigen und gemeinsam mit regulären Treffern verarbeiten.

#### Scenario: Veröffentlichung und Rücknahme

- **WHEN** ein berechtigter Betreiber einen Verweis veröffentlicht und dessen Indexauftrag erfolgreich ist
- **THEN** erscheint der passende Treffer im aktiven Mandanten in der gemeinsamen Studiosuche
- **AND** eine Rücknahme blendet den Treffer auch bei verzögerter Indexaktualisierung aus

#### Scenario: Unvollständige Indexabfrage

- **WHEN** nur der Index der Suchverweise ausfällt
- **THEN** zeigt die Studiosuche verfügbare reguläre Treffer und kennzeichnet das Gesamtergebnis als unvollständig
