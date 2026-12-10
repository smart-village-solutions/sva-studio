# Technischer Entwurf: Chatbot

## Belegter Bestand

Quellenprüfung vom 03.12.2026, nachgeprüft am 08.12.2026, ohne Laufzeitabnahme: Studio `main`, App `smart-village-app-app` `master` (`4adebd72`, App 5.0.0; Vertrag gleich in `v4.3.0`), Mainserver `saas` (`4a518b32`).

| Datei / Pfad | Verbraucher | Wirkung | Ohne Angabe (im App-Code) | Einstufung |
| --- | --- | --- | --- | --- |
| `globalSettings` `settings.chatbotType` | `ChatbotScreen.tsx` Z. 29–38 | wählt die Datei `<Typ>-chatbotSettings`; leer oder fehlend lädt nichts (`skip: !chatbotType`, Z. 36) | Screen zeigt „Chatbot-Konfiguration nicht verfügbar. Bitte kontaktieren Sie den Administrator.“ (`ChatbotScreen.tsx` Z. 94–96, `texts.js` Z. 222–223) | editierbar (Schalter „Chatbot nutzen“: an = `viind`) |
| `viind-chatbotSettings` `socketUrl` | `Chatbot.ts` Z. 127 | Adresse des Chatbot-Servers, App verbindet sich direkt | keine Verbindung, Fehlerzustand mit „Erneut versuchen“ (`ChatbotScreen.tsx` Z. 102–118; **Annahme**, Verhalten von `io(undefined)` nicht geprüft) | editierbar (Pflicht) |
| `socketPath` | `Chatbot.ts` Z. 128 | Socket.IO-Pfad, muss zum Chatbot-Server passen | Standard der Bibliothek `socket.io-client` 4.x: `/socket.io/` (socket.io/docs/v4/client-options, Option `path`); leer gilt ebenso | editierbar |
| `customerId` | `Chatbot.ts` Z. 105–110, 180–186 | geht mit jeder Nachricht als `customer_id` an den Dienst | wird leer mitgeschickt, Reaktion des Dienstes unbekannt | editierbar (Pflicht) |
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
| 01 · Verbindung | Hinweis „Benötigte Schnittstelle“, Reiter „Verbindung“: Schalter „Chatbot nutzen“ an, Adresse, Pfad „Nicht festgelegt“, Kundenkennung |
| 02 · Darstellung | Name des Chatbots, Schalter „Avatar anzeigen“, Platzhalter „Nicht festgelegt“, Startnachricht |
| 03 · Chatbot aus | Schalter „Chatbot nutzen“ aus, Info „Der Chatbot ist aus. Schalten Sie ihn ein, um die Verbindung einzutragen.“, übrige Felder ausgeblendet |
| 04 · Ältere Version (App 4.3.0 bis vor 5.0.0) | gelber Hinweis mit „Diese Version bearbeiten“ und „Zur neuesten Version wechseln“ im Kasten, Felder schreibgeschützt, keine Aktionen und kein Speichern |
| 05 · Smartphone | Auswahlfeld „Chatbot-Bereiche“ statt Reitern |
| 06 · Feldfehler | Adresse ohne `https://`: Feldfehler, Leiste „Ungespeicherte Änderungen · Speichern erst nach Korrektur der Adresse möglich“, kein „Einstellungen speichern“ |

Ohne Schreibrecht und Konflikt wie „App · Orte“ (03) und „App · Wetter“ (04).

## Entscheidungen

1. **Muster wie Wetter.** Eigenes Plugin (neu anzulegen, mit Registrierung im Plugin-Katalog, Aktivierung je Mandant und Rollenverwaltung) mit `chatbot.appConfiguration.read` / `.update`; Schreiben nur über den gemeinsamen Abgleich (`add-app-weather-configuration`, Entscheidungen 1/2). Versionswähler mit grünem/gelbem Hinweis (ebd. 4), einheitliche Feldzeile (ebd. 14), nur nutzbare Aktionen (ebd. 15), Formular auf Weiß (ebd. 17). Kein Write ohne Änderung.
2. **Rechte (wie Wetter, erweitert um die zweite Datei).** Der gemeinsame Serverpfad prüft vor jeder Chatbot-Projektion, Variantenliste, Konfliktantwort und Änderung: Chatbot-Plugin für den Mandanten aktiv, `chatbot.appConfiguration.read` (Lesen, Liste) bzw. zusätzlich `.update` (Ändern, Konfliktentscheidung). Chatbot-Rechte öffnen nur `settings.chatbotType` in `globalSettings` und die freigegebenen Schlüssel in `viind-chatbotSettings`; Variantenliste und Lesen nach ID nur für diese beiden Dateinamen. `application-workspace.settings.*` und Inhaltsrechte allein genügen nicht. Ein Request mit einem unerlaubten Feld oder einer unerlaubten Konfliktentscheidung wird vollständig abgelehnt. Die Modul-Übersicht nimmt `chatbot.appConfiguration.read` in `requiredAnyPermissions` auf.
3. **Schalter „Chatbot nutzen“ statt Anbieter-Auswahl.** Die App unterstützt nur viind (siehe Bestand). Eine Auswahl mit einer Option würde eine Wahl andeuten, die es nicht gibt. An setzt `settings.chatbotType` auf `viind`, Aus entfernt den Schlüssel; `viind-chatbotSettings` bleibt erhalten, damit ein späteres Einschalten die alten Werte wieder nutzt. Aus entspricht dem Verhalten der App ohne Angabe, deshalb kein Badge „Nicht festgelegt“ und kein „Festlegung entfernen“. Kein Hilfetext unter dem Schalter (Entscheidung Carsten, 07.12.2026); dass die App nur viind kann, sagt der Hinweis „Benötigte Schnittstelle“. Bestandswerte:
   - fehlend, `null` oder leer (`""`): Schalter aus (wie die App, `skip: !chatbotType`)
   - `viind`: Schalter an
   - anderer Text: Schalter schreibgeschützt mit „Eigener Wert ({{Wert}})“, das Studio ändert ihn nicht, übrige Felder ausgeblendet
   - kein Text (Zahl, Objekt): `unsupported`, Schalter schreibgeschützt, Hinweis „Wert nicht lesbar“
   Der Server ändert `chatbotType` nur, wenn der aktuelle Wert fehlt, `null`, leer oder `viind` ist; sonst lehnt er jede Änderung ab, auch bei direktem Aufruf.
4. **Erst einschalten, dann Verbindung (Frame 03).** Ist der Schalter aus, zeigt der Reiter „Verbindung“ nur den Schalter und die Info „Der Chatbot ist aus. Schalten Sie ihn ein, um die Verbindung einzutragen.“; der Reiter „Darstellung“ zeigt denselben Hinweis. Einschalten ist zunächst nur eine ungespeicherte Änderung im Formular: Die Felder erscheinen sofort mit ihren Bestandswerten und können ausgefüllt werden; geprüft wird beim Speichern (Entscheidung 9). Ausschalten verwirft ungespeicherte Änderungen an Feldern von `viind-chatbotSettings`; gespeichert wird dann nur `globalSettings`. Ein Request, der beim Ausschalten zugleich Felder der Verbindungsdatei ändert, wird vom Server abgelehnt.
5. **Fehlende Datei: nur Hinweis (Entscheidung Carsten, 08.12.2026).** Das Studio legt `viind-chatbotSettings` nicht an, wie bei Gutschein (`add-app-vouchers-configuration`, Entscheidung 2). Auch „App-Konfiguration“ kann die Datei heute nicht anlegen oder kopieren: Kopien setzen kein `preserveName`, und der Name mit großem „S“ besteht `canCopyAppConfigurationName` nicht (`app-configuration.ts` Z. 54–55). Anlegen und Angleichen übernimmt deshalb das SVS-Team im Mainserver. Fehlt die passende Variante, gilt Entscheidung 7.
6. **Zwei Dateien, ein Speichern: Vertrag.** Siehe Abschnitt „Speichern über zwei Dateien“. Kurz: beide Dateien vor dem ersten Write prüfen; zuerst `viind-chatbotSettings`, dann `globalSettings`; ohne bestätigtes erstes Write kein zweites; Teilerfolg als eigenes Ergebnis mit neuer Revision.
7. **Nur bei passender Chatbot-Datei bearbeitbar (Annahme, offene Frage 9).** Der Wähler listet wie auf allen Modulseiten die Varianten von `globalSettings` (gemeinsamer `AppVersionProvider`, `add-app-version-selection`, Entscheidung 3). Die zugehörige Variante von `viind-chatbotSettings` ist die, deren Bereich nach `resolveAppVersionRanges` genau gleich ist (gleiche Art, gleiche untere und gleiche obere Grenze, verglichen nach `Gem::Version` wie in `add-app-version-selection`, also `5.0` = `5.0.0`). Es MUST genau eine solche Variante geben; zwei unversionierte Varianten gelten als `invalid`, weil der Mainserver dann keine feste auswählt (`query_type.rb` Z. 405–408, 424–427). Für „Ältere Apps (ohne Version)“ ist die obere Grenze die kleinste versionierte Nummer der jeweiligen Datei; beide unversionierten Varianten passen also nur zusammen, wenn diese Nummer in beiden Dateien gleich ist (oder beide keine versionierte Variante haben). Nur dann ist die Seite bearbeitbar. In allen anderen Fällen ist die Seite schreibgeschützt und ein `Alert` (Warning) erklärt den Grund:
   - Datei fehlt ganz: „Für diese App gibt es noch keine Chatbot-Einstellungen. Das SVS-Team legt sie im Mainserver an.“
   - keine Variante mit genau diesem Bereich: „Die Chatbot-Einstellungen sind für andere App-Versionen angelegt ({{Liste der Bereiche}}) als die gewählte ({{Bereich}}). Das SVS-Team gleicht sie im Mainserver an.“
   - Versionsnummern der Chatbot-Datei nicht lesbar oder doppelt (`status: 'invalid'` bzw. `duplicate`): „Die Versionsnummern der Chatbot-Einstellungen sind nicht eindeutig. Das SVS-Team korrigiert sie im Mainserver.“
   So zeigt jede App-Version, für die gespeichert wird, auf genau die geprüfte Chatbot-Datei, und eine Änderung für „5.0.0 und neuer“ trifft nie App 4.3. Einschalten ist nur mit passender Datei möglich. **Einzige Ausnahme: Ausschalten.** Steht der Schalter auf an, bleibt er auch ohne passende Datei bedienbar, damit ein Chatbot mit fehlender oder kaputter Datei abgeschaltet werden kann; Ausschalten schreibt nur `globalSettings`.
8. **Version ohne Chatbot.** Nur wenn der gewählte Bereich vollständig vor App 4.3.0 endet (`to` ≤ 4.3.0), zeigt die Seite „Kein Chatbot in dieser Version“ ohne Felder. Das gilt auch für die unversionierte Variante, wenn ihre obere Grenze ≤ 4.3.0 ist. Alle anderen Bereiche folgen Entscheidung 7.
9. **Validierung (Client und Save-Schema, serverseitig gegen den zusammengeführten Stand):**
   - Adresse: Pflicht, beginnt mit `https://`, max. 2048 Zeichen, ohne Benutzername und Passwort, ohne Query und Fragment (per URL-Parser; die Datei ist öffentlich). Ob auch `wss://` zulässig sein muss, klärt offene Frage 8 (**Annahme: nur `https://`**).
   - Pfad: optional, beginnt mit `/`, max. 200 Zeichen (**Annahme**, kein Beleg im App-Code).
   - Kundenkennung: Pflicht, max. 200 Zeichen (**Annahme**).
   - Name des Chatbots: max. 60, Platzhalter: max. 100, Startnachricht: max. 500 Zeichen (**Annahme**).
   - Texte werden getrimmt. Bei optionalen Texten entfernt leer den Schlüssel; bei Pflichtfeldern ist leer ein Feldfehler.
   - **Wann geprüft wird:** Beim Einschalten (aus → an) prüft die Seite Adresse und Kundenkennung im zusammengeführten Stand, auch Bestandswerte. Ist der Chatbot schon an, werden nur geänderte Felder geprüft; ein ungültiger, unveränderter Bestandswert sperrt das Speichern anderer Felder nicht. Der Server wendet dieselbe Regel an.
10. **„Festlegung entfernen“** genau bei den Feldern mit App-Standard: Pfad, Name des Chatbots, Platzhalter und Startnachricht; jeweils nur, wenn ein Wert gesetzt ist. Nicht bei Adresse und Kundenkennung (Pflicht), nicht bei den Schaltern.
11. **Fehlend, `null`, leer, `false`.** `showAvatar`: `false` = aus, fehlend oder `null` = an (`?? true`); `null` wird wie fehlend gezeigt (Badge „Nicht festgelegt“) und erst bei einer Änderung geschrieben. Texte: fehlend, `null` und leer wirken in der App gleich (Belege im Bestand) und werden deshalb gemeinsam als „Nicht festgelegt“ gezeigt; die Seite schreibt keinen dieser Zustände um, solange das Feld nicht geändert wird.
12. **Hilfetexte nennen die Wirkung:** Startnachricht erscheint im Chat als Nachricht des Nutzers; der Name erscheint nur als Anfangsbuchstaben im Avatar; die Kundenkennung ist öffentlich lesbar; die Adresse ohne Pfad angeben, den Pfad im eigenen Feld (offene Frage 8).
13. **Startnachricht ist Text an den Chatbot.** Sie wird an den Dienst gesendet und dort ausgewertet, die App führt nichts aus. Erlaubt ist Freitext einschließlich Befehlen wie `/get_started` (**Annahme**, offene Frage 10).
14. **Erhalt.** `subtitle`, `devtoolsListenAddress` und unbekannte Schlüssel in `viind-chatbotSettings` sowie alle Nachbarn in `globalSettings` bleiben byte-gleich.
15. **Zieladresse.** Wer `chatbot.appConfiguration.update` hat, bestimmt, wohin die App Chat-Nachrichten und `customerId` sendet. Das ist der Zweck der Seite; das Recht wird deshalb nur gezielt vergeben (siehe Risiken).
16. **Abweichungshinweis je Datei.** Der Feldhinweis „In {{count}} anderen Version(en) abweichend“ (`add-app-version-selection`, Entscheidung 7) vergleicht beim Schalter die Varianten von `globalSettings`, bei allen anderen Feldern die Varianten von `viind-chatbotSettings`.

## Vertragsänderungen in `packages/sva-mainserver/src/app-configuration.ts`

Voraussetzung: generischer Dokumenttyp `appConfigurationDocumentSchema` aus `add-app-vouchers-configuration`. Ist er nicht geliefert, liefert dieser Change ihn mit (tasks 0.1).

Felder:

```ts
chatbotType: z.union([unavailableField,
  z.object({ state: z.literal('value'), value: z.string() }).strict()]), // Save: z.enum(['viind']).nullable() – an = 'viind', aus = null (Schlüssel entfernen)
chatbotSocketUrl: stringField,    // Save: https, ohne Zugangsdaten/Query/Fragment, max 2048
chatbotSocketPath: stringField,   // Save: beginnt mit '/', max 200
chatbotCustomerId: stringField,   // Save: trim, 1..200
chatbotTitle: stringField,        // Save: trim, max 60
chatbotShowAvatar: booleanField,
chatbotInputHint: stringField,    // Save: trim, max 100
chatbotInitPayload: stringField,  // Save: trim, max 500
```

Lesen (ein Aufruf für die Seite):

```ts
type ChatbotConfigurationRead = {
  globalSettings: { id: string; revision: string; fields: { chatbotType: … } };
  chatbotSettings:
    | { state: 'present'; id: string; revision: string; fields: {…}; range: AppVersionRange }
    | { state: 'missing' }                              // Datei fehlt ganz
    | { state: 'mismatch'; ranges: AppVersionRange[] }   // keine Variante mit genau diesem Bereich (Bereiche aller Chatbot-Varianten, die sich überschneiden)
    | { state: 'invalid' }                              // Versionsnummern nicht lesbar oder doppelt, oder mehr als eine unversionierte Variante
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

Ergebnis:

```ts
type ChatbotSyncResult =
  // Alle Dokumente in Antworten nur als Chatbot-Projektion { id, revision, fields } – keine Felder anderer Module
  | { status: 'saved'; documents: { globalSettings?: ChatbotProjection; chatbotSettings?: ChatbotProjection } }
  | { status: 'review'; conflicts: { globalSettings: (keyof …)[]; chatbotSettings: (keyof …)[] }; documents: … }
  | { status: 'partial'; saved: { chatbotSettings: ChatbotProjection }; failed: 'globalSettings'; reason: 'unconfirmed' | 'error' } // 'unconfirmed' = Ausgang ungeklärt
  | { status: 'unsupported' | 'unconfirmed' | 'missing' | 'rangeMismatch' };
```

## Speichern über zwei Dateien (Abgleich in `app-configuration-reconciliation.ts` und `app-configuration-sync.server.ts`)

Reihenfolge auf dem Server, jeder Schritt bricht bei Fehler ohne weiteren Write ab:

1. **Autorisieren** (Entscheidung 2), bevor irgendetwas gelesen oder geantwortet wird.
2. **ID binden:** Die übermittelte ID MUST zu einer Datei mit genau dem Namen `globalSettings` desselben Mandanten gehören (exakter Vergleich, nicht über die Groß-/Kleinschreibung des Mainservers). Sonst Ablehnung. Für die Chatbot-Datei sendet der Client keine ID.
3. **Zugehörige Datei bestimmen:** Der Server ermittelt aus der Variantenliste selbst (nicht aus Angaben des Clients) zur übermittelten `globalSettings`-Variante die `viind-chatbotSettings`-Variante mit genau gleichem Bereich (Entscheidung 7). Gibt es keine oder sind die Nummern ungültig oder doppelt → `rangeMismatch`, kein Write. Das gilt für jede Änderung, auch für Einschalten allein; nur Ausschalten (Entfernen von `chatbotType`) braucht keine Chatbot-Datei. Beim Einschalten prüft der Server zusätzlich Adresse und Kundenkennung im zusammengeführten Stand dieser Datei.
4. **Validieren** gegen den zusammengeführten Stand (Entscheidung 9).
5. **Konflikte für beide Dateien prüfen**, bevor geschrieben wird. Konflikt in einer Datei → `review` mit Konfliktfeldern je Datei, nichts geschrieben.
6. **Write `viind-chatbotSettings`** (Update nach ID mit `expectedRevision`), Readback. `REVISION_CONFLICT` → Abgleich wie heute (`review`), kein zweiter Write. Nicht bestätigt → `unconfirmed` (Ausgang ungeklärt), kein zweiter Write.
7. **Write `globalSettings`** (Update nach ID mit `expectedRevision`), Readback. `REVISION_CONFLICT` oder Fehler → `partial` mit `reason: 'error'`; nicht bestätigt → `partial` mit `reason: 'unconfirmed'`. Beide mit dem gespeicherten Dokument und seiner neuen Revision.

Ändert sich nur eine Datei, entfällt der andere Schritt. Ausschalten ändert nur `globalSettings`.

Nach `partial` übernimmt die Seite Revision und Ausgangsstand des gespeicherten Dokuments; der Schalter bleibt als ungespeicherte Änderung stehen. Bei `reason: 'unconfirmed'` meldet die Seite „Ausgang ungeklärt“, nicht „nicht gespeichert“. Vor jedem erneuten Speichern liest die Seite `globalSettings` frisch und vergleicht (`add-shared-app-configuration`, „Direkte Speicherung mit unabhängigem Ergebnisnachweis“); ist der Schalter dort schon gesetzt, entfällt der Write.

Weiter:
- `paths`: `chatbotType` → `globalSettings` `['settings', 'chatbotType']`; übrige Felder → `viind-chatbotSettings` `[<Schlüssel>]`.
- Wurzel kein Objekt oder doppelter Schlüssel → `unsupported`, kein Write.
- Konfliktentscheidung beim Schalter: Hat jemand anderes `chatbotType` inzwischen auf einen fremden Wert gesetzt, ist nur „Stand im Mainserver“ wählbar; der Server lehnt „Meine Änderung“ dafür ab.
- Namensvergleich exakt (`globalSettings`, `viind-chatbotSettings`); der heutige Pfad liest `globalSettings` ohne Rücksicht auf Groß-/Kleinschreibung (`/^globalsettings$/i`). Für den Chatbot gilt der exakte Vergleich, weil die App die Namen exakt anfragt.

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
- **Teilerfolg:** `Alert` (Error) „Verbindung und Darstellung gespeichert, Schalter „Chatbot nutzen“ nicht gespeichert. Bitte erneut speichern.“; bei ungeklärtem Ausgang „Verbindung und Darstellung gespeichert. Ob der Schalter gespeichert ist, ist unklar. Die Seite prüft das beim nächsten Speichern.“ Der Schalter bleibt als ungespeicherte Änderung stehen.
- **Version ohne Chatbot** (Entscheidung 8): Info „Kein Chatbot in dieser Version. Den Chatbot gibt es in der App erst ab Version 4.3.0.“, keine Felder, Leiste „Keine Änderungen“ (wie „App · Beteiligungsprojekte“ 05).
- **Keine passende Chatbot-Datei** (fehlt, andere Grenzen, Nummern ungültig; Entscheidung 7): Warnung; sichtbar ist nur der Schalter (Wert aus `globalSettings`), Felder der Chatbot-Datei werden nicht gezeigt; steht der Schalter auf an, kann er ausgeschaltet werden, sonst ist er schreibgeschützt.
- **Ungültige Adresse im Bestand bei eingeschaltetem Chatbot:** Feld zeigt den Wert ohne Fehler; erst nach einer Änderung prüft die Seite.
- **Unbekannter oder nicht lesbarer Wert:** siehe Entscheidung 3.
- **Datei nicht lesbar** (Wurzel kein Objekt, doppelter Schlüssel): Fehlerhinweis, keine Felder der Datei, kein Speichern dieser Datei (`unsupported`).

## Befunde

- **Startnachricht ist sichtbar.** `initPayload` erscheint als Sprechblase des Nutzers (`Chatbot.ts` Z. 168–178). Ein Befehl wie `/get_started` stünde im Chat.
- **Name wirkt kaum.** `title` erscheint nur als Initialen im Avatar; bei ausgeschaltetem Avatar ist er unsichtbar.
- **Strukturkatalog übersieht `chatbotType`**, weil die App über einen Typ-Cast zugreift; im Code ist der Zugriff belegt (`ChatbotScreen.tsx` Z. 29–31).
- **Wirkung spätestens am Folgetag.** Die App lädt statische Dateien `cache-first` bis Tagesende (`staticContent.ts` Z. 51, `graphqlHelper.js` Z. 17–19, `refreshIntervalHelper.js` Z. 34–41). Eine Änderung wirkt spätestens am nächsten Tag oder nach Neuinstallation bzw. Löschen des App-Caches.

## Risiken / Trade-offs

- Die Zieladresse ist frei wählbar (nur `https://`). Wer das Schreibrecht hat, kann Chat-Nachrichten der Nutzer an einen beliebigen Server leiten. Gegenmittel: eigenes Recht `chatbot.appConfiguration.update`, gezielt vergeben; Änderungen sind über die Revisionen des Mainservers nachvollziehbar.
- Die passende Chatbot-Variante wird vor dem ersten Write bestimmt; `expectedRevision` sichert nur den Inhalt, nicht die Variantenliste. Legt das SVS-Team genau in diesem Moment eine neue Variante an, kann sich der Bereich verschieben. Das Fenster ist kurz und betrifft nur Pflege im Mainserver; ein erneutes Lesen der Liste vor dem zweiten Write ist ein möglicher späterer Schritt.
- Die Seite ist nur bearbeitbar, wenn beide Dateien dieselben Versionsgrenzen haben. Das kann Bearbeiten verhindern, bis das SVS-Team die Dateien angleicht; dafür kann keine Änderung unbemerkt andere App-Versionen treffen.
- Ohne Verbindungstest kann eine falsche Adresse gespeichert werden; die App zeigt dann den Fehlerzustand. Der Test ist ein späterer Schritt.
- Zwei Dateien in einem Speichern können halb gelingen. Prüfen vor dem ersten Write, die Schreibreihenfolge und `partial` halten die App lauffähig und den Stand nachvollziehbar.
- Der Speichervertrag für zwei Dateien ist neu im gemeinsamen Abgleich. Er bleibt chatbot-spezifisch; eine Verallgemeinerung erst, wenn ein zweites Modul sie braucht.
