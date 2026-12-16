## 1. Umsetzung

- [x] 1.1 Regressionstest für einen Mandanten ohne `system_admin`-Rollen-Zeile ergänzen, der die übersprungenen Modul-Grants der bisherigen Reihenfolge nachweist
- [x] 1.2 `syncProtectedSystemAdminPermissions` in `createBootstrapAdminStructureHandler` vor `assignBootstrapModulesAndSyncIam` ausführen
- [x] 1.3 Bestehende Bootstrap-Tests auf die neue Reihenfolge anpassen; Rollback- und Audit-Erwartungen beibehalten
- [x] 1.4 `instance-registry:test:unit`, `test:types` und `lint` sowie Complexity- und File-Placement-Gate ausführen
- [x] 1.5 `openspec validate harden-bootstrap-structure-role-order --strict` ausführen
