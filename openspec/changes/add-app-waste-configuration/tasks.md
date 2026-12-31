[Tracking in GitHub Issue #2192](https://github.com/smart-village-solutions/sva-studio/issues/2192)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Plugin `waste-management`: Rechte `waste-management.appConfiguration.read` / `.update` ergänzen; Leserecht in `appModuleReadPermissions` aufnehmen.

## 1. Feldregister (`packages/sva-mainserver`)

- [ ] 1.1 Registereinträge nach `design.md` → „Feldregister Abfall“, Besitzer `waste-management`, mit Mindest-App-Version.
- [ ] 1.2 Tests in `app-configuration-reconciliation.test.ts`:
  - `wasteTwoStep` setzen legt `settings.wasteAddresses` an; Nachbarn bleiben byte-gleich
  - `hasHeaderSearchBarOption`, `texts.hintCityAndStreet` und Pfade ohne Verbraucher bleiben bei jeder Änderung erhalten
  - `null` bei `hasCalendar` wird gelesen und ohne Änderung nicht geschrieben
  - `wasteHasCalendar` in einer Variante unter 4.1.0 → `rejected` (`belowMinAppVersion`)
  - Rolle ohne `waste-management.appConfiguration.update` → `rejected` (`forbiddenField`), auch mit `waste-management.settings.manage`
  - geleerter Text entfernt den Schlüssel
  - Mindestlänge 0 ist zulässig. Trefferzahl 0 oder Aktivierung einer vorhandenen unwirksamen Trefferzahl ergibt `invalid`. Andere Änderungen erhalten Altbestand. In einer Variante ausschließlich vor App 4.1.0 darf eine vorhandene Ortsanzahl von 0 den Wechsel zur zweistufigen Suche nicht blockieren.
  - `wasteTypes` wird nie geschrieben

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/modules/waste` mit Plugin `waste-management` aktiv und `waste-management.appConfiguration.read`; Bindings wie `appModuleWeather`.
- [ ] 2.2 Breadcrumbs „Anwendungen / App / Module“ › „Abfall“; Kachel „Abfall“ verlinken.
- [ ] 2.3 Tests für Route, Kachel und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · Abfall“ mit den Reitern „Adresssuche“, „Ansicht“, „Texte“; Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Ein „Einstellungen speichern“ für alle Reiter; Änderungen bleiben beim Reiterwechsel erhalten.
- [ ] 3.3 Hilfetexte „Ohne Angabe gilt: …“ mit den App-Standards aus `design.md`.
- [ ] 3.4 Link zum Abfallkalender, Reiter „Abfallarten“, nur mit `waste-management.read`.
- [ ] 3.5 Texte in DE und EN.
- [ ] 3.6 Komponententests: App-Standard bei fehlendem Wert, ein Speichern über zwei Reiter, Schreibschutz ohne `.update`, Link nur mit `waste-management.read`.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: Pfade unter `settings.wasteAddresses` als im Studio bearbeitbar kennzeichnen.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin `waste-management` mit App-Konfiguration.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Abfall mit Verweis auf den Abfallkalender.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-waste-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback, Wirkung in einer Test-App (ein- und zweistufige Suche, Vorschläge, Kalenderansicht, Export, Texte); `wasteTypes` und die Synchronisierung im Abfallkalender bleiben unverändert (#2192 Z. 7).
