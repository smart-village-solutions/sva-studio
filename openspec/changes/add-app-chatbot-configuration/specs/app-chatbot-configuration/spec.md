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

Beim Speichern MUST die übermittelte ID zu einer Datei mit dem Namen `globalSettings` desselben Mandanten gehören (Vergleich ohne Groß-/Kleinschreibung); beim Lesen nach ID MUST sie zu `globalSettings` oder `viind-chatbotSettings` gehören. Sonst MUST der Server ablehnen und nichts schreiben. Die Variante von `viind-chatbotSettings` MUST der Server selbst bestimmen. Antworten MUST nur die Chatbot-Felder enthalten, keine Felder anderer Module.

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
- **THEN** zeigt sie „Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.“
- **AND** ist Einschalten nicht möglich

#### Scenario: Datei fehlt, Chatbot an

- **GIVEN** es gibt keine Variante von `viind-chatbotSettings` und `chatbotType` ist `viind`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** kann er nur „Chatbot nutzen“ ausschalten

### Requirement: Speichern über zwei Dateien nach dem Modulvertrag

Die Seite MUST beide Dateien mit einem Speichern nach `add-app-configuration-module-contract`, Entscheidung 11, schreiben: Leitdokument `globalSettings`, Folgedokument `viind-chatbotSettings`. Der Server MUST vor dem ersten Write autorisieren, die ID binden, die Chatbot-Variante bestimmen und beide Dateien auf Konflikte prüfen. Er MUST zuerst `viind-chatbotSettings`, dann `globalSettings` schreiben. Eine unveränderte Datei MUST NOT geschrieben werden. Schlägt das Schreiben von `viind-chatbotSettings` fehl oder bleibt es unbestätigt, MUST die Aktivierung in `globalSettings` ausbleiben. Vor einem neuen Speicherauftrag MUST die Seite beide Dokumente frisch lesen.

#### Scenario: Einschalten mit Verbindung

- **GIVEN** `viind-chatbotSettings` ist vorhanden und `chatbotType` fehlt
- **WHEN** der Redakteur einschaltet, die Adresse ändert und speichert
- **THEN** schreibt der Abgleich zuerst `viind-chatbotSettings`
- **AND** danach `settings.chatbotType` = `viind` in `globalSettings`

#### Scenario: Konflikt in einer Datei

- **GIVEN** `settings.chatbotType` wurde nach dem Laden von jemand anderem geändert
- **WHEN** der Redakteur speichert
- **THEN** wird keine der beiden Dateien geschrieben und die Seite zeigt die abweichenden Felder

#### Scenario: Verbindung nicht bestätigt

- **GIVEN** der Redakteur ändert beim Einschalten die Adresse
- **WHEN** der Verbindungs-Write fehlschlägt oder sein Readback ihn nicht bestätigt
- **THEN** bleibt `settings.chatbotType` unverändert
- **AND** nennt das Ergebnis die Verbindung als fehlgeschlagen oder unbestätigt und die Aktivierung als unbearbeitet

#### Scenario: Nur eine Datei gespeichert

- **WHEN** eine Datei gespeichert ist, das Schreiben der anderen aber scheitert
- **THEN** meldet die Seite, welche Angaben gespeichert sind und welche nicht, und lädt neu

#### Scenario: Erneut speichern nach ungeklärtem Ausgang

- **GIVEN** ein Write blieb unbestätigt
- **WHEN** der Redakteur erneut speichert
- **THEN** liest die Seite beide Dateien zuerst frisch

### Requirement: Konflikte über beide Dateien gemeinsam bestätigen

Liegt in einer der beiden Dateien ein Konflikt vor, MUST die Aktion „Abgleich bestätigen“ heißen und die abweichenden Felder je Datei zeigen. Sie MUST erst nach einer Entscheidung für jedes Feld ausführbar sein. Gegen einen fremden Wert von `chatbotType` MUST NOT der Server die Entscheidung „Meine Änderung“ annehmen.

#### Scenario: Fremder Wert im Konflikt

- **GIVEN** jemand hat `chatbotType` nach dem Laden auf `other` gesetzt
- **WHEN** der Redakteur den Konflikt auflöst
- **THEN** ist für den Schalter nur „Stand im Mainserver“ wählbar
- **AND** lehnt der Server einen Request mit „Meine Änderung“ für diesen Schalter ab

### Requirement: Schalter „Chatbot nutzen“

Die App unterstützt nur viind. Die Seite MUST statt einer Anbieter-Auswahl den Schalter „Chatbot nutzen“ zeigen. Einschalten MUST über das Feld `chatbotType` den Save-Befehl `{ set: 'viind' }` senden und `settings.chatbotType` auf `viind` setzen. Ausschalten MUST `{ remove: true }` senden, den Schlüssel entfernen und `viind-chatbotSettings` unverändert lassen. Ein nackter String oder `null` als Save-Befehl MUST mit `invalid` ohne Write abgelehnt werden. Fehlend, `null` und leer MUST als aus gelten. Bei aus MUST die Seite die Felder ausblenden; Einschalten im Formular MUST sie sofort zeigen. Einen anderen Bestandswert MUST sie schreibgeschützt zeigen; der Server MUST NOT ihn ändern.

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

Die Seite MUST Adresse, Pfad, Kundenkennung, Name, Platzhalter und Startnachricht als Texte und „Avatar anzeigen“ als Schalter anbieten. Fehlt ein Wert, MUST das Feld zeigen, was die App macht, und der Hilfetext MUST es sagen („Ohne Angabe gilt: …“); die Seite MUST NOT den Wert automatisch schreiben (Carsten, 14.12.2026). Ein Badge „Nicht festgelegt“ MUST NOT erscheinen. „Festlegung entfernen“ MUST genau bei gesetztem Pfad, Namen, Platzhalter und gesetzter Startnachricht erscheinen.

#### Scenario: Avatar ohne Angabe

- **GIVEN** `showAvatar` fehlt
- **WHEN** der Redakteur den Reiter „Darstellung“ öffnet
- **THEN** ist der Schalter an und der Hilfetext beginnt mit „Ohne Angabe gilt:“
- **AND** gibt es keinen Zurücksetzen-Button

#### Scenario: Festlegung entfernen beim Platzhalter

- **GIVEN** `inputHint` ist gesetzt
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** entfernt der Abgleich `inputHint` und die App zeigt „Nachricht eingeben...“

### Requirement: Sichere Adresse in der öffentlichen Chatbot-Datei

Client und Server MUST ein geändertes, nicht leeres `socketUrl` als absolute HTTPS- oder WSS-Adresse ohne Zugangsdaten, Query oder Fragment validieren. Eine unzulässige Adresse MUST der Server mit `invalid` ohne Write ablehnen. Andere Texte MUST optional bleiben. Texte MUST getrimmt werden. Ein leerer Text MUST den Schlüssel entfernen. Unveränderte Adressen MUST bei Änderungen anderer Felder erhalten bleiben.

#### Scenario: Unsichere Adresse

- **WHEN** ein Request eine nicht absolute Adresse, ein anderes Protokoll, Zugangsdaten, eine Query oder ein Fragment in `socketUrl` setzt
- **THEN** antwortet der Server mit `invalid` und schreibt keines der Dokumente

#### Scenario: Einschalten ohne Kundenkennung

- **GIVEN** der Chatbot ist aus, `viind-chatbotSettings` passt und `customerId` fehlt im Bestand
- **WHEN** der Redakteur einschaltet, nur die Adresse einträgt und speichert
- **THEN** zeigt kein Feld einen Fehler und der Abgleich speichert
- **AND** `customerId` bleibt fehlend

#### Scenario: Adresse geleert

- **GIVEN** `socketUrl` ist gesetzt
- **WHEN** der Redakteur die Adresse leert und speichert
- **THEN** entfernt der Abgleich `socketUrl` ohne Feldfehler

### Requirement: Speichern nur bei Änderung

Ohne ungespeicherte Änderung MUST die Speicherleiste „Alle Änderungen gespeichert“ zeigen und MUST NOT einen Button „Einstellungen speichern“ anbieten. Es MUST kein Write ohne Änderung erfolgen.

#### Scenario: Seite ohne Änderung

- **WHEN** der Redakteur die Seite öffnet und nichts ändert
- **THEN** zeigt die Leiste „Alle Änderungen gespeichert“ ohne Button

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

Die Variante von `viind-chatbotSettings` MUST der Server nach `add-app-configuration-module-contract`, Entscheidung 11 („Variante je Dokument“), selbst bestimmen. Ohne passende Variante MUST die Seite die Felder der Chatbot-Datei schreibgeschützt zeigen und der Server MUST Änderungen mit `rejected`, Grund `documentRangeMismatch`, ablehnen. Einschalten MUST nur mit passender Datei möglich sein; Ausschalten MUST immer möglich bleiben.

#### Scenario: Gleiche Grenzen

- **GIVEN** beide Dateien haben Varianten ab 5.0.0
- **WHEN** der Redakteur „App 5.0.0 und neuer“ wählt und die Adresse ändert
- **THEN** schreibt der Abgleich genau diese beiden Varianten

#### Scenario: Abweichende Grenzen

- **GIVEN** `globalSettings` hat eine Variante ab 5.0.0, `viind-chatbotSettings` nur eine ab 4.3.0
- **WHEN** der Redakteur „App 5.0.0 und neuer“ wählt
- **THEN** sind die Felder der Chatbot-Datei schreibgeschützt mit „Diese Einstellungen gelten für andere App-Versionen als die gewählte.“
- **AND** ist Einschalten nicht möglich

#### Scenario: Unversionierte Chatbot-Datei

- **GIVEN** `viind-chatbotSettings` gibt es nur als Variante ohne Version
- **WHEN** der Redakteur die neueste Variante von `globalSettings` wählt
- **THEN** sind die Felder bearbeitbar mit dem Hinweis „Gilt für alle App-Versionen.“

#### Scenario: Ausschalten ohne passende Datei

- **GIVEN** `settings.chatbotType` ist `viind` und es gibt keine passende Chatbot-Variante
- **WHEN** der Redakteur „Chatbot nutzen“ ausschaltet und speichert
- **THEN** entfernt der Abgleich `settings.chatbotType`
