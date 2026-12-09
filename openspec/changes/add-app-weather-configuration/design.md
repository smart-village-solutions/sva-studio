# Technischer Entwurf: Wetter-Einstellungen der App

## Belegter Bestand

Quellenprüfung vom 08.12.2026 ohne Laufzeitabnahme: Studio `origin/main` (`6dd89d4fe`), App `smart-village-app-app` (`4adebd72`), Mainserver `saas` (`4a518b32`). Erste Prüfung am 25.11.2026 gegen App `3bfea58`.

| Pfad / Ort | Verbraucher | Befund |
| --- | --- | --- |
| `globalSettings.settings.weather.showAlerts` | App `src/screens/WeatherScreen.js` Z. 61 (`weather = {}`), Z. 107 | Truthy → Warnungen aus `weatherMap.alerts` (`parseValidAlerts`). Fehlend → keine Warnungen. Erst ab App 4.0.2 ausgewertet; bis 4.0.1 zeigt die App Warnungen immer (`v4.0.1` Z. 92 `parseValidAlerts(weatherMap)` ohne Bedingung). Im Strukturkatalog nur Code-Nachweis, kein Bestandsvorkommen. |
| `globalSettings.settings.waterTemperature.serverUrl` | App `src/queries/waterTemperature.js` Z. 5, 13 | App ruft die URL direkt per `GET` ab; ohne Wert schlägt die Abfrage fehl. Erfolg nur bei `ok && status === 200` (Z. 17). Mainserver unbeteiligt. Im Bestand vorhanden. |
| `globalSettings.settings.waterTemperature.authSecret` | App `src/queries/waterTemperature.js` Z. 6, 10 | Wird als Rohwert im Header `Authorization` gesendet (`headers: { Authorization: authSecret }`), auch wenn er fehlt (dann `undefined`). Wird mit `globalSettings` an jede App ausgeliefert. Im Bestand vorhanden. |
| OpenWeatherMap-Zugang | Mainserver `municipalities.openweathermap_{api_key,lat,lon}`, `app/services/weather_map_service.rb` Z. 8–13 | Nur über das Mainserver-Admin-Formular pflegbar; keine GraphQL-Mutation. Außerhalb dieses Change. |

### Feldregister Wetter (Korrektur Review, Carsten, 08.12.2026)

Einträge nach `add-app-configuration-module-contract` (Entscheidung 1 dort). Mindest-App-Versionen am App-Repo per `git grep` gegen die Tags belegt.

| Feld (Vertrag) | Dokument | Pfad | Feldart | Plugin / Actions | Mindest-App-Version | Beleg |
| --- | --- | --- | --- | --- | --- | --- |
| `weatherAlerts` | `globalSettings` | `settings.weather.showAlerts` | Schalter | `weather` / `weather.appConfiguration.read`, `.update` | 4.0.2 | `v4.0.1`: kein Treffer für `showAlerts`; `v4.0.2`: `WeatherScreen.js` Z. 110 |
| `waterTemperatureUrl` | `globalSettings` | `settings.waterTemperature.serverUrl` | Text (URL) | wie oben | 3.0.0 | `v2.6.1`: kein Treffer für `waterTemperature`; `v3.0.0`: `waterTemperature.js` Z. 5 |
| `waterTemperatureSecret` | `globalSettings` | `settings.waterTemperature.authSecret` | Geheimnis | wie oben | 3.0.0 | `v3.0.0`: `waterTemperature.js` Z. 6 |

### Vorhandener gemeinsamer Abgleich (Ausgangspunkt der Umsetzung)

Der erste schreibende Abschnitt von `add-shared-app-configuration` ist geliefert. Die Umsetzung erweitert genau diesen Pfad und baut keinen zweiten.

| Baustein | Datei | Rolle |
| --- | --- | --- |
| Verträge (zod) | `packages/sva-mainserver/src/app-configuration.ts` | `appConfigurationFieldsSchema` (Projektion je Feld: `missing` / `unsupported` / `value`), `appConfigurationSaveSchema` (`changes`, `baseline`, `choices`), Ergebnis-Typen `saved` / `review` / `unsupported` / `unconfirmed` / `missing` |
| Feldregister und Abgleich | `packages/sva-mainserver/src/server/app-configuration-reconciliation.ts` | `paths` ordnet Feld → JSON-Pfad zu; `readAppConfigurationFields` projiziert; `reconcileAppConfiguration` erkennt Konflikte und schreibt gezielt per `jsonc-parser` (`modify` mit `undefined` entfernt den Schlüssel) |
| Mainserver-Write | `packages/sva-mainserver/src/server/service-internals/service-app-configuration.ts` | Lesen nach ID, Write mit Revisionsprüfung (`REVISION_CONFLICT` → `review`), Readback |
| Server-Funktionen | `apps/sva-studio-react/src/lib/app-configuration-sync-api.ts`, `app-configuration-sync.server.ts` | `readAppConfiguration`, `saveAppConfiguration`, `changeAppConfigurationVariant` |
| Rechte | `apps/sva-studio-react/src/lib/app-configuration-access.ts`, `app-configuration-sync.server.ts` Z. 45–63 | Heute fest Modul `application-workspace`, Actions `application-workspace.settings.read` / `.update`; Varianten zusätzlich `integration.manage`. Wird mit `add-app-configuration-module-contract` auf Rechte je Feld umgestellt. |
| Oberfläche | `apps/sva-studio-react/src/routes/app-configuration/-editor.tsx`, `-form.tsx`, `-variants.tsx` | Seite **Anwendungen → App → App-Konfiguration**: Datei- und Versionswahl, Formular, Konfliktauflösung (`ConflictTable`), Verlassen-Schutz |
| Navigation und Route | `apps/sva-studio-react/src/components/sidebar-primary-items.tsx` (`buildAppConfigurationItems`, Z. 131–138: heute nur mit `appConfigurationReadAccess`), `packages/routing/src/route-paths.ts`, `packages/routing/src/app-admin-route-definitions.ts`, `apps/sva-studio-react/src/routing/app-route-bindings.tsx` | Eintrag in der Gruppe „App“, Route `/app-configuration`, Modul `app` |
| Texte | `apps/sva-studio-react/src/i18n/resources/{de,en}/interfaces.resources.ts` | Namensraum `interfaces.appConfiguration.*` |

## Gestaltungsvorlage (verbindlich)

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Wetter“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=314-1244

| Frame | Inhalt |
| --- | --- |
| 00 · App › Module (Übersicht) | Kacheln aller App-Module in vier Gruppen; Einstieg zur Wetter-Detailseite |
| 01 · Wetter verwalten | Normalzustand, Reiter „Unwetterwarnungen“ |
| 01b · Wassertemperatur | Normalzustand, Reiter „Wassertemperatur“. Figma angepasst am 08.12.2026 (Entscheidung Carsten): Hilfetext am Zugangsschlüssel nach „Oberfläche“, Beschriftung „Zugangsschlüssel (optional)“, „Schlüssel entfernen“ auch bei gesetzter Adresse (Entscheidung 16) |
| 02 · Nicht festgelegt | `showAlerts` fehlt (Reiter „Unwetterwarnungen“) |
| 03 · Adresse ungültig, Schlüssel wird ersetzt | Reiter „Wassertemperatur“: Feldfehler, Passwortfeld für neuen Schlüssel; „Einstellungen speichern“ fehlt, die Speicherleiste nennt den Grund (Entscheidung 15). Figma angepasst am 08.12.2026 (Entscheidung Carsten): Hilfetext und Beschriftung am Zugangsschlüssel wie bei 01b; kein Fehlerzustand „Schlüssel fehlt“ |
| 04 · Konflikt beim Speichern | Abweichende Felder mit Entscheidung je Feld, „Abgleich bestätigen“ |
| 05 · Ohne Schreibrecht | „Wetter ansehen“, alles schreibgeschützt |
| 06 · Smartphone | 390 px; Auswahlfeld „Wetter-Bereiche“ statt Reitern (wie im Live-Studio) |
| 07 · Ältere Version | „App 3.0.0 bis vor 4.0.0“ gewählt (Entscheidung 18; Schalter mit „Wirkt erst ab App 4.0.2.“): gelber Hinweis mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Kasten, Felder schreibgeschützt, keine Aktionen und kein Speichern |
| Dialog · Zugangsschlüssel entfernen | Bestätigung mit destruktiver Primäraktion |
| Notiz | „Bedienung und Barrierefreiheit“ |
| Icon-Vorschläge · App-Module (Tabler) | Gruppe „Reiter“ mit Icons für die Reiter; 17 Modul-Icons als lokale Komponenten `SVA Studio/Icon/<name> (Vorschlag)`; vor Umsetzung in die Komponentenbibliothek übernehmen |

Maßgeblich für das Bedienmuster ist der Live-Stand der Moduleinstellungen im Abfallkalender (Staging, Tab „Einstellungen“, Abschnitt „Störungshinweise in der App“). Bei Abweichungen zwischen Figma-Konzeptseiten und Live-Stand gilt der Live-Stand.

## Entscheidungen

Die Nummern 1–17 sind stabil, andere Modul-Specs verweisen darauf („Wetter, Entscheidung N“). Neue Festlegungen stehen ab Nummer 18.

1. **Eigenes Plugin mit eigenen Rechten (Review Daniel, #2418).** Wetter bekommt ein eigenes Studio-Plugin (Planungskennung `app-weather`; Annahme technische ID `weather`, siehe Offene Frage 6). Es bringt die namespaced Actions `weather.appConfiguration.read` und `weather.appConfiguration.update` mit, die über die bestehende Rollenverwaltung vergeben werden. So lässt sich die Wetterpflege gezielt freigeben. Inhaltsrechte allein erlauben weder Lesen noch Ändern. Zuständigkeit (Korrektur Review, Carsten, 08.12.2026): Das Plugin liefert nur die Rechte. Seite, Route und Feldregister liegen im Host; geschrieben wird über den gemeinsamen Abgleich aus `@sva/sva-mainserver`, es gibt keinen eigenen Writer im Plugin. Der Host prüft die Plugin-Rechte serverseitig, auch bei direkten API-Aufrufen (`docs/reference/static-jsons-mainserver-app.md`).
2. **Rechte nach dem gemeinsamen Vertrag (Korrektur Review, Carsten, 08.12.2026).** Rechte je Feld, Plugin-Aktivierung, Filterung von Projektion, Konflikt und Ergebnis, Ablehnung fremder Felder und die Bindung an den Dokumentnamen regelt `add-app-configuration-module-contract` (Entscheidungen 2–4 dort, ADR-073). Für Wetter gilt: Plugin `weather`, Lesen mit `weather.appConfiguration.read`, Ändern, Konfliktentscheidung und Prüfabruf zusätzlich mit `.update`; Felder laut Feldregister Wetter; Dokumenttyp `globalSettings`. `application-workspace.settings.*` öffnet keine Wetter-Felder. Anlegen und Löschen ganzer `globalSettings`-Varianten bleibt bei `integration.manage`.
3. **Navigation zwei Ebenen (Vorgabe Philipp):** „App“ › „Module“, nicht tiefer. Sidebar-Eintrag „Module“ als Unterpunkt der Gruppe „App“ führt auf die Übersicht `/app-configuration/modules` (Frame 00, Kacheln je Modul, gruppiert nach Themen: Inhalte; Alltag und Service; Beteiligung und Engagement; Information und Sicherheit; Gruppenüberschrift mit Anzahl und Erklärsatz). Die Wetter-Konfiguration ist die Detailseite dahinter: `/app-configuration/modules/weather`, Breadcrumb „Anwendungen / App / Module“, Sidebar-Eintrag „Module“ bleibt ausgewählt. Kacheln: `Card` Density=Compact im Muster der Studio-Startseite (`-home-action-cards.tsx`): Icon-Fläche 48 × 48 (Auswahl-Hintergrund, Icon 24 in Auswahlfarbe), darunter Titel und Beschreibung; vier je Zeile, ganze Kachel als Link. Icons aus `@tabler/icons-react`: Nachrichten `news`, Events `calendar-month`, Orte `map-pin`, Gutscheine `ticket`, Abfall `recycle`, Mängelmelder `message-report`, Wallet `wallet`, ÖPNV und Mobilität `bus`, Wetter `cloud`, Ehrenamt `heart-handshake`, Hinweisgebersystem `shield-lock`, Warnmeldungen `alert-triangle`, Chatbot `message-chatbot`, Ratsinformation `building-bank`, Klima-Taler `leaf`, Beteiligungsprojekte `bulb`, Bürgerbeteiligung `users-group`. Sichtbarkeit von „Module“ und der Übersicht nach `add-app-configuration-module-contract` Entscheidung 4: mit dem Leserecht irgendeines Moduls, also auch nur mit `weather.appConfiguration.read` (Korrektur Review, Carsten, 08.12.2026).
4. **Versionswähler auf jeder Modulseite (Entscheidung Philipp, Call 03.12.2026).** Seitenkopf mit `Select` „App-Version“ aus `add-app-version-selection`. Die Auswahl gilt je Dateiname; der Wähler nennt die Datei `globalSettings`. Standard, Warnung bei Duplikaten und die Meldung für eine nur unversionierte Datei folgen `add-app-version-selection`. Die Seite bearbeitet die gewählte Variante von `globalSettings`.
   - Neueste Variante gewählt: grüner Hinweis (`Alert` Success) „Aktuelle Version – Änderungen gelten für die App ab {{Version}} und alle künftigen Versionen.“
   - Ältere Variante gewählt: gelber Hinweis (`Alert` Warning) „Ältere Version“ mit den Aktionen „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ **im** Hinweiskasten (lokaler Vorschlag `SVA Studio/Alert mit Aktionen (Vorschlag)`, Figma-Seite „App · Versionen“); Felder schreibgeschützt bis zur Freischaltung.
   - Versionsregel, Fehler bei nicht lesbarer Versionsnummer und gesperrter Wechsel bei ungespeicherten Änderungen wie in `add-app-version-selection`.
   - Felder unterhalb ihrer Mindest-App-Version bleiben auch nach der Freischaltung schreibgeschützt (Entscheidung 18).
5. **Ja/Nein als Schalter mit Zustand „nicht festgelegt“ (Vorschlag Carsten, Spec vom 01.12.2026, Abnahme mit #2418).** `showAlerts` wird als Optionszeile mit `Switch` (Layout=Control), fettem Titel „Unwetterwarnungen anzeigen“ und Beschreibung dargestellt. Fehlt der Wert, steht neben dem Titel das Badge „Nicht festgelegt“ und die Beschreibung sagt, was die App dann macht: keine Warnungen (im App-Code festgelegt, ab App 4.0.2). Erst Ein- oder Ausschalten schreibt den Wert. Einen Zurücksetzen-Button gibt es beim Schalter nicht.
6. **Kein Kasten um eine einzelne Option** (Vorgabe Philipp, Huddle 25.11.2026). Abweichend vom Live-Stand, der jede Option einrahmt.
7. **Ein gemeinsames „Einstellungen speichern“** am Seitenende wie live im Abfallkalender; kein „Änderungen verwerfen“. Bei Konflikt heißt die Primäraktion „Abgleich bestätigen“ und ist erst nach der Entscheidung je Feld aktiv.
8. **`authSecret` als neue Feldart „Geheimnis“ (Vorschlag Carsten, Spec vom 01.12.2026, Abnahme mit #2418).** Projektion ohne Wert, nur `missing` / `unsupported` / `set` (Zustand `set` ohne Wert nach `add-app-configuration-module-contract` Entscheidung 6; Korrektur Review, Carsten, 08.12.2026). Anzeige als Badge „Hinterlegt“ / „Nicht hinterlegt“ mit „Schlüssel ersetzen“ (öffnet Passwortfeld mit Anzeigen/Verbergen der eigenen Eingabe) bzw. „Schlüssel hinterlegen“ und „Schlüssel entfernen“ (tertiär; die destruktive Bestätigung liegt im Dialog). Der Wert erscheint nie in Antwort, Konflikttabelle, Fehlermeldung oder Log. `""` und `null` im Bestand siehe Entscheidung 20.
9. **`serverUrl` mit https-Pflicht (Vorschlag Carsten, Spec vom 01.12.2026, Abnahme mit #2418).** Validierung clientseitig und im Save-Schema; Feldfehler über `Field` Validation=Error. Ein ungültiger Bestandswert wird angezeigt, aber nicht automatisch geändert. Genaue Regel siehe Entscheidung 21.
10. **Widgets sind nicht Sache des Moduls (Vorgabe Philipp, in der Spec seit 01.12.2026, Abnahme mit #2418).** Ob und wo ein Widget erscheint, regelt ein eigener Bereich der App-Verwaltung (Startseite). Die Wetter-Seite zeigt dazu nichts an und schreibt nie in `globalSettings.widgets`. Das Modul-Konzept beschreibt nur, wie die Widgets aussehen (siehe „Widget-Darstellung“).
11. **Benötigte Schnittstelle sichtbar machen (Vorgabe Philipp).** Das Wetter-Modul braucht eine eigene Schnittstelle zum Wetterdienst (OpenWeatherMap). Sie wird vorerst im Mainserver gepflegt, künftig unter System › Schnittstellen. Die Seite zeigt oben einen `Alert` (Info) „Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap). Sie wird im Mainserver gepflegt.“ **ohne Link** (Korrektur Review, Carsten, 08.12.2026, wie beim Chatbot): `/interfaces` verlangt `integration.manage` (`packages/routing/src/account-ui.route-definitions.ts` Z. 74–78), und der Wetterdienst wird dort nicht gepflegt. Keine Mainserver-Änderung in diesem Change.
12. **Kein Write ohne Änderung (Vorschlag Carsten, Spec vom 01.12.2026, Abnahme mit #2418)** und keine Default-Anreicherung beim Laden.
13. **Reiter wie die übrigen Modulseiten.** Die Bereiche „Unwetterwarnungen“ und „Wassertemperatur“ sind Reiter mit Icon (`SVA Studio/Tab mit Icon (Vorschlag)`, Icons `alert-triangle` und `temperature`) über einem `TabPanel`, wie im Live-Studio beim Abfallkalender. Auf dem Smartphone ersetzt ein Auswahlfeld „Wetter-Bereiche“ die Reiter. Die Speicherleiste gilt für beide Reiter; ungespeicherte Änderungen bleiben beim Wechsel erhalten, ein Reiter mit Fehler wird beim Speichern markiert.
14. **Einheitliche Feldzeile (gilt für alle Modulseiten).** Jede Einstellung besteht aus Beschriftung, Feld und Hilfetext. Fehlt der Wert in der Datei, verhält sich die App so, wie es in ihrem Code festgelegt ist (siehe Tabelle „Belegter Bestand“); das Studio kennt diese Werte aus der Spec, sie stehen in keiner Datei. Die Seite zeigt dann das Badge „Nicht festgelegt“ neben der Beschriftung, das Feld zeigt dieses Verhalten und der Hilfetext nennt es, z. B. „Noch nicht festgelegt. Die App zeigt den Status dann an.“ Schalter haben keinen Zurücksetzen-Button, man schaltet einfach um. Bei Auswahl-, Zahl- und Textfeldern mit gesetztem Wert steht darunter der tertiäre Button „Festlegung entfernen“; er entfernt den Schlüssel. Zahlenfelder sind einheitlich schmal (480 px inkl. Einheit). Ausnahme Wetter (Korrektur Review, Carsten, 08.12.2026): Die Adresse des Messdienstes wird durch Leeren entfernt, zusammen mit dem Schlüssel (Entscheidung 16); dort gibt es keinen Button „Festlegung entfernen“.
15. **Nur nutzbare Aktionen (Call 03.12.2026).** Buttons erscheinen nur, wenn sie gerade nutzbar sind: mit Schreibrecht, in einer freigeschalteten Version, bei gesetztem Wert („Festlegung entfernen“) und wenn alle geänderten Eingaben gültig sind („Einstellungen speichern“). Statt ausgegrauter Buttons gibt es dann keine; die Speicherleiste nennt den Grund. Felder ohne Schreibrecht oder in einer gesperrten Version bleiben sichtbar und ausgegraut, damit die Werte lesbar sind.
16. **Zugangsschlüssel optional und geprüft (Call 03.12.2026; Pflicht aufgehoben (Entscheidung Carsten, 08.12.2026)).** Ein Schlüssel ist optional. Offene Messdienste ohne Schlüssel lassen sich eintragen, wie in #2196 vorgesehen. Ändert ein Request Adresse oder Schlüssel und ist danach eine Adresse gesetzt, prüft der Server Adresse und Schlüssel vor dem Speichern. Der bisherige Schlüssel wird nie an eine andere Adresse gesendet: Wer die Adresse ändert, gibt im selben Speichern einen neuen Schlüssel ein oder entfernt den Schlüssel. Der Schlüssel kann einzeln entfernt werden, auch wenn die Adresse bleibt; der Prüfabruf läuft dann ohne Schlüssel. Wird die Adresse geleert, werden Adresse und Schlüssel im selben Abgleich entfernt. Bei einer reinen Änderung der Warnungen werden bestehende Temperaturwerte unverändert übernommen und es gibt keinen Prüfabruf.
   - Nach Autorisierung und Konfliktentscheidung führt der Server den Prüfabruf über den bestehenden `fetchPublicHttps` aus `@sva/server-runtime` aus. Die Zielprüfung gilt für die tatsächlich beim Verbindungsaufbau verwendete Adresse, Weiterleitungen werden abgelehnt. Der Abruf hat ein festes kurzes Zeitlimit, prüft nur den HTTP-Status und verwirft den Antwortkörper ohne ihn auszulesen. Ist ein Schlüssel gesetzt, erhält nur der geprüfte Messdienst ihn im Authorization-Header; ohne Schlüssel sendet der Server keinen Authorization-Header (Entscheidung Carsten, 08.12.2026). Fehlgeschlagene Zielprüfung, Netzwerkfehler und nicht erfolgreiche Antworten ergeben dieselbe Meldung und verhindern den Write. Details siehe Entscheidung 22, Ergebnisstatus siehe Entscheidung 19.
17. **Formular auf Weiß (Call 03.12.2026).** Unter den Reitern liegt die graue Fläche (`TabPanel`), darin eine weiße Karte (`Card`) mit Titel, Beschreibung und allen Feldern, wie im Live-Studio beim Abfallkalender. Titel und Beschreibung stehen nur in der Karte, nicht zusätzlich auf der grauen Fläche.
18. **Wirkung je App-Version (Korrektur Review, Carsten, 08.12.2026).** Die Mindest-App-Versionen stehen im Feldregister Wetter: `weatherAlerts` ab 4.0.2, beide Wassertemperatur-Felder ab 3.0.0. Schreibschutz, Hinweis „Wirkt erst ab App {{Version}}.“, Ablehnung `belowMinAppVersion` und der Hinweis „In dieser App-Version gibt es diese Einstellungen noch nicht.“ folgen `add-app-configuration-module-contract` Entscheidung 7. Grenzfälle beim Schalter (Korrektur Review, Carsten, 08.12.2026): Endet die Variante bei oder unter 4.0.2 (`to` ≤ 4.0.2), ist der Schalter schreibgeschützt. Beginnt sie vor 4.0.2 und endet danach (z. B. „ab 4.0.0“), wirkt er nur teilweise: Er bleibt bearbeitbar und zeigt den Hinweis „Wirkt erst ab App 4.0.2.“. In beiden Fällen nennt die Seite nicht „keine Warnungen“ als App-Standard, weil Apps vor 4.0.2 Warnungen immer zeigen.
19. **Ergebnisstatus der Wetter-Seite (Korrektur Review, Carsten, 08.12.2026).** Zusätzlich zu den Status des gemeinsamen Pfads gelten `rejected` und `invalid` nach `add-app-configuration-module-contract` Entscheidung 5. Die Kombinationsregel für Adresse und Schlüssel ergibt `invalid` mit Feldfehler an `waterTemperatureSecret`, nicht `rejected` (Korrektur Review, Carsten, 08.12.2026). Sie gilt nach den Konfliktentscheidungen, ohne Prüfabruf und ohne Write:
   - `addressNeedsNewSecret`: Die Adresse wird geändert, ein alter Schlüssel ist hinterlegt, und der Request setzt weder einen neuen Schlüssel noch entfernt er den Schlüssel. So geht der alte Schlüssel nie an eine neue Adresse.
   - `addressChanged`: Der Request setzt einen neuen Schlüssel ohne eigene Adresse, aber ein anderer Schreiber hat die Adresse seit dem Laden geändert. So geht ein neuer Schlüssel nie an eine Adresse, die der Redakteur nicht gesehen hat (Umsetzungsentscheidung 27).
   Die früheren Gründe `secretRequired` und `secretWithAddress` entfallen (Entscheidung Carsten, 08.12.2026): Eine Adresse ohne Schlüssel ist erlaubt, und der Schlüssel darf bei bleibender Adresse entfernt werden.
   Verstöße gegen Adress- oder Schlüsselformat ergeben ebenfalls `invalid` mit dem betroffenen Feld. Einziger modulspezifischer Grund für `rejected` ist `checkFailed`: Prüfabruf fehlgeschlagen (Zielprüfung, Netzwerk, Zeitlimit, Status ≠ 200), ohne Write. Die Seite zeigt den Feldfehler am „Zugangsschlüssel“ mit Reitermarkierung und `checkFailed` als Meldung „Messdienst konnte nicht geprüft werden.“
20. **`""` und `null` wie fehlend (Korrektur Review, Carsten, 08.12.2026).** `authSecret` und `serverUrl` mit `""` oder `null` projiziert der Server als `missing`, nicht als `unsupported`. Die App verhält sich dabei wie ohne Angabe (Abruf ohne Adresse schlägt fehl, Header ohne Schlüssel). So bleiben Leeren der Adresse und Entfernen des Schlüssels möglich; der heutige Abgleich blockiert jede Änderung an einem `unsupported`-Feld (`app-configuration-reconciliation.ts` Z. 73–79).
21. **Regel für die Adresse (Korrektur Review, Carsten, 08.12.2026).** Eine geänderte `serverUrl` ist eine absolute URL mit Schema `https`, ohne Benutzername und Passwort, höchstens 2048 Zeichen. Die Regel gilt gleich im Client und im Save-Schema; `fetchPublicHttps` lehnt Zugangsdaten in der URL zwar ab (`public-https-fetch.server.ts` Z. 60–61), aber erst beim Prüfabruf.
22. **Prüfabruf wie die App (Korrektur Review, Carsten, 08.12.2026).** `GET` auf die Adresse mit Header `Authorization: <Schlüssel>` als Rohwert ohne Präfix, wie `waterTemperature.js` Z. 10. Der Header geht nur mit, wenn nach dem Speichern ein Schlüssel gesetzt ist; ohne Schlüssel entfällt er (Entscheidung Carsten, 08.12.2026). Erfolg ist nur Status 200, wie in der App (Z. 17); andere 2xx gelten als fehlgeschlagen. Ein neu eingegebener Schlüssel hat 1 bis 1024 Zeichen und keine Steuerzeichen (U+0000–U+001F, U+007F, also auch kein CR/LF), damit er nicht in Header-Zeilen ausbricht.
23. **Fehlende `globalSettings` (Korrektur Review, Carsten, 08.12.2026).** Fehlt die Datei für die App oder ist sie nicht lesbar, gilt `add-app-configuration-module-contract` Entscheidung 9: nur Hinweis, keine Felder, Speicherleiste „Keine Änderungen“. Das Studio legt die Datei nicht an (Entscheidung Carsten, 08.12.2026).

## Vertragsänderungen in `packages/sva-mainserver/src/app-configuration.ts`

Die Schemas werden nach `add-app-configuration-module-contract` aus dem Feldregister erzeugt (alle Felder optional, `.strict()`). Wetter liefert dafür diese Feldarten und Save-Regeln:

```ts
const secretField = z.union([
  unavailableField,
  z.object({ state: z.literal('set') }).strict(),
]);
const stringField = z.union([
  unavailableField,
  z.object({ state: z.literal('value'), value: z.string() }).strict(),
]);
const httpsUrl = z.string().trim().max(2048).url().refine((v) => {
  const url = new URL(v);
  return url.protocol === 'https:' && !url.username && !url.password;
});
const secretValue = z.string().min(1).max(1024).regex(/^[^\u0000-\u001F\u007F]+$/);

// Änderungsarten nach Vertrag Entscheidung 6: Wert setzen oder Schlüssel entfernen, nie `null`.
const setOnly = <T extends z.ZodTypeAny>(value: T) => z.object({ set: value }).strict();
const setOrRemove = <T extends z.ZodTypeAny>(value: T) =>
  z.union([setOnly(value), z.object({ remove: z.literal(true) }).strict()]);

// Registereinträge (Feldregister Wetter):
weatherAlerts: booleanField,          // Save: setOnly(z.boolean()), Schalter ohne Zurücksetzen (Entscheidung 14)
waterTemperatureUrl: stringField,     // Save: setOrRemove(httpsUrl), Leeren = remove
waterTemperatureSecret: secretField,  // Save: setOrRemove(secretValue)
```

Änderungsarten (Korrektur Review, Carsten, 08.12.2026): Das Save-Schema nimmt kein `.nullable()` mehr an. Leeren der Adresse sendet `{ remove: true }` für Adresse und Schlüssel, „Schlüssel entfernen“ `{ remove: true }` für den Schlüssel. Die Seite schreibt nie `null`.

## Abgleich in `app-configuration-reconciliation.ts`

- Pfade laut Feldregister Wetter.
- Projektion: `weatherAlerts` wie `alternativeLocation`; `waterTemperatureUrl` gültig bei `typeof value === 'string'` und nicht leer, `""` und `null` → `missing`; `waterTemperatureSecret` liefert `{ state: 'set' }` bei nicht leerem String, `missing` bei fehlendem Schlüssel, `""` oder `null`, sonst `unsupported`. Der Wert wird nie zurückgegeben.
- `reconcileAppConfiguration`, Sonderregel für das Geheimnis (es gibt keinen Vergleichswert im Browser):
  - geändert, wenn `changes.waterTemperatureSecret !== undefined`;
  - Konflikt, wenn der aktuelle Zustand vom Baseline-Zustand abweicht **oder** `revision !== baselineRevision` (die Revision ist der einzige Hinweis, dass ein anderer den Wert verändert haben kann);
  - bei `choices.waterTemperatureSecret === 'mainserver'` bleibt der Wert unverändert.
- Nach den Konfliktentscheidungen prüft der Server die Kombination aus Adresse und Schlüssel (Entscheidung 19) und erst danach den Prüfabruf.
- Ein Zwischen-Container (`settings.weather`, `settings.waterTemperature`), der kein Objekt ist, ergibt wie bisher `unsupported`; keine Konvertierung.
- `modify` legt fehlende Container an und entfernt bei Entfernen nur den Blatt-Schlüssel; leere Container bleiben stehen.

## Oberfläche

Neue Übersichtsseite `/app-configuration/modules` (Frame 00) und Detailseite `/app-configuration/modules/weather` mit Formular `apps/sva-studio-react/src/routes/app-configuration/-weather-form.tsx` (technisch nach dem Muster von `-form.tsx`, gestalterisch nach der Figma-Seite „App · Wetter“). Versionswähler im Seitenkopf (siehe Entscheidung 4). Das bestehende Formular „Allgemein/Design“ zeigt die Wetter-Felder nicht.

Aufbau (entspricht Frame 01):

1. Breadcrumb „Anwendungen / App / Module“, `StudioPageTitle` „Wetter“ (ohne Schreibrecht: „Wetter ansehen“) mit Hilfe-Symbol (`Help` Layout=Icon, wie live bei „Abfallkalender“), ein Beschreibungssatz, darunter der Versionswähler „App-Version“ und der Hinweis zur gewählten Version (Entscheidung 4)
2. Block **Benötigte Schnittstelle**: `Alert` (Info) „Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap). Sie wird im Mainserver gepflegt.“, ohne Link (Entscheidung 11)
3. Reiter **Unwetterwarnungen** und **Wassertemperatur** (Entscheidung 13). Im `TabPanel` liegt je Reiter eine weiße `Card` mit Titel und Erklärsatz (Entscheidung 17). Reiter **Unwetterwarnungen**:
   - Optionszeile: `Switch` (Layout=Control) + Titel „Unwetterwarnungen anzeigen“ + Beschreibung; bei fehlendem Wert Badge „Nicht festgelegt“ und Hinweis, was die App ohne Angabe macht (keine Warnungen); kein Zurücksetzen-Button. Bei Varianten mit `to` ≤ 4.0.2 schreibgeschützt mit „Wirkt erst ab App 4.0.2.“; bei Varianten, die vor 4.0.2 beginnen und danach enden, bearbeitbar mit demselben Hinweis und ohne „keine Warnungen“ im Hilfetext (Entscheidung 18, Korrektur Review, Carsten, 08.12.2026)
4. Reiter **Wassertemperatur**:
   - Erklärsatz: „Ob und wo das Widget erscheint, wird in der Startseiten-Verwaltung der App festgelegt.“
   - `Field` „Adresse des Messdienstes“ mit Hilfe „Muss mit https:// beginnen. Leer lassen entfernt Adresse und Zugangsschlüssel.“ Kein Button „Festlegung entfernen“ (Entscheidung 14).
   - „Zugangsschlüssel (optional)“ (`FieldText` Label) + `Badge` „Hinterlegt“ / „Nicht hinterlegt“ + sekundärer Button „Schlüssel ersetzen“ bzw. „Schlüssel hinterlegen“ + tertiärer Button „Schlüssel entfernen“ bei hinterlegtem Schlüssel, auch bei gesetzter Adresse; `FieldText` Help „Nur nötig, wenn der Messdienst einen Schlüssel verlangt. Vor dem Speichern prüft das Studio Adresse und Schlüssel beim Messdienst. Der Schlüssel wird nie angezeigt.“ (Entscheidung Carsten, 08.12.2026)
   - beim Ersetzen: zusätzliches Feld „Neuer Zugangsschlüssel“ (Passwort mit Anzeigen), Badge „Wird beim Speichern ersetzt“, Button „Ersetzen abbrechen“
   - `Alert` (Warning) „Der Schlüssel ist nicht geheim“
5. Speicherleiste: Statuszeile („Alle Änderungen gespeichert …“ / „Ungespeicherte Änderungen …“ / „Nicht gespeichert · Konflikt …“ / Grund, warum nicht gespeichert werden kann) + Primäraktion „Einstellungen speichern“ bzw. „Abgleich bestätigen“, nur wenn nutzbar (Entscheidung 15)
6. Dialog „Zugangsschlüssel entfernen?“ (`Dialog` Intent=Destructive)

Konfliktdarstellung (Frame 04): `Alert` (Error) über der Speicherleiste, Card „Abweichende Felder“ mit Stand beim Laden, eigener Änderung und Mainserver-Stand je Feld sowie je Feld einer Auswahl „Meine Änderung“ / „Stand im Mainserver“. Beim Geheimnis nur Zustände, nie Werte. Verlassen-Schutz über `useStudioEditorLeaveGuard`.

Ergebniszustände: gespeichert, Konflikt, `unsupported`, `unconfirmed`, `missing` aus dem gemeinsamen Pfad; dazu `rejected` mit den Gründen aus Entscheidung 19 und des Vertrags sowie `invalid` mit Feldfehlern (Entscheidung 19). Alle Texte unter `interfaces.appConfiguration.weather.*` in DE und EN.

## Widget-Darstellung (nur Beschreibung, Pflege in der Startseiten-Verwaltung)

Laut App-Code (`src/components/widgets/`, App `4adebd72`):

- **`weather`** (`WeatherWidget.tsx`): zeigt aktuelle Temperatur und Wetter-Icon aus `weatherMap.current`, Beschriftung aus `text` des Widget-Eintrags; Tippen öffnet die Wetter-Seite der App.
- **`water`** (`WaterTemperatureWidget.tsx`): zeigt die Wassertemperatur vom Messdienst mit Beschriftung `text`, sonst `texts.widgets.water` (Z. 33). Tippen öffnet eine Html-Seite mit dem Titel `additionalProps.staticContentTitle`, sonst `texts.waterTemperature.headerTitle` (Z. 18).

Diese Werte liegen je Platzierung in `globalSettings.widgets[*]` und gehören zur Startseiten-Verwaltung.

## Risiken / Trade-offs

- Die Wassertemperatur-Einstellungen wirken nur, wenn das Widget auf der Startseite eingebunden ist. Die Seite weist im Erklärsatz darauf hin, zeigt den Status aber bewusst nicht (Zuständigkeit Startseite).
- Der Warnungen-Schalter kann „an“ zeigen, ohne dass Warnungen erscheinen, wenn der Mainserver keine OpenWeatherMap-Daten liefert. Der Hilfetext benennt die Abhängigkeit.
- Apps vor 4.0.2 zeigen Warnungen immer; der Schalter wirkt dort nicht. Er ist schreibgeschützt, wenn die Variante ganz vor 4.0.2 liegt, und wirkt nur teilweise, wenn sie über 4.0.2 hinweg reicht (Entscheidung 18).
- Beim Geheimnis meldet jede fremde Änderung am Dokument einen Konflikt, auch wenn der Schlüssel selbst unverändert blieb. Das ist gewollt: ohne Vergleichswert ist das die sichere Seite.
- `authSecret` bleibt öffentlich in `globalSettings`, weil die App ihn dort liest. Das Studio ändert das nicht, erzwingt aber auch keinen Schlüssel mehr (Entscheidung Carsten, 08.12.2026).
- Die App-Wirkung von Warnungen ist auf Dev schwer zu erzwingen. Speicherung und App-Wirkung werden getrennt nachgewiesen.

## Offene Fragen (Umsetzung startet mit den markierten Annahmen)

1. Navigation: Entschieden – „App“ › „Module“ › Detailseite. „System › Module“ (Plugin-Verwaltung) heißt künftig „Packages“ (Call 03.12.2026), damit es nur einen Eintrag „Module“ gibt.
2. Widgets: Entschieden – Startseiten-Verwaltung regelt Platzierung. Offen: Welche Darstellungsoptionen der Widgets „weather“ und „water“ soll die Startseiten-Verwaltung anbieten (heute `text` und `additionalProps` je Eintrag)?
3. `authSecret` Pflicht, sobald `serverUrl` gesetzt ist: Entschieden – nein (Entscheidung Carsten, 08.12.2026). Der Schlüssel ist optional; Adresse und Schlüssel werden bei jeder Änderung vor dem Speichern geprüft (Entscheidung 16). Öffentliche Auslieferung des Schlüssels als eigener Sicherheitsauftrag? **Offen**, nicht Teil dieses Change.
4. Versionen: Entschieden (Philipp, Call 03.12.2026) – Versionswähler auf jeder Modulseite (Entscheidung 4). Der Vorschlag aus dem Review #2423, ihn wegzulassen, ist damit überholt.
5. Schnittstelle: Entschieden – eigene Wetterdienst-Schnittstelle, vorerst im Mainserver; Info-Hinweis ohne Link (Entscheidung 11). Offen: Sobald der Wetterdienst unter System › Schnittstellen gepflegt wird und die Seite für Wetter-Redakteure erreichbar ist, einen Link ergänzen.
6. Rechte: Entschieden (Daniel, Review #2418) – eigenes Wetter-Plugin mit namespaced Actions (Entscheidung 1). **Annahme:** Plugin-ID `weather`, Actions `weather.appConfiguration.read` und `weather.appConfiguration.update`; die Spec nutzt diese Namen, bis sie bestätigt oder ersetzt werden.
7. Testinstanz mit Wassertemperatur-Anbindung für die Abnahme? **Offen**, nötig erst für die Abnahme.
8. Modul-Übersicht: Gruppen und Zuordnung der Module (Inhalte; Alltag und Service; Beteiligung und Engagement; Information und Sicherheit) bestätigen? **Annahme: Vorschlag aus Frame 00.** Leere Gruppen werden ausgeblendet.
9. Icons der Modul-Kacheln: Entschieden (Philipp) – Tabler-Icons, die im Studio eingebunden sind; Auswahl siehe Entscheidung 3. Offen: Auswahl fachlich bestätigen.
10. Pflicht-Schlüssel beibehalten? Entschieden: kein Pflicht-Schlüssel (Entscheidung Carsten, 08.12.2026). Siehe Entscheidung 16.

## Umsetzungsentscheidungen

Festgehalten während der Umsetzung (Branch `feature/2196-app-weather-configuration`). „Technisch“ = Vorgabe der Umsetzung ohne fachliche Wirkung. Die Fassung vom 08.12.2026 wurde am 09.12.2026 an die überarbeitete Spec (PR #2501) und den Vertrag `add-app-configuration-module-contract` angepasst; überholte Punkte (Rechtebereiche je Scope, Status `unverified`, Pflicht-Schlüssel, getrennte Konfliktentscheidung) sind entfallen.

1. **Plugin-ID und Actions (08.12.2026, entschieden durch @dev11heidi):** technische ID `weather`, Actions `weather.appConfiguration.read` und `weather.appConfiguration.update` (Planungsnamen aus dieser Spec). Das Paket `packages/plugin-weather` bringt nur Rechte und Modul-IAM-Vertrag mit, keine eigenen Routen. Die Namen werden in `iam.permissions` gespeichert; eine spätere Umbenennung erfordert eine Datenmigration.
2. **„System › Module“ heißt „Packages“ (08.12.2026, entschieden durch @dev11heidi, Grundlage: Call 03.12.2026, offene Frage 1):** Der Seitenleisten-Eintrag `/modules` unter System heißt in DE und EN „Packages“, damit es nur einen Eintrag „Module“ gibt.
3. **Feldregister und Rechte (09.12.2026, nach Vertrag):** Die drei Wetter-Felder stehen im Register `packages/sva-mainserver/src/app-configuration-register.ts` (siehe Vertrag, Umsetzungsentscheidung 1). Der Host prüft Rechte je Feld (`resolveGrants` in `apps/sva-studio-react/src/lib/app-configuration-sync.server.ts`).
4. **Leere Werte (09.12.2026, aus Entscheidung 20):** `""` und `null` bei Adresse und Schlüssel ergeben `missing`. `null` bei `showAlerts` ergibt den Zustand `null`; die Seite zeigt ihn wie „Nicht festgelegt“, Ein- oder Ausschalten schreibt einen Wert (technisch).
5. **Adresse leeren (09.12.2026, technisch, aus Entscheidung 16):** Die Seite sendet beim Leeren der Adresse `{ remove: true }` für Adresse und, falls hinterlegt, Schlüssel; ein bereits eingegebener neuer Schlüssel wird dabei verworfen. Zusätzlich entfernt der Abgleich einen hinterlegten Schlüssel selbst, wenn nach den Konfliktentscheidungen die Adresse entfernt wird, auch bei einem direkten API-Aufruf nur mit der Adresse.
6. **Prüfabruf (09.12.2026, technisch, aus Entscheidung 22):** Zeitlimit 5 Sekunden. Der Abruf läuft im Service nach Validierung, Dokumentbindung, Mindest-App-Version und Konfliktentscheidung, direkt vor dem Write, und nur, wenn sich Adresse oder Schlüssel ändern und danach eine Adresse gesetzt ist.
7. **Routen und Dokumentationsseiten (09.12.2026, technisch):** `appModules` (`/app-configuration/modules`) verlangt Modul `app` und eines der Modul-Leserechte (`appModuleReadPermissions` in `packages/routing/src/app-admin-route-definitions.ts`), `appModuleWeather` zusätzlich Modul `weather` und `weather.appConfiguration.read`. Abweichend von Task 2.2 haben beide Seiten eigene Dokumentationsseiten `mobile-app.modules` und `mobile-app.modules.weather`, weil der Seitenkatalog jede ID nur einmal erlaubt (`createDocumentationPageCatalog`); `mobile-app.configuration` gehört weiter zu `/app-configuration`.
8. **Lokale Entwicklung (08.12.2026, technisch):** Der Dev-Auth-Mock-User erhält die beiden Wetter-Rechte.
9. **Text „Benötigte Schnittstelle“ (09.12.2026, nach Spec):** Titel „Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap)“, Text „Sie wird im Mainserver gepflegt.“ wie in Entscheidung 11; die längere Beschreibung aus Frame 01 nennt noch System › Schnittstellen und gilt als überholt.
10. **Ausstehendes Entfernen des Schlüssels (09.12.2026, technisch, Muster „Wird beim Speichern ersetzt“):** Nach der Bestätigung im Dialog zeigt das Badge „Wird beim Speichern entfernt“ mit „Entfernen abbrechen“; entfernt wird erst beim Speichern. Dasselbe Badge erscheint, wenn das Leeren der Adresse den Schlüssel mit entfernt.
11. **Schreibschutz ohne `.update` (09.12.2026, nach Frame 05):** Titel „Wetter ansehen“, Hinweis „Nur lesen“ mit dem Rechtenamen „Wetter-Einstellungen der App bearbeiten“, keine Speicherleiste.
12. **Speicherleiste (09.12.2026, nach Frames 01, 03, 04, 07 und Entscheidung 15):** „Alle Änderungen gespeichert · zuletzt geprüft im Mainserver“, „Ungespeicherte Änderungen“ (mit Button), „Ungespeicherte Änderungen · Speichern erst nach Korrektur der markierten Felder möglich“ (ohne Button), „Nicht gespeichert · Konflikt muss zuerst aufgelöst werden“ mit „Abgleich bestätigen“, deaktiviert bis zur Entscheidung je Feld (Entscheidung 7, Frame 04), und „Keine Änderungen“ in einer gesperrten Version. Ergebnis und Fehlermeldung stehen in der Speicherleiste über der Statuszeile (Figma V6).
13. **Clientseitige Prüfung (09.12.2026, technisch, aus Entscheidung 21/22):** Die Seite prüft Adresse und Schlüssel mit eigenen Meldungen (Schema, Benutzername/Passwort, Länge; leer, Länge, Steuerzeichen) und zusätzlich mit der Save-Regel des Registers, damit Client und Server dieselbe Regel anwenden.
14. **Modul-Übersicht (09.12.2026, technisch, aus Task 3.1 und Entscheidung 3):** Die Gruppen stehen als feste Liste im Code, die Kacheln in `appModuleTiles` (`-modules-page.tsx`). Es gibt nur Kacheln für Module mit Detailseite; aus den 17 Icons ist daher vorerst nur `cloud` (Wetter) im Code, die übrigen kommen mit ihren Modulen (Task 0.1 teilweise). Die Icon-Fläche nutzt die Auswahlfarben (`bg-status-info`).
15. **Gemeinsame Bausteine (09.12.2026, technisch):** `StudioNotice` in `@sva/studio-ui-react` setzt `SVA Studio/Alert mit Aktionen (Vorschlag)` um (Töne Erfolg, Info, Warnung, Fehler; Aktionen im Kasten). Info nutzt die neuen Tokens `status-info` / `status-info-foreground`, die auf die Auswahlfarben des Themes zeigen. `StudioDetailTabIcon` kennt `alert` und `temperature`; `StudioConfirmDialog` erhält `confirmVariant` für den primären „Für ältere Version speichern“.
16. **Client-sicherer Einstieg (09.12.2026, technisch):** Register, Schemas und Versionsbereiche sind zusätzlich über `@sva/sva-mainserver/app-configuration` erreichbar. Die App lädt `@sva/sva-mainserver` sonst nur dynamisch; der neue reine Einstieg steht wie `@sva/routing/documentation` in `checkDynamicDependenciesExceptions` (`eslint.config.mjs`).
17. **Dateiaufteilung (09.12.2026, technisch, Komplexitäts-Gate):** Die Seite besteht aus `-weather-page.tsx` (Zustände), `-weather-form.tsx` (Formular und Speichern), `-weather-cards.tsx` (Karten und Schlüsselfeld) und `-weather-draft.ts` (Entwurf, Prüfungen, Konfliktzeilen). Gemeinsame Bausteine stehen in `-module-page.tsx` (Version, Lesen, Abweichungshinweis) und `-module-save.tsx` (Konfliktkarte, Speicherleiste, Fehlertexte); Texte des Bereichs in `i18n/resources/{de,en}/app-configuration.resources.ts`.
18. **Geänderte Revision ohne Feldkonflikt (09.12.2026, technisch; Wortlaut offen für die Fachseite):** Hat sich der Stand im Mainserver geändert, ohne einer eigenen Änderung zu widersprechen, liefert der Abgleich `review` ohne Konfliktfelder („zur erneuten Prüfung“, Change `add-shared-app-configuration`). Die Seite zeigt dann statt der leeren Karte „Abweichende Felder“ einen Warnhinweis „Der Stand im Mainserver hat sich inzwischen geändert“ mit „Ihre Änderungen widersprechen ihm nicht. Andere Änderungen im Mainserver bleiben erhalten. Bestätigen Sie den Abgleich, um zu speichern.“ und die Statuszeile „Nicht gespeichert · Abgleich muss zuerst bestätigt werden“. Gefunden beim Browser-Test.
19. **Plugin-Einstieg `descriptor.ts` (09.12.2026, technisch):** Die Plugin-Erkennung des Hosts lädt nur `src/plugin.tsx` oder `src/descriptor.ts`. Das Wetter-Plugin nutzt deshalb `src/descriptor.ts` (wie `plugin-search`); ein Test in `plugin-catalog.server.test.ts` sichert, dass Modul und IAM-Vertrag `weather` geladen werden. Gefunden beim Browser-Test („Unbekanntes Modul“).
20. **Reiterleiste ohne senkrechten Scrollbalken (09.12.2026, technisch):** Der aktive Reiter ragt mit `mb-[-1px]` einen Pixel über die Leiste; mit `overflow-x-auto` erschien dadurch ein senkrechter Scrollbalken. `StudioDetailTabsTriggerList` erhält `overflow-y-hidden pb-px`. Betrifft alle Detailseiten mit Reitern.
21. **Lokaler Browser-Test mit Mock-Mainserver (09.12.2026, technisch):** Lokal ist keine Mainserver-Anbindung möglich, weil nur öffentliche Adressen zugelassen sind. Für den Test liefen ein Mock-Mainserver und zwei lokale Ausnahmen in `upstream-url-validation.ts` und im Prüfabruf; beides wurde danach zurückgesetzt und ist nicht Teil des Changes.
22. **Adresse leeren entfernt jeden Schlüssel (09.12.2026, Spec „Adresse leeren“ und „Leerer Schlüssel im Bestand“; gefunden im Code-Review):** Der Server entfernt beim Leeren der Adresse den Schlüssel immer, auch einen gespeicherten `""`/`null` und einen im selben Request gesendeten neuen Schlüssel (nur per direktem API-Aufruf möglich; der Client verwirft ihn nach Entscheidung 5). Das Entfernen eines Geheimnisses zählt immer als Änderung, damit `""`/`null` tatsächlich verschwinden. Ein Pfad, der im aktuellen Rohtext fehlt, wird beim Entfernen übersprungen; vorher brach das Schreiben mit „Can not delete in empty document“ ab, wenn der Schlüssel extern entfernt und im Konflikt „Meine Änderung“ gewählt wurde.
23. **Abgleich bleibt nach `invalid` bedienbar (09.12.2026, technisch nach Entscheidung 15; gefunden im Code-Review):** Liefert der Server während eines Abgleichs `invalid` (z. B. `addressNeedsNewSecret` nach der Konfliktentscheidung), ist „Abgleich bestätigen“ deaktiviert und die Statuszeile nennt die Korrektur. Eine neue Konfliktentscheidung löscht den Serverfehler, weil sie die Kombination gültig machen kann.
24. **Leere Modul-Übersicht (09.12.2026, technisch; Wortlaut offen für die Fachseite):** Ohne erlaubtes aktives Modul zeigt die Übersicht den Hinweis „Kein App-Modul verfügbar“ statt einer leeren Seite.
25. **Abgewiesenes Speichern (09.12.2026, technisch):** Eine Ablehnung vor dem Schreiben (`denied`, z. B. abgelaufene Anmeldung oder fehlendes Recht) meldet „Nichts gespeichert …“ statt des Textes für einen unbestätigten Stand.
26. **Barrierefreiheit und Laden (09.12.2026, technisch):** Der Serverfehler am Zugangsschlüssel ist über `aria-describedby` an die Gruppe gebunden und wird als `alert` angesagt. Solange die Versionen geladen werden, zeigt die Seite „Einstellungen werden geladen …“.
27. **Neuer Schlüssel bei fremd geänderter Adresse (09.12.2026, entschieden durch @dev11heidi; gefunden im Code-Review):** Setzt ein Request einen neuen Schlüssel ohne eigene Adresse und hat ein anderer Schreiber die Adresse seit dem Laden geändert, antwortet der Server nach den Konfliktentscheidungen mit `invalid`, Feldfehler `addressChanged` am Schlüssel, ohne Prüfabruf und Write. Die Seite bittet, neu zu laden und den Schlüssel für die aktuelle Adresse einzugeben. Verworfen: die aktuelle Adresse nur in der Konfliktzeile nennen, oder die Adresse zusätzlich als Konfliktfeld vorlegen.
28. **Schlüssel nur aus sichtbarem ASCII (09.12.2026, entschieden durch @dev11heidi; gefunden im Code-Review):** Zeichen außerhalb von ASCII lassen sich nicht als HTTP-Header senden; der Prüfabruf scheiterte dann mit der allgemeinen Meldung, und ohne Adresse wurde der Schlüssel gespeichert. Erlaubt sind nun 1 bis 1024 Zeichen von U+0021 bis U+007E, Leerzeichen nur innerhalb; Client und Save-Schema nutzen dieselbe Regel aus dem Register, der Client wählt nur die Meldung.
29. **Weitere Befunde aus dem Code-Review (09.12.2026, technisch):** (a) Das bisherige Formular „App-Konfiguration“ prüft die Zeilenzahl nur bei Änderung und ohne Browser-Validierung (`noValidate`); ein gespeicherter Wert außerhalb der Grenzen sperrt das Speichern anderer Felder nicht mehr (Vertrag, Aufgabe 1.5). Ein vom Server abgelehnter Wert wird dort am Feld markiert. (b) Ein doppelter Schlüssel macht nur die Felder auf seinem Pfad `unsupported`, nicht die ganze Datei unlesbar (Vertrag, Entwurf 6).

