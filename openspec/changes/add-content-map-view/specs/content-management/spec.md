## ADDED Requirements

### Requirement: Gemeinsame Trefferbasis für Tabelle und Karte

Die Inhaltsübersicht MUST einen Wechsel zwischen Tabelle und Karte mit denselben Filtern und Leserechten ermöglichen. Die Karte MUST alle verfügbaren verortbaren Treffer unabhängig von der Tabellenseite berücksichtigen.

#### Scenario: Wechsel von einer späteren Seite

- **WENN** eine Person auf Seite drei zur Karte wechselt
- **DANN** gelten Inhaltstyp, Kategorie, Status und alle aktiven typspezifischen Filter einschließlich Sprache oder POI-Bezug unverändert
- **UND** auch passende Inhalte anderer Seiten sind auf der Karte erreichbar
- **UND** der Rückwechsel ohne Filteränderung erhält Seite, Seitengröße und Sortierung

#### Scenario: Filter oder Zugriff ändern sich

- **WENN** die Person in der Karte einen Filter ändert
- **DANN** übernimmt die Tabelle den Filter und beginnt wie beim Filtern in der Tabelle auf Seite eins
- **UND** verspätete Ergebnisse früherer Abfragen überschreiben keine aktuellen Treffer

#### Scenario: Leserecht entfällt

- **WENN** der Zugriffskontext wechselt oder der Server den Zugriff verweigert
- **DANN** verschwinden bisherige Punkte, Details, Legendenwerte und Zähler des alten Kontexts
- **UND** auch Cluster enthalten ausschließlich aktuell lesbare Treffer

#### Scenario: Fehlende oder mehrfache Koordinaten

- **WENN** von 60 gefilterten Inhalten 45 gültige Koordinaten haben und einer davon mehrere Standorte besitzt
- **DANN** repräsentiert die Karte 45 Inhalte mit jeweils einem Punkt und weist 15 ohne Position aus
- **UND** alle 60 bleiben über die Tabelle erreichbar

#### Scenario: Unvollständige Daten oder fehlende Karte

- **WENN** die Synchronisation noch läuft oder ein Projektionslimit erreicht ist
- **DANN** kennzeichnet die Karte die Zahlen als vorläufig oder begrenzt
- **UND** bei fehlenden Positionen oder einem Kartenfehler erscheint ein unterscheidbarer Hinweis mit Zugang zur gefilterten Tabelle

### Requirement: Unterscheidbare Typen und bedienbare Punktgruppen

Die Karte MUST einmal zufällig zugewiesene, dauerhaft je technischem Inhaltstyp festgelegte, unterscheidbare Farben und eine farbunabhängige Kennzeichnung verwenden. Dichte Gruppen MUST auch bei identischen Koordinaten auflösbar sein.

#### Scenario: Typen ausblenden und wieder einblenden

- **WENN** ein Typ nach Filterwechsel, Neuanmeldung, Gerätewechsel oder Hinzufügen eines anderen Typs erneut erscheint
- **DANN** tragen alle seine Punkte wieder dieselbe Farbe und dasselbe Kürzel wie in der Legende
- **UND** die Legende nennt den Typ und die Zahl seiner verorteten Inhalte

#### Scenario: Viele nahe Punkte

- **WENN** Punkte im aktuellen Maßstab dicht beieinander liegen
- **DANN** zeigt die Karte Gruppen mit der Trefferzahl und unterscheidet gemischte von einheitlichen Gruppen
- **UND** die Auswahl vergrößert den Ausschnitt bis zur Aufteilung oder öffnet die enthaltenen Treffer, wenn keine Aufteilung möglich ist

#### Scenario: Mehrere Inhalte am selben Ort

- **WENN** mehrere Inhalte dieselbe Position besitzen
- **DANN** sind alle einzeln mit Titel und Typ in einer tastaturbedienbaren Liste erreichbar
- **UND** die Person kann wie bei einem Einzelpunkt den jeweiligen Inhalt gemäß den bestehenden Rechten öffnen und zur gefilterten Karte zurückkehren

### Requirement: Begrenzter Ladeaufwand der Karte

Die Karte MUST die erste Übersicht mit einer begrenzten Anzahl serverseitig zusammengefasster Kartenobjekte liefern und die Gesamtzahl aller verorteten Treffer erhalten.

#### Scenario: Erste Anzeige bei vielen Treffern

- **WENN** eine Person die Tabelle öffnet
- **DANN** lädt die Inhaltsübersicht keine Kartenressourcen oder Punktdaten
- **WENN** sie bei 5.000 verorteten Treffern zur Karte wechselt
- **DANN** startet die Übersichtsabfrage parallel zum Laden der Karte und liefert höchstens 400 Einzelpunkte und Gruppen zusammen
- **UND** Einzelpunkte und Gruppen zählen zusammen genau 5.000 Inhalte ohne Übertragung von Mitgliederlisten, Titeln oder vollständigen Inhaltsdaten

#### Scenario: Ausschnitt ändern

- **WENN** sich der Kartenausschnitt innerhalb des bereits geladenen Bereichs bei gleicher Auflösung und unverändertem Daten- und Zugriffskontext bewegt
- **DANN** erfolgt keine erneute Inhaltsabfrage
- **UND** bei höherem Detailbedarf wird nur der benötigte Bereich nachgeladen
- **UND** globale Filterzahlen bleiben vom Ausschnitt unabhängig und veraltete Antworten ersetzen keine neueren Ergebnisse

#### Scenario: Fortlaufender Standortabgleich

- **WENN** eine regulär paginierte Standortquelle mehr als 5.000 Treffer liefert
- **DANN** läuft der Abgleich bei Seitenfortschritt bis zum bestätigten Ende weiter
- **UND** die Karte zeigt bis zum Abschluss den unbestimmten Ladefortschritt und die bekannten Treffer mit und ohne Position auch über identische Zwischenstände hinweg
- **UND** bei überlappenden Symbolen enthält die Detailauswahl nur die beteiligten Zellen
