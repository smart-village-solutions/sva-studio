# Change: Kacheln, Überschriften, Bilder und Icons der App im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, wie Kacheln, Abschnittsüberschriften und Bilder in der Smart Village App aussehen ([#2182](https://github.com/smart-village-solutions/sva-studio/issues/2182), Reihenfolge 7/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Mit Kacheltiteln und bestätigten globalen Darstellungsoptionen beginnen.“

## What Changes

- Neue Seite **Anwendungen → App → Design** (`/app-configuration/design`, #2180) in einem eigenen Plugin (#2182: „Eigenes Plugin gemäß Bedienzuschnitt.“), mit vier Reitern in der Datei `globalSettings`:
  - **Kacheln**: Zeilen für Kacheltitel (`appDesignSystem.serviceTiles.numberOfLines`), Größe der Bildkacheln (`settings.tileSizeFactor`)
  - **Überschriften**: flach (`settings.flat`), in Großbuchstaben (`settings.uppercase`)
  - **Bilder**: Bildformat (`imageAspectRatio`), Punkte und Pfeile in Bildergalerien (`settings.sliderSettings.showPagination`, `.showNavigationButtons`), Bilderwechsel (`settings.sliderSettings.autoplayInterval`), Pause-Schalter der Galerien (`settings.sliderPauseButton.*`)
  - **Icons**: Icon-Set der App (`settings.iconFamilies`), Tabler oder Font Awesome 6 (Philipp, 10.12.2026)
- „Zeilen für Kacheltitel“ zieht aus dem Formular „App-Konfiguration“ in dieses Plugin (#2180: „Keine doppelte Persistenz desselben Felds in zwei Plugins“).
- Versionswähler „App-Version“ aus `add-app-version-selection`.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister, Feldzustände, Mindest-App-Version, fehlende Datei) und `add-app-version-selection` voraus. Seitenaufbau wie `add-app-weather-configuration`.

## Nicht-Ziele

- Farben, Schriften, Abstände, Dark-Mode-Werte und freie Style-Objekte unter `appDesignSystem.*`; Icons außer dem Icon-Set; `settings.listsWithoutArrows`; `appDesignSystem.staticContentList.*` (z. B. `contentSequence`, `imageBorderRadius`, gelesen in `CardListItem.js`); `sliderSettings.refreshInterval`. Sie bleiben erhalten.
- Pfade ohne Leser in der App (`appDesignSystem.homeScreen.*`, `.homeSections.*`, `.listItems.*`, `.widgets.layout.*`, `settings.appUi.*`, `settings.icons.strokeWidth`). Sie bleiben erhalten.
- Kein Verschieben von Bestand unter `settings.serviceTiles` (#2180: keine automatische Altlastenbereinigung).
- Kein Anlegen einer fehlenden `globalSettings`. Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-design-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-design`), `packages/sva-mainserver` (Feldregister, Abgleich), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Seitenleiste, Breadcrumbs, i18n; Feld verlässt `-form.tsx`)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Design)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Design“
- Referenzen: App `smart-village-app-app` @`4adebd72`
