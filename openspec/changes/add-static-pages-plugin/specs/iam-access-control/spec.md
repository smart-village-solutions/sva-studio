## ADDED Requirements

### Requirement: Statische Seiten haben variantenübergreifende Studio-Inhaberschaft

Studio SHALL Bearbeiten und Löschen unabhängig nach `own`, `organization` und `all` autorisieren. Für statische Seiten gilt die dauerhafte Studio-Zuordnung im verifizierten Mainserver-Kontext als Quelle der Inhaberschaft. Die Übertragung erfordert `content.transferOwnership` und umfasst alle Varianten der Seite.

#### Scenario: Nicht zugeordneter Altbestand

- **WHEN** ein Benutzer mit `own` oder `organization` einen nicht zugeordneten Altbestand ändern oder löschen will
- **THEN** lehnt Studio die Mutation ab
- **AND** der Bestand kann mit wirksamer Transferberechtigung im Scope `all` ausdrücklich zugeordnet werden

#### Scenario: Eigentum wird übertragen

- **WHEN** eine wirksame Transferberechtigung die ganze Seite an einen zulässigen Ziel-Principal derselben Instanz überträgt
- **THEN** gelten Update- und Delete-Scope für jede Variante anhand der neuen Zuordnung
- **AND** der Mainserver-Inhalt bleibt erhalten
