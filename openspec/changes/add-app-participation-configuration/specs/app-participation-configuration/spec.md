## ADDED Requirements

### Requirement: Seite „Beteiligungsprojekte“ in einem eigenen Plugin

Das Studio MUST die Detailseite `/app-configuration/modules/participation` mit den Reitern „Übersicht“ und „Kategorien“ bereitstellen. Die Seite MUST zu einem eigenen Plugin gehören; Rechte, Navigation und Zugriff je Dokument MUST nach `add-app-configuration-module-contract` gelten.

#### Scenario: Von der Modul-Übersicht zu den Beteiligungsprojekten

- **GIVEN** ein Nutzer mit dem Leserecht des Plugins öffnet „App“ › „Module“
- **WHEN** er „Beteiligungsprojekte“ wählt
- **THEN** öffnet sich die Seite mit den Reitern „Übersicht“ und „Kategorien“

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Plugin ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen

### Requirement: Nur freigegebene Schlüssel in participationProjectHome ändern

Die Seite MUST nur `showIntro`, `showFeatured`, `featuredTitle`, `featuredLimit`, `featuredOrder`, `showAllButton`, `allButtonTitle`, `categoryTitle` und `fallbackCategoryTitle` ändern. Alle anderen Schlüssel, auch `categoryOrder` und `hiddenCategoryIds`, und die Datei `participationProjectHomeCarousel` MUST unverändert bleiben.

#### Scenario: Listen- und Karussell-Felder bleiben

- **GIVEN** die Datei enthält `indexOrder`, `showCarousel` und `hiddenCategoryIds`
- **WHEN** der Redakteur `featuredTitle` ändert und speichert
- **THEN** bleiben `indexOrder`, `showCarousel` und `hiddenCategoryIds` unverändert

### Requirement: Fehlende participationProjectHome nicht anlegen

Fehlt `participationProjectHome` für die App, MUST die Seite den Hinweis nach `add-app-configuration-module-contract` ohne Felder zeigen. Das Studio MUST NOT die Datei anlegen.

#### Scenario: participationProjectHome fehlt

- **WHEN** ein Redakteur die Seite für eine App ohne `participationProjectHome` öffnet
- **THEN** sieht er den Hinweis, keine Felder und die Speicherleiste „Keine Änderungen“
- **AND** wird keine Datei angelegt

### Requirement: Werte ohne Angabe und null wie in der App

Fehlt ein Wert, MUST das Feld den App-Standard zeigen und MUST NOT ihn schreiben. Schalter MUST `null` als aus zeigen. `featuredOrder: null` MUST wie fehlend gelten. Ein geleertes Textfeld MUST den Schlüssel entfernen; dann gilt der App-Standard. „Festlegung entfernen“ MUST einen gesetzten `featuredLimit` entfernen.

#### Scenario: Schalter ohne Wert

- **GIVEN** `showFeatured` fehlt
- **WHEN** der Redakteur den Reiter „Übersicht“ öffnet und eine andere Einstellung speichert
- **THEN** steht „Besonders interessant“ auf an
- **AND** fehlt `showFeatured` weiterhin in der Datei

#### Scenario: Schalter mit null

- **GIVEN** `showAllButton` ist `null`
- **WHEN** der Redakteur den Reiter „Übersicht“ öffnet
- **THEN** steht der Schalter auf aus

#### Scenario: Anzahl entfernen

- **GIVEN** `featuredLimit` ist `5`
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** fehlt `featuredLimit` in der Datei und das Feld zeigt den App-Standard 3

### Requirement: Sortierung im Bereich „Besonders interessant“

`featuredOrder` MUST eine Auswahl aus `itemIndex`, `publicationDate`, `createdAt` und `updatedAt` sein, jeweils ohne Zusatz (aufsteigend) oder mit `_DESC`. Ein anderer Bestandswert MUST erhalten bleiben, bis der Redakteur ihn ausdrücklich ersetzt oder entfernt. Bei gesetztem `featuredOrder` MUST „Festlegung entfernen“ den Schlüssel entfernen. Ohne Angabe MUST die Seite die Standard-Sortierung `itemIndex` aufsteigend anzeigen.

#### Scenario: Unbekannter Bestandswert bleibt

- **GIVEN** `featuredOrder` ist `"priority_DESC"`
- **WHEN** der Redakteur `featuredTitle` ändert und speichert
- **THEN** bleibt `featuredOrder` `"priority_DESC"`

#### Scenario: Wert wählen

- **GIVEN** `featuredOrder` fehlt
- **WHEN** der Redakteur „`publicationDate_DESC`“ wählt und speichert
- **THEN** ist `featuredOrder` `"publicationDate_DESC"`

#### Scenario: Sortierung auf App-Standard zurücksetzen

- **GIVEN** `featuredOrder` hat einen gesetzten Wert, auch wenn dieser dem Studio unbekannt ist
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** entfernt der Server nur `featuredOrder` und die Seite zeigt die Standard-Sortierung `itemIndex` aufsteigend

### Requirement: Felder wirken erst ab App 5.0.0

Alle Felder MUST die Mindest-App-Version 5.0.0 haben (Vertrag, Entscheidung 7). Der Versionswähler MUST die Varianten von `participationProjectHome` listen.

#### Scenario: Ältere Variante

- **GIVEN** die gewählte Variante gilt für App-Versionen vor 5.0.0
- **WHEN** ein Save `featuredLimit` ändert
- **THEN** antwortet der Server mit `rejected` (`belowMinAppVersion`) und schreibt nichts
