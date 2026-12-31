## ADDED Requirements

### Requirement: Externe Inhaber ohne lokale Rechte führen

Studio SHALL unbekannte und mehrdeutige Provider als externe Inhaber führen. Der Inhaltsabgleich SHALL weder ein Konto anlegen noch aus Anzeigename, Benutzerrolle oder E-Mail eine Identität ableiten.

#### Scenario: Fehlende oder mehrdeutige Identität

- **WHEN** der neue Provider eindeutig feststeht, aber keine eindeutige verifizierte Bindung in der Instanz existiert
- **THEN** entfallen bisherige Inhaberrechte und Studio vergibt keine neuen persönlichen oder organisatorischen Inhaberrechte
- **AND** bleibt der aktuelle Provider für berechtigte Leser sichtbar

#### Scenario: Spätere eindeutige Zuordnung

- **WHEN** eine eindeutige verifizierte Bindung an eine Person oder Organisation derselben Instanz vorliegt
- **THEN** übernimmt Studio die Bindung auch bei gleicher Quellversion ohne erneuten Inhaberwechsel und ohne Aktivierung eines gesperrten Zugangs

#### Scenario: Administrativ bestätigte Person

- **WHEN** die Benutzerverwaltung nach Klärung einer externen Identität ausdrücklich einen stillen Zugang vorbereitet
- **THEN** ist der Zugang inaktiv, ohne Rollen, Gruppen, Einladung oder neuen Mainserver-Provider
- **AND** bleiben Aktivierung und verifizierte Bindung getrennte Schritte
