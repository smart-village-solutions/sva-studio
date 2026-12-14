# Change: Aufbau der App-Startseite im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, welche Abschnitte die Startseite der Smart Village App zeigt, in welcher Reihenfolge und mit wie vielen Einträgen ([#2187](https://github.com/smart-village-solutions/sva-studio/issues/2187), Reihenfolge 10/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Mit einer Standard-Startseite arbeiten. Kommunale Carousel-Varianten, Sonderwidgets und Altbestände separat prüfen.“

## What Changes

- Neue Seite **Anwendungen → App → Module → Startseite** (`/app-configuration/modules/home`, #2187 Z. 13; #2180 Z. 33) nach der Figma-Seite **„App · Startseite“**, mit dem Reiter **Aufbau**:
  - Abschnitte der Startseite (`globalSettings.homeScreenConfig`) untereinander mit „Abschnitt anzeigen“, Reihenfolge und bei Nachrichten, Orte und Touren und Veranstaltungen der Anzahl (`queryVariables.limit`).
  - Überschrift und Button-Text bei Orte und Touren und Veranstaltungen.
  - Solange kein `homeScreenConfig` existiert: „Abschnitt anzeigen“ für Nachrichten, Orte und Touren und Veranstaltungen über `sections.showNews`, `sections.showPointsOfInterestAndTours`, `sections.showEvents`.
- Eigenes Plugin mit eigenem Lese- und Schreibrecht (#2187 Z. 15: „Eigenes Plugin gemäß Bedienzuschnitt.“). Planungskennung `app-home`, technische ID vor Umsetzung festlegen.
- Versionswähler „App-Version“ aus `add-app-version-selection`.
- Kachel „Startseite“ in der Modul-Übersicht.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister, Rechte je Feld, Feldzustände, Mindest-App-Version, Listenfelder, fehlende Datei) und `add-app-version-selection` voraus. Seitenaufbau wie `add-app-weather-configuration`. `sections.showNews` (`add-app-news-configuration`) und `sections.showEvents`, `headlineEvents`, `buttonEvents` (`add-app-events-configuration`) sind dort der Startseite zugeordnet.

## Nicht-Ziele

- Widgets und Bilder-Karussell folgen in einem eigenen Change (Carsten, 14.12.2026).
- Kommunale Karussells und Sonderwidgets (#2187 Z. 9: „separat prüfen“).
- Inhalte von Störer, Laufschrift, Service, Wichtig & Nützlich, Über die App und `homeList` sowie deren Überschriften.
- Abschnitte hinzufügen oder entfernen.
- Filter und Sortierung der Listenblöcke (`queryVariables.categoryIds`, `order*`, `onlyWithImage`), `publicJsonFile`, `categoriesNews`, `skipLastDivider`, `limitNews`, `limitEvents`, `limitPointsOfInterestAndTours`: bleiben erhalten.
- Überschrift und Button der Nachrichtenblöcke (`sections.categoriesNews`, `add-app-news-configuration`).
- Übrige `sections.*`-Texte anderer Bildschirme: bleiben erhalten.
- Prüfaufgabe „Abfallkalender auf der Startseite“ (#2180 Z. 46: „prüft später“).
- Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-home-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-home`), `packages/sva-mainserver` (Registereinträge, Abgleich), `apps/sva-studio-react/src/lib/app-configuration-sync.server.ts` (Rechte je Feld), `packages/routing` (Route, `appModules.requiredAnyPermissions`), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Startseite, Registereinträge)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Startseite“
- Referenzen: App `smart-village-app-app` @`4adebd72` (`src/screens/HomeScreen.js`, `src/components/HomeSection.tsx`, `src/components/DataListSection.tsx`)
