## ADDED Requirements

### Requirement: Feldregister je Modul

Jedes bearbeitbare Feld einer Modulseite MUST genau einen Registereintrag mit Dokumenttyp, Pfad, Feldart, zuständigem Plugin, Lese- und Schreib-Action und Mindest-App-Version haben. Ein Feld MUST NOT mehreren Plugins gehören, ein Container MUST NOT pauschal einem Plugin zugeordnet werden.

#### Scenario: Feld ohne Registereintrag

- **WHEN** ein Request ein Feld nennt, das nicht im Register steht
- **THEN** lehnt der Server den Request ab und schreibt nichts

### Requirement: Abgeleitete Lesefelder

Eine Modul-Spec MAY ein Feld festlegen, das der Server aus dem Rohtext ableitet und nur anzeigt. Ein solches Feld MUST NOT im Feldregister stehen, MUST als einfacher Wert ohne Feldzustand projiziert werden und MUST nur mit dem Leserecht eines Felds desselben Plugins in der Antwort stehen. Nennt ein Request es in Ausgangsstand, Änderungen oder Entscheidungen, MUST der Server es wie ein unbekanntes Feld ablehnen.

#### Scenario: Abgeleitetes Feld ändern

- **GIVEN** eine Modul-Spec legt ein abgeleitetes Lesefeld fest
- **WHEN** ein Request es in `changes` nennt
- **THEN** lehnt der Server den Request ab und schreibt nichts

### Requirement: Unterschlüssel von Listeneinträgen mit eigener Mindest-App-Version

Ein Registereintrag MAY einen Unterschlüssel der Einträge eines Listenfelds mit eigener Mindest-App-Version beschreiben. Er MUST demselben Plugin wie die Liste gehören und MUST NOT ein eigenes Feld in `changes` sein. Ändert das Listenfeld diesen Unterschlüssel in einer Variante unterhalb seiner Mindest-App-Version, MUST der Server mit `rejected`, Grund `belowMinAppVersion`, ohne Write ablehnen.

#### Scenario: Unterschlüssel in älterer Variante

- **GIVEN** ein Unterschlüssel einer Liste wirkt ab App 3.0.0 und die Variante gilt „bis vor 3.0.0“
- **WHEN** ein Request ihn in einem Eintrag der Liste ändert
- **THEN** antwortet der Server mit `rejected`, Grund `belowMinAppVersion`, und schreibt nichts

### Requirement: Rechte je Feld

Der Server MUST je Request die erlaubten Felder bestimmen: Plugin für den Mandanten aktiv und Lese-Action, für Änderungen und Konfliktentscheidungen zusätzlich die Schreib-Action. Projektion, Konfliktantwort und Ergebnis MUST nur erlaubte Felder enthalten. Ein nicht erlaubtes Feld in Ausgangsstand, Änderungen oder Entscheidungen MUST den ganzen Request ohne Write mit `rejected` ablehnen.

#### Scenario: Nur Wetterrechte

- **GIVEN** eine Rolle hat nur `weather.appConfiguration.read`
- **WHEN** sie `globalSettings` liest
- **THEN** enthält die Antwort nur die Wetter-Felder

#### Scenario: Gemischter Request

- **GIVEN** eine Rolle hat nur Wetter-Lese- und Schreibrecht
- **WHEN** ein Request ein Wetter-Feld und `tileTitleLines` ändert
- **THEN** antwortet der Server mit `rejected` und schreibt nichts

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Plugin eines Felds ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer mit dessen Rechten die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen

### Requirement: Zugriff nur auf Dateien des eigenen Dokumenttyps

Variantenliste und Lesen nach ID MUST für Nutzer ohne `application-workspace.settings.read` nur Dateien mit exakt dem Namen eines Dokumenttyps liefern, von dem der Nutzer mindestens ein Feld lesen darf. Der Server MUST beim Lesen und Speichern nach ID den Namen des gelesenen Datensatzes prüfen und eine fremde Datei mit `rejected` ablehnen. Mit `application-workspace.settings.read` MUST die Seite „App-Konfiguration“ weiter alle JSON-Dateien des Mandanten auflisten und öffnen können; Kopieren und Löschen bleiben bei `integration.manage`.

#### Scenario: ID einer fremden Datei

- **GIVEN** eine Rolle hat nur Gutschein-Rechte
- **WHEN** ein Request die ID einer `globalSettings`-Variante nennt
- **THEN** antwortet der Server mit `rejected` und liefert keine Daten

#### Scenario: App-Konfiguration zeigt alle Dateien

- **GIVEN** ein Nutzer hat `application-workspace.settings.read`
- **WHEN** er die Seite „App-Konfiguration“ öffnet
- **THEN** listet sie alle JSON-Dateien des Mandanten, auch solche ohne registrierten Dokumenttyp

### Requirement: Module mit dem Leserecht eines Moduls erreichbar

Der Eintrag „Module“ und die Übersicht MUST mit dem Leserecht irgendeines aktiven Moduls erreichbar sein und MUST nur die Kacheln erlaubter Module zeigen. Den Versionswähler der Übersicht MUST die Seite nur zeigen, wenn der Nutzer ein Feld von `globalSettings` lesen darf.

#### Scenario: Nur Gutschein-Recht

- **GIVEN** eine Rolle hat nur `vouchers.appConfiguration.read`
- **WHEN** der Nutzer „App“ öffnet
- **THEN** sieht er „Module“ und auf der Übersicht nur die Kachel „Gutscheine“ ohne Versionswähler

### Requirement: Ergebnisstatus für abgelehnte und ungültige Änderungen

Das Ergebnis MUST zusätzlich `rejected` mit Grund und `invalid` mit Feldfehlern kennen; beide MUST ohne Write enden. `invalid` MUST entstehen, wenn ein geänderter Wert das Save-Schema verletzt (Format, Grenzen, Länge) oder das Ergebnis nach den Konfliktentscheidungen eine Feld- oder Kombinationsregel verletzt.

#### Scenario: Kombination nach Konfliktentscheidung ungültig

- **GIVEN** zwei abhängige Felder sind im Konflikt und die Entscheidungen ergeben eine ungültige Kombination
- **WHEN** der Redakteur den Abgleich bestätigt
- **THEN** antwortet der Server mit `invalid` und den betroffenen Feldern und schreibt nichts

#### Scenario: Geänderter Wert außerhalb der Grenzen

- **WHEN** ein Request ein Zahlenfeld auf einen Wert über seiner Obergrenze ändert
- **THEN** antwortet der Server mit `invalid` und einem Feldfehler an diesem Feld und schreibt nichts

### Requirement: Einheitliche Feldzustände und Prüfung nur geänderter Felder

Jedes Feld MUST als `missing`, `null`, `unsupported` oder `value` projiziert werden; das Leseschema MUST nur den Typ prüfen. Grenzen und Formate MUST nur das Save-Schema für geänderte Felder prüfen; ein unveränderter Bestandswert außerhalb der Grenzen MUST das Speichern anderer Felder nicht sperren. Ein `unsupported`-Feld MUST schreibgeschützt bleiben. Eine Änderung MUST `{ set: Wert }` oder `{ remove: true }` sein, nie `null`.

#### Scenario: Bestandswert außerhalb der Grenzen

- **GIVEN** ein Zahlenfeld steht im Bestand über seiner Obergrenze
- **WHEN** der Redakteur ein anderes Feld ändert und speichert
- **THEN** wird gespeichert und das Zahlenfeld bleibt unverändert

#### Scenario: Schlüssel entfernen

- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** sendet die Seite `{ remove: true }` und der Abgleich entfernt den Schlüssel
- **AND** lehnt das Save-Schema `null` als Änderung ab

### Requirement: Feldart mit Zustand ohne Wert

Eine Feldart MAY statt `value` den Zustand `set` ohne Wert projizieren. Ein solches Feld MUST nur `missing`, `unsupported` und `set` kennen, und sein Wert MUST NOT in Antwort, Konflikt, Fehler oder Log gelangen.

#### Scenario: Geheimnis hinterlegt

- **GIVEN** ein Feld dieser Art hat im Bestand einen Wert
- **WHEN** ein Nutzer mit Leserecht die Seite öffnet
- **THEN** enthält die Antwort nur den Zustand `set` und keinen Wert

### Requirement: Felder unterhalb ihrer Mindest-App-Version

Endet der Bereich der gewählten Variante unterhalb der Mindest-App-Version eines Felds, MUST die Seite das Feld schreibgeschützt mit „Wirkt erst ab App {{Version}}.“ zeigen und der Server MUST Änderungen daran mit `rejected` ablehnen. Beginnt der Bereich darunter und endet darüber, MUST das Feld bearbeitbar bleiben und denselben Hinweis zeigen; der Hilfetext MUST NOT einen App-Standard nennen, den ältere Apps im Bereich nicht haben.

#### Scenario: Ältere Variante

- **GIVEN** ein Feld wirkt ab App 5.0.0 und die Variante gilt „ab 4.0.0 und vor 5.0.0“
- **WHEN** der Redakteur „Diese Version bearbeiten“ wählt
- **THEN** bleibt das Feld schreibgeschützt mit „Wirkt erst ab App 5.0.0.“

#### Scenario: Teilweise wirksame Variante

- **GIVEN** ein Feld wirkt ab App 5.0.0 und die Variante gilt „ab 4.0.0“ ohne Obergrenze
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist das Feld bearbeitbar und zeigt „Wirkt erst ab App 5.0.0.“

### Requirement: Listenfelder ohne falsche Zuordnung

Listen MUST tief und reihenfolgesensitiv verglichen werden; ohne Unterschied MUST nichts geschrieben werden. Hat sich eine Liste seit dem Laden geändert, MUST der Konflikt nur „Stand im Mainserver übernehmen“ erlauben, und der Server MUST `studio` ablehnen. Ausgenommen ist eine Liste mit fester Struktur, für die eine Modul-Spec den Abgleich je Eintrag festlegt, solange Struktur und eindeutige Kennungen gleich sind.

#### Scenario: Liste mit fester Struktur

- **GIVEN** eine Modul-Spec legt für eine Liste mit fester Struktur den Abgleich je Eintrag und Schlüssel fest
- **WHEN** sich im Mainserver nur ein anderer Schlüssel derselben Liste geändert hat
- **THEN** wird ohne Konflikt gespeichert und der fremde Wert bleibt erhalten

#### Scenario: Kennung nicht eindeutig

- **GIVEN** eine Modul-Spec legt für eine Liste den Abgleich je Eintrag fest und zwei Einträge haben dieselbe Kennung
- **WHEN** sich im Mainserver ein Schlüssel eines Eintrags geändert hat und ein Redakteur die Liste mit `choices: studio` speichern will
- **THEN** lehnt der Server ab und die Seite bietet nur „Stand im Mainserver übernehmen“

#### Scenario: Fremdes Einfügen vor dem Speichern

- **GIVEN** jemand fügt im Mainserver vor dem ersten Eintrag einen neuen ein
- **WHEN** ein Redakteur seine geladene Liste mit `choices: studio` speichern will
- **THEN** lehnt der Server ab und die Seite bietet nur „Stand im Mainserver übernehmen“

### Requirement: Herkunft von Listeneinträgen

Jeder Listeneintrag MUST seinen Index im geladenen Stand als `origin` tragen, ein neuer Eintrag `origin: null`. Ein `origin`, der außerhalb der Liste liegt, auf einen Eintrag mit anderer Kennung zeigt oder doppelt vorkommt, MUST der Server ohne Write mit `rejected`, Grund `invalidOrigin`, ablehnen. Eindeutig sein MUST nur ein `origin` ungleich `null`; mehrere neue Einträge MUST erlaubt sein.

#### Scenario: Mehrere neue Einträge

- **GIVEN** die Liste ist seit dem Laden unverändert
- **WHEN** ein Request zwei neue Einträge mit `origin: null` sendet
- **THEN** wird gespeichert und beide Einträge stehen in der Liste

#### Scenario: Doppelter origin

- **WHEN** zwei Einträge eines Requests denselben `origin` 0 tragen
- **THEN** antwortet der Server mit `rejected`, Grund `invalidOrigin`, und schreibt nichts

### Requirement: Feldgruppen gemeinsam entscheiden

Eine Modul-Spec MAY Felder zu einer Gruppe zusammenfassen, die im Konflikt gemeinsam entschieden wird. Die Seite MUST dann eine Entscheidung für die ganze Gruppe anbieten. Unterschiedliche `choices` innerhalb einer Gruppe MUST der Server ohne Write mit `rejected` ablehnen.

#### Scenario: Geteilte Entscheidung in einer Gruppe

- **GIVEN** zwei Felder bilden eine Gruppe und eines hat einen Konflikt
- **WHEN** ein Request für das eine `studio` und für das andere `mainserver` wählt
- **THEN** antwortet der Server mit `rejected` und schreibt nichts

### Requirement: Fehlende Datei nur mit Hinweis

Fehlt die Datei eines Dokumenttyps für die App, MUST die Seite den Hinweis „Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.“ ohne Felder zeigen. Das Studio MUST NOT die Datei anlegen.

#### Scenario: Datei fehlt

- **WHEN** ein Redakteur eine Modulseite öffnet, deren Datei es nicht gibt
- **THEN** sieht er den Hinweis, keine Felder und die Speicherleiste „Keine Änderungen“
