# Technischer Entwurf für Navigation und Seiten

## 0. Vorhandene JSONs und ihre Verweise lesen

Die [Bestandsprüfung](../../../docs/reference/app-seiten-und-navigation.md#92-bestandsprüfung-vom-1-januar-2027) belegt mehrstufige und gemeinsam verwendete Ziele. Die folgende Ableitung benötigt weder eine Einrichtungsmaske noch einen Import. Sie dient der Übersicht, der Zielauswahl und später der Verwendungsprüfung vor dem Speichern.

### Datenweg im Studio

1. **Zugang prüfen.** In `apps/sva-studio-react/src/lib/app-configuration-sync.server.ts` den vorhandenen Sitzungs-, Instanz- und Mainserver-Kontext sowie `app-configuration-access.ts` nutzen. Erst den berechtigten Beitrag bestimmen. Nur sein Serverpfad darf die nötigen Quellen im Mandanten lesen. Keine vom Browser gelieferte Instanz, Dokument-ID oder Rechteangabe als Beleg verwenden.
2. **Bestand laden.** Im bestehenden Service `packages/sva-mainserver/src/server/service-internals/service-app-configuration.ts` die [autorisierte Abfrage](../../../docs/reference/static-jsons-mainserver-app.md#bestand-für-seiten-und-navigation) nur beim Bedarf des Editors ausführen. Den Rohtext serverseitig halten. Keine Abfrage je Link, kein dauerhafter Index und kein zusätzlicher Abruf für andere Modulübersichten.
3. **Varianten bestimmen.** Nach Mandant und Dokumentname gruppieren. Wie in `app-version-ranges.ts` ohne Beachtung der Großschreibung suchen und den gespeicherten Namen unverändert behalten. Pro Name die für die Vorschau wirksame ID, Revision und Gültigkeit ermitteln. Höchste passende Version nach Mainserver-Regel, sonst unversioniert. Gleichwertige Gewinner wie `5.0` und `5.0.0`, ungültige Versionen oder Abweichungen zur Serverauswahl als ungeklärt behandeln. Keine Ersatzwahl nach ID. Die Sonderregel für `about` vor der Versionswahl anwenden.
4. **Struktur prüfen.** `server/app-configuration-json.ts` für Rohtext und Pfade nutzen. Syntaxfehler, doppelte Schlüssel und nicht verlustfreie Werte vor einer Konvertierung erkennen. Bekannte Quellformen einschließlich noch nicht erreichbarer Dokumente einmal untersuchen. Ohne bestätigten Verbraucher ist ein Array mit `routeName` nur ein Kandidat. Eine leere, explizit verlinkte Liste ist von einer fehlenden Liste zu unterscheiden.
5. **Verwendungen ableiten.** Pro Vorkommen Quelle mit Revision, Pfad einschließlich Index oder Originalschlüssel, Zielart, angeforderten Namen, wirksames Ziel oder Fehlergrund festhalten. App-Vorgaben erhalten den Verbraucher als Herkunft, keinen schreibbaren Pfad. Eingehende Verweise aus denselben Treffern gruppieren. Zwei Zeilen zum selben Ziel sind zwei Verwendungen. Ein über mehrere Pfade erreichbarer Quelleneintrag bleibt eine Verwendung.
6. **Anzeigen.** Nur erlaubte Felder, Pfade, Zähler und Hinweise ausgeben. Vom aktiven Einstieg aus aufklappen, je Pfad bei wiederholter Dokument-ID stoppen. Übrige erkannte Seiten einschließlich isolierter Zyklen separat auffindbar machen. Zwischen inaktiven, unerreichbaren und ungeklärten Verweisen unterscheiden. Bei fehlenden Rechten keine fremden Fundstellen oder Rückschlüsse über Summen liefern. Beim Wechsel von Mandant, Berechtigung oder Vorschau neu auflösen und verspätete Antworten des alten Kontexts verwerfen.

**Zuordnung und Rechte.** Feste Quellen über das bestehende Feldregister zuordnen. Bei frei benannten Dateien die belegte Verwendung, die passende Struktur und das Fehlen konkurrierender Modul- oder Schutzregeln gemeinsam prüfen. Dabei den bestätigten Bestand zugrunde legen. Neu eingegebene Links dürfen niemals die Freigabe des Ziels bewirken. Unklare oder isolierte Kandidaten bleiben für berechtigte Bestandsverwalter als Befund sichtbar. Erst eine bestätigte Zuordnung erlaubt den fachlichen Editor. Dafür die vorhandenen Zuständigkeiten präzisieren, keine zweite Liste aller Verknüpfungen pflegen.

### Welche Verweise die App auswertet

Der Verbraucher bestimmt den Pfad. Die Tabelle gilt für den geprüften Build `3bfea584`. Für frühere Builds nur die dort belegten Regeln anwenden.

| Einstieg oder Form | Was auszuwerten ist | Grenze |
| --- | --- | --- |
| `globalSettings.navigation` | `drawer` aktiviert `navigation` mit Start über `AppStack` und `Home`. Sonst `tabNavigation`. | Inaktive Konfigurationen separat erhalten und für andere Versionsbereiche prüfen. |
| `tabNavigation.tabConfigs[]` | Standardnamen exakt abgleichen. `Home` führt zur Startseite, `Service` zu `homeService`, `About` zu `about`. `Index` und `Events` sind Bildschirmziele. | Fehlendes Dokument nutzt die App-Vorgabe. Leere oder fehlerhafte Konfiguration gesondert prüfen. Unbekannte Standardnamen fallen weg. |
| Individueller Tab | `screen` und `params`, bei `Service` das Objekt `tilesScreenParams` mit `staticJsonName`. Nur ohne wirksames Objekt verwendet der Stack seine Service-Vorgabe. | `Screen` ist kein Alias. Eine eigene `stackConfig` verwendet den eigenen Stack. Ohne belegte Auswertung bleibt der Einstieg ungeklärt. |
| `navigation.<Schlüssel>` | `screen` und Parameter direkt am Eintrag, etwa `staticJsonName` oder `name`. `rootRouteName` stammt aus dem Schlüssel. | App-Vorgaben und angehängte Einstellungen separat anzeigen. Die Schlüsselreihenfolge ist relevant. |
| Startseite | [Abschnittstypen, Quellen und Sichtbarkeit](../add-app-home-configuration/design.md#abbildung-des-standardaufbaus) auswerten, einschließlich `publicJsonFile` und Drawer-Bedingung. | Ein ausgeblendeter Abschnitt bleibt konfiguriert. Seine Quelle ist kein Beleg für einen aktiven Einstieg. |
| `About` und Informationslisten | `about` als Array lesen. Nur wenn im Mandanten überhaupt kein `about` existiert, greift der Mainserver auf `homeAbout` zurück. | `homeAbout` als Startseitenquelle bleibt unabhängig. Der angehängte Eintrag „App-Einstellungen“ ist kein Datenbankeintrag. |
| Kachel, Listenzeile oder Button mit `routeName` | `TilesScreen` → `params.staticJsonName` → Array. `NestedInfo` → `params.name` → Objekt mit `children[]`. Bei beiden die Einträge in Quellreihenfolge weiterverfolgen. | `NestedInfo.content` referenziert HTML. Für `ServiceTiles` die optionale Quelle `<Name>Content` gesondert zuordnen. Beides sind keine Unterseiten. |
| Andere Ziele und verschachtelte Aktionen | `targetTabIndex` nur für Verbraucher mit Stackwechsel als Positionsverweis werten. `query`, `subQuery`, Filter, URLs, HTML- und Modulziele mit ihrem Quellpfad erhalten. | Nur bestätigte Pfade verfolgen. Keine Suche nach beliebigen gleichlautenden Strings. Unbekannte mögliche Abhängigkeiten gesondert ausweisen. |

### Prüfbestand für die Entwicklung

Synthetische Daten für einen Mandanten. Jede Zeile als eigene `staticContents`-Antwortzeile mit unterschiedlicher ID, Revision und `content` als JSON-Text bereitstellen. Alle Varianten außer `rathaus` sind unversioniert. Der Test zählt nur die expliziten `TilesScreen`- und `NestedInfo`-Verweise. Standardabschnitte und implizite Einstiege werden separat geprüft.

| Name | Inhalt |
| --- | --- |
| `globalSettings` | `{"navigation":"tab"}` |
| `tabNavigation` | `{"tabConfigs":["Home","Service","Events","About"]}` |
| `homeService` | `[{"title":"Rathaus","routeName":"NestedInfo","params":{"name":"rathaus"}}]` |
| `rathaus` ab 5.0.0 | `{"title":"Rathaus","children":[{"title":"Formulare","routeName":"TilesScreen","params":{"staticJsonName":"formulare"}}]}` |
| `about` | `[{"title":"Anträge","routeName":"TilesScreen","params":{"staticJsonName":"formulare"}}]` |
| `formulare` | `[{"title":"Zurück","routeName":"NestedInfo","params":{"name":"rathaus"}},{"title":"Archiv","routeName":"NestedInfo","params":{"name":"archiv"}}]` |

- **5.0.0.** Vier aufgelöste Verweise. `formulare` hat zwei Eingänge aus `rathaus.children[0]` und `about[0]`. Beide öffnen dieselbe ID. Der Rückverweis beendet nur den betroffenen Zweig. `formulare[1].params.name` meldet das fehlende Ziel.
- **4.5.0.** Ein aufgelöster Verweis von `about` nach `formulare`, zweimal keine passende Variante von `rathaus` und einmal kein `archiv`. Der Ausgang aus `rathaus` zählt nicht mit.
- **Abwandlungen.** `archiv` nur in einem zweiten Mandanten anlegen. Das Ergebnis im ersten bleibt gleich. Dann im ersten Mandanten `about` durch `homeAbout` ersetzen und den Rückfall nachweisen. Ein zusätzliches `about` erst ab 6.0.0 verhindert den Rückfall auch in 5.0.0. Den fehlerhaften Verweis im Editor korrigieren, speichern und die neu eingelesenen Verwendungen ab 1b prüfen.

## Belegter Bestand

Die folgenden Feldbelege stammen aus `smart-village-app-app` (`4adebd72`). Die Auswertung oben ergänzt sie um den Stand `3bfea584`. Die Mindestversionen stammen aus den App-Tags. Bestand laut Strukturkatalog vom 15.11.2026 (`docs/reports/2026-11-15-static-json-strukturkatalog.md` Z. 69–74; 45 Kommunen): `tabNavigation` bei 35 Kommunen, `about` bei 25, `homeAbout` bei 23.

Grundbefund: `globalSettings.navigation` entscheidet, welche Navigation die App baut (`src/index.js` Z. 66 → `Navigator.tsx` Z. 62). `"drawer"` → Seitenmenü aus der Datei `navigation`; jeder andere Wert oder fehlend (`'tab'`, `SettingsProvider.js` Z. 8) → Tableiste aus der Datei `tabNavigation`. Im Tab-Modus ist das Menü der Standard-Tab „Menü“ mit der Liste aus der Datei `about`. Vor App 4.1.0 sind die Tabs fest in der App, und der Tab „Menü“ liest die Datei `homeAbout` (Tag `v4.0.0`).

### Tableiste (Datei `tabNavigation`)

Geladen in `MainTabNavigator.tsx` Z. 30–34. Ein Eintrag in `tabConfigs` ist eine Zeichenkette (Standard-Tab, Z. 47–55) oder ein Objekt (eigener Tab, `tabConfig.tsx` Z. 164–229).

| Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| Datei fehlt | `MainTabNavigator.tsx` Z. 37 | fünf Standard-Tabs Start, Service, POI, Events, Menü | – | Hinweis mit Vorschau |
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

**Ergänzung für die Bearbeitung.** Bei `navigation` den Objektschlüssel als Ursprung verwenden und die vollständigen Einträge umordnen. Bei `about`, `homeAbout` und Kachel-Arrays ist der Ursprung die Zeile der geladenen Revision, bei `NestedInfo` die Zeile unter `children`. Titel, Grafik und Ziel am jeweiligen Eintrag abgleichen. Zusatzfelder und `<Name>Content` bleiben an ihrer Quelle. Bei unklarer Zuordnung oder zwischenzeitlicher Änderung der Liste neu laden. Den sichtbaren Aufbau vor und nach dem Speichern prüfen, etwa bei numerischen Objektschlüsseln, die JavaScript unabhängig von der Textreihenfolge sortiert.

Der Host ergänzt die bisherigen Einzelfelder um den Modus `globalSettings.navigation` und die bestätigten Bereiche für Drawer, Informationslisten, Kachel- und Listenseiten. Die Konfiguration der Bibliotheken verbleibt beim Designplugin. Der Host liefert die für den jeweiligen Build verfügbaren Symbole und ihre wirksame Reihenfolge. Er legt keine fremden Inhalte des Leitdokuments offen.

## Befunde

1. **Unbekannte Standard-Tabs verschwinden still.** Eine Zeichenkette, die keinem Standard-Tab entspricht (z. B. `"home"`), fällt in der App ohne Meldung weg (`MainTabNavigator.tsx` Z. 73).
2. **Nebenbefund App: totes Feld `Screen`.** Einige Kommunen schreiben `Screen` (großes S); die App liest nur `screen` (`tabConfig.tsx` Z. 196). (#2183: `$.tabConfigs[*].Screen [BESTAND]`). An das App-Team melden.
3. **Deep-Links sind an die erste Position gebunden.** Die App konfiguriert `Stack0` mit `Home` (`config.ts` Z. 21–39, `index = 0`). Der tatsächliche Kaltstart ohne Link ist gesondert nachzuweisen.
4. **Titel sind Schlüssel der Liste.** Die App nutzt den Titel im Menü als Schlüssel (`About.js` Z. 89); doppelte Titel können die Liste stören.

## Entscheidungen für die Umsetzung

Maßgeblich sind [die Szenarien](specs/app-navigation-configuration/spec.md) und die [Verwendungsprüfung im Fachkonzept](../../../docs/reference/app-seiten-und-navigation.md#63-verwendungen-vor-strukturänderungen-prüfen).

- **1a.** Für eine gemeinsame Vorschauversion jede Quelle unabhängig auflösen und einzeln speichern. Vor dem Speichern den Wirkungsbereich mit den für ihn geltenden Navigationsarten abgleichen. Auch eine im Vorschaukontext inaktive Tableiste kann für ältere Apps aktiv sein. Die Übernahme bestätigt dann ausdrücklich diese öffentliche Wirkung.
- **1b.** Den in Abschnitt 0 abgeleiteten Baum für die Bearbeitung verwenden. Gemeinsame Ziele anhand der Dokument-ID im Mandanten öffnen. Rückverweise nur im aktuellen Pfad abbrechen. Die Vorschau zeigt nachgewiesene Darstellungen und kennzeichnet Lücken. Die Prüfung am Gerät bleibt erforderlich.
- **1d.** Ein Auswahlfeld steuert Tableiste oder Seitenmenü. Die Zielkonfiguration muss vor dem Moduswechsel bestätigt sein. Anschließend je betroffenem Versionsbereich Einstiege, Indexziele und wirksame Tabs einschließlich Positionsansagen prüfen. Bei unklarer Wirkung bleibt die jeweilige Strukturänderung gesperrt. Erst nach Anzeige der Folgen und Bestätigung den Modus separat schreiben. Ein unbestätigter Ausgang erfordert erneutes Lesen.
- **Seiten in 1d.** Für neue JSON-Dokumente den exakten Namen über den geprüften Mainserver-Vertrag sichern und die Identität unabhängig zurücklesen. Eine gewählte Variante erst nach gesonderter Entfernung aller Verweise und Prüfung der Rückfälle löschen. Das bestehende Variantenrecht bleibt erforderlich.

Die vorhandene Listenprüfung auf ungültige oder doppelte Ursprünge und Revisionskonflikte bleibt bestehen. Für neue Einträge ist ein fehlender Ursprung nur bei erlaubter Neuanlage zulässig. Keine dauerhafte Identität aus der Listenposition ableiten. Vor der späteren Delegation stabile Identitäten und private Entwürfe nachweisen.

## Bearbeitungsgrenzen für bestehende Tabs und Menüs

- Standard-Tabs behalten den Namen und beziehen Text und Grafik aus der App. Eigene Tabs benötigen `label`. Ohne `accessibilityLabel` gilt die Beschriftung. Die tatsächliche Positionsansage einschließlich Standard-Tabs am Gerät prüfen.
- Der vorhandene `IconPicker` berücksichtigt die [wirksamen Bibliotheken und App-Symbole](../../../docs/reference/app-seiten-und-navigation.md#93-iconbibliotheken-und-bildkacheln). `activeIconName` lässt sich entfernen, wenn das reguläre Icon als Rückfall belegt ist. Vorhandene Bild-, SVG- und `iconSet`-Varianten nicht durch einen Formularstandard verdrängen.
- In `about` sind neue und geänderte Titel eindeutig. Vorhandene Duplikate sperren unabhängige Änderungen nicht. Der Menüeintrag behält beim Verschieben alle Parameter. Eine zwischenzeitliche Listenänderung hat Vorrang vor lokalen Validierungsfehlern.
- `DrawerNavigator.tsx` ergänzt bestehende Routen über `currentRoutes`. `DrawerNavigatorItems.js` liest die Schlüssel mit `Object.keys`. Deshalb Reihenfolge und Entfernen sowohl bei laufender App nach Abruf als auch nach Neustart prüfen. Eine erst nach Neustart sichtbare Änderung in der Oberfläche entsprechend ankündigen.

Für die Gestaltung gilt [das Fachkonzept mit den aktuellen Figma-Verweisen](../../../docs/reference/app-seiten-und-navigation.md#6-hauptnavigation). Die früheren Vorlagen zu gesperrtem Modus, festen Zielen und gemeinsamem Speichern sind abgelöst.

## Grenzen beim Schreiben

Für die betroffene Variante die zuletzt bestätigte Quelle mit dem neuen Stand und der gewünschten Änderung vergleichen. Ein anderer Gültigkeitsbereich, eine andere ID oder eine geänderte Liste erfordern eine neue Entscheidung. Bei Strukturänderungen die verwendeten Varianten und deren Verweise einbeziehen. Die Prüfung umfasst die Vereinigungsmenge aller Versionsgrenzen vor und nach der geplanten Änderung. Pro Teilbereich die jeweilige Untergrenze und den unversionierten Rückfall berücksichtigen. Ein potenziell betroffener unbekannter Verbraucher verhindert die Freigabe. Unabhängige Änderungen bleiben möglich.

Ein bedingtes Inhaltsupdate schützt eine Zeile. Die bestehende Studio-Sperre koordiniert nur beteiligte Studio-Aufrufe. `destroyRecord` im aktuellen Studio-Vertrag übergibt keine Revision. Weder ein letzter Lesezugriff noch die Prüfung nach der Löschung schließen einen fremden Zwischenzugriff aus.

Für die Löschung verknüpfbarer Seiten deshalb den kleinsten belastbaren Schutz am schreibenden System nachweisen. Bei mehreren Schreibern muss der Mainserver die geprüfte Variante und den geprüften Verweisbestand bis zur Löschung gegen Änderungen sichern oder bei einer Änderung abbrechen. Dazu einen konkurrierenden neuen Link und eine zwischenzeitliche Änderung der Zielvariante im Test einschieben. Solange das Zielsystem diese Fälle nicht verhindert, bleibt die Seitenlöschung gesperrt. Die Prüfung auch im allgemeinen Variantenweg anwenden. Keine zweite Sperrverwaltung in Studio aufbauen.

## Dezentrale Pflege

**Vorschlag für 2.1.** Vor der Implementierung die folgenden Regeln mit der Produktverantwortung bestätigen. Öffentliche Inhalte bleiben im Mainserver. Nur die für Delegation und private Bearbeitung erforderlichen Daten kommen in die bestehende Studio-Datenbank. Der aus den JSONs ermittelte Baum bleibt abgeleitet.

### Identität und Zugriff

- Die zentrale Redaktion ordnet einer Seite im Mandanten eine stabile interne ID und genau eine verantwortliche Organisation zu. Sie bestätigt die zugehörigen Mainserver-IDs der Varianten. Neue oder ersetzte Varianten bis zur Zuordnung zentral verwalten. Eine neue Seite oder Seitenkopie erhält eine eigene ID. Links ändern die Zuständigkeit nie.
- Jeder bearbeitete Eintrag erhält eine private ID. Zuordnung zu Variante, bestätigter Revision und Ursprung separat halten. Bei bestätigter Sortierung und Umbenennung die ID mitführen. Kopien erhalten eine neue ID. Eine Entsprechung in einer zweiten Variante muss ausdrücklich zugeordnet sein. Niemals aus Titel oder Position über Revisionen hinweg raten. Bei externer Abweichung die Bearbeitung bis zum erneuten Abgleich der Zuordnung anhalten.
- Aus der gespeicherten Zuordnung die Organisation für die [IAM-Prüfung](../../../docs/reference/iam-authorization-api-contract.md) bestimmen. Für jede Aktion das aktive Plugin, die Instanz, den aktuellen Organisationszugriff und die erforderliche Aktion prüfen. Nur die zentrale Rolle mit Zuweisungsrecht darf die Organisation ändern. Kein Recht aus einem übergeordneten Link ableiten.
- Für kommunale Neuanlage, Kopie und Löschung wird ein auf zugewiesene Seiten beschränktes Recht des Navigationsplugins vorgeschlagen. Das allgemeine Variantenrecht umfasst weitere Konfigurationen und wird dazu keiner Gemeinde pauschal erteilt. Bis zur bestätigten Erweiterung des Rechtevertrags führt die zentrale Stelle diese Aktionen nach 1d aus. Keine Kopie fremder privater Daten.
- Auch die zentrale JSON-Bearbeitung, Kopien und Löschungen im allgemeinen Editor müssen Zuordnung und offene Änderungen beachten. Eine Änderung, die Eintragsidentitäten umgehen würde, bleibt dort gesperrt. Private Daten in der Datenbank über die bestehende Mandantentrennung und Organisationsprüfung schützen. Fremde Entwürfe erscheinen weder in Antworten, Verwendungen, Vergleichen noch in Protokollen.

### Einzelnen Eintrag veröffentlichen

1. **Privat bearbeiten.** Änderungen je Eintrag und Variante mit eigener Entwurfsrevision, öffentlicher Ausgangsrevision und gewünschter Position speichern. Bei kollidierender Entwurfsrevision vergleichen. Ein privates Verschieben auf einen öffentlichen Nachbareintrag beziehen. Wenn der Bezug entfällt, die Position erneut wählen lassen. Verwerfen entfernt nur den Entwurf.
2. **Prüfen.** Unter der bestehenden Studio-Koordination die Berechtigung erneut prüfen, die Variante frisch lesen und Zuordnung, Ausgangsstand und öffentliche Zielverfügbarkeit abgleichen. Ausschließlich den gewählten Eintrag einfügen, ersetzen, verschieben oder bei Rücknahme entfernen. Andere Einträge behalten Inhalt und relative Reihenfolge. Neue Seiten zunächst privat zuordnen und erst mit bestätigter öffentlicher Variante verlinkbar machen.
3. **Schreiben und bestätigen.** Vor dem Mainserver-Aufruf den offenen Vorgang beim Entwurf mit Ausgangsrevision, Aktion und erwartetem Ergebnis festhalten. Nur einen offenen Schreibvorgang je Variante zulassen. Ein bedingtes Update senden. Nach eindeutigem Rücklesen die Zuordnung und den Entwurfsstatus gemeinsam in Studio aktualisieren. Bei Rücknahme die bisherige Fassung privat erhalten. Andere Entwürfe nur bei belegter Zuordnung weiterverwenden.
4. **Unterbrechung auflösen.** Nach Timeout oder Neustart zuerst den offenen Vorgang und die exakte ID lesen. Bei bestätigtem Sollstand nur den privaten Abschluss nachholen. Bei unverändertem Ausgangsstand und geklärtem Ende des ersten Versuchs erneute bewusste Freigabe erlauben. Bei abweichendem oder unklarem Stand Konflikt zeigen und den Entwurf behalten. Keine blinde Wiederholung.
5. **Zuständigkeit übergeben.** Offene Vorgänge zuerst klären, Entwürfe bewusst verwerfen oder veröffentlichen. Beim Wechsel die Zuordnung unter erneuter Rechte- und Revisionsprüfung ersetzen. Die alte Organisation verliert die Schreibrechte auch in offenen Sitzungen. Bei der neuen Organisation erscheinen ausschließlich die bestätigten öffentlichen Einträge.
