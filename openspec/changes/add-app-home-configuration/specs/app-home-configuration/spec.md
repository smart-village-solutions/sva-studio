## ADDED Requirements

### Requirement: Seite „Startseite“ unter App › Module

Das Studio MUST die Seite `/app-configuration/modules/home` mit dem Reiter „Aufbau“ und eine Kachel „Startseite“ in der Modul-Übersicht bereitstellen. Die Seite MUST zu einem eigenen Plugin gehören. Rechte, Navigation, Versionswähler, Feldzustände und fehlende Datei MUST `add-app-configuration-module-contract` folgen, auch bei direkten API-Aufrufen.

#### Scenario: Von der Übersicht zur Startseite

- **GIVEN** ein Nutzer hat das Leserecht des Startseiten-Plugins und das Plugin ist aktiv
- **WHEN** er „App“ › „Module“ öffnet und die Kachel „Startseite“ wählt
- **THEN** öffnet sich die Seite „Startseite“ mit dem Reiter „Aufbau“

#### Scenario: Allgemeine Rechte allein genügen nicht

- **GIVEN** eine Rolle hat nur `application-workspace.settings.read` und `.update`
- **WHEN** sie ein Startseiten-Feld über die API ändert
- **THEN** antwortet der Server mit `rejected` und schreibt nichts

### Requirement: Sichtbarkeit ohne homeScreenConfig

Fehlt `homeScreenConfig`, ist es `null` oder leer, MUST die Seite den Standardaufbau der App zeigen. „Abschnitt anzeigen“ MUST dann bei Nachrichten, Orte und Touren und Veranstaltungen `sections.showNews`, `sections.showPointsOfInterestAndTours` bzw. `sections.showEvents` schreiben. `sections.show*: null` MUST als aus erscheinen. Das Studio MUST NOT `homeScreenConfig` anlegen.

#### Scenario: Veranstaltungen ausblenden

- **GIVEN** `homeScreenConfig` fehlt
- **WHEN** der Redakteur bei „Veranstaltungen“ „Abschnitt anzeigen“ ausschaltet und speichert
- **THEN** steht `sections.showEvents: false` in `globalSettings`
- **AND** wird kein `homeScreenConfig` geschrieben

#### Scenario: Schalter mit null

- **GIVEN** `homeScreenConfig` fehlt und `sections.showNews` ist `null`
- **WHEN** der Redakteur den Reiter „Aufbau“ öffnet
- **THEN** steht „Abschnitt anzeigen“ bei „Nachrichten“ auf aus

#### Scenario: Reihenfolge ohne homeScreenConfig

- **GIVEN** `homeScreenConfig` fehlt
- **WHEN** der Redakteur den Reiter „Aufbau“ öffnet
- **THEN** sind Reihenfolge und Anzahl schreibgeschützt

### Requirement: Abschnitte mit homeScreenConfig

Ist `homeScreenConfig` gesetzt, MUST die Seite je Eintrag die Reihenfolge, bei bekannten Abschnitten „Abschnitt anzeigen“ (`show`) und bei Nachrichten, Orte und Touren und Veranstaltungen auch die Anzahl (`queryVariables.limit`, ganze Zahl größer 0) bearbeitbar machen. Nicht bearbeitete Schlüssel und unbekannte Einträge MUST erhalten bleiben. Neue Einträge MUST `invalid` ergeben.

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

#### Scenario: Neuer Abschnitt

- **WHEN** ein Request einen Eintrag mit `origin: null` an `homeSections` sendet
- **THEN** antwortet der Server mit `invalid` und schreibt nichts

### Requirement: Überschrift und Button der Listenblöcke

Bei Orte und Touren und Veranstaltungen MUST die Seite Überschrift und Button-Text anbieten. Bei einer Variante ausschließlich vor App 4.3.0 MUST die Seite die Überschrift und den Button-Text stets in `sections` lesen und ändern. Für andere Varianten gilt: Hat der Eintrag in `homeScreenConfig` ein eigenes `title` bzw. `buttonTitle`, MUST die Seite diesen Unterschlüssel ändern, sonst das Feld in `sections`. Ohne Angabe MUST die Seite den Wert nennen, der in der App gilt. Ein geleertes Feld MUST den Schlüssel entfernen; dann gilt der Wert aus `sections`, sonst der App-Standard (`HomeScreen.js` Z. 399, 417; Carsten, 14.12.2026).

#### Scenario: Überschrift ohne eigenen Eintragswert

- **GIVEN** `homeScreenConfig` fehlt und `sections.headlineEvents` fehlt
- **WHEN** der Redakteur die Überschrift auf „Termine im Ort“ setzt und speichert
- **THEN** steht `sections.headlineEvents: "Termine im Ort"`

#### Scenario: Überschrift mit eigenem Eintragswert

- **GIVEN** der Eintrag Veranstaltungen in `homeScreenConfig` hat `title: "Termine"`
- **WHEN** der Redakteur die Überschrift ändert und speichert
- **THEN** ändert sich `title` im Eintrag
- **AND** bleibt `sections.headlineEvents` unverändert

### Requirement: Wirkung je App-Version

Die Seite MUST die Mindest-App-Versionen aus dem Feldregister nach `add-app-configuration-module-contract` anwenden (Abschnitte ab App 4.3.0). Gilt die Variante nur für Apps vor 4.3.0 (Bereich „bis vor 4.3.0“ oder früher), MUST „Abschnitt anzeigen“ bei Nachrichten, Orte und Touren und Veranstaltungen `sections.show*` schreiben und Überschrift und Button-Text die Felder in `sections`, auch wenn `homeScreenConfig` gesetzt ist. Deckt die Variante beide Seiten der Versionsgrenze ab, MUST die Seite bei Änderungen in `homeScreenConfig` anzeigen, dass diese erst ab App 4.3.0 gelten. Der Server MUST die zugehörigen `sections`-Felder dabei erhalten. Für Änderungen, die ausschließlich den Standardaufbau älterer Apps betreffen, MUST der Hinweis auf die dafür vorgesehene Versionsvariante verweisen. Wenn ein Text in beiden App-Zweigen aus `sections` gelesen wird, MUST die Seite ihn weiterhin über das jeweilige Feld in `sections` ändern.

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
