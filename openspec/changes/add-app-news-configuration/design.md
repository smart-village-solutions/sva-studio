# Technischer Entwurf: Nachrichten

## Belegter Bestand

Quellenprüfung vom 01.12.2026 ohne Laufzeitabnahme: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`).

| Pfad | Verbraucher | Wirkung | Ohne Angabe (im App-Code) | Einstufung |
| --- | --- | --- | --- | --- |
| `settings.news.listDateFormat` | `HomeScreen.js` Z. 259, `Overviews.js` Z. 230 → `listItemParser.js` Z. 216 | Datum in Nachrichtenlisten (Startseite, Übersicht) | `DD.MM.YYYY` (`momentHelper.js` Z. 24) | editierbar |
| `settings.news.detailDateFormat` | `NewsItem.js` Z. 34, 93 | Datum in der geöffneten Nachricht | `DD.MM.YYYY` | editierbar |
| `sections.limitNews` | `HomeScreen.js` Z. 256 → `NEWS_ITEMS_INDEX` → `Overviews.js` Z. 350 | Seitengröße der Übersicht, weitere beim Scrollen | 15 | editierbar |
| `sections.categoriesNews[*]` | `HomeScreen.js`, `BookmarkScreen.js`, `SearchScreen.tsx`, `DetailScreen.js` | je Bereich ein Startseitenblock, eine Übersicht, eine Merklisten-Gruppe | ein Bereich „Nachrichten“ / „Nachricht“ / „Alle Nachrichten“ ohne Kategorie | editierbar (Liste) |
| `…categoryTitle` | `HomeScreen.js` Z. 171 | Überschrift auf der Startseite und Titel der Übersicht | – | editierbar |
| `…categoryTitleDetail` | `HomeScreen.js` Z. 172, `BookmarkScreen.js` | Titel der Nachricht und Merklisten-Abschnitt | – | editierbar |
| `…categoryButton` | `HomeScreen.js` Z. 169 | Button unter dem Bereich | – | editierbar |
| `…categoryId` | `HomeScreen.js`, `DetailScreen.js` Z. 89 | Kategorie des Bereichs | – | editierbar |
| `…indexCategoryIds[*]` | `HomeScreen.js` Z. 142 | Übersicht zeigt diese Kategorien statt nur `categoryId` | – | editierbar |
| `…parentCategoryId` | `BookmarkScreen.js` Z. 36 | Merklisten-Gruppierung | – | erhalten |
| `…rootRouteName` | `HomeScreen.js` Z. 136, `DetailScreen.js` Z. 90 | aktiver Menüpunkt | – | erhalten (Navigation) |
| `sections.showNews` | `HomeScreen.js` Z. 241 | Nachrichten auf der Startseite | an | erhalten (Startseite) |
| `sections.headlineNews`, `sections.buttonNews` | kein Verbraucher gefunden | – | – | erhalten |

Hinweis: `homeScreenConfig[*].categoriesNews` und `.limitNews` überschreiben die Werte je Startseitenblock (`HomeScreen.js` Z. 367–370). Sie gehören zur Startseite und werden hier nicht bearbeitet. Die Seite weist darauf hin, wenn `homeScreenConfig` einen Nachrichtenblock mit eigenen Bereichen enthält.

Das Plugin `news` lädt Nachrichtenkategorien bereits (`listNewsCategories`, `/api/v1/mainserver/categories?dataType=news_item`).

## Gestaltungsvorlage (verbindlich)

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Nachrichten“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=400-361

| Frame | Inhalt |
| --- | --- |
| 01 · Anzeige | Tab „Anzeige“: zwei Datumsformate, Anzahl pro Ladevorgang |
| 02 · Nachrichtenbereiche | Tab „Nachrichtenbereiche“: Bereiche als zugeklappte Zeilen untereinander (`Disclosure`), der erste geöffnet mit allen Feldern und „Nach oben“ / „Nach unten“ / „Bereich entfernen“ |
| 03 · Eigenes Datumsformat | Bestandswert außerhalb der Auswahl: „Eigenes Format: …“, bleibt erhalten; zweites Format nicht festgelegt |
| 04 · Keine Bereiche festgelegt | `categoriesNews` fehlt: Badge „Nicht festgelegt“, Erklärung, was die App ohne Angabe zeigt, „Ersten Bereich anlegen“ |
| Smartphone | Auswahlfeld „Nachrichten-Bereiche“ statt Reitern (wie im Live-Studio, z. B. Abfallkalender „Abfallmanagement-Bereiche“), darunter der Bereich „Nachrichtenbereiche“ |
| Ältere Version | „App 2.1.0 bis vor 3.0.0“ gewählt: gelber Hinweis mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Kasten, Felder schreibgeschützt, keine Aktionen und kein Speichern |

Ohne Schreibrecht und Konflikt folgen den Frames der Seiten „App · Orte“ (03) und „App · Wetter“ (04). Modul-Übersicht: Frame 00 der Seite „App · Wetter“ (Kachel „Nachrichten“, Icon `news`).

## Entscheidungen

1. **Gleiches Muster wie Wetter und Orte**: Feldregister, Rechte des Plugins `news`: `news.appConfiguration.read` zum Lesen, zusätzlich `news.appConfiguration.update` zum Speichern (Review Daniel, #2418/#2423; Action-Namen vor Umsetzung festlegen), Detailseite hinter „App“ › „Module“, ein gemeinsames Speichern, Versionswähler im Seitenkopf mit Hinweis zur gewählten Version, kein Write ohne Änderung.
2. **Datumsformat als Auswahl.** moment-Formate sind für Redaktionen unverständlich. Angeboten werden:
   - „12.03.2026“ = `DD.MM.YYYY` (so zeigt die App das Datum ohne Angabe)
   - „12.03.2026, 14:30 Uhr“ = `DD.MM.YYYY, HH:mm [Uhr]`
   - „Do., 12. März 2026“ = `dd., D. MMMM YYYY`
   Ein anderer Bestandswert erscheint als „Eigenes Format: …“ mit Beispiel und bleibt unverändert, bis eine Option gewählt wird. „Nicht festgelegt“ zeigt die Standard-Option; erst eine Auswahl schreibt.
3. **Anzahl als Zahl 1–50.** Leer heißt „Nicht festgelegt“; die App lädt dann 15.
4. **Nachrichtenbereiche als ein Listenfeld.** Der Abgleich behandelt `sections.categoriesNews` als ein Feld (Konflikt für die ganze Liste, nicht je Eintrag). Reihenfolge = Reihenfolge im Array.
5. **Unbekannte Schlüssel je Bereich bleiben erhalten.** Jeder Eintrag trägt `source`, den Index des Eintrags in der Baseline (neu: `null`). Beim Speichern baut der Server jeden Eintrag aus dem Baseline-Eintrag `source` und überschreibt nur die bearbeitbaren Schlüssel. So bleiben `rootRouteName`, `parentCategoryId` und alles Unbekannte stehen, auch beim Umsortieren.
6. **Kategorie per Auswahl.** `categoryId` über `SearchableSelect` (leer = „Alle Nachrichten“), `indexCategoryIds` über `SearchableMultiSelect`, beide aus den Nachrichtenkategorien. Eine ID ohne passende Kategorie erscheint als „Unbekannte Kategorie (ID …)“ und bleibt erhalten.
7. **Typ der Kategorie-ID bleibt.** Steht `categoryId` als String im Bestand, schreibt der Abgleich bei unveränderter Auswahl den String zurück (die App vergleicht mit `==`).
8. **Leere Liste ist erlaubt, aber nicht der Standard.** Entfernen des letzten Bereichs fragt nach: ohne Bereich zeigt die App keine Nachrichten auf der Startseite. „Festlegung entfernen“ entfernt den Schlüssel `categoriesNews`.
9. **Einheitliche Feldzeile (gilt für alle Modulseiten).** Jede Einstellung besteht aus Beschriftung, Feld und Hilfetext. Fehlt der Wert in der Datei, verhält sich die App so, wie es in ihrem Code festgelegt ist (siehe Tabelle „Belegter Bestand“); das Studio kennt diese Werte aus der Spec, sie stehen in keiner Datei. Die Seite zeigt dann das Badge „Nicht festgelegt“ neben der Beschriftung, das Feld zeigt dieses Verhalten und der Hilfetext nennt es, z. B. „Noch nicht festgelegt. Die App zeigt den Status dann an.“ Schalter haben keinen Zurücksetzen-Button, man schaltet einfach um. Bei Auswahl-, Zahl- und Textfeldern mit gesetztem Wert steht darunter der tertiäre Button „Festlegung entfernen“; er entfernt den Schlüssel. Zahlenfelder sind einheitlich schmal (480 px inkl. Einheit). **Nur nutzbare Aktionen** (Call 03.12.2026): Buttons erscheinen nur, wenn sie gerade nutzbar sind; Felder ohne Schreibrecht oder in gesperrter Version bleiben sichtbar und ausgegraut (wie `add-app-weather-configuration`, Entscheidung 15).
10. **Formular auf Weiß (Call 03.12.2026).** Unter den Reitern liegt die graue Fläche (`TabPanel`), darin eine weiße Karte (`Card`) mit Titel, Beschreibung und allen Feldern, wie im Live-Studio beim Abfallkalender. Titel und Beschreibung stehen nur in der Karte, nicht zusätzlich auf der grauen Fläche.

## Vertragsänderungen in `packages/sva-mainserver/src/app-configuration.ts`

```ts
const newsSectionSchema = z.object({
  title: z.string().trim().min(1).max(80),
  titleDetail: z.string().trim().min(1).max(80),
  button: z.string().trim().min(1).max(80),
  categoryId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]).optional(),
  indexCategoryIds: z.array(z.number().int().positive()).optional(),
  source: z.number().int().nonnegative().nullable(), // Index in der Baseline, neu: null
}).strict();
const newsSectionsField = z.union([
  unavailableField,
  z.object({ state: z.literal('value'), value: z.array(newsSectionSchema).max(20) }).strict(),
]);

// appConfigurationFieldsSchema ergänzen:
newsListDateFormat: stringField,
newsDetailDateFormat: stringField,
newsLimit: numberField,
newsSections: newsSectionsField,
```

`changes` und `choices` entsprechend; `newsLimit` mit `max(50)` im Save-Schema.

## Abgleich in `app-configuration-reconciliation.ts`

- `paths`:
  - `newsListDateFormat: ['settings', 'news', 'listDateFormat']`
  - `newsDetailDateFormat: ['settings', 'news', 'detailDateFormat']`
  - `newsLimit: ['sections', 'limitNews']`
  - `newsSections: ['sections', 'categoriesNews']`
- `newsSections` ist `unsupported`, wenn ein vorhandener Wert nach Projektion auf die bearbeiteten Schlüssel nicht zum Leseschema passt. Das umfasst Nicht-Arrays, Nicht-Objekte, mehr als 20 Einträge, fehlende oder zu lange Pflichttexte und `indexCategoryIds` mit String-IDs. Unbekannte zusätzliche Schlüssel allein machen den Bestand nicht inkompatibel. Die Projektion liefert den Zustand ohne unverträglichen Rohwert. Die Seite zeigt den Zustand an und sperrt die Bearbeitung der Liste. Unveränderte Bestandsdaten bleiben auch beim Speichern anderer Felder erhalten.
- Schreiben der Liste: `modify` ersetzt das Array als Ganzes; jeder Eintrag entsteht aus dem Baseline-Eintrag `source` plus den bearbeiteten Schlüsseln. Bestehende Schlüsselreihenfolge je Eintrag bleibt, neue Schlüssel kommen ans Ende.
- Ein `source`, das in der Baseline nicht existiert oder doppelt vorkommt, führt zu `unsupported`, kein Write.
- Überschrift, Titel in der Nachricht und Button-Text sind Pflicht (die App hat je Bereich keinen Ersatztext). Ohne Kategorie zeigt der Bereich alle Nachrichten; der Schlüssel `categoryId` wird dann entfernt.

## Oberfläche

Detailseite `/app-configuration/modules/news`, Formular `apps/sva-studio-react/src/routes/app-configuration/-news-form.tsx`.

1. Breadcrumb „Anwendungen / App / Module“, Titel „Nachrichten“ (ohne Schreibrecht „Nachrichten ansehen“), Beschreibung, darunter Versionswähler „App-Version“ und Hinweis zur gewählten Version.
2. Tabs **Anzeige** und **Nachrichtenbereiche** mit `TabPanel` (Muster StudioDetailTabs). Die Speicherleiste gilt für beide Tabs; ungespeicherte Änderungen bleiben beim Tabwechsel erhalten.
3. Tab **Anzeige**: zwei `Select`, ein `NumberField` mit Einheit „Nachrichten“.
   Tab **Nachrichtenbereiche**: je Bereich eine `Disclosure`-Zeile untereinander mit „Position · Überschrift · Kategorie“. Es ist höchstens ein Bereich geöffnet. Geöffnet: drei `Field`, `SearchableSelect` „Kategorie“, `SearchableMultiSelect` „Weitere Kategorien für die Übersicht (optional)“, darunter „Nach oben“ / „Nach unten“ (am Rand deaktiviert) und „Bereich entfernen“. Am Ende „Bereich hinzufügen“; der neue Bereich öffnet sich, der Fokus springt in sein erstes Feld. Ein Bereich mit Fehler öffnet sich beim Speichern und zeigt den Fehler. Kein Nebeneinander (Vorgabe Philipp: lieber untereinander).
4. Speicherleiste wie Wetter.

Texte unter `interfaces.appConfiguration.news.*` in DE und EN.

## Risiken / Trade-offs

- Konflikt für die ganze Liste ist grob. Gleichzeitiges Bearbeiten derselben Liste ist selten; feinere Konflikte bräuchten stabile IDs, die es im JSON nicht gibt.
- Bereiche in `homeScreenConfig` überschreiben die hier gepflegten. Der Hinweis auf der Seite verhindert Verwirrung, die Pflege gehört zur Startseite.

## Offene Fragen (Umsetzung startet mit den markierten Annahmen)

1. Plugin: Entschieden (Daniel, Review #2418/#2423) – Seite unter App › Module, Rechte über das Plugin `news`, Schreiben über den gemeinsamen Abgleich.
2. Gehört `showNews` zur Startseite? **Annahme: ja.**
3. Welche Datumsformate werden angeboten? **Annahme: die drei aus Entscheidung 2.**
4. Werden Nachrichtenbereiche hier gepflegt oder unter Navigation/Startseite? **Annahme: hier, weil sie die Struktur des Moduls sind.**
