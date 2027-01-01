## ADDED Requirements

### Requirement: Kommunale Messstellenidentität

Das Studio SHALL eine Messstelle als eigenständigen Inhalt mit stabiler ID, Instanz, Organisation und Messnetz führen und externe Geräte zeitbezogen zuordnen.

#### Scenario: Gerät ohne erneute Registrierung übernehmen

- **GIVEN** ein bereits erkanntes Gerät der zulässigen Verbindung mit drei Tiefen
- **WHEN** eine berechtigte Person die Zuordnung bestätigt
- **THEN** entsteht eine eindeutige Messstelle ohne neue Hardware-Registrierung
- **AND** eine konkurrierende Übernahme derselben Kanäle wird abgelehnt

#### Scenario: Wechsel und unterschiedliche Fachprofile

- **WHEN** das Messgerät nach Klärung offener Vorgänge ersetzt wird
- **THEN** bleiben Messstellen-ID und Zuordnungshistorie erhalten
- **AND** der alte Kanal ist nach dem Stichtag nicht mehr aktiv

#### Scenario: Lufttemperatur ohne Messtiefe

- **WHEN** ein Temperaturkanal dem Messnetz zugeordnet wird
- **THEN** benötigt das Kernmodell weder Bodenart noch Tiefe

### Requirement: Zentrale ThingsBoard-Verbindung

Der Host SHALL die Verbindung als verschlüsselte Schnittstelle verwalten und jeden Zugriff auf die berechtigte Instanz und Organisation begrenzen.

#### Scenario: Package konfigurieren

- **WHEN** die Administration eine Verbindung prüft und unter Packages dem Messnetz zuweist
- **THEN** speichert das Package nur die autorisierte Referenz und fachliche Einstellungen
- **AND** Lesbarkeit allein belegt keine Schreibberechtigung

#### Scenario: Fehlende Berechtigung

- **WHEN** ein direkter Aufruf oder Hintergrundauftrag keine aktuelle Berechtigung für Ziel und Aktion besitzt
- **THEN** unterbleiben der externe Zugriff und die Ausgabe geschützter Daten

### Requirement: Unabhängige Listen und standardisierte Details

Das Studio SHALL Messstellen unter Inhalte mit der bestehenden React-Arbeitsfläche anzeigen und die lokale Liste unabhängig von laufenden externen Abrufen bedienen.

#### Scenario: Langsame oder ausgefallene Quelle

- **WHEN** die Quelle verzögert, unvollständig oder fehlerhaft antwortet
- **THEN** bleiben berechtigte Zeilen mit Aktualitätsangabe filterbar und neue Fehler unter Handlungsbedarf erkennbar
- **AND** keine fehlende Teilantwort wird als Löschung ausgelegt

#### Scenario: Änderung verwerfen

- **WHEN** die Person beim Bearbeiten eines Standorts Abbrechen wählt
- **THEN** kann sie weiterarbeiten oder nach Bestätigung den gespeicherten Stand im aktiven Reiter sehen
- **AND** die Rückkehr über Breadcrumbs erhält den Listenkontext

### Requirement: Geprüfte fachliche Änderungen

Das Plugin SHALL die Auswirkung einer Korrektur vorab anzeigen und nur autorisierte Änderungen an bestätigte Quellfelder schreiben.

#### Scenario: Stadtpark

- **GIVEN** 14 Vol.-% bei 30 cm, Humusklasse h2 und der Referenzstand der Wasserkarte 3466971
- **WHEN** die Bodenart von Ss auf Sl3 wechselt
- **THEN** zeigt die Vorschau den Wechsel von 84,62 auf 23,53 Prozent nutzbare Feldkapazität
- **AND** nach erfolgreichem Zurücklesen bleibt der aktive Reiter geöffnet, andere Tiefen und Rohdaten bleiben unverändert und 80 cm wird nicht vorausgesetzt

#### Scenario: Konkurrenz oder unklare Übernahme

- **WHEN** sich der Ausgangswert geändert hat oder die Antwort nach dem Schreiben fehlt
- **THEN** meldet Studio Konflikt oder ungeklärten Stand und liest vor einer Wiederholung erneut
- **AND** ohne nachweisbaren Schutz gegen konkurrierende Schreiber bleibt der Schreibweg gesperrt

### Requirement: Bestätigte Sichtbarkeit der Wasserkarte

Das Studio SHALL technische Übernahme und tatsächliche Sichtbarkeit in der eigenständigen Anwendung trennen.

#### Scenario: Testfeld freigeben und wieder ausblenden

- **GIVEN** drei sichtbare Stationen und ein eingerichtetes Testfeld
- **WHEN** eine berechtigte Person die Freigabe erteilt und später entzieht
- **THEN** werden die booleschen Werte typgenau zurückgelesen und die Übergänge von drei auf vier und zurück auf drei durch den jeweiligen vollständigen Kartenstand bestätigt
- **AND** die übrigen Stationen bleiben unverändert

#### Scenario: Kartenstand bleibt zurück

- **WHEN** die Kartenaktualisierung ausbleibt oder die Sichtbarkeit nicht zweifelsfrei feststeht
- **THEN** bleibt der letzte bestätigte Stand mit Hinweis auf die ausstehende Änderung sichtbar
- **AND** der Einstieg unter Anwendungen bietet bei blockierter Einbettung einen zugelassenen Direktlink

### Requirement: Fachliche Bearbeitung und Historie

Das Studio SHALL erkannte Geräte aus Inhalte → Messstellen zur Übernahme anbieten und bestätigte Änderungen in der Host-Historie dokumentieren.

#### Scenario: Bisher unveröffentlichtes Gerät einrichten

- **WHEN** eine berechtigte Person ein bislang verborgenes Gerät auswählt und die Messstelle anlegt
- **THEN** bleibt die Messstelle unveröffentlicht und öffnet sich mit Allgemein, Sensorik, Standorteigenschaften, Messwerte, Veröffentlichung und Historie
- **AND** die Übernahme erscheint auch nach Wiederanlauf genau einmal in der autorisierten Historie

#### Scenario: Lesekonto oder ungeprüfter Schreibzugriff

- **WHEN** eine Person lesen darf, aber Benutzerrecht oder technischer Schreibnachweis fehlt
- **THEN** bleiben letzter Stand und Sperrgrund lesbar und weder UI noch Direktaufruf erlauben die betroffene Änderung

### Requirement: Geräteweite Schutzgrenzen

Das Plugin SHALL die gesamte externe Geräteidentität über Verbindungsaliase hinweg schützen und die öffentliche Wirkung aller Änderungen berücksichtigen.

#### Scenario: Geteiltes Gerät

- **WHEN** zwei Stationen getrennte Kanäle desselben Endgeräts nutzen
- **THEN** bleiben Standortattribute und Kartenfreigabe für beide schreibgeschützt

#### Scenario: Öffentlicher Standort

- **WHEN** ein sichtbarer Standort korrigiert wird
- **THEN** sind Bearbeitungs- und Veröffentlichungsrecht sowie ein auf öffentliche Felder begrenzter Export erforderlich
- **AND** interne Zusatzattribute und fremde Messkanäle gelangen auch bei späterer Aktualisierung nicht in öffentliche Dateien

#### Scenario: Verspätete Antwort

- **WHEN** nach einem Timeout und Neustart zunächst der Ausgangswert und später der externe Erfolg sichtbar wird
- **THEN** bleiben Folgeänderungen, Wechsel und Umbindung bis zum belegten Abschluss oder kontrollierter Klärung gesperrt
- **AND** der Auftrag wird nicht erneut versandt

#### Scenario: Kartenstatus prüfen

- **WHEN** die Anwendung Wasserkarte geöffnet wird
- **THEN** zeigt sie Messnetz, zuletzt bestätigte sichtbare Anzahl und Bestätigungszeit oder kennzeichnet den Stand als unbekannt
- **AND** ein ausstehender Entzug bleibt als solcher erkennbar und wird barrierefrei angekündigt
