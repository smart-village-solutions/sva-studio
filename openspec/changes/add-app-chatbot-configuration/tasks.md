[Tracking in GitHub Issue #2200](https://github.com/smart-village-solutions/sva-studio/issues/2200)

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob `add-app-weather-configuration`, der Reiter-Aufbau aus `add-app-news-configuration` und ein zweiter Dokumenttyp im Abgleich (`add-app-vouchers-configuration`) umgesetzt sind; sonst Grundlagen mitliefern.
- [ ] 0.2 Offene Fragen aus `proposal.md` bestätigen lassen; Annahmen gelten bis dahin.
- [ ] 0.3 Chatbot-Plugin anlegen (technische ID festlegen) mit den Actions `chatbot.appConfiguration.read` / `.update`; Registrierung im Plugin-Katalog, Aktivierung und Rollenverwaltung; Host prüft die Actions serverseitig.

## 1. Verträge und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Dokumenttyp `viind-chatbotSettings` lesen, schreiben und anlegen.
- [ ] 1.2 Felder aus `design.md` in Fields-, Save- und Choices-Schema; Pflichtprüfung bei eingeschaltetem Chatbot.
- [ ] 1.3 Schreibreihenfolge `viind-chatbotSettings` vor `globalSettings`, Teilerfolg als eigenes Ergebnis.
- [ ] 1.4 Tests in `app-configuration-reconciliation.test.ts`:
  - fehlende Werte → `missing`, kein Default
  - `showAvatar: null` → wie fehlend, kein Write ohne Änderung
  - anderer `chatbotType` im Bestand → nur lesend, bleibt unverändert
  - Schalter aus → `settings.chatbotType` entfernt, `viind-chatbotSettings` unverändert
  - Adresse ohne `https://`, Pfad ohne `/` → Fehler, kein Write
  - Adresse mit Benutzername oder Passwort → Fehler, kein Write
  - Versionsgrenzen beider Dateien gleich → beide gewählten IDs geschrieben; ungleich → kein Write
  - fehlende Datei, die danach einen anderen Bereich hätte → nicht angelegt
  - `subtitle`, `devtoolsListenAddress` und unbekannte Schlüssel bleiben byte-gleich
  - fehlende Datei wird beim Speichern angelegt
  - zweiter Write scheitert → Teilerfolg gemeldet
  - Konflikt je Dokument → `review`
- [ ] 1.5 Im gemeinsamen Serverpfad `app-configuration-sync.server.ts` die Chatbot-Felder beider Dateien vor Projektion, Konfliktantwort und Write autorisieren. Tests: allgemeine Actions allein gewähren keinen Zugriff; nur das Chatbot-Leserecht lässt die Projektion zu; nur Lese- und Schreibrecht können ausschließlich Chatbot-Felder ändern; gemischte Requests mit unerlaubtem Feld oder unerlaubter Konfliktentscheidung werden vollständig abgelehnt.

## 2. Route und Navigation

- [ ] 2.1 `appModuleChatbot: '/app-configuration/modules/chatbot'`; Bindings wie `appModuleWeather`.
- [ ] 2.2 Breadcrumbs „Anwendungen / App / Module“; Seitenleiste bleibt auf „Module“.
- [ ] 2.2a `appModules`: `chatbot.appConfiguration.read` in `requiredAnyPermissions` aufnehmen; Kachel nur mit diesem Recht zeigen.
- [ ] 2.3 Kachel „Chatbot“ (Icon `message-chatbot`) verlinken.
- [ ] 2.4 Tests: `breadcrumbs.test.ts`, `app-route-bindings.test.tsx`, `packages/routing/src/app.routes.test.tsx`; Rolle nur mit Chatbot-Leserecht erreicht die Übersicht und sieht nur die Chatbot-Kachel.

## 3. Oberfläche

- [ ] 3.1 `-chatbot-form.tsx` nach Figma-Seite „App · Chatbot“ (Frames 01–06); Komponenten nur aus `@sva/studio-ui-react`.
- [ ] 3.2 Reiter mit erhaltenem Zustand und Fehlermarkierung; Smartphone-Auswahl „Chatbot-Bereiche“.
- [ ] 3.3 Zustand „Nicht eingerichtet“ (Frame 03) und nicht gestaltete Zustände aus `design.md`.
- [ ] 3.4 Speicherleiste: ohne Änderung „Alle Änderungen gespeichert“ ohne Button; bei Feldfehler Hinweis und kein „Einstellungen speichern“ (`add-app-weather-configuration`, Entscheidung 15).
- [ ] 3.5 Texte unter `interfaces.appConfiguration.chatbot.*` in DE und EN.
- [ ] 3.5a Hinweis bei abweichenden Versionsgrenzen (`design.md`, Entscheidung 11), Seite dann schreibgeschützt.
- [ ] 3.6 Komponententests: Nicht festgelegt, „Festlegung entfernen“ nur bei optionalen Feldern, kein Zurücksetzen beim Schalter, Validierung, Speichern ohne Änderung schreibt nicht, Teilerfolg, Konflikt, Schreibschutz ohne `.update`.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: `settings.chatbotType` und `viind-chatbotSettings` als im Studio bearbeitbar kennzeichnen.
- [ ] 4.2 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Chatbot.
- [ ] 4.3 arc42: `05-building-block-view.md` (Chatbot-Plugin, Dokumenttyp `viind-chatbotSettings`) und `08-cross-cutting-concepts.md` (Plugin-Rechte, gemeinsames Schreiben zweier Dateien) ergänzen.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-chatbot-configuration --strict`.
- [ ] 5.2 Tastatur-, Fokus- und Screenreader-Prüfung und Smartphone-Ansicht (Frame „05 · Smartphone“).
- [ ] 5.3 Abnahme auf Dev: (a) Speicherung beider Dateien per Readback, (b) App-Wirkung in einer Test-App mit viind-Testzugang (Verbindung, Avatar, Platzhalter, Startnachricht), (c) fachliche Abnahme durch Carsten.
