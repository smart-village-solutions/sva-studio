## ADDED Requirements

### Requirement: Individuelle Kalendererinnerungen pro Abfallart

Die öffentliche Website SHALL im Kalenderexport für eine vollständig erinnerungsfähige Fraktionsauswahl je ausgewählter Abfallart einen Vorlauf und eine Uhrzeit anbieten.

#### Scenario: Erinnerung am Abholtag

- **WHEN** eine Nutzerin für eine ausgewählte Abfallart den Abholtag als Vorlauf auswählt und die vorausgewählten 09:00 Uhr übernimmt
- **THEN** enthält jeder exportierte Termin dieser Abfallart einen Kalenderalarm für 09:00 Uhr am Abholtag
- **AND** bleibt der Abholtermin ganztägig

#### Scenario: Abfallarten haben unabhängige Einstellungen

- **WHEN** mehrere Abfallarten ausgewählt sind und eine Nutzerin den Vorlauf oder die Uhrzeit einer Abfallart ändert
- **THEN** übernimmt der Export die Einstellung nur für diese Abfallart
- **AND** werden für abgewählte Abfallarten weder Termine noch Einstellungen exportiert
- **AND** prüft der Server den Vorlauf anhand des maximalen Vorlaufs des Kalender-Slots

#### Scenario: Bestehender Exportlink

- **WHEN** ein früher erstellter Exportlink nur die Kalender-Slots ohne individuelle Zeiteinstellungen übergibt
- **THEN** verwendet der Export weiterhin die Standardvorläufe der angegebenen Kalender-Slots

### Requirement: Individuelle Zeiten für das öffentliche E-Mail-Abo

Die öffentliche E-Mail-Anmeldung SHALL bei vollständig erinnerungsfähiger Auswahl je ausgewählter Abfallart einen Vorlauf vom Abholtag bis zum erlaubten Maximum des E-Mail-Slots sowie eine minutengenaue Uhrzeit vorgeben und veränderbar machen.

#### Scenario: Anmelden mit persönlichen Zeiten

- **WHEN** jemand die Anmeldung mit gültigen Einstellungen absendet
- **THEN** speichert das System beide Angaben je Abfallart im noch unbestätigten Abo
- **AND** plant das System erst nach Bestätigung aus dem wirksamen Abholdatum und den gespeicherten Werten den Versand in deutscher Ortszeit
- **AND** bündelt das System weiterhin nur Erinnerungen desselben Abos mit gleichem Abholtag und geplantem Versandzeitpunkt

#### Scenario: Abo ohne persönliche Zeiten

- **WHEN** ein Abo ohne individuelle Einstellungen geplant wird
- **THEN** gelten der Standardvorlauf des E-Mail-Slots und der Versand um 06:00 UTC
