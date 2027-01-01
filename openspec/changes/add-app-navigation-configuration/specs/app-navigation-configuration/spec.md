## ADDED Requirements

### Requirement: Eigenständige Navigation unter Seiten & Navigation

Das Studio MUST die Reiter „Hauptnavigation“ und „Navigationsseiten“ unter „Anwendungen → App → Seiten & Navigation“ über das aktive Navigationsplugin bereitstellen. Der Host MUST dessen Rechte auch bei direkten Aufrufen prüfen. Das Startseitenplugin MUST unabhängig davon bleiben.

#### Scenario: Navigation deaktiviert

- **GIVEN** nur das Startseitenplugin ist aktiv und lesbar
- **WHEN** die Redaktion die gemeinsame Seite öffnet
- **THEN** bleibt die Startseite verfügbar und direkte Navigationsaktionen werden abgewiesen

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht des Navigation-Plugins, aber nicht das Schreibrecht
- **WHEN** er die Seite öffnet
- **THEN** sind alle Felder ausgegraut und es gibt kein Speichern

### Requirement: Varianten und begrenzte Projektion

Das Studio MUST den gemeinsamen Versionswähler nutzen, je Quelle die wirksame Variante anzeigen und ältere Varianten zunächst schreibschützen. Der Host MUST Modus und verfügbare Icons aus der wirksamen Konfiguration und dem App-Build ableiten. Die Berechtigung für einzelne Pfade MUST NOT den Zugriff auf das ganze Leitdokument eröffnen.

#### Scenario: Bereiche ohne fremde Inhalte

- **GIVEN** eine Rolle darf nur Navigation lesen
- **WHEN** sie eine App-Version auswählt
- **THEN** erhält sie die gültigen Bereiche und die benötigten Navigationswerte ohne fremde Felder aus `globalSettings`

#### Scenario: Icon-Set für die Auswahl

- **GIVEN** `globalSettings.settings.iconFamilies` ist `"fontawesome6"` und die Rolle darf keine fremden Dokumente lesen
- **WHEN** der Nutzer die Icon-Auswahl eines eigenen Tabs öffnet
- **THEN** zeigt sie die Namen von Font Awesome 6

#### Scenario: Unbekanntes Icon-Set

- **GIVEN** `globalSettings.settings.iconFamilies` enthält eine für den Build nicht belegte Bibliothek ohne gesicherte Auflösung
- **WHEN** der Redakteur einen eigenen Tab öffnet
- **THEN** sind „Icon“ und „Icon bei aktivem Tab“ schreibgeschützt
- **AND** lehnt der Server eine Änderung daran mit `rejected`, Grund `unsupportedIconSet`, ab

#### Scenario: ID von globalSettings ohne Leserecht

- **GIVEN** die Rolle darf keine fremden Dokumente lesen
- **WHEN** ein Request eine fremde `globalSettings`-Variante direkt adressiert
- **THEN** antwortet der Server mit `rejected` (`foreignDocument`) und liefert keine Daten

### Requirement: Geprüfter Wechsel der Hauptnavigation

Das Studio MUST Tabbar und Drawer untereinander zeigen und die inaktive Navigation zur Vorbereitung verfügbar halten. Genau eine Navigationsart MUST aktiv sein. Die Gegenoption MUST automatisch mit Hinweis wechseln. Getrennte Plattformen und Drawer-Icons MUST bis zur Unterstützung gesperrt bleiben. Vor dem Aktivieren MUST der Host die gespeicherte Zielkonfiguration, Revisionen, Pflichtangaben und erreichbaren Einstiege prüfen. Nur die autorisierte Änderung an `globalSettings.navigation` darf den Modus wechseln.

#### Scenario: Unvollständige Zielnavigation

- **GIVEN** der Drawer ist aktiv und die vorbereitete Tableiste enthält ein fehlendes Ziel
- **WHEN** die Redaktion die Tableiste aktivieren will
- **THEN** bleibt der Drawer aktiv und das fehlende Ziel wird genannt

#### Scenario: Gültiger Wechsel

- **WHEN** die Redaktion vom Drawer zur Tableiste wechseln möchte
- **THEN** zeigt Studio vor der Bestätigung die Auswirkungen auf Service und „Über die App“
- **AND** erst nach bestätigter Speicherung und Rücklesen der Zielkonfiguration wird der Modus geändert und separat überprüft

### Requirement: Strukturänderungen an Tabs und Seiten

Die Tabbar MUST bei Neuanlage oder geänderter Anzahl vier oder fünf Tabs enthalten. Unveränderte abweichende Bestandsgrößen MUST bearbeitbar bleiben. Die Startseite ist bei neuen Mandanten der erste Tab und darf nach erfolgreicher Prüfung ersetzt werden. Vor Strukturänderungen MUST der Host in Formular und JSON Verwendungsorte, Varianten, Indexverweise, Deep-Links, App-Start und Positionsansagen berücksichtigen. Bei ungeklärten Folgen MUST die betreffende Aktion gesperrt bleiben. Konflikte mit einer zwischenzeitlich geänderten Liste MUST vor dem Überschreiben gemeldet werden. Standardnamen und Zusatzfelder MUST ohne ausdrückliche Änderung erhalten bleiben. Eigene Tabs MUST eine Beschriftung und optionalen Screenreader-Text unterstützen.

#### Scenario: Bestehende Dreierleiste

- **WHEN** die Redaktion nur einen Titel einer Dreierleiste ändert
- **THEN** bleiben Anzahl und Reihenfolge erhalten und beim Hinzufügen ist die neue Größe vier zulässig

#### Scenario: Indexverweis würde das Ziel wechseln

- **WHEN** ein Verschieben die Bedeutung von `targetTabIndex` ungeklärt verändert
- **THEN** verhindern Formular und JSON die Strukturänderung und zeigen die betroffene Verwendung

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
- **WHEN** der Redakteur den Bereich „Tabbar“ öffnet
- **THEN** zeigt der Eintrag den Hinweis „Wird in der App nicht angezeigt“
- **AND** bleibt der Wert beim Speichern anderer Änderungen erhalten

### Requirement: Icons der eigenen Tabs

Die Auswahl MUST die wirksame Bibliotheksreihenfolge, app-eigene Symbole und die konkrete Tab-Komponente beachten. Der Server MUST neu gewählte ungültige Namen ablehnen. Bei nicht belegter Vorschau MUST der Originalwert erhalten bleiben. Reguläre und aktive Grafik sowie Bild- und Theme-Varianten MUST getrennt behandelt werden. Ein nicht unterstützter Formularweg MUST gesperrt bleiben, während berechtigte Bestandswerte im JSON bearbeitbar bleiben.

#### Scenario: Icon wählen

- **GIVEN** das Icon-Set der App ist Tabler und ein eigener Tab hat `iconName: "Location"`
- **WHEN** der Redakteur das Icon `map-pin` wählt und speichert
- **THEN** steht `iconName: "map-pin"` in der Datei und alle anderen Schlüssel des Tabs bleiben unverändert

#### Scenario: Name im Bestand außerhalb der Auswahl

- **GIVEN** ein eigener Tab mit `iconName: "Location"`
- **WHEN** der Redakteur nur die Beschriftung ändert und speichert
- **THEN** zeigt „Icon“ den Namen `Location` und `iconName` bleibt unverändert

#### Scenario: Tab mit eigenem Icon-Set

- **GIVEN** ein eigener Tab mit `iconSet` und `iconName` ohne belegte Unterstützung im Picker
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

Fehlt `tabNavigation` und nutzt die App die Tableiste, MUST der Bereich „Tabbar“ den Hinweis zur fehlenden Datei aus `add-app-configuration-module-contract` zeigen und darunter die fünf Standard-Tabs, die die App dann zeigt. Das Studio MUST NOT die Datei anlegen.

#### Scenario: Keine Datei tabNavigation

- **GIVEN** für die App gibt es keine Datei `tabNavigation`
- **WHEN** der Redakteur den Bereich „Tabbar“ öffnet
- **THEN** sieht er den Hinweis zur fehlenden Datei und die Tabs Start, Service, POI, Events und Menü
- **AND** legt das Studio keine Datei an

### Requirement: Drawer und Navigationsseiten getrennt bearbeiten

Der Drawer MUST die Schlüsselfolge von `navigation` und direkt eingebettete Parameter erhalten. Redaktionelle Einträge MUST ohne feste Obergrenze bearbeitbar sein. App-Vorgaben MUST gekennzeichnet und von der Speicherung ausgenommen bleiben. Der Baum MUST mehrere Wurzeln, gemeinsame Ziele, Zyklen und nicht verknüpfte Seiten berücksichtigen. `about` und `homeAbout` MUST als getrennte Quellen mit sichtbarem Rückfall angeboten werden. In `about` MUST geänderte Titel eindeutig sein. Unveränderte Duplikate MUST erhalten bleiben. Die Oberfläche MUST automatisch hinzugefügte Einstellungen und fehlende Quellen kennzeichnen.

#### Scenario: Gemeinsame Seite

- **GIVEN** zwei Einstiege führen zur selben Kachelseite
- **WHEN** einer der Links entfernt wird
- **THEN** bleiben die Seite und der zweite Verweis unverändert

#### Scenario: Sonderziel und Bildkachel

- **WHEN** die Redaktion nur die Abfrage im autorisierten JSON einer Bildkachel ändert
- **THEN** bleiben Motiv, Screenreader-Text und unbekannte Parameter erhalten
- **AND** beim Ersetzen des Motivs öffnet sich der gemeinsame Mediendialog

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

#### Scenario: Menü im Mainserver geändert

- **GIVEN** seit dem Laden kam im Mainserver ein Menüeintrag hinzu
- **WHEN** der Redakteur seine umsortierte Liste speichert
- **THEN** meldet der Server den Konflikt für die ganze Liste und bietet nur „Stand im Mainserver übernehmen“

### Requirement: Zentrale Pflege vor dezentraler Veröffentlichung

Der erste Lieferabschnitt MUST die direkte Auswirkung auf öffentliche Varianten erklären und jede geänderte Quelle über den gemeinsamen Host separat bestätigen. Private Entwürfe, Einzelveröffentlichung und Delegation MUST bis zum Nachweis stabiler Identitäten, privater Speicherung und serverseitiger Organisationsrechte gesperrt bleiben.

#### Scenario: Nur Informationsliste geändert

- **WHEN** die Redaktion ausschließlich `about` bearbeitet
- **THEN** wird nur diese Quelle geschrieben und unabhängig zurückgelesen

### Requirement: Wirkung je App-Version

Felder MUST die Mindest-App-Version aus dem Feldregister nach `add-app-configuration-module-contract` einhalten und darunter „Wirkt erst ab App {{Version}}.“ zeigen: die bisherigen Formularfelder für Tableiste und `about` ab 4.1.0, die Icons der Tabs und der Text für Screenreader in `about` ab 5.0.0. Weitere Funktionen erfordern den Nachweis für die betroffene Komponente und Version.

#### Scenario: Version vor 4.1.0

- **GIVEN** die Varianten von `tabNavigation` und `about` gelten nur für Apps vor 4.1.0
- **WHEN** der Redakteur die Seite öffnet
- **THEN** sind die betreffenden Formularfelder schreibgeschützt mit „Wirkt erst ab App 4.1.0.“

#### Scenario: Text für Screenreader im Menü vor 5.0.0

- **GIVEN** die Variante von `about` gilt nur für Apps vor 5.0.0
- **WHEN** ein Save den Text für Screenreader eines Menüeintrags setzt
- **THEN** antwortet der Server mit `rejected`, Grund `belowMinAppVersion`, und schreibt nichts
