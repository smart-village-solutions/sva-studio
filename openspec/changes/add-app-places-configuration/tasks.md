[Tracking in GitHub Issue #2190](https://github.com/smart-village-solutions/sva-studio/issues/2190)

## 0. Vorbereitung

- [ ] 0.1 Prüfen, ob `add-app-weather-configuration` (Modul-Übersicht, Route `/app-configuration/modules`, Sidebar-Eintrag „Module“) bereits umgesetzt ist. Falls nicht: dessen Aufgaben 2.1–2.5 und 3.1 hier mit erledigen.
- [ ] 0.2 Offene Fragen aus `design.md` bestätigen lassen; Annahmen gelten bis dahin.
- [ ] 0.3 Plugin `poi`: Actions `poi.appConfiguration.read` / `.update` ergänzen; Schreiben in alle Varianten aus `add-app-weather-configuration` (0.4) nutzen.

## 1. Verträge und Abgleich (`packages/sva-mainserver`)

- [ ] 1.1 In `src/app-configuration.ts` `placesOpenStatus` und `placesGroupOpeningTimes` als `booleanField` in `appConfigurationFieldsSchema`, `appConfigurationSaveSchema.changes` und `.choices` ergänzen.
- [ ] 1.2 In `src/server/app-configuration-reconciliation.ts` die Pfade `['settings','showOpeningTimes']` und `['settings','openingTimes','groupByWeekday']` in `paths` eintragen und in `readAppConfigurationFields` projizieren.
- [ ] 1.3 Tests in `src/server/app-configuration-reconciliation.test.ts`:
  - fehlende Werte → `missing`, kein Default
  - `showOpeningTimes: false` setzen → nur dieser Schlüssel ändert sich, alle anderen Bytes bleiben gleich
  - fehlendes `settings.openingTimes` → `groupByWeekday: false` legt Container und Schlüssel an
  - `null` entfernt nur den Blatt-Schlüssel, `settings.openingTimes` bleibt stehen
  - `settings.openingTimes` als String → `unsupported`, kein Write
  - unbekannte Nachbarn in `settings` und `settings.openingTimes` bleiben erhalten
  - Konflikt bei fremder Änderung desselben Felds → `review`

## 2. Route und Navigation

- [ ] 2.1 `packages/routing/src/route-paths.ts`: `appModulePlaces: '/app-configuration/modules/places'`.
- [ ] 2.2 `packages/routing/src/app-admin-route-definitions.ts`, `packages/routing/src/app-route-bindings.ts`, `apps/sva-studio-react/src/routing/app-route-bindings.tsx`: Binding wie `appModuleWeather`.
- [ ] 2.3 Breadcrumbs in `apps/sva-studio-react/src/lib/breadcrumbs.routes.ts`: „Anwendungen / App / Module“ › „Orte“; in der Seitenleiste bleibt „Module“ ausgewählt.
- [ ] 2.4 Kachel „Orte“ (Icon `map-pin`, Gruppe „Inhalte“) in der Modul-Übersicht auf die Detailseite verlinken.
- [ ] 2.5 Tests: `breadcrumbs.test.ts`, `app-route-bindings.test.tsx`, `packages/routing/src/app.routes.test.tsx`.

## 3. Oberfläche

- [ ] 3.1 `-places-form.tsx` nach Figma-Seite „App · Orte“ (Frames 01–04) und `design.md` → „Oberfläche“; Komponenten ausschließlich aus `@sva/studio-ui-react`.
- [ ] 3.2 Zustand „Nicht festgelegt“: Schalter eingeschaltet, Badge, Hinweis, dass die App ohne Angabe beides anzeigt.
- [ ] 3.3 Texte unter `interfaces.appConfiguration.places.*` in `apps/sva-studio-react/src/i18n/resources/de/interfaces.resources.ts` und `en/…`.
- [ ] 3.4 Komponententests nach Muster `-editor.test.tsx`: Laden mit fehlenden Werten (Badge, Schalter an), Ausschalten setzt `false`, kein Zurücksetzen-Button, Speichern ohne Änderung schreibt nicht, Konfliktdarstellung, Schreibschutz ohne `.update` („Orte ansehen“).

## 4. Dokumentation

- [ ] 4.1 `docs/reference/static-jsons-mainserver-app.md`: beide Pfade als im Studio bearbeitbar kennzeichnen.
- [ ] 4.2 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Orte.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-places-configuration --strict`.
- [ ] 5.2 Tastatur-, Fokus- und Screenreader-Prüfung (Schalter, Badges) und Smartphone-Ansicht.
- [ ] 5.3 Abnahme auf Dev, getrennt dokumentiert: (a) Speicherung im Mainserver-JSON per Readback, (b) App-Wirkung in einer Test-App (Status „Geöffnet“ ein/aus; Öffnungszeiten zusammengefasst/einzeln), (c) Prüfaufgabe aus #2180 „Öffnungszeiten bei Orten anzeigen“ mit einer App-verantwortlichen Person ohne Anleitung.
