# Technischer Entwurf: Navigation (Tableiste und Menü)

Gekürzt nach der Funktionsliste Navigation (Carsten, 09.12.2026). Jede Regel hat eine Quelle: App-Code, Ticket, Vertrag oder eine Entscheidung von Carsten.

## Belegter Bestand

Quellenprüfung: App `smart-village-app-app` `master` (`4adebd72`); Mindestversionen über die Tags. Bestand laut Strukturkatalog vom 15.11.2026 (`docs/reports/2026-11-15-static-json-strukturkatalog.md` Z. 69–74; 45 Kommunen): `tabNavigation` bei 35 Kommunen, `about` bei 25, `homeAbout` bei 23. Alle Pfade aus #2183 für `tabNavigation` und `about` sind unten eingeordnet; Pfade mit PRÜFEN bleiben erhalten.

Grundbefund: `globalSettings.navigation` entscheidet, welche Navigation die App baut (`src/index.js` Z. 66 → `Navigator.tsx` Z. 62). `"drawer"` → Seitenmenü aus der Datei `navigation`; jeder andere Wert oder fehlend (`'tab'`, `SettingsProvider.js` Z. 8) → Tableiste aus der Datei `tabNavigation`. Im Tab-Modus ist das Menü der Standard-Tab „Menü“ mit der Liste aus der Datei `about`. Vor App 4.1.0 sind die Tabs fest in der App, und der Tab „Menü“ liest die Datei `homeAbout` (Tag `v4.0.0`).

### Tableiste (Datei `tabNavigation`)

Geladen in `MainTabNavigator.tsx` Z. 30–34. Ein Eintrag in `tabConfigs` ist eine Zeichenkette (Standard-Tab, Z. 47–55) oder ein Objekt (eigener Tab, `tabConfig.tsx` Z. 164–229).

| Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| Datei fehlt | `MainTabNavigator.tsx` Z. 37 | fünf Standard-Tabs Start, Service, POI, Events, Menü | – | Hinweis mit Vorschau (Entscheidung 6) |
| `tabConfigs` (Reihenfolge) | `MainTabNavigator.tsx` Z. 45–73 | Reihenfolge der Tabs | – | nur anzeigen (Carsten, 09.12.2026) |
| `tabConfigs[*]` als Zeichenkette | `MainTabNavigator.tsx` Z. 47–55, 73 | Standard-Tab `Home`/`Service`/`Index`/`Events`/`About`, Beschriftung und Icon aus der App (`texts.js` Z. 1859–1867); unbekannte Namen fallen still weg | – | nur anzeigen |
| `tabConfigs[*].label` | `tabConfig.tsx` Z. 204 | Beschriftung unter dem Icon | – | editierbar (Pflicht) |
| `tabConfigs[*].accessibilityLabel` | `tabConfig.tsx` Z. 203 | Vorlesetext, immer mit dem Zusatz „(Tab i von n)“ | die Beschriftung | editierbar |
| `tabConfigs[*].iconName`, `activeIconName`, `isHighlightedTab` | `tabConfig.tsx` Z. 209–219 | Icons, hervorgehobener Tab | – | erhalten (Carsten, 09.12.2026) |
| `tabConfigs[*].screen`, `params.*`, `tilesScreenParams.*` | `tabConfig.tsx` Z. 196–198 | Ziel des Tabs | – | erhalten, nicht angezeigt |
| Farben (`activeTintColor` …, `themeColors.dark.*`), `tabBarIconFillOnFocus`, Feinlayout, Bild-Icons | `tabNavigationHelper.ts` Z. 21–30, `MainTabNavigator.tsx` Z. 39, `tabConfig.tsx` Z. 174–223 | Darstellung der Tableiste | – | erhalten |

### Menü im Tab-Modus (Datei `about`)

| Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| Datei fehlt | SaaS-Mainserver (`docs/reference/static-jsons-mainserver-app.md` Z. 32) | der Mainserver liefert ersatzweise `homeAbout` | – | Hinweis (Vertrag Entscheidung 9) |
| Liste leer, oder `about` und `homeAbout` fehlen | `About.js` Z. 50 | der Tab „Menü“ zeigt nur die Versionsnummer, auch ohne „App-Einstellungen“ | – | Hinweis |
| `$[*]` (Reihenfolge) | `About.js` Z. 66–90 | Einträge im Tab „Menü“ | – | editierbar (Reihenfolge) |
| `$[*].title` | `TextListItem.tsx` Z. 130–140; Schlüssel der Liste `About.js` Z. 89 | Zeilentext | – | editierbar (Pflicht) |
| `$[*].accessibilityLabel` | `TextListItem.tsx` Z. 206–207 | Vorlesetext | Titel mit dem Zusatz „(Taste)“ (Z. 151, `consts.js`) | editierbar |
| `$[*].routeName`, `$[*].params.*` | `TextListItem.tsx` | Ziel beim Antippen | – | erhalten, nicht angezeigt |
| `$[*].iconName`, `$[*].icon` | kein Verbraucher | – | – | erhalten |
| fester Eintrag „App-Einstellungen“ | `About.js` Z. 57–64 | wird angehängt, wenn die Liste nicht leer ist und kein Eintrag `routeName: 'Settings'` hat | – | Hinweis |

Die Datei `navigation` (Seitenmenü) bearbeitet dieser Change nicht (Carsten, 09.12.2026: später). Ebenso nicht: Kachel-Settings in `globalSettings`, frei benannte Inhalte (`children`, `tiles`, `widgets`) und alle Pfade mit Status PRÜFEN. Sie bleiben erhalten.

## Feldregister Navigation

Einträge nach `add-app-configuration-module-contract`, Entscheidung 1. Alle Felder gehören dem Navigation-Plugin.

| Feld | Dokument | Pfad | Feldart | Mindest-App-Version |
| --- | --- | --- | --- | --- |
| `navigationTabs` | `tabNavigation` | `tabConfigs` | Liste; Anzahl und Reihenfolge unveränderlich (Entscheidung 5) | 4.1.0 |
| `navigationTabs[].label` | `tabNavigation` | `tabConfigs[*].label` | Text | 4.1.0 |
| `navigationTabs[].accessibilityLabel` | `tabNavigation` | `tabConfigs[*].accessibilityLabel` | Text | 4.1.0 |
| `navigationMenu` | `about` | `$` (Liste) | Liste | 4.1.0 |
| `navigationMenu[].title` | `about` | `[*].title` | Text | 4.1.0 |
| `navigationMenu[].accessibilityLabel` | `about` | `[*].accessibilityLabel` | Text | 5.0.0 |

**Abgeleitetes Lesefeld** `navigationMode` (`tab` | `drawer`) aus `globalSettings.navigation` (Vertrag Entscheidungen 1 und 11, „Abgeleitete Werte aus dem Leitdokument“).

## Befunde

1. **Unbekannte Standard-Tabs verschwinden still.** Eine Zeichenkette, die keinem Standard-Tab entspricht (z. B. `"home"`), fällt in der App ohne Meldung weg (`MainTabNavigator.tsx` Z. 73).
2. **Nebenbefund App: totes Feld `Screen`.** Einige Kommunen schreiben `Screen` (großes S); die App liest nur `screen` (`tabConfig.tsx` Z. 196). Der Wert wirkt dann nicht. Beleg für den Bestand: #2183 (`$.tabConfigs[*].Screen [BESTAND]`). An das App-Team melden.
3. **Nebenbefund App: Deep-Links öffnen immer den ersten Tab** mit der Startseite (`config.ts` Z. 21–39, `index = 0`, TODO im Code). An das App-Team melden.
4. **Titel sind Schlüssel der Liste.** Die App nutzt den Titel im Menü als Schlüssel (`About.js` Z. 89); doppelte Titel können die Liste stören.

## Entscheidungen

1. **Eigenes Plugin** (#2183: „Eigenes Plugin gemäß Bedienzuschnitt. app-navigation ist nur eine Planungskennung; die technische ID bleibt vor Umsetzung festzulegen.“; #2180 Z. 131: Plugin-Aktivierung und Actions serverseitig prüfen). Lesen mit dem Leserecht des Plugins, Speichern zusätzlich mit dem Schreibrecht. Eigene Seite „Navigation“ unter „App“ (#2183 Menüfolge).
2. **Versionswähler mit `globalSettings` als Leitdokument** (Philipp, 03.12.2026: Versionswähler auf jeder Modulseite). Navigation hat kein Feld in `globalSettings`; `tabNavigation` und `about` sind Folgedokumente (Vertrag Entscheidung 11). Der Server liefert die Versionsbereiche von `globalSettings` ohne IDs und Inhalt (Vertrag Entscheidung 11, „Leitdokument ohne lesbares Feld“, Carsten, 09.12.2026).
3. **Navigationsart nur anzeigen** (Carsten, 09.12.2026). Die Seite nennt sie: „Die App nutzt die Tableiste.“ bzw. „Die App nutzt das Seitenmenü.“ Umschalten gibt es nicht.
4. **Seitenmenü aktiv** (Carsten, 09.12.2026). Nutzt die gewählte Version das Seitenmenü, baut die App keine Tableiste (`Navigator.tsx` Z. 62) und zeigt auf der Startseite `homeAbout` statt `about` (`HomeScreen.js` Z. 100–107). `about` erscheint nur über die Seite „About“ (`defaultStackConfig.tsx` Z. 140), wenn das Seitenmenü auf sie führt.
   - Reiter „Tableiste“: nur der Hinweis (Vorrang vor Entscheidung 6) „Die App nutzt das Seitenmenü“ mit „Die Tableiste wird deshalb in der App nicht angezeigt. Das SVS-Team kann das im Mainserver umstellen.“, keine Felder. Ein Save mit Änderungen an `tabNavigation` endet mit `invalid` ohne Write.
   - Reiter „Menü“: bleibt bearbeitbar, mit dem Hinweis „Die App nutzt das Seitenmenü“ und „Diese Einträge erscheinen nur, wenn ein Eintrag im Seitenmenü auf diese Liste führt.“
5. **Tableiste** (Carsten, 09.12.2026; #2183: „Zuerst Standard-Tabs … gestalten“):
   - Die Tabs stehen in der Reihenfolge der Datei. Umsortieren, Hinzufügen und Entfernen gibt es nicht.
   - Standard-Tabs zeigen die Beschriftung aus der App und den Hinweis „Standard-Tab der App. Beschriftung und Icon legt die App fest.“ (`texts.js` Z. 1859–1867). Sie sind nicht änderbar.
   - Eigene Tabs: Beschriftung (Pflicht) und Text für Screenreader (Hilfetext „Ohne Angabe: die Beschriftung.“).
   - Ein Standard-Name, den die App nicht kennt, erscheint mit dem Warnhinweis „Wird in der App nicht angezeigt“ und dem Text „Die App kennt keinen Standard-Tab „home“. Der Eintrag bleibt beim Speichern unverändert.“ (Befund 1).
   - Alle anderen Schlüssel eines Tabs bleiben erhalten.
   - Ein Save, der Anzahl oder Reihenfolge der Tabs oder einen Standard-Tab ändert, endet mit `invalid` ohne Write, auch bei direkten API-Aufrufen.
6. **Fehlt `tabNavigation`**, zeigt der Reiter den Hinweis „Keine Tableiste angelegt“ mit dem Text zur fehlenden Datei (Vertrag Entscheidung 9) und darunter mit „Bis dahin zeigt die App diese Standard-Tabs:“ als Vorschau die fünf Standard-Tabs, die die App dann zeigt (`MainTabNavigator.tsx` Z. 37). Das Studio legt die Datei nicht an.
7. **Menü** (#2183: „Hauptmenü“; #2180 Z. 5 und 9: „einen Menüpunkt umsortieren“ als Prüfaufgabe der Abnahme):
   - Reihenfolge mit „Nach oben“ und „Nach unten“ (Carsten, 09.12.2026); am Rand ausgegraut wie in `add-app-news-configuration` Entscheidung 9.
   - Titel (Pflicht) und Text für Screenreader (Hilfetext „Ohne Angabe: der Titel mit dem Zusatz (Taste).“).
   - Ein geänderter Titel muss in der Liste eindeutig sein (Befund 4), sonst Feldfehler „Diesen Titel gibt es im Menü schon.“ und Speicherleiste „Ungespeicherte Änderungen · Bitte einen anderen Titel wählen, dann speichern.“; doppelte Bestandstitel sperren das Speichern nicht.
   - Unter der Liste steht der Hinweis, dass die App „App-Einstellungen“ selbst ans Ende hängt, solange kein Eintrag `routeName: 'Settings'` hat (`About.js` Z. 57–64).
   - Fehlt `about` oder ist die Liste leer, zeigt der Reiter den Hinweis zur fehlenden Datei (Vertrag Entscheidung 9). Fehlt `about`, zeigt die App über den Rückfall des Mainservers die Einträge aus `homeAbout`; diese bearbeitet das Studio nicht. Fehlt `globalSettings`, gilt die Regel des Vertrags für ein fehlendes Leitdokument.
   - Ziele werden weder angezeigt noch geändert (Carsten, 09.12.2026). Alle anderen Schlüssel eines Eintrags bleiben erhalten.
8. **Listen** nach Vertrag Entscheidung 8 (`origin` ist der Index im geladenen Stand). Ändert sich eine Liste im Mainserver, gilt der Konflikt für die ganze Liste.
9. **Ein Speichern für beide Dateien** nach Vertrag Entscheidung 11. `globalSettings` wird nie geschrieben.
10. **Wirkung je App-Version** nach Vertrag Entscheidung 7 mit dem Feldregister: Vor App 4.1.0 sind alle Felder schreibgeschützt mit „Wirkt erst ab App 4.1.0.“; der Text für Screenreader im Menü wirkt ab App 5.0.0.
11. **Keine Zeichengrenzen** über „Pflicht“ hinaus (Carsten, 09.12.2026).

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Navigation“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=523-3720

| Frame | Inhalt |
| --- | --- |
| 01 · Tableiste | eigener Tab mit Beschriftung und Text für Screenreader; Standard-Tab mit Hinweis |
| 02 · Menü | Titel, Text für Screenreader, „Nach oben“/„Nach unten“, Hinweis „App-Einstellungen“ |
| 03 · Ältere Version | Version 4.1.0 bis vor 5.0.0, erst nach „Diese Version bearbeiten“ bearbeitbar (`add-app-version-selection`) |
| 04 · Smartphone | Tableiste in schmaler Ansicht |
| 05 · Feldfehler | Beschriftung leer |
| 06 · Seitenmenü aktiv | Reiter Tableiste nur mit Hinweis aus Entscheidung 4 |
| 07 · Unbekannter Standard-Tab | Hinweis „Wird in der App nicht angezeigt“ |
| 08 · Tableiste fehlt | Hinweis zur fehlenden Datei, Vorschau der fünf Standard-Tabs |
| 09 · Doppelter Titel | Feldfehler im Menü |

## Offene Fragen

1. **Philipp:** Gehören die Farben der Tableiste zu Navigation oder zu Design?
