[Tracking in GitHub Issue #2193](https://github.com/smart-village-solutions/sva-studio/issues/2193)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag (inkl. Entscheidungen 8, 10, 11), `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Plugin anlegen (Planungskennung `app-sue`) mit Lese- und Schreibrecht, Aktivierung je Mandant.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Registereinträge nach `design.md` → „Felder“ mit Mindest-App-Version.
- [ ] 1.2 Dokumenttyp `sueReportProgress` (Liste als Wurzel) als Folgedokument nach Vertrag Entscheidung 11.
- [ ] 1.3 Tests:
  - fehlende Werte werden nicht geschrieben
  - Schritte: nur `title`/`subtitle` ändern; `content`, `inputs`, `requiredInputs`, `subtitleAlt` bleiben; Anlegen, Entfernen, Umsortieren → `invalid`
  - nur `globalSettings` geändert → `sueReportProgress` wird nicht geschrieben
  - fehlende `sueReportProgress` → wird nicht angelegt
  - Feedback-Texte: nur einer gesetzt oder einer einzeln geleert → `invalid`; Entfernen löscht `feedbackFormTexts` nur ohne weitere Schlüssel. Ein Reset mit unbekanntem Schlüssel ergibt `invalid`. Vorbelegte Sterne außerhalb 0–5 oder mit Nachkommastellen ergeben `invalid`
  - geleertes Textfeld → Schlüssel wird entfernt
  - `settings.sue` fehlt oder ist leer → `rejected` (`sueNotConfigured`), nichts geschrieben
  - `settings.sue.apiConfig` bleibt bei jeder Änderung erhalten und steht in keiner Antwort
  - Mindest-App-Version → `rejected` (`belowMinAppVersion`)
  - Rechte: Rolle ohne Plugin-Recht → `rejected` (`forbiddenField`); Plugin inaktiv → abgewiesen

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/modules/defect-reports` mit Plugin aktiv und Leserecht des Plugins.
- [ ] 2.2 Kachel „Mängelmelder“ in `appModuleTiles`; Breadcrumbs „Anwendungen / App / Module“ › „Mängelmelder / SUE“.
- [ ] 2.3 Tests für Route, Kachel und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · Mängelmelder / SUE“ (Frames 02, 03, 05, 06); Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Reiter „Meldeablauf“ und „Abschluss“, ein Speichern.
- [ ] 3.3 Texte in DE und EN.
- [ ] 3.4 Komponententests: Hilfetexte ohne Angabe, Hinweis ohne Felder bei fehlendem `settings.sue`, `null` beim Status und bei „Vorbelegte Sterne“, Feedback-Texte als Gruppe, Schreibschutz ohne Schreibrecht.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Pfade kennzeichnen, `sueReportProgress` als Dokumenttyp.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin Mängelmelder / SUE.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Mängelmelder / SUE.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-defect-reports-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback beider Dateien und Wirkung in einer Test-App.
