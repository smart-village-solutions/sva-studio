# Keycloak-Tenant-Realm-Bootstrap für Studio

Hinweis:
Die kanonische Betriebsbeschreibung für den Root-Host-Workflow liegt jetzt unter [Instanzverwaltung als Keycloak-Control-Plane](./instance-keycloak-provisioning.md). Dieses Dokument beschreibt den tenant-spezifischen Zielzustand im Realm selbst.

## Ziel

Dieses Runbook beschreibt den minimalen Sollzustand eines tenant-spezifischen Keycloak-Realms für SVA Studio.
Es ergänzt die technische Service-Account-Doku um den fachlichen Vertrag für:

- Tenant-Realm
- OIDC-Client aus `iam.instances.authClientId`
- Tenant-Admins
- Realm-Baseline, Benutzerprofil und Interop-Mapper

Der Fokus liegt auf dem frühen produktionsnahen Betrieb von `studio.smart-village.app` und Tenant-Hosts unter `https://<instanceId>.studio.smart-village.app`.

## Geltungsbereich

Dieses Dokument gilt für jeden Tenant-Realm, der über die Instanz-Registry an eine aktive Studio-Instanz gebunden ist, zum Beispiel:

- `bb-guben`
- `de-musterhausen`

Nicht Gegenstand dieses Dokuments:

- technischer Service-Account `sva-studio-iam-service`
- Rollen-Sync aus `iam.roles`
- vollständige Governance- oder Compliance-Freigaben

Dafür sind die Referenzen:

- [Keycloak Service-Account Setup für IAM-User- und Rollen-Management](./keycloak-service-account-setup-iam.md)
- [Keycloak-Rollen-Sync und Reconcile-Runbook](./keycloak-rollen-sync-runbook.md)

## Minimaler Realm-Vertrag

Jeder Tenant-Realm muss mindestens enthalten:

1. einen Realm mit exakt dem in `iam.instances.authRealm` hinterlegten Namen
2. den in `iam.instances.authClientId` hinterlegten OIDC-Client
3. tenant-spezifische Redirect- und Logout-Ziele
4. mindestens einen aktiven Tenant-Admin mit Rolle `system_admin`

Der Mandantenkontext für den Studio-Login stammt aus Host, Registry und Realm. Ein `instanceId`-Claim im Token ist nicht mehr Teil des harten Login-Vertrags.

## Führende Quelle

Die führende Quelle für die Realm- und Client-Zuordnung ist die Instanz-Registry:

- `iam.instances.authRealm`
- `iam.instances.authClientId`
- optional `iam.instances.authIssuerUrl`

Für den operativen Pflegepfad wird dieser Vertrag am Root-Host `https://studio.smart-village.app/admin/instances` geführt.
Die Instanzverwaltung ist damit die operative Control Plane für:

- `authRealm`
- `authClientId`
- tenant-spezifisches OIDC-Client-Secret oder dessen Erzeugung bei `new`
- initialen Tenant-Admin-Bootstrap

Wichtige Regeln:

- das Client-Secret ist write-only und wird in Studio nur verschlüsselt gespeichert
- bei `existing` bedeutet ein leeres Secret-Feld "unverändert lassen"
- bei `new` wird kein Secret als Eingabe erwartet; es wird beim Provisioning erzeugt und danach in Studio gespeichert
- bei `new` werden Realmname sowie Login- und Tenant-Admin-Client-ID serverseitig abgeleitet
- die New-Realm-Baseline enthält kein SMTP-Passwort; dieses wird einmalig direkt in Keycloak gesetzt
- temporäre Admin-Passwörter werden nur für den Bootstrap-/Reset-Vorgang verwendet und nicht gespeichert
- Realm-, Client-, Mapper- und Tenant-Admin-Abgleiche laufen idempotent über den expliziten Provisioning-Pfad

Für die App ist `instanceId` weiterhin der fachliche Mandantenschlüssel. Im Login-Pfad leitet Studio diesen Wert für tenant-spezifische Realms aus dem bereits verifizierten Host-/Registry-/Realm-Scope ab.

## Studio-Workflow

Der vollständige Root-Host-Workflow mit Preflight, Realm-Modus, Plan, Ausführung und Protokoll ist unter [Instanzverwaltung als Keycloak-Control-Plane](./instance-keycloak-provisioning.md) beschrieben.

Direkte Änderungen in Keycloak bleiben für Notfälle möglich, gelten aber nicht als kanonischer Pflegepfad. Die einzige reguläre Ausnahme für neue Realms ist das einmalige Setzen des SMTP-Passworts.

## OIDC-Client `<authClientId>`

### Pflichtwerte

| Feld             | Sollwert                                |
| ---------------- | --------------------------------------- |
| `clientId`       | Wert aus `iam.instances.authClientId`   |
| Client-Typ       | `Confidential`                          |
| Standard Flow    | aktiviert                               |
| Service Accounts | nicht erforderlich für den Login-Client |

### Tenant-spezifische URLs

Für einen Realm `bb-guben` mit Tenant-Host `https://bb-guben.studio.smart-village.app` gilt:

| Feld                        | Sollwert                                                      |
| --------------------------- | ------------------------------------------------------------- |
| `rootUrl`                   | `https://bb-guben.studio.smart-village.app`                   |
| `redirectUris`              | `["https://bb-guben.studio.smart-village.app/auth/callback"]` |
| `webOrigins`                | `["https://bb-guben.studio.smart-village.app"]`               |
| `post.logout.redirect.uris` | `https://bb-guben.studio.smart-village.app/;+`                |

Analog dazu für jeden anderen Tenant-Realm:

- `de-musterhausen` -> `https://de-musterhausen.studio.smart-village.app`

Regel:

- Jeder Tenant-Realm enthält nur seine eigenen Tenant-URLs.
- Root-Host `https://studio.smart-village.app` gehört nicht in tenant-spezifische Client-Konfigurationen.
- Mischkonfigurationen mit Redirects anderer Tenants sind unzulässig.

## Automatische Baseline für neue Realms

Bei `realmMode = new` setzt der Provisioner zusätzlich:

- Login-Theme `sva-kern2` und Realm-Attribut `darkMode=true`
- Internationalisierung ausschließlich mit `de` als unterstützter und standardmäßiger Sprache
- User- und Admin-Events mit sieben Tagen Aufbewahrung; Admin-Event-Details bleiben aus
- Passwort-Reset aktiviert und E-Mail-Verifizierung deaktiviert
- die administrativ geschützten Benutzerprofilattribute `instanceId`, `mainserverUserApplicationId` und `mainserverUserApplicationSecret`
- den `instanceId`-Mapper am Login-Client
- die freigegebenen nicht geheimen SMTP-Werte

Das SMTP-Passwort wird bewusst weder in der Baseline noch in Registry, Snapshot, Status oder Browserantworten gespeichert. Detailstatus und Plan lesen bei Studio-erstellten Realms lediglich den Booleschen Nachweis live nach, ob ein nicht maskierter Passwortwert vorhanden ist; reine Sternmasken gelten nicht als Nachweis. Nach dem Provisioning muss nur dieses Passwort direkt in Keycloak gesetzt und die Verbindung dort getestet werden.

Bei bestehenden Realms prüft der Setup-Plan die Studio-Benutzerprofilfelder ebenfalls. Beim Setup und über „Instanzen → Instanz auswählen → Doctor → Realm anwenden“ ergänzt Studio fehlende Felder für die Instanzzuordnung, Mainserver-Zugangsdaten und die Kennzeichnung des Tenant-Admins. Die Felder sind einwertig und nur für Administratoren les- und schreibbar. Studio liest die Konfiguration nach dem Schreiben erneut, bevor der Lauf erfolgreich abgeschlossen wird.

## Login-Theme

Für neue Realms setzt die Baseline das Login- und E-Mail-Theme `sva-kern2`.

Die zugehörige Repository-Ablage und der Deployment-Pfad sind unter
[Keycloak-Login-Theme `sva-kern2`](../development/keycloak-login-theme-kern2.md)
dokumentiert.

## Claim-Vertrag für Studio

Studio erwartet im Login-/Session-Pfad mindestens:

- `sub`
- Rollen aus `realm_access.roles` und/oder `resource_access`

Der entscheidende Punkt ist:

- Der Tenant-Kontext `instanceId` wird bei Tenant-Hosts aus Registry und Realm-Scope in die Session geschrieben.
- Ein fehlender benutzerbezogener OIDC-Claim `instanceId` blockiert den Login nicht.
- Ein vorhandener, aber widersprüchlicher `instanceId`-Claim ist Konfigurationsdrift und wird fail-closed als Scope-Konflikt behandelt.

## Protocol Mapper

Auf dem Client `<authClientId>` darf pro Tenant-Realm ein Mapper für `instanceId` existieren. Er ist nützlich für Interoperabilität, Exporte und Diagnose, aber kein hartes Login-Gate.

### Sollzustand

| Feld                   | Sollwert                          |
| ---------------------- | --------------------------------- |
| `name`                 | `instanceId`                      |
| `protocol`             | `openid-connect`                  |
| `protocolMapper`       | `oidc-usermodel-attribute-mapper` |
| `user.attribute`       | `instanceId`                      |
| `claim.name`           | `instanceId`                      |
| `jsonType.label`       | `String`                          |
| `id.token.claim`       | `true`                            |
| `access.token.claim`   | `true`                            |
| `userinfo.token.claim` | `true`                            |

### Bedeutung

- Das User-Attribut `instanceId` wird in den OIDC-Claim `instanceId` transformiert.
- Ohne diesen Mapper baut Studio weiterhin eine stabile Tenant-Session aus Host, Registry und Realm auf.
- Wenn der Mapper vorhanden ist, muss sein Claim zum Host-/Realm-Scope passen.

## Benutzervertrag für Tenant-Admins

Ein Tenant-Admin benötigt mindestens:

- `username`
- `email`
- `firstName`
- `lastName`
- `enabled=true`
- sinnvollerweise `emailVerified=true`
- optional User-Attribut `instanceId=<tenant-id>` für Interop und Diagnose

Beispiel für `bb-guben`:

```text
username: admin@example.org
email: admin@example.org
attributes.instanceId = bb-guben
```

Beispiel für `de-musterhausen`:

```text
username: admin@example.org
email: admin@example.org
attributes.instanceId = de-musterhausen
```

### Vorhandenen Benutzer übernehmen

Für einen bestehenden Realm darf `tenantAdminBootstrap.adoptExisting` nur nach
expliziter Prüfung pro Instanz auf `true` gesetzt werden. Studio übernimmt dann
ausschließlich einen unmarkierten Benutzer, dessen normalisierte E-Mail im
Realm eindeutig auf genau diesen Benutzer zeigt. Der konfigurierte Username
ist für die Suche unerheblich; der vorhandene Keycloak-Username bleibt erhalten.
Abweichende oder bereits anderweitig markierte Benutzer bleiben blockiert.
Beim Übernehmen bleiben Passwort, Aktivierungsstatus, fremde Attribute und
sonstige Rollen erhalten; Studio ergänzt seine Ownership-Marker und weist
`system_admin` additiv zu. Ein Passwort-Reset bleibt ein separater Vorgang.

## Rollenvertrag für Tenant-Admins

### Minimaler Standard

Für einen normalen Tenant-Admin im Studio gilt aktuell:

- `system_admin`

Explizit nicht Teil des Minimalstandards:

- `instance_registry_admin`

Begründung:

- `system_admin` reicht für die tenant-lokalen Admin-Funktionen wie Benutzer-, Rollen- und Gruppenverwaltung
- `instance_registry_admin` ist eine Plattformrolle für globale Instanzmutationen und soll nicht automatisch an Tenant-Admins gehen
- Tenant-Zugriffe werden fachlich über Permissions entschieden; `system_admin` ist nur die kanonische Bootstrap-Rolle, nicht das alleinige technische Zugriffsmodell
- Der IAM-Baseline-Reconcile materialisiert alle aktiven tenantweiten Katalogeinträge sowie die Permissions der zugewiesenen Module und bindet sie standardmäßig additiv an `system_admin`.
- Der Reconcile akzeptiert keine freien Permission-Payloads und löscht weder Custom-Rollen noch manuelle Grants; nach Katalogerweiterungen läuft derselbe Vertrag im regulären Studio-Rollout für bestehende Tenants.
- der Root-Host-Provisioning-Pfad unter `/admin/instances` stellt den Tenant-Admin nicht nur in Keycloak sicher, sondern bindet den konfigurierten Bootstrap-User auch lokal in Studio direkt an die Sonderrolle `system_admin`
- derselbe Root-Follow-up-Pfad synchronisiert nur `system_admin` und die IAM-Basis der aktivierten Module; Gruppen wie `admins`, Rollen wie `core_admin` oder modulbezogene `*_admin`-Standardrollen werden dabei nicht mehr automatisch angelegt

### Optionale Zusatzrollen

Nur wenn die jeweilige Funktion tatsächlich benötigt wird, sollen zusätzliche tenantlokale Custom-Rollen manuell angelegt und gezielt mit Permissions ausgestattet werden. Solche Rollen sind bewusst nicht Teil des pauschalen Standard-Bootstraps.

## Anti-Regression-Regel

Tenant-lokale Fachzugriffe dürfen nicht wieder an feste Rollennamen gekoppelt werden, sobald dafür fachliche Permissions existieren.

Das bedeutet konkret:

- neue Tenant-APIs, Router-Guards und UI-Gates prüfen Permissions statt `system_admin`, `app_manager`, `iam_admin` oder ähnlicher Rollennamen
- Root-only-Ausnahmen wie `instance_registry_admin` bleiben auf echte Plattformpfade beschränkt
- Legacy-Rollennamen dürfen als Bootstrap- oder Kompatibilitätsartefakte weiter existieren, tragen aber keine neue Autorisierungssemantik

### Legacy-Hinweis für Bestands-Realms

Für ältere Tenants gilt zusätzlich:

- tenantseitige Altartefakte mit Rolle `instance_registry_admin` werden als Fehlkonfiguration behandelt und sollen über den bereinigten Rollenabgleich beziehungsweise die Datenmigration entfernt oder neutralisiert werden
- `seed:system_admin` bleibt die kanonische tenantseitige Reparaturreferenz für lokale oder operative Rebind-/Repair-Pfade
- frühere Bootstrap-Rollen wie `app_manager`, `editor` oder `designer` dürfen weiter existieren, gelten aber nicht mehr als geschützte Systemrollen

## Technischer Tenant-Admin-Client

Zusätzlich zum menschlichen Tenant-Admin benötigt der technische Tenant-Admin-Client
`iam.instances.tenantAdminClient.clientId` einen eigenen Service-Account im Tenant-Realm.

Ab Keycloak 26.8.2 benötigt dessen Access-Token für die Admin-REST-API den Scope
`kc-admin-api` und die Admin-API-Audience des Tenant-Realms. Der bestätigte
Abgleich verbindet den von Keycloak bereitgestellten Scope als Standard-Scope
mit genau diesem Client und prüft die tatsächliche Zuweisung. Bei einem Server,
der den Scope noch nicht bereitstellt, bleibt die Client-Einrichtung kompatibel.
[Keycloak-Migrationshinweise](https://www.keycloak.org/docs/26.8.4/upgrading/)

Vor dem erfolgreichen Abschluss eines neuen Realms fordert die bestehende
IAM-Probe mit Client-ID und Secret aus der Instanz-Registry ein frisches
Client-Credentials-Token aus dem Tenant-Realm an. Damit liest sie Rollen,
Benutzer und den Login-Client über die Admin-REST-API. Ein fehlgeschlagener
Nachweis blockiert den Abschluss.

### Minimaler Rollenvertrag für den Service-Account

Dem Service-Account des Tenant-Admin-Clients werden mindestens folgende
`realm-management`-Rollen zugewiesen:

- `manage-users`
- `view-users`
- `view-realm`
- `manage-realm`
- `view-clients`

Begründung:

- Die ersten vier Rollen decken tenant-lokales User- und Realm-Rollen-Management ab.
- `view-clients` erlaubt Studio, den referenzierten Login-Client `authClientId`
  im Tenant-Realm read-only zu prüfen und bei Passwort-Setup-Mails als
  Redirect-Ziel zu referenzieren.
- `create-client` und `manage-clients` sind nicht zulässig. Clientmutationen
  und Secret-Rotation bleiben ausschließlich beim Provisioner.
- Die Prüfung liest direkte und effektive Rollen getrennt. Direkt sind nur die
  fünf Sollrollen erlaubt; effektiv zusätzlich `query-users`, `query-groups`
  und `query-clients`, die Keycloak daraus als Composite-Rollen ableitet. Jede
  andere effektive Rolle lässt Provisioning und Audit fail-closed fehlschlagen
  und wird nicht automatisch aus ihrer Zuweisungsquelle entfernt.

Nicht Ziel dieses Vertrags:

- globale Plattformrechte
- `realm-admin`
- Identity-Provider- oder Event-Administration

## Alias-Regel

Studio akzeptiert aktuell zusätzlich den Realm-Rollen-Alias:

- `Admin` -> `system_admin`

Das ist ein Kompatibilitätspfad, vor allem für externe oder ältere Realm-Konfigurationen.
Für neue Tenant-Realms soll direkt `system_admin` verwendet werden.

## Prüfliste pro Tenant-Realm

Vor Freigabe eines Tenant-Realm müssen mindestens diese Punkte erfüllt sein:

1. `iam.instances.authRealm` zeigt auf den korrekten Realm
2. `iam.instances.authClientId` zeigt auf den korrekten Login-Client
3. `rootUrl`, `redirectUris`, `webOrigins` und `post.logout.redirect.uris` passen exakt zum Tenant-Host
4. ein Tenant-Admin existiert mit:
   - Rolle `system_admin`
   - ohne Rolle `instance_registry_admin`
5. das Tenant-Client-Secret ist bei `existing` mit der Registry abgeglichen oder wurde bei `new` erfolgreich erzeugt und zurückgeschrieben
6. bei `new` entsprechen Theme, Sprache, Events, Benutzerprofil, Mapper und nicht geheime SMTP-Werte der Baseline
7. das SMTP-Passwort wurde direkt in Keycloak gesetzt und dort operativ getestet

Zusätzlich sichtbar, aber nicht login-blockierend:

- Protocol Mapper `instanceId`
- `attributes.instanceId = <instanceId>` am Tenant-Admin

## Operativer Freigabehinweis

Für den täglichen Betrieb gilt:

- Die Realm-Existenz oder ein erfolgreiches Provisioning allein reichen nicht als Freigabe.
- Eine Instanz ist erst dann betriebsbereit, wenn die Detailseite unter `/admin/instances/<instanceId>` alle login-blockierenden Prüfpunkte grün zeigt. Optionale Interop-Hinweise dürfen als Warnung sichtbar bleiben.
- Bei bestehenden Realms ist Secret-Drift der häufigste verbleibende Fehler. Der Standard-Fix ist `Rotate client secret`.

Die vollständige Root-Host-Bedienfolge steht unter [Instanzverwaltung als Keycloak-Control-Plane](./instance-keycloak-provisioning.md).

## Traceability-Matrix für Studio-Felder und Keycloak-Artefakte

Die folgende Matrix ist die schlanke Referenz dafür, welche Eingaben in Studio zu welchen Keycloak-Artefakten führen. Sie dient als gemeinsame Grundlage für UI, Registry, Worker und Statusanzeige.

| Studio-/Registry-Feld                                 | Keycloak-Ziel                                                        | Erwarteter Zustand                                                                                                                                                                   |
| ----------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `realmMode` + `authRealm`                             | Realm                                                                | `existing`: Realm existiert bereits. `new`: Realm darf angelegt werden.                                                                                                              |
| `authClientId`                                        | OIDC-Client                                                          | Client existiert im Tenant-Realm.                                                                                                                                                    |
| `instanceId` + `parentDomain`                         | `rootUrl`, `redirectUris`, `webOrigins`, `post.logout.redirect.uris` | Alle URLs zeigen ausschließlich auf den Tenant-Host.                                                                                                                                 |
| `instanceId`                                          | Protocol Mapper `instanceId`                                         | Optionales Interop-Artefakt; Claim wird in ID-, Access- und Userinfo-Token ausgegeben, ist aber kein Login-Gate.                                                                     |
| New-Realm-Baseline                                    | Realm-Einstellungen und Benutzerprofil                               | Theme, Dark Mode, `de`, Events, Recovery und Studio-Attribute entsprechen der serverseitigen Baseline.                                                                               |
| New-Realm-Baseline                                    | SMTP-Konfiguration                                                   | Nicht geheime Werte werden automatisch gesetzt; nur das Passwort wird anschließend direkt in Keycloak gepflegt.                                                                      |
| `authClientSecret`                                    | Client-Secret                                                        | `existing`: Das in der Registry gespeicherte Secret entspricht dem aktiven Keycloak-Secret. `new`: Das Secret wird beim Provisioning erzeugt und danach in der Registry gespeichert. |
| `tenantAdminBootstrap.username`                       | Tenant-Admin-User                                                    | User existiert.                                                                                                                                                                      |
| `tenantAdminBootstrap.firstName`, `lastName`, `email` | Tenant-Admin-Userprofil                                              | Stammdaten sind auf dem User gepflegt.                                                                                                                                               |
| `tenantAdminBootstrap.username`                       | Realm-Rolle `system_admin`                                           | Rolle ist zugewiesen.                                                                                                                                                                |
| `tenantAdminBootstrap.username`                       | Realm-Rolle `instance_registry_admin`                                | Rolle ist nicht zugewiesen.                                                                                                                                                          |
| `instanceId` + `tenantAdminBootstrap.username`        | User-Attribut `instanceId`                                           | Optionales Interop-/Diagnoseartefakt; Abweichungen blockieren den Login nicht.                                                                                                       |

Fehlende Pflichtpunkte verhindern die Login-Bereitschaft. Fehlende optionale Interop-Artefakte bleiben als Diagnosehinweis sichtbar.

## Smoke-Nachweis

Ein Realm gilt erst dann als betriebsbereit, wenn zusätzlich folgende Nachweise grün sind:

1. `GET https://<instanceId>.studio.smart-village.app/auth/login`
   - Redirect auf `/realms/<instanceId>/...`
2. erfolgreicher Login im Tenant-Realm
3. `/auth/me` liefert:
   - `sub`
   - `instanceId = <instanceId>`
   - erwartete Rollen

## Typische Fehlbilder

| Symptom                                                            | Wahrscheinliche Ursache                                               |
| ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Login landet im richtigen Realm, aber Studio verhält sich wie Root | Registry-/Realm-Auflösung oder Session-Scope prüfen                   |
| Login endet mit Scope-Konflikt                                     | vorhandener `instanceId`-Claim widerspricht Host-/Realm-Scope         |
| Tenant-Admin sieht globale Instanzverwaltung                       | Rolle `instance_registry_admin` versehentlich vergeben                |
| Logout springt auf fremden Tenant oder Root                        | `post.logout.redirect.uris` oder `rootUrl` zu breit konfiguriert      |
| Redirect nach Login zeigt falschen Host                            | `redirectUris` oder Realm-/Client-Zuordnung in `iam.instances` falsch |

## Verweise

- [Runtime-Profile für Lokal, Builder und Remote-Betrieb](../development/runtime-profile-betrieb.md)
- [Swarm-Deployment-Runbook](./swarm-deployment-runbook.md)
- [Keycloak Service-Account Setup für IAM-User- und Rollen-Management](./keycloak-service-account-setup-iam.md)
- [IAM-Acceptance-Runbook für die Paketabnahme](./iam-acceptance-runbook.md)

## Tenant ordinary-login MFA

Tenant administrators use **Authentication policy** under user administration
(`/admin/users/authentication-policy`). The server requires the generic tenant
permission `iam.authenticationPolicy.manage`; the tenant `system_admin` baseline
includes it. Root provisioning authority alone does not authorize this tenant
mutation. The API derives the instance from the authenticated session and rejects
caller-supplied instance identifiers.

The `optional` default permits password-only login without an enrolled factor.
Users may enroll OTP through the existing Keycloak account security process;
subsequent ordinary logins challenge an enrolled factor. `required` enforces OTP
or OTP enrollment for existing and new users. Returning to optional preserves
credentials. MFA policy belongs to the instance's uniquely assigned realm, not
to tenant-local organisation records.

Saving commits desired mode, revision, audit event and a queued existing Keycloak
provisioning run in one scoped transaction. The UI displays the last verified
applied mode separately. Pending and failed changes must not be interpreted as
successful enforcement. Retry by saving again after addressing the run diagnostic;
optimistic revision checks prevent overwriting concurrent edits. The worker uses
the existing per-instance lock, run claim/recovery, and a revision/run fence before
recording verification. There is no second scheduler or tenant-held provider secret.

The provisioner manages `studio-login-mfa-v1-optional` and
`studio-login-mfa-v1-required`, the realm browser binding, enabled non-default
`CONFIGURE_TOTP`, `acr.loa.map` entries `pwd: 1` / `mfa: 2`, and ACR token mappers
on Studio and registered browser-capable plugin clients. Client default ACR is
`pwd` for optional and `mfa` for required. Cookie/password identity authentication
is followed by the policy's OTP phase; a cookie cannot bypass required OTP.
Das Login-Profil verwendet getrennte LoA-Stufen für Passwort und MFA. Bei optionaler MFA ist ein Passwortlogin gültig. Bei vorgeschriebener MFA fordert Keycloak den zweiten Faktor beim Login. SSF-Aufzeichnungsaktionen verwenden die bestehende gültige Sitzung.

Existing administrator-managed realm/browser-client bindings produce
`LOGIN_MFA_BINDING_CONFLICT`; they are not overwritten. Review and explicitly
return the relevant binding to the default `browser`/inherited binding before
retrying if Studio should manage it. Unrelated realm attributes, other clients,
and enrolled credentials remain intact. Required policy applies to subsequent
browser authentication; existing access tokens retain their existing lifetime.
Der genehmigte Change `remove-sensitive-action-reauthentication` ersetzt die frühere SSF-Prüfung auf frische MFA. Das Alter der Anmeldung und fehlende optionale Angaben zu `acr` oder `auth_time` sperren berechtigte Aktionen nicht.

The existing provisioner service identity needs target-realm authentication-flow,
required-action and realm-setting management (`manage-realm` plus read visibility),
and its existing client/mapper write capability. Verify the actual provisioner
credential against these operations; `create-realm` alone is insufficient. Do not
add grants to the tenant IAM service account for MFA. Provider denial or read-back
mismatch leaves a failed run and retains the last verified applied mode.

For factor replacement, use Keycloak's account security page while a valid factor
is available. For a lost factor, an authorized Keycloak administrator must follow
the existing identity-verification/recovery process, reset the affected OTP
credential and require `CONFIGURE_TOTP`; required mode still forces re-enrollment.
Revoke compromised sessions as part of that established recovery process.

The flow configuration was checked against Keycloak 26.7.2. Re-run the disposable
real-browser MFA integration matrix after provider upgrades, including optional password SSO, voluntary and required enrollment, both browser clients, session continuity, policy reversal and retries.
Keycloak's [step-up authentication documentation](https://www.keycloak.org/docs/26.7.0/server_admin/index.html)
and [26.7.2 LoA authenticator implementation](https://github.com/keycloak/keycloak/blob/26.7.2/services/src/main/java/org/keycloak/authentication/authenticators/conditional/ConditionalLoaAuthenticator.java)
describe the conditional-flow callbacks and zero-age behavior used here.

Run the owning browser test only against disposable loopback Keycloak 26.7.2:

```sh
RUN_KEYCLOAK_MFA_INTEGRATION=1 \
KEYCLOAK_MFA_TEST_BASE_URL=http://127.0.0.1:<disposable-port> \
pnpm nx run auth-runtime:test:unit \
  --skipNxCache \
  --testFiles=src/keycloak-admin-client/login-mfa.keycloak.integration.test.ts
```

Supply disposable bootstrap administrator credentials through
`KEYCLOAK_MFA_TEST_ADMIN_USERNAME` / `KEYCLOAK_MFA_TEST_ADMIN_PASSWORD` if they
differ from the synthetic fixture defaults in the test. Install Playwright
Chromium, or set `KEYCLOAK_MFA_TEST_BROWSER_EXECUTABLE`. The test rejects
non-loopback targets and creates/removes its own prefixed realms and provisioner
client. It must never target production. No runtime dependency is added by this test.

## SSF-Aufzeichnungsverwaltung

Für die Aufzeichnungsverwaltung benötigt der SSF-Mandanten-Realm das SSF-Keycloak-Image mit dem Provider `RecordingExchangeAssuranceMapper`. Die Referenzimplementierung bindet ihn an Keycloak 26.8.1. App und Provisioner verwenden dieselbe Gateway-Audience aus `SVA_STUDIO_SSF_GATEWAY_AUDIENCE` (Standard `ssf-frontend`). Die App benötigt außerdem den reinen HTTPS-Origin in `SVA_STUDIO_SSF_CONTROL_PLANE_BASE_URL`. Dieser Origin kann allein für die Aufzeichnungsverwaltung verwendet werden. Für den optionalen maschinellen Sitzungswiderruf müssen zusätzlich `SVA_STUDIO_SSF_CONTROL_PLANE_TOKEN_URL` und `SVA_STUDIO_SSF_CONTROL_PLANE_CLIENT_SECRET` gemeinsam gesetzt sein.

Der SSF-Login-Abgleich konfiguriert am verwalteten vertraulichen Studio-Mandantenclient den Standard-Token-Exchange, die Ziel-Audience und die Mapper für `studio_tenant_id`, `ssf_permissions` und die verifizierte Sitzungssicherheit. Nur die administrative Projektion pflegt die beiden Benutzerattribute. Der Exchange bindet das Ausgabetoken an die ursprüngliche Benutzerkennung, Sitzung, optionale Authentifizierungsstufe und optionale Anmeldezeit. Das Gateway prüft für jede Aktion die Berechtigung und die Gültigkeit des Tokens. Für Besitznachweise gilt weiterhin die eigene Vorbereitungsfrist. Ein Cross-Realm-Token ist für diesen Ablauf ungeeignet. Bei `ssf_recording_exchange_provisioning_unavailable` zuerst Client-Zuordnung, Provider-Version und Adminrechte prüfen und den vorhandenen SSF-Login-Abgleich erneut ausführen.

Für die Schlüsselverwaltung ist `ssf.configuration.tenant.manage` erforderlich. Zugänge dürfen nur mit ausdrücklich zugewiesenem `ssf.recording.access.transfer` übertragen werden. Die Rolle `system_admin` erhält dieses Recht ausschließlich bei eigener Vergabe. Die Person exportiert die Organisationsschlüsseldatei vor Aktivierung und verwahrt auch frühere Versionen. Eine Richtlinienaktivierung allein bestätigt weder eine aktive Organisationsversion noch die Verfügbarkeit eines persönlichen Schlüssels.
