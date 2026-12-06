[Tracking in GitHub Issue #2189](https://github.com/smart-village-solutions/sva-studio/issues/2189)

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob `add-app-weather-configuration` und der Tab-Aufbau aus `add-app-news-configuration` umgesetzt sind; sonst Grundlagen mitliefern.
- [ ] 0.2 Offene Fragen aus `design.md` bestätigen lassen; Annahmen gelten bis dahin.
- [ ] 0.9 Plugin `events`: Actions `events.appConfiguration.read` / `.update` ergänzen und im Host serverseitig prüfen.

## 1. Verträge und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 Felder aus `design.md` in Fields-, Save- und Choices-Schema; Kombinationsprüfung „Veranstaltung melden“.
- [ ] 1.2 Pfade in `paths`, Projektion in `readAppConfigurationFields`, Entfernen eines leeren `eventListIntro`.
- [ ] 1.3 Tests in `app-configuration-reconciliation.test.ts`:
  - fehlende Werte → `missing`, kein Default
  - `subList: true` legt `settings.eventCalendar` an, Nachbarn bleiben byte-gleich
  - `genericItemEventSources` bleibt bei jeder Änderung unverändert
  - `top` ohne `url` → Validierungsfehler, kein Write
  - „Formular in der App“ entfernt `url`, behält `formIntroText`
  - alle Teilwerte entfernt → `eventListIntro` entfernt
  - HTML in `formIntroText` wird gelesen und ohne Ersetzen nicht geschrieben
  - Zahlen außerhalb der Grenzen → Fehler
  - Konflikt bei fremder Änderung → `review`

## 2. Route und Navigation

- [ ] 2.1 `appModuleEvents: '/app-configuration/modules/events'`; Bindings wie `appModuleWeather`.
- [ ] 2.2 Breadcrumbs „Anwendungen / App / Module“ › „Events“; Seitenleiste bleibt auf „Module“.
- [ ] 2.3 Kachel „Events“ (Icon `calendar-month`) verlinken.
- [ ] 2.4 Tests: `breadcrumbs.test.ts`, `app-route-bindings.test.tsx`, `packages/routing/src/app.routes.test.tsx`.

## 3. Oberfläche

- [ ] 3.1 `-events-form.tsx` nach Figma-Seite „App · Events“ (Ansichten aus „Gestaltungsvorlage“, einschließlich „Smartphone“ und „Ältere Version“); Komponenten nur aus `@sva/studio-ui-react`.
- [ ] 3.2 Tabs mit erhaltenem Zustand und Fehlermarkierung am Tab.
- [ ] 3.3 Geführte Auswahl „Veranstaltung melden“ (Entscheidung 4) mit Validierung.
- [ ] 3.4 `formIntroText`: Text mit Absätzen; HTML-Bestand schreibgeschützt mit „Ersetzen“.
- [ ] 3.5 Info-Hinweis zu weiteren Inhalten im Kalender.
- [ ] 3.6 Texte unter `interfaces.appConfiguration.events.*` in DE und EN.
- [ ] 3.7 Komponententests: Nicht festgelegt, „Festlegung entfernen“ bei Zahlen, kein Zurücksetzen bei Schaltern, Zahlgrenzen, Kombinationen „Veranstaltung melden“, Tabwechsel ohne Verlust, Speichern ohne Änderung schreibt nicht, Konflikt, Schreibschutz ohne `.update`.

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: Pfade als im Studio bearbeitbar kennzeichnen.
- [ ] 4.2 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Events.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-events-configuration --strict`.
- [ ] 5.2 Tastatur-, Fokus- und Screenreader-Prüfung (Tabs, Radios, Schalter) und Smartphone-Ansicht (Frame „Smartphone“: Auswahlfeld statt Reitern).
- [ ] 5.3 Abnahme auf Dev: (a) Speicherung per Readback, (b) App-Wirkung in einer Test-App (Umschalter, Tagesliste, Punkte, Termine, Melde-Button oben/unten, Link und Formular), (c) fachliche Abnahme durch Carsten.
