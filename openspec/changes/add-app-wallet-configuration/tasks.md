[Tracking in GitHub Issue #2194](https://github.com/smart-village-solutions/sva-studio/issues/2194)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Plugin anlegen (Planungskennung `app-wallet`) mit Lese- und Schreibrecht, Aktivierung je Mandant.

## 1. Feldregister und Server (`packages/sva-mainserver`)

- [ ] 1.1 Registereinträge nach `design.md` → „Feldregister Wallet“, Plugin Wallet, Mindest-App-Version 4.3.0.
- [ ] 1.2 Tests:
  - fehlende Werte werden nicht geschrieben
  - „Festlegung entfernen“ und ein geleertes Textfeld löschen den Schlüssel
  - Änderungen an `infoText` mit dem vorhandenen Sanitizer prüfen. Sichere Vorschau, Bereinigung eingebetteter Inhalte, leeres Bereinigungsergebnis ohne Write und bytegleicher Erhalt bei Änderungen anderer Felder abdecken.
  - `settings.wallet.bonus` und unbekannte Schlüssel bleiben erhalten
  - Variante vor 4.3.0 → `rejected` (`belowMinAppVersion`)
  - Rechte: Rolle ohne Wallet-Rechte → `rejected` (`forbiddenField`); Plugin inaktiv → abgewiesen

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/modules/wallet` mit Plugin aktiv und Leserecht des Plugins; Leserecht in `appModuleReadPermissions`.
- [ ] 2.2 Kachel „Wallet“ in der Modul-Übersicht; Breadcrumbs „Anwendungen / App / Module“ › „Wallet“.
- [ ] 2.3 Tests für Route, Kachel und Breadcrumbs.

## 3. Seite

- [ ] 3.1 Formular nach Figma „App · Wallet“, Frame 01; Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Hilfetexte mit App-Standard, „Festlegung entfernen“ bei gesetztem Wert, Anzeige bei `null` nach `design.md` Entscheidung 7.
- [ ] 3.3 Speicherleiste wie Wetter.
- [ ] 3.4 Texte in DE und EN.
- [ ] 3.5 Komponententests für Hilfetexte, „Festlegung entfernen“, ältere Version und Schreibschutz ohne Schreibrecht.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Pfade unter `settings.wallet` kennzeichnen.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin Wallet.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Wallet.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-wallet-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback der Datei und Wirkung in einer Test-App ab 4.3.0.
