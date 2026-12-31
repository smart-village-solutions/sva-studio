[Tracking in GitHub Issue #2182](https://github.com/smart-village-solutions/sva-studio/issues/2182)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Plugin anlegen (Planungskennung `app-design`) mit Lese- und Schreibrecht, Aktivierung je Mandant; Katalog und verwaltete Grants nach ADR-049 ergänzen. Feldumzug erst nach der bestätigten Rollenklärung aus Vertrag Entscheidung 1.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Registereinträge nach `design.md` → „Felder“; `tileTitleLines` von `application-workspace` zum Design-Plugin umhängen.
- [ ] 1.2 Umrechnung Sekunden ↔ Millisekunden und Bildformat ↔ „Breite:Höhe“.
- [ ] 1.3 Tests:
  - fehlende Werte werden nicht geschrieben
  - Zeilen außerhalb 1 bis 5 → `invalid`
  - Bildformat 16 und 9 → `"16:9"`; keine ganze Zahl → `invalid`
  - Bilderwechsel 6 → 6000
  - Pause-Position nur `left` / `right` und `top` / `bottom`
  - Icon-Set nur `tabler` oder `fontawesome6`, als Zeichenkette; anderer neuer Wert → `invalid`; Liste oder anderer Wert im Bestand bleibt; unter 5.0.0 → `rejected` (`belowMinAppVersion`)
  - andere Schlüssel unter `appDesignSystem` und `settings` bleiben erhalten
  - Mindest-App-Version → `rejected` (`belowMinAppVersion`)
  - Rechte: Rolle nur mit `application-workspace.settings.*` → `rejected` (`forbiddenField`); Rolle mit Rechten eines anderen Moduls → `rejected`; Request mit Feldern aus Design und Allgemein ohne Allgemein-Recht → ganzer Request `rejected`; Plugin inaktiv → abgewiesen

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/design` mit Plugin aktiv und Leserecht des Plugins.
- [ ] 2.2 Seitenleisten-Eintrag „Design“ unter „App“, sichtbar mit dem Leserecht des Plugins (nicht nur mit `application-workspace.settings.read`); Breadcrumbs „Anwendungen / App“ › „Design“.
- [ ] 2.3 „Zeilen für Kacheltitel“ aus `-form.tsx` entfernen. Ist auch „Alternative Standortwahl“ schon umgezogen, das Formular ganz entfernen; Datei- und Versionswahl mit Kopieren und Löschen bleibt.
- [ ] 2.4 Tests für Route, Seitenleiste (nur Design-Leserecht sieht den Eintrag) und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · Design“; Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Reiter Kacheln, Überschriften, Bilder, Icons; Hinweise an Kachelgröße und Bildformat.
- [ ] 3.3 Speicherleiste wie Wetter: „Einstellungen speichern“ nur, wenn es etwas zu speichern gibt.
- [ ] 3.4 Texte in DE und EN.
- [ ] 3.5 Komponententests für Eingaben, Hinweise und Schreibschutz ohne Schreibrecht.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Pfade kennzeichnen.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin Design.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-design-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback der Datei und Wirkung in einer Test-App.
