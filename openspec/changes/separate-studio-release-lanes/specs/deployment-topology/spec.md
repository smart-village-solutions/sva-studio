## MODIFIED Requirements

### Requirement: Minimaler Betriebsvertrag für stateful Swarm-Services

Das System SHALL stateful Services, Secrets, Configs, Migrationen, Bootstrap und Rollback im Swarm-Referenzprofil so betreiben und dokumentieren, dass temporäre Jobs vom Live-Stack isoliert, nachvollziehbar und sicher bereinigt bleiben.

#### Scenario: Klassifizierung von Secrets und Configs

- **WHEN** ein Team die Runtime-Konfiguration des Swarm-Stacks dokumentiert
- **THEN** trennt die Dokumentation sensitive Secrets von nicht sensitiven Configs
- **AND** hält fest, dass sensitive Werte nicht in allgemeinen Stack-Variablen oder Stack-Dateien abgelegt werden
- **AND** stellt eine verbindliche Klassifizierungstabelle bereit, die jede Runtime-Variable als Secret oder Config einordnet

#### Scenario: Persistenz und Placement für stateful Services

- **WHEN** das Zielbild für Postgres und Redis beschrieben wird
- **THEN** benennt die Dokumentation persistente Volumes und Placement-Annahmen für stateful Services
- **AND** beschreibt einen Restore-Pfad für diese Services

#### Scenario: Kompatibles Rollback-Fenster

- **WHEN** ein Team Rollout und Rollback des Swarm-Stacks dokumentiert
- **THEN** beschreibt die Dokumentation ein kompatibles Rollback-Fenster für App- und Schema-Änderungen
- **AND** grenzt destruktive oder nicht rückwärtskompatible Migrationen aus diesem Change aus

#### Scenario: Temp-Job-Stack verändert den Live-Stack nicht

- **WHEN** `migrate` oder `bootstrap` für `studio` in einem temporären Job-Stack ausgeführt werden
- **THEN** enthält der temporäre Stack keinen `app`-Service
- **AND** reconciled der Job-Lauf nicht den Live-Stack mit `app`, `postgres` oder `redis`
- **AND** nutzt der Job-Stack nur das aus der Live-Service-Spec ermittelte vorhandene interne Overlay-Netz

#### Scenario: Recovery-Pfad für Netzwerk- oder Ingress-Drift ist dokumentiert

- **WHEN** ein Live-Rollout zu einem Zustand `app 1/1`, aber externem `502` oder fehlendem Ingress-Netz führt
- **THEN** beschreibt die Betriebsdokumentation einen kanonischen Recovery-Pfad aus Diagnose, gezieltem App-Reconcile und nachgelagerter Verifikation
- **AND** behandelt sie direkte Portainer-API-Eingriffe nur als Incident-Recovery und nicht als Standardpfad

#### Scenario: Staging-One-shot-Jobs sind isoliert und nachweisbar

- **WHEN** ein Staging-`Promote` Migration oder Bootstrap im Modus `run` ausführt
- **THEN** startet jeder Job in einem eindeutigen temporären Stack gegen ausschließlich das aus der Live-Service-Spec ermittelte interne Overlay-Netz und den Datenbankhost des Zielstacks
- **AND** enthalten die Job-Dokumente keinen `app`-, `postgres`- oder `redis`-Service
- **AND** erfasst der Workflow Task-ID, Terminalzustand, Exit-Code und redigierte Diagnose vor dem Cleanup
- **AND** entfernt er temporäre Stacks und lokale Secret-Dateien auch im Fehlerpfad

#### Scenario: Fehlerhafte One-shot-Phase stoppt den Live-Deploy

- **WHEN** ein One-shot-Job keinen lesbaren Task liefert, timeoutet, nicht-terminal bleibt, mit Exit-Code ungleich null endet oder eine Postcondition verletzt
- **THEN** beendet der Workflow den Lauf fail-closed vor dem App-Deploy
- **AND** dokumentiert er den Cleanup- und Recovery-Status ohne Secrets oder personenbezogene Daten

#### Scenario: Dev-Push hält Dev mit bedarfsgesteuerten Jobs aktuell

- **WHEN** ein Merge einen Push nach `dev` auslöst und `Promote` für `dev` im Modus `auto` startet
- **THEN** klassifiziert der Workflow Migration und Bootstrap anhand des konkreten Commit-Diffs unabhängig
- **AND** markiert er Änderungen an Anwendungslogik nicht allein wegen ihres Package-Pfads als migrationsrelevant, sondern nur bei konkreten Migrationsartefakten oder Änderungen am Datenbank- beziehungsweise Deploy-Vertrag
- **AND** führt er jeden erforderlichen One-shot-Job vor dem App-Deploy aus
- **AND** überspringt er nicht erforderliche Jobs
- **AND** aktualisiert er den Dev-App-Stack nur, wenn alle erforderlichen Jobs und der Build erfolgreich sind

### Requirement: Mutationen laufen in einem deterministischen Operator-Kontext

Das System SHALL mutierende Remote-Operationen in einem deterministischen, umgebungsgebundenen Kontext ausführen, ohne einen wirkungslosen Wartungsfenster-Verweis als Pflichtfeld zu verwenden.

#### Scenario: Staging-Run verwendet die Environment-Freigabe ohne Wartungsfenster

- **WHEN** `Promote` für `staging` mit `migration_mode=run` oder `bootstrap_mode=run` ausgeführt wird
- **THEN** ist das GitHub-Environment `staging` freigegeben
- **AND** dürfen die benötigten mutierenden Credentials nur aus diesem Environment bezogen werden
- **AND** benötigt der Lauf keinen Wartungsfenster-Verweis

#### Scenario: Production-Run verifiziert den freigegebenen Kandidaten

- **WHEN** `Promote` für `prod` mit `migration_mode=run` oder `bootstrap_mode=run` aufgerufen wird
- **THEN** verwendet der Workflow dieselbe Reihenfolge und dieselben gehärteten One-shot-Executors wie Staging
- **AND** erfordert er vor der Mutation einen gültigen Production-Kandidatennachweis für exakt diesen Digest und ein erfolgreiches Backup
- **AND** benötigt der Lauf keinen Wartungsfenster-Verweis
- **AND** blockiert er den App-Deploy bei Backup-, One-shot-, Postcondition- oder Verify-Fehlern
- **AND** bleibt der vorhandene Production-App-only-Deploy mit unveränderlichem Digest unverändert verfügbar

#### Scenario: Automatischer Modus bleibt auf Dev begrenzt

- **WHEN** `Promote` für `staging` oder `prod` mit `migration_mode=auto` oder `bootstrap_mode=auto` aufgerufen wird
- **THEN** blockiert das Gate den Lauf vor jeder Mutation
- **AND** bleiben für diese Umgebungen nur die expliziten Modi `assert-none` und `run` gemäß ihren jeweiligen Freigaberegeln zulässig

### Requirement: Kanonischer Studio-Rollout-Pfad

Das System SHALL den kanonischen Rollout über GitHub Actions `Build`, `App E2E` und `Promote` betreiben. Geschützte Workflow-Controller SHALL Herkunft, Zielumgebung, Commit, Prüfläufe und Image-Digest binden.

#### Scenario: Nur Dev wird automatisch aktualisiert

- **WHEN** ein Push auf `dev` ein verifiziertes Dev-Image erzeugt
- **THEN** startet der Build ausschließlich den Dev-Promote mit automatischer Migrations- und Bootstrap-Klassifizierung
- **AND** ein Push auf `main` oder `staging` löst keine automatische Zielmutation aus

#### Scenario: Staging-Stand wird manuell ausgewählt

- **WHEN** eine berechtigte Person einen konkreten Kandidaten über den geschützten Branch `staging` auswählt und den Staging-Promote anstößt
- **THEN** akzeptiert der Workflow ausschließlich zulässige Herkunft und Evidenz für dessen SHA und Digest
- **AND** führt er die bestehenden Staging-Preflights, Backup- und Zustandsprüfungen durch

#### Scenario: Betrieb verwendet den kanonischen Workflow

- **WHEN** ein Studio-Stand regulär ausgerollt wird
- **THEN** läuft die Mutation über `Promote`
- **AND** bleiben lokale Operator-Einstiege auf read-only Diagnose und dokumentierte Incident-Recovery begrenzt

### Requirement: Standard und Recovery bleiben Modi desselben Promote-Workflows

Das System SHALL reguläre Rollouts und degradierte Production-Ausgangszustände innerhalb desselben kanonischen `Promote`-Workflows als `standard` beziehungsweise `recovery` behandeln. Dev und Staging SHALL ausschließlich `standard` verwenden.

#### Scenario: Standard-Promote trifft degradierte Production

- **WHEN** `promote_mode=standard` gewählt ist und die bestehende Production vor der Mutation nicht HTTP 200 von `health/ready` liefert
- **THEN** stoppt der Promote vor der ersten Zielmutation mit `PROMOTE_READINESS_NOT_READY`
- **AND** verweist auf den kontrollierten Recovery-Modus

#### Scenario: Production-Recovery wird ausdrücklich freigegeben

- **WHEN** `promote_mode=recovery` für Production mit nicht leerem Grund und geschützter Environment-Freigabe gestartet wird
- **THEN** darf ausschließlich der initiale Readiness-Ausgangszustand degradiert sein
- **AND** bleiben Imagevertrag, Config-Revision, Backup, Production-Kandidatennachweis, Migration-/Bootstrap-Gates, finale Readiness, Release-Tenant-Smoke und Digest-Prüfung unverändert blockierend
- **AND** erzwingt der Workflow den Production-Kandidatennachweis auch bei gleichem Ziel- und Live-Digest

#### Scenario: Recovery ist außerhalb von Production oder ohne Grund angefordert

- **WHEN** `promote_mode=recovery` für Dev oder Staging oder ohne nicht leeren dokumentierten Grund gestartet wird
- **THEN** stoppt der Workflow vor jeder Zielmutation mit einem stabilen `PROMOTE_`-Fehlercode

### Requirement: Production verlangt Nachweise für genau den freigegebenen Image-Digest

Das System SHALL bei jedem Production-Promote gültige, explizite Production-Freigabe und erfolgreiche Pflichtnachweise für exakt den Production-Zieldigest verlangen. Für selektive Releases und direkte Hotfixes SHALL ein eigener vertrauenswürdiger Kandidatennachweis die bisher zwingende mutierende Staging-Evidenz desselben Images ersetzen. Build-Verifikation und vollständiges App-E2E SHALL für jeden Production-Kandidaten verpflichtend sein. Soweit fachliche Staging-Abnahme erforderlich ist, SHALL sie getrennt von den technischen Prüfungen des Release-Kandidaten erfasst werden.

#### Scenario: B geht live, während Staging auf A+B+C bleibt

- **GIVEN** der Feature-PR für B dokumentiert prüfende Person, Anwendungsfall, Ergebnis und den fachlich geprüften Staging-Stand
- **AND** ein kurzlebiger Release-Branch enthält die verifizierte Live-Basis, B und ausschließlich ausdrücklich freigegebene Abhängigkeiten
- **WHEN** der reguläre Production-Kandidat über `main` freigegeben wird
- **THEN** validiert der Workflow die fachliche Zuordnung von B, den freigegebenen vollständigen Diff, Build-Verifikation, App-E2E und die der Risikoklasse entsprechenden Pflichtchecks für genau den Kandidaten
- **AND** rollt er ausschließlich dessen Digest nach Production aus
- **AND** darf das gemeinsame Staging auf A+B+C bleiben

#### Scenario: Fachlich sichtbare Änderung wird für ein reguläres Release abgenommen

- **WHEN** ein reguläres Release eine fachlich sichtbare Änderung enthält
- **THEN** verweist der Production-Kandidat auf den Abnahmenachweis im jeweiligen Feature-PR
- **AND** darf die umsetzende Person die Änderung fachlich abnehmen, wenn sie den Anwendungsfall beurteilen kann
- **AND** enthält der Feature-PR das Ergebnis einer vereinbarten Kundenabnahme
- **AND** wird der vom neuen fachlichen Verhalten betroffene Teil erneut abgenommen, wenn sich die Änderung seit der Abnahme entsprechend verändert hat

#### Scenario: Rein technische Änderung verwendet technische Nachweise

- **WHEN** ein regulärer Production-Kandidat ausschließlich rein technische Änderungen enthält
- **THEN** genügen die verpflichtenden technischen Nachweise

#### Scenario: Diff erfordert zusätzliche Prüfungen

- **WHEN** der vollständige Diff zum Live-Stand bei regulärem Release oder Hotfix zusätzliche Prüfungen erfordert
- **THEN** blockiert die Production-Freigabe bis zum Erfolg der zutreffenden Zusatzprüfungen

#### Scenario: Berechtigte Person gibt den eigenen Rollout bewusst frei

- **WHEN** die berechtigte auslösende Person bei grünen Pflichtchecks ihren Production-Kandidaten freigibt
- **THEN** bindet die Workflow-Freigabe Person, Ziel, Live-Basis, Quell-SHA, Digest und Prüfläufe
- **AND** benötigt der Workflow keine zweite Freigabe für diese Zielmutation
- **AND** prüft er die Freigabe und die aktuelle Live-Basis im serialisierten Zielabschnitt vor jeder Mutation

#### Scenario: Freigabe, Herkunft oder Evidenz sind ungültig

- **WHEN** die Freigabe fehlt, sich die Live-Basis geändert hat, Pflichtnachweise fehlen oder die vertrauenswürdige Build-Herkunft Dev oder Staging-only ausweist
- **THEN** stoppt die Production-Promotion vor jeder Mutation mit einem strukturierten und handlungsorientierten Fehler

#### Scenario: Konvergenz-Retry verwendet bereits live laufenden Zieldigest

- **WHEN** ein vorheriger Versuch denselben freigegebenen Zieldigest bereits ausgerollt hat und die Ursache des Wiederholungsversuchs dokumentiert ist
- **THEN** darf der Retry unveränderte Kandidatenevidenz nach erneuter Prüfung der Live-Bindung verwenden

### Requirement: Das Swarm-Referenzprofil betreibt tenantbezogene Waste-Datenbanken als inventarisierte Persistenz

Das System SHALL dynamisch provisionierte tenantbezogene Waste-Datenbanken im PostgreSQL-Betriebsvertrag inventarisieren, sichern, überwachen und wiederherstellen können.

#### Scenario: Provisionierung verwendet vorhandene Laufzeitkomponenten

- **WHEN** die automatische Waste-Datenbankprovisionierung ausgerollt wird
- **THEN** führt die vorhandene Plugin-Operations-/Worker-Infrastruktur den Provisionierungsjob aus
- **AND** es entsteht kein neuer dauerhaft laufender Service, Container, Port oder separater Stack
- **AND** das vorhandene Deployment wird einmalig um das geschützte Provisionierer-Secret, die PostgreSQL-Rolle, erforderliche Migrationen und Backup-Discovery ergänzt

#### Scenario: Ein weiterer Tenant aktiviert Waste-Management

- **GIVEN** die Provisionierungsfunktion wurde vollständig ausgerollt
- **WHEN** `waste-management` einer weiteren Instanz zugewiesen wird
- **THEN** provisioniert das System deren Datenbank und tenantbezogene Secrets automatisch
- **AND** dafür ist keine Änderung am Swarm-Deployment und kein manuelles Anlegen eines Tenant-Secrets erforderlich

#### Scenario: Waste-Datenbank wird im vorhandenen PostgreSQL-Cluster provisioniert

- **WHEN** `waste-management` für eine Instanz provisioniert wird
- **THEN** legt der geschützte Provisionierer eine eigene Datenbank im dafür vorgesehenen PostgreSQL-Cluster an
- **AND** die normale Studio-App-Runtime erhält keine clusterweiten `CREATEDB`- oder `CREATEROLE`-Rechte
- **AND** tenantbezogene Runtime-Credentials werden als Secrets und nicht als allgemeine Stack-Config behandelt

#### Scenario: Backup inventarisiert dynamische Waste-Datenbanken

- **WHEN** der reguläre Sicherungslauf den PostgreSQL-Bestand verarbeitet
- **THEN** entdeckt er jede aktive oder erhaltene tenantbezogene Waste-Datenbank über einen kanonischen Inventarpfad
- **AND** ordnet die Sicherung eindeutig der Studio-Instanz und Datenbank zu
- **AND** gibt weder in Artefaktnamen noch in Logs Credentials aus

#### Scenario: Tenantbezogene Waste-Datenbank wird wiederhergestellt

- **WHEN** ein Operator eine Waste-Sicherung wiederherstellt oder eine Restore-Probe ausführt
- **THEN** prüft der Betriebsprozess Zielinstanz und Zieldatenbank vor schreibenden Operationen
- **AND** dokumentiert er Restore-Ergebnis, Schema-Version und redigierte Verifikation
- **AND** ein Restore darf nicht still in die Datenbank eines anderen Tenants schreiben

#### Scenario: Standard-Rollout bleibt unverändert

- **WHEN** Provisionierer, Migrationen oder Betriebswerkzeuge für tenantbezogene Waste-Datenbanken ausgerollt werden
- **THEN** erfolgt der reguläre Rollout weiterhin über den kanonischen GitHub-Actions-Ablauf mit den für das jeweilige Ziel geforderten Kandidatennachweisen
- **AND** direkte Portainer-, Docker- oder rohe `quantum-cli`-Mutationen werden dadurch nicht zum konkurrierenden Standardpfad

### Requirement: Staging-Promote benötigt erfolgreiche Kandidaten-E2E-Evidenz

Das System SHALL einen Staging-Promote vor jeder Remote-Mutation blockieren, bis für den exakten `change_head` ein terminal erfolgreicher zugelassener Kandidatenlauf und die unabhängige OCI-Revisionsprüfung desselben Image-Digests vorliegen.

#### Scenario: Passende E2E-Evidenz ist erfolgreich

- **GIVEN** der geschützte Workflow hat einen zugelassenen Kandidaten für Staging geprüft
- **WHEN** dessen exakt gebundener Source-SHA und Image-Digest für Staging ausgewählt werden
- **THEN** akzeptiert der Preflight die Evidenz für genau diesen Quellstand und prüft das OCI-Revisionslabel unabhängig

#### Scenario: Falscher Ausführungskontext oder unvollständiges Ergebnis

- **WHEN** die Evidenz nicht aus dem zugelassenen Kandidaten-Kontext stammt oder ausstehend, rot, abgebrochen, nicht auswertbar oder an einen anderen SHA gebunden ist
- **THEN** stoppt der Preflight vor Backup, Migration, Bootstrap und App-Deployment mit redigierter, handlungsorientierter Diagnose


## ADDED Requirements

### Requirement: Direkter Production-Hotfix ist separat nachweisbar

Das System SHALL einen direkten Production-Hotfix erlauben, wenn er auf der verifizierten Live-Basis beruht, die isolierten Pflichtprüfungen erfolgreich sind und eine berechtigte Person den gebundenen Digest bewusst freigibt.

#### Scenario: Gezielter Fix wird direkt ausgerollt und rückgeführt

- **GIVEN** der vollständige Diff zum verifizierten Production-Stand enthält die gezielte Korrektur
- **WHEN** der isolierte Prüflauf die Korrektur belegt und die Pflichtprüfungen einschließlich der vom Diff geforderten produktionsnahen DB-, Auth- oder Infrastrukturproben erfolgreich sind
- **THEN** rollt der geschützte Workflow den freigegebenen Digest direkt nach Production aus, ohne Dev und Staging hierfür mutieren zu müssen
- **AND** wird der tatsächlich ausgelieferte Fix in Dev, den Staging-Quellstand und offene Release-Kandidaten rückgeführt
- **AND** benötigen betroffene Release-Kandidaten neue Evidenz gegen die geänderte Live-Basis

## RENAMED Requirements

- FROM: `### Requirement: Production verlangt denselben erfolgreichen Staging-Image-Digest`
- TO: `### Requirement: Production verlangt Nachweise für genau den freigegebenen Image-Digest`
- FROM: `### Requirement: Staging-Promote benötigt erfolgreiche Main-E2E-Evidenz`
- TO: `### Requirement: Staging-Promote benötigt erfolgreiche Kandidaten-E2E-Evidenz`
