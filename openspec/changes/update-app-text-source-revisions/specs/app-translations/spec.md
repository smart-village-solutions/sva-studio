## ADDED Requirements

### Requirement: Mindestbestand beim Format-2-Import

Das System MUST die Schlüssel und Werttypen der geprüften Format-2-Ausgangsbasis unabhängig von einem vorhandenen Entwurf prüfen. Dies MUST auch beim Erstimport und beim Wechsel von Format 1 gelten. Zusätzliche kompatible Beschriftungen MUST ohne Erweiterung dieses Mindestbestands importierbar sein.

#### Scenario: Fehlender gewöhnlicher App-Schlüssel

- **GIVEN** es existiert noch kein Format-2-Entwurf
- **WHEN** eine Format-2-Definition ohne `voucher.detailScreen.daily` importiert oder exportiert wird
- **THEN** wird sie als inkompatibel abgewiesen, bevor ein unvollständiger App-Vertrag ausgeliefert wird

## MODIFIED Requirements

### Requirement: Kontrollierter versionierter App-Schlüsselvertrag

Das System MUST App-Schlüssel, erlaubte Werttypen, Platzhalter und Kompatibilität über ein geprüftes Manifestformat registrieren. Kompatible neue oder geänderte normale Texte MUST ohne Änderung am Studio-Code unter demselben Format importierbar sein. Unterschiedliche Inhalte MUST eigene unveränderliche Quellenstände anhand ihrer Manifest-UUID und ihres Digests erhalten. Identische aktuelle Imports MUST idempotent sein. Quellenwechsel MUST die erwartete Draftrevision prüfen und redaktionelle Werte, vorhandene Übersetzungen sowie gewählte Sprachen erhalten. Geänderte deutsche Defaults MUST übernommen werden, ohne manuelle deutsche Overrides zu ersetzen. Bestehende Quell-Digests MUST veraltete Übersetzungen vor neuer Versiegelung erkennen. Neue Funktionsformen oder inkompatible Typ-, Platzhalter- und Baumänderungen MUST abgewiesen werden. Alte versiegelte Textstände MUST an ihrem ursprünglichen Quellenstand gebunden bleiben.

#### Scenario: Weitere Beschriftungen im selben App-Format

- **GIVEN** Studio kennt einen gültigen Format-2-Katalog mit vorhandenen Übersetzungen
- **WHEN** eine berechtigte Person eine kompatible Datei mit zusätzlichen Beschriftungen und unveränderter Formatversion hochlädt
- **THEN** entsteht ein neuer unveränderlicher Quellenstand ohne Verlust bestehender Werte oder Sprachen
- **AND** kann der vollständige später versiegelte Stand exportiert und für die App ausgeliefert werden, ohne eine neue Studio-Prüfsumme zu hinterlegen

#### Scenario: Wiederholung und konkurrierender Quellenwechsel

- **WHEN** dieselbe bereits aktuelle Datei erneut importiert wird
- **THEN** entstehen weder ein neuer Quellenstand noch eine neue Draftrevision
- **AND** kann von zwei unterschiedlichen Quellenwechseln mit derselben erwarteten Draftrevision höchstens einer speichern

#### Scenario: Änderung einer deutschen Quelle

- **WHEN** ein neuer kompatibler Quellenstand einen deutschen Default ändert
- **THEN** wird der Default aktualisiert und bleiben manuelle deutsche Overrides sowie fremdsprachige Werte erhalten
- **AND** verhindern veraltete Quellbindungen eine unbemerkte neue Fremdsprachenfreigabe
