[Tracking in GitHub Issue #2191](https://github.com/smart-village-solutions/sva-studio/issues/2191)

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob `add-app-configuration-module-contract` (Feldregister mit `document`, Rechte je Feld, `rejected`/`invalid`, Listenfelder) und ADR-073 umgesetzt sind; sonst zuerst umsetzen.
- [ ] 0.2 Prüfen, ob `add-app-weather-configuration` und das Listenfeld aus `add-app-news-configuration` umgesetzt sind; sonst Grundlagen mitliefern.
- [ ] 0.3 Offene Fragen aus `design.md` bestätigen lassen, insbesondere `categoryIds`, Grenze 50 für `limit` und Konfliktentscheidungen je Kachel und Schlüssel mit Daniel.
- [x] 0.4 Figma-Frame „Ältere Version“ von „App 2.1.0 bis vor 3.0.0“ auf „App 4.0.0 bis vor 5.0.0“ umbeschriften, damit die Felder darin wirken (wie Spec-Szenario „Ältere Version ab 4.0.0“; wie Wetter Aufgabe 0.6) (Korrektur Review, Carsten, 08.12.2026).

## 1. Vertrag und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Neuer Dokumenttyp `voucherHome` mit Liste als Wurzel: Name exakt `voucherHome`, Projektion neben `globalSettings` (heute nur `/^globalsettings$/i` in `service-app-configuration.ts`); kein Anlegen der Datei.
- [ ] 1.2 Registereinträge `voucherTiles` und Kachelfelder nach `design.md` → „Feldregister“ (Plugin `vouchers`, Mindest-App-Version 4.0.0).
- [ ] 1.3 Lese-, Save- und Konfliktschema für `voucherTiles` aus dem Register: `origin`, `editable`, `target`, `categoryId`, `categoryCount`; Leseschema ohne Grenzen; Feldzustände je Kachelfeld nach `design.md`; Bild-URL-Regeln (https, keine Zugangsdaten, max. 2048) und Grenzen nur für geänderte Felder.
- [ ] 1.4 Abgleich für Listenwurzel: Struktur vergleichen (Anzahl, Reihenfolge, Kennung je Index: `routeName`, `params.query`, `queryVariables.categoryId`, `queryVariables.categoryIds`); gleich und Kennungen eindeutig → nur geänderte Schlüssel je Index schreiben, Konflikt je Schlüssel; ungleich oder Kennung doppelt → normale Listenregel: Konflikt nur, wenn sich die Liste seit dem Laden im Mainserver geändert hat, dann nur `mainserver` (Korrektur Review, Carsten, 08.12.2026); `queryVariables` bei Bedarf anlegen; Schlüssel entfernen statt `null` schreiben.
- [ ] 1.5 Tests Dokument und Abgleich:
  - fehlende Datei → `missing`; ein Abgleich mit Änderungen schreibt nicht und legt keine Datei an
  - `[]` → leere Liste, kein Write; Wurzel Objekt, `null` oder doppelter Schlüssel → nicht lesbar, kein Write
  - Bearbeiten einer Kachel lässt andere Kacheln und nicht bearbeitete Schlüssel (`categoryId`, `categoryIds`, `skipResourceFilters`, unbekannte) wertgleich
  - zwei Kacheln mit gleicher Kennung (z. B. beide ohne Kategorie) → Listenregel: fremde Änderung → `review` nur mit `mainserver`, `studio` → `rejected` (`listConflict`); ohne fremde Änderung → `saved` (Korrektur Review, Carsten, 08.12.2026)
  - fremde Änderung von `categoryId` einer Kachel → Struktur geändert, Listenkonflikt
  - fremde Änderung an anderem Schlüssel oder anderer Kachel bei gleicher Struktur → `saved`, fremder Wert bleibt
  - fremde Änderung am selben Schlüssel → `review` nur für diesen Schlüssel, `studio` und `mainserver` erlaubt
  - geänderte Anzahl, Reihenfolge oder Ziel → `review` für die Liste; `choices: studio` → `rejected` (`listConflict`)
  - Kachel mit anderem Ziel geändert → `rejected` (`tileNotEditable`)
  - Feldzustände: `showFilter: null` → wie fehlend (an); `limit: "20"`, `params`/`queryVariables` kein Objekt, doppelter Schlüssel, `order: "random"` → `unsupported`, unverändert; `order: null` → Zustand `null` (Vertrag), nicht `unsupported`; bleibt ohne Änderung erhalten (Korrektur Review, Carsten, 08.12.2026)
  - `limit: 500` im Bestand bleibt bei Änderung eines anderen Felds; geändertes `limit` 1–50, leer entfernt den Schlüssel
  - Screenreader-Text Pflicht nur bei geänderter Kachel, 1–200 Zeichen; Bestandskachel ohne Label sperrt nicht
  - Leeren von `title` entfernt den Schlüssel; gesetztes `tile` leeren → `invalid`; `headerImage` und `order` entfernen
  - Bild-URL mit `http`, Zugangsdaten oder über 2048 Zeichen → `invalid`
  - Variante unter 4.0.0 → Änderung `rejected` (`belowMinAppVersion`)
  - unbekannte gültige Sortierung bleibt erhalten

## 2. Autorisierung und Plugin

- [ ] 2.1 `packages/plugin-vouchers/src/plugin.tsx`: Actions `vouchers.appConfiguration.read` / `.update` mit Titeln in DE und EN ergänzen; Standard nur `system_admin` (wie die bestehenden Rechte, Z. 49); in der Rollenverwaltung anzeigen.
- [ ] 2.2 Im gemeinsamen Serverpfad `app-configuration-sync.server.ts` die Felder von `voucherHome` nach dem Vertrag autorisieren: Plugin `vouchers` aktiv, Leserecht für Projektion, Schreibrecht für Änderungen und Konfliktentscheidungen; Datei-ID an den Namen `voucherHome` binden.
- [ ] 2.3 Tests (wie Wetter 1.5):
  - allgemeine Actions `application-workspace.settings.*` allein gewähren keinen Zugriff auf `voucherHome`
  - nur `vouchers.appConfiguration.read` lässt nur die Projektion zu; Änderungen → `rejected`
  - Lese- und Schreibrecht können nur Felder von `voucherHome` ändern
  - ID einer fremden Datei (`globalSettings`, `voucherhome`) → `rejected` (`foreignDocument`)
  - Wetterrecht gewährt keinen Zugriff auf `voucherHome`; Gutschein-Recht keinen auf `globalSettings`
  - Plugin `vouchers` inaktiv → Seite und Request abgewiesen (`pluginInactive`)
  - Rollenverwaltung zeigt die neuen Actions; nur `system_admin` hat sie standardmäßig

## 3. Route und Navigation

- [ ] 3.1 `appModuleVouchers: '/app-configuration/modules/vouchers'`; Bindings wie `appModuleWeather`.
- [ ] 3.2 `vouchers.appConfiguration.read` in `appModules.requiredAnyPermissions` aufnehmen.
- [ ] 3.3 Breadcrumbs „Anwendungen / App / Module“ › „Gutscheine“; Seitenleiste bleibt auf „Module“.
- [ ] 3.4 Kachel „Gutscheine“ (Icon `ticket`) auf der Übersicht verlinken, nur bei aktivem Plugin und Leserecht.
- [ ] 3.5 Tests: `breadcrumbs.test.ts`, `app-route-bindings.test.tsx`, `packages/routing/src/app.routes.test.tsx`; Rolle nur mit `vouchers.appConfiguration.read` sieht „Module“ und nur die Kachel „Gutscheine“; Direktaufruf ohne Recht oder bei inaktivem Plugin abgewiesen.

## 4. Oberfläche

- [ ] 4.1 `-vouchers-form.tsx` nach Figma-Seite „App · Gutschein“ (Ansichten aus „Gestaltungsvorlage“, einschließlich „Smartphone“ und „Ältere Version“); Komponenten nur aus `@sva/studio-ui-react`.
- [ ] 4.2 Ein Reiter je Kachel ohne Icon in der Reihenfolge der Datei, Beschriftung nach `design.md` Entscheidung 1, Fehlermarkierung am Reiter, einheitliche Feldzeile; kein Hinzufügen, Entfernen oder Umsortieren.
- [ ] 4.3 Bildauswahl über die Medienauswahl oder Adresse mit Prüfung nach `design.md` Entscheidung 6.
- [ ] 4.4 Beschriftungen und Hinweise: „Höchstzahl angezeigter Gutscheine“, „Bild der Gutschein-Startseite“, feste Kategorie, Symbol statt Kachelbild, Personalisierung (`design.md` Entscheidungen 8, 10, 11).
- [ ] 4.5 Schreibgeschützte Darstellung für Kacheln mit anderem Ziel, `unsupported`-Felder, fehlendes `.update` und Varianten unter 4.0.0.
- [ ] 4.6 Hinweise für fehlende Datei, leere Liste und nicht lesbare Datei.
- [ ] 4.7 Texte unter `interfaces.appConfiguration.vouchers.*` in DE und EN.
- [ ] 4.8 Komponententests:
  - Pflicht-Screenreader-Text nur bei geänderter Kachel; Speicherleiste zeigt Hinweis statt Speichern-Button
  - Sortierung inkl. „Eigene Sortierung“; Zahlgrenzen; Leeren und „Festlegung entfernen“ je Feld; Bild-URL-Fehler
  - Reiter je Kachel; Fehlermarkierung am Reiter beim Speichern und bei `invalid`
  - fremde Kachel; `unsupported`-Feld schreibgeschützt mit Hinweis „nicht unterstützt“
  - fehlende Datei, leere Liste, nicht lesbare Datei
  - Speichern ohne Änderung schreibt nicht
  - Schreibschutz ohne `.update`
  - Hinweis zur Version: grün bei aktueller, gelb mit Aktionen bei älterer Variante, Hinweis bei Variante unter 4.0.0
  - Konfliktauflösung: je Schlüssel mit beiden Optionen; bei geänderter Struktur nur „Stand im Mainserver übernehmen“
  - Hinweise feste Kategorie, Symbol, Personalisierung

## 5. Dokumentation

- [ ] 5.1 `docs/reference/static-jsons-mainserver-app.md`: `voucherHome` als im Studio bearbeitbar eintragen.
- [ ] 5.2 `docs/reference/vouchers.md`: Abschnitt „Gutschein-Startseite in der App“.
- [ ] 5.3 arc42: `docs/architecture/05-building-block-view.md` (Dokumenttyp `voucherHome`, Registereinträge Plugin `vouchers`) und `08-cross-cutting-concepts.md` (Listenwurzel, Abgleich je Kachel und Schlüssel); Verweis auf ADR-073.
- [ ] 5.4 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Gutschein.

## 6. Nachweise

- [ ] 6.1 Gates: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-vouchers-configuration --strict`.
- [ ] 6.2 Tastatur-, Fokus- und Screenreader-Prüfung und Smartphone-Ansicht (Frame „Smartphone“: Auswahlfeld statt Reitern).
- [ ] 6.3 Abnahme auf Dev: (a) Speicherung per Readback, (b) App-Wirkung in einer Test-App: Kachelbild, Titel der Gutscheinliste, Kategorie-Auswahl, Höchstzahl, Sortierung; Bild der Gutschein-Startseite nach Anmeldung über „Anmelden“ in der Liste dieser Kachel, (c) fachliche Abnahme durch Carsten.
