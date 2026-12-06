# Testing & Coverage Governance

## Ziel

Dieses Dokument beschreibt den standardisierten Coverage-Workflow im Nx Monorepo:

- einheitliche Testtargets (`test:unit`, `test:coverage`, `test:integration`)
- Coverage-Gates pro Paket und global
- Mindest-Floors und Hotspot-Floors für kritische Module
- PR-Transparenz via CI Summary + Artefakte
- stufenweiser Rollout mit Baseline und Ratcheting

## Target-Konvention

Jedes Projekt soll folgende Targets bereitstellen:

- `lint`: ausführbarer Qualitäts-Check (kein Platzhalter)
- `typecheck`: TypeScript-Strict-Check für den produktiven Projekt-Scope
- `test:unit`: schnelle, stabile Unit-Tests
- `test:coverage`: Unit-Tests mit Coverage-Reporting
- `test:integration`: infra-abhängige Tests (z. B. Redis, echte Services)

## Lokaler Workflow

### Gesamtes Workspace

```bash
pnpm test:types
pnpm test:unit
pnpm test:coverage
pnpm test:integration
```

`pnpm test:types` ist bindend und umfasst neben den Core-/Library-Builds auch den dedizierten Nx-Typecheck der React-App (`sva-studio-react:typecheck`). Debug-Routen unter `src/routes/__debug/` sind dabei bewusst ausgeschlossen, damit optionale Diagnose-Abhängigkeiten den regulären App-Typecheck nicht verfälschen.

### Nur betroffene Projekte

```bash
pnpm test:coverage:affected
```

Standardmäßig verwendet das Kommando `origin/main` als Basis. Für andere Ziel-Branches kann `NX_BASE` gesetzt werden.

### Pull-Request-Patch lokal vorprüfen

```bash
pnpm test:coverage:pr
```

Das Kommando führt dieselben betroffenen Coverage-Targets wie der PR-Workflow aus und prüft danach die Patch-Coverage lokal gegen den Zielwert von `80%`.

### GitHub-PR-Gates lokal vorprüfen

```bash
pnpm test:pr
```

Das Kommando bildet den blockierenden GitHub-PR-Pfad für lokale Vorprüfung weitgehend nach:

- `check:file-placement`
- `affected` oder `full` für `lint`, `test:unit` und `test:types` abhängig vom PR-Scope
  - Nx 24 behält mit `affected.legacy: true` die bisherige projektbasierte Auswahl für diese Gates bei.
- Coverage im PR nur noch bei Coverage-/CI-kritischen Änderungen; reguläre PRs überspringen den teuren Coverage-Re-Run bewusst
- bei isolierten App-only-Änderungen führt der Unit-Pfad nur die betroffenen `sva-studio-react`-Slices aus; unklare oder gemischte Änderungen nutzen den sicheren Aggregat-Fallback
- `patch-coverage-gate --base=origin/main`, `sonar-new-code-gate` und `coverage-gate` nur dann, wenn der PR-Scope auch einen Coverage-Lauf ausführt
- `complexity-gate`
- `affected`, `full` oder No-op für die allgemeinen echten Integrationsziele via `test:integration`
- relevanten React-App-Build und relevanten `App E2E`
- `pnpm verify:runtime-artifact` bleibt bewusst außerhalb von `pnpm test:pr`; der schwere Runtime-Pfad läuft im GitHub-Job `App Build` für runtime-kritische Pull Requests und verpflichtend im einzigen Main-Workflow `Build`. `pnpm test:release:studio` bleibt eine lokale vollständige Vorprüfung, kein Deploymentpfad.
  - lokaler Benchmark am `2. Juni 2026`: `pnpm verify:runtime-artifact` trotz `21/23` Nx-Cache-Treffern bei ca. `220.98s` und damit oberhalb der internen Aktivierungsgrenze für generische PR-Gates
- i18n für `apps/sva-studio-react` und Plugin-UI läuft bewusst über den vorhandenen Build-Vorcheck `sva-studio-react:check:i18n`; es gibt dafür absichtlich keinen zweiten parallelen PR-Job, um denselben Signaltyp nicht doppelt auszuführen
- das selektive GitHub-Gate `CI Gates (PR) / A11y` bleibt ein eigener UI-spezifischer Signalpfad; lokal wird es bei UI-relevanten PRs gezielt mit `pnpm test:a11y` vorgeprüft, statt jeden `test:pr`-Lauf pauschal zu verlängern

Nicht Bestandteil von `pnpm test:pr` sind externe Plattform-Auswertungen wie SonarCloud, Codecov oder CodeQL. Beim initialen oder wesentlich scope-erweiternden Code-Push kann die lokale New-Code-/Patch-Coverage vorab geprüft werden, sodass die häufigste Abweichung zwischen lokalem PR-Gate und Sonar früher sichtbar wird. Bei kleinen Folgefixes in einem bestehenden PR übernehmen die GitHub-Gates diese Gesamtvalidierung; ein breiter lokaler Wiederholungslauf ist dafür nicht erforderlich.

### SonarCloud-Coverage

Der GitHub-Workflow erzeugt vor dem SonarCloud-Scan mit `pnpm sonar:prepare-lcov` einen zusammengefassten
Report unter `artifacts/sonar/lcov.info`. Das Skript schreibt alle `SF:`-Einträge repo-relativ um, weil
Vitest in Workspace-Packages projektlokale Pfade wie `src/index.ts` ausgibt. Ohne diese Normalisierung
kann SonarCloud LCOV-Pfade aus mehreren Packages nicht zuverlässig dem Quellcode am Repository-Root
zuordnen.

Die CPD-Ausnahmen in `sonar-project.properties` sind auf generierte Artefakte, Übersetzungsressourcen und
dokumentierte Migrationsspiegel beschränkt. Aktuell betrifft das die Data-Repository-Extraktion
(`packages/data-repositories/src/**`), die verbleibenden App-Spiegel der Studio-UI-Extraktion und die
i18n-Ressourcen unter `apps/sva-studio-react/src/i18n/resources/**`.

Für diese i18n-Ressourcen gilt bewusst folgende Entscheidung: Sie bleiben in SonarCloud sichtbar, werden aber
von der Copy-Paste-Detection ausgenommen, weil parallele DE/EN-Objektstrukturen dort überwiegend
Übersetzungs-Spiegel statt fachlich refaktorierbarer Duplikate darstellen. Neue fachliche Duplikate sollen
weiterhin refaktoriert werden; die Ausnahme gilt nicht für Runtime-Logik außerhalb der reinen
Ressourcenmodule.

### Baseline aktualisieren

Nur nach bewusstem Team-Entscheid:

```bash
pnpm coverage-gate --update-baseline
```

## Coverage-Gates

Policy-Dateien:

- `tooling/testing/coverage-policy.json`
- `tooling/testing/coverage-baseline.json`

Regeln:

- Gates werden pro Projekt und global ausgewertet
- Floors werden an der zuletzt stabil gemessenen Coverage ausgerichtet und danach per Ratcheting nachgezogen
- Abfälle gegen Baseline über der erlaubten Schwelle schlagen fehl
- Exempt-Projekte sind in der Policy explizit dokumentiert
- Kritische Projekte können strengere `minimumFloors` erhalten als normale Projekt-Floors
- Kritische Hotspots können über `hotspotFloors` auf Datei-Ebene aus `lcov.info` abgesichert werden
- Dateien dürfen nur in gut begründbaren Ausnahmefällen aus Coverage- oder New-Code-Gates ausgenommen werden.
- Zulässige Ausnahmefälle sind insbesondere generierte Artefakte oder ressourcenartige Dateien, bei denen Coverage- oder CPD-Metriken systematisch kein sinnvolles Qualitätssignal liefern.
- „schwer testbar“, „zu groß“ oder „orchestriert nur andere Funktionen“ sind für sich allein keine ausreichenden Gründe für eine Exclusion; in diesen Fällen sind stattdessen Tests zu ergänzen oder die Datei gezielt zu refactoren.

## Foundation-Governance jenseits von Coverage

Coverage-Metriken allein entscheiden nicht, ob ein Test dem Studio-Standard entspricht. Für Frontend- und Kernlogik-Änderungen gelten zusätzlich die prüfbaren Regeln aus `./studio-foundations-governance.md`:

- Neue oder grundlegend überarbeitete HTTP-nahe Frontend-Tests verwenden `msw`.
- Modul-Mocks bleiben nur für rein lokale Logik ohne HTTP-Bezug zulässig.
- Für kritische framework-agnostische Kernlogik muss der Review eine explizite `fast-check`-Entscheidung sehen.
- Legacy- und Spezialausnahmen müssen in Inventur und PR-Kontext dokumentiert sein; reine Coverage-Werte heben diese Pflicht nicht auf.

## Kritische Module und Hotspots

Kritische Coverage-Regeln liegen in `criticalProjects` der Policy.

Beispiele:

- IAM-Zielpackages: projektweite Mindest-Floors liegen direkt auf `auth-runtime`, `iam-admin`, `iam-governance` und `instance-registry`; historische `auth`-Hotspots sind entfernt.
- `routing`: Hotspot-Floor für `auth.routes.server.ts`
- `core`: Security- und IAM-Hotspots für `field-encryption.ts` und `authorization-engine.ts`
- `sdk`: Hotspots für `request-context.server.ts` und `monitoring-client.bridge.server.ts`
- `sva-studio-react`: Hotspots für `iam-user-events.ts` und `-iam.models.ts`

Hinweis: In `tooling/testing/coverage-policy.json` werden Hotspots immer auf TypeScript-Quelldateien definiert. Das Coverage-Gate mappt `lcov`-`SF:`-Einträge bei Bedarf auf diese Quellpfade zurück.

Empfohlener Testzuschnitt für große Handlerdateien:

- Request-Parsing, Filterlogik, Mapper und Konfliktentscheidungen als reine Helfer absichern
- Handler-Orchestrierung mit wenigen gezielten Server-Tests auf Rollen, CSRF, Idempotency und Seiteneffekte prüfen
- Große Mock-Setups nur für die eigentliche Integrationskante einsetzen, nicht für jede einzelne Branch
- Kleine verhaltensneutrale Extraktionen oder package-interne Helper-Exports sind zulässig, wenn sie die Absicherung vereinfachen

Wenn die Komplexität eines kritischen Hotspots steigt, darf der bestehende Floor nicht abgesenkt werden. Stattdessen muss die Absicherung gleich bleiben oder feiner/höher nachgezogen werden.

## CI-Verhalten

Workflows: `.github/workflows/ci-gates-pr-shadow.yml` und
`.github/workflows/ci-gates-main-shadow.yml`

Die konsolidierte Zieltopologie besitzt einen PR-Workflow und einen getrennten
Main-/Nightly-Workflow. Der PR-Workflow ruft `scripts/ci/pr-scope.cli.ts` genau
einmal auf und verteilt dessen versionierte, Base-/Head-SHA-gebundene
Entscheidung an alle PR-Gates. Main und Nightly führen die vollständigen
nicht deploymentbezogenen Gates ohne PR-Scope, PR-Cache oder zusätzlichen
App-Build aus. Die Dateipfade behalten für den atomaren GitHub-Cutover ihre
historischen `-shadow`-Namen; Workflow, Jobs und Laufzeitverhalten sind
produktiv und enthalten keine Paritätslogik mehr.

Die vier früheren Orchestrierungsworkflows und die beiden Paritätsjobs sind
entfernt. Codecov wird je PR-/Main-Coverage-Lauf höchstens einmal beschrieben;
der SonarCloud-Scan läuft genau einmal in einem separaten Main-/Nightly-Job nach validierter Coverage. Details
zur abgeschlossenen Shadow-Abnahme stehen in
`../reports/ci-gate-shadow-parity-2026-08.md`.

- Pull Requests:
  - Required Check `Coverage`: für reguläre PRs bewusster No-op. Bei Coverage-/CI-kritischen Änderungen laufen priorisierte und restliche Partitionen parallel. Die bestehende Scope-CLI ordnet App-/Abfall-Shards nur bei direkter Änderung der Prioritätsmenge zu; rein transitive schwere Projekte laufen im Rest. Nach vollständigen Prioritätsreports werden Paket-Floors, Baseline-Deltas und New-Code-Abdeckung früh geprüft; `Coverage Complete` prüft anschließend den gesamten Scope einschließlich globaler Floors und New-Code-Gate.
  - Der finale Job `Coverage` akzeptiert ausschließlich versionierte, Head-SHA-gebundene und disjunkte Projektartefakte; fehlende, doppelte, veraltete, überlappende oder manipulierte Reports stoppen fail-closed
  - Job `Complexity`: separates, blockierendes Komplexitäts-Gate
  - Job `Integration Tests`: allgemeine echte Integrationsziele als `affected` oder `full`, parallel zur Plugin-Kompatibilität; beim expliziten Integrations-No-op übersprungen. Monitoring-spezifische Läufe bleiben im separaten Workflow `monitoring-stack`.
  - Required Check `PR Integration`: verlangt erfolgreichen Scope, passende Integrationstest-Ausführung und die relevante Plugin-Kompatibilität. Fehlgeschlagene, abgebrochene oder unerwartet übersprungene Prüfungen blockieren.
  - Reine Doku-/Meta-PRs starten die Workflows weiterhin, beenden die betroffenen Jobs aber bewusst früh als erfolgreicher No-op, damit Required Checks nicht im Status `expected` hängen bleiben
- Gewöhnliche CI-Helfer werden über `tooling-testing` und den betroffenen Scope abgesichert. Die zentralen `ci-gates-pr/main-shadow.yml`-Workflows und explizite Root-Konfigurationen eskalieren weiterhin gemäß `pr-scope` auf vollständige Coverage beziehungsweise vollständige Quality-Gates.
- Main + Nightly:
  - Job `Coverage`: vollständige instrumentierte Partitionen zusammenführen und alle Floors prüfen
  - Der Coverage-Job lädt die vollständige Git-Historie bereits beim Checkout mit `fetch-depth: 0`; SonarCloud darf keinen nachgelagerten `git fetch --unshallow` benötigen
  - Job `Complexity`: blockierend
  - Job `Integration`: voller, verpflichtender Integrationslauf

### PR-Workflow-Matrix

| Workflow / Jobname in GitHub                  | Zweck                                                                                                 | Trigger-Modell           |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------ |
| `CI Gates (PR) / Coverage`                    | Stabiler PR-Aggregator; No-op nur bei explizitem Scope, sonst fail-closed über `Coverage Complete`    | alle PRs                 |
| `CI Gates (PR) / Unit`                        | Stabiler Aggregator über direkte/restliche Projekte und sieben getrennte App-Partitionen              | alle PRs                 |
| `CI Gates (PR) / Lint`, `Types`, `Complexity` | Kanonisch gescopte statische und typbezogene Gates                                                    | alle PRs                 |
| `CI Gates (PR) / PR Integration`              | Allgemeine echte Integrationsziele ohne Monitoring-Stack-Duplikat                                     | alle PRs                 |
| `CI Gates (PR) / App Build`                   | Relevanter App-Build einschließlich selektivem `verify:runtime-artifact`                              | alle PRs                 |
| `CI Gates (PR) / File Placement`              | Dateiplatzierungs- und Rollout-Dokumentationsregeln                                                   | alle PRs                 |
| `CI Gates (Main and Nightly)`                 | Vollständige Lint-, Unit-, Types-, Coverage-, Complexity-, Integration-, A11y- und Hygiene-Diagnostik | `main`, nightly, manuell |
| `App E2E / App E2E`                           | Vollständiger Browserlauf; nur der automatische erfolgreiche `main`-Push ist Release-Evidenz          | `main`, nightly, manuell |
| `monitoring-stack`                            | Monitoring-spezifische Docker-/Stack-Checks                                                           | pfadbasiert              |
| `Schema Diff Gate`                            | Schema-Diff gegen Staging                                                                             | pfadbasiert              |

### Recommended Branch-Protection-Checks

Empfehlung für `main`:

- immer required:
  - `Lint`
  - `Unit`
  - `Types`
  - `Complexity`
  - `PR Integration`
  - `File Placement`
  - `Coverage`
- zusätzlich operativ überwacht, aber nicht als PR-Required-Check:
  - `App E2E / App E2E` auf `main`; sein erfolgreicher kanonischer Lauf wird stattdessen vor Staging blockierend ausgewertet
  - `monitoring-stack`
  - `Schema Diff Gate`
  - `CI Gates (PR) / DB Schema Snapshot`

### CI-Summaries und Artefakte

Der Scope-Job läuft ohne Workspace-Installation direkt auf der in `.nvmrc`
festgelegten Node.js-Laufzeit, weil der Controller ausschließlich Node-
Standardbibliothek und Git verwendet. Er veröffentlicht genau ein versioniertes
Artefakt `artifacts/ci-gates/pr-scope.json`. Die parallelen Unit- und Coverage-Phasen
veröffentlichen ihre vorhandenen SHA-gebundenen Evidenzartefakte; ausschließlich
die stabilen Aggregatoren `Unit` und `Coverage` treffen daraus die öffentliche,
fail-closed Endentscheidung. Logs und Artefakte bleiben damit prüfbar, ohne eine
zweite Summary- oder Paritätspolicy einzuführen.

### Parallele Unit- und Coverage-Ausführung

Die bisherigen Nx-Targets und ihre lokalen Dateifilter bleiben erhalten. In der
PR-CI (mit separaten App-Jobs, `CI_UNIT_APP_SEPARATE=1`) führen `Unit Fast Feedback`
und die vier `Unit Complete`-Jobs ausschließlich die Nicht-App-Projekte aus. Die
`Unit Complete`-Jobs verteilen diese Projekte sortiert reihum auf alle vier Runner,
unabhängig davon, ob der Restplan die App enthält; kein Runner bleibt für die App
reserviert. Nur in Läufen ohne `CI_UNIT_APP_SEPARATE` gilt das frühere Layout:
Shard 1 führt die App aus, die übrigen Projekte verteilen sich auf drei Runner.
In der PR-CI läuft die App in sieben Jobs:
UI, Hooks, Server sowie vier Datei-Shards der Routensuite. Jeder App-Runner
verwendet einen Worker. Betroffene Teilsuiten werden weiterhin vom bestehenden
App-Scope-Plan ausgewählt; bei transitiver App-Betroffenheit läuft die vollständige
App-Auswahl. Nicht ausgewählte Partitionen liefern explizite No-op-Evidenz.

Der Required Check `Unit` verlangt alle Jobresultate und alle erwarteten
Artefakte für dieselbe Base/Head-Kombination. Die App-Evidenz enthält das
unabhängig ermittelte vollständige Dateiinventar jeder Teilsuite, die tatsächlich
ausgeführten Dateien sowie Testnamen und Status. Die Dateivereinigung muss
vollständig und disjunkt sein. App-CI-Läufe werden frisch ausgeführt, damit ein
Nx-Terminalcache ohne Reportausgabe keinen Testnachweis vortäuscht; lokale
Unit-Targets behalten ihren bestehenden Cache.

Coverage nutzt denselben Controller wie zuvor:

- App: vier instrumentierte Datei-Shards;
- Abfallplugin: zwei instrumentierte Datei-Shards;
- übrige Projekte: vier deterministische Projekt-Shards mit getrennten Jobs
  für direkte und verbleibende Projekte.

`coverage-plan.ts` priorisiert gemappte Änderungen auch im Voll-Fallback,
behält dabei jedoch die gesamte geplante Fallback-Menge. Leere Partitionen
veröffentlichen explizite, quellengebundene Evidenz. Die Reports werden mit
Prüfsummen, Base/Head, vollständigem Scope-Plan sowie Ausführungszeiten und
Retryzahlen gebunden. Fehlende oder manipulierte Reports blockieren.

Vitest-Blob-Reports werden instrumentiert pro Projekt zusammengeführt; Prozentwerte
werden weder addiert noch gemittelt. Der reine Report-Merge baut nur die benötigte
Plugin-SDK-Kette vor und überspringt anschließend die Testtarget-Abhängigkeiten;
die eigentlichen Shard-Testläufe behalten ihre vollständigen Voraussetzungen.
Vor der Freigabe wird die vollständige Dateivereinigung
gegen die Vitest-Discovery geprüft. `Changed Code Coverage` bewertet nach Abschluss der priorisierten Reports
deren Paket-Floors und Baseline-Deltas sowie den neuen Code; `Coverage Complete` prüft später
den vollständigen Scope und unveränderte globale Floors. Der stabile Required
Check `Coverage` bleibt der abschließende Freigabepunkt. Coverage bleibt ungecacht.

Main/Nightly führt identische Unit- und Coverage-Kommandos nur instrumentiert
aus. Ein Vergleich von Executor, Arbeitsverzeichnis und exaktem Kommando mit
entferntem `--coverage` entscheidet über die Übernahme. Abweichende Konfigurationen,
fehlende Coverage-Targets und policy-exempte Projekte laufen als `Unit Residual`
parallel weiter. Insbesondere die App-Unit-Konfigurationen werden nicht allein
wegen ähnlicher Dateimengen durch ihre andere Coverage-Konfiguration ersetzt.
Die App verwendet auch auf Main dieselben sieben separaten Unit-Partitionen;
`Unit Residual` führt sie dadurch nicht noch einmal aus. `Unit` verlangt
erfolgreiche Residual-, App- und Coverage-Ausführung und prüft alle sieben
vollständigen App-Manifeste für Base = Head = aktueller Commit.

Der App-Typecheck besitzt nur noch einen ausführenden Pfad `test:types`.
`typecheck` ist ein kompatibler Alias. Die Root-Skripte starten beide Targets in
einem gemeinsamen Nx-DAG, damit der ungecachte ausführende Task genau einmal
vorkommt. Abhängige Builds und Server-Runtime-Gates bleiben erhalten.

Codecov wird einmal nach der Zusammenführung beschrieben. Sonar erhält die
fertigen Reports in einem getrennten Job mit vollständiger Git-Historie;
seine Analysezeit zählt nicht als Testausführungszeit. Queue, Job-Setup,
Partitionausführung und Aggregation sind bei Vergleichen getrennt auszuweisen.
Fehlende Zeitangaben bleiben als nicht verfügbar markiert.

### Vier isolierte App-E2E-Runner

Der bestehende Workflow `App E2E` verteilt die vollständige Playwright-Auswahl
auf vier Runner. Jeder besitzt einen eigenen App-/Redis-/Monitoring-Stack und
einen Worker. Der Responsive-Formulartest enthält neun eigenständige Typfälle;
beide Themes und alle sechs bisherigen Viewportbreiten bleiben erhalten.

Der bestehende Evidenzwriter prüft vier quellen- und laufgebundene Teilnachweise,
das gemeinsame vollständige Testinventar und die disjunkte Chromium-Testmenge.
Das Auth-Setup wird in jedem isolierten Stack erneut geprüft. Erst danach wird
die unveränderte externe E2E-Evidenz erzeugt. Main bleibt ohne Retry; diagnostische
Läufe bleiben diagnostisch. Hotfix-Testquelle und vertrauenswürdiger
Workflow-Controller bleiben getrennt. Einzelne Shards sind keine Release-Freigabe.
Die Testidentität besteht aus Playwright-Projekt und Spec-ID; der erwartete
Ergebnisstatus wird separat gegen das tatsächliche Ergebnis geprüft. Damit
bleiben auch Hotfix-Quellen kompatibel, deren Tests erst im Testkörper
`test.skip()` aufrufen. Das Auth-Setup muss in jedem Shard erfolgreich sein;
unerwartete Ergebnisse, fehlende Tests und überlappende Teilmengen werden
weiterhin abgelehnt.

Die historischen Messungen stehen unter
`docs/reports/unit-complete-sharding-1328.md` und
`docs/reports/pr-quality-gate-latency-baseline-2026-08.md`.
Neue Laufzeitziele gelten erst nach den dort dokumentierten Vergleichsmessungen
als erreicht.

### Echte Integrationsziele

`test:integration` steht nur für echte infra-abhängige Targets. Im allgemeinen Gate laufen aktuell `auth-runtime:test:integration`, `data:test:integration` und `sva-studio-react:test:integration`; sie verwenden lokale PostgreSQL-Container beziehungsweise denselben lokalen Compose-Postgres und werden deshalb bewusst seriell ausgeführt. Das Auth-Runtime-Ziel prüft Migration, den effektiven `iam_app`-Enqueue-Pfad, echte Worker-Verarbeitung sowie die getrennten Graphile-Rechte. Zusätzlich führt es in einem eindeutig eigenen, anschließend entfernten PostgreSQL-16-Container den Plugin-Lifecycle-Fault-Harness aus. Dieser beweist die Invarianten `LC-01` bis `LC-06` und `ACT-01` mit echten Repositories, Transaktionen, Graphile-Tasklisten und deterministischen Datenbank-Failpoints; Mock-Tests bleiben nur ergänzend. Das App-Ziel prüft den PostgreSQL-Vertrag für tourbezogene Ausweichtermine einschließlich `DATE`, partieller Unique-Indizes und konkurrierender Inserts. Bekannte Platzhalter wie `core`, `media`, `studio-module-iam` und `tooling-testing` werden dort bewusst nicht als grüne Integrationssignale mitgezählt. `plugin-ssf:test:integration` ist ein echtes PostgreSQL-Ziel, läuft aber nicht im allgemeinen Gate und wird derzeit manuell ausgeführt. `monitoring-client:test:integration` bleibt ein echtes Stack-Signal, wird aber dedupliziert über den separaten Workflow `Monitoring Stack` abgesichert.

### DB-Snapshot-Gate

Das Gate `CI Gates (PR) / DB Schema Snapshot` vergleicht einen sauberen migrationsbasierten Postgres-Schema-Dump mit `docs/development/studio-db-schema-final.sql`. Der Job läuft nur für relevante Pfade wie `packages/data/migrations/**`, die Snapshot-Dokumente und den Check selbst; alle anderen PRs enden bewusst als erfolgreicher No-op.

Aktivierungskriterium:

- blockierend nur solange die relevante Median-Mehrlast im CI-Pfad bei höchstens `2 Minuten` liegt
- initialer lokaler Benchmark am `2. Juni 2026`: bestehender Runtime-Pfad `pnpm env:verify:db-schema-snapshot` ca. `10.82s`, dedizierter CI-Check gegen einen sauberen Migrationsstand ca. `18.07s`

## Nx-Cache-Grenze ohne Cloud-Anbindung

Der Workspace verwendet keinen Nx-Cloud-Dienst. `nx.json` verhindert mit `neverConnectToCloud: true` eine versehentliche Verbindung zu Nx Cloud; die gemeinsame GitHub-Action setzt zusätzlich `NX_NO_CLOUD=true`. `actions/setup-node` cached ausschließlich den pnpm-Store. Der lokale `.nx/cache` gilt nur innerhalb derselben Runner-Instanz und wird nicht über `actions/cache` zwischen GitHub-Runnern übertragen, weil Nx fremde lokale Cache-Artefakte nicht als unterstützten Remote-Cache akzeptiert.

Verbindliche Regeln:

- Keine `nxCloudId` und keinen `nxCloudAccessToken` im Repository hinterlegen.
- `NX_NO_CLOUD=true` im gemeinsamen CI-Setup nicht entfernen.
- `pnpm nx connect`, Nx Agents und `nx fix-ci` nicht in regulären Workflows verwenden.
- `.nx/cache` nicht mit `actions/cache` oder einem vergleichbaren Dateiartefakt-Cache runnerübergreifend restaurieren.
- Runnerübergreifende Nx-Ergebniswiederverwendung erst mit einem von Nx unterstützten Remote-Cache und einem geprüften Vertrauens- und Determinismusvertrag aktivieren.
- Unit-, Type-, Lint- und deterministische Build-Targets dürfen den lokalen Nx-Cache innerhalb eines Jobs nutzen. Integration und E2E bleiben ungecacht.
- Coverage bleibt ungecacht, bis ein targetbezogener Fresh-/Restore-Contract Summary, LCOV, Pfade und Gate-Ergebnis als identisch belegt.
- Cache-Miss, abgelehnter Scope oder Restore-Fehler führt immer zur normalen Neuberechnung.
- Eine erneute Cloud-Anbindung benötigt eine separate Kosten-Nutzen-Bewertung und eine ausdrücklich freigegebene Änderung.

### Codecov-Schwellenwerte

Codecov bewertet im Pull-Request zwei getrennte Sichten:

- `project`: Gesamt-Coverage des gemessenen Codebestands mit Zielwert `75%`
- `patch`: Coverage des neu geänderten Codes mit Zielwert `80%`

Beide Codecov-Statuschecks sind im Projekt **informational**.
Bindend bleibt die interne Governance:

- für Pull Requests `pnpm test:coverage:pr`
- für die allgemeine Coverage-Governance `pnpm coverage-gate`

Wichtig:

- Codecov berücksichtigt nur Projekte, für die im PR-Lauf auch tatsächlich `lcov.info` hochgeladen wird.
- Projekte aus `exemptProjects` in `tooling/testing/coverage-policy.json` dürfen deshalb nicht im Codecov-Flag `unittests` auftauchen.
- Der lokale Preview-Check `pnpm patch-coverage-gate --base=origin/main` nutzt denselben Workspace-Scope wie unsere interne Coverage-Governance, damit Abweichungen vor dem Push sichtbar werden.
- Lokale `src/*.js`, `src/*.d.ts` oder `src/*.d.ts.map` in Paketen verfälschen Import-Auflösung und `lcov`-Pfadzuordnung. Vor Coverage-Debugging deshalb `pnpm clean:generated-source-artifacts` und `pnpm check:file-placement` ausführen.

## Exemptions

Aktuell als coverage-exempt markiert:

- keine Projekte

Neue Exemptions sind nur in begründeten Ausnahmefällen zulässig und müssen in `tooling/testing/coverage-policy.json` dokumentiert werden.

### Reviewer-Workflow für Exemptions

- Prüfen, ob Änderungen ein exemptes Projekt betreffen.
- Prüfen, ob mindestens `lint` im betroffenen Projekt erfolgreich war.
- Prüfen, ob angrenzende nicht-exempte Projekte (z. B. `auth-runtime`, `server-runtime`, `monitoring-client`) grüne `test:unit`-Runs haben.
- Bei funktionalen Änderungen in exempten Projekten: expliziten Test-Nachweis im PR verlangen (mindestens Smoke/Contract-Run), bis die Exemption entfernt ist.

### Aktueller Status nicht-exempter Unit-Targets

- `auth-runtime`: echter `test:unit`-Run via Vitest
- `server-runtime`: echter `test:unit`-Run via Vitest
- `monitoring-client`: echter `test:unit`-Run via Vitest
- `sva-studio-react`: echter `test:unit`-Run via Vitest (`--passWithNoTests`)

### Aktueller Status nicht-exempter Coverage-Targets

- `auth-runtime`: `test:coverage` via Vitest (`--coverage`)
- `routing`: `test:coverage` via Vitest (`--coverage`)
- `server-runtime`: `test:coverage` via Vitest (`--coverage`)
- `monitoring-client`: `test:coverage` via Vitest (`--coverage`)
- `sva-studio-react`: `test:coverage` via Vitest (`--coverage`)

## PR-Checkliste

Die Merge-Checkliste für Coverage-Nachweise steht unter `../reports/PR_CHECKLIST.md`.
Policy und Floors liegen in `../../tooling/testing/coverage-policy.json`.
Die ergänzende Komplexitäts-Governance steht unter `./complexity-quality-governance.md`.

## Review-Ergänzung für Frontend-Foundations

Bei PRs mit Formular-, Frontend-HTTP- oder Hotspot-Änderungen prüfen Reviewer zusätzlich zu Floors und Coverage:

- ob neue oder tief überarbeitete Formular-Flows dem RHF-/`zodResolver`-Standard folgen
- ob HTTP-nahes Verhalten über `msw` statt über Modul-Mocks beschrieben wird
- ob für geänderte Hotspots eine `fast-check`-Property oder eine belastbare Gegenbegründung vorliegt

Ein Coverage-Pass ohne diese Nachweise ist für den Foundation-Scope nicht ausreichend.

## Troubleshooting

### `affected` ist leer (PR) / es laufen keine Coverage-Targets

**Symptom:** `pnpm test:coverage:affected` läuft durch, aber es wird keine Coverage generiert (keine `coverage/coverage-summary.json`).

**Häufige Ursachen:**

- Es gibt tatsächlich keine betroffenen Projekte mit `test:coverage` Target.
- `origin/main` ist lokal nicht aktuell (falsche `--base` Referenz).

**Vorgehen:**

```bash
git fetch origin main
pnpm test:coverage:affected
```

**Debugging:**

```bash
pnpm nx affected --target=test:coverage --base=origin/main --head=HEAD --verbose
```

Wenn der PR Änderungen enthält, aber kein Projekt als betroffen erkannt wird, prüfe:

- ob die Änderung in einem Nx-Projekt liegt (nicht z. B. nur in nicht-erfassten Ordnern)
- ob das betroffene Projekt überhaupt ein `test:coverage` Target definiert

---

### „missing coverage-summary.json“ / Coverage-Artefakte fehlen

**Symptom:** Das Coverage-Gate meldet, dass `coverage-summary.json` fehlt.

**Häufige Ursachen:**

- Coverage ist im Projekt nicht konfiguriert (z. B. `@vitest/coverage-v8` fehlt).
- `test:coverage` wird ohne Coverage-Flag/Reporter ausgeführt.
- Es existieren keine Tests (siehe „No tests configured“).

**Vorgehen:**

1. Sicherstellen, dass Coverage-Dependency installiert ist (pro Projekt):
   ```bash
   pnpm --filter <project> add -D @vitest/coverage-v8
   ```
2. `test:coverage` lokal laufen lassen:
   ```bash
   pnpm nx run <project>:test:coverage
   ```
3. Prüfen, ob im Projektverzeichnis `coverage/coverage-summary.json` und `coverage/lcov.info` erzeugt werden.

---

### Baseline-Drop („dropped by X pp“)

**Symptom:** Das Gate schlägt fehl, weil eine Metrik im Vergleich zur Baseline um mehr als die erlaubten Prozentpunkte gefallen ist.

**Vorgehen:**

- Primär: Tests ergänzen oder bestehende Tests reparieren, bis die Regression behoben ist.
- Falls die Baseline bewusst angepasst werden soll (z. B. Refactor mit geänderter Messbasis): Baseline nur nach Team-Entscheid aktualisieren:
  ```bash
  pnpm coverage-gate --update-baseline
  ```

**Hinweis:** Baseline-Updates sind kein Ersatz für fehlende Tests.

---

### Hotspot-Floor verletzt

**Symptom:** Das Gate meldet `hotspot <datei> <metrik> below floor`.

**Ursache:** Eine in `criticalProjects.<projekt>.hotspotFloors` definierte kritische Datei liegt unter dem Mindestwert für `lines`, `functions` oder `branches`.

**Vorgehen:**

- Tests gezielt für den betroffenen Hotspot ergänzen
- Falls der Hotspot durch neue Komplexität entstanden ist: Komplexitäts-Review und ggf. neue Refactoring-Aufgabe ergänzen
- Floors nur anheben oder feiner zuschneiden, nie wegen steigender Komplexität absenken

---

### Exemptions (Projekt ist coverage-exempt)

**Symptom:** Ein Projekt taucht nicht im Gate-Report auf oder beeinflusst die „global“ Auswertung nicht.

**Ursache:** Das Projekt ist in `tooling/testing/coverage-policy.json` unter `exemptProjects` gelistet.

**Vorgehen:**

- Exemption nur temporär nutzen.
- Sobald Unit-Tests vorhanden sind:
  1. Projekt aus `exemptProjects` entfernen
  2. Floors unter `perProjectFloors` setzen
  3. Baseline aktualisieren (Team-Entscheid)

---

### „No tests configured“ / keine Tests vorhanden

**Symptom:** Test-Run ist „grün“, aber es werden keine Coverage-Artefakte erzeugt.

**Häufige Ursache:** Es gibt keine Testdateien im Projekt; je nach Konfiguration kann `--passWithNoTests` den Run trotzdem erfolgreich beenden.

**Vorgehen:**

- Mindestens einen Unit-Test hinzufügen (damit Coverage erzeugt wird).
- Optional (je nach Governance-Entscheid): `--passWithNoTests` entfernen, damit fehlende Tests früh sichtbar werden.

## Migration Guide

### Neues Package zur Coverage hinzufügen

1. Dependencies für Tests und Coverage installieren:
   ```bash
   pnpm --filter <package-name> add -D vitest @vitest/coverage-v8
   ```
2. Nx Targets im `project.json` ergänzen:
   - `test:unit`
   - `test:coverage`
3. Mindestens einen Unit-Test anlegen:
   ```bash
   mkdir -p packages/<package-dir>/tests
   ```
4. Policy aktualisieren:
   - Projekt aus `exemptProjects` in `tooling/testing/coverage-policy.json` entfernen
   - `perProjectFloors.<project>` setzen
5. Baseline neu erzeugen:
   ```bash
   pnpm test:coverage
   pnpm coverage-gate --update-baseline
   ```
6. Validierung lokal ausführen:
   ```bash
   pnpm nx run <project>:test:coverage
   COVERAGE_GATE_REQUIRE_SUMMARIES=1 pnpm coverage-gate
   ```

### Quick Reference

```bash
# Alle Coverage-Targets
pnpm test:coverage

# Nur betroffene Coverage-Targets
pnpm test:coverage:affected

# Gate lokal prüfen
pnpm coverage-gate
```

### Relevante Links

- Coverage Policy: `../../tooling/testing/coverage-policy.json`
- Coverage Baseline: `../../tooling/testing/coverage-baseline.json`
- Komplexitäts-Policy: `../../tooling/quality/complexity-policy.json`
- Komplexitäts-Baseline: `../../tooling/quality/complexity-baseline.json`
- Komplexitäts-Governance: `./complexity-quality-governance.md`
- PR-Checklist: `../reports/PR_CHECKLIST.md`
