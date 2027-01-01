## ADDED Requirements

### Requirement: Gemeinsame Vorschauversion für Seiten und Navigation

Außerhalb der nachfolgend beschriebenen Modulseiten MUST „Seiten & Navigation“ dieselbe Vorschauversion über alle drei Reiter beibehalten. Beim Einstieg und nach einem Kontextwechsel MUST die eindeutig bestätigte aktuelle App-Version des Mandanten vorausgewählt sein. Ohne Bestätigung MUST die Redaktion eine Vorschauversion wählen. Die höchste Konfigurationsnummer allein reicht dafür nicht aus. Eine ältere App-Version oder ältere Quellvariante MUST bis zur expliziten Freischaltung der Quelle schreibgeschützt sein. Ein Wechsel der Quelle oder Version MUST die Freischaltung aufheben. Ungespeicherte Eingaben MUST den Versionswechsel verhindern. Nach Neuladen oder Verlassen des Bereichs MUST wieder die Einstiegsregel gelten.

#### Scenario: Spätere Konfiguration als ausgelieferte App

- **GIVEN** für den Mandanten ist App 5.0.0 bestätigt und es existiert eine Variante ab 9.9.9
- **WHEN** die Redaktion von „Startseite“ zu „Navigationsseiten“ wechselt
- **THEN** bleibt die Vorschau bei 5.0.0 und jede Quelle zeigt ihren eigenen Gültigkeitsbereich

#### Scenario: Unbekannter Auslieferungsstand

- **GIVEN** keine aktuelle App-Version ist eindeutig bestätigt
- **WHEN** die Redaktion „Seiten & Navigation“ öffnet
- **THEN** fordert Studio vor der Bearbeitung zur Auswahl auf und bezeichnet keine Konfigurationsnummer als ausgelieferte Version

### Requirement: Ein Versionswähler für den Bereich App › Module

Das Studio MUST auf der Modul-Übersicht und allen Modul-Detailseiten unter `/app-configuration/modules` einen Wähler „App-Version“ für die Varianten der bearbeiteten Datei anzeigen. Die Auswahl MUST je Konfigurationsdatei gelten und beim Seitenwechsel innerhalb des Bereichs für dieselbe Datei erhalten bleiben. Lesen und Schreiben MUST ausschließlich die Auswahl der jeweils bearbeiteten Datei verwenden.

#### Scenario: Auswahl bleibt im Bereich

- **GIVEN** ein Redakteur hat auf der Modul-Übersicht eine Variante gewählt
- **WHEN** er die Detailseite „Wetter“ öffnet
- **THEN** zeigt der Wähler dieselbe Variante
- **AND** bearbeitet die Seite das Dokument dieser Variante

#### Scenario: Wechsel zwischen Dateien

- **GIVEN** ein Redakteur hat in Wetter eine ältere Variante von `globalSettings` gewählt und zum Bearbeiten freigeschaltet
- **WHEN** er Gutschein öffnet und zu Wetter zurückkehrt
- **THEN** verwendet Gutschein nur die Auswahl oder den Standard aus `voucherHome` und keine Freischaltung von Wetter
- **AND** Wetter zeigt wieder die gewählte Variante schreibgeschützt

### Requirement: Hinweis zur gewählten Version

Auf Modulseiten MUST bei einer eindeutigen neuesten Variante unter dem Wähler ein grüner Hinweis „Aktuelle Version“ mit ihrem Gültigkeitsbereich stehen. Bei ausschließlich unversionierter Datei MUST der Hinweis „Änderungen gelten für alle App-Versionen“ lauten. Bei einer älteren Variante MUST ein gelber Hinweis „Ältere Version“ stehen, der die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ selbst enthält.

#### Scenario: Aktuelle Version

- **WHEN** ein Redakteur eine Modulseite öffnet
- **THEN** zeigt sie den grünen Hinweis „Aktuelle Version“

#### Scenario: Aktionen im Hinweis

- **WHEN** der Redakteur eine ältere Variante wählt
- **THEN** stehen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im gelben Hinweiskasten
- **AND** zeigen die Felder keine Aktionen und es gibt kein Speichern, bis die Version freigeschaltet ist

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

Auf Modulseiten MUST ohne Auswahl die neueste Variante der jeweiligen Datei gelten. Bei Gleichstand auf der höchsten Nummer MUST die automatische Auswahl leer bleiben. Die Seite MUST eine explizite Lesewahl verlangen. Die Auswahl MUST NOT in URL oder Browser-Speicher abgelegt werden. Neuladen, Benutzer-, Instanz- oder Organisationswechsel und das Verlassen des Bereichs MUST auf die neueste Variante zurücksetzen.

#### Scenario: Zurück nach Verlassen des Bereichs

- **GIVEN** ein Redakteur hat eine ältere Variante gewählt
- **WHEN** er eine Seite außerhalb von App › Module öffnet und danach zurückkehrt
- **THEN** ist die neueste Variante gewählt

### Requirement: Ältere Varianten zunächst schreibgeschützt

Ist auf einer Modulseite eine ältere Variante gewählt, MUST die Seite den Hinweis „Ältere Version“ mit ihrem Gültigkeitsbereich zeigen und alle Felder schreibgeschützt darstellen. Erst die Aktion „Diese Version bearbeiten“ MUST die Felder freischalten; danach MUST der Hinweis „Sie bearbeiten eine ältere Version“ lauten. Ein Versions- oder Dateiwechsel MUST die Freischaltung aufheben.

#### Scenario: Ältere Variante öffnen

- **GIVEN** ein Redakteur mit Schreibrecht wählt „App 2.1.0 bis vor 3.0.0“
- **WHEN** die Seite lädt
- **THEN** sind die Felder schreibgeschützt und „Diese Version bearbeiten“ ist sichtbar

#### Scenario: Freischalten

- **WHEN** der Redakteur „Diese Version bearbeiten“ wählt
- **THEN** sind die Felder bearbeitbar
- **AND** lautet der Hinweis „Sie bearbeiten eine ältere Version“

### Requirement: Speichern in älterer Variante bestätigen

Speichern in einer älteren Variante MUST eine Bestätigung verlangen, die den Gültigkeitsbereich nennt. Die Rückmeldung nach dem Speichern MUST den Gültigkeitsbereich nennen. Auf Modulseiten MUST das Speichern in der neuesten Variante ohne Dialog erfolgen. In „Seiten & Navigation“ bleiben die Bestätigungen für Strukturänderungen und öffentliche Auswirkungen erforderlich.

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

Lässt sich eine Versionsnummer der bearbeiteten Datei nicht nach `Gem::Version` lesen, MUST der Wähler statt Bereichen einen Fehler zeigen, der die betroffene Variante nennt und erklärt, dass die App dann keine Einstellungen bekommt. Speichern MUST für diese Datei gesperrt sein, bis die Nummer korrigiert oder die Variante gelöscht ist.

#### Scenario: Nummer mit Zusatz

- **GIVEN** eine Variante hat die Version `v3`
- **WHEN** die Seite lädt
- **THEN** zeigt sie statt des Wählers den Fehler „Eine Variante hat eine ungültige Versionsnummer (v3)“ mit Verweis auf „App-Konfiguration“
- **AND** ist Speichern gesperrt

### Requirement: Doppelte Versionsnummern nur lesend

Doppelte Nummern MUST gekennzeichnet und nur lesend sein. Ist die höchste Nummer doppelt, MUST die Seite warnen und MUST NOT eine Bearbeitungsfreigabe für diese Varianten anbieten.

#### Scenario: Doppelte Nummer

- **GIVEN** zwei Varianten haben die Versionen `2.1` und `2.1.0`
- **WHEN** der Wähler die Bereiche berechnet
- **THEN** sind beide als doppelt gekennzeichnet und nur lesend
- **AND** bleibt die automatische Auswahl leer, wenn dies die höchsten Nummern sind
