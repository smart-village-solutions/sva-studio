# Kanonischer Studio-Rollout für zentrale Umgebungen und Kassel-Standalone

Status: **verbindlicher Betriebsvertrag**

Dieses Dokument legt die verbindlichen Rolloutpfade fest. Für die zentralen Studio-Umgebungen Dev, Staging und Production sind die Workflows [Build](../../.github/workflows/build.yml) und [Promote](../../.github/workflows/promote.yml) maßgeblich. Das Kasseler SSF-Image entsteht ausschließlich im getrennten, manuell gestarteten [Build SSF](../../.github/workflows/build-ssf.yml); für die eigenständige Installation gilt danach der ausdrücklich zugelassene [Standalone-Pfad](#kassel-standalone-zugelassener-rolloutpfad). Andere Runbooks dürfen diese Vorgaben konkretisieren sowie Diagnose, Recovery oder Infrastrukturaufbau beschreiben, aber keine weiteren Deploymentpfade freigeben.

Die folgenden Abschnitte von „Unveränderliche Grundregeln“ bis einschließlich „Diagnose und Recovery“ beschreiben den zentralen Promote-Pfad unter `*.smart-village.app`. Seine GitHub-Environments, Swarm-Ziele und Staging-Paritätsnachweise gelten nicht für Kassel; dort gelten die im Standalone-Abschnitt festgelegten Prüfungen.

## Unveränderliche Grundregeln

- Ein App-Image wird genau einmal gebaut und anschließend über seinen SHA-256-Digest durch die Umgebungen befördert.
- Ausschließlich `.github/workflows/build.yml` darf das reguläre Studio-App-Image veröffentlichen; frühere Image-Build-/Release-Preparation-Workflows sind entfernt.
- Dev folgt automatisch auf einen erfolgreichen Push nach `main`.
- Staging wird vor Production mit demselben Digest vollständig verifiziert.
- Production wird ausschließlich manuell über das geschützte GitHub-Environment `prod` freigegeben.
- `auto` ist ausschließlich in Dev zulässig. Staging und Production verwenden `assert-none` oder `run`.
- Vor jedem Deployment nach Staging oder Production muss ein erfolgreich verifiziertes PostgreSQL-Backup vorliegen. Sobald `WASTE_POSTGRES_BACKUP_ENABLED=true` gesetzt ist, gilt dieses Gate getrennt für `sva_studio` und das vollständige Registry-Inventar aller `ready`- oder `disabled`-Waste-Tenant-Datenbanken. Sobald `SSF_POSTGRES_BACKUP_ENABLED=true` gesetzt ist, wird zusätzlich die getrennte Datenbank `sva_studio_ssf` als eigenes Ziel gesichert und verifiziert.
- Backup, Migration, Bootstrap, Postconditions und Verifikation sind fail-closed: Ein Fehler blockiert alle nachfolgenden mutierenden Phasen.
- Secrets kommen ausschließlich aus dem jeweiligen GitHub-Environment. Sie werden weder in Workflow-Inputs noch in Logs, Reports oder Dokumentation geschrieben.
- `REDIS_SNAPSHOT_HMAC_SECRET` liegt je Umgebung als eigenständiges GitHub-Environment-Secret vor, wird vor jeder Mutation auf Mindeststärke geprüft und ausschließlich beim Stack-Render an die App übergeben. Es ist nicht Bestandteil von `APP_CONFIG` und darf nicht zwischen Dev, Staging und Production wiederverwendet werden.
- `STUDIO_JOB_WORKER_DB_PASSWORD` liegt in jedem GitHub Environment (`dev`, `staging`, `prod`) als eigenständiges Environment-Secret vor. Der Promote-Workflow fügt es der temporären Rollout-Konfiguration hinzu; das bestehende Secret `APP_CONFIG` bleibt unverändert. Der Bootstrap verwendet den Wert für den dedizierten Principal `sva_job_worker`; App und Provisioner benötigen ihn ausschließlich für ihre jeweilige Worker-Lane. Er muss mindestens 32 Zeichen lang sein und darf nicht mit `APP_DB_PASSWORD` oder `POSTGRES_PASSWORD` identisch sein.
- Direkte Portainer-Änderungen, Docker-Service-Updates, rohe `quantum-cli stacks deploy/update`-Aufrufe und `env:release:studio:local` sind kein regulärer Rolloutpfad.

## Umgebungsvertrag

<!-- prettier-ignore -->
| Umgebung | Stack | Root-URL | Auslösung | Modi | Backup |
| --- | --- | --- | --- | --- | --- |
| Dev | `studio-dev` | `https://studio-dev.smart-village.app` | automatisch nach erfolgreichem Build auf `main` | `migration_mode=auto`, `bootstrap_mode=auto` | kein Promote-Backup |
| Staging | `studio-staging` | `https://studio-staging.smart-village.app` | manuell über `Promote`, geschützt durch das Environment `staging` | `assert-none` oder `run` | vor jedem Deployment verpflichtend |
| Production | `studio` | `https://studio.smart-village.app` | manuell über `Promote`, geschützt durch das Environment `prod` | `assert-none` oder `run` | vor jedem Deployment verpflichtend |

## Explizite Tenant-Hostfreigabe

Die Registry-Aktivierung allein veröffentlicht keinen Tenant. Bis zu einer separat freigegebenen Wildcard-TLS-Lösung müssen drei unabhängige Gates erfüllt sein:

1. Der vollständige Tenant-Host steht explizit in der Traefik-v1- und Traefik-v2+-Regel der Compose-Datei der Zielumgebung.
2. Die Änderung läuft mit dem regulären `Build`-/`Promote`-Pfad aus; der Tenant-Erstellungsprozess verändert Traefik nicht direkt.
3. Ein gezielter Tenant-Abnahmesmoke nach der Traefik-Änderung weist HTTPS mit einem für den konkreten Host gültigen Einzelzertifikat sowie einen Login-Redirect mit demselben Rückkehr-Host nach. Dieser Nachweis gehört zur Tenant-Freigabe, nicht zum App-Promote.

Dev veröffentlicht zusätzlich `de-teststadt-dev.studio-dev.smart-village.app`, `dev-mcp-smoke.studio-dev.smart-village.app`, `readiness-smoke-20260927.studio-dev.smart-village.app` und `demo.studio-dev.smart-village.app`, Staging zusätzlich `de-studio-sandbox.studio-staging.smart-village.app`, `readiness-smoke-20260927.studio-staging.smart-village.app`, `demo.studio-staging.smart-village.app` und `st-magdeburg.studio-staging.smart-village.app`. Die Production-Liste ist versioniert in `deploy/compose.prod.yaml`. Ergänzungen und Entfernungen an dieser Liste sind normale Konfigurationsänderungen und dürfen erst nach erfolgreichem Promote und Smoke in der Registry als extern betriebsbereit behandelt werden. Wildcard-DNS ist kein Freigabenachweis.

Die Backup-Endpunkte und Buckets sind fest an die Zielumgebung gebunden:

| Umgebung   | Endpoint                                                                  | Bucket                        |
| ---------- | ------------------------------------------------------------------------- | ----------------------------- |
| Staging    | `https://backup-studio-staging.smart-village.app/_ops/backup/v1/requests` | `studio-db-backup-staging`    |
| Production | `https://backup-studio.smart-village.app/_ops/backup/v1/requests`         | `studio-db-backup-production` |

Der zentrale Agent akzeptiert nur den engen, OIDC- und HMAC-gesicherten Vertrag `backup-and-verify`. Er stellt keine Remote-Shell bereit. Der S3-kompatible Speicher ist MinIO unter `https://fileserver.smart-village.app`; AWS CLI und S3 SDK dienen lediglich als kompatible Clients.

`Promote` trennt Workflow-Steuerung und Release-Quellstand durch zwei vollständige Git-Checkouts. Der normale Workspace enthält `change_head` mit vollständiger Historie; `${{ github.workflow_sha }}` liegt mit Tiefe 1 unter `.promote-controller/`. Fehlerklassifikation, Evidenz und die controllerseitigen Remote- und Konvergenzprüfungen laufen aus dem Controller-Checkout. Releaseverträge wie Image- und Deploy-Contract sowie Compose-Dateien, Runtime-Profile, Diff-Auswertung, One-shot-Jobs und Deploy-Render bleiben an den Release-Workspace gebunden. Ein fehlgeschlagener Release-Checkout wird fail-closed im Source-Contract klassifiziert, nachdem Controller und dessen Node-Runtime verfügbar sind. Abhängigkeiten werden genau einmal im Release-Workspace installiert; eine manuelle Controller-Dateiliste oder ein zweiter Installationsschritt existiert nicht.

## Gemeinsamer ClamAV-Dienst als vorbereitende Infrastruktur

Der manuell gestartete Workflow `ClamAV Rollout` richtet ausschließlich den dedizierten Stack `studio-clamav` auf dem SVA-Endpoint ein. Er verwendet das geschützte Environment `prod`, das im Compose-Vertrag gepinnte Scanner-Image, genau eine Replik und persistente Signaturen. Es wird kein Port veröffentlicht. Der Workflow wartet auf geladene Signaturen und genau einen laufenden Scanner; seine Status-Evidenz enthält keine Service-Environments oder Zugangsdaten.

Dieser Infrastruktur-Schritt aktiviert keinen Upload-Scan und verändert keine App-Stacks. Die anschließende Anbindung und Aktivierung einer Umgebung bleiben an deren versionierte Konfiguration, Betriebsabnahme und den nachfolgend definierten Build-/Promote-Pfad gebunden. Bei einer ersten Einführung wird der Scanner vor den Verbraucheränderungen bereitgestellt, damit automatische Dev-Promotes nicht auf ein fehlendes Netzwerk oder Signaturvolume treffen. Die bestehende Netzauswahl für isolierte Datenbankjobs darf das zusätzliche Scanner-Overlay nicht als Datenbanknetz wählen; Candidate, Migration, Bootstrap, Backup und Restore bleiben am internen Netz der jeweiligen Umgebung.

## Phase 1: Image bauen und Dev aktualisieren

Ein Push nach `main` startet [Build](../../.github/workflows/build.yml):

1. Finales Node-Runtime-Artefakt verifizieren.
2. Genau ein App-Image für `linux/amd64` bauen und nach GHCR pushen.
3. Imagevertrag und OCI-Revision binden.
4. `Promote` für `dev` mit dem vom Build ausgegebenen SHA-256-Digest und beiden Modi `auto` aufrufen.
5. Die OCI-Revision des tatsächlich live konfigurierten App-Images als effektive Deploy-Basis auflösen und Migration sowie Bootstrap anhand dieses vollständigen Diffs unabhängig bewerten. `github.event.before` bleibt nur die deklarierte Aufrufgrenze und darf eine ausgefallene Zwischen-Promotion nicht aus dem Risikobereich entfernen.
6. Erforderliche One-shot-Jobs vor dem App-Deploy ausführen.
7. Nur nach erfolgreichen Gates den Stack `studio-dev` aktualisieren.

Dev ist die schnelle Integrationsstufe. Der fehlende Datenbank-Backup-Schritt ist bewusst auf Dev begrenzt und darf nicht auf Staging oder Production übertragen werden.

### Grype-Bericht prüfen

Der Job `Scan Studio image with Grype` scannt das veröffentlichte Studio-Standardimage für `linux/amd64` über den SHA-256-Digest aus demselben Build. Er läuft parallel zur Image-Verifikation. Schwachstellentreffer erscheinen als Warnung und der automatische Dev-Promote folgt weiterhin der Image-Verifikation. Technische Scanfehler erscheinen als Jobfehler.

1. Im GitHub-Actions-Lauf **Build** unter **Artifacts** das Artefakt `studio-grype-<Run-ID>-<Versuch>` herunterladen. Es enthält den vollständigen Bericht `grype-studio.json` und bleibt 30 Tage verfügbar.
2. Unter `source.target.userInput` den gescannten Digest prüfen und mit dem Build-Digest abgleichen. Für die erste Sichtung lassen sich kritische und hohe Treffer mit Paket, installierter Version und verfügbaren Fix-Versionen ausgeben.

   ```bash
   jq -r '.matches[]
     | select(.vulnerability.severity == "Critical" or .vulnerability.severity == "High")
     | [.vulnerability.severity, .vulnerability.id, .artifact.name,
        .artifact.version, ((.vulnerability.fix.versions // []) | join(", "))]
     | @tsv' grype-studio.json
   ```

3. Für relevante Treffer das Paket und den betroffenen Versionsbereich mit dem Original-Advisory abgleichen. Bestätigte Befunde nach der [Sicherheitsrichtlinie](../governance/security-policy.md#bekannte-befunde-und-akzeptierte-ausnahmen) bearbeiten. Fehlzuordnungen bleiben im Rohbericht sichtbar.
4. Bei einem technischen Fehler das Log des Scan-Jobs prüfen. Fehlt der Bericht, gilt der Scan für diesen Versuch als fehlgeschlagen. Den fehlgeschlagenen Job nach Behebung der Ursache im selben Build erneut ausführen und den neuen Bericht anhand von Digest und Versuch prüfen.

### Versioniertes Release und Prod-basierter Hotfix

Ein stabiles `studio-vX.Y.Z`-Tag bezeichnet den zuvor anhand von Live-Digest, OCI-Revision und Config-Revision belegten Production-Commit. Ein Beta-Tag ist ein Pre-release und belegt nur den tatsächlich in Staging geprüften Digest. GitHub-Release-Notes und der sichtbare Studio-Changelog werden aus den im jeweiligen Image enthaltenen nutzerrelevanten Einträgen erstellt und vor Veröffentlichung redaktionell geprüft. Ein Release-Text allein ist kein Deploy-Nachweis.

Ein Hotfix-Zweig `hotfix/...` beginnt beim belegten stabilen Production-Tag. Vor dem Build wird der vollständige Diff zum Production-Tag geprüft; noch nicht ausgelieferte `main`-Features dürfen nicht in den Hotfix gelangen. Der vorhandene `Build` wird auf dem aktuellen `main`-Controller manuell mit `mode=hotfix`, `hotfix_base_tag`, vollständigem `hotfix_ref` und exaktem `hotfix_sha` gestartet. Der Controller prüft den unveränderten Remote-Ref, die Abstammung vom annotierten Tag und dass dieser Tag die exakte gemeinsame Git-Basis von Hotfix-Quelle und Main-Controller ist. Studio- und Backup-Agent-Image werden mit dem Hotfix-Quell-SHA gebaut; ihre unveränderlichen Digests und der erfolgreiche Verifikationslauf werden als Build-Evidenz gebunden. Der Hotfix-Build verschiebt keinen `latest`-Alias und startet keinen Dev-Promote. Vor dem Build muss auch der alte Quellstand die releasegebundene Changelog-Auswahl im gebauten Artefakt beherrschen; nötigenfalls gehört die kleinste Korrektur auf den Hotfix-Zweig.

Der vollständige [App-E2E-Lauf](../../.github/workflows/app-e2e.yml) wird vom aktuellen `main`-Controller mit `mode=hotfix` und denselben Tag-, Ref- und SHA-Eingaben gestartet. Für Staging benötigt `Promote` den exakten `hotfix_build_run_id` und `hotfix_e2e_run_id`. Beide Runs müssen terminal erfolgreich sein und Controller-SHA, Quell-SHA, Ref, Tag und Run-Versuch belegen. Ein gewöhnlicher manueller, Nightly- oder PR-Lauf ist kein Ersatz.

Für den Wechsel eines gemeinsam genutzten Staging von einer neueren Beta auf den Prod-basierten Hotfix gilt `source_kind=hotfix`, `line_switch=beta-to-hotfix`, `change_base=<Production-Basistag>`, `change_head=<Hotfix-SHA>` und beide One-shot-Modi `run`. Vor jeder Mutation müssen die tatsächliche Staging-Live-Revision und Production-Baseline, die bisherige Beta-Parität, der vollständige direkte Live→Ziel-Diff, die gebundene Config-Revision, die benötigten Secret-Referenzen und die Vorwärtskompatibilität des vorhandenen Schemas nachgewiesen sein. Die Secret-Referenzen werden gegen die redigierte Evidenz des passenden erfolgreichen Staging-Promote-Versuchs gebunden; fehlt sie oder weicht sie ab, gilt **STOP** vor Backup und Mutation. Ein neuerer Migrationsledger allein reicht nicht. Der normale Candidate-Preflight, Backup, One-shots, Postconditions, Konvergenz, Smokes und neue Staging-Parität bleiben verpflichtend.

Production erhält ausschließlich denselben in Staging mutierend geprüften Hotfix-Digest durch den geschützten `Promote` mit `source_kind=hotfix` und Production-Freigabe. Vorher werden Live-Baseline und Staging-Parität erneut geprüft. Der aktuell laufende Staging-Digest muss dem Production-Zieldigest entsprechen; ein Rückwechsel auf Beta entwertet die frühere Hotfix-Parität. Ein späterer Rückwechsel auf den bisherigen Beta-Digest verwendet `source_kind=main`, `line_switch=hotfix-to-beta`, den vollständigen direkten Diff, erneute Schema-/Config-Prüfung und einen neuen mutierenden Staging-Lauf; die alte Beta-Parität wird nicht wiederverwendet. Der Hotfix und sein ursprünglicher Changelog-Eintrag werden anschließend auf `main` übernommen, damit das nächste reguläre Release die Änderung nicht erneut ankündigt.

### Cutover des Tenant-Provisioning-Vertrags auf Snapshot 3.0

Der Provisioner läuft in allen drei Umgebungen mit genau einer Replik und wird
mit `order: stop-first` ersetzt. Damit arbeiten während Upgrade oder Rollback
niemals zwei Provisioner-Digests gleichzeitig. Neu angelegte Tenant-Läufe
verwenden Snapshot-Version `3.0`; ein Worker des vorherigen Vertrags akzeptiert
ausschließlich `2.0` und bricht einen neuen Lauf deshalb vor der
Schrittausführung fail-closed ab. Der aktuelle Worker liest bestehende
`2.0`-Läufe weiter, führt einen übernommenen Schritt `activate` aber nur noch
bis `validated`.

Vor einem Rollback auf einen Digest mit dem alten Aktivierungsvertrag muss die
folgende read-only Inventur für die Zieldatenbank null Zeilen liefern:

```sql
SELECT id, instance_id, status, step_key
FROM iam.instance_provisioning_runs
WHERE operation = 'create'
  AND snapshot_version IN ('2.0', '3.0')
  AND completed_at IS NULL
  AND status IN ('requested', 'provisioning', 'validated');
```

Andernfalls gilt **STOP**: Der aktuelle Digest bleibt aktiv, bis diese Läufe
terminal und ohne automatische Aktivierung abgeschlossen sind. Die Inventur
ist Diagnose innerhalb des kanonischen `Promote`-Pfads; sie autorisiert weder
ein direktes Stack-Update noch eine Datenmutation. Der erfolgreiche
Swarm-Nachweis muss für den Provisioner genau eine laufende Replik des
Zieldigests zeigen.

## Phase 2: Denselben Digest nach Staging promoten

Der manuelle Workflow [Promote](../../.github/workflows/promote.yml) erhält:

- `environment=staging`
- den aus dem erfolgreichen Build stammenden Image-Ref beziehungsweise Digest
- `change_base` und `change_head` des tatsächlich im Image enthaltenen Änderungsbereichs
- je nach Diff `migration_mode` und `bootstrap_mode` als `assert-none` oder `run`

`assert-none` ist kein Skip: Sobald der Diff ein entsprechendes Risiko enthält, bricht das Gate ab. Dann muss der betreffende Modus bewusst auf `run` gesetzt werden.

Die Reihenfolge ist unveränderlich; nicht angeforderte One-shot-Jobs und deren Postconditions werden übersprungen:

1. Inputs, beide revisionsgebundenen Git-Checkouts, Image-Digest und OCI-Revision validieren. Der Source-Contract verlangt, dass Workspace-HEAD exakt `change_head` entspricht und `change_base` dessen Vorfahr ist.
2. Vorherigen Live-Digest und dessen OCI-Revision erfassen; nur diese Revision ist die effektive Basis der Diff-Gates.
3. Signierten Backup-Auftrag an den Staging-Agenten senden; bei aktiviertem Waste- beziehungsweise SSF-Backup anschließend getrennte Aufträge mit `database: "waste"` beziehungsweise `database: "ssf"` ausführen. Der Agent entdeckt das vollständige Waste-Tenant-Inventar selbst und behandelt die installationsweite SSF-Plugin-Datenbank als separates statisches Ziel.
4. Terminales Ergebnis aus MinIO abwarten und das Dump-Objekt unabhängig per S3-`HEAD` verifizieren.
5. Migration ausführen, falls angefordert.
6. Bootstrap ausführen, falls angefordert.
7. Postconditions gegen die bereits validierte Remote-Zielkonfiguration prüfen. Pflichtschlüssel und Werte prüft zuvor verbindlich `build authoritative remote config`; Candidate-Preflight, Postconditions und Deploy verwenden dieselbe erzeugte Konfiguration. Der Predeploy-Doctor ergänzt Readiness-, Datenbank-, Schema-, Auth- und Secret-Prüfungen. Er verwendet weder den lokalen Profilvalidator noch den Livevergleich gegen den alten App-Container und ist isoliert kein vollständiger Konfigurationsnachweis.
8. App-Stack `studio-staging` aktualisieren.
9. Swarm-Service-Updates und alle Services mit gewünschten Replicas terminal auswerten. Pausierte Updates oder fehlgeschlagene Tasks blockieren vor HTTP.
10. Erst nach erfolgreicher Swarm-Konvergenz den Release-Runtime-Smoke für Root-Host und einen unbekannten Host sowie den Live-Digest verifizieren. Der Doctor vergleicht in dieser Postdeploy-Phase die vollständigen erwarteten Runtime-Flags mit dem laufenden Container; Abweichungen blockieren den Abschluss. Tenant-Hosts und ihre TLS-/Login-Verträge werden bei Tenant-Aktivierung und durch gezielte operative Smokes geprüft, nicht als Release-Gate.
11. Redigierte Staging-Paritätsevidenz für genau diesen Digest schreiben.

Migration und Bootstrap führen im jeweiligen One-shot denselben IAM-Datenbank-Verifier aus, den auch Container-Boot und `health/ready` verwenden. Der Verifier vergleicht den höchsten angewendeten Goose-Ledgerstand mit dem im Zielimage enthaltenen Migrations-Head und prüft anschließend die kritischen Tabellen, Spalten, Indizes und RLS-Verträge. `migration_drift` und `schema_drift` bleiben getrennte, maschinenlesbare Fehlerursachen; beide blockieren den nächsten Rolloutschritt. Ein neuerer Datenbankstand als der Image-Head wird akzeptiert, damit ein App-Rollback nach einer vorwärtskompatiblen Migration möglich bleibt.

Der Studio-Migrations-One-shot aktiviert den Waste-Schritt explizit mit `WASTE_TENANT_MIGRATIONS_ENABLED=true`; generische Runtime-Profile bleiben unabhängig von Waste-Secrets. Er wendet zuerst die versionierten Goose-Migrationen auf `sva_studio` an, aktualisiert anschließend das interne `graphile_worker`-Schema mit demselben privilegierten Migrationsprincipal und verarbeitet danach die Waste-Tenant-Migrationen. Erst nach erfolgreichem Abschluss reconciliert der separate Bootstrap die getrennten Rechte für `sva_app` und `sva_job_worker`; die laufende App führt keine Graphile-Migrationen aus. Der Waste-Schritt liest das vollständige Registry-Inventar aller `ready`- und `disabled`-Waste-Tenant-Datenbanken und wendet je Datenbank ausschließlich noch nicht protokollierte, im Zielimage versionierte Waste-Migrationen an. Datenbanknamen werden erneut aus der Instanz-ID abgeleitet und müssen exakt mit der Registry übereinstimmen. Jede Tenant-Datenbank führt ihren Stand in `public.sva_waste_schema_migrations`; die ausstehenden SQL-Schritte, ihre Verifikation und der Ledger-Eintrag laufen gemeinsam in einer Transaktion nach transaktionslokalem Wechsel in die jeweilige Owner-Rolle.

Ist `SSF_PLUGIN_DATABASE_ENABLED=true`, bereitet derselbe Migrations-One-shot zusätzlich `sva_studio_ssf` vor, wendet ausschließlich die im Image enthaltenen Migrationen aus `packages/plugin-ssf/migrations` an und reconciliert getrennte Login-Principals für Tenant-Runtime und Root-Administration. Datenbanknamen, Principals und Secrets liefert der bestehende autoritative Remote-Konfigurationsvertrag; die laufende App erhält `SVA_STUDIO_SSF_DATABASE_URL` für Laufzeit-Lesezugriffe und `SVA_STUDIO_SSF_ROOT_DATABASE_URL` ausschließlich für Systemkonfigurations-Schreibzugriffe. Die getrackten Profile setzen sowohl Datenbank- als auch Runtime-Freigabe auf `false`. Eine Aktivierung erfordert deshalb eine bewusste Konfigurationsänderung und bleibt bis zur verifizierten IAM-Projektionsrevision fachlich fail-closed.

Der Schema-Builder für neue Waste-Tenants wird nicht auf Bestandsdatenbanken wiederholt. Destruktive Änderungen benötigen eine eigene Migration mit Preflight und expliziter Freigabe. Namensdrift, ein nicht lesbares Provisioner-Secret, SQL-Fehler oder eine fehlgeschlagene Verifikation rollen die aktuelle Tenant-Transaktion zurück und beenden den One-shot rot, bevor Bootstrap oder App-Deploy beginnen. Bereits erfolgreich migrierte andere Tenant-Datenbanken bleiben committed und werden bei einem Wiederanlauf anhand ihres Ledgers übersprungen und erneut verifiziert.

Der Bootstrap-Reconcile liest den im Release-Image kompilierten kanonischen Permission-Katalog. Für jeden vorhandenen aktiven Tenant der Instanz-Registry legt er fehlende aktive Core-Permissions sowie Permissions der bereits zugewiesenen Module an und ergänzt die standardmäßig vorgesehenen `system_admin`-Grants. Der Pfad ist additiv: Er löscht weder Permission-Definitionen noch Grants aufgrund einer Katalogentfernung. Die erfolgreiche Ausführung erzeugt pro Tenant das Audit-Ereignis `instance_permission_catalog_reconciled`; dessen Zähler sind Bestandteil der Rollout-Evidenz.

Nur ein insgesamt erfolgreicher mutierender Staging-Lauf erzeugt die für eine mutierende Production-Promotion gültige Paritätsevidenz.

## Phase 3: Denselben Digest nach Production promoten

Production verwendet denselben Workflow und denselben bereits in Staging geprüften Digest. Zusätzlich gelten:

- Das GitHub-Environment `prod` muss ausdrücklich freigegeben werden.
- Für genau den Zieldigest muss die erfolgreiche Evidenz eines abgeschlossenen mutierenden Staging-Laufs vorliegen.
- Vor der ersten Production-Mutation muss der Production-Backup-Agent ein erfolgreiches und anschließend unabhängig verifiziertes Backup liefern.

Danach gilt dieselbe Reihenfolge wie in Staging: Backup → Migration → Bootstrap → Postconditions → App-Deploy → Runtime-Smoke → Digest-Prüfung.

Auch ein reines App-Deployment mit beiden Modi `assert-none` beginnt mit einem erfolgreich verifizierten Datenbank-Backup.
Migrationen, Bootstraps und Backups benötigen keinen Wartungsfenster-Verweis. Die technische Audit-Kette besteht aus GitHub-Run-ID, Commit, unveränderlichem Ziel-Digest, Environment-Freigabe, Backup-Ergebnis, Staging-Parität und den redigierten Evidenzartefakten.

### Tourstatus-Cutover für Waste-Tenants

Der Wechsel von `waste_tours.active` auf `status` nutzt den oben beschriebenen Studio-Build-/Promote-Pfad. Die öffentliche Waste-Web-App wird über ihren [eigenen Releasepfad](../operations/public-waste-web-release-runbook.md) aktualisiert; beide Verbraucher greifen auf dasselbe tenantbezogene Waste-Schema zu.

Vor einer Promotion sind je Zielumgebung der laufende Studio-Digest, der tatsächlich laufende Public-Waste-Image-Tag je Zielstack und das Inventar der `ready`- und `disabled`-Waste-Tenants festzuhalten. Der verifizierte PostgreSQL-Backup-Nachweis muss alle betroffenen Tenant-Datenbanken abdecken. Pro Tenant sind der vorhandene Migrationsledger und die Verteilung von `active` und, soweit bereits vorhanden, `status` lesend zu erfassen. Nach der Expand-Migration müssen der Ledger-Eintrag `20260915_01_add_waste_tour_status` sowie `waste_tours.status` samt Constraint und Index nachweisbar sein. Fehlende oder widersprüchliche Postconditions stoppen den Cutover; eine allgemeine Health-Antwort genügt nicht.

Der Studio-Digest wird mit der befristeten `active`-/`status`-Synchronisierung durch Dev, Staging und Production befördert. Danach wird Public-Waste je Ziel über seinen versionierten Release aktualisiert. Nach jedem Schritt sind Digest beziehungsweise Tag, Migrationsledger und Schema-Postconditions erneut abzulesen. Ein kontrollierter Wechsel `published` nach `draft` oder `archived` muss im Studio gespeichert, aus öffentlicher Suche, Kalender, PDF und iCal ausgeschlossen und nach erfolgreicher Reconciliation aus dem Mainserver entfernt sein. Ausstehende Erinnerungen für den entfallenen Termin dürfen nicht versendet werden; `published` bleibt weiterhin sichtbar. Diese fachlichen Browser- und Verbraucherprüfungen sind je Ziel getrennt vom technischen Deploy-Erfolg zu dokumentieren.

Bei einem fehlgeschlagenen Schema- oder Daten-Readback wird vor der nächsten Promotion gestoppt. Während der Expand-Phase ist nur ein nachweislich kompatibler älterer App-Digest als Rollback-Kandidat zulässig; eine bereits ausgeführte Datenmigration wird durch ein Image-Rollback nicht rückgängig gemacht. Die Entfernung von Trigger, `active`-Spalte und Legacy-Index ist ein eigener späterer Contract-Release nach dokumentierter Umstellung beider Verbraucher in Production und repositoryweitem Restmengencheck. Nach dem Spaltenabbau benötigt ein Rollback einen separat geprüften Wiederherstellungsplan.

## Konvergenz und Erfolgsdefinition

Vor der ersten Mutation erzeugt der repository-lokale Remote-Config-Builder immer das autoritative Deploy-Bundle. Nicht-sensitive Werte stammen ausschließlich aus `config/runtime/remote/<umgebung>.vars`; lokale `*.local.vars` sind als Remote-Quelle technisch gesperrt. Geschützte Werte und externe Secret-Namen müssen im GitHub-Environment-Secret `PROMOTE_CONFIG_OVERRIDES` vorliegen. Ausnahmen: `BUS_API_ADMIN_TOKEN` kann in jedem GitHub-Environment (`dev`, `staging`, `prod`) als separates Secret gepflegt werden. Der Builder übernimmt es vor der Validierung ausschließlich als Bus-Admin-Token in das Deploy-Bundle; ein separater Wert hat Vorrang vor einem vorhandenen Bundle-Wert. Ohne separates Secret bleibt der Bundle-Wert gültig. Das bestehende `PROMOTE_CONFIG_OVERRIDES` muss dafür nicht ersetzt werden. Die Bus-Adresse `BUS_API_BASE_URL` steht weiterhin im jeweiligen getrackten Remote-Profil. Die separaten Secrets `FALLOW_BROWSER_INGEST_KEY` und `BEACON_API_KEY` werden ausschließlich im GitHub-Environment `staging` vor der Validierung in das Bundle aufgenommen. Fehlende, unbekannte oder falsch klassifizierte Werte stoppen vor jeder Remote-Mutation. Das bestehende Secret `APP_CONFIG` wird von `Promote` nicht gelesen und bleibt nur für einen möglichen Git-Revert des Changes unangetastet.

Die früheren GitHub-Environment-Variablen sind kein Teil des aktiven Vertrags mehr. Falls ein Git-Revert auf einen Stand vor der Vereinfachung erforderlich wird, müssen sie vor dem erneuten Ausführen dieses alten Workflows mit den zuletzt freigegebenen Werten wiederhergestellt werden:

- `PROMOTE_CONFIG_BUILDER_MODE=authoritative` in Dev, Staging und Production
- `MAIN_E2E_GATE=enforce` in Staging und Production
- `CANDIDATE_PREFLIGHT_GATE=enforce` in Staging und Production
- `BACKUP_CAPABILITY_GATE=enforce` in Staging und Production
- `BACKUP_EXECUTOR=agent` in Production

Diese Werte dienen ausschließlich der Revert-Kompatibilität. Der aktuelle Workflow liest keinen dieser Schalter und darf daraus keinen zweiten Deploymentpfad ableiten.

Der isolierte Candidate-One-shot läuft blockierend mit dem Zielimage vor Backup, Migration, Bootstrap und Deploy. Er besitzt kein Ingress, kein schreibbares Dateisystem und keine Linux-Capabilities. Seine Datenbankverbindung wird ausschließlich in einer `READ ONLY`-Transaktion verwendet. Geprüft werden Runtime-Profil, erforderliche externe Secret-Mounts und Datenbankverbindung. Tenant-Datensätze und deren Secrets gehören zur Tenant-Verwaltung und sind keine Release-Voraussetzung. Der Stack wird nach terminalem Erfolg oder Fehler entfernt.

`promote_mode=standard` verlangt für Production bereits vor Backup oder Deploy `health/ready` mit HTTP 200. `promote_mode=recovery` ist ausschließlich für Production und nur mit einem nicht leeren dokumentierten Grund zulässig; Dev und Staging lehnen den Modus vor jeder Zielmutation ab. Recovery überspringt genau diese initiale Production-Readiness. Imagevertrag, Live-Config-Revision, Staging-Parität, Candidate, Backup, Migration, Bootstrap, Postconditions, Deploy, Swarm-Konvergenz, Runtime-Smoke sowie die abschließende Digest-/Config-Prüfung bleiben unverändert blockierend. Recovery erzwingt die Staging-Parität auch bei gleichem Live- und Zieldigest.

Staging erzeugt ausschließlich Evidence v2 mit erfolgreicher quellgebundener App-E2E-Evidenz für exakt `change_head`. Für `source_kind=main` akzeptiert der Preflight nur einen terminal erfolgreichen automatischen `push`-Run auf `main` mit passendem Head-SHA, Run-ID und Attempt. Für `source_kind=hotfix` akzeptiert er ausschließlich den angegebenen terminal erfolgreichen `workflow_dispatch`-Run des aktuellen Main-Controllers mit kontrollierter Hotfix-Evidenz, passendem Controller- und Quell-SHA, Basistag, Ref, Run-ID und Attempt. Pull-Request-, Nightly-, gewöhnliche manuelle, laufende, rote, abgebrochene oder fremde Läufe sind keine Release-Evidenz. Diese Prüfung erfolgt read-only vor Backup und jeder Remote-Mutation. Die anschließende OCI-Revisionsprüfung bleibt ein eigener, zusätzlich erforderlicher Nachweis dafür, dass der Zieldigest aus demselben `change_head` gebaut wurde. Legacy-, Shadow- oder Disabled-Auswertungen sind kein aktiver Evidenzvertrag mehr. Die äußere Evidence-v2-Struktur bleibt kompatibel; Recovery-Werte werden direkt aus dem validierten Modus, dem zuvor live erfassten Digest und dessen gebundener Config-Revision abgeleitet. Ein separates strukturiertes Recovery-Contract-Artefakt existiert nicht.

Vor dem ersten Agent-Auftrag fragt der Workflow blockierend den geschützten read-only Capability-Endpunkt ab. Protokollversion 2, Agent-Revision, benötigte Ergebnisfelder sowie Studio- und gegebenenfalls Waste- und SSF-Unterstützung müssen live vorhanden sein. Backups für Staging und Production laufen ausschließlich über den zentralen Backup-Agenten. Vor dem ersten Promote mit aktiviertem SSF-Backup muss deshalb zunächst der kompatible Backup-Agent über seinen bestehenden geschützten Rollout aktualisiert und live nachgewiesen sein.

Docker-Swarm-Dienste dürfen nach einem Update längere Zeit benötigen, bis alle Probes stabil sind. Die bisherige HTTP-Warmup-Grenze von bis zu fünf Minuten reicht dafür nicht immer aus. Swarm-Konvergenz und HTTP-Warmup sind deshalb getrennte Gates: Zuerst pollt `Promote` ausschließlich allowlistete Service-, Replica-, Update- und Task-Zustände. Erst wenn alle gewünschten Replicas laufen und kein Update mehr aktiv oder pausiert ist, beginnt der Runtime-Smoke mit standardmäßig bis zu 50 Erreichbarkeitsprüfungen im Abstand von zehn Sekunden. Vorübergehende `403`-, `404`- und Gateway-Antworten auf den bekannten Root-, Health-, Login- und IAM-Probes gelten innerhalb dieses begrenzten Fensters als noch nicht terminal. Falsche Realm- oder Callback-Verträge und unerwartete Inhalte bleiben dagegen sofort blockierend. Deshalb gilt:

1. Ein unmittelbar nach dem Deploy fehlschlagender Smoke wird nicht durch weitere Mutationen „repariert“.
2. Zuerst Service-Update und Tasks innerhalb des eigenen Swarm-Zeitfensters prüfen; `PROMOTE_SWARM_CONVERGENCE_TIMEOUT` beziehungsweise `PROMOTE_INTERNAL_ERROR` verhindert jeden externen Smoke.
3. In Production danach `health/live`, `health/ready`, den Root-Login-Redirect und den Live-Digest erneut prüfen. Tenant-Redirects bleiben eine operative Prüfung, blockieren aber keinen App-Promote.
4. Bleibt ein Fehler bestehen, ist der Rollout rot und wird diagnostiziert oder auf den vorherigen Digest zurückgeführt.
5. Ein Workflow-Retry ist erst nach dokumentierter Ursache beziehungsweise bestätigtem reinen Konvergenzfehler zulässig.

Fehlgeschlagene Migration-, Bootstrap- und Candidate-One-shots werden weiterhin terminal bereinigt. Vor dem Cleanup wird jedoch eine redigierte Evidenz mit Jobart, Failure-Klasse, Stack-/Task-ID, Terminalzustand und Exit-Code geschrieben. Beim Candidate unterscheiden feste Diagnosecodes DNS-Auflösung, Verbindungsfehler, fehlgeschlagene Anmeldung, fehlende Berechtigung und eine fehlende Zieldatenbank. Freie Task-Messages, Container-Logs, SQL-Text, URLs, PII und Secret-Werte bleiben ausgeschlossen. Bei einer fehlgeschlagenen Migration muss vor jedem Retry zunächst der bereits erreichte Datenbank- und Ledgerstand festgestellt werden.

Ein regulärer Production-Rollout ist nur erfolgreich, wenn der GitHub-Workflow grün ist, der erwartete Digest live läuft und die Root-Probes einschließlich `live`, `ready` und Login bestehen. Tenant-Smokes sind operative Signale und keine Release-Blocker.

Ein kontrollierter Datenbankrestore besitzt strengere Nachbedingungen als ein regulärer Rollout: Der Backup-Agent muss die statischen ACLs des Runtime-Principals rekonstruiert und datenbanknah validiert haben. Nach dem Neustart muss der Restore-Workflow zusätzlich mit dem geschützten Restore-Smoke-Zugang einen nicht degradierten `/auth/me`-Zustand und HTTP 200 für `/iam/me/permissions` nachweisen. Fehlt einer dieser Nachweise, bleibt der Restore rot und die Anwendung wird wieder stillgelegt.

Die Production-Paritätsprüfung liest die Artefakte ausschließlich aus erfolgreichen Läufen des festen `Promote`-Workflows; der Backup-Drill verwendet entsprechend `Staging Backup Drill`. Die Suche endet am ersten vollständig verifizierten Nachweis und ist auf 100 Läufe, je Lauf die ersten 100 Artefakte sowie insgesamt 1.000 betrachtete Artefakte begrenzt. Die globale Repository-Artefaktliste wird nicht verwendet. Fehler beim API-Zugriff oder bei der Verifikation blockieren weiterhin vor jeder Mutation; die statischen Phasenmarker enthalten keine Antwortdaten.

### Versionswechsel mit Mainserver-Galerie-Reservierungen

Vor der Einführung von Migration 0125 muss der Schreibverkehr der bisherigen
Studio-Version bis zum Wechsel ruhen. Nach Abschluss der laufenden Requests
liefert folgende lesende Prüfung auf der Studio-Datenbank der Zielumgebung mit
einem mandantenübergreifend berechtigten Betriebszugang die Zahl noch
wiederanlauffähiger Altvorgänge. Der Wechsel kann bei null Treffern entlang des
regulären Promote-Pfads fortgesetzt werden.

```sql
SELECT count(*)
FROM iam.mainserver_mutation_journal AS journal
WHERE journal.content_type IN ('jobs.job', 'construction-sites.construction-site', 'vouchers.voucher')
  AND (
    journal.provider_outcome IN ('pending', 'unknown')
    OR (journal.provider_outcome = 'succeeded' AND journal.reconciliation_status <> 'complete')
  )
  AND EXISTS (
    SELECT 1
    FROM iam.idempotency_keys AS key
    WHERE key.instance_id = journal.instance_id
      AND key.actor_account_id = journal.actor_account_id
      AND key.idempotency_key = journal.operation_external_id
      AND key.expires_at > now()
      AND key.endpoint IN (
        'mainserver:jobs:write', 'mainserver:jobs:delete:write',
        'mainserver:construction-sites:write', '/api/v1/mainserver/vouchers:commit'
      )
  );
```

Ein Rückwechsel auf einen Digest vor Migration 0125 setzt voraus, dass
`iam.mainserver_mutation_journal` bei
`gallery_write_scope IS NOT NULL AND gallery_write_outcome IS NULL`
keine Einträge enthält. Die Inventur erfolgt auch beim Rückwechsel bei
ruhendem Schreibverkehr. Bei Treffern müssen die betreffenden Vorgänge mit der
noch laufenden Version geklärt werden.

## Backup- und Rollback-Grenzen

- Das Promote-Backup ist ein PostgreSQL-Custom-Dump, kein Snapshot des gesamten Systems.
- Studio, die SSF-Plugin-Datenbank und das dynamische Waste-Inventar bleiben getrennte Backup-/Restore-Ziele. Der kontrollierte Restore-Workflow akzeptiert für das statische SSF-Ziel ausschließlich den Modus `ssf` und Objektpfade unter `<umgebung>/ssf/`; Tenantparameter sind dort unzulässig.
- Keycloak, MinIO-Objekte und weitere externe Systeme sind nicht automatisch Bestandteil dieses Dumps.
- Ein App-Rollback ist ausschließlich für das Paar aus vorherigem unveränderlichem Digest und der exakt dazugehörigen versionierten nicht-sensitiven Config-Revision zulässig. Der erfolgreiche Promote berechnet diese Revision aus dem autoritativen Deploy-Bundle und bindet sie über das Service-Label `sva.config.revision` an den laufenden App-Service. Die finale Prüfung liest Digest und Config-Revision aus demselben Service-Snapshot zurück; nur diese Live-Bindung darf den Rollback speisen.
- Sobald in Staging oder Production bereits ein Live-Digest vorhanden ist, blockiert eine fehlende oder ungültige gebundene Config-Revision jeden weiteren mutierenden Promote vor Backup und Mutation – unabhängig davon, ob der Zieldigest gleich bleibt oder wechselt und ob Standard oder Recovery gewählt ist. Es gibt keinen stillen Legacy-Seed; ein einmaliger Übergang benötigt einen separat geprüften Plan. Nur das disposable Dev-Environment darf im Standardmodus ohne vorherige Bindung weiterlaufen.
- Fehlt das Label, ist seine Revision ungültig oder lässt sich die Bindung zum vorherigen Live-Digest nicht eindeutig nachweisen, gilt **STOP**: Der Workflow bricht fail-closed vor jeder Mutation ab. Aktueller Git-Stand, historische Artefakte, lokale `*.local.vars` oder eine rekonstruierte Revision sind kein Ersatz; der Vorfall benötigt einen separat geprüften Recovery-Plan.
- Das geschützte Override-Bundle und Secret-Werte werden für diesen Vertrag weder historisiert noch automatisch zurückgesetzt. Ist eine Secret-Rotation mit dem vorherigen Digest und seiner Config-Revision inkompatibel, gilt ebenfalls **STOP** bis ein separat geprüfter Recovery-Plan die Kompatibilität und die zulässige Wiederherstellung festlegt.
- Auch dieser Plan darf keinen zweiten Deploypfad einführen: App-Mutationen bleiben an den geschützten `Promote`-Workflow mit unveränderten Backup-, Paritäts- und Post-Deploy-Gates gebunden.
- Erfolgreich angewandte Datenbankmigrationen werden niemals automatisch zurückgerollt.
- Nicht rückwärtskompatible Migrationen benötigen vor dem Rollout einen separat geprüften Restore-Plan.
- Die Workflows **Staging Backup Drill** und **Production Backup Drill** prüfen Backups ohne Migration, Bootstrap oder App-Deployment; sie ersetzen keinen Promote-Lauf.

## Fehlende oder ungültige Live-Config-Revision

Die abgeschlossenen einmaligen Live-Config-Übergänge sind nicht mehr über `Promote` erreichbar. Weder `workflow_dispatch` noch `workflow_call` bietet einen Vorbereitungs-, Seed- oder Run-Referenz-Eingang an.

Wenn Staging oder Production bereits einen Live-Digest besitzt und die gleichzeitig gelesene `sva.config.revision` fehlt oder ungültig ist, gilt für Standard und Recovery **STOP vor Backup und Mutation**. Der Zustand darf weder durch direkte Quantum-, Portainer- oder Service-Label-Mutationen noch durch historische Promote-Evidenz umgangen werden. Jede Wiederherstellung benötigt einen neuen, separat geprüften Recovery-Change innerhalb des bestehenden geschützten `Promote`-Pfads.

Neue Promote-Evidence-v2-Artefakte führen `seedPreparation` und `seedAuthorization` weiterhin aus Kompatibilitätsgründen, setzen beide Felder aber auf `null`. Historische Artefakte mit nicht-leeren Seed-Inhalten bleiben lesbar, autorisieren jedoch keinen aktiven Workflowpfad.

## Diagnose und Recovery

Lokale Befehle wie `env:status:*`, `env:doctor:*`, `env:precheck:*` und `env:smoke:*` bleiben für read-only Diagnose zulässig. Direkte Service-, Stack- oder Portainer-Mutationen sind ausschließlich Incident-Recovery, müssen auf den expliziten Zielstack begrenzt und anschließend durch den kanonischen `Promote`-Vertrag reconciled und verifiziert werden.

Historische Reports unter `docs/reports/`, zeitgebundene Staging-Unterlagen unter `docs/staging/`, PR-Dokumente unter `docs/pr/`, Planungsunterlagen unter `docs/superpowers/` und archivierte OpenSpec-Changes sind Evidenz, aber keine Bedienanleitung.

## Kassel-Standalone: zugelassener Rolloutpfad

Die eigenständige Studio-/SSF-Installation unter `/root/projects/sva-studio-ssf` mit Studio-Root `https://studio.dialog.kassel.de` ist kein Ziel des zentralen `Promote`-Workflows. Kassel besitzt keine separate Staging-Instanz. Ein beauftragtes Update dieser Installation darf regulär über den bestehenden Standalone-Pfad erfolgen; die Aufnahme in `Promote` ist dafür keine Voraussetzung.

Verbindliche Betriebsdetails stehen im [Kasseler Standalone-Runbook](../operations/ssf-standalone-hosts.md), insbesondere unter [„Eigenständiger Provisioner“](../operations/ssf-standalone-hosts.md#eigenständiger-provisioner) und [„Folge-Releases auf der SSF-Distribution“](../operations/ssf-standalone-hosts.md#folge-releases-auf-der-ssf-distribution). Für diesen Pfad gelten:

1. Das Zielimage stammt aus einem terminal erfolgreichen, manuell auf `main` gestarteten [Build SSF](../../.github/workflows/build-ssf.yml) einschließlich seiner Image-Verifikation. Vor der Freigabe werden Run, Quellcommit und unveränderlicher Digest aus `ghcr.io/smart-village-solutions/sva-studio-ssf` abgeglichen; OCI-Revision und Distribution müssen zum freigegebenen Release passen. Ein Main-Push startet keinen SSF-Build. Kein lokaler Ersatzbuild und kein Überspringen fehlgeschlagener Image-Prüfungen.
2. Vor dem Update werden tatsächlicher Live-Digest, Konfiguration, betroffene Dienste und noch verarbeitbare Provisionierungsaufträge lesend geprüft. Der vollständige Diff vom laufenden zum neuen Release bestimmt die Schema-, Queue- und Host-/Issuer-Risiken.
3. Vor jeder Deployment-Mutation liegen aktuelle, auf Lesbarkeit geprüfte Sicherungen der betroffenen Datenbanken und Konfiguration sowie ein Rückweg zum bisherigen Digest vor. Neue Schreibvorgänge und Migrationskompatibilität sind beim Rückweg zu berücksichtigen. Secrets bleiben in der geschützten Installationskonfiguration und außerhalb von Logs und Nachweisen.
4. Die Aktivierung verwendet ausschließlich das bestehende [`deploy/standalone/up.sh`](../../deploy/standalone/up.sh) und die zugehörigen Compose-Dateien aus dem freigegebenen Release, einschließlich des benötigten Kassel-Ingress-Overlays. Der Migrationsschritt muss erfolgreich sein, bevor App und Provisioner mit demselben geprüften Digest aktualisiert werden.
5. Bei Schema-, Queue-, Distributions- oder Host-/Issuer-Wechseln gelten die strengeren Cutover- und Kompatibilitätsprüfungen des Standalone-Runbooks. Die vereinfachte Patch-Abnahme darf diese nicht ersetzen.
6. Erfolgreich ist das Update erst nach Prüfung der tatsächlich laufenden Digests von App und Provisioner, Live/Ready und der betroffenen authentifizierten SSF-Abläufe. Release, Backup, Ergebnisse und Rückweg werden redigiert dokumentiert. Ein grüner zentraler Staging-Lauf ersetzt diese Kasseler Abnahme nicht; fehlgeschlagene Prüfungen stoppen den Ablauf.

Diese Ausnahme gilt ausschließlich für die Kasseler Studio-/SSF-Installation. Sie erweitert weder den zentralen Promote-Vertrag noch erlaubt sie direkte Änderungen an dessen Swarm-Stacks. Der separate SSF-Gateway-/Frontend-Rollout gehört nicht zu diesem Studio-Updatepfad.

## Verbindliche Referenzen

- Workflow: [`.github/workflows/build.yml`](../../.github/workflows/build.yml)
- Workflow: [`.github/workflows/promote.yml`](../../.github/workflows/promote.yml)
- Backup-Drills: [Staging](../../.github/workflows/staging-backup-drill.yml) und [Production](../../.github/workflows/production-backup-drill.yml)
- Architektur: [`07-deployment-view.md`](../architecture/07-deployment-view.md)
- Sicherheits- und Evidenzvertrag: [`08-cross-cutting-concepts.md`](../architecture/08-cross-cutting-concepts.md)
- Backup-Entscheidung: [`ADR-048`](../adr/ADR-048-zentraler-backup-agent-mit-gehaertetem-https-trigger.md)
- Infrastruktur, Diagnose und Restore: [`swarm-deployment-runbook.md`](../operations/swarm-deployment-runbook.md)
- Zugelassener Kasseler Standalone-Pfad: [`ssf-standalone-hosts.md`](../operations/ssf-standalone-hosts.md)
