# 05 Bausteinsicht

## Zweck

Dieser Abschnitt beschreibt statische Bausteine, Verantwortlichkeiten und
Abhängigkeiten des aktuellen Systems.

## Mindestinhalte

- Hauptbausteine mit Verantwortung
- Schnittstellen und Abhängigkeiten zwischen Bausteinen
- Grenzen zwischen framework-agnostischer Kernlogik und Bindings

## Aktueller Stand

### Hauptbausteine

Die Dateilängen-Refactorings halten öffentliche Einstiege und Package-Ownership
stabil; die ausgelagerten Teilaufgaben liegen in direkt genutzten privaten
Modulen der jeweiligen Bausteine.

1. App (`apps/sva-studio-react`)
   - TanStack Start App, UI, Root-Shell, Router-Erzeugung
   - Der Provider für wirksame Berechtigungen bindet den Tabellen-QueryClient aus `@sva/studio-ui-react` an den bestätigten Zugriffskontext. Migrierte Host- und Plugin-Tabellen verwenden denselben React-Hook für ihre jeweiligen serverseitigen Datenquellen.
   - Die Vite-Composition liest für `studio` und `ssf` explizit ausgewählte installierte oder verlinkte Plugins aus `plugin-catalog.json`, prüft deren Manifest- und Package-Pfade und speist die getrennten Browser-, Descriptor-, Server- und Job-Register. Workspace-Plugins bleiben in ihren Profil-Inputs.
   - Jedes Modulpaket führt eine `publiccode.yml` mit öffentlichem Namen und lokalisierten Beschreibungen; die Vite-Composition übergibt diese Texte an die Modulübersicht. Technische Plugin- und Modul-IDs bleiben für Registrierung und IAM getrennt davon.
   - profilgebundene Auth-Composition: Das Standard-Studio bindet keinen SSF-Beitrag; das SSF-Profil bindet Account-Create-Beitrag und OIDC-Anforderungen vor Veröffentlichung des Runtime-Snapshots und verlangt dafür ein installiertes SSF-Plugin
   - offizieller Server-Entry unter `apps/sva-studio-react/src/server.ts`; der finale Release-Vertrag wird am gebauten `.output/server/**`-Artefakt, nicht an `.nitro/vite/services/ssr/**`, beurteilt
   - der App-Build enthält neben `build` einen expliziten Final-Artifact-Check `verify:runtime-artifact`, der den finalen Node-Output mit Health-Probes und Artefakt-Assertions verifiziert
   - Shell-Bausteine: `Header`, `Sidebar`, `AppShell` (Layout-Komposition); gemeinsame Formular-Controls und Detail-Tabs werden aus `@sva/studio-ui-react` konsumiert. News besitzt fachliche Panels und Felder, keine eigene Tab-Basis oder Card-Weiterleitung.
   - Runtime-Health-Bausteine: `RuntimeHealthIndicator` und `useRuntimeHealth` für die globale Anzeige des Plattformzustands
   - Skeleton-Bausteine für Kopfzeile, Seitenleiste und Contentbereich
   - Theme-Bausteine: `ThemeProvider`, semantische CSS-Token und `Sheet`-Primitive für mobile Shell-Navigation
   - Auth- und Diagnose-Bausteine: `AuthProvider` für Identität, `/auth/me`, Silent-Recovery und Session-Lifecycle; ein anwendungsweiter Organisationskontext und `EffectiveAccessProvider` für Plattform-/Tenant-Scope, `/iam/me/permissions`, Modulzuweisung und fail-closed UI-Entscheidungen. Der Organisationsprovider schützt Veröffentlichungen mit Identitäts-/Requestgenerationen, serialisiert Wechsel und liest unklare Write-Ergebnisse frisch nach. `@sva/auth-runtime` koordiniert Refreshes derselben Session pro Prozess und schreibt Session-Feldänderungen im vorhandenen Redis-Store vergleichsgeprüft; `iam-http-client.ts` übernimmt Browser-Timeouts, `requestId` und Safe-Detail-Parsing; `iam-api.ts` bleibt der bestehende Verbraucher-Importpfad.
   - Account-Self-Service-Bausteine: `/account/privacy` als Aktivitätscockpit für Datenschutz- und Transparenzvorgänge, `/account/privacy/$caseId` als Deep-Link-Detailansicht und `/account/rules` als getrennte Oberfläche für tenantweite Löschregeln und persönliche Inhaltsregeln

- Host-Standard-Bausteine für Admin-Ressourcen: `appAdminResources` als kanonische Capability-Deklaration, route-addressable Listensteuerung in den Admin-/Content-Seiten und dünne Label-/Routing-Bindings für `@sva/studio-ui-react` statt app-eigener Tabellen-Owner-Schicht
- Nx-Targets für `build`, `serve`, `lint`, das aggregierte `test:unit`, die gezielten App-Slices `test:unit:ui|routes|hooks|server`, `test:coverage` und `test:e2e` über Vite-, Vitest- und Playwright-Executor

1a. Öffentliche Projektberichterstattung (`apps/project-report`)

- eigenständige statische Vite-/React-App mit Meilenstein- und Arbeitspaketansicht
- verwendet das app-lokale öffentliche Reporting-JSON als einzige fachlich gepflegte Datenquelle und leitet Fortschritt ausschließlich aus dem Statusmodell ab
- modelliert Ansicht und Filter als teilbare URL-Search-Params
- besitzt keine Abhängigkeit auf `apps/sva-studio-react` oder `@sva/studio-ui-react`; UI, Styles, Datenadapter und Tests bleiben app-lokal
- bleibt im gebauten Pages-Artefakt read-only; die lokale Vite-Middleware für direkte JSON-Bearbeitung wird nur auf lokalen Hosts aktiviert

2. Core (`packages/core`)
   - generische Route-Registry Utilities (`mergeRouteFactories`, `buildRouteTree`)
   - kanonisches Inhaltsmodell für `Content`, Statusmodell und JSON-Payload-Validierung
   - generische Plattformverträge für Studio-Jobs wie Jobstatus, Jobdetail, Jobstart, Jobquelle (`plugin|host`) und Importphasen
   - enthält keine Waste-Fachverträge oder Waste-Exports; generische Job- und IAM-Grundtypen bleiben hier
3. Routing (`packages/routing`)
   - zentrale Route-Factories (client + server)
   - einzige Source of Truth für Auth-Handler-Mapping, Runtime-Guard und JSON-Error-Boundary
   - eigener Observability-Vertrag für Guard-Denials, Plugin-Guard-Anomalien und serverseitige Dispatch-Fehler mit optionalem Diagnostics-Hook
   - Search-Param-Normalisierung fuer deklarierte Admin-Ressourcen ueber `normalizeAdminResourceListSearch`, damit Host-Listen zustandsstabil, deep-link-faehig und fail-closed bei ungueltigen Parametern bleiben
   - der Startup-Guard in `auth.routes.server.ts` prüft ausschließlich das Auth-Route-Mapping gegen `authRoutePaths`; er ist keine allgemeine Plugin- oder Router-Vollständigkeitsprüfung
4. Auth Runtime (`packages/auth-runtime`)
   - OIDC-Flows, Session-Store, Cookies, Auth-Middleware, Runtime-Health und Auth-/HTTP-Handler
   - Instanzgebundene Akteur-Lookups der App verwenden die vorhandene Runtime-Komposition `resolveActorAccountIdWithProvision`; reine Lesezugriffe setzen `mayProvisionMissingActorMembership: false` und lösen keine JIT-Provisionierung aus.
   - die Governance-HTTP-Handler liegen getrennt nach Workflow, Fallliste, Compliance-/Consent-Export und Self-Service unter `iam-governance/`; `core.ts` bleibt der bestehende Route-Importvertrag, und gemeinsame DB-/Berechtigungshelfer bleiben auf diesen Handlerbereich begrenzt
   - der bestehende Plugin-Runtime-Snapshot trägt einen optionalen Account-Create-Beitrag; die gemeinsame Benutzeranlage ruft ihn auf oder erzeugt nur Core-Attribute und importiert keine SSF-Runtime
   - Runtime-Adapter für fachliche IAM-, Governance-, Content- und Registry-Routen
   - Der IAM-Content-Persistenzpfad hält `iam-contents/repository.ts` und `repository-write-helpers.ts` als bestehende Importverträge. Interne Module trennen Listen-/Detail-Lesen, Ownership-Ziele, Author-Display-Regeln, SQL-Writes und Activity-Emission; `withInstanceScopedDb`, parametrisierte Queries und die Mutation-History-/Activity-Reihenfolge bleiben an der bisherigen Transaktionsgrenze.
   - Diagnosebausteine für Session-Hydration/-Refresh, Hostvalidierung, Schema-Guard, Runtime-Health und allowlist-basierte API-Fehlerdetails
   - Im IAM-Account-Management hält `schema-guard.ts` die Readiness-Auswertung und bisherigen Importpfade; `schema-guard-checks.ts` besitzt die kritischen Prüfdefinitionen und `schema-guard-sql.ts` deren SQL-Abfrage. `diagnostics.ts` hält die OTEL-Annotationen und den bisherigen Importpfad, `diagnostics-classification.ts` die Fehlerklassifikation. Readiness-, Fehler- und Telemetrieverträge bleiben unverändert.
   - hostgeführter Plugin-Tenant-Lifecycle mit generationsgebundenem Ledger, Readiness-Read-Modell und zentraler Access-Entscheidung; `/auth/me` entfernt nicht freigegebene lifecycle-verwaltete Module aus `assignedModules`, normale Plugin-Jobs prüfen dieselbe Entscheidung vor Idempotenzreservierung und Queueing
   - Registry-Datenzugriffe und die Plugin-Handler-Registry sind unabhängig von ihrer jeweiligen Runtime-Ausführungsverdrahtung nutzbar; Registry-Service und Lifecycle verwenden denselben Pool, Worker und Lifecycle dieselbe Handler-Registry
   - Der Tenant-Lifecycle-Orchestrator hält atomaren und gestuften Start getrennt; sein internes Planmodul prüft für beide Pfade denselben Vertrag, Aktivierungszustand, Retry-Übergang und registrierten Handler vor einer Persistenzmutation.
5. Plugin SDK, Studio Module IAM und Server Runtime (`packages/plugin-sdk`, `packages/studio-module-iam`, `packages/server-runtime`)
   - `@sva/plugin-sdk`: öffentlicher Plugin-Vertrag v1, Build-time-Registry, Admin-Ressourcen, Content-Type- und Translation-Verträge sowie hostpublizierter, read-only Session-Access-Snapshot für Plugin-UI
   - erweitert um deklarative Operations-Beiträge für registrierte Jobtypen und Importprofile im bestehenden Build-time-Snapshot
   - definiert den frameworkfreien Readiness- und Access-Entscheid für tenantbezogene Plugin-Lifecycles; Datenbanktopologie und Fachprüfungen bleiben plugin-owned
   - erweitert um deklarative `externalInterfaceTypes`, damit Plugins zusätzliche Schnittstellentyp-Metadaten beisteuern können, ohne eigene Persistenz- oder Secret-Pfade einzuführen
   - bündelt außerdem wiederverwendbare Helper für standardisierte Content-Plugins, Mainserver-CRUD-Basis und kleine UI-nahe Plugin-Utilities
   - Die laufzeitgebundene Feldverschlüsselung (`getEncryptionConfig`, `protectField`, `revealField`) liegt in `@sva/server-runtime`; `iam-admin` und `auth-runtime` erhalten ihre bisherigen Exportpfade als Re-Exports derselben Implementierung und desselben Konfigurationscaches. Schlüsselauflösung, AAD und Produktions-Fallback bleiben unverändert.
   - `@sva/server-runtime`: Logger, Request-Kontext, JSON-Fehlerantworten, Workspace-Kontext, OTEL-Bootstrap und zentraler Resolver für External-Interface-Secrets und Statusprüfungen
   - Namespacing- und Ownership-Validierung für plugin-beigestellte registrierte Host-Identifier
   - Zielbild Plugin-Plattform v2: zusätzlich serialisierbarer Manifest-Vertrag, hostgeführter Katalog, Loader zur Snapshot-Materialisierung und host-owned Runtime-Boundaries für pluginseitige Server-, Job- und Integrationsbeiträge
   - Die vorbereiteten Plugins `notifications` und `assistant` bleiben mit Manifeststatus `in-development` und `enabled: false` im Katalog sichtbar, jedoch außerhalb des Runtime-Snapshots und der zuweisbaren Instanzmodule. Ihre bisherigen Header-Darstellungen liegen als Plugin-Vorschau in den jeweiligen Paketen; die Studio-Shell zeigt sie bis zur fachlichen Umsetzung nicht an.
   - `@sva/plugin-cockpit` liefert ausschließlich den externen HTTPS-Navigationsbeitrag für das Cockpit. Das optionale Modul ist zunächst keiner Instanz zugewiesen; die Sidebar prüft zusätzlich zur Zuweisung weiterhin `cockpit.read`, `experimental.read` und das Branding-Profil. Eine spätere Zuweisung kann gezielt für Guben erfolgen; das fachlich getrennte Plugin `cockpit-cards` bleibt unverändert.
   - der Manifest-Vertrag führt den verpflichtenden Extension-Tier `feature`, `admin` oder `platform`; der Loader trägt ihn in die Registry-Preflight-Phase, bevor Route, Navigation oder Action veröffentlicht werden
   - die Registry erlaubt Plattformbeiträge nur für freigegebene Tiers und die Rolle `instance_registry_admin`; tenantbezogene Plugin-Rechte bleiben vollständig namespaced und modulgebunden
   - freie Plugin-Routen können einen namespaceten, rein deklarativen Server-Handler referenzieren; Pfad, Action und Access-Anforderung werden vor Veröffentlichung gemeinsam validiert, während die ausführbare Handler-Bindung host-owned bleibt
   - der Build-time-Snapshot veröffentlicht getrennte Plattform-/Tenant-Sichten für Route und Navigation; `@sva/routing` materialisiert pro Host nur die passende Sicht
   - `@sva/core` definiert die framework-unabhängige Aktivierungsauflösung; `@sva/data-repositories` materialisiert Policy, Override und Revision im vorhandenen Instanz-Modulsatz
   - die Studio-App injiziert Aktivierungsrichtlinien und Plugin-IAM-Verträge atomar aus demselben validierten Snapshot in `@sva/auth-runtime`; nur hosteigene Module wie `media` werden zusätzlich ergänzt, ein zweiter statischer Plugin-IAM-Katalog ist keine Runtime-Quelle
   - `@sva/plugin-ssf` besitzt die SSF-spezifische synchrone Claim-Ableitung einschließlich Readiness, Tenant-Sperre und Projektionsrevision; der Host behält Account-Persistenz, Keycloak-Aufruf und Kompensation
   - `@sva/auth-runtime` konfiguriert eine neue Snapshot-Revision im kurzen Bootstrap-Pfad; der App-Prozess mit `default`-Lane startet als alleiniger Standard-Owner den kontrollierten Fleet-Reconcile erst nach Registrierung der Plugin-Operations-Handler im Hintergrund. Der Lauf bindet Aktivierungsrichtlinien, IAM-Verträge, Tenant-Lifecycles und OIDC-Anforderungen als eine unveränderliche Ausführungssicht, synchronisiert IAM-Verträge auch bei unveränderten Aktivierungszeilen und veröffentlicht Teilfehler nur für die beim Abschluss weiterhin aktuelle Snapshot-Generation. Retrybare Fehler folgen 1/5/15 Minuten Backoff, dauerhaft degradierte Zustände einer 30-minütigen Kontrollprobe; bei gemischten Klassen gilt der kürzere Takt. Der privilegierte Provisioner registriert keine konkurrierende Fleet-Metriksicht
   - der scoped Instance-Registry-Runtime meldet erfolgreich committete Aktivierungs-Reconciles über einen fehlertoleranten Post-Commit-Hook; der Fleet-Reconcile wartet auf diese Folgeplanung und wertet ihren Fehler als revisionsgebundene Degradierung. Die Instanzanlage plant dieselbe Prüfung explizit ein, und `@sva/auth-runtime` startet darüber fehlende oder retryable `provision`-Läufe automatisch für `automatic`- und `required`-Plugins mit Tenant-Lifecycle, ohne fertige Readiness-Evidenz erneut zu provisionieren. Eine explizite Wiederzuweisung eines optionalen Plugins entfernt atomar dessen alte terminale Retry-Sperre; terminale Job- und Lifecycle-Zustände werden ansonsten gemeinsam in einer Tenant-DB-Transaktion persistiert
6. Studio UI React (`packages/studio-ui-react`)

- öffentliche React/UI-Basis `@sva/studio-ui-react` für Host-Seiten und Plugin-Custom-Views
- verwendet die framework-agnostische Rich-Text-Allowlist aus `@sva/core/rich-text-html-policy` und wendet sie im Browser mit DOMPurify an, ohne den Node-basierten Server-Sanitizer in das Client-Bundle zu übernehmen
- kapselt shadcn-/Radix-Primitives, Studio-Templates, Formularfelder, Zustandsbausteine, Tabellen- und Aktionsmuster
- besitzt die gemeinsame [Datumseingabe](../development/datumseingabe.md) mit lokalisiertem Eingabetext, Kalendernavigation und einem Kalenderdatum-Vertrag ohne Zeitzone; Studio-App und Fachplugins nutzen sie über `DatePicker`, `DateInput` beziehungsweise `FormDateInput`; `TimeInput`, `LocalDateTimeInput` und `InstantInput` unterscheiden Uhrzeiten, lokale Werte und absolute Zeitpunkte, während API-Konvertierungen beim zuständigen Adapter bleiben
- ist alleiniger Owner des Studio-Buttons mit der fachlichen Varianten-API `primary`, `secondary`, `tertiary` und `destructive`; App und Plugins besitzen keine parallele Button-Basis
- stellt für Buttons zentrale Theme-Zustände, 44 × 44 Pixel Mindestzielgröße, sichtbaren Fokus, Disabled-/Loading-Semantik und fokusfähige Icon-Tooltips bereit
- ist der kanonische UI-Owner für die Formular-Foundation rund um `react-hook-form`-, Resolver- und Form-Bridge-Muster; Host und Plugins sollen keine parallelen Basis-Formularsysteme etablieren
- besitzt mit `StudioSaveButton`, `useStudioSaveFeedback` und `StudioPersistentFormError` die gemeinsame Darstellung normaler Save-Lifecycles; die kleinen `*StudioCreatedSaveFeedback`-Hilfen transportieren einen Create-Erfolg transient und datensatzgebunden zur Detailroute; fachliche Mutationen und Fehlerübersetzungen bleiben außerhalb des UI-Pakets
- besitzt mit `StudioDestructiveActionDialog` und `StudioPersistentActionResult` die gemeinsame Darstellung endgültiger Entscheidungen und stabiler Ergebnisse; die Navigationshilfen transportieren ausschließlich den einmaligen ressourcengebundenen Abschluss, niemals Undo- oder Restore-Semantik
- erweitert `StudioJobSummaryCard` um eine höfliche Status-/Phasenansage; Jobstatus, Berechtigungen und `availableActions` bleiben Hostdaten
- ist kanonischer Owner für wiederverwendbare Host-Listen-UI wie `StudioDataTable` und `StudioListPageTemplate`; die App liefert nur noch explizite Labels, Routen und Seitendaten
- besitzt mit `ContentMediaUsageBlock` den kontrollierten, pluginneutralen Bildeditor. Er trennt stabile UI-Identität, optionale Asset-Identität, persistierbare Inhalts-URL, transiente Vorschau und redaktionelle Metadaten; pluginnahe Adapter erhalten alle nicht bearbeiteten Fachfelder.
- bleibt UI-only: keine Plugin-Registry, keine Route-Materialisierung, keine Persistenz, keine IAM- oder Server-Runtime-Logik

7. Tooling Testing (`tooling/testing`)
   - gemeinsamer Owner für Frontend-Test-Foundations wie `msw`-Setup, Handler-Konventionen, Reset-Regeln und Test-Utilities
   - trennt HTTP-nahe Testinfrastruktur von produktiver Runtime-Logik und von E2E-/Infra-Läufen
   - bildet zusammen mit `docs/development/studio-foundations-governance.md` den Standardpfad für HTTP-nahe Frontend-Tests
   - prüft den IAM-Acceptance-CLI-Vertrag auf Prozessebene; der dünne Einstieg `run-iam-acceptance.ts` orchestriert explizit getrennte Preflight-, Login/JIT-, Organisations-/Membership-, UI- und Berichtsbausteine unter `scripts/ci/`
8. Monitoring Client (`packages/monitoring-client`)
   - OTEL SDK Setup, Exporter, Log-Redaction-Processor
9. Data Client und Data Repositories (`packages/data-client`, `packages/data-repositories`)
   - `@sva/data-client`: client-sicherer HTTP-DataClient mit Schema-Validierung
   - `@sva/data-repositories`: serverseitige Repository-Fassaden und DB-nahe Operationen
   - `@sva/media` hält die gemeinsamen Metadatengrenzen, begrenzten versionierten Filerobot-Dokumente und die Fokus-Zuschnittgeometrie für Server und Vorschau. `@sva/studio-ui-react` lädt den Editor nur im Browser und trennt Inhaltsangaben, ausdrückliche zentrale Speicherung und lokale Kopien; `@sva/plugin-sdk` trägt Metadaten und Bearbeitungsgrundlage durch den vorhandenen Upload-/Content-Save-Pfad.
   - Mediengrundlagen und Bearbeitungszustand liegen am bestehenden Asset-Modell; der vorhandene Job verarbeitet und verbucht alle Bestandteile zusammen. Ein autorisierter Editor-Lesepfad gibt private Ressourcen kurzlebig frei. Repository-Sperren schützen Grundlagen vor Löschung und verhindern neue Kopien/Referenzen nach Löschbeginn; ein zusätzlicher Worker oder Verlaufsdienst ist nicht erforderlich.
   - der öffentliche Medien-Repository-Entrypoint `media/index.ts` hält `createMediaRepository`, `mediaStatements` und die Typverträge; interne Module trennen Asset-, Upload-, Storage-/Referenz- und Content-Save-Statements, Row-Mapping und Repository-Methoden ohne Änderung der SQL- oder Tenant-Verträge
   - enthält den führenden zentralen Job-Store für generische Studio-Jobs im Studio-Postgres
   - hält zusätzlich den kanonischen Registry-Store für `external_interface_types` und `instance_external_interfaces`
   - hält den öffentlichen `InstanceRegistryRepository`-Vertrag im bestehenden Registry-Importpfad; das interne Instanz-/Lese-Segment und die Parent-Provisionierungsadapter trennen Vertrag, Claim/Lease sowie Plan-/Remediation-Übergänge ohne Änderung der SQL- und Tenant-Bindung
   - IAM-Persistenzmodell (`iam`-Schema) mit Multi-Tenant-Struktur bleibt SQL-first versioniert
10. SVA Mainserver (`packages/sva-mainserver`)

- dedizierte Integrationsschicht für OAuth2, GraphQL-Transport, Fehlerabbildung und Fachadapter
- trennt client-sichere Typen von serverseitigen Delegations- und Diagnostikfunktionen
- exportiert die kanonischen serverseitigen Host-Verträge für Mainserver-News, -Events, -POI und die Schnittstellenverwaltung; `apps/sva-studio-react` hält dafür nur dünne Request- und TanStack-Adapter
- kapselt Featured Projects als Mainserver-`GenericItem` mit `genericType: "FeaturedProject"`; Mainserver-ID, Lifecycle, Veröffentlichung und Autorenschaft bleiben fachlich führend, während ein lokaler `iam.contents`-Core und `iam.external_content_references` ausschließlich optionale Studio-History- und Reconciliation-Begleitzustände bilden
- trennt die interne Featured-Project-Erstellung in Create-Orchestrierung, Idempotenz-/Replay-Handling, reine Payload-/Response-Abbildung sowie gemeinsame Autorisierungs- und Transportbausteine; `projects-route.ts` bleibt die HTTP-Fassade und exportiert keine neuen Create-Interna
- kapselt zusätzlich den getypten Schreibpfad für Mainserver-Static-Content wie `wasteTypes` über `createOrUpdateStaticContent`, ohne Browser- oder Plugin-Code direkt an GraphQL zu koppeln
- Erster schreibender Host-Verbraucher für #2180 unter **Anwendungen → App → App-Konfiguration**: Der bestehende Static-Content-Pfad wird zum gemeinsamen, hostgeführten JSON-Abgleich für alle App-Konfigurationsplugins erweitert. Fachplugins liefern fachlich validierte Änderungen ihrer zugeordneten Felder; Host und Mainserver-Package übernehmen Rechte-/Pfadprüfung sowie den gemeinsamen Lese-, Konflikt-, Schreib- und Readback-Ablauf. Zuständigkeiten und Grenzen stehen unter [Gemeinsamer Abgleich der App-Konfiguration](08-cross-cutting-concepts.md#gemeinsamer-abgleich-der-app-konfiguration).
- Feldregister der App-Konfiguration (`src/app-configuration-register.ts`, [ADR-073](../adr/ADR-073-modulrechte-im-gemeinsamen-app-konfigurationsabgleich.md)): je Feld Dokumenttyp, JSON-Pfad, Feldart, zuständiges Plugin, Lese- und Änderungsrecht und Mindest-App-Version. Die Einträge liegen je Modul in eigenen Dateien (`src/app-configuration-register-{workspace,weather,places,events,vouchers,news}.ts`), Feldarten als Strategien und Rechte-Ableitung in `src/app-configuration-kinds.ts` (darunter `choice`, `htmlText`, `readonlyList`, `serviceTiles` und `newsSections`). Modul-Einträge: Plugin `weather` mit `weatherAlerts`, `waterTemperatureUrl` und `waterTemperatureSecret`, Plugin `poi` mit `placesOpenStatus` und `placesGroupOpeningTimes`, Plugin `events` mit den Event-Feldern, jeweils in `globalSettings`; Plugin `vouchers` mit `voucherTiles`, der Liste der Kacheln im eigenen Dokumenttyp `voucherHome` (Wurzel ist eine Liste). Schlüssel, Regeln und Kennung einer Kachel stehen in `src/app-configuration-service-tiles.ts`, Projektion und Abgleich je Kachel und Schlüssel in `src/server/app-configuration-service-tiles{-projection,}.ts`. Plugin `news` mit `newsListDateFormat`, `newsDetailDateFormat`, `newsLimit` und der Liste `newsSections` in `globalSettings`; Schlüssel und Regeln eines Nachrichtenbereichs stehen in `src/app-configuration-news.ts`, Projektion und Abgleich in `src/server/app-configuration-news-sections.ts`. Beide Listen-Feldarten liefern dem gemeinsamen Abgleich eine `ListStrategy` (`src/server/app-configuration-lists.ts`); einen zweiten Writer gibt es nicht. Register, Schemas und Versionsbereiche (`src/app-version-ranges.ts`) sind über den reinen Einstieg `@sva/sva-mainserver/app-configuration` auch im Browser nutzbar.
- Modulregeln je Plugin in `src/server/app-configuration-rules-{weather,events}.ts` (Erweitern, Kombinationsregeln, Aufräumen leerer Objekte, abgeleitete Lesefelder, Prüfabruf); Module ohne eigene Regeln (Orte) brauchen keine Datei.
- Plugin `app-general` (`packages/plugin-app-general`) liefert nur die Actions `app-general.appConfiguration.read` und `.update` für die Seite **Anwendungen → App → Allgemein** (`/app-configuration/general`, im Host). Sie bearbeitet `globalSettings` und `appIntroSlides` mit einem Speichern (`-general-form.tsx`, `-page-save.tsx`, `-follower-document.ts`); „Alternative Standortwahl“ gehört seitdem diesem Plugin und nicht mehr der Seite „App-Konfiguration“.
- Plugin `weather` (`packages/plugin-weather`) liefert nur die Actions `weather.appConfiguration.read` und `.update`, die Plugins `poi`, `events`, `vouchers` und `news` zusätzlich zu ihren Inhaltsrechten `<plugin>.appConfiguration.read` und `.update`; Seiten unter **Anwendungen → App → Module** (`/app-configuration/modules`, `/app-configuration/modules/weather`, `/app-configuration/modules/places`, `/app-configuration/modules/events`, `/app-configuration/modules/vouchers`, `/app-configuration/modules/news`) liegen im Host. Gemeinsame Bausteine der Modulseiten (`apps/sva-studio-react/src/routes/app-configuration/`): `-module-page-shell.tsx` (Rechte, Zustände, Versionen, Datei), `-module-form.tsx` (Entwurf, Speichern, Konflikt, Reiter, Sperre beim Speichern), `-module-fields.tsx` (Feldzeilen, Schalter, Hilfetexte nach Wirkung) und `-module-validation.ts`; eine Modulseite liefert nur Entwurf, Reiter und Texte, ihre Felder ergeben sich aus dem Register (`moduleFields`).
- liest seine instanzbezogene Endpunktkonfiguration nicht mehr aus einer Mainserver-Spezialtabelle, sondern aus der zentralen External-Interface-Registry
- bietet Root-Administratoren Bestand, Detail und gezieltes Speichern der Mainserver-Schnittstelle über `root-interface-contract.ts` an; der bestehende `settings.ts`-Persistenzpfad bleibt führend. `auth-runtime` prüft Root-Host, Registry-Rolle, Service-Action und Browser-CSRF vor dem instanzgebundenen Zugriff.
- hält `src/server/service.ts` bewusst als schlanke Fassade; Credentials, Token, GraphQL-Transport, Sichtbarkeits-Pagination, Mapper und ressourcenspezifische Operationen liegen in getrennten internen Modulen unter `src/server/service-internals/`
- hält für Surveys einen expliziten Adapter zwischen Studio-Domäne und Mainserver-`SurveyPoll`: Query-Argumente folgen dem Snapshot, Studio-only-Felder werden im Write-Pfad kontrolliert in `payload` serialisiert und im Read-Pfad daraus rekonstruiert
- kapselt Kategorien-Management-Read, vollständigen Save und Safe-Delete einschließlich Runtime-Validierung, Capability-Gate und mutationsspezifisch deaktiviertem Transport-Retry

10a. Plugin Categories (`packages/plugin-categories`)

- besitzt Tabelle, Formularzustand, Statuskaskaden-Bestätigung, Datentypauswahl und strukturierte Delete-Usage; der Browser spricht ausschließlich die hostgeführte Kategorien-Fassade
- hält Management- und Active-only-Verbraucher getrennt und lädt nach einem bestätigten Save den führenden Mainserver-Zustand neu
- verwendet den Build-time-Registry-Snapshot für bekannte Datentypen und ergänzt nur die bestätigten Legacy-Typen; unbekannte gespeicherte Werte bleiben bis zur ausdrücklichen Entfernung erhalten

11. Plugin News (`packages/plugin-news`)

- produktives Fachplugin für Mainserver-News mit pluginnahem Modell `news.article`
- eigene Listen- und Editor-Ansichten, plugin-beigestellte Admin-Ressourcen-Spezialisierungen, Navigation und Übersetzungen
- kapselt ein redaktionell vereinfachtes Editor-Mapping in `news.editor-model.ts`, das UI-Felder gezielt auf `contentBlocks[0]`, Kategorien, Veröffentlichungsmodus und den nachgelagerten Visibility-Schritt abbildet
- verwendet in der Bearbeitung card-basierte Tabpanels mit globalem Speichern, während Legacy-Felder außerhalb der vereinfachten Oberfläche bei Updates aus dem geladenen Datensatz erhalten bleiben
- nutzt `@sva/plugin-sdk` für Host-Metadaten und `@sva/studio-ui-react` für gemeinsame UI-Primitives statt App-interner Komponenten
- führt erfolgreiche Creates auf die kanonische News-Detailroute und konsumiert dort den transienten, datensatzgebundenen Save-Erfolg einmalig; partielle Medienreferenzfehler wiederholen nur den fehlgeschlagenen Referenzschritt
- liest die redaktionelle Fachliste aus der Host-Projektion einschließlich autorisierter Entwürfe und verwendet die News-Fassade für Detail und Mutationen
- ergänzt bei verfügbarer Waste-Leseberechtigung den Push-Bereich unter „Einstellungen“ um eine Zielgruppenauswahl: aktive Abholorte werden erst beim Öffnen über ein schlankes hostseitiges Waste-Read-Modell geladen, im Browser ausgewählt und als stabile `{ street, zip, city }`-Schlüssel im News-Payload gespeichert; unbekannte Payload-Felder und nicht mehr auflösbare Zielschlüssel bleiben erhalten, nach bestätigter Zustellung ist die Empfängerauswahl schreibgeschützt
  11a. Plugin FAQ (`packages/plugin-faq`)

- Standard-Content-Plugin mit dem Content-Type `faq.faq`; die fachlichen Datensätze bleiben Mainserver-`GenericItem`s mit dem festen Discriminator `genericType: "FAQ"`
- kapselt Frage, reine Textantwort, BCP-47-Sprachcode und Sortiergewicht; unbekannte `payload`-Schlüssel bleiben bei Updates erhalten
- verwendet die Host-Projektion für die redaktionelle Liste und `/api/v1/mainserver/faqs` für Detail und Mutationen. Der Fachdispatcher prüft den FAQ-Discriminator und die jeweilige `faq.*`-Action
- verwendet dieselbe Detail-Shell wie GenericItems: gemeinsame Tabs, beschriebene Panel-Flächen, Formularzusammenfassung, Bestätigungsdialog und URL-gesteuerte Pagination
- übergibt den optionalen Sprachcode an die Host-Liste. Diese filtert und sortiert die sichtbaren FAQ-Zeilen vor Trefferzählung und Seiteneinteilung

11b. Plugin Cockpit Cards (`packages/plugin-cockpit-cards`)

- eigenständiges Standard-Content-Plugin mit `cockpit-cards.cockpit-card` und festem GenericItem-Discriminator `COCKPIT_CARD`
- begrenzt die Bearbeitung auf die erforderliche Überschrift und genau eine bestehende Kategorie sowie optional Klartext, Sprache, Bilder, einen HTTPS-Link mit Linktext und Öffnungsverhalten und Publikationsmetadaten
- nutzt die hostgeführte Fassade `/api/v1/mainserver/cockpit-cards`, die eigenen `cockpit-cards.*`-Rechte sowie vorhandene Kategorien- und Medienbausteine
- heißt in der deutschen Redaktion „Kacheln“ und nutzt gemeinsame Detail-Tabs, semantische Kartenflächen, History-Darstellung, Löschbestätigung und URL-gesteuerte Pagination; die Kachel-Variante der Medienauswahl zeigt ausschließlich den Alternativtext, erhält aber den gemeinsamen Berechtigungs-, Referenz- und Delivery-Vertrag
  11c. Plugin Surveys (`packages/plugin-surveys`)

- produktives Fachplugin für Mainserver-gestützte Umfragen mit pluginnahem Modell `surveys.survey`
- registriert sich als normales Standard-Content-Plugin über `createStandardContentPluginContribution(...)` und erweitert dieses Muster nur um die Rechte `surveys.moderate` und `surveys.export`
- nutzt einen stabilen Editor-Rahmen mit den Tabs `Basis`, `Inhalt`, `Moderation`, `Ergebnisse` und `Historie`
- hält Survey-spezifische UI-Bausteine wie Frageneditor, Freitext-Moderation, Ergebnisansicht und Historie bewusst plugin-lokal, ohne neue shared UI-Abstraktionen oder Host-Bypässe einzuführen
- spricht den Mainserver nicht direkt, sondern ausschließlich über hostgeführte HTTP-Fassaden und typed Adapter für Liste, Detail, Upsert, Moderation und Ergebnisse
- behält bewusst das Studio-Fachmodell im Plugin bei; Snapshot-Spezifika wie `SurveyPoll`, `date` oder `payload` enden an der Host-/Mainserver-Adaptergrenze
- erzeugt Exportvarianten wie `CSV`, `JSON`, `Excel` und `XML` im Studio aus hostgeführten JSON-Ergebnissen statt über pluginseitige GraphQL- oder Direkt-Exportpfade

  11d. Plugin Generic Items (`packages/plugin-generic-items`)

- bildet als technische Vollansicht alle Mainserver-`GenericItem`s unabhängig vom `genericType` ab, einschließlich fachlich spezialisierter und unbekannter Diskriminatoren
- modelliert redaktionelle Einleitungen ausschließlich je Content-Block über `contentBlocks[].intro`; ein globales GenericItem-Teaser-Feld gehört weder zum Studio-Typ noch zum Editor
- auch das News-Plugin liest und schreibt Einleitung und Haupttext ausschließlich über `contentBlocks[].intro/body`; der News-Payload enthält keine Textkopie und erzeugt keinen Fallback-Block
- autorisiert generische Lese- und Schreibpfade ausschließlich mit `generic-items.*`; zusätzliche Fachrechte sind nicht erforderlich
- lässt die eigenständigen Fachplugins, ihre festen Diskriminatoren, Validierungen und Action-Namespaces unverändert
- bleibt als eigenständiges Modul technischer Vollzugriff auf alle GenericItems; in der gemeinsamen Inhaltsübersicht übernimmt dagegen genau ein registriertes Fachplugin den Datensatz oder der generische Content-Type greift als Fallback
- der Content-Tab bindet Text, Kontakte und Orte, Medien und Links, Zusatzangaben sowie Termine über direkt genutzte Formularsektionen an dieselben `react-hook-form`-Feldpfade; die Detailseite hält Laden, Zugriff und Navigation zusammen und delegiert Medienauswahl, Referenzabgleich, Speichern und Darstellung an paketinterne Module

12. Plugin Waste Management (`packages/plugin-waste-management`)

- `@sva/waste-management-contracts` besitzt die browserfähigen Waste-Verträge und reinen Fachfunktionen einschließlich `wasteTypes`-Static-Content, Importprofilen, Jahreswechselregeln, der Feiertagsverschiebung eines normalisierten Abholdatums (gemeinsam für Studio-Vorschau und öffentlichen Kalender; die Mainserver-Materialisierung mit variablen Verschiebungslängen rechnet noch eigenständig) und Kalenderausgabe; der Node-basierte PDF-Renderer liegt im Server-Subpath `./pdf`. Core und Plugin-SDK reichen die Fachverträge nicht weiter
- `@sva/waste-management-runtime` besitzt Waste-HTTP-Handler, Jobs, Fachoperationen, Persistenzadapter und Auditprojektionen; `./repositories` hält die Waste-SQL- und Transaktionsgrenze
- der Plugin-Server-Entry erhält am bestehenden Studio-Snapshot-Ladepunkt nur die benötigten Hostfähigkeiten. Der generische Dispatcher liefert den bereits authentifizierten Actor-, Session- und Organisationskontext; das Plugin importiert keine Auth-Fassade und authentifiziert Anfragen nicht erneut
- die App bleibt Owner von Authentifizierung, Tenant-/Permission-Entscheidung, CSRF, Audit-Infrastruktur und tenantgebundenem `withInstanceDb`; die Runtime behält fachliche Lifecycle- und Zusatzrechteprüfungen
- freies Fachplugin unter `/plugins/waste-management` für Waste-Stammdaten, Touren, Ausweichtermine, PDF-Stamminhalte, technische Werkzeuge und instanzbezogene Einstellungen
- kontextuelle Ausweichtermin-Aktionen in Tourenliste, Jahreskalender und Terminlogik verwenden dieselbe route-basierte Erfassungsansicht in einem neuen Browser-Tab; die reine Auswahl zwischen jährlicher Grundregel und jahresbezogener Ausnahme gehört framework-agnostisch zu `@sva/waste-management-contracts`
- Die tourbezogene Terminänderung kennt neben Verschiebungen einen jahresbezogenen Ausfall. Die gemeinsame Auswahl bindet diesen an Tour und Ursprungsdatum. Studio markiert den Ausfall, während öffentlicher Kalender und Mainserver das Vorkommen vor der Zusammenfassung der Abholtage ausfiltern. Eine vorhandene Verschiebung bleibt als Regel für weitere Abholungen und für die Aufhebung erhalten.
- deklariert die Waste-Pfade und ihre Methoden unter `/api/v1/waste-management/*` im Plugin-Server-Snapshot; der Host prüft Authentifizierung, Tenant, Rechte und CSRF vor der Fachausführung
- hält bewusst nur fachliche UI-, Dialog-, Bulk- und lokale View-Model-Logik; keine direkte Datenbank-, Supabase- oder `Newcms`-Runtime-Kopplung
- verwaltet Touren mit dem gemeinsamen Statusvertrag `draft | published | archived`; Einzel- und atomare Mehrfachänderungen verwenden denselben expliziten Zielstatus, während nur `published` operative Verbraucher speist
- nutzt `@sva/plugin-sdk` für Route, Navigation, Audit-, Import- und Job-Verträge sowie `@sva/studio-ui-react` für generische Confirm-, Status- und Job-UI
- deklariert `provision`, `reconcile` und `readiness` über den generischen Tenant-Lifecycle; `@sva/waste-management-runtime` adaptiert Provision und Reconcile auf den bestehenden Datenbank-Provisioner und prüft Readiness getrennt über den bestehenden Provisionierungsdatensatz und das pluginverwaltete PostgreSQL-Interface
- stößt nach erfolgreichen Fraktionsmutationen asynchron den dedizierten Job `waste-management.sync-waste-types` an und degradiert reine Mainserver-Sync-Fehler bewusst zu einem Retry-Hinweis im Fraktionskontext
- zeigt den Stand des separaten Terminabgleichs zum SVA Mainserver revisionsbasiert direkt unter dem ruhigen Seitenheader; der Lesepfad kombiniert die tenantlokale Waste-Quellrevision mit dem bestehenden zentralen Jobstore und führt weder Dry-Run noch Mainserver-Abfrage aus
- zeigt für den laufenden CSV-Spezialimport eine fachnahe Live-Fortschrittskarte an, leitet Prozent und Zeilenstand aber weiterhin ausschließlich aus dem generischen Host-Jobvertrag ab
- bietet unter den eingeklappten erweiterten Systemfunktionen die autorisierte Aktion zur Ergänzung fehlender Orts-Postleitzahlen an; Providerzugriff, Bewertung und Mutation bleiben vollständig hostgeführt
- stellt Regionen, Orte, Straßen und Hausnummern im URL-gestützten Tab `Stammdaten` bereit; vorhandene Adressdialoge bearbeiten Namen, Postleitzahlen, Nummern und Elternzuordnungen, während Abholorte im eigenen Arbeitsbereich bleiben
- erlaubt beim Löschen alternativ die Übertragung auf einen Zieleintrag derselben Art; führt Dubletten ausschließlich innerhalb desselben Ziel-Elterneintrags rekursiv zusammen und erhält Abholorte samt Touren-/Terminbezügen. Quell-Abos werden gelöscht; Vorschau und serialisierbare Transaktion binden Quelle und Ziel gemeinsam.
- zeigt vor Löschungen und Elternwechseln eine mandantengebundene Auswirkungsübersicht. Vor einem Elternwechsel nennt die Vorschau den betroffenen Adressdatensatz, die bisherige und die neue Zuordnung sowie die Anzahl erhaltener Tourzuordnungen. Ein Elternwechsel mit betroffenen E-Mail-Abos benötigt eine gesonderte Bestätigung. Die Zuordnungsänderung und die Löschung der Abos, ihrer Positionen und aller Outbox-Zeilen einschließlich `sent` erfolgen atomar. Touren, Fraktionen und allgemeine Terminregeln bleiben bestehen

13. Instanz-Registry (`packages/instance-registry`)

- Host-Klassifikation, Vertrags- und Run-Modell fuer Registry, Preflight, Plan und Provisioning-Protokoll
- Registry-Repositories, persistente Provisioning-Runs und Cache-Zugriffe über injizierte Repository-Verträge
- Plattformvertrag, Keycloak-Control-Plane, Provisioning-Fassade und Root-Host-Guard
- Der öffentliche `provisioning-auth-state`-Subpath bündelt unverändert die Keycloak-Adapter; interne Module halten Client-Vertrag, Tenant-Admin-Bootstrap, Realm-Readback und Artifact-Reconcile samt Realm-Cleanup getrennt. Der injizierte Client bleibt an den jeweiligen Realm gebunden; das allgemeine Status-Readback liefert Secrets nur für Studio-eigene Clients.
- `provisioning-auth-evaluation` bleibt der Exportpfad für Preflight, Status und Plan. Interne Module trennen Preflight-Checks, geordnete Ownership-Konflikte und Live-Status; `provisioning-auth-plan` hält Fingerprint und Step-Reihenfolge, während ein internes Modul die einzelnen Artefakt-Schritte erzeugt.
- Die serverseitige New-Realm-Baseline besitzt ausschließlich nicht geheime, installationsweit einheitliche Realm-, Theme-, Locale-, Event-, SMTP-, Benutzerprofil- und Mapper-Werte. Der konfigurierte Keycloak-Endpunkt liefert den Issuer; das SMTP-Passwort bleibt außerhalb von Quellcode, Registry und Browservertrag eine sichtbare manuelle Nacharbeit.
- Der bestätigte Keycloak-Abgleich prüft auch bei bestehenden Realms die Studio-Benutzerprofilfelder, ergänzt fehlende Definitionen und bestätigt den Zustand durch erneutes Lesen.
- Root-Entry exportiert bewusst nur die stabile Capability-Fläche; interne Service-, HTTP- und Provisioning-Helfer bleiben auf Subpath- oder interne Module begrenzt
- Keycloak-Reconcile- und Execute-Mutationen führen `Idempotency-Key`, API-Mutation und stabilen Payload-Fingerprint bis in `iam.instance_keycloak_provisioning_runs`, damit Retries denselben fachlichen Run wiederverwenden
- aggregiert für `GET /api/v1/iam/instances/:instanceId` zusätzlich `tenantIamStatus` aus Registry-/Provisioning-, Access-Probe- und Reconcile-Evidenz
- Die Entwurfs-Readiness bleibt über `service-draft-readiness.ts` erreichbar; interne Projektionen bilden Fingerprint, Provisioning-Eingabe und Capabilities. Die Realm-Eignung bleibt beim Handler, Aktivierungsprüfungen liegen beim bestehenden Active-Provisioning-Pfad und die Tenant-IAM-Statusprojektion bei der Tenant-IAM-Evidenz. Die bisherigen Service-Importpfade bleiben erhalten.
- persistiert die letzte explizite Tenant-IAM-Access-Probe als Audit-Evidenz in `iam.instance_audit_events` und stellt sie der Detailseite korrelierbar mit `requestId`, `errorCode` und Zeitstempel bereit
- `apps/sva-studio-react`: gefuehrte Admin-Control-Plane unter `/admin/instances` mit Preflight, Plan, Ausfuehrung und Protokoll
- der Instanzvertrag trennt `authClientId` fuer interaktive Logins von `tenantAdminClient.clientId` fuer tenant-lokale Admin-Mutationen und Reconcile
- `@sva/data-repositories` setzt Create- und Update-Werte der Registry aus fachlich benannten, puren Segmenten in einer festen SQL-Parameterreihenfolge zusammen; Secret-Erhalt, explizites Löschen und Ersetzen bleiben dabei eigenständige Positionsverträge
- Der Registry-Server in `@sva/data-repositories/server` bündelt die öffentlichen Lade- und Waste-Provisionierungsaufrufe; interne Client-/Pool- und Host-Module halten URL-Auflösung, Pool-Reset sowie Host-Cache und Fallback getrennt. Die Waste-Aufrufe verwenden weiterhin ihre tenantgebundene Transaktion, einfache Registry-Lesezugriffe nur den Client-Lifecycle.
- blockerrelevanter Drift aus Preflight, Provisioning-Plan oder fehlendem Tenant-Admin-Vertrag wird vor Reconcile-/Sync-Starts fail-closed durchgesetzt
- HTTP-Handler, Service-Komposition und Keycloak-Ausführung sind intern entlang Read, Mutation, Payload/Sync/Finalize und Diagnose getrennt, damit Runtime-Consumer stabile Fassaden nutzen und fachliche Flows nicht wieder in Sammeldateien zusammenlaufen. Die Keycloak-Reader trennen Status, Preflight und Plan bei stabilem öffentlichen Service-Importpfad; die gemeinsame Snapshot-Fingerprint-Prüfung liegt beim vorhandenen Snapshot-Reader.
  13a. Lokaler Studio-MCP (`packages/studio-mcp`)
- lokaler stdio-Server und dünner, typisierter Client der bestehenden Studio-HTTP-API
- hält Tool-Schemata, Korrelation, Idempotenz, Redaction und begrenzte Read-only-Diagnose, aber keine Registry-Fachlogik
- bezieht kurzlebige Keycloak-Tokens aus ausschließlich lokaler Secret-Konfiguration und besitzt weder Datenbank- noch Keycloak-Admin-Zugriff
- trennt Read-, kontrollierte und kritische Tools; Autorisierung und Confirmation-Challenges bleiben serverseitige Studio-Verantwortung
- bietet mit `studio_instance_process` einen modularen Ablauf für Anlage, Reparatur und Anpassung, der ausschließlich vorhandene HTTP-Verträge kombiniert und einen Abschluss nur nach aktuellem Doctor-Read meldet
- richtet mit `studio_personal_editor_roles_ensure` fehlende Redaktionsprofile für explizite persönliche Tenant-Kontexte über vorhandene Rollen-APIs ein; Bestandsrollen bleiben unverändert und Anlageerfolg verlangt unabhängigen Readback. News/Events/POI verwenden Organisationsscope, Medien/Kategorien die ausdrücklich vereinbarte instanzweite Ausnahme. Nicht unterstützte Inhaltsaktionen werden ausgewiesen, nicht freigegeben.

14. Studio-Job-Hostpfad (`packages/auth-runtime`, `packages/routing`, `packages/data-repositories`, `packages/iam-governance`)

- `@sva/auth-runtime` veröffentlicht die hostgeführten Start-, Status- und Worker-Integrationspfade für generische Studio-Jobs
- `@sva/routing` führt die öffentlichen Plugin-Operation-Endpunkte weiterhin typsicher; die interne Worker-Ausführung läuft über den generischen Task `studio_job_execute`
- `@sva/data-repositories` hält den kanonischen Jobdatensatz mit `source`, Status, Progress, Payload-, Retry- und Fehlerfeldern
- Die Plugin-Operations-Repository-Fassade bündelt die öffentlichen Jobmethoden; intern liegen Row-Mapping, Job-, Zustands-, Lease-/Attempt-, Event- und Listen-SQL in direkt genutzten Modulen. Die SQL- und Tenant-Grenzen bleiben in der Repository-Schicht.
- `@sva/iam-governance` bleibt fachlicher Owner der DSR-Exportdatensätze; Self-Service-Exporte verknüpfen diese Datensätze zusätzlich mit einem Host-Job über `studio_job_id`
- strukturierte Progress-Details wie `processedRows` und `totalRows` bleiben Teil desselben generischen Jobdatensatzes und werden nicht in plugin- oder DSR-spezifische Nebenspeicher ausgelagert
- eine interne Worker-Anbindung wie Graphile Worker bleibt hinter diesem Hostpfad austauschbar und ist kein Teil öffentlicher Plugin- oder Self-Service-Verträge
- Die Runtime trennt Einreihung und tenantgebundene Erschöpfungsprüfung der App von der Ausführung durch den Datenbank-Principal `sva_job_worker`. Der Standard-Worker prüft in seinem bestehenden 60-Sekunden-Takt beide Task-Lanes. Jobstatus und Historie schließen unter derselben Studio- und Queue-Zeilensperre atomar ab. Schema-Migrationen gehören zum privilegierten Deploy-One-shot.

15. Waste-Server-Komposition (`packages/plugin-waste-management`, `packages/waste-management-runtime`, `packages/auth-runtime`)

- Der Waste-Server-Entry bindet Handler, Fach-Loader und Jobentscheidungen aus `@sva/waste-management-runtime/server` an die generischen Host-Fähigkeiten aus `@sva/auth-runtime/plugin-server-host`; die allgemeinen Auth-Routen enthalten keine Waste-Pfade mehr
- derselbe Hostpfad startet auch den dedizierten Job `waste-management.sync-waste-types`; die eigentliche Mainserver-Schreiboperation bleibt dahinter in der Studio-Runtime und `@sva/sva-mainserver`
- der Job `waste-management.enrich-postal-codes` verwendet die konfigurierte Karten-Geocodierung serverseitig, taktet Provideraufrufe und schreibt ausschließlich weiterhin leere `waste_cities.postal_code`-Felder über ein konditionales Repository-Update
- `@sva/server-runtime` löst die aktive instanzbezogene Waste-Datenquelle serverseitig auf und kapselt Secret-Nutzung sowie Connection-Checks
- `@sva/data-repositories` hält die zentrale Governance-Persistenz der Waste-Datenquelle im Studio-Postgres; die fachlichen Repositories gegen die instanzbezogene `waste_*`-Tabellenfamilie liegen in `@sva/waste-management-runtime/repositories`
- `@sva/waste-management-contracts` definiert den Tourstatusvertrag für Repository und Host-Fassade; Public-Waste, Reminder, Abdeckungsprüfung, Mainserver-Materialisierung und Folgejahr-Quellauswahl lesen ausschließlich `published`
- Die Zusammenführung prüft Auswahl, Zieltour, Terminplanung und Zuordnungen im tenantlokalen Waste-Repository. Die Bestätigung bindet die Vorschau an den geprüften Datenstand. PostgreSQL ergänzt die eindeutigen Abholpunktzuordnungen und archiviert die Quelltouren in einer Transaktion. Das bestehende Tourenrecht gilt für Vorschau und Bestätigung.
- der Mainserver-Terminabgleich liest seine tenantlokale Quellrevision zusammen mit allen Materialisierungstabellen in einem PostgreSQL-Snapshot; `iam.studio_jobs` bleibt alleinige Wahrheit für aktiven Lauf, letzten Erfolg, Progress und Fehler
- Tourverschiebungen überschreiten die Repository-Grenze als ISO-Kalenderdaten; PostgreSQL persistiert sie als `DATE` und erzwingt ihre Eindeutigkeit über partielle Indizes
- jede Studio-Instanz erhält eine eigene, deterministisch benannte Waste-Datenbank; das pluginverwaltete `postgresql`-Interface enthält tenantgebundene, verschlüsselte Runtime-URLs und bleibt aus der allgemeinen Interface-UI ausgeblendet, während der weiterhin verfügbare Typ `supabase` nicht mehr vom Waste-Modul benötigt wird
- Modulzuweisung und erneute Aktivierung enqueueen den namespaced Provisionierungsjob im vorhandenen Plugin-Operations-Pfad; nur die privilegierte Lane im vorhandenen Provisioner-Service darf Datenbanken und Rollen anlegen
- Tenant-Modulvoraussetzungen stehen deklarativ im validierten `PluginDefinition`-Snapshot; `@sva/instance-registry` löst direkte Voraussetzungen gegen Modul-IAM-Beiträge auf und weist Zuweisung/Bootstrap vor dem ersten Write zurück, wenn ein Zielbeitrag fehlt
- Tenant-Modulvoraussetzungen stehen deklarativ im validierten `PluginDefinition`-Snapshot; `@sva/instance-registry` löst direkte Voraussetzungen gegen Modul-IAM-Beiträge auf und weist Zuweisung/Bootstrap vor dem ersten Write zurück, wenn ein Zielbeitrag fehlt
- der Lifecycle-Adapter führt Host- und bestehende Waste-Sollgeneration getrennt: Der Host claimt den generischen Lifecycle, während der Adapter den vorhandenen Waste-Provisionierungsdatensatz idempotent vorbereitet und dessen Generation an den unveränderten Provisioner übergibt
- Die globale IAM-Readiness prüft nur Core-Schema und Migrationsstand. Die erforderliche Tabelle `iam.instance_waste_data_sources` wird bei aktivem Waste-Beitrag im vorhandenen Plugin-Tenant-Lifecycle geprüft; fehlt sie, bleibt der Beitrag mit Diagnose gesperrt. Ist die Readiness-Abfrage nach erfolgreicher Provisionierung nicht verfügbar, bleibt der Beitrag `pending` und gesperrt; der bestehende Recheck-Zeitpunkt startet anschließend nur den lesenden Readiness-Job.
- `@sva/data` bleibt dabei ausdrücklich ohne neue primäre Waste-SQL- oder Orchestrierungs-Ownership
- die Host-Fassade erzeugt keine persistenten Waste-PDF-Artefakte mehr; PDF-Exporte werden ad hoc in der öffentlichen Web-App ausgelöst

### IAM-Bausteine und Package-Zuordnung

- Identity und OIDC-Flow:
  - `packages/auth-runtime` (`routes`, `auth-server`, `oidc`, Session, Cookies, Runtime-Health)
  - Der persönliche MCP-Bearer-Pfad verwendet denselben IAM-Principal und dieselbe Effective-Role-Auflösung; im ersten Lieferabschnitt ist er auf `GET` und `POST /api/v1/iam/users` begrenzt. Issuer und Studio-Audience werden getrennt an den Host-/Realm-Kontext gebunden.
  - `packages/studio-mcp` hält die persönliche PKCE-Anmeldung je explizit gewähltem Plattform- oder Tenant-Kontext im Arbeitsspeicher und sendet Requests nur an dessen konfigurierten Studio-Ursprung; die servicegebundenen Instanztools verwenden weiterhin ihren bestehenden Client.
- Account- und Rollenmanagement inkl. IdP-Synchronisation:
  - `packages/iam-admin` (User-, Rollen-, Gruppen-, Organisations-, Actor-, Reconcile- und Keycloak-Admin-Orchestrierung)
  - Die bewusste administrative Account-Anlage beginnt ohne ausdrücklichen Status als `active`; die automatische JIT-Anlage beim Login bleibt standardmäßig `pending`. Die Keycloak-Passwort-Einladung ändert den IAM-Status nicht.
  - `user-projection.ts` ist der gemeinsame Projektionskern für Self-Service-Profile und Admin-Reads; spezialisierte UI-Pfade dürfen darauf nur noch darstellerisch aufsetzen
  - `user-read-handlers.ts` hält Access-, Rate-Limit- und HTTP-Grenzen; `user-read-projection.ts` bündelt die tenantgebundene Listen- und Detailprojektion. `user-update-handler.ts` hält Update-Persistenz, Kompensation und Fehlerabbildung; `user-update-identity.ts` bündelt die Keycloak- und technischen Rollenschritte, `user-update-contract.ts` deren gemeinsame Typverträge.
  - `reconcile-core.ts` und `user-import-sync-handler.ts` liefern deterministische Abschlusszustände (`success`, `partial_failure`, `blocked`, `failed`) mit Zählwerten für `checked`, `corrected`, `failed` und `manualReview`
  - der privilegierte Tenant-Account-Hard-Delete läuft ebenfalls über `packages/iam-admin`: Permission-Gate `iam.accounts.delete`, Schutz für `system_admin`-Zielaccounts, inhaltsbezogene Vorbereinigung, Session-Widerruf, Keycloak-Delete und finaler Studio-Hard-Delete bleiben in diesem Baustein gebündelt
  - `isTechnicalAccount` klassifiziert technische Accounts unabhängig von Status, Rollen und Login. Listen schließen sie standardmäßig vor Pagination aus; der Inaktivitäts-Lifecycle überspringt sie, explizite Deaktivierung und privilegierter Hard Delete bleiben grundsätzlich möglich.
- Mainserver-Credential-Auflösung für Downstream-Integrationen:
  - `packages/iam-admin` hält den organisationsgebundenen Credential-Speicher, die Write-only-Secret-Pflege und die read-safe Projektionslogik für Organisationen.
  - `packages/auth-runtime` liefert den aktiven Session- und Organisationskontext und stellt die Laufzeitgrenze für Mainserver-Aufrufe bereit.
  - Derselbe Baustein unterscheidet vollständige, fehlende, partielle, veraltete und nicht lesbare Credential-Zustände und bestätigt Provisioning-Writes über einen fingerprintgebundenen Read-back.
  - `packages/auth-runtime` orchestriert nach lokal erfolgreicher Organisationserstellung und über den expliziten Retry-Endpunkt die Lease-geschützte Provisionierung. Nur `iam.org.write` autorisiert diesen eng begrenzten Systempfad; Rollen, Gruppen und freie Accountattribute sind kein Requestbestandteil.
  - `packages/sva-mainserver` bindet Schreiboperationen an den vorgesehenen Mutationsprincipal. Redaktionelle Reads verwenden im automatischen Modus die zum IAM-Lesescope gehörenden Quellsichten.
- Autorisierung (RBAC/ABAC) und Laufzeitentscheidungen:
  - `packages/iam-core` für zentrale Autorisierungsverträge und Entscheidungen; Runtime-Adapter liegen in `packages/auth-runtime`.
- Organisations- und Mandantenkontext (`instanceId`) inkl. RLS-nahe Datenmodelle:
  - `packages/iam-admin`, `packages/instance-registry` und `packages/data-repositories` über klar getrennte Fach- und Repository-Verträge
  - Das IAM-Seed-Repository in `packages/data-repositories` hält `statements.ts` als bestehenden Importvertrag. Die SQL-Statements liegen nach Organisation, Zugriff und Account getrennt; Tenant-Filter und Parameterbindung bleiben an den bisherigen Repository-Methoden.
- Plattformkontext (`platform`) für Root-Host-Control-Plane, Root-Host-Auth und globale Readiness:
  - `packages/auth-runtime`, `packages/iam-admin` und `packages/instance-registry`
  - `packages/auth-runtime` liefert die serverseitig gebundene Fresh-Reauth-Evidenz für kritische Root-Host-Mutationen; `packages/instance-registry` verwendet nur diesen Kontext und keine klientseitigen Marker als Sicherheitsnachweis
- Tenant-Admin-Pfad pro Instanz:
  - `packages/iam-admin` für Tenant-Admin-Orchestrierung
  - `packages/instance-registry` für Registry-, Diagnose-, Access-Probe-, Preflight- und Provisioning-Verträge des `tenantAdminClient`
  - `packages/data-repositories` für DB-nahe Registry- und IAM-Zugriffe
- Instanzgebundene Mainserver-Endpunkte:
  - `packages/data-repositories` für Endpunktkonfiguration, `packages/sva-mainserver` für Integration und Adapter
- Auditierung und Nachvollziehbarkeit:
  - `packages/auth-runtime` und fachliche Zielpackages für Events, `packages/server-runtime` für Logger und Request-Kontext
  - tenantgebunden: `iam.activity_logs`
  - plattformgebunden: `iam.platform_activity_logs`
- Governance und DSGVO-Betroffenenrechte:
  - `packages/iam-governance`
  - trennt bei der Delegationserstellung die frameworkfreie Payload-/Policy-Entscheidung vom explizit sequenziellen Wiring für instanzgebundene Account-Auflösung, Persistenz und Audit; Reason Codes, Zeitgrenzen und SQL-/Auditverträge bleiben Eigentum des bestehenden Governance-Workflows
  - hält `createGovernanceWorkflowExecutor` als öffentlichen Einstieg und trennt dessen interne Ausführung in Berechtigungsanfrage und -entscheidung, Delegation, Impersonation mit Session-Prüfung, Rechtsannahme und gemeinsames Audit; die instanzgebundenen SQL-, Freigabe- und Ereignisverträge bleiben unverändert
  - besitzt in `dsr-persistence.ts` die kanonischen, mandantengebundenen Persistenzprimitiven für aktive Legal Holds, DSR-Request-Events und DSR-Audit-Events; Auth-Runtime, Export-Flows und Wartung konsumieren diese Verträge ohne eigene SQL-Kopien
  - enthält auch die kanonische Legal-Text-Sanitisierung; React-Consumer importieren keinen app-lokalen HTML-Sanitizer mehr
  - liefert für den Account-Self-Service sowohl die Overview-Projektion mit `activityItems` als auch den `caseId`-basierten Detailzugriff für Deep-Links auf einzelne Datenschutzvorgänge
  - trennt DSR-Leseprojektionen intern in gemeinsame Fall-Mapper, Admin-Filter und Self-Service-Aktivitäten sowie Übersichts- und fallbezogene Abfragen; die bestehenden Paket-Entrypoints und SQL-Scope-Bedingungen bleiben bestehen
- Inhaltsverwaltung als Core-Element:
  - `packages/core` (`content-management.ts`) für Kernvertrag
  - `packages/plugin-sdk` für Erweiterungspunkte, Registries und Namespace-Verträge
  - `packages/auth-runtime` für Runtime-Handler und `packages/iam-governance` für legal-/audit-nahe Fachanteile
  - `apps/sva-studio-react/src/routes/content/*` für Listen- und Editor-UI unter `/admin/content`
  - `apps/sva-studio-react/src/lib/iam-content-list-api.server.ts` als host-geführte Read-Model-Fassade für `GET /api/v1/iam/contents`, die ausschließlich aus der persistierten Projektion `iam.content_list_projection` liest und Mainserver-Typen bei Bedarf serverseitig in diese Projektion refresht
  - die interne Listenprojektion ist entlang ihrer Ownership in Modell, Repository, Source, Read, Authorization, List, Sync und Mutation getrennt; Repository-Details gliedern sich zusätzlich in Schema, Sync-State und statische SQL-Verträge, Source-Details in Loader, Binding und Mutationsquelle sowie Sync in Zustandsableitung und Worker. `iam-content-list-projection.server.ts` bleibt die schmale kompatible Exportfassade
  - der direkte Mutationspfad und die journalgebundene Reconciliation verwenden für Mainserver-Inhalte dieselbe Ableitung der Eingabe für externe Referenzen und Studio-Historie in `@sva/auth-runtime`. Der Host behält die Listenprojektion. Beide Aufrufer liefern die bereits geprüfte Provider-Identität und ihren gebundenen Mutationskontext.
  - nach einem bestätigten Mainserver-Schreibvorgang merkt der Host den Projektionsnachlauf im vorhandenen Journal vor. Der HTTP-Pfad wartet auf die lokale Vormerkung. Der bestehende Abgleich liest anschließend die betroffene Quell-ID. Bestätigte Löschungen korrigieren den lokalen Listenstand und sperren ältere Abgleichseiten über die vorhandene Generation.
  - die Fachlisten für Stellenanzeigen, Baustellen, Touren und statische Seiten erhalten ihre Daten und den Abgleichstatus aus der Host-Projektion über `GET /api/v1/iam/contents`. Studio prüft Tenant-Modul und Lesescope, dedupliziert, filtert und paginiert. Die Plugins gestalten ihre Fachansichten mit dem gelieferten Stand.
  - Read besitzt Visibility-SQL, Deduplizierung, Sortierung und Paging; Authorization besitzt Request-Aufbau, Typprüfung, Actor-Auflösung und Item-Access; List orchestriert Snapshot-Vorbereitung, Blocking-Entscheidung und Response-Aufbau
  - Modellentscheidungen bleiben I/O-frei, das Repository besitzt SQL- und Schema-Kompatibilität, die Source besitzt Mainserver-Page-/Detailzugriffe und Binding-Enrichment, Sync besitzt Generationen und Laufregistrierung, Mutation nutzt dieselbe Sync-Queue für gezielte Nachsynchronisation
  - die Mainserver-Projektionspersistenz ist account- und scope-isoliert: Snapshot, Deduplizierung und Sync-State werden über `instanceId`, `actorAccountId`, aktiven Organisationskontext und `contentType` getrennt geführt, damit keine Listenstände oder Fehlerzustände account-übergreifend wiederverwendet werden
  - die Source-Grenze prüft Credential-Readiness vor dem ersten Mainserver-Aufruf; der bestehende Sync-State drosselt dauerhafte Credential-Fehler pro Scope für 15 Minuten, ohne einen zweiten Scheduler oder Speicher einzuführen
  - `packages/plugin-news` für plugin-spezifische News-Ansichten auf Basis derselben Core-Content-API
  - `packages/plugin-surveys` für plugin-spezifische Survey-Ansichten mit zusätzlichem Moderations-, Ergebnis- und Historienzuschnitt auf Basis desselben hostgeführten Content-/Mainserver-Backbones
- Externe Mainserver-Anbindung:
  - `packages/sva-mainserver` (`server/config-store.ts`, `server/service.ts`, `server/service-internals/*`, `generated/*`)

### IAM-Server-Schnittmuster

- Fassade:
  - stabile Importpfade für Router, Tests und Runtime-Consumer liegen in den Zielpackages, insbesondere `@sva/auth-runtime`
- Fachmodul:
  - gruppiert Handler und fachnahe Hilfsbausteine pro Domäne
- Core:
  - enthält verbleibende, noch nicht vollständig zerlegte Kernlogik mit expliziter Ticket-Restschuld

### Verantwortungsgrenzen im IAM-Pfad

- Keycloak ist führend für Authentifizierung, Token-Claims und IdP-nahe Admin-Operationen.
- Postgres ist führend für Studio-verwaltete IAM-Fachdaten wie Accounts, tenantlokale Fachrollen, Gruppen, Permissions und Auditdaten.
- Der Keycloak-Rollenabgleich ist auf technische Sonderrollen begrenzt: `system_admin` im Tenant-Kontext und `instance_registry_admin` im Plattform-Kontext.
- `packages/instance-registry` stellt `system_admin` bei jedem Tenant-Provisioning unabhängig von einem optionalen Bootstrap-Benutzer sicher. `packages/auth-runtime` bindet Studio-verwaltete Realm-Rollen an die kanonische `instanceId`; eine ältere Bindung an den Realm-Namen darf nur bei exakt einwertigem Studio-Ownership- und `role_key`-Marker sowie einer eindeutigen Realm-Zuordnung in der Registry migriert werden. Fremde, mehrwertige oder unvollständig markierte Rollen werden auch bei konkurrierender Anlage nicht übernommen, sondern als Konflikt abgewiesen.
- `iam.instances` modelliert ausschließlich Tenant-Instanzen; der Root-Host ist ein separater Plattform-Scope.
- `iam.instances` fuehrt fuer jede tenantfaehige Instanz getrennte Auth-Vertraege fuer Login (`authClientId`) und Tenant-Administration (`tenantAdminClient`) als kanonische Registry-Basisdaten.
- Redis hält lediglich Permission-Snapshots zur Beschleunigung des Authorize-Pfads.
- `packages/auth-runtime` haelt zusaetzlich nur sehr kurzlebige In-Process-Caches fuer Session-Resolution und Account-Lifecycle-Pruefung, um wiederholte Authorize-Requests derselben Session ohne neuen Redis-/DB-Roundtrip abzufangen.
- Der SVA-Mainserver bleibt fachliche Source of Truth für alle Mainserver-basierten Content Items; Studio-IAM autorisiert ausschließlich typspezifische Actions und ersetzt keine fachlichen Mainserver-Felder durch lokale Ownership-, Lifecycle- oder Autorenwerte.
- Für `/admin/content` ist `GET /api/v1/iam/contents` die einzige führende Studio-Listenquelle; Mainserver-News, -Events, -POI, -GenericItems, -FAQ, -Cockpit-Cards, -FeaturedProjects und -Surveys werden serverseitig in das rekonstruierbare Read-Model `iam.content_list_projection` projiziert und nicht mehr browserseitig vollgescannt. GenericItem-Fachplugins deklarieren ihre exakte Discriminator-Zuständigkeit im Build-time-Registry-Snapshot; die Projektion persistiert je Mainserver-GenericItem genau den fachlichen Content-Type oder den generischen Fallback. Ein lokaler Content-Core oder eine External-Content-Reference ist keine Projektionsvoraussetzung.
- Surveys folgen denselben Boundary-Regeln wie News, Events und POI: pluginseitige Browser-UI, hostgeführte HTTP-Fassade, typed Adapter in `@sva/sva-mainserver` und kein direkter GraphQL- oder Secret-Zugriff aus dem Plugin.
- Survey-spezifische Snapshot-Drift wird innerhalb von `@sva/sva-mainserver` abgefangen: `SurveyPoll`-Reads bleiben snapshot-nah, während das Plugin weiterhin das stabile Studio-Modell inklusive `startAt`, `resultVisibility`, `showResultsInApp`, `privacyNotice` und `transparencyNotice` konsumiert.
- Fachmodule konsumieren zentrale IAM-Entscheidungen und duplizieren keine eigene Berechtigungsauflösung gegen IAM-Tabellen.
- `packages/iam-admin` hält zusätzlich die tenantseitige Governance-Trennung für Rollen und Permissions: Root-only-Rollen/-Permissions werden vor Admin-CRUD gefiltert oder abgewiesen, normale Tenant-Rollen werden DB-only gepflegt, während `system_admin` als geschützte technische Tenant-Sonderrolle in IAM und Keycloak erhalten bleibt.

### Fortschreibung 2026-05: Scoped Rollen-Permissions fuer Datensatzrechte

1. `packages/core`
   - erweitert den kanonischen IAM-Vertrag um `IamRolePermissionAssignmentScope = all|own|organization` sowie UI-Metadaten fuer scope-faehige Permissions.
   - trennt bewusst zwischen generischem `permission.scope` fuer bestehende ABAC-Faelle und dem neuen Assignment-Scope auf Rollen-Permission-Zuordnungen.
2. `packages/iam-admin`
   - liest und schreibt Rollen-Permission-Zuordnungen als `permissionAssignments[]` mit `accessScope`.
   - validiert serverseitig, dass nur explizit scope-faehige Datensatzrechte einen Assignment-Scope tragen.
3. `packages/auth-runtime`
   - erweitert die effektive Permission-Aufloesung und den Authorize-Pfad um `accessScope`.
   - verwendet fuer scope-faehige Datensatzentscheidungen kanonische Resource-Attribute wie `createdByAccountId` und `organizationId`.
   - normalisiert effektive Grants pro fachlichem Permission-Key auf den weitesten Scope, ohne Rollen-/Gruppen-Provenance zu verlieren.
4. `packages/data` und `packages/data-repositories`
   - versionieren `iam.role_permissions.access_scope` SQL-first als Teil des fuehrenden IAM-Schemas.
5. `apps/sva-studio-react`
   - erweitert die Rollen-Detailseite um Scope-Pflege pro Permission-Zuweisung.
   - zeigt in der Nutzeransicht die resultierenden effektiven Scopes read-only als Transparenzsignal.
   - materialisiert Mainserver-Read-Models mit getrennter externer DataProvider-/Credential-Identität und kanonischer IAM-Ownership.

### Fortschreibung 2026-05: Monitoring-Einstieg fuer IAM-Authorize-Performance

1. `@sva/iam-core`
   - definiert den gemeinsamen Ergebnis- und Report-Vertrag fuer GUI, API und persistierten Nachweis des Authorize-Performance-Laufs.
2. `packages/auth-runtime`
   - exponiert den geschuetzten Endpoint `GET|POST /api/v1/iam/authorize-performance` fuer `system_admin`.
   - misst den echten `POST /iam/authorize`-Pfad serverseitig mit der aktuellen Administrations-Session statt ueber Browser-Timing.
   - invalidiert im Szenario `recompute` nur den Snapshot des aktuellen Session-Actors und schreibt JSON-/Markdown-Nachweise unter `docs/reports/`.
   - nutzt im Hot-Path zusaetzlich kurzlebige In-Process-Caches fuer Session-Resolution und Account-Lifecycle (`TTL 500 ms`), nachdem der lokale Monitoring-Nachweis gezeigt hat, dass der vorherige Engpass nicht in der Policy-Auswertung, sondern in der vorgelagerten Auth-Middleware lag.
3. `packages/routing`
   - registriert den Lauf typsicher im zentralen Auth-/IAM-Router und haelt GET-/POST-Dispatch konsistent.
4. `apps/sva-studio-react`
   - rendert unter `/monitoring` den betrieblichen Einstieg fuer Plugin-Jobs und den GUI-gestuetzten Authorize-Benchmark.
   - trennt bewusst Monitoring-Operations von der IAM-Cockpit-Oberflaeche und zeigt nur sichere Ergebnisfelder, Kennzahlen und Report-Referenzen an.

### Fortschreibung 2026-06: IAM-Admin-Bausteine mit begrenztem Keycloak-Rollenabgleich

1. `@sva/core`
   - Definiert additive Verträge für `mappingStatus`, `editability`, objektbezogene Diagnosecodes, kanonische IAM-Rollen und getrennte technische `keycloakRoles`.
2. `packages/iam-admin/src/identity-provider-port.ts`
   - Kapselt Keycloak-nahe Listen-, Count-, Mutations- und explizite Role-Assignment-Operationen; Call-Sites dürfen tenantseitig nur technische Sonderrollen synchronisieren.
3. `packages/iam-admin/src/keycloak-admin-client`
   - Implementiert serverseitige Pagination/Count für Realm-Rollen und User sowie differenzierte Fehlerabbildung für Keycloak-Admin-Aufrufe.
4. `packages/iam-admin/src`
   - Trennt Platform-Admin-Client, Tenant-Admin-Client, DB-only-Rollen-CRUD, technische Keycloak-Sonderrollen-Synchronisation und Drift-/Diagnoseprojektion.
   - `role-governance.ts` definiert den technischen Keycloak-Schnitt (`system_admin`, `instance_registry_admin`); `reconcile-core.ts` steuert den Abgleich, während `reconcile-catalog.ts`, `reconcile-identity.ts`, `reconcile-database.ts`, `reconcile-import.ts`, `reconcile-persistence.ts` und `reconcile-report.ts` Katalog, Identity-Provider-Abgleich, Persistenz und Fehlerbericht trennen. Nur technische Sonderrollen werden repariert; nicht-technische Keycloak-Rollen erscheinen als Legacy-/Drift-Diagnose.
   - `user-projection.ts` hält `roles` IAM-kanonisch und reicht rohe Keycloak-Rollen separat als `keycloakRoles` durch.
5. `apps/sva-studio-react/src/routes/admin/users` und `apps/sva-studio-react/src/routes/admin/roles`
   - Rendern IAM-Rollen als fachliche Sicht sowie Keycloak-Rollen nur als technische Diagnose; blockierte oder read-only Aktionen bleiben sichtbar, aber deaktiviert.

### Fortschreibung 2026-04: Diagnosegrenzen im IAM-Pfad

- `packages/data-repositories` liefert tenant- und registrynahe Drift- und Fallback-Signale, insbesondere in der Host-Auflösung.
- `packages/auth-runtime`, `packages/iam-admin` und `packages/instance-registry` klassifizieren Session-, Actor-, Schema- und Keycloak-nahe Fehlerbilder entlang ihrer Ownership.
- `apps/sva-studio-react` transportiert heute bereits `requestId` und Safe-Details teilweise bis in den Browser, verwendet diese Informationen aber noch nicht durchgängig für classification-basierte UI-Zustände.
- Der aktuelle Zielkonflikt liegt damit nicht zwischen fehlenden Signalen und fehlender Observability, sondern zwischen vorhandenen Einzelsignalen und einem noch unvollständigen öffentlichen Diagnosevertrag.

### Fortschreibung 2026-04: Tenant-IAM-Operations im Instanz-Detail

1. `packages/core`
   - erweitert den Instanz-Detailvertrag um `tenantIamStatus` mit den Achsen `configuration`, `access`, `reconcile` und `overall`.
2. `packages/data-repositories`
   - liest letzte Access-Probe-Evidenz aus `iam.instance_audit_events` und Reconcile-Zusammenfassungen aus `iam.roles` plus `iam.activity_logs`.
3. `packages/instance-registry`
   - baut daraus den aggregierten Tenant-IAM-Betriebsstatus und bietet die Mutation `POST /api/v1/iam/instances/:instanceId/tenant-iam/access-probe`.
4. `packages/auth-runtime`
   - erzwingt für die Access-Probe und tenantlokale Reconcile-Pfade den Execution-Mode `tenant_admin` ohne Plattform-Fallback.
   - bewertet `/health/ready` fail-closed auch gegen den tenant-spezifischen Login-Vertrag aktiver Instanzen; fehlende Host-/Realm-/Client-Grunddaten oder unlesbare tenantgebundene Auth-Secrets blockieren Readiness.
5. `apps/sva-studio-react`
   - rendert auf `/admin/instances/$instanceId` einen kompakten Kopf mit getrenntem Lifecycle und Betriebszustand sowie direkt erreichbare Tabs `Betrieb`, `Doctor` und `Einstellungen`.
   - zeigt für neue Instanzen eine kompakte Fünferfolge mit genau einer aktuellen Hauptaktion; aktive, suspendierte und archivierte Bestandsinstanzen bleiben im Betrieb. Doctor-Maßnahmen nutzen denselben Handler und führen für Aktivierung zum geschützten Einrichtungsabschnitt zurück.
   - verbindet in `InstanceModulesWorkspace` Zuweisung, Aktivierung, Policy und vorhandene Plugin-Readiness pro Modul; Detailseite und `/admin/modules` nutzen dieselbe Oberfläche.
   - leitet dafür in der React-Schicht ein kanonisches Cockpit-Modell aus bestehenden Datenquellen wie `tenantIamStatus`, Keycloak-Preflight, Provisioning-Vorschau, letztem Run und Mutationsdiagnostik ab, ohne den Backend-Vertrag zu ändern.

### Ergänzung 2026-09: Servicegebundene Doctor-Evidenz

1. `packages/auth-runtime`
   - führt die Access-Probe ausschließlich mit der tenantgebundenen
     Tenant-IAM-Identität aus und klassifiziert eine mehrdeutige leere
     Clientsuche als `AUTH_CLIENT_VISIBILITY_UNCONFIRMED`.
   - gleicht den Tenant-IAM-Service-Account auf `view-clients` ohne
     `manage-clients` ab.
2. `packages/instance-registry`
   - ordnet Struktur-Snapshots dem Provisioner sowie Access- und
     Rollen-Reconcile-Evidenz dem Tenant IAM Service zu.
   - leitet `overall` ausschließlich aus den drei Fachachsen ab.
3. `packages/core`
   - veröffentlicht die logische `serviceIdentity` additiv im
     `IamTenantIamAxis`-Vertrag.
4. `apps/sva-studio-react`
   - zeigt im Doctor neben Quelle und Korrelation auch die für den Befund
     verwendete logische Serviceidentität an.
5. Öffentlicher Abfallkalender (`apps/public-waste-calendar-web`)

- eigenständige Vite/React-App für den öffentlichen Waste-Kalender außerhalb der Studio-Admin-Shell
- liefert im selben Build zusätzlich `embed.js` für direkte Einbettung ohne iframe: vorhandene Komponenten im offenen Shadow DOM, Regionsbindung über Containerattribute und API-Origin pro React-Root; der Standalone-Einstieg bleibt erhalten
- hält Resolver, Kalenderprojektion, Demo-Runtime, Cookie-Restore, PDF-/iCal-Links und Modal-Interaktion bewusst app-lokal
- verwendet für Web und PDF Punkt-Schlüssel und Platzhalter des gemeinsamen Übersetzers in `@sva/core`; deutsche PDF-Vorlagentexte liegen in `@sva/waste-management-contracts`. Die öffentliche Runtime wählt ergänzende PDF-Texte anhand der konfigurierten Instanz
- nutzt eine reduzierte UI aus `PublicWasteApp`, `PublicWasteSelectionForm`, `PublicWasteCalendarPanels` und `PublicWasteEventDialog`
- trennt in der vollständigen Standortansicht Kalender-/Dialog-Ownership vom konkreten Action-Hub; Reminder-Slot-Auswahl und lokaler Panel-/Formularzustand bleiben app-lokal, während Fraktionsfilter und PDF-Download weiterhin aus dem gemeinsamen Standortmodell gespeist werden
- kapselt servernahe Verträge in `src/lib/public-waste-*.ts` und nutzt dafür gemeinsame Waste-Verträge aus `@sva/waste-management-contracts` sowie generische Verträge aus `@sva/core` und `@sva/data-repositories`, ohne an die Studio-Admin-UI oder das Plugin-Routing zu koppeln
- besitzt zusätzlich eine eigene produktive Node-Runtime unter `src/server/**`, die das gebaute Frontend statisch ausliefert und die öffentlichen Read-Endpunkte `/api/public-waste/*` lokal bedient
- projiziert über `/api/public-waste/locations` aktive öffentlich auswählbare Abholorte mit vorhandenen IDs, Originalnamen und direkt nutzbarer `calendarQuery`; fehlende Regionen bleiben als `municipality: null` sichtbar, ohne Fallback oder Schreibzugriff
- hält die Kalender-Repository-Fassade stabil, trennt darunter aber parametrisierte SQL-/I/O-Ownership in `public-waste-calendar-loader.server.ts` von der I/O-freien Normalisierung in `public-waste-calendar-loader.projection.ts` und der Einsatz-Zusammenführung in `public-waste-calendar-loader.assignments.ts`; die zeilenförmigen internen Datenverträge bleiben app-lokal
- erweitert diese Runtime um den öffentlichen Reminder-Flow mit CTA im finalen Standortkontext, Formularabsendung, Double-Opt-In-Bestätigung und Abmeldeseiten unter derselben App-URL
- liest die vom Studio projizierte Reminder-Konfiguration und denselben Abmelde-Signierschlüssel pro relevanter Anfrage aus `public.waste_settings` der tenantgebundenen Waste-Datenbank; die öffentliche API gibt den Schlüssel nicht aus
- persistiert Pending- und aktive Reminder-Abos sowie DOI-Aufträge über gemeinsame Waste-Repositories, ohne selbst technische Mail-Credentials zu kennen
- wird betrieblich über ein dediziertes Image und getrennte Portainer-Stacks für Prignitz (`web-waste-calendar`) sowie Frankfurt (Oder) (`web-waste-calendar-frankfurt-oder`) ausgerollt. Ein separater Git-Tag-Releasepfad `waste-web-vX.Y.Z` baut das Image einmal und aktualisiert beide Stacks über getrennte GitHub-Environments, ohne den normalen Studio-Releasevertrag mitzubenutzen
- liest explizite Tour-Einsätze mit mehreren Abholorten direkt aus der Waste-Fachdatenbank, löst übergeordnete Abholorte hierarchisch auf und übernimmt Fraktionen ausschließlich aus der normalen Tourzuordnung
- verwendet tenantgenau die abgeleitete Public-Rolle mit Leserechten und eng begrenzten Schreibrechten auf Reminder-, Double-Opt-In-, Abmelde- und Outbox-Tabellen

17. Waste-Reminder-Operationspfad (`apps/sva-studio-react` + `packages/waste-management-runtime`)

- erweitert die bestehende Waste-Operations-Runtime um zwei technische Jobs für die Materialisierung gebündelter Erinnerungen und die Verarbeitung fälliger Outbox-Aufträge. Fraktion und Slot bleiben als fachliche Mitglieder im Auftrag erhalten. Der Dispatcher verarbeitet beide gespeicherten Auftragsformen
- nutzt dafür die führende Waste-Fachkonfiguration aus dem `output`-Tab, die fraktionsbezogenen Reminder-Slots aus den Abfallarten und die zentrale Schnittstelle `mail_transport`
- normalisiert die öffentliche Reminder-Konfiguration in `@sva/core` über kleine feldgruppenspezifische Reader für Pflichtwerte, URLs, Pfade, Adressen und optionale Texte; der öffentliche Objektvertrag und seine Feldreihenfolge bleiben dabei unverändert
- hält den Mailversand selbst adapterbasiert; Studio erzeugt und leased nur transportagnostische `MailDispatchPayload`s und kann damit an eine separate Mail-App oder einen äquivalenten Runtime-Adapter angeschlossen werden
- stellt den signierten `v1`-Abmeldetokenvertrag zentral über `@sva/waste-management-contracts/unsubscribe-token` bereit; Studio erzeugt und Public-Waste liest sowie verifiziert denselben Vertrag ohne direkte App-zu-App-Abhängigkeit oder Installation der Job-Runtime
- sucht im geschützten Monitoring-POST ausschließlich aktive Abos der authentifizierten Instanz nach dem normalisierten Adresshash und liefert maskierte Treffer

### Foundation-Governance über Bausteingrenzen

- `docs/development/studio-foundations-governance.md` definiert den verbindlichen Standardpfad für Formular- und Frontend-Test-Foundations über Host, Plugins, `@sva/studio-ui-react` und `tooling/testing`.
- `docs/development/studio-form-migrationsinventur.md` bleibt das Pflichtartefakt für Legacy-Ausnahmen, Migrationsreihenfolge und betroffene Host-/Plugin-Flows.
- Die zugehörigen Architekturentscheidungen liegen in `docs/adr/ADR-043-formular-foundation-mit-react-hook-form-und-zodresolver.md` und `docs/adr/ADR-044-frontend-test-foundation-mit-msw-und-selektivem-fast-check.md`.

### Fortschreibung 2026-04: Instanz-Modulaktivierung

1. `packages/core`
   - erweitert Instanz-Read-Modelle um `assignedModules` und einen Modul-IAM-Befund.
2. `packages/data` und `packages/data-repositories`
   - persistieren die kanonische Instanz-Modul-Zuordnung in `iam.instance_modules`.
3. `packages/plugin-sdk`
   - definiert den deklarativen Modul-IAM-Vertrag pro Plugin.
4. `packages/instance-registry`
   - ist führender Fachbaustein für `assignModule`, `revokeModule` und `seedIamBaseline`.
   - hält Zuweisung und Entzug im Modul-Mutationsservice; ein internes Sync-Modul bündelt Bootstrap, geschützte System-Admin-Rechte und IAM-Baseline. Die bisherigen Service-Exporte bleiben am bestehenden Importpfad.
5. `packages/auth-runtime`
   - reichert `/auth/me` für Instanz-Sessions mit `assignedModules` an.
6. `packages/routing` und `apps/sva-studio-react`
   - sperren Plugin-Routen und Plugin-Navigation fail-closed gegen den aktiven Modulsatz der Instanz.

### Abhängigkeiten (vereinfacht)

- App -> `@sva/core`, `@sva/routing`, `@sva/auth-runtime`, `@sva/plugin-sdk`, `@sva/studio-ui-react`, `@sva/sva-mainserver`, `@sva/plugin-categories`, `@sva/plugin-news`, `@sva/plugin-events`, `@sva/plugin-poi`
- `@sva/plugin-tours` liefert Tenant-Ansichten für Liste, Detail, Entwurfsanlage und Bestandsbearbeitung. Das Modul verwendet dieselben SDK- und Studio-UI-Bausteine wie Orte und bezieht Touren über die Host-Fassade `/api/v1/mainserver/tours`.
- `@sva/routing` -> `@sva/auth-runtime`, `@sva/core`, `@sva/plugin-sdk`, `@sva/server-runtime`
- `@sva/auth-runtime` -> `@sva/iam-core`, `@sva/iam-admin`, `@sva/iam-governance`, `@sva/instance-registry`, `@sva/data-repositories`, `@sva/server-runtime`, `@sva/waste-management-runtime` für die Host-Bindung der Waste-Handler
- `@sva/auth-runtime` -> `@sva/studio-module-iam` für den kanonischen Modul-IAM-Katalog
- `@sva/sva-mainserver` -> `@sva/auth-runtime`, `@sva/data-repositories`, `@sva/server-runtime`
- `@sva/plugin-sdk` -> `@sva/core`
- `@sva/waste-management-contracts` -> `@sva/core`, `@sva/plugin-sdk`; `@sva/data-repositories`, `@sva/iam-governance` und `@sva/instance-registry` beziehen ihre Waste-Fachverträge direkt daraus
- `@sva/plugin-sdk` definiert zusätzlich den fail-closed `contentHistory`-Contribution-Vertrag und den gemeinsamen History-Read-Client; `@sva/studio-ui-react` stellt dafür die schreibgeschützte, barrierefreie Darstellung bereit
- `@sva/studio-module-iam` -> keine React-, Host- oder Plugin-UI-Abhängigkeiten; nur Vertragsdaten und kleine Helper
- `@sva/server-runtime` -> `@sva/core`, `@sva/monitoring-client`; die allgemeine Schnittstellenauflösung bleibt hier, Waste-Datenquellen und Tenant-Datenbanknamen liegen in `@sva/waste-management-runtime/repositories`
- `@sva/waste-management-runtime` -> `@sva/data-repositories`, `@sva/server-runtime`, `@sva/waste-management-contracts` für Waste-Handler, Fachpersistenz und Datenquellenauflösung
- Die SQL-Statements für `iam.instance_waste_data_sources` gehören zur Waste-Runtime; `@sva/auth-runtime` hält die IAM-Poolwahl und die instanzgebundene Transaktion für Registry und Studio-Readiness.
- `@sva/plugin-*` -> `@sva/plugin-sdk`, optional `@sva/studio-ui-react` für Custom-Views (kein Direktimport aus `@sva/core` oder App-internen Komponenten)
- `@sva/plugin-waste-management` -> `@sva/plugin-sdk`, `@sva/studio-ui-react`, `@sva/waste-management-contracts/job-definitions`; der getrennte Server-Entry bindet `@sva/waste-management-runtime/server` und `@sva/auth-runtime/plugin-server-host` an die deklarativen `/api/v1/waste-management/*`-Routen
- `@sva/plugin-categories`, `@sva/plugin-news`, `@sva/plugin-events` und `@sva/plugin-poi` bleiben absichtlich auf SDK, Studio-UI und Peer Dependencies beschränkt; API-Aufrufe laufen über öffentliche Host-Fassaden statt über App-Module
- `@sva/monitoring-client` -> OTEL Libraries, `@sva/server-runtime` Context API
- `@sva/core` -> `@sva/iam-core` fuer verbliebene gemeinsame IAM-Vertragstypen waehrend der Hard-Cut-Migration
- `apps/sva-studio-react` -> Zielpackages über Server-Funktionen für Inhaltsliste, Detail, Historie und Statuswechsel
- `apps/sva-studio-react` -> `@sva/waste-management-runtime/server` für Waste-Jobs sowie `@sva/waste-management-contracts/unsubscribe-token` für signierte Abmeldetoken
- `apps/public-waste-calendar-web` -> `@sva/core` für generische Verträge, `@sva/waste-management-contracts` für Waste-Fachverträge und `@sva/data-repositories`; die App hält ihren öffentlichen UI- und Node-Laufzeitpfad lokal und lädt für Tokenoperationen weder die hostseitige Waste-Job-Runtime noch den browserseitigen Waste-Plugin-/UI-Abhängigkeitsbaum
- `apps/*` -> keine direkten Quellimporte aus anderen Anwendungen; gemeinsame Verträge werden über owning Workspace-Packages konsumiert

### Schichtregel für Plugins

Erlaubte Richtung für Host-APIs in Plugin-Code:

```mermaid
flowchart LR
  C[@sva/core] --> S[@sva/plugin-sdk]
  S --> P[@sva/plugin-*]
  U[@sva/studio-ui-react] --> P
```

Nicht erlaubt: `@sva/plugin-*` -> `@sva/core`
Nicht erlaubt: `@sva/plugin-*` -> `apps/sva-studio-react/src/**`

### Erweiterung 2026-04 bis 2026-06: Plugin-SDK-Vertrag v1 und Workspace-Plugins

1. `packages/plugin-sdk/src/plugins.ts`
   - definiert `PluginDefinition` und Merge-Helfer für Plugin-Routen, Navigation, Content-Typen, Admin-Ressourcen und Übersetzungen
   - klassifiziert Content-History als hostgeführt, fachgeführt oder explizit nicht erforderlich und blockiert bearbeitbare Contributions ohne hostgeführtes Binding vor der Registry-Veröffentlichung
2. `apps/sva-studio-react/plugin-catalog.json` und `apps/sva-studio-react/src/lib/plugins.ts`
   - registrieren `pluginCategories`, `pluginNews`, `pluginEvents`, `pluginPoi` und `pluginWasteManagement` statisch im Host und materialisieren daraus Route-, Navigations-, Admin-Ressourcen-, Audit- und i18n-Metadaten
   - laden für Server-Dispatch, Aktivierungsbootstrap und Jobs den gemeinsamen
     Descriptor-Katalog über `plugin-catalog.server.ts`; Browser-Views werden
     erst im Client über validierte Route-IDs gebunden
3. `packages/auth-runtime/src/iam-contents/content-type-registry.ts`
   - erweitert den generischen Content-Write-Pfad um contentType-spezifische Payload-Validierung und Sanitisierung
4. `packages/plugin-categories/src/*`, `packages/plugin-news/src/*`, `packages/plugin-events/src/*`, `packages/plugin-poi/src/*`
   - kapseln fachliche Listen- und Editorflächen unter der SDK-Boundary
   - `plugin-categories` stellt eine freie Fachroute unter `/categories` als redaktionelles Begleitmodul für Mainserver-Kategorien bereit
   - `plugin-news`, `plugin-events` und `plugin-poi` registrieren `adminResources` mit `resourceId` `news.content`, `events.content` und `poi.content`, jeweils auf Basis der Host-Views `content`, `contentCreate` und `contentDetail`
   - liefern über `contentUi` optionale Bindings für `list`, `detail` und `editor`; Events und POI nutzen dabei dieselbe feste Tab-Struktur `Basis` / `Inhalt` / `Einstellungen` / `Historie` wie News, während Route, Guard, Shell und Persistenz host-owned bleiben
   - halten die Event-Formularserialisierung als frameworkfreie, paketinterne Fachlogik getrennt von den React-Tabs; redaktionelle, Datums-, Adress- und Medienwerte werden ohne neue Shared-API in den bestehenden Mainserver-Input assembliert
   - der Events-Detail-Editor hält Laden und Rechte, Medienauswahl, Validierung und Speichern sowie die Tab-Darstellung in paketinternen Modulen; `EventsDetailPage` bindet diese Pfade zusammen, ohne den Host-Vertrag zu ändern
   - beziehen gemeinsame Standard-Metadaten, Mainserver-CRUD-Basis und kleine Hilfsfunktionen aus `@sva/plugin-sdk`, ohne einander zu importieren
   - schreiben ihre Fachdaten über hostgeführte Fassaden; Legacy-`payload` bleibt nur dort Lesefallback, wo die jeweilige Fassade ihn noch toleriert

### Erweiterung 2026-04: Namespacete Plugin-Identität über Build-time-Registries

1. `packages/plugin-sdk/src/plugins.ts` + `packages/plugin-sdk/src/plugin-identifiers.ts`
   - definieren die technische Plugin-Identität über `PluginDefinition.id` als führenden Namespace und validieren plugin-beigestellte `contentType`s, Admin-Ressourcen, Audit-Event-Typen und Permissions gegen `<pluginId>.<name>`
   - halten `createPluginRegistry` und `createPluginActionRegistry` als stabile öffentliche Fassaden; der mengenbasierte Vergleich verknüpfter Access-Anforderungen und die deterministisch geordneten Action-Validierungsphasen liegen frameworkfrei und intern unter `src/plugin-platform/`
   - bewahren dabei Fehlercodes, Fail-fast-Priorität, reservierte Namespaces, Alias-Auflösung und alle Resource-Capability-Felder als unveränderten Sicherheitsvertrag
2. `packages/plugin-sdk/src/build-time-registry.ts`
   - verdichtet Plugins, hosteigene Admin-Ressourcen, plugin-spezifische Permissions und Audit-Event-Definitionen phasenweise in einen gemeinsamen Registry-Snapshot für Host und Routing
   - hält die bestehende `BuildTimeRegistry`-API stabil; interne Phasen ordnen Preflight, Content, Admin, Audit, Permissions, Routing und Publish
   - validiert spezialisierte `contentUi.contentType`-Referenzen gegen den zusammengeführten Content-Type-Snapshot fail-fast vor der Veröffentlichung
3. `packages/routing/src/app.routes.shared.ts`

### Fortschreibung 2026-05: Zielbausteine der Plugin-Plattform v2

1. `@sva/plugin-sdk`
   - bleibt die öffentliche Authoring-Boundary für generische Contribution-Typen, Host-Client-Fassaden und pluginseitige React-Hilfen
   - ist nicht der Zielort für Manifest-Speicherung, Aktivierungskatalog oder app-spezifische Loader-Entscheidungen
2. `plugin-manifest` (Zielbaustein)
   - beschreibt veröffentlichte Plugins serialisierbar mit Identität, Version, Kompatibilität, Capabilities und Entry-Points
3. `plugin-catalog` (Zielbaustein)
   - verwaltet lokale und installierte Plugins als aktivierbare Host-Bestandteile mit Status `aktiv`, `deaktiviert` oder `inkompatibel`
4. `plugin-loader` (Zielbaustein)
   - normalisiert lokale Source-Plugins und installierte Distributions-Plugins auf denselben validierten Host-Snapshot
5. `plugin-runtime` (Zielbaustein)
   - stellt host-owned Execution-Contexts für pluginseitige Request-, Job- und Integrationsbeiträge bereit
   - kapselt Authentifizierung, Instanzauflösung, Guarding, Audit, Secret-Auflösung, Fehlervertrag und Orchestrierung außerhalb des Plugin-Codes
   - materialisiert deklarative Admin-Ressourcen unter `/admin/<resource>`; für News, Events und POI entstehen host-owned CRUD-Pfade unter `/admin/news`, `/admin/events` und `/admin/poi`
   - verwendet spezialisierte `contentUi`-Bindings nur innerhalb der vorgesehenen Host-Region und hält Legacy-Aliase wie `/content*` nur noch für die generische Inhaltsverwaltung
6. `packages/auth-runtime/src/iam-contents/content-type-registry.ts`
   - führt `news.article` als kanonischen plugin-beigestellten `contentType` im serverseitigen Validierungsvertrag

### Erweiterung 2026-04: Plugin-spezifische IAM-Rechte

1. `packages/plugin-sdk/src/plugins.ts`
   - ergänzt `PluginDefinition.permissions` und `definePluginPermissions()` als generischen SDK-Vertrag für plugin-deklarierte Rechtefamilien
   - weist `content.*`-Guards, fremde Plugin-Namespaces, reservierte Namespaces, Duplikate und nicht registrierte Permission-Referenzen fail-fast ab
2. `packages/plugin-news`, `packages/plugin-events`, `packages/plugin-poi`
   - deklarieren eigene Rechtefamilien `news.*`, `events.*` und `poi.*`
   - nutzen diese Rechte für Actions, Routen und Navigation ohne produktiven `content.*`-Fallback
3. `packages/data-repositories/src/iam/seed-plan.ts`
   - seeded plugin-spezifische Permissions als normale IAM-Permissions mit `resourceType` `news`, `events` oder `poi`
   - weist Personas Rechte namespace-isoliert zu, sodass ein News-Recht keine Events- oder POI-Freigabe impliziert
4. `apps/sva-studio-react/src/routes/admin/roles`
   - zeigt Plugin-Permissions in der Rollenverwaltung als fachliche Ressourcengruppen und speichert sie über den bestehenden Rollen-Permission-Vertrag

### Erweiterung 2026-05: Gemeinsame Runtime-Vertragsquelle für Modul-IAM

1. `packages/studio-module-iam/src`
   - veröffentlicht den kanonischen Modul-IAM-Katalog für `news`, `events`, `poi` und hosteigene Module wie `media`
   - kapselt Namespace-, Ownership-, Permission- und Systemrollen-Metadaten in einer runtime-sicheren Vertragsform
2. `packages/plugin-news/src/plugin.tsx`, `packages/plugin-events/src/plugin.tsx`, `packages/plugin-poi/src/plugin.tsx`
   - leiten ihre `moduleIam`-Deklarationen aus derselben Vertragsfamilie ab, behalten aber den schmalen Plugin-Vertrag ohne zusätzliche Runtime-Metadaten
3. `apps/sva-studio-react/src/lib/plugins.ts`
   - projiziert die verfügbaren Pluginmodule für die Modulverwaltung aus den IAM-Verträgen des validierten Plugin-Snapshots und ergänzt nur echte Hostmodule wie `media` aus `@sva/studio-module-iam`; entfernte oder abgewiesene Plugins sind nicht neu zuweisbar
   - kennzeichnet gespeicherte Zuweisungen ohne aktuellen Vertrag in der Modulverwaltung als nicht verfügbar
4. `packages/auth-runtime/src/iam-instance-registry/repository.ts`
   - nutzt denselben Katalog für Runtime- und Provisioning-Wiring statt lokaler manueller Modul-Maps

### Erweiterung 2026-04: Host-seitige Plugin-Guardrails

1. `packages/plugin-sdk/src/guardrails.ts`
   - definiert deterministische Guardrail-Fehlercodes für Routing-, Autorisierungs-, Audit-, Persistenz- und Dynamic-Registration-Bypässe
2. `packages/plugin-sdk/src/plugins.ts`
   - validiert Plugin-Contributions gegen Runtime-Allowlists, bevor der Build-time-Registry-Snapshot veröffentlicht wird
3. `packages/routing/src/app.routes.shared.ts`
   - materialisiert Plugin-Routen nur unter `/plugins/<pluginNamespace>` und bricht unbekannte Plugin-Guards fail-fast ab
4. Standardisierte Content-Plugins dürfen ihre CRUD-Hauptrouten nicht mehr parallel unter `/plugins/<pluginNamespace>` veröffentlichen; Versuche auf `/plugins/<namespace>`, `/plugins/<namespace>/new` oder `/plugins/<namespace>/$id` werden fail-fast als Bypass des Host-Pfads abgewiesen
5. Plugin-UI-Komponenten bleiben erlaubt, solange Route, Guard, Search-Parameter, Persistenz und Audit-Pfad host-owned bleiben

### Schichtdefinition `scope:integration`

- Zweck: `scope:integration` kapselt serverseitige Downstream-Integrationen, die weder Auth-Runtime noch Persistenzlogik besitzen.
- Erlaubte Abhängigkeiten: `scope:integration` darf auf `scope:auth-runtime`, `scope:data-repositories`, `scope:server-runtime` und `scope:core` zugreifen.
- Nicht erlaubt: Fach- oder UI-Code darf nicht direkt OAuth2-/GraphQL-Clients, Secret-Lookups oder Datenbankzugriffe in Integrationspaketen umgehen.
- Referenzpaket: `packages/sva-mainserver` nutzt `@sva/auth-runtime/server` für per-User-Credentials, `@sva/data-repositories/server` für instanzgebundene Endpunktkonfiguration und `@sva/server-runtime` für Logging/OTEL.
- Zielgrenze: Integrationspakete exportieren client-sichere Typen getrennt von serverseitigen Runtime-Adaptern.

### Boundary Core vs. Framework Binding

- Framework-agnostisch:
  - `packages/core`, `packages/plugin-sdk`, client-sichere Teile von `packages/data-client`
- Framework-/Runtime-gebunden:
  - `apps/sva-studio-react`, TanStack-Route-Definitionen, Auth-Handler fuer Start
  - `apps/sva-studio-react/src/server.ts` kapselt Auth-Dispatch, Request-Kontext und env-gesteuerte Server-Entry-Diagnostik vor der Delegation an TanStack Start
  - `.output/server/index.mjs` plus `.output/server/chunks/build/server.mjs` bilden den verbindlichen Runtime-Output fuer Build-, Verify- und Release-Gates
  - `ThemeProvider` löst im App-Layer das aktive Shell-Theme aus `instanceId` auf und kombiniert es mit einem separaten Light-/Dark-Mode
  - Mainserver-Aufrufe werden in TanStack-Start-Server-Funktionen gekapselt; rohe OAuth- oder GraphQL-Aufrufe bleiben außerhalb des Browser-Bundles
  - der Host pflegt organisationsgebundene Mainserver-Credentials nur read-safe über den IAM-Organisationsvertrag; das Secret bleibt write-only und verlässt den Server nie

Referenzen:

- `packages/core/src/routing/registry.ts`
- `packages/routing/src/index.ts`
- `packages/auth-runtime/src/index.server.ts`
- `packages/auth-runtime/src/audit-db-sink.server.ts`
- `packages/iam-admin/src/organization-mainserver-credentials.ts`
  - hält den dedizierten organisationsgebundenen Credential-Speicher inklusive AAD-Bildung, write-only Secret-Update und read-safe Zustandsprojektion
- `packages/auth-runtime/src/mainserver-credentials.server.ts`
  - liest und kanonisiert persönliche Keycloak-Attribute `mainserverUserApplicationId` und `mainserverUserApplicationSecret`; dieser Pfad bleibt persönlicher Fallback statt globalem Primärmodell
- `packages/data/migrations/0048_iam_organization_mainserver_credentials.sql`
  - versioniert den organisationsgebundenen Mainserver-Credential-Speicher im IAM-Schema
- `packages/server-runtime/src/index.ts`
- `packages/data/migrations/0001_iam_core.sql` (historischer Migrationsort)
- `packages/data/migrations/0013_iam_instance_integrations.sql` (historischer Migrationsort)
- `packages/data-repositories/src/integrations/instance-integrations.server.ts`
  - hält den öffentlichen Server-Einstieg für Instanz-Integrationen und die gecachten Loader; nach dem Speichern werden alle Loader invalidiert
- `packages/data-repositories/src/integrations/instance-integrations.db.ts`
  - kapselt Pool, tenantgebundene Transaktion und SQL-Executor für diese Integrationen; der Server-Reset schließt die Pools
- `packages/sva-mainserver/src/server/service.ts`
- `docs/architecture/iam-service-architektur.md`
- `apps/sva-studio-react/src/components/Header.tsx`
- `apps/sva-studio-react/src/components/Sidebar.tsx`
  - materialisiert `Inhalte` als hostgeführte Navigationsgruppe aus den registrierten, im aktiven Modul- und Berechtigungskontext lesbaren Studio-Inhaltstypen
  - führt `Alle` und die typspezifischen Unterpunkte auf dieselbe kanonische Route `/admin/content`; der ausgewählte Typ bleibt ein normalisierter Search-Parameter statt einer parallelen Fachlistenroute
- `apps/sva-studio-react/src/components/AppShell.tsx`
- `apps/sva-studio-react/src/providers/theme-provider.tsx`
- `apps/sva-studio-react/src/lib/theme.ts`
- `apps/sva-studio-react/src/lib/sva-mainserver.server.ts`

### Erweiterung 2026-03: Account- und User-Management-UI

Neu hinzugekommene Bausteine im Change `add-account-user-management-ui`:

1. `apps/sva-studio-react/src/routes/account/-account-profile-page.tsx`
   - Self-Service-Profilseite (`/account`) mit Validierung, Error-Summary, tenantlokaler Profilpflege und einer kleinen Studio-owned Rückkehrmeldung nach delegierten Keycloak-Credential-Flows.
   - Die co-located Bausteine `-account-profile-model.ts`, `-use-account-profile.ts`, `-account-profile-summary.tsx` und `-account-profile-form.tsx` trennen framework-unabhängige Formularregeln, asynchronen Seitenzustand und zugängliche Darstellung, ohne den IAM- oder Credential-Self-Service-Vertrag zu verändern.
2. `apps/sva-studio-react/src/components/Header.tsx` und `apps/sva-studio-react/src/lib/auth-navigation.ts`
   - Das Kontomenü startet derzeit nur die Passwort-Änderung über den kanonischen Pfad `/auth/account-action?action=update-password&returnTo=/account`; die E-Mail-Änderung bleibt bis zur serverseitigen Keycloak-Freischaltung ausgeblendet, statt eigene Formularlogik im Browser aufzubauen.
3. `apps/sva-studio-react/src/routes/admin/users/*`
   - Admin-User-Liste (`/admin/users`) und User-Detailansicht (`/admin/users/$userId`) inklusive Rollen- und Statusverwaltung; Profiländerungen aus `/account` werden bei erneuter Datenladung bzw. In-App-Invalidierung sichtbar.
4. `apps/sva-studio-react/src/routes/admin/roles/-roles-page.tsx`
   - Rollenverwaltung (`/admin/roles`) mit System-/Custom-Rollen und erweiterbarer Berechtigungsmatrix.
5. `apps/sva-studio-react/src/hooks/use-users.ts`, `use-user.ts`, `use-roles.ts`
   - Frontend-Datenzugriff auf IAM-v1-Endpunkte mit Fehler-/403-Behandlung.
6. `packages/routing/src/account-ui.routes.ts`, `packages/auth-runtime/src/auth-route-handlers.ts`
   - Zentrale Guard- und Runtime-Konfiguration für `/account`, `/admin/users`, `/admin/users/$userId`, `/admin/roles` sowie den serverseitigen Keycloak-AIA-Einstieg `/auth/account-action`.
   - Der Auth-Route-Entrypoint behält die sieben Handler-Exporte und die OTEL-Initialisierung beim Import. Interne `auth-route-*`-Module trennen Login/Account-Action, Callback, `/auth/me`, Logout und gemeinsame Response-/Cookie-/State-Hilfen; `auth-server/*` bleibt für OIDC- und Session-Operationen zuständig.

Im Self-Service-Profilpfad hält `packages/auth-runtime/src/iam-account-management/profile-handlers.ts` die HTTP-Orchestrierung. `profile-request-context.ts` prüft Feature, Actor, CSRF und Rate Limit; `profile-update-flow.ts` synchronisiert Keycloak und kompensiert bei lokalen Fehlern; `profile-errors.ts` bildet die bestehenden Fehlerantworten ab. `packages/iam-admin/src/profile-commands.ts` besitzt weiterhin die tenantgebundene Persistenz, während `profile-session-seed.ts` die Sessiondaten für Seed und Reparatur normalisiert.

### Erweiterung 2026-03: Keycloak-Rollen-Katalog-Sync

Neu hinzugekommene Bausteine im Change `add-keycloak-role-catalog-sync`:

1. `packages/iam-admin/src`
   - Fassade für Users, Rollen, Profile und Plattform-Entry-Points; Kernlogik liegt in `core.ts`.
2. `packages/iam-admin/src/identity-provider-port.ts`
   - Erweitert die IdP-Abstraktion um Role-Catalog-Operationen (`list`, `get`, `create`, `update`, `delete`).
3. `packages/iam-admin/src/keycloak-admin-client.ts` + `packages/iam-admin/src/keycloak-admin-client/*`
   - Fassade und Teilmodule für Konfiguration, Fehlertypen, Modelle und Keycloak-Adapter-Core.
4. `packages/data/migrations/0007_iam_role_catalog_sync.sql` (historischer Migrationsort)
   - Erweitert `iam.roles` um Mapping- und Sync-Felder (`role_key`, `external_role_name`, `sync_state`, `last_synced_at`, `last_error_code`).
5. `apps/sva-studio-react/src/routes/admin/roles/-roles-page.tsx`
   - Zeigt Sync-Status, Retry-Aktion und manuelles Reconcile für `system_admin`.

### Erweiterung 2026-03: Organisationsverwaltung und Org-Kontext

Neu hinzugekommene Bausteine im Change `add-iam-organization-management-hierarchy`:

1. `packages/data/migrations/0009_iam_organization_management.sql` (historischer Migrationsort)
   - Erweitert `iam.organizations` und `iam.account_organizations` um Hierarchie-, Typ-, Policy- und Kontextfelder.
2. `packages/iam-admin/src/organizations`
   - Fassade und Fachbausteine für Organisationsliste, Detailpflege, Memberships und sessionbasierten Org-Kontext.
3. `packages/core/src/iam/account-management-contract.ts`
   - Typisierte Contracts für Organisations-Read-Models, Membership-Metadaten und `GET/PUT /api/v1/iam/me/context`.
4. `packages/routing/src/account-ui.routes.ts`
   - Guarded Routing für `/admin/organizations` und den clientseitigen Zugriff auf den Org-Kontextpfad.
5. `apps/sva-studio-react/src/routes/admin/organizations/*`
   - Organisationsverwaltung mit Liste, Filtern, Detailbearbeitung und Membership-Verwaltung.
6. `apps/sva-studio-react/src/components/OrganizationContextSwitcher.tsx`
   - Shell-Baustein für den Wechsel des aktiven Organisationskontexts bei Multi-Org-Accounts.

### Ergänzung 2026-03: Strukturierte Permissions und Hierarchie-Vererbung

1. `packages/data/migrations/0010_iam_structured_permissions.sql` (historischer Migrationsort)
   - Erweiterte historisch `iam.permissions` um strukturierte Felder; das aktuelle Zielmodell nutzt `action`, `resource_type`, `resource_id` und `scope` ohne fachliches `effect`.
2. `packages/data/seeds/0001_iam_personas.sql` (historischer Seed-Ort)
   - Seedet Basis-Permissions rückwärtskompatibel sowohl mit `permission_key` als auch mit strukturierten Feldern.
3. `packages/iam-core/src/authorization-engine.ts`
   - Wertet Allow-Grants, Resource-Spezifität, Org-Hierarchie und Scope-Daten deterministisch in einer festen Prioritätsreihenfolge aus.
4. `packages/iam-core/src/authorization-contract.ts`
   - Hält Authorize-Verträge, Reason Codes und Permission-Typen.
5. `packages/auth-runtime/src/iam-authorization/permission-store.ts`
   - Hält Runtime-nahe Snapshot-, Redis- und DB-Recompute-Infrastruktur.

### Ergänzung 2026-03: IAM-Transparenz-UI

1. `apps/sva-studio-react/src/routes/admin/-iam-page.tsx` und benachbarte `-iam-page-*`-Module
   - URL-gesteuertes Transparenz-Cockpit mit zentraler Tab-Navigation und getrennten Panels für Rechte, Governance, DSR und Löschregeln.
2. `apps/sva-studio-react/src/routes/account/-account-privacy-page.tsx`
   - Self-Service-Datenschutzansicht unter `/account/privacy` ohne eigenen Sidebar-Eintrag.
3. `packages/core/src/iam/transparency-contract.ts`
   - Getypte Read-Modelle für Governance-Feed, DSR-Feed, Self-Service-Übersicht und User-Timeline.
4. `packages/iam-governance/src/read-models.ts`, `packages/iam-governance/src/data-subject-rights/read-models.ts`, `packages/iam-admin/src/user-timeline-query.ts`
   - Serverseitige Normalisierung der Transparenzdaten statt Roh-JSON aus Einzeltabellen.

### Ergänzung 2026-05: Tenant-Löschregeln und Account-Lifecycle

1. `packages/data/migrations/0043_iam_tenant_account_deletion_rules.sql`
   - Führt tenantbezogene Löschregeln, Self-Service-Inhaltspräferenzen sowie Lifecycle-Felder für Accounts und Contents ein.
2. `packages/iam-governance/src/deletion-rules-read-models.*`
   - Leiten wirksame Tenant-Regeln und Self-Service-Overviews aus Baseline-Defaults, Tenant-Konfiguration und dem letzten `login`-Event aus `iam.activity_logs` ab.
3. `packages/iam-governance/src/deletion-rules-maintenance.ts`
   - Bewertet tenantweit den Login-basierten Inaktivitäts-Lifecycle und spiegelt Owner-Stufen optional referenzwahrend auf `iam.contents`.
4. `packages/auth-runtime/src/iam-deletion-rules/core.ts`
   - Stellt tenantgebundene Runtime-Endpunkte für Admin-Read/Write, Self-Service-Read und Self-Service-Inhaltspräferenzen bereit.
5. `apps/sva-studio-react/src/routes/admin/-iam-page.tsx` und `apps/sva-studio-react/src/routes/account/-account-privacy-page.tsx`
   - Erweitern das IAM-Transparenz-Cockpit um den Tab `deletion-rules` und das Datenschutz-Cockpit um eine tenantgebundene Konten-Löschregeln-Box.

### Historische Ergänzung 2026-03: Direkte Nutzerrechte in der Benutzerverwaltung

1. `packages/data/migrations/0024_iam_account_permissions.sql` (historischer Migrationsort)
   - Führte historisch `iam.account_permissions` als instanzgebundene Zuordnung `Account -> Permission -> effect` ein; das aktuelle Zielmodell entfernt diese Tabelle wieder.
2. `packages/iam-admin/src/users`
   - Entfernt direkte Nutzerrechte aus User-Update- und Read-Pfaden; Berechtigungen kommen über Rollen und Gruppen.
3. `packages/auth-runtime/src/iam-authorization/permission-store.ts` und `packages/auth-runtime/src/iam-authorization/shared-effective-permissions.ts`
   - Laden Rollen- und Gruppenrechte und serialisieren deren Herkunft ohne `direct_user`.
4. `packages/iam-core/src/authorization-contract.ts` und `packages/core/src/iam/account-management-contract.ts`
   - Halten Authorize-Verträge und allgemeine IAM-Projektionen allow-only und ohne direkte Nutzerrechte.
5. `apps/sva-studio-react/src/routes/admin/users/-user-edit-page.tsx`
   - Zeigt wirksame Rechte aus Rollen- und Gruppenzuordnungen ohne Drei-Zustands-Direktzuweisung.

### Ergänzung 2026-03: Fachliche Rechtstext-Verwaltung

1. `packages/core/src/iam/account-management-contract.ts`
   - Definiert das gemeinsame Rechtstext-Modell mit UUID, Name, Version, Locale, HTML-Inhalt, Status sowie Erstellungs-, Änderungs- und Veröffentlichungszeitpunkten.
2. `packages/iam-governance/src/legal-texts/*`
   - Kapselt Request-Validierung, Repository, Statusregeln, serverseitiges HTML-Sanitizing und API-Mapping für `GET/POST/PATCH /api/v1/iam/legal-texts`.
3. `packages/data/migrations/0020_iam_legal_text_rich_content.sql` (historischer Migrationsort)
   - Erweitert das IAM-Schema um `name`, `content_html`, `status` und `updated_at` für fachlich editierbare Rechtstexte.
4. `apps/sva-studio-react/src/routes/admin/legal-texts/-legal-texts-page.tsx`
   - Stellt Liste sowie Create/Edit-Dialoge für fachliche Rechtstexte bereit und bindet einen App-spezifischen Rich-Text-Editor an.
5. `apps/sva-studio-react/src/components/RichTextEditor.tsx`
   - Bleibt bewusst im App-Layer, damit keine Editor-Abhängigkeiten oder UI-Typen in `packages/core` oder fachliche Zielpackages gelangen.

### Ergänzung 2026-04: Vereinheitlichte Admin-CRUD-Routen

1. `apps/sva-studio-react/src/routes/admin/users/*`
   - Nutzerverwaltung trennt Liste, Anlage und Detailbearbeitung in eigene Seiten unter `/admin/users`, `/admin/users/new` und `/admin/users/$userId`.
2. `apps/sva-studio-react/src/routes/admin/organizations/*`
   - Organisationsverwaltung trennt Liste, Anlage und Detail/Mitgliedschaften in eigenständige Routen ohne modalbasierten CRUD-State.
3. `apps/sva-studio-react/src/routes/admin/groups/*`
   - Gruppenverwaltung trennt Liste, Anlage und Detail/Rollen/Mitgliedschaften in eigenständige Routen. Die Detailroute hält Laden und Mutationen; Formular und Mitgliedschaften liegen in benachbarten Ansichtsmodulen.
4. `apps/sva-studio-react/src/routes/admin/roles/-role-detail-*`
   - Die Rollendetailroute hält Tab-Navigation und Fehlerzustände; benachbarte Module trennen Stammdaten, Permission-Entwurf und -Tabelle, Benutzerzuweisungen und Sync-Ansicht.
5. `apps/sva-studio-react/src/routes/admin/legal-texts/*`
   - Rechtstextverwaltung trennt Liste, Anlage und versionsbezogene Detailbearbeitung in eigenständige Routen.
6. `packages/routing/src/account-ui.routes.ts`
   - Enthält die kanonischen Guard-Pfade für Listen-, Create- und Detailrouten dieser CRUD-artigen Admin-Ressourcen.

### Ergänzung 2026-04: Admin-Ressourcen-Registry

1. `packages/plugin-sdk/src/admin-resources.ts`
   - Definiert `AdminResourceDefinition` sowie fail-fast Registry-/Merge-Logik für Ressourcen-ID, Basispfad und deklarative Listen-/Create-/Detail-/History-Bindings.
2. `packages/routing/src/app.routes.shared.ts`
   - Materialisiert kanonische Admin-Routen aus registrierten Admin-Ressourcen und hält Legacy-Aliase wie `/content* -> /admin/content*` zentral im Routing-Layer.
3. `apps/sva-studio-react/src/routing/admin-resources.ts`
   - Registriert die im Host aktivierten Admin-Ressourcen; aktuell dient `content` als Referenzmigration.
4. `apps/sva-studio-react/src/routing/app-route-bindings.tsx`
   - Bindet nur noch Seitenkomponenten und Param-Adapter an den Vertrag; der kanonische Detailparam für Admin-Ressourcen ist `$id`.

### Ergänzung 2026-03: Manueller Keycloak-User-Import

1. `packages/iam-admin/src/user-import-sync-handler.ts`
   - Führt einen expliziten Admin-Sync aus, liest Keycloak-Benutzer seitenweise aus dem aktiven Tenant-Realm, akzeptiert Benutzer ohne `instanceId`-Attribut und spiegelt Basisdaten idempotent nach `iam.accounts`; widersprüchliche Attribute bleiben als Diagnose sichtbar.
   - Auf dem Root-Host führt derselbe Endpunkt einen Platform-Sync über den Plattform-Realm aus und meldet `executionMode=platform_admin`, ohne eine Pseudo-Instanz anzulegen.
2. `packages/iam-admin/src/identity-provider-port.ts`
   - Erweitert die IdP-Abstraktion um typisierte User-Listing-Operationen für administrative Import- und Reconcile-Flows.
3. `packages/routing/src/auth.routes.server.ts` und `packages/auth-runtime/src/routes.ts`
   - Registrieren den mutierenden IAM-Endpunkt `POST /api/v1/iam/users/sync-keycloak` typsicher im zentralen Auth-/IAM-Router und prüfen das Mapping beim Modulstart auf Drift.
4. `packages/core/src/iam/account-management-contract.ts`
   - Definiert den gemeinsamen Sync-Report (`importedCount`, `updatedCount`, `skippedCount`, `totalKeycloakUsers`) für Server und Frontend.
5. `apps/sva-studio-react/src/hooks/use-users.ts` und `apps/sva-studio-react/src/routes/admin/users/-user-list-page.tsx`
   - Binden die Aktion „Aus Keycloak synchronisieren“ in `/admin/users` an, zeigen Statusfeedback an und laden die User-Liste nach erfolgreichem Import neu.
6. `packages/auth-runtime/src/iam-account-management/user-import-sync-handler.ts`
   - Hält Tenant-Auflösung, Berechtigungsprüfung und HTTP-Fehlerabbildung zusammen. `user-import-sync-profile.ts` verantwortet Profilnormalisierung und Reparaturentscheidung; `user-import-sync-persistence.ts` verantwortet Savepoint, IAM-Upsert, Importbericht und Audit. Quellwerte bleiben vor lokalen Seed-Werten vorrangig; nur für eine weiterhin fehlende E-Mail darf ein syntaktisch gültiger Username dienen.
   - Seed-Lookup, Provider-Update und Persistenz bleiben an dieselbe `instanceId` und dasselbe Keycloak-Subject gebunden; das Provider-Update enthält ausschließlich tatsächlich geänderte Felder. Eine nach den zulässigen Fallbacks weiterhin fehlende E-Mail oder eine fehlgeschlagene erforderliche E-Mail-Reparatur bleibt fail-closed. Fehlende Vor- oder Nachnamen bleiben dagegen optional: Leerzeichen werden vor der IAM-Persistenz als abwesend normalisiert, und nur wenn sämtliche strukturierten Keycloak-Feldfehler ausschließlich schreibgeschützte Vor- oder Nachnamen betreffen, blockiert eine reine Namensreparatur weder Account-Upsert noch Membership. Technische, retrybare, Not-found-, gemischte Validierungs- und unbekannte Fehler bleiben fail-closed. Unvollständige Keycloak-Fehlereinträge ohne `errorMessage` sowie fehlerhaft strukturierte Einträge verwirft der Admin-Client nicht, sondern führt sie mit dem Code `unclassified` und gegebenenfalls ihrem Feld weiter; eine schreibgeschützte Namensablehnung zusammen mit einem solchen Eintrag bleibt damit fail-closed. Es werden keine Default-Namen nach Keycloak oder IAM geschrieben. Logs enthalten nur einen gehashten Subject-Verweis, Ursachen und Reparaturflags.
7. Medienvertrag (`packages/media`)
   - kanonische Typen für `MediaAsset`, `MediaVariant`, `MediaReference`, Rollen, Sichtbarkeit, Upload- und Processing-Status
   - MP3 und Bilder verwenden denselben Asset- und Referenzvertrag; `audio` ist ein zusätzlicher Medien-Typ
   - fail-closed Regeln für Löschbarkeit und Referenzierbarkeit
8. Datenzugriff (`packages/data-repositories`)
   - Medien-Repositories für Assets, Varianten, Referenzen, Upload-Sessions, Quota und Usage-Impact
9. Auth-Runtime (`packages/auth-runtime`)
   - hostseitige Media-HTTP-Endpunkte
   - interner Storage-Port und S3-/MinIO-Adapter
   - Audit, Autorisierung und Upload-Processing für Medien über den hosteigenen Studio-Job `media.process-upload` in der vorhandenen Graphile-Runtime
   - `iam-media/superseded-intake-cleanup.ts` plant den hosteigenen Studio-Job `media.superseded-intake-cleanup` in derselben Datenbanktransaktion wie den Quarantänewechsel ein. Der Job löscht einen überholten öffentlichen Upload-Eingang nach der maximalen Gültigkeitsfrist der alten signierten Ziele und einem zeitlichen Nachlauf
   - `iam-media/upload-processing-job.ts` verbindet atomare Annahme und vorhandene Jobausführung; `iam-media/processing.ts` koordiniert die Verarbeitung mit Finalisierung und Fehlerpfaden; `processing-variants.ts` erzeugt Bildvarianten und bereinigt Varianten abgelöster Claims. `storage-s3.ts` hält den Storage-Port, während `storage-s3-config.ts` die Instanz-/Umgebungskonfiguration und `storage-s3-listing.ts` die tenantgebundene Objektauflistung tragen.
   - hält `iam-media/core.ts` als schmale öffentliche Fassade; Bibliotheks-/Asset-, Upload-, Content-Save- und Referenz-Handler sowie Request-, Schema- und HTTP-Helfer liegen in fachlich getrennten Modulen
   - verbindet registrierte Assets und Bucket-Objekte über einen versionierten Storage-Key-Cursor, ohne Gesamtzählung oder vollständigen Bucket-Scan
10. Studio-Frontend (`apps/sva-studio-react/src/routes/admin/media/*`, `src/hooks/use-media.ts`)
    - startet in `/admin/media` den Browser-Flow `initialize -> signed PUT -> complete -> ready`; Upload-Hook und SDK warten begrenzt über den vorhandenen Asset-Lesepfad auf die Freigabe
    - trennt Bibliotheks-UI, Upload-Orchestrierung und Detailnavigation bewusst in eigene Bausteine und navigiert cursorbasiert vor und zurück

### Ergänzung 2026-06: POI-Geocoding- und Media-Bridges

1. `packages/plugin-sdk/src/map-geocoding-client.ts`, `packages/plugin-sdk/src/media-upload-client.ts`
   - definieren die browser-sicheren Host-Verträge für Geocoding-Konfiguration, Suggest/Geocode/Reverse-Geocode sowie IAM-basierte Upload-Sessions.
2. `apps/sva-studio-react/src/lib/map-geocoding-api.ts`, `apps/sva-studio-react/src/lib/map-geocoding-api.server.ts`
   - binden tenantkonfiguriertes `mapGeocoding` an normierte Host-Endpunkte unter `/api/v1/iam/map-geocoding/*`.
3. `packages/plugin-poi/src/poi.detail-page.tsx`, `poi.detail-location-tab.tsx`, `poi.detail-operator-*.ts(x)`, `poi.detail-media-tab.tsx`
   - orchestrieren den vollständigen POI-Editor mit Bereichs-Tabs, Geocoding-Feldern, Reverse-Geocode-Unterstützung und Host-Media-Referenzierung.
   - der Betreiberbereich trennt reine Feld-/Adressableitungen, kontrollierte Form- und Geocoding-Zustände sowie präsentationale Kontakt-, Adress-, Karten- und Koordinatenabschnitte; Feld-IDs, Validierung und Mainserver-Vertrag bleiben am bestehenden POI-Formular gebunden.

### Ergänzung 2026-08: Gemeinsamer Content-Media-Overlay-Flow

1. `packages/studio-ui-react/src/content-media-usage*.ts(x)`
   - definiert den kontrollierten Bildblock, barrierefreie Reihenfolgeaktionen, sichtbare Referenzzustände und den feldweisen Metadatenabgleich.
2. `packages/plugin-sdk/src/media-picker-client.ts`, `content-ui-utils.ts`, `content-media-persistence.ts`
   - liefert browser-sichere Asset-/Delivery-/Referenzverträge, gemeinsam verwendete Upload-Phasen-, MIME- und Asset-Darstellungslogik sowie den Save-Orchestrator für lokale Entwürfe, provisorische Uploads, fachlichen Write und atomare Aktivierung.
3. POI, News, Events, Generic Items, Projects und Cockpit Cards
   - behalten ihre Mainserver- beziehungsweise Fachmodelle als führenden Snapshot und übersetzen ausschließlich am Pluginrand in `ContentMediaUsage`; `gallery_item` und der normalisierte Listenindex bilden die geordnete Hostreferenz. Fachliche Content-Type-Fallbacks bleiben pluginlokal, während abgelöste Upload-, Picker-, Listen- und Preview-Implementierungen entfernt werden.
4. `@sva/auth-runtime` und `@sva/data-repositories`
   - führen benutzer- und instanzgebundene Content-Save-Operationen. `provisional`-Assets bleiben aus Listen ausgeschlossen; erst der Commit ersetzt Referenzen und aktiviert die verwendeten Assets in einem Datenbankstatement.
5. Gutscheine, Stellenanzeigen und Baustellen
   - Der Mainserver-Adapter reserviert Galerie-Schreibvorgänge im bestehenden Mutationsjournal. Die Auth-Runtime verwendet für Reservierungsabschluss, Medienaktivierung und Galeriereferenzen dieselbe Mandantentransaktion.

## Karte der Inhaltsübersicht

Der Host lädt die Kartenansicht bei Bedarf. MapLibre zeichnet die Gruppen der Inhaltsprojektion als GeoJSON mit dem konfigurierten Kartenstil. Die feste Zuordnung von Typkennung, Farbe und Kürzel liegt bei der Karte. Die Fachplugins bleiben für die Detailansichten zuständig.

## Inhaltsrechte aus der Plugin-Registry

Der Studio-Host übergibt die registrierten Studio-Inhaltstypen beim Start an `configureContentTypeAuthorization`. Die Auth-Runtime ordnet Datensätze den Fachaktionen zu. IAM-Admin stellt daraus die [zuweisbaren Geltungsbereiche](../reference/content-management-core-contract.md) für Rollen und Berechtigungsabfragen bereit. Die Standardredaktion konsumiert diese Rechte wie andere Rollen. Pluginlose Kernrechte und Spezialaktionen bleiben separat klassifiziert.

## Zentraler Backup-Agent

### Ergänzung 2026-08: Resiliente Mainserver-Detailgrenze

- `@sva/sva-mainserver` validiert Detailantworten nach Identität, optionalen Skalaren und isolierten Listenfeldgruppen. Eine ungültige optionale Feldgruppe verwirft nicht mehr den gesamten Datensatz oder gültige Geschwistereinträge.
- `@sva/plugin-sdk` stellt additiv `getDetail(id)` mit getrennten Daten und PII-armen Abweichungsmetadaten bereit; das bestehende `get(id)` bleibt kompatibel.
- `@sva/studio-ui-react` rendert die gemeinsame zugängliche Abweichungszusammenfassung. Fachplugins bleiben für lokalisierte Abschnittshinweise und die kontrollierten Formularfelder verantwortlich.

Der `studio-backup-agent` ist ein eigenständiger operativer Baustein außerhalb der App-Stacks. Sein HTTP-Port wird nicht veröffentlicht; Traefik leitet ausschließlich die beiden exakten Backup-Request-Pfade an ihn weiter. Der Baustein besitzt getrennte Staging-/Production-Secrets und leitet Datenbankhost, Bucket und Objektpräfix ausschließlich aus der validierten Zielumgebung ab.

Die HTTP-Fassade delegiert die reine Contractprüfung an lokale ESM-Validatoren. Diese trennen Objektform und Feld-allowlist, Version und Aktion, Umgebung, Datenbank-/Tenant-Kopplung, Request-Identität, Digest beziehungsweise SHA-256, Objektpfad, Sondervertrag und Ablaufzeit. Die Fassade bleibt boolesch; OIDC, HMAC, Replay-Schutz und jede Datenbankoperation verbleiben im Agenten. Das Container-Image übernimmt die Validatoren explizit und löst sie über einen relativen `.mjs`-Import auf.

Für Waste liest der Agent das kanonische Inventar aus `iam.instance_waste_provisioning`, sichert alle `ready`- und `disabled`-Datenbanken unter `<umgebung>/waste/<instance_id>/` und bindet Restores zusätzlich an die signierte Instanz-ID. Freie Datenbank- oder Rollennamen sind kein Bestandteil des Request-Vertrags.

### Ergänzung 2026-08: Mainserver-Inhaltsprojektion

- `@sva/sva-mainserver/server` stellt neben den unveränderten Fachadaptern schlanke Projection-List-Operationen bereit. Sie lesen ausschließlich Identität, Titel, Zeitpunkte, Sichtbarkeit, Status und Datenprovider; fachliche Payloads bleiben außerhalb des Projektionspfads.
- Die Studio-Server-Runtime orchestriert pro Instanz, Account, Organisation und Inhaltstyp eine Hot-Phase und eine deduplizierte Reconciliation. Persistierte Pages sind sofort lesbar.
- `iam.content_list_projection_sync_state` hält Generation, Phase, Page-Fortschritt, verfügbare Zeilen, Finalität und Fehlerzustand. Damit liegt die Konkurrenzkontrolle dauerhaft in PostgreSQL und nicht nur im Prozessspeicher.
- Für scopeübergreifende Mainserver-Mutationen hält dieselbe Tabelle den reservierten Generationsmarker `__mainserver_global_mutation__`; er ist kein lesbarer Snapshot. Schreibtransaktionen verwenden zusätzlich einen Advisory-Lock je Mandant und Inhaltstyp ([ADR-065](../adr/ADR-065-mainserver-projektionsabgleich-ueber-scope-grenzen.md)).

### Ergänzung 2026-08: Permission-Katalog und Reconcile

- `@sva/core` besitzt Katalogtypen, Core-Definitionen, Availability, Lifecycle und Default-Grant-Regeln.
- `@sva/studio-module-iam` komponiert die bestehenden Modulverträge zur validierten Gesamtsicht `studioPermissionCatalog`.
- `@sva/data-repositories` materialisiert Definitionen und verwaltete Grants additiv und liefert sichere Änderungszähler.
- `@sva/instance-registry` bindet denselben Vertrag an Tenant-Bootstrap, Modul-Lifecycle und explizites `seedIamBaseline`.

### Ergänzung 2026-08: Operativer Keycloak-Instanz-Audit

- `@sva/instance-registry` hält den internen Audit-Reader unter
  `service-audit-keycloak.ts`, die Check-Ableitung unter
  `service-audit-keycloak-checks.ts` und die Behandlung nicht live lesbarer
  Realms unter `service-audit-keycloak-unavailable.ts`. Der bisherige
  Service-Importpfad bleibt für den Audit-Orchestrator erhalten.
- `scripts/ops/studio-instance-audit/keycloak.ts` besitzt die read-only
  `kcadm`-Erhebung, die kurzlebige Auth-Konfiguration und deren Cleanup.
- `scripts/ops/studio-instance-audit/keycloak-evaluation.ts` besitzt den
  typisierten Snapshot und die reine Ableitung der vierzehn bestehenden
  Keycloak-Befunde.
- Die Grenze ist bewusst zweckgebunden: Sie führt weder eine generische Rule
  Engine noch einen zweiten Provisioning-, Reconcile- oder Mutationspfad ein.

### Ergänzung 2026-08: DataProvider-gebundene Mainserver-Autorenschaft

- `@sva/auth-runtime` besitzt die instanz- und credential-versionierten Principal-Bindungen, den Shadow-/Automatic-/Compatibility-Resolver, das persistente Mutation-Journal und die read-only Admin-Diagnose.
- `@sva/sva-mainserver` bindet jede Schreiboperation an einen unveränderlichen `MutationPrincipalContext`; derselbe Kontext trägt Pre-Read, Provider-Write, Statusschritt, Audit und kausalen Projection-Refresh.
- `@sva/plugin-sdk` versioniert Mutationsrequests mit Vertrag V2 und übermittelt ausschließlich den Principal-Typ, die Operations-ID und die nicht autorisierende Editor-Kontextbindung. Credentials, Principal-IDs und DataProvider-IDs kommen nie aus dem Browser.
- Principal-gebundene Detailreads verwenden denselben versionierten Principal-Typ ohne Operations-ID. `@sva/sva-mainserver` löst die credential-versionierte DataProvider-Identität auf und liefert ausschließlich die für den konkreten Datensatz ausgewertete Action-Map `meta.access`; fehlende Identitäts- oder Bindungsnachweise bleiben fail-closed und blockieren den normalen Read nicht.
- `@sva/studio-ui-react` stellt das gemeinsame übersetzte Principal-Control und die schreibgeschützte DataProvider-Anzeige für alle Mainserver-Content-Plugins bereit.
- Der Self-Service-Vertrag `GET /api/v1/iam/me/context` liefert die Autorenregel der membership-gefilterten Organisationen. Die App bindet den Create-Principal exakt an `activeOrganizationId` und benötigt dafür keinen administrativen Organisationsdetail-Read.
- Eigenständige Status- und Delete-Aktionen verwenden die an der Projektionszeile ausgewiesene Credential-Quelle des bestehenden Inhalts. Fehlt sie und existiert kein eindeutig fester Kompatibilitätskontext, bleibt die Mutation gesperrt.

### Ergänzung 2026-08: Ownership global sortierter Tabellen

- `StudioDataTable` besitzt ausschließlich Darstellung und Interaktion. Jeder Aufrufer muss den Sortiermodus explizit als deaktiviert, clientseitig auf einem vollständigen Bestand oder extern kontrolliert deklarieren.
- Paginierte Inhalts-, Organisations-, Governance-, DSR- und Waste-Abholortlisten lassen Filterung, Sortierung, stabile Gleichstandsauflösung und Pagination in ihrem serverseitigen Repository beziehungsweise Read-Model ausführen. Waste-Fraktionen verwenden denselben Ablauf auf dem vollständig geladenen, statusgefilterten Bestand.
- Waste-Adressstammdaten sortieren den vollständig geladenen Bestand vor der Pagination. Die validierten URL-Parameter `addressSortBy` und `addressSortDirection` erhalten die Auswahl über Ladeanzeigen, erneutes Mounten und Seitenwechsel hinweg; nicht unterstützte Spalten fallen auf die Namenssortierung zurück.
- Die Waste-Abholortprojektion gehört `@sva/data-repositories`. `@sva/waste-management-contracts` definiert den framework-agnostischen Query-, Page- und List-Item-Vertrag; `@sva/auth-runtime` besitzt Autorisierung und strikte HTTP-Parameterprüfung; das Browser-Plugin kontrolliert ausschließlich URL-Zustand, Darstellung und ID-basierte Auswahl.
- Die Projektion verbindet Filter, Gesamtzahl und Seite in einer SQL-Anweisung, aggregiert Touren erst für die Seite und sortiert mit der migrierten ICU-Collation `public.sva_de_numeric`. Beide fachlichen Sortiermodi enden unabhängig von der Richtung mit `ID asc` und behandeln fehlende Werte zuletzt.
- Ein separater, nur lesender Resolver liefert alle IDs desselben Filtervertrags ohne Pagination oder Sortierparameter. Dadurch bleibt „Alle gefilterten auswählen“ global korrekt, ohne den vollständigen Listendatensatz in den Browser zu laden.
- Tenant- und Plattform-Benutzerlisten bleiben führend Keycloak-paginiert und bieten deshalb ohne vollständige Benutzerprojektion keine Sortieraktion an.
- Während `isLoading` ersetzt `StudioDataTable` standardmäßig die gesamte Tabelle durch den Ladezustand. Mit `keepToolbarWhileLoading` ersetzt sie nur den Ergebnisbereich (dann `aria-busy`); Toolbar (Suche, Filter, Aktionen) und Footer bleiben gemountet, sodass Eingabewert und Fokus über Anfragen hinweg erhalten bleiben. Bulk-Aktionen sind während des Ladens deaktiviert (individuell über `render` gerenderte Aktionen werden per `inert` gesperrt), die Zeilenauswahl bleibt bestehen, und der Ladezustand wird über eine dauerhaft gemountete `aria-live`-Region angekündigt, ohne den Fokus zu verschieben. Aufrufer aktivieren die Option nur, wenn ihre Datenquelle veraltete Antworten verwirft, weil währenddessen neue Anfragen gestartet werden können; derzeit nutzt sie die Benutzerliste.

### Ergänzung 2026-08: Permission-Denial-Vertrag

- `@sva/core` besitzt den framework-agnostischen, begrenzten Vertrag für erforderliche Actions, `allOf`-/`anyOf`-Semantik und öffentliche Denial-Gründe.
- `@sva/routing` transportiert diesen Kontext bei Guard-Redirects; `@sva/auth-runtime` erzeugt ihn ausschließlich aus eindeutigen serverseitigen Autorisierungsentscheidungen.
- Die Studio-App löst Titel aus Core-Katalog und Build-time-Plugin-Registry auf. Unbekannte Actions verwenden die validierte Action-ID als Fallback.

### Ergänzung 2026-08: Interne Bausteine der IAM-ABAC-Auswertung

- `packages/iam-core/src/authorization-engine.ts` bleibt der einzige öffentliche Entscheidungsbaustein und orchestriert Instanz-Scope, RBAC-Matching, Permission-Scope und finale Antwort.
- `packages/iam-core/src/authorization-abac.ts` normalisiert den bereits zusammengeführten Regelkontext und enthält kleine reine Evaluatoren für Pflichtkontext, Hierarchierestriktionen, Geo-Freigaben, Zeitfenster, Acting-as und Force-Deny.
- `packages/iam-core/src/authorization-provenance.ts` leitet die von Engine und ABAC gemeinsam benötigte Rollen-/Gruppen- und Geo-Provenance ab. Beide internen Module werden nicht über den Package-Entry-Point exportiert.

### Ergänzung 2026-08: Waste-Datenaustausch

- `@sva/waste-management-contracts` besitzt den versionierten, framework-agnostischen Vertrag für neun Waste-Datenprofile einschließlich Feldklassifikation, Defaults, Referenzen und Ausschlussgründen.
- `@sva/plugin-sdk` registriert Exportprofile neben Job- und Importprofilen. `@sva/waste-management-contracts` besitzt die konkreten Import-, Export- und Jobdefinitionen.
- Die hostseitige Waste-Runtime liest und schreibt ausschließlich die im Profil enthaltenen Fachfelder. E-Mail-Abonnements, Consent, Token und Outbox bleiben außerhalb dieses Bausteins.
- Exportartefakte werden instanzgebunden im geschützten Media-Speicher abgelegt. Die Auth-Runtime prüft beim Download Job, Actor, Instanz, aktuelle Exportberechtigung, Ablauf, Größe und SHA-256 erneut.

### Ergänzung 2026-08: Waste-Tourensatz im Folgejahr

- `@sva/plugin-waste-management` besitzt ausschließlich den zugänglichen Drei-Schritt-Assistenten, die Auswahl und die ausdrückliche Konfliktbestätigung. Das Zieljahr ist dort nur Anzeige und kein frei wählbarer Parameter.
- `@sva/waste-management-contracts` besitzt die frameworkunabhängige Klassifikation, Datums- und Taktabbildung, stabile Zielidentitäten, Konflikterkennung, Fingerprint-Bildung sowie die zentralen Grenzen von 1.000 Touren und 100.000 Beziehungen.
- Bei wiederkehrenden Touren setzt die Abbildung den bisherigen Takt standardmäßig fort. Ein ausdrücklich angegebener erster regulärer Termin im Zieljahr verschiebt die Phase dieser Tour; Vorschau und Bestätigung verwenden denselben Fingerprint und validieren das Datum erneut.
- `@sva/auth-runtime` bindet Mandantenkontext, Berechtigungsentscheidung, CSRF und technische Idempotenz ein; der ausführbare Jahreswechsel-Handler liegt in `@sva/waste-management-runtime`. Die Waste-Repository-Operation lädt Quelle und Ziel erneut und schreibt den vollständigen inaktiven Tourensatz unter Advisory Lock in genau einer Transaktion.

### Ergänzung 2026-08: Kontextbezogene Anwenderdokumentation

- `@sva/plugin-sdk` besitzt den framework-agnostischen Metadatenvertrag für freie Plugin-Routen.
- `@sva/routing` materialisiert Dokumentationsmetadaten und erzeugt den eindeutigen Seitenkatalog
  aus statischen Routen, Admin-Ressourcen und Plugins.
- Die Studio-App besitzt Fassade, Hinweisfeld und Markdown-Overlay. Das separate Hilfe-Repository
  besitzt Texte, Website, Manifest und Roh-Markdown.

Details stehen unter [Kontextbezogene Anwenderdokumentation](./contextual-user-documentation.md).

### Ergänzung 2026-08: Bausteine des Inhabertransfers

- `@sva/core` besitzt Action, Capability und typisierte Principal-/Zielverträge.
- `@sva/auth-runtime` besitzt lokalen atomaren Transfer, Zielkatalog, die tenantgebundene Keycloak-Suche nach persönlichen Zielaccounts, Mainserver-Zielauflösung, Lock und Journalanreicherung. Keycloak-Suchergebnisse werden dort mit aktiven, nicht technischen lokalen Account-Projektionen derselben Instanz geschnitten.
- `@sva/sva-mainserver` besitzt typspezifische Pre-Reads, Provider-Write, Ergebnisvalidierung und Reconciliation. Baustellen und Stellenanzeigen verwenden unter ihrem registrierten Fachtyp denselben Mainserver-Transfer für eigenständige GenericItems.
- `@sva/studio-ui-react` besitzt das gemeinsame Inhaberpanel sowie Editor- und Save-Slots; Plugins enthalten keine eigene Zielauflösung.

### Ergänzung 2026-08: gemeinsame Editor-Primitiven

- `@sva/plugin-sdk` besitzt List-Search-Normalisierung, Map-/Geocoding-Client und die schmalen öffentlichen Subpaths `content-media` und `temporal`.
- Events, POI und Generic Items verwenden `resolveMapGeocodingMessageKey` aus dem Plugin-SDK. Die Plugins übersetzen den Schlüssel mit ihren eigenen Sprachressourcen.
- `@sva/studio-ui-react` besitzt den Map-Lifecycle, Media-Picker-Konfiguration sowie den Media-Reference-Sync-Controller und seine Retry-Aktion.
- Plugins besitzen weiterhin Payload, Mutation, Navigation, Übersetzung und bundlelokales Laden der MapLibre-Runtime.

### Redaktionelle Create-Komposition

- Die acht Content-Plugins komponieren ihre vorhandenen Feldabschnitte für die Neuanlage als Onepager und für gespeicherte Inhalte weiterhin in den bestehenden Tabs. Feldfolge, Hilfetexte und die Erklärung der fachlichen Speicherwirkung bleiben pluginlokal.
- `@sva/studio-ui-react` bleibt der öffentliche Kapselungspunkt für Seitenrahmen, Felder, Medien, Aktionen und Fehlerdarstellung. Native Abschnittselemente ergänzen die Komposition ohne neue Registry, Formular-Engine oder Plugin-API.
- Formular-/Submit-Owner, Autorisierung, Mutations- und Medienreferenzverträge bleiben unverändert. Eine wertfreie React-Anbindung (`StudioEditorLeaveGuardProvider`/`useStudioEditorLeaveGuard`) verbindet die acht Create-Editoren mit einem Host-Rahmen am bestehenden Plugin-Editorpfad. Router-Blocker, nativer Reload-/Schließschutz und der vorhandene Bestätigungsdialog bleiben im Host; Plugins importieren keine App-Module. Keine SDK-/Manifest-Erweiterung oder globale Guard-Registry.

### Zielbild 2026-09: SSF-Control-Plane-Bausteine

- Studio Core besitzt die kanonische Instanzidentität, Realm- und
  Benutzerprovisionierung, Medienverwaltung, Plugin-Aktivierung, Readiness,
  Autorisierungsgrenze und Auditierung.
- Das SSF-Plugin besitzt eine einzelne plugin-eigene, mandantenfähige
  PostgreSQL-Datenbank für SSF-Texte, Sprachwahl, Branding- und
  Speicher-Policies sowie Tenant-Overrides. Es enthält die kanonischen,
  versionierten Produktdefaults und löst Tenant-, serverweite und diese
  ausgelieferten Produktwerte zur effektiven Konfiguration auf.
- Die Studio-Serverruntime veröffentlicht den internen V1-Leseendpunkt und
  delegiert nach Service- und Tenantprüfung an das SSF-Plugin.
- Für die installationsweite Login-Auswahl besitzt die Studio-Serverruntime
  zusätzlich das hostseitige Mandantenverzeichnis
  `/internal/plugins/ssf/v1/admin-login-tenants`. Es liegt vor Plugin-Bootstrap
  und Plugin-Dispatcher, liest ausschließlich aktive Registry-Einträge und
  veröffentlicht nur ID, öffentliche Bezeichnung, Realm und die aus dem
  kanonischen `primaryHostname` gebildete Tenant-Studio-URL. Der Zugriff
  erfordert die Service-Action `ssf.admin-login-directory.read`.
- SSF konsumiert nur die aufgelöste Antwort. Es kennt keine Override-Herkunft,
  greift nicht auf Studio-Datenbanken zu und hält keine persistente Kopie der
  Konfiguration.
- Die gemeinsam genutzte Keycloak-Instanz stellt das installationsweite
  Service-Token aus dem Studio-Root-Realm und Studio-/SSF-Benutzertokens aus
  dem jeweiligen Tenant-Realm aus. Studio und SSF verwenden dort dieselbe
  Benutzeridentität und dasselbe OIDC-`sub`. Gäste verbleiben im
  SSF-Sessionmodell und werden nicht als Studio-Benutzer materialisiert.
- Eine Studio-owned SSF-IAM-Projektion materialisiert ausschließlich effektive
  tenantgebundene `ssf.*`-Permissions und ihre Revision in den jeweiligen
  SSF-Client des gemeinsamen Tenant-Realms. Projektionsfehler sperren Client
  und Plugin-Readiness.
- `@sva/auth-runtime` verwaltet vor dieser Projektion die Attribute
  `studio_tenant_id`, `ssf_roles`, `ssf_permissions` und
  `ssf_authorization_revision` im Keycloak-Benutzerprofil. Es erhält fremde
  Profilfelder, begrenzt Sicht und Bearbeitung der SSF-Attribute auf Admins und
  bestätigt den vollständigen Sollzustand per Read-back.
- Der Bootstrap-Sync legt ausschließlich einen neuen, exakt konfigurierten und
  in Keycloak aktivierten Tenant-Administrator lokal als `active` an. Normale
  JIT-Anlage bleibt `pending`; vorhandene Account-Status sind kein
  Reconcile-Ziel.
- Das SSF-Plugin enthält für den nachgelagerten Session-Widerruf einen schmalen
  HTTP-Consumer. Basis- und Token-URL sowie die Credentials der getrennten
  technischen Identität `sva-studio-ssf-control-plane` stammen aus dem
  Deployment; das Plugin-SDK erhält dafür keine neue Abstraktion.
- Root-Actions des SSF-Plugins werden getrennt als Plattformbeitrag für
  `instance_registry_admin` registriert und niemals in Tenant-Tokens projiziert.
- Keycloak-Status-, Preflight- und Plan-Snapshots tragen eine gemeinsame
  Policy-Version und einen Fingerprint der Keycloak-relevanten Instanzkonfiguration.
  Statusänderungen allein lassen diese Evidenz gültig; Änderungen an Ownership-,
  Bootstrap- oder Instanzregeln verwerfen ältere Snapshots.
  Nach der Ausführung enthält der finale Status-Snapshot zusätzlich Preflight und Plan
  für den aktualisierten Registry- und Keycloak-Zustand. Die Read-Pfade wählen
  laufübergreifend den neuesten Snapshot mit passender Policy-Version und passendem
  Eingabe-Fingerprint; innerhalb eines Laufs wird der finale Status-Snapshot bevorzugt.
  Die App persistiert ihre validierten Plugin-OIDC-Anforderungen bereits im Queue-Schritt.
  Der Provisioner validiert und verwendet genau diesen Lauf-Snapshot für Read, Plan,
  Ausführung und finalen Fingerprint; eine lokale Worker-Defaultliste darf ihn nicht ergänzen.
  Während eines geplanten oder laufenden Keycloak-Provisionings verhindert die Registry
  Änderungen an den vom Worker konsumierten Instanzfeldern. Worker dürfen in diesem
  Zeitraum ausschließlich die beiden Keycloak-Secrets über eine schmale Mutation abgleichen.
  Die Worker-Ausführung selbst hält dieselbe instanzbezogene Sperre im vollständigen
  RLS-Kontext; verwaiste Claims werden erst nach Ablauf und erfolgreicher Lock-Probe beendet.
  Innerhalb des Registry-Service trennen Queue-Handler, Worker-Snapshotprüfung und
  Post-Provisioning-Finalisierung die Phasen dieses Laufs. Der öffentliche
  Execution-Import bleibt gleich; Fingerprint-Prüfung, Secret-Synchronisierung,
  Statusabschluss und Realm-Cleanup laufen in der bisherigen Reihenfolge.
  Ein bereits verwalteter Tenant-Admin-Bootstrap kann nicht entfernt werden.

Der genaue Payload- und Fehlervertrag ist im
[Studio–SSF-Vertrag für Runtime-Konfiguration V1](../api/ssf-studio-runtime-konfigurationsvertrag-v1.md)
festgelegt.

Implementiert sind die browser-sicheren V1-Verträge unter
`packages/plugin-ssf/src/index.ts` und die serverseitigen Bausteine unter
`packages/plugin-ssf/src/runtime.ts`. Migration und Snapshot liegen getrennt
unter `packages/plugin-ssf/migrations/` beziehungsweise
`docs/development/ssf-plugin-db-schema-final.sql`. Der technische
Service-Zugriff ist als generischer Plugin-Vertrag umgesetzt; der zentrale
Dispatcher authentisiert ihn vor der Tenant-Bindung und delegiert anschließend
an `packages/plugin-ssf/src/server/index.ts`. Ohne produktive Readiness- und
IAM-Revisionsprovider bleibt der Pfad fail-closed.

### Keycloak-Rollenzuweisungsbaustein

`@sva/iam-admin` besitzt die zentrale Schutzklassifikation für Realm-Rollen.
`@sva/auth-runtime` bindet den Identity-Provider-Port an die aktive Instanz,
projiziert Katalog sowie direkte und effektive Zuweisungen und führt einzelne
Assign-/Remove-Deltas aus. Die React-App stellt diese externe Sicht getrennt
von lokalen IAM-Rollen dar und besitzt keine eigene Rollen-Allowlist.

### Kasseler Provisioning-Bausteine

- `@sva/instance-registry` besitzt Elternlauf, Sollsnapshot, Lease, Retry,
  Draft-Readiness und das manuelle Aktivierungs-Gate.
- `@sva/auth-runtime` bindet beim Create die effektiv aktiven Lifecycle- und
  OIDC-Verträge an den Lauf und bewertet im separaten Worker nur diese
  persistierte Composition.
- Der App-Server leitet ausschließlich Realm-Katalog, Draft-Readiness und
  Registry-Create über den internen Dienstnamen an den privaten Provisioner
  weiter. Dort werden Browser-Session beziehungsweise Service-Account,
  CSRF-Schutz und `instance.create` erneut geprüft; nur dieser Prozess besitzt
  die globale Keycloak-Provisioner-Identität.
- Beim Eintritt in den Instanz-Lock erhält der Orchestrator die vom Worker
  bereitgestellten Funktionen für Ingress-Veröffentlichung, Endpoint-Prüfung
  und Modulbereitschaft. Repository und übrige Abhängigkeiten stammen aus dem
  gesperrten Kontext; die Lease-Erneuerung bleibt außerhalb dieser Transaktion.
- Das framework-unabhängige Ingress-Modul rendert und veröffentlicht genau eine
  atomar ersetzte Routerdatei je Tenant.
- Plugin-Lifecycle-Jobs bleiben im vorhandenen Graphile-Worker; Create und Retry
  persistieren dafür einen ausfallsicheren Reconcile-Intent.

Die Bausteine und ihre Trust Boundaries sind in [ADR-062](../adr/ADR-062-kasseler-mandanten-provisionierung-mit-traefik-file-provider.md) verbindlich abgegrenzt.

Der gemeinsame Tenant-Flow verteilt keine zweite Fachlogik auf UI oder MCP:
`@sva/auth-runtime` bindet HTTP-Autorisierung, Session/Fresh-Reauth oder
Service-Account-Challenge an dieselben Serviceverträge;
`@sva/studio-mcp` bleibt API-Client. Die React-App zeigt genau die vom Server
projizierte nächste Hauptaktion und legt Diagnose-Readbacks unter technischen
Details offen.

### Ergänzung 2026-09: Instanzbezogene Account-Einladung

- `@sva/core` definiert die typisierte Vorlage und kompiliert ausschließlich
  kontrollierte Platzhalter in Keycloaks Betreff-, Plaintext- und HTML-Schlüssel.
- `@sva/instance-registry` hält revisionsgebundene Sollzustände für die
  Studio-Installation und optional für einzelne Instanzen. Die wirksame
  Vorlage wird als Instanzvorlage oder allgemeine Studio-Vorlage aufgelöst.
  Fehlen beide, gelten die Texte des aktiven Keycloak-Themes. Speichern und Reset
  persistieren zuerst die Quelle und stoßen danach den Keycloak-Abgleich an.
- Die React-App bietet die Servervorlage unter `/admin/templates` im Menü
  `System -> Templates` und die optionale Abweichung weiterhin an der
  Instanz an. Beide Ansichten verwenden denselben Editor und zeigen die
  wirksame Quelle.
- Die systemweite Zielvorgabe für neue Einladungen liegt getrennt vom Mailtext
  im bestehenden Serverdatensatz. Der bei der Nutzeranlage ausgewählte Zweck
  `studio` oder `ssf` liegt am Account und bleibt beim Resend erhalten.
- Auf dem Tenant-Host zeigt `Benutzer -> E-Mail-Vorlagen` beide bestehenden Editoren für Account-Einladung und E-Mail-Bestätigung
  mit einer auf die Session-Instanz begrenzten API. `@sva/auth-runtime` prüft
  `iam.invitationTemplate.manage`; die Registry-Persistenz bleibt gemeinsam.
- `@sva/auth-runtime` gleicht die deutschen Einladungstexte unmittelbar vor
  Erstversand und erneutem Versand im zugeordneten Realm automatisch ab.
  Der Versand setzt einen bestätigten Zielstand voraus.
- Dieselbe Auth-Runtime wählt anhand dieses Zwecks den Studio-Client mit
  Instanz-Callback oder den bereitgestellten `ssf-frontend`-Client mit der
  installationsseitigen HTTPS-URI `/login`. Ein fehlender SSF-Client stoppt
  nur die konkrete Einladung.
- `sva-kern2` besitzt zusätzlich einen E-Mail-Typ. Keycloak bleibt Eigentümer
  von Action-Token, Ablaufprüfung, Rendering und SMTP-Versand; Studio erhält
  den Passwortlink nie.

### Distributionsgrenze Studio und SSF

Die Workspace-Einträge der benannten Profile und die Auswahl für das Artefakt kommen aus dem validierten Host-Katalog. Die manuelle Deklaration eines Workspace-Plugins erfolgt daher ausschließlich in `apps/sva-studio-react/plugin-catalog.json`. Die Manifestprüfung und Profilzuordnung für installierte Pakete erfolgen über die bestehende Installationsauflösung. Deaktivierte Vorschauen bleiben in der Modulübersicht sichtbar.

Browser-, Server-, Job-, Mainserver- und IAM-Eingaben werden am Build-Zeitpunkt profiliert: `studio` enthält kein SSF, `ssf` ausschließlich SSF und Media. Der bestehende Build kann zusätzlich eine explizite Workspace-Plugin-Menge annehmen. Der Plugin-Katalog erzeugt daraus die statischen Registries; Media bleibt eine Host-Funktion und ist keine Plugin-ID. Das Laufzeit-Manifest hält die normalisierte Auswahl und ihren Fingerabdruck fest.

### Content-Mutationsbeiträge

`@sva/plugin-sdk` beschreibt und validiert `ContentTypeDefinition.mutations` für Löschen und Statuswechsel. Die Plugin-Browser-Einstiege binden ihre bestehenden API-Clients; die Studio-Katalogmaterialisierung übernimmt ausschließlich diese zusätzlichen Fähigkeiten bei ansonsten übereinstimmenden Descriptor-Metadaten. Die gemeinsame Inhaltsliste konsumiert die Beiträge ohne fachtypabhängigen Mutationsdispatch.

## Bus-API-Key-Verwaltung

`packages/auth-runtime/src/iam-instance-registry/bus-api-keys.ts` bindet persönliche Session, vorhandene Root-/Rollen-/CSRF-/Fresh-Reauth-Guards und Registry an. `bus-api-client.ts` kapselt den veröffentlichten Bus-Vertrag. Das bestehende Auth-Routing registriert die vier Endpunkte; `iam-api-instance-bus-keys.ts` und die Karte im Bereich Betrieb konsumieren sie. Die Karte bleibt die instanzgebundene Mount-Grenze; lokale Dateien für Zustand und Mutationen, Tabelle und Dialoge teilen die Darstellung ohne zusätzliche Zustandskopien auf. Core führt Metadaten-/Einmalantwort-Typen und die UTC-Datumsarithmetik.

## Stille Mainserver-Credential-Wiederherstellung

Der vorhandene POST-Projektionsrefresh in der App autorisiert Content-Typ und Actor und reserviert den einmaligen Versuch im persistierten accountgebundenen Sync-State. Die Auth-Runtime ergänzt in `iam-organizations/organization-mainserver-recovery.ts` die eng begrenzte lokale Rücksicherung über vorhandene Keycloak-Reader, Verschlüsselung, Binding-Sperren und Audit. Die Datenbank bleibt Organisations-Laufzeitquelle; weder ein neuer Dienst noch ein Recovery-Credentialgeber entsteht. Die bestehende Inhaltsoberfläche zeigt bei verbleibenden Fehlern sichere kopierbare Supportangaben; weitere Details stehen im [Mainserver-Runbook](../development/runbook-sva-mainserver.md).

## Minimale Medienorganisation und Scan-Gate

Tags erweitern das vorhandene Asset-Metadatenfeld und die instanzbezogene Suche ohne eigene Taxonomie. Der gemeinsame Picker nutzt bei Suchtext/Tag die bestehende Host-API. `iam-media/clamav.ts` ergänzt den konkreten ClamAV-Protokollaufruf in der vorhandenen Medienverarbeitung; Quarantäne und geschützte Ausgaben liegen auf demselben S3-Dienst in einem separaten privaten Bucket. Maßgeblich ist [ADR-068](../adr/ADR-068-clamav-als-virenscanner-fuer-medienuploads.md); die Scan-Aktivierung bleibt eine gesonderte Betriebsabnahme.

### Interne App-Katalogbasis (Abschnitt A)

Formatversion und Quellenrevision sind getrennt. Migration 0126 erlaubt mehrere unveränderliche Manifest-UUIDs je Vertrag und Formatversion, dedupliziert über den Inhaltsdigest. Der vorhandene globale Entwurf wählt den aktuellen Stand. Core prüft bei Format 2 den bekannten App-/Funktionsvertrag und sichere Schlüsselbäume statt einer einzigen erlaubten Inhaltsprüfsumme; neue normale Beschriftungen sind Daten. Alte Releases bleiben an ihre ursprüngliche Manifest-UUID und die exakten gespeicherten Prüfsummen gebunden. Import und kommunaler Basiswechsel erhalten Redaktion, Übersetzungen und gewählte Zielsprachen.

`packages/core/src/app-translations.ts` enthält den frameworkunabhängigen Manifest-/Wert-/Platzhaltervertrag, deterministische JSON-Kanonisierung, Prüfsummen und die Zusammenstellung vollständiger Sprachsätze. `packages/data-repositories/src/app-translations.ts` implementiert Import, Draftbearbeitung, sprachbezogene Overrides/Reset, Korrekturbestätigung, gepinnte globale Basen und lokale Versiegelung innerhalb der vorhandenen PostgreSQL-Transaktion. Drei Fachbestände aus Migration 0107 genügen; keine zweite Queue oder Tabelle pro Sprache.

Die Fassade `executeAppTranslationOperation` aus `@sva/auth-runtime/server` wird seit Abschnitt 2C über den schmalen UI-Handler `/api/v1/iam/app-translations` angebunden. Sie nutzt bestehende Session-/CSRF-/Root-Guards und tenantseitige Actionprüfung, bindet die Organisation an die gespeicherte Session und öffnet erst danach den Repositorypfad. Root-Administratoren im verifizierten Plattformkontext verwalten die globalen Standards/Manifeste nach der bestehenden Root-Policy; für zusätzliche Sprachfassungen sind tenantseitig `app-translations.catalog.read`, `app-translations.catalog.write` und `app-translations.catalog.publish` getrennt autorisiert, Manifestimport bleibt der Plattform vorbehalten. Der Zustand `sealed` besagt ausschließlich lokale Unveränderlichkeit. Den lokalen Editor liefert 2C, die DeepL-Einrichtung 2E; Dynamische Inhaltsübersetzungen, Main-Server-Publikation und App-Build folgen in weiteren Abschnitten, ihr Vertragsabgleich bleibt offen.

### Mehrsprachigkeit: lokaler Pluginanschluss (Abschnitt 2B)

`packages/plugin-app-translations` registriert das optionale Modul `app-translations` im vorhandenen Studio-Plugin-Katalog. Descriptor, Browserentry und Jobentry sind getrennt. Der Host führt den kommunalen Katalog unter „App → App-Texte“; die bisherige Pluginroute leitet nach ihrer Zugangsprüfung dorthin weiter. Modul-IAM liefert die drei kommunalen Katalogrechte für die vorhandene Systemadministratorrolle ausschließlich im regulären Modulabgleich nach Zuordnung. Globale Standards und Manifestimport bleiben beim bestehenden Plattformguard.

Die interne Sessionfassade prüft zusätzlich den aktuellen hostseitigen Pluginzugang, bevor sie zusätzliche kommunale Sprachfassungen öffnet; deutsche Hostzugriffe verwenden eigene Rechte ohne Pluginpflicht. `readAppTranslationsLocalReadiness` prüft aktive Instanz, Katalogschema und registrierten DeepL-Typ. Providerbereitschaft stammt aus der aktuellen Instanzschnittstelle, nicht aus Runtime-Secrets. Der Host injiziert ausschließlich Marker in den Pluginjob; eine fehlende Anbieterbereitschaft degradiert den lokalen Status und lässt Einrichtung/Diagnose erreichbar.

Die bestehenden SQL-Übergänge erhalten bestätigte Suspendierung bei anschließender Modulabwahl ohne neuen Pendingauftrag und bewahren bei Wiederzuordnung `suspended` bis zum bestätigten Abschluss. Beide Zuordnungswege sind mit PostgreSQL und `iam_app` geprüft. Der Pluginhandler unterstützt lokale Suspendierung und Reaktivierung mit echten Schema-/Anbieternachweisen. Fehlender Anbieter degradiert die Bereitschaft und erlaubt die Einrichtung nach erfolgreicher Reaktivierung; fehlendes Schema blockiert. `localOnly` bestätigt keine Remoteabschaltung. Publikations-/Appintegration bleibt in späteren Abschnitten.

### Mehrsprachigkeit: lokaler Katalogeditor (Abschnitt 2C)

Ein gemeinsamer Editor aus `@sva/plugin-app-translations` bedient die kommunale Route `/app-texts` und den Root-Pfad `/admin/app-translations`. Vorhandene Studio-UI-Komponenten, Plugin-i18n und SDK-HTTP-/CSRF-Helfer werden wiederverwendet. Der Browservertrag `@sva/plugin-sdk/app-translations` exportiert die bestehenden Core-Typen/-Validatoren; keine direkte Plugin-Core-Kante und keine Serverimporte im Browser.

Die Sessionfassade bleibt Autorisierungsgrenze für Übersicht, Entwurf, JSON-Manifestimport, sprachbezogene Bearbeitung/Reset/Korrektur, expliziten Basiswechsel und lokale Versiegelung. Metadatenlisten ergänzen das vorhandene Repository; kein neues Datenmodell. Eine einzelne synthetische Fixture im Plugin-Testbereich dient dem ausdrücklich ausgelösten Testimport. Keine automatische Befüllung, maschinelle Übersetzung oder externe Veröffentlichung.

### Deutsche App-Textbasis und Sprachverwaltung (Abschnitt 2D)

Das optionale Host-Modul „App“ schaltet die kommunale Redaktion pro Instanz frei. `/app-texts` akzeptiert das Leserecht für deutsche App-Texte oder bei aktivem Mehrsprachigkeitsmodul das Übersetzungsleserecht. Deutschpflege und Übersetzungsaktionen verwenden weiterhin ihre jeweiligen Katalogrechte. Die Sprachwahl erscheint für eingerichtete und im Entwurf übernommene Zielsprachen. Root pflegt unter `/admin/app-translations` ausschließlich deutsche Standards. Derselbe Katalogeditor/Repositorybestand liefert für die Bearbeitung eine serverseitig begrenzte deutsche Projektion; Deutsch-only-Prüfstände benötigen keine Fremdsprachen. Die Liste und unveränderliche Vorschau gesicherter Textstände zeigen alle Sprachfassungen als lesbare Vorschau desselben autorisierten Instanz-/Organisationsscopes, auch wenn eine Sprache inzwischen deaktiviert ist. Diese historische Leseansicht erweitert keine Schreib- oder Übersetzungsrechte. Der Pluginmodus bearbeitet ausschließlich aktuell freigegebene Fremdsprachen mit eigenen Pluginrechten und dem bestehenden Zugangsvertrag. Deutsch und Übersetzungen teilen sich den Katalog. Ohne aktive Organisation pflegt ein Systemadmin mit den jeweiligen Katalogrechten den Instanzkatalog. Bei aktiver Organisation gilt der Organisationskatalog.

Seit Abschnitt 2E liegen Sprachwahl und Anbieterprüfung im bestehenden instanzgebundenen DeepL-Schnittstellendatensatz. Die Root-Sprachroute/-API und beide Sprachtabellen aus 0108 sind durch Migration 0109 abgelöst; Altzuordnungen bleiben als Rollbackdaten erhalten. Einrichtung erfordert `integration.manage`, aktuelle Instanz und zugewiesenes zugängliches Modul. Die Sprachabfrage ist ausdrücklich, begrenzt und an die exakte gespeicherte Konfigurationsrevision gebunden. Der API-Key bleibt verschlüsselt und serverseitig; feste offizielle Hosts und Redirectsperre verhindern eine frei wählbare Übermittlung. Es gibt keinen gemeinsamen Environment-Key. Neue abhängige Katalogmutationen verlangen eine geprüfte Konfiguration und ausgewählte technisch unterstützte Sprachen unter Transaktionssperre. Einrichtung und bestehende autorisierte Texte bleiben bei Providerstörungen erreichbar. Automatische feste Textübersetzung wird durch Abschnitt 2F ergänzt; Main-Server-/Appauslieferung und Studio-Lokalisierung bleiben offen.

### Feste App-Texte per instanzgebundenem DeepL-Auftrag (2F)

Der bestehende Katalogentwurf erhält durch Migration 0110 nur die JSONB-Standardebene `machine_standard_values_by_locale`. `values_by_locale` bleibt die eigene Ebene. Quellart, Quelldigest und konkreter DeepL-Zielcode bestimmen die Frische; alte Korrekturen behalten ihre bisherige Bindung. Reset legt den Standard frei. Lokale Versiegelung prüft Frische und Vollständigkeit, verändert alte Releases nicht und liefert nichts an Apps aus.

`auth-runtime/src/app-translations-jobs.ts` verwendet vorhandene Studiojobs und Graphile; das Plugin registriert `app-translations.catalog-translate` mit dediziertem Start. Der Host injiziert nur den Ausführungscallback. Start und Enqueue sind atomar unter Draftsperre, Statusabfragen binden Instanz, Organisation und Vertrag. Die bestehende Queue serialisiert je Instanz. Gepinnt sind Actor, Scope, Draft, Manifest, unveränderliche Basis, Lifecycle, Credentialrevision und Zielabbildung; Queuepayloads tragen keine Texte oder Secrets. Rechte werden im Worker mit dem vorhandenen direkten SQL-Lesepfad innerhalb der aktuellen Transaktion erneut aufgelöst.

Vor Anfrage und Commit werden Claim/Attempt/Worker, Heartbeat, Abbruch, aktive Mitgliedschaft und Konfiguration erneut geprüft. DeepL-I/O liegt außerhalb der Schreibtransaktion. Werte, Revision und Jobcheckpoint committen gemeinsam; die bestehende Jobsteuerung bewahrt auch direkt gespeicherte Checkpoints nach Fehlern. Nach externem Edit kein Rebase. Maximal 50 Einheiten/100 KiB je Anfrage, 30 Sekunden, 4 MiB Antwort und drei Jobversuche. Platzhalter und literale Tags werden reversibel geschützt und positionsbezogen validiert; Arrays werden erst vollständig geschrieben. Vor Commit kann eine Wiederholung erneut Anbieterkosten verursachen; nach Commit werden fertige Batches nicht erneut angefordert.

### Manueller App-Textdownload (Abschnitt 2G)

Der vorhandene Session-Katalogpfad bietet mit `downloadTexts` eine lesende Dateiausgabe für eine explizite kommunale Release-ID. Das Repository bindet sie an Instanz, Organisation, gespeichertes Manifest und unveränderliche Release-Metadaten. `core/src/app-translations-texts-export.ts` prüft das bekannte App-Format, alle Sprachprüfsummen und Vollständigkeit, bevor eine gemeinsame `texts.js` ausgegeben wird. Kein Provider-, Job-, Schreib- oder Publikationspfad wird ausgeführt. Der gemeinsame Editor verwendet denselben Download; die deutsche Editorprojektion begrenzt den historischen Export nicht.

Die versionierte Formatdefinition erhält in Format 1 die bisherigen 22 Textfunktionen; Format 2 für App 5.0.0 enthält 29 Funktionen einschließlich expliziter Pluralzweige sowie sprachlokale Verweise und Runtime-App-Namen. `textsByLocale`, `texts` und `setTextsLocale()` erlauben eine zentrale Sprachwahl bei unveränderter Zugriffssyntax. Die Datei speichert keinen React-Zustand. Der inzwischen autorisierte App-Bootstrap setzt die gespeicherte Locale vor dem Laden der App-Module. Die Sprachwahl kündigt den Neustart einschließlich möglicher ungespeicherter Eingaben an und lädt nach Bestätigung neu; dadurch werden auch Modulkonstanten aktualisiert, ohne Abonnements in allen Verbrauchern einzuführen. Beim Import einer neuen Ausgangsbasis bleiben bestehende Sprachen und gespeicherte Werte erhalten. Ausgemusterte Schlüssel werden im Entwurf behalten, aber nur aktive Manifestpfade aufgelöst und exportiert. Gesicherte Stände bleiben unverändert.

### Begrenzter technischer Nachrichten-Übersetzungsdienst

`auth-runtime/src/app-translations-service.ts` ergänzt den getrennten technischen POST-Handler für `news-v1`, `global-settings-v1` und `static-html-v1` (Deutsch in die pro Instanz freigegebenen Zielsprachen), ohne Session-Katalogrechte oder persistente dynamische Inhalte. Er nutzt JWT-Verifikation, die ausdrücklich erwarteten Identitätsmetadaten an der bestehenden Main-Server-Schnittstelle, die bestehende instanzgebundene Schnittstellenverbindung und den DeepL-Adapter. Der Main-Server behält Jobs, Retry und dynamische Ergebnisse. Aktueller Modul-/Sprach-/Konfigurationsstand wird vor Anbieterarbeit und Antwort geprüft. Der bestehende Modulabgleich übermittelt die Sprachauswahl an den Main-Server. Die Demo-Instanz in Studio Dev nutzt hierfür den Staging-Mainserver. Dieser bindet die Demo-Kommune an das separat konfigurierte Studio-Dev-Gateway und übernimmt im ersten bestätigten Abgleich die Sprachliste. Die App liest dort die verfügbaren Sprachen, und der erste Inhaltsabruf kann eine Übersetzung anstoßen. Bei statischen HTML-Seiten sendet Studio die sichtbaren Textsegmente einzeln an DeepL und baut die Absatzstruktur aus der validierten Antwort wieder auf. Der Main-Server setzt die übersetzten Texte wieder in die ursprünglichen HTML-Knoten ein und behält deren Struktur und Attribute bei. Die reale Eignung/Audience des vorhandenen Dienstausweises ist keine durch diese Implementierung belegte Betriebsfreigabe. Details und Grenzen: [ADR-070](../adr/ADR-070-mainserver-uebersetzungsdienst-an-bestehender-verbindung.md).

## Baustein Gutscheine

`@sva/plugin-vouchers` stellt Redaktion und Nutzungsanzeige über Plugin-SDK und Studio-UI bereit. Der vorhandene Mainserver-Adapter übernimmt vollständigen POI-Roundtrip, Autorisierung, Vorbereitung und Readback. Host-Historie, Idempotenzspeicher, Core-Referenzen und Medienservice werden wiederverwendet; es entsteht keine eigene Gutschein-Datenbank. Siehe [Gutscheinreferenz](../reference/vouchers.md).

## Fehlerkorrelation für Studio-APIs

Der App-Dispatcher in `apps/sva-studio-react/src/server.ts` finalisiert Antworten geschützter Studio-APIs und Exceptions mit derselben `X-Request-Id` im Response-Header und im strukturierten Ergebnisereignis. `@sva/plugin-sdk` bewahrt die Referenz als nicht-enumerable Fehler-Metadaten; die News- und Event-Editoren reichen sie an die gemeinsame Save-Feedback-Komponente für eine lokalisierte, kopierbare Supportreferenz weiter. Der Monitoring-Handler und der Browsermelder sind app-eigene Adapter; sie schreiben ausschließlich whitelisted Fehlercodes und IDs in den bestehenden Server-Logger. Der externe SVA Mainserver und dessen API-Verträge sind davon unabhängig.

## UI-Zugriff und Principal-Bereitschaft

`EffectiveAccessProvider` veröffentlicht den einzigen aktuellen Browser-Snapshot für Route-Guards und Aktionen. `OrganizationContextProvider` bindet Antworten an Identität und Requestgeneration und enthält eine sichere Mainserver-Readiness-Projektion je Mitgliedsorganisation sowie für den persönlichen Principal. Die Projektion enthält nur einen Status, keine Credentials. Standard-Content-Editoren konsumieren diesen Status über die vorhandene Principal-Control; serverseitiges Mainserver-Enforcement bleibt unverändert.

### Relationale Waste-Tour-Fraktionen

`@sva/waste-management-runtime` besitzt die Tabelle `waste_tour_fractions` und den atomaren DB-Upsert `upsert_waste_tour(...)`. Kalender und Erinnerungen lesen dieselbe relationale Zuordnung; der äußere Vertrag `wasteFractionIds` bleibt unverändert. Während der begrenzten Expand/Contract-Migration bindet ein DB-Trigger alte Array-Schreiber an die Beziehungstabelle an. Details zu Fremdschlüsseln, Reihenfolge und Entfernung der Brücke stehen in der [Schemaübersicht](../development/studio-db-schema.md). Es entstehen keine zusätzlichen Packages oder Services.

Die Fraktions-Einzellöschung erweitert denselben Pfad um eine serverseitige Auswirkungsvorschau
und drei ausdrückliche Varianten: Zuordnungen entfernen, betroffene Touren kaskadierend löschen
oder Quelle durch eine aktive Zielfraktion ersetzen. `waste-management-contracts` besitzt die
Vorschau- und Bestätigungsverträge, `plugin-waste-management` den vorhandenen Löschdialog und
`waste-management-runtime` Snapshot, Konfliktprüfung und Transaktion. Die Konfliktprüfung nutzt die
bestehende Terminmaterialisierung mit einem vollständigen begrenzten Jahresbereich. Neue
Dienste, Tabellen und alternative Berechnungswege entstehen nicht. Bedienung und Grenzen:
[Waste-Referenz](../reference/waste-management-tour-gueltigkeit.md#abfallfraktion-löschen-oder-ersetzen).

### Gemeinsame Studio-Mailvorlagen

`iam.instance_mail_templates` speichert Einladung und E-Mail-Bestätigung mit
monotoner Quellrevision, Synchronisierungsstatus und zuletzt bestätigtem
Realm-/Textsnapshot. Migration `0111` übernimmt die bisherigen Instanzvorlagen
und entfernt deren alte JSONB-Spalte. Allgemeine Vorlagen für beide Anlässe liegen im vorhandenen serverweiten Bestand
`iam.server_account_invitation_templates` unter getrennten Schlüsseln. Die bestehende
Einladungsvorgabe bleibt erhalten. Je Anlass gilt der Instanz-Override vor der allgemeinen
Studio-Vorlage. Danach greifen bei der Einladung das aktive Keycloak-Theme und bei
Bestätigungen der eingebaute SVA-Standard.
Die Templates-Seite bearbeitet beide allgemeinen Standards. `@sva/core` kompiliert sichere deutsche
Betreff-, Plaintext- und HTML-Texte; `@sva/auth-runtime` besitzt den gemeinsamen
Abgleich über den Registry-gebundenen Tenant-Admin-Client. Die bestehenden
Editoren nutzen dieselbe Vergleichsanzeige. Keycloak rendert und versendet weiter
selbst; es entstehen weder Mailworker noch zusätzliche Versandabläufe.

## SSF localized legal content

The existing `@sva/plugin-ssf` v2 runtime-content editor and JSON repository own optional localized consent, release, and recording-status texts. System templates and tenant overrides reuse the current administration routes, transaction boundaries, sanitizer, and canonical content revision. Legal source languages are independent of offered guest languages. No new table, service, or recording-control component is introduced. See the [content-editor documentation](../development/ssf-v2-inhaltsverwaltung-ui.md#separate-consent-and-recording-release-texts).

Die Designmigration der übrigen Plugins erweitert diese Zuständigkeit um den
zentralen `StudioSwitch` sowie tatsächlich benötigte Tab-Icons. Events, POI und
Waste delegieren Tabnavigation und Panel-Lifecycle an `studio-ui-react`;
fachliche Panelaktionen, Formulare, URL-Zustand und Ressourcenrechte bleiben im
Plugin. Katalog/SSF und Kategorien konsumieren dieselben vorhandenen Controls;
eine zusätzliche SDK-Fachmodell- oder Provider-Schicht entsteht dadurch nicht.

Die fortgesetzte Elementmigration verschiebt auch die vorhandene Host-Card-
Basis und die einfache Host-Suchauswahl in `studio-ui-react`. App-Importpfade
bleiben dünne Reexports; der Host-Switch konsumiert `StudioSwitch`. Native
Radio-Eingaben und DayPicker-Kalender werden gemeinsam komponiert. Die SDK-
Locale-Auflösung wird wiederverwendet; zusätzliche globale Form-State- oder
Provider-Schichten entstehen nicht. Waste behält Terminberechnung,
Berechtigungsentscheidungen, Entwürfe und Verschiebungslinks; mobile Listen
und Kalendergitter lesen dieselben berechneten Terminobjekte.

## Baustellenplugin

`@sva/plugin-construction-sites` liefert Fachschema, Listenansicht und Editor. Die Listenansicht erhält ihre Zeilen und den Abgleichstatus über die registrierte Host-Projektion. Der Host wendet Titelsuche, Kategorienfilter und Zeitraumüberlappung vor der Seiteneinteilung an. Browser und Studio-Mainserver-Adapter validieren an ihren jeweiligen Eingangsgrenzen. Gemeinsame Vertragsfixtures prüfen die Kompatibilität. Der Server benötigt kein optionales Fachplugin zur Laufzeit. Siehe [Baustellenreferenz](../reference/construction-sites.md).

Der Mainserver liefert `useOnlyTimeDescription` in Datumsrelationen als Zeichenkette. Die Adapter für Baustellen und Stellenanzeigen wandeln diese für die GraphQL-Mutation in einen booleschen Wert um und vergleichen beim Rücklesen weiterhin im Leseformat.

## Stellenplugin

`@sva/plugin-jobs` liefert Fachschema, Liste, Editor, Medienanbindung und eigene `jobs.*`-Rechte. Der Studio-Mainserver-Adapter besitzt einen unabhängig validierten Eingangsvertrag; browserseitige Kompatibilität wird mit gemeinsamen Fällen geprüft. Der Host ergänzt ausschließlich die bestehenden Katalog-, Routing-, Principal- und Projektionspfade. Siehe [Stellenanzeigenreferenz](../reference/jobs.md).

## SSF recording configuration and identity boundary

- `plugin-ssf/content-v2-recording` validates sparse administrative drafts and
  resolves complete effective recording policy before runtime revision hashing.
  It runs outside the generic content merge so `recording.enabled` is retained.
- The mounted SSF editor manages policy, inheritance and localized consent/resume
  text. Root policy conflicts list affected tenants without discarding the draft.
- Core/IAM persists managed account competence and supplies live, decrypted
  display labels and effective tenant-wide grants through the existing host
  server-factory composition. SSF receives a reader capability, not IAM database
  access. The exported `plugin-ssf/server` entry binds the directory handler;
  the separate lifecycle module retains its job handlers.
- SDK module metadata and both host bootstrap paths retain administrator grant
  exclusions. Configuration administration is not a recording grant.
- Core/IAM and its existing realm provisioning workflow own authentication policy
  application; SSF continues to enforce its own sensitive-action step-up.

The ownership decision and release boundary are recorded in
[ADR-071](../adr/ADR-071-recording-policy-and-tenant-authentication.md).

## Baustellengeometrie im Studio

Die Baustellendetailabfrage prüft die importierte GeoJSON-Geometrie unter `payload.geometry`. Die Vorschau liest Zeitfenster und Quellenlinks auch aus den Relationen `dates` und `webUrls` desselben GenericItem. Die vorhandene MapLibre-Instanz stellt die importierte Geometrie als Quellenebene dar. Terra Draw verwaltet die im Studio gezeichneten Formen im Formular.

Das bestehende Baustellenplugin ergänzt seinen MapLibre-Kartenpfad lokal um Terra Draw und eine Koordinatenansicht. Der Studio-Mainserver-Adapter besitzt eine unabhängige Geometrievalidierung. Im Studio gezeichnete Strecken und Flächen speichert der Adapter unter `payload.constructionSiteGeometry` im selben GenericItem. Nach Nutzerfestlegung wird das alte CMS nicht mehr für Baustellen verwendet. Die Erweiterung verwendet deshalb den unveränderten Mainserver und übernimmt Erhalt sowie Schlüsselentfernung im vollständigen Studio-Payload. Siehe [Baustellenreferenz](../reference/construction-sites.md).

### Lokale Instanzlöschung

Die Instanzverwaltung führt den bestätigten `instance.delete`-Pfad vom bestehenden
Root-Admin-UI über Routing und Auth-Runtime zum Instanz-Service und zur
`SECURITY INVOKER`-Datenbankfunktion `iam.delete_studio_instance`. Die bestehende
Scoped-Transaktion deaktiviert für diesen Aufruf die Aktivierungs-Reconciliation
und deren externe Lifecycle-Follow-ups. Die Löschung benötigt keine neuen Packages,
Worker oder Provider. Mainserver, Keycloak, Objektspeicher und externe
Plugin-Datenbanken gehören ausdrücklich nicht zu ihrer Mutationsgrenze.

### Sicherheitsgrenzen der bestehenden Adapter

`auth-runtime` besitzt den aktuellen Lifecycle-Read für persönliche Bearer-Zugriffe sowie die gefilterten Rollen-/Permission-Reads. Das vorhandene Rate-Limit-Modul besitzt zusätzlich ein atomar befristetes Redis-Budget pro Geocoding-Tenant. Der vorhandene `server-runtime`-Transport bindet DNS-/IP-Prüfung an den tatsächlich verwendeten Socket; der enge Geocoding-Export erlaubt HTTP und die bestehende explizite private Server-Ausnahme, während `fetchPublicHttps` strikt bleibt. Der öffentliche HTTP-Adapter begrenzt eingehende Bodies auf 65.536 Bytes. Der Reminder-Page-Handler hasht DOI-Rohsecrets immer, ohne gespeicherte Digests als Bearer zu akzeptieren. Es entstehen keine neuen Packages oder Services.

## Suchplugin und Host-Anbindung

`packages/plugin-search` besitzt Descriptor, das einzige Suchfeld im Header, die Ergebnisseite mit vorhandener `StudioDataTable`, validierten Such-/Sortierzustand, Meilisearch-Kandidatenabfrage und Zählablauf. Die Sortierung erfolgt nach der Autorisierung und vor dem Paging. Das konkrete Host-Wiring in `search-mainserver.server.ts` verwendet bestehende Mainserver-Detaildispatcher, Typregistry und effektive Permissions. Der Host materialisiert Route und Serverhandler; es entsteht weder ein weiteres Suchpackage noch eine allgemeine Header- oder Autorisierungsplattform.

Das Studio zeigt unter `/modules` den validierten Plugin-Katalog, Host-Module und die versionierte Planungsvorschau. `/modules/$packageId` führt zu Zweck, Verfügbarkeit, ausgelieferter Version und berechtigungsabhängigen Einstellungen. Die Instanzzuweisung verwendet den bestehenden IAM-Pfad.

Suchverweise werden in den Sucheinstellungen bearbeitet. Der Host persistiert Änderung, Audit und Studio-Job in derselben mandantengebundenen Transaktion. Der Worker projiziert Suchbegriffe getrennt von den Mainserver-Indizes. Vor dem gemeinsamen Filter-, Sortier- und Paging-Ablauf bestätigt der Host Status, Mandant und Revision in PostgreSQL.

## Kommunaler Anwendungsarbeitsplatz

Das optionale Plugin `application-workspace` ergänzt einen Einstieg „Anwendungen“ in der Kopfzeile. Alle angemeldeten Nutzer einer wirksam aktivierten Instanz erhalten denselben instanzweiten Katalog; einzelne Zielanwendungen prüfen ihre Rechte selbst. Die Übersicht `/plugins/application-workspace` verwendet die bestehende Shell ohne Seitenleiste, während die Einstellungsseite das normale Layout behält. Die Studio-Kachel ist fest an erster Stelle und führt nach `/`.

`@sva/plugin-application-workspace` besitzt Kachelvalidierung, Sprach-Fallback, UI und fachliche Handler. Der Host bindet Sitzungen, Instanzkontext und Persistenz an. `iam.application_workspace_settings` speichert Kacheln und Version; Host-Schreibvorgänge und der bestehende Activity-Log-Auditpfad teilen dieselbe Transaktion. Das Plugin importiert ausschließlich öffentliche SDK-/UI-Verträge. Der Einstellungsbeitrag `settings.routeId` verweist auf eine validierte Tenant-Route desselben Plugins.

Der Anwendungsarbeitsplatz wird als externes Paket `@sva/plugin-application-workspace` aus einem eigenständigen Repository konsumiert. Header-Einstieg und Content-only-Layout stammen aus validierten Plugin-Beiträgen; der gemeinsame IconPicker und der instanzgebundene Speicher-/Audit-Adapter bleiben Host-Eigentum. Die bisherige Workspace-Kopie entfällt. Die reguläre Studio-Distribution installiert die versionierte externe Paketdatei als direkte App-Dependency mit Lockfile-Integrität und aktiviert ihren Katalogeintrag für das Profil `studio`. Derselbe Image-Digest wird über den bestehenden Build-/Promote-Pfad nach Dev, Staging und Production übernommen; die optionale Instanzaktivierung bleibt davon getrennt.

### E-Mail-Auswertung des Abfallkalender-Plugins

`waste-management-contracts` definiert die datensparsame Leseprojektion für Abos und gespeicherte Versandstände. `waste-management-runtime` liest die bestehenden Tabellen innerhalb der authentifizierten Waste-Datenquelle in einer konsistenten, rein lesenden Transaktion und maskiert Empfänger vor der API-Antwort. `plugin-waste-management` besitzt Endpunkt, Action, Route und Ansicht; die Studio-Shell gruppiert den bereits autorisierten Navigationseintrag unter Monitoring. Es entstehen keine Tabellen, Versandpfade oder eigenen Logging-Dienste. Bedienung und Grenzen beschreibt die [Waste-Referenz](../reference/waste-management-tour-gueltigkeit.md#e-mail-abos-und-versand-auswerten).

## SSF administration page composition

`plugin-ssf` contributes five tenant and three root pages with the existing scope
and action checks. Its current content repository remains the owner of the JSON
aggregates. The SDK supports one optional application group level and an explicit
editor-leave route marker; flat plugins remain unchanged. Both host distributions
mount the existing editor boundary for marked routes. No new package or service
is introduced. Field ownership and compatibility remainders are documented in
[SSF administration](../development/ssf-v2-inhaltsverwaltung-ui.md).

### SSF-Feedbackauswertung

Im Anwendungsmenü von Smart Speech Flow gibt es getrennte Einträge für die Feedbackauswertung und
die Konfiguration des Fragebogens. Die Seite mit den Ergebnissen und ihr Server-Handler setzen
die Mandantenberechtigung `ssf.feedback.review` voraus. Studio leitet den Lesezugriff über den
bestehenden Token-Austausch mit dem SSF-Gateway weiter. Das Gateway prüft die Berechtigung der
anfragenden Person und ermittelt den Mandanten aus dem verifizierten Token-Aussteller. Für die
Fragebogenkonfiguration gelten weiterhin die bestehende Route und ihre Aktionen. Das Gateway
aggregiert die Ergebnisse, protokolliert Zugriffe und übersetzt Freitext bei Bedarf ins Deutsche.
Der Browser erhält Freitext nur beim berechtigten Abruf einer Einzelantwort.

### Studio-Release-Changelog

Die App-Seite `/changelog` ist über den Sidebar-Footer für alle angemeldeten Nutzer erreichbar.
Der app-lokale Handler `studio-release-notes.server.ts` liest über den bestehenden Server-Dispatch
reguläre Studio-Releases aus dem festgelegten GitHub-Repository. Er liefert nur Version, Titel,
Veröffentlichungsdatum und Notes an die UI. Release-Erzeugung und Deployment-Prozesse bleiben
unverändert; die Anzeige wird nicht mit dem laufenden Image abgeglichen.

### Standard Redakteur

Der Core-Permission-Katalog besitzt die redaktionelle Action-Auswahl und deren Scopes. `data-repositories` erzeugt die löschbare Rolle atomar mit dem Mandanten und ergänzt ihre Core-/Modulgrants ausschließlich bei noch vorhandener Rolle. Migration 0116 übernimmt den einmaligen Bestand. `iam-admin` klassifiziert alle gescopten redaktionellen Actions als Datensatzrechte; die Mainserver-Mutations- und Resource-Access-Pfade erzwingen die vorhandene exakte Ownership-Prüfung. Es entstehen keine neuen Packages, Services oder Verwaltungsendpunkte.

### Mapstick im bestehenden Karten-/Geocoding-Pfad

- `map_geocoding` bleibt eine externe, mandantengebundene Schnittstelle. Die optionale
  Serverkonfiguration `SVA_MANAGED_MAPSTICK_URL` richtet sie in eigenen Installationen
  automatisch ein; allgemeine Studio-/Standalone-Installationen besitzen keinen
  Default auf den SVA-Kartenservice. Bestehende Mandanten werden beim ersten Zugriff,
  neue im vorhandenen Provisionierungsschritt bedient. Bestehende explizite
  Mapstick-Einstellungen werden nicht überschrieben; ein Geoapify-Default wird mit
  Erhalt seiner Aktivierungs-/Budgetflags ersetzt. Ein Custom-Default bleibt erhalten.
- Photon wird im bestehenden Host-Adapter in SDK-Adressen normalisiert. Plugins
  erhalten nur Host-Operationen und denselben Konfigurationsvertrag.
- Der bestehende Map-Geocoding-Dispatcher stellt unter
  `/api/v1/iam/map-geocoding/mapstick/` genau bekannte Style-, Sprite-, Glyphen- und
  PMTiles-Ressourcen bereit. Der Service bleibt extern; diese Weitergabe überbrückt
  den fehlenden CORS-Zugriff und vervollständigt die MapLibre-Styles.
- Die vorhandene gemeinsame Karten-UI bietet OSM Standard, OSM Bright, Basic, 3D und
  Fiord. Die MapLibre-Instanz bleibt beim Stilwechsel erhalten. Der Baustelleneditor
  übernimmt die nativen `td-*`-Zeichnungsquellen/-ebenen in den neuen Stil und erhält
  dadurch auch noch nicht gespeicherte Zeichenstände und die Undo-Historie.

Die Plugin-Bindings liefern der gemeinsamen Karten-UI die Übersetzungsfunktion und
den vom SDK abgeleiteten, konto-/mandantengebundenen Präferenzschlüssel. Die
UI-Bibliothek greift nicht auf den breiten Plugin-SDK-Einstieg zu; die neutralen
Kartenstil- und Ressourcenpfadkonstanten gehören zum vorhandenen Core-Vertrag für
externe Schnittstellen.

## Bausteine der SSF-Aufzeichnungsverwaltung

Das SSF-Plugin stellt die beiden geschützten Routen, lokale WebCrypto-Funktionen und Serverhandler mit festen DTOs bereit. Der Auth-Runtime-Dispatcher bindet die Gateway-Capability an den aktuellen Request. Die Runtime prüft Sitzung, Realm, Mandant und Benutzer, tauscht das Access-Token und ruft den fest konfigurierten Gateway-Origin auf.

## Statische Seiten

Das optionale Plugin `static-pages` verantwortet Variantenübersicht, Onepager und Detailtabs. Der Host projiziert die Metadaten der Mainserver-Varianten für die gemeinsame Inhaltsliste und speichert Studio-Zuordnung und Historie. Er autorisiert Aktionen und vermittelt HTML-Operationen an den typisierten Mainserver-Adapter. [Fachreferenz](../reference/static-pages.md)

### Plugin-Version und Freigabe

Die Studio-Modulübersicht verwendet den normalisierten Plugin-Katalog als Quelle für Produktstatus und ausgelieferte Plugin-Version. Sie öffnet anhand dieser Version den Plugin-Changelog. Die Mandantenaktivierung bleibt Teil des Modulvertrags.

## Messstellen

Das optionale Paket `measurement-stations` liefert die Detailansicht für `measurement-stations.station`, die Messnetzeinstellungen und die Anwendung Wasserkarte. Die Stammdaten liegen in `iam.contents`. Die vorhandene Projektion versorgt die Liste unabhängig von ThingsBoard. Der Host stellt dem serverseitigen Plugin begrenzte Funktionen für Geräteabrufe, Zuordnungen, Kartenstand und die lokal begrenzte Änderung von Standortdaten, Bodenart und Freigabe zur Verfügung. Die gemeinsame Inhaltskarte verwendet die Koordinaten der Projektion. Im Formular synchronisiert `useStudioLocationMap` die Markierung mit den Eingabefeldern. Das Medienfeld bietet vier gekennzeichnete Illustrationen der Demo an. Gerätezugänge verbleiben im Host. Die [Datenbankübersicht](../development/studio-db-schema.md) beschreibt die beiden ergänzenden Tabellen.

## Veranstaltungsvorlagen und Terminserien

Das Plugin `events` übernimmt Formulareingaben, Terminauswahl und POI-Suche. Die Veranstaltungsroute in `sva-mainserver` verwaltet unter `/api/v1/mainserver/events/templates` ausschließlich Studio-Vorlagen in `iam.event_templates`. RLS begrenzt die Instanz. Der Handler bindet jede Abfrage an die autorisierte aktive Organisation und prüft bei Änderungen den Organisationsbezug des geladenen Entwurfs. Lesen und Anlegen benötigen `events.create`, Änderungen `events.update`, Löschen `events.delete`. Vorlagen haben keine Inhaltsprojektion. Der SaaS-Mainserver bleibt für Veranstaltungsdatensätze, POI-Zugriff und die öffentliche Terminberechnung zuständig.
