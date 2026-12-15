[Tracking in GitHub Issue #2201](https://github.com/smart-village-solutions/sva-studio/issues/2201)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration` (Modul-Übersicht) und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Plugin anlegen (technische ID vor Umsetzung festlegen, #2201 Z. 11) mit Lese- und Schreibrecht, Aktivierung je Mandant.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Registereintrag für `settings.oParl.uri` (`httpsUrl`, Mindest-App-Version 3.0.0, Plugin dieser Seite). Geänderte Adressen client- und serverseitig prüfen. Tests für ungültige Formate und Zugangsdaten, unveränderten Bestand und das Entfernen des Felds ergänzen.
- [ ] 1.2 Tests:
  - fehlender Wert und `null` werden gelesen, ohne Änderung kein Write
  - Adresse setzen legt `settings.oParl` bei Bedarf an
  - Entfernen löscht den Schlüssel, schreibt kein `null`
  - `KarlsruheUri`, `MannheimUri`, `StuttgartUri` und unbekannte Schlüssel bleiben erhalten
  - Variante unter 3.0.0 → `rejected` (`belowMinAppVersion`)
  - Rechte: ohne Schreibrecht oder mit Rechten eines anderen Moduls → `rejected` (`forbiddenField`); Plugin inaktiv → abgewiesen

## 2. Route und Navigation

- [ ] 2.1 Route unter App › Module mit Plugin aktiv und Leserecht des Plugins.
- [ ] 2.2 Kachel in der Modul-Übersicht; Breadcrumbs „Anwendungen / App / Module“ › „Ratsinformation“.
- [ ] 2.3 Tests für Route, Kachel und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · Ratsinformation“; Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Feld mit Hilfetext zum Verhalten der App ohne Angabe, „Festlegung entfernen“, Leeren entfernt den Schlüssel.
- [ ] 3.3 Speicherleiste wie Wetter: „Einstellungen speichern“ nur, wenn es etwas zu speichern gibt.
- [ ] 3.4 Texte in DE und EN.
- [ ] 3.5 Komponententests für Feld, Entfernen und Schreibschutz ohne Schreibrecht.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: `settings.oParl.uri` als bearbeitbar kennzeichnen, Städte-Adressen als erhalten.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin Ratsinformation.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Ratsinformation (GraphQL-Dienst, nicht OParl-REST).

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-council-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback der Datei und Wirkung in einer Test-App.
