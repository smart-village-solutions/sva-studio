## ADDED Requirements

### Requirement: Seite „Suchen & Filtern“ in einem eigenen Plugin

Das Studio MUST die Seite `/app-configuration/search` mit dem Seitenleisten-Eintrag „Suchen & Filtern“ unter „App“ und der Karte „Suche in der App“ bereitstellen. Die Seite MUST zu einem eigenen Plugin gehören. Lesen MUST das Leserecht dieses Plugins und ein aktives Plugin erfordern, Speichern zusätzlich sein Schreibrecht, nach `add-app-configuration-module-contract`. Rechte des Studio-Plugins `search` MUST NOT genügen.

#### Scenario: Aus der Seitenleiste zu Suchen & Filtern

- **GIVEN** ein Nutzer mit dem Leserecht des Plugins
- **WHEN** er unter „App“ den Eintrag „Suchen & Filtern“ wählt
- **THEN** öffnet sich die Seite mit der Karte „Suche in der App“

#### Scenario: Nur Rechte der Inhaltssuche

- **GIVEN** ein Nutzer hat Rechte des Studio-Plugins `search`, aber nicht das Leserecht des Plugins
- **WHEN** er `/app-configuration/search` aufruft
- **THEN** wird der Aufruf verweigert

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Plugin ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen

### Requirement: Suche ein- und ausschalten

Der Schalter „Suche anbieten“ MUST `settings.search` als Objekt-Schalter nach `add-app-configuration-module-contract` bearbeiten. Ausschalten MUST `false` schreiben. Das Studio MUST NOT einen weiteren Pfad für „aus“ schreiben.

#### Scenario: Suche ausschalten

- **GIVEN** `settings.search` enthält nur `minSearchLength`
- **WHEN** der Redakteur „Suche anbieten“ ausschaltet, den Dialog bestätigt und speichert
- **THEN** steht in der Datei `settings.search: false`

#### Scenario: Erstmals einschalten

- **GIVEN** `settings.search` fehlt
- **WHEN** der Redakteur „Suche anbieten“ einschaltet und speichert
- **THEN** steht in der Datei `settings.search: {}`

### Requirement: Mindestlänge und durchsuchte Inhalte

Die Seite MUST `minSearchLength` als ganze Zahl und `filter` als Mehrfachauswahl aus `news_item`, `event_record`, `point_of_interest`, `tour` und `generic_item` anbieten. Eine leere Auswahl MUST `invalid` ergeben. Die Auswahl MUST als Menge verglichen werden. Unbekannte Werte im Bestand MUST erhalten bleiben. Fehlt `filter`, MUST die Seite die Standardauswahl der gewählten App-Version anzeigen. Ändert der Redakteur diese Auswahl, MUST nur die für diese Variante geltende Auswahl gespeichert werden. In Varianten ausschließlich vor 5.0.0 MUST ein fehlendes `generic_item` dabei fehlen bleiben.

#### Scenario: Ohne Angabe

- **GIVEN** `settings.search.minSearchLength` fehlt
- **WHEN** der Redakteur die Seite öffnet
- **THEN** zeigt das Feld 3 Zeichen mit dem Hilfetext „Ohne Angabe gilt: 3 Zeichen.“
- **AND** führt Speichern ohne Änderung zu keinem Write

#### Scenario: Keine Inhaltsart gewählt

- **WHEN** ein Save `filter` als leere Liste setzt
- **THEN** antwortet der Server mit `invalid` und schreibt nichts

#### Scenario: Standard-Inhaltsarten in einer älteren Variante anpassen

- **GIVEN** `filter` fehlt und die Variante gilt ausschließlich vor App 5.0.0
- **WHEN** der Redakteur „Touren“ abwählt und speichert
- **THEN** enthält `filter` nur Nachrichten, Veranstaltungen und Orte

#### Scenario: Nur umsortiert

- **GIVEN** `settings.search.filter` ist `["tour", "news_item"]`
- **WHEN** ein Save `["news_item", "tour"]` sendet
- **THEN** gibt es keine Änderung und keinen Write

#### Scenario: Unbekannte Inhaltsart im Bestand

- **GIVEN** `settings.search.filter` enthält `external_data`
- **WHEN** der Redakteur „Touren“ abwählt und speichert
- **THEN** bleibt `external_data` in der Liste erhalten

### Requirement: Texte und Überschriften der Ergebnisse

Die Seite MUST `placeholder`, `pleaseSearch` und `noResults` als Texte anbieten. Die in der gewählten Variante bearbeitbaren Überschriften unter `texts.recordTypes` MUST zusammen geschrieben werden. Fehlende bearbeitbare Überschriften MUST das Studio mit dem App-Standard füllen. Andere Bestandswerte und ein fehlendes `genericItem` in Varianten ausschließlich vor App 5.0.0 MUST unverändert bleiben. Entfernen MUST nur für `recordTypes` als Ganzes möglich sein, sofern alle enthaltenen Schlüssel in der Variante bearbeitbar sind. Enthält das Objekt andere Schlüssel, MUST die Seite den Reset sperren und den Grund nennen. Der Server MUST einen solchen Request nach dem Abgleich mit `invalid` ohne Write ablehnen. Andere Änderungen MUST diese Schlüssel erhalten.

#### Scenario: Eine Überschrift ändern

- **GIVEN** die Variante gilt ab 5.0.0 und `texts.recordTypes` fehlt
- **WHEN** der Redakteur die Überschrift für Orte in „Sehenswertes“ ändert und speichert
- **THEN** enthält `texts.recordTypes` alle fünf Schlüssel, `pointOfInterest` mit „Sehenswertes“ und die übrigen mit den Standardtexten der App

#### Scenario: Überschrift in Variante vor 5.0.0

- **GIVEN** die Variante endet vor 5.0.0 und `texts.recordTypes` fehlt
- **WHEN** der Redakteur die Überschrift für Orte ändert und speichert
- **THEN** enthält `texts.recordTypes` die vier übrigen Schlüssel und kein `genericItem`

#### Scenario: Ergebnisüberschriften mit weiteren Bestandswerten

- **GIVEN** `recordTypes` enthält in einer Variante ausschließlich vor App 5.0.0 einen gespeicherten `genericItem` oder einen unbekannten Schlüssel
- **WHEN** ein Request die Gruppe zurücksetzen will
- **THEN** antwortet der Server mit `invalid` und erhält die Gruppe
- **AND** lässt eine Änderung einer bearbeitbaren Überschrift diese Schlüssel unverändert

### Requirement: Wirkung je App-Version

Die Felder MUST ab App 4.1.2 gelten, der Wert `generic_item` und der Schlüssel `genericItem` ab 5.0.0, mit Verhalten nach `add-app-configuration-module-contract`. Hilfetexte MUST nur Standards nennen, die für die gewählte Variante stimmen. Die Seite MUST den Versionswähler aus `add-app-version-selection` für `globalSettings` zeigen.

#### Scenario: Variante vor App 5.0.0

- **GIVEN** die Variante gilt „ab 4.2.0 und vor 5.0.0“
- **WHEN** der Redakteur „Durchsuchte Inhalte“ ohne Angabe ansieht
- **THEN** nennt der Hilfetext Nachrichten, Veranstaltungen, Orte und Touren, aber nicht „Weitere Inhalte“

### Requirement: Andere Pfade bleiben unverändert

Das Studio MUST nur die Pfade der Karte „Suche in der App“ über den gemeinsamen Abgleich ändern. `search.*` an der Wurzel, `texts.abort`, `texts.recordsTypes`, `categories`, `filter.*` und `sections.listTypes.*` MUST unverändert bleiben.

#### Scenario: Wurzel-Suche bleibt erhalten

- **GIVEN** `globalSettings` enthält `search.minSearchLength` an der Wurzel
- **WHEN** der Redakteur die Mindestlänge ändert und speichert
- **THEN** ändert sich nur `settings.search.minSearchLength`
