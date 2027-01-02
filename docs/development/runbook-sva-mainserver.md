# Runbook SVA Mainserver

## Zweck

Dieses Runbook beschreibt Betrieb, Fehlerdiagnose und Notfallmaßnahmen für die serverseitige SVA-Mainserver-Integration in Studio.

## Betriebsgrenzen

- Studio greift ausschließlich serverseitig auf den Mainserver zu.
- Persönliche Credentials liegen in Keycloak-Attributen. Organisationscredentials werden verschlüsselt in `iam.organization_mainserver_credentials` geführt; der zugeordnete technische Keycloak-Account hält eine zusätzliche Kopie, die nicht pauschal neuer oder führend ist.
- Instanzgebundene Endpunkte liegen in `iam.instance_integrations`.
- Der Kill-Switch pro Instanz ist das Feld `enabled` in `iam.instance_integrations`.

## Fehlercodes

| Fehlercode                      | Bedeutung                                                       | Typische Ursache                                        | Sofortmaßnahme                                  |
| ------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------- |
| `config_not_found`              | Keine Mainserver-Konfiguration zur Instanz gefunden             | fehlender Datensatz in `iam.instance_integrations`      | Datensatz prüfen/anlegen                        |
| `integration_disabled`          | Integration ist betriebsseitig deaktiviert                      | `enabled = false`                                       | nur nach Freigabe wieder aktivieren             |
| `invalid_config`                | Upstream-URL verletzt das erlaubte Schema                       | `http` auf externen Hosts, URL mit Credentials/Fragment | URL korrigieren, erneute Diagnostik             |
| `database_unavailable`          | Instanzkonfiguration konnte nicht aus der IAM-DB geladen werden | Postgres nicht erreichbar, Connection-Fehler            | Postgres/Netzwerk prüfen, Logs korrelieren      |
| `identity_provider_unavailable` | Keycloak-Attribute konnten nicht gelesen werden                 | Keycloak-Ausfall, Rechteproblem, Admin-API-Störung      | Keycloak/API-Fehler prüfen                      |
| `missing_credentials`           | API-Key/Secret fehlen für den Benutzer                          | leere oder unvollständige Keycloak-Attribute            | Credentials für den Benutzer neu setzen         |
| `token_request_failed`          | OAuth2-Tokenabruf schlug mit Nicht-Auth-Status fehl             | 5xx/4xx vom OAuth-Endpunkt                              | Upstream-Status und Retry-Logs prüfen           |
| `unauthorized`                  | Upstream lehnt Credentials/Token ab                             | falscher API-Key/Secret, ungültiges Token               | Credentials rotieren und Benutzer testen        |
| `forbidden`                     | Lokale oder Upstream-Berechtigung fehlt                         | fehlende Studio-Rolle oder Mainserver-Rechte            | lokale Rollen und Mainserver-Rechte prüfen      |
| `network_error`                 | Netzwerk- oder Timeout-Fehler                                   | DNS/Netzwerk/Timeout/503 trotz Retry                    | Upstream-Erreichbarkeit und Timeout-Logs prüfen |
| `graphql_error`                 | GraphQL antwortet mit fachlichem Fehlerarray                    | Schema-/Resolver-Fehler upstream                        | Response-Details und Snapshot-Drift prüfen      |
| `invalid_response`              | OAuth2- oder GraphQL-Body verletzt den erwarteten Contract      | HTML statt JSON, unvollständige Antwort, Schema-Drift   | Upstream-Response und Snapshot prüfen           |

## Host-geführte Inhaltsübersicht

Die redaktionelle Übersicht und die angebundenen Fachlisten lesen über `GET /api/v1/iam/contents`. Der Host liefert die autorisierten und deduplizierten Zeilen aus der persistierten Projektion `iam.content_list_projection` und wendet Fachfilter vor Trefferzählung und Seiteneinteilung an.

Betriebsrelevante Regeln:

- Die früheren Listen-GETs unter `/api/v1/mainserver/` für `jobs`, `construction-sites`, `tours`, `generic-items`, `faqs`, `cockpit-cards` und `projects` antworten mit `405`. Detail-, Schreib- und Auswahlaufrufe verwenden weiterhin ihre jeweiligen Fachendpunkte.
- Das Listen-Read-Model liegt in `iam.content_list_projection`; der Mainserver-Sync- und Fehlerstatus pro Typ und Instanz liegt in `iam.content_list_projection_sync_state`.
- Lokale IAM-Inhalte bleiben triggerbasiert sofort in der Projektion sichtbar.
- Der Host synchronisiert die registrierten Mainserver-Typen im Hintergrund. Ein Listenrequest wartet keinen Vollabgleich ab.
- Der reguläre paginierte Slim-Abgleich sowie Touren laufen bei Seitenfortschritt auch über 5.000 Einträge hinaus bis zum bestätigten Quellenende. Der generische Abgleich setzt die Suche nach einem Abschnitt von rund 10.000 Rohdatensätzen am nächsten Offset fort. Wiederholte Seiten führen zum Abbruch ohne Bereinigung. Für unpaginierte Quellen, den Legacy-Adapter und die Gesamtauswahl zur Inhaberübertragung bleibt die Schutzgrenze bestehen.
- Die Kartenansicht nutzt die erste gültige Position aus der Projektion. Bei laufendem Abgleich zeigt sie die bisher bekannten gefilterten und verorteten Treffer und aktualisiert die Übersicht alle fünf Sekunden. Bestehende Slim-Zeilen erhalten Koordinaten beim nächsten erfolgreichen Abgleich.
- Ein Mainserver-Typ gilt aktuell für fünf Minuten als frisch. Ist der Snapshot älter, markiert der Host die Liste als veraltet und startet dedupliziert einen Hintergrund-Sync.
- Existiert bereits ein letzter erfolgreicher Snapshot, bleibt dieser auch bei Sync-Fehlern lesbar. `GET /api/v1/iam/contents` liefert dann den letzten Stand plus Diagnosemetadaten statt eines blockierenden Ladepfads.
- Existiert für einen angefragten Mainserver-Typ noch nie ein erfolgreicher Snapshot, antwortet `GET /api/v1/iam/contents` weiterhin mit einem regulären Listenfehler.
- Der Listenresponse enthält projektionsbezogene Metadaten wie `lastSucceededAt`, `lastStartedAt`, `lastFailedAt`, `lastErrorCode`, `isStale` und `isSyncRunning`.
- Die Übersicht kann einen manuellen Refresh über `POST /api/v1/iam/contents/refresh` auslösen. Dieser Endpunkt startet oder dedupliziert einen serverseitigen Sync; er umgeht keinen Browser- oder HTTP-Cache.
- Die Listen-Pagination der Übersicht ist serverseitig führend. Große Bestände müssen sich daher zuerst über die Antwortzeiten von `/api/v1/iam/contents` und erst danach über einzelne Mainserver-Adapter diagnostizieren lassen.
- Im Modus `automatic` liest der Host die persönliche und bei aktiver Organisation auch die organisatorische Quellsicht. Eine bestätigte Teilmenge bleibt bei einem Quellfehler nutzbar und die Trefferzahl bleibt vorläufig. `org_only` begrenzt die Autorenwahl für Neuanlagen.
- Redaktionelle Fachdetails unter `/api/v1/mainserver/*` können im Modus `automatic` die verfügbaren Quellsichten verwenden. Ein explizit gebundener Editor- oder Schreibkontext wird am jeweiligen Fachpfad geprüft. Ist kein erlaubter Treffer verfügbar und eine erforderliche Quellsicht technisch gestört, bleibt der technische Fehler erkennbar.
- Nach bestätigten Mainserver-Mutationen gleicht der Host die betroffene Quell-ID gezielt ab. Der Projektionsnachlauf kann nach der fachlichen Bestätigung noch ausstehen.
- V2-Updates und -Deletes benötigen die vom Detail-Read gelieferte Kontextbindung; reine Reads wie die Transfer-Autorisierung benötigen sie nicht. Fehlt sie für eine Mutation, lädt der aktuelle Client das Detail einmal vor; bleibt die Bindung aus, wird die Mutation vor dem Provider-Write abgebrochen.
- Die Übersicht zeigt pro Datensatz die technische ID sowie vorhandene Erstellungs- und Veröffentlichungszeitpunkte. Fehlende Veröffentlichungszeitpunkte werden ausdrücklich als nicht gesetzt dargestellt.
- Ein Status-Badge ist nur mit Schreibrecht und für fachlich unterstützte Übergänge interaktiv. News, Veranstaltungen, Orte und generische Inhalte verwenden `Entwurf` und `Veröffentlicht`; Umfragen unterstützen zusätzlich `Archiviert`. Die Änderung läuft über die jeweilige Host-Fassade des Fachplugins und anschließend über einen Refetch der Projektion.
- Unsichtbare News, Veranstaltungen und generische Inhalte sowie inaktive Orte werden sowohl im Projektions- als auch im Legacy-Listenadapter als `Entwurf` abgebildet. Der technische Mainserver-Default `published` darf diese Sichtbarkeitsinformation nicht überschreiben.

### Schnelldiagnose für `/admin/content`

1. Im Browser-Netzwerk den Aufruf von `GET /api/v1/iam/contents` für die Übersicht beziehungsweise Fachliste prüfen.
2. Bei erfolgreicher Listenantwort die Response-Metadaten `mainserverSyncStates`, `hasStaleMainserverContent` und `hasRunningMainserverSync` prüfen.
3. Bei Listenfehlern zuerst den Host-Response von `/api/v1/iam/contents` prüfen und unterscheiden, ob kein Snapshot vorliegt oder ein harter Host-/DB-Fehler vorliegt.
4. Erst bei bestätigtem Mainserver-Anteil die zugehörigen Adapterpfade und ihre Fehlercodes (`database_unavailable`, `network_error`, `graphql_error`, `invalid_response`) korrelieren.
5. Bei gemischten Listen (`visibleType` enthält lokale und Mainserver-Typen) die lokale IAM-Antwort nicht separat als alternative Listenquelle interpretieren; führend bleibt die aggregierte Host-Antwort.
6. Bei manuell ausgelöstem Refresh zusätzlich den Statusvertrag von `POST /api/v1/iam/contents/refresh` prüfen: `accepted`, `already_running`, `completed` oder `failed`.

Bei `mainserver_credentials_missing`, `mainserver_credentials_partial` oder
`mainserver_credentials_stale` startet die Projection keinen Token- oder
GraphQL-Aufruf. Der automatische Retry erfolgt pro Account-, Organisations-
und Content-Type-Scope frühestens nach 15 Minuten. Auch der gezielte Follow-up
nach einer Mutation respektiert diesen persistenten Cooldown und prüft einen
dauerhaften Readiness-Fehler innerhalb desselben Recovery-Laufs nicht doppelt;
nur ein manueller Refresh darf sofort erneut prüfen. Vorhandene Snapshot-Zeilen
bleiben dabei erhalten.

### Fachliche Abnahme in Teststadt Dev

1. Vor dem Test den ausgerollten Studio-Stand und die Mainserver-Schnittstelle im Mandanten `de-teststadt-dev` prüfen. Für schreibende Tests muss sie auf `https://de-teststadt-dev.staging-server.smart-village.app` zeigen und der Testumfang freigegeben sein.
2. Für den Rollenvergleich ein redaktionelles Testkonto und ein eingeschränktes Testkonto verwenden. Die persönliche und organisatorische [DataProvider-Bindung](mainserver-data-provider-authoring.md) müssen verifiziert und verschieden sein. Für den Organisationsfall die aktive Testorganisation mit `org_only` verwenden. Für Stellenanzeigen muss eine auswählbare Anstellungsart vom Typ `generic_item_job` vorhanden sein.
3. Eindeutig markierte Entwürfe mit dem jeweils erlaubten Principal anlegen. Die zurückgegebene ID mit denselben Credentials im Fachdetail lesen und Inhaber sowie Sichtbarkeit bestätigen. Danach prüfen, ob der passende Filter der Studio-Inhaltsübersicht den Datensatz liefert und der Mutationsabgleich abgeschlossen ist.
4. Im Organisationskontext prüfen, dass eine persönliche Neuanlage abgelehnt wird. Eine berechtigte Bearbeitung eines bestehenden persönlichen Eintrags bleibt möglich. Beim Rollenvergleich auch die Ablehnung von Veröffentlichung und Inhabertransfer ohne die jeweilige Berechtigung belegen.
5. Bei bestätigter Neuanlage mit anschließendem `404` oder `reconciliation_required` die Operationsreferenz und die Mainserver-ID zur Diagnose festhalten. Vor einer Wiederholung den ersten Schreibvorgang klären. Nach dem Test die freigegebenen Testeinträge anhand ihrer IDs bereinigen und ihre Entfernung aus Fachdetail und Liste bestätigen.

## Stille Wiederherstellung vorhandener Credentials

Vor der Organisationsrücksicherung wird nach dem Keycloak-Read die ursprüngliche Browser-Anfrage erneut über die bestehende Auth-Middleware geprüft. Session, Subject, Instanz und aktive Organisation müssen unverändert sein; das aktuelle Inhaltsleserecht muss weiterhin bestehen. Die dabei gelieferte Benutzer-/Instanzrevision wird nach dem Sperrerwerb in derselben DB-Transaktion unmittelbar vor dem Credential-Write erneut gelesen und verglichen. Vor dem einmaligen Inhalts-Retry erfolgt dieselbe frische Session-/Kontext-/Berechtigungsprüfung. Fehlende Session, Kontextwechsel, Rechteentzug, geänderte Revision oder nicht prüfbare Infrastruktur verhindern die Fortsetzung; eine bereits abgeschlossene Rücksicherung wird bei verweigertem Retry nicht rückgängig gemacht. Redis-/Keycloak-Aufrufe bleiben außerhalb der Credential-Schreibtransaktion.

Nach einem passenden Credential-Fehler stößt die Inhaltsübersicht einmal `POST /api/v1/iam/contents/refresh` mit `recoverCredentials: true` an. Die bestehende Session-/Inhaltsautorisierung wird erneut ausgewertet; zusätzlich gilt der zentrale Browser-CSRF-Schutz. Der Client kann keine Zielaccounts oder Credentialwerte vorgeben. Eine sichere `originalRequestId` dient ausschließlich der Korrelation. GET, Login, Listenpolling und Scheduler führen keine Credential-Rücksicherung aus.

Persönliche Attribute werden einmal frisch aus dem instanzgebundenen Keycloak gelesen. Fehlende Attribute werden weder neu erzeugt noch über einen anderen Principal ersetzt. Eine Organisationsrücksicherung ist ausschließlich für eine vorhandene aktive Organisation im Zustand `ready` mit bisherigem Verifikationszeitpunkt und tatsächlichem lokalem Credential-Verlust zulässig. Sie verlangt eindeutige Account-/Membership-/Keycloak-Marker, ein vollständiges kanonisches Paar und genau dieselbe aktuelle verifizierte Organisationsbindung ohne konkurrierende Version oder Providerzuordnung. Vollständige abweichende DB-Credentials, ausstehende Verifikation, verlorene Zuordnung, historische/widerrufene Bindings und Entschlüsselungsfehler bleiben unangetastet.

Die lokale Transaktion sperrt die relevanten Binding-, Credential-, Account- und Membership-Daten, prüft den Kandidaten erneut, schreibt verschlüsselt und auditiert `organization.mainserver_credentials_restored`. Binding und bisheriger `last_verified_at` bleiben erhalten. Ein Auditfehler rollt den Write zurück. Es gibt keine Mainserver-Provisionierung, Keycloak-Writes, Rotation oder Accountanlage. Die aktuelle externe Gültigkeit prüft erst der einmalig wiederholte normale Inhaltsabruf nach kanonischem Read-back.

Der bestehende scopegebundene Sync-State speichert einen sicheren JSON-Diagnoseblock unter `last_error_message` mit dem äußeren Schlüssel `credentialRecovery`. Sein bedingtes Update reserviert den automatischen Versuch pro Fehlerzustand atomar. Nachfolgende Schedulerfehler erhalten den Block; neue Tabs und Prozesse lösen keine weitere automatische Cooldown-Vorziehung aus. Ein erfolgreicher Abgleich löscht wie bisher den Fehlerzustand. Ein ausdrücklich manuelles Aktualisieren darf erneut prüfen. Legacy-Sync-State ohne Accountscope erlaubt keine Rücksicherung.

### Support bei verbleibendem Fehler

Die bestehende Fehlerfläche erklärt Quelle, Einschränkung, erhaltenen Datenstand und Ergebnis des stillen Versuchs. Ein selektierbarer und kopierbarer Diagnoseblock nennt Instanz, Funktion/Inhaltstyp, Zeit mit Zeitzone, Fehler-/Ursachencode, ursprüngliche Request-ID soweit verfügbar, Recovery-Request-ID und Ergebnis. Der Nutzer kann ihn an **support@smart-village.solutions** senden; Studio verschickt keine E-Mail und lädt nichts hoch. Credentialwerte, Tokens, Fingerprints, Account-/Subject-IDs und personenbezogene Rohdaten sind ausgeschlossen.

Wichtige sichere Recovery-Gründe: `personal_credentials_missing`, `personal_credentials_partial`, `keycloak_unavailable`, `organization_state_not_recoverable`, `technical_account_mismatch`, `keycloak_credentials_incomplete`, `credential_version_mismatch`, `binding_not_verified`, `concurrent_change`, `credential_decryption_failed`, `credential_encryption_unavailable`, `credential_readback_failed` und `content_refresh_failed`. Ein `checking` ohne Abschluss bestätigt keine Wiederherstellung; es kennzeichnet einen begonnenen oder unterbrochenen Versuch. Rücksicherungserfolg ist getrennt von Inhaltsaktualisierung zu beurteilen. Das Ereignis `mainserver_credential_recovery_finished` kann über Request-ID, Instanz und Inhaltstyp korreliert werden.

Bei nicht erfüllten Voraussetzungen den konkreten Zustand untersuchen und den bestehenden freigegebenen Administrations-/Provisioningpfad nutzen. Keine automatische Rotation, Subject-Neuverknüpfung oder pauschale Übernahme der Keycloak-Kopie als Reparatur empfehlen. Weniger Warnungen oder allein vollständige Credential-Attribute sind kein Nachweis einer erfolgreichen Inhaltsaktualisierung.

## News-Operationen

Die News-Fachliste liest über die Host-Projektion. Die News-Fassade unter `/api/v1/mainserver/news` prüft für ihre Fachaufrufe Session, Instanzkontext, Aktionsrecht und Mainserver-Zugang.

| Studio-Methode                           | Lokale Primitive                                  | Mainserver-Operation                        | Hinweis                                                                                                                                                                                                                      |
| ---------------------------------------- | ------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/mainserver/news`            | `news.read`                                      | `newsItems`                                 | Nur sichtbare Mainserver-News werden als veröffentlichte Plugin-Items abgebildet.                                                                                                                                            |
| `GET /api/v1/mainserver/news/$newsId`    | `news.read`                                      | `newsItem(id)`                              | `not_found` wird als stabiler Fehlercode an die Plugin-Fassade zurückgegeben.                                                                                                                                                |
| `POST /api/v1/mainserver/news`           | `news.create`                                    | `createNewsItem`                            | `publishedAt` ist verpflichtend; `contentBlocks` sind das führende Inhaltsmodell; Push erfordert zusätzlich `news.pushNotification`. `payload.wasteLocationKeys` begrenzt die Empfängergruppe.            |
| `PATCH /api/v1/mainserver/news/$newsId`  | `news.update`                                    | `createNewsItem(id, forceCreate: true)`     | Updates führen das vorhandene `payload` verlustfrei mit; nach bestätigter Push-Zustellung zeigt der Studio-Editor die gespeicherten Zielorte schreibgeschützt, damit das Payload die historische Empfängergruppe beschreibt. |
| `DELETE /api/v1/mainserver/news/$newsId` | `news.delete`                                    | `destroyRecord(id, recordType: "NewsItem")` | Fachlich ein harter Löschpfad; kein lokaler Soft-Delete und kein Dual-Write.                                                                                                                                                 |

## Kategorien

Die Kategorien-Fassade ist kein News-spezifischer Spezialfall mehr. Der Host hält die Active-only-Auswahl für Facheditoren getrennt von der expliziten Management-Sicht und prüft jede Operation mit ihrer eigenen `categories.*`-Permission. Alle vier `categories.*`-Operationen gehören zum Basisvertrag der unterstützten Mainserver und benötigen keine zusätzliche Laufzeitfreigabe.

| Studio-Methode                                      | Lokale Primitive    | Mainserver-Operation          | Hinweis                                                                                                                                                                                                       |
| --------------------------------------------------- | ------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/mainserver/categories`                 | `categories.read`   | `categories`                  | Liefert weiterhin ausschließlich aktive Kategorien für Editor-Auswahllisten.                                                                                                                                  |
| `GET /api/v1/mainserver/categories?view=management` | `categories.read`   | `categories(includeInactive)` | Liefert das vollständige Management-Modell; Schemafehler bleiben `graphql_error`, strukturell ungültige Erfolgsantworten werden `category_management_invalid_response`, nie erfolgt ein Active-only-Fallback. |
| `POST /api/v1/mainserver/categories`                | `categories.create` | `saveCategory`                | Verlangt einen versuchsgebundenen `Idempotency-Key`; der GraphQL-Transport wiederholt Mutationen nicht automatisch.                                                                                           |
| `PUT /api/v1/mainserver/categories/$categoryId`     | `categories.update` | `saveCategory`                | Übernimmt die ID nur aus dem Pfad und speichert das vollständige Modell.                                                                                                                                      |
| `DELETE /api/v1/mainserver/categories/$categoryId`  | `categories.delete` | `deleteCategory`              | Löscht nur ungenutzte Kategorien und liefert andernfalls strukturierte Usage-Zahlen.                                                                                                                          |

Für die vollständige Kategorienverwaltung braucht das tatsächlich verwendete Mainserver-Konto die Rolle **Studio** (`studio`) oder **Admin** (`admin`) im selben Mainserver-Mandanten. Die Mainserver-Rolle **Editor** (`editor`) genügt für `categories(includeInactive: true)` nicht. Die lokalen Studio-Berechtigungen `categories.read`, `categories.create`, `categories.update` und `categories.delete` gelten zusätzlich für die jeweilige Aktion.

Bei `category_management_access_denied` in `/categories` den Request in den Studio- und Mainserver-Logs korrelieren. Ältere Studio-Versionen können eine Mainserver-Ablehnung als `502 graphql_error` mit `Access not permitted!` melden. Beim wirksamen persönlichen oder organisatorischen Mainserver-Konto Rolle und Mandantenzuordnung prüfen. Beim Wechsel bisheriger **Editor**-Konten gilt **Studio** als Zielrolle für die Konten, die tatsächlich die Kategorienverwaltung im Studio benötigen. Danach `/categories` mit dem betroffenen Konto erneut laden und prüfen, ob aktive und inaktive Kategorien angezeigt werden. [Beispielfall MeinQuartier](https://github.com/smart-village-solutions/sva-studio/issues/2516)

Bei diesem Berechtigungsfehler lädt die Kategorienseite separat die bereits erlaubte Liste aktiver Kategorien im selben Kontext und zeigt sie schreibgeschützt an. Die Liste kann auch globale Kategorien enthalten. Allgemeine Lade- und Vertragsfehler bleiben sichtbar. „Erneut laden“ prüft den vollständigen Management-Zugriff erneut.

Die Content-Editoren für Veranstaltungen, News, POIs und generische Inhalte verwenden diese Liste als
abschließenden Auswahlkatalog. Redakteurinnen und Redakteure können eine oder mehrere vorhandene Kategorien
durchsuchen, auswählen und wieder entfernen, aber keine Freitext-Kategorie anlegen. Bereits gespeicherte
Kategorien, die der Mainserver nicht mehr liefert, bleiben beim Bearbeiten sichtbar und entfernbar, damit ein
anderweitiger Speichervorgang keine Daten unbemerkt löscht; neu auswählen lassen sie sich nicht.

Lokale Altinhalte mit `contentType = news.article` oder dem Legacy-Typ `news` werden nicht migriert und nicht mehr produktiv angezeigt. Falls solche Datensätze noch in der IAM-Content-Tabelle vorhanden sind, dienen sie nur noch als Altquelle für manuelle Analyse oder einen späteren operatorgeführten Export.

Studio-Updates für Generic Items, News, Events und POIs senden die bestehende ID mit `forceCreate: true` und einem serverseitig erzeugten `payload.studioUpdatedAt` (ISO-8601 UTC) sowie einer pro Update erzeugten UUID in `payload.studioUpdateId`. Die UUID unterscheidet Payloads auch bei veralteten Detail-Reads, gleicher Uhrzeit und mehreren Studio-Prozessen. Der Zeitstempel ist gegenüber dem zuletzt gelesenen Wert mindestens eine Millisekunde größer; vom Client mitgesendete Werte beider technischen Schlüssel werden ersetzt. Generic Items und News lesen dafür vor dem Schreiben zusätzlich den aktuellen Datensatz; Events und POIs nutzen ihren bestehenden Detail-Read. Fehlt im Update ein Payload, bleiben die vorhandenen Metadaten eines JSON-Objekts erhalten. Objektförmige JSON-Strings aus dem Bestand werden dafür normalisiert. Bei nicht normalisierbaren Bestands-Payloads wird das Payload weiterhin ausgelassen, ohne das Update neu zu blockieren; für diese Bestände ist die Umgehung des `unchanged`-Bugs nicht zugesichert. Ein explizit übergebenes Payload behält seine bisherige Ersetzungssemantik; lediglich die technischen Schlüssel werden ergänzt. `null` leert fachliche Payload-Felder. Direkt übergebene Payloads müssen JSON-Objekte oder `null` sein: Arrays und skalare Werte werden abgewiesen. Bestehende News-Payloads durchlaufen zuvor den vorhandenen News-Mapper; dessen Normalisierung ungültiger Formen auf `{}` wird durch den Workaround nicht erweitert.

Der Zeitstempel dient als vorläufige technische Absicherung gegen den fehlerhaften `unchanged`-Vergleich der deployed Mainserver-Laufzeit, in dem einige Relationen fehlen und `forceCreate` durch einen ExternalReference-Fallback wirkungslos werden kann. Befund und gewünschte Korrektur: [Mainserver-Issue #442](https://github.com/smart-village-solutions/smart-village-app-mainserver/issues/442). Entfernt wird der Workaround erst nach einer nachgewiesenen Mainserver-Korrektur mit Tests für reine Relation-Updates. Erstell-, Sichtbarkeits- und Ownership-Operationen erhalten keinen neuen Zeitstempel. Die Unit-Tests prüfen den Studio-Schreibvertrag mit simulierter Mainserver-Semantik; die erwartete Persistenzwirkung ist aus dem Laufzeitcode abgeleitet und benötigt nach dem Rollout eine unabhängige Browser-Abnahme. Relationen folgen weiterhin dem bestehenden Snapshot-Vertrag des Mainservers; eine allgemeine Erhaltung ausgelassener Relationsfelder wird nicht zugesichert. Das ist kein Nachweis, dass sämtliche Befunde aus Studio-Issue #1097 behoben sind; insbesondere Uploads und die tatsächliche Guben-Abnahme benötigen eigene Prüfung. Der separate Mainserver-Query-Cache kann unmittelbar nach einem erfolgreichen Update weiterhin einen älteren Lesestand liefern.

Das News-`payload` ist kein zweites Inhaltsmodell: redaktionelle Inhalte werden weiterhin über dedizierte Mainserver-Felder und `contentBlocks` geschrieben. Für technische Metadaten wird es jedoch verlustfrei durchgereicht. Der News-Editor ersetzt ausschließlich `wasteLocationKeys` oder entfernt diesen Schlüssel bei globaler Zustellung; unbekannte Payload-Felder bleiben erhalten. Ein Zielschlüssel besteht aus `{ street, zip, city }`, wobei `street` bei konkreten Adressen die Hausnummer enthält. Fehlen bei alten News `contentBlocks`, leitet der Adapter aus vorhandenen Payload-Werten keinen neuen redaktionellen Textbestand ab.

Rollback erfolgt über den Mainserver-Kill-Switch `iam.instance_integrations.enabled = false`. Das Plugin zeigt dann Mainserver-Fehler an, lokale IAM-News werden bewusst nicht als Fallback reaktiviert.

## Events- und POI-Operationen

Für den Entwicklungsstand von PR #2644 vor der Studio-Aktualisierung den SaaS-Mainserver mit MR !1173 und Migration `20261231090000_add_recurring_exceptions_to_event_records.rb` bereitstellen. Im regulären Studio-Rollout muss Migration `0130_event_templates.sql` vor der Vorlagennutzung angewendet sein. Bei unbekannten GraphQL-Feldern zuerst das Mainserver-Schema prüfen, bei Vorlagenfehlern die Studio-Tabelle `iam.event_templates` und die aktuelle Organisation.

Zur Funktionsprüfung eine wöchentliche Serie mit drei Vorkommen und einer Ausnahme erneut öffnen. Der Editor muss den Zeitraum und die Ausnahme zeigen, die Kalendersuche nur die zwei verbleibenden Termine. [Serien, POI und Vorlagen](../../packages/plugin-events/README.md#erweiterungen-für-ap-24)

Events und POI folgen demselben Boundary-Muster wie News: Browser-Plugins sprechen nur hostgeführte Fassaden, während Session, `instanceId`, lokale Content-Primitive, Mainserver-Credentials, Error-Mapping und Logging serverseitig bleiben.

| Studio-Methode                              | Lokale Primitive                                  | Mainserver-Operation                               | Hinweis                                                                                                                                                                                                                                               |
| ------------------------------------------- | ------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/mainserver/events`             | `events.read`                                    | `eventRecords`                                     | Liefert veröffentlichte Event-Items mit Mainserver-Feldern für Titel, Beschreibung, Termine, Kategorie, Adresse, Ort, Kontakte, URLs, Medien, Veranstalter, Preise, Anmeldepflicht, Teilnehmerlimit, Barrierefreiheit, Tags und optionalen POI-Bezug. |
| `GET /api/v1/mainserver/events/$eventId`    | `events.read`                                    | `eventRecord(id)`                                  | Fehlende Events werden als stabiler Fehlercode an das Plugin zurückgegeben.                                                                                                                                                                           |
| `POST /api/v1/mainserver/events`            | `events.create`                                  | `createEventRecord`                                | Neue Events werden nicht parallel als lokale IAM-Contents geschrieben.                                                                                                                                                                                |
| `PATCH /api/v1/mainserver/events/$eventId`  | `events.update`                                  | `createEventRecord(id, forceCreate: true)`         | Update nutzt die vorläufige Absicherung über `forceCreate` und Payload-Zeitstempel; ab PR #2644 übermittelt der Editor Serienregel und Ausnahmen, der Host erhält `repeatDuration` aus dem Snapshot.                                                              |
| `DELETE /api/v1/mainserver/events/$eventId` | `events.delete`                                  | `destroyRecord(id, recordType: "EventRecord")`     | Phase 1 nutzt einen harten Löschpfad. Falls Staging diesen Record-Type widerlegt, wird nur dieser Pfad auf `changeVisibility(false)` umgestellt.                                                                                                      |
| `GET /api/v1/mainserver/poi`                | `poi.read`                                       | `pointsOfInterest`                                 | Liefert den Ortskatalog für den Veranstaltungseditor und die Tourenstationen.                                                                                                                                                                                              |
| `GET /api/v1/mainserver/poi/$poiId`         | `poi.read`                                       | `pointOfInterest(id)`                              | Liefert POI-Felder für Name, Beschreibungen, Aktivstatus, Kategorie, Adresse, Kontakt, Öffnungszeiten, Betreiber, URLs, Medien, Preise, Zertifikate, Barrierefreiheit, Tags und `payload`.                                                            |
| `POST /api/v1/mainserver/poi`               | `poi.create`                                     | `createPointOfInterest`                            | Keine Media-Uploads; Medien werden nur als URL-/Referenzmodell übertragen.                                                                                                                                                                            |
| `PATCH /api/v1/mainserver/poi/$poiId`       | `poi.update`                                     | `createPointOfInterest(id, forceCreate: true)`     | `active` und Mainserver-Sichtbarkeit bleiben getrennte Fachfelder.                                                                                                                                                                                    |
| `DELETE /api/v1/mainserver/poi/$poiId`      | `poi.delete`                                     | `destroyRecord(id, recordType: "PointOfInterest")` | Phase 1 nutzt einen harten Löschpfad.                                                                                                                                                                                                                 |

### Vollständigkeit importierter Veranstaltungen

Importierte Veranstaltungen, zum Beispiel aus dem stündlichen n8n-Import aus Biletado, schreiben in denselben Mainserver-Eventvertrag wie das Studio. Die Zuordnung Biletado → Mainserver liegt im n8n-Workflow und nicht in diesem Repository. Für das Studio maßgeblich ist der Mainserver-Vertrag im eingecheckten Schema-Snapshot `packages/sva-mainserver/src/generated/schema.snapshot.json`. `eventEditorFieldMatrix` in `editor-field-matrices.ts` klassifiziert jedes Feld von `EventRecord`; Felder außerhalb des Editorvertrags stehen mit Begründung in `eventFieldsOutsideEditorContract`. Ein Unit-Test schlägt fehl, sobald der Snapshot ein Feld enthält, das in keiner der beiden Listen steht. Die Event-Dokumente für Liste, Detail und Schreiben werden gegen den Snapshot validiert, die Update-Variablen eines importierten Events zusätzlich gegen die Input-Typen.

#### Biletado → Mainserver → Studio

Grundlage ist der exportierte n8n-Workflow „Events from Biletado“ (stündlicher Lauf, geprüft am 12. November 2026). Er schreibt über `createEventRecord` ausschließlich die folgenden Mainserver-Felder; nicht öffentliche Biletado-Events (`attendees.publicEvent = false`) importiert er nicht.

| Biletado-Quelle                                                                                                  | Mainserver-Feld                                                             | Studio                               |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------ |
| `id`                                                                                                             | `externalId`                                                                | Einstellungen                        |
| `information.name`                                                                                               | `title`                                                                     | Editorfeld                           |
| `information.teaserText`, `information.description`                                                              | `description` (zusammengeführtes HTML)                                      | Editorfeld                           |
| `information.startDate`, `endDate`, `startTime`, `endTime`                                                       | `dates[]` (`dateStart`, `dateEnd`, `timeStart`, `timeEnd`)                  | Editorfeld                           |
| `location.address` (`street`, `house_number`, `post_code`, `city`), `eventLocation.name`                         | `addresses[]` (`street`, `zip`, `city`, `addition`)                         | Editorfeld                           |
| `location.coordinates.points`                                                                                    | `location.geoLocation`                                                      | Quelldaten, nicht angezeigt          |
| `eventOrganizer.contactPersonName`, E-Mail und Telefon von Veranstaltungsort oder Ansprechperson                 | `contacts[]` (`firstName`, `email`, `phone`)                                | Editorfeld                           |
| `eventOrganizer.name`                                                                                            | `organizer.name`                                                            | Editorfeld                           |
| `externalBookingUrl`, `eventLocation.url`                                                                        | `urls[]` mit Beschreibung                                                   | Editorfeld                           |
| `information.teaserImage`, `images[]`                                                                            | `mediaContents[]` (`sourceUrl`, `contentType`, `captionText`)               | Editorfeld                           |
| `attendees.free`, `attendees.priceCategories[]`                                                                  | `priceInformations[]` (`name`, `amount` in Euro, `category`, `description`) | Editorfeld                           |
| `information.tags`, `information.flags`                                                                          | `categories[]` (Abgleich mit dem Mainserver-Kategorienkatalog)              | Editorfeld                           |
| `information.tags`                                                                                               | `tags`                                                                      | Quelldaten, nicht angezeigt          |
| `attendees.needsRegistration`, `attendees.maxAttendees`                                                          | `registrationRequired`, `maximumAttendees`                                  | Editorfeld „Anmeldung und Teilnahme“ |
| übrige Quelldaten, unter anderem `tenantId`, `format`, Adressdetails, Raum, Referierende, `schedules`, `tickets` | `payload.biletado`                                                          | Quelldaten, nicht angezeigt          |

Medien-`payload` schreibt der Import nicht. `events.detail-form.test.ts` (Editor) und `event-import-roundtrip.test.ts` (Host) bilden diese Feldform mit synthetischen Werten ab und belegen, dass ein unverändertes Speichern jedes vom Import geschriebene Feld zurückschreibt. Ändert sich der Workflow, werden Tabelle und Tests angepasst.

Der Mainserver löscht beim Update mit `forceCreate` alle `has_one`- und `has_many`-Relationen und legt sie aus den gesendeten Werten neu an; ausgelassene Relationen sind danach leer. Ausgelassene einfache Attribute bleiben dagegen erhalten. Daraus folgt pro Feld:

| Mainserver-Feld                                                                                                                                                                       | Studio                                               | Verhalten beim Speichern                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`, `description`, `dates`, `categories`, `category`, `addresses`, `contacts`, `urls`, `mediaContents`, `organizer`, `priceInformations` (Name, Betrag, Kategorie, Beschreibung) | Editorfeld                                           | Wird aus dem Formular gesendet.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `registrationRequired`, `maximumAttendees`                                                                                                                                            | Editorfeld „Anmeldung und Teilnahme“                 | Wird immer gesendet; ein leeres Teilnehmerlimit wird als `null` gesendet und entfernt den Wert. Lässt ein anderer Client die Felder aus, sendet der Host die zuvor gelesenen Werte. Editor und Host validieren mit demselben zod-Schema (`eventParticipationSchema`); ein Contract-Test hält beide gleich.                                                                                                                                                                                                                            |
| `repeat`, `recurring`, `recurringType`, `recurringInterval`, `recurringWeekdays`                                                                                                      | Editorfeld                                           | Der Mainserver liefert `recurring` als Boolean und die übrigen Werte als Zahlen, die Mutation erwartet Strings. Wochentage sind Offsets ab Montag (`0` Montag bis `6` Sonntag), die der Mainserver mit `to_i` umwandelt; der Editor zeigt und sendet sie als numerisch sortierte Offsets. Der Editor wandelt die Werte beim Laden um; die Host-Route akzeptiert beide Formen, damit auch der Statuswechsel aus der Inhaltsliste, der den gelesenen Datensatz zurücksendet, keine Werte verliert.                                      |
| `priceInformations`: `groupPrice`, `ageFrom`, `ageTo`, `minAdultCount`, `maxAdultCount`, `minChildrenCount`, `maxChildrenCount`                                                       | Quelldaten, nicht angezeigt                          | Bleiben im Formularzustand und werden unverändert zurückgesendet. Ein Preiseintrag bleibt erhalten, solange er sichtbare Werte oder solche Quelldaten enthält (`groupPrice: false` allein gilt als leer). Einträge mit Quelldaten zeigen einen Hinweis und werden über „Entfernen“ gelöscht.                                                                                                                                                                                                                                          |
| `mediaContents[].payload`                                                                                                                                                             | Quelldaten, nicht angezeigt                          | Nur die serverseitige Abfrage unmittelbar vor einem Update (`SvaMainserverEventUpdateSnapshot`) liest das Payload; Listen- und Detailantworten an den Browser enthalten es nicht. Der Editor sendet die Mainserver-ID jedes gespeicherten Medieneintrags mit; der Host hängt das Payload anhand dieser ID wieder an, solange der Eintrag noch auf die gespeicherte Quell-URL zeigt, und höchstens einmal; die IDs entfernt er vor der Mutation. Wird ein Eintrag ersetzt, seine URL geändert oder er entfernt, entfällt sein Payload. |
| `location`, `repeatDuration`                                                                                                                                                          | Quelldaten, nicht angezeigt                          | Der Host sendet den unmittelbar zuvor gelesenen Wert ohne technische IDs. `repeatDuration` bleibt bewusst auch erhalten, wenn `repeat` ausgeschaltet wird: Der Editor kann den Zeitraum weder anzeigen noch bearbeiten, und beim erneuten Einschalten gilt er wieder. Ist der Wert beim Lesen nicht valide (Abweichung), blockiert der Host das Update mit `invalid_response`/`event_source_snapshot_incomplete`, statt die Relation zu löschen; der Editor zeigt dafür eine übersetzte Meldung.                                      |
| `payload`, `externalId`, `keywords`, `parentId`, `tags`, `accessibilityInformation`                                                                                                   | Passthrough beziehungsweise technische Einstellungen | Werden ohne Eingabe aus dem zuvor gelesenen Datensatz übernommen; `payload` erhält zusätzlich die technischen Studio-Zeitstempel.                                                                                                                                                                                                                                                                                                                                                                                                     |
| `dataProvider`, `listDate`, `sortDate`, `createdAt`, `updatedAt`                                                                                                                      | Nur lesend                                           | Werden nicht gesendet.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `region`, `regionId`                                                                                                                                                                  | Nicht gelesen                                        | `belongs_to`-Relation; der Mainserver behält sie, wenn das Update sie auslässt.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `announcements`, `date`, `likeCount`, `likedByMe`, `settings`                                                                                                                         | Außerhalb des Editorvertrags                         | Keine Event-Attribute des Editors; siehe Begründungen in `eventFieldsOutsideEditorContract`.                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Meldet das Lesen unmittelbar vor dem Update eine Abweichung für eine Relation, die der Mainserver beim Update ersetzt (`dates`, `categories`, `addresses`, `location`, `contacts`, `urls`, `mediaContents`, `organizer`, `priceInformations`, `accessibilityInformation`, `repeatDuration`), und sendet der Client diese Relation nicht mit, blockiert der Host das Update vor dem Provider-Aufruf mit `invalid_response`/`event_source_snapshot_incomplete`. Andernfalls würde der Mainserver die gespeicherte Relation löschen. Eine im Editor bewusst korrigierte und bestätigte Relation wird geschrieben.

Quelldaten ohne Formularfeld werden bewusst nicht angezeigt, sondern transparent durchgereicht: Sie sind für die Redaktion nicht bearbeitbar, dürfen beim Speichern aber nicht verloren gehen. Redaktionelle Änderungen an importierten Veranstaltungen können beim nächsten Importlauf überschrieben werden; der Workflow dafür wird in #1242 festgelegt. Die öffentliche Darstellung im Guben-Cockpit liegt in `guben-cockpit-old`.

Der Event-Editor importiert das POI-Plugin nicht direkt. Die Auswahl nutzt ausschließlich `/api/v1/mainserver/poi`; dadurch bleiben Rechteprüfung, Downstream-Credentials und Fehlerklassifikation im Host.

Rollback erfolgt wie bei News über `iam.instance_integrations.enabled = false`. Events und POI fallen dann nicht auf lokale IAM-Contents zurück.

## Kontrollierter Inhabertransfer

Studio ruft für den Inhaberwechsel ausschließlich die Mainserver-Mutation `transferContentOwnership` auf. Der Server ermittelt Quell- und Zielprovider aus der aktuellen Ressource und der bestätigten Zielbindung. Er übergibt den erwarteten Quellprovider und akzeptiert nur eine Antwort mit passender Ressourcen-ID, passendem Typ und bestätigtem Zielprovider. Nach einer unterbrochenen Antwort führt Studio einen unabhängigen Zielabruf durch und lässt den Journal-Eintrag offen, bis das Ziel bestätigt ist oder der endgültige Ausgang am Mainserver feststeht. Auch wenn die Ressource weiterhin beim Quellprovider sichtbar ist, bleibt ein bereits abgesendeter Transfer offen. Studio wiederholt die Mutation dabei nicht.

Fehlt für ein aktives, credential-bereites Ziel lediglich die gespeicherte DataProvider-Bindung, kennzeichnet die Zielauswahl es als prüfpflichtig. Erst der bestätigte Transfer lädt für genau dieses Ziel `/data_provider.json`, zeichnet die authentifizierte Beobachtung auf und löst die Bindung erneut auf. Zielsuche und Pagination führen keine solchen externen Aufrufe aus. Ein Identity-Ausfall antwortet vor dem Provider-Write mit `content_transfer_target_verification_failed`. Ein entdeckter Widerspruch bleibt `content_transfer_target_binding_conflict`.

Der Adapter unterstützt News, Events, POI und Root-GenericItems. Studio prüft `content.transferOwnership` und den aktuellen Quellinhaber. Die Mutation verwendet die bereits konfigurierte Mainserver-Verbindung der Instanz und die Zugangsdaten des autorisierten persönlichen oder organisatorischen Principals. Die Mainserver-Rolle `studio` ist Teil des regulären Studio-Provisionings. Ältere Zugänge mit der Mainserver-Rolle `restricted` werden vom Mainserver abgelehnt.

Fehlt die Verbindung oder scheitert der Tokenabruf, liefert Studio HTTP 503 mit `content_transfer_write_unavailable`, bevor es die Mutation sendet. Der Mainserver prüft beide DataProvider anhand der aktuellen Kommune. Für den anschließenden Readback verwendet Studio den Zielkontext.

Die Migration `0087_iam_content_transfer_ownership_permission.sql` ergänzt ausschließlich Permission- und Rollenbestandsdaten. Tabellen, Spalten, Constraints, Indizes, RLS, Trigger und Datenbankfunktionen ändern sich nicht. Der strukturelle Schema-Snapshot bleibt unverändert.

## Survey-Operationen

Surveys folgen demselben Boundary-Muster wie News, Events und POI. Das Plugin erzeugt Exportdateien aus den JSON-Ergebnissen im Studio; der Mainserver liefert dafür den hostgeführten Survey-Vertrag.

| Studio-Methode                                | Lokale Primitive | Mainserver-Operation                                                           | Hinweis                                                                                                                                                      |
| --------------------------------------------- | ---------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/mainserver/surveys`              | `surveys.read`   | `surveys`                                                                      | Dokumentierter API-Zugriff auf die Survey-Collection. Die redaktionelle Fachliste liest über die Host-Projektion.                                                                         |
| `GET /api/v1/mainserver/surveys/$surveyId`    | `surveys.read`   | `survey(id)`                                                                   | Liefert den Survey-Detailvertrag für den Editor; Ergebnisdaten werden nur zusätzlich geladen, wenn `surveys.moderate` oder `surveys.export` freigegeben ist. |
| `POST /api/v1/mainserver/surveys`             | `surveys.create` | `createOrUpdateSurvey`                                                         | Der Host mappt das vereinfachte Studio-Zielmodell auf den Mainserver-Vertrag.                                                                                |
| `PATCH /api/v1/mainserver/surveys/$surveyId`  | `surveys.update` | `createOrUpdateSurvey(id)`                                                     | Updates bleiben hostgeführt und verwenden keinen Plugin-eigenen GraphQL-Pfad.                                                                                |
| `DELETE /api/v1/mainserver/surveys/$surveyId` | `surveys.delete` | `destroyRecord(id, recordType: "Survey")` oder Survey-spezifischer Delete-Pfad | Der konkrete Mainserver-Löschpfad bleibt im typed Adapter gekapselt.                                                                                         |

`GET /api/v1/mainserver/mutation-capabilities` liefert authentifizierten Studio-Clients die
effektiv aktivierten fully-qualified Mutations-Actions. Die Survey-Liste und der Survey-Editor
schalten Update, Statuswechsel und Delete nur frei, wenn die jeweilige Action in dieser Antwort
enthalten ist. Bei Ladefehlern bleibt die Oberfläche für diese unbestätigten Mutationen
fail-closed; `surveys.create` bleibt davon unabhängig.

Fachliche Regeln des Studio-Vertrags:

- Statusmodell nur `DRAFT`, `ACTIVE`, `ARCHIVED`
- zeitliche Wirkung über `startAt` und `endAt`
- keine redaktionelle Option `allowsMultipleSubmissionsPerDevice`
- Freitext-Freigabe und Freitext-Löschung sind getrennt von allgemeinem Bearbeiten absicherbar
- Export mit und ohne Freitexte ist Studio-Funktionalitaet auf Basis des Ergebnis-JSON

Rollback erfolgt wie bei den anderen Mainserver-Content-Typen über `iam.instance_integrations.enabled = false`. Surveys fallen nicht auf einen pluginseitigen Direkt- oder lokalen Fallback zurück.

## Credential-Rotation

Beim Speichern der Credential-Attribute liest der Keycloak-Adapter die aktuelle
E-Mail-Adresse des Benutzers und sendet sie unverändert im Update mit, sofern
der Aufrufer keine E-Mail-Adresse übergibt. Keycloak validiert auch bei solchen
Attribut-Updates die Pflichtfelder des Benutzerprofils. Fehlt die vorhandene
E-Mail-Adresse, bricht der Adapter vor dem Schreiben mit dem Feldfehler
`email` / `error-user-attribute-required` ab; die E-Mail-Pflicht bleibt bestehen.
Ein fehlgeschlagener Profilabruf verhindert ebenfalls das Schreiben.

1. Betroffenen Benutzer in Keycloak identifizieren.
2. Attribute `mainserverUserApplicationId` und `mainserverUserApplicationSecret` neu setzen.
3. Falls der Benutzer noch nicht migriert wurde, werden `sva_mainserver_api_key` und `sva_mainserver_api_secret` zur Laufzeit weiterhin als vollständiges Legacy-Paar gelesen; kanonische und Legacy-Einzelwerte werden nie zu einem scheinbar vollständigen Paar kombiniert. Neue Schreibvorgänge sollen nur noch die kanonischen Attribute verwenden.
4. Anschließend die Mainserver-Diagnostik aus Studio erneut ausführen.
5. Falls weiterhin `unauthorized` oder `forbidden` auftritt, lokale Studio-Rollen und Mainserver-Rechte gegentesten.
6. Alte Credentials nach erfolgreicher Validierung endgültig invalidieren.

Create und Reprovisionierung gelten erst nach erfolgreichem Keycloak-Read-back
als abgeschlossen. `mainserver_credentials_partial` bedeutet, dass genau eines
der kanonischen Attribute fehlt; `mainserver_credentials_stale`, dass der
zurückgelesene Fingerprint nicht zur gerade provisionierten Version passt.
Organisations-Credentials werden erst nach diesem Read-back als wirksam
persistiert. Ein nicht verfügbarer initialer Credential-Read wird als
retrybares `mainserver_credentials_unavailable` klassifiziert. Credentialwerte
selbst dürfen weder in Logs noch in Tickets übernommen werden.

## Notfallabschaltung

### Pro Instanz

```sql
UPDATE iam.instance_integrations
SET enabled = false,
    updated_at = NOW()
WHERE instance_id = 'de-musterhausen'
  AND provider_key = 'sva_mainserver';
```

### Prüfung nach Abschaltung

- Diagnostik muss `integration_disabled` liefern.
- Logs müssen den Deny-/Fehlerpfad mit `workspace_id` der Instanz zeigen.
- Keine weiteren erfolgreichen OAuth2-/GraphQL-Hops für die Instanz sollten auftreten.

## Export der Instanzkonfiguration

### CSV-Export

```sql
COPY (
  SELECT
    instance_id,
    provider_key,
    graphql_base_url,
    oauth_token_url,
    enabled,
    last_verified_at,
    last_verified_status,
    updated_at
  FROM iam.instance_integrations
  WHERE provider_key = 'sva_mainserver'
  ORDER BY instance_id
) TO STDOUT WITH CSV HEADER;
```

### JSON-Extrakt

```sql
SELECT json_agg(row_to_json(t))
FROM (
  SELECT
    instance_id,
    provider_key,
    graphql_base_url,
    oauth_token_url,
    enabled,
    last_verified_at,
    last_verified_status,
    updated_at
  FROM iam.instance_integrations
  WHERE provider_key = 'sva_mainserver'
  ORDER BY instance_id
) AS t;
```

## LogQL-Abfragen

### Fehlpfade der Mainserver-Integration

```logql
{component=~"sva-mainserver|sva-mainserver-config|data-instance-integrations|sva-mainserver-route"}
| json
| error_code!=""
```

### Cache-Hit/Miss-Verhalten

```logql
{component=~"sva-mainserver|data-instance-integrations"}
| json
| cache=~"hit|miss|hit_or_store|custom_hit_or_store|custom_miss"
```

### Zugriffsverweigerungen in der App-Grenze

```logql
{component="sva-mainserver-route"}
| json
| decision="deny"
```

## Schema-Snapshot und Drift

- Der Snapshot unter `packages/sva-mainserver/src/generated/schema.snapshot.json` enthält ein vollständiges JSON-Introspection-Ergebnis.
- Der CI-Workflow `SVA Mainserver Schema Diff` (`.github/workflows/sva-mainserver-schema-diff.yml`) vergleicht Snapshot und Staging per `graphql-inspector diff`.
- Der Workflow ist blockierend und veröffentlicht zusätzlich ein Drift-Artefakt (`sva-mainserver-schema-diff-*`).
- Für die Ausführung in GitHub Actions müssen folgende Repository-Secrets gesetzt sein:
  - `SVA_MAINSERVER_SCHEMA_GRAPHQL_URL`
  - `SVA_MAINSERVER_SCHEMA_OAUTH_TOKEN_URL`
  - `SVA_MAINSERVER_SCHEMA_CLIENT_ID`
  - `SVA_MAINSERVER_SCHEMA_CLIENT_SECRET`
- Lokaler Lauf ist möglich über:

```bash
pnpm schema-diff:sva-mainserver
```

Für lokale Läufe müssen `SVA_MAINSERVER_SCHEMA_GRAPHQL_URL`, `SVA_MAINSERVER_SCHEMA_OAUTH_TOKEN_URL`, `SVA_MAINSERVER_SCHEMA_CLIENT_ID` und `SVA_MAINSERVER_SCHEMA_CLIENT_SECRET` gesetzt sein. Fehlen diese Variablen, ist die lokale Schema-Diff-Prüfung nicht aussagekräftig und muss in CI oder Staging nachgeholt werden.

## Migration-Runtime-Diagnose

Fehlgeschlagene Swarm-Migrationsjobs liefern jetzt Diagnosematerial im Fehlertext:

- `containerLogs`: zuerst per Portainer Docker API vom fehlgeschlagenen Task-Container gelesen.
- Service-Log-Fallback: wenn der Container-Log-Tail nicht verfügbar ist.
- `taskSnapshot`: normalisierte Taskdaten mit Status, Exit-Code, Message, Zeitstempeln und Container-ID.

`fetchPortainerDockerText` benötigt `PORTAINER_ENDPOINT_ID` und `QUANTUM_API_KEY`; HTTP-Fehler der Portainer API werden mit Statuscode und Ressourcenpfad gemeldet. Wenn `SVA_MIGRATION_JOB_KEEP_FAILED_STACK` truthy gesetzt ist, bleibt der fehlgeschlagene Migrationsjob-Stack für manuelle Diagnose bestehen. Ohne diese Variable wird der Job-Stack weiterhin automatisch entfernt.

Das Entrypoint-Skript führt `goose up` direkt aus und gibt danach den finalen Goose-Status aus. Ein vorangestellter Statuscheck ist kein Pflichtschritt mehr und darf einen ansonsten lauffähigen Migrationslauf nicht blockieren.

## Benchmark vor Produktivbetrieb

Vor einem produktiven Rollout sind zwei Messreihen verpflichtend:

1. Cold Path: erster Aufruf ohne gefüllte Credential-/Token-Caches.
2. Warm Path: wiederholter Aufruf mit vorhandenen Credential-/Token-Caches.

Zu erfassen:

- End-to-End-Latenz der Studio-Server-Funktion
- Hop-Latenz für DB, Keycloak, OAuth2 und GraphQL aus OTEL
- Retry-Anteil und Timeout-Quote
- Cache-Hit/Miss-Verhältnis

Empfohlene Freigaberegel:

- Kein Rollout, solange Cold/Warm-Path nicht dokumentiert und fachlich bewertet wurden.

### Benchmark-Vorbereitung (lokal/CI)

Es steht ein ausführbares Skript für die Messvorbereitung bereit:

```bash
pnpm benchmark:sva-mainserver
```

Erforderliche Umgebungsvariablen:

- `SVA_MS_BENCH_GRAPHQL_URL`
- `SVA_MS_BENCH_OAUTH_TOKEN_URL`
- `SVA_MS_BENCH_CLIENT_ID`
- `SVA_MS_BENCH_CLIENT_SECRET`

Optionale Umgebungsvariablen:

- `SVA_MS_BENCH_COLD_RUNS` (Default: `3`)
- `SVA_MS_BENCH_WARM_RUNS` (Default: `20`)
- `SVA_MS_BENCH_QUERY` (Default: `{ __typename }`)
- `SVA_MS_BENCH_OUTPUT` (Default: `artifacts/benchmark/sva-mainserver-benchmark.json`)

Der Report enthält p50/p95/min/max für OAuth- und GraphQL-Latenzen getrennt nach Cold Path und Warm Path.

### Letzte Messung (Staging, de-musterhausen)

Messzeitpunkt: `2026-03-15T11:46:34.428Z`

Konfiguration:

- Cold Runs: `3`
- Warm Runs: `20`
- Query: `{ __typename }`

Ergebnisse:

- Cold Path OAuth p95: `99.65 ms`
- Cold Path GraphQL p95: `58.03 ms`
- Warm Path OAuth p95: `23.37 ms`
- Warm Path GraphQL p95: `33.29 ms`

Report-Datei:

- `artifacts/benchmark/sva-mainserver-benchmark.json`

## Inhaltsprojektion betreiben

Die Inhaltsübersicht verwendet standardmäßig schlanke Mainserver-Listenadapter, partielle Reads und die Antwort auf den manuellen Refresh nach der lokalen Annahme. Der Listenabruf zeigt die gespeicherten ersten Seiten und den Abschluss des Abgleichs.

Persönlicher Zugang und Organisationszugang können für denselben Inhaltstyp je einen Status liefern. Der manuelle Abgleich fasst wiederholte Typangaben vor der Berechtigungsprüfung zusammen. Pro Anfrage darf für jeden Typ und Zugang höchstens ein Lauf starten. Bei einem Fehler auf Seite 1 nach bereits gespeicherter erster Seite die Starts nach Anfrage, Typ und Zugang vergleichen. Die Laufreferenz verbindet Speicherung und Fehler. Ein erneuter Abruf derselben Seite innerhalb einer paginierten Quelle bleibt ein Fehler.

- `SVA_CONTENT_PROJECTION_ADAPTER_MODE=slim|legacy` (Standard: `slim`)
- `SVA_CONTENT_PROJECTION_PARTIAL_READS_ENABLED=true|false` (Standard: `true`)
- `SVA_CONTENT_PROJECTION_HOT_COMPLETION_ENABLED=true|false` (Standard: `true`)

Für DataProvider-gebundene Schreiboperationen gelten zusätzlich:

- `SVA_MAINSERVER_SCOPE_RESOLVER_MODE=shadow|automatic|compatibility` (Standard: `shadow`)
- `SVA_MAINSERVER_ACTING_PRINCIPAL_CONTRACT_MODE=legacy_compatible|required` (Standard: `legacy_compatible`)
- `SVA_MAINSERVER_CONFIRMED_CAPABILITIES=<Action-ID,...>` (Standard: leer; erweitert nur optionale Actions, nicht den Kategorien-Basisvertrag)

Aktivierungsreihenfolge, Diagnosekriterien und Rollback sind im [Guide zur Mainserver-DataProvider-Autorenschaft](./mainserver-data-provider-authoring.md) beschrieben.

Der Wert wird in den getrackten Remote-Profilen für Dev, Staging und Production explizit geführt. Development und Staging sind nach erfolgreicher Dev-Abnahme auf `automatic` gesetzt; Production bleibt bis zur erfolgreichen Staging-Abnahme auf `shadow`. `automatic` darf erst nach erfolgreicher Identity-Verifikation der aktiven persönlichen und organisatorischen Credential-Versionen sowie ausgewerteten Shadow-Differenzen aktiviert werden. Im automatischen Modus erweitern fehlende Bindungen den Scope nicht.

Ein nicht finaler Listenstand meldet `availableCount` und `isTotalFinal=false`; `totalCount` fehlt dann bewusst. Pro Typ liefern die Refresh-Metadaten Snapshot-Zustand, Phase, abgeschlossene Page, verfügbare Anzahl, Invalid-Zähler und den letzten Fehler.

Für eine Meldung aus der Inhaltsliste in Loki beim Component `iam-content-list-projection` nach `refresh_run_id` suchen. Die Oberfläche zeigt diese Referenz bei einem unvollständigen oder fehlgeschlagenen Lauf mit Metadaten an. Wenn der Listenabruf mit einem Fehler antwortet, führt die Anfragereferenz zum Ereignis `mainserver_projection_snapshot_unavailable` und von dort zur Lauf-ID, sofern ein Lauf vorlag.

`mainserver_projection_started`, `mainserver_projection_first_page_saved` und `mainserver_projection_completed` unterscheiden Registrierung, erste sichtbare Daten und vollständigen Abschluss. `elapsed_ms` misst ab Beginn des Abgleichsauftrags. `mainserver_projection_incomplete` enthält den Abschlussgrund, die Anzahl geladener und die Anzahl übersprungener Zeilen. Bei einem Fehler helfen `phase`, `page` und `error_code` bei der Eingrenzung. Unbekannte Fehler werden als `internal_error` erfasst. Auf dem normalen Abgleichspfad stehen weder Zugangsdaten noch rohe Mainserver-Antworten in den Diagnoseereignissen.

Rollback-Reihenfolge:

1. `SVA_CONTENT_PROJECTION_HOT_COMPLETION_ENABLED=false` setzen, damit neue Requests vollständige Läufe abwarten.
2. `SVA_CONTENT_PROJECTION_ADAPTER_MODE=legacy` setzen und eine vollständige Reconciliation abschließen lassen.
3. Erst danach bei Bedarf `SVA_CONTENT_PROJECTION_PARTIAL_READS_ENABLED=false` setzen.

Die Migration und ihre additiven Sync-State-Spalten werden bei einem Runtime-Rollback nicht zurückgenommen. Bereits laufende alte Generationen dürfen nach einer Mutation keine Pages, Finalisierung oder Löschung mehr schreiben.

## Organisationszugang provisionieren

Die lokale Organisationserstellung ist führend. Nach ihrem Commit versucht Studio best-effort, einen zweckgebundenen technischen Keycloak-Account und den zugehörigen Mainserver-Zugang zu erzeugen. Fehlende Mainserver-Konfiguration oder persönliche Mainserver-Credentials des handelnden Administrators lassen die Organisation bestehen und setzen den sichtbaren Zustand auf `not_provisioned`.

Organisations- und Mandantenbezeichnungen bleiben in Studio unverändert. Für die technischen Felder `firstName` und `lastName` normalisiert Studio die Namen nach NFC, ersetzt andere Zeichen als Unicode-Buchstaben, kombinierende Zeichen, Zahlen, Leerzeichen, Punkt, Apostroph und Bindestrich durch Leerzeichen und begrenzt das Ergebnis auf 255 UTF-16-Codeeinheiten ohne getrennte Surrogatpaare. Leere oder reine Symbolnamen erhalten die technischen Ersatzwerte `Organization` beziehungsweise `Tenant`. So werden etwa `**Team Abfallwirtschaft` und `Frankfurt (Oder)` zu `Team Abfallwirtschaft` und `Frankfurt Oder`, ohne die Keycloak-Namensvalidierung zu lockern. E-Mail-/Username-Ableitung und Kollisionssuffix bleiben unverändert; die Wiederaufnahme eines zugeordneten Kontos behält dessen Identität und E-Mail bei. Nach Auslieferung einer Korrektur kann eine zuvor an der Namensvalidierung gescheiterte Einrichtung über denselben expliziten Retry fortgesetzt werden.

Ein berechtigter Administrator kann den Vorgang aus der Organisationsdetailseite erneut starten. Der Serververtrag lautet:

```http
POST /api/v1/iam/organizations/:organizationId/provision-mainserver
Idempotency-Key: <eindeutiger Wert>
```

Es genügt `iam.org.write`; zusätzliche Accountrechte sind nicht erforderlich. Der Request enthält keine frei wählbaren Studio-/Keycloak-Rollen, Gruppen, Einladungsoptionen oder technischen Accountattribute. Der technische Account behält deshalb leere Studio-/Keycloak-Rollen und Gruppen. Wie bei persönlichen Accounts sendet Studio an den Mainserver jedoch fest `role: "studio"`, damit neue persönliche und organisatorische Zugänge die erforderlichen Mainserver-Verwaltungsrechte erhalten. Fehlt `role` bei anderen Aufrufern, verwendet der Mainserver weiterhin seine Defaultrolle `restricted`. Der Bootstrap verwendet ausschließlich die persönlichen Mainserver-Credentials des Actors und nie den aktiven Organisationskontext.

Bei einer Reprovisionierung sendet Studio `role: "studio"` erneut; der Mainserver bewahrt dabei die bestehende Rolle. Es erfolgt keine automatische Migration bereits vorhandener Nutzer. Cross-Tenant-Provisionierung wird vom Mainserver mit HTTP `403`, eine ungültige Rolle mit HTTP `422` abgelehnt; beide Antworten gelten als sichere, nicht wiederholbare Provisioning-Fehler und dürfen keine Secrets oder unkontrollierten Upstream-Details exponieren.

Operativ relevante Zustände:

- `not_provisioned`: Voraussetzung fehlt oder es existiert noch kein vollständiger Zugang;
- `provisioning`: eine Lease-geschützte Operation läuft;
- `verification_required`: Credentials sind vorhanden, die DataProvider-Bindung ist aber noch nicht bestätigt;
- `ready`: Credentials und Binding sind konfliktfrei bestätigt;
- `failed`: der Upstream-Aufruf ist sicher fehlgeschlagen und kann wiederholt werden;
- `reconciliation_required`: Lost Response, lokale Teilpersistenz oder Binding-Konflikt müssen zuerst vervollständigt beziehungsweise geprüft werden.

Bei `verification_required`, `reconciliation_required` oder `ready` verifiziert ein expliziter Retry zuerst die vorhandenen Organisations-Credentials über `/data_provider.json`. Stimmen die bereits am technischen Account gespeicherten Attribute exakt mit den verifizierten Credentials überein, entfällt der redundante Keycloak-Write; die Oberfläche bestätigt den aktuellen Stand. Eine bestehende DataProvider-Bindung wird bei Abweichung nie überschrieben. Während einer aktiven Lease ist der Hard Delete des zugeordneten Accounts blockiert; danach bleiben gültige Organisations-Credentials und Bindungen trotz gelöster Accountreferenz erhalten.

Logs und Audit enthalten nur Instanz, Organisation, technische IDs, Trigger, Operationsreferenz, Phase, Ergebnis und sicheren Fehlercode. Application-Secret, Token und rohe Mainserver-Antworten dürfen dort nicht erscheinen.

## Persönlichen Mainserver-Identitätskonflikt auflösen

Ein `mainserver_user_conflict` bedeutet, dass der Mainserver die E-Mail-Adresse bereits unter einem anderen Keycloak-Subject führt. Eine unveränderte Reprovisionierung wiederholt dieselbe Anfrage und löst den Konflikt nicht. Studio führt keinen automatischen Rebind aus.

### Eingangsdaten sichern

Der Studio-Administrator übergibt dem Mainserver-Betrieb ausschließlich:

- Studio-Instanz und Mainserver-Kommune;
- Studio-Account-ID und betroffene E-Mail-Adresse;
- Request-ID der fehlgeschlagenen Reprovisionierung;
- Zeitpunkt mit Zeitzone.

Application-ID, Application-Secret, Tokens und vollständige Upstream-Antworten gehören nicht in das Betriebsticket.

### Zuordnung prüfen

Der Mainserver-Betrieb prüft vor jeder Mutation:

1. Innerhalb der Kommune existiert für die normalisierte E-Mail-Adresse genau ein lokaler `User` und genau ein `Member`.
2. `User` und `Member` zeigen auf denselben historischen Keycloak-Subject.
3. Der Ziel-Subject aus Studio existiert in derselben Keycloak-Instanz und verwendet dieselbe normalisierte E-Mail-Adresse.
4. Kein anderer lokaler `User` oder `Member` der Kommune ist bereits mit dem Ziel-Subject verknüpft.
5. Der bestehende DataProvider und seine Content-Ownership bleiben unverändert.

Für den Vergleich wird die E-Mail-Adresse an allen drei Stellen getrimmt und ohne Beachtung der Groß-/Kleinschreibung verglichen. Sobald ein Datensatz fehlt, mehrfach vorkommt, die E-Mail abweicht oder der Ziel-Subject bereits anderweitig gebunden ist, endet der Ablauf ohne Mutation.

### Passenden Mainserver-Pfad wählen

Zeigt der historische Subject auf keinen vorhandenen Keycloak-Benutzer mehr, kann der vorhandene Mainserver-Keycloak-Sync die veraltete lokale Verknüpfung entfernen und den Benutzer anhand der E-Mail neu zuordnen. Dieser Sync verarbeitet alle Benutzer der Kommune. Er darf deshalb nur nach Prüfung der kommunalen Gesamtwirkung, in einem Wartungsfenster und mit Vorher-/Nachher-Auswertung seiner Ergebniszusammenfassung ausgeführt werden.

Existiert der historische Keycloak-Benutzer noch, darf der kommunale Bulk-Sync nicht als Rebind verwendet werden. Nach dem erfolgreichen Prüfschritt setzt der Mainserver-Betrieb stattdessen ausschließlich den ermittelten `User` und `Member` innerhalb einer ActiveRecord-Transaktion auf den geprüften Ziel-Subject. Die Korrektur erfolgt über die Rails-Anwendungsschicht mit `update!`, nicht über direktes SQL. Alter und neuer Subject sowie die beiden lokalen Datensatz-IDs werden im geschützten Betriebsticket dokumentiert; E-Mail-Adresse und Credentials werden nicht in Logs ausgegeben.

### Ablauf im Studio abschließen

Nach bestätigter Mainserver-Korrektur:

1. lädt der Studio-Administrator die Benutzer-Detailansicht neu;
2. führt er **Mainserver-Daten reprovisionieren** genau einmal aus;
3. prüft er die Erfolgsanzeige und notiert die neue Request-ID;
4. verifiziert er einen lesenden Mainserver-Zugriff mit dem betroffenen Benutzer;
5. bestätigt der Mainserver-Betrieb, dass `User` und `Member` auf den Ziel-Subject zeigen und der bisherige DataProvider unverändert ist.

Erst diese Nachweise schließen den Konflikt. Ein HTTP-Erfolg ohne anschließenden Zugriffsnachweis reicht nicht aus.

### Fehler und Rollback

- Scheitert die Mainserver-Korrektur vor der erneuten Studio-Reprovisionierung, stellt der Mainserver-Betrieb die dokumentierten historischen `User`-/`Member`-Subjects innerhalb einer ActiveRecord-Transaktion wieder her.
- Ist das Ergebnis der Studio-Reprovisionierung unklar, erfolgt kein blinder weiterer Versuch und kein sofortiger Rollback. Zuerst werden Studio- und Mainserver-Logs anhand der neuen Request-ID ausgewertet.
- Wurden Credentials bereits in Keycloak geschrieben, entscheidet der Mainserver-Betrieb anhand des tatsächlichen `User`-/`Member`-/DataProvider-Zustands über die Nacharbeit. Secrets werden dabei weder kopiert noch in Diagnosedaten ausgegeben.

Für den Credential-Commit werden die vorhandenen Instanz- und Benutzerrevisionszeilen in fester Reihenfolge mit `FOR SHARE` bis zum Transaktionsende gesperrt. Fehlende Zeilen werden vorher mit dem bisherigen impliziten Startwert `1` angelegt. Die bestehenden Revisions-UPSERTs für Rechteänderungen werden dadurch serialisiert: Ein früherer Rechteentzug führt nach dem Warten zum Revisionskonflikt und verhindert die Rücksicherung; ein späterer Rechteentzug kann erst nach dem Recovery-Commit abschließen. Die normalen Permission-Reads bleiben ohne zusätzliche Sperren. Keine Schemaänderung.

## Suchplugin einrichten

### Einrichtung im Studio

Bei aktivem Suchmodul können Benutzer mit `integration.manage` unter **Schnittstellen** den Typ **Meilisearch** hinzufügen. Die Schnittstelle enthält einen HTTPS-Origin, die Indexumgebung, die kommagetrennten Gemeinde-IDs und einen eingeschränkten Suchzugang. Studio bindet sie beim Speichern an die aktive Mainserver-Verbindung, prüft den Zugriff auf alle vier Modellindizes und speichert den Suchzugang verschlüsselt. Die Suche übernimmt die Einstellung ohne Deployment. Bei einem Wechsel der Mainserver-Verbindung muss die Suchschnittstelle erneut bestätigt werden.

Für Benutzer mit `search.read` erscheint das Suchfeld nach erfolgreicher Prüfung der aktuellen Mainserver-Zugangsdaten und der Meilisearch-Indizes. Studio prüft beim Öffnen, nach Änderungen an den betroffenen Tenant-Schnittstellen und beim Zurückkehren zum Browserfenster erneut. Bei einer fehlenden oder fehlerhaften Anbindung bleibt das Suchfeld ausgeblendet.

- **Gemeinsamer SaaS-Suchdienst:** `https://search.common.smart-village.app` mit einem vorab auf den Tenant und seine freigegebenen globalen Quellen begrenzten Meilisearch-Tenant-Token. Für Prignitz gelten die IDs `45,40`. Die globale ID `40` darf im Token nur für Veranstaltungen und Orte des Anbieters `176` im Landkreis Prignitz zugelassen sein.
- **Release-Stack:** den bestätigten dedizierten Such-Origin, die lokale Gemeinde-ID und einen auf die Suchindizes beschränkten API-Schlüssel verwenden. Bad Belzig nutzt `https://search.bad-belzig.smart-village.app` und die lokale Gemeinde-ID `1`.

### Einrichtung in der Root-Instanz

Root-Admins öffnen **Instanzen → Einstellungen** für den gewünschten aktiven Tenant. Bei aktivem Suchmodul erscheint dort dieselbe Meilisearch-Konfiguration wie unter **Schnittstellen**. Root liest und speichert den Zustand des ausgewählten Tenants mit `instance.read` beziehungsweise `instance.update`. Schlüssel werden bei der Anzeige ausgelassen. Aktivieren, Aktualisieren und Deaktivieren verwenden denselben Verbindungspfad und dieselbe Registry wie die Tenant-Ansicht.

### Befristeter Übergang für Sandbox und Guben

Das bestehende optionale Studio-Plugin `search` verwendet `GET /api/v1/plugins/search/query`. Seine Route und der Header-Einstieg benötigen die reguläre Modulaktivierung und `search.read`. Das einzige Suchfeld befindet sich im Header; die Ergebnisse nutzen die bestehende `StudioDataTable` mit Filtern und serverseitiger Sortierung vor dem Paging. Im Resolvermodus `automatic` mit aktiver Organisation prüft Studio die verfügbaren persönlichen und organisatorischen Zugänge je Anfrage. Pro Kandidat prüft der zuständige Mainserver-Detailpfad das wirksame Fachleserecht mit dem jeweils gebundenen Zugang. Fehlt der Treffer in einer Quellsicht oder wird er dort abgelehnt, kann eine andere autorisierte Quellsicht ihn bestätigen. Studio zählt nur bestätigte Treffer und kennzeichnet das Ergebnis bei einem technischen Quellenausfall als unvollständig. Vor der Antwort prüft Studio Sitzung, Organisation und Berechtigungen erneut.

Die serverseitige Laufzeit benötigt folgende ausdrücklich konfigurierte Werte:

| Variable           | Bedeutung                                                                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `MEILI_URL`        | HTTPS-Origin der vorhandenen Meilisearch-Instanz, ohne Benutzerinformationen, Query oder Fragment                       |
| `MEILI_SEARCH_KEY` | Geschützter, eingeschränkter Schlüssel für die Suchaktionen auf den vorgesehenen Indizes                                |
| `MEILI_SOURCES`    | JSON-Objekt mit exakter Studio-Instanz-ID als Schlüssel und `graphqlBaseUrl`, `environment`, `municipalityIds` als Wert |

`graphqlBaseUrl` muss exakt der aktivierten Mainserver-Verbindung der Instanz entsprechen. `environment` ist einer der Werte `production`, `staging`, `development` oder `test`; `municipalityIds` ist eine nicht leere Liste positiver Ganzzahlen. Betreiber prüfen diese Gemeindezuordnung einschließlich ausdrücklich freigegebener globaler Quellen vor der Aktivierung. Der Browser kann weder Quelle noch Indexumgebung oder Gemeindeumfang bestimmen.

Beispiel für die **geheimnisfreie Struktur** von `MEILI_SOURCES`:

```json
{
  "example-instance": {
    "graphqlBaseUrl": "https://example.invalid/graphql",
    "environment": "staging",
    "municipalityIds": [123]
  }
}
```

Es gibt keinen Fallback auf `MEILI_MASTER_KEY`. Vorhandene Diagnosewerte aus `.env.local` werden nicht in Worktrees, Build-Artefakte oder Laufzeitkonfigurationen kopiert. Der reguläre Promote übernimmt `MEILI_SEARCH_KEY` aus dem gleichnamigen GitHub-Environment-Secret. URL und Quellenzuordnung kommen aus dem getrackten Remote-Profil; alle drei Werte werden ausschließlich an den App-Service übergeben. Ein Suchschlüssel muss über diesen geschützten Konfigurationsweg separat bereitgestellt werden; seine Erstellung und die Aktivierung eines produktiven Mandanten bedürfen des konkreten Betriebsauftrags. Schlüssel, Suchbegriffe und Dokumentinhalte gehören nicht in Logs oder Reports.

Der Suchlauf liest 100 Kandidaten je Upstream-Seite und autorisiert höchstens vier Ressourcen gleichzeitig. Das Scanbudget beträgt 15 Sekunden beziehungsweise 10.000 deduplizierte Kandidaten pro Anfrage; einzelne Meilisearch-Aufrufe haben fünf Sekunden Timeout. Bereits laufende Mainserver-Detailzugriffe behalten ihre bestehenden Timeouts, sodass die gesamte HTTP-Laufzeit länger als das Scanbudget sein kann. Exakte Zahlen setzen eine vollständige Erfassung unterhalb des vorhandenen Indexlimits voraus. Wiederholungen beginnen einen neuen Lauf; es gibt keine zusätzliche Suchwarteschlange oder persistente Suchhistorie. Hohe Trefferzahlen erfordern vor einer breiten Aktivierung einen repräsentativen Laufzeittest.

Nur Typen mit passender Fachleseaktion und aktivem Modul kommen für Treffer und Berechtigungszählung infrage. Die Detailroute entscheidet über den konkreten Kandidaten. Ändert sich der Berechtigungs-, Modul- oder Zugangskontext während des Laufs, verwirft der Host dessen Ergebnis.

| Zustand                  | Verhalten                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| `search_not_configured`  | Kein Suchschlüssel, ungültige Quellkonfiguration oder nicht passende Mainserver-Verbindung; HTTP 503 |
| `invalid_search`         | Suchbegriff, Filter oder Paging verletzen die Eingabegrenzen; HTTP 400                               |
| `search_context_changed` | Sitzung, Organisation, effektive Rechte, Modulstatus oder Zugänge haben sich geändert. HTTP 409.       |
| `search_unavailable`     | Meilisearch oder eine notwendige technische Prüfung ist fehlgeschlagen; HTTP 503                     |
| Unvollständige Zählung   | Erlaubte bereits geprüfte Treffer bleiben sichtbar, die Gesamtzahl wird nicht als exakt bezeichnet   |

Die Rücknahme erfolgt durch reguläres Deaktivieren des optionalen Plugins. Mainserver-Indizes und die SQL-Suche der Inhaltsübersicht benötigen dafür keine Datenrückmigration. Spätere reguläre Rollouts folgen ausschließlich [dem Studio-Rollout-Prozess](../guides/studio-rollout-process.md).

Für die erste Staging-Aktivierung ist `de-studio-sandbox` auf die bestehende GraphQL-Verbindung `https://de-studio-sandbox.staging-server.smart-village.app/graphql` und `municipalityIds: [7]` begrenzt. Der Mainserver-Abgleich vom 8. November 2026 bestätigt keine aktivierten globalen Quellen. Die vier Indexnamen verwenden das Suffix `_staging`. Separate unbefristete Suchschlüssel für Dev, Staging und Production existieren; für diesen Rollout wird ausschließlich der Staging-Schlüssel bereitgestellt. Das lokale Diagnoseverzeichnis ist kein Secret-Ursprung des Worktrees oder der Build-Artefakte.

Für die beauftragte Production-Aktivierung wird `bb-guben` ausschließlich seiner bestehenden Verbindung `https://bb-guben.server.smart-village.app/graphql`, der Indexumgebung `production` und den Gemeinde-IDs `27` (Guben) sowie `40` (die dort freigeschaltete Brandenburg-Quelle) zugeordnet. Die Gemeinde-ID und der eingeschränkte, unbefristete Produktionsschlüssel wurden am 8. November 2026 lesend abgeglichen; der Schlüssel wird als `MEILI_SEARCH_KEY` im GitHub-Environment `prod` bereitgestellt. Gubens Mainserver-Konfiguration aktiviert die Brandenburg-Quelle mit Datenanbieter-ID `176`: Veranstaltungen sind auf die Ortszuordnung Guben, Orte auf Guben und Schenkendöbern begrenzt; die regulären Studio-Listen- und Detailabfragen verwenden den bestehenden Mainserver-Globalfilter. Deshalb enthält auch die Suchquellzuordnung diese Quelle. Die Kandidatensuche erweitert keine Leserechte: Jeder Treffer wird weiterhin über denselben autorisierenden Detailpfad des aktuellen Zugangs geprüft. Die Modulzuweisung erfolgt nach dem erfolgreichen kanonischen Production-Promote.

Das Produktionssecret `MEILI_SEARCH_KEY` enthält für diese Aktivierung einen nativen, Guben-spezifischen Meilisearch-Tenant-Token, signiert mit dem vorhandenen eingeschränkten Produktions-Suchschlüssel. Er hat kein Ablaufdatum; der übergeordnete Schlüssel läuft ebenfalls nicht ab. Meilisearch erzwingt damit bereits bei der Kandidatensuche je Index folgende Grenzen, zusätzlich zur Gemeindeauswahl im Studio:

| Produktionsindex | Erlaubte Kandidaten |
| --- | --- |
| `NewsItem_production` | Gemeinde `27` |
| `GenericItem_production` | Gemeinde `27` |
| `EventRecord_production` | Gemeinde `27` oder Gemeinde `40`, Datenanbieter `176`, Ortszuordnung `Guben` |
| `PointOfInterest_production` | Gemeinde `27` oder Gemeinde `40`, Datenanbieter `176`, Ortszuordnung `Guben` oder `Schenkendöbern` |

Die [native Tenant-Token-Funktion](https://www.meilisearch.com/docs/capabilities/security/advanced/tenant_token_payload) verwendet den bestehenden Authorization-Header; der Studio-Code benötigt dafür keine zusätzliche Filterkonfiguration. Positive und negative Abfragen wurden mit diesem Token gegen alle vier Produktionsindizes geprüft: Die Kandidatenmenge beträgt bei leerem Upstream-Suchbegriff insgesamt 1.731 statt über 100.000 landesweiten Einträgen. Fremde Gemeinden und globale Inhalte außerhalb der genannten Orte ergeben keine Kandidaten; Staging-Indizes werden abgewiesen. Das ist ein vorgelagerter Quellenfilter, kein Ersatz für die weiterhin obligatorische Mainserver-Detailautorisierung jedes Treffers. Der Token bleibt ausschließlich im geschützten Produktionssecret.


### Studio-Suchverweise einrichten

Ein funktionsfähiges Such-Package verwendet die für den Tenant gespeicherte Meilisearch-Schnittstelle. Auf dem dort hinterlegten Suchdienst erhält der Tenant den Index `studio_search_references_<indexumgebung>_<instanz-id>`, zum Beispiel `studio_search_references_staging_de-studio-sandbox`. Der eindeutige Name gilt auch, wenn mehrere Tenants denselben Dienst nutzen.

- Den Index mit Primärschlüssel `id`, Suchattribut `keywords` und Filterattribut `tenant` anlegen. Er speichert `id`, `tenant`, `revision` und `keywords`. Titel, Kurzbeschreibung und Ziel bleiben im Studio. Der Worker bestätigt die Indexrevision nach erfolgreichem Abschluss der [Meilisearch-Aufgabe](https://www.meilisearch.com/docs/capabilities/indexing/tasks_and_batches/async_operations).
- In der bestehenden Meilisearch-Schnittstelle des Tenants den optionalen Schlüssel für Suchverweise hinterlegen. Er wird verschlüsselt gespeichert und auf den genannten Index mit den Aktionen `search`, `documents.add`, `documents.delete` und `tasks.get` beschränkt.
- Bei einem Wechsel des Suchdienstes oder der Indexumgebung einen passenden Schlüssel hinterlegen und die Projektionen auf den Zielindex übertragen. Alternativ die veröffentlichten Verweise erneut veröffentlichen.
- Existierende Tenant-Systemrollen über den IAM-Basisabgleich für das Such-Package aktualisieren. `search.references.read` erlaubt Lesen, `search.references.manage` zusammen mit dem Leserecht erlaubt Bearbeitung und Veröffentlichung.
- Im regulären Rollout einen Verweis mit eindeutigem Testbegriff als Entwurf speichern, veröffentlichen, seine reguläre Trefferposition prüfen und ihn zurücknehmen. Bei einer unterbrochenen Statusabfrage verwendet der Worker beim nächsten Versuch dieselbe Meilisearch-Aufgabe. Ein endgültig fehlgeschlagener Job ist in den Sucheinstellungen sichtbar. Erneutes Veröffentlichen beziehungsweise erneutes Zurücknehmen startet die Projektion erneut.

Die DB-Migration kann gemeinsam mit dem Release ausgerollt werden. Bei fehlender Indexkonfiguration bleiben Entwürfe bearbeitbar. Bei einer Rücknahme unterbindet die Datenbank den Zugriff sofort. Bei einer Mandantenlöschung entfernt der Betrieb verbliebene Projektionen im separaten Index nach dem Filter `tenant`.
