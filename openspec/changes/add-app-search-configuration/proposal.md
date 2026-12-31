# Change: Suche der App im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, ob die Smart Village App eine Suche anbietet, welche Inhalte sie durchsucht und welche Texte sie dabei zeigt ([#2184](https://github.com/smart-village-solutions/sva-studio/issues/2184), Reihenfolge 9/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Zuerst den normalen Such- und Filterablauf ausarbeiten. Modulfilter bei den jeweiligen Fachtickets berücksichtigen.“

## What Changes

- Neue Seite **Anwendungen → App → Suchen & Filtern** (`/app-configuration/search`, #2180) in einem eigenen Plugin, Planungskennung `app-search-filters` (#2184 Z. 13), mit einer Karte „Suche in der App“ in der Datei `globalSettings` (Carsten, 14.12.2026):
  - **Suche anbieten** (`settings.search`, Objekt-Schalter)
  - **Mindestlänge des Suchbegriffs** (`settings.search.minSearchLength`)
  - **Durchsuchte Inhalte** (`settings.search.filter`)
  - **Texte** (`settings.search.texts.placeholder`, `.pleaseSearch`, `.noResults`)
  - **Überschriften der Ergebnisse** (`settings.search.texts.recordTypes`)
- Versionswähler „App-Version“ aus `add-app-version-selection`.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister, Rechte je Feld, Feldzustände, Mindest-App-Version, Objekt-Schalter, fehlende Datei) und `add-app-version-selection` voraus. Seitenaufbau wie `add-app-weather-configuration`.

## Nicht-Ziele

- Modulfilter `filter.news` (`Overviews.js` Z. 217) und `filter.eventLocations` (`EventRecords.js` Z. 75) sowie die Mainserver-`resourceFilters`: bei den Fachtickets (#2184 Z. 7, 17).
- Pfade ohne Leser in der App: `search.*` an der Wurzel, `settings.search.texts.recordsTypes`, `settings.search.categories`, `filter.events`, `sections.listTypes.*`, `settings.showResourceFilters`, `settings.showFilterByOpeningTimes`, `settings.index.showCategoryFilter`. Sie bleiben erhalten.
- `settings.search.texts.abort` (in der App gelesen, nicht im Ticket): bleibt erhalten.
- Das Studio-Plugin `search` (Inhaltssuche) bleibt unberührt (#2184 Z. 17). Kein Anlegen einer fehlenden `globalSettings`. Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-search-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-search-filters`), `packages/sva-mainserver` (Feldregister, Abgleich), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Seitenleiste, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Suchen & Filtern)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Suchen & Filtern“
- Referenzen: App `smart-village-app-app` @`4adebd72`
