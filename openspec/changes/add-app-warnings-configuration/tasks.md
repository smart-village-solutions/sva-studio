[Tracking in GitHub Issue #2199](https://github.com/smart-village-solutions/sva-studio/issues/2199)

Voraussetzung: `add-app-configuration-module-contract` (Listenfelder) und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag (Listenfelder mit `origin`), `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Plugin anlegen (Planungskennung `app-warnings`) mit Lese- und Schreibrecht, Aktivierung je Mandant.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Registereintrag `warningsRegions` nach `design.md` → „Feldregister Warnmeldungen“, Kennung `rs`, Mindest-App-Version 3.3.3.
- [ ] 1.2 Tests:
  - erste Region auf Datei ohne `mowas` → `mowas.regionalKeys` mit `rs` als String, führende 0 erhalten
  - ohne Änderung kein Write
  - Umsortieren und Umbenennen erhalten unbekannte Schlüssel je Eintrag und in `mowas`
  - Geleerter Name oder Regionalschlüssel in einem geänderten Eintrag ergibt `invalid` ohne Write. Die bisherigen Werte bleiben erhalten.
  - letzte Region entfernt → leere Liste
  - im Mainserver geändertes `rs` bei gültigem `origin` → Konflikt der ganzen Liste, nur „Stand im Mainserver übernehmen“ möglich. Erst die Wahl `studio` für diesen Konflikt ergibt `rejected` mit `listConflict`.
  - doppelter oder außerhalb der geladenen Liste liegender `origin` → `rejected` mit `invalidOrigin`
  - neuer oder geänderter Eintrag ohne Name, ohne gültigen `rs` oder mit doppelter numerischer Regions-ID → `invalid`. Führende Nullen bleiben erhalten. Unberührte Altzeilen bleiben beim Sortieren und bei Änderungen anderer Regionen erhalten
  - `null` in `mowas.regionalKeys`, `name` oder `rs` wird wie fehlend gezeigt
  - fremde Änderung der Liste → Konflikt nur mit „Stand im Mainserver übernehmen“
  - Variante unter 3.3.3 → `rejected` (`belowMinAppVersion`)
  - Rechte: ohne Schreibrecht oder Plugin inaktiv → abgewiesen

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/modules/warnings` mit Plugin aktiv und Leserecht; Kachel „Warnmeldungen“ in der Modul-Übersicht verlinken.
- [ ] 2.2 Breadcrumbs „Anwendungen / App / Module“ › „Warnmeldungen“.
- [ ] 2.3 Tests für Route, Kachel und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · Warnmeldungen“; Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Liste mit „Region hinzufügen“, „Region entfernen“, „Nach oben“ / „Nach unten“; Hilfetext nach `design.md`, Entscheidung 7.
- [ ] 3.3 Texte in DE und EN.
- [ ] 3.4 Komponententests für Liste, Hilfetext und Schreibschutz ohne Schreibrecht.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: Pfade als bearbeitbar kennzeichnen, `rs` als Text.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin Warnmeldungen.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Warnmeldungen.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-warnings-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback der Datei und Wirkung in einer Test-App.
