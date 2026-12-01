## ADDED Requirements

### Requirement: Redaktionelle HTML-Varianten verwenden den bestehenden Mainserver-Vertrag

Das Studio SHALL die bestehende HTML-Liste, Static-Content-Mutation und `destroyRecord` verwenden. Schreibziel und Rücklesen werden durch die exakte Mainserver-Varianten-ID bestimmt. Die App-Fallback-Semantik bleibt gültig.

#### Scenario: Eine Mutation endet ohne eindeutige Antwort

- **WHEN** der Mainserver-Write ohne eindeutige Bestätigung endet
- **THEN** verwendet Studio einen frischen unabhängigen Readback
- **AND** wiederholt den Write nicht automatisch
- **AND** meldet einen uneindeutigen Ausgang als ungeklärt
