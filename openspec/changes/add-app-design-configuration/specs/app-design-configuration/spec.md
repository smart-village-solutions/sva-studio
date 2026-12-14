## ADDED Requirements

### Requirement: Seite „Design“ in einem eigenen Plugin

Das Studio MUST die Seite `/app-configuration/design` mit dem Seitenleisten-Eintrag „Design“ unter „App“ und den Reitern „Kacheln“, „Überschriften“, „Bilder“ und „Icons“ bereitstellen. Die Seite MUST zu einem eigenen Plugin gehören. Lesen MUST das Leserecht dieses Plugins und ein aktives Plugin erfordern, Speichern zusätzlich sein Schreibrecht. Der Server MUST das auch bei direkten API-Aufrufen prüfen.

#### Scenario: Aus der Seitenleiste zu Design

- **GIVEN** ein Nutzer mit dem Leserecht des Design-Plugins
- **WHEN** er unter „App“ den Eintrag „Design“ wählt
- **THEN** öffnet sich die Seite „Design“ mit den Reitern „Kacheln“, „Überschriften“, „Bilder“ und „Icons“

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Design-Plugin ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen

#### Scenario: Lesen ohne Schreibrecht

- **GIVEN** ein Nutzer hat das Leserecht, aber nicht das Schreibrecht des Design-Plugins
- **WHEN** er die Seite öffnet
- **THEN** sind alle Felder ausgegraut und es gibt kein Speichern

### Requirement: Zeilen für Kacheltitel zieht um

Das Feld „Zeilen für Kacheltitel“ (`appDesignSystem.serviceTiles.numberOfLines`) MUST nur noch auf der Seite „Design“ erscheinen und MUST dem Design-Plugin gehören. Es MUST ganze Zahlen von 1 bis 5 annehmen.

#### Scenario: Feld nur noch auf Design

- **WHEN** ein Nutzer „App-Konfiguration“ öffnet
- **THEN** sieht er dort nicht mehr „Zeilen für Kacheltitel“

#### Scenario: Zu viele Zeilen

- **WHEN** ein Save „Zeilen für Kacheltitel“ auf 7 setzt
- **THEN** antwortet der Server mit `invalid` und schreibt nichts

### Requirement: Werte ohne Angabe

Fehlt ein Wert in der Datei, MUST das Feld den App-Standard zeigen (Kacheltitel 3 Zeilen, Kachelgröße 1, flache Überschriften an, Großbuchstaben aus, Bildformat 2:1, Punkte aus, Pfeile aus, Bilderwechsel 4 Sekunden, Pause-Schalter aus, Größe 25, rechts, unten). Das Studio MUST NOT beim Laden schreiben und MUST NOT einen Wert schreiben, den niemand geändert hat. Fehlend und gesetzt MUST technisch unterscheidbar bleiben. Zahl- und Auswahlfelder mit gesetztem Wert MUST den Button „Festlegung entfernen“ anbieten, der den Schlüssel entfernt; Schalter MUST NOT ihn haben.

#### Scenario: Festlegung entfernen

- **GIVEN** `imageAspectRatio` ist gesetzt
- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** fehlt `imageAspectRatio` in der Datei und das Feld zeigt 2:1

#### Scenario: Speichern ohne Änderung

- **GIVEN** `settings.flat` fehlt in der Datei
- **WHEN** der Redakteur die Seite öffnet und eine andere Einstellung ändert und speichert
- **THEN** fehlt `settings.flat` weiterhin in der Datei

### Requirement: Eingaben auf der Seite Design

Die Größe der Bildkacheln MUST eine Zahl größer 0 sein. Das Bildformat MUST aus zwei ganzen Zahlen ab 1 bestehen und als „Breite:Höhe“ gespeichert werden. Der Bilderwechsel MUST in ganzen Sekunden ab 0 eingegeben und in Millisekunden gespeichert werden. Die Position des Pause-Schalters MUST waagerecht `left` oder `right` und senkrecht `top` oder `bottom` sein, seine Größe eine ganze Zahl ab 1.

#### Scenario: Bildformat speichern

- **WHEN** der Redakteur Breite 16 und Höhe 9 einträgt und speichert
- **THEN** steht in der Datei `imageAspectRatio: "16:9"`

#### Scenario: Bilderwechsel in Sekunden

- **WHEN** der Redakteur beim Bilderwechsel 6 einträgt und speichert
- **THEN** steht in der Datei `settings.sliderSettings.autoplayInterval: 6000`

#### Scenario: Hinweise an den Feldern

- **WHEN** der Redakteur die Reiter „Kacheln“ und „Bilder“ öffnet
- **THEN** zeigt die Kachelgröße „Wirkt nur auf Kacheln mit Bild.“ und das Bildformat „Wirkt nach dem Neustart der App.“

### Requirement: Andere Schlüssel bleiben erhalten

Beim Speichern MUST das Studio nur die Pfade dieser Seite ändern. Alle anderen Schlüssel unter `appDesignSystem` und `settings`, auch Dark-Mode-Werte und Bestand unter `settings.serviceTiles`, MUST unverändert bleiben.

#### Scenario: Farben bleiben

- **GIVEN** `appDesignSystem.serviceTiles.fontStyle` enthält eine Farbe
- **WHEN** der Redakteur „Zeilen für Kacheltitel“ ändert und speichert
- **THEN** steht die Farbe unverändert in der Datei

### Requirement: Icon-Set der App

Der Reiter „Icons“ MUST das Feld „Icon-Set der App“ (`settings.iconFamilies`) mit den Werten „Tabler“ (`tabler`) und „Font Awesome 6“ (`fontawesome6`) anbieten und die Wahl als Zeichenkette speichern; andere neue Werte MUST der Server mit `invalid` ablehnen. Ohne Angabe MUST das Feld den App-Standard „Tabler, ersatzweise Ionicons“ zeigen. Ein anderer Wert oder eine Liste im Bestand MUST als Text angezeigt werden und beim Speichern anderer Änderungen erhalten bleiben.

#### Scenario: Font Awesome 6 wählen

- **GIVEN** `settings.iconFamilies` fehlt
- **WHEN** der Redakteur „Font Awesome 6“ wählt und speichert
- **THEN** steht `settings.iconFamilies: "fontawesome6"` in der Datei

#### Scenario: Liste im Bestand

- **GIVEN** `settings.iconFamilies` ist `["tabler", "ionicons"]`
- **WHEN** der Redakteur im Reiter „Bilder“ etwas ändert und speichert
- **THEN** bleibt `settings.iconFamilies` unverändert

### Requirement: Wirkung je App-Version

Die Seite MUST den Versionswähler aus `add-app-version-selection` für `globalSettings` zeigen. Felder MUST die Mindest-App-Version nach `add-app-configuration-module-contract` einhalten und darunter „Wirkt erst ab App {{Version}}.“ zeigen.

#### Scenario: Punkte vor App 5.0.0

- **GIVEN** die gewählte Variante gilt nur für Apps vor 5.0.0
- **WHEN** ein Save „Punkte unter Bildergalerien“ setzt
- **THEN** antwortet der Server mit `rejected`, Grund `belowMinAppVersion`, und schreibt nichts
