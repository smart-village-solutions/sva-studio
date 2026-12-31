## ADDED Requirements

### Requirement: Individuelle Kalendererinnerungen pro Abfallart

Die öffentliche Website SHALL im Kalenderexport für eine vollständig erinnerungsfähige Fraktionsauswahl für jeden verfügbaren Kalender-Slot einer ausgewählten Abfallart einen eigenen Vorlauf und eine eigene Uhrzeit anbieten.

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

#### Scenario: Zwei konfigurierte Erinnerungen je Abfallart

- **WHEN** für eine ausgewählte Abfallart im Studio zwei Kalender-Slots konfiguriert sind
- **THEN** zeigt der Webkalender pro Abfallart beide Erinnerungen mit ihrem jeweiligen Standardvorlauf und 09:00 Uhr als Startwert
- **AND** Vorlauf und Uhrzeit sind für jede Erinnerung getrennt einstellbar
- **AND** der ICS-Export enthält beide Kalenderalarme je Abfuhrtermin

### Requirement: Individuelle Zeiten für das öffentliche E-Mail-Abo

Die öffentliche E-Mail-Anmeldung SHALL bei vollständig erinnerungsfähiger Auswahl für jeden verfügbaren E-Mail-Slot einer ausgewählten Abfallart einen Vorlauf vom Abholtag bis zum erlaubten Maximum dieses Slots sowie eine minutengenaue Uhrzeit vorgeben und veränderbar machen.

#### Scenario: Anmelden mit persönlichen Zeiten

- **WHEN** jemand die Anmeldung mit gültigen Einstellungen absendet
- **THEN** speichert das System beide Angaben pro E-Mail-Slot je Abfallart im noch unbestätigten Abo
- **AND** plant das System erst nach Bestätigung aus dem wirksamen Abholdatum und den gespeicherten Werten den Versand in deutscher Ortszeit
- **AND** bündelt das System weiterhin nur Erinnerungen desselben Abos mit gleichem Abholtag und geplantem Versandzeitpunkt

#### Scenario: Zwei konfigurierte E-Mail-Erinnerungen je Abfallart

- **WHEN** für eine ausgewählte Abfallart zwei E-Mail-Slots konfiguriert sind
- **THEN** zeigt das Formular beide Erinnerungen mit ihrem jeweiligen Standardvorlauf und 09:00 Uhr als Startwert
- **AND** für beide Slots werden Vorlauf und Uhrzeit unabhängig voneinander eingestellt und gespeichert

#### Scenario: Abo ohne persönliche Zeiten

- **WHEN** ein Abo ohne individuelle Einstellungen geplant wird
- **THEN** gelten der Standardvorlauf des E-Mail-Slots und der Versand um 06:00 UTC
