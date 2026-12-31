## ADDED Requirements

### Requirement: Registrierte Inhaltstypen bestimmen die verfügbaren CRUD-Scopes

Das Plugin-SDK MUST je registriertem Inhaltstyp die unterstützten Aktionen und ihre Berechtigungsschlüssel typisiert beschreiben. Jeder Datensatz hat fachlich genau einen Inhaber, ein persönliches Konto oder eine Organisation. Die Plattform MUST die verfügbaren Scopes unabhängig von Rollenbelegungen ableiten und die übermittelten Inhaberinformationen zentral auswerten. Plugins dürfen keine eigenen Scope-Listen oder abweichenden Scope-Regeln definieren.

#### Scenario: Plugin ohne Inhalte

- **WHEN** ein Plugin keine Inhaltstypen registriert
- **THEN** verlangt Studio keine Inhaltsaktionen oder Inhaberangaben und lässt dessen sonstige Rechte unverändert

#### Scenario: Unterschiedliche Fähigkeiten desselben Plugins

- **GIVEN** ein Plugin registriert zwei Typen, von denen nur einer Delete unterstützt
- **WHEN** Studio die Berechtigungsmetadaten erstellt
- **THEN** bietet nur dieser Typ Delete an
- **AND** jede deklarierte Read-, Update- oder Delete-Aktion unterstützt genau `own`, `organization` und `all`
- **AND** Create hat keine Scope-Auswahl und fehlende Aktionen werden nicht ergänzt

#### Scenario: Verbindliche Prüfung der tatsächlichen Registrierung

- **WHEN** der bestehende Vertragstest alle registrierten Typen einschließlich neu hinzugekommener Plugins durchläuft
- **THEN** erkennt er fehlende Scopes, unzulässige Create-Auswahl und zusätzlich erfundene Aktionen ohne gepflegte Typenliste
- **AND** eine Änderung der Rechte der Standardredaktion ändert das Ergebnis nicht
- **AND** Touren unterstützen alle drei Scopes für Read, Update und Delete und statische Seiten für Read
