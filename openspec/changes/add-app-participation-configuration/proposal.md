# Change: Übersicht und Kategorien der Beteiligungsprojekte im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, wie die Startseite der Beteiligungsprojekte in der Smart Village App aufgebaut ist ([#2203](https://github.com/smart-village-solutions/sva-studio/issues/2203), Reihenfolge 18/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut #2203 Z. 7: „Mit der Standardansicht für Übersicht und Kategorien beginnen.“

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Beteiligungsprojekte** (`/app-configuration/modules/participation`, #2203 Z. 11) mit zwei Reitern (Carsten, 14.12.2026):
  - **Übersicht**: `showIntro`, `showFeatured`, `featuredTitle`, `featuredLimit`, `featuredOrder`, `showAllButton`, `allButtonTitle`
  - **Kategorien**: `categoryTitle`, `fallbackCategoryTitle`
- Bearbeitet wird die Datei **`participationProjectHome`** (#2203 Z. 19). Alle übrigen Schlüssel (auch `categoryOrder` und `hiddenCategoryIds`) und die Datei `participationProjectHomeCarousel` bleiben erhalten.
- Eigenes Plugin mit eigenem Lese- und Schreibrecht (#2203 Z. 11, Z. 56). Planungskennung `participation`.
- Versionswähler „App-Version“ mit den Varianten von `participationProjectHome` (`add-app-version-selection`, Entscheidung 1).

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister, Rechte je Feld, Feldzustände, Mindest-App-Version, Listenfelder, fehlende Datei) und `add-app-version-selection` voraus. Seitenaufbau wie `add-app-weather-configuration`. Der gemeinsame Abgleich aus #2180 liest und schreibt das Dokument `participationProjectHome` (Objekt als Wurzel) nach ID.

## Nicht-Ziele

- Listen und Karussell folgen in einem eigenen Change (Carsten, 14.12.2026).
- Reihenfolge und Ausblenden von Kategorien folgen mit einer Kategorienauswahl (Carsten, 14.12.2026).
- Einleitungstext selbst (HTML-Datei aus `introHtmlName`); hier nur der Schalter `showIntro`.
- Keine Pflege von Beteiligungsprojekten (Mainserver-`GenericItems` vom Typ `ParticipationProject`); kein Anschluss an Projects, FAQ, Cockpit Cards oder Umfragen (#2203 Z. 15).
- Kein Anlegen fehlender Dateien (Carsten, 08.12.2026). Keine Änderung an der App oder am Mainserver selbst; das Studio-Paket `packages/sva-mainserver` bekommt nur die Registereinträge.

## Impact

- Affected specs: neue Capability `app-participation-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `participation`), `packages/sva-mainserver` (Registereinträge, Dokumenttyp `participationProjectHome`), `packages/routing` (Route, Modul-Leserecht), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Beteiligungsprojekte, Dokumenttyp `participationProjectHome`)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Beteiligungsprojekte“
- Referenzen: App `smart-village-app-app` @`4adebd72`
