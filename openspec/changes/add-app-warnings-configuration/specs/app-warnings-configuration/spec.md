## ADDED Requirements

### Requirement: Warnmeldungen unter App › Module mit eigenem Plugin

Das Studio MUST die Detailseite `/app-configuration/modules/warnings` hinter der Kachel „Warnmeldungen“ der Modul-Übersicht bereitstellen. Die Seite MUST zu einem eigenen Plugin gehören; Lesen MUST dessen Leserecht, Speichern zusätzlich dessen Schreibrecht erfordern, nach `add-app-configuration-module-contract`.

#### Scenario: Von der Übersicht zu Warnmeldungen

- **GIVEN** ein Nutzer mit dem Leserecht des Plugins Warnmeldungen
- **WHEN** er unter „App“ › „Module“ die Kachel „Warnmeldungen“ wählt
- **THEN** öffnet sich die Seite „Warnmeldungen“ mit der Liste der Regionen

### Requirement: Regionen hinzufügen, entfernen und sortieren

Die Seite MUST `mowas.regionalKeys` als Liste nach `add-app-configuration-module-contract` bearbeiten: Region hinzufügen, entfernen, umsortieren, `name` und `rs` ändern. Die Kennung eines Eintrags MUST `rs` im geladenen Stand sein. `rs` MUST als JSON-String gespeichert werden. Andere Schlüssel in `mowas` und in den Einträgen MUST erhalten bleiben.

#### Scenario: Führende Null bleibt

- **WHEN** der Redakteur eine Region mit dem Regionalschlüssel `010010000000` hinzufügt und speichert
- **THEN** steht `"rs": "010010000000"` als String in `globalSettings`

#### Scenario: Umsortieren erhält unbekannte Schlüssel

- **GIVEN** ein Eintrag in `mowas.regionalKeys` hat einen zusätzlichen Schlüssel
- **WHEN** der Redakteur ihn mit „Nach unten“ verschiebt und speichert
- **THEN** steht der zusätzliche Schlüssel unverändert im verschobenen Eintrag

#### Scenario: Eintrag mit anderem rs im Mainserver

- **GIVEN** am Index `origin` steht im aktuellen Rohtext ein Eintrag mit anderem `rs` als im geladenen Stand
- **WHEN** ein Save diese Liste ändert
- **THEN** zeigt die Seite den Konflikt der ganzen Liste und bietet nur „Stand im Mainserver übernehmen“ an
- **AND** schreibt der Server nichts

### Requirement: Gültiger Regionalschlüssel und beschrifteter Warnschalter

Client und Server MUST bei neuen Einträgen und Änderungen von `name` oder `rs` einen nicht leeren Namen und einen dezimalen Schlüssel im bestätigten MoWaS-Format verlangen. `rs` MUST als Zeichenfolge einschließlich führender Nullen erhalten bleiben. Der numerische Wert MUST für Push-Filter verlustfrei darstellbar und in der Ergebnisliste eindeutig sein. Der Server MUST nach dem Abgleich prüfen und bei Verletzung mit `invalid` ohne Write antworten. Unveränderte Altzeilen MUST bei Umsortierung und Änderungen anderer Regionen erhalten bleiben. Die Seite MUST `null` in `mowas.regionalKeys`, `name` oder `rs` wie fehlend zeigen.

#### Scenario: Region ohne beschrifteten Warnschalter

- **GIVEN** ein Eintrag hat einen gültigen Schlüssel
- **WHEN** sein Name beim Speichern geleert wird
- **THEN** antwortet der Server mit `invalid`, ohne die bisherige Beschriftung zu löschen

#### Scenario: Regionalschlüssel fehlt, ist ungültig oder kollidiert

- **WHEN** ein Request einen Eintrag anlegt oder Name oder Schlüssel ändert, und der Eintrag keinen, einen nicht numerisch darstellbaren oder einen bereits vergebenen numerischen Regionalschlüssel hat
- **THEN** antwortet der Server mit `invalid` und schreibt nichts

### Requirement: Mindest-App-Version 3.3.3

Die Liste MUST die Mindest-App-Version 3.3.3 tragen; die Wirkung je App-Version MUST nach `add-app-configuration-module-contract` Entscheidung 7 gelten.

#### Scenario: Variante vor 3.3.3

- **WHEN** der Redakteur eine Variante wählt, deren Bereich bei oder unter 3.3.3 endet
- **THEN** ist die Liste schreibgeschützt mit dem Hinweis „Wirkt erst ab App 3.3.3.“
- **AND** lehnt der Server Änderungen mit `belowMinAppVersion` ab

### Requirement: Leere Liste und letzte Region

Das Entfernen der letzten Region MUST eine leere Liste schreiben. Fehlt `mowas`, MUST der Abgleich es nur anlegen, wenn mindestens eine Region gespeichert wird. Der Hilfetext MUST nennen, dass die App ohne Regionen keinen Eintrag „MoWaS-Regionen“ zeigt.

#### Scenario: Letzte Region entfernen

- **GIVEN** `mowas.regionalKeys` enthält eine Region und `mowas` einen weiteren Schlüssel
- **WHEN** der Redakteur die Region entfernt und speichert
- **THEN** ist `mowas.regionalKeys` eine leere Liste
- **AND** bleibt der weitere Schlüssel in `mowas` unverändert

#### Scenario: Ohne Regionen kein Write

- **GIVEN** `globalSettings` enthält kein `mowas`
- **WHEN** der Redakteur die Seite öffnet und nichts ändert
- **THEN** wird nichts geschrieben

### Requirement: Wirkung auf gespeicherte Nutzerauswahlen

Der Hilfetext der Liste MUST nennen, dass Nutzer, die eine Region abgewählt haben, ihre Warnungen in den Nachrichtenlisten weiter nicht sehen, wenn die Region entfernt oder ihr Regionalschlüssel geändert wird, und dass der Schalter dann fehlt. Die Seite MUST dafür keinen Dialog zeigen.

#### Scenario: Region entfernt, Auswahl bleibt

- **GIVEN** ein App-Nutzer hat die Region mit `rs` `010010000000` abgewählt
- **WHEN** der Redakteur diese Region entfernt und speichert
- **THEN** schickt die App den Schlüssel weiter als `excludeMowasRegionalKeys` an die Nachrichtenlisten
- **AND** zeigt sie keinen Schalter mehr für diese Region
