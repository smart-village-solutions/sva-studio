# Swarm-Betriebsrunbook für SVA Studio

## Zweck und Grenze

Dieses Runbook beschreibt Infrastrukturprüfung, Diagnose, Restore und Incident-Recovery für die Studio-Swarm-Stacks. Der reguläre Rollout nach Dev, Staging und Production ist ausschließlich im [kanonischen Studio-Rollout](../guides/studio-rollout-process.md) definiert und wird durch GitHub Actions ausgeführt.

Direkte Portainer-, Docker- oder Quantum-Mutationen aus diesem Runbook sind keine alternative Releaseprozedur. Sie benötigen einen dokumentierten Incident, ein explizites Ziel und eine anschließende Verifikation gegen den kanonischen Vertrag.

## Zieltopologie

| Umgebung   | Stack            | Root-Host                          | internes Netz            |
| ---------- | ---------------- | ---------------------------------- | ------------------------ |
| Dev        | `studio-dev`     | `studio-dev.smart-village.app`     | `studio-dev_default`     |
| Staging    | `studio-staging` | `studio-staging.smart-village.app` | `studio-staging_default` |
| Production | `studio`         | `studio.smart-village.app`         | `studio_default`         |

Jeder Stack enthält mindestens App, PostgreSQL und Redis. Traefik routet den Root-Host und ausschließlich die in `deploy/compose.<umgebung>.yaml` explizit aufgeführten Tenant-Hosts über das öffentliche Overlay-Netz. Der vorhandene Certificate Resolver verwaltet dafür konkrete Einzelzertifikate; Wildcard-DNS, DNS-01 und ein generischer `HostRegexp`-Router gelten nicht als Tenant-Freigabe. Konkrete Docker-Netzwerk-IDs sind flüchtig und dürfen nicht dokumentiert oder wiederverwendet werden; vor jeder netzbezogenen Reparatur ist die aktuelle ID anhand des Namens live aufzulösen.

Die langlebigen Services `app`, `provisioner`, `postgres` und `redis` verwenden `restart_policy.condition: any` ohne begrenzte `max_attempts`. Damit plant Swarm sie nach einem sauberen oder fehlerhaften Abbruch erneut ein, sobald der fest zugewiesene Node wieder verfügbar ist. Die einmaligen Services `candidate`, `migrate` und `bootstrap` behalten dagegen `condition: none`. Dieser Wiederanlaufvertrag ist keine Hochverfügbarkeit: Solange PostgreSQL und Redis an lokale Volumes und `node-005.sva` gebunden sind, kann ein dauerhaft verlorener Node nicht automatisch durch einen anderen ersetzt werden.

### Akzeptierte Portainer-Einschränkung für den Candidate

Der SVA-Endpoint lehnt beim vorhandenen Nicht-Administrator-Zugang auch einschränkende `security_opt`- und Capability-Angaben ab. Im Staging-Promote `43103061947` wurde der temporäre Stack mit `security-opt setting disabled for non administrator users` abgewiesen, bevor ein Docker-Service entstand; die anschließende Task-Abfrage endete nur mit einem Timeout. Ein erfolgreicher Quantum-Aufruf oder ein sichtbarer Stack-Eintrag allein belegt daher keinen gestarteten Candidate.

Als am 11. November 2026 ausdrücklich freigegebener Workaround verzichtet ausschließlich `candidate` in `compose.yaml` auf `security_opt: no-new-privileges:true` und `cap_drop: ALL`. Das akzeptierte Restrisiko sind die vom Image und Docker vorgegebenen Capabilities sowie mögliche Rechteerweiterungen über entsprechend konfigurierte Programme; der Prüfprozess verarbeitet weiterhin sensible Datenbankzugänge und Schlüssel. Sein schreibgeschütztes Dateisystem, das isolierte interne Netz, fehlende veröffentlichte Ports und Host-Volumes sowie `restart_policy.condition: none` bleiben erhalten. Die Sicherheitskonfiguration der übrigen Services und die Backup-, Preflight- und Promote-Gates werden dafür nicht abgeschwächt.

Sobald der Provider die beiden Optionen für den Deployment-Zugang erlaubt, werden sie direkt am bestehenden Candidate wiederhergestellt und die gerenderten Dev-, Staging- und Production-Compose-Verträge erneut geprüft. Die Freigabe ist kein Anlass, weitere Container-Schutzmaßnahmen zu entfernen oder globale Portainer-Richtlinien zu ändern. Reguläre Rollouts bleiben im kanonischen Promote-Pfad.

## Betriebsziele

| Bereich                 | Zielwert     |
| ----------------------- | ------------ |
| App und Monitoring      | `RTO <= 2h`  |
| IAM-Daten in PostgreSQL | `RPO <= 24h` |

Das vor mutierenden Promotes erzeugte PostgreSQL-Backup verbessert den Recovery-Punkt, ist aber kein vollständiger Snapshot aller externen Systeme.

## Read-only Diagnose

Die bevorzugte Wahrheitsebene ist die Portainer-/Docker-API über den fest zugewiesenen Quantum-Endpoint. Zulässige CLI-Abfragen sind:

```bash
quantum-cli endpoints ls
quantum-cli stacks ls --endpoint sva
quantum-cli ps --endpoint sva --stack <studio-dev|studio-staging|studio> --all
```

Zusätzlich stehen die lokalen read-only Runtime-Befehle zur Verfügung:

```bash
pnpm env:status:studio
pnpm env:doctor:studio
pnpm env:precheck:studio
pnpm env:smoke:studio
```

Diese Befehle sind Diagnosewerkzeuge und starten keinen regulären Rollout.

## Verifikation nach einem Rollout

GitHub Actions führt die regulären Prüfungen aus. Für eine unabhängige Incident-Verifikation gelten mindestens:

| Prüfung                   | Erwartung                                                              |
| ------------------------- | ---------------------------------------------------------------------- |
| `GET /health/live`        | HTTP 200                                                               |
| `GET /health/ready`       | HTTP 200                                                               |
| Root-Login                | HTTP 302 zum korrekten Root-Realm                                      |
| jeder aktive Tenant-Login | HTTP 302 zum jeweiligen Tenant-Realm                                   |
| Live-Service-Image        | exakt erwarteter SHA-256-Digest                                        |
| App-Task                  | gewünschter Zustand `running`                                          |
| Netzwerke                 | internes Zielnetz und öffentliches Traefik-Netz vorhanden              |
| Traefik-Labels            | v1- und v2+-Regeln enthalten exakt Root- und freigegebene Tenant-Hosts |
| TLS                       | gültiges Einzelzertifikat für jeden expliziten Host                    |
| unbekannter Tenant-Host   | kein Tenant-Inhalt und kein tenant-spezifischer Login                  |

Ein Swarm-Service muss vor der ersten Erreichbarkeitsprüfung das eigene Konvergenzgate bestehen. `Promote` bewertet dafür die gewünschten und laufenden Replicas, den Update-Zustand und den neuesten Task-Zustand aller aktiven Stack-Services. Ein pausiertes Update oder ein fehlgeschlagener Task beendet das Gate; ein weiter laufendes Update wird nur innerhalb des begrenzten Swarm-Zeitfensters gepollt. Erst danach folgen die maximal 50 HTTP-Erreichbarkeitsprüfungen im Abstand von zehn Sekunden. Vor Abschluss beider getrennten Fenster wird kein zusätzlicher mutierender Reparaturversuch gestartet.

Für zentrale Studio-Hosts schließt der Traefik-v3-Router die Pfadsegmente
`.env`, `.env.*`, `.git`, `.svn` und `.git-credentials` samt Suffixen
mit Punkt oder Tilde aus. Am Wurzelpfad schließt er auch `/phpinfo.php` aus.
Die Regel ignoriert Groß- und Kleinschreibung.
Nach der Änderung in Staging die Scan-Pfade `/api/v1/.env`, `/.git/config`,
`/.svn/entries`, `/.git-credentials.bak` und `/phpinfo.php` prüfen.
Erwartet werden HTTP 404 und, soweit im Access-Log verfügbar,
`OriginStatus=0`. Readiness und der
Login-Redirect auf Root- und Tenant-Hosts dienen als Gegenprobe. Der
Monitoring-Digest fasst bestätigte Abweisungen zusammen und weist
HTTP-5xx weiterhin aus. GET-Anfragen an `/` und `/sitemap.xml` bei
der Log-Auswertung als reguläre Pfade getrennt von Scan-Pfaden betrachten.

Der Studio-Build prüft das fertige öffentliche Verzeichnis `.output/public`
auf sensible Datei- und Verzeichnisnamen. Bei einem Treffer die Quelle des
Artefakts aus der öffentlichen Build-Ausgabe entfernen.

## Backup-Agent

Der zentrale Service `studio-backup-agent` ist mit den aktuellen internen Netzen von Staging und Production sowie dem öffentlichen Traefik-Netz verbunden. Er veröffentlicht keinen Docker-Port. Traefik akzeptiert ausschließlich:

- `POST https://backup-studio-staging.smart-village.app/_ops/backup/v1/requests`
- `POST https://backup-studio.smart-village.app/_ops/backup/v1/requests`
- `POST https://backup-studio-staging.smart-village.app/_ops/restore/v1/requests`
- `POST https://backup-studio.smart-village.app/_ops/restore/v1/requests`

Da der Agent beide Umgebungen bedient, erfolgt sein Image-Rollout ausschließlich über den manuell gestarteten Workflow **Backup Agent Rollout** und das geschützte GitHub Environment `prod`. Der Workflow akzeptiert nur den unveränderlichen Digest des Backup-Agent-Images, bindet ihn an dessen Git-Revision und aktualisiert ausschließlich den Stack `studio-backup-agent`. Ein erfolgreicher Staging-Backup-Drill weist anschließend den tatsächlich laufenden Agent-Digest nach.

Beim Wechsel auf den wartungsfensterfreien Backup-Vertrag muss zuerst der abwärtskompatible Agent ausgerollt werden. Er akzeptiert vorhandene Version-1-Aufträge weiterhin und zusätzlich Version-2-Aufträge ohne Wartungsfenster-Verweis. Erst danach dürfen `Promote` und Backup-Drills Version 2 senden.

Ein erfolgreicher Auftrag erzeugt dauerhaft in MinIO:

- das Request-Objekt unter `control/requests/`,
- das terminale Ergebnis unter `control/results/`,
- einen PostgreSQL-Custom-Dump im umgebungsgebundenen Präfix,
- redigierte Diagnose- und Prüfsummenevidenz.

Der Promote-Workflow akzeptiert das Backup nur, wenn Request-ID, Umgebung, Digest und Terminalstatus passen und das Dump-Objekt anschließend unabhängig verifiziert wurde. Reguläre Studio-Promotes verwenden ausschließlich den zentralen Backup-Agenten; ein temporärer Backup-Executor ist nicht mehr vorhanden.

## Backup-Drills

Die Workflows **Staging Backup Drill** und **Production Backup Drill** testen den Agenten ohne App-Deployment. Production benötigt die Freigabe des Environments `prod` und den passenden Staging-Nachweis. Ein Drill ersetzt weder Staging-Promotion noch Production-Promotion.

## Incident-Recovery

### App- oder Ingress-Fehler

1. Zielstack, erwarteten Digest und Zeitpunkt festhalten.
2. Service-Spec, Taskzustände, Netzwerke und Traefik-Labels read-only prüfen.
3. Bis zu 50 Erreichbarkeitsprüfungen im Abstand von zehn Sekunden ab dem abgeschlossenen Service-Update berücksichtigen.
4. Root-, alle expliziten Tenant-, Zertifikats- und Unknown-Host-Probes erneut ausführen.
5. Bei anhaltendem Fehler den vorherigen Digest als Recovery-Ziel festlegen.
6. Eine notwendige direkte Mutation auf genau den App-Service des Zielstacks begrenzen.
7. Danach vollständige Health-, Tenant-, Digest- und Netzprüfung wiederholen und einen Incident-Report unter `docs/reports/` anlegen.

Direkte Änderungen an Traefik, gemeinsamen Netzwerken oder fremden Stacks sind außerhalb eines explizit erweiterten Incident-Scopes verboten.

### Datenbankfehler nach Migration

- Keine automatische Down-Migration ausführen.
- Zuerst feststellen, ob App-Rollback und neue Datenbankversion kompatibel sind.
- Dump, SHA-256, Archivlesbarkeit und Zielumgebung des Promote-Backups prüfen.
- Restore ausschließlich in einem kontrollierten Wartungsfenster und nach expliziter Freigabe durchführen.
- Vor Umschalten der App Schema-Guard, App-DB-Principal und Tenant-Registry prüfen.

### Kontrollierter Vollrestore

Der einzige zulässige Aufrufpfad ist der manuell freigegebene GitHub-Workflow **Controlled Database Restore** (`database-restore.yml`). Direkte HTTPS-Aufrufe, `quantum-cli exec`, freie `pg_restore`-Kommandos und lokale Deploy-Skripte sind kein Restore-Vertrag. Der Workflow verlangt Umgebung, exakten MinIO-Objektschlüssel, kleingeschriebene SHA-256, Wartungsfensterreferenz, unveränderliches App-Image und dessen Git-Revision. Staging und Production werden unabhängig voneinander durch das jeweils gewählte GitHub Environment, umgebungsgebundene Secrets und eigene Nachprüfungen abgesichert.

Vor dem ersten Staging-Drill müssen pro Umgebung externe Swarm-Secrets für Restore-HMAC und Restore-Principal vorhanden sein. Dafür wird der manuell gestartete und durch das jeweilige GitHub Environment geschützte Workflow **Restore Infrastructure Bootstrap** (`restore-infrastructure-bootstrap.yml`) verwendet. Er legt ausschließlich fehlende `restore_<environment>_postgres_password`- und `restore_<environment>_signing_key`-Secrets über die Portainer-Docker-API an; vorhandene Secrets werden weder gelesen noch überschrieben. SSH-Zugriff auf den Swarm-Node ist nicht erforderlich.

Danach gleicht derselbe Workflow den Datenbank-Principal über einen temporären Swarm-One-shot-Job im internen Netz der Zielumgebung ab. Admin- und Restore-Passwort werden ausschließlich als externe Swarm-Secrets gemountet. Der Job wird nach erfolgreicher Evidenz wieder entfernt und entspricht idempotent folgendem Vertrag:

```sql
CREATE ROLE sva_restore LOGIN NOINHERIT PASSWORD '<aus Secret-Store>';
GRANT sva TO sva_restore;
GRANT pg_read_all_stats TO sva_restore;
```

In den GitHub Environments `staging` und `prod` müssen dafür `RESTORE_POSTGRES_PASSWORD` und `RESTORE_AGENT_SIGNING_KEY` hinterlegt sein. `QUANTUM_API_KEY` und `QUANTUM_ENDPOINT` stammen aus dem bereits geschützten Deployment-Kontext; die Portainer-Endpoint-ID wird daraus zur Laufzeit eindeutig aufgelöst. Rotation oder allgemeines Secret-Reconciliation sind bewusst nicht Bestandteil dieses Bootstrap-Workflows. Der reguläre Studio-Rollout bleibt unverändert der in `studio-rollout-process.md` definierte Promote-Pfad.

Der Principal erhält keine freie Host-, Datenbank- oder Rollenwahl. Der Agent wechselt für Sicherheitsdump und Objektwiederherstellung zum festen Schema-Owner `sva`. Nach `pg_restore` rekonstruiert er zusätzlich die fest allowlisteten Rechte des Runtime-Principals `sva_app` und der Rolle `iam_app`; keine dieser Identitäten stammt aus dem Request. Das Agent-Image verwendet einheitlich fest gepinnte PostgreSQL-18-Clientwerkzeuge. Damit bleiben auch bereits mit PostgreSQL 18 erzeugte Custom-Dumps wiederherstellbar; Backups und Restores dürfen nicht mit unterschiedlichen Client-Hauptversionen ausgeführt werden.

Die interne Implementierung prüft Requestform, erlaubte Felder, Version/Aktion, Umgebung, Datenbank-/Tenant-Bindung, Request-ID, Wartungsfensterreferenz, SHA-256, Objektpräfix, Pfadtraversal, den festen Waste-Import und Ablaufzeit an getrennten reinen Grenzen. Das ist keine zusätzliche Bedienoberfläche: Operatoren verwenden weiterhin ausschließlich die vorhandenen geschützten GitHub-Workflows. Die öffentliche Entscheidung bleibt boolesch, und ein abgelehnter Auftrag erreicht weder Replay-Persistenz noch Datenbankmutation.

Die geschützten GitHub Environments `staging` und `prod` benötigen zusätzlich `RESTORE_IAM_SMOKE_BASE_URL` als tenantgebundene Variable sowie `RESTORE_IAM_SMOKE_USERNAME` und `RESTORE_IAM_SMOKE_PASSWORD` als Secrets. Der Zugang dient ausschließlich dem Post-Restore-Smoke und darf nicht in Logs oder Evidenz erscheinen.

Ablauf:

1. GitHub Environment freigeben und Inputs revisionsfähig dokumentieren.
2. Der Workflow bindet Executor-Revision und unveränderliches Image an die gewählte Zielumgebung und setzt App sowie Provisioner auf null Replikate.
3. Der Agent lehnt aktive App-Sessions, Replay, falsche Umgebung, falsches Präfix, abgelaufene Requests, unbekannte Felder oder eine abweichende SHA-256 vor jeder Mutation ab.
4. Der Agent prüft `pg_restore --list` und die erforderlichen Goose-/IAM-Archiveinträge.
5. Der Agent akzeptiert den gleichen oder einen älteren Goose-Migrationsstand als den des Zielsystems; ein Dump mit neuerem, unbekanntem Schema wird abgelehnt.
6. Der Agent erzeugt einen neuen Custom-Dump, lädt ihn nach `safety-before-restore/`, lädt ihn erneut herunter und verifiziert seine SHA-256.
7. Erst danach entfernt der Agent die anwendungseigenen Schemas `public` und `iam` vollständig und startet den einmaligen Vollrestore. Dadurch blockieren Objekte neuerer Migrationen nicht die Wiederherstellung eines älteren Dumps. Fehler oder Timeout führen zu keinem automatischen Retry oder Gegenrestore.
8. Der Agent rekonstruiert zunächst die statischen `sva_app`-ACLs und prüft Goose-Version, IAM-Schema, `iam_app`-Mitgliedschaft, Datenbank-, Schema-, Tabellen- und Sequenzrechte sowie Registry. Alte Agent-Evidenz ohne `runtime-principal-reconciliation` und `runtime-principal-probe` wird vom Workflow abgelehnt.
9. Der Workflow migriert einen historischen Stand anschließend mit dem unveränderlich ausgewählten Studio-Image und führt danach den allgemeinen Bootstrap als abschließendes Principal-Reconcile aus.
10. Nur nach erfolgreicher DB-Evidenz startet der Workflow App und Provisioner wieder und fordert HTTP 200 für `health/live` und `health/ready`, einen erfolgreichen Runtime-Smoke mit Tenant-Login-Redirect sowie einen authentifizierten, nicht degradierten `/auth/me`- und `/iam/me/permissions?instanceId=<instanceId-aus-auth-me>`-Nachweis.
11. Schlägt ein Schritt nach der Stilllegung fehl, deployt der Workflow den gestoppten Stackvertrag erneut. Die App bleibt bis zu einer manuellen Recovery-Entscheidung stillgelegt.

MinIO hält Request, Sicherheitsdump-Metadaten und Agent-Ergebnis getrennt unter `control/restores/`. GitHub hält zusätzlich die redigierte Workflow-Evidenz. Weder Evidenz enthält Secrets, SQL-Inhalte oder Datenbankdaten. Keycloak wird nicht verändert; erkannter Drift wird ausschließlich über die vorhandenen IAM-Reconcile-Pfade behandelt.

### Wiederholbarer Restore-Ablauf für fehlende Runtime-ACLs

Dieser Ablauf gilt, wenn ein fachlich korrekter Dump ohne ACLs wiederhergestellt wurde und die Anwendung anschließend beispielsweise `permission denied for schema iam`, leere `permissionActions` oder `permissionStatus: degraded` meldet:

1. Exakten Dump-Objektschlüssel und die separat berechnete kleingeschriebene SHA-256 bestimmen. Zeitstempel oder Dateiname allein reichen nicht als Identität.
2. Prüfen, welches unveränderliche App-Image aktuell im Ziel-Stack läuft, und dessen OCI-Revision als `change_head` verwenden. Der Restore-Workflow lehnt ein anderes Image vor der Mutation ab.
3. Sicherstellen, dass der aktuelle Backup-Agent die Restore-Evidenz `runtime-principal-reconciliation` und `runtime-principal-probe` erzeugt. Ein älterer Agent kann einen ACL-losen Dump zwar einspielen, den Runtime-Zugriff aber nicht belastbar reparieren.
4. **Controlled Database Restore** für genau eine Zielumgebung starten. Erforderlich sind `environment`, `source_object_key`, `source_sha256`, `maintenance_window`, `image_ref` und `change_head`. Eine Run-ID oder Evidenz der anderen Umgebung ist weder erforderlich noch zulässig.
5. Das GitHub Environment der Zielumgebung freigeben und den Lauf bis einschließlich Restore, Migration, Principal-Reconciliation, Neustart, Runtime-Smoke und authentifiziertem IAM-Smoke beobachten.
6. Abschließend mit einer bestehenden Sitzung prüfen, dass `/auth/me` HTTP 200 liefert, `permissionStatus` gleich `ok` ist und `permissionActions` nicht leer ist. Außerdem muss `/iam/me/permissions?instanceId=<instanceId-aus-auth-me>` HTTP 200 liefern.

Der authentifizierte Smoke übernimmt `instanceId` aus `/auth/me`; ein Aufruf von `/iam/me/permissions` ohne diesen Queryparameter ist kein gültiger Berechtigungsnachweis.

### Recovery nach fehlgeschlagener Nachprüfung

Ein Fehler nach Beginn des Restores führt absichtlich erneut zum gestoppten Stackvertrag. Die grünen Einzelschritte bleiben dabei aussagekräftig: Sind Restore, Migration und Principal-Reconciliation erfolgreich und scheitert erst ein nachgelagerter HTTP-/Ingress-Smoke, darf nicht automatisch erneut restored werden.

Für diesen Fall:

1. Fehlerklasse und letzten erfolgreichen Schritt im Restore-Run feststellen.
2. Bei einem ausschließlich externen Runtime-/Ingress-Fehler den bestehenden, unveränderten Live-Digest über **Promote** mit `migration_mode=assert-none` und `bootstrap_mode=assert-none` wieder ausrollen. `image_ref`, `change_base` und `change_head` müssen exakt aus der ursprünglichen Build-/Promote-Evidenz dieses Digests übernommen werden; `change_head` ist die attestierte OCI-Revision. Die Commit-Grenzen nicht während des Incidents raten oder aus dem aktuellen `main` ableiten.
3. `health/live`, `health/ready` und den betroffenen Tenant-Host prüfen.
4. Den fachlichen IAM-Nachweis über `/auth/me` und `/iam/me/permissions?instanceId=<instanceId-aus-auth-me>` nachholen.

Wichtig: Der auf `main` laufende Restore-Smoke kann mehr explizite Tenant-Hosts kennen als ein älteres, weiterhin gebundenes Production-Image. Ein Fehler für einen solchen neuen Host widerlegt nicht die zuvor erfolgreiche Datenbank- und ACL-Reparatur. Er erfordert zunächst den beschriebenen Recovery-Promote und anschließend einen regulären Rollout des neueren Images über den kanonischen Build-/Promote-Pfad.

## DNS- und TLS-Prüfung

Root- und Wildcard-DNS jeder Umgebung müssen auf denselben vorgesehenen Swarm-Ingress zeigen. Extern freigegeben sind trotzdem nur die expliziten `Host(...)`-Regeln mit konkretem Einzelzertifikat. Die Backup-Hosts müssen denselben verifizierten Ingress erreichen. DNS- oder TLS-Abweichungen werden diagnostiziert, aber nicht durch spontane Traefik-Änderungen im App-Rollout behoben.

## Secrets und Evidenz

- Keine vollständigen Service-Environments, `.env`-Dateien oder Secret-Inhalte ausgeben.
- Reports enthalten nur Digest, Stack, Service-/Task-ID, Status, Zeitpunkte und redigierte Fehlerklassen.
- Lokale `*.local.vars` bleiben ignoriert.
- MinIO-ETags sind keine kryptografischen Prüfsummen; maßgeblich ist die separat berechnete SHA-256-Prüfung nach erneutem Download.

## Eskalation

| Fall                                 | Primärer Kanal                 | Zusätzlicher Kanal             |
| ------------------------------------ | ------------------------------ | ------------------------------ |
| Betriebsstörung ohne sensitive Daten | `operations@smart-village.app` | bereinigtes GitHub Issue       |
| Sicherheits- oder DSGVO-Vorfall      | `security@smart-village.app`   | `operations@smart-village.app` |

## Referenzen

- Regulärer Rollout: [`studio-rollout-process.md`](../guides/studio-rollout-process.md)
- Deployment-Überblick: [`deployment-overview.md`](./deployment-overview.md)
- Architektur: [`07-deployment-view.md`](../architecture/07-deployment-view.md)
- Backup-ADR: [`ADR-048`](../adr/ADR-048-zentraler-backup-agent-mit-gehaertetem-https-trigger.md)
- Monitoring: [`monitoring-stack.md`](../development/monitoring-stack.md)
- Incident Response: [`incident-response.md`](./incident-response.md)
- Abgeschlossener Production-IAM-Restore vom 1. August 2026: [`production-iam-restore-2026-08-01.md` im Repository](https://github.com/smart-village-solutions/sva-studio/blob/main/docs/reports/production-iam-restore-2026-08-01.md)
