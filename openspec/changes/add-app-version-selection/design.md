# Technischer Entwurf: Versionswähler für den Bereich App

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

## Gestaltungsvorlage (verbindlich)

Figma „Designsystem SVA Studio“, Seite **„App · Versionen“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=361-5507

| Frame | Inhalt |
| --- | --- |
| V1 · Module – neueste Version gewählt | `Select` „App-Version“ im Seitenkopf unter der Beschreibung, Hilfetext zur Gültigkeit |
| V2 · Versionsauswahl geöffnet | Optionen mit Gültigkeitsbereich |
| V3 · Ältere Version – schreibgeschützt | `Alert` (Warning) „Ältere Version“, sekundärer Button „Diese Version bearbeiten“, tertiär „Zur neuesten Version wechseln“ |
| V4 · Ältere Version wird bearbeitet | `Alert` (Warning) „Sie bearbeiten eine ältere Version“, Feldhinweis „In 1 anderen Version abweichend“ |
| V5 · Dialog – Speichern in älterer Version bestätigen | `Dialog` mit „Abbrechen“ und „Für ältere Version speichern“ |
| V6 · Gespeichert, Abweichung anzeigen | `Alert` (Success) „Gespeichert für App 2.1.0 bis vor 3.0.0“, `Help` (Expanded) mit Werten je Variante |

## Entscheidungen

1. **Nur `globalSettings`.** Der Wähler listet die Einträge mit `name === 'globalSettings'`. Alle bisherigen Modulseiten bearbeiten nur dieses Dokument.
2. **Gültigkeitsbereich berechnen, nicht speichern.** Reine Funktion `resolveAppVersionRanges(records)` in `packages/sva-mainserver/src/app-version-ranges.ts` (clientsicher exportiert):
   - Versionsnummern aus Ziffern und Punkten (`/^\d+(\.\d+)*$/`) werden segmentweise numerisch verglichen, fehlende Segmente zählen als 0 (`2.1` = `2.1.0`, wie `Gem::Version`)
   - aufsteigend sortiert gilt jede Variante von ihrer Nummer bis vor die nächsthöhere; die höchste gilt „ab … (neueste)“
   - die unversionierte gilt für „Ältere Apps (ohne Version)“; gibt es keine versionierte, heißt sie „Alle App-Versionen“ und ist die neueste
   - andere Schreibweisen (z. B. `2.1.0-beta`, Leerzeichen) erhalten den Zustand `unclear`: Bezeichnung „Version {{version}} – nicht eindeutig einordbar“, nie Standard, nur lesend
   - doppelte Nummern erhalten den Zustand `duplicate`: nur lesend, Hinweis, dass die App nur eine davon nutzt
   - Ergebnis je Eintrag: `{ id, version, kind: 'newest' | 'range' | 'legacy' | 'all' | 'unclear' | 'duplicate', from?, to? }`
3. **Bereichszustand ohne Speicherung.** Ein React-Kontext `AppVersionProvider` in einer gemeinsamen Layout-Route für `/app-configuration/modules` und alle Unterseiten hält die gewählte `id`.
   - Kein URL-Parameter, kein `localStorage`, kein `sessionStorage`.
   - Neuladen, neue Anmeldung, Mandantenwechsel oder Verlassen von `/app-configuration/modules*` setzen auf die neueste Variante zurück.
4. **Freischalten je Auswahl.** „Diese Version bearbeiten“ setzt `unlocked = true` für die aktuell gewählte ältere Variante. Ein Versionswechsel oder das Verlassen des Bereichs setzt die Freischaltung zurück. Ohne `application-workspace.settings.update` gibt es die Aktion nicht.
5. **Wechsel gesperrt bei ungespeicherten Änderungen.** Der `Select` ist dann deaktiviert, mit Hilfetext „Erst speichern oder Änderungen verwerfen“. Zusätzlich bleibt der bestehende Verlassen-Schutz aktiv.
6. **Bestätigung nur bei älterer Variante.** Speichern in der neuesten Variante bleibt ohne Dialog.
7. **Abweichungshinweis aus den gelesenen Varianten.**
   - Die Modulseite liest beim Öffnen zusätzlich die `fields` aller anderen auswertbaren Varianten. Das sind dieselben Server-Funktionen, nur parallel; die Ergebnisse werden zwischengespeichert wie heute im Editor (`cache`).
   - Ein Feld gilt als abweichend, wenn seine Projektion (Zustand und Wert) in mindestens einer anderen Variante anders ist.
   - Geheimnisfelder (`secretField`) vergleichen nur den Zustand.
   - Ladefehler einer anderen Variante blenden den Hinweis aus, blockieren aber nicht die Seite.
8. **Keine neue Berechtigung.** Lesen und Schreiben wie bisher über `application-workspace.settings.*`.

## Oberfläche

- **Seitenkopf** (Übersicht und Detailseiten), unter der Beschreibung:
  - `Select` „App-Version“, Optionen = Gültigkeitsbereiche, neueste zuerst
  - Hilfetext je Auswahl: „Gilt für die aktuelle und alle künftigen App-Versionen.“ oder „Gilt nur für App-Versionen ab {{from}} und vor {{to}}.“
- **Ältere Variante, gesperrt:**
  - `Alert` (Warning) „Ältere Version“ mit Beschreibung des Bereichs
  - `Button` Secondary „Diese Version bearbeiten“, `Button` Tertiary „Zur neuesten Version wechseln“
  - alle Felder schreibgeschützt (wie ohne Schreibrecht)
- **Ältere Variante, freigeschaltet:** `Alert` (Warning) „Sie bearbeiten eine ältere Version“ + „Zur neuesten Version wechseln“.
- **Feldhinweis:** `Help` Layout=Labeled „In {{count}} anderen Version(en) abweichend“; aufgeklappt eine Zeile je Variante „{{Bereich}}: {{Wert}}“, die eigene mit „(diese Version)“.
- **Dialog** vor dem Speichern in älterer Variante:
  - Titel „Änderungen für eine ältere Version speichern?“
  - Beschreibung mit Bereich
  - Aktionen „Abbrechen“ (Fokus) und „Für ältere Version speichern“ (Primary Brand)
- **Rückmeldung:** `Alert` (Success) „Gespeichert für {{Bereich}}“; bei älterer Variante zusätzlich „Die Einstellungen der neuesten Version bleiben unverändert.“
- **Nicht einordbare oder doppelte Nummer:** `Alert` (Error) mit Hinweis, dass der Mainserver die Einstellungen sonst nicht zuverlässig ausliefert; Korrektur auf der Seite „App-Konfiguration“.

Texte unter `interfaces.appConfiguration.versions.*` in DE und EN.

## Risiken / Trade-offs

- Die Berechnung bildet die Mainserver-Regel nach. Ändert sich `find_static_content`, muss `resolveAppVersionRanges` mitziehen; ein Test mit denselben Beispielen wie im Mainserver sichert das ab.
- Das Studio weiß nicht, welche App-Versionen im Umlauf sind. Eine Variante kann also gültig, aber ungenutzt sein.
- Zusätzliche Lesezugriffe je Modulseite für den Abweichungshinweis (eine Anfrage je Variante, typischerweise 1–3).

## Offene Fragen (Umsetzung startet mit den markierten Annahmen)

1. Soll auch die Seite „App-Konfiguration“ den Gültigkeitsbereich anzeigen? **Annahme: nein, eigener Folgeauftrag.**
2. Bearbeiten älterer Varianten zusätzlich nur mit `integration.manage`? **Annahme: nein.**
3. ~~Feedback von Julia und Daniel~~ Beide haben dem Konzept am 30.11.2026 zugestimmt (Daumen hoch).
