## ADDED Requirements

### Requirement: Events-Seite unter App › Module mit eigenen Plugin-Rechten

Das Studio MUST die Detailseite `/app-configuration/modules/events` für Mandantennutzer mit Modul `app`, aktivem Plugin `events` und `events.appConfiguration.read` bereitstellen; Speichern MUST zusätzlich `events.appConfiguration.update` erfordern. Rechte je Feld, Plugin-Aktivierung und Navigation gelten nach `add-app-configuration-module-contract`. Inhaltsrechte des Plugins `events` und `application-workspace.settings.*` MUST NOT genügen.

#### Scenario: Von der Übersicht zu Events

- **GIVEN** ein Redakteur mit Leserecht öffnet „App“ › „Module“
- **WHEN** er die Kachel „Events“ wählt
- **THEN** öffnet sich die Events-Seite mit den Tabs „Liste und Kalender“, „Detailansicht“ und „Veranstaltung melden“

#### Scenario: Nur Events-Leserecht

- **GIVEN** eine Rolle hat nur `events.appConfiguration.read`
- **WHEN** der Nutzer „App“ öffnet
- **THEN** sieht er „Module“ mit der Kachel „Events“
- **AND** liefert der Server nur die Events-Felder

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht `events.appConfiguration.update`
- **WHEN** er die Seite öffnet
- **THEN** heißt die Seite „Events ansehen“ und alle Felder sind schreibgeschützt

#### Scenario: Andere Rechte genügen nicht

- **GIVEN** eine Rolle hat Inhaltsrechte für Veranstaltungen und `application-workspace.settings.update`, aber kein `events.appConfiguration.*`
- **WHEN** sie die Seite aufruft oder ein Events-Feld speichern will
- **THEN** wird die Seite abgewiesen und der Server antwortet mit `rejected`

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Plugin `events` ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer mit `events.appConfiguration.read` die Seite oder die API aufruft
- **THEN** werden Route und Request abgewiesen

### Requirement: Nur freigegebene Event-Pfade ändern

Die Seite MUST ausschließlich den gemeinsamen Abgleich verwenden und MUST nur diese Pfade in `globalSettings` ändern: `settings.calendarToggle`, `settings.eventCalendar.subList`, `settings.eventCalendar.dotCount`, `sections.limitEvents`, `settings.eventDetail.numToRender`, `settings.eventDetail.appointmentsShowMoreButton` und `sections.eventListIntro.{introText,buttonType,buttonTitle,url,formIntroText}`.

#### Scenario: Startseitenwerte bleiben erhalten

- **GIVEN** `sections.showEvents` und `sections.eventDetailTitle` sind gesetzt
- **WHEN** der Redakteur `limitEvents` ändert und speichert
- **THEN** bleiben beide Schlüssel byte-gleich

### Requirement: Weitere Inhalte im Kalender nur anzeigen

Die Seite MUST `settings.eventCalendar.genericItemEventSources` als Liste der `genericType`-Werte anzeigen und MUST NOT sie ändern. Das Feld MUST nur in der Projektion vorkommen; nennt ein Request es in `changes` oder `choices`, MUST der Server ablehnen. Ist der Wert kein Array oder fehlt einem Eintrag ein String-`genericType`, MUST das Feld als `unsupported` gelten. Der Hinweis MUST nennen, dass diese Einträge auch in der Liste, im Startseitenbereich „Veranstaltungen“ und im Widget erscheinen (Entscheidung 6; Carsten im PR #2559 am 14.12.2026).

#### Scenario: Weitere Inhalte im Kalender bleiben erhalten

- **GIVEN** `genericItemEventSources` enthält eine Quelle mit `filterTypes`
- **WHEN** der Redakteur „Termine des Tages unter dem Kalender zeigen“ einschaltet und speichert
- **THEN** bleibt `genericItemEventSources` byte-gleich
- **AND** zeigt die Seite einen Info-Hinweis mit den Inhaltstypen dieser Quellen

#### Scenario: Quelle im Request

- **WHEN** ein Request `eventsCalendarSources` in `changes` enthält
- **THEN** antwortet der Server ohne Write mit Ablehnung

### Requirement: Schalter und Zahlen, auch ohne gespeicherten Wert

Die Seite MUST `calendarToggle` und `subList` als Schalter sowie `dotCount` (1–10), `limitEvents` (1–50) und `numToRender` (1–50) als Zahlen anbieten. Fehlt ein Wert, MUST die Seite das App-Verhalten aus `design.md` zeigen, ohne Badge oder Hinweis „nicht festgelegt“, und MUST NOT ihn automatisch schreiben. Schalter MUST NOT einen Zurücksetzen-Button haben.

#### Scenario: Schalter ohne Angabe

- **GIVEN** `settings.calendarToggle` fehlt
- **WHEN** der Redakteur den Tab „Liste und Kalender“ öffnet
- **THEN** ist der Schalter aus, ohne Badge und ohne Zurücksetzen-Button
- **AND** führt Speichern ohne Änderung zu keinem Write

#### Scenario: Schalter zurück in die Ausgangsstellung

- **GIVEN** `settings.calendarToggle` fehlt
- **WHEN** der Redakteur den Schalter ein- und wieder ausschaltet
- **THEN** gibt es keine ungespeicherte Änderung und Speichern schreibt nichts

#### Scenario: Zahl außerhalb der Grenzen

- **WHEN** der Redakteur bei „Punkte pro Tag im Kalender“ 11 einträgt
- **THEN** zeigt das Feld einen Fehler und Speichern ist nicht möglich

#### Scenario: Zahl leer in der Datei

- **GIVEN** `settings.eventDetail.numToRender` ist `null`
- **WHEN** der Redakteur den Tab „Detailansicht“ öffnet
- **THEN** zeigt das Feld „Leer in der Datei“ mit Hinweis auf das abweichende App-Verhalten und „Festlegung entfernen“

### Requirement: Seitengröße der Liste mit eingeschränkter Wirkung

Die Seite MUST `limitEvents` mit der Beschriftung „Veranstaltungen pro Ladevorgang“ und dem Hilfetext „So viele lädt die Übersicht auf einmal, weitere beim Scrollen. Gilt nur für die Liste, die über den Bereich „Veranstaltungen“ auf der Startseite geöffnet wird. Ohne Angabe: 15.“ zeigen (Figma-Text, ergänzt um den Startseitenbereich nach der Korrektur vom 08.12.2026; Carsten im PR #2559 am 14.12.2026). Ist `sections.showEvents` `false`, MUST die Seite zusätzlich den Hinweis zeigen, dass der Wert derzeit nicht wirkt.

#### Scenario: Startseitenbereich ausgeblendet

- **GIVEN** `sections.showEvents` ist `false`
- **WHEN** der Redakteur den Tab „Liste und Kalender“ öffnet
- **THEN** steht bei „Veranstaltungen pro Ladevorgang“ der Hinweis „Wirkt derzeit nicht“

### Requirement: Text des Buttons für weitere Termine

Die Seite MUST `appointmentsShowMoreButton` als Text mit 1–40 Zeichen anbieten. Fehlt der Wert, MUST sie ein leeres Feld mit dem Hilfetext „Ohne Angabe: „Mehr anzeigen“.“ zeigen (Figma, entschieden durch @dev11heidi am 10.12.2026). Ist der Wert `null`, MUST sie „Leer in der Datei“ mit dem Hilfetext „Die App zeigt den Button dann ohne Text.“ zeigen. Bei gesetztem Wert oder `null` MUST „Festlegung entfernen“ den Schlüssel entfernen.

#### Scenario: Festlegung entfernen beim Text

- **GIVEN** `appointmentsShowMoreButton` ist „Alle Termine“
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** fehlt der Schlüssel und das Feld ist leer

#### Scenario: Text leer in der Datei

- **GIVEN** `appointmentsShowMoreButton` ist `null`
- **WHEN** der Redakteur den Tab „Detailansicht“ öffnet
- **THEN** zeigt das Feld „Leer in der Datei“ mit „Die App zeigt den Button dann ohne Text.“ und „Festlegung entfernen“

### Requirement: Veranstaltung melden als geführte Auswahl

Die Seite MUST den Button über „Kein Button“, „Über der Liste“ und „Unten, schwebend“ sowie das Ziel „Link öffnen“ oder „Formular in der App“ anbieten. „Formular in der App“ MUST nur bei „Unten, schwebend“ wählbar sein. Bei gewähltem Button MUST die Beschriftung Pflicht sein. Je Auswahl MUST die Seite die Schlüssel laut Tabelle in `design.md`, Entscheidung 4, setzen oder entfernen.

#### Scenario: Button über der Liste mit Link

- **WHEN** der Redakteur „Über der Liste“, eine Beschriftung und einen https-Link angibt und speichert
- **THEN** enthält `sections.eventListIntro` `buttonType: "top"`, `buttonTitle` und `url` und kein `formIntroText`

#### Scenario: Formular in der App

- **GIVEN** im Bestand ist `url` gesetzt
- **WHEN** der Redakteur „Unten, schwebend“ und „Formular in der App“ wählt und speichert
- **THEN** enthält `sections.eventListIntro` `buttonType: "bottom-floating"` und keinen Schlüssel `url`

#### Scenario: Über der Liste ohne Link

- **WHEN** der Redakteur „Über der Liste“ wählt
- **THEN** ist „Formular in der App“ nicht wählbar und ein Link ist Pflicht

#### Scenario: Kein Button in jeder App-Version

- **GIVEN** der Bestand hat `buttonType: "top"`, `buttonTitle` und `url`
- **WHEN** der Redakteur „Kein Button“ wählt und speichert
- **THEN** fehlen `buttonType`, `buttonTitle`, `url` und `formIntroText`, sodass auch Apps vor 4.0.3 keinen Button zeigen

#### Scenario: Alles entfernt

- **GIVEN** `sections.eventListIntro` enthält nur `introText`
- **WHEN** der Redakteur den Hinweistext leert und speichert
- **THEN** entfernt der Abgleich `sections.eventListIntro` ganz

### Requirement: Hinweis zum Button in älteren Apps

Beginnt die gewählte Variante vor App 4.0.3 oder hat sie keine Untergrenze, MUST die Gruppe „Veranstaltung melden“ den Hinweis „In Apps vor 4.0.3 erscheint der Button immer über der Liste und nur mit Link.“ zeigen. Endet die Variante vor 4.0.3, MUST die Button-Gruppe nach dem Vertrag schreibgeschützt sein; der Hinweistext MUST bearbeitbar bleiben. Endet sie danach, MUST die Button-Gruppe bearbeitbar bleiben und „Wirkt erst ab App 4.0.3.“ zeigen.

#### Scenario: Variante ab 4.0.0

- **WHEN** der Redakteur eine Variante „ab 4.0.0“ ohne Obergrenze wählt
- **THEN** zeigt die Gruppe den Hinweis zu Apps vor 4.0.3
- **AND** bleibt die Button-Gruppe bearbeitbar mit „Wirkt erst ab App 4.0.3.“

#### Scenario: Variante vor 4.0.3

- **WHEN** der Redakteur eine Variante „ab 3.2.0 und vor 4.0.0“ bearbeitet
- **THEN** ist die Button-Gruppe schreibgeschützt mit „Wirkt erst ab App 4.0.3.“
- **AND** ist der Hinweistext bearbeitbar

### Requirement: Kombination gegen das zusammengeführte Ergebnis prüfen

Schreibt das Ergebnis nach den Konfliktentscheidungen `buttonType`, `buttonTitle`, `url` oder `formIntroText`, MUST der Server die Regeln aus `design.md`, Entscheidung 4, gegen das Ergebnis nach den Konfliktentscheidungen prüfen und bei Verstoß ohne Write `invalid` mit den Feldern liefern. Ohne solche Änderung MUST NOT ein ungültiger Bestand das Speichern anderer Felder sperren.

#### Scenario: Zusammenführung ergibt Button oben ohne Link

- **GIVEN** der Bestand hat `buttonType: "top"`, `buttonTitle` und `url`, und nach dem Laden entfernt jemand im Mainserver `url`
- **WHEN** der Redakteur nur die Beschriftung ändert und speichert
- **THEN** antwortet der Server mit `invalid` für `eventsSuggestionUrl` und schreibt nichts
- **AND** markiert die Seite den Tab „Veranstaltung melden“

#### Scenario: Ungültiger Bestand sperrt andere Felder nicht

- **GIVEN** der Bestand hat `buttonType: "top"` ohne `url`
- **WHEN** der Redakteur nur `dotCount` ändert und speichert
- **THEN** wird gespeichert

### Requirement: Konflikte in Veranstaltung melden gemeinsam entscheiden

Hat ein Feld von `sections.eventListIntro` einen Konflikt, MUST die Seite eine Entscheidung für die ganze Gruppe anbieten, die für alle geänderten Felder der Gruppe gilt. Die Gruppe ist eine Feldgruppe nach `add-app-configuration-module-contract`. Unterschiedliche `choices` innerhalb der Gruppe MUST der Server ohne Write mit `rejected` (Grund `groupChoiceMismatch`) ablehnen.

#### Scenario: Geteilte Entscheidung

- **WHEN** ein Request für `eventsSuggestionTitle` `studio` und für `eventsSuggestionUrl` `mainserver` wählt
- **THEN** antwortet der Server mit `rejected` und schreibt nichts

### Requirement: Unbekannter oder ungültiger Bestand in Veranstaltung melden

Ist `buttonType` oder ein anderer Wert der Gruppe (`buttonTitle`, `url`, `formIntroText`) `unsupported`, MUST die Seite Button, Ziel, Beschriftung, Link und Einleitung schreibgeschützt mit Hinweis zeigen; der Hinweistext MUST bearbeitbar bleiben. Ein unbekannter `buttonType` MUST als „Unbekannte Einstellung“ erscheinen, nicht als „Kein Button“. Auch „Kein Button“ MUST NOT einen `unsupported`-Wert entfernen; der Server MUST dann `unsupported` antworten und nichts schreiben. Ungültige Werte in `url` oder `buttonTitle` MUST die Seite mit Warnung zeigen und erst bei Änderung prüfen.

#### Scenario: Leerer Button-Typ

- **GIVEN** `buttonType` ist `""`
- **WHEN** der Redakteur den Tab öffnet
- **THEN** sind Auswahl und Teilfelder schreibgeschützt mit „Unbekannte Einstellung in der Datei.“

#### Scenario: Unlesbarer Link

- **GIVEN** `buttonType` ist `top` und `url` ist `42`
- **WHEN** der Redakteur den Tab öffnet
- **THEN** sind Auswahl und Teilfelder schreibgeschützt mit „Unbekannte Einstellung in der Datei.“
- **AND** antwortet der Server auf „Kein Button“ mit `unsupported` und schreibt nichts

#### Scenario: Alter http-Link

- **GIVEN** `url` ist `http://beispiel.de` und `buttonType` ist `top`
- **WHEN** der Redakteur nur `introText` ändert und speichert
- **THEN** wird gespeichert und `url` bleibt unverändert

### Requirement: Link nur sicher und begrenzt

Ein geänderter Link MUST absolut mit `https://` beginnen, MUST NOT Zugangsdaten enthalten und MUST höchstens 2048 Zeichen haben. Client und Save-Schema MUST das prüfen.

#### Scenario: Link mit Zugangsdaten

- **WHEN** ein Request `url` `https://nutzer:pw@beispiel.de` sendet
- **THEN** antwortet der Server mit `invalid` für `eventsSuggestionUrl` und schreibt nichts

### Requirement: Einleitung des Formulars als sicherer Text

Der Server MUST `formIntroText` aus reinem Text (höchstens 1000 Zeichen) erzeugen: HTML-Sonderzeichen ersetzen, jede nicht leere Zeile als `<p>`. Bestand, der nicht nur Absätze laut `design.md` enthält, MUST mit `html: true` projiziert werden. Überschreiben oder Entfernen dieses Bestands ohne `replaceHtml: true` MUST der Server ohne Write mit `invalid` (Feldfehler `htmlReplaceRequired`) beantworten.

#### Scenario: Sonderzeichen im Text

- **WHEN** der Redakteur „Tipps <b>& Hinweise</b>“ eingibt und speichert
- **THEN** steht in der Datei `<p>Tipps &lt;b&gt;&amp; Hinweise&lt;/b&gt;</p>`

#### Scenario: HTML im Formulartext

- **GIVEN** `formIntroText` enthält `<p><a href="…">Link</a></p>`
- **WHEN** der Redakteur den Tab öffnet
- **THEN** ist der Text schreibgeschützt mit der Aktion „Ersetzen“
- **AND** bleibt er beim Speichern anderer Änderungen unverändert

#### Scenario: Änderung ohne Ersetzen

- **GIVEN** `formIntroText` ist HTML-Bestand
- **WHEN** ein Request ihn ohne `replaceHtml` ändert
- **THEN** antwortet der Server mit `invalid`, Feldfehler `htmlReplaceRequired`, und schreibt nichts

#### Scenario: Kein Button bei HTML-Bestand

- **GIVEN** `formIntroText` ist HTML-Bestand
- **WHEN** der Redakteur „Kein Button“ wählt und speichert
- **THEN** fragt die Seite vorher „Einleitung des Formulars wird entfernt“
- **AND** antwortet der Server ohne diese Bestätigung mit `invalid` und schreibt nichts

### Requirement: Ein gemeinsames Speichern über alle Tabs

Die Seite MUST Änderungen aus allen Tabs mit einem „Einstellungen speichern“ übernehmen. Beim Tabwechsel MUST NOT eine ungespeicherte Änderung verloren gehen. Ein Tab mit Fehler aus der Client-Prüfung oder aus `invalid` MUST beim Speichern gekennzeichnet sein.

#### Scenario: Fehler in einem anderen Tab

- **GIVEN** im Tab „Veranstaltung melden“ fehlt die Beschriftung
- **WHEN** der Redakteur im Tab „Detailansicht“ speichert
- **THEN** wird nichts geschrieben
- **AND** ist der Tab „Veranstaltung melden“ als fehlerhaft gekennzeichnet

#### Scenario: Konflikt beim Speichern

- **GIVEN** `dotCount` wurde nach dem Laden an anderer Stelle geändert
- **WHEN** der Redakteur denselben Wert ändert und speichert
- **THEN** zeigt die Seite „Meine Änderung“ oder „Stand im Mainserver“
- **AND** wird erst nach der Entscheidung mit „Abgleich bestätigen“ geschrieben

### Requirement: Versionswähler mit Hinweis zur gewählten Version

Die Seite MUST im Seitenkopf den Versionswähler aus `add-app-version-selection` zeigen und die gewählte Variante bearbeiten, mit grünem Hinweis „Aktuelle Version“ bei der eindeutigen neuesten Variante und gelbem Hinweis „Ältere Version“ samt Aktionen im Hinweiskasten bei älteren Varianten (wie `add-app-weather-configuration`, Entscheidung 4). Aktionen MUST nur erscheinen, wenn sie gerade nutzbar sind (ebd., Entscheidung 15).

#### Scenario: Ältere Version auf der Seite „Events“

- **WHEN** der Redakteur „App 4.0.3 bis vor 5.0.0“ wählt
- **THEN** zeigt der Hinweis „Ältere Version“ die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“
- **AND** sind die Felder schreibgeschützt, ohne Aktionen und ohne Speichern

#### Scenario: Version vor den Events-Einstellungen

- **WHEN** der Redakteur „App 2.1.0 bis vor 3.0.0“ wählt
- **THEN** zeigt die Seite nur den Versionshinweis und „In dieser App-Version gibt es diese Einstellungen noch nicht.“
