## ADDED Requirements

### Requirement: Nachrichten-Seite unter App › Module mit eigenen Plugin-Rechten

Das Studio MUST die Detailseite `/app-configuration/modules/news` hinter der Modul-Übersicht für Mandantennutzer mit Modul `app` und dem Recht `news.appConfiguration.read` des Plugins `news` bereitstellen. Speichern MUST zusätzlich `news.appConfiguration.update` erfordern. Der Host MUST diese Rechte serverseitig prüfen; Inhaltsrechte und `application-workspace.settings.*` allein MUST NOT genügen.

#### Scenario: Von der Übersicht zu Nachrichten

- **GIVEN** ein Redakteur mit Leserecht öffnet „App“ › „Module“
- **WHEN** er die Kachel „Nachrichten“ wählt
- **THEN** öffnet sich die Nachrichten-Seite mit Breadcrumb „Anwendungen / App / Module“

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht `news.appConfiguration.update`
- **WHEN** er die Seite öffnet
- **THEN** heißt die Seite „Nachrichten ansehen“ und alle Felder sind schreibgeschützt

### Requirement: Nur freigegebene Nachrichten-Pfade ändern

Die Seite MUST ausschließlich den gemeinsamen Abgleich verwenden und MUST nur `settings.news.listDateFormat`, `settings.news.detailDateFormat`, `sections.limitNews` und `sections.categoriesNews` ändern.

#### Scenario: Fremde Pfade bleiben unverändert

- **GIVEN** `globalSettings` enthält `sections.showNews`, `sections.headlineNews` und unbekannte Felder unter `settings.news`
- **WHEN** ein Redakteur das Datumsformat ändert und speichert
- **THEN** bleiben alle anderen Felder unverändert

### Requirement: Datumsformat als Auswahl

Die Seite MUST das Datumsformat für Listen und für die Nachricht als Auswahl verständlicher Beispiele anbieten. Ein Bestandswert außerhalb der Auswahl MUST als „Eigenes Format“ angezeigt und unverändert erhalten werden, bis der Redakteur eine Option wählt.

#### Scenario: Eigenes Format im Bestand

- **GIVEN** `settings.news.listDateFormat` ist `DD.MM.YY`
- **WHEN** der Redakteur die Seite öffnet und etwas anderes ändert und speichert
- **THEN** zeigt die Auswahl „Eigenes Format“ mit Beispiel
- **AND** bleibt `listDateFormat` unverändert

#### Scenario: Format wählen

- **GIVEN** `settings.news.detailDateFormat` fehlt
- **WHEN** der Redakteur „12.03.2026, 14:30 Uhr“ wählt und speichert
- **THEN** enthält `globalSettings` `settings.news.detailDateFormat: "DD.MM.YYYY, HH:mm [Uhr]"`

### Requirement: Anzahl pro Ladevorgang

Die Seite MUST `sections.limitNews` als ganze Zahl von 1 bis 50 anbieten. Ein fehlender Wert MUST als „Nicht festgelegt“ erscheinen, mit dem Hinweis, dass die App dann 15 lädt, und MUST NOT automatisch geschrieben werden.

#### Scenario: Ungültige Zahl

- **WHEN** der Redakteur 0 oder 51 einträgt
- **THEN** zeigt das Feld einen Fehler und Speichern ist nicht möglich

### Requirement: Nachrichtenbereiche pflegen

Die Seite MUST `sections.categoriesNews` als geordnete Liste von Bereichen mit Überschrift, Titel in der Nachricht, Button-Text, Kategorie und weiteren Kategorien für die Übersicht anbieten. Hinzufügen, Löschen und Umsortieren MUST per Tastatur möglich sein. Schlüssel eines Bereichs, die die Seite nicht bearbeitet, MUST beim Speichern erhalten bleiben, auch nach dem Umsortieren.

#### Scenario: Umsortieren erhält unbekannte Schlüssel

- **GIVEN** der zweite Bereich enthält `rootRouteName` und `parentCategoryId`
- **WHEN** der Redakteur ihn mit „Nach oben“ an die erste Stelle setzt und speichert
- **THEN** steht er an erster Stelle in `categoriesNews`
- **AND** enthält er weiterhin `rootRouteName` und `parentCategoryId` mit unveränderten Werten

#### Scenario: Bereich anlegen

- **WHEN** der Redakteur „Bereich hinzufügen“ wählt, Überschrift, Titel in der Nachricht, Button-Text und eine Kategorie angibt und speichert
- **THEN** steht am Ende von `categoriesNews` ein Eintrag mit `categoryTitle`, `categoryTitleDetail`, `categoryButton` und `categoryId`

#### Scenario: Pflichttext fehlt

- **WHEN** der Redakteur die Überschrift eines Bereichs leert
- **THEN** zeigt das Feld einen Fehler und Speichern ist nicht möglich

#### Scenario: Unbekannte Kategorie

- **GIVEN** ein Bereich verweist auf eine Kategorie-ID, die es im Mainserver nicht gibt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt die Auswahl „Unbekannte Kategorie (ID …)“
- **AND** bleibt die ID beim Speichern erhalten, solange er sie nicht ändert

#### Scenario: Keine Bereiche festgelegt

- **GIVEN** `sections.categoriesNews` fehlt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt die Seite „Nicht festgelegt“ und erklärt, dass die App einen Bereich „Nachrichten“ mit allen Nachrichten zeigt
- **AND** führt Speichern ohne Änderung zu keinem Write

#### Scenario: Inkompatibler Bestand

- **GIVEN** `sections.categoriesNews` ist vorhanden, passt aber nach Projektion auf die bearbeiteten Schlüssel nicht zum Leseschema
- **WHEN** der Redakteur die Seite öffnet
- **THEN** meldet die Seite den Zustand „nicht unterstützt“ und die Bereiche sind nicht bearbeitbar
- **AND** kann der Redakteur andere bearbeitbare Felder speichern, wobei die bestehende Liste unverändert bleibt

### Requirement: Ein gemeinsames Speichern für die Nachrichten-Seite

Die Seite MUST alle Änderungen mit „Einstellungen speichern“ übernehmen. Bei einem Konflikt MUST die Seite für jedes abweichende Feld eine Entscheidung verlangen; die Nachrichtenbereiche gelten dabei als ein Feld.

#### Scenario: Konflikt bei den Bereichen

- **GIVEN** die Bereiche wurden nach dem Laden an anderer Stelle geändert
- **WHEN** der Redakteur ebenfalls die Bereiche ändert und speichert
- **THEN** zeigt die Seite „Meine Änderung“ oder „Stand im Mainserver“ für die ganze Liste
- **AND** wird erst nach der Entscheidung mit „Abgleich bestätigen“ geschrieben

### Requirement: Versionswähler mit Hinweis zur gewählten Version

Die Seite MUST im Seitenkopf den Versionswähler aus `add-app-version-selection` zeigen und die gewählte Variante bearbeiten, mit grünem Hinweis „Aktuelle Version“ bei der eindeutigen neuesten Variante und gelbem Hinweis „Ältere Version“ samt Aktionen im Hinweiskasten bei älteren Varianten (wie `add-app-weather-configuration`, Entscheidung 4). Aktionen MUST nur erscheinen, wenn sie gerade nutzbar sind (ebd., Entscheidung 15).

#### Scenario: Ältere Version auf der Seite „Nachrichten“

- **WHEN** der Redakteur „App 2.1.0 bis vor 3.0.0“ wählt
- **THEN** zeigt der Hinweis „Ältere Version“ die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“
- **AND** sind die Felder schreibgeschützt, ohne Aktionen und ohne Speichern
