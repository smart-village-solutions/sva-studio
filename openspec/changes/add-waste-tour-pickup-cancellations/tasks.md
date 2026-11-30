# Umsetzung und Abnahme

## 1. Vertrag und Datenhaltung

- [x] 1.1 Tourbezogenen Eintrag in `master-data-scheduling.ts` und `http-schemas.tours.ts` als Datum oder explizites NULL modellieren. Globale Verträge unverändert validieren. Normale Datumsstrings, fehlende Werte, leere Werte und unzulässige Ausfallkombinationen in den vorhandenen Tests abdecken.
- [x] 1.2 Bestehendes Tourtermin-Repository, Schema-Builder und `deploy/portainer/migrate-waste-tenants.mjs` anpassen. Verschiebungsindizes beibehalten, soweit sie nur gültige Verschiebungen indizieren, und die eigenständige Eindeutigkeit für Ausfälle erzwingen. Schema-Parität und Wiederholung der Migration auf Altbestand, konkurrierende Inserts, ISO-Rückgabe bei abweichendem `DateStyle` und unzulässige NULL-Kombinationen mit PostgreSQL prüfen.
- [x] 1.3 Den vorhandenen Scheduling-Handler und seine Schreibgrenze für Anlage, Änderung des Grundes und Aufhebung verwenden. Bei Ausfällen gespeicherte Tourart, Ursprung und gegebenenfalls das aus dem Kalender bestätigte wirksame Datum serverseitig prüfen. Gezielte Handler- und Repository-Tests für Statuscodes, Audit und Rechte ausführen. Scheduling-Mutationen dürfen eine gespeicherte Verschiebung und einen Ausfall nicht ineinander umwandeln.

## 2. Projektionen und Terminverbraucher

- [x] 2.1 Den Ausfall im bestehenden frameworkfreien Terminregelpfad von Verschiebungen trennen. Die gemeinsame Testfallmatrix umfasst den regulären Termin, vorhandene einmalige und jährliche Verschiebungen, Folgeeffekte, Feiertage, Jahresgrenzen, zwei Ursprünge auf demselben wirksamen Datum und eine zweite Tour am selben Tag.
- [x] 2.2 Die Studio-Berechnung und die beiden öffentlichen Pfade für wiederkehrende Abholungen und explizite Einsätze anbinden. Projektions-, PDF- und iCal-Tests belegen das entfallene Vorkommen und die weiterhin gültigen Abholungen. Den Standardfall und Jahresgrenzen in mehreren Zeitzonen prüfen.
- [x] 2.3 Mainserver-Materialisierung und Sync-Revision anbinden. Nachweis mit zunächst synchronisiertem Datum, nachfolgendem Ausfall und erneutem Sync erbringen. Einen leeren betroffenen Zielabschnitt, die Vorschau, einen Retry und das Wiedererscheinen nach Aufhebung prüfen.
- [x] 2.4 Quell- und Zielbehandlung im Jahreswechsel, Roundtrip des Scheduling-Profils in Version 2 und Einlesen bestehender Exporte in Version 1 und Merge-Gleichwertigkeit implementieren. Prüfdatum-Trigger und abhängige Fraktionslöschungsberechnung bei NULL prüfen. Negativfall für die unzulässige Reihenfolge von Vorbereitung und Write in den vorhandenen Prüfpfaden abdecken.

## 3. Ausstehende Erinnerungen

- [x] 3.1 Den Ausfall-Write und die Bereinigung betroffener Erinnerungsaufträge in der vorhandenen Tenant-Transaktion koppeln. Den bestehenden Planungslock und die Dispatch-Sperre verwenden. Wiederberechnung nach Abholort, Fraktion, Slot, wirksamem Datum vor der Mutation und verbleibenden Abholungen auf die betroffenen Aufträge begrenzen. Replan für Gruppen mit weiterhin gültigen Mitgliedern verwenden.
- [x] 3.2 PostgreSQL-Integrationstests für beide Reihenfolgen von Ausfall-Write und Dispatch-Übernahme, konkurrierende Planung, Einzel- und Sammelaufträge, einen Altauftrag ohne Gruppenformat, sicheren Retry, unbekannten Ausgang und Rollback bei Abgleichfehler ergänzen. Import und direkter Scheduling-Write müssen denselben Schutz nachweisen.

## 4. Studio-Oberfläche und Dokumentation

- [x] 4.1 Vorhandene Erfassungsroute, Formkarte, Tourkontext und Aktionen weiterverwenden. Auswahl oberhalb der ergebnisabhängigen Felder einbauen. Global- und Feiertagsformulare mit ihren bestehenden Labels beibehalten. Tourbezogene Texte auf Deutsch und Englisch ergänzen, einschließlich Speichern, Aufheben, Konflikt und neuer Tab.
- [x] 4.2 Kalenderlink für reguläre und bereits verschobene Vorkommen, Ausfallkennzeichnung im Raster und in der mobilen Liste, Ergebnis-Spalte, vorhandene Tabellen- und Dialogaktionen sowie Rückkehr mit aktualisiertem Terminstand implementieren. Der Test belegt die Auswahl bei kollidierenden sichtbaren Terminen und die gezielte Aufhebung am Ursprung.
- [x] 4.3 Den vorhandenen Flow in `apps/sva-studio-react/e2e/waste-management-plugin.spec.ts` gezielt erweitern. Tastaturbedienung, verständliche Beschriftungen, Desktop- und Mobilansicht, beide Themes sowie die schon betroffenen Bildreferenzen zusammenhängend prüfen. Vorhandene Vergleichstoleranzen beibehalten.
- [x] 4.4 Deutsche und englische Bedienhilfe, Scheduling-Exportreferenz und beide Studio-Schemadokumente aktualisieren. Den externen Tabellenstand im SQL-Snapshot als Verweis dokumentieren. arc42 [05 Bausteinsicht](../../../docs/architecture/05-building-block-view.md) und [08 Querschnittliche Konzepte](../../../docs/architecture/08-cross-cutting-concepts.md) nachziehen.

## 5. Gates und Aktivierung

- [x] 5.1 Pro Lieferabschnitt die kleinsten relevanten Nx-Gates ausführen. Für Vertrags-, Runtime-, Studio- und öffentliche Projektionstests die vorhandenen `test:unit`-Targets der vier Projekte mit `--testFiles=...` sowie deren `test:types`-Targets verwenden. Die bestehenden PostgreSQL-Integrationstests für Schema, Planner, Dispatch und Reconciliation gegen eine isolierte Testdatenbank ausführen. Veränderte Migrationsskripte gegen das vorgesehene Type- und Ops-Gate prüfen.
- [ ] 5.2 Eigenständige Leser-Kompatibilität vor Freigabe des ersten schreibenden Pfads nachweisen. Pro Tenant die tatsächlich an derselben Datenbank laufenden öffentlichen Stacks, Studio-Runtime und Worker erfassen. In einer Testumgebung Migration, alten Datumsbestand, neue Projektion und kompatiblen Rückfall verifizieren. Für den regulären Studio-Rollout gilt [Studio-Rollout-Prozess](../../../docs/guides/studio-rollout-process.md).
- [ ] 5.3 In der vorgesehenen Abnahmeumgebung einen Termin an einer Testtour zunächst regulär anzeigen und synchronisieren, dann streichen und schließlich aufheben. Studio, Web, PDF, iCal, Mainserver, App und eine wartende Test-Erinnerung separat verifizieren. Produktive Tourdaten benötigen eine gesondert abgestimmte Aktion.

## Lokaler Nachweis

- Chromium prüft die Auswahl zweier Abholungen mit demselben wirksamen Datum, das Speichern ohne Ersatzdatum, die Rückkehr zum aktualisierten Jahreskalender und die Aufhebung. Kalenderansichten werden in sechs Breiten und beiden Themes aufgenommen.
- PostgreSQL prüft Neuprovisionierung, Migration mit vorhandenem Datumsbestand, konkurrierende Ausfälle und den Abgleich wartender Erinnerungen einschließlich Rollback. Der Datenaustausch prüft das Ergebnis einer zurückgerollten Vorschau und den anschließenden Import.
- Gezielte Tests prüfen die Ausgabe in Webkalender, PDF und iCal sowie den Mainserver-Abgleich mit leerer Sollmenge und der Wiederanlage nach Aufhebung. Typ-, Server-Runtime- und Skript-Gates sowie OpenSpec- und Dokumentationsprüfung waren lokal erfolgreich.
