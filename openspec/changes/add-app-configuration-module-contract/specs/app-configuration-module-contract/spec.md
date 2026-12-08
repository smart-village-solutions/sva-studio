## ADDED Requirements

### Requirement: Feldregister je Modul

Jedes bearbeitbare Feld einer Modulseite MUST genau einen Registereintrag mit Dokumenttyp, Pfad, Feldart, zuständigem Plugin, Lese- und Schreib-Action und Mindest-App-Version haben. Ein Feld MUST NOT mehreren Plugins gehören, ein Container MUST NOT pauschal einem Plugin zugeordnet werden.

#### Scenario: Feld ohne Registereintrag

- **WHEN** ein Request ein Feld nennt, das nicht im Register steht
- **THEN** lehnt der Server den Request ab und schreibt nichts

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

Variantenliste und Lesen nach ID MUST nur Dateien mit exakt dem Namen eines Dokumenttyps liefern, von dem der Nutzer mindestens ein Feld lesen darf. Der Server MUST beim Lesen und Speichern nach ID den Namen des gelesenen Datensatzes prüfen und eine fremde Datei mit `rejected` ablehnen.

#### Scenario: ID einer fremden Datei

- **GIVEN** eine Rolle hat nur Gutschein-Rechte
- **WHEN** ein Request die ID einer `globalSettings`-Variante nennt
- **THEN** antwortet der Server mit `rejected` und liefert keine Daten

### Requirement: Module mit dem Leserecht eines Moduls erreichbar

Der Eintrag „Module“ und die Übersicht MUST mit dem Leserecht irgendeines aktiven Moduls erreichbar sein und MUST nur die Kacheln erlaubter Module zeigen. Den Versionswähler der Übersicht MUST die Seite nur zeigen, wenn der Nutzer ein Feld von `globalSettings` lesen darf.

#### Scenario: Nur Gutschein-Recht

- **GIVEN** eine Rolle hat nur `vouchers.appConfiguration.read`
- **WHEN** der Nutzer „App“ öffnet
- **THEN** sieht er „Module“ und auf der Übersicht nur die Kachel „Gutscheine“ ohne Versionswähler

### Requirement: Ergebnisstatus für abgelehnte und ungültige Änderungen

Das Ergebnis MUST zusätzlich `rejected` mit Grund und `invalid` mit Feldfehlern kennen; beide MUST ohne Write enden. `invalid` MUST entstehen, wenn das Ergebnis nach den Konfliktentscheidungen eine Feld- oder Kombinationsregel verletzt.

#### Scenario: Kombination nach Konfliktentscheidung ungültig

- **GIVEN** zwei abhängige Felder sind im Konflikt und die Entscheidungen ergeben eine ungültige Kombination
- **WHEN** der Redakteur den Abgleich bestätigt
- **THEN** antwortet der Server mit `invalid` und den betroffenen Feldern und schreibt nichts

### Requirement: Einheitliche Feldzustände und Prüfung nur geänderter Felder

Jedes Feld MUST als `missing`, `null`, `unsupported` oder `value` projiziert werden; das Leseschema MUST nur den Typ prüfen. Grenzen und Formate MUST nur das Save-Schema für geänderte Felder prüfen; ein unveränderter Bestandswert außerhalb der Grenzen MUST das Speichern anderer Felder nicht sperren. Ein `unsupported`-Feld MUST schreibgeschützt bleiben.

#### Scenario: Bestandswert außerhalb der Grenzen

- **GIVEN** ein Zahlenfeld steht im Bestand über seiner Obergrenze
- **WHEN** der Redakteur ein anderes Feld ändert und speichert
- **THEN** wird gespeichert und das Zahlenfeld bleibt unverändert

### Requirement: Felder unterhalb ihrer Mindest-App-Version

Endet der Bereich der gewählten Variante unterhalb der Mindest-App-Version eines Felds, MUST die Seite das Feld schreibgeschützt mit „Wirkt erst ab App {{Version}}.“ zeigen und der Server MUST Änderungen daran mit `rejected` ablehnen.

#### Scenario: Ältere Variante

- **GIVEN** ein Feld wirkt ab App 5.0.0 und die Variante gilt „ab 4.0.0 und vor 5.0.0“
- **WHEN** der Redakteur „Diese Version bearbeiten“ wählt
- **THEN** bleibt das Feld schreibgeschützt mit „Wirkt erst ab App 5.0.0.“

### Requirement: Listenfelder ohne falsche Zuordnung

Listen MUST tief und reihenfolgesensitiv verglichen werden; ohne Unterschied MUST nichts geschrieben werden. Hat sich eine Liste seit dem Laden geändert, MUST der Konflikt nur „Stand im Mainserver übernehmen“ erlauben, außer eine Modul-Spec legt für eine Liste mit fester Struktur den Abgleich je Eintrag und Schlüssel fest und der Server MUST `studio` für diese Liste ablehnen. Ein `origin`, der doppelt ist oder auf einen Eintrag mit anderer Kennung zeigt, MUST abgelehnt werden.

#### Scenario: Liste mit fester Struktur

- **GIVEN** eine Modul-Spec legt für eine Liste mit fester Struktur den Abgleich je Eintrag und Schlüssel fest
- **WHEN** sich im Mainserver nur ein anderer Schlüssel derselben Liste geändert hat
- **THEN** wird ohne Konflikt gespeichert und der fremde Wert bleibt erhalten

#### Scenario: Fremdes Einfügen vor dem Speichern

- **GIVEN** jemand fügt im Mainserver vor dem ersten Eintrag einen neuen ein
- **WHEN** ein Redakteur seine geladene Liste mit `choices: studio` speichern will
- **THEN** lehnt der Server ab und die Seite bietet nur „Stand im Mainserver übernehmen“

### Requirement: Fehlende Datei nur mit Hinweis

Fehlt die Datei eines Dokumenttyps für die App, MUST die Seite den Hinweis „Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.“ ohne Felder zeigen. Das Studio MUST NOT die Datei anlegen.

#### Scenario: Datei fehlt

- **WHEN** ein Redakteur eine Modulseite öffnet, deren Datei es nicht gibt
- **THEN** sieht er den Hinweis, keine Felder und die Speicherleiste „Keine Änderungen“
