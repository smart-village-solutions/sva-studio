# 06 Laufzeitsicht

## Profilgebundene Benutzeranlage

1. Die App veröffentlicht Aktivierungsrichtlinien, IAM- und OIDC-Verträge sowie den optionalen Account-Create-Beitrag als eine Runtime-Snapshot-Generation. Das Studio-Profil bindet keinen SSF-Beitrag; das SSF-Profil verlangt das SSF-Plugin und bindet dessen Beitrag.
2. `@sva/auth-runtime` liest den Beitrag aus der Request-Generation. Ohne Beitrag führt es die Core-Benutzeranlage mit `instanceId`, aber ohne SSF-Claims aus.
3. Bei aktivem SSF prüft der Plugin-Beitrag die Tenant-Readiness, beide Datenbank-Pools und die bestätigte Projektionsrevision unter der Tenant-Sperre, bevor Keycloak den Nutzer erzeugt. Fehlende Voraussetzungen und Sperrkonflikte bleiben sichtbare Konfliktfehler.
4. Unter derselben Sperre leitet das Plugin aus den wirksamen Rollen und Berechtigungen `studio_tenant_id`, `ssf_roles`, `ssf_permissions` und `ssf_authorization_revision` ab. Die bestehende Host-Benutzeranlage übernimmt Keycloak-Write, Rollenabgleich, lokale Persistenz und Kompensation unverändert.

## Scopegebundene UI-Autorisierung

1. `/auth/me` löst ausschließlich Identität, Session, technische Plattformrollen und die fail-closed Modulprojektion auf.
2. Der gemeinsame Organisationskontext bestimmt den aktiven Tenant-/Organisationsscope.
3. Im Tenant-Scope liest der `EffectiveAccessProvider` `/iam/me/permissions`; im Plattform-Scope verwendet er ausschließlich die validierte technische Session-Sicht.
4. Scope-, Organisations-, Session- oder Invalidation-Wechsel erhöhen eine Generation, verwerfen alte Actions atomar und brechen den vorherigen Request ab. Verspätete Antworten einer alten Generation werden ignoriert.
5. Routing, Sidebar, Host-Seiten und Plugin-Session-Snapshot konsumieren dieselbe Generation. `unresolved`, `loading` und `error` sind fail-closed.
   Ein vorübergehender Fehler von `/iam/me/permissions` wird einmal erneut abgefragt. Bei bleibendem Fehler behält das Abfallmodul URL und Tab, zeigt jedoch keine geschützten Bedienelemente; die bestehende globale Aktion „Neu laden“ prüft die Rechte erneut.
6. Eine UI-Freigabe ersetzt niemals die serverseitige Action-, Instanz-, Organisations- oder Ressourcenprüfung.

## Tabellen beim Routenwechsel

Beim Öffnen einer migrierten Tabelle verwendet Studio das vorhandene Ergebnis für denselben bestätigten Zugriffskontext und dieselbe Abfrage. Der Browser aktualisiert die Ansicht im Hintergrund. Ohne vorheriges Ergebnis verwendet die Tabelle ihren lokalen Erstladezustand. Die Serverantwort liefert Zeilen und Pagination gemeinsam. Bestehende Router-Guards prüfen den Zugriff auf die Route und die Fach-API prüft jeden Abruf.

## Scopegebundene Plugin-Routenmaterialisierung

1. Der Plugin-Loader validiert Tier, Namespace und vollständige Access-Anforderung von Route, Navigation, Action und referenziertem Server-Handler gemeinsam. Ein Server-Handler ohne eigene Access-Anforderung wird bereits vor der Snapshot-Veröffentlichung abgelehnt.
2. Der Build-time-Snapshot veröffentlicht getrennte Plattform- und Tenant-Sichten; ein widersprüchlicher Plugin-Descriptor erzeugt keinen partiellen Eintrag.
3. Serverseitig bestimmt `resolveAuthConfigForRequest` aus dem Request-Host den Scope des Routenbaums.
4. `/auth/me` gibt dieselbe hostvalidierte Auflösung im Header `X-SVA-Plugin-Route-Scope` zurück, auch wenn keine Session besteht. Der Browser verwendet diesen Header für einen hydrierungsgleichen Routenbaum.
5. Im Plattformbaum werden ausschließlich explizite Plattformbeiträge materialisiert. Im Tenant-Baum werden Plattformbeiträge nicht registriert; tenantbezogene Guards verlangen weiterhin den persistent aktiven Modulsatz und die namespaceten Actions.
6. Ein fehlender oder ungültiger Scope-Nachweis materialisiert browserseitig fail-closed nur den Plattformbaum und verleiht keine Plattformberechtigung; jeder Route- und Serverzugriff prüft die deklarierte Autorisierung zusätzlich.
7. Jeder Router-Aufruf erzeugt eine eigene Root-Route mit den bestehenden Root-Optionen. Der SSR-Routencache darf einen Plattformbaum nicht unter derselben Root-Identität für spätere Tenant-Requests wiederverwenden.

## Revisionsgebundener Permission-Cache

1. Der Read-Pfad liest den aktuellen `instanceRevision`-/`userRevision`-Vektor aus PostgreSQL.
2. Nur ein L1-/Redis-v2-Snapshot mit exakt diesem Vektor ist adressierbar.
3. Bei Miss wird aus einer `REPEATABLE READ`-Transaktion neu berechnet; identische Recomputes werden pro Replikat zusammengeführt.
4. Vor Redis-/L1-Publish bestätigt ein zweiter Revisions-Read den Kandidaten. Bei Drift wird er verworfen und einmal gegen die neue Revision wiederholt.
5. Eine IAM-Mutation schreibt Fachdaten, Revisions-Bump und `pg_notify` in derselben Transaktion. Rollback veröffentlicht weder Revision noch Event.
6. Listener-Eviction und Redis-Cleanup sind Best-Effort-Lastreduktion; verlorene oder verspätete Events können keinen alten Revisionskey wieder gültig machen.

## Tenant-Aktivierung über Registry, Ingress und TLS

1. Eine Instanz wird mit primärem Host und Auth-Kontext in der Registry vorbereitet.
2. Der vollständige Host wird in der Compose-Datei der Zielumgebung explizit für Traefik v1 und v2+ freigegeben und über den kanonischen `Build`-/`Promote`-Pfad ausgerollt.
3. Traefik leitet aus dem konkreten `Host(...)`-Matcher die ACME-Domain ab und verwaltet über den vorhandenen Resolver ein Einzelzertifikat.
4. Der externe Smoke prüft Root-Host, jeden expliziten Tenant-Host, Zertifikatsgültigkeit, hosttreuen Login-Redirect und einen unbekannten Host.
5. Erst nach erfolgreicher externer Verifikation gilt der Tenant als betriebsbereit. Die Anwendung autorisiert jeden Request weiterhin unabhängig davon exakt gegen einen aktiven Registry-Eintrag und lehnt unbekannte oder inaktive Hosts fail-closed ab.

Der Tenant-Erstellungsprozess mutiert weder Traefik noch DNS. Wildcard-DNS allein überführt eine Registry-Instanz nicht in den betriebsbereiten Zustand.

## Zweck

Dieser Abschnitt beschreibt kritische Laufzeitszenarien und Interaktionen.

## Mindestinhalte

- Mindestens 3 kritische End-to-End-Szenarien
- Sequenz der beteiligten Bausteine pro Szenario
- Fehler- und Ausnahmeverhalten für kritische Flows

## Aktueller Stand

### Medien-Upload und Referenzierung

Bei Gutscheinen, Stellenanzeigen und Baustellen reserviert die Fachroute den Schreibbereich vor dem Mainserver-Aufruf. Beim Gutschein ist das der übergeordnete POI. Nach einem Abbruch prüft dieselbe Operation den ursprünglichen Sollstand erneut. Die Host-Transaktion aktiviert dann die Uploads, gleicht die Galerie ab und gibt den Schreibbereich frei. Ein späterer Wiederanlauf führt diesen Abschluss höchstens einmal aus.

1. Host-UI unter `/admin/media` initialisiert einen Upload.
2. `@sva/auth-runtime` prüft Instanzkontext und IAM-Rechte und legt Asset plus Upload-Session an. Eine vorläufige Größenangabe ist keine harte Quotenentscheidung.
3. Der interne Storage-Port erzeugt eine signierte Upload-Möglichkeit gegen den S3-/MinIO-kompatiblen Objektspeicher.
4. Der Abschluss speichert Session-Claim, hosteigenen Studio-Job `media.process-upload` und Graphile-Enqueue in derselben kurzen Transaktion. Die Session-ID dient als stabile Job-ID. HTTP 202 bestätigt nur die dauerhafte Annahme; ein wiederholter Abschluss erstellt keinen weiteren Auftrag. Enqueue-Fehler rollen die Annahme zurück.
5. Der vorhandene Studio-Job-Worker erneuert den Claim für jeden Versuch. S3-Lesen, Inhaltsvalidierung, Metadatenextraktion, Sharp-Verarbeitung und S3-Schreiben laufen im Job ohne offene Datenbanktransaktion. Varianten bleiben bis zur token-geschützten Finalisierung claim-isoliert; überholte Versuche dürfen weder veröffentlichen noch fremde Objekte entfernen. Technische Wiederholungsversuche und Fehlerdiagnostik folgen dem vorhandenen Job-Lifecycle.
6. Eine kurze Finalisierungstransaktion prüft die tatsächlichen Bytes atomar gegen die Quote und persistiert Varianten, Asset-, Session- und Usage-Zustand gemeinsam. Für provisorische Assets sperrt sie außerdem die Content-Speicheroperation und bricht die Veröffentlichung ab, sobald deren Abandonment begonnen hat. Bei Quotenüberschreitung entfernt der Host Original und erzeugte Varianten kompensierend.
7. UI und SDK prüfen den Asset-Zustand einmal pro Sekunde für höchstens zwei Minuten. Erst `processed`/`ready` erlaubt neue Referenzen und Delivery; der Content-Write beginnt ebenfalls erst danach. Bei Timeout läuft ein Bibliotheksjob weiter, während ein Content-Speicherversuch seine provisorischen Uploads über den bestehenden Abbruch-/Recovery-Pfad bereinigt und Formulareingaben erhält. Die geöffnete Medien-Detailansicht fragt nach dem initialen 120-Sekunden-Warten alle zehn Sekunden ohne Request-Überlappung weiter; jeder späte Abruf ist auf zehn Sekunden begrenzt. Ein Endzustand oder Abruffehler führt zum regulären Detail-Refresh und beendet das Polling. Seiten- oder Asset-Wechsel brechen Timer und Requests ab und verwerfen späte Antworten. Es gibt keine automatische Wiederaufnahme.
8. Fachmodule speichern weder Storage-Artefakte noch kurzlebige Preview-/presigned URLs. Bei Mainserver-Inhalten bleibt die persistierbare Delivery-URL Teil des fachlichen Snapshots; zusätzlich hält der Host die Asset-Beziehung als geordnete `gallery_item`-Referenz.
9. Der Editor speichert zuerst den Fachinhalt und erhält dadurch die stabile Ziel-ID. Erst danach ersetzt er die Referenzliste idempotent.
10. Scheitert nur der Referenzschritt, bleibt der Fachinhalt gespeichert. Die UI weist den Teilfehler aus und wiederholt ausschließlich das Referenz-Replacement.

MP3-Uploads verwenden verpflichtend den privaten Intake und den bestehenden Scanner. Nach erfolgreicher Formatprüfung und Scan schreibt der Worker die unveränderten Audio-Bytes als claim-isoliertes Original. Der Bildeditor und die Bildderivate sind auf Bild-Assets beschränkt. Vor dem Provider-Write prüft der Host neue verwaltete Audioquellen auf Mandant, Freigabe und eine vorbereitete Referenz in der laufenden Content-Speicheroperation. Auch Bibliotheksauswahlen ohne lokalen Upload verwenden dafür dieselbe Operation. Direkte externe URLs werden für redaktionelle Saves ohne Download geprüft.

Beim Abruf über `GET /api/v1/iam/media/{assetId}/delivery` prüft der Host Sichtbarkeit, Berechtigung und Freigabestatus. Ohne Auswahl verwendet er das Original. Bei expliziter Auswahl über `variant` lädt er die Varianten derselben Instanz und Asset-ID, prüft den Status `ready` und die Existenz des Objekts und löst dessen URL mit der Sichtbarkeit des Originals auf. [Formate und Abrufgrenzen](../reference/media-management.md#dateiformate-und-auslieferung)

Die Medienbibliothek liest registrierte Datenbank-Assets und Objekte aus genau einem extern pro Tenant isolierten Bucket. Beide Quellen werden in derselben binären S3-Storage-Key-Reihenfolge ab einem filtergebundenen, versionierten Cursor gelesen. Der Cursor wird nur bis zum kleineren, von beiden begrenzten Quellen sicher gelesenen Scan-Stand vorgeschoben; ausgefilterte Varianten können ihn daher fortschreiben, aber keine noch ungelesenen Objekte überspringen. Registrierte Assets gewinnen bei gleichen Storage-Keys; eine exakte Gesamtzahl wird bewusst nicht ermittelt.

Für Uploads aus Content-Editoren gilt ergänzend:

1. Die Dateiauswahl erzeugt ausschließlich einen lokalen `File`-Entwurf und eine `blob:`-Vorschau; es erfolgt noch kein Netzwerkzugriff und kein Eintrag in der Medienbibliothek.
2. Beim Speichern eröffnet der gemeinsame SDK-Orchestrator eine Content-Save-Operation und lädt die weiterhin ausgewählten Entwürfe als benutzergebundene `provisional`-Assets hoch.
3. Nach erfolgreicher Jobverarbeitung und Auflösung dauerhafter Delivery-URLs baut das Plugin seinen Fachpayload neu und schreibt den Mainserver-Inhalt.
4. Nach bestätigtem Fach-Write markiert der Host die stabile Ziel-ID. Der Commit ersetzt die vollständige Referenzliste und aktiviert die verwendeten Assets atomar; ein Commit-Retry schreibt den Fachinhalt nicht erneut.
5. Vor Beginn des Fach-Writes sowie nach eindeutigem fachlichem 4xx-Fehler verwirft der Host die Operation ohne `media.delete`-Recht. Bei technisch unklarem Write-Ausgang bleibt der Upload verborgen und wird nicht voreilig gelöscht.
6. Der explizite Upload unter `/admin/media` verwendet denselben Jobpfad, erzeugt aber ein Bibliotheksasset. Ein UI-Timeout verwirft dieses Asset nicht.

### Generischer Studio-Jobstart und Statusabruf

1. Ein Host- oder Fachclient ruft `POST /api/v1/plugin-operations/jobs` mit Plugin-ID, Jobtyp, optionalem Importprofil und fachlichem Input auf.
2. `@sva/auth-runtime` prüft Session, Instanzkontext, Idempotency-Key und den generischen Request-Vertrag.
3. Der Host legt über `@sva/data-repositories` einen führenden Studio-Jobdatensatz mit `source = 'plugin'` sowie das technische Initialevent `job.queued` im Studio-Postgres an.
4. Die interne Worker-Anbindung übernimmt die Queue aus der hostvalidierten Jobdefinition, queued den generischen Task `studio_job_execute` runner-agnostisch und baut für den fachlichen Handler einen Host-Context mit `job`, `progressReporter`, `abortSignal`, `logger` und Request-/Actor-Bezug. Sie darf deklarierte Queue-Namen nicht pauschal auf eine gemeinsame Queue überschreiben.
5. Laufende Worker-Schritte schreiben Progress, Heartbeat und technische Lifecycle-Events gegen denselben zentralen Host-Store zurück.
6. Falls ein Fachhandler strukturierte Fortschrittsdetails wie `processedRows` und `totalRows` kennt, meldet er diese über denselben generischen Progress-Vertrag und nicht über einen separaten Plugin-Endpunkt.
7. Der Client liest Status, Progress, Heartbeat und Verlauf über `GET /api/v1/plugin-operations/jobs/:jobId`.
8. Der Detailvertrag liefert `availableActions`; `cancel` erscheint nur mit Schreibberechtigung für aktive Jobs ohne frühere Abbruchanforderung. `POST /api/v1/plugin-operations/jobs/:jobId/cancel` schreibt den Request konditional genau einmal; die kooperative Reaktion bleibt Worker-Verantwortung.
9. Status, Progress, Verlauf, Ergebnis- und Fehlerfelder stammen immer aus derselben zentralen Persistenz `iam.studio_jobs` plus `iam.studio_job_events`.
10. Der App-Principal reiht Jobs ausschließlich über den migrationsverwalteten, eingabevalidierenden `SECURITY DEFINER`-Wrapper `graphile_worker.sva_enqueue_job` ein; die Worker-Lane verarbeitet sie mit einem eigenen Principal und führt beim Start keine Schema-Migration aus. Weil Graphile benannte Queues seriell verarbeitet, verwenden Default- und privilegierte Lane bei konkurrierenden Jobs getrennte Queue-Namen und getrennte Task-Identifier. Die privilegierte Waste-Tenant-Provisionierung läuft auf `waste-provisioning`; normale Plugin-Jobs verbleiben auf `plugin-operations`. Der Provisioner betreibt dafür einen privilegierten Worker mit Concurrency 1; die Rückstau-Unabhängigkeit gilt für konkurrierende Jobs der Default-Lane. Ein weiterer dauerhaft blockierter privilegierter Job würde dieselbe Worker-Kapazität belegen und erfordert eine neue Kapazitätsentscheidung. Bereits gespeicherte Jobs wechseln ihre Graphile-Queue erst durch den begrenzten Lifecycle-Recovery-Pfad mit stabilem Job-Key; gesperrte und terminale Jobs werden nicht pauschal migriert.

Fehlerpfad:

- Ohne gültigen Instanzkontext oder Idempotency-Key antwortet der Host fail-closed mit einem stabilen Fehlervertrag.
- Datenbankfehler beim Anlegen oder Lesen werden als hostgeführte `database_unavailable`-Antworten abgebildet.
- Die öffentliche API bleibt runner-agnostisch; eine interne Worker-Technologie darf den Fehler- und Statusvertrag nicht verändern.
- Ein fehlender manueller Retry-Vertrag erzeugt keine UI-Aktion. Automatische Runner-Retries erscheinen als `retrying` im bestehenden Job; Cancel-Konflikte antworten stabil mit `409`.
- Fehlt das migrierte Graphile-Schema oder der dedizierte Worker-Zugang, startet die Runtime fail-closed; sie versucht keine privilegierte Selbstreparatur.
- Bei aktivierter Worker-Lane umfasst die HTTP-Readiness den tatsächlichen Worker-Zustand. Startfehler und unerwartete Abbrüche setzen `jobWorker` mit stabilem Reason-Code auf `not_ready` und werden als Fehlerereignis protokolliert; eine bewusst deaktivierte Lane bleibt readiness-neutral.

### Automatische Plugin-Aktivierung und Tenant-Provisionierung

1. Der kurze Server-Bootstrap übernimmt Aktivierungsrichtlinien, IAM-Verträge und Tenant-Lifecycles atomar aus demselben Plugin-Snapshot, blockiert den ersten Request aber nicht mit Fleet-Arbeit.
2. Nach Registrierung der Plugin-Operations-Handler startet ausschließlich der App-Prozess mit `default`-Lane den revisionsgebundenen Fleet-Reconcile im Hintergrund. Der privilegierte Provisioner lädt denselben Snapshot und seine Handler, startet aber weder diese Schleife noch eine konkurrierende Fleet-Metriksicht. Der Reconcile bindet den vollständigen Runtime-Snapshot als unveränderliche Sicht für alle Instanztransaktionen und synchronisiert die darin enthaltenen IAM-Verträge unabhängig davon, ob Aktivierungszeilen geändert wurden. Wechselt die globale Snapshot-Generation währenddessen, wird das alte Ergebnis nicht publiziert und die aktuelle Revision nach Ende des laufenden Durchgangs gestartet. Retrybare Fehler verwenden 1/5/15 Minuten Backoff, ausschließlich degradierte Zustände eine 30-minütige Kontrollprobe; bei gemischten Klassen bestimmt der kürzere retrybare Takt den nächsten Lauf. Unerwartete Abbrüche werden auf `plugin_activation_policy_reconcile_unknown` begrenzt und fail-closed als degradiert eingeordnet.
3. Jede Instanz materialisiert Richtlinie, IAM-Grants und Audit innerhalb ihrer scoped Transaktion.
4. Erst nach erfolgreichem Commit prüft ein hostgeführter, vom Request entkoppelter Post-Commit-Hook alle effektiv aktiven Plugins mit deklarierter `provision`-Operation. Damit werden auch manuell aktivierte `optional`-Plugins berücksichtigt. Dieselbe Prüfung wird nach einer neuen Instanzanlage explizit eingeplant.
5. Fehlt Lifecycle-Evidenz, passt sie nicht mehr zur aktuellen Readiness-Deklaration oder ist ein früherer Lauf retryable gescheitert, startet der Hook dieselbe generische Lifecycle-Orchestrierung wie eine manuelle Reparatur. Queue- oder Datenbankfehler werden beim normalen Post-Commit-Hook protokolliert und verändern nicht die Antwort einer bereits committeten Registry-Mutation; der Fleet-Reconcile wartet dagegen auf die Folgeplanung und meldet deren Fehler als `degraded`. Eine erfolgreiche explizite Wiederzuweisung entfernt atomar eine alte terminale Retry-Sperre, damit der anschließende Hook eine neue Provisionierungsgeneration anlegen kann. Aktive Jobs, suspendierte Zustände, sonstige terminale Fehler und valide aktuelle `ready`- oder `degraded`-Evidenz erzeugen keinen zweiten Lauf.
6. Das Beanspruchen eines Lifecycle-Jobs und das Einplanen seines separaten Recovery-Tasks erfolgen in derselben Tenant-Transaktion. Der Recovery-Task prüft den persistierten Studio-Job nach dem Claim-Fenster und stellt einen noch `queued` vorliegenden Graphile-Job idempotent über dessen stabilen Job-Key wieder her; laufende oder terminale Jobs werden nicht erneut enqueued.
7. Retryable Plugin-Lifecycle-Fehler ohne eigene Deadline erhalten beim Persistieren einen hostdefinierten Backoff von 60 Sekunden. Dieser persistente Lifecycle-Retry ist vom prozesslokalen Fleet-Reconcile-Backoff aus Schritt 2 getrennt. Aktivierungsänderungen im geöffneten Instanzdetail stoßen nach erfolgreicher Mutation zusätzlich einen unmittelbaren Readiness-Refresh an.
8. Die permanente Fehlerklassifikation des Workers hat Vorrang vor einem retrybaren Plugin-Fehler. Nach ausgeschöpftem Job-Budget bleibt der Lifecycle mit seinem konkreten Plugin-Fehlercode terminal gesperrt; bei unverändertem aktuellem Lifecycle-Vertrag darf ein automatischer Folgelauf kein frisches Budget durch eine neue Generation eröffnen. Eine autorisierte Reparatur oder ein geänderter Vertrag bleibt ein expliziter neuer Anlass.
9. Jede Lifecycle-Anforderung speichert ihre Vertragsrevision atomar mit der neuen Sollgeneration. Der Driftvergleich bezieht sich damit auf den bereits angeforderten Vertrag; ein fehlgeschlagener neuer Vertrag kann nicht wiederholt als unversucht eingeplant werden. Erfolgreiche Readiness bleibt separat an `readiness_revision` und `completed_generation` gebunden.
10. Terminale Worker-Fehler sowie Fehler beim Enqueue eines bereits geclaimten Lifecycle-Jobs schreiben Jobstatus und Lifecycle-Endzustand atomar in derselben Tenant-DB-Transaktion.
11. Ein degradierter Fleet-Lauf wird nicht als abgeschlossene Revision gecacht und kann bei einem späteren Bootstrap erneut ausgeführt werden.
12. Zusammen mit dem Fehlercode persistiert der Host den `messageKey` des validierten Plugin-Fehlers, sofern dieser ein reiner Übersetzungsschlüsselpfad ist (`error_message_key`); freier Text, Markup und Fehlerdetails werden nicht übernommen. Ein ungültiger Schlüssel wird verworfen und nur mit Instanz-, Job- und Plugin-ID sowie Fehlercode protokolliert, ohne Status, Retry-Budget oder terminale Klassifikation zu ändern. Das Readiness-Lesemodell liefert ihn als `error.messageKey`; die Plugin-Readiness-Karte zeigt den Hinweis nur, wenn das meldende Plugin für genau diesen Schlüssel in jeder ausgelieferten Sprache selbst Text mitbringt (`isPluginOwnedMessageKey`), und nur solange der Lifecycle `blocked` oder `degraded` ist. Andernfalls erscheint ein hosteigener übersetzter Fallback; der Fehlercode bleibt sekundär sichtbar. Dieselbe Eigentumsprüfung gilt für `messageKey`-Werte von Readiness-Checks.

### Self-Service-Datenexport über Host-Worker

1. Ein authentifizierter Benutzer ruft `POST /iam/me/data-export` für das eigene Konto auf.
2. `@sva/auth-runtime` validiert Session, Instanzkontext und Format und delegiert an `@sva/iam-governance`.
3. `@sva/iam-governance` legt den fachlichen Exportdatensatz in `iam.data_subject_export_jobs` an und erzeugt zusätzlich einen generischen Studio-Job mit `source = 'host'`.
4. Der Exportdatensatz speichert die Verknüpfung `studio_job_id`, bleibt aber weiterhin die fachliche Source of Truth für Status, Fehler und Download-Payloads.
5. Der generische Worker verarbeitet den Host-Job, claimt den Exportdatensatz atomar (`queued -> processing`) und schreibt nach erfolgreicher Payload-Erzeugung `completed` plus Download-Inhalt zurück.
6. Statusabfragen und Downloads bleiben auf den bestehenden DSR-Endpunkten; die UI liest keinen Studio-Job direkt.

Fehlerpfad:

- Schlägt die Job-Erzeugung oder das Enqueue fehl, markiert der Host den Exportdatensatz als `failed`; es bleibt kein dauerhaft `queued` hängender Export ohne Worker-Pfad zurück.
- Retries dürfen terminale Exporte nicht doppelt erzeugen; der Host-Handler bleibt idempotent.
- Der DSR-Maintenance-Endpunkt ist für Exportverarbeitung nicht mehr verantwortlich; er deckt nur übrige Housekeeping-Läufe ab.

### FAQ: GenericItem-basierte Fachansicht

1. Ein Benutzer öffnet die FAQ-Ressource oder wählt einen FAQ-Eintrag aus der gemeinsamen Inhaltsübersicht.
2. Die hostmaterialisierte Route prüft Modulfreigabe und `faq.*`-Berechtigung; die direkte Navigation bleibt wie bei News und Events außerhalb der Hauptnavigation.
3. Das Plugin ruft ausschließlich `/api/v1/mainserver/faqs` auf. Die Host-Fassade authentisiert den Request, prüft CSRF für Mutationen und delegiert mit instanzbezogenen Mainserver-Credentials.
4. Beim Lesen lädt die Fassade alle GenericItem-Upstream-Seiten, filtert `genericType: "FAQ"`, sortiert nach Sprachcode, Sortiergewicht, Frage und ID und paginiert erst anschließend.
5. Beim Schreiben erzwingt die Fassade den FAQ-Discriminator; Detail-, Update- und Delete-Zugriffe auf Nicht-FAQ-IDs enden als nicht gefunden. Die Inhaltsprojektion führt FAQ als `faq.faq`; bei vorhandenen `generic-items.read`-Rechten darf derselbe Datensatz zusätzlich als `generic-items.generic-item` erscheinen.

### Cockpit Cards: kategorisierte GenericItem-Fachansicht

1. Ein Benutzer öffnet eine Cockpit Card aus der gemeinsamen Inhaltsübersicht oder legt eine neue an.
2. Das Plugin lädt die bestehende Kategorienliste und öffentliche Bildmedien hostgeführt; Text und Bilder werden gemeinsam im Tab `Inhalt` bearbeitet.
3. Die Fassade autorisiert mit `cockpit-cards.*`, validiert Überschrift, genau eine Kategorie, optionale Bilder und höchstens einen HTTPS-Link und erzwingt `genericType: "COCKPIT_CARD"`. Linktext und Öffnen-in-neuem-Tab werden nur gemeinsam mit dem Link gespeichert.
4. Der Leseweg sammelt alle GenericItem-Upstream-Seiten, filtert und sortiert die Cockpit Cards und paginiert anschließend lokal.
5. Beim Update bleiben die serverseitige `externalId`, unbekannte Payload-Schlüssel und schema-kompatible Medienmetadaten erhalten; Response-only- und unbekannte Rohfelder werden nicht in GraphQL-Inputs übernommen. Beim Create wird keine clientseitige `externalId` akzeptiert.
6. Die Inhaltsprojektion führt den Datensatz als `cockpit-cards.cockpit-card`; in der gemeinsamen Inhaltsübersicht erscheint kein generischer Ersatz. Der getrennte technische GenericItem-Vollzugriff bleibt davon unberührt.

### Waste-Management: Settings, CRUD, PDF-Stamminhalte und technische Tools

1. Ein berechtigter Instanzbenutzer öffnet `/plugins/waste-management`.
2. Die App-Shell materialisiert die freie Plugin-Route hostgeführt über `@sva/routing` und prüft Guard plus Modulfreigabe fail-closed.
3. Das Plugin lädt fachliche Leseansichten ausschließlich über `/api/v1/waste-management/settings`, `/history`, `/master-data`, `/tours`, `/scheduling` und `/outputs`.
4. Der Plugin-Dispatcher prüft Session, Instanzkontext, Tenant-Zugang, modulbezogene `waste-management.*`-Rechte und den stabilen Fehlervertrag. Der Host hält die Entscheidung und die aufgelösten Rechte nur für die Dauer des konkreten Request-/Handler-Aufrufs bereit; ein direkter Handler-Aufruf ohne diesen Nachweis scheitert geschlossen.
   Im Produktionsbuild werden Dispatcher und `@sva/auth-runtime/plugin-server-host` aus derselben externen Runtime-Package-Instanz geladen. Ein separat gebündelter Host hätte einen eigenen Autorisierungsspeicher und würde auch freigegebene Requests ablehnen.
5. `@sva/waste-management-runtime` führt Settings, Ausgabe-Stamminhalte, Seed, Reset, Migrationen, Import und weitere Waste-Operationen aus. Die Host-Composition injiziert die dafür nötigen begrenzten Fähigkeiten; zusätzliche bodyabhängige Rechteprüfungen verwenden die bereits für diesen Request aufgelösten Rechte. Authentifizierung, CSRF, Tenantkontext, zentrale Queue, Audit und privilegierte Worker-Lane bleiben hostgeführt.
6. Waste-Runtime und die von ihr verwendeten Hostadapter lösen die aktive Waste-Datenquelle der Instanz auf und verwenden serverseitig geschützte Secrets.
7. Zentrale Governance-Daten wie Waste-Datenquelle, letzter Connection-Check und Auditspur liegen im Studio-Postgres; die fachlichen Waste-Daten liegen in der instanzbezogenen Waste-Fachdatenbank.
8. Mutationen gegen Fraktionen, Orte, Abholorte, Touren, Ausweichtermine und Bulk-Zuordnungen laufen immer über dieselbe Host-Fassade und erzeugen zentrale Audit-Events. Neue und duplizierte Touren beginnen als `draft`; Einzel- und Mehrfachänderungen auf `draft`, `published` oder `archived` prüfen Berechtigung, CSRF und die vollständige ID-Menge und schreiben atomar.
9. Die Mehrfachbearbeitung tourweiter Gültigkeitszeiträume sperrt die vollständige Auswahl in einer Fachdatenbank-Transaktion, validiert die resultierenden Zeiträume und schreibt ausschließlich `first_date` und `end_date`; bei einer ungültigen oder nicht anwendbaren Tour wird die gesamte Änderung zurückgerollt.
10. Erfolgreiche Fraktionsmutationen und Änderungen der beiden Störungsoptionen starten zusätzlich asynchron denselben dedizierten Job `waste-management.sync-waste-types`. Der fachliche Save bleibt auch dann erfolgreich, wenn der Job nicht eingereiht oder später nicht abgeschlossen werden kann; die UI zeigt dafür Warnung und Wiederholung an.
11. Die Studio-Runtime lädt dafür die aktiven Fraktionen sowie die tenantbezogenen Optionen `disruptionLocationEnabled` und `disruptionAllLocationsEnabled`. `@sva/waste-management-contracts` baut daraus das vollständige `wasteTypes`-JSON mit stabilen PDF-Kürzel-Keys und den reservierten Sondertypen `disruption_location` (`Meine Straße`) beziehungsweise `disruption_all_locations` (`Alle Straßen`). Sondertypen tragen `label`, `notification_kind: "disruption"` und die App-Darstellungswerte `color`, `selected_color` und `icon`; sie zählen nicht als Fraktionen und werden gemeinsam mit den regulären Einträgen deterministisch sortiert und gehasht.
12. Der Tab `Einstellungen` pflegt die beiden Störungsoptionen unabhängig voneinander. Der Tab `Ausgabe` pflegt nur statische PDF-Inhalte wie Branding und Kontaktblock; für die Branding-Grafik verwendet er den gemeinsamen Medienpicker und speichert ausschließlich eine dauerhafte öffentliche HTTPS-URL. Operative PDF-Erzeugung gehört nicht mehr zum Studio-Laufzeitpfad.
13. Technische Operationen wie Import, Migration, Seed, Reset und `sync-waste-types` starten als generische Plugin-Jobs über den gemeinsamen Host-Jobpfad; das Plugin zeigt nur die fachnahe Bedienhülle und Statusprojektion.
14. Der Waste-CSV-Spezialimport veröffentlicht während des Commit-Pfads blockweise Fortschritt für gültige Zeilen, inklusive fachlicher Phasen `Vorbereitung`, `Importlauf` und `Abschluss`; die Plugin-UI pollt diesen aktiven Fall enger als die generische Historienansicht.
15. Explizite Tour-Einsätze werden als eigenständige Datensätze mit Datum, optionalem gemeinsamen Hinweis und mindestens einem Abholort gepflegt; mehrere Orte werden atomar über eine Einsatz-Ort-Zuordnung gespeichert.
16. Die Einsatzpflege verwendet die bestehende Scheduling-Aktion `waste-management.scheduling.manage`; Abfallfraktionen bleiben über die normale Tourzuordnung für Filter, Darstellung und Exporte maßgeblich.
17. Kontextuelle Aktionen aus Tourenliste, Jahreskalender und Tourformular öffnen die bestehende Scheduling-Erstellung über einen sicheren nativen Link in einem neuen Browser-Tab. Search-Parameter belegen Tour und optional Ursprungsdatum genau einmal vor; Abbruch und Erfolg bereinigen diesen Kontext nur im neuen Tab.
18. Für jedes konkrete Tourvorkommen wählt `@sva/waste-management-contracts` zuerst die jahresbezogene Ausnahme und andernfalls die auf das Jahr expandierte Grundregel. Studio-Kalender, Mainserver-Materialisierung und öffentlicher Abfallkalender verwenden dieselbe Auswahl vor globalen und Feiertagsregeln.
19. Ein Benutzer mit `waste-management.master-data.manage` kann unter den erweiterten Systemfunktionen den Job `waste-management.enrich-postal-codes` starten. Die Runtime lädt nur Orte mit leerer Postleitzahl, verwendet eingebettete fünfstellige Werte oder bis zu drei deterministische Straßenstichproben und akzeptiert ausschließlich plausible deutsche Konsenstreffer.
20. Provideraufrufe laufen seriell mit dem instanzbezogenen Rate-Limit. Mehrdeutige, unplausible und fehlende Treffer bleiben offen; unmittelbar vor dem Schreiben verhindert ein konditionales `UPDATE` das Überschreiben einer parallel gepflegten Postleitzahl.
21. Beim Öffnen der Abholortliste normalisiert das Plugin Filter, Sortiermodus, Richtung, Seite und Seitengröße aus den typsicheren Search-Params und ruft `GET /api/v1/waste-management/collection-locations` auf. Unbekannte oder widersprüchliche Direktparameter werden vor dem Repository mit `400 invalid_request` abgewiesen.
22. `@sva/auth-runtime` prüft `waste-management.read`, löst die aktive Tenant-Datenbank auf und übergibt ausschließlich den typisierten Query-Vertrag. Das Repository filtert zuerst und ermittelt Gesamtzahl und Seite in einer SQL-Anweisung. Bei Sortierung nach Touranzahl berechnet es die relevanten Zuordnungszahlen im gefilterten Bestand vor der Pagination. Die Namensprojektion der Touren bleibt auf die Seite beschränkt. Die feste ICU-Collation und `ID asc` erzeugen über Seiten und Richtungswechsel eine stabile globale Reihenfolge.
23. Bei einer seitenübergreifenden Sammelauswahl lädt das Plugin bei Bedarf über `GET /api/v1/waste-management/collection-locations/selection` alle IDs desselben Filtervertrags. Auswahlzustand bleibt ID-basiert über Seiten und Sortierwechsel erhalten; das Abwählen aller gefilterten Einträge entfernt keine Auswahl außerhalb des aktuellen Filters.
24. Filter-, Sortier- und Seitengrößenwechsel setzen die URL atomar auf Seite eins zurück. Reine Seitenwechsel erhalten Filter und Sortierung; verspätete Antworten älterer Requests überschreiben keinen neueren Zustand.
25. Beim Seitenaufruf liest die autorisierte Statusroute die monotone Revision aus der externen Waste-Tenant-Datenbank sowie aktiven Lauf, letzten Versuch und letzten kompatiblen Erfolg aus dem zentralen Studio-Jobstore. Der externe Mainserver wird dabei nicht aufgerufen.
26. Nur gleiche Quellrevision und gleiches Jahresfenster ergeben `clean`. Ohne belastbaren Vergleich bleibt der Zustand `unknown`; eine neuere Revision oder ein abweichendes Jahresfenster ergibt `pending`.
27. Der echte Sync-Job liest Revision und Materialisierungsdaten in einem wiederholbaren Read-Snapshot. Für `wasteType` exportiert er denselben normalisierten PDF-Kürzel-Key wie das `wasteTypes`-JSON, damit die App Abholtermine ihrer Darstellungskonfiguration zuordnen kann. Der Mainserver-Snapshot liest alle Adressen paginiert einschließlich Abholzeiten ohne Tourzuordnung; unvollständige Antworten stoppen den Lauf vor Schreiboperationen. Erst nach diesem Snapshot veröffentlicht der Job geplante Create-/Delete-Zahlen und persistiert bei Erfolg Revision und Jahresfenster im vorhandenen Jobergebnis.
    Fehlerpfad:

- Fehlt die Modulfreigabe oder die spezifische `waste-management.*`-Berechtigung, blockiert der Host fail-closed vor der Mutation oder dem Jobstart.
- Fehlt oder driftet die Waste-Datenquelle einer Instanz, antwortet die Fassade mit technischem Fehlervertrag; Secrets werden nie im Plugin oder Browser aufgelöst.
- Scheitert nach einer erfolgreichen Fraktionsmutation nur der Mainserver-Sync, bleibt die lokale Änderung bestehen; die UI zeigt stattdessen einen Warning-Hinweis mit Retry über denselben technischen Startpfad.
- Entsteht während oder nach dem Sync eine weitere relevante Fachänderung, erhöht sie die Quellrevision. Der abgeschlossene Job bleibt historisch erfolgreich, der Seitenstatus fordert aber einen weiteren Abgleich an.
- Ist die Geocodierung deaktiviert oder nicht konfiguriert, startet keine fachliche Mutation. Einzelne Providerfehler werden im Jobergebnis gezählt; ein erneuter Lauf bleibt durch die Auswahl leerer Werte und das konditionale Update idempotent.
- Ein `Newcms`-ähnlicher Direktzugriff auf Supabase-Funktionen, direkte DB-Connections oder mitportierte Runtime-Hooks ist kein zulässiger Alternativpfad.
- Fehlt die migrierte ICU-Collation oder weicht ihr Vertrag ab, bleibt die Tenant-Migration beziehungsweise der Listenread fail-closed; eine lokale Browsersortierung ist kein Fallback.

### Öffentlicher Abfallkalender: Auswahl, Restore und Detailansicht

1. Der Browser lädt `apps/public-waste-calendar-web` direkt als öffentliche Oberfläche.
2. Beim Start liest die App höchstens einen stabilen Standortschlüssel aus genau einem Cookie und versucht daraus die letzte vollständige Auswahl wiederherzustellen.
3. Ohne gültigen Cookie startet die App im reduzierten Auswahlmodus und zeigt nur die nächste gültige Stufe des Standortflusses an.
4. Nach vollständiger Auswahl projiziert die App die bekannten Termine in Listenansicht, Fraktionsfilter, PDF-Export und iCal-URL.
5. Ein Klick auf einen Termin öffnet ein Modal mit Datum, Fraktion und Hinweistext; die globalen Export-Aktionen bleiben außerhalb des Modals sichtbar.
6. Ein Reload mit gültigem Cookie stellt denselben Standort wieder her und zeigt einen expliziten Hinweis auf die automatisch geladene Adresse.
7. Die öffentliche Runtime ergänzt berechnete Tourtermine um explizite Einsätze. Dabei gelten Einsatzorte auch für hierarchisch untergeordnete Adressen, ohne dass ein allgemeiner Tour-Ort-Link erforderlich ist.
8. Ein passender expliziter Einsatz verdrängt den sonst doppelten berechneten Termin; mehrere explizite Einsätze derselben Tour am selben Tag bleiben anhand ihrer Einsatz-ID getrennt.
9. Der serverseitige Kalender-Lader verwendet für wiederkehrende Touren und explizite Einsätze dieselben positionsgebundenen Regions-, Orts-, Straßen- und Hausnummerparameter. Nach den Datenbankabfragen normalisiert und verbindet eine I/O-freie Projektion die Ergebnisse im inklusiven Date-only-Fenster vom Jahresanfang des Vorjahres bis ein Jahr nach dem Referenztag.
10. Webansicht, PDF und iCal konsumieren weiterhin dieselbe Repository-Ausgabe; Jahres- und Fraktionsfilter der Exporte greifen erst danach. Alle öffentlichen Abfragen beschränken Touren auf `published`; `draft` und `archived` liefern weder berechnete noch explizite Termine.
11. Ein externer Verbraucher kann alle öffentlich auswählbaren Abholortpfade veröffentlichter Touren über `GET /api/public-waste/locations` laden. Die Runtime dedupliziert und sortiert die reine Read-Projektion und liefert die vorhandenen Auswahl-IDs als `calendarQuery`.
12. Der Verbraucher ruft danach den unveränderten Kalenderendpunkt mit dieser `calendarQuery` und einem Referenztag auf. Eine fehlende Region bleibt im Katalog `municipality: null` und löst weder einen Ersatzwert noch einen Schreibzugriff aus.

Erweiterter Reminder-Pfad:

1. Im vollständig aufgelösten Standortkontext zeigt die App zusätzlich die Aktion `E-Mail-Erinnerung einrichten`.
2. Der Browser öffnet ein Formular in derselben App, das nur Fraktionen mit aktivem Kanal `E-Mail` sowie nur deren freigegebene Reminder-Slots anbietet.
3. Nach Zustimmung zur Datenverarbeitung sendet die Public-Waste-Runtime ein Pending-Abo an die Waste-Persistenz und erzeugt sofort einen DOI-Outbox-Eintrag.
4. Der Benutzer bestätigt den Link auf einer Unterseite derselben Public-Waste-App; erst danach wird das Abo aktiv.
5. Nach dem Start des Standard-Job-Workers durchläuft der Studio-Prozess jede Minute die aktiven Instanzen. Die Waste-Operations-Runtime bündelt Erinnerungen nach Abo, wirksamem Abholdatum und ursprünglich berechnetem Versandzeitpunkt. Die Materialisierung läuft beim Start und danach höchstens einmal pro Stunde je Instanz. Ein am selben UTC-Tag verspätet gestarteter Lauf holt noch nicht angelegte Aufträge sofort nach. Die Instanzen werden unabhängig verarbeitet.
6. Derselbe Lauf reserviert fällige DOI- und Reminder-Outbox-Einträge in kleinen Batches und verschickt daraus die E-Mails über die Schnittstelle `mail_transport`. Vor einer fälligen Erinnerung gleicht der Lauf die Termine ab. Unbestätigte Abos samt Outbox werden ab der gespeicherten Linkgrenze bereinigt. Der Versand prüft den Abo-Status vor der Übergabe unter der Sperre des Abo-Datensatzes.
7. Jede Reminder-E-Mail enthält einen Abmeldelink zurück in dieselbe Public-Waste-App. Die Abmeldung erwirbt dieselbe Sperre und entfernt Adresse, Hash und gespeicherte Nachrichteninhalte in derselben Transaktion. Der Link bestätigt die Abmeldung auch bei Wiederholung.

Die Materialisierung sperrt das aktive Abo vor den betroffenen Outbox-Aufträgen. Wartende Aufträge ohne Versandversuch werden atomar ersetzt. Begonnene Versandversuche reservieren ihre Mitglieder auch bei ungeklärtem Ausgang. Eine abgelaufene Reminder-Lease wird als ungeklärter Ausgang für die betriebliche Prüfung ausgewiesen.

Die stündliche Materialisierung lädt derzeit alle aktiven Abos und die relevanten Waste-Stammdaten einer Instanz. Für eine produktive Abnahme mit größerem Datenbestand muss dieser Pfad noch auf eine begrenzte, indexgestützte Vorauswahl umgestellt und mit realistischen Datenmengen gemessen werden.

Erweiterter Exportpfad:

1. Für einen vollständig aufgelösten Standort kann der Browser einen PDF-Export für ein gewähltes Jahr und gewählte Fraktionen anfordern.
2. Die öffentliche Runtime lädt dafür alle wirksamen Termine des finalen Standortkontexts einschließlich fachlich vererbter übergeordneter Abholorte.
3. Der Server rendert das PDF ad hoc und liefert es unmittelbar zurück.
4. Es werden keine persistenten PDF-Artefakte oder später wiederverwendbaren Delivery-Links gespeichert.

Fehlerpfad:

- Fehlt die öffentliche Konfiguration, liefert die Bootstrap-Schicht einen deterministischen Fehlerzustand `missing_config`.
- Ungültige oder unvollständige Konfiguration endet deterministisch in `invalid_config` statt in einer teilweise geladenen Auswahloberfläche.
- Ungültige oder veraltete Standort-Cookies werden ignoriert; die App fällt ohne Halbzustand auf die erste gültige Auswahlstufe zurück.
- Ein ungültiger Kalender-Referenztag erzeugt keine Feiertagsabfrage und keine teilweise zusammengeführten Ersatztermine; Datenbankfehler bleiben im bestehenden öffentlichen Fehlervertrag sichtbar.
- Fehlt die Reminder-Konfiguration, bleibt der Kalender funktionsfähig; nur CTA, Formular und Reminder-Seiten werden nicht aktiviert.
- Überschreiten Formularanfragen die konfigurierten IP-/E-Mail-Limits oder das Standortlimit pro Adresse, antwortet die Runtime deterministisch mit fachlichen 4xx-Fehlern ohne technische Leaks.
- Fehlt der technische Mail-Dispatcher, bleiben die Reminder-Aufträge in der Waste-Outbox; Waste-Konfiguration, DOI und Abmeldung funktionieren davon unabhängig weiter.

### Account-Self-Service: Datenschutzcockpit, Detail und Kontoregeln

1. Ein authentifizierter Benutzer öffnet über das Header-Menü `/account/privacy` oder `/account/rules`.
2. `/account/privacy` lädt `GET /iam/me/data-subject-rights/requests` und projiziert Requests, Exportjobs, Legal Holds und privacy-nahe Governance-Ereignisse als gemeinsame Aktivitätsliste.
3. Ein Klick auf `Details` navigiert nach `/account/privacy/$caseId`; die Detailseite lädt `GET /iam/me/data-subject-rights/cases/$caseId` gezielt per `caseId` statt über einen Lookup in der Overview-Menge.
4. Ein Klick auf `Kontoregeln` navigiert nach `/account/rules`; die Seite lädt `GET /iam/me/deletion-rules` und schreibt persönliche Inhaltsregeln über `POST /iam/me/deletion-rules/content-preference`.
5. Asynchrone Self-Service-Exporte laufen im Hintergrund über den generischen Host-Worker; Export-Downloads bleiben hostgeführt und verwenden weiterhin den bestehenden Status-/Download-Pfad für abgeschlossene Exportjobs.

Fehlerpfad:

- Fehlt der authentifizierte Kontokontext oder gehört die angefragte `caseId` nicht zum eigenen Konto, antwortet der Host fail-closed mit `404 not_found`.
- Die Detailansicht darf historische Vorgänge nicht implizit aus einer limitierten Overview-Liste rekonstruieren; der Laufzeitpfad bleibt immer ein expliziter Detail-Read.
- Regeln und Datenschutzaktivitäten bleiben UI-seitig getrennt, teilen sich aber denselben Account-Self-Service-Einstieg im Header-Menü.

### Erste Anmeldung ohne lokale Rollen

1. Die erfolgreiche Anmeldung legt das lokale IAM-Konto über die bestehenden Auth-Audit-/JIT-Pfade an. Dabei werden keine lokalen Rollen automatisch vergeben. Die Kontoanlage wird bereits einmalig als `account_created` beziehungsweise `user.jit_provisioned` in `iam.activity_logs` festgehalten.
2. Die Studio-Shell zeigt „Anmeldung erfolgreich“, wenn die Sitzung erfolgreich aufgelöst wurde und sowohl lokale Rollen als auch bestätigte effektive Berechtigungen fehlen. Die Anzeige erklärt die Erfassung beim ersten Login und verweist auf die zuständige Administration. Unaufgelöste, ladende oder fehlerhafte Berechtigungsstände sowie laufende Sitzungswiederherstellungen werden nicht als ausstehende Rechtezuweisung dargestellt. Nach bestätigter Rollenzuweisung entfällt der Hinweis.
3. Der bestehende Datenschutzbereich unter `/admin/iam?tab=dsr` projiziert die Kontoanlage zusätzlich als `account_registration`. Dafür sind die lokale Rolle `system_admin` und die bestehende Berechtigung `iam.dsr.read` erforderlich; ein Request-Parameter kann diese Freigabe nicht erteilen. Die Abfrage bleibt instanzgebunden und wählt pro Konto dasselbe früheste Ereignis für Liste und Detail. Weitere Anmeldungen und Seitenaufrufe erzeugen keine zusätzlichen Einträge.
4. Das Ereignis dokumentiert „Erste Anmeldung – Rechtezuweisung ausstehend“ zum damaligen Zeitpunkt. Der Status „Ereignis erfasst“ beschreibt die erfolgreiche Protokollierung, nicht eine Freigabe des Kontos. Spätere Rechteänderungen verändern die Historie nicht; es gelten die bestehenden Audit-Aufbewahrungsregeln. In der Detailansicht führt ein Link bei vorhandener Berechtigung `iam.user.read` zum Benutzerkonto für die manuelle Rollenvergabe.

### Account-Self-Service: Passwort- und E-Mail-Wechsel über Keycloak-AIA

1. Ein authentifizierter Benutzer wählt im Header-Menü `Passwort ändern`.
2. Das Studio navigiert nicht zu einer eigenen Formularseite, sondern ruft den serverseitigen Einstieg `/auth/account-action?action=...&returnTo=/account` auf.
3. Der Auth-Runtime-Handler validiert die angeforderte Aktion, normalisiert `returnTo`, erzwingt einen frischen interaktiven Login-Flow und hängt `kc_action` für Keycloak an.
4. Keycloak führt die eigentliche Credential-Änderung im eigenen Required-Action-Flow aus; sensible Eingaben und Policies bleiben vollständig im IdP.
5. Nach erfolgreichem Abschluss oder Abbruch landet der Benutzer wieder auf `/account`; der Callback ergänzt dort nur einen kleinen Statusmarker wie `accountAction=password-updated`, `email-update-finished` oder `cancelled`.

Fehlerpfad:

- Unbekannte oder manipulierte Aktionen enden bereits im Host mit `400 invalid_request`.
- Unsichere oder Auth-nahe Rücksprungziele werden fail-closed auf `/` beziehungsweise `/account` zurückgeführt.
- Ein Abbruch in Keycloak wird nicht als lokaler Formularfehler interpretiert, sondern als kontrollierter Rücksprungstatus auf die Studio-Kontoseite projiziert.

### Szenario 1: App-Start + Route-Komposition

1. App lädt `getRouter()` in `apps/sva-studio-react/src/router.tsx`
2. Core-Route-Factories werden client- oder serverseitig geladen
3. Der Host liest den validierten Plugin-Snapshot sowie deklarative Admin-Ressourcen. Browser-Entries liefern die zugehörigen View-Komponenten; der Host löst ihre Bindungsschlüssel auf und materialisiert Plugin-Sonderrouten und host-owned Admin-Routen daraus.
4. Core-/Auth-Runtime-Routen, host-owned Admin-Routen und verbleibende Plugin-Sonderrouten werden zu einem gemeinsamen Route-Tree kombiniert
5. Router wird mit RouteTree und SSR-Kontext erstellt

Spezialisierte Content-Views bleiben in ihrem Plugin-Paket. Der Host setzt die Views anhand der validierten `contentUi`-Bindungen ein und stellt Principal-, Ownership- und Mutationskontext bereit. Das Routing-Paket enthält dafür keine plugin-spezifischen Pflichtfelder. Auch die Suchparameter der Host-Inhaltsliste je Inhaltstyp und die Wahl einer Plugin-Liste kommen aus `contentUi.hostContentList`.

Fehlerpfad:

- Fehlerhafte Route-Factory oder server-only Import im Client kann Build/Runtime brechen.
- Plugin-Routen außerhalb `/plugins/<pluginNamespace>` oder mit unbekanntem Guard werden vor Veröffentlichung des Route-Trees mit deterministischem Guardrail-Code abgewiesen.
- Standardisierte Content-Plugins dürfen zusätzlich keine parallelen CRUD-Hauptrouten unter `/plugins/<pluginNamespace>` veröffentlichen; dieser Bypass bricht den Build-time-Snapshot fail-fast.

### Szenario 1c: Plugin-Guardrail-Validierung beim Build-time-Snapshot

1. Die App übergibt statische Plugin-Packages an `createBuildTimeRegistry()`.
2. Das Plugin-SDK führt die bestehende Registry-Erzeugung in festen Phasen aus: Preflight, Content, Admin, Audit, Permissions, Routing und Publish.
3. Jede Phase erzeugt die bisherigen `BuildTimeRegistry`-Outputs; bestehende Consumer müssen keinen neuen Snapshot-Typ verwenden.
4. Erlaubte UI-Komponenten und host-invoked Payload-Validatoren bleiben im Snapshot erhalten.
5. Verbotene Felder wie eigene Route-Handler, Autorisierungsresolver, Audit-Sinks, Persistenzhandler oder dynamische Registrierung brechen die Initialisierung fail-fast ab.

Fehlerpfad:

- Der Host veröffentlicht keinen teilweise materialisierten Plugin-Snapshot.
- Die Fehlermeldung folgt `<guardrailCode>:<pluginNamespace>:<contributionId>:<fieldOrReason>`.
- Plugin-Routen, Navigation oder Actions mit produktiven `content.*`-Guards, fremden Namespaces oder nicht registrierten Permission-IDs brechen den Snapshot vor der Route-Materialisierung ab.

### Zielbild 2026-05: Plugin-Load über Manifest, Katalog und Loader

1. Der Host liest einen Plugin-Katalog mit lokalen Development-Einträgen und installierten Distributions-Einträgen.
2. Für jeden aktiven Katalogeintrag liest der Host zunächst den serialisierbaren Manifest-Vertrag und prüft Identität, Version, Host-Kompatibilität und deklarierte Capabilities.
3. Der Loader löst daraus die technischen Entry-Points auf und materialisiert lokale wie installierte Plugins in denselben kanonischen Host-Snapshot.
4. Routing, Navigation, IAM, Audit und Job-Orchestrierung konsumieren ausschließlich diesen validierten Snapshot.
5. Pluginseitige Request-, Job- oder Integrationsbeiträge laufen nur innerhalb host-owned Execution-Contexts.

Fehlerpfad:

- Inkompatible oder deaktivierte Plugins werden vor Snapshot-Publikation fail-closed ausgeschlossen.
- Ein Plugin ohne gültiges Manifest oder mit unzulässigen Runtime-Beiträgen wird nicht teilweise geladen.
- Runtime-Consumer erhalten nie einen partiell inkonsistenten Mischzustand aus rohen Plugin-Deskriptoren und validierten Snapshot-Daten.

### Szenario 1b: Materialisierung registrierter Admin-Ressourcen

1. Die App lädt neben Seiten-Bindings auch die statische Liste `appAdminResources`.
2. `@sva/routing` validiert die Admin-Ressourcen gegen den Plugin-SDK-Vertrag und materialisiert daraus Listen-, Create- und Detailrouten.
3. Für Content-Ressourcen mit `contentUi` rendert der Host optionale plugin-spezifische `list`-, `detail`- oder `editor`-Bindings innerhalb einer host-owned Shell-Region; ohne Spezialisierung bleibt die generische Host-Ansicht aktiv.
4. Der Host wendet den deklarativ referenzierten Guard auf alle Teilrouten der Ressource an.
5. Legacy-Pfade wie `/content`, `/content/new` und `/content/$contentId` werden im Routing-Layer auf `/admin/content*` umgeleitet.

Fehlerpfad:

- Doppelte Ressourcen-IDs oder kollidierende Basispfade brechen die Registrierungsphase fail-fast ab.
- `contentUi`-Ressourcen ohne registrierten `contentType` brechen den Build-time-Snapshot vor der Routenveröffentlichung fail-fast ab.
- Ohne gültige Ressourcendefinition wird kein teilweise inkonsistenter Admin-Route-Baum veröffentlicht.

### Szenario 4a: Plugin-Registrierung und Mainserver-Content-CRUD

1. Die App initialisiert `studioPlugins` und merged Plugin-Übersetzungen in die i18n-Ressourcen.
2. Der Router materialisiert host-owned Admin-Ressourcen für News, Events, POI und Generic Items unter `/admin/news`, `/admin/events`, `/admin/poi` und `/admin/generic-items`.
3. Beim Aufruf der Route wendet der Host den registrierten Plugin-Guard an, zum Beispiel `news.read`, `events.read`, `poi.read` oder `generic-items.read`, und rendert optional die spezialisierte Plugin-Fläche innerhalb der Host-Shell.
4. Die gemeinsame Übersicht `/admin/content` ruft ausschließlich `GET /api/v1/iam/contents` auf.
   Bei `view=map` gruppiert der Server die sichtbaren, deduplizierten und gefilterten Inhalte vor der Tabellenpagination in höchstens 20 × 20 Zellen. Pro Inhalt zählt die erste gültige Adress- oder Standortkoordinate. Die globale Übersicht bleibt für Zähler und Legende erhalten. Der Server grenzt normalisierte Einzelpositionen für Ausschnittsabfragen in SQL ein und hält konkurrierende Projektionen bis zur gemeinsamen Deduplizierung zusammen. Bei überlappenden Pins grenzt die erneut autorisierte Detailabfrage die Auswahl auf die beteiligten Rasterzellen ein und liefert je Seite höchstens 25 Mitglieder.
5. Die App-Fassade liest hinter dieser Route ausschließlich aus der persistierten Listenprojektion `iam.content_list_projection`; lokale IAM-Inhalte landen dort triggerbasiert, Mainserver-News, -Events, -POI, -Generic-Items und Surveys über einen deduplizierten Hintergrund-Sync. Bei GenericItems löst der Host den exakten `genericType` vor der Autorisierung gegen die Build-time-Plugin-Registry auf und persistiert nur den zuständigen Fach-Content-Type oder `generic-items.generic-item` als Fallback. Der Server materialisiert diese Zuordnung aus den kleinen Ownership-Modulen der aktivierten Plugins, ohne den Browser-Plugin-Snapshot oder React-Entrypoints zu laden.
6. Mainserver-Snapshots und Sync-State sind dabei strikt scope-isoliert: `instanceId`, `actorAccountId`, aktiver Organisationskontext und `contentType` bilden gemeinsam den Projektionsschlüssel, damit kein Nutzer fremde Snapshot- oder Fehlerzustände übernimmt.
7. Nach erfolgreichem Login beziehungsweise Session-Aufbau stößt der Host asynchron einen Warm-up-Refresh über `POST /api/v1/iam/contents/refresh` an, damit die Inhaltsübersicht direkt mit aktuellen Mainserver-Daten anlaufen kann.
8. Der Mainserver-Refresh lädt zuerst für alle sichtbaren Typen die jeweils erste Seite mit `pageSize = 25`; erst wenn dieser erste Block für alle Typen persistiert ist, folgen Seite 2, Seite 3 und so weiter im Round-Robin-Verfahren. Gefilterte GenericItem-Projektionen scannen dabei so viele Upstream-Seiten, bis die fachliche Seite gefüllt oder das Upstream-Ende erreicht ist; eine leere gefilterte Zwischenmenge beendet den Refresh nicht.
   Vor dem ersten Upstream-Aufruf muss das effektive Credential-Paar des exakten Principal-Scopes vollständig lesbar sein. Fehlende, partielle oder veraltete Credentials werden als scopegebundener Sync-Fehler persistiert; Scheduler, Reconciliation und gezielte Mutation-Follow-ups prüfen diesen Scope frühestens nach 15 Minuten erneut, ein manueller Refresh darf früher neu prüfen. Fällt der Follow-up einer bereits erfolgreichen Provider-Mutation in diesen Cooldown, bleibt der Upstream-Zugriff gesperrt und ein zuvor vollständig abgeschlossenes Mutationsjournal wird ausschließlich für die ausstehende lokale Projektion und Historie auf `reconciliation_required` gesetzt. Der nächste erfolgreiche Projektionslauf konsumiert den Eintrag nur bei identischem Principal-, Organisations- und Credential-Kontext sowie einem nicht jüngeren Provider-Snapshot idempotent; spezialisierte Generic-Item-Projektionen werden dabei auf ihren kanonischen Journal-Typ zurückgeführt. Andere Reconciliation-Gründe, bereits materialisierte History, noch ausstehende Transfer-Projektionen und zwischenzeitlich extern veränderte Inhalte bleiben offen.
9. Ist ein Mainserver-Snapshot älter als das Freshness-Fenster, markiert der Host die Liste als veraltet und startet den Sync im Hintergrund, blockiert die Listenanzeige aber nicht, solange bereits ein letzter erfolgreicher Snapshot existiert.
10. Fehlt für einen angefragten Mainserver-Typ noch jeder erfolgreiche Snapshot, antwortet die Listenroute mit einem regulären Fehlervertrag statt mit einem stillen Fallback oder einem endlosen Ladeschirm.
11. Ein manueller Refresh aus der UI ruft ebenfalls `POST /api/v1/iam/contents/refresh` auf; der Host startet oder dedupliziert den serverseitigen Sync und die UI refetcht anschließend die Liste.
12. Die Fachlisten verwenden dieselbe Host-Abfrage wie der Typfilter unter `/admin/content`. Detailseiten lesen über den jeweiligen Fachdispatcher. Der autorisierte Detailabruf kann einen Mainserver-Datensatz auch ohne lokale Core- oder Projektionszeile liefern.
    - Für gebundene Mainserver-Inhalte prüft der Host beim Refresh und im asynchronen Detailnachlauf Version, Verbindung, Providerbindung und Transferjournal unter der Projektionssperre. Inhaber, Organisationsbezug, Historie, Audit und Invalidierung liegen in derselben Transaktion. Der Nachlauf verwendet die autorisierte Antwort ohne weiteren Upstream-Aufruf. Ohne eindeutige lokale Bindung bleibt der Provider externer Inhaber. Die Benutzerverwaltung kann getrennt davon nach Bestätigung einen inaktiven Zugang vorbereiten. Die Grenzen beschreibt [Externe Inhaberwechsel](../reference/content-ownership-transfer.md#externe-inhaberwechsel).
13. Die tab-basierten Detail-/Editorseiten senden Create-, Update- und Delete-Requests an die jeweilige Fassade und Detailroute.
14. Die App-Fassade prüft Session, `instanceId`, aktiven Organisationskontext, plugin-spezifische IAM-Permission und Mainserver-Credentials serverseitig.
    Create sowie Einzel-, Bulk- und Organisations-Reprovisionierung melden Credential-Erfolg erst, wenn der Keycloak-Read-back denselben Fingerprint wie der zuvor geschriebene Wert ergibt.
15. `@sva/sva-mainserver/server` lädt über getrennte interne Provider Endpunktkonfiguration, organisationsgebundene oder persönliche Credentials, OAuth2-Token und den GraphQL-Transport.
16. Ressourcenspezifische Operations-Module für News, Events, POI und Generic Items rufen denselben Transport-Port auf; das News-Plugin übersetzt dabei den vereinfachten Redaktionseditor in ein Save-Plan-Modell mit `contentBlocks[0]`, Veröffentlichungsmodus und optionaler Push-Auslösung, während Events, POI und Generic Items ihre tab-basierten Detailseiten mit festen Bereichen `Basis`, `Inhalt`, `Einstellungen` und `Historie` über eigene Mapping-Adapter für Termine, Adressen, Kontakte, URLs, Medien, Kategorien, Geodaten, Preise, Barrierefreiheit und freie Zusatzfelder anbinden.
17. Der GenericItem-Pfad selektiert oder schreibt kein Root-Feld `teaser`. Einleitungen laufen ausschließlich über `ContentBlock.intro`; Featured Projects verwenden dafür den ersten Block gemeinsam mit dem Volltext in `body`, während FAQ und Kacheln ihre vorhandenen reinen Body-Verträge behalten. News lesen und schreiben Einleitung und Haupttext ebenfalls ausschließlich als `contentBlocks[].intro/body`; historische Textwerte im Payload werden nicht übernommen.
18. Vor dem ersten Provider-Write bestätigt der Identity-Guard die aktuelle credential-versionierte DataProvider-Bindung. Ist sie nur deshalb konfliktbehaftet, weil sämtliche konkurrierenden Benutzer endgültig gelöscht sind, historisiert Studio diese Bindungen unter dem bestehenden DataProvider-Lock, verifiziert die aktuelle Bindung atomar und setzt denselben Request fort. Bei fehlenden Accounts belegt zusätzlich ein unveränderlicher erfolgreicher `user.deleted`-Eintrag aus `iam.activity_logs` den abgeschlossenen Hard Delete; archivierte Logs reichen nicht aus. Reversibel inaktive, aktive, organisatorische, verwaiste oder unklare Konkurrenten bleiben ohne Statusänderung fail-closed.
19. Nach erfolgreichen Mainserver-Mutationen lädt der Host gezielt genau den betroffenen Datensatz per typed Detailadapter nach und aktualisiert nur dessen Projektionszeile; bei einem geänderten GenericItem-Discriminator entfernt er zuvor passende fachliche oder generische Geschwisterzeilen. Delete-Pfade entfernen die Zeile identitätsbasiert ohne typweiten Vollrefresh.
20. Derselbe erfolgreiche Follow-up-Pfad kann die Mainserver-Identität an einen lokalen IAM-Content-Core binden und einen History-Eintrag mit Request-/Idempotenz-Korrelation finalisieren. Diese Folgearbeit ist optional: Ihr Fehlschlag ändert einen bestätigten Mainserver-Erfolg nicht. Providerfehler und Autorisierungsablehnungen erzeugen keinen sichtbaren Erfolgseintrag.
    - Der direkte Pfad und der journalgebundene Wiederanlauf leiten Historien- und Referenzdaten aus ihren bereits geprüften Ergebnissen mit derselben Funktion ab. Bei einem nachgeholten Inhaberwechsel bleiben der ursprüngliche Actor und der bestätigte Zielinhaber getrennt. Die bestehende Persistenz dedupliziert pro Mandant, lokaler Content-ID und Mutationsreferenz.
    - Für Featured Projects bleibt die Reihenfolge explizit: CSRF/IAM/Principal und Payload werden vor jedem Seiteneffekt geprüft; danach folgen Replay- oder Reservation-Prüfung, Mainserver-Create, DataProvider-Beobachtung, Visibility, optionale lokale Referenzpflege, Mutationsjournal und Idempotenz-Completion.
    - Scheitert nach bestätigtem Project-Create nur Visibility oder lokale Folgearbeit, erfindet der Host kein kompensierendes Mainserver-Delete. Ein rein lokaler Folgefehler markiert die interne Reconciliation, ergänzt aber keine DataProvider-Konfliktmetadaten in der Erfolgsantwort.
21. Beim Speichern von News laufen zwei technische Schritte: zuerst `createNews` oder `updateNews`, danach für den redaktionellen Zustand ein separater `changeVisibility(recordType: "NewsItem")`-Aufruf.
22. Die Host-Projektion übernimmt Entwürfe aus der News-Quelle und leitet den redaktionellen Status aus Sichtbarkeit und `publishedAt` ab.
23. Besitzt der Redakteur `waste-management.read`, lädt der News-Editor aktive Abholorte erst beim Öffnen der Zielauswahl über den dedizierten `targeting`-Scope der Waste-Master-Data-Fassade. Dieser Scope liest die benötigten Hierarchien parallel und ohne Tour-Zuordnungen; der bestehende `locations`-Scope liefert Tour-Zuordnungen weiterhin für Waste-Filter und Zuordnungsansichten. Die UI hält IDs nur für Filterung und Auswahl; beim Speichern dedupliziert der Adapter stabile Adressschlüssel und führt sie verlustfrei mit dem vorhandenen News-Payload zusammen. Ohne Ziele fehlt `wasteLocationKeys`; bei einem tatsächlich ausgelösten Push bestätigt der Redakteur diesen globalen Zustand ausdrücklich. Nach bestätigter Zustellung bleibt die gespeicherte Empfängergruppe schreibgeschützt.
24. Der Mainserver bleibt fachlich führend; lokal werden nur Listenprojektion, Provider-Referenz und Studio-Mutationshistorie geführt. Das ist kein zweiter fachlicher Schreibpfad und keine vollständige externe Historie.
25. Der History-Read löst externe IDs nach Möglichkeit über die Provider-Referenz auf, autorisiert `content.readHistory` und liefert kein `snapshot_json` aus. Fehlt für einen typisierten Mainserver-Inhalt der lokale History-Core, bleibt der Inhalt vollständig nutzbar und die Studio-History ist leer mit `coverage = studio_mutations`.
26. Nach erfolgreichen Updates zeigen News, Events, POI, Generic Items, Projects, FAQ, Surveys und Cockpit Cards den Erfolg für zwei Sekunden am gemeinsamen Save-Button. Seitengebundene Create-Flows navigieren auf ihre erzeugte Detailroute und übergeben den datensatzgebundenen Erfolg einmalig im Router-History-State; Delete bleibt ein eigener Rücknavigationspfad.

### Szenario 4aa: Kategorienverwaltung

1. `/categories` lädt die explizite Management-Sicht einschließlich inaktiver Kategorien; normale Content-Editoren verwenden unverändert den getrennten Active-only-Read.
2. Der Host prüft `categories.read`, `categories.create`, `categories.update` oder `categories.delete` unmittelbar an der jeweiligen Route und ruft den Mainserver nur bei bestätigter Capability auf.
3. Create reserviert den versuchsgebundenen Idempotenzschlüssel vor `saveCategory`; Kategorie-Mutationen werden nach unklarem Transportausgang nicht automatisch wiederholt.
4. Statusänderungen mit bekannten Nachfahren benötigen eine UI-Bestätigung. Save-Erfolg setzt eine Kategorie und eine leere Fehlerliste voraus; danach lädt die UI den Management-Zustand neu und behandelt einen Reload-Fehler getrennt vom bestätigten Save.
5. Delete gilt nur mit `deletedCategoryId` und leerer Fehlerliste als erfolgreich. Bei `CATEGORY_IN_USE` bleibt die Kategorie bestehen und die UI zeigt alle gelieferten Usage-Zähler.

### Szenario 4b: Kontextgebundener Save-Lifecycle

1. Das Host- oder Plugin-Formular validiert die Eingaben feldnah und startet eine zulässige Mutation über `useStudioSaveFeedback.beginSaving()`.
2. `StudioSaveButton` zeigt `Wird gespeichert…` und blockiert einen weiteren Submit derselben Aktion.
3. Bei vollständigem Erfolg setzt der Fachflow seine gespeicherten Werte zurück und meldet die aktuelle Operations-ID als erfolgreich; der Button zeigt für zwei Sekunden `✓ Gespeichert`.
4. Eine neue Eingabe beendet den Erfolgszustand sofort. Ein verspäteter Abschluss einer älteren Operations-ID wird ignoriert.
5. Bei einem technischen Fehler kehrt der Button zu `Speichern` zurück. `StudioPersistentFormError` bleibt mit Alert-Semantik und, soweit sicher, einer konkreten Retry-Aktion sichtbar.
6. Schlägt nach einem erfolgreichen Primärwrite nur ein erforderlicher Folgeschritt fehl, erscheint kein vollständiger Save-Erfolg. Der Retry wiederholt ausschließlich den idempotenten Folgeschritt.

Fehlerpfad:

- Feldvalidierungsfehler erscheinen an den betroffenen Controls und optional zusätzlich in einer Formularzusammenfassung.
- Ein technischer Fehler verschwindet weder per Timer noch allein durch Dirty-State-Änderungen. Ein expliziter Retry darf ihn während des eindeutig sichtbaren `saving`-Zustands ersetzen; bei erneutem Fehlschlag erscheint der aktuelle Fehler wieder persistent.
- Normale Save-Ergebnisse erzeugen weder Toast noch Modal oder Overlay.

Erfolgsvarianten:

- Seitengebundene Create-Flows für Core- und Content-Datentypen wechseln auf die kanonische Detailroute und konsumieren den transienten Erfolg genau einmal.
- Untergeordnete Waste-Dialoge ohne Detailroute schließen nach Erfolg und machen das Ergebnis unmittelbar in der Elternliste sichtbar; sie verwenden während der Mutation denselben Pending-Vertrag und keinen Erfolgstoast.
- Die Instanzanlage darf im sichtbaren Setup-Kontext verbleiben, solange dort die nachgelagerte Einrichtungs- oder Provisionierungsanleitung erforderlich ist.

Fehlerpfad:

- fehlt die Berechtigung, blendet die Shell die Admin-Navigation fail-closed aus, blockiert der Host die Admin-Route vor dem Rendern oder verweigert die serverseitige Mutation mit `capability_authorization_denied` im Diagnosekontext.
- fehlt für einen angefragten Mainserver-Typ noch jeder erfolgreiche Projektion-Snapshot, liefert `/api/v1/iam/contents` einen regulären Listenfehler; mit vorhandenem Snapshot bleibt stattdessen der letzte erfolgreiche Stand sichtbar und wird nur als veraltet markiert.
- ist das News-Input-Modell ungültig, enthält schreibgeschützte Felder oder fehlt `publishedAt`, antwortet die Mainserver-News-Fassade mit HTTP `400`.

### Szenario 4b: Survey-CRUD über Snapshot-nahen Host-Adapter

1. Das Survey-Plugin arbeitet ausschließlich mit dem stabilen Studio-Modell und ruft hostgeführte Endpunkte unter `/api/v1/mainserver/surveys` auf.
2. `@sva/auth-runtime` prüft Session, `instanceId`, aktiven Organisationskontext, Survey-Permissions und CSRF-Schutz serverseitig.
3. `@sva/sva-mainserver` übersetzt Listenaufrufe auf snapshot-nahe Query-Argumente `ids`, `ongoing`, `archived` und `order`.
4. Detail- und Listen-Reads mappen Mainserver-`SurveyPoll`-Antworten in das Studio-Modell zurück; Studio-only-Felder werden dabei aus dem kontrollierten `payload` rekonstruiert.
5. Write-Pfade serialisieren `startAt` und `endAt` sowohl in `date.dateStart` beziehungsweise `date.dateEnd` als auch kontrolliert in `payload`, damit das Plugin-Modell trotz Snapshot-Lücke stabil bleibt.
6. Weitere Studio-only-Felder wie `resultVisibility`, `showResultsInApp`, `privacyNotice` und `transparencyNotice` werden im Write-Pfad ausschließlich über `payload` an den Mainserver übergeben.
7. Freitext-Freigaben bleiben als unterstützte Moderationsmutation auf `status: PUBLIC` begrenzt.
8. Nicht unterstützte Freitext-Löschungen enden fail-closed in der Host-Fassade mit `501 unsupported_operation`, statt ein ungültiges GraphQL-Inputschema anzusprechen.

Fehlerpfad:

- Fehlt ein Survey-Snapshot-Feld im Mainserver, bleibt die Studio-Domäne über den Adapter stabil; Schema-Drift wird an der Hostgrenze und nicht im Plugin aufgefangen.
- Liefert der Mainserver ein fachlich ungültiges Survey-Payload zurück, antwortet der Host mit deterministischem `invalid_response`.
- Nicht vom Snapshot gedeckte Moderationsoperationen werden nicht simuliert, sondern explizit abgewiesen.
- schlägt ein API-Call fehl, zeigt das Plugin eine verständliche Fehlermeldung und behält den Formzustand.

### Szenario 4c: Plugin-Custom-View mit gemeinsamer Studio-UI

1. Die App lädt das statisch registrierte Plugin und validiert dessen Routen, Admin-Ressourcen und Guard-Metadaten über `@sva/plugin-sdk`.
2. Der Host materialisiert entweder eine freie Plugin-Sonderroute unter `/plugins/<pluginNamespace>` oder eine host-owned Admin-Ressource mit spezialisierter Fachfläche und bettet beide Varianten in die normale App-Shell ein.
3. Die Plugin-Komponente rendert ihre fachliche Oberfläche mit `@sva/studio-ui-react`-Bausteinen für Seitenstruktur, Formularfelder, Aktionen, Tabellen und Lade-/Fehlerzustände.
4. Fachliche Datenzugriffe laufen über hostkontrollierte HTTP- oder Server-Funktionsverträge; die Custom-View erhält keine eigenen Host-Handler, Audit-Sinks oder Persistenzpfade.
5. Die App- und Plugin-Lint-/Boundary-Checks verhindern App-interne UI-Imports und lokale Basis-Control-Duplikate in Plugin-Packages.

Fehlerpfad:

- Importiert ein Plugin App-interne Komponenten, bricht ESLint oder der Plugin-UI-Boundary-Check mit Verweis auf `@sva/studio-ui-react` ab.
- Definiert ein Plugin eigene wiederverwendbare Basiscontrols für Button, Input, Tabelle, Tabs, Dialog oder Alert, wird der Beitrag als UI-Drift behandelt und muss in einen fachlichen Wrapper um Studio-Primitives geändert werden.
- Versucht eine Custom-View Shell, Guard, Route-Materialisierung oder Persistenz zu übernehmen, greift der bestehende Plugin-Guardrail-Pfad fail-fast.

### Szenario 1a: Tenant-Request mit Registry-Lookup

1. Request trifft mit Host-Header auf die Runtime.
2. Middleware klassifiziert Root-Host, Tenant-Host oder ungültigen Host.
3. Tenant-Hosts werden über die Instanz-Registry aufgelöst.
4. Nur `active`-Instanzen erhalten Traffic.
5. Unbekannte, suspendierte und archivierte Hosts werden identisch fail-closed beantwortet.

Fehlerpfad:

- Registry-Eintrag fehlt oder ist nicht traffic-fähig -> identische fail-closed-Antwort.

### Szenario 2: OIDC Login-Flow

1. Browser ruft `/auth/login` auf
2. `loginHandler()` erstellt PKCE-LoginState, setzt signiertes State-Cookie und redirectet zum IdP
3. IdP redirectet nach `/auth/callback?code=...&state=...`
4. `callbackHandler()` validiert State, tauscht Code gegen Tokens und erstellt eine versionierte Session mit `issuedAt`, `expiresAt` und `sessionVersion`
   - Bei Tenant-Hosts wird `instanceId` aus dem zuvor aufgelösten Auth-Scope aus Host, Registry und Realm in den Session-User übernommen.
   - Ein fehlender `instanceId`-Claim blockiert den Tenant-Login nicht; ein widersprüchlicher Claim beendet den Callback fail-closed als Scope-Konflikt.
5. Session-Cookie wird mit expliziter Laufzeit aus `expiresAt` gesetzt; Redis-TTL wird technisch aus der Restlaufzeit plus Puffer abgeleitet
6. App ruft `/auth/me` fuer minimalen Auth-Kontext (`id`, `instanceId`, kanonische IAM-`roles`, technische `keycloakRoles`)
7. Falls UI Profildaten wie Name oder E-Mail braucht, laedt sie diese ueber dedizierte Profil-Endpunkte getrennt nach

Fehlerpfad:

- Fehlender/abgelaufener State -> Redirect mit Fehlerstatus
- Token-/Refresh-Fehler -> Session invalidiert oder unauthorized Antwort
- Profilfehler beruehren die Session-Hydration nicht; die App behaelt ihren minimalen Auth-State
- Host-/Realm-/Claim-Konflikte erzeugen keinen tenant-losen Fallback, sondern bleiben als Auth-Fehler sichtbar.

### Szenario 2b: Persönlicher MCP-Token an freigegebener IAM-Route

1. `GET` oder `POST /api/v1/iam/users` erreicht den bestehenden IAM-Handler mit einem Bearer-Token.
2. `@sva/auth-runtime` validiert zuerst Host und Tenant-Registry und löst danach den für diesen Host konfigurierten Realm-Issuer sowie die Studio-Audience auf, ohne ein Browser-Client-Secret zu laden.
3. Die JWT-Prüfung verlangt RS256, gültige Signatur und Laufzeit, den passenden Issuer und die Studio-Audience sowie `azp=sva-studio-mcp-personal`.
4. `sub` wird als Keycloak-Principal in den bestehenden IAM-Principal- und Effective-Role-Pfad übergeben. Der vorhandene Handler prüft unverändert Action, Tenant-Grenze, Account-Lifecycle und Mutationsschutz.
5. Ein erfolgreicher Bearer-Request verwendet keinen Cookie-Session-Fallback. Für ihn gilt kein Browser-CSRF-Nachweis; daraus entsteht kein Fresh-Reauth-Nachweis.

Fehlerpfad:

- Bearer-Tokens an nicht freigegebenen Routen oder mit falschem Realm, Client, Audience, Signatur oder Ablauf werden fail-closed abgewiesen, auch wenn ein gültiges Browser-Cookie mitgesendet wird.
- Eine nicht erreichbare JWKS-Quelle liefert `identity_provider_unavailable`; Tokens und Claims werden nicht protokolliert.

### Szenario 2c: Persönlicher MCP-Kontext und administrative Einzelaktionen

1. Der lokale Operator wählt eine vorkonfigurierte Plattform- oder Tenant-Identität explizit über `contextId`; die Konfiguration bindet Studio-Ursprung, Realm-Issuer und Client-ID.
2. `studio_personal_login` entdeckt den OIDC-Provider mit HTTPS, begrenzt Discovery-Endpunkte auf denselben Origin und bindet State, Nonce sowie PKCE-Verifier an diesen Loginversuch. Der Browser verwendet den festen Loopback-Callback `127.0.0.1:8765`; ein nicht verfügbarer Port lässt den Login fehlschlagen.
3. Nach erfolgreichem Callback werden Access- und optional Refresh-Token ausschließlich im Speicher des MCP-Prozesses gehalten. API-Aufrufe wählen denselben Kontext ausdrücklich erneut. Die Routen-Allowlist begrenzt die Einzelaktionen auf Accounts, Rollen, Gruppen, Organisationen, deren freigegebene Zuordnungen und tenantverwaltete Schnittstellen. Redirects werden abgewiesen und Service-Tokens werden nicht als Fallback verwendet. Der bestehende serverseitige Autorisierungs- und Schutzpfad bleibt maßgeblich.
4. Logout, Login-Fehler und Timeout entfernen den jeweiligen Kontextzustand. Logout und Prozessende widerrufen das Refresh-Token nach Möglichkeit; Fehlerausgaben enthalten weder Callback-URL noch Token.

Secrettragende Schnittstellenfelder werden vor dem HTTPS-Aufruf ausschließlich aus lokalen `secretRef`-Referenzen aufgelöst. Mainserver-Konfiguration und ausdrückliche Organisations-Provisionierung verwenden ihre bestehenden Browserverträge. Die konkrete Routen- und Übergabefolge steht in der [MCP-Betriebsanleitung](../operations/studio-instance-mcp-betrieb.md#persönliche-plattform--und-tenant-kontexte).

Eine technische Aktivierung gilt noch nicht als abgeschlossene Kundeneinrichtung: Auf den erfolgreichen persönlichen Provider-Zugriff folgen Ressourcen-Readbacks und gegebenenfalls Mainserver-Provisionierung. Die Kundenanlage mit `sendPasswordSetupEmail=false` liefert `not_requested`; erst danach wird die gesonderte Einladung ausgelöst. `sent`, Zustellung und erste Kundenanmeldung sind getrennte Nachweise.

### Szenario 2d: Root-Host-Instanzverwaltung

1. Admin öffnet `/admin/instances` auf dem Root-Host.
2. UI lädt `GET /iam/instances`.
3. Das Detail lädt zusaetzlich Preflight, Plan, Status und vorhandene Provisioning-Runs.
4. `Instanzdaten speichern` sendet CSRF-Header, Idempotency-Key und Reauth-Bestaetigung und schreibt nur Registry-Daten.
5. `Provisioning ausfuehren` oder `Reconcile` startet einen expliziten Run mit Realm-Modus `new` oder `existing`; der validierte `Idempotency-Key` wird zusammen mit Mutation und stabilem Payload-Fingerprint persistent dedupliziert.
6. `packages/auth-runtime` delegiert an die gemeinsame Provisioning-Fassade in `packages/instance-registry`.
7. Die Fassade provisioniert getrennt Login-Client (`authClientId`) und Tenant-Admin-Client (`tenantAdminClient.clientId`) inklusive separater Secret-Aufloesung.
8. Bei importierten bestehenden Realms ist ein fehlender Tenant-Admin-Bootstrap eine Preflight-Warnung, damit technische Reparaturen ausführbar bleiben. Die Fassade stellt die geschützte Rolle `system_admin` unabhängig vom Bootstrap mit der kanonischen Studio-`instanceId` sicher. Abschluss, Gesundheitsklassifikation und Folgeplan prüfen in diesem Fall die geschützte Realm-Rolle, aber keine nicht konfigurierte Admin-Identität. Eine Studio-verwaltete Legacy-Bindung an den Realm-Namen wird nur bei einwertigen Ownership-Markern und genau einer Registry-Instanz für diesen Realm migriert; fremde, mehrwertige, unvollständige oder konkurrierend angelegte Rollen beenden den Lauf mit einem Konflikt. Für neue Realms bleiben fehlende Bootstrap-Stammdaten ein Blocker.
9. Für `new` leitet der Server Realm, technische Client-IDs und Issuer aus Instanz-ID, Baseline und konfiguriertem Keycloak-Endpunkt ab. Nach der Realm-Anlage wendet der privilegierte Provisioner die nicht geheime Baseline an; das fehlende SMTP-Passwort bleibt als nicht blockierende, aber offene manuelle Nacharbeit sichtbar. `reset_tenant_admin` ist bis zum erfolgreichen Wechsel auf `existing` unzulässig.
10. Die Fassade persistiert Run, Schritte und Audit-Event und setzt erst danach den Registry-Modus auf `existing`. Scheitert der Lauf vorher, wird ausschließlich der im selben Lauf neu angelegte Realm kompensierend entfernt; ein Löschfehler bleibt als manuell zu bereinigender Fehler sichtbar. Bestehende Realms und fremd vorgefundene Realms werden nie durch diese Compensation gelöscht.

Fehlerpfad:

- Tenant-Host statt Root-Host -> `403 forbidden`.
- fehlende Re-Authentisierung -> `403 reauth_required`.
- blockierter Preflight oder Plan -> kein Keycloak-Mutationslauf.
- wiederholter Keycloak-Request mit identischem `Idempotency-Key` und identischer stabiler Payload -> kein zweiter Run; abweichende Payload im selben Scope -> `409 idempotency_key_reuse`.
- eine Änderung der Instanzkonfiguration während eines geplanten oder laufenden Keycloak-Provisionings -> `409 instance_configuration_change_blocked`; die Instanz bleibt bestehen und kann nach Abschluss des Laufs erneut geändert werden.
- ein ausgelassener Tenant-Admin-Bootstrap bei einer späteren Instanzänderung bewahrt die bereits verwalteten Bootstrap-Daten; dadurch bleibt die Herkunft eines von Studio verwalteten Tenant-Admins erhalten.
- fehlt nur der Tenant-Admin-Client, darf Reconcile gezielt `provision_admin_client` nachziehen, ohne den Login-Pfad zu veraendern.

### Szenario 2d: Datensatzautorisierung mit Rollen-Scope

1. Ein Benutzer ruft eine datensatzbezogene Lese- oder Mutationsroute auf, deren Permission als scope-faehig modelliert ist.
2. `packages/auth-runtime` laedt die effektiven Rollen-Permissions inklusive `accessScope` aus dem Snapshot- oder Recompute-Pfad.
3. Die Fachroute baut einen kanonischen `AuthorizeRequest` mit `actorAccountId` im Kontext sowie `createdByAccountId` und optional `organizationId` am Resource-Objekt; `organizationId` bleibt dabei ein expliziter Fachkontext und kein blanket Scope für instanzweite Rechte.
4. Die Authorization-Engine wertet zuerst den Assignment-Scope aus und kombiniert ihn danach mit den bestehenden RBAC-/ABAC-Regeln.
5. Bei `all` bleibt die bisherige Freigabe unveraendert.
6. Bei `own` wird der Zugriff nur freigegeben, wenn `createdByAccountId` dem aktuellen Actor entspricht.
7. Bei `organization` wird der Zugriff freigegeben, wenn der Actor den Datensatz selbst erstellt hat oder der Datensatz zur aktiven Session-Organisation gehoert.
8. Die Rollen-UI schreibt denselben Scope als `permissionAssignments[]`, und die Nutzeransicht zeigt den wirksamen Scope read-only im Permission-Trace.
9. Für instanzweite Rechte wie `media.*`, `waste-management.*`, `app.read` oder `cockpit.read` bleibt die Entscheidung auch bei aktivem Organisationskontext instanzweit; der Permission-Trace zeigt dies über `runtimeScope = instance` statt über eine künstliche Organisationsbindung.

Fehlerpfad:

- Fehlen fuer einen scope-faehigen Datensatz die kanonischen Resource-Attribute, entscheidet die Engine fail-closed.
- Nicht scope-faehige Permissions duerfen keinen Assignment-Scope tragen; Mutationen werden serverseitig validiert und bei Verstoessen abgewiesen.
- Ein Organisationswechsel in der Session veraendert nur Entscheidungen fuer `organization`, nicht fuer `all` oder `own`.

### Szenario 2a: Silent Session-Recovery nach `401`

1. `AuthProvider` ruft `/auth/me` auf und erhält `401`.
2. Das Frontend startet genau einen stillen Recovery-Versuch über `/auth/login?silent=1` in einem versteckten iframe.
3. `loginHandler()` setzt `prompt=none` und verwendet weiterhin `state`, `nonce` und PKCE.
4. `callbackHandler()` antwortet im Silent-Fall mit einer iframe-sicheren HTML-Response statt mit einem normalen Redirect.
5. Bei Erfolg lädt das Frontend `/auth/me` erneut und übernimmt den aktualisierten Sessionzustand.
6. Bei Fehlschlag bleibt der Benutzer ausgeloggt und muss aktiv den regulären Login starten.

Fehlerpfad:

- Browser-/IdP-Cookies verhindern Silent SSO -> Recovery endet ohne Schleife im ausgeloggten Zustand.
- Ein expliziter Logout blockiert den automatischen Silent-Recovery-Pfad zeitlich begrenzt.

Vor der von `/auth/me` gemeldeten Session-Gültigkeitsgrenze startet `AuthProvider` denselben stillen SSO-Pfad und liest danach `/auth/me` erneut. Bleibt die Gültigkeitsgrenze unverändert, ist vor Ablauf höchstens ein weiterer Versuch zulässig. Der `401`-Pfad bleibt davon unabhängig.

### Szenario 2d: IAM-Diagnosepfad von Tenant-Host bis UI

1. Ein Request trifft auf Tenant-Host oder Root-Host ein.
2. Hostvalidierung und Registry-Auflösung entscheiden, ob der Request fail-closed abgewiesen oder weiterverarbeitet wird.
3. Auth- und Session-Schicht prüfen Cookie, Session-Store, Session-Hydration und optional Token-Refresh.
4. IAM-nahe Handler klassifizieren Actor-, Membership-, Keycloak-, DB- oder Schema-Probleme und erzeugen allowlist-basierte Details.
5. Browserpfade lesen Fehlercode, `requestId` und freigegebene Detailfelder.
6. UI und Betrieb sollen daraus künftig denselben Diagnosekern ableiten, auch wenn die konkrete Formulierung kontextabhängig bleibt.

Fehlerpfad:

- Recovery-Pfade wie Silent-Recovery, Session-Hydration oder Host-Fallbacks können Symptome kurzfristig überdecken; der degradierte Zustand muss daher für Diagnose und Folgeentscheidungen erhalten bleiben.
- Runtime-IAM-Fehler und Instanz-/Provisioning-Drift dürfen nicht in getrennten Diagnosewelten landen.

### Szenario 2e: Deterministischer User-Sync und Rollen-Reconcile

1. Ein Administrator startet in `/admin/users` den Keycloak-User-Sync oder in `/admin/roles` den Rollen-Reconcile.
2. Der Server unterscheidet Root-Host-Platform-Scope und Tenant-Instance-Scope. Im Platform-Scope nutzt er den Plattform-Realm ohne `instanceId`; im Tenant-Scope lädt er den Instanzkontext und prüft vor jeder tenantlokalen Admin-Mutation blockerrelevanten Drift aus Registry, Preflight und Provisioning-Plan.
3. Beim Keycloak-User-Sync ist der aktive Tenant-Realm die führende Benutzergrenze; fehlende `instanceId`-Attribute blockieren den Import nicht.
4. Liegt ein Blocker vor, endet der Lauf sofort fail-closed mit technischem Fehlervertrag inklusive `classification`, `requestId` und freigegebenen Safe-Details.
5. Ohne Blocker führt `packages/iam-admin` den Sync oder Reconcile deterministisch aus. Der Rollen-Reconcile repariert nur technische Sonderrollen; nicht-technische Keycloak-Rollen werden als Legacy-/Drift-Diagnose oder fachlicher Restzustand `manual_review` berichtet.
6. Die Handler antworten immer mit genau einem Abschlusszustand `success`, `partial_failure`, `blocked` oder `failed` sowie aggregierten Zählwerten.
7. Read-Pfade für Profil, User-Liste und Rollenansicht laden anschließend denselben kanonischen Projektionskern nach, damit UI und Fachzustand übereinstimmen.

Fehlerpfad:

- fehlender Tenant-Admin-Client, Secret-Drift oder blockierter Provisioning-Plan verhindern den Start des Laufs vollständig.
- tenantlokale Reconcile-Läufe verwenden keinen Plattform-Fallback; ein versehentlich funktionsfähiger globaler Admin-Pfad gilt nicht als zulässige Kompensation.
- `IDP_FORBIDDEN` und `IDP_UNAVAILABLE` bleiben als technische oder Berechtigungsfehler sichtbar und werden nicht als `manual_review` kaschiert.
- einzelne fachlich mehrdeutige Fälle können in `manual_review` enden, ohne dass der Gesamt-Request hängen bleibt.

### Szenario 2g: Tenant-IAM-Detailansicht mit expliziter Access-Probe

1. Ein Root-Host-Administrator öffnet `/admin/instances/$instanceId`.
2. Die Detailseite lädt `GET /api/v1/iam/instances/:instanceId` und erhält neben Registry- und Keycloak-Strukturdaten auch `tenantIamStatus`.
3. `packages/instance-registry` aggregiert `configuration` aus Registry-/Provisioning-Evidenz, `reconcile` aus Rollen- und Activity-Log-Signalen und `access` aus der letzten bekannten Access-Probe.
4. Die UI rendert diese Achsen getrennt und leitet `overall` strikt aus `blocked` vor `degraded` vor `unknown` vor `ready` ab.
5. Startet der Operator die Aktion `Tenant-IAM-Zugriff prüfen`, sendet die UI `POST /api/v1/iam/instances/:instanceId/tenant-iam/access-probe`.
6. `packages/auth-runtime` löst dafür ausschließlich `resolveIdentityProviderForInstance(..., { executionMode: 'tenant_admin' })` auf und führt eine read-only-`listRoles()`-Probe gegen den tenantlokalen Admin-Client aus.
7. Das Ergebnis wird als Audit-Evidenz persistiert, danach neu aggregiert und unmittelbar als aktualisierter `tenantIamStatus` an die Detailseite zurückgegeben.

Fehlerpfad:

- existiert kein tenantlokaler Admin-Client oder fehlt das Secret, endet die Probe fail-closed mit einem geblockten oder degradierten Access-Befund statt mit einem Plattform-Fallback.
- `IDP_FORBIDDEN` bleibt als Berechtigungsfehler sichtbar; temporäre Erreichbarkeitsstörungen werden als `IDP_UNAVAILABLE` eingeordnet.
- ohne bisherige Probe-Evidenz bleibt `access` explizit `unknown`; die Detailseite erzeugt daraus keinen künstlichen Erfolgszustand.

### Szenario 2i: Tenant-IAM-Client ist für die Access-Probe nicht eindeutig sichtbar

1. Der Root-Operator startet die explizite Tenant-IAM-Rechteprobe.
2. Rollen- und Benutzerreads laufen mit der Tenant-IAM-Serviceidentität des
   Ziel-Tenants.
3. Die Probe sucht den in der Registry referenzierten Login-Client read-only.
4. Liefert Keycloak kein Clientobjekt, ohne dass daraus eine eindeutige
   Existenzaussage möglich ist, entsteht
   `AUTH_CLIENT_VISIBILITY_UNCONFIRMED` mit Status `unknown`.
5. Die Strukturachse bleibt davon unabhängig und verwendet den letzten
   Provisioning-Snapshot.
6. Beim expliziten Provisioning-Abgleich wird zuerst `view-clients` ergänzt und
   danach ein vorhandenes `manage-clients` entzogen.

Fehlerpfad:

- Ein Keycloak-`403` bleibt `IDP_FORBIDDEN`; ein Transportfehler bleibt
  `IDP_UNAVAILABLE`.
- Die Probe führt keine Client-, Rollen-, Benutzer- oder Secret-Mutation aus.
- Fehlende Tenant-IAM-Credentials werden nicht durch Provisioner-Credentials
  ersetzt.
- Keycloak-Provisioning-Läufe werden pro Instanz mit derselben transaktionalen
  Advisory-Sperre wie Registry-Updates serialisiert; bereits Auswahl und
  Statuswechsel des Claims erfolgen unter dieser Sperre. Die Fleet-Auswahl
  überspringt dabei gesperrte Instanzen und wählt den ältesten erfolgreich
  gesperrten Lauf, sodass unabhängige Mandanten weiterlaufen. Die Prüfung auf eine
  eindeutige Realm-Zuordnung liest installationsweit außerhalb des Tenant-RLS-Scope.
  Ein länger als 15 Minuten verwaister `running`-Claim wird nur dann als
  fehlgeschlagen markiert, wenn die Instanzsperre nachweislich nicht mehr von
  einem Worker gehalten wird. Lokale Worker beenden vor ihrem Startup-Cutoff
  liegende `planned`-Runs ebenfalls nur unter der jeweiligen Instanzsperre.
  Der Queue-Schritt enthält außerdem den von der App validierten und versionierten Plugin-OIDC-Snapshot.
  Der Worker liest unversionierte Bestandsaufträge als früheren Vertrag ohne
  Plugin-OIDC-Anforderungen, lehnt unvollständige versionierte Aufträge ab und reicht
  vorhandene Anforderungen unverändert durch Preflight, Plan, Keycloak-Ausführung und
  finalen Status-Fingerprint.
  Operativer Secret-Repair und Fleet-Backfills lesen den aktuellen Datensatz
  nach Sperrerwerb erneut; inzwischen inaktive oder bereits reparierte
  Instanzen werden übersprungen.

### Szenario 2h: Fail-closed Modulaktivierung zur Laufzeit

1. Ein Instanzbenutzer ruft `/auth/me` auf.
2. `packages/auth-runtime` lädt effektive Permissions und die kanonische Liste `assignedModules` aus der Registry.
3. Die Client-Shell speichert diese Modulliste im Session-Kontext.
4. Beim Aufruf einer Plugin-Route prüft `@sva/routing` zuerst den deklarativen Guard und danach die Modulzuweisung.
5. Die Sidebar blendet Plugin-Navigation aus, wenn das Modul der aktiven Instanz nicht zugewiesen ist. Im Standardprofil zeigt die Inhaltsgruppe analog nur registrierte Typ-Unterpunkte, deren Modul zugewiesen und deren vollständig qualifizierte Read-Action wirksam ist; alle Unterpunkte verwenden `/admin/content` mit dem typisierten `type`-Search-Parameter. Das Profil `kassel-dialog` blendet die gesamte Inhaltsgruppe unabhängig von Datentypen und Rechten aus.
6. Der externe Cockpit-Link verlangt die optionale Modulzuweisung sowie `cockpit.read` und `experimental.read`. Das Profil `kassel-dialog` unterdrückt den Cockpit-Link sowie `Schnittstellen` und `Module`. Die kommunale Menügruppe „App“ erscheint bei aktiver App-Zuweisung und mindestens einem zugänglichen Katalogeintrag. Ohne sichtbare Einträge entfällt der Abschnitt „Anwendungen“.
7. Bei Modulzuweisung oder Entzug rekonstruiert `packages/instance-registry` die IAM-Basis und invalidiert betroffene Registry-Caches.

Fehlerpfad:

- fällt der Modul-Lookup im Session-Pfad aus, wird `assignedModules` fail-closed als leer behandelt.
- fehlt die Zuweisung, blockiert das Routing die Plugin-Route vor dem Rendern.

### Szenario 2i: Plugin-Fachzugriff folgt valider Tenant-Readiness

1. Ein aktives Plugin mit Tenant-Lifecycle schreibt seine generationsgebundene Readiness-Evidenz über den hostgeführten Lifecycle-Job.
2. Der Host validiert die Evidenz gegen die deklarierte Checkliste. Fehlende oder strukturell ungültige Evidenz, `pending`, `blocked` und `accessState = suspended` geben keinen Fachzugriff frei; valide `ready`- und `degraded`-Zustände sind zugelassen.
3. `/auth/me` filtert lifecycle-verwaltete, nicht freigegebene Plugins aus der effektiven `assignedModules`-Liste. Routing und Sidebar verwenden dadurch weiterhin den bestehenden zentralen Modul- und Action-Vertrag.
4. `POST /api/v1/plugin-operations/jobs` und dedizierte Plugin-Serverrouten prüfen dieselbe Hostentscheidung vor Fachzugriff, Idempotenzreservierung, Jobanlage und Queueing. Unmittelbar vor der Handler-Ausführung prüft auch der Worker den aktuellen Tenant-Lifecycle-Zugriff erneut, damit ein nach dem Queueing blockiertes oder suspendiertes Plugin keinen Fachjob mehr ausführt. Deklarierte Lifecycle-Jobtypen sind am generischen Endpunkt unzulässig und können nur über den Lifecycle-Orchestrator gestartet werden; dieser Reparaturpfad bleibt auch bei blockiertem Fachzugriff erreichbar, prüft vor der Ausführung aber weiterhin die effektive Plugin-Aktivierung.
   Dedizierte Plugin-Serverrouten werden aus dem Manifest-`server`-Entry geladen.
   Der Dispatcher verlangt vollständige Handler-Abdeckung, gleicht Pfad und
   Methode exakt ab und übergibt erst nach der hostseitigen Scope- und
   Rechteprüfung einen hosterzeugten Execution-Context. Interne Module prüfen
   Routenabdeckung und Pfadparameter sowie die allgemeine und domainspezifische
   Tenant-Autorisierung; der bestehende Dispatcher-Importvertrag bleibt der
   Eintrittspunkt für die Service- und Benutzerpfade.
5. Der Readiness-Aggregatstatus wird aus den aktuell deklarierten Checks und der aktuellen `required`-Kennzeichnung neu berechnet; gespeicherte Evidenz kann eine nachträglich verschärfte Check-Deklaration nicht freigeben.
6. Tenant-Modulvoraussetzungen werden aus den direkten Anforderungen des Plugin-Beitrags aufgelöst. Assign und Bootstrap prüfen alle Zielbeiträge und widersprüchliche Required-Aktivierungen vor dem ersten Write; fehlende Module werden mit derselben Aktivierungs- und IAM-Reconcile-Transaktion ergänzt. Revoke bleibt gesperrt, solange ein zugewiesenes Modul das Ziel voraussetzt.
7. Plugins ohne Tenant-Lifecycle bleiben rückwärtskompatibel; ihre bestehende Modul- und Action-Autorisierung wird nicht umgedeutet.
8. Waste bildet `provision`, `reconcile` und `reactivate` auf denselben bestehenden Tenant-Datenbank-Provisioner ab. Vor dessen Claim bereitet der Adapter den bestehenden Waste-Provisionierungsdatensatz idempotent vor; `suspend` deaktiviert diesen Datensatz über die plugin-spezifische Fassade, ohne Tenant-Daten zu löschen. Ein separater `readiness`-Job liest nur den Datensatz und das instanzgebundene verwaltete Interface.
9. Waste meldet die beiden Pflichtprüfungen `waste-management.tenant-provisioning` und `waste-management.tenant-database-interface`. Eine fehlende, unvollständige oder fremd besessene Evidenz ist `blocked`; `reconcile` bleibt die deklarierte Reparaturaktion.

Fehlerfälle:

- Bei blockierter oder suspendierter Readiness antwortet der normale Plugin-Jobstart mit `409 plugin_tenant_access_blocked` und erzeugt weder Idempotenz- noch Jobzustand.
- Fällt die Readiness-Auflösung im Sessionpfad aus, bleibt der Modulzugriff fail-closed.
- Reparatur- und Readiness-Läufe umgehen das Gate nicht frei, sondern laufen ausschließlich generationsgebunden über den Host-Orchestrator.
- direkte API-Aufrufe bleiben zusätzlich durch fehlende modulbezogene Permissions abgesichert.
- Permission-Definitionen und manuelle Rollenbelegungen eines deaktivierten
  Moduls bleiben für eine spätere Reaktivierung erhalten, werden aber über
  `iam.instance_modules.effective_active` aus der effektiven Permission-Menge
  gefiltert.

### Szenario 2f: IAM-User- und Rollenverwaltung mit technischem Keycloak-Schnitt

1. `/admin/users` verbindet Keycloak-Identität mit der IAM-DB-Projektion; `/admin/roles` zeigt standardmäßig tenantlokale Fachrollen aus der IAM-Datenbank und schaltet für externe Rollen oder Built-ins auf den getrennten Keycloak-Katalog um.
2. Im Platform-Scope wird nur der Platform-Admin-Keycloak-Client verwendet.
3. Im Tenant-Scope wird nur der Tenant-Admin-Keycloak-Client der Instanz verwendet; fehlt dieser, endet der Request mit `tenant_admin_client_not_configured`.
4. Tenant-Userlisten lesen den vollständigen Realm-Ausschnitt aus Keycloak und verbinden ihn anschließend mit Studio-Read-Models.
5. Keycloak-Rollen ohne technische Sonderrollenbedeutung bleiben als `keycloakRoles`, `unmapped` oder `manual_review` sichtbar, begründen aber keine fachliche Tenant-Autorisierung.
6. Mutierende Rollenaktionen für normale Tenant-Rollen schreiben DB-only und erzeugen Audit-Events. Keycloak-Mutationen bleiben auf technische Sonderrollen, Identität und Credential-nahe Operationen begrenzt.
7. Read-only- oder blockierte Objekte werden in der UI mit Diagnosecode angezeigt und serverseitig erneut vor der Mutation geprüft.

Fehlerpfad:

- Keycloak `403` wird als `IDP_FORBIDDEN` beziehungsweise `idp_forbidden` eingeordnet.
- föderierte oder profilrichtliniengeschützte Felder werden als `read_only_federated_field` sichtbar und nicht überschrieben.
- verbotene technische Rollenzuordnungen werden als `forbidden_role_mapping` sichtbar.
- Built-in- und Legacy-Keycloak-Rollen bleiben technische Diagnoseobjekte und dürfen nicht als tenantlokale Fachrollen materialisiert werden.

### Szenario 2b: Forced Reauth für einen Benutzer

1. Ein interner Serverpfad ruft `forceReauthUser({ userId, mode, reason })` auf.
2. Der Auth-Server erhöht `minimumSessionVersion`, setzt `forcedReauthAt` und invalidiert bekannte Studio-Sessions des Benutzers.
3. Bei `app_and_idp` beendet der Keycloak-Admin-Client zusätzlich aktive IdP-Sessions des Benutzers.
4. Nachfolgende Requests mit älteren Sessions schlagen bei der Session-Auflösung fehl.
5. Das Frontend erhält dadurch spätestens beim nächsten `/auth/me` oder geschützten Request einen unauthentifizierten Zustand.

Fehlerpfad:

- Bei `app_only` kann eine vorhandene Keycloak-Session einen nachfolgenden interaktiven Login ohne Passwort erlauben.
- Bei `app_and_idp` ist eine echte Re-Authentifizierung erforderlich.

### Szenario 3: Logging/Observability bei Server-Requests

1. Der Server-Entry validiert eine eingehende Request-ID oder erzeugt eine lokale diagnostische Request-ID, bevor ein Sonder-, Auth-, Mainserver- oder regulärer Dispatcher läuft.
2. Eine Trace-ID wird nur aus einem gültigen eingehenden oder aktiven Trace-Kontext übernommen; ohne echten Trace-Kontext bleibt sie leer.
3. Der Request- und Workspace-Kontext wird über `AsyncLocalStorage` injiziert. Verschachtelte Grenzen bewahren die bereits erzeugte Korrelation.
4. Server-Code loggt über `createSdkLogger(...)` aus `@sva/server-runtime`; Redaction und sichere Feldverträge gelten unabhängig vom aktiven Transport.
5. In Development kann `SVA_SERVER_LOG_LEVEL=debug` den zentralen Schwellwert explizit öffnen. Production bleibt bei mindestens `info`.
6. Der aktive Transport exportiert die strukturierten Logs. Request-, Trace-, Job- und Execution-IDs bleiben Body-Felder und werden nicht zu frei skalierenden Labels.
7. Unabhängige Worker- und Bootstrap-Arbeit wird explizit vom HTTP-Kontext gelöst und verwendet ihre Job- oder Execution-Korrelation.

Fehlerpfad:

- Development ohne OTEL-Readiness: Console-Logs bleiben aktiv, die App bleibt lauffähig
- Production ohne OTEL-Readiness: der Start gilt als Fehlerzustand und wird fail-closed behandelt

### Szenario 3a: Auth-Route beendet eine Fehlerkette

1. Innere Auth-Konfigurations-, OIDC- und Provider-Schichten klassifizieren den Fehler und propagieren ihn ohne eigenes kanonisches Endereignis.
2. Die äußere Auth-Routengrenze schreibt genau ein strukturiertes Ergebnis mit Request-ID, optionaler echter Trace-ID, sicherem Pfad, stabilem Fehlercode, Status und Retry-Klasse.
3. Vollständige URLs, Query-Strings und freie Provider-Fehlerbeschreibungen werden nicht protokolliert.
4. Die Response wird über `toJsonErrorResponse()` mit stabilem Fehlervertrag und `X-Request-Id` zurückgegeben.

Fehlerpfad:

- Fehlt eine gültige eingehende Request-ID, wird eine lokale ID erzeugt. Eine Trace-ID darf weiterhin fehlen.
- Schlägt der Logger selbst fehl, schreibt die Routing-Schicht einen sanitisierten Minimal-Eintrag auf `stderr`.

### Szenario 3c: Studio-API-Fehler bis zur Browserreferenz

1. Der App-Dispatcher führt einen geschützten API-Request aus. Auch eine frühe Fehler-Response wird durch den finalen API-Pfad geführt; eine abgefangene Dispatch-Exception wird als generische JSON-500-Response abgebildet.
2. Die finale Response erhält eine `X-Request-Id`. Bei einem Fehler schreibt der Server genau ein strukturiertes `studio.request.failed`-Ereignis mit derselben ID, sicherer Route-Vorlage, Status, Fehlercode und Prüfphase.
3. Der Plugin-SDK-Client übernimmt den Response-Header als nicht-enumerable Fehler-Metadatum. News und Events zeigen die Referenz in ihrem Save-Fehlerzustand und bieten die lokalisierte Kopieraktion an.
4. Für einen Browserfehler ohne bereits korrelierte API-Response kann der Client höchstens zehn flüchtige Meldungen senden. Der Monitoring-Handler bindet sie an die authentifizierte Session, validiert CSRF und Payload, begrenzt Rate und Duplikate und meldet Annahme oder Verwerfen.

Fehlerpfad:

- Ein bereits durch Request-ID korrelierter API-Fehler löst keine zweite Clientmeldung aus.
- Offline-, Auth- oder Telemetriefehler bleiben vom Fachrequest unabhängig; es gibt keine persistente Browserqueue. Ein Annahme-ACK bestätigt keine Loki-Zustellung.
- Es werden weder freie Fehlermeldungen noch Stack, Pfad oder Nutzdaten an den Browsermelde-Endpunkt gesendet.

### Szenario 3b: Prod-naher Studio-Deploy mit Drift-Gates

1. GitHub Actions `Promote` bindet Zielumgebung, Image-Digest und `change_head` aneinander und ersetzt die deklarierte Git-Basis für Risikoprüfungen durch die OCI-Revision des tatsächlich live konfigurierten App-Images.
2. Der Workflow liest den Live-Stack und vergleicht Soll-/Ist-Drift für `app`.
3. Bei Migration oder Bootstrap fordert er für Staging oder Production vor jeder Datenmutation ein umgebungsgebundenes Backup an und verifiziert das Dump-Objekt unabhängig.
4. Für Production muss derselbe Digest zuvor einen abgeschlossenen mutierenden Staging-Pfad bestanden haben.
5. Erst danach folgen Migration, Bootstrap, Postconditions und der Live-Rollout.
6. Ein eigenes Swarm-Gate bestätigt zuerst terminale Service-Updates und alle gewünschten Replicas; erst danach bestätigen Runtime-Smoke, aktive Tenant-Logins und Live-Digest den Zustand aus Sicht der laufenden App.

Fehlerpfad:

- Weicht der Root-/Tenant-/OIDC-Vertrag ab, blockiert der Rollout vor jeder Live-Mutation.
- Ist `/health/ready` aus Sicht von `APP_DB_USER` nicht stabil, gilt der Stack auch bei gruener Superuser-Sicht als nicht freigegeben.
- Manueller Incident-Recovery ueber Portainer oder Quantum bleibt temporär; abgeschlossen ist der Fall erst nach Reconcile gegen den kanonischen Promote-Vertrag und erneut grüner Verifikation.

### Szenario 4: Initialer Shell-Ladezustand mit Skeleton UI

1. Root-Shell rendert initial in einem kurzen Loading-Zustand
2. `Header` zeigt Skeleton für Auth-Aktion in der Kopfzeile
3. `Sidebar` zeigt Skeleton-Navigation
4. `AppShell` zeigt Skeleton-Platzhalter im Contentbereich
5. Nach Abschluss des initialen Zustands wird auf regulären Inhalt gewechselt

Fehlerpfad:

- Falls Route-/Inhaltsdaten verzögert verfügbar sind, bleibt die Shell strukturell stabil (kein Layout-Springen), bis regulärer Inhalt rendert.

### Szenario 5: IAM Authorize mit ABAC, Hierarchie und Snapshot-Cache

1. Client ruft `POST /iam/authorize` mit `instanceId`, `action`, `resource` und optionalem ABAC-Kontext auf; `GET /iam/me/permissions` nutzt denselben Snapshot-Pfad optional mit `organizationId`, `geoUnitId` und `geoHierarchy`, wobei `organizationId` nur für scope-sensitive Rechte fachlich wirksam wird.
2. Server erzwingt Instanzgrenze und wertet Hard-Deny-Regeln zuerst aus.
3. Permission-Snapshot wird zuerst im lokalen L1-Cache und danach in Redis über User-/Instanz-/Org-/Geo-Kontext gesucht.
4. Bei Cache-Hit wertet die Engine die Entscheidung in fester Reihenfolge aus: RBAC-Basis, danach ABAC-Regeln und Hierarchie-Restriktionen; instanzweite Rechte behalten dabei ihre instanzweite Semantik und erhalten keine künstliche `organizationId`-Projektion.
5. Bei Miss, Stale oder Integritätsfehler erfolgt Recompute aus Postgres als fachlicher Quelle; ein erfolgreicher Recompute schreibt zuerst Redis und danach den L1-Cache.
6. Bei Redis- oder Recompute-Fehler im sicherheitskritischen Pfad greift Fail-Closed mit HTTP `503` und Fehlercode `database_unavailable`.

Die Runtime lädt effektive Permissions über `packages/auth-runtime/src/iam-authorization/permission-store.ts`. Die eigentliche Entscheidung wird anschließend synchron über `@sva/iam-core` ausgeführt. Der Package-Cut darf den Cache-Hit-Pfad nicht um zusätzliche Redis- oder Datenbankzugriffe erweitern.

Fehlerpfad:

- Eventverlust bei Invalidation: TTL begrenzt die Stale-Dauer; ein stale Snapshot darf bei technischem Fehler nicht fachlich weiterverwendet werden.
- DB-Ausfall ohne nutzbaren Snapshot: `503 database_unavailable`.

### Szenario 5a: GUI-gestuetzter Authorize-Performance-Lauf im Monitoring

1. `system_admin` oeffnet `/monitoring`; die UI liest optional das letzte bekannte Ergebnis ueber `GET /api/v1/iam/authorize-performance`.
2. Startet der Operator den Lauf, sendet die UI `POST /api/v1/iam/authorize-performance` mit `action`, `resourceType` sowie optional `resourceId` und `organizationId`.
3. `@sva/auth-runtime` validiert Session, CSRF-Header und Admin-Recht, erzeugt daraus einen sessiongebundenen Benchmark-Run und misst die Dauer im Serverprozess.
4. Fuer `cache-hit`, `cache-miss` und `recompute` baut der Lauf echte `POST /iam/authorize`-Payloads gegen denselben Runtime-Pfad; Browser-Rendering und Netzwerklatenz des Clients gehen nicht in die Messung ein.
5. Der gemessene Runtime-Pfad nutzt fuer wiederholte Requests derselben Session kurzlebige In-Process-Caches fuer Session-Resolution und Account-Lifecycle-Pruefung (`TTL 500 ms`), damit der Benchmark denselben produktiven Hot-Path wie die reale UI-Interaktion abbildet.
6. Im Szenario `recompute` invalidiert der Lauf nur den Permission-Snapshot des aktuellen Actors im aktuellen Instanzkontext und erzwingt danach den Neuaufbau aus Postgres.
7. Das Ergebnis wird als gemeinsamer Vertrag fuer UI und Nachweis aufbereitet, im Prozess als letztes Ergebnis gehalten und zusaetzlich als JSON- und Markdown-Bericht unter `docs/reports/` persistiert.
8. Die UI zeigt Samples, `p50`, `p95`, `p99`, Cache-Status, Bewertung und Report-Referenzen an; fuer historische Joblaeufe bleibt der bestehende Link nach `/monitoring/jobs` erhalten.

Fehlerpfad:

- Fehlende Admin-Berechtigung: `403 forbidden`.
- Ungueltige oder unvollstaendige Benchmark-Parameter: `400 invalid_request`.
- Recompute oder Authorize-Pfad koennen keinen sicheren Lauf liefern: `503 database_unavailable`.

### Szenario 6: IAM Governance-Workflow mit Approval, Delegation und Impersonation

1. Client ruft `POST /iam/governance/workflows` mit `operation`, `instanceId` und `payload` auf.
2. Server validiert Instanzscope, Ticketstatus und Vier-Augen-Regeln.
3. Workflow-Status wird in Governance-Tabellen persistiert (Request, Delegation, Impersonation, Legal-Text-Akzeptanz).
4. Sicherheitsrelevante Schritte erzeugen Dual-Write-Audit-Events (`iam.activity_logs` + SDK-Logger/OTEL).
5. Bei Acting-As-Zugriff prüft `POST /iam/authorize` aktive, nicht abgelaufene Impersonation.
6. Compliance-Nachweis wird über `GET /iam/governance/compliance/export` in CSV/JSON/SIEM exportiert.

Fehlerpfad:

- Ticket fehlt oder ist ungültig: Denial mit Governance-Reason-Code.
- Self-Approval: Aktion wird fail-closed abgewiesen.
- Impersonation abgelaufen: Session wird als `expired` markiert, Acting-As wird verweigert.

### Szenario 6a: Root-Host-Login und Plattform-Audit

1. Request trifft auf dem Root-Host ein und wird als `scope_kind=platform` klassifiziert.
2. Der Auth-Resolver lädt den Plattform-Auth-Kontext ohne Tenant-Fallback-Instanz.
3. Login, Logout und Silent-Reauth emittieren operative Logs mit `workspace_id=platform`, `reason_code`, `request_id` und `trace_id`.
4. DB-Audit wird in `iam.platform_activity_logs` persistiert.
5. Optionale Audit-Fehler bleiben non-blocking; die Auth-Antwort wird nur bei fachlichem Scope- oder Provider-Fehler fail-closed.

### Szenario 7: Cache-Invalidierung nach Rollen-/Policy-Änderung

1. Änderung an Rollen, Permission-Zuordnung oder Policy wird in Postgres persistiert.
2. Writer emittiert ein Invalidation-Ereignis über `NOTIFY` mit `eventId`, `instanceId` und betroffenem Scope.
3. Der Autorisierungspfad prüft zuerst den lokalen L1-Snapshot und danach Redis als Shared-Read-Path.
4. Cache-Worker in `packages/auth-runtime` empfängt das Event, dedupliziert per `eventId` und invalidiert passende Redis-Snapshots gezielt per `keycloakSubject` oder instanzweit.
5. Nachfolgende `POST /iam/authorize`-Aufrufe erzwingen Recompute für invalidierte Einträge und schreiben zuerst Redis, danach den L1-Cache.
6. Invalidation, Recompute, Cold-Start und Degraded-State werden mit `request_id`/`trace_id` strukturiert geloggt.

Fehlerpfad:

- Event kommt verspätet oder gar nicht an: TTL begrenzt die Stale-Dauer, ein stale Snapshot darf nach Recompute-Fehler aber nicht fachlich weiterverwendet werden.
- Redis-Lookup, Snapshot-Write oder Recompute schlagen fehl: der Entscheidungspfad bleibt fail-closed mit HTTP 503.
- Invalidation schlägt fehl: `cache_invalidate_failed` wird geloggt; der Readiness-Status kann auf `degraded` oder `failed` kippen.

Referenzen:

- `apps/sva-studio-react/src/router.tsx`
- `apps/sva-studio-react/src/routes/__root.tsx`
- `packages/auth-runtime/src/runtime-routes.ts`
- `packages/iam-core/src/index.ts`
- `packages/iam-admin/src/index.ts`
- `packages/iam-governance/src/index.ts`
- `packages/server-runtime/src/index.ts`
- `packages/monitoring-client/src/otel.server.ts`
- `docs/architecture/iam-service-architektur.md`

### Szenario 8: Login -> JIT-Provisioning -> Profilpflege

1. User meldet sich über `/auth/login` und `/auth/callback` an.
2. `handleCallback()` erstellt Session und triggert `jitProvisionAccount(...)`.
3. Account wird per `INSERT ... ON CONFLICT (keycloak_subject, instance_id)` idempotent angelegt/aktualisiert.
4. Erstanlage wird als `user.jit_provisioned` auditierbar protokolliert.
5. User oeffnet `/account`, Profil wird ueber `GET /api/v1/iam/users/me/profile` geladen.
6. Tenantlokale Profilaenderungen werden ueber `PATCH /api/v1/iam/users/me/profile` gespeichert.
7. Passwort- und E-Mail-Wechsel laufen davon getrennt ueber `/auth/account-action` und Keycloak-AIA; `/account` zeigt nach Rueckkehr nur die Statusmeldung an.

Fehlerpfad:

- JIT-Fehler blockiert den Login nicht, wird aber strukturiert geloggt.
- Profil-Update ohne gueltigen CSRF-Header wird serverseitig abgewiesen.
- Session und Autorisierung bleiben auch bei temporaer nicht verfuegbaren Profildaten stabil, da Name/E-Mail nicht Teil des Session-Kerns sind.

### Szenario 9: Admin-Flow User- und Rollenverwaltung

1. `system_admin` oder ein anderer tenantlokal berechtigter Admin öffnet `/admin/users`.
2. Liste wird paginiert über `GET /api/v1/iam/users` geladen. Suche und Filter bleiben während laufender Anfragen bedienbar; überholen sich Anfragen, bestimmt ausschließlich die zuletzt gestartete Anfrage Ergebnisse, Fehler und Ladezustand. Nachladen nach Mutationen oder Keycloak-Sync verwendet stets die zu diesem Zeitpunkt aktuellen Filter.
3. Bearbeitung erfolgt in `/admin/users/$userId` per Tabs und `PATCH /api/v1/iam/users/$userId`.
4. Von der Detailansicht aus können Admins zusätzlich Passwort-Einladungen erneut auslösen und Mainserver-Credentials über `POST /api/v1/iam/users/$userId/reprovision-mainserver` neu provisionieren.
5. Die Benutzerliste leitet den technischen Mainserver-Credential-Status aus den Attributen der bereits geladenen Keycloak-Benutzerprojektion ab. Fehlende Application-ID, fehlendes Secret und vollständig fehlende Credentials werden getrennt ausgewiesen; kanonische und Legacy-Einzelwerte bilden kein vollständiges Mischpaar, ein nicht bestimmbarer Zustand bleibt neutral. Dadurch entstehen keine zusätzlichen Keycloak-Aufrufe pro Tabellenzeile und keine Credential-Werte gelangen in den Browser.
6. Rollen-Änderungen triggern Permission-Invalidierung über `pg_notify`.
7. `system_admin` verwaltet Custom-Rollen auf `/admin/roles` mit `POST/PATCH/DELETE /api/v1/iam/roles`.
8. Auf Tenant-Hosts löst der Backend-Service den Adminpfad strikt aus `iam.instances.authRealm` plus `tenantAdminClient.clientId` und tenantlokalem Admin-Secret auf und führt Rollen- und Nutzer-CRUD Keycloak-First innerhalb desselben Tenant-Realms aus.
9. Root-/Plattform-Pfade verwenden einen separaten Plattform-Admin-Client nur für Instanz-Provisioning, Reconcile und explizites Break-Glass.
10. Beim Löschen einer Custom-Rolle entfernt der Service nach erfolgreichem Tenant-Sync zuerst direkte Benutzer- und Gruppenzuordnungen der Rolle und danach das lokale IAM-Mapping.
11. Die Admin-UI zeigt vor dem Bestätigen nur eine allgemeine Warnung an, dass damit auch bestehende Benutzer- und Gruppenzuordnungen entfernt werden.
12. Bei Erfolg werden `role.sync_succeeded` und `role.created|updated|deleted` auditierbar protokolliert; der Löschpfad ergänzt dabei Zähler für entfernte Benutzer- und Gruppenzuordnungen.
13. Bei Fehlern werden `sync_state`, `last_error_code`, Metriken und `role.sync_failed` aktualisiert.

Fehlerpfad:

- Nicht autorisierte Rollen werden via Route-Guard umgeleitet.
- Last-Admin-/Self-Protection wird serverseitig mit Konfliktantwort geschützt.
- Fehlen tenantlokaler Admin-Client oder tenantlokales Secret, schlagen Tenant-Mutationen fail-closed mit `tenant_admin_client_not_configured` oder `tenant_admin_client_secret_missing` fehl.
- Schlägt der DB-Schritt nach erfolgreichem Keycloak-Write fehl, läuft eine Compensation; misslingt auch diese, bleibt der Vorgang als `COMPENSATION_FAILED` sichtbar.

### Szenario 9a: Manueller Keycloak-User-Sync mit Realm-gebundener Projektion

1. Ein Admin ruft `POST /api/v1/iam/users/sync-keycloak` auf.
2. Der Service löst den fachlichen Ziel-Realm pro Instanz aus `iam.instances.authRealm` auf und verwendet fuer normale Tenant-Syncs ausschliesslich den tenantlokalen Adminpfad aus `tenantAdminClient`.
3. Der Import lädt Keycloak-Benutzer seitenweise und projiziert sie deterministisch nach `iam.accounts` und `iam.instance_memberships`.
4. Läuft der Import bereits gegen einen instanzspezifischen Realm, werden Benutzer ohne explizites `instanceId`-Attribut trotzdem dem aktiven Instanzkontext zugeordnet.
5. Nicht passende Benutzer werden nur bei aktivem Debug-Level begrenzt geloggt; das Log enthält `subject_ref`, `user_instance_id` und `expected_instance_id`.
6. Die API-Antwort und das Summary-Log enthalten knappe Diagnostik zum verwendeten Realm, zur Provider-Quelle, zum `executionMode` und zu übersprungenen Instanz-IDs.

Fehlerpfad:

- Bei großen Batches bleiben Detail-Logs gecappt; die Diagnose erfolgt dann primär über das Summary-Log und die additiven Sync-Diagnosefelder.
- Ein fehlender tenantlokaler Adminpfad wird nicht mehr durch einen globalen Fallback kaschiert.

### Szenario 10: Geplanter oder manueller Rollen-Reconcile-Lauf

1. `system_admin` triggert `POST /api/v1/iam/admin/reconcile` oder der Scheduler startet den Lauf über `IAM_ROLE_RECONCILE_INTERVAL_MS`.
2. Der Service lädt studio-verwaltete Rollen aus `iam.roles` und den aktuellen Realm-Rollenbestand aus Keycloak.
3. Fehlende Keycloak-Rollen werden erstellt, abweichende Beschreibungen oder Anzeigenamen werden aktualisiert.
4. Orphaned, studio-markierte Keycloak-Rollen werden nur als `requires_manual_action` gemeldet.
5. Das Ergebnis wird als Report zurückgegeben, über Audit-Events geschrieben und über `iam_role_drift_backlog` messbar gemacht.

Fehlerpfad:

- Fehlt die Keycloak-Verbindung oder der Service-Account hat zu wenige Rechte, endet der Lauf mit `keycloak_unavailable`.
- Einzelne Rollen können im Report als `failed` auftauchen, ohne den gesamten Drift-Kontext zu verlieren.

### Szenario 10a: Tenant-Rollenverwaltung blendet Root-only-Artefakte fail-closed aus

1. `system_admin` öffnet `/admin/roles` oder `/admin/users/$userId` auf einem Tenant-Host.
2. Der Backend-Service liefert ausschließlich tenantseitig sichtbare Rollen und Permissions; `instance_registry_admin` und `instance.registry.manage` bleiben im Tenant-Katalog unsichtbar.
3. Versucht ein API-Client dennoch, Root-only-Permissions in einer Tenant-Rolle zu speichern, antwortet der Server bereits vor dem Keycloak-Write mit `invalid_request`.
4. Historische Altrollen aus früheren Seeds bleiben in Bestandsinstanzen nur so lange sichtbar, bis Cleanup-, Repair- oder manuelle Migrationspfade sie ersetzt oder neutralisiert haben; neue Default- oder Systemrollen entstehen daraus nicht mehr.

Fehlerpfad:

- Tenantseitige Altartefakte aus früheren Seeds oder manuellen Zuweisungen werden durch die Cleanup-Migration neutralisiert und verlieren ihre wirksamen Permission-Zuordnungen.
- Root-/Plattformrechte eskalieren nicht über Tenant-Rollen, Gruppen oder Permission-Snapshots in den Plattform-Scope.

### Szenario 11: Zielpackage-Fassaden delegieren in Fachkern

1. Routing oder ein externer Konsument importiert eine stabile Zielpackage-Fassade wie `@sva/auth-runtime/server`, `@sva/iam-admin`, `@sva/iam-governance` oder `@sva/instance-registry`.
2. Die Fassade delegiert in fachliche Bausteine des jeweiligen Zielpackages.
3. Der Fachbaustein orchestriert Request-Handling, Authentifizierungskontext, Autorisierung und Response-Mapping über injizierte Runtime-Dependencies.
4. Alte Sammelpackage-Fassaden bleiben nur als Kompatibilitätsadapter bestehen und begründen keine neue fachliche Ownership.

Fehlerpfad:

- Bleibt Restkomplexität im `core.ts` bestehen, wird sie über `QUAL-*`-Tickets im Complexity-Gate nachverfolgt und nicht stillschweigend toleriert.

### Szenario 12: Admin verwaltet Organisationen

1. `system_admin` oder ein anderer tenantlokal berechtigter Admin öffnet `/admin/organizations`.
2. Die UI lädt `GET /api/v1/iam/organizations` und erhält ein instanzgebundenes Read-Model mit Parent-, Typ- und Zählerdaten.
3. Beim Anlegen oder Bearbeiten sendet die UI `POST` oder `PATCH /api/v1/iam/organizations/:organizationId`.
4. Der Server validiert Instanzscope, Parent-Bezug, Zyklusfreiheit, CSRF-Contract und Deaktivierungsregeln.
5. Bei Erfolg schreibt der Service Organisationsdaten, emittiert Audit- und Betriebslogs und liefert das aktualisierte Read-Model zurück.
6. Membership-Änderungen laufen über die dedizierten Membership-Endpunkte und aktualisieren anschließend die Detailansicht.

Fehlerpfad:

- Parent aus fremder Instanz oder Zyklusversuch führt zu einer deterministischen Konflikt- oder Validierungsantwort.
- Löschung mit aktiven Children wird fail-closed abgewiesen; Memberships blockieren den Löschpfad nicht.

### Szenario 12a: Organisation erhält einen Mainserver-Zugang

1. Nach dem lokalen Organisations-Commit reserviert die Runtime atomar eine zeitlich begrenzte Lease pro Instanz und Organisation. Ein paralleler oder wiederholter Request beobachtet den laufenden beziehungsweise fertigen Zustand.
2. Fehlende Mainserver-Konfiguration oder persönliche Mainserver-Credentials des handelnden Administrators führen beim automatischen Versuch zu einem sicheren Skip; die Organisationserstellung bleibt HTTP `201`.
3. Erst nach erfolgreichem Preflight wird ein deterministischer, zweckgebundener Keycloak-Account ohne Studio-/Keycloak-Rollen, Gruppen oder Einladung erzeugt oder anhand von E-Mail, Username und den Attributen `instanceId`, `organizationId` und `accountPurpose` eindeutig wiederverwendet.
   Die unveränderten Organisations- und Mandantenbezeichnungen dienen nur als Quelle für bereinigte, auf 255 UTF-16-Codeeinheiten ohne getrennte Surrogatpaare begrenzte technische Personennamen. Nichtlateinische Buchstaben bleiben erhalten; leere oder reine Symbolnamen erhalten feste technische Ersatzwerte. Die Studio-Anzeigenamen sowie die bestehende E-Mail-/Username-Ableitung und Kollisionsbehandlung bleiben unverändert. Auch die Wiederaufnahme eines bereits zugeordneten Kontos verwendet bereinigte Namen bei unveränderter Kontoidentität.
4. Der OAuth-Bootstrap verwendet ausschließlich persönliche Credentials des Actors. Der unveränderte Mainserver-Benutzer-Endpunkt erhält das reale Keycloak-Subject und für persönliche wie organisatorische Accounts fest `role: "studio"`; der technische Account behält dabei leere Studio-/Keycloak-Rollen und Gruppen. Fehlt das Rollenfeld bei anderen Aufrufern, verwendet der Mainserver `restricted` als Defaultrolle.
5. Studio persistiert das normalisierte Credential-Paar zunächst verschlüsselt unter der aktiven Lease im nicht bereiten Zustand `provisioning`. Danach schreibt es die kanonischen Keycloak-Attribute, bestätigt deren Read-back, bindet den DataProvider mit `create_response`-Evidenz und setzt erst dann den Zustand auf `ready`. Ein fehlgeschlagener Read-back kann daher keine wirksamen Organisations-Credentials freigeben; ein expliziter Retry kann das bereits gesicherte Paar jedoch ohne erneute Upstream-Provisionierung verifizieren. Den Read-back des noch nicht bereiten Paars erhalten ausschließlich die internen Provisionierungs- und Verifikationspfade über einen nicht exportierten Leser, der an Status `provisioning`, die eigene `operation_reference` und eine nicht abgelaufene Lease gebunden ist. Der öffentlich exportierte Effective-Credentials-Resolver kennt keinen Bypass und gibt Organisations-Credentials nur im Zustand `ready` frei. Spätere Verifikation verwendet mit denselben Organisations-Credentials `/data_provider.json`.
6. Lost Response, lokale Teilpersistenz oder Binding-Konflikt führen ohne Überschreiben und ohne nachträgliche Accountkompensation zu `reconciliation_required`. Ein sicherer Fehler vor dem Upstream-Aufruf führt zu `failed` oder beim automatischen Fehlen von Voraussetzungen zu `not_provisioned`.
7. Der explizite Endpoint `POST /api/v1/iam/organizations/:organizationId/provision-mainserver` verlangt nur `iam.org.write` sowie einen Idempotency-Key und akzeptiert keine frei wählbaren technischen Accountattribute.

Fehlerpfad:

- Hard Delete des zugeordneten Accounts ist während einer aktiven Lease blockiert. Außerhalb der Lease wird nur die Referenz gelöst; gültige Organisations-Credentials und DataProvider-Bindungen bleiben erhalten.
- Audit- und Logfehler verändern keinen bereits bestätigten fachlichen Provisioning-Zustand. Secrets, Tokens und rohe Upstream-Antworten werden nie protokolliert.
- Eine Reprovisionierung sendet `role: "studio"` erneut, verändert aber keine bestehende Mainserver-Rolle. Eine automatische Migration bestehender Nutzer findet nicht statt.
- Cross-Tenant-Provisionierung wird mit HTTP `403`, eine ungültige Rolle mit HTTP `422` als sicherer, nicht wiederholbarer Provisioning-Fehler abgelehnt.

### Szenario 13: Benutzer wechselt aktiven Organisationskontext

1. Die Shell lädt `GET /api/v1/iam/me/context` und erhält aktiven Kontext plus zulässige Organisationsoptionen.
2. Der Org-Switcher rendert die Optionen nur für aktive Mitgliedschaften und kündigt den aktuellen Zustand über eine Live-Region an.
3. Beim Wechsel sendet die UI `PUT /api/v1/iam/me/context` mit der gewählten `organizationId`.
4. Der Server validiert CSRF-Contract, Session, Instanzscope, Membership und Aktivstatus der Zielorganisation.
5. Bei Erfolg wird der aktive Kontext serverseitig in der Session aktualisiert und ein Audit-/Betriebsereignis für `organization_context_switched` erzeugt.
6. Redis übernimmt die Organisationsänderung nur, wenn Sessionwert und separater Widerrufsmarker seit dem Lesen unverändert und die Session noch gültig sind. Bei Konflikt wird der aktuelle Datensatz erneut gelesen und der Feld-Patch innerhalb eines festen Limits erneut angewendet.
7. Browserwechsel laufen nacheinander. Reads und Writes einer vorherigen Benutzer-, Instanz- oder Requestgeneration dürfen den aktuellen Kontext nicht überschreiben. Bei unklarer Write-Antwort prüft ein frischer Read den gespeicherten Zustand; der Write wird nicht automatisch wiederholt.

### Ergänzung 2026-03: Produktionsnahe Release-Validierung

1. `Build` baut genau ein `linux/amd64`-Image und ermittelt den Manifest-Digest.
2. Der Main-Push ruft `Promote` für Dev im diff-basierten Modus `auto` auf.
3. Ein manueller Staging-Promote prüft denselben Digest inklusive OCI-Revision, One-shot-Gates, Runtime und Tenant-Hosts.
4. Ein mutierender Staging-Lauf persistiert die Digest- und Phasenevidenz.
5. Production akzeptiert bei Migration oder Bootstrap nur genau diesen Staging-Digest, die Environment-Freigabe und ein frisches verifiziertes Production-Backup; ein Wartungsfenster-Verweis ist nicht erforderlich.
6. Der Workflow aktualisiert den Stack erst nach erfolgreichen Postconditions.
7. Runtime-Smoke und Live-Digest-Prüfung erzeugen die abschließende Release-Evidenz.

Fehlerpfad:

- Fehlschlag vor dem Rollout bleibt auf `config`, `image` oder `migration` klassifiziert.
- Fehlschlag nach erfolgreichem Stack-Update, aber vor öffentlicher Verifikation, bleibt als `health` oder `ingress` sichtbar und wird nicht als erfolgreicher Release bewertet.
- Fehlende Image-Verify-Evidenz fuer einen expliziten Digest ist mindestens ein Warnsignal im Precheck und darf nicht als stiller Erfolgsfall verschwinden.

6. Nachgelagerte UI- und Backend-Pfade lesen den aktiven Organisationskontext aus dem kanonischen Sessionzustand.

### Szenario 14: Admin verwaltet Gruppen und weist Rollenbündel zu

1. `system_admin` öffnet `/admin/groups`.
2. Die UI lädt `GET /api/v1/iam/groups` und erhält instanzgebundene Gruppen inklusive Rollenbündeln und Mitgliederzahl.
3. Beim Anlegen oder Bearbeiten sendet die UI `POST` oder `PATCH /api/v1/iam/groups/:groupId` mit `groupKey`, `displayName`, optionaler Beschreibung und `roleIds`.
4. Der Server validiert Instanzscope, CSRF, Idempotency und dass alle referenzierten Rollen in derselben Instanz existieren.
5. Bei Erfolg persistiert der Service `iam.groups` und `iam.group_roles`, schreibt Audit-/Betriebslogs und invalidiert Permission-Snapshots über `pg_notify`.
6. `DELETE /api/v1/iam/groups/:groupId` deaktiviert die Gruppe fail-closed statt sie physisch zu löschen.

Fehlerpfad:

- Unbekannte oder instanzfremde Rollen führen zu `invalid_request`.
- Fehlende Admin-Rolle oder deaktiviertes IAM-Admin-Feature führt zu `forbidden` oder `feature_disabled`.
- Datenbankfehler werden als `database_unavailable` bzw. `internal_error` nach außen stabilisiert.

### Szenario 15: Gruppenzuweisung erweitert effektive Rechte eines Benutzers

1. Ein Admin öffnet `/admin/users/:userId` und lädt `GET /api/v1/iam/users/:userId`.
2. Die Detailansicht zeigt direkte Rollen, Gruppenmitgliedschaften, deren Herkunft (`manual|seed|sync`) und Gültigkeitsfenster.
3. Beim Speichern sendet die UI `PATCH /api/v1/iam/users/:userId` additiv mit `groupIds`.
4. Der Backend-Service validiert alle Gruppen im aktiven `instanceId`-Scope und ersetzt die aktiven Einträge in `iam.account_groups`.
5. Anschließend wird ein `user_group_changed`-Invalidation-Event emittiert; der nächste `GET /iam/me/permissions`- oder `POST /iam/authorize`-Aufruf recomputet den Snapshot.
6. Transparenzansichten zeigen die daraus abgeleiteten Rechte mit `sourceRoleIds`, `sourceGroupIds`, Provenance der Quelle und der expliziten Laufzeitklassifikation `runtimeScope` an.

Fehlerpfad:

- Nicht existente Gruppen oder instanzfremde IDs werden mit `invalid_request` abgewiesen.
- Läuft die Invalidation nicht sofort durch, begrenzen TTL und Recompute den Stale-Zeitraum fail-closed.

### Szenario 15a: Admin pflegt Rollen- und Gruppenzuordnungen

1. Ein Admin öffnet `/admin/users/:userId` und wechselt in den Tab `Berechtigungen`.
2. Die UI lädt den globalen Permission-Katalog sowie die Rollen- und Gruppenzuordnungen aus `GET /api/v1/iam/users/:userId`.
3. Rollen- oder Gruppenzuordnungen werden mit `PATCH /api/v1/iam/users/:userId` gespeichert; direkte Nutzerrechte sind kein API-Vertrag mehr.
4. Der Server validiert die referenzierten Rollen und Gruppen instanzgebunden und ersetzt die aktiven Zuordnungen.
5. Anschließend wird ein rollen- oder gruppenbezogenes Invalidation-Event emittiert; der nächste `GET /iam/me/permissions`- oder `POST /iam/authorize`-Aufruf recomputet den Snapshot.
6. `me/permissions` und `authorize` liefern die Quellen als `direct_role` oder `group_role`; effektive Permissions sind Allow-Grants ohne fachliches `effect`.

Fehlerpfad:

- Unbekannte Rollen, unbekannte Gruppen oder doppelte Zuordnungen im Payload werden mit `invalid_request` abgewiesen.
- Fehlt der Admin-Kontext oder ist die Zielperson außerhalb des zulässigen Manage-Scope, endet der Vorgang fail-closed mit `forbidden`.
- Reine Nutzerrechte-Änderungen schreiben nur Studio-IAM-Daten und lösen keinen Keycloak-Write aus.

### Szenario 15b: Admin legt einen Benutzer gruppenbasiert an

1. Ein Admin öffnet `/admin/users/new`.
2. Die UI bietet primär aktive Gruppen der aktuellen Instanz zur Auswahl an und führt direkte Rollen als optionale erweiterte Einstellung.
3. Beim Speichern sendet die UI `POST /api/v1/iam/users` mit Basisprofil, optionalen `groupIds`, optionalen additiven `roleIds` und optional `sendPasswordSetupEmail`.
4. Der Backend-Service erstellt zuerst die Identität in Keycloak und schreibt danach Account, Membership, Gruppenmitgliedschaften und direkte Rollen im Instanzkontext.
5. Gruppen- und Rollenänderungen invalidieren die Permission-Snapshots des neuen Benutzers deterministisch über `user_group_changed` und `user_role_changed`.
6. Wenn angefordert, stößt der Service anschließend die Keycloak-Einladungs-E-Mail zum Passwortsetzen an.

Fehlerpfad:

- Unbekannte oder instanzfremde Gruppen werden fail-closed mit `invalid_request` abgewiesen.
- Scheitert der lokale Persistenzschritt nach erfolgreicher Keycloak-Anlage, deaktiviert der Service den externen Benutzer kompensierend.
- Fehlschlägt nur die Einladungs-E-Mail, bleibt die Benutzeranlage erfolgreich und markiert den Einladungstatus als `failed`.

### Szenario 16: Authorize wertet Geo-Hierarchie mit restriktiver Priorität aus

1. Client oder interne Serverlogik ruft `POST /iam/authorize` mit `instanceId`, `action`, `resource` und optional `context.attributes.geoHierarchy` bzw. `resource.attributes.geoUnitId` auf.
2. Die Auth-Middleware validiert Session und Tenant-Kontext, darf dafuer aber bei wiederholten Requests derselben Session kurzlebige In-Process-Caches fuer Session-Resolution und Account-Lifecycle-Pruefung nutzen (`TTL 500 ms`).
3. Der Server lädt effektive Permissions aus direkten Rollen und gruppenvermittelten Rollen und normalisiert `sourceKinds`.
4. Die Engine prüft zuerst Instanzscope und Hard-Deny-Regeln, danach passende RBAC-Kandidaten für `action`, `resourceType`, `resourceId` und Organisationshierarchie.
5. Für Geo-Scopes wertet sie `allowedGeoUnitIds` gegen `geoHierarchy` bzw. `geoUnitId` aus; Parent-Allows dürfen auf Children vererben.
6. `restrictedGeoUnitIds` werden mit derselben Hierarchie aufgelöst; ein spezifischerer Child-Deny schlägt den Parent-Allow deterministisch.
7. Die Antwort enthält neben `allowed` und `reason` auch `diagnostics.stage` sowie Provenance-Felder wie `inheritedFromGeoUnitId` oder `restrictedByGeoUnitId`.

Fehlerpfad:

- Fehlen erforderliche Geo-Attribute trotz `requireGeoScope`, wird der Kandidat verworfen und die Entscheidung endet fail-closed.
- `instanceId`-Mismatch führt immer zu `instance_scope_mismatch`, bevor weitere Scope- oder Rollenregeln ausgewertet werden.

Fehlerpfad:

- Ungültige oder deaktivierte Zielorganisationen liefern einen stabilen Fehlercode; der bisherige Kontext bleibt unverändert.
- Technische Fehler werden im Org-Switcher verständlich, internationalisiert und ohne inkonsistenten Zwischenzustand angezeigt.

### Szenario 14: Separates IAM-Acceptance-Gate

1. Ein dedizierter Runner validiert Pflicht-Env, Testrealm und Testbenutzer gegen Keycloak.
2. Vor dem Lauf werden Acceptance-spezifische IAM-Datensätze und Organisationsartefakte in der Testumgebung kontrolliert zurückgesetzt.
3. Der Runner prüft `GET /health/ready` fail-closed auf Datenbank, Redis, Keycloak und den Tenant-Login-Vertrag aktiver Instanzen.
4. Browsergestützte OIDC-Logins validieren `/auth/me`, Claims und JIT-Provisioning.
5. API- und UI-Smokes prüfen Organisations-CRUD, Membership-Zuweisung und Sichtbarkeit in den Admin-Oberflächen.
6. Der Lauf schreibt einen versionierten JSON-/Markdown-Bericht nach `docs/reports/`.

Fehlerpfad:

- Fehlende Pflicht-Env oder fehlende Testbenutzer beenden den Lauf vor dem Browserstart.
- Nicht bereite Dependencies oder fehlerhafte Laufzeitnachweise erzeugen deterministische Failure-Codes im Bericht.

### Szenario 15: Serverseitige Mainserver-Diagnostik mit organisationsbezogener Delegation

1. Ein berechtigter Studio-Benutzer löst eine serverseitige Mainserver-Funktion aus.
2. Die App prüft lokal Rollen und aktiven `instanceId`-Kontext, bevor ein Upstream-Call gestartet wird.
3. `@sva/sva-mainserver/server` lädt die aktive Endpunktkonfiguration für die Instanz aus `iam.instance_integrations`.
4. Ein dedizierter Credential-Resolver prüft `contentAuthorPolicy` und den aktiven Organisationskontext: bei `org_only` werden ausschließlich organisationsgebundene Credentials geladen, bei `org_or_personal` sind persönliche Keycloak-Attribute nur Fallback.
5. Ein separater Token-Provider fordert per OAuth2-Client-Credentials ein Access-Token an und cached es kurzlebig pro `(instanceId, keycloakSubject, activeOrganizationId, credentialSignature)`.
6. Ein eigener GraphQL-Transportbaustein sendet danach den serverseitigen Request an den SVA-Mainserver; `request_id` und `trace_id` werden als Korrelation weitergereicht.
7. Die Server-Funktion gibt ein kuratiertes Diagnose-Read-Model an die App zurück; Credentials oder rohe Upstream-Fehlerdetails verlassen den Server nicht.

Fehlerpfad:

- Fehlende lokale Studio-Berechtigung blockiert den Aufruf vor dem Upstream-Zugriff.
- Fehlende organisationsgebundene Credentials bei `org_only` liefern einen stabilen Fehlerzustand wie `organization_mainserver_credentials_missing`.
- Fehlende persönliche Keycloak-Attribute liefern nur dann `missing_credentials`, wenn auch kein zulässiger organisationsgebundener Pfad greift.
- `401`/`403` vom Mainserver werden in deterministische Integrationsfehler übersetzt; Netzwerk- oder Tokenfehler bleiben fail-closed.

### Ergänzung 2026-03: Strukturierte Permission-Vererbung im Recompute-Pfad

1. `POST /iam/authorize` oder `GET /iam/me/permissions` löst bei Cache-Miss den Permission-Store aus.
2. Der Store lädt strukturierte Permission-Felder (`action`, `resource_type`, `resource_id`, `scope`) zusammen mit Rollen- und Membership-Kontext.
3. Bei org-spezifischen Anfragen werden Parent-Mitgliedschaften über `hierarchy_path` des Zielkontexts aufgelöst.
4. Die Engine prüft zuerst Matching von `action`, `resource_type` und optionaler `resource_id`.
5. Danach werden Allow-Grants und Scope-Restriktionen ausgewertet; fehlende passende Grants bleiben fail-closed.
6. Anschließend werden ABAC-Attribute wie Geo-Scope, Acting-As und Restriktionslisten gegen den Requestkontext ausgewertet.
7. Das Ergebnis wird als effektiver Permission-Snapshot mit Scope-Daten gecacht.

Fehlerpfad:

- Fehlen strukturierte Felder noch in Alt-Daten, greift der Kompatibilitätspfad über `permission_key`.
- Explizite `deny`-Permissions sind kein fachliches Zielmodell mehr; fehlende oder unpassende Allows führen zu `denied`.

### Ergänzung 2026-03: IAM-Transparenz-Cockpit und Privacy-Self-Service

1. Admin öffnet `/admin/iam?tab=rights|governance|dsr` oder Benutzer `/account/privacy`.
2. Die Route validiert und kanonisiert den Tab über Search-Parameter; unzulässige Tabs werden per `replace` auf den ersten erlaubten Tab umgelenkt.
3. Nur der aktive Tab lädt Daten: Rights über `GET /iam/me/permissions`, Governance über `GET /iam/governance/workflows`, DSR über `GET /iam/admin/data-subject-rights/cases`, Self-Service über `GET /iam/me/data-subject-rights/requests`.
4. User-Historie unter `/admin/users/:userId` lädt die vereinte Actor+Target-Timeline über `GET /api/v1/iam/users/:userId/timeline`.
5. Die UI rendert nur normalisierte Read-Modelle; Rohstatus oder Diagnosefelder bleiben sekundär und allowlist-basiert.

Fehlerpfad:

- Fehlende Rollen blockieren die Route oder den Tab fail-closed.
- Bei 403 auf Transparenz-Reads invalidiert die UI den Session-/Permission-Kontext.

### Ergänzung 2026-03: Instanz-Host-Validierung im Multi-Host-Betrieb

> Hinweis: Dieser Abschnitt beschreibt den Soll-Zustand. Die vollständige
> Verdrahtung als zentraler Request-Guard (403 + Kontext-Propagation) ist als
> Folgearbeit geplant.

1. Eingehende Anfrage trifft Traefik, wird über `HostRegexp` an den App-Service geroutet.
2. App extrahiert den Host-Header und normalisiert ihn (Lowercase, Port-Stripping, Trailing-Dot).
3. Host wird gegen die Parent-Domain und die zentrale Instanz-Registry geprüft:
   - Root-Domain → Kanonischer Auth-Host, `instanceId = null`
   - Gültige Instanz-Subdomain → `instanceId` aus Subdomain abgeleitet
   - Ungültiger oder unbekannter Host → `403` mit identischem Body (`{ error, message }` + `X-Request-Id`)
4. Bei Auth-Endpunkten auf Instanz-Hosts: fail-closed, Redirect zum kanonischen Auth-Host.
5. Gültige `instanceId` wird im Request-Kontext propagiert (analog zu `workspace_id` in AsyncLocalStorage), sobald der zentrale Request-Guard verdrahtet ist.

Fehlerpfad:

- Bei fehlender `SVA_PARENT_DOMAIN` (Entwicklungsmodus) wird die Host-Validierung übersprungen.
- Bei lokalen oder migrationsbezogenen Fallback-Pfaden bricht die App bei ungültigen Einträgen in `SVA_ALLOWED_INSTANCE_IDS` weiterhin fail-fast ab.

### Mainserver-Projektionsrefresh

1. Login-Warm-up, Scheduler oder manueller Refresh registrieren einen Lauf mit neuer `refresh_run_id` und Phase `hot`.
2. Paginierbare Inhaltstypen laden Page 1 mit 100 Einträgen; Surveys laden mangels Upstream-Pagination einmal vollständig. Jede valide Page wird in derselben Transaktion nur bei weiterhin führender Run-ID geschrieben.
3. Der Standard-POST bestätigt die registrierte Arbeit sofort. Der Listenabruf liefert den Typzustand auch während einer ausstehenden ersten Seite. Nach den gespeicherten ersten Seiten wechseln die Typen auf `reconciliation` und weitere Seiten folgen im Round-Robin-Verfahren.
4. Ein nachgewiesen vollständiger Quellabruf erlaubt Löschabgleich, finale Gesamtzahl und `complete_fresh`. Ein später Fehler, übersprungene Datensätze oder eine nachgewiesene Kürzung erhalten vorhandene Zeilen und lassen die Gesamtzahl vorläufig.
5. Ein gezieltes Mutation-Upsert oder -Delete setzt vor der lokalen Änderung eine neue Generation. Bestätigte Entity-Löschungen entfernen die ID mandantenweit auch dann, wenn ein anderer Lauf inzwischen die Leader-ID des eigenen Scopes besitzt. Nur der Abschluss dieses Sync-States bleibt an die Leader-ID gebunden.
6. Full-Refresh und gezielte Mutation teilen sich pro Projektions-Scope dieselbe In-Process-Queue. Zusätzlich serialisiert ein transaktionaler PostgreSQL-Advisory-Lock alle Projektionsschreibvorgänge je Mandant und Inhaltstyp über Replikas hinweg. Nach der Sperre prüft der Writer die führende `refresh_run_id` und neuere Erfolge in den von der tatsächlichen Credential-Quelle betroffenen Scopes.
7. Mandantenweite Löschungen und scopeübergreifende Transfers setzen den reservierten Sync-State-Schlüssel `__mainserver_global_mutation__`. Er zählt persistierte Generationen über Replikas und Prozessneustarts; nur `completed_generation` bestätigt einen neueren Erfolg. Ältere Pages werden unabhängig von der DB-Uhr verworfen und durch einen neuen Abgleich ersetzt. Eine andere Konto-Sicht überholt den Lauf allein nicht. Die bloße Bereinigung eines GenericItem-Geschwisters bestätigt keinen vollständigen Snapshot.
8. Nach einem GenericItem-Typwechsel invalidiert Studio bestehende Nachfolger-Snapshots anderer Konten. Deren nächster Listenaufruf startet den eigenen Mainserver-Abgleich mit den eigenen Credentials; erst dessen vollständiger Erfolg entfernt die Invalidierung. Ein expliziter Principal-Refresh bereinigt im gemeinsam lesbaren unscoped Altbereich nur Zeilen seiner `credential_source`; bestätigte Entity-Löschungen bleiben mandantenweit.
9. Das List-Modul verbindet Actor-Auflösung und Autorisierung mit Snapshot-Vorbereitung, Blocking-Entscheidung, scope-isoliertem Read und Response-Aufbau. Authorization, Read, Mainserver-Source, Repository und Sync-State bleiben getrennte interne Laufzeitschritte; die öffentliche Fassade delegiert nur die drei kompatiblen Einstiegspunkte. Die Entscheidung ist in [ADR-065](../adr/ADR-065-mainserver-projektionsabgleich-ueber-scope-grenzen.md) festgehalten.

### Ergänzung 2026-06: POI-Ort- und Medienfluss

1. Redaktion öffnet `/admin/poi/$id` oder den Create-Pfad; `PoiDetailPage` lädt POI-Daten und Host-Media-Assets getrennt.
2. Im Bereich `Ort` fragt der Browser zunächst die hostseitige Map-Konfiguration ab und verwendet danach nur die normierten IAM-Endpunkte für Adresssuche oder Reverse-Geocoding.
3. Ein übernommener Treffer synchronisiert Adressfelder sowie Koordinaten; Geocoding-Fehler bleiben lokal im Bereich und blockieren den restlichen Editor nicht.
4. Im Bereich `Medieninhalte` startet ein Upload den Host-Flow `initialize -> signed PUT -> complete`; im Review bleiben Inhaltsangaben unabhängig von `media.update` bearbeitbar; nur die ausdrückliche zentrale Metadatenspeicherung benötigt dieses Recht. Eine Bildkopie benötigt `media.create` und den autorisierten Zugriff auf ihre Grundlage.
5. Vor der Übernahme löst der Host eine persistierbare Delivery-URL auf. Ablauffähige oder signierte URLs werden fail-closed nicht in `mediaContents` geschrieben.
6. Beim Speichern persistiert der Editor zuerst den strukturierten POI-Write-Pfad inklusive `mediaContents` im Mainserver und ersetzt danach die geordneten `gallery_item`-Referenzen für die stabile POI-ID.
7. Ein Referenzteilfehler verändert den erfolgreichen Mainserver-Snapshot nicht; „Referenzen erneut speichern“ wiederholt keinen POI-Schreibzugriff.

### Ergänzung 2026-07: MCP-Instanzoperation

1. Codex ruft ein lokales stdio-Tool auf; der MCP validiert Tool-Eingabe und lokale Zielumgebung.
2. Der MCP bezieht per Client-Credentials-Flow ein kurzlebiges Access Token aus dem zur Umgebung gehörenden Root-Realm.
3. Studio validiert Signatur, Issuer, Audience, Ablauf und Action-Scope fail-closed und ordnet das Token-Subject einem Maschinenakteur zu.
4. Studio führt den bestehenden Instanz-Service aus und persistiert Audit sowie Korrelation. Bei kritischen Aktionen prüft und verbraucht es Challenge, Phrase und Zustandsversion atomar.
5. Das Tool liefert ein redigiertes Ergebnis. Nach Fehlern darf es innerhalb eines festen Budgets Read-only-Evidenz ergänzen; der Primärfehler bleibt unverändert.

Fehlerpfad: Auth- und Scope-Fehler werden nicht diagnostisch umgedeutet. Eine abgelaufene, wiederverwendete oder durch Zustandsänderung veraltete Challenge verlangt einen neuen Vorab-Read. Weder MCP noch Studio wiederholen Mutationen automatisch.

### Root-Verwaltung der Mainserver-Schnittstelle

1. Root-Oberfläche oder zentraler Studio-MCP ruft `GET /api/v1/iam/instances/mainserver-interfaces` auf. Die Registry liefert nur aktive Instanzen; je Instanz wird der vorhandene, an `instance_id` gebundene Default-Eintrag gelesen. Die Antwort unterscheidet `missing`, `disabled`, `configured` und `error`. Das ist ein Konfigurationsstatus, kein Provider-Healthcheck.
2. Für eine aktive Zielinstanz liest `GET /api/v1/iam/instances/{instanceId}/mainserver-interface` die öffentlichen URLs. `PUT` validiert URL und Aktivierung, speichert über denselben Settings-Pfad wie die Tenant-Verwaltung, protokolliert den Registry-Audit-Eintrag und liest den Zustand erneut.
3. Root-Host und `instance_registry_admin` gelten für Browser- und Service-Zugriff. Browser-Mutationen benötigen CSRF, Service-Tokens die Registry-Action `instance.update`. Ein Lesefehler wird nie als fehlender Eintrag ausgegeben; bei unklarem Schreibergebnis erfolgt ein erneuter Detailread.

## Backup-Agent-Laufzeit

1. `Promote` bezieht ein GitHub-OIDC-Token, signiert den kurzlebigen Auftrag und sendet ihn an den Zielhost.
2. Der Agent prüft Host, OIDC-Claims, HMAC, Schema, Ablaufzeit, Request-ID und Digest.
3. Vor `202 Accepted` persistiert er den Auftrag unter `control/requests/`.
4. Der einzelne Worker erzeugt einen Custom-Dump, lädt ihn hoch und wieder herunter, vergleicht Größe und SHA-256 und führt `pg_restore --list` aus.
5. Das terminale Ergebnis unter `control/results/` entscheidet fail-closed, ob Migration, Bootstrap und Deploy fortgesetzt werden.

Innerhalb von Schritt 2 werden die signierten Requestdaten zunächst über reine, seiteneffektfreie Contractgrenzen geprüft. Ein diskriminiertes internes Ergebnis benennt nur die abgelehnte Grenze; die bestehende öffentliche Fassade liefert weiterhin ausschließlich `true` oder `false`. Erst danach folgen OIDC-/HMAC-Prüfung und Replay-Persistenz. Dadurch ändern sich weder Prüfreihenfolge der äußeren Trust Boundary noch Antwort- oder Fehlervertrag.

Vor Schritt 1 ruft `Promote` mit derselben GitHub-OIDC-Grenze `GET /_ops/backup/v1/capabilities` auf. Erst eine kompatible Protokollversion, laufende Agent-Revision, vollständige Ergebnisfelder und die benötigten Datenbankziele erlauben den Auftrag. Nach dem App-Deploy wird zuerst der terminale Swarm-Service- und Task-Zustand bewertet; erst danach beginnt das externe HTTP-Warmup.

## Resilienter Mainserver-Detail- und Updateablauf

1. Die autorisierte Fachroute lädt den Mainserver-Datensatz und prüft die stabile ID als harte Grenze.
2. Optionale Skalare und Listeneinträge werden unabhängig validiert; gültige Werte bleiben erhalten und Abweichungen werden als normalisierte Feldpfade gesammelt.
3. Optionale Anreicherungen wie Medienreferenzen starten unabhängig. Ihr Ausfall lässt den Hauptdatensatz editierbar und erzeugt eine eigene Wiederholungsaktion.
4. Vor einem POI- oder Event-Update liest der Server den aktuellen Datensatz erneut und ergänzt nur deklarierte, im Request ausgelassene und fehlerfrei gelesene Passthrough-Felder. Explizite Leerwerte bleiben explizite Änderungen; bewusst korrigierte degradierte Felder benötigen eine Bestätigung im Editor.
5. Die Mutation sendet ausschließlich Felder des typisierten GraphQL-Inputs; unbekannte Rohfelder werden nicht durchgereicht.

## Redaktionelle Mainserver-Inhalte übertragen

Im gemeinsamen Inhaberbereich prüft der Host Read, Update und `content.transferOwnership` auf der Quellressource und löst den ausgewählten Ziel-Principal zur bestätigten DataProvider-Bindung auf. Baustellen und Stellenanzeigen verwenden den gemeinsamen Mainserver-Transfer als GenericItem. Der Host prüft vorher das aktive Fachmodul und den exakten registrierten Fachtyp. Nach bestätigter Übertragung werden Projektion und Historie über dieselbe Vorgangs-ID nachgezogen.

Ein eigenständiger Gutscheintransfer bleibt gesperrt. Die Mainserver-Mutation führt Gutscheine beim verlustfreien Transfer ihres Einlöseorts mit. Sie bricht ab, wenn der Datenanbieter eines zugehörigen Datensatzes vom erwarteten Quell-DataProvider abweicht.

## Redaktionelle Touren verwalten

1. Das Tourenmodul öffnet Liste und Detail unter `/admin/tours`. Frühere Tourenlinks unter `/plugins/tours` werden weitergeleitet. Beide Ansichten und ihre Host-Fassade verlangen `tours.read` und ein aktives Modul.
2. Die Fachliste und der Typfilter lesen die Host-Projektion über `GET /api/v1/iam/contents`. Im automatischen Modus führt die Projektion die autorisierten Quellsichten zusammen. Fachaktivität und Veröffentlichung bleiben eigene Werte.
3. Der Detailpfad liest Route und Stationen aus dem Mainserver und prüft das wirksame Leserecht anhand des bestätigten Inhabers. Studio zeigt die gelieferte Stationsreihenfolge als strukturierte Liste an.
4. Neue Touren benötigen `tours.create` im wirksamen Mutationskontext. Nach Prüfung des Principals und der Idempotenz sendet die Host-Fassade genau eine GraphQL-Schreibmutation mit `visible: false`. Der erneute Leseaufruf bestätigt Anbieter, Inhalt und Sichtbarkeit. Journal, Historie und Projektion verwenden den bestehenden Mainserver-Folgepfad.
5. Neue Ortsentwürfe nutzen ebenfalls eine Schreibmutation mit `visible: false`. Bei einer fehlenden Bestätigung protokolliert Studio den Teilerfolg mit der zurückgegebenen Mainserver-ID.
6. **Tour bearbeiten** lädt die originären Redaktionsfelder über `GET /api/v1/mainserver/tours/$id/editor`. „Handeln als“ erlaubt den Wechsel zwischen Organisation und persönlichem Kontext gemäß der Autorenrichtlinie. Der Host verwendet den ausgewählten Mutationskontext für Editor, Update, Statuswechsel und Löschen. Für den Editor prüft der Host `tours.update` im exakten DataProvider-Scope und übernimmt die Kontextbindung aus dem bestehenden Mainserver-Pfad.
7. Die Host-Fassade ruft für das Update `createTour` mit Tour-ID, `expectedRevision` und den geänderten Feldern auf. Rails prüft Tour, Anbieter und Stations-IDs, schreibt in einer Transaktion und erhält unberührte Daten. Die Reihenfolge liegt an den Stationszuordnungen. Kategorien, Adressen, Kontakt, Betreibername und das primäre Tourbild gehören ebenfalls zum revisionsgeprüften Stand. Bildänderungen verwenden `tourImage`. `mediaContents` bearbeitet weiterhin eigenes Audio. Die Host-Fassade bestätigt den gesicherten Stand über `editableTour` und verwendet für Historie und Projektion den bestehenden Folgepfad.

8. Statuswechsel und Löschen verwenden `changeVisibility` und `destroyRecord` für `Tour`. Die Host-Fassade prüft das jeweilige Recht im exakten Anbieter-Scope, liest vor und nach der Schreibmutation und aktualisiert Historie und Projektion über den bestehenden Mainserver-Folgepfad. Vor der Löschung gleicht Studio die Stations-IDs mit dem Tourenbestand des gewählten Mainserver-Datenanbieters ab. Die Vorschau verlinkt nur für die Redaktion lesbare Touren. `destroyRecord` prüft die Stationszuordnungen innerhalb der Löschtransaktion auch über Anbietergrenzen hinweg. Bei einer Mehrfachzuordnung liefert der Mainserver den bestehenden Konfliktstatus, den Studio als Löschsperre darstellt.

## Kontrollierter Datenbank-Vollrestore

1. Der freigegebene Workflow `database-restore.yml` bindet Zielumgebung, unveränderliches App-Image, Wartungsfenster, MinIO-Objekt und SHA-256. Staging und Production werden unabhängig durch ihr jeweiliges GitHub Environment autorisiert und geprüft.
2. Der Workflow setzt App und Provisioner auf null Replikate. Der Agent akzeptiert den Auftrag erst nach OIDC-/HMAC-Prüfung, action-spezifischer Workflow-Allowlist, Replay-Prüfung und nachgewiesenem Session-Drain.
   Die reine Requestprüfung charakterisiert davor unbekannte Felder, Version/Aktion, Umgebung, Datenbank/Tenant, Wartungsfensterreferenz, SHA-256, Objektpräfix, Pfadtraversal, den fest verdrahteten Waste-Import und die höchstens zehnminütige Laufzeit getrennt und fail-closed.
3. Der Agent lädt ausschließlich aus Bucket und Präfix der Zielumgebung, prüft SHA-256, Custom-Archiv sowie Goose- und IAM-Einträge und erzeugt vor der Mutation einen erneut heruntergeladenen und verifizierten Sicherheitsdump.
4. `pg_restore` läuft einmalig mit demselben fest gepinnten PostgreSQL-18-Client wie der Backup-Pfad, festem Host, fester Datenbank und festem Rollenwechsel zur App-Rolle. Freie Optionen oder automatische Wiederholungen existieren nicht.
5. Nach dem Restore rekonstruiert der Agent im festen Schema-Owner-Kontext die additiven ACLs für den allowlisteten Runtime-Principal `sva_app`. Anschließend prüft er Goose-Version, IAM-Schema, `iam_app`-Mitgliedschaft, Datenbank-, Schema-, Tabellen- und Sequenzrechte sowie Registry. Ein Fehler schreibt redigierte Evidenz und lässt die App stillgelegt.
6. Der Workflow akzeptiert nur Agent-Evidenz mit erfolgreichen, getrennten Schritten für ACL-Reconciliation und Principal-Probe. Danach migriert und bootstrapped er den historischen Stand mit dem gebundenen App-Image.
7. Nach dem App-Neustart prüft der Workflow zusätzlich zum allgemeinen Runtime-Smoke authentifiziert `/auth/me` auf `permissionStatus: ok` und `/iam/me/permissions` auf HTTP 200. Erst danach entsteht erfolgreiche Workflow-Evidenz.
8. Erst nach erfolgreicher DB-Evidenz startet der Workflow App und Provisioner. HTTP-Liveness, Readiness und Tenant-Login müssen erfolgreich sein; andernfalls deployt der Workflow erneut den gestoppten Stackvertrag.
9. Keycloak bleibt unverändert. Externer Drift wird nur über die getrennten IAM-Reconcile-Pfade behandelt.

### Permission-Katalog-Reconcile

1. Der Registry-Service liest den Tenant und seine zugewiesenen Module.
2. Er selektiert aktive tenantweite Katalogdefinitionen und Beiträge der aktiven Module.
3. Das Repository führt idempotente Upserts über `(instance_id, permission_key)` aus und ergänzt fehlende verwaltete `system_admin`-Grants.
4. Die aufrufende scoped Runtime- oder CLI-Grenze besitzt die Datenbanktransaktion; das Repository öffnet und beendet keine verschachtelte Transaktion und behält dadurch den gesetzten Tenant-Kontext bis zum Abschluss der Operation.
5. Der IAM-Abgleich entfernt eindeutig als `module_sync` markierte Rollen-Grants, sobald das Modul inaktiv ist oder das aktuelle aktive Vertrags-Snapshot das konkrete Rollen-/Permission-Paar nicht mehr enthält. Permission-Definitionen und manuelle Grants bleiben dabei bestehen; bei echter Moduldeaktivierung werden anschließend die namespaceten Permission-Definitionen des deaktivierten Moduls entfernt. Core-Permissions und weiterhin deklarierte Paare aktiver Modulverträge bleiben erhalten.
6. Der Service invalidiert den Tenant-Permission-Snapshot und persistiert Audit-Evidenz mit sicheren Reconcile-Zählern.
7. Der kontrollierte Bootstrap eines Releases liest dieselbe kompilierte Katalogsicht aus dem Image und reconciliiert Core-Permissions sowie die Beiträge der in `iam.instance_modules` zugewiesenen Module für alle erlaubten Tenants. Er führt keine katalogbedingten Löschungen aus.

### Plugin-Aktivierungsrichtlinien materialisieren

Die Modulverwaltung zeigt nur die IAM-Verträge des validierten Plugin-Snapshots und Hostmodule als neu zuweisbar. Historische Instanzzuweisungen ohne aktuellen Vertrag bleiben als nicht verfügbar sichtbar.

1. Beim Serverstart materialisiert der hostvalidierte Plugin-Snapshot für jedes installierte Plugin genau eine tenantbezogene Richtlinie `optional`, `automatic` oder `required` samt Manifest- und Policy-Revision. Die Server-Runtime übernimmt diesen unveränderlichen Snapshot; sie führt keinen zweiten Plugin-Katalog.
2. Beim erstmaligen Übernehmen einer Snapshot-Revision listet die Server-Runtime alle bestehenden Instanzen und führt denselben Reconcile je Instanz kontrolliert und idempotent aus. Erfolgreiche Instanzen persistieren Richtlinie, Revision und Reconcile-Evidenz; ein revisionsgebundener Abschlussbericht weist einzelne Teilfehler aus, ohne die übrigen Instanzen auszulassen.
3. Vor einer späteren scoped Instanzoperation liest der Registry-Service den aktuellen Snapshot und reconciliiert die Einträge in `iam.instance_modules` erneut idempotent. Neue Instanzen durchlaufen denselben Handler unmittelbar nach ihrer Anlage.
4. `optional` ist ohne manuellen Override inaktiv. `automatic` ist initial aktiv, respektiert aber dauerhaft `enabled` oder `disabled`. Wird ein Plugin aus dem Host-Snapshot entfernt, wird es effektiv inaktiv; ein vorhandenes manuelles `enabled` bleibt jedoch als inaktiver Override erhalten und greift bei einer späteren Wiederaufnahme erneut. `required` ist immer aktiv, entfernt einen früheren Override und kann serverseitig nicht deaktiviert werden.
5. Reconcile, manuelle Aktivierung und manuelle Deaktivierung versuchen innerhalb der umgebenden Tenant-Transaktion denselben PostgreSQL-Advisory-Lock für `(instance_id, module_id)`. Die sortierte Modulreihenfolge verhindert Lock-Reihenfolge-Drift; ein konkurrierender Verlierer wartet nicht, sondern rollt mit `plugin_activation_state_conflict` zurück.
6. Im normalen scoped Reconcile lösen nur geänderte Richtlinienzustände den IAM-Abgleich, die Permission-Snapshot-Invalidierung und das Audit-Ereignis `instance_module_policy_reconciled` aus. Der releaseweite Fleet-Reconcile erzwingt den idempotenten IAM-Abgleich zusätzlich bei unveränderten Aktivierungszeilen, damit reine IAM-Vertragsänderungen bestehende Instanzen erreichen. Auditdetails enthalten Reconcile-ID, geänderte und unveränderte Modul-IDs sowie nicht-sensitive IAM-Zählwerte.
7. Eine unveränderte Snapshot-Revision bleibt idempotent. Eine Deaktivierung entfernt weder Plugin-Fachdaten noch Audit-Historie; sie ändert ausschließlich den effektiven Instanz-Modulsatz und die daraus abgeleiteten verwalteten IAM-Grants.

Fehlerpfad:

- Ein nicht konfigurierter Host-Snapshot ist vor Abschluss des Server-Bootstraps ein leerer, fail-closed Reconcile und erzeugt keine vermeintliche Policy-Evidenz.
- Kann die Instanzliste nicht geladen werden oder scheitert eine einzelne Instanz, erhält der Fleet-Bericht den Status `degraded`, den stabilen Code `plugin_activation_policy_reconcile_failed` und bei Einzelfehlern die betroffene Instanz-ID. Andere Instanzen werden weiterverarbeitet.
- Ein Lock-Konflikt führt zu HTTP `409` mit stabilem Code `plugin_activation_state_conflict`; innerhalb der scoped Runtime-Transaktion bleiben vorherige Teiländerungen nicht bestehen.
- Die Deaktivierung eines `required`-Plugins führt zu HTTP `409` mit `plugin_activation_required_cannot_disable` und verändert weder Zustand noch IAM.
- Fehlt für ein effektiv aktives Plugin der hostvalidierte IAM-Vertrag, bricht der nachgelagerte IAM-Abgleich fail-closed ab.

### Szenario 4c: DataProvider-gebundene Mainserver-Mutation

1. Beim Create liest die App die membership-gefilterte Autorenregel des exakt aktiven Organisationskontexts. Ein fehlender oder widersprüchlicher Kontext sperrt die Schreiboberfläche sichtbar und fällt nicht auf den persönlichen Principal zurück.
2. Bei bestehenden Inhalten lädt der V2-Client den Detaildatensatz mit dem ressourcenbezogen bestätigten Principal. Der Host löst die credential-versionierte DataProvider-Identität auf und liefert für `update` und `delete` eine ressourcengebundene `meta.access`-Action-Map. Bei einer globalen Update-Berechtigung genügt für die Editorauflösung der Credential-Scope, über den derselbe Actor den Datensatz im aktuellen Organisationskontext geladen hat; `own` und `organization` benötigen weiterhin die exakte Ownership-Bindung. Kann der jeweils erforderliche Nachweis nicht belastbar geführt werden, bleibt die Aktion im Editor ausgeblendet, während ein bereits autorisierter Read weiterhin funktioniert.
   Bei gleichem Geltungsbereich und Änderungszeitpunkt bevorzugt die Liste unter den bereits lesbaren Zeilen die Quelle, die zum eindeutig bestimmten Inhaber passt. Für eigene Inhalte ist das der persönliche Zugang, für Inhalte der aktiven Organisation deren Zugang. Fehlt diese Quelle, bleibt eine andere autorisierte Lesequelle nutzbar. Der Detailaufruf prüft die Aktionen für die gewählte Quelle erneut.
   Bei einem Direktlink ohne explizite Quelle entscheidet der Detailendpunkt im Modus `automatic` anhand der verifizierten DataProvider-Bindung. Ist der erste Zugriff lesbar, aber der Anbieter ein anderer, kann eine zweite autorisierte Antwort für denselben Typ, dieselbe ID und denselben Anbieter die erste ersetzen, wenn ihre Bindung zum Anbieter passt. Andernfalls bleibt die erste lesbare Antwort erhalten. Der Response-Header `X-SVA-Acting-Principal-Type` benennt die gewählte Quelle. Der Editor übernimmt diese für Folgeaufrufe. Daten und Aktionsrechte stammen immer aus derselben Antwort. Eine explizite Quelle bleibt auch bei Ablehnung verbindlich.
3. Für die eigentliche Mutation übermittelt der Client `actingPrincipalType`, Operations-ID und gegebenenfalls die beim Detail-Read geladene Kontextbindung.
4. Der Host validiert Session, Actor, aktive Organisation, Policy, Credential-Verfügbarkeit und die fachliche fully-qualified Action und erzeugt einen unveränderlichen Principal-Kontext mit Credential-Fingerprint.
5. Bestehender Inhalt wird mit genau diesem Kontext frisch gelesen; sein DataProvider ist die Autorisierungs- und Preimage-Quelle. Projection oder Cache werden dafür nicht verwendet.
6. Read-Merge-Write, Provider-Mutation sowie ein Status- oder Visibility-Zweitschritt verwenden denselben Kontext. Hard Delete besitzt bewusst keinen Post-Read.
7. Im Standardmodus `shadow` wird die exakte Scope-Entscheidung nur als Kandidat persistiert und der credential-sichtbare Vertrag erzwungen. `automatic` erzwingt konfliktfreie Bindungen; `compatibility` stellt den rollbackfähigen Übergangsvertrag wieder her.
8. Ein Provider-Erfolg wird im Journal finalisiert und danach in Projection, Audit und genau einen host-owned History-Eintrag mit `coverage = studio_mutations` überführt. Beim gezielten Nachladen eines persönlichen Bestandsinhalts in einer aktiven Organisation verwenden Credential-Prüfung und Abruf denselben Bestandskontext. Die Policy für Neuanlagen bleibt unverändert. Lokale Folgefehler führen zu Reconciliation und ändern den Provider-Erfolg nicht. Bei fehlgeschlagenem Nachladen eines GenericItems bleiben die letzte bestätigte Liste und der offene Journaleintrag erhalten. Das Ereignis `mainserver_projection_follow_up_pending` nennt die Entitäts-ID, die Operation und den normalisierten Fehlercode.

### Szenario 17: Global sortierte Tabellenabfrage

1. Die Runtime bestimmt zuerst Tenant-, Berechtigungs- und Sichtbarkeitsumfang und validiert Sortierfeld sowie Richtung gegen eine feste Allowlist.
2. Such- und Fachfilter werden auf die vollständige erlaubte Menge angewandt; danach folgen fehlende Werte zuletzt, fachlicher Sortierwert und eindeutige ID aufsteigend als letzter Gleichstandsauflöser.
3. Erst die so bestimmte Reihenfolge wird per Offset oder Seitenschnitt paginiert und zusammen mit der Gesamtzahl an die UI geliefert.
4. Sortier-, Filter- und Seitengrößenwechsel setzen die kontrollierte Seite atomar auf eins. Die Tabelle rendert die empfangene Seite unverändert und führt kein zweites lokales Sortiermodell aus.

### Szenario 18: Fehlende Berechtigung anzeigen

1. Ein Guard berechnet fehlende `allOf`-Actions oder dokumentiert die Alternativen eines reinen `anyOf`-Guards. Ein API-Handler verwendet ausschließlich die vom Autorisierungsmodell geprüfte Action.
2. Routing beziehungsweise JSON-Fehler transportieren den begrenzten Denial-Kontext additiv. Der Client validiert ihn erneut und verwirft manipulierte oder unbekannte Werte.
3. Der gemeinsame Formatter löst den lokalisierten Permission-Titel auf und zeigt Titel plus Action-ID in einem bestehenden zugänglichen Alert.
4. Der Kontext wird nach einem Redirect einmalig aus der URL entfernt. Bei technischem Ausfall oder uneindeutigem fachlichem `403` bleibt die bisherige generische Meldung erhalten.

### Szenario 19: Read-only Keycloak-Instanz-Audit

1. Der operative Audit lädt das aktive Registry-Ziel und die entschlüsselten
   Vergleichssecrets ausschließlich serverseitig.
2. Eine temporäre `kcadm`-Konfiguration authentisiert den vorhandenen
   Provisioner-/Admin-Client.
3. Die Erhebung liest Realm, Login- und Tenant-Admin-Client, deren Secret-
   Vergleichswerte, Realm-Rollen, aktiven `system_admin` und die Rollen des
   Tenant-Admin-Serviceaccounts in fester Reihenfolge.
4. Fehlt das Realm, endet der Pfad unmittelbar mit dem bisherigen einzelnen
   Fehlerbefund; nachgelagerte Reads finden nicht statt.
5. Andernfalls bewertet eine reine Funktion den vollständigen Snapshot und
   liefert unverändert vierzehn Befunde.
6. Das `finally`-Cleanup entfernt Config-Datei und temporäres Verzeichnis bei
   Erfolg und Fehler.

Fehlerpfad:

- Der Audit führt keine Keycloak-Mutation und keinen Plattform-Fallback aus.
- Fehlende oder abweichende Secrets bleiben Fail-Befunde, ohne Secret-Inhalte
  in Bericht, Fehler oder Logs zu übernehmen.

### Waste-Management: Fachdaten exportieren und importieren

1. Der Actor startet mit `waste-management.export.execute` einen Exportjob für genau ein JSON-Profil oder höchstens neun Profile als ZIP.
2. Die Runtime löst die aktive Waste-Datenquelle serverseitig auf, liest nur die Allowlist des Profilvertrags und serialisiert ohne Zielzeitstempel oder ausgeschlossene E-Mail-Abodaten.
3. Ein ZIP enthält eigenständige Profil-JSON-Dateien sowie Manifest, Abhängigkeiten, Anzahlen und Prüfsummen. Das geschützte Artefakt läuft nach 24 Stunden ab.
4. Der Downloadpfad prüft Job, Instanz, Actor, aktuelle Export-Action, Ablauf, Größe und SHA-256 vor der Antwort mit `private, no-store`.
5. Der Import validiert Envelope, Version, Feldtypen, Defaults und Referenzen vor dem Schreiben. Ein ZIP wird vollständig geprüft und in einer gemeinsamen Waste-Datenbanktransaktion verarbeitet.
6. Dry-Runs und Fehler rollen die Transaktion zurück. Nicht enthaltene Zielwerte oder Zielzeilen werden nicht implizit gelöscht.

### Waste-Management: Tourensatz in das Folgejahr übernehmen

1. Der Assistent sendet nur Quelljahr, Auswahl und Ersatzdaten. Die Runtime leitet das direkte Folgejahr ab, prüft beide Manage-Actions sowie CSRF und liefert eine schreibfreie, vollständig klassifizierte Vorschau.
2. Core bildet aus Quell- und Zielbestand, Auswahl, Ersatzdaten und stabil abgeleiteten Zielressourcen einen kanonischen Fingerprint. Mögliche parallele Planungen bleiben zunächst abgewählt.
3. Die bestätigte Erstellung reserviert den zentralen Idempotenzschlüssel und öffnet eine Waste-Datenbanktransaktion. Ein mandanten- und zieljahrbezogener Advisory Lock serialisiert konkurrierende Übernahmen; ein Tabellen-Lock im mandanteneigenen Waste-Schema hält normale Planungsänderungen bis zum Transaktionsende zurück.
4. Innerhalb der Sperre werden Quelle, Ziel, Grenzen, Fingerprint und Konflikte erneut geprüft. Beziehungen, durch Verschiebungen wirksame Abholtermine und Konfliktsignaturen werden dafür einmal pro Snapshot indiziert. Bei Abweichung endet der Vorgang mit aktualisierter Vorschau; es wird nichts geschrieben.
5. Touren und alle kopierrelevanten Beziehungen werden mit stabilen IDs gemeinsam als `draft` angelegt. Große Beziehungsmengen werden in begrenzten JSON-Batches geschrieben. Jeder Fehler rollt die gesamte Transaktion zurück.
6. Frische Idempotenz-Reservierungen bleiben über einen zufälligen Ownership-Token exklusiv und werden vom aktiven Request minütlich erneuert. Nach fünf Minuten ohne Heartbeat darf derselbe Request die verwaiste Reservierung mit einem neuen Token übernehmen und nach einem Commit-/Response-Abbruch dieselben Ziel-IDs rekonstruieren, ohne weitere Touren anzulegen. Der abgelöste Token kann weder Audit noch Antwort finalisieren.
7. Das zusammenfassende Audit wird vor der dauerhaften Idempotenz-Completion abgeschlossen. Ein Prozessabbruch davor bleibt wiederaufnehmbar; ein gespeichertes Replay verweist damit nicht dauerhaft auf eine noch ausstehende Audit-Zusammenfassung.

### Kontextbezogene Hilfe öffnen

1. Die Shell liest die Dokumentations-ID aus dem tiefsten aktiven Route-Match.
2. Erst beim Öffnen fragt der Browser die Same-Origin-Fassade mit ausschließlich dieser ID ab.
3. Die Fassade validiert die bekannte ID und die konfigurierte HTTPS-Basis, lädt `manifest.json`
   und anschließend das darin referenzierte Markdown unter Größen-, Typ- und Timeout-Grenzen.
4. Das Overlay rendert Markdown ohne Raw HTML und bietet den kanonischen Website-Link an.
5. Fehlende Konfiguration, unbekannte Inhalte und Upstream-Ausfälle enden in einem begrenzten
   Retry-Zustand; Route und Fachfunktion bleiben bedienbar.

### Inhalt an einen neuen Inhaber übertragen

1. Der Editor liest den aktuellen DataProvider frisch über den Mainserver-Detailpfad.
2. Der Zielkatalog prüft Source-Scope und Transferpermission und liefert nur serverseitig verwendbare Principals.
3. Der Transfer sperrt Instanz, Typ und Datensatz, liest die Quelle erneut und revalidiert Permission, Ziel, Credentials und Binding-Version.
4. Das Journal wird vor dem Provider-Write um erwartetes Ziel und technische Transfermetadaten ergänzt.
5. Eine bestätigte Zielzuordnung aktualisiert Projektion und UI. Bei verlorenem Response entscheiden Target- und Source-Re-Read; fehlende eindeutige Evidenz erzeugt `reconciliation_required`.

### Inhaltsübersicht mit Inhaberwechsel für mehrere Treffer

Die Inhaltsprojektion wertet den Kategoriefilter im autorisierten Listenpfad vor der Seiteneinteilung aus. Die seitenübergreifende Auswahl konsumiert denselben Pfad und liefert bei vollständiger Projektion nur die zur Auswahl benötigten Referenzen. Vor der Ausführung friert die Oberfläche Menge und Ziel ein und verwendet pro Datensatz eine stabile Operations-ID aus dem bestätigten Auftrag.

Für jeden Inhalt entscheidet der bestehende Einzeltransfer über aktuelle Sichtbarkeit, Transferberechtigung und Inhaber. Die Zielsuche liefert eine Bindung an den aktuellen Account-, Instanz- und Organisationskontext für die folgenden Requests. Der Einzeltransfer prüft eine bereits verwendete Operations-ID innerhalb der Inhaltssperre. Ein lesender Statusabruf liefert ausschließlich den Provider- und Abgleichzustand aus dem aufruferspezifisch eingeschränkten Journal. Die Oberfläche führt ausstehende Einträge sequenziell aus und verwendet nach einer Unterbrechung für bereits angestoßene Einträge nur den Statusabruf.

### Szenario 20: SSF-Runtime-Konfiguration laden

Für V2 liest SSF vor der Mandantenauswahl
`GET /internal/plugins/ssf/v2/installation-content` mit demselben installationsweiten
Service-Token ohne Tenant-Header. Nach der hostseitig geprüften Mandantenbindung
liefert `GET /internal/plugins/ssf/v2/runtime-configuration` die aktuelle
Systemvorlage mit den sparsam gespeicherten Mandanten-Overrides. Beide Antworten
werden serverseitig bereinigt und validiert, erhalten eine Inhaltsrevision und
sind bis zur vollständigen Konfiguration nicht verfügbar. Der V1-Pfad bleibt für
den bisherigen SSF-Consumer erhalten. Die Verwaltung erfolgt auf den bestehenden
System- und Mandantenseiten; ein Systemvorlagen-Update prüft vorhandene Overrides
vor dem Commit. Der V2-Vertrag steht unter [docs/api](../api/ssf-runtime-configuration-v2.schema.json).

1. Für angemeldete Benutzer hat Studio zuvor die effektiven tenantgebundenen
   `ssf.*`-Permissions mit einer tenantweiten Revision in den SSF-Client des
   gemeinsamen Tenant-Realms projiziert. Ein Fehler hält Client und Plugin-
   Readiness gesperrt.
2. Ein angemeldeter Benutzer oder eine Gäste-Session stellt SSF einen von SSF
   validierten Mandantenkontext bereit.
3. SSF leitet daraus die kanonische Studio-Instanz-ID ab und ruft den internen
   V1-Endpunkt mit einem installationsweiten Keycloak-Service-Token auf.
4. Studio prüft Token, Audience, `ssf.runtime-configuration.read`, Instanz,
   Plugin-Aktivierung und Readiness fail-closed.
5. Das SSF-Plugin löst Produktdefaults, serverweite Anpassungen und wirksame
   Tenant-Overrides zu genau einer effektiven Konfiguration auf.
6. Bei einem angemeldeten Benutzer vergleicht SSF die
   `authorizationRevision` der Antwort mit dem Tokenclaim; Abwesenheit oder
   Abweichung erzwingt eine neue Authentisierung und bleibt bis dahin gesperrt.
7. SSF rendert die Antwort für den aktuellen Vorgang, ohne sie persistent zu
   spiegeln. Änderungen im Studio wirken beim nächsten Abruf; eine bereits
   geladene Session behält ihre Darstellung.

Fehlerpfad:

- Fehlende oder ungültige Authentisierung sowie unbekannte, gesperrte oder
  nicht bereite Instanzen liefern den versionierten Fehlervertrag ohne fremde
  Tenantdaten oder interne Details.
- Ist Studio oder das SSF-Plugin nicht erreichbar, darf der Vorgang fehlschlagen;
  V1 führt keine zusätzliche Synchronisations- oder Cache-Persistenz in SSF ein.
- Scheitert die IAM-Projektion, werden keine neuen Tenant-Tokens ausgestellt und
  Runtime-Abrufe liefern `ssf_tenant_not_ready`.

Ein tenantgebundener Sitzungswiderruf über den SSF-Control-Plane-Endpunkt bleibt
optionale Härtung. Für den MVP wird die Projektion nach identischem Keycloak-
Read-back und erneuter Aktivierung des tenantlokalen SSF-Clients bereit. Bereits
ausgestellte Rechte werden stattdessen durch die vor dem produktiven Enablement
nachzuweisende maximale Access-Token-Laufzeit begrenzt.

Siehe [Studio–SSF-Vertrag für Runtime-Konfiguration V1](../api/ssf-studio-runtime-konfigurationsvertrag-v1.md).

Der implementierte Studio-Pfad registriert die SSF-Projektion als generische
Tenant-Lifecycle-Operation für Provisionierung und Reconcile. Der Handler liest
die effektiven Studio-Permissions, verwendet den kanonisch aufgelösten
Tenant-Realm und den Browserclient `ssf-frontend`. Vor der Projektion gleicht der
Core die deklarierten Clients ab. Danach stellt er die vier verwalteten
SSF-Claim-Attribute im Keycloak-Benutzerprofil admin-only her und liest diese
Konfiguration zurück. Erst anschließend schreibt er Benutzerattribute; ein
abweichender oder nicht lesbarer Profilzustand stoppt den Lifecycle fail-closed.
Der Read-back bestätigt zugleich den semantischen Erhalt der übernommenen
fremden Attribute, Gruppen und übrigen Profilfelder. Readiness prüft den
admin-only Vertrag bei jedem Lauf erneut und sperrt bei späterem Drift.
Ein unmittelbar vor dem vollständigen Profil-PUT wiederholter semantischer Read
blockiert den Write, wenn ein Keycloak-Admin das Profil zwischenzeitlich geändert hat.
Ein nach dem PUT erkannter Verlust fremder Profilkonfiguration wird als
`target_integrity_failed` persistent blockiert und als terminaler Lifecycle-Fehler
klassifiziert. Erst eine manuelle Reparatur mit anschließendem explizitem Abgleich
kann die Projektion wieder freigeben.
Der initiale Tenant-Admin wird lokal nur beim erstmaligen Insert als `active`
angelegt, wenn die exakt konfigurierte Keycloak-Identität aktiviert ist. Retries
lassen vorhandene Statuswerte unverändert. Erst nach dem bestätigten Projektions-Read-back
provisioniert das Plugin den Tenant-Grunddatensatz idempotent. Nach Client-Aktivierung
und erneuter Baseline-/Revisionsprüfung wird `ssf.loginReady` für die technisch
konvergierte Projektion bestätigt. Das Login-Verzeichnis ergänzt diesen
schreibfreien Readiness-Pfad um eine konstante Abfrage des persistierten
Projektionszustands und veröffentlicht den Mandanten nur, wenn dort mindestens
ein wirksam SSF-berechtigtes Subject bestätigt ist. Eine konvergierte leere
Projektion bleibt somit aus der Login-Auswahl, ohne den Runtime-Zugriff gültiger
Gäste-Sessions zu sperren. Root-Rechte werden dabei nicht automatisch auf
Tenant-Rechte ausgeweitet. Ein veraltetes `ready` wird erneut beansprucht und
repariert. Weder Directory noch Runtime lösen im Request-Pfad eine Keycloak-
Benutzerauflistung oder Projektion aus. Nicht bereite Ergebnisse bleiben im vorhandenen
Lifecycle-Retry; eine zweite Job- oder Retry-Implementierung existiert nicht.
Das produktive Enablement bleibt bis zum revisionsgleichen Token-/Runtime-
Nachweis gesperrt.

### Keycloak-Realm-Rollenzuweisung

1. Der Server prüft aktive Instanz, Zielbenutzer und `iam.role.write`.
2. Benutzer und Rolle werden ausschließlich über den Tenant-Admin-Provider der
   aktiven Instanz aufgelöst und gegen die zentrale Schutzpolicy geprüft.
3. Der Server liest direkte und effektive Rollen, schreibt höchstens ein Delta
   und liest anschließend die direkten Rollen erneut.
4. Nur der belegte Zielzustand wird als Erfolg bestätigt. Ein unklarer Zustand
   liefert einen Reconciliation-Konflikt und ein pseudonymisiertes Audit-Event.

### Szenario 21: Kasseler Mandanten technisch bereitstellen

1. Die App persistiert Instanz, effektive Aktivierungen, Lifecycle-Intent und
   Elternlauf einschließlich unveränderlichem Plugin-/OIDC-Snapshot.
2. Der Provisioner setzt `provisioning`, startet den Keycloak-Kindlauf mit dem
   OIDC-Snapshot und wartet auf dessen korrelierten Erfolg.
3. Der vorhandene Plugin-Worker verarbeitet den persistenten Lifecycle-Intent;
   der Provisioner veröffentlicht parallel den expliziten Router und weist TLS nach.
4. Der Provisioner bewertet Lifecycle-Evidenz gegen den Snapshot. Die interne
   SSF-Prüfung darf dabei `provisioning` lesen; Directory und öffentlicher
   Tenant-Verkehr bleiben weiterhin auf `active` begrenzt.
5. Nach technischem Login-Nachweis endet der Elternlauf in
   `awaiting_activation`. Jeder terminale Fehler bleibt mit Artefakten und
   Evidenz erhalten.
6. Ein Retry persistiert vor der Rückgabe erneut einen Lifecycle-Intent und
   beginnt ab der ersten nicht mehr nachgewiesenen Stufe.
7. Eine berechtigte Person bestätigt die getrennte kritische Aktivierungsaktion.
   Der Server bindet die Challenge an Akteur, Instanzrevision und aktuelle
   Readiness-Evidenz, prüft alle Achsen erneut und setzt erst dann `active`.

### Szenario 22: Tenant anlegen und Bestands-Realm übernehmen

1. UI oder MCP fordert Realm-Katalog und Draft-Readiness am öffentlichen
   App-Endpunkt an. Der App-Prozess leitet nur diese allowlisteten Requests an
   den privaten Provisioner weiter; dieser validiert Authentifizierung,
   CSRF-Schutz und Berechtigung erneut.
2. Der Provisioner liest Keycloak mit seiner ausschließlich dort verfügbaren
   globalen Service-Identität, ohne Token oder Providerdetails zurückzugeben.
3. Create nimmt denselben internen Weg und wiederholt Keycloak-Zugriff,
   Auswahl, Zuordnung und Ownership unter
   dem Instanz-Lock und persistiert Tenant, Audit und Auftrag atomar.
4. Der Worker schreibt getrennte Preflight-, Plan-, Mutations- und
   Postflight-Evidenz. Ein geänderter Fingerprint oder fremde Drift stoppt vor
   der Mutation.
5. Fehlende Background-Fähigkeiten bleiben als `waiting`, `blocked` oder
   `unknown` sichtbar. Der dauerhafte Auftrag bleibt claimbar.
6. Nach einem erfolgreichen New-Realm-Lauf prüft der Live-Postflight den
   nun vorhandenen Realm als eigenen Bestands-Realm. Instanzdetail,
   Tenant-IAM-Rollenabgleich und Aktivierung laufen über denselben privaten
   Provisioner, damit der App-Prozess keine Provisioner-Credentials benötigt.

### Szenario 23: Vererbte Account-Einladung je Studio-Installation und Instanz

Ein Tenant-Benutzer mit `iam.invitationTemplate.manage` kann die Overrides für Account-Einladung und E-Mail-Bestätigung der
eigenen Instanz unter `Benutzer -> E-Mail-Vorlagen` (`/admin/users/invitation-template`) bearbeiten.
Die Bestätigung nutzt `GET/PATCH /api/v1/iam/users/me/email-verification-template` und
den bestehenden Mailvorlagen-Abgleich für Speichern, Reset, Übernehmen und Übertragen. Die API
bezieht die Instanz ausschließlich aus der Session, prüft den Actor und nutzt
einen scoped Registry-Zugriff mit derselben Validierung und Revisionierung.
Ein angegebener Fremd-Instanzparameter wird abgewiesen.

1. Ein Plattformadministrator speichert unter `/admin/templates` die
   Servervorlage oder an der Instanz eine abweichende Vorlage zusammen mit der
   zuletzt gelesenen Revision. Ein Reset entfernt nur den jeweiligen Override.
2. Der Server validiert Platzhalter und Freitext und committet zuerst den
   Studio-Sollzustand; danach läuft der gemeinsame Keycloak-Abgleich.
3. Die Auth-Runtime verwendet die Instanzvorlage, danach die allgemeine Studio-Vorlage
   und schließlich die Texte des aktiven Keycloak-Themes. Für eine Studio-Vorlage
   kompiliert sie Kommunennamen und HTTPS-Startseite in drei deutsche Keycloak-Texte.
4. Vor Erstversand und erneutem Versand gleicht sie die drei Schlüssel automatisch
   unter der Instanzsperre ab. Beim Rückfall auf Keycloak entfernt sie vorhandene
   Realm-Overrides für diese Schlüssel und bestätigt den Rückfall durch Rücklesen.
5. Die Auth-Runtime wählt aus dem am Account gespeicherten
   Einladungszweck das Client-/Redirect-Paar. Für `studio` bleibt der
   Instanz-Callback erhalten. Für `ssf` muss der `ssf-frontend`-Client im
   zugeordneten Realm bereit sein; dann gilt exakt die installationsseitige
   HTTPS-URI `/login`. Beim Resend wird derselbe gespeicherte Zweck gelesen.
6. Erst ein exakter Readback der E-Mail-Werte und ein gültiges Ziel erlauben
   `execute-actions-email` mit `UPDATE_PASSWORD`. Keycloak erzeugt und
   versendet den signierten, zeitlich begrenzten Link.

Fehlerpfad:

- Ein Revisionskonflikt überschreibt keinen neueren Studio-Sollzustand; die UI
  lädt den aktuellen Stand neu.
- Ein Keycloak-Write-, Readback- oder Verbindungsfehler stoppt ausschließlich
  die konkrete E-Mail. Ein bereits angelegter Account bleibt bestehen.
- Fehlende oder ungültige SSF-Client-Konfiguration stoppt den Versand vor
  `execute-actions-email` und liefert einen sichtbaren Einladungsfehler.
- Fehler beim Abgleich bleiben je Vorlage sichtbar; eine globale Speicherung
  meldet nicht synchronisierte Instanzen. Die Behebung erfolgt ausdrücklich in
  der Vorlagenverwaltung. Ein erneuter Versand ist kein Reparaturpfad.

## SSF-Sprachkatalog in der Inhaltsverwaltung

1. System- oder Mandanteneditor liest die bestehende V2-Admin-Ansicht über Studio.
2. Der SSF-Plugin-Server lädt den öffentlichen Sprachkatalog parallel zum
   Inhaltszugriff, mit einem kurzen Timeout und fünf Minuten Prozesscache. Er
   validiert Sprachcodes, Namen, Standardsprache und beliebte Sprachen.
3. Bei gültigem Katalog liefert die bestehende Admin-Antwort ihn zusammen mit
   der Inhaltsansicht an den Browser. Der Browser greift nicht direkt auf SSF zu.
4. Bei HTTP-, Struktur- oder Timeoutfehler bleibt die Inhaltsansicht verfügbar;
   die Antwort markiert den Katalog als nicht verfügbar. Die UI lässt vorhandene
   Texte bearbeiten, sperrt aber Sprachauswahl und neue Gastsprachen.

### Einzelmutation aus der Inhaltsliste

Vor Anzeige und Ausführung löst der Host den Content-Beitrag aus dem validierten Browser-Snapshot auf und prüft Zeilenzugriff, deklarierte Action, gegebenenfalls Mainserver-Laufzeitfreigabe sowie den Ressourcen-Principal. Fehlende Fähigkeiten oder nicht deklarierte Zielstatus führen zu einem kontrollierten Fehler ohne Client-Fallback. Der Plugin-Handler verwendet die bestehende API-/Servergrenze; serverseitige Validierung, Autorisierung und Audit bleiben maßgeblich.

Event und POI lesen vor dem Statusupdate mit demselben Principal wie beim Schreiben. Detailabweichungen in unverändert zurückzuschreibenden Feldern oder unbekannten Feldgruppen verhindern das Update. Ausschließlich gezielt ersetzte Statusfelder und nachweislich nicht geschriebene Metadaten dürfen abweichen. Erfolg und Fehler gelangen in den bestehenden Dialog- und Refresh-Pfad; IAM-Bulk-Auswahl, Teilfehler und Retry bleiben unverändert.

## Bus-API-Key-Verwaltung

Jeder Bus-Key-Request benötigt eine persönliche Session mit gespeichertem Auth-Scope `platform`, Root-Host und `instance_registry_admin`. Bearer- und Tenant-Sessions erhalten keinen Zugriff. Mutationen prüfen zusätzlich CSRF und Fresh-Reauth. Die Registry wird vor jedem Bus-Aufruf geladen; nur aktive Instanzen dürfen neue Keys erhalten oder Keys reaktivieren. Listen und Lifecycle-Aufrufe senden immer das exakte Label. Nach bestätigtem Bus-Erfolg wird das bestehende Instanzaudit geschrieben; ein Auditfehler bleibt als `auditRecorded: false` bei erfolgreicher Antwort sichtbar und löst keine Wiederholung aus.

## Stille Credential-Recovery beim Inhaltsabruf

1. Ein Inhaltsread oder Refresh meldet einen principalgebundenen Credential-Fehler. Die Oberfläche stößt einmal den vorhandenen POST-Refresh mit `recoverCredentials` an; GET und Scheduler schreiben keine Credentials.
2. Der Host prüft Session, Instanz, Content-Recht und Browser-CSRF und reserviert den Versuch durch ein bedingtes Update des bestehenden scopegebundenen Sync-State. Persönliche Attribute werden frisch gelesen; organisatorische Rücksicherung benötigt bestehenden `ready`-Zustand, exakte Accountmarker und eine aktuelle passende verifizierte Credential-/DataProvider-Bindung.
3. Nach dem externen Keycloak-Read werden Zustand und Zuordnung in einer kurzen lokalen Transaktion unter den vorhandenen Sperren erneut geprüft. Nur dieselbe bekannte Version wird verschlüsselt zurückgesichert und im selben Commit auditiert. Ein paralleler Write oder Auditfehler verhindert Teilpersistenz; Verifikationszeitpunkt und Binding bleiben erhalten.
4. Nach kanonischem Read-back wird der aktuelle autorisierte Inhaltsabruf höchstens einmal wiederholt. Alte Antworten nach Kontextwechsel werden clientseitig verworfen. Ein weiterer Inhaltsfehler führt nicht zu einer zweiten Reparatur, sondern zu präzisen Supportangaben. Erfolg der lokalen Rücksicherung und Erfolg der Inhaltsaktualisierung bleiben getrennt.

Die Reservierung bleibt über Prozesswechsel und nachfolgende Schedulerfehler erhalten; erfolgreicher Abgleich hebt den Fehlerzustand auf. Es gibt keine Mainserver-Provisionierung oder Keycloak-Schreiboperation. Details: [ADR-051](../adr/ADR-051-technische-accounts-und-organisations-mainserver-provisioning.md) und [Runbook](../development/runbook-sva-mainserver.md).

## Optionaler Medien-Virenscan

Bei aktiviertem Scan reserviert die Initialisierung einen privaten Quarantäne-Key nach Prüfung von Bucket-ACL und fehlender Bucket-Policy. Der vorhandene Medienjob liest das Original, vergleicht Signaturnachweis und geladene ClamAV-Version und scannt per `INSTREAM`. Nur vollständig geprüfte und inhaltlich valide Bytes werden als claim-isolierte Originale/Varianten geschrieben. Die vorhandene kurze Finalisierung erhält ihre Claim-, Content-Save- und Quota-Prüfungen. Das Audit erfolgt vor der nachgelagerten Eingangsbereinigung; fehlgeschlagene Bereinigung darf verfügbare Ausgaben nicht zurücknehmen. Technische Fehler nutzen dieselben Job-Retries, Funde blockieren den Upload.

### Manueller lesender Bestandsscan

Die Medienbibliothek startet mit `media.read` und `media.update` sowie CSRF-Schutz einen instanzgebundenen Job `media.scan-existing` in der vorhandenen Queue `media-processing`. Ein Lauf liest maximal 25 Dateien mit höchstens 64 MiB je Datei aus dem konfigurierten Medienbestand und verwendet denselben ClamAV-Aufruf. Das vorhandene Job-Ergebnis hält den Bericht mit sauber, Fund oder nicht prüfbar; die Fortsetzung bleibt manuell. Der Worker hat ausschließlich lesende Storage-Abhängigkeiten und verändert weder Dateien noch Assets, Sichtbarkeit, Quoten oder Referenzen. Ein Fund bewirkt keine Sperre. Laufender Scan und Bericht bleiben in der Bibliothek unabhängig vom Ladezustand der Medienliste erhalten. Die Bereinigung abgebrochener provisorischer Uploads zieht nur atomar gebuchte Kontingente erfolgreich finalisierter Assets ab; ungebuchte Uploads verändern den vorhandenen Verbrauch nicht.

## Weiterbearbeitbare Medienkopien

1. Der gemeinsame Picker oder die Mediendetailansicht liest die Kopie und ihre tatsächliche Grundlage über den autorisierten Editor-Lesepfad; normale Projektionen enthalten keine privaten Zustände oder Ressourcen-Keys.
2. Filerobot wird ausschließlich im Browser geladen. Der Host setzt Übersetzungen, Themes und lokale Schriftwahl und deaktiviert Cloud-/KI-Dienste. Abbruch lässt Original und Inhaltsentwurf unverändert.
3. Der Host exportiert ein PNG und einen begrenzten versionierten Zustand. Lokale Originale oder der autorisierte Root-Asset-Bezug bleiben als Grundlage erhalten. Der gemeinsame Entwurf führt über Bildgestaltung, Fokus auf der exportierten Ausgabe und Ergebnisprüfung. Die drei Zuschnitte sind unverbindliche Beispiele; der Marker bleibt außerhalb des Exports.
4. Die Mediathek speichert eine neue Kopie unmittelbar. Sechs Content-Plugins übertragen ihre lokalen Kopien erst im vorhandenen Content-Save-Ablauf; Waste speichert die öffentliche Kopie sofort und übernimmt nur deren dauerhafte URL in die noch ungespeicherte Konfiguration.
5. Der vorhandene Medienjob prüft Ausgabe, Grundlage und eingebettete Bildressourcen einschließlich aktiver Scanpflicht. Nur der aktuelle Claim darf alle Bestandteile freigeben und deren tatsächliche Bytes samt Zustandsdokument verbuchen. Private Ressourcen bleiben auch ohne Scan privat.
6. Kopienanlage und Quellenlöschung sperren dieselbe Grundlage. Löschung markiert das Asset vor Storage-I/O; neue Referenzen/Kopien sind danach ausgeschlossen. Referenzen, offene Content-Save-Verwendungen und abhängige Kopien blockieren die Löschung. Wiederholung nach einem Storage-Fehler darf Kontingente nicht mehrfach korrigieren.

## Feste App-Texte ausdrücklich maschinell vorbereiten (2F)

Ein erneuter kompatibler Format-2-Upload registriert zuvor einen unveränderlichen Quellenstand anhand von Vertrag, Format und Inhaltsdigest. Ein identischer bereits aktueller Import ist idempotent. Quellenwechsel sperren den bestehenden globalen Entwurf und prüfen seine erwartete Revision. Geänderte deutsche Defaults werden aktualisiert, manuelle deutsche Werte und fremdsprachige Werte bleiben bestehen. Die Kommune übernimmt einen ausdrücklich gesicherten globalen Ausgangsstand; ihre vorhandenen Sprachen bleiben ausgewählt. Vorhandene Quell-Digests machen betroffene Übersetzungen veraltet. Laufende Jobs bleiben an Manifest-UUID, Basis und Draftrevision gepinnt und verwerfen verspätete Ergebnisse bei einem Wechsel. Import, Versiegelung und App-Freigabe bleiben getrennte Schritte.

1. Ein berechtigter Nutzer startet im vorhandenen Katalogeditor „Fehlende Übersetzungen erstellen“. Der Server bindet CSRF und gespeicherten Session-/Organisationsscope, prüft `app-translations.catalog.write`, beide Modulzuweisungen und den eigenen geprüften Zugang. Eine einzelne manuelle Ersetzung verlangt bestätigte Quell-/Overridedigests. Zu große Einzelwerte werden vor Enqueue abgewiesen.
2. Unter Draftsperre werden ein aktiver Auftrag dedupliziert und andernfalls Studiojob plus Graphile-Enqueue gemeinsam gespeichert. Graphile erhält nur Instanz- und Job-ID; die instanzbezogene Queue verhindert parallele Katalog-Anbieteranfragen.
3. Der vorhandene Jobrunner übergibt den aktuellen Claim. Der Hostworker prüft Actorrechte/Mitgliedschaft, Scope, Basis/Manifest, Lifecycle, Zugang/Zielcodes und Checkpointrevision. Der normale Lauf liest den gepinnten deutschen Standard; kommunale Quellen werden nur gezielt verwendet. Manuelle Werte werden übersprungen.
4. DeepL arbeitet außerhalb der DB-Transaktion mit begrenzten Requests und geschützten Platzhaltern. Danach prüft der Worker alle Bindungen erneut. Nur ein vollständiger gültiger Batch wird gemeinsam mit Revision und Checkpoint geschrieben. Berechtigungsentzug, Rotation, Abbruch und konkurrierende Bearbeitungen verwerfen späte Antworten. Die gepinnte Modulrevision schützt auch bei einer erneuten Aktivierung von „App“. Bereits gespeicherte Batches bleiben erhalten.
5. Recovery beginnt am letzten gespeicherten Checkpoint. Fehler vor Commit können neue Anbieterkosten beim Retry bedeuten. Das vorhandene Retrybudget endet nach drei Versuchen; terminale Konfigurations-/Tokenfehler starten keine Schleife.
6. Der Editor liest nur solange aktiv begrenzt den gespeicherten Status. Er aktualisiert Katalogdaten nicht über ungespeicherte Eingaben hinweg. Suche, Auswahl und Scrollposition bleiben bestehen. „Textstand sichern“ prüft anschließend getrennt den vollständigen lokalen Satz; keine automatische Veröffentlichung oder Appauslieferung.

## Gutschein speichern

Vorbereitung liest Ort und sämtliche Gutscheine, prüft den gesamten Berechtigungsumfang und bindet Formular und Fingerprint an Principal und Credential-Kontext. Nach Vorbereitung erfolgt ein weiterer Read und genau ein Provider-Write ohne Retry. Bestehende Gutschein-IDs werden verschachtelt mitgesendet; der korrigierte Mainserver erhält Gutscheine, Kontingente und Einlösungen sowie Ankündigungen aller Anbietertypen. Readback prüft den Sollzustand einschließlich bestehender IDs; Referenzen und Projektionen folgen. Bei unklarem Ausgang liest ein expliziter Abgleich anhand der vorab vergebenen Identitäten und Operationsmarkierung. Sichtbarkeit verwendet einen getrennten, kontingenterhaltenden Write. Siehe [Gutscheinreferenz](../reference/vouchers.md).

## UI-Revalidierung und Editor-Recovery

Bei Identitäts-, Tenant- oder Organisationswechsel invalidiert Studio die effektive Rechtegeneration und lädt den aktuellen Scope erneut. Client-Route-Guards verwenden danach denselben aufgelösten Snapshot wie Aktionen. Ein gewöhnlicher Ressourcen-`403` bleibt lokal; ein expliziter Snapshot-Stale-Code löst eine zusammengeführte Effective-Access-Invalidierung aus.

Die planmäßige Sitzungserneuerung und die Wiederaufnahme eines Tabs prüfen zuerst `/auth/me`. Dort kann Studio das vorhandene Token serverseitig erneuern. Antwortet die Sitzungsprüfung mit `401`, kann die bestehende stille OIDC-Wiederherstellung folgen. Ein fälliger Timer wartet auf eine laufende Prüfung. Im selben bestätigten Zugriffskontext bleiben Formular und Reiter des Toureneditors erhalten. Schreibaktionen bleiben bis zur Bestätigung gesperrt. Auch nach Ablauf des vorher gemeldeten Zeitpunkts entscheidet das Ergebnis der aktuellen Sitzung und Berechtigungsprüfung über die Kontinuität.

Wenn ein bestätigter Tab wieder sichtbar wird, markiert Studio den Zugriff sofort als ungeprüft und prüft die Sitzung im Hintergrund. Darauf folgt dieselbe Berechtigungsprüfung wie bei der planmäßigen Sitzungserneuerung vor Ablauf. Solange derselbe Zugriffskontext bestätigt war und keine gegenteilige Meldung eintrifft, bleibt die bereits sichtbare Seite stehen. Der veröffentlichte Snapshot hält Tabs, Editoren und Karten stabil. Neue Client-Routenprüfungen beziehen ihre Rechte währenddessen vom Server, und neue Tabellen- und Detailabfragen warten auf das Prüfergebnis. Bereits laufende Abrufe und Antworten auf Nutzeraktionen werden im selben Zugriffskontext weiter verarbeitet. Eine Änderung macht früher gestartete Abrufe für die betroffenen Daten ungültig. Eine Löschung verwirft auch den sichtbaren Datenstand. Verliert der Editor während der Prüfung seinen Zugriffskontext, übernimmt er die alte Speicherantwort weder ins Formular noch in die Erfolgsmeldung. Bestätigt `/iam/me/permissions` denselben Zugriffskontext, dieselbe Berechtigungsrevision und dieselben effektiven Rechte einschließlich ihrer Geltungsbereiche, bleibt der sichtbare Snapshot stabil und aktive Tabellen aktualisieren sich im Hintergrund. Für die Plattformansicht bestätigt die erneuerte Sitzung dieselbe Identität und dieselben Plattformrollen. Bei abweichenden Rechten, einer fehlgeschlagenen Prüfung oder einer expliziten Invalidierung verwirft Studio den bisherigen Snapshot und die zugehörigen Tabellenzeilen. Laufende Antworten aus dem alten Kontext werden ignoriert.

Der Berechtigungsvergleich sortiert JSON-Objektfelder vor dem Vergleich. Er berücksichtigt weiterhin alle Feldwerte, die Reihenfolge verschachtelter Listen und die Berechtigungsrevision.

Die wiederkehrende Prüfung ausstehender Modulfreigaben nutzt denselben Hintergrundpfad. Die Schnittstellentabelle bleibt bei unverändertem Zugriff sichtbar. Nach dem Löschen einer Schnittstelle aktualisiert Studio die Tabelle über ihren laufenden Datenpfad.

Die CMS-Inhaltsliste zeigt während der Hintergrundabfrage derselben Liste weiter den vorhandenen Tabellenstand. Bei einem Filterwechsel lädt sie die neue Abfrage, und beim Verlassen der Ansicht endet das Polling. Die Zeilenauswahl übersteht eine vorübergehende Rechteprüfung und das Nachladen desselben Organisationskontexts. In einem geöffneten Mainserver-Editor meldet Studio die erneute Prüfung des Ressourcen-Principals für Screenreader, ohne das Formular zu verschieben.

Das Abfallmodul reserviert während einer vollständigen Invalidierung den bisherigen Platz und blendet die Tabs samt Aktionen vorübergehend aus. Bei unverändertem Kontext und unveränderten Modulberechtigungen bleiben Suche, Einstellungen, Ausgabeentwurf und die Auswahl in den Dialogen für Tourstatus und Gültigkeit erhalten. Beim Nachladen übernehmen die Formulare den aktuellen Serverstand für unbearbeitete Felder. Eine erfolgreiche Speicherung in der Ausgabe hat Vorrang vor älteren Leseantworten. Der vorherige Fokus wird wiederhergestellt, wenn das Element noch vorhanden ist und der Fokus inzwischen auf keinem anderen Element liegt. Ein Kontext- oder Berechtigungswechsel verwirft den alten Tab-Zustand samt offenen Bestätigungen. Die Tourzuordnung fragt den ausgeblendeten Synchronisationsstatus nicht ab. Beim Wechsel zurück zur Liste zeigt Studio den Ladezustand bis zur ersten Antwort.

Bei `stale_mainserver_context` verwirft das SDK das betroffene Context-Binding. Der Core-Content-, News- und Event-Editor sperrt die Detailansicht, liest Kontext und Detail nach ausdrücklicher Nutzeraktion neu, erhält ungespeicherte Eingaben und wiederholt die Schreiboperation nicht. Die erneute Mutation erfordert eine weitere ausdrückliche Nutzeraktion. Die lokale Principal-Readiness sperrt Create bei fehlenden oder nicht verifizierten Credentials, führt aber weder Probe noch Provisionierung aus.

## Mainserver-Übersetzungsfreigabe bei Modulaktivierung

1. Der vorhandene Lifecycle-Auftrag für `app-translations` übernimmt Provisionierung, Abgleich oder Reaktivierung. Studio liest ausschließlich die bereits administrativ konfigurierte Mainserver-Default-Verbindung und die aktuelle Auftragsgeneration.
2. Studio lädt `GET /api/v1/app_translations/service_identity` von diesem geprüften öffentlichen HTTPS-Origin. Bei 404/503 und noch fehlender Dienstbindung ruft Studio `POST` derselben Route mit einem OAuth-Token auf. Beim manuellen Abgleich auf dem Instanzhost stammt der Token aus dem hinterlegten persönlichen Mainserver-Zugang des auslösenden Studio-Accounts mit `integration.manage`. Für zentrale und automatische Läufe wählt Studio deterministisch einen aktiven technischen Organisationszugang mit verifizierten Mainserver-Credentials derselben Instanz. Instanz und Studio-Ziel stammen aus dem aktuellen Auftrag und der registrierten Konfiguration.
   Der Mainserver verlangt Verwaltungsrechte und exakte Übereinstimmung mit der Host-Kommune. Er ergänzt fehlende Zielangaben, bei Bedarf Serviceaccount-Aktivierung und den festen Audience-Mapper am bestehenden vertraulichen Keycloak-Client. Andere Ziele, widersprüchliche Mapper und ungeeignete Clients werden abgewiesen; bestehende Einstellungen, Rollen und Secrets bleiben erhalten. Die Introspektion muss danach erfolgreich sein, bevor die Zielangaben unter Zeilensperre gespeichert werden. Fehlende vorhandene Administrationscredentials bleiben ein Einrichtungsfehler. Es wird kein Übersetzungsauftrag erzeugt.
3. Studio prüft Antwortgröße, Zeitgrenze, feste Audience, Instanz und erlaubtes Studio-Ziel. Eine unpassende oder nicht erreichbare Auskunft erzeugt einen nicht blockierenden Einrichtungsstatus; deutsche App-Texte bleiben zugänglich.
4. Vor dem Speichern werden aktives Modul, unveränderte Zuordnung, Instanzhost und genau der beanspruchte Auftrag erneut atomar geprüft. Nur die Bindung wird ergänzt. Bei Reaktivierung bleibt der eingehende Dienst bis zum regulären Lifecycle-Abschluss gesperrt.
5. Readiness und Suspend legen keine Freigabe an. Ändert ein Administrator die Mainserver-Zuordnung, entfällt ihre alte Freigabe. Der bestehende Modulabgleich kann anschließend die passende Bindung neu einrichten. Details: [ADR-070](../adr/ADR-070-mainserver-uebersetzungsdienst-an-bestehender-verbindung.md).

Beim Abgleich der Sprachfreigabe ermittelt Studio die Eigennamen mit `Intl.DisplayNames` und überträgt sie zusammen mit den freigegebenen Sprachcodes. Der Mainserver liefert der App über GraphQL nur Namen für aktuell freigegebene Sprachen sowie Deutsch. Die App liest beides beim Öffnen. Bei der Einführung muss der Mainserver das zusätzliche Feld `languageNames` vor Studio unterstützen. Ein regulärer Modulabgleich ergänzt die Namen für bestehende Instanzen.

Fehlt der Mainserver-Zugang beim Aussetzen, endet der Auftrag mit einem terminalen Einrichtungsfehler. Der Zugriff bleibt bis zur erfolgreichen Reaktivierung ausgesetzt. Ein Systemadmin kann die Reaktivierung auf dem Instanzhost mit `integration.manage` und seinem persönlichen Mainserver-Zugang starten. Studio prüft die Berechtigung vor der Ausführung und vor dem lokalen Abschluss. Der Mainserver muss die Sprachfreigabe bestätigen. Wiederholungen desselben Auftrags behalten den persönlichen Akteur. Nach einem endgültigen Fehler oder einer abgelaufenen Arbeitsreservierung muss ein Admin die Reaktivierung erneut starten.

Fehlt bei der automatischen Ersteinrichtung ohne bestehende Mainserver-Bindung oder beim automatischen Abgleich der technische Zugang, bleibt die lokale Schnittstelleneinrichtung mit eingeschränktem Dienststatus verfügbar. Vorübergehende Keycloak- und Datenbankfehler bleiben wiederholbar. Ohne technischen Organisationszugang stößt ein Systemadmin nach dem Speichern der Übersetzungsschnittstelle einen persönlichen Abgleich an und prüft anschließend eine dynamische Übersetzung in der App.

## Atomare Änderung einer Waste-Tour mit Fraktionen

Der vorhandene Repository-Upsert ruft `upsert_waste_tour(...)` auf. Die DB-Funktion schreibt und sperrt zuerst die Tour; nach Abschluss ihrer Trigger ersetzt sie über `replace_waste_tour_fractions(...)` die geordneten Fraktionszuordnungen. Ein Fehler rollt beide Schritte einschließlich der Mainserver-Quellrevision zurück. Parallele Änderungen derselben Tour werden über die Tourzeile serialisiert; Bulk-Jahresübernahmen schreiben nach Tour-ID sortiert. Fremdschlüssel verhindern auch bei konkurrierendem Löschen einer Fraktion verwaiste Referenzen. Während Expand führt der alte Array-Write denselben Zuordnungsersatz per Trigger aus. Nach Contract bleiben die Signaturen der neuen Verbraucher unverändert.

### Studio-Mailvorlagen speichern und mit Keycloak abgleichen

1. Die autorisierte API speichert Quelle und erhöhte Revision in einer eigenen
   Transaktion. Auch ein Reset erhöht die Revision.
2. Danach liest der instanzgebundene Abgleich unter dem vorhandenen Advisory-Lock
   aktuellen Studio-Kontext und effektive Keycloak-Texte. Bei E-Mail-Bestätigungen
   erlaubt ein unveränderter zuletzt bestätigter Zielstand die automatische
   Übertragung. Bei Einladungen gilt die in Studio hinterlegte Vorlage auch dann,
   wenn der aktuelle Text in Keycloak abweicht.
3. Ein Transfer schreibt genau drei deutsche Schlüssel und bestätigt durch
   Rücklesen. Fehler behalten die Studio-Quelle; der Status bleibt nicht synchronisiert.
4. GET vergleicht beide Stände ohne Schreibzugriff. Übernehmen und Übertragen
   prüfen Quellrevision sowie beide Snapshots erneut. Eine nicht verlustfrei
   importierbare HTML-Fassung bleibt sichtbar und wird nicht stillschweigend reduziert.
5. Instanzänderungen aktualisieren beide Projektionen; Änderungen einer allgemeinen Vorlage
   aktualisieren ausschließlich die beim Erwerb der Instanzsperre noch erbenden
   Instanzen des jeweiligen Anlasses. Reset eines Overrides verwendet die aktuelle
   allgemeine Vorlage. Nach einem allgemeinen Reset gelten für Einladungen die
   Texte des aktiven Keycloak-Themes und für Bestätigungen der SVA-Standard.
6. Erstversand und erneuter Versand starten den Abgleich bei Bedarf automatisch.
   Bei einem fehlgeschlagenen Schreibzugriff oder Readback kann der Versand erneut
   angefordert werden. Die Auth-Runtime prüft den dann aktuellen Stand.

Der Main-Server verwendet für bestehende Registrierung und Adressänderung
`send-verify-email`; Einladung, Passwort-Reset und Absender bleiben in ihren
bisherigen Abläufen. Live-Mail-/Linktests sind ein getrennt freizugebender Rolloutschritt.

## Baustellenplugin

Ein Baustellen-Update durchläuft Principal-/Objektprüfung, frischen Vollsnapshot, Fingerprint-Prüfung, Host-Lock, einmalige Mainserver-Mutation und unabhängigen Readback. Bei Antwortverlust prüft Recovery ausschließlich denselben gespeicherten Vorgang und führt lokale Folgeschritte nach. Siehe [Baustellenreferenz](../reference/construction-sites.md).

Für `DELETE /api/v1/mainserver/construction-sites/{id}` nutzt das Studio denselben Löschablauf wie für FAQ und Cockpit-Kacheln. Vor dem Löschen prüft der Server CSRF, `construction-sites.delete`, den aktuellen Typ `ConstructionSite` und den Zugriff auf das konkrete Objekt. Die generische Löschroute lehnt diesen Typ ab. Speichern und Löschen belegen dieselbe Galeriereservierung für die Baustelle. Eine ausstehende Speicherung oder noch nicht abgeschlossene Anlage führt vor dem Löschen zu HTTP 409. Bei einem Fehler des Löschaufrufs bleiben die Zuordnungen erhalten und die Reservierung wird freigegeben. Nach erfolgreichem `destroyRecord` entfernt das Studio beim Abschluss der Reservierung die Medienzuordnungen der Baustelle und markiert den Datensatz lokal als gelöscht. Scheitert die Bereinigung, meldet die Route HTTP 202 und vermerkt `reconciliation_required` im Journal. Die Löschung wird nicht wiederholt. Projekte und Gutscheine nutzen denselben Abschluss und behalten ihre eigenen Prüfungen.

## Stellenplugin

Ein Job-Update durchläuft lokale Fachautorisierung, Principal-/Provider-/Objektprüfung, vollständigen frischen Snapshot, Fingerprint, providerweiten typübergreifenden externe-ID-Kollisionsread, Studio-Lock, einmalige Mutation und unabhängigen Readback. Recovery identifiziert denselben Vorgang und schreibt nicht erneut. Bestätigtes Löschen prüft die Abwesenheit unabhängig und führt lokale Medien-/Projektionsschritte nach; der Kontext für einen Lösch-Readback kann auch bei verschwundenem Objekt neu gebunden werden. Siehe [Stellenanzeigenreferenz](../reference/jobs.md).

## SSF recording policy and reviewer updates

1. An authorized administrator edits the installation template or a tenant's
   recording overrides. Studio validates the effective policy transactionally;
   an installation change that invalidates tenant audit retention is rejected
   with an actionable affected-tenant list.
2. SSF reads the tenant runtime policy using the existing technical identity and
   canonical host tenant binding. Studio returns effective retention and a
   revision. Missing or invalid recording policy does not enable recording.
3. For a directory request the host authenticates and authorizes the service,
   resolves its tenant, and supplies a live IAM reader. The plugin formats only
   eligible recording holders and returns a deterministic directory revision.
4. Managed competence changes persist and enqueue the existing durable lifecycle
   retry task in the same account transaction. An active reconcile conflict is
   retried after the previous job finishes, so later language changes converge.
5. The existing projection updates Keycloak attributes without erasing omitted
   profile fields. Newly issued SSF access tokens contain current projected
   permission and language claims; the directory itself remains uncached.

Ordinary-login MFA policy uses the existing realm job and independent read-back;
its desired state must not be represented as an already applied state. Existing
SSF step-up uses `acr_values=mfa` and `max_age=0`. See
[ADR-071](../adr/ADR-071-recording-policy-and-tenant-authentication.md).

### Geometrie-Roundtrip im Studio

Abgeschlossene Zeichnungen und Koordinateneingaben ändern denselben Baustellen-Draft. Erst der Formular-Save führt Validierung, Normalisierung, frischen Detail-Read, Fingerprint-Prüfung, vorhandene Mutation und unabhängigen Geometrie-Readback aus. Request-Hash und gesendeter Body verwenden denselben normalisierten Snapshot. Unfertige Zeichnungen werden nicht gespeichert. Ein explizites `geometry: null` im Studio-Input entfernt den reservierten Schlüssel vor der Mutation aus dem vollständigen Payload; Erfolg setzt danach dessen tatsächliche Abwesenheit im Readback voraus. Der Mainserver bleibt unverändert und ersetzt das übergebene Payload wie bisher. Ausgelassene Geometrie übernimmt der Studio-Adapter aus dem frischen Snapshot; ein Legacy-CMS-Erhalt gehört nach Nutzerfestlegung nicht zum Umfang.

### Persönlicher Bearer-Zugriff und Geocoding-Budget

Nach JWT-Verifikation und Host-/Tenant-Bindung prüft der persönliche Auth-Pfad den aktuellen Sperr-/Kontozustand. Eine fachliche Sperre liefert 403, ein ungültiges Token 401 und eine nicht prüfbare Abhängigkeit 503; der Bearer-Pfad provisioniert keine Accounts. Rollen- und Permission-Abfragen geben für inaktive oder gesperrte Accounts keine erhaltenen Grants frei.

Suggest, Geocode, Reverse und Postleitzahl-Batch tragen dieselbe serverseitig gebundene Instanz-ID bis zum Provider. Unmittelbar vor jedem Netzwerkversuch, auch jedem manuellen Redirect-Hop, verbraucht der Provider atomar das Tenant-Budget. Die erste Freigabe startet ein 60-Sekunden-Fenster, Ablehnungen verlängern es nicht. Erschöpfung liefert 429 und die verbleibende Wartezeit (`Retry-After`); Redis-Ausfall liefert 503 ohne Providerzugriff. Der Server-Function-Pfad überträgt Budgetfehler als begrenzten Datensatz, weil TanStack zusätzliche `Error`-Felder beim Serialisieren verwirft. Batch-Pacing und Gesamtbudget bleiben zusätzlich bestehen.

## Mainserver-Inhalte suchen

Vor der Anzeige des Suchfelds ruft die Kopfzeile den Tenant-Handler `GET /api/v1/plugins/search/availability` auf. Dieser verwendet dieselbe freigegebene Anbindung und denselben Mainserver-Zugriffskontext wie die Suchabfrage, prüft den Zugriff auf die vier Meilisearch-Indizes ohne Treffer abzurufen und liefert ausschließlich die Verfügbarkeit zurück.

Der angemeldete Benutzer sendet den Suchbegriff ausschließlich über die Kopfzeile; `/plugins/search` stellt die Ergebnisse mit der vorhandenen `StudioDataTable` dar. Filter und Sortierung bleiben im URL-Zustand. Der Leseprincipal wird automatisch mit der vorhandenen Credential-Policy bestimmt und an die autorisierenden Detailzugriffe gebunden, ohne manuellen Kontowechsel oder Wechsel des Zugangs nach einer Ablehnung. Der hostgeschützte Suchhandler bestimmt die konfigurierte Instanzquelle, erfasst Meilisearch-Kandidaten und prüft diese über bestehende Ressourcen-Reads. Nur zugängliche aktuelle Angaben und Filteroptionen werden ausgegeben. Sitzung, aktive Organisation, effektive Permissions und Mainserver-Verbindung werden vor der Antwort nochmals geprüft; alte UI-Anfragen werden bei Kontextwechsel verworfen. Vollständige Prüfungen liefern getrennte Zahlen für erlaubte und berechtigungsbedingt ausgeschlossene Treffer, begrenzte Läufe einen ausdrücklich unvollständigen Stand.

## Kommunaler Anwendungsarbeitsplatz

Das optionale Plugin `application-workspace` ergänzt einen Einstieg „Anwendungen“ in der Kopfzeile. Alle angemeldeten Nutzer einer wirksam aktivierten Instanz erhalten denselben instanzweiten Katalog; einzelne Zielanwendungen prüfen ihre Rechte selbst. Die Übersicht `/plugins/application-workspace` verwendet die bestehende Shell ohne Seitenleiste, während die Einstellungsseite das normale Layout behält. Die Studio-Kachel ist fest an erster Stelle und führt nach `/`.

Beim Lesen prüft der Dispatcher Anmeldung, verifizierte Instanz und aktuelle Modulaktivierung. Einstellungen benötigen `application-workspace.settings.read`, Speichern zusätzlich `application-workspace.settings.update`. Der Host bindet `withInstanceDb`, prüft die erwartete Version und schreibt Auditnachweise für Konfiguration und betroffene Kachelkennungen vor dem Commit. RLS erzwingt die Instanzgrenze. Kontextwechsel verwerfen überholte UI-Antworten; Versionskonflikte erhalten den Entwurf. Ein unklarer Schreibausgang erlaubt zuerst eine Ergebnisprüfung, keinen automatischen Wiederholungsversuch.

Der Anwendungsarbeitsplatz wird als externes Paket `@sva/plugin-application-workspace` aus einem eigenständigen Repository konsumiert. Header-Einstieg und Content-only-Layout stammen aus validierten Plugin-Beiträgen; der gemeinsame IconPicker und der instanzgebundene Speicher-/Audit-Adapter bleiben Host-Eigentum. Die bisherige Workspace-Kopie entfällt.

## SSF page save and guarded departure

An SSF editor loads the aggregate and its administrative revision, retains all
page-local drafts across language/tab changes, and submits a complete aggregate
with only owned edited leaves changed. Under the existing SSF advisory transaction
lock, the repository checks the expected revision, validates current state,
sanitizes and captures the committed response. A stale write returns 412 and the
browser retains its draft; no automatic fresh-token retry occurs. Root Default
content commits installation and template edits in one transaction.

Marked editor routes reuse Save/Discard/Stay navigation protection. Voluntary
organisation changes are confirmed before their API mutation; forced auth/context
changes suspend drafts. Root recovery checks platform identity without tenant
organisation reads. See [SSF administration](../development/ssf-v2-inhaltsverwaltung-ui.md).

### Standard Redakteur

Bei erfolgreicher erstmaliger Mandantenanlage schreibt dasselbe SQL-Statement die Rolle `standard_editor`; spätere Core-/Modulabgleiche vergeben ihre redaktionellen Rechte ohne Benutzerzuweisung. Löscht eine autorisierte Person die Rolle, finden spätere Abgleiche keine Zielrolle und erzeugen sie nicht erneut. Der einmalige Bestandsbackfill sperrt konkurrierende Mandanten-/Rollenanlagen, prüft Kollisionen, schreibt atomar Rolle und Grants und invalidiert betroffene Permission-Snapshots. Ein Fehler rollt die Migration zurück. Spätere redaktionelle Mainserver-Actions prüfen den Ressourceninhaber vor Mutation; Push ist dabei eine zusätzliche Action am selben Objekt.

## Aktivierung und Zugangsübertragung

Bei der Aktivierung erzeugt der Tab das Schlüsselpaar. Nach Vorbereitung durch das Gateway exportiert die Person die lokale Datei, bestätigt ihre Verwahrung und sendet den Besitznachweis. Bei einem Ersatz bleiben bestehende Aufzeichnungsfenster ihrer historischen Version zugeordnet. Für eine Übertragung wählt die Person Aufzeichnungen, Versionsgruppe, Ziel und Grund. Der Tab prüft Umfang und Signaturen, entschlüsselt die ausgewählten Inhaltsschlüssel lokal und verschlüsselt jeden für die bestätigte Zielversion. Das Gateway schließt den vorbereiteten Umfang atomar ab. Identische Wiederholungen liefern den bestehenden Beleg.

## Statische Seiten

Studio prüft Varianten-ID und sichtbare Fremdänderungen durch einen aktuellen Read. Es bestätigt den Mutationsausgang durch einen separaten Read derselben ID oder ihrer Abwesenheit. Studio aktualisiert die Zuordnung und Historie nach einem bestätigten Mainserver-Ergebnis. Bei einem Fehler in diesem Schritt zeigt Studio die fehlgeschlagene Aktualisierung an. Die Historie kann Lücken enthalten. Unklare Ausgänge lösen keine automatische Wiederholung aus. [Fachreferenz](../reference/static-pages.md)

## Geplante Push-Benachrichtigungen für Nachrichten

Der Mainserver veröffentlicht sichtbare Nachrichten ab `publishedAt`. Bei einem Entwurf ist kein Versand möglich. Bei „Push jetzt“ veröffentlicht Studio einen bisherigen Entwurf zuerst. Für „Push bei Veröffentlichung“ setzt Studio den Versandtermin auf eine Minute nach der zukünftigen Veröffentlichung. Ein eigener Termin muss in der Zukunft und nach der Veröffentlichung liegen. Der Editor interpretiert die Eingabe in der Studio-Zeitzone und übermittelt einen absoluten Zeitpunkt.

Die News-API prüft `news.pushNotification`. Sie schreibt die Planung als Host-Job in `iam.studio_jobs` und stellt den Auftrag in derselben Datenbanktransaktion mit `run_at` bei Graphile Worker ein. Die Korrelations-ID ist die News-ID innerhalb der Instanz und des Jobtyps. Der Auftrag enthält die Referenzen auf den handelnden Benutzer und seine Zugangsbindung, aber keine Zugangstoken oder Kopie des Artikels.

Eine fehlende Angabe von `pushSchedule` lässt einen bestehenden Termin bestehen. Der Wert `null` storniert ihn. Änderungen am Veröffentlichungszeitpunkt, an Kategorien oder Abholorten sowie Ausblenden und Löschen stoppen einen offenen Auftrag. Studio schreibt die Stornierung vor dem Mainserver-Aufruf fest. Auch bei einem anschließenden Schreibfehler bleibt der Termin gestoppt. Die Redaktion muss ihn neu planen. Während eines laufenden Versands lehnt Studio Änderungen ab.

Der Worker prüft Modulzugang, Zugangsbindung, aktuelle Berechtigungen, Sichtbarkeit, Veröffentlichungszeitpunkt und bisherigen Versand. Ein Prüfsummenvergleich bindet den Auftrag an die freigegebenen Kategorien und Abholorte. Studio nutzt für den Versand die bestehende Mutation `createNewsItem` mit der Nachrichten-ID und `pushNotification: true`. Bei einem geplanten Versand oder nach Freigabe eines Entwurfs liest Studio die sichtbare Nachricht unmittelbar vor dem Schreiben erneut. Bei abweichendem Anbieter, Termin, Zielgruppe oder unvollständig lesbaren Inhaltsblöcken bricht es ab. Der Mainserver schreibt dabei die Nachricht einschließlich ihrer verknüpften Inhalte neu. Zwischen Lesen und Schreiben können parallele Änderungen verloren gehen. Der Zeitstempel `pushNotificationsSentAt` bestätigt den Versandauftrag. Die Zustellung an einzelne Endgeräte kann später erfolgen. Ein unbestätigter Auftrag wird als Fehler angezeigt und nicht automatisch wiederholt. Vor einer Neuplanung ist der Mainserver-Status zu prüfen. Mainserver-Schreibvorgang und Studio-Datenbank bilden keine gemeinsame Transaktion.

## Messstelle aus einem Gerät übernehmen

1. Die Organisation bindet eine freigegebene ThingsBoard-Verbindung. Der Host prüft den Mandanten und die Lesbarkeit der Geräteliste.
2. Der Editor fordert bei Bedarf Kandidaten an. Der Server liest Seiten vollständig und berücksichtigt ausschließlich die vorgesehenen Kanäle. Die Auswahl übernimmt Vorschläge für Name und Position.
3. Das Studio speichert zunächst einen eigenständigen Entwurf mit Idempotenzschlüssel. Anschließend validiert es die gewählte Geräte-ID erneut. Bei einem Fehler bleibt die Messstelle bestehen. Die Zuordnung lässt sich unter Sensorik prüfen.
4. Eine Transaktion überprüft die Revision unter derselben Sperre wie die Inhaltsbearbeitung, verknüpft Gerät und Messstelle und schreibt Historie und Aktivitätsprotokoll. Ein erneuter Abruf desselben Geräts ersetzt nur den letzten Messstand.
5. Die Redaktion speichert zunächst im Studio. Unter Veröffentlichung prüft sie die Unterschiede zum abgerufenen Standort und bestätigt die Übertragung separat. Die bestehende Freigabe bleibt gleich. Bei sichtbaren Stationen müssen Gerät und Kartenexport den Inhalt bestätigen.
6. Die Wasserkarte wird getrennt geöffnet. Angezeigt werden die Anzahl und der Zeitpunkt aus dem Cache. Ein Cache-Eintrag beweist keine abgeschlossene Veröffentlichung eines konkreten Auftrags.
7. Bei der lokalen Demo reserviert der Host den Auftrag unter Revisionsprüfung. Die Kartenkopie protokolliert die Vorgangs-ID vor dem Schreiben, liest das Attribut zurück und erstellt den Export. Das Studio vergleicht den Einzelabruf mit der Bestätigung und dem öffentlichen Cache. Erst dann schreibt es Kartenstand, Historie und Aktivität in einer Transaktion. Bei Zeitüberschreitung bleibt der letzte bestätigte Stand sichtbar. Eine Statusabfrage prüft nur den ursprünglichen Auftrag.

## Veranstaltungsserie bearbeiten

Der Editor liest bei Serien den ursprünglichen Zeitraum aus `recurringSource`. Die Checkbox steuert `repeat` und `recurring`. Der Mainserver ersetzt beim Ändern der Serie die Einzeltermine innerhalb der Schreibtransaktion und lässt die in `recurringExceptions` angegebenen Kalendertage aus. Die Kalendersuche schließt den Zeitraum selbst aus. Eine ausgelassene POI-ID bleibt unverändert, explizites `null` löst die Zuordnung.

Vorlagen werden beim Öffnen des Vorlagenbereichs geladen. Bei der Übernahme erzeugt die Neuanlage eine unabhängige Kopie. Erst das Speichern der Veranstaltung durchläuft den regulären Mainserver-Schreibpfad. Bei Namenskollisionen oder gewechselter Organisation lehnt die Route die Vorlagenänderung ab.
