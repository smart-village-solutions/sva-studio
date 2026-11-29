# Aktive Implementierungspläne

Dieser Ordner enthält ausschließlich aktive Pläne. Abgeschlossene (`DONE`) und
abgewiesene (`REJECTED`) Pläne werden unter [`archive/`](./archive/README.md)
aufbewahrt. Plan-IDs bleiben monoton und werden nach der Archivierung nicht neu
vergeben.

## Ausführungsreihenfolge und Status

| Plan | Titel | Priorität | Status | Offen |
| --- | --- | --- | --- | --- |
| [036](./036-cut-over-and-delete-legacy-ci-orchestration.md) | CI-Cutover nachweisen | P1 | IN PROGRESS | Zehn PR-Läufe nach der Scope-Job-Korrektur auswerten. Zielmedian für Unit und Coverage höchstens 438 Sekunden. |

Statuswerte: `TODO`, `IN PROGRESS`, `BLOCKED`. Terminale Statuswerte `DONE` und
`REJECTED` werden zusammen mit der jeweiligen Plandatei archiviert.

Der Cutover ist gemergt. Den Stand der Messung und die anschließende
Archivierung hält [das OpenSpec](../openspec/changes/refactor-ci-gate-orchestration/tasks.md) fest.
Die [Shadow-Abnahme](./archive/035-shadow-consolidated-ci-gates.md) liegt im Archiv.

Die [Implementierung der Mainserver-Credential-Readiness](./archive/038-enforce-mainserver-credential-readiness.md)
ist gemergt. Der [Rollout-Nachweis](../openspec/changes/verify-mainserver-credential-readiness-rollout/tasks.md)
bleibt separat offen.

## Archivierungsregel

Bei der Reconciliation gilt:

1. `DONE` und `REJECTED` nach `plans/archive/` verschieben.
2. Den terminalen Status in der archivierten Plandatei sichtbar halten.
3. Den Eintrag aus diesem aktiven Index entfernen und im Archivindex erhalten.
4. `BLOCKED` und `IN PROGRESS` bleiben bis zur Entscheidung im aktiven Ordner.
