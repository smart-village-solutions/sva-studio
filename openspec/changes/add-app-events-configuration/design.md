# Technischer Entwurf: Events

Allgemeine Regeln zu Feldregister, Rechten je Feld, Plugin-Aktivierung, Dokumentbindung, Navigation, Ergebnisstatus `rejected` / `invalid`, Feldzuständen, Mindest-App-Version, Listenfeldern und fehlender Datei stehen in `add-app-configuration-module-contract` (ADR-073). Dieser Entwurf nennt nur das Modulspezifische.

## Belegter Bestand

Quellenprüfung vom 01.12.2026 ohne Laufzeitabnahme: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`). Ergänzt am 08.12.2026 (Korrektur Review, Carsten, 08.12.2026).

| Pfad | Verbraucher | Wirkung | Ohne Angabe (im App-Code) | `null` in der Datei | Einstufung |
| --- | --- | --- | --- | --- | --- |
| `settings.calendarToggle` | `EventRecords.js` Z. 77, 352 | Umschalter „Liste / Kalender“ über der Veranstaltungsliste | aus | wie ohne Angabe (falsy) | editierbar |
| `settings.eventCalendar.subList` | `Calendar.tsx` Z. 76, 146, 162 | Termine des gewählten Tages direkt unter dem Kalender statt eigener Liste | aus | wie ohne Angabe (falsy) | editierbar |
| `settings.eventCalendar.dotCount` | `Calendar.tsx` Z. 76, 242 | höchstens so viele Punkte je Tag | 5 (`consts.js` Z. 120) | abweichend: Destrukturierungs-Standard greift nicht, keine Punkte | editierbar |
| `settings.eventCalendar.genericItemEventSources[*]` | `EventRecords.js` Z. 78, 160, 175 (Liste und Kalender); `HomeSection.tsx` Z. 58, 98, 140 (Startseitenblock); `EventWidget.tsx` Z. 24–63 (Widget) | weitere Inhaltstypen (`genericType`, optional `filterTypes`, `filterStatuses`) in Liste, Kalender, Startseitenblock und Widget | keine | wie ohne Angabe | erhalten, wird angezeigt |
| `sections.limitEvents` | `HomeScreen.js` Z. 128, 255, 335, 405 | Seitengröße der Veranstaltungsliste, die über den Button des Startseitenblocks „Veranstaltungen“ geöffnet wird; Rückfallwert für Startseitenabschnitte ohne eigenes `limitEvents` | 15 | abweichend: Standard greift nicht | editierbar |
| `settings.eventDetail.numToRender` | `EventRecord.js` Z. 57 → `OpeningTimesCard.js` Z. 214, 220 | Termine, die eine Veranstaltung zuerst zeigt | 15 | abweichend: Standard greift nicht, keine Termine | editierbar |
| `settings.eventDetail.appointmentsShowMoreButton` | `OpeningTimesCard.js` Z. 211, 270 | Text des Buttons für weitere Termine | „Mehr anzeigen“ (`texts.eventRecord.appointmentsShowMoreButton`) | abweichend: Button ohne Text | editierbar |
| `sections.eventListIntro.introText` | `EventRecords.js` Z. 360–362 | Hinweistext über der Liste (reiner Text) | – | wie ohne Angabe | editierbar |
| `sections.eventListIntro.buttonType` | `EventRecords.js` Z. 366–368, 419; `consts.js` Z. 123–126 | `top` = über der Liste, `bottom-floating` = unten schwebend | kein Button (ab 4.0.3) | wie ohne Angabe | editierbar |
| `sections.eventListIntro.buttonTitle` | `EventRecords.js` Z. 367, 421 | Beschriftung | – | wie ohne Angabe | editierbar |
| `sections.eventListIntro.url` | `EventRecords.js` Z. 313–323, 366 | Ziel; ohne URL öffnet „unten schwebend“ das Meldeformular der App, „über der Liste“ erscheint nur mit URL | – | wie ohne Angabe | editierbar |
| `sections.eventListIntro.formIntroText` | `EventRecords.js` Z. 314, 320 → `EventSuggestionScreen.tsx` Z. 50, 123 (`HtmlView`) | Einleitung im Meldeformular, als HTML gerendert | – | wie ohne Angabe (`|| ''`) | editierbar (Text) |
| `sections.showEvents`, `.headlineEvents`, `.buttonEvents` | `HomeScreen.js` | Block auf der Startseite | an / Texte | – | erhalten (Startseite) |
| `sections.eventDetailTitle` | kein Verbraucher | – | – | – | erhalten |

**Wirkung von `limitEvents` (Korrektur Review, Carsten, 08.12.2026).** Der Wert wirkt nur, wenn die Liste über den Startseitenblock geöffnet wird (`HomeScreen.js` Z. 128 übergibt `limit` an `EVENT_RECORDS_INDEX`). Menüpunkt, Kachel oder Widget öffnen die Liste mit eigenen Parametern. Bei `sections.showEvents: false` gibt es den Block nicht, der Wert wirkt dann gar nicht. Hilfetext: „Gilt für die Liste, die über den Bereich ‚Veranstaltungen‘ auf der Startseite geöffnet wird.“ *Ersetzt am 10.12.2026 durch den Figma-Text „So viele lädt die Übersicht auf einmal, weitere beim Scrollen. Ohne Angabe: 15.“ (Umsetzungsentscheidung 4); am 15.12.2026 wieder um den Startseitenbereich ergänzt (Umsetzungsentscheidung 46).*

**Button in älteren Apps (Korrektur Review, Carsten, 08.12.2026).** Von 3.1.3 bis 4.0.2 zeigt die App den Button immer über der Liste, sobald `url` und `buttonTitle` gesetzt sind; `buttonType` wertet sie nicht aus (`v4.0.0:src/components/screens/EventRecords.js` Z. 264–268, `v3.1.3:src/screens/IndexScreen.js` Z. 448–452). „Unten, schwebend“ mit Link erscheint dort über der Liste, „Unten, schwebend“ mit Formular gar nicht.

## Feldregister (Korrektur Review, Carsten, 08.12.2026)

Alle Felder: Dokument `globalSettings`, Plugin `events`, Lesen `events.appConfiguration.read`, Ändern `events.appConfiguration.update`. Mindest-App-Version am App-Repo per `git grep <pfad> <tag>` belegt (erstes Tag, ab dem alle folgenden Tags den Pfad auswerten).

| Feld im Vertrag | Pfad | Feldart | Mindest-App-Version | Beleg |
| --- | --- | --- | --- | --- |
| `eventsCalendarToggle` | `settings.calendarToggle` | Schalter | 3.1.1 | `v3.1.0` ohne, `v3.1.1` mit `calendarToggle = false` |
| `eventsCalendarSubList` | `settings.eventCalendar.subList` | Schalter | 3.2.3 | `v3.2.2` ohne, `v3.2.3` `Calendar.tsx` Z. 81 |
| `eventsCalendarDotCount` | `settings.eventCalendar.dotCount` | Zahl 1–10 | 3.2.3 | `v3.2.3` `Calendar.tsx` Z. 81 |
| `eventsLimit` | `sections.limitEvents` | Zahl 1–50 | 3.2.6 | `v3.2.5` ohne, `v.3.2.6` `HomeScreen.js` Z. 172 |
| `eventsDetailNumToRender` | `settings.eventDetail.numToRender` | Zahl 1–50 | 4.0.1 | `v4.0.0` ohne, `v4.0.1` `EventRecord.js` Z. 43–44 |
| `eventsDetailShowMoreLabel` | `settings.eventDetail.appointmentsShowMoreButton` | Text 1–40 | 4.0.1 | `v4.0.1` `EventRecord.js` Z. 44; davor nur fester App-Text |
| `eventsIntroText` | `sections.eventListIntro.introText` | Text bis 500 | 3.1.3 | `v3.1.3` `IndexScreen.js` Z. 442 |
| `eventsSuggestionButton` | `sections.eventListIntro.buttonType` | Auswahl `top` / `bottom-floating` | 4.0.3 | `v4.0.2` ohne, `v4.0.3` `EventRecords.js` Z. 310, 390 |
| `eventsSuggestionTitle` | `sections.eventListIntro.buttonTitle` | Text 1–40 | 4.0.3 | App wertet ab 3.1.3 aus, aber ohne `buttonType`; die geführte Auswahl gilt erst ab 4.0.3 |
| `eventsSuggestionUrl` | `sections.eventListIntro.url` | URL | 4.0.3 | wie `eventsSuggestionTitle` |
| `eventsSuggestionFormIntro` | `sections.eventListIntro.formIntroText` | HTML-Text (`htmlTextField`) | 4.0.3 | `v4.0.2` ohne, `v4.0.3` `EventSuggestionScreen.tsx` Z. 42, 111 |
| `eventsCalendarSources` | `settings.eventCalendar.genericItemEventSources` | Nur-Lese-Liste (`readonlyListField`) | 5.0.0 | `v4.3.0` ohne, `v5.0.0` mit; Commit `9dfc3799` |

Das Review nannte 4.1.0 für `eventDetail`, `formIntroText` und `bottom-floating`. Die Tags belegen 4.0.1 bzw. 4.0.3; `v4.0.1` und `v4.0.3` sind Vorgänger von `v4.1.0` (`git merge-base --is-ancestor`).

`buttonTitle` und `url` stehen bewusst auf 4.0.3: Vorher hat dieselbe Datei eine andere Bedeutung (Button immer oben). Varianten, die vor 4.0.3 enden (`to` ≤ 4.0.3), zeigen die ganze Button-Gruppe schreibgeschützt mit „Wirkt erst ab App 4.0.3.“; der Hinweistext bleibt bearbeitbar. Varianten, die vor 4.0.3 beginnen und danach enden, wirken nur teilweise: Die Button-Gruppe bleibt bearbeitbar und zeigt „Wirkt erst ab App 4.0.3.“ und den Hinweis aus Entscheidung 4 (Vertrag Entscheidung 7; Korrektur Review, Carsten, 08.12.2026).

## Gestaltungsvorlage (verbindlich)

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Events“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=410-2

| Frame | Inhalt |
| --- | --- |
| 01 · Liste und Kalender | Zwei Schalter (einer ohne Angabe, einer gesetzt), zwei Zahlen (eine mit „Festlegung entfernen“), Hinweis auf weitere Inhalte im Kalender |
| 02 · Detailansicht | Zahl „Termine zuerst anzeigen“, Text des Buttons für weitere Termine |
| 03 · Veranstaltung melden · Link | Hinweistext, Button „Über der Liste“, Beschriftung, Ziel „Link öffnen“ mit Link |
| 04 · Veranstaltung melden · Formular | Button „Unten, schwebend“, Ziel „Formular in der App“ mit Einleitung |
| Smartphone | Auswahlfeld „Event-Bereiche“ statt Reitern (wie im Live-Studio, z. B. Abfallkalender „Abfallmanagement-Bereiche“), darunter „Liste und Kalender“ |
| Ältere Version | „App 4.0.3 bis vor 5.0.0“ gewählt (offene Frage 5; „Weitere Inhalte im Kalender“ mit „Wirkt erst ab App 5.0.0.“): gelber Hinweis mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Kasten, Felder schreibgeschützt, keine Aktionen und kein Speichern |

Ohne Schreibrecht und Konflikt wie „App · Orte“ (03) und „App · Wetter“ (04).

## Entscheidungen

1. **Muster wie Wetter, Orte und Nachrichten**: Rechte des Plugins `events`: `events.appConfiguration.read` zum Lesen, zusätzlich `events.appConfiguration.update` zum Speichern (Review Daniel, #2418/#2423), Tabs mit `TabPanel`, alles untereinander, ein Speichern für alle Tabs, Versionswähler im Seitenkopf mit Hinweis zur gewählten Version, kein Write ohne Änderung. Rechte je Feld, Plugin-Aktivierung und Navigation nach `add-app-configuration-module-contract`; `events.appConfiguration.read` steht in `appModules.requiredAnyPermissions` (Korrektur Review, Carsten, 08.12.2026).
2. **Einheitliche Feldzeile (gilt für alle Modulseiten).** Jede Einstellung besteht aus Beschriftung, Feld und Hilfetext. Fehlt der Wert in der Datei, verhält sich die App so, wie es in ihrem Code festgelegt ist (siehe Tabelle „Belegter Bestand“); das Studio kennt diese Werte aus der Spec, sie stehen in keiner Datei. Das Feld zeigt dann dieses Verhalten und der Hilfetext nennt es. Ein Badge oder Hinweis „nicht festgelegt“ gibt es nicht; ob ein Wert fehlt, unterscheidet nur die Programmierung (Carsten, 14.12.2026). Schalter haben keinen Zurücksetzen-Button, man schaltet einfach um. Bei Auswahl-, Zahl- und Textfeldern mit gesetztem Wert steht darunter der tertiäre Button „Festlegung entfernen“; er entfernt den Schlüssel. Das gilt auch für Textfelder mit App-Standard: `appointmentsShowMoreButton` zeigt ohne Wert ein leeres Feld und den Hilfetext „Ohne Angabe: „Mehr anzeigen“.“ (Korrektur Review, Carsten, 08.12.2026; Wortlaut nach Figma, Umsetzungsentscheidung 4). Zahlenfelder sind einheitlich schmal (480 px inkl. Einheit). Schalter mit fehlendem Wert stehen auf „aus“, so verhält sich die App ohne Angabe. **Nur nutzbare Aktionen** (Call 03.12.2026): Buttons erscheinen nur, wenn sie gerade nutzbar sind; Felder ohne Schreibrecht oder in gesperrter Version bleiben sichtbar und ausgegraut (wie `add-app-weather-configuration`, Entscheidung 15).
3. **Zahlen:** `dotCount` 1–10, `limitEvents` 1–50, `numToRender` 1–50. Leer = ohne Angabe. `null` in der Datei (Spalte „`null` in der Datei“) zeigt die Seite als eigenen Zustand „Leer in der Datei“ mit dem Hilfetext, dass die App dann abweicht; „Festlegung entfernen“ entfernt den Schlüssel (Korrektur Review, Carsten, 08.12.2026).
   **`appointmentsShowMoreButton` mit `null` (Korrektur Review, Carsten, 08.12.2026).** Das Feld ist ein Textfeld, kein Schalter. `null` ist wie bei den Zahlen der Vertragszustand `null` (Vertrag Entscheidung 6), nicht `missing`: Die Seite zeigt „Leer in der Datei“ mit dem Hilfetext „Die App zeigt den Button dann ohne Text.“ und „Festlegung entfernen“. Die Seite schreibt nie `null`. Schalter (`calendarToggle`, `subList`) behandeln `null` wie fehlend, weil die App dort gleich reagiert (Tabelle).
4. **„Veranstaltung melden“ als geführte Auswahl statt roher Felder:**
   - Button: „Kein Button“ / „Über der Liste“ (`top`) / „Unten, schwebend“ (`bottom-floating`).
   - Ziel: „Link öffnen“ (`url`) / „Formular in der App“ (`url` entfernt). „Formular in der App“ ist nur bei „Unten, schwebend“ wählbar, weil die App den Button über der Liste nur mit Link zeigt.
   - Beschriftung ist Pflicht, sobald ein Button gewählt ist.
   - Beim Wechsel des Ziels bleiben die Werte des anderen Ziels bis zum Speichern im Formular erhalten; gespeichert wird nur das gewählte Ziel.
   - **Schlüssel je Auswahl (Korrektur Review, Carsten, 08.12.2026)**, damit in keiner App-Version ab 3.1.3 ein Button übrig bleibt:

     | Auswahl | `buttonType` | `buttonTitle` | `url` | `formIntroText` |
     | --- | --- | --- | --- | --- |
     | Kein Button | entfernt | entfernt | entfernt | entfernt |
     | Über der Liste + Link | `top` | Pflicht | Pflicht | entfernt |
     | Unten, schwebend + Link | `bottom-floating` | Pflicht | Pflicht | entfernt |
     | Unten, schwebend + Formular | `bottom-floating` | Pflicht | entfernt | optional |

     `introText` ist unabhängig von der Auswahl. „Kein Button“, „Link“ und „Festlegung entfernen“ an der Einleitung senden für `formIntroText` `{ remove: true }`. Ein HTML-Bestand in `formIntroText` (Entscheidung 5) wird dabei nur entfernt, wenn der Redakteur das bestätigt („Einleitung des Formulars wird entfernt“); die Bestätigung setzt wie „Ersetzen“ `replaceHtml: true`. Ohne sie antwortet der Server mit `invalid`, Feldfehler `htmlReplaceRequired` (Entscheidung 5; Korrektur Review, Carsten, 08.12.2026).
   - **Kombinationsregel (Korrektur Review, Carsten, 08.12.2026).** Der Server prüft die Regeln der Tabelle gegen das zusammengeführte Ergebnis nach den Konfliktentscheidungen; Verstoß → `invalid` mit den betroffenen Feldern (Vertrag, Entscheidung 5). Geprüft wird nur, wenn das Ergebnis `buttonType`, `buttonTitle`, `url` oder `formIntroText` schreibt (eigene Änderung, die nach den Entscheidungen übrig bleibt). Ein ungültiger Bestand blockiert das Speichern anderer Felder (z. B. `dotCount`, `introText`) nicht.
   - **Hinweis für ältere Apps (Korrektur Review, Carsten, 08.12.2026).** Beginnt die gewählte Variante vor 4.0.3 (oder hat keine Untergrenze), zeigt die Gruppe den Hinweis „In Apps vor 4.0.3 erscheint der Button immer über der Liste und nur mit Link.“ Endet sie nach 4.0.3, bleibt die Gruppe bearbeitbar und zeigt zusätzlich „Wirkt erst ab App 4.0.3.“; endet sie vorher, ist sie schreibgeschützt (siehe Feldregister). Allgemein gilt für teilweise wirksame Varianten Vertrag Entscheidung 7: Hilfetexte nennen keinen App-Standard, den ältere Apps im Bereich nicht haben (Korrektur Review, Carsten, 08.12.2026).
5. **`formIntroText` als Text.** Die Studio-Eingabe ist einfacher Text; Absätze werden als `<p>` gespeichert. Enthält der Bestand anderes HTML, zeigt das Studio den Text schreibgeschützt mit „Ersetzen“; er bleibt erhalten, bis jemand ersetzt. Präzisiert (Korrektur Review, Carsten, 08.12.2026):
   - **Nur Absätze** heißt: (a) Text ohne `<` und ohne `&`, oder (b) nur eine Folge von `<p>…</p>` ohne Attribute, getrennt durch Leerraum, deren Inhalt kein `<` enthält und `&` nur als `&amp;`, `&lt;`, `&gt;`, `&quot;` oder `&#39;`. Alles andere ist HTML-Bestand (`html: true`).
   - **Speichern:** Der Client sendet reinen Text. Der Server ersetzt `&`, `<`, `>`, `"`, `'` durch Entities und macht aus jeder nicht leeren Zeile ein `<p>`. Länge: höchstens 1000 Zeichen Text vor dem Umwandeln.
   - **Schreibsperre:** Ist der Bestand `html: true`, antwortet der Server auf eine Änderung ohne `replaceHtml: true` mit `invalid`, Feldfehler `htmlReplaceRequired` an `eventsSuggestionFormIntro`. Das gilt für Überschreiben (`set`) und Entfernen (`remove`) gleich. „Ersetzen“ und die Bestätigung beim Entfernen setzen dieses Kennzeichen (Korrektur Review, Carsten, 08.12.2026: `invalid` statt `rejected`, Entfernen eingeschlossen).
6. **Weitere Inhalte im Kalender** (`genericItemEventSources`) werden als Info-Hinweis mit den Inhaltstypen (`genericType`) angezeigt und nicht verändert. Der Hinweis nennt, dass sie auch in Liste, Startseitenblock und Widget wirken (Korrektur Review, Carsten, 08.12.2026).
7. **Leeres `eventListIntro`-Objekt vermeiden.** Werden alle Teilwerte entfernt, entfernt der Abgleich `sections.eventListIntro` ganz (die App zeigt sonst eine leere Trennlinie). Unbekannte Nachbarschlüssel zählen als Inhalt; dann bleibt das Objekt.
8. **Formular auf Weiß (Call 03.12.2026).** Unter den Reitern liegt die graue Fläche (`TabPanel`), darin eine weiße Karte (`Card`) mit Titel, Beschreibung und allen Feldern, wie im Live-Studio beim Abfallkalender. Titel und Beschreibung stehen nur in der Karte, nicht zusätzlich auf der grauen Fläche.
9. **Konflikte in „Veranstaltung melden“ gemeinsam entscheiden (Korrektur Review, Carsten, 08.12.2026).** Ist ein Feld von `sections.eventListIntro` im Konflikt, zeigt die Seite eine Entscheidung für die ganze Gruppe. Sie gilt für alle geänderten Felder der Gruppe; bei „Stand im Mainserver“ verwirft der Server auch die nicht kollidierenden Änderungen der Gruppe. Unterschiedliche `choices` innerhalb der Gruppe lehnt der Server ab (`rejected`, Grund `groupChoiceMismatch`). Die Gruppe ist eine Feldgruppe nach Vertrag Entscheidung 10 mit den Feldern `eventsIntroText`, `eventsSuggestionButton`, `eventsSuggestionTitle`, `eventsSuggestionUrl` und `eventsSuggestionFormIntro` (Korrektur Review, Carsten, 08.12.2026).
10. **Ungültiger oder unbekannter Bestand je Teilfeld (Korrektur Review, Carsten, 08.12.2026).**
    - `buttonType` mit anderem Wert als `top` / `bottom-floating` (z. B. `""`) ist `unsupported`: Button- und Zielauswahl sowie Beschriftung, Link und Einleitung sind schreibgeschützt mit Hinweis „Unbekannte Einstellung in der Datei. Das SVS-Team korrigiert sie im Mainserver.“ Der Hinweistext bleibt bearbeitbar.
    - `url` ohne `https://`, mit Zugangsdaten oder zu lang, und `buttonTitle` über 40 Zeichen sind Werte: Die Seite zeigt sie mit Warnhinweis am Feld. Geprüft wird erst, wenn das Feld geändert wird.
    - `url` oder `buttonTitle` ohne `buttonType`: Auswahl „Kein Button“ mit Hinweis „In Apps vor 4.0.3 erscheint hier ein Button über der Liste.“
11. **URL-Regel (Korrektur Review, Carsten, 08.12.2026).** `url` MUST absolut mit `https://` beginnen, darf keine Zugangsdaten (`user:pass@`) enthalten und höchstens 2048 Zeichen haben; Prüfung im Client und im Save-Schema, wie `waterTemperatureUrl` in `add-app-weather-configuration`. Verstöße gegen das Save-Schema (URL, Längen, Zahlgrenzen) ergeben `invalid` mit Feldfehler am geänderten Feld (Vertrag Entscheidung 5; Korrektur Review, Carsten, 08.12.2026).

## Vertragsänderungen in `packages/sva-mainserver/src/app-configuration.ts`

Felder nach Feldregister; Schemas werden nach dem Vertrag aus dem Register erzeugt (alle Felder optional).

```ts
// Neue Feldart für HTML-Text (Lesen)
const htmlTextField = z.union([
  unavailableField,
  z.object({ state: z.literal('value'), value: z.string(), html: z.boolean() }).strict(),
]);
// Änderung: reiner Text setzen oder Schlüssel entfernen (Vertrag Entscheidung 6), nie `null`.
// replaceHtml ist bei HTML-Bestand für beide Arten Pflicht (Entscheidung 5).
const htmlTextChange = z.union([
  z.object({ set: z.string().max(1000), replaceHtml: z.literal(true).optional() }).strict(),
  z.object({ remove: z.literal(true), replaceHtml: z.literal(true).optional() }).strict(),
]);

// Neue Feldart nur zum Lesen
const readonlyListField = z.union([
  unavailableField, // nach Erweiterung des Vertrags: missing, null, unsupported (kein Array oder Eintrag ohne String-genericType)
  z.object({ state: z.literal('value'), value: z.array(z.string()) }).strict(), // genericType je Quelle
]);

eventsCalendarToggle: booleanField,
eventsCalendarSubList: booleanField,
eventsCalendarDotCount: numberField,      // Save: 1..10
eventsLimit: numberField,                 // Save: 1..50
eventsDetailNumToRender: numberField,     // Save: 1..50
eventsDetailShowMoreLabel: stringField,   // Save: trim, 1..40
eventsIntroText: stringField,             // Save: max 500
eventsSuggestionButton: z.union([unavailableField,
  z.object({ state: z.literal('value'), value: z.enum(['top', 'bottom-floating']) }).strict()]),
eventsSuggestionTitle: stringField,       // Save: trim, 1..40
eventsSuggestionUrl: stringField,         // Save: httpsUrl (https, ohne Zugangsdaten, max 2048)
eventsSuggestionFormIntro: htmlTextField, // Save: htmlTextChange
eventsCalendarSources: readonlyListField, // nur Projektion, nie in changes/choices
```

Zustand `null` (Korrektur Review, Carsten, 08.12.2026): Das heutige `unavailableField` in `app-configuration.ts` Z. 3–6 kennt nur `missing` und `unsupported`. Die Felder mit eigenem `null`-Verhalten (Spalte „`null` in der Datei“, Entscheidung 3) brauchen den Zustand `null` im Leseschema. Er kommt über die Erweiterung der gemeinsamen Projektionstypen (`add-app-configuration-module-contract`, Aufgabe 1.6); `booleanField`, `numberField`, `stringField`, `htmlTextField` und `readonlyListField` erhalten ihn von dort.

`eventsCalendarSources` steht nicht im Save- und Choices-Schema; nennt ein Request es, gilt es als unbekanntes Feld (Vertrag, Feldregister). Die Kombinationsregel aus Entscheidung 4 prüft der Abgleich nach den Konfliktentscheidungen, nicht das Save-Schema allein.

## Abgleich in `app-configuration-reconciliation.ts`

- `paths` je Feld wie im Register; `eventsCalendarSources` ist nur lesend.
- `modify` legt `settings.eventCalendar`, `settings.eventDetail` und `sections.eventListIntro` bei Bedarf an; Entfernen löscht nur den Blatt-Schlüssel, ein dadurch leeres `eventListIntro` wird entfernt (Entscheidung 7).
- Nach den Konfliktentscheidungen: Gruppenentscheidung (Entscheidung 9), dann Kombinationsregel (Entscheidung 4) → `invalid`; `formIntroText` erst danach umwandeln (Entscheidung 5).
- Unbekannte Nachbarn in `eventCalendar`, `eventDetail`, `eventListIntro` und `genericItemEventSources` bleiben byte-gleich.

## Oberfläche

Detailseite `/app-configuration/modules/events`, Formular `-events-form.tsx`.

1. Breadcrumb, Titel „Events“ (ohne Schreibrecht „Events ansehen“), Beschreibung, darunter Versionswähler „App-Version“ und Hinweis zur gewählten Version.
2. Tabs **Liste und Kalender**, **Detailansicht**, **Veranstaltung melden**; ungespeicherte Änderungen bleiben beim Tabwechsel erhalten; ein Tab mit Fehler (Client-Prüfung oder `invalid` vom Server) zeigt das beim Speichern an der Tab-Beschriftung.
3. Inhalte je Tab laut Figma, untereinander.
4. Speicherleiste wie Wetter.

Texte unter `interfaces.appConfiguration.events.*` in DE und EN.

## Risiken / Trade-offs

- `formIntroText` als HTML im Bestand kann im Studio nur ersetzt, nicht bearbeitet werden. Das schützt vor kaputtem HTML, ist aber weniger bequem.
- Der Name „Events“ im Studio, „Veranstaltungen“ in der App: Die Seite nutzt in Texten „Veranstaltungen“, der Menüpunkt bleibt „Events“ wie im Ticket.
- „Kein Button“ entfernt auch Link, Beschriftung und Einleitung. Wer später wieder einen Button will, muss sie neu eingeben (Korrektur Review, Carsten, 08.12.2026).
- Button-Gruppe erst ab 4.0.3 bearbeitbar: Varianten nur für ältere Apps können den Button über der Liste im Studio nicht pflegen.
- Gruppenentscheidung bei Konflikten verwirft bei „Stand im Mainserver“ auch eigene, nicht kollidierende Änderungen der Gruppe.

## Offene Fragen (Umsetzung startet mit den markierten Annahmen)

1. Plugin: Entschieden (Daniel, Review #2418/#2423) – Seite unter App › Module, Rechte über das Plugin `events`, Schreiben über den gemeinsamen Abgleich.
2. `genericItemEventSources` hier bearbeiten? **Annahme: nur anzeigen.** Begründung: Die Liste wirkt auch auf Startseitenblock und Widget, die Einträge brauchen mandantenspezifische `genericType`-, `filterTypes`- und `filterStatuses`-Werte, für die es im Studio keine Auswahl gibt, und das Feld wirkt erst ab App 5.0.0. Bestätigung durch Philipp offen.
3. Menüpunkt „Events“ oder „Veranstaltungen“? **Annahme: „Events“ wie im Ticket.**
4. Soll „Kein Button“ `formIntroText` wirklich entfernen oder behalten? **Annahme: entfernen** (kein Verbraucher ohne Button). Bestätigung durch Philipp offen (Korrektur Review, Carsten, 08.12.2026).
5. Frame „Ältere Version“ und Szenario „App 2.1.0 bis vor 3.0.0“: Alle Events-Felder wirken erst ab 3.1.1. Nach dem Vertrag (Entscheidung 7) zeigt die Seite für diese Variante nur den Versionshinweis und „In dieser App-Version gibt es diese Einstellungen noch nicht.“ statt schreibgeschützter Felder. Das Spec-Szenario nutzt jetzt „App 4.0.3 bis vor 5.0.0“, ein zweites Szenario zeigt den Hinweis für Varianten vor 3.1.1. **Erledigt:** Vertrag gilt, Figma angepasst am 08.12.2026.

## Umsetzungsentscheidungen

Festgehalten während der Umsetzung (Branch `feature/2189-app-events-configuration`, zuerst aufgesetzt auf `feature/2196-app-weather-configuration`, PR #2508; am 14.12.2026 auf `main` übertragen, nachdem Wetter und Orte zusammengeführt waren). „Technisch“ = Vorgabe der Umsetzung ohne fachliche Wirkung. Die Grundlagen aus `add-app-configuration-module-contract` und `add-app-weather-configuration` werden wiederverwendet; neue gemeinsame Bausteine stehen im Vertrag (Umsetzungsentscheidung 13).

1. **Basis (10.12.2026, entschieden durch @dev11heidi):** Der Branch setzt auf dem Wetter-Branch auf, weil Feldregister, Abgleich und Seitenbausteine dort entstanden und noch nicht auf `main` sind. `Closes #2189` greift erst, wenn der PR auf `main` zielt.
2. **Button ohne `buttonType` (10.12.2026, entschieden durch @dev11heidi, nach Entscheidung 10):** Die Seite zeigt „Kein Button“ mit dem Hinweis „In Apps vor 4.0.3 erscheint hier ein Button über der Liste.“ und bietet keine eigene Aktion. `buttonTitle` und `url` bleiben unverändert, bis der Redakteur einen Button wählt; andere Felder speichern ohne Sperre.
3. **„Ersetzen“ bei HTML-Bestand (10.12.2026, entschieden durch @dev11heidi, ergänzt Entscheidung 5):** „Ersetzen“ öffnet ein leeres Textfeld mit „Ersetzen abbrechen“. Der bisherige Inhalt steht schreibgeschützt darüber („Bisherige Einleitung“) und wird nie als HTML dargestellt; aus dem alten Markup wird nichts übernommen.
4. **Figma vor Spec-Wortlaut (10.12.2026, entschieden durch @dev11heidi):** Beschriftungen und Hilfetexte folgen den Figma-Frames 01–05 („App · Events“). Dadurch:
   - `limitEvents`: „Veranstaltungen pro Ladevorgang“, Hilfetext „So viele lädt die Übersicht auf einmal, weitere beim Scrollen. Ohne Angabe: 15.“ Der Hilfetext zum Startseitenbereich (Korrektur Review, Carsten, 08.12.2026) entfällt; der Hinweis „Wirkt derzeit nicht“ bei `sections.showEvents: false` bleibt. Spec angepasst. *Geändert durch Entscheidung 46.*
   - `appointmentsShowMoreButton`: Hilfetext „Ohne Angabe: „Mehr anzeigen“.“ Spec angepasst.
   - Weitere Inhalte im Kalender: Figma-Text „Im Kalender erscheinen außerdem Einträge aus „…“. Das ist in der Datei hinterlegt und lässt sich hier nicht ändern.“ Er nennt Startseitenblock und Widget nicht (Abweichung von Entscheidung 6, offene Frage im PR). *Geändert durch Entscheidung 45.*
5. **Figma-Quelle (10.12.2026, entschieden durch @dev11heidi):** Die Frames liegen als PNG-Export vor (MCP-Kontingent des View-Sitzes erschöpft). Abstände und Bausteine folgen der Wetter-Seite.
6. **Feldarten als Strategien, Register je Modul (10.12.2026, technisch):** `app-configuration-kinds.ts` beschreibt je Feldart Lese-, Wert- und Änderungsschema (`boolean`, `number`, `text`, `url`, `secret`, `choice`, `htmlText`, `readonlyList`). Die Felder stehen je Modul in `app-configuration-register-{workspace,weather,places,events}.ts`; `app-configuration-register.ts` fügt sie zusammen.
7. **Modulregeln je Plugin (10.12.2026, technisch):** `server/app-configuration-rules-{weather,events}.ts` liefern `ModuleRules` (`expand`, `rules`, `pruneOnRemove`, `derive`, `verify`); der Abgleich ruft nur die Regeln der geänderten Plugins auf. Die Wetter-Regeln wurden unverändert dorthin verschoben.
8. **Feldgruppe „Veranstaltung melden“ (10.12.2026, technisch, nach Entscheidung 9):** Die fünf Felder tragen `group: 'events.suggestion'`. Der Server weitet einen Konflikt auf alle geänderten Felder der Gruppe aus; unterschiedliche `choices` in der Gruppe ergeben `groupChoiceMismatch`, auch ohne Konflikt. Die Seite zeigt eine Zeile „Veranstaltung melden“ und setzt die Wahl auf alle Felder der Zeile.
9. **Abgeleitetes Lesefeld (10.12.2026, technisch, Vertrag Entscheidung 1):** `eventsHomeSectionHidden` berechnet `derive` aus `sections.showEvents === false`. Der Host liefert es nur mit Leserecht auf ein Feld desselben Plugins (`pickDerived`); unbekannte Namen fallen weg.
10. **Schlüssel je Auswahl (10.12.2026, technisch, nach Entscheidung 4):** „Kein Button“ entfernt auch Schlüssel mit `null` oder `""`; ein danach leeres `eventListIntro` entfernt `pruneOnRemove`. Die Kombinationsregel ist eine Funktion (`eventsSuggestionCheck`) für Server und Seite; sie läuft nur, wenn ein Button-Schlüssel geschrieben wird. Eine gespeicherte Einleitung neben einem Link entfernt die Seite erst, wenn ein Button-Schlüssel geschrieben wird, damit unberührter Bestand keine Änderung ergibt.
11. **HTML-Bestand (10.12.2026, technisch, nach Entscheidung 5):** `replaceHtml` bleibt durch die Validierung erhalten. Die Seite fragt vor jeder Auswahl, die einen HTML-Bestand entfernt („Kein Button“, „Über der Liste“, „Link öffnen“, „Festlegung entfernen“), mit „Einleitung des Formulars wird entfernt“; erst die Bestätigung setzt `replaceHtml`. Ohne Bestätigung meldet schon die Seite `htmlReplaceRequired`.
12. **Hinweis nach einem Konflikt (10.12.2026, technisch):** Lehnt der Server nach einer Konfliktentscheidung `htmlReplaceRequired` oder `buttonNeedsUrl` ab, nennt das Feld „Der Stand im Mainserver hat sich geändert. Bitte laden Sie die Seite neu und prüfen Sie „Veranstaltung melden“.“, weil der angezeigte Stand nicht mehr stimmt.
13. **Gemeinsame Seitenbausteine (10.12.2026, technisch):** Events nutzt `useModuleSave`, `ModuleFormFrame` (`-module-form.tsx`), `ModulePageShell` (`-module-page-shell.tsx`), die Feldzeilen `FormCard`, `SwitchRow`, `ValueRow`, `effectHelp`, `displayValue` (`-module-fields.tsx`) und die Prüfungen in `-module-validation.ts`. Die Wetter-Seite wurde darauf umgestellt; ihr Verhalten ist durch die bestehenden Tests abgesichert. Seitentests teilen `src/test/app-configuration-page-harness.tsx`.
14. **Zahlen (10.12.2026, technisch, nach Entscheidung 3):** Nur Ziffern, Leerzeichen am Rand werden wie bei Texten entfernt; außerhalb der Grenzen zeigt das Feld „Bitte eine ganze Zahl von {min} bis {max} eingeben.“, sendet nichts und zählt als ungespeichert. Ohne Wert steht der App-Standard als Platzhalter, nur bei voller Wirkung (Vertrag Entscheidung 7).
15. **Gemeinsame Fehlertexte (10.12.2026, technisch):** Die Adressprüfung nutzt `common.url.*` (Beispiel jetzt neutral „https://www.example.org/seite“; der Wetter-Text ändert sich dadurch leicht), Zahl- und Längenfehler `common.fieldError.*`.
16. **Rechte (10.12.2026, technisch, nach Aufgabe 0.9):** Das Plugin `events` meldet `events.appConfiguration.read` und `.update` über `definePluginPermissions` an und gibt sie allen Systemrollen des Moduls. Mandanten, die `events` schon haben, erhalten sie erst nach erneutem IAM-Baseline-Seeding (Aufgabe 5.4). Die bestehenden Inhaltsrechte des Plugins haben weiterhin keine Übersetzungen; das ist älter als dieser Branch.
17. **Navigation (10.12.2026, technisch):** Route `appModuleEvents` verlangt die Module `app` und `events` und `events.appConfiguration.read`; Dokumentationsseite `mobile-app.modules.events`. Die Brotkrumen der Modulseiten entstehen aus einer Liste (`weather`, `events`). Kachel „Events“ in der Gruppe „Inhalte“ mit Icon `IconCalendarMonth`.
18. **Reiter-Icons (10.12.2026, technisch):** `StudioDetailTabs` kennt `calendar` und `speakerphone`; „Detailansicht“ nutzt das vorhandene `basis` (Dokument-Icon wie Figma).
19. **Eigene Texte (10.12.2026, technisch, offene Frage im PR):** Alle englischen Texte, der Schreibschutz-Hinweis, die Fehlermeldungen, „Wirkt derzeit nicht“, „Bisherige Einleitung“, „Entfernen abbrechen“, der Warnhinweis für ungültigen Bestand und der Text des Bestätigungsdialogs stammen nicht aus Figma oder Spec. *Bestätigt durch Umsetzungsentscheidung 48.*
20. **Hinweis „In … anderen Versionen abweichend“ bricht um (10.12.2026, technisch, Browserprüfung):** Bei 390 px war der Button 282 px breit in einer 230 px breiten Spalte und erzeugte 2 px waagrechtes Scrollen, auf der Wetter-Seite ebenso. Der gemeinsame `VariantDifference` erlaubt jetzt Umbruch (`h-auto max-w-full whitespace-normal text-left`, Muster wie in `-account-privacy-action-cards.tsx`). Das gilt für alle Modulseiten.
21. **Unlesbare Werte der Button-Gruppe (10.12.2026, technisch, nach Vertrag „`unsupported` bleibt schreibgeschützt“ und Entscheidung 10; Review):** Ist neben `buttonType` auch `buttonTitle`, `url` oder `formIntroText` `unsupported` (z. B. `url: 42`), ist die ganze Button-Gruppe schreibgeschützt mit „Unbekannte Einstellung in der Datei.“; der Hinweistext bleibt bearbeitbar. „Kein Button“ entfernt einen solchen Wert nicht: Der Abgleich prüft auch die Felder, die eine Modulregel hinzufügt, und antwortet `unsupported`. Ein unbekannter `buttonType` erscheint in der Auswahl als „Unbekannte Einstellung“ statt „Kein Button“; eine gespeicherte Einleitung bleibt sichtbar. `buttonType: ""` zählt beim Aufräumen von `eventListIntro` nicht als leer (Entscheidung 7). Offene Frage im PR: Bestätigung durch Carsten. *Bestätigt durch Umsetzungsentscheidung 48.*
22. **Nur gezeigte Felder werden geprüft (10.12.2026, technisch, nach Entscheidung 4; Review):** Fehler in Beschriftung, Link oder Einleitung zählen nur, wenn die gewählte Variante das Feld zeigt und speichert. Ein verborgenes Feld sperrt das Speichern nicht mehr.
23. **„Ersetzen“ und Entfernen (10.12.2026, technisch, nach Entscheidung 4 und 5; Review):** Auch bei geöffnetem „Ersetzen“ fragt die Seite vor dem Entfernen eines HTML-Bestands („Einleitung des Formulars wird entfernt“). Ein leeres „Ersetzen“ entfernt nichts, sondern zeigt „Bitte einen Text eingeben oder „Ersetzen abbrechen“ wählen.“ und zählt als ungespeichert. Eine gespeicherte Einleitung ohne Text (`""`, `<p> </p>`) gilt als leer, das Laden ändert also nichts. Fällt eine einfache Einleitung durch die Wahl „Link öffnen“ weg, zeigt die Seite wie beim HTML-Bestand „Wird beim Speichern entfernt“.
24. **Hinweistext nie leer (10.12.2026, technisch, nach Entscheidung 7; Review):** Nur Leerzeichen im Hinweis über der Liste gelten als leer und entfernen den Schlüssel; der Server lehnt `""` und Text nur aus Leerzeichen ab. Sonst bleibt der Text, wie eingegeben (keine Kürzung am Rand).
25. **Hinweis für ältere Apps (10.12.2026, technisch, nach Anforderung „Hinweis zum Button in älteren Apps“; Review):** Der Hinweis „In Apps vor 4.0.3 …“ steht bei jeder Variante, die vor 4.0.3 beginnt, auch wenn sie vor 4.0.3 endet und die Gruppe schreibgeschützt ist.
26. **Neuladen nach Konflikt (10.12.2026, technisch, Präzisierung von Entscheidung 12; Review):** Nach einem beantworteten Konflikt führt jeder Regelfehler des Servers zum Hinweis „Bitte laden Sie die Seite neu …“, weil der Server dann einen Stand prüft, den die Seite nicht zeigt.
27. **Adressen mit exaktem Host (10.12.2026, technisch, nach Wetter-Entscheidung 30; Review):** `httpsUrl` (Wetter und Events) speichert eine Adresse nur, wenn der URL-Parser den Host so liest, wie er eingegeben wurde. Abgelehnt werden zusätzliche Schrägstriche, `@`, `%`, unsichtbare Zeichen (weiches Trennzeichen, Null-Breite-Leerzeichen), Vollbreite-Zeichen, verkürzte oder hexadezimale IP-Adressen; ein überflüssiger Standardport galt zunächst ebenfalls als ungültig (geändert durch Entscheidung 37). Domains mit Umlauten (`münchen.de`) bleiben erlaubt. Eigene Meldung „Die Domain der Adresse ist ungültig …“ (offene Frage im PR). *Bestätigt durch Umsetzungsentscheidung 48.*
28. **Konfliktzeile einer Gruppe (10.12.2026, technisch; Review):** Die Zeile „Veranstaltung melden“ nennt jeden Wert mit seinem Feld („Beschriftung des Buttons: …; Hinweis über der Liste (optional): …“), weil „Stand im Mainserver“ alle Änderungen der Gruppe verwirft.
29. **Fokus und Vorlesen (10.12.2026, technisch, WCAG 2.4.3 und 1.3.1; Review):** Nach „Festlegung entfernen“, „Ersetzen“, „Ersetzen abbrechen“, „Entfernen abbrechen“ und der Bestätigung bleibt der Fokus im Feld. Plakette (seit Entscheidung 32 nur noch „Leer in der Datei“ oder „nicht unterstützt“) und Einheit gehören zur Beschreibung des Eingabefelds. Ein HTML-Bestand ist schreibgeschützt (`readOnly`), aber per Tastatur erreichbar und lesbar.
30. **Kleinere Korrekturen (10.12.2026, technisch; Review):** Anführungszeichen der Kalenderquellen kommen aus den Übersetzungen (`sourceItem`), nicht aus dem Code. Das Reiter-Icon „Liste und Kalender“ ist der Kalender mit Tagen wie in Figma. Ein Abgleich, der nach Rückgängigmachen aller Änderungen verborgen ist, wird verworfen und kommt bei einer neuen Änderung nicht zurück.
31. **Nicht umgesetzt (10.12.2026, technisch; Review):** Pfeiltasten auf der geschlossenen Button-Auswahl öffnen in manchen Browsern sofort die Rückfrage beim HTML-Bestand; das ist das Verhalten der nativen Auswahl, „Abbrechen“ stellt die alte Wahl wieder her. Ein dritter Modul-Plugin trägt sich weiterhin in wenige gemeinsame Verzeichnisse ein (Register, Modulregeln, Kacheln, Routen); ein Deskriptor je Plugin ist ein Folgevorschlag. Einfache Einleitungen mit Zeilenumbrüchen ohne `<p>` zeigt das Studio auf zwei Zeilen, die App auf einer; nach einer Änderung werden daraus zwei Absätze (offene Frage im PR). *Bestätigt durch Umsetzungsentscheidung 48.*
32. **Kein Badge „Nicht festgelegt“ (14.12.2026, Carsten im Kommentar zu #2189 und Spec #2553; Umfang entschieden durch @dev11heidi):** Fehlt ein Wert, zeigt das Feld, was die App dann macht (Schalter in dieser Stellung, Zahl- oder Textfeld leer mit dem App-Standard als Platzhalter), und der Hilfetext nennt es („Ohne Angabe gilt: …“). Die Sätze „Noch nicht festgelegt.“ und „Erst das Umschalten legt den Wert fest.“ entfallen. In Konflikt und Versionsvergleich heißt ein fehlender Wert „ohne Angabe“. Unverändert: Zustand `missing`, kein Write beim Laden, „Festlegung entfernen“ nur bei gesetzten Werten, „Leer in der Datei“ bei `null`, Badge „nicht unterstützt“. Weil die Feldzeilen gemeinsam sind, gilt das in diesem PR auch für Wetter und Orte (#2554, Aufgaben Wetter 3.9 und Orte 4.6 aus #2553).
33. **Auf `main` übertragen (14.12.2026, technisch):** Orte (#2519) hatte eine eigene, kleinere Fassung der gemeinsamen Seitenbausteine angelegt. Zusammengeführt gilt: Die Seitenschale leitet die Felder einer Seite aus dem Register ab (`moduleFields`, Plugin = Modul), statt sie übergeben zu bekommen; `ModuleFormFrame` rendert seinen Inhalt über `children(lock)`, mit Reiterleiste (Wetter, Events) oder ohne (Orte); ein verworfener Abgleich übernimmt den Stand im Mainserver (Wetter-Entscheidung 35). Aus dieser Änderung bleiben Feldgruppen im Konflikt, `reviewed` und die Wertzeilen. Der Schalter behält `fallback` (Orte: an ohne Angabe); `nullState` entfällt mit dem Badge.
34. **Figma-Abgleich (14.12.2026, Export entschieden durch @dev11heidi):** Neue Exporte aller sechs Frames. 03 und 04 sind unverändert; 01, 02, 05 und 06 ändern nur das Badge und die Schalter-Hilfe (Entscheidung 32). Die Seite zeigt sie so.
35. **Plugin-Version (14.12.2026, technisch):** `plugin-events` 0.0.3, weil `main` 0.0.2 bereits für die Kartenkorrektur verwendet hat. Nach dem Abgleich mit `main` (0.0.5) erhöht sich die Version auf 0.0.6.
36. **Ziel ohne Link ist ungespeichert (14.12.2026, technisch, Browserprüfung):** Wechselt „Unten, schwebend“ von „Formular in der App“ auf „Link öffnen“, solange noch kein Link eingegeben ist, zählt die Wahl als ungespeicherte Eingabe: Die Statuszeile sagt „Ungespeicherte Änderungen · Speichern erst nach Korrektur …“ statt „Alle Änderungen gespeichert“, der Versionswähler ist gesperrt und Verlassen fragt nach. Eine gespeicherte einfache Einleitung zeigt sofort „Wird beim Speichern entfernt“. Vorher galt das erst, wenn ein gültiger Link eingegeben war, weil das Ziel kein eigener Schlüssel ist.
37. **Port zählt nicht zum Host (14.12.2026, technisch, Code-Review):** Die Prüfung aus Entscheidung 27 vergleicht nur noch den Hostnamen. `https://beispiel.de:443/…` und `https://beispiel.de:08443/…` sind erlaubt und werden wie eingegeben gespeichert; ein ungültiger Port (z. B. `:99999`) bleibt abgelehnt. Grund: Ein Port ist für die Täuschungsfälle der Regel (`@`, `%`, unsichtbare Zeichen, verkürzte IP-Adressen, zusätzliche Schrägstriche) bedeutungslos, und auf `main` nahm Wetter `:443` bisher an.
38. **Bestand mit Leerzeichen am Rand bleibt unverändert (14.12.2026, technisch, Code-Review):** Steht eine Beschriftung, der Text des Buttons für weitere Termine oder der Link in der Datei mit Leerzeichen am Rand, zählt das nicht als Änderung: Die Seite öffnet ohne ungespeicherte Änderungen, der Wert wird beim Speichern anderer Felder nicht umgeschrieben, und ein HTML-Bestand daneben verlangt kein „Ersetzen“. Erst eine echte Textänderung wird getrimmt gespeichert (wie die Wetter-Korrektur auf `main` für die Messdienst-Adresse).
39. **Lange einfache Einleitung im Bestand blockiert nicht (14.12.2026, technisch, PR-Review #2559):** Eine gespeicherte einfache Einleitung über 1000 Zeichen wird wie die anderen Texte erst geprüft, wenn sie geändert wird (Entscheidung 10). Vorher galt sie beim Laden als geändert, zeigte den Längenfehler und sperrte das Speichern anderer Felder. Eine Ersetzung eines HTML-Bestands wird weiter immer geprüft.
40. **Schalter zurück in der Ausgangsstellung ist keine Änderung (14.12.2026, entschieden durch @dev11heidi; PR-Review #2559):** Wie bei Orte: Wird ein Schalter ohne gespeicherten Wert (oder mit `null`) ein- und wieder ausgeschaltet, gibt es keine Änderung, kein „ungespeichert“, keine Sperre des Versionswählers und keinen Write; der Schlüssel bleibt fehlend. Gilt für Events (`calendarToggle`, `subList`) und Wetter (`showAlerts`) und ersetzt Wetter-Entscheidung 39 („hat „Aus“ festgelegt“). Grund: Ohne Badge „Nicht festgelegt“ sah die Seite unverändert aus, meldete aber ungespeicherte Änderungen.
41. **Hostnamen nur aus Buchstaben, Ziffern und Bindestrichen (14.12.2026, technisch, PR-Review #2559):** Die Prüfung aus Entscheidung 27 lässt in ASCII-Teilen nur Buchstaben, Ziffern und Bindestriche zu (dazu eine IPv6-Adresse in Klammern). Teile mit Umlauten dürfen sich unter NFKC nicht ändern, so werden Doppelgänger wie ein Vollbreiten-„ｍ“ abgelehnt; `münchen.de` und `xn--…` bleiben erlaubt. Zeichen wie `"` oder `_` im Host werden abgelehnt.
42. **Button-Schlüssel auch serverseitig gemeinsam gesperrt (14.12.2026, technisch, PR-Review #2559):** Ist einer der Werte `buttonType`, `buttonTitle`, `url` oder `formIntroText` nicht lesbar, beantwortet der Server jede Änderung an einem von ihnen mit `unsupported` (Modulregel `lockedTogether`), wie die Seite sie sperrt (Entscheidung 21). Der Hinweistext über der Liste bleibt änderbar.
43. **Fehlermeldung nennt die sichtbare Aktion (14.12.2026, technisch, PR-Review #2559):** Verlangt ein HTML-Bestand eine Entscheidung, während nicht „Formular in der App“ gewählt ist, lautet die Meldung „Die Einleitung enthält HTML. Bitte zuerst „Festlegung entfernen“ wählen.“, denn „Ersetzen“ gibt es dort nicht (eigener Text, offene Frage im PR). Die Meldung ist mit dem schreibgeschützten Feld über `aria-describedby` verbunden. *Bestätigt durch Umsetzungsentscheidung 48.*
44. **Bestehende Mandanten bekommen die Rechte beim Rollout automatisch (14.12.2026, technisch, PR-Review #2559):** Der Bootstrap-Reconcile jedes Promotes legt fehlende Rechte zugewiesener Module samt `system_admin`-Grants an (kanonischer Studio-Rollout). Aufgabe 5.4 nennt deshalb keinen manuellen Schritt, sondern die Evidenz (`instance_permission_catalog_reconciled`); nur lokal ohne Promote ist das IAM-Baseline-Seeding nötig.
45. **Hinweis zu den Kalenderquellen nennt alle Wirkorte (15.12.2026, entschieden durch Carsten im PR #2559 am 14.12.2026; ersetzt die Abweichung in Umsetzungsentscheidung 4):** Der Hinweis lautet „In Liste und Kalender, im Bereich „Veranstaltungen“ auf der Startseite und im Veranstaltungs-Widget erscheinen außerdem Einträge aus „…“. Das ist in der Datei hinterlegt und lässt sich hier nicht ändern.“ und folgt damit Entwurfsentscheidung 6 (Abschnitt „Entscheidungen“). Titel „Weitere Inhalte im Kalender“ bleibt wie in Figma. Spec-Anforderung „Weitere Inhalte im Kalender nur anzeigen“ ergänzt.
46. **Hilfetext `limitEvents` nennt wieder den Startseitenbereich (15.12.2026, entschieden durch Carsten im PR #2559 am 14.12.2026; ändert Umsetzungsentscheidung 4):** „So viele lädt die Übersicht auf einmal, weitere beim Scrollen. Gilt nur für die Liste, die über den Bereich „Veranstaltungen“ auf der Startseite geöffnet wird. Ohne Angabe: 15.“ Der Figma-Text bleibt vorne, der zweite Satz übernimmt den Spec-Text der Korrektur vom 08.12.2026. Der Hinweis „Wirkt derzeit nicht“ bei `sections.showEvents: false` bleibt. Spec-Anforderung „Seitengröße der Liste mit eingeschränkter Wirkung“ angepasst.
47. **Sie-Form in allen Texten der App-Konfiguration (15.12.2026, entschieden durch Carsten im PR #2559 am 14.12.2026):** Die acht Texte in Du-Form aus `app-configuration.resources.ts` (DE) stehen jetzt in der Sie-Form, darunter „Prüfen Sie die aktuelle Fassung vor einem erneuten Speichern.“ nach einer unbestätigten Speicherung. Betroffen sind auch die Seite App-Konfiguration (Ladefehler, Abgleich, Zeilenzahl) und die Dialoge zu Varianten (Version, Dateiliste). Die englischen Texte bleiben unverändert. Texte anderer Plugins in Du-Form (z. B. statische Seiten, SSF, Cockpit Cards, App-Übersetzungen) gehören nicht zur App-Konfiguration und bleiben außerhalb dieses PR.
48. **Antworten ohne Änderung (15.12.2026, entschieden durch Carsten im PR #2559 am 14.12.2026):** Bestätigt wie umgesetzt:
    - „Festlegung entfernen“ beim Hinweistext über der Liste, wie bei allen Feldern (Wetter, Entscheidung 14), auch wenn Figma 03 ihn nicht zeigt.
    - Unlesbare Werte der Button-Gruppe sperren die ganze Gruppe (Entscheidungen 21 und 42).
    - Ein geleertes Feld mit gespeichertem `null` entfernt den Schlüssel; die Seite schreibt nie `null` (Entscheidung 3).
    - Englische Texte, die eigenen deutschen Texte (Entscheidung 19), Zeilenumbrüche in einfachen Einleitungen (Entscheidung 31) und „Die Einleitung enthält HTML. Bitte zuerst „Festlegung entfernen“ wählen.“ (Entscheidung 43) bleiben.
    - Eine datengetriebene Modulliste (Deskriptor je Plugin, Entscheidung 31) kommt nicht jetzt.
    - Abnahme und Prüfung mit echtem Screenreader finden auf Dev statt (Aufgaben 5.2 und 5.3).
    - Der Hydration-Fehler im `HomeAuthErrorBanner` auf der Startseite ist älter als dieser PR und bekommt ein eigenes Ticket.
49. **Leerer Link im Bestand blockiert nicht (15.12.2026, technisch, PR-Review #2559):** Steht bei „Unten, schwebend“ ein Link nur aus Leerzeichen in der Datei, wählt die Seite „Link öffnen“. Die Pflichtprüfung „Bitte einen Link angeben.“ läuft nur noch, wenn Button, Ziel oder Link geändert wurden, wie bei anderem ungültigem Bestand (Entwurfsentscheidung 10). Vorher sperrte sie das Speichern anderer Felder, etwa der Punkte pro Tag, obwohl der Server diese Änderung annimmt. Eine reine Änderung der Beschriftung prüft den Link ebenfalls nicht. Die Prüfung gilt jetzt für jede Auswahl mit Link, also auch beim Wechsel von „Unten, schwebend“ auf „Über der Liste“; vorher ließ sich so ein Button über der Liste mit leerem Link speichern (Code-Review). Ein Eingabefeld für Adressen zeigt Leerzeichen am Rand nicht an; der leere Link erscheint deshalb als leeres Feld mit dem Warnhinweis zum Bestand.
