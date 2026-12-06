[Tracking in GitHub Issue #2196](https://github.com/smart-village-solutions/sva-studio/issues/2196)

## 0. Vorbereitung

- [ ] 0.1 Die 17 Modul-Icons von der Figma-Seite „App · Wetter“ (Block „Icon-Vorschläge · App-Module (Tabler)“) in die Komponentenbibliothek übernehmen; im Code die gleichnamigen Icons aus `@tabler/icons-react` verwenden.
- [ ] 0.2 Offene Fragen aus `design.md` (Widget-Darstellungsoptionen, Modul-Gruppen, Auswahl der Modul-Icons) bestätigen lassen; Annahmen gelten bis dahin.
- [ ] 0.3 Wetter-Plugin anlegen (technische ID festlegen) mit den Actions `weather.appConfiguration.read` / `.update`; Registrierung im Plugin-Katalog und Rollenverwaltung; Host prüft die Actions serverseitig.
- [ ] 0.4 Versionswähler aus `add-app-version-selection` mit dieser Seite liefern (Seitenkopf, grüner und gelber Hinweis, Aktionen im Hinweiskasten).
- [ ] 0.5 Prüfabruf nur bei einer Änderung der Wassertemperatur-Konfiguration mit gesetzter Zieladresse. Bestehenden `fetchPublicHttps` nutzen, ohne Weiterleitungen, mit festem Zeitlimit und ohne Auslesen des Antwortkörpers. Tests für abgewiesene Ziele, Weiterleitung, Timeout, 401/403, Erfolg, einheitliche Fehlermeldung und keine Ausgabe des Schlüssels. Bei reinen Warnungsänderungen kein Abruf; bei Adresswechsel neuen Schlüssel verlangen.

## 1. Verträge und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 In `src/app-configuration.ts` die Feldarten `stringField` und `secretField` ergänzen; `appConfigurationFieldsSchema`, `appConfigurationSaveSchema.changes` und `.choices` um `weatherAlerts`, `waterTemperatureUrl`, `waterTemperatureSecret` erweitern (siehe `design.md` → „Vertragsänderungen“). `waterTemperatureUrl` akzeptiert nur absolute `https://`-URLs.
- [ ] 1.2 In `src/server/app-configuration-reconciliation.ts` die drei Pfade in `paths` eintragen und in `readAppConfigurationFields` projizieren. Für `waterTemperatureSecret` ausschließlich `{ state: 'set' }`, `missing` oder `unsupported` zurückgeben, nie den Wert.
- [ ] 1.3 In `reconcileAppConfiguration` die Sonderregel für das Geheimnis umsetzen: Konflikt bei abweichendem Zustand oder geänderter Revision; `choices.waterTemperatureSecret === 'mainserver'` lässt den Wert unverändert.
- [ ] 1.4 Tests in `src/server/app-configuration-reconciliation.test.ts`:
  - fehlendes `settings.weather` → `showAlerts: true` legt Container und Schlüssel an, alle anderen Bytes bleiben gleich
  - `null` entfernt nur den Blatt-Schlüssel
  - `settings.weather` als String → `unsupported`, kein Write
  - unbekannte Nachbarn in `settings.weather` und `settings.waterTemperature` bleiben erhalten
  - doppelter Schlüssel → `unsupported`
  - Projektion enthält den Geheimniswert in keinem Feld (`JSON.stringify` der Projektion enthält den Testwert nicht)
  - Geheimnis ersetzen ohne fremde Änderung → `ready`; mit geänderter Revision → `review` mit Konflikt `waterTemperatureSecret`
  - Entfernen bei leerer Adresse → nur Schlüssel weg; Adresse leeren → Adresse und Schlüssel gemeinsam entfernen; Entfernen bei verbleibender Adresse wird abgelehnt
  - ungültige URL (`http://…`, relativ) wird vom Save-Schema abgelehnt
- [ ] 1.5 Im gemeinsamen Serverpfad `app-configuration-sync.server.ts` die drei Wetter-Felder vor Projektion, Konfliktantwort, Prüfabruf und Write autorisieren. Tests: allgemeine Actions allein gewähren keinen Zugriff auf Wetter-Felder; nur Wetter-Leserecht lässt die Wetter-Projektion zu; nur Wetter-Lese- und -Schreibrecht können ausschließlich Wetter-Felder ändern; gemischte Requests mit unerlaubtem Feld oder unerlaubter Konfliktentscheidung werden vollständig abgelehnt.
- [ ] 1.6 Test in `src/server/service-internals/service-app-configuration.test.ts`: Antworten von `getAppConfiguration` und `save` enthalten den Geheimniswert nicht, auch nicht im Fehlerfall.

## 2. Route und Navigation

- [ ] 2.1 `packages/routing/src/route-paths.ts`: `appModules: '/app-configuration/modules'` und `appModuleWeather: '/app-configuration/modules/weather'`.
- [ ] 2.2 `packages/routing/src/app-admin-route-definitions.ts`: Bindings mit Guard `account` und Modul `app`. `appModules` nutzt `requiredAnyPermissions` mit den Leserechten der verfügbaren Module (anfangs Wetter) und zeigt nur die jeweils berechtigten Kacheln. `appModuleWeather` erfordert `weather.appConfiguration.read`; Dokumentationsseite `mobile-app.configuration`.
- [ ] 2.3 `packages/routing/src/app-route-bindings.ts` und `apps/sva-studio-react/src/routing/app-route-bindings.tsx`: Bindings auf Übersicht und Detailseite (lazy wie `AppConfigurationRoutePage`).
- [ ] 2.4 `apps/sva-studio-react/src/components/sidebar-primary-items.tsx`: in `buildAppConfigurationItems` den Eintrag `{ id: 'app-modules', to: '/app-configuration/modules', label: t('interfaces.appConfiguration.modules.navigation'), icon: IconLayoutDashboard }` als Unterpunkt der Gruppe „App“ (Figma Frames 00/01); auf der Detailseite bleibt „Module“ ausgewählt. Keine dritte Ebene.
- [ ] 2.5 Breadcrumbs in `apps/sva-studio-react/src/lib/breadcrumbs.routes.ts`: Übersicht „Anwendungen / App“ › „Module“; Detailseite „Anwendungen / App / Module“ › „Wetter“.
- [ ] 2.6 Tests ergänzen: `Sidebar.test.tsx` (Eintrag nur mit Modul `app` und Leserecht), `breadcrumbs.test.ts`, `app-route-bindings.test.tsx`, `packages/routing/src/app.routes.test.tsx`.

## 3. Oberfläche

- [ ] 3.1 Übersichtsseite `/app-configuration/modules` nach Figma Frame 00: Seitentitel „Module“ mit Hilfe-Symbol, Kacheln (`Card` Density=Compact mit Icon-Fläche wie `-home-action-cards.tsx`, Icon laut `design.md` Entscheidung 3, vier je Zeile, ganze Kachel als Link) je App-Modul mit Titel und Kurzbeschreibung, gruppiert unter Zwischenüberschriften mit Anzahl und Erklärsatz (Inhalte; Alltag und Service; Beteiligung und Engagement; Information und Sicherheit; Gruppen als statische Liste im Code, leere Gruppen ausgeblendet); die Kachel „Wetter“ führt auf die Detailseite, Kacheln ohne Detailseite sind als „in Vorbereitung“ erkennbar oder ausgeblendet (Annahme: ausgeblendet). Übersicht und Detailseite zeigen den Versionswähler „App-Version“ aus `add-app-version-selection` (0.4).
- [ ] 3.1a Block „Benötigte Schnittstelle“ auf der Detailseite: `Alert` (Info) mit Link „Zu den Schnittstellen“ (Route der Schnittstellen-Seite unter System).
- [ ] 3.2 `-weather-form.tsx`: Aufbau exakt nach Figma-Seite „App · Wetter“ (Frames 01, 01b und 02–06) und `design.md` → „Oberfläche“: Seitentitel mit Hilfe-Symbol (`Help` Layout=Icon, Hilfetext unter `interfaces.appConfiguration.weather.help.*`), Abschnitte als Cards mit Titel und Erklärsatz, Optionszeile Switch + Titel + Beschreibung ohne eigenen Kasten, Badge „Nicht festgelegt“, ein gemeinsames „Einstellungen speichern“. Komponenten ausschließlich aus `@sva/studio-ui-react`.
- [ ] 3.3 Geheimnis wie Figma Frames 01/02/03: Badge „Hinterlegt“/„Nicht hinterlegt“/„Wird beim Speichern ersetzt“; „Schlüssel ersetzen“/„Schlüssel hinterlegen“ öffnet ein Passwortfeld (eigene Eingabe ein-/ausblendbar); „Schlüssel entfernen“ (tertiär) mit Bestätigungsdialog, destruktive Aktion im Dialog. Konfliktanzeige für dieses Feld nur mit Zuständen.
- [ ] 3.4 `ConflictTable` und `display` so erweitern, dass Zeichenketten- und Geheimnisfelder lesbar dargestellt werden; das bestehende Formular „Allgemein/Design“ zeigt die Wetter-Felder nicht.
- [ ] 3.5 Texte unter `interfaces.appConfiguration.weather.*` in `apps/sva-studio-react/src/i18n/resources/de/interfaces.resources.ts` und `en/…` (Seitentitel, Beschreibung, Navigation, Abschnitte, Labels, Optionen, Hilfetexte, Hinweise, Badges, Aktionen, Dialog, Fehler).
- [ ] 3.6 Komponententests nach Muster `-editor.test.tsx`: Laden mit fehlenden Werten (Badge „Nicht festgelegt“), Schalter setzt Wert, kein Zurücksetzen beim Schalter, ungültige URL blockiert Speichern, Ersetzen und Entfernen des Schlüssels, reine Warnungsänderung trotz ungültiger unveränderter Temperaturwerte, Konfliktdarstellung ohne Geheimniswert, Hinweis „Benötigte Schnittstelle“ mit Link, Schreibschutz ohne `.update` („Wetter ansehen“).

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: die drei Pfade als im Studio bearbeitbar kennzeichnen.
- [ ] 4.2 `docs/architecture/05-building-block-view.md` und `08-cross-cutting-concepts.md` (Abschnitt „Gemeinsamer Abgleich der App-Konfiguration“): Feldart Geheimnis beschreiben.
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Wetter.

## 5. Nachweise

- [ ] 5.1 Gates für den geänderten Bereich: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-weather-configuration --strict`.
- [ ] 5.2 Tastatur-, Fokus- und Screenreader-Prüfung der Seite (Schalter, Badges, Ersetzen-Feld, Dialog) und Smartphone-Ansicht (Figma Frame 06); Abgleich mit dem Block „Bedienung und Barrierefreiheit“ auf der Figma-Seite.
- [ ] 5.3 Abnahme auf Dev, getrennt dokumentiert: (a) Speicherung im Mainserver-JSON per Readback, (b) App-Wirkung in einer Test-App (Warnungen sichtbar; Wassertemperatur-Widget lädt).
