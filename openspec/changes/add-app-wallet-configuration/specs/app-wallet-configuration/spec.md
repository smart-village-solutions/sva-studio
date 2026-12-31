## ADDED Requirements

### Requirement: Seite „Wallet“ unter App › Module

Das Studio MUST die Detailseite `/app-configuration/modules/wallet` bereitstellen, erreichbar über die Kachel „Wallet“ der Modul-Übersicht, als ein Bereich ohne Reiter. Die Seite MUST zu einem eigenen Plugin gehören. Lesen MUST das Leserecht dieses Plugins und ein aktives Plugin erfordern, Speichern zusätzlich sein Schreibrecht, nach `add-app-configuration-module-contract`, auch bei direkten API-Aufrufen.

#### Scenario: Von der Übersicht zur Wallet

- **GIVEN** ein Nutzer mit dem Leserecht des Wallet-Plugins öffnet „App“ › „Module“
- **WHEN** er die Kachel „Wallet“ wählt
- **THEN** öffnet sich die Seite „Wallet“ mit den Feldern der Startseite und ohne Reiter

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Wallet-Plugin ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht das Schreibrecht des Wallet-Plugins
- **WHEN** er die Seite öffnet
- **THEN** sind alle Felder ausgegraut und es gibt kein Speichern

### Requirement: Felder der Wallet-Startseite

Die Seite MUST `settings.wallet.title`, `.description`, `.buttonText`, `.infoText`, `.infoIcon`, `.homeIcon`, `.iconColor` und `.homeIconBackgroundColor` in `globalSettings` als Textfelder anbieten; `infoText` MUST HTML aufnehmen. Fehlt ein Wert, MUST das Feld den App-Standard zeigen und der Hilfetext ihn nennen. Mit gesetztem Wert MUST „Festlegung entfernen“ den Schlüssel löschen. Das Studio MUST NOT beim Laden schreiben.

#### Scenario: Symbol ohne Angabe

- **GIVEN** `settings.wallet.homeIcon` fehlt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt das Feld `wallet` und der Hilfetext „Ohne Angabe gilt: wallet“

#### Scenario: Hinweistext ohne Angabe

- **GIVEN** `settings.wallet.infoText` fehlt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt das Feld den Datenschutzhinweis der App mit der Überschrift „Wichtiger Hinweis zum Datenschutz“ (`texts.js` Z. 2264–2265)

#### Scenario: Festlegung entfernen

- **GIVEN** `settings.wallet.title` ist gesetzt
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** fehlt `settings.wallet.title` in der Datei und das Feld zeigt „Deine digitalen Karten“

#### Scenario: Speichern ohne Änderung

- **GIVEN** `settings.wallet.infoText` fehlt
- **WHEN** der Redakteur nur `buttonText` ändert und speichert
- **THEN** fehlt `settings.wallet.infoText` weiterhin in der Datei

### Requirement: Hinweistext vor dem Speichern bereinigen

Der Client MUST für geänderten Hinweistext eine sichere Vorschau verwenden. Der Server MUST einen geänderten, nicht leeren `infoText` nach dem Konfliktabgleich mit der bestehenden Regel `sanitizeRichTextHtml` aus `@sva/core/rich-text-html` bereinigen und nur das bereinigte Ergebnis speichern. Die Seite MUST das Ergebnis nach dem Speichern anzeigen. Ergibt eine nicht leere Eingabe keinen darstellbaren Inhalt, MUST der Server mit `invalid` ohne Write antworten. Unverändertes Bestands-HTML MUST bei Änderungen anderer Felder bytegleich bleiben.

#### Scenario: Hinweistext enthält eingebettete Webinhalte

- **WHEN** der Redakteur einen Absatz mit zulässigem Text und einem Iframe speichert
- **THEN** enthält das gespeicherte und angezeigte Ergebnis den Absatz ohne den Iframe

#### Scenario: Bereinigung entfernt den gesamten eingegebenen Inhalt

- **WHEN** der Redakteur ausschließlich nicht erlaubtes Markup ohne darstellbaren Inhalt speichert
- **THEN** zeigt die Seite einen Feldfehler und der Server schreibt nichts

### Requirement: Geleerte Felder und `null`

Ein geleertes Textfeld MUST den Schlüssel entfernen; dann gilt der App-Standard (Carsten, 14.12.2026). Bei `null` MUST das Feld leer bleiben, beim Symbolhintergrund die helle Primärfarbe der App zeigen (`WalletHeader.tsx` Z. 28). Ein unverändertes Feld mit `null` MUST NOT geschrieben werden; `null` bleibt erhalten, bis der Redakteur das Feld ändert oder leert (`add-app-configuration-module-contract`, Entscheidung 6).

#### Scenario: Textfeld geleert

- **GIVEN** `settings.wallet.buttonText` ist gesetzt
- **WHEN** der Redakteur das Feld leert und speichert
- **THEN** fehlt `settings.wallet.buttonText` in der Datei und das Feld zeigt „Karte Hinzufügen“

#### Scenario: Symbolhintergrund ist `null`

- **GIVEN** `settings.wallet.homeIconBackgroundColor` ist `null`
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt das Feld die helle Primärfarbe der App als Standard

#### Scenario: `null` bleibt beim Speichern anderer Felder

- **GIVEN** `settings.wallet.description` ist `null`
- **WHEN** der Redakteur nur `title` ändert und speichert
- **THEN** bleibt `settings.wallet.description` `null`

### Requirement: Andere Schlüssel bleiben erhalten

Die Seite MUST nur die Felder aus dem Feldregister Wallet ändern. `settings.wallet.bonus` und unbekannte Schlüssel MUST erhalten bleiben.

#### Scenario: Bonus-Bild bleibt

- **GIVEN** `settings.wallet.bonus.imageUrl` ist gesetzt
- **WHEN** der Redakteur `settings.wallet.title` ändert und speichert
- **THEN** bleibt `settings.wallet.bonus.imageUrl` unverändert

### Requirement: Wirkung je App-Version

Die Seite MUST den Versionswähler aus `add-app-version-selection` für `globalSettings` zeigen. Alle Felder MUST die Mindest-App-Version 4.3.0 nach `add-app-configuration-module-contract` einhalten.

#### Scenario: Variante vor 4.3.0

- **GIVEN** die gewählte Variante gilt nur für Apps vor 4.3.0
- **WHEN** ein Save `settings.wallet.title` setzt
- **THEN** antwortet der Server mit `rejected`, Grund `belowMinAppVersion`, und schreibt nichts
