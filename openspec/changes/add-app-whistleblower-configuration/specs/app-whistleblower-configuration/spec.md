## ADDED Requirements

### Requirement: Seite „Hinweisgebersystem“ in einem eigenen Plugin

Das Studio MUST die Seite `/app-configuration/modules/whistleblower` hinter der Kachel „Hinweisgebersystem“ der Modul-Übersicht bereitstellen. Die Seite MUST zu einem eigenen Plugin gehören. Lesen MUST das Leserecht dieses Plugins und ein aktives Plugin erfordern, Speichern zusätzlich sein Schreibrecht. Der Server MUST das auch bei direkten API-Aufrufen prüfen.

#### Scenario: Von der Übersicht zum Hinweisgebersystem

- **GIVEN** ein Nutzer mit dem Leserecht des Hinweisgeber-Plugins öffnet „App“ › „Module“
- **WHEN** er die Kachel „Hinweisgebersystem“ wählt
- **THEN** öffnet sich die Seite mit den Feldern „Adresse der GlobaLeaks-Instanz“ und „Hinweis beim Abruf“

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Hinweisgeber-Plugin ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht das Schreibrecht des Plugins
- **WHEN** er die Seite öffnet
- **THEN** sind beide Felder ausgegraut und es gibt kein Speichern

### Requirement: Administrativ gepflegte GlobaLeaks-Adresse anzeigen

Die Seite MUST die vorhandene `whistleblow.globaleaks.endpoint` schreibgeschützt als abgeleiteten Lesewert anzeigen. Die Seite MUST nur `whistleblow.globaleaks.editInfo` über den gemeinsamen Abgleich ändern. Der Server MUST Schreibwünsche für `endpoint` ablehnen. `whistleblow.globaleaks.form` mit allen Unterwerten und alle anderen Schlüssel MUST erhalten bleiben. Bei administrativer Einrichtung oder Zieländerung im Mainserver MUST die vollständige HTTPS-Basisadresse mandantenbezogen freigegeben und die dazugehörige Formular- und Empfängerzuordnung geprüft werden.

#### Scenario: Formularzuordnung bleibt erhalten

- **GIVEN** `whistleblow.globaleaks.form` enthält `contextId`, `receivers` und `answers`
- **WHEN** der Redakteur den Hinweis beim Abruf ändert und speichert
- **THEN** bleiben Zieladresse und `whistleblow.globaleaks.form` unverändert

#### Scenario: Zieländerung über die Studio-API

- **GIVEN** eine Rolle besitzt das Schreibrecht des Hinweisgeber-Plugins
- **WHEN** sie über die Studio-API die Adresse setzt, ersetzt oder entfernt
- **THEN** lehnt der Server den Request ab, ohne `globalSettings` zu ändern

### Requirement: Werte ohne Angabe

Fehlt ein Wert oder ist er `null`, MUST das Feld leer sein und der Hilfetext MUST nennen, was die App dann macht: ohne Adresse keine Hinweise senden oder abrufen, ohne Hinweis beim Abruf kein Text. Ein geleerter Hinweis und „Festlegung entfernen“ MUST den Schlüssel `editInfo` entfernen, vorbehaltlich der Regel für HTML-Bestand. Das Studio MUST NOT beim Laden schreiben.

#### Scenario: Hinweis beim Abruf entfernen

- **GIVEN** `editInfo` ist gesetzt
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** fehlt `whistleblow.globaleaks.editInfo` in der Datei

#### Scenario: Adresse fehlt

- **GIVEN** `endpoint` fehlt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** erklärt die Seite, dass die Adresse im Mainserver eingerichtet wird

### Requirement: Hinweis beim Abruf als sicherer Text

`whistleblow.globaleaks.editInfo` MUST die Feldart HTML-Text nach `add-app-events-configuration` Entscheidung 5 nutzen. Der Server MUST den Wert aus reinem Text erzeugen: HTML-Sonderzeichen ersetzen, jede nicht leere Zeile als `<p>`.

#### Scenario: Sonderzeichen im Hinweis

- **WHEN** der Redakteur „Tipps <b>& Hinweise</b>“ eingibt und speichert
- **THEN** steht in der Datei `<p>Tipps &lt;b&gt;&amp; Hinweise&lt;/b&gt;</p>`

### Requirement: HTML-Bestand im Hinweis beim Abruf

Bestand in `editInfo`, der nicht nur Absätze laut `add-app-events-configuration` Entscheidung 5 enthält, MUST mit `html: true` projiziert und schreibgeschützt mit „Ersetzen“ gezeigt werden. Überschreiben oder Entfernen dieses Bestands ohne `replaceHtml: true` MUST der Server ohne Write mit `invalid` (Feldfehler `htmlReplaceRequired`) beantworten.

#### Scenario: HTML im Bestand

- **GIVEN** `editInfo` enthält `<p><a href="…">Link</a></p>`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist der Hinweis schreibgeschützt mit der Aktion „Ersetzen“
- **AND** bleibt er beim Speichern anderer Änderungen unverändert

#### Scenario: Änderung ohne Ersetzen

- **GIVEN** `editInfo` ist HTML-Bestand
- **WHEN** ein Request ihn ohne `replaceHtml` ändert oder entfernt
- **THEN** antwortet der Server mit `invalid`, Feldfehler `htmlReplaceRequired`, und schreibt nichts

### Requirement: Keine Meldungen und keine Zugangsdaten im Studio

Die Seite MUST NOT Meldungen, Identitäten oder Berichte anzeigen oder abrufen und MUST NOT ein Feld für Zugangsdaten anbieten.

#### Scenario: Nur Konfiguration

- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt sie nur die Adresse und den Hinweis beim Abruf
- **AND** ruft das Studio GlobaLeaks nicht auf

### Requirement: Mindest-App-Version 4.1.0

Der bearbeitbare Hinweistext MUST die Mindest-App-Version 4.1.0 nach `add-app-configuration-module-contract` Entscheidung 7 tragen. Die Seite MUST die App-Version als Hinweis auch an der schreibgeschützten Adresse nennen. Der abgeleitete Lesewert MUST unabhängig von der App-Version bei Änderungen abgewiesen werden.

#### Scenario: Variante vor 4.1.0

- **WHEN** der Redakteur eine Variante wählt, deren Bereich bei oder unter 4.1.0 endet
- **THEN** sind beide Felder schreibgeschützt mit dem Hinweis „Wirkt erst ab App 4.1.0.“
- **AND** lehnt der Server Änderungen am Hinweistext mit `belowMinAppVersion` und einen Schreibwunsch für die Adresse unabhängig von der Version als unbekanntes Feld ab

#### Scenario: Teilweise wirksame Variante

- **WHEN** der Redakteur eine Variante wählt, deren Bereich unter 4.1.0 beginnt und darüber endet oder offen ist
- **THEN** sind der Hinweistext bearbeitbar und die Adresse schreibgeschützt. Beide zeigen den Hinweis „Wirkt erst ab App 4.1.0.“
