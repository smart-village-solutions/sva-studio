[Tracking in GitHub Issue #2187](https://github.com/smart-village-solutions/sva-studio/issues/2187)

Lieferabschnitt 1c setzt `add-app-configuration-module-contract`, `add-app-version-selection` und die freigegebenen JSON-Bereiche aus `add-shared-app-configuration` voraus.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [x] 0.2 Frühere Figma-Seite „App · Startseite“ auf den Reiter „Aufbau“ beschränkt.
- [ ] 0.2a Neuen Einstieg mit #2187 und dem gemeinsamen Navigationsvertrag abgleichen.
- [ ] 0.3 Plugin anlegen (Planungskennung `app-home`) mit Lese- und Schreibrecht, Aktivierung je Mandant, Rollenverwaltung.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Registereinträge nach `design.md` → „Feldregister Startseite“.
- [ ] 1.2 Projektion: Standardaufbau bei fehlendem, `null` oder leerem `homeScreenConfig`; `sections.show*: null` als aus; `homeScreenConfig[].show: null` als an.
- [ ] 1.3 Abschnitte und Zusatzfelder verlustfrei abgleichen. Neue Einträge und Wiederholungen nach Typ, Quelle und Version prüfen.
- [ ] 1.4 Tests in `app-configuration-reconciliation.test.ts`:
  - Standardaufbau bearbeiten und unveränderte Form der fehlenden, leeren oder `null`-Liste prüfen. Die ausdrückliche Umstellung ab 4.3.0 mit `showEvents: null`, Drawer-Abschnitten, Abbruch, unklarer Quelle und verweigertem Direktaufruf ohne Bestätigung testen.
  - Umsortieren erhält `publicJsonFile`, `categoriesNews`, `skipLastDivider`, unbekannte Schlüssel und Einträge
  - Anzahl ändert nur `queryVariables.limit`; 0 → `invalid`
  - Zwei Veranstaltungsblöcke mit geerbten Werten ändern. Lokale Überschrift und Button einzeln setzen und zurücksetzen. Gemeinsame Texte nur bei ausdrücklicher Änderung des Standards schreiben. Vor 4.3.0 nur `sections` bearbeiten.
  - Variante bis vor 4.3.0: `homeSections` → `rejected` (`belowMinAppVersion`); `homeShow*` speicherbar
  - Rechte: nur `application-workspace.settings.*` → `rejected`; Plugin inaktiv → abgewiesen

## 2. Server und Route

- [ ] 2.1 Startseiten-Felder in `app-configuration-sync.server.ts` nach dem Vertrag autorisieren.
- [ ] 2.2 Reiter „Startseite“ mit eigenem Leserecht unter „Seiten & Navigation“ integrieren.
- [ ] 2.3 Einstieg, Breadcrumbs und direkte Zugriffe bei deaktiviertem Geschwisterplugin testen.

## 3. Oberfläche

- [ ] 3.1 Dreispaltigen Editor und JSON-Modus nach Fachkonzept Abschnitt 8 mit Studio-Komponenten umsetzen.
- [ ] 3.2 Abschnitte, Reihenfolge, „Abschnitt anzeigen“, Anzahl, Überschrift und Button nach `design.md`, Entscheidungen 2–7; Hilfetexte „Ohne Angabe gilt: …“.
- [ ] 3.3 Texte in DE und EN.
- [ ] 3.4 Komponententests: Hinweis ab 4.3.0 und unveränderte `sections.show*` beim Ausblenden eines Abschnitts in einer gemischten Variante, mit und ohne `homeScreenConfig`, Variante vor 4.3.0, Schreibschutz ohne Schreibrecht.
- [ ] 3.5 Übernahme des Standards, Wirkungsvergleich, Abbruch, Bestätigung beim letzten Abschnitt, Wiederholungen und Widget-Grenzen prüfen. Beim Wechsel der Hauptnavigation in 1d bleiben Quellen erhalten.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Pfade kennzeichnen; Wirkung von `homeScreenConfig` auf `sections.show*`.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md`: Plugin Startseite, Registereinträge.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Startseite.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-home-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Readback von `globalSettings` und Wirkung in einer Test-App ab 4.3.0 und vor 4.3.0.
