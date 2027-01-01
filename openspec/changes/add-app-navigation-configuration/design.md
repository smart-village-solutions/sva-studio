# Technischer Entwurf: Navigation (Tableiste und Menü)

## Belegter Bestand

Quellenprüfung: App `smart-village-app-app` `master` (`4adebd72`); Mindestversionen über die Tags. Bestand laut Strukturkatalog vom 15.11.2026 (`docs/reports/2026-11-15-static-json-strukturkatalog.md` Z. 69–74; 45 Kommunen): `tabNavigation` bei 35 Kommunen, `about` bei 25, `homeAbout` bei 23.

Grundbefund: `globalSettings.navigation` entscheidet, welche Navigation die App baut (`src/index.js` Z. 66 → `Navigator.tsx` Z. 62). `"drawer"` → Seitenmenü aus der Datei `navigation`; jeder andere Wert oder fehlend (`'tab'`, `SettingsProvider.js` Z. 8) → Tableiste aus der Datei `tabNavigation`. Im Tab-Modus ist das Menü der Standard-Tab „Menü“ mit der Liste aus der Datei `about`. Vor App 4.1.0 sind die Tabs fest in der App, und der Tab „Menü“ liest die Datei `homeAbout` (Tag `v4.0.0`).

### Tableiste (Datei `tabNavigation`)

Geladen in `MainTabNavigator.tsx` Z. 30–34. Ein Eintrag in `tabConfigs` ist eine Zeichenkette (Standard-Tab, Z. 47–55) oder ein Objekt (eigener Tab, `tabConfig.tsx` Z. 164–229).

| Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| Datei fehlt | `MainTabNavigator.tsx` Z. 37 | fünf Standard-Tabs Start, Service, POI, Events, Menü | – | Hinweis mit Vorschau (Entscheidung 6) |
| `tabConfigs` (Reihenfolge) | `MainTabNavigator.tsx` Z. 45–73 | Reihenfolge der Tabs | – | ab 1d nach Verwendungsprüfung |
| `tabConfigs[*]` als Zeichenkette | `MainTabNavigator.tsx` Z. 47–55, 73 | Standard-Tab `Home`/`Service`/`Index`/`Events`/`About`, Beschriftung und Icon aus der App (`texts.js` Z. 1859–1867); unbekannte Namen fallen still weg | – | nur anzeigen |
| `tabConfigs[*].label` | `tabConfig.tsx` Z. 204 | Beschriftung unter dem Icon | – | editierbar (Pflicht) |
| `tabConfigs[*].accessibilityLabel` | `tabConfig.tsx` Z. 203 | Vorlesetext, immer mit dem Zusatz „(Tab i von n)“ | die Beschriftung | editierbar |
| `tabConfigs[*].iconName` | `tabConfig.tsx` Z. 215; `TabBarIcon.tsx` Z. 23–29 | Icon des Tabs; Name aus dem Objekt `Icon` der App (`Icon.tsx` ab Z. 312), sonst Name aus dem Icon-Set der App (`Icon.tsx` Z. 198–229; vor 5.0.0 nur Tabler) | ohne `iconName`, `icon` und `svg`: Fragezeichen-Icon (`TabBarIcon.tsx` Z. 172) | editierbar (Philipp, 10.12.2026) |
| `tabConfigs[*].activeIconName` | `tabConfig.tsx` Z. 209; `tabIconHelper.ts` Z. 45–53 | Icon des gewählten Tabs, ab App 4.1.1 | `iconName` | editierbar (Philipp, 10.12.2026) |
| `tabConfigs[*].iconSet` | `tabConfig.tsx` Z. 216; `TabBarIcon.tsx` Z. 192 | Icon-Set nur für diesen Tab, statt des Icon-Sets der App (#2183: PRÜFEN) | Icon-Set der App | erhalten |
| `tabConfigs[*].isHighlightedTab` | `tabConfig.tsx` Z. 219 | hervorgehobener Tab | – | erhalten |
| `tabConfigs[*].screen`, `params.*`, `tilesScreenParams.*` | `tabConfig.tsx` Z. 196–198 | Ziel des Tabs | – | ab 1d nach Verwendungsprüfung bearbeiten |
| Farben (`activeTintColor` …, `themeColors.dark.*`), `tabBarIconFillOnFocus`, Feinlayout, Bild-Icons | `tabNavigationHelper.ts` Z. 21–30, `MainTabNavigator.tsx` Z. 39, `tabConfig.tsx` Z. 174–223 | Darstellung der Tableiste | – | erhalten |

### Menü im Tab-Modus (Datei `about`)

| Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| Datei fehlt | SaaS-Mainserver (`docs/reference/static-jsons-mainserver-app.md` Z. 32) | der Mainserver liefert ersatzweise `homeAbout` | – | Hinweis (Vertrag Entscheidung 9) |
| Liste leer, oder `about` und `homeAbout` fehlen | `About.js` Z. 50 | der Tab „Menü“ zeigt nur die Versionsnummer, auch ohne „App-Einstellungen“ | – | Hinweis |
| `$[*]` (Reihenfolge) | `About.js` Z. 66–90 | Einträge im Tab „Menü“ | – | editierbar (Reihenfolge) |
| `$[*].title` | `TextListItem.tsx` Z. 130–140; Schlüssel der Liste `About.js` Z. 89 | Zeilentext | – | editierbar (Pflicht) |
| `$[*].accessibilityLabel` | `TextListItem.tsx` Z. 206–207 | Vorlesetext | Titel mit dem Zusatz „(Taste)“ (Z. 151, `consts.js`) | editierbar |
| `$[*].routeName`, `$[*].params.*` | `TextListItem.tsx` | Ziel beim Antippen | – | für bestätigte Ziele bearbeiten |
| `$[*].iconName`, `$[*].icon` | kein Verbraucher (`About.js`, `listHooks.js`; `TextListItem.tsx` Z. 97–120, `CardListItem.js` Z. 24, 125 nur Mängelmelder) | – | – | erhalten |
| fester Eintrag „App-Einstellungen“ | `About.js` Z. 57–64 | wird angehängt, wenn die Liste nicht leer ist und kein Eintrag `routeName: 'Settings'` hat | – | Hinweis |

Die Datei `navigation` versorgt den Drawer. Die Informationsliste `about` und ihre Rückfallquelle `homeAbout` werden unabhängig vom Drawer aufgelöst.

## Feldregister Navigation

Einträge nach `add-app-configuration-module-contract`, Entscheidung 1. Alle Felder gehören dem Navigation-Plugin.

| Feld | Dokument | Pfad | Feldart | Mindest-App-Version |
| --- | --- | --- | --- | --- |
| `navigationTabs` | `tabNavigation` | `tabConfigs` | Liste mit Verwendungsprüfung | 4.1.0 |
| `navigationTabs[].label` | `tabNavigation` | `tabConfigs[*].label` | Text | 4.1.0 |
| `navigationTabs[].accessibilityLabel` | `tabNavigation` | `tabConfigs[*].accessibilityLabel` | Text | 4.1.0 |
| `navigationTabs[].iconName` | `tabNavigation` | `tabConfigs[*].iconName` | Auswahl (Icon) | 5.0.0 |
| `navigationTabs[].activeIconName` | `tabNavigation` | `tabConfigs[*].activeIconName` | Auswahl (Icon) | 5.0.0 |
| `navigationMenu` | `about` | `$` (Liste) | Informationsliste | 4.1.0 |
| `navigationMenu[].title` | `about` | `[*].title` | Text | 4.1.0 |
| `navigationMenu[].accessibilityLabel` | `about` | `[*].accessibilityLabel` | Text | 5.0.0 |

Der Host ergänzt die bisherigen Einzelfelder um den Modus `globalSettings.navigation` und die bestätigten Bereiche für Drawer, Informationslisten, Kachel- und Listenseiten. Die Konfiguration der Bibliotheken verbleibt beim Designplugin. Der Host liefert die für den jeweiligen Build verfügbaren Symbole und ihre wirksame Reihenfolge. Er legt keine fremden Inhalte des Leitdokuments offen.

## Befunde

1. **Unbekannte Standard-Tabs verschwinden still.** Eine Zeichenkette, die keinem Standard-Tab entspricht (z. B. `"home"`), fällt in der App ohne Meldung weg (`MainTabNavigator.tsx` Z. 73).
2. **Nebenbefund App: totes Feld `Screen`.** Einige Kommunen schreiben `Screen` (großes S); die App liest nur `screen` (`tabConfig.tsx` Z. 196). (#2183: `$.tabConfigs[*].Screen [BESTAND]`). An das App-Team melden.
3. **Deep-Links sind an die erste Position gebunden.** Die App konfiguriert `Stack0` mit `Home` (`config.ts` Z. 21–39, `index = 0`). Der tatsächliche Kaltstart ohne Link ist gesondert nachzuweisen.
4. **Titel sind Schlüssel der Liste.** Die App nutzt den Titel im Menü als Schlüssel (`About.js` Z. 89); doppelte Titel können die Liste stören.

## Entscheidungen für die Umsetzung

Maßgeblich sind [die Szenarien](specs/app-navigation-configuration/spec.md) und die [Verwendungsprüfung im Fachkonzept](../../../docs/reference/app-seiten-und-navigation.md#63-verwendungen-vor-strukturänderungen-prüfen).

- **1a.** Für eine gemeinsame Vorschauversion jede Quelle unabhängig auflösen und einzeln speichern. Vor dem Speichern den Wirkungsbereich mit den für ihn geltenden Navigationsarten abgleichen. Auch eine im Vorschaukontext inaktive Tableiste kann für ältere Apps aktiv sein. Die Übernahme bestätigt dann ausdrücklich diese öffentliche Wirkung.
- **1b.** Den Baum aus den wirksamen Dokumenten ableiten. Gemeinsame Ziele anhand der Dokument-ID im Mandanten öffnen. Rückverweise nur im aktuellen Pfad abbrechen. Die Vorschau zeigt nachgewiesene Darstellungen und kennzeichnet Lücken. Die Prüfung am Gerät bleibt erforderlich.
- **1d.** Ein Auswahlfeld steuert Tableiste oder Seitenmenü. Die Zielkonfiguration muss vor dem Moduswechsel bestätigt sein. Anschließend je betroffenem Versionsbereich Einstiege, Indexziele und wirksame Tabs einschließlich Positionsansagen prüfen. Bei unklarer Wirkung bleibt die jeweilige Strukturänderung gesperrt. Erst nach Anzeige der Folgen und Bestätigung den Modus separat schreiben. Ein unbestätigter Ausgang erfordert erneutes Lesen.
- **Seiten in 1d.** Für neue JSON-Dokumente den exakten Namen über den geprüften Mainserver-Vertrag sichern und die Identität unabhängig zurücklesen. Eine gewählte Variante erst nach gesonderter Entfernung aller Verweise und Prüfung der Rückfälle löschen. Das bestehende Variantenrecht bleibt erforderlich.

Die vorhandene Listenprüfung auf ungültige oder doppelte Ursprünge und Revisionskonflikte bleibt bestehen. Für neue Einträge ist ein fehlender Ursprung nur bei erlaubter Neuanlage zulässig. Keine dauerhafte Identität aus der Listenposition ableiten. Vor der späteren Delegation stabile Identitäten und private Entwürfe nachweisen.

## Frühere Entscheidungen zum Vergleich

Die folgenden Festlegungen vom Dezember dokumentieren die Ausgangslage einschließlich der damaligen Einschränkungen und Sonderfälle. Für den aktuellen Lieferumfang gelten die oben verlinkten Anforderungen. Sie ersetzen insbesondere die frühere Bindung an das Leitdokument, das gemeinsame Speichern, die Schreibverbote für Modus, Reihenfolge und Ziele sowie die Beschränkung auf zwei Iconbibliotheken.

1. **Eigenes Plugin** (#2183 Z. 13: „Eigenes Plugin gemäß Bedienzuschnitt.“; #2180 Z. 131). Lesen mit dem Leserecht des Plugins, Speichern mit dem Schreibrecht. Seite „Navigation“ unter „App“ (#2183 Menüfolge).
2. **Versionswähler** (Philipp, 03.12.2026) mit `globalSettings` als Leitdokument und `tabNavigation` und `about` als Folgedokumenten. Der Server liefert die Versionsbereiche von `globalSettings` ohne IDs und Inhalt (Vertrag Entscheidung 11).
3. **Navigationsart nur anzeigen** (Carsten, 09.12.2026): „Die App nutzt die Tableiste.“ bzw. „Die App nutzt das Seitenmenü.“
4. **Seitenmenü** (Carsten, 09.12.2026). Die App baut dann keine Tableiste (`Navigator.tsx` Z. 62); auf der Startseite steht `homeAbout` (`HomeScreen.js` Z. 100–107); `about` erscheint nur über die Seite „About“ (`defaultStackConfig.tsx` Z. 140).
   - Reiter „Tableiste“: nur der Hinweis „Die App nutzt das Seitenmenü“ mit „Die Tableiste wird deshalb in der App nicht angezeigt. Das SVS-Team kann das im Mainserver umstellen.“
   - Reiter „Menü“: bearbeitbar, mit dem Hinweis „Die App nutzt das Seitenmenü“ und „Diese Einträge erscheinen nur, wenn ein Eintrag im Seitenmenü auf diese Liste führt.“
5. **Tableiste** (Carsten, 09.12.2026; #2183: „Zuerst Standard-Tabs … gestalten“):
   - Tabs in der Reihenfolge der Datei, ohne Umsortieren, Hinzufügen oder Entfernen.
   - Standard-Tabs: Beschriftung aus der App (`texts.js` Z. 1859–1867) und „Standard-Tab der App. Beschriftung und Icon legt die App fest.“
   - Eigene Tabs: Beschriftung (Pflicht) und Text für Screenreader, Hilfetext „Ohne Angabe: die Beschriftung.“ Dazu „Icon“ und „Icon bei aktivem Tab“ nach Entscheidung 12.
   - Unbekannter Standard-Name (Befund 1): Warnhinweis „Wird in der App nicht angezeigt“ mit „Die App kennt keinen Standard-Tab „home“. Der Eintrag bleibt beim Speichern unverändert.“
   - Alle anderen Schlüssel eines Tabs bleiben erhalten. Der Server lehnt Änderungen an Anzahl, Reihenfolge oder Standard-Tabs mit `rejected`, Grund `fixedTabs`, ab; ebenso einen neuen Eintrag (`origin: null`). Verglichen wird mit dem geladenen Stand; hat sich die Liste im Mainserver geändert, gilt zuerst der Listenkonflikt (Vertrag Entscheidung 8; Vertrag Entscheidung 5: modulspezifischer Grund; #2183: „serverseitige Validierung auch bei direkten API-Aufrufen“, „Nur die eigenen freigegebenen Pfade ändern“).
6. **Fehlt `tabNavigation`**: Hinweis „Keine Tableiste angelegt“ mit dem Text zur fehlenden Datei (Vertrag Entscheidung 9), darunter „Bis dahin zeigt die App diese Standard-Tabs:“ und die fünf Standard-Tabs (`MainTabNavigator.tsx` Z. 37). Bei Seitenmenü gilt Entscheidung 4.
7. **Menü** (#2183: „Hauptmenü“; #2180 Z. 5 und 9: „einen Menüpunkt umsortieren“):
   - Reihenfolge mit „Nach oben“ und „Nach unten“ (Carsten, 09.12.2026).
   - Titel (Pflicht) und Text für Screenreader, Hilfetext „Ohne Angabe: der Titel mit dem Zusatz (Taste).“
   - Ein geänderter Titel muss eindeutig sein (Befund 4, Carsten, 09.12.2026): Feldfehler „Diesen Titel gibt es im Menü schon.“, Speicherleiste „Ungespeicherte Änderungen · Bitte einen anderen Titel wählen, dann speichern.“ Doppelte Bestandstitel sperren nicht.
   - Hinweis „App-Einstellungen“ unter der Liste, wenn kein Eintrag `routeName: 'Settings'` hat (`About.js` Z. 57–64).
   - Fehlt `about` oder ist die Liste leer: Hinweis zur fehlenden Datei (Vertrag Entscheidung 9).
   - Ziele werden nicht angezeigt (Carsten, 09.12.2026). Alle anderen Schlüssel bleiben erhalten.
   - Einträge anlegen oder entfernen geht nicht. Enthält ein Request einen neuen Eintrag (`origin: null`) oder fehlt ein Eintrag des geladenen Stands, lehnt der Server mit `rejected`, Grund `fixedMenuEntries`, ab; der Listenkonflikt geht vor (wie Entscheidung 5; Carsten, 10.12.2026).
8. **Listen** nach Vertrag Entscheidung 8. Tabs und Menüeinträge haben keine Kennung; `origin` ist nur der Index.
9. **Ein Speichern für beide Dateien** nach Vertrag Entscheidung 11. `globalSettings` wird nicht geschrieben.
10. **Wirkung je App-Version** nach Vertrag Entscheidung 7: alle Felder ab App 4.1.0, Icons der Tabs und Text für Screenreader im Menü ab 5.0.0.
11. **Keine Zeichengrenzen** (Carsten, 09.12.2026).
12. **Icons der eigenen Tabs** (Philipp, 10.12.2026: „Bei den Settings für die Navigation sollte es auch möglich sein, die passenden Icons aus einer Icon-Bibliothek auszuwählen. An anderer Stelle sollte es zudem auch möglich, aus mehreren Icon Sets eines generell für die App zu wählen.“; #2183: `iconName`, `activeIconName` BESTAND):
   - Felder „Icon“ (`iconName`) und „Icon bei aktivem Tab“ (`activeIconName`) mit `IconPicker` aus `@sva/studio-ui-react` (Figma „SVA Studio/IconPicker“). Zur Auswahl stehen die Namen des Icon-Sets der App aus `add-app-design-configuration` (`settings.iconFamilies`; ohne Angabe Tabler, das Haupt-Set der App vor Ionicons, `IconProvider.tsx` Z. 22), so wie die App 5.0.0 sie kennt, auch die `-filled`-Varianten (`tabler-icons-react-native` ^3.1.0, `@expo/vector-icons` 15.1.1 `FontAwesome6`). Gespeichert wird der Name. Einen neu gewählten Namen, den es im Icon-Set der App nicht gibt, lehnt der Server mit `invalid` ab.
   - Die App nimmt für manche Namen ein eigenes SVG (`Icon.tsx` Z. 252–269, `mappings/customSvg.tsx`, z. B. `info`) oder einen anderen Namen des Sets (`Icon.tsx` Z. 206, `mappings/tabler.tsx`, `mappings/fontawesome6.tsx`, z. B. `home` → `home-2`). Die Vorschau im Picker zeigt, was die App zeigt.
   - Hilfetext bei „Icon bei aktivem Tab“: „Ohne Angabe: das Icon oben.“ Ein gesetztes Icon kann man dort wieder entfernen. „Icon“ lässt sich nur ersetzen, weil die App ohne `iconName`, `icon` und `svg` ein Fragezeichen zeigt (`TabBarIcon.tsx` Z. 172).
   - Wirkt ab App 5.0.0, weil das Icon-Set der App erst dort wirkt (`IconProvider.tsx` Z. 22–51).
   - Ein Name im Bestand außerhalb der Auswahl (z. B. `Location`, ein Schlüssel des Objekts `Icon`, `Icon.tsx` ab Z. 312) wird mit Vorschau wie in der App angezeigt und bleibt beim Speichern anderer Änderungen erhalten.
   - Tabs mit Bild-Icon (`icon` oder `svg`, ohne `iconName`) bekommen keine Icon-Felder, sondern den Hinweis „Dieser Tab nutzt ein Bild als Icon. Es bleibt unverändert.“ Ein gesetzter `iconName` würde das Bild verdrängen (`tabIconHelper.ts` Z. 24).
   - Tabs mit eigenem `iconSet` (`tabConfig.tsx` Z. 216; `TabBarIcon.tsx` Z. 192): „Icon“ und „Icon bei aktivem Tab“ bleiben nur erhalten, schreibgeschützt.
   - Keine Icons im Menü: Die App zeigt `iconName` dort nicht (`About.js`, `listHooks.js`; `TextListItem.tsx` Z. 97–120, `CardListItem.js` Z. 24, 125 nur Mängelmelder).

## Frühere Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Navigation“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=523-3720

| Frame | Inhalt |
| --- | --- |
| 01 · Tableiste | eigener Tab mit Beschriftung, Text für Screenreader und Icons; Standard-Tab mit Hinweis |
| 02 · Menü | Titel, Text für Screenreader, „Nach oben“/„Nach unten“, Hinweis „App-Einstellungen“ |
| 03 · Ältere Version | Version 4.1.0 bis vor 5.0.0, erst nach „Diese Version bearbeiten“ bearbeitbar (`add-app-version-selection`) |
| 04 · Smartphone | Tableiste in schmaler Ansicht |
| 05 · Feldfehler | Beschriftung leer |
| 06 · Seitenmenü aktiv | Reiter Tableiste nur mit Hinweis |
| 07 · Unbekannter Standard-Tab | Hinweis „Wird in der App nicht angezeigt“ |
| 08 · Tableiste fehlt | Hinweis zur fehlenden Datei, Vorschau der fünf Standard-Tabs |
| 09 · Doppelter Titel | Feldfehler im Menü |
| 10 · Icon wählen | Auswahl mit Suche für „Icon“ eines eigenen Tabs, Icon-Set der App Tabler |
