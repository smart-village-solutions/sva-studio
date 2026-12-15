[Tracking in GitHub Issue #2203](https://github.com/smart-village-solutions/sva-studio/issues/2203)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag (inkl. Listenfelder), `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Plugin anlegen (Planungskennung `participation`) mit Lese- und Schreibrecht, Aktivierung je Mandant.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Dokumenttyp `participationProjectHome` (Objekt als Wurzel).
- [ ] 1.2 Registereinträge nach `design.md` → „Feldregister Beteiligungsprojekte“ in eigener Datei `app-configuration-register-participation.ts`, Mindest-App-Version 5.0.0.
- [ ] 1.3 Tests:
  - fehlende Werte werden nicht geschrieben; `null` je Feld nach `design.md`, Entscheidung 5
  - geleertes Textfeld entfernt den Schlüssel; „Festlegung entfernen“ entfernt `featuredLimit` oder `featuredOrder` und zeigt den jeweiligen App-Standard
  - fehlende `participationProjectHome` wird nicht angelegt
  - `featuredOrder`: nur Werte nach `design.md`, Entscheidung 7; unbekannter Bestandswert bleibt
  - nicht angezeigte Schlüssel (auch `categoryOrder`, `hiddenCategoryIds`) und `participationProjectHomeCarousel` bleiben unverändert
  - Variante vor 5.0.0 → `rejected` (`belowMinAppVersion`)
  - Rechte: ohne Plugin-Recht oder bei inaktivem Plugin abgewiesen; Request mit Feldern anderer Module → ganzer Request `rejected`

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/modules/participation` mit Plugin aktiv und Leserecht; Leserecht in `appModuleReadPermissions`.
- [ ] 2.2 Kachel „Beteiligungsprojekte“ in der Modul-Übersicht; Breadcrumbs „Anwendungen / App / Module“.
- [ ] 2.3 Tests für Route, Kachel und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · Beteiligungsprojekte“ mit den Reitern „Übersicht“ und „Kategorien“; Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Hilfetexte mit dem App-Standard („Ohne Angabe gilt: …“).
- [ ] 3.3 Texte in DE und EN.
- [ ] 3.4 Komponententests für Werte ohne Angabe, `null`, Auswahl `featuredOrder`, „Festlegung entfernen“ an `featuredLimit` und `featuredOrder`, fehlende `participationProjectHome` (Hinweis ohne Felder, kein Anlegen) und Schreibschutz ohne Schreibrecht.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: Abschnitt `participationProjectHome`, bearbeitbare und erhaltene Pfade kennzeichnen.
- [ ] 4.2 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Beteiligungsprojekte mit Wirkung nach Herunterziehen der Startseite oder am Folgetag.
- [ ] 4.3 arc42 `docs/architecture/05-building-block-view.md`: Plugin Beteiligungsprojekte, Dokumenttyp `participationProjectHome`.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-participation-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback und Wirkung in einer Test-App 5.0.0.
