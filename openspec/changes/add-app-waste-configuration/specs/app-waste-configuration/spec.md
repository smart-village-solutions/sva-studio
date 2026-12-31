## ADDED Requirements

### Requirement: Seite „Abfall“ unter App › Module

Das Studio MUST die Seite `/app-configuration/modules/waste` mit den Reitern „Adresssuche“, „Ansicht“ und „Texte“ bereitstellen. Lesen MUST das aktive Plugin `waste-management` und `waste-management.appConfiguration.read` erfordern, Speichern zusätzlich `waste-management.appConfiguration.update`. Andere Rechte des Plugins MUST NOT Zugriff geben. Rechte, Navigation und Feldzustände gelten nach `add-app-configuration-module-contract`.

#### Scenario: Von der Übersicht zu Abfall

- **GIVEN** ein Nutzer mit `waste-management.appConfiguration.read`
- **WHEN** er unter „App“ › „Module“ die Kachel „Abfall“ wählt
- **THEN** öffnet sich die Seite „Abfall“ mit den Reitern „Adresssuche“, „Ansicht“ und „Texte“

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht `waste-management.appConfiguration.update`
- **WHEN** er die Seite öffnet
- **THEN** sind alle Felder schreibgeschützt und es gibt kein Speichern

#### Scenario: Recht des Abfallkalenders reicht nicht

- **GIVEN** ein Nutzer hat `waste-management.settings.manage`, aber nicht `waste-management.appConfiguration.read`
- **WHEN** er `/app-configuration/modules/waste` aufruft
- **THEN** wird die Seite nicht angezeigt und die Kachel „Abfall“ fehlt

### Requirement: Nur die Felder des Registers ändern

Die Seite MUST nur die Felder aus dem Feldregister Abfall (`design.md`) unter `settings.wasteAddresses` ändern. `hasHeaderSearchBarOption`, `texts.hintCityAndStreet`, Pfade ohne Verbraucher in der App und unbekannte Schlüssel MUST erhalten bleiben. Die Seite MUST `wasteTypes` weder lesen noch schreiben.

#### Scenario: Nachbarn bleiben erhalten

- **GIVEN** `settings.wasteAddresses.texts` enthält `hintCityAndStreet` und `notifications`
- **WHEN** der Redakteur `texts.street` ändert und speichert
- **THEN** bleiben `hintCityAndStreet` und `notifications` unverändert

#### Scenario: Abfallarten unberührt

- **WHEN** der Redakteur Änderungen auf der Seite speichert
- **THEN** bleibt die App-Datei `wasteTypes` unverändert

### Requirement: Adresssuche

Der Reiter „Adresssuche“ MUST Schalter für `twoStep` und `isInputAutoFocus` sowie Zahlenfelder für `minSearchLength`, `minSearchLengthTwoStep`, `streetCount` und `cityCount` anbieten. Der Hilfetext von `streetCount` und `cityCount` MUST nennen, dass sie bei eingeschaltetem `isInputAutoFocus` nicht wirken.

#### Scenario: Anzahl der Straßenvorschläge

- **WHEN** der Redakteur `streetCount` auf 8 setzt und speichert
- **THEN** steht in der Datei `settings.wasteAddresses.streetCount: 8`

### Requirement: Zahlenfelder der Adresssuche

Der Client und der Server MUST bei Änderungen ganzzahlige Mindestlängen ab 0 und ganzzahlige Trefferzahlen ab 1 zulassen. Aktiviert eine Änderung von `twoStep` oder `isInputAutoFocus` eine bislang unwirksame Trefferzahl von `0` oder `null`, MUST der Server den Request nach dem Abgleich mit `invalid` für das betreffende Feld ablehnen, sofern die gewählte Variante die Mindest-App-Version dieser Trefferzahl einschließt. Ein Feld, dessen Mindestversion außerhalb des Bereichs liegt, MUST diese Änderung nicht blockieren. Andere Änderungen MUST solche Bestandswerte erhalten. Ist ein Zahlenwert `null`, MUST das Feld `0` zeigen, wie die App. Ein gesetzter Zahlenwert MUST über „Festlegung entfernen“ entfernt werden können.

#### Scenario: Null als Zahl

- **WHEN** der Redakteur `minSearchLength` auf 0 setzt
- **THEN** zeigt das Feld keinen Fehler und „Einstellungen speichern“ erscheint

#### Scenario: Straßenauswahl ohne Vorschläge

- **GIVEN** die Straßenauswahl nutzt `streetCount` ohne Autofokus
- **WHEN** ein Request `streetCount: 0` setzt
- **THEN** antwortet der Server mit `invalid` für die Straßenvorschläge und schreibt nichts

#### Scenario: Zweistufige Suche mit blockierter Ortsauswahl

- **GIVEN** `cityCount` ist im Bestand 0, der Autofokus ist aus und die Variante schließt App 4.1.0 oder neuer ein
- **WHEN** der Redakteur die zweistufige Suche aktiviert
- **THEN** verlangt die Seite eine positive Trefferzahl oder das Entfernen der Festlegung
- **AND** lehnt der Server einen Save ohne eine dieser Korrekturen ab

#### Scenario: Alte App wertet die blockierte Ortsanzahl noch nicht aus

- **GIVEN** die Variante endet vor App 4.1.0 und `cityCount` ist im Bestand 0
- **WHEN** der Redakteur die zweistufige Suche aktiviert
- **THEN** speichert der Server die Änderung und lässt `cityCount` unverändert

#### Scenario: Zahl mit null

- **GIVEN** `settings.wasteAddresses.streetCount` ist `null`
- **WHEN** der Redakteur den Reiter „Adresssuche“ öffnet
- **THEN** zeigt das Feld `0`
- **AND** wird beim Öffnen nichts geschrieben

#### Scenario: Festlegung entfernen bei einer Zahl

- **GIVEN** `settings.wasteAddresses.cityCount` ist 8
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** fehlt `cityCount` in der Datei und der Hilfetext sagt „Ohne Angabe gilt: 5“

### Requirement: Ansicht

Der Reiter „Ansicht“ MUST Schalter für `hasCalendar` („Kalenderansicht“) und `hasExport` („Kalender exportieren“) anbieten. Ohne Angabe MUST beide auf „an“ stehen, wie in der App.

#### Scenario: Kalenderansicht ohne Angabe

- **GIVEN** `settings.wasteAddresses.hasCalendar` fehlt
- **WHEN** der Redakteur den Reiter „Ansicht“ öffnet
- **THEN** steht „Kalenderansicht“ auf „an“ und der Hilfetext sagt „Ohne Angabe gilt: an.“
- **AND** wird beim Öffnen nichts geschrieben

#### Scenario: Schalter mit null

- **GIVEN** `settings.wasteAddresses.hasExport` ist `null`
- **WHEN** der Redakteur den Reiter „Ansicht“ öffnet
- **THEN** steht „Kalender exportieren“ auf „aus“

### Requirement: Texte

Der Reiter „Texte“ MUST Textfelder für `texts.hintStreet`, `texts.street`, `texts.location` und `texts.myLocation` anbieten. Fehlt ein Text, MUST der Hilfetext den App-Text aus `design.md` nennen. Ist ein Text `null`, MUST das Feld leer sein, wie die App. Ein geleertes Textfeld MUST den Schlüssel entfernen. Der Hilfetext von `texts.hintStreet` MUST nennen, dass die App ihn nur ohne `twoStep` zeigt.

#### Scenario: Text ohne Angabe

- **GIVEN** `settings.wasteAddresses.texts.myLocation` fehlt
- **WHEN** der Redakteur den Reiter „Texte“ öffnet
- **THEN** sagt der Hilfetext „Ohne Angabe gilt: Meine Straße“

#### Scenario: Text leeren

- **GIVEN** `settings.wasteAddresses.texts.street` ist „Straßenname“
- **WHEN** der Redakteur das Feld leert und speichert
- **THEN** fehlt `texts.street` in der Datei und die App zeigt „Straße“

#### Scenario: Text mit null

- **GIVEN** `settings.wasteAddresses.texts.location` ist `null`
- **WHEN** der Redakteur den Reiter „Texte“ öffnet
- **THEN** ist das Feld leer, wie in der App

### Requirement: Ein Speichern für die ganze Seite

Die Seite MUST Änderungen aus allen Reitern mit genau einem „Einstellungen speichern“ übernehmen. Beim Reiterwechsel MUST NOT eine ungespeicherte Änderung verloren gehen.

#### Scenario: Änderungen aus zwei Reitern

- **WHEN** der Redakteur im Reiter „Adresssuche“ und im Reiter „Texte“ je einen Wert ändert und einmal speichert
- **THEN** werden beide Änderungen in einem Write übernommen

### Requirement: Link zum Abfallkalender

Die Seite MUST einen Link zum Abfallkalender, Reiter „Abfallarten“, zeigen, wenn der Nutzer `waste-management.read` hat, sonst MUST NOT der Link erscheinen. Sie MUST NOT Abfallarten selbst anzeigen oder pflegen.

#### Scenario: Abfallarten pflegen

- **WHEN** der Redakteur den Link zum Abfallkalender wählt
- **THEN** öffnet sich der Abfallkalender im Reiter „Abfallarten“

#### Scenario: Kein Link ohne Leserecht

- **GIVEN** ein Nutzer hat `waste-management.appConfiguration.read`, aber nicht `waste-management.read`
- **WHEN** er die Seite öffnet
- **THEN** zeigt die Seite keinen Link zum Abfallkalender

### Requirement: Wirkung je App-Version

Die Seite MUST den Versionswähler aus `add-app-version-selection` zeigen. Für jedes Feld MUST die Mindest-App-Version aus dem Feldregister Abfall nach `add-app-configuration-module-contract` gelten.

#### Scenario: Kalenderansicht in einer älteren Variante

- **GIVEN** die gewählte Variante gilt für „App 3.0.0 bis vor 4.0.0“
- **WHEN** der Redakteur den Reiter „Ansicht“ öffnet
- **THEN** ist „Kalenderansicht“ schreibgeschützt mit dem Hinweis „Wirkt erst ab App 4.1.0.“
