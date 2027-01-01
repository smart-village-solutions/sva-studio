[Tracking in GitHub Issue #2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)

## 0. Vorbereitung

- [ ] 0.1 Zusammen mit der ersten Modulseite (`add-app-weather-configuration` oder `add-app-places-configuration`) umsetzen.
- [ ] 0.2 Offene Fragen 1 und 2 aus `design.md` bestätigen lassen; Annahmen gelten bis dahin. (Konzept von Philipp, Daniel und Julia am 30.11.2026 freigegeben.)

## 1. Versionsbereiche (`packages/sva-mainserver`)

- [x] 1.1 `src/app-version-ranges.ts` mit `resolveAppVersionRanges(records)` nach `design.md` Entscheidung 2; clientsicher aus dem Paket exportieren.
- [x] 1.2 Tests `src/app-version-ranges.test.ts`:
  - nur unversioniert → `all`, ist neueste
  - unversioniert + `2.1.0` + `3.0.0` → `legacy`, `range` 2.1.0–3.0.0, `newest` ab 3.0.0
  - `2.1` und `2.1.0` gelten als gleich → beide `duplicate: true`; bei höchster Nummer beide `kind: newest`, keine automatische Auswahl, Warnung und Schreibschutz
  - Sortierung numerisch (`2.10.0` > `2.9.0`)
  - Vorabversionen wie `Gem::Version`: `3.0.0rc1` < `3.0.0`, `2.1.0.beta9` < `2.1.0.beta10`, `2.1.0-beta` < `2.1.0`, `2.0.0` + `2.1.0-beta` → `2.1.0-beta` ist neueste
  - `v3` oder eingebettete Leerzeichen → `status: 'invalid'` mit den betroffenen IDs, keine Bereiche
  - nur Einträge der übergebenen Datei werden berücksichtigt
  - Prüfbeispiele, die dieselbe Auswahl ergeben wie `find_static_content` im Mainserver für App-Versionen 1.0.0, 2.1.0, 2.5.3, 3.0.0, 4.2.0

## 2. Bereichszustand und Layout

- [x] 2.1 Layout-Route für `/app-configuration/modules` und Unterseiten mit `AppVersionProvider` (React-Kontext: Liste, Auswahl je Dateiname, Freischaltung nur für die aktive Datei und Variante); Liste über `readAppConfiguration({})`.
- [x] 2.2 Zurücksetzen auf die neueste Variante bei Neuladen, Benutzer-, Instanz- oder Organisationswechsel (gleiche Identität wie `ContextEditor` in `-editor.tsx`) und beim Verlassen des Bereichs. Keine Speicherung in URL oder Browser-Speicher.
- [x] 2.3 Modul-Detailseiten bestimmen den Dateinamen und lesen nur die zugehörige gewählte ID. Fehlt die Datei, bleibt die Auswahl leer.
- [x] 2.4 Tests: Standard ist neueste; Auswahl bleibt beim Wechsel innerhalb derselben Datei; Wetter → Gutschein → Wetter verwendet jeweils die richtige Datei, behält die frühere Auswahl und überträgt keine Freischaltung; Verlassen des Bereichs setzt zurück; Organisationswechsel setzt zurück.

## 3. Oberfläche

- [x] 3.1 Komponente `AppVersionSelect` im Seitenkopf (Figma V1/V2): `Select` „App-Version“, Optionen mit Gültigkeitsbereich im Hinweis; bei ungespeicherten Änderungen deaktiviert und Hilfetext mit dem Grund.
- [x] 3.2 Hinweise (Figma V1/V3/V4): grün „Aktuelle Version“ mit eigenem Text für `all`; gelb „Ältere Version“ mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Hinweiskasten (Komponente `Alert` um Aktionen erweitern, Vorschlag in Figma) (bei ungespeicherten Änderungen gesperrt wie der Wähler), Schreibschutz bis zur Freischaltung.
- [x] 3.3 Bestätigungsdialog vor dem Speichern in älterer Variante (Figma V5); Fokus beim Öffnen auf „Abbrechen“, Rückkehr des Fokus nach dem Schließen.
- [x] 3.4 Speicher-Rückmeldung mit Gültigkeitsbereich (Figma V6).
- [x] 3.5 Abweichungshinweis je Feld (Figma V4/V6) nach `design.md` Entscheidung 7, für die Felder der jeweiligen Seite.
- [x] 3.6 Fehlerzustand bei `status: 'invalid'` (ganze Auswahl, Speichern gesperrt) und Kennzeichnung `duplicate`, mit Verweis auf die Seite „App-Konfiguration“.
- [x] 3.7 Texte unter `interfaces.appConfiguration.versions.*` in DE und EN.
- [x] 3.8 Komponententests: Optionsbeschriftungen, Schreibschutz und Freischalten, Dialog nur bei älterer Variante, Rückmeldung nennt den Bereich, Wechsel bei ungespeicherten Änderungen gesperrt, ältere Variante freischalten → Feld ändern → „Zur neuesten Version wechseln“ ist gesperrt und wechselt erst nach Speichern oder Verwerfen, Abweichungshinweis mit Werten, Geheimnis nur mit Zustand, ungültige Nummer sperrt Speichern.
- [ ] 3.9 In „Seiten & Navigation“ die bestätigte App-Version oder eine ausdrückliche Vorschauauswahl über alle Reiter beibehalten. Abweichende Quellvarianten, Kontextwechsel und den Verlust der Freischaltung bei Quellenwechsel testen.
- [ ] 3.10 Für die [Bestandserkennung in Abschnitt 0](../add-app-navigation-configuration/tasks.md) pro Name aus demselben Bestand eine eindeutige Variante ermitteln. `5.0` neben `5.0.0`, unterschiedliche Namensschreibung, fehlende Treffer, unversionierte Rückfälle und `about` erst oberhalb der Vorschauversion gegen die Mainserver-Auswahl prüfen. Keine Angleichung unabhängiger Quellen an `globalSettings`.
- [ ] 3.11 Für Strukturänderungen in 1d die betroffenen Bereiche an den Versionsgrenzen aller beteiligten Quellen und App-Funktionen aufteilen. Vorher und nachher pro Teilbereich neu auflösen. Eine Änderung der Grenzen nach der Vorschau macht die Bestätigung ungültig.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: Abschnitt „Versionen im Studio“ mit der Regel und den Bezeichnungen.
- [ ] 4.2 `docs/architecture/08-cross-cutting-concepts.md`, Abschnitt „Gemeinsamer Abgleich der App-Konfiguration“: Versionsbereich und Bereichszustand.
- [ ] 4.3 Benutzerdoku: Versionen in der App-Konfiguration.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-version-selection --strict`.
- [ ] 5.2 Tastatur und Screenreader: Auswahl, Hinweise (Live-Region bei Wechsel), Dialog.
- [ ] 5.3 Abnahme auf Dev mit einer Instanz mit mindestens zwei versionierten Varianten: richtige Bereiche, Standard neueste, Speichern in älterer Variante ändert nur diese (Readback beider Varianten).
