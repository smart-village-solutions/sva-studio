[Tracking in GitHub Issue #2189](https://github.com/smart-village-solutions/sva-studio/issues/2189)

## 0. Vorbereitung

- [x] 0.1 Prüfen, ob `add-app-configuration-module-contract`, `add-app-weather-configuration` und der Tab-Aufbau aus `add-app-news-configuration` umgesetzt sind; sonst Grundlagen mitliefern. — *10.12.2026: Vertrag und Wetter liegen im Wetter-Branch (PR #2508, noch nicht auf `main`); dieser Branch setzt darauf auf (Umsetzungsentscheidung 1). Den Tab-Aufbau bringen die gemeinsamen Seitenbausteine mit (Umsetzungsentscheidung 13).*
- [ ] 0.2 Offene Fragen aus `design.md` bestätigen lassen; Annahmen gelten bis dahin.
- [x] 0.3 Figma Frame „Ältere Version“ von „App 2.1.0 bis vor 3.0.0“ auf „App 4.0.3 bis vor 5.0.0“ umbeschriften, damit die Felder darin wirken (wie Spec-Szenario „Ältere Version auf der Seite „Events““; wie Wetter Aufgabe 0.6; `design.md`, offene Frage 5) (Korrektur Review, Carsten, 08.12.2026).
- [x] 0.9 Plugin `events`: Actions `events.appConfiguration.read` / `.update` ergänzen; Felder aus dem Feldregister (`design.md`) mit Plugin, Actions und Mindest-App-Version ins gemeinsame Register eintragen.

## 1. Verträge und Abgleich (Studio-Paket `packages/sva-mainserver`)

- [x] 1.1 Felder aus dem Feldregister in Fields-, Save- und Choices-Schema; neue Feldarten `htmlTextField` / `htmlTextChange` und `readonlyListField`; `eventsCalendarSources` nicht in Save und Choices.
- [x] 1.2 Pfade in `paths`, Projektion in `readAppConfigurationFields` (inkl. `null`-Verhalten je Feld laut `design.md`; Zustand `null` aus Vertrag Aufgabe 1.6), Entfernen eines leeren `eventListIntro`.
- [x] 1.3 Abgleich: Gruppenentscheidung `eventListIntro` (Entscheidung 9), danach Kombinationsregel gegen das zusammengeführte Ergebnis (Entscheidung 4) → `invalid`; `formIntroText` erst danach erzeugen (Escaping, `<p>` je Zeile).
- [x] 1.4 Tests in `app-configuration-reconciliation.test.ts`:
  - fehlende Werte → `missing`, kein Default; `null` bei Zahlen und beim Textfeld `appointmentsShowMoreButton` → Zustand `null` (nicht `missing`), Entfernen nur mit `{ remove: true }`; `null` bei den Schaltern → `missing`; `null` als Änderung wird vom Schema abgelehnt
  - `subList: true` legt `settings.eventCalendar` an, Nachbarn bleiben byte-gleich
  - `sections.showEvents`, `headlineEvents`, `buttonEvents`, `eventDetailTitle` bleiben bei jeder Änderung byte-gleich
  - `genericItemEventSources` bleibt bei jeder Änderung byte-gleich; Projektion als Liste der `genericType`; kein Array oder Eintrag ohne String-`genericType` → `unsupported`; `eventsCalendarSources` in `changes` oder `choices` → Ablehnung ohne Write
  - Schlüssel je Auswahl laut Tabelle (Entscheidung 4), u. a. „Kein Button“ entfernt `buttonType`, `buttonTitle`, `url`, `formIntroText`
  - „Formular in der App“ entfernt `url`, behält `formIntroText`
  - Kombination nach Zusammenführung ungültig (z. B. `top` ohne `url` nach fremdem Entfernen) → `invalid`, kein Write
  - ungültiger Bestand (`top` ohne `url`, `http://`-Link, Titel > 40) sperrt Änderung an `dotCount` bzw. `introText` nicht
  - unterschiedliche `choices` innerhalb `eventListIntro` → `rejected` (`groupChoiceMismatch`); `mainserver` für die Gruppe verwirft alle Gruppenänderungen
  - alle Teilwerte entfernt → `eventListIntro` entfernt; mit unbekanntem Nachbarschlüssel bleibt es
  - `formIntroText`: „Nur Absätze“-Erkennung (reiner Text ohne `<p>`, `<p>`-Folge, Entities) → `html: false`, sonst `true`; Escaping von `& < > " '`; je Zeile ein `<p>`; über 1000 Zeichen → `invalid`; HTML-Bestand ohne `replaceHtml` → `invalid` (`htmlReplaceRequired`), mit `replaceHtml` → geschrieben; dasselbe beim Entfernen durch „Kein Button“, „Link“ oder „Festlegung entfernen“
  - URL: nur `https://`, keine Zugangsdaten, höchstens 2048 Zeichen → sonst `invalid` für `eventsSuggestionUrl`
  - Zahlen außerhalb der Grenzen → `invalid` mit Feldfehler
  - Konflikt bei fremder Änderung → `review`
- [x] 1.5 Im gemeinsamen Serverpfad `app-configuration-sync.server.ts` die Events-Felder vor Projektion, Konfliktantwort und Write autorisieren (Vertrag). Tests: Inhaltsrechte des Plugins `events` und `application-workspace.settings.*` allein gewähren keinen Zugriff; nur `events.appConfiguration.read` liefert nur Events-Felder; nur Events-Lese- und -Schreibrecht können ausschließlich Events-Felder ändern; gemischter Request mit fremdem Feld oder fremder Konfliktentscheidung → `rejected`; Plugin `events` inaktiv → `rejected`; Änderung an Feldern unter Mindest-App-Version der Variante (z. B. `buttonType` in Variante vor 4.0.3) → `rejected`.

## 2. Route und Navigation

- [x] 2.1 `appModuleEvents: '/app-configuration/modules/events'`; Bindings wie `appModuleWeather`; Route verlangt aktives Plugin `events` und `events.appConfiguration.read`.
- [x] 2.2 `events.appConfiguration.read` in `appModules.requiredAnyPermissions`.
- [x] 2.3 Breadcrumbs „Anwendungen / App / Module“ › „Events“; Seitenleiste bleibt auf „Module“.
- [x] 2.4 Kachel „Events“ (Icon `calendar-month`) verlinken; nur mit Leserecht und aktivem Plugin.
- [x] 2.5 Tests: `breadcrumbs.test.ts`, `app-route-bindings.test.tsx`, `packages/routing/src/app.routes.test.tsx` (Rolle nur mit `events.appConfiguration.read` erreicht „Module“ und die Seite; Rolle nur mit Inhaltsrechten oder `application-workspace.settings.*` erreicht die Seite nicht; Plugin inaktiv → abgewiesen).

## 3. Oberfläche

- [x] 3.1 `-events-form.tsx` nach Figma-Seite „App · Events“ (Ansichten aus „Gestaltungsvorlage“, einschließlich „Smartphone“ und „Ältere Version“); Komponenten nur aus `@sva/studio-ui-react`.
- [x] 3.2 Tabs mit erhaltenem Zustand und Fehlermarkierung am Tab (Client-Prüfung und `invalid`).
- [x] 3.3 Geführte Auswahl „Veranstaltung melden“ (Entscheidung 4) mit Validierung, Schlüsseln je Auswahl, Hinweis für Apps vor 4.0.3, Gruppenentscheidung im Konflikt (Entscheidung 9) und Darstellung ungültigen oder unbekannten Bestands (Entscheidung 10).
- [x] 3.4 `formIntroText`: Text mit Zeilen; HTML-Bestand schreibgeschützt mit „Ersetzen“; Bestätigung, bevor ein HTML-Bestand durch „Kein Button“ oder „Link“ entfernt wird.
- [x] 3.5 Info-Hinweis zu weiteren Inhalten (Inhaltstypen, Wirkung auch auf Startseitenblock und Widget). — *10.12.2026: umgesetzt mit dem Figma-Text; er nennt Startseitenblock und Widget nicht (Umsetzungsentscheidung 4, offene Frage). 15.12.2026: Hinweis nennt Liste, Startseitenbereich und Widget (Umsetzungsentscheidung 45).*
- [x] 3.6 Hilfetext `limitEvents` mit eingeschränkter Wirkung; zusätzlicher Hinweis bei `sections.showEvents: false`. — *10.12.2026: Hilfetext nach Figma statt Startseiten-Hinweis (Umsetzungsentscheidung 4); Hinweis „Wirkt derzeit nicht“ umgesetzt. 15.12.2026: Hilfetext nennt wieder den Startseitenbereich (Umsetzungsentscheidung 46).*
- [x] 3.7 Texte unter `interfaces.appConfiguration.events.*` in DE und EN.
- [x] 3.8 Komponententests:
  - fehlender Wert bei Schaltern, Zahlen und `appointmentsShowMoreButton` ohne Badge, mit App-Verhalten (Hilfetext „Mehr anzeigen“); „Festlegung entfernen“ bei Zahlen und Texten; kein Zurücksetzen bei Schaltern; „Leer in der Datei“ bei `null` in Zahlen und `appointmentsShowMoreButton` („Die App zeigt den Button dann ohne Text.“); Bestätigung vor dem Entfernen eines HTML-Bestands
  - Zahlgrenzen; URL-Regel; Kombinationen und Schlüssel je Auswahl „Veranstaltung melden“
  - Fehlermarkierung am Tab bei Client-Fehler und bei `invalid` vom Server
  - Tabwechsel ohne Verlust; Speichern ohne Änderung schreibt nicht; Konflikt einzeln und als Gruppe
  - Versionswähler: „Aktuelle Version“, „Ältere Version“ mit Aktionen, Felder schreibgeschützt; Variante vor 4.0.3 → Button-Gruppe „Wirkt erst ab App 4.0.3.“, Hinweistext bearbeitbar; Variante „ab 4.0.0“ → Button-Gruppe bearbeitbar mit „Wirkt erst ab App 4.0.3.“ und Hinweis zu älteren Apps; Variante vor 5.0.0 → Hinweis weitere Inhalte mit „Wirkt erst ab App 5.0.0.“
  - Info-Hinweis mit Inhaltstypen; `unsupported`-Quelle
  - Hilfetext `limitEvents`; Hinweis „wirkt derzeit nicht“ bei `sections.showEvents: false`
  - HTML-Bestand schreibgeschützt mit „Ersetzen“; `buttonType: ""` schreibgeschützt mit Hinweis
  - Schreibschutz ohne `.update`; Titel „Events ansehen“

## 4. Dokumentation

- [x] 4.1 `docs/reference/static-jsons-mainserver-app.md`: Pfade als im Studio bearbeitbar kennzeichnen.
- [x] 4.2 Benutzerdoku `docs/user-documentation/starterpaket/dossiers/04-kategorien-und-module.md`: Abschnitt Events (inkl. eingeschränkter Wirkung von `limitEvents` und Button in älteren Apps).
- [x] 4.3 arc42: `05-building-block-view.md` (Feldregister Events) und `08-cross-cutting-concepts.md` (Rechte des Plugins `events`, Feldart HTML-Text) ergänzen; auf ADR-073 verweisen.

## 5. Nachweise

- [ ] 5.1 Gates: `pnpm nx run sva-mainserver:test:unit`, `pnpm nx run sva-studio-react:test:unit`, `pnpm test:types`, `pnpm test:eslint`, `pnpm check:file-placement`, `openspec validate add-app-events-configuration --strict`.
- [ ] 5.2 Tastatur-, Fokus- und Screenreader-Prüfung (Tabs, Radios, Schalter) und Smartphone-Ansicht (Frame „Smartphone“: Auswahlfeld statt Reitern). Lokal am 10.12.2026 im Browser gegen einen Mock-Mainserver geprüft: Reiter per Pfeiltasten, Schalter per Leertaste, Speichern per Enter, Fokus nach dem Speichern auf der Statuszeile, Bestätigungsdialoge fangen den Fokus; bei 390 px Auswahlfeld „Event-Bereiche“ und kein waagrechtes Scrollen (Umsetzungsentscheidung 20). Eine Screenreader-Prüfung mit echtem Screenreader steht noch aus.
- [ ] 5.3 Abnahme auf Dev: (a) Speicherung per Readback, (b) App-Wirkung in einer Test-App (Umschalter, Tagesliste, Punkte, Termine, Melde-Button oben/unten, Link und Formular, „Kein Button“ auch in einer App vor 4.0.3), (c) fachliche Abnahme durch Carsten.
- [ ] 5.4 Rollout: Kein manueller Schritt. Der Bootstrap-Reconcile jedes Promotes ergänzt für Mandanten mit zugewiesenem Plugin `events` die neuen Rechte `events.appConfiguration.read` und `.update` samt `system_admin`-Grants ([kanonischer Studio-Rollout](../../../docs/guides/studio-rollout-process.md)). Als Evidenz das Audit-Ereignis `instance_permission_catalog_reconciled` je Mandant prüfen; lokal ohne Promote das IAM-Baseline-Seeding ausführen.
