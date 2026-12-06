# 11 Risiken und technische Schulden

## Plugin-Snapshot und Aktivierungszustand können auseinanderlaufen

- Risiko: Ein Deployment enthält einen neuen oder geänderten Plugin-Manifestvertrag, während bestehende Instanzen noch den vorherigen Richtlinienstand materialisiert haben. Ohne eindeutige Serialisierung könnten manuelle Aktivierungsänderung und Policy-Reconcile denselben Zustand widersprüchlich überschreiben.
- Auswirkung: Routen und IAM-Grants könnten vorübergehend nicht zum gewünschten Plugin-Zustand passen; besonders ein Pflicht-Plugin könnte fälschlich deaktivierbar erscheinen.
- Maßnahme: Der Host erzeugt einen revisionsgebundenen Aktivierungssnapshot, der Registry-Service reconciliiert ihn vor scoped Instanzoperationen und serialisiert alle Zustandsänderungen pro `(instance_id, module_id)` mit transaktionalen Advisory-Locks. Konflikte bleiben fail-closed und wiederholbar.
- Restrisiko: Lazy Reconcile garantiert keine sofortige Flottenkonvergenz für inaktive Tenants. Ein späterer operativer Rollout- beziehungsweise Lifecycle-Change muss deshalb für `required`-Plugins einen kontrollierten vollständigen Reconcile und Readiness-Nachweis definieren.

## Zweck

Dieser Abschnitt dokumentiert bekannte Architektur-Risiken und technische
Schulden auf IST-Basis.

## Mindestinhalte

- Priorisierte Risiko-/Schuldenliste
- Auswirkungen, Eintrittswahrscheinlichkeit, Gegenmaßnahmen
- Verantwortliche und Zieltermine

## Aktueller Stand

### Bekannte Sicherheitsbefunde und akzeptierte Ausnahmen

Einträge werden nach der [Sicherheitsrichtlinie](../governance/security-policy.md#bekannte-befunde-und-akzeptierte-ausnahmen) gepflegt. Diese Übersicht enthält ausgewählte relevante Befunde und keine vollständige Scanner-Inventur. Fehlende Einträge belegen keine Schwachstellenfreiheit.

#### picomatch – GHSA-fc5q-39xc-vjpf

- **Quelle und Prüfstand:** [öffentliche Advisory](https://github.com/advisories/GHSA-fc5q-39xc-vjpf), lokaler Dependency-/Audit-Check vom 18. November 2026. Betroffener Bereich laut Advisory: `<=4.0.7`.
- **Betroffene Stände:** Studio-Lockdatei mit `2.3.2`, `4.0.4`, `4.0.5` und `4.0.7`; externes `@sva/plugin-application-workspace` mit `4.0.7` über Vite, Vitest und TypeScript-ESLint. Diese Angaben beschreiben die geprüften lokalen Lockdateien, keine verifizierten produktiven Images.
- **Befundstatus:** Dependency-Warnung bestätigt. Präparierte Glob-Muster können laut Advisory die Verfügbarkeit durch ReDoS beeinträchtigen. Im geprüften Plugin-Quellcode wurde kein Glob-Matching gefunden; eine produktive Ausnutzbarkeit ist bisher nicht nachgewiesen. Die Studio-Laufzeitpfade und ausgelieferten Artefakte sind damit nicht abschließend bewertet.
- **Behandlung und Freigabe:** Der Nutzer hat am 18. November 2026 die Übergangsausnahme für genau diese GHSA in beiden Repositories autorisiert. `auditConfig.ignoreGhsas` unterdrückt diesen Befund; es behebt die Schwachstelle nicht und schützt keine erreichbaren Matching-Pfade. Andere Audit-Befunde und Prüfschwellen bleiben unverändert.
- **Nachweis und Grenzen:** Lokaler Plugin-Audit mit Ausnahme: Exit-Code `0`, ein hoher Befund ignoriert. Studio-Audit: dieser Befund ausgenommen, weitere moderate/hohe Befunde offen. Remote-CI, Merge und Rollout sind dadurch nicht nachgewiesen.
- **Owner und Nachverfolgung:** Plattformteam für Studio, Plugin-Maintainer für das externe Plugin; persönliche Zuweisung noch offen. Gemeinsames [Follow-up #2225](https://github.com/smart-village-solutions/sva-studio/issues/2225). Nächste Prüfung: **25. November 2026**, ohne automatische Erinnerung oder automatische Ablaufprüfung.
- **Endbedingung:** Der Registry-Audit nennt inzwischen `>=4.0.8` als gepatcht; diese Angabe muss vor dem Update gegen Release und Wirksamkeit geprüft werden. Alle betroffenen Pfade aktualisieren oder entfernen, beide Ausnahmen löschen, passende Tests und Audit ohne diese Ausnahme sowie die Remote-Gates des gelieferten HEAD prüfen. Anschließend diesen Eintrag und das Ticket mit Behebungsnachweisen fortschreiben.

### Hotfix auf gemeinsamem Staging

- Risiko: Staging enthält bereits Beta-Daten oder einen neueren Schema-/Config-Stand, den ein Prod-basierter Hotfix nicht lesen kann. Ein Image-Rollback setzt Daten nicht zurück.
- Maßnahme: Vollständigen Live→Hotfix-Diff und angewendete Ledgerstände vor dem Wechsel lesen, Config-Revision und Secret-Referenzen prüfen, anschließend Candidate, Backup, One-shots und neue Parität nur über den geschützten Promote-Pfad ausführen. Bei fehlendem Kompatibilitätsnachweis STOP vor Mutation; der Rückwechsel benötigt dieselben Prüfungen und eine neue Parität.
- Restrisiko: Fachliche Datenkompatibilität kann nicht allein aus unveränderten Migrationsdateien abgeleitet werden. Jeder neue Hotfix-HEAD benötigt eine erneute read-only Probe und mutierende Staging-Verifikation vor Production.

### Priorisierte Risiken

1. Drift zwischen Intermediate-SSR-Output und finaler Runtime
   - Impact: hoch (ein scheinbar grüner Build kann im finalen `.output/server/**` dennoch einen anderen Server-Entry oder Dispatch-Pfad ausliefern)
   - Wahrscheinlichkeit: hoch
   - Maßnahme: finalen Runtime-Vertrag im einzigen Main-Workflow `Build` über `verify:runtime-artifact` erzwingen, den erzeugten Digest direkt an Dev übergeben und in `Promote` an OCI-Revision sowie Runtime-Verifikation binden; `.nitro/vite/services/ssr/**` nur noch als Diagnosematerial behandeln

2. Geheimnisse in lokalen Env-Dateien
   - Impact: hoch (Credential Leak Risiko)
   - Wahrscheinlichkeit: mittel
   - Maßnahme: Secrets rotieren, lokale Env-Dateien strikt aus VCS halten, Secret-Scan in CI

3. Supply-Chain-Drift bei frischen oder vertrauensseitig auffälligen Dependency-Releases
   - Impact: hoch (kompromittierte oder ungewöhnlich veröffentlichte Releases können Lockfile, CI und lokale Installs unbemerkt kippen)
   - Wahrscheinlichkeit: mittel bis hoch
   - Maßnahme: `pnpm@11.3.0` mit `minimumReleaseAge`, `trustPolicy`, expliziter Build-Allowlist und gezielten Overrides/Excludes als verbindlichen Resolver-Schutz nutzen; `pull_request_target`-Workflows ohne Workspace-Install betreiben und Ausnahmen dokumentationspflichtig halten

4. Uneinheitliche Testabdeckung
   - Impact: mittel bis hoch (Regressionen spät erkannt)
   - Wahrscheinlichkeit: hoch
   - Maßnahme: Exempt-Projekte schrittweise abbauen, Coverage-Floors erhöhen

5. Routing-Komplexität durch dualen Ansatz (file-based + code-based)
   - Impact: mittel (Fehlkonfiguration/Bundling-Fehler)
   - Wahrscheinlichkeit: mittel
   - Maßnahme: klare Source-of-Truth Regeln und mehr Routing-Tests; die produktive Auth-Registry ist inzwischen auf `packages/routing` konsolidiert, Rest-Risiko bleibt für generelle Route-Komposition

6. Observability-Abhängigkeit von korrekter Initialisierung
   - Impact: mittel (blinde Flecken im Betrieb)
   - Wahrscheinlichkeit: mittel
   - Maßnahme: robuste Startup-Checks und automatische Verifikation der OTEL-Pipeline

7. Dokumentationsdrift bei schnell wandelnden Architekturteilen
   - Impact: mittel
   - Wahrscheinlichkeit: hoch
   - Maßnahme: Bereichsindizes mit Autorität, Ownership und Pflege-Triggern verwenden; Architekturänderungen im selben PR in arc42 und ADRs fortschreiben; `pnpm check:docs` prüft Links, Erreichbarkeit, ADR-Parität, Wiki-Slugs, Linktransformation und Publikationsgrenzen blockierend
   - Erledigter Migrationsschritt: Die 59 allgemeinen Dokumente aus `docs/guides/` und vier lose Root-Dokumente sind in die verantworteten Bereiche verschoben; der Migrationsnachweis hält Alt-/Neu-Pfade und Konsolidierungsentscheidungen fest.
   - Publikationsmaßnahme: Das Wiki wird aus einer flachen, generierten Leseansicht aufgebaut. Aufgaben- und Bereichseinstiege bleiben kuratiert; verschachtelte Raw-Pfade und Slug-Kollisionen blockieren die Publikation.
   - Schutzgrenze: Der kanonische Studio-Rollout bleibt während und nach der Migration ausschließlich unter `docs/guides/studio-rollout-process.md`; externe Anwenderdokumentation und historische Nachweise bleiben außerhalb der aktuellen lokalen Wissensbasis.

8. Globaler Pending-basierter Initial-Loading-Zustand in der Root-Shell
   - Impact: mittel (inkonsistente Wahrnehmung bei langsamen/ schnellen Backends)
   - Wahrscheinlichkeit: mittel
   - Maßnahme: Loading-Orchestrierung an echte Pending-/Datenzustände koppeln

9. Statisch verdrahtete Shell-Navigation
   - Impact: mittel (höhere Kopplung, schlechtere Erweiterbarkeit)
   - Wahrscheinlichkeit: mittel
   - Maßnahme: Navigationsziele schrittweise über deklarative Route-/Plugin-Metadaten speisen

10. i18n-Schulden in UI-Texten

- Impact: mittel (A11y-/Lokalisierungsqualität)
- Wahrscheinlichkeit: mittel
- Maßnahme: UI-Texte konsistent über Übersetzungsschlüssel (`t('key')`) verwalten

11. Governance-Workflow-Komplexität (Approval, Delegation, Impersonation)

- Impact: hoch (Fehlfreigaben oder Restberechtigungen)
- Wahrscheinlichkeit: mittel
- Maßnahme: harte Gates, Negativtests, Ablauf-/Widerrufstests, verpflichtendes Runbook

12. Keycloak-Integrationsdrift bei Claims/Sessionvalidierung

- Impact: hoch (inkonsistente Identitäts-/Autorisierungskette)
- Wahrscheinlichkeit: mittel
- Maßnahme: stabile Claim-Mappings (`sub`, Rollen/Groups), Korrelation in Audit-Events, Integrationstests

13. Scope-Bleeding zwischen IAM-Child-Changes

- Impact: hoch (unklare Verantwortlichkeit, Architekturdrift, regressionsanfällige Implementierung)
- Wahrscheinlichkeit: mittel
- Maßnahme: Child-spezifische Delta-Specs strikt einhalten, Scope im PR gegen Masterplan prüfen, Review-Gates vor Implementierungsstart erzwingen

14. Frontend-Task-Drift zwischen Paket-Skripten und Nx-Targets

- Impact: mittel (uneinheitliche lokale Läufe, unvollständige Cache-Invalidierung, CI-Abweichungen)
- Wahrscheinlichkeit: mittel
- Maßnahme: `sva-studio-react`-Standard-Tasks ausschließlich über dokumentierte Nx-Targets betreiben und Änderungen an Vite/Vitest/Playwright-Konfiguration immer gegen `inputs`/`outputs` prüfen

15. Hohe strukturelle Komplexität in zentralen IAM- und Routing-Modulen

- Impact: hoch (Refactorings werden riskant, Sicherheits- und Routing-Fehler bleiben schwer lokalisierbar)
- Wahrscheinlichkeit: hoch
- Maßnahme: `complexity-gate`, ticketpflichtige tracked findings, Hotspot-Coverage für kritische Dateien
- Der überwachte Dateilängen-Backlog ist abgebaut; das Restrisiko dieser Position betrifft weiterhin aktuelle Funktionslängen-, Cyclomatic- und Export-Befunde sowie fachliche Integrationsgrenzen.
- Der frühere IAM-Acceptance-Sammelrunner ist in explizite, laufbezogene Prüfphasen zerlegt. Restrisiko bleiben Änderungen an realen Provider- und Umgebungsverträgen; sie benötigen weiterhin einen geschützten Acceptance-Lauf und dürfen nicht allein aus lokalen Fakes freigegeben werden.

16. Registry-Cache aktuell nur als L1 im App-Prozess

- Impact: mittel (mehr DB-Last oder inkonsistente Sicht bei mehreren Prozessen)
- Wahrscheinlichkeit: mittel
- Maßnahme: Redis-L2-Cache oder NOTIFY-basierte Cross-Process-Invalidierung als Folgearbeit bewerten

17. Re-Authentisierung für Instanzmutationen aktuell nur als schlanker technischer Nachweis modelliert

- Impact: mittel bis hoch (Sicherheitsniveau hängt an nachgelagerten Integrationsschritten)
- Wahrscheinlichkeit: mittel
- Maßnahme: Session-seitig frische Reauth-Zeitmarke und serverseitige Prüfung als nächste Härtung einführen

18. Übergangsphase mit modularen Fassaden und verbleibenden `core.ts`-Hotspots

- Impact: mittel bis hoch (Reviewer müssen zwischen stabiler API und Restschuld-Kern unterscheiden)
- Wahrscheinlichkeit: hoch
- Maßnahme: Restschuld nur mit `QUAL-*`-Ticket, klare Doku der Modulgrenzen und inkrementelle Weiterzerlegung

19. Gemischte Token- und Direktfarben im Frontend

- Impact: mittel (visuelle Inkonsistenz, erschwerte Theme-Pflege)
- Wahrscheinlichkeit: hoch
- Maßnahme: Shell zuerst vollständig auf semantische Tokens umstellen und Route-Flächen schrittweise nachziehen

20. Theme-Drift zwischen `instanceId`-Auflösung und realem Branding-Bedarf

- Impact: mittel bis hoch (falsches Branding pro Instanz)
- Wahrscheinlichkeit: mittel
- Maßnahme: Theme-Mapping zentral halten, Unknown-Fallback definieren und Varianten nur kontrolliert erweitern

21. Prozesslokale Cache-Skalierung in der Mainserver-Integration

- Impact: mittel bis hoch (uneinheitliche Warm-Path-Latenz, erhöhter Speicherverbrauch bei vielen Nutzern)
- Wahrscheinlichkeit: mittel
- Maßnahme: LRU-begrenzte In-Memory-Caches, Debug-Logs für Hit/Miss, Benchmark vor Produktivbetrieb und ggf. Redis-basierter Shared Cache als Folgearbeit

22. Schema-Drift zwischen Staging/Mainserver und checked-in Snapshot

- Impact: hoch (unerwartete GraphQL-Fehler trotz erfolgreichem Build)
- Wahrscheinlichkeit: mittel
- Maßnahme: Snapshot aktuell halten, `graphql-inspector`-Vergleich gegen Staging vorbereiten und Diagnostik-Adapter nur inkrementell erweitern

23. Drift zwischen Gruppenbündeln, Rollenmatrix und effektiver Berechtigungswahrnehmung

- Impact: hoch (Admins sehen oder vergeben Rechte, die durch Gruppenmitgliedschaften missverstanden werden)
- Wahrscheinlichkeit: mittel
- Maßnahme: strukturierte Provenance (`sourceRoleIds`, `sourceGroupIds`, `sourceKinds`) durchgängig in API, UI und Tests halten

24. Geo-Read-Modell ohne externe Live-Quelle

- Impact: mittel bis hoch (veraltete Geo-Hierarchien können falsche Vererbungsentscheidungen begünstigen)
- Wahrscheinlichkeit: mittel
- Maßnahme: `iam.geo_units` als explizites Read-Modell dokumentieren, Seeds/Testdaten versionieren und spätere Synchronisationsstrategie getrennt entscheiden

25. Unvollständige Betriebsautomatisierung trotz gehärtetem Acceptance-Releasepfad

- Impact: hoch (manuelle Restschritte außerhalb des Repos können die technische Freigabe überholen)
- Wahrscheinlichkeit: mittel
- Maßnahme: Digest-Promotion, Alertmanager-Receiver, Backup-Automation und HA-Schritte als explizite Folgearbeit getrennt nachziehen

26. Lokaler Quantum-Hidden-State in Remote-Diagnosepfaden

- Impact: mittel bis hoch (falsch-negative Diagnosen trotz gesundem Stack)
- Wahrscheinlichkeit: mittel
- Maßnahme: Read-only Pfade auf Portainer-API mit fester Endpoint-ID begrenzen, `quantum-cli exec` nur als Fallback zulassen und produktionsnahe Mutationen auf den expliziten lokalen Operator-Pfad fokussieren

27. Begrenzte lokale Nachbildbarkeit des `studio`-Ingress- und Private-DNS-Vertrags

- Impact: hoch (lokale Kandidatencontainer können Root-/Tenant-/OIDC-Parität falsch negativ oder unvollständig abbilden)
- Wahrscheinlichkeit: hoch
- Maßnahme: prod-nahe Freigaben an Remote-Parität binden, identische Live-Digests nur über dokumentierte Live-Evidenz wiederverwenden und lokale Kandidaten explizit als Hilfssignal behandeln

27a. Skalierungsgrenze der expliziten Production-Tenant-Hostliste

- Impact: mittel (jeder neue Production-Tenant benötigt Compose-Review, Promote und eine konkrete ACME-Ausstellung)
- Wahrscheinlichkeit: hoch bei wachsender Tenant-Zahl
- Maßnahme: Hostliste deterministisch, duplikatfrei und durch Compose-/Smoke-Gates absichern; eine Umstellung auf `HostRegexp` und Wildcard-TLS erst in einem separaten Change mit geklärter DNS-01-, AutoDNS- und Traefik-Ownership vornehmen

28. Generische IAM-Rechte ohne Content-Type-Qualifier

- Impact: mittel bis hoch (Plugins mit unterschiedlichen Content-Typen teilen sich denselben Rechtekanon und können nur begrenzt separat freigeschaltet werden)
- Wahrscheinlichkeit: mittel
- Maßnahme: `content.read|create|write` in v1 beibehalten, feingranulare Content-Type-Rechte als Folgearbeit getrennt bewerten

29. Rest-Asymmetrie zwischen Kernbereich Content und modulgebundenen Fachbereichen

- Impact: mittel (das vereinfachte Modell "Modul schaltet Bereich frei, Permission autorisiert Operation" gilt bereits für Media und Plugin-Bereiche, aber bewusst noch nicht für `content.*`)
- Wahrscheinlichkeit: mittel
- Maßnahme: Content als dokumentierten Sonderfall in UI und Architektur benennen oder in einem separaten Schritt auf ein eigenes Modul-Gate umstellen

30. Untypisiertes `payload_json` als persistente Core-Struktur

- Impact: mittel (Schema-Drift oder unvollständige Validierung kann erst im Write-Pfad auffallen)
- Wahrscheinlichkeit: mittel
- Maßnahme: serverseitige contentType-Registry und Zod-Validierung beibehalten, stärkere Persistenztypisierung nur kontrolliert und migrationsgestützt einführen; Mainserver-News umgehen diese Altlast im produktiven Schreibpfad über dedizierte `NewsItem`-Felder und `contentBlocks`

31. Statische Bundle-Plugins statt Runtime-Loading

- Impact: mittel (geringere betriebliche Flexibilität, Host-Rebuild für neue Plugins erforderlich)
- Wahrscheinlichkeit: hoch
- Maßnahme: statische Registrierung als bewussten v1-Trade-off dokumentieren und später nur mit Versionierungs-, Signierungs- und Sicherheitskonzept erweitern

32. Fragmentierter öffentlicher IAM-Diagnosevertrag

- Impact: hoch (gleiche Symptome werden in UI, Betrieb und Folgeanalyse unterschiedlich gelesen; Refactorings setzen auf unvollständiger Fehlertrennung auf)
- Wahrscheinlichkeit: hoch
- Maßnahme: classification-basierten Diagnosekern für Auth, IAM und Provisioning durchziehen; Tenant-Host-, Registry- und Session-Hydration-Fälle liefern jetzt strukturierte Fehlerantworten bis ins Frontend, Restscope bleibt für weitere IAM-Hotspots und Folgechange unter `openspec/changes/refactor-iam-runtime-diagnostics-contract/`

33. Recovery-Pfade kaschieren degradierte IAM-Zustände

- Impact: hoch (Silent-Recovery, Session-Hydration oder Fallbacks können echte Drift und Teilfehler überdecken)
- Wahrscheinlichkeit: mittel
- Maßnahme: degradierte und recovery-nahe Zustände explizit modellieren und UI-/Ops-seitig sichtbar machen, statt nur Endzustände zu berichten; tenantgebundene Sessions ohne `instanceId` sind jetzt fail-closed und werden nicht mehr still aus dem Host rekonstruiert, verbleibende Recovery-Pfade bleiben Folgearbeit

34. Staging- und Production-One-shot-Rollout ohne automatisches Datenbank-Rollback

- Impact: hoch
- Wahrscheinlichkeit: mittel
- Maßnahme: `Promote` stoppt vor dem App-Deploy bei fehlgeschlagenem Backup, Migration, Bootstrap-Phase, Postcondition oder Verifikation und hält auch bei bereinigten fehlgeschlagenen One-shots redigierte Task-/Exit-Code-Evidenz sowie den vorherigen App-Digest fest. Die effektive Diff-Basis stammt aus der OCI-Revision des tatsächlich live konfigurierten Images. Datenbankmigrationen werden bewusst nicht automatisch zurückgerollt; nicht rückwärtskompatible Änderungen erfordern einen separaten Restore-Plan.

35. Offener Live-Triage-Befund für IAM-Diagnostik

- Impact: mittel bis hoch (Repo-Analyse deckt reale Host-, Cookie-, Keycloak- und Datenzustandsprobleme nur teilweise ab)
- Wahrscheinlichkeit: hoch
- Maßnahme: vorbereitete Szenario-Matrix aus `docs/reports/iam-diagnostics-analysis-2026-04-19.md` gegen reale Dev-/Staging-Umgebung ausführen, bevor der Analysechange als abgeschlossen gilt

36. Restrisiko verbleibender `manual_review`-Fälle im IAM-Abgleich

- Impact: mittel bis hoch (fachlich mehrdeutige Restfälle bleiben operatorpflichtig und können UI-seitig als unvollständig wahrgenommen werden)
- Wahrscheinlichkeit: mittel
- Maßnahme: nur deterministische Auto-Fixes zulassen, Restfälle explizit zählen und operatorseitig mit klaren Folgeaktionen dokumentieren

37. Drift-Blocker und Basis-Health können betrieblich unterschiedlich gelesen werden

- Impact: hoch (ein grüner Plattformstatus kann weiterhin als fachliche Entwarnung fehlinterpretiert werden)
- Wahrscheinlichkeit: mittel
- Maßnahme: Drift-Blocker im Root-Host, in Sync-/Reconcile-Fehlern und in den Admin-Ansichten konsistent korrelieren; Diagnosevertrag nicht auf reine Readiness reduzieren

38. Rückfall auf alte Sammelpackage-Importe nach dem Hard-Cut

- Impact: hoch (neue Fachlogik würde wieder in unklare Ownership laufen)
- Wahrscheinlichkeit: mittel
- Maßnahme: Nx-`depConstraints`, ESLint-Importverbote, `check:server-runtime` und Review-Gates als harte Package-Grenze behandeln

39. UI-Drift zwischen Host-Seiten und Plugin-Custom-Views

- Impact: mittel bis hoch (Plugins könnten eigene Basiscontrols, Fokusmuster oder visuelle Varianten etablieren und damit Accessibility, Design-System und Review-Aufwand verschlechtern)
- Wahrscheinlichkeit: mittel
- Maßnahme: gemeinsame UI-Basis `@sva/studio-ui-react`, ESLint-App-Importverbote, `pnpm check:plugin-ui-boundary` und Review-Regel für fachliche Wrapper statt paralleler Basis-Control-Systeme

40. Event-/POI-Schema-Drift im Mainserver

- Impact: hoch (verschachtelte Event- und POI-Felder können trotz grünem Build zur Laufzeit von Staging abweichen)
- Wahrscheinlichkeit: mittel
- Maßnahme: Event-/POI-Adapter eng am Snapshot halten, Delete-Record-Types in Staging verifizieren, `openspec validate`, `pnpm check:server-runtime` und Mainserver-Adaptertests vor Rollout ausführen

41. Übergangsadapter für Survey-`payload` und eingeschränkte Freitext-Moderation

- Impact: mittel bis hoch (Survey-Fachfelder bleiben bis zu einer Mainserver-Schemaerweiterung indirekt modelliert; einzelne Moderationspfade wie Freitext-Löschung sind bewusst nicht verfügbar)
- Wahrscheinlichkeit: mittel
- Maßnahme: Survey-Adapter eng am Snapshot halten, `payload`-Vertrag testgestützt dokumentieren, native Mainserver-Felder später priorisiert nachziehen und den temporären `501 unsupported_operation`-Pfad für Freitext-Löschung nach Mainserver-Erweiterung wieder abbauen

42. Divergenz zwischen global registrierten Plugins und instanzbezogener Modulfreigabe

- Impact: hoch (UI oder Routing könnten Module rendern, die fachlich nicht freigegeben sind)
- Wahrscheinlichkeit: mittel
- Maßnahme: `assignedModules` als kanonischen Session- und Routing-Kontext verwenden, Plugin-Navigation fail-closed ausblenden und Modul-IAM-Baseline nach jeder Mutation neu herstellen

43. Wartezeiten bei asynchroner Medienverarbeitung

- Impact: mittel (Worker-Rückstau oder große Bilder verzögern die Freigabe und können die begrenzte UI-Wartezeit überschreiten)
- Wahrscheinlichkeit: mittel
- Maßnahme: Standardvarianten über vorhandene Studio-Jobs verarbeiten; Queue- und Fehlerzustand dort diagnostizieren. Die UI wartet begrenzt auf `ready`; Bibliotheksjobs laufen nach Timeout weiter, Content-Speicherversuche verwenden den vorhandenen Abbruch-/Recovery-Pfad.

44. Öffentlicher Plugin-Operations-Vertrag könnte vor der ersten Runner-Integration zu früh als vollständig wahrgenommen werden

- Impact: mittel bis hoch (Consumer bauen auf Start-/Status-API, obwohl Queueing, Dispatch und Retry-Ausführung intern noch nicht vollständig verdrahtet sein können)
- Wahrscheinlichkeit: mittel

45. Übergang zwischen statischem Plugin-SDK v1 und Plugin-Plattform v2

- Impact: hoch (Doku, Code und Reviews könnten unterschiedliche Zielbilder mischen und dadurch falsche Implementierungsentscheidungen treffen)
- Wahrscheinlichkeit: mittel bis hoch
- Maßnahme: ADR-034 und ADR-041 explizit gegeneinander abgrenzen, Zielrollen für Manifest/Katalog/Loader/Runtime getrennt dokumentieren und direkte App-Importlisten nur noch für echte Übergangspfade zulassen

46. Installierte Plugin-Distributionen sind jetzt vertragsseitig möglich, aber noch nicht über gepackte End-to-End-Smoke-Tests abgesichert

- Impact: hoch (ein formal kompatibles Paket kann zur Laufzeit trotzdem an Packaging-, Symlink- oder Artefaktgrenzen scheitern)
- Wahrscheinlichkeit: mittel
- Maßnahme: dedizierte Installations-Smoke-Tests mit echten gepackten Artefakten und einem `installed-distribution`-Pfad außerhalb des Monorepos ergänzen

47. Nicht-atomare Cross-System-Orchestrierung beim Tenant-Account-Hard-Delete

- Impact: hoch (Teil-Erfolge zwischen Inhaltsbereinigung, Session-Widerruf, Keycloak-Delete und Studio-Hard-Delete können temporär inkonsistente Zustände erzeugen)
- Wahrscheinlichkeit: mittel
- Maßnahme: Delete-Pfad weiter in Richtung expliziter Kompensation oder retry-sicherer Abschlussprotokolle härten; Keycloak-404 ist bereits idempotent abgefangen, die Gesamttransaktion bleibt aber systemübergreifend nicht atomar

48. Host-seitige Runtime-Auflösung ist bisher nur für Plugin-`jobs` generisch, nicht aber für `server`- oder `integrations`-Beiträge

- Impact: mittel (der Job-Pfad ist entkoppelt, aber weitere pluginseitige Runtime-Beiträge würden noch einen separaten Folgechange benötigen)
- Wahrscheinlichkeit: mittel
- Maßnahme: den deklarativen Runtime-Contract aus dem Job-Pfad auf `server`- und später `integrations`-Beiträge erweitern, ohne den fail-closed Host-Kontext aufzuweichen

49. Plugin-Architekturdrift durch Brownfield-Ausnahmen und gemischte Package-Rollen

- Impact: hoch (weitere Plugin-Ausbauten koennen implizite Host-Kopplungen normalisieren und spaet teure Rueckbauten erzwingen)
- Wahrscheinlichkeit: hoch
- Maßnahme: `check:plugin-architecture-boundary` im ersten Rollout warn-only auf `packages/plugin-*` betreiben, exakte importkantenbezogene Altfaelle in `config/plugin-architecture-allowlist.json` pflegen, direkte/relative/Runtime-/Type-/Re-Export-Kanten konsequent sichtbar machen und die verbleibende Brownfield-Historie separat dokumentieren; fuer Waste Management ist der Browser-/Runtime-Schnitt jetzt in `@sva/plugin-waste-management` plus `@sva/waste-management-runtime` umgesetzt, das Restrisiko liegt dort daher primär in Guard-Regressionen statt in einer aktiven Ausnahme. Die Nachschärfung auf blockierend oder no-new-violations ist bewusst vertagt, bis der warn-only Rollout separat bewertet wird.

50. Zentrale Job-Persistenz trägt fachneutrale JSON-Payloads mit begrenzter Schemastrenge

- Impact: mittel (fachliche Payload-Drift oder unklare Ergebnis-/Fehlerdeutung wird erst in Plugin- oder Runtime-Pfaden sichtbar)
- Wahrscheinlichkeit: mittel
- Maßnahme: generische Hostfelder für Progress, Fehlerkategorien, Heartbeat und Event-History stabil halten; pluginfachliche Payload-Schemas weiterhin am Rand validieren

51. Hostinterner Plugin-Operations-Verlauf nutzt vorerst Polling statt Push

- Impact: mittel (UI-Reaktionszeit und Infrastrukturkosten steigen bei häufigem Polling; Echtzeitwahrnehmung bleibt begrenzt)
- Wahrscheinlichkeit: hoch
- Maßnahme: denselben technischen Eventvertrag später hinter Outbox, SSE/WebSocket oder Broker wiederverwenden; vorerst Polling-Frequenz und History-Umfang kontrollieren

52. n8n-/ETL-Integration ist architektonisch vorbereitet, aber noch nicht aus dem Job-Backbone heraus veröffentlicht

- Impact: mittel bis hoch (Integrationen könnten vorschnell auf interne Tabellen oder Runner-Details zugreifen)
- Wahrscheinlichkeit: mittel
- Maßnahme: Integrationsgrenze später über explizite Outbox-/Event-Verträge öffnen; keine direkte Kopplung an Graphile- oder Tabelleninterna zulassen

### Fortschreibung 2026-06: Restschuld nach Rollenmodell-Trennung

- `roleLevel` bleibt in Rollen-, User- und Audit-Verträgen als Kompatibilitätsfeld sichtbar.
  - Impact: mittel bis hoch (Reviewer können Hierarchie-Logik weiterhin fälschlich als normative Autorisierungsquelle lesen)
  - Maßnahme: separaten Folgechange für den kontrollierten Rückbau von `roleLevel` vorbereiten.

### Fortschreibung 2026-08: `roleLevel` in der Rollen-UI ausgeblendet

- Die normale Rollenliste, Anlage und Bearbeitung zeigen `roleLevel` nicht mehr; neue Custom-Rollen starten serverseitig mit `0` und bestehende Werte bleiben bei UI-Updates unverändert.
- Diese UI-Ausblendung ist ausdrücklich kein vollständiger Rückbau: Persistenz-, Read-Model-, Zielkonten- und Legacy-API-Verträge verwenden das Feld weiterhin als internes Schutz- und Kompatibilitätsmerkmal.
- Risiko: Eine spätere Entfernung ohne getrennte Migration könnte bestehende Schutzgrenzen bei Rollen- und Kontenzuweisungen abschwächen.
- Maßnahme: Vollständigen Rückbau separat mit Ersatzmodell, Datenmigration, Audit-Vertrag und Negativtests spezifizieren; keine schrittweise Entfernung einzelner Backend-Prüfungen.
- Historische Altrollen wie `app_manager`, `designer`, `editor` oder `moderator` können in Bestandsinstanzen noch sichtbar sein, obwohl sie nicht mehr zum Sollmodell gehören.
  - Impact: mittel (Operatorsicht und UI können historische Altartefakte noch mit aktiv verwalteten Tenant-Rollen verwechseln)
  - Maßnahme: Read-Model, Runbooks und Cleanup-Migrationen markieren den Altstatus explizit; neue Seeds oder Default-Verträge dürfen diese Rollen nicht wieder einführen.
- Einzelne Governance- und Route-Gates arbeiten weiterhin rollennamenbasiert statt vollständig permission- oder scope-zentriert.
  - Impact: mittel bis hoch (weitere Rollenmodelländerungen bleiben unnötig teuer und regressionsanfällig)
  - Maßnahme: Folgechange für verbleibende rollennamenbasierte Gates priorisieren und gegen ADR-046 prüfen.
  - Maßnahme: generische Grundfelder stabil halten, plugin-spezifische Payloads an registrierte Jobtypen und Importprofile binden und Validierung vor Start sowie bei Worker-Updates kontrolliert ausbauen

53. Stale-Detection für Plugin-Worker ist bisher nur diagnostisch und ohne automatische Recovery

- Impact: mittel bis hoch (hängende oder verwaiste Jobs werden sichtbar, aber noch nicht aktiv bereinigt oder neu angestoßen)
- Wahrscheinlichkeit: mittel
- Maßnahme: die aktuelle Host-Diagnostik über `heartbeatAt`, `lastProgressAt` und `runtime.staleState` als Operator-Signal nutzen; Recovery-, Requeue- oder Dead-Letter-Strategie erst in einem getrennten Folgechange einführen

54. Demo-Runtime der öffentlichen Waste-App kann vom späteren produktiven Read-Pfad abweichen

- Impact: mittel bis hoch (grüne lokale Auswahl- und E2E-Flows beweisen noch nicht den finalen Server-/Datenpfad)
- Wahrscheinlichkeit: mittel
- Maßnahme: Repository- und Endpunkt-Characterization sichern bereits dieselbe standortgebundene Kalenderbasis für Web und PDF einschließlich Negativpfaden; vor Produktivsetzung bleibt derselbe Bürgerfluss gegen eine echte tenantgebundene Waste-Datenbank und die finale Konfiguration als Integrations- und E2E-Gate erforderlich
- Die öffentliche Reminder-Konfiguration besitzt zusätzlich ein Drift-Risiko zwischen Studio-Schreibpfad und Public-Waste-Lesepfad. Maßnahme: kanonische Core-Normalisierung mit Characterization für gültige, partielle, fehlerhafte und unbekannte Werte, stabile Output-Reihenfolge und eine fail-closed Secret-Grenze; neue Defaults oder Validator-Fallbacks benötigen einen eigenen Vertrag.

### Technische Schulden (Auswahl)

- Teilweise No-Op Testtargets in Libraries
- Historisch gewachsene Doku mit gemischter Tiefe
- Offene Produktionsentscheidungen für Deployment/HA
- Root-Shell nutzt derzeit einen globalen Router-Pending-Trigger statt datenquellenspezifischer Pending-Orchestrierung
- Shell-Navigation ist aktuell nicht vollständig plugin-/metadatenbasiert
- Reifegrad von Governance-E2E-Tests muss im Produktiv-Rollout weiter erhöht werden
- Risiko von Scope-Bleeding bei schnellen IAM-Iterationen ohne harte Gate-Disziplin
- Mehrere historische IAM-Hotspots sind bewusst als tracked findings mit Refactoring-Backlog dokumentiert
- Nach dem Package-Hard-Cut verbleibt Restkomplexität gezielt in fachlichen Zielpackages wie `auth-runtime`, `iam-admin`, `iam-governance`, `instance-registry` und `data-repositories`; alte Sammelpackages sind dafür kein neuer Zielort.
- `@sva/sdk` ist aus dem aktiven Workspace entfernt; verbleibende Restschuld betrifft nur noch historische Reports und archivierte Referenzen ausserhalb aktiver Normquellen.
- Einige Tests und historische Berichte referenzieren weiterhin alte Pfadnamen; neue fachliche Tests sollen im Zielpackage entstehen und nur dort am Altpfad bleiben, wo Kompatibilität explizit geprüft wird.
- Dünne Host-Bindungen in `apps/sva-studio-react` fuer TanStack-`createServerFn`, Request-Matching und Server-Dispatch bleiben bewusst im App-Layer; Folgearbeit darf diese Transportrolle nicht mit fachlicher Package-Ownership verwechseln.
- Route-Komponenten außerhalb der Shell verwenden noch teilweise direkte `slate-*`-/`emerald-*`-Farben und sind nicht vollständig tokenisiert
- Gruppen sind im ersten Schnitt reine Rollenbündel; direkte Gruppen-Permissions und ein separates Gruppen-Gültigkeitsmanagement pro UI-Flow bleiben Folgearbeit
- Die Geo-Hierarchie ist intern bereits auswertbar, besitzt aber noch keine dedizierte Admin-Oberfläche oder externe Pflegepipeline
- Der Releasevertrag ist im Repo gehärtet, aber produktive Randthemen wie Registry-Promotion, Receiver-Konfiguration und Multi-Node-Betrieb bleiben außerhalb dieses Changes
- Die Live-Paritäts-Wiederverwendung für identische Digests reduziert Drift-Risiko, ersetzt aber keinen späteren echten Off-Cluster-Paritäts-Pfad für neue Digests
- Plugin-Registrierung ist jetzt metadatenbasiert, aber noch nicht runtime-dynamisch
- Content-Payloads bleiben in Postgres generisch als JSON abgelegt; Typsicherheit wird aktuell im Serververtrag und nicht in der Datenbank erzwungen
- Medienvarianten werden über den vorhandenen Studio-Job-Worker erzeugt. Ein gemessener Performanceengpass oder ein Produktions-Rollout ist damit nicht nachgewiesen.

### Nachverfolgung

- Risiken in OpenSpec-Changes und PR-Checklisten referenzieren
- Architekturrelevante Risiken in diesem Abschnitt laufend aktualisieren

Referenzen:

- `docs/reports/PR_CHECKLIST.md`
- `openspec/AGENTS.md`
- `docs/development/testing-coverage.md`
- `docs/development/complexity-quality-governance.md`
- `docs/governance/iam-governance-runbook.md`
- `docs/governance/iam-governance-freigabematrix.md`

### Ergänzung 2026-03: IAM-UI und Keycloak-Sync

14. Keycloak-API-Latenz oder Ausfall bei Admin-Operationen

- Impact: hoch (Admin-Operationen blockieren)
- Wahrscheinlichkeit: mittel
- Maßnahme: Circuit-Breaker, Retry/Backoff, DB-Fallback für Reads, klare 503-Signale für Writes

15. Vendor-Lock-in auf Keycloak-Admin-API

- Impact: mittel bis hoch
- Wahrscheinlichkeit: mittel
- Maßnahme: `IdentityProviderPort` als stabile Abstraktionsschicht, Adapterwechsel ohne UI-Bruch

16. Wachstum von `iam.activity_logs`

- Impact: mittel (Storage/Kosten/Query-Latenz)
- Wahrscheinlichkeit: hoch
- Maßnahme: Retention-Automation (Anonymisierung + Archivierung) mit mandantenspezifischen Policies

16b. Login-basierte Inaktivität ist nur ein Näherungswert

- Impact: mittel bis hoch (Accounts können zwischen letztem Login und tatsächlicher letzter Nutzung fachlich später aktiv gewesen sein)
- Wahrscheinlichkeit: mittel
- Maßnahme: V1 bewusst auf Login-Events begrenzen, UI klar auf diese Quelle hinweisen und spätere Aktivitätssignale nur in einem separaten Folge-Change ergänzen

16a. Drift zwischen Plattform-Scope und Tenant-Scope

- Impact: hoch (falsche Audit-Zuordnung, Root-Host-Fehler, unklare Logs)
- Wahrscheinlichkeit: mittel
- Maßnahme: explizites `platform`-/`instance`-Scope-Modell, separate Audit-Stores und strukturierte `reason_code`-Fehlerpfade

17. Fehlkonfigurierte Keycloak-Service-Account-Rechte für Rollen-Sync

- Impact: hoch (Role-CRUD und Reconcile schlagen reproduzierbar fehl)
- Wahrscheinlichkeit: mittel
- Maßnahme: dokumentierte Least-Privilege-Matrix, Readiness-Checks und Alerts auf `IDP_FORBIDDEN`

18. Drift-Backlog durch orphaned, studio-markierte Keycloak-Rollen

- Impact: mittel bis hoch (anhaltende Inkonsistenz, manueller Betriebsaufwand)
- Wahrscheinlichkeit: mittel
- Maßnahme: geplanter Reconcile-Lauf, Alerting auf `iam_role_drift_backlog`, explizites Runbook für manuelle Freigaben

19. Fehlzuordnung privilegierter Rollen-Aliasse aus externen Claims

- Impact: hoch (potenzielle Rechteausweitung über falsche Claim-Quelle)
- Wahrscheinlichkeit: mittel
- Maßnahme: privilegierte Alias-Regeln nur aus `realm_access` ableiten, client-spezifische `resource_access`-Rollen strikt isolieren und per Tests absichern

20. Drift zwischen aktivem Organisationskontext und Membership-Realität

- Impact: hoch (falscher Fachkontext in UI oder Folgepfaden)
- Wahrscheinlichkeit: mittel
- Maßnahme: kanonischer Session-Contract, fail-closed Validierung, stabile Fehlercodes und Audit bei Kontextwechseln

21. Wachsende Komplexität in Organisationshierarchie und Deaktivierungsregeln

- Impact: mittel bis hoch (Konfliktfälle, fehlerhafte Parent-Beziehungen, spätere Vererbungsregressionen)
- Wahrscheinlichkeit: mittel
- Maßnahme: Negativtests für Zyklen/Konflikte, konservative Deaktivierung statt Delete und Folge-Change für Hierarchie-Vererbung getrennt halten

22. Drift zwischen strukturierten Permission-Feldern und Legacy-`permission_key`

- Impact: mittel bis hoch (uneinheitliche Entscheidungsbasis, schwer reproduzierbare Berechtigungsfehler)
- Wahrscheinlichkeit: mittel
- Maßnahme: Kompatibilitätspfad explizit testen, Seeds idempotent halten und Alt-Daten schrittweise auf strukturierte Felder migrieren

23. Unvollständige Invalidation bei Hierarchie- oder Permission-Mutationen

- Impact: hoch (temporär veraltete Authorize-Entscheidungen)
- Wahrscheinlichkeit: mittel
- Maßnahme: Invalidation-Trigger auf Hierarchie-/Permission-Änderungen erweitern, Cache-Hit/Miss-Metriken überwachen und Performance-/Stale-Nachweis nachziehen

24. Verbleibende Doppelrolle der Env-basierten `instanceId`-Allowlist

- Impact: mittel (lokale/operative Scopes können ohne klare Abgrenzung von der produktiven Registry-Realität abweichen)
- Wahrscheinlichkeit: mittel
- Maßnahme: Registry bleibt führend; Env-Allowlist nur als lokaler oder migrationsbezogener Fallback dokumentieren und verbleibende SDK-/Bootstrap-Pfade schrittweise weiter reduzieren

25. Drift zwischen Transparenz-Read-Models und zugrunde liegenden IAM-Quellen

- Impact: hoch (Admin- und Compliance-Sichten zeigen unvollständige oder missverständlich normalisierte Daten)
- Wahrscheinlichkeit: mittel
- Maßnahme: Contract-Tests für Governance-/DSR-Mapper, synchrone Pflege von OpenSpec, API-Guide und OpenAPI sowie gezielte Review-Gates bei Feldänderungen; für Permission-Transparenz bleiben insbesondere `runtimeScope` und das Fehlen künstlicher `organizationId`-Bindungen bei instanzweiten Rechten prüfrelevant

26. Rollenmatrix-Drift zwischen Route-Guard, Tab-Gating und Backend-Reads

- Impact: hoch (Overexposure oder unnötige Deny-Zustände in sensiblen Transparenz-Views)
- Wahrscheinlichkeit: mittel
- Maßnahme: Access-Matrix in `packages/routing`, Frontend-Helpern und Server-Handlern gemeinsam testen; Änderungen nur mit Doku- und Testanpassung mergen

27. Invalidation-Lücken bei Gruppenmitgliedschafts- oder Gruppenrollenänderungen

- Impact: hoch (temporär veraltete Snapshots trotz korrekter Persistenz)
- Wahrscheinlichkeit: mittel
- Maßnahme: `user_group_changed` und gruppenbezogene Invalidierungen über Tests, Metriken und Review-Gates absichern

28. Fehlende Geo-Admin-Oberfläche im ersten Schnitt

- Impact: mittel (Betrieb braucht weiterhin Seeds oder direkte Datenpflege)
- Wahrscheinlichkeit: hoch
- Maßnahme: klarer Scope-Schnitt in Doku und OpenSpec, spätere Pflegepfade als separaten Change planen

29. Übernutzung direkter Nutzerrechte statt Rollen-/Gruppenmodell

- Impact: mittel bis hoch (schwer nachvollziehbare Sonderfälle, Governance-Drift)
- Wahrscheinlichkeit: mittel
- Maßnahme: UI-Hinweise auf Ausnahmecharakter, getrennte Darstellung von direkten und wirksamen Rechten und Review-Gate für privilegierte Einzelzuweisungen

30. Konfliktwahrnehmung zwischen Rollen- und Gruppenrechten

- Impact: mittel (falsche Erwartung an die effektive Berechtigung)
- Wahrscheinlichkeit: mittel
- Maßnahme: Provenance in `me/permissions`/`authorize`, klare Rollen-/Gruppen-Herkunft und gezielte Negativtests für fehlende Allows

31. Einführungsrisiko bei historischer Renummerierung der SQL-Migrationen

- Impact: mittel bis hoch (falsche Referenzen in Diagnose, Doku oder Acceptance-Operationen)
- Wahrscheinlichkeit: mittel
- Maßnahme: einheitlicher `goose`-Pfad, repo-weite Referenzaktualisierung, `db:migrate:status` und Schema-Guard parallel verifizieren

32. Restliche mentale Last durch historisch gewachsene Rollen- und Rechtebilder

- Impact: mittel (Admin-UI bleibt trotz vereinfachter Gates erklärungsbedürftig)
- Wahrscheinlichkeit: mittel
- Maßnahme: Fachbereiche strikt über `Modulzuweisung + namespace.read` sichtbar machen, kanonische punktgetrennte Permission-IDs zentralisieren und Modul-/Rollen-Semantik im UI explizit erklären

33. Verfügbarkeit externer Karten-Styles und Tile-Endpunkte im neuen POI-Ort-Bereich

- Impact: mittel (Marker-Interaktion bleibt lokal funktionsfähig, aber die Kartenansicht kann visuell degradiert sein)
- Wahrscheinlichkeit: mittel
- Maßnahme: Host-seitige Kill-Switch- und Observability-Pfade aktiv halten, Style-Endpoint überwachen und UI-Fallback auf manuelle Koordinatenpflege beibehalten

34. Erweiterter Blast Radius des zentralen Backup-Agenten

- Impact: hoch (der Dienst besitzt getrennten Zugriff auf beide Datenbanken und Backup-Buckets)
- Wahrscheinlichkeit: niedrig
- Maßnahme: eine Replica, globale Serialisierung, keine allgemeine Kommandoausführung, getrennte Secrets, feste Umgebungsableitung, OIDC- und HMAC-Prüfung sowie dauerhafte MinIO-Evidenz. Nach erfolgreichem Staging- und Production-Nachweis ist der zentrale Agent der ausschließliche Backup-Executor regulärer Promotes; der temporäre Executor wurde entfernt.

35. Teilrestore oder externer Drift nach einem Datenbank-Vollrestore

- Impact: sehr hoch (inkonsistente Studio-Datenbank oder nicht mehr passender Keycloak-Zustand)
- Wahrscheinlichkeit: niedrig
- Maßnahme: frischer verifizierter Sicherheitsdump, kontrollierte App-Stilllegung mit Session-Drain, einheitlich fester PostgreSQL-18-Client für Backup und Restore, einmaliger fail-closed Restore, DB-/Health-/Tenant-Nachprüfungen und kein automatischer Wiederanlauf bei Fehlern. Keycloak wird nicht mutiert; Drift erfordert eine separate manuelle Recovery-Entscheidung und den bestehenden Reconcile-Pfad.

36. Fehlbedienung des destruktiven Restore-Workflows

- Impact: sehr hoch (Überschreiben der falschen Umgebung oder eines unerwarteten Datenstands)
- Wahrscheinlichkeit: niedrig
- Maßnahme: je Zielumgebung ein geschütztes GitHub Environment, action-spezifische OIDC-Allowlist und getrennte HMAC-Secrets, feste Bucket-/Präfix-/DB-Zuordnung, SHA-256, einmalige Request-ID, Wartungsfenster sowie vollständige umgebungsinterne Nachprüfungen. Direkte Operator-Aufrufe und umgebungsübergreifende Restore-Abhängigkeiten bleiben ausgeschlossen.

### Fortschreibung 2026-08: Waste-PostgreSQL-Cutover

- Risiko: Ein veralteter Dump oder parallele Waste-Jobs erzeugen einen inkonsistenten Zielstand. Maßnahme: vollständiger Stopp von Studio, Public-Waste und Worker sowie expliziter Job- und Session-Drain vor dem finalen Dump.
- Risiko: Owner- und Supabase-spezifische Grants werden unkontrolliert übernommen. Maßnahme: Restore ohne Owner und ACL, danach explizite Rollen- und Grant-Normalisierung.
- Risiko: Ein später Konfigurations-Rollback verliert neue Daten. Maßnahme: verlustfreies Rollback nur vor Freigabe der ersten Zielschreiboperation; danach erneute Datenmigration.
- Restrisiko: Die Supabase-Quelle bleibt nach dem Cutover nur 14 Tage als schreibgeschützte Vergleichsquelle erhalten. Backup- und Restore-Nachweis für die registrierte `bb-prignitz`-Zieldatenbank sind deshalb Freigabekriterien.

### Fortschreibung 2026-08: Dynamische Waste-Tenant-Datenbanken

- Risiko: Eine wachsende Tenantzahl erhöht Backup-Laufzeit und Clusterobjekte. Maßnahme: zentrale Registry-Discovery, tenantgenaue Manifeste, Sicherung auch deaktivierter Bestände sowie Monitoring für fehlgeschlagene Inventareinträge.
- Risiko: Der Provisionierer besitzt clusterweite `CREATEDB`-/`CREATEROLE`-Rechte. Maßnahme: externe Secret-Datei ausschließlich im vorhandenen Provisioner- und Backup-Agent-Vertrauensbereich, privilegierte Worker-Lane, keine Browser- oder normale Request-Verarbeitung und explizite Rechteproben nach jeder Provisionierung.
- Risiko: Ein Operator ordnet einen Dump dem falschen Tenant zu. Maßnahme: signierte `tenantInstanceId`, objektpfadgebundene Validierung, erneute Registry-Auflösung und ausschließlich abgeleitete Restore-Drill-Datenbank.

### Fortschreibung 2026-08: Promote-Vertrag

- Risiko: Das autoritative Bundle ist ohne vollständige geschützte Overrides nicht erzeugbar. Maßnahme: `PROMOTE_CONFIG_OVERRIDES` ist in jedem Environment verpflichtend; fehlende oder ungültige Werte stoppen vor jeder Remote-Mutation.
- Risiko: Neue Gates blockieren einen legitimen Rollout. Maßnahme: stabile Fehlercodes mit nächster Aktion, klar begrenzte Infrastruktur-Retries und Recovery als ausdrücklich freigegebener Modus desselben Workflows.
- Restrisiko: Geschützte Overrides und Secret-Werte sind nicht historisiert. Der ausführbare App-Rollback-Vertrag akzeptiert deshalb ausschließlich den vorherigen unveränderlichen Digest zusammen mit der über das Live-Service-Label `sva.config.revision` exakt gebundenen nicht-sensitiven Config-Revision. Fehlt diese Bindung oder ist sie ungültig, gilt fail-closed **STOP** statt einer Rekonstruktion aus Git, Artefakten oder lokalen Dateien. Eine mit diesem Paar inkompatible Secret-Rotation erzwingt ebenfalls **STOP** und einen separat geprüften Recovery-Plan; es gibt weder automatischen Secret-Rückgriff noch einen zweiten Deploypfad außerhalb des geschützten `Promote`-Workflows.
- Risiko: Der einmalige Staging-Label-Seed wird als allgemeiner Recovery- oder Production-Pfad missbraucht. Maßnahme: geschützter Zwei-Run-Handshake nur über `workflow_dispatch`, exakte Bindung an Run-ID und Attempt einer schema-strikt geprüften H3-Fehlerevidenz, Same-Digest und ausschließlich fehlendes Label; Dev, Production, Recovery, Digestwechsel sowie vorhandene ungültige oder gültige Labels werden abgelehnt. Der Controller ergänzt strukturell nur das Staging-Label, hält alle regulären Candidate-, Main-E2E-, Backup-, Deploy-, Konvergenz-, Smoke- und gemeinsamen Readback-Gates aufrecht und veröffentlicht keine Production-fähige Parität.
- Restrisiko: Eine Seed-Evidenz könnte fälschlich einen Rollback suggerieren oder historische erfolgreiche Runs als Autorisierung behandeln. Maßnahme: separate allowlistete Seed-Autorisierung, `previousConfigRevision` und Rollback bleiben leer; der historische Staging-Run `32212677551` ist ausschließlich ein read-only Cross-Check und keine Seed-Referenz. Das nach Erfolg gültige Label sperrt jede Wiederholung fail-closed.

### Fortschreibung 2026-08: Vereinheitlichung der Content-Editoren

- Risiko: Gemeinsame Tabs mounten umfangreiche besuchte Bereiche weiter und erhöhen bei sehr großen Repeatern den Speicherbedarf. Maßnahme: nur bereits besuchte Panels halten; keine pauschale Initialisierung aller Bereiche.
- Risiko: Ein fachlicher Listenfilter wird nur auf eine bereits paginierte Browserseite angewandt. Maßnahme: FAQ-Sprachfilter hostseitig auf der vollständig eingesammelten FAQ-Teilmenge ausführen und den Vertrag mit Mehrseiten-Tests absichern.
- Risiko: Gemeinsame UI-Primitives entwickeln sich zu einer zweiten Fachlogikschicht. Maßnahme: ausschließlich Darstellung, Fokus und Dialogzustand teilen; Mapping, Validierung und Persistenz bleiben plugin- beziehungsweise hostnah.

### Fortschreibung 2026-08: Selbstheilung historischer DataProvider-Konflikte

- Risiko: Eine reversible Sperrung oder vorläufige Löschung wird als endgültiges Ausscheiden interpretiert und überträgt die aktuelle DataProvider-Zuordnung unzulässig. Maßnahme: Selbstheilung ausschließlich bei endgültig gelöschtem Benutzer; bei einem nach Hard Delete fehlenden Account ist zusätzlich der unveränderliche erfolgreiche `user.deleted`-Auditnachweis erforderlich. Aktive, gesperrte, soft-gelöschte, organisatorische, verwaiste und unklare Konkurrenten bleiben fail-closed.
- Risiko: Die lokale Historisierung suggeriert einen externen Credential-Widerruf. Maßnahme: konkurrierende Bindungen werden ausschließlich `historical`, niemals ohne Upstream-Nachweis `revoked`; eine spätere widersprechende aktive Beobachtung erzeugt erneut einen Konflikt.
- Risiko: Parallele Identity-Beobachtungen erzeugen inkonsistente Bindungszustände. Maßnahme: erneutes tenantlokales Lesen und atomarer Übergang unter dem bestehenden DataProvider-Advisory-Lock; strukturierte technische Ergebnis- und Grundsignale ohne PII oder Secrets.

### Fortschreibung 2026-08: Zentraler scopegebundener UI-Zugriff

- Restrisiko: UI-Negativtests beweisen keine Serverautorisierung. Maßnahme: Die maschinenlesbare Aktionsinventur kennzeichnet Server-Enforcement ohne belegten Endpunktvertrag ausdrücklich als `not_verified`; diese Einträge bleiben Audit- und Migrationsblocker.
- Restrisiko: Best-Effort-Redis-Cleanup kann alte v2-Keys bis zum TTL-Ablauf erhalten. Maßnahme: Der aktuelle PostgreSQL-Revisionsvektor macht sie logisch unadressierbar; Kapazität und Cleanup-Fehler werden separat beobachtet.
- Restrisiko: Der autoritative PostgreSQL-Revisionsread erhöht die Latenz jedes Cache-Pfads. Maßnahme: Der schmale indizierte Read bleibt fachlich zwingend; der bestehende endpointnahe Benchmark dokumentiert Cache-Hit, Cache-Miss und Recompute in der betriebenen Single-Replica-Topologie, ohne lokale Messwerte zu neuen produktiven Abnahmegrenzen zu erheben.
- Risiko: Brownfield-Plugin-Beiträge ohne explizite Access-Anforderung bleiben während der Migration sichtbar. Maßnahme: Übergangsdiagnosen inventarisieren sie; nach bereinigter Diagnostik wird die Registry-Prüfung auf fail-fast verschärft.

### Fortschreibung 2026-08: Globale Tabellensortierung

- Restrisiko: Offset-Pagination kann sich bei gleichzeitigen Schreibvorgängen trotz stabiler ID-Gleichstandsauflösung zwischen Requests verschieben. Maßnahme: deterministische Reihenfolge beibehalten; Cursor-Pagination bei nachgewiesenem Bedarf separat entwerfen.
- Restrisiko: Die Keycloak-geführten Tenant- und Plattform-Benutzerlisten sind nicht global nach den sichtbaren zusammengesetzten Feldern sortierbar. Maßnahme: Sortieraktionen bleiben deaktiviert, bis eine skalierbare vollständige Benutzerprojektion vorliegt.
- Risiko: Der parallele Change `add-organization-mainserver-provisioning` berührt Organisations-Hooks, IAM-Client, Handler und Query. Maßnahme: vor Integration gegen dessen aktuellen Head rebasen und die gemeinsamen Organisations-, Runtime- und Server-Runtime-Gates erneut ausführen.

### Fortschreibung 2026-08: PR-Fast-Feedback

- Risiko: Changed-first ordnet eine Datei keinem direkten Projekt zu oder Base-/Head-SHA beziehungsweise Projektgraph sind ungültig. Maßnahme: vollständig auf alle Targets des Gate-Typs zurückfallen; eine unsichere Zuordnung darf niemals Projekte aus dem Scope entfernen.
- Risiko: Ein persistierter Cache liefert wegen unvollständiger Inputs ein falsches Ergebnis. Maßnahme: runnerübergreifende Nx-Wiederverwendung bleibt deaktiviert; ein späterer unterstützter Remote-Cache benötigt einen eigenen Trust-, Determinismus- und Fresh-/Restore-Paritätsnachweis.
- Risiko: PR-Fail-fast zeigt pro Push weniger Folgefehler. Maßnahme: Main und Nightly bleiben diagnostisch vollständig; der PR optimiert bewusst die erste Reparaturschleife.
- Restrisiko: Ein Browserfehler erreicht nach dem Merge zunächst `main` und das automatisch aktualisierte Dev. Maßnahme: Der kanonische vollständige Main-E2E-Lauf ist für exakt dieses Head-SHA vor jeder Staging-Mutation blockierend; Nightly, manuell und Fremd-SHA sind keine Release-Evidenz.
- Restrisiko: In der 20-Run-Auswertung trat nur ein direkt zuordenbarer roter Unit-/Coverage-Fall auf. Die Zielwerte sind erfüllt, aber die rote Stichprobe bleibt dünn; die versionierte Laufzeitevidenz wird deshalb fortgeführt und nicht als einmalige Messung entfernt.

### Fortschreibung 2026-09: Konsolidierte CI-Topologie

- Das Risiko paralleler Shadow-Arbeit ist durch den Cutover beseitigt: Vier Altworkflows, beide Paritätssammler und die Legacy-Scope-Berechnung sind entfernt.
- Risiko: Der zentrale PR-Scope ist eine gemeinsame Abhängigkeit. Maßnahme: versionierte Base-/Head-SHA-Evidenz, sichere Full-Fallbacks bei auswertbarer Unsicherheit und fail-closed Required-Aggregatoren bei fehlender Evidenz.
- Risiko: Codecov oder SonarCloud könnten durch parallele Workflows doppelt beschrieben werden. Maßnahme: je ein Upload im PR- beziehungsweise Main-Coverage-Job, genau ein SonarCloud-Scan auf Main/Nightly und kein zusätzlicher Main-App-Build.
- Restrisiko: Die produktive Laufzeit ohne Doppelarbeit ist erst nach dem Cutover messbar. Maßnahme: zehn repräsentative Post-Cutover-Läufe gegen höchstens 438 Sekunden Median beobachten und bei ungeklärter Unterabdeckung oder Ergebnisdrift den vollständigen Workflowstand per Revert-Commit wiederherstellen.

### Fortschreibung 2026-08: IAM-ABAC-Entscheidungsbausteine

- Das technische Risiko der monolithischen ABAC-Funktion ist durch fachliche Evaluatoren und die entfernten Complexity-Baseline-Einträge reduziert.
- Restrisiko: Die feste Reihenfolge der Regeln ist fachlich relevant und kann bei späteren Erweiterungen versehentlich verändert werden. Maßnahme: Reihenfolge in der Orchestrierung sichtbar halten und jede neue Regel mit kombinatorischen Characterization-Tests gegen benachbarte Regeln absichern.
- Restrisiko: Ein Zeitfenster ohne explizite `currentTime` verwendet weiterhin die aktuelle UTC-Uhrzeit. Maßnahme: Vertrag unverändert lassen und Tests sowie Diagnosepfade mit expliziter Referenzzeit ausführen.
- Restrisiko: Force-Deny liefert im bestehenden Vertrag keine Permission-Provenance. Maßnahme: Ist-Verhalten explizit testen; eine fachliche Erweiterung nur als separaten IAM-Vertragschange durchführen.

### Fortschreibung 2026-08: gemeinsame Editor-Primitiven

- Restrisiko: Die MapLibre-Runtime-Loader bleiben dreifach bundlelokal. Maßnahme: bewusst beibehalten, solange eine Konsolidierung die Map-Dependency in `studio-ui-react` ziehen würde; die eigentliche Lifecycle-Logik ist bereits gemeinsam.
- Restrisiko: Der Media-Reference-Controller abstrahiert keine fachliche Navigation. Maßnahme: Navigation bleibt als expliziter Consumer-Callback und wird besonders für bereits angelegte News- und Project-Inhalte getestet.
- Risiko: Ein breiter SDK-Import könnte eine zyklische Ownership erzeugen. Maßnahme: `workspace:*` ausschließlich für die browserfähigen Subpaths `@sva/plugin-sdk/content-media` und `@sva/plugin-sdk/temporal`; ESLint verbietet Root- und alle übrigen SDK-Subpath-Imports in `studio-ui-react`.

#### Abgebaut: monolithischer Events-Inhaltseditor

- Die kritische Root-Komponente ist auf explizite plugininterne Section-Owner reduziert; der ersetzte Inline-Code und seine parallelen Callback-Owner wurden vollständig entfernt. Die produktive Bilanz ist mit netto −6 Zeilen negativ; alle neuen Dateien und Funktionen unterschreiten die verbindlichen Größenlimits, sodass der Change keine zusätzliche strukturelle Ownership hinterlässt.
- Die Komplexität der Root-Funktion sank von 41/57 zyklomatisch/kognitiv und 809 Funktionszeilen auf 1/1 und 14 Funktionszeilen. Characterization-Tests bewahren dabei die bestehenden Formular-, Medien-, Map-, Validierungs- und Submit-Verträge.
- Restrisiko: `EventsDetailPage` besitzt weiterhin den äußeren manuellen Validierungs- und Persistenz-Lifecycle. Dessen mögliche Resolver- oder HTTP-Test-Migration ist ein eigener fachlicher Change und darf nicht mit einer erneuten UI-Gesamtabstraktion vermischt werden.
- Verbleibende Schuld: Große Editor-Controller anderer Plugins sind durch diesen Events-spezifischen Schnitt nicht automatisch bereinigt. Weitere Migrationen müssen dieselbe Löschbilanz, nachgewiesene Mehrfachnutzung und pluginnahe Fachlogik einhalten.

### Fortschreibung 2026-09: SSF-Runtime-Konfiguration

- Risiko: Eine gemeinsame Plugin-Datenbank könnte Tenantdaten vermischen.
  Maßnahme: erzwungene RLS, getrennte Rollen, transaktionslokaler Tenantkontext,
  zusätzliche SQL-Prädikate und echte Zwei-Tenant-Negativtests.
- Restrisiko: Studio, SSF und Plugin-Datenbank sind im V1-Verfügbarkeitsmodell
  gekoppelt. Maßnahme: bewusst kein persistenter Fallback; technische Ausfälle
  werden eindeutig als nicht verfügbare Runtime-Konfiguration gemeldet.
- Integrationsschuld: Der Plugin-Plattformvertrag unterstützt den fest
  definierten technischen Service-Zugriff und bindet den Tenant erst nach
  erfolgreicher Authentisierung. Vor produktiver Pfadfreigabe fehlen weiterhin
  die Deployment-Provider und die verifizierte SSF-IAM-Projektionsrevision.
  Bis dahin bleibt das Feature standardmäßig deaktiviert und fail-closed.

### Fortschreibung 2026-09: Administrative Keycloak-Rollen

- Risiko: Keycloak- und Studio-Zustand können bei Timeout kurzfristig
  auseinanderliegen. Maßnahme: kausaler Re-Read, idempotente Deltas und
  expliziter Reconciliation-Konflikt statt Erfolg auf Verdacht.
- Risiko: Externe Rollen könnten versehentlich Studio-Rechte verleihen.
  Maßnahme: getrennte Verträge und ausschließlich lokale Permission-Auflösung.
- Betriebsrisiko: Neue reservierte Keycloak- oder Plattformrollen benötigen
  eine Ergänzung der zentralen Schutzpolicy und ihrer Tabellentests.

### Fortschreibung 2026-09: Tenant-IAM-Doctor und Serviceidentitäten

- Risiko: Keycloak kann eine nicht sichtbare Ressource wie eine fehlende
  Ressource erscheinen lassen. Maßnahme: negative Existenzaussagen nur bei
  belastbarer Lesesicht; mehrdeutige Antworten bleiben `unknown`.
- Risiko: Der Entzug von `manage-clients` deckt einen bislang verdeckten
  Tenant-IAM-Schreibpfad auf. Maßnahme: `view-clients` zuerst ergänzen,
  Tenant-IAM-Smokes auf Staging ausführen und Clientmutationen ausschließlich
  dem Provisioner zuordnen.
- Restrisiko: Bereits ausgestellte Service-Tokens können alte Rollen bis zu
  ihrem Ablauf tragen. Maßnahme: Rollenänderung erst mit neu bezogenem Token
  bewerten und den negativen Mutationsnachweis nach Token-Erneuerung führen.

### Fortschreibung 2026-09: Kasseler Ingress-Automatisierung

- Das Verfahren ist bewusst an `dialog.kassel.de`, die vorhandene
  Standalone-Topologie und TLS-ALPN gebunden. Eine Übertragung auf reguläre
  Studio-Umgebungen benötigt einen eigenen Infrastrukturvertrag.
- Ein Ausfall von Keycloak, ACME, Traefik oder Plugin-Worker kann die Anlage bis
  zur Deadline verzögern. Lease, persistente Wake-ups und terminales `failed`
  verhindern einen fälschlich fertigen Tenant, ersetzen aber kein externes
  Betriebsmonitoring.
- Der credentialgebundene Browserpfad bleibt ein geschütztes Enablement-Gate und
  ist nicht Teil der automatischen Create-Credentials.

### Fortschreibung 2026-09: Tenant-Readiness und manuelle Aktivierung

- Legacy-Keycloak-Artefakte ohne eindeutige Ownership-Marker bleiben manuelle
  Konflikte. Eine automatische Übernahme nur anhand des Namens ist untersagt.
- Für Worker und Callbacks gibt es nicht in jedem Prozess einen belastbaren
  Heartbeat. Der Vertrag projiziert dies als `unknown`; der dauerhafte Auftrag
  und Recovery-Pfad begrenzen das Ausfallrisiko.
- Die manuelle Aktivierung verlängert den operativen Ablauf bewusst. Dafür
  verhindert sie, dass ein Worker, Retry oder veralteter Readback produktiven
  Tenant-Verkehr freigibt.
- Die Bestätigung schützt die Entscheidung, ersetzt aber keine aktuelle
  serverseitige Readiness-Prüfung unmittelbar vor dem Statuswechsel.

### Distributionsdrift

Ein versehentlich übernommener allgemeiner Plugin-Glob oder Seiten-Import kann eine ausgeschlossene Fähigkeit erneut in ein Image ziehen. Profilierte Eingabemodule und Seiten-Bindings begrenzen die Importkante. Ein Buildzeit-Nachweis ordnet alle finalen Browser- und Server-JavaScript-Dateien ihren Plugin-Quellmodulen und finalen Hashes zu; die Image-Verifikation hasht die Dateien im Container erneut und verwirft unbekannte Dateien, geänderte Bytes oder ausgeschlossene Quellen. Für manuelle Custom-Builds bindet ein OCI-Fingerabdruck zusätzlich die normalisierte Plugin-Menge an Manifest und Chunk-Provenienz. Das Zusatzimage wird im Build veröffentlicht; erst die anschließende eigene Image-Verifikation gibt seinen Digest als geprüftes Artefakt frei und bleibt außerhalb der automatischen Dev-Promotion; die Kassel-Instanz benötigt weiterhin einen separat geprüften Digest-Rollout.

## Aktivierung des ClamAV-Scan-Gates

- Das Scan-Gate ist standardmäßig aus; eine vorhandene Codeanbindung belegt keinen produktiven Schutz. Vor Aktivierung sind Bucket-Policy/ACL, direkte anonyme Zugriffe, geladene Signaturen und Diagnose im Zielbetrieb zu prüfen. Anbindungen ohne den erforderlichen privaten Bucket oder ohne unterstützte ACL-/Policy-Auskunft bleiben gesperrt.
- FreshClam- oder Scanner-Ausfall kann neue Medienfreigaben verhindern. Nach 24 Stunden ohne bestätigte Aktualität wird gewarnt, nach 72 Stunden gesperrt; vorhandene Medien bleiben nutzbar. Containerupdates und Fehlalarme bleiben Betriebsaufgaben.
- Neue Bucket-Registrierungen sind im Scanbetrieb zunächst gesperrt. Ein späterer gescannter Import und eine automatische Bestandsprüfung gehören zu einem gesondert begründeten Bedarf.
- Direkte öffentliche Ausgaben entstehen erst nach Scan und Inhaltsvalidierung, die S3-Schreibvorgänge und Datenbankfinalisierung sind jedoch keine verteilte Transaktion. Claim-isolierte Keys und bestehende Bereinigung begrenzen Fehlerfolgen; nie gebuchte Bytes werden nicht von der Quote abgezogen.

## Gutscheine: destruktiver Provider-Vertrag

Der Mainserver ersetzt bei Ortsupdates Gutscheine und Kontingente und entfernt Einlösungen. Der Nutzer akzeptiert diesen Reset derzeit nach Bestätigung. Öffentliche Filter für Kategorien und Ankündigungen sowie nicht atomare externe Konkurrenz erzwingen konservative Write-Grenzen. Idempotenzdaten sind auf 24 Stunden begrenzt; überschreibt eine spätere Mutation die Operationsmarkierung, kann ein älterer unklarer Save nicht sicher bestätigt werden. Eine Änderung des Providers ist separat als Mainserver #445 / SVA-1778 erfasst. Siehe [Gutscheinreferenz](../reference/vouchers.md).

## Offene Browser- und Edge-Abnahme der Script-CSP

Die lokale Härtung ergänzt Header und eine Script-Policy im Report-Only-Modus. Produktive Edge-Header und die vollständigen Login-/Logout-/Silent-SSO-, Karten-, Medien-, Download- und Embed-Flows sind damit noch nicht abgenommen. Vor Enforcement müssen konkrete Zielhosts lesend freigegeben, App-/Edge-Ownership geklärt und dieselben Policies am ausgelieferten Build geprüft werden. Report-Only schließt F06 des historischen OWASP-Reviews (`docs/reports/2026-11-08-owasp-cheat-sheet-review.md`) nicht. Weitere, dort nicht ausgewählte Map-Limiter und GitHub-Action-Pinning bleiben außerhalb dieses Changes.

## Verlust der Organisationsschlüsseldatei

Geht die zu einer historischen Version gehörige Datei verloren, kann das Studio deren Inhaltsschlüssel nicht für eine weitere Person umschlüsseln. Bestehende persönliche Zugänge bleiben nutzbar. Betreiber prüfen Dateiverwahrung und Lesbarkeit der exportierten Sicherung. Der Betreiber muss den zur Keycloak-Version passenden Assurance-Mapper bereitstellen und den Mandantenclient abgleichen. Ein fehlender Mapper oder eine von der Quellsitzung abweichende Assurance sperrt den Verwaltungsvorgang.

## Statische Seiten

Der HTML-Vertrag des Mainservers bietet keine verwendete atomare Revisionsprüfung. Eine Fremdänderung zwischen Fresh Read und Mutation bleibt möglich. Die Entscheidung setzt den üblichen Betrieb mit einer redaktionell verantwortlichen Person voraus. [Fachreferenz](../reference/static-pages.md)
