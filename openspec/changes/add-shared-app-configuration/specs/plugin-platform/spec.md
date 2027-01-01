## ADDED Requirements

### Requirement: App-Einstellungen sind im App-Zweig der Studio-Seitenleiste erreichbar

Bei den mit #2180 verknüpften App-Einstellungs-Issues bezeichnet **Anwendungen → App** die Zwischenüberschrift **Anwendungen** und das Untermenü **App** in der Studio-Seitenleiste. Der Editor MUST am konkreten Unterpunkt erreichbar sein, den das jeweilige Issue nennt. Das Plugin `application-workspace` betreibt die Kachelseite für Links zu anderen Anwendungen. Die fachliche Zuständigkeit des jeweiligen Plugins gilt unabhängig vom gemeinsamen Ort in der Navigation.

#### Scenario: App-Einstellungen aus dem jeweiligen Menüpunkt öffnen

- **GIVEN** die benötigten Module sind aktiv und ein Mandantennutzer besitzt die erforderlichen Konfigurationsrechte
- **WHEN** der Nutzer in der Studio-Seitenleiste **Anwendungen → App** aufklappt
- **THEN** erreicht er querschnittliche Einstellungen am vorgesehenen Unterpunkt, beispielsweise **Allgemein**
- **AND** erreicht er modulspezifische Einstellungen unter **Module → [Modulname]**, beispielsweise **Module → Abfall**

### Requirement: App-Konfigurationsplugins verwenden den gemeinsamen Host-Vertrag

App-Konfigurationsplugins MUST den gemeinsamen hostgeführten Abgleich in `@sva/sva-mainserver` über öffentliche SDK-/Host-Verträge nutzen. Plugins MUST ihre fachlichen Felder und Validierungen verantworten; sie MUST NOT eigene GraphQL-, Credential-, Retry-, Merge- oder Readback-Verfahren für diese Konfiguration implementieren. Der Host MUST Plugin-Identität, Aktivierung, namespaced Actions und Feldzuständigkeit serverseitig validieren. Ein gemeinsamer Container MUST NOT pauschal sämtliche Nachfahren einem Plugin zuordnen.

#### Scenario: Allgemein und Design teilen ein Dokument

- **GIVEN** beide Plugins deklarieren getrennte Feldzuständigkeiten innerhalb `globalSettings`
- **WHEN** der Host ihre Beiträge verarbeitet
- **THEN** verwenden beide denselben Abgleich und dieselben Ergebniszustände
- **AND** erhält ein Plugin keine Änderungsrechte an den fremden Geschwisterpfaden

#### Scenario: Browser erklärt sich für einen fremden Pfad zuständig

- **WHEN** ein Request einen nicht serverseitig bestätigten Pfad oder ein fremdes Ziel deklariert
- **THEN** lehnt der Host den Vorgang vor dem Write ab
- **AND** ersetzt die Browserangabe keine Registry- oder Berechtigungsprüfung

#### Scenario: Plugin ist deaktiviert oder umgeht seine Fassade

- **WHEN** ein deaktiviertes Plugin direkt die Konfigurations-API aufruft oder Plugincode einen privaten Mainserver-Executor konsumieren will
- **THEN** verhindern die bestehenden Host- beziehungsweise Package-Boundaries den Zugriff
- **AND** erhält das Plugin weder Roh-Credentials noch einen alternativen Writer

### Requirement: Gemeinsame Einstiege bewahren die Plugin-Grenzen

Der Host MUST die sichtbaren Reiter aus den aktiven und lesbaren Beiträgen bilden. Jeder Beitrag MUST seine eigene Aktivierung, Lese- und Schreibaktion sowie die alleinige Zuständigkeit für seine Felder behalten. Eine gemeinsame Oberfläche MUST NOT Rechte vererben oder dieselben Werte über zwei Plugins schreiben.

#### Scenario: Nur Startseite ist freigegeben

- **GIVEN** das Startseiten-Plugin ist lesbar und das Navigationsplugin deaktiviert
- **WHEN** die Redaktion „Seiten & Navigation“ öffnet
- **THEN** ist nur die Startseite zugänglich und der direkte Aufruf einer Navigationsaktion wird abgewiesen

### Requirement: Formular und JSON verwenden denselben autorisierten Abgleich

Der Host MUST in beiden Modi dieselben Rechte, Versionsgrenzen und fachlichen Prüfungen anwenden. Für nicht einzeln registrierte Eigenschaften MUST der Host einen bestätigten Dokument- oder Teilbaumumfang einschließlich Plugin, Aktion, Mandant und Variante verwenden. Jeder geänderte, neue oder entfernte Pfad MUST geprüft werden, auch beim Ersetzen von Elternobjekten und Listen. Ohne bestätigte Zuständigkeit MUST ein Schreibversuch abgewiesen werden. Für jede geänderte Quelle MUST der Host die Revision prüfen, den Stand unabhängig zurücklesen und das Ergebnis separat melden. Der bisherige Pflegeweg MUST bis zur nachgewiesenen Abdeckung erhalten bleiben.

#### Scenario: Ersetzen eines gemischten Objekts

- **GIVEN** nur ein Teilbaum von `globalSettings` ist freigegeben
- **WHEN** die JSON-Änderung beim Ersetzen eines Elternobjekts einen fremden Wert entfernt
- **THEN** erfolgt kein Schreibvorgang und die Antwort enthält keine geschützten Inhalte

#### Scenario: Zulässige Sonderkonfiguration

- **GIVEN** eine frei benannte Seite ist dem Plugin vollständig zugeordnet und die Redaktion darf sie bearbeiten
- **WHEN** sie eine unterstützte Sonderabfrage ohne Formularfeld im JSON ändert
- **THEN** prüft der Host Revision und Berechtigung und bestätigt nach erneutem Lesen die Änderung samt unveränderten Geschwisterfeldern

#### Scenario: Zweites Dokument nicht bestätigt

- **GIVEN** zwei unabhängige Änderungen wurden angefordert
- **WHEN** nur für die erste Quelle ein erfolgreicher Abgleich und ein passendes Rücklesen vorliegen
- **THEN** meldet der Host die Ergebnisse getrennt und keinen Gesamterfolg
- **AND** offene Änderungen bleiben im Editor und bestätigte Änderungen werden nicht erneut gesendet
