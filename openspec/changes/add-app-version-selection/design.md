# Technischer Entwurf: Versionswähler für die Modulseiten und weitere App-Bereiche

## Belegter Bestand

Quellenprüfung vom 30.11.2026: Studio `main` (`47f7c2a90`), App `smart-village-app-app` `master` (`4adebd72`), Mainserver `saas` (`4a518b32`).

- **App:** fragt `publicJsonFile(name: "globalSettings", version: appJson.expo.version)` ab (`src/index.js:173`).
- **Mainserver** (`find_static_content`):
  - wählt unter allen Einträgen gleichen Namens die Variante mit der höchsten Version `<=` App-Version (Vergleich mit `Gem::Version`)
  - ohne Treffer liefert er die unversionierte Variante
  - bei gleicher Versionsnummer gewinnt die zuerst gefundene (strenger Vergleich `<`)
  - wirft `Gem::Version` bei einer nicht lesbaren Nummer einen Fehler, liefert die Funktion für **alle** Anfragen `nil` (`rescue StandardError`). Die App erhält dann leere Einstellungen.
- **Studio:**
  - `readAppConfiguration({})` liefert die Liste aller Einträge (`AppConfigurationRecord`: `id`, `name`, `version`, `updatedAt`)
  - `readAppConfiguration({ id })` liefert ein Dokument mit `fields` und `revision`
  - die Seite „App-Konfiguration“ wählt Datei und Version heute frei (`-editor.tsx`), ohne Gültigkeitsbereich
  - mit ungespeicherten Änderungen ist die Auswahl gesperrt (`selectionLocked`)

## Gestaltungsvorlage für Modulseiten (verbindlich)

Figma „Designsystem SVA Studio“, Seite **„App · Versionen“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=361-5507

| Frame | Inhalt |
| --- | --- |
| V1 · Module – neueste Version gewählt | `Select` „App-Version“ im Seitenkopf unter der Beschreibung, Gültigkeit im Hinweis darunter |
| V2 · Versionsauswahl geöffnet | Optionen mit Gültigkeitsbereich |
| V3 · Ältere Version – schreibgeschützt | `Alert` (Warning) „Ältere Version“, sekundärer Button „Diese Version bearbeiten“, tertiär „Zur neuesten Version wechseln“ |
| V4 · Ältere Version wird bearbeitet | `Alert` (Warning) „Sie bearbeiten eine ältere Version“, Feldhinweis „In 1 anderen Version abweichend“ |
| V5 · Dialog – Speichern in älterer Version bestätigen | `Dialog` mit „Abbrechen“ und „Für ältere Version speichern“ |
| V6 · Gespeichert, Abweichung anzeigen | `Alert` (Success) „Gespeichert für App 2.1.0 bis vor 3.0.0“, `Help` (Expanded) mit Werten je Variante |

Seit dem Call am 03.12.2026: V1/V2 zeigen zusätzlich den grünen Hinweis „Aktuelle Version“; in V3, V4 und V6 stehen die Aktionen im gelben Hinweiskasten (`SVA Studio/Alert mit Aktionen (Vorschlag)`, weil `SVA Studio/Alert` keinen Platz für Buttons hat). Die Modulseiten „App · Wetter“, „App · Orte“, „App · Nachrichten“, „App · Events“ und „App · Gutschein“ haben je einen Frame „Ältere Version“.

## Entscheidungen

1. **Auf allen Modulseiten (Entscheidung Philipp, Call 03.12.2026).** Der Wähler steht auf der Modul-Übersicht und allen Modul-Detailseiten und listet die Varianten der Datei, die die Seite bearbeitet (meist `globalSettings`, bei Gutschein `voucherHome`). Der Vorschlag aus dem Review #2423, ihn auf den Modulseiten wegzulassen, ist damit überholt. Startseite (#2187) und Navigation (#2183) nutzen denselben Baustein.
2. **Gültigkeitsbereich berechnen, nicht speichern.** Reine Funktion `resolveAppVersionRanges(records)` in `packages/sva-mainserver/src/app-version-ranges.ts` (clientsicher exportiert):
   - Vergleich genau nach `Gem::Version` (Review Daniel, #2424): Nach RubyGems-Validierung und Normalisierung (`-` wird wie `.pre.` gelesen) in zusammenhängende Ziffern- und Buchstabenfolgen zerlegen. Ziffern numerisch und Buchstabenfolgen nach RubyGems vergleichen. Die kanonische Behandlung der Nullsegmente folgt `Gem::Version` vor dem Vorabversions-Teil und am Ende. Beispiele: `3.0.0rc1` → `3, 0, 0, rc, 1` vor Kanonisierung, `beta9` vor `beta10`, `2.1` = `2.1.0`, `2.1.0-beta` < `2.1.0`.
   - Vorabversionen zählen normal mit: Bei `2.0.0` und `2.1.0-beta` bekommt eine App 2.1.0 die Beta-Variante; ihr Bereich lautet „2.1.0-beta bis vor …“.
   - aufsteigend sortiert gilt jede Variante von ihrer Nummer bis vor die nächsthöhere; die höchste gilt „ab … (neueste)“
   - die unversionierte gilt für „Ältere Apps (ohne Version)“; gibt es keine versionierte, heißt sie „Alle App-Versionen“ und ist die neueste
   - doppelte Nummern (nach `Gem::Version` gleich) erhalten zusätzlich `duplicate: true`, behalten ihren Bereichstyp und bleiben immer nur lesend. Bei einem Gleichstand auf der höchsten Nummer bleibt die Auswahl standardmäßig leer. Ein Warnhinweis fordert zur expliziten Lesewahl auf. Für die doppelten Varianten gibt es keine Freischaltung. Der Wähler erkennt den Gleichstand an mehreren Einträgen mit `kind: newest` und `duplicate: true`
   - **Verlässlich oder Fehler:** Lassen sich alle Nummern nach `Gem::Version` lesen, sind die Bereiche verlässlich. Ist auch nur eine Nummer nicht lesbar (z. B. `v3`, eingebettete Leerzeichen), liefert der Mainserver für alle Anfragen `nil`. Die Funktion gibt dann `{ status: 'invalid', invalid: [ids] }` statt Bereichen zurück; die Seite zeigt einen Fehlerzustand für die ganze Auswahl und sperrt Speichern für diese Datei.
   - Ergebnis sonst: `{ status: 'ok', ranges: [{ id, version, kind: 'newest' | 'range' | 'legacy' | 'all', duplicate: boolean, from?, to? }] }`
3. **Bereichszustand ohne Speicherung.** Ein React-Kontext `AppVersionProvider` in einer gemeinsamen Layout-Route für `/app-configuration/modules` und alle Unterseiten hält die Auswahl und Freischaltung getrennt nach Dateiname. Die Modulübersicht und die Wetterseite verwenden `globalSettings`; Gutschein verwendet `voucherHome`. In „Seiten & Navigation“ bleibt die gewählte App-Version über alle Reiter erhalten. Die Freischaltung einer älteren Variante gilt jeweils nur für die bearbeitete Quelle.
   - Jede Seite filtert die Datensätze für ihren Dateinamen vor der Auswahl. Eine ID einer anderen Datei wird weder gelesen noch geschrieben. Beim ersten Besuch gilt der Standard der Zieldatei, beim Zurückkehren die zuvor gewählte ID dieser Datei, sofern sie weiterhin gültig ist. Fehlt die Datei, bleibt die Auswahl leer.
   - Kein URL-Parameter, kein `localStorage`, kein `sessionStorage`.
   - Neuladen, neue Anmeldung, Mandantenwechsel oder Verlassen von `/app-configuration/modules*` setzen auf die neueste Variante zurück.
4. **Freischalten je Auswahl.** „Diese Version bearbeiten“ setzt `unlocked = true` für die aktuell gewählte ältere Variante. Ein Wechsel der Variante, der Datei oder das Verlassen des Bereichs setzt die Freischaltung zurück. Ohne Schreibrecht der Seite gibt es die Aktion nicht.
5. **Wechsel gesperrt bei ungespeicherten Änderungen (Review Daniel, #2424).** Jede Aktion, die die Variante wechselt, ist dann gesperrt: der `Select` und der Button „Zur neuesten Version wechseln“ im Hinweis. Beide zeigen „Erst speichern oder Änderungen verwerfen“. Nach Speichern oder Verwerfen sind beide wieder bedienbar. Zusätzlich bleibt der bestehende Verlassen-Schutz aktiv.
6. **Bestätigung auf Modulseiten.** Speichern in der neuesten Variante bleibt ohne Dialog. Für „Seiten & Navigation“ gelten die Bestätigungen für öffentliche Auswirkungen und Strukturänderungen aus dem [Fachkonzept](../../../docs/reference/app-seiten-und-navigation.md).
7. **Abweichungshinweis aus den gelesenen Varianten.**
   - Die Seite liest beim Öffnen zusätzlich die `fields` aller anderen auswertbaren Varianten. Das sind dieselben Server-Funktionen, nur parallel; die Ergebnisse werden zwischengespeichert wie heute im Editor (`cache`).
   - Ein Feld gilt als abweichend, wenn seine Projektion (Zustand und Wert) in mindestens einer anderen Variante anders ist.
   - Geheimnisfelder (`secretField`) vergleichen nur den Zustand.
   - Ladefehler einer anderen Variante blenden den Hinweis aus, blockieren aber nicht die Seite.
8. **Keine eigene Berechtigung.** Der Wähler nutzt die Lese- und Schreibrechte der jeweiligen Seite.

## Oberfläche

- **Seitenkopf** (Übersicht und Modul-Detailseiten), unter der Beschreibung:
  - `Select` „App-Version“, Optionen = Gültigkeitsbereiche, neueste zuerst
  - Gültigkeit im Hinweis darunter. Bei gesperrtem Wechsel nennt der Hilfetext am Wähler den Grund
- **Neueste Variante:** `Alert` (Success) „Aktuelle Version“ mit „Änderungen gelten für die App ab {{from}} und alle künftigen Versionen.“ Bei `kind: all` lautet der Text „Änderungen gelten für alle App-Versionen.“
- **Ältere Variante, gesperrt:**
  - `Alert` (Warning) „Ältere Version“ mit Beschreibung des Bereichs
  - im Hinweiskasten selbst: `Button` Secondary „Diese Version bearbeiten“, `Button` Tertiary „Zur neuesten Version wechseln“
  - keine Aktionen an den Feldern und kein Speichern, solange nicht freigeschaltet (nur nutzbare Aktionen)
  - alle Felder schreibgeschützt (wie ohne Schreibrecht)
- **Ältere Variante, freigeschaltet:** `Alert` (Warning) „Sie bearbeiten eine ältere Version“ + „Zur neuesten Version wechseln“ (gesperrt bei ungespeicherten Änderungen, Entscheidung 5).
- **Feldhinweis:** `Help` Layout=Labeled „In {{count}} anderen Version(en) abweichend“; aufgeklappt eine Zeile je Variante „{{Bereich}}: {{Wert}}“, die eigene mit „(diese Version)“.
- **Dialog** vor dem Speichern in älterer Variante:
  - Titel „Änderungen für eine ältere Version speichern?“
  - Beschreibung mit Bereich
  - Aktionen „Abbrechen“ (Fokus) und „Für ältere Version speichern“ (Primary Brand)
- **Rückmeldung:** `Alert` (Success) „Gespeichert für {{Bereich}}“; bei älterer Variante zusätzlich „Die Einstellungen der neuesten Version bleiben unverändert.“
- **Nicht lesbare Nummer:** statt des Wählers `Alert` (Error) „Eine Variante hat eine ungültige Versionsnummer ({{version}}). Die App bekommt dann keine Einstellungen.“ mit Verweis auf die Korrektur unter „App-Konfiguration“; Speichern gesperrt.
- **Doppelte Nummer:** `Alert` (Warning) an der betroffenen Option, Variante nur lesend.

Texte unter `interfaces.appConfiguration.versions.*` in DE und EN.

## Risiken / Trade-offs

- Die Berechnung bildet die Mainserver-Regel nach. Ändert sich `find_static_content`, muss `resolveAppVersionRanges` mitziehen; ein Test mit denselben Beispielen wie im Mainserver sichert das ab.
- Das Studio weiß nicht, welche App-Versionen im Umlauf sind. Eine Variante kann also gültig, aber ungenutzt sein.
- Zusätzliche Lesezugriffe je Seite für den Abweichungshinweis (eine Anfrage je Variante, typischerweise 1–3).

## Offene Fragen (Umsetzung startet mit den markierten Annahmen)

1. Soll auch die Seite „App-Konfiguration“ den Gültigkeitsbereich anzeigen? **Annahme: nein, eigener Folgeauftrag.**
2. Bearbeiten älterer Varianten zusätzlich nur mit `integration.manage`? **Annahme: nein.**
4. Komponente `Alert` um Aktionen erweitern (Vorschlag liegt in Figma)? **Annahme: ja**, vor der Umsetzung mit Philipp abstimmen.
3. ~~Feedback von Julia und Daniel~~ Beide haben dem Konzept am 30.11.2026 zugestimmt (Daumen hoch).

## Umsetzungsentscheidungen

Festgehalten während der Umsetzung zusammen mit `add-app-weather-configuration` (Branch `feature/2196-app-weather-configuration`).

1. **Signatur (08.12.2026, technisch):** `resolveAppVersionRanges(records, name)` erhält den Dateinamen als zweiten Parameter und berücksichtigt nur Einträge mit genau diesem Namen. `compareGemVersions` wird zusätzlich exportiert. Leerzeichen am Anfang und Ende einer Versionsnummer sind wie bei `Gem::Version` erlaubt und werden in der Anzeige entfernt.
2. **Doppelte Einträge (08.12.2026, technisch):** Mehrere unversionierte Einträge derselben Datei gelten ebenfalls als `duplicate`. Endet ein Bereich an einer doppelten Nummer, nennt `to` eine der gleichwertigen Schreibweisen.
3. **Bereichszustand ohne Layout-Route (08.12.2026, technisch):** Das Routing kennt keine verschachtelten Layout-Routen. Statt einer Layout-Route umschließt `AppModulesArea` (`apps/sva-studio-react/src/routes/app-configuration/-app-versions.tsx`) im Root-Layout den Seiteninhalt, solange der Pfad unter `/app-configuration/modules` liegt. Der Provider ist an Benutzer, Instanz und Organisation gebunden; Verlassen des Bereichs oder ein Wechsel dieser Identität setzt die Auswahl auf die neueste Variante zurück (Entscheidung 3).
4. **Standard und Freischaltung (08.12.2026, aus Entscheidung 2 und 4):** Bei einem Gleichstand auf der höchsten Nummer bleibt die Auswahl leer. Doppelte Varianten lassen sich nie freischalten. Eine Freischaltung gilt nur für die gewählte Variante der jeweiligen Datei und wird bei jedem Wechsel zurückgesetzt.
5. **Wähler und Hinweise als gemeinsamer Baustein (09.12.2026, technisch):** `AppVersionHeader` in `apps/sva-studio-react/src/routes/app-configuration/-module-page.tsx` zeigt Wähler, Hinweis zur Version, Fehler bei ungültiger Nummer und Warnung bei doppelter Nummer; Übersicht und Wetter nutzen ihn. Der gelbe Hinweis nennt den Bereich als „App-Versionen ab {{von}} und vor {{bis}}“, bei der unversionierten Variante „App-Versionen vor {{bis}} und Apps ohne Version“, und endet mit „Die aktuelle App ist davon nicht betroffen.“ (Wetter, Frame 07).
6. **Gesperrter Wechsel ohne „Verwerfen“ (09.12.2026, aus Entscheidung 5 und Wetter-Entscheidung 7):** Die Modulseiten haben keinen Button „Änderungen verwerfen“. Wähler und „Zur neuesten Version wechseln“ bleiben gesperrt, bis gespeichert ist oder der Verlassen-Schutz die Änderungen verworfen hat; der Hilfetext am Wähler nennt „Erst speichern oder Änderungen verwerfen“.
7. **Abweichungshinweis (09.12.2026, technisch, aus Entscheidung 7):** Jede Modulseite liest die Felder der anderen Varianten derselben Datei parallel (`useSelectedDocument`). Abweichend heißt: andere Projektion (Zustand und Wert); Geheimnisse haben in der Projektion nur den Zustand. Varianten, die sich nicht lesen lassen, fehlen im Hinweis.
8. **Rückmeldung nach dem Speichern (09.12.2026, nach Figma V6):** „Gespeichert für {{Bereich}}“ steht als Erfolgshinweis in der Speicherleiste, bei einer älteren Variante mit „Die Einstellungen der neuesten Version bleiben unverändert.“
9. **Übersicht (09.12.2026, technisch):** Der Wähler der Übersicht bearbeitet nichts; „Diese Version bearbeiten“ erscheint dort nur mit Schreibrecht für ein Feld von `globalSettings` und gilt danach auch auf der Detailseite (Freischaltung je Datei und Variante, Entscheidung 4).
