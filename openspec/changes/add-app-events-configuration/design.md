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

**Wirkung von `limitEvents` (Korrektur Review, Carsten, 08.12.2026).** Der Wert wirkt nur, wenn die Liste über den Startseitenblock geöffnet wird (`HomeScreen.js` Z. 128 übergibt `limit` an `EVENT_RECORDS_INDEX`). Menüpunkt, Kachel oder Widget öffnen die Liste mit eigenen Parametern. Bei `sections.showEvents: false` gibt es den Block nicht, der Wert wirkt dann gar nicht. Hilfetext: „Gilt für die Liste, die über den Bereich ‚Veranstaltungen‘ auf der Startseite geöffnet wird.“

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
2. **Einheitliche Feldzeile (gilt für alle Modulseiten).** Jede Einstellung besteht aus Beschriftung, Feld und Hilfetext. Fehlt der Wert in der Datei, verhält sich die App so, wie es in ihrem Code festgelegt ist (siehe Tabelle „Belegter Bestand“); das Studio kennt diese Werte aus der Spec, sie stehen in keiner Datei. Das Feld zeigt dann dieses Verhalten und der Hilfetext nennt es. Ein Badge oder Hinweis „nicht festgelegt“ gibt es nicht; ob ein Wert fehlt, unterscheidet nur die Programmierung (Carsten, 14.12.2026). Schalter haben keinen Zurücksetzen-Button, man schaltet einfach um. Bei Auswahl-, Zahl- und Textfeldern mit gesetztem Wert steht darunter der tertiäre Button „Festlegung entfernen“; er entfernt den Schlüssel. Das gilt auch für Textfelder mit App-Standard: `appointmentsShowMoreButton` zeigt ohne Wert ein leeres Feld und den Hilfetext „Die App zeigt dann ‚Mehr anzeigen‘.“ (Korrektur Review, Carsten, 08.12.2026). Zahlenfelder sind einheitlich schmal (480 px inkl. Einheit). Schalter mit fehlendem Wert stehen auf „aus“, so verhält sich die App ohne Angabe. **Nur nutzbare Aktionen** (Call 03.12.2026): Buttons erscheinen nur, wenn sie gerade nutzbar sind; Felder ohne Schreibrecht oder in gesperrter Version bleiben sichtbar und ausgegraut (wie `add-app-weather-configuration`, Entscheidung 15).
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
