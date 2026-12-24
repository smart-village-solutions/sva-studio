# Design: Rollenfolge im manuellen Admin-Struktur-Bootstrap härten

## Context

`createBootstrapAdminStructureHandler` ordnete bisher zuerst die ausgewählten Module zu, synchronisierte deren IAM-Verträge und legte erst danach in einem `try/finally` die geschützte Rolle `system_admin` an. Die Repository-Funktion für Modul-Grants schreibt Rollenrechte per `INSERT … SELECT` gegen `iam.roles`; ohne Rollen-Zeile entsteht kein Grant und kein Fehler.

Der Handler läuft über `createScopedRegistryMutationHandler` innerhalb einer instanzgebundenen Transaktion (`withInstanceTransaction`). Jeder geworfene Fehler führt dort zu `ROLLBACK`.

## Goals / Non-Goals

- Goals:
  - `system_admin` existiert vor jedem Modul-Grant im manuellen Strukturpfad
  - Rollback- und Audit-Semantik des Pfads bleiben erhalten
- Non-Goals:
  - keine Änderung an Create-/Retry-Pfad oder IAM-Baseline-Seed (bereits in #1368 umgesetzt)
  - keine Änderung an Repository-SQL oder Audit-Payload

## Umsetzungsentscheidungen

1. **2026-12-08 – Core-Rolle vor der Modulzuordnung statt nur vor dem Modul-IAM-Sync** (technische Vorgabe, Umsetzung): Der Core-Sync läuft vor `assignBootstrapModulesAndSyncIam`, nicht zwischen Zuordnung und Modul-IAM-Sync. So bleibt die Hilfsfunktion mit ihrem Rollback unverändert, und ein Fehler beim Rollen-Upsert hinterlässt keine neuen Modulzuordnungen. Dasselbe Muster nutzt `createSeedIamBaselineHandler` seit #1368.
2. **2026-12-08 – `try/finally`-Invalidierung entfällt** (technische Vorgabe, Umsetzung): Die bisherige Invalidierung mit Trigger `instance_module_assigned` im Fehlerfall existierte nur, weil Modulzuordnungen vor dem Rollen-Upsert persistiert sein konnten. Nach der Umstellung gibt es diesen Zustand nicht mehr; Fehler im Modulschritt werden wie bisher zurückgerollt und ohne Invalidierung propagiert. Permission-Snapshots werden nur noch nach Erfolg mit `instance_admin_bootstrapped` invalidiert.
3. **2026-12-08 – Ein Fehler beim Rollen-Upsert ordnet keine Module mehr zu** (Spec): Die Anforderung „Bootstrap-Aktion darf bereits erfolgreiche Modulzuordnung bei Folgefehlern erhalten“ ist als Kann-Regel formuliert. Durch die neue Reihenfolge gibt es im manuellen Strukturpfad keinen Rollenfehler mehr nach erfolgreicher Zuordnung. Produktiv wurde dieser Zustand ohnehin per Transaktions-`ROLLBACK` verworfen; das beobachtbare Verhalten ändert sich daher nicht. Die bestehende Anforderung bleibt unverändert gültig: Die UI übergibt Module, die zuvor über eigene `assignModule`-Requests persistiert wurden, und diese bleiben bei einem fehlgeschlagenen Bootstrap bestehen. Das neue Szenario „Rollen-Upsert schlägt fehl“ ist deshalb auf Zuordnungen „in diesem Lauf“ begrenzt.
4. **2026-12-08 – Der Regressionstest modelliert die SQL-Semantik** (technische Vorgabe, Umsetzung): Der Test simuliert, dass Modul-Grants für eine fehlende Rollen-Zeile übersprungen werden, und prüft die tatsächlich entstandenen `system_admin`-Modul-Grants statt nur die Aufrufreihenfolge.
