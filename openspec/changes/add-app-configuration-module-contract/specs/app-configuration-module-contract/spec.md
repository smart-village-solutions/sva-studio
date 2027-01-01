## ADDED Requirements

### Requirement: Feldregister je Modul

Jedes bearbeitbare Feld einer Modulseite MUST genau einen Registereintrag mit Dokumenttyp, Pfad, Feldart, zuständigem Plugin, Lese- und Schreib-Action und Mindest-App-Version haben. Ein Feld MUST NOT mehreren Plugins gehören, ein Container MUST NOT pauschal einem Plugin zugeordnet werden. Für „Seiten & Navigation“ MAY ein Registereintrag gemäß [gemeinsamem Host-Vertrag](../../../add-shared-app-configuration/specs/plugin-platform/spec.md) ein bestätigtes Dokument oder einen abgegrenzten Teilbaum einschließlich unbekannter Eigenschaften abdecken. Der Host MUST bestehende speziellere Feldregeln durchsetzen und unzugeordnete Änderungen zurückweisen.

#### Scenario: Feld ohne Registereintrag

- **WHEN** ein Request ein Feld nennt, das weder einzeln noch durch einen bestätigten Registereintrag abgedeckt ist
- **THEN** lehnt der Server den Request ab und schreibt nichts

### Requirement: Bestandsfelder ziehen in die Modul-Plugins

Mit `add-app-general-configuration` MUST `alternativeLocation` dem Plugin der Seite Allgemein gehören, mit `add-app-design-configuration` `tileTitleLines` dem Plugin der Seite Design. Bis dahin MUST das jeweilige Feld bei `application-workspace` bleiben. Nach dem Umzug MUST `application-workspace.settings.*` das Feld NOT öffnen. Vor jedem Feldumzug MUST die Rollenverantwortung je Mandant für betroffene Bestandsrollen bestätigen, welche Lese- und Schreibrechte am Zielplugin erforderlich sind oder bewusst entfallen. Bestätigte Rechte MUST in der bestehenden Rollenverwaltung zugewiesen und vor der Umstellung geprüft werden. Ungeklärte Zuordnungen MUST den Feldumzug zurückhalten. Aus den bisherigen Rechten MUST NOT automatisch eine neue Modulberechtigung entstehen.

#### Scenario: Nur das alte Recht

- **GIVEN** `alternativeLocation` ist zum Allgemein-Plugin umgezogen und eine Rolle hat nur `application-workspace.settings.update`
- **WHEN** ein Request `alternativeLocation` ändert
- **THEN** antwortet der Server mit `rejected`, Grund `forbiddenField`, und schreibt nichts

#### Scenario: Betroffene Bestandsrolle behält bestätigten Zugriff

- **GIVEN** die Rollenverantwortung hat für eine bisherige Leserolle des Felds Lesezugriff im Zielplugin bestätigt und geprüft
- **WHEN** das Feld umzieht
- **THEN** bleibt es für die Rolle lesbar und die Rolle erwirbt kein Schreibrecht

#### Scenario: Rollenübergang ungeklärt

- **GIVEN** für eine betroffene Rolle fehlt die Entscheidung zum künftigen Zugriff
- **WHEN** die Feldumstellung vorbereitet wird
- **THEN** bleibt der Registereintrag beim bisherigen Plugin

### Requirement: Abgeleitete Lesefelder

Eine Modul-Spec MAY ein Feld festlegen, das der Server aus dem Rohtext ableitet und nur anzeigt. Ein solches Feld MUST NOT im Feldregister stehen, MUST als einfacher Wert ohne Feldzustand projiziert werden und MUST nur mit dem Leserecht eines Felds desselben Plugins in der Antwort stehen. Nennt ein Request es in Ausgangsstand, Änderungen oder Entscheidungen, MUST der Server es wie ein unbekanntes Feld ablehnen.

#### Scenario: Abgeleitetes Feld ändern

- **GIVEN** eine Modul-Spec legt ein abgeleitetes Lesefeld fest
- **WHEN** ein Request es in `changes` nennt
- **THEN** lehnt der Server den Request ab und schreibt nichts

### Requirement: Unterschlüssel von Listeneinträgen mit eigener Mindest-App-Version

Ein Registereintrag MAY einen Unterschlüssel der Einträge eines Listenfelds mit eigener Mindest-App-Version beschreiben. Er MUST demselben Plugin wie die Liste gehören und MUST NOT ein eigenes Feld in `changes` sein. Ändert das Listenfeld diesen Unterschlüssel in einer Variante unterhalb seiner Mindest-App-Version, MUST der Server mit `rejected`, Grund `belowMinAppVersion`, ohne Write ablehnen. Das Entfernen des Unterschlüssels MUST NOT als solche Änderung zählen: Eine App, die ihn nicht kennt, ist davon nicht betroffen.

#### Scenario: Unterschlüssel in älterer Variante

- **GIVEN** ein Unterschlüssel einer Liste wirkt ab App 3.0.0 und die Variante gilt „bis vor 3.0.0“
- **WHEN** ein Request ihn in einem Eintrag der Liste ändert
- **THEN** antwortet der Server mit `rejected`, Grund `belowMinAppVersion`, und schreibt nichts

#### Scenario: Unterschlüssel in älterer Variante entfernen

- **GIVEN** ein Unterschlüssel einer Liste wirkt ab App 3.0.0, die Variante gilt „bis vor 3.0.0“, und ein Eintrag enthält ihn
- **WHEN** ein Request ihn aus dem Eintrag entfernt
- **THEN** gilt für die Änderung keine Mindest-App-Version dieses Unterschlüssels, und der Server speichert

### Requirement: Rechte je Feld

Der Server MUST je Request die erlaubten Felder bestimmen: Plugin für den Mandanten aktiv und Lese-Action, für Änderungen und Konfliktentscheidungen zusätzlich die Schreib-Action. Projektion, Konfliktantwort und Ergebnis MUST nur erlaubte Felder enthalten. Ein nicht erlaubtes Feld in Ausgangsstand, Änderungen oder Entscheidungen MUST den ganzen Request ohne Write mit `rejected` ablehnen.

#### Scenario: Nur Wetterrechte

- **GIVEN** eine Rolle hat nur `weather.appConfiguration.read`
- **WHEN** sie `globalSettings` liest
- **THEN** enthält die Antwort nur die Wetter-Felder

#### Scenario: Gemischter Request

- **GIVEN** eine Rolle hat nur Wetter-Lese- und Schreibrecht
- **WHEN** ein Request ein Wetter-Feld und `tileTitleLines` ändert
- **THEN** antwortet der Server mit `rejected` und schreibt nichts

#### Scenario: Plugin nicht aktiv

- **GIVEN** das Plugin eines Felds ist für den Mandanten nicht aktiv
- **WHEN** ein Nutzer mit dessen Rechten die Seite oder die API aufruft
- **THEN** werden Seite und Request abgewiesen

### Requirement: Zugriff nur auf Dateien des eigenen Dokumenttyps

Variantenliste und Lesen nach ID MUST für Nutzer ohne `application-workspace.settings.read` nur Dateien mit exakt dem Namen eines Dokumenttyps liefern, von dem der Nutzer mindestens ein Feld lesen darf. Der Server MUST beim Lesen und Speichern nach ID den Namen des gelesenen Datensatzes prüfen und eine fremde Datei mit `rejected` ablehnen. Die Variante eines Folgedokuments MUST er selbst bestimmen. Von einem Leitdokument ohne lesbares Feld MUST er nur Versionsbereiche und abgeleitete Werte liefern. Mit `application-workspace.settings.read` MUST die Seite „App-Konfiguration“ weiter alle JSON-Dateien des Mandanten auflisten und öffnen können; Kopieren und Löschen bleiben bei `integration.manage`.

Für frei benannte Navigationsseiten MUST der Host die konkrete Variante dem freigegebenen Dokumenttyp zuordnen und den exakten gespeicherten Namen und die ID beim Öffnen und vor dem Schreiben erneut prüfen. Ein frei eingegebener Zielname, eine passende JSON-Form oder ein neu gesetzter Link MUST NOT allein ein Lese- oder Schreibrecht für das Zieldokument begründen. Die interne [Bestandsabfrage](../../../add-shared-app-configuration/specs/plugin-platform/spec.md#requirement-berechtigtes-lesen-des-vorhandenen-json-bestands) erweitert die vom Nutzer abrufbare Dateiliste nicht.

#### Scenario: Fremde Datei als neues Kachelziel

- **GIVEN** die Redaktion darf die Kachelseite bearbeiten und hat keinen Zugriff auf die Daten eines anderen Plugins
- **WHEN** sie den Namen einer Datei dieses Plugins als `staticJsonName` einträgt
- **THEN** erhält sie weder die Inhalte noch die Berechtigung, die fremde Datei als Navigationsseite zu ändern

#### Scenario: ID einer fremden Datei

- **GIVEN** eine Rolle hat nur Gutschein-Rechte
- **WHEN** ein Request die ID einer `globalSettings`-Variante nennt
- **THEN** antwortet der Server mit `rejected` und liefert keine Daten

#### Scenario: Folgedokument mit fremder ID

- **GIVEN** eine Seite bearbeitet ein Folgedokument zur gewählten Variante des Leitdokuments
- **WHEN** ein Request für das Folgedokument die ID einer anderen Variante nennt
- **THEN** lehnt der Server den Request ab und schreibt nichts

#### Scenario: App-Konfiguration zeigt alle Dateien

- **GIVEN** ein Nutzer hat `application-workspace.settings.read`
- **WHEN** er die Seite „App-Konfiguration“ öffnet
- **THEN** listet sie alle JSON-Dateien des Mandanten, auch solche ohne registrierten Dokumenttyp

### Requirement: Module mit dem Leserecht eines Moduls erreichbar

Der Eintrag „Module“ und die Übersicht MUST mit dem Leserecht irgendeines aktiven Moduls erreichbar sein und MUST nur die Kacheln erlaubter Module zeigen. Den Versionswähler der Übersicht MUST die Seite nur zeigen, wenn der Nutzer ein Feld von `globalSettings` lesen darf.

#### Scenario: Nur Gutschein-Recht

- **GIVEN** eine Rolle hat nur `vouchers.appConfiguration.read`
- **WHEN** der Nutzer „App“ öffnet
- **THEN** sieht er „Module“ und auf der Übersicht nur die Kachel „Gutscheine“ ohne Versionswähler

### Requirement: Ergebnisstatus für abgelehnte und ungültige Änderungen

Das Ergebnis MUST zusätzlich `rejected` mit Grund und `invalid` mit Feldfehlern kennen; beide MUST ohne Write enden. `invalid` MUST entstehen, wenn ein geänderter Wert das Save-Schema verletzt (Format, Grenzen, Länge) oder das Ergebnis nach den Konfliktentscheidungen eine Feld- oder Kombinationsregel verletzt.

#### Scenario: Kombination nach Konfliktentscheidung ungültig

- **GIVEN** zwei abhängige Felder sind im Konflikt und die Entscheidungen ergeben eine ungültige Kombination
- **WHEN** der Redakteur den Abgleich bestätigt
- **THEN** antwortet der Server mit `invalid` und den betroffenen Feldern und schreibt nichts

#### Scenario: Geänderter Wert außerhalb der Grenzen

- **WHEN** ein Request ein Zahlenfeld auf einen Wert über seiner Obergrenze ändert
- **THEN** antwortet der Server mit `invalid` und einem Feldfehler an diesem Feld und schreibt nichts

### Requirement: Einheitliche Feldzustände und Prüfung nur geänderter Felder

Jedes Feld MUST als `missing`, `null`, `unsupported` oder `value` projiziert werden; das Leseschema MUST nur den Typ prüfen. Grenzen und Formate MUST nur das Save-Schema für geänderte Felder prüfen; ein unveränderter Bestandswert außerhalb der Grenzen MUST das Speichern anderer Felder nicht sperren. Ein `unsupported`-Feld MUST schreibgeschützt bleiben. Eine Änderung MUST `{ set: Wert }` oder `{ remove: true }` sein, nie `null`.

#### Scenario: Bestandswert außerhalb der Grenzen

- **GIVEN** ein Zahlenfeld steht im Bestand über seiner Obergrenze
- **WHEN** der Redakteur ein anderes Feld ändert und speichert
- **THEN** wird gespeichert und das Zahlenfeld bleibt unverändert

#### Scenario: Schlüssel entfernen

- **WHEN** der Redakteur „Festlegung entfernen“ wählt und speichert
- **THEN** sendet die Seite `{ remove: true }` und der Abgleich entfernt den Schlüssel
- **AND** lehnt das Save-Schema `null` als Änderung ab

### Requirement: Feldart mit Zustand ohne Wert

Eine Feldart MAY statt `value` den Zustand `set` ohne Wert projizieren. Ein solches Feld MUST nur `missing`, `unsupported` und `set` kennen, und sein Wert MUST NOT in Antwort, Konflikt, Fehler oder Log gelangen.

#### Scenario: Geheimnis hinterlegt

- **GIVEN** ein Feld dieser Art hat im Bestand einen Wert
- **WHEN** ein Nutzer mit Leserecht die Seite öffnet
- **THEN** enthält die Antwort nur den Zustand `set` und keinen Wert

### Requirement: Felder unterhalb ihrer Mindest-App-Version

Endet der Bereich der gewählten Variante unterhalb der Mindest-App-Version eines Felds, MUST die Seite das Feld schreibgeschützt mit „Wirkt erst ab App {{Version}}.“ zeigen und der Server MUST Änderungen daran mit `rejected` ablehnen. Beginnt der Bereich darunter und endet darüber, MUST das Feld bearbeitbar bleiben und denselben Hinweis zeigen; der Hilfetext MUST NOT einen App-Standard nennen, den ältere Apps im Bereich nicht haben.

#### Scenario: Ältere Variante

- **GIVEN** ein Feld wirkt ab App 5.0.0 und die Variante gilt „ab 4.0.0 und vor 5.0.0“
- **WHEN** der Redakteur „Diese Version bearbeiten“ wählt
- **THEN** bleibt das Feld schreibgeschützt mit „Wirkt erst ab App 5.0.0.“

#### Scenario: Teilweise wirksame Variante

- **GIVEN** ein Feld wirkt ab App 5.0.0 und die Variante gilt „ab 4.0.0“ ohne Obergrenze
- **WHEN** der Redakteur die Seite öffnet
- **THEN** ist das Feld bearbeitbar und zeigt „Wirkt erst ab App 5.0.0.“

### Requirement: Listenfelder ohne falsche Zuordnung

Listen MUST tief und reihenfolgesensitiv verglichen werden; ohne Unterschied MUST nichts geschrieben werden. Hat sich eine Liste seit dem Laden geändert, MUST der Konflikt nur „Stand im Mainserver übernehmen“ erlauben, und der Server MUST `studio` ablehnen. Ausgenommen ist eine Liste mit fester Struktur, für die eine Modul-Spec den Abgleich je Eintrag festlegt, solange Struktur und eindeutige Kennungen gleich sind.

#### Scenario: Liste mit fester Struktur

- **GIVEN** eine Modul-Spec legt für eine Liste mit fester Struktur den Abgleich je Eintrag und Schlüssel fest
- **WHEN** sich im Mainserver nur ein anderer Schlüssel derselben Liste geändert hat
- **THEN** wird ohne Konflikt gespeichert und der fremde Wert bleibt erhalten

#### Scenario: Kennung nicht eindeutig

- **GIVEN** eine Modul-Spec legt für eine Liste den Abgleich je Eintrag fest und zwei Einträge haben dieselbe Kennung
- **WHEN** sich im Mainserver ein Schlüssel eines Eintrags geändert hat und ein Redakteur die Liste mit `choices: studio` speichern will
- **THEN** lehnt der Server ab und die Seite bietet nur „Stand im Mainserver übernehmen“

#### Scenario: Fremdes Einfügen vor dem Speichern

- **GIVEN** jemand fügt im Mainserver vor dem ersten Eintrag einen neuen ein
- **WHEN** ein Redakteur seine geladene Liste mit `choices: studio` speichern will
- **THEN** lehnt der Server ab und die Seite bietet nur „Stand im Mainserver übernehmen“

### Requirement: Herkunft von Listeneinträgen

Jeder Listeneintrag MUST seinen Index im geladenen Stand als `origin` tragen, ein neuer Eintrag `origin: null`. Ein `origin`, der außerhalb der geladenen Liste liegt oder doppelt vorkommt, MUST der Server ohne Write mit `rejected`, Grund `invalidOrigin`, ablehnen. Hat der Eintrag im Mainserver inzwischen eine andere Kennung, gilt die Liste als seit dem Laden geändert (Konflikt). Eindeutig sein MUST nur ein `origin` ungleich `null`; mehrere neue Einträge MUST erlaubt sein.

#### Scenario: Mehrere neue Einträge

- **GIVEN** die Liste ist seit dem Laden unverändert
- **WHEN** ein Request zwei neue Einträge mit `origin: null` sendet
- **THEN** wird gespeichert und beide Einträge stehen in der Liste

#### Scenario: Doppelter origin

- **WHEN** zwei Einträge eines Requests denselben `origin` 0 tragen
- **THEN** antwortet der Server mit `rejected`, Grund `invalidOrigin`, und schreibt nichts

### Requirement: Feldgruppen gemeinsam entscheiden

Eine Modul-Spec MAY Felder zu einer Gruppe zusammenfassen, die im Konflikt gemeinsam entschieden wird. Die Seite MUST dann eine Entscheidung für die ganze Gruppe anbieten. Unterschiedliche `choices` innerhalb einer Gruppe MUST der Server ohne Write mit `rejected` ablehnen. Nennt die Konfliktzeile der Gruppe eines Objekt-Schalters auch Felder, die der Redakteur nicht geändert hat und die sich im Mainserver seit dem Laden geändert haben, und tragen diese Felder in `choices` „Meine Änderung“ (`studio`), MUST der Server ihnen den Wert beim Laden zurückgeben, damit gespeichert wird, was die Zeile zeigt. Felder ohne eigene Entscheidung und Felder anderer Gruppen MUST er unverändert lassen. Ein Feld, dessen Wert beim Laden fehlte, MUST der Server entfernen. Einen Wert, der die Speicherregel nicht erfüllt oder anders geschrieben würde, als er geladen wurde, MUST er nicht schreiben; die Zeile MUST dann den Wert im Mainserver zeigen. Wiederhergestellte Felder MUST wie Änderungen für die Mindest-App-Version zählen.

#### Scenario: Geteilte Entscheidung in einer Gruppe

- **GIVEN** zwei Felder bilden eine Gruppe und eines hat einen Konflikt
- **WHEN** ein Request für das eine `studio` und für das andere `mainserver` wählt
- **THEN** antwortet der Server mit `rejected` und schreibt nichts

#### Scenario: „Meine Änderung“ stellt die gezeigte Gruppe wieder her

- **GIVEN** der Redakteur ändert ein Feld der Gruppe eines Objekt-Schalters, und im Mainserver hat jemand seit dem Laden ein anderes Feld derselben Gruppe geändert
- **WHEN** die Konfliktzeile beide Felder nennt und der Redakteur „Meine Änderung“ wählt und bestätigt
- **THEN** schreibt der Server die Änderung des Redakteurs und gibt dem anderen Feld seinen Wert beim Laden zurück

#### Scenario: Ein nicht lesbarer Wert bleibt stehen

- **GIVEN** der Mainserver hält ein Feld der Gruppe seit dem Laden in einer Form, die das Studio nicht lesen kann
- **WHEN** der Redakteur ein anderes Feld der Gruppe ändert und „Meine Änderung“ wählt
- **THEN** zeigt die Konfliktzeile für dieses Feld den Stand im Mainserver, und der Server speichert die Änderung, ohne das Feld zurückzuschreiben

#### Scenario: Mindestversion nur für zurückgeschriebene Felder

- **GIVEN** eine Variante, in der ein Feld der Gruppe noch nicht wirkt
- **WHEN** der Redakteur den Schalter der Gruppe ausschaltet und „Meine Änderung“ wählt
- **THEN** speichert der Server das Ausschalten, weil er die Unterfelder nicht zurückschreibt und ihre Mindestversion deshalb nicht zählt

#### Scenario: Andere Gruppen stellen nichts wieder her

- **GIVEN** eine Gruppe ohne Objekt-Schalter, und ein Request trägt für ein nicht geändertes Feld der Gruppe „Meine Änderung“
- **WHEN** der Mainserver dieses Feld seit dem Laden geändert hat
- **THEN** behält das Feld den Wert im Mainserver

### Requirement: Fehlende Datei nur mit Hinweis

Fehlt die Datei eines Dokumenttyps für die App, MUST die Seite (bei mehreren Dokumenten: der Bereich dieses Dokuments) den Hinweis „Für diese App gibt es diese Einstellungen noch nicht. Das SVS-Team legt sie im Mainserver an.“ ohne Felder zeigen. Die Modulseite MUST NOT die fehlende Datei anlegen. Eine ausdrücklich angeforderte neue Navigationsseite in 1d ist eine separate Variantenaktion nach dem [Navigationsvertrag](../../../add-app-navigation-configuration/specs/app-navigation-configuration/spec.md) und erfordert `integration.manage`.

#### Scenario: Datei fehlt

- **WHEN** ein Redakteur eine Modulseite öffnet, deren Datei es nicht gibt
- **THEN** sieht er den Hinweis, keine Felder und die Speicherleiste „Keine Änderungen“

### Requirement: Mindest-App-Version je Wert einer Auswahl

Ein Registereintrag der Feldart Auswahl MAY je Wert eine eigene Mindest-App-Version nennen. Endet der Bereich der Variante bei oder unter ihr, MUST der Wert nicht wählbar sein und der Server MUST seine Wahl mit `rejected`, Grund `belowMinAppVersion`, ohne Write ablehnen. Einen Wert, den der Eintrag gar nicht anbietet, MUST der Server mit `invalid` ablehnen.

#### Scenario: Wert vor seiner Version

- **GIVEN** ein Wert wirkt ab App 4.1.0 und die Variante gilt „bis vor 4.1.0“
- **WHEN** ein Request diesen Wert wählt
- **THEN** antwortet der Server mit `rejected`, Grund `belowMinAppVersion`, und schreibt nichts

#### Scenario: Wert nicht angeboten

- **WHEN** ein Request einen Wert wählt, den der Registereintrag nicht anbietet
- **THEN** antwortet der Server mit `invalid` und einem Feldfehler an diesem Feld und schreibt nichts

### Requirement: Variante je Folgedokument

Speichert eine Modulseite gekoppelte Dokumente als Leit- und Folgedokumente, MUST der Server zur gewählten Variante des Leitdokuments die Variante jedes Folgedokuments selbst bestimmen. Passend MUST nur eine versionierte Variante mit genau demselben Bereich sein. Eine unversionierte Einzelvariante MUST nur von der neuesten Variante aus bearbeitbar sein, mit „Gilt für alle App-Versionen.“. Sonst MUST der Server Änderungen mit `rejected`, Grund `documentRangeMismatch`, ohne Write ablehnen. Unabhängige Quellen in „Seiten & Navigation“ werden einzeln gespeichert und sind keine Folgedokumente.

#### Scenario: Gleicher Bereich

- **GIVEN** die gewählte Variante von `globalSettings` gilt „ab 4.0.0 und vor 5.0.0“ und das Folgedokument hat eine Variante mit genau diesem Bereich
- **WHEN** der Redakteur ein Feld des Folgedokuments ändert und speichert
- **THEN** schreibt der Server in diese Variante

#### Scenario: Anderer Bereich

- **GIVEN** die gewählte Variante gilt „ab 4.0.0 und vor 5.0.0“ und das Folgedokument hat nur eine Variante „ab 3.0.0 und vor 5.0.0“
- **WHEN** ein Request ein Feld des Folgedokuments ändert
- **THEN** antwortet der Server mit `rejected`, Grund `documentRangeMismatch`, und schreibt nichts

#### Scenario: Unversioniertes Folgedokument

- **GIVEN** das Folgedokument hat nur eine Variante ohne Version
- **WHEN** der Redakteur die neueste Variante des Leitdokuments wählt
- **THEN** sind die Felder bearbeitbar mit „Gilt für alle App-Versionen.“
- **AND** sind sie bei einer älteren Variante schreibgeschützt

### Requirement: Mindest-App-Version in Folgedokumenten

Für Felder eines Folgedokuments MUST der Bereich der Variante dieses Dokuments zählen, nicht der des Leitdokuments. Ein der neuesten Leitvariante zugeordnetes unversioniertes Folgedokument MUST für diese Prüfung als „alle App-Versionen“ ohne Bereichsgrenzen gelten. Ein Feld mit Mindest-App-Version MUST dort bearbeitbar bleiben und „Wirkt erst ab App {{Version}}.“ anzeigen.

#### Scenario: Feld ab 4.1.2 im unversionierten Folgedokument

- **GIVEN** ein Folgedokument gibt es nur unversioniert und ein Feld darin wirkt ab App 4.1.2
- **WHEN** der Redakteur die neueste Variante des Leitdokuments wählt
- **THEN** ist das Feld bearbeitbar mit „Gilt für alle App-Versionen.“ und „Wirkt erst ab App 4.1.2.“

### Requirement: Speichern über mehrere Dokumente

Der Server MUST alle betroffenen Dokumente vor dem ersten Write auf Konflikte prüfen und bei einem Konflikt keines schreiben. Er MUST nur geänderte Dokumente in fester Reihenfolge schreiben, jedes mit `expectedRevision`. Jeder Write MUST durch Readback bestätigt werden, bevor der Server das nächste Dokument schreibt. Bei einem fehlgeschlagenen oder unbestätigten Write MUST die Schreibfolge enden. Bestätigte Writes MUST erhalten bleiben. Das Ergebnis MUST jedes betroffene Dokument als bestätigt, fehlgeschlagen, unbestätigt oder unbearbeitet ausweisen. Bei einem unbestätigten Write MUST die Seite „Ausgang ungeklärt“ anzeigen. Vor einem erneuten Speichern MUST sie alle betroffenen Dokumente frisch lesen und nur verbleibende Änderungen auf dem neuen Stand abgleichen. Der Server MUST NOT Writes automatisch wiederholen.

#### Scenario: Konflikt in einem Dokument

- **GIVEN** ein Speichern ändert zwei Dokumente und eines hat seit dem Laden einen Konflikt
- **WHEN** der Redakteur speichert
- **THEN** schreibt der Server keines der beiden und nennt das Dokument mit Konflikt

#### Scenario: Zweiter Write scheitert

- **GIVEN** der erste Write ist bestätigt
- **WHEN** der zweite Write fehlschlägt
- **THEN** nennt das Ergebnis das erste Dokument als gespeichert und das zweite als nicht gespeichert

#### Scenario: Erster Write scheitert

- **GIVEN** zwei Dokumente haben Änderungen
- **WHEN** der erste Write fehlschlägt
- **THEN** bleibt der zweite Write aus und das Ergebnis unterscheidet „fehlgeschlagen“ von „unbearbeitet“

#### Scenario: Erster Write unbestätigt

- **GIVEN** zwei Dokumente haben Änderungen
- **WHEN** der Readback den ersten Write nicht bestätigt
- **THEN** bleibt der zweite Write aus und die Seite zeigt „Ausgang ungeklärt“
- **AND** liest alle Dokumente vor einem neuen Speicherauftrag frisch und gleicht nur die verbleibenden Änderungen ab

### Requirement: Leitdokument fehlt

Fehlt das Leitdokument oder ist es nicht lesbar, MUST die ganze Seite nur den Hinweis zur fehlenden Datei zeigen, ohne Felder der Folgedokumente.

#### Scenario: globalSettings fehlt

- **GIVEN** `globalSettings` ist Leitdokument und fehlt für die App
- **WHEN** der Redakteur die Seite öffnet
- **THEN** sieht er nur den Hinweis zur fehlenden Datei und die Speicherleiste „Keine Änderungen“

### Requirement: Leitdokument ohne lesbares Feld

Hat das Leitdokument einer Seite kein Feld, das der Nutzer lesen darf, MUST der Server ausschließlich die Versionsbereiche seiner Varianten und die für diese Seite spezifizierten abgeleiteten Werte liefern. Das gilt nur, wenn der Nutzer mindestens ein Feld der Seite lesen darf. Rohinhalt und IDs MUST NOT an den Client gehen. Die IDs MUST der Server selbst bestimmen.

#### Scenario: Nur Rechte für Folgedokumente

- **GIVEN** eine Rolle darf nur Felder in Folgedokumenten lesen
- **WHEN** der Nutzer die Seite öffnet
- **THEN** enthält die Antwort die Bereiche des Leitdokuments ohne IDs und ohne Inhalt

#### Scenario: ID des Leitdokuments ohne Leserecht

- **GIVEN** eine Rolle ohne `application-workspace.settings.read` darf kein Feld von `globalSettings` lesen
- **WHEN** ein Request die ID einer `globalSettings`-Variante nennt
- **THEN** antwortet der Server mit `rejected` (`foreignDocument`) und liefert keine Daten

### Requirement: Abgeleitete Werte aus dem Leitdokument

Der Server MAY aus dem Leitdokument Werte ableiten, die eine Modul-Spec festlegt, und sie als abgeleitete Lesefelder liefern, auch wenn der Nutzer kein Feld des Leitdokuments lesen darf. Rohinhalt und IDs des Leitdokuments MUST NOT an den Client gehen.

#### Scenario: Abgeleiteter Wert ohne Leserecht am Leitdokument

- **GIVEN** eine Rolle darf nur Felder in Folgedokumenten lesen
- **WHEN** die Modul-Spec einen Wert aus dem Leitdokument ableitet
- **THEN** enthält die Antwort diesen Wert, aber weder ID noch Inhalt des Leitdokuments

### Requirement: Objekt-Schalter lesen und schreiben

Ein Objekt-Schalter MUST `false`, `null` und einen fehlenden Schlüssel als aus, ein Objekt als an mit einzeln projizierten Unterfeldern und `true` als an mit Unterfeldern im Zustand `missing` lesen; andere Typen MUST `unsupported` sein. Die Projektion MUST `false`, `null` und fehlende Werte getrennt erhalten, damit die Seite zustandsabhängige Hilfetexte aus der Modul-Spec zeigen kann. Änderungen MUST nur `{ set: boolean }` sein. Ausschalten MUST `false` schreiben; gehen bekannte Unterwerte verloren, MUST die Seite vorher fragen und sie nennen.

#### Scenario: Ja-Wert im Bestand

- **GIVEN** der Wert des Objekt-Schalters ist `true`
- **WHEN** der Redakteur ein Unterfeld setzt und speichert
- **THEN** ist der Schalter weiter an und der Wert ist ein Objekt mit diesem Unterfeld

#### Scenario: Ausschalten mit bekannten Unterwerten

- **GIVEN** das Objekt enthält nur Unterwerte aus dem Feldregister
- **WHEN** der Redakteur ausschaltet und den Dialog bestätigt
- **THEN** steht am Pfad `false`

### Requirement: Ausschalten nur ohne unbekannte Angaben

Enthält das Objekt eines Objekt-Schalters Schlüssel, die nicht im Feldregister stehen, MUST die Seite den Schalter gesperrt zeigen mit „Ausschalten ist hier nicht möglich, weil die Einstellungen Angaben enthalten, die das Studio nicht kennt. Das SVS-Team kann sie im Mainserver ausschalten.“ Ein Request, der trotzdem ausschaltet, MUST mit `invalid`, Code `switchOffUnknownContent`, ohne Write enden.

#### Scenario: Unbekannter Schlüssel im Objekt

- **GIVEN** das Objekt enthält einen Schlüssel, der nicht im Feldregister steht
- **WHEN** ein Request den Schalter auf `false` setzt
- **THEN** antwortet der Server mit `invalid`, Code `switchOffUnknownContent`, und die Datei bleibt byte-gleich

### Requirement: Unterfelder eines ausgeschalteten Objekt-Schalters

Ist ein Objekt-Schalter aus, MUST die Seite seine Unterfelder ausblenden. Schaltet der Redakteur ihn ein, MUST die Seite die Unterfelder sofort zeigen, ohne zu speichern.

#### Scenario: Einschalten zeigt Unterfelder

- **GIVEN** der Wert des Objekt-Schalters ist `false`
- **WHEN** der Redakteur den Schalter einschaltet
- **THEN** zeigt die Seite die Unterfelder sofort und die Speicherleiste meldet eine ungespeicherte Änderung

### Requirement: Objekt-Schalter ausschalten und zugleich ändern

Ein Request, der einen Objekt-Schalter ausschaltet und zugleich Unterfelder ändert, MUST mit `invalid`, Code `switchOffWithValues`, ohne Write enden.

#### Scenario: Aus und Wert zugleich

- **WHEN** ein Request den Schalter auf `false` setzt und ein Unterfeld ändert
- **THEN** antwortet der Server mit `invalid`, Code `switchOffWithValues`, und schreibt nichts

### Requirement: Unterfelder nur bei eingeschaltetem Objekt-Schalter

Ändert ein Request Unterfelder, während der Schalter aus ist, und schaltet er ihn nicht im selben Request ein, MUST der Server mit `invalid`, Code `requiresEnabled`, an den Unterfeldern ohne Write antworten. Der Server MUST NOT das Objekt nebenbei anlegen. Einschalten und Unterfelder setzen im selben Request MUST erlaubt sein. Hat der Redakteur den Schalter beim Laden eingeschaltet gesehen, wurde er seitdem im Mainserver ausgeschaltet, und entscheidet der Redakteur den Gruppenkonflikt mit „Meine Änderung“, MUST der Server den Schalter wieder einschalten und die Unterfelder schreiben; die Konfliktzeile zeigt den Schalter dafür als „An“.

#### Scenario: Unterfeld bei fehlendem Schalter

- **GIVEN** der Schlüssel des Objekt-Schalters fehlt
- **WHEN** ein Request nur ein Unterfeld setzt
- **THEN** antwortet der Server mit `invalid`, Code `requiresEnabled`, und die Datei bleibt byte-gleich

#### Scenario: Einschalten mit Unterfeld

- **GIVEN** der Wert des Objekt-Schalters ist `false`
- **WHEN** ein Request ihn einschaltet und ein Unterfeld setzt
- **THEN** steht am Pfad ein Objekt mit diesem Unterfeld

#### Scenario: Eigene Änderung nach fremdem Ausschalten behalten

- **GIVEN** der Schalter war beim Laden an, der Redakteur ändert ein Unterfeld, und inzwischen hat jemand den Schalter im Mainserver auf `false` gesetzt
- **WHEN** der Redakteur im Abgleich „Meine Änderung“ wählt und bestätigt
- **THEN** steht am Pfad ein Objekt mit dem geänderten Unterfeld
- **AND** mit „Stand im Mainserver“ bleibt der Schalter `false`

### Requirement: Konflikt am ganzen Objekt

Schalter und Unterfelder eines Objekt-Schalters MUST eine Feldgruppe bilden. Hat sich der Wert am Pfad seit dem Laden im Mainserver geändert (tiefer Vergleich), MUST jede Änderung am Schalter oder an Unterfeldern ein Gruppenkonflikt sein. Änderungen an anderen Stellen des Dokuments MUST NOT einen Konflikt auslösen.

#### Scenario: Fremde Änderung im Objekt

- **GIVEN** jemand hat nach dem Laden einen Schlüssel im Objekt geändert
- **WHEN** der Redakteur ein Unterfeld ändert und speichert
- **THEN** zeigt die Seite einen Konflikt für die Gruppe und schreibt nichts

#### Scenario: Fremde Änderung außerhalb

- **GIVEN** jemand hat nach dem Laden ein Feld außerhalb des Objekts geändert
- **WHEN** der Redakteur ein Unterfeld ändert und speichert
- **THEN** wird ohne Konflikt gespeichert
