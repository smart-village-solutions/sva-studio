## ADDED Requirements

### Requirement: Ein Versionswähler für den Bereich App › Module

Das Studio MUST auf der Modul-Übersicht und allen Modul-Detailseiten unter `/app-configuration/modules` einen Wähler „App-Version“ für die Varianten von `globalSettings` anzeigen. Die Auswahl MUST für den ganzen Bereich gelten und beim Seitenwechsel innerhalb des Bereichs erhalten bleiben.

#### Scenario: Auswahl bleibt im Bereich

- **GIVEN** ein Redakteur hat auf der Modul-Übersicht eine Variante gewählt
- **WHEN** er die Detailseite „Wetter“ öffnet
- **THEN** zeigt der Wähler dieselbe Variante
- **AND** bearbeitet die Seite das Dokument dieser Variante

### Requirement: Gültigkeitsbereich statt Versionsnummer

Der Wähler MUST jede Variante mit dem Bereich der App-Versionen benennen, für den der Mainserver sie ausliefert: die höchste Variante „ab {{Version}} (neueste)“, jede andere „{{Version}} bis vor {{nächste Version}}“, die unversionierte „Ältere Apps (ohne Version)“ oder, ohne versionierte Varianten, „Alle App-Versionen“. Die Berechnung MUST der Auswahlregel des Mainservers entsprechen.

#### Scenario: Drei Varianten

- **GIVEN** `globalSettings` existiert unversioniert, mit Version `2.1.0` und mit Version `3.0.0`
- **WHEN** der Redakteur den Wähler öffnet
- **THEN** sieht er „App ab 3.0.0 (neueste)“, „App 2.1.0 bis vor 3.0.0“ und „Ältere Apps (ohne Version)“

#### Scenario: Numerische Sortierung

- **GIVEN** Varianten mit den Versionen `2.9.0` und `2.10.0`
- **WHEN** der Wähler die Bereiche berechnet
- **THEN** gilt `2.10.0` als neueste

### Requirement: Standard ist die neueste Variante, die Auswahl wird nicht gespeichert

Ohne Auswahl MUST die neueste Variante gelten. Die Auswahl MUST NOT in URL oder Browser-Speicher abgelegt werden. Neuladen, Benutzer-, Instanz- oder Organisationswechsel und das Verlassen des Bereichs MUST auf die neueste Variante zurücksetzen.

#### Scenario: Zurück nach Verlassen des Bereichs

- **GIVEN** ein Redakteur hat eine ältere Variante gewählt
- **WHEN** er eine Seite außerhalb von App › Module öffnet und danach zurückkehrt
- **THEN** ist die neueste Variante gewählt

### Requirement: Ältere Varianten zunächst schreibgeschützt

Ist eine ältere Variante gewählt, MUST die Seite den Hinweis „Ältere Version“ mit ihrem Gültigkeitsbereich zeigen und alle Felder schreibgeschützt darstellen. Erst die Aktion „Diese Version bearbeiten“ MUST die Felder freischalten; danach MUST der Hinweis „Sie bearbeiten eine ältere Version“ lauten. Ein Versionswechsel MUST die Freischaltung aufheben.

#### Scenario: Ältere Variante öffnen

- **GIVEN** ein Redakteur mit Schreibrecht wählt „App 2.1.0 bis vor 3.0.0“
- **WHEN** die Detailseite lädt
- **THEN** sind die Felder schreibgeschützt und „Diese Version bearbeiten“ ist sichtbar

#### Scenario: Freischalten

- **WHEN** der Redakteur „Diese Version bearbeiten“ wählt
- **THEN** sind die Felder bearbeitbar
- **AND** lautet der Hinweis „Sie bearbeiten eine ältere Version“

### Requirement: Speichern in älterer Variante bestätigen

Speichern in einer älteren Variante MUST eine Bestätigung verlangen, die den Gültigkeitsbereich nennt. Die Rückmeldung nach dem Speichern MUST den Gültigkeitsbereich nennen. Speichern in der neuesten Variante MUST ohne Dialog erfolgen.

#### Scenario: Bestätigt speichern

- **GIVEN** der Redakteur hat eine ältere Variante freigeschaltet und geändert
- **WHEN** er „Einstellungen speichern“ und im Dialog „Für ältere Version speichern“ wählt
- **THEN** wird nur diese Variante geschrieben
- **AND** meldet die Seite „Gespeichert für App 2.1.0 bis vor 3.0.0“

#### Scenario: Abbrechen

- **WHEN** der Redakteur im Dialog „Abbrechen“ wählt
- **THEN** findet kein Write statt und die Änderungen bleiben im Formular

### Requirement: Wechsel nur ohne ungespeicherte Änderungen

Solange ungespeicherte Änderungen bestehen, MUST der Versionswähler gesperrt sein.

#### Scenario: Gesperrter Wechsel

- **GIVEN** der Redakteur hat eine Einstellung geändert, aber nicht gespeichert
- **WHEN** er den Versionswähler bedienen will
- **THEN** ist der Wähler deaktiviert und der Hilfetext nennt den Grund

### Requirement: Abweichende Werte anzeigen

Weicht der Wert eines Felds in einer anderen auswertbaren Variante ab, MUST die Seite am Feld „In {{Anzahl}} anderen Version(en) abweichend“ anzeigen und auf Anforderung den Wert je Variante nennen. Bei Geheimnisfeldern MUST nur der Zustand verglichen und angezeigt werden.

#### Scenario: Abweichung bei Unwetterwarnungen

- **GIVEN** `showAlerts` ist in der neuesten Variante `true` und in der gewählten Variante `false`
- **WHEN** der Redakteur die Wetter-Seite der gewählten Variante öffnet
- **THEN** zeigt das Feld „In 1 anderen Version abweichend“
- **AND** nennt das Aufklappen „App ab 3.0.0 (neueste): eingeschaltet“

### Requirement: Nicht einordbare Versionsnummern kennzeichnen

Eine Variante mit einer Versionsnummer, die nicht eindeutig einordbar ist, oder mit einer doppelten Nummer MUST als solche gekennzeichnet, MUST NOT vorausgewählt und MUST NOT bearbeitbar sein. Die Seite MUST auf die Korrektur unter „App-Konfiguration“ verweisen.

#### Scenario: Nummer mit Zusatz

- **GIVEN** eine Variante hat die Version `v3`
- **WHEN** der Wähler die Bereiche berechnet
- **THEN** erscheint sie als „Version v3 – nicht eindeutig einordbar“
- **AND** ist sie nicht die neueste und nur lesend
