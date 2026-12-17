[Tracking in GitHub Issue #2188](https://github.com/smart-village-solutions/sva-studio/issues/2188)

## 0. Vorbereitung

- [x] 0.1 Prüfen, ob `add-app-weather-configuration` (Modul-Übersicht, `stringField`) umgesetzt ist (inkl. Versionswähler); sonst deren Grundlagen mitliefern.
- [ ] 0.2 Offene Fragen aus `design.md` bestätigen lassen; Annahmen gelten bis dahin.
- [x] 0.3 Prüfen, ob `add-app-configuration-module-contract` (Feldregister, Rechte je Feld, Listenfelder; ADR-073) umgesetzt ist; sonst zuerst umsetzen. (Korrektur Review, Carsten, 08.12.2026) (16.12.2026: Grundlagen auf `main`, Listenfeld mit fester Struktur aus #2580; Hinzufügen, Entfernen, Umsortieren und Unterschlüssel kommen hier, Umsetzungsentscheidung 5.)
- [x] 0.9 Plugin `news`: Actions `news.appConfiguration.read` / `.update` ergänzen und im Host serverseitig je Feld prüfen; Registereinträge aus `design.md` → „Feldregister“ (inkl. Mindest-App-Versionen). (Korrektur Review, Carsten, 08.12.2026)
- [x] 0.10 Tests Rechte (nach Vertrag, Testhelfer je Plugin) (Korrektur Review, Carsten, 08.12.2026):
  - nur `news.appConfiguration.read` → Projektion enthält nur Nachrichten-Felder
  - Request mit `newsLimit` und `tileTitleLines` bei nur Nachrichtenrechten → `rejected`, kein Write
  - nur `weather.appConfiguration.*` oder nur `news.read` → kein Nachrichten-Feld lesbar oder schreibbar
  - Plugin `news` inaktiv → Seite, API und Kachel abgewiesen
  - Variante vor 5.0.0: Änderung an `newsListDateFormat` → `rejected` (`belowMinAppVersion`); Variante vor 3.0.0: Änderung an `indexCategoryIds` → `rejected`

## 1. Verträge und Abgleich (`packages/sva-mainserver`)

- [x] 1.1 `src/app-configuration.ts`: `newsListDateFormat`, `newsDetailDateFormat` (`stringField`), `newsLimit` (`numberField`, Save max 50), `newsSections` (neue Listen-Feldart) in Fields-, Save- und Choices-Schema; `newsHomeOverride` nur in der Projektion. Leseschema ohne `.trim()` und ohne Grenzen; Save-Schema: Änderungen als `{ set }` oder `{ remove: true }`, nie `null` (Korrektur Review, Carsten, 08.12.2026); Datumsformate als enum der drei Formate; `newsLimit` 1–50; `newsSections` `.min(1).max(20)` (Obergrenze nur, wenn die Liste länger wird); Kategorie-IDs Zahl oder Ziffern-Text; `categoryButton` optional. (Korrektur Review, Carsten, 08.12.2026)
- [x] 1.2 `src/server/app-configuration-reconciliation.ts`: vier Pfade in `paths`, Projektion in `readAppConfigurationFields`, Schreiben der Liste über `origin` nach Vertrag (Listenfelder), tiefer Vergleich statt `!==`; `newsHomeOverride` aus `homeScreenConfig` ableiten. (Korrektur Review, Carsten, 08.12.2026)
- [x] 1.3 Tests in `app-configuration-reconciliation.test.ts`:
  - fehlende Werte → `missing`, kein Default
  - eigenes Datumsformat wird gelesen und bei unveränderter Auswahl nicht geschrieben
  - `limitNews` setzen ändert nur diesen Schlüssel, alle anderen Bytes bleiben gleich
  - Umsortieren zweier Bereiche (ohne fremde Änderung) erhält `rootRouteName`, `parentCategoryId` und unbekannte Schlüssel je Eintrag
  - neuer Bereich (`origin: null`) enthält nur die bearbeiteten Schlüssel; leerer Button-Text → kein `categoryButton`
  - `categoryId` und IDs in `indexCategoryIds` als String bleiben String, wenn unverändert; String-IDs sperren die Liste nicht
  - `categoriesNews` fehlt → `missing`; Nicht-Array, `[]`, Nicht-Objekt, falscher Typ eines bearbeiteten Schlüssels oder doppelter Schlüssel im Eintrag → `unsupported`, erfolgreiche Leseantwort ohne Rohwert. Änderung der Liste wird abgelehnt; Speichern eines anderen Feldes lässt die Liste unverändert.
  - fehlende Titel, mehr als 20 Einträge oder Texte über 80 Zeichen im Bestand → `value`, Speichern anderer Bereiche möglich; Pflichttexte und Längen nur für neue und geänderte Einträge
  - `newsSections: []` → `invalid`, kein Write; `{ remove: true }` für `newsSections` entfernt nur `categoriesNews`; `null` als Änderung wird vom Schema abgelehnt
  - 21 Bereiche bei 20 im Bestand → `invalid`; Bestand mit 25 Bereichen bleibt bearbeitbar, solange die Liste nicht länger wird
  - ungültiges oder doppeltes `origin` → `rejected`, kein Write; andere Kennung (`categoryId` + `categoryTitle`) im Mainserver → Konflikt der ganzen Liste (Umsetzungsentscheidung 3)
  - Konflikt bei fremder Änderung der Liste → `review` nur mit `mainserver`; fremdes Einfügen an Index 0, dann `choices: studio` → `rejected` (`listConflict`), kein Write
  - wertgleiche Liste mit anderer Formatierung im Rohtext → kein Write
  - `newsListDateFormat: "YYYY"` und `newsLimit: 51` → `invalid` mit Feldfehler, kein Write; `limitNews: 80` im Bestand blockiert das Speichern eines Datumsformats nicht
  - `newsHomeOverride`: `true` bei Nachrichtenblock mit `categoriesNews` oder `limitNews` in `homeScreenConfig`, sonst `false`
  - `globalSettings` fehlt → Hinweis nach Vertrag, kein Anlegen (Korrektur Review, Carsten, 08.12.2026)
- [x] 1.4 `src/server/categories-route.ts`: Lookup-Sonderregel `newsLookup` wie `jobLookup` für `dataType=news_item` ohne `view` mit `news.appConfiguration.read` (Plugin aktiv), Antwort nur `id` und `name`; Tests: nur Modulrecht → 200 mit `id`/`name`, ohne beide Rechte → 403, mit `view` weiter `categories.read`. (Korrektur Review, Carsten, 08.12.2026)

## 2. Route und Navigation

- [x] 2.1 `packages/routing/src/route-paths.ts`: `appModuleNews: '/app-configuration/modules/news'`; Bindings wie `appModuleWeather`. Guard, `requiredModuleIds` (`app`, `news`) und `requiredPermissions` (`news.appConfiguration.read`) in `packages/routing/src/app-admin-route-definitions.ts`. (Korrektur Review, Carsten, 08.12.2026)
- [x] 2.2 Breadcrumbs „Anwendungen / App / Module“ › „Nachrichten“; Seitenleiste bleibt auf „Module“.
- [x] 2.3 Kachel „Nachrichten“ (Icon `news`) in der Modul-Übersicht verlinken.
- [x] 2.4 Tests: `breadcrumbs.test.ts`, `app-route-bindings.test.tsx`, `packages/routing/src/app.routes.test.tsx`; Direktaufruf ohne Leserecht und bei inaktivem Plugin `news` abgewiesen.

## 3. Oberfläche

- [x] 3.1 `-news-form.tsx` nach Figma-Seite „App · Nachrichten“ (Ansichten aus „Gestaltungsvorlage“, einschließlich „Smartphone“ und „Ältere Version“) und `design.md` → „Oberfläche“; Komponenten nur aus `@sva/studio-ui-react`.
- [x] 3.2 Datumsformat-Auswahl mit „Eigenes Format: …“ für Bestandswerte außerhalb der Liste.
- [x] 3.3 Tabs „Anzeige“ / „Nachrichtenbereiche“; Bereiche als `Disclosure` untereinander, nur einer geöffnet, Reihenfolge per „Nach oben“ / „Nach unten“ (tastaturbedienbar, Fokus folgt dem Bereich), Hinzufügen öffnet den neuen Bereich, Entfernen mit Rückfrage beim letzten Bereich, Bereich mit Fehler öffnet sich beim Speichern. „Nach oben“ / „Nach unten“ am Rand sichtbar und ausgegraut (Ausnahme, `design.md` Entscheidung 9); Entfernen des letzten Bereichs entfernt nach Rückfrage den Schlüssel, nie `[]`. Reiter mit Icons `eye` / `category`. (Korrektur Review, Carsten, 08.12.2026)
- [x] 3.4 Kategorien über `listNewsCategories` aus dem Plugin `news` (oder gemeinsamen Client) laden, mit Lookup aus 1.4; unbekannte IDs anzeigen und erhalten; Lade- und Fehlerzustand.
- [x] 3.5 Hinweis, wenn `newsHomeOverride` `true` ist (Projektionsfeld aus 1.2). (Korrektur Review, Carsten, 08.12.2026)
- [x] 3.6 Texte unter `interfaces.appConfiguration.news.*` in DE und EN.
- [x] 3.7 Komponententests: fehlende Werte, eigenes Format, Validierung Pflichttexte und Zahl, Umsortieren, Hinzufügen/Löschen, Speichern ohne Änderung schreibt nicht, Konflikt (nur „Stand im Mainserver übernehmen“ für die Bereiche), Schreibschutz ohne `.update`, „Ältere Version“ schreibgeschützt ohne Aktionen, „Wirkt erst ab App 5.0.0.“ bei den Datumsformaten, „Kategorie mit ID … (keine Nachrichtenkategorie)“ bleibt erhalten, optionaler Button-Text, Reihenfolge-Buttons am Rand ausgegraut, Hinweis bei `newsHomeOverride`. (Korrektur Review, Carsten, 08.12.2026) Variante „App 2.1.0 bis vor 3.0.0“ nach „Diese Version bearbeiten“: „Weitere Kategorien für die Übersicht“ in jedem Bereich schreibgeschützt mit „Wirkt erst ab App 3.0.0.“, Request mit geändertem `indexCategoryIds` → Meldung zu `rejected` (Korrektur Review, Carsten, 08.12.2026).

## 4. Dokumentation

- [x] 4.1 `docs/reference/static-jsons-mainserver-app.md`: Pfade als im Studio bearbeitbar kennzeichnen.
- [x] 4.2 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Nachrichten.
- [x] 4.3 arc42 `docs/architecture/` Abschnitte 05 und 08 ergänzen (Plugin `news` im Feldregister, Kategorien-Lookup mit Modulrecht); Verweis auf ADR-073. (Korrektur Review, Carsten, 08.12.2026)

## 5. Nachweise

- [x] 5.1 Gates: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-news-configuration --strict`.
- [ ] 5.2 Tastatur-, Fokus- und Screenreader-Prüfung (Liste, Reihenfolge, Auswahlfelder) und Smartphone-Ansicht (Frame „Smartphone“: Auswahlfeld statt Reitern). *Tastatur, Fokus und Smartphone lokal geprüft (16.12.2026, Umsetzungsentscheidung 21); offen: Prüfung mit echtem Screenreader auf Dev.*
- [ ] 5.3 Abnahme auf Dev, getrennt dokumentiert: (a) Speicherung per Readback, (b) App-Wirkung in einer Test-App (Datumsformat, Anzahl, Bereiche auf der Startseite und in den Merklisten), (c) fachliche Abnahme durch Carsten.
