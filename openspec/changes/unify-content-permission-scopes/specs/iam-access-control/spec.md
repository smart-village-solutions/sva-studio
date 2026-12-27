## MODIFIED Requirements

### Requirement: Rollenrechte koennen Assignment-Scopes fuer Datensatzzugriffe tragen

Das System SHALL Rollen-Rechte-Zuordnungen für scopefähige Datensatzrechte mit einem Assignment-Scope `all`, `own` oder `organization` speichern und auswerten. Für Inhaltsrechte einschließlich `content.transferOwnership` MUST es neue und bestehende Zuweisungen unterscheiden. Bei anderen Rechten bleibt die bisherige Interpretation reiner ID-Listen erhalten.

#### Scenario: Neue Zuweisung und ältere Rollenclients

- **WHEN** eine Rolle eine neue scopefähige Inhaltsberechtigung erhält
- **THEN** ist `all` vorausgewählt und gilt auch bei fehlender Scope-Angabe für diese neue Zuweisung
- **AND** eine ausdrückliche gültige Auswahl hat Vorrang

#### Scenario: Legacy-Rollenpayload bleibt kompatibel

- **GIVEN** eine Rolle enthält eingeschränkte Inhaltsrechte
- **WHEN** ein Update nur `permissionIds` oder bestehende Zuweisungen ohne Scope sendet
- **THEN** behalten weiterhin enthaltene Inhaltsrechte ihren gespeicherten Scope
- **AND** nur eine explizite gültige Scope-Änderung kann diese Einschränkung erweitern
- **AND** eine ausdrücklich entfernte Berechtigung entfällt

#### Scenario: Fehlerhafte Zuweisung

- **WHEN** eine Anfrage einen unbekannten Scope oder eine Einschränkung für Create enthält
- **THEN** weist der Server die gesamte Rollenänderung ohne Teiländerung zurück
- **AND** eine technische Darstellung von Create mit dem neutralen Speicherwert `all` begründet keine Scope-Auswahl

#### Scenario: Own-Scope verlangt IAM-Ownership

- **WHEN** eine Autorisierungsanfrage für ein Datensatzrecht auf `own` trifft
- **THEN** muss bei lokalen Inhalten `ownerUserId` beziehungsweise `owner_user_id` dem aktuellen Konto entsprechen
- **AND** bei Mainserver-Inhalten muss die persönliche Bindung des aktuellen DataProviders an dieses Konto bestätigt sein
- **AND** `createdByAccountId` oder `creator_account_id` allein genügt nicht
- **AND** fehlende oder fremde Zuordnungen erlauben keinen Zugriff über diesen Scope

#### Scenario: Organization-Scope folgt IAM-Ownership und aktiver Session-Organisation

- **WHEN** eine Autorisierungsanfrage für ein Datensatzrecht auf `organization` trifft
- **THEN** umfasst der Scope eigene Inhalte sowie lokale Inhalte mit passender `ownerOrganizationId` der aktiven Organisation
- **AND** bei Mainserver-Inhalten kommen zu den eigenen Inhalten diejenigen mit bestätigter Bindung des aktuellen DataProviders an die aktive Organisation hinzu
- **AND** persönliche Inhalte anderer Mitglieder bleiben ausgeschlossen
- **AND** nach Wechsel von A nach B gilt B anstelle von A und ohne aktive Organisation gilt für Inhalte nur `own`

## ADDED Requirements

### Requirement: Inhaltsaktionen prüfen Leserecht und Aktionsrecht am selben Datensatz

Studio MUST Read für Listen und Details serverseitig durchsetzen. Update und Delete MUST zusätzlich zum jeweiligen Aktionsrecht Read am selben aktuellen Inhalt voraussetzen. Alle drei Scopes bleiben unabhängig konfigurierbar. Diese Regeln gelten pro Datensatz auch bei unterstützten Sammelaktionen und direkten API-Aufrufen.

#### Scenario: Unterschiedlich weite Rechte

- **GIVEN** Read gilt für `own`, Update für `organization` und Delete für `all`
- **WHEN** das Konto einen fremden Inhalt der aktiven Organisation direkt adressiert
- **THEN** bleibt der Inhalt in der Liste verborgen und Detailzugriff, Änderung und Löschung werden verweigert
- **AND** umgekehrt erweitert Read `all` kein engeres Aktionsrecht

#### Scenario: Einzelne Baustelle löschen

- **WHEN** Read und `construction-sites.delete` die ausgewählte Baustelle erlauben
- **THEN** ist die bestätigte Einzellöschung ohne Update-Recht möglich
- **AND** Sammellöschungen bleiben ausgeschlossen

#### Scenario: Unklare Bindung eines Mainserver-Inhabers

- **WHEN** die Zuordnung des aktuellen DataProviders zu einem Konto oder einer Organisation fehlt oder widersprüchlich ist
- **THEN** begründet weder `own` noch `organization` Zugriff
- **AND** Read `all` umfasst weiterhin die über autorisierte Zugänge gelieferten Inhalte der Instanz
- **AND** auch `all` überwindet keine Instanzgrenze

### Requirement: Rollenbezogener Transferscope gilt für den bisherigen Inhaber

Studio MUST `content.transferOwnership` einmal je Rolle mit `own`, `organization` oder `all` anbieten. Der Server MUST bei der Zielsuche und erneut bei der Einzel- oder Sammelübertragung je Quellinhalt Read, die fachliche Update-Aktion des Inhaltstyps und `content.transferOwnership` gemeinsam verlangen. Fehlt die Update-Aktion, ist keine Übertragung zulässig. Die zusätzliche Update-Prüfung gilt nur für die Quelle. Typunterstützung, Zielvalidierung und weitere Autorisierungsbedingungen des Transfervertrags bleiben verbindlich.

#### Scenario: Rollenänderung erhält die wirksame Beschränkung

- **WHEN** ein Administrator Transfer mit `own` oder `organization` speichert, die Rolle erneut öffnet und ein anderes Recht ändert
- **THEN** stimmen ausgewählter, gespeicherter und wirksamer Transferscope nach beiden Schreibvorgängen überein

#### Scenario: Fehlende Freigabe

- **WHEN** eines der drei Rechte Read, Update oder Transfer am Quellinhalt fehlt
- **THEN** verweigert der Server Zielsuche und Übertragung auch bei Vorliegen der beiden anderen Rechte

#### Scenario: Engeres Bearbeitungsrecht begrenzt den Transfer

- **GIVEN** Read und Transfer gelten für `all`, Update nur für `own`
- **WHEN** das Konto eigene und fremde Inhalte zur Übertragung auswählt
- **THEN** kommen nur eigene persönliche Inhalte infrage
- **AND** entfällt das Bearbeitungsrecht nach der Zielsuche, bleibt der bisherige Inhaber beim Übertragungsversuch unverändert

#### Scenario: Gemischte Sammelübertragung

- **GIVEN** Read und Update `all` sowie Transfer `organization` bei aktiver Organisation A
- **WHEN** eigene Inhalte, Inhalte von A und B sowie persönliche Inhalte anderer Mitglieder übertragen werden sollen
- **THEN** kommen nur eigene Inhalte und Inhalte von A infrage, bei Transfer `own` nur eigene persönliche Inhalte
- **AND** abgelehnte Datensätze behalten ihren Inhaber
- **AND** nach Erfolg entscheidet der neue Inhaber über den weiteren Zugriff

#### Scenario: Transfer ohne eindeutige lokale Zuordnung

- **GIVEN** Read, Update und Transfer gelten für `all` und der aktuelle DataProvider wurde frisch gelesen
- **WHEN** dessen lokale Zuordnung unklar ist und alle übrigen Bedingungen erfüllt sind
- **THEN** darf der sichtbare unterstützte Inhalt innerhalb der Instanz übertragen werden
