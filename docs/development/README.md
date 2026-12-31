# Entwicklung

## Bereichsvertrag

| Merkmal        | Festlegung                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Zweck          | Lokales Setup, Entwicklungsabläufe, Teststrategie, technische Qualitätsregeln und implementierungsnahe Verträge           |
| Zielgruppe     | Entwicklerinnen und Entwickler, technische Reviewer und Maintainer                                                        |
| Autorität      | Führend für die praktische Umsetzung; Architekturentscheidungen bleiben den arc42-Seiten und kanonischen ADRs vorbehalten |
| Ownership      | Das Team beziehungsweise Package, das den beschriebenen Entwicklungs- oder Testpfad besitzt                               |
| Pflege-Trigger | Änderungen an Toolchain, Workspace-Struktur, lokalen Laufzeitprofilen, Tests, Entwicklungs-APIs oder Qualitäts-Gates      |

Neue implementierungsnahe Dokumentation wird hier abgelegt. Betriebsanleitungen gehören nach [Betrieb](../operations/README.md), stabile Verträge nach [Referenz](../reference/README.md) und Prozessregeln nach [Governance](../governance/README.md).

## Einstieg und lokale Umgebung

- [Entwicklungs-Playbook](./playbook.md)
- [Runtime-Profile und Betriebsmodi](./runtime-profile-betrieb.md)
- [PostgreSQL-Setup](./postgres-setup.md)
- [Redis-Setup für lokale Entwicklung](./redis-setup.md)
- [Lokaler Dev-Auth-Modus](./lokaler-dev-auth-modus.md)
- [Monitoring-Stack](./monitoring-stack.md)
- [Observability Best Practices](./observability-best-practices.md)
- [App-E2E- und Integrationstests](./app-e2e-integration-testing.md)
- [Testing-Strategie](./testing-strategy.md)
- [Testing und Coverage](./testing-coverage.md)

## Server, IAM und Daten

- [IAM-Baseline-Seeding](./iam-baseline-seeding.md)
- [IAM-Schlüsselmanagement-Strategie](./iam-schluesselmanagement-strategie.md)
- [IAM-Server-Modularisierung](./iam-server-modularization.md)
- [Permission-Denial-Vertrag](./permission-denial-contract.md)
- [Plugin-Operations-Plattform](./plugin-operations-platform.md)
- [SVA-Mainserver-Runbook für Entwicklung](./runbook-sva-mainserver.md)
- [Server-Package-Runtime-Guards](./server-package-runtime-guards.md)
- [Studio-DB-Schema](./studio-db-schema.md)
- [SQL-Snapshot des Studio-DB-Schemas](./studio-db-schema-final.sql)
- [Waste-Management-Portierungsstrategie](./waste-management-portierungsstrategie.md)

## Studio-UI und Interaktionsverträge

### Studio-Patterns

Die Patterns beschreiben wiederkehrende Aufgaben und den Ablauf über mehrere Ansichten oder Zustände hinweg. Sie dienen als Gestaltungsleitlinien für Studio und seine Plugins.

Der [Flächenstandard](./studio-uebersichts-und-detailseiten-standard.md#flächen-und-ihre-aufgaben) beschreibt, welche Bereiche Übersichts-, Anlage- und Detailseiten brauchen und welche Aufgaben diese Bereiche übernehmen.

| Aufgabe                                                                           | Pattern                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Eine Übersicht oder einen Listenreiter aufbauen                                   | [Seitenkopf und Arbeitsfläche](./studio-uebersichts-und-detailseiten-standard.md#flächen-und-ihre-aufgaben) · [Tabpanel und Aktionsleiste](./studio-list-page-standard.md#tabpanel-als-eigenständiger-arbeitsbereich)                                       |
| Einen Detailreiter mit Eingaben gestalten                                         | [Detailreiter und fachliche Aktionsflächen](./studio-uebersichts-und-detailseiten-standard.md#detailreiter-tabpanels-und-fachliche-aktionsflächen)                                                                                                          |
| Einen Datensatz prüfen oder bearbeiten und zur Liste zurückkehren                 | [Vom Datensatz in der Liste zur Detailseite und zurück](./studio-uebersichts-und-detailseiten-standard.md#vom-datensatz-in-der-liste-zur-detailseite-und-zurück)                                                                                            |
| Eine Bearbeitung abschließen oder den gespeicherten Stand wiederherstellen        | [Änderungen speichern oder verwerfen](./studio-uebersichts-und-detailseiten-standard.md#änderungen-speichern-oder-verwerfen) · [Position der Speicheraktion](./studio-uebersichts-und-detailseiten-standard.md#primäraktion-auf-langen-bearbeitungsflächen) |
| Einen Inhalt prüfen und für die Ausgabe bereitstellen                             | [Vorschauen, freigeben und veröffentlichen](./studio-uebersichts-und-detailseiten-standard.md#vorschauen-freigeben-und-veröffentlichen)                                                                                                                     |
| Eine Liste eingrenzen und durch die Ergebnisse blättern                           | [Filtern und suchen](./studio-list-page-standard.md#filter-und-suche) · [Blättern](./studio-list-page-standard.md#pagination)                                                                                                                               |
| Mehrere Datensätze auswählen und gemeinsam bearbeiten                             | [Mehrere Datensätze bearbeiten](./studio-list-page-standard.md#mehrere-datensätze-bearbeiten)                                                                                                                                                               |
| Einen gestarteten Vorgang später wiederfinden und mit dem Ergebnis weiterarbeiten | [Einen Vorgang verfolgen und wieder aufnehmen](./action-feedback.md#einen-vorgang-verfolgen-und-wieder-aufnehmen)                                                                                                                                           |
| Auf Ergebnisse warten oder nach einem Fehler weiterarbeiten                       | [Laden, leere Trefferlisten und Fehler](./studio-list-page-standard.md#laden-leere-trefferlisten-und-fehler) · [Speicherfeedback](./studio-save-feedback.md)                                                                                                |

Die [Figma-Themenübersicht „04 · Muster“](https://www.figma.com/design/TpqaB3bLGPK73ypkj7oE8G/Designsystem-SVA-Studio?node-id=119-581) ergänzt die Regeln mit editierbaren Beispielen. Die hier verlinkten Abschnitte halten die Kriterien für die Umsetzung und Abnahme fest.

#### Klickbare Studio-Muster

Im [lokalen Studio](./runtime-profile-betrieb.md) und im gemeinsamen Dev öffnet **Studio-Muster** in der normalen Seitenleiste den Komponentenkatalog (`/ui-patterns`). Im Katalog sind die Beispiele dort nach Themen gruppiert. Die Musterübersicht bietet eine Suche und verweist auf die zuständigen Fachplugins. Ein bestimmter Zustand ist direkt verlinkbar, etwa `/ui-patterns?example=button&state=disabled`. Der Nachrichtenentwurf zeigt Liste, Detailansicht, Speicherfeedback und Rückweg mit synthetischen Beispieldaten.

Der Katalog liegt bei der [Studio-App](../../apps/sva-studio-react/src/components/ui-patterns/catalog.ts). Neue öffentliche UI-Bausteine erhalten dort ein Beispiel oder eine Zuordnung zum Beispiel, in dem sie zusammenspielen. Der vorhandene Vitest-Lauf prüft die Zuordnung gegen die öffentlichen Laufzeitexports. Varianten werden über die gemeinsamen Komponenten und deren Props gezeigt. Figma-Verweise ergänzen das laufende Beispiel.

Die **Plugin-Inventur** auf der Musterübersicht verlinkt Vorschläge für gemeinsame Muster mit ihrer Implementierung in den Plugins und verweist auf bereits klickbare Beispiele. Das linkbare Beispiel `/ui-patterns?example=repeatable-fields` zeigt, wie Linkzeilen hinzugefügt, verschoben und entfernt werden.

Die Rollenverwaltung zeigt dieselben Bausteine im Fachkontext. Die [Rollenliste](../../apps/sva-studio-react/src/routes/admin/roles/-roles-page.tsx) verwendet `StudioListPageTemplate` und `StudioDataTable`. Die [Rollendetailseite](../../apps/sva-studio-react/src/routes/admin/roles/-role-detail-page.tsx) verwendet `StudioDetailPageTemplate`, `StudioSaveButton` und `StudioPersistentFormError`.

Ein Beispiel für einen aufgabenbezogenen Pattern-Katalog sind die [Carbon Design System Patterns](https://www.carbondesignsystem.com/building-blocks/core/patterns/overview).

### Standards und weitere Referenzen

- [Briefing zur Vervollständigung des Figma-Designsystems](./designsystem-figma-briefing.md)
- [Entwicklungsbriefing: Statushinweise im Abfallkalender (L19)](./abfallkalender-status-entwicklungsbriefing.md)
- [SSF-Administration: Navigation, Seiten und Speicherung](./ssf-v2-inhaltsverwaltung-ui.md)
- [Action Feedback](./action-feedback.md)
- [Builder.io lokal bearbeiten](./builder-io-local-editing.md)
- [Studio-Form-Migrationsinventur](./studio-form-migrationsinventur.md)
- [Studio-Foundations-Governance](./studio-foundations-governance.md)
- [Browser-Testgrundlage für Studio-Instanzen](./studio-instanz-browser-testgrundlage.md)
- [Browserabnahme für Inhalte – Testkonten, Rollen und Agentenaufträge](./inhalte-browserabnahme.md)
- [Standard für Studio-Listen](./studio-list-page-standard.md)
- [Inventar der Speicheraktionen](./studio-save-action-inventory.md)
- [Feedback für Studio-Speicheraktionen](./studio-save-feedback.md)
- [Standard für Übersichts- und Detailseiten](./studio-uebersichts-und-detailseiten-standard.md)
- [UI-Shell und Theming](./ui-shell-theming.md)

## Qualität, Reviews und Werkzeuge

- [Komplexitäts- und Qualitätsgovernance](./complexity-quality-governance.md)
- [Dokumentations-Integritätsgate](./dokumentations-integritaetsgate.md)
- [Fallow-Agent-Integration](./fallow-agent-integration.md)
- [Fast-Check-Hotspots](./fast-check-hotspots.md)
- [Improve-Agent-Integration](./improve-agent-integration.md)
- [pnpm-Supply-Chain-Härtung](./pnpm-supply-chain-hardening.md)
- [Lokale Bearbeitung des Projektberichts](./project-report-lokale-bearbeitung.md)
- [QS-Mindeststandard](./qs-mindeststandard-sva-studio.md)
- [Review-Agent-Governance](./review-agent-governance.md)
- [System-Assurance für risikoreiche Großvorhaben](./system-assurance.md)
- [SonarCloud Security Hotspots](./sonarcloud-security-hotspots.md)
- [IAM-Admin-Exploration](./admin-exploration.md)

## Migrierte Anleitungen und lokale Setups

- [Accessibility](./accessibility.md)
- [i18n-Key-Konventionen für die Account-UI](./i18n-key-konventionen-account-ui.md)
- [i18n-Abdeckung für Account- und Admin-UI](./iam-i18n-abdeckung.md)
- [Lokale Entwicklung mit Instanz-Registry](./instance-registry-local-development.md)
- [Keycloak-Login-Theme `sva-kern2`](./keycloak-login-theme-kern2.md)
- [Keycloak-Theme `MQGB-Keycloak`](./keycloak-mqgb-theme.md)
- [Lokale Instanz-Datenbank initialisieren](./lokale-instanz-db-initialisierung.md)
- [Mainserver-DataProvider-Autorenschaft](./mainserver-data-provider-authoring.md)
- [Migration auf namespaced Plugin-Action-IDs](./plugin-action-migration.md)
- [Plugin-Entwicklung im Studio](./plugin-development.md)
- [Redis-Setup für lokale Entwicklung](./redis-setup.md)

Die vollständige Alt-/Neu-Pfadzuordnung steht im [Migrationsnachweis](../governance/dokumentationsmigration.md).

## Benachbarte Bereiche

[Dokumentationsübersicht](../README.md) · [Betrieb](../operations/README.md) · [Referenz](../reference/README.md) · [Governance](../governance/README.md) · [Architektur](../architecture/README.md)

## Gemeinsame Formularbausteine

- [Datumseingabe mit Tastatur und Kalender](./datumseingabe.md)
