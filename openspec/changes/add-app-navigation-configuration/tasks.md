[Tracking in GitHub Issue #2183](https://github.com/smart-village-solutions/sva-studio/issues/2183)

Voraussetzung: `add-app-configuration-module-contract` und `add-app-version-selection`.

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob Vertrag, `add-app-weather-configuration` und `add-app-version-selection` umgesetzt sind.
- [ ] 0.2 Nebenbefunde `Screen` und Deep-Links (`design.md`, Befunde 2 und 3) an das App-Team melden.
- [ ] 0.3 Plugin anlegen (Planungskennung `app-navigation`, technische ID bei der Umsetzung festlegen, #2183 Z. 13) mit Lese- und Schreibrecht, Aktivierung je Mandant; Registrierung im Plugin-Katalog und in der Rollenverwaltung wie `weather`.

## 1a. Bestehende Navigation

- [ ] Einstieg unter „Seiten & Navigation“ und Ortsangabe in #2183 angleichen. Reiter, Breadcrumbs und direkte Zugriffe mit getrennten Rechten prüfen.
- [ ] `tabNavigation`, `navigation`, `about` und `homeAbout` je Vorschauversion auflösen. Leere und fehlende Quellen, fünf Standard-Tabs, Rückfälle und eine bestehende Dreierleiste prüfen.
- [ ] Individuelle Tabs und einspaltige Menüeinträge mit Formular und berechtigtem JSON bearbeiten. Umsortieren im Menü, Konflikte, unbekannte Schlüssel, Standardnamen, doppelte Titel und Mindestversionen 4.1.0 und 5.0.0 testen.
- [ ] Die Wirkung in anderen App-Versionen vor jedem Speichern prüfen, auch bei inaktiver Navigation. Pro Quelle Rechte, Revision, Rücklesen und unbestätigte Ergebnisse testen. Modus und Tabstruktur schützen.

## 1b. Navigationsseiten

- [ ] Baum aus wirksamen Varianten und Begleitdokumenten ableiten. Mehrere Wurzeln, gemeinsame Ziele, Zyklen und „Seiten ohne bekannten Verweis“ prüfen.
- [ ] Dreispaltigen Editor, vorhandenen IconPicker und Mediendialog verwenden. App-eigene Symbole, aktive Icons, Bildkacheln und externe URLs prüfen.
- [ ] Ziele, Abfragen und Sonderkonfigurationen samt verlustfreiem Moduswechsel und Rücklesen testen. Ungültige und doppelte Listenursprünge abweisen. Verknüpfungen unabhängig von Zielseiten entfernen.

Der [Startseiteneditor in 1c](../add-app-home-configuration/tasks.md) bleibt beim Startseitenplugin.

## 1d. Strukturänderungen

- [ ] Eine Auswahl für Tableiste oder Seitenmenü mit Auswirkung auf die Startseite umsetzen. Zielkonfiguration separat zurücklesen. Nur `globalSettings.navigation` ändern und den Modus unabhängig bestätigen.
- [ ] Vor Änderungen der Tabstruktur App-Start, Deep-Links, `targetTabIndex`, wirksame Anzahl und Positionsansagen je betroffenem App-Stand prüfen. Bei Unklarheit die Aktion in Formular und JSON sperren.
- [ ] Neuanlage mit exaktem Namen, ID und Version sowie Ablehnung einer Löschung bei Verweisen, ungeklärten Varianten oder fehlendem Variantenrecht prüfen.

## 3. Gemeinsame Bedienung

- [ ] Texte DE/EN, Tastatursteuerung, Schreibschutz, Konflikte und direkte Wirkung auf die öffentliche App je Abschnitt prüfen. Keine privaten Entwürfe im öffentlichen JSON.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: bearbeitbare Pfade aller beteiligten Quellen kennzeichnen.
- [ ] 4.2 arc42 `docs/architecture/05-building-block-view.md` (Plugin Navigation).
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/`: Abschnitt Navigation.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-navigation-configuration --strict`.
- [ ] 5.2 Tastatur- und Screenreader-Prüfung, Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev: Menüpunkt umsortieren (#2180), Readback der betroffenen Quellen und Wirkung in einer Test-App.
