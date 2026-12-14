# Change: Adresssuche und Ansicht des Abfallkalenders in der App im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, wie Nutzerinnen und Nutzer in der Smart Village App ihre Adresse für den Abfallkalender finden und was sie danach sehen ([#2192](https://github.com/smart-village-solutions/sva-studio/issues/2192), Reihenfolge 22/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Die Einstellungen unter `settings.wasteAddresses` kennt das Studio noch nicht.

## What Changes

- Neue Seite **Anwendungen → App → Module → Abfall** (`/app-configuration/modules/waste`, #2192 Z. 11) nach der Figma-Seite **„App · Abfall“**, mit drei Reitern (Carsten, 14.12.2026):
  - **Adresssuche**: `settings.wasteAddresses.twoStep`, `.isInputAutoFocus`, `.minSearchLength`, `.minSearchLengthTwoStep`, `.streetCount`, `.cityCount`
  - **Ansicht**: `settings.wasteAddresses.hasCalendar`, `.hasExport`
  - **Texte**: `settings.wasteAddresses.texts.hintStreet`, `.street`, `.location`, `.myLocation`
- Ein „Einstellungen speichern“ für die ganze Seite (Live-Studio Abfallkalender; Carsten, 14.12.2026).
- Link zum Abfallkalender für die Abfallarten, nur mit Leserecht dort; `wasteTypes` wird auf dieser Seite weder angezeigt noch geschrieben (Carsten, 14.12.2026).
- Lese- und Schreibrecht im vorhandenen Plugin `waste-management` (#2192 Z. 13; #2180 Z. 131); die vorhandenen Rechte des Abfallkalenders gelten für die Seite nicht (Carsten, 14.12.2026).
- Versionswähler „App-Version“ aus `add-app-version-selection`; Kachel „Abfall“ in der Modul-Übersicht führt auf die Seite.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` und `add-app-version-selection` voraus. Seitenaufbau und Modul-Übersicht wie `add-app-weather-configuration`. Geschrieben wird nur `globalSettings`.

## Nicht-Ziele

- Keine Pflege und keine Anzeige der Abfallarten (`wasteTypes` / `wastetypes`); sie bleiben im Abfallkalender, keine Vereinheitlichung der beiden Formen (#2192 Z. 17).
- Keine Straßen- oder Nutzerauswahl; sie bleibt auf dem Gerät (#2192 Z. 17).
- `hasHeaderSearchBarOption` (Carsten, 14.12.2026), `texts.hintCityAndStreet` und die Pfade ohne Verbraucher in der App (`texts.notifications`, `texts.noLocationSelected`, `streetInputInfoText`, `minSearchStreetsLength`) bleiben erhalten (#2192 Z. 387).
- Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-waste-configuration`
- Affected code: `packages/sva-mainserver` (Registereinträge), `packages/plugin-waste-management` (Rechte), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin `waste-management` mit App-Konfiguration)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Abfall“
- Referenzen: App `smart-village-app-app` @`4adebd72`
