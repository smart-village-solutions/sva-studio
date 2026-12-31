# Change: Routenplaner und BUS-Anbindung der App im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, welchen Routenplaner die Smart Village App verlinkt und wie sie den BUS-Dienst anbindet ([#2195](https://github.com/smart-village-solutions/sva-studio/issues/2195), Reihenfolge 14/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: „Mit den allgemeinen App-Optionen beginnen und die spezielle Busliste gesondert behandeln.“ (#2195 Z. 7)

## What Changes

- Neue Seite **Anwendungen → App → Module → ÖPNV und Mobilität** (#2195 Z. 11, `/app-configuration/modules/mobility`) nach der Figma-Seite **„App · ÖPNV und Mobilität“**.
- Bearbeitbar in `globalSettings` (Carsten, 14.12.2026):
  - Routenplaner-Adresse `settings.bbnavi`
  - BUS-Anbindung `settings.bus.uri`, `.areaId`, `.initialFilter` und `.apiKey` (im Studio maskierter und für die App-Auslieferung freigegebener Client-Schlüssel). Wechsel der BUS-Origin und Umgang mit dem vorhandenen Schlüssel werden gemeinsam geprüft
- Eigenes Plugin, Planungskennung `app-transport` (#2195 Z. 13), mit eigenem Lese- und Schreibrecht.
- Versionswähler „App-Version“ aus `add-app-version-selection`.

## Abhängigkeit

Setzt `add-app-configuration-module-contract` (Feldregister, Rechte je Feld, Feldzustände, Mindest-App-Version, Listenfelder, fehlende Datei) und `add-app-version-selection` voraus. Seitenaufbau und Feldart Geheimnis wie `add-app-weather-configuration`. Geschrieben wird nur `globalSettings` über den gemeinsamen Abgleich aus #2180.

## Nicht-Ziele

- Nur erhalten, nicht bearbeitet (Carsten, 14.12.2026): `settings.bus.federalState`, `settings.busBb` mit `busBb.v2`, `busBb.isMultiCity`, die Städte-Kennungen in `busBb.v2` und die Top-10-Liste `bb-bus-top10` (`$[*]`).
- `settings.bus.lifeSituationsRootSearchWord`: nur im App-Code (`src/hooks/bus.ts` Z. 89), nicht im Ticket; bleibt erhalten.
- `gtfsConfig`: serverseitige Importkonfiguration, keine App-Einstellung (#2195 Z. 17).
- Zugangsschlüssel des BUS-Dienstes werden in `add-bus-api-key-management` erzeugt; diese Seite hinterlegt sie nur.
- Kein Anlegen fehlender Dateien. Keine Änderung an App, Mainserver oder BUS-Dienst.

## Impact

- Affected specs: neue Capability `app-mobility-configuration`
- Affected code: neues Plugin-Paket (Planungskennung `app-transport`), `packages/sva-mainserver` (Registereinträge), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (Plugin ÖPNV und Mobilität)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · ÖPNV und Mobilität“
- Referenzen: App `smart-village-app-app` @`4adebd72`
