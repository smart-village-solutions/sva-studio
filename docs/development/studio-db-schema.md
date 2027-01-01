# Studio-DB-Schema

## Ziel

Dieses Dokument ist der schnelle Einstieg für Entwickler, die den aktuellen Aufbau der Studio-Datenbank verstehen wollen.

Es kombiniert:

- den **Live-Stand** der Datenbank `sva_studio` aus dem produktionsnahen Stack `studio`
- die **Repo-Quelle** der erwarteten Struktur aus `packages/data/migrations/`

## Aktueller Stand

- Erhebungsdatum: `2026-05-08`
- Endpoint: `sva`
- Stack: `studio`
- Service: `postgres`
- Datenbank: `sva_studio`
- Live-Dump: `artifacts/db-schema/studio-live-schema-2026-05-08.sql`
- Finaler Soll-Snapshot aus Migrationen: `docs/development/studio-db-schema-final.sql`
- Finaler Soll-Snapshot zuletzt lokal regeneriert: `2026-10-30` (verbindlicher Main-Schema106-Ausgangsstand mit regulären Migrationen 0107–0110, einschließlich maschineller Standardebene und Migration 0111 für Mailvorlagen; kanonisches `pg_dump --schema-only --no-owner --no-privileges`, keine neue Live-Erhebung)
- Migrationen im Repo: `packages/data/migrations/*.sql`

### Zusammenfassung

- Der Live-Dump enthält aktuell **47 Tabellen**.
- Davon liegen **46 Tabellen im Schema `iam`**.
- Zusätzlich existiert `public.goose_db_version` als Migrationshistorie.
- Der aktuelle Repo-Soll-Snapshot enthält weiterhin die komplette IAM-Struktur und zusätzlich runtime-nahe `waste_*`-Tabellen für Pickup-Date-Notizen sowie öffentliche E-Mail-Erinnerungen.
- Im Live-Schema sind aktuell mindestens diese DB-Funktionen vorhanden:
  - `iam.check_geo_hierarchy_depth()`
  - `iam.current_instance_id()`
  - `iam.prevent_activity_logs_mutation()`
  - `iam.prevent_platform_activity_logs_mutation()`

## Wichtig: aktueller Drift zwischen Live und Repo

Der Live-Stand ist derzeit **nicht vollständig identisch** zum aktuellen Repo-Stand.

- Live-DB laut `goose_db_version`: `37`
- Repo-Migrationen vorhanden bis: `0091_iam_plugin_lifecycle_observability.sql`

Konkret fehlen im Live-Dump aktuell mindestens diese Repo-Änderungen aus `0038` bis `0077`:

- auf `iam.role_permissions` die Ownership-/Origin-Felder `grant_origin_kind` und `grant_origin_module_id` samt Check-Constraints und Index `idx_role_permissions_origin_module`
- auf `iam.role_permissions` das Assignment-Scope-Feld `access_scope` samt Constraint `role_permissions_access_scope_check`
- die Tabellen `iam.studio_jobs` und `iam.studio_job_events`, das Quellfeld `source` für Host- und Plugin-Jobs sowie die Verknüpfung `iam.data_subject_export_jobs.studio_job_id` aus `0049_studio_jobs_and_dsr_export_worker.sql`
- der partielle Eindeutigkeitsindex aus `0082`, der pro Instanz höchstens einen aktiven Job zur Postleitzahl-Anreicherung zulässt
- die additive Datenbereinigung aus `0050_iam_platform_tenant_role_split.sql`, die tenantseitige Legacy-Artefakte für `instance_registry_admin`, `instance.registry.manage` und frühere geschützte Bootstrap-Standardrollen neutralisiert, ohne das relationale Schema zu verändern
- die additive Permission-Erweiterung aus `0051_iam_permission_gate_backfill.sql` und `0052_iam_experimental_shell_permission.sql`
- das Upgrade-Follow-up `0053_iam_legacy_standard_role_grant_cleanup.sql`, das historisch geseedete Standard-Grant-Reste auf früheren tenantlokalen Bootstrap-Rollen entfernt, ohne das relationale Schema zu verändern
- der External-Interface-Katalog mit `iam.external_interface_types` und `iam.instance_external_interfaces`
  enthält ab Migration `0122_instance_meilisearch_interface` den Typ `meilisearch`. Ein partieller Unique-Index erlaubt eine gespeicherte Meilisearch-Schnittstelle pro Tenant. Die bestehende RLS-Isolation und der verschlüsselte Secret-Speicher gelten auch für diesen Typ.
- `iam.studio_search_references` speichert ab Migration `0128_studio_search_references` mandantengebundene Suchverweise. RLS erzwingt die Übereinstimmung mit `iam.current_instance_id()`. Die aktuelle Revision, der Veröffentlichungsstatus und die bestätigte Indexrevision begrenzen die Suchauflösung. `index_job_id` verweist fachlich auf den jüngsten Studio-Job und bleibt bei dessen späterer Aufräumung gültig. Wird ein Mandant gelöscht, entfernt die Datenbank seine Suchverweise.
- die tenantbezogenen Löschregel-Tabellen `iam.instance_deletion_rules` und `iam.account_deletion_content_preferences`
- die Lifecycle-Spalten `last_login_at`, `deletion_lifecycle_state`, `deactivated_at`, `pseudonymized_at`, `deletion_marked_at` auf `iam.accounts`
- die Content-Lifecycle-Spalten `deletion_lifecycle_state` und `deletion_lifecycle_changed_at` auf `iam.contents`
- der bisherige Waste-Datenquellenstatus aus `0065_iam_instance_waste_data_sources.sql`
- der PostgreSQL-Interface-Typ aus `0073_iam_external_interface_postgresql.sql`
- der tenantgebundene Waste-Provisionierungsstatus und der Eindeutigkeitsindex für pluginverwaltete Waste-Interfaces aus `0074_iam_waste_tenant_provisioning.sql`
- die allgemeinen External-Content-Referenzen und die explizite Studio-only-History-Abdeckung aus `0075` und `0076`
- die credential-versionierten Mainserver-DataProvider-Bindungen, das persistente Mutation-Journal sowie Credential-Fingerprint und Autorisierungsmodus der Content-Projektion aus `0077_mainserver_data_provider_identity.sql`
- die Permission-Cache-Revisionen aus `0078_iam_permission_cache_revisions.sql`
- die technische Accountklassifikation sowie der lease-geschützte Organisations-Mainserver-Provisioning-Zustand aus `0079_iam_organization_mainserver_provisioning.sql`

Für Entwicklungsentscheidungen gilt deshalb:

- **Live-Stand** ist maßgeblich für tatsächliches Laufzeitverhalten.
- **Migrationen im Repo** sind maßgeblich für den Soll-Zustand.

## Finaler Soll-Stand aus dem Repo

Zusätzlich zum Live-Dump liegt ein reproduzierter Soll-Snapshot auf Basis der Repo-Migrationen im finalen Stand vor:

- Datei: `docs/development/studio-db-schema-final.sql`
- Quelle: lokaler Postgres-Reset + vollständige Anwendung von `packages/data/migrations/*.sql`
- Enthält strukturell den Repo-Sollstand bis `0101_iam_instance_provisioning_validated_completion.sql`; `0088` ergänzt den Aktivierungsvertrag für optionale, automatische und verpflichtende Plugins. Ein manuelles `enabled` bleibt bei einem aus dem Host-Snapshot entfernten Plugin als inaktiver Override erhalten, damit eine spätere Wiederaufnahme die Administrationsabsicht wiederherstellt. `0089` ergänzt den generischen generationsgebundenen Plugin-Tenant-Lifecycle. `0090` ergänzt Recheck-, Vertrags- und Recovery-Evidenz sowie den eindeutigen Terminalevent-Vertrag pro Job-Attempt. `0091` ergänzt den parameterlosen, ausschließlich aggregierenden Lifecycle-Observability-Snapshot. Sein NOLOGIN-/NOBYPASSRLS-Definer besitzt nur spaltenbegrenzte Leserechte und eigene `FOR SELECT`-Policies; `iam_app` erhält ausschließlich `EXECUTE` auf die Funktion. `0096` erweitert bestehende Instanz-Provisioning-Läufe additiv um versionierte Soll-Snapshots, einen referenzierten Keycloak-Kindlauf, Lease- und Retry-Felder, Deadline sowie kumulative Terminalevidenz. Ein partieller Claim-Index beschränkt den Kasseler Worker auf fällige, nichtterminale Create-Läufe der Snapshot-Version `2.0`.
- Migration `0097` ergänzt die optionale, revisionsgebundene Account-Einladungsvorlage je Instanz.
- Migration `0098` ergänzt genau einen plattformweiten, revisionsgebundenen Account-Einladungs-Override mit dem stabilen Schlüssel `account_invitation`. Ein `NULL`-Template bedeutet SVA-Standard; die fortlaufende Revision bleibt beim Reset erhalten.
- Migration `0101` erlaubt den technisch abgeschlossenen, weiterhin nicht für Verkehr freigeschalteten Create-Lauf im Zustand `validated` ausschließlich mit `step_key = completed` und gesetztem `completed_at`.
- Aktueller Soll-Stand umfasst die IAM-Tabellen, `public.goose_db_version` sowie die runtime-nah dokumentierten `waste_*`-Tabellen im finalen Snapshot

Der Snapshot bildet damit den erwarteten Zielschema-Stand des Repositories ab, auch wenn das Livesystem noch hinterherhängt.

### App-Texte und instanzgebundene DeepL-Schnittstelle — Migrationen 0108/0109

Migration `0124_instance_ssf_translation_interface.sql` registers Smart Speech Flow as a host-owned translation interface. A partial unique index permits one SSF interface per instance. The existing registry stores the HTTPS origin, verified languages and configuration revisions, and encrypts the API key against the record ID. The existing tenant RLS applies.

Migration `0125_mainserver_gallery_write_reservation.sql` ergänzt das Mainserver-Journal um eine dauerhafte Schreibreservierung. Der partielle Unique-Index erlaubt pro Mandant und Schreibziel höchstens einen offenen Vorgang. Die Reservierung bleibt bei einem unklaren Mainserver-Ergebnis aktiv. Ein bestätigter Galerieabschluss oder eine nachweisliche Ablehnung setzt den Ausgang in derselben lokalen Transaktion wie den jeweiligen Medienübergang.

Migration `0109_instance_deepl_interface.sql` löst die Sprachbestände aus 0108 ab. Ein hostverwalteter `deepl`-Schnittstellendatensatz je Instanz speichert Tarif, explizite Englischvariante, ausgewählte technisch unterstützte Zielsprachen, geprüfte Anbieterantwort und Konfigurations-/Zugangsrevisionen in `public_config_json`. Der API-Key liegt ausschließlich datensatzgebunden verschlüsselt in `secret_config_ciphertext`. Ein partieller Unique-Index erzwingt eine DeepL-Schnittstelle je Instanz; vorhandene FORCE-RLS isoliert Instanzen. Änderungen und Prüfergebnisse verwenden die erwartete Konfigurationsrevision; modulgebundene Mutationen sperren Modul-/Lifecyclezeilen. Katalogmutationen sperren zusätzlich die aktuelle Schnittstelle. Alte Sprachzuordnungen bleiben für Rollback als `legacyLanguageAssignments`/`legacyLanguageAvailability` im vorhandenen Datensatz erhalten, ohne Runtimeverbraucher oder zweite Freigabequelle. Platzhalter besitzen weder Key noch Prüfnachweis. Down stellt 0108-Sprachtabellen einschließlich inzwischen ausgewählter zusätzlicher DeepL-Sprachkennungen wieder her und erhält DeepL-Secrets sowie sämtliche Katalogdaten.

Migration 0108 ergänzt außerdem `app-texts.catalog.read`, `.write` und `.publish` für vorhandene `system_admin`-Rollen und invalidiert den Berechtigungscache. Die deutsche Textbasis nutzt unverändert die drei Katalogtabellen aus 0107. Source- und mehrsprachige Versiegelung derselben Draftrevision teilen den Satzrevisionszähler, haben aber getrennte Retry-Identitäten nach Sprachmenge. Ein Rücklauf von 0108 entfernt nur die zwei Sprachverwaltungstabellen; potenziell delegierte Hostrechte und Katalogdaten bleiben erhalten.

### Maschinelle Standardwerte — Migration 0110

Der bestehende Draft erhält `machine_standard_values_by_locale` als JSONB-Objekt mit leerem Default. Bestehende Zeilen/RLS und die eigenen Werte in `values_by_locale` bleiben erhalten. Das additive Feld bleibt bei Down absichtlich bestehen, damit generierte Standards nicht verloren gehen; ältere Runtimes ignorieren es, erneutes Up erhält die Daten. Es entsteht keine weitere Katalog-/Auftragstabelle.

### Interne App-Katalogbasis — Migration 0107

Migration `0126_app_translation_source_revisions.sql` ersetzt ausschließlich die Manifest-Eindeutigkeit durch `(contract_id, manifest_version, digest)`. Bestehende UUIDs, Zeilen, Fremdschlüssel, RLS-Regeln und Unveränderlichkeitstrigger bleiben erhalten. Die Formatversion bleibt der technische App-Vertrag, die vorhandene Manifest-UUID bezeichnet den jeweiligen Quellenstand. Nach Nutzung mehrerer Quellenstände desselben Formats blockiert ein Schema-Down mit `app_translation_source_revisions_in_use`, statt Revisionen oder versiegelte Textstände zu löschen. Der Soll-Snapshot wurde dafür gezielt fortgeschrieben; die Schemaänderung wird an einer isolierten Datenbank mit den regulären Migrationen geprüft.

Die additive Migration `0107_app_translation_catalog_basis.sql` ergänzt ausschließlich drei Tabellen im Schema `iam`:

- `app_translation_manifests`: unveränderliche Textdefinitionen; seit Migration 0126 ist Vertrag/Formatversion/Inhaltsdigest eindeutig. Die bestehende UUID bezeichnet den jeweiligen Quellenstand.
- `app_translation_catalog_drafts`: genau ein Draft je globalem Vertrag beziehungsweise Instanz/Organisation/Vertrag. Sprachmenge und sprachbezogene Werte/Override-Metadaten liegen gemeinsam als JSONB vor; bedingte Draftrevision und Zeilensperre sichern konkurrierende Änderungen.
- `app_translation_catalog_releases`: vollständige unveränderliche lokale Sätze mit einer gemeinsamen Satzrevision, gepinnter Manifest-/Basis-/Draftidentität, Sprachsnapshot-Nutzlasten und Prüfsummen. Zustand ausschließlich `sealed`, noch keine Remote-Aktivierung oder Veröffentlichung.

Partielle Unique-Indizes unterscheiden globale und kommunale Scopes; kommunale Zeilen haben einen zusammengesetzten FK auf die echte Instanz-/Organisationsbindung. Alle drei Tabellen erzwingen RLS auch für den Owner. Der interne Serverpfad setzt transaktionslokal `app.instance_id`, `app.organization_id` und `app.catalog_platform` stets gemeinsam neu. Globale Drafts/Importe benötigen Plattformkontext; kommunale Runtimezugriffe sehen nur die eigene Organisation und unveränderliche globale Basissätze. Globale Manifeste und Basissätze enthalten öffentliche Katalogtexte, keine persönlichen Nutzerwerte. Migration `0114` trennt die Draft-Policies für SELECT, INSERT und UPDATE, damit die neue DELETE-Berechtigung ausschließlich im archivierten Tenant-Löschkontext greift; gewöhnliche globale und kommunale Katalogsessions können keine Drafts löschen. Runtime-Schreibrechte sind explizit begrenzt, unabhängig von Default-Grants; Trigger verbieten Änderungen/Löschungen an Manifesten und versiegelten Sätzen. Die DB-Settings werden ausschließlich nach serverseitiger Session-/Actionprüfung gesetzt und sind keine Autorisierungsquelle aus App-Payloads.

Die interne Implementierung liegt in Core, Data-Repositories und Auth-Runtime; kein dynamischer Cache, neuer Serviceclient oder zusätzlicher Jobpfad. `executeAppTranslationOperation` nutzt die vorhandene Session-/CSRF-/Root-Prüfung beziehungsweise tenantseitige Actionprüfung samt aktiver Organisation. Vollständige Tests verwenden `APP_TRANSLATIONS_TEST_DATABASE_URL` ausschließlich mit einer disponiblen, auf `_test` endenden Datenbank. Die Migration wurde mit PostgreSQL 16 einschließlich vollständigem Up → Down → Up geprüft; das ist kein Nachweis einer Änderung der laufenden Studio-Datenbank.

### Instanzgebundene App-Kataloge — Migration 0117

Ein kommunaler Katalog kann direkt der Instanz zugeordnet sein. Diese Zeilen haben eine leere Organisationsreferenz und gemeinsame partielle Unique-Indizes je Instanz und Vertrag. Der Server setzt `app.catalog_instance` nur für den autorisierten Instanzkatalog. Die entsprechenden RLS-Regeln geben Zugriff auf diese Zeilen und die globalen Basissätze. Bestehende Organisationsentwürfe und versiegelte Stände behalten ihre bisherige Bindung. Ein Downgrade mit vorhandenen Instanzkatalogen scheitert, um deren Daten zu erhalten.

### Lokale Korrektur der Migrationskollision 0106 nach Rebase

Die bereits in `main` veröffentlichte `0106_iam_media_editing_sources.sql` bleibt unverändert. Die vier unveröffentlichten App-Migrationen wurden ohne SQL-Änderung auf `0107_app_translation_catalog_basis.sql`, `0108_host_app_texts_and_languages.sql`, `0109_instance_deepl_interface.sql` und `0110_app_translation_machine_standards.sql` verschoben. Neue Datenbanken und Bestände mit dem regulären Medienstand 106 verwenden den normalen Goose-Up-Pfad.

Die lokale Vorschau `sva_studio_bus_test` hatte dagegen bereits die alte App-Kette 106–109 angewendet und noch keine Medien-106-Felder. Ein normaler Up-Lauf oder bloßes Umnummerieren der Dateien genügt dafür nicht. Nach vollständiger Sicherung und Wiederherstellungsprobe verwendet dieser **lokale Sonderfall** das eng begrenzte Skript `scripts/ops/reconcile-app-translation-migrations.ts` mit der lokal gesetzten `IAM_DATABASE_URL`:

```sh
node --import tsx scripts/ops/reconcile-app-translation-migrations.ts
```

Das Skript akzeptiert im CLI nur Loopback-Ziele und ausschließlich die vollständig angewendete alte Kette mit passender Katalog-/DeepL-Schemasignatur und fehlenden Medienfeldern. Es sperrt Historie und betroffene Bestände mit kurzen Timeouts, verschiebt die vier vorhandenen Goose-Versionsidentitäten um eins und führt den unveränderten Up-Teil der Medienmigration 106 aus. Erst zusammen mit deren erfolgreichem Historieneintrag wird die Transaktion bestätigt. ID und Zeitstempel der bisherigen Historieneinträge bleiben erhalten. Ein zusätzlicher bestätigter Abschlussmarker 110 bleibt der letzte Historieneintrag, weil Goose den aktuellen Stand aus dem letzten Eintrag statt aus der höchsten Versionsnummer ermittelt; die SQL-Migration 110 wird dabei nicht erneut ausgeführt. Kataloge, manuelle Korrekturen, Maschinenwerte, Releases samt Prüfsummen und Schnittstellen einschließlich verschlüsselter Secrets werden weder erneut importiert noch überschrieben. Bestehende Medien erhalten nur die neuen Nullable-/Defaultfelder. Inhaltsfingerprints vor/nach der Änderung müssen innerhalb derselben gesperrten Transaktion gleich bleiben; sonst Rollback.

Ein bereits korrigierter vollständiger Stand 106–110 ist ein No-op. Teilstände, Rollbackhistorien, neue unbekannte Versionen oder gemischte Schemas werden abgewiesen; sie erfordern eine eigene Bestandsprüfung. Das Skript ist keine automatische Rolloutmigration und darf nicht auf regulären Dev-/Staging-/Produktionsbeständen ausgeführt werden. Insbesondere kein Down der alten App-Basis: Das würde die Katalogtabellen löschen. Die vorherige lokale Sicherung bleibt bis zum Abschluss der Abnahme erhalten.

Direkte Nachweise stehen in `scripts/ops/runtime/goose.behavior.test.ts`: eindeutige Versionsnummern im echten Dateibestand sowie, mit `APP_TRANSLATION_MIGRATION_TEST_URL` auf einer disponiblen `_test`-Kopie, verlustfreie Neuzuordnung, wiederholter No-op, Ablehnung unklarer Historie und atomarer Rollback bei DDL-Fehler. Zusätzlich wird die vollständige Goose-Kette auf einer frischen Datenbank mit Up bis Medien-106 → Up bis 110 → Down → Up geprüft. Die regulären PostgreSQL-Katalogtests verwenden die neuen Dateinamen. Am 23. Oktober 2026 wurden acht gezielte Versions-/Reparaturtests und 16 bestehende PostgreSQL-Katalogtests erfolgreich ausgeführt. Die lokale Vorschau wurde anschließend auf den kanonischen Stand korrigiert: Goose meldet 110 und keine offenen Migrationen; Wiederholung ist ein No-op. Unabhängige vollständige Zeilenfingerprints bestätigen den Erhalt von einem Manifest, zwei Entwürfen, sechs Releases und drei Schnittstellen. Der lokale Medienbestand war leer; ein synthetischer bestehender Mediendatensatz wurde auf der Testkopie zusätzlich geprüft. Geschützte Vorher-Sicherung, Fingerprints und eine nachherige vollständige Sicherung einschließlich Grants liegen lokal unter `artifacts/db-backups/app-translations-0106-20261023/` und sind nicht Teil des Git-Änderungssatzes.

### Getrennte SSF-Plugin-Datenbank

Das installierte SSF-Plugin verwendet bewusst **nicht** die zentrale
`sva_studio`-Datenbank. Pro gemeinsam betriebener Studio-/SSF-Installation
existiert genau eine eigene, mandantenfähige PostgreSQL-Datenbank. Ihr
reproduzierbarer Sollstand liegt in
[`ssf-plugin-db-schema-final.sql`](./ssf-plugin-db-schema-final.sql); die Quelle
ist `packages/plugin-ssf/migrations/`.

Die SSF-Datenbank enthält Konfigurations-Overrides und den plugin-eigenen
Konvergenznachweis der SSF-IAM-Projektion:

- `ssf.tenants` für den idempotent angelegten Tenant-Grunddatensatz mit
  kanonischer `instanceId`, Status `prepared` und positiver Revision; die
  Tenant-Runtime darf den eigenen Datensatz nur lesen, und die Root-Rolle
  besitzt weder Löschrecht noch Änderungsrechte an `instance_id` und
  `created_at`,
- `ssf.server_settings` und `ssf.server_locales` für installationsweite Werte,
  einschließlich Standardsprache, verfügbarer Sprachen, Erklärungstexten und
  Vorgabe zur Gesprächsspeicherung,
- `ssf.tenant_settings` und `ssf.tenant_locales` für mandantenbezogene Werte,
- `ssf.authorization_projections` für getrennten Soll- und bestätigten
  Read-back-Zustand je Mandant; die vorhandenen Session-Widerrufsfelder bleiben
  für eine spätere Härtung reserviert und sind keine Voraussetzung für
  `ready`; die generierte boolesche Evidenz `confirmed_has_subjects` erlaubt der
  Tenant-Runtime die Login-Verzeichnis-Prüfung, ohne Subject-Identitäten oder
  die vollständige Projektion offenzulegen,
- erzwungene Row-Level Security auf allen Tenanttabellen,
- getrennte NOLOGIN-Rollen für Migration, Root-Verwaltung und
  tenantgebundene Runtime-Zugriffe.

Seit Migration `0118` hält `iam.instances.roleless_redirect_url` ein optionales
HTTPS-Weiterleitungsziel für angemeldete Personen ohne Rollen und Berechtigungen.
`NULL` deaktiviert die Weiterleitung. Das Feld verwendet die bestehenden
Zugriffsregeln der Instanzverwaltung; die Runtime liest ausschließlich das Ziel
des aktuellen Mandanten.

Die generische Instanz-Registry speichert in `iam.instances.time_zone` die
Tenant-Zeitzone. Bestehende und zunächst nicht individuell konfigurierte
Instanzen verwenden `Europe/Berlin`; Runtime-Verbraucher validieren den Wert
zusätzlich als IANA-Zeitzone. Die Tabelle
`iam.instance_mail_templates` hält seit Migration `0111` die aktuelle Studio-Vorlage
für Einladung und E-Mail-Bestätigung je Instanz. Die bisherige JSONB-Spalte
`iam.instances.account_invitation_template` bleibt nach datenbewahrender Übernahme
befristeter Kompatibilitätseingang. Ein Invoker-Trigger übernimmt alte Writes atomar;
`iam.save_instance_invitation_template(...)` sperrt für neue Writes zuerst die Instanz,
prüft die gemeinsame Revision und nutzt denselben Eingang. So bleibt die alte App
nach Up und bei einem App-Rollback ohne Down lauffähig. Metadatenwrites bleiben
triggerfrei. Erst nach dem nachgewiesenen Ende alter App- und Rollback-Versionen
werden Brücke und Spalte in einem separat freigegebenen Contract-Schritt entfernt. Eine fortlaufende Revision schützt auch Reset-Vorgänge; der aktuelle
Synchronisierungsstatus und der letzte bestätigte Realm-Textsatz sind getrennt
von der gespeicherten Quelle. Dies ist keine Versionshistorie. Ein fehlgeschlagener
Keycloak-Write lässt die vorher bestätigte Projektion und die neue Studio-Quelle
bestehen. Bestandseinträge starten als `unreviewed` und benötigen einen bewussten
Abgleich. RLS begrenzt Tenant-Zugriffe auf die eigene Instanz. `iam.instances.tenant_admin_adopt_existing`
speichert ein explizites Opt-in zur Übernahme eines unmarkierten Tenant-Admins
nach exaktem Username- und E-Mail-Abgleich. Der Standard ist `false`; andere
Studio- oder fremde Ownership-Marker sperren die Übernahme. Migration `0105`
ergänzt dieses Flag. `iam.instances.auth_realm` ist eindeutig, damit
ein Keycloak-Realm atomar höchstens einer Studio-Instanz zugeordnet werden kann.
Migration `0094` sperrt die Registry-Tabelle kurz und prüft Bestandsdaten vor
dem Constraint. Bei vorhandenen Duplikaten bricht sie mit einer konkreten
Diagnose und Abfragehilfe ab. Der Betrieb muss dann die tatsächliche
Realm-Zugehörigkeit prüfen, jeder betroffenen Instanz einen eindeutigen Realm
zuordnen und die Migration erneut starten; eine automatische Umbenennung oder
Löschung wäre fachlich nicht sicher.

`iam.server_account_invitation_templates` hält unter seinem historischen Namen
beide allgemeinen Vorlagen: `account_invitation` und seit Migration `0111`
`email_verification`. Die Migration erhält den vorhandenen Einladungsdatensatz
und seine Revision unverändert; die neue Bestätigungszeile beginnt mit `template = NULL`
und Revision 0, also dem neutralen eingebauten Standard. Allgemeine und
Instanzvorlagen werden nicht ineinander kopiert: Ein nicht leerer Instanz-Override
hat Vorrang, `NULL` erbt die aktuelle allgemeine Vorlage. Deren `NULL` verwendet
den eingebauten Standard. Reset erhöht die jeweilige Revision weiter.
Die Shape-Constraints unterscheiden Einladung mit Linkbeschriftungen und
Bestätigung mit Betreff/Nachricht. Nur bei der Einladung bleibt die JSON-Revision
an die separate Revision gebunden.

Die optionale Spalte `default_purpose` wählt für neue Accounts `studio` oder `ssf`;
`NULL` bedeutet den bisherigen Studio-Standard. `iam.accounts.invitation_purpose`
speichert den Zweck je Account für den erneuten Versand unabhängig von späteren
Standardänderungen. Erzwungene RLS erlaubt das Lesen allgemeiner Vorlagen im
Tenant-Kontext für die Vererbung; globale Schreibzugriffe bleiben auf den
Plattformkontext ohne gesetzte `iam.current_instance_id()` begrenzt. Ein globaler
Save committet vor dem Abgleich und aktualisiert nur aktuell erbende Instanzen;
die Override-Prüfung erfolgt unter deren bestehender Transaktionssperre.
Migration `0100` gibt der vorhandenen, nicht erbenden Standalone-App-Rolle
`sva_app` die für Lesen und Aktualisieren dieser Tabelle erforderlichen Rechte.
Der strukturelle Soll-Snapshot ändert sich nicht, da er ohne ACLs erzeugt wird.
Migration `0102` ergänzt die Tenant-Permission `iam.invitationTemplate.manage`
für bestehende Instanzen und weist sie deren `system_admin`-Rolle zu.
Die Instanzvorlage wurde durch Migration `0111` in den gemeinsamen Bestand
`iam.instance_mail_templates` überführt; die serverweite Vererbung gilt für beide Mailanlässe.

Migration `0095` erzwingt pro Keycloak-Provisioning-Lauf höchstens einen
`queued`-Schritt. Vor dem Indexaufbau behält sie bei historischen Duplikaten
deterministisch den ältesten, zuvor vom Worker bevorzugten Schritt. Idempotente
Recovery-Versuche konkurrieren danach sicher über den partiellen eindeutigen
Index und lesen nach einem Konflikt den bereits persistierten Queue-Snapshot.

Migration `0096` macht den übergeordneten Instanz-Provisioning-Lauf nach einem
Prozessabbruch wiederaufnehmbar. Der Worker beansprucht einen Lauf mit einer
zeitlich begrenzten Lease, gleicht vor jedem Schritt den unveränderlichen
Soll-Snapshot ab und bewahrt Router-, TLS-, Login- und Modul-Evidenz über
Retry-Versuche hinweg. Bestehende Läufe bleiben als `legacy` erhalten und
werden nicht automatisch in den neuen Kassel-Ablauf aufgenommen. Terminale
Läufe besitzen einen Abschlusszeitpunkt; der Constraint wird für Bestandsdaten
zunächst `NOT VALID` ergänzt.

Gesprächsinhalte, Einwilligungen, Sessions und ClickHouse-Auswertungen gehören
nicht in diese Datenbank. Der zentrale Snapshot
[`studio-db-schema-final.sql`](./studio-db-schema-final.sql) bildet diese
Registry-Invariante ab.

### Datenbankweiter Sortiervertrag für Waste-Abholorte

Die serverseitig paginierte Abholortliste sortiert Textfelder explizit mit
`public.sva_de_numeric`. Die ICU-Collation verwendet
`de-u-kn-true-ks-level2`, ist nicht deterministisch und verbindet damit
deutsche, groß-/kleinschreibungsunabhängige Vergleichsregeln mit natürlicher
Zahlensortierung, beispielsweise `2` vor `10`.

Für neue Waste-Tenant-Datenbanken legt der Schema-Builder die Collation an.
Bestandsdatenbanken erhalten sie ausschließlich über die idempotente Migration
`20260824_01_add_german_numeric_collation`. Die Migration verifiziert Provider,
Determinismus, normalisierte ICU-Locale und die Übereinstimmung von gespeicherter
mit tatsächlich verfügbarer ICU-Version, bevor ihr Ledger-Eintrag geschrieben
wird. Die Anwendung fällt nicht auf die Prozess-Locale oder eine clientseitige
Sortierung zurück. Fehlt oder driftet die Collation, scheitert der Read
fail-closed als Datenbankfehler.

Ein ICU-Versionsdrift wird nicht automatisch repariert. Vor einem erneuten
Migrationslauf müssen im Wartungsfenster alle von `public.sva_de_numeric`
abhängigen Datenbankobjekte ermittelt und mit der neuen ICU-Version neu aufgebaut
werden. Erst danach darf die gespeicherte Version mit
`ALTER COLLATION public.sva_de_numeric REFRESH VERSION` aktualisiert und die
Migration erneut ausgeführt werden. `REFRESH VERSION` allein baut abhängige
Indizes nicht neu und ist deshalb kein zulässiger Abkürzungsschritt.

Der zentrale Soll-Snapshot wurde für diese Änderung geprüft und bleibt
unverändert: Er wird ausschließlich aus `packages/data/migrations/` abgeleitet.
Die Collation und die fachlichen Waste-Tabellen verbleiben in den jeweils
instanzbezogenen Waste-Datenbanken; ihre Provisionierung wird nicht durch den
zentralen Studio-Snapshot ersetzt.

## Schema-Übersicht nach Domänen

### 1. IAM-Kernmodell

Zentrale Identitäts- und Berechtigungsstruktur:

- `iam.instances`
- `iam.accounts`
- `iam.organizations`
- `iam.organization_mainserver_credentials`
- `iam.roles`
- `iam.permissions`
- `iam.instance_memberships`
- `iam.account_organizations`
- `iam.account_roles`
- `iam.role_permissions`
- `iam.permission_cache_instance_revisions`
- `iam.permission_cache_user_revisions`

Kernidee:

- `instances` ist der Mandantenanker.
- `accounts` hält Nutzerstammdaten und mit `is_technical_account` eine unabhängige administrative Klassifikation. Sie ändert weder Status noch Rollen, Gruppen oder Loginfähigkeit.
- `organizations` modelliert fachliche Organisationsstrukturen pro Instanz.
- `organization_mainserver_credentials` hält organisationsgebundene Mainserver-Application-IDs, verschlüsselte Secrets, die nullable technische Accountreferenz und den persistenten Provisioning-Zustand getrennt vom normalen Organisations-Read-Modell.
- Rollen und Rechte werden über `account_roles` und `role_permissions` zugewiesen.
- `role_permissions.access_scope` ergänzt für datensatzbezogene Rechte den Zugriffsmodus einer Rollen-Rechte-Zuordnung (`all`, `own`, `organization`).
- `permission_cache_instance_revisions` und `permission_cache_user_revisions` liefern den PostgreSQL-autoritativen Revisionsvektor für Permission-Snapshots. Fehlende Zeilen entsprechen logisch Revision `1`; jeder erfolgreiche Bump ist monoton und wird gemeinsam mit der fachlichen Mutation transaktional committed.

### Permission-Cache-Revisionen

`iam.permission_cache_instance_revisions` speichert pro Instanz die Revision für rollen-, permission-, katalog-, hierarchie-, modul- und instanzweite Änderungen. `iam.permission_cache_user_revisions` speichert gezielte Revisionen über den eindeutigen Schlüssel `(instance_id, keycloak_subject)`.

Authorize- und Me-Permissions-Reads bestätigen beide Werte vor jedem L1-/Redis-Hit. Snapshots sind an den exakten Revisionsvektor gebunden; `pg_notify` beschleunigt lediglich Eviction und Cleanup und ist nicht für die Korrektheit erforderlich.

### `iam.organization_mainserver_credentials`

Speichert organisationsgebundene Mainserver-Zugangsdaten pro `instance_id` und `organization_id`.

- `mainserver_application_id` ist im Read-Modell sichtbar.
- `mainserver_application_secret_ciphertext` enthält ausschließlich verschlüsselte Werte.
- `technical_account_id` referenziert innerhalb derselben Instanz den zugeordneten Account und wird beim Hard Delete per `ON DELETE SET NULL` gelöst.
- `provisioning_status`, `operation_reference`, `provisioning_phase`, `attempt_count`, `lease_expires_at`, sichere Fehlercodes und Zeitpunkte bilden den idempotenten Zustands- und Recovery-Vertrag ab.
- Vollständige manuelle Bestands-Credentials starten in `verification_required`; unvollständige Bestände in `not_provisioned`.
- API- und UI-Modelle geben nie das Secret zurück, sondern nur `mainserverApplicationSecretSet: boolean`.
- Eine stille lokale Rücksicherung ist ausschließlich für verlorene Bestandteile derselben aktuell verifizierten Version im Zustand `ready` zulässig. Sie verändert weder Binding noch `last_verified_at`; Verschlüsselung und Audit werden atomar mit dem Write ausgeführt. Es entstehen keine neuen Tabellen oder Spalten.

### 2. Gruppen und Rollenrechte

Erweiterungen für feinere Berechtigungssteuerung:

- `iam.groups`
- `iam.group_roles`
- `iam.account_groups`

Kernidee:

- Gruppen bündeln Rollen.
- Nutzer erhalten Rechte ausschließlich über Rollen- und Gruppen-Zuordnungen.
- Effektive Rechte sind Allow-Grants; explizite `deny`-Effekte und direkte Account-Permissions sind nicht Teil des Zielmodells.

### 3. Governance, Audit und Compliance

Tabellen für Nachvollziehbarkeit, Freigaben und DSGVO-nahe Prozesse:

- `iam.activity_logs`
- `iam.activity_logs_archive`
- `iam.platform_activity_logs`
- `iam.permission_change_requests`
- `iam.delegations`
- `iam.impersonation_sessions`
- `iam.instance_deletion_rules`
- `iam.account_deletion_content_preferences`
- `iam.legal_text_versions`
- `iam.legal_text_target_roles`
- `iam.legal_text_target_groups`
- `iam.legal_text_acceptances`
- `iam.legal_holds`
- `iam.data_subject_requests`
- `iam.data_subject_request_events`
- `iam.data_subject_export_jobs`
- `iam.data_subject_recipient_notifications`
- `iam.account_profile_corrections`

Kernidee:

- Audit-Tabellen sind unveränderlich abgesichert.
- Governance- und Datenschutzflüsse sind relational nachvollziehbar modelliert.
- Tenantbezogene Löschregeln, die einfache Inhaltsstrategie (`retain` oder `with_owner_lifecycle`) sowie der Tenant-Schalter für erlaubte Nutzer-Overrides werden explizit relational gespeichert.
- Für V1-Löschregeln bleibt der fachlich führende letzte Login dennoch die Aggregation aus `iam.activity_logs` (`MAX(created_at)` für erfolgreiche `login`-Events mit `result = 'success'`); `iam.accounts.last_login_at` ist im aktuellen Scope nicht die primäre Read-Modell-Quelle.
- `iam.permission_change_requests` unterstützt zusätzlich einen Self-Service-Intake mit Freitextbegründung und Ursprung (`admin` oder `self_service`).

### 4. Organisation, Geo und Scope

Strukturen für geografische und organisatorische Einordnung:

- `iam.geo_nodes`
- `iam.geo_hierarchy`
- `iam.geo_units`

Kernidee:

- `geo_nodes` und `geo_hierarchy` bilden eine Closure-Table-Struktur.
- `geo_units` hält fachlich nutzbare Geo-Einheiten für Scopes und Zuordnungen.

### 5. Instanz- und Provisioning-Modell

Tabellen für Instanzkonfiguration, Hostnames und technische Provisionierung:

- `iam.instance_integrations`
- `iam.external_interface_types`
- `iam.instance_external_interfaces`
- `iam.instance_waste_data_sources`
- `iam.instance_waste_provisioning`
- `iam.instance_modules`
- `iam.instance_plugin_lifecycle`
- `iam.instance_hostnames`
- `iam.instance_provisioning_runs`
- `iam.instance_audit_events`
- `iam.instance_confirmation_challenges`
- `iam.instance_keycloak_provisioning_runs`
- `iam.instance_keycloak_provisioning_steps`

Kernidee:

- Diese Tabellen modellieren die technische Betriebs- und Provisioning-Ebene pro Instanz.
- Ein technisch abgeschlossener Create-Lauf darf mit `status = validated`, `step_key = completed` und `completed_at` enden. Dieser Zustand schaltet den Tenant nicht frei; die Freischaltung bleibt eine gesondert bestätigte Statusaktion. Andere nichtterminale Läufe dürfen keine Abschlusszeit tragen.
- `iam.instance_modules` ist die einzige persistente Wahrheit für Plugin-Zuordnung und Tenant-Aktivierung. Neben `optional`, `automatic` und `required` werden der wirksame Zustand, eine dauerhafte manuelle Übersteuerung, Manifest- und Policy-Revision sowie der letzte Reconcile-Nachweis gespeichert.
- Bestehende Modulzuordnungen werden bei der Migration als manuell aktiviert übernommen. Automatisch aktivierte Plugins dürfen dauerhaft deaktiviert werden; bei Pflicht-Plugins erzwingen Datenbank-Constraints einen aktiven Zustand ohne manuelle Übersteuerung.
- Schlägt die IAM-Synchronisierung nach einer manuellen Aktivierungsänderung oder während des Admin-Bootstraps fehl, stellt der Repository-Rollback den zuvor gelesenen Aktivierungsursprung, den wirksamen Zustand und die manuelle Übersteuerung revisionsgebunden wieder her; eine bestehende Policy-Zuordnung erhält dadurch keine dauerhafte `disabled`-Übersteuerung. Nicht erworbene Advisory Locks werden als `plugin_activation_state_conflict` propagiert und nicht mit einer idempotenten, unveränderten Zuweisung gleichgesetzt.
- `iam.instance_plugin_lifecycle` hält pro Instanz und Plugin ausschließlich den generischen Sollzustand: reversible Zugriffssperre, Lifecycle-Operation, Soll-, Claim- und Abschlussgeneration, aktiver Studio-Job sowie Readiness-, Fehler-, Retry-, Vertrags- und Recheck-Evidenz. `pending` erfordert einen persistenten `next_recheck_at`. Plugin-Fachschema, Migrationen, Repositories und Secrets werden dort nicht gespeichert. `error_message_key` (Migration `0120`) ergänzt `error_code` optional um den Übersetzungsschlüssel des Plugin-Fehlers; ein Check-Constraint erlaubt nur gemeinsam mit `error_code` einen Schlüsselpfad mit höchstens 160 Zeichen, sodass kein freier Text gespeichert werden kann. Die Spalte folgt der Lebensdauer von `error_code`: Lifecycle-Anforderungen über das Lifecycle-Repository, jeder Abschluss und jeder hostseitige Fehler ohne Plugin-Hinweis setzen sie zurück. Aktivierungs- und Reconcile-Absichten der Modulverwaltung lassen `error_code` wie bisher stehen; die Readiness-Karte blendet den Hinweis daher aus, solange die neue Generation `pending` ist.
- Ein Claim bindet genau einen Studio-Job an die aktuelle Sollgeneration. Abschluss- und Fehler-Updates müssen Job, Instanz, Plugin und Generation vergleichen; ein älterer Lauf kann dadurch die Evidenz einer neueren Sollgeneration nicht überschreiben.
- `iam.studio_jobs` ist die hostlesbare Lease-Evidenz. Heartbeat, Fortschritt und Abschluss vergleichen Status, Attempt und Worker; nach 120 Sekunden ohne Heartbeat kann der alte Owner nicht mehr schreiben. Der partielle Eindeutigkeitsindex auf `iam.studio_job_events(job_id, attempts)` erlaubt höchstens ein terminales Event pro Attempt. Migration `0090` bereinigt vor dem Anlegen des Index mögliche Alt-Duplikate deterministisch und behält pro Attempt das jüngste Event nach `created_at` und `id`.
- Der separate Graphile-Migrator verwaltet `graphile_worker.sva_lock_exhausted_studio_job(uuid, text, text, integer)`. Die effektive Rolle `iam_app` erhält ein Ausführungsrecht für die tenantgebundene Prüfung. Die Funktion liefert nur bestätigt, ausführbar oder unbekannt und hält einen zur Finalisierung bestätigten Queue-Eintrag bis zum Transaktionsende gesperrt. Der App-Login hat weiterhin keinen direkten Zugriff auf die Graphile-Tabellen.
- `iam.plugin_tenant_lifecycle_observability_snapshot()` liefert fleetweit ausschließlich fünf stabile Reason-Codes und deren Counts. Die parameterlose `SECURITY DEFINER`-Funktion verwendet einen festen `search_path`, einen zehnsekündigen Statement-Timeout und den dedizierten NOLOGIN-Principal `iam_observability`. Die Runtime ruft sie innerhalb einer Transaktion unter `iam_app` auf; der direkte `NOINHERIT`-Login erhält kein Ausführungsrecht. Ein fälliger Pending-Recheck gilt nur ohne aktiven Lifecycle-Job als Stall. Weder IDs noch Payloads gehören zum Rückgabetyp; der Runtime-Principal kann die Definer-Rolle nicht annehmen.
- `readiness_checks` ist ein JSON-Array namespaced Plugin-Prüfungen. Der Host aggregiert daraus nur `pending`, `ready`, `degraded` oder `blocked`; die fachliche Diagnose bleibt unter Plugin-Ownership.
- `iam.instance_waste_provisioning` hält ausschließlich Zustand, Generation, Datenbankname sowie Job- und Interface-Korrelation. Zugangsdaten und Waste-Fachdaten liegen dort nicht.
- Der tenantgebundene Datenbankname ist der kanonische Inventarpfad für Backup und Restore; sowohl `ready` als auch `disabled` bleiben sicherungsrelevant.
- Externe Schnittstellen werden hostgeführt über einen zentralen Typkatalog und instanzbezogene Konfigurationsdatensätze mit verschlüsselten Secret-Blöcken verwaltet.
- Der Typ `postgresql` speichert nur `schemaName` öffentlich; die `databaseUrl` liegt ausschließlich verschlüsselt im Secret-Block. Der allgemeine Typ `supabase` bleibt daneben erhalten.
- Die instanzspezifische Waste-Datenquelle bleibt als eigener technischer Datensatz im IAM-Schema modelliert und folgt demselben `instance_id`-basierten Isolationvertrag.
- Waste-Fachdaten liegen nicht in `sva_studio`, sondern in einer getrennten, pro Studio-Instanz provisionierten Datenbank; die Studio-Datenbank hält lediglich Status, Inventar und verschlüsselte Verbindungsreferenz.
- Keycloak-bezogene Zustände sind explizit persistiert und auditierbar.
- Kritische Maschinenaktionen verwenden kurzlebige Einmal-Challenges, die atomar an Instanz, Akteur, Action, optionales Modul und Zustandsfingerprint gebunden sind, höchstens einmal verbraucht werden und ausschließlich den Phrase-Hash speichern.

### 6. Content-Management

Host-seitiges Kernmodell für Inhalte und ihre führende Listenprojektion:

- `iam.contents`
- `iam.content_history`
- `iam.content_list_projection`
- `iam.content_list_projection_sync_state`
- `iam.external_content_references`
- `iam.mainserver_data_provider_bindings`
- `iam.mainserver_mutation_journal`

Kernidee:

- `contents` hält den aktuellen Stand lokaler IAM-Inhalte.
- `content_history` hält den unveränderlichen Änderungsverlauf. `origin = studio` und `coverage = studio_mutations` machen die Abdeckungsgrenze ausdrücklich; der optionale `mutation_ref` verhindert doppelte sichtbare Erfolgseinträge bei wiederholter Finalisierung derselben Studio-Mutation.
- `content_list_projection` ist das persistierte führende Read-Model für `/admin/content`; lokale IAM-Inhalte werden triggerbasiert gespiegelt, Mainserver-Typen serverseitig materialisiert. `projection_scope_key` trennt materialisierte Snapshots je Sichtbarkeits-Scope, damit derselbe Mainserver-Datensatz für unterschiedliche Organisationen oder Benutzer-Sichten parallel materialisiert werden kann.
- `content_list_projection_sync_state` hält den letzten erfolgreichen beziehungsweise fehlgeschlagenen Refresh-Lauf pro Instanz, Mainserver-Content-Typ und `sync_scope_key`; dadurch bleiben Scope-spezifische Snapshots und ihre Refresh-Metadaten voneinander isoliert.
- Für scopeübergreifende Mainserver-Löschungen und Transfers verwendet dieselbe Tabelle den reservierten `sync_scope_key` `__mainserver_global_mutation__` als persistenten Generationszähler und Mutationsmarker. `generation` ordnet begonnene Läufe, `completed_generation` nur bestätigte Erfolge. Der Marker gehört keinem Account-Snapshot und wird nicht als Listen-Frischnachweis gelesen.
- `snapshot_invalidated` markiert nach einer GenericItem-Aktualisierung bestehende Nachfolger-Snapshots anderer Konten als refreshpflichtig, ohne fremde Credentials für einen Upsert zu verwenden. Nur ein vollständiger Abgleich setzt den Marker zurück. Bei einem expliziten Principal-Refresh bleiben unscoped Altzeilen ohne `credential_source` erhalten; eine globale bestätigte Entity-Löschung entfernt sie weiterhin.
- Der Sync-State unterscheidet explizit leere, partielle und vollständige Snapshots. `refresh_run_id` schützt Page-Upserts, Finalisierung und Löschabgleich vor überholten Läufen; Phase, abgeschlossene Seite, verfügbare Anzahl, Finalität und übersprungene ungültige Datensätze machen progressive Refreshs beobachtbar.
- `contents` trägt zusätzlich einen eigenen Lösch-Lifecycle-Zustand, damit tenantweite Account-Löschregeln in V1 referenzwahrend auf Inhalte abgebildet werden können.
- Für privilegierten Admin-Hard-Delete dürfen `author_account_id`, `creator_account_id`, `updater_account_id` und `content_history.actor_account_id` referenzwahrend auf `NULL` fallen.
- Die übrigen bewusst blockierenden `ON DELETE RESTRICT`-Pfade bleiben unverändert und müssen im Runtime-Flow als Konflikt behandelt werden. Betroffen sind weiterhin DSR-, Governance-, Delegations-, Impersonation- und Korrekturpfade, etwa für Zielaccounts, Delegationsbeziehungen, Permission-Requests oder Profilkorrekturen.
- `owner_user_id` und `owner_organization_id` sind rekonstruierbare Ownership-Spalten für Scope-Prüfungen (`own`, `organization`, `all`). Bei Mainserver-Inhalten dürfen sie ausschließlich aus aktuellen konfliktfreien DataProvider-Bindungen entstehen; der Kompatibilitätsmodus erfindet keine Owner. Für `static-pages.page` ergibt sich die Studio-Inhaberschaft aus der serverseitig gebundenen Seitenreferenz und ihren bestätigten Mainserver-Varianten-IDs, da der HTML-Vertrag keinen DataProvider liefert.
- `author_display_mode` (`organization` oder `user`) steuert die fachliche sichtbare Autorenanzeige; `author_display_name` bleibt der persistierte Anzeige-Snapshot.
- `source_data_provider_id`, `source_data_provider_name`, `credential_source`, `credential_fingerprint` und `authorization_mode` beschreiben bei Mainserver-Projektionen die externe Veröffentlichungsidentität, verwendete Credential-Version und die readiness-gesteuerte Auswertung. Diese Felder setzen für sich allein keine IAM-Ownership.
- `owner_subject_id` bleibt nur noch Legacy-Kompatibilitätsfeld und ist nicht mehr maßgeblich für Autorisierung.
- Seit `0131_measurement_stations.sql` verknüpft `iam.measurement_networks` genau eine konfigurierte ThingsBoard-Schnittstelle mit einer Organisation je Pilotinstanz. `iam.measurement_assignments` hält Zuordnungsintervalle, den letzten Messstand, den zuletzt bestätigten Kartenstand in `last_export` und in `pending_change` den offenen Demo-Auftrag mit Vorgangs-ID, Soll- und Vergleichswert. Die Messstelle selbst liegt in `iam.contents`. Aktive Zuordnungen sind je Messstelle und externem Gerät eindeutig. Geteilte Geräte werden in dieser Version nicht mehrfach übernommen. Aktive Zuordnungen sperren Löschung und Eigentümerwechsel im Studio. Beim Löschen der Instanz werden Zuordnungen mit entfernt. Vor Rückbau müssen Netze, Zuordnungen und ThingsBoard-Schnittstellen gesichert und aufgelöst sein.
- Seit `0129_external_content_owner.sql` speichert die externe Referenz die bestätigte Provider-ID, den verfügbaren Anzeigenamen, die Quellversion und den Mainserver-Konfigurationsbezug. Beobachtungen in `content_history` tragen `mainserver` und `ownership_observation` ohne handelnden Account. Ein Rollback bei vorhandenen Beobachtungen scheitert absichtlich, damit ihre Herkunft erhalten bleibt.
- `external_content_references` verbindet einen lokalen Content-Core-Datensatz eindeutig mit einer externen Entität. Die stabile Operations-ID ermöglicht Repair nach verlorenen Providerantworten; `reconciliation_status` unterscheidet offene, gebundene, reparaturbedürftige und fehlgeschlagene Zustände. Instanz-, Operations- und externe Quellschlüssel verhindern Doppelbindungen, während RLS die Mandantentrennung erzwingt.
- `mainserver_data_provider_bindings` hält ausschließlich automatisch beobachtete, instanz- und credential-versionierte Principal-zu-DataProvider-Zuordnungen. Konflikte überschreiben keine vorhandene Evidenz; historische und widerrufene Versionen bleiben ausdrücklich unterscheidbar. Aktuelle Readiness verlangt zusätzlich einen aktiven, nicht gelöschten Account beziehungsweise eine aktive, noch vorhandene Organisation; die Bindungszeile selbst bleibt für historische Herleitung und Audit erhalten. Bestätigt der Identity-Endpunkt beim nächsten Mutationsversuch die Credential-Version des einzigen aktiven Benutzers und gehören sämtliche konkurrierenden Bindungen zu endgültig gelöschten Benutzern, historisiert Studio diese Konkurrenzbindungen unter dem bestehenden DataProvider-Lock und verifiziert die aktuelle Bindung atomar. Bei einem nicht mehr vorhandenen Account ist dafür zusätzlich ein erfolgreicher unveränderlicher `user.deleted`-Eintrag in `iam.activity_logs` erforderlich; `iam.activity_logs_archive` ist kein zulässiger Löschbeweis. Gesperrte, nur vorläufig gelöschte, aktive, organisatorische oder unklare Konkurrenten bleiben fail-closed; `revoked` wird ohne extern bestätigten Credential-Widerruf nicht gesetzt.
- `mainserver_mutation_journal` korreliert Provider-Write, Retry, Teiloperationen, Preimage/Tombstone und lokale Reconciliation über `operation_external_id`. `resolver_mode`, `candidate_authorization_mode`, `candidate_allowed` und `shadow_difference` halten Shadow-, Aktivierungs- und Rollbackentscheidungen je Operation nachvollziehbar. Das Journal ist ein Betriebs- und Auditnachweis und keine zweite sichtbare Content-History.

Mandantenspezifische Waste-Stammdaten gehören nicht zum zentralen `iam`-Snapshot. Ihr kanonisches Provisioning liegt in `packages/waste-management-runtime/src/operations/waste-management-operations.schema.ts`. Für ortsbezogene News-Zielgruppen enthält `waste_cities` dort die optionale Spalte `postal_code`; neu auswählbar sind nur aktive Abholorte mit vollständigem Stadt-, Postleitzahl- und Straßenbezug. Eine Hausnummer ist optional: Ist sie vorhanden, wird sie Bestandteil des Zielschlüssels; ohne Hausnummer gilt das Ziel für die gesamte Straße.

Der Studio-Tab `Stammdaten` bearbeitet die vier bestehenden Tabellen `waste_regions`, `waste_cities`, `waste_streets` und `waste_house_numbers`; es entsteht keine parallele Hierarchie. Löschungen bestimmen den Teilbaum über IDs und führen die Abhängigkeitslöschung in einer serialisierbaren Tenant-Transaktion aus. Beim bestätigten Elternwechsel werden die betroffenen Abholort-Bezüge aktualisiert und vorhandene E-Mail-Abos einschließlich Positionen und aller Outbox-Zeilen (auch `sent`) gemeinsam gelöscht. Beim Löschen kann alternativ ein Zieleintrag derselben Entitätsart gewählt werden: Die Quelle wird nach Übertragung ihrer Daten gelöscht. Dubletten werden rekursiv ausschließlich unter dem bereits aufgelösten Ziel-Elterneintrag zusammengeführt (Orte: exakter Name und gleiche Postleitzahl; Straßen: exakter Name; Hausnummern: exakte Nummer). Unterschiedliche Orte behalten gleichnamige Straßen getrennt. Abholorte mit identischer vollständiger Zieladresse werden zusammengeführt; Aktivität, Tourenverknüpfungen, Abholtermine einschließlich Notizen und Terminzuordnungen bleiben erhalten. Betroffene Quell-Abos samt Positionen und Outbox werden gelöscht. Eine Änderung der Adressdaten in Quelle oder Ziel seit der Vorschau erfordert eine erneute Bestätigung; alle Schreiboperationen werden gemeinsam zurückgerollt, wenn die Transaktion fehlschlägt. Die Tabellenstruktur und FK-Aktionen bleiben unverändert.

Der Mainserver-Abgleich führt in jeder Waste-Tenant-Datenbank zusätzlich den Singleton `waste_mainserver_source_state`. Statement-Trigger auf den materialisierungsrelevanten Waste-Tabellen erhöhen dessen monotone `BIGINT`-Revision und `changed_at` transaktional. Der Sync liest Revision und Fachdaten in einem konsistenten Snapshot und speichert die verarbeitete Revision ausschließlich im Ergebnis des zentralen Jobs `waste-management.sync-mainserver`. Die Tabelle bleibt deshalb bewusst außerhalb von `studio-db-schema-final.sql`: Dieser Snapshot beschreibt nur die zentrale Studio-Datenbank. Bestands-Tenants erhalten den Vertrag über die versionierte Migration `20260827_01_add_mainserver_source_revision`.

### 7. Media-Management

Kernmodell für hochgeladene und referenzierte Medien:

- `iam.media_assets`
- `iam.media_variants`
- `iam.media_references`
- `iam.media_upload_sessions`
- `iam.media_storage_usage`
- `iam.media_storage_quotas`
- `iam.media_content_save_operations`
- `iam.media_content_save_operation_references`

Kernidee:

- Assets, Varianten, Upload-Sessions und Referenzen sind getrennt modelliert.
- `media_assets.media_type` erlaubt `image` und `audio`. MP3-Originale werden erst nach erfolgreichem Scan freigegeben und erhalten keine Bildvarianten. Die additive Migration `0123_iam_media_audio` bleibt bei einem Rollback des App-Images angewendet.
- Weiterbearbeitbare Bilder ergänzen `media_assets` um `editing_source_asset_id` (instanzgebundener Selbstbezug mit `ON DELETE RESTRICT` und Index), `editing_source_key` (ausschließlich private Grundlage) und `editing_document` (privates, versioniert validiertes JSON-Objekt). Quellbezug und eigene Grundlagendatei schließen einander aus; normale API-Projektionen enthalten diese Felder nicht. Es entsteht keine Versionshistorie oder weitere Tabelle.
- `media_assets.deletion_pending` markiert einen begonnenen Löschvorgang vor Storage-I/O. Der normale Asset-Upsert ändert diese Markierung nicht. Kopienanlage und Referenzanlage müssen die betroffene Quelle im bestehenden Transaktionspfad sperren und diese Markierung prüfen; nach einem Storage-Fehler bleibt die Löschung wiederholbar.
- Automatische Aufnahmen verwenden die vorhandene Medien-UUID als stabile Identität aus Instanz, aktiver Quellkonfiguration und Storage-Key. Ein einmaliger Insert berücksichtigt alle bestehenden Unique-Constraints; nur der Gewinner legt die Session an. Quellkennung, Key, ETag und Bytezahl liegen im vorhandenen technischen JSON. Sammlung der UUIDs verwendet den bestehenden Primärschlüssel; es entsteht kein neuer Index und keine Schemamigration.
- Optionale Medien-Tags liegen als validierte Liste im vorhandenen `media_assets.metadata`-JSONB. Suchtext und einzelner Tag-Filter werden innerhalb derselben Instanz serverseitig angewendet; dafür entsteht keine eigene Taxonomietabelle oder Schemamigration.
- Der manuelle lesende Bestandsscan speichert seinen Bericht ausschließlich im vorhandenen Studio-Job-Ergebnis unter `result_payload.plugin.report`. Er verändert keine Asset-Datensätze oder Scan-Marker; dafür ist keine Schemamigration erforderlich.
- Der erfolgreiche Scan neuer Uploads liegt als `scanStatus: clean` im vorhandenen `media_assets.technical`-JSONB und wird mit derselben Finalisierung gespeichert. Er hält die gewählte Sichtbarkeit für den vorhandenen Änderungspfad fest; zusätzliche Spalten oder Tabellen sind nicht erforderlich.
- Speicherverbrauch und Limits werden relational pro Instanz geführt. Die Bereinigung provisorischer Assets gibt ausschließlich bereits gebuchte Kontingente für `upload_status = processed` und `processing_status = ready` frei; diese Zustände und die Buchung werden atomar finalisiert. Ausstehende, fehlgeschlagene oder blockierte Uploads werden ohne Quotenabzug entfernt.
- Content-Editoren halten neu gewählte Dateien zunächst ausschließlich als lokale Browser-Entwürfe. Erst beim fachlichen Speichern werden sie einer benutzergebundenen `media_content_save_operation` zugeordnet und als `provisional` hochgeladen.
- `media_content_save_operations.editorial_write_claimed_at` belegt den einmaligen Schreibversuch für verwaltetes Audio. Studio beansprucht die Operation atomar mit ihren vorbereiteten Asset-Referenzen und bindet dabei die Ziel-ID einer Bearbeitung.
- Der bestehende Referenzabschluss kann nach bestätigtem Inhaltserfolg auch `outcome_unknown` oder `reconciliation_required` nach `content_saved` überführen. Instanz, Actor und vorhandene Ziel-ID bleiben gebunden; `abandon_pending` und `abandoned` sind ausgeschlossen. Ein bereits `committed` abgeschlossener Vorgang wird nicht wieder zu `content_saved` herabgestuft; sein wiederholter Commit ersetzt keine inzwischen neueren Zielreferenzen. Dies ist ein Operationsübergang ohne Schemaänderung.
- Provisorische Assets sind nicht Teil der Medienbibliothek. Nach erfolgreichem Content-Write ersetzt ein atomarer Commit die Zielreferenzen und aktiviert die zugehörigen Assets; bei einem eindeutig fehlgeschlagenen Write werden die provisorischen Objekte über denselben Operationskontext entfernt.
- Aktive Assets werden für die gemeinsame Cursor-Paginierung mit dem Bucket über einen binär (`COLLATE "C"`) sortierten Storage-Key-Index gelesen.
- `provisional_operation_id`, `provisional_owner_subject`, `provisional_draft_id` und `provisional_expires_at` begrenzen Zugriff, Idempotenz und spätere Reconciliation. Unklare Write-Ausgänge werden nicht durch voreiliges Löschen verschleiert.
- Die Annahme eines Medienuploads speichert Session-Claim, Studio-Job und Graphile-Enqueue atomar; die Session-ID dient als stabile Job-ID. `media_upload_sessions.claim_token` wird vom Worker bei jedem Versuch erneuert und grenzt dessen Verarbeitung eindeutig ab. Varianten liegen bis zur token-geschützten Finalisierung unter claim-isolierten Storage-Keys. Dadurch kann ein durch Recovery abgelöster Verarbeiter weder veröffentlichte Varianten überschreiben noch Objekte eines anderen Claims löschen. Die Finalisierung provisorischer Assets sperrt zusätzlich die zugehörige Content-Speicheroperation und akzeptiert nur `preparing` oder `uploading`.

### 8. Technische Hilfs- und Betriebsdaten

- `iam.idempotency_keys`
- `public.goose_db_version`

Kernidee:

- `idempotency_keys` schützt mutierende Abläufe gegen Wiederholung. Create-Retries der Instanz-Provisionierung binden den Idempotency-Key zusätzlich über einen kanonischen SHA-256-Fingerprint an den ursprünglichen fachlichen Payload; Secret-Werte bleiben daraus ausgeschlossen, ihre ursprüngliche Anwesenheit ist jedoch gebunden. Abweichende oder historisch nicht belegbare Payloads werden fail-closed als Wiederverwendung abgelehnt.
- `goose_db_version` dokumentiert den tatsächlich angewendeten Migrationsstand.

### 9. Externe Waste-Fachdatenbank

Die instanzbezogene Waste-Fachdatenbank ist technisch von der zentralen IAM-/Governance-Persistenz getrennt. Der kanonische migrationsbasierte Studio-Snapshot unter `docs/development/studio-db-schema-final.sql` dokumentiert ausschließlich die zentrale Studio-Datenbank. Das Runtime-Schema der externen Waste-Fachdatenbank wird separat in `packages/waste-management-runtime/src/operations/waste-management-operations.schema.ts` gepflegt.

Kernidee:

- Fachliche Tabellen der externen Waste-Schemata dürfen nicht stillschweigend in den Soll-Snapshot der zentralen Studio-Datenbank aufgenommen werden.
- Die zentral gespeicherten Tabellen `waste_email_reminder_subscriptions`, `waste_email_reminder_subscription_items` und `waste_email_reminder_outbox` sind über `packages/data/migrations/*.sql` reproduzierbar und deshalb Teil des kanonischen Studio-Snapshots.
- `waste_location_tour_links`, `waste_location_tour_pickup_dates`, `waste_tour_assignments` und `waste_tour_assignment_locations` gehören dagegen zum externen, instanzbezogenen Waste-Schema und werden über den runtime-nahen Schema-Pfad reproduzierbar erzeugt. Die Zuordnungstabelle `waste_location_tour_links` verbindet ausschließlich Ort und Tour; für alle zugeordneten Abholorte gilt der zentrale Tourzeitraum aus `waste_tours.first_date` und `waste_tours.end_date`.
- `waste_tours.status` ist dort die fachliche Source of Truth mit `draft`, `published` und `archived`; nur `published` ist öffentlich und operativ. Die versionierte Migration `20260915_01_add_waste_tour_status` bildet Legacy-`active = true` auf `published` und `false` auf `draft` ab. Bis Studio und Public-Waste nachweislich umgestellt sind, synchronisieren befristete Trigger beide Schreibrichtungen und lehnen explizit widersprüchliche Doppelangaben ab. `status` und `active` besitzen in dieser Phase bewusst keine Datenbank-Defaults, damit ausgelassene Werte von solchen Doppelangaben unterschieden und ein vollständig ausgelassener Status weiterhin als `draft`/`false` initialisiert werden kann. Danach werden Trigger, Legacy-Spalte und Legacy-Index im Contract-Schritt entfernt. Der zentrale Snapshot `studio-db-schema-final.sql` bleibt davon unberührt.
- `waste_tours.reviewed_on` ist im externen Waste-Schema ein optionales Kalenderdatum. Die Migration `20261128_01_add_waste_tour_review` und die Neuprovisionierung installieren dieselben Trigger. Sie löschen das Datum bei Änderungen an Tourstammdaten, Abfallarten, Abholpunktzuordnungen, Einsätzen, Einzelterminen, tourbezogenen Ausweichterminen, globalen Terminverschiebungen, Wiederholungsintervallen verwendeter Turnusvorlagen und wirksamen Feiertagsregeln. Änderungen an Datum, Geltungsumfang oder Verschiebungsrichtung einer konfigurierten Feiertagsregel setzen die Prüfdaten instanzweit zurück. Bei globalen Verschiebungen zählen die bisher und die neu betroffenen Touren. Der Prüfstand ist unabhängig vom Veröffentlichungsstatus und wird bei Duplikaten und neu angelegten Folgetouren nicht übernommen.

Für den aktuellen Waste-PDF-Export-Shift ist wichtig:

- Das verpflichtende Fraktionskürzel `waste_fractions.pdf_short_label` gehört zur externen Waste-Fachdatenbank, nicht zur zentralen Studio-DB; Legacy-Daten werden im runtime-nahen Waste-Migrationspfad deterministisch aus Fraktionsname oder ID backfilled.
- Die Reminder-Konfiguration der externen Tabelle `waste_fractions` verwendet dort `reminder_config JSONB` als Source of Truth; die früheren Flachspalten (`reminder_count`, `first_reminder_max_lead_days`, `second_reminder_max_lead_days`, `reminder_channel_*_enabled`) bleiben im runtime-nahen Schema nur als Migrationsquelle und Kompatibilitätsoberfläche erhalten.
- Die externe Tabelle `waste_location_tour_pickup_dates` enthält zusätzlich das optionale Feld `note TEXT` für terminbezogene Hinweise; dieser Task führt dafür zunächst die Schema- und Typoberfläche ein, die Anbindung in Repository, Import und UI folgt in späteren Tasks desselben Plans.
- Die externen Tabellen `waste_tour_assignments` und `waste_tour_assignment_locations` bilden explizite Tour-Einsätze mit einem optionalen gemeinsamen Hinweis und mehreren Abholorten ab. Beim Anwenden des Runtime-Schemas wird jeder Datensatz aus `waste_location_tour_pickup_dates` idempotent als eigener Einsatz mit genau einem Ort übernommen. Bestehende Einsätze werden dabei nicht überschrieben.
- `public.sva_waste_schema_migrations` protokolliert in jeder externen Tenant-Datenbank die erfolgreich angewendeten, versionierten Waste-Migrationen. Der geschützte Promote-One-shot führt nur ausstehende Migrationen transaktional aus; der Schema-Builder für Neuprovisionierungen wird nicht als wiederholbarer Bestands-Reconcile verwendet.
- `waste_tour_date_shifts.original_date` und `actual_date` sind zeitzonenfreie PostgreSQL-`DATE`-Werte. Partielle Unique-Indizes erzwingen pro Tour entweder genau eine jahresbezogene Regel für das vollständige Ursprungsdatum oder genau eine jährliche Grundregel für Monat und Tag. Repository-Reads formatieren beide Werte ausdrücklich mit `to_char(..., 'YYYY-MM-DD')`, sodass auch ein abweichendes Session-`DateStyle` den externen ISO-Vertrag nicht verändert; Writes binden ausschließlich validierte ISO-Strings als `::date`.
- Die ursprüngliche Date-only-Konvertierung stoppt bei vorhandenem Ausweichtermin-Bestand. Die nachfolgende Migration `20261130_01_allow_waste_tour_pickup_cancellations` erhält vorhandene Zeilen und erlaubt NULL als expliziten Ausfall. Der Check erzwingt Jahresbezug und einen leeren Folgeeffekt. Getrennte partielle Unique-Indizes für Ausfälle und Verschiebungen lassen je Typ höchstens eine jahresspezifische Zeile pro Tour und Ursprungsdatum zu.
- Der zentrale SQL-Snapshot verweist auf die externe Waste-Migration. Die DDL liegt im Waste-Migrationskatalog und im Runtime-Schema für Neumandanten.
- Die öffentlichen E-Mail-Erinnerungen persistieren Pending- und aktive Abonnements in `waste_email_reminder_subscriptions`, die Fraktions-/Zeitfenster-Zuordnung in `waste_email_reminder_subscription_items` und DOI-/Reminder-Versandaufträge ressourcenschonend in `waste_email_reminder_outbox`.
- `waste_email_reminder_subscription_items` speichert einen individuellen Vorlauf in `lead_days` (0 bis 14) und eine deutsche Ortszeit in `reminder_local_time` (minutengenau). Der Check verlangt beide Werte gemeinsam. Sind beide NULL, verwendet die Versandplanung den bisherigen Slot-Standard und 06:00 UTC. Die zentrale Migration `0127_waste_email_reminder_timing`, die versionierte Waste-Tenant-Migration `20261203_01_add_waste_email_reminder_timing` und die Neuprovisionierung installieren denselben Vertrag.
- `email` und `email_hash` sind bei beendeten E-Mail-Abos nullable. Der Constraint `waste_email_reminder_subscriptions_live_address_check` hält beide Felder für `pending` und `active` verpflichtend. Dafür sind die zentrale Schema-Migration `0121_waste_email_subscription_address_redaction` und die versionierte Waste-Tenant-Migration `20261123_01_allow_waste_subscription_address_redaction` vorgesehen. Beide Schemaänderungen sind frei von Datenbereinigungen. Der Ablauf-Job löscht fällige unbestätigte Abos und ihre abhängigen Zeilen. Die Abmeldung leert Adresse, Hash und Versand-Payloads atomar und erhält Status sowie den Nachweis für eine wiederholbare Abmeldung.
- Der runtime-nahe Backfill in `packages/waste-management-runtime/src/operations/waste-management-operations.schema.ts` schreibt `reminder_config` deterministisch aus den Legacy-Spalten und überschreibt vorhandene JSON-Konfigurationen nicht.
- Das Sollschema für Neuprovisionierungen liegt unter `packages/waste-management-runtime/src/operations/waste-management-operations.schema.ts`; versionierte Bestandsmigrationen liegen getrennt unter `deploy/portainer/migrate-waste-tenants.mjs`.
- `calendarWebUrl` bleibt Teil von `iam.instance_external_interfaces.public_config` in der zentralen Studio-DB.
- Die PDF-Stamminhalte `pdfBrandingAssetUrl` und `pdfContactBlock` haben ihre führende Quelle im tenantbezogenen PostgreSQL-Waste-Schema in `waste_settings`; die zentrale Studio-DB dient dafür nur noch als Legacy-Fallback älterer Bestandsdaten. Diese externe Tabelle gehört bewusst nicht zum IAM-/Goose-Migrationspfad der Studio-DB, sondern nur zum runtime-nahen Waste-Migrationspfad.
- Dieselbe externe Tabelle enthält `disruption_location_enabled BOOLEAN NOT NULL DEFAULT FALSE` und `disruption_all_locations_enabled BOOLEAN NOT NULL DEFAULT FALSE`. Beide Optionen sind unabhängig, Bestandsmandanten bleiben durch die Defaults deaktiviert. Neuprovisionierungen erhalten die Spalten über den Runtime-Schema-Builder; bestehende Tenant-Datenbanken über die verifizierte Migration `20260901_01_add_waste_disruption_settings`.
- Die öffentliche E-Mail-Erinnerungskonfiguration und ihr Signierschlüssel werden beim Speichern der Waste-Einstellungen aus der ausgewählten Studio-Schnittstelle in `public.waste_settings.email_reminder_config JSONB` und `email_reminder_signing_secret TEXT` der zugehörigen Tenant-Datenbank projiziert. Der öffentliche Dienst liest sie pro Kalender- oder Erinnerungsanfrage mit seiner tenantgebundenen Public-Rolle. Die Bestandsmigration `20261018_01_add_waste_email_reminder_settings` ergänzt beide nullable Spalten; fehlende oder ungültige Konfiguration sowie ein fehlender Signierschlüssel bei aktivem Dienst schalten die öffentliche Anmeldung nicht frei.
- Der zentrale Snapshot `studio-db-schema-final.sql` erhält dafür keine fachliche Tabelle oder Spalte: Er dokumentiert weiterhin ausschließlich die zentrale Studio-Datenbank und weist die externe Schemaänderung nur als Abgrenzungskommentar aus.

## Wichtige Beziehungen

- Fast alle fachlichen Tabellen hängen direkt oder indirekt an `iam.instances`.
- Multi-Tenancy wird überwiegend über `instance_id` modelliert.
- Row-Level-Security ist für viele `iam`-Tabellen aktiv und Teil des Sicherheitsmodells.
- `accounts` ist der zentrale Referenzpunkt für Nutzer in Rollen-, Gruppen-, Audit- und Compliance-Tabellen.
- `media_*` und `content_*` sind nicht separat in eigenen Schemas isoliert, sondern aktuell ebenfalls unter `iam` angesiedelt.

## Wo man ins Detail schaut

- Vollständiger Live-SQL-Dump:
  - `artifacts/db-schema/studio-live-schema-2026-05-08.sql`
- Vollständiger Soll-SQL-Dump im finalen Repo-Stand:
  - `docs/development/studio-db-schema-final.sql`
- Erwarteter Soll-Stand über Migrationen:
  - `packages/data/migrations/`
- Einstieg in die erste Basismigration:
  - `packages/data/migrations/0001_iam_core.sql`
- Aktuell noch nicht live angewendete Repo-Migration:
  - `packages/data/migrations/0038_iam_role_permission_ownership.sql`

## Refresh des Live-Dumps

Der aktuelle Dump wurde lokal read-only per Quantum CLI aus dem laufenden `studio`-Postgres erzeugt.

Beispiel:

```bash
mkdir -p artifacts/db-schema

TERM=dumb quantum-cli exec \
  --endpoint sva \
  --stack studio \
  --service postgres \
  --slot 1 \
  -c "sh -lc 'pg_dump --schema-only --no-owner --no-privileges -U \"sva\" -d \"sva_studio\" </dev/null'" \
  | perl -pe 's/\e\[[0-9;?]*[ -\/]*[@-~]//g; s/\0//g' \
  | sed '/^time=/d' \
  > artifacts/db-schema/studio-live-schema-YYYY-MM-DD.sql
```

Danach sollte zusätzlich geprüft werden:

```bash
TERM=dumb quantum-cli exec \
  --endpoint sva \
  --stack studio \
  --service postgres \
  --slot 1 \
  -c "sh -lc 'psql -X -q -At -F \"|\" -U \"sva\" -d \"sva_studio\" -c \"SELECT version_id, is_applied FROM goose_db_version ORDER BY id DESC LIMIT 5;\" </dev/null'" \
  | perl -pe 's/\e\[[0-9;?]*[ -\/]*[@-~]//g; s/\0//g' \
  | sed '/^time=/d;/^$/d'
```

## Refresh des finalen Soll-Snapshots

Der Soll-Snapshot wird lokal aus einem sauberen Postgres-Stand erzeugt:

```bash
pnpm nx run data:db:reset
pnpm nx run data:db:up
pnpm nx run data:db:migrate

export PGPASSWORD="${PGPASSWORD:?lokales DB-Passwort setzen}"

pg_dump \
  --schema-only \
  --no-owner \
  --no-privileges \
  -h 127.0.0.1 \
  -p 5432 \
  -U sva \
  -d sva_studio \
  > docs/development/studio-db-schema-final.sql
```

## Nächste sinnvolle Ausbaustufen

- Vergleich Live-Dump gegen `packages/data/migrations/` automatisieren
- ER-Darstellung oder tabellarische Spaltenübersicht aus dem Live-Dump generieren
- Drift-Gate für `studio` definieren, damit fehlende Migrationen früher sichtbar werden

Die Credential-Recovery kann bisher fehlende Zeilen in `iam.permission_cache_instance_revisions` und `iam.permission_cache_user_revisions` mit dem bereits geltenden impliziten Startwert `1` materialisieren. Das verändert keine Berechtigung und erhöht keine Revision. Beide Zeilen werden für den lokalen Credential-Commit gehalten (`FOR SHARE`), sodass die vorhandenen Revisions-UPSERTs mit der Rücksicherung serialisieren; ein Audit-/Write-Abbruch rollt auch diese Initialisierung zurück. Das SQL-Schema bleibt unverändert.

### Relationale Waste-Tour-Fraktionen

Die instanzbezogenen Waste-Datenbanken speichern die Tour–Fraktions-Beziehung in `waste_tour_fractions(tour_id UUID, fraction_id UUID, position INTEGER)`. Der Primärschlüssel verhindert doppelte Paare; eine eindeutige Position erhält die bisherige Reihenfolge. Tourlöschung entfernt ihre Zuordnungen, Fraktionslöschung wird bei vorhandenen Zuordnungen durch `ON DELETE RESTRICT` gesperrt und als HTTP 409 beantwortet. Die bestehenden fachlichen Mindestanzahlprüfungen bleiben erhalten.

Die versionierte Migration `20261030_01_expand_waste_tour_fractions` übernimmt gültige Arrays verlustfrei und bricht bei ungültigen UUIDs, NULL-/Leereinträgen, Dubletten oder fehlenden Fraktionen ab. Während Expand bleibt `waste_tours.waste_fraction_ids` ausschließlich als befristeter Kompatibilitätseingang bestehen: alte Writes aktualisieren die Beziehung per Definer-Trigger atomar. Runtime-Rollen dürfen die Beziehungstabelle lesen, aber nicht direkt ändern. Neue Schreiber nutzen `upsert_waste_tour(...)`, das Stammdaten und `replace_waste_tour_fractions(uuid, text[])` atomar ausführt; neue Leser verwenden ausschließlich die Beziehung. Beide Definer-Pfade verwenden einen festen sicheren Search-Path und schemaqualifizierte Tabellen; die Schreibfunktionen sind nur der administrativen Runtime zugänglich.

`20261030_02_contract_waste_tour_fractions` ist nicht Teil der standardmäßig ausgewählten Migrationen. Erst `WASTE_TOUR_FRACTIONS_CONTRACT_CONFIRMED=true` im bestehenden Migrationsprofil bestätigt den vollständigen Wechsel aller Studio-, Kalender- und Worker-Versionen, das Ende alter Rollback-Kandidaten und den Backup-/Restore-Nachweis. Contract ersetzt den Körper der Zuordnungsfunktion durch direkte relationale Writes und entfernt nach erneutem Bestandsvergleich den Kompatibilitätstrigger, die Arrayspalte und ihren GIN-Index. Bis zur separat freigegebenen Aktivierung bleibt die Brücke bestehen. Der kanonische Bedienablauf bleibt [Studio-Rollout](../guides/studio-rollout-process.md).

Der zentrale Snapshot `studio-db-schema-final.sql` wurde auf Betroffenheit geprüft und bleibt unverändert: Diese Fachbeziehung gehört zu den getrennten Waste-Tenant-Datenbanken, nicht zu den zentralen `packages/data/migrations/`. Schema-Builder und versionierter Waste-Katalog werden durch PostgreSQL-Integrationstests auf denselben Expand-Vertrag geprüft.

## Managed competence languages (migration 0112)

`iam.accounts.competence_languages` is a non-null text array, defaulting to an empty list. The managed account editor validates up to 40 canonical language tags. Omitted PATCH values preserve existing data; an explicit empty list clears it. This field is independent of interface language and is unavailable to self-profile writes. It grants no permission or sworn status. Migration 0112 does not enable recording or grant recording permissions.

### Tenant login MFA policy (migration 0113)

`iam.instances` owns `login_mfa_desired_mode` (optional by default), nullable
`login_mfa_applied_mode`, monotonic `login_mfa_revision`, nullable verified
`login_mfa_applied_revision`, and `login_mfa_run_id` referencing the existing
Keycloak provisioning run. No existing realm is marked verified by migration.
The latest run supplies pending/failure diagnostics; failed reconciliation retains
the last verified mode. Completion compares desired revision, mode and run ID,
preventing superseded workers from certifying a newer request. Tenant writes,
run creation and the existing instance audit event share the scoped transaction.

### Studio-Tenants endgültig löschen — Migration 0114

`iam.delete_studio_instance(text, timestamptz, text, text)` entfernt ausschließlich die
lokalen Daten einer archivierten Studio-Instanz im aktuellen RLS-Scope. Die Funktion
läuft mit den Rechten des Aufrufers, prüft den bestätigten Änderungsstand und sperrt
Instanzmutationen mit dem bestehenden Advisory-Lock. Aktive Aufbewahrungssperren
sowie ausstehende oder laufende Jobs und Provisionings blockieren den Vorgang.
Referenzen werden vor dem Registry-Cascade entfernt; ein Fehler rollt den gesamten
Funktionsaufruf zurück. Ein `instance.deleted`-Eintrag bleibt im Plattform-Audit.

Die ergänzenden Katalog-Policies erlauben das Entfernen kommunaler Drafts und Releases
nur für den archivierten Tenant im expliziten Löschkontext. Globale Manifeste und
Releases bleiben unveränderlich. Der Löschpfad besitzt keine Mainserver-, Keycloak-,
Objektspeicher- oder Plugin-Datenbank-Aufrufe. Externe Ressourcen bleiben erhalten.

## Kommunaler Anwendungsarbeitsplatz

Migration `0115_application_workspace_settings` ergänzt `iam.application_workspace_settings` mit einer Konfiguration je Instanz: Version, geordnete Kacheln als JSON und Änderungszeitpunkt. Der Instanz-Fremdschlüssel löscht die Konfiguration bei Instanzlöschung. Erzwungene RLS erlaubt Zugriff ausschließlich bei passendem `iam.current_instance_id()`; auch fehlender Kontext wird abgelehnt. Schreibzugriffe erfolgen mit Versionsprüfung und Audit im selben Host-Transaktionskontext. Plugin-Deaktivierung löscht keine Daten; die Down-Migration erhält den Bestand für ältere Runtimes.

### Datenmigration 0116: Standard Redakteur

`0116_iam_standard_editor_role.sql` ergänzt einmalig tenantlokale Rollen und redaktionelle Grants einschließlich Cache-Invalidierung. Die Migration verändert ausschließlich Daten; Tabellen, Constraints, RLS und Funktionen bleiben unverändert, daher bleibt der Schema-Snapshot unverändert. Sie ist hier als Repo-Soll dokumentiert; daraus folgt kein Nachweis einer Live-Ausführung. Rollen-/Grant-Kollisionen stoppen den Backfill atomar. Der Down-Pfad erhält inzwischen angepasste Rollen und Mitgliedschaften.

### Mapstick-Anbieter — Migration 0119

Migration `0119_iam_mapstick_provider.sql` erweitert ausschließlich das vorhandene
Provider-Enum in den JSON-Metadaten von `iam.external_interface_types` um `mapstick`.
Tabellen, Spalten, Indizes und RLS bleiben unverändert. Der SQL-Schemasnapshot erhält
daher keine DDL-Erweiterung. Down lässt den additiven Anbieterwert bestehen, damit
bereits eingerichtete externe Schnittstellen weiter gültig bleiben.

Die Mandantenzuordnung erfolgt ausdrücklich nicht durch eine globale Seed-Migration:
Nur Installationen mit `SVA_MANAGED_MAPSTICK_URL` richten die externe Schnittstelle
automatisch über den vorhandenen Registry-Pfad ein. Neue Mandanten erhalten sie bei
der Provisionierung, bestehende beim ersten Schnittstellen-/Kartenaufruf. Die
Einrichtung sperrt die Mandantenzeile innerhalb der bestehenden RLS-Transaktion und
prüft den gespeicherten Datensatz vor dem Commit unabhängig zurück.

### Veranstaltungsvorlagen (0132)

`iam.event_templates` speichert benannte Formularwerte und Medienreferenzen je Instanz und Organisation. Der normierte Name ist innerhalb dieses Bereichs eindeutig. Die RLS-Policy prüft die Instanz, die Veranstaltungsroute zusätzlich die aktive Organisation. Beim Löschen der Organisation entfallen ihre Vorlagen. Der Down-Schritt löscht alle Vorlagen.
