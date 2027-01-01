## ADDED Requirements

### Requirement: Startseite als eigenständiger Beitrag unter Seiten & Navigation

Das Studio MUST den Reiter „Startseite“ unter „Anwendungen → App → Seiten & Navigation“ mit eigenem Plugin und Versionswähler anbieten. Aktivierung, Berechtigungen und Feldzustände MUST auch für direkte API-Aufrufe gelten. Das Studio MUST Elementbibliothek, App-Vorschau und Eigenschaften getrennt zeigen und die gemeinsame JSON-Bearbeitung verwenden.

#### Scenario: Startseite ohne Navigationsrechte

- **GIVEN** nur das aktive Startseiten-Plugin ist lesbar
- **WHEN** die Redaktion „Seiten & Navigation“ öffnet
- **THEN** erreicht sie den Reiter „Startseite“ ohne Zugriff auf die zentrale Hauptnavigation

#### Scenario: Allgemeine Rechte allein genügen nicht

- **GIVEN** eine Rolle hat nur `application-workspace.settings.read` und `.update`
- **WHEN** sie ein Startseiten-Feld über die API ändert
- **THEN** antwortet der Server mit `rejected` und schreibt nichts

### Requirement: Sichtbarkeit ohne homeScreenConfig

Fehlt `homeScreenConfig`, ist es `null` oder leer, MUST die Seite den Standardaufbau der App zeigen. „Abschnitt anzeigen“ MUST dann bei Nachrichten, Orte und Touren und Veranstaltungen `sections.showNews`, `sections.showPointsOfInterestAndTours` bzw. `sections.showEvents` schreiben. `sections.show*: null` MUST als aus erscheinen. Beim Bearbeiten des Standardaufbaus MUST die vorhandene Darstellung der Liste (fehlend, `null` oder leer) unverändert bleiben.

#### Scenario: Veranstaltungen ausblenden

- **GIVEN** `homeScreenConfig` fehlt
- **WHEN** der Redakteur bei „Veranstaltungen“ „Abschnitt anzeigen“ ausschaltet und speichert
- **THEN** steht `sections.showEvents: false` in `globalSettings`
- **AND** wird kein `homeScreenConfig` geschrieben

#### Scenario: Schalter mit null

- **GIVEN** `homeScreenConfig` fehlt und `sections.showNews` ist `null`
- **WHEN** der Redakteur den Reiter „Startseite“ öffnet
- **THEN** steht „Abschnitt anzeigen“ bei „Nachrichten“ auf aus

#### Scenario: Reihenfolge ohne homeScreenConfig

- **GIVEN** `homeScreenConfig` fehlt
- **WHEN** der Redakteur den Reiter „Startseite“ öffnet
- **THEN** sind Reihenfolge und Anzahl schreibgeschützt

### Requirement: Bewusste Umstellung auf einen eigenen Aufbau

Für eine gewählte App ab 4.3.0 MUST „Eigenen Aufbau erstellen“ den wirksamen Standard zunächst lokal als bearbeitbare Abschnittsliste übernehmen. Reihenfolge, Sichtbarkeit einschließlich ausgeblendeter Bereiche, Quellen und geerbte Texte MUST erhalten bleiben. Die Redaktion MUST die Vorschau, die Unterschiede und den Versionsbereich vor dem Speichern bestätigen. Nur bei eindeutig abbildbarem Aufbau und gültiger, nicht leerer Liste darf der Host die Umstellung in der vorhandenen Variante speichern. Die bisherigen `sections`-Werte MUST erhalten bleiben. Diese Grenzen MUST auch bei JSON-Änderungen und direkten Aufrufen gelten.

#### Scenario: Umstellung ohne Änderungen übernehmen

- **GIVEN** App 5.0.0 verwendet den Standardaufbau mit `sections.showEvents: null` in einer auch für ältere Apps wirksamen Variante
- **WHEN** die Redaktion „Eigenen Aufbau erstellen“ wählt und die Übernahme bestätigt
- **THEN** enthält die Liste beim Veranstaltungsblock `show: false` und die bisherigen Quellen und Reihenfolgen bleiben erhalten
- **AND** Apps vor 4.3.0 verwenden weiterhin den unveränderten Standardaufbau

#### Scenario: Abbruch oder unklare Übernahme

- **WHEN** die Redaktion abbricht oder eine wirksame Quelle nicht eindeutig übernommen werden kann
- **THEN** bleibt die gespeicherte Variante unverändert

#### Scenario: Letzter Abschnitt entfällt

- **GIVEN** ein eigener Aufbau enthält nur einen Abschnitt
- **WHEN** die Redaktion diesen entfernt
- **THEN** zeigt Studio vor dem Speichern den wirksamen Standardaufbau und verlangt eine ausdrückliche Bestätigung der Rückkehr

### Requirement: Abschnitte mit homeScreenConfig

Ist `homeScreenConfig` eine nicht leere Liste, MUST die Seite je Eintrag die Reihenfolge, bei bekannten Abschnitten „Abschnitt anzeigen“ (`show`) und bei Nachrichten, Orte und Touren und Veranstaltungen auch die Anzahl (`queryVariables.limit`, ganze Zahl größer 0) bearbeitbar machen. Nicht bearbeitete Schlüssel und unbekannte Einträge MUST erhalten bleiben. Das Studio MUST unterstützte Abschnitte hinzufügen, wiederholen und entfernen können. Der Host MUST Typ, Quelle, Versionsgrenze und Zuständigkeit prüfen und unzulässige neue Einträge zurückweisen. Den Wechsel zum Standardaufbau MUST die Redaktion auch bei einer Änderung im JSON-Modus bestätigen.

#### Scenario: Umsortieren erhält Sonderangaben

- **GIVEN** ein Eintrag hat `publicJsonFile` und `skipLastDivider`
- **WHEN** der Redakteur ihn nach oben verschiebt und speichert
- **THEN** stehen `publicJsonFile` und `skipLastDivider` unverändert im verschobenen Eintrag

#### Scenario: Anzahl der Veranstaltungen

- **GIVEN** der Eintrag `query: "eventRecords"` hat `queryVariables.order`
- **WHEN** der Redakteur die Anzahl auf 5 setzt und speichert
- **THEN** hat der Eintrag `queryVariables.limit: 5`
- **AND** bleibt `queryVariables.order` unverändert

#### Scenario: Unbekannter Eintrag

- **GIVEN** `homeScreenConfig` enthält einen Eintrag mit unbekanntem `type`
- **WHEN** der Redakteur einen anderen Abschnitt ändert und speichert
- **THEN** bleibt der unbekannte Eintrag an seiner Position unverändert

#### Scenario: Zwei Karussells mit verschiedenen Quellen

- **GIVEN** zwei sichtbare Karussells verwenden die Standardquelle und eine eigene Datei über `publicJsonFile`
- **WHEN** die Redaktion für den zweiten Abschnitt eine andere vorhandene Quelle wählt
- **THEN** zeigt die Vorschau die dazu wirksame Variante
- **AND** das Speichern verändert nur den Verweis im zweiten Abschnitt und keinen Inhalt der verlinkten Dateien

#### Scenario: Abweichendes Ziel der Veranstaltungsliste

- **GIVEN** der Startseitenblock enthält einen Filter, den die App beim Öffnen der weiterführenden Liste nicht übernimmt
- **WHEN** die Redaktion die Vorschau prüft
- **THEN** erkennt sie die unterschiedlichen Parameter und Ergebnisse für Block und Ziel

#### Scenario: Zwei Veranstaltungsabschnitte

- **GIVEN** die wirksame Variante unterstützt mehrere Abschnitte
- **WHEN** die Redaktion eine zweite Veranstaltungsliste mit einem anderen Filter ergänzt
- **THEN** behalten beide ihre eigenen Abfragen und die vorhandene Liste ihre Zusatzfelder

#### Scenario: Eingeschränkte Darstellung

- **GIVEN** die Startseite enthält Service und „Über die App“
- **WHEN** die Vorschau zur Tabbar wechselt
- **THEN** kennzeichnet der Editor die ausgeblendeten Abschnitte und erhält ihre Quellen

#### Scenario: Unzulässiger neuer Abschnitt

- **WHEN** ein neuer Abschnitt eine nicht autorisierte Quelle referenziert
- **THEN** lehnt der Host die Änderung vor dem Schreiben ab

### Requirement: Überschrift und Button der Listenblöcke

Bei Orten und Touren sowie Veranstaltungen MUST die Bearbeitung im eigenen Aufbau `title` bzw. `buttonTitle` nur im gewählten Eintrag setzen. „Standardwert verwenden“ MUST ausschließlich den gewählten lokalen Schlüssel entfernen und den wirksamen Wert aus `sections` oder dem App-Standard zeigen. Die Änderung eines gemeinsamen Standardwerts MUST als solche kenntlich sein und vor dem Speichern die betroffenen Abschnitte zeigen. Im Standardaufbau und für gewählte App-Versionen vor 4.3.0 MUST die Bearbeitung die zugehörigen Felder in `sections` verwenden.

#### Scenario: Überschrift ohne eigenen Eintragswert

- **GIVEN** `homeScreenConfig` fehlt und `sections.headlineEvents` fehlt
- **WHEN** der Redakteur die Überschrift auf „Termine im Ort“ setzt und speichert
- **THEN** steht `sections.headlineEvents: "Termine im Ort"`

#### Scenario: Überschrift mit eigenem Eintragswert

- **GIVEN** der Eintrag Veranstaltungen in `homeScreenConfig` hat `title: "Termine"`
- **WHEN** der Redakteur die Überschrift ändert und speichert
- **THEN** ändert sich `title` im Eintrag
- **AND** bleibt `sections.headlineEvents` unverändert

#### Scenario: Zwei Einträge erben Überschrift und Button

- **GIVEN** zwei Veranstaltungsblöcke beziehen beide Texte aus `sections`
- **WHEN** die Redaktion beim zweiten Block Titel und Button ändert
- **THEN** erhält nur dieser Eintrag `title` und `buttonTitle` und die gemeinsamen Werte bleiben unverändert
- **AND** „Standardwert verwenden“ am Titel entfernt nur `title` und erhält den lokalen Button-Text

### Requirement: Wirkung je App-Version

Die Seite MUST die Mindestversionen des Feldregisters beachten. Für eine gewählte App vor 4.3.0 MUST sie den Standardaufbau mit `sections.show*` und den Texten in `sections` bearbeiten, auch wenn die Variante eine Abschnittsliste enthält. Der Host MUST Änderungen am eigenen Aufbau in diesem Kontext zurückweisen. Bei einem Gültigkeitsbereich über die Versionsgrenze hinweg MUST die Seite bei Änderungen in `homeScreenConfig` die Wirkung ab 4.3.0 ausweisen und die Standardwerte für ältere Apps erhalten. Änderungen gemeinsamer Standardtexte MUST ihre Wirkung auf erbende Abschnitte ausweisen.

#### Scenario: Gemischte Variante mit eigenem Aufbau

- **GIVEN** die gewählte Variante schließt App-Versionen vor und ab 4.3.0 ein und `homeScreenConfig` enthält den Abschnitt Veranstaltungen
- **WHEN** der Redakteur den Abschnitt für diese Variante ausblendet und speichert
- **THEN** ändert das Studio nur den Schalter in `homeScreenConfig`
- **AND** nennt die Seite die Wirkung ab 4.3.0 und erhält `sections.showEvents` für ältere Apps

#### Scenario: Variante vor App 4.3.0

- **GIVEN** die Variante gilt „App 4.0.0 bis vor 4.3.0“ und `homeScreenConfig` ist gesetzt
- **WHEN** ein Request die Reihenfolge von `homeSections` ändert
- **THEN** antwortet der Server mit `rejected`, Grund `belowMinAppVersion`

#### Scenario: Überschrift vor App 4.3.0

- **GIVEN** die Variante gilt „App 4.0.0 bis vor 4.3.0“ und der Eintrag für Veranstaltungen in `homeScreenConfig` hat ein eigenes `title`
- **WHEN** die Redaktion die Überschrift der Veranstaltungen ändert und speichert
- **THEN** schreibt das Studio `sections.headlineEvents` und lässt `homeScreenConfig` unverändert

#### Scenario: Schalter vor App 4.3.0

- **GIVEN** die Variante gilt „App 4.0.0 bis vor 4.3.0“ und `homeScreenConfig` ist gesetzt
- **WHEN** der Redakteur bei „Nachrichten“ „Abschnitt anzeigen“ ausschaltet und speichert
- **THEN** steht `sections.showNews: false` in `globalSettings`
