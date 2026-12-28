## ADDED Requirements

### Requirement: Einmaliger Push für Nachrichten
Studio MUST pro Nachricht höchstens einen Push zulassen und vor der Veröffentlichung jeden Versand unterbinden.

#### Scenario: Ankündigung bei Veröffentlichung
- **WHEN** eine Redaktion für eine zukünftige Veröffentlichung den Push bei Veröffentlichung wählt
- **THEN** plant Studio den Versand eine Minute nach der Veröffentlichung

#### Scenario: Freie Terminwahl
- **WHEN** eine Redaktion einen individuellen Termin wählt
- **THEN** muss er nach der Veröffentlichung und in der Zukunft liegen

#### Scenario: Sofortversand
- **WHEN** eine Nachricht veröffentlicht ist oder jetzt veröffentlicht wird
- **THEN** darf die Redaktion auch sofort versenden

#### Scenario: Abbruch
- **WHEN** die Veröffentlichung geändert oder zurückgenommen oder die Nachricht gelöscht wird
- **THEN** stoppt der Versand und bei einer Terminänderung warnt Studio vor der nötigen Neuplanung

#### Scenario: Geänderte Zielgruppe
- **WHEN** sich die Kategorien oder Abholorte einer geplanten Nachricht ändern
- **THEN** stoppt der bisherige Auftrag und die Redaktion muss den Versand neu bestätigen

#### Scenario: Versand erfolgt
- **WHEN** der Mainserver den Versand bestätigt hat
- **THEN** zeigt Studio nur noch den Versandstatus und lehnt weitere Push-Aufträge ab
