## MODIFIED Requirements

### Requirement: Erfolgreiche seitengebundene Create-Flows wechseln in den erzeugten Detailkontext

Das System MUST nach erfolgreicher Neuanlage eines Standard-Inhaltstyps über seinen One-Pager auf die kanonische Detailroute des erzeugten Datensatzes wechseln. Andere eigenständige Anlagemasken MUST das Ergebnis im aktuellen Kontext zeigen und bei vorhandener Detailroute einen ausdrücklichen Einstieg anbieten. Nach einem erfolgreichen Update MUST die geöffnete Detailseite mit ihrem aktiven Reiter oder die entsprechende Fachmaske erhalten bleiben.

#### Scenario: Standardinhalt wird über seinen One-Pager angelegt

- **WHEN** ein Create-Submit im One-Pager erfolgreich einen Standardinhalt erzeugt
- **THEN** navigiert die UI auf dessen kanonische Detailroute
- **AND** zeigt der Save-Button dort einmalig für zwei Sekunden `✓ Gespeichert`
- **AND** ist der transiente Erfolg an die erzeugte Datensatz-ID gebunden

#### Scenario: Detailseite wird später erneut geöffnet

- **WHEN** der Benutzer die Detailseite neu lädt, zurücknavigiert oder später erneut öffnet
- **THEN** wird der frühere Create-Erfolg nicht erneut angezeigt
- **AND** liegt der Erfolgszustand weder in Search-Params noch im Datensatz oder einem langlebigen globalen Store

#### Scenario: Transienter Erfolg gehört zu einem anderen Datensatz

- **WHEN** der Zielscreen einen veralteten oder zu einer anderen Datensatz-ID gehörenden transienten Zustand erhält
- **THEN** ignoriert er diesen Zustand
- **AND** zeigt keinen falschen Save-Erfolg

#### Scenario: Bestehender Datensatz wird gespeichert

- **WHEN** ein Update erfolgreich abgeschlossen wird
- **THEN** zeigt die aktuelle Detailseite oder Fachmaske den gespeicherten Stand
- **AND** bleiben Datensatz, aktiver Reiter und Rückweg zum bisherigen Listenkontext erhalten

#### Scenario: Eigenständige Verwaltungsmaske legt einen Datensatz an

- **WHEN** eine seitengebundene Verwaltungsmaske einen Datensatz erfolgreich erzeugt
- **THEN** zeigt sie den Abschluss im aktuellen Kontext
- **AND** führt „Details öffnen“ auf Wunsch zum erzeugten Datensatz
- **AND** kann der abgeschlossene Anlegevorgang aus dieser Rückmeldung nicht erneut abgeschickt werden

#### Scenario: Untergeordneter Create-Dialog besitzt keine Detailroute

- **WHEN** ein untergeordneter Create-Dialog erfolgreich einen Datensatz erzeugt und keine eigene Detailroute besitzt
- **THEN** darf sich der Dialog schließen
- **AND** erscheint der erzeugte Datensatz unmittelbar im unverändert sichtbaren Elternkontext
- **AND** wird kein zusätzlicher Erfolgstoast angezeigt

#### Scenario: Create ist Teil eines mehrstufigen Setup-Flows

- **WHEN** ein erfolgreich erzeugter Datensatz im aktuellen Create-Kontext noch eine konkrete Einrichtungsentscheidung oder Provisionierungsanleitung benötigt
- **THEN** zeigt der Flow den Abschluss im sichtbaren Setup-Kontext
- **AND** verhindert die Rückmeldung einen erneuten Anlege-Submit

### Requirement: Normale Speicherergebnisse verwenden keine globalen oder blockierenden Surfaces

Das System MUST normale Create- und Update-Ergebnisse ohne Toast, Modal oder Overlay darstellen, solange ein sichtbarer Formular- oder Bereichskontext vorhanden ist.

#### Scenario: Normale Speicherung ist erfolgreich

- **WHEN** eine normale Create- oder Update-Aktion erfolgreich abgeschlossen wird
- **THEN** erscheint der Erfolg am Save-Button oder bei einem abgeschlossenen Anlegevorgang in der sichtbaren Ergebnismeldung
- **AND** wird kein zusätzlicher Save-Erfolgs-Toast angezeigt
- **AND** öffnet sich kein Modal oder Overlay

#### Scenario: Normale Speicherung schlägt technisch fehl

- **WHEN** eine normale Create- oder Update-Aktion technisch fehlschlägt
- **THEN** erscheint der Fehler persistent im betroffenen Formular oder Bereich
- **AND** ist ein flüchtiger globaler Toast nicht die einzige oder zusätzliche Standardrückmeldung
- **AND** öffnet sich kein Modal oder Overlay, sofern keine tatsächliche Nutzerentscheidung erforderlich ist
