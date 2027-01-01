# Referenz

- [Keycloak-Rollenzuweisungen in der Benutzerverwaltung](./keycloak-rollenzuweisungen.md)

## Bereichsvertrag

| Merkmal        | Festlegung                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Zweck          | Stabile technische Verträge, Datenmodelle, Mapping-Tabellen und fachliche Nachschlagewerke                                                             |
| Zielgruppe     | Entwicklerinnen und Entwickler, Integratoren, Reviewer und technische Redaktionen                                                                      |
| Autorität      | Führend für den beschriebenen Vertrag; maschinenlesbare API-Schemata unter [`docs/api/`](../api/) haben bei Abweichungen Vorrang vor erläuterndem Text |
| Ownership      | Das Package, Modul oder die Schnittstelle, die den jeweiligen Vertrag implementiert                                                                    |
| Pflege-Trigger | Änderungen an APIs, Reason Codes, Datenformaten, Mapping-Regeln, Inhaltsmodellen oder fachlichen Invarianten                                           |

How-to-Anleitungen gehören nach [Entwicklung](../development/README.md), ausführbare Runbooks nach [Betrieb](../operations/README.md).

## Aktuelle Referenzeinstiege

- [IAM API v1](../api/iam-v1.yaml)
- [Monorepo-Struktur](./monorepo.md)
- [Routing](./routing.md)
- [Browser-Unterstützung](./browser-support.md)

## CMS Bad Belzig

Die [technische Übergabe zu AP 2.9](./cms-bad-belzig.md) ist eigenständig lesbar. Für den Abgleich im Repository ergänzen sie folgende Quellen.

- [Bausteine](../architecture/05-building-block-view.md), [Laufzeitabläufe](../architecture/06-runtime-view.md) und [Mainserver-Runbook](../development/runbook-sva-mainserver.md)
- [2.3 Nachrichten](../../packages/plugin-news/README.md)
- [2.4 Veranstaltungen](../../packages/plugin-events/README.md)
- [2.5 Orte und POIs](../../packages/plugin-poi/README.md)
- [2.6 Medienverwaltung](./media-management.md) und [Bildvarianten](../../packages/media/README.md)

## Technische und fachliche Verträge

- [Komponenten-Mapping für die Account-UI](./account-ui-komponenten-mapping.md)
- [Content-Management-Core-Vertrag](./content-management-core-contract.md)
- [Static JSONs im SVA Mainserver und in der App](./static-jsons-mainserver-app.md)
- [Fachkonzept für Seiten und Navigation der Smart Village App](./app-seiten-und-navigation.md)
- [Statische Seiten im Studio](./static-pages.md)
- [Inhaber von Inhalten übertragen](./content-ownership-transfer.md)
- [Gutscheine im Studio](./vouchers.md)
- [Baustellen im Studio](./construction-sites.md)
- [Stellenanzeigen im Studio](./jobs.md)
- [Featured Projects](./featured-projects.md)
- [IAM-Authorization-API-Vertrag](./iam-authorization-api-contract.md)
- [IAM-Authorization-Reason-Codes](./iam-authorization-reason-codes.md)
- [Direkte Nutzerrechte im IAM](./iam-direkte-nutzerrechte.md)
- [IAM-Service-API](./iam-service-api-dokumentation.md)
- [Instanz-Lebenszyklus und Navigation](./instance-lifecycle-navigation.md)
- [Instanz-Modulverwaltung](./instance-module-management.md)
- [Public-Waste-API](./public-waste-api.md)
- [Waste-Datenaustausch](./waste-data-exchange.md)
- [Medienverwaltung](./media-management.md)
- [UI-Zugriff und Server-Enforcement](./ui-access-server-enforcement.md)
- [Waste-Abholpunkte global sortieren und auswählen](./waste-management-abholorte-sortieren.md)
- [Gültigkeitszeiträume von Waste-Touren](./waste-management-tour-gueltigkeit.md)

Das ergänzende Authorization-OpenAPI-Schema liegt unter [`docs/api/iam-authorization-openapi-3.0.yaml`](../api/iam-authorization-openapi-3.0.yaml). Alle finalen Zielpfade und Konsolidierungsentscheidungen sind im [Migrationsnachweis](../governance/dokumentationsmigration.md) festgehalten.

## Benachbarte Bereiche

[Dokumentationsübersicht](../README.md) · [Entwicklung](../development/README.md) · [Betrieb](../operations/README.md) · [Governance](../governance/README.md) · [Architektur](../architecture/README.md)
