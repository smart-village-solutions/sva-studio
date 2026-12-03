# Technischer Entwurf: Gutschein

## Belegter Bestand

Quellenprüfung vom 01.12.2026 ohne Laufzeitabnahme: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`), Mainserver `generic_item_search.rb`.

`voucherHome` ist eine Liste von Service-Kacheln für die Gutschein-Startseite (`VoucherHomeScreen.tsx` Z. 125 → `ServiceTiles staticJsonName="voucherHome"`). Jede Kachel öffnet `routeName` mit `params` (`ServiceTile.tsx` Z. 117).

| Pfad | Verbraucher | Wirkung | Standard | Einstufung |
| --- | --- | --- | --- | --- |
| `[*].tile` | `ServiceTile.tsx` Z. 176 | Bild der Kachel (große Bildkachel) | – | editierbar |
| `[*].accessibilityLabel` | `ServiceTile.tsx` Z. 190 | Screenreader-Text | – | editierbar, Pflicht |
| `[*].routeName` | `ServiceTile.tsx` Z. 117 | Ziel-Bildschirm; Gutscheinliste = `VoucherIndex` | – | anzeigen, erhalten |
| `[*].params.query` | `VoucherIndexScreen.tsx` Z. 53 | Datenart; Gutscheine = `vouchers` | – | anzeigen, erhalten |
| `[*].params.title` | Titel der geöffneten Liste | – | – | editierbar |
| `[*].params.headerImage` | `VoucherIndexScreen.tsx` Z. 57 | Bild oben in der Liste | – | editierbar, optional |
| `[*].params.showFilter` | `VoucherIndexScreen.tsx` Z. 56, 151 | Kategorie-Auswahl über der Liste | an | editierbar |
| `[*].params.queryVariables.limit` | `VoucherIndexScreen.tsx` Z. 51 → `GET_VOUCHERS` | Gutscheine pro Ladevorgang | Mainserver ohne Limit | editierbar |
| `[*].params.queryVariables.order` | `GET_VOUCHERS` → `GenericItemOrder` | Sortierung | `createdAt_DESC` | editierbar |
| `[*].params.queryVariables.categoryIds[*]` | `GET_VOUCHERS` kennt nur `categoryId` | vermutlich ohne Wirkung | – | anzeigen, erhalten |
| `[*].params.skipResourceFilters` | nur `Overviews.js`, nicht `VoucherIndexScreen` | ohne Wirkung auf Gutscheinlisten | – | erhalten |

## Gestaltungsvorlage (verbindlich)

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Gutschein“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=419-2

| Frame | Inhalt |
| --- | --- |
| 01 · Kacheln | Je Kachel ein Reiter („Alle Gutscheine“, „Gastronomie“, „Einzelhandel“); im gewählten Reiter alle Felder, „Weitere Angaben aus der Datei“ |
| 02 · Kachel mit anderem Ziel | Reiter einer Kachel, die nicht zur Gutscheinliste führt: Info-Hinweis, nur anzeigen |
| 03 · Keine Kacheln | Datei `voucherHome` fehlt: „Nicht festgelegt“ und Erklärung, keine Reiter |
| 05 · Smartphone | Auswahlfeld „Gutschein-Kacheln“ statt Reitern (wie im Live-Studio, z. B. Abfallkalender „Abfallmanagement-Bereiche“), darunter die Kachel „Alle Gutscheine“ |
| 05 · Ältere Version | „App 2.1.0 bis vor 3.0.0“ gewählt: gelber Hinweis mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Kasten, Felder schreibgeschützt, keine Aktionen und kein Speichern |

## Entscheidungen

1. **Ein Reiter je Kachel.** Die Kacheln sind ein fester Satz, deshalb Reiter (Designsystem: Reiter für feste Bereiche einer Detailansicht), in der Reihenfolge der Datei. Reiterbeschriftung = Titel der Liste. Im Reiter die einheitliche Feldzeile wie auf allen Modulseiten (Badge „Nicht festgelegt“; „Festlegung entfernen“ nur bei Auswahl und Zahl, nicht beim Schalter), ein Speichern für alle Reiter, Versionswähler. Ein Reiter mit Fehler wird beim Speichern markiert. **Nur nutzbare Aktionen** (Call 03.12.2026): Buttons erscheinen nur, wenn sie gerade nutzbar sind; Felder ohne Schreibrecht oder in gesperrter Version bleiben sichtbar und ausgegraut (wie `add-app-weather-configuration`, Entscheidung 15).
2. **Eigener Dokumenttyp `voucherHome`.** Der Abgleich liest und schreibt neben `globalSettings` die Datei `voucherHome` der gewählten App-Version. Fehlt sie, zeigt die Seite nur einen Hinweis; das Studio legt sie nicht an.
3. **Kacheln einzeln abgleichen.** Anzahl und Reihenfolge der Kacheln bleiben, wie sie in der Datei stehen. Der Abgleich schreibt je Kachel nur die bearbeitbaren Schlüssel an ihrem Index; `categoryIds`, `skipResourceFilters` und unbekannte Schlüssel bleiben unverändert. Hat sich Anzahl oder Reihenfolge seit dem Laden geändert (z. B. durch das SVS-Team), gilt das als Konflikt für die ganze Liste.
4. **Kein Anlegen, Entfernen oder Umsortieren.** Reiter sind laut Designsystem feste Bereiche einer Detailansicht. Wer Kacheln anlegt, entfernt oder umsortiert, macht das außerhalb des Studios.
5. **Andere Ziele nur anzeigen.** Kacheln mit `routeName` ≠ `VoucherIndex` oder `params.query` ≠ `vouchers` sind schreibgeschützt.
6. **Bilder** über die Medienauswahl des Studios oder eine https-Adresse; gespeichert wird die öffentliche URL (wie bei Gutscheinbildern).
7. **Sortierung als Auswahl:** „Neueste zuerst“ (`createdAt_DESC`, Standard), „Älteste zuerst“ (`createdAt_ASC`), „Titel A–Z“ (`title_ASC`), „Titel Z–A“ (`title_DESC`), „Zuletzt geändert zuerst“ (`updatedAt_DESC`). Andere gültige Werte erscheinen als „Eigene Sortierung“ und bleiben erhalten.
8. **Zahl 1–50** für Gutscheine pro Ladevorgang; leer entfernt `limit`.
9. **Formular auf Weiß (Call 03.12.2026).** Unter den Reitern liegt die graue Fläche (`TabPanel`), darin eine weiße Karte (`Card`) mit Titel, Beschreibung und allen Feldern, wie im Live-Studio beim Abfallkalender. Titel und Beschreibung stehen nur in der Karte, nicht zusätzlich auf der grauen Fläche.

## Verträge und Abgleich

- Neuer Dokumenttyp in `packages/sva-mainserver`: `appConfigurationDocumentSchema` um `voucherHome` erweitern; Lesen per Name und Version wie `globalSettings`.
- Feld `voucherTiles`: Liste mit `{ index, editable, tile, accessibilityLabel, title, headerImage, showFilter, limit, order, target, categoryCount }`; `target` und `categoryCount` nur lesend.
- Wurzel kein Array oder Eintrag kein Objekt → `unsupported`, kein Write.
- Konflikt für die ganze Liste.

## Oberfläche

Detailseite `/app-configuration/modules/vouchers`, Formular `-vouchers-form.tsx`, Texte unter `interfaces.appConfiguration.vouchers.*` in DE und EN.

## Offene Fragen (Umsetzung startet mit den markierten Annahmen)

1. Wirken `categoryIds` in Gutscheinlisten? `GET_VOUCHERS` deklariert nur `categoryId`. **Annahme: nicht bearbeiten, nur „Kategorien: n hinterlegt“ anzeigen.** Klärung mit Daniel; ggf. Folgeänderung in der App.
2. Plugin: Entschieden (Daniel, Review #2418/#2423) – Seite unter App › Module, Rechte über das Plugin `vouchers`, Schreiben über den gemeinsamen Abgleich.
3. Standard für `limit`: Der Mainserver begrenzt ohne Angabe nicht. **Annahme: „Nicht festgelegt“ heißt „alle auf einmal“.**
4. Gehört `voucherHomeText` hierher? **Annahme: nein, App-Texte.**
5. Wer legt Kacheln an, entfernt oder sortiert sie, wenn das Studio es nicht kann? **Annahme: das SVS-Team direkt im Mainserver.**
