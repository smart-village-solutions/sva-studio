# Technischer Entwurf: Startseite (Aufbau)

Der Einstieg ist „Seiten & Navigation → Startseite“. Für den visuellen Editor gelten [Abschnitt 8 und die Regeln für den JSON-Modus](../../../docs/reference/app-seiten-und-navigation.md). Das Feldregister unten dokumentiert die bisherigen Einzelfelder. Ergänzend gelten die bestätigten Teilbäume des gemeinsamen Hosts. Neue Einträge sind für unterstützte Abschnitte mit geprüfter Quelle zulässig.

## Belegter Bestand

Quellenprüfung: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`). Zeilenangaben ohne Datei beziehen sich auf `src/screens/HomeScreen.js`.

### Ohne und mit `homeScreenConfig`

- **Ohne `homeScreenConfig`** (fehlt, `null` oder leer: `homeScreenConfig?.length`, Z. 349) zeigt die App einen festen Standardaufbau (Z. 306–347): Laufschrift, Bilder-Karussell, Widgets, Hinweis, Nachrichten, Orte und Touren, Veranstaltungen, Service, Wichtig & Nützlich, Über die App. Service und Über die App erscheinen nur im Seitenmenü-Modus (Z. 96, 101). Nachrichten, Orte und Touren und Veranstaltungen blendet `sections.showNews` / `showPointsOfInterestAndTours` / `showEvents` aus (Z. 241–243, 319, 329, 340).
- **Mit `homeScreenConfig`** zeigt die App nur die aufgeführten Einträge in der Reihenfolge der Liste (Z. 349–424). `sections.show*` liest sie dann nicht. Sichtbarkeit kommt aus `homeScreenConfig[*].show` (`show !== false`, Z. 356, 379, 397, 414).
- `homeScreenConfig` liest die App ab `v4.3.0` (`git grep homeScreenConfig v4.2.0 -- src` ohne Treffer). Ältere Apps zeigen immer den Standardaufbau.

### Abbildung des Standardaufbaus

Die Reihenfolge und die Schlüssel folgen `HomeScreen.js` und `queries/types.ts` im App-Stand `3bfea584`. Die [Bestandserkennung in Abschnitt 0](../add-app-navigation-configuration/design.md#welche-verweise-die-app-auswertet) und die Vorschau verwenden dieselbe Zuordnung. Die Tabelle beschreibt die lokale Übernahme ab 4.3.0. Vor dem Schreiben für den betroffenen Build prüfen.

| Reihenfolge | Minimaler Eintrag in `homeScreenConfig` | Wirksame Quelle oder Standard |
| --- | --- | --- |
| 1. Laufschrift | `{"type":"liveTicker"}` | `homeLiveTicker` |
| 2. Karussell | `{"type":"carousel"}` | `homeCarousel` |
| 3. Widgets | `{"type":"widgets"}` | `globalSettings.widgets` und gemeinsame Darstellung, kein eigener Dateiverweis |
| 4. Störer | `{"type":"disturber"}` | `homeDisturber` |
| 5. Nachrichten | `{"query":"newsItems"}` | `sections.showNews`, Kategorien und permanente Ausschlüsse, 3 Treffer |
| 6. Orte und Touren | `{"query":"pointsOfInterestAndTours"}` | `sections.showPointsOfInterestAndTours`, 10 Treffer, zufällige Reihenfolge und Bildpflicht |
| 7. Veranstaltungen | `{"query":"eventRecords"}` | `sections.showEvents`, 3 Treffer nach Listendatum aufsteigend |
| 8. Service | `{"type":"homeService"}` | `homeService`, nur im Drawer |
| 9. Buttons | `{"type":"homeButtons"}` | `homeButtons` |
| 10. Über die App | `{"type":"about"}` | `homeAbout`, nur im Drawer |

- Bei statischen Dateiquellen gilt ein wirksames `publicJsonFile` am Eintrag vor dem Standardnamen. Beim Erstellen aus dem Standard keine impliziten Dateinamen oder Laufzeitwerte festschreiben. Ein belegter Standard ohne Inhalte darf leer bleiben. Einen fehlenden Inhalt nicht durch Neuanlage ersetzen.
- Nur die drei Listen mit `query` übernehmen den jeweiligen Standardschalter. Fehlt er, ist der Block aktiv. Bei `false` oder `null` wird `show: false` gesetzt. Drawer-Bedingungen bleiben App-Logik. Ein Wechsel zur Tableiste setzt dafür kein `show: false`.
- `type` hat Vorrang vor `query`. Neue Listen tragen nur `query`. Unbekannte oder widersprüchliche Einträge nicht automatisch umdeuten. Vorhandene wiederholte Widgets im JSON erhalten, im Formular keinen zweiten Bereich anlegen.
- `queryVariables.limit` begrenzt die Startseitenliste. `limitNews`, `limitPointsOfInterestAndTours` und `limitEvents` sind getrennte Werte. Für den weiterführenden Button baut `HomeScreen.js` eigene Parameter auf. Zum Beispiel verwendet die Veranstaltungsliste dort den separaten Ladeumfang und `order: "listDate_ASC"`. Die Kategorienansicht für Orte und Touren startet mit leeren `queryVariables`. Keine unveränderte Filterübernahme versprechen.

### Abschnitte (`globalSettings.homeScreenConfig`)

| Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| `homeScreenConfig[*]` | Z. 349–424 | Aufbau und Reihenfolge | Standardaufbau | Reihenfolge editierbar (#2187 Z. 508: „Keine … Reihenfolgen verlieren“) |
| `…type` / `…query` | Z. 76–112, 364–421 | Art des Abschnitts; unbekannte Werte und `type: "pointsOfInterestAndTours"` / `"events"` zeigen nichts (Z. 109–110, 419–420) | – | anzeigen, erhalten |
| `…show` | Z. 356, 379, 397, 414 | Abschnitt ein/aus | an; `null` = an | editierbar |
| `…queryVariables.limit` | Z. 373, 390, 409; `HomeSection.tsx` Z. 150 | Anzahl im Listenblock | Nachrichten 3, Orte und Touren 10, Veranstaltungen 3 (Z. 374, 391, 410) | editierbar |
| `…title` / `…buttonTitle` | Z. 384, 399, 403, 417 (`||`) | Überschrift und Button bei Orte und Touren und Veranstaltungen; bei Nachrichten ignoriert | `sections.*`, sonst App-Text | lokal setzen oder auf gemeinsamen Standard zurücksetzen |
| übrige `queryVariables`, `categoriesNews`, `publicJsonFile`, `skipLastDivider`, `limit*`, `headlineEvents`, `listType` | Z. 367–417 bzw. kein Verbraucher | – | – | erhalten |

### `globalSettings.sections`

| Pfad | Verbraucher | Wirkung | Ohne Angabe | Einstufung |
| --- | --- | --- | --- | --- |
| `sections.showNews`, `.showPointsOfInterestAndTours`, `.showEvents` | Z. 241–243, 161 | Listenblock ein/aus, nur ohne `homeScreenConfig` oder in Apps vor 4.3.0 | an; `null` = aus (Standardwert nur bei fehlendem Schlüssel) | editierbar |
| `sections.headlinePointsOfInterestAndTours`, `.buttonPointsOfInterestAndTours` | Z. 251–252, 384, 399 | Überschrift und Button Orte und Touren | „Orte und Touren“, „Alle Orte und Touren anzeigen“ (`texts.js` Z. 671, 665) | editierbar |
| `sections.headlineEvents`, `.buttonEvents` | Z. 253–254, 403, 417 | Überschrift und Button Veranstaltungen | „Termine“, „Alle Veranstaltungen anzeigen“ (`texts.js` Z. 670, 663) | editierbar |

`""` in `sections.headline*` / `button*` blendet Überschrift bzw. Button aus (`DataListSection.tsx` Z. 102, 184); im Eintrag von `homeScreenConfig` fällt `""` auf `sections.*` zurück (`||`).

## Feldregister Startseite

Einträge nach `add-app-configuration-module-contract`, Entscheidung 1; alle Felder gehören dem Startseiten-Plugin. Mindest-App-Version per `git grep <schlüssel> <tag> -- src`, erster Tag mit Treffer.

| Feld | Pfad | Feldart | Mindest-App-Version |
| --- | --- | --- | --- |
| `homeSections` | `homeScreenConfig` | Liste | 4.3.0 |
| `homeSections[].show` | `homeScreenConfig[].show` | Unterschlüssel (Schalter) | 4.3.0 |
| `homeSections[].limit` | `homeScreenConfig[].queryVariables.limit` | Unterschlüssel (Zahl) | 4.3.0 |
| `homeSections[].title` | `homeScreenConfig[].title` | Unterschlüssel (Text) | 4.3.0 |
| `homeSections[].buttonTitle` | `homeScreenConfig[].buttonTitle` | Unterschlüssel (Text) | 4.3.0 |
| `homeShowNews` | `sections.showNews` | Schalter | 1.0.11 |
| `homeShowPointsOfInterest` | `sections.showPointsOfInterestAndTours` | Schalter | 1.0.11 |
| `homeShowEvents` | `sections.showEvents` | Schalter | 1.0.11 |
| `homePoiHeadline` | `sections.headlinePointsOfInterestAndTours` | Text | 1.1.4 |
| `homePoiButton` | `sections.buttonPointsOfInterestAndTours` | Text | 1.2.0 |
| `homeEventsHeadline` | `sections.headlineEvents` | Text | 1.1.4 |
| `homeEventsButton` | `sections.buttonEvents` | Text | 1.2.0 |

Dokument ist jeweils `globalSettings`.

## Entscheidungen

1. **Eigenes Plugin**, Planungskennung `app-home` (#2187 Z. 13; #2180 Z. 131: „namespaced Actions“). Rechte, Navigation, Versionswähler, Feldzustände und Listenkonflikte nach `add-app-configuration-module-contract`.
2. **Standardaufbau.** Bei fehlender, leerer oder `null`-Liste ändern Schalter nur `sections.show*`. Texte ändern die gekennzeichneten Standardfelder. Reihenfolge und Anzahl bleiben hier vorgegeben. „Eigenen Aufbau erstellen“ übernimmt ab App 4.3.0 den Standard lokal. Die Übernahme erhält die Reihenfolge einschließlich nur im Drawer sichtbarer Abschnitte und die verwendeten Quellen. Ein ausgeschalteter Standardblock, auch bei `sections.show*: null`, benötigt im neuen Eintrag ausdrücklich `show: false`. Geerbte Texte bleiben geerbt. Erst nach Vergleich, Prüfung der wirksamen Variante und Bestätigung wird die nicht leere Liste in `globalSettings` geschrieben. Ein unklarer Abschnitt verhindert die Umstellung. Die Regel ersetzt das frühere Verbot, eine Liste anzulegen.
3. **Eigener Aufbau.** Reihenfolge, „Abschnitt anzeigen“ (`show`) und Anzahl (`queryVariables.limit`) je Eintrag sind editierbar. Erhalt je Eintrag über `origin` (Vertrag Entscheidung 8); übrige `queryVariables` und unbekannte Schlüssel bleiben. Neue Einträge (`origin: null`) nur nach Prüfung von Typ, Variante und Quelle übernehmen. `sections.show*` bleiben erhalten. Vor dem Entfernen des letzten Eintrags den Standardaufbau zeigen und die Rückkehr bestätigen lassen.
4. **Unbekannte Einträge** bleiben bei Änderungen an anderen Blöcken vollständig erhalten. Im Formular können sie als Ganzes verschoben werden. Für autorisierte Änderungen im JSON gelten die gemeinsamen Schutzregeln.
5. **Überschrift und Button.** Bei konfigurierten Veranstaltungsblöcken sowie Orten und Touren setzt die Bearbeitung am Abschnitt immer `title` oder `buttonTitle` im gewählten Eintrag, auch wenn der Wert bisher geerbt war. „Standardwert verwenden“ entfernt nur diesen Schlüssel. Die App verwendet dann `sections` oder den App-Text. `sections`-Texte nur bei ausdrücklicher Änderung des gemeinsamen Standards nach Anzeige der betroffenen Blöcke schreiben. Dies ersetzt die frühere Auswahl des Schreibpfads anhand des vorhandenen Schlüssels.
6. **Anzahl:** ganze Zahl größer 0 (`0` wirkt in der App wie ohne Angabe, `HomeSection.tsx` Z. 150). Ohne Angabe gilt: Nachrichten 3, Orte und Touren 10, Veranstaltungen 3.
7. **Wirkung je App-Version** nach Vertrag Entscheidung 7 mit den Mindest-Versionen aus dem Feldregister. In Varianten nur für Apps vor 4.3.0 (Bereich „bis vor 4.3.0“ oder früher) sind die Schalter `sections.show*` sowie Überschrift und Button-Text in `sections` editierbar, auch wenn `homeScreenConfig` existiert (die App liest es dort nicht). In gemischten Varianten nennt die Seite bei Eingriffen in `homeScreenConfig` die Wirkung ab 4.3.0. Für eine gewählte App vor 4.3.0 wird ausschließlich der Standardaufbau bearbeitet. Bei gemeinsamer Variante zeigt Studio die Wirkung geänderter Standardwerte auf neuere Apps.

## Frühere Gestaltungsvorlage zum Vergleich

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Startseite“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=525-1563. Die früheren Frames zum Reiter „Aufbau“ dokumentieren die Einzelfelder. Für den Einstieg und den Editor gilt das Fachkonzept.
