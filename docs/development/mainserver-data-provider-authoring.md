# Mainserver-DataProvider-Autorenschaft

## Ziel und Grenzen

Bei Mainserver-Inhalten ist der vom Mainserver am Datensatz gesetzte `dataProvider` der aktuelle Inhaber. Der handelnde Studio-Account bleibt Actor; `actingPrincipalType` bestimmt ausschließlich, ob persönliche oder organisatorische Credentials für die konkrete Mutation verwendet werden. Freie `author`-Texte und lokale Projektionswerte begründen weder Ownership noch eine Principal-Bindung.

`/data_provider.json` liefert inzwischen eine stabile ID im Objektformat `{ "data_provider": { "id": ... } }`. Principal-zu-DataProvider-Bindungen entstehen deshalb vor dem Provider-Write automatisch aus diesem authentifizierten Nachweis. Create-Response oder Same-Credential-Re-Read bestätigen anschließend denselben Content-Inhaber. Listen, Details, Updates, Deletes, Namen und administrative Eingaben sind keine Bindungsevidenz.

## Mutationsvertrag

- Der aktuelle Browser-Client sendet `X-SVA-Mainserver-Contract-Version: 2`, `X-SVA-Acting-Principal-Type: organization|user`, eine Operations-ID und bei Änderungen beziehungsweise Deletes zwingend die nicht autorisierende Kontextbindung. Fehlt sie lokal, lädt der Client das Detail vor der Mutation erneut; liefert auch dieser Read keine Bindung, bricht er fail-closed ab.
- Der Server validiert Actor, aktive Organisation, `contentAuthorPolicy`, Membership, Credentials, Action und Scope erneut.
- Bei globaler Update-Berechtigung darf der Bestandseditor die Credential-Quelle aus einer Projektion ableiten, die exakt zum aktuellen Actor und aktiven Organisationskontext gehört. Für `own` und `organization` bleibt eine exakte Ownership-Bindung erforderlich; auch im globalen Fall autorisiert die Projektion selbst keine Mutation.
- Bei Touren kann die Redaktion unter `org_or_personal` beim Anlegen zwischen persönlichem und organisatorischem Handeln wählen. Beim Öffnen schlägt Studio die für den aktuellen Kontext projizierte Credential-Quelle vor, sofern die Organisation diese Wahl zulässt. Fehlt die Zuordnung, bleibt die Vorauswahl des Sitzungskontexts erhalten.
- Vor dem ersten Write mit einer neuen oder rotierten Credential-Version muss `/data_provider.json` eine nicht leere String- oder Ganzzahl-ID liefern. Fehlt eine aktuelle Bindung und scheitert dieser Nachweis, endet die Mutation fail-closed.
- Beim Inhabertransfer darf der paginierte Zielkatalog einen aktiven Principal mit verwendbaren Credentials, aber fehlender Bindung als `verification_required` anbieten. Erst die ausdrückliche Bestätigung prüft genau dieses Ziel über `/data_provider.json`, zeichnet die Beobachtung auf und löst die Bindung erneut auf. Listenabruf, Suche und Pagination führen keine Identity-Prüfung pro Kandidat aus.
- Eine verifizierte Bindung darf bei einer vorübergehenden Identity-Störung nur für exakt denselben Credential-Fingerprint weiterverwendet werden.
- Pre-Read, Read-Merge-Write, Provider-Write, Status-/Visibility-Zweitschritt, Post-Read, Projection, Audit und Reconciliation verwenden denselben unveränderlichen Credential-Fingerprint.
- Jede bestehende Mutation benötigt einen frischen Same-Credential-Pre-Read. Projection und Cache autorisieren nie eine Mutation.
- Gelöschte, pseudonymisierte oder blockierte Accounts und gelöschte beziehungsweise inaktive Organisationen zählen nicht als aktuelle Binding-Readiness. Ihre automatisch beobachtete Bindung bleibt als historische Referenz erhalten und wird keinem anderen Principal übertragen.
- Meldet die Identity-Prüfung einen Konflikt und gehören alle konkurrierenden aktuellen Bindungen ausschließlich zu endgültig gelöschten Benutzern, löst Studio diesen Zustand im selben Request automatisch auf. Bei einem nach Hard Delete fehlenden Account muss zusätzlich ein unveränderlicher erfolgreicher `user.deleted`-Nachweis in `iam.activity_logs` vorliegen. Archivierte Activity-Logs werden nicht als Löschbeweis akzeptiert. Die alten Bindungen werden `historical`, die bestätigte aktuelle Bindung wird `verified` und die noch nicht an den Mainserver gesendete Mutation läuft weiter.
- Aktive, gesperrte, vorläufig gelöschte, organisatorische oder nicht eindeutig klassifizierbare Konkurrenten verhindern diese Selbstheilung. Studio verändert dann keine Bindung und antwortet weiterhin mit `mainserver_data_provider_identity_conflict`.
- Ein erfolgreicher Provider-Write bleibt fachlich erfolgreich. Fehler in Binding, Journal, Projection oder History erzeugen `reconciliation_required`, aber keinen fingierten Providerfehler.
- Liefert ein Create den DataProvider erst im Same-Credential-Re-Read, wird diese beobachtete ID in Bindung, Mutation-Journal und Audit derselben Operation weitergereicht.
- Für die Kategorieauswahl der Cockpit-Kacheln genügt `cockpit-cards.read` oder `cockpit-cards.create` bei der gefilterten Abfrage mit `dataType=generic_item_cockpit_card`. Die Antwort enthält allgemeine und für Kacheln freigegebene Kategorien. Die ungefilterte Liste und die Verwaltungsansicht benötigen weiterhin `categories.read`.
- Generische Inhalte, FAQ und Cockpit-Kacheln beginnen als Entwurf. Eine sichtbare Neuanlage erfordert zusätzlich `content.publish` für den gewählten Principal. Studio übergibt die Sichtbarkeit beim Create an den Mainserver. Bei Bestandsänderungen verwendet es den gemeinsamen Sichtbarkeitswechsel mit Rücklesen über denselben Principal. Wenn der Mainserver beim Create eine abweichende Sichtbarkeit meldet, verbleibt die Operation im Status `reconciliation_required`.
- Hard Delete persistiert DataProvider und Preimage vor dem Write und verlangt keinen Post-Delete-Read.

Implizite Reads und Hintergrundabgleiche verwenden bei `org_or_personal` persönliche Credentials. Nur `org_only` wählt ohne expliziten Principal organisatorische Credentials. Principal-gebundene Mutation-Refreshes werden in getrennten `user`-/`organization`-Projektionsscopes gespeichert; ein automatischer Full-Refresh darf Zeilen des jeweils anderen Principal-Scopes nicht entfernen.

## Rollout-Schalter

`SVA_MAINSERVER_SCOPE_RESOLVER_MODE` besitzt drei Werte:

- `shadow` ist der Standard. Studio berechnet die automatische exakte Entscheidung, erzwingt aber weiterhin `credential_visible_compatibility`. Kandidaten, Ergebnisunterschiede und Resolvermodus werden im Mutation-Journal, Audit und in der Admin-Diagnose erfasst.
- `automatic` aktiviert exakte `own`- beziehungsweise `organization`-Entscheidungen. Fehlende oder konfliktbehaftete erforderliche Bindungen werden fail-closed abgelehnt und nicht automatisch durch Credential-Sichtbarkeit verbreitert. Vorübergehende Datenbank- oder Identity-Provider-Fehler bei der Bindungsauflösung bleiben als wiederholbare `503`-Antwort erhalten und werden nicht als `403` fehlklassifiziert.
- `compatibility` ist der Rollback. Scope-gebundene Mutationen verwenden wieder ausschließlich den credential-sichtbaren Kompatibilitätsvertrag; Action, Instanz, Principal-Policy, Pre-Read und Mainserver-Autorisierung bleiben verbindlich.

Die getrackten Development-, Staging- und Production-Profile sind nach erfolgreicher Staging-Abnahme auf `automatic` gesetzt. Der Production-Wert wird erst durch den regulären Same-Digest-Rollout wirksam.

Der kanonische Remote-Promote reicht den Wert aus dem getrackten Umgebungsprofil über `compose.yaml` an den App-Service durch. Fehlt der Wert, bleibt der sichere Runtime-Standard `shadow` aktiv.

`SVA_MAINSERVER_ACTING_PRINCIPAL_CONTRACT_MODE` steuert den Transport-Cutover:

- `legacy_compatible` ist der Übergangsstandard. V2-Requests benötigen immer den expliziten Principal. Nur headerlose alte Clients dürfen den Principal deterministisch über den bestehenden policy-gesteuerten Credential-Resolver ableiten.
- `required` lehnt auch headerlose alte Mutationsrequests ohne expliziten Principal ab.

`content.transferOwnership`, `categories.read`, `categories.create`, `categories.update`, `categories.delete` und `tours.update` gehören zu den Standard-Capabilities. Über `SVA_MAINSERVER_CONFIRMED_CAPABILITIES` lassen sich weitere, durch reale Contract-Tests bestätigte Actions ergänzen. Der Mainserver-Vertrag für `tours.update` umfasst `editableTour` und `createTour` mit `id` und `expectedRevision`. Studio übergibt die geänderten Felder direkt, beim Umsortieren auch die IDs der bestehenden Stationen in `tourStops`. Die Revision ist ein SHA-256-Hash des geladenen Bearbeitungsstands. Die Antwort `editorialSnapshot` liefert die neue Revision für den anschließenden Abgleich.

Die effektive Liste wird angemeldeten Studio-Clients über
`GET /api/v1/mainserver/mutation-capabilities` bereitgestellt. UI-Rechte allein schalten keine
unbestätigte Mainserver-Operation frei. `surveys.update` ist nach der Staging-Abnahme eine
Standard-Capability. Statuswechsel erfordern zusätzlich die jeweilige Lifecycle-Berechtigung.
`surveys.delete` und `surveys.moderate` bleiben ohne separate Capability-Freigabe deaktiviert.
Kann der Capability-Vertrag nicht geladen werden, bleiben die betreffenden Aktionen gesperrt.

## Aktivierungsfolge

1. Migration, Bindings, Journal und Projection-Felder mit `SVA_MAINSERVER_SCOPE_RESOLVER_MODE=shadow` ausrollen.
2. In der Mainserver-Autorendiagnose Konflikte, Credential-Rotationen, Shadow-Auswertungen, Shadow-Abweichungen und Reconciliation je Instanz prüfen.
3. Reale Contract-Tests mit persönlichen und organisatorischen Credentials für Create, Same-Credential-Read, Cross-Principal-Update, Status/Visibility und Hard Delete ausführen.
4. Zusätzlich belegen, ob eine DataProvider-ID genau einem Studio-Principal zugeordnet ist. Geteilte IDs sind ein Stop-Gate für das bestehende Konfliktmodell.
5. Erst bei erklärten beziehungsweise behobenen Shadow-Abweichungen `automatic` aktivieren. Development, Staging und Production folgen in dieser Reihenfolge über den regulären Same-Digest-Rolloutprozess.
6. Nach Ablauf offener Browser-Sessions den Principal-Vertrag auf `required` stellen.

Bei unerwarteten Scope-Ablehnungen wird ausschließlich `SVA_MAINSERVER_SCOPE_RESOLVER_MODE=compatibility` zurückgeschaltet. Datenbankmigration, automatische Bindungen, Journal und Diagnose bleiben dabei erhalten und werden nicht zurückgerollt.

## Stabile Identity-ID

Studio vergleicht die stabile ID automatisch mit der aktuellen credential-versionierten Bindung. Gleichheit bestätigt die Bindung; Abweichung erzeugt einen Konflikt und überschreibt keine bestehende Evidenz. Für die vollständige Organisationsliste werden persönliche und organisatorische Credential-Sichten getrennt berücksichtigt; `content_author_policy` begrenzt den Create-Principal, nicht die erforderlichen Read-Sichten. Beim Lesen oder Bearbeiten eines konkreten Inhalts genügt dagegen die aktuelle konfliktfreie Bindung seines tatsächlichen DataProviders zusammen mit dem passenden IAM-Recht: entweder zum eigenen Account oder zur aktiven Organisation. Eine fehlende Bindung der jeweils anderen Sicht darf diesen nachgewiesenen Zugriff nicht blockieren; fremde und nicht nachgewiesene Inhalte bleiben gesperrt. Datenbank- und Identity-Provider-Fehler bleiben wiederholbare Fehler und werden nicht als fehlende Bindung behandelt. Der Kompatibilitätspfad darf erst entfernt werden, wenn alle aktiven Credentials automatisch verifiziert werden können und produktive Metriken keine unerklärten Shadow-Differenzen oder Kompatibilitätsnutzung mehr zeigen.

Im Modus `automatic` ermittelt der Listenabgleich die verifizierten Zuordnungen für den Account und die aktive Organisation unabhängig. Für den Scope `organization` genügt pro Zeile die passende Zuordnung zu einem der beiden Inhaber. Der serverseitige Listenfilter prüft dies vor der Seiteneinteilung. Ältere Listensnapshots werden beim regulären Hintergrundabgleich neu aufgebaut. Bis dahin setzt die Anzeige scope-beschränkter Zeilen eine bereits exakte Inhaberzuordnung voraus. Die expliziten Rolloutmodi `shadow` und `compatibility` verwenden weiterhin die Credential-Sichtbarkeit.

Antwortet der IAM-Detailabruf mit `404/not_found` oder ohne Credential-Quelle, bestimmt Studio den Principal beim Abruf über den typisierten Mainserver-Endpunkt. Wenn persönliche und organisatorische Credentials im aktiven Kontext zulässig sind, kann Studio bei einem principalbezogenen Fehlschlag einmal den anderen zulässigen Principal prüfen. Ohne bekannte Credential-Quelle gilt eine explizite Jobs-Auswahl für den gesamten Abruf. Der Endpunkt prüft das typspezifische Leserecht bei jedem Abruf. Bei Projekten mit explizitem Principal gilt dafür die verifizierte DataProvider-Bindung. Vorübergehende Fehler der Credential- oder Berechtigungsprüfung kommen als technische Fehler zurück. Eine Berechtigungsablehnung oder ein technischer Fehler der IAM-Abfrage beendet den Abruf.

### Anlassbezogene Selbstheilung nach Account-Hard-Delete

Die Selbstheilung ist kein allgemeiner Rebind und benötigt keine Admin-Oberfläche. Sie wird ausschließlich durch einen betroffenen Mutationsversuch nach einer frischen erfolgreichen `/data_provider.json`-Prüfung ausgelöst. Observation und Reconciliation nehmen in derselben Reihenfolge zuerst den instanzgebundenen Principal-/Credential-Lock und danach den DataProvider-Lock. Anschließend liest Studio alle aktuellen Konfliktbindungen und die Benutzer-Lifecycle-Zustände mit einem frischen Datenbank-Snapshot erneut. Nur wenn der aktuelle Benutzer aktiv und jeder andere beanspruchende Benutzer endgültig gelöscht ist, werden die konkurrierenden Zeilen mit `superseded_at` historisiert und die exakte aktuelle Zeile verifiziert. Ein fehlender Account gilt dabei nur zusammen mit dem tenantgebundenen, erfolgreichen und unveränderlichen `user.deleted`-Auditnachweis als abgeschlossener Hard Delete; bloße Dateninkonsistenz bleibt fail-closed.

Die Zeilen werden nicht gelöscht. Studio setzt sie auch nicht auf `revoked`, weil eine lokale Account-Löschung keinen externen Widerruf der Mainserver-Credentials beweist. Eine später erneut auftretende widersprechende aktive Evidenz erzeugt deshalb wieder einen Konflikt. Strukturierte Logs unterscheiden `resolved` und `not_resolved` mit technischem Grundcode, DataProvider-ID, Credential-Fingerprint und Anzahl historisierter Zeilen; E-Mail, Benutzername, Secrets und rohe Identity-Antwort bleiben ausgeschlossen.
