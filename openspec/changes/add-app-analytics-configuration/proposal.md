# Change: Nutzungsstatistik der App im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, ob die Smart Village App eine Nutzungsstatistik anbietet und an welchen Matomo-Server sie meldet ([#2186](https://github.com/smart-village-solutions/sva-studio/issues/2186), Reihenfolge 12/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Tracking-Schalter mit Einwilligung, App-Verhalten und Prüffällen abstimmen.“

## What Changes

- Neue Seite **Anwendungen → App → Analytics** (`/app-configuration/analytics`, #2180 Z. 33) in einem eigenen Plugin (#2186 Z. 15), eine Karte „Nutzungsstatistik“ in der Datei `globalSettings` (Carsten, 14.12.2026):
  - Nutzungsstatistik an/aus (`settings.matomo`, Objekt-Schalter nach Vertrag Entscheidung 12)
  - Matomo-Adresse (`settings.matomo.urlBase`) und Website-ID (`settings.matomo.siteId`)
  - Bezeichnung in den App-Einstellungen (`settings.settingsScreenListItemTitles.matomo`)
- Die Aktivierung des Plugins schreibt nichts (#2186 Z. 19).
- Versionswähler „App-Version“ aus `add-app-version-selection`.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister, Rechte je Feld, Feldzustände, Objekt-Schalter, Mindest-App-Version, fehlende Datei) und `add-app-version-selection` voraus. Seitenaufbau und `httpsUrl` wie `add-app-weather-configuration`.

## Nicht-Ziele

- `settings.matomo.__siteId` / `.__urlBase`: kein Leser in der App; sie bleiben erhalten (#2186 Z. 28–29 [PRÜFEN]).
- Einwilligungsdialog und seine Texte (App-Texte), Datenschutztext, Intro-Folie mit `matomoTracking` (`add-app-general-configuration`).
- Kein Anlegen einer fehlenden `globalSettings`. Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-analytics-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-analytics`), `packages/sva-mainserver` (Feldregister, Abgleich), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Seitenleiste, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Analytics)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Analytics“
- Referenzen: App `smart-village-app-app` @`4adebd72`
