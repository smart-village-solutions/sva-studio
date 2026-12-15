[Tracking in GitHub Issue #2185](https://github.com/smart-village-solutions/sva-studio/issues/2185)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration`, `add-app-version-selection` und der zweite Dokumenttyp aus `add-app-vouchers-configuration` umgesetzt sind.
- [ ] 0.2 Plugin anlegen (Planungskennung `app-profiles`) mit Lese- und Schreibrecht, Aktivierung je Mandant.
- [ ] 0.3 Plugin `notifications` um ein Lese- und Schreibrecht für die Push-Felder ergänzen.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Registereinträge nach `design.md` → „Feldregister Profile“.
- [ ] 1.2 Dokumenttyp `profile` (Name exakt, Wurzel Objekt) wie `voucherHome`; Folgedokument zu `globalSettings`, Schreibreihenfolge `profile` vor `globalSettings`.
- [ ] 1.3 `profileButtons` als Liste mit fester Struktur, Kennung nach `design.md` Entscheidung 5.
- [ ] 1.4 Tests:
  - Text leeren → Schlüssel entfernt; „Bild entfernen“ nach Bestätigung → `picture` entfällt nur bei bekannten Schlüsseln. Unbekannter Schlüssel ergibt `invalid`, zwischenzeitlich geändertes Objekt einen Konflikt; Bild mit `http` oder Zugangsdaten → `invalid`
  - „Hervorgehoben“: `invert` fehlend/`null` → an; aus → `invert: true`; an → `invert: false`
  - Beschriftung ändern schreibt nur `buttonTitle`; Ziel, Symbol, Anzahl und Reihenfolge bleiben
  - `webUrl`, `rootRouteName`, `settings.profile` bleiben unverändert. `picture.aspectRatio` bleibt beim URL-Wechsel und bei allen anderen Saves außer der bestätigten Bildentfernung erhalten; `settings.profile` in keiner Antwort
  - nur `globalSettings` geändert → `profile` nicht geschrieben; fehlende `profile` → nicht angelegt
  - Mindest-App-Versionen je Feld → `rejected` (`belowMinAppVersion`)
  - Rechte: Rolle ohne Profil-Rechte → `rejected` (`forbiddenField`); Plugin inaktiv → abgewiesen

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/profile` mit Plugin aktiv und Leserecht des Plugins.
- [ ] 2.2 Seitenleisten-Eintrag „Profile“ unter „App“ in der Menüfolge aus #2185; Breadcrumbs „Anwendungen / App“ › „Profile“.
- [ ] 2.3 Tests für Route, Seitenleiste und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · Profile“; Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Reiter „Profilseite“: Kopfbild, Dachzeile, Titel, Beschreibung, Buttons mit Beschriftung und „Hervorgehoben“.
- [ ] 3.3 Reiter „Funktionen“: drei Felder mit Hilfetext zur Wirkung ohne Angabe, Push-Hinweis je Bereich.
- [ ] 3.3a Im Hilfetext der Push-Funktion und im Komponententest den erforderlichen App-Neustart nach einer Änderung der Push-Anmeldung abdecken.
- [ ] 3.4 Texte in DE und EN.
- [ ] 3.5 Komponententests für die Regeln aus 3.2 und 3.3 und den Schreibschutz ohne Schreibrecht.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Pfade von `profile` und `globalSettings` kennzeichnen.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin Profile, Dokumenttyp `profile`.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/`: Abschnitt Profile.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-profile-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback beider Dateien und Wirkung in einer Test-App.
