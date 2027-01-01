## ADDED Requirements

### Requirement: Eigenständige Navigation unter Seiten & Navigation

Das aktive Navigationsplugin MUST unter „Anwendungen → App → Seiten & Navigation“ ab Abschnitt 0 den Reiter „Navigationsseiten“ lesend bereitstellen. Ab 1a MUST der Reiter „Hauptnavigation“ und ab 1b die Bearbeitung der Navigationsseiten verfügbar sein. Der Host MUST dessen Rechte auch bei direkten Aufrufen prüfen. Das Startseitenplugin MUST unabhängig davon bleiben.

#### Scenario: Navigation deaktiviert

- **GIVEN** nur das Startseitenplugin ist aktiv und lesbar
- **WHEN** die Redaktion die gemeinsame Seite öffnet
- **THEN** bleibt die Startseite verfügbar und direkte Navigationsaktionen werden abgewiesen

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht des Navigation-Plugins, aber nicht das Schreibrecht
- **WHEN** er die Seite öffnet
- **THEN** sind alle Felder ausgegraut und es gibt kein Speichern

### Requirement: Vorhandene Seiten und Verwendungen automatisch erkennen

Studio MUST die erkennbaren Seiten und Verweise je Mandant und Vorschauversion aus den autorisierten Mainserver-Dokumenten ableiten. Es MUST bestätigte Ziele, App-Vorgaben, inaktive Einstiege und ungeklärte Fundstellen unterscheiden. Die Übersicht MUST ohne manuellen Import, vorab gepflegte Verweise oder gespeicherte Baumstruktur funktionieren. Eine abgeleitete Verknüpfung MUST NOT ein Bearbeitungsrecht begründen.

#### Scenario: Zwei Wege und ein Rückverweis

- **GIVEN** der [Prüfbestand](../../design.md#prüfbestand-für-die-entwicklung) für 5.0.0
- **WHEN** die Redaktion die Übersicht erstmals öffnet
- **THEN** führen die Liste „Rathaus“ und das Informationsmenü zur selben wirksamen Seite „Formulare“
- **AND** der Rückverweis beendet nur den aktuellen Zweig und der fehlende Eintrag „Archiv“ bleibt als Fundstelle sichtbar
- **AND** es erfolgt kein Schreibzugriff

#### Scenario: Abweichende Version oder anderer Mandant

- **GIVEN** im Prüfbestand existiert „Rathaus“ erst ab 5.0.0 und „Archiv“ ausschließlich in einer anderen Instanz
- **WHEN** die Redaktion die Vorschau auf 4.5.0 umstellt
- **THEN** unterscheidet Studio fehlende passende Version von fehlendem Zieldokument und liefert keine fremden Daten
- **AND** der Weg aus dem Informationsmenü zur Seite „Formulare“ bleibt erhalten

#### Scenario: Rückfall nur bei vollständig fehlendem Namen

- **GIVEN** es gibt eine unversionierte Variante von `homeAbout`
- **WHEN** bei Vorschau 5.0.0 erstmals ein `about` ab 6.0.0 hinzukommt
- **THEN** zeigt Studio für die Anfrage `about` keine wirksame Variante mehr und erhält die unabhängige Quelle `homeAbout`

#### Scenario: Unvollständige oder mehrdeutige Daten

- **WHEN** ein Ziel mehrere gleichwertige Varianten, nicht lesbaren Inhalt oder eine unerwartete Struktur hat
- **THEN** bleibt der betreffende Verweis ungeklärt und andere lesbare Zweige bleiben nutzbar
- **AND** weder ein fehlender Einstieg noch eine ungeklärte Zuordnung berechtigt zur Bereinigung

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
- **AND** lehnt der Server eine ungeprüfte Neuauswahl mit `rejected`, Grund `unsupportedIconSet`, ab

#### Scenario: ID von globalSettings ohne Leserecht

- **GIVEN** die Rolle darf keine fremden Dokumente lesen
- **WHEN** ein Request eine fremde `globalSettings`-Variante direkt adressiert
- **THEN** antwortet der Server mit `rejected` (`foreignDocument`) und liefert keine Daten

### Requirement: Geprüfter Wechsel der Hauptnavigation

Das Studio MUST die wirksame Navigationsart für die gewählte App-Version und darunter beide Konfigurationen zeigen. Ab 1d MUST eine einzige gemeinsame Auswahl „Tableiste“ oder „Seitenmenü“ zunächst die Vorschau ändern. Getrennte Plattformoptionen, gekoppelte Schalter und eine Auswahl für Drawer-Icons MUST entfallen. Der Host MUST vor dem Speichern einer Konfiguration deren Wirkung über alle betroffenen Versionsbereiche prüfen. Vor einem Moduswechsel MUST die gespeicherte Zielkonfiguration bestätigt sein. Erst nach erneuter Prüfung der Revisionen, Pflichtangaben und erreichbaren Einstiege und nach Bestätigung der Folgen darf der Host ausschließlich `globalSettings.navigation` ändern. Bei ungeklärten Auswirkungen MUST die jeweilige Änderung gesperrt bleiben.

#### Scenario: Inaktive Tableiste hat öffentliche Wirkung

- **GIVEN** App 5.0.0 verwendet den Drawer und App 4.5.0 verwendet dieselbe unversionierte Tableiste, die in der Vorschau 5.0.0 inaktiv ist
- **WHEN** die Redaktion ab 1a eine Beschriftung der Tableiste ändern will
- **THEN** zeigt Studio vor dem Speichern die Wirkung für 4.5.0 und verlangt deren Bestätigung
- **AND** ein Abbruch schreibt nichts und eine Bestätigung ändert nur die Tableiste

#### Scenario: Zielkonfiguration nicht bestätigt

- **WHEN** das Rücklesen der Zielkonfiguration fehlschlägt
- **THEN** wird der Modus nicht geschrieben

#### Scenario: Modus nach dem Wechsel nicht bestätigt

- **WHEN** erst das Rücklesen nach dem Schreiben des Modus scheitert
- **THEN** bleibt der Ausgang offen und Studio prüft vor jeder Wiederholung den aktuellen Stand

#### Scenario: Unvollständige Zielnavigation

- **GIVEN** der Drawer ist aktiv und die vorbereitete Tableiste enthält ein fehlendes Ziel
- **WHEN** die Redaktion die Tableiste aktivieren will
- **THEN** bleibt der Drawer aktiv und das fehlende Ziel wird genannt

#### Scenario: Gültiger Wechsel

- **WHEN** die Redaktion vom Drawer zur Tableiste wechseln möchte
- **THEN** zeigt Studio vor der Bestätigung die Auswirkungen auf Service und „Über die App“
- **AND** erst nach bestätigter Speicherung und Rücklesen der Zielkonfiguration wird der Modus geändert und separat überprüft

### Requirement: Strukturänderungen an Tabs und Seiten

In 1a bis 1c MUST der Host Änderungen an Anzahl, Reihenfolge und Einstiegen der Tabs ablehnen. Bei Neuanlage oder geänderter Anzahl MUST die Tableiste vier oder fünf Einträge enthalten und entsprechend viele wirksame Tabs erzeugen. Unveränderte abweichende Bestandsgrößen MUST bearbeitbar bleiben. Die Startseite ist bei neuen Mandanten der erste Tab. Vor Strukturänderungen MUST der Host in Formular und JSON Verwendungsorte, Varianten, Indexverweise, Deep-Links, App-Start und Positionsansagen berücksichtigen. Bei ungeklärten Folgen MUST die betreffende Aktion gesperrt bleiben. Konflikte mit einer zwischenzeitlich geänderten Liste MUST vor dem Überschreiben gemeldet werden. Standardnamen und Zusatzfelder MUST ohne ausdrückliche Änderung erhalten bleiben. Eigene Tabs MUST eine Beschriftung und optionalen Screenreader-Text unterstützen.

#### Scenario: Erster Tab ohne gesicherten Einstieg

- **GIVEN** die App erwartet für Deep-Links `Home` auf `Stack0` und der neue Einstieg ist nicht nachgewiesen
- **WHEN** die Redaktion den ersten Tab verschiebt, entfernt oder ersetzt
- **THEN** lehnt der Host die Strukturänderung auch über JSON ab und lässt unabhängige Beschriftungen bearbeitbar

#### Scenario: Vier gespeicherte, drei wirksame Tabs

- **GIVEN** ein unbekannter Standardname entfällt beim Aufbau der Tableiste
- **WHEN** eine Änderung der Anzahl zu vier gespeicherten und nur drei wirksamen Tabs führen würde
- **THEN** sperrt der Host die Änderung und Studio zeigt den ungeklärten Eintrag

#### Scenario: Bestehende Dreierleiste

- **WHEN** die Redaktion nur einen Titel einer Dreierleiste ändert
- **THEN** bleiben Anzahl und Reihenfolge erhalten und ab 1d ist die Erweiterung auf vier Tabs nach bestandener Strukturprüfung zulässig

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

Fehlt `tabNavigation` und nutzt die App die Tableiste, MUST der Bereich „Tabbar“ den Hinweis zur fehlenden Datei aus `add-app-configuration-module-contract` zeigen und darunter die fünf Standard-Tabs, die die App dann zeigt. Das Studio MUST NOT die Datei beim Lesen oder Bearbeiten anderer Felder anlegen. Eine ausdrückliche Neuanlage ab 1d MUST die Prüfungen für neue Tabstrukturen und Varianten durchlaufen.

#### Scenario: Keine Datei tabNavigation

- **GIVEN** für die App gibt es keine Datei `tabNavigation`
- **WHEN** der Redakteur den Bereich „Tabbar“ öffnet
- **THEN** sieht er den Hinweis zur fehlenden Datei und die Tabs Start, Service, POI, Events und Menü
- **AND** legt das Studio keine Datei an

### Requirement: Drawer und Navigationsseiten getrennt bearbeiten

Der Drawer MUST die Schlüsselfolge von `navigation` und direkt eingebettete Parameter erhalten. Redaktionelle Einträge MUST ohne feste Obergrenze bearbeitbar sein. App-Vorgaben MUST gekennzeichnet und von der Speicherung ausgenommen bleiben. Der Baum MUST aus den wirksamen Quellen abgeleitet werden und mehrere Wurzeln, gemeinsame Ziele, Zyklen und „Seiten ohne bekannten Verweis“ berücksichtigen. `about` und `homeAbout` MUST als getrennte Quellen mit sichtbarem Rückfall angeboten werden. In `about` MUST geänderte Titel eindeutig sein. Unveränderte Duplikate MUST erhalten bleiben. Die Oberfläche MUST automatisch hinzugefügte Einstellungen und fehlende Quellen kennzeichnen.

#### Scenario: Unvollständige Verwendungsprüfung

- **GIVEN** für eine Seite ist kein Eingang bekannt, aber ein Verweis lässt sich nicht auflösen
- **WHEN** die Redaktion die Baumansicht öffnet
- **THEN** weist Studio die ungeklärte Verwendung aus und gibt die Zielseite nicht zum Löschen frei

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

### Requirement: Geprüfte Anlage und Löschung von Seitenvarianten

Anlage und Löschung MUST bis 1d gesperrt bleiben und danach das bestehende Variantenrecht erfordern. Für eine neue Seite MUST der Host den exakten Namen, die Version und die neue ID unabhängig bestätigen. Vor dem Löschen MUST er die gewählte Variante, Verwendungen und mögliche Rückfälle erneut prüfen. Bekannte Verweise MUST zuvor separat entfernt oder umgehängt werden. Eine ungeklärte Prüfung oder ein ungesicherter Zwischenzugriff MUST die Löschung auch über den allgemeinen Studio-Variantenweg verhindern.

#### Scenario: Name nach Anlage unbestätigt

- **WHEN** der zurückgelesene Name vom gewünschten Namen abweicht
- **THEN** meldet Studio die Anlage als unbestätigt und verknüpft keine Seite automatisch

#### Scenario: Weitere Verwendung in einer anderen Version

- **GIVEN** ein Link wurde entfernt und eine ältere App-Variante verweist noch auf dasselbe Ziel
- **WHEN** die Redaktion die Zielvariante löschen will
- **THEN** verhindert der Host die Löschung und lässt den anderen Verweis unverändert

#### Scenario: Konkurrierende Änderung während der Löschung

- **WHEN** nach der Verwendungsprüfung ein weiterer Link entsteht oder sich die Zielrevision ändert
- **THEN** wird die ungeprüfte Variante nicht gelöscht und die Prüfung muss wiederholt werden

### Requirement: Zentrale Pflege vor dezentraler Veröffentlichung

Jeder Abschnitt der zentralen Pflege MUST die direkte Auswirkung auf öffentliche Varianten erklären und jede geänderte Quelle über den gemeinsamen Host separat bestätigen. Private Entwürfe, Einzelveröffentlichung und Delegation MUST bis zum Nachweis stabiler Identitäten, privater Speicherung und serverseitiger Organisationsrechte gesperrt bleiben.

#### Scenario: Nur Informationsliste geändert

- **WHEN** die Redaktion ausschließlich `about` bearbeitet
- **THEN** wird nur diese Quelle geschrieben und unabhängig zurückgelesen

### Requirement: Delegierte Einträge in Abschnitt 2

Studio MUST pro delegierter Seite die Zuständigkeit aus der bestätigten Zuordnung und den aktuellen Organisationsrechten prüfen. Bei unklarer Identität, ungeklärtem Wechsel oder fehlender Berechtigung MUST der Host die betroffene Änderung verweigern. Entwürfe MUST außerhalb öffentlicher App-Dokumente bleiben. Die Veröffentlichung MUST auf den ausgewählten Eintrag der bestätigten Variante begrenzt und unabhängig überprüft werden. Die [Produktentscheidungen aus 2.1](../../tasks.md#2-dezentrale-pflege) sind vor der Aktivierung festzuhalten.

#### Scenario: Gemeinsame Seite mit zwei Entwürfen

- **GIVEN** zwei Gemeinden verlinken dieselbe Seite und die zuständige Gemeinde bearbeitet zwei Einträge
- **WHEN** sie nur den ersten veröffentlicht
- **THEN** erscheint an beiden Einstiegen nur dessen Änderung und die bisherige öffentliche Fassung des zweiten bleibt erhalten
- **AND** die andere Gemeinde sieht in JSON und Vergleich keinen Entwurf und darf die Seite nicht bearbeiten

#### Scenario: Zuständigkeit oder Herkunft hat sich geändert

- **WHEN** nach Öffnen des Editors die Zuständigkeit entzogen oder die Zuordnung eines Eintrags durch eine externe Umsortierung unklar wird
- **THEN** verhindert der Host die Veröffentlichung auch bei direktem Aufruf und bewahrt die private Änderung für Berechtigte

#### Scenario: Unterbrechung nach dem Schreiben

- **GIVEN** der Mainserver hat die Veröffentlichung übernommen und die Bestätigung in Studio steht aus
- **WHEN** der Vorgang nach einem Neustart erneut geöffnet wird
- **THEN** gleicht Studio zuerst den tatsächlichen Stand ab und fügt den Eintrag nicht erneut ein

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
