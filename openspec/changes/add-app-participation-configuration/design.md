# Technischer Entwurf: Beteiligungsprojekte (Übersicht und Kategorien)

Umfang: Reiter „Übersicht“ und „Kategorien“ der Datei `participationProjectHome` (Carsten, 14.12.2026). Jede Regel hat eine Quelle: App-Code, #2203/#2180, Vertrag oder eine Entscheidung von Carsten.

## Belegter Bestand

Quellenprüfung: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`). Zwischen `v5.0.0` und `4adebd72` ändern sich die Leser nicht; in `v4.3.0` gibt es `participationProjectHome` nicht (`CHANGELOG.md` Z. 32). Zeilen ohne Datei: `src/screens/ParticipationProject/ParticipationProjectHomeScreen.tsx`. Die App legt die Datei per `{ ...DEFAULT_HOME_CONFIG, ...homeConfigData }` über ihre Standards (Z. 89–112, 297); ein gesetzter Schlüssel ersetzt den Standard, auch mit `null`.

| Pfad | #2203 | Verbraucher | Wirkung | Ohne Angabe | bei `null` |
| --- | --- | --- | --- | --- | --- |
| `showIntro` | Z. 40 | Z. 304 | Einleitungstext anzeigen | an | aus |
| `showFeatured` | Z. 39 | Z. 392 | Bereich „Besonders interessant“ | an | aus |
| `featuredTitle` | Z. 29 | Z. 474; `SectionHeader.tsx` Z. 33 | Überschrift des Bereichs | „Besonders interessant“ (`texts.js` Z. 861) | keine Überschrift (auch bei `""`) |
| `featuredLimit` | Z. 27 | Z. 403, 471 | Anzahl Projekte im Bereich | 3 | keine Projekte, Bereich entfällt |
| `featuredOrder` | Z. 28 | Z. 401; `participationProjectSortHelper.ts` Z. 3–35 | Sortierung im Bereich: `publicationDate`, `createdAt`, `updatedAt` oder ein Payload-Feld, optional `_ASC`/`_DESC` | `itemIndex` aufsteigend | wie ohne Angabe (auch bei `""`) |
| `showAllButton` | Z. 36 | Z. 491 | Schaltfläche zu allen Projekten | an | aus |
| `allButtonTitle` | Z. 22 | Z. 492 | Beschriftung der Schaltfläche | „Alle Beteiligungen ansehen“ (`texts.js` Z. 875) | Schaltfläche ohne Titel |
| `categoryTitle` | Z. 25 | Z. 466; `SectionHeader.tsx` Z. 33 | Überschrift über den Kategorien | „Kategorien“ (`texts.js` Z. 852) | keine Überschrift (auch bei `""`) |
| `fallbackCategoryTitle` | Z. 26 | Z. 149–154, 245 | Name der Sammelkategorie für Projekte ohne Kategorie; zugleich ihre Kennung | „Beteiligungen“ (`texts.js` Z. 870) | Sammelkategorie ohne Titel; `sortByTitle` (Z. 134–135) kann abbrechen |
| `categoryOrder` | Z. 24 | Z. 47, 124–131, 259–277 | Reihenfolge; Eintrag als Kennung (Text oder Zahl) oder `{ id, title }`; nicht genannte folgen alphabetisch | alphabetisch | App bricht ab (Z. 259) |
| `hiddenCategoryIds` | Z. 30 | Z. 229, 238 | Kategorien ausblenden (Kennung) | keine | App bricht ab (Z. 229) |

Kennung einer Kategorie (Z. 235–236): Mainserver-Kategorie über ihre ID, sonst der Name aus dem Payload. Die App vergleicht als Text (Z. 125–130, 229).

Erhalten, nicht angezeigt: `categoryOrder` und `hiddenCategoryIds` (Carsten, 14.12.2026); ohne bestätigten Verbraucher (#2203 Z. 54: „PRÜFEN bleibt ohne bestätigten Verbraucher erhalten“): `title`, `homeLimit`, `statusPosition`, `showEmptyCategories`, `introHtmlName`, `indexLimit`, `indexOrder`, `titleNumberOfLines`, `subtitleNumberOfLines`, `showCarousel`, `carouselPublicJsonFile`, `isCarouselImageFullWidth`, unbekannte Schlüssel und die Datei `participationProjectHomeCarousel`.

App-Wirkung: Die App lädt die Datei bis Tagesende aus dem Cache; Herunterziehen der Startseite lädt sie neu (`refreshHome` Z. 415–422). Kategorien erscheinen nur mit mindestens einem aktiven Projekt (Z. 347).

## Feldregister Beteiligungsprojekte

Einträge nach `add-app-configuration-module-contract`, Entscheidung 1. Dokument `participationProjectHome`, Pfad = gleichnamiger Schlüssel der Wurzel, Plugin Beteiligungsprojekte. Mindest-App-Version per `git grep <schlüssel> <tag> -- src`, erster Tag mit Treffer: für alle Felder 5.0.0.

| Feld | Reiter | Feldart |
| --- | --- | --- |
| `showIntro`, `showFeatured`, `showAllButton` | Übersicht | Schalter |
| `featuredTitle`, `allButtonTitle` | Übersicht | Text |
| `featuredLimit` | Übersicht | Zahl |
| `featuredOrder` | Übersicht | Auswahl (Entscheidung 7) |
| `categoryTitle`, `fallbackCategoryTitle` | Kategorien | Text |

Keine Grenzen und keine Prüfregeln für Zahl und Texte (Carsten, 14.12.2026).

## Entscheidungen

1. **Eigenes Plugin** (#2203 Z. 11; Z. 56: „Plugin-eigene namespaced Actions“). Planungskennung `participation`; die technische ID ist offen (Offene Fragen). Rechte, Navigation und Zugriff je Dokument nach `add-app-configuration-module-contract`, Entscheidungen 2–4.
2. **Versionswähler** mit den Varianten von `participationProjectHome` (`add-app-version-selection`, Entscheidung 1). Varianten, die vor 5.0.0 enden, zeigen die Felder nach Vertrag Entscheidung 7 schreibgeschützt.
3. **Fehlende Datei** nach Vertrag Entscheidung 9; das Studio legt `participationProjectHome` nicht an (Carsten, 08.12.2026).
4. **Ohne Angabe** zeigt jedes Feld den App-Standard aus der Tabelle; der Hilfetext nennt ihn („Ohne Angabe gilt: …“). Fehlend und gesetzt unterscheidet nur die Programmierung (Carsten, 14.12.2026).
5. **`null`** (#2203 Z. 55: „Fehlend, null, false … unterscheiden“): Schalter zeigen `null` als aus; `featuredOrder: null` gilt wie fehlend; die übrigen Felder zeigen `null` mit der Wirkung aus der Tabelle. Die Seite schreibt nie `null` (Vertrag Entscheidung 6).
6. **Entfernen.** Ein geleertes Textfeld entfernt den Schlüssel; dann gilt der App-Standard (Carsten, 14.12.2026). Eine gesetzte Zahl `featuredLimit` entfernt der Button „Festlegung entfernen“ (`add-app-weather-configuration`, Entscheidung 14). Schalter haben kein Entfernen (Carsten, 08.12.2026).
7. **`featuredOrder`** ist eine Auswahl aus den Werten, die die App kennt (Carsten, 14.12.2026): `itemIndex`, `publicationDate`, `createdAt`, `updatedAt`, jeweils aufsteigend (ohne Zusatz) oder mit `_DESC` absteigend. Belege in `src/helpers/participationProjectSortHelper.ts`: Datumsfelder Z. 3, Standard `itemIndex` Z. 31–33, Richtung Z. 27, 34–35. Ein unbekannter Bestandswert bleibt erhalten, bis jemand einen Wert wählt.

## Gestaltungsvorlage

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Beteiligungsprojekte“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=554-5587 (Frames „Übersicht“ und „Kategorien“).

## Offene Fragen

1. **Daniel:** Technische ID des Plugins (Planungskennung `participation`).
