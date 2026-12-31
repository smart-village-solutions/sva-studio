# 07 Verteilungssicht

## Zweck

Dieser Abschnitt beschreibt die technische Verteilung auf Umgebungen und
Laufzeitknoten auf Basis des aktuellen Repos.

## Mindestinhalte

- Deployment-Topologie (lokal, CI, staging, production)
- Abhängigkeiten zu externen Diensten (z. B. Redis, OTEL, Loki)
- Sicherheits- und Betriebsaspekte je Umgebung

## Aktueller Stand

### Medienmanagement im Betriebsprofil

- Der gemeinsame ClamAV-Stack `studio-clamav` stellt eine Scanner-Replik mit einem Limit von 4 GiB und persistenten Signaturen für die zentralen Umgebungen bereit. Sein manueller Infrastruktur-Rollout ist unabhängig vom App-Promote; die App-Verbraucher verwenden sein externes Overlay und ein schreibgeschütztes gemeinsames Signaturvolume. Kassel/SSF bleibt ausgenommen. Isolierte Candidate-, Migrations-, Bootstrap- und Restore-Jobs verwenden weiterhin das interne Datenbanknetz ihrer Umgebung; die gemeinsame Netzauswahl schließt das Scanner-Overlay ausdrücklich aus.

- Medienoriginale und Varianten liegen in einem S3-kompatiblen Objektspeicher; das Referenzziel im MVP ist MinIO.
- Die Studio-Runtime hält Bucket- und Zugangsdaten als Betriebsgeheimnisse; diese Informationen werden nicht in Plugin- oder Fachverträge gespiegelt.
- Geschützte Auslieferung bleibt ein hostseitiger Laufzeitpfad und wird nicht als direkter Storage-Zugriff an Browser oder Plugins delegiert.

### Lokale Entwicklungsverteilung

- App: `pnpm nx run sva-studio-react:serve` auf `localhost:3000`
- Projektbericht: `pnpm nx run project-report:serve` auf `localhost:3001`
- Öffentliche App: `pnpm nx run public-waste-calendar-web:serve` auf `localhost:3002`
- Postgres IAM-DB: `compose.yaml` (`5432`)
- Redis: `compose.yaml` (`6379`, optional TLS `6380`)
- Monitoring Stack: `compose.monitoring.yaml`
  - Collector: `4317`, `4318`, `13133`
  - Loki: `3100`
  - Prometheus: `9090`
  - Grafana: `3001`
  - Promtail: `3101`
  - Alertmanager: `9093`
  - Redis Exporter: `9121` (für Redis-/Permission-Cache-Metriken im Zielbild)

### Deployment-Bausteine (logisch)

- Web-App Runtime (TanStack Start / Node)
- Öffentliche Projektberichterstattung als statisches GitHub-Pages-Artefakt ohne Server-Runtime
- Öffentliche Waste-Web-App als separates Vite-Frontend mit eigenem Playwright-Gate
- Nx-/pnpm-basierte Build- und Test-Pipeline
- Konsolidierte CI-Gate-Topologie für PR sowie Main/Nightly; sie besitzt die Qualitätsprüfung, aber keine Deployment-Ownership
- Separates IAM-Acceptance-Gate für Paket-1-/2-Abnahmen
- Externe Plattform (GitHub Actions) für CI-Ausführung
- Keycloak als zentraler OIDC Identity Provider
- Redis Session Store
- Redis Permission Snapshot Cache als primärer Shared-Read-Path für effektive IAM-Berechtigungen
- Postgres IAM Core Data Layer
- OTEL Collector als Telemetrie-Hub
- Loki/Prometheus als Storage, Grafana für Auswertung
- `redis-exporter` als Prometheus-Scrape-Target für Redis-Infrastrukturmetriken
- Plugin-Distributionsartefakte als eigener Betriebsgegenstand neben dem App-Image; sie werden über Manifest plus gebaute Artefakte aktiviert, nicht über Core-Codeänderungen

Der bestehende `Build`-Workflow kann bei manuellem Start optional ein zusätzliches Studio-Image für eine explizite Plugin-Menge erzeugen. Das Zusatzimage trägt die normalisierte Auswahl als OCI-Fingerabdruck; Manifest, Chunk-Provenienz und Paketinventar müssen vor der Freigabe des Digests übereinstimmen. Es wird nicht automatisch nach Dev promoviert. Das SSF-Image wird ausschließlich durch den eigenständigen, manuellen `Build SSF` unter dem Quell-SHA-Tag erzeugt und verifiziert; Kassel verwendet dessen unveränderlichen Digest im bestehenden Standalone-Rollout.

### Hostgebundener OIDC-Vertrag

- Root- und Tenant-Hosts starten ihren Login selbst; Authorization-Redirect, Callback und Post-Logout-Redirect bleiben auf exakt diesem Host.
- Der Browser-Client nutzt Authorization Code mit PKCE S256 und `response_mode=query`; `/auth/callback` ist daher ausschließlich ein `GET`-Endpunkt.
- Technische Doctor-, Provisioning- und Admin-Pfade verwenden ausschließlich ihre vorgesehenen Service-Clients. Browser-Clients erhalten keinen `client_credentials`-Probe-Pfad.
- Der Production-Release-Smoke prüft zusätzlich `de-musterhausen`; der Tenant muss vor dem ersten Rollout vollständig provisioniert sein.

Der PR-Gate-Workflow veröffentlicht einen einmal berechneten, versionierten
Base-/Head-Scope und verwendet ihn für alle PR-Gates. Der Main-/Nightly-
Workflow führt die vollständigen nicht deploymentbezogenen Gates ohne
PR-Cache und ohne zusätzlichen App-Build aus. `Build`, `App E2E` und `Promote`
bleiben der unveränderte geschützte Releasepfad; CI-Gate-Artefakte können keine
Release-Evidenz ersetzen.

### Öffentliche Projektberichterstattung über GitHub Pages

- Der Workflow `.github/workflows/project-report-pages.yml` baut `apps/project-report` auf `main` mit dem Nx-Target `project-report:build` und veröffentlicht ausschließlich `apps/project-report/dist`.
- GitHub Pages liefert das statische Artefakt öffentlich über HTTPS aus; eine serverseitige Anwendungsruntime, Studio-Session oder Verbindung zur Studio-Control-Plane ist nicht erforderlich.
- Das gebaute Artefakt bleibt read-only. Die lokale Bearbeitungs-Middleware gehört ausschließlich zu `serve` und `preview` auf lokalen Hosts und ist kein Bestandteil des öffentlichen Laufzeitvertrags.
- Änderungen an Studio-Image und Promote-Pipeline sind von diesem separaten Pages-Workflow unabhängig.

### Ergänzung 2026-03: Minimaler Server-Rollout mit Portainer

> **Hinweis:** Der ursprüngliche, nicht-Swarm-basierte Portainer-Stack ist durch das Swarm-Referenz-Betriebsprofil ersetzt. Die folgenden Abschnitte beschreiben den aktuellen Stand.

### Swarm-/Traefik-Referenz-Betriebsprofil (ab 2026-03)

Für den serverbasierten Betrieb ist ein Docker-Swarm-Stack mit Traefik als Ingress-Proxy definiert:

- Compose-Datei: `deploy/portainer/docker-compose.yml`
- Services: `app`, `postgres`, `redis`, `otel-collector`, `loki`, `prometheus`, `grafana`, `promtail`, `alertmanager`
- Monitoring bleibt intern auf dem Overlay-Netzwerk; nur die App hängt zusätzlich am `public`-Netzwerk

#### Topologie

```
Internet
  │
  ▼
Traefik (Ingress, TLS, explizite Host-Regeln)
  │  Overlay-Netzwerk „public"
  ▼
┌──────────────────────────────────────────────────────────────┐
│  Swarm-Stack „studio-dev | studio-staging | studio"          │
│                                                              │
│  app ←──── internes Overlay ────→ redis                      │
│   │                                     │                    │
│   ├──── internes Overlay ────→ postgres │                    │
│   │                                     │                    │
│   └──── internes Overlay ────→ otel-collector ──→ Loki       │
│                                         │         │           │
│                                         └──────→ Prometheus   │
│                                                   │           │
│                                           Grafana + Alerting  │
│                                           Promtail (Node-Logs)│
└──────────────────────────────────────────────────────────────┘
```

#### Demo-Profil

Neben dem Referenzprofil mit Docker Swarm Secrets existiert ein vereinfachtes
Demo-Profil (`deploy/portainer/docker-compose.demo.yml`) für Evaluierungs-
und Vorführungszwecke. Unterschiede zum Referenzprofil:

- Secrets werden als Umgebungsvariablen statt Docker Swarm Secrets übergeben
- Konfiguration über `deploy/portainer/.env.demo.example`
- Quantum-CLI-Unterstützung über `.quantum`-Datei im Repository-Root
- Traefik-v1-kompatible Labels statt der v2+-Router-Labels des Referenzprofils
- Nicht für Produktionseinsatz vorgesehen

#### Deployment-Muster

- Der Build-Graph des vom kanonischen Workflow verwendeten Root-`Dockerfile` baut `sva-mainserver` explizit nach `auth` und vor `routing` sowie dem App-Build, damit die serverseitige Integrationsschicht im Deploy-Artefakt verlässlich vorhanden ist.

- **Image-basiert:** Vorgebaute Images aus Container-Registry; für die App ist im Acceptance-Referenzpfad `SVA_IMAGE_REF` mit Digest verpflichtend, der Tag bleibt nur Metadatum. Kein `build:`-Block im Stack.
- **Promote-Integrität:** Der Main-Build übergibt `dev` direkt den von ihm erzeugten Digest. `staging` löst jede zulässige Eingabe vor der Mutation zu einem Digest auf und prüft dessen OCI-Revision gegen den Git-Head; `prod` erfordert einen Digest. Der Deploy-Report hält den konkret aufgelösten Image-Ref plus `SVA_DEPLOY_REVISION` fest.
- **Traefik-Labels:** Das Studio-Betriebsprofil führt Root- und freigegebene Tenant-Hosts in Traefik-v1- und v2+-Labels explizit und in identischer Reihenfolge. TLS läuft je konkretem `Host(...)`-Matcher über den vorhandenen `certresolver`; `HostRegexp`, Wildcard-TLS und DNS-01 gehören nicht zu diesem Profil.
- **Profilgrenze Traefik:** Das Referenzprofil verwendet Traefik v2+-Labels; das Demo-Profil bleibt bewusst bei Traefik-v1-kompatiblen Labels und ist deshalb kein 1:1-Abbild des Referenzbetriebs.
- **Swarm Secrets:** Vertrauliche Werte als externe Docker-Swarm-Secrets mit Namenskonvention `sva_studio_<service>_<secret_name>`. Ein Shell-Entrypoint (`entrypoint.sh`) liest Secret-Dateien und exportiert sie als Env-Variablen.
- **Versionierte Monitoring-Konfigurationen:** Prometheus-, Loki-, Grafana-, Promtail- und Alertmanager-Konfigurationen liegen versioniert im Repository und werden über ein dediziertes `monitoring-config-init`-Image einmalig in die Swarm-Volumes geschrieben.
- **Rolling Updates:** `start-first` für Updates, `stop-first` für Rollbacks.
- **Runtime-Flags je Rolloutphase:** Der verpflichtende Schritt `build authoritative remote config` validiert die Remote-Zielkonfiguration vor dem App-Deploy. Die One-shot-Postconditions ergänzen Datenbank-, Schema-, Auth-, Secret- und Readiness-Prüfungen ohne lokalen Profilvalidator; isoliert sind sie kein vollständiger Konfigurationsnachweis. Erst die verpflichtende Postdeploy-Verifikation vergleicht diese Flags vollständig mit der laufenden Service-Spec. Geplante Änderungen wie neue CSRF-Origins scheitern dadurch nicht am alten Container; verbleibende Abweichungen nach dem Deploy bleiben blockierend.
- **Kanonischer Studio-Releasepfad:** GitHub Actions `Build` und `Promote` sind für Dev, Staging und Production der einzige mutierende Standardpfad. Derselbe Digest läuft durch `main -> Dev -> Staging -> Production`. Bei Staging-/Production-One-shots gilt `Preflight -> Backup -> Migration -> optional Bootstrap -> Postconditions -> App-Deploy -> interne und externe Verifikation`. Der lokale Operatorpfad bleibt Diagnose und Incident-Recovery. Production akzeptiert einen One-shot-Run nur mit Freigabe und einem erfolgreichen Nachweis desselben abgeschlossenen mutierenden Staging-Pfads für exakt dasselbe Digest; ein Wartungsfenster-Verweis ist nicht erforderlich.
- **Speicherbudget der Studio-App:** Die Studio-App hat in Dev, Staging und Production ein Containerlimit von 2 GiB und ein V8-Old-Space-Limit von 1.536 MiB. Den verbleibenden Speicher teilen sich die übrigen Heap-Bereiche und der sonstige Speicherverbrauch des Containers.
- **Finales Runtime-Artefakt als Release-Wahrheit:** Vor jedem Image-Build prueft der CI-Pfad den gebauten Node-Output `apps/sva-studio-react/.output/server/**` direkt. Intermediate-SSR-Artefakte unter `.nitro/vite/services/ssr/**` sind nur Diagnosematerial und kein Freigabenachweis.
- **Build-Gate:** Der einzige Main-Workflow `Build` führt `verify:runtime-artifact` aus, baut genau ein App-Image für `linux/amd64` und übergibt dessen Digest unmittelbar an Dev. `pnpm test:release:studio` bleibt lediglich eine lokale vollständige Vorprüfung und ist kein zusätzlicher Rolloutpfad.
- **Lokale Recovery-Evidenz:** `env:precheck:studio` kann für einen genehmigten Incident-Recovery-Lauf ergänzend lokale oder historische Image-Verify-Evidenz auswerten; diese ersetzt nie die GitHub-Promote-Gates.
- **Recovery-Klassen:** Nur der lokale Incident-Recovery-Pfad unterscheidet `app-only` und `schema-and-app`; der reguläre Promote-Vertrag verwendet `migration_mode` und `bootstrap_mode`.
- **Gepinnter Goose-Pfad:** Schema-Rollouts laufen über einen repository-lokalen `goose`-Wrapper mit fixer Version innerhalb eines dedizierten Swarm-One-off-Jobs; Zielsysteme benötigen keine permanente `goose`-Vorinstallation.
- **Dedizierte Job-Services:** Die Stack-Compose-Dateien führen zusätzlich die Services `migrate` und `bootstrap` mit `replicas: 0`. Remote-Deploys rendern daraus ein temporäres Quantum-Projekt, das genau den benötigten One-off-Job gegen das aus der Live-Service-Spec ermittelte interne Overlay-Netz startet.
- **Explizites Promote-Gate:** `promote.yml` bindet Git-Base/-Head, ausgecheckten Executor-Code und für Staging/Production einen durch OCI-Revision attestierten Image-Digest vor jeder Mutation. `change_head` liegt mit vollständiger Historie im Release-Workspace; `${{ github.workflow_sha }}` wird separat mit Tiefe 1 unter `.promote-controller/` ausgecheckt. Controller-Skripte laufen vollständig aus dieser Workflow-Revision, während Compose, Runtime-Profile, Diff-Auswertung, One-shots und Deploy-Render aus dem Release-Workspace stammen. Der Source-Contract prüft Workspace-HEAD, gültige Base-/Head-Commits und deren Ancestor-Beziehung; eine manuelle Controller-Kopierliste oder zweite Dependency-Installation existiert nicht. Die Risikoprüfung verwendet als effektive Base stets die OCI-Revision des tatsächlich live konfigurierten App-Images; eine fehlgeschlagene Zwischen-Promotion kann dadurch nicht durch den nächsten Push-Vorgänger übersprungen werden. Ein Main-Push verwendet für `dev` den diff-basierten Modus `auto`: Er führt nur benötigte Migration- und Bootstrap-One-shot-Jobs aus und aktualisiert die App erst nach deren Erfolg. Vor jedem Staging- oder Production-One-shot fordert der zentrale Backup-Agent einen PostgreSQL-Custom-Dump im getrennten MinIO-Bucket an, prüft Download, SHA-256 und `pg_restore --list`; GitHub verifiziert das Objekt zusätzlich. `auto` ist außerhalb von Dev gesperrt.
- **Gehärteter Live-Render:** Der für `quantum-cli stacks deploy` erzeugte Deploy-Render validiert vor dem Rollout die vollständige `app`-Service-Spec. Pflicht sind mindestens die Netzwerke `internal` und `public` sowie die ingressrelevanten Traefik-Labels.
- **Production-Parität vor Mutationen:** Vor mutierenden Production-Rollouts verlangt `Promote` eine erfolgreiche mutierende Staging-Evidenz für exakt denselben Digest. Lokale Recovery-Smokes gegen Root-Host, Tenant-Hosts und OIDC sind zusätzliche Incident-Nachweise, kein Ersatz für diese Evidenz.
- **Begrenzter Recovery-Modus:** `recovery` ist nur in Production und mit dokumentiertem Grund zulässig. Er überspringt ausschließlich die initiale Production-Readiness und erzwingt Staging-Parität auch bei gleichem Digest; Candidate, Backup, One-shots, Postconditions, Deploy, Konvergenz, Smoke und Digest-/Config-Verifikation bleiben blockierend. Dev und Staging verwenden ausschließlich `standard`.
- **Kanonische Staging-Evidenz:** Neue Staging-Parität besteht ausschließlich aus Evidence v2 mit erfolgreicher kanonischer Main-E2E-Evidenz oder ausdrücklich kontrollierter, Controller-/Quell-SHA-gebundener Hotfix-E2E-Evidenz für exakt `change_head`. Legacy-, Shadow- und Disabled-Varianten werden weder erzeugt noch akzeptiert. Recovery-Daten werden ohne separates Contract-Artefakt aus dem validierten Modus und dem live gebundenen Digest-/Config-Paar abgeleitet.
- **Prod-basierte Hotfix-Linie:** Der Main-Controller validiert Basistag, Remote-Ref und Hotfix-SHA vor Build und E2E. Der Hotfix-Build bindet Studio- und Backup-Agent-Digest an den Quell-SHA, attestiert den terminal erfolgreichen Verifikationslauf, verschiebt kein `latest` und aktualisiert Dev nicht. Staging prüft Build- und E2E-Run samt Versuch und die unabhängige OCI-Revision. Beim Linienwechsel wird der vollständige direkte Diff vom tatsächlich laufenden Staging-Commit verwendet; identische Live-/Ziel-Config, ein kompatibler Datenstand, frischer Candidate, Backup, One-shots und neue Parität sind zwingend. Production übernimmt ausschließlich diesen Digest nach geschützter Freigabe (ADR-066).
- **Getrennte PR- und Release-Evidenz:** Pull Requests erzeugen keine App-E2E-Freigabe. Der reguläre Staging-Pfad kombiniert stattdessen den vollständigen, Head-SHA-gebundenen Main-E2E-Nachweis mit der separat geprüften OCI-Revision des unveränderlichen Image-Digests; weder Nachweis ersetzt den anderen.
- **Strikte Stack-Trennung:** Temp-Job-Stacks für `migrate` und `bootstrap` enthalten keinen `app`-Service und dürfen keine Live-Service-Spec des eigentlichen Stacks ableiten oder überschreiben.
- **Deploy-Evidenz:** Reguläre Promotes schreiben redigierte GitHub-Step-Summaries und Action-Artefakte; lokale Incident-Recovery schreibt redigierte JSON- und Markdown-Reports unter `artifacts/runtime/deployments/`. Weder `.env`, `APP_CONFIG` noch unredigierte Remote-Logs oder personenbezogene Daten gehören in Evidenz. Der erfolgreiche Promote erzeugt sein autoritatives Deploy-Bundle aus dem getrackten Remote-Profil und `PROMOTE_CONFIG_OVERRIDES`, in Staging zusätzlich aus den separaten Fallow-Beacon-Environment-Secrets, leitet daraus die versionierte nicht-sensitive Config-Revision ab, bindet sie über `sva.config.revision` an den laufenden App-Service und liest sie zusammen mit dem Digest aus demselben Service-Snapshot zurück. Nur der vorherige unveränderliche Digest zusammen mit seiner exakt live gebundenen Revision bildet einen zulässigen App-Rollback-Kandidaten. Fehlt oder scheitert diese Bindung, stoppt der Recovery-Vertrag fail-closed und verlangt einen separat geprüften Plan. Datenbank-Rollback ist nicht automatisiert.
- **Live-Config-Grenze:** Staging und Production akzeptieren bei vorhandenem Live-Digest keinen mutierenden Promote ohne gültige, gleichzeitig erfasste `sva.config.revision` – weder bei Digestwechsel noch bei Same-Digest und weder im Standard- noch im Recovery-Modus. Die abgeschlossenen einmaligen Übergänge besitzen keine Dispatch-, Reusable-Workflow- oder interne Autorisierungsschnittstelle mehr. Ein fehlendes oder ungültiges Label stoppt vor Backup und Mutation und verlangt einen neuen, separat geprüften Recovery-Change innerhalb des geschützten `Promote`-Pfads. Historische Evidence-v2-Artefakte bleiben lesbar, können aber keinen aktiven Pfad autorisieren; neue Artefakte setzen `seedPreparation` und `seedAuthorization` auf `null`.
- **Secret-Grenze des App-Rollbacks:** Geschützte Overrides und Secret-Werte werden weder historisiert noch automatisch zurückgesetzt. Ist eine Secret-Rotation mit dem vorherigen Digest-/Config-Paar inkompatibel, gilt vor jeder Mutation **STOP** bis zu einem separat geprüften Recovery-Plan. Dieser bleibt im geschützten `Promote`-Workflow und begründet keinen zweiten Deploypfad.
- **Health-Modell:** `live` bleibt prozessnah und ohne schwere optionale Abhängigkeiten; `ready` bildet nur minimale Traffic-Voraussetzungen ab; öffentliche Freigabe erfolgt erst über externe Smoke-Probes.
- **Tenant-Login als Readiness-Bestandteil:** Für aktive Instanzen bewertet `ready` zusätzlich den Tenant-Login-Vertrag aus Registry-Grunddaten und lesbarem tenant-spezifischem Auth-Secret; ein Plattform-Secret-Fallback zählt dafür nicht als bereit.
- **Gemeinsamer Datenbank-Readiness-Vertrag:** Migrations-One-shot, Bootstrap, App- und Provisioner-Boot sowie `health/ready` verwenden denselben Verifier aus `@sva/auth-runtime`. Er leitet den erwarteten Goose-Head aus den im Image enthaltenen Migrationen ab und trennt `migration_drift` von `schema_drift`. Ein hinter dem Image liegender Ledger-Stand oder ein fehlendes kritisches IAM-Objekt blockiert den jeweiligen Schritt fail-closed; ein neuerer kompatibler Datenbankstand bleibt für Rollbacks zulässig.
- **Recovery-Patch ist Legacy:** `deploy/portainer/entrypoint.sh` darf Build-Artefakte nur noch unter explizitem Recovery-Flag `SVA_ENABLE_RUNTIME_RECOVERY_PATCH=1` umschreiben. Der Standardbetrieb nutzt den finalen Build-Output unverändert.
- **App-Principal als Betriebsvertrag:** `precheck`, `doctor` und Post-Deploy-Verifikation muessen Registry-, Auth- und RLS-relevante Readiness aus Sicht des laufenden `APP_DB_USER` bestaetigen. Eine rein administrative DB-Sicht reicht nicht als Freigabe.
- **Persistenz:** Named Volumes für Postgres, Redis, Prometheus, Loki, Grafana und Alertmanager.
- **Monitoring-Bootstrap:** Der Node-Prozess lädt OpenTelemetry vor dem Nitro-Entry per `--import`, statt erst beim ersten Root-Request.
- **Ressourcenprofile:** Das Referenzprofil setzt CPU-Limits für App, Datenbank und Monitoring-Services, damit der Stack auf kleinen Swarm-Nodes kontrolliert bleibt.
- **Redis-Keyspaces:** Session-/Login-State und Permission-Snapshots teilen sich höchstens die Infrastruktur, werden aber fachlich getrennt behandelt (`session:*` vs. `perm:v1:*`).
- **Eviction-Policy:** Für den Permission-Snapshot-Keyspace ist `allkeys-lru` verbindlich; wenn Session- und Snapshot-Keys dieselbe Redis-Instanz nutzen, muss das Betriebsprofil Evictions getrennt überwachen oder die Keyspaces logisch/physisch separieren.

#### Instanz-Routing

- `<instanceId>.<SVA_PARENT_DOMAIN>` → Instanz-Kontext
- Root-Domain (`SVA_PARENT_DOMAIN`) → Kanonischer Auth-Host
- Externe Erreichbarkeit → zusätzlich versionierte explizite Hostregel und erfolgreiches Einzelzertifikat erforderlich
- Registry-basierte Freigabe in Postgres als autoritative Quelle
- Env-basierte Allowlist (`SVA_ALLOWED_INSTANCE_IDS`) nur noch als lokaler oder migrationsbezogener Kompatibilitätspfad
- Startup-Validierung gegen `instanceId`-Regex bleibt für Kompatibilitätsprofile aktiv

#### DB-Initialisierung

Im Swarm-Stack sind keine automatischen Initialisierungsskripte enthalten. Die DB-Einrichtung bleibt ein bewusster Betriebsschritt und wird im regulären Betrieb über GitHub Actions `Promote` mit dediziertem Swarm-Migrationsjob und nachgelagertem Bootstrap-Job statt über ad-hoc SQL, `quantum-cli exec`-Streaming oder implizite Redeploys gesteuert. Details stehen im [kanonischen Studio-Rollout](../guides/studio-rollout-process.md).

Betriebliche Einordnung:

- App läuft als Node-/Nitro-Server aus dem TanStack-Start-Build.
- Für spätere Updates bestehender Datenbanken bleiben Migrationen ein bewusster separater Betriebsschritt.
- Der privilegierte Migrations-One-shot aktualisiert neben Goose auch `graphile_worker` und verwaltet den sicheren Enqueue-Wrapper. Der nachgelagerte Bootstrap erzeugt beziehungsweise rotiert `sva_job_worker`, vergibt Worker-Rechte, reduziert `sva_app` auf `EXECUTE` für `sva_enqueue_job` und entzieht der App allgemeine `CREATE`-Rechte.
- Auch der CI-Promote-Pfad erzwingt diesen Vertrag: Ohne erfolgreichen Nachweis fuer Migration und Bootstrap oder ohne sauberen No-Risk-Nachweis startet kein App-Deploy.
- Der kanonische Migrationspfad nutzt ein einzelnes `goose`-SQL-File pro Version mit `Up` und `Down`; ein getrennter `up`/`down`-Dateibaum ist kein Sollzustand mehr.
- Ein reiner Job-Lauf für `migrate` oder `bootstrap` darf keinen vollständigen Stack-Reconcile auf `<zielstack>_app` auslösen; der Live-Stack wird erst im expliziten `deploy`-Schritt aktualisiert.

#### Rollout-Hardening und Recovery

- Der Live-Precheck vergleicht den gerenderten Sollzustand der `app`-Service-Spec mit der Remote-Spec aus Portainer-/Swarm-Daten.
- Read-only Runtime-Diagnostik fuer `status`, `doctor` und `precheck` nutzt bevorzugt die Portainer-API mit fester Endpoint-ID statt lokalem `quantum-cli`-Kontext.
- Drift wird nicht nur über Image-Referenz und Env-Schlüssel bewertet, sondern auch über Netzwerknamen und ingressrelevante Traefik-Labels.
- Der Fehlerzustand `app 1/1`, aber externer `502`, gilt als eigener Ingress-/Netz-Drift-Fall und nicht als unscharfer generischer Verify-Fehler.
- Die Vertragsgrenze zwischen lokalem Development und `studio` bleibt hart: lokale Docker-Kandidaten koennen Private-DNS-, Swarm- und Ingress-Vertraege nur teilweise abbilden und sind deshalb kein alleiniger Freigabenachweis.
- Der kanonische Recovery-Pfad lautet:
  1. Ziel-Digest, Render-Compose und Live-Service-Spec verifizieren.
  2. Falls der Incident-Scope eine direkte Mutation genehmigt, einen kontrollierten `app-only`-Reconcile gegen denselben Ziel-Digest ausführen.
  3. Danach `status`, `smoke` und `precheck` erneut pruefen.
  4. Direkte Portainer-API-Eingriffe bleiben Incident-Recovery und sind kein Standardweg.

Referenzen:

- `deploy/portainer/docker-compose.yml`
- `deploy/portainer/entrypoint.sh`
- `docs/operations/swarm-deployment-runbook.md`
- `docs/operations/swarm-deployment-guide.md`
- `docs/adr/ADR-019-swarm-traefik-referenz-betriebsprofil.md`
- `docs/adr/ADR-020-kanonischer-auth-host-multi-host-grenze.md`

### Sicherheits-/Betriebsaspekte

- Monitoring-Ports in Compose explizit auf `127.0.0.1` gebunden
- Die öffentliche Abfallkalender-App ist bewusst iFrame-tauglich ausgelegt und benötigt für lokale oder eingebettete Browserläufe keine Studio-Session.
- Redis TLS-Unterstützung vorhanden, in local Dev optional
- Postgres mit Healthcheck (`pg_isready`) und separatem Volume
- Healthchecks für zentrale Monitoring-Services konfiguriert
- Graceful OTEL Shutdown im SDK vorgesehen
- `/health/ready` bewertet den Authorization-Cache separat über `checks.authorizationCache` mit den Zuständen `ready`, `degraded` und `failed`
- `degraded` gilt für den Permission-Cache bei Redis-Latenz > `50 ms` oder Recompute-Rate > `20/min`; `failed` bei drei aufeinanderfolgenden Redis-Fehlern
- Session-Ausfälle und Permission-Cache-Ausfälle werden operativ getrennt behandelt: Session-Wiederherstellung folgt dem Plattform-RTO, Snapshots sind flüchtig und werden aus Postgres rekonstruiert
- Keycloak wird aktuell als externer Dienst angebunden (nicht über Repo-Compose provisioniert)
- Am zentralen Keycloak-Ingress terminiert Traefik TLS und überschreibt die weitergegebenen `X-Forwarded-*`-Header. Keycloak akzeptiert auf dem nicht öffentlich veröffentlichten Container-Port HTTP nur mit festem externen `KC_HOSTNAME`, `KC_HTTP_ENABLED=true` und `KC_PROXY_HEADERS=xforwarded`. `KC_PROXY_TRUSTED_ADDRESSES` begrenzt die Auswertung dieser Header auf das live verifizierte, nicht attachbare Traefik-/Keycloak-Overlay-Subnetz; eine Subnetzänderung erzwingt eine erneute Stack- und Login-Abnahme. Rollout- und Recovery-Evidenz bindet diese externe Topologie an einen unveränderlichen Digest sowie Stack, Service, Task und Zeitpunkt; der ausführbare Betriebsvertrag steht im [Keycloak-Reverse-Proxy-Runbook](../operations/keycloak-reverse-proxy-secure-context.md).
- Der Runtime-Doctor übernimmt für Registry-basierte Tenant-Probes den optionalen vollständigen `authIssuerUrl` und leitet den einzig erlaubten Authorization-Endpunkt daraus ab; ohne expliziten Issuer verwendet er dieselbe Keycloak-Basis-/Realm-Auflösung wie die Auth-Runtime. Die release-blockierende Cookie-Sicherheitsabfrage akzeptiert nur vollständig valide Loki-Stream-Antworten und behandelt schemawidrige HTTP-200-Antworten fail-closed.
- Das IAM-Acceptance-Gate läuft gegen eine bereits vorhandene Testumgebung und startet keine eigene Keycloak-Topologie im Workflow.
- Swarm-Stack: Secrets als externe Swarm-Secrets, nicht als Klartext-Env-Variablen
- Swarm-Stack: Entrypoint-basierte Secret-Injektion, abwärtskompatibel mit Nicht-Swarm-Betrieb
- Swarm-Stack: Host-Validierung gegen Registry-Status mit fail-closed-Policy (identische 403-Antwort)
- Swarm-Stack: Root-Host rendert die globale Instanzverwaltung, Tenant-Hosts nicht
- Swarm-Stack: Monitoring-UI und Storage bleiben intern; keine öffentliche Exponierung ohne zusätzliche Zugangskontrolle
- Swarm-Stack: `monitoring-config-init` ist ein One-shot-Initialisierer und soll nach erfolgreicher Volume-Befüllung beendet sein
- Swarm-Stack: `postgres-schema-bootstrap` ist nur noch ein Legacy-Übergangspfad; der reguläre Schemarollout erfolgt über GitHub Actions `Promote` mit `migration_mode=run` und bei Bedarf `bootstrap_mode=run`
- Operative Zielwerte für das Referenzprofil: `RTO <= 2h` für App/Monitoring und Session-Store, `RTO <= 15 min` für den rekonstruierbaren Permission-Cache, `RPO <= 24h` für IAM-Daten in Postgres
- Primäre betriebliche Eskalation via `operations@smart-village.app`, Sicherheits-/DSGVO-Eskalation via `security@smart-village.app`

### Fortschreibung 2026-05: Öffentliches Waste-Frontend

- Die öffentliche App wird lokal über den separaten Vite-Port `3002` ausgeliefert und über Playwright gegen denselben Devserver geprüft.
- Der Bootstrap-Pfad liest optionale Serverkonfiguration aus `PUBLIC_WASTE_CONFIG_JSON`; fehlende oder invalide Werte werden als expliziter Fehlerzustand statt als impliziter Runtime-Abbruch modelliert.
- Für die aktuelle Entwicklungsstufe läuft die öffentliche Bürgeroberfläche mit einer app-lokalen Demo-Runtime. Der spätere produktive Datenpfad über öffentliche Read-Endpunkte bleibt davon architektonisch getrennt.

### Fortschreibung 2026-06: Isolierter Releasepfad für die öffentliche Waste-Webversion

- Die produktive Waste-Webversion besitzt einen eigenen Node-Laufzeitpfad unter `apps/public-waste-calendar-web/src/server/**`; der Build erzeugt ein gekapseltes Artefakt aus statischen Assets plus kleinem HTTP-Server.
- Die Runtime erreicht die für ihre kanonische Studio-Instanz provisionierte Waste-Datenbank über das externe Overlay-Netz `studio_default`; der Browser erhält zu keinem Zeitpunkt Datenbankzugang. Studio, Migration, öffentliche App und Owner verwenden tenantbezogene Rollen mit minimalen Rechten.
- Die produktiven Stacks laufen getrennt vom Studio-Stack als `web-waste-calendar` für Prignitz und `web-waste-calendar-frankfurt-oder` für Frankfurt (Oder), beide mit `deploy/portainer/docker-compose.public-waste.yml`.
- Das zugehörige Container-Image wird getrennt unter `ghcr.io/smart-village-solutions/public-waste-calendar-web:<tag>` gebaut; Studio-Image, Studio-Stack und Studio-Workflows bleiben unberührt.
- Die produktive Runtime-Konfiguration nutzt führend getrennte `PUBLIC_WASTE_*`-Variablen (`PUBLIC_WASTE_IMAGE_TAG`, `PUBLIC_WASTE_PUBLIC_HOST`, `PUBLIC_WASTE_BASE_URL`, `PUBLIC_WASTE_INSTANCE_ID`, `PUBLIC_WASTE_DATABASE_URL`, `PUBLIC_WASTE_SCHEMA_NAME`).
- Der explizite Traefik-Router leitet seinen Host aus `PUBLIC_WASTE_PUBLIC_HOST` ab und bindet den vorhandenen ACME-Resolver `default` für automatisch erneuerte Einzelzertifikate ein.
- Die Server-Runtime validiert Datenbankname und Public-Runtime-Rolle aus `PUBLIC_WASTE_DATABASE_URL` deterministisch gegen `PUBLIC_WASTE_INSTANCE_ID` und akzeptiert ausschließlich das Schema `public`; eine tenantfremde oder privilegiertere Verbindung verhindert den Bootstrap fail-closed.
- `PUBLIC_WASTE_CONFIG_JSON` bleibt nur als lokaler oder kompatibilitätsbezogener Fallbackpfad erhalten und ist kein produktionsführender Betriebsvertrag.
- Die produktive E-Mail-Erinnerung nutzt stattdessen `public.waste_settings` in der zugeordneten Tenant-Datenbank. Der Studio-Migrations-One-shot muss die beiden Reminder-Spalten vor dem Public-Waste-Release hinzufügen; ein erneutes Speichern der Waste-Einstellungen projiziert anschließend Konfiguration und Signierschlüssel.
- Der Releasepfad wird ausschließlich über Git-Tags `waste-web-vX.Y.Z` ausgelöst. GitHub baut damit nur ein Waste-Web-Image und aktualisiert `PUBLIC_WASTE_IMAGE_TAG` in getrennten, GitHub-environment-gebundenen Deploy-Jobs für Prignitz und Frankfurt (Oder). Ein teilweiser Fehlschlag bleibt rot; ein bereits erfolgreich aktualisierter Zielstack wird nicht automatisch zurückgerollt.
- Rollback folgt bewusst demselben einfachen Modell: vorigen SemVer-Tag in `PUBLIC_WASTE_IMAGE_TAG` eintragen und den Stack erneut deployen.

### Noch offen (Stand heute)

- HA-/Skalierungsdetails für produktiven Betrieb sind nur teilweise als ADR/Doku beschrieben
- Sichere externe Erreichbarkeit für Grafana oder alternative interne Zugriffswege sind noch kein Teil des Referenzprofils
- Redis-L2-Cache für Registry-Lookups ist Folgearbeit
- Der produktive Betriebsvertrag für installierte Plugin-Distributionen, Katalog-Persistenz und Artefaktablage ist architektonisch beschrieben, aber noch nicht umgesetzt

### Fortschreibung 2026-05: Verteilung der Plugin-Plattform v2

- Lokale Entwicklung bleibt als Source-Mode innerhalb des Monorepos oder über lokal verlinkte Packages möglich, darf aber keinen App-Code-Edit für zusätzliche Plugin-Imports voraussetzen.
- Veröffentlichte Plugins bestehen im Zielbild aus serialisierbarem Manifest und gebauten Artefakten; der Host aktiviert sie über einen Katalogzustand statt über Bundle-Neubau.
- App-Deploy und Plugin-Deploy werden damit getrennte betriebliche Veränderungen, auch wenn beide weiterhin denselben hostvalidierten Snapshot-Vertrag erfüllen müssen.

Referenzen:

- `compose.yaml` (lokale Entwicklung)
- `compose.monitoring.yaml`
- `deploy/portainer/docker-compose.yml` (Swarm-Referenzprofil)
- `docs/development/postgres-setup.md`
- `docs/operations/swarm-deployment-runbook.md`
- `docs/development/instance-registry-local-development.md`
- `packages/server-runtime/src/server/bootstrap.server.ts`

### Ergänzung 2026-03: IAM-Admin-Integration

Für den produktiven Betrieb der Account-/Admin-UI sind zusätzlich erforderlich:

- Getrennte Keycloak-Serviceidentitäten gemäß Zielbild:
  `sva-studio-platform-iam` im Plattform-Realm,
  `sva-studio-tenant-iam` je Tenant-Realm und
  `sva-studio-provisioner` im Master Realm.
- Der Tenant-IAM-Sollvertrag umfasst `manage-users`, `view-users`,
  `view-realm`, `manage-realm` und `view-clients`, aber ausdrücklich kein
  `manage-clients`.
- Secret-Injektion für `KEYCLOAK_ADMIN_CLIENT_SECRET` über Secrets-Manager (nicht im Repository).
- Feature-Flags auf Backend-Seite:
  - `IAM_UI_ENABLED`
  - `IAM_ADMIN_ENABLED`
  - `IAM_BULK_ENABLED`
- Scheduler-Konfiguration für Rollen-Reconciliation:
  - `IAM_ROLE_RECONCILE_INTERVAL_MS`
  - `IAM_ROLE_RECONCILE_INSTANCE_IDS`
- Optional korrespondierende Frontend-Flags:
  - `VITE_IAM_UI_ENABLED`
  - `VITE_IAM_ADMIN_ENABLED`
  - `VITE_IAM_BULK_ENABLED`

Rollout-Reihenfolge:

1. Datenbankmigrationen (`0004` bis `0007`) ausrollen.
2. Service-Accounts getrennt prüfen, beim Tenant IAM Service zunächst
   `view-clients` ergänzen und erst nach erfolgreicher Rechteprobe
   `manage-clients` entziehen; Secret-Injektion für jede Identität separat
   verifizieren.
3. Backend mit Keycloak-Admin-Credentials deployen.
4. Feature-Flags initial auf `false` verifizieren (Kill-Switch).
5. Stufenweise aktivieren: UI -> Admin -> Bulk.
6. Geplanten Reconcile-Lauf aktivieren und Alerting gegen Drift-Backlog prüfen.
7. Separates IAM-Acceptance-Gate gegen die Zielumgebung ausführen und Bericht unter `docs/reports/` archivieren.

### Ergänzung 2026-07: Verteilung des lokalen Instanz-MCP

Der MCP-Prozess läuft lokal beim Operator und ist kein Dienst im Studio-Swarm. Jeder Root-Realm (`studio-dev`, `studio-staging`, `sva-studio`) hält einen eigenen Client `sva-studio-mcp` mit eigenem Secret und eigener Ziel-Audience. Secrets werden nur lokal per OS-Keychain oder nicht versionierter Konfiguration verteilt; Studio validiert JWTs über OIDC/JWKS und benötigt kein MCP-Client-Secret.

Der Rollout erfolgt `studio-dev` → `studio-staging` → `sva-studio`. Pro Stufe werden Read-only-Smoke, kontrollierte Testmutation, Challenge-geschützte Testmutation, Audit und OTEL geprüft. Ein Environment-Kill-Switch bleibt bis zur Freigabe aus. Rollback deaktiviert zuerst den Kill-Switch und widerruft Client/Credential; ein App-Rollback verwendet den vorherigen freigegebenen Image-Digest. Details stehen im [MCP-Betriebsleitfaden](../operations/studio-instance-mcp-betrieb.md).

## Zentraler Backup-Agent im Swarm

Zusätzlich zu den beiden mutierenden POST-Verträgen veröffentlicht Traefik den OIDC-geschützten read-only Pfad `GET /_ops/backup/v1/capabilities`. Der Promote-Consumer validiert dort Protokollversion, laufende Agent-Revision, Datenbankziele, Ergebnisfelder und Waste-Inventar-Unterstützung, bevor er einen Backup-Auftrag sendet.

`deploy/backup-agent-stack.yaml` definiert eine Replica mit deterministischem Placement. Der Service hängt an den jeweils live verifizierten internen Netzen von Staging und Production sowie am öffentlichen Traefik-Netz, veröffentlicht aber keinen Port. Konkrete Netzwerk-IDs sind flüchtig und keine Konfiguration. Traefik routet nur `POST /_ops/backup/v1/requests` und `POST /_ops/restore/v1/requests` für `backup-studio-staging.smart-village.app` und `backup-studio.smart-village.app` auf Port 3080. Sämtliche Runtime-Secrets sind externe Swarm-Secrets; Restore-Principal und Restore-HMAC sind je Umgebung von den Backup-Credentials getrennt.

Für S3-Uploads setzt der Agent die AWS-CLI-Prüfsummenberechnung und -validierung auf `when_required`. Das verhindert mit aktuellen AWS-CLI-Versionen inkompatible optionale Prüfsummen-Header am bestehenden MinIO-Endpunkt; die eigene SHA-256-Prüfung des Backup-Artefakts bleibt davon unberührt.

Der reguläre logische Studio-Dump läuft mit dem je Umgebung getrennt bereitgestellten PostgreSQL-Zugang `sva`. Für Studio-Restores meldet sich der Agent ausschließlich als `sva_restore` an und wechselt für Sicherheitsdump und Objektwiederherstellung zum fest verdrahteten Schema-Owner `sva`. Da Dumps ohne Privilegien erzeugt werden, rekonstruiert der Agent danach statisch die additiven IAM-Rechte des Runtime-Principals `sva_app` und validiert sie über PostgreSQL-Privilegprädikate.

Der zusätzliche allowlist-basierte Auftrag `database: "waste"` inventarisiert alle `ready`- und `disabled`-Einträge aus `iam.instance_waste_provisioning`. Dumps liegen unter `<umgebung>/waste/<instance_id>/`; das Ergebnis enthält ein tenantgenaues Manifest. Ein Restore verlangt die signierte `tenantInstanceId`, prüft sie erneut gegen die Registry und schreibt ausschließlich in die daraus abgeleitete isolierte Drill-Datenbank. Owner-, App- und Public-Rollen werden aus dem registrierten Datenbanknamen abgeleitet, rekonstruiert und geprüft. Freie Datenbank-, Host- oder Rollennamen sind nicht request-steuerbar; Runtime-Zugangsdaten erhält der Agent nicht.

Die Datenbankanlage selbst läuft ohne neue Topologie in der privilegierten Worker-Lane des vorhandenen `provisioner`-Services. Das Deployment benötigt einmalig das externe Secret `studio_waste_database_provisioner_password_v1`; weitere Tenant-Aktivierungen erfordern weder einen neuen Service noch eine Stack- oder Secret-Änderung.

Der dedizierte GitHub-Workflow rendert aus demselben unveränderlichen Stackvertrag zwei Zustände: `stopped` mit App und Provisioner auf null Replikate sowie `running` mit dem normalen Replikatvertrag. PostgreSQL bleibt in beiden Zuständen ein Singleton. Der Agent beendet die Stilllegung nie selbst. Jeder Restore wird ausschließlich durch das GitHub Environment der Zielumgebung freigegeben und innerhalb dieser Umgebung vollständig nachgeprüft; Staging- und Production-Restores sind voneinander unabhängig.

Die GitHub Environments stellen einen tenantgebundenen Restore-Smoke-Zugang getrennt vom Agenten bereit. Nach dem Wiederanlauf muss dieser Zugang sowohl einen nicht degradierten Session-Snapshot als auch den effektiven Permissions-Endpunkt erfolgreich lesen; andernfalls wird der gestoppte Stackvertrag erneut ausgerollt.

### Eigenständige Anwenderdokumentation

Das Hilfe-Repository wird unabhängig als GitHub Page veröffentlicht. Derselbe atomare Build enthält
Website, Manifest und Roh-Markdown. Das Studio-Image enthält keine Anwendertexte; es erhält nur die
optionale HTTPS-Basis `SVA_DOCUMENTATION_BASE_URL` über den bestehenden Promote-Konfigurationspfad.
Ein Pages-Ausfall beeinträchtigt keine fachliche Studio-Funktion. Reine Textänderungen benötigen
weder einen Studio-Build noch einen Studio-Rollout.

Der eingecheckte Seitenkatalog bleibt ein Input des Studio-Builds. Seine Reproduzierbarkeitsprüfung
läuft jedoch als nicht blockierende Repository-Hygiene-Diagnose und ist keine Abhängigkeit des
Image-Builds oder der Promotion. Erkannte Katalogdrift wird im separaten Dokumentationsflow
behoben.

### Zielbild 2026-09: Gemeinsames Serverprofil für Studio und SSF

Eine SSF-fähige Installation betreibt SVA Studio, das installierte SSF-Plugin,
SSF und eine gemeinsam genutzte Keycloak-Instanz auf demselben Server
beziehungsweise in derselben kontrollierten Betriebsumgebung. Sie enthält den
Realm `master` ausschließlich zur Keycloak-Administration, einen Studio-Root-
Realm und je einen gemeinsamen Studio-/SSF-Realm pro Tenant. Die Plugin-Auswahl beim Studio-
Rollout kennzeichnet das Serverprofil; das installierte SSF-Plugin kann nach
seiner Lifecycle-Klasse automatisch aktiviert sein.

Der Runtime-Endpunkt ist ausschließlich im internen Netz erreichbar. Studio,
SSF und das Plugin behalten getrennte Fachdatenhaltungen; das SSF-Plugin nutzt
eine einzelne mandantenfähige PostgreSQL-Datenbank. Es wird keine zusätzliche
SSF-seitige Persistenz für Studio-Konfiguration betrieben. Verfügbarkeit und
Rollout bleiben deshalb bewusst gekoppelt; V1 verlangt keine eigenständige
Offline-Fähigkeit eines Teilsystems.

Der Standalone-Updatepfad startet vor App und Provisioner einen einmaligen
Migrationsservice aus exakt derselben unveränderlichen Studio-Image-Referenz.
Dieser aktualisiert auch die versionierte SSF-Plugin-Datenbank und reconciliert
getrennte Runtime- und Root-Logins. Identische Login-Namen sowie der
PostgreSQL-Admin und die festen SSF-Gruppenrollen sind als Login-Ziele gesperrt;
auch der eingebaute Principal `postgres` bleibt unabhängig vom konfigurierten
Admin gesperrt. Die SSF-Zieldatenbank muss von der Studio-IAM-Datenbank
verschieden sein und darf keine PostgreSQL-Systemdatenbank sein. Eine vorhandene Login-Rolle wird nur rotiert, wenn ihre Mitgliedschaft in
der jeweils erwarteten SSF-Gruppenrolle sie bereits als SSF-eigen ausweist. Ein
Runtime-Login mit effektivem Zugriff auf die Root-Gruppenrolle oder umgekehrt
wird abgewiesen. Dasselbe gilt für jede weitere direkte oder indirekte
Rollenmitgliedschaft. Prüfung und Reconcile beider Logins erfolgen in einer
gemeinsamen Transaktion, sodass auch eine Kennwortrotation nur vollständig wirksam
wird. Aus Runtime-URLs übernommene Kennwörter sind nur zulässig, wenn
Host und Port exakt dem Migrationsziel entsprechen; bei gleichzeitig gesetztem
separatem Kennwort bleibt die Runtime-URL einschließlich ihres Kennworts autoritativ.
Ein Verstoß beendet den
Migrationsservice vor jeder Änderung dieses Principals. Queryparameter dürfen
diese Bindung nicht überschreiben; reconciliierte Logins erhalten weder
Replikations- noch RLS-Bypass-Rechte.

Siehe [Studio–SSF-Vertrag für Runtime-Konfiguration V1](../api/ssf-studio-runtime-konfigurationsvertrag-v1.md).

Der Repository-Zwischenstand integriert Migration, Rollen, RLS sowie getrennte
Backup-/Restore-Inventare in den bestehenden Build-/Promote-Pfad. Die
getrackten Remote-Profile lassen `SSF_PLUGIN_DATABASE_ENABLED` und
`SVA_STUDIO_SSF_RUNTIME_ENABLED` dennoch auf `false`; Secrets bleiben im
geschützten Override-Bundle. Vor dem ersten SSF-fähigen Promote muss der
Backup-Agent seine `ssf`-Capability live ausweisen. Die produktive
Endpoint-Freigabe bleibt zusätzlich bis zur revisionsgebundenen
SSF-IAM-Projektion fail-closed.

### Ergänzung 2026-09: Kasseler Ingress-Deployment

Nur der bestehende Kasseler Provisioner erhält den schreibbaren Mount des
dynamischen Traefik-Verzeichnisses. Traefik liest ihn read-only; App, reguläre
Studio-Deployments und andere Worker erhalten weder diesen Mount noch
Docker-Socket oder ACME-Speicher. App und Provisioner verwenden dasselbe
immutable Image, aber keine gemeinsame In-Memory-Konfiguration: der
prozessübergreifende Vertrag liegt im versionierten Elternlauf-Snapshot.

### Ergänzung 2026-09: getrennte Studio-Distributionen

Der automatische Main-Build erzeugt das OCI-gelabelte Image `sva-studio` und promotet dessen verifizierten Digest nach Dev. Der nur manuell auf `main` gestartete `Build SSF` erzeugt getrennt `sva-studio-ssf`, ohne Studio-Promotion oder Kassel-Deployment auszulösen. Die jeweiligen Image-Verifikationen binden Repository, Commit, Digest, Laufzeit-Distribution und das positive/negative Workspace-Paketinventar an das eingebettete Manifest. Der authentifizierte SSF-/Media-Smoke und die vollständige Browser-/Server-Chunk-Provenienz bleiben offene Gates von #1408 vor dem eigenständigen Kasseler Cutover.

Das SSF-Image enthält vorübergehend `@sva/waste-management-contracts`, weil die gemeinsam geladene Auth-Runtime Waste-Handler mit Laufzeitimporten auf dieses Paket exportiert. Waste-Plugin und Waste-Job-Runtime bleiben physisch ausgeschlossen. Die Trennung der Waste-Handler aus der generischen Auth-Runtime ist Gegenstand von #1506.

## Bus-API-Key-Verwaltung

`BUS_API_BASE_URL` ist eine optionale serverseitige HTTPS-Origin ohne Credentials, Pfad, Query oder Fragment; `BUS_API_ADMIN_TOKEN` wird als optionales separates Secret des jeweiligen GitHub-Environments (`dev`, `staging`, `prod`) vom Promote-Workflow eingelesen. Es überschreibt ausschließlich einen gegebenenfalls vorhandenen Bus-Token im geschützten Override-Bundle; ohne separates Secret bleibt dieser Bundle-Wert gültig. Beide werden ausschließlich dem App-Service zugeführt. Ohne Konfiguration bleibt die übrige Instanzverwaltung verfügbar. Lokales HTTP ist ausschließlich für Loopback und die expliziten lokalen Runtime-Profile erlaubt. Der reguläre Rollout folgt unverändert dem [kanonischen Prozess](../guides/studio-rollout-process.md); bislang wurden nur die lokale Testkonfiguration eingerichtet und lokale Testdienste gestartet. Zentrale Zielumgebungen wurden nicht konfiguriert oder ausgerollt.

## ClamAV gemäß ADR-068

Für den Upload-Scan-Cutover hält das vorhandene Staging-Overlay die bereits dort laufenden Postgres- und Redis-Images per Digest fest. Das Production-Overlay hält für den anschließenden App-Rollout ebenfalls seine tatsächlich laufenden Digests fest. Die Medienfreischaltung aktualisiert dadurch in beiden Umgebungen nicht gleichzeitig die Datenbank- oder Redis-Software. Endbedingung dieser Pins: Vor dem nächsten Infrastruktur-Rollout werden die Zieldigests in Staging geprüft und im gemeinsamen `compose.yaml` identisch festgelegt; im selben Change werden die Postgres-/Redis-Overrides beider Umgebungen entfernt. Bis dahin darf kein Postgres-/Redis-Update nach Production erfolgen, das diesen Staging-Nachweis umgeht. Die App folgt weiterhin dem regulären quellgebundenen Build-/Promote-Pfad; diese Festlegung ändert keinen Freigabe- oder Konvergenzcheck.

Der dedizierte Stack `studio-clamav` betreibt einen gemeinsamen internen ClamAV-Container mit persistentem Signaturvolume und bis zu 4 GiB RAM. Das Scan-Gate bleibt pro Umgebung steuerbar: Die Profile für Staging und Production aktivieren es mit der vorläufigen täglichen Kontrolle des gemeinsamen Signaturnachweises; Dev bleibt deaktiviert. Production verwendet den separat abgenommenen privaten Bucket `studio-media-private-production`. Die begrenzte Monitoring-Ausnahme und ihre Rücknahme sind in der [Medienreferenz](../reference/media-management.md#signaturpflege-fehler-und-betrieb) beschrieben. App und Scanner teilen das Volume auf dem bestehenden Zielknoten; die App hat nur Lesezugriff. Das Host-Netz veröffentlicht keinen Scanner-Port. FreshClam aktualisiert beim Start und danach stündlich; nur ein erfolgreicher Check erneuert den persistenten Nachweis. Vor Aktivierung sind der private Eingangs-Bucket, reale anonyme Zugriffssperre, geladene Signaturen und Diagnose im Zielbetrieb abzunehmen. Für Deployment und Freigaben gilt ausschließlich der [reguläre Rollout-Prozess](../guides/studio-rollout-process.md).

### Kompatibilitätsgrenze der Waste-Fraktionsnormalisierung

Der Studio-Migrationsjob läuft vor dem App-Austausch; die öffentliche Kalender-App wird unabhängig veröffentlicht. Daher erweitert die reguläre Migration zunächst kompatibel um `waste_tour_fractions` und eine transaktionale Array-Brücke. Erst danach können die neuen Kalender-/Studio-/Worker-Versionen unabhängig ausgerollt werden. Die inkompatible Entfernung der Arrayspalte ist standardmäßig deaktiviert und benötigt im vorhandenen Migrationsprofil die ausdrückliche Bestätigung `WASTE_TOUR_FRACTIONS_CONTRACT_CONFIRMED=true`, dass alle Altverbraucher und alten Rollback-Versionen außer Betrieb sind. Ein reiner Image-Rollback ist nach Contract unzulässig. Diese Kompatibilitätsbedingung ergänzt keinen zweiten Bedienpfad; für reguläre Rollouts gilt ausschließlich [Studio-Rollout](../guides/studio-rollout-process.md).

### Betrieb der OWASP-Härtung

Geocoding verwendet das vorhandene Redis; alle Studio-Prozesse eines Tenants müssen dieselbe Redis-Instanz verwenden. Ein nicht erreichbares Budget sperrt den Providerzugriff mit 503. `SVA_ALLOW_PRIVATE_MAP_GEOCODING_TARGETS=true` bleibt eine ausdrücklich vom Serverbetrieb gesetzte Ausnahme ausschließlich für Custom-Provider. Es gibt keine neue Infrastruktur oder Workflowänderung.

Die App ergänzt fehlende MIME-/Referrer-/Framing-Header. Die Script-CSP bleibt zunächst `Content-Security-Policy-Report-Only`; SSR erhält Request-Nonces und das feste Theme-Skript einen SHA-256-Hash. Eine vollständige bestehende App-Policy wird erhalten. Bereits am Edge gesetzte Policies, tatsächliche öffentliche Hosts und Login-/Silent-SSO-/Medien-/Karten-Flows müssen vor Enforcement separat im freigegebenen Zielbetrieb geprüft werden. Dieser lokale Stand belegt keine produktive Headerkonfiguration. Rücknahme einer späteren Script-Enforcement-Stufe erfolgt auf Report-Only unter Erhalt der übrigen Header, über den bestehenden [Rollout-Prozess](../guides/studio-rollout-process.md).

## Suchplugin und vorhandene Meilisearch-Instanz

Neue Suchanbindungen werden als Tenant-Schnittstelle eingerichtet. Der Host löst den verschlüsselten Zugang für dieselbe Instanz und Mainserver-Verbindung auf, die der Suchrequest verwendet. Der bestehende Deployment-Zugang bleibt während der Umstellung auf Sandbox und Guben begrenzt. [Einrichtung im Mainserver-Runbook](../development/runbook-sva-mainserver.md#suchplugin-einrichten)

Das Suchplugin verwendet die vorhandene Meilisearch-Instanz ausschließlich vom Studio-Server aus. `MEILI_URL`, der geschützte `MEILI_SEARCH_KEY` und die instanzbezogene Zuordnung `MEILI_SOURCES` werden serverseitig zugeführt. Der Quellvertrag bindet Gemeindeumfang und Indexumgebung an die konfigurierte Mainserver-Verbindung. Ein Master Key ist kein Anwendungsschlüssel. Diese Erweiterung erzeugt keinen neuen Dienst oder Deploymentpfad; Einrichtungsregeln stehen im [Mainserver-Runbook](../development/runbook-sva-mainserver.md#suchplugin-einrichten).

Suchverweise verwenden die Meilisearch-Schnittstelle des jeweiligen Tenants. Der Index `studio_search_references_<indexumgebung>_<instanz-id>` liegt auf dem dort konfigurierten Dienst. Der auf diesen Index beschränkte Schlüssel wird über die vorhandene Schnittstelle verschlüsselt gespeichert. Die Einrichtung ist im [Mainserver-Runbook](../development/runbook-sva-mainserver.md#studio-suchverweise-einrichten) beschrieben.

### Plugin-Version und Freigabe

Ein stabiles Studio-Release kann neue interne Plugin-Versionen mit eigenen Git-Tags und Release Notes veröffentlichen. Erneut ausgelieferte Plugin-Versionen verwenden dieselbe Historie. Externe Paketupdates werden über den exakt gepinnten Paketstand und dessen Integritäts- und Kompatibilitätsnachweise übernommen.
