# Change: Verbindung und Darstellung des Chatbots im Studio einstellen

## Why

App-Verantwortliche sollen ohne JSON-Kenntnisse festlegen können, mit welchem Chatbot-Dienst sich die Smart Village App verbindet und wie der Chat aussieht ([#2200](https://github.com/smart-village-solutions/sva-studio/issues/2200), Reihenfolge 17/31 laut [#2180](https://github.com/smart-village-solutions/sva-studio/issues/2180)). Erster Arbeitsschritt laut Ticket: Anbietertyp und unterstützte Optionen anhand der App-Version bestätigen.

Ergebnis: Seit App 4.3.0 gibt es einen Chatbot-Screen, der Vertrag ist in 4.3.0 und 5.0.0 gleich. Die App unterstützt genau einen Anbieter (viind, Socket.IO). `settings.chatbotType` wählt die Datei `<Typ>-chatbotSettings`.

## What Changes

- Neue Detailseite **Anwendungen → App → Module → Chatbot** (`/app-configuration/modules/chatbot`), gestaltet nach der Figma-Seite **„App · Chatbot“**, mit zwei Reitern:
  - **Verbindung**: Schalter „Chatbot nutzen“ (`globalSettings` `settings.chatbotType`: an = `viind`, aus = Schlüssel entfernt), Adresse des Chatbot-Servers (`socketUrl`), Pfad (`socketPath`), Kundenkennung (`customerId`)
  - **Darstellung**: Name des Chatbots (`title`), Avatar anzeigen (`showAvatar`), Platzhalter im Eingabefeld (`inputHint`), Startnachricht (`initPayload`)
- Alle Felder außer dem Schalter liegen in der eigenen Datei **`viind-chatbotSettings`**. `subtitle` und `devtoolsListenAddress` bleiben erhalten, werden nicht angezeigt.
- Hinweis „Benötigte Schnittstelle: Chatbot-Dienst (viind)“, weil die App den Dienst direkt anspricht.
- Ein gemeinsames „Einstellungen speichern“ über beide Reiter und beide Dateien nach `add-app-configuration-module-contract`, Entscheidung 11 (Leitdokument `globalSettings`, Folgedokument `viind-chatbotSettings`).
- Fehlt `viind-chatbotSettings`, zeigt die Seite nur einen Hinweis; angelegt und angeglichen wird sie vom SVS-Team im Mainserver.
- Rechte über ein eigenes Plugin (Planungskennung `app-chatbot`, technische ID vor Umsetzung festlegen, #2200 Z. 13; im Folgenden `chatbot`): `chatbot.appConfiguration.read` / `.update`.
- Versionswähler „App-Version“ aus `add-app-version-selection` mit grünem bzw. gelbem Hinweis.
- Kachel „Chatbot“ (Icon `message-chatbot`) in der Modul-Übersicht führt auf die Detailseite.

## Abhängigkeit

Baut auf `add-app-weather-configuration` (Modul-Übersicht, Seitenaufbau, `stringField`) und dem Reiter-Aufbau aus `add-app-news-configuration` auf. Nutzt den generischen Dokumenttyp aus `add-app-vouchers-configuration`. Setzt `add-app-configuration-module-contract` voraus: Leit- und Folgedokument, passende Variante und Speichern über mehrere Dateien nach dessen Entscheidung 11. Das Folgedokument `viind-chatbotSettings` (Objekt als Wurzel) wird nicht angelegt.

## Nicht-Ziele

- Einstieg in den Chatbot (Kachel oder Menüeintrag mit `routeName: "Chatbot"`): gehört zu Navigation (#2183) bzw. Startseite (#2187).
- Weitere Anbieter als viind, solange die App sie nicht unterstützt.
- Verbindungstest beim Speichern.
- Keine Schlüssel, Passwörter oder ausführbaren Inhalte in der öffentlichen Datei.
- `subtitle` und `devtoolsListenAddress` bearbeiten.
- Keine Änderung an App, Mainserver oder viind.

## Impact

- Affected specs: neue Capability `app-chatbot-configuration`
- Affected code: `packages/sva-mainserver` (Dokumenttyp `viind-chatbotSettings`, Verträge, Abgleich), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n), neues Chatbot-Plugin mit Registrierung im Plugin-Katalog (Actions), `apps/sva-studio-react/src/lib/app-configuration-sync.server.ts` und `app-configuration-access.ts` (Autorisierung)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (neues Chatbot-Plugin, zweiter Dokumenttyp im Abgleich), `docs/architecture/08-cross-cutting-concepts.md` (Plugin-Rechte, Speichern über zwei Dateien nach Vertrag Entscheidung 11)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Chatbot“
- Referenzen: App `smart-village-app-app` (`src/screens/ChatbotScreen.tsx`, `src/hooks/Chatbot.ts`, `src/types/Chatbot.ts`, `src/components/Chat.js`, `src/config/texts.js`)
