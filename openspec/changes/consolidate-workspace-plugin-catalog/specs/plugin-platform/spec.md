## ADDED Requirements

### Requirement: Benannte Profile nutzen den validierten Workspace-Katalog

Das System MUST die Workspace-Katalogeinträge der Profile `studio` und `ssf` aus demselben validierten Host-Katalog ableiten. Die Ableitung MUST die bestehende Profilzuordnung, die relative Reihenfolge und den Verfügbarkeitszustand der Einträge erhalten. Installierte Einträge MUST aus der bestehenden manifestgeprüften Profilauflösung ergänzt werden.

#### Scenario: Ein Workspace-Plugin wird einmal im Katalog deklariert

- **GIVEN** ein neues Studio-Workspace-Paket ist verknüpft und stellt gültige Route und Action bereit
- **WHEN** ein Entwickler es im zentralen Host-Katalog aktiviert
- **THEN** materialisiert Studio seine Route und Action im Host-Snapshot
- **AND** SSF materialisiert seine Beiträge nicht
- **AND** es ist keine zweite Deklaration in einem benannten TypeScript-Katalog nötig

#### Scenario: Deaktivierte Vorschau bleibt in der Modulübersicht sichtbar

- **GIVEN** Studio führt einen Workspace-Eintrag als `enabled: false` und `availability: in-development`
- **WHEN** der Host Katalog und Snapshot materialisiert
- **THEN** führt die Modulübersicht den Eintrag als Vorschau
- **AND** der Snapshot registriert für ihn keine aktiven Routen, IAM-, Server- oder Job-Beiträge

#### Scenario: Installierter Eintrag folgt dem manifestgeprüften Profil

- **GIVEN** der vorhandene Katalog konfiguriert `application-workspace` für die installierte Studio-Distribution
- **WHEN** die Kataloginputs für Studio, SSF und Custom erzeugt werden
- **THEN** erscheint das Plugin genau einmal im Studio-Katalog
- **AND** die Kataloge von SSF und Custom enthalten diesen Eintrag nicht

### Requirement: Image-Sollinventar folgt dem erwarteten Quellcommit

Die Artefakterzeugung und das Image-Prüfwerkzeug MUST dieselbe Workspace-Profilauswahl verwenden. Das Prüfwerkzeug MUST die Sollauswahl aus dem validierten Host-Katalog des ausdrücklich erwarteten Quellcommits bestimmen. Manifest, physische Pakete und Chunk-Dateien MUST unabhängig aus dem Image erfasst und geprüft werden.

#### Scenario: Ein älteres Image wird mit dem aktuellen Prüfwerkzeug geprüft

- **GIVEN** zwei Quellcommits enthalten unterschiedliche gültige Workspace-Kataloge
- **WHEN** ein Image mit dem erwarteten Quellcommit und dem aktuellen Prüfwerkzeug verifiziert wird
- **THEN** bestimmen die Katalogdaten des erwarteten Commits die Workspace-Sollauswahl
- **AND** das Prüfwerkzeug übernimmt keine Sollauswahl aus dem Image-Manifest oder seinem eigenen Katalogstand

#### Scenario: Der erwartete Katalog ist nicht verfügbar

- **GIVEN** der angegebene Quellcommit, die Katalogdatei oder ihr erwarteter Vertrag ist nicht lesbar
- **WHEN** das Prüfwerkzeug das Sollinventar bestimmt
- **THEN** scheitert die Prüfung mit einer eindeutigen Fehlermeldung
