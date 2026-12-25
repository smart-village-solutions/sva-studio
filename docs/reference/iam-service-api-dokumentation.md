# IAM-Service API-Dokumentation (v1)

## Ziel

Diese Anleitung beschreibt die aktuell stabilen IAM-v1-Endpunkte, Response-Envelopes und Fehlercodes für Benutzer-, Rollen-, Gruppen- und Organisationsverwaltung.

## Basis

- Prefix: `/api/v1/iam`
- Authentifizierung: Session-Cookie
- Mutierende Requests (`POST`, `PATCH`, `DELETE`) benötigen Header:
  - `X-Requested-With: XMLHttpRequest`
- Idempotente Create-/Bulk-Endpunkte benötigen zusätzlich:
  - `Idempotency-Key`

## Response-Format

### Item-Envelope

```json
{
  "data": {},
  "requestId": "optional-request-id"
}
```

### List-Envelope

```json
{
  "data": [],
  "pagination": {
    "page": 1,
    "pageSize": 25,
    "total": 123
  },
  "requestId": "optional-request-id"
}
```

### Error-Envelope

```json
{
  "error": {
    "code": "forbidden",
    "message": "missing_admin_role",
    "details": {}
  },
  "requestId": "optional-request-id"
}
```

## Endpunkte

### Users

- `GET /api/v1/iam/users`
  - Query: `page`, `pageSize`, `status`, `role`, `search`
  - Tenant-Scope lädt die Benutzer führend aus dem Tenant-Realm in Keycloak. Fehlende Studio-Read-Model-Zuordnungen bleiben sichtbar und werden nicht herausgefiltert.
  - Listeneinträge können additiv `mappingStatus`, `editability` und `diagnostics[]` enthalten.
- `GET /api/v1/iam/users/{userId}`
  - enthält additiv `groups[]` mit `groupId`, `groupKey`, `displayName`, `groupType`, `origin`, `validFrom`, `validTo`
  - enthält additiv `permissionTrace[]` mit strukturierten Transparenzfeldern wie `runtimeScope`, `inactiveReason`, `inheritedFromOrganizationId`, `inheritedFromGeoUnitId` und `restrictedByGeoUnitId`
  - `permissionTrace[].runtimeScope` verwendet die stabilen Werte `instance`, `record` und `organization_context`
  - instanzweite Trace-Einträge transportieren kein fachlich künstliches `organizationId`, nur weil ein aktiver Organisationskontext vorhanden ist
- `POST /api/v1/iam/users`
  - legt administrativ erstellte Accounts ohne ausdrücklichen `status` als `active` an; ein ausdrücklich übergebener Status bleibt erhalten. Die automatische Account-Anlage beim ersten Login bleibt davon getrennt und beginnt mit `pending`.
  - akzeptiert additiv `groupIds: string[]` für initiale Gruppenmitgliedschaften im aktiven Instanzkontext
  - akzeptiert weiterhin optionale direkte `roleIds: string[]` als additive Sonderfälle
  - akzeptiert additiv `sendPasswordSetupEmail?: boolean`. Der Einladungslink bestätigt die E-Mail-Adresse beim Einlösen und führt zum Setzen des Passworts.
  - liefert bei erfolgreicher Anlage `data.user` plus `data.invitation.status` mit `not_requested`, `sent` oder `failed`
  - bei `data.invitation.status = failed` enthält `data.invitation.error` additiv `code`, `message` und `retryable`, damit UI und Betrieb zwischen reiner Einladungsstörung und eigentlichem Anlagefehler unterscheiden können
- `POST /api/v1/iam/users/{userId}/send-password-setup-email`
  - sendet die Keycloak-Einladung zur E-Mail-Bestätigung und zum Setzen des Passworts erneut
  - benötigt `Idempotency-Key`
- `PATCH /api/v1/iam/users/{userId}`
  - akzeptiert additiv `groupIds: string[]`
- `DELETE /api/v1/iam/users/{userId}`
- `POST /api/v1/iam/users/bulk-deactivate`
- `GET /api/v1/iam/users/me/profile`
- `PATCH /api/v1/iam/users/me/profile`

### Roles

- `GET /api/v1/iam/roles`
  - liefert die kanonischen lokalen IAM-Rollen der aktiven Instanz; im Plattform-Scope liefert der bestehende Plattformpfad die Plattformrollen.
  - Listeneinträge können additiv `editability` und `diagnostics[]` enthalten.
  - Rollenobjekte können additiv `permissionAssignments[]` enthalten. Jeder Eintrag trägt mindestens `permissionId` und optional `accessScope`.
  - Einträge in `permissions[]` können additiv `isScopeAssignable`, `supportedAccessScopes` und `accessScope` liefern, damit die Rollen-UI die Scope-Auswahl ohne zweiten Katalogvertrag rendern kann.
- `GET /api/v1/iam/keycloak-roles`
  - liefert im Tenant-Scope den vollständigen Realm-Rollenkatalog direkt aus Keycloak; die Runtime lädt ihn intern seitenweise über die Keycloak Admin API.
  - hält externe Rollen und Keycloak-Built-ins als read-only Interop-Sicht getrennt von lokalen IAM-Rollen.
  - verlangt wie die lokale Rollenliste `iam.role.read` und verwendet ausschließlich den tenantgebundenen Admin-Client.
- `POST /api/v1/iam/roles`
  - akzeptiert additiv `permissionAssignments: { permissionId: string; accessScope?: 'all' | 'own' | 'organization' }[]`
  - `permissionIds: string[]` bleibt als Legacy-Payload zulässig und wird serverseitig als `accessScope = 'all'` interpretiert
- `PATCH /api/v1/iam/roles/{roleId}`
  - akzeptiert dieselbe additive `permissionAssignments[]`-Struktur wie `POST`
  - nicht scope-fähige Permissions bleiben binäre Zuweisungen; ein mitgesendeter `accessScope` wird serverseitig auf `all` normalisiert
- `DELETE /api/v1/iam/roles/{roleId}`
  - entfernt bestehende direkte Benutzer- und Gruppenzuordnungen der Rolle implizit mit, bevor die Rolle selbst gelöscht wird
  - der Response bleibt das normale Rollen-Mutationsmodell; die Löschwirkung wird über Audit-Events und Aktivitätslogs nachvollziehbar gemacht
  - die Admin-UI kündigt diesen Kaskadeneffekt vor dem Bestätigen allgemein an, ohne zusätzliche Sonderfälle oder Vorbedingungen einzuführen

### Groups

- `GET /api/v1/iam/groups`
- `POST /api/v1/iam/groups`
  - benötigt `Idempotency-Key`
- `GET /api/v1/iam/groups/{groupId}`
- `PATCH /api/v1/iam/groups/{groupId}`
- `DELETE /api/v1/iam/groups/{groupId}`

### Legal texts

- `GET /api/v1/iam/legal-texts`
- `POST /api/v1/iam/legal-texts`
- `PATCH /api/v1/iam/legal-texts/{legalTextVersionId}`

### Contents

- `GET /api/v1/iam/contents`
  - Query: `page`, `pageSize`, `q`, `type`, `status`, `sortBy`, `sortDirection`, `visibleType`
  - `/admin/content` verwendet diese Route als einzige führende Listenquelle.
  - Für Mainserver-gestützte Typen (`news.article`, `events.event-record`, `poi.point-of-interest`, `generic-items.generic-item`) antwortet der Host aus der persistierten Listenprojektion `iam.content_list_projection`; der Browser lädt dafür keine separaten Vollscans über `mainserver/news`, `mainserver/events`, `mainserver/poi` oder `mainserver/generic-items`.
  - Gemischte Listen aus lokalen IAM-Inhalten und Mainserver-Projektionen werden serverseitig zusammengeführt, danach gemeinsam sortiert und paginiert.
  - Für Mainserver-Typen ist `status` in der Übersicht deterministisch auf `published` begrenzt; nicht unterstützte Statuswerte liefern für diese Teilmenge eine leere Liste statt eines endlosen Ladezustands.
  - Der Response kann zusätzliche Metadaten zur Projektionsfrische enthalten: `mainserverSyncStates`, `hasStaleMainserverContent`, `hasBlockingSyncGap`, `hasRunningMainserverSync`.
  - Die Listenroute stößt keinen synchronen Mainserver-Refresh mehr an. Wenn ein Snapshot veraltet ist, läuft der Sync dedupliziert im Hintergrund weiter.
  - Existiert bereits ein letzter erfolgreicher Snapshot, bleibt dieser bei Sync-Fehlern lesbar; existiert noch nie ein Snapshot für einen angefragten Mainserver-Typ, liefert die Route einen regulären Listenfehler.
- `POST /api/v1/iam/contents/refresh`
  - Body: `visibleTypes?: string[]`, optional `force?: boolean`
  - Startet einen deduplizierten serverseitigen Refresh für die betroffenen Mainserver-Typen.
  - Antwortet mit einem stabilen Statusvertrag: `accepted`, `already_running`, `completed`, `failed`.
  - Der Endpunkt ist für die manuelle Aktualisierung von `/admin/content` gedacht und ersetzt keinen Listen-Refetch.

### Admin

- `POST /api/v1/iam/admin/reconcile` (Platzhalter, `501`)

### Health

- `GET /health/live`
- `GET /health/ready`

## Relevante Error-Codes

- `unauthorized`
- `forbidden`
- `not_found`
- `invalid_request`
- `rate_limited`
- `csrf_validation_failed`
- `idempotency_key_required`
- `idempotency_key_reuse`
- `auth_realm_conflict`
- `instance_configuration_change_blocked`
- `idempotency_in_progress`
- `invalid_instance_id`
- `keycloak_unavailable`
- `database_unavailable`
- `last_admin_protection`
- `self_protection`
- `feature_disabled`
- `conflict`
- `tenant_admin_client_not_configured`
- `internal_error`

## IAM-Admin-Vertrag mit begrenztem Keycloak-Rollenabgleich

- Keycloak ist führend für Identität, Login, Realm-Zugang, Benutzerkonto und technische Sonderrollen. Tenantlokale Fachrollen, Gruppen und Permissions sind IAM-DB-kanonisch.
- Der Keycloak-Rollenabgleich ist auf `system_admin` im Tenant-Scope und `instance_registry_admin` im Platform-Scope begrenzt. Normale Tenant-Rollen werden DB-only erstellt, geändert, gelöscht und zugewiesen.
- `/auth/me` liefert getrennte Rollensichten: `roles` enthält kanonische IAM-Rollen inklusive gruppenabgeleiteter Rollen, `keycloakRoles` enthält rohe Keycloak-Rollen als technische Diagnose.
- Root-/Platform-Scope nutzt ausschließlich den Platform-Admin-Keycloak-Client. Tenant-Scope nutzt ausschließlich den Tenant-Admin-Keycloak-Client der Instanz; ein Fallback auf Platform- oder globale Admin-Credentials ist nicht zulässig.
- `user === null` im Frontend ist ein Loading-/Unknown-Zustand und darf keinen Platform-Scope auslösen.
- `mappingStatus` hat die stabilen Werte `mapped`, `unmapped` und `manual_review`.
- `editability` hat die stabilen Werte `editable`, `read_only` und `blocked`.
- Objektbezogene Diagnosen werden als stabile Codes übertragen, zum Beispiel `missing_instance_attribute`, `mapping_missing`, `forbidden_role_mapping`, `read_only_federated_field` und `idp_forbidden`.
- Sync- und Reconcile-Reports verwenden die Abschlusszustände `success`, `partial_failure`, `blocked` und `failed` und dürfen betroffene Objektlisten sowie Zähler additiv enthalten. Reconcile repariert nur technische Sonderrollen; nicht-technische Keycloak-Rollen werden als Legacy-/Drift-Diagnose oder `manual_review` gemeldet.
- Keycloak-Fehler werden differenziert gemappt; insbesondere `403` aus Keycloak wird als IdP-Berechtigungsproblem (`IDP_FORBIDDEN` beziehungsweise API-Diagnose `idp_forbidden`) sichtbar.

## Wichtige Vertragszusagen fuer scoped Rollen-Permissions

- Die Rollen-Permission-Zuordnung trägt `accessScope`. Der Scope begrenzt die Ausführung der jeweils erforderlichen Action.
- `all` umfasst die passenden Datensätze der aktiven Instanz. Bei angebundenen Quellen gilt zusätzlich, welche Datensätze diese Quelle dem verwendeten Zugang liefert.
- `own` umfasst Datensätze mit nachgewiesener persönlicher Inhaberschaft des handelnden Kontos.
- `organization` umfasst persönliche Datensätze und Datensätze mit nachgewiesener Inhaberschaft der aktiven Session-Organisation. Ohne aktive Organisation gilt der persönliche Umfang.
- Explizit scope-fähige Datensatzrechte verwenden diesen Vertrag. Admin-, System- und reine Betriebsrechte bleiben binär.
- Lesemodelle für Rollen und Nutzer dürfen Scope-Information ergänzen. Bestehende Clients müssen unbekannte Felder ignorieren können.
- Für Benutzerdetails gilt zusätzlich: `runtimeScope` beschreibt die Laufzeitsemantik der effektiven Permission, `accessScope` nur die Rollen-Zuordnungslogik datensatzbezogener Rechte.

## Wichtige Vertragszusagen für Gruppen

- Gruppen sind instanzgebundene Rollenbündel mit `groupType = role_bundle`.
- `GET /api/v1/iam/groups` liefert je Eintrag `memberCount` und gebündelte Rollen (`roles[]` mit `roleId`, `roleKey`, `roleName`).
- `GET /api/v1/iam/groups/{groupId}` liefert additiv `members[]` mit Herkunft und Gültigkeitsfenstern.
- `DELETE /api/v1/iam/groups/{groupId}` deaktiviert die Gruppe (`isActive = false`) statt einen Hard-Delete zu garantieren.
- `PATCH /api/v1/iam/users/{userId}` ersetzt die aktiven Gruppenmitgliedschaften deterministisch anhand von `groupIds`; unbekannte oder instanzfremde Gruppen führen zu `invalid_request`.

## Referenzen

- `docs/api/iam-v1.yaml`
- `packages/core/src/iam/account-management-contract.ts`
- `packages/auth-runtime/src/iam-account-management/platform-handlers.ts`
- `packages/iam-admin/src/group-mutation-handlers.ts`

## Aktueller Kontostatus persönlicher API-Tokens

Für die zugelassenen persönlichen Bearer-Methoden auf `/api/v1/iam/users` gilt zusätzlich zur JWT-/Hostprüfung ein aktueller Kontoread vor Handler und Rollenhydration. Ein gesperrter, inaktiver, gelöschter oder verarbeitungsbeschränkter Tenant-Account beziehungsweise fehlende passende Mitgliedschaft liefert 403 (`reason_code: personal_api_account_blocked`). Plattform-Subjects müssen in Keycloak vorhanden und explizit aktiviert sein. Nicht prüfbare Redis-/DB-/Keycloak-Zustände liefern 503 (`reason_code: personal_api_account_check_unavailable`), ungültige Tokens weiterhin 401. Die Gründe stehen in den Fehlerdetails und sind keine neuen `/iam/authorize`-Entscheidungscodes.
