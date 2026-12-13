# Inhaber von Inhalten übertragen

## Mainserver-Transfer

Studio überträgt Inhalte über die dedizierte GraphQL-Mutation `transferContentOwnership` an der konfigurierten Mainserver-Schnittstelle der Instanz. Die Mutation ändert gezielt die Inhaberzuordnung. Der Mainserver führt abhängige Provider-Zuordnungen und externe Referenzen transaktional nach und erhält die bestehenden Inhaltsdaten und IDs. Studio verwendet den Zugang des autorisierten persönlichen oder organisatorischen Principals. [Mainserver-Vertrag in SVA-1790](https://tpwd.atlassian.net/browse/SVA-1790)

## Fachlicher Vertrag

Der aktuelle Inhaber eines Mainserver-Datensatzes ist dessen aktuell gelesener DataProvider. Audit und Historie können Transfers erläutern, sind wegen möglicher externer Änderungen aber nie die Quelle für die aktuelle Anzeige. Bei lokalen Studio-Inhalten ist genau ein persönlicher Account oder eine Organisation als Owner gespeichert.

Normales Bearbeiten und Speichern ändert den Inhaber nicht. Auch ein abweichender Mutationsprincipal („Bearbeiten als“) ist keine Übertragung.

Die wirksame Permission `content.transferOwnership` ist die einzige fachliche Freigabe für eine Übertragung. Mit Scope `all` darf der Actor jeden für ihn sichtbaren und vom Typvertrag unterstützten Inhalt übertragen. Derselbe globale oder kanonisch unscoped Permission-Kandidat muss dabei auch alle Resource-ID-, Organisations- und ABAC-Bedingungen erfüllen; verschiedene Grants werden nicht zu einer Freigabe kombiniert. Der bisherige Inhaber muss dafür weder aktiv noch im Studio eindeutig an einen Principal gebunden sein und benötigt keine verwendbaren Credentials. Bei `own` oder `organization` bleibt eine eindeutige Bindung erforderlich, soweit sie den jeweiligen Source-Scope nachweist.

## Bedienung

Im Bearbeitungsmodus steht der Bereich **Inhaber** am Anfang des ersten fachlichen Tabs. Er zeigt den aktuellen Inhaber und den dauerhaften Save-Hinweis. Nutzer mit wirksamem `content.transferOwnership` können **Inhalt übertragen** wählen, persönliche Accounts und Organisationen in einem gemeinsamen Feld suchen und den Wechsel nach einer Auswirkungsprüfung ausdrücklich bestätigen. Die Account-Suche läuft über den tenantgebundenen Keycloak-Provider und kann Namen oder E-Mail-Adressen als Suchschlüssel verwenden. Der Server übernimmt ausschließlich aktive, nicht technische und lokal derselben Instanz zugeordnete Accounts; E-Mail-Adressen werden nicht in der Trefferliste ausgegeben.

Ohne Suchtext lädt die Auswahl weiterhin eine lokale erste Account-Seite. Ein Keycloak-Ausfall verhindert deshalb nicht das Öffnen der Auswahl. Schlägt eine eingegebene Account-Suche fehl, wird der technische Fehler kenntlich gemacht und nicht als abschließend leere Treffermenge dargestellt. Erreicht eine sehr breite Suche die feste Scan-Grenze, bleiben bereits bestätigte Treffer sichtbar und die Auswahl fordert dazu auf, den Suchbegriff weiter einzugrenzen.

Die Ermittlung und Anzeige des aktuellen Inhabers ist von der Transferberechtigung getrennt. Der Autorisierungs-Endpunkt liefert deshalb auch ohne wirksames `content.transferOwnership` den frisch gelesenen Inhaberstatus mit `canTransfer: false`. Bei Baustellen und Stellenanzeigen prüft Studio davor das jeweilige Fachleserecht am konkreten Datensatz. Die Inhaberanzeige steht auch für im Editor sichtbare Typen zur Verfügung, etwa für Surveys, deren Transfervertrag noch nicht unterstützt wird; nur Zielsuche und Transfer bleiben dort deaktiviert.

Die Zielauswahl enthält nur aktive Principals derselben Instanz. Für Mainserver-Inhalte werden verwendbare Credentials verlangt. Ist deren aktuelle DataProvider-Bindung bereits eindeutig und konfliktfrei, ist das Ziel direkt bereit. Fehlt nur die gespeicherte Bindung, bleibt das Ziel auswählbar und wird mit dem Hinweis gekennzeichnet, dass die DataProvider-Zuordnung beim bestätigten Transfer sicher geprüft wird. DataProvider-IDs oder Credentials können nicht frei eingegeben werden.

Diese Prüfung erfolgt anlassbezogen: Erst nach ausdrücklicher Bestätigung lädt der Server für genau das ausgewählte Ziel `/data_provider.json`, speichert die authentifizierte Beobachtung konfliktbewusst und löst das Ziel erneut auf. Blättern und Suchen in der Zielauswahl erzeugen daher keine externen Identity-Aufrufe je Treffer. Liefert die Prüfung keine verwendbare Identität oder einen Konflikt, erfolgt kein Mainserver-Write.

Die serverseitige Typmatrix begrenzt die Übertragung auf unterstützte Inhaltstypen.

Nach Erfolg wird zuerst eine Bestätigung angezeigt und der Inhaber aktualisiert. Geht durch den Transfer der Detailzugriff verloren, führt das Studio kontrolliert in die Inhaltsübersicht zurück.

Der Transfer-Nachlauf prüft die Leseberechtigung des ausführenden Kontos anhand des bestätigten neuen Inhabers. Bei weiter bestehendem Zugriff liest Studio den betroffenen Datensatz mit den Zugangsdaten des bisherigen Kontexts und aktualisiert dessen Listeneintrag zusammen mit dem Eintrag des Empfängers. Bei entfallenem Zugriff entfernt Studio die bisherige Kopie. Bei einem technischen Fehler bleibt der Nachlauf im Journal zur Prüfung offen. Ein Wiederanlauf verwendet den dort gespeicherten ursprünglichen Konto- und Credential-Kontext. Dafür ist kein vollständiger Neuabgleich des Inhaltstyps erforderlich.

## Statische Seiten

Im Plugin **Statische Seiten** steht der Inhaberbereich im Tab **Verwaltung**. Studio prüft `content.transferOwnership` im geltenden Quell-Scope und überträgt die Zuordnung aller Varianten eines Seitenschlüssels in einer lokalen Transaktion. Der HTML-Vertrag liefert keinen DataProvider für diese Ressource. Die bestätigten Varianten-IDs bleiben an den Mainserver-Zielkontext gebunden. Beim ersten Zuordnen eines nicht zugeordneten Altbestands ist der Scope **Alle** erforderlich. [Statische Seiten im Studio](./static-pages.md)

## Mehrere Inhalte übertragen

In der Studio-Inhaltsübersicht lässt sich die Liste nach einer direkt zugeordneten Mainserver-Kategorie filtern. Die Kategorieauswahl setzt die Leseberechtigung für Kategorien voraus. Unterkategorien sind separat auswählbar. Studio übernimmt die IDs tatsächlicher Kategoriezuordnungen aus der Mainserver-Liste und prüft sie vor der Seiteneinteilung. Bei älteren Listenständen stehen die IDs nach der nächsten Inhaltssynchronisierung zur Verfügung. Kategorienamen und freie Zusatzfelder ändern die Treffermenge nicht.

In den Fachlisten für Baustellen und Stellenanzeigen öffnet **Inhalte übertragen** die Sammelauswahl mit dem jeweiligen Inhaltstyp. **Zur Übersicht** führt zurück in die Fachliste.

Wer über die Transferberechtigung verfügt, kann **Inhalte zur Übertragung auswählen** öffnen. Die Auswahl bleibt beim Blättern erhalten. **Treffer auf allen Seiten auswählen** erfasst die gefilterte Liste über alle Seiten für unterstützte Inhaltstypen mit einem passenden Mainserver-Zugang. Studio prüft beim Transfer die Berechtigung für jeden Inhalt. Bei einem unvollständigen Listenstand oder wenn das Listenlimit von 5.000 Einträgen pro Inhaltstyp erreicht ist, bleibt die Auswahl auf einzelne sichtbare Inhalte beschränkt. Studio zeigt den Grund an. Einzelne Treffer lassen sich abwählen. Eine Änderung der Filter setzt die Auswahl zurück. Bei **Auswahl übertragen** werden die ausgewählten Inhalte festgeschrieben. Nach der Zielauswahl bestätigt der Benutzer die Übertragung.

Studio zeigt das Ergebnis je Inhalt an. **Im Abgleich** umfasst unbestätigte Transfers und bestätigte Mainserver-Transfers mit offenem Studio-Nachlauf. **Status aktualisieren** liest das Transferjournal. **Ergebnis schließen** blendet einen offenen Auftrag aus. Mit **Offenen Auftrag anzeigen** lässt er sich wieder öffnen. Nach einem Neuladen im selben Browser-Tab kann **Auftrag fortsetzen** die noch nicht begonnenen Übertragungen ausführen. Bereits angestoßene Übertragungen werden anhand des Journals geprüft. Findet Studio dort keinen Eintrag, kann der Benutzer den Einzeltransfer mit derselben Vorgangs-ID fortsetzen. Der Server prüft die ID unter derselben Inhaltssperre, bevor er einen Transfer ausführt. Die auftragsbezogene Auswahl ist an das Browser-Tab, den Account, die Instanz und den Organisationskontext gebunden.

## Unterstützte Typen

| Inhaltstyp | Inhaberübertragung im Studio |
| --- | --- |
| Nachrichten, Veranstaltungen, Orte | Über den gemeinsamen Mainserver-Transfer |
| Eigenständige GenericItems, FAQ, Cockpit-Karten, Projekte, Baustellen, Stellenanzeigen | Über den gemeinsamen Mainserver-Transfer unter dem registrierten Fachtyp |
| Gutscheine | Gemeinsam mit dem übertragbaren Einlöseort. Gemischte Inhaber blockieren den gemeinsamen Transfer. |
| Touren und Umfragen | Sobald die dedizierte Mainserver-Mutation den jeweiligen Ressourcentyp unterstützt |
| Statische Seiten | Über die Studio-Zuordnung für die gesamte Variantenfamilie |
| Legacy SurveyPolls und Batch-Importe | Kein redaktioneller Studio-Transfer |

Die Konflikt-Changes `add-mainserver-user-conflict-reconciliation` und `auto-reconcile-deleted-user-data-provider-conflicts` pflegen Principal- und DataProvider-Bindungen. Sie übernehmen keine Content-Transfersemantik. Der Transfer konsumiert ausschließlich deren eindeutiges, aktuelles Binding-Ergebnis; eine noch fehlende Zielbindung darf er vor dem Write über denselben authentifizierten Beobachtungsvertrag erzeugen.

## Fehler und Abgleich

Nach einem vom Mainserver bestätigten Transfer übernimmt der Studio-Nachlauf den Ziel-Principal in `iam.contents` und dokumentiert den Inhaberwechsel in der Content-Historie, sofern die frisch gelesene Zeile dessen DataProvider-Bindung bestätigt. Organisationszuordnung, persönlicher Owner und Organisations-Owner werden zusammen korrigiert. Bei älteren Projekten mit zwei verschiedenen Core-Referenzen werden beide Einträge nachgeführt, bevor der Journalvorgang als abgeglichen gilt. Dies gilt auch, wenn der Core-Eintrag beim unmittelbaren Nachlauf erstmals gebunden oder ein zurückgestellter Abgleich wiederholt wird. Beim Wiederanlauf führt der Nachlauf nur den Inhaber nach und ordnet späteren Inhalt nicht rückwirkend dem Transfer zu. Ein späterer bestätigter Transfer desselben Provider-Datensatzes verhindert, dass ein verspäteter älterer Nachlauf den neueren Inhaber überschreibt; fehlt die Historie des älteren Vorgangs, bleibt er zur Prüfung offen. Solange ein späterer Transfer noch `pending` oder `unknown` ist, bleibt der ältere Nachlauf auch mit vorhandener Historie offen. Scheitert der spätere Transfer, kann die ältere Owner-Reparatur erneut versucht werden. Die persönliche Autorenanzeige bleibt erhalten, sofern ihr Modus für den neuen Inhaber zulässig ist; im Organisationsmodus gilt der Name der bestätigten Zielorganisation. Ist ein bisheriger Anzeigemodus nach dem Wechsel nicht mehr zulässig, gilt die frisch gelesene Autorenanzeige des Providers. Fehlt beim Wiederanlauf eine bestehende Core-Referenz, bleibt der Vorgang im Abgleich, damit der aktuelle Inhalt nicht als Teil des alten Transfers historisiert wird. Bei fehlender oder abweichender Inhaberbindung bleibt der Vorgang ebenfalls im Abgleich. Eine Wiederholung des Nachlaufs löst keinen zweiten Provider-Transfer aus.

Projektänderungen können über die Core-ID oder die Provider-ID adressiert werden. Eine ältere Projekt-Core-ID wird über ihre Provider-ID zuerst auf die kanonische `GenericItem`-Referenz aufgelöst; die Legacy-Referenz bleibt Rückfall, falls kein kanonischer Core vorhanden ist. Der Projekt-Route erstellt oder aktualisiert den gefundenen Core mit dem vollständigen Projektinhalt und belegt den erfolgreichen lokalen Schritt unter der Journal-Operations-ID, auch wenn die Create-Referenz einen anderen Idempotency-Key verwendet. Bei einem Lesefehler an einer vorhandenen Core-Referenz bleibt der Nachlauf offen. Der allgemeine Projektionsnachlauf überspringt diesen Core nur, wenn der Journalvorgang die vollständige lokale Aktualisierung bestätigt. Andernfalls bleibt der Vorgang im Abgleich, statt den vollständigen Inhalt mit einer verkürzten Listenprojektion zu überschreiben.

Fehlende Permission, ungültige Ziel-Principals, fehlende Ziel-Credentials, eine nicht erreichbare Zielidentität und widersprüchliche Zielbindungen werden vor dem Provider-Write abgelehnt. Der aktuelle Quell-DataProvider stammt aus einem frischen Read mit den Credentials des autorisierten Actors. Eine eindeutige Studio-Principal-Bindung des bisherigen Inhabers dient nur der Anzeige und dem Audit und ist mit Scope `all` keine Vorbedingung. Der kanonisch ebenfalls globale unscoped Legacy-Grant bleibt dabei zu `all` kompatibel. Der Transferpfad erzwingt die exakte Scope-Auswertung; Kompatibilitäts- und Shadow-Modi dürfen `own` oder `organization` weder bei fehlenden noch bei inaktiven Quell-Principals erweitern. Anzeige und Audit unterscheiden eine regulär fehlende Bindung (`unresolved`) von einem technischen Fehler der Anreicherung (`failed`), ohne die Transferaktion bei globaler Berechtigung zu sperren. Ist der Ausgang nach einem Timeout weder über Ziel- noch Actor-Credentials eindeutig feststellbar, meldet das Studio `reconciliation_required`; der Vorgang darf dann nicht als sicher fehlgeschlagen wiederholt werden.
