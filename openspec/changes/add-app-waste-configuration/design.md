# Technischer Entwurf: Abfall

Jede Regel hat eine Quelle: Ticket #2192 bzw. #2180 (Zeile), App-Code, Studio-Code, Vertrag oder eine Entscheidung von Carsten.

## Belegter Bestand

Quellenprüfung: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`). Mindest-App-Version per `git grep <schlüssel> <tag> -- src`, erster Tag, in dem die App den Pfad unter `settings.wasteAddresses` liest.

### `globalSettings.settings.wasteAddresses`

| Pfad | Ticket | Verbraucher (App) | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- | --- |
| `twoStep` | Z. 42 | `src/hooks/waste.tsx` Z. 142, 200; `WasteInputForm.tsx` Z. 36 | erst Ort, dann Straße | aus | editierbar |
| `isInputAutoFocus` | Z. 30 | `waste.tsx` Z. 166–183, 198–223; `WasteStreetInput.tsx` Z. 56, 64 | Eingabefeld sofort aktiv; die App zeigt dann alle passenden Vorschläge, `streetCount` und `cityCount` wirken nicht | aus | editierbar |
| `minSearchLength` | Z. 31 | `WasteStreetInput.tsx` Z. 37, 43; `waste.tsx` Z. 37 | Zeichen bis zur Straßensuche; `0` lädt alle Adressen schon beim Öffnen | 2 | editierbar |
| `minSearchLengthTwoStep` | Z. 32 | `WasteCityInput.tsx` Z. 43, 55–58 | Zeichen bis zur Ortssuche, nur bei `twoStep` | 2 | editierbar |
| `streetCount` | Z. 34 | `waste.tsx` Z. 199, 223 | Anzahl Straßenvorschläge | 5 | editierbar |
| `cityCount` | Z. 26 | `waste.tsx` Z. 166, 183 | Anzahl Ortsvorschläge, nur bei `twoStep` | 5 | editierbar |
| `hasCalendar` | Z. 27 | `WasteCollectionScreen.js` Z. 130, 353, 435 | Umschalter Liste / Kalender | an | editierbar |
| `hasExport` | Z. 28 | `WasteCollectionScreen.js` Z. 131, 380, 447; `WasteList.tsx` Z. 20 | Button „Kalender exportieren“ | an | editierbar |
| `texts.hintStreet` | Z. 36 | `WasteCollectionScreen.js` Z. 341 | Hinweis über der Eingabe, nur ohne `twoStep` | „Bitte geben Sie Ihre Straße an.“ (`src/config/texts.js` Z. 2285) | editierbar |
| `texts.street` | Z. 41 | `WasteStreetInput.tsx` Z. 61, 86 | Beschriftung und Platzhalter Straßenfeld | „Straße“ (`texts.js` Z. 2318) | editierbar |
| `texts.location` | Z. 37 | `WasteCityInput.tsx` Z. 75, 101 | Beschriftung und Platzhalter Ortsfeld, nur bei `twoStep` | „Ortschaft“ (`texts.js` Z. 2286) | editierbar |
| `texts.myLocation` | Z. 38 | `WasteHeader.tsx` Z. 60 | steht über der gewählten Adresse | „Meine Straße“ (`texts.js` Z. 2291) | editierbar |
| `hasHeaderSearchBarOption` | Z. 29 | `WasteCollectionScreen.js` Z. 132, 329 | blendet die Adresseingabe aus | aus | erhalten (Carsten, 14.12.2026) |
| `texts.notifications`, `texts.noLocationSelected`, `streetInputInfoText`, `minSearchStreetsLength` | Z. 33, 35, 39, 40 | kein Verbraucher in `src/` | – | – | erhalten (Z. 387) |
| `texts.hintCityAndStreet` und weitere `texts.*` | – | `WasteCollectionScreen.js` Z. 136, 341 | überschreiben App-Texte des Abfallkalenders | App-Texte | erhalten |

Die Standards greifen nur bei fehlendem Schlüssel, nicht bei `null` (Vorgabewerte beim Entpacken). `null` wirkt in der App so:

- Schalter: wie „aus“ (`WasteCollectionScreen.js` Z. 130–134; `waste.tsx` Z. 142, 166, 198–200).
- `streetCount`, `cityCount`: `slice(0, null)` liefert keine Vorschläge (`waste.tsx` Z. 183, 223), wie `0`.
- `minSearchLength`, `minSearchLengthTwoStep`: `search.length < null` ist nie wahr, die App lädt alle Adressen schon beim Öffnen (`WasteStreetInput.tsx` Z. 37, 43; `WasteCityInput.tsx` Z. 43, 55–58; `waste.tsx` Z. 37), wie `0`.
- Texte: `null` überschreibt den App-Text (`{ ...texts.wasteCalendar, ...wasteAddressesTexts }`, `WasteStreetInput.tsx` Z. 41; `WasteCityInput.tsx` Z. 47; `WasteHeader.tsx` Z. 36; `WasteCollectionScreen.js` Z. 136); die App zeigt keinen Text, bei `texts.myLocation` nur „:“ (`WasteHeader.tsx` Z. 60).

## Feldregister Abfall

Einträge nach `add-app-configuration-module-contract`, Entscheidung 1. Dokument `globalSettings`, Pfad unter `settings.wasteAddresses`. Alle Felder gehören dem Plugin `waste-management`.

| Feld | Pfad | Feldart | Mindest-App-Version |
| --- | --- | --- | --- |
| `wasteTwoStep` | `twoStep` | Schalter | 3.1.2 |
| `wasteInputAutoFocus` | `isInputAutoFocus` | Schalter | 3.2.3 |
| `wasteMinSearchLength` | `minSearchLength` | Zahl | 4.1.2 |
| `wasteMinSearchLengthTwoStep` | `minSearchLengthTwoStep` | Zahl | 4.1.2 |
| `wasteStreetCount` | `streetCount` | Zahl | 3.1.2 |
| `wasteCityCount` | `cityCount` | Zahl | 4.1.0 |
| `wasteHasCalendar` | `hasCalendar` | Schalter | 4.1.0 |
| `wasteHasExport` | `hasExport` | Schalter | 4.1.0 |
| `wasteTextHintStreet` | `texts.hintStreet` | Text | 4.1.0 |
| `wasteTextStreet` | `texts.street` | Text | 4.1.0 |
| `wasteTextLocation` | `texts.location` | Text | 4.1.0 |
| `wasteTextMyLocation` | `texts.myLocation` | Text | 4.1.0 |

Alle übrigen Schlüssel unter `settings.wasteAddresses` stehen nicht im Register und bleiben erhalten.

## Entscheidungen

1. **Rechte im vorhandenen Plugin `waste-management`** (#2192 Z. 13; #2180 Z. 131: „namespaced Actions … serverseitig prüfen“). Lesen mit `waste-management.appConfiguration.read`, Speichern zusätzlich mit `waste-management.appConfiguration.update` (Planungsnamen nach dem Muster von Wetter). Nur diese beiden Rechte gelten für die Seite; die vorhandenen Rechte des Abfallkalenders (z. B. `waste-management.settings.manage`) geben keinen Zugriff (Carsten, 14.12.2026). Rechte, Navigation und Feldzustände nach `add-app-configuration-module-contract`.
2. **Drei Reiter** „Adresssuche“, „Ansicht“, „Texte“ (Carsten, 14.12.2026).
3. **Ein Speichern für die ganze Seite** (Live-Studio Abfallkalender: ein Formular mit einem „Einstellungen speichern“, `packages/plugin-waste-management/src/waste-management.settings-form.tsx` Z. 62–100; Carsten, 14.12.2026).
4. **Ohne Angabe** zeigt jedes Feld den App-Standard aus der Tabelle, der Hilfetext nennt ihn („Ohne Angabe gilt: …“) (Carsten, 14.12.2026). Bei `null` zeigt das Feld das Verhalten der App (App-Code oben): Schalter „aus“, Zahlenfelder `0`, Textfelder leer. Ohne Änderung schreibt die Seite nichts. Zahlenfelder mit gesetztem Wert haben den Button „Festlegung entfernen“, der den Schlüssel löscht; dann gilt der App-Standard (`add-app-weather-configuration` Entscheidung 14). Ein geleertes Textfeld entfernt den Schlüssel; dann gilt der App-Standard (Carsten, 14.12.2026).
5. **Zahlen für die Adresssuche:** Mindestlängen erlauben ganze Zahlen ab 0. Bei geänderten Trefferzahlen ist mindestens 1 erforderlich. Die Validierung prüft nach dem Abgleich auch, ob ein Schalter eine durch `null` oder `0` blockierte Auswahl erst wirksam macht. Das gilt nur für Trefferzahlen, deren Mindest-App-Version von der gewählten Variante erreicht wird. Der Fehler nennt das betroffene Vorschlagsfeld. Unveränderte Bestandswerte bleiben bei anderen Änderungen erhalten.
6. **Abfallarten nur als Link.** Die Seite verlinkt den Abfallkalender, Reiter „Abfallarten“ (`packages/plugin-waste-management/src/search-params.ts` Z. 28). Den Link sieht nur, wer dort das Leserecht `waste-management.read` hat (nur nutzbare Aktionen; Carsten, 14.12.2026). Die Seite liest und schreibt `wasteTypes` nicht (Carsten, 14.12.2026; #2192 Z. 17: „Keine zweite Fraktionspflege“).
7. **Versionen.** Leitdokument `globalSettings` mit Versionswähler aus `add-app-version-selection`; Wirkung je App-Version nach Vertrag Entscheidung 7 mit den Mindest-Versionen aus dem Feldregister.

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Abfall“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=555-15406. Texte und Layout dort. Modul-Übersicht: Frame 00 der Seite „App · Wetter“ (Kachel „Abfall“).
