# Change: Rollenfolge im manuellen Admin-Struktur-Bootstrap härten

## Why

Beim Review von #1368 wurde sichtbar, dass `bootstrapAdminStructure` die Modul-IAM-Synchronisierung vor dem Upsert der geschützten Rolle `system_admin` ausführt. Modul-Grants werden über den Rollenschlüssel aufgelöst (`INSERT … SELECT FROM iam.roles`). Fehlt für einen Mandanten die Rollen-Zeile noch, werden die Modul-Grants für `system_admin` still übersprungen und auch durch den anschließenden Core-Upsert nicht nachgetragen. #1368 hat diese Reihenfolge im Create-/Retry-Pfad und im IAM-Baseline-Seed bereits korrigiert; der manuelle Strukturpfad ist davon getrennt (#1369).

## What Changes

- `bootstrapAdminStructure` synchronisiert die geschützte Rolle `system_admin` samt Core-Permissions vor Modulzuordnung und Modul-IAM-Synchronisierung
- Rollback der in diesem Lauf neu zugeordneten Module bei Fehlern in Modul-IAM-Sync oder Lifecycle-Intents bleibt unverändert
- Das Audit-Ereignis `instance_admin_bootstrapped` entsteht weiterhin nur bei Erfolg und enthält weiterhin das zusammengeführte Reconcile-Ergebnis aus Modul- und Core-Sync
- fokussierter Regressionstest für einen Mandanten ohne vorhandene Rollen-Zeile

## Impact

- Affected specs: `instance-provisioning`
- Affected code: `packages/instance-registry/src/service-module-mutations-sync.ts`, `packages/instance-registry/src/service.test.ts`
- Affected arc42 sections: keine; die Laufzeitsicht beschreibt die Reihenfolge innerhalb des Bootstrap-Handlers nicht
- Database impact: keine Schema- oder Datenmigration
- Rollout impact: keiner
