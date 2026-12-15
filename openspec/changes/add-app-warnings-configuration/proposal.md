# Change: Regionen für Warnmeldungen (MoWaS) im Studio pflegen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, welche Regionen die Smart Village App in den Einstellungen als Schalter für Warnmeldungen (MoWaS) anbietet ([#2199](https://github.com/smart-village-solutions/sva-studio/issues/2199), Reihenfolge 13/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Die bestätigten Optionen für bestehende MoWaS-Warnmeldungen gestalten.“ (#2199 Z. 7). Bestätigt sind `mowas.regionalKeys[*].name` und `mowas.regionalKeys[*].rs` (#2199 Z. 26–27).

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Warnmeldungen** (`/app-configuration/modules/warnings`) nach der Figma-Seite **„App · Warnmeldungen“**.
- Liste `globalSettings.mowas.regionalKeys` mit „Name in der App“ (`name`) und „Regionalschlüssel“ (`rs`): Region hinzufügen, entfernen, sortieren (Carsten, 14.12.2026). Liste nach Vertrag Entscheidung 8, Kennung `rs`. Neue und beschriftungs- oder schlüsselseitig geänderte Regionen benötigen einen nicht leeren Namen und einen eindeutigen, gültigen MoWaS-Regionalschlüssel.
- Hilfetext zur Wirkung in der App, auch für Nutzer, die eine entfernte Region abgewählt hatten.
- Eigenes Plugin, Planungskennung `app-warnings` (#2199 Z. 13).
- Versionswähler, Rechte, Feldzustände, Konflikte und Mindest-App-Version nach `add-app-configuration-module-contract`.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Listenfelder) und `add-app-version-selection` voraus. Seitenaufbau und Modul-Übersicht wie `add-app-weather-configuration`.

## Nicht-Ziele

- Keine neuen kommunalen Warnungsprozesse und keine neue Publikationsarchitektur (#2199 Z. 17, #2084).
- Keine Bereinigung gespeicherter Nutzerauswahlen; sie sind Nutzerpräferenz (#2199 Z. 35). Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-warnings-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-warnings`), `packages/sva-mainserver` (Registereintrag, Abgleich), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Warnmeldungen)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Warnmeldungen“
- Referenzen: App `smart-village-app-app` @`4adebd72`
