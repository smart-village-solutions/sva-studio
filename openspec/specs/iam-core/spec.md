# iam-core Specification

## Purpose

TBD - created by archiving change setup-iam-identity-auth. Update Purpose after archive.

## Requirements

### Requirement: Keycloak-OIDC-Integration

Das System MUST eine OIDC-basierte Authentifizierung über Keycloak bereitstellen und sicheres Single Sign-on (SSO) sowohl für das SVA Studio CMS als auch für die Smart Village App ermöglichen.

#### Scenario: User logs in via OIDC

- **WHEN** ein Benutzer die CMS-Login-Seite aufruft
- **AND** auf "Login with Keycloak" klickt
- **THEN** wird der Benutzer zur Keycloak-Login-Oberfläche weitergeleitet
- **AND** nach erfolgreicher Anmeldeprüfung
- **THEN** wird der Benutzer mit einem Authorization Code zurück ins CMS geleitet
- **AND** das Backend tauscht den Code gegen ein Access Token
- **AND** eine Benutzersitzung wird aufgebaut

#### Scenario: Invalid or expired token

- **WHEN** eine Anfrage ein ungültiges JWT-Token enthält
- **THEN** antwortet das Backend mit HTTP 401 Unauthorized
- **WHEN** eine Anfrage ein abgelaufenes Access Token enthält
- **THEN** versucht das Backend eine Erneuerung über das Refresh Token
- **AND** wenn die Erneuerung erfolgreich ist, wird die Anfrage erneut ausgeführt
- **AND** wenn die Erneuerung fehlschlägt, wird HTTP 401 zurückgegeben

### Requirement: Token Validation & User Identity

Das System MUST von Keycloak ausgestellte JWT-Tokens validieren und nur die fuer Session- und Autorisierungspfad erforderlichen Identity-Claims extrahieren.

#### Scenario: User context extraction on tenant hosts

- **WHEN** ein Token fuer einen Request auf einer Tenant-Subdomain gueltig ist
- **THEN** extrahiert das System mindestens die Claims `sub` und Rollen-/Berechtigungsinformationen
- **AND** leitet den Tenant-Kontext `instanceId` aus dem bereits aufgeloesten Host-/Registry-/Realm-Scope ab
- **AND** ein fehlender benutzerbezogener Claim `instanceId` blockiert die Session-Hydration fuer tenant-spezifische Realms nicht
- **AND** ein vorhandener, aber abweichender Claim `instanceId` wird als `tenant_scope_conflict` fail-closed abgelehnt
- **AND** `email` oder `name` sind keine Pflichtclaims fuer Session-Hydration oder Autorisierung
- **AND** zusaetzliche Profildaten werden nur in dedizierten Profil-/Sync-Flows geladen
- **AND** das System injiziert daraus einen minimalen `UserContext` fuer nachgelagerte Handler

#### Scenario: User context extraction on platform scope

- **WHEN** ein Token fuer einen Request auf dem Root-Host gueltig ist
- **THEN** extrahiert das System mindestens `sub` und Rollen-/Berechtigungsinformationen
- **AND** bleibt `instanceId` fuer den Plattform-Scope leer
- **AND** das System verwendet keine Pseudo-Instanz, um den Plattform-Scope als Tenant darzustellen

### Requirement: Session Management

Das System MUST Benutzersitzungen sicher verwalten, einschließlich serverseitiger Token-Erneuerung, einer fachlich führenden Session-Gültigkeit, Redis-basierter Persistenz aktiver App-Sessions, kontrollierter Wiederherstellung nach Session-Ablauf und strukturierter Diagnostik für Auth-Unterbrechungen.

#### Scenario: Serverseitige Session-Erneuerung innerhalb der Maxdauer

- **WHEN** ein Access-Token kurz vor dem Ablauf steht
- **THEN** versucht das BFF serverseitig einen Refresh mit dem gespeicherten Refresh-Token
- **AND** ein erfolgreicher Refresh darf `Session.expiresAt` nur innerhalb der absoluten Session-Maxdauer fortschreiben
- **AND** der Browser erhält weiterhin nur den Session-Cookie und keine OIDC-Tokens

#### Scenario: Fachliche Session-Wahrheit steuert Cookie und Redis

- **WHEN** eine Session erstellt oder aktualisiert wird
- **THEN** ist `Session.expiresAt` die führende fachliche Gültigkeitsquelle
- **AND** Redis-TTL wird nur als technischer Puffer oberhalb der verbleibenden Sessiondauer gesetzt
- **AND** der Session-Cookie lebt nie länger als die fachliche Session

#### Scenario: Session überlebt Server-Neustart

- **WHEN** eine gültige App-Session bereits in Redis persistiert wurde
- **AND** der Serverprozess neu startet
- **THEN** bleibt die Session bis zum Erreichen ihrer fachlichen Gültigkeitsgrenze weiter auflösbar

#### Scenario: Tokens bleiben serverseitig und geschützt

- **WHEN** Access-, Refresh- oder ID-Token im Session-Store persistiert werden
- **THEN** werden diese Werte verschlüsselt gespeichert
- **AND** die Redis-Anbindung verwendet abgesicherte Transport- und Authentifizierungsmechanismen
- **AND** Tokenwerte erscheinen nicht in operativen Logs oder Browser-seitigen Persistenzkanälen

#### Scenario: Logout invalidiert persistierte Session

- **WHEN** ein Benutzer sich explizit abmeldet
- **THEN** invalidiert das System die aktuelle Session im Redis-basierten Store
- **AND** ein automatischer Silent-Reauth-Versuch darf unmittelbar danach nicht erfolgen

#### Scenario: AuthProvider-Recovery nach 401

- **WHEN** `AuthProvider` auf `/auth/me` oder einem geschützten Auth-Read ein `401` erhält
- **THEN** startet das Frontend genau einen stillen Reauth-Versuch
- **AND** bei Erfolg wird `/auth/me` erneut geladen
- **AND** bei Misserfolg bleibt `useAuth()` bei `{ user: null, isAuthenticated: false }`
- **AND** Browser und Server stellen für den Vorfall korrelierbare Diagnoseinformationen über `requestId`, `reason_code` und `authFlowId` bereit

### Requirement: Multi-Organization Support

Das System MUST Benutzer mit mehreren Organisationszuordnungen unterstützen und organisationsgebundene Datenzugriffe erzwingen.

#### Scenario: User with multiple org memberships

- **WHEN** ein Benutzer Mitglied der Organisationen A, B und C ist
- **THEN** kann der Benutzer in der CMS-Oberfläche zwischen Organisationen wechseln
- **AND** nach dem Wechsel werden alle Datenabfragen auf die ausgewählte Organisation begrenzt
- **AND** Row-Level-Security-Policies erzwingen diese Begrenzung

#### Scenario: Cross-organization data isolation

- **WHEN** Benutzer X (Mitglied in Org A) eine Anfrage stellt
- **THEN** gibt das System KEINE Daten aus Org B oder C zurück
- **AND** selbst bei direkter Datenbankabfrage mit manuellem SQL verhindern RLS-Policies den Zugriff

### Requirement: Audit Logging for IAM Events

Das System MUST alle sicherheitsrelevanten IAM-Ereignisse unveränderbar protokollieren, um Compliance- und Analyseanforderungen zu erfüllen.

#### Scenario: Login attempt logged

- **WHEN** ein Benutzer sich erfolgreich anmeldet
- **THEN** wird ein Ereignis in `iam.activity_logs` mit Zeitstempel, pseudonymisierter Benutzer-ID, anonymisierter IP-Adresse (letztes Oktett entfernt) und User-Agent-Kategorie gespeichert
- **AND** der Log-Eintrag KANN nach Erstellung nicht verändert oder gelöscht werden
- **AND** Klartext-PII (E-Mail, vollständige IP) wird NICHT im Audit-Log gespeichert

#### Scenario: Account creation triggered by first login

- **WHEN** ein Benutzer sich erstmals über ein neues Keycloak-Konto anmeldet
- **THEN** wird ein neuer Account-Datensatz in `iam.accounts` angelegt
- **AND** das Erstellungsereignis wird mit der Keycloak-ID als Verknüpfung protokolliert

### Requirement: Server-Runtime-Logger for IAM Server Modules

Das System MUST den Server-Runtime-Logger (`createSdkLogger` aus `@sva/server-runtime`) für alle operativen Logs in IAM-Servermodulen verwenden und tokenhaltige oder personenbeziehbare Werte minimieren.

#### Scenario: Structured logging with mandatory fields

- **WHEN** ein IAM-Servermodul einen Log-Eintrag erzeugt
- **THEN** enthaelt der Eintrag mindestens: `workspace_id` (= `instanceId`), `component` (z. B. `iam-auth`), `environment`, `level`
- **AND** PII-Redaktion wird automatisch durch den Server-Runtime-Logger angewendet
- **AND** es erscheinen keine Klartext-Tokens, tokenhaltigen Redirect-URLs, Session-IDs oder E-Mail-Adressen in operativen Logs

### Requirement: Browser diagnostics use safe structured logging in development

Das System MUST für produktiven Browser-App-Code bevorzugt eine browser-taugliche Logger-API statt rohem `console.*` verwenden, wenn operative IAM-Diagnostik erzeugt wird.

#### Scenario: IAM browser api errors use the browser logger

- **WHEN** produktiver Browser-App-Code einen IAM-API-Fehler im Development diagnostisch protokolliert
- **THEN** nutzt dieser Code den Browser-Logger
- **AND** der Logeintrag enthält `request_id`, `status` und `code`
- **AND** nur explizit erlaubte sichere Diagnosedetails werden geloggt

#### Scenario: Development-only browser capture may still hook console

- **WHEN** die Browser-Development-Log-Capture globale Browser-Events oder Third-Party-Console-Ausgaben mitschneidet
- **THEN** darf dieser Infrastrukturpfad weiterhin `console.*` hooken
- **AND** die dabei gespeicherten Einträge nutzen dieselben Redaction-Regeln wie der Browser-Logger

#### Scenario: Auth-Recovery-Trail uses safe local diagnostics

- **WHEN** ein Auth-Recovery- oder Session-Expired-Vorfall im Browser auftritt
- **THEN** darf der Browser in Development- oder Diagnosemodi einen lokalen Ringpuffer mit den letzten Auth-Ereignissen führen
- **AND** jeder Eintrag enthält nur sichere Metadaten wie `authFlowId`, `requestId`, `reason_code`, `classification` und `recovery_step`
- **AND** der Ringpuffer enthält keine Tokens und keine PII

### Requirement: Governance-Funktionen nur für berechtigte Identitäten

Das System SHALL Governance-Aktionen ausschließlich für authentifizierte und explizit berechtigte Identitäten im aktiven Instanzkontext zulassen.

#### Scenario: Unberechtigter Zugriff auf Governance-Aktion

- **WHEN** ein Benutzer ohne Governance-Berechtigung eine Workflow-Aktion ausführt
- **THEN** wird die Aktion abgewiesen
- **AND** ein Sicherheitsereignis wird protokolliert

### Requirement: Sichtbarer Identitätswechsel bei Impersonation

Das System SHALL bei aktiver Impersonation den effektiven Benutzerkontext eindeutig kennzeichnen.

#### Scenario: Anfrage während Impersonation

- **WHEN** eine Anfrage in einer aktiven Impersonation-Sitzung gestellt wird
- **THEN** enthält der Kontext sowohl Ursprung als auch impersonierte Identität
- **AND** die Anfrage bleibt auf die freigegebene Dauer und `instanceId` begrenzt

### Requirement: Self-Service für Betroffenenanfragen

Das System SHALL authentifizierten Benutzern einen Self-Service-Zugang für Betroffenenanfragen im eigenen Identitätskontext bereitstellen.

#### Scenario: Benutzer stellt eigene DSGVO-Anfrage

- **WHEN** ein authentifizierter Benutzer eine Anfrage zu Auskunft, Berichtigung oder Löschung erstellt
- **THEN** wird die Anfrage eindeutig seiner Identität zugeordnet
- **AND** der Status ist für den Benutzer nachvollziehbar einsehbar

### Requirement: Instanzgebundene Verarbeitung von Betroffenenrechten

Das System SHALL Betroffenenanfragen strikt im aktiven `instanceId`-Kontext verarbeiten.

#### Scenario: Anfrage über Instanzgrenze

- **WHEN** eine Anfrage auf Daten außerhalb der aktiven Instanz zielt
- **THEN** wird die Verarbeitung abgelehnt
- **AND** ein entsprechender Denial-Eintrag wird erzeugt

### Requirement: IAM-Datenbank-Schema (Delta-Migration)

Das bestehende IAM-Schema (`0001_iam_core.sql`) liefert bereits Multi-Tenancy (`instance_id` + RLS), PII-Verschlüsselung (`*_ciphertext`, ADR-010) und Activity-Logging. Die Delta-Migration MUST Profil-Felder und Audit-Erweiterungen ergänzen – kein Ersatz des bestehenden Schemas.

#### Scenario: Profil-Erweiterung der Accounts-Tabelle

- **WENN** die Delta-Migration ausgeführt wird
- **DANN** werden der Tabelle `iam.accounts` die Spalten `first_name_ciphertext`, `last_name_ciphertext`, `phone_ciphertext`, `position`, `department`, `avatar_url`, `preferred_language`, `timezone`, `status`, `notes` hinzugefügt
- **UND** PII-Felder verwenden das bestehende `*_ciphertext`-Muster (ADR-010)
- **UND** die bestehenden Spalten (`keycloak_subject`, `email_ciphertext`, `display_name_ciphertext`, `instance_id`) bleiben unverändert

#### Scenario: Temporale Rollen-Zuweisungen

- **WENN** die Delta-Migration ausgeführt wird
- **DANN** erhält `iam.account_roles` die Spalten `assigned_by`, `valid_from`, `valid_to`

#### Scenario: Activity-Log-Erweiterungen (Compliance)

- **WENN** ein IAM-relevantes Ereignis auftritt
- **DANN** wird ein unveränderlicher Eintrag in `iam.activity_logs` geschrieben
- **UND** der Eintrag enthält `event_type` (aus der definierten Taxonomie), `account_id` (Akteur), `subject_id` (Betroffener), `payload` (JSONB), `result` ('success'|'failure'), `request_id` und `trace_id`
- **UND** ein Immutabilitäts-Trigger verhindert `UPDATE` und `DELETE` auf `iam.activity_logs`

#### Scenario: Audit-Log-Retention

- **WENN** ein Audit-Log-Eintrag älter als 365 Tage ist
- **DANN** wird er archiviert (nicht gelöscht)
- **UND** die Aufbewahrungsfrist ist mandantenspezifisch konfigurierbar via `iam.instances.audit_retention_days` (Standard: 365 Tage)
- **UND** die DSGVO-Anonymisierung für Account-PII wird separat über `iam.instances.retention_days` gesteuert (Standard: 90 Tage)
- **UND** die Tabelle ist nach `created_at` partitioniert (monatlich) für effiziente Archivierung – wird als separater Follow-up-Change umgesetzt

### Requirement: Keycloak Admin API Integration

Das System MUST über dedizierte Service-Accounts mit der Keycloak Admin REST API kommunizieren, um Benutzer, Identitätsattribute, technische Realm-Artefakte und die ausdrücklich verbleibenden Sonderrollen im jeweiligen Platform- oder Tenant-Scope vollständig listen, bearbeiten und synchronisieren zu können. Keycloak bleibt System of Record für Identitäten, Login und technische Realm-Zugänge; tenantlokale Fachrollen und deren Permissions werden normativ im Studio-IAM-Modell verwaltet.

#### Scenario: Keycloak-first user mutation

- **WHEN** ein berechtigter Admin einen User im Studio erstellt, deaktiviert oder Identitäts-/Profilfelder ändert
- **THEN** führt das System die identitätsbezogene Mutation zuerst gegen Keycloak aus
- **AND** synchronisiert anschließend das Studio-Read-Model
- **AND** direkte fachliche Tenant-Rollen werden dabei nicht als allgemeiner Keycloak-Rollenkatalog vorausgesetzt
- **AND** bei nachgelagertem Sync-Fehler bleibt der Keycloak-Zustand sichtbar und wird als Drift gemeldet

#### Scenario: Tenant-Rollenmutation bleibt fachlich im IAM-Modell

- **WHEN** ein berechtigter Tenant-Admin eine fachliche Rolle oder deren Permissions ändert
- **THEN** führt das System die fachliche Mutation im IAM-Rollenmodell aus
- **AND** ein technischer Keycloak-Call ist nur dann erforderlich, wenn ausdrücklich eine verbleibende Sonderrolle betroffen ist

#### Scenario: Bulk-Reprovision aktualisiert Mainserver-Attribute pro Zielnutzer

- **WENN** ein berechtigter Tenant-Admin `POST /api/v1/iam/users/bulk-reprovision-mainserver` mit explizit markierten Nutzer-IDs ausführt
- **DANN** verarbeitet das System höchstens 50 eindeutige Zielnutzer
- **UND** aktualisiert pro erfolgreich verarbeitetem Zielnutzer die Mainserver-Credentials in den Keycloak-Attributen
- **UND** liefert pro nicht erfolgreich verarbeitetem Zielnutzer einen stabilen Fehlercode zurück, ohne erfolgreiche Zielnutzer zurückzurollen

### Requirement: Instanz-Registry speichert Auth-Metadaten pro Instanz

Die Instanz-Registry SHALL für jede produktive Instanz verpflichtend Realm- und Client-Metadaten für OIDC- und Keycloak-Admin-Auflösung speichern.

#### Scenario: Neue Instanz wird mit Auth-Metadaten angelegt

- **WHEN** eine Instanz über den Provisioning-Vertrag angelegt wird
- **THEN** `authRealm` und `authClientId` werden validiert und persistiert
- **AND** die Instanz wird ohne vollständige Auth-Metadaten nicht als traffic-fähig aktiviert

### Requirement: Provisioning erstellt tenant-spezifische Keycloak-Artefakte

Das Provisioning SHALL Realm- und Standard-Client-Artefakte in Keycloak für neue Instanzen anlegen und den Fortschritt idempotent protokollieren.

#### Scenario: Realm-Provisioning schlägt teilweise fehl

- **WHEN** die Realm-Erzeugung erfolgreich ist, aber die Client-Konfiguration fehlschlägt
- **THEN** der Provisioning-Run speichert den fehlgeschlagenen Step-Key und Fehlerkontext
- **AND** ein späterer Wiederholungslauf kann denselben Vorgang ohne doppelte Realm-Erzeugung fortsetzen

### Requirement: Idempotency für duplikatskritische IAM-Endpunkte

Das System MUST Idempotency für duplikatskritische Mutationen erzwingen, um doppelte Keycloak- und Datenbankoperationen bei Retries zu verhindern.

#### Scenario: Erstanfrage mit Idempotency-Key

- **WENN** ein Client `POST /api/v1/iam/users`, `POST /api/v1/iam/users/bulk-deactivate`, `POST /api/v1/iam/users/bulk-reprovision-mainserver` oder `POST /api/v1/iam/roles` mit `X-Idempotency-Key` aufruft
- **DANN** wird die Operation genau einmal ausgeführt und das Ergebnis serverseitig gespeichert
- **UND** der Key wird im Scope (`actor_account_id`, `endpoint`, `idempotency_key`) ausgewertet

#### Scenario: Retry mit identischem Payload

- **WENN** ein Client denselben Endpunkt mit demselben `X-Idempotency-Key` und identischem Payload erneut aufruft
- **DANN** liefert der Server das gespeicherte Ergebnis zurück
- **UND** es erfolgt keine zweite mutierende Operation gegen Keycloak oder IAM-DB

#### Scenario: Wiederverwendung mit abweichendem Payload

- **WENN** ein Client denselben `X-Idempotency-Key` für denselben Endpunkt mit abweichendem Payload wiederverwendet
- **DANN** antwortet der Server mit `409 Conflict`
- **UND** der Fehlercode ist `IDEMPOTENCY_KEY_REUSE`

### Requirement: Serverseitige Autorisierung, CSRF-Schutz und Eingabevalidierung

Das System MUST alle IAM-API-Endpunkte serverseitig gegen unberechtigte Zugriffe, CSRF-Angriffe und ungültige Eingaben absichern.

#### Scenario: Frontend-Guard wird umgangen

- **WENN** ein Client ohne ausreichende Rolle direkt `POST /api/v1/iam/users` oder `PATCH /api/v1/iam/users/:id` aufruft
- **DANN** lehnt der Server die Anfrage mit `403 Forbidden` ab
- **UND** die Ablehnung wird als `auth.unauthorized_access`-Event im Audit-Log protokolliert
- **UND** der `request_id`-Correlation-Header wird in den Log-Eintrag übernommen

#### Scenario: Privilege-Escalation-Schutz

- **WENN** ein Benutzer versucht, einem anderen Benutzer eine Rolle zuzuweisen, die höher als seine eigene ist
- **DANN** lehnt der Server die Anfrage mit `403 Forbidden` ab
- **WENN** ein Benutzer versucht, die `system_admin`-Rolle zuzuweisen
- **DANN** ist dies nur erlaubt, wenn der anfragende Benutzer selbst `system_admin` ist
- **WENN** versucht wird, den letzten aktiven `system_admin` zu entfernen
- **DANN** lehnt der Server die Anfrage ab (Last-Admin-Schutz)

#### Scenario: CSRF-Schutz für mutierende Endpunkte

- **WENN** ein Client einen mutierenden IAM-Endpunkt aufruft (`POST`, `PATCH`, `DELETE`)
- **DANN** MUST der Session-Cookie `SameSite=Lax` gesetzt sein
- **UND** der Request MUST einen `X-Requested-With: XMLHttpRequest`-Header enthalten
- **UND** Anfragen ohne gültigen `X-Requested-With`-Header werden mit `403 Forbidden` abgelehnt
- **UND** `SameSite=Lax` (statt `Strict`) ermöglicht die Session-Beibehaltung nach Keycloak-Redirect

#### Scenario: Rate Limiting

- **WENN** ein Client die Ratenbegrenzung überschreitet
- **DANN** antwortet der Server mit `429 Too Many Requests`
- **UND** die Limits sind: 60 req/min für Read, 10 req/min für Write, 3 req/min für Bulk-Operationen (pro User-ID, authentifiziert; Fallback auf IP für nicht-authentifizierte Requests)

#### Scenario: Ungültige Payload bei mutierenden Endpunkten

- **WENN** ein Client für IAM-Mutationsendpunkte ungültige oder unerlaubte Felder sendet
- **DANN** validiert der Server die Nutzlast gegen ein Zod-Schema
- **UND** antwortet bei Verstößen mit `400 Bad Request` (Code: `VALIDATION_ERROR`)
- **UND** es werden keine teilweisen Datenänderungen in IAM-DB oder Keycloak geschrieben

#### Scenario: Operatives Logging ohne Klartext-PII

- **WENN** IAM-Endpunkte Fehler oder Warnungen loggen
- **DANN** erfolgt das Logging ausschließlich über den Server-Runtime-Logger (`@sva/server-runtime`) mit Component-Label
- **UND** es werden keine Klartext-PII, Tokens oder Session-IDs in operativen Logs ausgegeben
- **UND** E-Mail-Adressen werden maskiert (`u***@example.com`) falls in Fehlermeldungen nötig

### Requirement: Health-Checks und Observability

Das System MUST Health-Check-Endpunkte bereitstellen, die den Zustand der IAM-Infrastruktur prüfen und eine stabile, UI-taugliche Darstellung zentraler Abhängigkeiten liefern.

#### Scenario: Readiness-Probe

- **WENN** ein Orchestrator (K8s, Docker) die Readiness prüft via `GET /health/ready`
- **DANN** prüft der Endpunkt: DB-Connection, Keycloak-Konnektivität, Redis-Session-Store
- **UND** gibt `200 OK` zurück, wenn alle Systeme erreichbar sind
- **UND** gibt `503 Service Unavailable` mit Details zurück, wenn ein System ausgefallen ist

#### Scenario: UI-taugliche Dienstübersicht für das Studio

- **WHEN** das Studio den Readiness-Endpunkt für die Shell-Anzeige abfragt
- **THEN** enthält die Antwort eine stabile Liste oder Struktur einzelner Dienste mit Namen und Status
- **AND** mindestens `database`, `redis` und `keycloak` sind einzeln auswertbar
- **AND** jeder Dienst liefert einen maschinenlesbaren Status wie `ready`, `degraded`, `not_ready` oder `unknown`
- **AND** optionale Diagnosefelder bleiben auf sichere, nicht-sensitive Werte wie `reason_code` und lokalisierbare Kurzmeldungen begrenzt

#### Scenario: Readiness-Response bleibt für UI und Betrieb korrelierbar

- **WHEN** der Readiness-Endpunkt antwortet
- **THEN** enthält die Antwort weiterhin `requestId` und Zeitstempel
- **AND** fehlgeschlagene Dienstprüfungen werden serverseitig strukturiert geloggt
- **AND** die öffentliche Response enthält keine Stacktraces, Secrets oder rohen Provider-Interna

### Requirement: Correlation-IDs und Tracing

Alle IAM-Requests MUST durchgängig nachverfolgbar sein.

#### Scenario: Request-Korrelation

- **WENN** ein IAM-API-Request eingeht
- **DANN** erhält er eine `request_id` (UUID), die in allen operativen Logs, Audit-Logs und Keycloak-API-Calls mitgeführt wird
- **UND** der OTEL Trace-Context (`W3C traceparent`) wird an Downstream-Services propagiert

### Requirement: PII-Feldklassifikation

Alle IAM-Datenfelder MUST nach PII-Stufe klassifiziert und entsprechend behandelt werden.

#### Scenario: PII-Schutz in der Datenhaltung

- **WENN** personenbezogene Daten gespeichert werden
- **DANN** werden `email`, `display_name`, `first_name`, `last_name`, `phone` als `*_ciphertext` verschlüsselt (ADR-010)
- **UND** Service-Account-Tokens werden niemals persistiert oder geloggt
- **UND** `account_id` (UUID) dient als Pseudonym in Logs und Audit-Events

### Requirement: Auditierbares und datensparsames Logging

Das System MUST für Role-Sync und Reconciliation strukturierte Logs und Audit-Events mit Korrelation bereitstellen, ohne sensible Daten zu persistieren.

#### Scenario: Korrelation in Sync-/Reconcile-Ereignissen

- **WHEN** ein Role-Sync oder Reconcile ausgeführt wird
- **THEN** enthalten Logs/Audit-Events mindestens `request_id` sowie, falls vorhanden, `trace_id` und `span_id`
- **AND** das Event-Schema enthält `operation`, `result` und optional `error_code`

#### Scenario: Fehlerdaten sind datensparsam

- **WHEN** eine Sync-/Reconcile-Operation fehlschlägt
- **THEN** werden keine Tokens, Secrets oder personenbezogenen Rohdaten in Logs/Auditdaten gespeichert
- **AND** Fehler werden über maschinenlesbare Codes statt sensibler Rohdaten abgebildet

### Requirement: Instanzgebundene Mainserver-Endpunktkonfiguration

Das System SHALL pro `instanceId` eine aktive Mainserver-Integration mit
GraphQL- und OAuth2-Endpunktkonfiguration führen.

#### Scenario: Aktive Konfiguration für eine Instanz vorhanden

- **WHEN** das System einen Mainserver-Aufruf für eine `instanceId` vorbereitet
- **THEN** lädt es die aktive Konfiguration für `provider_key = 'sva_mainserver'`
- **AND** verwendet `graphql_base_url` und `oauth_token_url` aus dieser Konfiguration

#### Scenario: Keine aktive Konfiguration für eine Instanz vorhanden

- **WHEN** für die angefragte `instanceId` keine aktive `sva_mainserver`-Konfiguration existiert
- **THEN** wird kein Downstream-Aufruf gestartet
- **AND** das System liefert einen deterministischen Integrationsfehler

### Requirement: Audit-Trail bei Mainserver-Zugriffsversuchen

Das System SHALL sicherheitsrelevante Zugriffsversuche und Fehler bei der
Mainserver-Delegation strukturiert loggen, damit Produktionsprobleme anhand
der Logs nachvollzogen werden können.

#### Scenario: Audit-Trail bei gescheitertem Mainserver-Zugriff

- **WHEN** ein Mainserver-Aufruf fehlschlägt (Credentials fehlen, Token-Abruf scheitert, Upstream nicht erreichbar)
- **THEN** wird ein strukturierter Log-Eintrag geschrieben
- **AND** der Log-Eintrag enthält `workspace_id`, `instance_id`, `error_code`, `request_id` und `trace_id`
- **AND** der Log-Eintrag enthält keine Credentials, Tokens oder personenbezogenen Daten

#### Scenario: Audit-Trail bei Zugriffsverweigerung durch fehlende Rollen

- **WHEN** ein Benutzer ohne ausreichende lokale Studio-Rolle einen Mainserver-Aufruf auslöst
- **THEN** wird der Zugriff verweigert
- **AND** ein Warn-Level-Log mit `operation`, `instance_id` und `request_id` wird geschrieben (ohne PII)

### Requirement: Resilienz bei nicht reagierendem Mainserver

Das System SHALL HTTP-Timeouts für alle Upstream-Aufrufe erzwingen, damit ein
nicht reagierender Mainserver die Studio-Instanz nicht blockiert.

#### Scenario: Timeout bei Mainserver-Aufruf

- **WHEN** ein OAuth2-Token-Abruf oder GraphQL-Aufruf nicht innerhalb des konfigurierten Timeouts antwortet
- **THEN** wird der Aufruf abgebrochen
- **AND** das System liefert einen deterministischen Fehler `network_error`
- **AND** ein strukturierter Log-Eintrag mit Timeout-Details wird geschrieben

### Requirement: SSRF-Schutz für Upstream-URLs

Das System SHALL Upstream-URLs aus der Instanzkonfiguration vor Verwendung
validieren, damit keine Server-Side-Request-Forgery möglich ist.

#### Scenario: Validierung der Upstream-URLs

- **WHEN** die Instanzkonfiguration `graphql_base_url` oder `oauth_token_url` enthält
- **THEN** werden nur URLs mit `https://`-Schema und nicht-interner Adresse akzeptiert
- **AND** URLs mit internen/lokalen Adressen oder nicht-HTTPS-Schema werden abgelehnt

### Requirement: Keycloak-Sync Debug-Logging

Das System SHALL beim Keycloak-User-Sync detaillierte Debug-Informationen für übersprungene Benutzer bereitstellen, um Multi-Tenant-Konfigurationsprobleme schnell diagnostizierbar zu machen.

#### Scenario: Einzeln übersprungene User geloggt

- **WHEN** ein Keycloak-User beim Sync übersprungen wird (kein passender Instanzkontext)
- **AND** der Debug-Log-Level aktiv ist (`logger.isLevelEnabled('debug')` als Guard)
- **THEN** erzeugt das System begrenzte oder gesampelte `debug`-Log-Einträge mit `subject_ref` (pseudonymisiert), `user_instance_id` und `expected_instance_id`

#### Scenario: Detail-Logs sind begrenzt

- **WHEN** in einem Sync-Lauf sehr viele User übersprungen werden
- **THEN** werden Detail-Logs pro Request begrenzt oder gesampelt
- **AND** die Gesamtsituation bleibt über ein Summary-Log nachvollziehbar

#### Scenario: Keine Debug-Logs bei inaktivem Level

- **WHEN** ein Keycloak-User beim Sync übersprungen wird
- **AND** der Debug-Log-Level nicht aktiv ist
- **THEN** werden keine `debug`-Log-Einträge erzeugt und keine Log-Objekte konstruiert (Performance-Schutz)

#### Scenario: Zusammenfassung der übersprungenen User

- **WHEN** der Keycloak-Sync abgeschlossen ist und User übersprungen wurden
- **THEN** erzeugt das System einen `info`-Log-Eintrag mit `skipped_count` und `sample_instance_ids` (kommaseparierter String der gefundenen instanceId-Werte, max. 5 verschiedene)
- **AND** der Eintrag enthält `request_id` und `trace_id` via `buildLogContext({ includeTraceId: true })`

#### Scenario: Keine Zusammenfassung bei null Übersprungenen

- **WHEN** der Keycloak-Sync abgeschlossen ist und keine User übersprungen wurden
- **THEN** wird kein `debug`-Log und kein `info`-Summary-Log für übersprungene User erzeugt

### Requirement: Client-seitige Fehlerberichtung

Das System SHALL client-seitige API-Fehler nur im Development-Modus strukturiert in der Browser-Konsole protokollieren, um Korrelation zwischen Client- und Server-Fehlern zu ermöglichen, ohne Produktions-Logs im Browser zu erzeugen.

#### Scenario: Fehler-Log bei API-Fehler

- **WHEN** `requestJson` im Development-Modus eine nicht-erfolgreiche API-Response erhält (HTTP 4xx/5xx mit JSON-Body)
- **THEN** erzeugt das System einen `console.error`-Eintrag mit `request_id`, `status` und `code`
- **AND** der Eintrag enthält **keinen** Response-Body, Request-Payload oder PII

#### Scenario: Kein Browser-Logging in Produktion

- **WHEN** `requestJson` in einem Produktions-Build einen API-Fehler verarbeitet
- **THEN** erzeugt das System keinen `console.error`-Eintrag
- **AND** die Korrelation erfolgt über Server-Logs und den `X-Request-Id`-Response-Header

#### Scenario: Korrelation bei Non-JSON-Response

- **WHEN** `requestJson` eine nicht-JSON-Response erhält (z. B. HTML-Fehlerseite)
- **THEN** wird `request_id` aus dem `X-Request-Id`-Response-Header extrahiert (Fallback)
- **AND** der `console.error`-Eintrag enthält `request_id` (oder `undefined` wenn Header fehlt), `status` und `code: 'non_json_response'`

#### Scenario: Kein Body-Logging

- **WHEN** `requestJson` einen Fehler loggt
- **THEN** werden weder Request-Body noch Response-Body im Log-Eintrag enthalten
- **AND** es werden keine Klartext-Tokens, Session-IDs oder E-Mail-Adressen geloggt

### Requirement: Rückwärtskompatibler IAM-v1-Fehlervertrag

Das System MUST für bereits dokumentierte stabile IAM-v1-Endpunkte den öffentlichen Fehlervertrag rückwärtskompatibel halten.

#### Scenario: Maschinenlesbarer Fehlercode bleibt stabil

- **WHEN** ein stabiler IAM-v1-Endpunkt eine Fehlerantwort liefert
- **THEN** bleibt das Feld `error` ein String-Code
- **AND** bestehende Konsumenten müssen ihre Parser nicht auf ein Objekt unter `error` umstellen

#### Scenario: Öffentliche Diagnoseinformation bleibt additiv

- **WHEN** zusätzlich ein Feld `message` in einer IAM-v1-Fehlerantwort vorhanden ist
- **THEN** ist dieses Feld additiv und optional
- **AND** es ist nicht für Client-Logik bestimmt
- **AND** es enthält keine rohen Exception-Texte, Stack-Fragmente oder Provider-Interna

#### Scenario: Request-ID-Header ist für Support-Korrelation verfügbar

- **WHEN** ein stabiler IAM-v1-Endpunkt eine Response erzeugt, auch bei Fehlern oder Non-JSON-Fallbacks
- **THEN** enthält die Response best-effort den Header `X-Request-Id`
- **AND** Clients und Support-Tools können damit Browser-, Netzwerk- und Server-Sicht korrelieren

### Requirement: Automatisierter Basis-IAM-Abnahmenachweis

Das System MUST für den Basis-IAM-Umfang einen reproduzierbaren Abnahmenachweis in der vereinbarten Testumgebung bereitstellen.

#### Scenario: Readiness-Gate bestätigt alle Basisabhängigkeiten

- **WHEN** der Abnahme-Flow für Paket 1 ausgeführt wird
- **THEN** bestätigt das Readiness-Gate die Betriebsbereitschaft von Keycloak, Datenbank und Redis
- **AND** ein fehlender Bestandteil blockiert die Abnahme deterministisch mit einem dokumentierten Fehlerbild

#### Scenario: OIDC-Smoke prüft Login und Claims-Vertrag

- **WHEN** der Paket-1-Abnahmeflow einen Test-Login ausführt
- **THEN** wird ein erfolgreicher OIDC-Login gegen den dedizierten Test-Realm nachgewiesen
- **AND** der resultierende Benutzerkontext enthält mindestens `sub`, `instanceId` und die erwarteten Rollen-Claims
- **AND** das Ergebnis wird als versionierter Abnahmebericht dokumentiert

### Requirement: Abgesicherte Login-zu-Account-Synchronisierung

Das System MUST im Abnahmepfad nachweisen, dass ein erfolgreicher Login deterministisch zum passenden IAM-Account-Kontext führt.

#### Scenario: Erst-Login erzeugt oder verknüpft IAM-Account

- **WHEN** ein Test-Benutzer sich in der Paket-1-/2-Testumgebung erstmals anmeldet
- **THEN** wird ein passender `iam.accounts`-Datensatz erzeugt oder wiederverwendet
- **AND** die Verknüpfung zur Keycloak-Identity ist nachweisbar korrekt

#### Scenario: Wiederholter Login bleibt idempotent

- **WHEN** derselbe Test-Benutzer den Login erneut durchläuft
- **THEN** entstehen keine doppelten Account-Datensätze
- **AND** der bestehende Account-Kontext bleibt stabil

### Requirement: Nicht-sensitive Diagnosefelder für IAM-Hotspots

Das System MUST für stabile IAM-v1-Hotspots strukturierte, nicht-sensitive Diagnosefelder bereitstellen, damit fachliche Ursachen ohne Provider- oder Secret-Leakage erkennbar werden.

#### Scenario: Fehlender Actor-Account wird explizit diagnostiziert

- **WHEN** ein IAM-Endpunkt wie `/api/v1/iam/me/context` oder `/api/v1/iam/users` den Actor im aktiven Instanzkontext nicht auflösen kann
- **THEN** bleibt der öffentliche Fehlercode stabil (`forbidden` oder `database_unavailable`)
- **AND** die Antwort enthält additive `details.reason_code`-Werte wie `missing_actor_account` oder `missing_instance_membership`
- **AND** die Antwort enthält keine rohen SQL-, Token- oder Provider-Interna

#### Scenario: Schema-Drift wird deterministisch gemeldet

- **WHEN** ein kritischer IAM-Schema-Bestandteil wie `iam.account_groups`, `iam.groups`, `idx_accounts_kc_subject_instance` oder eine RLS-Policy fehlt
- **THEN** melden `/health/ready`, `env:doctor:*` und betroffene IAM-Hotspots eine maschinenlesbare Ursache wie `schema_drift`, `missing_table` oder `missing_column`
- **AND** optionale Hinweise wie `schema_object` und `expected_migration` bleiben nicht-sensitiv

### Requirement: Kritischer IAM-Schema-Guard

Das System MUST vor Acceptance-Smoke und nach Migrationen den kritischen IAM-Sollstand validieren.

#### Scenario: Migration validiert den Sollstand

- **WHEN** `Promote` oder ein ausdrücklich genehmigtes Incident-Recovery über `env:migrate:studio` erfolgreich alle SQL-Dateien angewendet hat
- **THEN** validiert ein Schema-Guard kritische Tabellen, Spalten, Indizes und RLS-Policies
- **AND** der Befehl endet nicht erfolgreich, solange kritische Drift verbleibt

#### Scenario: Smoke erkennt Drift vor Fachfehlern

- **WHEN** `env:smoke:<profil>` oder `env:doctor:<profil>` gegen einen Drift-Zustand ausgeführt wird
- **THEN** wird die Drift als eigener Fehler gemeldet
- **AND** die Betriebsanalyse muss nicht erst über zufällige `500`- oder `403`-Antworten auf indirekten Fachpfaden erfolgen

### Requirement: Profil-Sync getrennt vom Session-Kern

Das System SHALL Profilattribute wie Name und E-Mail getrennt vom Session- und Autorisierungskern verarbeiten.

#### Scenario: Profilanzeige ueber dedizierten Profilpfad

- **WHEN** die App Profildaten fuer Anzeige oder Bearbeitung benoetigt
- **THEN** laedt sie diese ueber dedizierte Profil-Endpunkte oder Sync-Flows
- **AND** die Session bleibt auf Auth-Kernfelder begrenzt
- **AND** Profil-PII wird nicht als Nebenprodukt des Login-Flows in operative Logs oder generische Session-Nutzlasten gezogen

#### Scenario: Synchronisation mit Keycloak bleibt moeglich

- **WHEN** Studio Name oder E-Mail mit Keycloak synchron halten muss
- **THEN** erfolgt dies ueber dedizierte Profil-/Sync-Operationen
- **AND** die verschluesselte Persistenz in `iam.accounts` bleibt erhalten
- **AND** die Synchronisation haengt nicht davon ab, dass Name oder E-Mail im Session-Kern enthalten sind

### Requirement: Erzwungener Re-Login pro Benutzer

Das System SHALL einen deterministischen Forced-Reauth-Mechanismus pro Benutzer bereitstellen.

#### Scenario: App-only Forced Reauth

- **WHEN** das System `forceReauthUser({ userId, mode: 'app_only' })` ausführt
- **THEN** werden alle bekannten Studio-Sessions dieses Benutzers ungültig
- **AND** neue Requests mit alten Sessions schlagen fehl
- **AND** eine weiterhin aktive Keycloak-SSO-Session bleibt unberührt

#### Scenario: Forced Reauth inklusive IdP-Logout

- **WHEN** das System `forceReauthUser({ userId, mode: 'app_and_idp' })` ausführt
- **THEN** werden alle bekannten Studio-Sessions des Benutzers ungültig
- **AND** aktive Keycloak-User-Sessions werden zusätzlich per Admin-API beendet
- **AND** ein nachfolgender Login erfordert eine echte Re-Authentifizierung

### Requirement: Versionierte Session-Gültigkeit

Das System SHALL Session-Version und benutzerbezogene Reauth-Marker gemeinsam auswerten.

#### Scenario: Session-Version ist veraltet

- **WHEN** eine Session eine niedrigere `sessionVersion` als die aktuelle `minimumSessionVersion` des Benutzers trägt
- **THEN** behandelt das System die Session als ungültig
- **AND** `/auth/me` oder geschützte Requests liefern kein erfolgreiches Session-Ergebnis mehr

#### Scenario: Forced-Reauth-Zeitpunkt überholt Session

- **WHEN** `forcedReauthAt` nach der Ausstellung einer Session gesetzt wurde
- **THEN** wird die ältere Session bei der nächsten Auflösung verworfen
- **AND** ein Re-Login ist erforderlich

### Requirement: Persistentes fachliches Rechtstext-Modell

Das System SHALL Rechtstext-Versionen serverseitig als fachliche Inhalte mit UUID, Name, Versionsnummer, Sprache, HTML-Inhalt, Status sowie Erstellungs-, Änderungs- und Veröffentlichungsdatum persistieren.

#### Scenario: Rechtstext serverseitig erstellen

- **WHEN** ein berechtigter Administrator eine neue Rechtstext-Version anlegt
- **THEN** vergibt das System eine UUID automatisch
- **AND** speichert Name, Versionsnummer, Sprache, HTML-Inhalt, Status und Zeitstempel serverseitig

#### Scenario: Rechtstext serverseitig aktualisieren

- **WHEN** ein berechtigter Administrator eine bestehende Rechtstext-Version bearbeitet
- **THEN** persistiert das System die geänderten Fachfelder serverseitig
- **AND** aktualisiert das Änderungsdatum

#### Scenario: Statusmodell wird fachlich validiert

- **WHEN** eine Rechtstext-Version erstellt oder aktualisiert wird
- **THEN** akzeptiert das System nur die Statuswerte `draft`, `valid` oder `archived`
- **AND** lehnt ungültige Statuswerte mit einem Validierungsfehler ab

#### Scenario: Gültige Rechtstexte verlangen Veröffentlichungsdatum

- **WHEN** eine Rechtstext-Version mit Status `valid` gespeichert wird
- **THEN** verlangt das System ein Veröffentlichungsdatum
- **AND** speichert den Datensatz nicht ohne diese Angabe

### Requirement: Readiness-Nachweis für Redis-gestützte Autorisierung

Das System MUST die Betriebsbereitschaft der Redis-gestützten Autorisierungsstrecke explizit nachweisen.

#### Scenario: Readiness-Gate prüft Redis-Authorize-Pfad

- **WHEN** der System-Readiness-Check (`GET /health/ready`) ausgeführt wird
- **THEN** bestätigt er die Erreichbarkeit und Nutzbarkeit von Redis für den Permission-Snapshot-Pfad
- **AND** die Response enthält das Feld `cache_status: "empty" | "warming" | "ready"` für den Redis-Snapshot-Pfad
- **AND** ein Fehler im Redis-Authorize-Pfad macht den Readiness-Status `degraded` (Redis-Latenz > 50 ms ODER Recompute-Rate > 20/min) oder `failed` (Connection refused nach 3 Retries) sichtbar

#### Scenario: Redis-Warm-up nach Neustart

- **WHEN** Redis nach einem Neustart gestartet wird
- **THEN** loggt das System den Cache-Cold-Start-Zustand mit `cache_cold_start: true`
- **AND** der erste erfolgreiche Snapshot-Write nach dem Start wird als Betriebsereignis protokolliert
- **AND** der Readiness-Endpoint gibt `cache_status: "warming"` zurück bis die Rate der erfolgreichen Snapshots einen stabilen Zustand anzeigt

#### Scenario: Autorisierung bleibt bei Cache-Störung fail-closed

- **WHEN** Redis oder der Snapshot-Recompute in einem Autorisierungspfad ausfällt
- **THEN** gewährt das System keinen stillschweigenden Zugriff (HTTP 503)
- **AND** ein abgelaufener Snapshot darf nach TTL-Ablauf **nicht** als Notfall-Fallback verwendet werden
- **AND** der Fehlerzustand ist über strukturierte Logs und Betriebsmetriken nachvollziehbar

### Requirement: Server-seitiges Enforcement der Rechtstext-Akzeptanz

Das System MUST die Rechtstext-Akzeptanz-Prüfung server-seitig in einer TanStack Start Middleware durchführen, bevor jede geschützte Ressource ausgeliefert oder verarbeitet wird.

#### Scenario: Pflichttext- und Versionslogik wird vor Freigabe ausgewertet

- **WHEN** ein Benutzer eine authentifizierte Session aufbaut oder mit bestehender Session erstmals eine geschützte Route oder API anfragt
- **THEN** bestimmt das System vor jeder fachlichen Freigabe alle für die aktive `instanceId` geltenden Pflicht-Rechtstexte und deren aktuelle Pflichtversionen
- **AND** jede fehlende Akzeptanz der aktuellen Pflichtversion gilt als blockierend, auch wenn ältere Versionen desselben Rechtstexts akzeptiert wurden
- **AND** optionale oder nicht mehr aktuelle Rechtstexte blockieren den Zugriff nicht

#### Scenario: Server-Middleware blockiert direkten API-Aufruf ohne Akzeptanz

- **WHEN** ein authentifizierter Benutzer mit offener Pflichtakzeptanz eine geschützte API-Route direkt aufruft (ohne Frontend-Interstitial)
- **THEN** antwortet das System mit HTTP 403 und einem strukturierten Fehlercode (`legal_acceptance_required`)
- **AND** kein fachlicher Inhalt wird ausgeliefert
- **AND** der Fehlerzustand ist über einen maschinenlesbaren Error-Code adressierbar

#### Scenario: Offene Pflichtversion blockiert fachlichen Zugriff

- **WHEN** ein authentifizierter Benutzer eine aktuelle Pflichtversion eines Rechtstexts noch nicht akzeptiert hat
- **THEN** erhält er keinen fachlichen Zugriff auf geschützte Anwendungspfade
- **AND** das System leitet ihn in einen dedizierten Akzeptanzflow

#### Scenario: Akzeptanz hebt die Sperre auf

- **WHEN** der Benutzer die geforderte Rechtstext-Version erfolgreich akzeptiert
- **THEN** wird die Akzeptanz revisionssicher gespeichert
- **AND** der Benutzer erhält anschließend Zugriff auf die ursprünglich angeforderte geschützte Anwendung (Deep-Link-Preservation via Session-State)

### Requirement: Guard- und Session-Verhalten für blockierte Benutzer

Das System MUST für Benutzer mit offener Pflichtakzeptanz einen konsistent blockierten Session-Zustand führen, bis eine gültige Entscheidung vorliegt.

#### Scenario: Blockierte Session darf nur den Akzeptanzpfad nutzen

- **WHEN** eine Session als `legal_acceptance_pending` markiert ist
- **THEN** darf dieselbe Session ausschließlich Login-bezogene Endpunkte, den Akzeptanzstatus und die Akzeptanz- oder Logout-Aktion ausführen
- **AND** alle anderen geschützten Anfragen enden mit HTTP 403 und dem Fehlercode `legal_acceptance_required`

#### Scenario: Ablehnung oder Abbruch beendet die blockierte Session

- **WHEN** der Benutzer den Pflichttext explizit ablehnt oder der Server einen irreparablen Konflikt zwischen Session-Zustand und Pflichtversion feststellt
- **THEN** wird die Session beendet
- **AND** nachfolgende Zugriffe erfordern einen erneuten Login
- **AND** es bleibt keine teilfreigeschaltete Session bestehen

### Requirement: Zugriffsgates und Deep-Link-Verhalten für Rechtstext-Sichten

Das System MUST den Rechtstext-Akzeptanzpfad als einzig zulässigen Deep-Link für blockierte Benutzer behandeln und alle übrigen geschützten Ziele server- und client-seitig konsistent sperren.

#### Scenario: Deep-Link auf geschützte Fachroute wird abgefangen

- **WHEN** ein Benutzer mit offener Pflichtakzeptanz direkt eine geschützte Fachroute oder Admin-Route per URL aufruft
- **THEN** wird das eigentliche Ziel nicht ausgeliefert
- **AND** das System speichert die Zielroute als Fortsetzungsziel in der Session
- **AND** der Benutzer wird in den Akzeptanzflow geleitet

#### Scenario: Rechtstext-Sicht ist ohne blockierenden Status nicht dauerhaft erreichbar

- **WHEN** ein Benutzer ohne offene Pflichtakzeptanz die Akzeptanzroute direkt aufruft
- **THEN** wird kein künstlicher Blockierzustand erzeugt
- **AND** das System leitet den Benutzer auf die reguläre Zielroute oder den fachlichen Standardzielpfad zurück

### Requirement: Fail-Closed bei unklarem Pflichttextstatus

Das System MUST bei unklarem oder fehlerhaftem Pflichttextstatus keinen stillschweigenden fachlichen Zugriff gewähren.

#### Scenario: Pflichttextstatus kann nicht bestimmt werden (DB-Timeout, unvollständige Antwort)

- **WHEN** das System beim Login den Status erforderlicher Rechtstexte nicht vollständig bestimmen kann (z. B. DB-Timeout, fehlende Versionsdaten, partiell unbekannte Kategorien)
- **THEN** blockiert das System den fachlichen Zugriff — jede nicht abschließend geprüfte Pflichtkategorie gilt als ausstehend
- **AND** der Benutzer erhält einen klaren Fehlerzustand mit lokalisiertem Hinweistext (`t('legalTexts.acceptance.errors.statusUnknown')`) und der Möglichkeit, die Seite neu zu laden
- **AND** der HTTP-Statuscode der Middleware-Antwort ist 503 bei technischen Fehlern, 403 bei bekannt ausstehender Akzeptanz

### Requirement: Test- und Berichtsnachweise für Enforcement und Export

Das System SHALL für Paket 5 verbindliche Nachweisartefakte definieren, damit Angebotsabnahme und technische Abnahme dieselben Rechtstext-Belege referenzieren.

#### Scenario: Enforcement-Nachweis ist normiert

- **WHEN** der blockierende Akzeptanzflow abgenommen wird
- **THEN** existiert mindestens ein versionierter Nachweis mit Screenshot oder Screenrecord des Interstitials, ein Testprotokoll für Deep-Link-Blockierung und ein Testfall für server-seitiges HTTP-403-Enforcement
- **AND** die Artefakte liegen unter `docs/reports/` oder einem dort referenzierten PR-/Staging-Unterordner

#### Scenario: Export-Nachweis ist normiert

- **WHEN** die Nachweis- und Exportfunktion abgenommen wird
- **THEN** existiert mindestens ein versioniertes Export-Testprotokoll für JSON und CSV, ein Negativtest ohne `legal-consents:export` sowie ein Konsistenzabgleich gegen die Auditspur
- **AND** alle Artefakte referenzieren dieselbe Pflichtversions- und Filterkonstellation

### Requirement: Mandanten- und Plattform-Scope werden getrennt modelliert

Das System MUST Tenant-Instanzen und den globalen Root-Host als getrennte fachliche Runtime-Scopes modellieren.

#### Scenario: Tenant-Request verwendet Instanz-Scope

- **WHEN** ein Request ueber eine Tenant-Subdomain eingeht
- **THEN** arbeitet der Runtime-Kontext mit `scope_kind=instance`
- **AND** `instanceId` verweist auf einen Eintrag in `iam.instances`

#### Scenario: Root-Host verwendet Plattform-Scope

- **WHEN** ein Request ueber den Root-Host der Plattform eingeht
- **THEN** arbeitet der Runtime-Kontext mit `scope_kind=platform`
- **AND** `instanceId` bleibt leer
- **AND** der Plattform-Scope wird nicht durch eine Pseudo-Instanz in `iam.instances` modelliert

### Requirement: Instanzdetails enthalten Keycloak-Control-Plane-Zustand

Das System SHALL im Instanzdetail den relevanten Keycloak-Control-Plane-Zustand einer Instanz ohne Offenlegung von Secrets bereitstellen.

#### Scenario: Instanzdetail zeigt Secret nur als Konfigurationszustand

- **WHEN** ein Plattform-Admin das Detail einer Instanz laedt
- **THEN** enthaelt die Antwort nur ein Flag, ob ein Tenant-Client-Secret konfiguriert ist
- **AND** niemals den Secret-Klartext

#### Scenario: Instanzdetail zeigt Keycloak-Readiness

- **WHEN** ein Plattform-Admin den Keycloak-Status einer Instanz abfragt
- **THEN** enthaelt die Antwort Informationen zu Realm, Client, Mapper, Redirect-/Logout-Drift und Tenant-Admin-Rollen

#### Scenario: Instanzdetail zeigt Preflight, Plan und Provisioning-Runs

- **WHEN** ein Plattform-Admin das Detail einer Instanz laedt
- **THEN** enthaelt die Antwort zusaetzlich den aktuellen Preflight, den aktuellen Plan und die bekannten Provisioning-Runs
- **AND** jeder Run enthaelt Modus, Intent, Gesamtstatus, Drift-Zusammenfassung und Schrittprotokoll

### Requirement: Tenant-spezifische Client-Secrets bleiben write-only

Das System SHALL tenant-spezifische OIDC-Client-Secrets write-only behandeln.

#### Scenario: Update ohne neues Secret behaelt bestehendes Secret

- **WHEN** eine Instanz aktualisiert wird ohne neues Client-Secret
- **THEN** bleibt das bestehende Secret unveraendert gespeichert

#### Scenario: Reconcile nutzt das gespeicherte Secret

- **WHEN** ein Keycloak-Provisioning ausgefuehrt wird
- **THEN** verwendet er das verschluesselt gespeicherte tenant-spezifische Client-Secret fuer den Ziel-Client

### Requirement: Keycloak-Provisioning folgt einem expliziten Ablauf

Das System SHALL Keycloak-Provisioning als expliziten Ablauf aus Preflight, Plan, Ausfuehrung und persistiertem Protokoll modellieren.

#### Scenario: Blockierter Preflight verhindert Provisioning

- **WHEN** ein Preflight den Status `blocked` liefert
- **THEN** wird kein Keycloak-Mutationslauf ausgefuehrt
- **AND** der erzeugte Run bleibt als fehlgeschlagener oder blockierter Vorgang nachvollziehbar

#### Scenario: Getrennte Aktionen fuer Speichern und Ausfuehren

- **WHEN** ein Plattform-Admin Instanzdaten aktualisiert
- **THEN** schreibt die Operation nur Registry-Daten
- **AND** eine Keycloak-Mutation erfolgt erst durch einen separaten Execute-Aufruf

### Requirement: Öffentlicher Runtime-Diagnostikvertrag für IAM

Das System SHALL Auth-, IAM- und Provisioning-nahe Laufzeitfehler über einen kompatiblen öffentlichen Diagnosevertrag mit stabilem Fehlercode, Fehlerklasse, handlungsleitendem Status, empfohlener nächster Handlung, `requestId` und allowlist-basierten Safe-Details ausgeben.

#### Scenario: Diagnosevertrag bleibt kompatibel und unterscheidbar

- **WHEN** ein Client einen IAM-nahen Laufzeitfehler erhält
- **THEN** bleibt ein stabiler Fehlercode für bestehende Integrationen erhalten
- **AND** ergänzt der Vertrag mindestens `classification`, `status`, `recommendedAction`, `requestId` und `safeDetails`
- **AND** können Clients Session-, Actor-, Keycloak-, Schema- und Registry-/Provisioning-Fehler fachlich unterscheiden

### Requirement: End-to-End-IAM-Fehlertaxonomie und Diagnosevertrag

Das System SHALL für den IAM-Laufzeitpfad eine konsistente, schichtübergreifende Fehlertaxonomie und einen sicheren Diagnosevertrag bereitstellen, damit Auth-, Session-, Keycloak-, Registry- und Datenfehler technisch unterscheidbar und operativ bearbeitbar bleiben.

#### Scenario: Fehlerklasse ist über Schichtgrenzen konsistent

- **WHEN** ein IAM-Fehler im Pfad Host-Auflösung, Auth-Konfiguration, OIDC, Session, Actor-Auflösung, Keycloak-Integration oder IAM-Datenhaltung entsteht
- **THEN** ordnet das System den Fehler einer stabilen Fehlerklasse zu
- **AND** Response, Logging und interne Diagnose verwenden dieselbe fachliche Fehlerklasse
- **AND** unterschiedliche Ursachen werden nicht ausschließlich als generisches `unauthorized` oder `internal_error` sichtbar

#### Scenario: Sichere Diagnosedetails bleiben allowlist-basiert

- **WHEN** das System technische Zusatzinformationen für UI oder Betrieb ausgibt
- **THEN** werden nur vorab definierte sichere Diagnosedetails wie `reason_code`, `dependency`, `actor_resolution`, `schema_object`, `expected_migration` oder gleichwertige allowlist-basierte Felder ausgegeben
- **AND** Tokens, Secrets, Session-IDs, Stacktraces und nicht freigegebene Rohdaten bleiben verborgen

#### Scenario: Recovery-Pfade bleiben diagnostisch nachvollziehbar

- **WHEN** das System einen Silent-Recovery-, Session-Hydration-, JIT-Provisioning- oder sonstigen Recovery-Pfad ausführt
- **THEN** ist dieser Pfad über korrelierbare Diagnoseinformationen und Request-Kontext nachvollziehbar
- **AND** der ursprüngliche Fehlertyp bleibt für Analyse und Folgeentscheidungen unterscheidbar

#### Scenario: Öffentlicher Diagnosevertrag verwendet stabile Kernfelder

- **WHEN** ein IAM-Fehler UI- oder API-seitig als diagnosefähiger Fehler ausgegeben wird
- **THEN** enthält der öffentliche Vertrag mindestens einen stabilen Fehlercode, eine Fehlerklasse, `requestId`, allowlist-basierte `safeDetails`, einen handlungsleitenden Status und eine empfohlene nächste Handlung
- **AND** diese Felder bleiben über Auth-, IAM- und Provisioning-nahe Laufzeitpfade semantisch kompatibel

### Requirement: Tenant-spezifische Session-Hydration verwendet den Auth-Scope

Das System MUST fuer tenant-spezifische Requests den Instanzkontext aus dem bereits verifizierten Auth-Scope ableiten und denselben Wert in Session-, Audit- und IAM-Pfaden konsistent weiterfuehren.

#### Scenario: Callback schreibt tenant-spezifische instanceId aus dem Auth-Scope in die Session

- **WHEN** ein Benutzer sich auf einer Tenant-Subdomain erfolgreich ueber den zugeordneten Tenant-Realm authentifiziert
- **THEN** schreibt das System die zu diesem Login-Flow aufgeloeste `instanceId` aus Host, Registry und Realm in die Session
- **AND** dieselbe `instanceId` wird fuer Logging, Audit, JIT-Provisioning und nachgelagerte IAM-Aufloesung verwendet
- **AND** das System fuehrt dafuer keinen zweiten benutzerbezogenen Login-Gate-Abgleich gegen einen optionalen OIDC-Claim `instanceId` aus

#### Scenario: Tenant-spezifische Session bleibt fail-closed bei echtem Scope-Fehler

- **WHEN** Host, Registry oder Realm fuer einen tenant-spezifischen Request nicht eindeutig oder nicht aktiv aufgeloest werden koennen
- **THEN** wird keine Session aufgebaut oder fortgesetzt
- **AND** das System antwortet fail-closed mit einer klar klassifizierten Fehlermeldung
- **AND** der Nutzer landet nicht stillschweigend in einem anonymen oder tenant-losen Zustand

#### Scenario: Tenant-spezifischer Claim-Konflikt wird abgelehnt

- **WHEN** ein Benutzer sich auf einer Tenant-Subdomain erfolgreich im zugeordneten Realm authentifiziert
- **AND** das Token enthaelt einen `instanceId`-Claim fuer eine andere Instanz
- **THEN** erstellt das System keine Session
- **AND** klassifiziert den Fehler als `tenant_scope_conflict`
- **AND** fuehrt keinen Fallback auf Plattform- oder claim-basierten Tenant-Scope aus

### Requirement: IAM Runtime Diagnostics

Der IAM-Diagnosekern SHALL öffentliche Fehlerklassifikationen, handlungsleitende Statuswerte, empfohlene Aktionen und allowlist-basierte sichere Details zentral in `@sva/core` definieren.

#### Scenario: Auth-Konfigurationsfehler wird klassifiziert

- **WHEN** ein IAM-naher Fehler einen Auth-Konfigurations- oder Auth-Auflösungsgrund meldet
- **THEN** klassifiziert der Diagnosekern den Fehler als `auth_resolution`
- **AND** überträgt nur freigegebene Details wie `reason_code` und `requestId`

#### Scenario: OIDC-Exchange-Fehler wird klassifiziert

- **WHEN** ein Login-, Discovery-, Token-Refresh- oder Token-Exchange-Fehler einen OIDC-Grund meldet
- **THEN** klassifiziert der Diagnosekern den Fehler als `oidc_discovery_or_exchange`
- **AND** empfiehlt eine erneute Anmeldung oder technische Prüfung passend zur Fehlerklasse

#### Scenario: Legacy-Workaround bleibt sichtbar

- **WHEN** ein Recovery- oder Fallback-Pfad einen Legacy- oder Workaround-Grund meldet
- **THEN** klassifiziert der Diagnosekern den Fehler als `legacy_workaround_or_regression`
- **AND** markiert den Zustand nicht als vollständig gesund

### Requirement: IAM Account Management Scope Resolution

IAM Account Management SHALL resolve each authenticated IAM-v1 request as either `platform` or `instance` scope before reading or mutating users, roles, permissions, or sync state. The platform scope MUST be backed by the Root-Realm with `instance_registry_admin` as the only relevant platform role. The instance scope MUST be backed by the Tenant-Realm with tenantlokale Rollen und Permissions.

#### Scenario: Root-host user list uses platform scope

- **WHEN** an authenticated platform admin without `instanceId` calls `GET /api/v1/iam/users`
- **THEN** the system returns platform users from the platform identity provider
- **AND** it projects only platform-relevant roles such as `instance_registry_admin`
- **AND** it does not require or synthesize a tenant `instanceId`

#### Scenario: Tenant user list remains instance-scoped

- **WHEN** an authenticated tenant admin with `instanceId` calls `GET /api/v1/iam/users`
- **THEN** the system uses the existing tenant IAM read model for that `instanceId`
- **AND** it ignores platform-role information from the Root-Realm

### Requirement: Keycloak User Synchronization Scope

The system SHALL run Keycloak user synchronization as a reconciliation flow that explains differences between Keycloak and Studio instead of hiding unmapped or partially failed objects. The synchronization scope focuses on identities, scope resolution, technical realm access markers, and explicitly managed Sonderrollen rather than treating arbitrary Keycloak role catalogs as the normative source of tenant authorization.

#### Scenario: Sync reports legacy role drift without reintroducing it

- **WHEN** ein User-Sync Keycloak-Rollen findet, die außerhalb des normativen Sonderrollenschnitts liegen
- **THEN** enthält der Sync-Report diese Rollen als Legacy-, Interop- oder Driftbefund
- **AND** das System projiziert sie nicht automatisch als kanonische tenantlokale Fachrollen

#### Scenario: Partial failure remains actionable

- **WHEN** ein Sync mit `partial_failure` endet
- **THEN** enthält der Report objektbezogene Ursachen wie `missing_instance_attribute`, `forbidden_role_mapping`, `read_only_federated_field` oder `idp_forbidden`
- **AND** Admins können daraus Reconcile- oder Runbook-Aktionen ableiten

#### Scenario: Fehlende Profilfelder werden deterministisch repariert

- **GIVEN** ein Keycloak-User gehört zum tenantlokalen Importpfad einer aufgelösten Instanz
- **WHEN** E-Mail, Vorname oder Nachname im Quellprofil fehlt oder nur aus Leerzeichen besteht
- **THEN** verwendet das System pro Feld zuerst einen vorhandenen Quellwert und danach den ausschließlich über dieselbe Instanz und dasselbe Subject geladenen lokalen Seed
- **AND** verwendet es nur für eine weiterhin fehlende E-Mail zuletzt einen syntaktisch gültigen Username
- **AND** mutiert es ausschließlich das exakte Keycloak-Subject über den bereits aufgelösten tenantlokalen Provider
- **AND** führt ein weiterhin unvollständiges Profil ohne IAM-Persistenz in die manuelle Prüfung

#### Scenario: Vollständiges Quellprofil bleibt vorrangig

- **GIVEN** Quellprofil und lokaler Seed enthalten widersprüchliche vollständige Profilwerte
- **WHEN** der tenantlokale Import den User verarbeitet
- **THEN** bleiben die Quellwerte unverändert vorrangig
- **AND** das System führt keine Profilreparatur-Mutation aus

### Requirement: Tenant-IAM-Betriebsstatus pro Instanz

Das System MUST für die Instanz-Detailansicht einen aggregierten Tenant-IAM-Betriebsstatus bereitstellen, der Konfiguration, tenantlokale Admin-Rechte und Reconcile-Zustand getrennt beschreibt.

#### Scenario: Instanzdetail liefert getrennte Tenant-IAM-Achsen

- **WHEN** ein berechtigter Operator die Detaildaten einer Instanz lädt
- **THEN** enthält die Antwort einen `tenantIamStatus`
- **AND** weist dieser mindestens die Teilachsen `configuration`, `access`, `reconcile` und `overall` aus
- **AND** bleiben strukturelle Provisioning-Befunde von operativen Rechte- oder Reconcile-Befunden getrennt
- **AND** enthält jede Achse mindestens `status`, `summary`, `source` sowie optional `checkedAt`, `errorCode` und `requestId`
- **AND** ist `overall` aus den drei Fachachsen abgeleitet und keine eigenständige vierte Diagnosequelle

#### Scenario: Tenant-IAM-Status bleibt korrelierbar

- **WHEN** `tenantIamStatus` einen degradierten oder blockierten Zustand meldet
- **THEN** enthält der Status sichere Detailfelder wie stabile Fehlercodes, Zeitstempel und, falls vorhanden, `requestId`
- **AND** können UI und Betrieb daraus auf Diagnosepfade oder Bestandsaktionen verweisen

### Requirement: Tenant-lokale Admin-Rechteprobe

Das System MUST eine explizite, nicht-destruktive Rechteprobe für den tenantlokalen Admin-Client bereitstellen, damit die Betriebsfähigkeit von Tenant-IAM unabhängig von bloßen Strukturartefakten geprüft werden kann.

#### Scenario: Rechteprobe hat einen stabilen API-Vertrag

- **WHEN** eine berechtigte Person die Rechteprobe für eine Instanz auslöst
- **THEN** erfolgt dies über einen instanzbezogenen Schreibpfad wie `POST /api/v1/iam/instances/:instanceId/tenant-iam/access-probe`
- **AND** enthält die erfolgreiche Antwort mindestens den aktualisierten `access`-Befund und den daraus abgeleiteten `overall`-Befund
- **AND** führt der Endpoint keine destruktive Keycloak-Mutation aus

#### Scenario: Rechteprobe bestätigt tenantlokale Betriebsfähigkeit

- **WHEN** eine berechtigte Person die Rechteprobe für eine Instanz ausführt
- **THEN** verwendet das System den tenantlokalen Admin-Client dieser Instanz
- **AND** prüft mindestens, ob die für Tenant-IAM erforderlichen administrativen Keycloak-Operationen lesbar und ausführbar auflösbar sind
- **AND** aktualisiert die `access`-Achse des `tenantIamStatus`

#### Scenario: Rechteprobe meldet fehlende Tenant-IAM-Rechte

- **WHEN** der tenantlokale Admin-Client zwar konfiguriert ist, aber Keycloak die nötigen Operationen mit `403` oder gleichwertig verweigert
- **THEN** meldet die Rechteprobe einen stabilen Tenant-IAM-Befund
- **AND** ordnet diesen nicht als bloßen Registry-/Provisioning-Check ein
- **AND** bleibt die Ursache für die Instanz-Detailseite und den Betrieb verständlich auswertbar

#### Scenario: Detailansicht führt die Rechteprobe nicht implizit aus

- **WHEN** eine berechtigte Person die Instanz-Detailseite ohne explizite Probe-Aktion lädt
- **THEN** verwendet die Antwort nur vorhandene Tenant-IAM-Evidenz oder den letzten bekannten Probe-Befund
- **AND** startet keine neue tenantlokale Rechteprobe allein durch das Rendern der Seite

#### Scenario: Access-Befund bleibt ohne Evidenz explizit unbestimmt

- **WHEN** für eine Instanz noch keine belastbare tenantlokale Access-Evidenz vorliegt
- **THEN** bleibt die `access`-Achse im Zustand `unknown`
- **AND** wird dieser Zustand nicht künstlich als `ready` oder `blocked` aus Registry-Feldern abgeleitet

### Requirement: Expliziter Trust-Vertrag fuer Forwarded-Header

Die IAM- und Auth-Runtime SHALL `X-Forwarded-*`- und `Forwarded`-Header nur dann fuer Host-, Authority- oder Origin-Aufloesung verwenden, wenn der Reverse-Proxy-Betrieb serverseitig explizit aktiviert wurde.

#### Scenario: Produktionsrequest ohne expliziten Trust-Opt-in

- **WHEN** ein produktionsnaher Request `X-Forwarded-*`- oder `Forwarded`-Header mitsendet
- **AND** `SVA_TRUST_FORWARDED_HEADERS` ist nicht explizit auf `true` oder `1` gesetzt
- **THEN** ignoriert die Runtime diese Header fuer Host-, Authority- und Proto-Aufloesung
- **AND** verwendet stattdessen nur serverseitig beobachtbare Request-Daten wie `request.url` und den passenden `host`-Fallback

#### Scenario: Reverse-Proxy-Betrieb mit explizitem Trust-Opt-in

- **WHEN** ein Reverse-Proxy-Betrieb `SVA_TRUST_FORWARDED_HEADERS` explizit auf `true` oder `1` setzt
- **THEN** darf die Runtime `X-Forwarded-*`- und `Forwarded`-Header fuer Host-, Authority- und Proto-Aufloesung auswerten
- **AND** bleiben die bestehenden Plausibilitaets- und Fallback-Regeln fuer ungueltige oder fehlende Header aktiv

#### Scenario: Ungueltige Opt-in-Werte aktivieren keinen Header-Trust

- **WHEN** `SVA_TRUST_FORWARDED_HEADERS` einen leeren oder ungueltigen Wert traegt
- **THEN** behandelt die Runtime die Konfiguration wie deaktiviert
- **AND** klientseitig gelieferte Forwarded-Header beeinflussen keine Auth-Scope-, Redirect- oder Root-Host-Entscheidungen

### Requirement: Serverseitiger Fresh-Reauth-Nachweis fuer sensitive Mutationen

Das System SHALL sensitive Mutationen nur dann als frisch re-authentisiert behandeln, wenn die Session eine serverseitig gebundene Reauth-Evidenz traegt.

#### Scenario: Session enthaelt aktuelle serverseitige Reauth-Evidenz

- **WHEN** ein Benutzer eine Re-Authentisierung erfolgreich ueber einen serverseitig kontrollierten Auth-Pfad abschliesst
- **THEN** speichert das System im Session- oder benutzerbezogenen Reauth-Zustand eine serverseitig gebundene Fresh-Reauth-Evidenz
- **AND** kann ein nachgelagerter Guard diese Evidenz gegen ein begrenztes Frischefenster pruefen

#### Scenario: Silent-SSO oder Token-Refresh erzeugen keine neue Fresh-Reauth-Evidenz

- **WHEN** eine Session nur ueber Silent-SSO, Token-Refresh oder einen anderen nicht-interaktiven Recovery-Pfad fortgesetzt wird
- **THEN** erzeugt das System dadurch keine neue Fresh-Reauth-Evidenz fuer sensitive Mutationen
- **AND** bleibt fuer den Fresh-Reauth-Guard allein eine explizit serverseitig kontrollierte Re-Authentisierung massgeblich

#### Scenario: Klientseitige Bestaetigung zaehlt nicht als Reauth-Nachweis

- **WHEN** ein Request nur einen Header, Query-Parameter oder sonstigen klientseitig gesetzten Marker fuer Reauth mitliefert
- **THEN** betrachtet das System diesen Marker nicht als hinreichenden Fresh-Reauth-Nachweis
- **AND** sensitive Mutationen duerfen dadurch nicht freigeschaltet werden

#### Scenario: Veraltete Reauth-Evidenz verliert ihre Gueltigkeit

- **WHEN** eine Session zwar serverseitige Reauth-Evidenz traegt
- **AND** diese Evidenz aelter ist als das konfigurierte Frischefenster fuer sensitive Mutationen
- **THEN** behandelt das System die Session fuer diesen Guard als nicht frisch re-authentisiert
- **AND** ein erneuter serverseitiger Reauth-Schritt ist erforderlich

#### Scenario: Nicht-Produktiv-Profile modellieren Abweichungen explizit

- **WHEN** ein lokales oder nicht-produktives Runtime-Profil von der produktiven Fresh-Reauth-Regel abweichen darf
- **THEN** ist diese Abweichung serverseitig explizit an das Profil gebunden
- **AND** dieselbe Abweichung ist in produktionsnahen Profilen nicht implizit aktiv

### Requirement: Delegation an den SVA-Mainserver im aktiven Organisationskontext

Das System SHALL Zugriffe auf den externen SVA-Mainserver serverseitig delegieren. Organisationsgebundene Credentials werden aus der Studio-Datenbank für `instanceId + activeOrganizationId` gelesen; Benutzer-Credentials bleiben in Keycloak-User-Attributen des aktuellen Benutzers. Credentials und Access-Tokens werden weder im Browser noch in Sessions exponiert.

Studio-initiierte Content-Mutationen SHALL die Credential-Quelle ausschließlich aus dem expliziten `actingPrincipalType` auflösen und SHALL nicht still auf die andere Quelle zurückfallen. `contentAuthorPolicy` SHALL beim Create die zulässigen Eigentümer-Principals bestimmen. Bei bestehenden eigenen oder organisatorischen Inhalten SHALL die konfliktfreie DataProvider-Bindung zusammen mit der serverautoritativen Ressourcen-Capability den Principal bestimmen; die Autorenrichtlinie SHALL keinen freien Principal-Wechsel erlauben.

Reine redaktionelle Reads und nicht kausal an eine Mutation gebundene Reconciliation SHALL das wirksame Leserecht des aktivierten Fachmoduls im aktuellen Konto- und Instanzkontext anwenden. `own` umfasst den bestätigten persönlichen Inhaber. `organization` umfasst den bestätigten persönlichen Inhaber und die aktive Organisation und fällt ohne aktive Organisation auf `own` zurück. `all` umfasst alle über die für diesen Scope autorisierten Zugänge tatsächlich gelieferten Inhalte derselben Instanz, einschließlich fremder und nicht zugeordneter Inhalte. Systemadministration SHALL diese Menge über reguläre instanzweite Fachrechte erhalten. Ein Organisationswechsel SHALL die instanzweite Leseentscheidung für denselben gelieferten Bestand erhalten.

Die für einen Read wirksamen Sichten SHALL unabhängig von `contentAuthorPolicy` anhand realer Mainserver-Contract-Tests bestimmt werden. Studio SHALL erforderliche Sichten in Cache, Sync-State und Projektion nach Instanz, Konto und Kontext isolieren und autorisierte Kopien derselben typbezogenen Quell-ID deduplizieren. Im Modus `automatic` SHALL fehlende oder widersprüchliche Inhaberzuordnung keinen Zugriff mit `own` oder `organization` erlauben. Die in IAM Access Control geregelten expliziten Rolloutmodi bleiben maßgeblich. Eine bestätigte Zuordnung SHALL bei Ausfall einer anderen erforderlichen Sicht weiter nutzbar bleiben. Kausal an eine Mutation gebundene Reads und Reconciliation SHALL denselben `MutationPrincipalContext` wiederverwenden.

#### Scenario: `org_only` erzwingt beim Create Organisations-Credentials

- **WHEN** ein Content-Create im aktiven Organisationskontext läuft
- **AND** `contentAuthorPolicy = org_only` gilt
- **THEN** ist ausschließlich `actingPrincipalType = organization` zulässig
- **AND** verwendet das System nur die Credentials dieser aktiven Organisation
- **AND** es fällt nicht auf Benutzer-Credentials zurück

#### Scenario: `org_or_personal` verlangt explizite Auswahl beim Create

- **WHEN** ein Content-Create im aktiven Organisationskontext läuft
- **AND** `contentAuthorPolicy = org_or_personal` gilt
- **THEN** muss die Mutation `actingPrincipalType = organization` oder `user` explizit binden
- **AND** verwendet der Server ausschließlich die gewählte Quelle
- **AND** fehlende Credentials lösen keinen Fallback auf die andere Quelle aus

#### Scenario: Organisationsscope liefert eigene und organisatorische Inhalte

- **WHEN** ein reiner Mainserver-Read nicht an eine Mutation gebunden ist
- **AND** der Benutzer besitzt eine passende Read-Permission mit `accessScope = organization`
- **THEN** liefert das System unabhängig von `contentAuthorPolicy` die Inhalte des persönlichen Principals und der aktiven Organisation
- **AND** führt ein in mehreren erforderlichen Credential-Sichten enthaltenes Mainserver-Objekt nur einmal
- **AND** schließt es persönliche Inhalte anderer Organisationsmitglieder aus

#### Scenario: Organisationsadmin erhält keinen impliziten Zugriff auf persönliche Inhalte

- **GIVEN** ein Organisationsadmin besitzt keine ausdrückliche `all`- oder Moderationsberechtigung für den Content-Typ
- **WHEN** er Inhalte im aktiven Organisationskontext liest
- **THEN** sieht er seine eigenen und die Inhalte der aktiven Organisation
- **AND** sieht er keine persönlichen Inhalte anderer Mitglieder allein aufgrund seiner Administrationsrolle

#### Scenario: Eine Read-Sicht ist vorübergehend nicht verfügbar

- **GIVEN** die reale Mainserver-Contract-Matrix verlangt mehrere Credential-Sichten für die autorisierte Ergebnismenge
- **AND** für genau einen erforderlichen Principal-Scope liegt ein aktueller oder letzter erfolgreicher Snapshot vor
- **WHEN** der andere Principal-Scope nicht synchronisiert werden kann
- **THEN** liefert das System die verfügbare autorisierte Sicht
- **AND** kennzeichnet das Ergebnis und dessen Gesamtzahl ausdrücklich als unvollständig
- **AND** zeigt die Oberfläche unabhängig von vorhandenen alten Snapshots einen sichtbaren Hinweis zur unvollständigen Liste
- **AND** blockiert es Mutationen über den nicht verfügbaren Principal
- **AND** fällt es für diese Mutation nicht still auf den anderen Principal zurück

#### Scenario: Persönlicher Bestandsinhalt bleibt unter `org_only` persönlich bearbeitbar

- **GIVEN** ein Inhalt gehört dauerhaft dem persönlichen Principal des aktuellen Benutzers
- **AND** die aktive Organisation hat `contentAuthorPolicy = org_only`
- **WHEN** der Benutzer den bestehenden Inhalt mit passender Action und `own`-Scope bearbeitet
- **THEN** verwendet Studio `actingPrincipalType = user`
- **AND** bestätigt Studio die persönliche Inhaberschaft vor dem Schreibvorgang unabhängig vom Rolloutmodus
- **AND** verwendet Studio auch beim berechtigten Veröffentlichen oder Zurückziehen den persönlichen Principal
- **AND** überträgt oder sperrt die Autorenrichtlinie den Bestandsinhalt nicht

#### Scenario: Ohne `activeOrganizationId` erfolgt kein organisationsbezogener Lookup

- **WHEN** eine serverseitige Studio-Funktion ohne `activeOrganizationId` ausgeführt wird
- **THEN** führt das System keinen organisationsbezogenen Credential-Lookup aus
- **AND** sucht nicht über andere Memberships, Hierarchien oder frühere Kontexte

#### Scenario: Explizite Organisationsmutation bleibt ohne aktive Organisation fail-closed

- **WHEN** eine Mutation `actingPrincipalType = organization` verwendet
- **AND** keine aktive Organisation validiert ist
- **THEN** wird kein Upstream-Aufruf gestartet
- **AND** der Resolver liefert `organization_mainserver_credentials_missing`

#### Scenario: Benutzerpfad bleibt für Bestandsbenutzer kompatibel

- **WHEN** der Resolver ausdrücklich im Benutzerpfad arbeitet
- **AND** die aktuellen Benutzerattribute nicht vollständig gesetzt sind
- **THEN** verwendet das System übergangsweise vollständige Legacy-Benutzerattribute
- **AND** wechselt nicht zu Organisations-Credentials

#### Scenario: Fehlende explizite Organisations-Credentials liefern deterministischen Fehler

- **WHEN** eine Mutation `actingPrincipalType = organization` verwendet
- **AND** die aktive Organisation keine vollständigen Credentials hat
- **THEN** wird kein Upstream-Aufruf gestartet
- **AND** der Resolver liefert `organization_mainserver_credentials_missing`

#### Scenario: Fehlende explizite Benutzer-Credentials liefern deterministischen Fehler

- **WHEN** eine Mutation `actingPrincipalType = user` verwendet
- **AND** weder aktuelle noch Legacy-Benutzer-Credentials vollständig vorhanden sind
- **THEN** wird kein Upstream-Aufruf gestartet
- **AND** der Resolver liefert `missing_credentials`

#### Scenario: Kausale Reads verwenden den gebundenen Kontext

- **GIVEN** eine Mutation besitzt bereits einen `MutationPrincipalContext`
- **WHEN** Pre-Read, Read-Merge-Write, Post-Read oder Reconciliation erfolgt
- **THEN** verwendet jeder Schritt denselben Credential-Fingerprint
- **AND** ruft kein Schritt den allgemeinen Resolver erneut auf

#### Scenario: Instanzweites Lesen umfasst fremde und nicht zugeordnete Inhalte

- **GIVEN** das aktivierte Modul liefert über die autorisierten instanzweiten Sichten eigene, fremde und nicht zugeordnete Inhalte
- **WHEN** ein Benutzer mit wirksamem Fachleserecht und Scope `all` liest
- **THEN** liefert Studio die autorisierten Quell-IDs einmal je Fachtyp
- **AND** ein Wechsel der aktiven Organisation ändert für denselben gelieferten Bestand weder Zeilen noch Detailzugriff

#### Scenario: Automatischer Modus grenzt eingeschränkten Zugriff ab

- **GIVEN** eine erforderliche Inhaberzuordnung fehlt oder ist widersprüchlich
- **WHEN** ein Benutzer mit `own` oder `organization` im Modus `automatic` liest
- **THEN** erscheinen die betroffenen IDs weder in Zeilen noch in der Trefferzahl und sind auch per Direktlink gesperrt
- **AND** bestätigte erlaubte Inhalte bleiben bei einem Teilfehler sichtbar

### Requirement: Permission-Metadaten beschreiben die Laufzeitsemantik explizit

Das System MUST für verwaltete IAM-Permissions explizit ausweisen, ob sie instanzweit, datensatzbezogen oder organisationskontextbezogen ausgewertet werden.

#### Scenario: Rollen- und Transparenzmodelle tragen `runtimeScope`

- **WHEN** verwaltete Permissions über Rollenlisten, Permissions-Listen oder Benutzer-Detail-Transparenzmodelle zurückgegeben werden
- **THEN** enthält jeder Eintrag eine explizite Laufzeitklassifikation `instance | record | organization_context`
- **AND** dürfen neue verwaltete Permission-Keys nicht stillschweigend ohne diese Klassifikation eingeführt werden

### Requirement: Root- und Tenant-Rollenmodell sind realm-separiert

Das System SHALL Root-/Plattform-Rollen und tenantlokale Rollen strikt nach Realm trennen. Plattformrollen gelten ausschließlich im Root-Realm; tenantlokale Rollen gelten ausschließlich im Tenant-Realm.

#### Scenario: Root-Request bleibt tenant-los

- **WHEN** ein authentifizierter Benutzer auf dem Root-Host einen IAM- oder Instanzverwaltungs-Request ausführt
- **THEN** bleibt `instanceId` im Session- und Handler-Kontext leer
- **AND** der Root-Scope wird nicht als Pseudo-Tenant modelliert
- **AND** tenantlokale Rollen oder Gruppen werden für diesen Request nicht aufgelöst

#### Scenario: Tenant-Request kennt keine Plattformrollen

- **WHEN** ein authentifizierter Benutzer in einem Tenant-Realm einen tenantseitigen IAM-Request ausführt
- **THEN** berücksichtigt das System ausschließlich tenantlokale Rollen, Gruppen und Permissions der aktiven `instanceId`
- **AND** Plattformrollen aus dem Root-Realm haben in diesem Kontext keine Wirkung

### Requirement: Root-Realm verwendet nur instance_registry_admin als relevante Plattformrolle

Das System SHALL im Root-Realm `instance_registry_admin` als einzige relevante Rolle für Root-Control-Plane- und Instanzverwaltungszugriffe behandeln.

#### Scenario: Plattform-User wird mit Root-Rolle projiziert

- **WHEN** ein Root-User über den Plattformpfad gelesen oder in das Session-Profil projiziert wird
- **THEN** enthält die Rollenprojektion höchstens die Rolle `instance_registry_admin`
- **AND** andere tenantbezogene Rollen werden nicht in den Plattformvertrag injiziert

#### Scenario: Root-Control-Plane prüft nur instance_registry_admin

- **WHEN** ein Root-Host-Request eine Instanzverwaltungs-, Provisioning- oder Root-Control-Plane-Mutation ausführt
- **THEN** prüft das System ausschließlich auf die Plattformrolle `instance_registry_admin`
- **AND** es verlangt dafür keine tenantlokalen Rollen oder Permissions

### Requirement: Tenant-Realm verwendet system_admin als geschützte Vollzugriffsrolle

Das System SHALL im Tenant-Realm `system_admin` als geschützte, defaultfähige Vollzugriffsrolle für die initiale Instanzadministration beibehalten. `system_admin` MUST direkt die vollständige tenantlokale Permission-Menge bündeln und darf funktional nicht von zusätzlichen Gruppen, Rollenbündeln oder Übergangs-Standardrollen abhängen.

#### Scenario: Initialer Tenant-Admin erhält system_admin

- **WHEN** eine neue Instanz erfolgreich angelegt und ihr initialer Tenant-Admin gebootstrappt wird
- **THEN** weist das System diesem Benutzer die Rolle `system_admin` im Tenant-Realm zu
- **AND** diese Rolle enthält die vollständige tenantlokale Verwaltungs- und Fachrechtebasis

#### Scenario: system_admin wirkt ohne zusätzliche Admin-Gruppe vollständig

- **WHEN** ein Tenant-Benutzer ausschließlich die Rolle `system_admin` besitzt
- **THEN** erhält er dieselbe vollständige tenantlokale Permission-Basis, die für den geschützten Vollzugriff vorgesehen ist
- **AND** das System verlangt dafür keine zusätzliche Gruppenmitgliedschaft wie `admins`
- **AND** das System verlangt dafür keine ergänzende Standardrolle wie `core_admin`

#### Scenario: Tenant-Admin-Projektion enthält keine Root-Rolle

- **WHEN** der initiale Tenant-Admin oder ein anderer Tenant-User im Tenant-Realm gelesen wird
- **THEN** enthält seine Rollenprojektion keine Plattformrolle `instance_registry_admin`
- **AND** die Root-/Tenant-Rollenmodelle bleiben getrennt

### Requirement: Frühere Standardrollen sind nur noch Altbestands- und Migrationsartefakte

Das System SHALL frühere tenantlokale Standardrollen wie `app_manager`, `feature-manager`, `interface-manager`, `designer`, `editor` oder `moderator` nicht mehr als automatisch verwaltete Default- oder Systemrollen materialisieren. Historische Altbestände dürfen nur noch von Cleanup-, Repair- oder Upgrade-Pfaden erkannt und bereinigt werden.

#### Scenario: Reseed oder Reconcile erzeugt keine Legacy-Standardrollen neu

- **WHEN** ein Seed-, Repair- oder Reconcile-Pfad tenantlokale Rollen gegen das aktuelle Sollmodell abgleicht
- **THEN** materialisiert er `system_admin` als einzige geschützte tenantlokale Defaultrolle
- **AND** er erzeugt keine frühere Standardrolle wie `app_manager` oder `editor` neu als Default- oder Systemrolle

#### Scenario: Historische Legacy-Rollen bleiben nur Migrationsinput

- **WHEN** eine Bestandsinstanz noch frühere tenantlokale Standardrollen enthält
- **THEN** dürfen Cleanup- oder Upgrade-Pfade diese Rollen als historischen Altbestand markieren, neutralisieren oder manuell ersetzbar machen
- **AND** das System behandelt sie nicht mehr als normative Quelle tenantlokaler Verwaltungs- oder Modulrechte

### Requirement: Keycloak-Rollenabgleich ist auf technische Sonderrollen begrenzt

Das System SHALL Keycloak-Rollen nur noch dort normativ verwalten oder abgleichen, wo sie für Plattform-Scope, Tenant-Bootstrap oder technische Realm-Verträge erforderlich sind. Tenantlokale Fachrollen werden nicht mehr allgemein als Keycloak-Realm-Rollen materialisiert oder gepflegt.

#### Scenario: Tenant-Custom-Rolle bleibt IAM-lokal

- **WHEN** ein `system_admin` im Tenant-Realm eine editierbare Custom-Rolle erstellt, ändert oder löscht
- **THEN** persistiert das System diese Mutation im tenantlokalen IAM-Rollenmodell
- **AND** führt dafür keine allgemeine Keycloak-Realm-Rollenmutation aus
- **AND** behandelt eine fehlende korrespondierende Keycloak-Rolle nicht als Drift des Sollmodells

#### Scenario: Technische Sonderrolle bleibt synchronisierbar

- **WHEN** der Bootstrap-, Repair- oder Schutzpfad die tenantlokale Sonderrolle `system_admin` oder die Plattformrolle `instance_registry_admin` prüft
- **THEN** darf das System diese technische Sonderrolle weiterhin gezielt in Keycloak abgleichen
- **AND** bleibt dieser Abgleich auf den jeweils zuständigen Realm-Scope beschränkt

### Requirement: Kanonische Session-Projektion trennt technische und fachliche Rollen

Das System SHALL für Session-, `/auth/me`- und Profilprojektionen zwischen rohen Keycloak-Rollen und der kanonischen fachlichen Rollen- und Permission-Sicht unterscheiden. Die kanonische Sicht umfasst direkte IAM-Rollen sowie implizite Rollenwirkung aus Gruppenzuordnungen.

#### Scenario: Tenant-Session nutzt kanonische Fachsicht

- **WHEN** ein Benutzer sich in einem Tenant-Realm erfolgreich anmeldet
- **THEN** enthält die fachliche Session-Projektion die kanonischen tenantlokalen Rollen und Permissions aus IAM
- **AND** enthält diese kanonische Sicht auch implizite Rollenwirkung aus IAM-Gruppenzuordnungen
- **AND** werden rohe Keycloak-Rollen in einem getrennten Rollenfeld bereitgestellt
- **AND** dienen rohe Keycloak-Rollen nicht direkt als normative Quelle für Tenant-UI oder Tenant-Gates

#### Scenario: `/auth/me` liefert beide Rollensichten explizit getrennt

- **WHEN** ein authentifizierter Tenant-Benutzer `/auth/me` aufruft
- **THEN** liefert die Antwort eine kanonische IAM-Rollensicht inklusive gruppenabgeleiteter Rollenwirkung
- **AND** liefert die Antwort zusätzlich die rohe Keycloak-Rollensicht als technische Interop- und Diagnoseinformation
- **AND** bleiben Autorisierungsentscheidungen auf die kanonische IAM-Sicht beschränkt

#### Scenario: Legacy-Keycloak-Rollen bleiben diagnostisch sichtbar

- **WHEN** ein Tenant-Benutzer noch historische Keycloak-Rollen besitzt, die nicht mehr Teil des Sollmodells sind
- **THEN** kann die Session- oder Diagnoseprojektion diese Rollen als Legacy- oder Rohdaten sichtbar machen
- **AND** wertet das System sie nicht automatisch als wirksame fachliche Tenant-Rollen

### Requirement: Tenant-Accounts können privilegiert physisch gelöscht werden

Das System SHALL für Tenant-Accounts einen privilegierten Admin-Delete-Pfad bereitstellen, der den Zielaccount physisch aus Studio und Keycloak entfernt. Der Pfad gilt nur für Accounts der aktiven `instanceId` und ist kein Self-Service- oder DSR-Standardpfad.

#### Scenario: Berechtigter Tenant-Admin löscht einen normalen Tenant-Account physisch

- **WENN** ein berechtigter Tenant-Admin einen Tenant-Account der aktiven `instanceId` löscht
- **DANN** widerruft das System aktive Sessions des Zielaccounts
- **UND** entfernt die zugehörige Identität in Keycloak
- **UND** entfernt den Tenant-Account physisch aus den Studio-Accounttabellen
- **UND** protokolliert das System den Vorgang auditierbar als privilegierte Admin-Mutation

#### Scenario: Self-Delete bleibt verboten

- **WENN** ein berechtigter Benutzer versucht, seinen eigenen Tenant-Account über diesen Admin-Pfad zu löschen
- **DANN** lehnt das System den Vorgang ab
- **UND** erfolgt keine Löschung in Keycloak oder Studio

### Requirement: Inhalts- und Referenzbehandlung wird vor dem Hard-Delete aufgelöst

Das System SHALL vor einem privilegierten Tenant-Account-Hard-Delete alle blockierenden Referenzen so behandeln, dass der Account physisch gelöscht werden kann, ohne fachlich unzulässige Datenzustände zu erzeugen.

#### Scenario: Inhalte folgen der wirksamen Löschstrategie des Accounts

- **WENN** der Zielaccount eigene Inhalte besitzt
- **DANN** wertet das System vor dem Hard-Delete die wirksame Tenant-/Account-Regel für diese Inhalte aus
- **UND** behandelt Inhalte bei `mit Eigentümer-Lifecycle mitbehandeln` in einen fachlich gelöschten oder gleichwertig referenzverträglichen Zustand
- **UND** anonymisiert bei `beibehalten` owner-/author-bezogene Personenreferenzen so, dass der Account physisch entfernt werden kann

#### Scenario: Referenzierende Historie darf anonymisiert erhalten bleiben

- **WENN** Audit-, Verlaufs- oder andere referenzierende Fachdatensätze den Zielaccount noch referenzieren
- **DANN** darf das System diese Datensätze erhalten
- **UND** setzt oder transformiert es die Account-Bezüge vor dem Hard-Delete in einen anonymisierten oder referenzverträglichen Zustand
- **UND** bricht es den Delete fail-closed ab, wenn ein erforderlicher Referenzpfad nicht regelkonform aufgelöst werden kann

### Requirement: Zentrale Autorisierungsinvariante

Das System MUST zentrale Autorisierungsentscheidungen ausschließlich über `@sva/iam-core` treffen. `@sva/iam-core` MUST die Authorize-Verträge, Reason Codes, Permission-/Resource-Typen und die reine synchrone `evaluateAuthorizeDecision`-Engine besitzen. Fachpackages MUST diesen Vertrag konsumieren und dürfen keine zweite Berechtigungsauflösung gegen eigene Tabellen, Keycloak-Rollen oder kopierte Rollenlogik einführen.

#### Scenario: Fachpackage prüft Berechtigung

- **WHEN** `@sva/iam-admin`, `@sva/iam-governance` oder `@sva/instance-registry` eine geschützte Operation ausführt
- **THEN** konsumiert es Authorize-nahe Verträge aus `@sva/iam-core`
- **AND** fehlender oder unvollständiger Autorisierungskontext führt fail-closed zu einer Ablehnung

#### Scenario: Authorize-Engine bleibt rein

- **WHEN** `evaluateAuthorizeDecision` ausgeführt wird
- **THEN** benötigt die Funktion keine DB-, Redis-, Keycloak-, React- oder Runtime-Abhängigkeiten
- **AND** die Funktion liefert bei gleichem Request und gleicher Permission-Liste dieselbe Entscheidung

### Requirement: Allow-only Permission-Vertrag

Das System SHALL effektive Tenant-Permissions als Allow-Grants ohne fachliche Deny-Variante modellieren.

#### Scenario: Effektive Permission wird serialisiert

- **WHEN** eine effektive Permission über einen IAM-API-Vertrag serialisiert wird
- **THEN** enthält sie Action, Resource, optionalen Scope, optionale Organisation und Rollen-/Gruppen-Provenienz
- **AND** enthält sie kein `effect`-Feld und keine direkte Benutzer-Provenienz

#### Scenario: Fehlende Permission

- **WHEN** für eine Autorisierungsanfrage kein passender Allow-Grant existiert
- **THEN** wird die Anfrage verweigert
- **AND** es ist kein expliziter Deny-Grant erforderlich

### Requirement: Technische Account-Klassifikation ist administrativ und nebenwirkungsfrei

Das System SHALL Tenant-Accounts mit dem booleschen, lokal persistierten Merkmal `isTechnicalAccount` klassifizieren können. Das Merkmal SHALL bei neuen und bestehenden Accounts über die bestehende autorisierte Account-Erstellung beziehungsweise Account-Bearbeitung änderbar sein. Seine Änderung SHALL keine automatische Änderung anderer Identitäts-, Zugangs- oder Berechtigungsmerkmale auslösen.

#### Scenario: Administrator markiert einen bestehenden Account als technisch

- **WHEN** ein zur Account-Bearbeitung berechtigter Administrator `isTechnicalAccount = true` speichert
- **THEN** persistiert das System die technische Klassifikation
- **AND** bleiben Keycloak-Status, Anmeldefähigkeit, Rollen, Gruppen, Memberships, Einladungszustand und Mainserver-Credentials unverändert
- **AND** wird keine Organisations-Provisionierung allein durch das Flag ausgelöst

#### Scenario: Administrator entfernt die technische Klassifikation

- **WHEN** ein zur Account-Bearbeitung berechtigter Administrator `isTechnicalAccount = false` speichert
- **THEN** persistiert das System die nicht technische Klassifikation
- **AND** bleiben alle anderen Accountfelder und eine gegebenenfalls vorhandene Organisationszuordnung unverändert
- **AND** wird kein früherer Lifecycle-Zustand automatisch wiederhergestellt

#### Scenario: Bestandsaccount hat keine explizite technische Klassifikation

- **WHEN** ein vor Einführung des Merkmals bestehender Studioaccount oder ein noch nicht lokal gemappter Keycloak-Benutzer gelesen wird
- **THEN** behandelt das System ihn als `isTechnicalAccount = false`
- **AND** überschreibt ein Keycloak-Import keine bereits lokal gespeicherte technische Klassifikation

#### Scenario: Normale Accounterstellung behält ihr bestehendes Provisioning-Verhalten

- **WHEN** ein Administrator über den normalen Accountpfad einen Account mit `isTechnicalAccount = true` erstellt
- **THEN** löst das Flag kein Organisations-Provisioning aus
- **AND** unterdrückt es nicht das unabhängig vom Flag bestehende persönliche Mainserver-Provisioning des normalen Accountpfads
- **AND** bleiben beide Provisioning-Verträge fachlich getrennt

### Requirement: IAM-Runtime-Diagnostik wertet konkurrierende Signale deterministisch aus

Der IAM-Diagnosekern MUST gleichzeitig vorliegende sichere Signale in einer stabilen First-match-Reihenfolge auswerten und für identische Eingaben dieselbe bestehende Klassifikation, denselben Status und dieselbe empfohlene Aktion liefern.

#### Scenario: Synchronisationsphasen behalten ihre Reihenfolge

- **WHEN** ein Pre-Sync-Grund gemeinsam mit Sync-Metadaten vorliegt
- **THEN** gewinnt die bestehende Pre-Sync-Klassifikation
- **AND** gewinnt ein Sync-Signal weiterhin vor einem Post-Sync-Grund

#### Scenario: Identitätsauflösung gewinnt vor Infrastrukturdiagnose

- **WHEN** ein Session- oder Actor-Signal gemeinsam mit einem Keycloak- oder Datenbanksignal vorliegt
- **THEN** gewinnt weiterhin die Session- beziehungsweise Actor-Klassifikation
- **AND** bleiben Status und empfohlene Aktion mit dem bisherigen Vertrag kompatibel

#### Scenario: Datenbanksignal gewinnt vor nachgelagertem Fallback

- **WHEN** ein Datenbanksignal gemeinsam mit einem Mapping-Grund oder Registry-Fallback vorliegt
- **THEN** gewinnt weiterhin die Datenbank- oder Schema-Klassifikation

#### Scenario: Sichere Eingaben bleiben begrenzt und kompatibel

- **WHEN** Diagnose-Details snake_case-, camelCase-, unbekannte, nicht-stringförmige oder sensitive Werte enthalten
- **THEN** normalisiert der Diagnosekern weiterhin nur die bekannten Sync-Felder
- **AND** gibt er ausschließlich die bestehende Safe-Details-Allowlist aus

### Requirement: Keycloak-AIA für Credential-Self-Service

Das System SHALL Passwort- und E-Mail-Änderungen angemeldeter Nutzer über Keycloak Application Initiated Actions (AIA) statt über lokale Studio-Credential-Formulare ausführen.

#### Scenario: Passwortänderung bleibt IdP-owned

- **WENN** ein angemeldeter Nutzer im Studio eine Passwortänderung anstößt
- **DANN** führt das System die Mutation nicht über einen lokalen IAM-API-Endpunkt aus
- **UND** startet stattdessen einen Keycloak-Flow mit `kc_action=UPDATE_PASSWORD`
- **UND** bleibt Keycloak der einzige Mutationsort für das Passwort

#### Scenario: E-Mail-Änderung bleibt IdP-owned

- **WENN** ein angemeldeter Nutzer im Studio eine E-Mail-Änderung anstößt
- **DANN** führt das System die Mutation nicht über das Studio-Profilformular aus
- **UND** startet stattdessen einen Keycloak-Flow mit `kc_action=UPDATE_EMAIL`
- **UND** bleibt Keycloak der einzige führende Mutationsort für die Identitäts-E-Mail

### Requirement: Fresh Reauth für sensitive Self-Service-Aktionen

Das System SHALL Passwort- und E-Mail-Änderungen aus dem Studio nur über einen serverseitig kontrollierten Self-Service-Pfad mit frischer Re-Authentisierung starten.

#### Scenario: Passwortänderung erfordert frische Re-Authentisierung

- **WENN** ein angemeldeter Nutzer die Passwortänderung aus dem Studio startet
- **DANN** erzwingt der serverseitige Einstiegspfad frische Re-Authentisierung im OIDC-Flow
- **UND** genügt eine alte SSO-Session alleine nicht als hinreichender Nachweis für diese Aktion

#### Scenario: E-Mail-Änderung erfordert frische Re-Authentisierung

- **WENN** ein angemeldeter Nutzer die E-Mail-Änderung aus dem Studio startet
- **DANN** erzwingt der serverseitige Einstiegspfad frische Re-Authentisierung im OIDC-Flow
- **UND** genügt eine alte SSO-Session alleine nicht als hinreichender Nachweis für diese Aktion

### Requirement: Realm-seitiger E-Mail-Änderungsworkflow bleibt Keycloak-owned

Das System SHALL für E-Mail-Änderungen den von Keycloak bereitgestellten `UPDATE_EMAIL`-Workflow voraussetzen und dessen Verifikationslogik nicht im Studio nachbauen.

#### Scenario: E-Mail-Verifikation bleibt beim IdP

- **WENN** eine Zielumgebung für E-Mail-Änderungen eine Verifikation verlangt
- **DANN** erfolgt diese Verifikation innerhalb des Keycloak-Workflows
- **UND** das Studio führt keine eigene Pending-E-Mail- oder Verifikationslogik als Parallelzustand

### Requirement: Studio-owned Rückkehrstatus für Account-AIA

Das System SHALL den Ausgang von Keycloak-gestützten Account-Aktionen nach Rückkehr in einen stabilen Studio-Statusvertrag überführen.

#### Scenario: Erfolgreiche Rückkehr wird in Studio-Status übersetzt

- **WENN** ein Nutzer eine durch das Studio gestartete Account-AIA erfolgreich abschließt
- **DANN** kennt der serverseitige Callback die zuvor angeforderte Account-Aktion
- **UND** leitet auf ein sanitisiertes Rückkehrziel mit einem Studio-eigenen Erfolgsstatus weiter

#### Scenario: Abbruch wird in Studio-Status übersetzt

- **WENN** ein Nutzer eine durch das Studio gestartete Account-AIA abbricht
- **DANN** kennt der serverseitige Callback die zuvor angeforderte Account-Aktion
- **UND** leitet auf ein sanitisiertes Rückkehrziel mit einem Studio-eigenen Abbruchstatus weiter

### Requirement: IAM-Fehlerketten erzeugen genau ein kanonisches operatives Ereignis

Das System MUST für eine zusammenhängende IAM-Fehlerkette genau eine verantwortliche Logging-Grenze bestimmen. Innere Schichten MUST stabile Fehlercodes und sichere Kontextfelder propagieren, dürfen denselben Fehler jedoch nicht zusätzlich als operatives Fehlerereignis protokollieren. Die äußere Auth-Routengrenze MUST das abschließende Ergebnis mit Request-Korrelation und angemessenem Schweregrad protokollieren.

#### Scenario: Tenant-Auflösung schlägt erwartbar fehl

- **WHEN** die Tenant-Auflösung mit einem klassifizierten erwartbaren Fehler endet
- **THEN** propagiert die innere Konfigurationsschicht den stabilen Fehlercode ohne eigenes kanonisches Fehlerereignis
- **AND** emittiert die Auth-Routengrenze genau ein korreliertes Ereignis für das abschließende Ergebnis
- **AND** ist dessen Level höchstens `warn`

#### Scenario: Unerwarteter IAM-Fehler endet als 5xx

- **WHEN** ein unerwarteter IAM-Fehler zu einem 5xx-Ergebnis führt
- **THEN** emittiert die verantwortliche Auth-Routengrenze genau ein strukturiertes `error`-Ereignis
- **AND** enthalten innere Schichten keine Duplikate desselben operativen Ereignisses

### Requirement: IAM-Diagnostik begrenzt Request- und Providerdaten

Das System MUST IAM-Request-Diagnostik auf sichere Route-Templates oder Pfade ohne Query-String begrenzen. Providerfehler MUST über stabile interne Codes, Status und Retry-Klassen beschrieben werden; freie Provider-Fehlertexte dürfen nicht ungefiltert protokolliert werden.

#### Scenario: Sessionfehler tritt auf einer URL mit Query auf

- **WHEN** ein Sessionfehler bei einem Request mit Query-Parametern erkannt wird
- **THEN** enthält das IAM-Log den sicheren Pfad oder das Route-Template
- **AND** enthält es keine Query-Parameter oder vollständige URL

#### Scenario: Keycloak liefert eine Fehlerbeschreibung

- **WHEN** Keycloak einen Fehlerstatus und eine freie Fehlerbeschreibung liefert
- **THEN** klassifiziert IAM den Fehler mit einem stabilen internen Code
- **AND** protokolliert es die freie Beschreibung nicht ungefiltert
