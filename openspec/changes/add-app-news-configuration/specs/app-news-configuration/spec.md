## ADDED Requirements

### Requirement: Nachrichten-Seite unter App › Module mit eigenen Plugin-Rechten

Das Studio MUST die Detailseite `/app-configuration/modules/news` nach `add-app-configuration-module-contract` bereitstellen: Plugin `news`, Lesen mit `news.appConfiguration.read`, Speichern zusätzlich mit `news.appConfiguration.update`. Diese Actions MUST nur die Nachrichten-Felder aus dem Feldregister öffnen. Inhaltsrechte, `application-workspace.settings.*` und Rechte anderer Module MUST NOT genügen.

#### Scenario: Von der Übersicht zu Nachrichten

- **GIVEN** ein Redakteur mit Leserecht öffnet „App“ › „Module“
- **WHEN** er die Kachel „Nachrichten“ wählt
- **THEN** öffnet sich die Nachrichten-Seite mit Breadcrumb „Anwendungen / App / Module“

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht `news.appConfiguration.update`
- **WHEN** er die Seite öffnet
- **THEN** heißt die Seite „Nachrichten ansehen“ und alle Felder sind schreibgeschützt

#### Scenario: Nur Nachrichtenrechte

- **GIVEN** eine Rolle hat nur `news.appConfiguration.read` und `news.appConfiguration.update`
- **WHEN** sie `globalSettings` liest oder einen Request mit `newsLimit` und `tileTitleLines` sendet
- **THEN** enthält die Leseantwort nur die Nachrichten-Felder
- **AND** antwortet der Server auf den gemischten Request mit `rejected` und schreibt nichts

#### Scenario: Plugin `news` nicht aktiv

- **GIVEN** das Plugin `news` ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer mit `news.appConfiguration.read` die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen und die Kachel „Nachrichten“ fehlt

### Requirement: Nur freigegebene Nachrichten-Pfade ändern

Die Seite MUST ausschließlich den gemeinsamen Abgleich verwenden und MUST nur `settings.news.listDateFormat`, `settings.news.detailDateFormat`, `sections.limitNews` und `sections.categoriesNews` ändern. Fehlt `globalSettings`, MUST die Seite den Hinweis nach `add-app-configuration-module-contract` zeigen und MUST NOT die Datei anlegen.

#### Scenario: Fremde Pfade bleiben unverändert

- **GIVEN** `globalSettings` enthält `sections.showNews`, `sections.headlineNews` und unbekannte Felder unter `settings.news`
- **WHEN** ein Redakteur das Datumsformat ändert und speichert
- **THEN** bleiben alle anderen Felder unverändert

#### Scenario: `globalSettings` fehlt

- **WHEN** ein Redakteur die Seite für eine App ohne `globalSettings` öffnet
- **THEN** sieht er den Hinweis des Vertrags, keine Felder und die Speicherleiste „Keine Änderungen“

### Requirement: Datumsformat als Auswahl

Die Seite MUST das Datumsformat für Listen und für die Nachricht als Auswahl verständlicher Beispiele anbieten. Ein Bestandswert außerhalb der Auswahl MUST als „Eigenes Format“ angezeigt und unverändert erhalten werden, bis der Redakteur eine Option wählt. Der Server MUST beim Speichern nur die drei angebotenen Formate oder das Entfernen des Schlüssels annehmen. Steht `null` in der Datei, MUST die Seite „Leer in der Datei“ zeigen, nennen, dass die App das Datum dann unformatiert zeigt, und „Festlegung entfernen“ anbieten; sie MUST NOT `null` schreiben.

#### Scenario: Eigenes Format im Bestand

- **GIVEN** `settings.news.listDateFormat` ist `DD.MM.YY`
- **WHEN** der Redakteur die Seite öffnet und etwas anderes ändert und speichert
- **THEN** zeigt die Auswahl „Eigenes Format: TT.MM.JJ (z. B. 12.03.26)“
- **AND** bleibt `listDateFormat` unverändert

#### Scenario: Format wählen

- **GIVEN** `settings.news.detailDateFormat` fehlt
- **WHEN** der Redakteur „12.03.2026, 14:30 Uhr“ wählt und speichert
- **THEN** enthält `globalSettings` `settings.news.detailDateFormat: "DD.MM.YYYY, HH:mm [Uhr]"`

#### Scenario: Datumsformat ist `null`

- **GIVEN** `settings.news.listDateFormat` ist `null`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt das Feld „Leer in der Datei“ und es gibt keine Änderung
- **AND** entfernt „Festlegung entfernen“ den Schlüssel

#### Scenario: Freies Format per API

- **WHEN** ein Request `newsListDateFormat: "YYYY"` speichern will
- **THEN** antwortet der Server mit `invalid` für `newsListDateFormat` und schreibt nichts

#### Scenario: Datumsformat in älterer App-Version

- **GIVEN** die gewählte Variante gilt „ab 4.0.0 und vor 5.0.0“
- **WHEN** der Redakteur „Diese Version bearbeiten“ wählt
- **THEN** bleiben beide Datumsformate schreibgeschützt mit „Wirkt erst ab App 5.0.0.“

### Requirement: Anzahl pro Ladevorgang

Die Seite MUST `sections.limitNews` als ganze Zahl von 1 bis 50 anbieten; der Server MUST diese Grenze für geänderte Werte prüfen. Ein fehlender Wert MUST als leeres Feld mit dem Hinweis erscheinen, dass die App dann 15 lädt, und MUST NOT automatisch geschrieben werden; `null` MUST als „Leer in der Datei“ erscheinen. Der Hilfetext MUST nennen, dass der Wert nur für die Liste gilt, die über einen Bereich auf der Startseite geöffnet wird, und dass höchstens 50 möglich sind. Ein unveränderter Bestandswert über 50 MUST angezeigt werden und MUST NOT das Speichern anderer Felder sperren.

#### Scenario: Ungültige Zahl

- **WHEN** der Redakteur 0 oder 51 einträgt
- **THEN** zeigt das Feld einen Fehler und Speichern ist nicht möglich

#### Scenario: Ungültige Zahl per API

- **WHEN** ein Request `newsLimit: 51` speichern will
- **THEN** antwortet der Server mit `invalid` für `newsLimit` und schreibt nichts

#### Scenario: Bestandswert über 50

- **GIVEN** `sections.limitNews` ist 80
- **WHEN** der Redakteur ein Datumsformat ändert und speichert
- **THEN** zeigt das Feld 80, es wird gespeichert und `limitNews` bleibt 80

### Requirement: Nachrichtenbereiche pflegen

Die Seite MUST `sections.categoriesNews` als geordnete Liste von Bereichen mit Überschrift, Titel in der Nachricht, optionalem Button-Text, Kategorie und weiteren Kategorien anbieten. Hinzufügen, Löschen und Umsortieren MUST per Tastatur möglich sein. Nicht bearbeitete Schlüssel eines Bereichs MUST nach den Listenregeln aus `add-app-configuration-module-contract` erhalten bleiben, auch nach dem Umsortieren.

#### Scenario: Umsortieren erhält unbekannte Schlüssel

- **GIVEN** der zweite Bereich enthält `rootRouteName` und `parentCategoryId`
- **WHEN** der Redakteur ihn mit „Nach oben“ an die erste Stelle setzt und speichert
- **THEN** steht er an erster Stelle in `categoriesNews`
- **AND** enthält er weiterhin `rootRouteName` und `parentCategoryId` mit unveränderten Werten

#### Scenario: Bereich anlegen

- **WHEN** der Redakteur „Bereich hinzufügen“ wählt, Überschrift, Titel in der Nachricht, Button-Text und eine Kategorie angibt und speichert
- **THEN** steht am Ende von `categoriesNews` ein Eintrag mit `categoryTitle`, `categoryTitleDetail`, `categoryButton` und `categoryId`

#### Scenario: Kategorie außerhalb der Nachrichtenkategorien

- **GIVEN** ein Bereich verweist auf eine Kategorie-ID, die es im Mainserver nicht gibt oder die nur anderen Inhaltstypen zugeordnet ist
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt die Auswahl „Kategorie mit ID … (keine Nachrichtenkategorie)“
- **AND** bleibt die ID beim Speichern erhalten, solange er sie nicht ändert

#### Scenario: Keine Bereiche festgelegt

- **GIVEN** `sections.categoriesNews` fehlt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** erklärt die Seite, dass die App einen Bereich „Nachrichten“ mit allen Nachrichten zeigt
- **AND** führt Speichern ohne Änderung zu keinem Write

### Requirement: Weitere Kategorien erst ab App 3.0.0

„Weitere Kategorien für die Übersicht“ (`indexCategoryIds`) MUST als Unterschlüssel von `newsSections` mit Mindest-App-Version 3.0.0 gelten. Endet der Bereich der Variante bei oder vor 3.0.0 (`to` ≤ 3.0.0), MUST die Seite das Feld in jedem Bereich schreibgeschützt mit „Wirkt erst ab App 3.0.0.“ zeigen. Ändert ein Request es dort, MUST der Server ohne Write mit `rejected`, Grund `belowMinAppVersion`, antworten.

#### Scenario: Weitere Kategorien in älterer Variante

- **GIVEN** die Variante „App 2.1.0 bis vor 3.0.0“ ist zum Bearbeiten freigeschaltet
- **WHEN** der Redakteur einen Bereich öffnet
- **THEN** ist „Weitere Kategorien für die Übersicht“ schreibgeschützt mit „Wirkt erst ab App 3.0.0.“
- **AND** antwortet der Server auf einen Request, der `indexCategoryIds` in einem Bereich ändert, mit `rejected`, Grund `belowMinAppVersion`

### Requirement: Kennung eines Nachrichtenbereichs

Die Kennung eines Bereichs nach `add-app-configuration-module-contract` MUST `categoryId` zusammen mit `categoryTitle` im geladenen Stand sein. Hat im Mainserver ein Eintrag am Index `origin` inzwischen eine andere Kennung, hat sich die Liste seit dem Laden geändert: Der Server MUST das als Konflikt der ganzen Liste beantworten, nicht als Ablehnung. Einen `origin` außerhalb der geladenen Liste oder einen doppelten `origin` MUST er ohne Write mit `rejected`, Grund `invalidOrigin`, ablehnen.

#### Scenario: Überschrift oder Kategorie inzwischen geändert

- **GIVEN** der Eintrag am Index `origin` hat im aktuellen Rohtext eine andere `categoryId` oder `categoryTitle` als im geladenen Stand
- **WHEN** ein Redakteur die Liste speichern will
- **THEN** zeigt die Seite den Konflikt für die ganze Liste mit „Stand im Mainserver übernehmen“ und schreibt nichts

#### Scenario: Unbekannter oder doppelter origin

- **WHEN** ein Request einen `origin` außerhalb der geladenen Liste oder denselben `origin` zweimal nennt
- **THEN** antwortet der Server mit `rejected`, Grund `invalidOrigin`, und schreibt nichts

### Requirement: Reihenfolge-Buttons als Ausnahme sichtbar

Abweichend von „nur nutzbare Aktionen“ MUST ein geöffneter Bereich „Nach oben“ und „Nach unten“ immer zeigen; am Rand MUST der nicht nutzbare Button ausgegraut sein (Ausnahme, Carsten, 08.12.2026). Ohne Schreibrecht oder in gesperrter Version MUST NOT die Seite diese Buttons zeigen.

#### Scenario: Erster Bereich geöffnet

- **GIVEN** der erste Bereich ist geöffnet und der Redakteur hat Schreibrecht
- **WHEN** er die Buttons unter dem Bereich ansieht
- **THEN** ist „Nach oben“ sichtbar und ausgegraut und „Nach unten“ nutzbar

#### Scenario: Ohne Schreibrecht

- **GIVEN** der Nutzer hat kein `news.appConfiguration.update`
- **WHEN** er einen Bereich öffnet
- **THEN** gibt es weder „Nach oben“ noch „Nach unten“

### Requirement: Pflichttexte der Nachrichtenbereiche

Beim Anlegen oder Ändern eines Bereichs MUST die Seite und der Server Überschrift und Titel in der Nachricht verlangen. Der Button-Text MUST optional sein; leer MUST der Schlüssel `categoryButton` entfernt werden. Fehlende Titel in unveränderten Bestandseinträgen MUST NOT das Speichern sperren.

#### Scenario: Pflichttext fehlt

- **WHEN** der Redakteur die Überschrift eines Bereichs leert
- **THEN** zeigt das Feld einen Fehler und Speichern ist nicht möglich

#### Scenario: Ohne Button-Text

- **WHEN** der Redakteur den Button-Text eines Bereichs leert und speichert
- **THEN** enthält der Eintrag keinen Schlüssel `categoryButton`

#### Scenario: Bestandseintrag ohne Titel

- **GIVEN** ein Bereich im Bestand hat keine `categoryTitle`
- **WHEN** der Redakteur einen anderen Bereich ändert und speichert
- **THEN** wird gespeichert und der Bereich ohne Titel bleibt unverändert

### Requirement: Keine leere Liste der Nachrichtenbereiche

Die Seite und der Server MUST NOT `[]` für `sections.categoriesNews` schreiben. Entfernt der Redakteur nach Rückfrage den letzten Bereich, MUST der Schlüssel `categoriesNews` entfernt werden. `[]` im Bestand MUST als `unsupported` gelten.

#### Scenario: Letzten Bereich entfernen

- **GIVEN** `categoriesNews` enthält einen Bereich
- **WHEN** der Redakteur ihn entfernt, die Rückfrage bestätigt und speichert
- **THEN** fehlt der Schlüssel `categoriesNews` in `globalSettings`

#### Scenario: Leere Liste per API

- **WHEN** ein Request `newsSections: []` speichern will
- **THEN** antwortet der Server mit `invalid` für `newsSections` und schreibt nichts

### Requirement: Höchstens 20 Nachrichtenbereiche

Der Server MUST `newsSections` auf 20 Einträge begrenzen, wenn die Liste dadurch länger wird; ein Verstoß MUST ohne Write `invalid` für `newsSections` ergeben. Ein Bestand mit mehr als 20 Einträgen MUST bearbeitbar bleiben, solange die Liste nicht länger wird.

#### Scenario: Einundzwanzigster Bereich

- **GIVEN** `categoriesNews` enthält 20 Bereiche
- **WHEN** ein Request einen weiteren Bereich anhängt
- **THEN** antwortet der Server mit `invalid` für `newsSections` und schreibt nichts

### Requirement: Kategorie-IDs mit ihrem Typ

Kategorie-IDs in `categoryId` und `indexCategoryIds` MUST als Zahl oder als Text aus Ziffern gelten. Eine unveränderte ID MUST mit ihrem Typ zurückgeschrieben werden.

#### Scenario: Text-IDs in weiteren Kategorien

- **GIVEN** `indexCategoryIds` eines Bereichs ist `["12", "15"]`
- **WHEN** der Redakteur die Überschrift dieses Bereichs ändert und speichert
- **THEN** bleibt `indexCategoryIds` `["12", "15"]` und die Liste ist bearbeitbar

### Requirement: Inkompatibler Bestand der Nachrichtenbereiche

`sections.categoriesNews` MUST `unsupported` sein, wenn der Wert kein Array, leer, ein Eintrag kein Objekt, ein bearbeiteter Schlüssel vom falschen Typ oder ein Schlüssel im Eintrag doppelt ist. Fehlende Titel, mehr als 20 Einträge und zu lange Texte MUST NOT dazu führen.

#### Scenario: Inkompatibler Bestand

- **GIVEN** ein Eintrag in `sections.categoriesNews` enthält `categoryTitle` doppelt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** meldet die Seite den Zustand „nicht unterstützt“ und die Bereiche sind nicht bearbeitbar
- **AND** kann der Redakteur andere bearbeitbare Felder speichern, wobei die bestehende Liste unverändert bleibt

### Requirement: Kategorien mit dem Recht des Moduls laden

Die Kategorien-Route MUST `GET /api/v1/mainserver/categories?dataType=news_item` ohne `view` mit `news.appConfiguration.read` bei aktivem Plugin `news` erlauben und dann nur `id` und `name` je Kategorie liefern. Mit `categories.read` MUST die Antwort unverändert bleiben. Ohne eines der beiden Rechte MUST sie mit 403 antworten.

#### Scenario: Nur Modulrecht

- **GIVEN** eine Rolle hat `news.appConfiguration.read`, aber nicht `categories.read`
- **WHEN** die Seite die Nachrichtenkategorien lädt
- **THEN** erhält sie die Kategorien nur mit `id` und `name`

#### Scenario: Ohne Recht

- **GIVEN** eine Rolle hat weder `news.appConfiguration.read` noch `categories.read`
- **WHEN** sie die Nachrichtenkategorien abruft
- **THEN** antwortet die Route mit 403

### Requirement: Hinweis auf eigene Nachrichtenblöcke der Startseite

Die Projektion MUST das nur lesende Feld `newsHomeOverride` liefern: `true`, wenn ein Eintrag in `homeScreenConfig` mit `query: "newsItems"` eigene `categoriesNews` oder `limitNews` hat. Bei `true` MUST die Seite darauf hinweisen, dass diese Werte auf der Seite „Startseite“ gepflegt werden.

#### Scenario: Startseitenblock mit eigenen Bereichen

- **GIVEN** `homeScreenConfig` enthält `{ "query": "newsItems", "categoriesNews": [...] }`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist `newsHomeOverride` `true` und die Seite zeigt den Hinweis

#### Scenario: Startseitenblock ohne eigene Werte

- **GIVEN** `homeScreenConfig` fehlt oder enthält keinen Nachrichtenblock mit eigenen Werten
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist `newsHomeOverride` `false` und kein Hinweis erscheint

### Requirement: Ein gemeinsames Speichern für die Nachrichten-Seite

Die Seite MUST alle Änderungen mit „Einstellungen speichern“ übernehmen. Bei einem Konflikt MUST die Seite für jedes abweichende Feld eine Entscheidung verlangen. Für die Nachrichtenbereiche MUST nach `add-app-configuration-module-contract` nur „Stand im Mainserver übernehmen“ für die ganze Liste angeboten werden.

#### Scenario: Konflikt bei den Bereichen

- **GIVEN** die Bereiche wurden nach dem Laden an anderer Stelle geändert
- **WHEN** der Redakteur ebenfalls die Bereiche ändert und speichert
- **THEN** zeigt die Seite für die ganze Liste nur „Stand im Mainserver übernehmen“
- **AND** wird erst nach „Abgleich bestätigen“ geschrieben, mit der Liste aus dem Mainserver

#### Scenario: Fremdes Einfügen an erster Stelle

- **GIVEN** jemand fügt im Mainserver vor dem ersten Bereich einen neuen ein
- **WHEN** ein Request die geladene Liste mit `choices: { newsSections: "studio" }` speichern will
- **THEN** antwortet der Server mit `rejected` und schreibt nichts

### Requirement: Versionswähler mit Hinweis zur gewählten Version

Die Seite MUST im Seitenkopf den Versionswähler aus `add-app-version-selection` für die Datei `globalSettings` zeigen und die gewählte Variante bearbeiten, mit grünem Hinweis „Aktuelle Version“ bei der eindeutigen neuesten und gelbem Hinweis „Ältere Version“ samt Aktionen im Hinweiskasten bei älteren Varianten (wie `add-app-weather-configuration`, Entscheidung 4). Aktionen MUST nur erscheinen, wenn sie gerade nutzbar sind (ebd., Entscheidung 15).

#### Scenario: Ältere Version auf der Seite „Nachrichten“

- **WHEN** der Redakteur „App 2.1.0 bis vor 3.0.0“ wählt
- **THEN** zeigt der Hinweis „Ältere Version“ die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“
- **AND** sind die Felder schreibgeschützt, ohne Aktionen und ohne Speichern
