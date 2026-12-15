# Change: GlobaLeaks-Adresse anzeigen und Hinweis beim Abruf im Studio einstellen

## Why

Das Hinweisgebersystem der Smart Village App schickt Hinweise direkt vom Gerät an eine GlobaLeaks-Instanz der Kommune. Ihre Adresse und der Hinweis unter einem abgerufenen Bericht stehen heute nur in `globalSettings` und lassen sich ohne JSON-Kenntnisse nicht pflegen ([#2198](https://github.com/smart-village-solutions/sva-studio/issues/2198), Reihenfolge 24/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Nur bestätigte GlobaLeaks-Konfigurationspfade und die Weiterleitung prüfen.“ (#2198 Z. 7)

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Hinweisgebersystem** (`/app-configuration/modules/whistleblower`, #2198 Z. 11) mit zwei Feldern in `globalSettings`:
  - Schreibgeschützte Anzeige der GlobaLeaks-Adresse (`whistleblow.globaleaks.endpoint`). Einrichtung und Zielwechsel bleiben in der bestehenden administrativen Mainserver-Pflege. Vor einer Änderung werden die vollständige HTTPS-Basisadresse und die für diese Instanz freigegebene Formular- und Empfängerzuordnung geprüft.
  - Hinweis beim Abruf (`whistleblow.globaleaks.editInfo`)
- `whistleblow.globaleaks.form` mit allen Unterwerten bleibt erhalten und wird nicht bearbeitet (Carsten, 14.12.2026).
- Eigenes Plugin, Planungskennung `app-whistleblow` (#2198 Z. 13), mit eigenem Lese- und Schreibrecht.
- Kachel „Hinweisgebersystem“ in der Modul-Übersicht; Versionswähler „App-Version“ aus `add-app-version-selection`.

## Abhängigkeit

Setzt `add-app-configuration-module-contract`, `add-app-version-selection` und die Feldart HTML-Text aus `add-app-events-configuration` voraus. Seitenaufbau und Modul-Übersicht wie `add-app-weather-configuration`.

## Nicht-Ziele

- Keine Meldungen, Identitäten oder Berichte im Studio; keine Zugangsdaten (#2198 Z. 17; Carsten, 14.12.2026).
- Keine Bearbeitung von `form.contextId`, `form.receivers`, `form.identityProvided`, `form.score` und `form.answers`; sie bleiben erhalten.
- Menüeintrag und Einleitungstexte des Moduls (StaticContents) gehören zu Navigation bzw. Inhaltspflege.
- Kein Anlegen einer fehlenden `globalSettings`. Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-whistleblower-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-whistleblow`), `packages/sva-mainserver` (Feldregister), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Kachel, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Hinweisgebersystem)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Hinweisgebersystem“
- Referenzen: App `smart-village-app-app` @`4adebd72`
