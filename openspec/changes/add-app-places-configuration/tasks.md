[Tracking in GitHub Issue #2190](https://github.com/smart-village-solutions/sva-studio/issues/2190)

## 0. Vorbereitung

- [x] 0.1 Prüfen, ob `add-app-configuration-module-contract` (Feldregister, Rechte je Feld, `rejected` / `invalid`, Navigation mit `requiredAnyPermissions`) und `add-app-weather-configuration` (Modul-Übersicht, Route `/app-configuration/modules`, Sidebar-Eintrag „Module“) umgesetzt sind. Falls Wetter nicht: dessen Aufgaben 2.1–2.6 und 3.1 hier mit erledigen. Der Vertrag ist Voraussetzung.
- [ ] 0.2 Offene Fragen aus `design.md` bestätigen lassen; Annahmen gelten bis dahin.
- [x] 0.3 Plugin `poi` registrieren (`design.md`, Entscheidung 10), ohne Änderung am Plugin-SDK (Korrektur Review, Carsten, 08.12.2026):
  - `packages/plugin-poi/src/plugin.tsx`: `poi.appConfiguration.read` und `poi.appConfiguration.update` nach dem Muster von `plugin-news` und `plugin-vouchers` ergänzen (`permissions` und `moduleIam` überschreiben); Systemrolle nach Annahme (nur `system_admin`). Test: Standardrechte `poi.read/create/update/delete` unverändert, neue IDs in `permissions` und `moduleIam.permissionIds`.
  - Titel-Keys `poi.permissions.appConfigurationRead` / `.appConfigurationUpdate` in `plugin.translations` (DE/EN).
  - Seed bzw. additiver Permission-Abgleich (ADR-049) und Rollenverwaltung: die neuen Rechte sind vergebbar; Test, dass bestehende Rollen unverändert bleiben. (Nachweis: `plugin-catalog.server.test.ts` prüft den IAM-Vertrag von `poi`; der Abgleich selbst ist generisch und getestet in `packages/data-repositories/src/instance-registry/repository-module-iam.test.ts`, „counts newly inserted permissions and module-owned grants“ und „removes module-owned grants but preserves permission definitions and manual grants“.)
- [x] 0.4 Versionswähler aus `add-app-version-selection` für `globalSettings` einbinden.

## 1. Feldregister und Abgleich (`packages/sva-mainserver`)

- [x] 1.1 Registereinträge `placesOpenStatus` und `placesGroupOpeningTimes` nach `design.md` → „Feldregister“ (Dokument `globalSettings`, Plugin `poi`, Mindest-App-Version 4.0.1 bzw. 5.0.0).
- [x] 1.2 (Pfade stehen im Register `src/app-configuration-register-places.ts`, Umsetzungsentscheidung 2.) In `src/server/app-configuration-reconciliation.ts` die Pfade `['settings','showOpeningTimes']` und `['settings','openingTimes','groupByWeekday']` in `paths` eintragen und nach `design.md` → „Feldzustände“ projizieren. Der Zustand `null` setzt die Erweiterung der gemeinsamen Projektionstypen voraus (`add-app-configuration-module-contract`, Aufgabe 1.6).
- [x] 1.3 Tests in `src/server/app-configuration-reconciliation-places.test.ts` (`remove` nach Umsetzungsentscheidung 10):
  - fehlende Werte → `missing`, kein Default
  - `showOpeningTimes: null` → Zustand `null`; `groupByWeekday: null` → Zustand `null`
  - `groupByWeekday: "false"`, `showOpeningTimes: 1` → `unsupported`, kein Write
  - `showOpeningTimes: false` setzen → nur dieser Schlüssel ändert sich, alle anderen Bytes bleiben gleich
  - fehlendes `settings.openingTimes` → `groupByWeekday: false` legt Container und Schlüssel an
  - `{ set }` ist die einzige Änderungsart; `{ remove: true }` und `null` lehnt das Save-Schema ab (Schalter ohne Zurücksetzen)
  - `settings.openingTimes` als String oder `null` → `unsupported`, kein Write
  - unbekannte Nachbarn in `settings` und `settings.openingTimes` bleiben erhalten
  - Konflikt bei fremder Änderung desselben Felds → `review`

## 2. Autorisierung (`apps/sva-studio-react/src/lib/app-configuration-sync.server.ts`)

- [x] 2.1 Rechte je Feld nach dem Vertrag für `poi` anwenden: `poi.appConfiguration.read` / `.update` öffnen nur die beiden Orte-Felder.
- [x] 2.2 Server-Tests:
  - nur `poi.appConfiguration.read` → Antwort enthält nur die Orte-Felder, Speichern → `rejected`
  - `poi.appConfiguration.read` + `.update` → Speichern der Orte-Felder `saved`
  - nur `application-workspace.settings.update` ändert `placesOpenStatus` → `rejected` (`forbiddenField`), kein Write
  - nur Inhaltsrechte `poi.read` / `poi.update` → kein Zugriff
  - gemischter Request (`placesOpenStatus` + `tileTitleLines`) mit Orte-Rechten → `rejected`, kein Write
  - Plugin `poi` inaktiv → `rejected` (`pluginInactive`)
  - Konfliktantwort und Ergebnis enthalten keine fremden Felder
  - Änderung an `placesGroupOpeningTimes` in einer Variante „vor 5.0.0“ → `rejected` (`belowMinAppVersion`)

## 3. Route und Navigation

- [x] 3.1 `packages/routing/src/route-paths.ts`: `appModulePlaces: '/app-configuration/modules/places'`.
- [x] 3.2 `packages/routing/src/app-admin-route-definitions.ts`, `packages/routing/src/app-route-bindings.ts`, `apps/sva-studio-react/src/routing/app-route-bindings.tsx`: Binding wie `appModuleWeather` mit Modul `app`, Plugin `poi` aktiv und `requiredPermissions: ['poi.appConfiguration.read']`; `poi.appConfiguration.read` in `appModules.requiredAnyPermissions` aufnehmen.
- [x] 3.3 Breadcrumbs in `apps/sva-studio-react/src/lib/breadcrumbs.routes.ts`: „Anwendungen / App / Module“ › „Orte“; in der Seitenleiste bleibt „Module“ ausgewählt.
- [x] 3.4 Kachel „Orte“ (Icon `map-pin`, Gruppe „Inhalte“) in der Modul-Übersicht auf die Detailseite verlinken; nur mit `poi.appConfiguration.read` und aktivem Plugin.
- [x] 3.5 Tests: `breadcrumbs.test.ts`, `app-route-bindings.test.tsx`, `packages/routing/src/app.routes.test.tsx`; zusätzlich ohne Leserecht (nur `poi.read` und `application-workspace.settings.read`): Kachel unsichtbar, Direktaufruf verweigert; Plugin inaktiv: Direktaufruf verweigert; nur `poi.appConfiguration.read`: „Module“ sichtbar mit Kachel „Orte“.

## 4. Oberfläche

- [x] 4.1 `-places-form.tsx` nach Figma-Seite „App · Orte“ (Frames 01–04) und `design.md` → „Oberfläche“; Komponenten ausschließlich aus `@sva/studio-ui-react`. Das allgemeine Formular `-form.tsx` zeigt die Orte-Felder nicht.
- [x] 4.2 Zustand ohne Angabe: Schalter eingeschaltet, Hinweis, dass die App ohne Angabe beides anzeigt; Zustand `null` und `unsupported` nach `design.md` → „Feldzustände“.
- [x] 4.3 Rückkehr in die Ausgangsstellung entfernt die Änderung aus `changes`.
- [x] 4.4 (in `app-configuration-places.resources.ts`, Umsetzungsentscheidung 12) Texte unter `interfaces.appConfiguration.places.*` in `apps/sva-studio-react/src/i18n/resources/de/interfaces.resources.ts` und `en/…`.
- [x] 4.5 Komponententests nach Muster `-editor.test.tsx`:
  - Laden mit fehlenden Werten (Schalter an, ohne Badge), Ausschalten setzt `false`, kein Zurücksetzen-Button, Speichern ohne Änderung schreibt nicht
  - Beschriftung nach Wirkung: Titel „Status „Geöffnet / Geschlossen“ anzeigen“, Beschreibung nennt, dass die Öffnungszeiten immer sichtbar bleiben
  - aus- und wieder einschalten (Ausgangszustand fehlend) → keine Änderung im Request, kein Write; ebenso aus `null`
  - `showOpeningTimes: null` → Schalter aus mit Hinweis; `groupByWeekday: "false"` → schreibgeschützt „nicht unterstützt“
  - Konfliktdarstellung, Schreibschutz ohne `.update` („Orte ansehen“)
  - ältere Variante: alle Felder schreibgeschützt bis „Diese Version bearbeiten“; danach in Variante „ab 4.0.0 und vor 5.0.0“ Status bearbeitbar, Zusammenfassen ohne Schalter mit „Wird von dieser App-Version nicht ausgewertet.“ und „Wirkt erst ab App 5.0.0.“
  - Variante „App 2.1.0 bis vor 3.0.0“ → nur „In dieser App-Version gibt es diese Einstellungen noch nicht.“
  - fehlende `globalSettings` → Hinweis „Das SVS-Team legt sie im Mainserver an.“, keine Felder, „Keine Änderungen“, kein Anlegen
  - `rejected` als Fehlermeldung ohne Daten
- [x] 4.6 Hilfetexte ohne „Noch nicht festgelegt.“ und „Erst das Umschalten legt den Wert fest.“ (auch bei `null`), Tests anpassen (Umsetzungsentscheidung 5, Carsten, 14.12.2026). Badge und Konfliktanzeige: Wetter Aufgabe 3.9. — *16.12.2026: umgesetzt mit `add-app-events-configuration` (#2559, Umsetzungsentscheidung 32).*

## 5. Dokumentation

- [x] 5.1 `docs/reference/static-jsons-mainserver-app.md`: `settings.showOpeningTimes` und `settings.openingTimes.groupByWeekday` ergänzen (Wirkung, Default, Mindest-App-Version 4.0.1 bzw. 5.0.0) und als im Studio bearbeitbar kennzeichnen.
- [x] 5.2 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Orte.
- [x] 5.3 arc42: `docs/architecture/05-building-block-view.md` (Orte-Felder im Feldregister, Plugin `poi` mit Konfigurationsrechten) und `docs/architecture/08-cross-cutting-concepts.md` (Rechte je Feld am Beispiel `poi`) ergänzen; auf ADR-073 verweisen (`docs/adr/ADR-073-modulrechte-im-gemeinsamen-app-konfigurationsabgleich.md`).

## 6. Nachweise

- [x] 6.1 Gates: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm nx run plugin-poi:test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-places-configuration --strict`.
- [x] 6.2 Tastatur-, Fokus- und Screenreader-Prüfung (Schalter, Badges) und Smartphone-Ansicht. Geprüft im Browser (Entscheidung 18): Tastatur, Fokus nach Dialogen und Versionsliste, 390 px; Screenreader über Rollen, Namen und Beschreibungen im Accessibility-Baum, nicht mit einem echten Screenreader.
- [ ] 6.3 Abnahme auf Dev, getrennt dokumentiert: (a) Speicherung im Mainserver-JSON per Readback, (b) App-Wirkung in einer Test-App ab 5.0.0 (Status „Geöffnet“ ein/aus; Öffnungszeiten zusammengefasst/einzeln), (c) Prüfaufgabe aus #2180 „Öffnungszeiten bei Orten anzeigen“ mit einer App-verantwortlichen Person ohne Anleitung.
