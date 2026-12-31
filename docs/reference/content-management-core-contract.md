# Content-Management-Core-Vertrag

Der Content-Core ist für lokal im Studio persistierte Inhalte hostgeführt. Bei Mainserver-basierten Inhalten bleibt dagegen der Mainserver fachlich führend; lokale Cores, References, History und Listenprojektionen sind optionale, rekonstruierbare Begleitzustände. Plugins liefern Payload-Schema, UI-Bindings und zusätzliche Validierung, dürfen aber IAM-Semantik oder die jeweilige fachliche Source of Truth nicht umdeuten.

## Core-Felder

Persistente Content-Datensätze führen neben `id`, `contentType`, `title`, `payload`, `status`, `createdAt` und `updatedAt` auch diese hosteigenen Felder:

- `instanceId`
- optional `organizationId`
- optional `ownerUserId`
- optional `ownerOrganizationId`
- `validationState`
- optional `publishedAt`
- optional `publishFrom`
- optional `publishUntil`
- `createdBy`
- `updatedBy`
- `author`
- `historyRef`
- optional `currentRevisionRef`
- optional `lastAuditEventRef`

Nicht ableitbare Bestandswerte werden in der Migration deterministisch befüllt: `validationState` wird `valid`, `historyRef` nutzt die jüngste History-ID oder die Content-ID als Fallback, `currentRevisionRef` folgt initial `historyRef`.

## IAM-Primitive

Content-Operationen verwenden keine groben Schreibrechte mehr. Kanonisch sind:

- `content.read`
- `content.create`
- `content.updateMetadata`
- `content.updatePayload`
- `content.changeStatus`
- `content.publish`
- `content.archive`
- `content.restore`
- `content.readHistory`
- `content.manageRevisions`
- `content.transferOwnership`
- `content.delete`

`content.write`, `content.update` und `content.moderate` sind keine Runtime-Aliase. Bestehende Rollen werden per Migration und Seed-Zuordnung auf die feineren Primitive übertragen.

## Operationsregeln

- Listen und Details prüfen `content.read`.
- Create prüft `content.create` vor Persistenz.
- Titel, Publikationsfenster, sichtbare Autorenanzeige und Validation State prüfen `content.updateMetadata`.
- Die technische Inhaberschaft wird ausschließlich über den getrennten, bestätigungspflichtigen Transferpfad mit `content.transferOwnership` geändert. Ein normales Update akzeptiert weder Owner-Felder noch eine Mainserver-DataProvider-ID.
- Payload-Änderungen prüfen `content.updatePayload`.
- Statuswechsel prüfen zielabhängig `content.publish`, `content.archive`, `content.restore` oder `content.changeStatus`.
- History-Lesen prüft `content.readHistory`.
- Delete prüft `content.delete`.

## Technischer GenericItems-Vollzugriff

Das Modul „Generische Inhalte“ bildet alle Mainserver-`GenericItem`s unabhängig vom `genericType` ab. Dies schließt `FeaturedProject`, `FAQ`, `COCKPIT_CARD` sowie unbekannte oder zukünftige Typkennungen ein. Generische Listen, Details und Mutationen prüfen ausschließlich die jeweilige Action unter `generic-items.*`; zusätzliche Rechte der Fachplugins sind nicht erforderlich.

Die generische Bearbeitung ist ein technischer Vollzugriff und erzwingt nicht die engeren Validierungen der Fachplugins. Reguläre Live-Rollen sollen deshalb keine `generic-items.*`-Actions erhalten.

Für die gemeinsame Inhaltsübersicht deklariert jedes GenericItem-Fachplugin seinen exakten `genericType` im Build-time-Registry-Vertrag. Ein solcher Datensatz erscheint dort ausschließlich unter dem registrierten Fach-Content-Type; nur unbekannte oder nicht übernommene Diskriminatoren fallen auf `generic-items.generic-item` zurück. Diese Klassifikation erfolgt vor der Autorisierung: Fehlende Fachrechte erzeugen in der gemeinsamen Übersicht keinen generischen Ersatz. Der technische Vollzugriff auf alle GenericItems bleibt ausschließlich im eigenständigen Modul „Generische Inhalte“ erhalten.

Der Server liest diese Zuordnung aus einem kleinen Ownership-Modul des aktivierten Plugins und lädt dafür weder React-Flächen noch den Browser-Plugin-Snapshot. Die Mainserver-Fassade akzeptiert nur registrierte GenericItem-Projektionstypen und füllt gefilterte Seiten über weitere Upstream-Seiten auf, bis die angeforderte Seite vollständig oder das Ende erreicht ist. Progressive Folgeseiten setzen den Scan am zurückgegebenen Upstream-Offset fort, statt vorherige Mainserver-Seiten erneut zu laden.

## Geltungsbereiche von Inhaltsrechten

Für Read, Update und Delete gilt der auf `iam.role_permissions.access_scope` gespeicherte Geltungsbereich. Create hat keine Auswahl. Neue Zuweisungen starten mit `all`. Bei einer Änderung per `permissionIds` behalten weiterhin enthaltene Rechte ihre Einschränkung. Eine bewusste Erweiterung erfordert eine explizite Angabe in `permissionAssignments`. Ungültige Kombinationen führen zur Ablehnung der Änderung.

- `own` erfordert die bestätigte persönliche Inhaberschaft.
- `organization` ergänzt die Inhalte der aktiven Organisation. Ohne aktive Organisation gilt nur der persönliche Anteil.
- `all` umfasst die zugänglichen Inhalte derselben Instanz, auch bei unklarer lokaler Zuordnung.

Die Prüfung verwendet `resource.attributes.ownerUserId`, `resource.attributes.ownerOrganizationId`, gegebenenfalls `resource.attributes.organizationId` sowie `context.attributes.actorAccountId`. Der aktive Organisationskontext stammt aus der Sitzung. Die Sichtbarkeit über Zugangsdaten allein genügt für eingeschränkte Rechte in keinem Betriebsmodus. Update und Delete benötigen zusätzlich Read am selben Datensatz. Für die [Inhaberübertragung](./content-ownership-transfer.md) ist außerdem das eigenständige Transferrecht erforderlich.

Create-Anfragen dürfen `organizationId`, `ownerUserId` und `ownerOrganizationId` nicht überschreiben. Der Server leitet den Inhaber aus Konto und aktiver Organisation ab.

## Audit und History

History darf Snapshot- und Diff-nahe Daten für Revisionen behalten. Audit-Events speichern dagegen nur stabile Core-Metadaten wie Content-ID, Content-Type, Action, Actor, Ergebnis sowie Request- und Trace-Korrelation. Studio-ausgelöste Inhabertransfers erfassen Quell- und Ziel-Principal PII-arm und kennzeichnen ihre Abdeckung als `studio_mutations`. Das Audit ist keine vollständige Inhaberhistorie, weil externe Änderungen fehlen können; der aktuelle Datensatz bleibt maßgeblich. Änderungen der sichtbaren Autorenanzeige werden davon getrennt erfasst.

Plugin-Payloads werden nicht als Audit-Rohdaten geschrieben. Payload-Änderungen erscheinen nur als Klassifikation wie `payload_created`, `payload_updated` oder `payload_unchanged`.

Die öffentliche History-Projektion enthält Actor-Anzeige, Aktion, Zeitpunkt, stabile Feld-IDs, Statusübergang und Zusammenfassung sowie `origin = studio` und `coverage = studio_mutations`. Sie gibt `snapshot_json` nicht aus. `mutation_ref` korreliert erfolgreiche Mainserver-Mutationen und verhindert doppelte sichtbare Einträge bei Wiederholungen.

Mainserver-basierte Inhalte erhalten erst nach einer erfolgreichen fachlichen Mutation einen lokalen History-Core und eine gebundene Provider-Referenz. Abgelehnte oder fehlgeschlagene Versuche bleiben ausschließlich im Audit- und Diagnosepfad. Direkte Änderungen außerhalb des Studios werden nicht nachträglich als Studio-History rekonstruiert.

Ein bestätigter Mainserver-Zustand darf auch bei Status `published` ohne fachlichen Veröffentlichungszeitpunkt in den History-Core übernommen werden. Der bestehende External-Content-Pfad kennzeichnet diese Herkunft ausschließlich serverintern über `publicationSource = mainserver`. Anlegen und Aktualisieren ergänzen dabei kein Ersatzdatum; vorhandene echte Veröffentlichungszeitpunkte bleiben erhalten. Die Prüfung des Veröffentlichungsfensters und die idempotente Historienkorrelation gelten weiterhin. Normale Content-Requests können die Herkunft nicht setzen; für lokal gepflegte Inhalte bleibt das Veröffentlichungsdatum bei `published` verpflichtend. Der Mainserver-Vertrag wird dafür nicht verändert.

Ein fehlender History-Core oder eine fehlende Provider-Referenz blockiert weder Liste, Detail noch Bearbeitung eines durch die typspezifische IAM-Action autorisierten Mainserver-Inhalts. `404 not_found` des History-Pfads wird für typisierte Mainserver-Inhalte als leere Studio-History mit der dokumentierten Abdeckung `studio_mutations` behandelt.

## Plugin-eigene Einzelmutationen

Löschen und Schnellstatuswechsel werden über optionale `ContentTypeDefinition.mutations` aus dem validierten Browser-Snapshot ausgeführt. Fachmapping und erlaubte Zielstatus gehören dem Plugin; Action-Prüfung, Zeilenzugriff, Principal-Ermittlung und Ergebnisdarstellung bleiben beim Host. Die bestehenden API-/Servergrenzen für Validierung, Autorisierung und Auditierung gelten weiterhin.

Event-Statuswechsel brechen bei Detailabweichungen mit möglicher Schreibwirkung auf unbeteiligte Felder vor dem Update ab. Bei Orten wird der Status ausschließlich aus `visible` abgeleitet: `false` entspricht Entwurf, `true` veröffentlicht. Der Listenwechsel sendet nur `{ visible }` an `PATCH /api/v1/mainserver/poi/:id`; nach den bestehenden Principal-, Provider- und zielabhängigen Statusberechtigungsprüfungen wird direkt `changeVisibility(recordType: "PointOfInterest")` aufgerufen. Ortsinhalt und Gutscheine werden dabei nicht neu geschrieben. Wenn im Ortseditor nur „Sichtbar“ geändert wurde, nutzt das Speichern denselben gezielten Schreibpfad wie die Liste. Gleichzeitige Inhalts- oder Medienänderungen verwenden weiterhin den regulären Speicherpfad, der `vouchers` auslässt und vorhandene Gutscheine erhält. Die Checkbox liest und schreibt `visible`; das bisherige Mainserver-Feld `active` wird bei Inhaltsupdates erhalten. Scheitert die Sichtbarkeit nach einem erfolgreichen Inhaltsspeichern, meldet der Server `poi_visibility_failed` mit erforderlicher Reconciliation und `details.contentId`. Der Editor zeigt eine lokalisierte Fehlermeldung und merkt sich die angelegte ID, damit ein erneuter Anlegeversuch keine Dublette erzeugt; der bestehende Link öffnet den gespeicherten Ort.

Survey behält Locale-Merge, Statusmapping und zusätzliche Mainserver-Laufzeitfreigabe. Der bestehende IAM-Bulk-Pfad und seine Auswahlgrenzen werden durch Einzelmutationsbeiträge nicht erweitert.

## Mainserver-Suchplugin

Das optionale Modul `search` ergänzt die Kopfzeile um einen Sucheinstieg und stellt `/plugins/search` bereit. Voraussetzung sind die Instanzaktivierung und `search.read`. Diese Permission erlaubt die Suche, erweitert aber nicht die Leserechte eines gefundenen Inhalts. Die bestehende Inhaltsübersicht und deren SQL-Suche bleiben eigenständig nutzbar.

Der erste Umfang umfasst bereits sichtbare, in Meilisearch indexierte Nachrichten, Veranstaltungen, Orte und unterstützte GenericItem-Fachtypen. Touren ohne Studio-Detailvertrag, der eigenständige Index `external_data`, Studio-eigene Inhalte und unsichtbare Mainserver-Datensätze gehören nicht dazu. Suchbegriff, Inhaltstypen, Kategorien, Datenanbieter, Sortierung und Ergebnisseite sind über validierte URL-Parameter wiederherstellbar. Das einzige Suchfeld bleibt im Header, auch mobil; die Ergebnisseite enthält keine zweite Eingabe. Die vorhandene `StudioDataTable` stellt Titel mit Vorschau, Inhaltstyp, Datenanbieter und Kategorien dar. Titel, Inhaltstyp und Datenanbieter werden serverseitig auf der geprüften Treffermenge vor dem Paging sortiert. Die bestehende Studio-Sprache wird über `Accept-Language` weitergegeben; Inhaltstypen werden nach ihren übersetzten Anzeigenamen sortiert. Unvollständige Läufe bleiben entsprechend gekennzeichnet. Kategorie und Inhaltstyp erlauben Mehrfachauswahl; Filter lassen sich einzeln und gemeinsam zurücksetzen.

Meilisearch liefert Kandidaten-IDs und ausschließlich serverintern verwendete Filtermetadaten. Vor der Ausgabe bestimmt Studio den Leseprincipal mit der bestehenden automatischen Credential-Auflösung anhand der Sitzung und Organisationsrichtlinie und lädt die Ressourcen über die vorhandenen autorisierten Mainserver-Detailpfade. Ein erzwungener Organisationsprincipal oder manueller Kontowechsel ist nicht nötig; nach einer Ablehnung wird kein anderer Zugang ausprobiert. Titel, Vorschau, Datenanbieter, Filteroptionen und Links werden ausschließlich aus erlaubten Reads erzeugt. GenericItems werden vor dem Fachzugriff über die bestehende Typregistry eingeordnet. Ein Organisationswechsel verwirft die bisherige Ansicht; nach dem Scan werden Sitzung, aktive Organisation und effektive Permissions nochmals verglichen. Lesen verleiht kein Bearbeitungsrecht.

Nach vollständiger Kandidatenprüfung zeigt die Suche beispielsweise „20 Ergebnisse (+ 30 ohne passende Berechtigung)“. Die zusätzliche Zahl legt bewusst nur die Anzahl berechtigungsbedingt ausgeschlossener Treffer offen. Fehlende Zuordnungen, gelöschte Inhalte oder technische Lesefehler zählen nicht als Berechtigungsablehnung. Bei Zeit- oder Kandidatenlimits bleibt die Zählung als unvollständig gekennzeichnet. Während der laufenden Abfrage erscheint ein Ladezustand; nach einem abgebrochenen Lauf wird kein fortlaufender Hintergrundjob behauptet. Es gibt keine transaktionale Momentaufnahme über die beteiligten Systeme.

Die Einrichtung und technischen Grenzen stehen im [Mainserver-Runbook](../development/runbook-sva-mainserver.md#suchplugin-einrichten).
