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
- Ein gemeinsames „Einstellungen speichern“ über beide Reiter und beide Dateien; Konflikte über den bestehenden Abgleich.
- Fehlt `viind-chatbotSettings`, zeigt die Seite nur einen Hinweis; angelegt wird die Datei unter „App-Konfiguration“.
- Rechte über ein eigenes Plugin (Planungskennung `app-chatbot`, technische ID vor Umsetzung festlegen; im Folgenden `chatbot`): `chatbot.appConfiguration.read` / `.update`.
- Versionswähler „App-Version“ aus `add-app-version-selection` mit grünem bzw. gelbem Hinweis.
- Kachel „Chatbot“ (Icon `message-chatbot`) in der Modul-Übersicht führt auf die Detailseite.

## Abhängigkeit

Baut auf `add-app-weather-configuration` (Modul-Übersicht, Seitenaufbau, `stringField`) und dem Reiter-Aufbau aus `add-app-news-configuration` auf. Nutzt den generischen Dokumenttyp aus `add-app-vouchers-configuration`. Neu: Der gemeinsame Abgleich liest und schreibt das zweite Dokument `viind-chatbotSettings` (Objekt als Wurzel) der gewählten App-Version und speichert beide Dateien in fester Reihenfolge (`design.md`, „Speichern über zwei Dateien“). Angelegt wird die Datei nicht.

## Nicht-Ziele

- Einstieg in den Chatbot (Kachel oder Menüeintrag mit `routeName: "Chatbot"`): gehört zu Navigation (#2183) bzw. Startseite (#2187).
- Weitere Anbieter als viind, solange die App sie nicht unterstützt.
- Verbindungstest beim Speichern (offene Frage 3).
- Keine Schlüssel, Passwörter oder ausführbaren Inhalte in der öffentlichen Datei.
- `subtitle` und `devtoolsListenAddress` bearbeiten.
- Keine Änderung an App, Mainserver oder viind.

## Offene Fragen

1. **Produkt:** Anbieter-Auswahl oder Schalter? **Entschieden (Carsten, 07.12.2026): Schalter „Chatbot nutzen“**, weil die App nur viind unterstützt.
2. **Produkt:** Reicht das Avatar-Kürzel aus dem Namen, oder soll die App den Namen künftig als Text zeigen (App-Thema)? **Annahme: Hilfetext erklärt das Kürzel.**
3. **Produkt:** Verbindungstest beim Speichern gewünscht? **Annahme: nein, späterer Schritt.**
4. **Technik:** Wofür ist `devtoolsListenAddress`? **Annahme: erhalten.**
5. **Technik:** `subtitle` laut App-Doku ungenutzt. **Annahme: erhalten, nicht anzeigen.**
6. **Technik:** Ist `customerId` aus Sicht von viind unbedenklich öffentlich? **Annahme: ja, öffentliche Kennung, Hilfetext warnt vor Passwörtern.**
7. **Technik:** Zwei Dateien in einem Speichern mit Teilerfolgsmeldung oder getrennt? **Annahme: ein Speichern; beide vorher prüfen, zuerst `viind-chatbotSettings`, dann `globalSettings`, Teilerfolg als `partial`** (`design.md`, „Speichern über zwei Dateien“). Fehlende Datei anlegen? **Entschieden (Carsten, 08.12.2026): nein, nur Hinweis.**
8. **Technik (Frage an Daniel):** Die App verbindet sich per WebSocket (`src/hooks/Chatbot.ts` Z. 129–133). Muss die Adresse auch `wss://` erlauben, oder nutzt viind immer `https://`? **Annahme: nur `https://`, ohne Query und Fragment; ein abweichender Bestandswert wird bei eingeschaltetem Chatbot erst bei Änderung geprüft.** Dazu: Liest socket.io-client einen Pfad in der Adresse als Namespace, sodass der Pfad nur ins Feld „Pfad“ gehört? **Annahme: Adresse ohne Pfad empfehlen (Hilfetext), nicht erzwingen.**
9. **Technik:** Was gilt, wenn `globalSettings` und `viind-chatbotSettings` unterschiedliche Versionsgrenzen haben? **Annahme: Seite schreibgeschützt mit Hinweis auf beide Bereiche; Angleichen unter „App-Konfiguration“** (`design.md`, Entscheidung 7). Der Schalter schreibt nur `globalSettings` und bleibt bedienbar.
10. **Produkt:** Darf die Startnachricht ein Befehl wie `/get_started` sein? **Annahme: ja, Freitext bis 500 Zeichen; der Dienst wertet ihn aus, die App führt nichts aus.**

## Impact

- Affected specs: neue Capability `app-chatbot-configuration`
- Affected code: `packages/sva-mainserver` (Dokumenttyp `viind-chatbotSettings`, Verträge, Abgleich), `packages/routing` (Route), `apps/sva-studio-react` (Seite, Formular, Breadcrumbs, i18n), neues Chatbot-Plugin mit Registrierung im Plugin-Katalog (Actions), `apps/sva-studio-react/src/lib/app-configuration-sync.server.ts` und `app-configuration-access.ts` (Autorisierung)
- Affected arc42 sections: `docs/architecture/05-building-block-view.md` (neues Chatbot-Plugin, zweiter Dokumenttyp im Abgleich), `docs/architecture/08-cross-cutting-concepts.md` (Plugin-Rechte, Speichern über zwei Dateien mit gleichen Versionsgrenzen)
- Gestaltung: Figma „Designsystem SVA Studio“ → Seite „App · Chatbot“
- Referenzen: App `smart-village-app-app` (`src/screens/ChatbotScreen.tsx`, `src/hooks/Chatbot.ts`, `src/types/Chatbot.ts`, `src/components/Chat.js`, `src/config/texts.js`)
