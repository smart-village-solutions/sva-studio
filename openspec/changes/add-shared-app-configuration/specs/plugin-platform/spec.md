## ADDED Requirements

### Requirement: App-Einstellungen sind im App-Zweig der Studio-Seitenleiste erreichbar

Die App-Einstellungen aus #2180 MUST unter **Anwendungen → App** in der Studio-Seitenleiste erreichbar sein. Die drei Bereiche sind **Allgemein**, **Seiten & Navigation** und **Module**. Startseite, Hauptnavigation und Navigationsseiten MUST als berechtigte Reiter in „Seiten & Navigation“ erscheinen. Design, Suche und Filter, Profile, Sprache, Texte und Analytics gehören unter „Allgemein“. Für Fachmodule MUST der Unterpunkt des jeweiligen Issues unter „Module“ gelten. Das Plugin `application-workspace` betreibt die Kachelseite für Anwendungslinks. Die Zuständigkeiten der Plugins bleiben getrennt.

#### Scenario: App-Einstellungen aus dem jeweiligen Menüpunkt öffnen

- **GIVEN** die benötigten Module sind aktiv und ein Mandantennutzer besitzt die erforderlichen Konfigurationsrechte
- **WHEN** der Nutzer in der Studio-Seitenleiste **Anwendungen → App** aufklappt
- **THEN** erreicht er querschnittliche Einstellungen am vorgesehenen Unterpunkt, beispielsweise **Allgemein**
- **AND** erreicht er modulspezifische Einstellungen unter **Module → [Modulname]**, beispielsweise **Module → Abfall**

### Requirement: App-Konfigurationsplugins verwenden den gemeinsamen Host-Vertrag

App-Konfigurationsplugins MUST den gemeinsamen hostgeführten Abgleich in `@sva/sva-mainserver` über öffentliche SDK-/Host-Verträge nutzen. Plugins MUST ihre fachlichen Felder und Validierungen verantworten; sie MUST NOT eigene GraphQL-, Credential-, Retry-, Merge- oder Readback-Verfahren für diese Konfiguration implementieren. Der Host MUST Plugin-Identität, Aktivierung, namespaced Actions und Feldzuständigkeit serverseitig validieren. Ein gemeinsamer Container MUST NOT pauschal sämtliche Nachfahren einem Plugin zuordnen.

#### Scenario: Allgemein und Design teilen ein Dokument

- **GIVEN** beide Plugins deklarieren getrennte Feldzuständigkeiten innerhalb `globalSettings`
- **WHEN** der Host ihre Beiträge verarbeitet
- **THEN** verwenden beide denselben Abgleich und dieselben Ergebniszustände
- **AND** erhält ein Plugin keine Änderungsrechte an den fremden Geschwisterpfaden

#### Scenario: Browser erklärt sich für einen fremden Pfad zuständig

- **WHEN** ein Request einen nicht serverseitig bestätigten Pfad oder ein fremdes Ziel deklariert
- **THEN** lehnt der Host den Vorgang vor dem Write ab
- **AND** ersetzt die Browserangabe keine Registry- oder Berechtigungsprüfung

#### Scenario: Plugin ist deaktiviert oder umgeht seine Fassade

- **WHEN** ein deaktiviertes Plugin direkt die Konfigurations-API aufruft oder Plugincode einen privaten Mainserver-Executor konsumieren will
- **THEN** verhindern die bestehenden Host- beziehungsweise Package-Boundaries den Zugriff
- **AND** erhält das Plugin weder Roh-Credentials noch einen alternativen Writer

### Requirement: Gemeinsame Einstiege bewahren die Plugin-Grenzen

Der Host MUST die sichtbaren Reiter aus den aktiven und lesbaren Beiträgen bilden. Jeder Beitrag MUST seine eigene Aktivierung, Lese- und Schreibaktion sowie die alleinige Zuständigkeit für seine Felder behalten. Eine gemeinsame Oberfläche MUST NOT Rechte vererben oder dieselben Werte über zwei Plugins schreiben.

#### Scenario: Nur Startseite ist freigegeben

- **GIVEN** das Startseiten-Plugin ist lesbar und das Navigationsplugin deaktiviert
- **WHEN** die Redaktion „Seiten & Navigation“ öffnet
- **THEN** ist nur die Startseite zugänglich und der direkte Aufruf einer Navigationsaktion wird abgewiesen

### Requirement: Formular und JSON verwenden denselben autorisierten Abgleich

Der Host MUST in beiden Modi dieselben Rechte, Versionsgrenzen und fachlichen Prüfungen anwenden. Für nicht einzeln registrierte Eigenschaften MUST der Host einen bestätigten Dokument- oder Teilbaumumfang einschließlich Plugin, Aktion, Mandant und Variante verwenden. Jeder geänderte, neue oder entfernte Pfad MUST geprüft werden, auch beim Ersetzen von Elternobjekten und Listen. Ohne bestätigte Zuständigkeit MUST ein Schreibversuch abgewiesen werden. Für jede geänderte Quelle MUST der Host die Revision prüfen, den Stand unabhängig zurücklesen und das Ergebnis separat melden. Der bisherige Pflegeweg MUST bis zur nachgewiesenen Abdeckung erhalten bleiben.

Das vorhandene Feldregister MUST die Zuständigkeit festlegen. Vollständiges JSON ist nur für eine vollständig zugeordnete Quelle zulässig. Bei gemischten Dateien MUST der Host ausschließlich freigegebene Ausschnitte liefern und fremde Werte beim Schreiben erhalten. Speziellere Feldregeln und die Geheimnisbehandlung MUST auch für Rohtext, Vergleiche, Reparatur und Konfliktantworten gelten. Bei unklarer Trennung MUST die Reparatur gesperrt bleiben.

#### Scenario: Geschützter Wert in einer beschädigten Quelle

- **GIVEN** ein Fehler in `globalSettings` verhindert die sichere Trennung von Startseitenfeldern und einem hinterlegten Messdienstschlüssel
- **WHEN** eine berechtigte Person die Rohtextreparatur öffnet
- **THEN** erhält sie nur einen Befund ohne Rohtext oder Schlüssel und kann die Datei nicht überschreiben

#### Scenario: Ersetzen eines gemischten Objekts

- **GIVEN** nur ein Teilbaum von `globalSettings` ist freigegeben
- **WHEN** die JSON-Änderung beim Ersetzen eines Elternobjekts einen fremden Wert entfernt
- **THEN** erfolgt kein Schreibvorgang und die Antwort enthält keine geschützten Inhalte

#### Scenario: Zulässige Sonderkonfiguration

- **GIVEN** eine frei benannte Seite ist dem Plugin vollständig zugeordnet und die Redaktion darf sie bearbeiten
- **WHEN** sie eine unterstützte Sonderabfrage ohne Formularfeld im JSON ändert
- **THEN** prüft der Host Revision und Berechtigung und bestätigt nach erneutem Lesen die Änderung samt unveränderten Geschwisterfeldern

#### Scenario: Zweites Dokument nicht bestätigt

- **GIVEN** zwei unabhängige Änderungen wurden angefordert
- **WHEN** nur für die erste Quelle ein erfolgreicher Abgleich und ein passendes Rücklesen vorliegen
- **THEN** meldet der Host die Ergebnisse getrennt und keinen Gesamterfolg
- **AND** offene Änderungen bleiben im Editor und bestätigte Änderungen werden nicht erneut gesendet

### Requirement: Berechtigtes Lesen des vorhandenen JSON-Bestands

Der Host MUST die benötigten JSON-Varianten des aktuellen Mandanten über die bestehende autorisierte Mainserver-Verbindung lesen. Die Ableitung für „Seiten & Navigation“ MUST ohne Schreibzugriff funktionieren. Der Host MUST vor Ausgabe der Übersicht auch Verwendungsorte, Zähler und Fehler nach den Rechten des Beitrags begrenzen. Ein fehlgeschlagener oder unvollständiger Abruf MUST als solcher erkennbar sein und MUST NOT als Nachweis fehlender Verwendungen dienen.

#### Scenario: Eingeschränkter Zugriff auf eine gemeinsame Seite

- **GIVEN** eine lesbare Seite hat einen weiteren Verweis aus einem geschützten Bereich
- **WHEN** der Nutzer die Verwendungen öffnet
- **THEN** erhält er nur erlaubte Fundstellen und keine Kennung, Inhalte oder Gesamtzahl mit geschützten Treffern
- **AND** kann er über diese Ansicht keinen fremden Rohinhalt abrufen

#### Scenario: Abgebrochene Bestandsabfrage

- **WHEN** der Mainserver eine unvollständige Antwort liefert
- **THEN** meldet Studio die ausstehende Prüfung und bietet erneutes Laden an
- **AND** gibt der Host keine von der Vollständigkeit abhängige Strukturänderung frei

### Requirement: Gemeinsame Vorschau mit unabhängigen Quellen

Für „Seiten & Navigation“ MUST der Host jede unabhängige Quelle für dieselbe gewählte App-Version nach der vorhandenen Mainserver-Regel auflösen. Unterschiedliche Gültigkeitsbereiche sind zulässig. Der Host MUST vor jeder Einzelspeicherung die Berechtigung, Quelle, wirksame ID, den betroffenen Bereich und die Revision erneut prüfen. Eine geänderte Zuordnung oder ein geänderter Wirkungsbereich MUST die Speicherung bis zur erneuten Prüfung stoppen. Der Vertrag für gekoppelte Moduldokumente bleibt unverändert.

#### Scenario: Überlappende Bereiche

- **GIVEN** App 5.0.0 verwendet `globalSettings` ab 5.0.0 und „Rathaus“ ab 4.5.0
- **WHEN** die Redaktion „Rathaus“ ändert
- **THEN** zeigt Studio vor dem Speichern die Wirkung ab 4.5.0 und bestätigt nach dem Schreiben nur die Änderung an „Rathaus“

#### Scenario: Neue Variante seit dem Öffnen

- **GIVEN** nach dem Öffnen von „Rathaus“ ab 4.5.0 ist eine neue Variante ab 5.0.0 hinzugekommen
- **WHEN** die Redaktion für App 5.0.0 speichern will
- **THEN** bleibt die Eingabe erhalten und der Host schreibt weder die bisherige noch die neue Variante
