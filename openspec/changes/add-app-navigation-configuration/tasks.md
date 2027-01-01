[Tracking in GitHub Issue #2183](https://github.com/smart-village-solutions/sva-studio/issues/2183)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Nebenbefunde `Screen` und Deep-Links (`design.md`, Befunde 2 und 3) an das App-Team melden.
- [ ] 0.3 Plugin anlegen (Planungskennung `app-navigation`, technische ID bei der Umsetzung festlegen, #2183 Z. 13) mit Lese- und Schreibrecht, Aktivierung je Mandant; Registrierung im Plugin-Katalog und in der Rollenverwaltung wie `weather`.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 `tabNavigation`, `navigation`, `about`, `homeAbout`, Kachel- und Listenseiten mit den wirksamen Varianten und Begleitdokumenten auflösen. Unbekannte Schlüssel und Reihenfolge erhalten.
- [ ] 1.2 Nur `globalSettings.navigation` für den Moduswechsel autorisieren. Leere und fehlende Quellen, fünf Standard-Tabs, Startseite, Deep-Links und `targetTabIndex` prüfen.
- [ ] 1.3 Strukturänderungen im Formular und JSON gleich prüfen. Konflikte, doppelte und ungültige Ursprünge, bestehende Dreierleiste, Standardnamen und Positionsansagen testen.
- [ ] 1.4 Zielkonfiguration vor Aktivierung zurücklesen. Wechsel bei Konflikt oder fehlendem Ziel verhindern. Teilerfolge je Dokument und unveränderte Quellen prüfen.
- [ ] 1.5 Mindestversionen 4.1.0 und 5.0.0 für bisherige Felder, unbekannte Icons, Bildvarianten, leere und doppelte Titel sowie fremde Dokumente und Plugin-Rechte testen.

## 2. Route und Navigation

- [ ] 2.1 Einstieg unter „Seiten & Navigation“ mit #2183 abgleichen. Reiter je Plugin aktivieren und Breadcrumbs sowie Direktaufrufe mit getrennten Rechten prüfen.
- [ ] 2.2 Baum mit mehreren Wurzeln, Mehrfachverwendung, Zyklen und fehlenden Zielen umsetzen. Löschung eines Links und der Zielseite getrennt testen.

## 3. Oberfläche

- [ ] 3.1 Tabbar vor Drawer, einspaltige Einträge, gekoppelte Auswahl, Sperrhinweise und Vorschau betroffener Startseitenabschnitte umsetzen.
- [ ] 3.2 Formular und JSON für Ziele, Abfragen und Sonderkonfigurationen samt verlustfreiem Wechsel und Rücklesen testen.
- [ ] 3.3 Dreispaltigen Editor, vorhandenen IconPicker und Mediendialog verwenden. App-eigene Symbole, aktive Icons, Bildkacheln und externe URLs prüfen.
- [ ] 3.4 Texte DE/EN, Tastatursteuerung, Schreibschutz, Konflikte und direkte Wirkung auf die öffentliche App prüfen. Keine privaten Entwürfe im öffentlichen JSON.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Pfade aller beteiligten Quellen kennzeichnen.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md` (Plugin Navigation).
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/`: Abschnitt Navigation.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-navigation-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Menüpunkt umsortieren (#2180), Readback der betroffenen Quellen und Wirkung in einer Test-App.
