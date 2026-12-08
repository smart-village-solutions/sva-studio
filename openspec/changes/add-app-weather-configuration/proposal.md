# Change: Wetter-Einstellungen der App im Studio pflegen

## Why

Redakteure können die Wetter-Einstellungen der Smart Village App bisher nur im Mainserver-JSON `globalSettings` ändern. Das Studio soll die Einstellungen pflegbar machen, die die App tatsächlich auswertet ([#2196](https://github.com/smart-village-solutions/sva-studio/issues/2196)). Grundlage ist der bereits gelieferte gemeinsame Abgleich der App-Konfiguration aus [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180) (`add-shared-app-configuration`) mit dem gemeinsamen Vertrag für Modulseiten aus `add-app-configuration-module-contract` (Rechte je Feld, Feldregister, Ergebnisstatus, Feldzustände, Mindest-App-Version).

## What Changes

- Neue Übersicht **Anwendungen → App → Module** (`/app-configuration/modules`, Kacheln je App-Modul, nach Themen gruppiert) und Wetter-Detailseite dahinter (`/app-configuration/modules/weather`), gestaltet nach der Figma-Seite **„App · Wetter“** in „Designsystem SVA Studio“ und nach dem Live-Muster der Moduleinstellungen im Abfallkalender.
- Unwetterwarnungen: `globalSettings.settings.weather.showAlerts` als Schalter mit Zustand „nicht festgelegt“; wirkt erst ab App 4.0.2.
- Wassertemperatur: `settings.waterTemperature.serverUrl` (nur `https://`, ohne Zugangsdaten in der URL) und `settings.waterTemperature.authSecret`; wirken ab App 3.0.0.
- Neue Feldart **Geheimnis** im gemeinsamen Vertrag: Der Wert wird nie an den Browser ausgeliefert; das Studio zeigt nur „Hinterlegt“ oder „Nicht hinterlegt“ und bietet Ersetzen und Entfernen an.
- Info-Hinweis „Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap)“ mit dem Satz, dass sie im Mainserver gepflegt wird; kein Link.
- Ein gemeinsames „Einstellungen speichern“; Konflikte über den bestehenden Abgleich mit Entscheidung je Feld.
- Eigenes Wetter-Plugin, das nur die Rechte `weather.appConfiguration.read` / `.update` mitbringt. Seite, Route und Feldregister liegen im Host und nutzen den gemeinsamen Abgleich (Korrektur Review, Carsten, 08.12.2026).
- Versionswähler „App-Version“ im Seitenkopf aus `add-app-version-selection`: grüner Hinweis bei der aktuellen Version, gelber Hinweis mit „Diese Version bearbeiten“ bei älteren.
- Zugangsschlüssel ist optional, wie in #2196. Ändern sich Adresse oder Schlüssel, prüft das Studio beide vor dem Speichern beim Messdienst. Ein alter Schlüssel geht nie an eine neue Adresse (siehe `design.md` Entscheidung 16, Entscheidung Carsten, 08.12.2026).
- Navigation in zwei Ebenen: „App“ › „Module“; Modul-Kacheln als `Card` (Density=Compact) mit Tabler-Icon wie die Kacheln der Studio-Startseite, vier je Zeile.

## Nicht-Ziele

- Keine Pflege von OpenWeatherMap-API-Key, Breiten- und Längengrad (Mainserver-Tabelle `municipalities`, keine GraphQL-Mutation).
- Keine Anzeige und kein Schreiben der Widget-Platzierung (`globalSettings.widgets`); das regelt die Startseiten-Verwaltung. Keine Darstellungsoption `settings.flat` (#2182), keine App-Texte.
- Kein eigener JSON-Writer und keine eigene Seite im Plugin; das Plugin liefert nur die Rechte, geschrieben wird über den gemeinsamen Abgleich im Host.
- Keine Änderung an App oder Mainserver; keine dritte Navigationsebene.
- Keine Bereinigung der öffentlichen Auslieferung von `authSecret`.
- Kein Anlegen einer fehlenden `globalSettings`-Datei (Entscheidung Carsten, 08.12.2026).

## Impact

- Affected specs: neue Capability `app-weather-configuration`; setzt `add-app-configuration-module-contract` und `add-app-version-selection` voraus.
- Affected code:
  - `packages/plugin-weather` (neu: Plugin `weather` mit den Actions `weather.appConfiguration.read` / `.update`)
  - `packages/sva-mainserver` (Feldregister, Verträge, Abgleich, Feldart Geheimnis)
  - `packages/routing` (Routen Übersicht und Detailseite)
  - `apps/sva-studio-react/src/lib/app-configuration-sync.server.ts` (Rechte je Feld, Prüfabruf)
  - `apps/sva-studio-react/src/lib/app-configuration-access.ts` (Zugriffsregeln je Plugin)
  - `apps/sva-studio-react` (Seite, Formular, Seitenleiste, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Feldregister-Einträge Wetter, Plugin `weather`), `docs/architecture/08-cross-cutting-concepts.md` (Feldart Geheimnis, Prüfabruf, nur lesende Fremdpfade)
- ADR: `docs/adr/ADR-073-modulrechte-im-gemeinsamen-app-konfigurationsabgleich.md`
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Wetter“
- Referenzen: App `smart-village-app-app` @`4adebd72` (`src/screens/WeatherScreen.js`, `src/queries/waterTemperature.js`, `src/components/widgets/WaterTemperatureWidget.tsx`), Mainserver `saas` @`4a518b32` (`app/services/weather_map_service.rb`)
