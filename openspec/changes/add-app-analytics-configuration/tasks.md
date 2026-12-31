[Tracking in GitHub Issue #2186](https://github.com/smart-village-solutions/sva-studio/issues/2186)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Plugin anlegen (Planungskennung `app-analytics`) mit Lese- und Schreibrecht, Aktivierung je Mandant ohne Write.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Registereinträge nach `design.md` → „Felder“; `settings.matomo` als Objekt-Schalter mit Adresse und Website-ID als Unterfeldern.
- [ ] 1.2 Adresse und positive Website-ID gemeinsam prüfen, wenn der Request den Schalter einschaltet oder eines der beiden Felder ändert und die Variante App 3.0.0 oder neuer umfasst. Bei anderen Änderungen bleibt unvollständiger Altbestand erhalten. Beide Fälle testen.
- [ ] 1.3 Tests:
  - Plugin aktivieren schreibt nicht in `globalSettings`
  - Einschalten ohne Adresse oder Website-ID → `invalid` (`required`); Variante bis vor 3.0.0 → `{}`
  - Adresse ohne `https` oder mit Zugangsdaten → `invalid`; Website-ID keine positive ganze Zahl einschließlich `0` → `invalid`. Hilfetext bei ausgeschaltetem Analytics mit eigener Intro-Aktion prüfen
  - Ausschalten mit `__siteId` im Objekt → `invalid` (`switchOffUnknownContent`)
  - Bezeichnung bei ausgeschaltetem Schalter setzen und entfernen; Nachbarn in `settingsScreenListItemTitles` bleiben
  - Adresse ändern erhält `__siteId` / `__urlBase`
  - Mindest-App-Version → `rejected` (`belowMinAppVersion`)
  - Rechte: Rolle nur mit `application-workspace.settings.*` → `rejected` (`forbiddenField`); Plugin inaktiv → abgewiesen

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/analytics` mit Plugin aktiv und Leserecht des Plugins.
- [ ] 2.2 Seitenleisten-Eintrag „Analytics“ unter „App“ nach „Profile“, sichtbar mit dem Leserecht des Plugins; Breadcrumbs „Anwendungen / App“ › „Analytics“.
- [ ] 2.3 Tests für Route, Seitenleiste und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · Analytics“; Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Hilfetexte „Ohne Angabe gilt: …“ an Schalter und Bezeichnung.
- [ ] 3.3 Texte in DE und EN.
- [ ] 3.4 Komponententests für Schalter, Pflichtfelder, Eingaben, Dialog und Schreibschutz ohne Schreibrecht.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Pfade kennzeichnen, `__siteId` / `__urlBase` als erhalten.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin Analytics.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/06-app-und-abfallkalender.md`: Abschnitt „App › Analytics“.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-analytics-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback der Datei und Wirkung in einer Test-App ab 4.1.2 als Release-Build (Entwicklungs-Builds senden nie, `CustomMatomoProvider.js` Z. 24).
