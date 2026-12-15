## ADDED Requirements

### Requirement: Gutschein-Seite unter App › Module mit Rechten des Plugins vouchers

Das Studio MUST die Seite `/app-configuration/modules/vouchers` nach `add-app-configuration-module-contract` bereitstellen: Plugin `vouchers` aktiv, Lesen mit `vouchers.appConfiguration.read`, Speichern zusätzlich mit `vouchers.appConfiguration.update`. `vouchers.appConfiguration.read` MUST in `appModules.requiredAnyPermissions` stehen. Rechte von `application-workspace` oder anderen Modulen MUST NOT Zugriff auf `voucherHome` geben.

#### Scenario: Von der Übersicht zu Gutschein

- **GIVEN** ein Redakteur hat nur `vouchers.appConfiguration.read` und das Plugin `vouchers` ist aktiv
- **WHEN** er „App“ › „Module“ öffnet und die Kachel „Gutscheine“ wählt
- **THEN** öffnet sich die Gutschein-Seite mit den Kacheln der Gutschein-Startseite

#### Scenario: Wetterrecht öffnet voucherHome nicht

- **GIVEN** eine Rolle hat nur `weather.appConfiguration.read` und `.update`
- **WHEN** sie `voucherHome` lesen oder speichern will
- **THEN** antwortet der Server mit `rejected` und liefert keine Daten

#### Scenario: Allgemeine Rechte allein genügen nicht

- **GIVEN** eine Rolle hat nur `application-workspace.settings.read` und `.update`
- **WHEN** sie die Gutschein-Seite oder `voucherHome` über die API aufruft
- **THEN** werden Seite und Request abgewiesen

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Plugin `vouchers` ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer mit `vouchers.appConfiguration.read` die Seite aufruft
- **THEN** wird sie abgewiesen und die Übersicht zeigt keine Kachel „Gutscheine“

### Requirement: Rechte in der Rollenverwaltung

Das Plugin `vouchers` MUST die Actions `vouchers.appConfiguration.read` und `vouchers.appConfiguration.update` definieren. Die Rollenverwaltung MUST sie anzeigen und zuweisbar machen; standardmäßig MUST nur `system_admin` sie erhalten.

#### Scenario: Recht einer Rolle zuweisen

- **GIVEN** ein Administrator öffnet eine Rolle in der Rollenverwaltung
- **WHEN** er die Rechte des Plugins `vouchers` ansieht
- **THEN** kann er „Gutschein-Startseite ansehen“ und „Gutschein-Startseite bearbeiten“ zuweisen

### Requirement: Neuer Dokumenttyp voucherHome mit Liste als Wurzel

Das Studio MUST `voucherHome` als neuen Dokumenttyp mit Liste als Wurzel über das Feldregister nach `add-app-configuration-module-contract` lesen und schreiben, mit eigenen Lese-, Save- und Konfliktschemas. Variantenliste und Lesen nach ID MUST nur Dateien mit dem Namen `voucherHome` liefern; wie im Mainserver gilt dabei keine Unterscheidung von Groß- und Kleinschreibung (Vertrag, Umsetzungsentscheidung 3).

#### Scenario: Name mit anderer Schreibweise

- **GIVEN** im Mainserver gibt es eine Datei `voucherhome`
- **WHEN** ein Redakteur mit Gutschein-Rechten deren ID lesen will
- **THEN** liefert der Server sie wie `voucherHome`, weil der Mainserver Namen ohne Groß- und Kleinschreibung vergleicht

#### Scenario: ID von globalSettings

- **GIVEN** eine Rolle hat nur Gutschein-Rechte
- **WHEN** ein Request die ID einer `globalSettings`-Variante nennt
- **THEN** antwortet der Server mit `rejected`

### Requirement: Fehlende Datei, leere Liste und nicht lesbare Datei

Fehlt `voucherHome`, MUST die Seite den Hinweis nach `add-app-configuration-module-contract` zeigen und MUST NOT die Datei anlegen. Ist die Liste leer (`[]`), MUST die Seite ohne Reiter die Karte „Kacheln auf der Gutschein-Startseite“ mit „Für diese App-Version gibt es noch keine Kacheln. Die Gutschein-Startseite zeigt dann nur den Text und die Anmeldung. Kacheln richtet das SVS-Team ein.“ zeigen. Ist die Wurzel keine Liste, MUST die Seite einen Fehlerhinweis zeigen. In allen Fällen MUST kein Write stattfinden.

#### Scenario: Datei fehlt

- **GIVEN** es gibt keine Datei `voucherHome`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt sie „Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.“ ohne Reiter
- **AND** zeigt der Versionswähler keine Auswahl und es findet kein Write statt

#### Scenario: Leere Liste

- **GIVEN** `voucherHome` ist `[]`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** sieht er den Hinweis zur leeren Liste, keine Reiter und die Speicherleiste „Alle Änderungen gespeichert · zuletzt geprüft im Mainserver“

#### Scenario: Wurzel ist keine Liste

- **GIVEN** `voucherHome` ist ein Objekt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt die Seite den Fehlerhinweis „nicht unterstützt“ und nichts ist bearbeitbar

### Requirement: Kacheln bearbeiten und Bestand erhalten

Die Seite MUST je Kachel einen Reiter in der Reihenfolge der Datei zeigen und MUST NOT Kacheln anlegen, entfernen oder umsortieren. Sie MUST je Kachel zur Gutscheinliste Kachelbild, Screenreader-Text, Titel der Gutscheinliste, Bild der Gutschein-Startseite, Kategorie-Auswahl, Höchstzahl angezeigter Gutscheine und Sortierung bearbeitbar machen. Nicht bearbeitete Kacheln und Schlüssel MUST wertgleich bleiben.

#### Scenario: Bearbeiten erhält Kategorien

- **GIVEN** die zweite Kachel enthält `params.queryVariables.categoryIds` und `categoryId`
- **WHEN** der Redakteur ihren Titel ändert und speichert
- **THEN** ändert sich nur `params.title`
- **AND** bleiben alle anderen Kacheln und Schlüssel wertgleich

#### Scenario: Anzahl der Kacheln bleibt

- **GIVEN** `voucherHome` enthält drei Kacheln
- **WHEN** der Redakteur die Seite öffnet
- **THEN** gibt es drei Reiter ohne Icon und keine Aktion zum Hinzufügen, Entfernen oder Umsortieren

### Requirement: Feldzustände der Kachelfelder

Die Kachelfelder MUST die Zustände nach `add-app-configuration-module-contract` mit den Regeln aus `design.md` („Feldzustände je Kachelfeld“) zeigen. `null` bei `showFilter` MUST wie fehlend als „an“ gelten. Nicht abbildbare Werte (z. B. `limit: "20"`, `params` oder `queryVariables` kein Objekt, doppelter Schlüssel, `order` außerhalb von `GenericItemOrder`) MUST `unsupported`, schreibgeschützt und unverändert bleiben.

#### Scenario: Limit als Text

- **GIVEN** eine Kachel hat `limit: "20"`
- **WHEN** der Redakteur ihren Titel ändert und speichert
- **THEN** zeigt das Feld „nicht unterstützt“ schreibgeschützt
- **AND** bleibt `"20"` unverändert

#### Scenario: Bestandswert über der Grenze

- **GIVEN** eine Kachel hat `limit: 500`
- **WHEN** der Redakteur ihre Sortierung ändert und speichert
- **THEN** wird gespeichert und `limit` bleibt `500`

#### Scenario: Schalter ist null

- **GIVEN** eine Kachel hat `showFilter: null`
- **WHEN** der Redakteur ihren Reiter wählt
- **THEN** steht der Schalter auf „an“, ohne Badge

#### Scenario: Unbekannte Sortierung aus dem Mainserver

- **GIVEN** eine Kachel hat `order: "publicationDate_DESC"`
- **WHEN** der Redakteur etwas anderes ändert und speichert
- **THEN** zeigt die Sortierung „Eigene Sortierung“ und der Wert bleibt unverändert

#### Scenario: Ungültige Sortierung

- **GIVEN** eine Kachel hat `order: "random"`
- **WHEN** der Redakteur ihren Reiter wählt
- **THEN** ist die Sortierung „nicht unterstützt“ und schreibgeschützt

### Requirement: Pflichtangaben und Leeren je Feld

Wird ein Feld einer Kachel geändert, MUST der Screenreader-Text dieser Kachel 1–200 Zeichen haben; unveränderte Kacheln ohne Screenreader-Text MUST NOT das Speichern sperren. Ein gesetztes Kachelbild MUST NOT geleert werden. Leeren von Titel oder Höchstzahl und „Festlegung entfernen“ bei Bild der Gutschein-Startseite und Sortierung MUST den Schlüssel entfernen.

#### Scenario: Pflichtangabe fehlt bei geänderter Kachel

- **GIVEN** eine Kachel hat keinen Screenreader-Text
- **WHEN** der Redakteur ihren Titel ändert
- **THEN** zeigt der Screenreader-Text einen Fehler, der Reiter ist markiert
- **AND** zeigt die Speicherleiste den Hinweis auf den Fehler statt des Speichern-Buttons

#### Scenario: Bestandskachel ohne Screenreader-Text

- **GIVEN** die erste Kachel hat keinen Screenreader-Text
- **WHEN** der Redakteur nur die zweite Kachel ändert und speichert
- **THEN** wird gespeichert und die erste Kachel bleibt unverändert

#### Scenario: Kopfbild entfernen

- **GIVEN** eine Kachel hat `params.headerImage`
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** fehlt der Schlüssel `headerImage` in der Kachel

### Requirement: Bild-URLs prüfen

Für geänderte Kachelbilder und Bilder der Gutschein-Startseite MUST das Studio in Client und Save-Schema prüfen: Schema `https`, keine Zugangsdaten in der URL, höchstens 2048 Zeichen.

#### Scenario: URL mit Zugangsdaten

- **WHEN** der Redakteur `https://nutzer:geheim@bilder.example/tile.png` als Kachelbild einträgt
- **THEN** zeigt das Feld einen Fehler und Speichern ist gesperrt
- **AND** lehnt der Server einen solchen Request mit `invalid` ab

### Requirement: Höchstzahl angezeigter Gutscheine

Das Feld `limit` MUST als „Höchstzahl angezeigter Gutscheine“ mit dem Hilfetext „Die Liste zeigt höchstens so viele Gutscheine. Weitere erscheinen nicht.“ erscheinen. Geänderte Werte MUST ganze Zahlen von 1 bis 50 sein.

#### Scenario: Wert über 50

- **WHEN** der Redakteur 60 einträgt
- **THEN** zeigt das Feld einen Fehler und der Reiter ist markiert

### Requirement: Feste Kategorie anzeigen

Eine gesetzte `params.queryVariables.categoryId` MUST angezeigt und beim Speichern erhalten werden. Ist sie gesetzt, MUST der Schalter „Kategorie-Auswahl über der Liste zeigen“ den Hinweis „Die Liste ist auf eine Kategorie festgelegt. Ab App 4.3.0 blendet die App die Auswahl dann aus.“ zeigen.

#### Scenario: Kachel mit fester Kategorie

- **GIVEN** eine Kachel hat `categoryId: "12"`
- **WHEN** der Redakteur ihren Reiter wählt
- **THEN** sieht er „Feste Kategorie: 12“ und den Hinweis am Schalter

### Requirement: Hinweise zur Wirkung von Kachelbild und Screenreader-Text

Hat eine Kachel `iconName`, `svg` oder `icon`, MUST das Kachelbild den Hinweis „Diese Kachel zeigt ein Symbol, das Bild wird nicht genutzt.“ zeigen. Fehlt `title` auf oberster Ebene, MUST der Screenreader-Text darauf hinweisen, dass eine Änderung die persönliche Anordnung dieser Kachel in der App zurücksetzt.

#### Scenario: Kachel mit Symbol

- **GIVEN** eine Kachel hat `iconName` und `tile`
- **WHEN** der Redakteur ihren Reiter wählt
- **THEN** zeigt das Kachelbild den Hinweis zum Symbol

### Requirement: Kacheln mit anderem Ziel nur anzeigen

Kacheln, deren `routeName` nicht `VoucherIndex` oder deren `params.query` nicht `vouchers` ist, MUST schreibgeschützt erscheinen. Der Server MUST Änderungen daran mit `rejected` (Grund `tileNotEditable`) ablehnen.

#### Scenario: Kachel zur Karte

- **GIVEN** eine Kachel hat `routeName: "Map"`
- **WHEN** der Redakteur ihren Reiter wählt
- **THEN** sieht er den Hinweis „Diese Kachel öffnet keine Gutscheinliste“ und keine bearbeitbaren Felder

### Requirement: Lesen ohne Schreibrecht

Ohne `vouchers.appConfiguration.update` MUST die Seite alle Kacheln und Felder schreibgeschützt zeigen, ohne Aktionen und ohne Speichern. Der Server MUST Änderungen ohne dieses Recht mit `rejected` ablehnen.

#### Scenario: Nur Leserecht

- **GIVEN** ein Redakteur hat nur `vouchers.appConfiguration.read`
- **WHEN** er die Gutschein-Seite öffnet
- **THEN** sieht er alle Reiter und Felder ausgegraut, ohne „Festlegung entfernen“ und ohne „Einstellungen speichern“

### Requirement: Ein gemeinsames Speichern mit Abgleich je Kachel

Die Seite MUST alle Änderungen mit „Einstellungen speichern“ übernehmen. Kennung einer Kachel MUST `routeName`, `params.query`, `queryVariables.categoryId` und `queryVariables.categoryIds` sein. Bei gleicher Struktur und eindeutigen Kennungen MUST der Abgleich nur bearbeitete Schlüssel je Index prüfen und schreiben. Sonst MUST die Listenregel des Vertrags gelten: Konflikt nur, wenn sich die Liste seit dem Laden im Mainserver geändert hat, dann nur „Stand im Mainserver übernehmen“.

#### Scenario: Fremde Änderung an anderer Kachel

- **GIVEN** nach dem Laden hat jemand den Titel der dritten Kachel geändert
- **WHEN** der Redakteur die Sortierung der ersten Kachel ändert und speichert
- **THEN** zeigt die Seite keinen Konflikt, sondern nur „Abgleich bestätigen“ wie auf allen Modulseiten
- **AND** wird danach gespeichert und der fremde Titel bleibt erhalten

#### Scenario: Konflikt am selben Schlüssel

- **GIVEN** nach dem Laden hat jemand den Titel der ersten Kachel geändert
- **WHEN** der Redakteur denselben Titel ändert und speichert
- **THEN** zeigt die Seite für diesen Titel „Meine Änderung“ oder „Stand im Mainserver“
- **AND** wird erst nach „Abgleich bestätigen“ geschrieben

#### Scenario: Zwei Kacheln mit gleicher Kennung

- **GIVEN** zwei Kacheln führen ohne Kategorie zur Gutscheinliste und nach dem Laden hat jemand eine davon geändert
- **WHEN** der Redakteur eine Kachel ändert und speichert
- **THEN** bietet die Seite nur „Stand im Mainserver übernehmen“ für die ganze Liste

#### Scenario: Gleiche Kennung ohne fremde Änderung

- **GIVEN** zwei Kacheln führen ohne Kategorie zur Gutscheinliste und die Liste ist seit dem Laden unverändert
- **WHEN** der Redakteur eine Kachel ändert und speichert
- **THEN** wird ohne Konflikt gespeichert

#### Scenario: Struktur geändert

- **GIVEN** nach dem Laden wurde im Mainserver eine Kachel eingefügt
- **WHEN** der Redakteur eine Kachel ändert und speichert
- **THEN** bietet die Seite nur „Stand im Mainserver übernehmen“ für die ganze Liste
- **AND** lehnt der Server `studio` für diese Liste mit `rejected` ab

### Requirement: Versionswähler mit Hinweis zur gewählten Version

Die Seite MUST den Versionswähler aus `add-app-version-selection` für die Varianten von `voucherHome` zeigen, mit grünem Hinweis „Aktuelle Version“ und gelbem Hinweis „Ältere Version“ samt Aktionen im Hinweiskasten. Für Varianten unter App 4.0.0 MUST die Seite nach `add-app-configuration-module-contract` nur den Versionshinweis und „In dieser App-Version gibt es diese Einstellungen noch nicht.“ zeigen.

#### Scenario: Ältere Version ab 4.0.0

- **WHEN** der Redakteur „App 4.0.0 bis vor 5.0.0“ wählt
- **THEN** zeigt der Hinweis „Ältere Version“ die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“
- **AND** sind die Felder schreibgeschützt, ohne Aktionen und ohne Speichern

#### Scenario: Variante vor App 4.0.0

- **WHEN** der Redakteur „App 2.1.0 bis vor 3.0.0“ wählt
- **THEN** zeigt die Seite nur den Versionshinweis und „In dieser App-Version gibt es diese Einstellungen noch nicht.“
- **AND** lehnt der Server Änderungen mit `rejected` (Grund `belowMinAppVersion`) ab
