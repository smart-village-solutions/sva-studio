[Tracking in GitHub Issue #2184](https://github.com/smart-village-solutions/sva-studio/issues/2184)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Plugin anlegen (Planungskennung `app-search-filters`) mit Lese- und Schreibrecht, Aktivierung je Mandant.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Registereinträge nach `design.md` → „Felder“; `settings.search` als Objekt-Schalter nach Vertrag Entscheidung 12.
- [ ] 1.2 Bearbeitbare Überschriften zusammen schreiben und Mehrfachauswahl als Menge vergleichen. Test: Bei fehlendem `filter` vor App 5.0.0 „Touren“ abwählen und speichern, ohne `generic_item` anzulegen. Reset der Überschriftengruppe mit unbekannten oder versionsbedingt gesperrten Schlüsseln client- und serverseitig ablehnen. Tests für die erfolgreiche Rücksetzung und den Erhalt gesperrter Bestandswerte.
- [ ] 1.3 Tests:
  - fehlende Werte werden nicht geschrieben
  - Ausschalten schreibt `settings.search: false`; Einschalten ohne Objekt schreibt `{}`
  - leere Auswahl → `invalid`; nur umsortiert → kein Write; unbekannter Bestandswert bleibt
  - eine geänderte Überschrift schreibt alle fünf; in Varianten vor 5.0.0 ohne fehlendes `genericItem`
  - `generic_item` bzw. `genericItem` neu unter 5.0.0 und jedes Feld unter 4.1.2 → `rejected` (`belowMinAppVersion`)
  - `search.*` an der Wurzel, `texts.abort`, `texts.recordsTypes`, `categories` bleiben unverändert
  - Rechte: nur Rechte des Studio-Plugins `search` oder `application-workspace.settings.*` → `rejected` (`forbiddenField`); Plugin inaktiv → abgewiesen

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/search` mit Plugin aktiv und Leserecht des Plugins.
- [ ] 2.2 Seitenleisten-Eintrag „Suchen & Filtern“ unter „App“, sichtbar mit dem Leserecht des Plugins; Breadcrumbs „Anwendungen / App“ › „Suchen & Filtern“.
- [ ] 2.3 Tests für Route, Seitenleiste und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · Suchen & Filtern“; Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Hilfetexte „Ohne Angabe gilt: …“ je Variante nach `design.md` Entscheidung 4.
- [ ] 3.3 Texte in DE und EN.
- [ ] 3.4 Komponententests für Schalter, Eingaben, Hilfetexte je Variante und Schreibschutz ohne Schreibrecht.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Such-Pfade kennzeichnen.
- [ ] 4.2 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/06-app-und-abfallkalender.md`: Abschnitt „App › Suchen & Filtern“.
- [ ] 4.3 arc42 `docs/architecture/05-building-block-view.md`: Plugin Suchen & Filtern.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-search-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback der Datei und Wirkung in einer Test-App ab 5.0.0.
