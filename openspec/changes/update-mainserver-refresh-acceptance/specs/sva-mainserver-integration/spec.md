## MODIFIED Requirements

### Requirement: Mainserver-Projektionsrefresh stellt partielle Snapshots progressiv bereit

Das System MUST die gültigen Zeilen jeder erfolgreich geladenen Seite innerhalb der Schutzgrenze transaktional persistieren und einen erstmaligen Typ-Snapshot nach der ersten erfolgreich persistierten Seite als partiell lesbar bereitstellen, während weitere Seiten im Hintergrund geladen werden.

Der Host MUST das tatsächliche Quellenende anhand der Quellantwort feststellen. Nur wenn er alle Quellseiten unter Beachtung der für die Quelle geltenden Schutzgrenzen verarbeitet, dabei keine ungültigen Quellzeilen übersprungen hat und die weiterhin führende `refresh_run_id` atomar bestätigt, darf er fehlende IDs bereinigen und die endgültige Trefferzahl sowie den Zeitpunkt des vollständigen Abgleichs bestätigen.

Der persistierte Sync-State MUST die Zustände `empty`, `partial_running`, `partial_failed`, `complete_fresh`, `complete_refreshing` und `complete_failed` unterscheiden und mindestens Refresh-Run-ID, Phase, abgeschlossene Seite, verfügbare Anzahl, Finalitätskennzeichen und den letzten sicheren Page-Fehler führen. Bei einem beendeten unvollständigen Lauf MUST der vorhandene kontext- und typbezogene Sync-State den Abschlussgrund, eine erkannte Kürzung und die Anzahl übersprungener ungültiger Zeilen ausweisen. `isSyncRunning=false`, `isTotalFinal=false` und ein fehlendes `totalCount` kennzeichnen diesen Abschluss in der Listenantwort. Der Zeitpunkt des letzten vollständigen Abgleichs bleibt erhalten.

#### Scenario: Refresh beginnt für einen vollständigen vorhandenen Snapshot

- **GIVEN** ein vollständiger lesbarer Snapshot existiert
- **WHEN** ein neuer Refresh beginnt
- **THEN** wechselt sein Zustand auf `complete_refreshing`
- **AND** bleiben die vorhandenen Zeilen lesbar
- **AND** erhält der Lauf eine neue scope-isolierte `refresh_run_id`

#### Scenario: Erster Refresh ist angenommen und die erste Seite steht noch aus

- **GIVEN** für den autorisierten Inhaltstyp wurde ein erster Refresh angenommen und es liegen noch keine Projektionszeilen vor
- **WHEN** der Benutzer die Liste mit explizitem Typfilter abruft, während die erste Mainserver-Seite aussteht
- **THEN** antwortet der reguläre Listenabruf ohne Warten auf die Seite mit HTTP 200, `data: []`, `pagination.total=0`, `availableCount=0`, `isTotalFinal=false` und dem laufenden Typzustand
- **AND** fehlt `totalCount`
- **AND** bleiben bereits verfügbare und aktuell autorisierte Zeilen anderer angefragter Typen in der gemeinsamen Übersicht lesbar

#### Scenario: Erster Snapshot wird partiell lesbar

- **GIVEN** noch kein vollständiger Snapshot existiert
- **WHEN** die erste nichtleere Seite erfolgreich persistiert wurde
- **THEN** wechselt der Zustand auf `partial_running`
- **AND** entsprechen `available_count` und `completed_page` dem persistierten Fortschritt
- **AND** bleibt `is_total_final = false`

#### Scenario: Erste Seite eines erstmaligen Refreshs ist persistiert

- **GIVEN** für einen Mainserver-Inhaltstyp existiert noch kein vollständiger Snapshot
- **WHEN** die erste nichtleere Seite erfolgreich persistiert wurde
- **THEN** liefert `GET /api/v1/iam/contents` die autorisierten Zeilen dieser Seite aus
- **AND** kennzeichnen die Metadaten den Snapshot als partiell und den Refresh als laufend
- **AND** blockiert ein expliziter Typfilter die bereits vorhandenen Zeilen nicht mit einem Missing-Snapshot-Fehler

#### Scenario: Spätere Seite schlägt fehl

- **GIVEN** mindestens eine Seite eines Typ-Refreshs wurde erfolgreich persistiert
- **WHEN** eine spätere Seite fehlschlägt
- **THEN** bleiben die erfolgreich persistierten Zeilen als partieller Snapshot lesbar
- **AND** kennzeichnen die Sync-Metadaten den letzten Page-Fehler und die unvollständige Gesamtmenge
- **AND** führt der Host keinen abschließenden Löschabgleich gegen die unvollständige Quellmenge aus

#### Scenario: Letzte Seite schließt den Snapshot ab

- **GIVEN** die Quelle ist nachweislich erschöpft und alle Quellzeilen dieses Typ-Refreshs wurden ohne Kürzung oder ungültige Zeilen verarbeitet
- **WHEN** der Host den Lauf finalisiert
- **THEN** führt er den Löschabgleich für nicht mehr vorhandene Quellzeilen aus
- **AND** markiert den Snapshot als vollständig und frisch
- **AND** liefert eine endgültige Trefferzahl und Pagination-Metadaten

#### Scenario: Ältere Refresh-Generation erreicht verspätet das Ende

- **GIVEN** ein neuerer Lauf oder ein gezieltes Mutation-Update hat die führende `refresh_run_id` eines Scopes ersetzt
- **WHEN** eine ältere Reconciliation ihre letzte Seite verarbeitet
- **THEN** darf sie weder den Snapshot finalisieren noch Projektionszeilen löschen
- **AND** beendet sie sich ohne weitere Zustandswirkung

#### Scenario: Gezieltes Mutation-Update trifft während Reconciliation ein

- **GIVEN** eine Reconciliation desselben Projektions-Scopes läuft
- **WHEN** ein gezieltes Mutation-Upsert oder Identity-Delete beginnt
- **THEN** invalidiert der Host die ältere Reconciliation-Generation vor der lokalen Änderung
- **AND** kann der ältere Lauf die gezielte Änderung weder überschreiben noch beim Finalisieren löschen

#### Scenario: Mainserver bestätigt einen leeren Typ

- **GIVEN** die erste Quellseite ist bereits vor der Validierung leer und es wurden keine Datensätze gekürzt oder verworfen
- **WHEN** der Mainserver zugleich belastbar `hasNextPage = false` meldet
- **THEN** finalisiert der Host einen vollständigen leeren Snapshot
- **AND** behandelt er die leere Seite nicht als unbekannten oder dauerhaft partiellen Zustand

#### Scenario: Paginierte Standortquelle erreicht 5.000 Einträge

- **WHEN** nach 5.000 Einträgen die ursprüngliche Seiteninformation der Quelle eine weitere Seite anzeigt
- **THEN** setzt der Host den paginierten Slim- oder Tourenabgleich bei nachweisbarem Seitenfortschritt fort
- **AND** bei fehlendem Fortschritt oder Erreichen der Legacy-Grenze bleibt der Lauf unvollständig und vorhandene Zeilen bleiben erhalten
- **AND** bei genau 5.000 gültigen Einträgen mit nachgewiesenem Quellenende darf der führende Lauf vollständig abschließen
- **AND** bleibt die Gesamtauswahl bei einem unvollständigen Lauf oder bei erreichter Auswahlgrenze gesperrt

#### Scenario: Eine einzelne unpaginierte Antwort überschreitet die Schutzgrenze

- **GIVEN** Umfragen oder statische Seiten werden in einer einzelnen Quellantwort geliefert
- **WHEN** der Host die 5.000er-Grenze anwendet
- **THEN** bestimmt er vor der lokalen Kürzung, ob dadurch Einträge entfallen
- **AND** bei 5.001 gültigen Einträgen kennzeichnet er den Lauf als beendet und unvollständig und erhält bereits gespeicherte IDs jenseits der Grenze
- **AND** bei genau 5.000 gültigen Einträgen mit bestätigtem Quellenende darf der führende Lauf vollständig abschließen

#### Scenario: Ungültige Zeilen und erschöpfte Quelle

- **GIVEN** eine Zwischenseite enthält ausschließlich ungültige Datensätze und die Quellantwort weist eine weitere Seite aus
- **WHEN** die letzte Quellseite sowohl gültige als auch ungültige Einträge enthält
- **THEN** verarbeitet der Host die Folgeseite, persistiert die gültigen Zeilen und zählt die übersprungenen ungültigen Zeilen aller Seiten
- **AND** beendet er den Lauf als unvollständig mit der Anzahl ungültiger Zeilen und erhält frühere Projektionszeilen
- **AND** bleibt `selection=all` bei jedem unvollständigen Bestand gesperrt
- **AND** meldet der nächste Listenabruf sowohl nach einem durch ungültige Zeilen als auch nach einem durch die Schutzgrenze bedingten unvollständigen Abschluss diesen Stand, ohne sofort denselben Abgleich zu starten
- **AND** eine durch den Mainserver ausdrücklich bestätigte Einzel-Löschung bleibt über den bestehenden Schreibpfad wirksam

#### Scenario: Ein angenommener Lauf wird durch einen Prozessneustart unterbrochen

- **GIVEN** der Host hat die Annahme eines Laufs bestätigt
- **WHEN** der Prozess vor der ersten Quellantwort oder nach dem Speichern einer Teilseite endet
- **THEN** kann der Host den unterbrochenen Lauf nach dem Neustart anhand des persistierten typ- und kontextbezogenen Zustands erkennen und über die bestehende Koordination erneut starten
- **AND** bleiben zuvor gespeicherte, aktuell autorisierte Zeilen lesbar
- **AND** kann der unterbrochene Lauf nach Übernahme durch eine neue Generation weder Daten bereinigen noch deren Zustand abschließen

### Requirement: Hot-Refresh priorisiert die neuesten Inhalte

Das System MUST bei einem manuellen oder interaktiven Refresh zuerst die neueste Projektionsseite jedes angefragten upstream-paginierbaren Inhaltstyps laden und persistieren. Die vollständige Reconciliation MUST anschließend entkoppelt im Hintergrund fortgesetzt werden, sofern sie nicht bereits anderweitig läuft. Für Surveys MUST der einzelne vollständige Upstream-Abruf als typspezifische Hot-Phase gelten. Im Standardbetrieb MUST der manuelle `POST /api/v1/iam/contents/refresh` für einen angeforderten Lauf die erfolgreiche Annahme melden, sobald sie im jeweiligen Kontext nachvollziehbar ist, ohne die erste Mainserver-Seite abzuwarten. Die Hot-Phase ist erst erfolgreich, wenn die priorisierten Seiten aller angefragten Typen erfolgreich persistiert wurden. Der normale Listenabruf MUST diesen Fortschritt pro Typ erkennen lassen.

#### Scenario: Redakteur startet einen Refresh

- **WHEN** ein Redakteur die Aktualisierung mehrerer Inhaltstypen startet
- **THEN** lädt der Coordinator in der Hot-Phase zuerst die neueste Seite jedes angefragten Typs
- **AND** persistiert jede erfolgreiche Seite sofort
- **AND** antwortet der manuelle POST im Standardbetrieb schon bei Annahme mit HTTP 200 und `accepted` oder bei bereits laufender Arbeit mit `already_running`
- **AND** wenn die erste Seite fünf simulierte Minuten aussteht, erhält der Aufrufer diese Antwort bereits vor der Freigabe der Seite
- **AND** führen wiederholte Klicks und parallele Listenabfragen für denselben Typ und Berechtigungskontext den begonnenen Lauf nur einmal aus
- **AND** sobald die priorisierten Seiten aller angeforderten Typen erfolgreich gespeichert sind, ist der Hot-Erfolg über die Liste sichtbar, auch wenn spätere Seiten noch ausstehen

#### Scenario: Reconciliation läuft nach der Hot-Phase weiter

- **GIVEN** die Hot-Phase wurde erfolgreich abgeschlossen
- **AND** ältere Quellseiten müssen noch geprüft werden
- **WHEN** der interaktive Request bereits beantwortet wurde
- **THEN** setzt ein entkoppelter Lauf die vollständige Reconciliation fort
- **AND** bleiben die Ergebnisse der Hot-Phase währenddessen lesbar

#### Scenario: Frischer Stand erfordert keinen neuen Lauf

- **GIVEN** alle angefragten Typen sind frisch und es wurde kein neuer Lauf erzwungen
- **WHEN** ein berechtigter Benutzer manuell aktualisiert
- **THEN** darf der Host HTTP 200 mit `completed` und dem vorhandenen Stand ohne neuen Mainserver-Abruf liefern

#### Scenario: Rollback-Modus wartet auf das Laufende

- **GIVEN** `SVA_CONTENT_PROJECTION_HOT_COMPLETION_ENABLED=false`
- **WHEN** ein manueller POST einen Abgleich auslöst oder einen laufenden Abgleich übernimmt
- **THEN** antwortet der Host erst nach dessen Laufende mit dem tatsächlichen Ergebnis und typbezogenen Zustand
- **AND** bei einem fehlgeschlagenen Lauf erhält der Aufrufer `failed`
- **AND** ist ein abgeschlossener unvollständiger Lauf über seine Metadaten erkennbar

#### Scenario: Start und Zugangswiederherstellung verwenden ihre bestehenden Verträge

- **WHEN** der Sessionaufbau den Refresh anstößt oder ein gesonderter Wiederherstellungsaufruf Zugangsdaten prüft
- **THEN** bleiben die bestehenden Start-, Autorisierungs-, Abschluss- und Fehlerbedingungen des jeweiligen Pfads wirksam
- **AND** setzt ein bestätigter Wiederherstellungserfolg weiterhin das Ergebnis der Zugangswiederherstellung voraus

### Requirement: Content-list projection SHALL preserve its contract across internal module boundaries

The host-side content-list projection SHALL apply the public content-list and Mainserver refresh contracts consistently across its internal modules. These contracts govern authorization, account isolation, snapshots, refresh acceptance and completion, retries, errors and mutation follow-up.

Für Lesescope und Antwort nach einem bestätigten Schreibvorgang gelten die redaktionellen IAM- und Mainserver-Verträge. Bei mehreren erforderlichen Quellsichten SHALL Studio die Vollständigkeit erst nach erfolgreichem Abschluss aller erforderlichen Sichten bestätigen.

#### Scenario: Read projection remains account- and permission-isolated

- **GIVEN** two requests differ in actor account, active organization, effective permission or credential context
- **WHEN** Studio resolves and reads their Mainserver-backed content projections
- **THEN** it uses the existing distinct projection and sync-state scopes
- **AND** it does not reuse rows, refresh progress or authorization decisions across those contexts

#### Scenario: Snapshot and refresh behavior remains stable

- **GIVEN** a projection snapshot is fresh, stale, partial, running, failed or missing
- **WHEN** Studio handles a filtered or unfiltered content-list request
- **THEN** it serves the currently authorized available rows for that context with the completeness and progress defined by the public list contract
- **AND** an authorized GET for a type whose initial refresh is running returns HTTP 200 with a provisional empty list and the running type state while the first source page is outstanding
- **AND** if the source fails before any snapshot is available for that type, its type-filtered GET returns the classified error
- **AND** standard manual acceptance, successful persistence of the prioritized pages and completion of reconciliation remain distinguishable across module boundaries
- **AND** generation checks, retry ordering and the rollback mode that waits for the run to end apply across these modules

#### Scenario: Mutation follow-up remains non-destructive

- **GIVEN** a Mainserver create, update or delete has already succeeded
- **WHEN** the targeted projection follow-up writes, removes, retries or fails
- **THEN** it uses the same account-aware target key and source identity as the full projection path
- **AND** it does not reinterpret the confirmed Mainserver mutation as failed
- **AND** periodic reconciliation remains the recovery path

#### Scenario: Internal failures remain fail-closed and observable

- **GIVEN** permission resolution, actor resolution, schema compatibility, DataProvider binding or Mainserver loading fails
- **WHEN** the projection runtime classifies the failure
- **THEN** it returns or records the existing deterministic error identity
- **AND** it adds no permissive Principal, credential or authorization fallback
- **AND** logging remains limited to the existing technical context
