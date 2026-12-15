# Technischer Entwurf: Chatbot

## Belegter Bestand

Quellenprüfung vom 03.12.2026, nachgeprüft am 08.12.2026, ohne Laufzeitabnahme: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`, App 5.0.0; Vertrag gleich in `v4.3.0`), Mainserver `saas` (`4a518b32`).

| Datei / Pfad | Verbraucher | Wirkung | Ohne Angabe (im App-Code) | Einstufung |
| --- | --- | --- | --- | --- |
| `globalSettings` `settings.chatbotType` | `ChatbotScreen.tsx` Z. 29–38 | wählt die Datei `<Typ>-chatbotSettings`; leer oder fehlend lädt nichts (`skip: !chatbotType`, Z. 36) | Screen zeigt „Chatbot-Konfiguration nicht verfügbar. Bitte kontaktieren Sie den Administrator.“ (`ChatbotScreen.tsx` Z. 94–96, `texts.js` Z. 222–223) | editierbar (Schalter „Chatbot nutzen“: an = `viind`) |
| `viind-chatbotSettings` `socketUrl` | `Chatbot.ts` Z. 127 | Adresse des Chatbot-Servers, App verbindet sich direkt | keine Verbindung, Fehlerzustand mit „Erneut versuchen“ (`ChatbotScreen.tsx` Z. 102–118); `Chatbot.ts` ruft dann `io(undefined)` auf | editierbar |
| `socketPath` | `Chatbot.ts` Z. 128 | Socket.IO-Pfad, muss zum Chatbot-Server passen | Standard der Bibliothek `socket.io-client` 4.x: `/socket.io/` (socket.io/docs/v4/client-options, Option `path`); leer gilt ebenso | editierbar |
| `customerId` | `Chatbot.ts` Z. 105–110, 180–186 | geht mit jeder Nachricht als `customer_id` an den Dienst | wird leer mitgeschickt, Reaktion des Dienstes unbekannt | editierbar |
| `initPayload` | `Chatbot.ts` Z. 166–188 | wird nach `session_confirm` einmal gesendet und als Nachricht des Nutzers angezeigt | leer oder fehlend: nichts gesendet (`if (config.initPayload …)`, Z. 166) | editierbar |
| `inputHint` | `ChatbotScreen.tsx` Z. 135 | Platzhalter im Eingabefeld | leer oder fehlend: „Nachricht eingeben...“ (`inputHint \|\| …`, `texts.js` Z. 227) | editierbar |
| `showAvatar` | `ChatbotScreen.tsx` Z. 136, `Chat.js` Z. 254–256 | Avatar neben Bot-Nachrichten | an (`?? true`) | editierbar (Schalter) |
| `title` | `Chatbot.ts` Z. 54–57, `VolunteerAvatar.tsx` Z. 23–29 | nur als Initialen im Avatar | leer oder fehlend: „Bot“ → Avatar „B“ (`config?.title \|\| 'Bot'`) | editierbar |
| `subtitle` | kein Verbraucher (`docs/CHATBOT.md` Z. 104: „currently unused in UI“) | – | – | erhalten |
| `devtoolsListenAddress` | kein Verbraucher, nicht im Typ `ChatbotConfig` (`src/types/Chatbot.ts` Z. 8–17) | – | – | erhalten (PRÜFEN bleibt) |

Die Verbindung ist fest für viind gebaut: Ereignisse `session_request` (`Chatbot.ts` Z. 145–149), `user_uttered` mit `customData.customer_id` (Z. 105–113), `session_confirm`, `bot_uttered`.

Studio heute (`origin/main`):
- `packages/sva-mainserver/src/app-configuration.ts` Z. 25–52: Felder nur `alternativeLocation` und `tileTitleLines`; `appConfigurationSaveSchema` mit genau einer `id` und einer `baselineRevision`. Z. 96–110: `AppConfigurationDocument` mit der Projektion aller registrierten `globalSettings`-Felder; `AppConfigurationSyncResult` kennt `saved | review | unsupported | unconfirmed | missing`.
- `service-app-configuration.ts`: Projektion nur für `globalSettings`.
- `apps/sva-studio-react/src/lib/app-configuration-sync.server.ts` Z. 45–63: jede Operation prüft Plugin `application-workspace` und `application-workspace.settings.*`.
- `app-configuration-access.ts` Z. 19: Anlegen und Löschen von Varianten verlangt zusätzlich `integration.manage`.
- Mainserver `create_or_update_static_content.rb`: Update nach ID ohne Namensänderung (Z. 24); ohne `preserve_name` wird ein Name beim Anlegen kleingeschrieben (`parameterize`, Z. 31).

## Gestaltungsvorlage (verbindlich)

Figma-Datei „Designsystem SVA Studio“, Seite **„App · Chatbot“**: https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=553-11127

| Frame | Inhalt |
| --- | --- |
| 01 · Verbindung | Hinweis „Benötigte Schnittstelle“, Reiter „Verbindung“: Schalter „Chatbot nutzen“ an, Adresse, Pfad ohne Angabe, Kundenkennung |
| 02 · Darstellung | Name des Chatbots, Schalter „Avatar anzeigen“, Platzhalter ohne Angabe, Startnachricht |
| 03 · Chatbot aus | Schalter „Chatbot nutzen“ aus, Info „Der Chatbot ist aus. Schalten Sie ihn ein, um die Verbindung einzutragen.“, übrige Felder ausgeblendet |
| 04 · Ältere Version (App 4.3.0 bis vor 5.0.0) | gelber Hinweis mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Kasten, Felder schreibgeschützt, keine Aktionen und kein Speichern |
| 05 · Smartphone | Auswahlfeld „Chatbot-Bereiche“ statt Reitern |
| 06 · Feldfehler | Geänderte Chatbot-Adresse ist ungültig. Die Seite erklärt die zulässigen Adressen und speichert erst nach Korrektur. |

Ohne Schreibrecht und Konflikt wie „App · Orte“ (03) und „App · Wetter“ (04).

## Entscheidungen

1. **Muster wie Wetter.** Eigenes Plugin (neu anzulegen, mit Registrierung im Plugin-Katalog, Aktivierung je Mandant und Rollenverwaltung) mit `chatbot.appConfiguration.read` / `.update`; Schreiben nur über den gemeinsamen Abgleich (`add-app-weather-configuration`, Entscheidungen 1/2). Versionswähler mit grünem/gelbem Hinweis (ebd. 4), einheitliche Feldzeile (ebd. 14), nur nutzbare Aktionen (ebd. 15), Formular auf Weiß (ebd. 17). Kein Write ohne Änderung.
2. **Rechte (wie Wetter, erweitert um die zweite Datei).** Der gemeinsame Serverpfad prüft vor jeder Chatbot-Projektion, Variantenliste, Konfliktantwort und Änderung: Chatbot-Plugin für den Mandanten aktiv, `chatbot.appConfiguration.read` (Lesen, Liste) bzw. zusätzlich `.update` (Ändern, Konfliktentscheidung). Chatbot-Rechte öffnen nur `settings.chatbotType` in `globalSettings` und die freigegebenen Schlüssel in `viind-chatbotSettings`; Variantenliste und Lesen nach ID nur für diese beiden Dateinamen. `application-workspace.settings.*` und Inhaltsrechte allein genügen nicht. Ein Request mit einem unerlaubten Feld oder einer unerlaubten Konfliktentscheidung wird vollständig abgelehnt. Die Modul-Übersicht nimmt `chatbot.appConfiguration.read` in `requiredAnyPermissions` auf.
3. **Schalter „Chatbot nutzen“ statt Anbieter-Auswahl.** Die App unterstützt nur viind (siehe Bestand). Eine Auswahl mit einer Option würde eine Wahl andeuten, die es nicht gibt. An setzt `settings.chatbotType` auf `viind`, Aus entfernt den Schlüssel; `viind-chatbotSettings` bleibt erhalten, damit ein späteres Einschalten die alten Werte wieder nutzt. Aus entspricht dem Verhalten der App ohne Angabe, deshalb kein „Festlegung entfernen“. Kein Hilfetext unter dem Schalter (Entscheidung Carsten, 07.12.2026); dass die App nur viind kann, sagt der Hinweis „Benötigte Schnittstelle“. Bestandswerte:
   - fehlend, `null` oder leer (`""`): Schalter aus (wie die App, `skip: !chatbotType`)
   - `viind`: Schalter an
   - anderer Text: Schalter schreibgeschützt mit „Eigener Wert ({{Wert}})“, das Studio ändert ihn nicht, übrige Felder ausgeblendet
   - kein Text (Zahl, Objekt): `unsupported`, Schalter schreibgeschützt, Hinweis „Wert nicht lesbar“
   Der Server ändert `chatbotType` nur, wenn der aktuelle Wert fehlt, `null`, leer oder `viind` ist; sonst lehnt er jede Änderung ab, auch bei direktem Aufruf.
4. **Erst einschalten, dann Verbindung (Frame 03).** Ist der Schalter aus, zeigt der Reiter „Verbindung“ nur den Schalter und die Info „Der Chatbot ist aus. Schalten Sie ihn ein, um die Verbindung einzutragen.“; der Reiter „Darstellung“ zeigt denselben Hinweis. Einschalten ist zunächst nur eine ungespeicherte Änderung im Formular: Die Felder erscheinen sofort mit ihren Bestandswerten und können ausgefüllt werden. Ausschalten verwirft ungespeicherte Änderungen an Feldern von `viind-chatbotSettings`; gespeichert wird dann nur `globalSettings`. Ein Request, der beim Ausschalten zugleich Felder der Verbindungsdatei ändert, wird vom Server abgelehnt.
5. **Fehlende Datei: nur Hinweis (Entscheidung Carsten, 08.12.2026).** Das Studio legt `viind-chatbotSettings` nicht an, wie bei Gutschein (`add-app-vouchers-configuration`, Entscheidung 2). Auch „App-Konfiguration“ kann die Datei heute nicht anlegen oder kopieren: Kopien setzen kein `preserveName`, und der Name mit großem „S“ besteht `canCopyAppConfigurationName` nicht (`app-configuration.ts` Z. 54–55). Anlegen und Angleichen übernimmt deshalb das SVS-Team im Mainserver. Fehlt die passende Variante, gilt Entscheidung 7.
6. **Zwei Dateien, ein Speichern** nach `add-app-configuration-module-contract`, Entscheidung 11: Leitdokument `globalSettings` (Schalter), Folgedokument `viind-chatbotSettings` (übrige Felder). Konflikte vorab, Schreiben nacheinander in fester Reihenfolge: zuerst `viind-chatbotSettings`, dann `globalSettings`, jedes mit `expectedRevision` und Readback; Teilerfolg und „Ausgang ungeklärt“ regelt der Vertrag. Schlägt der Verbindungs-Write fehl oder bleibt er unbestätigt, bleibt der Aktivierungs-Write aus.
7. **Passende Chatbot-Datei** nach Vertrag Entscheidung 11 („Variante je Dokument“). Der Wähler listet die Varianten von `globalSettings` (`add-app-version-selection`, Entscheidung 3). Die Variante von `viind-chatbotSettings` bestimmt der Server selbst: passend ist eine versionierte Variante mit genau demselben Bereich; eine unversionierte Einzelvariante ist nur von der neuesten Variante aus bearbeitbar („Gilt für alle App-Versionen.“). Sonst sind die Felder der Chatbot-Datei schreibgeschützt mit „Diese Einstellungen gelten für andere App-Versionen als die gewählte.“, und der Server lehnt Änderungen ab (`rejected`, Grund `documentRangeMismatch`). Fehlt die Datei ganz, gilt Entscheidung 5 mit dem Hinweis aus Vertrag Entscheidung 9; Vertrag Entscheidung 9 gilt hier nur für die Felder der Folgedatei, der Schalter in `globalSettings` bleibt zum Ausschalten bedienbar.
   Einschalten ist nur mit passender Datei möglich, weil die App ohne Datei „Chatbot-Konfiguration nicht verfügbar“ zeigt (`ChatbotScreen.tsx` Z. 94–96). Ausschalten bleibt immer möglich; es schreibt nur `globalSettings`.
8. **Version ohne Chatbot.** Nur wenn der gewählte Bereich vollständig vor App 4.3.0 endet (`to` ≤ 4.3.0), zeigt die Seite „Kein Chatbot in dieser Version“ ohne Felder. Das gilt auch für die unversionierte Variante, wenn ihre obere Grenze ≤ 4.3.0 ist. Alle anderen Bereiche folgen Entscheidung 7.
9. **Eingabeprüfung für die öffentliche Chatbot-Adresse.** Geändertes `socketUrl` muss im Client und Save-Schema eine absolute HTTPS- oder WSS-Adresse ohne Zugangsdaten, Query oder Fragment sein. Die übrigen Texte bleiben optional. Texte werden getrimmt, Leeren entfernt den Schlüssel. Unveränderte Bestandswerte werden durch diesen Save weder geprüft noch umgeschrieben.
10. **„Festlegung entfernen“** genau bei den Feldern mit App-Standard: Pfad, Name des Chatbots, Platzhalter und Startnachricht; jeweils nur, wenn ein Wert gesetzt ist. Nicht bei Adresse und Kundenkennung (kein App-Standard), nicht bei den Schaltern.
11. **Fehlend, `null`, leer, `false`.** `showAvatar`: `false` = aus, fehlend oder `null` = an (`?? true`); `null` wird wie fehlend gezeigt und erst bei einer Änderung geschrieben. Texte: fehlend, `null` und leer wirken in der App gleich (Belege im Bestand) und werden gleich gezeigt; die Seite schreibt keinen dieser Zustände um, solange das Feld nicht geändert wird. Fehlt ein Wert, zeigt das Feld, was die App macht, und der Hilfetext sagt es („Ohne Angabe gilt: …“) (Carsten, 14.12.2026).
12. **Hilfetexte nennen die Wirkung:** Startnachricht erscheint im Chat als Nachricht des Nutzers; der Name erscheint nur als Anfangsbuchstaben im Avatar; die Kundenkennung ist öffentlich lesbar. Wortlaut nach Figma.
13. **Startnachricht ist Text an den Chatbot.** Sie wird an den Dienst gesendet und dort ausgewertet, die App führt nichts aus. Erlaubt ist Freitext.
14. **Erhalt.** `subtitle`, `devtoolsListenAddress` und unbekannte Schlüssel in `viind-chatbotSettings` sowie alle Nachbarn in `globalSettings` bleiben byte-gleich.
15. **Zieladresse.** Wer `chatbot.appConfiguration.update` hat, bestimmt, wohin die App Chat-Nachrichten und `customerId` sendet. Das ist der Zweck der Seite; das Recht wird deshalb nur gezielt vergeben (siehe Risiken).
16. **Abweichungshinweis je Datei.** Der Feldhinweis „In {{count}} anderen Version(en) abweichend“ (`add-app-version-selection`, Entscheidung 7) vergleicht beim Schalter die Varianten von `globalSettings`, bei allen anderen Feldern die Varianten von `viind-chatbotSettings`.

## Vertragsänderungen in `packages/sva-mainserver/src/app-configuration.ts`

Voraussetzung: generischer Dokumenttyp `appConfigurationDocumentSchema` aus `add-app-vouchers-configuration`. Ist er nicht geliefert, liefert dieser Change ihn mit (tasks 0.1).

Felder:

```ts
chatbotType: z.union([unavailableField,
  z.object({ state: z.literal('value'), value: z.string() }).strict()]), // Save: z.enum(['viind']).nullable() – an = 'viind', aus = null (Schlüssel entfernen)
chatbotSocketUrl: stringField,    // Save: sichere HTTPS-/WSS-Adresse oder entfernen
chatbotSocketPath: stringField,   // Save: trim
chatbotCustomerId: stringField,   // Save: trim
chatbotTitle: stringField,        // Save: trim
chatbotShowAvatar: booleanField,
chatbotInputHint: stringField,    // Save: trim
chatbotInitPayload: stringField,  // Save: trim
```

Lesen (ein Aufruf für die Seite):

```ts
type ChatbotConfigurationRead = {
  globalSettings: { id: string; revision: string; fields: { chatbotType: … } };
  chatbotSettings:
    | { state: 'present'; id: string; revision: string; fields: {…}; range: AppVersionRange }
    | { state: 'missing' }                              // Datei fehlt ganz
    | { state: 'mismatch' }                             // keine passende Variante (Vertrag Entscheidung 11)
    | { state: 'unsupported' };                         // Wurzel kein Objekt, doppelter Schlüssel
  globalSettingsRange: AppVersionRange;
  editable: boolean; // nur bei state 'present'
};
```

Speichern:

```ts
const documentChangeSchema = z.object({
  id: appConfigurationIdSchema,  // nur bei globalSettings; die Chatbot-Variante bestimmt der Server selbst
  baselineRevision: revisionSchema,
  baseline: …,            // Felder der jeweiligen Datei
  changes: …,             // nur Felder der jeweiligen Datei, .strict()
  reviewedRevision: revisionSchema.optional(),
  choices: ….optional(),
}).strict();

export const chatbotConfigurationSaveSchema = z.object({
  globalSettings: documentChangeSchema,               // Pflicht: gewählte Variante; changes nur chatbotType, darf leer sein
  chatbotSettings: documentChangeSchema.omit({ id: true }).optional(),  // nur viind-chatbotSettings-Felder, ohne ID; beim Einschalten Pflicht (auch ohne Feldänderung), damit der Server den gesehenen Stand prüft
}).strict();
```

Ergebnis: Status je Dokument nach Vertrag Entscheidung 11, ohne passende Chatbot-Variante `rejected` (`documentRangeMismatch`). Alle Dokumente in Antworten nur als Chatbot-Projektion `{ id, revision, fields }`, keine Felder anderer Module.

## Speichern über zwei Dateien (Abgleich in `app-configuration-reconciliation.ts` und `app-configuration-sync.server.ts`)

Vor jedem Write auf dem Server:

1. **Autorisieren** (Entscheidung 2), bevor irgendetwas gelesen oder geantwortet wird.
2. **ID binden** nach Vertrag Entscheidung 3: Die übermittelte ID MUST zu einer Datei mit dem Namen `globalSettings` desselben Mandanten gehören (Vergleich ohne Groß-/Kleinschreibung, Vertrag Umsetzungsentscheidung 3). Für die Chatbot-Datei sendet der Client keine ID.
3. **Chatbot-Variante bestimmen** nach Entscheidung 7. Ausschalten (Entfernen von `chatbotType`) braucht keine Chatbot-Datei.

Konfliktprüfung, Schreiben, Teilerfolg und „Ausgang ungeklärt“ folgen Vertrag Entscheidung 11. Reihenfolge: zuerst `viind-chatbotSettings`, dann `globalSettings`. Eine unveränderte Datei wird nicht geschrieben. Ausschalten ändert nur `globalSettings`.

Weiter:
- `paths`: `chatbotType` → `globalSettings` `['settings', 'chatbotType']`; übrige Felder → `viind-chatbotSettings` `[<Schlüssel>]`.
- Wurzel kein Objekt oder doppelter Schlüssel → `unsupported`, kein Write.
- Konfliktentscheidung beim Schalter: Hat jemand anderes `chatbotType` inzwischen auf einen fremden Wert gesetzt, ist nur „Stand im Mainserver“ wählbar; der Server lehnt „Meine Änderung“ dafür ab.
- Namensvergleich (`globalSettings`, `viind-chatbotSettings`) ohne Groß-/Kleinschreibung nach Vertrag Umsetzungsentscheidung 3.

## Oberfläche

Detailseite `/app-configuration/modules/chatbot`, Formular `-chatbot-form.tsx`.

1. Breadcrumb „Anwendungen / App / Module“, Titel „Chatbot“ (ohne Schreibrecht „Chatbot ansehen“), Beschreibung „Legt fest, mit welchem Chatbot-Dienst sich die App verbindet und wie der Chat aussieht.“, Versionswähler und Hinweis zur gewählten Version.
2. `Alert` (Info) „Benötigte Schnittstelle: Chatbot-Dienst (viind)“ mit „Die App verbindet sich direkt mit dem Chatbot-Dienst. Adresse und Kundenkennung erhalten Sie vom Anbieter.“ Ohne Link: Der Dienst wird nicht unter System › Schnittstellen gepflegt.
3. Reiter **Verbindung** (Icon `plug`) und **Darstellung** (Icon `message-circle`); Inhalte laut Figma, untereinander.
4. Speicherleiste wie Wetter.

Texte unter `interfaces.appConfiguration.chatbot.*` in DE und EN.

## Nicht gestaltete Zustände

Folgen den Mustern von Wetter und Orte:

- **Ohne Schreibrecht:** „Chatbot ansehen“, alles schreibgeschützt (wie Orte 03).
- **Konflikt beim Speichern:** Abweichende Felder je Datei mit „Meine Änderung“ / „Stand im Mainserver“, „Abgleich bestätigen“ (wie Wetter 04).
- **Teilerfolg und ungeklärter Ausgang:** nach Vertrag Entscheidung 11.
- **Version ohne Chatbot** (Entscheidung 8): Info „Kein Chatbot in dieser Version. Den Chatbot gibt es in der App erst ab Version 4.3.0.“, keine Felder, Leiste „Keine Änderungen“ (wie „App · Beteiligungsprojekte“ 05).
- **Keine passende Chatbot-Datei** (Entscheidung 7): Felder der Chatbot-Datei schreibgeschützt mit dem Hinweis aus dem Vertrag; steht der Schalter auf an, kann er ausgeschaltet werden, sonst ist er schreibgeschützt.
- **Unbekannter oder nicht lesbarer Wert:** siehe Entscheidung 3.
- **Datei nicht lesbar** (Wurzel kein Objekt, doppelter Schlüssel): Fehlerhinweis, keine Felder der Datei, kein Speichern dieser Datei (`unsupported`).

## Befunde

- **Startnachricht ist sichtbar.** `initPayload` erscheint als Sprechblase des Nutzers (`Chatbot.ts` Z. 168–178). Ein Befehl wie `/get_started` stünde im Chat.
- **Name wirkt kaum.** `title` erscheint nur als Initialen im Avatar; bei ausgeschaltetem Avatar ist er unsichtbar.
- **Strukturkatalog übersieht `chatbotType`**, weil die App über einen Typ-Cast zugreift; im Code ist der Zugriff belegt (`ChatbotScreen.tsx` Z. 29–31).
- **Wirkung spätestens am Folgetag.** Die App lädt statische Dateien `cache-first` bis Tagesende (`staticContent.ts` Z. 51, `graphqlHelper.js` Z. 17–19, `refreshIntervalHelper.js` Z. 34–41). Eine Änderung wirkt spätestens am nächsten Tag oder nach Neuinstallation bzw. Löschen des App-Caches.

## Risiken / Trade-offs

- Die Zieladresse ist frei wählbar. Wer das Schreibrecht hat, kann Chat-Nachrichten der Nutzer an einen beliebigen Server leiten. Gegenmittel: eigenes Recht `chatbot.appConfiguration.update`, gezielt vergeben; Änderungen sind über die Revisionen des Mainservers nachvollziehbar.
- Ohne Verbindungstest kann eine falsche Adresse gespeichert werden; die App zeigt dann den Fehlerzustand. Der Test ist ein späterer Schritt.
