## MODIFIED Requirements

### Requirement: Tourbezogene Ausweichtermine sind aus ihrem Arbeitskontext erreichbar

Das System SHALL berechtigten Benutzern ermöglichen, die bestehende Erstellungsansicht für tourbezogene Terminänderungen direkt aus Tourenliste, Verschiebungsdetails, Jahreskalender und Terminlogik einer gespeicherten wiederkehrenden Tour in einem neuen Browser-Tab zu öffnen, ohne den Ausgangskontext zu ersetzen.

#### Scenario: Neuer Browser-Tab erhält den begonnenen Workflow

- **WHEN** ein Benutzer einen kontextuellen Einstieg für eine tourbezogene Terminänderung aktiviert
- **THEN** öffnet das System die bestehende Scheduling-Erstellungsansicht über einen nativen sicheren Link in einem neuen Browser-Tab
- **AND** der ursprüngliche Browser-Tab behält seinen Listen-, Filter-, Kalender-, Dialog- und Formularzustand
- **AND** Speichern oder Abbrechen lässt den Arbeitskontext im ursprünglichen Tab bestehen. Bei der Rückkehr nach einer gespeicherten Änderung zeigt der Kalender den aktualisierten Terminstand

#### Scenario: Benutzer legt aus der Verschiebungsspalte einen Ausweichtermin an

- **WHEN** ein Benutzer mit `waste-management.scheduling.manage` in der Tourenliste eine Tour ohne Verschiebungen sieht oder die vorhandenen Verschiebungen einer Tour geöffnet hat
- **THEN** bietet das System in der Tabellenzelle die räumlich kompakte Aktion `Anlegen` an
- **AND** ihr zugänglicher Name benennt die tourbezogene Terminänderung, die Tour und den neuen Browser-Tab vollständig
- **AND** der geöffnete Detaildialog verwendet sichtbar die eindeutige Bezeichnung `Abfuhrtermin ändern`
- **AND** die bestehende Scheduling-Erstellungsansicht wird in einem neuen Browser-Tab mit der betroffenen Tour vorausgewählt geöffnet

#### Scenario: Benutzer ändert einen regulären Termin aus dem Jahreskalender

- **WHEN** ein Benutzer mit `waste-management.scheduling.manage` im Jahreskalender einen regulären, noch nicht verschobenen Termin einer turnusbasierten Tour auswählt
- **THEN** öffnet das System die bestehende Scheduling-Erstellungsansicht für eine tourbezogene Terminänderung in einem neuen Browser-Tab
- **AND** Tour und ursprüngliches Datum sind vorausgefüllt
- **AND** das Zieldatum bleibt bei Auswahl einer Verschiebung eine bewusste Eingabe des Benutzers
- **AND** der sichtbare Aktionstext bleibt räumlich kompakt
- **AND** der zugängliche Name benennt Datum, Tour und den neuen Browser-Tab vollständig

#### Scenario: Bereits verschobener Kalendertermin ist für einen Ausfall erreichbar

- **WHEN** ein berechtigter Benutzer einen bereits verschobenen Ersatztermin auswählt
- **THEN** öffnet das System eine Terminänderung für dessen ursprüngliches Vorkommen
- **AND** zeigt es das ursprüngliche und das derzeit wirksame Datum
- **AND** der Ersatztermin erzeugt keine zweite Verschiebungskette

#### Scenario: Kontextuelle Erstellung bleibt auf Tourverschiebung fokussiert

- **WHEN** die Erstellungsansicht über einen gültigen Tourkontext geöffnet wurde
- **THEN** zeigt das System statt der globalen Typauswahl einen kompakten Kontextblock mit Tour und optionalem Originaldatum
- **AND** Tour und Originaldatum bleiben in ihren Formularfeldern bewusst korrigierbar
- **AND** die allgemeine Scheduling-Erstellung ohne Tourkontext behält ihre bestehende Typauswahl

### Requirement: Tourbezogene Ausweichtermine sind pro Ursprung und Spezifität eindeutig

Das System SHALL mehrdeutige tourbezogene Ausweichtermine konkurrenzsicher verhindern und zwischen jahresunabhängiger Grundregel und jahresbezogener Ausnahme unterscheiden. Die Eindeutigkeit von Ausfällen SHALL unabhängig von der Eindeutigkeit von Verschiebungen gelten.

#### Scenario: Zweite jahresbezogene Regel wird abgelehnt

- **WHEN** für dieselbe Tour und dasselbe vollständige Originaldatum bereits eine jahresbezogene Regel existiert
- **THEN** lehnt das System eine zweite Regel derselben Spezifität mit `409 Conflict` ab
- **AND** überschreibt die vorhandene Regel nicht

#### Scenario: Zweite jahresunabhängige Regel wird abgelehnt

- **WHEN** für dieselbe Tour und denselben Monat und Tag bereits eine jahresunabhängige Regel existiert
- **THEN** lehnt das System eine zweite jahresunabhängige Regel mit `409 Conflict` ab
- **AND** überschreibt die vorhandene Regel nicht

#### Scenario: Jahresbezogene Ausnahme überschreibt jährliche Grundregel

- **GIVEN** für eine Tour gilt eine jahresunabhängige Grundregel an einem Monat und Tag
- **WHEN** für dasselbe konkrete Originaldatum eines Jahres eine jahresbezogene Regel existiert
- **THEN** verwendet das System in diesem Jahr ausschließlich die jahresbezogene Regel
- **AND** wendet die jährliche Grundregel nicht zusätzlich auf dasselbe Vorkommen an
- **AND** in anderen Jahren bleibt die jährliche Grundregel wirksam

#### Scenario: Benutzer erkennt die Override-Wirkung vor dem Speichern

- **WHEN** eine jahresbezogene Ausnahme eine vorhandene jährliche Grundregel für dasselbe Vorkommen verdrängen würde
- **THEN** zeigt das Formular einen nicht blockierenden Hinweis auf das betroffene Jahr
- **AND** der Benutzer kann die ausdrückliche Ausnahme speichern

#### Scenario: Ausfall und Verschiebung können nebeneinander gespeichert sein

- **GIVEN** für eine Tour besteht eine Verschiebung mit dem konkreten ursprünglichen Datum
- **WHEN** die Redaktion für dieselbe Tour und dasselbe Ursprungsdatum einen Ausfall speichert
- **THEN** bleiben Verschiebung und Ausfall als eigenständige Einträge erhalten
- **AND** ein zweiter Ausfall für diese Tour und dieses ursprüngliche Datum wird mit `409 Conflict` abgelehnt

### Requirement: Tourbezogene Ausweichtermine verwenden einen zeitzonenfreien Date-only-Vertrag

Das System SHALL das Originaldatum und jedes vorhandene Zieldatum als PostgreSQL `DATE` persistieren und außerhalb der Datenbank als normalisierte ISO-Kalenderdaten ohne Uhrzeit- oder Zeitzonenbedeutung transportieren. Ein ersatzloser Ausfall hat ein explizit leeres Zieldatum (`null`).

#### Scenario: Prozesszeitzone verändert kein Kalenderdatum

- **WHEN** dieselbe Tourverschiebung unter unterschiedlichen Prozesszeitzonen einschließlich `Europe/Berlin` geladen, berechnet oder dargestellt wird
- **THEN** bleiben Original- und Zieldatum als `YYYY-MM-DD` identisch
- **AND** Sommer- oder Winterzeit verschiebt keinen Wert auf den vorherigen oder folgenden Kalendertag

#### Scenario: Datenbank erzwingt Datumstyp und Eindeutigkeit

- **WHEN** das Waste-Tenant-Schema für tourbezogene Terminänderungen provisioniert oder migriert wird
- **THEN** sind `original_date` und `actual_date` als PostgreSQL `DATE` definiert
- **AND** partielle Unique-Indizes schützen jahresbezogene Verschiebungen und Ausfälle jeweils nach vollständigem Datum sowie jahresunabhängige Verschiebungen nach Monat und Tag
- **AND** Repository-Grenzen geben vorhandene Daten unabhängig vom Session-`DateStyle` als `YYYY-MM-DD` aus, erhalten NULL und wandeln die Daten nicht implizit in JavaScript-`Date`-Objekte um

#### Scenario: Unerwarteter Bestand stoppt die frühere Date-only-Konvertierung

- **WHEN** der Preflight der ursprünglichen Date-only-Konvertierung entgegen der bestätigten Ausgangslage zu erhaltende Ausweichtermin-Daten findet
- **THEN** stoppt die Migration fail-closed
- **AND** führt weder eine automatische Dublettenbereinigung noch eine geratene Datumstransformation aus

## ADDED Requirements

### Requirement: Die Redaktion kann eine einzelne Abfuhr ersatzlos streichen

Das System SHALL einen Ausfall für genau eine gespeicherte turnusbasierte Tour und ein vollständiges ursprüngliches Abfuhrdatum unter der bestehenden Scheduling-Berechtigung erfassen, darstellen und aufheben. Der Ausfall SHALL unabhängig von parallel gültigen Verschiebungsregeln sein.

#### Scenario: Abfuhr wird im Kalender gestrichen

- **GIVEN** im Jahreskalender steht ein regulärer Abfuhrtermin
- **WHEN** die Redaktion diesen Termin auswählt, **Ersatzlos streichen** wählt und **Ausfall speichern** aktiviert
- **THEN** speichert das System den Ausfall für die vorausgewählte Tour und das vollständige ursprüngliche Datum
- **AND** das Formular verlangt weder Ersatzdatum noch Folgeeffekt
- **AND** der Studio-Kalender zeigt den Ausfall am Ursprungsdatum und der Tab **Terminänderungen** zeigt **Fällt aus** in der bestehenden Zielspalte mit der Überschrift **Ergebnis**

#### Scenario: Bereits verschobene Abfuhr fällt aus und wird wiederhergestellt

- **GIVEN** eine Abholung wurde durch eine tourbezogene, globale oder Feiertagsregel verschoben
- **WHEN** ihre ursprüngliche Abholung ersatzlos gestrichen wird
- **THEN** entfällt auch das wirksame Ersatzvorkommen
- **AND** weitere Abholungen, auf die dieselbe Regel wirkt, bleiben wirksam
- **WHEN** der Ausfall aufgehoben wird
- **THEN** ermittelt das System die Abholung anhand der zu diesem Zeitpunkt gültigen Regeln erneut

#### Scenario: Mehrere Ursprünge teilen sich denselben wirksamen Tag

- **WHEN** die Redaktion einen Kalendertag mit mehreren ursprünglichen Abholungen derselben Tour für einen Ausfall auswählt
- **THEN** zeigt das System die unterscheidbaren Ursprungsdaten zur Auswahl
- **AND** nur die ausdrücklich ausgewählte Abholung kann gestrichen werden

#### Scenario: Widersprüchlicher oder konkurrierender Ausfall wird abgelehnt

- **WHEN** das ursprüngliche Datum keine gespeicherte Abholung der gewählten Tour bezeichnet, der vorausgewählte Terminstand veraltet ist oder bereits ein Ausfall für dieselbe Tour und dasselbe Datum existiert
- **THEN** lehnt das System die Anlage mit einem konkreten Hinweis ab
- **AND** der vorhandene Tourterminstand bleibt erhalten

#### Scenario: Kalender bietet einen passenden Status für die Bildschirmbreite

- **WHEN** die Redaktion einen gespeicherten Ausfall im Jahreskalender betrachtet
- **THEN** kennzeichnet ein in der Legende erklärtes Symbol das Datum im Raster
- **AND** die mobile Terminliste zeigt **Fällt aus** unter dem Datum
- **AND** der Eintrag bleibt mit vollständigem zugänglichem Namen und der Tastatur erreichbar

### Requirement: Abfuhrausfälle wirken auf Synchronisation und noch offene Erinnerungen

Das System SHALL die Ausnahme in seiner bestehenden Mainserver-Materialisierung und beim E-Mail-Reminder berücksichtigen. Der Ausfall und der Abgleich der betroffenen noch nicht zur Zustellung übernommenen Erinnerungsaufträge SHALL atomar sein.

#### Scenario: Bereits synchronisierte Abholung entfällt

- **GIVEN** die App-Abholung wurde vor dem Ausfall auf den Mainserver projiziert
- **WHEN** der bestehende Sync nach dem Ausfall erfolgreich abgeschlossen wird
- **THEN** entfällt die Abholung in der Mainserver-Projektion auch dann, wenn dadurch kein weiterer Termin an der Adresse verbleibt
- **AND** Wiederholung des Syncs erzeugt den entfallenen Termin nicht erneut

#### Scenario: Eine wartende Sammelerinnerung enthält eine gestrichene Abholung

- **WHEN** ein Ausfall gespeichert wird, bevor der Versand den betreffenden Auftrag übernommen hat
- **THEN** kann der ausstehende Auftrag das gestrichene Mitglied danach nicht mehr zustellen
- **AND** weiterhin berechtigte Mitglieder können neu eingeplant werden
- **AND** ein Mitglied mit weiterhin wirksamer anderer Abholung bleibt berechtigt

#### Scenario: Der Versand hat den Auftrag bereits übernommen

- **WHEN** der Versand den Auftrag vor dem Ausfall zur Zustellung übernommen hat
- **THEN** bleiben der protokollierte Versandstand und ein möglicherweise unbekannter Ausgang erhalten
- **AND** das System nimmt keinen rückwirkenden Widerruf des Versands an

### Requirement: Abfuhrausfälle behalten ihre Bedeutung in abhängigen Planungsprozessen

Das System SHALL konkrete Ausfälle bei Datenaustausch und Zusammenführung als solche behandeln und sie bei der Planung des Folgejahres nicht kopieren.

#### Scenario: Jahresübernahme enthält einen Ausfall im Quelljahr

- **WHEN** eine Tour mit einem Ausfall in das Folgejahr übernommen wird
- **THEN** werden für diesen Ausfall weder ein Ersatzdatum abgefragt noch ein neuer Ausfall gespeichert
- **AND** vorhandene Ausfälle im Zieljahr gehen in die Konflikt- und Aktualitätsprüfung ein

#### Scenario: Datenaustausch enthält Verschiebungen und Ausfälle

- **WHEN** ein gültiger Scheduling-Export der Version `2.0.0` mit Datumsstrings und explizitem NULL erneut eingelesen wird
- **THEN** behalten Verschiebung und Ausfall jeweils ihre ursprüngliche Bedeutung
- **AND** Exporte der Version `1.0.0` mit Datumsstrings bleiben lesbar
- **AND** ein fehlendes Zieldatum ohne explizites NULL löst einen Validierungsfehler aus

#### Scenario: Zwei Touren unterscheiden sich in ihren Ausfällen

- **WHEN** zwei ansonsten gleich geplante Touren unterschiedliche Ausfälle haben
- **THEN** meldet die Tourenzusammenführung die abweichende Terminplanung
- **AND** der Ausfall wird nicht durch Zusammenführen der Touren verloren
