## ADDED Requirements

### Requirement: Manueller Admin-Struktur-Bootstrap legt die geschützte Rolle vor Modul-Grants an

Das System SHALL im manuellen Admin-Struktur-Bootstrap die geschützte Rolle `system_admin` samt Core-Permissions synchronisieren, bevor Module zugeordnet und Modul-IAM-Grants geschrieben werden. Der Rollback neu zugeordneter Module bei Fehlern im Modulschritt sowie das Audit-Ereignis `instance_admin_bootstrapped` ausschließlich bei Erfolg MUST dabei erhalten bleiben.

#### Scenario: Mandant ohne vorhandene `system_admin`-Rollen-Zeile

- **GIVEN** für eine Instanz existiert noch keine lokale Rolle `system_admin`
- **WHEN** ein Studio-Admin die Admin-Struktur mit ausgewählten Modulen initialisiert
- **THEN** legt das System zuerst die Rolle `system_admin` mit Core-Permissions an
- **AND** erhält `system_admin` anschließend die Modul-Grants der zugeordneten Module
- **AND** protokolliert das System `instance_admin_bootstrapped` mit dem zusammengeführten Reconcile-Ergebnis aus Core- und Modul-Sync

#### Scenario: Rollen-Upsert schlägt fehl

- **WHEN** die Synchronisierung der Rolle `system_admin` im manuellen Admin-Struktur-Bootstrap fehlschlägt
- **THEN** ordnet das System in diesem Lauf keine weiteren Module zu und schreibt keine Modul-Grants
- **AND** bleiben bereits vor dem Lauf zugeordnete Module unverändert bestehen
- **AND** protokolliert es kein Ereignis `instance_admin_bootstrapped`
