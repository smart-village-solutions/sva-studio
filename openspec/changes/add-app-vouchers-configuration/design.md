# Technischer Entwurf: Gutschein

## Belegter Bestand

Quellenprüfung vom 01.12.2026, nachgeprüft am 08.12.2026, ohne Laufzeitabnahme: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`), Mainserver `generic_item_search.rb`.

`voucherHome` ist eine Liste von Service-Kacheln für die Gutschein-Startseite (`VoucherHomeScreen.tsx` Z. 125 → `ServiceTiles staticJsonName="voucherHome"`). Jede Kachel öffnet `routeName` mit `params` (`ServiceTile.tsx` Z. 117).

| Pfad | Verbraucher | Wirkung | Standard ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| `[*].tile` | `ServiceTile.tsx` Z. 176, 226–229 | Bild der Kachel (große Bildkachel); nicht gezeigt, wenn `iconName`, `svg` oder `icon` gesetzt ist (Z. 204–229) | keine Bildkachel | editierbar |
| `[*].accessibilityLabel` | `ServiceTile.tsx` Z. 190–194; `hooks/personalizedTiles.ts` Z. 16–17 | Screenreader-Text; Kennung der Kachel für die Personalisierung, wenn kein `title` auf oberster Ebene steht | ohne Label | editierbar |
| `[*].routeName` | `ServiceTile.tsx` Z. 117 | Ziel-Bildschirm; Gutscheinliste = `VoucherIndex` | – | anzeigen, erhalten |
| `[*].params.query` | `VoucherIndexScreen.tsx` Z. 53 | Datenart; Gutscheine = `vouchers` | – | anzeigen, erhalten |
| `[*].params.title` | `navigation/screenOptions.tsx` Z. 123 | Titel in der Kopfzeile der Gutscheinliste | leerer Titel | editierbar |
| `[*].params.headerImage` | `VoucherIndexScreen.tsx` Z. 57, 176 → `VoucherLoginScreen.tsx` Z. 38, 73–76 → `VoucherHomeScreen.tsx` Z. 42, 105–106 | Bild oben auf der Gutschein-Startseite, nachdem sich jemand über „Anmelden“ in der Liste dieser Kachel angemeldet hat; in der Liste selbst nicht sichtbar | kein Bild | editierbar, optional |
| `[*].params.showFilter` | `VoucherIndexScreen.tsx` Z. 56, 81, 151 | Kategorie-Auswahl über der Liste; ausgeblendet, wenn `queryVariables.categoryId` gesetzt ist | an (`?? true`, auch bei `null`) | editierbar |
| `[*].params.queryVariables.limit` | `VoucherIndexScreen.tsx` Z. 51, 69–77 → `GET_VOUCHERS` | feste Höchstzahl angezeigter Gutscheine; eine Abfrage, kein Nachladen (Z. 141–207 ohne `fetchMoreData`) | Mainserver ohne Limit: alle | editierbar |
| `[*].params.queryVariables.order` | `GET_VOUCHERS` → `GenericItemOrder` (`generic_item_search.rb` Z. 12–25) | Sortierung | `createdAt_DESC` | editierbar |
| `[*].params.queryVariables.categoryId` | `queries/vouchers.ts` Z. 10, 19; `VoucherIndexScreen.tsx` Z. 151 | Liste zeigt nur diese Kategorie; Kategorie-Auswahl ausgeblendet | – | anzeigen, erhalten |
| `[*].params.queryVariables.categoryIds[*]` | `GET_VOUCHERS` kennt nur `categoryId` | vermutlich ohne Wirkung | – | anzeigen, erhalten |
| `[*].params.skipResourceFilters` | nur `Overviews.js`, nicht `VoucherIndexScreen` | ohne Wirkung auf Gutscheinlisten | – | erhalten |

Personalisierung: Ist `personalizedTiles` in `globalSettings.settings` aktiv, speichert die App Reihenfolge und Sichtbarkeit je Kachel unter der Kennung `title || accessibilityLabel` (`hooks/personalizedTiles.ts` Z. 16–17, `Service.tsx` Z. 64–75).

## Feldregister (Korrektur Review, Carsten, 08.12.2026)

Einträge im Register nach `add-app-configuration-module-contract`, Entscheidung 1. Plugin `vouchers`, `readAction` `vouchers.appConfiguration.read`, `updateAction` `vouchers.appConfiguration.update`.

| Feld im Vertrag | Dokument | Pfad | Feldart | Plugin | Mindest-App-Version |
| --- | --- | --- | --- | --- | --- |
| `voucherTiles` | `voucherHome` | `$` (Wurzel) | Liste | `vouchers` | 4.0.0 |
| `voucherTiles[].tile` | `voucherHome` | `[*].tile` | Bild-URL | `vouchers` | 4.0.0 |
| `voucherTiles[].accessibilityLabel` | `voucherHome` | `[*].accessibilityLabel` | Text | `vouchers` | 4.0.0 |
| `voucherTiles[].title` | `voucherHome` | `[*].params.title` | Text | `vouchers` | 4.0.0 |
| `voucherTiles[].headerImage` | `voucherHome` | `[*].params.headerImage` | Bild-URL | `vouchers` | 4.0.0 |
| `voucherTiles[].showFilter` | `voucherHome` | `[*].params.showFilter` | Schalter | `vouchers` | 4.0.0 |
| `voucherTiles[].limit` | `voucherHome` | `[*].params.queryVariables.limit` | Zahl | `vouchers` | 4.0.0 |
| `voucherTiles[].order` | `voucherHome` | `[*].params.queryVariables.order` | Auswahl | `vouchers` | 4.0.0 |

Beleg Mindest-App-Version: Die Gutschein-Bildschirme gibt es erst ab Tag `v4.0.0` (`git grep -l 'staticJsonName="voucherHome"' v4.0.0 -- src` trifft `VoucherHomeScreen.tsx`; in `v3.3.5` und allen älteren 3.x-Tags gibt es kein `src/screens/Voucher`). In `v4.0.0` werten `VoucherIndexScreen.tsx` Z. 50–56 bereits `showFilter`, `headerImage` und `queryVariables` aus, `ServiceTile.tsx` Z. 60–86 `tile` und `accessibilityLabel`. Das Ausblenden der Kategorie-Auswahl bei gesetztem `categoryId` gibt es erst ab `v4.3.0` (`!queryVariables.categoryId`; in `v4.0.0`–`v4.2.0` wird `queryVariables.category` geprüft).

## Gestaltungsvorlage (verbindlich)

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Gutschein“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=419-2

| Frame | Inhalt |
| --- | --- |
| 01 · Kacheln | Je Kachel ein Reiter („Alle Gutscheine“, „Gastronomie“, „Einzelhandel“); im gewählten Reiter alle Felder, „Weitere Angaben aus der Datei“ |
| 02 · Kachel mit anderem Ziel | Reiter einer Kachel, die nicht zur Gutscheinliste führt: Info-Hinweis, nur anzeigen |
| 03 · Keine Kacheln | Datei `voucherHome` fehlt: Hinweis nach dem Vertrag, keine Reiter |
| Smartphone | Auswahlfeld „Gutschein-Kacheln“ statt Reitern (wie im Live-Studio, z. B. Abfallkalender „Abfallmanagement-Bereiche“), darunter die Kachel „Alle Gutscheine“ |
| Ältere Version | „App 4.0.0 bis vor 5.0.0“ gewählt: gelber Hinweis mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Kasten, Felder schreibgeschützt, keine Aktionen und kein Speichern |

Hinweis zum Frame „Ältere Version“: Der Bereich 2.1.0 bis vor 3.0.0 liegt unter der Mindest-App-Version 4.0.0. Nach dem Vertrag zeigt die Seite dafür nur den Versionshinweis und „In dieser App-Version gibt es diese Einstellungen noch nicht.“ Der Frame braucht ein Beispiel ab 4.0.0 (siehe Risiken).

## Entscheidungen

1. **Ein Reiter je Kachel** (Entwurf Carsten, 01.12.2026; „Nur nutzbare Aktionen“: Philipp, Call 03.12.2026). Die Kacheln sind ein fester Satz, deshalb Reiter (Designsystem: Reiter für feste Bereiche einer Detailansicht), in der Reihenfolge der Datei. Reiterbeschriftung = Titel der Liste, sonst Screenreader-Text, sonst „Kachel {{n}}“. Reiter zeigen kein Icon; die Kachel „Gutschein“ der Modul-Übersicht hat das Icon `ticket` (Korrektur Review, Carsten, 08.12.2026). Im Reiter die einheitliche Feldzeile wie auf allen Modulseiten, ein Speichern für alle Reiter, Versionswähler. Ein Reiter mit Fehler wird beim Speichern und bei `invalid` markiert. **Nur nutzbare Aktionen:** Buttons erscheinen nur, wenn sie gerade nutzbar sind; Felder ohne Schreibrecht oder in gesperrter Version bleiben sichtbar und ausgegraut (wie `add-app-weather-configuration`, Entscheidung 15).
2. **Eigener Dokumenttyp `voucherHome`, neu.** Der Abgleich liest und schreibt die Datei `voucherHome` der gewählten Variante. Fehlende Datei: Hinweis nach dem Vertrag, das Studio legt sie nicht an (Entscheidung Carsten, 08.12.2026). Leere Liste `[]`: eigener Hinweis „Die Gutschein-Startseite zeigt keine Kacheln. Kacheln legt das SVS-Team im Mainserver an.“, keine Reiter, kein Write (Korrektur Review, Carsten, 08.12.2026).
3. **Kacheln einzeln abgleichen** (Korrektur Review, Carsten, 08.12.2026, nach der Ausnahme „Listen mit fester Struktur“ des Vertrags, Entscheidung 8). Struktur der Liste = Anzahl, Reihenfolge und je Index die Kennung der Kachel.
   **Kennung einer Kachel** (Korrektur Review, Carsten, 08.12.2026). Das Ziel allein reicht nicht: Alle Gutschein-Kacheln teilen `VoucherIndex` / `vouchers` (Frame 01: „Alle Gutscheine“, „Gastronomie“, „Einzelhandel“). Laut Tabelle „Belegter Bestand“ unterscheiden sich solche Kacheln nur über die Kategorie der Liste (`params.queryVariables.categoryId`, ggf. `categoryIds`). Titel, Screenreader-Text und Bild sind bearbeitbar und taugen nicht als Kennung. Kennung = `routeName`, `params.query`, `params.queryVariables.categoryId` und `params.queryVariables.categoryIds`, jeweils wertgleich, fehlend als eigener Wert. Alle vier sind im Studio nur lesend. Die Kennung MUST unter den Kacheln im geladenen Stand und im aktuellen Rohtext eindeutig sein (Vertrag Entscheidung 8). Ist sie es nicht, z. B. bei zwei Kacheln ohne Kategorie, gilt der Abgleich je Schlüssel nicht, sondern die normale Listenregel des Vertrags: Ist die Liste seit dem Laden im Mainserver unverändert, wird ohne Konflikt gespeichert. Nur wenn sie sich dort geändert hat, entsteht ein Konflikt für die ganze Liste mit nur „Stand im Mainserver übernehmen“, `studio` abgelehnt (Korrektur Review, Carsten, 08.12.2026).
   Bei gleicher Struktur prüft und schreibt der Abgleich nur die bearbeiteten Schlüssel je Index; fremde Änderungen an anderen Schlüsseln oder Kacheln bleiben erhalten, ein Konflikt entsteht nur für einen bearbeiteten Schlüssel, der sich auch im Mainserver geändert hat. Hat sich die Struktur geändert, gilt die Listenregel des Vertrags: Konflikt für die ganze Liste, nur „Stand im Mainserver übernehmen“.
4. **Kein Anlegen, Entfernen oder Umsortieren.** Reiter sind laut Designsystem feste Bereiche einer Detailansicht. Wer Kacheln anlegt, entfernt oder umsortiert, macht das außerhalb des Studios.
5. **Andere Ziele nur anzeigen.** Kacheln mit `routeName` ≠ `VoucherIndex` oder `params.query` ≠ `vouchers` sind schreibgeschützt; Änderungen daran lehnt der Server ab (`rejected`, Grund `tileNotEditable`).
6. **Bilder** über die Medienauswahl des Studios oder eine Adresse; gespeichert wird die öffentliche URL (wie bei Gutscheinbildern). Regeln für geänderte Bild-URLs in Client und Save-Schema: Schema `https`, keine Zugangsdaten in der URL, höchstens 2048 Zeichen (Korrektur Review, Carsten, 08.12.2026).
7. **Sortierung als Auswahl:** „Neueste zuerst“ (`createdAt_DESC`, Standard), „Älteste zuerst“ (`createdAt_ASC`), „Titel A–Z“ (`title_ASC`), „Titel Z–A“ (`title_DESC`), „Zuletzt geändert zuerst“ (`updatedAt_DESC`). Andere Werte aus `GenericItemOrder` erscheinen als „Eigene Sortierung“ und bleiben erhalten. Werte außerhalb von `GenericItemOrder` sind `unsupported` und bleiben erhalten (Korrektur Review, Carsten, 08.12.2026).
8. **Höchstzahl angezeigter Gutscheine** (Korrektur Review, Carsten, 08.12.2026): Beschriftung „Höchstzahl angezeigter Gutscheine“, Hilfetext „Die Liste zeigt höchstens so viele Gutscheine. Weitere erscheinen nicht.“ Ohne Angabe: „Die Liste zeigt alle Gutscheine.“ Ganze Zahl 1–50 nur bei Änderung; leer bzw. „Festlegung entfernen“ entfernt `limit`. Die Obergrenze 50 ist eine **Annahme**: Die App lädt alle Treffer in einer Abfrage ohne Nachladen; 50 begrenzt Ladezeit und Datenmenge. Klärung mit Daniel.
9. **Formular auf Weiß (Philipp, Call 03.12.2026).** Unter den Reitern liegt die graue Fläche (`TabPanel`), darin eine weiße Karte (`Card`) mit Titel, Beschreibung und allen Feldern, wie im Live-Studio beim Abfallkalender. Titel und Beschreibung stehen nur in der Karte, nicht zusätzlich auf der grauen Fläche.
10. **Kategorie-Auswahl und feste Kategorie** (Korrektur Review, Carsten, 08.12.2026). `categoryId` wird angezeigt („Feste Kategorie: {{id}}“) und erhalten. Ist es gesetzt, zeigt der Schalter „Kategorie-Auswahl anzeigen“ den Hinweis „Die Liste ist auf eine Kategorie festgelegt. Ab App 4.3.0 blendet die App die Auswahl dann aus.“
11. **Hinweise zu Wirkung in der App** (Korrektur Review, Carsten, 08.12.2026). Kachelbild: Hilfetext „Wird nur gezeigt, wenn die Kachel kein Symbol hat.“, und bei gesetztem `iconName`, `svg` oder `icon` der Hinweis „Diese Kachel zeigt ein Symbol, das Bild wird nicht genutzt.“ Screenreader-Text: immer der Hinweis „Ist in der App die persönliche Anordnung aktiv, setzt eine Änderung die Anordnung dieser Kachel zurück.“ (Carsten, #2580: `personalizedTiles` steht in `globalSettings`, Gutschein-Kacheln haben kein `title` auf oberster Ebene).

## Feldzustände je Kachelfeld (Korrektur Review, Carsten, 08.12.2026)

Zustände `missing` / `null` / `unsupported` / `value` und „Grenzen nur bei Änderung“ nach dem Vertrag (Entscheidung 6). Modulspezifisch:

| Feld | `null` | `unsupported` | Leeren / „Festlegung entfernen“ | Grenzen bei Änderung |
| --- | --- | --- | --- | --- |
| `tile` | wie `missing` (App prüft `!!item.tile`) | kein String | nicht möglich, wenn gesetzt (Pflicht); fehlt es, darf es gesetzt werden | Bild-URL-Regeln |
| `accessibilityLabel` | wie `missing` | kein String | nicht möglich | Pflicht, sobald ein Feld der Kachel geändert wird; 1–200 Zeichen |
| `title` | wie `missing` (`?? ''`) | kein String | Leeren entfernt den Schlüssel | 1–200 Zeichen (Carsten, #2580) |
| `headerImage` | wie `missing` (`!!imageUri`) | kein String | „Festlegung entfernen“ entfernt den Schlüssel | Bild-URL-Regeln |
| `showFilter` | wie `missing`: an (`?? true`) | kein Boolean | Schalter ohne Entfernen | – |
| `limit` | wie `missing`: alle | keine ganze Zahl (z. B. `"20"`) | Leeren entfernt den Schlüssel | 1–50 |
| `order` | Zustand `null` nach Vertrag (Entscheidung 6), nicht `unsupported`: Hinweis „In der Datei steht kein Wert (null).“, Wert bleibt erhalten, bis eine Sortierung gewählt oder die Festlegung entfernt wird; Wirkung in der App nicht belegt (Korrektur Review, Carsten, 08.12.2026) | kein Wert aus `GenericItemOrder` | „Festlegung entfernen“ entfernt den Schlüssel | Wert aus der Auswahl |

- Eine Kachel, die kein Objekt ist, deren `params` oder `params.queryVariables` kein Objekt ist oder die einen doppelten Schlüssel enthält, macht die betroffenen Felder `unsupported`; sie bleiben schreibgeschützt und unverändert.
- Fehlt `params.queryVariables`, legt das Speichern von `limit` oder `order` das Objekt an.
- Das Leseschema hat keine Obergrenze (z. B. `limit: 500` wird angezeigt und erhalten).

## Verträge und Abgleich

Allgemeine Regeln (Register, Rechte je Feld, `rejected`/`invalid`, Feldzustände, Mindest-App-Version, Listenfelder, fehlende Datei) nach `add-app-configuration-module-contract` und ADR-073. Modulspezifisch und neu:

- **Dokumenttyp `voucherHome`** in `packages/sva-mainserver`: Name `voucherHome`, ohne Unterscheidung von Groß- und Kleinschreibung wie im Mainserver (Umsetzungsentscheidung 2). Heute projiziert `service-app-configuration.ts` Z. 47 nur `/^globalsettings$/i`, und `app-configuration-reconciliation.ts` Z. 46 erwartet eine Objekt-Wurzel; beides wird um einen Pfad für `voucherHome` mit Liste als Wurzel ergänzt.
- **Eigene Schemas** aus dem Register: Lesen `voucherTiles` als Liste mit `{ origin, editable, target, tile, accessibilityLabel, title, headerImage, showFilter, limit, order, categoryId, categoryCount }`; `origin` ist der Index im geladenen Stand, `target`, `categoryId` und `categoryCount` nur lesend. Save und Konflikt enthalten nur geänderte Schlüssel je `origin`.
- **Abgleich für Listenwurzel:** Struktur vergleichen (Anzahl, Reihenfolge, Kennung je Index nach Entscheidung 3). Gleich und Kennungen eindeutig → nur geänderte Schlüssel an ihrem Index schreiben, Konflikt je Schlüssel. Ungleich oder Kennung nicht eindeutig → normale Listenregel: Konflikt nur, wenn sich die Liste seit dem Laden im Mainserver geändert hat, dann nur `mainserver` (Korrektur Review, Carsten, 08.12.2026). Unveränderte Kacheln und Schlüssel bleiben wertgleich, nicht byte-gleich (Vertrag Entscheidung 8; Korrektur Review, Carsten, 08.12.2026).
- **Wurzel** kein Array, `null` oder doppelter Schlüssel → nicht lesbare Datei nach dem Vertrag, kein Write.
- **Gründe für `rejected`:** alle Gründe des Vertrags (Entscheidung 5, darunter `invalidOrigin`); modulspezifisch `tileNotEditable`.
- **Rechte:** Felder von `voucherHome` sind nur mit Plugin `vouchers` aktiv und `vouchers.appConfiguration.read` (Lesen) bzw. zusätzlich `.update` erlaubt. Rechte von `application-workspace` oder anderen Modulen (z. B. `weather.appConfiguration.*`) geben `voucherHome` nicht frei; Gutschein-Rechte geben `globalSettings` nicht frei.
- **Plugin-Rechte:** `packages/plugin-vouchers/src/plugin.tsx` vergibt die Plugin-Rechte heute nur an `system_admin` (Z. 49). Die neuen Actions werden dort ergänzt, in der Rollenverwaltung angezeigt und standardmäßig nur `system_admin` zugeordnet.
- **Navigation:** `vouchers.appConfiguration.read` steht in `appModules.requiredAnyPermissions`.

## Oberfläche

Detailseite `/app-configuration/modules/vouchers`, Formular `-vouchers-form.tsx`, Texte unter `interfaces.appConfiguration.vouchers.*` in DE und EN. Der Versionswähler listet nur Varianten von `voucherHome`. Gibt es keine, zeigt er keine Auswahl, und die Seite zeigt den Hinweis zur fehlenden Datei.

## Risiken / Trade-offs

- Abgleich je Schlüssel bei gleicher Struktur nutzt die Ausnahme „Listen mit fester Struktur“ des Vertrags; Konfliktentscheidungen adressieren `voucherTiles[index].key`.
- Mindest-App-Version 4.0.0: Varianten für ältere Apps bleiben komplett schreibgeschützt. Der Figma-Frame „Ältere Version“ zeigt „App 4.0.0 bis vor 5.0.0“ (Figma angepasst am 08.12.2026, Aufgabe 0.4).
- Grenze 50 für `limit` ist eine Annahme; Bestandswerte darüber bleiben erhalten, lassen sich aber nur nach unten ändern.
- Ändern des Screenreader-Texts kann die persönliche Anordnung in der App zurücksetzen; das Studio weist darauf hin, kann es aber nicht verhindern.
- `accessibilityLabel` als Pflicht nur für geänderte Kacheln lässt Bestandskacheln ohne Label bestehen; Barrierefreiheit verbessert sich erst bei der nächsten Bearbeitung.

## Offene Fragen (Umsetzung startet mit den markierten Annahmen)

1. Wirken `categoryIds` in Gutscheinlisten? `GET_VOUCHERS` deklariert nur `categoryId`. **Annahme: nicht bearbeiten, nur „Kategorien: n hinterlegt“ anzeigen.** Klärung mit Daniel; ggf. Folgeänderung in der App.
2. Plugin: Entschieden (Daniel, Review #2418/#2423, 01.12.2026) – Seite unter App › Module, Rechte über das Plugin `vouchers`, Schreiben über den gemeinsamen Abgleich.
3. Standard für `limit`: Der Mainserver begrenzt ohne Angabe nicht. **Annahme: ohne Angabe heißt „alle“.**
4. Gehört `voucherHomeText` hierher? **Annahme: nein, App-Texte.**
5. Wer legt Kacheln an, entfernt oder sortiert sie, wenn das Studio es nicht kann? **Annahme: das SVS-Team direkt im Mainserver.**
6. ~~Trägt der Vertrag Konfliktentscheidungen je Listeneintrag und Schlüssel?~~ Geklärt: ja, Ausnahme „Listen mit fester Struktur“ in `add-app-configuration-module-contract`, Entscheidung 8 (Carsten, 08.12.2026).
7. Obergrenze 50 für `limit`: **Annahme** (Entscheidung 8). Klärung mit Daniel.
8. Soll `categoryId` bearbeitbar werden (feste Kategorie je Kachel)? **Annahme: nein, nur anzeigen und erhalten.**

## Umsetzungsentscheidungen

Festgehalten während der Umsetzung (Branch `feature/2191-app-vouchers-configuration`). „Technisch“ = Vorgabe der Umsetzung ohne fachliche Wirkung.

1. **Basis (15.12.2026, entschieden durch @dev11heidi):** Der Branch setzt auf `feature/2189-app-events-configuration` (PR #2559) auf. Dort liegen die gemeinsamen Seitenbausteine und das Entfernen der Plakette „Nicht festgelegt“ (#2554, Spec-PR #2553), auf denen diese Seite aufbaut. Wird #2559 zusammengeführt, wird der Branch auf das Ziel umgestellt.
2. **Groß- und Kleinschreibung des Dateinamens (15.12.2026, entschieden durch @dev11heidi, bestätigt durch Carsten in #2580):** Wie bei allen Modulseiten gilt Umsetzungsentscheidung 3 aus `add-app-configuration-module-contract`: Der Mainserver vergleicht Namen ohne Groß- und Kleinschreibung und schreibt sie klein, deshalb gilt `voucherhome` als dieselbe Datei wie `voucherHome`. Das Szenario „Name mit anderer Schreibweise“ ist entsprechend angepasst; eine Datei anderen Namens (z. B. `globalSettings`) bleibt `foreignDocument`.
3. **Feldart `serviceTiles` (15.12.2026, technisch):** Die Kacheln sind ein Feld `voucherTiles` (Wurzel `[]`). Die Kachel-Schlüssel stehen nicht als eigene Registereinträge, sondern als Schlüsseltabelle mit Pfad, Feldart, Save-Regel und `removable` in `app-configuration-service-tiles.ts`; alle wirken wie die Liste ab App 4.0.0. Unterschlüssel mit eigener Mindest-App-Version (Vertrag, Entscheidungen 1 und 7) bleiben offen, bis ein Modul sie braucht.
4. **Form von Änderung, Entscheidung und Fehler (15.12.2026, technisch):** Eine Änderung lautet `{ tiles: [{ origin, changes: { <schlüssel>: { set } | { remove: true } } }] }` mit nur geänderten Schlüsseln. Entscheidungen adressieren `voucherTiles[<origin>].<schlüssel>` oder die ganze Liste `voucherTiles` (Vertrag, Entscheidung 8). Feldfehler tragen `item: { origin, key }`, damit die Seite den Reiter der Kachel markiert und öffnet.
5. **Kennung und Strukturvergleich (15.12.2026, technisch):** Die Projektion jeder Kachel trägt ihre Kennung (`identity`, kanonisches JSON aus `routeName`, `params.query`, `categoryId` und `categoryIds`, fehlend als eigener Wert). Der Server vergleicht Anzahl, Reihenfolge und Kennung der geladenen Projektion mit dem aktuellen Rohtext; „Liste seit dem Laden geändert“ heißt: Die Projektionen sind nicht gleich.
6. **Pflicht-Screenreader-Text (15.12.2026, entschieden durch @dev11heidi):** Auf jeder geänderten Kachel muss nach dem Abgleich ein nicht leerer Screenreader-Text stehen (`missingRequired`). Die Länge 1–200 prüft der Server nur, wenn der Text selbst geändert wird; ein längerer Bestand sperrt andere Änderungen nicht (Vertrag: Grenzen nur bei Änderung). Ist der Screenreader-Text im Bestand nicht lesbar (`unsupported`), lässt sich die Kachel im Studio nicht ändern, bis das SVS-Team ihn im Mainserver korrigiert.
7. **Hinweis zur Personalisierung (15.12.2026; geändert am 16.12.2026, entschieden durch Carsten in #2580):** Der Hinweis steht immer am Screenreader-Text, als Bedingung formuliert: „Ist in der App die persönliche Anordnung aktiv, setzt eine Änderung die Anordnung dieser Kachel zurück.“ Die App liest `personalizedTiles` aus `globalSettings`, das Gutschein-Rechte nicht lesen; Gutschein-Kacheln haben kein `title` auf oberster Ebene. Entscheidung 11 und `spec.md` sind angeglichen.
8. **Medienauswahl (15.12.2026, entschieden durch @dev11heidi):** „Bild ändern“ öffnet die gemeinsame Medienauswahl des Studios (`ContentMediaPickerOverlay`, Texte aus dem Plugin `vouchers`) mit Bibliothek und „Medium per Link hinzufügen“. Hochladen ist aus, weil ein hochgeladenes Bild bis zu einem Inhaltsspeichern nur ein lokaler Entwurf ohne öffentliche Adresse ist. Die Bibliothek braucht die Medienrechte (`media.read`, `media.reference.manage`); der Link geht immer. Die Zeile zeigt den Dateinamen der Adresse wie Frame 01.
9. **Beschriftungen nach Figma (15.12.2026, entschieden durch @dev11heidi):** Das Figma-Kontingent reichte am 15.12.2026 nur für die Struktur der Frames, nicht für Bilder. Übernommen aus den lesbaren Texten: „Kategorie-Auswahl über der Liste zeigen“ (Frame 04, statt „Kategorie-Auswahl anzeigen“) und die Zeile „Weitere Angaben aus der Datei“ mit „Öffnet: Gutscheinliste · Kategorien: n hinterlegt. Diese Angaben bleiben beim Speichern erhalten und lassen sich hier nicht ändern.“; „Bild der Gutschein-Startseite (optional)“ nach dem Ebenennamen „… (optional)“. „Höchstzahl angezeigter Gutscheine“ und „Festlegung entfernen“ folgen der Spec bzw. allen Modulseiten, obwohl Ebenen „Gutscheine pro Ladevorgang“ und „Auf App-Standard zurücksetzen“ heißen (Ebenennamen, deren Text nicht lesbar war). Abgleich mit den Bildern der Frames: Entscheidung 19.
10. **Gruppe auf der Modul-Übersicht (15.12.2026; geändert am 16.12.2026, entschieden durch Carsten in #2580):** Die Kachel „Gutscheine“ steht unter „Alltag und Service“, nach ÖPNV und Mobilität und vor Wetter (Frame 00 der Modul-Übersicht).
11. **Sortierung ohne Angabe (15.12.2026, technisch):** Die Auswahl zeigt „Bitte wählen“ und den Hilfetext „Ohne Angabe gilt: Neueste zuerst.“; bei `null` den Hinweis aus der Tabelle „Feldzustände“. „Eigene Sortierung (<Wert>)“ erscheint nur für einen Bestandswert aus `GenericItemOrder` außerhalb der fünf Werte.
12. **Nicht lesbare Datei (15.12.2026, entschieden durch @dev11heidi):** Ist die Wurzel keine Liste, zeigt die Seite den Fehler „Die Datei „voucherHome“ enthält keine Liste von Kacheln und wird nicht unterstützt. Das SVS-Team prüft sie im Mainserver.“ statt des Hinweises zur fehlenden Datei (`unreadableKey` der Seitenhülle).
13. **Fremde Änderung an anderer Kachel (15.12.2026, technisch, bestätigt durch Carsten in #2580):** Wie auf allen Modulseiten verlangt eine neue Revision ohne Widerspruch „Abgleich bestätigen“ ohne Zeilen; danach wird gespeichert und der fremde Wert bleibt. Das Szenario „Fremde Änderung an anderer Kachel“ sagte „wird ohne Konflikt gespeichert“ und ist entsprechend präzisiert.
14. **Reihenfolge der Prüfungen (15.12.2026, technisch):** Felder eines anderen Dokumenttyps ergeben `foreignDocument`, bevor der Inhalt gelesen wird; so bleibt die Antwort gleich, ob die Datei lesbar ist oder nicht. Ob eine Kachel bearbeitbar ist, entscheidet der Stand im Mainserver, nicht die mitgeschickte Baseline (Review-Befund).
15. **Plugin-Version und Texte (15.12.2026, technisch):** `@sva/plugin-vouchers` 0.0.4 mit den Actions `vouchers.appConfiguration.read` und `.update` („Gutschein-Startseite ansehen“ / „bearbeiten“). Die Texte stehen in `plugin.translations.ts` neben den Medientexten, damit die Sprachdateien unter der Größenvorgabe bleiben.
16. **Allgemeines Formular der App-Konfiguration (15.12.2026, technisch, Review-Befund):** Mit `voucherHome` gibt es erstmals einen zweiten registrierten Dokumenttyp. Die Seite „App-Konfiguration“ zeigt ihr Formular nur für `globalSettings`; für `voucherHome` den bisherigen Hinweis, dass es kein Studio-Formular gibt.
17. **Höchstzahl mit Nachkommastellen (15.12.2026, technisch, Review-Befund):** Ein gespeichertes `limit`, das eine Zahl, aber keine ganze Zahl ist (z. B. `2.5`), gilt wie `"20"` als `unsupported` (Tabelle „Feldzustände“: „keine ganze Zahl“), bleibt schreibgeschützt und unverändert. Umgesetzt mit `integer` am Kachel-Schlüssel.
18. **Vergleich mit anderen Versionen bei gleicher Kennung (15.12.2026, technisch, Review-Befund):** „In N anderen Versionen abweichend“ vergleicht eine Kachel mit der Kachel derselben Kennung in den anderen Varianten, nur wenn die Kennung dort und hier eindeutig ist. Teilt sich eine Kachel die Kennung mit einer anderen (z. B. zwei Kacheln ohne Kategorie), zeigt sie keinen Vergleich, statt Werte einer fremden Kachel zu nennen.
19. **Abgleich mit den Frames 01–05 (15.12.2026, entschieden durch @dev11heidi, Figma vor Spec-Text):** Übernommen aus den Bildern der Frames: Seitenbeschreibung „Legt fest, welche Kacheln die Gutschein-Startseite der App zeigt und was sie öffnen.“; Kartenbeschreibung „Kachel n von m in der App. Öffnet eine Gutscheinliste.“ (anderes Ziel nur „Kachel n von m in der App.“); Kachelbild ohne Hilfetext (ersetzt den Hilfetext aus Entscheidung 11; der Hinweis zum Symbol bleibt), „Bild ändern“ bzw. „Bild auswählen“ und „Kein Bild ausgewählt“; Screenreader-Text „Beschreibt die Kachel für Menschen, die das Bild nicht sehen. Pflicht.“; Titel „Steht oben in der Liste, die die Kachel öffnet.“ ohne „Festlegung entfernen“ (Leeren entfernt den Schlüssel); Bild der Gutschein-Startseite ohne Hilfetext; Kategorie-Auswahl ohne Angabe nur „Ohne Angabe gilt: Auswahl wird gezeigt.“; Höchstzahl mit Einheit „Gutscheine“, ohne Platzhalter und ohne „Die Liste zeigt alle Gutscheine.“ (ersetzt den Text ohne Angabe aus Entscheidung 8); Sortierung immer mit dem Hinweis zum App-Standard (Wortlaut seit Entscheidung 21 „Ohne Angabe gilt: Neueste zuerst.“); anderes Ziel „Sie führt in der App zu „<Ziel>“. Solche Kacheln zeigt das Studio nur an. Beim Speichern bleiben sie unverändert.“ (`Map` heißt „Karte“, andere Ziele erscheinen wie gespeichert). Frame 03 zeigt eine gewählte Version, also die leere Liste: Karte „Kacheln auf der Gutschein-Startseite“ mit Beschreibung und Text, Speicherleiste „Alle Änderungen gespeichert …“; die fehlende Datei behält den Hinweis des Vertrags. Frame 05 entsprach bereits der Seite. Hinweise zu Symbol und Personalisierung bleiben als bedingte Hinweise (Spec), weil kein Frame eine solche Kachel zeigt.
20. **Zurückgesetzte Werte und doppelte Kennungen (16.12.2026, technisch, Review von #2580):** Ein Wert, der wieder genau dem geladenen entspricht (ein geleertes Feld gleicht einem gespeicherten `""`), verlässt den Entwurf: keine Änderung, keine Prüfung, kein ungespeicherter Stand. So sperren ein Bestand wie `limit: 500` oder ein längerer Screenreader-Text nach dem Zurücksetzen nichts, und ein Titel mit Leerzeichen am Ende wird nicht gekürzt gespeichert. Jede Kachel trägt in der Projektion einen Fingerabdruck ihres ganzen gespeicherten Inhalts, unbekannte Schlüssel eingeschlossen; damit gilt auch der Tausch zweier Kacheln gleicher Kennung, die sich nur in anderen Schlüsseln unterscheiden, als geänderte Liste. App-Standards („Ohne Angabe gilt: …“) erscheinen nur, wo die Kacheln voll wirken (Vertrag, Entscheidung 7). „Eigene Sortierung“ bleibt nach einer anderen Wahl auswählbar. Nach „Festlegung entfernen“ beim Bild der Gutschein-Startseite liegt der Fokus auf „Bild auswählen“. Ist der Screenreader-Text im Bestand nicht lesbar, nennt die Seite den Grund, statt den Text als Pflicht zu verlangen.
21. **Texte und Grenzen nach Carstens Durchsicht (16.12.2026, entschieden durch Carsten in #2580):** Sortierung ohne Angabe „Ohne Angabe gilt: Neueste zuerst.“ wie auf den anderen Seiten; Höchstzahl mit „Höchstens 50.“ im Hilfetext; Titel der Gutscheinliste 1–200 Zeichen wie der Screenreader-Text, mit „Höchstens 200 Zeichen.“ im Hilfetext. „In der Datei steht kein Wert (null).“ bleibt.
