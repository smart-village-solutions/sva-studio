# Testing-Strategie

Dieses Dokument beschreibt die übergeordnete Teststrategie für das Nx-Monorepo. Es ergänzt die detaillierten Governance- und E2E-Dokumente, ersetzt sie aber nicht.

## Ziele

- schnelle Rückmeldung bei lokalen Änderungen
- hohe Typsicherheit im Strict-Mode
- reproduzierbare Qualitätsgates vor Merge und Release
- klare Trennung zwischen schnellen lokalen Checks und teureren End-to-End-Läufen

## Testportfolio

| Ebene                       | Zweck                                       | Primäre Kommandos                          |
| --------------------------- | ------------------------------------------- | ------------------------------------------ |
| Datei- und Strukturchecks   | Repo-Regeln und Ablage absichern            | `pnpm check:file-placement`                |
| Type-Checks                 | Typkonsistenz über App und Libraries        | `pnpm test:types`                          |
| Unit-Tests                  | schnelles Verhalten einzelner Module prüfen | `pnpm test:unit`                           |
| Linting                     | Code- und Regelkonformität absichern        | `pnpm test:eslint`                         |
| E2E- und Smoke-Tests        | reale Flows gegen laufende App prüfen       | `pnpm test:e2e`                            |
| Coverage- und Quality-Gates | Testabdeckung und Governance bewerten       | `pnpm test:coverage`, `pnpm coverage-gate` |

## Grundregeln

- Nach jedem neuen Codeblock oder einer wesentlichen Scope-Erweiterung laufen die betroffenen Tests; kleine Folgefixes in bestehenden PRs werden gemäß dem differenzierten Push-Workflow behandelt.
- Es wird nicht auf bekannt rotem Teststand weiterimplementiert.
- Nx-Targets sind der Standardweg für projektbezogene Läufe.
- Bei Typänderungen in neuen Codeblöcken oder wesentlichen Scope-Erweiterungen sind Type- und Unit-Checks obligatorisch; bei kleinen Folgefixes kann die Gesamtvalidierung durch die GitHub-Gates erfolgen.
- Vor größeren Test- oder Coverage-Läufen werden versehentlich erzeugte Source-Artefakte mit `pnpm clean:generated-source-artifacts` bereinigt.

## Studio-Foundations für Formulare und Frontend-Tests

Für neue oder grundlegend überarbeitete Studio-Flows gelten zusätzlich die verbindlichen Foundations aus `./studio-foundations-governance.md`:

- Formular-Flows mit echter Eingabe-, Validierungs- oder Submit-Verantwortung verwenden `react-hook-form` mit `zodResolver`.
- HTTP-nahe Frontend-Tests verwenden `msw`, sobald Request-, Fehler-, Retry- oder Response-Verhalten Teil des Testgegenstands ist.
- Modul-Mocks bleiben für rein lokale Logik ohne HTTP-Bezug zulässig, sind aber kein Ersatz für `msw` bei Netzverhalten.
- Für kritische framework-agnostische Kernlogik muss im Review explizit geprüft werden, ob eine `fast-check`-Property erforderlich ist.
- Legacy- oder Spezialausnahmen sind nur zulässig, wenn sie sowohl im PR-Kontext als auch in `./studio-form-migrationsinventur.md` nachvollziehbar dokumentiert sind.

## Testablage und Ownership

- Der Standard für neue Unit-Tests in Packages ist kolokiert unter `packages/<projekt>/src/**/*.test.ts` oder `*.test.tsx`.
- Beim Zusammenführen der Blob-Shards von `sva-studio-react` und `plugin-waste-management` wird die erwartete Testmenge aus der jeweiligen Vitest-Konfiguration ohne zusätzlichen Verzeichnisfilter ermittelt. Für diese Partitionen werden Tests unter `src/` und `tests/` gleichermaßen auf Vollständigkeit geprüft; reguläre `direct-*`- und `remaining-*`-Partitionen übernehmen dagegen die einzelnen Coverage-Reports ohne diese Inventarprüfung.
- Der Standard für neue App-nahe Tests ist kolokiert unter `apps/<app>/src/**/*.test.ts` oder `*.test.tsx`.
- `packages/<projekt>/tests/` ist für paketweite Integrations-, Contract- und Composition-Tests reserviert.
- `apps/<app>/tests/integration/` ist für appweite Integrations-Tests ohne echten Browser reserviert.
- `apps/<app>/e2e/` enthält ausschließlich Browser- und Systemtests.
- Root-weite Ordner wie `testing/` oder `tests/` sind nur für gemeinsame Test-Infrastruktur gedacht, nicht für normale fachliche Projekt-Tests.
- Bestehende gemischte Altstruktur wird nicht sofort umgebaut; für neue Tests gilt diese Einordnung als Default.

## Empfohlener lokaler Workflow

### Kleine oder klar eingegrenzte Änderung

1. Betroffenes Projekt oder Paket identifizieren.
2. `pnpm nx run <projekt>:test:unit` oder affected-Targets ausführen.
3. Bei Typbezug zusätzlich `pnpm nx run <projekt>:typecheck` oder `pnpm test:types`.

### Größerer Änderungsblock

1. `pnpm check:file-placement`
2. `pnpm test:types`
3. `pnpm test:unit`
4. `pnpm test:eslint`
5. bei UI-, Routing- oder Integrationswirkung zusätzlich `pnpm test:e2e`

### Vor initialem oder wesentlich scope-erweiterndem Code-Push

- den affected Scope zuerst mit `pnpm nx show projects --affected --withTarget=test:unit --base=origin/main` messen
- bei kleinem Scope `pnpm test:unit:affected`
- bei Typänderungen zusätzlich `pnpm test:types:affected`
- bei PR-relevanten Quality-Gate-, Coverage-, Logging-, Auth-, Routing- oder Build-Änderungen nach Möglichkeit zusätzlich `pnpm test:pr`
- bei isolierten App-Änderungen alternativ gezielt:
  - `pnpm nx run sva-studio-react:test:unit:ui`
  - `pnpm nx run sva-studio-react:test:unit:routes`
  - `pnpm nx run sva-studio-react:test:unit:hooks`
    Deckt im `affected`-Pfad auch nicht-serverseitige Änderungen unter `apps/sva-studio-react/src/lib/` ab.
  - `pnpm nx run sva-studio-react:test:unit:server`

### Vor kleinem Folgefix in einem bestehenden PR

- keine breite lokale Wiederholung von `pnpm test:unit:affected`, `pnpm test:types:affected` oder `pnpm test:pr` allein wegen des Pushs
- einen gezielten Test nur ausführen, wenn er den unmittelbar geänderten Pfad schnell und aussagekräftig absichert oder ein konkretes CI-Fehlersignal reproduziert
- reine Text-, Kommentar- und Dokumentationsänderungen ohne Tests pushen
- spezielle Pflicht-Gates für Security, Auth, Datenintegrität, Migrationen und Server-Runtime beibehalten
- nach dem Push die GitHub-Gates für den exakten neuen HEAD als führende Gesamtvalidierung auswerten

### Vor erster PR-Erstellung

- nach Möglichkeit `pnpm test:pr`

`pnpm test:pr` spiegelt den blockierenden GitHub-PR-Pfad so nah wie lokal sinnvoll möglich:

- `pnpm check:file-placement`
- `affected` oder `full` für `lint`, `test:unit`, `test:types`, `test:coverage` abhängig vom PR-Scope
- bei isolierten App-only-Änderungen führt der Unit-Pfad nur die betroffenen `sva-studio-react`-Slices aus; gemischte oder unklare Änderungen fallen auf das aggregierte App-Target zurück
- `pnpm sonar-new-code-gate --base=origin/main` für die lokale New-Code-Coverage
- `pnpm coverage-gate` im PR-Modus
- `pnpm complexity-gate`
- `affected`, `full` oder No-op für `test:integration` abhängig von Laufzeit-/Routing-/Transportwirkung
- relevanter App-Build; vollständiges App-E2E gehört bewusst nicht zum PR-Pfad

Die PR-Selektion folgt einem einheitlichen `affected-first`-Modell:

- Reine Doku-/Meta-Änderungen enden als erfolgreicher No-op.
- Normale Paketänderungen laufen affected.
- Echte globale Workspace-Dateien wie `pnpm-lock.yaml`, `nx.json`, `tsconfig.base.json`, `eslint.config.mjs`, `vitest.config.ts` und `vitest.workspace.ts` eskalieren `lint`, `unit`, `types` und `coverage` bewusst auf volle Läufe.
- Workflow- und CI-Dateien wie `.github/workflows/**`, `.github/actions/**`, `scripts/ci/**`, Root-`package.json` oder `tsconfig.scripts.json` werden gezielt über `tooling-testing` abgesichert und erzwingen nicht automatisch volle Produkt-Läufe für `lint`, `unit`, `types` und `coverage`.
- `integration` eskaliert nur bei tatsächlicher Laufzeit-, Routing-, Auth- oder Transportwirkung. App-E2E läuft vollständig nach dem Merge auf `main`, nightly oder manuell zu Diagnosezwecken.

Im GitHub-PR-Pfad startet `Unit Fast Feedback` parallel zum vollständigen Restpfad. Der stabile Required Check `Unit` wird erst durch den finalen Aggregator gesetzt, der beide Head-SHA-gebundenen, disjunkten Evidenzen fail-closed prüft. Die beiden Unit-Shards verwenden pro Workflow-Run stabile Artefaktnamen. Bei einem partiellen GitHub-Rerun ersetzt der erneut ausgeführte Shard nur seine eigene Evidenz; die gültige Evidenz eines bereits erfolgreichen, nicht erneut ausgeführten Shards bleibt für die Aggregation verfügbar. `Coverage` verwendet analog einen stabilen Aggregator über versionierte Projekt-Shards und ein vom Run-Attempt unabhängiges Coverage-Artefakt; fehlende, doppelte, veraltete oder überlappende Reports sind Gate-Fehler.

Nicht vollständig lokal abbildbar bleiben externe PR-Dienste wie SonarCloud, Codecov und CodeQL. `pnpm test:pr` deckt jetzt aber neben der Repo-Coverage auch die lokale Patch-Coverage ab und reduziert damit die häufigsten Abweichungen zwischen lokalem Stand und GitHub-Checks deutlicher.

#### Redis und PostgreSQL in GitHub Actions

Die Studio-Workflows für Build, App E2E, Main-CI und PR-CI beziehen ihre Redis- und PostgreSQL-Testimages aus `ghcr.io/smart-village-solutions/sva-studio-ci-redis` und `ghcr.io/smart-village-solutions/sva-studio-ci-postgres`. Die Pakete enthalten Kopien der Docker Official Images und sind für die Runner ohne Anmeldung lesbar. Die Workflows verwenden den SHA-256-Digest des OCI-Index. Die Action [prepare-ci-service-images](../../.github/actions/prepare-ci-service-images/action.yml) lädt die Images vor und setzt ihre gewohnten Tags lokal auf dem Runner, damit Runtime- und Schema-Checks dieselben Testskripte wie in der lokalen Entwicklung ausführen.

Bei einem Image-Update zuerst den Digest des Docker Official Image prüfen und den vollständigen OCI-Index einschließlich aller Plattformen unverändert kopieren. Dafür eignet sich `skopeo copy --all --preserve-digests`. Vor der Änderung der Workflow-Pins muss ein anonymer Abruf am GHCR-Ziel denselben Digest liefern. Redis und PostgreSQL 16 werden auch in der [Plugin-Referenz](https://github.com/smart-village-solutions/sva-studio_plugin-application-overview/blob/main/.github/workflows/quality.yml) verwendet. Der dortige Kompatibilitätsjob startet zusätzlich PostgreSQL 17. Nach der Freigabe des Plugin-Workflows müssen beide Studio-Aufrufer auf dessen freigegebenen Commit zeigen.

### Vor Merge oder Release

- `pnpm test:unit`
- `pnpm test:types`
- `pnpm test:eslint`
- `pnpm test:e2e`

## Strategie nach Risiko

| Änderungstyp                                     | Mindestnachweis                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------ |
| reine Doku oder nicht-funktionale Repo-Anpassung | `pnpm check:file-placement`                                        |
| Library- oder Kernlogik                          | Type-Checks und Unit-Tests                                         |
| Routing, UI oder Request-Flows                   | Type-Checks, Unit-Tests, relevante E2E-Smokes                      |
| Deployment- oder Betriebsänderung                | File-Placement, relevante Tests, Rendern der Compose-Konfiguration |
| Architektur- oder Governance-Änderung            | Doku-Update plus passende technische Nachweise                     |

## Risikoklassen nach Projektfamilie

Die konkrete Testtiefe wird zusätzlich über die Risikoklasse des betroffenen Projekts oder Packages gesteuert. Der QS-Mindeststandard unter `./qs-mindeststandard-sva-studio.md` bleibt die maßgebliche Quelle; die folgende Tabelle ist bewusst nur ein Kurz-Auszug für die Testing-Perspektive.

| Risikoklasse | Typische Projekte                                                                                                   | Erwartete Testtiefe                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| hoch         | `sva-mainserver`, `auth-runtime`, `iam-admin`, `iam-core`, `iam-governance`, `instance-registry`, `data`, `routing` | Type-, Unit- und bei Flow- oder Vertragswirkung zusätzliche Integrations- oder E2E-Nachweise |
| mittel       | `data-client`, `monitoring-client`, `plugin-sdk`, `server-runtime`, `studio-module-iam`                             | Type- und Unit-Tests; Integrationstests bei Schnittstellen- oder Runtime-Wirkung             |
| normal       | `studio-ui-react`, fachliche Plugin-Packages, Doku- und Governance-Pfade                                            | gezielte Nachweise für den betroffenen Scope; bei UI mindestens Accessibility-Selbstprüfung  |

Wenn eine Änderung mehrere Projektfamilien berührt, gilt die höchste betroffene Risikoklasse.

## E2E-Strategie

E2E-Läufe sichern die kritischen Browser- und Integrationspfade ab. Das Detailsetup, die Pflichtdienste und der CI-Workflow stehen in `./app-e2e-integration-testing.md`.

E2E ist besonders wichtig bei:

- Shell-, Routing- oder Auth-Änderungen
- Änderungen an Server-Funktionen oder Transportpfaden
- Releases mit Deployment- oder Infrastrukturwirkung

## Coverage und Governance

Die detaillierten Floors, Hotspots und CI-Regeln bleiben in `./testing-coverage.md` dokumentiert.

Diese Strategie definiert nur die Leitplanken:

- Coverage-Gates werden nicht durch Ausnahmeregeln umgangen.
- Exemptions sind temporär und müssen aktiv zurückgebaut werden.
- Kritische Hotspots brauchen gezielte Tests statt bloß global höherer Zahlen.
- Dateien dürfen nur in gut begründbaren Ausnahmefällen von Coverage-, New-Code- oder CPD-Gates ausgenommen werden.
- Zulässige Ausnahmefälle sind vor allem generierte Artefakte oder ressourcenartige Dateien ohne sinnvolles Qualitätssignal aus Coverage oder Duplikationsmessung.
- Fehlende Testbarkeit ist kein Freifahrtschein für Exclusions; in solchen Fällen sind Tests nachzuziehen oder die betroffene Datei strukturell testbarer zu schneiden.
- Coverage allein ersetzt nicht die Foundation-Governance: Ein grüner Lauf legitimiert weder Formular-Flows außerhalb des RHF-Standards noch HTTP-nahe Tests ohne `msw` oder ungeprüfte Hotspots ohne `fast-check`-Entscheidung.

## Umgang mit Fehlern und Flakes

- Erst den Scope eingrenzen: Projekt, Target, betroffene Datei.
- Reproduzierbarkeit lokal herstellen, bevor Workarounds dokumentiert werden.
- PR-Gates priorisieren direkt geänderte Projekte. Erst nach deren Erfolg folgt der disjunkte übrige affected Scope; die Priorisierung reduziert nicht die finale Abdeckung.
- Deterministische Fehler brechen den betroffenen PR-Gate-Pfad früh ab und werden nicht pauschal wiederholt. Nur klassifizierte temporäre Infrastrukturfehler dürfen targetgenau erneut laufen.
- Flaky Tests werden entweder stabilisiert oder vorübergehend explizit aus dem Pflichtpfad herausgenommen, aber nicht stillschweigend ignoriert.
- Flake-anfällige Vitest-Targets im Pflichtpfad laufen bevorzugt seriell, wenn Parallelisierung nachweislich Race- oder Timing-Probleme erzeugt.
- Große App-Suiten werden bei wachsendem Umfang in stabile Nx-Slices aufgeteilt, statt dauerhaft als einzelner monolithischer Target weiterzuwachsen.
- Playwright verwendet in Pull Requests nach dem vorhandenen Retry `maxFailures: 1`; Main und Nightly sammeln weiterhin die vollständige Fehlermatrix.
- Jede bewusste Testlücke braucht dokumentierte Folgearbeit.

## Dokumentationspflicht

Neue Features, Architekturänderungen oder neue Betriebswege müssen die betroffenen Doku-Einstiege unter `docs/` aktualisieren. Testing-Nachweise allein ersetzen keine aktualisierte Betriebs- oder Architekturdokumentation.

## Verweise

- Coverage-Governance: `./testing-coverage.md`
- Studio-Foundations-Governance: `./studio-foundations-governance.md`
- App-E2E-Integration: `./app-e2e-integration-testing.md`
- Review-Governance: `./review-agent-governance.md`
- QS-Mindeststandard: `./qs-mindeststandard-sva-studio.md`
- Architekturüberblick: `../architecture/README.md`
