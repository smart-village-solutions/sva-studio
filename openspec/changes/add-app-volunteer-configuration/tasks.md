[Tracking in GitHub Issue #2197](https://github.com/smart-village-solutions/sva-studio/issues/2197)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Plugin anlegen (Planungskennung `app-volunteer`) mit Lese- und Schreibrecht, Aktivierung je Mandant.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Registereinträge nach `design.md` → „Feldregister Ehrenamt“.
- [ ] 1.2 Drei Dokumenttypen mit Liste als Wurzel wie `voucherHome`; Abgleich je Eintrag mit Kennung `routeName` + `params.query` (Vertrag Entscheidung 8).
- [ ] 1.3 Mehrere Dateien in einem Speichern nach Vertrag Entscheidung 11.
- [ ] 1.4 Tests:
  - Umsortieren und Beschriftung ändern erhalten Ziel, `params.title`, `tile` und unbekannte Schlüssel
  - geleertes `title` oder `accessibilityLabel` → Schlüssel nur bei verbleibendem zugänglichen Namen entfernt. Letztes Label löschen → `invalid`. Umsortieren erhält namenlosen Altbestand
  - Hinzufügen oder Entfernen im Request → `rejected` (`tileStructureChanged`), Zieländerung → `rejected` (`invalidOrigin`), kein Write
  - Variante endet bei oder unter der Mindest-App-Version (Schalter 3.0.0, Kacheln 3.0.5; je Bereich der eigenen Variante) → `rejected` (`belowMinAppVersion`), kein Write
  - `hdvt.events` fehlend oder `null` → aus, kein Write ohne Änderung; Einschalten ohne `hdvt` legt ihn an, `hdvt.reporting` bleibt
  - nur `volunteerPersonalTiles` geändert → nur diese Datei wird geschrieben
  - fehlende Kachel-Datei → wird nicht angelegt
  - Rechte: ohne Schreibrecht oder Plugin inaktiv → abgewiesen

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/modules/volunteer` mit Plugin aktiv und Leserecht; Kachel „Ehrenamt“ in der Modul-Übersicht; Breadcrumbs „Anwendungen / App / Module“.
- [ ] 2.2 Tests für Route, Übersicht und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · Ehrenamt“; Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Texte in DE und EN.
- [ ] 3.3 Komponententests: Beschriftung, Reihenfolge, Schalter, Schreibschutz ohne Schreibrecht.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: Kachel-Dateien und `hdvt.events` als bearbeitbar bzw. erhalten kennzeichnen.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin Ehrenamt.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Ehrenamt.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-volunteer-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung.
- [ ] 5.3 Abnahme auf Dev: Readback aller Dateien und Wirkung in einer Test-App mit HumHub-Anbindung.
