# Umsetzung von [#2620](https://github.com/smart-village-solutions/sva-studio/issues/2620)

## 1. Bestand und Freigabe

- [x] Proposal und Sicherheitsnachweise prüfen und vor Implementierung freigeben lassen. Überschneidungen mit `add-content-ownership-transfer` und `refactor-plugin-content-mutations` abgleichen.
- [x] Für die 13 heutigen Typen Registrierung, Modulschlüssel, Einzel- und Sammelpfade abgleichen. Reale Rollenclients mit ID-Listen und expliziten Zuweisungen identifizieren.
- [ ] Bisher wirksame Rechte an Bestandsfällen erfassen. Abweichungen durch die zusätzliche Lesepflicht gesondert bewerten.

## 2. Gemeinsamer Vertrag nach Abschnitt 1

- [x] SDK-Deklarationen und Registry ergänzen. Plugins ohne Inhalte, mehrere Typen, fehlende Aktionen und kollidierende Schlüssel prüfen.
- [x] Inhaltsmetadaten aus registrierten Aktionen ableiten. Bisherige CRUD-Sonderlisten ablösen, Spezialrechte erhalten und Transfer einmal zentral klassifizieren.
- [x] Bestehenden Registry- und IAM-Testlauf um den unabhängigen Vertragstest erweitern. Alle registrierten Typen dynamisch prüfen. Touren, statische Seiten und Baustellen gezielt absichern. SDK- und IAM-Tests vor dem nächsten Abschnitt ausführen.

## 3. Rollen und Zugriff nach Abschnitt 2

- [x] Rollenansicht, API-Validierung und transaktionale Speicherung gemeinsam ändern. Neue Zuweisung, unveränderte ID-Liste, explizite Änderung und ungültige Scopes mit UI- und Persistenztests prüfen.
- [ ] Konkurrenz, Rollback und erneutes Laden an einer Testdatenbank nachweisen. Der lokale Persistenztest prüft die Sperre und die Reihenfolge der Abfragen mit einem simulierten Datenbankclient.
- [x] In den bestehenden Serverpfaden Read auf Listen und Details sowie Read plus Aktionsrecht je Einzel- und Sammelmutation prüfen.
- [ ] Direkte API-Aufrufe mit repräsentativen Rollenkombinationen und Instanzgrenzen in der Integrationsumgebung testen.
- [x] Zielsuche und Einzel- sowie Sammeltransfer je Quelle auf Read, Update und Transfer prüfen.
- [ ] Bestandsrollen mit eingeschränkter Übertragbarkeit ausweisen, ohne Rechte zu ergänzen. Eigene Inhalte, A/B-Wechsel, persönliche Inhalte anderer Mitglieder, unklare Bindungen, jedes einzeln fehlende Recht, engeren Update-Scope, Rechteentzug nach Zielsuche, unveränderte abgelehnte Datensätze und Zugriff nach Erfolg testen.
- [x] Gezielte Tests pro geändertem Pfad unmittelbar ausführen.
- [ ] Beide Teile erst gemeinsam freigeben, wenn gespeicherte und wirksame Rechte übereinstimmen.

## 4. Abschluss

- [x] Plugin-Dokumentation und arc42-Bausteine sowie Querschnittskonzepte aktualisieren. Rollenclients und docs/reference/content-ownership-transfer.md auf die neue Regel abstimmen.
- [ ] Ausstehende Integrationsnachweise aus dem Design gegen den Freigabestand prüfen.
- [x] Lokale Unit- und Typprüfungen, Server-Runtime-, OpenSpec- und Dateiplatzierungsprüfung abschließen.
