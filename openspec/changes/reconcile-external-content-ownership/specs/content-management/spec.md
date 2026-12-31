## ADDED Requirements

### Requirement: Externe Inhaberwechsel nachziehen

Studio SHALL beim nächsten erfolgreichen Abgleich eines gebundenen Mainserver-Inhalts den frisch bestätigten DataProvider als maßgeblichen Inhaber übernehmen. Veraltete Projektionen, Listenreihenfolge und Anlagehistorie SHALL keine Quelle für eine Rückübertragung sein.

#### Scenario: Bestätigter Wechsel außerhalb von Studio

- **GIVEN** ein früherer bestätigter Provider und ein neuer eindeutig bestätigter Provider derselben Instanz unterscheiden sich
- **WHEN** der nächste Refresh oder Detailnachlauf den Wechsel bestätigt und kein eigener Transfer ihn erklärt
- **THEN** aktualisiert Studio die lokale Inhaberschaft und den Organisationsbezug, invalidiert betroffene Listen und bewertet Zugriffe neu
- **AND** protokolliert Studio einmal „Externe Änderung des Inhabers“ mit vorherigem und neuem Inhaber sowie Erkennungszeitpunkt, ohne dem lesenden Account die Änderung zuzuschreiben
- **AND** bewirkt eine erneute identische Beobachtung keinen weiteren Eintrag

#### Scenario: Externer Inhaber ohne Studio-Konto

- **WHEN** sich der bestätigte Provider ohne eindeutige lokale Bindung ändert
- **THEN** speichert Studio ID und verfügbaren Namen, kennzeichnet den Inhaber als extern und entfernt alte lokale Inhaber- und Organisationsbezüge
- **AND** erscheint auch der Wechsel zwischen zwei externen Providern genau einmal in der Historie

#### Scenario: Ausgangslage ist nicht belegbar

- **GIVEN** der frühere Provider wurde nie bestätigt oder ein Studio-Transfer ist noch ungeklärt
- **WHEN** ein neuer Read vom lokalen Stand abweicht
- **THEN** trennt Studio Erstabgleich und Transfernachlauf von einem externen Wechsel und erfindet weder Verursacher noch Änderungszeitpunkt

#### Scenario: Provider widersprechen sich

- **GIVEN** mehrere Projektionen widersprechen sich oder ein neuerer Stand ist bereits verarbeitet
- **WHEN** die Beobachtung nicht eindeutig aktuell ist
- **THEN** fordert Studio eine erneute Prüfung an und überschreibt weder den neueren Stand noch vergibt es Rechte aus dem Konflikt

### Requirement: Gutscheine gemeinsam mit dem Ort prüfen

Studio SHALL den Inhaber von Gutscheinen nur zusammen mit dem zugehörigen Einlöseort und dessen betroffenen Gutscheinen abgleichen.

#### Scenario: Einheitlicher Wechsel der Gruppe

- **WHEN** der aktuelle Mainserver-Stand für den Ort und alle zugehörigen Gutscheine denselben neuen Provider bestätigt
- **THEN** übernimmt Studio die Zuordnung gemeinsam ohne Änderungen an Bedingungen, Kontingenten und Einlösungen

#### Scenario: Unvollständige oder gemischte Gruppe

- **WHEN** der Ort fehlt, die Gruppe unvollständig ist oder Provider voneinander abweichen
- **THEN** bleibt die Gruppe zur Prüfung offen und Studio führt weder eine Teilkorrektur noch einen eigenständigen Gutscheintransfer aus
