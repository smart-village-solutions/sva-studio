# Public-Waste-Web-Release-Runbook

Dieses Runbook beschreibt den isolierten Releasepfad für die öffentliche
Webversion des Abfallkalenders. Es gilt nur für
`apps/public-waste-calendar-web` und darf den normalen Studio-Stack nicht
mitverändern.

## Zielbild

- eigenes Image: `ghcr.io/smart-village-solutions/public-waste-calendar-web`
- eigene Stacks: `web-waste-calendar` (Prignitz) und `web-waste-calendar-frankfurt-oder` (Frankfurt (Oder))
- eigene Compose-Datei: `deploy/portainer/docker-compose.public-waste.yml`
- eigener Workflow: `.github/workflows/public-waste-web-release.yml`
- eigener Trigger: Git-Tag `waste-web-vX.Y.Z`

## Führende Laufzeitvariablen in Portainer

Diese Variablen werden im Portainer-Stack gepflegt:

- `PUBLIC_WASTE_IMAGE_TAG`
- `PUBLIC_WASTE_PUBLIC_HOST`
- `PUBLIC_WASTE_BASE_URL`
- `PUBLIC_WASTE_INSTANCE_ID`
- `PUBLIC_WASTE_DATABASE_URL`
- `PUBLIC_WASTE_SCHEMA_NAME`

`PUBLIC_WASTE_CONFIG_JSON` ist kein produktionsführender Vertrag mehr. Der
Wert darf nur für lokale Entwicklung oder Legacy-Kompatibilität bestehen
bleiben.

Die E-Mail-Erinnerung wird aus `public.waste_settings` der zugehörigen
Waste-Tenant-Datenbank gelesen. Vor der Aktivierung muss der Studio-Rollout die
Tenant-Migration `20261018_01_add_waste_email_reminder_settings` angewandt
haben. Nach dem Rollout der Studio- und Public-Waste-Version die bereits
gespeicherten Waste-Einstellungen in Studio einmal erneut speichern, damit
Konfiguration und Signierschlüssel in die Tenant-Datenbank projiziert werden.
Fehlt die Projektion, ihr Signierschlüssel oder der Datenbankzugriff, bleiben
Anmeldung und Reminder-Seiten auch bei gesetzter Legacy-Umgebungsvariable
deaktiviert.
Danach die Anmeldemöglichkeit an einem Standort mit aktivierter
E-Mail-Fraktion und eine echte Double-Opt-In-Mail prüfen.

Die Public-Waste-Version mit individuellen E-Mail-Zeiten setzt die zentrale
Migration `0127_waste_email_reminder_timing`, die Tenant-Migration
`20261203_01_add_waste_email_reminder_timing` und einen Studio-Worker voraus,
der die gespeicherten Zeiten auswertet. Erst danach die Public-Waste-Version
ausrollen. Bereits gespeicherte individuelle Zeiten erfordern auch bei einer
Rücknahme der Public-Waste-Version einen kompatiblen Studio-Worker.

`PUBLIC_WASTE_DATABASE_URL` muss die vom Waste-Provisionierer für
`PUBLIC_WASTE_INSTANCE_ID` abgeleitete Public-Runtime-Rolle und genau die
zugehörige tenantbezogene Datenbank verwenden. `PUBLIC_WASTE_SCHEMA_NAME` ist
fest `public`. Die Runtime lehnt abweichende Rollen, Datenbanken und Schemas
beim Bootstrap fail-closed als `public_waste_config_invalid` ab; dadurch kann
eine falsch zugeordnete Konfiguration keine Daten eines anderen Tenants
freigeben.

PDF-Logo und Kontaktblock werden bevorzugt aus `public.waste_settings` der
Waste-Tenant-Datenbank gelesen. Der Legacy-Fallback auf die zentrale
Schnittstellenverwaltung wird nur mit einer ausdrücklich konfigurierten
`IAM_DATABASE_URL` verwendet; `PUBLIC_WASTE_DATABASE_URL` und die übergebene
Waste-Verbindung ersetzen diese niemals. Ohne IAM-Verbindung werden fehlende
Felder direkt aus `PUBLIC_WASTE_PDF_BRANDING_ASSET_URL` und
`PUBLIC_WASTE_PDF_CONTACT_BLOCK` ergänzt. Die öffentliche Runtime benötigt für
die PDF-Erzeugung keine zusätzliche IAM-Verbindung.

Die deutschen Vorlagentexte stammen aus dem gemeinsamen PDF-Katalog in
`@sva/waste-management-contracts`. Die öffentliche Runtime ergänzt für
`bb-frankfurt-oder` den lokalen Legendeneintrag „Feiertagsregelung“.
Der gemeinsame Übersetzer fällt für alle übrigen Schlüssel auf den
deutschen PDF-Katalog zurück. Der Standardtext für verschobene
Abholtermine lautet „Ausweichtermin“.

## Voraussetzungen in GitHub

Für den Releaseworkflow werden mindestens diese GitHub-Konfigurationen
benötigt:

- Secret `QUANTUM_API_KEY`
- Variable `QUANTUM_HOST`
- Variable `QUANTUM_ENDPOINT_ID`
- Variable `PUBLIC_WASTE_STACK_NAME`
- Variable `PUBLIC_WASTE_BASE_URL`

Empfohlener Wert für `PUBLIC_WASTE_STACK_NAME`:

- `web-waste-calendar`
- `web-waste-calendar-frankfurt-oder`

## Normaler Releasepfad

1. Änderungen für `public-waste-calendar-web` auf `main` bringen.
2. Vor dem Web-Tag die Tenant-Migration `20261123_01_allow_waste_subscription_address_redaction` über den [Studio-Rollout](../guides/studio-rollout-process.md) bereitstellen. Für jeden Zielstack `PUBLIC_WASTE_INSTANCE_ID` der zugehörigen Mandantendatenbank zuordnen und dort lesend den [Migrationsstand und die Schema-Voraussetzungen](#migrationsnachweis-für-die-abmeldung) prüfen. Fehlt ein Nachweis, den Web-Release anhalten.
3. SemVer-Tag erzeugen, zum Beispiel `waste-web-v1.2.3`.
4. Tag pushen.
5. GitHub baut und publiziert das Image `ghcr.io/smart-village-solutions/public-waste-calendar-web:v1.2.3` genau einmal.
6. Jeder Deploy-Job gleicht den Swarm-Zielknoten des eigenen Stacks mit dessen Compose-Datei ab. Auf diesem Knoten lädt er das Image bei Bedarf über die im Workflow ausgewählte authentifizierte GHCR-Registry des Endpoints vor und verifiziert den veröffentlichten Build-Digest.
7. Die Jobs aktualisieren in Portainer jeweils `PUBLIC_WASTE_IMAGE_TAG=v1.2.3` ihres Zielstacks und warten auf laufende Swarm-Replikate mit dem erwarteten Image. Ein Rollback oder eine ausbleibende Übernahme macht den Zieljob rot.
8. Anschließend prüft jeder Zieljob seine eigene Basis-URL mit `/health/live`, `/` und `/api/public-waste/selection`.
9. Pro Zielstack an der jeweiligen öffentlichen Basis-URL bei aktivem Erinnerungsdienst mit einem dafür vorgesehenen Test-Abo den Abmeldelink öffnen. Die Bestätigungsseite muss beim ersten und beim wiederholten Aufruf erscheinen. Das Abo muss anschließend den Status `unsubscribed` haben, und `email` sowie `email_hash` müssen beide `NULL` sein. Den fachlichen Nachweis getrennt von den HTTP-Smokes dokumentieren. Wenn der Erinnerungsdienst deaktiviert ist, den fachlichen Smoke vor seiner nächsten Freigabe durchführen.

Der Releasehelfer liest vor der Stack-Auswahl die Swarm-ID über den konfigurierten Docker-Endpoint und fragt ausschließlich dessen Swarm-Stacks ab. Ohne lesbare Swarm-ID bricht er vor jedem Update ab. Zielstack und Endpoint-Zuordnung werden weiterhin getrennt geprüft; der Release ändert ausschließlich den Image-Tag des gewählten Stacks.

Ein Fehlschlag eines Zieljobs macht den Release rot. Ein bereits erfolgreich aktualisierter anderer Zielstack bleibt unverändert auf dem neuen Tag; ein Rollback oder Retry erfolgt anschließend nur nach der Ursacheanalyse gezielt für den betroffenen Stack.

### Migrationsnachweis für die Abmeldung

Pro Zieldatenbank mit der berechtigten Betriebsrolle den Eintrag `20261123_01_allow_waste_subscription_address_redaction` in `public.sva_waste_schema_migrations` zurücklesen. Zusätzlich in `information_schema.columns` prüfen, dass `email` und `email_hash` in `public.waste_email_reminder_subscriptions` `NULL` zulassen. Der validierte Constraint `waste_email_reminder_subscriptions_live_address_check` muss in `pg_constraint` vorliegen und beide Felder für `pending` und `active` weiterhin verlangen. Den Nachweis mit Zielstack und Instanz-ID festhalten. Datenbankverbindungen, Adressen und Abmeldelinks aus der Evidenz heraushalten.

## Kanonische Domain umstellen

Eine Domainumstellung verändert ausschließlich den Host und die kanonische
Basis-URL des vorhandenen tenantgebundenen Stacks. Vor dem Cutover muss der
neue DNS-Name auf den produktiven Ingress zeigen. Der Helfer prüft die erwartete
Instanz und erhält Image-Tag, Datenbankverbindung sowie alle weiteren
Stackvariablen unverändert. Für die automatische Ausstellung des neuen
Einzelzertifikats bindet der Router explizit den vorhandenen Traefik-Resolver
`default` ein:

```bash
PUBLIC_WASTE_EXPECTED_INSTANCE_ID=bb-prignitz \
PUBLIC_WASTE_STACK_NAME=web-waste-calendar \
PUBLIC_WASTE_TARGET_HOST=prignitz.abfallkalender.pro \
pnpm exec tsx scripts/ops/public-waste/portainer-domain-cutover.ts
```

Nach dem Stack-Update müssen das GitHub Environment `web-waste-calendar`, die
Instanzkonfiguration `calendarWebUrl` und die Reminder-`publicBaseUrl` dieselbe
kanonische Basis-URL verwenden. DNS, TLS, `/health/live`,
`/api/public-waste/selection` und ein realer Kalenderabruf sind anschließend
getrennt zu prüfen.

Die beiden internen Waste-Felder werden über den regulären, tenantgebundenen
Settings-Endpunkt umgestellt. Der Helfer liest zuerst die vollständige aktuelle
Konfiguration, ändert ausschließlich `calendarWebUrl` und
`emailReminderConfig.publicBaseUrl` und verifiziert beide Werte nach dem
Schreiben. Instanz-ID, ausgewählte Schnittstelle und vorhandene
Reminder-Konfiguration werden fail-closed geprüft. Der Session-Cookie wird über
ein lokales Secret-Kommando bezogen und weder als Argument noch in der Ausgabe
offengelegt:

```bash
STUDIO_WASTE_BASE_URL=https://studio.smart-village.app \
PUBLIC_WASTE_EXPECTED_INSTANCE_ID=bb-prignitz \
PUBLIC_WASTE_TARGET_BASE_URL=https://prignitz.abfallkalender.pro \
STUDIO_WASTE_SESSION_COOKIE_COMMAND='["security","find-generic-password","-a","sva-studio-waste","-s","sva-studio-waste-production-cookie","-w"]' \
pnpm exec tsx scripts/ops/public-waste/studio-settings-domain-cutover.ts
```

Der Secret-Eintrag enthält den vollständigen `Cookie`-Headerwert einer
berechtigten, aktiven Studio-Sitzung. Er ist kurzlebig zu halten und nach dem
Cutover zu entfernen. Direkte Änderungen an
`iam.instance_external_interfaces.public_config` sind kein zulässiger
Betriebsweg.

Beispiel:

```bash
git tag waste-web-v1.2.3
git push origin waste-web-v1.2.3
```

## Lokale Vorab-Prüfungen

Vor Änderungen am Releasepfad oder bei Betriebsanpassungen sind mindestens
diese Checks sinnvoll:

```bash
pnpm exec vitest run scripts/ops/public-waste/portainer-release.test.ts
pnpm exec vitest run scripts/ops/public-waste/studio-settings-domain-cutover.test.ts
pnpm exec tsc -p tsconfig.scripts.json --noEmit
pnpm nx run public-waste-calendar-web:build
docker compose --env-file config/runtime/public-waste.vars.example -f deploy/portainer/docker-compose.public-waste.yml config
docker build -f deploy/portainer/Dockerfile.public-waste -t public-waste-calendar-web:dev .
```

## Rollback

Rollback folgt bewusst demselben einfachen Tag-Modell:

1. Den vorherigen funktionierenden SemVer-Tag bestimmen.
2. `PUBLIC_WASTE_IMAGE_TAG` im Portainer-Stack auf diesen Tag zurücksetzen.
3. Den Stack erneut deployen.
4. Smoke-Checks erneut ausführen.

Beispiel:

- fehlerhafte Version: `v1.2.3`
- Rollback-Ziel: `v1.2.2`

Dann in Portainer:

- `PUBLIC_WASTE_IMAGE_TAG=v1.2.2`

## Betriebsgrenzen

- Der Waste-Web-Workflow darf weder `SVA_IMAGE_TAG` noch `SVA_IMAGE_REF` oder `SVA_IMAGE_DIGEST` verändern.
- Die Stacks `web-waste-calendar` und `web-waste-calendar-frankfurt-oder` dürfen nicht aus dem Studio-Stack abgeleitet werden.
- Jeder Deploy-Job ist an genau ein GitHub-Environment gebunden und verwendet weder Variablen noch Secrets des anderen Zielstacks.
- Änderungen an diesem Pfad betreffen nur die öffentliche Abfallkalender-Webversion, nicht das normale Studio.

## Referenzen

- `../../deploy/portainer/docker-compose.public-waste.yml`
- `../../deploy/portainer/Dockerfile.public-waste`
- `../../config/runtime/public-waste.vars.example`
- `../../scripts/ops/public-waste/portainer-release.ts`
- `../../.github/workflows/public-waste-web-release.yml`
