[Tracking in GitHub Issue #2188](https://github.com/smart-village-solutions/sva-studio/issues/2188)

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob `add-app-weather-configuration` (Modul-Übersicht, `stringField`)umgesetzt ist (inkl. Versionswähler); sonst deren Grundlagen mitliefern.
- [ ] 0.2 Offene Fragen aus `design.md` bestätigen lassen; Annahmen gelten bis dahin.
- [ ] 0.9 Plugin `news`: Actions `news.appConfiguration.read` / `.update` ergänzen und im Host serverseitig prüfen.

## 1. Verträge und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 `src/app-configuration.ts`: `newsListDateFormat`, `newsDetailDateFormat` (`stringField`), `newsLimit` (`numberField`, Save max 50), `newsSections` (neue Listen-Feldart) in Fields-, Save- und Choices-Schema.
- [ ] 1.2 `src/server/app-configuration-reconciliation.ts`: vier Pfade in `paths`, Projektion in `readAppConfigurationFields`, Schreiben der Liste über `source`-Index.
- [ ] 1.3 Tests in `app-configuration-reconciliation.test.ts`:
  - fehlende Werte → `missing`, kein Default
  - eigenes Datumsformat wird gelesen und bei unveränderter Auswahl nicht geschrieben
  - `limitNews` setzen ändert nur diesen Schlüssel, alle anderen Bytes bleiben gleich
  - Umsortieren zweier Bereiche erhält `rootRouteName`, `parentCategoryId` und unbekannte Schlüssel je Eintrag
  - neuer Bereich (`source: null`) enthält nur die bearbeiteten Schlüssel
  - `categoryId` als String bleibt String, wenn unverändert
  - `categoriesNews` fehlt → `missing`; Nicht-Array, Nicht-Objekt, mehr als 20 Einträge, fehlender oder zu langer Pflichttext oder String-ID in `indexCategoryIds` → `unsupported`, erfolgreiche Leseantwort ohne Rohwert. Änderung der Liste wird abgelehnt; Speichern eines anderen Feldes lässt die Liste unverändert.
  - ungültiges oder doppeltes `source` → `unsupported`, kein Write
  - `null` für `newsSections` entfernt nur `categoriesNews`
  - Konflikt bei fremder Änderung der Liste → `review`

## 2. Route und Navigation

- [ ] 2.1 `packages/routing/src/route-paths.ts`: `appModuleNews: '/app-configuration/modules/news'`; Bindings wie `appModuleWeather`.
- [ ] 2.2 Breadcrumbs „Anwendungen / App / Module“ › „Nachrichten“; Seitenleiste bleibt auf „Module“.
- [ ] 2.3 Kachel „Nachrichten“ (Icon `news`) in der Modul-Übersicht verlinken.
- [ ] 2.4 Tests: `breadcrumbs.test.ts`, `app-route-bindings.test.tsx`, `packages/routing/src/app.routes.test.tsx`.

## 3. Oberfläche

- [ ] 3.1 `-news-form.tsx` nach Figma-Seite „App · Nachrichten“ (Ansichten aus „Gestaltungsvorlage“, einschließlich „Smartphone“ und „Ältere Version“) und `design.md` → „Oberfläche“; Komponenten nur aus `@sva/studio-ui-react`.
- [ ] 3.2 Datumsformat-Auswahl mit „Eigenes Format: …“ für Bestandswerte außerhalb der Liste.
- [ ] 3.3 Tabs „Anzeige“ / „Nachrichtenbereiche“; Bereiche als `Disclosure` untereinander, nur einer geöffnet, Reihenfolge per „Nach oben“ / „Nach unten“ (tastaturbedienbar, Fokus folgt dem Bereich), Hinzufügen öffnet den neuen Bereich, Entfernen mit Rückfrage beim letzten Bereich, Bereich mit Fehler öffnet sich beim Speichern.
- [ ] 3.4 Kategorien über `listNewsCategories` aus dem Plugin `news` (oder gemeinsamen Client) laden; unbekannte IDs anzeigen und erhalten; Lade- und Fehlerzustand.
- [ ] 3.5 Hinweis, wenn `homeScreenConfig` eigene Nachrichtenbereiche enthält.
- [ ] 3.6 Texte unter `interfaces.appConfiguration.news.*` in DE und EN.
- [ ] 3.7 Komponententests: fehlende Werte, eigenes Format, Validierung Pflichttexte und Zahl, Umsortieren, Hinzufügen/Löschen, Speichern ohne Änderung schreibt nicht, Konflikt, Schreibschutz ohne `.update`.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: Pfade als im Studio bearbeitbar kennzeichnen.
- [ ] 4.2 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Nachrichten.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-news-configuration --strict`.
- [ ] 5.2 Tastatur-, Fokus- und Screenreader-Prüfung (Liste, Reihenfolge, Auswahlfelder) und Smartphone-Ansicht (Frame „Smartphone“: Auswahlfeld statt Reitern).
- [ ] 5.3 Abnahme auf Dev, getrennt dokumentiert: (a) Speicherung per Readback, (b) App-Wirkung in einer Test-App (Datumsformat, Anzahl, Bereiche auf der Startseite und in den Merklisten), (c) fachliche Abnahme durch Carsten.
