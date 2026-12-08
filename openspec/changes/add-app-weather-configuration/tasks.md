[Tracking in GitHub Issue #2196](https://github.com/smart-village-solutions/sva-studio/issues/2196)

Voraussetzung: `add-app-configuration-module-contract` (Feldregister, Rechte je Feld, Ergebnisstatus `rejected` / `invalid`, Navigation, Mindest-App-Version) und ADR-073 (`docs/adr/ADR-073-modulrechte-im-gemeinsamen-app-konfigurationsabgleich.md`).

## 0. Vorbereitung

- [ ] 0.1 Die 17 Modul-Icons von der Figma-Seite „App · Wetter“ (Block „Icon-Vorschläge · App-Module (Tabler)“) in die Komponentenbibliothek übernehmen; im Code die gleichnamigen Icons aus `@tabler/icons-react` verwenden.
- [ ] 0.2 Offene Fragen aus `design.md` (Widget-Darstellungsoptionen, Modul-Gruppen, Auswahl der Modul-Icons, Plugin-ID, Pflicht-Schlüssel an Philipp) bestätigen lassen; Annahmen gelten bis dahin.
- [ ] 0.3 Plugin-Paket `packages/plugin-weather` anlegen (Annahme ID `weather`), das nur die Actions `weather.appConfiguration.read` / `.update` mitbringt; Registrierung im Plugin-Katalog und Rollenverwaltung. Seite, Route und Feldregister bleiben im Host.
- [ ] 0.4 Versionswähler aus `add-app-version-selection` mit dieser Seite liefern (Seitenkopf, Datei `globalSettings` genannt, grüner und gelber Hinweis, Aktionen im Hinweiskasten).
- [ ] 0.5 Prüfabruf nur bei einer Änderung von Adresse oder Schlüssel mit gesetzter Adresse, nach Autorisierung und Konfliktentscheidung. `GET` über `fetchPublicHttps`, ohne Weiterleitungen, mit festem Zeitlimit, Header `Authorization: <Schlüssel>` als Rohwert, Antwortkörper nicht auslesen. Tests: abgewiesene Ziele, Weiterleitung, Timeout, 401/403, 204 (→ `rejected`/`checkFailed`), 200 (Erfolg), Header ohne Präfix, einheitliche Meldung, keine Ausgabe des Schlüssels; reine Warnungsänderung ohne Abruf; Adresswechsel ohne neuen Schlüssel → `invalid`/`addressNeedsNewSecret` ohne Abruf.
- [ ] 0.6 Figma Frame 07 („Ältere Version“) auf „App 3.0.0 bis vor 4.0.0“ umbeschriften und den Schalter mit „Wirkt erst ab App 4.0.2.“ zeigen (Entscheidung 18).

## 1. Verträge und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Registereinträge `weatherAlerts`, `waterTemperatureUrl`, `waterTemperatureSecret` laut `design.md` → „Feldregister Wetter“ (Plugin `weather`, Dokument `globalSettings`, Mindest-App-Version 4.0.2 bzw. 3.0.0); Feldarten `stringField` und `secretField`; Save-Regeln `httpsUrl` (https, ohne Benutzer und Passwort, max. 2048) und `secretValue` (1–1024 Zeichen, keine Steuerzeichen).
- [ ] 1.2 Projektion: `waterTemperatureSecret` nur `{ state: 'set' }`, `missing` oder `unsupported`, nie der Wert; `""` und `null` bei Schlüssel und Adresse → `missing`.
- [ ] 1.3 In `reconcileAppConfiguration` die Sonderregel für das Geheimnis: Konflikt bei abweichendem Zustand oder geänderter Revision; `choices.waterTemperatureSecret === 'mainserver'` lässt den Wert unverändert. Nach den Konfliktentscheidungen Kombination prüfen: `invalid` mit Feldfehler `secretRequired`, `secretWithAddress` oder `addressNeedsNewSecret` an `waterTemperatureSecret`. Save-Schema ohne `.nullable()`: Änderungen als `{ set }` oder `{ remove: true }`, beim Schalter nur `{ set }`.
- [ ] 1.4 Tests in `src/server/app-configuration-reconciliation.test.ts`:
  - fehlendes `settings.weather` → `showAlerts: true` legt Container und Schlüssel an, alle anderen Bytes bleiben gleich
  - Entfernen entfernt nur den Blatt-Schlüssel
  - `settings.weather` als String → `unsupported`, kein Write
  - unbekannte Nachbarn in `settings.weather` und `settings.waterTemperature` bleiben erhalten
  - doppelter Schlüssel → `unsupported`
  - Projektion enthält den Geheimniswert in keinem Feld (`JSON.stringify` der Projektion enthält den Testwert nicht)
  - `authSecret` und `serverUrl` mit `""` bzw. `null` → `missing`; Adresse leeren und Schlüssel entfernen gelingen ohne `unsupported`
  - Geheimnis ersetzen ohne fremde Änderung → `ready`; mit geänderter Revision → `review` mit Konflikt `waterTemperatureSecret`
  - Entfernen bei leerer Adresse → nur Schlüssel weg; Adresse leeren → Adresse und Schlüssel gemeinsam entfernt; Entfernen bei verbleibender Adresse → `invalid`/`secretWithAddress`
  - Adresse gesetzt ohne Schlüssel → `invalid`/`secretRequired`; Adresse geändert ohne neuen Schlüssel bei hinterlegtem altem Schlüssel → `invalid`/`addressNeedsNewSecret`; jeweils auch, wenn die Lage erst durch eine Konfliktentscheidung entsteht
  - Save-Schema: `http://…`, relativ, `https://user:pass@…`, über 2048 Zeichen → `invalid` für `waterTemperatureUrl`; Schlüssel mit CR/LF oder über 1024 Zeichen → `invalid` für `waterTemperatureSecret`; `null` als Änderung wird vom Schema abgelehnt, Entfernen nur mit `{ remove: true }`
- [ ] 1.5 Rechte je Feld für Wetter nach `add-app-configuration-module-contract` Task 2.4 in `app-configuration-sync.server.ts`: Tests mit Rolle nur `weather.appConfiguration.read` (Antwort nur die drei Wetter-Felder), mit `.update`, nur `application-workspace.settings.*` (→ `rejected`/`forbiddenField`, kein Prüfabruf), fremdes Modulrecht, Plugin `weather` inaktiv, gemischter Request, unerlaubte Konfliktentscheidung, `weatherAlerts` in Variante „bis vor 4.0.0“ → `rejected`/`belowMinAppVersion`.
- [ ] 1.6 Test in `src/server/service-internals/service-app-configuration.test.ts` und für den Prüfabruf: Antworten von `getAppConfiguration` und `save` sowie alle Logaufrufe (Logger-Spy) enthalten den Geheimniswert nicht, auch nicht bei `checkFailed`, Write-Fehler oder Ausnahme.

## 2. Route und Navigation

- [ ] 2.1 `packages/routing/src/route-paths.ts`: `appModules: '/app-configuration/modules'` und `appModuleWeather: '/app-configuration/modules/weather'`.
- [ ] 2.2 `packages/routing/src/app-admin-route-definitions.ts`: Bindings mit Guard `account` und Modul `app`. `appModules` nach `add-app-configuration-module-contract` Task 3.1 (dort wird `UiRouteDefinition` um `requiredAnyPermissions` erweitert). `appModuleWeather` erfordert Plugin `weather` aktiv und `weather.appConfiguration.read`; Dokumentationsseite `mobile-app.configuration`.
- [ ] 2.3 `packages/routing/src/app-route-bindings.ts` und `apps/sva-studio-react/src/routing/app-route-bindings.tsx`: Bindings auf Übersicht und Detailseite (lazy wie `AppConfigurationRoutePage`).
- [ ] 2.4 `apps/sva-studio-react/src/components/sidebar-primary-items.tsx`: in `buildAppConfigurationItems` den Eintrag `{ id: 'app-modules', to: '/app-configuration/modules', label: t('interfaces.appConfiguration.modules.navigation'), icon: IconApps }` als Unterpunkt der Gruppe „App“ (Figma Frames 00/01); `IconLayoutDashboard` ist schon das Icon von „Übersicht“. Sichtbarkeit nach Vertrag (Leserecht irgendeines Moduls). Auf der Detailseite bleibt „Module“ ausgewählt. Keine dritte Ebene.
- [ ] 2.5 Breadcrumbs in `apps/sva-studio-react/src/lib/breadcrumbs.routes.ts`: Übersicht „Anwendungen / App“ › „Module“; Detailseite „Anwendungen / App / Module“ › „Wetter“.
- [ ] 2.6 Tests: `Sidebar.test.tsx` (Rolle nur mit `weather.appConfiguration.read` sieht „Module“; ohne Modulrecht kein Eintrag), Übersicht (Kachel „Wetter“ nur mit Wetter-Leserecht und aktivem Plugin), `breadcrumbs.test.ts`, `app-route-bindings.test.tsx`, `packages/routing/src/app.routes.test.tsx` (Direktaufruf der Detailseite ohne Leserecht oder bei inaktivem Plugin abgewiesen).

## 3. Oberfläche

- [ ] 3.1 Übersichtsseite `/app-configuration/modules` nach Figma Frame 00: Seitentitel „Module“ mit Hilfe-Symbol, Kacheln (`Card` Density=Compact mit Icon-Fläche wie `-home-action-cards.tsx`, Icon laut `design.md` Entscheidung 3, vier je Zeile, ganze Kachel als Link) je App-Modul mit Titel und Kurzbeschreibung, gruppiert unter Zwischenüberschriften mit Anzahl und Erklärsatz (Inhalte; Alltag und Service; Beteiligung und Engagement; Information und Sicherheit; Gruppen als statische Liste im Code, leere Gruppen ausgeblendet); nur Kacheln erlaubter Module; die Kachel „Wetter“ führt auf die Detailseite, Kacheln ohne Detailseite ausgeblendet (Annahme). Versionswähler nach Vertrag nur mit Leserecht für ein Feld von `globalSettings`.
- [ ] 3.1a Block „Benötigte Schnittstelle“ auf der Detailseite: `Alert` (Info) „Benötigte Schnittstelle: Wetterdienst (OpenWeatherMap). Sie wird im Mainserver gepflegt.“ ohne Link.
- [ ] 3.2 `-weather-form.tsx`: Aufbau nach Figma-Seite „App · Wetter“ (Frames 01, 01b und 02–07) und `design.md` → „Oberfläche“: Seitentitel mit Hilfe-Symbol (`Help` Layout=Icon, Hilfetext unter `interfaces.appConfiguration.weather.help.*`), je Reiter eine weiße `Card` mit Titel und Erklärsatz im `TabPanel` (Entscheidung 17), Optionszeile Switch + Titel + Beschreibung ohne eigenen Kasten, Badge „Nicht festgelegt“, ein gemeinsames „Einstellungen speichern“. Komponenten ausschließlich aus `@sva/studio-ui-react`.
- [ ] 3.3 Geheimnis wie Figma Frames 01/02/03: Badge „Hinterlegt“/„Nicht hinterlegt“/„Wird beim Speichern ersetzt“; „Schlüssel ersetzen“/„Schlüssel hinterlegen“ öffnet ein Passwortfeld (eigene Eingabe ein-/ausblendbar); „Schlüssel entfernen“ (tertiär) mit Bestätigungsdialog, destruktive Aktion im Dialog. Konfliktanzeige für dieses Feld nur mit Zuständen.
- [ ] 3.4 `ConflictTable` und `display` so erweitern, dass Zeichenketten- und Geheimnisfelder lesbar dargestellt werden; das bestehende Formular „Allgemein/Design“ zeigt die Wetter-Felder nicht.
- [ ] 3.5 Anzeige der Ergebnisse: `invalid` mit `secretRequired`, `secretWithAddress` oder `addressNeedsNewSecret` als Feldfehler am Zugangsschlüssel mit Reitermarkierung, Formatfehler am betroffenen Feld; `rejected`/`checkFailed` als Meldung „Messdienst konnte nicht geprüft werden.“
- [ ] 3.6 Texte unter `interfaces.appConfiguration.weather.*` in `apps/sva-studio-react/src/i18n/resources/de/interfaces.resources.ts` und `en/…` (Seitentitel, Beschreibung, Navigation, Abschnitte, Labels, Optionen, Hilfetexte, Hinweise, Badges, Aktionen, Dialog, Fehler, Gründe).
- [ ] 3.7 Komponententests nach Muster `-editor.test.tsx`: Laden mit fehlenden Werten (Badge „Nicht festgelegt“), Schalter setzt Wert, kein Zurücksetzen beim Schalter, ungültige URL (http, relativ, mit Benutzer/Passwort, über 2048) zeigt Feldfehler und kein „Einstellungen speichern“, Schlüssel mit Zeilenumbruch zeigt Feldfehler, Adresse leeren entfernt beide Werte, kein „Festlegung entfernen“ an der Adresse, Ersetzen und Entfernen des Schlüssels, reine Warnungsänderung trotz ungültiger unveränderter Temperaturwerte, Konfliktdarstellung ohne Geheimniswert, Hinweis „Benötigte Schnittstelle“ ohne Link, Schreibschutz ohne `.update` („Wetter ansehen“), Anzeige der Gründe aus 3.5, fehlende `globalSettings` (Hinweis ohne Felder, kein Anlegen).
- [ ] 3.8 Komponententests Versionswähler: Wähler nennt `globalSettings`; neueste Variante mit grünem Hinweis; ältere Variante mit gelbem Hinweis, beiden Aktionen im Kasten und schreibgeschützten Feldern ohne Aktionen und ohne Speichern; „Diese Version bearbeiten“ schaltet frei; Variante „App 3.0.0 bis vor 4.0.0“ lässt den Schalter mit „Wirkt erst ab App 4.0.2.“ schreibgeschützt und nennt nicht „keine Warnungen“; Variante „ab 4.0.0“ lässt den Schalter bearbeitbar mit „Wirkt erst ab App 4.0.2.“ und nennt nicht „keine Warnungen“; Variante „bis vor 3.0.0“ zeigt nur „In dieser App-Version gibt es diese Einstellungen noch nicht.“

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: die drei Pfade als im Studio bearbeitbar kennzeichnen, mit Mindest-App-Version.
- [ ] 4.2 arc42 nach ADR-073: `docs/architecture/05-building-block-view.md` (Plugin `weather`, Registereinträge Wetter) und `08-cross-cutting-concepts.md` (Abschnitt „Gemeinsamer Abgleich der App-Konfiguration“: Feldart Geheimnis, Prüfabruf, Gründe für `rejected`).
- [ ] 4.3 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Wetter.

## 5. Nachweise

- [ ] 5.1 Gates für den geänderten Bereich: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-weather-configuration --strict`.
- [ ] 5.2 Tastatur-, Fokus- und Screenreader-Prüfung der Seite (Schalter, Badges, Ersetzen-Feld, Dialog) und Smartphone-Ansicht (Figma Frame 06); Abgleich mit dem Block „Bedienung und Barrierefreiheit“ auf der Figma-Seite.
- [ ] 5.3 Abnahme auf Dev, getrennt dokumentiert: (a) Speicherung im Mainserver-JSON per Readback, (b) App-Wirkung in einer Test-App ab 4.0.2 (Warnungen sichtbar; Wassertemperatur-Widget lädt).
