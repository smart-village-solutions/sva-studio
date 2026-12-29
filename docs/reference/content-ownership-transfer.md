# Inhaber von Inhalten übertragen

## Mainserver-Transfer

Studio überträgt Inhalte über die dedizierte GraphQL-Mutation `transferContentOwnership` an der konfigurierten Mainserver-Schnittstelle der Instanz. Die Mutation ändert gezielt die Inhaberzuordnung. Der Mainserver führt abhängige Provider-Zuordnungen und externe Referenzen transaktional nach und erhält die bestehenden Inhaltsdaten und IDs. Studio verwendet den Zugang des autorisierten persönlichen oder organisatorischen Principals. [Mainserver-Vertrag in SVA-1790](https://tpwd.atlassian.net/browse/SVA-1790)

## Fachlicher Vertrag

Der aktuelle Inhaber eines Mainserver-Datensatzes ist dessen aktuell gelesener DataProvider. Audit und Historie können Transfers erläutern, sind wegen möglicher externer Änderungen aber nie die Quelle für die aktuelle Anzeige. Bei lokalen Studio-Inhalten ist genau ein persönlicher Account oder eine Organisation als Owner gespeichert.

Normales Bearbeiten und Speichern ändert den Inhaber nicht. Auch ein abweichender Mutationsprincipal („Bearbeiten als“) ist keine Übertragung.

Die Organisationsrichtlinie **Nur im Namen der Organisation** bestimmt die Autorenschaft bei der Neuanlage im Organisationskontext. Bestätigte eigene Inhalte bleiben mit den passenden Rechten persönlich bearbeitbar. Beim Veröffentlichen oder Zurückziehen eines persönlichen Bestandsinhalts verwendet Studio den persönlichen Zugang.

Studio prüft bei der Zielsuche und erneut unmittelbar vor der Übertragung das Leserecht, das Bearbeitungsrecht des Inhaltstyps und `content.transferOwnership` am selben Quellinhalt. Alle drei müssen den Datensatz zulassen. Bei lokalen generischen Inhalten ist `content.updateMetadata` das Bearbeitungsrecht. Mit Read und Transfer `all` sowie Update `own` lassen sich daher nur eigene persönliche Inhalte übertragen. Für das Ziel gelten weiterhin die gesonderten Zielregeln. Derselbe globale oder kanonisch unscoped Permission-Kandidat muss dabei auch alle Resource-ID-, Organisations- und ABAC-Bedingungen erfüllen; verschiedene Grants werden nicht zu einer Freigabe kombiniert. Der bisherige Inhaber muss dafür weder aktiv noch im Studio eindeutig an einen Principal gebunden sein und benötigt keine verwendbaren Credentials. Ist die Quelle nicht eindeutig zugeordnet, müssen Lesen, Bearbeiten und Übertragen jeweils mit `all` oder einem gleichwertigen globalen Bestandsrecht erlaubt sein. Bei statischen Seiten müssen für die Zielsuche und den Transfer alle bekannten Varianten vorliegen und bearbeitbar sein.

Bei der ersten lokalen Zuordnung bestimmt die bestätigte Providerbindung den Inhaber. Die aktive Organisation ist der Arbeitskontext. Sie darf persönliche Inhalte nicht automatisch übernehmen. Für das Löschen in der Übersicht benötigt jede Zeile eine positive Löschentscheidung. Eine Lesefreigabe allein genügt nicht.

## Externe Inhaberwechsel

Beim Listenabgleich und nach einem autorisierten, versionierten Detailabruf prüft Studio den aktuellen DataProvider für bereits gebundene Inhalte. Der Detailnachlauf läuft im Hintergrund. Statische Seiten, Einlöseorte und Gutscheine bleiben ausgenommen. Eine geänderte Mainserver-Verbindung, widersprüchliche Quellstände oder ein offener Studio-Transfer verhindern die Übernahme.

Studio speichert ID, verfügbaren Namen und Quellversion. Eine Korrektur bei der ersten Beobachtung erscheint als „Abgleich des Inhabers“. Ändert sich der bestätigte Provider später, erscheint „Externe Änderung des Inhabers“ auch beim Wechsel zwischen zwei externen Inhabern. Die Zeit bezeichnet die Erkennung. Die Historie nennt den Mainserver als Quelle. Das Audit hält vorherige und neue Zuordnung, Quellversion und Historienbezug fest.

Eine eindeutige verifizierte Bindung ordnet den Inhalt einem persönlichen Konto oder einer Organisation zu. Andernfalls zeigt Studio den Provider mit dem Zusatz „(extern)“. Die bisherigen lokalen Inhaber- und Organisationsbezüge entfallen. Unabhängige Leserechte bleiben bestehen. Der Abgleich legt keine Benutzer an und schreibt weder nach Keycloak noch auf den Mainserver.

### Geänderter Mainserver-Anschluss

Ändern sich die ID der Standardschnittstelle, die GraphQL-URL oder die OAuth-Token-URL, bleibt der Abgleich bereits bestätigter Referenzen gesperrt. Wiederholtes Aktualisieren hebt diese Sperre nicht auf. Bei einer versehentlichen Änderung die bisherige Konfiguration wiederherstellen und die Liste aktualisieren.

Für einen geplanten Adresswechsel mit identischem Datenbestand ist ein freigegebener Eingriff durch den Datenbankbetrieb erforderlich.

1. Zugriffe und Hintergrundabgleiche der betroffenen Instanz im Wartungsfenster anhalten, laufende Anfragen auslaufen lassen und offene Übertragungen im Journal klären. Vorab die betroffenen Referenz-IDs, Anzahl, bisherige Konfigurationsreferenz und Versionsstände sichern.
2. Anhand der Betreiberbestätigung und der Quelldaten prüfen, dass Mandant, Inhalts- und Provider-IDs sowie Versionsverlauf unverändert sind. Bei einem anderen Datenbestand oder unklarer Identität abbrechen und die Zuordnung separat migrieren.
3. In einer Transaktion die eindeutige aktive Standardschnittstelle der Instanz und die geprüften Zeilen in `iam.external_content_references` sperren. Den Wert aus dem Abschnitt `connection` in `reconcileObservedProviders` mit der neuen Konfiguration ermitteln. Nur für die gesicherten IDs derselben Instanz mit `source_system = 'mainserver'`, Status `bound` und unverändertem altem Fingerabdruck das Feld `confirmed_mainserver_config_ref` aktualisieren. Provider, Quellversion und Historie erhalten. Bei abweichender Trefferzahl oder abweichendem Kontrolllesen zurückrollen.
4. Den Eingriff protokollieren, den Zugriff wieder freigeben und die betroffenen Inhaltstypen aktualisieren. Provider, Versionsstand, Rechte und Historie kontrollieren. Bei einer Rückkehr zur alten Adresse auch die Referenzen unter denselben Prüfbedingungen zurückführen.

### Externe Identität klären

1. In derselben Instanz die DataProvider-ID und bestehende Bindungen prüfen. Bei mehreren möglichen Inhabern zuerst den Konflikt klären. Anzeigename und Kontaktadresse allein genügen nicht.
2. Bestehende Konten und Organisationen wiederverwenden. Nur bei einer bestätigten Person ohne Konto in der Benutzerverwaltung „Bestätigten externen Inhaber still anlegen“ auswählen. Studio bereitet den Zugang inaktiv, ohne Einladung, Rollen, Gruppen oder neuen Mainserver-Provider vor.
3. Den vorhandenen Mainserver-Zugang über die reguläre Zugangsprüfung verifizieren. Aktivierung und Rechtevergabe bleiben eigene Entscheidungen. Die stille Anlage allein gibt keinen Zugriff.
4. Die Inhaltsliste erneut aktualisieren. Bei einer eindeutigen verifizierten Bindung ordnet Studio den Inhalt auch bei unveränderter Quellversion zu. Das ist ein Abgleich und kein weiterer externer Wechsel.

## Bedienung

Im Bearbeitungsmodus steht der Bereich **Inhaber** am Anfang des ersten fachlichen Tabs. Er zeigt den aktuellen Inhaber und den dauerhaften Save-Hinweis. Nutzer mit den drei wirksamen Quellrechten können **Inhalt übertragen** wählen, persönliche Accounts und Organisationen in einem gemeinsamen Feld suchen und den Wechsel nach einer Auswirkungsprüfung ausdrücklich bestätigen. Die Account-Suche läuft über den tenantgebundenen Keycloak-Provider und kann Namen oder E-Mail-Adressen als Suchschlüssel verwenden. Der Server übernimmt ausschließlich aktive, nicht technische und lokal derselben Instanz zugeordnete Accounts; E-Mail-Adressen werden nicht in der Trefferliste ausgegeben.

Ohne Suchtext lädt die Auswahl weiterhin eine lokale erste Account-Seite. Ein Keycloak-Ausfall verhindert deshalb nicht das Öffnen der Auswahl. Schlägt eine eingegebene Account-Suche fehl, wird der technische Fehler kenntlich gemacht und nicht als abschließend leere Treffermenge dargestellt. Erreicht eine sehr breite Suche die feste Scan-Grenze, bleiben bereits bestätigte Treffer sichtbar und die Auswahl fordert dazu auf, den Suchbegriff weiter einzugrenzen.

Die Ermittlung und Anzeige des aktuellen Inhabers ist von der Transferberechtigung getrennt. Der Autorisierungs-Endpunkt liefert deshalb auch ohne wirksames `content.transferOwnership` den frisch gelesenen Inhaberstatus mit `canTransfer: false`. Bei übertragbaren Mainserver-Inhalten prüft Studio davor das jeweilige Fachleserecht am konkreten Datensatz. Die Inhaberanzeige steht auch für im Editor sichtbare Typen zur Verfügung, etwa für Surveys, deren Transfervertrag noch nicht unterstützt wird; nur Zielsuche und Transfer bleiben dort deaktiviert.

Die Zielauswahl enthält nur aktive Principals derselben Instanz. Für Mainserver-Inhalte werden verwendbare Credentials verlangt. Ist deren aktuelle DataProvider-Bindung bereits eindeutig und konfliktfrei, ist das Ziel direkt bereit. Fehlt nur die gespeicherte Bindung, bleibt das Ziel auswählbar und wird mit dem Hinweis gekennzeichnet, dass die DataProvider-Zuordnung beim bestätigten Transfer sicher geprüft wird. DataProvider-IDs oder Credentials können nicht frei eingegeben werden.

Diese Prüfung erfolgt anlassbezogen: Erst nach ausdrücklicher Bestätigung lädt der Server für genau das ausgewählte Ziel `/data_provider.json`, speichert die authentifizierte Beobachtung konfliktbewusst und löst das Ziel erneut auf. Blättern und Suchen in der Zielauswahl erzeugen daher keine externen Identity-Aufrufe je Treffer. Liefert die Prüfung keine verwendbare Identität oder einen Konflikt, erfolgt kein Mainserver-Write.

Die serverseitige Typmatrix begrenzt die Übertragung auf unterstützte Inhaltstypen.

Nach Erfolg wird zuerst eine Bestätigung angezeigt und der Inhaber aktualisiert. Geht durch den Transfer der Detailzugriff verloren, führt das Studio kontrolliert in die Inhaltsübersicht zurück.

Der Transfer-Nachlauf prüft die Leseberechtigung des ausführenden Kontos anhand des bestätigten neuen Inhabers. Bei weiter bestehendem Zugriff liest Studio den betroffenen Datensatz mit den Zugangsdaten des bisherigen Kontexts und aktualisiert dessen Listeneintrag zusammen mit dem Eintrag des Empfängers. Bei entfallenem Zugriff entfernt Studio die bisherige Kopie. Bei einem technischen Fehler bleibt der Nachlauf im Journal zur Prüfung offen. Ein Wiederanlauf verwendet den dort gespeicherten ursprünglichen Konto- und Credential-Kontext. Dafür ist kein vollständiger Neuabgleich des Inhaltstyps erforderlich.

## Statische Seiten

Im Plugin **Statische Seiten** steht der Inhaberbereich im Tab **Verwaltung**. Studio prüft die Lese- und Bearbeitungsrechte für jede Variante sowie `content.transferOwnership` im geltenden Quell-Scope und überträgt die Zuordnung aller Varianten eines Seitenschlüssels in einer lokalen Transaktion. Der HTML-Vertrag liefert keinen DataProvider für diese Ressource. Die bestätigten Varianten-IDs bleiben an den Mainserver-Zielkontext gebunden. Beim ersten Zuordnen eines nicht zugeordneten Altbestands ist der Scope **Alle** erforderlich. [Statische Seiten im Studio](./static-pages.md)

## Mehrere Inhalte übertragen

Die Inhaltsübersicht und die Fachlisten für Stellenanzeigen, Baustellen und statische Seiten zeigen den Anzeigenamen in der Spalte **Inhaber**. Bei Mainserver-Inhalten gilt der DataProvider aus dem vorhandenen Listenstand. Für lokale Inhalte und zugeordnete statische Seiten lädt Studio die Namen gesammelt aus der Instanzdatenbank. Statische Seiten in der Inhaltsübersicht erhalten die notwendige Zuordnung mit dem nächsten Listenabgleich. Fehlt der Anzeigename, steht in der Spalte **Unbekannt**.

In der Studio-Inhaltsübersicht lässt sich die Liste nach einer direkt zugeordneten Mainserver-Kategorie filtern. Die Kategorieauswahl setzt die Leseberechtigung für Kategorien voraus. Unterkategorien sind separat auswählbar. Studio übernimmt die IDs tatsächlicher Kategoriezuordnungen aus der Mainserver-Liste und prüft sie vor der Seiteneinteilung. Bei älteren Listenständen stehen die IDs nach der nächsten Inhaltssynchronisierung zur Verfügung. Kategorienamen und freie Zusatzfelder ändern die Treffermenge nicht.

In den Fachlisten für Baustellen und Stellenanzeigen öffnet **Inhalte übertragen** die Sammelauswahl mit dem jeweiligen Inhaltstyp. **Zur Übersicht** führt zurück in die Fachliste.

Wer über die Transferberechtigung verfügt, kann **Inhalte zur Übertragung auswählen** öffnen. Die Auswahl bleibt beim Blättern erhalten. **Treffer auf allen Seiten auswählen** erfasst die gefilterte Liste über alle Seiten für unterstützte Inhaltstypen mit einem passenden Mainserver-Zugang. Studio prüft beim Transfer die Berechtigung für jeden Inhalt. Bei einem unvollständigen Listenstand oder wenn das Listenlimit von 5.000 Einträgen pro Inhaltstyp erreicht ist, bleibt die Auswahl auf einzelne sichtbare Inhalte beschränkt. Studio zeigt den Grund an. Einzelne Treffer lassen sich abwählen. Eine Änderung der Filter setzt die Auswahl zurück. Bei **Auswahl übertragen** werden die ausgewählten Inhalte festgeschrieben. Nach der Zielauswahl bestätigt der Benutzer die Übertragung.

Studio zeigt das Ergebnis je Inhalt an. Bei einem Identitätskonflikt bleibt der Eintrag beim bisherigen Inhaber. Die Redaktion lässt die Zuordnung im Mainserver prüfen, bevor sie den betroffenen Eintrag erneut überträgt. Bereits erfolgreiche Einträge bleiben unverändert. **Im Abgleich** umfasst unbestätigte Transfers und bestätigte Mainserver-Transfers mit offenem Studio-Nachlauf. **Status aktualisieren** liest das Transferjournal. **Ergebnis schließen** blendet einen offenen Auftrag aus. Mit **Offenen Auftrag anzeigen** lässt er sich wieder öffnen. Nach einem Neuladen im selben Browser-Tab kann **Auftrag fortsetzen** die noch nicht begonnenen Übertragungen ausführen. Bereits angestoßene Übertragungen werden anhand des Journals geprüft. Findet Studio dort keinen Eintrag, kann der Benutzer den Einzeltransfer mit derselben Vorgangs-ID fortsetzen. Der Server prüft die ID unter derselben Inhaltssperre, bevor er einen Transfer ausführt. Die auftragsbezogene Auswahl ist an das Browser-Tab, den Account, die Instanz und den Organisationskontext gebunden.

Bei neuen Nachrichten ohne externe ID vergibt Studio nach der Idempotenzprüfung eine eigene Kennung im Format `studio-news:<UUID>`. So bleiben auch Entwürfe mit identischem Blocktitel und Veröffentlichungszeitpunkt unterscheidbar. Beim Bearbeiten ohne Angabe einer ID übernimmt Studio die vorhandene Kennung. Nachrichten ohne bisherige Kennung erhalten beim Bearbeiten keine nachträgliche ID. Bestehende Referenzkonflikte und Importsperren bleiben wirksam.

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
