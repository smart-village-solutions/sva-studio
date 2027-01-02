# Development Rules

Development Regeln

**Tags:** rules

---

# Development Rules - Non-Negotiable

## 🚨 Critical Project Guidelines

These rules are **NON-NEGOTIABLE** and must be followed in all development work.

---

## 1. Text & Data Management

### ✅ REQUIRED

- UI-Texte stammen aus den versionierten TypeScript-Sprachressourcen des zuständigen Hosts oder Plugins.
- **All data** must be fetched from the database
- Use language keys (e.g., `t('navigation.dashboard')`) for all displayed text
- **ALWAYS use translation keys** - no exceptions for "quick fixes" or "temporary solutions"
- Neue Texte brauchen einen Eintrag in jeder für die jeweilige Ausgabe unterstützten Sprache. Für die Studio-Oberfläche sind das Deutsch (`de`) und Englisch (`en`).

### ❌ FORBIDDEN - ZERO TOLERANCE

- **Hardcoded text strings in components** (absolutely forbidden)
- Inline text that is not using the translation system
- Any user-facing text without proper translation
- "Temporary" hardcoded strings (they become permanent)
- Mixing hardcoded text with translation keys

**Why this is critical:**

- Breaks internationalization for all users
- Creates maintenance nightmares
- Violates accessibility standards
- Makes the app unprofessional

**Example:**

```tsx
// ❌ ABSOLUTELY WRONG - FORBIDDEN
<h1>Dashboard</h1>
<Button>Speichern</Button>
<p>Willkommen zurück!</p>

// ❌ ALSO WRONG - Mixed approach
<h1>{t('navigation.dashboard')}</h1>
<Button>Speichern</Button>  // Hardcoded!

// ✅ CORRECT - Translation keys everywhere
<h1>{t('navigation.dashboard')}</h1>
<Button>{t('common.save')}</Button>
<p>{t('common.welcomeBack')}</p>
```

**Enforcement:**

- All PRs with hardcoded strings will be **rejected immediately**
- Code reviews must check for hardcoded text
- If you find hardcoded text, create a ticket and fix it **immediately**

---

## 1.1 Repository File Placement (Enforced)

### ✅ REQUIRED

- Run `pnpm check:file-placement` before opening a PR
- Store debug scripts only in:
  - `scripts/debug/auth/`
  - `scripts/debug/otel/`
- Store staging docs only in: `docs/staging/YYYY-MM/`
- Store PR docs only in: `docs/pr/<number>/`
- Store operational reports only in: `docs/reports/`
- Store current documentation by ownership in:
  - `docs/architecture/` or `docs/adr/` for architecture and decisions
  - `docs/development/` for implementation, local setup, and testing
  - `docs/operations/` for executable operational runbooks
  - `docs/reference/` or `docs/api/` for stable contracts and schemas
  - `docs/governance/` for process and approval rules
- Register new current documents in the responsible area index and keep `docs/README.md` as the central entry point
- Treat `docs/guides/` as the location of the canonical rollout compatibility anchor only. Add all other documentation to its responsible area; `docs/governance/dokumentationsmigration.md` records the completed migration
- Keep `docs/guides/studio-rollout-process.md` at its current path as the only normative regular Studio rollout procedure

### ❌ FORBIDDEN

- New markdown files in repository root (except: `README.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `DEBUGGING.md`, `DEVELOPMENT_RULES.md`, `AGENTS.md`)
- Legacy document paths such as:
  - `docs/STAGING-TODOS.md`
  - `docs/SECTION_7_VALIDATION_REPORT.md`
  - `docs/pr45-*.md`
  - `docs/pr-45-*.md`
- New general documentation under `docs/guides/`
- Root-level debug scripts like:
  - `debug_test.ts`
  - `test_session_loading.ts`
  - `test-otel-phase1.ts`
  - `test-otel-provider-creation.ts`
  - `test-otlp-direct.ts`

**Enforcement**

- CI workflow `File Placement` blocks non-compliant changes.
- Optional local pre-commit hook:
  1. `pnpm hooks:install`
  2. commit (hook runs `pnpm check:file-placement:staged`)

---

## 1.2 Server-Package-Runtime und Node-ESM

### ✅ REQUIRED

- Für Workspace-Packages, deren `dist/*.js` direkt von Node geladen wird, müssen relative Runtime-Imports und Re-Exports explizite Laufzeitendungen tragen, in der Regel `.js`.
- Runtime-Imports auf andere Workspace-Packages müssen im jeweiligen `package.json` unter `dependencies` deklariert sein.
- Vor PR und Push für Änderungen an serverseitigen Packages `pnpm check:server-runtime` ausführen; das Gate läuft zusätzlich in `pnpm test:types`.
- Bei neuen Server-Packages denselben Guard früh mitdenken und als Nx-Target `check:runtime` integrieren.
- Bei Änderungen an CI-/Workspace-Skripten unter `scripts/ci/` oder Root-TS-Skripten muss zusätzlich der Skript-Typecheck laufen: `pnpm exec tsc -p tsconfig.scripts.json --noEmit` oder ein Wrapper, der ihn sicher einschließt.

### ❌ FORBIDDEN

- Relative Runtime-Imports wie `./server`, `../types` oder `export * from './foo'` in Node-ESM-relevanten Packages ohne Endung.
- Verlassen auf transitive, Root- oder Alias-Auflösung für echte Runtime-Dependencies.
- Annahme, dass `moduleResolution: "Bundler"` oder Vite/`tsx` automatisch garantiert, dass gebautes `dist/*.js` in Node korrekt läuft.

**Warum diese Regel kritisch ist:**

- TypeScript ist hier die Quellsprache, die Laufzeit ist dennoch Node mit ESM-Regeln.
- `moduleResolution: "Bundler"` verdeckt Fehler, die erst in gebauten Packages auftreten.
- Ohne Guard fallen Probleme oft erst spät im Dev-Server oder im produktionsnahen Laufzeitpfad auf.

**Pflicht-Checks:**

```bash
pnpm check:server-runtime
pnpm test:types
```

**Referenzdoku:**

- `docs/development/server-package-runtime-guards.md`

---

## 1.2a Datenbankschema-Snapshot und Pflegepflicht

### ✅ REQUIRED

- Das kanonische Soll-Datenbankschema des Repositories ist als Snapshot unter `docs/development/studio-db-schema-final.sql` präsent zu halten.
- Die begleitende Übersicht und Einordnung liegt unter `docs/development/studio-db-schema.md`.
- Vor Änderungen an Migrationen, DB-Strukturen, Tabellen, Constraints, Indizes, RLS-Policies, Triggern oder DB-Funktionen muss der bestehende Snapshot konsultiert werden.
- Nach jeder Schemaänderung muss der Snapshot `docs/development/studio-db-schema-final.sql` fortgeschrieben werden.
- Wenn sich der Live-Stand relevant vom Repo-Soll unterscheidet, muss der Drift in `docs/development/studio-db-schema.md` dokumentiert oder aktualisiert werden.
- PRs mit Datenbankschemaänderungen müssen explizit prüfen, ob die Schema-Dokumentation und der Snapshot mitgeändert wurden.

### ❌ FORBIDDEN

- Datenbankschemaänderungen nur in Migrationen umzusetzen, ohne den Snapshot zu aktualisieren.
- Neue Tabellen, Spalten, Constraints, RLS-Regeln, Trigger oder Funktionen einzuführen, ohne das bestehende Schema als Referenz zu prüfen.
- Das DB-Schema ausschließlich implizit aus verstreuten Migrationsdateien ableiten zu müssen, obwohl der Snapshot angepasst werden müsste.

**Warum diese Regel kritisch ist:**

- Sie macht das vorhandene Schema an einer zentralen Stelle sichtbar.
- Sie reduziert Fehlannahmen bei Erweiterungen und Refactorings.
- Sie verhindert, dass das tatsächliche Soll-Schema mit jeder Migration schwerer rekonstruierbar wird.

**Kanonische Referenzen:**

- `docs/development/studio-db-schema-final.sql`
- `docs/development/studio-db-schema.md`
- `packages/data/migrations/*.sql`

---

## 1.3 Action-ID-Namensmodell und Namespace-Ownership

### ✅ REQUIRED

- Alle autorisierbaren Action-IDs müssen langfristig das fully-qualified Format `<namespace>.<action>` verwenden.
- Das gilt sowohl für Core-/interne Actions als auch für Plugin-Actions.
- Neue Actions dürfen nicht als unqualifizierte Kurzformen wie `read`, `write`, `create`, `update` oder ähnliche freie Strings eingeführt werden.
- Plugin-Actions dürfen ausschließlich im eigenen Plugin-Namespace definiert werden.
- Reservierte Core-Namespaces dürfen nicht von Plugins verwendet werden.
- Cross-Namespace-Verwendung darf nur über einen expliziten Bridge-, Alias- oder Migrationsvertrag eingeführt werden.

### ❌ FORBIDDEN

- Neue autorisierbare Actions ohne Namespace einführen.
- Kurzformen implizit auf einen Namespace umdeuten, z. B. `read -> content.read` oder `create -> news.create`.
- Plugin-Actions in reservierten Core-Namespaces deklarieren.
- Core- und Plugin-Actions mit unterschiedlichen Namenskonventionen weiterentwickeln.

**Warum diese Regel kritisch ist:**

- Sie verhindert Namespace-Kollisionen und implizite Sicherheitsannahmen.
- Sie macht IAM-, Audit- und Routing-Entscheidungen deterministisch nachvollziehbar.
- Sie hält das Modell für Core und Plugins konsistent, statt zwei konkurrierende Action-Systeme zu pflegen.

**Zielbeispiele:**

```ts
// ✅ Core / intern
const readAction = 'content.read';
const manageUsersAction = 'iam.users.manage';

// ✅ Plugin
const createNewsAction = 'news.create';
const updateNewsAction = 'news.update';

// ❌ Verbotene Kurzformen für neue autorisierbare Actions
const invalidReadAction = 'read';
const invalidCreateAction = 'create';
```

### Autorisierung von Plugin-Aktionen

- Plugins nutzen für jede Aktion die zentrale [IAM-Entscheidung](openspec/specs/iam-access-control/spec.md) für Instanz, aktiviertes Modul, effektive Rechte und gegebenenfalls den konkreten Datensatz. Die UI folgt den vom Host ermittelten Befugnissen. Der Server prüft auch direkte Aufrufe.
- Eigentümerschaft, Organisationsmitgliedschaft und [aktiver Organisationskontext](openspec/specs/iam-organizations/spec.md) sind getrennt zu behandeln. Plugins dürfen instanzweite Rechte und den Datensatzscope `all` weder an eine Organisationsmitgliedschaft noch an die Auswahl einer Organisation knüpfen. Ein Rollenname wie `system_admin` ersetzt keine Berechtigungsprüfung.
- Für Aktionen, die ausdrücklich im Namen einer Organisation ausgeführt werden, muss der Fachvertrag den erforderlichen Kontext benennen. Prüfe die [Geltungsbereiche für Inhaltsrechte](docs/development/plugin-development.md#geltungsbereiche-für-inhaltsrechte) für die betroffenen Aktionen mit und ohne aktive Organisation.

---

## 1.4 Server-Orchestrierung und Routing-Verantwortung

### ✅ REQUIRED

- Das aktuelle Architekturmodell darf beibehalten werden:
  - `@sva/routing` bleibt das kanonische Modell für UI-/TanStack-Routing.
  - Der App-Entry `apps/sva-studio-react/src/server.ts` darf app-spezifische Server-Orchestrierung, Vorab-Dispatch und Transport-Diagnostik bündeln.
- `server.ts` ist als Composition Root zu behandeln:
  - neue Fachlogik, Validierung oder domänenspezifische Entscheidungslogik sollen nicht dort anwachsen
  - stattdessen in dedizierte Module oder Packages verschieben, sobald sie nicht mehr nur reines Wiring sind
- Strukturrefactorings wie ein aggregierter Package-Dispatcher oder das Herausziehen der Orchestrierung sind nur dann zu priorisieren, wenn konkrete Reibung vorliegt, zum Beispiel:
  - hohe Änderungsfrequenz im Entry-Point
  - sinkende Testbarkeit
  - Wiederverwendungsbedarf über mehrere Apps
  - wachsender Aufwand beim Ergänzen neuer Spezialrouten oder Bypass-Pfade
- `createServerFn`-Wrapper bleiben grundsätzlich App-Adapter. Framework-agnostische Geschäftslogik gehört in Packages; die TanStack-Start-Bindung wird nur mit klarer Begründung in ein Package verschoben.

### ❌ FORBIDDEN

- UI-Routing und HTTP-Dispatch begrifflich oder architektonisch unklar zu einem einzigen "kanonischen Routing-Modell" zu vermischen.
- `server.ts` schrittweise zu einem Sammelpunkt für fachliche Sonderlogik auszubauen.
- Framework-Kopplung in Domänenpackages einzuführen, nur um dünne App-Adapter-Dateien zu vermeiden.
- Architektur-Refactorings ohne klaren Nutzen, messbare Reibung oder dokumentierte Zielsetzung anzustoßen.

**Warum diese Regel wichtig ist:**

- Sie schützt vor unnötigen Architekturumbauten ohne akuten Nutzen.
- Sie hält die Trennung zwischen kanonischem UI-Routing und app-spezifischem Server-Transport klar.
- Sie erlaubt pragmatische Weiterentwicklung, ohne `server.ts` unkontrolliert wachsen zu lassen.

---

## 1.5 Ausnahme: Explizit angeordnete Schnelliterationsphase

### ✅ REQUIRED

- Bei ausdrücklich angeordneter Schnelliterationsphase dürfen betroffene Unit-, Type-, Lint- und E2E-Tests für einzelne kleinteilige Änderungsblöcke vorübergehend zurückgestellt werden.
- Diese Ausnahme gilt nur für schnelle Feedback-Schleifen während der Umsetzung und nicht für die lokale Freigabe eines initialen oder wesentlich scope-erweiternden Code-Pushs, eines neuen PRs oder eines Releases.
- Die ausgesetzten Prüfungen müssen vor dem initialen beziehungsweise wesentlich scope-erweiternden Code-Push oder vor PR-Erstellung vollständig nachgezogen werden. Für kleine Folgefixes in einem bestehenden PR gilt stattdessen die differenzierte Push-Regel aus Abschnitt 5.2.
- Während einer solchen Phase darf kein grüner Teststand behauptet oder impliziert werden.
- Die Anweisung zur Schnelliterationsphase muss im Arbeitskontext ausdrücklich vorliegen.
- Der Verzicht auf Prüfungen muss im Arbeitskontext transparent benannt werden.
- Pro Änderungsblock ist der Umfang so klein wie möglich zu halten, damit die nachgezogene QS eindeutig bleibt.

### ❌ FORBIDDEN

- Verwendung dieser Ausnahme für Änderungen mit Sicherheitsbezug
- Verwendung dieser Ausnahme für Änderungen an Authentifizierung, Autorisierung oder Validierung
- Verwendung dieser Ausnahme für Änderungen an Datenbank-Schema, Migrationen, RLS, Triggern oder DB-Funktionen
- Verwendung dieser Ausnahme für Änderungen an serverseitigen Runtime-Pfaden oder Node-ESM-kritischen Workspace-Packages
- Verwendung dieser Ausnahme, wenn bereits ein bekannter roter Teststand auf denselben betroffenen Bereich hinweist
- Behauptung oder Implizierung eines grünen Teststands während einer aktiven Schnelliterationsphase

**Weiterhin verbindlich:**

- Vor einem initialen beziehungsweise wesentlich scope-erweiternden Code-Push, einem neuen PR oder einem Release gelten wieder alle regulären Gates; kleine Folgefixes in einem bestehenden PR folgen Abschnitt 5.2.
- `pnpm check:server-runtime` bleibt für betroffene serverseitige Packages verpflichtend.
- Dokumentationspflichten, Architekturpflichten und alle übrigen Non-Negotiable-Regeln bleiben unverändert bestehen.

---

## 1.6 Plan-Checkboxen und Umsetzungsstand

Offene Implementierungsarbeit wird in GitHub Issues geführt. Ein
archivierter Plan mit übertragenen Restaufgaben verlinkt die zuständigen
Issues und trägt den Status `ÜBERTRAGEN`. OpenSpec-Checklisten führen
weiterhin den Nachweis für ihre Anforderungen und Abnahmekriterien.

### ✅ REQUIRED

- Die Checkboxen im zuständigen GitHub Issue und in der zugehörigen OpenSpec-Checkliste während der Umsetzung fortlaufend pflegen.
- Nach jedem abgeschlossenen Änderungsblock sind die zugehörigen Plan-Schritte im selben Arbeitszug auf `- [x]` zu setzen oder bei bewusst verworfenem Scope klar zu bereinigen.
- Vor Commit, Push oder PR ist zu prüfen, ob der tatsächliche Umsetzungsstand und die Checkboxen im betroffenen Plan noch übereinstimmen.
- Wenn eine Umsetzung inhaltlich abgeschlossen ist, darf kein Plan mit offensichtlich veraltetem offenen Checkbox-Stand zurückbleiben.
- Bei der Übernahme eines Bestandsplans den belegten Stand festhalten und die historische Fassung im selben Lieferabschnitt archivieren. Nummerierte Pläne gehören nach `plans/archive/`, ältere Superpowers-Pläne nach `docs/superpowers/archived-plans/`. Den jeweiligen Index mitführen.
- Gehört ein ausstehender Rollout oder Betriebsnachweis zu einem bestehenden separaten OpenSpec, beim Abschluss des Implementierungsplans dorthin verlinken. Ausstehende Abnahmekriterien innerhalb des Planumfangs im zuständigen GitHub Issue oder OpenSpec aufführen.

### ❌ FORBIDDEN

- Plan-Schritte umzusetzen, ohne den Checkbox-Stand im Plan nachzuführen.
- Gemergte oder pushbereite Änderungen mit sichtbar veraltetem Plan-Status als „fertig“ zu behandeln.
- Plan-Checkboxen nachträglich pauschal abzuhaken, wenn der tatsächliche Umsetzungsstand nicht belastbar geprüft wurde.
- Eine übertragene historische Plandatei als zweiten aktiven Backlog zu führen.

**Warum diese Regel wichtig ist:**

- Veraltete Plan-Checkboxen erzeugen falschen Backlog und machen Folgearbeit unnötig teuer.
- Der Plan ist nicht nur Entwurf, sondern auch Ausführungs- und Statusartefakt.
- Dokumentationsdrift bei Plänen ist genauso problematisch wie Drift bei Architektur- oder Schema-Dokumentation.

---

## 1.7 Proportionaler Projektzuschnitt und Invariantenprüfung

Prozessaufwand richtet sich nach fachlichem Risiko, Kopplung und Fehlerfläche,
nicht pauschal nach der Zahl geänderter Dateien oder Zeilen. Kleine, lokal
begrenzte Änderungen sollen direkt und mit dem kleinsten aussagekräftigen
Nachweis umgesetzt werden. Vorhaben mit mehreren eigenständig lieferbaren
Fähigkeiten oder neuen systemübergreifenden Invarianten müssen dagegen vor der
Implementierung in reviewbare Abschnitte zerlegt werden.

### Anti-Ausdehnungsregel

Standard ist die Erweiterung des bestehenden zuständigen Pfads. Vor neuer
Eigenlogik sind vorhandene Projekt- und Workspace-Lösungen, TypeScript/Stdlib,
Browser-/Node-Plattform, Datenbankmittel und etablierte Dependencies zu prüfen.
Neue Packages, Services, Provider, Factories, Gates, Workflows, Agenten,
Skripte, Spezifikationen oder Konfigurationsschichten sind nur zulässig, wenn
ein konkreter aktueller Bedarf im bestehenden Pfad nicht korrekt erfüllt werden
kann.

Vor einem neuen Artefakt müssen in höchstens zwei Sätzen die belegte Lücke, der
unmittelbare Verbraucher und der Grund gegen die Erweiterung einer bestehenden
Lösung benannt werden. Ist das nicht möglich, wird das Artefakt nicht angelegt.
Etablierte Dependencies sind zulässig, wenn sie komplexe oder riskante Domänen
mit weniger langfristiger Ownership abdecken; für triviale Hilfslogik wird
keine neue Dependency eingeführt.

Ersetzt eine Änderung einen bestehenden Pfad, wird dieser im selben
Lieferabschnitt gelöscht. Vor der Entfernung die regulären Einstiegspunkte,
dynamisch geladene Beiträge und öffentlich zugesagte Exporte prüfen. Tests,
die nur den Altpfad aufrufen, begründen dessen Fortbestand nicht. Weiterhin
gültige Verhaltenszusagen am zuständigen Einstiegspunkt absichern. Tests und
Hilfscode, die ausschließlich die abgelöste Implementierung stützen, mit ihr
entfernen. Aktuelle Anleitungen auf den gültigen Pfad umstellen.

Parallele Pfade sind nur für eine unvermeidbare Migration mit expliziter
Endbedingung und festgelegter Entfernung zulässig. Keine Kontrollschicht darf
ausschließlich eine andere Kontrollschicht koordinieren. Neue CI-Gates, Wrapper, Agenten oder
Governance-Dokumente benötigen einen eigenständigen, messbaren Sicherheits-
oder Qualitätsgewinn.

Spekulative Erweiterbarkeit ist kein Nutzen. Hooks, Optionen, Interfaces,
Adapter oder Konfigurationen für noch nicht existierende Verbraucher sind nicht
zulässig. Vor Abschluss wird geprüft, welche Konzepte, Dateien und
Ausführungspfade hinzugefügt und entfernt wurden. Wächst die technische oder
organisatorische Oberfläche stärker als die unmittelbar gelieferte Fähigkeit,
wird der Entwurf vereinfacht oder neu zugeschnitten.

### Einordnung vor der Umsetzung

Eine vertiefte Vorabklärung ist insbesondere erforderlich, wenn eine Änderung
mehrere der folgenden Eigenschaften verbindet:

- neue verteilte, nebenläufige oder asynchrone Zustandsübergänge
- neue Trust Boundaries, Autorisierungsgrenzen oder extern geladene Verträge
- gekoppelte Änderungen an Persistenz, Migration, Runtime und Deployment
- mehrere Dispatch-, Queue-, Worker-, Retry- oder Recovery-Pfade
- mehrere fachlich eigenständig liefer- und reviewbare Fähigkeiten
- eine Migration eines bestehenden Verbrauchers auf eine neue
  Plattformabstraktion

Eine kleine Änderung bleibt im proportionalen Schnellpfad, wenn sie lokal
begrenzt ist, keine neue systemübergreifende Invariante einführt und weder eine
neue Trust Boundary noch verteilte Zustands-, Migrations- oder
Deployment-Semantik verändert. Dazu zählen typischerweise kleine Bugfixes,
Text- und UI-Korrekturen sowie begrenzte Refactorings ohne neue
Verhaltensdimension. Für solche Änderungen sind keine künstlichen PR-Stacks,
Zustandsmatrizen oder zusätzlichen OpenSpec-Changes zu erzeugen. Das gilt auch
für eine gemeinsam genutzte UI-Komponente, solange sich keine fachlichen oder
sicherheitsrelevanten Verträge ändern. Eine zusammengehörige UI-Korrektur samt
betroffenen bestehenden Bildreferenzen bleibt in einem Lieferabschnitt; der
gemeinsame Baustein allein begründet keinen umfangreicheren Prüfprozess.

### Leitlinien für systemübergreifende Großvorhaben

Die folgenden Punkte sind eine Auswahl- und Prüfhilfe, keine mechanisch
vollständig abzuarbeitende Checkliste. Das Team wählt die für Risiko und
Änderungsbild relevanten Punkte, darf Form, Reihenfolge und Artefakte anpassen
und dokumentiert nur wesentliche Abweichungen oder bewusst akzeptierte Risiken.
Entscheidend sind nachvollziehbare Grenzen, überprüfbare Behauptungen und
angemessene Evidenz, nicht die Einhaltung eines bestimmten Dokumentformats.

- Vor Implementierungsbeginn die fachlich und technisch unabhängigen
  Lieferabschnitte identifizieren und ihre Abhängigkeiten festhalten.
- Stacked PRs erwägen, wenn die Abschnitte einzeln build-, test- und
  reviewbar sind. Ein großer Einzel-PR benötigt eine nachvollziehbare
  Begründung, warum eine Trennung keine konsistenten Zwischenstände erzeugen
  würde oder das Integrationsrisiko erhöht.
- Bei asynchroner, transaktionaler oder nebenläufiger Orchestrierung vor dem
  Coding die Zustände, Ereignisse, persistenten Writes, Fehler- und Crashpunkte,
  Retry-/Recovery-Wege sowie die beobachtbaren Endzustände beschreiben.
- Die relevanten Sicherheits- und Ausführungsgrenzen risikobasiert inventarisieren, zum
  Beispiel HTTP-Dispatch, interne Aufrufe, Jobanlage, Queue, Worker-Ausführung,
  Startup, Reconciliation und clientseitige Materialisierung. Eine zentrale
  Regel gilt erst dann als zentral, wenn alle relevanten Grenzen benannt sind.
- Systeminvarianten explizit formulieren und die Teststrategie daraus ableiten.
  Bei verteilter Arbeit gehören mindestens Konkurrenz, Redelivery,
  Teilfehler, Prozessabbruch und Wiederanlauf in die Bewertung.
- Den Proposal-Review einschließlich der nach Trigger-Matrix sinnvollen
  Fachreviews möglichst vor dem ersten risikobehafteten Implementierungsblock abschließen. Formale
  OpenSpec-Validierung ersetzt keine fachliche Invarianten-, Runtime- oder
  Failure-Mode-Prüfung.
- Jeden Lieferabschnitt mit seinem kleinsten echten Gate-Pfad abschließen,
  bevor der nächste Abschnitt die Fehlerfläche erweitert.

### Assurance Case für risikoreiche Großvorhaben

System-Assurance ist der empfohlene vertiefte Reviewpfad, wenn ein risikoreiches Großvorhaben eine
neue oder wesentlich veränderte systemübergreifende Invariante einführt und
dabei verteilte Zustände, Nebenläufigkeit, Retry/Recovery,
sicherheitsrelevante Trust Boundaries oder gekoppelte Persistenz-/Runtime-
Übergänge betrifft. Der Assurance Case kann als `assurance.md` oder
gleichwertig im Proposal, Design beziehungsweise PR dokumentiert werden. Das
Referenzformat steht in `docs/development/system-assurance.md`; nicht relevante
Abschnitte dürfen entfallen und projektspezifische Nachweise dürfen sie ersetzen.

Das bloße Berühren eines bestehenden Retry-Pfads, einer Trust Boundary oder
einer Persistenzgrenze löst System-Assurance nicht aus, wenn eine lokal
begrenzte Änderung lediglich bestehendes Verhalten wiederherstellt und keine
systemübergreifende Invariante verändert. Zeigen wiederholte Befunde dagegen
eine unvollständige Invariante über mehrere Verbraucher oder Ausführungswege,
greift die Review- und Fix-Stop-Regel.

- Kritische Systembehauptungen werden eindeutig referenzierbar gemacht; stabile
  Invarianten-IDs sind bei mehreren Grenzen, Reviewrunden oder Lieferabschnitten
  hilfreich, aber für einfache Fälle nicht zwingend.
- Für jede Invariante werden Systemgrenzen, Verletzungsszenarien, Prävention,
  Erkennung, Recovery und Restrisiken beschrieben.
- Vor Implementierungsbeginn wird jede Invariante auf einen konkreten
  Nachweistyp und ein geplantes Nachweisartefakt abgebildet. Abhängig vom Risiko
  sind Runtime-Validierung,
  Zustandsmaschinen-, Negativ-, Fault-Injection-, Konkurrenz-, Redelivery-,
  Integrations-, Topologie- oder Recovery-Tests zu planen.
- Während der Implementierung werden die geplanten Nachweise parallel zu den
  betroffenen Lieferabschnitten erstellt und ausgeführt.
- Coverage, statische Checks und allgemeine Reviews sind ergänzende Signale,
  aber kein direkter Nachweis einer Invariante.
- Nicht automatisierbare Annahmen benötigen einen reproduzierbaren manuellen
  Nachweis oder eine ausdrücklich akzeptierte Restrisikoentscheidung.
- Wenn für eine sicherheits-, datenintegritäts- oder betriebsrelevante
  Behauptung weder ein angemessener Nachweisweg noch eine bewusste
  Restrisikoentscheidung erkennbar ist, darf die Entscheidung nicht allein auf
  Plausibilität gestützt werden. Vor dem Merge braucht der konkrete Risikofall
  belastbare Evidenz für den exakten HEAD oder eine ausdrücklich akzeptierte
  Restrisikoentscheidung. „Keine weiteren Findings“ ist keine Evidenz.
- Der System-Assurance-Review versucht dokumentierte Invarianten gezielt zu
  widerlegen. Er darf Merge-Reife nur auf Basis konkreter Gegenbeispiele,
  reproduzierbarer Nachweise und vollständig zugeordneter Evidenz bewerten.

### Review- und Fix-Stop-Regel

Vor Beginn der Änderung werden das Ziel des PRs in einem Satz, die expliziten
Nicht-Ziele und die maximal betroffenen Bereiche festgehalten. Diese Grenze ist
während der Merge-Phase verbindlich. In dieser Phase werden ausschließlich
Findings behoben, die die konkrete Änderung unmittelbar falsch oder unsicher
machen oder ihre Correctness, Security beziehungsweise Datenintegrität
verletzen. Dafür ist die kleinste lokale Korrektur zu wählen. Neue
Abstraktionen, Generalisierungen, Komponenten, zentrale Infrastruktur oder
systemübergreifende Verträge sind während der Merge-Phase ausgeschlossen.

Nicht blockierende Findings werden bei eigenständigem, belegtem Nutzen sofort
als Follow-up erfasst und der Review-Thread mit Verweis darauf geschlossen. Rein
hypothetische oder geschmackliche Befunde ohne belegten Nutzen werden begründet
geschlossen, ohne Backlog-Arbeit zu erzeugen. Erweitert ein Fix den
festgehaltenen Scope oder berührt er neue Komponenten beziehungsweise Verträge,
wird er zurückgeschnitten und vor weiteren Änderungen gestoppt. Kann ein echter
Blocker innerhalb dieser Grenze nicht korrekt behoben werden, ist der PR nicht
merge-reif und benötigt einen einfacheren Entwurf oder einen neu zugeschnittenen
Lieferabschnitt.

Nach einer Review-Fixrunde gilt ein Circuit-Breaker: Ein weiterer unmittelbar
blockierender Befund darf weiterhin mit der kleinsten lokalen Korrektur behoben
werden, wenn diese innerhalb des vereinbarten Scopes bleibt und weder neue
Komponenten oder Verträge noch eine zusätzliche Implementierungsschicht
einführt. Alle anderen Findings führen zu einem einfacheren Entwurf oder zu
nicht blockierenden Follow-ups, nicht zu einer weiteren Schicht im laufenden
PR.

Wenn in aufeinanderfolgenden Reviews oder CI-/Test-Runden mehrere neue Befunde
dieselbe Invariante, Zustandsmaschine oder Systemgrenze betreffen, dürfen nicht
weiter ausschließlich lokale Mikrofixes gestapelt werden. Vor dem nächsten
Push sind die zugrunde liegende Invariante, ihr vollständiger Zustandsraum und
alle bekannten Verbraucher zusammenhängend zu prüfen. Die daraus entstehenden
Korrekturen bleiben so klein wie möglich und dürfen die gemeinsame Ursache
nicht nur an einem einzelnen Symptom reparieren. Überschreitet die notwendige
Korrektur dabei den festgehaltenen PR-Scope, wird nicht im laufenden PR eine
weitere Schicht ergänzt, sondern der Entwurf vereinfacht oder der Lieferabschnitt
neu zugeschnitten.

Ein bereits stark integrierter PR wird nicht allein wegen seiner Größe spät
mechanisch aufgeteilt. In diesem Fall ist anhand von Abhängigkeiten,
Review-Evidenz und Regressionsrisiko zu entscheiden, ob ein Split noch stabile,
eigenständig prüfbare Zwischenstände schafft. Ohne solchen Nachweis wird der
bestehende PR gezielt gehärtet; allgemeine Aufräumarbeiten folgen getrennt.

### Zu vermeidende Fehlanwendungen

- Mehrere unabhängig lieferbare Plattform-, Persistenz-, Runtime-, Adapter-
  und UI-Fähigkeiten ohne Zuschnittsentscheidung in einem PR zu bündeln.
- „OpenSpec ist grün“ oder „Unit-Tests sind grün“ als alleinigen Nachweis für
  die Vollständigkeit einer verteilten Zustands- oder Sicherheitsinvariante zu
  behandeln.
- Einen Assurance Case durch eine allgemeine Review-Zusammenfassung, Coverage
  oder eine bloße Liste grüner Checks zu ersetzen.
- Einen neuen Review-Befund nur lokal zu beheben, obwohl wiederholte Befunde
  bereits auf eine gemeinsame unvollständige Invariante hinweisen.
- Kleine lokale Änderungen durch pauschale Großprojekt-Artefakte oder
  künstliche Branch-/PR-Stacks zu verlangsamen.
- Einen weit fortgeschrittenen, eng gekoppelten PR ohne stabile
  Zwischenarchitektur nur zur Verringerung der Dateizahl nachträglich zu
  zerlegen.

**Warum diese Regel wichtig ist:**

- Kleine Änderungen behalten kurze Feedbackwege und geringe Prozesskosten.
- Große Änderungen werden entlang überprüfbarer Invarianten statt erst anhand
  später Review-Kommentare strukturiert.
- Stacked PRs reduzieren Review-Rauschen nur dann, wenn jeder Zwischenstand
  tatsächlich konsistent, testbar und lieferbar bleibt.
- Wiederholte Befunde werden als Signal für eine unvollständige Modellierung
  behandelt und nicht als unbegrenzte Folge isolierter Einzelfehler.

---

## 2. Translation System

### Sprachressourcen und Laufzeit

- Die Studio-Oberfläche lädt ihre Host-Ressourcen aus [`src/i18n/resources`](apps/sva-studio-react/src/i18n/README.md). TypeScript-Dateien sind nach Sprache und Funktionsbereich gegliedert. Plugins liefern ihre Ressourcen über `@sva/plugin-sdk`; der Host führt sie mit seinen Ressourcen zusammen.
- Host und Plugins verwenden ihren eigenen Namespace. Verwende beschreibende Schlüssel in Punktnotation, etwa `admin.users.title`, und löse sie über `t(key, variables)` auf. Platzhalter in den Ressourcen verwenden `{{name}}`. Gleiche Textwerte sind zulässig; kollidierende Schlüssel zwischen Eigentümern werden abgewiesen.
- Der gemeinsame Übersetzer in `@sva/core` liest zuerst die gewählte Ressource und dann den Fallback. Studio verwendet Deutsch als Fallback. Ist der Schlüssel in beiden Quellen unbekannt, gibt der Übersetzer den Schlüssel aus.
- Der öffentliche Abfallkalender nutzt denselben Übersetzer mit eigenen Web- und PDF-Ressourcen. Für bereits lokalisierte Webtexte gibt es deutsche und englische Ressourcen. Der serverseitige PDF-Export verwendet Deutsch. Die Runtime wählt kommunale PDF-Overrides anhand der konfigurierten Instanz und fällt pro Schlüssel auf den deutschen Standardkatalog zurück.

---

## 3. CSS & Styling

### ✅ REQUIRED

- All styles must use the centralized design system
- Neue UI-Komponenten und neue UI-Flächen müssen auf `shadcn/ui` basieren
- Bevorzugt bestehende `shadcn/ui`-Primitives und -Patterns wiederverwenden, statt parallele UI-Grundbausteine einzuführen
- Use semantic tokens from `index.css` and `tailwind.config.ts`
- Use Tailwind CSS classes with design system colors (HSL format)
- Use component variants defined in shadcn components

### ❌ FORBIDDEN

- Neue Basis-Komponentenbibliotheken oder konkurrierende UI-Primitives ohne dokumentierte Architekturentscheidung einführen
- Eigenständige UI-Grundbausteine für Buttons, Dialoge, Inputs, Selects, Tabs oder ähnliche Standardmuster bauen, wenn `shadcn/ui` dafür geeignet ist
- Inline styles (e.g., `style={{ color: '#fff' }}`)
- Direct color values (e.g., `text-white`, `bg-black`)
- Custom CSS without design system tokens

### ⚠️ APPROVED EXCEPTIONS

**Dynamic Data-Driven Styles:**
Inline styles are permitted ONLY when styling depends on dynamic data from the database (e.g., user-defined colors, positions).

**Requirements for exceptions:**

1. ✅ Must be for truly dynamic data that cannot be predefined
2. ✅ Must be encapsulated in a reusable component
3. ✅ Must be documented in the component
4. ✅ Must use utility functions for color manipulation

**Approved Use Case - Dynamic Label Colors:**

```tsx
// ✅ CORRECT - Encapsulated in reusable component
// See: src/components/ui/issue-label.tsx
<IssueLabel color={label.color} name={label.name} />

// ❌ WRONG - Inline styles scattered across components
<span style={{ backgroundColor: label.color + '20', color: label.color }}>
  {label.name}
</span>
```

**Other Approved Exceptions:**

- Drag-and-drop positioning (transform coordinates)
- Dynamic animations calculated at runtime
- Canvas/SVG positioning from database
- User-customizable theme colors (must be encapsulated)

**Example:**

```tsx
// ❌ WRONG - Static styling with inline styles
<div style={{ backgroundColor: '#2563eb' }}>Content</div>
<div className="bg-blue-600">Content</div>

// ✅ CORRECT - Use design system
<div className="bg-primary">Content</div>

// ✅ ALSO CORRECT - Dynamic data, encapsulated
<IssueLabel color={dynamicColorFromDB} name={label.name} />
```

**Design System Files:**

- `src/index.css` - CSS variables and global styles
- `tailwind.config.ts` - Tailwind configuration with semantic tokens
- Component variants in shadcn UI components
- `src/components/ui/issue-label.tsx` - Encapsulated dynamic label component

**UI-Standard ab sofort:**

- `shadcn/ui` ist der verbindliche Standard für neue UI-Entwicklung.
- Abweichungen sind nur mit dokumentierter Architekturentscheidung (ADR/gleichwertig) zulässig.

---

## 4. Accessibility (WCAG 2.1 AA)

### Requirements

- All UI must be WCAG 2.1 Level AA compliant
- Proper semantic HTML structure
- Keyboard navigation support
- Screen reader compatibility
- Sufficient color contrast ratios
- Focus indicators
- Alt text for images
- Proper ARIA labels where needed

**Key Points:**

- Color contrast: minimum 4.5:1 for normal text, 3:1 for large text
- All interactive elements must be keyboard accessible
- Form inputs must have associated labels
- Use semantic HTML (`<button>`, `<nav>`, `<main>`, etc.)

---

## 5. Testbarkeit, Coverage und Komplexität

### Qualitätsziel bei der Codeerstellung

Testbarkeit und niedrige strukturelle Komplexität sind keine nachgelagerten Optimierungen, sondern Entwurfsanforderungen bei der Erstellung neuer oder wesentlich geänderter produktiver Dateien. Die nachfolgenden Coverage- und Komplexitäts-Gates dienen der Bestätigung dieses Anspruchs, nicht als primäre Stelle seiner erstmaligen Entdeckung.

### SOLID als Entwurfsleitlinie

Bei neuer oder wesentlich geänderter Logik nutzen wir SOLID, um Zuständigkeiten, Verträge und Abhängigkeiten klar zu halten.

- **Single Responsibility** · Jede Fachregel hat einen klaren Eigentümer. Fachlogik, Transport und Darstellung bleiben getrennt, wenn sie sich unabhängig ändern.
- **Open/Closed** · Wenn eine weitere Variante konkret benötigt wird, nutzen wir zuerst den bestehenden Erweiterungspunkt.
- **Liskov Substitution** · Austauschbare Implementierungen erfüllen denselben Verhaltensvertrag, auch bei leeren Ergebnissen und Fehlern.
- **Interface Segregation** · Aufrufer erhalten nur die Funktionen und Daten, die sie für ihre Aufgabe benötigen.
- **Dependency Inversion** · Fachlogik verwendet schmale, typisierte Verträge. Die Anwendung bindet konkrete Infrastruktur am Einstiegspunkt ein.

Neue Abstraktionen brauchen einen konkreten Bedarf und folgen der [Anti-Ausdehnungsregel aus Abschnitt 1.7](#anti-ausdehnungsregel).

### ✅ REQUIRED

- Neue oder wesentlich erweiterte produktive Dateien sind von Anfang an so zu entwerfen, dass sie mit gezielten Tests gut abdeckbar bleiben und keine unnötige strukturelle Komplexität aufbauen.
- Neue Logik ist bevorzugt in kleine, klar abgegrenzte Funktionen, Helper oder Module zu schneiden, wenn dies Verständlichkeit, Testbarkeit oder Wartbarkeit verbessert.
- Wenn bereits während der Umsetzung absehbar ist, dass eine Datei nur mit hoher Komplexität oder mit schwacher Testabdeckung fertigstellbar wäre, muss vor Weiterarbeit refaktoriert, zerlegt oder der Zuschnitt der Änderung reduziert werden.
- Coverage- und Komplexitäts-Gates sind bei der Implementierung als Zielbild mitzudenken, nicht erst beim späteren PR- oder CI-Lauf.

### ❌ FORBIDDEN

- Neue produktive Dateien in einer Form anzulegen, bei der geringe Testbarkeit oder hohe Komplexität bereits während der Erstellung erkennbar in Kauf genommen werden.
- Große Logikblöcke, viele Verzweigungen oder verdeckte Seiteneffekte ohne nachvollziehbare Zerlegung neu einzuführen.
- Komplexität oder fehlende Testbarkeit erst dann zu adressieren, wenn `complexity-gate`, `coverage-gate` oder externe Quality Gates bereits rot sind.

### Gate-Anforderungen

- Ein Test-Target, das lediglich das Fehlen von Tests meldet, zählt als übersprungen. Nur ausgeführte Tests oder deren gültige Cache-Ergebnisse gelten als Testnachweis.
- Neue Features und Änderungen fachlichen oder interaktiven Verhaltens müssen angemessene Unit-Tests erhalten. Reine Darstellungsänderungen folgen dem proportionalen Nachweis nach Abschnitt 5.2.
- Coverage darf pro Projekt und global nicht unter die Baseline bzw. definierte Floors fallen.
- Kritische Module müssen ihre definierten Mindest-Floors in `tooling/testing/coverage-policy.json` erfüllen.
- Kritische Hotspots dürfen über `hotspotFloors` feiner granulierte Floors erhalten.
- Für zentrale und kritische Module muss `pnpm complexity-gate` erfolgreich sein.
- Neue Komplexitätsüberschreitungen sind nur mit dokumentiertem Refactoring-Ticket zulässig.
- Coverage-Gate muss vor dem Merge erfolgreich sein.

### ❌ FORBIDDEN im Gate-Kontext

- PRs mit neuer Funktionalität ohne zugehörige Tests.
- Änderungen an Coverage- oder Komplexitäts-Baselines ohne dokumentierte Team-Freigabe.
- Exemptions als dauerhafte Umgehung des Coverage-Gates.
- Neue Komplexitäts-Findings ohne Ticket-Referenz in `tooling/quality/complexity-policy.json`.
- Absenkung von Coverage-Floors, nur weil ein kritischer Hotspot komplexer geworden ist.

### Process

1. Tests parallel zur Feature-Implementierung schreiben.
2. Den kleinsten relevanten lokalen Test-/Type-Gate-Pfad gemäß Abschnitt 5.2 ausführen.
3. Coverage- und Komplexitäts-Gates für den exakten PR-HEAD auswerten. Vorhandene CI-Nachweise verwenden; lokale Coverage- oder Komplexitätsläufe nur für einen konkreten fehlenden Nachweis oder zur gezielten Reproduktion eines Befunds ergänzen.
4. Bei Exemption oder Komplexitätsüberschreitung: Ticket erstellen bzw. referenzieren und Team-Genehmigung dokumentieren.

### Enforcement

- PRs ohne angemessene Tests werden in Reviews abgelehnt.
- Änderungen an Coverage-/Komplexitäts-Baselines oder Gate-Policies brauchen eine explizite Begründung im PR; beabsichtigte Bildreferenzänderungen sind davon getrennt nach Abschnitt 5.2 zu bewerten.
- Die PR-Checkliste muss Coverage-Nachweise enthalten: `docs/reports/PR_CHECKLIST.md`.
- Die PR-Checkliste muss auch Komplexitäts-Nachweise und Ticketbezüge enthalten.

**Example:**

```ts
// WRONG: neue Feature-Logik ohne Testabdeckung
export function calculateDiscount(price: number): number {
  return price * 0.9;
}

// CORRECT: Feature + Testdatei
export function calculateDiscount(price: number): number {
  return price * 0.9;
}
// plus tests/calculateDiscount.test.ts
```

Weitere Details und Troubleshooting: `docs/development/testing-coverage.md`.
Komplexitäts-Regeln und Ticket-Workflow: `docs/development/complexity-quality-governance.md`.

## 5.1 Externe Quality Gates (Codecov & Sonar)

### ✅ REQUIRED

- SonarQube/SonarCloud-Analyse muss für PRs und vor Merge berücksichtigt werden; das Quality Gate darf nicht unbeachtet bleiben.
- Codecov-Checks (`project`, `patch`) müssen in jedem PR aktiv geprüft und im Zweifel im PR-Text eingeordnet werden.
- Interne Gates bleiben verbindlich: `pnpm coverage-gate` und `pnpm complexity-gate` sind die Freigabebasis im Repository.
- Bei roten externen Checks (Codecov/Sonar) ist vor Merge eine dokumentierte Entscheidung im PR erforderlich (Ursache, Risiko, Folgemaßnahme).

### ❌ FORBIDDEN

- Merge ohne Sichtung der Sonar- oder Codecov-Ergebnisse.
- Ignorieren roter Quality-Gate-Checks ohne dokumentierte Begründung.

### Process

1. Lokale Prüfungen nach Abschnitt 5.2 auf den geänderten Pfad und sein Risiko begrenzen. Vorhandene CI-Nachweise nicht durch pauschale zusätzliche lokale Vollsuite-, Coverage- oder Komplexitätsläufe duplizieren.
2. PR-Pipeline abwarten und Sonar- sowie Codecov-Status prüfen.
3. Bei Befunden: Fix priorisieren oder begründete Ausnahme inkl. Ticket im PR dokumentieren.
4. Merge erst nach nachvollziehbarer Bewertung aller Quality-Gates.

### Enforcement

- PRs ohne dokumentierte Bewertung von Sonar/Codecov werden im Review zurückgestellt.
- Wiederholte Verstöße gelten als Prozessabweichung und müssen in der Retro adressiert werden.

## 5.2 Shift-Left Test-Gates (verbindlich)

### ✅ REQUIRED

- Neue Funktionalität und wesentliche Refactorings müssen während der Implementierung in kleinen Schritten getestet werden, nicht erst kurz vor PR-Erstellung.
- Nach jedem abgeschlossenen neuen Codeblock oder einer wesentlichen Scope-Erweiterung sind mindestens die betroffenen Unit-Tests auszuführen.
- Vor dem initialen Push eines neuen Codeblocks oder einer wesentlichen Erweiterung des PR-Scopes muss ein schneller lokaler Gate-Lauf für die betroffenen Projekte erfolgen.
- Bei kleinen Folgefixes in einem bestehenden PR sind breite lokale `affected`- oder `test:pr`-Läufe vor dem Push nicht erforderlich. Die GitHub-Gates validieren den gesamten exakten HEAD; lokal wird nur der unmittelbar geänderte Pfad getestet, wenn ein schneller aussagekräftiger Test existiert oder ein konkretes lokales beziehungsweise CI-Fehlersignal reproduziert werden muss.
- Nach Zwischen-Pushes werden Check-Status und frühe rote Signale ausgewertet, ohne jedes Mal die vollständige Pipeline abzuwarten. Die vollständigen CI-Gates werden einmal für den exakten finalen HEAD bis zum terminalen Ergebnis abgewartet; jede danach erforderliche Codeänderung erzeugt einen neuen finalen HEAD und verwirft die vorherige Freigabeevidenz.
- Reine Text-, Kommentar- und Dokumentationsänderungen benötigen keine lokalen Tests.
- Vor dem Commit ist sicherzustellen, dass neue oder geänderte Logik durch Tests abgedeckt ist.
- Verifikation muss den kleinsten relevanten echten Gate-Pfad bevorzugen, nicht pauschal den größten Lauf.
- Bei reinen Darstellungsänderungen ohne geänderte Fachlogik, Datenflüsse, Verträge, Autorisierung oder Tastatur-/Fokusbedienung genügt eine gezielte Sichtprüfung als lokaler Nachweis. Zusätzliche lokale Unit-/Type-Läufe sind nur bei einem konkreten Risiko oder Fehlersignal erforderlich. Keine neuen Tests ergänzen, die lediglich CSS-Klassen, Pixelwerte oder unveränderte Implementierungsdetails wiederholen. Konkrete Verhaltens-, Accessibility- oder Sicherheitsrisiken behalten ihre passenden Tests und Pflicht-Gates.
- Fachseiten durch gezielte Prüfungen von Verhalten, responsivem Layout und Tastaturbedienung absichern. Keine Ganzseiten-Screenshots als Testreferenzen verwenden. Bei visuellen Änderungen die betroffenen Ansichten gezielt sichten.
- Bildvergleiche auf isolierte Design-System-Komponenten beschränken. Bei beabsichtigten Änderungen die betroffenen bestehenden Komponentenreferenzen gemeinsam prüfen und vor dem Merge aktualisieren. Keine neuen Referenzmatrizen allein wegen einer kleinen UI-Korrektur anlegen.
- Ein konkreter Auftrag zur visuellen Änderung deckt die notwendige Anpassung der betroffenen Bildreferenzen ab; dafür ist keine zusätzliche Freigabe als Coverage-Baseline-Änderung erforderlich. Regressionen nicht durch Referenzupdates verdecken und Vergleichstoleranzen nicht lockern.
- Vollständige App-E2E-Läufe nicht zur schrittweisen Ermittlung erwartbarer Bildreferenzänderungen verwenden. Dafür den vorhandenen betroffenen Test gezielt nutzen und alle Abweichungen derselben Änderung vor dem nächsten Merge zusammenhängend behandeln; jede Abweichung muss weiterhin als Fehler gewertet werden.
- Lokale `affected`-Runs gegen `origin/main` müssen vorab im Scope geprüft werden, wenn der PR-Branch bereits viele Altänderungen enthält.
- Bei großem affected-Scope sind für initiale oder scope-erweiternde Pushes gezielte Fixblock-Gates zulässig und dem breiten lokalen affected-Lauf vorzuziehen, sofern die Abweichung transparent dokumentiert wird.
- PR-Unit- und PR-Coverage-Gates führen direkt geänderte Projekte vor transitiv betroffenen Projekten aus; der verbleibende affected Scope bleibt vollständig erhalten.
- Die stabilen Required-Check-Kontexte `Unit` und `Coverage` werden ausschließlich von finalen Aggregatoren gesetzt. Interne Fast-Feedback-, Rest- und Coverage-Teiljobs sind keine alternativen Freigabesignale; fehlende, doppelte, veraltete, rote oder überlappende Evidenz ist fail-closed.
- Deterministische Unit-, Snapshot-, Type- und Policy-Fehler werden in PR-Gates nicht automatisch wiederholt. Ein Retry ist nur für einen explizit klassifizierten temporären Infrastrukturfehler zulässig und darf bereits erfolgreiche Targets nicht pauschal erneut ausführen.
- E2E- und Integrationstargets bleiben ungecacht. Coverage-Caching darf nur targetweise nach einem Contract-Test aktiviert werden, der Fresh Run und Cache Restore einschließlich Gate-Ergebnis als identisch nachweist.
- Pull Requests starten keine vollständige App-E2E-Suite. Der vollständige Lauf erfolgt pro Push auf `main`; nur dessen erfolgreiche Head-SHA-gebundene Evidenz darf zusammen mit der getrennten OCI-Revisionsprüfung einen regulären Staging-Promote freigeben. Dieser automatische Freigabelauf ist kein Auftrag zu zusätzlichen lokalen Vollprüfungen oder einer Erweiterung der CI für kleine Korrekturen.

### ❌ FORBIDDEN

- „Big-bang“-Validierung erst am Ende der Umsetzung.
- Mehrere neue Codeblöcke oder wesentliche Scope-Erweiterungen ohne Zwischenlauf der betroffenen Tests zu stapeln.
- Pushes, bei denen bekannte lokale Testfehler im tatsächlich geänderten oder fachlich betroffenen Pfad ignoriert werden.
- Pauschale Wiederholung eines vollständigen affected Scopes nach einem deterministischen Testfehler.
- Wiederherstellung von Pull-Request-erzeugten Nx-Caches in geschützten `main`-, Release- oder Deployment-Kontexten.

### Process

1. Implementiere einen neuen Codeblock oder eine wesentliche Scope-Erweiterung als kleine, in sich geschlossene Änderung.
2. Führe dafür zielgerichtete Tests aus (affected, Projekt oder Datei).
3. Erst bei grünem Zwischenstand mit dem nächsten neuen Codeblock oder der nächsten wesentlichen Scope-Erweiterung weitermachen. Kleine Folgefixes in einem bestehenden PR folgen direkt Schritt 6.
4. Prüfe vor einem lokalen affected-Unit-Run gegen `origin/main` den Scope:

- `pnpm nx show projects --affected --withTarget=test:unit --base=origin/main`

5. Vor einem initialen Push mit neuem Code oder einer wesentlichen Scope-Erweiterung mindestens den kleinsten relevanten schnellen Gate-Lauf ausführen:

- bei kleinem affected-Scope: `pnpm nx affected --target=test:unit --base=origin/main`
- bei großem affected-Scope: gezielte Package-/Datei-Unit-Tests für den neuen Codeblock und transparente Notiz, dass der breite Lauf der CI oder einem separaten finalen Gate vorbehalten bleibt
- zusätzlich bei Bedarf ein gezielter Type-Gate-Pfad oder `pnpm nx affected --target=test:types --base=origin/main`, wenn der Scope handhabbar ist

6. Bei einem kleinen Folgefix in einem bestehenden PR:

- keinen breiten lokalen `affected`- oder `test:pr`-Lauf allein wegen des Pushs starten
- einen schnellen gezielten Test nur ausführen, wenn er den unmittelbar geänderten Pfad sinnvoll absichert oder ein konkretes Fehlersignal reproduziert
- danach die GitHub-Gates des exakten neuen HEAD als führende Gesamtvalidierung auswerten
- spezielle Pflicht-Gates für Security, Auth, Datenintegrität, Migrationen und Server-Runtime weiterhin ausführen

7. Wenn die Änderung Skripte, CI-Wrapper oder Workspace-Tooling betrifft, zusätzlich den Skript-Typecheck ausführen:

- `pnpm exec tsc -p tsconfig.scripts.json --noEmit`
- oder den passenden Sammel-Wrapper wie `NX_BASE=origin/main pnpm test:types:affected`

8. Vor der ersten PR-Erstellung und vor Merge beziehungsweise Release weiterhin die Qualitätsprüfung gemäß Abschnitt 5 und 5.1 sicherstellen; grüne GitHub-Gates dürfen dabei die breite lokale Wiederholung für kleine Folgefixes ersetzen.

### Enforcement

- Reviews für neue Funktionalität oder wesentliche Scope-Erweiterungen können zurückgestellt werden, wenn kein angemessener lokaler oder GitHub-basierter Testnachweis erkennbar ist.
- Wiederholte späte Test-Fails gelten als Prozessabweichung und müssen mit konkreter Gegenmaßnahme im PR dokumentiert werden.

## 5.2a Robuste Handler-Tests für Auth-, Session- und Permission-Logik (verbindlich)

### ✅ REQUIRED

- Handler-Tests in auth-, session- oder permission-kritischen Modulen müssen vollständige, wiederverwendbare Test-Fixtures oder Builder verwenden, wenn dieselben Runtime-Dependencies in mehreren Dateien vorkommen.
- Neue Pflicht-Dependencies in sicherheitsrelevanten Handlern müssen an einer gemeinsamen Test-Factory oder einem gemeinsamen Test-Builder nachgezogen werden, nicht nur in einzelnen Ad-hoc-Testobjekten.
- Guard-Verhalten und Business-Verhalten sind in Tests klar zu trennen:
  - Guard-Tests prüfen fehlende Session, fehlende Permission, CSRF und vergleichbare Fail-Closed-Pfade gezielt.
  - Business-Flow-Tests laufen mit explizit gültigem Auth-/Session-/Permission-Kontext.
- Bei Änderungen an Guard-, Session- oder Permission-Semantik ist vor Push mindestens der kleinste CI-nahe affected-Unit-Lauf für das betroffene Projekt auszuführen.

### ❌ FORBIDDEN

- Wiederholte dateilokale `createDeps()`- oder Inline-Mock-Muster für dieselben sicherheitsrelevanten Handler-Abhängigkeiten, wenn dafür bereits gemeinsame Test-Fixtures existieren oder erforderlich sind.
- Business-Flow-Tests implizit von fehlenden oder nur teilweise gemockten Auth-/Session-/Permission-Dependencies abhängig zu machen.
- Guard-Änderungen ausschließlich mit Einzeldatei-Tests freizugeben, wenn das betroffene Projekt mehrere Handler- oder Branch-Tests über denselben Guard-Pfad besitzt.

### Ziel der Regel

- Wiederkehrende CI-Ausfälle nach Guard- oder Session-Änderungen früh abfangen.
- Fehlende Pflicht-Dependencies in Tests zentral statt verteilt pflegen.
- Fail-Closed-Semantik absichtlich testen, statt sie nur indirekt über unerwartete `503`-Antworten zu entdecken.

## 5.3 Test-Dateiplatzierung und Ownership (verbindlich)

### ✅ REQUIRED

- Neue modulnahe Unit-Tests in Workspace-Packages liegen standardmäßig kolokiert unter `packages/<projekt>/src/**/*.test.ts` oder `*.test.tsx`.
- Neue modulnahe App-Tests liegen standardmäßig kolokiert unter `apps/<app>/src/**/*.test.ts` oder `*.test.tsx`.
- Repository-interne Testdateien unter `apps/`, `packages/` und `scripts/` verwenden Vitest als einheitlichen Test-Runner.
- `packages/<projekt>/tests/` ist ausschließlich für paketweite Integrations-, Contract-, Composition- oder Public-API-Tests zu verwenden, die bewusst mehrere Module eines Projekts gemeinsam prüfen.
- `apps/<app>/tests/integration/` ist für appweite Integrations-Tests zu verwenden, zum Beispiel Router-, Provider-, Auth- oder zusammengesetzte Screen-Flows ohne echten Browser.
- `apps/<app>/e2e/` ist ausschließlich für echte Browser-, End-to-End- und Systemtests zu verwenden.
- Ein globaler Ordner wie `testing/` oder `tests/` auf Root-Ebene ist nur für gemeinsame Test-Infrastruktur zulässig, zum Beispiel Fixtures, Mocks, Test-Utils, Performance-Runner oder Smoke-Helfer.
- Neue Tests sind so abzulegen, dass Ownership eindeutig beim betroffenen Nx-Projekt bleibt und projektbezogene Läufe wie `pnpm nx run <projekt>:test:unit` nachvollziehbar bleiben.

### ❌ FORBIDDEN

- Normale Einzelmodul- oder Komponenten-Tests ohne Begründung aus `src/` in separate `tests/`-Ordner auszulagern.
- Fachliche Paket- oder App-Tests in einen globalen Root-Ordner `tests/` zu verschieben.
- Unit-, Integrations- und E2E-Tests innerhalb desselben Ordners semantisch zu vermischen.
- Neue verstreute Top-Level-Testordner pro Fachthema einzuführen, wenn die Tests einem bestehenden Nx-Projekt zugeordnet werden können.
- Neue `node:test`-Imports, `node:assert`-basierte Standard-Testfragmente oder `node --test`-Aufrufe als regulären Workspace-Testpfad einzuführen.

### Process

1. Prüfe zuerst die Testart: modulnaher Unit-Test, paketweite Integration, appweite Integration oder E2E.
2. Lege modulnahe Tests direkt neben dem getesteten Code in `src/` ab.
3. Verwende `packages/<projekt>/tests/` nur dann, wenn der Test bewusst Projektgrenzen innerhalb desselben Pakets zusammensetzt.
4. Verwende `apps/<app>/tests/integration/` für App-Komposition ohne echten Browser.
5. Verwende `apps/<app>/e2e/` nur dann, wenn ein echter Browser, ein echter Laufzeitpfad oder ein vollständiger User-Flow geprüft wird.
6. Bestehende Altstruktur darf vorerst bestehen bleiben; bei neuen Tests gilt diese Regel als Standard.

### Enforcement

- Reviews können neue Tests zurückweisen, wenn deren Ablage die Testart verschleiert oder Ownership zwischen Projekten unklar macht.
- Strukturausnahmen sind im PR kurz zu begründen, insbesondere wenn ein neuer Test nicht dem Standardpfad für seine Testart folgt.

---

## 6. Security & Input Validation

### 🚨 MANDATORY SECURITY REQUIREMENTS

**All implementations must pass security tests before deployment.**

#### Input Validation Rules

### ✅ REQUIRED

- **All user inputs** must be validated client-side AND server-side
- Use schema validation libraries (e.g., `zod`) for TypeScript
- Implement length limits and character restrictions
- Proper encoding for external API calls (use `encodeURIComponent`)
- Sanitize all HTML content (use DOMPurify if HTML rendering required)
- PostgreSQL-Zugriffe müssen den serverseitig aufgelösten Instanzkontext, parametrisierte Queries und die vorgesehenen RLS-Policies verwenden. Optionale Supabase-Schnittstellen ersetzen keine Studio-Authentifizierung oder -Autorisierung.

### ❌ FORBIDDEN

- Passing unvalidated user input to external URLs
- Using `dangerouslySetInnerHTML` with user-provided content
- Logging sensitive data to console
- Direct database queries without parameterization
- Missing input validation on server-side

**Example - Form Validation:**

```tsx
import { z } from 'zod';

// ✅ CORRECT - Define validation schema
const contactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { message: 'Name cannot be empty' })
    .max(100, { message: 'Name must be less than 100 characters' }),
  email: z
    .string()
    .trim()
    .email({ message: 'Invalid email address' })
    .max(255, { message: 'Email must be less than 255 characters' }),
  message: z
    .string()
    .trim()
    .min(1, { message: 'Message cannot be empty' })
    .max(1000, { message: 'Message must be less than 1000 characters' }),
});

// Validate before processing
const result = contactSchema.safeParse(formData);
if (!result.success) {
  // Handle validation errors
  return;
}
```

#### Security Test Checklist

Before any implementation goes live, verify:

- ✅ **Input Validation**: All forms have client-side and server-side validation
- ✅ **SQL Injection Prevention**: Parameterized queries, RLS policies active
- ✅ **XSS Prevention**: No unescaped user content in HTML
- ✅ **Authentication**: Protected routes check user permissions
- ✅ **Authorization**: RLS policies enforce workspace isolation
- ✅ **Data Exposure**: No sensitive data in console logs or error messages
- ✅ **API Security**: External API calls use proper encoding
- ✅ **File Uploads**: Size limits, type validation, secure storage
- ✅ **CSRF Protection**: Cookie-authentifizierte Mutationen müssen den zuständigen Origin-/CSRF-Schutz durchlaufen; OIDC-State, PKCE und Nonce schützen den Login-Flow. Keycloak oder SameSite allein ersetzen diese Prüfungen nicht.
- ✅ **Rate Limiting**: Öffentliche Eingänge begrenzen; Geocoding verbraucht vor jedem Provider-Versuch das gemeinsame Redis-Budget des Tenants und verweigert bei nicht prüfbarem Budget den Zugriff.

#### Common Security Vulnerabilities to Prevent

1. **SQL Injection**
   - PostgreSQL ausschließlich mit parametrisierten Queries und serverseitig gebundenem Instanzkontext ansprechen.
   - Never concatenate user input into queries
   - RLS policies as defense in depth

2. **Cross-Site Scripting (XSS)**
   - Never use `dangerouslySetInnerHTML` with user content
   - React escapes by default - keep it that way
   - Validate and sanitize all user input

3. **Broken Authentication**
   - Keycloak/OIDC für Identität und JWT-Verifikation nutzen; Browser-Sessions und Sperrmarker liegen in Redis.
   - Persönliche Bearer-Zugriffe prüfen den aktuellen Kontozustand vor Rollen-/Permission-Hydration; alte Token und erhaltene Rollen heben eine Sperre nicht auf.
   - Implement proper session management
   - Verify user identity on all protected operations

4. **Sensitive Data Exposure**
   - No API keys or secrets in frontend code
   - Use environment variables for sensitive config
   - RLS policies prevent unauthorized data access

5. **Broken Access Control**
   - Check permissions on every operation
   - Workspace isolation via RLS
   - Role-based access control (RBAC)

Die maßgeblichen Mechanismen und Grenzen stehen in [IAM-Architektur](docs/architecture/iam-service-architektur.md), [Sicherheitskonzepten](docs/architecture/08-cross-cutting-concepts.md), [Session-Lifecycle](docs/adr/ADR-023-session-lifecycle-forced-reauth-und-silent-sso.md) und [persönlichem API-Zugang](docs/adr/ADR-067-persoenlicher-plattform-und-tenant-zugang-im-studio-mcp.md). URL-Kodierung allein schützt externe Requests nicht vor SSRF: DNS-/IP-Prüfung muss am Verbindungsaufbau gelten. Öffentliche HTTP-Bodies und Token-Verifier benötigen eigene Grenzen; gespeicherte Hashes sind niemals gültige Bearer-Secrets.

#### Security Testing Process

1. **Before Development**: Review security requirements
2. **During Development**: Follow secure coding practices
3. **Before PR**: Run security checklist
4. **Code Review**: Security-focused review by team
5. **Before Deployment**: Final security verification

---

## 6. Documentation

### Required Documentation

#### A. Central Documentation

- **This file** (`DEVELOPMENT_RULES.md`) - Non-negotiable rules
- `README.md` - Project overview and setup
- `IMPLEMENTATION.md` - Implementation details and architecture
- `ICON_SYSTEM.md` - Icon usage guidelines

#### B. File-Level Documentation

Every file must include:

1. **Header comment** with overview of file purpose
2. **Function/Component descriptions** for complex logic
3. **Type definitions** with clear descriptions
4. **Usage examples** where helpful

**Example:**

```tsx
/**
 * AdminLayout Component
 *
 * Provides the layout structure for all admin pages.
 * Includes sidebar navigation, header with user menu, and main content area.
 *
 * @component
 * @example
 * <AdminLayout>
 *   <YourAdminPage />
 * </AdminLayout>
 */
export const AdminLayout = ({ children }: AdminLayoutProps) => {
  // Component implementation
};
```

#### C. Continuous Documentation Updates

- Update documentation when making changes to architecture
- Keep implementation details current
- Document breaking changes
- Add migration guides when needed

#### D. Architektur-Dokumentationssynchronität (arc42 / ADR)

### ✅ REQUIRED

- Architekturrelevante Änderungen im Bereich IAM, Rollen-Sync, ABAC/RBAC oder Data-Subject-Rights MÜSSEN in den betroffenen arc42-Abschnitten dokumentiert werden, insbesondere in Abschnitt 04, 05, 06 und 08.
- Jede Änderung an sicherheitskritischer oder domänenkritischer Logik MUSS mindestens eine Aktualisierung in `docs/architecture/05-building-block-view.md` oder `docs/architecture/08-cross-cutting-concepts.md` nach sich ziehen.
- Neue oder geänderte IAM-Patterns MÜSSEN als ADR unter `docs/adr/` dokumentiert und in `docs/architecture/09-architecture-decisions.md` referenziert werden.
- PRs mit Architektur- oder Systemwirkung MÜSSEN im PR-Text die betroffenen arc42-Abschnitte nennen oder eine begründete Abweichung dokumentieren.
- OpenSpec-Changes mit Architekturwirkung MÜSSEN die betroffenen arc42-Abschnitte in `proposal.md` und `tasks.md` referenzieren.

### ❌ FORBIDDEN

- Änderungen an IAM-, Rollen-, Policy- oder Data-Subject-Rights-Logik ohne passende Aktualisierung der Architektur-Doku.
- Sicherheitskritische Logikänderungen nur im Code nachzuziehen und die Querschnitts- oder Bausteinsicht unverändert zu lassen.
- Neue IAM-Patterns implizit im Code einzuführen, ohne ADR und ohne Referenz in Abschnitt 09.

### Enforcement

- Reviews müssen PRs ablehnen, wenn architekturrelevante Änderungen nicht in arc42 und ADRs nachvollziehbar dokumentiert sind.
- Die PR-Checkliste unter `docs/reports/PR_CHECKLIST.md` ist für diese Nachweise verbindlich.
- Der `documentation.agent.md` und der `architecture.agent.md` prüfen diese Synchronität explizit.

---

## 7. Branching & PR Workflow

### ✅ REQUIRED

- Create a dedicated branch for every change; never commit directly to main
- Use branch prefixes that describe the change: `feature/`, `fix/`, `chore/`, `docs/`, `setup/`, `adr/`
- Keep one topic per branch and keep branches/PRs small and focused
- Rebase (or merge) main into your branch before opening a PR to resolve drift early
- Require green CI before merge. Reviews are optional. Prefer squash merges to keep history clean.

### Base Branch Decision Tree

- Frage 1: Ist die geplante Änderung unabhängig von ungemergten Änderungen?
  - Ja -> neuen Branch von `main` erstellen
  - Nein -> neuen Branch von dem Branch erstellen, von dem die Änderung fachlich/technisch abhängt
- Frage 2: Würde der neue Branch ohne den bestehenden Branch nicht sinnvoll builden oder reviewbar sein?
  - Ja -> vom bestehenden Branch starten (Stack)
  - Nein -> von `main` starten

### PR Target Rule (Invariant)

- Invariante: Ein PR zeigt immer auf den Branch, von dem der eigene Branch abgeschnitten wurde.
- Beispiele:
  - Basisbranch `main` -> PR-Target `main`
  - Basisbranch `feature/A` -> PR-Target `feature/A`
  - Basisbranch `fix/session-timeout` -> PR-Target `fix/session-timeout`

### Stacked Branch Workflow

- Beispiel-Kette:
  - `feature/A` basiert auf `main`
  - `feature/B` basiert auf `feature/A`
  - `feature/C` basiert auf `feature/B`
- PR-Reihenfolge:
  - PR A: `feature/A` -> `main`
  - PR B: `feature/B` -> `feature/A`
  - PR C: `feature/C` -> `feature/B`
- Merge-Reihenfolge:
  - Erst A, dann B, dann C
- Retargeting-Regel nach Merge:
  - Nach Merge von A in `main`: PR B auf `main` umstellen, Branch B mit `main` synchronisieren
  - Nach Merge von B: PR C auf `main` umstellen, Branch C mit `main` synchronisieren
  - Wenn ein Vorgänger-PR noch offen ist, bleiben nachfolgende PRs auf den direkten Vorgänger ausgerichtet

### ❌ FORBIDDEN

- Mixing unrelated changes in one branch or PR
- Force-pushing after review without explicit reviewer consent (except to fix CI/rebase conflicts)
- Branch basiert auf `feature/*` oder `fix/*`, PR zeigt aber direkt auf `main` (falsches Review-Diff)
- Gemischte Themen in einer Branch-Kette (erschwert Review, erhöht Merge-Risiko)
- Keine Synchronisierung mit dem Upstream-Branch nach Merge des Vorgängers (veraltete Diffs, unnötige Konflikte)

### Forbidden / Failure Modes (Warum)

- Falsches PR-Target erzeugt verfälschte Diffs und Review-Rauschen.
- Themenmix in Stacks macht Rückverfolgung, Testing und Rollback deutlich schwerer.
- Fehlende Synchronisierung nach Upstream-Merge führt zu vermeidbaren Merge-Konflikten und CI-Instabilität.

### Operational Checklist vor Branch/PR

- [ ] Ist klar, ob die Änderung unabhängig ist (`main`) oder abhängig (bestehender Branch)?
- [ ] Wurde der neue Branch vom fachlich korrekten Basisbranch erstellt?
- [ ] Entspricht das PR-Target exakt dem Basisbranch?
- [ ] Sind Abhängigkeiten zu Vorgänger-Branches im PR-Text dokumentiert?
- [ ] Ist bei Stacks die PR-/Merge-Reihenfolge eindeutig festgelegt?
- [ ] Wurde nach Merge eines Vorgänger-PRs korrekt retargeted und synchronisiert?

---

## 8 Monorepo Module Boundaries (Nx)

### ✅ REQUIRED

- Projektgrenzen und Layering werden über `@nx/enforce-module-boundaries` technisch erzwungen.
- Jede neue Library/App MUSS korrekte Nx-Tags (`scope:*`, `type:*`) im `project.json` haben.
- Architektur-ändernde Imports müssen gegen die definierten `depConstraints` geprüft werden.

### Quelle der Regeln

- Details und aktuelle Scope-Constraints: `docs/reference/monorepo.md` (Abschnitt "Module Boundaries")

---

## 9. Logging & Observability

### ✅ REQUIRED

- **Server-Code**: Server-Runtime-Logger verwenden (`createSdkLogger` aus `@sva/server-runtime`)
- **Produktiver Browser-App-Code**: Runtime-sicheren Browser-Logger aus dem passenden Zielpackage verwenden; rohe `console.*`-Aufrufe vermeiden
- **Strukturierte Logs**: Immer mit Context-Feldern (component, operation, error, etc.)
- **PII-Schutz**: Keine Session-IDs, Tokens, tokenhaltigen URLs oder Emails direkt loggen
- **Component-Labels**: Jeder Logger braucht eindeutigen `component` (z.B. `auth`, `auth-redis`)
- **Error-Context**: Bei Errors immer `error`, `error_type`, `operation` mitloggen
- **Development-Modell**: Console und lokale Dev-Konsole sind die primären Diagnosekanaele; OTEL ist in Development nur ein zusaetzlicher Kanal bei erfolgreicher Initialisierung
- **Production-Modell**: Console und Dev-Konsole sind aus; produktives Server-Logging laeuft ueber OTEL
- **Privacy-by-Default**: Pseudonyme technische IDs wie `session_user_id`, `db_keycloak_subject` oder `actor_account_id` gelten ebenfalls als personenbeziehbar und dürfen nur bei echter Betriebsnotwendigkeit geloggt werden
- **Auth-Modell**: `/auth/me` liefert nur den minimalen Auth-Kern; Name und E-Mail gehören in dedizierte Profil-/Sync-Flows

### ❌ FORBIDDEN

- `console.log/info/warn/error` in Production-Server-Code
- Session-IDs, Access-Tokens, Refresh-Tokens in Klartext
- Logout- oder Redirect-URLs mit `id_token_hint`, `code`, `access_token` oder vergleichbaren Query-Parametern im Logging
- Unstrukturierte Error-Messages ohne Context
- Logs ohne `component`-Label

### ✅ APPROVED - Frontend Dev-Only Logs

Frontend darf `console.*` nutzen, aber:

- Nur in Development
- Mit strukturierten Feldern `{ component, endpoint, status, error }`
- Keine PII, Tokens oder tokenhaltigen URLs
- Die lokale Dev-Konsole darf Browser- und redaktierte Server-Logs anzeigen, aber nie als produktiver Monitoring-Ersatz behandelt werden
- Tests, Dev-Capture-Implementierungen und Einweg-Skripte dürfen `console.*` weiterhin direkt nutzen

**Backend-Beispiel:**

```typescript
import { createSdkLogger } from '@sva/server-runtime';

const logger = createSdkLogger({ component: 'auth' });

logger.info('Session created', {
  operation: 'create_session',
  ttl_seconds: 3600,
  has_refresh_token: true,
});

logger.error('Auth failed', {
  operation: 'login',
  error: err.message,
  error_type: err.constructor.name,
});
```

**Detaillierte Richtlinien:** [observability-best-practices.md](docs/development/observability-best-practices.md)
**Logging-Agent:** [.github/agents/logging.agent.md](.github/agents/logging.agent.md)

---

## 10. Translation Key Management

### Required Outcome

- Neue Übersetzungsschlüssel müssen in den tatsächlich verwendeten Übersetzungsressourcen des betroffenen Apps oder Pakets ergänzt werden.
- Neue Texte in allen für die Ausgabe unterstützten Sprachen pflegen. Für Studio-UI und Plugins sind Deutsch und Englisch Pflicht.
- Veraltete oder ungenutzte Schlüssel sollen bei passenden Änderungen mit bereinigt werden.

### Recommended Process

1. Suche die tatsächliche Übersetzungsquelle des betroffenen Apps oder Pakets.
2. Ergänze neue Schlüssel dort in den unterstützten Sprachen.
3. Prüfe die Verwendung mit den betroffenen Unit- oder UI-Tests statt mit einem separaten Legacy-Skript.

**Struktur- und Pflegekonventionen für Host-i18n-Ressourcen:**

- Für die Host-Übersetzungen von `apps/sva-studio-react` gelten die konkrete Datei- und Formatter-Konventionen unter `apps/sva-studio-react/src/i18n/README.md`.
- Dazu gehören insbesondere die Aufteilung pro Sprache und pro Feature/Namespace sowie die Nutzung von `pnpm i18n:format:resources` und `pnpm i18n:format:resources --check`.

### Best Practices

✅ **DO:**

- Add translations immediately when creating new UI text
- Use descriptive key names that reflect the content
- Maintain parallel structure in `de` and `en` translations
- Group related keys under common parent keys

❌ **DON'T:**

- Use generic keys like `text1`, `label2`
- Mix different naming conventions
- Leave placeholder text in translations
- Leave out an actively supported language

---

## 12. Design-System-Architektur

### Zentrale Tokens und Komponenten

Die Studio-UI verwendet semantische CSS-Variablen als RGB-Kanäle in
`apps/sva-studio-react/src/styles.css`. Tailwind bindet diese über
`rgb(var(--token))` ein. Neue Komponenten verwenden semantische Klassen statt
direkter Farbwerte; es gibt keine zusätzliche HSL- oder Figma-CSS-Laufzeit.

```css
:root {
  --primary: 0 90 158;
  --background: 233 238 245;
  --foreground: 27 39 56;
}

html.dark {
  --primary: 117 192 245;
  --background: 17 24 32;
  --foreground: 243 246 250;
}
```

```tsx
className = 'bg-primary text-primary-foreground';
className = 'border-border hover:bg-accent';
className = 'bg-background text-foreground';
```

Gemeinsame React-UI und technische React-Lifecycles gehören in
`@sva/studio-ui-react`, frameworkfreie gemeinsame Verträge in `@sva/plugin-sdk`.
Fachfelder, Mapper, Validierungen und Berechtigungsentscheidungen bleiben im
zuständigen Plugin. Vorhandene native oder gemeinsame Controls wiederverwenden;
ersetzte lokale Basisimplementierungen im selben Lieferabschnitt entfernen.

### Themes, Modi und Kontraste

- `sva-default` und `sva-forest` bleiben stabile Theme-IDs; Light/Dark ist ein
  separater Modus. Die grüne Identität bleibt bis zur bestätigten neuen
  Forest-Palette erhalten.
- Alle neuen Komponenten unterstützen beide Modi über denselben Token-Satz.
- Aktive Texte erreichen mindestens 4,5:1, erforderliche Control-Konturen und
  Fokusindikatoren mindestens 3:1. Die bestehenden Action-Tests prüfen auch
  deaktivierte Buttontexte mit mindestens 4,5:1 als strengeren Studio-Vertrag.
- Figma-Entwürfe ersetzen keinen Produktnachweis. Abweichende Kontrastwerte,
  fehlende Zustände und offene Fachverträge werden als Designlücken erfasst;
  bestehende Funktionen werden dafür nicht entfernt.

### Zuständige Dateien

- `apps/sva-studio-react/src/providers/theme-provider.tsx`: Theme-/Moduszustand
- `apps/sva-studio-react/src/lib/theme.ts`: IDs, Persistenz und Bootstrap
- `apps/sva-studio-react/src/styles.css`: Tokens und Tailwind-Bindung
- `packages/studio-ui-react/src/`: gemeinsame Controls und Studio-Komposition

---

## 13. User Manual Maintenance

### 🚨 MANDATORY - Keep Documentation Current

**The User Manual must be updated whenever functionality changes.**

#### When to Update the Manual

Update `src/lib/translations/manual.ts` when:

- ✅ Adding new features or functionality
- ✅ Changing existing workflows or UI flows
- ✅ Modifying navigation or menu structures
- ✅ Adding, changing, or removing user-facing settings
- ✅ Updating role-based permissions or access

#### How to Update

1. **Locate the affected category** in `src/lib/translations/manual.ts`
2. **Update both German (manualDE) and English (manualEN)** translations
3. **Update steps** if the workflow changed
4. **Add new sections** for new features
5. **Update keywords** for improved searchability
6. **Verify role-based visibility** (`requiredRoles`) is correct

#### Example - Adding a New Feature

```typescript
// In manualDE.categories, find the relevant category and add:
{
  id: 'new-feature',
  title: 'Neue Funktion',
  description: 'Beschreibung der neuen Funktion',
  icon: 'Sparkles',
  requiredRoles: ['admin', 'project_manager', 'member'],
  keywords: ['neu', 'funktion', 'feature'],
  steps: [
    {
      title: 'Schritt 1',
      description: 'Beschreibung des ersten Schritts',
      tip: 'Optionaler Tipp für Benutzer'
    }
  ]
}

// Mirror the same structure in manualEN
```

#### Checklist for Manual Updates

- ✅ Both DE and EN translations added/updated
- ✅ Steps are clear and actionable
- ✅ Keywords include relevant search terms
- ✅ `requiredRoles` matches actual feature permissions
- ✅ Icon matches the feature's visual style

### ❌ FORBIDDEN

- Deploying feature changes without manual updates
- Leaving outdated steps or descriptions
- Mismatched DE/EN content
- Wrong `requiredRoles` exposing internal features to customers

---

## Enforcement

These rules are enforced through:

1. **Code review** - All PRs must follow these guidelines
2. **AI assistance** - AI tools are instructed to follow these rules
3. **Documentation** - This file serves as the source of truth
4. **Team agreement** - All developers commit to these standards
5. **Manual checks** - Feature PRs must include manual updates

---

## Questions?

If you're unsure about how to implement something following these rules:

1. Check existing implementations in the codebase
2. Review docs folder for architecture details
3. Consult this document for the rules
4. Ask the team for clarification

---
