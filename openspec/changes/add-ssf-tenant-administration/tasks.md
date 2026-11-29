[Tracking in GitHub Issue #2364](https://github.com/smart-village-solutions/sva-studio/issues/2364)

## 0. Übernommene Baseline

- [x] 0.1 Das mit PR #1246 eingeführte `@sva/plugin-ssf` und seine
      Aktivierungsrichtlinie `automatic` wiederverwenden; kein zweites Plugin
      oder paralleles Manifest anlegen
- [x] 0.2 Die vorhandene einzelne SSF-Plugin-Datenbank, den eigenen
      Migrationspfad sowie Migrator-, Root- und Tenant-Runtime-Principals als
      Ownership-Baseline übernehmen; keine zweite Datenbank einführen
- [x] 0.3 Transaktionsgebundenen Tenant-Kontext, erzwungene RLS,
      Repository-Prädikate und Zwei-Tenant-Integrationstests aus PR #1246 als
      Muster für alle neuen Tenant-Administrationstabellen übernehmen
- [x] 0.4 V1-Runtime-Vertrag, Produktdefaults, Resolver und Service-Token-Code
      bleiben im Runtime-Change; dieser Change erweitert sie nicht nebenläufig
- [x] 0.5 Als Voraussetzung für `add-ssf-iam-permission-projection` zuerst einen
      eigenständig prüfbaren Slice aus 1.3, 3.1 und 3.4 liefern: fester
      tenantlokaler SSF-Client-Vertrag, idempotente Provisionierung und
      Zwei-Tenant-/Drift-Nachweise; UI und Tenant-Grunddatensatz bleiben danach
      in diesem Change

## MVP-Priorität

Der erste nutzbare Stand umfasst die vorhandene Tenant-Konfiguration, den
tenantlokalen SSF-OIDC-Client und die automatische IAM-Projektion. Zusätzliche
Statusaktionen, Suspend-/Reactivate-Komfort, umfassende Betriebsdokumentation
und eine eigene SSF-Status-UI sind nachgelagert. Bis zur revisionsgleichen
Abnahme bleibt das produktive Enablement fail-closed.

## 1. SSF-Plugin und Verträge

- [ ] 1.1 Root- und Tenant-Contributions für Provisionierung, Lifecycle und
      Administration im bestehenden Plugin registrieren
- [ ] 1.2 Konkrete `ssf.*`-Actions, Audit-Events und Fehlercodes für diese
      Contributions definieren
- [x] 1.3 Zusätzliche Keycloak-Client-Anforderungen deklarativ festlegen; der
      erste Vertrag umfasst getrennte Studio- und SSF-Clients im selben
      Tenant-Realm sowie die zur IAM-Projektion erforderliche Audience und
      Aktivierungssteuerung

## 2. SSF-Plugin-Datenbank

- [x] 2.1 Die bestehende SSF-Datenbank um den Tenant-Grunddatensatz mit
      `instanceId`, Status und Revision erweitern
- [x] 2.2 Neue Tabellen in den vorhandenen Tenant-Kontext, die RLS-Policies und
      die bestehenden Root-/Tenant-Principals integrieren
- [x] 2.3 Den vorhandenen Sollschema-Snapshot und die Migrationen ausschließlich
      um die neuen Lifecycle-Objekte erweitern
- [x] 2.4 PostgreSQL-Integrationstests um Lifecycle-, Root-/Tenant-Negativ- und
      Migrationsfälle der neuen Objekte ergänzen

## 3. Keycloak und initialer Tenant-Admin

- [x] 3.1 Provisionierung um deklarierte Studio-/SSF-Clients und Audiences
      erweitern und den kanonischen SSF-Client für nachgelagerte
      Projektionsläufe auflösbar machen
- [x] 3.2 Initialen Tenant-Admin mit tenantlokalem `system_admin` integrieren
- [x] 3.3 Kopieren von Root-Benutzern und automatische E-Mail-Verknüpfung ausschließen
- [x] 3.4 Idempotenz-, Drift-, Secret- und Teilfehlertests für Realm und Clients ergänzen

## 4. Tenant-Lifecycle

- [ ] 4.1 SSF-Provision-, Reconcile-, Suspend-, Reactivate- und Readiness-Beiträge registrieren
- [ ] 4.2 Automatische Aktivierung, SSF-IAM-Basis und Tenant-Grunddatensatz orchestrieren
- [ ] 4.3 Teilzustände und Retry über die generische Plugin-Operations-Plattform abbilden
- [ ] 4.4 Suspendierung und Reaktivierung ohne Daten- oder Realm-Löschung implementieren

## 5. Admin-Oberflächen

- [ ] 5.1 SSF-Status und Aktionen in bestehendes Instanzdetail, Setup und Cockpit integrieren
- [ ] 5.2 Root-Funktionen ausschließlich für `instance_registry_admin` freigeben
- [ ] 5.3 Tenantlokale Nutzer-, Rollen- und Gruppenverwaltung unverändert wiederverwenden
- [ ] 5.4 UI-Tests für Root-/Tenant-Trennung, Readiness, Reparatur, Accessibility und i18n ergänzen

## 6. Betrieb und Sicherheit

- [ ] 6.1 Audit und PII-arme Korrelation über Realm-, IAM- und Plugin-Provisionierung implementieren
- [ ] 6.2 Deployment-, Secret-, Backup-, Restore- und Rollback-Verträge dokumentieren
- [ ] 6.3 Readiness für Keycloak, IAM und SSF-Datenbank getrennt nachweisen

## 7. Architektur und Abnahme

- [ ] 7.1 Betroffene arc42-Abschnitte und ADRs für Realm-/Client-Modell sowie Datenbank-Ownership aktualisieren
- [ ] 7.2 Zielbild auf den implementierten Tenant-Administrationsstand aktualisieren
- [ ] 7.3 Relevante Unit-, Type-, Server-Runtime-, Integrations-, E2E-, Security- und Migrations-Gates ausführen
- [ ] 7.4 Abnahme mit zwei Tenants, getrennten Realms, initialen Admins, Suspendierung und Reaktivierung dokumentieren
- [ ] 7.5 `openspec validate add-ssf-tenant-administration --strict`, Dokumentations- und Platzierungschecks ausführen

## Ergänzung Issue #1319: Provisionierung vor Login-Freigabe

- [x] Versionierten Browserclient-Vertrag mit expliziter HTTPS-Origin und bestehender Queue verbinden
- [x] Tenant-Grunddatensatz vor der Projektion provisionieren und Browserclaims benutzerbezogen verifizieren
- [x] Veraltetes `ready` erneut prüfen und denselben Readiness-Pfad für Directory und Runtime verwenden
- [x] Lokale Zwei-Tenant-, Teilfehler- und PostgreSQL-Wiederanlaufnachweise ergänzen
- [x] Leere konvergierte Projektionen nur aus dem Login-Verzeichnis filtern und Gast-Runtime erhalten
- [ ] Gemeinsamen echten Zwei-Realm-Login bis SSF-Gateway in Staging nachweisen und Digest dokumentieren
