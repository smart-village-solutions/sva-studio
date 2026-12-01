## ADDED Requirements

### Requirement: Versionswähler nur auf versionsabhängigen Seiten

Das Studio MUST den Wähler „App-Version“ im Seitenkopf von Seiten anzeigen, deren Inhalt je App-Version unterschiedlich sein muss (zuerst Startseite und Navigation). Modulseiten unter App › Module MUST NOT einen Wähler zeigen; sie schreiben in alle Varianten.

#### Scenario: Startseite mit Wähler

- **GIVEN** ein Redakteur öffnet eine versionsabhängige Seite, z. B. die Startseite
- **WHEN** die Seite lädt
- **THEN** zeigt der Seitenkopf den Wähler „App-Version“ mit der neuesten Variante
- **AND** bearbeitet die Seite das Dokument dieser Variante

#### Scenario: Modulseite ohne Wähler

- **WHEN** ein Redakteur eine Modulseite unter App › Module öffnet
- **THEN** gibt es keinen Versionswähler

### Requirement: Gültigkeitsbereich statt Versionsnummer

Der Wähler MUST jede Variante mit dem Bereich der App-Versionen benennen, für den der Mainserver sie ausliefert: die höchste Variante „ab {{Version}} (neueste)“, jede andere „{{Version}} bis vor {{nächste Version}}“, die unversionierte „Ältere Apps (ohne Version)“ oder, ohne versionierte Varianten, „Alle App-Versionen“. Die Berechnung MUST der Auswahlregel des Mainservers entsprechen und Versionsnummern genau wie `Gem::Version` vergleichen, einschließlich Vorabversionen.

#### Scenario: Drei Varianten

- **GIVEN** `globalSettings` existiert unversioniert, mit Version `2.1.0` und mit Version `3.0.0`
- **WHEN** der Redakteur den Wähler öffnet
- **THEN** sieht er „App ab 3.0.0 (neueste)“, „App 2.1.0 bis vor 3.0.0“ und „Ältere Apps (ohne Version)“

#### Scenario: Numerische Sortierung

- **GIVEN** Varianten mit den Versionen `2.9.0` und `2.10.0`
- **WHEN** der Wähler die Bereiche berechnet
- **THEN** gilt `2.10.0` als neueste

#### Scenario: Vorabversion

- **GIVEN** Varianten mit den Versionen `2.0.0` und `2.1.0-beta`
- **WHEN** der Wähler die Bereiche berechnet
- **THEN** gilt `2.1.0-beta` als neueste und „2.0.0 bis vor 2.1.0-beta“ für die andere
- **AND** entspricht das der Variante, die der Mainserver einer App 2.1.0 ausliefert

### Requirement: Standard ist die neueste Variante, die Auswahl wird nicht gespeichert

Ohne Auswahl MUST die neueste Variante gelten. Die Auswahl MUST NOT in URL oder Browser-Speicher abgelegt werden. Neuladen, Benutzer-, Instanz- oder Organisationswechsel und das Verlassen der Seite MUST auf die neueste Variante zurücksetzen.

#### Scenario: Zurück nach Verlassen der Seite

- **GIVEN** ein Redakteur hat eine ältere Variante gewählt
- **WHEN** er eine andere Seite öffnet und danach zurückkehrt
- **THEN** ist die neueste Variante gewählt

### Requirement: Ältere Varianten zunächst schreibgeschützt

Ist eine ältere Variante gewählt, MUST die Seite den Hinweis „Ältere Version“ mit ihrem Gültigkeitsbereich zeigen und alle Felder schreibgeschützt darstellen. Erst die Aktion „Diese Version bearbeiten“ MUST die Felder freischalten; danach MUST der Hinweis „Sie bearbeiten eine ältere Version“ lauten. Ein Versionswechsel MUST die Freischaltung aufheben.

#### Scenario: Ältere Variante öffnen

- **GIVEN** ein Redakteur mit Schreibrecht wählt „App 2.1.0 bis vor 3.0.0“
- **WHEN** die Seite lädt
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

Solange ungespeicherte Änderungen bestehen, MUST jede Aktion gesperrt sein, die die Variante wechselt: der Versionswähler und der Button „Zur neuesten Version wechseln“. Nach Speichern oder Verwerfen MUST beide wieder bedienbar sein.

#### Scenario: Gesperrter Wechsel

- **GIVEN** der Redakteur hat eine Einstellung geändert, aber nicht gespeichert
- **WHEN** er den Versionswähler bedienen will
- **THEN** ist der Wähler deaktiviert und der Hilfetext nennt den Grund

#### Scenario: Banner-Button gesperrt

- **GIVEN** der Redakteur hat eine ältere Variante freigeschaltet und ein Feld geändert, aber nicht gespeichert
- **WHEN** er „Zur neuesten Version wechseln“ bedienen will
- **THEN** ist der Button deaktiviert und nennt den Grund
- **AND** wechselt er die Variante erst, nachdem die Änderung gespeichert oder verworfen ist

### Requirement: Abweichende Werte anzeigen

Weicht der Wert eines Felds in einer anderen auswertbaren Variante ab, MUST die Seite am Feld „In {{Anzahl}} anderen Version(en) abweichend“ anzeigen und auf Anforderung den Wert je Variante nennen. Bei Geheimnisfeldern MUST nur der Zustand verglichen und angezeigt werden.

#### Scenario: Abweichung bei einem Schalter

- **GIVEN** ein Feld der Seite ist in der neuesten Variante `true` und in der gewählten Variante `false`
- **WHEN** der Redakteur die Seite mit der gewählten Variante öffnet
- **THEN** zeigt das Feld „In 1 anderen Version abweichend“
- **AND** nennt das Aufklappen „App ab 3.0.0 (neueste): eingeschaltet“

### Requirement: Nicht lesbare Versionsnummern als Fehler der ganzen Auswahl

Lässt sich eine Versionsnummer der bearbeiteten Datei nicht nach `Gem::Version` lesen, MUST der Wähler statt Bereichen einen Fehler zeigen, der die betroffene Variante nennt und erklärt, dass die App dann keine Einstellungen bekommt. Speichern MUST für diese Datei gesperrt sein, bis die Nummer korrigiert oder die Variante gelöscht ist. Doppelte Nummern MUST gekennzeichnet und nur lesend sein.

#### Scenario: Nummer mit Zusatz

- **GIVEN** eine Variante hat die Version `v3`
- **WHEN** die Seite lädt
- **THEN** zeigt sie statt des Wählers den Fehler „Eine Variante hat eine ungültige Versionsnummer (v3)“ mit Verweis auf „App-Konfiguration“
- **AND** ist Speichern gesperrt

#### Scenario: Doppelte Nummer

- **GIVEN** zwei Varianten haben die Versionen `2.1` und `2.1.0`
- **WHEN** der Wähler die Bereiche berechnet
- **THEN** sind beide als doppelt gekennzeichnet und nur lesend
