[Tracking in GitHub Issue #2195](https://github.com/smart-village-solutions/sva-studio/issues/2195)

Voraussetzung: `add-app-configuration-module-contract`, `add-app-version-selection` und die Feldart Geheimnis aus `add-app-weather-configuration`.

## 1. Plugin und Register

- [ ] 1.1 Plugin anlegen (Planungskennung `app-transport`) mit Lese- und Schreibrecht, Aktivierung je Mandant.
- [ ] 1.2 Registereinträge nach `design.md` → „Feldregister ÖPNV und Mobilität“ in `packages/sva-mainserver`.
- [ ] 1.3 Tests in `app-configuration-reconciliation.test.ts`:
  - Routenplaner-Adresse leeren entfernt nur `settings.bbnavi`. Bei Entfernen einer BUS-Adresse muss ein vorhandener Schlüssel im selben Save ausdrücklich entfernt werden. Ohne diese Entfernung ergibt der Request `invalid`.
  - `initialFilter`: „Festlegung entfernen“ bei `null` und alle Ansichten abwählen entfernen den Schlüssel; nie `null`, nie `[]`
  - `apiKey` erscheint in keiner Studio-Antwort, keinem Konflikt, keiner Fehlermeldung und keinem Log. Eingabe bestätigt Eignung des Schlüssels für die App-Auslieferung und die konkrete Origin.
  - Geänderte Ziele gegen `httpsUrl` prüfen. Origin-Wechsel mit altem Schlüssel und Konflikt mit abweichender Ziel-Origin abweisen. Wechsel mit bestätigtem Ersatzschlüssel oder explizitem Entfernen speichern. Beim Entfernen des Ziels auch vorhandenen Schlüssel entfernen.
  - `bus.federalState`, `bus.lifeSituationsRootSearchWord`, `busBb` und unbekannte Nachbarn bleiben erhalten
  - BUS-Adresse ohne von der App unterstütztes Bundesland → gespeichert, `federalState` unverändert
  - `bus`-Felder unter 5.0.0 → `rejected` (`belowMinAppVersion`)
  - Rechte: Rolle ohne Plugin-Recht → `rejected`; Plugin inaktiv → abgewiesen

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/modules/mobility` mit Plugin aktiv und Leserecht; Kachel „ÖPNV und Mobilität“ in der Modul-Übersicht; Breadcrumbs „Anwendungen / App / Module“ › „ÖPNV und Mobilität“.
- [ ] 2.2 Tests für Route, Kachel und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · ÖPNV und Mobilität“; Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Felder nach `design.md`, Entscheidungen 3–6; Hilfetexte nennen den App-Standard.
- [ ] 3.3 Texte in DE und EN.
- [ ] 3.4 Komponententests: dauerhafter BUS-Hinweis bei gültigem, fehlendem und ungültigem Bundesland, Entfernen, Reihenfolge der Startansicht, Startansicht im Zustand `null`, Geheimnis, Schreibschutz ohne Schreibrecht, Variante unter 5.0.0.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Pfade kennzeichnen.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin ÖPNV und Mobilität.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt ÖPNV und Mobilität.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-mobility-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback und Wirkung in einer Test-App.
