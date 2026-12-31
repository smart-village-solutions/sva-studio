# Technischer Entwurf: Suchen & Filtern

Umfang laut Carsten (14.12.2026): eine Karte „Suche in der App“ in `globalSettings`. Jede Regel ist belegt im App-Code (`smart-village-app-app` `4adebd72`, Mindestversion per `git grep` über alle Tags) oder in Philipps Issues #2184 und #2180; sonst ist sie als Entscheidung von Carsten markiert.

## Felder

Die App liest die Suche nur aus `settings.search` (`SearchScreen.tsx` Z. 45–51). Alle Pfade stehen in #2184 Z. 52–61 mit [BESTAND].

| Feld | Pfad | Wirkung in der App | Ohne Angabe | Mindest-App-Version | Beleg |
| --- | --- | --- | --- | --- | --- |
| Suche anbieten | `settings.search` | Lupe im Kopf der Bildschirme; jeder wahre Wert (auch `{}`) ist „an“, jeder unwahre (`false`, `null`, fehlend) „aus“ | keine Suche | 4.1.2 | `SearchHeader.tsx` Z. 27–29 (`if (!search) return null`); `v4.1.1` ohne Treffer |
| Mindestlänge des Suchbegriffs | `settings.search.minSearchLength` | ab wie vielen Zeichen gesucht wird | 3 | 4.1.2 | `SearchScreen.tsx` Z. 47, 95; #2184 Z. 53 `integer` |
| Durchsuchte Inhalte | `settings.search.filter` | Inhaltsarten, die an die Mainserver-Suche gehen | ab 5.0.0: Nachrichten, Veranstaltungen, Orte, Touren, Weitere Inhalte; 4.1.2 bis 4.3.0: ohne Weitere Inhalte | 4.1.2; Wert `generic_item` ab 5.0.0 | `SearchScreen.tsx` Z. 48; `searchHelper.js` Z. 5–11; `v4.1.2` `SearchScreen.tsx` Z. 23 |
| Text im Suchfeld | `settings.search.texts.placeholder` | Platzhalter im Suchfeld | je App-Version verschieden | 4.1.2 | `SearchScreen.tsx` Z. 219; `texts.js` Z. 1506 (`v4.1.2` Z. 1048, `v5.0.0` Z. 1506) |
| Hinweis vor der Suche | `settings.search.texts.pleaseSearch` | Hinweis, solange zu wenig eingegeben ist | „Bitte geben Sie einen Suchbegriff ein.“ | 4.1.2 | `SearchScreen.tsx` Z. 242; `texts.js` Z. 1507 |
| Hinweis ohne Treffer | `settings.search.texts.noResults` | Meldung ohne Treffer | „Keine Ergebnisse gefunden.“ | 4.1.2 | `SearchScreen.tsx` Z. 237; `texts.js` Z. 1505 |
| Überschriften der Ergebnisse | `settings.search.texts.recordTypes` | Abschnittsüberschriften der Trefferliste | Veranstaltungen, Nachrichten, Orte, Touren; ab 5.0.0 auch Weitere Inhalte | 4.1.2; Schlüssel `genericItem` ab 5.0.0 | `SearchScreen.tsx` Z. 51, 115; `texts.js` Z. 1508–1514; `v5.0.0` `texts.js` Z. 1510 |

Nicht im Register und erhalten: `texts.abort`, `texts.recordsTypes`, `categories` sowie `search.*` an der Wurzel (kein Leser in `4adebd72`).

## Befunde

1. **Teilweise gesetzte Überschriften löschen die übrigen.** Die App mischt die Texte flach (`{ ...texts.search, ...settings.search.texts }`, `SearchScreen.tsx` Z. 51). Fehlt in `recordTypes` eine Art, zeigt die App den technischen Namen, z. B. `news_item` (Z. 115).
2. **Leere Auswahl durchsucht alles.** Eine leere `filter`-Liste ersetzt der Mainserver durch alle sechs Arten, auch `external_data`, das die App nicht darstellt (Mainserver `app/services/search_service.rb` Z. 12–15).

## Entscheidungen

1. **Eigenes Plugin**, Planungskennung `app-search-filters` (#2184 Z. 13; #2180 Z. 131 „namespaced Actions“). Lesen mit dem Leserecht des Plugins, Speichern zusätzlich mit dem Schreibrecht; Rechte je Feld nach dem Vertrag. Seite „Suchen & Filtern“ unter „Anwendungen → App“ (#2180 Z. 31). Rechte des Studio-Plugins `search` öffnen die Felder nicht (#2184 Z. 17).
2. **Versionswähler** aus `add-app-version-selection` für `globalSettings` (Philipp, Call 03.12.2026, `add-app-weather-configuration` Entscheidung 4).
3. **„Suche anbieten“** ist ein Objekt-Schalter nach Vertrag Entscheidung 12. Ausschalten schreibt `false`; die App wertet das als „aus“ (`SearchHeader.tsx` Z. 29). Einen eigenen Pfad für „aus“ gibt es nicht; `settings.searchDisabled` hat keinen Leser in der App.
4. **Ohne Angabe** zeigt jedes Feld, was die App dann macht; der Hilfetext nennt es („Ohne Angabe gilt: …“). Hilfetexte nennen nur Standards, die für die gewählte Variante stimmen; der Text im Suchfeld nennt keinen festen Standardtext (Carsten, 09.12.2026). Beim Laden schreibt das Studio nichts.
5. **Mindestlänge** als ganze Zahl (#2184 Z. 53).
6. **Durchsuchte Inhalte** als Mehrfachauswahl aus `news_item`, `event_record`, `point_of_interest`, `tour`, `generic_item` (`searchHelper.js` Z. 5–11):
   - Mindestens eine Auswahl (Befund 2; Carsten, 09.12.2026). Fehlt `filter`, startet die Auswahl mit den Standards der gewählten Variante. Beim nächsten Save nach einer Auswahländerung wird nur die dafür gültige Auswahl gespeichert. Eine Variante ausschließlich vor 5.0.0 ergänzt dabei kein `generic_item`.
   - Verglichen wird als Menge; reines Umsortieren ist keine Änderung (Carsten, 09.12.2026). Bestehende Einträge behalten ihre Reihenfolge (#2184 Z. 72).
   - Unbekannte Werte im Bestand (z. B. `external_data`) bleiben erhalten (#2184 Z. 72).
7. **Überschriften der Ergebnisse** werden immer zusammen geschrieben (Befund 1): Ändert sich eine, schreibt das Studio alle in der Variante bearbeitbaren Überschriften zusammen. Fehlende bearbeitbare Überschriften füllt es mit dem App-Standard. Andere Bestandswerte bleiben erhalten. Entfernen gibt es nur für `recordTypes` als Ganzes und nur, wenn alle enthaltenen Schlüssel in der gewählten Variante bearbeitbar sind. Bei unbekannten oder versionsbedingt schreibgeschützten Schlüsseln erklärt die Seite, warum das Zurücksetzen gesperrt ist. Der Server prüft das Objekt erneut und lehnt diesen Reset mit `invalid` ohne Write ab. Änderungen an bearbeitbaren Überschriften erhalten diese Nachbarn. In Varianten, die vor 5.0.0 enden, schreibt das Studio ein fehlendes `genericItem` nicht, auch keinen App-Standard (Carsten, 09.12.2026).
8. **Wirkung je App-Version** nach Vertrag Entscheidung 7 mit den Mindestversionen aus der Tabelle (#2180 Z. 135).
9. **Fehlende Datei** nach Vertrag Entscheidung 9: Das Studio legt `globalSettings` nicht an.

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Suchen & Filtern“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=524-1563

| Frame | Inhalt |
| --- | --- |
| 01 · Suche | Karte „Suche in der App“ mit allen Feldern ohne Angabe |
| 02 · Suche ausgeschaltet | nur der Schalter; Dialog „Suche ausschalten?“ |
| 03 · Ältere Version | Variante vor 5.0.0, „Weitere Inhalte“ schreibgeschützt |
| 04 · Smartphone | Felder untereinander |
| 05 · Feldfehler | Feldfehler bei der Mindestlänge |

Ohne Schreibrecht und Konflikt wie „App · Wetter“.
