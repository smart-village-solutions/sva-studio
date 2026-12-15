# Change: Dienst der Ratsinformation (OParl) für die App im Studio festlegen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, von welchem Dienst die Smart Village App die Ratsinformation abruft ([#2201](https://github.com/smart-village-solutions/sva-studio/issues/2201), Reihenfolge 15/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Verfügbare App-Felder und den unterstützten OParl-Ablauf bestätigen.“ Der App-Code liest genau ein Feld: `settings.oParl.uri`.

## What Changes

- Neue Seite **Anwendungen → App → Module → Ratsinformation / OParl** nach der Figma-Seite **„App · Ratsinformation“** mit einem Feld: GraphQL-Endpunkt des Ratsinformations-Dienstes (`settings.oParl.uri`).
- `settings.oParl.KarlsruheUri`, `.MannheimUri`, `.StuttgartUri` bleiben erhalten.
- Eigenes Plugin mit eigenem Lese- und Schreibrecht; technische ID vor Umsetzung festlegen (#2201 Z. 11).
- Versionswähler „App-Version“ aus `add-app-version-selection`.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` und `add-app-version-selection` voraus. Seitenaufbau und Modul-Übersicht wie `add-app-weather-configuration`. Geschrieben wird nur `globalSettings` über den gemeinsamen Abgleich aus #2180.

## Nicht-Ziele

- Ob und wo die Ratsinformation in der App erscheint (Navigation, Startseite).
- Abgrenzung laut #2201 Z. 15: nicht Klima-Taler, Beteiligungsprojekte, Consul, Umfragen; kein Anschluss an Projects.
- Keine Änderung an App, Mainserver oder Ratsinformations-Dienst.

## Impact

- Affected specs: neue Capability `app-council-configuration`
- Affected code: neues Plugin-Paket, `packages/sva-mainserver` (Registereintrag), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Kachel, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin Ratsinformation)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Ratsinformation“
- Referenzen: App `smart-village-app-app` @`4adebd72`
