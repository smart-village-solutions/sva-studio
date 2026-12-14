## ADDED Requirements

### Requirement: Orte-Seite unter App › Module mit eigenen Plugin-Rechten

Das Studio MUST die Detailseite `/app-configuration/modules/places` hinter der Modul-Übersicht für Mandantennutzer mit Modul `app`, aktivem Plugin `poi` und dem Recht `poi.appConfiguration.read` bereitstellen. Speichern MUST zusätzlich `poi.appConfiguration.update` erfordern. Zugriff und Navigation MUST nach `add-app-configuration-module-contract` geprüft werden; Inhaltsrechte und `application-workspace.settings.*` allein MUST NOT genügen.

#### Scenario: Von der Übersicht zu Orte

- **GIVEN** ein Redakteur mit Leserecht öffnet „App“ › „Module“
- **WHEN** er die Kachel „Orte“ wählt
- **THEN** öffnet sich die Orte-Seite mit Breadcrumb „Anwendungen / App / Module“
- **AND** bleibt in der Seitenleiste „Module“ ausgewählt

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht `poi.appConfiguration.update`
- **WHEN** er die Seite öffnet
- **THEN** heißt die Seite „Orte ansehen“, die Schalter sind schreibgeschützt und Speichern ist nicht möglich

#### Scenario: Ohne Leserecht

- **GIVEN** ein Nutzer hat `poi.read` und `application-workspace.settings.read`, aber nicht `poi.appConfiguration.read`
- **WHEN** er die Modul-Übersicht öffnet oder `/app-configuration/modules/places` direkt aufruft
- **THEN** ist die Kachel „Orte“ nicht sichtbar
- **AND** wird der Direktaufruf verweigert

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Plugin `poi` ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer mit `poi.appConfiguration.read` die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen (`rejected`, Grund `pluginInactive`)

### Requirement: Orte-Rechte öffnen nur die Orte-Felder

Die Actions `poi.appConfiguration.read` und `.update` MUST nach den Rechten je Feld aus `add-app-configuration-module-contract` nur `placesOpenStatus` und `placesGroupOpeningTimes` in `globalSettings` öffnen. Andere Rechte MUST NOT diese beiden Felder öffnen. Eigene Gründe für `rejected` gibt es nicht. (Korrektur Review, Carsten, 08.12.2026)

#### Scenario: Nur Orte-Rechte

- **GIVEN** eine Rolle hat nur `poi.appConfiguration.read` und `.update`
- **WHEN** sie `globalSettings` liest
- **THEN** enthält die Antwort nur `placesOpenStatus` und `placesGroupOpeningTimes`

#### Scenario: Fremdes Modulrecht

- **GIVEN** eine Rolle hat nur `application-workspace.settings.update`
- **WHEN** ein Request `placesOpenStatus` ändert
- **THEN** antwortet der Server mit `rejected` und schreibt nichts

#### Scenario: Gemischter Request

- **GIVEN** eine Rolle hat nur die Orte-Rechte
- **WHEN** ein Request `placesOpenStatus` und `tileTitleLines` ändert
- **THEN** antwortet der Server mit `rejected` und schreibt nichts

### Requirement: Nur die zwei Öffnungszeiten-Pfade ändern

Die Seite MUST ausschließlich den bestehenden gemeinsamen Abgleich verwenden und MUST nur `settings.showOpeningTimes` und `settings.openingTimes.groupByWeekday` in `globalSettings` ändern.

#### Scenario: Fremde Pfade bleiben unverändert

- **GIVEN** `globalSettings` enthält unter `settings` und `settings.openingTimes` weitere unbekannte Felder
- **WHEN** ein Redakteur eine Öffnungszeiten-Einstellung ändert und speichert
- **THEN** bleiben alle anderen Felder unverändert

### Requirement: Schalter, auch ohne gespeicherten Wert

Die Seite MUST beide Werte als Schalter anbieten. Fehlt ein Wert, MUST die Seite den Schalter eingeschaltet und das Badge „Nicht festgelegt“ zeigen, weil die App dann beides anzeigt (siehe `design.md`). Ein fehlender Wert MUST NOT beim Laden oder Speichern ergänzt werden; erst das Umschalten schreibt ihn. Kehrt ein Schalter in die Ausgangsstellung zurück, MUST die Änderung verworfen werden (Korrektur Review, Carsten, 08.12.2026).

#### Scenario: Wert ist nicht gesetzt

- **GIVEN** `settings.showOpeningTimes` fehlt im Bestand
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist der Schalter „Status „Geöffnet / Geschlossen“ anzeigen“ eingeschaltet und das Badge „Nicht festgelegt“ sichtbar
- **AND** führt Speichern ohne Änderung zu keinem Write

#### Scenario: Zusammenfassen ausschalten

- **GIVEN** `settings.openingTimes` fehlt im Bestand
- **WHEN** der Redakteur „Gleiche Öffnungszeiten zusammenfassen“ ausschaltet und speichert
- **THEN** enthält `globalSettings` danach `settings.openingTimes.groupByWeekday: false`

#### Scenario: Zurück in die Ausgangsstellung

- **GIVEN** `settings.showOpeningTimes` fehlt im Bestand
- **WHEN** der Redakteur den Schalter aus- und wieder einschaltet und speichert
- **THEN** enthält der Request keine Änderung an `placesOpenStatus`
- **AND** findet kein Write statt

#### Scenario: Inkompatibler Bestand

- **GIVEN** `settings.openingTimes` ist im Bestand kein Objekt
- **WHEN** der Redakteur das Zusammenfassen ändern will
- **THEN** meldet die Seite den Zustand „nicht unterstützt“
- **AND** findet kein Write statt

### Requirement: Feldzustände nach App-Wirkung

Die Felder MUST nach den Feldzuständen aus `add-app-configuration-module-contract` projiziert werden. `null` MUST ein eigener Zustand sein: bei `placesOpenStatus` zeigt die Seite den Schalter aus, bei `placesGroupOpeningTimes` an, jeweils mit Hinweis auf den Wert `null`. Jeder andere Typ MUST `unsupported` sein. Die Seite MUST NOT `null` schreiben. (Korrektur Review, Carsten, 08.12.2026)

#### Scenario: Status mit null

- **GIVEN** `settings.showOpeningTimes` ist `null`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist der Schalter ausgeschaltet und ein Hinweis nennt den Wert `null` und dass die App den Status dann ausblendet

#### Scenario: Zusammenfassen als Text

- **GIVEN** `settings.openingTimes.groupByWeekday` ist `"false"`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist das Feld schreibgeschützt mit Hinweis „nicht unterstützt“
- **AND** führt Speichern zu keinem Write an diesem Feld

### Requirement: Beschriftung nach tatsächlicher Wirkung

Die Seite MUST `settings.showOpeningTimes` als Anzeige des Status „Geöffnet / Geschlossen“ beschriften und MUST darauf hinweisen, dass die Öffnungszeiten selbst immer sichtbar bleiben.

#### Scenario: Redakteur liest die Einstellung

- **WHEN** der Redakteur die Seite öffnet
- **THEN** lautet der Titel „Status „Geöffnet / Geschlossen“ anzeigen“
- **AND** sagt die Beschreibung, dass die Öffnungszeiten selbst immer sichtbar bleiben

### Requirement: Ein gemeinsames Speichern für die Orte-Seite

Die Seite MUST alle Änderungen mit „Einstellungen speichern“ übernehmen. Liegt ein Konflikt vor, MUST die Aktion „Abgleich bestätigen“ heißen und erst nach einer Entscheidung für jedes abweichende Feld ausführbar sein.

#### Scenario: Konflikt beim Speichern

- **GIVEN** das Dokument wurde nach dem Laden an anderer Stelle bei `showOpeningTimes` geändert
- **WHEN** der Redakteur denselben Wert ändert und speichert
- **THEN** zeigt die Seite das Feld mit Auswahl „Meine Änderung“ oder „Stand im Mainserver“
- **AND** wird erst nach der Entscheidung mit „Abgleich bestätigen“ geschrieben

### Requirement: Mindest-App-Version der Orte-Felder

Die Seite MUST für `placesOpenStatus` die Mindest-App-Version 4.0.1 und für `placesGroupOpeningTimes` 5.0.0 nach `add-app-configuration-module-contract` anwenden. Hilfetexte zum Verhalten ohne Angabe MUST nur bei Feldern erscheinen, die in der gewählten Variante wirken. Wirkt ein Feld nur in einem Teil der Variante, MUST es bearbeitbar bleiben und „Wirkt erst ab App {{Version}}.“ zeigen; sein Hilfetext MUST NOT einen Standard nennen, den ältere Apps im Bereich nicht haben.

#### Scenario: Variante vor App 5.0.0

- **GIVEN** die Variante gilt „ab 4.0.0 und vor 5.0.0“
- **WHEN** der Redakteur „Diese Version bearbeiten“ wählt
- **THEN** ist der Status-Schalter bearbeitbar und zeigt „Wirkt erst ab App 4.0.1.“
- **AND** erscheint „Gleiche Öffnungszeiten zusammenfassen“ ohne Schalter mit „Wird von dieser App-Version nicht ausgewertet.“ und „Wirkt erst ab App 5.0.0.“

#### Scenario: Variante über App 5.0.0 hinweg

- **GIVEN** die Variante gilt „ab 4.0.0“ ohne Obergrenze
- **WHEN** der Redakteur „Gleiche Öffnungszeiten zusammenfassen“ ansieht
- **THEN** ist der Schalter bearbeitbar und zeigt „Wirkt erst ab App 5.0.0.“
- **AND** nennt der Hilfetext nicht das Zusammenfassen als App-Standard

#### Scenario: Variante vor beiden Mindest-Versionen

- **WHEN** der Redakteur „App 2.1.0 bis vor 3.0.0“ wählt
- **THEN** zeigt die Seite nur den Versionshinweis und „In dieser App-Version gibt es diese Einstellungen noch nicht.“

### Requirement: Versionswähler für globalSettings

Die Seite MUST im Seitenkopf den Versionswähler nach `add-app-version-selection` für die Datei `globalSettings` zeigen.

#### Scenario: Ältere Version auf der Seite „Orte“

- **GIVEN** die gewählte Variante gilt „ab 4.0.0 und vor 5.0.0“ und ist nicht die neueste
- **WHEN** der Redakteur sie wählt
- **THEN** zeigt der Hinweis „Ältere Version“ die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“
- **AND** sind alle Felder schreibgeschützt und Speichern ist nicht möglich, bis er „Diese Version bearbeiten“ wählt

### Requirement: Fehlende globalSettings nur mit Hinweis

Fehlt `globalSettings` für die App, MUST die Seite den Hinweis nach `add-app-configuration-module-contract` ohne Felder zeigen. Das Studio MUST NOT die Datei anlegen. (Korrektur Review, Carsten, 08.12.2026)

#### Scenario: Datei fehlt

- **WHEN** ein Redakteur die Orte-Seite einer App ohne `globalSettings` öffnet
- **THEN** sieht er „Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.“, keine Felder und die Speicherleiste „Keine Änderungen“
