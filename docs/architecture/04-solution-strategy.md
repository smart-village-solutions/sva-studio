# 04 Lösungsstrategie

## Zweck

Dieser Abschnitt dokumentiert die strategischen Leitentscheidungen und
Architekturprinzipien auf IST-Basis.

## Mindestinhalte

- Leitprinzipien (z. B. API-first, modulare Architektur)
- Architekturtreiber und Zielkonflikte
- Strategische Entscheidungen mit Verweisen auf ADRs

## Aktueller Stand

### Leitprinzipien

- Monorepo mit klaren Paketgrenzen und Workspace-Abhängigkeiten (`workspace:*`)
- Framework-agnostische Kernlogik in `@sva/core`, Integration in App-Ebene
- Plugin-SDK-Boundary: Plugins greifen ausschließlich über `@sva/plugin-sdk` auf Host-APIs zu
- Fachliche Serverausführung und Persistenzadapter gehören in das owning Plugin-Runtime-Package; der Host stellt am bestehenden Composition-Punkt ausschließlich benötigte technische Fähigkeiten bereit und behält Authentifizierung, Autorisierung, Tenantkontext, Queue und privilegierte Worker-Lanes.
- Standardisierte technische Wiederverwendung zwischen CRUD-Content-Plugins wird im Plugin-SDK zentralisiert; es gibt keine direkten Plugin-zu-Plugin-Abhängigkeiten
- Plugin-Vertrag v1: Routen, Navigation, Content-Typen, Admin-Ressourcen und Übersetzungen werden als statische SDK-Metadaten beschrieben; Guard-Anwendung und Route-Materialisierung bleiben Host-Verantwortung
- Plugin-Plattform v2 erweitert dieses Zielbild um Manifest-, Katalog-, Loader- und Runtime-Verträge, damit lokale Entwicklung und externe Distribution denselben hostvalidierten Snapshot-Pfad nutzen
- Der Account-Create-Pfad der Auth-Runtime kennt keine konkrete Plugin-Implementierung. Die App-Composition bindet einen optionalen, typisierten Beitrag im bestehenden Runtime-Snapshot; nur das SSF-Buildprofil importiert SSF-Claim-Ableitung und SSF-OIDC-Anforderungen. Ohne Beitrag bleibt die Core-Benutzeranlage funktionsfähig.
- Neue asynchrone Keycloak-Aufträge tragen die von der App validierten Plugin-OIDC-Anforderungen als versionierten, unveränderlichen Queue-Snapshot. Der getrennte Provisioner verwendet diesen Snapshot unverändert. Unversionierte Bestandsaufträge entsprechen dem früheren Vertrag ohne Plugin-OIDC-Anforderungen; unvollständige versionierte Aufträge brechen vor der Ausführung fail-closed ab. Installationen mit Plugin-OIDC-Anforderungen müssen unversionierte Aufträge vor dem Versionswechsel mit dem bisherigen Worker leeren.
- Plugin-Manifeste deklarieren verpflichtend den Extension-Tier `feature`, `admin` oder `platform`. Nur freigegebene Admin-/Plattform-Tiers dürfen Plattformbeiträge für `instance_registry_admin` in den kanonischen Snapshot einbringen; Fachplugins bleiben tenantgebunden.
- Der versionierte Manifestvertrag deklariert außerdem `optional`, `automatic` oder `required`; `iam.instance_modules` materialisiert die Richtlinie als einzigen effektiven Tenant-Aktivierungszustand und erhält manuelle Overrides für automatische Plugins.
- Der App-Prozess der `default`-Lane ist im Standard-Deployment alleiniger Owner des revisionsgebundenen Aktivierungsrichtlinien-Fleet-Reconcile und seiner prozesslokalen Metriken. Transiente Konflikte werden früh erneut versucht; unbekannte Fehler bleiben mit begrenztem Fehlercode fail-closed degradiert.
- Aktivierung und Fachbereitschaft bleiben getrennte Verträge. Für Plugins mit Tenant-Lifecycle gibt der Host Fachrouten und normale Plugin-Jobs erst bei valider, nicht blockierender Readiness frei; fehlende, ungültige, suspendierte oder blockierte Evidenz bleibt fail-closed.
- Plugin-Governance folgt einem einheitlichen Namespace-Modell: plugin-beigestellte registrierte Host-Identifier verwenden `<pluginId>.<name>`, während Core-Identifier bewusst hosteigen und unqualifiziert bleiben dürfen
- Trennung von client-sicheren und serverseitigen Routen/Handlern
- Gemeinsame serverseitige Fachverträge mehrerer Apps liegen im owning Workspace-Package; direkte Quellimporte zwischen unterschiedlichen Verzeichnissen unter `apps/` sind nicht zulässig
- Observability über OTEL-Standards statt vendor-spezifischer App-Anbindung
- Die lokale technische Dokumentation folgt denselben Ownership-Grenzen wie das System: Architektur, Entwicklung, Betrieb, Referenz und Governance besitzen klar benannte Einstiege und Pflege-Trigger. Zeitgebundene Nachweise und externe Anwenderdokumentation bleiben getrennt.
- IAM folgt einer klaren Verantwortungsgrenze: Keycloak für Identity, Postgres für IAM-Fachdaten, Redis nur als Laufzeit-Cache
- Auth-Sessions folgen einer klaren Führungslogik: `expiresAt` ist fachlich maßgeblich; Cookie und Redis-TTL sind abgeleitete Technik
- Refresh und Organisationswechsel erhalten die aktuelle Sessiongeneration: Redis-Änderungen sind vergleichsgeprüft und begrenzt, Refreshes derselben Session werden pro Prozess zusammengeführt, und Browserantworten aus älteren Identitäts-/Kontextgenerationen werden verworfen.
- Redis-Permission-Snapshots sind der primäre Shared-Read-Path für effektive IAM-Berechtigungen; der lokale In-Memory-Cache dient nur als L1
- PostgreSQL-Revisionsvektoren sind die autoritative Gültigkeitsgrenze für L1 und Redis. `NOTIFY` beschleunigt Eviction, entscheidet aber nicht über Korrektheit.
- Die Browser-UI trennt Identität und Session (`AuthProvider`) vom scopegebundenen Berechtigungszustand (`EffectiveAccessProvider`). Nicht aufgelöste, ladende oder fehlerhafte Access-Snapshots geben keine UI-Aktion frei.
- Tenant-UI-Zugriff verlangt die vollständig qualifizierte Action und, wo ein Fachmodul existiert, zusätzlich dessen aktuelle Modulzuweisung. Plattformzugriff verwendet ausschließlich technische Plattformrollen.
- Verknüpfte Plugin-Actions, Routen, Navigation und deklarative Server-Handler müssen Scope und vollständige Autorisierungsanforderung konsistent deklarieren; widersprüchliche Beiträge werden vor der Snapshot-Veröffentlichung fail-closed abgewiesen.
- Die Router-Materialisierung wählt anhand der hostvalidierten Auth-Auflösung genau den Plattform- oder Tenant-Beitragsbaum. `/auth/me` übermittelt diese Auflösung auch ohne Session als nicht-sensiblen Scope-Header, damit Server und Browser denselben Baum erzeugen.
- `instanceId` ist der kanonische Mandanten-Scope für IAM-Datenzugriff und Autorisierung und wird als fachlicher String-Schlüssel geführt
- `organizationId` bleibt im IAM ein optionaler Fachkontext innerhalb einer Instanz und bindet instanzweite Rechte nicht implizit an eine Organisation
- Verwaltete IAM-Permissions klassifizieren ihre Laufzeitsemantik explizit über `runtimeScope = instance | record | organization_context`; `accessScope` bleibt auf datensatzbezogene Rollen-Zuordnungen begrenzt
- Für tenant-spezifische Logins stammt `instanceId` aus Host, Registry und dem zugeordneten Realm-Scope; ein benutzerbezogener OIDC-Claim ist nur Interop-/Diagnoseartefakt und kein zweites Login-Gate
- Externe SVA-Mainserver-Zugriffe laufen strikt serverseitig; Credentials werden policy-gesteuert aus aktivem Organisationskontext oder aus dem persönlichen Benutzerkontext aufgelöst
- Mainserver-Credentials gelten erst nach einem instanz- und principalgebundenen Read-back als einsatzbereit; Projection-Refreshes brechen bei `missing`, `partial`, `stale` oder `unavailable` vor dem Upstream-Aufruf ab
- Stille Credential-Recovery lädt vorhandene persönliche Attribute erneut oder sichert ausschließlich dieselbe bekannte verifizierte Organisationsversion aus dem eindeutig zugeordneten Keycloak-Account lokal zurück. Sie läuft nur im autorisierten, CSRF-geschützten POST-Refresh, verändert keine externe Identität und begründet keine allgemeine Credential-Verwaltungsberechtigung (Präzisierung von ADR-051).
- Der SVA-Mainserver wird über ein dediziertes Integrationspaket mit client-sicheren Root-Exports und serverseitigem `./server`-Subpfad angebunden
- Instanzbezogene Upstream-Endpunkte liegen in Postgres; Mainserver-Credentials liegen organisationsgebunden in Postgres oder personenbezogen in Keycloak, abhängig vom fachlichen Organisationskontext
- Datenbankmigrationen bleiben SQL-first und werden über einen repository-lokalen, versionsgepinn­ten `goose`-Pfad statt über ad-hoc SQL-Ausführung standardisiert
- IAM-Server-Module folgen der Package-Zielarchitektur: Auth-Runtime, IAM-Core, IAM-Admin, IAM-Governance und Instance-Registry haben getrennte Ownership.
- HTTP-spezifische Fehlerantworten werden nicht im Core modelliert, sondern serverseitig über gemeinsame Utilities in `@sva/server-runtime`
- Geschützte Studio-API-Fehler erhalten an der abschließenden HTTP-Grenze eine stabile `X-Request-Id` und genau ein strukturiertes Ergebnisereignis; sichere Fehlerreferenzen laufen über SDK bis zur Editoranzeige. Browsermeldungen bleiben begrenzte, nicht autoritative Beobachtungen.
- Doku-getriebene Architekturpflege (arc42 + OpenSpec + ADR)
- Versionierte Studio-Releases bleiben im bestehenden Build-/Promote-Pfad: `main` integriert über Dev, während ein Prod-basierter Hotfix einen exakt validierten alten Quell-SHA mit aktuellem Main-Controller baut und testet. Git-Tag und GitHub-Release sind menschliche Metadaten; Digest und Live-Readback sind die Deploy-Identität (ADR-066).
- UI-Shell folgt semantischen Design-Tokens statt direkter Farbcodes und bleibt kompatibel zu Tailwind-/shadcn-Primitives
- Wiederverwendbare Studio-UI für Host-Seiten und Plugin-Custom-Views liegt in `@sva/studio-ui-react`; App-interne Komponenten bleiben Shell- oder Host-Bindings und sind keine öffentliche Plugin-API. Die framework-agnostische Rich-Text-Allowlist wird über den browser-sicheren Subpfad `@sva/core/rich-text-html-policy` geteilt; Browser und Server wenden sie mit laufzeitgeeigneten Sanitizern an.
- Medienmanagement ist eine hostseitige Querschnitts-Capability: Domänenvertrag in `@sva/media`, Persistenz in `@sva/data-repositories`, Runtime in `@sva/auth-runtime`, Host-UI unter `/admin/media`, Plugin-Bindings nur über `@sva/plugin-sdk` und `@sva/studio-ui-react`
- Hintergrundprozesse und asynchrone Folgearbeiten werden über einen hostgeführten, runner-agnostischen Plattformvertrag standardisiert; Graphile Worker ist die bevorzugte erste interne Runner-Implementierung, Temporal bleibt eine dokumentierte spätere Eskalationsoption. Auth-Runtime erkennt fatale Lane-Ausfälle und retiert den Pool fail-closed; der Serverprozess beendet sich anschließend mit Fehlerstatus, während Swarm alleiniger begrenzter Restart-Owner bleibt.
- Wiederkehrende Mainserver-HTTP-Basis, Standard-Content-Metadaten und kleine UI-nahe Utilities werden für News, Events und POI im `@sva/plugin-sdk` gebündelt; fachliche Modelle und Editor-Spezialisierungen bleiben in den Plugins
- Theming wird instanzfähig gedacht: `instanceId` kann Theme-Varianten bestimmen, Light/Dark-Mode bleibt dabei ein orthogonaler Modus

### Architekturtreiber

- Hohe Typsicherheit und Wartbarkeit bei wachsender Modulanzahl
- Erweiterbarkeit durch Plugins und zentrale Route-Registry
- Deterministische Ownership und Kollisionsvermeidung für plugin-beigestellte Host-Registrierungen
- Reproduzierbarkeit über standardisierte Nx-/pnpm-Workflows
- Frontend-App-Workflows werden als explizite Nx-Targets mit dedizierten Executor-Semantiken modelliert
- Betriebsfaehigkeit mit strukturierter Telemetrie
- Security/Privacy-Anforderungen an Auth und Logging
- Deterministische Session-Wiederherstellung und erzwungener Re-Login ohne Browser-Tokenhaltung
- Sichere Delegation von Upstream-Zugriffen ohne Credential-Leakage in Browser, Session oder persistente Studio-Speicher
- Konsistenter Fehlervertrag und korrelierbare Logs über Infrastruktur- und Fachschicht hinweg
- Konsistente, zentrale Autorisierungsentscheidungen statt verteilter Fachmodul-Logik
- Konsistente UI-Branding-Schicht mit zentraler Theme-Auflösung statt komponentenlokaler Farbdefinitionen
- Transparenz im IAM über getypte Read-Modelle statt Roh-JSON-Ausgaben in Admin- und Self-Service-Views
- Gruppen werden als eigenständige IAM-Entität mit eigener API, eigener UI und eigener Event-Invalidierung modelliert statt als implizite Rollenbeimischung
- Rechte werden tenantlokal über Rollen und Gruppen modelliert; direkte Nutzerrechte und fachliche `deny`-Permissions sind nicht Teil des Zielmodells.
- Datensatzbezogene Rollenrechte werden nicht über neue Rollenfamilien vervielfacht, sondern über additive Assignment-Scopes pro Rollen-Permission (`all`, `own`, `organization`) konkretisiert
- Transparenz in Admin- und Diagnosepfaden zeigt deshalb nicht nur Herkunft und Restriktionen, sondern auch die explizite Laufzeitklassifikation eines Rechts

### Zielkonflikte (aktuell sichtbar)

- Hohe Flexibilität (code-based + file-based Routing) vs. Komplexität
- Schneller Dev-Flow vs. strenge Security-/PII-Kontrollen
- Multi-Tooling (Nx, TanStack, OTEL) vs. Einarbeitungsaufwand

### Strategische Entscheidungen (Auswahl)

- Frontend-Framework: `ADR-001`
- Plugin-Architektur: `ADR-002`
- Plugin-SDK-Vertrag v1: `ADR-034`
- Plugin-Plattform v2 für externe Distribution und host-owned Runtime: `ADR-041`
- Generischer Plugin-Tenant-Lifecycle und fail-closed Fachzugriff: `ADR-058`
- Fleet-Reconcile-Ownership und begrenzte Retry-Semantik: `ADR-063`
- Design-Token-Architektur: `ADR-003`
- Monitoring-Stack: `ADR-004`
- Logging-Pipeline und Label-Policy: `ADR-006`, `ADR-007`
- Coverage-Reporting mit externem Transparenz-Layer: `ADR-008`
- IAM-Identity-Basis und Scoping: `ADR-009`, `ADR-011`
- Swarm-/Traefik-Referenzprofil und Multi-Host-Auth-Grenze: `ADR-019`, `ADR-020`
- IAM-Permission-Modell und Laufzeitpfad: `ADR-012`, `ADR-013`, `ADR-014`
- IAM-IdP-Abstraktion für Keycloak-Admin-Pfade: `ADR-016`
- IAM-Server-Modularisierung und Restschuld-Führung: `ADR-017`
- Session-Lifecycle, Forced Reauth und kontrolliertes Silent SSO: `ADR-023`
- Mainserver-Delegation und Integrationsgrenze: `ADR-021`, `ADR-045`
- OSS-Standard für SQL-Migrationen: `ADR-029`
- Standard für Hintergrundprozess-Orchestrierung: `ADR-040`
- Registry-basierte Instanzfreigabe und gemeinsamer Provisioning-Vertrag: `ADR-030`
- Plattform-/Tenant-Rollenmodell und Legacy-Standardrollen: `ADR-046`
- Package-Zielarchitektur-Hard-Cut: OpenSpec-Change `refactor-package-target-architecture-hard-cut`

Referenzen:

- `../adr/ADR-001-frontend-framework-selection.md`
- `../adr/ADR-002-plugin-architecture-pattern.md`
- `../adr/ADR-003-design-token-architecture.md`
- `../adr/ADR-004-monitoring-stack-loki-grafana-prometheus.md`
- `../adr/ADR-006-logging-pipeline-strategy.md`
- `../adr/ADR-007-label-schema-and-pii-policy.md`
- `../adr/ADR-008-codecov-coverage-reporting-and-gates.md`
- `./iam-service-architektur.md`
- `../adr/ADR-034-plugin-sdk-vertrag-v1.md`
- `../adr/ADR-041-plugin-plattform-v2-fuer-externe-distribution.md`
- `../adr/ADR-058-generischer-plugin-tenant-lifecycle-und-readiness-gate.md`
- `../adr/ADR-019-swarm-traefik-referenz-betriebsprofil.md`
- `../adr/ADR-020-kanonischer-auth-host-multi-host-grenze.md`
- `../adr/ADR-017-modulare-iam-server-bausteine.md`
- `../adr/ADR-023-session-lifecycle-forced-reauth-und-silent-sso.md`
- `../adr/ADR-021-per-user-sva-mainserver-delegation.md`
- `../adr/ADR-045-organisationsgebundene-mainserver-credentials-und-policy-gesteuerte-delegation.md`
- `../adr/ADR-030-registry-basierte-instance-freigabe-und-provisioning.md`
- `../adr/ADR-040-graphile-worker-als-standard-fuer-hintergrundprozesse.md`
- `../adr/ADR-046-plattform-vs-tenant-rollenmodell-und-legacy-standardrollen.md`

### Fortschreibung 2026-04: Registry-basierte Tenant-Freigabe

- Tenant-Freigabe wird nicht mehr strategisch über tenant-spezifische Env-Konfiguration modelliert, sondern über eine zentrale Registry in Postgres.
- Root-Host bleibt die einzige globale Control-Plane-Oberfläche; Tenant-Hosts dienen nur dem instanzgebundenen Betrieb.
- HTTP, Studio-UI und Ops-CLI verwenden denselben fachlichen Provisioning-Vertrag für Neuanlage und Statusmutationen.

### Fortschreibung 2026-04: Package-Zielarchitektur-Hard-Cut

- Die früheren Sammelrollen von `@sva/auth`, `@sva/data` und `@sva/sdk` sind in Zielpackages getrennt.
- Authentifizierung und Runtime-Routen liegen in `@sva/auth-runtime`; Benutzer-/Rollen-/Gruppen-/Organisationsverwaltung liegt in `@sva/iam-admin`; Governance, Legal Texts und DSR liegen in `@sva/iam-governance`; Instanzverwaltung und Provisioning liegen in `@sva/instance-registry`.
- Plugin-Verträge laufen über `@sva/plugin-sdk`, serverseitige Hilfen über `@sva/server-runtime`, Browser-Datenzugriff über `@sva/data-client` und DB-Repositories über `@sva/data-repositories`.
- Die Package-Grenzen werden durch Nx-`depConstraints`, ESLint-Importverbote und serverseitige Runtime-Checks abgesichert.

### Fortschreibung 2026-04: Studio-UI-Boundary für Host und Plugins

- `@sva/studio-ui-react` ist die gemeinsame React/shadcn-basierte UI-Basis für wiederverwendbare Seiten-, Formular-, Tabellen-, Aktions- und Zustandsbausteine.
- Plugin-Custom-Views bleiben zulässig, wenn sie hostmaterialisierte Routen, Guards und Shell respektieren und gemeinsame UI aus `@sva/studio-ui-react` komponieren.
- Plugins dürfen keine App-internen Komponenten aus `apps/sva-studio-react/src/**` importieren und keine parallelen Basiscontrols für Buttons, Inputs, Tabellen, Tabs, Dialoge oder Alerts einführen.
- Spezialisierte Fach-Controls wie Rich-Text, Upload, Medienauswahl, Farbe, Icon oder Geo-Auswahl werden erst bei pluginübergreifendem Bedarf in `@sva/studio-ui-react` aufgenommen; bis dahin bleiben nur fachspezifische Wrapper erlaubt, die Studio-Primitives erhalten.

### Fortschreibung 2026-08: Kontextgebundenes Speicherfeedback

- Normale Create- und Update-Aktionen verwenden ihren sichtbaren Formular- und Buttonkontext statt Toast, Modal oder Overlay.
- `@sva/studio-ui-react` besitzt die gemeinsame Save-Darstellung, das feste Zwei-Sekunden-Timing, die Live-Region und persistente technische Formularfehler; Fachvalidierung, Mutation, Fehlermapping und sichere Retry-Semantik verbleiben im Host- oder Plugin-Flow.
- Erfolgreiche Create-Flows wechseln auf die kanonische Detailroute und übergeben den an die Datensatz-ID gebundenen Erfolg einmalig im transienten Router-History-State.
- Destruktive Aktionen und Job-/Progress-Feedback folgen eigenen kontextgebundenen Verträgen und erzeugen keine generische Outcome- oder Feedback-Registry im Core oder Plugin-SDK. Destruktives Feedback besitzt kein Undo; fachliches Restore bleibt eine separat autorisierte Aktion.
- `@sva/studio-ui-react` stellt gemeinsame destruktive Dialog-/Ergebnisprimitives und die gemeinsame Job-Kurzsicht bereit. Der Hostvertrag bleibt alleinige Wahrheit für Jobstatus und erlaubte Folgeaktionen.

### Fortschreibung 2026-05: Plugin-Plattform v2 als Zielbild für externe Distribution

- Der statische Plugin-SDK-Vertrag v1 bleibt ein bewusst dokumentierter Zwischenstand, ist aber nicht mehr das vollständige Zielbild der Plattform.
- Strategisch führt Studio ein Dual-Model ein: lokaler `development source mode` und installierter `distribution mode` laufen über denselben kanonischen Descriptor- und Snapshot-Vertrag.
- Manifest, Katalog, Loader und host-owned Runtime sind eigene Zielrollen. Sie dürfen nicht implizit in App-Lokalcode, Plugin-spezifischen Hilfsmodulen oder im generischen `@sva/plugin-sdk` verschwinden.
- Routing, IAM, Audit, Jobs und weitere Runtime-Consumer lesen künftig denselben validierten Host-Snapshot, statt sich Daten aus statischen App-Listen oder parallelen Teilregistries zusammenzusuchen.

### Fortschreibung 2026-04: IAM-Diagnostik vor Refactoring

- Größere IAM-Refactorings setzen künftig eine vorgelagerte Diagnose- und Analysephase voraus.
- Strategisch führend ist nicht eine einzelne Fehlermeldung, sondern die Trennung zwischen Auth-, Session-, Actor-/Membership-, Keycloak-, Schema- und Registry-/Provisioning-Ursachen.
- Öffentliche Diagnostik bleibt allowlist-basiert; tiefe Rohfehler bleiben weiterhin im OTEL- und Serverlog-Pfad.
- Der aktuelle Analysebefund ist in `../reports/iam-diagnostics-analysis-2026-04-19.md` versioniert; der dort vorbereitete Folgechange ist der bevorzugte Ausgangspunkt für die eigentliche Umsetzung.

### Fortschreibung 2026-04: Kanonischer IAM-Projektions- und Reconcile-Vertrag

- User-Sync und Rollen-Reconcile werden als fachlich deterministische Laufzeitverträge behandelt und nicht mehr nur als technische Admin-Hilfsaktionen.
- Führend ist ein gemeinsamer Projektionskern von Keycloak-Identität (`sub`), tenant-spezifischem Auth-Scope (`instanceId` aus Host/Registry/Realm), IAM-User und Membership bis zur Darstellung in `/auth/me`, `/account`, `/admin/users` und `/admin/roles`.
- Für tenant-spezifische Logins gehört ein lesbares tenantgebundenes `auth_client_secret` normativ zum Laufzeitvertrag; Plattform-Secrets sind dafür kein stiller Fallback.
- Auf dem Root-Host wird derselbe IAM-v1-Routenvertrag im `platform`-Scope ausgewertet; Plattform-User und Plattform-Rollen stammen aus dem Plattform-Realm und benötigen keine tenantgebundene `instanceId`.
- Tenant-Admin-abhängige Reconcile- und Sync-Pfade reagieren fail-closed, sobald blockerrelevanter Drift in Registry oder Provisioning erkannt wird.

### Fortschreibung 2026-06: Keycloak-Rollenabgleich auf technische Sonderrollen begrenzt

- Keycloak bleibt führend für Identität, Login, Realm-Zugang, Benutzerkonto und technische Sonderrollen; tenantlokale Fachrollen, Gruppen und Permissions sind ausschließlich IAM-DB-kanonisch.
- Der technische Rollenschnitt ist hart begrenzt: `system_admin` im Tenant-Kontext und `instance_registry_admin` im Plattform-Kontext. Andere Keycloak-Realm-Rollen begründen keine tenantseitige Fachautorisierung.
- `/auth/me` und Session-Projektionen liefern getrennte Sichten: `roles` enthält kanonische IAM-Rollen inklusive gruppenabgeleiteter Rollen, `keycloakRoles` enthält rohe Keycloak-Rollen nur für Diagnose und Betrieb.
- Platform-Scope und Tenant-Scope bleiben getrennte Admin-Pfade: Platform-Scope nutzt den Platform-Admin-Keycloak-Client, Tenant-Scope den Tenant-Admin-Keycloak-Client der Instanz. Der breite Rollenabgleich ist dabei kein Sollmodell mehr.
- Rollen-CRUD für normale Tenant-Rollen ist DB-only. Keycloak-Mutationen bleiben auf technische Sonderrollen, Realm-Zugang und benutzernahe Identity-/Credential-Flows beschränkt.
- Reconcile repariert fehlende oder abweichende technische Sonderrollen. Fehlende fachliche DB-Rollen in Keycloak sind kein Fehler; nicht-technische Keycloak-Rollen werden nur als Legacy-/Drift-Diagnose oder `manual_review` berichtet.
- Browser- und UI-Verträge behalten `classification`, `requestId` und `safeDetails` vollständig, damit Diagnose, Operator-Handlung und Fachzustand nicht auseinanderlaufen.

### Fortschreibung 2026-04: Tenant-IAM-Betriebsstatus auf der Instanz-Detailseite

- Die Instanz-Detailseite bleibt der führende Root-Host-Bedienpunkt für tenantbezogene IAM-Betriebsdiagnostik; sie ergänzt den bestehenden Registry- und Provisioning-Blick um den separaten Fachvertrag `tenantIamStatus`.
- `tenantIamStatus` trennt bewusst zwischen Struktur-/Konfigurationssicht (`configuration`) und operativer Rechte- und Reconcile-Sicht (`access`, `reconcile`), damit ein grüner Provisioning-Befund keinen operativen Tenant-IAM-Fehler überdeckt.
- Tenant-IAM-Diagnostik bleibt on-demand und fail-closed: die Detailseite löst keine automatische Rechteprobe aus, erlaubt aber eine explizite read-only Access-Probe gegen den tenantlokalen Admin-Client.
- Normale Tenant-Reconcile-Läufe verwenden strategisch keinen Plattform- oder Root-Fallback mehr; fehlende Tenant-Admin-Rechte oder Konfigurationsdrift bleiben als eigener Tenant-IAM-Befund sichtbar.

### Fortschreibung 2026-09: Eindeutige Serviceidentitäten im Tenant-IAM-Doctor

- Der Doctor aggregiert Fachbefunde, führt aber keine Keycloak-Prüfung unter
  einer eigenen Superidentität aus.
- Strukturstatus gehört zum Provisioning Service; die Access-Probe verwendet
  ausschließlich den tenantgebundenen Tenant IAM Service. Reconcile bleibt als
  dritte Evidenzachse getrennt.
- Fehlende Sichtbarkeit ist kein Existenzbeweis. Ein leeres Client-Suchergebnis
  ohne belastbare Lesesicht bleibt `unknown` statt `missing`.
- Tenant-IAM besitzt `view-clients`, aber kein `manage-clients`; die
  Schreibhoheit über Realm- und Clientstrukturen bleibt beim Provisioner.

### Fortschreibung 2026-04: Registrierungsvertrag für Admin-Ressourcen

- CRUD-artige Admin-Flächen werden strategisch nicht mehr als lose Einzelrouten im Host verdrahtet, sondern über einen deklarativen Admin-Ressourcenvertrag aus Workspace-Packages beschrieben.
- Der Host bleibt führend für kanonische Routenbildung, Guard-Materialisierung, Konflikterkennung und Shell-Integration.
- Die erste Referenzmigration nutzt diesen Vertrag für die Inhaltsverwaltung; kanonisch liegt sie unter `/admin/content`, während `/content*` nur noch als Kompatibilitätsalias dient.

### Fortschreibung 2026-04: Registrierte spezialisierte Content-Views für bestehende Content-Plugins

- Standardisierte Content-Plugins mit CRUD-Oberflächen veröffentlichen ihre produktiven Hauptpfade nicht mehr über freie `plugin.routes`, sondern über `adminResources` mit host-owned Materialisierung.
- Der bestehende Admin-Ressourcenvertrag wird dafür um einen optionalen Spezialisierungsblock `contentUi` erweitert, der einen registrierten plugin-eigenen `contentType` sowie optionale React-Bindings für `list`, `detail` und `editor` beschreibt.
- Kanonische Produktionspfade für News, Events und POI liegen damit unter `/admin/news`, `/admin/events` und `/admin/poi`; die früheren CRUD-Hauptrouten unter `/plugins/news`, `/plugins/events` und `/plugins/poi` entfallen bewusst ohne Alias.
- Der Host bleibt führend für Shell, Breadcrumbs, Guards, Lade-/Fehlerzustände, globale Aktionen und Persistenzhoheit; Plugin-Views dürfen nur die fachliche Inhaltsfläche innerhalb dieser host-owned Route spezialisieren.
- Freie `plugin.routes` bleiben zulässig, aber nur für echte Nicht-CRUD-Sonderfälle außerhalb des standardisierten Content-Hauptpfads.

### Fortschreibung 2026-04: Namespace-Vertrag für plugin-beigestellte Host-Identifier

- Plugin-Action-IDs bleiben nicht der einzige namespacete Vertrag; dieselbe technische Plugin-Identität steuert jetzt auch plugin-beigestellte `contentType`s, Admin-Ressourcen-IDs und Audit-Event-Typen.
- Der Host validiert diese Identifier fail-fast gegen reservierte Core-Namespaces, fremde Namespace-Nutzung und globale Kollisionen.
- Core-Identifier wie `generic`, `legal` oder die hosteigene Admin-Ressource `content` bleiben ausdrücklich außerhalb dieser Plugin-Namespace-Pflicht.
- Die Referenzmigration in diesem Schritt stellt das News-Plugin hart auf `news.article` um; ein Kompatibilitätspfad für das alte unqualifizierte `news` wurde bewusst nicht eingeführt.

### Fortschreibung 2026-06: Root-/Tenant-Rollenmodell entkoppeln

- Der Root-Host verwendet `instance_registry_admin` als einzige relevante Plattformrolle für Instanz-Control-Plane und Break-Glass-Pfade.
- Tenant-Realms behalten `system_admin` als einzige geschützte Defaultrolle; frühere Standardrollen wie `app_manager`, `designer` oder `editor` gehören nicht mehr zum Sollmodell, werden nicht mehr geseedet und nur noch als historische Altartefakte bestehender Instanzen über Migrations- und Repair-Pfade behandelt.
- Tenantseitige Rollen- und Permission-Verträge dürfen Root-only-Artefakte wie `instance_registry_admin` und `instance.registry.manage` weder anzeigen noch als wirksame Tenant-Berechtigung behandeln.
- `roleLevel` bleibt als Kompatibilitätsfeld bestehen, verliert aber seine normative Führungsrolle für neue Autorisierungsentscheidungen.

### Fortschreibung 2026-06: Vollständiger redaktionsorientierter POI-Editor

- Der POI-Editor folgt strategisch nicht mehr einem reduzierten CRUD-Minimum, sondern einem festen redaktionsorientierten Bereichsmodell mit RHF-basierter Formularorchestrierung.
- Karten- und Geocoding-Funktionen bleiben host-owned: Browser-Plugins sprechen ausschließlich normierte IAM-Endpunkte und kennen weder Providerdetails noch Secret-Referenzen.
- Medienreferenzen und Uploads folgen ebenfalls einem host-owned Vertrag über IAM-Media-Endpunkte; das Plugin speichert Referenzen, aber kein Storage- oder Signaturwissen.

### Ergänzung 2026-07: Policy-gesteuerter MCP-Zugang

Die Instanz-Control-Plane wird über einen dünnen lokalen MCP-Adapter wiederverwendet. Keycloak-Service-Tokens werden serverseitig gegen Issuer, Audience, Zeitbindung und vollständig qualifizierte Action-IDs geprüft. Lesen, kontrollierte Mutationen und kritische Mutationen bilden drei feste Risikostufen. Kritische Aktionen verwenden einen serverseitig erzwungenen Zwei-Schritt-Vertrag aus aktuellem Read/Plan und einer kurzlebigen, einmaligen, zustandsgebundenen Confirmation-Challenge. Der MCP führt keine automatische Reparatur aus und reicht ausschließlich redigierte strukturierte Ergebnisse weiter.

### Ergänzung 2026-08: Kanonischer Permission-Katalog

Core- und Modul-Permissions werden in einer typsicheren, validierten Katalogsicht zusammengeführt. Sämtliche tenantweiten und aktivierten, zugewiesenen Modul-Permissions erhalten einen verwalteten `system_admin`-Grant; Root-Permissions bleiben isoliert. Der Reconcile ist idempotent und additiv, während Löschungen ausschließlich über separate, ausdrücklich freigegebene Changes erfolgen.

### Ergänzung 2026-08: Changed-first PR-Feedback

Die Merge-Absicherung bleibt vollständig, wird aber nach erwarteter Reparaturwirkung geordnet. Direkt geänderte Nx-Projekte und eindeutig zuordenbare App-Slices laufen vor transitiv betroffenen Projekten. Deterministische PR-Fehler brechen den jeweiligen Gate-Pfad ab; Main und Nightly behalten die vollständige Diagnose. Coverage prüft die priorisierte Projektphase sofort gegen Paket-Floors und Baseline und führt anschließend den disjunkten übrigen Scope samt globalem Vertrag aus. Diese Reihenfolge ist eine Latenzoptimierung und keine Reduktion der Schutzgrenze.

Die öffentlichen Required-Check-Namen `Unit` und `Coverage` bleiben stabil. Parallele Fast-Feedback-, Rest- und Coverage-Teiljobs veröffentlichen versionierte Evidenz für exakt den PR-Head; ausschließlich finale Aggregatoren entscheiden fail-closed über Vollständigkeit, Disjunktheit und Ergebnis. Vollständiges App-E2E ist kein PR-Gate mehr: Ein automatischer Lauf pro `main`-Commit attestiert den Quellstand, während die OCI-Revision den davon getrennten Image-Nachweis liefert. Staging verlangt beide Verträge vor jeder Mutation.

### Ergänzung 2026-09: Konsolidierte CI-Topologie

Ein produktiver PR-Workflow besitzt genau eine allgemeine Scope-Entscheidung;
ein getrennter Main-/Nightly-Workflow führt die vollständige Diagnostik ohne
PR-Scope oder PR-Cache aus. Der PR-Scope wird als versionierte, an Base- und
Head-SHA gebundene Evidenz veröffentlicht. Die sieben Required-Kontexte und
das aktive Ruleset bleiben unverändert.

Die Shadow-Abnahme belegte `20/20` repräsentative PR-Läufe ohne ungeklärte
Scope- oder Ergebnisabweichung. Beim Cutover wurden die vier alten
Orchestrierungsworkflows, beide Paritätsjobs und ihre reine
Migrationsimplementierung entfernt. Codecov und SonarCloud besitzen wieder
genau einen produktiven Schreibpfad; `Build`, `App E2E` und `Promote` bleiben
außerhalb der Gate-Konsolidierung. Zehn repräsentative PR-Läufe nach dem
Cutover liefern die noch offene produktive Laufzeitnachmessung.

### Ergänzung 2026-08: Route-owned Anwenderdokumentation

Produktive Seiten deklarieren ihre stabile Dokumentations-ID direkt im kanonischen Routenvertrag
oder einen begründeten Ausschluss. Ein generierter Katalog verbindet diesen Vertrag mit einem
eigenständig veröffentlichten Hilfe-Repository. Das Studio lädt stets dessen aktuellen Stand über
eine begrenzte Same-Origin-Fassade; eine Release- oder Versionsmatrix wird nicht eingeführt.

### Ergänzung 2026-08: Expliziter Inhabertransfer

Der Mainserver-Inhaberwechsel nutzt die dedizierte Mutation `transferContentOwnership`. Sie aktualisiert die Zuordnung des DataProviders und erhält Inhaltsdaten und Beziehungs-IDs. Auch die stapelweise Übertragung aus der gefilterten Inhaltsübersicht führt diesen Vertrag pro Inhalt aus. Einzelheiten stehen unter [Inhaber von Inhalten übertragen](../reference/content-ownership-transfer.md).

Redaktionelle Mainserver-Listen verwenden das gemeinsame Host-Lesemodell. Im automatischen Modus bestimmt das Fachleserecht den Bestand aus den autorisierten Quellsichten. Die Autorenrichtlinie bestimmt den Create-Principal. Bei statischen Seiten belegt die bestätigte Variantenmitgliedschaft den Inhaber, bei den anderen Mainserver-Typen die verifizierte DataProvider-Bindung.

Inhaltsupdates und Inhaberwechsel sind getrennte Befehle. Ein gemeinsamer Editorvertrag zeigt den frisch gelesenen Inhaber und wiederholt am Save, dass Bearbeitung keine Übertragung auslöst. Der Transfer löst Ziel-Principal, Credentials und DataProvider-Binding serverseitig auf und revalidiert sie unter Lock. Die Suche nach persönlichen Zielaccounts verwendet die tenantgebundene Keycloak-Suche und schneidet deren Ergebnisse serverseitig mit aktiven, nicht technischen lokalen Account-Projektionen derselben Instanz; verschlüsselte Studio-PII erhält keinen zusätzlichen Suchindex.

### Ergänzung 2026-08: Lokale Dokumentationsarchitektur

`docs/README.md` ist der zentrale Einstieg in die aktuelle lokale Wissensbasis. Die Bereichsindizes unter `docs/development/`, `docs/operations/`, `docs/reference/` und `docs/governance/` beschreiben jeweils Zweck, Zielgruppe, Autorität, Ownership und Pflege-Trigger. arc42 und die kanonischen ADRs behalten ihre eigene Architekturautorität. `pnpm check:docs` erzwingt relative Linkintegrität, Index-Erreichbarkeit, ADR-Parität und die Grenzen der Wiki-Publikation.

Das GitHub Wiki ist eine abgeleitete Leseansicht und keine zweite redaktionelle Quelle. Ein typsicherer Publikationskern überführt jede freigegebene Markdown-Datei in einen eindeutigen flachen Wiki-Slug, transformiert interne Links und erzeugt einen aufgabenorientierten Einstieg sowie eine kompakte Sidebar. Nicht-Markdown-Ziele bleiben gekennzeichnete Quellartefakte im Repository. Damit nutzt die Wissensbasis die vorhandene GitHub-Wiki-Oberfläche, ohne deren verschachtelte Raw-Pfade als Seitenmodell zu behandeln.

Der frühere gemischte Bereich `docs/guides/` wurde anhand eines vollständigen Alt-/Neu-Pfad-Nachweises kontrolliert abgebaut. `docs/guides/studio-rollout-process.md` ist der einzige absichtlich stabile Pfad in diesem Bereich und die einzige normative Anleitung für reguläre Studio-Rollouts.

### Zielbild 2026-09: Gemeinsame Studio-Plattform für SSF

SSF nutzt die vorhandenen Studio-Plattformfähigkeiten für Instanzen, IAM,
Keycloak-Provisionierung, Medien, Plugin-Lifecycle, Audit und Observability. Das
SSF-Fachmodell bleibt in einem installierbaren Studio-Plugin gekapselt. Root-
beziehungsweise Systemadministration und tenantbezogene Mandantenadministration
verwenden damit dieselben Plattformgrenzen wie andere Studio-Fachmodule.

Runtime-Konfiguration wird bei Bedarf über eine interne, lesende API abgerufen.
Ein installationsweites Keycloak-Service-Token wird gegen Audience und die
vollständig qualifizierte Action `ssf.runtime-configuration.read` geprüft; die
Instanz-ID stammt aus dem von SSF validierten Benutzer- oder Sessionkontext.
Eine zweite Tenant-Signatur, ein Replay-Speicher und eine persistente SSF-
Konfigurationskopie sind für diesen idempotenten V1-Lesepfad nicht vorgesehen.
Ausfälle der gemeinsam betriebenen Komponenten dürfen den SSF-Vorgang sichtbar
fehlschlagen lassen.

Details und noch offene Implementierungsparameter stehen im
[Studio–SSF-Vertrag für Runtime-Konfiguration V1](../api/ssf-studio-runtime-konfigurationsvertrag-v1.md).

Der erste Implementierungsslice setzt diese Grenze ohne parallele
Core-Fachlogik um: `@sva/plugin-ssf` besitzt Vertrag, Defaults, Auflösung,
Sanitizing, Revision und PostgreSQL-Zugriff; `@sva/auth-runtime` stellt den
generischen JOSE/JWKS-Service-Token-Baustein. Technischer Plugin-Service-
Zugriff, Dispatcherbindung und Host-Gates sind implementiert. Der produktive
Pfad bleibt ohne Deployment-Provider und eine verifizierte
Autorisierungsrevision deaktiviert und fail-closed.

### SSF-Login-Bereitschaft vor Veröffentlichung

Das SSF-Plugin deklariert getrennt den Ressourcenclient `ssf` (Vertrag 1.0) und
bei expliziter HTTPS-Installationskonfiguration den Browserclient `ssf-frontend`
(Vertrag 2.0). Die bestehende Provisioning-Queue transportiert den validierten
Snapshot bis zum Worker. Der Browserclient wird zunächst deaktiviert provisioniert;
seine Aktivierung gehört dem tenantgebundenen Projektions-Lifecycle. Der Lifecycle
bestätigt zuerst die IAM-Projektion, provisioniert danach die Tenant-Baseline und
prüft zuletzt Client, Baseline und Revision gemeinsam vor `ready`.
Vor den Benutzerwrites stellt die Projektion die vier SSF-Claim-Attribute im
Keycloak-Benutzerprofil mit ausschließlich administrativen Sicht- und
Bearbeitungsrechten her und bestätigt diesen Zustand per Read-back. Ein explizit
konfigurierter Bootstrap-Administrator wird bei der ersten lokalen Anlage nur
dann `active`, wenn derselbe Keycloak-Benutzer aktiviert ist; Wiederholungen
verändern vorhandene Account-Status nicht.
Directory und Runtime prüfen dieselbe Bereitschaft. Details:
[Login-Vertrag](../api/ssf-admin-login-mandanten-v1.md).

### Ergänzung 2026-09: Keycloak-Rollen als getrennte Interop-Sicht

Lokale IAM-Rollen bleiben die normative Quelle der Studio-Autorisierung.
Tenant-Realm-Rollen werden separat gelesen und mit `iam.role.write` als
einzelne, serverseitig tenantgebundene Deltas verwaltet. Externe Rollennamen
werden weder in lokale Rollen importiert noch für Studio-Fachgates ausgewertet.

### Ergänzung 2026-09: Technisch terminale Kasseler Instanzanlage

Die Kasseler Instanzanlage folgt einem persistenten, lease-geschützten
Elternlauf. Ein an den Lauf gebundener Plugin-, OIDC- und Lifecycle-Snapshot
überbrückt die Prozessgrenze zwischen App und Provisioner. Fehlende Composition,
Readiness oder öffentliche Postconditions führen fail-closed zu `failed`;
vollständige technische Readiness führt zu `awaiting_activation`. `active` wird
ausschließlich durch die gemeinsame, bestätigte Aktivierungsaktion gespeichert.

Die allgemeine Create-Strategie trennt aktuelle Keycloak-Anlagegates vom
reparierbaren Background-Provisioning. Bestands-Realm-Mutationen benötigen
eindeutige Studio-/Instanz-Ownership und einen versionierten, aktuellen
Plan-Fingerprint. Unbekannte Fehler sind nicht retrybar; nur explizit sichere,
persistiert korrelierte Schritte dürfen wieder aufgenommen werden.

### Plugin-eigene Content-Mutationen

Die gemeinsame Inhaltsliste löst Lösch- und Schnellstatusfähigkeiten über die vorhandenen Content-Beiträge im validierten Browser-Snapshot auf. Plugins besitzen Fachmapping und erlaubte Zielstatus; der Host behält Action-Prüfung, Principal-Ermittlung, Dialoge, Bulk-Ergebnisse und Refresh. Browserhandler werden erst am Browser-Einstieg gebunden und bleiben außerhalb der Node-Deskriptoren und Manifeste.

## Bus-API-Key-Verwaltung

Die bestehende zentrale Instanzverwaltung wird erweitert; es entstehen weder Tenant-Modul noch Plugin, Package oder zweite Key-Registry. Der Adapter im Auth-Runtime-Pfad kapselt ausschließlich Liste, Erstellung, Sperrung und Reaktivierung. Der vorhandene umfassende Bus-Admin-Token wird nur serverseitig verwendet.

### Fortschreibung 2026-10: UI-Zugriff und sichere Wiederaufnahme

Route-Guards und sichtbare Aktionen verwenden denselben aufgelösten, scopegebundenen Effective-Access-Snapshot. Identitäts- und Organisationswechsel invalidieren ihn synchron; Wiederaufnahme erzwingt eine neue Access-Generation auch bei unveränderten Rollennamen. Ressourcen-`403` bleiben lokal, während explizite Snapshot-Stale-Codes gezielt invalidieren. Der Core-Content-, News- und Event-Editor verwirft bei `stale_mainserver_context` das betroffene Binding, erhält den Entwurf und verlangt eine neue ausdrückliche Recovery- und Schreibaktion. Siehe ADR-050.

Die bestehende Principal-Projektion kann eine lokale, geheimnisfreie Mainserver-Credential-/Provisioning-Bereitschaft anzeigen. Sie steuert die Create-Verfügbarkeit als UI-Hinweis; der Server prüft die tatsächlichen Voraussetzungen vor jedem Schreiben erneut. Mainserver selbst und sein Vertrag bleiben unverändert.

## Baustellenplugin

Das optionale Baustellenplugin erweitert den vorhandenen GenericItem- und Principal-Pfad für den exakten Typ `ConstructionSite`; es führt weder einen zweiten Datenspeicher noch einen neuen Plattformdienst ein. Siehe [Baustellenreferenz](../reference/construction-sites.md).

## Stellenplugin

Das optionale Stellenplugin verwendet den bestehenden Mainserver-/GenericItem-Pfad für exakt `Job`, ohne weiteren Datenspeicher oder Plattformdienst. Die Studio-Umsetzung darf vor dem Mainserver-Fix SVA-1786 fortgesetzt werden; ausschließlich der Verlust technischer Importreferenz-Metadaten ist vorübergehend akzeptiert. Siehe [Stellenanzeigenreferenz](../reference/jobs.md).

## SSF recording administration

Recording settings extend the existing SSF installation template and sparse tenant
overrides. Retention resolves tenant override, installation default, then 720
hours, bounded to 1..8760. Tenant enablement remains explicit. Core/IAM owns
competence languages and realm authentication policy; the plugin owns recording
policy and editorial wording. A narrow host reader supplies live eligible users.
Existing SDK metadata, lifecycle jobs and Keycloak provisioning are reused.
See [ADR-071](../adr/ADR-071-recording-policy-and-tenant-authentication.md).

### Aktueller Kontozustand bei persönlichen API-Zugriffen

Persönliche Bearer-Zugriffe prüfen vor Rollenhydration und Handler den Redis-Sperrmarker und den aktuellen Kontozustand. Tenant-Accounts benötigen einen aktiven, nicht gesperrten oder gelöschten Account samt passender Instanzmitgliedschaft; Plattform-Accounts einen gezielten Keycloak-Read mit übereinstimmendem Subject und explizitem `enabled: true`, ohne lokalen Tenant-Spiegel. Ein gültiger JWT oder erhaltene Rollenzuweisungen ersetzen diese Prüfung nicht. Browser-, JIT- und DSR-Ausnahmen behalten ihren bestehenden Vertrag.

### Anwendungsarbeitsplatz

Der Arbeitsplatz erweitert bestehende Plugin-, Host-, IAM- und Studio-UI-Verträge. Die vorhandene Access-Art `authenticated` wird für lesende Plugin-Handler mit einer serverseitigen Prüfung der Modulaktivierung verwendet; Mutationen behalten explizite Tenant-Rechte. Es entsteht kein neues Rollenmodell und kein zweiter Anmeldeweg. SSO-Anbindungen der Zielanwendungen bleiben separat.

### Standard Redakteur

Die redaktionelle Standardrolle erweitert die bestehenden IAM- und Mandantenpfade: `standard_editor` wird einmal bei Neuanlage beziehungsweise per einmaliger Datenmigration angelegt. Der laufende Reconcile erzwingt ihre Existenz nicht. Das Profil trennt redaktionelle Actions explizit von Administration und verwendet den vorhandenen Ownership-Scope `organization` als Vereinigungsmenge von aktiver eigener Organisation und persönlichem Eigentum.

## Benutzergebundene SSF-Delegation

Die Aufzeichnungsverwaltung verwendet den vorhandenen Tenant-Login, die IAM-Aktionsprojektion und den Plugin-Dispatcher. Der Mandantenabgleich gewährt `ssf.recording.access.transfer` der Rolle `system_admin` bei aktivem SSF-Modul. Weitere Rollen können das Recht über die Rollenverwaltung erhalten. Der technische Abgleich und die fachliche Benutzeraktion besitzen getrennte Berechtigungen.
