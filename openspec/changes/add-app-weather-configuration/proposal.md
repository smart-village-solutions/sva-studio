# Change: Wetter-Einstellungen der App im Studio pflegen

## Why

Redakteure können die Wetter-Einstellungen der Smart Village App bisher nur im Mainserver-JSON `globalSettings` ändern. Das Studio soll die Einstellungen pflegbar machen, die die App tatsächlich auswertet ([#2196](https://github.com/smart-village-solutions/sva-studio/issues/2196)). Grundlage ist der bereits gelieferte gemeinsame Abgleich der App-Konfiguration aus [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180) (`add-shared-app-configuration`).

## What Changes

- Neue Übersicht **Anwendungen → App → Module** (`/app-configuration/modules`, Kacheln je App-Modul, nach Themen gruppiert) und Wetter-Detailseite dahinter (`/app-configuration/modules/weather`), gestaltet nach der Figma-Seite **„App · Wetter“** in „Designsystem SVA Studio“ und nach dem Live-Muster der Moduleinstellungen im Abfallkalender.
- Unwetterwarnungen: `globalSettings.settings.weather.showAlerts` als Schalter mit Zustand „nicht festgelegt“.
- Wassertemperatur: `settings.waterTemperature.serverUrl` (nur `https://`) und `settings.waterTemperature.authSecret`.
- Neue Feldart **Geheimnis** im gemeinsamen Vertrag: Der Wert wird nie an den Browser ausgeliefert; das Studio zeigt nur „Hinterlegt“ oder „Nicht hinterlegt“ und bietet Ersetzen und Entfernen an.
- Hinweis „Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap)“ mit Link auf System › Schnittstellen; die Schnittstelle wird vorerst im Mainserver gepflegt.
- Ein gemeinsames „Einstellungen speichern“; Konflikte über den bestehenden Abgleich mit Entscheidung je Feld.
- Eigenes Wetter-Plugin mit eigenen Lese- und Schreibrechten; die Seite liegt unter App › Module und nutzt den gemeinsamen Abgleich.
- Versionswähler „App-Version“ im Seitenkopf aus `add-app-version-selection`: grüner Hinweis bei der aktuellen Version, gelber Hinweis mit „Diese Version bearbeiten“ bei älteren.
- Zugangsschlüssel ist Pflicht, sobald eine Adresse eingetragen ist, und wird vor dem Speichern geprüft.
- Navigation in zwei Ebenen: „App“ › „Module“; Modul-Kacheln als `Card` (Density=Compact) mit Tabler-Icon wie die Kacheln der Studio-Startseite, vier je Zeile.

## Nicht-Ziele

- Keine Pflege von OpenWeatherMap-API-Key, Breiten- und Längengrad (Mainserver-Tabelle `municipalities`, keine GraphQL-Mutation).
- Keine Anzeige und kein Schreiben der Widget-Platzierung (`globalSettings.widgets`); das regelt die Startseiten-Verwaltung. Keine Darstellungsoption `settings.flat` (#2182), keine App-Texte.
- Kein eigener JSON-Writer im Plugin; das neue Wetter-Plugin liefert Seite und Rechte, geschrieben wird über den gemeinsamen Abgleich.
- Keine Änderung an App oder Mainserver; keine dritte Navigationsebene.
- Keine Bereinigung der öffentlichen Auslieferung von `authSecret`.

## Impact

- Affected specs: neue Capability `app-weather-configuration`
- Affected code: `packages/sva-mainserver` (Verträge, Abgleich), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Seitenleiste, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md`, `docs/architecture/08-cross-cutting-concepts.md` (Feldart Geheimnis, nur lesende Fremdpfade)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Wetter“
- Referenzen: App `smart-village-app-app` (`src/screens/WeatherScreen.js`, `src/queries/waterTemperature.js`, `src/components/widgets/Widgets.tsx`), Mainserver `saas` (`app/services/weather_map_service.rb`)
