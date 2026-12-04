# 09 Architekturentscheidungen

## Zweck

Dieser Abschnitt verlinkt und kontextualisiert Architekturentscheidungen (ADRs)
mit Bezug auf die arc42-Abschnitte.

## Mindestinhalte

- Liste relevanter ADRs mit Status
- Kurzbegründung und Auswirkungen pro Entscheidung
- Verknüpfung zu betroffenen arc42-Abschnitten

## Aktueller Stand

### Relevante ADRs (vorhanden)

- `ADR-009-keycloak-als-zentraler-identity-provider.md`
- `ADR-010-verschluesselung-iam-core-data-layer.md`
- `ADR-011-instanceid-kanonischer-mandanten-scope.md`
- `ADR-012-permission-kompositionsmodell-rbac-v1.md`
- `ADR-013-rbac-abac-hybridmodell.md`
- `ADR-014-postgres-notify-cache-invalidierung.md`
- `ADR-015-csrf-schutz-strategie.md`
- `ADR-016-idp-abstraktionsschicht.md`
- `ADR-017-modulare-iam-server-bausteine.md`
- `ADR-018-auth-routing-error-contract-und-korrelation.md`
- `ADR-019-swarm-traefik-referenz-betriebsprofil.md`
- `ADR-020-kanonischer-auth-host-multi-host-grenze.md`
- `ADR-021-per-user-sva-mainserver-delegation.md`
- `ADR-022-iam-groups-geo-hierarchie-permission-caching.md`
- `ADR-023-session-lifecycle-forced-reauth-und-silent-sso.md`
- `ADR-024-iam-groups-als-eigenstaendige-entitaet.md`
- `ADR-025-multi-scope-prioritaetsregel-fuer-iam.md`
- `ADR-026-redis-als-primary-permission-cache.md`
- `ADR-027-rechtstext-fail-closed-und-blockierte-session.md`
- `ADR-028-iam-konfigurations-export-als-folgearbeit.md`
- `ADR-029-goose-als-oss-standard-fuer-sql-migrationen.md`
- `ADR-030-registry-basierte-instance-freigabe-und-provisioning.md`
- `ADR-033-tenant-login-client-vs-tenant-admin-client.md`
- `ADR-032-plattform-scope-vs-tenant-instanz.md`
- `ADR-034-plugin-sdk-vertrag-v1.md`
- `ADR-035-routing-observability-diagnostics-hook.md`
- `ADR-036-kanonischer-iam-projektions-und-reconcile-vertrag.md`
- `ADR-038-instanz-modul-zuordnung-und-fail-closed-modulaktivierung.md`
- `ADR-039-medienmanagement-host-capability-und-storage-vertrag.md`
- `ADR-040-graphile-worker-als-standard-fuer-hintergrundprozesse.md`
- `ADR-041-plugin-plattform-v2-fuer-externe-distribution.md`
- [ADR-043 formular foundation mit react-hook-form und zodResolver](../adr/ADR-043-formular-foundation-mit-react-hook-form-und-zodresolver.md)
- [ADR-044 frontend-test-foundation mit MSW und selektivem fast-check](../adr/ADR-044-frontend-test-foundation-mit-msw-und-selektivem-fast-check.md)
- [ADR-045 organisationsgebundene Mainserver-Credentials und policy-gesteuerte Delegation](../adr/ADR-045-organisationsgebundene-mainserver-credentials-und-policy-gesteuerte-delegation.md)
- [ADR-046 Plattform- vs. Tenant-Rollenmodell und Legacy-Standardrollen](../adr/ADR-046-plattform-vs-tenant-rollenmodell-und-legacy-standardrollen.md)
- [ADR-048 zentraler Backup-Agent mit gehärtetem HTTPS-Trigger](../adr/ADR-048-zentraler-backup-agent-mit-gehaertetem-https-trigger.md)
- [ADR-049 kanonischer Permission-Katalog und additiver Reconcile](../adr/ADR-049-kanonischer-permission-katalog-und-additiver-reconcile.md)
- [ADR-050 zentraler scopegebundener UI-Zugriff](../adr/ADR-050-zentraler-scopegebundener-ui-zugriff.md)
- [ADR-051 technische Accounts und Organisations-Mainserver-Provisioning](../adr/ADR-051-technische-accounts-und-organisations-mainserver-provisioning.md), einschließlich der Präzisierung zur stillen lokalen Rücksicherung derselben verifizierten Version vom 20.10.2026
- [ADR-052 Create-Policy, Read-Scope und Bestandsprincipal trennen](../adr/ADR-052-create-policy-read-scope-und-bestandsprincipal.md)
- [ADR-055 Waste-Mainserver-Abgleichsstatus über Quellrevision](../adr/ADR-055-waste-mainserver-abgleichsstatus-ueber-quellrevision.md)
- [ADR-057 SSF-Service-Token und Runtime-Konfigurationsgrenze](../adr/ADR-057-ssf-service-token-und-runtime-konfigurationsgrenze.md)
- [ADR-059 Administrative Keycloak-Realm-Rollenzuweisungen](../adr/ADR-059-administrative-keycloak-realm-rollenzuweisungen.md)
- [ADR-060 Keycloak-Serviceidentitäten und Doctor-Evidenz trennen](../adr/ADR-060-keycloak-serviceidentitaeten-und-doctor-evidenz.md)
- [ADR-061 Instanzgebundene Keycloak-Provisioning-Ownership und -Serialisierung](../adr/ADR-061-instanzgebundene-keycloak-provisioning-ownership-und-serialisierung.md)
- [ADR-063 Fleet-Reconcile-Ownership und begrenzte Retry-Semantik](../adr/ADR-063-fleet-reconcile-ownership-und-begrenzte-retry-semantik.md)
- [ADR-064 Serverseitige Keycloak-Realm-Baseline](../adr/ADR-064-serverseitige-keycloak-realm-baseline.md)
- [ADR-065 Mainserver-Projektionsabgleich über Scope-Grenzen](../adr/ADR-065-mainserver-projektionsabgleich-ueber-scope-grenzen.md)
- [ADR-066 Versionierte Studio-Releases und Prod-basierte Hotfix-Linie](../adr/ADR-066-versionierte-studio-releases-und-hotfix-linie.md)
- [ADR-068 ClamAV als Virenscanner für Medienuploads](../adr/ADR-068-clamav-als-virenscanner-fuer-medienuploads.md) — Accepted: interner Streaming-Scan, automatische Signaturpflege und getrennte Lizenzgrenze; Aktivierung und Zielbetriebsabnahme stehen aus.

### Zuordnung zu arc42-Abschnitten

- Abschnitt 05/06/07/08/10/11 (Bausteine, Scan-Ablauf, Betrieb, Lizenzgrenze, Qualität und Risiken): ADR-068
- Abschnitt 04/07/09/10/11 (Release-Linien, Staging-Wechsel, Qualität und Risiko): ADR-066

- Abschnitt 03/05/08 (Kontext/Bausteine/Querschnitt): ADR-009, ADR-011
- Abschnitt 08/10/11 (Querschnitt/Qualität/Risiken): ADR-010
- Abschnitt 06/08/10 (Laufzeit/Querschnitt/Qualität): ADR-012, ADR-013, ADR-014
- Abschnitt 08/10 (Querschnitt/Qualität): ADR-015
- Abschnitt 05/06/07/08 (Bausteine/Laufzeit/Deployment/Querschnitt): ADR-016
- Abschnitt 04/05/06/08/10/11 (Strategie/Bausteine/Laufzeit/Querschnitt/Qualität/Risiken): ADR-017
- Abschnitt 04/05/06/08/10/11 (Strategie/Bausteine/Laufzeit/Querschnitt/Qualität/Risiken): ADR-018
- Abschnitt 04/05/06/07/08/10/11 (Serviceidentitäten, Doctor-Evidenz und Least Privilege): ADR-060
- Abschnitt 04/05/06/08/09/10/11 (Provisioning-Ownership, Serialisierung und Recovery): ADR-061
- Abschnitt 05/06/08/09/10/11 (Realm-Baseline, Secret-Grenze und Compensation): ADR-064
- Abschnitt 04/06/08/09/10/11 (Strategie/Laufzeit/Querschnitt/Entscheidungen/Qualität/Risiken): ADR-023
- Abschnitt 04/05/06/08/10/11 (Strategie/Bausteine/Laufzeit/Querschnitt/Qualität/Risiken): ADR-022, ADR-024, ADR-025, ADR-026, ADR-027, ADR-028
- Abschnitt 03/05/06/08/09/10/11 (Kontext/Bausteine/Laufzeit/Querschnitt/Entscheidungen/Qualität/Risiken): ADR-051
- Abschnitt 04/07/08/09/10/11 (Strategie/Deployment/Querschnitt/Entscheidungen/Qualität/Risiken): ADR-029
- Abschnitt 04/05/06/07/08/09/10/11 (Strategie/Bausteine/Laufzeit/Deployment/Querschnitt/Entscheidungen/Qualität/Risiken): ADR-030
- Abschnitt 04/05/06/08/09/10/11 (Strategie/Bausteine/Laufzeit/Querschnitt/Entscheidungen/Qualität/Risiken): ADR-033
- Abschnitt 04/05/06/08/09/11 (Strategie/Bausteine/Laufzeit/Querschnitt/Entscheidungen/Risiken): ADR-032
- Abschnitt 04/05/06/08/09/11/12 (Strategie/Bausteine/Laufzeit/Querschnitt/Entscheidungen/Risiken/Glossar): ADR-034
- Abschnitt 04/05/06/08/09/10/11 (Strategie/Bausteine/Laufzeit/Querschnitt/Entscheidungen/Qualität/Risiken): ADR-035
- Abschnitt 04/05/06/08/09/10/11 (Strategie/Bausteine/Laufzeit/Querschnitt/Entscheidungen/Qualität/Risiken): ADR-036
- Abschnitt 04/05/06/08/09/10/11/12 (Strategie/Bausteine/Laufzeit/Querschnitt/Entscheidungen/Qualität/Risiken/Glossar): ADR-038
- Abschnitt 03/04/05/06/07/08/09/10/11 (Kontext/Strategie/Bausteine/Laufzeit/Deployment/Querschnitt/Entscheidungen/Qualität/Risiken): ADR-039
- Abschnitt 04/05/06/07/08/09/10/11 (Strategie/Bausteine/Laufzeit/Deployment/Querschnitt/Entscheidungen/Qualität/Risiken): ADR-040
- Abschnitt 04/05/06/07/08/09/10/11 (Strategie/Bausteine/Laufzeit/Deployment/Querschnitt/Entscheidungen/Qualität/Risiken): ADR-041
- Abschnitt 05/08/09/10 (Bausteine/Querschnitt/Entscheidungen/Qualität): ADR-043, ADR-044
- Abschnitt 04/05/06/08/09/10/11/12 (Strategie/Bausteine/Laufzeit/Querschnitt/Entscheidungen/Qualität/Risiken/Glossar): ADR-045, superseded durch ADR-052
- Abschnitt 05/06/08/09 (Bausteine/Laufzeit/Querschnitt/Entscheidungen): ADR-052
- Abschnitt 04/05/06/08/09/10/11 (Strategie/Bausteine/Laufzeit/Querschnitt/Entscheidungen/Qualität/Risiken): ADR-046
- Abschnitt 03/04/05/06/08 (Kontext/Strategie/Bausteine/Laufzeit/Querschnitt): ADR-021
- Abschnitt 05/06/08/09 (Bausteine/Laufzeit/Querschnitt/Entscheidungen): ADR-055
- Abschnitt 03/04/05/06/07/08/09 (Kontext/Strategie/Bausteine/Laufzeit/Verteilung/Querschnitt/Entscheidungen): ADR-057
- Abschnitt 04/05/06/08/09/10/11 (Strategie/Bausteine/Laufzeit/Querschnitt/Entscheidungen/Qualität/Risiken): ADR-059

### Zuordnung Swarm-Deployment-ADRs

- Abschnitt 07/08/10 (Deployment/Querschnitt/Qualität): ADR-019; die Fortschreibung 2026-09 bindet
  Keycloaks Forwarded-Header-Auswertung an das verifizierte Traefik-/Keycloak-Overlay-Subnetz und
  ergänzt den redigierten, ingestion-toleranten Loki-Gate. Das release-blockierende Gate wertet nur
  strukturell vollständige Loki-Streams-Antworten als Evidenz; malformed Payloads bleiben fail-closed.
- Abschnitt 05/07/08 (Bausteine/Deployment/Querschnitt): ADR-011 (Fortschreibung: Subdomain-Ableitung)
- Abschnitt 07/08/10 (Deployment/Querschnitt/Qualität): ADR-020 (historisch), ADR-031 und ADR-033

### Fortschreibung 2026-09: Issuer-gebundene Tenant-Login-Probe ohne neue ADR

- Die Runtime-Doctor-Härtung führt kein neues IAM- oder Hosting-Pattern ein. Sie vollzieht die
  Registry-Führung aus ADR-030 und die Trennung des Tenant-Login-Vertrags aus ADR-033 in der
  betrieblichen Probe fail-closed.
- Der vollständige Registry-Issuer ist die primäre Vertrauensquelle. Runtime-Fallbacks gelten nur
  für Altziele ohne diesen Wert; ein Redirect darf Origin und Authorization-Pfad des aufgelösten
  Issuers nicht verlassen und muss Client, Query-Response-Mode, hostgebundene Redirect-URI,
  State, Nonce und PKCE S256 vollständig ausweisen.
- ADR-060 bleibt für die Grenze der Doctor-Evidenz maßgeblich: Die Probe erhält keine zusätzliche
  privilegierte Identität und veröffentlicht keine Redirect-URLs, Query-Werte, Cookies oder Tokens.

### IAM-spezifische ADR-Verweise (Masterplan)

- ADR-009: Keycloak als zentraler Identity Provider (Abschnitt 03, 06, 07)
- ADR-010: Verschlüsselungsstrategie IAM Core Data Layer (Abschnitt 08, 10)
- ADR-011: `instanceId` als kanonischer Mandanten-Scope und fachlicher String-Schlüssel (Abschnitt 05, 08, 10)
- ADR-012: Permission-Kompositionsmodell RBAC v1 (Abschnitt 06, 10)
- ADR-013: RBAC+ABAC-Hybridmodell (Abschnitt 05, 06, 08, 10)
- ADR-014: Postgres `NOTIFY` für Cache-Invalidierung (Abschnitt 06, 08, 10)
- ADR-017: Modulare IAM-Server-Bausteine und Restschuldführung an realen Kernmodulen (Abschnitt 04, 05, 06, 08, 10, 11)
- ADR-018: Header-basierte Korrelation und gemeinsamer Error-Response-Contract für Auth-/IAM-Routen (Abschnitt 04, 05, 06, 08, 10, 11)
- ADR-021: Serverseitige, per User delegierte SVA-Mainserver-Integration mit Keycloak-Attributen und instanzgebundener Endpunktkonfiguration (Abschnitt 03, 04, 05, 06, 08)
- ADR-022: Gruppen, Geo-Hierarchie und Permission-Caching als gemeinsames IAM-Zielbild (Abschnitt 04, 05, 06, 08, 10, 11)
- ADR-023: Führender Session-Lifecycle, Forced Reauth und kontrolliertes Silent SSO im BFF-Modell (Abschnitt 04, 06, 08, 09, 10, 11)
- ADR-024: Gruppen als eigenständige, instanzgebundene IAM-Entität (Abschnitt 04, 05, 06, 08, 10)
- ADR-025: Konservative Prioritätsregel für Multi-Scope-IAM-Entscheidungen (Abschnitt 04, 06, 08, 10, 11)
- ADR-026: Redis als primärer Shared Permission Cache (Abschnitt 04, 06, 07, 08, 10, 11)
- ADR-027: Rechtstext-Fail-Closed und blockierter Session-Zustand (Abschnitt 05, 06, 08, 09, 10, 11)
- ADR-028: IAM-Konfigurations-Export bleibt dokumentierte Folgearbeit (Abschnitt 09, 11)
- ADR-029: `goose` als OSS-Standard für SQL-Migrationen (Abschnitt 04, 07, 08, 09, 10, 11)
- ADR-030: Registry-basierte Instance-Freigabe und gemeinsamer Provisioning-Vertrag (Abschnitt 04, 05, 06, 07, 08, 09, 10, 11)
- ADR-033: Getrennter Tenant-Login-Client und Tenant-Admin-Client als kanonischer Instanzvertrag (Abschnitt 04, 05, 06, 08, 09, 10, 11)
- ADR-032: Plattform-Scope vs. tenantgebundene Instanz als kanonische Runtime- und Audit-Trennung (Abschnitt 04, 05, 06, 08, 09, 11)
- ADR-034: Statischer Plugin-SDK-Vertrag v1 für Routing, Navigation, Content-Typen und Übersetzungen; nach dem Hard-Cut liegt dieser Vertrag kanonisch in `@sva/plugin-sdk`, waehrend Server-Helfer ueber `@sva/server-runtime` laufen (Abschnitt 04, 05, 06, 08, 09, 11, 12)
- ADR-034 trägt weiterhin auch die technische Plugin-Identität als führenden Namespace; die Namespacing-Regeln für plugin-beigestellte `contentType`s, Admin-Ressourcen-IDs und Audit-Event-Typen wurden als Fortschreibung dieses Vertrags umgesetzt, ohne eine separate ADR-Serie zu eröffnen.
- ADR-035: Routing-Observability über Diagnostics-Hook, Safe-Event-Vertrag und Browser-/Server-Split (Abschnitt 04, 05, 06, 08, 09, 10, 11)
- ADR-036: Kanonischer IAM-Projektionskern, deterministischer Reconcile-/Sync-Vertrag und fail-closed Drift-Blocker (Abschnitt 04, 05, 06, 08, 09, 10, 11)
- ADR-038: Kanonische Instanz-Modul-Zuordnung, hartes Rechte-Entziehen und fail-closed Modulaktivierung (Abschnitt 04, 05, 06, 08, 09, 10, 11, 12)
- ADR-039: Medienmanagement als Host-Capability mit eigenem Domänenpackage, internem Storage-Port und Plugin-SDK-kompatibler Referenzgrenze (Abschnitt 03, 04, 05, 06, 07, 08, 09, 10, 11)
- ADR-040: `graphile-worker` als aktueller Host-Standard für Hintergrundprozesse; Temporal bleibt dokumentierte Eskalationsoption, Trigger.dev ist ausgeschlossen (Abschnitt 04, 05, 06, 07, 08, 09, 10, 11)
- ADR-041: Plugin-Plattform v2 für externe Distribution, Katalog/Loader-Snapshot und host-owned Runtime; ADR-034 bleibt als v1-Zwischenstand bestehen (Abschnitt 04, 05, 06, 07, 08, 09, 10, 11)
- Die Fortschreibung von ADR-041 zur Auth-Composition bindet den optionalen Account-Create-Beitrag ausschließlich am SSF-Buildprofil; `@sva/auth-runtime` bleibt ohne konkrete SSF-Runtime-Abhängigkeit (Abschnitt 04, 05, 06, 08).
- ADR-042: Externe Schnittstellen als host-owned Registry mit zentralem Secret-Store, Default-Auflösung und plugin-konsumierbarem Typkatalog (Abschnitt 03, 05, 08, 09, 11, 12)
- ADR-043: Formular-Foundation mit `react-hook-form` und `zodResolver` als verbindlichem Standardpfad für neue oder grundlegend überarbeitete Formular-Flows (Abschnitt 05, 08, 09, 10)
- ADR-044: Frontend-Test-Foundation mit `msw` für HTTP-nahe Tests und selektivem `fast-check` für kritische Kernlogik (Abschnitt 05, 08, 09, 10)
- ADR-045: Historische Entscheidung zu organisationsgebundenen Mainserver-Credentials; durch ADR-052 superseded (Abschnitt 04, 05, 06, 08, 09, 10, 11, 12)
- ADR-052: Trennt Create-Policy, IAM-Read-Scope und ressourcenbezogenen Bestandsprincipal und übernimmt die weiterhin gültigen Credential-, Secret- und Isolationsregeln aus ADR-045 (Abschnitt 05, 06, 08, 09)
- ADR-046: Root-only `instance_registry_admin`, geschütztes tenantseitiges `system_admin` und die Entfernung früherer Standardrollen aus dem Sollmodell bei gleichzeitiger Absicherung historischer Altbestände über Migrationspfade (Abschnitt 04, 05, 06, 08, 09, 10, 11)
- ADR-050: Zentraler scopegebundener UI-Zugriff trennt Identität von Effective Access, diskriminiert Plattform-/Tenant-Scope, kombiniert Actions mit Modul-Gates und hält Ressourcen-Ownership an der Servergrenze (Abschnitt 04, 05, 06, 08, 09, 10, 11)
- ADR-056: Verpflichtende Plugin-Extension-Tiers und fail-closed scopegebundene Beiträge begrenzen Root-Erweiterungen auf freigegebene Tiers und `instance_registry_admin` (Abschnitt 04, 05, 08, 09)
- ADR-058: Generischer Plugin-Tenant-Lifecycle mit generationsgebundener Readiness und fail-closed Fachzugriff (Abschnitt 04, 05, 06, 08, 09)
- ADR-061: Instanzgebundene Ownership technischer Keycloak-Rollen, gemeinsame Serialisierung aller Provisioning-Pfade, laufgebundene Plugin-OIDC-Snapshots und lock-geprüfte Claim-Recovery (Abschnitt 04, 05, 06, 08, 09, 10, 11)

### Fortschreibung 2026-07: Survey-Content-Plugin ohne neue ADR

- Für `add-plugin-surveys-content-plugin` wurde keine neue ADR angelegt.
- Maßgeblich bleiben:
  - ADR-021 für die serverseitige Mainserver-Integrationsgrenze,
  - ADR-034 für den statischen Plugin-SDK-Vertrag und hostmaterialisierte Content-Plugins,
  - ADR-052 für Create-Policy, IAM-Read-Scope und ressourcenbezogene Bestandsprincipals,
  - ADR-043 und ADR-044 für Formular- und Test-Foundation.
- Der Change führt kein neues Plugin- oder Integrationsmuster ein, sondern wendet die bestehenden Entscheidungen auf ein weiteres Standard-Content-Plugin `@sva/plugin-surveys` an.
- Die fachlichen Erweiterungen `surveys.moderate` und `surveys.export` bleiben additive Rechte innerhalb des bestehenden Plugin-/IAM-Vertrags und eröffnen keinen parallelen Autorisierungs- oder Routingpfad.
- Exporte für Surveys werden bewusst im Studio aus hostgeführten JSON-Ergebnissen erzeugt; der Mainserver-GraphQL-Vertrag bleibt formatneutral.

Zuordnung:

- Abschnitt 05/08/09/10/11: OpenSpec-Change `add-plugin-surveys-content-plugin`

### Pflege-Regel

Bei Architekturentscheidungen in OpenSpec-Changes:

1. betroffene arc42-Abschnitte referenzieren
2. ADR erstellen/aktualisieren
3. Entscheidung in diesem Abschnitt nachziehen

Zusätzlich gilt:

- Neue oder geänderte IAM-Patterns (z. B. Rollen-Sync, RBAC/ABAC-Komposition, Data-Subject-Rights-Flows) sind nicht vollständig dokumentiert, bevor sie hier in Abschnitt 09 referenziert sind.
- Wenn IAM-Logik ohne neue ADR angepasst wird, muss im PR begründet werden, warum eine bestehende ADR weiterhin ausreichend ist.

Referenzen:

- `../adr/README.md`
- `../adr/ADR-000-template.md`
- `openspec/AGENTS.md`

Hinweis:

- Der kanonische Ablageort für neue ADRs ist `docs/adr/`.
- ADR-018 ist nach `docs/adr/ADR-018-auth-routing-error-contract-und-korrelation.md` migriert; diese Fassung ist maßgeblich.
- Historische Dateien unter `docs/architecture/decisions/` bleiben als Altbestand einer älteren ADR-Serie mit überschneidenden Nummern erhalten und sollen nicht neu referenziert werden.

### Neue ADRs im Kontext Account-UI

- `ADR-015-csrf-schutz-strategie.md`
  - Begründet die Header-basierte CSRF-Absicherung für mutierende IAM-v1-Endpunkte.
- `ADR-016-idp-abstraktionsschicht.md`
  - Begründet die IdP-Abstraktion über `IdentityProviderPort` mit Keycloak-Adapter.

Zuordnung:

- Abschnitt 08 (Querschnitt): ADR-015, ADR-016
- Abschnitt 06 (Laufzeit): ADR-016 (Keycloak-First + Compensation)
- Abschnitt 07 (Deployment): ADR-016 (Service-Account/Secrets)

### Fortschreibung 2026-03: Rollen-Katalog-Sync

- `add-keycloak-role-catalog-sync` nutzt ADR-016 als tragende Entscheidung für die IdP-Abstraktion und konkretisiert sie für Realm-Rollen-CRUD.
- Ergänzende Festlegungen im Change:
  - Keycloak-First mit Compensation für synchrone Write-Operationen
  - stabiler `role_key` mit getrenntem `display_name`
  - `report-only` für orphaned, studio-markierte Keycloak-Rollen
  - geplanter Reconcile-Lauf als Sicherheitsnetz für Drift und externe Eingriffe

### Fortschreibung 2026-03: Modulare IAM-Server-Bausteine

- `ADR-017-modulare-iam-server-bausteine.md`
  - begründete die frühere Fassade-plus-Kernmodul-Struktur; der OpenSpec-Hard-Cut führt diese Entscheidung in eigenständige Zielpackages über.
  - verschiebt Complexity-Restschuld an die tatsächlichen Kernmodule statt an historische Fassadenpfade

### Fortschreibung 2026-04: Package-Zielarchitektur-Hard-Cut ohne neue ADR

- Für `refactor-package-target-architecture-hard-cut` wurde keine neue ADR angelegt.
- Maßgeblich bleiben ADR-017 für die modulare Zerlegung, ADR-021 für die Mainserver-Integrationsgrenze, ADR-030 für Instance-Registry/Provisioning, ADR-034 für Plugin-SDK und ADR-036 für IAM-Projektion/Reconcile.
- Der Change setzt diese Entscheidungen als Paketgrenzen um:
  - Auth-Runtime in `@sva/auth-runtime`
  - IAM-Core in `@sva/iam-core`
  - Benutzer-/Rollen-/Gruppen-/Organisationsverwaltung in `@sva/iam-admin`
  - Governance, Legal Texts und DSR in `@sva/iam-governance`
  - Instanzverwaltung und Provisioning in `@sva/instance-registry`
  - Plugin-Verträge in `@sva/plugin-sdk`
  - Server-Hilfen in `@sva/server-runtime`
  - Datenzugriff getrennt in `@sva/data-client` und `@sva/data-repositories`

Zuordnung:

- Abschnitt 04/05/06/08/10/11: OpenSpec-Change `refactor-package-target-architecture-hard-cut`
- `docs/architecture/package-zielarchitektur.md` ist die verbindliche Zusammenfassung des umgesetzten Schnitts.

### Fortschreibung 2026-05: Gemeinsame Modul-IAM-Vertragsquelle ohne neue ADR

- Für `refactor-runtime-module-iam-contract-source` wurde keine neue ADR angelegt.
- Maßgeblich bleiben ADR-034 für den deklarativen Plugin-Vertrag, ADR-038 für fail-closed Modulaktivierung und ADR-030 für Provisioning-/Registry-Konsistenz.
- Die technische Fortschreibung ist das dedizierte Workspace-Package `@sva/studio-module-iam` als UI-freier Vertrags-Edge zwischen Plugin-Deklaration, Host-Registry und Runtime-Wiring.

Zuordnung:

- Abschnitt 04/05/06/08/10/11: OpenSpec-Change `refactor-runtime-module-iam-contract-source`

### Fortschreibung 2026-08: Kanonische DSR-Persistenzprimitiven

- ADR-017 gilt nach dem Package-Hard-Cut fort: `@sva/iam-governance` besitzt die fachlichen DSR-Persistenzprimitiven.
- Auth-Runtime bleibt HTTP- und Transaktionsadapter, enthält aber keine zweite SQL-Ownership für Legal Holds oder DSR-Events.
- OpenSpec-Change: `refactor-dsr-persistence-primitives`.

### Fortschreibung 2026-08: Interne Content-List-Projektion ohne neue ADR

- Für `refactor-iam-content-list-projection` wird keine neue ADR angelegt.
- Maßgeblich bleiben:
  - ADR-017 für die modulare Zerlegung mit schmaler kompatibler Fassade,
  - ADR-021 für die serverseitige Mainserver-Integrationsgrenze,
  - ADR-036 für den kanonischen Projektions-, Sync- und Reconcile-Vertrag.
- Der Change führt kein neues IAM-, Persistenz- oder Integrationsmuster ein. Er ordnet die bestehende app-interne Implementierung den Verantwortungen Modell, Repository, Source, Read, Authorization, List, Sync und Mutation zu.
- HTTP-, Autorisierungs-, Scope-, Snapshot-, Retry-, Audit- und Datenbankverträge bleiben unverändert; insbesondere entstehen weder eine neue Package-Grenze noch eine zusätzliche Service- oder Repository-Ownership.

Zuordnung:

- Abschnitt 05/06/08/09/10/11: OpenSpec-Change `refactor-iam-content-list-projection`

### Fortschreibung 2026-05: Mainserver-Listen-Pagination ohne neue ADR

- Für `add-mainserver-plugin-list-pagination` wurde ebenfalls keine neue ADR angelegt.
- Maßgeblich bleiben ADR-021 für die serverseitige Mainserver-Integrationsgrenze und ADR-034 für die hostmaterialisierten Plugin-Listenflächen.
- Der Change konkretisiert diese Entscheidungen um einen gemeinsamen Pagination-Vertrag, typsichere Search-Params und die Harmonisierung der drei Listen auf `StudioDataTable`.

Zuordnung:

- Abschnitt 04/05/06/08/10/11: OpenSpec-Change `add-mainserver-plugin-list-pagination`

### Fortschreibung 2026-05: Scoped Rollen-Permissions fuer Datensatzrechte ohne neue ADR

- Für `add-iam-scoped-role-permissions` wurde keine neue ADR angelegt.
- Maßgeblich bleiben:
  - ADR-013 fuer das RBAC-/ABAC-Hybridmodell,
  - ADR-022 fuer das gemeinsame IAM-Zielbild aus Rollen, Gruppen und Kontext,
  - ADR-025 fuer die konservative Scope-Priorisierung,
  - ADR-036 fuer den kanonischen Projektions- und Reconcile-Vertrag.
- Der Change fuehrt kein paralleles Berechtigungssystem ein, sondern praezisiert die bestehende Rollen-Permission-Zuordnung um `access_scope` auf `iam.role_permissions`.

### Fortschreibung 2026-06: Plattform- vs. Tenant-Rollenmodell

- `ADR-046-plattform-vs-tenant-rollenmodell-und-legacy-standardrollen.md`
  - trennt `instance_registry_admin` als Root-only-Plattformrolle von tenantlokalen Rollenartefakten.
  - hält `system_admin` als einzige geschützte tenantlokale Defaultrolle fest.
  - dokumentiert frühere Standardrollen als aus dem Sollmodell entfernte Altartefakte, die nur noch über historische Cleanup- und Repair-Pfade berücksichtigt werden.

Zuordnung:

- Abschnitt 04/05/06/08/09/10/11: ADR-046
- Die fachliche Wirkung bleibt auf explizit scope-faehige Datensatzrechte begrenzt; Admin-, System- und nicht ownership-faehige Rechte bleiben binaer.

Zuordnung:

- Abschnitt 04/05/06/08/10/11: OpenSpec-Change `add-iam-scoped-role-permissions`

### Fortschreibung 2026-05: Workflow-Orchestrierung für Hintergrundprozesse

- `ADR-040-graphile-worker-als-standard-fuer-hintergrundprozesse.md`
  - setzt `graphile-worker` als aktuellen Host-Standard für neue Hintergrundprozesse und asynchrone Folgearbeiten
  - hält Temporal bewusst als spätere Eskalationsoption offen, ohne bereits einen Parallelstandard einzuführen
  - schließt Trigger.dev als Zielpfad für Studio aus

Zuordnung:

- Abschnitt 04/05/06/07/08/09/10/11: ADR-040

### Fortschreibung 2026-05: Plugin-Plattform v2 für externe Distribution

- `ADR-041-plugin-plattform-v2-fuer-externe-distribution.md`
  - ergänzt ADR-034 um das Zielbild einer extern publizierbaren Plugin-Plattform mit Manifest, Katalog, Loader und host-owned Runtime
  - hält ADR-034 bewusst als dokumentierten v1-Zwischenstand aufrecht, statt ihn rückwirkend umzuschreiben
  - definiert lokale Source-Plugins und installierte Distributions-Plugins als zwei technische Zuführungen desselben kanonischen Host-Snapshots

Zuordnung:

- Abschnitt 04/05/06/07/08/09/10/11: ADR-041

### Fortschreibung 2026-05: Zentrale Registry für externe Schnittstellen

- `ADR-042-externe-schnittstellen-als-host-owned-registry.md`
  - definiert eine zentrale Host-Registry für `sva_mainserver`, `s3`, `supabase` und spätere externe Schnittstellentypen
  - verschiebt Secret-Schutz, Default-Auflösung, Statusprojektion und Runtime-Resolver bewusst in host-owned Bausteine
  - erlaubt plugin-deklarierte Typmetadaten, verbietet aber parallele Connection- und Secret-Stores außerhalb des Hosts

Zuordnung:

- Abschnitt 03/05/08/09/11/12: ADR-042

### Fortschreibung 2026-05: Studio-Foundations für Formulare und Frontend-Tests

- [ADR-043 formular foundation mit react-hook-form und zodResolver](../adr/ADR-043-formular-foundation-mit-react-hook-form-und-zodresolver.md)
  - setzt `react-hook-form` mit `zodResolver` als verbindlichen Standardpfad für neue oder grundlegend überarbeitete Formular-Flows in Host und Plugins
  - koppelt die Bibliothekswahl ausdrücklich an Inventur-, Review- und Ausnahme-Governance statt an lose Stilpräferenzen
- [ADR-044 frontend-test-foundation mit MSW und selektivem fast-check](../adr/ADR-044-frontend-test-foundation-mit-msw-und-selektivem-fast-check.md)
  - setzt `msw` als Standardpfad für HTTP-nahe Frontend-Tests
  - begrenzt `fast-check` bewusst auf kritische framework-agnostische Hotspots und hält Modul-Mocks für rein lokale Logik zulässig

Zuordnung:

- Abschnitt 05/08/09/10: ADR-043, ADR-044

### Fortschreibung 2026-03: Swarm-Deployment und Multi-Host-Betrieb

- `ADR-019-swarm-traefik-referenz-betriebsprofil.md`
  - Definiert den Swarm-Stack mit Traefik-Ingress, Registry-Images, Swarm-Secrets und Rolling Updates als Referenz-Betriebsprofil.
- `ADR-011` (Fortschreibung)
  - Ergänzt den bestehenden `instanceId`-Scope um die Subdomain-Ableitung (`<instanceId>.<SVA_PARENT_DOMAIN>`), lokale bzw. migrationsbezogene Allowlist-Fallbacks und den IDN/Punycode-Ausschluss.
- `ADR-020-kanonischer-auth-host-multi-host-grenze.md`
  - Historische Entscheidung zum kanonischen Root-Auth-Host; durch ADR-031 und ADR-033 für tenant-gebundene OIDC-Flows abgelöst.

Zuordnung:

- Abschnitt 07 (Deployment): ADR-019, ADR-031, ADR-033; ADR-020 nur historisch
- Abschnitt 05/08 (Bausteine/Querschnitt): ADR-011 Fortschreibung
- Abschnitt 10/11 (Qualität/Risiken): ADR-031, ADR-033 (fail-closed, Host- und Client-Bindung)

### Fortschreibung 2026-03: Per-User-SVA-Mainserver-Delegation

- `ADR-021-per-user-sva-mainserver-delegation.md`
  - begründet die dedizierte Integrationsschicht `@sva/sva-mainserver`
  - trennt instanzgebundene Endpunktkonfiguration von per-User-Credentials aus Keycloak
  - legt fest, dass Browser-Code nie direkt mit dem externen SVA-Mainserver spricht

Zuordnung:

- Abschnitt 03/04 (Kontext/Strategie): ADR-021
- Abschnitt 05/06 (Bausteine/Laufzeit): ADR-021
- Abschnitt 08 (Querschnitt): ADR-021

### Fortschreibung 2026-03: Session-Lifecycle und kontrollierte Session-Recovery

- `ADR-023-session-lifecycle-forced-reauth-und-silent-sso.md`
  - definiert `Session.expiresAt` als fachlich führende Gültigkeitsgrenze
  - führt benutzerbezogenen Forced Reauth mit `app_only` und `app_and_idp` ein
  - begrenzt Silent SSO auf einen kontrollierten Recovery-Versuch nach `401`

Zuordnung:

- Abschnitt 04 (Strategie): ADR-023
- Abschnitt 06 (Laufzeit): ADR-023
- Abschnitt 08 (Querschnitt): ADR-023
- Abschnitt 09 (Entscheidungen): ADR-023

### Fortschreibung 2026-10: Session- und Organisationskonsistenz

- ADR-023 präzisiert den bestehenden Session-Lifecycle:
  - Refreshes derselben Session werden pro Studio-Prozess zusammengeführt.
  - Redis-Feldupdates prüfen Sessionwert, Gültigkeit und Widerrufsmarker atomar; begrenzte Konfliktretries lesen den aktuellen Zustand erneut.
  - Ein überholtes Tokenpaket kann einen neueren Refresh nicht überschreiben.
- ADR-050 präzisiert den Provider-Lifecycle:
  - Organisationszustand ist an Benutzer, Instanz und Requestgeneration gebunden.
  - Überholte Antworten werden verworfen; unklare Wechselergebnisse werden per frischem Read geklärt.

Zuordnung:

- Abschnitt 04/05/06/08/09: ADR-023 und ADR-050

### Fortschreibung 2026-03: IAM-Angebotsbausteine 3 bis 5

- `ADR-022-iam-groups-geo-hierarchie-permission-caching.md`
  - beschreibt das übergreifende Zielbild für Gruppen, Geo-Hierarchie und Permission-Caching.
- `ADR-024-iam-groups-als-eigenstaendige-entitaet.md`
  - fixiert Gruppen als eigenständige IAM-Entität mit Rollen-Container-Schnitt.
- `ADR-025-multi-scope-prioritaetsregel-fuer-iam.md`
  - normiert die Konfliktauflösung über Rollen, Gruppen, Org und Geo.
- `ADR-026-redis-als-primary-permission-cache.md`
  - legt Redis als führenden Shared-Read-Path für Permission-Snapshots fest.
- `ADR-027-rechtstext-fail-closed-und-blockierte-session.md`
  - verankert server-seitiges Pflichttext-Enforcement und blockierte Sessions.
- `ADR-028-iam-konfigurations-export-als-folgearbeit.md`
  - dokumentiert den ausstehenden IAM-Konfigurations-Export als bewusste Folgearbeit.

Zuordnung:

- Abschnitt 04/05/06/08/10/11: ADR-022, ADR-024, ADR-025, ADR-026, ADR-027
- Abschnitt 09/11: ADR-028

### Fortschreibung 2026-03: IAM-Transparenz-UI ohne neue ADR

- Für `add-iam-transparency-ui` war keine neue ADR erforderlich.
  - Routing über `/admin/iam?tab=...` und `/account/privacy` ist eine UI-spezifische Konkretisierung bestehender Account-UI- und Routing-Patterns.
  - Getypte Transparenz-Read-Modelle und serverseitige Normalisierung folgen bereits den Leitplanken aus ADR-012, ADR-013, ADR-017 und ADR-018.
- Die maßgeblichen Architekturentscheidungen bleiben daher:
  - ADR-012 und ADR-013 für Permission- und Governance-Semantik
  - ADR-017 für die modulare Zerlegung der Auth-/IAM-Serverbausteine

### Fortschreibung 2026-04: Plugin-Namespacing-Governance ohne neue ADR

- Für `add-p1-plugin-extension-namespacing-governance` wurde keine neue ADR angelegt.
- Maßgeblich bleibt `ADR-034-plugin-sdk-vertrag-v1.md`, weil der Change den bestehenden statischen Plugin-Vertrag schärft statt ein neues konkurrierendes Plugin-Modell einzuführen.
- Die Fortschreibung konkretisiert ADR-034 in drei Punkten:
  - `PluginDefinition.id` ist der führende Namespace für plugin-beigestellte registrierte Host-Identifier
  - plugin-beigestellte `contentType`s, Admin-Ressourcen-IDs und Audit-Event-Typen verwenden `<pluginId>.<name>`
  - Core-Identifier wie `generic`, `legal` oder hosteigene Admin-Ressourcen bleiben ausdrücklich außerhalb dieser Plugin-Namespace-Pflicht

Zuordnung:

- Abschnitt 04/05/06/08/09/11: ADR-034 Fortschreibung
  - ADR-018 für Fehlervertrag und korrelierbare Transparenz-Reads

Zuordnung:

- Abschnitt 04/05/06/08: ADR-012, ADR-013, ADR-017, ADR-018
- Abschnitt 09: dokumentiert explizit, dass die Transparenz-UI eine Fortschreibung vorhandener Entscheidungen ist und kein neues Architekturpattern einführt

### Fortschreibung 2026-04: OSS-Standardisierung für SQL-Migrationen

- `ADR-029-goose-als-oss-standard-fuer-sql-migrationen.md`
  - legt `goose` als verbindlichen OSS-Standard für versionierte SQL-Migrationen fest
  - hält SQL als führende Schema-Vertragsebene für Postgres-, IAM- und RLS-nahe Änderungen fest
  - ersetzt mittelfristig den rein dateibasierten Migrationslauf ohne standardisierte Historie

Zuordnung:

- Abschnitt 04 (Strategie): ADR-029
- Abschnitt 07 (Deployment): ADR-029
- Abschnitt 08 (Querschnitt): ADR-029
- Abschnitt 09 (Entscheidungen): ADR-029
- Abschnitt 10/11 (Qualität/Risiken): ADR-029

### Fortschreibung 2026-04: Getrennter Tenant-Login- und Tenant-Admin-Client

- `ADR-033-tenant-login-client-vs-tenant-admin-client.md`
  - trennt interaktive Login-Flows (`authClientId`) von tenant-lokalen Admin-Mutationen (`tenantAdminClient.clientId`)
  - verankert fail-closed fuer normale Tenant-Mutationen bei fehlendem Admin-Client oder Secret
  - koppelt Reconcile, Doctor und Runtime-Diagnostik an getrennte Login-/Admin-Vertraege pro Instanz

### Fortschreibung 2026-04: Plugin-SDK-Vertrag v1

- `ADR-034-plugin-sdk-vertrag-v1.md`
  - definiert den Plugin-SDK-Vertrag, der nach dem Hard-Cut in `@sva/plugin-sdk` liegt
  - bündelt Routen, Navigation, Content-Typen und Übersetzungen in `PluginDefinition`
  - hält die Registrierung in v1 bewusst statisch im App-Bundle und ordnet Guards dem Host zu
  - dokumentiert den spaeteren Hard-Cut auf `@sva/plugin-sdk` und `@sva/server-runtime`; `@sva/sdk` ist kein aktives Zielpackage mehr

- `ADR-037-plugin-spezifische-iam-rechte.md`
  - erweitert den Plugin-SDK-Vertrag um plugin-deklarierte IAM-Rechtefamilien
  - legt `news.*`, `events.*` und `poi.*` als erste produktive Rechtefamilien fest
  - entfernt `content.*` als produktiven Guard-Vertrag für Fachplugins und belässt ihn für Core-/Legacy-Content-Pfade

Zuordnung:

- Abschnitt 04 (Strategie): ADR-033, ADR-034, ADR-037
- Abschnitt 05 (Bausteine): ADR-033, ADR-034, ADR-037
- Abschnitt 06 (Laufzeit): ADR-033, ADR-034, ADR-037
- Abschnitt 08 (Querschnitt): ADR-033, ADR-034, ADR-037
- Abschnitt 09 (Entscheidungen): ADR-033, ADR-034, ADR-037
- Abschnitt 10/11 (Qualität/Risiken): ADR-033, ADR-034, ADR-037

### Fortschreibung 2026-06: Allow-only-IAM ohne direkte Nutzerrechte

- Für die Entfernung direkter Nutzerrechte war keine neue ADR erforderlich.
  - Die Änderung reduziert das Zielmodell auf tenantlokale Rollen und Gruppen.
  - Die Änderung führt kein neues IdP- oder Sync-Pattern ein und entfernt die Herkunft `direct_user` aus dem aktiven Vertrag.
- Die maßgeblichen Architekturentscheidungen bleiben daher:

### Fortschreibung 2026-04: Medienmanagement als Host-Capability

- `ADR-039-medienmanagement-host-capability-und-storage-vertrag.md`
  - definiert Medienmanagement als hostseitige Querschnitts-Capability statt als Plugin
  - verankert `packages/media` als kanonischen Domänenvertrag
  - kapselt MinIO über einen internen S3-kompatiblen Storage-Port
  - hält Plugins auf rollenbasierte Picker- und Referenzverträge ohne Storage-Artefakte

### Fortschreibung 2026-08: Verzögerter Content-Medienlebenszyklus

- ADR-039 wird für Content-Editoren durch eine hostgeführte Saga konkretisiert:
  - Dateiauswahl bleibt ein lokaler Browser-Entwurf; der Bibliotheksupload bleibt unverändert unmittelbar.
  - Der Host persistiert Uploads während des Fach-Saves zunächst als benutzergebundene, unsichtbare `provisional`-Assets.
  - Ein Studio-Commit aktiviert Assets und ersetzt Referenzen atomar. Ein kontrolliertes Abandon übernimmt Cleanup und benötigt kein allgemeines Löschrecht.
  - Bei einem unklaren Mainserver-Ausgang hat Datenintegrität Vorrang vor sofortigem Cleanup; die Operation bleibt für Retry beziehungsweise Reconciliation erhalten.

Zuordnung:

- Abschnitt 03/04/05/06/07/08/09/10/11: ADR-039
- Querverweis: ADR-034 für Plugin-SDK- und UI-Verträge
  - ADR-025 für fail-closed Autorisierung und konservative Konfliktauflösung ohne fachliches Deny-Modell
  - ADR-017 für die modulare Erweiterung der Auth-/IAM-Serverbausteine
  - ADR-016 bleibt unverändert, weil tenantlokale Rollen und Gruppen bewusst nicht als fachliche Direktrechte in Keycloak gespiegelt werden

Zuordnung:

- Abschnitt 04/05/06/08/10/11: ADR-017, ADR-025
- Abschnitt 09: dokumentiert explizit, dass direkte Nutzerrechte eine Fortschreibung vorhandener Entscheidungen sind und kein neues Architekturpattern einführen

### Fortschreibung 2026-04: Zentrale Instanz-Registry und Provisioning

- `ADR-030-registry-basierte-instance-freigabe-und-provisioning.md`
  - definiert Postgres als führende Registry für Instanzfreigabe, Hostnamen, Status und Audit
  - konkretisiert den gemeinsamen Provisioning-Vertrag für HTTP, Studio-Control-Plane und Ops-CLI
  - hält den Root-Host als einzige globale Instanzverwaltung fest; der frühere Auth-Host-Teil von ADR-020 wurde später durch ADR-031 und ADR-033 abgelöst

Zuordnung:

- Abschnitt 04/05/06/07/08/09/10/11: ADR-030

### Fortschreibung 2026-04: Laufzeitkonsistenz im IAM

- `ADR-036-kanonischer-iam-projektions-und-reconcile-vertrag.md`
  - fixiert den gemeinsamen Projektionskern für `/auth/me`, `/account`, `/admin/users` und `/admin/roles`
  - normiert deterministische Abschlusszustände für Reconcile und User-Sync

### Fortschreibung 2026-05: Serverseitige Fresh-Reauth für die Root-Host-Control-Plane

- `ADR-023-session-lifecycle-forced-reauth-und-silent-sso.md`
  - bleibt führend für Session-Lifecycle, Silent-SSO und serverseitig kontrollierte Reauth-Pfade
  - präzisiert für sensitive Root-Host-Mutationen, dass nur serverseitig gebundene Fresh-Reauth-Evidenz innerhalb eines begrenzten Frischefensters zählt
  - deckt auch den delegierten Keycloak-AIA-Einstieg für sichtbare Self-Service-Credential-Änderungen ab, weil `kc_action` nur serverseitig vorbereitet und mit kontrolliertem Rücksprung verwendet wird; aktuell wird im UI nur der Passwort-Flow exponiert
- `ADR-030-registry-basierte-instance-freigabe-und-provisioning.md`
  - erweitert den Root-Host-Control-Plane-Vertrag um fail-closed Fresh-Reauth-Guards für kritische Instanz- und Keycloak-Mutationen
  - hält fest, dass lokale Dev-/Mock-Auth-Ausnahmen nur als explizite serverseitige Nicht-Produktiv-Abweichung zulässig sind

Zuordnung:

- Abschnitt 05/08/09: ADR-023, ADR-030
  - verankert fail-closed Drift-Blocker für tenantlokale Admin-Pfade

Zuordnung:

- Abschnitt 04/05/06/08/09/10/11: ADR-036

### Fortschreibung 2026-07: Lokale MCP-Control-Plane

- `ADR-047-keycloak-service-accounts-fuer-lokale-mcp-control-plane.md`
  - definiert Keycloak-Service-Accounts in den drei Root-Realms als Maschinenidentität
  - legt action-spezifische Autorisierung, Risikostufen und serverseitige Confirmation-Challenges fest
  - hält lokale Secret-Ablage, stufenweisen Rollout, Kill-Switch und Rollback fest

Zuordnung:

- Abschnitt 03/04/05/06/07/08/09/10: ADR-047

### Fortschreibung 2026-08: Kontrollierter Datenbank-Vollrestore

- [ADR-048](../adr/ADR-048-zentraler-backup-agent-mit-gehaertetem-https-trigger.md) umfasst zusätzlich den engen Vertrag `restore-and-verify-v1`.
- Der einzige Aufrufer ist der geschützte Workflow `database-restore.yml`; generische Remote-Shell, freie Restore-Optionen und automatische Wiederholungen bleiben ausgeschlossen.
- Der Workflow verantwortet Stilllegung und Wiederanlauf, der Agent ausschließlich Preflight, Sicherheitsdump, Restore und DB-Nachprüfungen.
- Staging- und Production-Restores sind voneinander unabhängig; jeder Lauf setzt ausschließlich eine neue explizite Freigabe seines eigenen GitHub Environments voraus.

### Fortschreibung 2026-08: Restore-spezifische Runtime-Principal-Konvergenz

- ADR-048 umfasst nach dem Incident vom 1. August 2026 auch die idempotente Rekonstruktion der statischen IAM-ACLs für `sva_app` durch den zentralen Restore-Agenten.
- Schema-Owner `sva`, Runtime-Principal `sva_app`, Rolle `iam_app`, Datenbank und Grants bleiben interne Konstanten; der Request-Vertrag erhält keine SQL- oder Principal-Felder und der Agent keine App-Zugangsdaten.
- Datenbanknahe Privilegproben und ein nachgelagerter authentifizierter IAM-Smoke sind getrennte fail-closed Gates.
- Abschnitt 06/07/08/09: OpenSpec-Change `update-restore-runtime-principal-reconciliation`.

Zuordnung:

- Abschnitt 06/07/08/09/11: ADR-048 und OpenSpec-Change `add-controlled-database-restore`
- Abschnitt 04/05/06/08/09: ADR-049 und OpenSpec-Change `add-canonical-permission-catalog`

### Fortschreibung 2026-08: DataProvider als Mainserver-Inhaber

- ADR-021 bleibt für die serverseitige Mainserver-Integrationsgrenze maßgeblich. ADR-052 supersediert ADR-045 und trennt Create-Policy, IAM-Read-Scope und Bestandsprincipal; die Credential-, Secret- und Isolationsregeln bleiben erhalten.
- ADR-054 präzisiert die spätere Transfersemantik: Der Mainserver-DataProvider ist der aktuelle, aber über einen ausdrücklich autorisierten Transferpfad veränderbare Inhaber. Actor, Mutationsprincipal und Inhaber bleiben getrennt.
- Bindungen entstehen ausschließlich aus stabiler Identity-Evidenz beziehungsweise der garantierten Organisations-Provisioning-Antwort. Namens-Mapping und administrative Zuordnung sind ausgeschlossen.
- Die Einführung erfolgt additiv über einen versionierten V2-Transport sowie beobachtbare Shadow-, Automatic- und Compatibility-Modi. Diese Betriebszustände ändern keine fachliche Source-of-Truth-Entscheidung.
- Der vollständige Betriebsvertrag steht im [Guide zur Mainserver-DataProvider-Autorenschaft](../development/mainserver-data-provider-authoring.md).

Zuordnung:

- Abschnitt 03/04/05/06/08/09: [ADR-054](../adr/ADR-054-kontrollierter-inhabertransfer-fuer-inhalte.md)

### Fortschreibung 2026-08: Ownership gemeinsamer Editor-Primitiven

Der Change `refactor-shared-editor-primitives` konkretisiert die bestehende
Package-Strategie ohne neue generische Framework-Schicht: reine Clientverträge
liegen im Plugin-SDK, React-Orchestrierung in der Studio-UI und Fachlogik in
den Plugins. Die erlaubte UI-zu-SDK-Richtung ist auf den Subpath
`content-media` und `temporal` begrenzt und wird statisch geprüft.

Zuordnung:

- Abschnitt 05/08/09/10/11: OpenSpec-Change `refactor-shared-editor-primitives`

### Fortschreibung 2026-09: SSF-Service-Token und Runtime-Konfiguration

- [ADR-057](../adr/ADR-057-ssf-service-token-und-runtime-konfigurationsgrenze.md)
  legt die gemeinsame Keycloak-Instanz mit Studio-Root- und Tenant-Realms, die
  unveränderte gemeinsame Tenant-Benutzeridentität, die autoritativen Claims
  und die einfache Service-Token-Grenze für den internen V1-Lesepfad fest.
- ADR-046 bleibt für Studio-Rollenscopes maßgeblich. ADR-057 definiert nur die
  feste Übersetzung von `instance_registry_admin` zu SSF-`system_admin` und von
  tenantlokalem Studio-`system_admin` zu SSF-`tenant_admin`.
- Tenantgebundene `ssf.*`-Permissions werden revisionsgebunden und fail-closed
  in den SSF-Client des gemeinsamen Tenant-Realms projiziert. Root-Actions
  besitzen stattdessen einen getrennten Plattformbeitrag mit Grant für
  `instance_registry_admin`.
- Die Fortschreibung von ADR-057 bindet diese Projektion an vier explizit
  admin-only verwaltete Keycloak-Benutzerprofilattribute mit Read-back. Sie
  begrenzt außerdem die direkte Aktivierung auf den erstmaligen Insert des
  exakt konfigurierten und in Keycloak aktivierten Bootstrap-Administrators.
- Das SSF-Plugin ist alleinige Runtime-Quelle der vollständig aufgelösten
  Konfiguration einschließlich aller versionierten Produktdefaults. SSF hält
  weder eine zweite Default-Auflösung noch eine persistente Konfigurationskopie.
- Eine bestätigte leere IAM-Projektion ist technisch konvergiert, bleibt aber
  aus dem Admin-Login-Verzeichnis. Nur das Directory prüft dafür den
  persistierten Projektionszustand auf mindestens ein wirksam berechtigtes
  Subject; die Runtime-Konfiguration bleibt für gültige Gäste-Sessions
  verfügbar und beide Request-Pfade vermeiden Keycloak-Benutzerauflistungen.

Zuordnung:

- Abschnitt 03/04/05/06/07/08/09: ADR-057

### Fortschreibung 2026-09: Kasseler Mandanten-Provisionierung

[ADR-062](../adr/ADR-062-kasseler-mandanten-provisionierung-mit-traefik-file-provider.md)
entscheidet einen Kassel-spezifischen, persistenten Elternlauf und einen
schmalen Traefik-File-Provider-Adapter. Der reguläre Studio-Rollout und die
allgemeine Ingress-Architektur bleiben unverändert. Prozessübergreifende
Plugin-Verträge werden über den Lauf-Snapshot statt über globale
In-Memory-Registries transportiert.

### Fortschreibung 2026-09: Fleet-Reconcile-Ownership und begrenzte Retry-Semantik

[ADR-063](../adr/ADR-063-fleet-reconcile-ownership-und-begrenzte-retry-semantik.md)
legt den App-Prozess mit `default`-Lane als alleinigen Standard-Owner des
Aktivierungsrichtlinien-Fleet-Reconcile und seiner prozesslokalen Metriken fest.
Retrybare und degradierte Fehler behalten begrenzte Codes; gemischte Läufe
verwenden den kürzeren Retry-Takt und unerwartete Abbrüche bleiben fail-closed.

Zuordnung:

- Abschnitt 04/05/06/08/09: ADR-063

### Fortschreibung 2026-09: Serverseitige Keycloak-Realm-Baseline

[ADR-064](../adr/ADR-064-serverseitige-keycloak-realm-baseline.md) legt den
versionierten, serverseitigen Sollzustand für neu angelegte Tenant-Realms fest.
Sie begrenzt den automatischen Abgleich auf nicht geheime Realm-, Profil- und
Mapper-Einstellungen, hält das SMTP-Passwort als sichtbare manuelle Nacharbeit
fest und beschränkt die destruktive Compensation auf den im selben Lauf neu
angelegten Realm.

Zuordnung:

- Abschnitt 05/06/08/09/10/11: ADR-064

### Fortschreibung 2026-09: Bestätigte Tenant-Aktivierung über Browser und MCP

[ADR-047](../adr/ADR-047-keycloak-service-accounts-fuer-lokale-mcp-control-plane.md)
bindet die MCP-Einmal-Challenge nun zusätzlich an Instanzrevision und aktuelle
Readiness-Evidenz. Browser-Fresh-Reauth bleibt ein Browservertrag und wird
nicht auf Maschinenidentitäten übertragen. Beide Kanäle nutzen dasselbe
serverseitige Aktivierungs-Gate; `create`, `repair` und `adapt` halten vor
unbestätigten Keycloak-Mutationen am Plan-Fingerprint an.

Zuordnung:

- Abschnitt 03/04/05/06/08/09/10/11: ADR-047

### Fortschreibung 2026-10: Persönlicher Plattform- und Tenant-Zugang im MCP

[ADR-067](../adr/ADR-067-persoenlicher-plattform-und-tenant-zugang-im-studio-mcp.md)
legt explizite persönliche Realm-Kontexte, PKCE über den provisionierten Loopback-
Callback und den strikt begrenzten User-API-Aufruf im vorhandenen MCP fest. Die
servicegebundenen Instanztools bleiben unverändert; Client-Aktivierung und Live-
Abnahme sind dadurch nicht vorweggenommen.

Zuordnung:

- Abschnitt 05/06/08/09: ADR-067

### Fortschreibung 2026-10: Filerobot-Bildeditor und begrenzte Accessibility-Abweichung

[ADR-069](../adr/ADR-069-filerobot-bildeditor-mit-begrenzter-accessibility-abweichung.md)
akzeptiert Filerobot als Integrationsweg für den vollständigen Medieneditor und
die bekannten Accessibility-Lücken seiner spezialisierten Werkzeug-/Canvas-Oberfläche.
Die Studio-eigenen Auswahlwege, Formulare, Dialograhmen und Abschlussaktionen
behalten ihre Anforderungen. Die Ausnahme ist keine Implementierungs- oder Rollout-Freigabe.

Zuordnung:

- Abschnitt 05/08/09/10/11: ADR-069; die konkrete Runtime wird bei Umsetzung fortgeschrieben.

## Mainserver-Übersetzungsfreigabe

[ADR-070: Technischen Übersetzungsdienst an bestehender Mainserver-Verbindung autorisieren](../adr/ADR-070-mainserver-uebersetzungsdienst-an-bestehender-verbindung.md) beschreibt auch die automatische Einrichtung bei Modulaktivierung über bestätigte öffentliche Identitätsmetadaten. Laufzeit und Schutzgrenzen stehen in Abschnitt [06](./06-runtime-view.md) und [08](./08-cross-cutting-concepts.md). Die lokale Ergänzung vom 30. Oktober ist kein Rolloutnachweis.

## SSF recording and tenant authentication ownership

[ADR-071](../adr/ADR-071-recording-policy-and-tenant-authentication.md) assigns
recording policy/content to the SSF plugin and account competence/authentication
policy to Core/IAM. It records explicit grants for ordinary roles, complete
tenant-local `system_admin` grants, the live host-reader boundary and durable reconciliation. Runtime
and validation are described in sections 05, 06 and 08; implementation does not
itself establish production promotion or tenant recording readiness.

## Aktuelle Kontoprüfung persönlicher Bearer-Zugriffe

[ADR-023](../adr/ADR-023-session-lifecycle-forced-reauth-und-silent-sso.md) und [ADR-067](../adr/ADR-067-persoenlicher-plattform-und-tenant-zugang-im-studio-mcp.md) präzisieren die bestehende Zuständigkeit: aktueller Redis-/Tenant-Account-/Plattform-Keycloak-Status vor persönlichen API-Handlern, unabhängig von erhaltenen Grants oder JWT-Laufzeit. Die Änderungen betreffen Abschnitt 04/05/06/08; der bestehende Browser-/DSR-Vertrag bleibt erhalten.

## Delegationsentscheidung für SSF-Aufzeichnungen

Der genehmigte Change `add-ssf-organisation-key-management` konkretisiert die bestehende Mandantendelegation mit RFC 8693 im selben Realm. Der gemeinsame Vertrag im SSF-Change `update-recording-key-lifecycle` definiert Dateiformat, Transkripte, Versionsbezüge und Belege. Beide Implementierungen prüfen denselben deterministischen Testvektor.

## Host-injizierte Lese-Actions für Mainserver-Inhaltstypen

[ADR-072](../adr/ADR-072-host-injizierte-lese-actions-fuer-mainserver-inhaltstypen.md) entfernt die Inhaltstyp-Listen aus `@sva/auth-runtime`. Die App leitet Lese-Actions und organisationsoptionale Lesegrants aus ihrer Mainserver-Binding-Tabelle ab, prüft sie gegen die SDK-Registry und übergibt sie über `configureContentTypeAuthorization`. Ohne Konfiguration schlagen Leseprüfungen fehl (fail-closed). Stellenangebote und Baustellen werden seither mit ihrer Plugin-Action statt mit `content.read` geprüft. Die Umsetzung steht in Abschnitt [08](./08-cross-cutting-concepts.md). [#2466](https://github.com/smart-village-solutions/sva-studio/issues/2466) leitet auch die Inhaltstypen in `@sva/sva-mainserver` und die Listen-Suchparameter in `@sva/routing` aus je einer Deklaration ab.
