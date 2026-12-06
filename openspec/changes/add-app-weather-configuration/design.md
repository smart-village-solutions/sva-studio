# Technischer Entwurf: Wetter-Einstellungen der App

## Belegter Bestand

Quellenprüfung vom 25.11.2026 ohne Laufzeitabnahme: Studio `main` (`c351420d9`), App `smart-village-app-app` `master` (`3bfea58`), Mainserver `saas` (`4a518b32`).

| Pfad / Ort | Verbraucher | Befund |
| --- | --- | --- |
| `globalSettings.settings.weather.showAlerts` | App `src/screens/WeatherScreen.js` | Truthy → Warnungen aus `weatherMap.alerts` (`parseValidAlerts`). Fehlend → keine Warnungen. Im Strukturkatalog nur Code-Nachweis, kein Bestandsvorkommen. |
| `globalSettings.settings.waterTemperature.serverUrl` | App `src/queries/waterTemperature.js` | App ruft die URL direkt per `GET` ab; ohne Wert schlägt die Abfrage fehl. Mainserver unbeteiligt. Im Bestand vorhanden. |
| `globalSettings.settings.waterTemperature.authSecret` | wie oben | Wird unverändert als `Authorization`-Header gesendet und mit `globalSettings` an jede App ausgeliefert. Im Bestand vorhanden. |
| OpenWeatherMap-Zugang | Mainserver `municipalities.openweathermap_{api_key,lat,lon}`, `WeatherMapService` | Nur über das Mainserver-Admin-Formular pflegbar; keine GraphQL-Mutation. Außerhalb dieses Change. |

### Vorhandener gemeinsamer Abgleich (Ausgangspunkt der Umsetzung)

Der erste schreibende Abschnitt von `add-shared-app-configuration` ist geliefert. Die Umsetzung erweitert genau diesen Pfad und baut keinen zweiten.

| Baustein | Datei | Rolle |
| --- | --- | --- |
| Verträge (zod) | `packages/sva-mainserver/src/app-configuration.ts` | `appConfigurationFieldsSchema` (Projektion je Feld: `missing` / `unsupported` / `value`), `appConfigurationSaveSchema` (`changes`, `baseline`, `choices`), Ergebnis-Typen `saved` / `review` / `unsupported` / `unconfirmed` / `missing` |
| Feldregister und Abgleich | `packages/sva-mainserver/src/server/app-configuration-reconciliation.ts` | `paths` ordnet Feld → JSON-Pfad zu; `readAppConfigurationFields` projiziert; `reconcileAppConfiguration` erkennt Konflikte und schreibt gezielt per `jsonc-parser` (`modify` mit `undefined` entfernt den Schlüssel) |
| Mainserver-Write | `packages/sva-mainserver/src/server/service-internals/service-app-configuration.ts` | Lesen nach ID, Write mit Revisionsprüfung (`REVISION_CONFLICT` → `review`), Readback |
| Server-Funktionen | `apps/sva-studio-react/src/lib/app-configuration-sync-api.ts`, `app-configuration-sync.server.ts` | `readAppConfiguration`, `saveAppConfiguration`, `changeAppConfigurationVariant` |
| Rechte | `apps/sva-studio-react/src/lib/app-configuration-access.ts` | Modul `application-workspace`, Actions `application-workspace.settings.read` / `.update`; Varianten zusätzlich `integration.manage` |
| Oberfläche | `apps/sva-studio-react/src/routes/app-configuration/-editor.tsx`, `-form.tsx`, `-variants.tsx` | Seite **Anwendungen → App → App-Konfiguration**: Datei- und Versionswahl, Formular, Konfliktauflösung (`ConflictTable`), Verlassen-Schutz |
| Navigation und Route | `apps/sva-studio-react/src/components/sidebar-primary-items.tsx` (`buildAppConfigurationItems`), `packages/routing/src/route-paths.ts`, `packages/routing/src/app-admin-route-definitions.ts`, `apps/sva-studio-react/src/routing/app-route-bindings.tsx` | Eintrag in der Gruppe „App“, Route `/app-configuration`, Modul `app` |
| Texte | `apps/sva-studio-react/src/i18n/resources/{de,en}/interfaces.resources.ts` | Namensraum `interfaces.appConfiguration.*` |

## Gestaltungsvorlage (verbindlich)

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Wetter“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=314-1244

| Frame | Inhalt |
| --- | --- |
| 00 · App › Module (Übersicht) | Kacheln aller App-Module in vier Gruppen; Einstieg zur Wetter-Detailseite |
| 01 · Wetter verwalten | Normalzustand, Reiter „Unwetterwarnungen“ |
| 01b · Wassertemperatur | Normalzustand, Reiter „Wassertemperatur“ |
| 02 · Nicht festgelegt | `showAlerts` fehlt (Reiter „Unwetterwarnungen“) |
| 03 · Adresse ungültig, Schlüssel wird ersetzt | Reiter „Wassertemperatur“: Feldfehler, Passwortfeld für neuen Schlüssel, Speichern gesperrt |
| 04 · Konflikt beim Speichern | Abweichende Felder mit Entscheidung je Feld, „Abgleich bestätigen“ |
| 05 · Ohne Schreibrecht | „Wetter ansehen“, alles schreibgeschützt |
| 06 · Smartphone | 390 px; Auswahlfeld „Wetter-Bereiche“ statt Reitern (wie im Live-Studio) |
| 07 · Ältere Version | „App 2.1.0 bis vor 3.0.0“ gewählt: gelber Hinweis mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Kasten, Felder schreibgeschützt, keine Aktionen und kein Speichern |
| Dialog · Zugangsschlüssel entfernen | Bestätigung mit destruktiver Primäraktion |
| Notiz | „Bedienung und Barrierefreiheit“ |
| Icon-Vorschläge · App-Module (Tabler) | Gruppe „Reiter“ mit Icons für die Reiter; 17 Modul-Icons als lokale Komponenten `SVA Studio/Icon/<name> (Vorschlag)`; vor Umsetzung in die Komponentenbibliothek übernehmen |

Maßgeblich für das Bedienmuster ist der Live-Stand der Moduleinstellungen im Abfallkalender (Staging, Tab „Einstellungen“, Abschnitt „Störungshinweise in der App“). Bei Abweichungen zwischen Figma-Konzeptseiten und Live-Stand gilt der Live-Stand.

## Entscheidungen

1. **Eigenes Plugin mit eigenen Rechten (Review Daniel, #2418).** Wetter bekommt ein eigenes Studio-Plugin (Planungskennung `app-weather`, technische ID vor Umsetzung festlegen; im Folgenden `weather`). Es bringt die namespaced Actions `weather.appConfiguration.read` und `weather.appConfiguration.update` mit, die über die bestehende Rollenverwaltung vergeben werden. So lässt sich die Wetterpflege gezielt freigeben. Die Seite liegt trotzdem unter App › Module und nutzt den gemeinsamen Abgleich aus `@sva/sva-mainserver`; das Feldregister wird dort ergänzt, es gibt keinen eigenen Writer im Plugin. Der Host prüft die Plugin-Rechte serverseitig, auch bei direkten API-Aufrufen (vereinbarte Zuständigkeit, `docs/reference/static-jsons-mainserver-app.md`). Inhaltsrechte allein erlauben weder Lesen noch Ändern.
2. **Rechte:** `weather.appConfiguration.read` zum Lesen, zusätzlich `.update` zum Speichern. Der gemeinsame Serverpfad in `app-configuration-sync.server.ts` autorisiert jede Projektion und Änderung vor Leseantwort, Prüfabfrage und Write. Alle drei Wetter-Felder einschließlich Konfliktzuständen sind nur mit Wetter-Leserecht sichtbar. Wetter-Updates erfordern zusätzlich das Wetter-Schreibrecht. Wetter-Rechte öffnen den gemeinsamen Pfad für diese drei Felder; die Route und der Nutzerkontext setzen weiterhin Mandant, Modul und Plugin-Zugriff voraus. Die bisherigen allgemeinen Actions erlauben ihre bisherigen Felder, aber keine Wetter-Felder. Gemischte Requests mit einem nicht erlaubten Schlüssel werden vollständig abgelehnt, einschließlich Konfliktentscheidungen. Anlegen und Löschen ganzer `globalSettings`-Varianten erfordert weiterhin `integration.manage`.
3. **Navigation zwei Ebenen (Vorgabe Philipp):** „App“ › „Module“, nicht tiefer. Sidebar-Eintrag „Module“ als Unterpunkt der Gruppe „App“ führt auf die Übersicht `/app-configuration/modules` (Frame 00, Kacheln je Modul, gruppiert nach Themen: Inhalte; Alltag und Service; Beteiligung und Engagement; Information und Sicherheit; Gruppenüberschrift mit Anzahl und Erklärsatz). Die Wetter-Konfiguration ist die Detailseite dahinter: `/app-configuration/modules/weather`, Breadcrumb „Anwendungen / App / Module“, Sidebar-Eintrag „Module“ bleibt ausgewählt. Kacheln: `Card` Density=Compact im Muster der Studio-Startseite (`-home-action-cards.tsx`): Icon-Fläche 48 × 48 (Auswahl-Hintergrund, Icon 24 in Auswahlfarbe), darunter Titel und Beschreibung; vier je Zeile, ganze Kachel als Link. Icons aus `@tabler/icons-react`: Nachrichten `news`, Events `calendar-month`, Orte `map-pin`, Gutscheine `ticket`, Abfall `recycle`, Mängelmelder `message-report`, Wallet `wallet`, ÖPNV und Mobilität `bus`, Wetter `cloud`, Ehrenamt `heart-handshake`, Hinweisgebersystem `shield-lock`, Warnmeldungen `alert-triangle`, Chatbot `message-chatbot`, Ratsinformation `building-bank`, Klima-Taler `leaf`, Beteiligungsprojekte `bulb`, Bürgerbeteiligung `users-group`.
4. **Versionswähler auf jeder Modulseite (Entscheidung Philipp, Call 03.12.2026).** Seitenkopf mit `Select` „App-Version“ aus `add-app-version-selection`, Die Auswahl gilt je Dateiname. Standard, Warnung bei Duplikaten und die Meldung für eine nur unversionierte Datei folgen `add-app-version-selection`. Die Seite bearbeitet die gewählte Variante von `globalSettings`.
   - Neueste Variante gewählt: grüner Hinweis (`Alert` Success) „Aktuelle Version – Änderungen gelten für die App ab {{Version}} und alle künftigen Versionen.“
   - Ältere Variante gewählt: gelber Hinweis (`Alert` Warning) „Ältere Version“ mit den Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ **im** Hinweiskasten (lokaler Vorschlag `SVA Studio/Alert mit Aktionen (Vorschlag)`, Figma-Seite „App · Versionen“); Felder schreibgeschützt bis zur Freischaltung.
   - Versionsregel, Fehler bei nicht lesbarer Versionsnummer und gesperrter Wechsel bei ungespeicherten Änderungen wie in `add-app-version-selection`.
5. **Ja/Nein als Schalter mit Zustand „nicht festgelegt“.** `showAlerts` wird als Optionszeile mit `Switch` (Layout=Control), fettem Titel „Unwetterwarnungen anzeigen“ und Beschreibung dargestellt. Fehlt der Wert, steht neben dem Titel das Badge „Nicht festgelegt“ und die Beschreibung sagt, was die App dann macht: keine Warnungen (im App-Code festgelegt). Erst Ein- oder Ausschalten schreibt den Wert. Einen Zurücksetzen-Button gibt es beim Schalter nicht.
6. **Kein Kasten um eine einzelne Option** (Vorgabe Philipp, Huddle 25.11.2026). Abweichend vom Live-Stand, der jede Option einrahmt.
7. **Ein gemeinsames „Einstellungen speichern“** am Seitenende wie live im Abfallkalender; kein „Änderungen verwerfen“. Bei Konflikt heißt die Primäraktion „Abgleich bestätigen“ und ist erst nach der Entscheidung je Feld aktiv.
8. **`authSecret` als neue Feldart „Geheimnis“.** Projektion ohne Wert, nur `missing` / `unsupported` / `set`. Anzeige als Badge „Hinterlegt“ / „Nicht hinterlegt“ mit „Schlüssel ersetzen“ (öffnet Passwortfeld mit Anzeigen/Verbergen der eigenen Eingabe) bzw. „Schlüssel hinterlegen“ und „Schlüssel entfernen“ (tertiär; die destruktive Bestätigung liegt im Dialog). Der Wert erscheint nie in Antwort, Konflikttabelle, Fehlermeldung oder Log.
9. **`serverUrl` mit https-Pflicht.** Validierung clientseitig und im Save-Schema; Feldfehler über `Field` Validation=Error. Ein ungültiger Bestandswert wird angezeigt, aber nicht automatisch geändert.
10. **Widgets sind nicht Sache des Moduls (Vorgabe Philipp).** Ob und wo ein Widget erscheint, regelt ein eigener Bereich der App-Verwaltung (Startseite). Die Wetter-Seite zeigt dazu nichts an und schreibt nie in `globalSettings.widgets`. Das Modul-Konzept beschreibt nur, wie die Widgets aussehen (siehe „Widget-Darstellung“).
11. **Benötigte Schnittstelle sichtbar machen (Vorgabe Philipp).** Das Wetter-Modul braucht eine eigene Schnittstelle zum Wetterdienst (OpenWeatherMap). Sie wird vorerst im Mainserver gepflegt, künftig unter System › Schnittstellen. Die Seite zeigt oben einen `Alert` (Info) „Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap)“ mit Link „Zu den Schnittstellen“. Keine Mainserver-Änderung in diesem Change.
12. **Kein Write ohne Änderung** und keine Default-Anreicherung beim Laden.
13. **Reiter wie die übrigen Modulseiten.** Die Bereiche „Unwetterwarnungen“ und „Wassertemperatur“ sind Reiter mit Icon (`SVA Studio/Tab mit Icon (Vorschlag)`, Icons `alert-triangle` und `temperature`) über einem `TabPanel`, wie im Live-Studio beim Abfallkalender. Auf dem Smartphone ersetzt ein Auswahlfeld „Wetter-Bereiche“ die Reiter. Die Speicherleiste gilt für beide Reiter; ungespeicherte Änderungen bleiben beim Wechsel erhalten, ein Reiter mit Fehler wird beim Speichern markiert.
14. **Einheitliche Feldzeile (gilt für alle Modulseiten).** Jede Einstellung besteht aus Beschriftung, Feld und Hilfetext. Fehlt der Wert in der Datei, verhält sich die App so, wie es in ihrem Code festgelegt ist (siehe Tabelle „Belegter Bestand“); das Studio kennt diese Werte aus der Spec, sie stehen in keiner Datei. Die Seite zeigt dann das Badge „Nicht festgelegt“ neben der Beschriftung, das Feld zeigt dieses Verhalten und der Hilfetext nennt es, z. B. „Noch nicht festgelegt. Die App zeigt den Status dann an.“ Schalter haben keinen Zurücksetzen-Button, man schaltet einfach um. Bei Auswahl-, Zahl- und Textfeldern mit gesetztem Wert steht darunter der tertiäre Button „Festlegung entfernen“; er entfernt den Schlüssel. Zahlenfelder sind einheitlich schmal (480 px inkl. Einheit).
15. **Nur nutzbare Aktionen (Call 03.12.2026).** Buttons erscheinen nur, wenn sie gerade nutzbar sind: mit Schreibrecht, in einer freigeschalteten Version, bei gesetztem Wert („Festlegung entfernen“) und wenn alle geänderten Eingaben gültig sind („Einstellungen speichern“). Statt ausgegrauter Buttons gibt es dann keine. Felder ohne Schreibrecht oder in einer gesperrten Version bleiben sichtbar und ausgegraut, damit die Werte lesbar sind.
16. **Zugangsschlüssel Pflicht und geprüft (Call 03.12.2026).** Geänderte Wassertemperatur-Einstellungen mit gesetzter Zieladresse brauchen einen Schlüssel. Eine geänderte Adresse erfordert einen neu eingegebenen Schlüssel; der bisherige Schlüssel wird nicht an eine andere Adresse übertragen. Wird die Adresse geleert, werden Adresse und Schlüssel im selben Abgleich entfernt. Der Schlüssel kann einzeln entfernt werden, wenn keine Adresse gesetzt ist. Bei einer reinen Änderung der Warnungen werden bestehende Temperaturwerte unverändert übernommen und es gibt keinen Prüfabruf.
   - Nach Autorisierung und Konfliktentscheidung führt der Server den Prüfabruf über den bestehenden `fetchPublicHttps` aus `@sva/server-runtime` aus. Die Zielprüfung gilt für die tatsächlich beim Verbindungsaufbau verwendete Adresse, Weiterleitungen werden abgelehnt. Der Abruf hat ein festes kurzes Zeitlimit, prüft nur den HTTP-Status und verwirft den Antwortkörper ohne ihn auszulesen. Nur der geprüfte Messdienst erhält den Schlüssel im Authorization-Header. Fehlgeschlagene Zielprüfung, Netzwerkfehler und nicht erfolgreiche Antworten ergeben dieselbe Meldung und verhindern den Write.
17. **Formular auf Weiß (Call 03.12.2026).** Unter den Reitern liegt die graue Fläche (`TabPanel`), darin eine weiße Karte (`Card`) mit Titel, Beschreibung und allen Feldern, wie im Live-Studio beim Abfallkalender. Titel und Beschreibung stehen nur in der Karte, nicht zusätzlich auf der grauen Fläche.

## Vertragsänderungen in `packages/sva-mainserver/src/app-configuration.ts`

```ts
const secretField = z.union([
  unavailableField,
  z.object({ state: z.literal('set') }).strict(),
]);
const stringField = z.union([
  unavailableField,
  z.object({ state: z.literal('value'), value: z.string() }).strict(),
]);
const httpsUrl = z.string().trim().max(2048).url().refine((v) => v.startsWith('https://'));

// appConfigurationFieldsSchema ergänzen:
weatherAlerts: booleanField,
waterTemperatureUrl: stringField,
waterTemperatureSecret: secretField,

// appConfigurationSaveSchema.changes ergänzen:
weatherAlerts: z.boolean().nullable().optional(),
waterTemperatureUrl: httpsUrl.nullable().optional(),
waterTemperatureSecret: z.string().min(1).max(1024).nullable().optional(),

// appConfigurationSaveSchema.choices ergänzen (gleiche enum wie bestehend):
weatherAlerts, waterTemperatureUrl, waterTemperatureSecret
```

## Abgleich in `app-configuration-reconciliation.ts`

- `paths` ergänzen:
  - `weatherAlerts: ['settings', 'weather', 'showAlerts']`
  - `waterTemperatureUrl: ['settings', 'waterTemperature', 'serverUrl']`
  - `waterTemperatureSecret: ['settings', 'waterTemperature', 'authSecret']`
- `readAppConfigurationFields`: `weatherAlerts` wie `alternativeLocation`; `waterTemperatureUrl` gültig bei `typeof value === 'string'`; `waterTemperatureSecret` liefert `{ state: 'set' }` bei nicht leerem String, `missing` bei fehlendem Schlüssel, sonst `unsupported`. Der Wert wird nicht zurückgegeben.
- `reconcileAppConfiguration`, Sonderregel für das Geheimnis (es gibt keinen Vergleichswert im Browser):
  - geändert, wenn `changes.waterTemperatureSecret !== undefined`;
  - Konflikt, wenn der aktuelle Zustand vom Baseline-Zustand abweicht **oder** `revision !== baselineRevision` (die Revision ist der einzige Hinweis, dass ein anderer den Wert verändert haben kann);
  - bei `choices.waterTemperatureSecret === 'mainserver'` bleibt der Wert unverändert.
- Ein Zwischen-Container (`settings.weather`, `settings.waterTemperature`), der kein Objekt ist, ergibt wie bisher `unsupported`; keine Konvertierung.
- `modify` legt fehlende Container an und entfernt bei `null` nur den Blatt-Schlüssel; leere Container bleiben stehen.

## Oberfläche

Neue Übersichtsseite `/app-configuration/modules` (Frame 00) und Detailseite `/app-configuration/modules/weather` mit Formular `apps/sva-studio-react/src/routes/app-configuration/-weather-form.tsx` (technisch nach dem Muster von `-form.tsx`, gestalterisch nach der Figma-Seite „App · Wetter“). Versionswähler im Seitenkopf (siehe Entscheidung 4). Das bestehende Formular „Allgemein/Design“ zeigt die Wetter-Felder nicht.

Aufbau (entspricht Frame 01):

1. Breadcrumb „Anwendungen / App / Module“, `StudioPageTitle` „Wetter“ (ohne Schreibrecht: „Wetter ansehen“) mit Hilfe-Symbol (`Help` Layout=Icon, wie live bei „Abfallkalender“), ein Beschreibungssatz, darunter der Versionswähler „App-Version“ und der Hinweis zur gewählten Version (Entscheidung 4)
2. Block **Benötigte Schnittstelle**: `Alert` (Info) „Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap)“ + tertiärer Link „Zu den Schnittstellen“ (Ziel: System › Schnittstellen)
3. Reiter **Unwetterwarnungen** und **Wassertemperatur** (Entscheidung 13). Reiter **Unwetterwarnungen** (`TabPanel` mit Titel und Erklärsatz):
   - Optionszeile: `Switch` (Layout=Control) + Titel „Unwetterwarnungen anzeigen“ + Beschreibung; bei fehlendem Wert Badge „Nicht festgelegt“ und Hinweis, was die App ohne Angabe macht (keine Warnungen); kein Zurücksetzen-Button
4. Reiter **Wassertemperatur**:
   - Erklärsatz: „Ob und wo das Widget erscheint, wird in der Startseiten-Verwaltung der App festgelegt.“
   - `Field` „Adresse des Messdienstes“ mit Hilfe „Muss mit https:// beginnen. Leer lassen entfernt die Einstellung.“
   - „Zugangsschlüssel“ (`FieldText` Label) + `Badge` „Hinterlegt“ / „Nicht hinterlegt“ + sekundärer Button „Schlüssel ersetzen“ bzw. „Schlüssel hinterlegen“ + tertiärer Button „Schlüssel entfernen“ bei leerer Adresse; `FieldText` Help „Der Schlüssel wird nie angezeigt. Er kann nur ersetzt oder entfernt werden.“
   - beim Ersetzen: zusätzliches Feld „Neuer Zugangsschlüssel“ (Passwort mit Anzeigen), Badge „Wird beim Speichern ersetzt“, Button „Ersetzen abbrechen“
   - `Alert` (Warning) „Der Schlüssel ist nicht geheim“
5. Speicherleiste: Statuszeile („Alle Änderungen gespeichert …“ / „Ungespeicherte Änderungen …“ / „Nicht gespeichert · Konflikt …“) + Primäraktion „Einstellungen speichern“ bzw. „Abgleich bestätigen“
6. Dialog „Zugangsschlüssel entfernen?“ (`Dialog` Intent=Destructive)

Konfliktdarstellung (Frame 04): `Alert` (Error) über der Speicherleiste, Card „Abweichende Felder“ mit Stand beim Laden, eigener Änderung und Mainserver-Stand je Feld sowie je Feld einer Auswahl „Meine Änderung“ / „Stand im Mainserver“. Beim Geheimnis nur Zustände, nie Werte. Verlassen-Schutz über `useStudioEditorLeaveGuard`.

Ergebniszustände unverändert aus dem gemeinsamen Pfad: gespeichert, Konflikt, `unsupported`, `unconfirmed`, `missing`. Alle Texte unter `interfaces.appConfiguration.weather.*` in DE und EN.

## Widget-Darstellung (nur Beschreibung, Pflege in der Startseiten-Verwaltung)

Laut App-Code (`src/components/widgets/`):

- **`weather`** (`WeatherWidget.tsx`): zeigt aktuelle Temperatur und Wetter-Icon aus `weatherMap.current`, Beschriftung aus `text` des Widget-Eintrags; Tippen öffnet die Wetter-Seite der App.
- **`water`** (`WaterTemperatureWidget.tsx`): zeigt die Wassertemperatur vom Messdienst; Titel aus `additionalProps.staticContentTitle`, sonst „Wassertemperatur“; Beschriftung aus `text`.

Diese Werte liegen je Platzierung in `globalSettings.widgets[*]` und gehören zur Startseiten-Verwaltung.

## Risiken / Trade-offs

- Die Wassertemperatur-Einstellungen wirken nur, wenn das Widget auf der Startseite eingebunden ist. Die Seite weist im Erklärsatz darauf hin, zeigt den Status aber bewusst nicht (Zuständigkeit Startseite).
- Der Warnungen-Schalter kann „an“ zeigen, ohne dass Warnungen erscheinen, wenn der Mainserver keine OpenWeatherMap-Daten liefert. Der Hilfetext benennt die Abhängigkeit.
- Beim Geheimnis meldet jede fremde Änderung am Dokument einen Konflikt, auch wenn der Schlüssel selbst unverändert blieb. Das ist gewollt: ohne Vergleichswert ist das die sichere Seite.
- `authSecret` bleibt öffentlich, solange die App das verlangt. Das Studio verschärft das nicht.
- Die App-Wirkung von Warnungen ist auf Dev schwer zu erzwingen. Speicherung und App-Wirkung werden getrennt nachgewiesen.

## Offene Fragen (Umsetzung startet mit den markierten Annahmen)

1. Navigation: Entschieden – „App“ › „Module“ › Detailseite. „System › Module“ (Plugin-Verwaltung) heißt künftig „Packages“ (Call 03.12.2026), damit es nur einen Eintrag „Module“ gibt.
2. Widgets: Entschieden – Startseiten-Verwaltung regelt Platzierung. Offen: Welche Darstellungsoptionen der Widgets „weather“ und „water“ soll die Startseiten-Verwaltung anbieten (heute `text` und `additionalProps` je Eintrag)?
3. `authSecret` Pflicht, sobald `serverUrl` gesetzt ist: Entschieden – ja, bei Änderungen an der Dienstkonfiguration mit Prüfung vor dem Speichern (Entscheidung 16). Offene Messdienste ohne Schlüssel sind damit nicht mehr vorgesehen. Öffentliche Auslieferung des Schlüssels als eigener Sicherheitsauftrag? **Offen**, nicht Teil dieses Change.
4. Versionen: Entschieden (Philipp, Call 03.12.2026) – Versionswähler auf jeder Modulseite (Entscheidung 4). Der Vorschlag aus dem Review #2423, ihn wegzulassen, ist damit überholt.
5. Schnittstelle: Entschieden – eigene Wetterdienst-Schnittstelle, vorerst im Mainserver; Link auf System › Schnittstellen. Offen: Sobald es die Schnittstellenseite für den Wetterdienst gibt, Link direkt auf deren Detailseite.
6. Rechte: Entschieden (Daniel, Review #2418) – eigenes Wetter-Plugin mit namespaced Actions (Entscheidung 1). Offen: technische Plugin-ID und genaue Action-Namen.
7. Testinstanz mit Wassertemperatur-Anbindung für die Abnahme? **Offen**, nötig erst für die Abnahme.
8. Modul-Übersicht: Gruppen und Zuordnung der Module (Inhalte; Alltag und Service; Beteiligung und Engagement; Information und Sicherheit) bestätigen? **Annahme: Vorschlag aus Frame 00.** Leere Gruppen werden ausgeblendet.
9. Icons der Modul-Kacheln: Entschieden (Philipp) – Tabler-Icons, die im Studio eingebunden sind; Auswahl siehe Entscheidung 3. Offen: Auswahl fachlich bestätigen.
