# 03 Kontext und Scope

## Zweck

Dieser Abschnitt beschreibt Systemgrenzen, externe Schnittstellen und den
aktuellen fachlich-technischen Scope.

## Mindestinhalte

- Fachlicher Scope und Out-of-Scope
- Kontextsicht mit externen Systemen und Integrationen
- Verantwortungsgrenzen (intern/extern)

## Aktueller Stand

### Fachlicher Kontext (nur Kontext)

Im Produktkontext adressiert SVA Studio die Verwaltung strukturierter Inhalte, Instanz- und IAM-Konfigurationen sowie ausgewählter Fachmodule für die Smart Village App und angrenzende Kanäle (Headless/API-first).
Der aktuelle Repo-Ist-Stand ist kein reines Fundament mehr: Neben Routing, Auth, Observability und Betriebsartefakten sind produktive Admin-Flächen für IAM, Instanzen, Medien, Mainserver-Content-Plugins und Waste-Management sowie eine separate öffentliche Waste-Weboberfläche umgesetzt.

### In Scope (IST)

- Web-App `sva-studio-react` mit TanStack Start
- Öffentliche Web-App `public-waste-calendar-web` als eigenständige, iFrame-taugliche Bürgeroberfläche für Abfallkalenderdaten
- Öffentliche, statische Web-App `project-report` für die read-only Projektstatusdarstellung über GitHub Pages; Bearbeitung ist ausschließlich im lokalen Entwicklungskontext möglich
- Zentrales Routing (`@sva/core`, `@sva/routing`, `@sva/plugin-...`-Routen)
- Auth-BFF-Endpunkte (`/auth/login`, `/auth/callback`, `/auth/me`, `/auth/logout`)
- Session-Verwaltung mit Redis und verpflichtender Token-Verschlüsselung
- IAM-Admin- und Governance-Flächen inklusive Rollen, Gruppen, DSR, Kontoregeln und Tenant-IAM-Diagnostik
- Instanz-Registry und Provisioning-Control-Plane für Root-Host-Administration
- Hostseitiges Medienmanagement über `/admin/media` mit S3-/MinIO-kompatibler Storage-Anbindung
- Per-User-Integration zum externen SVA-Mainserver über `@sva/sva-mainserver`
- Statische Workspace-Plugins `categories`, `news`, `events`, `poi` und `waste-management`
- Hostgeführte Mainserver-Fassaden für News, Events, POI und Kategorien
- Hostgeführte Waste-Fassade `/api/v1/waste-management/*`, generische Plugin-Jobpfade und Mainserver-Sync für `wasteTypes`
- Instanzgebundene Mainserver-Endpunktkonfiguration in der Studio-Datenbank
- Öffentliche Read-, PDF- und iCal-Pfade der Waste-Web-App mit eigener Node-Runtime
- Öffentlicher, ausschließlich lesender Waste-Ortskatalog, der bestehende Abholorte ohne Datenänderung mit direkt nutzbaren Kalenderparametern projiziert
- Öffentliche Write-Pfade der Waste-Web-App ausschließlich für E-Mail-Erinnerungen mit Double-Opt-In, Abmeldung und Waste-eigener Reminder-Outbox
- `@sva/server-runtime` und `@sva/monitoring-client` für Logging, OTEL und lokale Monitoring-Stacks

### Out of Scope (in diesem Repo)

- Betrieb und Quellcode des externen IdP (Keycloak Realm/Server)
- Mobile App / externe Konsumenten
- Vollständige Fachverfahren-Integrationen außerhalb der aktuell angebundenen Mainserver-, Waste- und IAM-Domänen
- Allgemeines Runtime-Loading installierter Plugin-Distributionen; der produktive Host nutzt weiterhin einen statischen Workspace-Katalog
- Allgemeine öffentliche Schreibpfade für Bürgerflows außerhalb des E-Mail-Erinnerungsdienstes; die Waste-Web-App bleibt gegenüber den fachlichen Waste-Stammdaten weiterhin schreibgeschützt

### Externe Nachbarsysteme

- OIDC Provider (per `openid-client`)
- SVA-Mainserver mit OAuth2-Token-Endpunkt und GraphQL-API
- MinIO als S3-kompatibler Objektspeicher für hostseitige Medienoriginale und Varianten
- Redis (lokal/extern)
- OTEL Collector, Loki, Prometheus, Grafana, Alertmanager

Konzept-Referenz (Kontext): `concepts/konzeption-cms-v2/01_Einleitung/Einleitung.md`

### Ergänzung 2026-07: Lokale MCP-Control-Plane

Der lokale stdio-MCP-Server ist ein externer Operator-Client der Studio-API. Er darf Instanzen lesen, diagnostizieren und abhängig vom Action-Scope mutieren, besitzt aber keine direkte Datenbank- oder Keycloak-Admin-Anbindung. Keycloak stellt in den Root-Realms `studio-dev`, `studio-staging` und `sva-studio` getrennte Maschinenidentitäten bereit. Studio bleibt die einzige Autorisierungs-, Audit-, Idempotenz- und Fehlergrenze. Lokale Credential-Ablage und der Codex-Prozess liegen außerhalb des Studio-Deployments; ihr sicherer Betrieb ist im [MCP-Betriebsleitfaden](../operations/studio-instance-mcp-betrieb.md) beschrieben.

### Verantwortungsgrenzen

- Repo verantwortet App-, Routing-, Auth-, IAM-, Instanz-, Plugin-, Mainserver-, Waste- und Doku-Logik
- Die öffentliche Abfallkalender-App bleibt fachlich im selben Repo, aber technisch von der Studio-Admin-Oberfläche getrennt und nutzt dafür nur app-lokale Auswahl-, Kalender- und Präferenzlogik.
- Die öffentliche Abfallkalender-App nutzt für ihren Serverpfad bewusst generische Verträge aus `@sva/core`, Waste-Fachverträge aus `@sva/waste-management-contracts` und Repository-Zugriffe aus `@sva/data-repositories`, bleibt aber deploy- und UI-seitig von `sva-studio-react` getrennt.
- Der öffentliche E-Mail-Erinnerungsdienst bleibt fachlich Teil von Waste: CTA, Formular, Double-Opt-In, Tokenseiten, Reminder-Materialisierung und Outbox liegen im Waste-Kontext; technische SMTP- oder Provider-Credentials liegen dagegen ausschließlich in der zentralen Schnittstelle `mail_transport`.
- Der eigentliche Mailversand ist bewusst an eine separate Dispatch-App oder einen äquivalenten Runtime-Adapter anschließbar; Studio und Public-Waste-App materialisieren dafür nur transportagnostische Versandaufträge.
- Repo verantwortet die serverseitige Delegation an den externen SVA-Mainserver, aber nicht dessen Betrieb, Schema oder Berechtigungsmodell
- Browser, React-Hooks und UI-Komponenten sprechen nie direkt mit dem externen Mainserver; alle Aufrufe laufen über serverseitige Studio-Bausteine
- Browser, Plugins und Fachmodule sprechen nie direkt mit MinIO oder S3-kompatiblen Clients; Medienzugriffe laufen über hostseitige Media-Endpunkte und interne Storage-Ports
- Browser der öffentlichen Abfallkalender-App sprechen weder das Studio-Plugin noch eine Datenbank direkt an; die öffentliche Runtime kapselt Auswahlfluss, Kalenderprojektion, Präferenz-Cookie sowie PDF- und iCal-Exportpfade lokal in `apps/public-waste-calendar-web` und greift mit der eingeschränkten Public-Rolle exakt ihrer kanonischen Tenant-Datenbank zu.
- Die öffentliche Runtime liest die vom Studio gespeicherte E-Mail-Erinnerungskonfiguration samt Signierschlüssel aus `public.waste_settings` derselben Tenant-Datenbank. Ohne gültige Projektion bleibt die öffentliche Anmeldung geschlossen; SMTP-Zugangsdaten verbleiben in der zentralen Mail-Transport-Schnittstelle.
- Externe Kalenderverbraucher laden über `/api/public-waste/locations` nur aktive, bereits öffentlich auswählbare Adresswerte. Das Mapping `Region -> municipality` und `Ort -> district` bleibt eine lesende Ausgabeprojektion; fehlende Regionen werden sichtbar als unvollständig ausgegeben und weder ergänzt noch persistiert.
- Keycloak bleibt autoritative Quelle für per-User hinterlegte Mainserver-Credentials. Die Studio-DB hält zusätzlich instanzbezogene Endpunktkonfiguration sowie verschlüsselte organisationsgebundene Credentials, Provisioning-Zustand und DataProvider-Bindung.
- Organisations-Provisioning verwendet einen realen zweckgebundenen Keycloak-Account, bleibt aber nach dem lokalen Organisations-Commit ein fehlertoleranter Folgeprozess. Der unveränderte Mainserver-Benutzer-Endpunkt und der Mainserver selbst bleiben außerhalb der Repo-Ownership.
- Externe Dienste werden angebunden, aber nicht hier implementiert

### Ergänzung 2026-08: Kontrollierter Inhabertransfer

Das Studio besitzt Auswahl, Autorisierung, Sperre, Journal, Audit und UX des Transfers. Der Mainserver bleibt Quelle des aktuellen DataProviders und führt den eigentlichen Provider-Write aus. Browser und Plugins senden nur einen typisierten Account- oder Organisations-Principal; DataProvider-IDs und Credentials bleiben an der serverseitigen Integrationsgrenze.

Referenzen:

- `packages/auth-runtime/src/oidc.ts`
- `packages/auth-runtime/src/redis.ts`
- `packages/sva-mainserver/src/server/service.ts`
- `packages/data-repositories/src/integrations/instance-integrations.ts`
- `compose.yaml`
- `compose.monitoring.yaml`

### Zielbild 2026-09: SSF als abhängiges Nachbarsystem

Smart Speech Flow (SSF) wird als separates, gemeinsam mit einer Studio-Installation
betriebenes Nachbarsystem angebunden. Eine Studio-Instanz entspricht genau einem
SSF-Mandanten; SSF führt keinen eigenen Mandantenbestand. Studio Core bleibt für
Instanzidentität, IAM, Keycloak-Provisionierung, Medien, Plugin-Aktivierung und
Audit führend. Das SSF-Plugin besitzt die serverweiten und tenantbezogenen
SSF-Konfigurationen und liefert SSF ausschließlich die vollständig aufgelöste
Runtime-Konfiguration über eine interne API.

SSF besitzt weiterhin Anmeldung, Gäste-Sessions und Gesprächsablauf. Zwischen
Studio und SSF gibt es weder eine gemeinsame Fachdatenbank noch direkten Zugriff
auf die Persistenz des jeweils anderen Systems. Gesprächsinhalte, Gast-Token,
Sessions und Auswertungsdaten gehören nicht zum ersten Integrationsvertrag.

Der fachlich freigegebene, noch nicht implementierte Vertrag ist unter
[Studio–SSF-Vertrag für Runtime-Konfiguration V1](../api/ssf-studio-runtime-konfigurationsvertrag-v1.md)
dokumentiert.

Zusätzlich liefert Studio dem SSF-Backend das
[Login-Mandantenverzeichnis](../api/ssf-admin-login-mandanten-v1.md): aktive
Einträge der lokalen Registry mit ID, Bezeichnung, Realm und der aus dem
kanonischen `primaryHostname` gebildeten Tenant-Studio-URL. Der Host stellt diesen
installationsweiten Lesezugriff vor dem tenantgebundenen Plugin-Dispatch bereit.
Er verwendet den bestehenden internen Ingress-Schutz und die SSF-Service-Identität
mit eigener Directory-Rolle. SSF besitzt weiterhin Login-Auswahl und OIDC-Flow.

### Ergänzung 2026-09: Kasseler Mandanten-Provisionierung

In der Kasseler Standalone-Installation sind der externe Keycloak, der
SSF-Traefik und dessen ACME-Endpunkt Nachbarsysteme des Studio-Control-Plane.
Studio besitzt den fachlichen Elternlauf; der eigenständige Provisioner darf
ausschließlich den Kasseler Traefik-File-Provider beschreiben. Reguläre
Studio-Umgebungen und ein allgemeiner Ingress-Vertrag bleiben außerhalb dieses
Zuschnitts. Details legt [ADR-062](../adr/ADR-062-kasseler-mandanten-provisionierung-mit-traefik-file-provider.md) fest.

Die fachliche Tenant-Anlage verwendet profilübergreifend dieselbe Grenze:
Browser und MCP lesen Realm-Katalog und Draft-Readiness über Studio, die
Registry persistiert Tenant, Audit und dauerhaften Auftrag atomar, und Keycloak
bleibt ein externes Nachbarsystem mit read-only Preflight vor dem Commit.
Kassel ergänzt nur technische Ingress-/TLS-Schritte. Weder Kassel-Provisioner
noch ein anderes Nachbarsystem darf eine Instanz aktivieren.

### Ergänzung 2026-10: SSF-Sprachkatalog

Die SSF-Inhaltsverwaltung bezieht technisch unterstützte Sprachcodes über den
öffentlichen SSF-Endpunkt `/api/languages/supported`. Der Server des SSF-Plugins
lädt und validiert den Katalog für System- und Mandanteneditoren. Der Browser
ruft SSF nicht direkt auf. Der Katalog wird nicht in Studio persistiert; ein
Ausfall verhindert nur Sprachänderungen und das Hinzufügen von Sprachen, nicht
die Bearbeitung vorhandener Texte.

## Bus-API-Key-Verwaltung

Studio verwaltet Bus-Kundenkeys über die interne Admin-API des Bus-Servers ab Version 0.7.3. Der Bus bleibt führend für Keys, Hashing und Proxy-Zugriff; Studio besitzt ausschließlich die persönliche Plattformautorisierung und den instanzgebundenen Bedienpfad unter Betrieb im Root-Instanzdetail.

## Gutscheine und unveränderter Mainserver

Das optionale Gutscheinmodul verwendet den bestehenden Mainserver-Vertrag für verschachtelte POI-Gutscheine. Weder App noch Mainserver werden hierfür verändert. Ein Studio-Write kann Einlösungen aller Gutscheine des Ortes zurücksetzen; öffentliche Read-Filter begrenzen nachweislich sichere Writes. Die konkreten Grenzen stehen in der [Gutscheinreferenz](../reference/vouchers.md).

## Mainserver-Suche im Studio

Das optionale Suchplugin ergänzt den bestehenden Mainserver-Kontext um eine Suche über bereits sichtbar indexierte Inhalte. Es erhält Kandidaten aus Meilisearch und übernimmt die fachlichen Leseregeln der bestehenden Studio-/Mainserver-Detailzugriffe. Studio-eigene Inhalte und die Indexierung unsichtbarer Datensätze bleiben außerhalb dieses Umfangs.

## Kommunaler Anwendungsarbeitsplatz

Das optionale Plugin `application-workspace` ergänzt einen Einstieg „Anwendungen“ in der Kopfzeile. Alle angemeldeten Nutzer einer wirksam aktivierten Instanz erhalten denselben instanzweiten Katalog; einzelne Zielanwendungen prüfen ihre Rechte selbst. Die Übersicht `/plugins/application-workspace` verwendet die bestehende Shell ohne Seitenleiste, während die Einstellungsseite das normale Layout behält. Die Studio-Kachel ist fest an erster Stelle und führt nach `/`.

Der Anwendungsarbeitsplatz wird als externes Paket `@sva/plugin-application-workspace` aus einem eigenständigen Repository konsumiert. Header-Einstieg und Content-only-Layout stammen aus validierten Plugin-Beiträgen; der gemeinsame IconPicker und der instanzgebundene Speicher-/Audit-Adapter bleiben Host-Eigentum. Die bisherige Workspace-Kopie entfällt.

## SSF-Aufzeichnungszugänge

Der Mandantenhost verbindet das Studio-Plugin mit dem SSF-Gateway und dem gemeinsamen Mandanten-Realm. Das Gateway führt öffentliche Organisationsschlüsselversionen, Zuordnungen zu Aufzeichnungsfenstern und Transferbelege. Die zuständige Person verwahrt die private Organisationsschlüsseldatei außerhalb beider Systeme.

## Statische Seiten

Die statischen HTML-Seiten bleiben in der bestehenden Mainserver-GraphQL-Schnittstelle. Studio stellt den redaktionellen Zugriff und die Inhaberzuordnung bereit. App und Altsystem konsumieren weiterhin den Mainserver-Vertrag. [Fachreferenz](../reference/static-pages.md)
