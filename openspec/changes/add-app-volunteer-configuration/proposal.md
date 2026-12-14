# Change: Ehrenamt-Kacheln und Ehrenamts-Termine im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse die Kacheln im Ehrenamtsbereich der Smart Village App beschriften und ordnen und festlegen können, ob Ehrenamts-Termine in den Veranstaltungen erscheinen ([#2197](https://github.com/smart-village-solutions/sva-studio/issues/2197), Reihenfolge 19/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)).

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Ehrenamt** (`/app-configuration/modules/volunteer`) nach der Figma-Seite **„App · Ehrenamt“**.
- Kacheln vor der Anmeldung (`volunteerHomeTiles`), nach der Anmeldung (`volunteerHomeTiles-loggedIn`) und im persönlichen Bereich (`volunteerPersonalTiles`): nur Beschriftung und Reihenfolge; ein geleertes Textfeld entfernt den Schlüssel. Ziele, `params.title` und alle übrigen Schlüssel bleiben erhalten (Carsten, 14.12.2026).
- Schalter „Ehrenamts-Termine zeigen“ (`globalSettings` `hdvt.events`).
- Eigenes Plugin mit eigenem Lese- und Schreibrecht (#2197 Z. 13: „Eigenes Plugin gemäß Bedienzuschnitt.“). Planungskennung `app-volunteer`; technische ID offen (Frage an Daniel in `design.md`).
- Ein Speichern für alle Dateien nach `add-app-configuration-module-contract`, Entscheidung 11; Versionswähler aus `add-app-version-selection`.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister, Feldzustände, Mindest-App-Version, Listen, fehlende Datei, mehrere Dateien) und `add-app-version-selection` voraus. Seitenaufbau wie `add-app-weather-configuration`; Listenwurzel wie `voucherHome` in `add-app-vouchers-configuration`.

## Nicht-Ziele

- Karussells folgen in einem eigenen Change (Carsten, 14.12.2026).
- Kacheln hinzufügen oder entfernen, Ziele ändern (`routeName`, `params.query`), Kachelbilder (`tile`) (Carsten, 14.12.2026).
- `params.queryVariables.name`, `params.rootRouteName`, `params.queryOptions.refetchInterval`, HTML-Texte (`volunteerHomeText*`, `volunteerPersonalText`) und `hdvt.reporting`: bleiben erhalten.
- Keine Pflege von HumHub-Inhalten; REST-Selektoren werden nicht als Mainserver-GraphQL-Felder behandelt (#2197 Z. 17).
- Kein Anlegen fehlender Dateien. Keine Änderung an App, Mainserver oder HumHub.

## Impact

- Affected specs: neue Capability `app-volunteer-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-volunteer`), `packages/sva-mainserver` (Registereinträge, drei Dokumenttypen mit Liste als Wurzel), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Ehrenamt)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Ehrenamt“
- Referenzen: App `smart-village-app-app` @`4adebd72`
