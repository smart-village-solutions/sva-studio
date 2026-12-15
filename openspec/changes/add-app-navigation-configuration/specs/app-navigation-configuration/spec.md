## ADDED Requirements

### Requirement: Seite „Navigation“ unter App

Das Studio MUST die Seite `/app-configuration/navigation` mit dem Seitenleisten-Eintrag „Navigation“ unter „App“ bereitstellen, mit den Reitern „Tableiste“ und „Menü“. Die Seite MUST zu einem eigenen Plugin gehören. Lesen MUST das Leserecht dieses Plugins und ein aktives Plugin erfordern, Speichern zusätzlich sein Schreibrecht. Der Server MUST das auch bei direkten API-Aufrufen prüfen.

#### Scenario: Aus der Seitenleiste zu Navigation

- **GIVEN** ein Nutzer mit dem Leserecht des Navigation-Plugins
- **WHEN** er unter „App“ den Eintrag „Navigation“ wählt
- **THEN** öffnet sich die Seite „Navigation“ mit den Reitern „Tableiste“ und „Menü“

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Navigation-Plugin ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht des Navigation-Plugins, aber nicht das Schreibrecht
- **WHEN** er die Seite öffnet
- **THEN** sind alle Felder ausgegraut und es gibt kein Speichern

### Requirement: Versionswähler ohne Zugriff auf globalSettings

Die Seite MUST den Versionswähler aus `add-app-version-selection` mit den Versionsbereichen von `globalSettings` zeigen. `tabNavigation` und `about` MUST Folgedokumente sein. Navigation hat kein Feld in `globalSettings`. Der Server MUST deshalb nach den Regeln „Leitdokument ohne lesbares Feld“ und „Abgeleitete Werte aus dem Leitdokument“ aus `add-app-configuration-module-contract` die Versionsbereiche von `globalSettings` und die Werte `navigationMode` und `iconFamily` der gewählten Variante liefern, wenn der Nutzer das Leserecht des Navigation-Plugins hat. IDs und Inhalt von `globalSettings` MUST NOT an den Client gehen. `globalSettings` MUST NOT geschrieben werden.

#### Scenario: Bereiche ohne Inhalt

- **GIVEN** eine Rolle hat nur die Rechte des Navigation-Plugins
- **WHEN** der Nutzer die Seite öffnet
- **THEN** enthält die Antwort die Bereiche von `globalSettings`, `navigationMode` und `iconFamily`, aber keine ID und keinen Inhalt dieser Datei

#### Scenario: Icon-Set für die Auswahl

- **GIVEN** `globalSettings.settings.iconFamilies` ist `"fontawesome6"` und eine Rolle hat nur die Rechte des Navigation-Plugins
- **WHEN** der Nutzer die Icon-Auswahl eines eigenen Tabs öffnet
- **THEN** zeigt sie die Namen von Font Awesome 6

#### Scenario: Unbekanntes Icon-Set

- **GIVEN** `globalSettings.settings.iconFamilies` ist `["ionicons", "tabler"]`
- **WHEN** der Redakteur einen eigenen Tab öffnet
- **THEN** sind „Icon“ und „Icon bei aktivem Tab“ schreibgeschützt
- **AND** lehnt der Server eine Änderung daran mit `rejected`, Grund `unsupportedIconSet`, ab

#### Scenario: ID von globalSettings ohne Leserecht

- **GIVEN** eine Rolle hat nur die Rechte des Navigation-Plugins
- **WHEN** ein Request die ID einer `globalSettings`-Variante nennt
- **THEN** antwortet der Server mit `rejected` (`foreignDocument`) und liefert keine Daten

### Requirement: Navigationsart nur anzeigen

Die Seite MUST die Navigationsart der gewählten Version als abgeleitetes Lesefeld aus `globalSettings.navigation` zeigen („Die App nutzt die Tableiste.“ oder „Die App nutzt das Seitenmenü.“). Sie MUST NOT änderbar sein. Nutzt die Version das Seitenmenü, MUST der Reiter „Tableiste“ nur den Hinweis „Die App nutzt das Seitenmenü“ mit „Die Tableiste wird deshalb in der App nicht angezeigt. Das SVS-Team kann das im Mainserver umstellen.“ zeigen, ohne Felder, auch wenn `tabNavigation` fehlt. Der Reiter „Menü“ MUST bearbeitbar bleiben und den Hinweis „Die App nutzt das Seitenmenü“ mit „Diese Einträge erscheinen nur, wenn ein Eintrag im Seitenmenü auf diese Liste führt.“ zeigen.

#### Scenario: Seitenmenü aktiv, Tableiste

- **GIVEN** `globalSettings.navigation` ist `"drawer"`
- **WHEN** der Redakteur den Reiter „Tableiste“ öffnet
- **THEN** sieht er nur den Hinweis, dass die App das Seitenmenü nutzt und die Tableiste nicht zeigt, und keine Felder

#### Scenario: Seitenmenü aktiv, Menü

- **GIVEN** `globalSettings.navigation` ist `"drawer"`
- **WHEN** der Redakteur im Reiter „Menü“ einen Eintrag umsortiert und speichert
- **THEN** wird `about` geschrieben und der Reiter zeigt den Hinweis, dass die Einträge nur über das Seitenmenü erscheinen

### Requirement: Tabs der Tableiste

Der Reiter „Tableiste“ MUST die Tabs aus `tabNavigation.tabConfigs` in der Reihenfolge der Datei zeigen. Umsortieren, Hinzufügen und Entfernen MUST NOT möglich sein; der Server MUST einen Request, der gegenüber dem geladenen Stand Anzahl oder Reihenfolge der Tabs oder einen Standard-Tab ändert oder einen neuen Eintrag (`origin: null`) enthält, ohne Write mit `rejected`, Grund `fixedTabs`, ablehnen. Hat sich die Liste seit dem Laden im Mainserver geändert, MUST zuerst der Listenkonflikt nach dem Vertrag gelten. Standard-Tabs (Zeichenkette) MUST die Beschriftung aus der App und den Hinweis „Standard-Tab der App. Beschriftung und Icon legt die App fest.“ zeigen und MUST NOT änderbar sein. Bei eigenen Tabs MUST die Beschriftung (`label`, Pflicht) und der Text für Screenreader (`accessibilityLabel`) änderbar sein. Alle anderen Schlüssel eines Tabs MUST erhalten bleiben, soweit die Anforderung „Icons der eigenen Tabs“ nichts anderes regelt.

#### Scenario: Beschriftung ändern

- **GIVEN** ein eigener Tab mit `label: "Mein Ort"` und `iconName: "Location"`
- **WHEN** der Redakteur die Beschriftung in „Unser Ort“ ändert und speichert
- **THEN** steht `label: "Unser Ort"` in der Datei und `iconName` bleibt unverändert

#### Scenario: Beschriftung leer

- **GIVEN** ein eigener Tab mit Beschriftung
- **WHEN** der Redakteur die Beschriftung eines eigenen Tabs leert
- **THEN** zeigt das Feld einen Fehler und Speichern ist nicht möglich

#### Scenario: Unbekannter Standard-Tab

- **GIVEN** `tabConfigs` enthält die Zeichenkette `"home"`
- **WHEN** der Redakteur den Reiter „Tableiste“ öffnet
- **THEN** zeigt der Eintrag den Hinweis „Wird in der App nicht angezeigt“
- **AND** bleibt der Wert beim Speichern anderer Änderungen erhalten

### Requirement: Icons der eigenen Tabs

Bei eigenen Tabs ohne `iconSet` MUST „Icon“ (`iconName`) und „Icon bei aktivem Tab“ (`activeIconName`) über eine Auswahl mit Suche änderbar sein. Zur Auswahl MUST die Namen des Icon-Sets der App (`settings.iconFamilies`; ohne Angabe Tabler) stehen, die die App 5.0.0 kennt; die Vorschau MUST das Icon zeigen, das die App für den Namen zeigt. Gespeichert MUST der Name werden; einen neu gewählten Namen außerhalb des Icon-Sets der App MUST der Server mit `invalid` ablehnen. „Icon bei aktivem Tab“ MUST sich entfernen lassen, „Icon“ MUST NOT. Ein Name im Bestand außerhalb der Auswahl MUST mit Vorschau wie in der App angezeigt werden und beim Speichern anderer Änderungen erhalten bleiben. `iconSet` MUST erhalten bleiben. Bei Tabs mit eigenem `iconSet` MUST „Icon“ und „Icon bei aktivem Tab“ schreibgeschützt sein und `iconName` und `activeIconName` MUST unverändert erhalten bleiben. Tabs mit Bild-Icon (`icon` oder `svg`, ohne `iconName`) MUST keine Icon-Felder zeigen.

#### Scenario: Icon wählen

- **GIVEN** das Icon-Set der App ist Tabler und ein eigener Tab hat `iconName: "Location"`
- **WHEN** der Redakteur das Icon `map-pin` wählt und speichert
- **THEN** steht `iconName: "map-pin"` in der Datei und alle anderen Schlüssel des Tabs bleiben unverändert

#### Scenario: Name im Bestand außerhalb der Auswahl

- **GIVEN** ein eigener Tab mit `iconName: "Location"`
- **WHEN** der Redakteur nur die Beschriftung ändert und speichert
- **THEN** zeigt „Icon“ den Namen `Location` und `iconName` bleibt unverändert

#### Scenario: Tab mit eigenem Icon-Set

- **GIVEN** ein eigener Tab mit `iconSet` und `iconName`
- **WHEN** der Redakteur den Tab öffnet und nur die Beschriftung ändert und speichert
- **THEN** sind „Icon“ und „Icon bei aktivem Tab“ schreibgeschützt
- **AND** bleiben `iconSet`, `iconName` und `activeIconName` unverändert

#### Scenario: Tab mit Bild-Icon

- **GIVEN** ein eigener Tab mit `icon` und ohne `iconName`
- **WHEN** der Redakteur den Tab öffnet
- **THEN** sieht er keine Icon-Felder, sondern den Hinweis, dass der Tab ein Bild als Icon nutzt, und `icon` bleibt beim Speichern unverändert

#### Scenario: Icon bei aktivem Tab entfernen

- **GIVEN** das Icon-Set der App ist Tabler und ein eigener Tab hat `iconName: "map-pin"` und `activeIconName: "map-pin-filled"`, ohne `activeIcon` und `activeSvg`
- **WHEN** der Redakteur das Icon bei aktivem Tab entfernt und speichert
- **THEN** fehlt `activeIconName` in der Datei und die App zeigt auch beim aktiven Tab das Icon aus `iconName`

### Requirement: Fehlende Tableiste

Fehlt `tabNavigation` und nutzt die App die Tableiste, MUST der Reiter „Tableiste“ den Hinweis zur fehlenden Datei aus `add-app-configuration-module-contract` zeigen und darunter die fünf Standard-Tabs, die die App dann zeigt. Das Studio MUST NOT die Datei anlegen.

#### Scenario: Keine Datei tabNavigation

- **GIVEN** für die App gibt es keine Datei `tabNavigation`
- **WHEN** der Redakteur den Reiter „Tableiste“ öffnet
- **THEN** sieht er den Hinweis zur fehlenden Datei und die Tabs Start, Service, POI, Events und Menü
- **AND** legt das Studio keine Datei an

### Requirement: Einträge des Menüs

Der Reiter „Menü“ MUST die Einträge aus `about` als Liste anbieten, mit „Nach oben“ und „Nach unten“, Titel (Pflicht) und Text für Screenreader. Ein geänderter Titel MUST in der Liste eindeutig sein; doppelte Bestandstitel MUST das Speichern nicht sperren. Hinzufügen und Entfernen MUST NOT möglich sein; einen Request, der einen neuen Eintrag (`origin: null`) enthält oder einen Eintrag des geladenen Stands weglässt, MUST der Server ohne Write mit `rejected`, Grund `fixedMenuEntries`, ablehnen. Hat sich die Liste seit dem Laden im Mainserver geändert, MUST zuerst der Listenkonflikt nach dem Vertrag gelten. Ziele MUST NOT angezeigt oder geändert werden; alle anderen Schlüssel eines Eintrags MUST erhalten bleiben. Hat kein Eintrag `routeName: 'Settings'`, MUST unter der Liste ein Hinweis stehen, dass die App „App-Einstellungen“ selbst ans Ende hängt. Fehlt `about` oder ist die Liste leer, MUST der Reiter den Hinweis zur fehlenden Datei zeigen.

#### Scenario: Menüpunkt umsortieren

- **GIVEN** das Menü enthält „Rathaus“, „Kontakt“, „Impressum“
- **WHEN** der Redakteur „Kontakt“ nach oben verschiebt und speichert
- **THEN** steht „Kontakt“ an erster Stelle und behält `routeName` und `params`

#### Scenario: Doppelter Titel

- **GIVEN** das Menü enthält „Rathaus“ und „Kontakt“
- **WHEN** der Redakteur „Kontakt“ in „Rathaus“ umbenennt
- **THEN** zeigt das Feld „Diesen Titel gibt es im Menü schon.“ und Speichern ist nicht möglich

#### Scenario: Doppelter Bestandstitel

- **GIVEN** das Menü enthält zweimal „Kontakt“
- **WHEN** der Redakteur einen anderen Eintrag umbenennt und speichert
- **THEN** wird gespeichert und beide „Kontakt“ bleiben unverändert

#### Scenario: Menüeintrag über die API anlegen

- **GIVEN** das Menü enthält drei Einträge
- **WHEN** ein Request die Liste mit einem vierten Eintrag (`origin: null`) sendet
- **THEN** antwortet der Server mit `rejected`, Grund `fixedMenuEntries`, und schreibt nichts

#### Scenario: Menüeintrag ersetzen

- **GIVEN** das Menü enthält drei Einträge
- **WHEN** ein Request zwei geladene Einträge und einen neuen Eintrag (`origin: null`) sendet
- **THEN** antwortet der Server mit `rejected`, Grund `fixedMenuEntries`, und schreibt nichts

#### Scenario: Menü im Mainserver geändert

- **GIVEN** seit dem Laden kam im Mainserver ein Menüeintrag hinzu
- **WHEN** der Redakteur seine umsortierte Liste speichert
- **THEN** meldet der Server den Konflikt für die ganze Liste und bietet nur „Stand im Mainserver übernehmen“

### Requirement: Ein Speichern für beide Dateien

Die Seite MUST Änderungen aus beiden Reitern mit einem „Einstellungen speichern“ übernehmen, nach den Regeln für mehrere Dateien aus `add-app-configuration-module-contract`. Eine unveränderte Datei MUST NOT geschrieben werden.

#### Scenario: Nur Menü geändert

- **GIVEN** beide Dateien sind vorhanden
- **WHEN** der Redakteur nur im Reiter „Menü“ ändert und speichert
- **THEN** wird `about` geschrieben und `tabNavigation` nicht

### Requirement: Wirkung je App-Version

Felder MUST die Mindest-App-Version aus dem Feldregister nach `add-app-configuration-module-contract` einhalten und darunter „Wirkt erst ab App {{Version}}.“ zeigen: alle Felder ab 4.1.0, die Icons der Tabs und der Text für Screenreader im Menü ab 5.0.0.

#### Scenario: Version vor 4.1.0

- **GIVEN** die Varianten von `tabNavigation` und `about` gelten nur für Apps vor 4.1.0
- **WHEN** der Redakteur die Seite öffnet
- **THEN** sind alle Felder schreibgeschützt mit „Wirkt erst ab App 4.1.0.“

#### Scenario: Text für Screenreader im Menü vor 5.0.0

- **GIVEN** die Variante von `about` gilt nur für Apps vor 5.0.0
- **WHEN** ein Save den Text für Screenreader eines Menüeintrags setzt
- **THEN** antwortet der Server mit `rejected`, Grund `belowMinAppVersion`, und schreibt nichts
