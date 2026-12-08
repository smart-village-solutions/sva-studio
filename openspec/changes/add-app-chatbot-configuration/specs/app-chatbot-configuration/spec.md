## ADDED Requirements

### Requirement: Chatbot-Seite unter App › Module mit eigenen Plugin-Rechten

Das Studio MUST die Detailseite `/app-configuration/modules/chatbot` für Mandantennutzer mit Modul `app`, aktivem Chatbot-Plugin und `chatbot.appConfiguration.read` bereitstellen. Die Modul-Übersicht MUST mit diesem Recht erreichbar sein. Speichern und Konfliktentscheidungen MUST zusätzlich `chatbot.appConfiguration.update` erfordern. Der Host MUST das serverseitig prüfen, auch bei direkten Aufrufen; Inhaltsrechte und `application-workspace.settings.*` allein MUST NOT genügen.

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
- **AND** listet der Versionswähler die Varianten von `globalSettings`

#### Scenario: Direkter Aufruf ohne Chatbot-Recht

- **GIVEN** ein Nutzer hat nur `application-workspace.settings.*`
- **WHEN** er die Chatbot-Felder über die API liest oder ändert
- **THEN** lehnt der Server die Anfrage vollständig ab und schreibt nichts

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Chatbot-Plugin ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer mit Chatbot-Rechten die Seite oder die API aufruft
- **THEN** verweigert der Host den Zugriff

### Requirement: Chatbot-Rechte öffnen nur die Chatbot-Felder

Chatbot-Rechte MUST nur `settings.chatbotType` in `globalSettings` und die Schlüssel `socketUrl`, `socketPath`, `customerId`, `title`, `showAvatar`, `inputHint` und `initPayload` in `viind-chatbotSettings` öffnen; Variantenliste und Lesen nach ID MUST auf diese beiden Dateinamen beschränkt sein. Ein Request mit einem unerlaubten Feld oder einer unerlaubten Konfliktentscheidung MUST vollständig abgelehnt werden.

#### Scenario: Gemischter Request

- **GIVEN** ein Nutzer hat nur Chatbot-Rechte
- **WHEN** ein Request `chatbotType` und `tileTitleLines` gemeinsam ändern will
- **THEN** lehnt der Server den ganzen Request ab und schreibt nichts

### Requirement: Jede ID an ihren Dateinamen gebunden

Beim Speichern MUST die übermittelte ID zu einer Datei mit genau dem Namen `globalSettings` desselben Mandanten gehören; beim Lesen nach ID MUST sie zu `globalSettings` oder `viind-chatbotSettings` gehören. Sonst MUST der Server ablehnen und nichts schreiben. Die Variante von `viind-chatbotSettings` MUST der Server selbst bestimmen. Antworten MUST nur die Chatbot-Felder enthalten, keine Felder anderer Module.

#### Scenario: ID einer fremden Datei

- **GIVEN** ein Request nennt als `globalSettings` die ID von `voucherHome`
- **WHEN** der Server ihn verarbeitet
- **THEN** lehnt er ab und schreibt nichts

#### Scenario: Antwort ohne fremde Felder

- **GIVEN** ein Nutzer hat nur Chatbot-Rechte
- **WHEN** er speichert und einen Konflikt erhält
- **THEN** enthält die Antwort nur `chatbotType` und Felder von `viind-chatbotSettings`

### Requirement: Nur freigegebene Chatbot-Pfade ändern, Rest erhalten

Die Seite MUST ausschließlich den gemeinsamen Abgleich verwenden und MUST nur die freigegebenen Pfade der gewählten App-Version ändern. `subtitle`, `devtoolsListenAddress`, unbekannte Schlüssel und alle übrigen Pfade in `globalSettings` MUST byte-gleich erhalten bleiben. Eine Datei mit Wurzel ohne Objekt oder doppeltem Schlüssel MUST als nicht lesbar gelten und MUST NOT geschrieben werden.

#### Scenario: Ungenutzte Schlüssel bleiben erhalten

- **GIVEN** `viind-chatbotSettings` enthält `subtitle` und `devtoolsListenAddress`
- **WHEN** der Redakteur den Platzhalter ändert und speichert
- **THEN** bleiben `subtitle` und `devtoolsListenAddress` unverändert

#### Scenario: Doppelter Schlüssel

- **GIVEN** `viind-chatbotSettings` enthält `socketUrl` zweimal
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt sie „Datei nicht lesbar“ ohne Felder der Datei und schreibt sie nicht

### Requirement: Fehlende Verbindungsdatei nur mit Hinweis

Das Studio MUST NOT `viind-chatbotSettings` anlegen oder kopieren. Fehlt die Datei, MUST die Seite darauf hinweisen, dass das SVS-Team sie im Mainserver anlegt, und MUST bis auf das Ausschalten schreibgeschützt sein.

#### Scenario: Datei fehlt

- **GIVEN** es gibt keine Variante von `viind-chatbotSettings` und `chatbotType` fehlt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt sie „Für diese App gibt es noch keine Chatbot-Einstellungen. Das SVS-Team legt sie im Mainserver an.“
- **AND** ist Einschalten nicht möglich

#### Scenario: Datei fehlt, Chatbot an

- **GIVEN** es gibt keine Variante von `viind-chatbotSettings` und `chatbotType` ist `viind`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** kann er nur „Chatbot nutzen“ ausschalten

### Requirement: Speichern über zwei Dateien in fester Reihenfolge

Der Server MUST beide Dateien vor dem ersten Write autorisieren, binden, validieren und auf Konflikte prüfen. Danach MUST er zuerst `viind-chatbotSettings` schreiben und bestätigen, dann `globalSettings`, jeweils mit erwarteter Revision. Ohne bestätigtes erstes Write MUST NOT das zweite erfolgen. Scheitert nur das zweite oder bleibt es unbestätigt, MUST das Ergebnis `partial` mit neuer Revision der gespeicherten Datei sein.

#### Scenario: Einschalten mit Verbindung

- **GIVEN** `viind-chatbotSettings` ist vorhanden und `chatbotType` fehlt
- **WHEN** der Redakteur einschaltet, die Adresse ändert und speichert
- **THEN** schreibt der Abgleich zuerst `viind-chatbotSettings` und danach `settings.chatbotType` = `viind`

#### Scenario: Konflikt in einer Datei

- **GIVEN** `settings.chatbotType` wurde nach dem Laden von jemand anderem geändert
- **WHEN** der Redakteur speichert
- **THEN** wird keine der beiden Dateien geschrieben und die Seite zeigt die abweichenden Felder

#### Scenario: Erstes Write nicht bestätigt

- **WHEN** der Readback von `viind-chatbotSettings` nicht bestätigt wird
- **THEN** schreibt der Abgleich `globalSettings` nicht
- **AND** meldet die Seite den Ausgang als ungeklärt, nicht als gescheitert

#### Scenario: Nur eine Datei gespeichert

- **WHEN** `viind-chatbotSettings` gespeichert ist, das Schreiben von `globalSettings` aber scheitert
- **THEN** meldet die Seite, welche Angaben gespeichert sind und welche nicht
- **AND** übernimmt sie die neue Revision und lässt nur den Schalter als ungespeicherte Änderung stehen

#### Scenario: Erneut speichern nach ungeklärtem Ausgang

- **GIVEN** das Schreiben von `globalSettings` blieb unbestätigt
- **WHEN** der Redakteur erneut speichert
- **THEN** liest die Seite `globalSettings` zuerst frisch und schreibt nur, wenn der Schalter dort noch nicht gesetzt ist

### Requirement: Konflikte über beide Dateien gemeinsam bestätigen

Liegt in einer der beiden Dateien ein Konflikt vor, MUST die Aktion „Abgleich bestätigen“ heißen und die abweichenden Felder je Datei zeigen. Sie MUST erst nach einer Entscheidung für jedes Feld ausführbar sein. Gegen einen fremden Wert von `chatbotType` MUST NOT der Server die Entscheidung „Meine Änderung“ annehmen.

#### Scenario: Fremder Wert im Konflikt

- **GIVEN** jemand hat `chatbotType` nach dem Laden auf `other` gesetzt
- **WHEN** der Redakteur den Konflikt auflöst
- **THEN** ist für den Schalter nur „Stand im Mainserver“ wählbar
- **AND** lehnt der Server einen Request mit „Meine Änderung“ für diesen Schalter ab

### Requirement: Schalter „Chatbot nutzen“

Die App unterstützt nur viind. Die Seite MUST statt einer Anbieter-Auswahl den Schalter „Chatbot nutzen“ zeigen. Einschalten MUST `settings.chatbotType` auf `viind` setzen, Ausschalten MUST den Schlüssel entfernen und `viind-chatbotSettings` unverändert lassen. Fehlend, `null` und leer MUST als aus gelten. Bei aus MUST die Seite die Felder ausblenden; Einschalten im Formular MUST sie sofort zeigen. Einen anderen Bestandswert MUST sie schreibgeschützt zeigen; der Server MUST NOT ihn ändern.

#### Scenario: Chatbot aus

- **GIVEN** `settings.chatbotType` fehlt
- **WHEN** der Redakteur den Reiter „Verbindung“ öffnet
- **THEN** ist „Chatbot nutzen“ aus und Adresse, Pfad und Kundenkennung sind nicht sichtbar

#### Scenario: Chatbot neu einrichten

- **GIVEN** `settings.chatbotType` fehlt und `viind-chatbotSettings` ist leer
- **WHEN** der Redakteur „Chatbot nutzen“ einschaltet
- **THEN** erscheinen die Felder sofort, noch ungespeichert
- **AND** kann er Adresse und Kundenkennung eintragen und dann speichern

#### Scenario: Chatbot ausschalten

- **GIVEN** `settings.chatbotType` ist `viind` und der Redakteur hat den Platzhalter geändert
- **WHEN** er „Chatbot nutzen“ ausschaltet und speichert
- **THEN** entfernt der Abgleich `settings.chatbotType`
- **AND** verwirft die Platzhalter-Änderung und lässt `viind-chatbotSettings` unverändert

#### Scenario: Unbekannter Wert im Bestand

- **GIVEN** `settings.chatbotType` ist `other`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist der Schalter schreibgeschützt mit dem Hinweis „Eigener Wert (other)“
- **AND** lehnt der Server auch einen direkten Request ab, der den Wert ändert

### Requirement: Verbindung und Darstellung mit App-Verhalten ohne Angabe

Die Seite MUST Adresse und Kundenkennung als Pflichtfelder, Pfad, Name, Platzhalter und Startnachricht als optionale Texte und „Avatar anzeigen“ als Schalter anbieten. Fehlt ein Wert, MUST sie „Nicht festgelegt“ mit dem App-Verhalten zeigen und MUST NOT ihn automatisch schreiben. „Festlegung entfernen“ MUST genau bei gesetzten optionalen Texten erscheinen.

#### Scenario: Avatar nicht festgelegt

- **GIVEN** `showAvatar` fehlt
- **WHEN** der Redakteur den Reiter „Darstellung“ öffnet
- **THEN** ist der Schalter an und das Badge „Nicht festgelegt“ sichtbar
- **AND** gibt es keinen Zurücksetzen-Button

#### Scenario: Festlegung entfernen beim Platzhalter

- **GIVEN** `inputHint` ist gesetzt
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** entfernt der Abgleich `inputHint` und die App zeigt „Nachricht eingeben...“

### Requirement: Adresse und Pflichtfelder prüfen

Die Adresse MUST mit `https://` beginnen und MUST NOT Benutzername, Passwort, Query oder Fragment enthalten. Client und Server MUST gleich prüfen. Wird mit eingeschaltetem Schalter gespeichert, der vorher aus war, MUST der zusammengeführte Stand von Adresse und Kundenkennung gültig sein, auch Bestandswerte. Ist der Chatbot schon an, MUST nur ein geändertes Feld geprüft werden.

#### Scenario: Adresse ohne https

- **WHEN** der Redakteur als Adresse `chat.musterstadt.de` einträgt
- **THEN** zeigt das Feld „Bitte eine vollständige Adresse mit https:// angeben.“

#### Scenario: Zugangsdaten in der Adresse

- **WHEN** der Redakteur `https://nutzer:geheim@chat.musterstadt.de` einträgt
- **THEN** zeigt das Feld „Die Adresse darf keinen Benutzernamen und kein Passwort enthalten.“
- **AND** lehnt auch der Server die Adresse ab und schreibt nichts

#### Scenario: Ungültige Adresse im Bestand bei eingeschaltetem Chatbot

- **GIVEN** der Chatbot ist an und `socketUrl` ist im Bestand `wss://chat.musterstadt.de`
- **WHEN** der Redakteur nur den Platzhalter ändert und speichert
- **THEN** zeigt die Adresse keinen Feldfehler und `socketUrl` bleibt unverändert

#### Scenario: Einschalten mit fehlender Kundenkennung

- **GIVEN** der Chatbot ist aus und `customerId` fehlt im Bestand
- **WHEN** der Redakteur einschaltet und nur die Adresse einträgt
- **THEN** zeigt die Kundenkennung einen Pflichtfehler und „Einstellungen speichern“ erscheint nicht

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
- **AND** ist „Einstellungen speichern“ nicht vorhanden und der Reiter „Verbindung“ ist markiert

### Requirement: Versionswähler mit Hinweis zur gewählten Version

Die Seite MUST im Seitenkopf den Versionswähler aus `add-app-version-selection` mit den Varianten von `globalSettings` zeigen, mit grünem Hinweis „Aktuelle Version“ bei der neuesten und gelbem Hinweis „Ältere Version“ samt Aktionen im Hinweiskasten bei älteren Varianten. Aktionen MUST nur erscheinen, wenn sie nutzbar sind. „Kein Chatbot“ MUST nur bei Bereichen erscheinen, die vor App 4.3.0 enden.

#### Scenario: Ältere Version auf der Seite „Chatbot“

- **WHEN** der Redakteur „App 4.3.0 bis vor 5.0.0“ wählt
- **THEN** zeigt der Hinweis „Ältere Version“ die Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“
- **AND** sind die Felder schreibgeschützt, ohne Aktionen und ohne Speichern

#### Scenario: Version ohne Chatbot

- **WHEN** der Redakteur „App 3.0.0 bis vor 4.0.0“ wählt
- **THEN** zeigt die Seite „Kein Chatbot in dieser Version“ und keine Felder

#### Scenario: Bereich schließt 4.3.0 ein

- **WHEN** der Redakteur „App 4.0.0 bis vor 5.0.0“ wählt
- **THEN** zeigt die Seite die Felder, bearbeitbar nur bei passender Chatbot-Datei

### Requirement: Nur mit passender Chatbot-Datei bearbeitbar

Die Seite MUST nur bearbeitbar sein, wenn `viind-chatbotSettings` eine Variante mit genau dem Bereich der gewählten `globalSettings`-Variante hat, einschließlich oberer Grenze bei unversionierten Varianten. Der Server MUST diese Variante bei jeder Änderung außer dem Ausschalten selbst bestimmen. Sonst MUST die Seite schreibgeschützt sein; nur Ausschalten MUST möglich bleiben.

#### Scenario: Gleiche Grenzen

- **GIVEN** beide Dateien haben Varianten ab 5.0.0
- **WHEN** der Redakteur „App 5.0.0 und neuer“ wählt und die Adresse ändert
- **THEN** schreibt der Abgleich genau diese beiden Varianten

#### Scenario: Abweichende Grenzen

- **GIVEN** `globalSettings` hat eine Variante ab 5.0.0, `viind-chatbotSettings` nur eine ab 4.3.0
- **WHEN** der Redakteur „App 5.0.0 und neuer“ wählt
- **THEN** ist die Seite schreibgeschützt
- **AND** nennt ein Hinweis beide Bereiche und dass das SVS-Team die Dateien im Mainserver angleicht

#### Scenario: Unversionierte Varianten mit verschiedener Grenze

- **GIVEN** `globalSettings` hat {ohne Version, 5.0.0}, `viind-chatbotSettings` hat {ohne Version, 4.3.0}
- **WHEN** der Redakteur „Ältere Apps (ohne Version)“ wählt
- **THEN** ist die Seite schreibgeschützt

#### Scenario: Ausschalten ohne passende Datei

- **GIVEN** `settings.chatbotType` ist `viind` und es gibt keine passende Chatbot-Variante
- **WHEN** der Redakteur „Chatbot nutzen“ ausschaltet und speichert
- **THEN** entfernt der Abgleich `settings.chatbotType`
