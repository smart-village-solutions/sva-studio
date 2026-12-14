[Tracking in GitHub Issue #2183](https://github.com/smart-village-solutions/sva-studio/issues/2183)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Offene Fragen aus `design.md` klären (Philipp: 1; Carsten: 2).
- [ ] 0.3 Nebenbefunde `Screen` und Deep-Links (`design.md`, Befunde 2 und 3) an das App-Team melden.
- [ ] 0.4 Plugin anlegen (Planungskennung `app-navigation`, technische ID bei der Umsetzung festlegen, #2183) mit Lese- und Schreibrecht, Aktivierung je Mandant; Registrierung im Plugin-Katalog und in der Rollenverwaltung wie `weather`.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Dokumenttypen `tabNavigation` (Objekt mit Liste `tabConfigs`) und `about` (Liste als Wurzel) wie `voucherHome`; unbekannte Schlüssel bleiben erhalten.
- [ ] 1.2 Registereinträge nach `design.md` → „Feldregister Navigation“.
- [ ] 1.3 `globalSettings` als Leitdokument: Bereiche und abgeleitete Lesefelder `navigationMode` und `iconFamily` ohne IDs und Inhalt (Vertrag Entscheidung 11, Aufgabe 1.9a dort).
- [ ] 1.4 Tests:
  - Beschriftung und Text für Screenreader eines eigenen Tabs ändern; andere Schlüssel bleiben
  - `iconName` und `activeIconName` setzen; neuer Name außerhalb des Icon-Sets der App → `invalid`; `activeIconName` entfernen; `iconName` entfernen → `invalid`; unbekannter Name im Bestand, `iconSet` und Bild-Icons bleiben erhalten; Icons unter 5.0.0 → `rejected` (`belowMinAppVersion`)
  - Anzahl, Reihenfolge oder Standard-Tab in `tabConfigs` geändert → `rejected` (`fixedTabs`), kein Write; neuer oder fehlender Menüeintrag → `rejected` (`fixedMenuEntries`), kein Write; Liste im Mainserver geändert → Listenkonflikt statt `fixedTabs`/`fixedMenuEntries`; `origin` außerhalb der Liste oder doppelt → `rejected` (`invalidOrigin`); unbekannter Standard-Name bleibt erhalten
  - Menü umsortieren erhält `routeName`, `params` und unbekannte Schlüssel
  - Titel leer → `invalid`; geänderter Titel doppelt → `invalid`; doppelte Bestandstitel sperren nicht
  - Text für Screenreader im Menü unter 5.0.0 → `rejected` (`belowMinAppVersion`); alle Felder unter 4.1.0 → `rejected` (`belowMinAppVersion`)
  - nur `about` geändert → `tabNavigation` wird nicht geschrieben; `globalSettings` nie
  - Navigationsrolle erhält Bereiche, `navigationMode` und `iconFamily`, aber keine ID und keinen Inhalt von `globalSettings`; ID von `globalSettings` im Request → `rejected` (`foreignDocument`)
  - fehlende Dateien werden nicht angelegt; `about` leer → Hinweis, kein Write
  - Liste im Mainserver geändert → Konflikt für die ganze Liste
  - `navigationMode`: fehlender oder anderer Wert als `drawer` → `tab`; `navigationMode` in `changes` → abgelehnt
  - `iconFamily` aus der gewählten Variante: Zeichenkette → dieser Wert; Liste → erster Eintrag; fehlend, leere Liste oder `""` → `tabler`; `iconFamily` in `changes` → abgelehnt
  - Icon-Set weder `tabler` noch `fontawesome6` → Icon-Felder schreibgeschützt, Änderung → `rejected` (`unsupportedIconSet`)
  - Rechte: Rolle ohne Navigationsrecht oder nur mit `application-workspace.settings.*` → `rejected` (`forbiddenField`); nur Leserecht und Save → `rejected`; gemischter Request mit Feldern eines anderen Plugins → `rejected`; Plugin inaktiv → abgewiesen

## 2. Route und Navigation

- [ ] 2.1 Route `/app-configuration/navigation` mit Plugin aktiv und Leserecht des Plugins.
- [ ] 2.2 Seitenleisten-Eintrag „Navigation“ unter „App“, sichtbar mit dem Leserecht des Plugins; Breadcrumbs „Anwendungen / App“ › „Navigation“.
- [ ] 2.3 Tests für Route, Seitenleiste und Breadcrumbs.

## 3. Oberfläche

- [ ] 3.1 Formular nach Figma „App · Navigation“; Komponenten aus `@sva/studio-ui-react`.
- [ ] 3.2 Anzeige der Navigationsart; beim Seitenmenü Reiter Tableiste nur mit Hinweis, Reiter Menü mit Hinweis und bearbeitbar.
- [ ] 3.3 Reiter Tableiste: Tabs in Dateireihenfolge, Standard-Tabs mit App-Beschriftung und Hinweis, eigene Tabs mit Beschriftung, Text für Screenreader und Icon-Auswahl (`IconPicker` aus `@sva/studio-ui-react`, erweitert um Font Awesome 6, Auswahl nach Icon-Set der App, Vorschau wie in der App (eigene SVGs und Namenszuordnung der App) und Entfernen; Tabler mit `-filled`-Varianten; Namenslisten passend zu `tabler-icons-react-native` ^3.1.0 und `@expo/vector-icons` 15.1.1), Hinweis bei unbekanntem Standard-Tab, Vorschau bei fehlender Datei.
- [ ] 3.4 Reiter Menü: „Nach oben“/„Nach unten“ (ohne Schreibrecht keine Buttons), Titel, Text für Screenreader, Feldfehler bei doppeltem Titel, Hinweis „App-Einstellungen“.
- [ ] 3.5 Speicherleiste wie Wetter: „Einstellungen speichern“ nur, wenn es etwas zu speichern gibt.
- [ ] 3.6 Texte in DE und EN.
- [ ] 3.7 Komponententests für 3.2 bis 3.4 und den Schreibschutz ohne `.update`.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Pfade von `tabNavigation` und `about` kennzeichnen.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md` (Plugin Navigation).
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/`: Abschnitt Navigation.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-navigation-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Menüpunkt umsortieren (#2180), Readback beider Dateien und Wirkung in einer Test-App.
