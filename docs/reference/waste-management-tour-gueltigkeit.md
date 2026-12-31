# Gültigkeitszeiträume von Waste-Touren bearbeiten

Der Bereich `Touren` im Waste-Management-Plugin erlaubt, den tourweiten Gültigkeitszeitraum mehrerer Touren gemeinsam zu ändern. Der Zeitraum besteht aus `Gültig ab` und `Gültig bis` und beeinflusst den wiederkehrenden Turnus der Tour. Einzelne Abholtermine und Terminverschiebungen bleiben unverändert. Abholpunkt-Zuordnungen besitzen keinen eigenen Gültigkeitszeitraum und übernehmen immer den Zeitraum ihrer Tour.

In der Tour-Zuordnung am Abholpunkt, im Tourfilter und in der Sammelzuordnung steht der gespeicherte Zeitraum beim Tournamen. Auch in der Auswahl und Übersicht für Einsätze und Ausweichtermine können Sie so gleichnamige Touren unterscheiden. Bei einer offenen Grenze zeigt Studio **Gültig ab** oder **Gültig bis** mit dem vorhandenen Datum. Touren mit einzeln gepflegten Terminen sind mit **Individuelle Termine** gekennzeichnet.

## Status mehrerer Touren ändern

Touren besitzen die drei fachlichen Status `Entwurf`, `Veröffentlicht` und `Archiviert`. Neue,
duplizierte und ins Folgejahr übernommene Touren beginnen als Entwurf. Nur veröffentlichte Touren
liefern operative oder öffentliche Termine; Entwürfe und archivierte Touren bleiben im Studio
sichtbar und bearbeitbar. Der Status einer einzelnen Tour kann direkt über ihr Status-Badge
geändert werden.

1. Filtern Sie die Tourenliste auf den gewünschten Bestand.
2. Wählen Sie einzelne Touren über ihre Checkboxen oder mit `Alle gefilterten Touren auswählen` sämtliche Filtertreffer aus. Diese explizite Auswahl umfasst auch weitere Ergebnisseiten.
3. Öffnen Sie `Status ändern`, wählen Sie bewusst `Entwurf`, `Veröffentlicht` oder `Archiviert` und bestätigen Sie die Änderung.

Beim Veröffentlichen zeigt der Dialog die Wirkung für den öffentlichen Abfallkalender und die Smart Village App. Der Webkalender berücksichtigt gültige Termine für die zugeordneten Abholpunkte. Für die App folgt der Mainserver-Abgleich. Die Statusanzeige verlinkt bei entsprechendem Monitoring-Recht auch abgeschlossene und fehlgeschlagene Läufe.

Die Auswahl bleibt bei Filterwechseln erhalten; die Oberfläche nennt deshalb zusätzlich ausgewählte Touren außerhalb des aktuellen Filters. Mit `Auswahl aufheben` kann sie vollständig verworfen werden. Die Statusänderung wird für alle ausgewählten Touren atomar gespeichert. Fehlt eine Tour oder schlägt das Speichern fehl, wird keine Tour geändert und die Auswahl bleibt für einen erneuten Versuch erhalten. Pro Änderung können höchstens 1.000 Touren ausgewählt werden.

## Fachliche Prüfung kennzeichnen

In der Tourenliste zeigt **Geprüft am** das gespeicherte Prüfdatum. Bei ungeprüften Touren bleibt die Spalte leer. Wählen Sie eine oder mehrere Touren aus, öffnen Sie **Prüfung ändern** und wählen Sie **Heute geprüft** oder **Als ungeprüft markieren**. Das heutige Datum richtet sich nach der Zeitzone Europe/Berlin. Unter **Filter → Prüfung** wählen Sie **Alle**, **Ungeprüft** oder **Geprüft**. Ein Klick auf die Spaltenüberschrift **Geprüft am** wechselt zwischen aufsteigender und absteigender Sortierung. Ungeprüfte Touren stehen in beiden Richtungen am Ende.

Änderungen an der Tour, ihren Abholpunkten, Einsätzen oder tourbezogenen Ausweichterminen löschen das Prüfdatum. Globale Terminverschiebungen und Änderungen am Intervall einer Turnusvorlage löschen es für die betroffenen Touren. Das Anlegen, Entfernen oder terminwirksame Ändern einer konfigurierten Feiertagsregel setzt die Prüfdaten aller Touren der Instanz zurück. Die Aktion **Status ändern** behält das Prüfdatum bei. Neue, duplizierte und ins Folgejahr übernommene Touren beginnen ungeprüft.

In **Tour bearbeiten** steht **Tour als geprüft markieren** neben den Formularaktionen oben und unten. Die Aktion setzt das heutige Prüfdatum für die gespeicherte Tour und lässt die Detailansicht geöffnet. Speichern Sie ausstehende Änderungen zuerst. Bei einer geprüften Tour erscheint das Datum an beiden Stellen.

## Mehrere Touren bearbeiten

1. Wählen Sie in der Tourentabelle die gewünschten Touren aus.
2. Öffnen Sie `Gültigkeitszeitraum ändern`.
3. Legen Sie fest, ob `Gültig ab` unverändert bleiben oder durch ein neues Datum ersetzt werden soll. `Gültig bis` kann zusätzlich entfernt werden.
4. Prüfen Sie die Zusammenfassung und bestätigen Sie mit `Zeitraum ändern`.

Die Änderung wird für die gesamte Auswahl atomar gespeichert. Ist eine Tour nicht mehr vorhanden, nicht geeignet oder würde bei mindestens einer Tour ein Enddatum vor dem Startdatum entstehen, wird keine der ausgewählten Touren geändert. Der Dialog nennt bei einem Datumskonflikt jede betroffene Tour mit dem resultierenden Beginn und Ende.

## Unterstützte Touren

Die Mehrfachbearbeitung gilt für feste Wiederholungen wie wöchentlich, zweiwöchentlich, vierwöchentlich und jährlich sowie für Touren mit einem benutzerdefinierten Wiederholungsabstand. Individuelle Touren und bedarfsabhängige Touren besitzen keinen turnusbasierten Gültigkeitszeitraum. Der Dialog nennt solche Touren und blockiert das Speichern, bis sie aus der Auswahl entfernt wurden.

`Gültig ab` ist zugleich der Startanker für die Berechnung wiederkehrender Termine und kann deshalb nicht entfernt werden. Soll eine Tour vorübergehend keine Termine liefern, setzen Sie sie stattdessen auf `Entwurf` oder `Archiviert`.

## Tourensatz in das Folgejahr übernehmen

Die Aktion `Tourensatz ins Folgejahr übernehmen` führt durch Quelljahr, Vorschau und Bestätigung. Als Quelle stehen ausschließlich das aktuelle und das vorherige Kalenderjahr zur Verfügung; das Ziel ist unveränderlich das direkte Folgejahr. Erforderlich sind die Berechtigungen für Touren- und Terminplanung.

Die Vorschau zeigt jede relevante veröffentlichte Tour in einer von drei Gruppen:

- `Wird übernommen`: Die Tour kann ausgewählt werden. Ein möglicher paralleler Planungsstand muss ausdrücklich bestätigt werden.
- `Gilt bereits im Folgejahr`: Die Quelltour reicht fachlich bereits in das Zieljahr und wird nicht kopiert.
- `Blockiert`: Ungültige Planungsdaten, eine abweichend belegte stabile Zielidentität oder ein nicht eindeutig abbildbares Datum verhindern die Übernahme. Für Schalttage und Datumskollisionen kann die Vorschau ein Ersatzdatum im Folgejahr verlangen.

Wöchentliche, zweiwöchentliche, vierwöchentliche und benutzerdefinierte Tagesabstände setzen standardmäßig ihren bisherigen Rhythmus ab Jahresbeginn ohne Neustart fort. Beginnt die Quelltour im Januar, kann deshalb auch ein regulärer Termin vor dem entsprechenden Kalendertag im Folgejahr angezeigt werden. Für eine bewusst geänderte Phase kann pro Tour ein abweichender erster regulärer Termin im Folgejahr eingetragen werden; leer bedeutet Fortsetzung des bisherigen Turnus. Die aktualisierte Vorschau ist vor der Bestätigung zu prüfen. Beginnt eine Tour dagegen erst später im Quelljahr, bleibt dieser spätere Gültigkeitsbeginn erhalten. Touren mit geändertem Wiederholungsabstand werden aus der Auswahl genommen und gesondert geplant. Konkrete Termine werden auf den nächstgelegenen gleichen Wochentag im Folgejahr abgebildet und überschreiten dessen Grenzen nicht. Tourfelder, Abfallarten, Abholpunkte, konkrete Termine, Einsätze und tourbezogene Verschiebungen werden gemeinsam übernommen.

Bei Touren, die bereits vor dem Quelljahr begonnen haben, wird nur der im Quelljahr wirksame Gültigkeitsausschnitt übertragen; der ursprüngliche Beginn bleibt der Taktanker. Jährliche Touren behalten dagegen den Monat und Tag ihres ursprünglichen Jahrestags. Endet ihr wirksamer Ausschnitt bereits vor diesem Jahrestag, wird kein invertierter Zielzeitraum erzeugt und die Tour bleibt blockiert. Bereits bestehende jährliche Touren mit demselben Jahrestag werden als mögliche parallele Planung angezeigt. Jahresbezogene Verschiebungen über Silvester behalten ihren relativen Jahresversatz. Nicht automatisch abbildbare Grenzen werden getrennt als Gültigkeitsbeginn oder Gültigkeitsende benannt; Ersatztage sind ausschließlich für die von der Vorschau gemeldeten Ressourcen und das jeweils an der Eingabe ausgewiesene Zieljahr zulässig. Dieses kann bei einer jahresübergreifenden Verschiebung nach dem direkten Folgejahr liegen. Doppelte jahresunabhängige Verschiebungsregeln können durch ein Ersatzdatum nicht verändert werden und müssen in den Quelldaten bereinigt werden. Die Vorschau zeigt außerdem den tatsächlichen festen oder benutzerdefinierten Turnus, Quell- und Zielzeitraum mit Wochentagen, bis zu fünf konkrete Datumsabbildungen, Mengen je Beziehungstyp, ausgeschlossene Daten sowie die konkreten Merkmale möglicher Konflikte. „Ergebnis anzeigen“ entfernt alte Such-, Fraktions- und Datumsfilter und zeigt die Entwürfe im Zieljahr.

Nach der Bestätigung entstehen alle neuen Touren atomar und zunächst als Entwurf. Prüfen Sie anschließend die gefilterte Tourenliste, wählen Sie alle fachlich freigegebenen Touren aus und setzen Sie diese gemeinsam über `Status ändern` auf `Veröffentlicht`. Die Quelle bleibt unverändert; vorhandene Zieltouren werden weder ersetzt noch gelöscht. Pro Vorgang sind höchstens 1.000 Touren und 100.000 kopierrelevante Beziehungen zulässig.

Unter **Abfallkalender → Abholpunkte** kann die Vollständigkeit der Fraktionszuordnung für ein Kalenderjahr geprüft werden. Die Jahresangabe setzt Start und Ende der Prüfung. Die Planungsprüfung bezieht Entwürfe ein und kennzeichnet diese als geplante Zuordnungen. Für die Prüfung veröffentlichter Touren können Sie die Einbeziehung von Entwürfen ausschalten.

Beginnt die Prüfung am 1. Januar, berechnet Studio für regelmäßig verknüpfte Touren die erste wirksame Abholung. Das Zeitfenster umfasst ab dem 1. Januar einschließlich einen Turnus. Eine auf den jeweiligen Abholtag wirkende Feiertagsverschiebung kann das Fenster verlängern. Bei einem 14-Tage-Turnus liegt der 14. Januar innerhalb des Fensters. Der 15. Januar ist im vereinbarten Neujahrsfall mit eintägiger Verschiebung ebenfalls zulässig. Ein fehlender erster Termin, spätere Gültigkeitslücken und Abholpunkte ohne Zuordnung erscheinen weiterhin in der Prüfung.

Die Filter **Tourenjahr** und **Tourstatus** begrenzen Tourauswahl und Tourangaben in der Abholpunktliste auf Touren mit Gültigkeit im gewählten Jahr und dem gewählten Status (Entwurf, veröffentlicht oder archiviert).

Nach **Prüfen** wechselt die Abholpunkt-Tabelle in die Prüfansicht. Sie zeigt zunächst **Offene Befunde** aus allen aktiven Abholpunkten. Über **Alle Abholpunkte** sehen Sie auch die vollständig abgedeckten Zeilen der Prüfung. Die Spalten lassen sich sortieren. **Prüfung beenden** führt zur vorherigen Liste mit ihren Filtern und ihrer Seite zurück.

Die Spalte **Zugewiesene Touren** zeigt die bestehende Zuordnung mit Namen und Gültigkeit. **Prüfergebnis** und **Nicht abgedeckte Zeiträume** beziehen sich auf die ausgewählte Fraktion. In **Tour zuweisen** können berechtigte Nutzer pro Zeile eine andere passende Tour mit Namen und Gültigkeit auswählen. Die Zuordnungen werden erst mit **Zuordnungen speichern** übernommen. Anschließend prüft Studio mit denselben Kriterien erneut.

Unter **Ortschaften** sehen Sie für jeden Ort die Anzahl vollständig zugeordneter aktiver Abholpunkte. Gleich benannte Orte erscheinen mit ihrer Region.

In Prignitz blendet die Zuordnungsprüfung die Fraktion **Schadstoffmobil** aus. Die mobilen Sammlungen werden als einzelne Einsätze gepflegt und erscheinen weiterhin im öffentlichen Abfallkalender.

Aktuelle JSON- und Tabellenexporte schreiben den Status als `draft`, `published` oder `archived`.
Beim Import wird ein fehlender Status als `draft` behandelt; ältere Daten mit `active = true`
werden als `published`, mit `active = false` als `draft` übernommen.

## Gleich geplante Touren zusammenführen

Markieren Sie in **Touren** mindestens zwei veröffentlichte Touren und öffnen Sie **Ausgewählte Touren zusammenführen**. Die Zieltour bleibt veröffentlicht. Bei gleichnamigen Touren helfen die Abholpunktzahl, der Turnus, die Gültigkeit und die kurze Tour-ID bei der Zuordnung. Eine Tour bleibt ausgewählt, wenn Sie sie mit einem Filter ausblenden. Der Dialog weist auf solche Touren hin.

Die Vorschau nennt die Zieltour und alle Touren, die archiviert werden. Sie zeigt, wie viele Abholpunkte die Zieltour bereits hat, wie viele hinzukommen und wie viele sie danach hat. Gemeinsame Abholpunkte zählen einmal. Archivierte Touren behalten ihre Planung und Zuordnungen im Studio. Ihre eigenen Termine entfallen im öffentlichen Kalender. Abholtage, Abfallarten und Hinweise bleiben für die betroffenen Abholpunkte erhalten.

Die Bestätigung setzt übereinstimmende Abfallarten, Gültigkeit, Terminplanung und Hinweise voraus. Bei individuellen Tour-Einsätzen und abholpunktspezifischen Einzelterminen ist die Zusammenführung gesperrt. Falls sich der geprüfte Stand nach der Vorschau geändert hat oder Studio einen fehlgeschlagenen Vorgang zurückgerollt hat, laden und prüfen Sie die Vorschau erneut. Nach erfolgreicher Bestätigung aktualisiert Studio die Tourenliste.

## Ortstermine an die App übertragen

Studio lädt den Abgleichsstatus beim Öffnen des Abfallmoduls, nach Änderungen und wenn der Tab wieder sichtbar wird. Während eines laufenden Abgleichs aktualisiert Studio den Fortschritt regelmäßig. Ohne laufenden Abgleich prüft Studio in sichtbaren Tabs alle zwei Minuten, ob sich der Stand inzwischen geändert hat. Wenn vorübergehende Verbindungs- oder Serverprobleme die Ermittlung des Status verhindern, wiederholt Studio die Abfrage mit wachsendem Abstand. Wenn die Anmeldung oder Berechtigung fehlt, pausiert die automatische Wiederholung. Ein erneuter Statusabruf startet keinen Abgleich.

Der Mainserver erhält die effektiven Abholtermine einschließlich tourbezogener, globaler und konfigurierter Feiertagsverschiebungen. Feiertage werden bereits beim Lesen aus PostgreSQL als reine Datumswerte (`YYYY-MM-DD`) ausgegeben, damit die Terminberechnung sie ohne Zeitzonenumrechnung berücksichtigt. Der Abgleich vergleicht das aktuelle und das nächste Kalenderjahr, löscht nicht mehr zum Sollbestand gehörende Termine und legt die korrigierten Termine anschließend an. Nach einer Korrektur der Terminberechnung ist ein erneuter Mainserver-Abgleich erforderlich; erst dessen erfolgreicher Abschluss und die Prüfung des übertragenen Bestands bestätigen die Bereinigung.

Ein Termin für einen aktiven Abholpunkt mit `Alle Straßen` gilt beim Mainserver-Abgleich für alle vorhandenen aktiven Straßen- und Hausnummernadressen desselben Orts. Das gilt sowohl für berechnete Tourtermine als auch für explizite Einsätze, etwa des Schadstoffmobils. Der Termin bleibt im Studio einmal auf Ortsebene gepflegt; erst die Transferaufbereitung erzeugt die konkreten Straßentermine für die bestehende App-Schnittstelle.

Die Transferaufbereitung erkennt sowohl Abholpunkte ohne Straßen-ID als auch die unterstützte Importdarstellung mit einer eigenen Straße namens `Alle Straßen`. Bei importierten Abholpunkten bleibt auch die bisherige Sammeladresse als Transferziel erhalten, damit Orte ohne konkrete Straßen ihren Kalender behalten. Die öffentliche Web-/PDF-Abfrage benötigt für die Vererbung weiterhin einen Abholpunkt ohne Straßen-ID; eine importierte Sammelstraße allein ersetzt diese Ortszuordnung dort nicht.

Datum, Abfallart, Tourhinweis und individueller Hinweis mit Standzeit und Haltestelle werden übernommen. Der Mainserver erhält pro Datum, Abfallart und Adresse einen Tagestermin mit sämtlichen bereinigten Haltestellenhinweisen; identische Hinweise erscheinen darin nur einmal. Werden mehrere Haltestellenhinweise zusammengeführt, enthält dieser Tagestermin Klartext mit Zeilenumbrüchen, damit die bestehende App-Textanzeige keine HTML-Tags anzeigt. Einzelne bestehende Hinweise behalten ihr bisheriges Format. Die einzelnen Einsätze bleiben in Studio und Webkalender getrennt erhalten. Regionale Einschränkungen werden berücksichtigt; bei einer Zieladresse ohne eigene Region gilt die Region ihres Orts. Inaktive Abholpunkte, Adressen anderer Orte und Straßen ohne aktiven Abholpunkt erhalten keine geerbten Termine.

Eine Zuordnung zu einer konkreten Straße wird weiterhin nur für diese Adresse übertragen. Soll ein Schadstoffmobil-Termin bei allen Straßen erscheinen, muss sein Geltungsbereich auf Ortsebene liegen; die tatsächliche Haltestelle gehört in den Termin- oder Tourhinweis. Webkalender und PDF verwenden weiterhin ihre bestehende hierarchische Kalenderabfrage. Nach Auslieferung der Transferänderung muss der Mainserver-Abgleich erneut ausgeführt werden; eine App-Änderung ist dafür nicht erforderlich.

## Verschiebungen nachvollziehen

Studio zeigt Kalenderdaten in der deutschen Oberfläche im Format `TT.MM.JJJJ`.
Tour-Einsätze und Ausweichtermine werden chronologisch nach ihrem Kalenderdatum sortiert.

Touren, deren Termine ausschließlich individuell geplant werden (`Individuell`, `Bei Bedarf` oder ohne Wiederholungsrhythmus), sind von globalen Ausweichterminen und Feiertagsverschiebungen ausgenommen. Das gilt auch für globale Regeln mit einer expliziten Tourauswahl, für konkrete Einsätze mit Standzeiten und für importierte Einzeltermine. Tourbezogene Ausweichtermine bleiben wirksam, auch über den Jahreswechsel. Studio-Vorschau, Verschiebungszähler, öffentlicher Kalender einschließlich PDF und Mainserver-Aufbereitung verwenden dieselbe Abgrenzung.

Feste Wiederholungen und eigene Rhythmen mit einem aufgelösten positiven Tagesabstand werden weiterhin global und nach Feiertagsregeln verschoben. Zusätzliche Einzeltermine und Einsätze einer solchen wiederkehrenden Tour folgen weiterhin deren Verschiebungsregeln. Die Ausnahme richtet sich nach der Terminlogik der Tour; gespeicherte Termine, Fraktionen und Hinweise werden dadurch nicht verändert. Bereits veröffentlichte Mainserver-Termine ändern sich erst durch einen erneuten Abgleich nach dem Rollout.

Im Tab **Ausweichtermine** pflegen Sie Feiertagsregeln sowie globale und tourbezogene Verschiebungen. Im Tab **Tour-Einsätze** pflegen Sie einzelne Einsätze mit Abholpunkten, Datum und optionalem Hinweis. Die Detailseite einer gespeicherten Tour enthält für jeden Bereich einen eigenen Link mit vorausgewählter Tour. Beide Links öffnen den jeweiligen Bereich im aktuellen Browser-Tab. Speichern Sie Änderungen an der Tour, bevor Sie den Bereich wechseln. Der Jahreskalender verwendet den gespeicherten Planungsstand. Änderungen an der Terminlogik müssen zuerst gespeichert werden.

Der Jahreskalender, die Auswahl eines Abfuhrtermins, der Kalender für individuelle Termine und die Übersicht der Verschiebungen lassen sich über das **X** oben rechts schließen.

Die Spalte `Verschiebungen` der Tourentabelle zählt tourspezifische und globale Verschiebungen sowie tatsächlich berechnete Feiertagsverschiebungen. Ist mindestens eine Verschiebung vorhanden, öffnet der Zähler eine Detailansicht mit ursprünglichem und neuem Datum, Quelle und vorhandenem Grund. Zähler und Detailansicht basieren auf derselben chronologisch sortierten Datenmenge.

Benutzer mit der Berechtigung `waste-management.scheduling.manage` können einen tourbezogenen Ausweichtermin direkt an drei Stellen anlegen:

- in einer leeren Verschiebungszelle beziehungsweise aus der Detailansicht vorhandener Verschiebungen,
- an einem regulären, noch nicht verschobenen Termin im Jahreskalender,
- in der Terminlogik einer gespeicherten turnusbasierten Tour.

Die Aktion öffnet die Erfassungsansicht im aktuellen Browser-Tab. Nach dem Speichern oder Abbrechen gelangen Sie zurück zur Detailseite der betroffenen Tour. Ein kompakter Kontextblock ersetzt dort die allgemeine Typauswahl. Tour und – beim Einstieg aus dem Jahreskalender – ursprüngliches Datum sind vorausgewählt; beide Werte bleiben in den regulären Feldern sichtbar, das Zieldatum bleibt eine bewusste Eingabe. Weicht die Terminlogik im Tourformular vom gespeicherten Stand ab, ist die Aktion deaktiviert und erklärt sichtbar, dass die Änderung zuerst gespeichert werden muss.

Eine jahresbezogene Ausnahme ersetzt für denselben Ursprung ausschließlich im konkreten Jahr eine vorhandene jährliche Grundregel. Vor dem Speichern weist das Formular auf diese Übersteuerung hin. Regeln derselben Spezifität sind pro Tour und Ursprung eindeutig; bei einem Konflikt bleibt der vorhandene Eintrag unverändert und die Fehlermeldung bleibt ohne Weiterleitung direkt im Formular sichtbar.

## Verwendete Abfallarten löschen

Eine Abfallart kann nicht gelöscht werden, solange sie einer Tour zugeordnet ist. Das gilt auch für Entwürfe und archivierte Touren. Zuerst die Abfallart in den betroffenen Touren ersetzen oder die betreffenden Touren löschen; danach kann eine nicht mehr verwendete Abfallart entfernt werden. Das Löschen einer Tour löscht ihre Zuordnungen, aber keine Abfallarten.

## E-Mail-Abos und Versand auswerten

Unter **Monitoring → E-Mail-Abos und Versand** stellt das Abfallkalender-Plugin eine rein lesende Auswertung bereit. Voraussetzung sind das aktivierte und zugewiesene Modul sowie das gesonderte Recht `waste-management.email-reminder-monitoring.read`. Allgemeine Monitoring- und Abfallkalender-Leserechte reichen für andere Rollen nicht aus; die geschützte tenantlokale Rolle `system_admin` erhält dieses Recht wie alle Rechte zugewiesener Module automatisch über den bestehenden Permission-Sync. Für andere Rollen erfolgt die Freigabe gezielt über die bestehende Rollenverwaltung.

Die nach Status filterbare, in der Breite begrenzte Abo-Liste bündelt Empfängeradresse und Ort, erklärt den Abo-Status und fasst die Erinnerungen nach Abfallart zusammen. Unbekannte Erinnerungsplatz-Kennungen erscheinen als „Erinnerung“, nicht als technische IDs. Direkt in der Übersicht stehen außerdem die letzte als versendet erfasste E-Mail und die nächste vorgemerkte E-Mail, jeweils mit Nachrichtenart und gespeichertem Zeitpunkt. Laufende Bearbeitung hat Vorrang vor weiteren vorgemerkten Nachrichten; ansonsten erscheint der früheste geplante Zeitpunkt, auch bei überfälligen Einträgen. Fehlgeschlagene und stornierte Nachrichten gelten nicht als nächster Versand. „Kein Versand verzeichnet“ bezeichnet fehlende gespeicherte Einträge, nicht den Nachweis, dass nie eine E-Mail verschickt wurde. „Keine weitere E-Mail vorgemerkt“ ist keine Aussage über später erzeugte Erinnerungen. Bei älteren API-Versionen erscheinen fehlende Angaben als nicht verfügbar. Die Anmelde-, Bestätigungs- und Abmeldezeitpunkte stehen nach **Versand ansehen** im Detailbereich; die stabile Abo-Kennung ist dort unter **Weitere Angaben für Rückfragen** erreichbar. Vor und nach dem `@` bleiben jeweils das erste und letzte Zeichen sichtbar, dazwischen stehen Sternchen. Adressteile mit höchstens zwei Zeichen werden vollständig maskiert. Straße, Hausnummer, Tokens, Hashes und Nachrichteninhalte werden nicht an den Browser übertragen. Die Maskierung dient der Wiedererkennung bekannter eigener Adressen; sie ist keine Anonymisierung.

Oberhalb der Tabelle steht die mandantenweite Kennzahl **Aktive E-Mail-Abos**. Tabellenfilter und Seitenwechsel ändern nur die gefilterte Trefferzahl. In der Spalte **E-Mail-Versand** hat der Bestätigungsauftrag eine eigene Statuszeile. Eine spätere Abfuhrerinnerung ändert diesen Status nicht.

**Versand ansehen** öffnet die Detailansicht des gewählten Abos. Sie kann neu geladen werden. Der Rücklink führt zur vorherigen Listenseite mit dem gewählten Statusfilter. Eine exakte Adresssuche bleibt beim Wechsel zwischen Liste und Detail nur im offenen Studio-Tab erhalten. Die Adresse wird dabei nicht in die URL übernommen.

Das Suchformular findet aktive Abos anhand einer vollständigen E-Mail-Adresse. Groß- und Kleinschreibung spielt dabei keine Rolle. Die Treffer bleiben maskiert, und die mandantenweite Kennzahl bleibt unabhängig von der Suche. Nach erfolgreicher Bestätigung kann das Abo in der Suche erscheinen. Abgelaufene und abgemeldete Abos erscheinen dort nicht.

**Versand ansehen** setzt den Tastaturfokus auf die Überschrift der Detailansicht. **Zurück zu den E-Mail-Abos** führt zur Liste zurück. Ist das zuletzt geöffnete Abo sichtbar, erhält dessen Link **Versand ansehen** den Fokus. Ansonsten erhält die Tabellenüberschrift den Fokus. Die Tabellen bleiben während des Nachladens erhalten. Die Anmeldezeitpunkte stammen aus dem Detailabruf des Abos. Ist das Abo nicht mehr verfügbar, erscheint ein entsprechender Hinweis.

**Versand ansehen** öffnet die gespeicherten Bestätigungs- und Erinnerungsnachrichten des Abos mit erklärtem Versandstatus, gruppierten Zeitangaben, Anzahl der Versandversuche, Abfallart, Abholtermin und verständlichem Hinweis bei Versandproblemen. Abholtermine und Zeitangaben werden in der gewählten Studiosprache formatiert; Uhrzeiten erscheinen ohne Sekunden. Auf schmalen Bildschirmen nutzt die bestehende Tabelle ihre Kartenansicht. Beide Listen sind seitenweise abrufbar. **Aktualisieren** lädt den aktuellen Stand neu. Es gibt keine Bearbeitung, Löschung, erneuten Versand oder Offenlegung der vollständigen Adresse.

Die Auswertung liest die vorhandenen Abo- und Outbox-Tabellen. „Vom Versanddienst angenommen“ entspricht einem gespeicherten erfolgreichen Versandauftrag. Für den Empfang im Postfach wäre eine gesonderte Zustellbestätigung nötig. „Versand bearbeitet am“ bezeichnet den Referenzzeitpunkt des Verarbeitungslaufs. Nach einem Fehlversuch kann „Geplant für“ den nächsten Versuch anzeigen. Provider-Nachrichtenkennungen und freie Fehlertexte bleiben verborgen. Gelöschte oder bereinigte Outbox-Einträge lassen sich daraus nicht rekonstruieren.

## Abfallfraktion löschen oder ersetzen

Öffnen Sie im Bereich **Abfallfraktionen** die Löschaktion einer einzelnen Fraktion. Bei einer
unbenutzten Fraktion genügt die einfache Löschbestätigung. Bei vorhandenen Tourzuordnungen
wählen Sie ausdrücklich eine Variante:

- **Touren erhalten und nur diese Fraktion entfernen** erscheint ausschließlich, wenn jede
  betroffene Tour danach noch mindestens eine weitere Fraktion besitzt. Touren, Termine und
  weitere Fraktionen bleiben erhalten.
- **Zugeordnete Touren und Termine mitlöschen** entfernt alle zugeordneten Touren einschließlich
  gespeicherter Termine, Einsätze, Tourverschiebungen und Abholpunktverknüpfungen. Das gilt auch
  für Entwürfe und archivierte Touren. Gemeinsam genutzte Touren werden hervorgehoben; ihre
  weiteren Fraktionsstammdaten und die Abholpunkte selbst bleiben bestehen.
- **Durch eine andere Fraktion ersetzen** erhält Touren, IDs, Termine, Regeln und Hinweise.
  Wählen Sie eine andere aktive Zielfraktion. Bereits vorhandene Zielzuordnungen bleiben pro Tour
  genau einmal bestehen. Neu entstehende Überschneidungen verschiedener veröffentlichter Touren
  für dieselbe Zielfraktion am selben Abholpunkt und wirksamen Tag blockieren die Änderung.

Prüfen Sie vor der Bestätigung die Auswirkungen und gegebenenfalls die Zielfraktion. Angezeigte
Terminzahlen zählen gespeicherte Datensätze, keine unendlich fortgesetzten Wiederholungen. Die
Konfliktprüfung verwendet die bestehende Terminauflösung einschließlich Einsätzen und
Verschiebungen über den gesamten prüfbaren Gültigkeitsbereich. Konkurrierende Wiederholungen
am selben Abholpunkt ohne Enddatum – auch gespeicherte Wiederholungsvorlagen –, nicht vollständig
prüfbare jährliche Jahreswechselverschiebungen
und Prüfbereiche über 100 Jahre werden nicht als konfliktfrei freigegeben. Es werden keine Touren
oder Termine automatisch zusammengeführt.

Die Erinnerungsauswahlen für die gelöschte Fraktion entfallen und werden auch bei Ersetzung nicht
auf die Zielfraktion übertragen. Nicht mehr zutreffende ausstehende Erinnerungen werden storniert;
Erinnerungen für weiterhin vorhandene Abholungen bleiben bestehen. Ein bereits übergebener
Versand lässt sich nicht zurückrufen und blockiert die Änderung vorübergehend.

Ändern sich die Daten seit der Vorschau, aktualisieren und prüfen Sie sie erneut. Die Änderung wird
vollständig in einer Transaktion gespeichert oder vollständig zurückgerollt. Erforderlich ist
`waste-management.master-data.manage`. Die bestehende Mehrfachlöschung entfernt weiterhin
keine Touren automatisch. Die lokale Speicherung und der anschließende Mainserver-Abgleich
besitzen getrennte Erfolgsstände; bei einer Sync-Warnung verwenden Sie die angebotene Wiederholung.
