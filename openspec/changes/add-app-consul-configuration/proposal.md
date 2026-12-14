# Change: Bürgerbeteiligung / Consul – keine eigene Modulseite

## Why

[#2204](https://github.com/smart-village-solutions/sva-studio/issues/2204) (30/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)): „Keine exklusiven Settings im erfassten Static-JSON-Katalog belegt.“ (#2204 Z. 19). Die App liest die Consul-Verbindung aus `secrets` des App-Builds (`src/config/secrets.temp` Z. 61–68, `src/ConsulClient.tsx` Z. 9–12, @`4adebd72`).

## What Changes

- Umfang: keine Modulseite, keine Felder. Keine Kachel „Bürgerbeteiligung / Consul“ (Carsten, 14.12.2026; #2204 Z. 19).
- Kein Consul-Schlüssel in der App-Konfiguration (#2204 Z. 19).
- Bestehende Navigation bleibt bei Navigation (#2204 Z. 19).

## Nicht-Ziele

- Kein Plugin, keine Rechte, keine Route.
- Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-consul-configuration`
- Affected code: Kachelliste der Modul-Übersicht (`add-app-weather-configuration` Entscheidung 3)
- Affected docs: `docs/reference/static-jsons-mainserver-app.md`
