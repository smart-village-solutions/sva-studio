# Technischer Entwurf: Öffnungszeiten der Orte

## Belegter Bestand

Quellenprüfung vom 30.11.2026 ohne Laufzeitabnahme: Studio `main` (`47f7c2a90`), App `smart-village-app-app` `master` (`4adebd72`). Versionsprüfung und Feldzustände ergänzt am 08.12.2026 (Korrektur Review, Carsten, 08.12.2026).

| Pfad | Verbraucher | Wirkung | Ohne Angabe (im App-Code) |
| --- | --- | --- | --- |
| `globalSettings.settings.showOpeningTimes` | `PointOfInterest.tsx` (Z. 71) → `InfoCard` → `OpenStatus` | Status „Geöffnet / Geschlossen“ in der Karte „Übersicht“ der Ortsansicht. Die Liste der Öffnungszeiten weiter unten ist davon nicht betroffen und immer sichtbar. | ab App 4.0.1: an (`= true`); vorher wird der Status immer gezeigt und der Wert nicht gelesen |
| `globalSettings.settings.openingTimes.groupByWeekday` | `openingTimesSettings.js` → `PointOfInterest.tsx` (Z. 72, 328) → `OpeningTimesCard` (`groupRecurringWeekdays`) | Wochentage mit gleichen Zeiten werden zu einer Zeile zusammengefasst. | ab App 5.0.0: an (`!== false`); vorher fasst die App nie zusammen und liest den Wert nicht |

Ticket-Einstufung: `showOpeningTimes` BESTAND, `groupByWeekday` PRÜFEN. Beide sind durch den App-Code bestätigt und damit editierbar.

Achtung Namensgebung: `showOpeningTimes` steuert nur den Öffnungsstatus, nicht die Öffnungszeiten. Die Beschriftung im Studio nennt deshalb die tatsächliche Wirkung.

Nicht aufgenommen: `settings.showDistanceDirection.poi` (Karte „Entfernung und Richtung“ in der Ortsansicht, `PointOfInterest.tsx` Z. 292). Steht in keinem Ticket; Zuordnung offen.

## Feldregister (Korrektur Review, Carsten, 08.12.2026)

Einträge im Register nach `add-app-configuration-module-contract` (Entscheidung 1). Mindest-App-Version belegt am App-Repo (`git grep <pfad> <tag>`, `git tag --contains <commit>`).

| Feld | Dokument | Pfad | Feldart | Plugin (read / update) | Mindest-App-Version | Beleg |
| --- | --- | --- | --- | --- | --- | --- |
| `placesOpenStatus` | `globalSettings` | `settings.showOpeningTimes` | Schalter | `poi` (`poi.appConfiguration.read` / `poi.appConfiguration.update`) | 4.0.1 | Commit `ef578dc8`, erster Tag `v4.0.1`; in `v4.0.0` kein Treffer, `OpenStatus` dort ohne Bedingung |
| `placesGroupOpeningTimes` | `globalSettings` | `settings.openingTimes.groupByWeekday` | Schalter | `poi` (`poi.appConfiguration.read` / `poi.appConfiguration.update`) | 5.0.0 | Commit `4242583f`, erster Tag `v5.0.0`; in `v4.3.0` kein Treffer |

Der Container `settings.openingTimes` gehört keinem Plugin pauschal; nur das Blatt `groupByWeekday` ist registriert.

## Feldzustände (Korrektur Review, Carsten, 08.12.2026)

Projektion nach dem Vertrag (`missing` / `null` / `unsupported` / `value`). Modulspezifisch ist, was die App bei jedem Zustand macht und was die Seite zeigt. `null` ist hier ein eigener Zustand, weil die App ihn anders behandelt als einen fehlenden Schlüssel.

| Zustand | `placesOpenStatus` (App-Wirkung) | `placesGroupOpeningTimes` (App-Wirkung) | Anzeige im Studio |
| --- | --- | --- | --- |
| `missing` | Status sichtbar (Default `= true`) | zusammengefasst (`!== false`) | Schalter an, Badge „Nicht festgelegt“, Hilfetext mit App-Verhalten |
| `null` | Status ausgeblendet (Default greift nur bei `undefined`, `null` ist falsy) | zusammengefasst (`null !== false`) | `placesOpenStatus`: Schalter aus; `placesGroupOpeningTimes`: Schalter an; jeweils Hinweis „In der Datei steht kein Wert (null).“ und das App-Verhalten; bearbeitbar |
| `value` (Boolean) | wie Wert | wie Wert | Schalter nach Wert |
| `unsupported` (anderer Typ, z. B. `"false"`, Zahl; Container `settings` oder `settings.openingTimes` kein Objekt, auch `null`) | `"false"` zeigt den Status (truthy) | jeder Wert außer `false` fasst zusammen | schreibgeschützt mit Hinweis nach Vertrag, kein Write |

Die Seite schreibt nie `null`. Ein Schalter, der in die Ausgangsstellung zurückkehrt (z. B. `missing` → aus → an), hat keine Änderung: die Seite entfernt den Eintrag aus `changes`, Speichern schreibt nichts. Dasselbe gilt für `null`: Aus- und wieder Einschalten verwirft die Änderung.

## Gestaltungsvorlage (verbindlich)

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Orte“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=369-2

| Frame | Inhalt |
| --- | --- |
| 01 · Orte verwalten | Beide Werte gesetzt (Status an, Zusammenfassen aus) |
| 02 · Nicht festgelegt | Beide Werte fehlen: Schalter eingeschaltet (so verhält sich die App ohne Angabe), Badge „Nicht festgelegt“ und Hinweis |
| 03 · Ohne Schreibrecht | „Orte ansehen“, Hinweis „Nur lesen“, Schalter schreibgeschützt |
| 04 · Ältere Version | „App 2.1.0 bis vor 3.0.0“ gewählt: gelber Hinweis mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Kasten, Felder schreibgeschützt, keine Aktionen und kein Speichern |

Konflikt beim Speichern folgt Frame 04 der Seite „App · Wetter“. Smartphone wie Wetter 06, ohne Auswahlfeld (nur ein Bereich). Modul-Übersicht: Frame 00 der Seite „App · Wetter“ (Kachel „Orte“, Icon `map-pin`).

Abweichung Frame 04 (Korrektur Review, Carsten, 08.12.2026): Eine Variante „App 2.1.0 bis vor 3.0.0“ liegt unter beiden Mindest-Versionen. Nach dem Vertrag (Entscheidung 7) zeigt die Seite dann nur den Versionshinweis und „In dieser App-Version gibt es diese Einstellungen noch nicht.“ Maßgeblich ist der Vertrag; Frame 04 muss mit einer Variante „ab 4.0.0 und vor 5.0.0“ nachgezogen werden (siehe Risiken).

## Entscheidungen

1. **Gleiches Muster wie Wetter** (`add-app-weather-configuration`, Entscheidungen 1–7 und 12): bestehendes Feldregister und bestehende Verträge, Rechte des Plugins `poi` (Review Daniel, #2418/#2423), Detailseite hinter „App“ › „Module“, Optionszeilen ohne eigenen Kasten, ein gemeinsames Speichern, kein Write ohne Änderung. Die Action-Namen stehen mit ADR-073 fest: `poi.appConfiguration.read` zum Lesen, zusätzlich `poi.appConfiguration.update` zum Speichern (Korrektur Review, Carsten, 08.12.2026; ersetzt „Action-Namen vor Umsetzung festlegen“).
2. **Nicht festgelegt heißt hier „an“.** Fehlt ein Wert, steht der Schalter eingeschaltet, daneben das Badge „Nicht festgelegt“, und die Beschreibung sagt, was die App dann macht (im App-Code festgelegt, siehe Tabelle). Erst Ein- oder Ausschalten schreibt den Wert. Einen Zurücksetzen-Button gibt es beim Schalter nicht.
3. **Beschriftung nach Wirkung:**
   - „Status „Geöffnet / Geschlossen“ anzeigen“ – „Zeigt in der Ortsansicht, ob der Ort gerade geöffnet ist. Die Öffnungszeiten selbst bleiben immer sichtbar.“
   - „Gleiche Öffnungszeiten zusammenfassen“ – „Fasst Wochentage mit gleichen Zeiten zu einer Zeile zusammen, z. B. „Mo–Fr 9:00–17:00“. Ausgeschaltet steht jeder Tag einzeln.“
4. **Kein Hinweis auf eine Schnittstelle:** Orte kommen aus dem Mainserver selbst.
5. **Ein Bereich ohne Reiter.** Die Seite hat nur „Öffnungszeiten“; sie steht als `TabPanel` ohne Reiterleiste, damit sie aussieht wie die übrigen Modulseiten. Ein einzelner Reiter wäre ohne Nutzen.
6. **Einheitliche Feldzeile (gilt für alle Modulseiten).** Jede Einstellung besteht aus Beschriftung, Feld und Hilfetext. Fehlt der Wert in der Datei, verhält sich die App so, wie es in ihrem Code festgelegt ist (siehe Tabelle „Belegter Bestand“); das Studio kennt diese Werte aus der Spec, sie stehen in keiner Datei. Die Seite zeigt dann das Badge „Nicht festgelegt“ neben der Beschriftung, das Feld zeigt dieses Verhalten und der Hilfetext nennt es, z. B. „Noch nicht festgelegt. Die App zeigt den Status dann an.“ Schalter haben keinen Zurücksetzen-Button, man schaltet einfach um. Bei Auswahl-, Zahl- und Textfeldern mit gesetztem Wert steht darunter der tertiäre Button „Festlegung entfernen“; er entfernt den Schlüssel. Zahlenfelder sind einheitlich schmal (480 px inkl. Einheit). **Nur nutzbare Aktionen** (Call 03.12.2026): Buttons erscheinen nur, wenn sie gerade nutzbar sind; Felder ohne Schreibrecht oder in gesperrter Version bleiben sichtbar und ausgegraut (wie `add-app-weather-configuration`, Entscheidung 15).
7. **Formular auf Weiß (Call 03.12.2026).** Auf der grauen Fläche (`TabPanel` ohne Reiterleiste) liegt eine weiße Karte (`Card`) mit Titel, Beschreibung und allen Feldern, wie im Live-Studio beim Abfallkalender. Titel und Beschreibung stehen nur in der Karte, nicht zusätzlich auf der grauen Fläche.
8. **Rechte und Zugriff nach dem Vertrag** (Korrektur Review, Carsten, 08.12.2026). Es gelten Rechte je Feld, Dokumentbindung, Navigation und Ergebnisstatus aus `add-app-configuration-module-contract` (Entscheidungen 2–5) und ADR-073. Modulspezifisch:
   - `poi.appConfiguration.read` / `.update` öffnen nur `placesOpenStatus` und `placesGroupOpeningTimes`, kein anderes Feld.
   - `application-workspace.settings.*`, Inhaltsrechte `poi.read/create/update/delete` und Rechte anderer Module öffnen die beiden Felder nicht.
   - Dokumenttyp: `globalSettings`. Gründe für `rejected`: nur die des Vertrags (`forbiddenField`, `foreignDocument`, `pluginInactive`, `belowMinAppVersion`); keine eigenen.
   - Route: Modul `app`, Plugin `poi` aktiv, `requiredPermissions: ['poi.appConfiguration.read']`. `poi.appConfiguration.read` steht in `appModules.requiredAnyPermissions`; die Kachel „Orte“ erscheint nur mit diesem Recht.
9. **Wirkung je App-Version** (Korrektur Review, Carsten, 08.12.2026). Mindest-Versionen aus dem Feldregister; Verhalten darunter nach dem Vertrag (Entscheidung 7): schreibgeschützt mit „Wirkt erst ab App {{Version}}.“ und ohne Hilfetext zum App-Standard. Die Hilfetexte aus Entscheidung 6 („Die App zeigt den Status dann an.“) erscheinen nur bei Feldern, die in der gewählten Variante wirken.
   **Teilweise wirksame Varianten** (Korrektur Review, Carsten, 08.12.2026). Beginnt eine Variante vor der Mindest-Version und endet danach, bleibt das Feld bearbeitbar und zeigt „Wirkt erst ab App {{Version}}.“ (Vertrag Entscheidung 7). Der Hilfetext nennt nur einen App-Standard, den auch die älteren Apps im Bereich haben:
   - `placesOpenStatus` (ab 4.0.1), z. B. Variante „ab 4.0.0 und vor 5.0.0“: Apps vor 4.0.1 zeigen den Status immer, Apps ab 4.0.1 ohne Angabe auch. Der Hilfetext „Die App zeigt den Status dann an.“ stimmt für den ganzen Bereich und bleibt.
   - `placesGroupOpeningTimes` (ab 5.0.0), z. B. Variante „ab 4.0.0“ ohne Obergrenze: Apps vor 5.0.0 fassen nie zusammen. Der Hilfetext nennt deshalb nicht „fasst zusammen“ als App-Standard, sondern nur den Hinweis zur Version.
10. **Plugin-Registrierung** (Korrektur Review, Carsten, 08.12.2026). `poi` ist ein Standard-Content-Plugin. `createStandardContentPluginContribution` erzeugt nur `poi.read/create/update/delete`, aber das Plugin kann `permissions` und `moduleIam` selbst überschreiben. So machen es schon `news` (`packages/plugin-news/src/plugin.tsx` Z. 35–66: `pushNotification` per `definePluginPermissions`, `definePluginActions` und eigenem `definePluginModuleIamContract`) und `vouchers` (`packages/plugin-vouchers/src/plugin.tsx` Z. 20–51: `vouchers.publish`). Eine Erweiterung des SDK ist nicht nötig (Korrektur Review, Carsten, 08.12.2026; ersetzt die Aussage, es gebe keinen Erweiterungspunkt). `packages/plugin-poi/src/plugin.tsx` ergänzt nach diesem Muster `poi.appConfiguration.read` und `.update` in `permissions` und, wo nötig, `actions`, und setzt `moduleIam` mit allen Permission-IDs und den Systemrollen. Annahme: `system_admin` erhält beide Rechte, weitere Systemrollen nicht. Titel-Keys `poi.permissions.appConfigurationRead` / `.appConfigurationUpdate` in `plugin.translations` (DE/EN). Vergabe über die Rollenverwaltung, Abgleich additiv nach ADR-049.
11. **Fehlende Datei** (Korrektur Review, Carsten, 08.12.2026): Fehlt `globalSettings` für die App, gilt der Hinweis aus dem Vertrag (Entscheidung 9) mit „Das SVS-Team legt sie im Mainserver an.“; das Studio legt keine Datei an.

## Vertragsänderungen in `packages/sva-mainserver/src/app-configuration.ts`

Registereinträge nach der Tabelle „Feldregister“; Lese-, Save- und Choices-Schema entstehen daraus nach dem Vertrag (alle Felder optional). Feldart Schalter: `changes` erlaubt nur `{ set: boolean }`, kein `{ remove: true }` und nie `null` (Vertrag Entscheidung 6, Schalter ohne Zurücksetzen; wie Wetter `setOnly(z.boolean())`) (Korrektur Review, Carsten, 08.12.2026).

Leseschema (Korrektur Review, Carsten, 08.12.2026): Beide Felder brauchen den Zustand `null` (Tabelle „Feldzustände“). Das heutige `unavailableField` in `app-configuration.ts` Z. 3–6 kennt nur `missing` und `unsupported`. Die gemeinsamen Projektionstypen werden deshalb um `null` erweitert (`add-app-configuration-module-contract`, Aufgabe 1.6); `booleanField` erhält diesen Zustand von dort.

```ts
// Lesen: nach Erweiterung des Vertrags (missing | null | unsupported | value)
placesOpenStatus: booleanField,
placesGroupOpeningTimes: booleanField,

// Speichern: nur { set }, kein remove (Schalter ohne Zurücksetzen)
const setOnly = <T extends z.ZodTypeAny>(value: T) => z.object({ set: value }).strict();
placesOpenStatus: setOnly(z.boolean()),
placesGroupOpeningTimes: setOnly(z.boolean()),
```

## Abgleich in `app-configuration-reconciliation.ts`

- `paths` ergänzen:
  - `placesOpenStatus: ['settings', 'showOpeningTimes']`
  - `placesGroupOpeningTimes: ['settings', 'openingTimes', 'groupByWeekday']`
- `readAppConfigurationFields`: beide nach den Feldzuständen oben (`null` eigener Zustand, anderer Typ `unsupported`).
- `settings.openingTimes`, das kein Objekt ist, ergibt `unsupported`; keine Konvertierung.
- `modify` legt `settings.openingTimes` bei Bedarf an und setzt nur das Blatt. Ein Entfernen gibt es für Schalter nicht (Korrektur Review, Carsten, 08.12.2026).
- Keine Sonderregeln; Konflikte wie bei den bestehenden Boolean-Feldern.

## Oberfläche

Detailseite `/app-configuration/modules/places` mit Formular `apps/sva-studio-react/src/routes/app-configuration/-places-form.tsx` (technisch wie `-weather-form.tsx`). Das bestehende allgemeine Formular `-form.tsx` zeigt die Orte-Felder nicht (wie `add-app-weather-configuration`, Abschnitt „Oberfläche“) (Korrektur Review, Carsten, 08.12.2026).

1. Breadcrumb „Anwendungen / App / Module“, `StudioPageTitle` „Orte“ (ohne Schreibrecht: „Orte ansehen“) mit Hilfe-Symbol, Beschreibung „Legt fest, wie die App Öffnungszeiten in der Ortsansicht darstellt.“, darunter der Versionswähler „App-Version“ für die Datei `globalSettings` mit Hinweis zur gewählten Version (`add-app-version-selection`).
2. Bereich **Öffnungszeiten** als graues `TabPanel` ohne Reiterleiste. Die weiße `Card` darin enthält Titel, Erklärsatz und zwei Optionszeilen (`Switch` Layout=Control + Titel + Beschreibung), je mit Badge „Nicht festgelegt“ bei fehlendem Wert; ohne Zurücksetzen-Button.
3. Speicherleiste mit Statuszeile und „Einstellungen speichern“ bzw. „Abgleich bestätigen“.

Texte unter `interfaces.appConfiguration.places.*` in DE und EN; gemeinsame Hinweise (Mindest-Version, fehlende Datei, `rejected`) aus `interfaces.appConfiguration.common.*`.

## Risiken / Trade-offs

- Die App liest die Werte beim Laden von `globalSettings`; je nach Cache sieht man die Wirkung erst nach Neustart der App. Die Abnahme trennt Speicherung und App-Wirkung.
- `showOpeningTimes` wirkt nur in der Ortsansicht. Andere Ansichten (z. B. Beteiligungsprojekte, Betreiber) blenden den Status unabhängig davon aus.
- Figma Frame 04 zeigt eine Variante unter beiden Mindest-Versionen mit schreibgeschützten Feldern. Das widerspricht dem Vertrag; der Frame muss angepasst werden, bevor er als Vorlage für die Umsetzung dient.
- Aus `null` lässt sich `placesOpenStatus` nicht ausdrücklich auf `false` setzen (Aus ist die Ausgangsstellung, Rückkehr verwirft). Die App-Wirkung ist gleich; der Hinweis erklärt den Zustand.

## Offene Fragen (Umsetzung startet mit den markierten Annahmen)

1. Plugin: Entschieden (Daniel, Review #2418/#2423) – Seite unter App › Module, Rechte über das Plugin `poi`, Schreiben über den gemeinsamen Abgleich.
2. `settings.showDistanceDirection.poi` in Orte aufnehmen oder Allgemein/Karte zuordnen? **Annahme: nicht in diesem Change.**
3. Beschriftungen fachlich bestätigen (Entscheidung 3). **Annahme: Texte aus Entscheidung 3 gelten bis zur Bestätigung** (Korrektur Review, Carsten, 08.12.2026).
4. Systemrollen für die neuen `poi`-Rechte: nur `system_admin` oder zusätzlich eine Redaktionsrolle? **Annahme: nur `system_admin`**; Mandanten vergeben die Rechte über die Rollenverwaltung (Korrektur Review, Carsten, 08.12.2026).

Versionen: Entschieden (Philipp, Call 03.12.2026) – Versionswähler auf jeder Modulseite, mit grünem bzw. gelbem Hinweis (wie `add-app-weather-configuration`, Entscheidung 4).
