# Technischer Entwurf: Events

## Belegter Bestand

Quellenprüfung vom 01.12.2026 ohne Laufzeitabnahme: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`).

| Pfad | Verbraucher | Wirkung | Ohne Angabe (im App-Code) | Einstufung |
| --- | --- | --- | --- | --- |
| `settings.calendarToggle` | `EventRecords.js` Z. 77, 352 | Umschalter „Liste / Kalender“ über der Veranstaltungsliste | aus | editierbar |
| `settings.eventCalendar.subList` | `Calendar.tsx` Z. 76, 428 | Termine des gewählten Tages direkt unter dem Kalender statt eigener Liste | aus | editierbar |
| `settings.eventCalendar.dotCount` | `Calendar.tsx` Z. 76, 242 | höchstens so viele Punkte je Tag | 5 (`consts.js` Z. 120) | editierbar |
| `settings.eventCalendar.genericItemEventSources[*]` | `EventRecords.js` Z. 78, `HomeSection.tsx` Z. 58 | weitere Inhaltstypen im Kalender | keine | erhalten, wird angezeigt |
| `sections.limitEvents` | `HomeScreen.js` Z. 255, 129 | Seitengröße der Übersicht | 15 | editierbar |
| `settings.eventDetail.numToRender` | `EventRecord.js` Z. 57 → `OpeningTimesCard.js` Z. 214 | Termine, die eine Veranstaltung zuerst zeigt | 15 | editierbar |
| `settings.eventDetail.appointmentsShowMoreButton` | `OpeningTimesCard.js` Z. 211, 270 | Text des Buttons für weitere Termine | „Mehr anzeigen“ | editierbar |
| `sections.eventListIntro.introText` | `EventRecords.js` Z. 360 | Hinweistext über der Liste | – | editierbar |
| `sections.eventListIntro.buttonType` | `EventRecords.js` Z. 366, 419; `consts.js` Z. 123 | `top` = über der Liste, `bottom-floating` = unten schwebend | kein Button | editierbar |
| `sections.eventListIntro.buttonTitle` | `EventRecords.js` Z. 367, 421 | Beschriftung | – | editierbar |
| `sections.eventListIntro.url` | `EventRecords.js` Z. 313–323 | Ziel; ohne URL öffnet „unten schwebend“ das Meldeformular der App, „über der Liste“ erscheint nur mit URL | – | editierbar |
| `sections.eventListIntro.formIntroText` | `EventSuggestionScreen.tsx` Z. 50, 123 | Einleitung im Meldeformular, als HTML gerendert | – | editierbar (Text) |
| `sections.showEvents`, `.headlineEvents`, `.buttonEvents` | `HomeScreen.js` | Block auf der Startseite | an / Texte | erhalten (Startseite) |
| `sections.eventDetailTitle` | kein Verbraucher | – | – | erhalten |

## Gestaltungsvorlage (verbindlich)

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Events“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=410-2

| Frame | Inhalt |
| --- | --- |
| 01 · Liste und Kalender | Zwei Schalter (einer „Nicht festgelegt“, einer gesetzt), zwei Zahlen (eine mit „Festlegung entfernen“), Hinweis auf weitere Inhalte im Kalender |
| 02 · Detailansicht | Zahl „Termine zuerst anzeigen“, Text des Buttons für weitere Termine |
| 03 · Veranstaltung melden · Link | Hinweistext, Button „Über der Liste“, Beschriftung, Ziel „Link öffnen“ mit Link |
| 04 · Veranstaltung melden · Formular | Button „Unten, schwebend“, Ziel „Formular in der App“ mit Einleitung |
| 06 · Smartphone | Auswahlfeld „Event-Bereiche“ statt Reitern (wie im Live-Studio, z. B. Abfallkalender „Abfallmanagement-Bereiche“), darunter „Liste und Kalender“ |
| 06 · Ältere Version | „App 2.1.0 bis vor 3.0.0“ gewählt: gelber Hinweis mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Kasten, Felder schreibgeschützt, keine Aktionen und kein Speichern |

Ohne Schreibrecht und Konflikt wie „App · Orte“ (03) und „App · Wetter“ (04).

## Entscheidungen

1. **Muster wie Wetter, Orte und Nachrichten**: Feldregister, Rechte des Plugins `events`: `events.appConfiguration.read` zum Lesen, zusätzlich `events.appConfiguration.update` zum Speichern (Review Daniel, #2418/#2423; Action-Namen vor Umsetzung festlegen), Tabs mit `TabPanel`, alles untereinander, ein Speichern für alle Tabs, Versionswähler im Seitenkopf mit Hinweis zur gewählten Version, kein Write ohne Änderung.
2. **Einheitliche Feldzeile (gilt für alle Modulseiten).** Jede Einstellung besteht aus Beschriftung, Feld und Hilfetext. Fehlt der Wert in der Datei, verhält sich die App so, wie es in ihrem Code festgelegt ist (siehe Tabelle „Belegter Bestand“); das Studio kennt diese Werte aus der Spec, sie stehen in keiner Datei. Die Seite zeigt dann das Badge „Nicht festgelegt“ neben der Beschriftung, das Feld zeigt dieses Verhalten und der Hilfetext nennt es, z. B. „Noch nicht festgelegt. Die App zeigt den Status dann an.“ Schalter haben keinen Zurücksetzen-Button, man schaltet einfach um. Bei Auswahl-, Zahl- und Textfeldern mit gesetztem Wert steht darunter der tertiäre Button „Festlegung entfernen“; er entfernt den Schlüssel. Zahlenfelder sind einheitlich schmal (480 px inkl. Einheit). Schalter mit fehlendem Wert stehen auf „aus“, so verhält sich die App ohne Angabe. **Nur nutzbare Aktionen** (Call 03.12.2026): Buttons erscheinen nur, wenn sie gerade nutzbar sind; Felder ohne Schreibrecht oder in gesperrter Version bleiben sichtbar und ausgegraut (wie `add-app-weather-configuration`, Entscheidung 15).
3. **Zahlen:** `dotCount` 1–10, `limitEvents` 1–50, `numToRender` 1–50. Leer = „Nicht festgelegt“.
4. **„Veranstaltung melden“ als geführte Auswahl statt roher Felder:**
   - Button: „Kein Button“ / „Über der Liste“ (`top`) / „Unten, schwebend“ (`bottom-floating`). „Kein Button“ entfernt `buttonType`.
   - Ziel: „Link öffnen“ (`url`, https-Pflicht) / „Formular in der App“ (`url` entfernt). „Formular in der App“ ist nur bei „Unten, schwebend“ wählbar, weil die App den Button über der Liste nur mit Link zeigt.
   - Beschriftung ist Pflicht, sobald ein Button gewählt ist.
   - Beim Wechsel des Ziels bleiben die Werte des anderen Ziels bis zum Speichern im Formular erhalten; gespeichert wird nur das gewählte Ziel.
5. **`formIntroText` als Text.** Die Studio-Eingabe ist einfacher Text; Absätze werden als `<p>` gespeichert. Enthält der Bestand anderes HTML, zeigt das Studio den Text schreibgeschützt mit „Ersetzen“; er bleibt erhalten, bis jemand ersetzt.
6. **Weitere Inhalte im Kalender** (`genericItemEventSources`) werden als Info-Hinweis mit den Inhaltstypen angezeigt und nicht verändert.
7. **Leeres `eventListIntro`-Objekt vermeiden.** Werden alle Teilwerte entfernt, entfernt der Abgleich `sections.eventListIntro` ganz (die App zeigt sonst eine leere Trennlinie).
8. **Formular auf Weiß (Call 03.12.2026).** Unter den Reitern liegt die graue Fläche (`TabPanel`), darin eine weiße Karte (`Card`) mit Titel, Beschreibung und allen Feldern, wie im Live-Studio beim Abfallkalender. Titel und Beschreibung stehen nur in der Karte, nicht zusätzlich auf der grauen Fläche.

## Vertragsänderungen in `packages/sva-mainserver/src/app-configuration.ts`

```ts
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
eventsSuggestionUrl: stringField,         // Save: https
eventsSuggestionFormIntro: stringField,   // Lesen: HTML-Bestand → Flag `html: true`
eventsCalendarSources: readonlyListField, // nur Anzeige: genericType je Quelle
```

Save-Schema prüft die Kombinationen aus Entscheidung 4 (z. B. `top` ohne `url` → Fehler).

## Abgleich in `app-configuration-reconciliation.ts`

- `paths` je Feld wie in der Tabelle; `eventsCalendarSources` ist nur lesend.
- `modify` legt `settings.eventCalendar`, `settings.eventDetail` und `sections.eventListIntro` bei Bedarf an; `null` entfernt nur den Blatt-Schlüssel, ein dadurch leeres `eventListIntro` wird entfernt (Entscheidung 7).
- Unbekannte Nachbarn in `eventCalendar`, `eventDetail`, `eventListIntro` und `genericItemEventSources` bleiben byte-gleich.

## Oberfläche

Detailseite `/app-configuration/modules/events`, Formular `-events-form.tsx`.

1. Breadcrumb, Titel „Events“ (ohne Schreibrecht „Events ansehen“), Beschreibung, darunter Versionswähler „App-Version“ und Hinweis zur gewählten Version.
2. Tabs **Liste und Kalender**, **Detailansicht**, **Veranstaltung melden**; ungespeicherte Änderungen bleiben beim Tabwechsel erhalten; ein Tab mit Fehler zeigt das beim Speichern an der Tab-Beschriftung.
3. Inhalte je Tab laut Figma, untereinander.
4. Speicherleiste wie Wetter.

Texte unter `interfaces.appConfiguration.events.*` in DE und EN.

## Risiken / Trade-offs

- `formIntroText` als HTML im Bestand kann im Studio nur ersetzt, nicht bearbeitet werden. Das schützt vor kaputtem HTML, ist aber weniger bequem.
- Der Name „Events“ im Studio, „Veranstaltungen“ in der App: Die Seite nutzt in Texten „Veranstaltungen“, der Menüpunkt bleibt „Events“ wie im Ticket.

## Offene Fragen (Umsetzung startet mit den markierten Annahmen)

1. Plugin: Entschieden (Daniel, Review #2418/#2423) – Seite unter App › Module, Rechte über das Plugin `events`, Schreiben über den gemeinsamen Abgleich.
2. `genericItemEventSources` hier bearbeiten? **Annahme: nur anzeigen.**
3. Menüpunkt „Events“ oder „Veranstaltungen“? **Annahme: „Events“ wie im Ticket.**
