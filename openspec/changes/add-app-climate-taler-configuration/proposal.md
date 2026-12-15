# Change: Klima-Taler – keine eigene Modulseite, Werte bleiben erhalten

## Why

[#2202](https://github.com/smart-village-solutions/sva-studio/issues/2202) (16/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)) führt drei Pfade unter `settings.klima-taler.offers` auf, alle mit [PRÜFEN] (#2202 Z. 22–24). App @`4adebd72` liest keinen davon (kein Treffer für `klima` in `src`).

## What Changes

- Umfang: keine Modulseite, keine Felder. Keine Kachel „Klima-Taler“ (Carsten, 14.12.2026; #2202 Z. 34).
- `settings.klima-taler` bleibt mit allen Kindern beim Speichern anderer Seiten erhalten (#2202 Z. 29–30; Carsten, 14.12.2026).

## Nicht-Ziele

- Kein Plugin, keine Rechte, keine Route.
- Keine Änderung an App oder Mainserver.

## Impact

- Affected specs: neue Capability `app-climate-taler-configuration`
- Affected code: `packages/sva-mainserver` (Test im gemeinsamen Abgleich), Kachelliste der Modul-Übersicht (`add-app-weather-configuration` Entscheidung 3)
- Affected docs: `docs/reference/static-jsons-mainserver-app.md`
