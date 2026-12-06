## ADDED Requirements

### Requirement: Events-Seite unter App › Module mit eigenen Plugin-Rechten

Das Studio MUST die Detailseite `/app-configuration/modules/events` hinter der Modul-Übersicht für Mandantennutzer mit Modul `app` und dem Recht `events.appConfiguration.read` des Plugins `events` bereitstellen. Speichern MUST zusätzlich `events.appConfiguration.update` erfordern. Der Host MUST diese Rechte serverseitig prüfen; Inhaltsrechte und `application-workspace.settings.*` allein MUST NOT genügen.

#### Scenario: Von der Übersicht zu Events

- **GIVEN** ein Redakteur mit Leserecht öffnet „App“ › „Module“
- **WHEN** er die Kachel „Events“ wählt
- **THEN** öffnet sich die Events-Seite mit den Tabs „Liste und Kalender“, „Detailansicht“ und „Veranstaltung melden“

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht `events.appConfiguration.update`
- **WHEN** er die Seite öffnet
- **THEN** heißt die Seite „Events ansehen“ und alle Felder sind schreibgeschützt

### Requirement: Nur freigegebene Event-Pfade ändern

Die Seite MUST ausschließlich den gemeinsamen Abgleich verwenden und MUST nur die in `design.md` als editierbar markierten Pfade ändern. `settings.eventCalendar.genericItemEventSources` MUST unverändert bleiben.

#### Scenario: Weitere Inhalte im Kalender bleiben erhalten

- **GIVEN** `settings.eventCalendar.genericItemEventSources` enthält eine Quelle
- **WHEN** der Redakteur „Termine des Tages unter dem Kalender zeigen“ einschaltet und speichert
- **THEN** bleibt `genericItemEventSources` unverändert
- **AND** zeigt die Seite einen Hinweis mit den Inhaltstypen dieser Quellen

### Requirement: Schalter und Zahlen, auch ohne gespeicherten Wert

Die Seite MUST `calendarToggle` und `subList` als Schalter sowie `dotCount`, `limitEvents` und `numToRender` als Zahlen anbieten. Fehlt ein Wert, verhält sich die App so, wie es in ihrem Code festgelegt ist (siehe `design.md`). Die Seite MUST das als „Nicht festgelegt“ mit diesem Verhalten zeigen und MUST NOT den Wert automatisch schreiben. Schalter haben keinen Zurücksetzen-Button.

#### Scenario: Schalter nicht festgelegt

- **GIVEN** `settings.calendarToggle` fehlt
- **WHEN** der Redakteur den Tab „Liste und Kalender“ öffnet
- **THEN** ist der Schalter aus und das Badge „Nicht festgelegt“ sichtbar
- **AND** führt Speichern ohne Änderung zu keinem Write

#### Scenario: Zahl außerhalb der Grenzen

- **WHEN** der Redakteur bei „Punkte pro Tag im Kalender“ 11 einträgt
- **THEN** zeigt das Feld einen Fehler und Speichern ist nicht möglich

### Requirement: Veranstaltung melden als geführte Auswahl

Die Seite MUST den Button „Veranstaltung melden“ über die Auswahl „Kein Button“, „Über der Liste“ und „Unten, schwebend“ sowie das Ziel „Link öffnen“ oder „Formular in der App“ anbieten. „Formular in der App“ MUST nur bei „Unten, schwebend“ wählbar sein. Bei gewähltem Button MUST die Beschriftung Pflicht sein; bei „Link öffnen“ MUST der Link mit `https://` beginnen.

#### Scenario: Button über der Liste mit Link

- **WHEN** der Redakteur „Über der Liste“, eine Beschriftung und einen https-Link angibt und speichert
- **THEN** enthält `sections.eventListIntro` `buttonType: "top"`, `buttonTitle` und `url`

#### Scenario: Formular in der App

- **GIVEN** im Bestand ist `url` gesetzt
- **WHEN** der Redakteur „Unten, schwebend“ und „Formular in der App“ wählt und speichert
- **THEN** enthält `sections.eventListIntro` `buttonType: "bottom-floating"` und keinen Schlüssel `url`

#### Scenario: Über der Liste ohne Link

- **WHEN** der Redakteur „Über der Liste“ wählt
- **THEN** ist „Formular in der App“ nicht wählbar und ein Link ist Pflicht

#### Scenario: Alles entfernt

- **GIVEN** `sections.eventListIntro` enthält nur `introText`
- **WHEN** der Redakteur den Hinweistext leert und speichert
- **THEN** entfernt der Abgleich `sections.eventListIntro` ganz

#### Scenario: HTML im Formulartext

- **GIVEN** `formIntroText` enthält HTML, das nicht nur aus Absätzen besteht
- **WHEN** der Redakteur den Tab öffnet
- **THEN** ist der Text schreibgeschützt mit der Aktion „Ersetzen“
- **AND** bleibt er beim Speichern anderer Änderungen unverändert

### Requirement: Ein gemeinsames Speichern über alle Tabs

Die Seite MUST Änderungen aus allen Tabs mit einem „Einstellungen speichern“ übernehmen. Beim Tabwechsel MUST NOT eine ungespeicherte Änderung verloren gehen. Ein Tab mit Validierungsfehler MUST beim Speichern gekennzeichnet sein.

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

- **WHEN** der Redakteur „App 2.1.0 bis vor 3.0.0“ wählt
- **THEN** zeigt der Hinweis „Ältere Version“ die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“
- **AND** sind die Felder schreibgeschützt, ohne Aktionen und ohne Speichern
