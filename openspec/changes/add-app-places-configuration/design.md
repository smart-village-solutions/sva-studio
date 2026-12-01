# Technischer Entwurf: Öffnungszeiten der Orte

## Belegter Bestand

Quellenprüfung vom 30.11.2026 ohne Laufzeitabnahme: Studio `main` (`47f7c2a90`), App `smart-village-app-app` `master` (`4adebd72`).

| Pfad | Verbraucher | Wirkung | Ohne Angabe (im App-Code) |
| --- | --- | --- | --- |
| `globalSettings.settings.showOpeningTimes` | `PointOfInterest.tsx` (Z. 71) → `InfoCard` → `OpenStatus` | Status „Geöffnet / Geschlossen“ in der Karte „Übersicht“ der Ortsansicht. Die Liste der Öffnungszeiten weiter unten ist davon nicht betroffen und immer sichtbar. | an (`= true`) |
| `globalSettings.settings.openingTimes.groupByWeekday` | `openingTimesSettings.js` → `PointOfInterest.tsx` (Z. 72, 328) → `OpeningTimesCard` (`groupRecurringWeekdays`) | Wochentage mit gleichen Zeiten werden zu einer Zeile zusammengefasst. | an (`!== false`) |

Ticket-Einstufung: `showOpeningTimes` BESTAND, `groupByWeekday` PRÜFEN. Beide sind durch den App-Code bestätigt und damit editierbar.

Achtung Namensgebung: `showOpeningTimes` steuert nur den Öffnungsstatus, nicht die Öffnungszeiten. Die Beschriftung im Studio nennt deshalb die tatsächliche Wirkung.

Nicht aufgenommen: `settings.showDistanceDirection.poi` (Karte „Entfernung und Richtung“ in der Ortsansicht, `PointOfInterest.tsx` Z. 292). Steht in keinem Ticket; Zuordnung offen.

## Gestaltungsvorlage (verbindlich)

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Orte“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=369-2

| Frame | Inhalt |
| --- | --- |
| 01 · Orte verwalten | Beide Werte gesetzt (Status an, Zusammenfassen aus) |
| 02 · Nicht festgelegt | Beide Werte fehlen: Schalter eingeschaltet (so verhält sich die App ohne Angabe), Badge „Nicht festgelegt“ und Hinweis |
| 03 · Ohne Schreibrecht | „Orte ansehen“, Hinweis „Nur lesen“, Schalter schreibgeschützt |
| 04 · Ältere Version – schreibgeschützt | „App 2.1.0 bis vor 3.0.0“ gewählt: Hinweis „Ältere Version“, „Diese Version bearbeiten“, „Zur neuesten Version wechseln“ (aus `add-app-version-selection`) |

Konflikt beim Speichern folgt Frame 04 der Seite „App · Wetter“. Smartphone wie Wetter 06, ohne Auswahlfeld (nur ein Bereich). Modul-Übersicht: Frame 00 der Seite „App · Wetter“ (Kachel „Orte“, Icon `map-pin`).

## Entscheidungen

1. **Gleiches Muster wie Wetter** (`add-app-weather-configuration`, Entscheidungen 1–7 und 12): bestehendes Feldregister und bestehende Verträge, Rechte `application-workspace.settings.read` / `.update`, Detailseite hinter „App“ › „Module“, Optionszeilen ohne eigenen Kasten, ein gemeinsames Speichern, Versionswähler im Seitenkopf aus `add-app-version-selection`, kein Write ohne Änderung.
2. **Nicht festgelegt heißt hier „an“.** Fehlt ein Wert, steht der Schalter eingeschaltet, daneben das Badge „Nicht festgelegt“, und die Beschreibung sagt, was die App dann macht (im App-Code festgelegt, siehe Tabelle). Erst Ein- oder Ausschalten schreibt den Wert. Einen Zurücksetzen-Button gibt es beim Schalter nicht.
3. **Beschriftung nach Wirkung:**
   - „Status „Geöffnet / Geschlossen“ anzeigen“ – „Zeigt in der Ortsansicht, ob der Ort gerade geöffnet ist. Die Öffnungszeiten selbst bleiben immer sichtbar.“
   - „Gleiche Öffnungszeiten zusammenfassen“ – „Fasst Wochentage mit gleichen Zeiten zu einer Zeile zusammen, z. B. „Mo–Fr 9:00–17:00“. Ausgeschaltet steht jeder Tag einzeln.“
4. **Kein Hinweis auf eine Schnittstelle:** Orte kommen aus dem Mainserver selbst.
5. **Ein Bereich ohne Reiter.** Die Seite hat nur „Öffnungszeiten“; sie steht als `TabPanel` ohne Reiterleiste, damit sie aussieht wie die übrigen Modulseiten. Ein einzelner Reiter wäre ohne Nutzen.
6. **Einheitliche Feldzeile (gilt für alle Modulseiten).** Jede Einstellung besteht aus Beschriftung, Feld und Hilfetext. Fehlt der Wert in der Datei, verhält sich die App so, wie es in ihrem Code festgelegt ist (siehe Tabelle „Belegter Bestand“); das Studio kennt diese Werte aus der Spec, sie stehen in keiner Datei. Die Seite zeigt dann das Badge „Nicht festgelegt“ neben der Beschriftung, das Feld zeigt dieses Verhalten und der Hilfetext nennt es, z. B. „Noch nicht festgelegt. Die App zeigt den Status dann an.“ Schalter haben keinen Zurücksetzen-Button, man schaltet einfach um. Bei Auswahl-, Zahl- und Textfeldern mit gesetztem Wert steht darunter der tertiäre Button „Festlegung entfernen“; er entfernt den Schlüssel. Zahlenfelder sind einheitlich schmal (480 px inkl. Einheit).

## Vertragsänderungen in `packages/sva-mainserver/src/app-configuration.ts`

```ts
// appConfigurationFieldsSchema ergänzen:
placesOpenStatus: booleanField,
placesGroupOpeningTimes: booleanField,

// appConfigurationSaveSchema.changes ergänzen:
placesOpenStatus: z.boolean().nullable().optional(),
placesGroupOpeningTimes: z.boolean().nullable().optional(),

// appConfigurationSaveSchema.choices ergänzen (gleiche enum wie bestehend):
placesOpenStatus, placesGroupOpeningTimes
```

## Abgleich in `app-configuration-reconciliation.ts`

- `paths` ergänzen:
  - `placesOpenStatus: ['settings', 'showOpeningTimes']`
  - `placesGroupOpeningTimes: ['settings', 'openingTimes', 'groupByWeekday']`
- `readAppConfigurationFields`: beide wie `alternativeLocation` (Boolean, sonst `unsupported`).
- `settings.openingTimes`, das kein Objekt ist, ergibt `unsupported`; keine Konvertierung.
- `modify` legt `settings.openingTimes` bei Bedarf an; `null` entfernt nur den Blatt-Schlüssel.
- Keine Sonderregeln; Konflikte wie bei den bestehenden Boolean-Feldern.

## Oberfläche

Detailseite `/app-configuration/modules/places` mit Formular `apps/sva-studio-react/src/routes/app-configuration/-places-form.tsx` (technisch wie `-weather-form.tsx`).

1. Breadcrumb „Anwendungen / App / Module“, `StudioPageTitle` „Orte“ (ohne Schreibrecht: „Orte ansehen“) mit Hilfe-Symbol, Beschreibung „Legt fest, wie die App Öffnungszeiten in der Ortsansicht darstellt.“, darunter der Versionswähler „App-Version“.
2. Bereich **Öffnungszeiten** (`TabPanel` ohne Reiterleiste, mit Titel und Erklärsatz) mit zwei Optionszeilen (`Switch` Layout=Control + Titel + Beschreibung), je mit Badge „Nicht festgelegt“ bei fehlendem Wert; ohne Zurücksetzen-Button.
3. Speicherleiste mit Statuszeile und „Einstellungen speichern“ bzw. „Abgleich bestätigen“.

Texte unter `interfaces.appConfiguration.places.*` in DE und EN.

## Risiken / Trade-offs

- Die App liest die Werte beim Laden von `globalSettings`; je nach Cache sieht man die Wirkung erst nach Neustart der App. Die Abnahme trennt Speicherung und App-Wirkung.
- `showOpeningTimes` wirkt nur in der Ortsansicht. Andere Ansichten (z. B. Beteiligungsprojekte, Betreiber) blenden den Status unabhängig davon aus.

## Offene Fragen (Umsetzung startet mit den markierten Annahmen)

1. Gehört die Seite technisch ins Plugin `poi` (Ticket: „Bestehendes Plugin poi erweitern“, plugin-eigene Actions) oder wie Wetter in den Host? **Annahme: wie Wetter**, bis die Architekturfrage für alle Module entschieden ist.
2. `settings.showDistanceDirection.poi` in Orte aufnehmen oder Allgemein/Karte zuordnen? **Annahme: nicht in diesem Change.**
3. Beschriftungen fachlich bestätigen (Entscheidung 3).

Versionen: wie bei Wetter (bereichsweiter Versionswähler laut Figma-Seite „App · Versionen“, freigegeben am 30.11.2026, Change `add-app-version-selection`). Er wird zusammen mit der ersten Modulseite geliefert.
