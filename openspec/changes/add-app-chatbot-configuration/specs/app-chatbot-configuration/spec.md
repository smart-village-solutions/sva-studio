## ADDED Requirements

### Requirement: Chatbot-Seite unter App › Module mit eigenen Plugin-Rechten

Das Studio MUST die Detailseite `/app-configuration/modules/chatbot` hinter der Modul-Übersicht für Mandantennutzer mit Modul `app` und dem Recht `chatbot.appConfiguration.read` des zuständigen Plugins bereitstellen. Speichern MUST zusätzlich `chatbot.appConfiguration.update` erfordern. Der Host MUST diese Rechte serverseitig prüfen; Inhaltsrechte und `application-workspace.settings.*` allein MUST NOT genügen.

#### Scenario: Von der Übersicht zum Chatbot

- **GIVEN** ein Redakteur mit Leserecht öffnet „App“ › „Module“
- **WHEN** er die Kachel „Chatbot“ wählt
- **THEN** öffnet sich die Seite „Chatbot“ mit den Reitern „Verbindung“ und „Darstellung“
- **AND** zeigt sie den Hinweis „Benötigte Schnittstelle: Chatbot-Dienst (viind)“

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht `chatbot.appConfiguration.update`
- **WHEN** er die Seite öffnet
- **THEN** heißt die Seite „Chatbot ansehen“ und alle Felder sind schreibgeschützt

#### Scenario: Nur Chatbot-Rechte

- **GIVEN** eine Rolle hat `chatbot.appConfiguration.read`, aber kein Leserecht eines anderen Moduls
- **WHEN** der Nutzer „App“ › „Module“ öffnet
- **THEN** erreicht er die Übersicht und sieht nur die Kachel „Chatbot“

#### Scenario: Direkter Aufruf ohne Chatbot-Recht

- **GIVEN** ein Nutzer hat nur `application-workspace.settings.*`
- **WHEN** er die Chatbot-Felder über die API liest oder ändert
- **THEN** lehnt der Server die Anfrage vollständig ab und schreibt nichts

### Requirement: Nur freigegebene Chatbot-Pfade in zwei Dateien ändern

Die Seite MUST ausschließlich den gemeinsamen Abgleich verwenden und MUST nur `settings.chatbotType` in `globalSettings` sowie die in `design.md` als editierbar markierten Schlüssel in `viind-chatbotSettings` der gewählten App-Version ändern. `subtitle`, `devtoolsListenAddress` und unbekannte Schlüssel MUST byte-gleich erhalten bleiben.

#### Scenario: Ungenutzte Schlüssel bleiben erhalten

- **GIVEN** `viind-chatbotSettings` enthält `subtitle` und `devtoolsListenAddress`
- **WHEN** der Redakteur den Platzhalter ändert und speichert
- **THEN** bleiben `subtitle` und `devtoolsListenAddress` unverändert

#### Scenario: Speichern über zwei Dateien

- **GIVEN** `chatbotType` fehlt und es gibt keine Datei `viind-chatbotSettings`
- **WHEN** der Redakteur „Chatbot nutzen“ einschaltet, Adresse und Kundenkennung angibt und speichert
- **THEN** legt der Abgleich zuerst `viind-chatbotSettings` an und setzt danach `settings.chatbotType` auf `viind`

#### Scenario: Nur eine Datei gespeichert

- **WHEN** `viind-chatbotSettings` gespeichert wird, das Schreiben von `globalSettings` aber scheitert
- **THEN** meldet die Seite, welche Angaben gespeichert sind und welche nicht
- **AND** bleiben die nicht gespeicherten Felder als ungespeicherte Änderung stehen

### Requirement: Schalter „Chatbot nutzen“

Die App unterstützt nur viind. Die Seite MUST deshalb statt einer Anbieter-Auswahl den Schalter „Chatbot nutzen“ zeigen. Einschalten MUST `settings.chatbotType` auf `viind` setzen, Ausschalten MUST den Schlüssel entfernen; `viind-chatbotSettings` MUST dabei erhalten bleiben. Ist der Schalter aus, MUST die Seite die Felder der Verbindungsdatei ausblenden. Einen anderen Bestandswert MUST sie schreibgeschützt zeigen und MUST NOT ihn ändern.

#### Scenario: Chatbot aus

- **GIVEN** `settings.chatbotType` fehlt
- **WHEN** der Redakteur den Reiter „Verbindung“ öffnet
- **THEN** ist „Chatbot nutzen“ aus und Adresse, Pfad und Kundenkennung sind nicht sichtbar

#### Scenario: Chatbot ausschalten

- **GIVEN** `settings.chatbotType` ist `viind`
- **WHEN** der Redakteur „Chatbot nutzen“ ausschaltet und speichert
- **THEN** entfernt der Abgleich `settings.chatbotType`
- **AND** bleibt `viind-chatbotSettings` unverändert

#### Scenario: Unbekannter Wert im Bestand

- **GIVEN** `settings.chatbotType` ist `other`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist der Schalter schreibgeschützt mit dem Hinweis „Eigener Wert (other)“
- **AND** bleibt der Wert beim Speichern unverändert

### Requirement: Verbindung und Darstellung mit App-Verhalten ohne Angabe

Die Seite MUST Adresse (nur `https://`, ohne Zugangsdaten) und Kundenkennung als Pflichtfelder, Pfad, Name, Platzhalter und Startnachricht als optionale Texte und „Avatar anzeigen“ als Schalter anbieten. Fehlt ein Wert, MUST sie „Nicht festgelegt“ mit dem App-Verhalten zeigen und MUST NOT ihn automatisch schreiben. „Festlegung entfernen“ MUST genau bei gesetzten Feldern mit App-Standard erscheinen. Eine ungültige Bestandsadresse MUST erst bei Änderung geprüft werden.

#### Scenario: Avatar nicht festgelegt

- **GIVEN** `showAvatar` fehlt
- **WHEN** der Redakteur den Reiter „Darstellung“ öffnet
- **THEN** ist der Schalter an und das Badge „Nicht festgelegt“ sichtbar
- **AND** gibt es keinen Zurücksetzen-Button

#### Scenario: Festlegung entfernen beim Platzhalter

- **GIVEN** `inputHint` ist gesetzt
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** entfernt der Abgleich `inputHint` und die App zeigt „Nachricht eingeben...“

#### Scenario: Adresse ohne https

- **WHEN** der Redakteur als Adresse `chat.musterstadt.de` einträgt
- **THEN** zeigt das Feld „Bitte eine vollständige Adresse mit https:// angeben.“

#### Scenario: Zugangsdaten in der Adresse

- **WHEN** der Redakteur `https://nutzer:geheim@chat.musterstadt.de` einträgt
- **THEN** zeigt das Feld „Die Adresse darf keinen Benutzernamen und kein Passwort enthalten.“
- **AND** lehnt auch der Server die Adresse ab und schreibt nichts

#### Scenario: Ungültige Adresse im Bestand

- **GIVEN** `socketUrl` ist im Bestand `wss://chat.musterstadt.de`
- **WHEN** der Redakteur nur den Platzhalter ändert und speichert
- **THEN** zeigt die Adresse keinen Feldfehler und das Speichern ist möglich
- **AND** bleibt `socketUrl` unverändert

### Requirement: Speichern nur bei Änderung

Ohne ungespeicherte Änderung MUST die Speicherleiste „Alle Änderungen gespeichert“ zeigen und MUST NOT einen Button „Einstellungen speichern“ anbieten. Es MUST kein Write ohne Änderung erfolgen.

#### Scenario: Seite ohne Änderung

- **WHEN** der Redakteur die Seite öffnet und nichts ändert
- **THEN** zeigt die Leiste „Alle Änderungen gespeichert“ ohne Button

### Requirement: Kein Speichern bei Feldfehler

Hat ein Feld einen Fehler, MUST die Speicherleiste „Ungespeicherte Änderungen · Speichern erst nach Korrektur der Adresse möglich“ (mit dem betroffenen Feld) zeigen und „Einstellungen speichern“ MUST NOT erscheinen. Ein Reiter mit Fehler MUST gekennzeichnet sein.

#### Scenario: Fehler in der Adresse

- **GIVEN** die Adresse lautet `chat.musterstadt.de`
- **WHEN** der Redakteur auf die Speicherleiste schaut
- **THEN** steht dort „Ungespeicherte Änderungen · Speichern erst nach Korrektur der Adresse möglich“
- **AND** ist „Einstellungen speichern“ nicht vorhanden und es wird nichts geschrieben

### Requirement: Versionswähler mit Hinweis zur gewählten Version

Die Seite MUST im Seitenkopf den Versionswähler aus `add-app-version-selection` zeigen und die Dateien der gewählten Variante bearbeiten, mit grünem Hinweis „Aktuelle Version“ bei der neuesten und gelbem Hinweis „Ältere Version“ samt Aktionen im Hinweiskasten bei älteren Varianten (wie `add-app-weather-configuration`, Entscheidung 4). Aktionen MUST nur erscheinen, wenn sie gerade nutzbar sind (ebd., Entscheidung 15).

#### Scenario: Ältere Version auf der Seite „Chatbot“

- **WHEN** der Redakteur „App 4.3.0 bis vor 5.0.0“ wählt
- **THEN** zeigt der Hinweis „Ältere Version“ die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“
- **AND** sind die Felder schreibgeschützt, ohne Aktionen und ohne Speichern

#### Scenario: Version ohne Chatbot

- **WHEN** der Redakteur eine Variante vor App 4.3.0 wählt
- **THEN** zeigt die Seite den Hinweis, dass es den Chatbot erst ab App 4.3.0 gibt, und keine Felder

### Requirement: Beide Dateien nur mit gleichen Versionsgrenzen ändern

Der Versionswähler MUST die Varianten von `globalSettings` listen. Zur gewählten Variante MUST die Seite die Variante von `viind-chatbotSettings` lesen, die für denselben Bereich gilt. Schreiben MUST nur möglich sein, wenn beide Varianten genau denselben Bereich haben; der Server MUST das vor dem Write erneut prüfen. Sonst MUST die Seite schreibgeschützt sein und beide Bereiche nennen. Eine fehlende Datei MUST nur angelegt werden, wenn sie danach genau diesen Bereich hätte.

#### Scenario: Gleiche Grenzen

- **GIVEN** beide Dateien haben Varianten ab 5.0.0
- **WHEN** der Redakteur „App 5.0.0 und neuer“ wählt und speichert
- **THEN** schreibt der Abgleich genau diese beiden Varianten

#### Scenario: Abweichende Grenzen

- **GIVEN** `globalSettings` hat eine Variante ab 5.0.0, `viind-chatbotSettings` nur eine ab 4.3.0
- **WHEN** der Redakteur „App 5.0.0 und neuer“ wählt
- **THEN** sind alle Felder schreibgeschützt und kein „Einstellungen speichern“ erscheint
- **AND** nennt ein Hinweis „Die Chatbot-Einstellungen gelten für App 4.3.0 und neuer, die allgemeinen Einstellungen für App 5.0.0 und neuer. Gleichen Sie die Versionen unter „App-Konfiguration“ an.“

