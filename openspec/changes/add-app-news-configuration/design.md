# Technischer Entwurf: Nachrichten

## Belegter Bestand

Quellenprüfung vom 01.12.2026 ohne Laufzeitabnahme: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`). Nachgeprüft im Review am 08.12.2026 (Zeilen unten auf `4adebd72`).

| Pfad | Verbraucher | Wirkung | Ohne Angabe (im App-Code) | Einstufung |
| --- | --- | --- | --- | --- |
| `settings.news.listDateFormat` | `HomeScreen.js` Z. 259, `Overviews.js` Z. 230 → `listItemParser.js` Z. 216 | Datum in Nachrichtenlisten (Startseite, Übersicht) | `DD.MM.YYYY` (`momentHelper.js` Z. 24) | editierbar |
| `settings.news.detailDateFormat` | `NewsItem.js` Z. 34, 93 | Datum in der geöffneten Nachricht | `DD.MM.YYYY` | editierbar |
| `sections.limitNews` | `HomeScreen.js` Z. 256 → `NEWS_ITEMS_INDEX` (Z. 133–157) → `Overviews.js` Z. 350 | Seitengröße der Übersicht, die von der Startseite aus geöffnet wird; weitere beim Scrollen. Andere Wege in die Übersicht nutzen ihn nicht. | 15 | editierbar |
| `sections.categoriesNews[*]` | `HomeScreen.js`, `BookmarkScreen.js`, `SearchScreen.tsx`, `DetailScreen.js`, `CrossData.tsx` Z. 161, `ListSettings.js` Z. 13–20 | je Bereich ein Startseitenblock, eine Übersicht, eine Merklisten-Gruppe | ein Bereich „Nachrichten“ / „Nachricht“ / Button „Alle Nachrichten anzeigen“ ohne Kategorie (`HomeScreen.js` Z. 244, `config/texts.js` Z. 664, 674–677) | editierbar (Liste) |
| `…categoryTitle` | `HomeScreen.js` Z. 171, `BookmarkScreen.js` Z. 84/123, `CrossData.tsx` Z. 161, `ListSettings.js` Z. 20 | Überschrift auf der Startseite, Titel der Übersicht, Abschnitt der Merkliste, Liste in den Listeneinstellungen | Startseite: Titel aus `getTitleForQuery` (`DataListSection.tsx` Z. 92); Listeneinstellungen: leerer Teil | editierbar |
| `…categoryTitleDetail` | `HomeScreen.js` Z. 172, `BookmarkScreen.js` Z. 80, `SearchScreen.tsx` Z. 155 (nur erster Bereich) | Titel der geöffneten Nachricht | Suche: „Nachricht“ (`texts.detailTitles.newsItem`) | editierbar |
| `…categoryButton` | `HomeScreen.js` Z. 169 → `DataListSection.tsx` Z. 184 | Button unter dem Bereich | kein Button | editierbar (optional) |
| `…categoryId` | `HomeScreen.js`, `DetailScreen.js` Z. 89, `CrossData.tsx` Z. 161 | Kategorie des Bereichs | alle Nachrichten | editierbar |
| `…indexCategoryIds[*]` | `HomeScreen.js` Z. 142 → GraphQL `$categoryIds: [ID]` (`queries/newsItems.js` Z. 15) | Übersicht zeigt diese Kategorien statt nur `categoryId`; Zahl und Text werden gleich verarbeitet | – | editierbar |
| `…parentCategoryId` | `BookmarkScreen.js` Z. 36 | Merklisten-Gruppierung (ab App 4.1.4, Beleg Tag `v4.1.4`) | – | erhalten |
| `…rootRouteName` | `HomeScreen.js` Z. 136, `DetailScreen.js` Z. 90 | aktiver Menüpunkt | – | erhalten (Navigation) |
| `sections.showNews` | `HomeScreen.js` Z. 241 | Nachrichten auf der Startseite | an | erhalten (Startseite) |
| `sections.headlineNews`, `sections.buttonNews` | kein Verbraucher gefunden | – | – | erhalten |

**Leere Liste `[]`** (Korrektur Review, Carsten, 08.12.2026): Die App behandelt `[]` nicht wie „kein Bereich“. `HomeScreen.js` Z. 165 springt bei leerer Liste auf einen `HomeSection` ohne Überschrift und ohne gültiges Ziel (Z. 205–218), `SearchScreen.tsx` Z. 155 wirft bei `[]` einen TypeError (`categoriesNews?.[0].categoryTitleDetail`), `ListSettings.js` Z. 20 zeigt einen leeren Titel. Das Studio schreibt deshalb nie `[]`.

Hinweis: `homeScreenConfig[*].categoriesNews` und `.limitNews` überschreiben die Werte je Startseitenblock (`HomeScreen.js` Z. 367–370). Sie gehören zur Startseite und werden hier nicht bearbeitet. Die Seite weist darauf hin, wenn ein Eintrag mit `query: "newsItems"` eigene `categoriesNews` oder `limitNews` hat (Projektionsfeld `newsHomeOverride`, Entscheidung 14).

Das Plugin `news` lädt Nachrichtenkategorien über `listNewsCategories` (`/api/v1/mainserver/categories?dataType=news_item`). Die Route verlangt dafür heute `categories.read`; eine Sonderregel gibt es nur für Jobs und Baustellen (`packages/sva-mainserver/src/server/categories-route.ts` Z. 220–248). Siehe Entscheidung 12.

## Feldregister

Nach `add-app-configuration-module-contract` (Entscheidung 1). Dokument `globalSettings`, Plugin `news`, Actions `news.appConfiguration.read` / `news.appConfiguration.update`. Mindest-App-Version = erster Tag, in dem die App den Pfad unter `src/` liest (`git -C svs-app grep <pfad> <tag>`; der doppelte Tag `v.3.2.6` ist derselbe Commit wie `v3.2.6`).

| Feld im Vertrag | Dokument | Pfad | Feldart | Plugin | Mindest-App-Version (Beleg) |
| --- | --- | --- | --- | --- | --- |
| `newsListDateFormat` | `globalSettings` | `settings.news.listDateFormat` | Auswahl (Text) | `news` | 5.0.0 (`v5.0.0`, nicht in `v4.3.0`) |
| `newsDetailDateFormat` | `globalSettings` | `settings.news.detailDateFormat` | Auswahl (Text) | `news` | 5.0.0 (`v5.0.0`, nicht in `v4.3.0`) |
| `newsLimit` | `globalSettings` | `sections.limitNews` | Zahl | `news` | 3.2.6 (`v3.2.6`, nicht in `v3.2.5`) |
| `newsSections` | `globalSettings` | `sections.categoriesNews` | Liste | `news` | 1.3.5 (`v1.3.5`, inkl. `categoryTitle`, `categoryTitleDetail`, `categoryButton`, `categoryId`) |
| `newsSections[].indexCategoryIds` | `globalSettings` | `sections.categoriesNews[].indexCategoryIds` | Unterschlüssel der Liste (IDs) | `news` | 3.0.0 (`v3.0.0`, nicht in `v2.6.1`) |

Abgeleitetes Lesefeld (Korrektur Review, Carsten, 08.12.2026): `newsHomeOverride` (Entscheidung 14) steht nicht im Register. Es folgt der Ausnahme „Abgeleitete Lesefelder“ in `add-app-configuration-module-contract` (Entscheidung 1): einfacher Wert (Ja/Nein) aus `homeScreenConfig`, nur mit `news.appConfiguration.read` in der Projektion, nie änderbar.

Unterschlüssel der Liste: `indexCategoryIds` hat einen eigenen Registereintrag für einen Unterschlüssel nach Vertrag Entscheidung 1 und 7 (Korrektur Review, Carsten, 08.12.2026). Er ist kein eigenes Feld in `changes`; Änderungen kommen über `newsSections`. In Varianten, deren Bereich vor 3.0.0 endet, ist „Weitere Kategorien für die Übersicht“ schreibgeschützt mit „Wirkt erst ab App 3.0.0.“; ändert `newsSections` dort diesen Unterschlüssel in einem Eintrag, lehnt der Server ab (`rejected`, Grund `belowMinAppVersion`) (Korrektur Review, Carsten, 08.12.2026).

## Gestaltungsvorlage (verbindlich)

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Nachrichten“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=400-361

| Frame | Inhalt |
| --- | --- |
| 01 · Anzeige | Tab „Anzeige“: zwei Datumsformate, Anzahl pro Ladevorgang |
| 02 · Nachrichtenbereiche | Tab „Nachrichtenbereiche“: Bereiche als zugeklappte Zeilen untereinander (`Disclosure`), der erste geöffnet mit allen Feldern und „Nach oben“ / „Nach unten“ / „Bereich entfernen“ |
| 03 · Eigenes Datumsformat | Bestandswert außerhalb der Auswahl: „Eigenes Format: …“, bleibt erhalten; zweites Format nicht festgelegt |
| 04 · Keine Bereiche festgelegt | `categoriesNews` fehlt: Erklärung, was die App ohne Angabe zeigt, „Ersten Bereich anlegen“ |
| Smartphone | Auswahlfeld „Nachrichtenbereiche“ statt Reitern (wie im Live-Studio, z. B. Abfallkalender „Abfallmanagement-Bereiche“), darunter der Bereich „Nachrichtenbereiche“ |
| Ältere Version | „App 2.1.0 bis vor 3.0.0“ gewählt: gelber Hinweis mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Kasten, Felder schreibgeschützt, Hilfetexte mit „Wirkt erst ab App 5.0.0.“ bzw. „Wirkt erst ab App 3.2.6.“, keine Aktionen und kein Speichern |

Ohne Schreibrecht und Konflikt folgen den Frames der Seiten „App · Orte“ (03) und „App · Wetter“ (04). Modul-Übersicht: Frame 00 der Seite „App · Wetter“ (Kachel „Nachrichten“, Icon `news`). Figma angepasst am 08.12.2026: Reiter-Icons `eye` / `category`, „Button-Text (optional)“ und Hinweise zur Mindest-App-Version im Frame „Ältere Version“. Einen eigenen Frame zum Konflikt der Liste gibt es nicht; er folgt Frame 04 der Seite „App · Wetter“ mit nur „Stand im Mainserver“. Maßgeblich ist bei Abweichung dieser Entwurf.

## Entscheidungen

1. **Gleiches Muster wie Wetter und Orte**: Feldregister, Rechte, Feldzustände, Listenregeln, Versionsgrenzen und fehlende Datei nach `add-app-configuration-module-contract` (ADR-073). Plugin `news` mit `news.appConfiguration.read` zum Lesen und zusätzlich `news.appConfiguration.update` zum Speichern (Review Daniel, #2418/#2423; Namen festgelegt, Korrektur Review, Carsten, 08.12.2026). Diese Actions öffnen nur die Felder aus dem Feldregister oben, keine anderen Felder von `globalSettings`; Inhaltsrechte des Plugins `news` (`news.read` usw.) genügen nicht. Detailseite hinter „App“ › „Module“, ein gemeinsames Speichern, Versionswähler im Seitenkopf mit Hinweis zur gewählten Version, kein Write ohne Änderung.
2. **Datumsformat als Auswahl.** moment-Formate sind für Redaktionen unverständlich. Angeboten werden:
   - „12.03.2026“ = `DD.MM.YYYY` (so zeigt die App das Datum ohne Angabe)
   - „12.03.2026, 14:30 Uhr“ = `DD.MM.YYYY, HH:mm [Uhr]`
   - „Do., 12. März 2026“ = `dd., D. MMMM YYYY`
   Ein anderer Bestandswert erscheint als „Eigenes Format: …“ mit Beispiel und bleibt unverändert, bis eine Option gewählt wird. Ohne Angabe zeigt das Feld die Standard-Option; erst eine Auswahl schreibt. Das Save-Schema erlaubt nur `{ set }` mit einem dieser drei Werte oder `{ remove: true }` (Schlüssel entfernen), nie `null`; der Server prüft das, nicht nur der Client (Korrektur Review, Carsten, 08.12.2026). Ein anderer Wert ergibt `invalid` mit Feldfehler (Vertrag Entscheidung 5; Korrektur Review, Carsten, 08.12.2026).
3. **Anzahl als Zahl 1–50.** Leer heißt ohne Angabe; die App lädt dann 15. Die Grenze gilt nur bei Änderung: Ein Bestandswert über 50 wird angezeigt und sperrt das Speichern anderer Felder nicht (Vertrag, Feldzustände).
4. **Nachrichtenbereiche als ein Listenfeld.** Der Abgleich behandelt `sections.categoriesNews` als ein Feld (Konflikt für die ganze Liste, nicht je Eintrag). Reihenfolge = Reihenfolge im Array.
5. **Unbekannte Schlüssel je Bereich bleiben erhalten.** Zuordnung über `origin` nach `add-app-configuration-module-contract` (Listenfelder): Jeder Eintrag trägt den Index im geladenen Stand (neu: `null`). Der Server übernimmt Form und nicht bearbeitete Schlüssel aus diesem Eintrag, solange die Liste seit dem Laden unverändert ist. So bleiben `rootRouteName`, `parentCategoryId` und alles Unbekannte stehen, auch beim Umsortieren. Hat sich die Liste geändert, gilt nur „Stand im Mainserver übernehmen“ (Korrektur Review, Carsten, 08.12.2026; ersetzt die frühere Zuordnung über `source`, die nach einem Konflikt falsche Einträge treffen konnte).
   *Antwort bei geänderter Kennung: Umsetzungsentscheidung 3 (Konflikt statt `rejected`).*
   **Kennung eines Bereichs** (Korrektur Review, Carsten, 08.12.2026). Die Kennung eines Bereichs ist das Paar aus `categoryId` und `categoryTitle` im geladenen Stand (`baseline`), jeweils wertgleich, fehlend zählt als eigener Wert. Beide sind die Schlüssel, über die die App einen Bereich anspricht (Tabelle oben: Kategorie, Überschrift in Merkliste und Listeneinstellungen). Hat der Eintrag am Index `origin` im aktuellen Rohtext eine andere Kennung, gilt die Liste als geändert: Konflikt der ganzen Liste (Umsetzungsentscheidung 3; bestätigt durch Carsten, 17.12.2026). Eindeutig muss die Kennung nicht sein, weil für News keine Ausnahme je Eintrag gilt; die Zuordnung leistet der eindeutige `origin`.
6. **Kategorie per Auswahl.** `categoryId` über `SearchableSelect` (leer = „Alle Nachrichten“), `indexCategoryIds` über `SearchableMultiSelect`, beide aus den Nachrichtenkategorien. Eine ID, die nicht zu den Nachrichtenkategorien gehört (gelöscht oder nur anderen Inhaltstypen zugeordnet), erscheint als „Kategorie mit ID … (keine Nachrichtenkategorie)“ und bleibt erhalten (Umsetzungsentscheidung 25).
7. **Typ der Kategorie-ID bleibt.** Steht `categoryId` oder eine ID in `indexCategoryIds` als String im Bestand, schreibt der Abgleich bei unveränderter Auswahl den String zurück (die App vergleicht mit `==` bzw. übergibt `[ID]`). String-IDs in `indexCategoryIds` sind gültig und sperren die Liste nicht (Korrektur Review, Carsten, 08.12.2026).
8. **Keine leere Liste** (Korrektur Review, Carsten, 08.12.2026; ersetzt „Leere Liste ist erlaubt“). `[]` ist im Lese- und im Save-Schema ungültig (`.min(1)`); `[]` im Bestand ist `unsupported`. Entfernen des letzten Bereichs fragt nach: „Ohne eigenen Bereich zeigt die App wieder ihren Standardbereich ‚Nachrichten‘ mit allen Nachrichten.“ Bestätigt der Redakteur, entfernt die Seite den Schlüssel `categoriesNews` (wie „Festlegung entfernen“), schreibt nie `[]`. Grund: siehe „Leere Liste `[]`“ oben.
9. **Einheitliche Feldzeile (gilt für alle Modulseiten).** Jede Einstellung besteht aus Beschriftung, Feld und Hilfetext. Fehlt der Wert in der Datei, verhält sich die App so, wie es in ihrem Code festgelegt ist (siehe Tabelle „Belegter Bestand“); das Studio kennt diese Werte aus der Spec, sie stehen in keiner Datei. Das Feld zeigt dann dieses Verhalten und der Hilfetext nennt es, z. B. „Ohne Angabe gilt: Status wird angezeigt.“ Ein Badge oder Hinweis „nicht festgelegt“ gibt es nicht; ob ein Wert fehlt, unterscheidet nur die Programmierung (Carsten, 14.12.2026). Schalter haben keinen Zurücksetzen-Button, man schaltet einfach um. Bei Auswahl-, Zahl- und Textfeldern mit gesetztem Wert steht darunter der tertiäre Button „Festlegung entfernen“; er entfernt den Schlüssel. Zahlenfelder sind einheitlich schmal (480 px inkl. Einheit). **Nur nutzbare Aktionen** (Call 03.12.2026): Buttons erscheinen nur, wenn sie gerade nutzbar sind; Felder ohne Schreibrecht oder in gesperrter Version bleiben sichtbar und ausgegraut (wie `add-app-weather-configuration`, Entscheidung 15).
   **Ausnahme: „Nach oben“ / „Nach unten“ am Rand** (Carsten, 08.12.2026). Im geöffneten Bereich bleiben beide Buttons immer sichtbar; beim ersten Bereich ist „Nach oben“, beim letzten „Nach unten“ ausgegraut (`disabled`). So springen die Buttons nicht und der Tastaturfokus bleibt an seiner Stelle. Die Ausnahme gilt nur für die Reihenfolge-Buttons einer bearbeitbaren Liste und ist Vorbild für Listen auf anderen Modulseiten. Ohne Schreibrecht oder in gesperrter Version gibt es auch diese Buttons nicht.
10. **Formular auf Weiß (Call 03.12.2026).** Unter den Reitern liegt die graue Fläche (`TabPanel`), darin eine weiße Karte (`Card`) mit Titel, Beschreibung und allen Feldern, wie im Live-Studio beim Abfallkalender. Titel und Beschreibung stehen nur in der Karte, nicht zusätzlich auf der grauen Fläche.
11. **Reiter mit Icon** (Korrektur Review, Carsten, 08.12.2026; wie `add-app-weather-configuration`, Entscheidung 13): `SVA Studio/Tab mit Icon (Vorschlag)`, Tabler-Icons `eye` für „Anzeige“ und `category` für „Nachrichtenbereiche“. Auf dem Smartphone ersetzt das Auswahlfeld „Nachrichtenbereiche“ die Reiter.
12. **Kategorien mit dem Recht des Moduls laden** (Korrektur Review, Carsten, 08.12.2026). Die Kategorien-Route bekommt eine Lookup-Sonderregel wie `jobLookup`: `GET /api/v1/mainserver/categories?dataType=news_item` ohne `view` ist mit `news.appConfiguration.read` erlaubt (Plugin `news` aktiv) und liefert dann nur `id` und `name` je Kategorie. Ohne dieses Recht und ohne `categories.read` bleibt die Antwort 403.
13. **Pflichttexte nur, wo die App keinen Ersatz hat** (Korrektur Review, Carsten, 08.12.2026; ersetzt „Überschrift, Titel und Button-Text sind Pflicht“). Beim Anlegen oder Ändern eines Bereichs sind „Überschrift“ (`categoryTitle`) und „Titel in der Nachricht“ (`categoryTitleDetail`) Pflicht, weil ohne sie die Merkliste und die Listeneinstellungen leere Titel zeigen. „Button-Text“ (`categoryButton`) ist optional: leer heißt „kein Button“ (`DataListSection.tsx` Z. 184), der Schlüssel wird dann entfernt. Fehlende Titel in unveränderten Bestandseinträgen werden toleriert.
14. **Hinweis auf Startseiten-Blöcke** (Korrektur Review, Carsten, 08.12.2026). Die Projektion enthält das nur lesende Feld `newsHomeOverride: boolean`: `true`, wenn `homeScreenConfig` ein Array ist und mindestens ein Eintrag mit `query: "newsItems"` einen Schlüssel `categoriesNews` oder `limitNews` hat. Es steht nicht in `changes` und `choices`; es ist ein abgeleitetes Lesefeld nach `add-app-configuration-module-contract` (Entscheidung 1) (Korrektur Review, Carsten, 08.12.2026). Bei `true` zeigt die Seite über den Reitern den Hinweis „Auf der Startseite der App gelten für einen Nachrichtenblock eigene Bereiche oder eine eigene Anzahl. Diese pflegen Sie auf der Seite „Startseite“.“

## Vertragsänderungen in `packages/sva-mainserver/src/app-configuration.ts`

Schemas entstehen aus dem Register nach `add-app-configuration-module-contract`. Das Leseschema prüft nur Typen, kein Trimmen und keine Grenzen; Grenzen prüft das Save-Schema nur für geänderte Werte (Korrektur Review, Carsten, 08.12.2026).

```ts
const categoryIdSchema = z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]);

// Lesen (Projektion): nur Typen, Pflichtangaben werden nicht erzwungen
const newsSectionReadSchema = z.object({
  title: z.string().optional(),
  titleDetail: z.string().optional(),
  button: z.string().optional(),
  categoryId: categoryIdSchema.optional(),
  indexCategoryIds: z.array(categoryIdSchema).optional(),
  origin: z.number().int().nonnegative(), // Index im geladenen Stand
}).strict();
const newsSectionsField = z.union([
  unavailableField,
  z.object({ state: z.literal('value'), value: z.array(newsSectionReadSchema).min(1) }).strict(),
]);

// Speichern: Grenzen nur für neue oder geänderte Einträge
const newsSectionSaveSchema = z.object({
  title: z.string().max(80).refine((v) => v.trim().length > 0),
  titleDetail: z.string().max(80).refine((v) => v.trim().length > 0),
  button: z.string().max(80).optional(), // leer oder fehlend = kein Button, Schlüssel entfernen
  categoryId: categoryIdSchema.optional(),
  indexCategoryIds: z.array(categoryIdSchema).optional(),
  origin: z.number().int().nonnegative().nullable(), // neu: null
}).strict();
const newsDateFormat = z.enum(['DD.MM.YYYY', 'DD.MM.YYYY, HH:mm [Uhr]', 'dd., D. MMMM YYYY']);

// Felder (Projektion):
newsListDateFormat: stringField,
newsDetailDateFormat: stringField,
newsLimit: numberField,
newsSections: newsSectionsField,
newsHomeOverride: z.boolean(), // abgeleitetes Lesefeld nach Vertrag Entscheidung 1, kein Registerfeld

// changes (Save): je Feld optional; Änderungsart { set } oder { remove: true }, nie null (Vertrag Entscheidung 6)
const setOrRemove = <T extends z.ZodTypeAny>(value: T) =>
  z.union([z.object({ set: value }).strict(), z.object({ remove: z.literal(true) }).strict()]);
newsListDateFormat: setOrRemove(newsDateFormat),
newsDetailDateFormat: setOrRemove(newsDateFormat),
newsLimit: setOrRemove(z.number().int().min(1).max(50)),
newsSections: setOrRemove(z.array(newsSectionSaveSchema).min(1).max(20)), // max(20) nur, wenn die Liste länger wird; remove = Schlüssel entfernen
```

Unveränderte Einträge (gleicher `origin`, wertgleich zum Bestand) prüft der Server nur auf Typ, nicht auf Pflichttexte und Längen. Die Obergrenze von 20 Bereichen steht im Save-Schema (`.max(20)`, Korrektur Review, Carsten, 08.12.2026). Sie gilt nur, wenn die Liste dadurch länger wird: Hat der Bestand schon mehr als 20 Einträge, prüft der Server statt `.max(20)`, dass die Liste nicht länger wird; so bleibt ein solcher Bestand bearbeitbar. Ein Verstoß ergibt `invalid` mit Feldfehler an `newsSections`.

## Abgleich in `app-configuration-reconciliation.ts`

- `paths`:
  - `newsListDateFormat: ['settings', 'news', 'listDateFormat']`
  - `newsDetailDateFormat: ['settings', 'news', 'detailDateFormat']`
  - `newsLimit: ['sections', 'limitNews']`
  - `newsSections: ['sections', 'categoriesNews']`
- Vergleich, Konflikt, `origin` und Erhalt unbekannter Schlüssel nach `add-app-configuration-module-contract` (Listenfelder). Der heutige Vergleich mit `!==` (Z. 71 geänderte Felder, Z. 82 Konflikt) und `===` (Z. 92 Schreiben überspringen), jeweils auf den Werten aus `valueOf` (Z. 60–61), reicht für die Liste nicht und wird durch den tiefen Vergleich des Vertrags ersetzt (Zeilen auf Commit `9bf9428bd`; Korrektur Review, Carsten, 08.12.2026). Ohne Unterschied wird nicht geschrieben. Unveränderte Bereiche bleiben wertgleich, nicht byte-gleich (Korrektur Review, Carsten, 08.12.2026).
- `newsSections` ist `unsupported`, wenn der vorhandene Wert nicht zum Leseschema passt: kein Array, `[]`, ein Eintrag ist kein Objekt, ein bearbeiteter Schlüssel hat den falschen Typ oder ein Eintrag enthält einen doppelten Schlüssel. Unbekannte Schlüssel, fehlende Titel, mehr als 20 Einträge oder zu lange Texte machen den Bestand nicht `unsupported`. Die Seite zeigt den Zustand an und sperrt die Bearbeitung der Liste; andere Felder bleiben speicherbar und die Liste unverändert.
- Schreiben der Liste: `modify` ersetzt das Array als Ganzes; jeder Eintrag entsteht aus dem Eintrag `origin` im aktuellen Rohtext plus den bearbeiteten Schlüsseln. Bestehende Schlüsselreihenfolge je Eintrag bleibt, neue Schlüssel kommen ans Ende. Ohne Kategorie wird `categoryId` entfernt, ohne Button-Text `categoryButton`, ohne weitere Kategorien `indexCategoryIds`.
- Modulspezifische Gründe für `rejected` gibt es nicht; es gelten die Gründe des Vertrags (`forbiddenField`, `foreignDocument`, `pluginInactive`, `belowMinAppVersion`, `listConflict`, `invalidOrigin`). Eindeutig sein muss nur ein `origin` ungleich `null`; mehrere neue Bereiche mit `origin: null` sind erlaubt (Vertrag Entscheidung 8) (Korrektur Review, Carsten, 08.12.2026).
- Fehlt `globalSettings` für die App, gilt der Vertrag (Fehlende Datei): nur Hinweis, keine Felder, kein Anlegen.

## Oberfläche

Detailseite `/app-configuration/modules/news`, Formular `apps/sva-studio-react/src/routes/app-configuration/-news-form.tsx`.

1. Breadcrumb „Anwendungen / App / Module“, Titel „Nachrichten“ (ohne Schreibrecht „Nachrichten ansehen“), Beschreibung, darunter Versionswähler „App-Version“ für die Datei `globalSettings` und Hinweis zur gewählten Version. Bei `newsHomeOverride` der Hinweis aus Entscheidung 14.
2. Tabs **Anzeige** und **Nachrichtenbereiche** mit Icon (Entscheidung 11) und `TabPanel` (Muster StudioDetailTabs). Die Speicherleiste gilt für beide Tabs; ungespeicherte Änderungen bleiben beim Tabwechsel erhalten.
3. Tab **Anzeige**: zwei `Select`, ein `NumberField` mit Einheit „Nachrichten“.
   Tab **Nachrichtenbereiche**: je Bereich eine `Disclosure`-Zeile untereinander mit „Position · Überschrift · Kategorie“. Es ist höchstens ein Bereich geöffnet. Geöffnet: drei `Field` („Button-Text (optional)“), `SearchableSelect` „Kategorie“, `SearchableMultiSelect` „Weitere Kategorien für die Übersicht (optional)“, darunter „Nach oben“ / „Nach unten“ (am Rand ausgegraut, ausdrückliche Ausnahme nach Entscheidung 9) und „Bereich entfernen“. Am Ende „Bereich hinzufügen“; der neue Bereich öffnet sich, der Fokus springt in sein erstes Feld. Ein Bereich mit Fehler öffnet sich beim Speichern und zeigt den Fehler. Kein Nebeneinander (Vorgabe Philipp: lieber untereinander).
4. Speicherleiste wie Wetter. Konflikt bei den Bereichen: nur „Stand im Mainserver übernehmen“ für die ganze Liste, mit Hinweis, dass die eigenen Änderungen an den Bereichen danach neu gemacht werden müssen.

Texte unter `interfaces.appConfiguration.news.*` in DE und EN.

## Risiken / Trade-offs

- Konflikt für die ganze Liste ist grob, und nach einem Konflikt muss der Redakteur seine Änderungen an den Bereichen neu machen. Gleichzeitiges Bearbeiten derselben Liste ist selten; feinere Konflikte bräuchten stabile IDs, die es im JSON nicht gibt.
- Bereiche in `homeScreenConfig` überschreiben die hier gepflegten. Der Hinweis auf der Seite verhindert Verwirrung, die Pflege gehört zur Startseite.
- Abgrenzung zur Startseite: #2188 sagt, Menü- und Startseitenverlinkungen bleiben bei Navigation bzw. Startseite. `categoriesNews` erzeugt aber auch die Nachrichtenblöcke der Startseite. Die Annahme aus offener Frage 4 bleibt, bis Philipp entscheidet (offene Frage 5).

## Offene Fragen (Umsetzung startet mit den markierten Annahmen)

1. Plugin: Entschieden (Daniel, Review #2418/#2423) – Seite unter App › Module, Rechte über das Plugin `news`, Schreiben über den gemeinsamen Abgleich. Action-Namen festgelegt (Korrektur Review, Carsten, 08.12.2026).
2. Gehört `showNews` zur Startseite? **Annahme: ja.**
3. Welche Datumsformate werden angeboten? **Annahme: die drei aus Entscheidung 2.**
4. Werden Nachrichtenbereiche hier gepflegt oder unter Navigation/Startseite? **Annahme: hier, weil sie die Struktur des Moduls sind.**
5. An Philipp (Korrektur Review, Carsten, 08.12.2026): Passt Annahme 4 zu #2188 („Menü-/Startseitenverlinkungen bleiben bei Navigation bzw. Startseite“), obwohl `categoriesNews` Startseitenblöcke erzeugt? **Annahme: ja, Pflege hier; die Startseite verweist nur darauf.**
6. Reiter-Icons `eye` und `category` (Entscheidung 11) von Philipp bestätigen lassen. In Figma übernommen am 08.12.2026. **Annahme: so.**
7. An Philipp und Daniel (Carsten im PR #2587, 17.12.2026): Soll die Anzahl bei `sections.showNews: false` ohne `homeScreenConfig` „Wirkt derzeit nicht“ zeigen, wie bei Events? Die Bereiche wirken dann weiter in Merkliste, Suche und Detailseite. **Annahme: kein Hinweis.**
8. An Philipp und Daniel (Carsten im PR #2587, 17.12.2026): `null` oder `[]` als ganze Liste stört die App (die Suche stürzt bei `[]` ab). Bleibt das „nicht unterstützt“ und das SVS-Team repariert es, oder dürfen Redakteure es mit „Festlegung entfernen“ zurücksetzen? **Annahme: nicht unterstützt.**

## Umsetzungsentscheidungen

Festgehalten während der Umsetzung (Branch `feature/2188-app-news-configuration`). „Technisch“ = Vorgabe der Umsetzung ohne fachliche Wirkung.

1. **Basis (16.12.2026, entschieden durch @dev11heidi):** Der Branch setzt auf `feature/2191-app-vouchers-configuration` (PR #2580) auf, weil dort das Listenfeld des Vertrags entstanden ist. Werden #2559 und #2580 zusammengeführt, wird der PR auf das Ziel umgestellt.
2. **`null` bei Datum und Anzahl (16.12.2026, entschieden durch @dev11heidi; Muster Events, von Carsten in #2559 bestätigt):** Die Spec nennt `null` nicht. Im App-Code greift der Standard nur bei fehlendem Wert: `momentFormat(…, null)` ergibt das ISO-Datum, `limitNews: null` ersetzt die 15 nicht. Die Seite zeigt „Leer in der Datei“, nennt die Wirkung und bietet „Festlegung entfernen“; geschrieben wird `null` nie. Ein leerer Text (`""`) als Datumsformat wirkt in der App gleich und erscheint ebenso.
3. **Geänderte Kennung ist ein Konflikt (16.12.2026, entschieden durch @dev11heidi):** Die Spec verlangte für eine fremd geänderte Überschrift oder Kategorie einmal `invalidOrigin` und einmal den Konflikt der ganzen Liste. Es gilt der Konflikt (Vertrag, Entscheidung 8), weil eine Ablehnung den Redakteur ohne Ausweg ließe. `invalidOrigin` bleibt für einen `origin` außerhalb der Liste oder einen doppelten. Spec angepasst.
4. **Hilfetext der Anzahl (16.12.2026, entschieden durch @dev11heidi; wie Events Entscheidung 46):** „… Gilt nur für die Liste, die über einen Bereich auf der Startseite geöffnet wird. Höchstens 50.“ Figma nennt die Einschränkung nicht.
5. **Ein gemeinsamer Listenabgleich (16.12.2026, technisch):** Jede Listen-Feldart liefert eine Strategie (`ListStrategy` in `server/app-configuration-lists.ts`: geändert?, Prüfung, Mindestversionen, Abgleich); `reconcileAppConfiguration` fragt sie neben den einfachen Feldern. So ergibt ein Request mit Liste und Feldern eine Antwort und einen Write. Gutscheine (`serviceTiles`) laufen jetzt über denselben Weg statt über einen eigenen Ausstieg; ihre Tests sind unverändert. Neue Feldart `newsSections`.
6. **Fingerabdruck je Bereich (16.12.2026, technisch, wie Gutschein Entscheidung 20):** Die Projektion trägt einen Hash des ganzen Eintrags. Auch eine fremde Änderung an `rootRouteName` oder einem unbekannten Schlüssel gilt so als geänderte Liste.
7. **Schreiben aus dem gespeicherten Text (16.12.2026, technisch, präzisiert „Abgleich“):** Ein Bereich entsteht aus seinem Text im Rohtext, geändert werden nur die bearbeiteten Schlüssel an ihrer Stelle. Unbekannte Werte bleiben dadurch Zeichen für Zeichen gleich; außerhalb der Liste bleibt jedes Byte.
8. **Längen nur für geänderte Texte (16.12.2026, technisch, wie Gutschein Entscheidung 6):** Überschrift und Titel in der Nachricht sind in jedem neuen oder geänderten Bereich Pflicht. 80 Zeichen prüft die Seite nur am geänderten Text; ein längerer Bestandstext sperrt andere Änderungen am selben Bereich nicht.
9. **Größe der Liste als Feldfehler (16.12.2026, technisch):** `[]` und mehr als 20 Bereiche passieren das Request-Schema und ergeben `invalid` an `newsSections`. Ein `.min(1)` im Request-Schema hätte den Aufruf ohne Feldfehler abgebrochen.
10. **`null` und doppelte Schlüssel in der Liste (16.12.2026, nach Spec „Inkompatibler Bestand“):** `categoriesNews: null`, `null` in einem bearbeiteten Schlüssel und ein doppelter Schlüssel an beliebiger Stelle eines Eintrags ergeben `unsupported`.
11. **Typ neu gewählter Kategorien (16.12.2026, technisch):** Neue IDs werden als Zahl geschrieben, dem häufigsten Typ im Bestand (#2188). Eine ID, die der Bereich schon hat, behält ihren Typ, auch nach Ab- und wieder Anwählen. Dieselbe Auswahl weiterer Kategorien in anderer Reihenfolge ist keine Änderung.
12. **Recht für die Kategorien (16.12.2026, technisch, zu Entscheidung 12):** `authorizeContentPrimitiveForUser`, das der Lookup für Jobs nutzt, kennt nur zweiteilige Actions und lehnt `news.appConfiguration.read` immer ab. `server/news-category-lookup.ts` prüft deshalb wie der Abgleich mit `evaluateTenantPluginAccess` und zusätzlich, ob das Plugin aktiv ist. Wer `categories.read` hat, erhält die bisherige Antwort; der Nachrichten-Editor ändert sich nicht.
13. **Zurückgesetzte Werte (16.12.2026, technisch, wie Events Entscheidung 40 und Gutschein Entscheidung 20):** Wer Text, Zahl, Auswahl, Kategorie oder Reihenfolge auf den geladenen Stand zurückbringt, hat keine Änderung. Wird ohne gespeicherten Wert die angezeigte Standard-Option wieder gewählt, bleibt der Schlüssel fehlend.
14. **Texte nach Figma (16.12.2026, entschieden durch @dev11heidi: Figma vor Spec-Wortlaut):** Übernommen aus den Frames 01–06: Beschreibung der Seite und der Karten, „Eigenes Format: TT.MM.JJ (z. B. 12.03.26)“ mit den Buchstaben der Sprache, „Dieses Format steht schon in der Datei. Es bleibt, bis Sie ein anderes auswählen.“, die Hilfetexte der Bereichsfelder, „3 Kategorien“ in der Zeile und der Text ohne Bereiche. Abweichend nach Carstens Antworten in #2559 und #2580: „Ohne Angabe gilt: …“ statt „Ohne Angabe: …“, dazu „Höchstens 80 Zeichen.“ bzw. „Höchstens 50.“. Den Standard nennt ein Datumsfeld nur ohne Wert (Frames 01 und 03). „Einstellungen speichern“ erscheint wie auf allen Modulseiten erst mit einer Änderung.
15. **Beispiel zum eigenen Format (16.12.2026, technisch):** Das Beispiel gilt immer für Donnerstag, 12.03.2026, 14:30 Uhr und folgt den moment-Kürzeln auf Deutsch, wie in der App. Kennt das Studio ein Kürzel nicht, steht nur „Eigenes Format: <Format>“.
16. **Neue gemeinsame Bausteine (16.12.2026, technisch):** `StudioDisclosure` und die Reiter-Icons `eye` und `category` in `@sva/studio-ui-react`; `ChoiceRow` (`-module-choice-row.tsx`), auch für die Sortierung der Gutscheine; Text- und Zahlenentwürfe in `-module-draft.ts`, auch für Events. Die Texte zu `listConflict` und `invalidOrigin` sprechen jetzt von „Liste“ statt „Kacheln“.
17. **Fokus und Ansage (16.12.2026, technisch, WCAG 2.4.3 und 4.1.3):** Nach dem Verschieben bleibt der Fokus im Bereich; ist der benutzte Button am Rand ausgegraut, geht er auf den anderen. Die neue Position wird angesagt. Nach dem Entfernen geht der Fokus auf den nächsten Bereich, nach dem letzten auf „Ersten Bereich anlegen“. Nach dem Speichern bleibt der Bereich an seiner Stelle offen. Hat der Stand im Mainserver die eigenen Bereiche ersetzt, schließt er sich (Entscheidung 20). Ein geschlossener Bereich mit Fehler trägt das Badge „Fehler“.
18. **Kategorien nicht ladbar (16.12.2026, technisch):** Die Seite meldet den Fehler mit „Erneut laden“, zeigt „Kategorie mit ID …“ und sperrt nur die Kategorie-Auswahl; Texte und Reihenfolge bleiben bearbeitbar, IDs unverändert.
19. **Kachel und Plugin (16.12.2026, technisch):** „Nachrichten“ steht als erste Kachel unter „Inhalte“ (Reihenfolge der Icons in `add-app-weather-configuration`, Entscheidung 3). `plugin-news` 0.0.2 mit den Rechten „Nachrichten-Einstellungen der App ansehen“ / „bearbeiten“; standardmäßig erhält sie nur `system_admin`.
20. **Befunde aus dem Code-Review (16.12.2026, technisch):** (a) Nach „Stand im Mainserver übernehmen“ ist kein Bereich offen, weil an der Stelle ein anderer stehen kann. (b) Unterscheiden sich Bereiche in Konflikt oder Versionsvergleich nicht in der Überschrift, steht dort „(gleiche Überschriften, andere Angaben)“. (c) Solange die Kategorien laden, sagt es die Seite; nach „Erneut laden“ liegt der Fokus auf dieser Zeile, die danach „Die Kategorien sind geladen.“ meldet. (d) Im eigenen Datumsformat werden nur Tages- und Jahreskürzel übersetzt, kein fester Text und kein `Do`.
21. **Browserprüfung lokal (16.12.2026):** Geprüft gegen einen lokalen Mainserver-Ersatz: Frames 01–06, Speichern mit Readback, Tastatur und Fokus, Konflikte, gefälschte Requests (`studio`, `[]`, 51, freies Format, abgeleitetes Feld, weitere Kategorien vor App 3.0.0), ältere Version, `null`, `[]` und 80 im Bestand, nicht ladbare Kategorien, fehlende und nicht lesbare Datei, 390 px, Englisch, nur Leserecht, nur Inhaltsrechte, Plugin inaktiv. Alle Hilfsänderungen sind zurückgenommen.
22. **Abstände nach Figma, gemessen (16.12.2026, technisch, Prüfauftrag @dev11heidi):** Die Frames von Nachrichten, Events und Gutschein setzen 8 px zwischen Beschriftung, Feld und Hilfetext; die gemeinsame Feldzeile hatte 4 px. `ValueRow`, `ChoiceRow` und die eigenen Feldzeilen von Events folgen jetzt Figma, das gilt für alle Modulseiten. `StudioDisclosure` nutzt den hellen Kartenrahmen und 24 px über dem ersten Feld.
23. **Fokus nach dem Entfernen einer Kategorie (16.12.2026, technisch, WCAG 2.4.3):** Wer in `SearchableMultiSelect` einen gewählten Wert entfernt, behält den Fokus im Feld; vorher fiel er auf den Seitenanfang. Die Komponente ist gemeinsam, es gilt also auch in den Inhaltseditoren.
24. **Antworten aus dem Review (17.12.2026, entschieden durch Carsten im PR #2587):** Bestätigt sind der Konflikt statt `invalidOrigin` (Entscheidung 3), `null` bei Datum und Anzahl (Entscheidung 2) und der Hilfetext der Anzahl (Entscheidung 4). Vertrag Entscheidung 8 und dessen Aufgaben 1.4 und 1.8 sagen jetzt dasselbe. Überall steht „Nachrichtenbereiche“, auch am Auswahlfeld auf dem Smartphone (Figma noch „Nachrichten-Bereiche“), englisch „News sections“. Der Hinweis auf Startseiten-Blöcke endet mit „Diese pflegen Sie auf der Seite „Startseite“.“ Die übrigen Texte bleiben. An Philipp und Daniel gehen die offenen Fragen 7 und 8.
25. **Kategorie außerhalb der Nachrichtenkategorien (17.12.2026, entschieden durch @dev11heidi nach Review):** Der Lookup liefert nur Kategorien für Nachrichten oder ohne Inhaltstyp. „Unbekannte Kategorie“ stand deshalb auch an einer vorhandenen Kategorie, die nur anderen Inhaltstypen zugeordnet ist, und konnte zum Entfernen verleiten. Die Seite zeigt jetzt „Kategorie mit ID … (keine Nachrichtenkategorie)“; das stimmt auch für gelöschte Kategorien. Den Namen zeigt sie nicht, weil der Lookup dafür fachfremde Kategorien liefern müsste. API unverändert.
