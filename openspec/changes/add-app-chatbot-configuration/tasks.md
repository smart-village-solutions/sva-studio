[Tracking in GitHub Issue #2200](https://github.com/smart-village-solutions/sva-studio/issues/2200)

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob `add-app-weather-configuration`, der Reiter-Aufbau aus `add-app-news-configuration` und der generische Dokumenttyp `appConfigurationDocumentSchema` aus `add-app-vouchers-configuration` umgesetzt sind; sonst Grundlagen mitliefern.
- [ ] 0.2 Offene Fragen aus `proposal.md` bestätigen lassen; Annahmen gelten bis dahin.
- [ ] 0.3 Chatbot-Plugin anlegen (technische ID festlegen) mit den Actions `chatbot.appConfiguration.read` / `.update`; Registrierung im Plugin-Katalog, Aktivierung je Mandant und Rollenverwaltung; Host prüft die Actions serverseitig.

## 1. Verträge und Abgleich (`packages/sva-mainserver`, `apps/sva-studio-react/src/lib`)

- [ ] 1.1 Dokumenttyp `viind-chatbotSettings` lesen und nach ID schreiben; kein Anlegen, kein Kopieren. Namensvergleich exakt für `globalSettings` und `viind-chatbotSettings`.
- [ ] 1.2 Felder, Lese-, Speicher- und Ergebnisvertrag aus `design.md` („Vertragsänderungen“): `chatbotConfigurationSaveSchema` mit je einem Teil pro Datei, `globalSettings`-Teil immer Pflicht (gewählte Variante), Ergebnis `partial` (mit `reason`) und `rangeMismatch`; Lesezustände `present`, `missing`, `mismatch`, `invalid`, `unsupported`.
- [ ] 1.3 Ablauf „Speichern über zwei Dateien“ aus `design.md`: autorisieren, IDs binden, zugehörige Chatbot-Variante selbst bestimmen, validieren, Konflikte beider Dateien prüfen, dann Write 1 mit `expectedRevision` und Readback, dann Write 2 mit `expectedRevision` und Readback.
- [ ] 1.4 Tests in `app-configuration-reconciliation.test.ts`:
  - fehlende Werte → `missing`, kein Default; `showAvatar: null` → wie fehlend, kein Write ohne Änderung
  - `chatbotType` fehlend, `null`, `""` → aus; anderer Text → nur lesend, bleibt unverändert; kein Text → `unsupported`
  - Schalter aus → nur `settings.chatbotType` entfernt, `viind-chatbotSettings` unverändert; Request mit zugleich geänderten Feldern der Verbindungsdatei → abgelehnt
  - Adresse ohne `https://`, mit Benutzername/Passwort, mit Query oder Fragment, über 2048 Zeichen → Fehler, kein Write
  - Pfad ohne `/`, Kundenkennung leer oder über 200, Name über 60, Platzhalter über 100, Startnachricht über 500 → Fehler, kein Write
  - Einschalten mit ungültiger oder fehlender Adresse/Kundenkennung im Bestand → Fehler; bei eingeschaltetem Chatbot sperrt ein unveränderter ungültiger Bestandswert nicht
  - `subtitle`, `devtoolsListenAddress`, unbekannte Schlüssel und Nachbarn in `globalSettings` bleiben byte-gleich
  - Wurzel kein Objekt, doppelter Schlüssel → `unsupported`, kein Write
  - keine Chatbot-Variante mit gleichem Bereich (fehlt, andere Grenzen, unversioniert gegen versioniert) → `rangeMismatch` für jede Änderung inkl. Einschalten; Ausschalten bleibt möglich
  - Versionsnummern der Chatbot-Datei ungültig oder doppelt → `rangeMismatch`, kein Write
  - Bereiche gleich → beide IDs geschrieben; nur Felder der Verbindungsdatei geändert → Bereichsprüfung greift ebenso
  - unversioniert gegen unversioniert mit verschiedener nächster Version → `rangeMismatch`
  - Request mit ID für die Chatbot-Datei → vom Schema abgelehnt (der Server bestimmt die Variante)
  - Antworten (`saved`, `review`, `partial`) enthalten nur Chatbot-Felder, keine anderen `globalSettings`-Felder
  - Einschalten: zusammengeführter Stand von Adresse und Kundenkennung geprüft
  - `globalSettings`-ID einer anderen Datei (auch abweichende Groß-/Kleinschreibung) → abgelehnt, kein Write
  - Konflikt in einer der beiden Dateien → `review`, keine Datei geschrieben
  - Write 1 `REVISION_CONFLICT` → `review`; nicht bestätigt → `unconfirmed`, kein Write 2
  - Write 2 scheitert → `partial` (`error`); unbestätigt → `partial` (`unconfirmed`); beide mit neuer Revision
  - fremder `chatbotType` im Konflikt → Wahl „Meine Änderung“ abgelehnt
  - `other` oder Zahl als `chatbotType` im Bestand plus Änderung per API → abgelehnt, kein Write
  - zwei unversionierte Varianten der Chatbot-Datei → `invalid`, kein Write; Grenzen `5.0` und `5.0.0` gelten als gleich
  - Einschalten ohne Feldänderung mit veralteter `baselineRevision` der Chatbot-Datei → `review`
  - Variantenbefehle (Anlegen, Kopieren) für `viind-chatbotSettings` → abgelehnt
- [ ] 1.5 Im gemeinsamen Serverpfad `app-configuration-sync.server.ts` und `app-configuration-access.ts` die Chatbot-Rechte vor Variantenliste, Lesen nach ID, Projektion, Konfliktantwort und Write prüfen. Tests: Plugin nicht aktiv → abgelehnt; allgemeine Actions allein gewähren keinen Zugriff; nur das Chatbot-Leserecht lässt Liste und Projektion der beiden Dateien zu, keiner anderen Datei; nur Lese- und Schreibrecht können ausschließlich Chatbot-Felder ändern; gemischte Requests mit unerlaubtem Feld oder unerlaubter Konfliktentscheidung werden vollständig abgelehnt; Lese-Projektion und Variantenliste enthalten mit reinen Chatbot-Rechten keine Felder oder Dateien anderer Module.

## 2. Route und Navigation

- [ ] 2.1 `appModuleChatbot: '/app-configuration/modules/chatbot'`; Bindings wie `appModuleWeather`, Guard mit `chatbot.appConfiguration.read`.
- [ ] 2.2 Breadcrumbs „Anwendungen / App / Module“; Seitenleiste bleibt auf „Module“.
- [ ] 2.3 `appModules`: `chatbot.appConfiguration.read` in `requiredAnyPermissions` aufnehmen; Kachel „Chatbot“ (Icon `message-chatbot`) nur mit diesem Recht zeigen und verlinken.
- [ ] 2.4 Tests: `breadcrumbs.test.ts`, `app-route-bindings.test.tsx`, `packages/routing/src/app.routes.test.tsx`; Rolle nur mit Chatbot-Leserecht erreicht die Übersicht und sieht nur die Chatbot-Kachel; ohne Recht oder bei inaktivem Chatbot-Plugin kein Zugriff auf die Detailseite.

## 3. Oberfläche

- [ ] 3.1 `-chatbot-form.tsx` nach Figma-Seite „App · Chatbot“ (Frames 01–06); Komponenten nur aus `@sva/studio-ui-react`.
- [ ] 3.2 Reiter mit erhaltenem Zustand und Fehlermarkierung; Smartphone-Auswahl „Chatbot-Bereiche“.
- [ ] 3.3 Zustand „Chatbot aus“ (Frame 03) und nicht gestaltete Zustände aus `design.md`: keine passende Chatbot-Datei, Version ohne Chatbot, Teilerfolg, Datei nicht lesbar, eigener Wert.
- [ ] 3.4 Speicherleiste: ohne Änderung „Alle Änderungen gespeichert“ ohne Button; bei Feldfehler Hinweis und kein „Einstellungen speichern“ (`add-app-weather-configuration`, Entscheidung 15).
- [ ] 3.5 Texte unter `interfaces.appConfiguration.chatbot.*` in DE und EN.
- [ ] 3.6 Komponententests:
  - Nicht festgelegt; „Festlegung entfernen“ nur bei gesetzten optionalen Texten; kein Zurücksetzen beim Schalter
  - Schalter aus blendet die Felder der Verbindungsdatei aus und verwirft deren ungespeicherte Änderungen
  - eigener Wert (`other`) schreibgeschützt mit Hinweis
  - Validierung und Pflichtprüfung beim Einschalten; Reiter mit Fehler markiert
  - Speichern ohne Änderung schreibt nicht
  - Teilerfolg übernimmt neue Revision; Konflikt je Datei mit „Abgleich bestätigen“
  - Schreibschutz ohne `.update` („Chatbot ansehen“)
  - Hinweis „Benötigte Schnittstelle“ ohne Link
  - Versionswähler: ältere Version schreibgeschützt mit Aktionen im Hinweis; „Kein Chatbot“ nur bei Bereichen vor 4.3.0; Bereich mit 4.3.0 und unversionierte Variante zeigen Felder
  - Datei fehlt: eigener Hinweis, Einschalten nicht möglich; keine passende Variante (andere Grenzen, ungültige Nummern): Hinweis mit beiden Bereichen, Seite schreibgeschützt; in beiden Fällen bei eingeschaltetem Chatbot nur Ausschalten möglich
  - Neu einrichten: Einschalten zeigt die Felder sofort; Speichern erst mit gültiger Adresse und Kundenkennung
  - Teilerfolg mit ungeklärtem Ausgang zeigt „Ausgang ungeklärt“; erneutes Speichern liest `globalSettings` frisch, Schalter schon gesetzt → kein Write
  - grüner Hinweis „Aktuelle Version“ bei der neuesten Variante
  - Abweichungshinweis je Datei (Schalter gegen `globalSettings`, übrige Felder gegen `viind-chatbotSettings`)
  - „Abgleich bestätigen“ erst nach Entscheidung für jedes Feld aktiv

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: `settings.chatbotType` und `viind-chatbotSettings` als im Studio bearbeitbar kennzeichnen.
- [ ] 4.2 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Chatbot, mit Hinweis auf die Wirkung spätestens am Folgetag.
- [ ] 4.3 arc42: `05-building-block-view.md` (Chatbot-Plugin, Dokumenttyp `viind-chatbotSettings`) und `08-cross-cutting-concepts.md` (Plugin-Rechte, Speichern über zwei Dateien mit gleichen Versionsgrenzen) ergänzen.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm check:server-runtime`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-chatbot-configuration --strict`.
- [ ] 5.2 Tastatur-, Fokus- und Screenreader-Prüfung und Smartphone-Ansicht (Frame „05 · Smartphone“).
- [ ] 5.3 Abnahme auf Dev: (a) Speicherung beider Dateien per Readback, (b) App-Wirkung in einer Test-App mit viind-Testzugang (Verbindung, Avatar, Platzhalter, Startnachricht) nach Löschen des App-Caches oder am Folgetag, (c) fachliche Abnahme durch Carsten.
