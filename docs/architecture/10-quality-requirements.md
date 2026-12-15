# 10 Qualitätsanforderungen

Für die zentrale Mainserver-Verwaltung muss jeder aktive Mandant im Root-Inventar erscheinen, auch wenn seine Schnittstelle fehlt oder der instanzgebundene Read scheitert. Nur ein autorisierter Root-Administrator oder Service-Token mit passender Registry-Action darf lesen beziehungsweise gezielt speichern. Der Save verwendet die vorhandene URL-Validierung und bestätigt den Zustand durch Datenbank-Readback; ein fehlgeschlagener Read darf nie als `missing` gelten.

## Plugin-Aktivierungsrichtlinien

- Ein vorhandener manueller Modulzustand muss bei der Schema-Migration als aktiver manueller Override erhalten bleiben; Migration und Reconcile dürfen keine Plugin-Fachdaten löschen.
- Zwei konkurrierende Mutationen desselben `(Tenant, Plugin)` dürfen nicht beide erfolgreich sein. Genau ein transaktionaler Pfad gewinnt, der andere endet deterministisch mit `plugin_activation_state_conflict`.
- Ein manuell deaktiviertes `automatic`-Plugin bleibt über Neustart und Policy-Reconcile deaktiviert. Ein `required`-Plugin bleibt aktiv und lehnt jede Deaktivierung serverseitig mit einem stabilen Konfliktcode ab.
- Eine unveränderte Policy-Revision erzeugt weder zusätzliche IAM-Mutationen noch neue Auditereignisse. Ein geänderter effektiver Zustand synchronisiert IAM, Cache-Revision und Audit innerhalb derselben scoped Transaktionsgrenze.

## Zweck

Dieser Abschnitt beschreibt messbare Qualitätsziele auf aktuellem Stand.

## Mindestinhalte

- Qualitätsziele (z. B. Sicherheit, Wartbarkeit, Verfügbarkeit)
- Priorisierung und messbare Akzeptanzkriterien
- Bezug zu Tests, Monitoring und Quality Gates

## Aktueller Stand

### Priorisierte Qualitätsziele

1. Sicherheit/Datenschutz
2. Wartbarkeit und Nachvollziehbarkeit
3. Beobachtbarkeit und Betrieb
4. Typsicherheit und Integrationsstabilität
5. Testqualität und Verifikationsabdeckung
6. Nutzbarkeit und internationale Konsistenz
7. Performance-Effizienz

### Messbare Kriterien (IST)

- Type Safety:
  - `pnpm test:types` muss grün sein
- Lint/Build Qualitaet:
  - `pnpm test:eslint` muss grün sein
  - `pnpm nx show project sva-studio-react` zeigt explizite Targets mit definierten `inputs` und `outputs`
- Package-Boundary-Qualität:
  - alte Sammelimporte in neuen Consumer-Pfaden werden durch ESLint und Nx-Boundaries blockiert
  - `pnpm check:app-boundaries` blockiert statische Imports, dynamische Imports, `require` und Re-Exports zwischen unterschiedlichen Anwendungen unter `apps/`
  - serverseitige Zielpackages bestehen `check:runtime` und verwenden Node-ESM-konforme Runtime-Imports mit expliziter `.js`-Endung
  - `pnpm openspec validate refactor-package-target-architecture-hard-cut --strict` muss für Package-Grenzänderungen grün sein
  - `@sva/studio-module-iam` bleibt React-frei und besteht `test:types`, `test:unit` sowie `check:runtime` als serverseitig konsumierbarer Vertrags-Edge
- Unit-Test-Basis:
  - `pnpm test:unit` muss grün sein
  - isolierte App-Änderungen dürfen im PR-Pfad über `sva-studio-react:test:unit:ui|routes|hooks|server` statt über die komplette App-Suite validiert werden
  - nicht-serverseitige Änderungen unter `apps/sva-studio-react/src/lib/` gelten dabei als Bestandteil des bestehenden Hooks/Lib-Slices
  - gemischte oder nicht eindeutig klassifizierbare App-Änderungen fallen bewusst auf das aggregierte `sva-studio-react:test:unit` zurück
  - neue oder grundlegend überarbeitete HTTP-nahe Frontend-Tests nutzen `msw`; reine Modul-Mocks sind dort kein ausreichender Qualitätsnachweis
  - für geänderte kritische framework-agnostische Hotspots muss eine `fast-check`-Property oder eine dokumentierte Gegenbegründung reviewbar vorliegen
  - persönliche MCP-Bearer-Authentisierung bleibt auf explizit aktivierte Route-/Methoden-Paare begrenzt und benötigt Negativtests für Client-, Issuer-, Audience-, Ablauf- und Cookie-Fallback-Verwechslung
  - neue oder grundlegend überarbeitete Formular-Flows müssen dem RHF-/`zodResolver`-Standardpfad folgen oder als Ausnahme dokumentiert sein
- Accessibility-Gate:
  - `Quality Gates / A11y` läuft auf allen Pull Requests und auf `main`
  - Pull Requests ohne UI-relevante Änderungen enden bewusst als erfolgreicher No-op
  - UI-relevante Änderungen an `apps/sva-studio-react`, `packages/routing`, `packages/studio-ui-react` und Plugin-UI blockieren den Merge erst nach einem grünen `pnpm test:a11y`
  - der A11y-Pfad bleibt ein eigener Signaltyp und darf Build-, E2E- oder i18n-Gates nicht doppelt ausführen
- Save-Feedback-Gate:
  - normale Create- und Update-Aktionen zeigen `idle`, `saving` und den exakt zwei Sekunden sichtbaren `saved`-Zustand am gemeinsamen Save-Button
  - neue Eingaben und neue Submits bereinigen bestehende Erfolgs-Timer; veraltete Request-Abschlüsse dürfen keinen neueren Zustand überschreiben
  - technische Fehler bleiben im betroffenen Formular als Alert persistent, während feldbezogene Validierungsfehler mit ihren Controls verknüpft sind
  - Create-Routentests weisen für seitengebundene Flows den einmaligen, datensatzgebundenen Übergang zur erzeugten Detailseite nach; Reload oder ein fremder Datensatz dürfen den Erfolg nicht erneut anzeigen
  - Tests begründeter Create-Ausnahmen weisen entweder den unmittelbar aktualisierten Elternkontext oder den weiterhin erforderlichen mehrstufigen Setup-Kontext ohne Erfolgstoast nach
  - partielle Ergebnisse zeigen keinen vollständigen Erfolg und wiederholen ausschließlich sicher idempotente Teilschritte
- Aktionsfeedback-Gate:
  - destruktive Referenzflüsse prüfen Bestätigung, Abbruch, Pending-Sperre, persistenten Dialogfehler und einmaliges ressourcengebundenes Ergebnis ohne Undo
  - Host- und Plugin-Flows verwenden gemeinsame Studio-Primitives; neue browsernative Bestätigungen, globale Toast-Ketten oder parallele Basisdialoge sind unzulässig
  - Job-Kurzsicht und Monitoring lesen denselben Hostvertrag; Status- und Phasenwechsel besitzen eine höfliche Live-Region, rein numerische Fortschritte nicht
  - Cancel erscheint nur über `availableActions`, wird repositoryseitig konditional genau einmal angenommen und liefert für nicht mehr abbrechbare Jobs einen Konflikt
  - manueller Retry bleibt ohne expliziten Hostvertrag und Berechtigung unsichtbar
- IAM-Acceptance-Gate:
  - `pnpm nx run sva-studio-react:test:acceptance` läuft als separates Delivery-Gate gegen die Testumgebung
  - Bericht mit JSON- und Markdown-Artefakt wird unter `docs/reports/` geschrieben
  - `/health/ready` sowie Login-, JIT-, Organisations- und Membership-Nachweise müssen im Bericht als `passed` erscheinen
  - Vitest-Characterization sichert ohne echte Zugangsdaten den CLI-Exitcode, den redigierten Konfigurationsfehlerbericht und die feste Reihenfolge der Pflichtprüfungen; fachliche Phasen bleiben einzeln typisiert und der Einstieg bleibt eine explizite Orchestrierung
- Produktionsnahe Release-Validierung:
  - Ein optionales, manuell angefordertes Plugin-Set-Image muss vor Veröffentlichung Auswahl, OCI-Fingerabdruck, Manifest, ausführbare Plugin-Chunks und Workspace-Paketbestand konsistent nachweisen; das reguläre Push-Buildverhalten für `studio` und `ssf` bleibt erhalten.
  - Der einzige Main-Workflow `Build` muss `verify:runtime-artifact` ausführen, genau ein App-Image für `linux/amd64` veröffentlichen und dessen Digest an Dev übergeben.
  - `Promote` muss den Git-Änderungsbereich von der OCI-Revision des tatsächlich live konfigurierten Images bis `change_head`, Executor-Revision, Image-Digest und die unabhängigen Migration-/Bootstrap-Gates vor jeder Mutation prüfen.
  - Staging und Production dürfen nur `assert-none` oder `run` verwenden; `auto` bleibt auf den automatischen Dev-Promote begrenzt.
  - Vor jeder Staging-/Production-Migration oder jedem Bootstrap muss das umgebungsgebundene PostgreSQL-Backup erfolgreich und das MinIO-Objekt unabhängig verifiziert sein.
  - Bei aktiviertem Waste-Backup muss das Registry-Inventar vollständig verarbeitet sein; jeder `ready`- oder `disabled`-Tenant erhält ein verifiziertes Dump-Artefakt und tenantgenaue Evidenz.
  - Ein Waste-Restore muss vor jeder Mutation Instanz-ID, Registry-Datenbank und abgeleitete Drill-Datenbank nachweisen; ein fremdes Objektpräfix wird fail-closed abgelehnt.
  - Mutierende Production-Läufe müssen Environment-Freigabe und erfolgreiche mutierende Staging-Parität exakt desselben Digests nachweisen; ein Wartungsfenster-Verweis ist nicht erforderlich.
  - Ein Prod-basierter Hotfix darf nur einen vom belegten Production-Tag abstammenden Quell-SHA bauen. Der kontrollierte Build und vollständige E2E-Lauf müssen am exakten Controller-/Quell-SHA sowie am Run-Versuch terminal erfolgreich sein; Build und Promote prüfen Image-Digest und OCI-Revision unabhängig. Dev und `latest` bleiben vom Hotfix unberührt.
  - Ein Staging-Linienwechsel verlangt die tatsächliche Live-Revision, den vollständigen direkten Live→Ziel-Diff, identische gebundene Config-Revision und nachgewiesene Vorwärtskompatibilität des Schemas; Backup, One-shots und neue Parität sind für beide Richtungen erneut erforderlich. Unklare Kompatibilität stoppt vor Mutation.
  - Migration, Bootstrap, Postconditions, App-Deploy, terminale Swarm-Konvergenz, Runtime-Smoke und Digest-Prüfung müssen fail-closed in dieser Reihenfolge laufen.
  - Öffentliche Smoke-Probes gegen `/health/live`, `/health/ready`, Root-Login und alle aktiven Tenant-Logins dürfen nach bis zu 50 Erreichbarkeitsprüfungen im Abstand von zehn Sekunden keinen stabilen Fehler liefern.
  - GitHub-Step-Summary und Action-Artefakte müssen Digest, Stack, Phasenstatus, Backup-Referenz, Jobstatus und Verifikation redigiert dokumentieren; Secrets, `.env`, `APP_CONFIG`, PII und unredigierte Remote-Logs bleiben ausgeschlossen.
  - Lokale `artifacts/runtime/deployments/`-Reports und `env:feedback:studio` gehören ausschließlich zum genehmigten Incident-Recovery-Pfad.
- Keycloak-Proxy-Sicherheit:
  - Remote-Doctor und -Precheck prüfen ein rollierendes 15-Minuten-Loki-Fenster auf Keycloaks Warnung über ungesicherte Auth-Cookies.
  - Jeder Treffer und jeder Fehler einer konfigurierten Sicherheitsabfrage blockiert mit `observability-readiness=error`; eine fehlende lokale Loki-Konfiguration bleibt `warn` und ist keine Freigabeevidenz.
  - Der Precheck folgt nur absoluten HTTPS-Authorization-Redirects auf eine konfigurierte Keycloak-Origin aus `SVA_AUTH_ISSUER` oder `KEYCLOAK_ADMIN_BASE_URL`, ohne URL oder Cookies zu protokollieren, und führt erst danach die Sicherheitsabfrage aus; relative oder fremde Origins sowie eine HTTP-Erfolgsantwort ohne Loki-Status `success` und gültiges `data.result` gelten als blockierende Probe-Fehler.
  - Vor einem grünen Ergebnis werden leere Antworten begrenzt wiederholt. Die Evidenz enthält nur Treffer-Untergrenze, Abfragelimit und Fenstergröße, niemals rohe Logzeilen oder Cookie-Werte.
- Lokale Runtime-Drift-Reparatur:
  - `pnpm env:up:local-keycloak` bleibt read-only und darf bestehende lokale Instanz-Identitaet oder tenant-spezifische Secrets nicht still ueberschreiben
  - `pnpm env:doctor:local-keycloak --json` liefert fuer lokale Driftklassen stabile `reasonCode`-, `repairable`- und `recommendedAction`-Felder
  - `pnpm env:repair:local-keycloak` muss Migration, Registry-Reconcile und tenant-spezifischen Secret-Sync idempotent ausfuehren koennen
  - repo-gesteuerte gefaehrliche Ops-Pfade bleiben ohne passendes `--approve-dangerous=<token>` blockiert
  - `pnpm env:verify:db-schema-snapshot` muss Snapshot-Drift gegen den lokalen migrationsbasierten Datenbankstand sichtbar machen und Runtime-/Infra-Schemata wie `graphile_worker` ausklammern
  - `docs/development/studio-db-schema-final.sql` wird als abgeleitetes Artefakt behandelt; `packages/data/migrations/*.sql` bleiben die fuehrende Schema-Quelle
- IAM Authorize Performance:
  - P95 für `POST /iam/authorize` < 50 ms (mindestens 100 RPS / 500 gleichzeitige Nutzer als Zielprofil)
- IAM Gruppenverwaltung:
  - `GET|POST|PATCH|DELETE /api/v1/iam/groups` müssen direkte Rollenbündel, Mitgliederzählung und Deaktivierungssemantik deterministisch liefern
  - `PATCH /api/v1/iam/users/{userId}` mit `groupIds` muss Permission-Invalidierung auslösen, ohne direkte Rollen regressiv zu verlieren
- IAM Mandantenisolation (RLS):
  - Kein Datenzugriff über Organisations-/Instanzgrenzen (`instanceId`) hinweg
  - Negativtests für RLS-Bypass und Direktzugriff müssen grün sein
- IAM Geo-Vererbung:
  - Parent-Allow auf `allowedGeoUnitIds` muss Child-Geo-Units deterministisch einschließen
  - spezifischere `restrictedGeoUnitIds` müssen Parent-Allows deterministisch übersteuern
  - `GET /iam/me/permissions` und `POST /iam/authorize` müssen Gruppenherkunft und Geo-Provenance stabil serialisieren
- IAM Cache-Invaliderung:
  - Snapshot-TTL = 300 s, maximal tolerierte Stale-Dauer = 300 s
  - Cache-Hit, Cache-Miss und Recompute werden in der betriebenen Single-Replica-Topologie endpoint-nah über den realen PostgreSQL-/Redis-Netzpfad beobachtet und mit Stichprobenzahl, Parallelität sowie p50/p95/p99 dokumentiert
  - Ein bestätigter L1-/Redis-Hit setzt immer einen erfolgreichen PostgreSQL-Revisions-Read voraus; Eventverlust darf keine veraltete Freigabe erzeugen
- Monitoring-gestuetzter IAM-Authorize-Performance-Nachweis:
  - `/monitoring` muss den serverseitigen Benchmark fuer `cache-hit`, `cache-miss` und `recompute` ueber den echten Authorize-Pfad starten koennen
  - Ergebnisvertrag, API-Antwort und JSON-/Markdown-Report unter `docs/reports/` muessen dieselben Kennzahlen und Report-Referenzen stabil serialisieren
  - Die UI darf nur sichere, nicht-sensitive Ergebnisfelder und Fehlercodes anzeigen; tiefe Provider-, SQL- oder Cache-Details bleiben im Server-/OTEL-Pfad
- Instanz-Registry:
  - unbekannte, ungültige, suspendierte und archivierte Hosts liefern identisches fail-closed-Verhalten
  - neue Instanzen müssen ohne App-Redeploy über Registry und Cache-Invalidation erreichbar werden
  - Root-Host-Instanzverwaltung ist in Deutsch und Englisch vollständig über `t('...')` lokalisiert
- IAM Authorization-Cache-Readiness:
  - `/health/ready` liefert `checks.authorizationCache`
  - `degraded` ab Redis-Latenz > `50 ms` oder Recompute-Rate > `20/min`
  - `failed` nach drei aufeinanderfolgenden Redis-Fehlern
- IAM-Diagnosefähigkeit:
  - jede relevante IAM-Fehlerklasse muss mindestens einem Codepfad, einem UI- oder API-Signal und einer operativen Handlungsempfehlung zugeordnet sein
  - `requestId` und allowlist-basierte Safe-Details müssen für diagnosefähige IAM-Fehler browser- und UI-seitig erhalten bleiben
  - degradierte und Recovery-nahe Zustände dürfen nicht implizit als vollständig gesund dargestellt werden
  - Reconcile- und Sync-Responses müssen deterministische Abschlusszustände und die Zählwerte `checked`, `corrected`, `failed`, `manualReview` stabil serialisieren
  - blockerrelevanter Drift muss User-Sync und Rollen-Reconcile fail-closed blockieren und darf nicht als scheinbarer Erfolg in UI oder Audit erscheinen
- IAM Keycloak-Admin-UI:
  - `/admin/users` und `/admin/roles` müssen Mappingstatus, Bearbeitbarkeit und Diagnosecodes aus dem IAM-v1-Vertrag anzeigen
  - Tenant-Scope darf nie auf Platform- oder globale Keycloak-Admin-Credentials zurückfallen
  - Keycloak-Count/Pagination für User und Rollen muss serverseitig testbar bleiben
  - read-only oder blockierte Aktionen müssen in UI und Serverprüfung konsistent deaktiviert beziehungsweise abgewiesen werden
  - privilegierte Tenant-Account-Löschung muss nur mit effektiver Permission `iam.accounts.delete` verfügbar sein; Self-Delete und Ziele mit aktiver Rolle `system_admin` bleiben in UI und Runtime konsistent blockiert
  - der Löschpfad muss Inhaltsbehandlung nach wirksamer Tenant-/Account-Regel, Session-Widerruf, Keycloak-Delete und Studio-Hard-Delete testgestützt in derselben fachlichen Reihenfolge absichern
- IAM Redis-Betrieb:
  - Session-Store folgt dem Plattform-RTO `<= 2h`
  - Permission-Snapshots sind rekonstruierbar und müssen operativ innerhalb von `15 min` wieder in `ready|degraded` überführt werden
  - Für Permission-Snapshots besteht kein eigener fachlicher RPO, da Postgres die führende Quelle bleibt
- DSGVO-Betroffenenrechte (IAM):
  - Soft-Delete nach gültigem Löschantrag innerhalb von 48 Stunden
  - Datenexport in JSON/CSV/XML verfügbar (sync/async je nach Datenumfang)
  - Legal Holds blockieren finale Löschung deterministisch
  - Art.-19-Nachweise für Berichtigung/Löschung/Einschränkung vollständig dokumentiert
  - Wartungslauf verarbeitet Exportjobs, Eskalationen und Finalisierungen nachvollziehbar
- Tenant-Löschregeln:
  - `pnpm nx run iam-governance:test:unit --testFiles=src/deletion-rules-read-models.test.ts --testFiles=src/deletion-rules-maintenance.test.ts` muss grün sein
  - `pnpm nx run auth-runtime:test:unit --testFiles=src/iam-deletion-rules/core.test.ts` muss grün sein
  - `pnpm nx run sva-studio-react:test:unit --testFiles=src/routes/admin/-iam-page.test.tsx --testFiles=src/routes/account/-account-privacy-page.test.tsx` muss grün sein
  - `pnpm nx run data:db:test:seeds` muss tenantbezogene Löschregel-Defaults idempotent anwenden
  - Root-/Plattform-Accounts ohne Tenant-Scope dürfen weder den Admin-Tab `deletion-rules` noch die Konten-Löschregeln-Box im Datenschutz-Cockpit sehen
  - Die automatische Löschverarbeitung bleibt referenzwahrend; `deleted` markiert Accounts und Inhalte nur als Tombstone-Soft-Delete und löscht keine Zeilen physisch
- UI-Shell-Qualität:
  - Landmarks (`header`, `aside`, `main`) und Skip-Link vorhanden
  - Skeleton-Zustand für Sidebar, Kopfzeile und Contentbereich vorhanden
  - Responsives Verhalten für mobile und desktop geprüft
  - Shell-Farben werden über semantische Tokens statt direkter Farbcodes bezogen
  - Light- und Dark-Mode bleiben in Header, Sidebar und Content kontraststabil und fokussierbar
  - Unbekannte `instanceId` fällt deterministisch auf ein Basis-Theme zurück
- Öffentlicher Abfallkalender:
  - `pnpm nx run public-waste-calendar-web:test:unit` muss für Auswahlfluss, Cookie-Restore, Export-Links und Termin-Modal grün sein
  - Repository-Characterization muss identische parametrisierte Standortfilter für Touren und explizite Einsätze, inklusive Date-only-Fenstergrenzen, deterministische Datum-/Fraktionssortierung sowie Empty- und Fehlerpfade abdecken
  - Endpunkt-Tests müssen belegen, dass Web- und PDF-Pfade dieselbe standortgebundene Repository-Ausgabe verwenden und erst danach exportbezogen filtern
  - `pnpm nx run public-waste-calendar-web:test:e2e` deckt den vollständigen Bürgerfluss Auswahl -> Kalender -> Modal -> Reload-Restore ab
  - `pnpm nx run public-waste-calendar-web:test:types` bleibt Pflichtgate für alle app-lokalen Verträge
  - Auswahlbuttons, Fraktionsfilter, Exportlinks und Dialog müssen per Rolle oder zugänglichem Namen testbar bleiben
  - Die Oberfläche muss eingebettet und auf kleinen Viewports ohne horizontale Zwangsinteraktion benutzbar bleiben
- Waste-`wasteTypes`-Synchronisation:
  - Builder-Tests müssen alle vier Kombinationen der beiden Störungsoptionen, die exakten reservierten Schlüssel und Labels, `notification_kind: "disruption"` sowie `color`, `selected_color` und `icon` abdecken
  - `fractionCount` darf ausschließlich aktive reguläre Fraktionen zählen; reservierte Schlüssel dürfen nicht durch Fraktionskürzel überschrieben werden
  - Der Versionshash muss vom vollständigen deterministisch sortierten Dokument abhängen, damit Aktivierung und Deaktivierung eines Sondertyps zuverlässig eine neue Version erzeugen
  - Settings-Tests müssen sichere `false`-Defaults für Bestandsdaten, unabhängige Speicherung, automatisches Enqueue bei Änderungen sowie Warnung und Retry bei Sync-Fehlern nachweisen
- Mainserver-Plugin-Listen:
  - News-, Events- und POI-Listen müssen `page` und `pageSize` typsicher über URL/Search-Params führen
  - die erste Listenanfrage lädt höchstens eine Seite plus notwendiges Overfetching für sichtbarkeitsbasierte `hasNextPage`-Entscheidungen
  - `StudioDataTable` bleibt die gemeinsame Tabellenbasis dieser drei Listen
  - Playwright-Mocks und Unit-Tests müssen paginierte Responses mit `hasNextPage` stabil abdecken
- Modul-IAM-Parität:
  - Build-time-Host-Registry, Plugin-Deklaration und Runtime-Wiring müssen denselben Modulkatalog verwenden
  - Parität wird mindestens über Tests in Host- und Runtime-Pfaden nachgewiesen, bevor Änderungen an `moduleIam` freigegeben werden
- File-Placement Governance:
  - `pnpm check:file-placement` muss grün sein
- Plugin-Guardrail-Governance:
  - `pnpm nx run plugin-sdk:test:unit` muss Bypass-Versuche gegen Route, Autorisierung, Audit, Persistenz und Dynamic Registration abdecken
  - `pnpm nx run routing:test:unit` muss sicherstellen, dass unbekannte Plugin-Guards und nicht-kanonische Plugin-Pfade fail-fast abgewiesen werden
  - Plugin-UI-Komponenten und host-invoked Content-Validatoren müssen weiterhin als erlaubte Erweiterungspunkte testbar bleiben
- Admin-Resource-Host-Standards:
  - deklarierte Listen-Capabilities muessen ueber Routing, Host-UI und Tests denselben kanonischen Search-State reproduzierbar rehydrieren
  - Bulk-Actions muessen Selection-Modes (`explicitIds`, `currentPage`, `allMatchingQuery`) deterministisch abbilden und ohne Suchtext-/PII-Leak nur sichere Scope-Metadaten protokollieren
  - Ressourcen ohne deklarierte Capabilities duerfen keine erzwungenen Search-/Bulk-Vertraege erhalten
- Plugin-Operations-Plattform:
  - `openspec validate update-plugin-platform-for-generic-jobs-imports --strict` muss grün sein
  - `@sva/plugin-sdk`, `@sva/core`, `@sva/auth-runtime`, `@sva/routing` und `@sva/data-repositories` müssen die neuen Job-/Import-Verträge über Unit- oder Type-Tests absichern
  - produktive Plugin-Operations-Endpunkte dürfen nur über den typisierten Runtime-Route-Katalog erreichbar sein
  - der Status eines generischen Plugin-Jobs muss aus genau einem zentralen Jobdatensatz gelesen werden
  - Jobdetails müssen erlaubte Folgeaktionen explizit liefern; die UI darf Cancel oder Retry nicht aus lokalen Statusannahmen ableiten
  - die öffentliche Plattform darf keine konkrete Worker-Technologie im API- oder Plugin-Vertrag voraussetzen
- Plugin-Plattform v2:
  - `openspec validate refactor-plugin-platform-for-external-publishable-plugins --strict` muss grün sein
  - Architektur- und ADR-Dokumentation für Manifest, Katalog, Loader und Runtime muss konsistent aufeinander verweisen
  - lokale Source-Plugins und installierte Distributions-Plugins müssen denselben Snapshot-Vertrag erfüllen
  - inkompatible oder deaktivierte Plugins dürfen nicht teilweise in Routing, IAM, Audit oder Jobs sichtbar werden
- Plugin-UI-Boundary:
  - `pnpm check:plugin-ui-boundary` muss für Plugin-Packages grün sein
  - Plugin-Custom-Views importieren gemeinsame UI aus `@sva/studio-ui-react` und keine App-internen Komponentenpfade
  - lokale Basis-Control-Duplikate für Button, Input, Select, Tabs, Dialog, Alert, Badge, Table oder DataTable in `packages/plugin-*` sind unzulässig
  - fachliche Wrapper bleiben zulässig, wenn sie Studio-Primitives komponieren und Accessibility-/Design-Token-Semantik erhalten
- Plugin-Architecture-Boundary:
  - `pnpm check:plugin-architecture-boundary` laeuft im ersten Rollout warn-only fuer `packages/plugin-*`
  - Stand 2026-06-14: Trotz bereinigtem `@sva/plugin-waste-management` bleibt der Guard bewusst global warn-only; ein blockierender oder no-new-violations-Schnitt braucht einen separaten Governance-Change
  - der Check bewertet direkte, relative, Runtime-, Type- und Re-Export-Kanten sowie Workspace-Dependencies ausserhalb des dokumentierten Plugin-Vertrags
  - `@sva/plugin-sdk` und `@sva/studio-ui-react` sind die generischen erlaubten internen Plugin-Einstiegspunkte; `@sva/plugin-waste-management` darf zusätzlich den rein deklarativen Fachvertrag aus `@sva/waste-management-contracts` konsumieren
  - importkantenbezogene Brownfield-Abweichungen sind nur mit maschinenlesbarer Allowlist unter `config/plugin-architecture-allowlist.json` tolerierbar
  - der aktuelle JSON-Vertrag der Allowlist umfasst `plugin`, `sourceFile`, `importSpecifier`, `resolvedTarget`, `kind`, `reason` und optional `ticket`
  - `@sva/plugin-waste-management` gilt nach der Runtime-Extraktion als browserseitiges Plugin-Package; host-owned Waste-Job-Runtime liegt in `@sva/waste-management-runtime`
  - fuer `packages/plugin-waste-management` wird aktuell kein aktiver Allowlist-Eintrag mehr erwartet; neue Guard-Warnungen dort sind als Regression zu behandeln oder bewusst zu dokumentieren
  - die Allowlist ersetzt historische Baseline-Klassen wie Workspace-Dependencies oder Path-Signal-Historie nicht vollstaendig eins zu eins
  - Allowlist-Aenderungen, neue Advanced-Path-Faehigkeiten und verbleibende Brownfield-Historie in `docs/reports/plugin-architecture-boundary-baseline.md` gelten als review-pflichtige Architekturereignisse
- Waste-Abmeldetoken-Boundary:
  - `@sva/waste-management-contracts/unsubscribe-token` ist die einzige kanonische Implementierung für Erzeugung, Lesen und Verifikation signierter Waste-Abmeldetoken und installiert weder Job-Runtime noch Browser-Plugin
  - Die Normalisierung der öffentlichen Reminder-Konfiguration ist durch eine Negativmatrix für Pflicht- und Optionalfelder, unbekannte Eingaben, stabile Feldreihenfolge sowie die Secret-Grenze charakterisiert; reine feldweise Reader senken die Zielkomplexität, ohne Defaults oder Serialisierung zu ändern.
  - ein Golden-Test hält Tokenaufbau, HMAC-SHA-256-Inhalt und Base64url-Signatur für bestehende `v1`-Links bytekompatibel
  - der Nx-Graph enthält keine direkte Kante `sva-studio-react -> public-waste-calendar-web`; beide Apps konsumieren stattdessen `waste-management-contracts`
  - `sva-studio-react:test:types` darf `public-waste-calendar-web:build` nicht als vorgelagerten Task einplanen
- Medienmanagement:
  - `openspec validate add-media-management --strict` muss grün sein
  - `@sva/media` bleibt typstabil über `test:types`
  - Löschblockierung, Mandantentrennung, Upload-Status und Media-Picker-Verträge werden explizit per Unit- und Integrationstests abgesichert
  - `sva-studio-react:check:i18n` deckt Rollen- und Fehlerübersetzungen der Medienoberflächen ab
- Coverage Governance:
  - Gate-Logik und Baselines in `scripts/ci/coverage-gate.ts` und `tooling/testing/*`
  - Workflow- und CI-Dateien werden über `tooling-testing` targeted abgesichert und eskalieren Quality-/Coverage-Läufe nicht automatisch auf volle Produkt-Suiten
- Complexity Governance:
  - `pnpm complexity-gate` muss für definierte zentrale/kritische Module grün sein
  - der vollständige Portfoliolauf weist nach dem Dateilängenabbau null aktuelle `fileLines`-Verstöße und null verwaiste `fileLines`-Registereinträge nach; verbleibende Funktions-, Cyclomatic- und Export-Befunde werden separat ausgewiesen
  - neue Schwellwertüberschreitungen ohne Ticket-Referenz blockieren den Qualitätslauf
  - kritische Module können strengere Coverage-Mindestwerte und Datei-Hotspots erhalten
  - bei modularen Refactorings muss Restschuld auf den tatsächlich verbleibenden Kernmodulen getrackt werden
- Review-Governance:
  - Proposal- und PR-Reviews nutzen spezialisierte Agents mit standardisierten Templates
  - Trigger-Matrix und Abgrenzungen sind in `docs/development/review-agent-governance.md` dokumentiert
  - relevante Bot-Kommentare von `Copilot` und `chatgpt-codex-connector[bot]` werden vor dem Merge fachlich geprüft und über Antworten, Commits, Checks sowie den nativen Thread-Status nachvollziehbar abgeschlossen
  - Formular-, Frontend-HTTP- und Hotspot-Änderungen sind erst reviewbar abgeschlossen, wenn `docs/development/studio-foundations-governance.md`, die konkrete Formularinventur `docs/development/studio-form-migrationsinventur.md` und der PR- oder Arbeitskontext den Standardpfad oder die Ausnahme nachvollziehbar und konsistent abbilden

### Qualitätsattribute und Review-Zuordnung

- Reliability:
  - `test-quality.agent.md`
  - `operations-reliability.agent.md`
  - `logging.agent.md`
- Usability:
  - `user-journey-usability.agent.md`
- Accessibility:
  - `ux-accessibility.agent.md`
- Maintainability:
  - `code-quality-guardian.agent.md`
  - `documentation.agent.md`
- Security:
  - `security-privacy.agent.md`
- Performance Efficiency:
  - `performance.agent.md`
- Internationalization:
  - `i18n-content.agent.md`

### Observability-Qualität

- Strukturierte Logs mit Pflichtfeldern (`component`, `environment`, `workspace_id`)
- Alle HTTP-Ereignisse innerhalb der Servergrenze enthalten eine gültige `request_id`; eine `trace_id` erscheint nur bei echtem validiertem Trace-Kontext.
- Parallele Requests bleiben kontextisoliert, unabhängige Hintergrundarbeit bleibt vom HTTP-Kontext gelöst.
- Erwartbare 4xx-Ergebnisse werden höchstens als `warn`, unerwartete interne und 5xx-Ergebnisse als `error` protokolliert. Pro Operation, stabilem Fehlercode und Endergebnis existiert genau ein kanonisches Fehlerereignis.
- Routinemäßige Reads, Cache-Treffer, Pagination, Konfigurationszugriffe und Health-Erfolge erscheinen nicht pro Zugriff auf `info`; fachlich relevante Mutationen und Jobabschlüsse bleiben auf `info` erhalten.
- Alias-, verschachtelte URL- und Verbundfeld-Canaries müssen vollständig redigiert werden, während Request-, Trace-, Job-, Execution- und technische Instanz-IDs im Body erhalten bleiben.
- IAM-Cache-Metriken `sva_iam_cache_lookup_total`, `sva_iam_cache_invalidation_duration_ms` und `sva_iam_cache_stale_entry_rate` sind in Dashboards und Alerting sichtbar
- Auth-/IAM-Error-Boundaries setzen best effort `X-Request-Id` und liefern einen stabilen JSON-Fehlervertrag
- Label-Whitelist und PII-Redaction entlang der OTEL-Pipeline
- Healthchecks für lokale Monitoring-Dienste in Compose
- Redis-Infrastrukturmetriken werden über `redis-exporter` mit Prometheus eingesammelt
- DSR-Audit-Events enthalten mindestens `instance_id`, `request_id`, `trace_id`, `event_type`, `result`
- Produktnahe Deploy-Artefakte enthalten pro Phase eine maschinenlesbare Fehlerkategorie und trennen Rollout-Erfolg von technischer Freigabeentscheidung

### Aktuelle Lücken

- Nicht alle Projekte haben vollwertige Unit/Coverage-Suites (teils exempt)
- App-Tests laufen derzeit mit `--passWithNoTests`, daher eingeschränkte Aussagekraft
- Große App-Unit-Suiten benötigen aktive Pflege ihrer Slice-Zuordnung; unklare Dateien müssen auf den Aggregat-Fallback statt auf partielle Unterabdeckung zurückfallen
- Fehlende oder implizite Cache-Inputs für Frontend-Tooling können zu falschen Cache-Hits führen, wenn neue App-Targets nicht konsistent gepflegt werden
- Mehrere IAM-Hotspots können fachlich weiterhin komplex sein, liegen aber nicht mehr als neue Ownership in den alten Sammelpackages.
- Die Package-Zielarchitektur reduziert öffentliche Importflächen; verbleibende Restkomplexität wird im jeweiligen Zielpackage statt am historischen Fassadenpfad nachverfolgt.
- Performance-Nachweis für Routing-Startup-Guard und begrenztes Sync-Debug-Logging bleibt als Folgearbeit beobachtbar
- Alertmanager-Receiver, automatisierte Backup-Automation und produktive Digest-Promotion bleiben trotz gehärtetem Releasevertrag externe Folgearbeit
- Ein lokaler Kandidatencontainer kann fuer `studio` Private-DNS-, Ingress- und Swarm-Vertraege nicht vollstaendig abbilden; prod-nahe Freigaben bleiben deshalb bewusst an Remote-Evidenz gebunden
- Auch bei starker Repo-Abdeckung bleibt IAM-Diagnostik ohne reale Dev-/Staging-Evidenz für Host-, Cookie-, Keycloak- und Datenzustandsprobleme unvollständig; ein vorbereiteter Live-Triage-Block ist daher Teil des Qualitätsziels
- Exakte End-to-End-Performancebelege für Mainserver-Listen über echte Upstream-Bestände bleiben trotz der Pagination-Migration Folgearbeit; lokal und in Tests ist zunächst die Vertrags- und Interaktionsstabilität abgesichert
- Für die öffentliche Waste-App basiert der aktuelle E2E-Nachweis noch auf einer app-lokalen Demo-Runtime; der produktive Endpunktpfad benötigt später einen separaten Integrationsnachweis.

Referenzen:

- `../development/testing-coverage.md`
- `../development/studio-foundations-governance.md`
- `../development/complexity-quality-governance.md`
- `../development/review-agent-governance.md`
- `scripts/ci/coverage-gate.ts`
- `scripts/ci/complexity-gate.ts`
- `tooling/quality/complexity-policy.json`
- `packages/monitoring-client/src/otel.server.ts`

### Ergänzung 2026-03: Qualitätsziele IAM-UI

- Account-/Admin-UI muss auf 320px, 768px und 1024px funktionsfähig bleiben.
- IAM-Admin-Calls gegen Keycloak sollen bei Circuit-Breaker-Open deterministisch in den Degraded-Mode wechseln.
- Mutierende IAM-Endpunkte müssen CSRF-Header validieren.
- UI-Regressionen werden über Unit-Tests für Hooks und Seiten sowie E2E-Szenarien für Account/Admin abgesichert.

### Ergänzung 2026-04: Qualitätsziele IAM-Laufzeitkonsistenz

- `/auth/me`, `/account`, `/admin/users` und `/admin/roles` müssen bei identischer Identität und Membership denselben fachlichen Rollen-, Status- und Profilzustand ausweisen.
- Ein gestarteter User-Sync oder Rollen-Reconcile darf nie ohne Abschlusszustand enden.
- `IDP_FORBIDDEN`, `IDP_UNAVAILABLE` und fachliches `manual_review` müssen in API, Logs und UI getrennt nachweisbar bleiben.

### Ergänzung 2026-03: Qualitätsziele Organisationsverwaltung

- Organisations-Read-Models müssen Parent-, Typ- und Zählerdaten ohne UI-seitige Rekursion bereitstellen.
- Org-Kontextwechsel darf den bestehenden `POST /iam/authorize`-Pfad nicht regressiv verschlechtern.
- Negativtests für CSRF, instanzfremde Kontexte, Zyklusverletzungen und Deaktivierungskonflikte müssen grün sein.
- Verifikationsnachweise für diesen Change werden in `docs/reports/iam-organization-management-verification-2026-03-09.md` festgehalten.
- Verifikationsnachweise für die gehärtete IAM-Abnahme werden unter `docs/reports/iam-foundation-acceptance-*.md` und `docs/reports/iam-foundation-acceptance-*.json` versioniert.

### Ergänzung 2026-03: Qualitätsziele strukturierte Permission-Vererbung

- Strukturierte Permission-Seeds und Migrationen müssen idempotent sein; `pnpm nx run data:db:migrate:validate` und `pnpm nx run data:db:test:seeds` müssen grün sein.
- `pnpm nx run data:db:migrate:status` muss den erwarteten `goose`-Stand reproduzierbar anzeigen.
- `authorize`- und `me/permissions`-Pfad müssen Resource-Spezifität, Allow-Grants und Org-Vererbung deterministisch auflösen.
- Negativtests für fehlende Allows, Geo-Scope-Mismatches und fehlende Resource-IDs müssen grün sein.
- Der Kompatibilitätspfad von `permission_key` auf strukturierte Felder darf bestehende Permission-Reads nicht regressiv brechen.

### Ergänzung 2026-03: Qualitätsziele Gruppen und Geo-Hierarchie

- Migrationen für `iam.groups`, `iam.group_roles`, `iam.account_groups` und `iam.geo_units` müssen Unique-, FK- und Self-Parent-Constraints reproduzierbar durchsetzen.
- Unit- und Integrationstests müssen gruppenvermittelte Rechte, aggregierte Provenance und Konfliktfälle `Parent-Allow + Child-Deny` explizit abdecken.
- Die Admin-UI `/admin/groups`, die Benutzerdetailseite und das Rechte-Cockpit müssen gruppenbasierte Herkunft ohne harte Strings und ohne zusätzliche N+1-Requests rendern.
- `pnpm nx run auth-runtime:test:unit`, `pnpm nx run core:test:unit`, `pnpm nx run routing:test:unit` und `pnpm nx run sva-studio-react:test:unit` bleiben für diesen Change grün.

### Ergänzung 2026-03: Qualitätsziele Inhaltsverwaltung

- Das Core-Modell für Inhalte bleibt framework-agnostisch; `packages/core` und `packages/plugin-sdk` definieren nur den stabilen Kern und deklarative Erweiterungspunkte.
- Die UI unter `/content` muss bestehende `shadcn/ui`-Patterns und Admin-Tabellen wiederverwenden und darf keine parallele Tabellen-Basis einführen.
- Inhalts-Create und -Update müssen JSON-Payloads, Statuswechsel und Historie über Unit-Tests für Hooks und Seiten explizit abdecken.
- Route-, UI- und Server-Gates für `system_admin` sowie individuell vergebene tenantlokale Permissions müssen konsistent wirken; neue Fachzugriffe dürfen nicht wieder an frühere Default-Rollennamen gekoppelt werden.
- Neue Inhaltsmigrationen gelten nur als verifiziert, wenn `pnpm nx run data:db:migrate:validate` lokal erfolgreich `up -> down -> up` bestätigt.

### Ergänzung 2026-06: Qualitätsziele Allow-only-IAM

- `PATCH /api/v1/iam/users/{userId}` darf keine direkten Nutzerrechte mehr annehmen oder serialisieren.
- `GET /iam/me/permissions` und `POST /iam/authorize` müssen Permissions ohne fachliches `effect`-Feld und ohne Provenance `direct_user` stabil serialisieren.
- Fehlende Allows bleiben fail-closed; `deny` ist kein persistiertes fachliches Permission-Modell mehr.
- Reine Änderungen an Rollen- oder Gruppenzuordnungen dürfen keinen unnötigen Keycloak-Sync auslösen.
- Die Nutzerdetailseite `/admin/users/{userId}` muss rollen- und gruppenbasierte Rechte ohne harte Strings darstellen.

### Ergänzung 2026-03: Qualitätsziele Swarm-Deployment und Multi-Host-Betrieb

- `docker compose -f deploy/portainer/docker-compose.yml config` muss ohne Fehler durchlaufen (statische Stack-Validierung).
- Startup-Validierung lokaler oder migrationsbezogener `instanceId`-Fallback-Scopes bleibt ein harter Gate: ungültige Einträge in `SVA_ALLOWED_INSTANCE_IDS` führen in diesen Pfaden zum sofortigen Abbruch.
- Host-Validierung liefert identische `403`-Antworten unabhängig vom Ablehnungsgrund (keine Informationspreisgabe).
- Zielbild: Auth-Session-Cookies werden auf die Parent-Domain gesetzt, um SSO über Instanz-Subdomains zu ermöglichen; aktuell sind gemäß ADR-020 host-only-Cookies umgesetzt (Folgearbeit: Parent-Domain-Cookie-Scoping implementieren und verifizieren).
- Entrypoint-basierte Secret-Injektion muss abwärtskompatibel sein (No-Op ohne `/run/secrets/`).
- Rolling Updates (`start-first`) dürfen keine Downtime verursachen; Healthchecks müssen vor dem Routing-Start grün sein.
- Production-Readiness besteht ausschließlich mit HTTP 200; 503 ist nur ein retryfähiger Warmup-Zustand.
- Reine App-Promotions nach Production benötigen denselben erfolgreich in Staging geprüften Image-Digest.
- Autoritativer Config-Builder, verpflichtende Overrides, blockierende Backup-Agent-Capabilities und `PROMOTE_*`-Fehlercodes benötigen positive und negative Vertragstests.

### Ergänzung 2026-06: Qualitätsziele POI-Voll-Editor

- `plugin-poi` muss Roundtrip-Mapping, Bereichsvalidierung, Reverse-Geocode-Unterstützung und Host-Media-Referenzpersistenz über Unit-Tests explizit abdecken.
- Der POI-Betreiberbereich muss kontrollierte Kontakt-/Adressfelder, unabhängige Web-URL-Werte, Geocoding-Lade- und Fehlerzustände, Karteninteraktionen sowie URL- und Koordinatenvalidierung durch Characterization-Tests absichern; interne Extraktionen dürfen keine Feld-ID oder Benutzeraktion ändern.
- `plugin-sdk`-Clients für Geocoding und Media-Upload müssen deterministische HTTP- und Signed-Upload-Fehler stabil serialisieren.
- Bei Vertragsänderungen bleiben `pnpm nx affected --target=test:types --base=origin/main` und `pnpm check:server-runtime` verpflichtende Gates.

### Ergänzung 2026-07: Qualitätsziele lokaler Instanz-MCP

- API-Integrationstests decken gültige und ungültige Signatur, Issuer, Audience, Zeitbindung, Action-Scope, JWKS-Key-Rotation und Keycloak-Ausfall ab.
- MCP-Vertragstests decken stdio-Handshake, Tool-Schemata, Idempotenz, Korrelation, Redaction, Diagnosebudget und Teilfehler ab.
- Jede kritische Action besitzt Negativtests für falsche Phrase, Ablauf, Replay, Race und veränderten Instanzzustand sowie einen erfolgreichen Einmalverbrauch.
- End-to-End-Smokes dürfen destruktive Aktionen nur gegen eindeutig markierte kurzlebige Testinstanzen ausführen. Secret-Rotation prüft ausschließlich Status und Korrelation, niemals Secretwerte.
- Vor PR-Freigabe ist `pnpm test:pr` auszuführen. Der reguläre Studio-Rollout läuft ausschließlich über `Build` und `Promote`; `pnpm test:release:studio` ist eine optionale lokale Vollprüfung. OpenSpec- und File-Placement-Gates bleiben verpflichtend.
- Telemetrie und Betriebsberichte müssen nachweislich frei von Tokens, Client-/Tenant-Secrets und hochkardinalen Identitätslabels bleiben.

### Ergänzung 2026-08: Einheitliche FAQ-, Kachel- und GenericItems-Editoren

- Desktop- und Mobilnavigation müssen denselben aktiven Tab abbilden; besuchte Formularbereiche behalten ihre Werte und Fehler beim Tabwechsel.
- Validierungszusammenfassungen müssen auf das betroffene Feld führen und bei tabübergreifenden Fehlern zuerst den richtigen Bereich öffnen.
- FAQ-Sprachfilter müssen URL-stabil sein und vor Sortierung, Gesamtzahl und Pagination auf der vollständigen FAQ-Menge wirken.
- Löschaktionen benötigen einen zugänglichen Bestätigungsdialog, eine Pending-Sperre und sichtbare Fehler; eine erfolgreiche Aktion darf genau eine Mutation auslösen.
- Die deutschen sichtbaren Texte des Cockpit-Card-Plugins verwenden durchgängig „Kachel“ beziehungsweise „Kacheln“.
- Kacheln lassen sich mit Überschrift und Kategorie ohne Sprache, Text oder Bild anlegen; Linktext und Öffnungsverhalten sind nur bei vorhandenem HTTPS-Link aktiv.
- Updates erhalten die serverseitige `externalId`, unbekannte Payload-Schlüssel und schema-kompatible Medienmetadaten; Response-only- und unbekannte Rohfelder gelangen nicht in GraphQL-Inputs. Browser-CRUD-Tests sichern Create, Read, Update und Delete gemeinsam ab.
- Schlanke und Legacy-GenericItem-Projektionen müssen bekannte wie unbekannte `genericType`-Werte vollständig und mit identischer Typmenge abbilden.
- Tests müssen die getrennte Autorisierung fachlicher und generischer Pfade sowie die mögliche Mehrfachdarstellung bei kombinierten Rechten absichern.
- Reguläre Live-Rollen sollen keine `generic-items.*`-Actions erhalten, weil der technische Vollzugriff fachliche Validierungen bewusst umgehen kann.

### Ergänzung 2026-08: Qualitätsziele globaler Tabellensortierung

- Komponenten- und Accessibility-Tests sichern explizite Sortiermodi, unveränderte externe Seitenreihenfolge, Desktop- und Mobilbedienung sowie den externen Zweierzyklus ab.
- Repository-, Read-Model- und Handler-Tests müssen beide Richtungen, fehlende Werte zuletzt, ID-Gleichstandsauflösung, mindestens zwei Seiten und ungültige direkte API-Parameter abdecken.
- UI-Tests belegen sichtbare Defaults, Seitenreset, Gesamtzahl und Seitengrößen. Type-Gates verhindern Tabellenaufrufer ohne explizite Ownership; Server-Runtime- und OpenSpec-Gates sichern die Paket- beziehungsweise Vertragsgrenzen.

### Ergänzung 2026-08: Qualitätsziele für Berechtigungsfehler

- Route- und API-Vertragstests belegen einzelne, `allOf`-, `anyOf`- und kontextuelle Denials sowie generische Fallbacks für uneindeutige und technische Fehler.
- Katalogtests sichern die deutschen und englischen Titel aller Core-/Host-Permissions; registrierte Plugin-Permissions und unbekannte Actions besitzen einen deterministischen Fallback.
- Öffentliche Details dürfen keine Rollen-, Gruppen-, Grant- oder Policy-Daten enthalten. Unvertrauenswürdige Details sind auf Anzahl und Länge begrenzt und werden fail-closed geparst.

### Ergänzung 2026-08: Messbare PR-Rückmeldezeit

- Direkt zuordenbare Unit- oder Coverage-Fehler sollen nach Aktivierung in höchstens 3 Minuten im Median und höchstens 5 Minuten bei P90 als bestätigter roter Status vorliegen. App-E2E-Kosten werden getrennt pro `main`-Commit ausgewiesen.
- Changed-first darf den final geprüften Scope nicht reduzieren; direkt ausgeführte Targets und der übrige affected Scope müssen disjunkt und gemeinsam vollständig sein.
- Für die abgeschlossene Changed-first-Aktivierung galt eine Regression von höchstens 30 Sekunden gegenüber ihrer Ausgangsbaseline. Für den späteren CI-Topologie-Shadow gilt wegen der temporären Doppelarbeit das unten definierte gepaarte 90-Sekunden-Kriterium; nach dem Cutover wird die produktive Topologie separat gegen die akzeptierte Ausgangsbaseline nachgemessen.
- Ein zweiter kleiner PR-Push soll mindestens 30 Prozent der cachefähigen unveränderten Target-Laufzeit einsparen. Der Wert bezieht sich ausschließlich auf deterministische Targets und rechtfertigt keine Cache-Aktivierung für Coverage, Integration oder E2E ohne Paritätsnachweis.
- Die Abnahme benötigt mindestens 20 repräsentative PR-Läufe; lokale Einzelmessungen sind noch kein Erfüllungsnachweis.
- Die Auswertung vom 23. August 2026 umfasst 20 grüne PR-Head-SHAs. Die mediane terminale Zeit von `Unit` und `Coverage` sank gegenüber der 20-Run-Baseline von 505,5 auf 348 Sekunden. Der einzige direkt zuordenbare rote Unit-Lauf in diesem Fenster bestätigte den Fehler nach 172 Sekunden; zwei späte Coverage-Verstöße eines nur transitiv betroffenen Projekts sind transparent dokumentiert, zählen aber nicht als direkt verursachtes Fehlersignal.

### Ergänzung 2026-09: Abnahme der konsolidierten CI-Topologie

- Die Shadow-Abnahme ist mit `20/20` Head-SHA-genauen Live-Läufen ohne ungeklärte Scope-Unterabdeckung oder Ergebnisdrift abgeschlossen; ihre gepaarte Unit-/Coverage-Regression betrug 78 Sekunden.
- Die produktive PR-Topologie muss genau die Required-Namen `Lint`, `Unit`, `Types`, `Complexity`, `PR Integration`, `File Placement` und `Coverage` veröffentlichen. Fehlende Scope- oder Teiljob-Evidenz bleibt fail-closed.
- Die produktiven Nachfolger umfassen höchstens 840 YAML-Zeilen, besitzen keinen Paritätssammler und führen App-Build-, Codecov- oder SonarCloud-Verträge pro Event-/SHA-Kontext höchstens einmal aus.
- Nach dem Cutover müssen zehn repräsentative Läufe ohne Doppelarbeit einen Unit-/Coverage-Median von höchstens 438 Sekunden gegenüber der akzeptierten Baseline von 348 Sekunden belegen.

### Ergänzung 2026-08: Qualitätsziele der IAM-ABAC-Auswertung

- Der bisherige Fallow-Hotspot `evaluateAbacRules` wird von Cyclomatic 55, Cognitive 41 und 130 Funktionszeilen auf Cyclomatic 9, Cognitive 4 und 27 Funktionszeilen reduziert.
- Alle Dateien und Funktionen der kritischen Klasse `iam-core` bleiben unter den kanonischen Grenzen für Dateigröße, Funktionslänge und Cyclomatic Complexity; die aufgelösten Baseline-Einträge der Engine werden entfernt.
- Unit-Tests müssen Einzelregeln und kollidierende Kombinationen für fehlenden Kontext, Hierarchie, Geo, ungültige und Über-Mitternacht-Zeitfenster, Acting-as, Force-Deny sowie Provenance abdecken.
- Type-, Lint-, Node-ESM-Runtime-, Complexity-, OpenSpec- und Fallow-Gates bleiben für Änderungen an diesen internen Bausteinen verpflichtend.

### Qualitätsziele für den Waste-Datenaustausch

- Contract-Coverage muss jedes Waste-Modellfeld als enthalten oder begründet ausgeschlossen nachweisen; E-Mail-Abonnement-, Consent-, Token- und Outbox-Daten dürfen in keinem Exportartefakt vorkommen.
- JSON-Profile sichern Version, unbekannte Felder, `null`, Missing, Create-Defaults, Update-Erhalt, stabile IDs und Referenzen durch Unit- und Roundtrip-Tests ab.
- ZIP-Tests prüfen Manifest, Profilanzahl, SHA-256, paketinterne Referenzen, gemeinsame Transaktion und Rollback. JSON bleibt auf ein Profil, Pakete bleiben auf neun Profile begrenzt.
- Downloadtests belegen Actor-, Instanz- und Rechtebindung sowie Ablauf-, Größen- und Prüfsummenprüfung. Artefakte laufen nach 24 Stunden ab und werden mit `private, no-store` ausgeliefert.
- Bestehende CSV-/XLSX-Spezialimporte sind kein Ersatz für die kanonischen JSON-Roundtrip-Gates und dürfen nicht als vollständiger Fachdatenexport angeboten werden.

### Qualitätsziele für gemeinsame Editor-Primitiven

- Pagination wahrt Defaultwert, erlaubte Seitengrößen, positive Seiten und maximalen Offset.
- Map-Tests belegen Initialisierung, Marker, Click, Drag, Viewport, Fehler und Cleanup ohne eine MapLibre-Dependency in der Studio-UI.
- Reference-Retry wiederholt keine Content-Mutation; ein fehlgeschlagener Retry bleibt sichtbar und ein erfolgreicher Retry setzt verknüpfte Medien auf `synced`.
- Die produktive TypeScript-/TSX-Bilanz des Changes muss netto höchstens null bleiben und die erfassten Fallow-Fingerprints müssen verschwinden.

### Qualitätsziele für die SSF-Runtime-Konfiguration

- Zwei-Tenant-Integrationstests müssen Repository-Prädikate und erzwungene RLS
  mit dem Tenant-Runtime-Principal gemeinsam nachweisen.
- Zod und OpenAPI verwenden dieselben festen Größenkonstanten; ungültige
  Locales, inaktive Standardsprache, unbekannte Felder und inkonsistente
  Speicherfragen schlagen fail-closed fehl.
- JCS-Golden-Vektoren belegen eine von Schlüssel- und Locale-Reihenfolge
  unabhängige `configurationRevision`; unwirksame Overrides verändern sie nicht.
- Jeder erfolgreiche Write ist beim nächsten transaktionalen Read sichtbar.
  Weder Handler noch Repository besitzen einen fachlichen Cache.
- Token-Tests belegen unverändertes MCP-Verhalten sowie SSF-spezifische
  Negativfälle für Konfiguration, Issuer/JWKS, Client und Action.

### Qualitätsziele für Keycloak-Rollenzuweisungen

- Tenant-Scope und `iam.role.write` werden serverseitig erzwungen.
- Klassifikationstests schützen Built-ins, Service-, Plattformrollen und den
  `system_admin`-Sonderpfad; reguläre Realm-Rollen bleiben allowlist-frei.
- Adaptertests unterscheiden direkte und effektive Composite-Projektionen.
- Jede Mutation ist ein einzelnes Delta und gilt erst nach Re-Read als Erfolg.
- UI-Zustände benennen direkt, geerbt und geschützt zusätzlich zur Farbe.

### Qualitätsziele für Tenant-IAM-Doctor-Evidenz

- Ein Regressionstest belegt, dass ein leeres Client-Suchergebnis im
  Tenant-IAM-Access-Pfad niemals `AUTH_CLIENT_MISSING` erzeugt.
- Unit-Tests unterscheiden mehrdeutige Sichtbarkeit, `403` und technische
  Nichtverfügbarkeit.
- Der Provisioning-Test belegt `view-clients` als Pflichtrecht und den Entzug
  von `manage-clients`; ein Übergangstest erzwingt Hinzufügen vor Entzug.
- Status-, Audit- und UI-Tests belegen die logische Serviceidentität für
  Struktur-, Access- und Reconcile-Evidenz.
- Vor Production müssen eine echte Tenant-IAM-Rechteprobe und eine abgelehnte
  Clientmutation mit derselben Serviceidentität auf Staging nachgewiesen sein.

#### Abschlussnachweis für den Events-Inhaltseditor

- `EventsDetailContentTab` ist von 809 auf 14 Funktionszeilen und von 41/57 auf 1/1 zyklomatische/kognitive Komplexität reduziert.
- Termine, Ortsdaten, Veranstalter, Beschreibung/Medien sowie die drei Repeater-Familien besitzen jeweils einen sichtbaren plugininternen Owner; der Root-Tab enthält keine parallele Inline-Implementierung mehr.
- Die produktive Zielstruktur umfasst 848 statt 854 TypeScript-/TSX-Zeilen, also netto −6 Zeilen. Alle sechs Zieldateien bleiben unter 260 Dateizeilen und alle neuen Funktionen unter 80 Funktionszeilen. Der Refactor hat weder einen neuen öffentlichen Export noch eine Dependency oder Shared-Abstraktion eingeführt.
- Characterization-Tests sichern alle acht Editorbereiche sowie Hinzufügen, Entfernen, Reihenfolge, leere Defaults, bedingte Felder, Medien- und Geocoding-Verträge. Unit-, Type-, Lint-, Boundary-, Fallow- und OpenSpec-Nachweise bilden den verbindlichen Abschluss.
- Der pfadsensitive Fallow-New-only-Audit meldet drei in neue Section-Dateien verschobene Bestandsblöcke formal als eingeführt. Der direkte Produktionsvergleich weist jedoch neun Events-bezogene Clone-Gruppen in der Baseline und drei im Zielstand aus; workspaceweit sinken die Clone-Gruppen von 680 auf 678 und die duplizierten Zeilen von 26.870 auf 26.756. Neue kritische Komplexität, neuer Dead Code und neue Boundary-Verletzungen liegen nicht vor.

### Qualitätsziele für die Kasseler Mandantenanlage

- Ein angenommener Create-Lauf erreicht innerhalb seiner Deadline
  `awaiting_activation` oder `failed`; ein offener Status gilt nicht als
  technischer Erfolg.
- Prozessabbruch und Redelivery dürfen weder Doppelaktivierung noch verlorenen
  Lifecycle-Wake-up erzeugen.
- Leere, fehlende, veraltete oder nicht zur Aktivierung passende
  Plugin-Composition muss fail-closed bleiben.
- Die manuelle Aktivierung setzt korrelierten Keycloak-Erfolg, Routerübernahme,
  öffentliches TLS, snapshotkompatible Modul-Readiness, Login-Nachweis und eine
  aktuelle actor-/revisions-/evidenzgebundene Bestätigung voraus.
- Fehler und Retry erhalten bestehende Registry-, Keycloak-, Secret-, Lifecycle-
  und Routerartefakte für Diagnose und Reconciliation.

### Qualitätsziele für Tenant-Erstellung und Bestands-Realm

- Ein Create-Blocker hinterlässt weder Tenant noch Auftrag oder Erfolgsaudit;
  ein erfolgreicher Create hinterlässt immer einen dauerhaften Folgepunkt.
- Realm-Katalog, UI, MCP und Create-Service verwenden dieselbe Auswahl- und
  Ownership-Semantik.
- Jeder sichtbare Blocker nennt Auswirkung, Behebung, Folgeprüfung und
  Korrelation, ohne Providertext, PII oder Secrets offenzulegen.
- UI und MCP bieten nur die serverseitig erlaubte nächste Mutation an.

### Distributionsintegrität

- Der Standardbuild darf weder SSF-Plugin-Code noch SSF-IAM- oder Job-Beiträge enthalten.
- Das SSF-Artefakt enthält nur SSF und Media; Image-Label, eingebettetes Manifest und geprüfter Digest müssen übereinstimmen.

## Nachweise für Tags und ClamAV

Tag-Normalisierung, Patch-Semantik, serverseitige Suche und Cursor-Bindung werden gezielt getestet; PostgreSQL belegt die instanzisolierte Filterabfrage. Der lokale Integrationstest mit echtem ClamAV und einer isolierten S3-Testinstanz prüft anonyme Zugriffssperre, EICAR-Ablehnung, Signaturablauf und die Veröffentlichung derselben geprüften Bytes trotz Überschreiben des Eingangs. Die 24-/72-Stunden-Regel wird mit kontrollierter Zeit geprüft. Diese lokale Evidenz ersetzt nicht die Storage-/Monitoring-Abnahme im Zielbetrieb.

### Akzeptanz der redaktionellen Create-Onepager

- Alle acht zuständigen Create-Ansichten zeigen die bisherigen zulässigen Eingaben ohne Editor-Tabwechsel. Die gespeicherten Edit-Ansichten behalten ihre Funktionen und bestehenden Save-Inputs.
- Zusatzabschnitte erhalten Werte und Medienreihenfolge; fehlerhafte geschlossene Abschnitte werden vor dem Fehlerfokus geöffnet. Beide Primäraktionen verwenden denselben Submit-Zustand und lösen keine parallele Anlage aus.
- Redaktionelle Hilfen und Speicherwirkung sind in de/en vorhanden und über Tastatur sowie assistive Technik erreichbar. Generische Items benötigen keinen gesonderten Einsteigerflow.
- Der Create-Verlassensschutz unterscheidet unveränderte Formulare, tatsächliche Eingaben und bloßes Öffnen des Medienpickers. Abbrechen erhält Eingaben; Verwerfen erreicht das Ziel. Bestätigte Saves warnen nicht erneut, spätere Eingaben während Save/Medien-Retry bleiben geschützt und bestätigte Anlagen werden nicht dupliziert.
- Gezielte Plugin-Tests und repräsentative Browserflows belegen das technische Verhalten. Ein Durchlauf mit ungeschulten Personen wurde nicht durchgeführt. Nach ausdrücklicher Nutzerentscheidung wird die Praxistauglichkeit anhand des Kundenfeedbacks bewertet; der Vorabtest ist kein aktueller Abschlussblocker. Technische Tests werden nicht als menschlicher Verständlichkeitsnachweis dargestellt.

## Datenintegrität bei Gutscheinen

Ein Gutschein-Save muss sämtliche schreibbaren POI- und Geschwisterfelder erhalten oder vor dem Write ablehnen. Lokale Tests prüfen Schema, Roundtrip, UUID-Zuordnung, Kontext-/Rechteprüfung, Bestätigung, Sichtbarkeit, Nutzungsgrenzfälle und Response-Verlust mit Reload. Ein Provider-Write wird nicht automatisch wiederholt. Die isolierte Mainserver-/App-Abnahme bleibt ein eigener Nachweis; siehe [Gutscheinreferenz](../reference/vouchers.md).

## Funktionserhalt bei UI-Migrationen

Visuelle Änderungen erhalten Felder, Aktionen, Rechte, URL-Zustände und
Speicherwirkungen. Gemeinsame Tabs sichern Eingaben, Dirty-Markierungen und
bereits besuchte Bereiche; optionale Vorladung verändert nicht selbst den
aktiven Bereich. Bestehende Fokusaktivierung bleibt erhalten. Kontrast-,
Komponenten- und Browserprüfungen ergänzen visuelle Referenzen mit synthetischen
Daten. Ein Screenshot oder grüner Axe-Lauf allein belegt weder vollständige
Barrierefreiheit noch fachliche Abnahme. Fehlende Designabdeckung wird explizit
dokumentiert und darf keine Funktion still entfernen.

## Baustellenplugin

Baustellen müssen nach einer verlorenen Antwort oder einem lokalen Teilfehler ohne erneuten Provider-Write wieder aufgenommen werden. Lokale Schema-, Roundtrip-, Rechte- und Formulartests belegen diesen Vertrag. Das verbleibende Konkurrenzfenster zu externen Mainserver-Schreibern und die separate Ziel-App-Abnahme werden ausdrücklich ausgewiesen. Siehe [Baustellenreferenz](../reference/construction-sites.md).

## Stellenplugin

Job-Vertragstests müssen ersetzende Provider-Mutationen und unabhängigen Readback einschließlich zusätzlicher Arbeitgeber/Kontakte/Daten, Nullable-Metadaten und typübergreifender externe-ID-Kollisionen abdecken. Weitere Pflichtfälle sind Antwortverlust, Reload, Kontextwechsel, lokale Teilfehler und bestätigtes Löschen ohne automatischen Retry. Das verbleibende externe Konkurrenzfenster, die akzeptierte Importreferenz-Ausnahme und die gesonderte Live-/App-Abnahme werden ausdrücklich ausgewiesen. Siehe [Stellenanzeigenreferenz](../reference/jobs.md).


## Plugin-QS über Repository-Grenzen

- Wenn ein Plugin ausgelagert wird, erfassen die gemeinsamen Prüfer weiterhin seine vollständigen produktiven Quellen. Bei fehlender Coverage oder leerem externen Scope scheitert der Nachweis. Für neue Plugins gelten 85 % je Gesamtmetrik und die vorhandene New-Code-/Regressions-/Komplexitäts-Policy.
- Wenn ein Paket nur durch zufällige Elternabhängigkeiten funktioniert, scheitert der frische Consumer außerhalb des Studio-Baums. Commit, öffentliche Peers und Paket-Digest sind Teil der Evidenz.
- Wenn Sitzung, Instanz, Modulaktivierung oder Rechte fehlen beziehungsweise entzogen werden, verhindert der tatsächliche Host-Dispatcher den direkten Zugriff. Ein Fehler im tatsächlichen Audit-Insert rollt die Konfigurationsänderung vollständig zurück; ein Readback belegt den unveränderten Zustand.
- Wenn sich öffentliche SDK-/UI-/Host-Verträge ändern, muss das Referenzpaket gegen den neuen Kandidaten geprüft werden, auch ohne Plugin-Commit. Veröffentlichung und Studio-Übernahme müssen dieselben geprüften Paketbytes verwenden. CI-Erfolg, manuelle UI-/Fachabnahme und Freigabe als Musterlösung bleiben getrennte Nachweise.

## Statische Seiten

Die Abnahme prüft in einer Testkommune die drei Scopes pro Aktion, den Zugriff nach Inhaberwechsel und die unabhängige Bestätigung der Veröffentlichung per Mainserver-ID. Sie prüft außerdem, dass sich visuell erstellte Inhalte nach dem Veröffentlichen direkt weiterbearbeiten lassen und dass HTML mit Bearbeitungsrecht auch dann editierbar bleibt, wenn der visuelle Editor es nicht darstellen kann. Bei einem Konflikt bleibt der veröffentlichte Quelltext zum Vergleich einsehbar. [Fachreferenz](../reference/static-pages.md)
