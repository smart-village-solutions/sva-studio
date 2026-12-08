# Technischer Entwurf: Chatbot

## Belegter Bestand

Quellenprüfung vom 03.12.2026 ohne Laufzeitabnahme: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`, App 5.0.0; Vertrag gleich in `v4.3.0`), Mainserver `saas` (`4a518b32`).

| Datei / Pfad | Verbraucher | Wirkung | Ohne Angabe (im App-Code) | Einstufung |
| --- | --- | --- | --- | --- |
| `globalSettings` `settings.chatbotType` | `ChatbotScreen.tsx` Z. 29–38 | wählt die Datei `<Typ>-chatbotSettings` | Datei wird nicht geladen; Screen zeigt „Chatbot-Konfiguration nicht verfügbar. Bitte kontaktieren Sie den Administrator.“ (`ChatbotScreen.tsx` Z. 94–96, `texts.js` Z. 222–223) | editierbar (Schalter „Chatbot nutzen“: an = `viind`) |
| `viind-chatbotSettings` `socketUrl` | `Chatbot.ts` Z. 127 | Adresse des Chatbot-Servers, App verbindet sich direkt | keine Verbindung, Fehlerzustand mit „Erneut versuchen“ (`ChatbotScreen.tsx` Z. 102–118; **Annahme**, Verhalten von `io(undefined)` nicht geprüft) | editierbar (Pflicht) |
| `socketPath` | `Chatbot.ts` Z. 128 | Socket.IO-Pfad, muss zum Chatbot-Server passen | Standard der Bibliothek `socket.io-client` 4.x: `/socket.io/` (socket.io/docs/v4/client-options, Option `path`) | editierbar |
| `customerId` | `Chatbot.ts` Z. 105–110, 179–185 | geht mit jeder Nachricht als `customer_id` an den Dienst | wird leer mitgeschickt, Reaktion des Dienstes unbekannt | editierbar (Pflicht) |
| `initPayload` | `Chatbot.ts` Z. 166–188 | wird nach `session_confirm` einmal gesendet und als Nachricht des Nutzers angezeigt | Chat beginnt leer | editierbar |
| `inputHint` | `ChatbotScreen.tsx` Z. 135 | Platzhalter im Eingabefeld | „Nachricht eingeben...“ (`texts.js` Z. 227) | editierbar |
| `showAvatar` | `ChatbotScreen.tsx` Z. 136, `Chat.js` Z. 254–256 | Avatar neben Bot-Nachrichten | an (`?? true`) | editierbar (Schalter) |
| `title` | `Chatbot.ts` Z. 54–57, `VolunteerAvatar.tsx` Z. 23–29 | nur als Initialen im Avatar | „Bot“ → Avatar „B“ | editierbar |
| `subtitle` | kein Verbraucher (`docs/CHATBOT.md` Z. 104: „currently unused in UI“) | – | – | erhalten |
| `devtoolsListenAddress` | kein Verbraucher, nicht im Typ `ChatbotConfig` (`src/types/Chatbot.ts` Z. 8–17) | – | – | erhalten (PRÜFEN bleibt) |

Studio heute: `packages/sva-mainserver/src/app-configuration.ts` Z. 25–30 kennt nur `alternativeLocation` und `tileTitleLines`; der erste Schreibabschnitt von #2180 deckt nur `globalSettings` ab. Das Update einer statischen Datei nach ID ohne Namensänderung kann der Mainserver (`app/graphql/mutations/create_or_update_static_content.rb` Z. 24).

## Gestaltungsvorlage (verbindlich)

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Chatbot“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=553-11127

| Frame | Inhalt |
| --- | --- |
| 01 · Verbindung | Hinweis „Benötigte Schnittstelle“, Reiter „Verbindung“: Schalter „Chatbot nutzen“ an, Adresse, Pfad „Nicht festgelegt“, Kundenkennung |
| 02 · Darstellung | Name des Chatbots, Schalter „Avatar anzeigen“, Platzhalter „Nicht festgelegt“, Startnachricht |
| 03 · Chatbot aus | Schalter „Chatbot nutzen“ aus, Info „Der Chatbot ist aus. Schalten Sie ihn ein, um die Verbindung einzutragen.“, übrige Felder ausgeblendet |
| 04 · Ältere Version (App 4.3.0 bis vor 5.0.0) | gelber Hinweis mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Kasten, Felder schreibgeschützt, keine Aktionen und kein Speichern |
| 05 · Smartphone | Auswahlfeld „Chatbot-Bereiche“ statt Reitern |
| 06 · Feldfehler | Adresse ohne `https://`: Feldfehler, Leiste „Ungespeicherte Änderungen · Speichern erst nach Korrektur der Adresse möglich“, kein „Einstellungen speichern“ |

Ohne Schreibrecht und Konflikt wie „App · Orte“ (03) und „App · Wetter“ (04).

## Entscheidungen

1. **Muster wie Wetter.** Eigenes Plugin (neu anzulegen, mit Registrierung im Plugin-Katalog, Aktivierung und Rollenverwaltung) mit `chatbot.appConfiguration.read` / `.update`, Host prüft serverseitig, Schreiben nur über den gemeinsamen Abgleich (`add-app-weather-configuration`, Entscheidungen 1/2). Versionswähler mit grünem/gelbem Hinweis (ebd. 4), einheitliche Feldzeile (ebd. 14), nur nutzbare Aktionen mit der Ausnahme des gesperrten Versionswechsels (ebd. 15), Formular auf Weiß (ebd. 17). Die Modul-Übersicht nimmt `chatbot.appConfiguration.read` in ihre Rechteprüfung (`requiredAnyPermissions`) auf, damit auch eine Rolle nur mit Chatbot-Rechten sie erreicht. Kein Write ohne Änderung.
2. **Schalter „Chatbot nutzen“ statt Anbieter-Auswahl.** Die App unterstützt nur viind: `chatbotType` bildet nur den Dateinamen, die Verbindung im Hook ist fest für viind gebaut (`src/hooks/Chatbot.ts` Z. 16–20). Eine Auswahl mit einer Option würde eine Wahl andeuten, die es nicht gibt. An setzt `settings.chatbotType` auf `viind`, Aus entfernt den Schlüssel; `viind-chatbotSettings` bleibt dabei erhalten, damit ein späteres Einschalten die alten Werte wieder nutzt. Aus entspricht dem Verhalten der App ohne Angabe (der Chat-Screen meldet „Chatbot-Konfiguration nicht verfügbar“), deshalb kein Badge „Nicht festgelegt“ und kein „Festlegung entfernen“. Kein Hilfetext unter dem Schalter (Entscheidung Carsten, 07.12.2026); dass die App nur viind kann, sagt der Hinweis „Benötigte Schnittstelle“ darüber. Steht im Bestand ein anderer Wert, ist der Schalter schreibgeschützt mit dem Hinweis „Eigener Wert ({{Wert}})“ und das Studio ändert ihn nicht.
3. **Erst einschalten, dann Verbindung (Frame 03).** Ist der Schalter aus, zeigt der Reiter „Verbindung“ nur den Schalter und die Info „Der Chatbot ist aus. Schalten Sie ihn ein, um die Verbindung einzutragen.“; die Felder der Datei `viind-chatbotSettings` erscheinen beim Einschalten. Der Reiter „Darstellung“ zeigt dann denselben Hinweis.
4. **Zwei Dokumente, ein Speichern.** `chatbotType` liegt in `globalSettings`, alle anderen Felder in `viind-chatbotSettings` der gewählten App-Version. Beim Speichern schreibt der Abgleich zuerst `viind-chatbotSettings`, dann `globalSettings`, damit die App nie auf eine fehlende Datei zeigt. Jedes Dokument hat eigenen Konfliktschutz und Readback. Gelingt nur das erste, meldet die Seite, was gespeichert ist und was nicht.
5. **Datei anlegen.** Fehlt `viind-chatbotSettings` und schaltet der Redakteur den Chatbot ein, legt der Abgleich die Datei beim Speichern mit den eingegebenen Feldern an (**Annahme**, offene Frage 7), nur unter der Bedingung aus Entscheidung 11.
6. **Validierung (Client und Save-Schema):**
   - Adresse: Pflicht, beginnt mit `https://`, max. 2048 Zeichen, ohne Benutzername und Passwort (per URL-Parser in Client und Save-Schema geprüft; die Datei ist öffentlich). Die App verbindet sich per WebSocket (`src/hooks/Chatbot.ts` Z. 129–133, `transports: ['websocket']`); ob auch `wss://` zulässig sein muss, klärt offene Frage 8 (**Annahme: nur `https://`**).
   - Ein ungültiger Bestandswert (z. B. `wss://…` oder ohne Schema) wird erst geprüft, wenn der Redakteur die Adresse ändert. Sonst wäre das Speichern anderer Felder gesperrt, obwohl niemand die Adresse angefasst hat.
   - Pfad: optional, beginnt mit `/`, max. 200 Zeichen (**Annahme**, kein Beleg im App-Code).
   - Kundenkennung: Pflicht, max. 200 Zeichen (**Annahme**).
   - Name des Chatbots: max. 60, Platzhalter: max. 100, Startnachricht: max. 500 Zeichen (**Annahme**).
   - Texte werden getrimmt; leer entfernt den Schlüssel.
7. **„Festlegung entfernen“** genau bei den Feldern mit App-Standard, deren Hilfetext „Ohne Angabe …“ nennt: Pfad, Name des Chatbots, Platzhalter und Startnachricht; jeweils nur, wenn ein Wert gesetzt ist. Nicht bei Adresse und Kundenkennung (Pflicht), nicht bei den Schaltern.
8. **`false`/`null` wie die App.** `showAvatar` wird mit `?? true` gelesen (`ChatbotScreen.tsx` Z. 136): `false` = aus, fehlend oder `null` = an. Die Seite zeigt `null` wie einen fehlenden Wert (Badge „Nicht festgelegt“, Schalter an) und schreibt ihn erst bei einer Änderung. Leere Texte und `null` bei Texten gelten als nicht festgelegt (**Annahme**, Verhalten der App bei leerem Text nicht geprüft).
9. **Hilfetexte nennen die Wirkung:** Startnachricht erscheint im Chat als Nachricht des Nutzers; der Name erscheint nur als Anfangsbuchstaben im Avatar; die Kundenkennung ist öffentlich lesbar.
10. **Erhalt.** `subtitle`, `devtoolsListenAddress` und unbekannte Schlüssel in `viind-chatbotSettings` sowie alle Nachbarn in `globalSettings` bleiben byte-gleich.
11. **Gleiche Versionsgrenzen (Annahme, offene Frage 9).** Der Wähler listet wie auf allen Modulseiten die Varianten von `globalSettings` (gemeinsamer `AppVersionProvider`, `add-app-version-selection`, Entscheidung 3). Zur gewählten Variante gehört die Variante von `viind-chatbotSettings`, die für dieselbe App-Version gilt. Beide werden mit ihren IDs gelesen und nur gemeinsam geschrieben, wenn `resolveAppVersionRanges` für beide genau denselben Bereich liefert; der Server prüft das vor dem Write erneut. Weichen die Bereiche ab, ist die Seite schreibgeschützt, ein `Alert` (Warning) nennt beide Bereiche und verweist auf „App-Konfiguration“. Angelegt wird eine fehlende `viind-chatbotSettings` mit der Versionsnummer der gewählten Variante, und nur, wenn sie danach genau deren Bereich hätte (bei der neuesten Variante ohne neuere Chatbot-Datei der Normalfall). So kann eine Änderung für „5.0.0 und neuer“ nie App 4.3 treffen.

## Vertragsänderungen in `packages/sva-mainserver/src/app-configuration.ts`

```ts
chatbotType: z.union([unavailableField,
  z.object({ state: z.literal('value'), value: z.string() }).strict()]), // Save: z.enum(['viind']).nullable() – Schalter an = 'viind', aus = null (Schlüssel entfernen)
chatbotSocketUrl: stringField,    // Save: https, max 2048, Pflicht wenn Schalter an
chatbotSocketPath: stringField,   // Save: beginnt mit '/', max 200
chatbotCustomerId: stringField,   // Save: trim, 1..200, Pflicht wenn Schalter an
chatbotTitle: stringField,        // Save: trim, max 60
chatbotShowAvatar: booleanField,
chatbotInputHint: stringField,    // Save: trim, max 100
chatbotInitPayload: stringField,  // Save: trim, max 500
```

Neuer Dokumenttyp `viind-chatbotSettings` (Objekt als Wurzel) im `appConfigurationDocumentSchema`; Lesen per Name und Version wie `globalSettings`.

## Abgleich in `app-configuration-reconciliation.ts`

- `paths`: `chatbotType` → `globalSettings` `['settings', 'chatbotType']`; übrige Felder → `viind-chatbotSettings` `[<Schlüssel>]`.
- Wurzel kein Objekt → `unsupported`, kein Write.
- Schreibreihenfolge und Teilerfolg wie Entscheidung 4; Konflikt je Dokument.
- Vor Projektion, Konfliktantwort und Write: Chatbot-Rechte prüfen (wie Wetter, Aufgabe 1.5) und gleiche Versionsgrenzen beider IDs prüfen (Entscheidung 11).

## Oberfläche

Detailseite `/app-configuration/modules/chatbot`, Formular `-chatbot-form.tsx`.

1. Breadcrumb „Anwendungen / App / Module“, Titel „Chatbot“ (ohne Schreibrecht „Chatbot ansehen“), Beschreibung „Legt fest, mit welchem Chatbot-Dienst sich die App verbindet und wie der Chat aussieht.“, Versionswähler und Hinweis zur gewählten Version.
2. `Alert` (Info) „Benötigte Schnittstelle: Chatbot-Dienst (viind)“ mit „Die App verbindet sich direkt mit dem Chatbot-Dienst. Adresse und Kundenkennung erhalten Sie vom Anbieter.“ und Link „Zu den Schnittstellen“.
3. Reiter **Verbindung** (Icon `plug`) und **Darstellung** (Icon `message-circle`); Inhalte laut Figma, untereinander.
4. Speicherleiste wie Wetter.

Texte unter `interfaces.appConfiguration.chatbot.*` in DE und EN.

## Nicht gestaltete Zustände

Folgen den Mustern von Wetter und Orte:

- **Ohne Schreibrecht:** „Chatbot ansehen“, alles schreibgeschützt (wie Orte 03).
- **Konflikt beim Speichern:** Abweichende Felder je Datei mit „Meine Änderung“ / „Stand im Mainserver“, „Abgleich bestätigen“ (wie Wetter 04).
- **Teilerfolg:** `Alert` (Error) „Darstellung gespeichert, Schalter „Chatbot nutzen“ nicht gespeichert. Bitte erneut speichern.“; die nicht gespeicherten Felder bleiben als ungespeicherte Änderung stehen.
- **App-Version vor 4.3.0:** Info „Kein Chatbot in dieser Version. Den Chatbot gibt es in der App erst ab Version 4.3.0.“, keine Felder, Leiste „Keine Änderungen“ (wie „App · Beteiligungsprojekte“ 05).
- **Schalter an, Datei fehlt:** Felder leer mit „Nicht festgelegt“, Warnung „Die Datei mit den Verbindungsdaten fehlt. Die App zeigt den Chatbot erst nach dem Speichern.“
- **Ungültige Adresse im Bestand:** Feld zeigt den Wert ohne Fehler; erst nach einer Änderung prüft die Seite und zeigt ggf. den Feldfehler wie Frame 06.
- **Unbekannter Wert im Bestand:** Schalter schreibgeschützt mit „Eigener Wert ({{Wert}})“, übrige Felder ausgeblendet, Hinweis, dass das Studio diesen Wert nicht kennt.
- **Datei nicht lesbar** (Wurzel kein Objekt): Fehlerhinweis, keine Felder, kein Speichern (`unsupported`).

## Befunde

- **Startnachricht ist sichtbar.** `initPayload` erscheint als Sprechblase des Nutzers (`Chatbot.ts` Z. 168–178). Ein technischer Befehl wie `/get_started` stünde im Chat.
- **Name wirkt kaum.** `title` erscheint nur als Initialen im Avatar; bei ausgeschaltetem Avatar ist er unsichtbar.
- **Strukturkatalog übersieht `chatbotType`**, weil die App über einen Typ-Cast zugreift; im Code ist der Zugriff belegt (`ChatbotScreen.tsx` Z. 29–31).
- **Wirkung erst beim nächsten Öffnen.** Die Datei wird beim Öffnen des Screens geladen; eine bestehende Verbindung bleibt bis zum Neustart.

## Risiken / Trade-offs

- Ohne Verbindungstest kann eine falsche Adresse gespeichert werden; die App zeigt dann den Fehlerzustand. Der Test ist ein späterer Schritt.
- Zwei Dokumente in einem Speichern können halb gelingen. Die Schreibreihenfolge hält die App lauffähig, die Seite meldet den Teilerfolg.
