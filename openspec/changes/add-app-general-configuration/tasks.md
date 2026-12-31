[Tracking in GitHub Issue #2181](https://github.com/smart-village-solutions/sva-studio/issues/2181)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [x] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [x] 0.2 Nebenbefund `coords.lat` (`design.md`, Befund 4) an das App-Team melden. — *21.12.2026: [smart-village-app-app#1677](https://github.com/smart-village-solutions/smart-village-app-app/issues/1677).*
- [x] 0.3 Plugin anlegen (Planungskennung `app-general`) mit Lese- und Schreibrecht, Aktivierung je Mandant; Katalog und verwaltete Grants nach ADR-049 ergänzen. Feldumzug erst nach der bestätigten Rollenklärung aus Vertrag Entscheidung 1. — *21.12.2026: Plugin `app-general`; Rollenklärung je Mandant als Schritt vor dem Rollout (Umsetzungsentscheidung 1).*

## 1. Fehlerbehebung im Abgleich (vorziehen)

- [x] 1.1 Test zuerst in `app-configuration-reconciliation.test.ts`: `alternativeLocation: { set: false }` auf einer Datei ohne `settings.locationService` → `invalid` mit `requiresEnabled`, kein Write.
- [x] 1.2 Regel aus `design.md`, Entscheidung 4: Pfade unter `settings.locationService` nur schreiben, wenn `locationService` danach ein Objekt ist.

## 2. Feldregister und Abgleich (`packages/sva-mainserver`)

- [x] 2.1 Registereinträge nach `design.md` → „Feldregister Allgemein“, Plugin Allgemein; `alternativeLocation` von `application-workspace` umhängen.
- [x] 2.2 Hauptschalter als Objekt-Schalter nach Vertrag Entscheidung 12; aus = `false`.
- [x] 2.3 Dokumenttyp `appIntroSlides` (Liste als Wurzel) wie `voucherHome`; unbekannte Schlüssel bleiben erhalten.
- [x] 2.4 Zwei Dateien in einem Speichern nach Vertrag Entscheidung 11.
- [x] 2.5 Tests:
  - Bei fehlendem Schlüssel oder `null` bleibt „Mein Standort“ im Hilfetext sichtbar, bei `false` wird es als ausgeblendet beschrieben.
  - Ausschalten schreibt `false`; mit `sortByDistance` oder unbekanntem Schlüssel im Objekt → `invalid` (`switchOffUnknownContent`)
  - Ersatzstandort nur als Paar, Grenzen −90..90 / −180..180, 0 → `invalid`; Entfernen löscht `defaultAlternativePosition` ganz
  - `sortByDistance`, `tours` und unbekannte Schlüssel bleiben erhalten
  - Folie ohne Titel, Text oder Bild → `invalid`; Bild mit `http` oder Zugangsdaten → `invalid`
  - unbekanntes `onLeaveSlide` im Bestand bleibt erhalten
  - Umsortieren erhält unbekannte Schlüssel der Folie
  - `termsAndConditions` unter 4.1.0, `contentName` unter 4.1.2 → `rejected` (`belowMinAppVersion`)
  - nur `globalSettings` geändert → `appIntroSlides` wird nicht geschrieben
  - fehlende `appIntroSlides` → wird nicht angelegt
  - Namensliste der HTML-Seiten nur mit Allgemein-Leserecht, ohne Inhalte
  - unveränderte ungültige Folie sperrt das Speichern anderer Folien nicht
  - Rechte: Rolle nur mit `application-workspace.settings.*` → `rejected` (`forbiddenField`); Rolle mit Rechten eines anderen Moduls → `rejected`; Request mit Feldern aus Allgemein und Design ohne Design-Recht → ganzer Request `rejected`; Plugin inaktiv → abgewiesen

## 3. Route und Navigation

- [x] 3.1 Route `/app-configuration/general` mit Plugin aktiv und Leserecht des Plugins.
- [x] 3.2 Seitenleisten-Eintrag „Allgemein“ unter „App“, sichtbar mit dem Leserecht des Plugins (nicht nur mit `application-workspace.settings.read`); Breadcrumbs „Anwendungen / App“ › „Allgemein“.
- [x] 3.3 Tests für Route, Seitenleiste (nur Allgemein-Leserecht sieht den Eintrag) und Breadcrumbs.
- [x] 3.4 „Alternative Standortwahl“ aus `-form.tsx` entfernen. Ist auch „Zeilen für Kacheltitel“ schon umgezogen, das Formular ganz entfernen; Datei- und Versionswahl mit Kopieren und Löschen bleibt.

## 4. Oberfläche

- [x] 4.1 Formular nach Figma „App · Allgemein“; Komponenten aus `@sva/studio-ui-react`. — *22.12.2026 mit allen Frames abgeglichen (Umsetzungsentscheidung 14).*
- [x] 4.2 Reiter Standort: Hauptschalter mit Dialog beim Ausschalten, gesperrt bei unbekannten Angaben, Unterfelder nur bei „an“, Ersatzstandort als Paar.
- [x] 4.3 Reiter Intro: Schalter, Folienliste, „Beim Weiterblättern“, Datenschutz-Datei als Auswahl der HTML-Seiten nur bei Datenschutz, Hinweis letzte Folie, Badge „Wird in der App nicht angezeigt“.
- [x] 4.4 Speicherleiste wie Wetter: „Einstellungen speichern“ nur, wenn es etwas zu speichern gibt.
- [x] 4.5 Texte in DE und EN.
- [x] 4.6 Komponententests für die Regeln aus 4.2 und 4.3 und den Schreibschutz ohne `.update`.

## 5. Dokumentation

- [x] 5.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Pfade kennzeichnen, `locationService: false` vs. fehlend.
- [x] 5.2 arc42 `docs/architecture/08-cross-cutting-concepts.md`: Fehlerbehebung `locationService`, zwei Dateien in einem Speichern.

## 6. Nachweise

- [ ] 6.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-general-configuration --strict`.
- [ ] 6.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 6.3 Abnahme auf Dev: Readback beider Dateien und Wirkung in einer Test-App.
