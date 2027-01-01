# Change: Aufbau der App-Startseite im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, welche Abschnitte die Startseite der Smart Village App zeigt, in welcher Reihenfolge und mit wie vielen Einträgen ([#2187](https://github.com/smart-village-solutions/sva-studio/issues/2187), Reihenfolge 10/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Mit einer Standard-Startseite arbeiten. Kommunale Carousel-Varianten, Sonderwidgets und Altbestände separat prüfen.“

## What Changes

- **Lieferabschnitt 1c.** Reiter **Anwendungen → App → Seiten & Navigation → Startseite** mit Elementbibliothek, App-Vorschau und Eigenschaften nach dem [Fachkonzept](../../../docs/reference/app-seiten-und-navigation.md#8-startseite-als-visueller-editor). Die frühere Ortsangabe in #2187 vor Umsetzung nachführen.
  - Abschnitte der Startseite (`globalSettings.homeScreenConfig`) untereinander mit „Abschnitt anzeigen“, Reihenfolge und bei Nachrichten, Orte und Touren und Veranstaltungen der Anzahl (`queryVariables.limit`).
  - Überschrift und Button-Text bei Orten und Touren sowie Veranstaltungen lokal setzen und einzeln auf den gemeinsamen Standard zurücksetzen.
  - Im Standardaufbau steuern `sections.showNews`, `sections.showPointsOfInterestAndTours` und `sections.showEvents` die Sichtbarkeit. Ab App 4.3.0 kann die Redaktion den wirksamen Aufbau mit Vorschau und Bestätigung in eine eigene Abschnittsliste übernehmen. Eine normale Feldänderung erzeugt keine Liste.
- Eigenes Plugin mit eigenem Lese- und Schreibrecht, Planungskennung `app-home` (#2187 Z. 13).
- Gemeinsame Vorschauversion aus `add-app-version-selection`. Der Aufbau wird in der vorhandenen `globalSettings`-Variante gespeichert. Verknüpfte Quellen bleiben separat bearbeitbar.
- Unterstützte Abschnitte hinzufügen, verschieben, wiederholen und entfernen. Filter, Sortierung und Quellen je Abschnitt über Formular oder berechtigte JSON-Teilbäume pflegen. Beim Wechsel der Hauptnavigation die Wirkung auf Service und „Über die App“ anzeigen.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister, Rechte je Feld, Feldzustände, Mindest-App-Version, Listenfelder, fehlende Datei) sowie `add-app-version-selection` und den gemeinsamen Host-Vertrag aus `add-shared-app-configuration` voraus. `sections.showNews` (`add-app-news-configuration`) und `sections.showEvents`, `headlineEvents`, `buttonEvents` (`add-app-events-configuration`) sind dort der Startseite zugeordnet.

## Nicht-Ziele

- Keine unabhängigen mehrfachen Widget-Konfigurationen, keine ungeprüfte Simulation kommunaler Sonderwidgets und keine Zusicherung einer leeren veröffentlichten Startseite.
- Keine zweite Zuständigkeit für verlinkte Inhalte. Die Quelle bleibt über ihren zuständigen Editor oder einen bestätigten JSON-Bereich erreichbar.
- Überschrift und Button der Nachrichtenblöcke (`sections.categoriesNews`, `add-app-news-configuration`).
- Übrige `sections.*`-Texte anderer Bildschirme: bleiben erhalten.
- Prüfaufgabe „Abfallkalender auf der Startseite“ (#2180 Z. 44: „prüft später“).
- Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-home-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-home`), `packages/sva-mainserver` (Registereinträge, Abgleich), `apps/sva-studio-react/src/lib/app-configuration-sync.server.ts` (Rechte je Feld), `packages/routing` (gemeinsamer Einstieg, Reiterrechte), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Startseite, Registereinträge)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Navigation“ und Fachkonzept Abschnitt 8
- Referenzen: App `smart-village-app-app` @`4adebd72` (`src/screens/HomeScreen.js`, `src/components/HomeSection.tsx`, `src/components/DataListSection.tsx`)
