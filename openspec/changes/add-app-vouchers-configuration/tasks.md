[Tracking in GitHub Issue #2191](https://github.com/smart-village-solutions/sva-studio/issues/2191)

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob `add-app-weather-configuration` und das Listenfeld aus `add-app-news-configuration` umgesetzt sind; sonst Grundlagen mitliefern.
- [ ] 0.2 Offene Fragen aus `design.md` bestätigen lassen, insbesondere `categoryIds` mit Daniel.
- [ ] 0.9 Plugin `vouchers`: Actions `vouchers.appConfiguration.read` / `.update` ergänzen und im Host serverseitig prüfen.

## 1. Verträge und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Dokumenttyp `voucherHome` (Liste als Wurzel) lesen und schreiben, je App-Version wie `globalSettings`; kein Anlegen der Datei.
- [ ] 1.2 Feld `voucherTiles` je Index, Lese-Projektion und Schreiben nach `design.md`.
- [ ] 1.3 Tests:
  - fehlende Datei → `missing`; auch ein Abgleich mit Änderungen schreibt nicht und legt keine Datei an
  - Bearbeiten einer Kachel erhält `categoryIds`, `skipResourceFilters` und unbekannte Schlüssel
  - abweichende Anzahl oder Reihenfolge seit dem Laden → `review`
  - Kachel mit anderem Ziel: Bearbeitung abgelehnt
  - `limit` leer entfernt den Schlüssel; Grenzen 1–50
  - unbekannte Sortierung bleibt erhalten
  - Wurzel kein Array → `unsupported`
  - Konflikt bei fremder Änderung → `review`

## 2. Route und Navigation

- [ ] 2.1 `appModuleVouchers: '/app-configuration/modules/vouchers'`; Bindings wie `appModuleWeather`.
- [ ] 2.2 Breadcrumbs „Anwendungen / App / Module“ › „Gutschein“; Seitenleiste bleibt auf „Module“.
- [ ] 2.3 Kachel „Gutschein“ (Icon `ticket`) verlinken.
- [ ] 2.4 Tests: `breadcrumbs.test.ts`, `app-route-bindings.test.tsx`, `packages/routing/src/app.routes.test.tsx`.

## 3. Oberfläche

- [ ] 3.1 `-vouchers-form.tsx` nach Figma-Seite „App · Gutschein“ (Ansichten aus „Gestaltungsvorlage“, einschließlich „Smartphone“ und „Ältere Version“); Komponenten nur aus `@sva/studio-ui-react`.
- [ ] 3.2 Ein Reiter je Kachel in der Reihenfolge der Datei, Fehlermarkierung am Reiter, einheitliche Feldzeile; kein Hinzufügen, Entfernen oder Umsortieren.
- [ ] 3.3 Bildauswahl über die Medienauswahl oder https-Adresse.
- [ ] 3.4 Schreibgeschützte Darstellung für Kacheln mit anderem Ziel.
- [ ] 3.5 Texte unter `interfaces.appConfiguration.vouchers.*` in DE und EN.
- [ ] 3.6 Komponententests: Pflichtfelder, Sortierung, Zahlgrenzen, Reiter je Kachel, fremde Kachel, fehlende Datei, Speichern ohne Änderung schreibt nicht, Schreibschutz ohne `.update`.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: `voucherHome` als im Studio bearbeitbar kennzeichnen.
- [ ] 4.2 `docs/reference/vouchers.md`: Abschnitt „Gutschein-Startseite in der App“.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-vouchers-configuration --strict`.
- [ ] 5.2 Tastatur-, Fokus- und Screenreader-Prüfung und Smartphone-Ansicht (Frame „Smartphone“: Auswahlfeld statt Reitern).
- [ ] 5.3 Abnahme auf Dev: (a) Speicherung per Readback, (b) App-Wirkung in einer Test-App (Bild, Titel, Kopfbild, Filter, Sortierung), (c) fachliche Abnahme durch Carsten.
