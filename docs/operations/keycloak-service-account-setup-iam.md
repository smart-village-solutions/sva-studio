# Keycloak Service-Account Setup für IAM-User-Management und technische Sonderrollen

## Ziel

Diese Anleitung beschreibt die minimale Keycloak-Konfiguration für den IAM-Service des SVA Studio (`sva-studio-iam-service`).
Sie deckt User-Management sowie den eng begrenzten Abgleich technischer Sonderrollen nach Keycloak ab.
Keycloak bleibt System of Record für Identität, Login, Realm-Zugang und technische Sonderrollen. Tenantlokale Fachrollen, Gruppen, Permissions und Rollenzuordnungen sind IAM-DB-kanonisch und werden nicht mehr allgemein als Keycloak-Rollenkatalog gespiegelt.

Der fachliche Sollzustand tenant-spezifischer Realms, inklusive `sva-studio`-Client, `instanceId`-Claim, Protocol Mappern und minimalen Tenant-Admin-Rollen, ist separat unter [Keycloak-Tenant-Realm-Bootstrap für Studio](./keycloak-tenant-realm-bootstrap.md) dokumentiert.
Der vollständige Root-Host-Betriebspfad für Preflight, Plan und Provisioning-Läufe ist unter [Instanzverwaltung als Keycloak-Control-Plane](./instance-keycloak-provisioning.md) beschrieben.

## Unterstützte Keycloak-Version

- Mindestversion: **Keycloak 22.0**

## 1. Client anlegen

1. Im gewünschten Realm einen neuen Client mit ID `sva-studio-iam-service` erstellen.
2. Client-Typ: `Confidential`.
3. `Service Accounts Enabled` aktivieren.
4. Standard-Flow/Direct-Access nur aktivieren, wenn betrieblich zwingend notwendig.

In Keycloak ab 26.8.2 unter **Client Scopes** den eingebauten Scope `kc-admin-api`
als **Default** direkt `sva-studio-iam-service` zuweisen. Ein frisch mit Client
Credentials ausgestelltes Token muss den Scope und die Admin-REST-API-Audience
seines ausstellenden Realms tragen. Die Einrichtung durch einen erlaubten
lesenden Admin-REST-Aufruf mit diesem Token bestätigen.
[Keycloak-Migrationshinweise](https://www.keycloak.org/docs/26.8.4/upgrading/)

## 2. Rollen und Rechte (Least Privilege)

Dem Service-Account ausschließlich folgende `realm-management`-Rollen zuweisen:

- `manage-users`
- `view-users`
- `view-realm`
- `manage-realm`

Der tenantgebundene IAM-Service-Account benötigt zusätzlich:

- `view-clients`

Begründung und Scope:

| Rolle                           | Erlaubte Operationen                                                                          | Nicht damit begründete Operationen                                            |
| ------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `manage-users`                  | User anlegen, aktualisieren, deaktivieren; technische Sonderrollen gezielt an User schreiben  | allgemeinen Realm-Rollenkatalog für fachliche Tenant-Rollen ändern            |
| `view-users`                    | User lesen, Detailansichten laden                                                             | Schreibzugriffe auf User oder Rollen                                          |
| `view-realm`                    | Realm-Metadaten und Rollenbestand lesen                                                       | Änderungen an Rollen, Clients oder Flows                                      |
| `manage-realm`                  | technische Sonderrollen wie `system_admin` im Tenant-Realm anlegen, aktualisieren und löschen | fachliche Tenant-Rollen, Clients, Identity Provider oder Auth-Flows verwalten |
| `view-clients` (nur Tenant-IAM) | den in der Registry referenzierten Login-Client lesen                                         | Clients, Redirect-URIs, Mapper oder Secrets verändern                         |

Explizit verboten:

- `realm-admin`
- `create-client`
- `manage-clients`
- `manage-identity-providers`
- `manage-events`
- zusätzliche globale Admin-Rollen außerhalb von `realm-management`

Für Tenant-Hosts gilt zusätzlich:

- Studio verwendet ausschließlich den in der Instanz-Registry hinterlegten Tenant-Admin-Client.
- `view-clients` dient ausschließlich dazu, den referenzierten Login-Client read-only zu prüfen; `manage-clients` ist nicht zulässig.
- Audit und Provisioning-Read-back prüfen direkte sowie effektive
  `realm-management`-Rollen. Direkt sind ausschließlich die fünf Sollrollen
  erlaubt; effektiv zusätzlich die daraus abgeleiteten Rollen `query-users`,
  `query-groups` und `query-clients`. Jede andere effektive Rolle blockiert den
  Sollvertrag und muss an ihrer Zuweisungsquelle manuell entfernt werden.
- Ein fehlender Tenant-Admin-Client oder ein fehlendes Tenant-Admin-Secret führt fail-closed zu `tenant_admin_client_not_configured`.
- Platform- oder globale Admin-Credentials dürfen tenantlokale User- oder technische Rollenzuordnungsoperationen nicht ersetzen.
- Fachliche Tenant-Rollen werden DB-only gepflegt. Built-in-, Default- und Legacy-Keycloak-Rollen dürfen sichtbar sein, bleiben aber technische Diagnose und keine normative Fachsicht.

## 3. Secret-Handling

- Das Client-Secret wird ausschließlich über einen Secrets-Manager bereitgestellt (z. B. Vault, Kubernetes Secret, Cloud Secret Manager).
- Das Secret darf nicht in `.env`-Dateien oder im Repository gespeichert werden.
- Für lokale Entwicklung kann ein temporäres Secret in `.env.local` gesetzt werden, diese Datei bleibt unversioniert.

## 4. Umgebungsvariablen

Folgende Variablen werden für den IAM-Admin-Client benötigt:

```env
KEYCLOAK_ADMIN_BASE_URL=https://keycloak.example.com
KEYCLOAK_ADMIN_REALM=sva-studio
KEYCLOAK_ADMIN_CLIENT_ID=sva-studio-iam-service
KEYCLOAK_ADMIN_CLIENT_SECRET=<injected-via-secrets-manager>
```

Wichtig:

- `KEYCLOAK_ADMIN_REALM` bezeichnet nur den Realm, in dem der technische Service-Account sein Access-Token holt.
- Der fachliche Ziel-Realm für User-, technische Sonderrollen- und Provisioning-Operationen wird pro Instanz aus `iam.instances.authRealm` aufgelöst.
- Neue produktive Instanzen benötigen deshalb in der Registry mindestens `authRealm` und `authClientId`.

Für den geplanten Reconcile-Lauf zusätzlich:

```env
IAM_ROLE_RECONCILE_INTERVAL_MS=900000
IAM_ROLE_RECONCILE_INSTANCE_IDS=<uuid-1>,<uuid-2>
```

## 5. Token-Lebensdauer

Für den Service-Account die Access-Token-Lebensdauer auf 5 Minuten setzen.

Empfehlung:

- Realm Settings -> Tokens -> Access Token Lifespan auf `5 Minutes`.
- Falls ein dedizierter Client-Token-Override genutzt wird, dort ebenfalls `5 Minutes` setzen.

## 6. Secret-Rotation (90 Tage, Dual-Secret)

Die Rotation erfolgt spätestens alle 90 Tage (BSI-Grundschutz ORP.4) im Dual-Secret-Verfahren:

1. Neues Secret erzeugen (`secret_v2`) und im Secrets-Manager als neue aktive Version hinterlegen.
2. Deployment mit `secret_v2` ausrollen, `secret_v1` bleibt im Overlap-Fenster gültig.
3. Funktionstest der IAM-Admin-Calls (`list users`, `create user`, technische `system_admin`-Zuweisung, `reconcile roles`) durchführen.
4. Nach erfolgreicher Stabilitätsphase (`24h` empfohlen) `secret_v1` in Keycloak deaktivieren/löschen.
5. Rotation mit Zeitstempel und Verantwortlichem im Betriebsprotokoll dokumentieren.

## 7. Operative Checks nach Setup/Rotation

- IAM-Health-Check (`/health/ready`) meldet Keycloak als `healthy`.
- `POST /api/v1/iam/roles`, `PATCH /api/v1/iam/roles/:id` und `DELETE /api/v1/iam/roles/:id` für normale Tenant-Rollen laufen DB-only und dürfen keinen Keycloak-Admin-Call benötigen.
- `POST /api/v1/iam/admin/reconcile` erzeugt keinen Berechtigungsfehler im Keycloak-Adapter.
- `GET /api/v1/iam/users` listet im Tenant-Scope Keycloak-Benutzer auch dann, wenn die Studio-Zuordnung fehlt; solche Objekte müssen als `unmapped` oder `manual_review` sichtbar sein.
- `GET /api/v1/iam/roles` zeigt IAM-Rollen als kanonische Fachsicht; Keycloak-Rollen erscheinen nur als technische Diagnose oder Driftcode.
- Keine `401`/`403`-Fehler bei Keycloak-Admin-Aufrufen.
- Keine Secrets oder Tokens in Logs; Audit-Events enthalten nur `workspace_id`, `operation`, `result`, `error_code?`, `request_id`, `trace_id?`, `span_id?`.

## 8. Diagnose von Mainserver-Credential-Lesefehlern

Der bestehende Attributreader meldet `keycloak_user_attributes_unavailable`
mit `operation`, einem festen `reason_code` und, im Tenant-Pfad, `instance_id`.
Bei HTTP-Fehlern kommt ausschließlich der numerische `http_status` hinzu.
Benutzer-IDs, Attributnamen und -werte, URLs, Token, Secrets, Antworttexte und
freie Exception-Texte werden nicht in diese Diagnose übernommen.

| Operation / Ursache                                                                                                           | Bedeutung und Prüfung                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `resolve_identity_provider` / `instance_lookup_failed`                                                                        | Instanz-Registry war nicht lesbar; Datenbankzugriff prüfen.                                                                            |
| `instance_not_found` oder `tenant_admin_client_missing`                                                                       | Instanz beziehungsweise Tenant-Admin-Client fehlt im bestehenden Registry-Vertrag.                                                     |
| `tenant_admin_client_secret_lookup_failed`, `tenant_admin_client_secret_missing` oder `tenant_admin_client_secret_unreadable` | Secret-Zugriff, Vorhandensein und Entschlüsselbarkeit getrennt prüfen; keine Secret-Werte ausgeben.                                    |
| `configuration_missing`                                                                                                       | Erforderliche Runtime-Konfiguration des Readers fehlt.                                                                                 |
| `fetch_token` oder `get_user_attributes` / `http_error`                                                                       | Token- und Attributendpunkt anhand des HTTP-Status getrennt prüfen; bei 401/403 Realm, Client und dessen bestehende Sollrechte prüfen. |
| `network_error`, `timeout` oder `invalid_response`                                                                            | Transportfehler, überschrittenes Zeitlimit beziehungsweise ungültige JSON-/Tokenantwort unterscheiden.                                 |

Jeder HTTP-Aufruf einschließlich JSON-Antwortlesen ist auf zehn Sekunden
begrenzt und erhält ein Abort-Signal. Die Grenze gilt je Token- beziehungsweise
Attributabruf, nicht für vorgelagerte Datenbankzugriffe. Es gibt keinen neuen
Retry- oder Scheduler-Pfad. Die bisherigen Credential-Statuswerte und der
Tenant-spezifische Zugriff ohne globalen Admin-Fallback bleiben bestehen.

Ein erfolgreicher direkter Credential-Abruf beweist noch keine erfolgreiche
Inhaltsprojektion. Bei einer Recovery müssen der ursprüngliche Benutzer,
die aktive Organisation, der Inhaltstyp und der genaue Projektionskontext
übereinstimmen. Der vorhandene POST-Endpunkt
`/api/v1/iam/contents/refresh` mit `recoverCredentials: true` prüft CSRF,
die aktuelle Sitzung und die aktuellen Leserechte erneut. Für einen begrenzten
Wiederanlauf die betroffenen `visibleTypes` angeben und `force: true` verwenden.
Die Prüfung darf nicht durch fremde Sitzungen oder direkte SQL-Statusänderungen
ersetzt werden. Nach dem Aufruf sind `syncStates`, Projektionsinhalt und ein
separater Datenbank-Readback zu vergleichen; HTTP 200 allein genügt nicht.
