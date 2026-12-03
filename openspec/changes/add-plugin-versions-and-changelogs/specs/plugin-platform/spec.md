## ADDED Requirements

### Requirement: Jedes Plugin besitzt eine Version und einen Produktstatus

Der validierte Plugin-Katalog MUST für jeden enthaltenen Workspace- und installierten Plugin-Eintrag die ausgelieferte SemVer-Version und genau einen der Produktstatus `in-development` oder `active` führen. Der Manifest-Vertrag MUST beide Angaben verlangen. Die bestehende Vorschau-Regel MUST erhalten bleiben.

#### Scenario: Vorschau bleibt im Katalog sichtbar

- **GIVEN** ein Plugin ist als `in-development` deklariert
- **WHEN** das zugehörige Profil geladen wird
- **THEN** zeigt die Modulübersicht Version und **In Entwicklung**
- **AND** das Plugin registriert keine aktiven Beiträge

#### Scenario: Produktstatus und Mandantenaktivierung werden getrennt angezeigt

- **GIVEN** ein produktiv freigegebenes Plugin ist für einen Mandanten nicht aktiviert
- **WHEN** eine berechtigte Person den betreffenden Katalogeintrag betrachtet
- **THEN** zeigt der Eintrag den Produktstatus **Aktiv**
- **AND** die Modulverwaltung zeigt die tatsächliche Mandantenaktivierung

#### Scenario: Ein Plugin wird neu hinzugefügt oder aktualisiert

- **WHEN** das Manifest eine ungültige SemVer-Version oder einen fehlenden oder unbekannten Status enthält
- **THEN** scheitert die Katalogprüfung

#### Scenario: Version ändert sich bei identischer Aktivierungsrichtlinie

- **GIVEN** eine bestehende Mandantenaktivierung oder eine manuelle Aktivierungsentscheidung
- **WHEN** nur die Plugin-Version wechselt und die Aktivierungsrichtlinie gleich bleibt
- **THEN** bleiben Aktivierung und manuelle Entscheidung erhalten
- **AND** ein späterer echter Richtlinienwechsel wird weiterhin erkannt

### Requirement: Plugin-Changelogs sind an unabhängige Plugin-Versionen gebunden

Studio MUST beim Klick auf die Plugin-Version den Changelog genau der Version anzeigen, die der aktuelle Katalog ausliefert. Für neue auslieferungsrelevante interne Plugin-Änderungen MUST derselbe PR die Version und einen zugeordneten Changelog-Eintrag ändern. Der Studio-Release-Prozess MUST neue interne Plugin-Versionen mit einem eindeutigen Plugin-Git-Tag und den zugehörigen Release Notes verknüpfen. Für extern installierte Plugins MUST Studio die Release Notes der gepinnten Paketversion verwenden.

#### Scenario: Studio liefert ein unverändertes Plugin erneut aus

- **GIVEN** eine veröffentlichte Plugin-Version hat einen zugeordneten Changelog
- **WHEN** ein Studio-Release diese Plugin-Version erneut ausliefert
- **THEN** bleiben Plugin-Version, Release-Zuordnung und angezeigter Changelog identisch

#### Scenario: Genau ein internes Plugin ändert sich auslieferungsrelevant

- **WHEN** ein PR die Änderung mit neuer Plugin-Version und zugeordnetem Changelog einführt
- **THEN** erhält beim Release nur dieses Plugin in dem Vergleich eine neue Plugin-Version und einen zugehörigen Tag
- **AND** in der Modulübersicht enthält der Changelog die Einträge dieser Plugin-Version

#### Scenario: Eine Versionshistorie fehlt oder ist vorübergehend nicht erreichbar

- **WHEN** der Changelog für eine unveröffentlichte Version, eine Bestandsversion ohne belegbare Historie oder bei einem Abruffehler geöffnet wird
- **THEN** zeigt Studio den jeweiligen Zustand ausdrücklich an
- **AND** die Version bleibt sichtbar und die Modulverwaltung bedienbar

### Requirement: Jedes externe Plugin-Update wird vor der Übernahme in Studio geprüft

Jede neue externe Plugin-Paketidentität MUST über einen geprüften Studio-PR übernommen werden. Der PR MUST die exakte Paketversion und Integrität, deren Changelog, den Prüfnachweis des Plugin-Teams für dieses Artefakt sowie einen erfolgreichen Kompatibilitätsnachweis für das betroffene Studio-Profil belegen. Die Übernahme MUST nach Review erfolgen. Relevante Änderungen der genutzten Studio-, SDK- oder UI-Verträge MUST auch bei unveränderter externer Paketversion die betroffene Host-Kompatibilität prüfen.

#### Scenario: Externes Update hat einen passenden Nachweis

- **WHEN** der Studio-PR genau das geprüfte Paket pinnt
- **THEN** prüft Studio-CI dieses Paket im betroffenen Profil einschließlich der betroffenen Bedien-, Berechtigungs-, Migrations- oder Job-Pfade
- **AND** die Übernahme setzt erfolgreiche Pflichtchecks und Review voraus

#### Scenario: Nachweis gehört zu einem anderen Paket

- **WHEN** der Paketnachweis fehlt, die Paketidentität abweicht oder der Host-Test scheitert
- **THEN** ist der Update-PR nicht zur Übernahme freigegeben

## MODIFIED Requirements

### Requirement: Serialisierbarer Plugin-Manifest-Vertrag

Das System SHALL für veröffentlichte Plugins einen serialisierbaren Plugin-Manifest-Vertrag definieren.

Der Manifest-Vertrag MUST mindestens enthalten:

- `pluginId`
- `version` als SemVer
- `status` mit `in-development` oder `active`
- Host-Kompatibilitätsangaben
- deklarierte Plattform-Capabilities
- Entry-Points für Browser, Server und optionale Job-/Worker-Beiträge
- optional deklarierte Migrations- oder Setup-Anforderungen
- optional deklarierte Runtime-Anforderungen für hostseitig bereitgestellte Ausführungskontexte

#### Scenario: Manifest beschreibt ein publizierbares Plugin vollständig

- **GIVEN** ein externes Plugin wird paketiert
- **WHEN** der Host nur das Manifest liest
- **THEN** kann er Kompatibilität, Plugin-Identität, verfügbare Entry-Points und benötigte Plattform-Capabilities prüfen
- **AND** er muss dafür keinen unvalidierten Plugin-Code vorzeitig ausführen

#### Scenario: Job-Entry-Point deklariert eine Host-Runtime-Anforderung

- **GIVEN** ein Plugin veröffentlicht einen `jobs`-Entry-Point
- **WHEN** der Host das Manifest validiert
- **THEN** enthält das Manifest eine deklarative Job-Runtime-Anforderung
- **AND** der Host kann daraus den benötigten host-owned Runtime-Contract bestimmen, bevor er Plugin-Code ausführt

### Requirement: Benannte Profile nutzen den validierten Workspace-Katalog

Das System MUST die Workspace-Katalogeinträge der Profile `studio` und `ssf` aus demselben validierten Host-Katalog ableiten. Die Ableitung MUST die bestehende Profilzuordnung, die relative Reihenfolge und den Verfügbarkeitszustand der Einträge erhalten. Installierte Einträge MUST aus der bestehenden manifestgeprüften Profilauflösung ergänzt werden.

#### Scenario: Ein Workspace-Plugin wird einmal im Katalog deklariert

- **GIVEN** ein neues Studio-Workspace-Paket ist verknüpft und stellt gültige Route und Action bereit
- **WHEN** ein Entwickler es im zentralen Host-Katalog aktiviert
- **THEN** materialisiert Studio seine Route und Action im Host-Snapshot
- **AND** SSF materialisiert seine Beiträge nicht
- **AND** es ist keine zweite Deklaration in einem benannten TypeScript-Katalog nötig

#### Scenario: Deaktivierte Vorschau bleibt in der Modulübersicht sichtbar

- **GIVEN** Studio führt einen Workspace-Eintrag als `enabled: false`, dessen Manifest `status: in-development` deklariert
- **WHEN** der Host Katalog und Snapshot materialisiert
- **THEN** führt die Modulübersicht den Eintrag als Vorschau
- **AND** der Snapshot registriert für ihn keine aktiven Routen, IAM-, Server- oder Job-Beiträge

#### Scenario: Installierter Eintrag folgt dem manifestgeprüften Profil

- **GIVEN** der vorhandene Katalog konfiguriert `application-workspace` für die installierte Studio-Distribution
- **WHEN** die Kataloginputs für Studio, SSF und Custom erzeugt werden
- **THEN** erscheint das Plugin genau einmal im Studio-Katalog
- **AND** die Kataloge von SSF und Custom enthalten diesen Eintrag nicht
