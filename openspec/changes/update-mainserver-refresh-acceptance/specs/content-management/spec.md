## MODIFIED Requirements

### Requirement: Inhaltsübersicht als tabellarische Admin-Ansicht

Das System MUST eine Seite `Inhalte` bereitstellen, die vorhandene Inhalte in einer tabellarischen Admin-Ansicht darstellt.

Die Seite MUST für sichtbare Inhaltstypen eine einzige führende serverseitige Listenquelle verwenden und darf für den produktiven Listenpfad keine browserseitigen Vollscans über mehrere Fachlisten ausführen.

Im Standardbetrieb MUST die Inhaltsübersicht die Annahme eines Abgleichs, den Erfolg der priorisierten ersten Seiten und den vollständigen Abschluss anhand des Zustands der angefragten Inhaltstypen unterscheiden. Für Fortschritt, Fehler und Vollständigkeit MUST sie die normale Listenabfrage im aktuell bestätigten Zugriffskontext verwenden.

#### Scenario: Inhaltsliste wird geladen

- **WENN** ein berechtigter Benutzer die Seite `Inhalte` öffnet
- **DANN** zeigt das System eine semantische Tabelle mit den Spalten Titel, Veröffentlichungsdatum, Erstellungsdatum, Änderungsdatum, Autor, Status und Historie
- **UND** jede Tabellenzeile repräsentiert genau einen Inhalt
- **UND** der Inhaltstyp ist pro Zeile erkennbar
- **UND** das System zeigt einen Ladezustand, bis mindestens vollständige oder partielle Inhaltsdaten verfügbar sind

#### Scenario: Typgefilterter Listenabruf während der ersten Mainserver-Anfrage

- **WENN** eine berechtigte Person einen einzelnen Mainserver-Inhaltstyp öffnet, für den noch kein lesbarer Snapshot vorliegt
- **UND** dessen erste Mainserver-Seite noch aussteht
- **DANN** antwortet der reguläre `GET /api/v1/iam/contents` mit dem Typfilter im Standardbetrieb schon während dieser Wartezeit mit HTTP 200
- **UND** enthält die Antwort `data: []`, `pagination.total = 0`, `metadata.availableCount = 0`, `metadata.isTotalFinal = false` und den laufenden Zustand des Typs, während `metadata.totalCount` fehlt
- **UND** zeigt die Tabelle den Ladezustand, bis Daten, ein bestätigter leerer Bestand oder ein Fehler vorliegen

#### Scenario: Kürzlich geladene Inhaltsliste wird erneut geöffnet

- **WENN** im aktuellen bestätigten Zugriffskontext ein kürzlich geladenes Ergebnis für dieselbe Tabellenabfrage vorliegt
- **DANN** zeigt die Seite die vorhandenen Zeilen und die zugehörige Pagination sofort wieder an
- **UND** aktualisiert sie das Ergebnis über die führende Listenquelle im Hintergrund
- **UND** verwirft sie das zwischengespeicherte Ergebnis, wenn der Server den Lesezugriff verweigert

#### Scenario: Mainserver-gestützte Inhaltstypen erscheinen über die führende Listenquelle

- **WENN** für die aktive Instanz lesbare News-, Event-, POI-, Generic-Item-, FAQ- oder Survey-Inhalte nur im Mainserver existieren
- **DANN** erscheinen sie dennoch in der Seite `Inhalte`
- **UND** die Seite liest sie über dieselbe führende serverseitige Listenquelle wie andere sichtbare Inhalte
- **UND** der Browser führt dafür keinen lokalen Vollscan über mehrere Mainserver-Fachlisten aus

#### Scenario: Inhaltsliste nutzt serverseitige Pagination

- **WENN** die Seite `Inhalte` mit `page`, `pageSize`, `sortBy`, `sortDirection`, `q`, `type`, `status` oder `visibleType` angefragt wird
- **DANN** wendet das System diese Parameter serverseitig auf die führende Listenquelle an
- **UND** der Browser erhält nur die angeforderte Ergebnis-Seite
- **UND** die Seite lädt nicht den vollständigen Mainserver-Bestand vor der Anzeige

#### Scenario: Partieller Snapshot wird sofort angezeigt

- **WENN** für einen Mainserver-Inhaltstyp mindestens eine Seite erfolgreich lokal persistiert wurde
- **UND** weitere Seiten noch im Hintergrund geladen werden
- **DANN** zeigt die Inhaltsübersicht die bereits persistierten und autorisierten Zeilen sofort an
- **UND** kennzeichnet sie als partiellen Snapshot im Aufbau
- **UND** behauptet keine endgültige Trefferzahl, Seitenzahl oder Vollständigkeit

#### Scenario: Partielle Pagination bleibt vorläufig

- **WENN** mindestens ein angefragter Mainserver-Inhaltstyp nur partiell materialisiert ist
- **DANN** entspricht `pagination.total` aus Kompatibilitätsgründen ausschließlich der aktuell autorisiert verfügbaren lokalen Treffermenge
- **UND** liefern additive Metadaten `availableCount`, `isTotalFinal = false` sowie den typbezogenen Snapshot-Zustand
- **UND** fehlt `totalCount`, bis der angefragte Bestand vollständig reconciled wurde
- **UND** erlaubt die Oberfläche die Navigation zwischen den aus `pagination.total` ableitbaren, bereits materialisierten lokalen Seiten, ohne eine endgültige Gesamtseitenzahl auszuweisen
- **UND** bietet die Oberfläche keine Navigation auf noch nicht materialisierte Seiten an
- **UND** kennzeichnet sie Sortierung und Filterung als vorläufig auf die lokal verfügbare Menge begrenzt

#### Scenario: Gemischte Inhaltstypen besitzen unterschiedliche Vollständigkeit

- **WENN** eine Listenanfrage vollständige und partielle Mainserver-Inhaltstypen kombiniert
- **DANN** ist die Gesamtantwort partiell, sobald mindestens ein angefragter Typ partiell ist
- **UND** bleiben Vollständigkeit und Fehlerzustand pro Inhaltstyp separat in den Metadaten erhalten
- **UND** bewertet ein expliziter Typfilter nur den angefragten Typ
- **UND** bleiben bei „Alle Inhalte“ bereits verfügbare, aktuell autorisierte Zeilen bedienbar, auch wenn ein anderer Typ seine erste Seite lädt oder fehlgeschlagen ist
- **UND** ordnet die Oberfläche den Fehler und den Zeitpunkt des letzten vollständigen Abgleichs jeweils ihrem Inhaltstyp zu

#### Scenario: Vorhandener Snapshot wird während einer Aktualisierung weiterverwendet

- **WENN** beim Öffnen der Inhaltsübersicht bereits ein lesbarer lokaler Snapshot existiert
- **DANN** zeigt das System diesen ohne Warten auf den Mainserver sofort an
- **UND** startet die Revalidierung im Hintergrund
- **UND** kennzeichnet einen veralteten oder laufend aktualisierten Stand, ohne die Tabelle durch einen Vollseiten-Ladezustand zu ersetzen

#### Scenario: Hintergrund-Refresh liefert weitere lokale Seiten

- **WENN** während einer geöffneten Inhaltsübersicht neue oder aktualisierte Projektionszeilen lokal persistiert werden
- **DANN** revalidiert der Browser die führende Listenquelle mit begrenzter Frequenz und Backoff
- **UND** zeigt die Tabelle die neuen lokalen Ergebnisse zeitnah an
- **UND** bleiben Fokus, Zeilenauswahl, Filter, Sortierung und aktuelle Seite erhalten, soweit die angefragten Daten dies zulassen
- **UND** beobachtet der Browser einen aktiven Lauf nur bei sichtbarem Tab und prüft auch einen zuvor frischen Stand beim nächsten relevanten Fokus- oder Frischeereignis

#### Scenario: Berechtigungskontext wechselt während einer laufenden Anfrage

- **WENN** das Konto oder die aktive Organisation bei geöffneter Inhaltsübersicht wechselt
- **DANN** beendet die Oberfläche die Beobachtung des bisherigen Kontexts und verwirft dessen verspätete Antworten
- **UND** zeigt sie Zeilen und Inhaltsnavigation erst für den bestätigten neuen Berechtigungskontext
- **UND** zeigt sie bei einem technischen Fehler des Berechtigungsabrufs diesen Fehler mit einer Wiederholungsaktion an

#### Scenario: Manueller Refresh wird vor der ersten Seite angenommen

- **WENN** eine berechtigte Person im Standardbetrieb `Aktualisieren` auslöst und die erste Mainserver-Seite aussteht
- **DANN** bestätigt `POST /api/v1/iam/contents/refresh` mit HTTP 200 und `accepted` oder `already_running` die Annahme oder den bereits laufenden Abgleich, ohne auf diese Seite zu warten
- **UND** beobachtet die Oberfläche bei wiederholtem Klick oder parallelem Listenabruf denselben Lauf
- **UND** bleiben die ausstehenden Phasen in der Oberfläche offen

#### Scenario: Manueller Refresh beendet die priorisierte Phase

- **WENN** ein Redakteur `Aktualisieren` auslöst
- **UND** die neuesten Seiten der angefragten Inhaltstypen erfolgreich persistiert wurden
- **DANN** meldet die Oberfläche den erfolgreichen Hot-Refresh
- **UND** zeigt die neuen lokalen Zeilen
- **UND** darf die vollständige Reconciliation weiterer Seiten im Hintergrund fortgesetzt werden
- **UND** bleibt die Trefferzahl bis zum vollständigen Abgleich vorläufig

#### Scenario: Abgleich eines gültigen Bestands ist vollständig

- **WENN** alle angefragten Typen bis zum bestätigten Quellenende ohne Kürzung oder übersprungene ungültige Datensätze verarbeitet wurden
- **DANN** liefert der Listenabruf `isTotalFinal = true` und `totalCount` für die aktuell autorisierten und gefilterten Treffer
- **UND** zeigt die Oberfläche bei null Treffern den endgültigen Leerzustand

#### Scenario: Spätere Seite schlägt nach partiellem Erfolg fehl

- **WENN** bereits persistierte Seiten eines Mainserver-Inhaltstyps lesbar sind
- **UND** eine spätere Seite nicht geladen oder verarbeitet werden kann
- **DANN** bleiben die bereits persistierten Zeilen sichtbar
- **UND** zeigt die Seite einen regulären Hinweis auf den partiellen, nicht vollständig aktualisierten Stand
- **UND** verbleibt nicht in einem unendlichen Ladezustand
- **UND** bleiben bei einem Prozessabbruch verfügbare und aktuell autorisierte Zeilen desselben Kontexts bedienbar, während die Oberfläche die Unterbrechung und die Wiederholungsmöglichkeit anzeigt

#### Scenario: Downstream-Fehler ohne lesbaren Snapshot

- **WENN** eine für die Inhaltsübersicht benötigte Mainserver-Quelle fehlschlägt oder ausläuft
- **UND** für den betroffenen Typ weder ein vollständiger noch ein partieller Snapshot existiert
- **DANN** beendet die Seite den Ladezustand deterministisch
- **UND** zeigt sie einen regulären Fehlerzustand statt eines dauerhaften "Inhalte werden geladen ..."
- **UND** meldet ein auf diesen Typ gefilterter Listenabruf den Quellfehler als Fehlerantwort, und die Oberfläche bietet eine Wiederholung an
- **UND** führen dauerhaft fehlschlagende Abgleiche höchstens zu begrenzten Wiederholungen oder einem gezielten manuellen Neustart

#### Scenario: Beendeter Lauf mit abgeschnittenem Bestand oder ungültigen Quellzeilen

- **WENN** bei einem angefragten Typ jenseits der Abgleichgrenze weitere Quelldaten vorliegen oder beim Lesen ungültige Datensätze übersprungen wurden
- **UND** der Lauf für diesen Typ beendet ist
- **DANN** meldet der Typ `isSyncRunning = false` und `isTotalFinal = false`, und für die Gesamtantwort fehlt `totalCount`
- **UND** bleiben gültige, aktuell autorisierte Zeilen nutzbar und eine leere Treffermenge vorläufig
- **UND** zeigt die Oberfläche eine erreichte Abgleichgrenze beziehungsweise die Anzahl der übersprungenen ungültigen Datensätze je betroffenem Typ, bei beiden Ursachen beide Angaben
- **UND** ist „Alle Treffer auswählen“ gesperrt, und der Server beantwortet `selection=all` mit HTTP 409
- **UND** startet der nächste reguläre Listenabruf allein wegen dieses bekannten Abschlussgrundes keinen sofortigen identischen Abgleich

#### Scenario: Vollständige Liste mit genau 5.000 Einträgen

- **WENN** ein angefragter Typ genau 5.000 gültige Einträge liefert und das Ende der Quelle bestätigt ist
- **UND** auch alle übrigen angefragten Typen vollständig verarbeitet wurden
- **DANN** erhält die Liste eine endgültige Trefferzahl und zeigt keinen Hinweis auf eine abgeschnittene Quelle
- **UND** gilt für den Typ weiterhin die eigenständige Auswahlgrenze von 5.000 Einträgen, auch wenn die aktuelle Filterung weniger Treffer ergibt
- **UND** bleibt die Auswahl einzelner sichtbarer Treffer möglich, während „Alle Treffer auswählen“ gesperrt bleibt und `selection=all` HTTP 409 liefert

### Requirement: The system SHALL refresh newest Mainserver list pages first after login or session activation

Das System SHALL fuer sichtbare Mainserver-Inhaltstypen nach Login oder relevantem Session-Aufbau zuerst die jeweils neuesten Datensaetze in die persistierte Listenquelle laden und erst danach aeltere Daten nachziehen. Der bereits gestartete Abgleich MUST über die bestehende serverseitige Koordination unabhängig von der Sichtbarkeit des Browsertabs und von weiteren Listenaufrufen fortschreiten.

#### Scenario: Erste Seiten aller sichtbaren Typen werden zuerst geladen

- **WENN** ein berechtigter Benutzer eine Session mit sichtbaren Mainserver-Inhaltstypen aufbaut
- **DANN** startet das System einen Hintergrund-Refresh fuer alle sichtbaren Mainserver-Typen
- **UND** es laedt fuer jeden Typ zuerst die erste Seite mit den neuesten Datensaetzen
- **UND** es arbeitet im initialen Rollout konservativ sequentiell, um die Last auf Studio und Mainserver zu begrenzen
- **UND** es wartet nicht auf den Vollimport aller aelteren Seiten, bevor erste Ergebnisse in der Liste verfuegbar sind

#### Scenario: Aeltere Seiten folgen erst nach dem ersten Seitenblock

- **WENN** fuer alle sichtbaren Mainserver-Typen die erste Seite erfolgreich geschrieben oder zumindest versucht wurde
- **DANN** darf das System aeltere Seiten derselben Typen progressiv nachladen
- **UND** die Inhaltsliste bleibt waehrenddessen auf dem bereits verfuegbaren Snapshot lesbar

#### Scenario: Hintergrund-Refresh laeuft auch ohne spaeteren Listenaufruf weiter

- **WENN** der Login-nahe Refresh bereits gestartet wurde
- **UND** der Benutzer die Inhaltsliste in dieser Session zunaechst nicht oeffnet
- **DANN** läuft der begonnene Abgleich im Hintergrund bis zum bestätigten Quellenende für den Typ oder bis an die Schutzgrenze, wenn weitere Quelldaten jenseits der Grenze belegt sind
- **UND** bleibt bei einem vorherigen Fehler der typbezogene Fehlerzustand mit dem bereits verfügbaren autorisierten Stand für die Wiederholung erhalten
