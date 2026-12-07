# Studio-Entwicklung und Production-Releases trennen

## Anlass und Ziel

Heute aktualisiert `main` automatisch Dev und liefert zugleich die regulären Release-Kandidaten. Eine spätere Promotion kann bereits integrierte, noch unveröffentlichte Änderungen mitschleppen. Der freizugebende Release-Umfang soll künftig vor dem Build feststehen. Dev soll unabhängig weiterlaufen, Staging soll mehrere Änderungen gleichzeitig zur Kundenabnahme zeigen können und Production soll gezielt eine einzelne Änderung oder einen dringenden Hotfix erhalten können.

Der Vorschlag betrifft Studio-Branches, Workflow-Trigger, Release-Nachweise, Wiederherstellung und Teameinführung. Die bestehenden Staging- und Production-Instanzen bleiben in Betrieb. Dev-App, Kassel-Standalone, Public-Waste-Releases und Änderungen am Anwendungsumfang liegen außerhalb des Vorhabens. Dieser PR enthält ausschließlich den Vorschlag und die Spezifikationsdeltas. Die Umsetzung beginnt nach der Begutachtung.

## Künftiger Ablauf

| Vorgang | Entscheidung durch Menschen | Aufgabe der Pipeline |
| --- | --- | --- |
| Entwicklung | Autor:innen eröffnen Feature-PRs gegen `dev`. Das normale Code-Review entscheidet über den Merge. | Ein erfolgreicher Build nach dem Merge aktualisiert ausschließlich Dev. |
| Staging-Auswahl | Eine berechtigte Person wählt einen konkreten Quellstand aus und koordiniert das Abnahmefenster. Fachliche Prüfer:innen dokumentieren die abgenommenen Änderungen und den gesehenen Stand. | Der geschützte `staging`-Branch hält die Auswahl fest. `Promote` stellt sie manuell nach den technischen Prüfungen bereit. |
| Production-Kandidat | Die berechtigte Person wählt fertige Änderungen samt geklärten Abhängigkeiten aus und prüft den vollständigen Diff zum live laufenden Stand. | Ein kurzlebiger Release-Branch liefert den Quellstand für genau ein unveränderliches Image. App-E2E prüft den exakten Commit. Artefakt- und risikobezogene Pflichtchecks prüfen den Kandidaten. |
| Production-Freigabe | Die Person, die den Rollout verantwortet, darf ihren eigenen Rollout bewusst freigeben. Sie sieht vorher Umfang, Live-Basis, Kandidaten-Digest und Ergebnisse. Das ist von der normalen Code-Review-Freigabe getrennt. | `main` hält den freigegebenen Kandidaten fest. `Promote` startet nur durch bewusste Freigabe und prüft Berechtigung, Evidenz, Live-Basis und Digest erneut vor der Zielmutation. |
| Dringender Hotfix | Eine berechtigte Person stimmt den Vorrang ab, prüft den engen Diff, gibt den Rollout nach grünen Pflichtchecks frei und veranlasst die Rückführung. | Der Build startet vom belegten Live-Stand. Nach isolierten Prüfungen geht der Digest direkt nach Production. Anschließend wird der ausgelieferte Fix in `dev`, den Staging-Quellstand und offene Release-Kandidaten übernommen. |

**Einzelauslieferung.** Wenn auf Staging A, B und C laufen und nur B live gehen soll, erhält ein eigener Kandidat den Live-Stand plus B und die dafür freigegebenen Abhängigkeiten. Die fachliche Abnahme verweist auf B und den in Staging geprüften Stand. Für den neuen Kandidaten gelten seine eigenen Pflichtprüfungen. Staging kann auf A+B+C bleiben. Ein Staging-only-Image bleibt auf Staging begrenzt. Sein Code kann durch bewusste Auswahl in einen neuen Release-Kandidaten gelangen. Schema, Daten und Konfiguration auf gemeinsamem Staging müssen den Wechsel zum nächsten geplanten Stand erlauben. Inkompatible Versuche brauchen isolierte Daten.

## Betroffene Stellen

| Bereich | Geplante Änderung |
| --- | --- |
| `Build` und `App E2E` | Automatisches Dev-Deployment auf `dev` umstellen. Kandidaten aus geschützten Controller-Workflows per SHA bauen und testen. Evidenz nach Herkunft, Ziel, Source-SHA, Run und Attempt unterscheiden. Registry-Aliasse und Parallelisierung auf gemeinsame Auswirkungen prüfen. |
| `Promote` und Release-Nachweise | Release-Freigabe und aktuellen Live-Baseline-Snapshot vor Mutation verifizieren. Für selektive Releases und direkte Hotfixes prüfen, dass der konkrete Digest alle Pflichtprüfungen erfüllt. Bestehende Gates für Backup, Migration, Bootstrap, Konfiguration, Rückweg und Live-Verifikation erhalten. Fehlende, rote, veraltete oder widersprüchliche Evidenz blockiert. |
| GitHub-Schutz und Berechtigungen | Branch- und Workflow-Schutz für `dev`, `staging` und `main` abstimmen. Zielgebundene Credentials und vertrauenswürdigen Controller beibehalten. Die bestätigte Selbstfreigabe für Berechtigte gegen die tatsächlichen GitHub-Environment-Regeln prüfen. Branch-Freigaben und Production-Ausführung protokolliert binden. |
| Backup, Restore und Betrieb | Restore, Backup-Agent-Rollout und Staging-/Production-Backup-Drills auf die neuen legitimen Live-Quellen prüfen. Die heutige Prüfung auf Abstammung von `origin/main` durch gleichwertige geprüfte Deployment-Herkunft ersetzen, wo die dokumentierte Live-Quelle kein Vorfahr von `main` ist. |
| Dokumentation und Team | Den kanonischen [Rollout-Leitfaden](../../../docs/guides/studio-rollout-process.md), [CONTRIBUTING](../../../CONTRIBUTING.md), die PR-Vorlage und die [arc42-Deployment-Sicht](../../../docs/architecture/07-deployment-view.md) zum Umstieg synchronisieren. Die [Entwicklungsvorgaben](../../../DEVELOPMENT_RULES.md) und `openspec/project.md` auf Annahmen zur Standard-PR-Basis prüfen. |

## Einführung im Team

1. **Vor der Umstellung:** Die umstellungsverantwortliche Person erfasst alle aktiven Entwickler:innen anhand des Teams und offener PRs. Im dafür vereinbarten Teamkanal kündigt sie Datum, neue PR-Basis `dev`, Vorgehen bei offenen PRs und einen Link zum Rollout-Leitfaden an. Dazu kommen die zwei Beispiele „Nur B geht live“ und „Direkter Hotfix“.
2. **Beim Umstieg:** Autor:innen entscheiden für offene Feature-PRs nach `main`, ob sie die Basis gezielt auf `dev` umstellen oder einen neuen PR eröffnen. Nach der Umstellung weist die PR-Vorlage auf `dev` hin. Ein Branch-/Pflichtcheck auf `main` soll versehentliche Feature-PRs mit einem konkreten Korrekturhinweis blockieren. Eine mögliche Umstellung des GitHub-Default-Branches wird erst nach Prüfung der Auswirkungen auf Dispatch, Schedules und Release-Controller entschieden.
3. **Nach dem Umstieg:** Das Team sieht einen verlinkten Dev-Lauf und eine exemplarische Einzelauslieferung. Die verantwortliche Person holt Rückmeldung ein und spricht Autor:innen mit noch offenen PRs gegen die alte Basis gezielt an. Neue Teammitglieder finden den Ablauf in `CONTRIBUTING` und im kanonischen Rollout-Leitfaden.

## Nachweise und Grenzen

- **Herkunft:** Dev- und Staging-only-Digests werden vor jeder Production-Mutation abgewiesen. Angabe einer anderen Rolle als Workflow-Input reicht nicht. Build, App-E2E und Image-Verifikation müssen aus dem zugelassenen Workflow-Kontext kommen. Kandidatencode darf die privilegierte Entscheidung und Freigabeprüfung nicht kontrollieren.
- **Nebenläufigkeit:** Eine zwischenzeitliche Änderung von Production invalidiert eine aus der alten Basis freigegebene Promotion. Der Live-Abgleich findet im serialisierten Zielabschnitt statt. Retries verwenden Evidenz nur bei nachweislich unverändertem Vertrag oder belegter Konvergenz desselben bereits ausgerollten Kandidaten.
- **Stateful-Betrieb:** Vor dem Umschalten muss jede neue Live-Quellart im vorgesehenen Restore- und Drill-Pfad funktionieren. Ein Staging-Image-Wechsel setzt Daten und Schema nicht zurück. Ein App-Rollback setzt keinen Datenbankzustand zurück.
- **Cutover:** Tatsächliche Live-Digests, Quell- und Config-Revisionen je Umgebung feststellen. Bereits in `main` integrierte, unveröffentlichte Arbeit beim Aufbau von `dev` erhalten. Branch- und Workflow-Schutz zunächst gegen die neue Evidenz prüfen, erst dann den Ausführungspfad umschalten. Keine doppelte automatische Zielmutation. Der Rückweg für Workflow/Branch-Regeln und für App/Config/Daten wird getrennt nachgewiesen.

Vor der Umsetzung zu klären sind das Format für den fachlichen Abnahmenachweis, der Katalog zusätzlicher Pflichtprüfungen für Datenbank-, Auth- und Infrastrukturänderungen sowie Teamkanal, Zeitpunkt und verantwortliche Person für den Cutover. Im vorhandenen Change `add-studio-release-and-hotfix-process` stehen noch Main-/Staging-Bindungen. Dessen überlappende Verträge vor der Umsetzung mit diesem Vorschlag abgleichen. Der aktuell geltende Rollout-Leitfaden bleibt bis zur angekündigten Umstellung die Bediengrundlage.
