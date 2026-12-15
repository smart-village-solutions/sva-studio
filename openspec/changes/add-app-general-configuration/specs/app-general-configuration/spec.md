## ADDED Requirements

### Requirement: Seite „Allgemein“ unter App

Das Studio MUST die Seite `/app-configuration/general` mit dem Seitenleisten-Eintrag „Allgemein“ unter „App“ bereitstellen, mit den Reitern „Standort“ und „Intro“. Die Seite MUST zu einem eigenen Plugin gehören. Lesen MUST das Leserecht dieses Plugins und ein aktives Plugin erfordern, Speichern zusätzlich sein Schreibrecht. Der Server MUST das auch bei direkten API-Aufrufen prüfen.

#### Scenario: Aus der Seitenleiste zu Allgemein

- **GIVEN** ein Nutzer mit dem Leserecht des Allgemein-Plugins
- **WHEN** er unter „App“ den Eintrag „Allgemein“ wählt
- **THEN** öffnet sich die Seite „Allgemein“ mit den Reitern „Standort“ und „Intro“

#### Scenario: Feld nur noch auf Allgemein

- **WHEN** ein Nutzer „App-Konfiguration“ öffnet
- **THEN** sieht er dort nicht mehr „Alternative Standortwahl“

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Allgemein-Plugin ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht des Allgemein-Plugins, aber nicht das Schreibrecht
- **WHEN** er die Seite öffnet
- **THEN** sind alle Felder ausgegraut und es gibt kein Speichern

### Requirement: Standortfunktionen nur über den eigenen Schalter einschalten

Die Seite MUST einen Schalter „Standortfunktionen der App“ für `settings.locationService` anbieten. Er MUST der Feldart „Objekt-Schalter“ aus `add-app-configuration-module-contract` folgen; Ausschalten MUST `false` schreiben. Der Abgleich MUST NOT `settings.locationService` beim Schreiben eines Unterwerts anlegen, auch nicht bei direkten API-Aufrufen; ein solcher Save MUST mit `invalid`, Feldfehler `requiresEnabled`, ohne Write enden.

#### Scenario: Unterwert ohne Standortfunktionen

- **GIVEN** `settings.locationService` fehlt
- **WHEN** ein Save nur „Alternative Standortwahl anbieten“ setzt
- **THEN** antwortet der Server mit `invalid` und dem Feldfehler `requiresEnabled`
- **AND** bleibt die Datei unverändert

#### Scenario: Ausschalten

- **GIVEN** `settings.locationService` ist ein Objekt
- **WHEN** der Redakteur den Schalter ausschaltet, den Dialog bestätigt und speichert
- **THEN** steht in der Datei `settings.locationService: false`

#### Scenario: Ausschalten mit unbekannten Angaben

- **GIVEN** `settings.locationService` enthält `sortByDistance`
- **WHEN** der Redakteur den Reiter „Standort“ öffnet
- **THEN** ist der Schalter „Standortfunktionen der App“ gesperrt mit dem Hinweis, dass das SVS-Team ihn im Mainserver ausschalten kann

#### Scenario: Unterfelder bei ausgeschaltetem Schalter

- **GIVEN** der Schalter „Standortfunktionen der App“ ist aus
- **WHEN** der Redakteur den Reiter „Standort“ öffnet
- **THEN** sind „Alternative Standortwahl anbieten“ und der Ersatzstandort ausgeblendet

#### Scenario: Bestehender Standortwert fehlt oder ist null

- **GIVEN** `settings.locationService` fehlt oder ist `null`
- **WHEN** der Redakteur den Reiter „Standort“ öffnet
- **THEN** steht der Schalter auf „aus“ und der Hilfetext nennt die weiterhin sichtbare Schaltfläche „Mein Standort“ im Mängelmelder
- **AND** löst das Laden keinen Write aus

### Requirement: Alternative Standortwahl und Ersatzstandort

Bei eingeschalteten Standortfunktionen MUST die Seite den Schalter „Alternative Standortwahl anbieten“ und den Ersatzstandort als Breitengrad (−90 bis 90) und Längengrad (−180 bis 180) anbieten. Beide Werte MUST ungleich 0 sein und MUST nur gemeinsam gespeichert oder entfernt werden. `sortByDistance`, `tours` und unbekannte Schlüssel MUST erhalten bleiben.

#### Scenario: Ersatzstandort entfernen

- **GIVEN** `defaultAlternativePosition` ist gesetzt
- **WHEN** der Redakteur den Ersatzstandort entfernt und speichert
- **THEN** fehlt der Schlüssel `defaultAlternativePosition` in der Datei, ohne leeres Objekt

#### Scenario: Ersatzstandort unvollständig

- **WHEN** der Redakteur nur den Breitengrad einträgt
- **THEN** zeigt das Feld Längengrad einen Fehler und das Speichern ist nicht möglich

#### Scenario: Ersatzstandort 0

- **WHEN** ein Save den Breitengrad 0 setzt
- **THEN** antwortet der Server mit `invalid` und schreibt nichts

#### Scenario: Sortierung bleibt erhalten

- **GIVEN** `settings.locationService.sortByDistance` ist `false`
- **WHEN** der Redakteur den Ersatzstandort ändert und speichert
- **THEN** bleibt `sortByDistance: false` in der Datei

### Requirement: Intro-Schalter und Folien

Die Seite MUST den Schalter „Intro beim ersten Start zeigen“ (`settings.onboarding`) und die Folien aus `appIntroSlides` als Liste anbieten. Je geänderter Folie MUST Titel, Text und ein `https`-Bild ohne Zugangsdaten gesetzt sein. „Beim Weiterblättern“ MUST nur „Nichts weiter“ und die vier Aktionen der App anbieten. Die Datenschutz-Datei MUST nur bei „Datenschutz zustimmen lassen“ erscheinen und MUST eine Auswahl aus den HTML-Seiten des Mainservers sein; ein Bestandswert ohne passende Seite MUST erhalten bleiben.

#### Scenario: Folie ohne Bild

- **WHEN** der Redakteur bei einer Folie das Bild leert
- **THEN** zeigt das Feld Bild einen Fehler und Speichern ist nicht möglich

#### Scenario: Bild mit Zugangsdaten

- **WHEN** ein Save für eine Folie das Bild `https://nutzer:passwort@example.org/a.png` setzt
- **THEN** antwortet der Server mit `invalid` und schreibt nichts

#### Scenario: Aktion auf der letzten Folie

- **WHEN** die letzte Folie „Standort abfragen“, „Mitteilungen erlauben lassen“ oder „Nutzungsstatistik abfragen“ hat
- **THEN** zeigt sie den Hinweis „Auf der letzten Folie führt die App keine Aktion aus.“

#### Scenario: Ungültige Folie im Bestand

- **GIVEN** eine Folie hat `onLeaveSlide: "camera"`
- **WHEN** der Redakteur den Reiter „Intro“ öffnet
- **THEN** zeigt die Folie das Badge „Wird in der App nicht angezeigt“ mit Grund
- **AND** bleibt der Wert beim Speichern anderer Änderungen erhalten

#### Scenario: Datenschutz-Datei wählen

- **WHEN** der Redakteur bei einer Folie „Datenschutz zustimmen lassen“ wählt
- **THEN** erscheint das Feld Datenschutz-Datei mit den HTML-Seiten des Mainservers zur Auswahl

#### Scenario: Umsortieren erhält unbekannte Felder

- **GIVEN** Folie 2 enthält `video`
- **WHEN** der Redakteur Folie 2 nach oben verschiebt und speichert
- **THEN** steht die Folie an erster Stelle und enthält weiter `video`

### Requirement: Ein Speichern für beide Dateien

Die Seite MUST Änderungen aus beiden Reitern mit einem „Einstellungen speichern“ übernehmen, nach den Regeln für mehrere Dateien aus `add-app-configuration-module-contract`. Eine unveränderte Datei MUST NOT geschrieben werden.

#### Scenario: Nur Standort geändert

- **WHEN** der Redakteur nur im Reiter „Standort“ ändert und speichert
- **THEN** wird `globalSettings` geschrieben und `appIntroSlides` nicht

### Requirement: Wirkung je App-Version

Die Seite MUST den Versionswähler aus `add-app-version-selection` für `globalSettings` zeigen. Felder MUST die Mindest-App-Version aus dem Feldregister nach `add-app-configuration-module-contract` einhalten und darunter „Wirkt erst ab App {{Version}}.“ zeigen. Das MUST auch für „Datenschutz zustimmen lassen“ (ab 4.1.0) und die Datenschutz-Datei (ab 4.1.2) gelten.

#### Scenario: Datenschutz-Folie vor 4.1.0

- **GIVEN** die Intro-Variante gilt nur für Apps vor 4.1.0
- **WHEN** ein Save eine Folie auf „Datenschutz zustimmen lassen“ setzt
- **THEN** antwortet der Server mit `rejected`, Grund `belowMinAppVersion`, und schreibt nichts

### Requirement: Keine Intro-Datei

Fehlt `appIntroSlides`, MUST der Reiter „Intro“ statt der Folien den Hinweis zur fehlenden Datei aus `add-app-configuration-module-contract` zeigen. Das Studio MUST NOT die Datei anlegen.

#### Scenario: Keine Intro-Datei

- **GIVEN** für die App gibt es keine Datei `appIntroSlides`
- **WHEN** der Redakteur den Reiter „Intro“ öffnet
- **THEN** zeigt der Reiter den Hinweis zur fehlenden Datei statt der Folien
- **AND** legt das Studio keine Datei an
